import {
  FRICTION_AIR,
  FRICTION_GROUND,
  GRAVITY,
  GROUND_Y,
  VELOCITY_EPSILON,
} from "./constants";
import type { Entity, EntityDef, FrameDef, InputSnapshot, SceneDef } from "./types";

/** 物理積分與場景夾制（PLAN.md §5 步驟 5–6）。 */

export function horizontalDir(input: InputSnapshot): -1 | 0 | 1 {
  if (input.left && !input.right) return -1;
  if (input.right && !input.left) return 1;
  return 0;
}

/** z 方向：下為正（靠近觀者），上為負。 */
export function depthDir(input: InputSnapshot): -1 | 0 | 1 {
  if (input.down && !input.up) return 1;
  if (input.up && !input.down) return -1;
  return 0;
}

export function isOnGround(entity: Entity): boolean {
  return entity.pos.y >= GROUND_Y && entity.vel.y >= 0;
}

/**
 * 依 behavior 決定本幀的移動意圖。
 *
 * 走與跑是「每幀設定速度」而非施力累加，這與 LF2 一致 ——
 * 角色沒有慣性加速，放開就停，這是它手感俐落的來源之一。
 */
export function applyMovementIntent(
  entity: Entity,
  frame: FrameDef,
  def: EntityDef,
  input: InputSnapshot,
): void {
  switch (frame.behavior.kind) {
    case "stand": {
      entity.vel.z = 0;
      break;
    }
    case "walk": {
      const h = horizontalDir(input);
      if (h !== 0) {
        entity.facing = h;
        entity.vel.x = h * def.walkSpeed.x;
      } else {
        entity.vel.x = 0;
      }
      entity.vel.z = depthDir(input) * def.walkSpeed.z;
      break;
    }
    case "run": {
      // 跑步中不能轉向：要換方向必須先煞停。
      entity.vel.x = entity.facing * def.runSpeed.x;
      entity.vel.z = depthDir(input) * def.runSpeed.z;
      break;
    }
    case "airborne":
      // LF2 的跳躍途中無法改變水平方向 —— 刻意不給空中控制。
      break;
    default:
      break;
  }
}

export function applyGravityAndFriction(entity: Entity, frame: FrameDef): void {
  const onGround = isOnGround(entity);
  // 子彈不受重力 —— 大多數 LF2 飛行道具是直線彈道，不是拋物線；
  // 這是角色招式數值的自由設計範疇，不是全域物理常數。
  const isProjectile = frame.behavior.kind === "projectile";

  if (!onGround && !isProjectile) {
    entity.vel.y += GRAVITY;
  }

  // 走/跑每幀自行設定速度；airborne/projectile 則刻意保留動量 ——
  // 起跳預備動作雖然人還踩在地上，卻不該被地面摩擦煞掉助跑的速度，
  // 否則「助跑起跳前衝」會依預備動作的長度而縮水。子彈同理：
  // 沒有摩擦力，飛行速度才會是一條直線而不是逐漸減速的拋物線。
  const behavior = frame.behavior.kind;
  const preservesMomentum =
    behavior === "walk" || behavior === "run" || behavior === "airborne" || isProjectile;
  if (!preservesMomentum) {
    const friction = onGround ? FRICTION_GROUND : FRICTION_AIR;
    entity.vel.x = decayToZero(entity.vel.x, friction);
    entity.vel.z = decayToZero(entity.vel.z, friction);
  }

  if (Math.abs(entity.vel.x) < VELOCITY_EPSILON) entity.vel.x = 0;
  if (Math.abs(entity.vel.z) < VELOCITY_EPSILON) entity.vel.z = 0;
}

function decayToZero(value: number, amount: number): number {
  if (value > 0) return Math.max(0, value - amount);
  if (value < 0) return Math.min(0, value + amount);
  return 0;
}

export function integrate(entity: Entity): void {
  entity.pos.x += entity.vel.x;
  entity.pos.y += entity.vel.y;
  entity.pos.z += entity.vel.z;
}

export interface ClampResult {
  /** 本幀是否從空中觸地。 */
  landed: boolean;
}

export function clampToScene(entity: Entity, scene: SceneDef): ClampResult {
  let landed = false;

  if (entity.pos.y > GROUND_Y) {
    entity.pos.y = GROUND_Y;
    entity.vel.y = 0;
    landed = true;
  }

  entity.pos.x = clamp(entity.pos.x, 0, scene.width);
  entity.pos.z = clamp(entity.pos.z, scene.zBoundary.min, scene.zBoundary.max);

  return { landed };
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
