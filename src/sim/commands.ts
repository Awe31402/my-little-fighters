import { COMMAND_BUFFER_FRAMES, INPUT_HISTORY_FRAMES } from "./constants";
import type {
  Button,
  CommandDef,
  DirToken,
  Entity,
  EntityDef,
  InputEdge,
  InputSnapshot,
} from "./types";

/**
 * 招式指令的辨識與緩衝（PLAN.md §6）。
 *
 * 兩條容易被忽略、但事後補會很痛的規則，在這裡實作：
 *
 *   1. 衝突解析 —— **較長序列優先**。`D>A` 與 `DA` 同時成立時 `D>A` 贏。
 *   2. 緩衝在「可取消幀」才被消費 —— 指令會保留 COMMAND_BUFFER_FRAMES 幀，
 *      直到角色進入允許該轉移的一格才生效，而不是按下當幀就判定。
 *      這是「明明按了卻沒出招」這類抱怨的唯一來源。
 */

type AbsoluteToken = Exclude<DirToken, "F" | "B"> | Button;

/** 比對上一幀與這一幀，取出這一幀新按下的按鍵。 */
export function collectEdges(
  prev: InputSnapshot,
  cur: InputSnapshot,
  frame: number,
): InputEdge[] {
  const edges: InputEdge[] = [];
  const push = (token: AbsoluteToken) => edges.push({ token, frame });

  if (cur.left && !prev.left) push("L");
  if (cur.right && !prev.right) push("R");
  if (cur.up && !prev.up) push("U");
  if (cur.down && !prev.down) push("Dn");
  if (cur.A && !prev.A) push("A");
  if (cur.J && !prev.J) push("J");
  if (cur.D && !prev.D) push("D");

  return edges;
}

/** 丟掉過舊的輸入邊緣，避免歷史無限增長。 */
export function pruneHistory(history: InputEdge[], frame: number): InputEdge[] {
  const cutoff = frame - INPUT_HISTORY_FRAMES;
  const firstKept = history.findIndex((e) => e.frame >= cutoff);
  return firstKept <= 0 ? history : history.slice(firstKept);
}

/** 把相對朝向的 F/B 解析成絕對的 L/R。 */
function resolveToken(token: DirToken | Button, facing: -1 | 1): AbsoluteToken {
  if (token === "F") return facing === 1 ? "R" : "L";
  if (token === "B") return facing === 1 ? "L" : "R";
  return token;
}

/**
 * 序列是否構成 history 的**連續尾端**，且整串落在 windowFrames 內。
 *
 * 用連續尾端（而非子序列）比對，是為了避免中間插入其他按鍵時誤判 ——
 * 例如按下 R, A, R 不應該觸發雙擊起跑的 [R, R]。
 */
function matchesTail(cmd: CommandDef, history: InputEdge[], facing: -1 | 1): InputEdge | null {
  const n = cmd.sequence.length;
  if (n === 0 || history.length < n) return null;

  const tail = history.slice(history.length - n);
  for (let i = 0; i < n; i++) {
    const want = cmd.sequence[i]!;
    const wantToken = resolveToken(want.t === "dir" ? want.dir : want.btn, facing);
    if (tail[i]!.token !== wantToken) return null;
  }

  const first = tail[0]!;
  const last = tail[n - 1]!;
  if (last.frame - first.frame > cmd.windowFrames) return null;

  return last;
}

export interface MatchedCommand {
  id: string;
  /** 完成該指令的最後一次按鍵發生在哪一幀。 */
  frame: number;
  /** 序列長度，用於「較長序列優先」的衝突解析。 */
  length: number;
}

/**
 * 找出目前緩衝中所有成立的指令，依「較長序列優先、其次較新優先」排序。
 *
 * 只回傳最後一次按鍵在 COMMAND_BUFFER_FRAMES 幀內的指令 ——
 * 這就是緩衝窗，讓玩家可以在動作結束前預輸入。
 */
export function matchCommands(entity: Entity, def: EntityDef, frame: number): MatchedCommand[] {
  const matched: MatchedCommand[] = [];

  for (const cmd of def.commands) {
    const last = matchesTail(cmd, entity.inputHistory, entity.facing);
    if (last === null) continue;
    if (frame - last.frame > COMMAND_BUFFER_FRAMES) continue;
    matched.push({ id: cmd.id, frame: last.frame, length: cmd.sequence.length });
  }

  matched.sort((a, b) => b.length - a.length || b.frame - a.frame);
  return matched;
}

/**
 * 指令被消費後清空歷史，避免同一串輸入重複觸發。
 *
 * 清空整串（而非只移除構成該指令的邊緣）是刻意的：LF2 的手感就是
 * 出招後輸入緩衝歸零，殘留的方向鍵不該在下一格意外接出第二招。
 */
export function consumeCommand(entity: Entity): void {
  entity.inputHistory = [];
}
