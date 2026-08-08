import { BONES, HEAD_RADIUS } from "../data/skeleton";
import type { JointName, Pose, Vec2 } from "../sim/types";

/**
 * 骨架繪製。
 *
 * 姿勢是離散的（一格一個 pose，不做關節插值）—— 只有實體的位置會在
 * 兩個模擬幀之間內插。動作的清脆感來自幀本身，補間反而會糊掉打擊感。
 */

export interface SkeletonStyle {
  stroke: string;
  fill: string;
}

/** 把角色本地座標的關節換算到螢幕（含朝向鏡射）。 */
function toScreen(joint: Vec2, origin: Vec2, facing: -1 | 1): Vec2 {
  return { x: origin.x + joint.x * facing, y: origin.y + joint.y };
}

export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  origin: Vec2,
  facing: -1 | 1,
  style: SkeletonStyle,
): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = style.stroke;

  for (const bone of BONES) {
    const from = toScreen(pose[bone.from], origin, facing);
    const to = toScreen(pose[bone.to], origin, facing);
    ctx.lineWidth = bone.width;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  const head = toScreen(pose.head, origin, facing);
  ctx.fillStyle = style.fill;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(head.x, head.y, HEAD_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 朝向指示：在頭部前緣點一個小點，讓「面向哪邊」一眼可辨。
  ctx.fillStyle = style.stroke;
  ctx.beginPath();
  ctx.arc(head.x + HEAD_RADIUS * 0.55 * facing, head.y - 1, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** 腳下的橢圓陰影，用來補強「站在地面哪個深度」的線索。 */
export function drawShadow(
  ctx: CanvasRenderingContext2D,
  groundScreen: Vec2,
  height: number,
): void {
  // 離地越高，影子越小越淡。
  const t = Math.min(1, height / 120);
  ctx.save();
  ctx.globalAlpha = 0.28 * (1 - t * 0.7);
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.ellipse(groundScreen.x, groundScreen.y, 14 * (1 - t * 0.35), 4.5 * (1 - t * 0.35), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export type { JointName };
