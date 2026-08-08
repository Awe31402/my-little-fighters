import { GROUND_BASELINE, lerpVec3, project } from "./projection";
import { drawShadow, drawSkeleton, type SkeletonStyle } from "./skeleton";
import type { Entity, GameState, Registry, SceneDef, Vec3 } from "../sim/types";

/**
 * 渲染層對狀態是**唯讀**的（PLAN.md §3）。
 *
 * 它只做兩件事：把 z 深度投影成畫面上的垂直位移，
 * 以及在兩個模擬幀之間對「位置」做視覺內插。姿勢本身不插值。
 */

const PLAYER_STYLES: readonly SkeletonStyle[] = [
  { stroke: "#7fd4ff", fill: "#1d3a4a" },
  { stroke: "#ffb27f", fill: "#4a2f1d" },
  { stroke: "#a8ff7f", fill: "#2a4a1d" },
  { stroke: "#ff7fd4", fill: "#4a1d3a" },
];

const NEUTRAL_STYLE: SkeletonStyle = { stroke: "#9aa3b2", fill: "#2b303a" };

function styleFor(entity: Entity): SkeletonStyle {
  if (entity.playerSlot === null) return NEUTRAL_STYLE;
  return PLAYER_STYLES[entity.playerSlot % PLAYER_STYLES.length] ?? NEUTRAL_STYLE;
}

function drawFloor(ctx: CanvasRenderingContext2D, scene: SceneDef): void {
  const top = GROUND_BASELINE + scene.zBoundary.min;
  const bottom = GROUND_BASELINE + scene.zBoundary.max;

  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, "#2b313b");
  gradient.addColorStop(1, "#363d49");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, top, scene.width, bottom - top);

  // 深度格線：讓 z 軸的移動看得出來。
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let z = scene.zBoundary.min; z <= scene.zBoundary.max; z += 34) {
    const y = GROUND_BASELINE + z + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(scene.width, y);
    ctx.stroke();
  }
  ctx.restore();

  // 場景邊界
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, top + 0.5, scene.width - 1, bottom - top - 1);
}

/**
 * 以 `alpha`（0–1）在 prev 與 cur 之間內插後畫出一幀。
 *
 * 找不到對應 prev 實體時（本幀剛生成）直接用 cur 的位置，
 * 避免新生成的子彈從畫面某處飛進來。
 */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  prev: GameState,
  cur: GameState,
  alpha: number,
  registry: Registry,
): void {
  const scene = registry.scenes[cur.sceneId];
  if (scene === undefined) throw new Error(`未知的場景: ${cur.sceneId}`);

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = "#22262e";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawFloor(ctx, scene);

  const prevById = new Map(prev.entities.map((e) => [e.id, e]));

  const drawables = cur.entities
    .map((entity) => {
      const before = prevById.get(entity.id);
      const pos: Vec3 = before ? lerpVec3(before.pos, entity.pos, alpha) : entity.pos;
      return { entity, pos };
    })
    .sort((a, b) => a.pos.z - b.pos.z); // 遠的先畫

  for (const { entity, pos } of drawables) {
    const def = registry.defs[entity.defId];
    if (def === undefined) continue;
    const frame = def.frames[entity.frameId];
    if (frame === undefined) continue;
    const pose = registry.poses[frame.pose];
    if (pose === undefined) continue;

    const ground = project({ x: pos.x, y: 0, z: pos.z }, cur.camera);
    drawShadow(ctx, ground, -pos.y);

    const origin = project(pos, cur.camera);
    drawSkeleton(ctx, pose, origin, entity.facing, styleFor(entity));
  }
}
