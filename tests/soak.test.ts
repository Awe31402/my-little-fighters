import { describe, expect, it } from "vitest";
import { testContext, TWO_PLAYERS, SCENE_ID, SEED } from "./helpers";
import { createState, spawn } from "../src/sim/state";
import type { SpawnOptions } from "../src/sim/state";
import { stepGame } from "../src/sim/step";
import { createRng, nextFloat } from "../src/sim/rng";
import type { Entity, GameState, InputSnapshot, Registry } from "../src/sim/types";

/**
 * 對打浸泡測試 —— M1 驗收「兩個 #1 對打，攻防循環完整無死狀態」的動態版本。
 *
 * `frame-graph.test.ts` 證明的是**靜態**性質：圖上每個格都有回到中立的路徑。
 * 但圖上走得通不代表跑起來走得通 —— 引擎可能把角色放進某個組合狀態
 * （抓取關係錯亂、量表卡死、速度變成 NaN）而永遠出不來。
 * 這裡用隨機輸入實際打上幾萬幀，檢查那些圖看不到的不變式。
 *
 * 輸入是 seeded 的，所以失敗一定可重現。
 */

const ctx = testContext();

/** 產生一段隨機但有「意圖」的輸入 —— 純均勻亂數會幾乎不放開按鍵。 */
function randomInputs(seed: number, frames: number, slots: number[]): InputSnapshot[][] {
  const rng = createRng(seed);
  const held: Record<number, InputSnapshot> = {};
  for (const slot of slots) {
    held[slot] = { up: false, down: false, left: false, right: false, A: false, J: false, D: false };
  }

  const script: InputSnapshot[][] = [];
  for (let f = 0; f < frames; f++) {
    const row: InputSnapshot[] = [];
    for (const slot of slots) {
      const cur = held[slot]!;
      // 每幀有機會翻轉某一個鍵，形成長短不一的按住/放開節奏。
      if (nextFloat(rng) < 0.22) {
        const keys: (keyof InputSnapshot)[] = ["up", "down", "left", "right", "A", "J", "D"];
        const key = keys[Math.floor(nextFloat(rng) * keys.length)]!;
        cur[key] = !cur[key];
      }
      row.push({ ...cur });
    }
    script.push(row);
  }
  return script;
}

interface Violation {
  frame: number;
  detail: string;
}

function checkInvariants(state: GameState, registry: Registry, out: Violation[]): void {
  const byId = new Map(state.entities.map((e) => [e.id, e]));

  for (const e of state.entities) {
    const def = registry.defs[e.defId];
    const note = (detail: string): void => {
      out.push({ frame: state.frame, detail: `#${e.id} ${e.frameId}: ${detail}` });
    };

    if (def === undefined) {
      note("defId 指向不存在的定義");
      continue;
    }
    if (def.frames[e.frameId] === undefined) {
      note("停在不存在的 frame");
      continue;
    }

    for (const [axis, v] of Object.entries({ ...e.pos })) {
      if (!Number.isFinite(v)) note(`pos.${axis} 不是有限數 (${v})`);
    }
    for (const [axis, v] of Object.entries({ ...e.vel })) {
      if (!Number.isFinite(v)) note(`vel.${axis} 不是有限數 (${v})`);
    }
    if (e.pos.y > 0) note(`陷到地板下 (y=${e.pos.y})`);
    if (e.hp > def.health) note("血量超過上限");
    if (e.fallGauge < 0 || e.defendGauge < 0) note("量表變成負值");

    // 抓取關係必須對稱 —— 單向的關係就是孤兒狀態，最容易漏。
    if (e.catching !== null) {
      const partner = byId.get(e.catching);
      if (partner === undefined) note("抓著一個不存在的實體");
      else if (partner.caughtBy !== e.id) note(`抓取關係不對稱（對方 caughtBy=${partner.caughtBy}）`);
    }
    if (e.caughtBy !== null) {
      const partner = byId.get(e.caughtBy);
      if (partner === undefined) note("被一個不存在的實體抓著");
      else if (partner.catching !== e.id) note(`被抓關係不對稱（對方 catching=${partner.catching}）`);
    }
  }
}

/** 角色是否處於「可以自由行動」的狀態。 */
function isActionable(registry: Registry, e: Entity): boolean {
  const kind = registry.defs[e.defId]?.frames[e.frameId]?.behavior.kind;
  return kind === "stand" || kind === "walk" || kind === "run";
}

/** 跑一局隨機輸入對打，回傳違規清單與每位玩家最長的連續鎖死幀數。 */
function runSoak(
  spawns: SpawnOptions[],
  frames: number,
  seed: number,
): { violations: Violation[]; worstLockout: Map<number, number> } {
  const slots = spawns
    .map((s) => s.playerSlot)
    .filter((slot): slot is number => slot !== null && slot !== undefined);
  const script = randomInputs(seed, frames, slots);

  let state = createState(SCENE_ID, SEED);
  for (const s of spawns) spawn(state, ctx.registry, s);

  const violations: Violation[] = [];
  // 每位玩家連續無法行動的最長幀數。長時間鎖死就是死狀態的動態徵兆。
  const lockout = new Map<number, number>();
  const worstLockout = new Map<number, number>();

  for (let f = 0; f < frames; f++) {
    const inputs = new Map<number, InputSnapshot>();
    slots.forEach((slot, i) => inputs.set(slot, script[f]![i]!));
    state = stepGame(state, ctx, inputs);

    checkInvariants(state, ctx.registry, violations);
    if (violations.length > 0) break;

    for (const e of state.entities) {
      if (e.playerSlot === null) continue;
      const free = isActionable(ctx.registry, e);
      const streak = free ? 0 : (lockout.get(e.playerSlot) ?? 0) + 1;
      lockout.set(e.playerSlot, streak);
      worstLockout.set(e.playerSlot, Math.max(worstLockout.get(e.playerSlot) ?? 0, streak));
    }

    // 血量歸零在 M1 還沒有處理（沒有 KO 流程），先讓對打繼續即可。
    // 用各自 def 的上限重灌，而不是硬寫某個角色的數字 ——
    // 不然 caster（460）被灌到 500 會立刻觸發「血量超過上限」的不變式檢查。
    for (const e of state.entities) {
      const max = ctx.registry.defs[e.defId]?.health;
      if (max !== undefined && e.hp <= 0) e.hp = max;
    }
  }

  return { violations, worstLockout };
}

const CASTER_VS_BRAWLER: SpawnOptions[] = [
  { defId: "caster", frameId: "stand_0", pos: { x: 280, y: 0, z: 90 }, facing: 1, team: 0, playerSlot: 0 },
  { defId: "brawler", frameId: "stand_0", pos: { x: 520, y: 0, z: 90 }, facing: -1, team: 1, playerSlot: 1 },
];

describe("對打浸泡", () => {
  const FRAMES = 3000;
  const RUNS = 8;

  it.each(Array.from({ length: RUNS }, (_, i) => i + 1))(
    "拳手 vs 拳手 第 %i 局：三千幀隨機對打不違反任何不變式",
    (run) => {
      const { violations, worstLockout } = runSoak(TWO_PLAYERS, FRAMES, SEED + run * 7919);

      expect(violations.slice(0, 5)).toEqual([]);
      // 15 秒完全無法行動，代表某個狀態組合把人鎖住了。
      for (const [slot, worst] of worstLockout) {
        expect(worst, `P${slot + 1} 連續 ${worst} 幀無法行動`).toBeLessThan(900);
      }
    },
  );

  /**
   * M2 的動態版驗收：施法者的新增系統（blast 指令、MP 閘門、opoint 生成、
   * 子彈碰撞）跟既有引擎混在一起隨機輸入跑，抓 frame-graph 靜態分析
   * 與逐條單元測試都看不到的組合狀態問題。
   */
  it.each(Array.from({ length: RUNS }, (_, i) => i + 1))(
    "施法者 vs 拳手 第 %i 局：三千幀隨機對打不違反任何不變式",
    (run) => {
      const { violations, worstLockout } = runSoak(CASTER_VS_BRAWLER, FRAMES, SEED + run * 104729);

      expect(violations.slice(0, 5)).toEqual([]);
      for (const [slot, worst] of worstLockout) {
        expect(worst, `P${slot + 1} 連續 ${worst} 幀無法行動`).toBeLessThan(900);
      }
    },
  );
});
