import type { Bone, JointName, Pose, Vec2 } from "../sim/types";

/**
 * 火柴人骨架的拓撲與姿勢庫。
 *
 * 這是刻意的排序決定，不是妥協：色塊看不出「這是出拳還是被打」，
 * 會讓你失去評估手感的能力，而手感是這個專案的唯一目標。
 * 骨架用極少的資料就能表達清楚的動作意圖，日後換成真 sprite 時，
 * 這些關節座標就是「這一幀該長什麼樣」的規格書。
 *
 * 座標原點在角色腳下中心，y 往上為負。L/R 是角色自身的左右，
 * 朝向 -1 時由渲染層鏡射。
 */

export const BONES: readonly Bone[] = [
  { from: "pelvis", to: "neck", width: 4 },
  { from: "neck", to: "shoulderL", width: 3 },
  { from: "neck", to: "shoulderR", width: 3 },
  { from: "shoulderL", to: "elbowL", width: 3 },
  { from: "shoulderR", to: "elbowR", width: 3 },
  { from: "elbowL", to: "handL", width: 3 },
  { from: "elbowR", to: "handR", width: 3 },
  { from: "pelvis", to: "hipL", width: 3 },
  { from: "pelvis", to: "hipR", width: 3 },
  { from: "hipL", to: "kneeL", width: 4 },
  { from: "hipR", to: "kneeR", width: 4 },
  { from: "kneeL", to: "footL", width: 4 },
  { from: "kneeR", to: "footR", width: 4 },
];

export const HEAD_RADIUS = 8;

/** 站立基準姿勢，其餘姿勢都以此為基底做局部覆寫。 */
const BASE: Record<JointName, Vec2> = {
  head: { x: 0, y: -70 },
  neck: { x: 0, y: -60 },
  pelvis: { x: 0, y: -34 },
  shoulderL: { x: -9, y: -58 },
  shoulderR: { x: 9, y: -58 },
  elbowL: { x: -12, y: -47 },
  elbowR: { x: 12, y: -47 },
  handL: { x: -11, y: -35 },
  handR: { x: 11, y: -35 },
  hipL: { x: -6, y: -34 },
  hipR: { x: 6, y: -34 },
  kneeL: { x: -6, y: -18 },
  kneeR: { x: 6, y: -18 },
  footL: { x: -6, y: 0 },
  footR: { x: 6, y: 0 },
};

/** 以站立姿勢為基底建立新姿勢。 */
export function pose(overrides: Partial<Record<JointName, Vec2>>): Pose {
  return { ...BASE, ...overrides };
}

/** 整體上下平移（下蹲、騰空時整個人一起動）。 */
export function shifted(base: Pose, dx: number, dy: number): Pose {
  const out = {} as Record<JointName, Vec2>;
  for (const key of Object.keys(base) as JointName[]) {
    const j = base[key];
    out[key] = { x: j.x + dx, y: j.y + dy };
  }
  return out;
}
