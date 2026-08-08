/**
 * 全域物理常數（PLAN.md §5）。
 *
 * ⚠️ 校準狀態說明
 * ────────────────────────────────────────────────────────────────
 * 本專案的忠實度策略是「**全域常數嚴格復刻 LF2、角色招式自行設計**」，
 * 所以這張表就是整個手感的地基 —— 抄錯了，後面每個角色的數值都要重調。
 *
 * 下列標記 `待校準` 的數值是**依 LF2 社群通行值填入的起始值，尚未實測驗證**。
 * M0 的驗收條件之一就是把它們逐項校準到「跳躍弧線主觀像 LF2」為止。
 * 校準完成的項目請把標記改成 `已校準 YYYY-MM-DD`，並在此註記依據。
 */

/** 模擬頻率。渲染以 rAF 驅動並對兩幀之間做視覺內插，但永不寫回狀態。 */
export const SIM_HZ = 60;
export const SIM_DT_MS = 1000 / SIM_HZ;

/** 單幀最多補跑幾步，避免分頁切回來時一次追上千幀。 */
export const MAX_CATCHUP_STEPS = 5;

// ── 物理 ──────────────────────────────────────────────────────

/** 每幀加到 vel.y 的重力。y 往上為負，所以這是正值。〔待校準〕 */
export const GRAVITY = 1.7;

/** 落地時的地面高度。 */
export const GROUND_Y = 0;

/** 站立/走動時，水平速度每幀朝 0 遞減的量（線性摩擦）。〔待校準〕 */
export const FRICTION_GROUND = 1.0;

/** 空中的水平阻力。LF2 幾乎沒有空中阻力。〔待校準〕 */
export const FRICTION_AIR = 0.0;

// z 方向的移動速度不是全域常數，而是角色屬性（EntityDef.walkSpeed.z / runSpeed.z）——
// LF2 各角色的 walking_speedz / running_speedz 本來就不同。

/** 速度絕對值小於此值即歸零，避免浮點殘渣讓實體永遠「在動」。 */
export const VELOCITY_EPSILON = 0.05;

// ── 戰鬥（M1 起才會用到，先集中定義避免散落）───────────────────

/** fall 累積達此值即浮空。LF2 另有 20/40/60 的分級。〔待校準〕 */
export const FALL_THRESHOLD = 60;

/**
 * fall 量表每幀回復量。
 *
 * 這個值決定「連段能接多久」—— 回復太快則浮空幾乎打不出來，
 * 太慢則兩三拳就能把人打飛、連段消失。是最需要實測的戰鬥常數。〔待校準〕
 */
export const FALL_RECOVER_PER_FRAME = 0.35;

/** 防禦累積達此值即破防。〔待校準〕 */
export const DEFEND_THRESHOLD = 60;

/** 防禦量表每幀回復量。〔待校準〕 */
export const DEFEND_RECOVER_PER_FRAME = 0.5;

/** 擋下攻擊時仍會受到的傷害比例。LF2 的防禦不是完全免傷。〔待校準〕 */
export const DEFEND_DAMAGE_RATIO = 0.1;

/** 擋下攻擊時擊退的衰減比例。〔待校準〕 */
export const DEFEND_KNOCKBACK_RATIO = 0.35;

/** 浮空時額外附加的上拋初速，讓被打飛看得出是「飛」而不是「滑」。〔待校準〕 */
export const FALL_LAUNCH_VY = -7;

/** 倒地後彈跳一次的速度門檻：落地時垂直速度超過此值才會彈起。〔待校準〕 */
export const BOUNCE_THRESHOLD_VY = 9;

/** 落地彈跳保留的垂直速度比例。〔待校準〕 */
export const BOUNCE_RETAIN = 0.35;

/**
 * Z 命中寬容度：|attacker.z − victim.z| 小於此值才算命中。
 *
 * 這個值的「粗糙」是特徵不是缺陷 —— 寬鬆的深度門檻讓對齊深度幾乎不用思考，
 * 混戰時不會因差一格深度而打空。不要為了「正確」把它調小。〔待校準〕
 */
export const DEFAULT_Z_RANGE = 12;

/** 每幀回復的 MP。〔待校準〕 */
export const MP_REGEN_PER_FRAME = 0.15;


// ── 輸入 ──────────────────────────────────────────────────────

/** 輸入邊緣歷史保留幾幀，須大於任何指令的 windowFrames。 */
export const INPUT_HISTORY_FRAMES = 40;

/** 連點兩下起跑的判定窗。〔待校準〕 */
export const DOUBLE_TAP_WINDOW = 12;

/**
 * 指令緩衝窗：指令成立後可保留幾幀等待「可取消幀」出現。
 * 太短會讓玩家覺得「按了沒反應」，太長會讓動作結束後意外續招。〔待校準〕
 */
export const COMMAND_BUFFER_FRAMES = 6;
