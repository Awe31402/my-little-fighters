import { buildRegistry } from "../src/data/registry";
import { fixedCamera } from "../src/sim/camera";
import { encodeInput } from "../src/sim/replay";
import type { Replay } from "../src/sim/replay";
import type { SpawnOptions } from "../src/sim/state";
import type { SimContext } from "../src/sim/step";
import { EMPTY_INPUT } from "../src/sim/types";
import type { InputSnapshot } from "../src/sim/types";

export const SEED = 20260808;
export const SCENE_ID = "training";

export function testContext(): SimContext {
  return { registry: buildRegistry(), camera: fixedCamera, viewportWidth: 794 };
}

export const TWO_PLAYERS: SpawnOptions[] = [
  { defId: "brawler", frameId: "stand_0", pos: { x: 280, y: 0, z: 90 }, facing: 1, team: 0, playerSlot: 0 },
  { defId: "brawler", frameId: "stand_0", pos: { x: 520, y: 0, z: 90 }, facing: -1, team: 1, playerSlot: 1 },
];

export function input(partial: Partial<InputSnapshot>): InputSnapshot {
  return { ...EMPTY_INPUT, ...partial };
}

/**
 * 用一個「腳本」產生 replay：scripted[slot] 是一個 (frame) => InputSnapshot 的函式。
 * 這讓測試可以描述玩家意圖，而不是手刻位元陣列。
 */
export function buildReplay(
  frameCount: number,
  scripted: Record<number, (frame: number) => InputSnapshot>,
  spawns: SpawnOptions[] = TWO_PLAYERS,
): Replay {
  const slots = Object.keys(scripted).map(Number).sort((a, b) => a - b);
  const inputs: number[][] = [];

  for (let f = 0; f < frameCount; f++) {
    inputs.push(slots.map((slot) => encodeInput(scripted[slot]!(f))));
  }

  return { version: 1, seed: SEED, sceneId: SCENE_ID, spawns, slots, inputs };
}

export const IDLE = (): InputSnapshot => ({ ...EMPTY_INPUT });
