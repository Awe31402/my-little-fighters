import type { RngState } from "./types";

/**
 * seeded PRNG（mulberry32）。
 *
 * 模擬層一律走這裡取隨機數 —— `Math.random()` 在 src/sim/ 內被 ESLint 擋下，
 * 因為它會讓 replay 測試失去意義（PLAN.md §5）。
 * 狀態存在 GameState.rng 裡，所以「隨機」本身也是可重播的。
 */

export function createRng(seed: number): RngState {
  return { seed: seed >>> 0 };
}

/** 就地推進 rng 並回傳 [0, 1) 的浮點數。 */
export function nextFloat(rng: RngState): number {
  rng.seed = (rng.seed + 0x6d2b79f5) >>> 0;
  let t = rng.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 回傳 [min, max] 的整數。 */
export function nextInt(rng: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(rng) * (max - min + 1));
}

export function cloneRng(rng: RngState): RngState {
  return { seed: rng.seed };
}
