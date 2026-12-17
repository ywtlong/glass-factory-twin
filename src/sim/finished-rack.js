// 成品区「落地式立式玻璃靠架」几何与荷载事实源(纯函数区:零 THREE / 零 DOM,可 node 直测)
//
// 2026-12-17 重构(用户点名「玻璃架和玻璃架上放置的玻璃都是错的。不符合玻璃深加工厂真实的玻璃
//   架子,成品区域也不太对,不是这样叠摞放置的」):
//   改前是「3 层牛腿横梁货架 + 每层木托盘 + 缠绕膜/护角/打包带成品垛」——那是托盘式仓储货架,
//   且 5 片玻璃沿厚度方向紧贴叠排(片距 12mm),不是玻璃深加工厂成品区的真实形态。
//   **真实形态**:玻璃深加工厂成品区是一排排**落地式 L 型钢结构靠架**(方管焊接:底框 + 后倾
//   靠背立柱 + 侧斜撑 + 靠背横档 + 通长托梁 + 前挡柱);每座架沿长分 3 个库位段,每段**单片立放**
//   5 片玻璃:片厚 8mm、片间净距 60mm(可见空隙,片间四角夹 EVA 垫块)、整体后倾 5.73° 靠在
//   靠背平面上、片底坐在托梁顶面(floorY)、前端由 2 根前挡柱限位。**无托盘、无缠绕膜、无打包带**
//   (架上单片不打包,打包只发生在出货装车/木箱)。几何/判据全在本模块派生,建模与守卫同源。
//
// 架体局部坐标(与 FINISHEDGOODS.rack 一致,单位 m;x = 沿架长,y = 离地高,z = 沿架深):
//   x = 0 为架心,段中心 x = segPitch · (t − (tiers−1)/2),t = 0..tiers−1;
//   z = 0 为架心,靠背(后倾方向)在 −z、取片正面在 +z;
//   架体外包络:x ∈ ±len/2(±2.5)、z ∈ ±depthZ(±0.475)、立柱顶 y = h(2.30)。
//
// 几何基准(全部由配置派生,不另立常数):
//   θ = rack.backTilt;yTopMax = pack.floorY + max(pack.gh)·cosθ(最高片顶背角高)
//   靠背接触平面 P:z(y) = frame.backFaceZ + (yTopMax − y)·tanθ,法线 n = (0, sinθ, cosθ)
//   —— 最靠架背的一片(i=0)背面整面贴合 P;其余片沿法向逐片前移 (t + gap);
//   每片最低角(后下角)落在 y = pack.floorY(= 托梁顶面 = baseY + rail/2 + trayH)。

import { SAFETY } from '../config/factory-layout.js';
import { SIM } from '../config/simulation-config.js';

// AGV-01 车体半宽(m;车体宽 1.4m,与 factory/agv 模型一致)—— 用于 c12_aisle 净距核算
const AGV_HALF_W = 0.7;

/** 靠背接触平面 P(与玻璃背面共面):返回 θ 的三角量与 zAt(y) */
export function backPlaneOf(FG) {
  const P = FG.pack;
  const R = FG.rack;
  const F = R.frame;
  const theta = R.backTilt;
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const tan = s / c;
  const yTopMax = P.floorY + Math.max(...P.gh) * c;
  const zAt = (y) => F.backFaceZ + (yTopMax - y) * tan;
  return { theta, s, c, tan, yTopMax, zAt };
}

/** 每座靠架的库位段中心(相对架心 x,数组长度 = rack.tiers) */
export function segCentersOf(FG) {
  const R = FG.rack;
  return Array.from({ length: R.tiers }, (_, t) => R.segPitch * (t - (R.tiers - 1) / 2));
}

/**
 * 单库位段玻璃片组足迹 —— 全部由 backTilt / backFaceZ / pack.* 派生。
 * @param {object} FG FINISHEDGOODS 配置
 * @param {number} pi 品种序号(pack.gh / tints / faceDensity 的下标)
 * @param {number} segX 段中心 x(相对架心)
 */
export function sheetFootprint(FG, pi, segX) {
  const P = FG.pack;
  const F = FG.rack.frame;
  const B = backPlaneOf(FG);
  const gh = P.gh[pi];
  const t = P.t;
  const gap = P.gap;
  const n = P.n;
  const step = t + gap;
  // 片心高:最低角(后下角)→ 恰落 floorY
  const yc = P.floorY + (gh / 2) * B.c + (t / 2) * B.s;
  const yLow = P.floorY;
  const yTop = P.floorY + gh * B.c;
  // 末片(i=0,最靠架背)中心 z:其背面上顶角 = (yTop, zAt(yTop) + backGap)
  const zTop0 = B.zAt(yTop) + P.backGap;
  const z0 = zTop0 + (gh / 2) * B.s + (t / 2) * B.c;
  const zLast = z0 + (n - 1) * step;
  return {
    pi,
    segX,
    gh,
    tilt: B.theta,
    s: B.s,
    c: B.c,
    n,
    t,
    gap,
    step,
    D: (n - 1) * step + t, // 片组总厚(片间净距计入)
    yLow,
    yc,
    yTop,
    z0,
    zLast,
    // 特征角点(供判据与探针:同一事实源)
    zTop0,
    zBackTop: z0 - (gh / 2) * B.s - (t / 2) * B.c,
    zFrontBottom: zLast + (gh / 2) * B.s + (t / 2) * B.c,
    zBackBottom: z0 + (gh / 2) * B.s - (t / 2) * B.c,
    zFrontTop: zLast - (gh / 2) * B.s + (t / 2) * B.c,
    trayTop: F.baseY + F.rail / 2 + F.trayH,
  };
}

/** 单库位段 n 片玻璃的行(直接喂 InstancedMesh:position + rotation.x) */
export function segSheetRows(FG, pi, segX) {
  const f = sheetFootprint(FG, pi, segX);
  const rows = [];
  for (let i = 0; i < f.n; i++) {
    rows.push({ i, x: segX, y: f.yc, z: f.z0 + i * f.step, rx: -f.tilt });
  }
  return rows;
}

/**
 * 单库位段片间 EVA 垫块行:每道片间四角各 1 块(沿片面内缩 padInset),
 * 垫块中心落在片间净距中线上(距片 i 前面 padT 与 gap 之差的一半)。
 */
export function segPadRows(FG, pi, segX) {
  const P = FG.pack;
  const f = sheetFootprint(FG, pi, segX);
  const sx = P.w / 2 - P.padInset;
  const sy = f.gh / 2 - P.padInset;
  const zl = f.t / 2 + f.gap / 2; // 沿片法线(片 i 局部 +z)到垫块中心
  const rows = [];
  for (let i = 0; i < f.n - 1; i++) {
    const zc = f.z0 + i * f.step;
    for (const dx of [-sx, sx]) {
      for (const dy of [-sy, sy]) {
        // 绕 X 转 −θ:局部 (y, z) → 世界 (y·c + z·s, −y·s + z·c)
        rows.push({
          x: segX + dx,
          y: f.yc + dy * f.c + zl * f.s,
          z: zc - dy * f.s + zl * f.c,
          rx: -f.tilt,
        });
      }
    }
  }
  return rows;
}

/**
 * 单座靠架的全部架体构件行(建模 InstancedMesh 与判据共用;坐标由 R.frame 派生):
 *   bottomLong  纵梁 ×2(沿 X,置于底框 z=±railZ,长 = 侧框内净长)
 *   bottomCross 端横梁 ×2(沿 Z,置于 x=±(len/2−rail/2),长 = depth)
 *   posts       靠背立柱 ×2(后倾 backTilt:下端坐端横梁顶 baseY+rail/2,上端 y=h)
 *   braces      侧斜撑 ×2(端框 YZ 平面:前端底梁 → 靠背立柱 braceTopY 高)
 *   backRails   靠背横档 ×N(沿斜面 −backTilt,前表面即接触平面 P)
 *   tray        通长托梁(玻璃底坐面 floorY = 底梁顶 + trayH)
 *   stops       前挡柱 ×(tiers×2)(每段 2 根,立于托梁前缘)
 */
export function rackFrameRows(FG) {
  const R = FG.rack;
  const F = R.frame;
  const P = FG.pack;
  const B = backPlaneOf(FG);
  const theta = B.theta;
  const sideX = F.len / 2 - F.rail / 2;
  const innerLen = F.len - 2 * F.rail; // 侧框内净长(纵梁/托梁/横档的跨度)
  const zPostOf = (y) => B.zAt(y) - ((F.backRail + F.rail) / 2) / B.c; // 立柱轴线(在横档之后)
  const bottomLong = [-1, 1].map((sz) => ({ x: 0, y: F.baseY, z: sz * F.railZ }));
  const bottomCross = [-1, 1].map((sx) => ({ x: sx * sideX, y: F.baseY, z: 0 }));
  // 靠背立柱:下端 y0 = 端横梁顶(baseY + rail/2),上端 y1 = h;沿倾斜轴线长 = (y1−y0)/cosθ
  const postFootY = F.baseY + F.rail / 2;
  const postLen = (F.h - postFootY) / B.c;
  const posts = [-1, 1].map((sx) => ({
    x: sx * sideX,
    y: (postFootY + F.h) / 2,
    z: zPostOf((postFootY + F.h) / 2),
    rx: -theta,
  }));
  // 侧斜撑:前端底梁顶 (railZ, postFootY) → 靠背立柱 braceTopY 处轴线
  const braceTopY = F.braceTopY;
  const braceDz = zPostOf(braceTopY) - F.railZ;
  const braceDy = braceTopY - postFootY;
  const braceLen = Math.hypot(braceDy, braceDz);
  const braceRx = Math.atan2(braceDz, braceDy);
  const braces = [-1, 1].map((sx) => ({
    x: sx * sideX,
    y: (postFootY + braceTopY) / 2,
    z: (F.railZ + zPostOf(braceTopY)) / 2,
    len: braceLen,
    rx: braceRx,
    footY: postFootY,
    footZ: F.railZ,
    topY: braceTopY,
    topZ: zPostOf(braceTopY),
  }));
  // 靠背横档:沿斜面放置(前表面在 P 上),长度 = 侧框内净长
  const backRails = F.backRailY.map((y) => ({
    x: 0,
    y,
    z: B.zAt(y) - (F.backRail / 2) / B.c,
    len: innerLen,
    rx: -theta,
  }));
  // 通长托梁(截面 trayH × trayD,顶面 = floorY)
  const tray = {
    x: 0,
    y: F.baseY + F.rail / 2 + F.trayH / 2,
    z: F.trayZ,
    len: innerLen,
    h: F.trayH,
    d: F.trayD,
    topY: F.baseY + F.rail / 2 + F.trayH,
    zMin: F.trayZ - F.trayD / 2,
    zMax: F.trayZ + F.trayD / 2,
  };
  // 前挡柱:每段 2 根,立于托梁面
  const stops = [];
  for (const segX of segCentersOf(FG)) {
    for (const sx of [-1, 1]) {
      stops.push({
        x: segX + sx * F.stopDx,
        y: P.floorY + F.stopH / 2,
        z: F.stopZ,
        w: F.stopW,
        h: F.stopH,
        d: F.stopW,
      });
    }
  }
  return {
    theta,
    sideX,
    innerLen,
    postFootY,
    postLen,
    braceLen,
    backRails,
    bottomLong,
    bottomCross,
    posts,
    braces,
    tray,
    stops,
    trayTopY: tray.topY,
  };
}

/** 单库位段荷载(kg):片材按品种面密度折重(架上单片不打包 ⇒ 无托盘自重) */
export function segLoadKg(FG, pi) {
  const P = FG.pack;
  const gh = P.gh[pi];
  const sheetKg = P.w * gh * P.faceDensity[pi];
  const totalKg = P.n * sheetKg;
  const rated = FG.rack.ratedKgPerSeg;
  return { pi, gh, sheetKg, totalKg, rated, util: totalKg / rated };
}

/**
 * 两排靠架与 AGV 南主干道 / 南侧安全通道标线带的净距(纯函数;SAFETY / SIM 为既有事实源)。
 *   laneClear  北排北面到 AGV 车道边(中心线 z=33 ± 车半宽 0.7)的净距
 *   intrude    两排架面与安全通道标线带 z∈[35.5±0.65] 的最大重叠宽度
 */
export function rowClearance(FG) {
  const R = FG.rack;
  const cz = FG.pos.z;
  const lane = SAFETY.lanes.find((l) => l.name === '南侧安全通道');
  const agvZ = SIM.agv.route[0].z;
  const z1 = lane.z - lane.w / 2;
  const z2 = lane.z + lane.w / 2;
  const faces = R.rows.map((rz) => ({ n: cz + rz - R.depthZ, s: cz + rz + R.depthZ }));
  const north = faces.map((f) => f.n).filter((n) => n > agvZ);
  const laneClear = north.length ? Math.min(...north) - agvZ - AGV_HALF_W : -Infinity;
  const intrude = Math.max(...faces.map((f) => Math.max(0, Math.min(f.s, z2) - Math.max(f.n, z1))));
  return { agvZ, agvHalf: AGV_HALF_W, safe: { z1, z2 }, faces, laneClear, intrude };
}

/**
 * 落地立式靠架的可证伪判据集合(单一 verdict:守卫与反向自证喂同一套断言)。
 * 每条返回 { id, ok, msg } —— 全部为数值/关系判据,按机理分段求值(保证 firstFail 可归因)。
 */
export function rackLimitRows(FG) {
  const R = FG.rack;
  const F = R.frame;
  const P = FG.pack;
  const B = backPlaneOf(FG);
  const rows = [];
  const push = (id, ok, msg) => rows.push({ id, ok: !!ok, msg });
  const piList = P.gh.map((_, i) => i);
  const segs = segCentersOf(FG);
  const pids = piList.map((pi) => sheetFootprint(FG, pi, 0));
  const fr = rackFrameRows(FG);
  const trayTop = F.baseY + F.rail / 2 + F.trayH;
  const trayZ0 = F.trayZ - F.trayD / 2;
  const trayZ1 = F.trayZ + F.trayD / 2;
  const sideInner = F.len / 2 - F.rail; // 侧框内表面 |x|
  const railHalfY = (F.backRail / 2) * (B.c + B.s); // 倾斜方管竖向半高

  // ① c1_upright 立放语义:片厚 ≤ 20mm、片高 ≥ 1.2m、高厚比 ≥ 60
  for (const pi of piList) {
    const f = pids[pi];
    push('c1_upright', P.t <= 0.02 && f.gh >= 1.2 && f.gh / P.t >= 60,
      `立放(品种${pi}):片 ${P.w}×${f.gh}×${P.t}m,高厚比 ${(f.gh / P.t).toFixed(0)} ≥ 60、片厚 ≤ 20mm、片高 ≥ 1.2m`);
  }
  // ② c2_back_contact 靠背贴合:末片背面与靠背接触平面 P 的法向间隙 ≤ 2mm(设计 backGap=0)
  for (const pi of piList) {
    const f = pids[pi];
    const off = (f.zBackTop - B.zAt(f.yTop)) * B.c;
    push('c2_back_contact', off >= -0.001 && off <= 0.002,
      `靠背贴合(品种${pi}):末片背面顶角偏离靠背平面法向 ${(off * 1000).toFixed(1)}mm ∈ [-1,2]mm(设计 backGap ${(P.backGap * 1000).toFixed(0)}mm;片背面与靠背横档前表面同面)`);
  }
  // ③ c3_pack_depth 片组总厚与 Z 向包络:总厚 ≤ 0.40m、包络 ≤ 架深−0.10m
  for (const pi of piList) {
    const f = pids[pi];
    const env = f.zFrontBottom - f.zBackTop;
    push('c3_pack_depth', f.D <= 0.40 && f.D >= 0.05 && env <= F.depth - 0.10,
      `片组(品种${pi}):总厚(含片间净距) ${f.D.toFixed(3)}m ≤ 0.40m、Z 向包络 ${env.toFixed(3)}m ≤ 架深−0.10=${(F.depth - 0.10).toFixed(2)}m`);
  }
  // ④ c4_pad_fill 片间垫块:垫块厚与片间净距匹配、垫块落在片内
  {
    const fill = P.gap - P.padT;
    const inX = P.w / 2 - P.padInset - P.padSize / 2;
    const inY = Math.min(...P.gh) / 2 - P.padInset - P.padSize / 2;
    push('c4_pad_fill', fill >= 0 && fill <= 0.015 && P.padT > 0 && P.padSize >= 0.03 && P.padSize <= 0.08 && inX >= 0.02 && inY >= 0.02,
      `片间垫块:片间净距 ${(P.gap * 1000).toFixed(0)}mm − 垫块厚 ${(P.padT * 1000).toFixed(0)}mm = ${(fill * 1000).toFixed(0)}mm ∈ [0,15]mm;垫块 ${(P.padSize * 1000).toFixed(0)}mm 距片边余量 X ${(inX * 1000).toFixed(0)}mm / Y ${(inY * 1000).toFixed(0)}mm ≥ 20mm`);
  }
  // ⑤ c5_front_stop 前挡柱:内侧面距末片前下角 10~50mm、柱高/截面/位置成规格
  for (const pi of piList) {
    const f = pids[pi];
    const innerZ = F.stopZ - F.stopW / 2;
    const gap = innerZ - f.zFrontBottom;
    push('c5_front_stop', gap >= 0.01 && gap <= 0.05 && F.stopH >= 0.12 && F.stopH <= 0.40 &&
      F.stopW >= 0.03 && F.stopW <= 0.08 && F.stopDx >= 0.20 && F.stopDx <= P.w / 2 - 0.05,
      `前挡柱(品种${pi}):内侧面 z=${innerZ.toFixed(3)} 距末片前下角 z=${f.zFrontBottom.toFixed(3)} 净隙 ${(gap * 1000).toFixed(1)}mm ∈ [10,50]mm;柱高 ${F.stopH}m、截面 ${F.stopW}m、x=±${F.stopDx} ∈ [0.20, ${(P.w / 2 - 0.05).toFixed(2)}]`);
  }
  // ⑥ c6_tray_contact 托梁承托:玻璃底坐面 floorY = 托梁顶(底梁顶 + trayH),片最低角恰落该面
  {
    const lowY = Math.min(...pids.map((f) => f.yLow));
    const lowErr = Math.max(...pids.map((f) => Math.abs(f.yLow - trayTop)));
    push('c6_tray_contact', Math.abs(P.floorY - trayTop) <= 0.001 && lowErr <= 0.001 && F.trayH > 0,
      `玻璃底坐面 floorY=${P.floorY} ↔ 托梁顶(底梁顶 ${(F.baseY + F.rail / 2).toFixed(2)} + 托梁高 ${F.trayH})=${trayTop.toFixed(3)}(净差 ${((P.floorY - trayTop) * 1000).toFixed(1)}mm ∈ ±1mm);片最低角 y=${lowY.toFixed(3)}`);
  }
  // ⑦ c7_tray_covers 托梁覆盖片底并承托前挡柱、位于架深之内
  for (const pi of piList) {
    const f = pids[pi];
    const mBack = f.zBackBottom - trayZ0;
    const mFront = trayZ1 - f.zFrontBottom;
    const stopOnTray = (F.stopZ - F.stopW / 2) >= trayZ0 && (F.stopZ + F.stopW / 2) <= trayZ1;
    push('c7_tray_covers', mBack >= 0.01 && mFront >= 0.01 && stopOnTray && trayZ0 >= -R.depthZ - 1e-9 && trayZ1 <= R.depthZ + 1e-9,
      `托梁 z∈[${trayZ0.toFixed(3)},${trayZ1.toFixed(3)}] 覆盖片底 z∈[${f.zBackBottom.toFixed(3)},${f.zFrontBottom.toFixed(3)}](后余量 ${(mBack * 1000).toFixed(0)}mm / 前余量 ${(mFront * 1000).toFixed(0)}mm ≥ 10mm),前挡柱落于托梁面:${stopOnTray ? '✓' : '✗'}`);
  }
  // ⑧ c8_seg_clear 库位段不重叠且不出侧框:段净距 ≥ 50mm、最外段片边距侧框内表面 ≥ 50mm
  {
    const pitchClear = R.segPitch - P.w;
    const maxSegX = Math.max(...segs.map(Math.abs));
    const outerX = maxSegX + P.w / 2;
    const sideClear = sideInner - outerX;
    push('c8_seg_clear', pitchClear >= 0.05 && sideClear >= 0.05,
      `库位段净距 segPitch−片宽 = ${pitchClear.toFixed(3)}m ≥ 0.05m;最外段片边 |x|=${outerX.toFixed(3)} 距侧框内表面 ${sideInner.toFixed(3)} 净 ${sideClear.toFixed(3)}m ≥ 0.05m`);
  }
  // ⑨ c9_seg_load 库位段承重:最重段 ≤ 额定、额定 ∈ [300,500]kg、利用率 ≤ 95%
  {
    const loads = piList.map((pi) => segLoadKg(FG, pi));
    const worst = loads.reduce((a, b) => (a.totalKg >= b.totalKg ? a : b));
    push('c9_seg_load', worst.totalKg <= R.ratedKgPerSeg && R.ratedKgPerSeg >= 300 && R.ratedKgPerSeg <= 500 && loads.every((l) => l.util <= 0.95),
      `最重库位段(品种${worst.pi}) ${worst.totalKg.toFixed(2)}kg ≤ 额定 ${R.ratedKgPerSeg}kg ∈ [300,500]kg(利用率 ${(worst.util * 100).toFixed(1)}% ≤ 95%;${P.n} 片 × 单片面重 ${worst.sheetKg.toFixed(2)}kg)`)
  }
  // ⑩ c9b_sheet_weight 单片面重量级:成品单片 30~90kg
  {
    const loads = piList.map((pi) => segLoadKg(FG, pi));
    const minW = Math.min(...loads.map((l) => l.sheetKg));
    const maxW = Math.max(...loads.map((l) => l.sheetKg));
    push('c9b_sheet_weight', minW >= 30 && maxW <= 90,
      `单片面重 ${minW.toFixed(1)}~${maxW.toFixed(1)}kg ∈ [30,90]kg(1.5×1.35~1.6m 成品单片)`);
  }
  // ⑪ c10_frame_height 立柱顶高:≥ 最高片顶 + 0.30m 余量、≤ 4.0m
  {
    const yTopMax = Math.max(...pids.map((f) => f.yTop));
    push('c10_frame_height', F.h >= yTopMax + 0.30 && F.h <= 4.0,
      `靠背立柱顶 h=${F.h}m ≥ 最高片顶 ${yTopMax.toFixed(3)} + 0.30 = ${(yTopMax + 0.30).toFixed(3)}m(余量 ${(F.h - yTopMax).toFixed(2)}m),且 ≤ 4.0m`);
  }
  // ⑬ c11_backrest_rails 靠背横档:≥2 道、前表面在平面 P 上、高度在立柱内、最低道与片高有接触区
  {
    const railYs = F.backRailY;
    const nR = railYs.length;
    const railW = F.backRail;
    const rails = fr.backRails;
    const flushMax = rails.length ? Math.max(...rails.map((r) => Math.abs((r.z + (railW / 2) / B.c) - B.zAt(r.y)))) : Infinity;
    const withinDepth = rails.length > 0 && rails.every((r) => Math.abs(r.z) + railW / 2 <= R.depthZ + 1e-9);
    const withinH = railYs.every((y) => y >= 0.3 && y <= F.h - 0.05);
    const yLo = Math.min(...railYs);
    const topMin = Math.min(...pids.map((f) => f.yTop));
    const overlap = (yLo + railHalfY >= P.floorY + 0.30) && (yLo - railHalfY <= topMin - 0.10);
    push('c11_backrest_rails', nR >= 2 && railW >= 0.03 && railW <= 0.12 && flushMax <= 0.001 && withinDepth && withinH && overlap,
      `靠背横档 ${nR} 道(截面 ${(railW * 1000).toFixed(0)}mm):前表面与接触平面 P 偏差 ${(flushMax * 1000).toFixed(2)}mm ≤ 1mm;高度 y=[${railYs.join(', ')}] ∈ [0.3, ${(F.h - 0.05).toFixed(2)}];最低道竖向跨 [${(yLo - railHalfY).toFixed(3)}, ${(yLo + railHalfY).toFixed(3)}] 与最矮片高 [${P.floorY.toFixed(2)}, ${topMin.toFixed(3)}] 重叠;全部在架深 ±${R.depthZ}m 内`);
  }
  // ⑫ c10b_brace 侧斜撑:上端 ≤ 柱顶−0.05m、截面/下端落位成规格
  {
    const b = fr.braces[0];
    push('c10b_brace', F.braceTopY >= 0.4 && F.braceTopY <= F.h - 0.05 && F.brace >= 0.03 && F.brace <= 0.10 &&
      b.topZ >= -R.depthZ + 0.05 && b.footZ <= R.depthZ - 0.05 && Math.abs(b.footZ - F.railZ) <= 1e-9,
      `侧斜撑:下端 (y=${b.footY.toFixed(2)}, z=${b.footZ.toFixed(2)}) 落端横梁顶、上端 (y=${b.topY.toFixed(2)}, z=${b.topZ.toFixed(3)}) 接靠背立柱(上端高 ${F.braceTopY}m ≤ 柱顶−0.05=${(F.h - 0.05).toFixed(2)}m)、截面 ${F.brace}m、跨长 ${b.len.toFixed(3)}m、倾角 ${(-b.rx * 180 / Math.PI).toFixed(1)}°`);
  }
  // ⑭ c12_aisle 与 AGV 南主干道 / 南侧安全通道标线带的净距
  {
    const rc = rowClearance(FG);
    push('c12_aisle', rc.laneClear >= 0.15 && rc.intrude <= 0.005,
      `通道净距:北排北面距 AGV 南主干道中心线 z=${rc.agvZ} 减车半宽 ${rc.agvHalf} 后净 ${rc.laneClear.toFixed(3)}m ≥ 0.15m;两排与南侧安全通道标线带 z∈[${rc.safe.z1.toFixed(2)},${rc.safe.z2.toFixed(2)}] 重叠 ${(rc.intrude * 1000).toFixed(0)}mm ≤ 5mm`);
  }
  return rows;
}

/** 汇总(守卫与反向自证共用;ok=false 时给出首条失败 id,便于按机理归因) */
export function rackLimitVerdict(FG) {
  const rows = rackLimitRows(FG);
  const bad = rows.filter((r) => !r.ok);
  return {
    ok: bad.length === 0,
    rows,
    failures: bad,
    firstFail: bad.length ? bad[0].id : null,
  };
}
