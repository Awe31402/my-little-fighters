import { COMMAND_BUFFER_FRAMES, DOUBLE_TAP_WINDOW } from "../../sim/constants";
import type { Box, EntityDef, FrameDef, Itr, Transition } from "../../sim/types";

/**
 * 角色 #2：施法者。
 *
 * M2 的驗收重點不是招式多花俏，而是**統一 Entity 模型扛不扛得住一顆
 * 真正會動的子彈**：`opoint` 生成、MP 消耗與回復、子彈被近戰打掉、
 * 兩顆子彈對撞抵銷 —— 而且引擎裡不能為了子彈多寫一行特例
 * （PLAN.md §9 M2、§11 風險表最後一列）。
 *
 * 近戰部分刻意做得比 #1 陽春（單發攻擊，沒有三段連段）：這個角色的
 * 定位是「保持距離、靠子彈消耗」，貼身戰本來就不該是它的強項。
 * 移動、跳躍、防禦、受擊、抓投直接沿用跟 #1 相同的結構與數值 ——
 * 那一整套已經在 M1 被 frame-graph 與浸泡測試證明過了，這裡沒有
 * 理由重新發明或重新驗證一次。
 *
 * ⚠️ 所有數值都是首版手感猜測，尚未經過對打校準。
 */

const BODY: Box = { x: -13, y: -74, w: 26, h: 74 };
const BODY_LYING: Box = { x: -34, y: -18, w: 68, h: 18 };
const BODY_LOW: Box = { x: -13, y: -58, w: 26, h: 58 };

function attack(overrides: Partial<Itr> & { box: Box }): Itr {
  return {
    kind: "attack",
    damage: 8,
    fall: 5,
    bdefend: 6,
    knockback: { x: 3, y: 0, z: 0 },
    hitStun: 7,
    blockStun: 4,
    effect: "normal",
    ...overrides,
  };
}

function f(frame: FrameDef): FrameDef {
  return { bdy: [BODY], ...frame };
}

/**
 * 能量彈指令：上 + 攻擊。序列最後一個輸入跟「一般攻擊」共用同一顆按鍵，
 * 這是刻意的 —— MP 不夠時 canAfford 會把這條轉移擋掉，候選名單裡還有
 * defaultTransitions 給的一般攻擊（優先序 26）接手，於是「想放技能但
 * 錢不夠」會自然退化成打一拳，而不是輸入被吃掉、角色僵在原地。
 */
const BLAST_CANCEL: Transition = {
  when: { kind: "command", id: "blast" },
  to: "cast_start",
  priority: 32,
};

export const CASTER: EntityDef = {
  id: "caster",
  name: "施法者",
  health: 460,
  mp: 200,

  walkSpeed: { x: 4, z: 2 },
  runSpeed: { x: 8, z: 1.6 },

  entries: {
    stand: "stand_0",
    walk: "walk_0",
    run: "run_0",
    runStop: "run_stop",
    jump: "jump_prep",
    land: "land",
    attack: "punch_start",
    runAttack: "run_attack_start",
    jumpAttack: "jump_attack",
    defend: "defend",
    defendHit: "defend_hit",
    broken: "broken",
    hurt: "hurt",
    fallAir: "fall_air",
    lying: "lying",
    getup: "getup",
    catchTry: "catch_try",
    caught: "caught",
  },

  commands: [
    { id: "run_right", sequence: [{ t: "dir", dir: "R" }, { t: "dir", dir: "R" }], windowFrames: DOUBLE_TAP_WINDOW },
    { id: "run_left", sequence: [{ t: "dir", dir: "L" }, { t: "dir", dir: "L" }], windowFrames: DOUBLE_TAP_WINDOW },
    { id: "catch", sequence: [{ t: "btn", btn: "D" }, { t: "btn", btn: "A" }], windowFrames: COMMAND_BUFFER_FRAMES + 4 },
    { id: "blast", sequence: [{ t: "dir", dir: "U" }, { t: "btn", btn: "A" }], windowFrames: COMMAND_BUFFER_FRAMES + 6 },
  ],

  frames: Object.fromEntries(
    [
      // ── 移動 ────────────────────────────────────────────────
      f({ id: "stand_0", pose: "stand_0", wait: 10, next: "stand_1", behavior: { kind: "stand" }, cancels: [BLAST_CANCEL] }),
      f({ id: "stand_1", pose: "stand_1", wait: 10, next: "stand_0", behavior: { kind: "stand" }, cancels: [BLAST_CANCEL] }),

      f({ id: "walk_0", pose: "walk_0", wait: 5, next: "walk_1", behavior: { kind: "walk" }, cancels: [BLAST_CANCEL] }),
      f({ id: "walk_1", pose: "walk_1", wait: 5, next: "walk_2", behavior: { kind: "walk" }, cancels: [BLAST_CANCEL] }),
      f({ id: "walk_2", pose: "walk_2", wait: 5, next: "walk_3", behavior: { kind: "walk" }, cancels: [BLAST_CANCEL] }),
      f({ id: "walk_3", pose: "walk_3", wait: 5, next: "walk_0", behavior: { kind: "walk" }, cancels: [BLAST_CANCEL] }),

      f({ id: "run_0", pose: "run_0", wait: 3, next: "run_1", behavior: { kind: "run" } }),
      f({ id: "run_1", pose: "run_1", wait: 3, next: "run_2", behavior: { kind: "run" } }),
      f({ id: "run_2", pose: "run_2", wait: 3, next: "run_0", behavior: { kind: "run" } }),
      f({ id: "run_stop", pose: "run_stop", wait: 6, next: "stand_0", behavior: { kind: "stand" } }),

      f({ id: "jump_prep", pose: "crouch", wait: 3, next: "jump_rise", behavior: { kind: "airborne" }, bdy: [BODY_LOW] }),
      f({
        id: "jump_rise",
        pose: "airborne",
        wait: 1,
        next: "jump_air",
        behavior: { kind: "airborne" },
        velocity: { y: -16.3 },
      }),
      f({
        id: "jump_air",
        pose: "airborne",
        wait: 1,
        next: "loop",
        behavior: { kind: "airborne" },
        cancels: [{ when: { kind: "button", button: "A" }, to: "jump_attack", priority: 50 }],
      }),
      f({ id: "land", pose: "crouch", wait: 4, next: "stand_0", behavior: { kind: "stand" }, bdy: [BODY_LOW] }),

      // ── 近戰（單發，收招硬直較長，這個角色不靠貼身戰吃飯）───────
      f({ id: "punch_start", pose: "punch1_start", wait: 4, next: "punch_hit", behavior: { kind: "attack" } }),
      f({
        id: "punch_hit",
        pose: "punch1_hit",
        wait: 3,
        next: "punch_end",
        behavior: { kind: "attack" },
        itr: [attack({ box: { x: 14, y: -64, w: 32, h: 20 } })],
      }),
      f({ id: "punch_end", pose: "punch1_start", wait: 16, next: "stand_0", behavior: { kind: "attack" } }),

      f({ id: "run_attack_start", pose: "run_1", wait: 2, next: "run_attack_hit", behavior: { kind: "attack" }, velocity: { x: 6 } }),
      f({
        id: "run_attack_hit",
        pose: "run_attack_hit",
        wait: 5,
        next: "run_attack_end",
        behavior: { kind: "attack" },
        itr: [attack({ box: { x: 12, y: -62, w: 36, h: 28 }, damage: 12, fall: 20, bdefend: 10, knockback: { x: 6, y: -2, z: 0 }, hitStun: 10 })],
      }),
      f({ id: "run_attack_end", pose: "run_stop", wait: 14, next: "stand_0", behavior: { kind: "attack" } }),

      f({
        id: "jump_attack",
        pose: "jump_attack_hit",
        wait: 8,
        next: "jump_air",
        behavior: { kind: "airborne" },
        itr: [attack({ box: { x: 10, y: -46, w: 34, h: 32 }, damage: 12, fall: 18, bdefend: 8, knockback: { x: 4, y: 0, z: 0 }, hitStun: 9 })],
      }),

      // ── 能量彈：起手聚氣 / 生效放出 / 收招 ──────────────────────
      // MP 消耗掛在起手格 —— 一旦踏進這格就算出手，不因中途被打斷而退費。
      f({ id: "cast_start", pose: "cast_start", wait: 6, next: "cast_hit", behavior: { kind: "attack" }, mpCost: 40 }),
      f({
        id: "cast_hit",
        pose: "cast_hit",
        wait: 4,
        next: "cast_end",
        behavior: { kind: "attack" },
        opoint: [
          {
            at: { x: 20, y: -46, z: 0 },
            spawn: "energy_ball",
            frame: "fly",
            velocity: { x: 10, y: 0, z: 0 },
            facing: "same",
          },
        ],
      }),
      f({ id: "cast_end", pose: "cast_end", wait: 10, next: "stand_0", behavior: { kind: "attack" } }),

      // ── 防禦 ────────────────────────────────────────────────
      f({ id: "defend", pose: "defend", wait: 1, next: "loop", behavior: { kind: "defend", absorb: 0.9 } }),
      f({ id: "defend_hit", pose: "defend_hit", wait: 4, next: "defend", behavior: { kind: "defend", absorb: 0.9 } }),
      f({ id: "broken", pose: "broken", wait: 24, next: "stand_0", behavior: { kind: "recover" } }),

      // ── 受擊與倒地 ──────────────────────────────────────────
      f({ id: "hurt", pose: "hurt", wait: 8, next: "stand_0", behavior: { kind: "hurt" } }),
      f({ id: "fall_air", pose: "fall_air", wait: 1, next: "loop", behavior: { kind: "fall" } }),
      f({ id: "lying", pose: "lying", wait: 34, next: "getup", behavior: { kind: "lying" }, bdy: [BODY_LYING] }),
      f({ id: "getup", pose: "getup", wait: 12, next: "stand_0", behavior: { kind: "recover" }, bdy: [BODY_LOW] }),

      // ── 抓投（精簡版：沒有膝擊/後摔分支，逾時自動摔出去）──────────
      f({
        id: "catch_try",
        pose: "catch_try",
        wait: 5,
        next: "catch_miss",
        behavior: { kind: "attack" },
        itr: [
          {
            kind: "catch",
            box: { x: 14, y: -66, w: 28, h: 44 },
            damage: 0,
            fall: 0,
            bdefend: 0,
            knockback: { x: 0, y: 0, z: 0 },
            hitStun: 0,
            blockStun: 0,
            effect: "normal",
            onHitSelfFrame: "catch_hold",
          },
        ],
      }),
      f({ id: "catch_miss", pose: "catch_try", wait: 14, next: "stand_0", behavior: { kind: "recover" } }),
      f({
        id: "catch_hold",
        pose: "catch_hold",
        wait: 60,
        next: "throw_out",
        behavior: { kind: "catching" },
        cpoint: { at: { x: 26, y: -4, z: 0 }, victimFacing: "opposite" },
      }),
      f({
        id: "throw_out",
        pose: "throw_out",
        wait: 10,
        next: "stand_0",
        behavior: { kind: "attack" },
        throwVictim: { velocity: { x: 11, y: -8, z: 0 } },
      }),
      f({ id: "caught", pose: "caught", wait: 90, next: "fall_air", behavior: { kind: "caught" } }),
    ].map((frame) => [frame.id, frame]),
  ),
};
