import { DEFAULT_Z_RANGE } from "./constants";
import type { Box, Entity, Itr, Vec3 } from "./types";

/**
 * 碰撞判定（PLAN.md §4.3）。
 *
 * 命中條件 = `itr` 與 `bdy` 的 **x-y 矩形重疊** 且 **|Δz| < zRange**。
 *
 * Z 判定的粗糙是特徵不是缺陷：寬鬆的深度門檻讓「對齊深度」幾乎不用思考，
 * 混戰時不會因差一格深度而打空。這正是 LF2 爽快感的來源，不要為了
 * 「物理正確」把它換成真 3D AABB。
 *
 * M0 的角色沒有任何 itr，所以本模組此時是空轉的；
 * 它先存在是為了讓 stepGame 的十一個步驟從第一天就完整（順序即規格）。
 */

/** 把角色本地座標的盒子換算成世界座標（考慮朝向鏡射）。 */
export function toWorldBox(box: Box, pos: Vec3, facing: -1 | 1): Box {
  const x = facing === 1 ? pos.x + box.x : pos.x - box.x - box.w;
  return { x, y: pos.y + box.y, w: box.w, h: box.h };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

export function withinZRange(a: Entity, b: Entity, zRange: number): boolean {
  return Math.abs(a.pos.z - b.pos.z) < zRange;
}

export interface HitPair {
  attacker: Entity;
  victim: Entity;
  itr: Itr;
}

/**
 * 找出本幀所有命中配對。
 *
 * 注意這裡不套用任何效果 —— 判定與結算刻意分開（step 7 與 step 8），
 * 因為結算會改變 frame，而改變 frame 會使後續判定讀到不一致的盒子。
 */
export function findHits(
  entities: readonly Entity[],
  itrsOf: (e: Entity) => readonly Itr[],
  bdysOf: (e: Entity) => readonly Box[],
): HitPair[] {
  const hits: HitPair[] = [];

  for (const attacker of entities) {
    const itrs = itrsOf(attacker);
    if (itrs.length === 0) continue;

    for (const victim of entities) {
      if (victim.id === attacker.id) continue;
      if (victim.id === attacker.owner || attacker.id === victim.owner) continue;
      if (victim.team === attacker.team) continue;
      if (attacker.alreadyHit.get(victim.id) === attacker.frameId) continue;

      const bdys = bdysOf(victim);
      if (bdys.length === 0) continue;

      for (const itr of itrs) {
        if (!withinZRange(attacker, victim, itr.zRange ?? DEFAULT_Z_RANGE)) continue;

        const attackBox = toWorldBox(itr.box, attacker.pos, attacker.facing);
        const hit = bdys.some((bdy) =>
          boxesOverlap(attackBox, toWorldBox(bdy, victim.pos, victim.facing)),
        );
        if (hit) {
          hits.push({ attacker, victim, itr });
          break;
        }
      }
    }
  }

  return hits;
}
