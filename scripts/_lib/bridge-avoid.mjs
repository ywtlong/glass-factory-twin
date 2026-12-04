// 过桥桥面足迹 × 设备构件包围盒 · 干涉判定(纯函数,零 THREE / 零 DOM)
// ----------------------------------------------------------------------------
// 用途:test-bridge-avoidance(静态构件表)与 probe-bridge-avoidance(真机实测)共用同一套
//   判定数学 —— 数据来源不同、判据同一(换据不削弱)。
//
// 口径(为什么这样定):
//   · 桥面 = ① 各直段沿行进方向扫掠的矩形(半宽 = 桥宽/2 + 0.13,含 C 型槽钢侧梁 0.055 与
//     外侧黄护栏 0.10),**在切点收尾**(与建模一致:直段退让 d = R_c·tan(θ/2) 给锥辊扇环);
//     ② 折点 = **锥辊扇环足迹**(内半径 R_in .. 外半径 R_out,张角 = 两段切点夹角),
//     半径与张角取自 src/sim/turn-cone-roller.js 的同一套几何(锥度 → r = k·R)。
//     ⚠ 2026-11-28 U-19-B2 换据:改前折点用「半径 = 桥宽/2 + 0.08 = 0.88m 的圆盘」近似旧的
//     万向球接驳盘,注释还引用已删除的 CONVEYOR_SPEC.cornerRadiusExtra。**口径错、方向不全**
//     —— 但"对扇环零覆盖"这个说法**不成立**(10 折点网格采样:扇环 100% 落在旧足迹内,在外
//     0.0000 ㎡):折点距转弯中心只有 R_c/cos45° = 1.273m、0.88m 圆盘外伸到 2.153m,把整个
//     扇环盖住了。旧口径的真实问题是 ① 判据与模型不同源 ② 折点外侧缺口**虚报**
//     (圆盘盖住了根本没有铺面的区域,bridge-temp-lam 因此多报 2.49 − 1.28 = 1.21 ㎡)
//     ③ 一旦改小 R_c 或加大转弯宽度,圆盘立刻变成真盲区(用"转弯加宽必红"守敏感性)。
//   · 折点足迹取**结构最外缘**（F-10，2026-11-29）：不是只圈辊环 R_in..R_out，而是
//     R_in−footExtra .. R_out+footExtra，footExtra = max(侧梁半宽, 护栏偏移+半截面) ——
//     弧形侧梁与外弧护栏是桥体结构的一部分，漏掉它们等于把足迹判据缩小一圈
//     （实测桥④ 少报 0.426 ㎡：19.995 → 20.421）。辊环与护栏之间的空环属保守包络，
//     已在 CONE_TURN_SPEC.footExtra 注释里声明口径。
//   · 只与**构件级**包围盒比(机身/机械手/上罩/操作台…),不比"设备组"的并集包围盒 ——
//     组的并集会把"设备东侧 A 架 + 西侧电控柜"连成一大块,产生假干涉(2026-11-26 实测踩过);
//   · 垂直方向只认桥面占据的 y 带 [0.75, 1.35](辊顶 0.92 / 侧梁底 0.768 / 护栏顶 1.22):
//     高于 1.4 的门架顶梁、低于 0.75 的基础不参与(桥从门架腿间穿过属正常);
//   · 重叠面积用 Sutherland–Hodgman 把桥面多边形裁到包围盒内求精确面积;侵入深度 = 裁剪后
//     多边形沿行进方向的长度(端面接驳时端点正好落在设备面上 → 面积 0、深度 0)。
//
// 所有导出均为纯函数,node 直测(返回对象不含类实例)。

import { coneTurnGeometry, turnCenter } from '../../src/sim/turn-cone-roller.js';

/** 桥面占据的竖直带(含侧梁与护栏) */
export const DECK_BAND = Object.freeze({ y1: 0.75, y2: 1.35 });
/** 侧梁 + 护栏相对桥宽的外扩量(半宽增量) */
export const DECK_HALF_EXTRA = 0.13;
/** 折点锥辊扇环几何(与建模同源:src/sim/turn-cone-roller.js,零 THREE 零 DOM) */
const TURN = coneTurnGeometry();

const polyOfBox = (b) => [
  [b.x1, b.z1], [b.x2, b.z1], [b.x2, b.z2], [b.x1, b.z2],
];

/** 沿段方向的矩形多边形(4 点,逆时针无关) */
function segPoly(a, b, halfW) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const L = Math.hypot(dx, dz);
  if (L < 1e-9) return null;
  const ux = dx / L, uz = dz / L;
  const nx = -uz, nz = ux;
  return [
    [a.x + nx * halfW, a.z + nz * halfW],
    [b.x + nx * halfW, b.z + nz * halfW],
    [b.x - nx * halfW, b.z - nz * halfW],
    [a.x - nx * halfW, a.z - nz * halfW],
  ];
}

/** 扇环形(内半径 rIn .. 外半径 rOut,张角 a0..a0+sweep)近似为多边形(外弧 n 段 + 内弧 n 段)
 *  90° 扇区是凸的,Sutherland–Hodgman 裁剪成立。 */
function annulusSectorPoly(c, a0, sweep, rIn, rOut, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (sweep * i) / n;
    out.push([c.x + Math.cos(t) * rOut, c.z + Math.sin(t) * rOut]);
  }
  for (let i = n; i >= 0; i--) {
    const t = a0 + (sweep * i) / n;
    out.push([c.x + Math.cos(t) * rIn, c.z + Math.sin(t) * rIn]);
  }
  return out;
}

/** Sutherland–Hodgman:多边形裁到轴对齐矩形 */
function clipToBox(poly, b) {
  let out = poly;
  const planes = [
    (p) => p[0] >= b.x1, (p) => p[0] <= b.x2,
    (p) => p[1] >= b.z1, (p) => p[1] <= b.z2,
  ];
  const inter = (p, q, k) => {
    // 与第 k 条边求交(轴对齐,只需插值一个分量)
    if (k === 0) { const t = (b.x1 - p[0]) / (q[0] - p[0]); return [b.x1, p[1] + (q[1] - p[1]) * t]; }
    if (k === 1) { const t = (b.x2 - p[0]) / (q[0] - p[0]); return [b.x2, p[1] + (q[1] - p[1]) * t]; }
    if (k === 2) { const t = (b.z1 - p[1]) / (q[1] - p[1]); return [p[0] + (q[0] - p[0]) * t, b.z1]; }
    const t = (b.z2 - p[1]) / (q[1] - p[1]); return [p[0] + (q[0] - p[0]) * t, b.z2];
  };
  for (let k = 0; k < 4; k++) {
    const inside = planes[k];
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const p = input[i];
      const q = input[(i + 1) % input.length];
      const pin = inside(p), qin = inside(q);
      if (pin && qin) out.push(q);
      else if (pin && !qin) out.push(inter(p, q, k));
      else if (!pin && qin) { out.push(inter(p, q, k)); out.push(q); }
    }
    if (!out.length) return [];
  }
  return out;
}

function polyArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

/** 多边形沿 (ux,uz) 方向的投影长度 */
function polyExtent(poly, ux, uz) {
  let mn = Infinity, mx = -Infinity;
  for (const p of poly) { const d = p[0] * ux + p[1] * uz; mn = Math.min(mn, d); mx = Math.max(mx, d); }
  return mx > mn ? mx - mn : 0;
}

/** 单座桥的桥面足迹(切点收尾的段矩形 + 折点锥辊扇环),带行进方向 */
export function deckShapes(def, o = {}) {
  const halfW = (def.width ?? 1.6) / 2 + DECK_HALF_EXTRA;
  const T = o.turn ?? TURN;                             // 允许反向自证注入"加宽转弯段"
  const shapes = [];
  const pts = def.points || [];
  // 折点转弯几何(切点距离 / 转弯中心 / 起止角),与建模同源
  const turns = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], P = pts[i], B = pts[i + 1];
    const la = Math.hypot(P.x - A.x, P.z - A.z);
    const lb = Math.hypot(B.x - P.x, B.z - P.z);
    turns.push(turnCenter(
      { x: P.x, z: P.z },
      { x: (P.x - A.x) / la, z: (P.z - A.z) / la },
      { x: (B.x - P.x) / lb, z: (B.z - P.z) / lb },
      T.R_c
    ));
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x, dz = pts[i + 1].z - pts[i].z;
    const L = Math.hypot(dx, dz);
    if (L < 1e-9) continue;
    const ux = dx / L, uz = dz / L;
    const d0 = i > 0 && turns[i - 1] ? turns[i - 1].tangentDist : 0;
    const d1 = i < turns.length && turns[i] ? turns[i].tangentDist : 0;
    // 实体口径（o.buffer）：建模把直段实体在切点基础上**再退 0.16m**（CONVEYOR_SPEC.fanBuffer 之值，
    //   让末辊与首锥辊留出 ≥0.12m 净距；玻璃路径仍走切点）→ 钢件是通行铺面的**子集**，
    //   故 buffer 口径的面积必须 ≤ 通行口径（判据见 test-bridge-avoidance §2b）。
    const bf = o.buffer ?? 0;
    const d0b = d0 > 0 ? d0 + bf : 0;
    const d1b = d1 > 0 ? d1 + bf : 0;
    const a = { x: pts[i].x + ux * d0b, z: pts[i].z + uz * d0b };
    const b = { x: pts[i + 1].x - ux * d1b, z: pts[i + 1].z - uz * d1b };
    const poly = segPoly(a, b, halfW);
    if (!poly) continue;
    shapes.push({ kind: 'seg', i, poly, ux, uz, halfW, trimA: d0, trimB: d1, endA: a, endB: b, buffer: bf });
  }
  for (let i = 0; i < turns.length; i++) {
    const tt = turns[i];
    if (!tt) continue;                                  // 共线折点无扇环(本厂四桥均无)
    const poly = annulusSectorPoly(tt.Q, tt.a0, tt.sweep, T.footR_in, T.footR_out);
    const mid = tt.a0 + tt.sweep / 2;                   // 侵入深度取径向中线方向
    shapes.push({
      kind: 'corner', i: i + 1, poly,
      ux: Math.cos(mid), uz: Math.sin(mid),
      rIn: T.footR_in, rOut: T.footR_out, rollerRIn: T.R_in, rollerROut: T.R_out,
      Q: tt.Q, a0: tt.a0, a1: tt.a1, sweep: tt.sweep,
    });
  }
  return shapes;
}

/** 桥面 × 单个构件包围盒 → {area, depth} | null(竖直不重叠或不相交) */
export function hit(shape, box) {
  if (!(box.y1 < DECK_BAND.y2 && box.y2 > DECK_BAND.y1)) return null;
  const clipped = clipToBox(shape.poly, box);
  if (clipped.length < 3) return null;
  const area = polyArea(clipped);
  if (area < 1e-4) return null;
  return { area, depth: polyExtent(clipped, shape.ux, shape.uz) };
}

/**
 * 全桥判定:逐段/逐折点 × 逐构件,返回命中清单(按面积降序)
 * @returns {{ id, area, worst, hits: Array<{g,p,area,depth,shape}> }}
 */
export function verdict(def, boxes, o = {}) {
  const shapes = deckShapes(def, o);
  const hits = [];
  for (const shape of shapes) {
    for (const box of boxes) {
      const h = hit(shape, box);
      if (h) hits.push({ g: box.g, p: box.p, area: +h.area.toFixed(3), depth: +h.depth.toFixed(3), shape: shape.kind === 'corner' ? `corner@${shape.i}` : `seg${shape.i}` });
    }
  }
  hits.sort((a, b) => b.area - a.area);
  const area = +hits.reduce((s, h) => s + h.area, 0).toFixed(3);
  return { id: def.id, area, worst: hits[0] || null, hits };
}

// ---------- 构件选择(两个数据源共用同一管道,避免"夹具去冗、实测不去冗"的口径差) ----------
/** 运动构件:其包围盒随关节/动画摆动(翻板、炉门、机械手、玻璃…),比对容差放宽;
 *  2026-11-28 红队 P2-1 复算补录:打胶龙门 / 定尺挡料 / 翻转架 / 往复龙门 也在动,
 *  旧白名单漏掉它们 → 探针按 0.15m 判、运动即假红(相位相关假失败的直接根因之一)。 */
export const ANIMATED_PART = /(玻璃|机械手|悬臂|吸盘|翻板|翻片|压板|压辊|炉门|装载车|辊道送料|A型架|龙门|挡料|翻转架|往复|行走|升降|台车|小车)/;

/**
 * 归一到"可判定"的构件集合:只保留与桥面 y 带相交、且不被同组其它包围盒完全包含的构件。
 * 去冗原因:设备组内「机身」与「机身内衬/辊道」是包含关系,若同时参与判定会重复计面积。
 * @param {Array<{g,p,x1,x2,z1,z2,y1,y2}>} boxes
 */
export function selectBoxes(boxes) {
  const band = boxes.filter((b) => b.y1 < DECK_BAND.y2 && b.y2 > DECK_BAND.y1);
  return band.filter((b) => !band.some((o) => {
    if (o === b || o.g !== b.g) return false;
    const contained = o.x1 <= b.x1 + 0.02 && o.x2 >= b.x2 - 0.02 && o.z1 <= b.z1 + 0.02 && o.z2 >= b.z2 - 0.02;
    const bigger = (o.x2 - o.x1) * (o.z2 - o.z1) > (b.x2 - b.x1) * (b.z2 - b.z1) + 0.05;
    return contained && bigger;
  }));
}
