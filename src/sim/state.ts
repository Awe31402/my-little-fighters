import { createRng } from "./rng";
import { EMPTY_INPUT } from "./types";
import type { DefId, Entity, EntityId, GameState, Registry, Vec3 } from "./types";

/** 世界狀態的建立與複製。stepGame 走「複製後就地修改」，對外維持純函式介面。 */

export interface SpawnOptions {
  defId: DefId;
  frameId: string;
  pos: Vec3;
  facing?: -1 | 1;
  team?: number;
  owner?: EntityId | null;
  playerSlot?: number | null;
}

export function createEntity(
  id: EntityId,
  registry: Registry,
  opts: SpawnOptions,
): Entity {
  const def = registry.defs[opts.defId];
  if (def === undefined) throw new Error(`未知的 EntityDef: ${opts.defId}`);

  return {
    id,
    defId: opts.defId,
    frameId: opts.frameId,
    frameTimer: 0,
    frameWaitOverride: null,
    pos: { ...opts.pos },
    vel: { x: 0, y: 0, z: 0 },
    facing: opts.facing ?? 1,
    team: opts.team ?? 0,
    owner: opts.owner ?? null,
    hp: def.health,
    mp: def.mp,
    fallGauge: 0,
    defendGauge: 0,
    playerSlot: opts.playerSlot ?? null,
    inputHistory: [],
    prevInput: { ...EMPTY_INPUT },
    alreadyHit: new Map(),
    catching: null,
    caughtBy: null,
  };
}

export function createState(sceneId: string, seed: number): GameState {
  return {
    frame: 0,
    rng: createRng(seed),
    entities: [],
    nextEntityId: 1,
    camera: { x: 0, y: 0 },
    sceneId,
  };
}

export function spawn(state: GameState, registry: Registry, opts: SpawnOptions): Entity {
  const entity = createEntity(state.nextEntityId++, registry, opts);
  state.entities.push(entity);
  return entity;
}

function cloneEntity(e: Entity): Entity {
  return {
    ...e,
    pos: { ...e.pos },
    vel: { ...e.vel },
    inputHistory: e.inputHistory.slice(),
    prevInput: { ...e.prevInput },
    alreadyHit: new Map(e.alreadyHit),
  };
}

export function cloneState(state: GameState): GameState {
  return {
    frame: state.frame,
    rng: { seed: state.rng.seed },
    entities: state.entities.map(cloneEntity),
    nextEntityId: state.nextEntityId,
    camera: { ...state.camera },
    sceneId: state.sceneId,
  };
}
