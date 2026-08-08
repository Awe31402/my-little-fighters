import type { GameState } from "./types";

/**
 * 世界狀態的雜湊，供 replay 黃金測試比對（PLAN.md §8）。
 *
 * 浮點數以其 IEEE-754 位元參與雜湊，不做四捨五入 ——
 * 我們要求的是「同機同 build 位元完全可重現」，任何容忍度都會讓
 * replay 測試漏掉真正的非確定性來源。
 */
export function hashState(state: GameState): string {
  const scratch = new DataView(new ArrayBuffer(8));
  let h = 0x811c9dc5;

  const mixByte = (b: number): void => {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  const mixInt = (n: number): void => {
    scratch.setInt32(0, n | 0);
    for (let i = 0; i < 4; i++) mixByte(scratch.getUint8(i));
  };
  const mixFloat = (n: number): void => {
    scratch.setFloat64(0, n);
    for (let i = 0; i < 8; i++) mixByte(scratch.getUint8(i));
  };
  const mixStr = (s: string): void => {
    mixInt(s.length);
    for (let i = 0; i < s.length; i++) mixInt(s.charCodeAt(i));
  };

  mixInt(state.frame);
  mixInt(state.rng.seed);
  mixInt(state.nextEntityId);
  mixStr(state.sceneId);
  mixFloat(state.camera.x);
  mixFloat(state.camera.y);

  mixInt(state.entities.length);
  for (const e of state.entities) {
    mixInt(e.id);
    mixStr(e.defId);
    mixStr(e.frameId);
    mixInt(e.frameTimer);
    mixInt(e.frameWaitOverride ?? -1);
    mixFloat(e.pos.x);
    mixFloat(e.pos.y);
    mixFloat(e.pos.z);
    mixFloat(e.vel.x);
    mixFloat(e.vel.y);
    mixFloat(e.vel.z);
    mixInt(e.facing);
    mixInt(e.team);
    mixInt(e.owner ?? -1);
    mixFloat(e.hp);
    mixFloat(e.mp);
    mixFloat(e.fallGauge);
    mixFloat(e.defendGauge);
    mixInt(e.catching ?? -1);
    mixInt(e.caughtBy ?? -1);

    // Map 的迭代順序是插入順序，對同一段模擬而言是確定的。
    mixInt(e.alreadyHit.size);
    for (const [victimId, sourceFrame] of e.alreadyHit) {
      mixInt(victimId);
      mixStr(sourceFrame);
    }
  }

  return h.toString(16).padStart(8, "0");
}
