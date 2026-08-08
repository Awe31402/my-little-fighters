import type { MatchedCommand } from "./commands";
import type {
  Behavior,
  Condition,
  Entity,
  EntityDef,
  FrameDef,
  FrameId,
  InputSnapshot,
  Registry,
  Transition,
} from "./types";

/**
 * 扁平 frame graph 的執行（PLAN.md §4.2）。
 *
 * 保留 LF2 的執行模型 —— 每格精確停留 `wait` 幀、任意幀可跳任意幀 ——
 * 但 `state: 301` 這種魔術數字換成型別化的 `Behavior`，
 * `hit_a` / `hit_j` / `hit_Fa` 換成型別化的 `Transition[]`。
 */

export function getDef(registry: Registry, entity: Entity): EntityDef {
  const def = registry.defs[entity.defId];
  if (def === undefined) throw new Error(`未知的 EntityDef: ${entity.defId}`);
  return def;
}

export function getFrame(def: EntityDef, frameId: string): FrameDef {
  const frame = def.frames[frameId];
  if (frame === undefined) throw new Error(`${def.id} 沒有名為 ${frameId} 的 frame`);
  return frame;
}

export interface TransitionContext {
  entity: Entity;
  def: EntityDef;
  input: InputSnapshot;
  commands: MatchedCommand[];
  onGround: boolean;
}

function horizontalDir(input: InputSnapshot): -1 | 0 | 1 {
  if (input.left && !input.right) return -1;
  if (input.right && !input.left) return 1;
  return 0;
}

export function hasAnyDirection(input: InputSnapshot): boolean {
  return input.left || input.right || input.up || input.down;
}

export function evalCondition(cond: Condition, ctx: TransitionContext): boolean {
  switch (cond.kind) {
    case "command":
      return ctx.commands.some((c) => c.id === cond.id);
    case "button":
      return ctx.input[cond.button];
    case "direction": {
      const h = horizontalDir(ctx.input);
      switch (cond.dir) {
        case "forward":
          return h === ctx.entity.facing;
        case "backward":
          return h === -ctx.entity.facing;
        case "up":
          return ctx.input.up;
        case "down":
          return ctx.input.down;
      }
      break;
    }
    case "noDirection":
      return !hasAnyDirection(ctx.input);
    case "onGround":
      return ctx.onGround;
    case "and":
      return cond.all.every((c) => evalCondition(c, ctx));
    case "not":
      return !evalCondition(cond.cond, ctx);
  }
  return false;
}

/**
 * 引擎依 behavior 提供的通用轉移，取代 LF2 把幀號硬寫在引擎裡的做法。
 *
 * 優先序刻意留在 0–39，讓 frame 自己宣告的 `cancels` 只要用 40 以上
 * 就一定蓋過通用行為。
 */
export function defaultTransitions(behavior: Behavior, def: EntityDef): Transition[] {
  const e = def.entries;

  switch (behavior.kind) {
    case "stand":
    case "walk":
    case "run": {
      const common: Transition[] = [
        { when: { kind: "command", id: "catch" }, to: e.catchTry, priority: 34 },
        { when: { kind: "command", id: "run_right" }, to: e.run, priority: 30, faceDir: 1 },
        { when: { kind: "command", id: "run_left" }, to: e.run, priority: 30, faceDir: -1 },
        // 攻擊與防禦優先於移動：按下的當幀就要出手，不能等走路動畫走完。
        {
          when: { kind: "button", button: "A" },
          to: behavior.kind === "run" ? e.runAttack : e.attack,
          priority: 26,
        },
        { when: { kind: "button", button: "D" }, to: e.defend, priority: 25 },
        { when: { kind: "button", button: "J" }, to: e.jump, priority: 20 },
      ];

      if (behavior.kind === "stand") {
        // 任何方向（含純 z 方向）都進入走路
        return [
          ...common,
          { when: { kind: "direction", dir: "forward" }, to: e.walk, priority: 10 },
          { when: { kind: "direction", dir: "backward" }, to: e.walk, priority: 10 },
          { when: { kind: "direction", dir: "up" }, to: e.walk, priority: 10 },
          { when: { kind: "direction", dir: "down" }, to: e.walk, priority: 10 },
        ];
      }
      if (behavior.kind === "walk") {
        return [...common, { when: { kind: "noDirection" }, to: e.stand, priority: 10 }];
      }
      // run：放開前進方向就進入煞停格
      return [...common, { when: { kind: "direction", dir: "backward" }, to: e.runStop, priority: 12 }, { when: { kind: "noDirection" }, to: e.runStop, priority: 10 }];
    }

    case "defend":
      // 放開防禦鍵就解除。用 not 而非「另一個按鍵」，是因為解除的條件
      // 是「D 不再被按著」，不是「按了別的鍵」。
      return [
        // 抓取指令是 D→A，所以按下 D 之後人已經在防禦格了 ——
        // 這條邊不加，抓取就永遠觸發不了。
        { when: { kind: "command", id: "catch" }, to: e.catchTry, priority: 34 },
        { when: { kind: "not", cond: { kind: "button", button: "D" } }, to: e.stand, priority: 10 },
      ];

    default:
      // airborne / attack / hurt / fall / lying / recover / catching …
      // 一律不給通用轉移。能不能被打斷是那一格自己的性質，
      // 由它的 cancels 宣告；引擎不替它決定。
      return [];
  }
}

/** 目標格若標了 mpCost，MP 不夠就不准轉移進去 —— 招式數值自己說話，引擎不特判角色。 */
function canAfford(entity: Entity, def: EntityDef, frameId: FrameId): boolean {
  const cost = def.frames[frameId]?.mpCost;
  return cost === undefined || entity.mp >= cost;
}

/** 取優先序最高、成立且付得起的轉移；同分時取先宣告者。 */
export function pickTransition(
  frame: FrameDef,
  ctx: TransitionContext,
): Transition | null {
  const candidates = [...(frame.cancels ?? []), ...defaultTransitions(frame.behavior, ctx.def)];

  let best: Transition | null = null;
  for (const t of candidates) {
    if (best !== null && t.priority <= best.priority) continue;
    if (!evalCondition(t.when, ctx)) continue;
    if (!canAfford(ctx.entity, ctx.def, t.to)) continue;
    best = t;
  }
  return best;
}

/**
 * 進入某一格：重設計時器，並套用該格宣告的速度。
 *
 * 注意 `velocity` 的語意是「設定」而非「累加」，與 LF2 的 dvx/dvy/dvz 一致；
 * x 分量會乘上朝向。
 */
export function enterFrame(entity: Entity, def: EntityDef, frameId: string): void {
  const frame = getFrame(def, frameId);
  entity.frameId = frameId;
  entity.frameTimer = 0;
  // 硬直覆寫只對「被打進去的那一格」有效，離開就失效。
  entity.frameWaitOverride = null;

  // MP 消耗綁在「進入這一格」，不管是靠 cancel、自然 next 還是被引擎強制放進去 ——
  // pickTransition 已經用 canAfford 擋掉了「玩家選擇但付不起」的路徑，
  // 這裡只需要無條件扣款。夾在 0 是防止並發扣款（理論上不會發生）把 MP 打成負值。
  if (frame.mpCost !== undefined) {
    entity.mp = Math.max(0, entity.mp - frame.mpCost);
  }

  const v = frame.velocity;
  if (v !== undefined) {
    if (v.x !== undefined) entity.vel.x = v.x * entity.facing;
    if (v.y !== undefined) entity.vel.y = v.y;
    if (v.z !== undefined) entity.vel.z = v.z;
  }
}

/** 本格實際要停留幾幀：攻擊方指定的硬直優先於 frame 自己的 wait。 */
export function effectiveWait(entity: Entity, frame: FrameDef): number {
  return entity.frameWaitOverride ?? frame.wait;
}

/** `next` 的特殊目標解析。回傳 null 表示實體應被移除。 */
export function resolveNext(
  frame: FrameDef,
  def: EntityDef,
): { kind: "goto"; to: string } | { kind: "destroy" } {
  switch (frame.next) {
    case "loop":
      return { kind: "goto", to: frame.id };
    case "destroy":
      return { kind: "destroy" };
    case "toNeutral":
      return { kind: "goto", to: def.entries.stand };
    default:
      return { kind: "goto", to: frame.next };
  }
}
