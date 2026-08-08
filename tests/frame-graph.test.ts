import { describe, expect, it } from "vitest";
import { buildRegistry } from "../src/data/registry";
import { analyzeFrameGraph, outgoingEdges } from "../src/sim/graph";
import type { EntityDef } from "../src/sim/types";

/**
 * M1 的核心驗收（PLAN.md §9）：
 * 「攻防循環完整無死狀態 —— 每一個 state 都存在回到中立的路徑。」
 *
 * 原本的驗收寫法是「逐一列舉所有 frame，確認沒有任何 frame 無法離開」。
 * 人工列舉在四十幾格時就已經不可靠，何況之後有十個角色 ——
 * 所以改成由引擎自身導出轉移邊、對 frame 圖做正反向 BFS。
 *
 * 注意這裡**不把「被打」算成出路**：一個只能靠挨打才離開的狀態就是死狀態。
 */

const registry = buildRegistry();
const characters: EntityDef[] = Object.values(registry.defs);

describe("frame 圖", () => {
  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：每個 frame 都到得了（沒有孤兒格）",
    (_id, def) => {
      const { orphans } = analyzeFrameGraph(def);
      expect(orphans).toEqual([]);
    },
  );

  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：每個 frame 都能靠自己回到站立（沒有死狀態）",
    (_id, def) => {
      const { deadStates } = analyzeFrameGraph(def);
      expect(deadStates).toEqual([]);
    },
  );

  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：每條轉移邊都指向真實存在的 frame",
    (_id, def) => {
      const dangling: string[] = [];
      for (const frameId of Object.keys(def.frames)) {
        for (const edge of outgoingEdges(def, frameId)) {
          if (def.frames[edge.to] === undefined) {
            dangling.push(`${edge.from} --${edge.via}--> ${edge.to}`);
          }
        }
      }
      expect(dangling).toEqual([]);
    },
  );

  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：所有 entries 都指向真實存在的 frame",
    (_id, def) => {
      const missing = Object.entries(def.entries)
        .filter(([, frameId]) => def.frames[frameId] === undefined)
        .map(([key, frameId]) => `entries.${key} → ${frameId}`);
      expect(missing).toEqual([]);
    },
  );

  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：每個 frame 的 pose 都存在於姿勢庫",
    (_id, def) => {
      const missing = Object.values(def.frames)
        .filter((f) => registry.poses[f.pose] === undefined)
        .map((f) => `${f.id} → pose ${f.pose}`);
      expect(missing).toEqual([]);
    },
  );

  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：每個 frame 都有受擊盒（沒有 bdy 的格子打不到，那幾乎總是筆誤）",
    (_id, def) => {
      const noBody = Object.values(def.frames)
        .filter((f) => (f.bdy ?? []).length === 0)
        .map((f) => f.id);
      expect(noBody).toEqual([]);
    },
  );

  it.each(characters.map((c) => [c.id, c] as const))(
    "%s：帶 cpoint 的格必然是 catching 行為，反之亦然",
    (_id, def) => {
      const mismatched = Object.values(def.frames)
        .filter((f) => (f.cpoint !== undefined) !== (f.behavior.kind === "catching"))
        .map((f) => `${f.id} (behavior=${f.behavior.kind}, cpoint=${f.cpoint !== undefined})`);
      expect(mismatched).toEqual([]);
    },
  );
});
