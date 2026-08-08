import {
  DEFAULT_PAD_BINDING,
  PAD_AXIS_DEADZONE,
  type KeyBinding,
  type PadBinding,
} from "./bindings";
import { EMPTY_INPUT, type InputSnapshot } from "../sim/types";

/**
 * 輸入來源（PLAN.md §6）。
 *
 * 鍵盤與手把都在第一版範圍內。模擬層只認 `InputSnapshot`，
 * 完全不知道它從哪來 —— 這也是 replay 能存在的原因：
 * 錄下來的 snapshot 序列與輸入裝置無關。
 */
export interface InputSource {
  poll(): InputSnapshot;
  dispose(): void;
}

export class KeyboardSource implements InputSource {
  private readonly pressed = new Set<string>();
  private readonly onDown = (e: KeyboardEvent): void => {
    this.pressed.add(e.code);
    if (this.owns(e.code)) e.preventDefault();
  };
  private readonly onUp = (e: KeyboardEvent): void => {
    this.pressed.delete(e.code);
    if (this.owns(e.code)) e.preventDefault();
  };

  constructor(private readonly binding: KeyBinding) {
    window.addEventListener("keydown", this.onDown);
    window.addEventListener("keyup", this.onUp);
  }

  private owns(code: string): boolean {
    return Object.values(this.binding).includes(code);
  }

  poll(): InputSnapshot {
    const b = this.binding;
    const p = this.pressed;
    return {
      up: p.has(b.up),
      down: p.has(b.down),
      left: p.has(b.left),
      right: p.has(b.right),
      A: p.has(b.A),
      J: p.has(b.J),
      D: p.has(b.D),
    };
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onDown);
    window.removeEventListener("keyup", this.onUp);
    this.pressed.clear();
  }
}

export class GamepadSource implements InputSource {
  constructor(
    private readonly padIndex: number,
    private readonly binding: PadBinding = DEFAULT_PAD_BINDING,
  ) {}

  poll(): InputSnapshot {
    const pad = navigator.getGamepads?.()[this.padIndex];
    if (!pad) return { ...EMPTY_INPUT };

    const axisX = pad.axes[0] ?? 0;
    const axisY = pad.axes[1] ?? 0;
    const btn = (i: number): boolean => pad.buttons[i]?.pressed ?? false;

    return {
      // 12–15 是 standard mapping 的十字鍵
      up: btn(12) || axisY < -PAD_AXIS_DEADZONE,
      down: btn(13) || axisY > PAD_AXIS_DEADZONE,
      left: btn(14) || axisX < -PAD_AXIS_DEADZONE,
      right: btn(15) || axisX > PAD_AXIS_DEADZONE,
      A: btn(this.binding.A),
      J: btn(this.binding.J),
      D: btn(this.binding.D),
    };
  }

  dispose(): void {
    // 手把是輪詢式的，沒有監聽器要清。
  }
}

/** 同一個槽位可以同時吃鍵盤與手把，任一按下即成立。 */
export class CombinedSource implements InputSource {
  constructor(private readonly sources: InputSource[]) {}

  poll(): InputSnapshot {
    const out: InputSnapshot = { ...EMPTY_INPUT };
    for (const s of this.sources) {
      const snap = s.poll();
      out.up ||= snap.up;
      out.down ||= snap.down;
      out.left ||= snap.left;
      out.right ||= snap.right;
      out.A ||= snap.A;
      out.J ||= snap.J;
      out.D ||= snap.D;
    }
    return out;
  }

  dispose(): void {
    for (const s of this.sources) s.dispose();
  }
}
