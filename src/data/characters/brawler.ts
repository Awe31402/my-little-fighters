import { COMMAND_BUFFER_FRAMES, DOUBLE_TAP_WINDOW } from "../../sim/constants";
import type { Box, EntityDef, FrameDef, Itr } from "../../sim/types";

/**
 * 角色 #1：基準拳手。
 *
 * 這是 M1 的全部 —— 「每個角色要買到一項引擎能力」，而 #1 買的是
 * **完整的攻防循環**：連段、跑攻、跳攻、防禦、破防、受擊、浮空、
 * 倒地、起身、抓投。#1 沒有完全收尾之前不開 #2（PLAN.md §9）。
 *
 * 引擎的裂縫幾乎都藏在「被打之後怎麼回到中立」，所以這份資料裡
 * 受擊相關的格子比攻擊格子還多，那不是失衡，那就是重點。
 *
 * ⚠️ 所有數值都是首版手感猜測，尚未經過對打校準。
 */

/** 站立時的身體受擊盒。 */
const BODY: Box = { x: -13, y: -74, w: 26, h: 74 };
/** 倒地時攤平的受擊盒 —— 打地板打得到，但比站著難命中。 */
const BODY_LYING: Box = { x: -34, y: -18, w: 68, h: 18 };
/** 蹲低時的受擊盒。 */
const BODY_LOW: Box = { x: -13, y: -58, w: 26, h: 58 };

/** 攻擊盒的共同預設，讓每一招只需要寫出它與眾不同的地方。 */
function attack(overrides: Partial<Itr> & { box: Box }): Itr {
  return {
    kind: "attack",
    damage: 10,
    fall: 6,
    bdefend: 8,
    knockback: { x: 3, y: 0, z: 0 },
    hitStun: 8,
    blockStun: 5,
    effect: "normal",
    ...overrides,
  };
}

/** 補上預設的身體盒 —— 沒有 bdy 的格子是打不到的，那幾乎總是筆誤。 */
function f(frame: FrameDef): FrameDef {
  return { bdy: [BODY], ...frame };
}

export const BRAWLER: EntityDef = {
  id: "brawler",
  name: "基準拳手",
  health: 500,
  mp: 500,

  walkSpeed: { x: 4, z: 2 },
  runSpeed: { x: 9, z: 1.6 },

  entries: {
    stand: "stand_0",
    walk: "walk_0",
    run: "run_0",
    runStop: "run_stop",
    jump: "jump_prep",
    land: "land",
    attack: "punch1_start",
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
    // 防禦鍵接攻擊鍵 = 抓取。窗口比緩衝略長，避免手速稍慢就變成「防禦然後出拳」。
    { id: "catch", sequence: [{ t: "btn", btn: "D" }, { t: "btn", btn: "A" }], windowFrames: COMMAND_BUFFER_FRAMES + 4 },
  ],

  frames: Object.fromEntries(
    [
      // ── 移動 ────────────────────────────────────────────────
      f({ id: "stand_0", pose: "stand_0", wait: 10, next: "stand_1", behavior: { kind: "stand" } }),
      f({ id: "stand_1", pose: "stand_1", wait: 10, next: "stand_0", behavior: { kind: "stand" } }),

      f({ id: "walk_0", pose: "walk_0", wait: 5, next: "walk_1", behavior: { kind: "walk" } }),
      f({ id: "walk_1", pose: "walk_1", wait: 5, next: "walk_2", behavior: { kind: "walk" } }),
      f({ id: "walk_2", pose: "walk_2", wait: 5, next: "walk_3", behavior: { kind: "walk" } }),
      f({ id: "walk_3", pose: "walk_3", wait: 5, next: "walk_0", behavior: { kind: "walk" } }),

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
        // 空中攻擊只在滯空迴圈開放，不在起跳預備 —— 否則按 A 會直接吃掉整個跳躍。
        cancels: [{ when: { kind: "button", button: "A" }, to: "jump_attack", priority: 50 }],
      }),
      f({ id: "land", pose: "crouch", wait: 4, next: "stand_0", behavior: { kind: "stand" }, bdy: [BODY_LOW] }),

      // ── 三段連段 ────────────────────────────────────────────
      // 每一招都是 起手 / 生效 / 收招。只有生效格帶 itr；
      // 起手與收招是留給對手的反應空間，砍掉它們格鬥就只剩比誰按得快。
      f({ id: "punch1_start", pose: "punch1_start", wait: 3, next: "punch1_hit", behavior: { kind: "attack" } }),
      f({
        id: "punch1_hit",
        pose: "punch1_hit",
        wait: 3,
        next: "punch1_end",
        behavior: { kind: "attack" },
        itr: [attack({ box: { x: 14, y: -64, w: 34, h: 20 } })],
        // 生效格**不開**取消窗：轉移在 step 3、判定在 step 8，
        // 若這裡開放取消，按著 A 會在判定發生前就跳走，這一拳永遠打不到人。
        // 取消窗一律開在收招格。
      }),
      f({
        id: "punch1_end",
        pose: "punch1_start",
        wait: 7,
        next: "stand_0",
        behavior: { kind: "attack" },
        cancels: [{ when: { kind: "button", button: "A" }, to: "punch2_start", priority: 50 }],
      }),

      f({ id: "punch2_start", pose: "stand_0", wait: 2, next: "punch2_hit", behavior: { kind: "attack" } }),
      f({
        id: "punch2_hit",
        pose: "punch2_hit",
        wait: 3,
        next: "punch2_end",
        behavior: { kind: "attack" },
        itr: [attack({ box: { x: 14, y: -66, w: 34, h: 20 }, damage: 12, fall: 8, bdefend: 10, knockback: { x: 4, y: 0, z: 0 }, hitStun: 9 })],
      }),
      f({
        id: "punch2_end",
        pose: "punch2_hit",
        wait: 8,
        next: "stand_0",
        behavior: { kind: "attack" },
        cancels: [{ when: { kind: "button", button: "A" }, to: "punch3_start", priority: 50 }],
      }),

      f({ id: "punch3_start", pose: "punch1_start", wait: 4, next: "punch3_hit", behavior: { kind: "attack" } }),
      f({
        id: "punch3_hit",
        pose: "punch3_hit",
        wait: 4,
        next: "punch3_end",
        behavior: { kind: "attack" },
        // fall 55 是刻意的：前兩拳累積 14，第三下就跨過 60 的浮空門檻。
        // 連段以擊飛收尾，攻方換取距離、守方脫離壓制 —— 這是攻防的呼吸。
        itr: [attack({ box: { x: 16, y: -56, w: 40, h: 26 }, damage: 20, fall: 55, bdefend: 16, knockback: { x: 9, y: -4, z: 0 }, hitStun: 14, blockStun: 8 })],
      }),
      f({ id: "punch3_end", pose: "punch1_start", wait: 14, next: "stand_0", behavior: { kind: "attack" } }),

      // ── 跑動攻擊 ────────────────────────────────────────────
      f({ id: "run_attack_start", pose: "run_1", wait: 2, next: "run_attack_hit", behavior: { kind: "attack" }, velocity: { x: 7 } }),
      f({
        id: "run_attack_hit",
        pose: "run_attack_hit",
        wait: 5,
        next: "run_attack_end",
        behavior: { kind: "attack" },
        itr: [attack({ box: { x: 12, y: -62, w: 38, h: 30 }, damage: 18, fall: 30, bdefend: 14, knockback: { x: 7, y: -3, z: 0 }, hitStun: 12, blockStun: 7 })],
      }),
      f({ id: "run_attack_end", pose: "run_stop", wait: 13, next: "stand_0", behavior: { kind: "attack" } }),

      // ── 空中攻擊 ────────────────────────────────────────────
      // behavior 維持 airborne，所以照樣受重力、照樣由引擎接落地轉移。
      f({
        id: "jump_attack",
        pose: "jump_attack_hit",
        wait: 8,
        next: "jump_air",
        behavior: { kind: "airborne" },
        itr: [attack({ box: { x: 10, y: -46, w: 36, h: 34 }, damage: 16, fall: 25, bdefend: 12, knockback: { x: 5, y: 0, z: 0 }, hitStun: 11 })],
      }),

      // ── 防禦 ────────────────────────────────────────────────
      f({ id: "defend", pose: "defend", wait: 1, next: "loop", behavior: { kind: "defend", absorb: 0.9 } }),
      // 擋下後仍是防禦狀態，所以能連續擋 —— 但 blockStun 會覆寫 wait，
      // 讓被擋的一方保有主動權。
      f({ id: "defend_hit", pose: "defend_hit", wait: 4, next: "defend", behavior: { kind: "defend", absorb: 0.9 } }),
      f({ id: "broken", pose: "broken", wait: 24, next: "stand_0", behavior: { kind: "recover" } }),

      // ── 受擊與倒地 ──────────────────────────────────────────
      // wait 會被攻擊方的 hitStun 覆寫；這裡的 8 只是沒人指定時的保底。
      f({ id: "hurt", pose: "hurt", wait: 8, next: "stand_0", behavior: { kind: "hurt" } }),
      f({ id: "fall_air", pose: "fall_air", wait: 1, next: "loop", behavior: { kind: "fall" } }),
      f({ id: "lying", pose: "lying", wait: 34, next: "getup", behavior: { kind: "lying" }, bdy: [BODY_LYING] }),
      f({ id: "getup", pose: "getup", wait: 12, next: "stand_0", behavior: { kind: "recover" }, bdy: [BODY_LOW] }),

      // ── 抓投 ────────────────────────────────────────────────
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
      // 抓空要有代價，否則抓取變成零風險的萬用起手。
      f({ id: "catch_miss", pose: "catch_try", wait: 14, next: "stand_0", behavior: { kind: "recover" } }),

      f({
        id: "catch_hold",
        pose: "catch_hold",
        wait: 70,
        // 安全閥：抓著不動七十幀就自動摔出去。這條 next 同時保證
        // 「抓取」在 frame 圖上不是死狀態 —— 不靠對手做任何事就能離開。
        next: "throw_out",
        behavior: { kind: "catching" },
        cpoint: { at: { x: 26, y: -4, z: 0 }, victimFacing: "opposite" },
        cancels: [
          { when: { kind: "button", button: "A" }, to: "catch_knee", priority: 50 },
          { when: { kind: "button", button: "J" }, to: "throw_out", priority: 48 },
          { when: { kind: "direction", dir: "backward" }, to: "throw_back", priority: 46 },
        ],
      }),
      f({
        id: "catch_knee",
        pose: "catch_knee",
        wait: 7,
        next: "catch_hold",
        behavior: { kind: "catching" },
        cpoint: { at: { x: 26, y: -4, z: 0 }, victimFacing: "opposite" },
        // 打自己抓住的人：combat 會只扣血、不把對方踢出被抓狀態。
        itr: [attack({ box: { x: 12, y: -50, w: 30, h: 22 }, damage: 12, fall: 0, bdefend: 0, knockback: { x: 0, y: 0, z: 0 }, hitStun: 0 })],
      }),
      f({
        id: "throw_out",
        pose: "throw_out",
        wait: 10,
        next: "stand_0",
        behavior: { kind: "attack" },
        throwVictim: { velocity: { x: 12, y: -9, z: 0 } },
      }),
      f({
        id: "throw_back",
        pose: "throw_out",
        wait: 10,
        next: "stand_0",
        behavior: { kind: "attack" },
        throwVictim: { velocity: { x: -11, y: -8, z: 0 } },
      }),

      // 被抓：wait 90 是掙脫的安全閥，避免抓人者卡住時被永久壓制。
      f({ id: "caught", pose: "caught", wait: 90, next: "fall_air", behavior: { kind: "caught" } }),
    ].map((frame) => [frame.id, frame]),
  ),
};
