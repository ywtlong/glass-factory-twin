// 中空线灯检定位台(T-099):立式清洗干燥段与铝框装配台之间的灯检定位段
// 组成:① 台架(不锈钢台面 + 上围框梁 + 方管腿 + 可调地脚 + 下围框 + 下层搁板
//         + 台面橡胶垫 + 设备铭牌 + 玻璃托块 ×2);
//      ② 灯检背光灯箱(台面北段 12° 后倾立屏:前底棱铰轴 + 底座 + 背光面板 +
//         四边不锈钢边框 + 靠板胶垫 ×2 + 背面加强筋 ×2 + 背部斜撑 ×2/脚座);
//      ③ 待检玻璃(半透明,背面贴靠板胶垫、底缘落托块胶垫 —— 背光透射检查态);
//      ④ 接料辊道短段(台西侧,承接立式清洗机输出玻璃,辊面与台面等高 0.92);
//      ⑤ 电控操作柜(台北侧灯检作业操作位:地脚/踢脚/柜体/柜门/铰链/门锁/
//         HMI 外框+触摸屏/按钮 ×3/急停/铭牌/三色灯柱)。
// 依据:海大 LZX1800P 立式自动中空线"进料段、清洗干燥段、灯检定位段、
//       自动合片板压段、翻转出料段"标准组成 —— 灯检定位是真实标准站序,
//       清洗后玻璃经背光检查(崩边/划伤/水渍/Low-E 膜面核对)后定位装配。
// 去品牌化:参考行业主流灯检台形态(不锈钢台架 + 斜靠背光灯箱 + 辊道 +
//       操作柜),不含品牌标识。
// 关节(供巡检探针复用):joints.panel 背光面板(材质 emissiveIntensity 呼吸)/
//       joints.glass 待检玻璃组(父空间 = 灯箱组,局部 z=0 为面板正面基准面,
//       沿灯箱法向 ±glassAmp 贴板微动)。
// 第 21 轮(拟真度审计 2026-12-18)留证 → 重构:旧实现 29 Mesh 中 27 个无名
//   (仅「背光面板(自发光)」「灯检待检玻璃」有 name);台腿 0.14×0.82×0.14 底
//   0.05 悬空 0.05(无地脚/螺杆),腿内缩 0.38/0.33、与裙板(z ±0.77)脱开 0.285,
//   底横撑(z ±0.30)仅搭腿面 0.01;「背光面板」实为 Box(1.3, 0.07, 0.95) 绕 X
//   −0.42 rad(24°) 斜置平板,法向 (0, 0.913, −0.408) 朝上偏北(非立式灯屏),
//   竖向投影仅 0.45m;背部支撑条 ×2 Box(0.05, 0.05, 0.55) 局部 y 0.475~0.525 距
//   面板顶 0.451 悬 0.024、z 探出面板缘 0.10、最低点距底座顶 0.199(不接面板/底座);
//   待检玻璃立面板局部 z 0.491(距面板边缘 0.010),与
//   面板法向点积 0(正交),底 1.2495 距台面 0.92 悬空 0.33;辊道侧板 0.8×0.22×0.05
//   底 0.70 悬空 0.70(无腿无脚),辊筒心 0.945 顶 0.99 高台面 0.07、底 0.90 切台面
//   0.02(3 辊 x −1.15~−0.55 嵌入台面区),辊道段心 −1.25 长 0.8 → 东端 −0.85 侵入
//   台体 0.15;电控操作盒直落地无踢脚/地脚/门/铭牌/急停,三色灯 ×3 悬空 0.055
//   (无灯座/灯杆/灯帽,灯间距 0.01 间缝);idle.glassAmp 0.02 直接覆写玻璃局部 z
//   (旧玻璃 z 0.491)→ 玻璃瞬移 ±0.02 穿入灯箱。
// 重构几何(局部原点 = 落点中心;+X 东 / +Z 南;派生量见 igLightLayout):
//   台架:台面 2.0×0.05×1.6 顶 0.92;上围框 0.81~0.87(纵梁 1.79 沿 X @ z ±0.72,
//     端梁 1.49 沿 Z @ x ±0.92);方管腿 0.06 四角 @ (±0.92, ±0.72) 0.07~0.81;
//     地脚垫 r0.06×0.02 + 螺杆 r0.014×0.06(0.08 入腿 0.01 螺纹);下围框 0.24~0.28
//     (纵梁 1.78 / 端梁 1.38);搁板 1.76×0.015×1.48 @ y 0.2875;橡胶垫 0.76×0.88 @
//     (0.58, 0.32);铭牌 0.16×0.06 @ (0.72, 南纵梁外面 z 0.7465)。
//   灯箱:铰轴 @ (−0.28, 0.96, −0.20) 沿 X(r0.016, 长 1.38);底座 1.38×0.04×0.16
//     @ z −0.26(前缘探出铰轴 0.02);灯箱组绕 X −12°(局部 +Y 沿屏向上、+Z 沿法向
//     朝南偏上 12°):边框外廓 1.38×1.03(z′ −0.10~0)、厚 0.10;面板 1.3×0.95×0.07
//     前面 z′=0;靠板胶垫 0.90×0.05×0.06 @ 屏高 0.26/0.72;加强筋 0.04×0.95×0.02 @
//     x ±0.32 背面;玻璃组 @ 屏高 0.4327(底缘 s 0.0077 = 台面 0.98 托块顶),
//     网格 1.15×0.85×0.012 @ z′ 0.066(背面贴胶垫外侧 0.06);背部斜撑 0.04 方管
//     自面板背面 (x ±0.53, s 0.72) 斜下至脚座 (z −0.56, 顶 0.94),长 0.7238;
//     托块 0.14×0.05×0.035 + 胶垫 0.01 @ x ±0.415, z −0.1429。
//   辊道:段心 −1.4(段 −1.8~−1.0 接台西缘,西端 −44.0 接清洗机);侧梁 0.8×0.14×0.05
//     @ z ±0.475(顶 0.92/底 0.78);辊筒 r0.045×0.9 ×4 @ x −1.7/−1.5/−1.3/−1.1,
//     轴心 0.875(顶 0.92 与台面等高);轴承盖 r0.018×0.012 ×8 @ z ±0.506;
//     立腿 0.05 方 @ (段端内 0.08, z ±0.475) 0.07~0.78;地脚同台;下横撑 0.04 @
//     y 0.34 ×2 连两侧立腿。
//   电控柜:落位 (0.55, −1.05);地脚 ×4(padH 0.02 + stemH 0.06)→ 踢脚 0.42×0.06×0.22
//     @ 0.08~0.14 → 柜体 0.5×1.01×0.3 @ 0.14~1.15;柜门东面 0.012×0.84×0.24 @
//     y 0.20~1.04(北缘铰链 ×2 r0.008×0.05 @ y 0.34/0.90, 门锁 r0.012×0.018 @
//     y 0.60);HMI 外框 0.014×0.24×0.22 + 屏 0.006×0.18×0.18 @ y 0.82;按钮 ×3
//     r0.018×0.016 @ y 0.50;急停 黄底 r0.042×0.006 + 杆 r0.024×0.010 + 蘑菇帽
//     r0.030×0.014 @ y 0.32;铭牌 0.003×0.03×0.09 @ y 0.66;灯柱 底座 r0.035×0.02
//     + 灯杆 r0.014×0.15 + 灯段 ×3 r0.032×0.07 + 灯帽 r0.026×0.018(总高 1.548)。
import * as THREE from 'three';
import { IGLIGHT } from '../../config/equipment-config.js';

const D2R = Math.PI / 180;
const NORTH = '北', SOUTH = '南', WEST = '西', EAST = '东';

// ---------- 标准网格:强制命名 + 统一投射/接收阴影 ----------
function mk(parent, name, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// 水平轴圆柱(轴沿 X)
function cylX(r, len, seg = 16, r2 = r) {
  return new THREE.CylinderGeometry(r2, r, len, seg).rotateZ(Math.PI / 2);
}
// 轴沿 Z 圆柱
function cylZ(r, len, seg = 16, r2 = r) {
  return new THREE.CylinderGeometry(r2, r, len, seg).rotateX(Math.PI / 2);
}

// ---------- 材质 ----------
function createMaterials(cfg = IGLIGHT) {
  if (!cfg || !cfg.table) cfg = IGLIGHT;
  const d = cfg;
  return {
    top: new THREE.MeshStandardMaterial({ color: d.table.top, metalness: 0.85, roughness: 0.25 }),
    body: new THREE.MeshStandardMaterial({ color: d.table.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.table.leg, metalness: 0.6, roughness: 0.45 }),
    frame: new THREE.MeshStandardMaterial({ color: d.light.frame, metalness: 0.7, roughness: 0.35 }),
    light: new THREE.MeshStandardMaterial({
      color: d.light.color,
      emissive: d.light.emissive,
      emissiveIntensity: d.light.glow,
      metalness: 0.0,
      roughness: 0.6,
    }),
    pad: new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.05, roughness: 0.9 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1c2229, metalness: 0.05, roughness: 0.92 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.35 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.35,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    roller: new THREE.MeshStandardMaterial({ color: d.roller.color, metalness: 0.55, roughness: 0.5 }),
    bearing: new THREE.MeshStandardMaterial({ color: 0x8d99a6, metalness: 0.8, roughness: 0.3 }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    door: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.45, roughness: 0.45 }),
    hinge: new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.85, roughness: 0.3 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    btn: [
      new THREE.MeshStandardMaterial({ color: 0x2fae5e, metalness: 0.2, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xd9534f, metalness: 0.2, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xe0b53a, metalness: 0.2, roughness: 0.5 }),
    ],
    estopBase: new THREE.MeshStandardMaterial({ color: 0xe0b53a, metalness: 0.15, roughness: 0.6 }),
    estopHead: new THREE.MeshStandardMaterial({ color: 0xd54b3a, metalness: 0.1, roughness: 0.45 }),
  };
}

// ---------- 布局纯函数(局部原点 = 灯检台落点;+X 东 / +Z 南;派生全部几何基准) ----------
// 第 21 轮(拟真度审计 2026-12-18):零间隙接触链(台面→围框→腿→地脚;台面→托块→胶垫→玻璃;
// 台面→底座→铰轴→灯箱;侧梁→辊轴;柜体→踢脚→地脚;柜顶→灯座→灯杆→灯段→灯帽)。
export function igLightLayout(cfg = IGLIGHT) {
  if (!cfg || !cfg.table) cfg = IGLIGHT; // 缺配置兜底(默认参数只对 undefined 生效)
  const t = cfg.table, l = cfg.light, g = cfg.glass, r = cfg.roller, c = cfg.cabinet;
  const th = l.deg * D2R, cosT = Math.cos(th), sinT = Math.sin(th);

  // ---- ① 台架 ----
  const legX = t.len / 2 - t.legInsetX; // 0.92
  const legZ = t.wid / 2 - t.legInsetZ; // 0.72
  const topY0 = t.topY - t.topT; // 0.87
  const railY = topY0 - t.railH / 2; // 0.84
  const legTop = topY0 - t.railH; // 0.81
  const legH = legTop - t.foot.legBottom; // 0.74
  const upperLongX = 2 * (legX - t.railT / 2); // 1.79
  const upperEndZ = 2 * (legZ + t.railT / 2); // 1.49
  const lowerLongX = 2 * (legX - t.legT / 2); // 1.78
  const lowerEndZ = 2 * (legZ - t.legT / 2); // 1.38
  const shelfHX = legX - t.legT / 2 - 0.01; // 0.88(让开四角支腿)
  const shelfHZ = t.wid / 2 - t.shelfInset; // 0.74(盖满下纵梁)
  const matY = t.topY + t.mat.t / 2; // 0.9225
  const plateZ = legZ + t.railT / 2 + t.plate.t / 2; // 0.7465(南纵梁外侧面)
  const stopTop = t.topY + g.stop.blockH + g.stop.padH; // 0.98

  // ---- ② 灯检背光灯箱(12° 后倾立屏) ----
  // 灯箱组局部坐标:原点 = 前底棱铰轴(落于底座顶),+Y′ 沿屏面向上(向 −Z 倾 12°),
  // +Z′ 沿面板法向(朝 +Z 偏上 12°);面板前面在 z′ = 0,边框背面在 z′ = −frameD。
  const hingeR = 0.016;
  const hingeY = t.topY + l.baseH; // 0.96
  const baseLen = l.len + 2 * l.frameW; // 1.38
  const baseZc = l.z + l.baseFront - l.baseD / 2; // −0.26
  const frameOutW = l.len + 2 * l.frameW; // 1.38
  const frameOutH = l.wid + 2 * l.frameW; // 1.03
  const panelCy = l.frameW + l.wid / 2; // 0.515(面板中心屏高)
  const padZc = l.pad.t / 2; // 0.03
  const panelZ = -l.t / 2; // −0.035
  const ribZ = -l.t - l.rib.t / 2; // −0.08
  const frameZ = -l.frameD / 2; // −0.05
  // 背部斜撑:上端贴面板背面(屏高 brace.s, z′ = −t),下端落脚座顶(台面 + footH)
  const braceA = {
    y: hingeY + l.brace.s * cosT - l.t * sinT, // 1.6497
    z: l.z - l.brace.s * sinT - l.t * cosT, // −0.4182
  };
  const braceB = { y: t.topY + l.brace.footH, z: l.z - l.brace.footZ }; // 0.94, −0.56
  const braceDy = braceA.y - braceB.y;
  const braceDz = braceA.z - braceB.z;
  const braceLen = Math.hypot(braceDy, braceDz); // 0.7238
  const braceAng = Math.atan2(braceDz, braceDy); // 0.1975 rad
  const braceMidY = (braceA.y + braceB.y) / 2;
  const braceMidZ = (braceA.z + braceB.z) / 2;

  // ---- ③ 待检玻璃(贴胶垫 + 落托块) ----
  // 玻璃底缘落托块顶 stopTop,且玻璃背面贴靠板胶垫外侧面(z′ = pad.t):
  // y_w = hingeY + s0·cosT + pad.t·sinT = stopTop → 反解 s0
  const glassS0 = (stopTop - hingeY - l.pad.t * sinT) / cosT; // 0.0077
  const glassSc = glassS0 + g.h / 2; // 0.4327(joints.glass 组中心屏高)
  const glassMeshZ = l.pad.t + g.t / 2; // 0.066
  const stopX = g.len / 2 - g.stop.xInset; // 0.415
  const stopZ = l.z - glassS0 * sinT + l.pad.t * cosT; // −0.1429(底缘 z)

  // ---- ④ 接料辊道短段(台西侧,段 −1.8~−1.0 接台西缘) ----
  const segX0 = -(t.len / 2 + r.len); // −1.8
  const segX1 = -t.len / 2; // −1.0
  const segCx = (segX0 + segX1) / 2; // −1.4
  const sideZ = r.wid / 2 + r.sideW / 2; // 0.475(侧梁心;内侧面 = ±wid/2)
  const rollerY = t.topY - r.r; // 0.875(顶 = 台面 0.92)
  const rollerXs = Array.from({ length: r.n }, (_, i) => segX0 + ((i + 0.5) * r.len) / r.n);
  const bearingZ = r.wid / 2 + r.sideW + r.bearing.h / 2; // 0.506
  const rLegXs = [segX0 + r.legInsetX, segX1 - r.legInsetX]; // −1.72 / −1.08
  const rLegTop = t.topY - r.sideH; // 0.78
  const rLegH = rLegTop - r.foot.legBottom; // 0.71

  // ---- ⑤ 电控操作柜(台北侧,柜门朝东 +X) ----
  const cFootX = c.w / 2 - c.foot.insetX; // 0.19
  const cFootZ = c.d / 2 - c.foot.insetZ; // 0.09
  const plinthTop = c.plinth.y0 + c.plinth.h; // 0.14
  const bodyH = c.h - plinthTop; // 1.01
  const bodyCy = (plinthTop + c.h) / 2; // 0.645
  const doorFaceX = c.x + c.w / 2 + c.door.t; // 0.812(柜门外表面)
  const doorCx = doorFaceX - c.door.t / 2; // 0.806
  const doorCy = (c.door.y0 + c.door.y1) / 2; // 0.62
  const doorCz = c.z + c.door.hingeDz + c.door.w / 2; // −1.055
  const hingeX = c.x + c.w / 2 + c.door.t / 2; // 0.806
  const hingeZ = c.z + c.door.hingeDz - c.door.hingeR; // −1.183
  const estopStemH = c.estop.headH - 0.014; // 0.010(蘑菇帽固定高 0.014)
  const estopCapH = 0.014;
  const b = c.beacon;
  const beaconX = c.x + b.dx; // 0.42
  const beaconZ = c.z + b.dz; // −1.05
  const beamY0 = c.h + b.baseH; // 1.17
  const poleY0 = beamY0 + b.poleH; // 1.32
  const lampY0 = poleY0 + b.lampH / 2; // 1.355(首灯心)
  const capY = poleY0 + 3 * b.lampH + b.capH / 2; // 1.539

  return {
    th, cosT, sinT,
    table: {
      legX, legZ, topY0, railY, legTop, legH, upperLongX, upperEndZ,
      lowerLongX, lowerEndZ, shelfHX, shelfHZ, matY, plateZ, stopTop, stopX, stopZ,
    },
    light: {
      hinge: { x: l.x, y: hingeY, z: l.z, r: hingeR },
      baseLen, baseZc, frameOutW, frameOutH, panelCy, padZc, panelZ, ribZ, frameZ,
      brace: { dx: l.brace.dx, ax: l.x, a: braceA, b: braceB, len: braceLen, ang: braceAng, midY: braceMidY, midZ: braceMidZ },
    },
    glass: { s0: glassS0, sc: glassSc, meshZ: glassMeshZ, stopX, stopZ },
    roller: {
      segX0, segX1, segCx, sideZ, rollerY, xs: rollerXs, bearingZ,
      legXs: rLegXs, legTop: rLegTop, legH: rLegH, legZ: sideZ,
    },
    cabinet: {
      footDX: cFootX, footDZ: cFootZ, plinthTop, bodyH, bodyCy, doorFaceX, doorCx, doorCy, doorCz,
      hingeX, hingeZ, estopStemH, estopCapH,
      beacon: { x: beaconX, z: beaconZ, baseY: beamY0 - b.baseH / 2, poleY: beamY0 + b.poleH / 2, lampY0, lampStep: b.lampH, capY, top: capY + b.capH / 2 },
    },
  };
}

// ---------- ① 台架(台面 + 上围框 + 方管腿 + 地脚 + 下围框 + 搁板 + 橡胶垫 + 铭牌 + 托块) ----------
function addTable(root, mats, cfg, L) {
  const t = cfg.table, gs = cfg.glass.stop;
  const g = new THREE.Group();
  g.name = '灯检台机身';
  const T = L.table;

  // 台面板(顶 = topY)
  mk(g, '台面板', new THREE.BoxGeometry(t.len, t.topT, t.wid), mats.top, 0, t.topY - t.topT / 2, 0);

  // 上围框(上纵梁 ×2 @ z ±legZ, 端梁 ×2 @ x ±legX, 0.81~0.87)
  for (const s of [-1, 1]) {
    mk(g, `上纵梁-${s < 0 ? NORTH : SOUTH}`, new THREE.BoxGeometry(T.upperLongX, t.railH, t.railT), mats.body, 0, T.railY, s * T.legZ);
    mk(g, `围框端梁-${s < 0 ? WEST : EAST}`, new THREE.BoxGeometry(t.railT, t.railH, T.upperEndZ), mats.body, s * T.legX, T.railY, 0);
  }

  // 支腿 ×4 + 可调地脚(地脚垫 + 螺杆,螺杆上端入腿 0.01 螺纹)
  const corners = [['西北', -1, -1], ['东北', 1, -1], ['西南', -1, 1], ['东南', 1, 1]];
  for (const [n, sx, sz] of corners) {
    mk(g, `支腿-${n}`, new THREE.BoxGeometry(t.legT, T.legH, t.legT), mats.leg, sx * T.legX, t.foot.legBottom + T.legH / 2, sz * T.legZ);
    mk(g, `地脚垫-${n}`, new THREE.CylinderGeometry(t.foot.padR, t.foot.padR, t.foot.padH, 16), mats.leg, sx * T.legX, t.foot.padH / 2, sz * T.legZ);
    mk(g, `地脚螺杆-${n}`, new THREE.CylinderGeometry(t.foot.stemR, t.foot.stemR, t.foot.stemH, 10), mats.plate, sx * T.legX, t.foot.padH + t.foot.stemH / 2, sz * T.legZ);
  }

  // 下围框(0.24~0.28,托搁板)
  for (const s of [-1, 1]) {
    mk(g, `下纵梁-${s < 0 ? NORTH : SOUTH}`, new THREE.BoxGeometry(T.lowerLongX, t.lowerRailH, t.lowerRailT), mats.leg, 0, t.lowerRailY, s * T.legZ);
    mk(g, `下端梁-${s < 0 ? WEST : EAST}`, new THREE.BoxGeometry(t.lowerRailT, t.lowerRailH, T.lowerEndZ), mats.leg, s * T.legX, t.lowerRailY, 0);
  }

  // 下层搁板(底 0.28 落于下纵梁顶,四角让开支腿)
  mk(g, '下层搁板', new THREE.BoxGeometry(2 * T.shelfHX, t.shelfT, 2 * T.shelfHZ), mats.body, 0, t.shelfY, 0);

  // 台面橡胶垫(东南区平放检查位)
  mk(g, '台面橡胶垫', new THREE.BoxGeometry(t.mat.w, t.mat.t, t.mat.d), mats.rubber, t.mat.x, T.matY, t.mat.z);

  // 设备铭牌(南侧上纵梁外侧面)
  mk(g, '设备铭牌', new THREE.BoxGeometry(t.plate.w, t.plate.h, t.plate.t), mats.plate, t.plate.x, T.railY, T.plateZ);

  // 玻璃托块 ×2 + 托块胶垫 ×2(台面 → 托块 → 胶垫 → 玻璃底缘)
  for (const s of [-1, 1]) {
    const n = s < 0 ? WEST : EAST;
    mk(g, `玻璃托块-${n}`, new THREE.BoxGeometry(gs.w, gs.blockH, gs.d), mats.frame, s * T.stopX, t.topY + gs.blockH / 2, T.stopZ);
    mk(g, `托块胶垫-${n}`, new THREE.BoxGeometry(gs.w, gs.padH, gs.d), mats.rubber, s * T.stopX, t.topY + gs.blockH + gs.padH / 2, T.stopZ);
  }

  root.add(g);
}

// ---------- ② 灯检背光灯箱(底座 + 铰轴 + 12° 后倾屏体 + 斜撑;返回 { panel, glassGroup }) ----------
function addLightBox(root, mats, cfg, L) {
  const t = cfg.table, l = cfg.light, g = cfg.glass;
  const gOut = new THREE.Group();
  gOut.name = '灯检背光灯箱(斜靠立架)';
  const LI = L.light;

  // 底座(台面北段;前缘探出铰轴 0.02)
  mk(gOut, '灯箱底座', new THREE.BoxGeometry(LI.baseLen, l.baseH, l.baseD), mats.frame, l.x, t.topY + l.baseH / 2, LI.baseZc);
  // 前底棱铰轴(沿 X 的铰销)
  mk(gOut, '灯箱铰轴', cylX(LI.hinge.r, LI.baseLen, 12), mats.plate, LI.hinge.x, LI.hinge.y, LI.hinge.z);

  // 背部斜撑 ×2 + 斜撑脚座 ×2(上端贴面板背面、下端落脚座顶)
  for (const s of [-1, 1]) {
    const n = s < 0 ? WEST : EAST;
    const brace = mk(gOut, `背部斜撑-${n}`, new THREE.BoxGeometry(l.brace.w, LI.brace.len, l.brace.w), mats.frame, s * l.brace.dx, LI.brace.midY, LI.brace.midZ);
    brace.rotation.x = LI.brace.ang;
    mk(gOut, `斜撑脚座-${n}`, new THREE.BoxGeometry(l.brace.padW, l.brace.footH, l.brace.padD), mats.frame, s * l.brace.dx, t.topY + l.brace.footH / 2, LI.brace.b.z);
  }

  // 灯箱组(绕 X 转 −deg:局部 +Y 沿屏向上倾后 12°,+Z 沿面板法向朝 +Z 偏上)
  const box = new THREE.Group();
  box.name = `灯箱(${l.deg}° 后倾)`;
  box.position.set(l.x, LI.hinge.y, l.z);
  box.rotation.x = -L.th;

  // 背光面板(乳白自发光,前面在局部 z′ = 0)
  const panel = mk(box, '背光面板(自发光)', new THREE.BoxGeometry(l.len, l.wid, l.t), mats.light, 0, LI.panelCy, LI.panelZ);
  // 边框(上/下/西/东,厚 frameD 前齐面板面)
  mk(box, '灯箱边框-上', new THREE.BoxGeometry(LI.frameOutW, l.frameW, l.frameD), mats.frame, 0, LI.frameOutH - l.frameW / 2, LI.frameZ);
  mk(box, '灯箱边框-下', new THREE.BoxGeometry(LI.frameOutW, l.frameW, l.frameD), mats.frame, 0, l.frameW / 2, LI.frameZ);
  for (const s of [-1, 1]) {
    mk(box, `灯箱边框-${s < 0 ? WEST : EAST}`, new THREE.BoxGeometry(l.frameW, l.wid, l.frameD), mats.frame, s * (l.len / 2 + l.frameW / 2), LI.panelCy, LI.frameZ);
  }
  // 靠板胶垫 ×2(面板正面,厚 pad.t 撑开玻璃)
  l.pad.s.forEach((s, i) => {
    mk(box, `靠板胶垫-${['下', '上'][i] || String(i + 1)}`, new THREE.BoxGeometry(l.pad.w, l.pad.h, l.pad.t), mats.pad, 0, s, LI.padZc);
  });
  // 面板背面加强筋 ×2
  for (const s of [-1, 1]) {
    mk(box, `加强筋-${s < 0 ? WEST : EAST}`, new THREE.BoxGeometry(l.rib.w, l.wid, l.rib.t), mats.frame, s * l.rib.x, LI.panelCy, LI.ribZ);
  }

  // 待检玻璃组(joints.glass;组局部 z = baseZ 为面板正面基准面,微动沿灯箱法向叠加)
  const glassGroup = new THREE.Group();
  glassGroup.name = '待检玻璃组';
  glassGroup.position.set(0, L.glass.sc, g.baseZ);
  const sheet = mk(glassGroup, '灯检待检玻璃', new THREE.BoxGeometry(g.len, g.h, g.t), mats.glass, 0, 0, L.glass.meshZ);
  box.add(glassGroup);

  gOut.add(box);
  root.add(gOut);
  return { panel, glass: glassGroup, sheet };
}

// ---------- ③ 接料辊道短段(侧梁 + 辊筒 + 轴承盖 + 立腿 + 地脚 + 下横撑) ----------
function addRoller(root, mats, cfg, L) {
  const t = cfg.table, r = cfg.roller;
  const g = new THREE.Group();
  g.name = '接料辊道短段';
  const R = L.roller;

  // 侧梁 ×2(顶 0.92 / 底 0.78,内侧面 = ±wid/2,辊筒端面贴内侧面)
  for (const s of [-1, 1]) {
    mk(g, `辊道侧梁-${s < 0 ? NORTH : SOUTH}`, new THREE.BoxGeometry(r.len, r.sideH, r.sideW), mats.body, R.segCx, t.topY - r.sideH / 2, s * R.sideZ);
  }
  // 辊筒 ×n(轴沿 Z,顶 = 台面 0.92)+ 辊端轴承盖 ×2n(侧梁外面)
  R.xs.forEach((x, i) => {
    mk(g, `辊筒-${i + 1}`, cylZ(r.r, r.wid, 16), mats.roller, x, R.rollerY, 0);
    for (const s of [-1, 1]) {
      mk(g, `轴承盖-${i + 1}-${s < 0 ? NORTH : SOUTH}`, cylZ(r.bearing.r, r.bearing.h, 12), mats.bearing, x, R.rollerY, s * R.bearingZ);
    }
  });
  // 立腿 ×4(侧梁正下方)+ 可调地脚 ×4
  const legNames = ['西北', '东北', '西南', '东南'];
  let k = 0;
  for (const x of R.legXs) {
    for (const sz of [-1, 1]) {
      const n = legNames[k++];
      mk(g, `辊道立腿-${n}`, new THREE.BoxGeometry(r.legT, R.legH, r.legT), mats.leg, x, r.foot.legBottom + R.legH / 2, sz * R.legZ);
      mk(g, `辊道地脚垫-${n}`, new THREE.CylinderGeometry(r.foot.padR, r.foot.padR, r.foot.padH, 14), mats.leg, x, r.foot.padH / 2, sz * R.legZ);
      mk(g, `辊道地脚螺杆-${n}`, new THREE.CylinderGeometry(r.foot.stemR, r.foot.stemR, r.foot.stemH, 10), mats.plate, x, r.foot.padH + r.foot.stemH / 2, sz * R.legZ);
    }
  }
  // 下横撑 ×2(沿 Z 连两侧立腿)
  R.legXs.forEach((x, i) => {
    mk(g, `辊道下横撑-${i === 0 ? WEST : EAST}`, new THREE.BoxGeometry(r.tie.w, r.tie.h, r.wid), mats.leg, x, r.tie.y, 0);
  });

  root.add(g);
}

// ---------- ④ 电控操作柜(地脚 + 踢脚 + 柜体 + 柜门/铰链/锁 + HMI + 按钮 + 急停 + 铭牌 + 灯柱) ----------
function addCabinet(root, mats, cfg, L) {
  const c = cfg.cabinet;
  const g = new THREE.Group();
  g.name = '电控操作柜';
  const C = L.cabinet, d = c.door;

  // 地脚 ×4(地脚垫 + 螺杆,顶 0.08 承踢脚)
  const corners = [['西北', -1, -1], ['东北', 1, -1], ['西南', -1, 1], ['东南', 1, 1]];
  for (const [n, sx, sz] of corners) {
    mk(g, `柜地脚垫-${n}`, new THREE.CylinderGeometry(c.foot.padR, c.foot.padR, c.foot.padH, 14), mats.leg, c.x + sx * C.footDX, c.foot.padH / 2, c.z + sz * C.footDZ);
    mk(g, `柜地脚螺杆-${n}`, new THREE.CylinderGeometry(c.foot.stemR, c.foot.stemR, c.foot.stemH, 10), mats.plate, c.x + sx * C.footDX, c.foot.padH + c.foot.stemH / 2, c.z + sz * C.footDZ);
  }
  // 内缩踢脚(0.08~0.14)
  mk(g, '柜踢脚', new THREE.BoxGeometry(c.w - 2 * c.plinth.inset, c.plinth.h, c.d - 2 * c.plinth.inset), mats.leg, c.x, c.plinth.y0 + c.plinth.h / 2, c.z);
  // 柜体(0.14~h)
  mk(g, '柜体', new THREE.BoxGeometry(c.w, C.bodyH, c.d), mats.panel, c.x, C.bodyCy, c.z);
  // 柜门(东面 0.20~1.04)+ 铰链 ×2(北缘)+ 门锁(南缘)
  mk(g, '柜门', new THREE.BoxGeometry(d.t, d.y1 - d.y0, d.w), mats.door, C.doorCx, C.doorCy, C.doorCz);
  d.hingeYs.forEach((y, i) => {
    mk(g, `门铰链-${['下', '上'][i] || String(i + 1)}`, new THREE.CylinderGeometry(d.hingeR, d.hingeR, d.hingeH, 10), mats.hinge, C.hingeX, y, C.hingeZ);
  });
  mk(g, '门锁', cylX(d.lockR, d.lockH, 12), mats.hinge, C.doorFaceX + d.lockH / 2, d.lockY, c.z + d.lockDz);
  // HMI 外框 + 触摸屏(柜门外表面)
  mk(g, 'HMI 外框', new THREE.BoxGeometry(c.hmi.t, c.hmi.h, c.hmi.w), mats.panel, C.doorFaceX + c.hmi.t / 2, c.hmi.y, c.z);
  mk(g, 'HMI 触摸屏', new THREE.BoxGeometry(c.hmi.scrT, c.hmi.scrH, c.hmi.scrW), mats.screen, C.doorFaceX + c.hmi.t + c.hmi.scrT / 2, c.hmi.y, c.z);
  // 按钮 ×3(沿 Z 排)
  c.btn.dzs.forEach((dz, i) => {
    mk(g, `按钮-${i + 1}`, cylX(c.btn.r, c.btn.h, 14), mats.btn[i % mats.btn.length], C.doorFaceX + c.btn.h / 2, c.btn.y, c.z + dz);
  });
  // 急停(黄底 + 杆 + 红色蘑菇帽)
  mk(g, '急停底座', cylX(c.estop.baseR, c.estop.baseT, 16), mats.estopBase, C.doorFaceX + c.estop.baseT / 2, c.estop.y, c.z + c.estop.dz);
  mk(g, '急停头-杆', cylX(c.estop.headStemR, C.estopStemH, 12), mats.estopHead, C.doorFaceX + c.estop.baseT + C.estopStemH / 2, c.estop.y, c.z + c.estop.dz);
  mk(g, '急停头-帽', cylX(c.estop.headR, C.estopCapH, 16), mats.estopHead, C.doorFaceX + c.estop.baseT + C.estopStemH + C.estopCapH / 2, c.estop.y, c.z + c.estop.dz);
  // 柜门铭牌
  mk(g, '柜门铭牌', new THREE.BoxGeometry(c.plate.t, c.plate.h, c.plate.w), mats.plate, C.doorFaceX + c.plate.t / 2, c.plate.y, c.z + c.plate.dz);
  // 三色灯柱(柜顶:底座 → 灯杆 → 灯段 ×3 → 灯帽)
  const bn = C.beacon, bb = c.beacon;
  mk(g, '灯柱底座', new THREE.CylinderGeometry(bb.baseR, bb.baseR, bb.baseH, 14), mats.leg, bn.x, bn.baseY, bn.z);
  mk(g, '灯杆', new THREE.CylinderGeometry(bb.poleR, bb.poleR, bb.poleH, 10), mats.plate, bn.x, bn.poleY, bn.z);
  c.tower.forEach((color, i) => {
    const lampMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, metalness: 0.1, roughness: 0.4 });
    mk(g, `信号灯-${['绿', '黄', '红'][i] || String(i + 1)}`, new THREE.CylinderGeometry(bb.lampR, bb.lampR, bb.lampH, 14), lampMat, bn.x, bn.lampY0 + i * bn.lampStep, bn.z);
  });
  mk(g, '灯帽', new THREE.CylinderGeometry(bb.capR, bb.capR, bb.capH, 14), mats.leg, bn.x, bn.capY, bn.z);

  root.add(g);
}

// ---------- 入口:构建中空线灯检定位台 ----------
export function createIgLightTable(scene, cfg = IGLIGHT) {
  if (!cfg || !cfg.table) cfg = IGLIGHT;
  const d = cfg;
  const L = igLightLayout(cfg);
  const mats = createMaterials(cfg);
  const root = new THREE.Group();
  root.name = '中空线灯检台';

  addTable(root, mats, cfg, L);
  const { panel, glass } = addLightBox(root, mats, cfg, L);
  addRoller(root, mats, cfg, L);
  addCabinet(root, mats, cfg, L);

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return { root, joints: { panel, glass } }; // panel 背光面板 / glass 待检玻璃组(贴板微动)
}
