import type { SceneDef } from "../sim/types";

/**
 * M0 的訓練場。
 *
 * 場景寬度剛好等於一個畫面 —— VS 第一版是固定相機、不卷軸（PLAN.md §2 #8）。
 * 但 `width` 與 `zBoundary` 從第一天就是場景資料的欄位，
 * 所以日後 Stage 模式接上 FollowCamera 時，場景格式不需要改。
 */
export const TRAINING: SceneDef = {
  id: "training",
  width: 794,
  zBoundary: { min: 0, max: 170 },
};

export const SCENES: Readonly<Record<string, SceneDef>> = {
  [TRAINING.id]: TRAINING,
};
