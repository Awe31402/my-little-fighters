import { describe, expect, it } from "vitest";
import { buildReplay, IDLE, input, testContext } from "./helpers";
import { hashState } from "../src/sim/hash";
import { runReplay } from "../src/sim/replay";
import { stepGame } from "../src/sim/step";
import { createState, spawn } from "../src/sim/state";
import { TWO_PLAYERS } from "./helpers";
import { SEED, SCENE_ID } from "./helpers";
import { EMPTY_INPUT } from "../src/sim/types";
import type { InputSnapshot } from "../src/sim/types";

/**
 * Replay 黃金測試（PLAN.md §8）。
 *
 * 這是 M0 的驗收條件之一：600 幀的輸入序列重播兩次，狀態雜湊必須完全一致。
 * 它同時是日後「調角色 A 的數值悄悄弄壞角色 B」的唯一防線。
 */

/** 一段涵蓋走、跑、跳、轉向、z 移動的 600 幀腳本。 */
const script = {
  0: (f: number): InputSnapshot => {
    if (f < 40) return input({ right: true });
    if (f < 44) return input({}); // 放開，準備連點起跑
    if (f === 45 || f === 46) return input({ right: true });
    if (f < 52) return input({});
    if (f < 140) return input({ right: true }); // 起跑後持續前進
    if (f === 150) return input({ J: true });
    if (f < 220) return input({});
    if (f < 300) return input({ left: true, down: true });
    if (f === 310 || f === 320) return input({ J: true });
    if (f < 420) return input({ up: true });
    if (f < 520) return input({ left: true });
    return input({});
  },
  1: (f: number): InputSnapshot => {
    if (f < 60) return input({ left: true });
    if (f === 70 || f === 71) return input({ left: true });
    if (f < 200) return input({ left: true, up: true });
    if (f === 205) return input({ J: true });
    if (f < 330) return input({});
    if (f < 480) return input({ right: true, down: true });
    return input({ J: true });
  },
};

describe("確定性", () => {
  it("同一段 600 幀 replay 重播兩次，狀態雜湊完全一致", () => {
    const replay = buildReplay(600, script);

    const first = runReplay(replay, testContext());
    const second = runReplay(replay, testContext());

    expect(first.frame).toBe(600);
    expect(hashState(first)).toBe(hashState(second));
  });

  it("逐幀雜湊序列也完全一致，而不只是最終狀態", () => {
    const replay = buildReplay(180, script);

    const trace = (): string[] => {
      const ctx = testContext();
      let state = createState(SCENE_ID, SEED);
      for (const s of TWO_PLAYERS) spawn(state, ctx.registry, s);

      const hashes: string[] = [];
      for (const frameInputs of replay.inputs) {
        const inputs = new Map<number, InputSnapshot>();
        replay.slots.forEach((slot, i) => {
          const bits = frameInputs[i] ?? 0;
          inputs.set(slot, {
            up: (bits & 1) !== 0,
            down: (bits & 2) !== 0,
            left: (bits & 4) !== 0,
            right: (bits & 8) !== 0,
            A: (bits & 16) !== 0,
            J: (bits & 32) !== 0,
            D: (bits & 64) !== 0,
          });
        });
        state = stepGame(state, ctx, inputs);
        hashes.push(hashState(state));
      }
      return hashes;
    };

    expect(trace()).toEqual(trace());
  });

  it("stepGame 不會修改傳入的狀態（純函式介面）", () => {
    const ctx = testContext();
    const state = createState(SCENE_ID, SEED);
    for (const s of TWO_PLAYERS) spawn(state, ctx.registry, s);

    const before = hashState(state);
    const inputs = new Map([[0, input({ right: true })]]);
    for (let i = 0; i < 30; i++) stepGame(state, ctx, inputs);

    expect(hashState(state)).toBe(before);
  });

  it("不同種子不影響無隨機性的模擬，但種子本身會進入雜湊", () => {
    const ctx = testContext();
    const build = (seed: number) => {
      const s = createState(SCENE_ID, seed);
      for (const sp of TWO_PLAYERS) spawn(s, ctx.registry, sp);
      return s;
    };

    const a = stepGame(build(1), ctx, new Map([[0, { ...EMPTY_INPUT }]]));
    const b = stepGame(build(2), ctx, new Map([[0, { ...EMPTY_INPUT }]]));

    expect(hashState(a)).not.toBe(hashState(b));
    expect(a.entities[0]!.pos).toEqual(b.entities[0]!.pos);
  });

  it("完全閒置 600 幀後兩名角色都停在站立循環", () => {
    const replay = buildReplay(600, { 0: IDLE, 1: IDLE });
    const final = runReplay(replay, testContext());

    for (const e of final.entities) {
      expect(["stand_0", "stand_1"]).toContain(e.frameId);
      expect(e.vel).toEqual({ x: 0, y: 0, z: 0 });
      expect(e.pos.y).toBe(0);
    }
  });
});
