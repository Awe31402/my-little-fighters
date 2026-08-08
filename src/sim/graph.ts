import { defaultTransitions } from "./frames";
import type { EntityDef, FrameId } from "./types";

/**
 * 把角色的 frame 圖導出成明確的邊集合。
 *
 * 存在的理由：M1 的驗收條件是「每一個 frame 都存在回到中立的路徑」。
 * 人工逐一列舉在四十幾格時就已經不可靠，何況之後會有十個角色。
 *
 * 關鍵是這些邊由**引擎自己的轉移邏輯**導出（`defaultTransitions`、
 * `next` 的解析規則、落地與倒地的硬編轉移），而不是測試自己重寫一份 ——
 * 否則測試會跟引擎悄悄脫節，變成在驗證一份過期的想像。
 */

export interface FrameEdge {
  from: FrameId;
  to: FrameId;
  /** 這條邊從哪來，失敗時要看得懂。 */
  via: "next" | "cancel" | "default" | "landing" | "lying" | "hitConfirm";
}

/**
 * 角色**靠自己**能走出的邊。
 *
 * 刻意不包含「被打」造成的轉移：一個只能靠挨打才離開的狀態就是死狀態，
 * 把挨打算成出路會讓這個測試失去意義。
 */
export function outgoingEdges(def: EntityDef, frameId: FrameId): FrameEdge[] {
  const frame = def.frames[frameId];
  if (frame === undefined) throw new Error(`${def.id} 沒有名為 ${frameId} 的 frame`);

  const edges: FrameEdge[] = [];

  switch (frame.next) {
    case "destroy":
      break; // 終端：實體在此消失（子彈用）
    case "loop":
      edges.push({ from: frameId, to: frameId, via: "next" });
      break;
    case "toNeutral":
      edges.push({ from: frameId, to: def.entries.stand, via: "next" });
      break;
    default:
      edges.push({ from: frameId, to: frame.next, via: "next" });
  }

  for (const c of frame.cancels ?? []) {
    edges.push({ from: frameId, to: c.to, via: "cancel" });
  }

  for (const t of defaultTransitions(frame.behavior, def)) {
    edges.push({ from: frameId, to: t.to, via: "default" });
  }

  // 命中確認取消：攻擊打中時攻擊方自己跳到別格。這是角色靠自己走得到的路
  // （抓取整條分支就只從這裡進得去），所以算在自驅邊裡。
  for (const itr of frame.itr ?? []) {
    if (itr.onHitSelfFrame === undefined) continue;
    edges.push({ from: frameId, to: itr.onHitSelfFrame, via: "hitConfirm" });
  }

  // 引擎硬編的轉移（step 6）：騰空落地進 land、被打飛落地進 lying。
  if (frame.behavior.kind === "airborne") {
    edges.push({ from: frameId, to: def.entries.land, via: "landing" });
  }
  if (frame.behavior.kind === "fall") {
    edges.push({ from: frameId, to: def.entries.lying, via: "lying" });
  }

  return edges;
}

export function allFrameEdges(def: EntityDef): FrameEdge[] {
  return Object.keys(def.frames).flatMap((id) => outgoingEdges(def, id));
}

/**
 * 引擎可以強制把角色丟進去的格子。
 *
 * 這些是 frame 圖的額外入口 —— 例如 `hurt` 沒有任何「自己走得到」的路徑，
 * 但引擎會在挨打時把你放進去，所以它不算孤兒。
 */
export function engineEntryPoints(def: EntityDef): FrameId[] {
  return Object.values(def.entries);
}

function bfs(start: readonly FrameId[], adjacency: Map<FrameId, FrameId[]>): Set<FrameId> {
  const seen = new Set<FrameId>(start);
  const queue = [...start];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const next of adjacency.get(current) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

export interface GraphAnalysis {
  /** 從引擎入口出發走得到的格。 */
  reachable: Set<FrameId>;
  /** 能走回站立、或走到終端（消失）的格。 */
  canReturnToNeutral: Set<FrameId>;
  /** 宣告了卻永遠到不了的格（多半是打錯字或改名沒改到）。 */
  orphans: FrameId[];
  /** 進得去出不來的格 —— 死狀態。 */
  deadStates: FrameId[];
}

/**
 * 「終端」格：`next` 直接是 `"destroy"`，實體在此消失（子彈用，見 `outgoingEdges`）。
 *
 * M2 引入子彈後才需要這個概念：子彈的正常結局是消失而不是走回 `entries.stand`——
 * 「回得去中立」原本是 M1 對格鬥角色的驗收語意，但一個只在自己的生命週期裡
 * 從生到滅、從沒卡死過的子彈，跟「打不完的死狀態」是兩回事，不該被同一個檢查誤判。
 */
function terminalFrames(def: EntityDef): FrameId[] {
  return Object.values(def.frames)
    .filter((f) => f.next === "destroy")
    .map((f) => f.id);
}

export function analyzeFrameGraph(def: EntityDef): GraphAnalysis {
  const forward = new Map<FrameId, FrameId[]>();
  const reverse = new Map<FrameId, FrameId[]>();

  for (const edge of allFrameEdges(def)) {
    (forward.get(edge.from) ?? forward.set(edge.from, []).get(edge.from)!).push(edge.to);
    (reverse.get(edge.to) ?? reverse.set(edge.to, []).get(edge.to)!).push(edge.from);
  }

  const reachable = bfs(engineEntryPoints(def), forward);
  const canReturnToNeutral = bfs([def.entries.stand, ...terminalFrames(def)], reverse);

  const declared = Object.keys(def.frames);
  return {
    reachable,
    canReturnToNeutral,
    orphans: declared.filter((id) => !reachable.has(id)),
    deadStates: declared.filter((id) => !canReturnToNeutral.has(id)),
  };
}
