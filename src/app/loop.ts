import { MAX_CATCHUP_STEPS, SIM_DT_MS } from "../sim/constants";

/**
 * 固定時間步的遊戲迴圈。
 *
 * 模擬永遠以 60Hz 前進，與螢幕更新率無關；渲染以 rAF 驅動，
 * 並拿到一個 0–1 的 alpha 對兩個模擬幀之間做視覺內插。
 * 這是「確定性」的第一道保證 —— 模擬的推進量不能取決於這台機器畫得多快。
 */
export interface LoopCallbacks {
  step(): void;
  render(alpha: number): void;
}

export class FixedLoop {
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;

  constructor(private readonly callbacks: LoopCallbacks) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;

    // 分頁切回來時可能累積了好幾秒；夾住補跑步數，寧可掉時間也不要卡死。
    const delta = Math.min(now - this.lastTime, SIM_DT_MS * MAX_CATCHUP_STEPS);
    this.lastTime = now;
    this.accumulator += delta;

    while (this.accumulator >= SIM_DT_MS) {
      this.callbacks.step();
      this.accumulator -= SIM_DT_MS;
    }

    this.callbacks.render(this.accumulator / SIM_DT_MS);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
