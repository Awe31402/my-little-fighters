import type { HitPair } from "./collision";
import {
  DEFEND_DAMAGE_RATIO,
  DEFEND_KNOCKBACK_RATIO,
  DEFEND_RECOVER_PER_FRAME,
  DEFEND_THRESHOLD,
  FALL_LAUNCH_VY,
  FALL_RECOVER_PER_FRAME,
  FALL_THRESHOLD,
  MP_REGEN_PER_FRAME,
} from "./constants";
import { enterFrame, getFrame } from "./frames";
import { isOnGround } from "./physics";
import type { Entity, EntityDef, Itr } from "./types";

/**
 * 命中結算（PLAN.md §5 步驟 8）。
 *
 * 判定（step 7）與結算（step 8）刻意分開：結算會改變 frame，
 * 而改變 frame 會讓後續判定讀到不一致的盒子。
 *
 * 本模組是 M1 的核心 —— 引擎的裂縫幾乎都藏在「被打之後怎麼回到中立」，
 * 所以這裡每一條分支都必須有明確的出路。
 */

export interface HitOutcome {
  /** 受害者最終進入的狀態，供測試與除錯判讀。 */
  kind: "blocked" | "broken" | "hurt" | "launched" | "caught" | "ignored";
  victim: Entity;
  attacker: Entity;
}

function defenderAbsorb(def: EntityDef, entity: Entity): number | null {
  const frame = getFrame(def, entity.frameId);
  return frame.behavior.kind === "defend" ? frame.behavior.absorb : null;
}

/** 受害者是否正面對著攻擊方 —— 背後挨打擋不住。 */
function facingAttacker(victim: Entity, attacker: Entity): boolean {
  const dx = attacker.pos.x - victim.pos.x;
  if (dx === 0) return true;
  return Math.sign(dx) === victim.facing;
}

/** 擊退方向：一律從攻擊方推向受害者。 */
function knockbackDir(attacker: Entity, victim: Entity): -1 | 1 {
  if (victim.pos.x === attacker.pos.x) return attacker.facing;
  return victim.pos.x > attacker.pos.x ? 1 : -1;
}

function applyKnockback(victim: Entity, itr: Itr, dir: -1 | 1, scale: number): void {
  victim.vel.x = itr.knockback.x * dir * scale;
  victim.vel.y = itr.knockback.y * scale;
  victim.vel.z = itr.knockback.z * scale;
}

/** 受害者已經失去行動能力 —— 這些狀態不該再被抓、也不觸發防禦。 */
function isIncapacitated(def: EntityDef, entity: Entity): boolean {
  const kind = getFrame(def, entity.frameId).behavior.kind;
  return kind === "fall" || kind === "lying" || kind === "caught";
}

export function resolveHit(
  pair: HitPair,
  attackerDef: EntityDef,
  victimDef: EntityDef,
  entities: readonly Entity[],
): HitOutcome {
  const { attacker, victim, itr } = pair;
  const entries = victimDef.entries;
  const dir = knockbackDir(attacker, victim);

  // 記在 hitConfirm 改變 frameId 之前 —— 記的是「打出這一擊的那一格」。
  attacker.alreadyHit.set(victim.id, attacker.frameId);

  // ── 抓取 ──────────────────────────────────────────────────────
  if (itr.kind === "catch") {
    // 已經倒地或已被抓住的人抓不到 —— 否則「抓起倒地者」會讓
    // 倒地變成比站著更危險的狀態，破壞攻防的節奏。
    if (isIncapacitated(victimDef, victim) || victim.caughtBy !== null) {
      return { kind: "ignored", victim, attacker };
    }

    attacker.catching = victim.id;
    victim.caughtBy = attacker.id;
    victim.vel = { x: 0, y: 0, z: 0 };
    enterFrame(victim, victimDef, itr.catchVictimFrame ?? entries.caught);
    if (itr.onHitSelfFrame !== undefined) {
      enterFrame(attacker, attackerDef, itr.onHitSelfFrame);
    }
    return { kind: "caught", victim, attacker };
  }

  // ── 防禦 ──────────────────────────────────────────────────────
  const absorb = defenderAbsorb(victimDef, victim);
  const canBlock =
    absorb !== null && itr.effect !== "unblockable" && facingAttacker(victim, attacker);

  if (canBlock) {
    victim.hp -= itr.damage * DEFEND_DAMAGE_RATIO * (1 - absorb);
    victim.defendGauge += itr.bdefend;
    applyKnockback(victim, itr, dir, DEFEND_KNOCKBACK_RATIO);

    if (victim.defendGauge >= DEFEND_THRESHOLD) {
      victim.defendGauge = 0;
      enterFrame(victim, victimDef, entries.broken);
      hitConfirm(attacker, attackerDef, itr);
      return { kind: "broken", victim, attacker };
    }

    enterFrame(victim, victimDef, entries.defendHit);
    victim.frameWaitOverride = itr.blockStun;
    hitConfirm(attacker, attackerDef, itr);
    return { kind: "blocked", victim, attacker };
  }

  // ── 打自己抓住的人 ────────────────────────────────────────────
  // 抓著對方膝擊時，對方必須**留在被抓狀態**：若照一般命中處理，
  // 受害者會被踢進 hurt 格，下一幀抓取關係就會因「對象已脫離」而解除，
  // 於是「抓住猛打」變成「抓住打一下就放開」。
  if (victim.caughtBy === attacker.id) {
    victim.hp -= itr.damage;
    return { kind: "hurt", victim, attacker };
  }

  // ── 一般命中 ──────────────────────────────────────────────────
  victim.hp -= itr.damage;
  victim.fallGauge += itr.fall;

  // 已經在空中的人一定浮空 —— 空中被打卻進入站立受擊格，
  // 會出現「懸在半空中挨打」這種穿幫。
  const airborne = !isOnGround(victim);
  const launched = airborne || victim.fallGauge >= FALL_THRESHOLD;

  // 被打中就脫離抓取 —— 抓人者被第三方打斷、或被抓者被隊友救下，
  // 兩種情況都必須把關係解乾淨。
  releaseCatch(victim, entities);

  if (launched) {
    victim.fallGauge = 0;
    applyKnockback(victim, itr, dir, 1);
    victim.vel.y = Math.min(victim.vel.y, itr.knockback.y + FALL_LAUNCH_VY);
    enterFrame(victim, victimDef, entries.fallAir);
    hitConfirm(attacker, attackerDef, itr);
    return { kind: "launched", victim, attacker };
  }

  applyKnockback(victim, itr, dir, 1);
  victim.vel.y = 0; // 一般受擊不離地
  enterFrame(victim, victimDef, entries.hurt);
  victim.frameWaitOverride = itr.hitStun;
  hitConfirm(attacker, attackerDef, itr);
  return { kind: "hurt", victim, attacker };
}

/** 命中確認取消：攻擊方在打中的當下跳到指定格（用於連段）。 */
function hitConfirm(attacker: Entity, attackerDef: EntityDef, itr: Itr): void {
  if (itr.onHitSelfFrame === undefined) return;
  enterFrame(attacker, attackerDef, itr.onHitSelfFrame);
}

/**
 * 解除抓取關係。
 *
 * 抓人者與被抓者互相持有對方 id，任一方離開抓取狀態都必須解開兩邊，
 * 否則會留下「抓著一個已經在別處的人」的孤兒狀態 —— 這是最容易漏的死狀態來源。
 */
export function releaseCatch(entity: Entity, entities: readonly Entity[]): void {
  const partnerId = entity.catching ?? entity.caughtBy;
  entity.catching = null;
  entity.caughtBy = null;
  if (partnerId === null) return;

  const partner = entities.find((e) => e.id === partnerId);
  if (partner === undefined) return;
  if (partner.catching === entity.id) partner.catching = null;
  if (partner.caughtBy === entity.id) partner.caughtBy = null;
}

/** 量表回復與冷卻遞減。每幀對所有實體執行。 */
export function tickGauges(entity: Entity, def: EntityDef): void {
  // 離開那一格，這一擊就結束了 —— 下一招可以重新命中同一個人。
  for (const [victimId, sourceFrame] of entity.alreadyHit) {
    if (sourceFrame !== entity.frameId) entity.alreadyHit.delete(victimId);
  }

  if (entity.mp < def.mp) entity.mp = Math.min(def.mp, entity.mp + MP_REGEN_PER_FRAME);
  if (entity.fallGauge > 0) {
    entity.fallGauge = Math.max(0, entity.fallGauge - FALL_RECOVER_PER_FRAME);
  }
  if (entity.defendGauge > 0) {
    entity.defendGauge = Math.max(0, entity.defendGauge - DEFEND_RECOVER_PER_FRAME);
  }
}
