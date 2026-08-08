import { beforeEach, describe, expect, it } from "vitest";
import { input, testContext, SCENE_ID, SEED } from "./helpers";
import { createState, spawn } from "../src/sim/state";
import { stepGame } from "../src/sim/step";
import { DEFEND_THRESHOLD, FALL_THRESHOLD } from "../src/sim/constants";
import type { Entity, GameState, InputSnapshot } from "../src/sim/types";

/**
 * 攻防循環的行為測試（PLAN.md §9 M1 驗收）。
 *
 * 一般命中、防禦、破防、浮空、倒地起身、抓投 —— 各至少一條。
 * 這些測試的價值不在「今天會過」，而在有了角色 #2、#3 之後，
 * 它們是「調 A 的數值悄悄弄壞 B」的唯一防線。
 */

const ctx = testContext();

/** 兩人面對面站在拳頭打得到的距離。 */
function duel(gap = 46): GameState {
  const state = createState(SCENE_ID, SEED);
  spawn(state, ctx.registry, {
    defId: "brawler",
    frameId: "stand_0",
    pos: { x: 300, y: 0, z: 90 },
    facing: 1,
    team: 0,
    playerSlot: 0,
  });
  spawn(state, ctx.registry, {
    defId: "brawler",
    frameId: "stand_0",
    pos: { x: 300 + gap, y: 0, z: 90 },
    facing: -1,
    team: 1,
    playerSlot: 1,
  });
  return state;
}

function advance(
  state: GameState,
  frames: number,
  p0: InputSnapshot,
  p1In: InputSnapshot = input({}),
): GameState {
  let s = state;
  const inputs = new Map([
    [0, p0],
    [1, p1In],
  ]);
  for (let i = 0; i < frames; i++) s = stepGame(s, ctx, inputs);
  return s;
}

const attacker = (s: GameState): Entity => s.entities[0]!;
const victim = (s: GameState): Entity => s.entities[1]!;

/**
 * 一直按著 A 直到守方確實**被打到**，回傳當下的世界。
 *
 * 判斷條件用「掉血」而不是「離開站立格」—— 守方可能一開始就在跳、在走，
 * 用狀態判斷會在還沒挨打時就提早收工，測試於是驗了個空。
 */
function landOneHit(start: GameState): GameState {
  let s = start;
  const hpBefore = victim(s).hp;
  for (let i = 0; i < 20; i++) {
    s = advance(s, 1, input({ A: true }));
    if (victim(s).hp < hpBefore) return s;
  }
  return s;
}

describe("一般命中", () => {
  let hit: GameState;
  beforeEach(() => {
    hit = landOneHit(duel());
  });

  it("扣血並把守方打進受擊格", () => {
    expect(victim(hit).frameId).toBe("hurt");
    expect(victim(hit).hp).toBeLessThan(500);
  });

  it("擊退方向是從攻方推向守方，不是依守方的朝向", () => {
    expect(victim(hit).vel.x).toBeGreaterThan(0);
  });

  it("硬直長度由攻擊方的 hitStun 決定，而不是受擊動畫的長度", () => {
    // punch1 的 hitStun 是 8，而 hurt 格自己的 wait 是 8 的保底值；
    // 這裡驗的是覆寫機制真的接上了。
    expect(victim(hit).frameWaitOverride).toBe(8);
  });

  it("同一擊不會在多幀內重複命中", () => {
    const hpAfterFirst = victim(hit).hp;
    const later = advance(hit, 3, input({}));
    expect(victim(later).hp).toBe(hpAfterFirst);
  });

  it("受擊後能自己回到站立", () => {
    const later = advance(hit, 40, input({}));
    expect(victim(later).frameId).toMatch(/^stand_/);
  });
});

describe("防禦", () => {
  it("按住防禦鍵進入防禦架式，放開就解除", () => {
    let s = advance(duel(), 3, input({}), input({ D: true }));
    expect(victim(s).frameId).toBe("defend");

    s = advance(s, 3, input({}), input({}));
    expect(victim(s).frameId).toMatch(/^stand_/);
  });

  it("擋下攻擊：傷害大幅減免，且不進入受擊格", () => {
    let s = duel();
    for (let i = 0; i < 20; i++) {
      s = advance(s, 1, input({ A: true }), input({ D: true }));
      if (victim(s).frameId === "defend_hit") break;
    }

    expect(victim(s).frameId).toBe("defend_hit");
    expect(victim(s).hp).toBeGreaterThan(499); // 10 傷害 × 0.1 × (1 − 0.9)
    expect(victim(s).defendGauge).toBeGreaterThan(0);
  });

  it("背對攻擊者擋不住", () => {
    const s0 = duel();
    // 直接把守方轉過去背對。用走路轉身會順帶走出拳頭的射程，
    // 那樣測到的是「打不到」而不是「擋不住」。
    victim(s0).facing = 1;
    let s = s0;

    for (let i = 0; i < 20; i++) {
      s = advance(s, 1, input({ A: true }), input({ D: true }));
      if (victim(s).frameId === "hurt" || victim(s).frameId === "defend_hit") break;
    }
    expect(victim(s).frameId).toBe("hurt");
  });
});

describe("破防", () => {
  it("防禦量表累積到門檻就破防，且破防後能自己站起來", () => {
    let s = duel();
    // 直接把量表推到臨界，再擋一下就破 —— 比連打十幾拳可靠也讀得懂。
    victim(s).defendGauge = DEFEND_THRESHOLD - 1;

    for (let i = 0; i < 25; i++) {
      s = advance(s, 1, input({ A: true }), input({ D: true }));
      if (victim(s).frameId === "broken") break;
    }
    expect(victim(s).frameId).toBe("broken");
    expect(victim(s).defendGauge).toBe(0);

    s = advance(s, 30, input({}), input({}));
    expect(victim(s).frameId).toMatch(/^stand_/);
  });
});

describe("浮空、倒地與起身", () => {
  it("fall 量表跨過門檻就被打飛，落地後倒地再起身回到站立", () => {
    let s = duel();
    victim(s).fallGauge = FALL_THRESHOLD - 1;

    s = landOneHit(s);
    expect(victim(s).frameId).toBe("fall_air");
    expect(victim(s).vel.y).toBeLessThan(0); // 確實被拋起，不是原地滑走

    // 浮空 → 落地（可能先彈一下）→ 倒地
    let sawLying = false;
    for (let i = 0; i < 120; i++) {
      s = advance(s, 1, input({}));
      if (victim(s).frameId === "lying") sawLying = true;
      if (sawLying && victim(s).frameId.startsWith("stand")) break;
    }

    expect(sawLying).toBe(true);
    expect(victim(s).frameId).toMatch(/^stand_/);
  });

  it("空中的人一定被打飛，不會懸在半空挨打", () => {
    let s = duel();
    s = advance(s, 1, input({}), input({ J: true }));
    s = advance(s, 6, input({}), input({})); // 讓守方離地

    expect(victim(s).pos.y).toBeLessThan(0);
    expect(victim(s).fallGauge).toBe(0); // 量表還沒累積

    s = landOneHit(s);
    expect(victim(s).frameId).toBe("fall_air");
  });

  it("三段連段以擊飛收尾", () => {
    let s = duel();
    let sawLaunch = false;

    // 連續按 A：命中後靠 cancels 接下一段
    for (let i = 0; i < 60; i++) {
      s = advance(s, 1, input({ A: i % 2 === 0 }));
      if (victim(s).frameId === "fall_air") {
        sawLaunch = true;
        break;
      }
    }

    expect(sawLaunch).toBe(true);
    expect(victim(s).hp).toBeLessThan(500 - 30);
  });
});

describe("抓投", () => {
  /** D→A 觸發抓取，並跑到抓住為止。 */
  function grab(): GameState {
    let s = duel(30);
    s = advance(s, 1, input({ D: true }));
    s = advance(s, 1, input({ A: true }));

    for (let i = 0; i < 20; i++) {
      s = advance(s, 1, input({}));
      if (attacker(s).catching !== null) break;
    }
    return s;
  }

  it("D→A 能抓住對手，雙方互相持有對方 id", () => {
    const s = grab();
    expect(attacker(s).frameId).toBe("catch_hold");
    expect(victim(s).frameId).toBe("caught");
    expect(attacker(s).catching).toBe(victim(s).id);
    expect(victim(s).caughtBy).toBe(attacker(s).id);
  });

  it("被抓者被固定在 cpoint 上", () => {
    const s = grab();
    const a = attacker(s);
    expect(victim(s).pos.x).toBeCloseTo(a.pos.x + 26 * a.facing, 5);
    expect(victim(s).vel).toEqual({ x: 0, y: 0, z: 0 });
    expect(victim(s).facing).toBe(-a.facing);
  });

  it("膝擊會扣血但不會把人從被抓狀態踢出去", () => {
    let s = grab();
    const hpBefore = victim(s).hp;

    s = advance(s, 1, input({ A: true }));
    expect(attacker(s).frameId).toBe("catch_knee");

    s = advance(s, 6, input({}));
    expect(victim(s).hp).toBeLessThan(hpBefore);
    expect(victim(s).caughtBy).toBe(attacker(s).id); // 仍被抓著
  });

  it("按跳躍鍵摔出去：解除關係、對方被拋飛", () => {
    let s = grab();
    s = advance(s, 1, input({ J: true }));
    expect(attacker(s).frameId).toBe("throw_out");

    s = advance(s, 1, input({}));
    expect(attacker(s).catching).toBeNull();
    expect(victim(s).caughtBy).toBeNull();
    expect(victim(s).frameId).toBe("fall_air");
    expect(victim(s).vel.x).toBeGreaterThan(0);
    expect(victim(s).vel.y).toBeLessThan(0);
  });

  it("摔出去之後雙方都回得到站立", () => {
    let s = grab();
    s = advance(s, 1, input({ J: true }));
    s = advance(s, 160, input({}), input({}));

    expect(attacker(s).frameId).toMatch(/^stand_/);
    expect(victim(s).frameId).toMatch(/^stand_/);
  });

  it("抓不到人時有收招硬直，不是零風險", () => {
    let s = duel(400); // 遠得抓不到
    s = advance(s, 1, input({ D: true }));
    s = advance(s, 1, input({ A: true }));
    s = advance(s, 6, input({}));

    expect(attacker(s).frameId).toBe("catch_miss");
    expect(attacker(s).catching).toBeNull();
  });

  it("倒地的人抓不起來", () => {
    let s = duel(30);
    victim(s).fallGauge = FALL_THRESHOLD - 1;
    s = landOneHit(s);

    for (let i = 0; i < 120 && victim(s).frameId !== "lying"; i++) {
      s = advance(s, 1, input({}));
    }
    expect(victim(s).frameId).toBe("lying");

    s = advance(s, 1, input({ D: true }));
    s = advance(s, 10, input({ A: true }));
    expect(attacker(s).catching).toBeNull();
  });
});
