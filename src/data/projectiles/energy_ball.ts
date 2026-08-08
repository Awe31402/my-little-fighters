import type { Box, EntityDef, Itr } from "../../sim/types";

/**
 * 子彈 def —— 跟角色共用完全相同的 `EntityDef` 型別（PLAN.md §4.4）。
 *
 * 這是 M2 的核心驗收：沒有為它加任何專屬欄位，引擎裡也沒有一行
 * `if (isProjectile)`。它會被近戰打散、會跟另一顆子彈對撞抵銷，
 * 全都是判定系統（itr × bdy，見 collision.ts）原有規則的自然結果。
 *
 * `entries` 裡大多數欄位在子彈身上不會被玩法實際觸發（子彈沒有
 * playerSlot，引擎不會替它做移動/攻擊/防禦的預設轉移），但型別
 * 要求每個 EntityDef 都要填齊，所以統一指到 `break`——語意上也
 * 說得通：對一顆子彈而言，任何「不是正常飛行」的結果就是破裂消失。
 */

const HIT_BOX: Box = { x: -8, y: -8, w: 16, h: 16 };

const HIT: Itr = {
  kind: "attack",
  box: HIT_BOX,
  damage: 8,
  fall: 10,
  bdefend: 6,
  knockback: { x: 5, y: -1, z: 0 },
  hitStun: 10,
  blockStun: 6,
  effect: "normal",
};

export const ENERGY_BALL: EntityDef = {
  id: "energy_ball",
  name: "能量彈",
  health: 1,
  mp: 0,

  walkSpeed: { x: 0, z: 0 },
  runSpeed: { x: 0, z: 0 },

  entries: {
    stand: "fly",
    walk: "fly",
    run: "fly",
    runStop: "fly",
    jump: "fly",
    land: "fly",
    attack: "fly",
    runAttack: "fly",
    jumpAttack: "fly",
    defend: "fly",
    defendHit: "break",
    broken: "break",
    hurt: "break",
    fallAir: "break",
    lying: "break",
    getup: "fly",
    catchTry: "fly",
    caught: "break",
  },

  commands: [],

  frames: {
    // 飛行中：直線彈道（physics.ts 對 behavior "projectile" 不施加重力與摩擦力）。
    // wait=50 是子彈的生命週期上限 —— 沒打中人也會在約 0.83 秒後自行破裂消失，
    // 避免無限存活的子彈累積。
    fly: {
      id: "fly",
      pose: "energy_fly",
      wait: 50,
      next: "break",
      behavior: { kind: "projectile" },
      bdy: [HIT_BOX],
      itr: [HIT],
    },
    // 破裂：不帶 itr —— 已經爆炸的子彈不該再造成第二次傷害。
    break: {
      id: "break",
      pose: "energy_break",
      wait: 4,
      next: "destroy",
      behavior: { kind: "projectile" },
      bdy: [HIT_BOX],
    },
  },
};
