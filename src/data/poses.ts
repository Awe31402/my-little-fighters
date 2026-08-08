import { pose, shifted } from "./skeleton";
import type { Pose, PoseId } from "../sim/types";

/**
 * 姿勢庫。M0 只需要站、走、跑、跳、落地、煞停。
 *
 * 座標目前是手打的（PLAN.md §2 #15）。當手打時間超過單一角色開發總時數的
 * 30% 時，就是停下來做瀏覽器內姿勢編輯器的訊號（PLAN.md §11）。
 */

const stand0 = pose({});

const stand1 = pose({
  head: { x: 0, y: -69 },
  neck: { x: 0, y: -59 },
  shoulderL: { x: -9, y: -57 },
  shoulderR: { x: 9, y: -57 },
  elbowL: { x: -12, y: -46 },
  elbowR: { x: 12, y: -46 },
  handL: { x: -11, y: -34 },
  handR: { x: 11, y: -34 },
});

// 走路四格：對角擺動（左腳前 → 交會 → 右腳前 → 交會）
const walk0 = pose({
  hipL: { x: -5, y: -34 },
  hipR: { x: 5, y: -34 },
  kneeL: { x: -13, y: -19 },
  kneeR: { x: 9, y: -18 },
  footL: { x: -18, y: -2 },
  footR: { x: 14, y: 0 },
  elbowL: { x: 8, y: -47 },
  elbowR: { x: -10, y: -47 },
  handL: { x: 14, y: -40 },
  handR: { x: -14, y: -40 },
});

const walk1 = pose({
  kneeL: { x: -4, y: -18 },
  kneeR: { x: 4, y: -18 },
  footL: { x: -4, y: 0 },
  footR: { x: 6, y: -4 },
  elbowL: { x: -2, y: -47 },
  elbowR: { x: 2, y: -47 },
  handL: { x: 2, y: -37 },
  handR: { x: -2, y: -37 },
});

const walk2 = pose({
  hipL: { x: -5, y: -34 },
  hipR: { x: 5, y: -34 },
  kneeL: { x: 9, y: -18 },
  kneeR: { x: -13, y: -19 },
  footL: { x: 14, y: 0 },
  footR: { x: -18, y: -2 },
  elbowL: { x: -10, y: -47 },
  elbowR: { x: 8, y: -47 },
  handL: { x: -14, y: -40 },
  handR: { x: 14, y: -40 },
});

const walk3 = pose({
  kneeL: { x: -4, y: -18 },
  kneeR: { x: 4, y: -18 },
  footL: { x: -6, y: -4 },
  footR: { x: 4, y: 0 },
  elbowL: { x: 2, y: -47 },
  elbowR: { x: -2, y: -47 },
  handL: { x: -2, y: -37 },
  handR: { x: 2, y: -37 },
});

// 跑步三格：重心前傾、步幅加大、手臂夾緊
const RUN_LEAN = pose({
  head: { x: 8, y: -67 },
  neck: { x: 5, y: -57 },
  pelvis: { x: -2, y: -33 },
  shoulderL: { x: -3, y: -55 },
  shoulderR: { x: 13, y: -55 },
});

const run0: Pose = {
  ...RUN_LEAN,
  elbowL: { x: -10, y: -48 },
  elbowR: { x: 20, y: -48 },
  handL: { x: 0, y: -44 },
  handR: { x: 10, y: -44 },
  hipL: { x: -7, y: -33 },
  hipR: { x: 3, y: -33 },
  kneeL: { x: -18, y: -22 },
  kneeR: { x: 12, y: -26 },
  footL: { x: -24, y: -6 },
  footR: { x: 20, y: -14 },
};

const run1: Pose = {
  ...RUN_LEAN,
  elbowL: { x: 6, y: -48 },
  elbowR: { x: 4, y: -48 },
  handL: { x: 12, y: -44 },
  handR: { x: -2, y: -44 },
  hipL: { x: -6, y: -33 },
  hipR: { x: 4, y: -33 },
  kneeL: { x: -2, y: -20 },
  kneeR: { x: 2, y: -22 },
  footL: { x: -2, y: 0 },
  footR: { x: 0, y: -10 },
};

const run2: Pose = {
  ...RUN_LEAN,
  elbowL: { x: 20, y: -48 },
  elbowR: { x: -10, y: -48 },
  handL: { x: 10, y: -44 },
  handR: { x: 0, y: -44 },
  hipL: { x: -7, y: -33 },
  hipR: { x: 3, y: -33 },
  kneeL: { x: 12, y: -26 },
  kneeR: { x: -18, y: -22 },
  footL: { x: 20, y: -14 },
  footR: { x: -24, y: -6 },
};

// 煞停：重心後仰、雙腳撐地
const runStop = pose({
  head: { x: -6, y: -69 },
  neck: { x: -4, y: -59 },
  pelvis: { x: 2, y: -32 },
  elbowL: { x: -16, y: -50 },
  elbowR: { x: 14, y: -50 },
  handL: { x: -20, y: -58 },
  handR: { x: 18, y: -58 },
  kneeL: { x: -14, y: -17 },
  kneeR: { x: 12, y: -18 },
  footL: { x: -20, y: 0 },
  footR: { x: 16, y: 0 },
});

// 起跳準備（蹲）
const crouch = pose({
  head: { x: 0, y: -56 },
  neck: { x: 0, y: -47 },
  pelvis: { x: 0, y: -26 },
  shoulderL: { x: -9, y: -45 },
  shoulderR: { x: 9, y: -45 },
  elbowL: { x: -14, y: -36 },
  elbowR: { x: 14, y: -36 },
  handL: { x: -16, y: -26 },
  handR: { x: 16, y: -26 },
  hipL: { x: -7, y: -26 },
  hipR: { x: 7, y: -26 },
  kneeL: { x: -11, y: -14 },
  kneeR: { x: 11, y: -14 },
  footL: { x: -7, y: 0 },
  footR: { x: 7, y: 0 },
});

// 騰空：膝蓋收起。整體上抬讓「腳離地」在視覺上成立。
const airborne = shifted(
  pose({
    elbowL: { x: -15, y: -55 },
    elbowR: { x: 15, y: -55 },
    handL: { x: -17, y: -66 },
    handR: { x: 17, y: -66 },
    hipL: { x: -6, y: -34 },
    hipR: { x: 6, y: -34 },
    kneeL: { x: -10, y: -24 },
    kneeR: { x: 8, y: -22 },
    footL: { x: -6, y: -12 },
    footR: { x: 12, y: -14 },
  }),
  0,
  -4,
);

// ── 攻擊 ──────────────────────────────────────────────────────
// 每一招都拆成 起手 / 生效 / 收招 三格。只有「生效」那格帶 itr，
// 起手與收招是給對手的反應空間 —— 沒有這兩格，格鬥就只剩比誰按得快。

/** 直拳起手：重心後移、拳收在腰際 */
const punch1Start = pose({
  neck: { x: -2, y: -60 },
  shoulderL: { x: -11, y: -58 },
  shoulderR: { x: 7, y: -58 },
  elbowL: { x: -16, y: -50 },
  elbowR: { x: 2, y: -48 },
  handL: { x: -8, y: -46 },
  handR: { x: -6, y: -42 },
  hipL: { x: -7, y: -34 },
  kneeL: { x: -10, y: -18 },
  footL: { x: -12, y: 0 },
});

/** 直拳生效：整條手臂打直、肩膀跟上 */
const punch1Hit = pose({
  head: { x: 3, y: -70 },
  neck: { x: 2, y: -60 },
  shoulderL: { x: -6, y: -58 },
  shoulderR: { x: 11, y: -58 },
  elbowL: { x: -12, y: -46 },
  elbowR: { x: 24, y: -55 },
  handL: { x: -10, y: -36 },
  handR: { x: 38, y: -56 },
  hipL: { x: -7, y: -34 },
  kneeL: { x: -11, y: -18 },
  footL: { x: -13, y: 0 },
});

/** 第二拳：換手、身體轉過來 */
const punch2Hit = pose({
  head: { x: 3, y: -70 },
  neck: { x: 2, y: -60 },
  shoulderL: { x: 4, y: -58 },
  shoulderR: { x: -2, y: -58 },
  elbowL: { x: 20, y: -56 },
  elbowR: { x: -14, y: -46 },
  handL: { x: 36, y: -58 },
  handR: { x: -12, y: -38 },
  hipL: { x: -6, y: -34 },
  kneeL: { x: -9, y: -18 },
  footL: { x: -11, y: 0 },
});

/** 第三下踢擊：連段收尾，打擊點較高且會把人打飛 */
const punch3Hit = pose({
  head: { x: -4, y: -68 },
  neck: { x: -3, y: -58 },
  pelvis: { x: -2, y: -34 },
  shoulderL: { x: -12, y: -56 },
  shoulderR: { x: 6, y: -56 },
  elbowL: { x: -20, y: -48 },
  elbowR: { x: -6, y: -46 },
  handL: { x: -24, y: -58 },
  handR: { x: -14, y: -54 },
  hipL: { x: -8, y: -34 },
  hipR: { x: 4, y: -34 },
  kneeL: { x: -12, y: -20 },
  kneeR: { x: 20, y: -40 },
  footL: { x: -14, y: 0 },
  footR: { x: 40, y: -44 },
});

/** 跑動攻擊：衝撞式的肩撞 */
const runAttackHit: Pose = {
  ...RUN_LEAN,
  elbowL: { x: 8, y: -50 },
  elbowR: { x: 22, y: -52 },
  handL: { x: 22, y: -50 },
  handR: { x: 34, y: -54 },
  hipL: { x: -8, y: -33 },
  hipR: { x: 2, y: -33 },
  kneeL: { x: -16, y: -22 },
  kneeR: { x: 10, y: -24 },
  footL: { x: -22, y: -4 },
  footR: { x: 18, y: -12 },
};

/** 空中攻擊：下劈腿 */
const jumpAttackHit = shifted(
  pose({
    elbowL: { x: -16, y: -54 },
    elbowR: { x: 14, y: -56 },
    handL: { x: -20, y: -64 },
    handR: { x: 20, y: -66 },
    hipL: { x: -6, y: -34 },
    hipR: { x: 6, y: -34 },
    kneeL: { x: -12, y: -22 },
    kneeR: { x: 16, y: -30 },
    footL: { x: -8, y: -10 },
    footR: { x: 32, y: -18 },
  }),
  0,
  -4,
);

// ── 防禦與受擊 ────────────────────────────────────────────────

/** 防禦架式：雙手護在身前 */
const defend = pose({
  head: { x: -2, y: -69 },
  neck: { x: -1, y: -59 },
  shoulderL: { x: -10, y: -57 },
  shoulderR: { x: 8, y: -57 },
  elbowL: { x: -6, y: -46 },
  elbowR: { x: 10, y: -46 },
  handL: { x: 10, y: -54 },
  handR: { x: 14, y: -60 },
  kneeL: { x: -7, y: -18 },
  kneeR: { x: 5, y: -18 },
  footL: { x: -8, y: 0 },
  footR: { x: 6, y: 0 },
});

/** 擋下攻擊的瞬間：被推得往後仰 */
const defendHit = pose({
  head: { x: -8, y: -68 },
  neck: { x: -6, y: -58 },
  pelvis: { x: -3, y: -34 },
  shoulderL: { x: -14, y: -56 },
  shoulderR: { x: 3, y: -56 },
  elbowL: { x: -12, y: -46 },
  elbowR: { x: 5, y: -46 },
  handL: { x: 4, y: -54 },
  handR: { x: 8, y: -60 },
  kneeL: { x: -9, y: -18 },
  kneeR: { x: 3, y: -18 },
  footL: { x: -12, y: 0 },
  footR: { x: 4, y: 0 },
});

/** 破防：架式被打散、門戶大開 */
const broken = pose({
  head: { x: -10, y: -66 },
  neck: { x: -7, y: -57 },
  pelvis: { x: -2, y: -33 },
  shoulderL: { x: -17, y: -55 },
  shoulderR: { x: 1, y: -55 },
  elbowL: { x: -26, y: -46 },
  elbowR: { x: -2, y: -44 },
  handL: { x: -32, y: -34 },
  handR: { x: 2, y: -32 },
  hipL: { x: -7, y: -33 },
  hipR: { x: 5, y: -33 },
  kneeL: { x: -13, y: -17 },
  kneeR: { x: 5, y: -17 },
  footL: { x: -18, y: 0 },
  footR: { x: 4, y: 0 },
});

/** 一般受擊：上半身被打得後仰 */
const hurt = pose({
  head: { x: -9, y: -67 },
  neck: { x: -6, y: -58 },
  pelvis: { x: -1, y: -34 },
  shoulderL: { x: -15, y: -56 },
  shoulderR: { x: 2, y: -56 },
  elbowL: { x: -22, y: -48 },
  elbowR: { x: -4, y: -47 },
  handL: { x: -26, y: -38 },
  handR: { x: -6, y: -36 },
  kneeL: { x: -8, y: -18 },
  kneeR: { x: 4, y: -18 },
  footL: { x: -10, y: 0 },
  footR: { x: 4, y: 0 },
});

/** 浮空：整個人被打飛，四肢張開 */
const fallAir = shifted(
  pose({
    head: { x: -14, y: -62 },
    neck: { x: -10, y: -55 },
    pelvis: { x: 0, y: -36 },
    shoulderL: { x: -19, y: -53 },
    shoulderR: { x: -2, y: -53 },
    elbowL: { x: -32, y: -60 },
    elbowR: { x: -12, y: -62 },
    handL: { x: -42, y: -70 },
    handR: { x: -18, y: -74 },
    hipL: { x: -5, y: -36 },
    hipR: { x: 6, y: -36 },
    kneeL: { x: 8, y: -30 },
    kneeR: { x: 18, y: -34 },
    footL: { x: 22, y: -24 },
    footR: { x: 34, y: -30 },
  }),
  0,
  -2,
);

/** 倒地：整個人躺平在地面上 */
const lying: Pose = {
  head: { x: -30, y: -8 },
  neck: { x: -22, y: -7 },
  pelvis: { x: 2, y: -6 },
  shoulderL: { x: -20, y: -10 },
  shoulderR: { x: -20, y: -4 },
  elbowL: { x: -30, y: -14 },
  elbowR: { x: -28, y: -2 },
  handL: { x: -40, y: -12 },
  handR: { x: -38, y: -3 },
  hipL: { x: 2, y: -9 },
  hipR: { x: 2, y: -4 },
  kneeL: { x: 16, y: -10 },
  kneeR: { x: 16, y: -4 },
  footL: { x: 28, y: -7 },
  footR: { x: 28, y: -2 },
};

/** 起身：撐地站起的中間姿勢 */
const getup = pose({
  head: { x: -14, y: -44 },
  neck: { x: -11, y: -38 },
  pelvis: { x: 0, y: -22 },
  shoulderL: { x: -18, y: -36 },
  shoulderR: { x: -4, y: -36 },
  elbowL: { x: -26, y: -24 },
  elbowR: { x: -8, y: -22 },
  handL: { x: -30, y: -6 },
  handR: { x: -10, y: -4 },
  hipL: { x: -4, y: -22 },
  hipR: { x: 6, y: -22 },
  kneeL: { x: -6, y: -12 },
  kneeR: { x: 14, y: -14 },
  footL: { x: -6, y: 0 },
  footR: { x: 16, y: 0 },
});

// ── 抓投 ──────────────────────────────────────────────────────

/** 抓取的伸手動作 */
const catchTry = pose({
  head: { x: 3, y: -70 },
  neck: { x: 2, y: -60 },
  shoulderL: { x: -7, y: -58 },
  shoulderR: { x: 11, y: -58 },
  elbowL: { x: 8, y: -54 },
  elbowR: { x: 16, y: -54 },
  handL: { x: 24, y: -54 },
  handR: { x: 30, y: -56 },
  hipL: { x: -7, y: -34 },
  kneeL: { x: -9, y: -18 },
  footL: { x: -11, y: 0 },
});

/** 抓住不放：一手揪著對方 */
const catchHold = pose({
  head: { x: 2, y: -70 },
  neck: { x: 1, y: -60 },
  shoulderL: { x: -8, y: -58 },
  shoulderR: { x: 10, y: -58 },
  elbowL: { x: -12, y: -48 },
  elbowR: { x: 18, y: -56 },
  handL: { x: -10, y: -38 },
  handR: { x: 28, y: -58 },
  hipL: { x: -7, y: -34 },
  hipR: { x: 5, y: -34 },
  kneeL: { x: -9, y: -18 },
  footL: { x: -11, y: 0 },
});

/** 抓住時的膝擊 */
const catchKnee = pose({
  head: { x: 0, y: -70 },
  neck: { x: 0, y: -60 },
  elbowL: { x: -10, y: -48 },
  elbowR: { x: 18, y: -54 },
  handL: { x: -6, y: -40 },
  handR: { x: 28, y: -56 },
  hipL: { x: -7, y: -34 },
  hipR: { x: 5, y: -34 },
  kneeL: { x: -10, y: -18 },
  kneeR: { x: 16, y: -34 },
  footL: { x: -11, y: 0 },
  footR: { x: 12, y: -18 },
});

/** 摔出去 */
const throwOut = pose({
  head: { x: 6, y: -68 },
  neck: { x: 4, y: -58 },
  pelvis: { x: -2, y: -34 },
  shoulderL: { x: -5, y: -56 },
  shoulderR: { x: 13, y: -56 },
  elbowL: { x: 12, y: -62 },
  elbowR: { x: 24, y: -62 },
  handL: { x: 28, y: -70 },
  handR: { x: 38, y: -68 },
  hipL: { x: -8, y: -34 },
  hipR: { x: 3, y: -34 },
  kneeL: { x: -14, y: -18 },
  kneeR: { x: 6, y: -18 },
  footL: { x: -18, y: 0 },
  footR: { x: 8, y: 0 },
});

/** 被抓住：雙腳離地、被拎在半空 */
const caught = shifted(
  pose({
    head: { x: 0, y: -68 },
    elbowL: { x: -16, y: -52 },
    elbowR: { x: 16, y: -52 },
    handL: { x: -20, y: -62 },
    handR: { x: 20, y: -62 },
    kneeL: { x: -8, y: -20 },
    kneeR: { x: 8, y: -20 },
    footL: { x: -10, y: -8 },
    footR: { x: 10, y: -8 },
  }),
  0,
  -6,
);

// ── 施法者 #2：能量彈 ────────────────────────────────────────────
// M2 只需要三格施法動作（起手聚氣 / 生效放出 / 收招）與子彈本身兩格。
// 其餘姿勢（站、走、跑、跳、防禦、受擊…）直接沿用上面的姿勢庫 ——
// 骨架姿勢是通用的人體動作，不是角色專屬資產，沒有理由每個角色重畫一份。

/** 施法起手：雙手收到胸前聚氣 */
const castStart = pose({
  head: { x: 2, y: -70 },
  neck: { x: 1, y: -60 },
  shoulderL: { x: -6, y: -58 },
  shoulderR: { x: 9, y: -58 },
  elbowL: { x: 0, y: -52 },
  elbowR: { x: 14, y: -52 },
  handL: { x: 6, y: -44 },
  handR: { x: 18, y: -46 },
  hipL: { x: -7, y: -34 },
  kneeL: { x: -9, y: -18 },
  footL: { x: -11, y: 0 },
});

/** 施法生效：雙手向前推出，能量彈射出的瞬間 */
const castHit = pose({
  head: { x: 4, y: -71 },
  neck: { x: 3, y: -61 },
  shoulderL: { x: -4, y: -59 },
  shoulderR: { x: 12, y: -59 },
  elbowL: { x: 6, y: -54 },
  elbowR: { x: 28, y: -56 },
  handL: { x: 14, y: -48 },
  handR: { x: 44, y: -56 },
  hipL: { x: -7, y: -34 },
  kneeL: { x: -10, y: -18 },
  footL: { x: -12, y: 0 },
});

/** 施法收招：後座力讓雙手收回 */
const castEnd = pose({
  head: { x: -2, y: -69 },
  neck: { x: -1, y: -59 },
  shoulderL: { x: -9, y: -57 },
  shoulderR: { x: 6, y: -57 },
  elbowL: { x: -14, y: -48 },
  elbowR: { x: 4, y: -46 },
  handL: { x: -18, y: -40 },
  handR: { x: 8, y: -38 },
  hipL: { x: -7, y: -34 },
  kneeL: { x: -9, y: -18 },
  footL: { x: -11, y: 0 },
});

/**
 * 能量彈飛行中：所有關節收縮在實體位置附近，讓骨架讀起來是一顆緊實的球，
 * 而不是一個攤開的火柴人。子彈的「姿勢」跟角色的姿勢是同一套資料格式 ——
 * 這正是統一 Entity 模型的體現，不需要另外的渲染路徑。
 */
const energyFly: Pose = {
  head: { x: 0, y: -6 },
  neck: { x: 0, y: -3 },
  pelvis: { x: 0, y: 3 },
  shoulderL: { x: -5, y: -2 },
  shoulderR: { x: 5, y: -2 },
  elbowL: { x: -8, y: 0 },
  elbowR: { x: 8, y: 0 },
  handL: { x: -10, y: 2 },
  handR: { x: 10, y: 2 },
  hipL: { x: -4, y: 4 },
  hipR: { x: 4, y: 4 },
  kneeL: { x: -6, y: 7 },
  kneeR: { x: 6, y: 7 },
  footL: { x: -3, y: 9 },
  footR: { x: 3, y: 9 },
};

/** 能量彈破裂：關節向四面炸開成一個星芒。 */
const energyBreak: Pose = {
  head: { x: 0, y: 0 },
  neck: { x: 0, y: 0 },
  pelvis: { x: 0, y: 0 },
  shoulderL: { x: -14, y: -14 },
  shoulderR: { x: 14, y: -14 },
  elbowL: { x: -22, y: -22 },
  elbowR: { x: 22, y: -22 },
  handL: { x: -30, y: -30 },
  handR: { x: 30, y: -30 },
  hipL: { x: -14, y: 14 },
  hipR: { x: 14, y: 14 },
  kneeL: { x: -22, y: 22 },
  kneeR: { x: 22, y: 22 },
  footL: { x: -30, y: 30 },
  footR: { x: 30, y: 30 },
};

export const POSES: Readonly<Record<PoseId, Pose>> = {
  stand_0: stand0,
  stand_1: stand1,
  walk_0: walk0,
  walk_1: walk1,
  walk_2: walk2,
  walk_3: walk3,
  run_0: run0,
  run_1: run1,
  run_2: run2,
  run_stop: runStop,
  crouch,
  airborne,

  punch1_start: punch1Start,
  punch1_hit: punch1Hit,
  punch2_hit: punch2Hit,
  punch3_hit: punch3Hit,
  run_attack_hit: runAttackHit,
  jump_attack_hit: jumpAttackHit,

  defend,
  defend_hit: defendHit,
  broken,
  hurt,
  fall_air: fallAir,
  lying,
  getup,

  catch_try: catchTry,
  catch_hold: catchHold,
  catch_knee: catchKnee,
  throw_out: throwOut,
  caught,

  cast_start: castStart,
  cast_hit: castHit,
  cast_end: castEnd,
  energy_fly: energyFly,
  energy_break: energyBreak,
};
