# 小朋友齊打交（Little Fighter 風格）開發規劃

> 本文件是 grilling 訪談的產出，記錄**已定案的決策與其理由**。
> 文件與註解用中文，程式碼識別字用英文（對齊 LF2 社群術語：`itr`、`bdy`、`opoint`、`wpoint`）。

---

## 1. 專案定位

**長期目標**：一個機制忠於 LF2 的完整 2D 格鬥/清關遊戲。
**本次規劃的執行範圍**：VS 模式 + 3 個角色，做到「完成態」為止（M0–M4）。
Stage / Battle / Championship 與 AI 只標方向，不在本次執行範圍。

### 忠實度的邊界（重要）

「忠實復刻」分兩層，本專案只復刻第一層：

| 層 | 做法 |
|---|---|
| **全域物理與規則**（重力、摩擦、hitstun 幀數、fall 浮空門檻、破防門檻、MP 回復曲線、Z 判定寬容度） | **嚴格復刻 LF2** |
| **個別角色的招式數值** | **自行設計、以手感迭代校準** |

理由：LF2 之所以是 LF2，八成來自那組全域常數（跳躍弧線、浮空與落地反彈、衝刺加速曲線、破防門檻）。這些對了，即使角色是原創的，手感也對。反之，在只有骨架美術、沒有原版視覺可對照的前提下逐幀照抄數百格 frame，是無回饋的盲抄。

---

## 2. 已定案決策一覽

| # | 決策 | 選擇 |
|---|---|---|
| 1 | 技術棧 | TypeScript + HTML5 Canvas 2D + Vite |
| 2 | 多人 | 本機（鍵盤 + Gamepad），**無網路程式碼** |
| 3 | 確定性 | float + 紀律（非定點運算） |
| 4 | 美術 | 火柴人骨架（關節座標），手打 TS |
| 5 | 狀態機 | 扁平 frame graph 執行模型 + 型別化資料表達 |
| 6 | Z 軸 | LF2 式：x-y 矩形重疊 + `\|Δz\| < 門檻`；y 軸**往上為負** |
| 7 | 實體模型 | 角色 / 子彈 / 武器 = **同一種 Entity**，差別純在資料 |
| 8 | 相機 | 策略介面；第一版只實作 `FixedCamera`（單畫面不卷軸） |
| 9 | 熱重載 | Vite HMR 資料層熱替換 |
| 10 | 專案結構 | 單一 package，目錄分層 + ESLint 強制邊界 |
| 11 | 測試 | 單元測試 + **replay 黃金測試** |
| 12 | 武器 | 延到 M4 |
| 13 | AI | 延到 Stage 模式（不在本次範圍） |
| 14 | 除錯疊層 | **不做**（使用者決定；見 §9 風險） |
| 15 | 姿勢編輯器 | **不做**（手打座標；見 §9 風險） |

---

## 3. 架構分層

```
src/
  sim/        純函式模擬：(state, inputs) => newState
              零 DOM、零瀏覽器 API、零 Date.now、零 Math.random
  render/     讀 state 畫圖，永不寫回 state
  input/      InputSource 實作（keyboard / gamepad）→ 每幀 input snapshot
  data/       角色、場景、姿勢、指令定義（型別化 TS 物件）
  app/        遊戲迴圈、模式管理、頁面組裝
tests/
  replays/    錄製的 input 序列 + 期望狀態雜湊
```

### 唯一的硬性架構規則

> **`src/sim/` 不得 import `src/render/`、`src/app/`、或任何瀏覽器 API。**

以 ESLint `no-restricted-imports` / `import/no-restricted-paths` **工具強制**，不靠自律。
這條線是確定性、replay 測試、熱重載三者的共同地基 —— 破一次，三個都垮。

---

## 4. 核心資料模型

### 4.1 座標系

```ts
/** x=橫向（右為正）、y=高度（**上為負**，地面 y=0）、z=深度（下方為正） */
interface Vec3 { x: number; y: number; z: number }
interface Vec2 { x: number; y: number }

/** 角色本地座標的矩形；y 為上緣（負值） */
interface Box { x: number; y: number; w: number; h: number }
```

`y` 往上為負是刻意沿用 LF2 慣例。會反覆對照原版常數，座標系不一致會製造無盡的符號錯誤。

### 4.2 Frame（扁平圖模型）

保留 LF2 的**執行模型**（每格精確停留幾幀、任意幀可跳任意幀），換掉它的資料表達（magic number → 型別）。

```ts
type FrameId = string;   // 可讀字串，例如 "punch_2"、"hurt_air"

interface FrameDef {
  id: FrameId;
  pose: PoseId;              // 引用姿勢池
  wait: number;              // 本格停留幾個模擬幀
  next: FrameId | "loop" | "destroy" | "toNeutral";
  behavior: Behavior;        // 取代 LF2 的 state 魔術數字
  velocity?: Partial<Vec3>;  // 進入本格時「設定」速度（LF2 的 dvx/dvy/dvz）
  mpCost?: number;
  centerOffset: Vec2;        // 繪製錨點
  bdy: Box[];                // 受擊盒
  itr: Itr[];                // 攻擊/互動盒
  opoint?: Opoint[];         // 生成物件
  cancels: Transition[];     // 本格可被打斷到哪（取代 hit_a / hit_j / hit_Fa…）
}
```

```ts
type Behavior =
  | { kind: "stand" } | { kind: "walk" } | { kind: "run" }
  | { kind: "airborne" }                          // 受重力
  | { kind: "attack" }
  | { kind: "defend"; absorb: number }
  | { kind: "hurt" } | { kind: "fall" } | { kind: "lying" }
  | { kind: "catching" } | { kind: "caught" }
  | { kind: "projectile" };
```

```ts
interface Transition {
  when: Condition;
  to: FrameId;
  priority: number;     // 大者優先
}

type Condition =
  | { kind: "command"; id: string }                 // 招式指令，如 "DvA"
  | { kind: "button"; button: "A" | "J" | "D" }
  | { kind: "direction"; dir: "forward" | "backward" | "up" | "down" }
  | { kind: "onGround" }
  | { kind: "and"; all: Condition[] };
```

### 4.3 判定盒

```ts
interface Itr {
  box: Box;
  kind: "attack" | "catch" | "pick" | "block";
  damage: number;
  fall: number;            // 累積至門檻即浮空
  bdefend: number;         // 累積至門檻即破防
  knockback: Vec3;
  hitStun: number;         // 命中硬直（幀）
  blockStun: number;
  zRange?: number;         // Z 判定門檻，預設取全域常數
  effect: "normal" | "burn" | "freeze" | "unblockable";
  onHitSelfFrame?: FrameId;  // 命中後自己跳到哪（用於命中確認取消）
}
```

**命中條件**：`itr` 與 `bdy` 的 x-y 矩形重疊 **且** `|attacker.z − victim.z| < zRange`。

Z 判定的粗糙**是特徵不是缺陷** —— 寬鬆的深度門檻讓「對齊深度」幾乎不用思考，混戰時不會因差一格深度而打空。這正是 LF2 爽快感的來源，不要「修正」它。

### 4.4 統一 Entity 模型

角色、子彈、武器**跑同一套 frame 引擎、同一套判定**，差別純粹在資料。
於是「子彈被打掉」「兩顆子彈對撞」「武器被打飛」全是**免費的湧現行為**，零特例程式碼。

```ts
interface Entity {
  id: EntityId;
  defId: string;        // ← 只存 id
  frameId: FrameId;     // ← 只存 id
  frameTimer: number;
  pos: Vec3; vel: Vec3;
  facing: 1 | -1;
  team: number;
  owner: EntityId | null;      // 誰打出來的
  hp: number; mp: number;
  fallGauge: number;           // 浮空累積
  defendGauge: number;         // 破防累積
  hitCooldown: Map<EntityId, number>;  // 防止同一擊重複命中
  catching: EntityId | null;
  caughtBy: EntityId | null;
}

interface GameState {
  frame: number;        // 唯一的時間來源
  rng: RngState;        // seeded PRNG，狀態存在 state 內
  entities: Entity[];
  nextEntityId: EntityId;
  camera: CameraState;
  sceneId: string;
}
```

> **熱重載的硬約束**：Entity 只持有 `defId` / `frameId` 字串，**絕不持有定義物件的參照**。
> 這是 §7 熱重載能成立的前提，也是最容易在趕工時破功的一條。

### 4.5 Opoint（生成物件）

```ts
interface Opoint {
  at: Vec3;                        // 相對角色的生成位置
  spawn: string;                   // 要生成的 def id —— 子彈也是一份 def
  frame: FrameId;
  velocity: Vec3;
  facing: "same" | "opposite";
  count?: number; spread?: number;
}
```

---

## 5. 模擬迴圈

固定 **60 Hz**。渲染以 `requestAnimationFrame` 驅動並對兩幀之間做**視覺內插**，但**永不寫回狀態**。

每個模擬幀的步驟順序（順序本身是規格，不可任意調換）：

1. `sampleInput` — 蒐集各 player 的 input snapshot
2. `resolveCommands` — 指令緩衝辨識（見 §6）
3. `applyTransitions` — 依 `cancels` 與 priority 決定跳格
4. `advanceFrames` — `frameTimer++`；達 `wait`（或攻擊方指定的硬直）則走 `next`
5. `applyPhysics` — 重力、摩擦、速度積分
6. `clampToScene` — 地板、`zboundary`、場景寬度、落地與倒地彈跳
7. `syncCatchPoints` — 把被抓者貼到抓人者的 `cpoint`；處理拋擲與解除
8. `resolveCollisions` — `itr` × `bdy` 全配對判定
9. `applyHitEffects` — 傷害、擊退、硬直、fall/defend 累積 → 可能改 frame
10. `spawnOpoints`
11. `cullEntities`
12. `updateCamera`

> 7 必須早於 8：被抓者的位置若晚一步同步，這一幀的判定會拿到上一幀的位置。
> 8 必須早於 9 且分開：結算會改變 frame，而改變 frame 會讓後續判定讀到不一致的盒子。

### 確定性紀律（可被 lint / review 檢查的條款）

- `src/sim/` 內禁用 `Date.now()`、`performance.now()`、`Math.random()`、任何 DOM 存取
- 隨機數一律走存在 `GameState.rng` 裡的 seeded PRNG
- 時間只從 `GameState.frame` 讀取
- 渲染層對 state 是唯讀

目標是**同機同 build 完全可重現**（足以支撐 replay 測試與除錯）。跨機器位元一致不是目標 —— 那只有 rollback netplay 需要，而網路已明確排除。

### 全域物理常數表

`src/sim/constants.ts` 集中管理，**全部標註來源與校準狀態**：

| 常數 | 值 | 狀態 |
|---|---|---|
| `GRAVITY` | 1.7 | 弧線已用測試釘住，**主觀手感待玩家確認** |
| `FRICTION_GROUND` / `FRICTION_AIR` | 1.0 / 0.0 | 同上 |
| `FALL_THRESHOLD` | 60 | **未使用**（M1 才會接上） |
| `DEFEND_THRESHOLD` | 60 | **未使用**（M1） |
| `DEFAULT_Z_RANGE` | 12 | **未使用**（M1 才有判定盒） |
| `MP_REGEN_PER_FRAME` | 0.15 | 已接上，數值**待校準** |
| `DOUBLE_TAP_WINDOW` | 12 幀 | 已接上，數值**待校準** |
| `COMMAND_BUFFER_FRAMES` | 6 幀 | 已接上，數值**待校準** |

z 方向速度不是全域常數，而是角色屬性（`walkSpeed.z` / `runSpeed.z`）—— LF2 各角色的 `walking_speedz` 本來就不同。

**目前的弧線基準**（由 `tests/movement.test.ts` 釘住，任何常數變動都會亮紅燈）：

| 量測 | 值 |
|---|---|
| 起跳預備 | 3 幀 |
| 滯空 | 18 幀（0.30 秒） |
| 最高點 | 70 px（角色全高約 78 px，故跳躍高度 ≈ 自身身高） |
| 走路橫越全場 794 px | 3.31 秒（4 px/幀） |
| 跑步橫越全場 | 1.47 秒（9 px/幀） |

> ⚠️ **這張表只完成了一半的校準。**
> 弧線的**幾何**已經量測、鎖定、且有回歸測試保護；但「主觀像不像 LF2」是玩過才能下的判斷，不是算出來的。
> 上表的比例（跳躍高度≈身高、橫越全場約 3.3 秒）與 LF2 相符，可以當作合理的起點，
> **但 M0 的這項驗收要由實際玩過的人簽名**。校準完成後請把本節標記改成「已校準」並註記依據。

---

## 6. 輸入系統

```ts
interface InputSource { poll(): InputSnapshot }   // keyboard / gamepad 各一份實作

interface InputSnapshot {
  up: boolean; down: boolean; left: boolean; right: boolean;
  A: boolean; J: boolean; D: boolean;   // 攻擊 / 跳 / 防禦
}
```

- 按鍵綁定從第一天就是**資料**，不硬寫
- 鍵盤與 Gamepad 都在第一版範圍內
- 已知限制：多人擠一個鍵盤會撞到 ghosting（多數薄膜鍵盤同時僅認約 6 鍵）。這是原版 LF2 也有的限制，不特別處理；Gamepad 是實質解法。

### 招式指令 DSL

```ts
interface CommandDef {
  id: string;                   // "DvA"
  sequence: InputToken[];       // 依序輸入
  windowFrames: number;         // 整串必須在幾幀內完成
}
```

兩條容易被忽略、但事後補會很痛的規則：

1. **衝突解析：較長序列優先。** `D>A` 與 `DA` 同時成立時 `D>A` 贏。
2. **緩衝在「可取消幀」才被消費**，而非按下當幀就判定。
   這是「明明按了卻沒出招」這類抱怨的唯一來源，一開始寫對幾乎免費。

---

## 7. 熱重載

Vite HMR + 資料層熱替換：角色定義變更時替換 registry，**進行中的實體保留當前 `frameId` 與 `frameTimer` 繼續跑**。

理由是純粹的算術：「改一個 `dvx` → 重整 → 選角 → 走位 → 出招」每輪約 15 秒，一天調 200 次即 50 分鐘純等待。但真正的成本不是時間，是**你會因此偷懶不去調** —— 而調數值就是這個專案的主要工作。

前提是 §4.4 的硬約束（Entity 只存 id 字串）不被破壞。

---

## 8. 測試策略

| 類型 | 對象 |
|---|---|
| 單元測試 | 碰撞判定、指令辨識與衝突解析、frame 轉移、物理積分 |
| **Replay 黃金測試** | 錄一段 input 序列 → 跑完 → 比對關鍵狀態雜湊 |

Replay 測試靠 §5 的確定性幾乎免費，而它是你有多個角色之後**唯一**能防止「調角色 A 的數值悄悄弄壞角色 B」的機制。

不做 E2E（真開瀏覽器操作）—— 對這類遊戲投報率太低。

---

## 9. 里程碑與驗收標準

### M0 — 骨幹（Skeleton）

專案初始化、目錄分層、ESLint 邊界規則、60Hz 確定性迴圈、Canvas 骨架人渲染、鍵盤 + Gamepad 輸入、replay 錄放框架、**全域常數表建立與校準**。

**驗收**：
- 一個骨架人能走、跑、跳，跳躍弧線經校準後主觀「像 LF2」
- 錄製 600 幀 input 重播兩次，狀態雜湊完全一致
- `src/sim/` import 違規會被 lint 擋下（故意寫一行違規驗證）

### M1 — 角色 #1 完全體（近戰基準）✅

frame 引擎、判定系統、連段、被打、防禦、破防、浮空、倒地、起身、抓投。

**驗收**：
- ✅ 兩個 #1 對打，**攻防循環完整無死狀態**
- ✅ 每一個 frame 都存在回到中立的路徑
- ✅ Replay 測試覆蓋：一般命中、防禦、破防、浮空、倒地起身、抓投

原本寫的是「逐一列舉所有 frame，確認沒有任何 frame 無法離開」。人工列舉在四十幾格時就已經不可靠，何況之後有十個角色 —— 所以改成兩層自動驗證：

| 層 | 做法 | 檔案 |
|---|---|---|
| **靜態** | 由引擎自身導出轉移邊，對 frame 圖做正反向 BFS，證明無孤兒格、無死狀態 | `tests/frame-graph.test.ts` |
| **動態** | 兩名角色隨機輸入對打 8×3000 幀，檢查抓取關係對稱性、數值有限性、無長時間鎖死 | `tests/soak.test.ts` |

關鍵是那些邊由**引擎自己的轉移邏輯**導出，不是測試另寫一份 —— 否則測試會跟引擎悄悄脫節，變成在驗證一份過期的想像。「被打」刻意不算成出路：只能靠挨打才離開的狀態就是死狀態。

> **本里程碑不可壓縮。** 引擎的裂縫幾乎都藏在「被打之後怎麼回到中立」，而那是最容易被跳過的部分。**#1 完全收尾才可以開 #2。**

#### M1 期間對設計的三處修正

1. **取消窗不能開在生效格。** 轉移在 step 3、判定在 step 9 —— 生效格若開放取消，按住攻擊鍵會在判定發生前就跳走，那一拳永遠打不到人。取消窗一律開在收招格。
2. **重複命中的防護要綁「格」而不是「倒數計時」。** 原本用 N 幀冷卻，結果抓住對手後的膝擊被前一擊的冷卻吃掉。改成記錄「我的哪一格已經打中過他」，離開該格即失效。
3. **硬直長度改由攻擊方決定**（`Itr.hitStun` 覆寫受擊格的 `wait`）。這是相對 LF2 的**刻意偏離** —— LF2 的硬直是受擊方動畫的固定長度。「這一擊有多黏」是攻擊的性質，放在攻擊方才調得動。

### M2 — 角色 #2（飛道具與能量）✅

統一 Entity 模型實戰驗證、`opoint` 生成、MP 消耗與回復、子彈對撞。

**驗收**：
- ✅ 子彈能被近戰打掉、兩顆子彈能對撞抵銷
- ✅ **引擎中沒有為子彈新增任何 `if (isProjectile)` 分支** ← 這才是真正的驗收條件；
  子彈的直線彈道、命中判定、被打散、對撞抵銷全部走 `behavior.kind`（跟 walk/run/airborne
  同一種分派方式）與既有的 itr×bdy 判定系統，零特例程式碼
- ✅ MP 消耗與回復正確

#### M2 期間對設計的兩處補強

1. **`mpCost` 原本是宣告了卻沒人讀的欄位。** M1 就定義在 `FrameDef` 上，但沒有任何程式碼
   真的去扣款或擋轉移。M2 補上 `frames.ts` 的 `canAfford`（`pickTransition` 過濾候選轉移）
   與 `enterFrame` 的扣款：MP 不夠時該轉移直接從候選名單消失，而不是進場後才打成負值。
   副作用是「錢不夠會退化成別的招式」而不是卡住不動——因為 defaultTransitions 給的一般
   攻擊仍然是候選之一，優先序較低但一直都在。
2. **「回得去中立」需要一個新的合法終點：消失。** `graph.ts` 的死狀態判定原本只認
   `entries.stand`；子彈的正常結局是 `next: "destroy"`，不是走回站立格。把所有終端格
   （`next === "destroy"`）也當成反向 BFS 的起點解決了這個問題——對格鬥角色沒有任何
   行為改變（沒有角色的 frame 用到 `"destroy"`），但讓子彈類 def 能通過同一套靜態驗證，
   不需要另開一套「這是子彈，規則不一樣」的測試。

### M3 — 角色 #3（移動特化）+ VS 極簡可玩版

衝刺、閃避、位移招。場景：1 個平坦場景，固定 2 人，只有血條，角色寫死於設定，無選單、無 AI，`FixedCamera`。

**驗收**：
- 三角色兩兩對打「不崩」：沒有無限連、沒有必勝招、沒有卡死
- 找一個沒看過程式碼的人玩，能在無說明下打完一場

### M4 — VS 完成態

選角畫面、血條 + 氣條 HUD、暫停選單、最多 4 人、**武器系統**（可撿、可丟、可打飛；`wpoint` 綁手、持械專屬動作組）。

**驗收**：
- 能連續打完多場而不需重整頁面
- 武器的實作**沒有繞過統一 Entity 模型**

### 後續方向（不在本次執行範圍）

Stage 模式（需 AI + `FollowCamera` + 關卡編排）→ Battle → Championship。
相機介面已在 M0 留好接縫，Stage 那條路沒有被堵死。

---

## 10. 明確排除項

以下皆為**有意識的排除**，不是遺漏：

- 網路對戰／rollback netcode
- AI 對手（到 M4 為止都沒有）
- 真 sprite 美術
- 原版 LF2 `.dat` 資料相容
- 定點數運算
- 除錯疊層、姿勢編輯器（見 §11）
- monorepo

---

## 11. 風險與觸發條件

| 風險 | 觸發條件 | 應對 |
|---|---|---|
| **判定 bug 難以定位**（已決定不做除錯疊層） | 單一命中判定問題卡超過 1 小時 | 最低限度保留一個 console 指令，可 dump 當前幀所有 `itr`/`bdy` 座標與 z 距離。「這一拳為何沒中」至少有五個互斥成因（z 超標、生效幀錯位、被輸入提早取消、state 不允許、指令優先序被搶），無視覺化只能靠猜 |
| **手打姿勢座標成為瓶頸**（已決定不做編輯器） | 手打座標時間超過該角色開發總時數的 30% | 停下來做瀏覽器內姿勢編輯器（約一天，可複用 `src/render/`）。屆時規格反而比現在清楚 |
| **常數校準沒做扎實** | — | M0 的驗收條件之一。校準未完成前的任何手感評估都不成立，會導致在錯誤地基上調整數百個角色數值 |
| **骨架美術評估不了手感** | M1 驗收時無法判斷打擊感 | M1 驗收採「盲測」：不看程式碼，純玩 |
| **統一 Entity 模型被繞過** | 出現第一個 `if (isProjectile)` | 立即停下重構。這個模型的全部價值在於零特例，破一次就退化成三個型別各寫特例 |

---

## 12. 首步

M0 第一項工作是**建立並校準全域物理常數表**（§5）。
在那之前不寫任何角色資料 —— 地基未定就蓋房子，之後每個角色的數值都要重調。
