/**
 * 按鍵綁定是**資料**，不是硬寫的 switch（PLAN.md §6）。
 *
 * 這一版還沒有重綁定 UI，但綁定表從第一天就可替換 ——
 * 之後要加設定畫面時不需要動輸入系統本身。
 */

export interface KeyBinding {
  up: string;
  down: string;
  left: string;
  right: string;
  /** 攻擊 */
  A: string;
  /** 跳躍 */
  J: string;
  /** 防禦 */
  D: string;
}

/**
 * 已知限制：多人擠一個鍵盤會撞到 ghosting —— 多數薄膜鍵盤同時只認約 6 鍵，
 * 兩人的方向鍵加功能鍵很容易超過。這是原版 LF2 也有的真實限制，
 * 不特別處理；Gamepad 才是實質解法（PLAN.md §6）。
 */
export const DEFAULT_KEYBOARD_BINDINGS: Readonly<Record<number, KeyBinding>> = {
  0: {
    up: "ArrowUp",
    down: "ArrowDown",
    left: "ArrowLeft",
    right: "ArrowRight",
    A: "KeyJ",
    J: "KeyK",
    D: "KeyL",
  },
  1: {
    up: "KeyW",
    down: "KeyS",
    left: "KeyA",
    right: "KeyD",
    A: "KeyF",
    J: "KeyG",
    D: "KeyH",
  },
};

/** 手把按鍵索引（standard gamepad mapping）。 */
export interface PadBinding {
  A: number;
  J: number;
  D: number;
}

export const DEFAULT_PAD_BINDING: PadBinding = {
  A: 2, // X / □
  J: 0, // A / ✕
  D: 1, // B / ○
};

/** 類比搖桿超過此值才算按下方向。 */
export const PAD_AXIS_DEADZONE = 0.5;
