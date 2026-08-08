import { spawn, createState } from "./state";
import type { SpawnOptions } from "./state";
import { stepGame } from "./step";
import type { PlayerInputs, SimContext } from "./step";
import type { GameState, InputSnapshot } from "./types";

/**
 * Replay 錄放（PLAN.md §8）。
 *
 * 因為模擬是確定性的（固定 60Hz、seeded PRNG、無牆上時鐘），
 * 一段 replay 只需要「種子 + 初始實體 + 每幀的輸入」就能完整重建。
 *
 * 這是有多個角色之後，唯一能防止「調角色 A 的數值悄悄弄壞角色 B」的機制。
 */

const BIT = {
  up: 1 << 0,
  down: 1 << 1,
  left: 1 << 2,
  right: 1 << 3,
  A: 1 << 4,
  J: 1 << 5,
  D: 1 << 6,
} as const;

export function encodeInput(input: InputSnapshot): number {
  let bits = 0;
  if (input.up) bits |= BIT.up;
  if (input.down) bits |= BIT.down;
  if (input.left) bits |= BIT.left;
  if (input.right) bits |= BIT.right;
  if (input.A) bits |= BIT.A;
  if (input.J) bits |= BIT.J;
  if (input.D) bits |= BIT.D;
  return bits;
}

export function decodeInput(bits: number): InputSnapshot {
  return {
    up: (bits & BIT.up) !== 0,
    down: (bits & BIT.down) !== 0,
    left: (bits & BIT.left) !== 0,
    right: (bits & BIT.right) !== 0,
    A: (bits & BIT.A) !== 0,
    J: (bits & BIT.J) !== 0,
    D: (bits & BIT.D) !== 0,
  };
}

export interface Replay {
  version: 1;
  seed: number;
  sceneId: string;
  /** 初始實體。順序決定 EntityId，所以必須照原樣重建。 */
  spawns: SpawnOptions[];
  /** 參與錄製的玩家槽位。 */
  slots: number[];
  /** inputs[frame][slotIndex] = 編碼後的輸入位元。 */
  inputs: number[][];
}

/** 一邊跑一邊把輸入記下來。純資料累積，不碰任何瀏覽器 API。 */
export class ReplayRecorder {
  private readonly frames: number[][] = [];

  constructor(
    private readonly seed: number,
    private readonly sceneId: string,
    private readonly spawns: SpawnOptions[],
    private readonly slots: number[],
  ) {}

  record(inputs: PlayerInputs): void {
    this.frames.push(this.slots.map((slot) => encodeInput(inputs.get(slot) ?? EMPTY)));
  }

  get length(): number {
    return this.frames.length;
  }

  build(): Replay {
    return {
      version: 1,
      seed: this.seed,
      sceneId: this.sceneId,
      spawns: this.spawns,
      slots: this.slots,
      inputs: this.frames.map((f) => f.slice()),
    };
  }
}

const EMPTY: InputSnapshot = {
  up: false,
  down: false,
  left: false,
  right: false,
  A: false,
  J: false,
  D: false,
};

export function buildInitialState(replay: Replay, ctx: SimContext): GameState {
  const state = createState(replay.sceneId, replay.seed);
  for (const s of replay.spawns) spawn(state, ctx.registry, s);
  return state;
}

/** 從頭跑完一段 replay，回傳最終狀態。 */
export function runReplay(replay: Replay, ctx: SimContext): GameState {
  let state = buildInitialState(replay, ctx);

  for (const frameInputs of replay.inputs) {
    const inputs = new Map<number, InputSnapshot>();
    replay.slots.forEach((slot, i) => {
      inputs.set(slot, decodeInput(frameInputs[i] ?? 0));
    });
    state = stepGame(state, ctx, inputs);
  }

  return state;
}
