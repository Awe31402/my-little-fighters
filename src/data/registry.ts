import { BRAWLER } from "./characters/brawler";
import { CASTER } from "./characters/caster";
import { POSES } from "./poses";
import { ENERGY_BALL } from "./projectiles/energy_ball";
import { SCENES } from "./scenes";
import type { Registry } from "../sim/types";

/**
 * 定義的組裝點。
 *
 * `src/sim/` 永遠不 import `src/data/` —— registry 是由 app 組裝後傳進模擬層的
 * 純資料（PLAN.md §3）。這條線讓熱重載變成單純的「換掉 registry 內容」，
 * 而不需要動任何進行中的實體。
 */
export function buildRegistry(): Registry {
  return {
    defs: { [BRAWLER.id]: BRAWLER, [CASTER.id]: CASTER, [ENERGY_BALL.id]: ENERGY_BALL },
    poses: POSES,
    scenes: SCENES,
  };
}
