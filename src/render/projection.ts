import type { CameraState, Vec2, Vec3 } from "../sim/types";

/**
 * 世界座標 → 螢幕座標。
 *
 * LF2 的假 3D 就是把深度直接加到螢幕的垂直位置上：站得越前面（z 越大），
 * 畫得越下面。玩家判斷深度靠的正是這個垂直位移 ——
 * 這也是為什麼相機不能做縮放（會讓這個唯一的深度線索失真）。
 */

/** z = 0 的地面在畫面上的基準高度。 */
export const GROUND_BASELINE = 320;

export function project(pos: Vec3, camera: CameraState): Vec2 {
  return {
    x: pos.x - camera.x,
    y: GROUND_BASELINE + pos.z + pos.y - camera.y,
  };
}

/** 線性內插，供渲染在兩個模擬幀之間補格（只讀，不寫回狀態）。 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}
