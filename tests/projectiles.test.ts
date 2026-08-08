import { describe, expect, it } from "vitest";
import { input, testContext, SCENE_ID, SEED } from "./helpers";
import { MP_REGEN_PER_FRAME } from "../src/sim/constants";
import { createState, spawn } from "../src/sim/state";
import type { SpawnOptions } from "../src/sim/state";
import { stepGame } from "../src/sim/step";
import type { Entity, GameState, InputSnapshot } from "../src/sim/types";

/**
 * M2 驗收（PLAN.md §9）：
 *
 *   - 子彈能被近戰打掉、兩顆子彈能對撞抵銷
 *   - 這才是真正的驗收條件：引擎中沒有為子彈新增任何 `if (isProjectile)` 分支——
 *     子彈被打掉、對撞抵銷，全部是 itr × bdy 判定系統原有規則的自然結果
 *   - MP 消耗與回復正確
 *
 * 子彈相關的測試刻意直接用 spawn() 擺好位置，而不是每個案例都重新走一次
 * 施法指令 —— 跟 combat.test.ts 的 duel() 一樣的理由：精準控制距離，
 * 測的是判定系統本身，不是「角色到底走不走得到那個位置」。
 * 只有第一組測試（施法本身）才需要真的走過指令辨識與 opoint 生成的完整路徑。
 */

const ctx = testContext();

function advance(
  state: GameState,
  frames: number,
  p0: InputSnapshot,
  p1: InputSnapshot = input({}),
): GameState {
  let s = state;
  const inputs = new Map([
    [0, p0],
    [1, p1],
  ]);
  for (let i = 0; i < frames; i++) s = stepGame(s, ctx, inputs);
  return s;
}

const first = (s: GameState): Entity => s.entities[0]!;
const bullets = (s: GameState): Entity[] => s.entities.filter((e) => e.defId === "energy_ball");

function casterDuel(gap = 46): GameState {
  const state = createState(SCENE_ID, SEED);
  spawn(state, ctx.registry, {
    defId: "caster",
    frameId: "stand_0",
    pos: { x: 300, y: 0, z: 90 },
    facing: 1,
    team: 0,
    playerSlot: 0,
  });
  spawn(state, ctx.registry, {
    defId: "caster",
    frameId: "stand_0",
    pos: { x: 300 + gap, y: 0, z: 90 },
    facing: -1,
    team: 1,
    playerSlot: 1,
  });
  return state;
}

/** 依序按「上」再按「攻擊」觸發 blast 指令，跑到子彈實際生成為止。 */
function cast(state: GameState): GameState {
  let s = state;
  s = advance(s, 1, input({ up: true }));
  s = advance(s, 1, input({ A: true }));
  for (let i = 0; i < 15 && bullets(s).length === 0; i++) {
    s = advance(s, 1, input({}));
  }
  return s;
}

describe("能量彈施放", () => {
  it("Up+A 觸發施法，進入起手格時立刻扣 MP", () => {
    let s = casterDuel();
    const mpBefore = first(s).mp;
    s = advance(s, 1, input({ up: true }));
    s = advance(s, 1, input({ A: true }));
    expect(first(s).frameId).toBe("cast_start");
    // MP 每幀都會回復一點（tickGauges 在同一步的扣款之後才跑），
    // 所以驗的是「扣了 40」而不是「剛好停在扣完的那個數字」。
    expect(first(s).mp).toBeCloseTo(mpBefore - 40 + MP_REGEN_PER_FRAME, 5);
  });

  it("生效格會透過 opoint 生成一顆子彈，位置/隊伍/歸屬/朝向都對", () => {
    const s = cast(casterDuel());
    expect(bullets(s)).toHaveLength(1);

    const caster = first(s);
    const bullet = bullets(s)[0]!;
    expect(bullet.team).toBe(caster.team);
    expect(bullet.owner).toBe(caster.id);
    expect(bullet.facing).toBe(caster.facing);
    // opoint.at = {x:20,...}，caster 朝右（facing=1），子彈應該生成在前方。
    expect(bullet.pos.x).toBeGreaterThan(caster.pos.x);
    // opoint.velocity = {x:10,...}，朝向會乘上 facing。
    expect(bullet.vel.x).toBeCloseTo(10 * caster.facing, 5);
  });

  it("MP 不夠時 cancel 被 canAfford 擋下，退化成一般攻擊而不是卡住不動", () => {
    let s = casterDuel();
    first(s).mp = 10; // 不夠付 40
    const mpBefore = first(s).mp;

    s = advance(s, 1, input({ up: true }));
    s = advance(s, 1, input({ A: true }));

    expect(first(s).frameId).not.toBe("cast_start");
    expect(first(s).frameId).toBe("punch_start"); // defaultTransitions 的一般攻擊接手
    expect(first(s).mp).toBeCloseTo(mpBefore + 2 * MP_REGEN_PER_FRAME, 5); // 沒扣錢，只有兩幀的自然回復
  });

  it("MP 會隨時間回復（MP_REGEN_PER_FRAME）", () => {
    let s = casterDuel();
    s = advance(s, 1, input({ up: true }));
    s = advance(s, 1, input({ A: true }));
    const afterCast = first(s).mp;

    s = advance(s, 100, input({}));
    expect(first(s).mp).toBeGreaterThan(afterCast);
  });
});

const BULLET_SPAWN: SpawnOptions = {
  defId: "energy_ball",
  frameId: "fly",
  pos: { x: 0, y: -46, z: 90 },
  facing: 1,
  team: 0,
  owner: null,
  playerSlot: null,
};

describe("子彈碰撞", () => {
  it("近戰命中會讓飛行中的子彈破裂，並在破裂格結束後徹底消失", () => {
    const state = createState(SCENE_ID, SEED);
    spawn(state, ctx.registry, {
      defId: "brawler",
      frameId: "stand_0",
      pos: { x: 300, y: 0, z: 90 },
      facing: 1,
      team: 1,
      playerSlot: 0,
    });
    // 擺在 brawler 直拳生效格的命中範圍正中央（punch1_hit box x:[314,348] y:[-64,-44]）。
    spawn(state, ctx.registry, {
      ...BULLET_SPAWN,
      pos: { x: 331, y: -54, z: 90 },
      team: 0,
    });

    let s = state;
    for (let i = 0; i < 10 && bullets(s)[0]?.frameId === "fly"; i++) {
      s = advance(s, 1, input({ A: true }));
    }
    expect(bullets(s)).toHaveLength(1);
    expect(bullets(s)[0]!.frameId).toBe("break");

    s = advance(s, 6, input({}));
    expect(bullets(s)).toHaveLength(0);
  });

  it("兩顆對向飛行、不同隊伍的子彈相撞會互相抵銷", () => {
    const state = createState(SCENE_ID, SEED);
    // 兩顆一開始就擺在會重疊的位置（子彈判定盒 ±8px）——彈速夠快的話，
    // 單一模擬幀內可能直接「穿過」對方而沒有任何一刻真正重疊（離散碰撞的
    // tunnelling），所以這裡用小速度確保積分後盒子仍然重疊，測的是
    // 「重疊了會發生什麼」而不是連續碰撞偵測（那是另一個問題，不在 M2 範圍）。
    spawn(state, ctx.registry, { ...BULLET_SPAWN, pos: { x: 300, y: -46, z: 90 }, facing: 1, team: 0 });
    spawn(state, ctx.registry, { ...BULLET_SPAWN, pos: { x: 300, y: -46, z: 90 }, facing: -1, team: 1 });
    bullets(state)[0]!.vel = { x: 3, y: 0, z: 0 };
    bullets(state)[1]!.vel = { x: -3, y: 0, z: 0 };

    const s = advance(state, 1, input({}));
    expect(bullets(s)).toHaveLength(2);
    expect(bullets(s).every((b) => b.frameId === "break")).toBe(true);

    const gone = advance(s, 6, input({}));
    expect(bullets(gone)).toHaveLength(0);
  });

  it("同隊子彈互不影響（team 判定沿用一般碰撞規則，沒有為子彈另開特例）", () => {
    const state = createState(SCENE_ID, SEED);
    spawn(state, ctx.registry, { ...BULLET_SPAWN, pos: { x: 300, y: -46, z: 90 }, facing: 1, team: 0 });
    spawn(state, ctx.registry, { ...BULLET_SPAWN, pos: { x: 304, y: -46, z: 90 }, facing: -1, team: 0 });

    const s = advance(state, 1, input({}));
    expect(bullets(s).every((b) => b.frameId === "fly")).toBe(true);
  });

  it("沒打中任何東西的子彈會在自己的生命週期結束後自動消失", () => {
    const state = createState(SCENE_ID, SEED);
    spawn(state, ctx.registry, { ...BULLET_SPAWN, pos: { x: 300, y: -46, z: 90 } });

    const s = advance(state, 55, input({}));
    expect(bullets(s)).toHaveLength(0);
  });
});
