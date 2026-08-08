import { describe, expect, it } from "vitest";
import { input, testContext, TWO_PLAYERS, SCENE_ID, SEED } from "./helpers";
import { createState, spawn } from "../src/sim/state";
import { stepGame } from "../src/sim/step";
import { GRAVITY } from "../src/sim/constants";
import type { Entity, GameState, InputSnapshot } from "../src/sim/types";

/** 走、跑、跳、轉向、z 邊界、指令辨識的行為測試。 */

const ctx = testContext();

function start(): GameState {
  const state = createState(SCENE_ID, SEED);
  for (const s of TWO_PLAYERS) spawn(state, ctx.registry, s);
  return state;
}

function run(state: GameState, frames: number, p0: InputSnapshot): GameState {
  let s = state;
  const inputs = new Map([[0, p0]]);
  for (let i = 0; i < frames; i++) s = stepGame(s, ctx, inputs);
  return s;
}

function p1(state: GameState): Entity {
  return state.entities[0]!;
}

describe("移動", () => {
  it("按住方向會進入走路並持續位移", () => {
    const after = run(start(), 20, input({ right: true }));
    const e = p1(after);

    expect(e.frameId).toMatch(/^walk_/);
    expect(e.pos.x).toBeGreaterThan(p1(start()).pos.x);
    expect(e.vel.x).toBe(4);
  });

  it("放開方向會回到站立且水平速度歸零", () => {
    const walked = run(start(), 20, input({ right: true }));
    const stopped = run(walked, 10, input({}));

    expect(p1(stopped).frameId).toMatch(/^stand_/);
    expect(p1(stopped).vel.x).toBe(0);
  });

  it("往後走會轉向", () => {
    const after = run(start(), 10, input({ left: true }));
    expect(p1(after).facing).toBe(-1);
  });

  it("z 方向移動使用較慢的深度速度", () => {
    const after = run(start(), 10, input({ down: true }));
    expect(p1(after).vel.z).toBe(2);
    expect(p1(after).pos.z).toBeGreaterThan(90);
  });

  it("z 移動被 zBoundary 夾住", () => {
    const after = run(start(), 300, input({ down: true }));
    expect(p1(after).pos.z).toBe(170);
  });

  it("連點兩下方向鍵會起跑，且速度大於走路", () => {
    let s = start();
    s = run(s, 1, input({ right: true })); // 第一次按下
    s = run(s, 2, input({}));
    s = run(s, 1, input({ right: true })); // 第二次按下 → 雙擊成立
    s = run(s, 5, input({ right: true }));

    const e = p1(s);
    expect(e.frameId).toMatch(/^run_/);
    expect(Math.abs(e.vel.x)).toBe(9);
  });

  it("超出判定窗的兩次按下不算連點", () => {
    let s = start();
    s = run(s, 1, input({ right: true }));
    s = run(s, 30, input({})); // 遠超過 DOUBLE_TAP_WINDOW
    s = run(s, 1, input({ right: true }));
    s = run(s, 5, input({ right: true }));

    expect(p1(s).frameId).toMatch(/^walk_/);
  });

  it("放開方向後跑步進入煞停格，再回到站立", () => {
    let s = start();
    s = run(s, 1, input({ right: true }));
    s = run(s, 2, input({}));
    s = run(s, 1, input({ right: true }));
    s = run(s, 6, input({ right: true }));
    expect(p1(s).frameId).toMatch(/^run_/);

    s = run(s, 1, input({}));
    expect(p1(s).frameId).toBe("run_stop");

    s = run(s, 8, input({}));
    expect(p1(s).frameId).toMatch(/^stand_/);
  });
});

describe("跳躍", () => {
  it("原地起跳是垂直的：落地時 x 不變", () => {
    const before = p1(start()).pos.x;
    let s = run(start(), 1, input({ J: true }));
    s = run(s, 60, input({}));

    expect(p1(s).pos.x).toBe(before);
    expect(p1(s).pos.y).toBe(0);
  });

  it("騰空途中 y 為負，且受重力遞減", () => {
    let s = run(start(), 1, input({ J: true }));
    s = run(s, 6, input({})); // 跳過 3 幀預備動作

    const air1 = p1(s);
    expect(air1.pos.y).toBeLessThan(0);

    const next = run(s, 1, input({}));
    expect(p1(next).vel.y).toBeCloseTo(air1.vel.y + GRAVITY, 10);
  });

  it("助跑起跳會保留水平速度 —— 這是 frame velocity 只設 y 的直接結果", () => {
    let s = start();
    s = run(s, 1, input({ right: true }));
    s = run(s, 2, input({}));
    s = run(s, 1, input({ right: true }));
    s = run(s, 6, input({ right: true }));
    expect(p1(s).frameId).toMatch(/^run_/);

    const xBefore = p1(s).pos.x;
    s = run(s, 1, input({ right: true, J: true }));
    s = run(s, 10, input({}));

    expect(p1(s).vel.x).toBe(9);
    expect(p1(s).pos.x).toBeGreaterThan(xBefore + 50);
  });

  it("落地後進入 land 再回到站立", () => {
    let s = run(start(), 1, input({ J: true }));
    s = run(s, 40, input({}));
    expect(p1(s).frameId).toMatch(/^stand_/); // 已經回到站立的呼吸循環
    expect(p1(s).pos.y).toBe(0);
  });

  /**
   * 弧線的基準值。
   *
   * 這不是在測「程式沒壞」，而是把手感的地基釘住 —— 常數表裡任何一個值被改動，
   * 這裡就會亮紅燈，逼你確認那是刻意的調整而不是誤觸。
   *
   * 目前的弧線：預備 3 幀、滯空 18 幀（0.30 秒）、最高點 70px。
   * 角色全高約 78px，所以跳躍高度約等於自身身高 —— 與 LF2 的比例相符。
   * ⚠️ 但「主觀像不像 LF2」只有實際玩過才能判斷，見 PLAN.md §5。
   */
  it("跳躍弧線符合校準基準：滯空 18 幀、最高點 70px", () => {
    let s = run(start(), 1, input({ J: true }));

    let apex = 0;
    let airFrames = 0;
    for (let i = 0; i < 80; i++) {
      s = run(s, 1, input({}));
      const y = p1(s).pos.y;
      if (y < 0) {
        airFrames += 1;
        apex = Math.min(apex, y);
      }
    }

    expect(airFrames).toBe(18);
    expect(-apex).toBeCloseTo(70.2, 1);
  });

  it("起跳預備動作不會被方向鍵取消", () => {
    let s = run(start(), 1, input({ J: true }));
    expect(p1(s).frameId).toBe("jump_prep");

    s = run(s, 1, input({ right: true }));
    expect(p1(s).frameId).toBe("jump_prep");
  });
});
