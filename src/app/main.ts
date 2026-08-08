import { FixedLoop } from "./loop";
import { buildRegistry } from "../data/registry";
import { DEFAULT_KEYBOARD_BINDINGS } from "../input/bindings";
import { CombinedSource, GamepadSource, KeyboardSource } from "../input/source";
import type { InputSource } from "../input/source";
import { renderFrame } from "../render/renderer";
import { fixedCamera } from "../sim/camera";
import { toWorldBox } from "../sim/collision";
import { hashState } from "../sim/hash";
import { ReplayRecorder } from "../sim/replay";
import { createState, spawn } from "../sim/state";
import type { SpawnOptions } from "../sim/state";
import { stepGame } from "../sim/step";
import type { SimContext } from "../sim/step";
import type { GameState, InputSnapshot, Registry } from "../sim/types";

const canvas = document.querySelector<HTMLCanvasElement>("#screen");
const hud = document.querySelector<HTMLDivElement>("#hud");
if (canvas === null || hud === null) throw new Error("找不到 #screen 或 #hud");

const ctx2d = canvas.getContext("2d");
if (ctx2d === null) throw new Error("無法取得 2D context");

// ── 世界組裝 ────────────────────────────────────────────────────

let registry: Registry = buildRegistry();

const SEED = 20260808;
const SCENE_ID = "training";

const SPAWNS: SpawnOptions[] = [
  { defId: "brawler", frameId: "stand_0", pos: { x: 280, y: 0, z: 90 }, facing: 1, team: 0, playerSlot: 0 },
  { defId: "caster", frameId: "stand_0", pos: { x: 520, y: 0, z: 90 }, facing: -1, team: 1, playerSlot: 1 },
];

function freshState(): GameState {
  const state = createState(SCENE_ID, SEED);
  for (const s of SPAWNS) spawn(state, registry, s);
  return state;
}

let state = freshState();
let prevState = state;

const simContext = (): SimContext => ({
  registry,
  camera: fixedCamera,
  viewportWidth: canvas.width,
});

// ── 輸入 ────────────────────────────────────────────────────────

const sources = new Map<number, InputSource>();
for (const slot of [0, 1]) {
  const binding = DEFAULT_KEYBOARD_BINDINGS[slot];
  const parts: InputSource[] = [new GamepadSource(slot)];
  if (binding !== undefined) parts.unshift(new KeyboardSource(binding));
  sources.set(slot, new CombinedSource(parts));
}

// ── Replay 錄製 ─────────────────────────────────────────────────

let recorder = new ReplayRecorder(SEED, SCENE_ID, SPAWNS, [0, 1]);

// ── 迴圈 ────────────────────────────────────────────────────────

const loop = new FixedLoop({
  step() {
    const inputs = new Map<number, InputSnapshot>();
    for (const [slot, source] of sources) inputs.set(slot, source.poll());

    recorder.record(inputs);
    prevState = state;
    state = stepGame(state, simContext(), inputs);
  },

  render(alpha) {
    renderFrame(ctx2d, prevState, state, alpha, registry);
    hud.textContent = describe(state);
  },
});

loop.start();

function describe(s: GameState): string {
  const lines = [
    `frame ${String(s.frame).padStart(6, "0")}   hash ${hashState(s)}   recorded ${recorder.length}f`,
  ];
  for (const e of s.entities) {
    const label = e.playerSlot !== null ? `P${e.playerSlot + 1}` : `#${e.id}`;
    const max = registry.defs[e.defId]?.health ?? 1;
    const grabbed = e.caughtBy !== null ? " [被抓]" : e.catching !== null ? " [抓人中]" : "";
    const maxMp = registry.defs[e.defId]?.mp ?? 0;
    lines.push(
      `${label} ${e.frameId.padEnd(16)} ` +
        `hp ${Math.max(0, Math.round(e.hp)).toString().padStart(3)}/${max} ` +
        `mp ${Math.max(0, Math.round(e.mp)).toString().padStart(3)}/${maxMp} ` +
        `fall ${fmt(e.fallGauge)} def ${fmt(e.defendGauge)} ` +
        `pos(${fmt(e.pos.x)}, ${fmt(e.pos.y)}, ${fmt(e.pos.z)}) ` +
        `${e.facing === 1 ? "→" : "←"}${grabbed}`,
    );
  }
  lines.push("");
  lines.push("P1 拳手：方向鍵 + J攻擊 K跳 L防禦    P2 施法者：WASD + F攻擊 G跳 H防禦");
  lines.push("拳手：連點方向兩下起跑 · 攻擊鍵連按接三段 · 跑動中攻擊 · 空中攻擊");
  lines.push("兩者皆有：防禦鍵接攻擊鍵=抓取 · 抓住後 跳躍=摔出");
  lines.push("施法者專屬：上 接 攻擊鍵 = 放能量彈（消耗 40 MP，子彈能被打掉、能跟另一顆對撞抵銷）");
  lines.push("主控台：lf.dumpBoxes() 印出本幀所有判定盒 · lf.reset() 重來 · lf.saveReplay() 下載 replay");
  return lines.join("\n");
}

function fmt(n: number): string {
  return n.toFixed(1).padStart(7, " ");
}

// ── 主控台輔助 ──────────────────────────────────────────────────
//
// 這不是除錯疊層（那已明確排除，PLAN.md §2 #14），而是 §11 風險表列出的
// 最低限度替代品：一個能把本幀所有判定盒與 z 距離印出來的指令。
// 「這一拳為何沒中」至少有五個互斥成因，沒有任何可觀測性的話只能靠猜。

const lf = {
  get state(): GameState {
    return state;
  },
  reset(): void {
    state = freshState();
    prevState = state;
    recorder = new ReplayRecorder(SEED, SCENE_ID, SPAWNS, [0, 1]);
  },
  dumpBoxes(): void {
    for (const e of state.entities) {
      const def = registry.defs[e.defId];
      const frame = def?.frames[e.frameId];
      if (def === undefined || frame === undefined) continue;
      console.log(`#${e.id} ${def.id}/${e.frameId} z=${e.pos.z.toFixed(1)} facing=${e.facing}`, {
        bdy: (frame.bdy ?? []).map((b) => toWorldBox(b, e.pos, e.facing)),
        itr: (frame.itr ?? []).map((i) => toWorldBox(i.box, e.pos, e.facing)),
      });
    }
    const [a, b] = state.entities;
    if (a !== undefined && b !== undefined) {
      console.log(`Δz = ${Math.abs(a.pos.z - b.pos.z).toFixed(1)}`);
    }
  },
  saveReplay(): void {
    const blob = new Blob([JSON.stringify(recorder.build())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `replay-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

(globalThis as unknown as { lf: typeof lf }).lf = lf;

// ── 熱重載 ──────────────────────────────────────────────────────
//
// 調數值時不中斷對局。實體只持有 defId / frameId 字串，
// 所以換掉 registry 就等於換掉所有定義，進行中的動作原地繼續跑。
// 這條約束一旦被破壞（實體直接持有定義物件），熱重載就會無聲失效。

if (import.meta.hot) {
  import.meta.hot.accept(
    [
      "../data/registry",
      "../data/characters/brawler",
      "../data/characters/caster",
      "../data/projectiles/energy_ball",
      "../data/poses",
    ],
    () => {
      registry = buildRegistry();
      console.info("[hmr] 已套用新的角色資料，對局未中斷");
    },
  );
}
