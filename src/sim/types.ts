/**
 * 模擬層的核心型別（PLAN.md §4）。
 *
 * 座標系（沿用 LF2 慣例，刻意不「修正」）：
 *   x — 橫向，右為正
 *   y — 高度，**上為負**，地面為 0
 *   z — 深度，靠近觀者為正
 *
 * y 軸往上為負是為了讓所有數值都能直接對照原版常數；
 * 翻轉座標系會製造無盡的符號錯誤。
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 角色本地座標的矩形。y 為上緣（負值往上）。 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type EntityId = number;
export type FrameId = string;
export type PoseId = string;
export type DefId = string;

// ── 骨架與姿勢 ─────────────────────────────────────────────────

export type JointName =
  | "head"
  | "neck"
  | "pelvis"
  | "shoulderL"
  | "shoulderR"
  | "elbowL"
  | "elbowR"
  | "handL"
  | "handR"
  | "hipL"
  | "hipR"
  | "kneeL"
  | "kneeR"
  | "footL"
  | "footR";

/** 一組關節座標。原點在角色腳下中心（y=0 為地面）。 */
export type Pose = Readonly<Record<JointName, Vec2>>;

export interface Bone {
  from: JointName;
  to: JointName;
  width: number;
}

// ── Frame（扁平圖模型）────────────────────────────────────────

/**
 * 取代 LF2 的 `state` 魔術數字。
 * 引擎依 behavior 決定「這一格允許哪些通用行為」（走、跑、跳、受重力…）。
 */
export type Behavior =
  | { kind: "stand" }
  | { kind: "walk" }
  | { kind: "run" }
  | { kind: "airborne" }
  | { kind: "attack" }
  /** `absorb` 為擋下攻擊時的傷害減免比例（0–1）。 */
  | { kind: "defend"; absorb: number }
  | { kind: "hurt" }
  /** 浮空受擊中，落地會轉入 lying。 */
  | { kind: "fall" }
  | { kind: "lying" }
  /**
   * 不受輸入控制的恢復幀（起身、破防僵直）。
   *
   * LF2 沒有對應的概念 —— 它靠 state 值逐一區分。這裡獨立出來，
   * 是為了讓「哪些幀吃不到通用轉移」在型別上一眼看得出來，
   * 而不是散落在各個 frame 的 cancels 是否為空。
   */
  | { kind: "recover" }
  | { kind: "catching" }
  | { kind: "caught" }
  | { kind: "projectile" };

export type Condition =
  | { kind: "command"; id: string }
  | { kind: "button"; button: Button }
  | { kind: "direction"; dir: "forward" | "backward" | "up" | "down" }
  | { kind: "noDirection" }
  | { kind: "onGround" }
  | { kind: "and"; all: Condition[] }
  | { kind: "not"; cond: Condition };

/** 取代 LF2 的 hit_a / hit_j / hit_Fa… 欄位。 */
export interface Transition {
  when: Condition;
  to: FrameId;
  /** 大者優先。同一幀有多個成立時取最高優先序。 */
  priority: number;
  /** 轉移發生時強制設定朝向（例如向左連點兩下起跑）。 */
  faceDir?: -1 | 1;
}

export type ItrKind = "attack" | "catch" | "pick" | "block";
export type HitEffect = "normal" | "burn" | "freeze" | "unblockable";

export interface Itr {
  box: Box;
  kind: ItrKind;
  damage: number;
  /** 累積至 FALL_THRESHOLD 即浮空。 */
  fall: number;
  /** 累積至 DEFEND_THRESHOLD 即破防。 */
  bdefend: number;
  knockback: Vec3;
  /**
   * 命中硬直：受擊者停在受擊格的幀數。
   *
   * ⚠️ 這是相對 LF2 的一處刻意偏離。LF2 的硬直長度是**受擊方**受擊動畫的
   * 固定長度；這裡改由**攻擊方**的資料決定，因為「這一擊有多黏」是攻擊的
   * 性質而非被打者的性質，放在攻擊方才調得動。
   * 實作上會覆寫受擊格的 `wait`（見 Entity.frameWaitOverride）。
   */
  hitStun: number;
  blockStun: number;
  /** Z 判定門檻；省略時取 DEFAULT_Z_RANGE。 */
  zRange?: number;
  effect: HitEffect;
  /** 命中後攻擊方自己跳到哪一格（命中確認取消）。 */
  onHitSelfFrame?: FrameId;
  /** kind === "catch" 時，抓住後受害者要跳到的格；省略時取 entries.caught。 */
  catchVictimFrame?: FrameId;
}

export interface Opoint {
  /** 相對角色的生成位置（已考慮朝向）。 */
  at: Vec3;
  /** 要生成的 def id —— 子彈也是一份完整的 EntityDef。 */
  spawn: DefId;
  frame: FrameId;
  velocity: Vec3;
  facing: "same" | "opposite";
  count?: number;
  spread?: number;
}

/** `next` 的特殊目標。 */
export type NextSpecial = "loop" | "destroy" | "toNeutral";

export interface FrameDef {
  id: FrameId;
  pose: PoseId;
  /** 本格停留幾個模擬幀。 */
  wait: number;
  next: FrameId | NextSpecial;
  behavior: Behavior;
  /** 進入本格時「設定」速度（LF2 的 dvx/dvy/dvz）。x 會乘上朝向。 */
  velocity?: Partial<Vec3>;
  mpCost?: number;
  centerOffset?: Vec2;
  bdy?: Box[];
  itr?: Itr[];
  opoint?: Opoint[];
  /**
   * 抓取點：本格把被抓住的實體固定在哪（相對自己，已考慮朝向）。
   * 只有 behavior 為 catching 的格才有意義。
   */
  cpoint?: { at: Vec3; victimFacing: "same" | "opposite" };
  /**
   * 拋擲：進入本格時把抓住的人丟出去。
   *
   * 做成資料而非引擎行為，是因為「往哪丟、丟多用力」是招式的性質。
   * 同一個抓取狀態可以接不同的拋擲格（前摔、後摔、上拋），
   * 引擎只負責把速度套上去並解除關係。
   */
  throwVictim?: { velocity: Vec3; frame?: FrameId };
  /** 本格可被打斷到哪。 */
  cancels?: Transition[];
}

// ── 指令 DSL ──────────────────────────────────────────────────

export type Button = "A" | "J" | "D";
/** F/B 相對朝向；L/R/U/Dn 為絕對方向。 */
export type DirToken = "F" | "B" | "U" | "Dn" | "L" | "R";

export type InputToken = { t: "dir"; dir: DirToken } | { t: "btn"; btn: Button };

export interface CommandDef {
  id: string;
  /** 依序輸入的按鍵邊緣（press 事件）。 */
  sequence: InputToken[];
  /** 整串必須在幾幀內完成。 */
  windowFrames: number;
}

// ── 實體定義 ──────────────────────────────────────────────────

/** 角色、子彈、武器共用同一種定義（PLAN.md §4.4）。 */
export interface EntityDef {
  id: DefId;
  name: string;
  health: number;
  mp: number;

  /**
   * 每幀位移量。x 為橫向、z 為深度。
   *
   * 跳躍初速刻意不放在這裡，而是由 jump 那一格的 `velocity` 宣告 ——
   * 因為 frame 的 velocity 語意是「只設定有宣告的分量」，
   * jump 只設 y，水平速度就自然從走/跑延續下來。
   * 這正是 LF2 的行為（原地起跳垂直、助跑起跳前衝），且零特例程式碼。
   */
  walkSpeed: { x: number; z: number };
  runSpeed: { x: number; z: number };

  /**
   * 引擎依 behavior 或戰鬥結果自動轉移時的目標幀。
   *
   * 取代 LF2 把幀號硬寫在引擎裡的做法（0=站立、5=走路、210=跳…）。
   * 具名入口讓「引擎需要角色提供哪些狀態」在型別上是強制的 ——
   * 少寫一個，TypeScript 就不讓你過。
   */
  entries: {
    // 移動
    stand: FrameId;
    walk: FrameId;
    run: FrameId;
    runStop: FrameId;
    jump: FrameId;
    land: FrameId;
    // 攻擊
    attack: FrameId;
    runAttack: FrameId;
    jumpAttack: FrameId;
    // 防禦
    defend: FrameId;
    defendHit: FrameId;
    broken: FrameId;
    // 受擊
    hurt: FrameId;
    fallAir: FrameId;
    lying: FrameId;
    getup: FrameId;
    // 抓投
    catchTry: FrameId;
    caught: FrameId;
  };

  frames: Record<FrameId, FrameDef>;
  commands: CommandDef[];
}

export interface SceneDef {
  id: string;
  width: number;
  zBoundary: { min: number; max: number };
}

/** 模擬層取用定義的唯一入口。由 app 組裝後傳入，sim 永不 import data。 */
export interface Registry {
  defs: Readonly<Record<DefId, EntityDef>>;
  poses: Readonly<Record<PoseId, Pose>>;
  scenes: Readonly<Record<string, SceneDef>>;
}

// ── 輸入 ──────────────────────────────────────────────────────

export interface InputSnapshot {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  A: boolean;
  J: boolean;
  D: boolean;
}

export const EMPTY_INPUT: InputSnapshot = {
  up: false,
  down: false,
  left: false,
  right: false,
  A: false,
  J: false,
  D: false,
};

/** 某個按鍵在某一幀被「按下」的事件，用於指令序列比對。 */
export interface InputEdge {
  token: Exclude<DirToken, "F" | "B"> | Button;
  frame: number;
}

// ── 實體與世界狀態 ────────────────────────────────────────────

export interface Entity {
  id: EntityId;
  /** 只存 id —— 絕不持有定義物件的參照，否則熱重載會失效（PLAN.md §4.4）。 */
  defId: DefId;
  frameId: FrameId;
  frameTimer: number;
  /**
   * 覆寫當前格的 `wait`。由攻擊方的 `Itr.hitStun` / `blockStun` 設定，
   * 進入下一格時清除。這是讓「這一擊有多黏」由攻擊資料決定的機制。
   */
  frameWaitOverride: number | null;

  pos: Vec3;
  vel: Vec3;
  facing: -1 | 1;

  team: number;
  owner: EntityId | null;

  hp: number;
  mp: number;
  fallGauge: number;
  defendGauge: number;

  /** 由哪個玩家槽位控制；null 表示非玩家實體（子彈、武器）。 */
  playerSlot: number | null;
  /** 最近的輸入邊緣，用於指令比對。以幀號排序，舊的會被裁掉。 */
  inputHistory: InputEdge[];
  /** 上一幀的輸入，用於偵測邊緣。 */
  prevInput: InputSnapshot;

  /**
   * 防止同一擊重複命中：受害者 id → 「我的哪一格已經打中過他」。
   *
   * 一格攻擊通常持續數幀，每一幀都會做判定，所以需要記錄已命中。
   * 但記錄的是**格**而不是倒數計時 —— 因為「同一擊」的邊界就是
   * 「還停在同一格」。用倒數計時會讓緊接著的**另一招**被誤擋掉
   * （抓住後的膝擊就是這樣被吃掉的）。
   */
  alreadyHit: Map<EntityId, FrameId>;
  catching: EntityId | null;
  caughtBy: EntityId | null;
}

export interface CameraState {
  x: number;
  y: number;
}

export interface RngState {
  seed: number;
}

export interface GameState {
  /** 唯一的時間來源。模擬層不得讀取任何牆上時鐘。 */
  frame: number;
  rng: RngState;
  entities: Entity[];
  nextEntityId: EntityId;
  camera: CameraState;
  sceneId: string;
}
