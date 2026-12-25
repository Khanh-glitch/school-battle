import type { MoveName } from './moves.gen';
import type { EaseName } from './util';

type V3 = [number, number, number];

/**
 * Tư thế viết bằng độ, trên khung xương T-pose (nhân vật nhìn về -Z, tay trái ở -X).
 *   thân:  x<0 gập trước · y>0 xoay trái · z>0 nghiêng trái
 *   vai L: z>0 hạ tay · y<0 đưa ra trước · x>0 nâng lên   (R đối xứng)
 *   khuỷu: L y<0 / R y>0 gập vào · x=90 đổi mặt phẳng gập lên trên
 *   đùi:   x>0 ra trước · gối: x<0 gập
 */
export interface Pose {
  hips?: V3; spine?: V3; chest?: V3; neck?: V3; head?: V3;
  shL?: V3; uaL?: V3; laL?: V3; haL?: V3;
  shR?: V3; uaR?: V3; laR?: V3; haR?: V3;
  ulL?: V3; llL?: V3; ftL?: V3;
  ulR?: V3; llR?: V3; ftR?: V3;
  /** độ nắm tay 0..1 */
  fl?: number; fr?: number;
  /** chỉ ngón trỏ */
  ptL?: number; ptR?: number;
  /** nâng thân so với mặt đất (m) */
  y?: number;
  /** false = không tự đặt chân xuống sàn, dùng `hy` làm cao độ hông */
  gnd?: boolean;
  hy?: number;
}

export interface Clip {
  keys: [number, Pose, EaseName?][];
  loop?: boolean;
  /** nhịp hình/giây khi bật limited animation */
  fps?: number;
}

const N: Pose = {
  uaL: [6, 0, 74], laL: [0, -14, 0], uaR: [6, 0, -74], laR: [0, 14, 0], fl: 0.3, fr: 0.3,
};
const P = (o: Pose): Pose => ({ ...N, ...o });
const V = (b: Pose, o: Pose): Pose => ({ ...b, ...o });

/** Lật trái/phải. */
export function mirror(p: Pose): Pose {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    const nk = k === 'fl' ? 'fr' : k === 'fr' ? 'fl' : k.endsWith('L') ? k.slice(0, -1) + 'R' : k.endsWith('R') ? k.slice(0, -1) + 'L' : k;
    o[nk] = Array.isArray(v) ? [v[0], -v[1], -v[2]] : v;
  }
  return o as Pose;
}

/* ---------- đứng, thủ, chạy ---------- */
const STAND = P({ head: [-3, 0, 2], haR: [0, -48, 0], ulL: [2, 0, -2], ulR: [-2, 0, 2] });

const GUARD = P({
  hips: [-6, -34, 0], spine: [-8, -4, 0], chest: [-4, -4, 0], neck: [6, 18, 0], head: [6, 22, 0],
  uaL: [44, -18, 58], laL: [0, -78, 0], haL: [0, -8, 0], fl: 0.5,
  uaR: [-34, 0, -56], laR: [10, 18, 0], haR: [0, -58, 0], fr: 1,
  ulL: [40, 6, -8], llL: [-42, 0, 0], ftL: [4, 0, 0],
  ulR: [-28, -14, 10], llR: [-12, 0, 0], ftR: [4, 0, 0],
});
const GUARD2 = V(GUARD, { spine: [-11, -4, 0], uaL: [40, -18, 60], uaR: [-31, 0, -58], ulL: [45, 6, -8], llL: [-50, 0, 0], llR: [-16, 0, 0] });

// Chạy kiểu ninja: thân đổ tới trước, hai tay thả ra sau.
const RUN_A = P({
  hips: [-14, 6, 0], spine: [-22, -4, 0], chest: [-10, 0, 0], neck: [18, 0, 0], head: [22, 0, 0],
  uaL: [-66, 0, 62], laL: [0, -6, 0], uaR: [-62, 0, -62], laR: [0, 6, 0], fl: 0.1, fr: 1,
  ulL: [68, 0, 0], llL: [-42, 0, 0], ulR: [-34, 0, 0], llR: [-62, 0, 0], ftR: [-30, 0, 0],
});
const RUN_B = V(RUN_A, { hips: [-14, 0, 0], ulL: [22, 0, 0], llL: [-18, 0, 0], ulR: [24, 0, 0], llR: [-104, 0, 0], y: 0.05 });

/* ---------- combo thước bảng ---------- */
const A1W = P({
  hips: [-2, -30, 0], spine: [2, -22, 0], chest: [4, -20, 0], neck: [0, 28, 0], head: [0, 34, 0],
  uaR: [0, -26, 52], laR: [84, 62, 0], fr: 1, uaL: [18, -70, 28], laL: [0, -40, 0], fl: 0.7,
  ulL: [36, 0, -6], llL: [-36, 0, 0], ulR: [-26, 0, 8], llR: [-10, 0, 0],
});
const A1H = P({
  hips: [-12, 40, 0], spine: [-14, 22, -4], chest: [-8, 24, 0], neck: [4, -24, 0], head: [6, -34, 0],
  uaR: [-6, 104, -34], laR: [-14, 8, 0], fr: 1, uaL: [-34, 10, 52], laL: [0, -34, 0], fl: 0.8,
  ulR: [58, 0, 6], llR: [-54, 0, 0], ulL: [-36, 0, -8], llL: [-8, 0, 0], ftL: [-6, 0, 0],
});
const A2W = V(A1H, { hips: [-10, 48, 0], uaR: [6, 126, -26], laR: [30, 58, 0] });
const A2H = P({
  hips: [-8, -46, 0], spine: [-6, -26, 4], chest: [-2, -24, 0], neck: [2, 34, 0], head: [2, 40, 0],
  uaR: [0, -12, -6], laR: [4, 6, 0], haR: [0, -22, 0], fr: 1, uaL: [22, -64, 40], laL: [0, -70, 0], fl: 0.8,
  ulL: [54, 0, -6], llL: [-50, 0, 0], ulR: [-36, 0, 10], llR: [-8, 0, 0], ftR: [-6, 0, 0],
});
const A3W = P({
  hips: [-20, -26, 0], spine: [-26, -14, 0], chest: [-14, -14, 0], neck: [18, 20, 0], head: [18, 24, 0],
  uaR: [-52, 0, -52], laR: [40, 30, 0], fr: 1, uaL: [30, -50, 40], laL: [0, -60, 0], fl: 0.8,
  ulL: [84, 0, -8], llL: [-92, 0, 0], ulR: [18, 0, 10], llR: [-98, 0, 0], ftR: [-34, 0, 0],
});
const A3H = P({
  hips: [10, 22, 0], spine: [16, 14, 0], chest: [14, 12, 0], neck: [10, -8, 0], head: [16, -12, 0],
  uaR: [0, 34, 78], laR: [60, 10, 0], fr: 1, uaL: [-40, 0, 50], laL: [0, -20, 0], fl: 0.8,
  ulR: [30, 0, 4], llR: [-30, 0, 0], ulL: [-22, 0, -6], llL: [-6, 0, 0], ftL: [-34, 0, 0], y: 0.06,
});
const A4W = P({
  hips: [14, 0, 0], spine: [18, 0, 0], chest: [16, 0, 0], neck: [-4, 0, 0], head: [-12, 0, 0],
  uaR: [0, 58, 74], laR: [80, 74, 0], fr: 1, uaL: [0, -58, -74], laL: [80, -74, 0], fl: 1,
  ulL: [64, 0, -10], llL: [-112, 0, 0], ulR: [18, 0, 10], llR: [-104, 0, 0], ftL: [-24, 0, 0], ftR: [-30, 0, 0], gnd: false, hy: 1.62,
});
const A4H = P({
  hips: [-34, 0, 0], spine: [-34, 0, 0], chest: [-20, 0, 0], neck: [26, 0, 0], head: [30, 0, 0],
  uaR: [6, 84, -34], laR: [50, 14, 0], fr: 1, uaL: [6, -84, 34], laL: [50, -14, 0], fl: 1,
  ulL: [98, 0, -12], llL: [-104, 0, 0], ulR: [6, 0, 14], llR: [-84, 0, 0], ftR: [-36, 0, 0],
});

/* ---------- ăn đòn ---------- */
const HURT1 = P({
  hips: [14, 14, 0], spine: [20, 12, 0], chest: [12, 8, 0], neck: [16, 0, 0], head: [24, -8, 6],
  uaL: [22, -58, 22], laL: [0, -28, 0], uaR: [22, 52, -26], laR: [0, 28, 0], fl: 0, fr: 0,
  ulL: [30, 0, -6], llL: [-30, 0, 0], ulR: [-16, 0, 8], llR: [-20, 0, 0],
});
const HURT2 = P({
  hips: [-10, -34, 0], spine: [-24, -20, 8], chest: [-14, -14, 0], neck: [-14, -14, 0], head: [-18, -20, -10],
  uaL: [30, -30, 50], laL: [0, -60, 0], uaR: [-10, 0, -40], laR: [0, 40, 0], fl: 0, fr: 0,
  ulL: [10, 0, -8], llL: [-34, 0, 0], ulR: [26, 0, 8], llR: [-52, 0, 0],
});
const LAUNCH1 = P({
  hips: [62, 0, 0], spine: [14, 0, 0], chest: [10, 0, 0], neck: [-14, 0, 0], head: [-18, 0, 0],
  uaL: [40, -78, 6], laL: [0, -20, 0], uaR: [40, 78, -6], laR: [0, 20, 0], fl: 0, fr: 0,
  ulL: [54, 0, -6], llL: [-24, 0, 0], ulR: [78, 0, 8], llR: [-46, 0, 0], gnd: false, hy: 0.7,
});
const LAUNCH2 = V(LAUNCH1, { hips: [96, 20, 0], ulL: [30, 0, -12], llL: [-60, 0, 0], ulR: [58, 0, 12], uaL: [20, -50, -20], uaR: [20, 40, 26] });
const DOWN = P({
  hips: [92, 0, 0], spine: [2, 0, 0], chest: [0, 8, 0], neck: [6, 0, 0], head: [2, 26, 0],
  uaL: [0, 0, 24], laL: [0, -30, 0], uaR: [0, 0, 30], laR: [0, 46, 0], fl: 0.2, fr: 0.2,
  ulL: [10, 0, -12], llL: [-14, 0, 0], ulR: [34, 0, 14], llR: [-66, 0, 0], gnd: false, hy: 0.13,
});
const GETUP = P({
  hips: [-34, 0, 0], spine: [-30, 0, 0], chest: [-10, 0, 0], neck: [20, 0, 0], head: [24, 0, 0],
  uaL: [30, -30, 60], laL: [0, -10, 0], uaR: [30, 30, -60], laR: [0, 10, 0],
  ulL: [106, 0, -10], llL: [-118, 0, 0], ulR: [40, 0, 10], llR: [-120, 0, 0], ftR: [-30, 0, 0],
});

/* ---------- ngồi học ngoan ---------- */
const SIT = P({
  hips: [0, 0, 0], spine: [-4, 0, 0], chest: [2, 0, 0], neck: [-6, 0, 0], head: [-14, 0, 0],
  uaL: [16, -6, 70], laL: [0, -80, 0], uaR: [14, 6, -68], laR: [0, 76, 0], fl: 0.35, fr: 0.75,
  ulL: [88, 0, -3], llL: [-86, 0, 0], ulR: [88, 0, 3], llR: [-86, 0, 0], gnd: false, hy: 0.5,
});
const SIT_BOOK = V(SIT, {
  spine: [0, 0, 0], chest: [4, 0, 0], neck: [0, 0, 0], head: [-4, 0, 0],
  uaL: [30, -16, 66], laL: [4, -84, 0], uaR: [30, 16, -66], laR: [4, 84, 0], fl: 0.55, fr: 0.55,
});

/* ---------- chiêu Hình học ---------- */
const POINT = P({
  hips: [-4, 34, 0], spine: [-4, 14, 0], chest: [2, 14, 0], neck: [2, -26, 0], head: [4, -34, 0],
  uaR: [4, 82, -2], laR: [0, 4, 0], fr: 1, ptR: 1, uaL: [-24, 0, 50], laL: [0, -96, -10], fl: 0.8,
  ulR: [34, 0, 6], llR: [-24, 0, 0], ulL: [-20, 0, -10], llL: [-8, 0, 0],
});
const CAST = P({
  hips: [4, 0, 0], spine: [6, 0, 0], chest: [10, 0, 0], neck: [6, 0, 0], head: [12, 0, 0],
  uaR: [0, 12, 80], laR: [0, 6, 0], fr: 1, ptR: 1, uaL: [-20, 0, 44], laL: [0, -98, -12], fl: 0.9,
  ulL: [8, 0, -16], llL: [-8, 0, 0], ulR: [-6, 0, 16], llR: [-6, 0, 0],
});
const SHOULDER = P({
  hips: [2, 24, 3], spine: [2, -8, -4], chest: [6, -8, 0], neck: [0, 10, 0], head: [2, 34, 4],
  uaR: [36, 44, -52], laR: [66, 118, 0], fr: 1, uaL: [-16, 0, 48], laL: [0, -96, -14], fl: 0.8,
  ulL: [10, 0, -10], llL: [-10, 0, 0], ulR: [-6, 0, 8], llR: [-4, 0, 0],
});
const PANIC_A = P({
  hips: [-4, 8, 0], spine: [6, 0, 0], chest: [6, 0, 0], neck: [6, 0, 0], head: [10, 0, 0],
  uaL: [0, -24, -52], laL: [70, -46, 0], uaR: [0, 24, 38], laR: [70, 70, 0], fl: 0, fr: 0,
  ulL: [88, 0, -4], llL: [-88, 0, 0], ulR: [-24, 0, 4], llR: [-48, 0, 0],
});
const PANIC_B = mirror(PANIC_A);

/* ---------- chiêu Văn học ---------- */
const READ = P({
  spine: [-2, 0, 0], neck: [-6, 0, 0], head: [-13, 0, 0],
  uaL: [24, -14, 68], laL: [6, -80, 0], fl: 0.45, uaR: [-24, 0, -62], laR: [0, 56, 0], fr: 0.4,
  ulL: [1, 0, -1], ulR: [-1, 0, 1],
});
const NOD_A = P({
  hips: [-8, 0, 2], spine: [-16, 0, 3], chest: [-12, 0, 0], neck: [-18, 0, 4], head: [-24, 0, 9],
  uaL: [18, 0, 80], laL: [0, -8, 0], uaR: [18, 0, -80], laR: [0, 8, 0], fl: 0.15, fr: 0.15,
  ulL: [20, 0, -4], llL: [-32, 0, 0], ulR: [12, 0, 6], llR: [-26, 0, 0],
});
const NOD_B = V(NOD_A, { hips: [-3, 0, -2], spine: [-9, 0, -2], neck: [-8, 0, -3], head: [-12, 0, -8], ulL: [14, 0, -4], llL: [-22, 0, 0], ulR: [8, 0, 6], llR: [-18, 0, 0] });
const FLOAT = V(NOD_A, { hips: [22, 0, 0], ulL: [8, 0, -6], llL: [-20, 0, 0], ulR: [-6, 0, 8], llR: [-34, 0, 0], ftL: [-30, 0, 0], ftR: [-34, 0, 0], uaL: [30, -20, 58], uaR: [30, 20, -58], gnd: false, hy: 1.15 });

/* ---------- thầy ---------- */
const T_WR1 = P({
  spine: [-3, 0, 0], neck: [4, -8, 0], head: [4, -10, 0],
  uaR: [26, 78, -12], laR: [70, 34, 0], haR: [0, 0, 8], fr: 0.8, ptR: 0.4,
  uaL: [22, -10, 70], laL: [4, -80, 0], fl: 0.5, ulL: [3, 0, -4], ulR: [-3, 0, 5],
});
const T_WR2 = V(T_WR1, { uaR: [18, 84, -6], laR: [70, 24, 0], haR: [0, 0, -12] });
const T_WR3 = V(T_WR1, { uaR: [32, 70, -18], laR: [70, 44, 0], haR: [0, 0, 14] });
const T_FREEZE = V(T_WR1, { spine: [2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] });
const T_GLANCE = V(T_WR1, { spine: [0, 12, 0], chest: [0, 26, 0], neck: [-2, 40, 0], head: [-4, 46, 0], uaR: [6, 60, -30] });
const T_FACE = P({
  spine: [2, 0, 0], chest: [2, 0, 0], neck: [-4, 0, 0], head: [-10, 0, 0],
  uaR: [38, 40, -54], laR: [74, 122, 0], fr: 0.85, ptR: 0.8,
  uaL: [22, -26, 60], laL: [10, -96, 0], fl: 0.8, ulL: [3, 0, -7], ulR: [-2, 0, 7],
});
const T_WIND = P({
  hips: [4, -34, 0], spine: [6, -14, 0], chest: [6, -14, 0], neck: [0, 28, 0], head: [-6, 32, 0],
  uaR: [0, -18, 34], laR: [84, 104, 0], fr: 0.8, ptR: 0.5, uaL: [6, -80, 10], laL: [0, -10, 0], fl: 0.2,
  ulL: [34, 0, -6], llL: [-20, 0, 0], ulR: [-16, 0, 10], llR: [-14, 0, 0],
});
const T_THROW = P({
  hips: [-14, 40, 0], spine: [-14, 18, 0], chest: [-8, 18, 0], neck: [8, -28, 0], head: [6, -36, 0],
  uaR: [2, 98, 0], laR: [0, 2, 0], fr: 0.2, ptR: 1, uaL: [-46, 0, 46], laL: [0, -20, 0], fl: 0.6,
  ulR: [52, 0, 4], llR: [-44, 0, 0], ulL: [-28, 0, -8], llL: [-12, 0, 0], ftL: [-24, 0, 0],
});

/* ---------- hội học sinh & phạt ---------- */
const STAMP_W = P({
  hips: [8, 0, 0], spine: [12, 0, 0], chest: [10, 0, 0], neck: [0, 0, 0], head: [-6, 0, 0],
  uaR: [0, 50, 76], laR: [70, 40, 0], fr: 1, uaL: [0, -50, -76], laL: [70, -40, 0], fl: 1,
  ulL: [10, 0, -12], llL: [-10, 0, 0], ulR: [-6, 0, 12], llR: [-8, 0, 0],
});
const STAMP_H = P({
  hips: [-24, 0, 0], spine: [-26, 0, 0], chest: [-14, 0, 0], neck: [20, 0, 0], head: [22, 0, 0],
  uaR: [0, 80, -30], laR: [30, 6, 0], fr: 1, uaL: [0, -80, 30], laL: [30, -6, 0], fl: 1,
  ulL: [58, 0, -14], llL: [-70, 0, 0], ulR: [30, 0, 14], llR: [-64, 0, 0],
});
const BUCKETS = P({
  spine: [-4, 0, 0], neck: [-10, 0, 0], head: [-16, 0, 4], shL: [0, 0, 5], shR: [0, 0, -5],
  uaL: [3, 0, 70], laL: [0, -3, 0], uaR: [3, 0, -70], laR: [0, 3, 0], fl: 1, fr: 1, ulL: [1, 0, -2], ulR: [0, 0, 2],
});
const PUNCH_W = P({
  hips: [-4, -28, 0], spine: [-4, -18, 0], chest: [0, -18, 0], neck: [2, 26, 0], head: [2, 32, 0],
  uaR: [-14, -16, -30], laR: [70, 108, 0], fr: 1, uaL: [22, -72, 22], laL: [0, -40, 0], fl: 1,
  ulL: [38, 0, -6], llL: [-38, 0, 0], ulR: [-28, 0, 8], llR: [-10, 0, 0],
});
const PUNCH_H = P({
  hips: [-10, 36, 0], spine: [-10, 20, 0], chest: [-6, 20, 0], neck: [4, -28, 0], head: [4, -36, 0],
  uaR: [2, 100, -2], laR: [0, 2, 0], fr: 1, uaL: [-20, 0, 40], laL: [40, -110, 0], fl: 1,
  ulR: [54, 0, 6], llR: [-50, 0, 0], ulL: [-34, 0, -8], llL: [-8, 0, 0], ftL: [-6, 0, 0],
});

/* ================================================================== */
/* TƯ THẾ MỚI cho BATTLE OF STUDENT                                    */
/* ================================================================== */

/* ---------- thế thủ riêng từng môn ---------- */
const G_FIST = P({
  hips: [-8, -30, 0], spine: [-12, -4, 0], chest: [-6, -4, 0], neck: [8, 16, 0], head: [8, 20, 0],
  uaL: [58, -34, 56], laL: [34, -108, 0], fl: 1, uaR: [30, 26, -64], laR: [40, 124, 0], fr: 1,
  ulL: [38, 8, -10], llL: [-46, 0, 0], ulR: [-16, -18, 14], llR: [-34, 0, 0], ftR: [-14, 0, 0],
});
const G_FIST2 = V(G_FIST, { spine: [-15, -4, 0], uaL: [54, -34, 58], ulL: [46, 8, -10], llL: [-60, 0, 0], ulR: [-12, -18, 14], llR: [-46, 0, 0] });
const G_BRUSH = P({
  hips: [0, -20, 0], spine: [2, -6, 2], chest: [4, -6, 0], neck: [0, 12, 0], head: [-2, 18, 4],
  uaR: [36, 44, -52], laR: [66, 118, 0], fr: 1, uaL: [-30, 0, 62], laL: [30, -70, 0], fl: 0.3,
  ulL: [14, 0, -6], llL: [-12, 0, 0], ulR: [-8, -10, 8], llR: [-6, 0, 0],
});
const G_HAMMER = P({
  hips: [0, -14, 0], spine: [2, -4, 0], chest: [6, -4, 0], neck: [0, 8, 0], head: [4, 12, 0],
  uaR: [16, 20, -50], laR: [0, 48, 0], haR: [84, 0, 0], fr: 1, uaL: [-16, 0, 48], laL: [0, -96, -14], fl: 0.8,
  ulL: [8, 0, -8], llL: [-6, 0, 0], ulR: [-6, 0, 10], llR: [-4, 0, 0],
});
const G_POCKET = P({
  hips: [4, -16, 0], spine: [-10, -4, 0], chest: [-12, -2, 0], neck: [10, 8, 0], head: [8, 14, 6],
  uaL: [26, -6, 62], laL: [-10, -66, -10], uaR: [26, 6, -62], laR: [-10, 66, 10], fl: 0.6, fr: 0.6,
  ulL: [18, 0, -8], llL: [-22, 0, 0], ulR: [-10, -8, 10], llR: [-14, 0, 0],
});
const G_LAZY = P({
  hips: [2, -10, 0], spine: [2, -4, 0], chest: [4, -4, 0], neck: [-2, 6, 0], head: [-4, 10, 3],
  uaL: [-8, 0, 64], laL: [-10, -34, 0], fl: 0.5, uaR: [34, 34, -56], laR: [50, 104, 0], fr: 0.8, ptR: 0.5,
  ulL: [6, 0, -5], llL: [-4, 0, 0], ulR: [-6, 0, 7], llR: [-4, 0, 0],
});
const GLIDE = V(G_LAZY, { hips: [-12, 0, 0], neck: [6, 0, 0], head: [6, 0, 0], uaR: [-8, 0, -64], laR: [-10, 34, 0], fr: 0.5, ptR: 0, ftL: [10, 0, 0], ftR: [10, 0, 0] });

/* ---------- quyền cước ---------- */
const JAB = P({
  hips: [-10, -40, 0], spine: [-10, -14, 0], chest: [-6, -14, 0], neck: [6, 30, 0], head: [6, 38, 0],
  uaL: [4, -20, 2], laL: [0, -4, 0], fl: 1, uaR: [30, 40, -66], laR: [40, 124, 0], fr: 1,
  ulL: [52, 10, -6], llL: [-48, 0, 0], ulR: [-30, -20, 10], llR: [-12, 0, 0], ftR: [-20, 0, 0],
});
const CROSS = P({
  hips: [-12, 38, 0], spine: [-14, 20, 0], chest: [-8, 18, 0], neck: [6, -32, 0], head: [8, -40, 0],
  uaR: [2, 16, -2], laR: [0, 4, 0], fr: 1, uaL: [40, -50, 62], laL: [40, -122, 0], fl: 1,
  ulL: [48, 10, -8], llL: [-56, 0, 0], ulR: [-32, 10, 10], llR: [-16, 0, 0], ftR: [-34, 0, 0],
});
const KICK_W = P({
  hips: [-6, 30, 0], spine: [-8, 10, 0], chest: [-4, 10, 0], neck: [4, -20, 0], head: [6, -26, 0],
  uaL: [40, -50, 50], laL: [40, -100, 0], uaR: [-20, 0, -50], laR: [0, 40, 0], fl: 1, fr: 1,
  ulR: [50, 0, 30], llR: [-110, 0, 0], ulL: [-4, 0, -4], llL: [-20, 0, 0],
});
const KICK_H = P({
  hips: [0, 84, 26], spine: [0, 0, 14], chest: [0, -8, 10], neck: [0, -40, -14], head: [0, -50, -18],
  uaL: [10, -40, 40], laL: [30, -80, 0], uaR: [0, -10, -20], laR: [0, 10, 0], fl: 1, fr: 1,
  ulR: [4, 0, 84], llR: [-4, 0, 0], ftR: [-30, 0, 0], ulL: [0, 0, -26], llL: [-6, 0, 0], ftL: [-16, 0, 0],
});
const KICK2_W = mirror(KICK_W);
const KICK2_H = V(mirror(KICK_H), { ulL: [4, 0, -72] });
const CROUCH = P({
  hips: [-34, 10, 0], spine: [-24, 6, 0], chest: [-10, 4, 0], neck: [18, -8, 0], head: [22, -10, 0],
  uaL: [10, -30, 60], laL: [0, -60, 0], uaR: [-30, 0, -50], laR: [0, 40, 0], fl: 1, fr: 1,
  ulL: [92, 0, -10], llL: [-104, 0, 0], ulR: [30, 0, 12], llR: [-96, 0, 0], ftR: [-30, 0, 0],
});
const KICKUP = P({
  hips: [26, 16, 0], spine: [-8, 0, 0], chest: [-6, 0, 0], neck: [-6, -6, 0], head: [-16, -10, 0],
  ulR: [134, 0, 4], llR: [-2, 0, 0], ftR: [-20, 0, 0], ulL: [-26, 0, -4], llL: [-4, 0, 0], ftL: [-34, 0, 0],
  uaL: [-34, 0, 44], laL: [0, -20, 0], uaR: [-34, 0, -44], laR: [0, 20, 0], fl: 1, fr: 1,
});
const UPPER = P({
  hips: [8, 44, 0], spine: [12, 18, 0], chest: [12, 16, 0], neck: [6, -26, 0], head: [16, -32, 0],
  uaR: [0, 30, 66], laR: [50, 40, 0], fr: 1, uaL: [-20, 0, 56], laL: [0, -80, 0], fl: 1,
  ulR: [20, 0, 6], llR: [-20, 0, 0], ulL: [-14, 0, -6], llL: [-6, 0, 0], ftL: [-30, 0, 0], ftR: [-30, 0, 0], y: 0.08,
});
const LAZYKICK = P({
  hips: [16, 8, 0], spine: [4, 0, 0], chest: [4, 0, 0], neck: [-10, -4, 0], head: [-14, -4, 4],
  uaL: [-8, 0, 64], laL: [-10, -34, 0], uaR: [-8, 0, -64], laR: [-10, 34, 0], fl: 0.5, fr: 0.5,
  ulR: [84, 0, 0], llR: [-4, 0, 0], ftR: [20, 0, 0], ulL: [-16, 0, -2], llL: [-6, 0, 0],
});

/* ---------- đâm, búa, đập bóng ---------- */
const THR_W = P({
  hips: [-10, -50, 0], spine: [-10, -22, 0], chest: [-4, -18, 0], neck: [6, 42, 0], head: [6, 48, 0],
  uaR: [-6, -30, -20], laR: [40, 110, 0], haR: [0, -70, 0], fr: 1, uaL: [4, -24, 6], laL: [0, -4, 0], fl: 0,
  ulL: [56, 0, -8], llL: [-70, 0, 0], ulR: [-16, 0, 14], llR: [-50, 0, 0],
});
const THR_H = P({
  hips: [-20, 48, 0], spine: [-14, 20, 0], chest: [-6, 18, 0], neck: [8, -38, 0], head: [12, -46, 0],
  uaR: [2, 6, 4], laR: [0, 2, 0], haR: [0, -84, 0], fr: 1, uaL: [-30, 0, 30], laL: [0, -20, 0], fl: 0.6,
  ulL: [78, 20, -8], llL: [-84, 0, 0], ulR: [-44, 0, 10], llR: [-4, 0, 0], ftR: [-30, 0, 0],
});
const HAM_W1 = P({
  hips: [-6, -46, 0], spine: [-4, -24, 0], chest: [2, -20, 0], neck: [2, 40, 0], head: [2, 46, 0],
  uaR: [6, -14, -14], laR: [10, 30, 0], haR: [0, -40, 0], fr: 1, uaL: [14, -84, 26], laL: [0, -36, 0], fl: 1,
  ulL: [44, 0, -10], llL: [-44, 0, 0], ulR: [-30, 0, 14], llR: [-24, 0, 0],
});
const HAM_H1 = P({
  hips: [-14, 52, 0], spine: [-12, 26, 0], chest: [-6, 22, 0], neck: [6, -38, 0], head: [8, -46, 0],
  uaR: [2, 34, -8], laR: [0, 6, 0], haR: [0, -46, 0], fr: 1, uaL: [10, -10, 26], laL: [0, -60, 0], fl: 1,
  ulR: [40, 0, 8], llR: [-44, 0, 0], ulL: [-34, 0, -12], llL: [-10, 0, 0], ftL: [-14, 0, 0],
});
const HAM_UP = P({
  hips: [12, 40, 0], spine: [14, 20, 0], chest: [14, 18, 0], neck: [2, -30, 0], head: [12, -36, 0],
  uaR: [0, 44, 56], laR: [10, 20, 0], haR: [0, -60, 0], fr: 1, uaL: [0, -60, -20], laL: [0, -50, 0], fl: 1,
  ulR: [26, 0, 8], llR: [-20, 0, 0], ulL: [-20, 0, -10], llL: [-8, 0, 0], ftL: [-24, 0, 0], y: 0.04,
});
const SPIKE_W = P({
  hips: [22, -24, 0], spine: [22, -14, 0], chest: [18, -12, 0], neck: [0, 18, 0], head: [6, 22, 0],
  uaR: [0, -34, 64], laR: [60, 96, 0], fr: 0, uaL: [0, -50, -62], laL: [0, -8, 0], fl: 0.1,
  ulL: [-16, 0, -8], llL: [-74, 0, 0], ulR: [-4, 0, 10], llR: [-96, 0, 0], ftL: [-30, 0, 0], ftR: [-30, 0, 0], gnd: false, hy: 0.95,
});
const SPIKE_H = P({
  hips: [-28, 22, 0], spine: [-30, 12, 0], chest: [-20, 10, 0], neck: [22, -14, 0], head: [26, -18, 0],
  uaR: [-14, 78, -30], laR: [0, 6, 0], fr: 0, uaL: [10, -10, 60], laL: [0, -80, 0], fl: 1,
  ulL: [52, 0, -10], llL: [-64, 0, 0], ulR: [22, 0, 10], llR: [-86, 0, 0], ftL: [-30, 0, 0], ftR: [-30, 0, 0], gnd: false, hy: 0.95,
});

/* ---------- trên không ---------- */
const AIR = { gnd: false, hy: 0.95 } as const;
const LEGS_AIR: Pose = { ulL: [46, 0, -8], llL: [-94, 0, 0], ftL: [-24, 0, 0], ulR: [8, 0, 8], llR: [-72, 0, 0], ftR: [-30, 0, 0] };
const AA1 = V(V(A1H, LEGS_AIR), AIR);
const AA1W = V(V(A1W, LEGS_AIR), AIR);
const AA2 = V(V(A2H, LEGS_AIR), AIR);
const AAW = V(V(A4W, LEGS_AIR), AIR);
const AAH = V(V(A4H, LEGS_AIR), AIR);
const AK1 = V(V(KICK_H, AIR), { ulL: [50, 0, -20], llL: [-104, 0, 0] });
const AK2 = V(V(KICK2_H, AIR), { ulR: [50, 0, 20], llR: [-104, 0, 0] });
const SPEAR = P({
  hips: [-64, 0, 0], spine: [-6, 0, 0], chest: [4, 0, 0], neck: [26, 0, 0], head: [30, 0, 0],
  uaL: [-30, 0, 70], laL: [0, -6, 0], uaR: [-30, 0, -70], laR: [0, 6, 0], fl: 1, fr: 1,
  ulL: [30, 0, -3], llL: [-60, 0, 0], ulR: [-6, 0, 3], llR: [-10, 0, 0], ftL: [-40, 0, 0], ftR: [-40, 0, 0], ...AIR,
});

/* ---------- thủ, né, dính tường ---------- */
const BLOCK = P({
  hips: [-12, 0, 0], spine: [-16, 0, 0], chest: [-8, 0, 0], neck: [6, 0, 0], head: [2, 0, 0],
  uaL: [50, -58, 40], laL: [60, -112, 0], uaR: [56, 52, -44], laR: [60, 118, 0], fl: 1, fr: 1,
  ulL: [46, 0, -16], llL: [-62, 0, 0], ulR: [18, 0, 18], llR: [-56, 0, 0],
});
const BLOCK_HIT = V(BLOCK, { hips: [-2, 4, 0], spine: [-2, 8, 0], head: [-10, 0, 0], ulL: [38, 0, -16], llL: [-44, 0, 0], ulR: [-6, 0, 18], llR: [-30, 0, 0] });
const DODGE = P({
  hips: [-26, -30, 14], spine: [-14, -10, 6], chest: [-6, -8, 0], neck: [12, 20, 0], head: [16, 26, 0],
  uaL: [-30, 0, 40], laL: [0, -30, 0], uaR: [-40, 0, -46], laR: [0, 30, 0], fl: 0.6, fr: 1,
  ulL: [70, 0, -24], llL: [-90, 0, 0], ulR: [-10, 0, 34], llR: [-40, 0, 0], ftR: [-20, 0, 0],
});
const WALL = P({
  hips: [6, 0, 0], spine: [8, 0, 0], chest: [8, 0, 0], neck: [10, 0, 0], head: [14, 0, 8],
  uaL: [0, 14, -14], laL: [40, -30, 0], uaR: [0, -14, 6], laR: [40, 30, 0], fl: 0, fr: 0,
  ulL: [24, 0, -30], llL: [-34, 0, 0], ulR: [-2, 0, 26], llR: [-12, 0, 0], gnd: false, hy: 0.96,
});

/* ---------- trạng thái bựa ---------- */
const JJ_A = P({
  spine: [2, 0, 0], chest: [4, 0, 0], head: [6, 0, 0], uaL: [0, 0, -64], laL: [0, -8, 0], uaR: [0, 0, 64], laR: [0, 8, 0], fl: 0.1, fr: 0.1,
  ulL: [0, 0, -28], llL: [-2, 0, 0], ulR: [0, 0, 28], llR: [-2, 0, 0], ftL: [-20, 0, 0], ftR: [-20, 0, 0], y: 0.16,
});
const JJ_B = P({ uaL: [4, 0, 72], uaR: [4, 0, -72], ulL: [16, 0, 0], llL: [-32, 0, 0], ulR: [16, 0, 0], llR: [-32, 0, 0], fl: 0.1, fr: 0.1 });
const HOP_A = P({
  neck: [2, 0, 0], head: [4, 0, 0], uaL: [2, -86, 0], laL: [0, 0, 0], uaR: [2, 86, 0], laR: [0, 0, 0], haL: [0, 0, 34], haR: [0, 0, -34], fl: 0.05, fr: 0.05,
  ulL: [14, 0, 0], llL: [-26, 0, 0], ulR: [14, 0, 0], llR: [-26, 0, 0],
});
const HOP_B = V(HOP_A, { y: 0.34, ulL: [2, 0, 0], llL: [-6, 0, 0], ulR: [2, 0, 0], llR: [-6, 0, 0], ftL: [-34, 0, 0], ftR: [-34, 0, 0] });
const LAUGH_A = P({
  hips: [-16, 0, 0], spine: [-26, 0, 0], chest: [-18, 0, 0], neck: [-4, 0, 0], head: [6, 0, 0],
  uaL: [30, -20, 58], laL: [0, -104, 0], uaR: [30, 20, -58], laR: [0, 104, 0], ulL: [44, 0, -10], llL: [-56, 0, 0], ulR: [30, 0, 12], llR: [-50, 0, 0],
});
const LAUGH_B = V(LAUGH_A, { hips: [-2, 0, 0], spine: [6, 0, 0], chest: [10, 0, 0], neck: [14, 0, 0], head: [26, 0, 0], ulL: [22, 0, -10], llL: [-34, 0, 0], ulR: [14, 0, 12], llR: [-28, 0, 0] });
const DIZ = (a: number): Pose => P({
  hips: [Math.cos(a) * 8, 0, Math.sin(a) * 9], spine: [Math.cos(a) * 9 - 4, 0, Math.sin(a) * 9], neck: [Math.cos(a) * 10, 0, Math.sin(a) * 10], head: [Math.cos(a) * 14, 0, Math.sin(a) * 14],
  uaL: [14, -20, 62], laL: [0, -30, 0], uaR: [14, 20, -62], laR: [0, 30, 0], fl: 0.1, fr: 0.1, ulL: [16, 0, -10], llL: [-22, 0, 0], ulR: [-4, 0, 12], llR: [-18, 0, 0],
});

/* ---------- diễn xuất ---------- */
const PHONE = P({
  hips: [0, 14, 0], spine: [2, -4, 0], chest: [6, -4, 0], neck: [0, 0, -4], head: [0, 4, -10],
  uaR: [46, 50, -58], laR: [62, 138, 0], fr: 0.7, uaL: [-16, 0, 48], laL: [0, -96, -14], fl: 0.8, ulL: [6, 0, -8], ulR: [-4, 0, 8],
});
const BOW = P({
  hips: [-62, 0, 0], spine: [-16, 0, 0], chest: [-6, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0],
  uaL: [10, 0, 78], laL: [0, -4, 0], uaR: [10, 0, -78], laR: [0, 4, 0], fl: 0.1, fr: 0.1, ulL: [60, 0, -1], ulR: [60, 0, 1],
});
const WHISTLE = P({
  hips: [2, -12, 0], spine: [6, -4, 0], chest: [12, -4, 0], neck: [2, 8, 0], head: [6, 8, 0],
  uaR: [52, 56, -52], laR: [62, 134, 0], fr: 0.7, uaL: [-16, 0, 48], laL: [0, -96, -14], fl: 0.9, ulL: [10, 0, -12], llL: [-6, 0, 0], ulR: [-6, 0, 12],
});
const CHEER = P({
  hips: [4, 10, 0], spine: [6, -4, 0], chest: [10, -4, 0], neck: [4, 0, 0], head: [12, 0, 4],
  uaR: [0, 14, 74], laR: [10, 14, 0], fr: 1, uaL: [-16, 0, 48], laL: [0, -96, -14], fl: 1, ulL: [14, 0, -16], llL: [-10, 0, 0], ulR: [-6, 0, 16],
});
const FOLD = P({
  hips: [2, -10, 0], spine: [4, 0, 0], chest: [8, 0, 0], neck: [0, 4, 0], head: [6, 8, 0],
  uaL: [26, -34, 62], laL: [8, -108, 0], uaR: [30, 38, -60], laR: [4, 104, 0], fl: 0.8, fr: 0.8, ulL: [8, 0, -10], ulR: [-6, 0, 12],
});
const POUR = P({
  hips: [0, 0, 0], spine: [-4, 0, 0], chest: [4, 0, 0], neck: [-6, 0, 0], head: [-10, 0, 6],
  uaL: [44, -52, 40], laL: [40, -60, 0], uaR: [70, 60, -30], laR: [40, 60, 0], fl: 0.7, fr: 0.7, ulL: [8, 0, -10], ulR: [-6, 0, 10],
});
const COUGH = V(LAUGH_A, { uaR: [48, 52, -50], laR: [58, 130, 0], head: [-6, 0, 0] });

export const POSES = {
  STAND, GUARD, RUN_A, RUN_B, A1W, A1H, A2W, A2H, A3W, A3H, A4W, A4H, HURT1, HURT2, LAUNCH1, LAUNCH2, DOWN, GETUP,
  SIT, SIT_BOOK, POINT, CAST, SHOULDER, PANIC_A, READ, NOD_A, FLOAT, T_WR1, T_GLANCE, T_FACE, T_WIND, T_THROW, STAMP_W, STAMP_H, BUCKETS, PUNCH_W, PUNCH_H,
  G_FIST, G_BRUSH, G_HAMMER, G_POCKET, G_LAZY, GLIDE, JAB, CROSS, KICK_W, KICK_H, KICK2_H, CROUCH, KICKUP, UPPER, LAZYKICK, THR_W, THR_H, HAM_W1, HAM_H1, HAM_UP, SPIKE_W, SPIKE_H,
  AA1, AA2, AAW, AAH, AK1, AK2, SPEAR, BLOCK, BLOCK_HIT, DODGE, WALL, JJ_A, JJ_B, HOP_A, LAUGH_A, LAUGH_B, PHONE, BOW, WHISTLE, CHEER, FOLD, POUR, COUGH,
};


/* ---------- Storm-style kit: jumps, dashes, grabs, rebounds ---------- */
const JUMP_UP = P({
  hips: [-8, 0, 0], spine: [-8, 0, 0], chest: [-4, 0, 0], head: [6, 0, 0], uaL: [20, -30, 34], laL: [0, -44, 0], uaR: [20, 30, -34], laR: [0, 44, 0], fl: 0.9, fr: 0.9,
  ulL: [66, 0, -6], llL: [-108, 0, 0], ftL: [-20, 0, 0], ulR: [18, 0, 6], llR: [-84, 0, 0], ftR: [-34, 0, 0], gnd: false, hy: 0.98,
});
const JUMP_FALL = V(JUMP_UP, { spine: [6, 0, 0], head: [-8, 0, 0], uaL: [44, -16, -6], uaR: [44, 16, 6], laL: [0, -20, 0], laR: [0, 20, 0], ulL: [34, 0, -10], llL: [-44, 0, 0], ulR: [12, 0, 10], llR: [-30, 0, 0] });
const LAND = P({ hips: [-22, 0, 0], spine: [-18, 0, 0], head: [14, 0, 0], uaL: [10, -20, 58], uaR: [10, 20, -58], ulL: [72, 0, -10], llL: [-94, 0, 0], ulR: [34, 0, 12], llR: [-78, 0, 0], ftR: [-24, 0, 0] });
const NDASH = P({
  hips: [-52, 6, 0], spine: [-16, 0, 0], chest: [-6, 0, 0], neck: [30, 0, 0], head: [34, 0, 0], uaL: [-62, 0, 66], laL: [0, -8, 0], uaR: [-58, 0, -66], laR: [0, 8, 0], fl: 1, fr: 1,
  ulL: [62, 0, -4], llL: [-70, 0, 0], ulR: [-30, 0, 4], llR: [-20, 0, 0], ftR: [-40, 0, 0], gnd: false, hy: 0.86,
});
const CDASH = P({
  hips: [-58, -14, 0], spine: [-10, -8, 0], chest: [0, -6, 0], neck: [26, 10, 0], head: [30, 12, 0], uaR: [0, 92, -6], laR: [0, 4, 0], fr: 1, uaL: [-40, 0, 62], laL: [0, -70, 0], fl: 1,
  ulL: [34, 0, -6], llL: [-64, 0, 0], ulR: [-22, 0, 8], llR: [-14, 0, 0], ftL: [-40, 0, 0], ftR: [-40, 0, 0], gnd: false, hy: 0.92,
});
const CHARGE = P({
  hips: [-6, 0, 0], spine: [4, 0, 0], chest: [10, 0, 0], neck: [-6, 0, 0], head: [-10, 0, 0], uaL: [8, -12, 56], laL: [0, -104, 0], uaR: [8, 12, -56], laR: [0, 104, 0], fl: 1, fr: 1,
  ulL: [22, 0, -22], llL: [-38, 0, 0], ulR: [22, 0, 22], llR: [-38, 0, 0],
});
const HANDSIGN = P({
  spine: [-6, 0, 0], head: [-6, 0, 0], uaL: [6, -64, 44], laL: [30, -104, 0], uaR: [6, 64, -44], laR: [30, 104, 0], fl: 0.9, fr: 0.9, ptL: 1, ptR: 1,
  ulL: [14, 0, -16], llL: [-22, 0, 0], ulR: [-4, 0, 16], llR: [-14, 0, 0],
});
const GRAB_R = P({
  hips: [-14, 0, 0], spine: [-18, 0, 0], head: [16, 0, 0], uaL: [8, -84, 6], laL: [0, -14, 0], uaR: [8, 84, -6], laR: [0, 14, 0], fl: 0, fr: 0,
  ulL: [50, 0, -8], llL: [-56, 0, 0], ulR: [-26, 0, 10], llR: [-10, 0, 0],
});
const LIFT = P({
  hips: [10, 0, 0], spine: [16, 0, 0], chest: [16, 0, 0], head: [12, 0, 0], uaL: [62, -62, -24], laL: [0, -58, 0], uaR: [62, 62, 24], laR: [0, 58, 0], fl: 0.8, fr: 0.8,
  ulL: [12, 0, -16], llL: [-14, 0, 0], ulR: [-6, 0, 16], llR: [-8, 0, 0],
});
const DRIVE = P({
  hips: [-34, 0, 0], spine: [-36, 0, 0], head: [20, 0, 0], uaL: [-12, -62, 40], laL: [0, -18, 0], uaR: [-12, 62, -40], laR: [0, 18, 0], fl: 0.8, fr: 0.8,
  ulL: [78, 0, -12], llL: [-96, 0, 0], ulR: [22, 0, 12], llR: [-80, 0, 0], ftR: [-30, 0, 0],
});
const SWEEP_W = V(CROUCH, { hips: [-30, -30, 0], ulR: [40, -30, 20], llR: [-40, 0, 0] });
const SWEEP_H = P({
  hips: [-24, 52, 0], spine: [-22, 12, 0], neck: [10, -26, 0], head: [16, -34, 0], uaL: [22, -24, 56], laL: [0, -60, 0], uaR: [-32, 0, -34], laR: [0, 24, 0], fl: 1, fr: 1,
  ulL: [108, 0, -10], llL: [-132, 0, 0], ulR: [46, 0, 52], llR: [-6, 0, 0], ftR: [-10, 0, 0],
});
const STOMP_W = P({
  hips: [10, 0, 0], spine: [10, 0, 0], head: [-10, 0, 0], uaL: [34, -20, 24], laL: [0, -40, 0], uaR: [34, 20, -24], laR: [0, 40, 0], fl: 1, fr: 1,
  ulR: [112, 0, 6], llR: [-118, 0, 0], ulL: [-6, 0, -6], llL: [-12, 0, 0], y: 0.1,
});
const STOMP_H = P({
  hips: [-14, 0, 0], spine: [-24, 0, 0], head: [18, 0, 0], uaL: [-24, 0, 40], uaR: [-24, 0, -40], fl: 1, fr: 1,
  ulR: [36, 0, 8], llR: [-20, 0, 0], ulL: [52, 0, -10], llL: [-96, 0, 0], ftL: [-30, 0, 0],
});
const KNEE = P({
  hips: [12, 14, 0], spine: [12, 0, 0], head: [-12, -8, 0], ulR: [106, 0, 4], llR: [-132, 0, 0], ftR: [-20, 0, 0], ulL: [-12, 0, -4], llL: [-6, 0, 0], ftL: [-32, 0, 0],
  uaL: [34, -44, 40], laL: [0, -92, 0], uaR: [-24, 0, -52], laR: [0, 52, 0], fl: 1, fr: 1, y: 0.14,
});
const AWAKE = P({
  hips: [8, 0, 0], spine: [14, 0, 0], chest: [18, 0, 0], neck: [12, 0, 0], head: [18, 0, 0], uaL: [-14, -8, 34], laL: [0, -18, 0], uaR: [-14, 8, -34], laR: [0, 18, 0], fl: 1, fr: 1,
  ulL: [6, 0, -20], llL: [-12, 0, 0], ulR: [6, 0, 20], llR: [-12, 0, 0],
});
const SLIDE = P({
  hips: [62, 0, 0], spine: [8, 0, 0], neck: [-20, 0, 0], head: [-32, 0, 0], ulR: [104, 0, 4], llR: [-6, 0, 0], ftR: [-10, 0, 0], ulL: [62, 0, -12], llL: [-124, 0, 0],
  uaL: [-30, -10, 24], laL: [0, -30, 0], uaR: [-40, 10, -30], laR: [0, 30, 0], fl: 0.6, fr: 0.6, gnd: false, hy: 0.24,
});
const FLIP = (a: number): Pose => V(LAUNCH1, { hips: [a, 0, 0], ulL: [92, 0, -6], llL: [-118, 0, 0], ulR: [88, 0, 6], llR: [-112, 0, 0], uaL: [20, -50, 30], uaR: [20, 50, -30], laL: [0, -90, 0], laR: [0, 90, 0], hy: 0.8 });

export const CLIPS = {
  stand: { keys: [[0, STAND], [1.4, V(STAND, { spine: [-1.5, 0, 0], head: [-4, 0, 1] })], [2.8, STAND]], loop: true },
  guard: { keys: [[0, GUARD], [0.5, GUARD2, 'inOut'], [1, GUARD, 'inOut']], loop: true },
  run: { keys: [[0, RUN_A], [0.11, RUN_B], [0.22, mirror({ ...RUN_A, fr: 1, fl: 0.1 })], [0.33, mirror(RUN_B)], [0.44, RUN_A]], loop: true, fps: 18 },
  atk1: { keys: [[0, A1W], [0.09, A1H, 'inExpo'], [0.3, V(A1H, { spine: [-17, 26, -4] }), 'outCubic']], fps: 24 },
  atk2: { keys: [[0, A2W], [0.09, A2H, 'inExpo'], [0.3, V(A2H, { spine: [-8, -30, 4] }), 'outCubic']], fps: 24 },
  atk3: { keys: [[0, A3W], [0.1, A3H, 'inExpo'], [0.34, V(A3H, { spine: [19, 16, 0], y: 0.02 }), 'outCubic']], fps: 24 },
  atk4: { keys: [[0, A3W], [0.12, A4W, 'outCubic'], [0.28, A4W], [0.36, A4H, 'inExpo'], [0.72, V(A4H, { spine: [-38, 0, 0] })]], fps: 24 },
  hurt1: { keys: [[0, HURT1], [0.3, V(HURT1, { spine: [10, 8, 0], head: [10, -4, 4] }), 'outCubic']], fps: 18 },
  hurt2: { keys: [[0, HURT2], [0.3, V(HURT2, { spine: [-14, -12, 4], head: [-8, -8, -4] }), 'outCubic']], fps: 18 },
  launch: { keys: [[0, LAUNCH1], [0.22, LAUNCH2], [0.44, LAUNCH1]], loop: true, fps: 18 },
  down: { keys: [[0, DOWN]] },
  getup: { keys: [[0, DOWN], [0.22, GETUP, 'inOut'], [0.5, GUARD, 'inOut']] },
  sit: { keys: [[0, SIT], [0.5, V(SIT, { head: [-16, 0, 0], uaR: [17, 10, -68] })], [1, SIT]], loop: true },
  sitBook: { keys: [[0, SIT_BOOK]] },
  point: { keys: [[0, GUARD], [0.1, POINT, 'outExpo']], fps: 24 },
  cast: { keys: [[0, A3W], [0.16, CAST, 'outExpo']], fps: 24 },
  shoulder: { keys: [[0, SHOULDER], [0.7, V(SHOULDER, { chest: [8, -8, 0] }), 'inOut'], [1.4, SHOULDER, 'inOut']], loop: true },
  panic: { keys: [[0, PANIC_A], [0.09, PANIC_B], [0.18, PANIC_A]], loop: true, fps: 24 },
  read: { keys: [[0, READ], [1, V(READ, { head: [-15, 0, 0] })], [2, READ]], loop: true },
  nod: { keys: [[0, NOD_B], [0.9, NOD_A, 'inCubic'], [1.3, NOD_B, 'outBack']], loop: true },
  float: { keys: [[0, FLOAT], [0.8, V(FLOAT, { hips: [26, 0, 3], head: [-30, 0, 6] }), 'inOut'], [1.6, FLOAT, 'inOut']], loop: true },
  write: { keys: [[0, T_WR1], [0.17, T_WR2], [0.33, T_WR3], [0.5, T_WR1], [0.67, T_WR3], [0.83, T_WR2], [1, T_WR1]], loop: true },
  freeze: { keys: [[0, T_FREEZE]] },
  glance: { keys: [[0, T_FREEZE], [0.12, T_GLANCE, 'outExpo']] },
  face: { keys: [[0, T_FACE], [0.5, V(T_FACE, { head: [-14, 0, 0] })]] },
  wind: { keys: [[0, T_FACE], [0.15, T_WIND, 'outCubic']], fps: 24 },
  throw: { keys: [[0, T_WIND], [0.07, T_THROW, 'inExpo'], [0.5, T_THROW]], fps: 24 },
  stampW: { keys: [[0, GUARD], [0.2, STAMP_W, 'outCubic']], fps: 18 },
  stampH: { keys: [[0, STAMP_W], [0.09, STAMP_H, 'inExpo'], [0.5, STAMP_H]], fps: 24 },
  buckets: { keys: [[0, BUCKETS], [0.8, V(BUCKETS, { uaL: [3, 0, 74], uaR: [3, 0, -74], head: [-19, 0, 5] }), 'inOut'], [1.6, BUCKETS, 'inOut']], loop: true },
  punch: { keys: [[0, PUNCH_W], [0.42, V(PUNCH_W, { spine: [-6, -24, 0] })], [0.5, PUNCH_H, 'inExpo'], [0.8, PUNCH_H]], fps: 24 },
  /* ---- mới ---- */
  gFist: { keys: [[0, G_FIST], [0.34, G_FIST2, 'inOut'], [0.68, G_FIST, 'inOut']], loop: true },
  gBrush: { keys: [[0, G_BRUSH], [1, V(G_BRUSH, { chest: [6, -6, 0], head: [-4, 16, 5] }), 'inOut'], [2, G_BRUSH, 'inOut']], loop: true },
  gHammer: { keys: [[0, G_HAMMER], [1, V(G_HAMMER, { chest: [8, -4, 0], head: [2, 12, 0] }), 'inOut'], [2, G_HAMMER, 'inOut']], loop: true },
  gPocket: { keys: [[0, G_POCKET], [0.6, V(G_POCKET, { spine: [-13, -4, 0], ulL: [22, 0, -8], llL: [-30, 0, 0], head: [10, 14, 8] }), 'inOut'], [1.2, G_POCKET, 'inOut']], loop: true },
  gLazy: { keys: [[0, G_LAZY], [1.2, V(G_LAZY, { chest: [6, -4, 0], uaR: [30, 34, -58] }), 'inOut'], [2.4, G_LAZY, 'inOut']], loop: true },
  glide: { keys: [[0, GLIDE], [0.4, V(GLIDE, { hips: [-14, 0, 1] }), 'inOut'], [0.8, GLIDE, 'inOut']], loop: true },
  jab: { keys: [[0, G_FIST], [0.06, JAB, 'inExpo'], [0.24, V(JAB, { spine: [-12, -10, 0] }), 'outCubic']], fps: 30 },
  cross: { keys: [[0, JAB], [0.07, CROSS, 'inExpo'], [0.26, V(CROSS, { spine: [-16, 16, 0] }), 'outCubic']], fps: 30 },
  kick1: { keys: [[0, KICK_W], [0.1, KICK_H, 'inExpo'], [0.3, V(KICK_H, { ulR: [4, 0, 76] }), 'outCubic']], fps: 24 },
  kick2: { keys: [[0, KICK2_W], [0.12, KICK2_H, 'inExpo'], [0.34, V(KICK2_H, { ulL: [4, 0, -64] }), 'outCubic']], fps: 24 },
  kickUp: { keys: [[0, CROUCH], [0.1, KICKUP, 'inExpo'], [0.36, V(KICKUP, { ulR: [126, 0, 4] }), 'outCubic']], fps: 24 },
  upper: { keys: [[0, CROUCH], [0.1, UPPER, 'inExpo'], [0.36, V(UPPER, { y: 0.02 }), 'outCubic']], fps: 24 },
  axe: { keys: [[0, CROUCH], [0.14, KICKUP, 'outCubic'], [0.28, V(KICKUP, { ulR: [140, 0, 4] })], [0.36, V(CROUCH, { ulR: [70, 0, 4], llR: [-4, 0, 0], ulL: [20, 0, -8], llL: [-60, 0, 0] }), 'inExpo'], [0.7, V(CROUCH, { ulR: [70, 0, 4], llR: [-10, 0, 0], ulL: [20, 0, -8], llL: [-60, 0, 0] })]], fps: 24 },
  lazyKick: { keys: [[0, G_LAZY], [0.1, LAZYKICK, 'inExpo'], [0.3, V(LAZYKICK, { ulR: [76, 0, 0] }), 'outCubic']], fps: 24 },
  thrust: { keys: [[0, THR_W], [0.3, V(THR_W, { hips: [-14, -56, 0], uaR: [-10, -40, -20] })], [0.36, THR_H, 'inExpo'], [0.72, V(THR_H, { spine: [-18, 20, 0] })]], fps: 30 },
  thrustQ: { keys: [[0, THR_W], [0.08, THR_H, 'inExpo'], [0.3, V(THR_H, { spine: [-18, 20, 0] })]], fps: 30 },
  ham1: { keys: [[0, HAM_W1], [0.12, HAM_H1, 'inExpo'], [0.36, V(HAM_H1, { spine: [-16, 32, 0] }), 'outCubic']], fps: 24 },
  ham2: { keys: [[0, V(HAM_H1, { hips: [-14, 58, 0] })], [0.12, V(A2H, { haR: [0, -40, 0] }), 'inExpo'], [0.36, V(A2H, { spine: [-8, -32, 4], haR: [0, -40, 0] }), 'outCubic']], fps: 24 },
  hamUp: { keys: [[0, V(HAM_W1, { hips: [-24, -30, 0], ulL: [80, 0, -10], llL: [-96, 0, 0] })], [0.12, HAM_UP, 'inExpo'], [0.4, V(HAM_UP, { spine: [18, 24, 0] }), 'outCubic']], fps: 24 },
  hamSlam: { keys: [[0, GUARD], [0.2, STAMP_W, 'outCubic'], [0.34, STAMP_W], [0.42, STAMP_H, 'inExpo'], [0.8, STAMP_H]], fps: 24 },
  hamSlamQ: { keys: [[0, STAMP_W], [0.12, STAMP_H, 'inExpo'], [0.5, STAMP_H]], fps: 24 },
  spike: { keys: [[0, SPIKE_W], [0.16, SPIKE_W], [0.23, SPIKE_H, 'inExpo'], [0.5, SPIKE_H]], fps: 30 },
  spikeW: { keys: [[0, SPIKE_W], [0.5, V(SPIKE_W, { hips: [26, -26, 0] })]] },
  air1: { keys: [[0, AA1W], [0.08, AA1, 'inExpo'], [0.26, AA1]], fps: 30 },
  air2: { keys: [[0, AA1], [0.08, AA2, 'inExpo'], [0.26, AA2]], fps: 30 },
  air3: { keys: [[0, AAW], [0.14, AAW], [0.21, AAH, 'inExpo'], [0.5, AAH]], fps: 30 },
  airK1: { keys: [[0, V(KICK_W, AIR)], [0.08, AK1, 'inExpo'], [0.26, AK1]], fps: 30 },
  airK2: { keys: [[0, V(KICK2_W, AIR)], [0.08, AK2, 'inExpo'], [0.26, AK2]], fps: 30 },
  spear: { keys: [[0, SPEAR]] },
  block: { keys: [[0, BLOCK]] },
  blockHit: { keys: [[0, BLOCK_HIT], [0.22, BLOCK, 'outCubic']], fps: 24 },
  dodge: { keys: [[0, DODGE], [0.26, V(DODGE, { hips: [-20, -24, 8] })]], fps: 24 },
  wall: { keys: [[0, WALL], [0.5, V(WALL, { head: [-10, 0, 8], uaL: [0, 10, 20], uaR: [0, -10, -26] }), 'inCubic']] },
  jacks: { keys: [[0, JJ_B], [0.16, JJ_A, 'outCubic'], [0.24, JJ_A], [0.4, JJ_B, 'inCubic'], [0.46, JJ_B]], loop: true, fps: 24 },
  hop: { keys: [[0, HOP_A], [0.12, HOP_B, 'outCubic'], [0.26, HOP_B], [0.36, HOP_A, 'inCubic'], [0.44, HOP_A]], loop: true, fps: 24 },
  laugh: { keys: [[0, LAUGH_A], [0.13, LAUGH_B, 'outCubic'], [0.26, LAUGH_A, 'inOut'], [0.36, LAUGH_B], [0.52, LAUGH_A, 'inOut']], loop: true, fps: 18 },
  dizzy: { keys: [[0, DIZ(0)], [0.25, DIZ(1.57)], [0.5, DIZ(3.14)], [0.75, DIZ(4.71)], [1, DIZ(6.28)]], loop: true },
  phone: { keys: [[0, PHONE], [0.8, V(PHONE, { head: [-4, 6, -10] }), 'inOut'], [1.6, PHONE, 'inOut']], loop: true },
  bow: { keys: [[0, STAND], [0.22, BOW, 'inOut'], [1.4, BOW]] },
  whistle: { keys: [[0, WHISTLE], [0.06, V(WHISTLE, { chest: [18, -4, 0], head: [14, 8, 0] }), 'outExpo'], [0.4, WHISTLE]], fps: 24 },
  cheer: { keys: [[0, CROUCH], [0.16, V(CHEER, { y: 0.16 }), 'outCubic'], [0.34, CHEER, 'inCubic'], [1.2, V(CHEER, { chest: [12, -4, 0] }), 'inOut'], [2, CHEER, 'inOut']] },
  fold: { keys: [[0, FOLD], [1.1, V(FOLD, { chest: [10, 0, 0], head: [4, 8, 0] }), 'inOut'], [2.2, FOLD, 'inOut']], loop: true },
  pour: { keys: [[0, POUR], [0.4, V(POUR, { uaR: [76, 60, -24], head: [-14, 0, 8] }), 'inOut'], [0.8, POUR, 'inOut']], loop: true },
  cough: { keys: [[0, COUGH], [0.1, V(COUGH, { spine: [-36, 0, 0], head: [-20, 0, 0] }), 'outExpo'], [0.3, COUGH, 'inOut'], [0.8, COUGH]], loop: true },
  /* ---- Storm kit ---- */
  jump: { keys: [[0, LAND], [0.08, JUMP_UP, 'outCubic']], fps: 24 },
  fall: { keys: [[0, JUMP_UP], [0.18, JUMP_FALL, 'inOut']], fps: 18 },
  land: { keys: [[0, LAND], [0.12, V(LAND, { hips: [-14, 0, 0] }), 'outCubic']], fps: 24 },
  ndash: { keys: [[0, NDASH], [0.09, V(NDASH, { ulL: [50, 0, -4], ulR: [-18, 0, 4] })], [0.18, NDASH]], loop: true, fps: 24 },
  cdash: { keys: [[0, V(CDASH, { uaR: [-20, -40, -30], laR: [0, 90, 0] })], [0.11, CDASH, 'inExpo']], fps: 30 },
  charge: { keys: [[0, CHARGE], [0.07, V(CHARGE, { spine: [1, 2, 0], chest: [8, -2, 0] })], [0.14, CHARGE]], loop: true, fps: 24 },
  handsign: { keys: [[0, GUARD], [0.08, HANDSIGN, 'outExpo']], fps: 24 },
  grabReach: { keys: [[0, GUARD], [0.16, GRAB_R, 'inExpo'], [0.5, V(GRAB_R, { spine: [-8, 0, 0] }), 'outCubic']], fps: 24 },
  lift: { keys: [[0, GRAB_R], [0.2, LIFT, 'outBack']], fps: 24 },
  drive: { keys: [[0, LIFT], [0.1, DRIVE, 'inExpo'], [0.4, DRIVE]], fps: 24 },
  thrown: { keys: [[0, LAUNCH1], [0.2, LAUNCH2], [0.4, LAUNCH1]], loop: true, fps: 18 },
  rebound: { keys: [[0, FLIP(60)], [0.08, FLIP(-60)], [0.16, FLIP(-180)], [0.24, FLIP(-300)], [0.32, V(JUMP_FALL, { hips: [-360, 0, 0] })]], fps: 30 },
  sweep: { keys: [[0, SWEEP_W], [0.1, SWEEP_H, 'inExpo'], [0.36, V(SWEEP_H, { hips: [-22, 70, 0] }), 'outCubic']], fps: 24 },
  stomp: { keys: [[0, CROUCH], [0.1, STOMP_W, 'outCubic'], [0.18, STOMP_H, 'inExpo'], [0.55, STOMP_H]], fps: 24 },
  knee: { keys: [[0, CROUCH], [0.08, KNEE, 'inExpo'], [0.28, V(KNEE, { ulR: [96, 0, 4] }), 'outCubic']], fps: 30 },
  awaken: { keys: [[0, CHARGE], [0.3, CHARGE], [0.38, AWAKE, 'outExpo'], [1.2, AWAKE]], fps: 24 },
  slide: { keys: [[0, V(RUN_A, { hips: [-10, 0, 0] })], [0.1, SLIDE, 'outExpo'], [0.45, SLIDE]], fps: 24 },
} satisfies Record<string, Clip>;

export type ClipName = keyof typeof CLIPS | MoveName;
