import type { CameraStrategy } from "./camera";
import { collectEdges, consumeCommand, matchCommands, pruneHistory } from "./commands";
import type { MatchedCommand } from "./commands";
import { findHits } from "./collision";
import { releaseCatch, resolveHit, tickGauges } from "./combat";
import { BOUNCE_RETAIN, BOUNCE_THRESHOLD_VY } from "./constants";
import {
  effectiveWait,
  enterFrame,
  getDef,
  getFrame,
  pickTransition,
  resolveNext,
} from "./frames";
import type { TransitionContext } from "./frames";
import {
  applyGravityAndFriction,
  applyMovementIntent,
  clampToScene,
  integrate,
  isOnGround,
} from "./physics";
import { cloneState, spawn } from "./state";
import { EMPTY_INPUT } from "./types";
import type {
  Condition,
  Entity,
  EntityId,
  FrameId,
  GameState,
  InputSnapshot,
  Opoint,
  Registry,
  SceneDef,
} from "./types";

/**
 * 模擬的單步推進（PLAN.md §5）。
 *
 * **十二個步驟的順序本身就是規格，不可任意調換。**
 * 特別是 8（判定）與 9（結算）必須分開：結算會改變 frame，
 * 而改變 frame 會讓後續判定讀到不一致的盒子。
 * 同理 7（抓取點同步）必須早於 8，否則判定會拿到被抓者上一幀的位置。
 *
 * 本函式對外是純函式 —— 先複製再就地修改，不動到傳入的 state。
 */

export interface SimContext {
  registry: Registry;
  camera: CameraStrategy;
  viewportWidth: number;
}

export type PlayerInputs = ReadonlyMap<number, InputSnapshot>;

export function getScene(registry: Registry, sceneId: string): SceneDef {
  const scene = registry.scenes[sceneId];
  if (scene === undefined) throw new Error(`未知的場景: ${sceneId}`);
  return scene;
}

export function stepGame(
  prev: GameState,
  ctx: SimContext,
  inputs: PlayerInputs,
): GameState {
  const state = cloneState(prev);
  const { registry } = ctx;
  const scene = getScene(registry, state.sceneId);

  state.frame += 1;

  const inputOf = new Map<EntityId, InputSnapshot>();
  const commandsOf = new Map<EntityId, MatchedCommand[]>();
  /** 本幀進入了新的一格的實體 —— opoint 只在進入該格的當幀生成一次。 */
  const entered = new Map<EntityId, FrameId>();
  const destroyed = new Set<EntityId>();

  // ── 1. sampleInput ────────────────────────────────────────────
  for (const e of state.entities) {
    const input =
      e.playerSlot !== null ? (inputs.get(e.playerSlot) ?? EMPTY_INPUT) : EMPTY_INPUT;
    inputOf.set(e.id, input);

    const edges = collectEdges(e.prevInput, input, state.frame);
    if (edges.length > 0) e.inputHistory = [...e.inputHistory, ...edges];
    e.inputHistory = pruneHistory(e.inputHistory, state.frame);
    e.prevInput = { ...input };
  }

  // ── 2. resolveCommands ────────────────────────────────────────
  for (const e of state.entities) {
    commandsOf.set(e.id, matchCommands(e, getDef(registry, e), state.frame));
  }

  // ── 3. applyTransitions ───────────────────────────────────────
  for (const e of state.entities) {
    const def = getDef(registry, e);
    const frame = getFrame(def, e.frameId);
    const tctx: TransitionContext = {
      entity: e,
      def,
      input: inputOf.get(e.id) ?? EMPTY_INPUT,
      commands: commandsOf.get(e.id) ?? [],
      onGround: isOnGround(e),
    };

    const transition = pickTransition(frame, tctx);
    if (transition === null) continue;
    if (transition.to === e.frameId) continue; // 已經在目標格，不重入

    if (transition.faceDir !== undefined) e.facing = transition.faceDir;
    enterFrame(e, def, transition.to);
    entered.set(e.id, transition.to);

    if (conditionUsesCommand(transition.when)) consumeCommand(e);
  }

  // ── 4. advanceFrames ──────────────────────────────────────────
  for (const e of state.entities) {
    if (entered.has(e.id)) continue; // 本幀剛轉移，計時器從 0 重新開始

    const def = getDef(registry, e);
    const frame = getFrame(def, e.frameId);
    e.frameTimer += 1;
    if (e.frameTimer < effectiveWait(e, frame)) continue;

    const next = resolveNext(frame, def);
    if (next.kind === "destroy") {
      destroyed.add(e.id);
      continue;
    }
    enterFrame(e, def, next.to);
    entered.set(e.id, next.to);
  }

  // ── 5. applyPhysics ───────────────────────────────────────────
  for (const e of state.entities) {
    const def = getDef(registry, e);
    const frame = getFrame(def, e.frameId);
    applyMovementIntent(e, frame, def, inputOf.get(e.id) ?? EMPTY_INPUT);
    applyGravityAndFriction(e, frame);
    integrate(e);
  }

  // ── 6. clampToScene（含落地）──────────────────────────────────
  for (const e of state.entities) {
    const vyBefore = e.vel.y;
    const { landed } = clampToScene(e, scene);
    if (!landed) continue;

    // 落地是引擎驅動的轉移，不經過 frame.cancels ——
    // 每一格都自己宣告「落地時去哪」會是純粹的重複。
    const def = getDef(registry, e);
    const frame = getFrame(def, e.frameId);

    if (frame.behavior.kind === "airborne") {
      enterFrame(e, def, def.entries.land);
      entered.set(e.id, def.entries.land);
      continue;
    }

    if (frame.behavior.kind === "fall") {
      // 被打飛後落地：夠快就彈一下再倒地，慢了就直接躺平。
      // 這一下彈跳是 LF2 打擊感的一部分 —— 少了它，擊飛會像是掉在泥巴裡。
      if (vyBefore >= BOUNCE_THRESHOLD_VY) {
        e.vel.y = -vyBefore * BOUNCE_RETAIN;
        e.vel.x *= BOUNCE_RETAIN;
        e.pos.y = -0.01; // 推離地面，避免下一幀又被判為落地
      } else {
        enterFrame(e, def, def.entries.lying);
        entered.set(e.id, def.entries.lying);
        e.vel.x = 0;
        e.vel.z = 0;
      }
    }
  }

  // ── 7. syncCatchPoints ────────────────────────────────────────
  // 被抓者的位置必須在判定之前就貼合抓人者的 cpoint，
  // 否則這一幀的判定會拿到上一幀的位置，出現「打到空氣」。
  for (const e of state.entities) {
    if (e.catching === null) continue;

    const victim = state.entities.find((v) => v.id === e.catching);
    const frame = getFrame(getDef(registry, e), e.frameId);

    // 拋擲：把人丟出去然後解除關係。releaseCatch 會把 catching 設回 null，
    // 所以下一幀就不會再進到這裡 —— 不需要額外的「已丟過」旗標。
    if (victim !== undefined && frame.throwVictim !== undefined) {
      const victimDef = getDef(registry, victim);
      const throwSpec = frame.throwVictim;
      victim.vel = {
        x: throwSpec.velocity.x * e.facing,
        y: throwSpec.velocity.y,
        z: throwSpec.velocity.z,
      };
      victim.fallGauge = 0;
      enterFrame(victim, victimDef, throwSpec.frame ?? victimDef.entries.fallAir);
      releaseCatch(e, state.entities);
      continue;
    }

    // 三種脫鉤情形都要解乾淨：對象不見了、抓人者離開了抓取格、
    // 或被抓者自己掙脫了（caught 格有時限，見角色資料）。
    // 漏掉任何一種都會留下「抓著一個已經在別處的人」的孤兒狀態。
    const victimEscaped =
      victim !== undefined &&
      getFrame(getDef(registry, victim), victim.frameId).behavior.kind !== "caught";

    if (victim === undefined || frame.cpoint === undefined || victimEscaped) {
      releaseCatch(e, state.entities);
      continue;
    }

    const { at, victimFacing } = frame.cpoint;
    victim.pos = {
      x: e.pos.x + at.x * e.facing,
      y: e.pos.y + at.y,
      z: e.pos.z + at.z,
    };
    victim.vel = { x: 0, y: 0, z: 0 };
    victim.facing = victimFacing === "same" ? e.facing : ((-e.facing) as -1 | 1);
  }

  // ── 8. resolveCollisions ──────────────────────────────────────
  const alive = state.entities.filter((e) => !destroyed.has(e.id));
  const hits = findHits(
    alive,
    (e) => getFrame(getDef(registry, e), e.frameId).itr ?? [],
    (e) => getFrame(getDef(registry, e), e.frameId).bdy ?? [],
  );

  // ── 9. applyHitEffects ────────────────────────────────────────
  for (const pair of hits) {
    resolveHit(
      pair,
      getDef(registry, pair.attacker),
      getDef(registry, pair.victim),
      state.entities,
    );
  }

  for (const e of state.entities) {
    tickGauges(e, getDef(registry, e));
  }

  // ── 10. spawnOpoints ──────────────────────────────────────────
  for (const e of state.entities) {
    const frameId = entered.get(e.id);
    if (frameId === undefined) continue;

    const frame = getFrame(getDef(registry, e), frameId);
    for (const op of frame.opoint ?? []) {
      spawnFromOpoint(state, registry, e, op);
    }
  }

  // ── 11. cullEntities ──────────────────────────────────────────
  if (destroyed.size > 0) {
    for (const e of state.entities) {
      if (destroyed.has(e.catching ?? -1) || destroyed.has(e.caughtBy ?? -1)) {
        releaseCatch(e, state.entities);
      }
    }
    state.entities = state.entities.filter((e) => !destroyed.has(e.id));
  }

  // ── 12. updateCamera ──────────────────────────────────────────
  state.camera = ctx.camera(state, scene, ctx.viewportWidth);

  return state;
}

function conditionUsesCommand(cond: Condition): boolean {
  if (cond.kind === "command") return true;
  if (cond.kind === "and") return cond.all.some(conditionUsesCommand);
  return false;
}

/**
 * 由 opoint 生成物件。
 *
 * 刻意走 `spawn()` 這個唯一的實體工廠，而不是在這裡手組物件 ——
 * 重複一份建構邏輯的代價是「Entity 加欄位時漏掉一處」，
 * 而那種錯誤只會在執行時以奇怪的方式浮現。
 */
function spawnFromOpoint(
  state: GameState,
  registry: Registry,
  owner: Entity,
  op: Opoint,
): void {
  const facing: -1 | 1 = op.facing === "same" ? owner.facing : ((-owner.facing) as -1 | 1);

  const entity = spawn(state, registry, {
    defId: op.spawn,
    frameId: op.frame,
    pos: {
      x: owner.pos.x + op.at.x * owner.facing,
      y: owner.pos.y + op.at.y,
      z: owner.pos.z + op.at.z,
    },
    facing,
    team: owner.team,
    owner: owner.id,
    playerSlot: null,
  });

  entity.vel = { x: op.velocity.x * facing, y: op.velocity.y, z: op.velocity.z };
}
