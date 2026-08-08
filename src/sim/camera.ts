import type { CameraState, GameState, SceneDef } from "./types";

/**
 * 相機是**模式的性質，不是引擎的性質**（PLAN.md §2 #8）。
 *
 * VS 第一版就是單畫面、不卷軸，所以只實作 FixedCamera；
 * 但相機是一個可抽換的策略而不是寫死的邏輯，成本大約十行，
 * 卻讓日後 Stage 模式的橫向卷軸那條路不被堵死。
 */
export type CameraStrategy = (
  state: GameState,
  scene: SceneDef,
  viewportWidth: number,
) => CameraState;

/** 固定相機：畫面不卷軸，場景寬度剛好等於一個畫面。 */
export const fixedCamera: CameraStrategy = () => ({ x: 0, y: 0 });

/**
 * 跟隨相機：Stage 模式需要，M0 不實作。
 *
 * 實作時記得 LF2 的相機不是單純跟隨中點 —— 它有死區、緩動、
 * 以及朝移動方向的領先權重，那些細節決定畫面會不會暈。
 */
