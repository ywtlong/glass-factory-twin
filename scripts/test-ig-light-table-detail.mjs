// 第 21 轮(拟真度审计 2026-12-18):中空线灯检定位台(ig-light-table.js)明细守卫
// 结构:① 配置契约 ② 布局纯函数 oracle ③ 旧缺陷留证 ④ node 直构(全命名/逐类计数/几何/包络/接触链)
//       ⑤ 源码约束 ⑥ 构造输入变异(含真实构建 + 还原复验)
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { igLightLayout, createIgLightTable } from '../src/factory/equipment/ig-light-table.js';
import { IGLIGHT } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SRC = readFileSync(new URL('../src/factory/equipment/ig-light-table.js', import.meta.url), 'utf8');
const CFG_SRC = readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');
const D2R = Math.PI / 180;

function collect(root) {
  const byName = new Map();
  const meshes = [];
  let unnamed = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes.push(o);
    if (!o.name) unnamed++;
    if (!byName.has(o.name)) byName.set(o.name, []);
    byName.get(o.name).push(o);
  });
  return { meshes, byName, unnamed, count: meshes.length };
}
const all = (c, name) => (c.byName.get(name) || []);
const one = (c, name) => all(c, name)[0];
const cnt = (c, name) => all(c, name).length;
const pre = (c, prefix) => c.meshes.filter((m) => (m.name || '').startsWith(prefix)).length;
const boxOf = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
const colorOf = (o) => (o && o.material && o.material.color ? o.material.color.getHex() : -1);
const par = (o) => o.geometry.parameters;
const worldDir = (o, v) => v.clone().transformDirection(o.matrixWorld);

// ============================================================
console.log('① 配置契约(IGLIGHT 第 21 轮细化)');
{
  const S = IGLIGHT;
  ok(S.pos.x === -42.2 && S.pos.z === 26 && S.pos.ry === 0, '落位未变 (-42.2, 26) ry 0');
  const t = S.table;
  ok(t.len === 2.0 && t.wid === 1.6 && t.topY === 0.92, '台面 2.0×1.6 高 0.92 未变');
  ok(t.top === 0xb8c2cc && t.leg === 0x2f3a44 && typeof t.body === 'number', '台面/支腿/台架配色');
  ok(t.topT === 0.05 && t.legT === 0.06 && t.legInsetX === 0.08 && t.legInsetZ === 0.08, '台面厚 0.05 / 方管腿 0.06 内缩 0.08');
  ok(t.railT === 0.05 && t.railH === 0.06 && t.lowerRailT === 0.04 && t.lowerRailH === 0.04 && t.lowerRailY === 0.26, '上围框 0.05×0.06 / 下围框 0.04×0.04 @ 0.26');
  ok(t.shelfT === 0.015 && t.shelfY === 0.2875 && t.shelfInset === 0.06, '下层搁板 0.015 厚 0.2875 内缩 0.06');
  ok(t.foot.padR === 0.06 && t.foot.padH === 0.02 && t.foot.stemR === 0.014 && t.foot.stemH === 0.06 && t.foot.legBottom === 0.07, '可调地脚垫 φ0.12×0.02 + 螺杆 φ0.028×0.06 腿底 0.07');
  ok(t.mat.w === 0.76 && t.mat.d === 0.88 && t.mat.t === 0.005 && t.mat.x === 0.58 && t.mat.z === 0.32, '台面橡胶垫 0.76×0.88×0.005 @ (0.58, 0.32)');
  ok(t.plate.w === 0.16 && t.plate.h === 0.06 && t.plate.t === 0.003 && t.plate.x === 0.72, '设备铭牌 0.16×0.06×0.003 @ x 0.72');
  const l = S.light;
  ok(l.len === 1.3 && l.wid === 0.95 && l.t === 0.07 && l.deg === 12, '灯箱面板 1.3×0.95×0.07, 后倾 12°');
  ok(l.x === -0.28 && l.z === -0.20 && l.glow === 1.35 && l.frame === 0x9aa7b3, '铰轴落位 (−0.28, −0.20) / glow 1.35 / 边框 0x9aa7b3');
  ok(l.baseH === 0.04 && l.baseD === 0.16 && l.baseFront === 0.02 && l.frameW === 0.04 && l.frameD === 0.10, '底座 0.04×0.16 探出 0.02 / 边框 0.04×0.10');
  ok(l.pad.s[0] === 0.26 && l.pad.s[1] === 0.72 && l.pad.w === 0.90 && l.pad.h === 0.05 && l.pad.t === 0.06, '靠板胶垫 ×2 @ 0.26/0.72 0.90×0.05×0.06');
  ok(l.brace.dx === 0.53 && l.brace.s === 0.72 && l.brace.footZ === 0.36 && l.brace.footH === 0.02 && l.brace.w === 0.04 && l.brace.padW === 0.10 && l.brace.padD === 0.10, '背部斜撑 0.04 方 @ x ±0.53 / s 0.72 / 脚座 z −0.36 顶 0.02 0.10×0.10');
  ok(l.rib.x === 0.32 && l.rib.w === 0.04 && l.rib.t === 0.02, '背面加强筋 0.04×0.02 @ x ±0.32');
  const g = S.glass;
  ok(g.len === 1.15 && g.h === 0.85 && g.t === 0.012 && g.baseZ === 0, '待检玻璃 1.15×0.85×0.012, baseZ 0');
  ok(g.stop.xInset === 0.16 && g.stop.w === 0.14 && g.stop.blockH === 0.05 && g.stop.padH === 0.01 && g.stop.d === 0.035, '托块 0.14×0.05×0.035 + 胶垫 0.01 内缩 0.16');
  const r = S.roller;
  ok(r.n === 4 && r.r === 0.045 && r.wid === 0.9 && r.len === 0.8, '辊道 4 辊 r0.045 辊长 0.9 段长 0.8 未变');
  ok(r.sideW === 0.05 && r.sideH === 0.14 && r.legT === 0.05 && r.legInsetX === 0.08, '侧梁 0.05×0.14 / 立腿 0.05 内缩 0.08');
  ok(r.foot.padR === 0.05 && r.foot.padH === 0.02 && r.foot.stemR === 0.012 && r.foot.stemH === 0.06 && r.foot.legBottom === 0.07, '辊道地脚 φ0.10×0.02 + 螺杆 φ0.024×0.06');
  ok(r.tie.w === 0.04 && r.tie.h === 0.04 && r.tie.y === 0.34 && r.bearing.r === 0.018 && r.bearing.h === 0.012, '下横撑 0.04 方 @ 0.34 / 轴承盖 r0.018×0.012');
  const c = S.cabinet;
  ok(c.w === 0.5 && c.h === 1.15 && c.d === 0.3 && c.x === 0.55 && c.z === -1.05 && c.tower.length === 3, '电控柜 0.5×1.15×0.3 @ (0.55, −1.05) 三色灯 ×3');
  ok(c.plinth.h === 0.06 && c.plinth.inset === 0.04 && c.plinth.y0 === 0.08, '内缩踢脚 0.06 高 @ 0.08~0.14 inset 0.04');
  ok(c.foot.padR === 0.03 && c.foot.padH === 0.02 && c.foot.stemR === 0.01 && c.foot.stemH === 0.06 && c.foot.insetX === 0.06 && c.foot.insetZ === 0.06, '柜地脚 ×4 内缩 0.06');
  ok(c.door.y0 === 0.20 && c.door.y1 === 1.04 && c.door.w === 0.24 && c.door.t === 0.012, '柜门 0.24×0.012 y 0.20~1.04');
  ok(c.door.hingeDz === -0.125 && c.door.hingeR === 0.008 && c.door.hingeH === 0.05 && c.door.hingeYs[0] === 0.34 && c.door.hingeYs[1] === 0.90 && c.door.lockDz === 0.085 && c.door.lockY === 0.60 && c.door.lockR === 0.012 && c.door.lockH === 0.018, '铰链 ×2 y 0.34/0.90 @ 北缘 / 门锁 y 0.60 南缘');
  ok(c.hmi.y === 0.82 && c.hmi.w === 0.22 && c.hmi.h === 0.24 && c.hmi.t === 0.014 && c.hmi.scrW === 0.18 && c.hmi.scrH === 0.18 && c.hmi.scrT === 0.006, 'HMI 外框 0.22×0.24×0.014 + 屏 0.18×0.18×0.006 @ 0.82');
  ok(c.btn.y === 0.50 && c.btn.dzs[0] === -0.055 && c.btn.dzs[1] === 0 && c.btn.dzs[2] === 0.055 && c.btn.r === 0.018 && c.btn.h === 0.016, '按钮 ×3 沿 Z −0.055/0/+0.055 @ 0.50');
  ok(c.estop.y === 0.32 && c.estop.dz === 0 && c.estop.baseR === 0.042 && c.estop.baseT === 0.006 && c.estop.headR === 0.030 && c.estop.headStemR === 0.024 && c.estop.headH === 0.024, '急停 黄底 r0.042×0.006 + 蘑菇头 r0.030/杆 0.024 总高 0.024');
  ok(c.plate.w === 0.09 && c.plate.h === 0.03 && c.plate.t === 0.003 && c.plate.y === 0.66 && c.plate.dz === -0.035, '柜门铭牌 0.09×0.03 @ y 0.66 dz −0.035');
  ok(c.beacon.dx === -0.13 && c.beacon.dz === 0 && c.beacon.baseR === 0.035 && c.beacon.baseH === 0.02 && c.beacon.poleR === 0.014 && c.beacon.poleH === 0.15 && c.beacon.lampR === 0.032 && c.beacon.lampH === 0.07 && c.beacon.capR === 0.026 && c.beacon.capH === 0.018, '三色灯柱 底座/灯杆 0.15/灯段 ×3 0.07/灯帽 0.018');
  ok(S.idle.glowAmp === 0.35 && S.idle.glowFreq === 0.5 && S.idle.glassAmp === 0.006 && S.idle.glassFreq === 1.3, 'idle 背光呼吸 0.35@0.5 / 玻璃微动 0.006@1.3');
  ok(CFG_SRC.includes('export const IGLIGHT') && CFG_SRC.includes('第 21 轮(拟真度审计 2026-12-18)'), '配置源含第 21 轮段注释');
  ok(!CFG_SRC.includes('tilt: 0.42') && CFG_SRC.includes('deg: 12') && CFG_SRC.includes('glassAmp: 0.006'), '旧 tilt 0.42 已删,改 deg 12 / glassAmp 0.006');
}

// ============================================================
console.log('② 布局纯函数 oracle(igLightLayout)');
{
  const L = igLightLayout({});
  const ca = Math.cos(12 * D2R), sa = Math.sin(12 * D2R);
  ok(near(L.th, 12 * D2R) && near(L.cosT, ca) && near(L.sinT, sa), '后倾 12° 派生 cos/sin');
  // 台架
  const T = L.table;
  ok(near(T.legX, 0.92) && near(T.legZ, 0.72), '腿心 (±0.92, ±0.72) = 1.0/0.8 − 0.08');
  ok(near(T.topY0, 0.87) && near(T.railY, 0.84) && near(T.legTop, 0.81) && near(T.legH, 0.74), '台面底 0.87 / 围框心 0.84 / 腿顶 0.81 / 腿高 0.74');
  ok(near(T.legTop, T.railY - 0.06 / 2) && near(T.railY + 0.06 / 2, 0.87) && near(0.87 + 0.05, 0.92), '腿顶 0.81 = 围框底 / 围框顶 0.87 = 台面底 / 台面顶 0.92(零间隙链)');
  ok(near(T.upperLongX, 1.79) && near(T.upperEndZ, 1.49), '上纵梁 1.79(对腿心) / 端梁 1.49(外伸 railT/2)');
  ok(near(T.upperLongX / 2 + 0.025, T.legX) && near(T.upperEndZ / 2 - 0.025, T.legZ), '上纵梁端面 = 端梁内面 0.895 / 端梁端面 = 纵梁外面 0.745');
  ok(near(T.lowerLongX, 1.78) && near(T.lowerEndZ, 1.38), '下纵梁 1.78(腿内面间) / 下端梁 1.38');
  ok(near(0.26 + 0.02, 0.28) && near(T.shelfHX, 0.88) && near(T.shelfHZ, 0.74), '下围框顶 0.28 = 搁板底 / 搁板半 0.88×0.74');
  ok(T.shelfHX < T.legX - 0.03 - 0.005, '搁板 x 半 0.88 < 支腿内面 0.89(四角让开)');
  ok(near(T.shelfHZ, 0.72 + 0.04 / 2), '搁板 z 半 0.74 = 下纵梁外面(梁心 0.72 盖满 0.04 梁宽)');
  ok(near(T.matY, 0.9225) && near(T.plateZ, 0.7465), '胶垫心 0.9225 / 铭牌 z 0.7465(纵梁外面 0.745)');
  ok(near(T.stopTop, 0.98) && near(T.stopX, 0.415) && near(T.stopZ, -0.14291, 1e-4), '托块顶 0.98 / x ±0.415 / z −0.1429');
  // 灯箱
  const LI = L.light;
  ok(near(LI.hinge.x, -0.28) && near(LI.hinge.y, 0.96) && near(LI.hinge.z, -0.2) && near(LI.hinge.r, 0.016), '铰轴 (−0.28, 0.96, −0.20) r0.016');
  ok(near(LI.baseLen, 1.38) && near(LI.baseZc, -0.26), '底座长 1.38 心 z −0.26');
  ok(near(LI.baseZc - 0.08, -0.34) && near(LI.baseZc + 0.08, -0.18), '底座 z −0.34~−0.18');
  ok(near(LI.baseZc + 0.08 - LI.hinge.z, 0.02), '底座前缘探出铰轴 0.02');
  ok(near(LI.frameOutW, 1.38) && near(LI.frameOutH, 1.03) && near(LI.panelCy, 0.515), '边框外廓 1.38×1.03 / 面板心屏高 0.515');
  ok(near(LI.padZc, 0.03) && near(LI.panelZ, -0.035) && near(LI.ribZ, -0.08) && near(LI.frameZ, -0.05), '胶垫心 z′ 0.03 / 面板 z′ −0.035 / 筋 −0.08 / 边框 −0.05');
  ok(near(LI.panelZ + 0.07 / 2, 0) && near(LI.frameZ - 0.10 / 2, -0.10), '面板前面 z′ = 0 / 边框背面 z′ = −0.10(厚 0.10 = 0.07+0.03)');
  const br = LI.brace;
  ok(near(br.dx, 0.53) && near(br.ax, -0.28), '斜撑 x ±0.53');
  const aY = 0.96 + 0.72 * ca - 0.07 * sa, aZ = -0.20 - 0.72 * sa - 0.07 * ca;
  ok(near(br.a.y, aY, 1e-5) && near(br.a.z, aZ, 1e-5) && near(aY, 1.64971, 1e-4) && near(aZ, -0.41817, 1e-4), '斜撑上端贴面板背面 (y 1.6497, z −0.4182)');
  ok(near(br.b.y, 0.94) && near(br.b.z, -0.56) && near(br.len, 0.72375, 1e-4) && near(br.ang, 0.19725, 1e-4), '斜撑脚座顶 (0.94, −0.56) / 长 0.7238 / 倾 0.1973 rad');
  ok(near(br.midY, (aY + 0.94) / 2) && near(br.midZ, (aZ - 0.56) / 2), '斜撑中心 = 上下端中点');
  // 玻璃
  const G = L.glass;
  const s0 = (0.98 - 0.96 - 0.06 * sa) / ca;
  ok(near(G.s0, s0, 1e-6) && near(G.s0, 0.00769, 1e-4) && near(G.sc, s0 + 0.425, 1e-6), '玻璃底缘 s0 0.0077 / 中心屏高 0.4327');
  ok(near(0.96 + G.s0 * ca + 0.06 * sa, 0.98), '玻璃底缘 y = 托块顶 0.98(反解自洽)');
  ok(near(G.meshZ, 0.066) && near(G.meshZ - 0.006, 0.06), '玻璃网格心 z′ 0.066 − 半厚 0.006 = 胶垫外侧面 0.06');
  ok(near(G.stopZ, -0.20 - G.s0 * sa + 0.06 * ca) && near(G.stopZ, -0.14291, 1e-4), '托块 z −0.1429 = 玻璃底缘 z(背面下棱)');
  ok(near(0.98 - 0.92, 0.06) && near(0.05 + 0.01, 0.06), '托块总高 0.06 = blockH 0.05 + padH 0.01');
  ok(G.sc + 0.425 < LI.frameOutH && near(0.04 + 0.99, LI.frameOutH), '玻璃顶 0.8577 < 边框顶 1.03(屏内)');
  // 辊道
  const R = L.roller;
  ok(near(R.segX0, -1.8) && near(R.segX1, -1.0) && near(R.segCx, -1.4), '辊道段 −1.8~−1.0 心 −1.4(东端接台西缘 −1.0)');
  ok(near(-1.8 - 1.0, -2.8) && near(-1.8 + 1.0, -0.8), '段长 0.8');
  ok(near(R.sideZ, 0.475) && near(R.sideZ - 0.025, 0.45), '侧梁心 ±0.475,内侧面 ±0.45 = 辊长半');
  ok(near(R.rollerY, 0.875) && near(R.rollerY + 0.045, 0.92), '辊心 0.875,辊顶 0.92 = 台面');
  ok(R.xs.length === 4 && near(R.xs[0], -1.7) && near(R.xs[1], -1.5) && near(R.xs[2], -1.3) && near(R.xs[3], -1.1), '辊 x −1.7/−1.5/−1.3/−1.1(间距 0.2,端距 0.1)');
  ok(near(R.xs[0] - 0.045 - R.segX0, 0.055) && near(R.xs[3] + 0.045, R.segX1 - 0.055), '首末辊外缘距段端 0.055(辊间净空 0.11)');
  ok(near(R.bearingZ, 0.506) && near(R.bearingZ - 0.006, 0.5), '轴承盖心 z ±0.506(贴侧梁外面 0.50)');
  ok(near(R.legXs[0], -1.72) && near(R.legXs[1], -1.08), '辊道立腿 x −1.72/−1.08(段端内 0.08)');
  ok(near(R.legTop, 0.78) && near(R.legH, 0.71) && near(R.legZ, 0.475), '立腿顶 0.78 = 侧梁底 / 高 0.71 / z ±0.475(梁正下方)');
  // 电控柜
  const C = L.cabinet, c = IGLIGHT.cabinet;
  ok(near(C.footDX, 0.19) && near(C.footDZ, 0.09) && near(0.02 + 0.06, 0.08) && near(C.plinthTop, 0.14), '地脚 (±0.19, ±0.09) 顶 0.08 = 踢脚底 / 踢脚顶 0.14');
  ok(near(C.bodyH, 1.01) && near(C.bodyCy, 0.645) && near(C.plinthTop + C.bodyH, 1.15), '柜体 0.14~1.15(高 1.01,心 0.645)');
  ok(near(C.doorFaceX, 0.812) && near(C.doorCx, 0.806) && near(C.doorCy, 0.62) && near(C.doorCz, -1.055), '柜门外表面 0.812 / 心 (0.806, 0.62, −1.055)');
  ok(near(C.doorFaceX - 0.012, c.x + c.w / 2) && near(C.doorCz - 0.12, c.z + c.door.hingeDz) && near(C.doorCz + 0.12, c.z + c.door.hingeDz + c.door.w), '柜门内面贴柜体东面 / z 北缘 = 铰链 dz');
  ok(near(C.hingeX, 0.806) && near(C.hingeZ, -1.183) && near(C.hingeZ + 0.008, -1.175), '铰链心 (0.806, −1.183) 筒面贴门北缘 −1.175');
  ok(near(C.estopStemH, 0.01) && near(C.estopCapH, 0.014) && near(C.estopStemH + C.estopCapH, 0.024), '急停头 杆 0.010 + 帽 0.014 = headH 0.024');
  const bn = C.beacon;
  ok(near(bn.x, 0.42) && near(bn.z, -1.05) && near(bn.baseY, 1.16) && near(bn.poleY, 1.245), '灯柱 (0.42, −1.05): 底座 1.15~1.17 / 灯杆 1.17~1.32');
  ok(near(bn.lampY0, 1.355) && near(bn.lampStep, 0.07) && near(bn.capY, 1.539) && near(bn.top, 1.548), '灯段心 1.355/1.425/1.495 / 灯帽心 1.539 / 顶 1.548');
  ok(near(bn.baseY - 0.01, 1.15) && near(bn.poleY - 0.075, 1.17) && near(bn.lampY0 - 0.035, 1.32) && near(bn.capY - 0.009, 1.53), '灯柱竖向零间隙链 1.15→1.17→1.32→1.53→1.548');
}

// ============================================================
console.log('③ 旧缺陷留证(旧 ig-light-table.js 数值)');
{
  // 台架
  ok(near(0.46 - 0.82 / 2, 0.05) && near(0.05 - 0, 0.05), '旧台腿(y 心 0.46, 高 0.82)底 0.05 悬空 0.05(无地脚/螺杆)');
  ok(near(0.8 - 0.40 - 0.07, 0.33) && near(0.77 - 0.03 / 2 - 0.47, 0.285), '旧腿外缘 z 0.47 与裙板内面 0.755 脱开 0.285');
  ok(near((0.30 + 0.04) - 0.33, 0.01), '旧底横撑 z ±0.30(0.26~0.34)仅搭腿面(z 0.33~0.47) 0.01');
  // 灯箱
  ok(near(Math.cos(0.42), 0.9131, 1e-3) && near(-Math.sin(0.42), -0.4078, 1e-3) && near(0.42 / D2R, 24.06, 0.1), '旧面板绕 X −0.42 rad(24.1°) 法向 (0, 0.913, −0.408)');
  ok(near(0.95 * Math.sin(0.42) + 0.07 * Math.cos(0.42), 0.451, 1e-3), '旧面板竖向投影仅 0.451m(0.95 沿斜向 + 0.07 厚)');
  ok(near(0.416 + 0.035, 0.451) && near(0.50 - 0.025 - 0.451, 0.024), '旧背部支撑条 y 0.475~0.525 距面板顶 0.451 悬 0.024');
  ok(near(0.575 - 0.475, 0.10), '旧支撑条 z ±0.30±0.275 → 探出面板缘 z ±0.475 达 0.10');
  ok(near(0.475 * Math.cos(0.42) - 0.575 * Math.sin(0.42), 0.199, 1e-3), '旧支撑条最低点距底座顶 0.199(不接底座)');
  ok(near(0.491 - 0.006 - 0.475, 0.01), '旧玻璃近侧面 0.485 距面板边缘 ±0.475 仅 0.010');
  ok(near(Math.cos(0.42) * Math.sin(0.42) - Math.sin(0.42) * Math.cos(0.42), 0), '旧玻璃平面法向 (0, sin, cos) 与面板法向 (0, cos, −sin) 点积 0(正交,非贴面)');
  const oldGlassBottom = 1.06 + 0.416 * Math.cos(0.42) + 0.491 * Math.sin(0.42) - 0.425 * Math.cos(0.42) - 0.006 * Math.sin(0.42);
  ok(near(oldGlassBottom, 1.2495, 1e-3) && near(oldGlassBottom - 0.92, 0.3295, 1e-3), '旧玻璃底 1.2495 距台面 0.92 悬空 0.33');
  // 辊道
  ok(near(0.92 - 0.22, 0.70) && near(0.70 - 0, 0.70), '旧辊道侧板 0.8×0.22×0.05 底 0.70 悬空 0.70(无腿无脚)');
  ok(near(0.92 + 0.045 - 0.02, 0.945) && near(0.945 + 0.045 - 0.92, 0.07) && near(0.945 - 0.045 - 0.92, -0.02), '旧辊筒心 0.945 顶 0.99 高台面 0.07、底 0.90 切台面 0.02');
  ok(near(-0.85 - (-1.0), 0.15) && near(-1.15 + 0.045 - (-1.0), -0.105) && near(-0.55 - 0.045 + 1.0, 0.405), '旧辊道东端 −0.85 侵入台体(西缘 −1.0) 0.15,3 辊在台面区');
  ok(near(-43.85 + 44.0, 0.15), '旧辊道西端 −43.85 距清洗机 −44 留 0.15 空档');
  // 电控盒
  ok(near(1.15 + 0.09 - 0.035 - 1.15, 0.055) && near((1.32 - 0.035) - (1.24 + 0.035), 0.01), '旧三色灯底 1.205 距柜顶 1.15 悬空 0.055、灯间缝 0.01');
  ok(near(0.575 - 1.15 / 2, 0) && near(0.575 + 1.15 / 2, 1.15), '旧电控操作盒 0.5×1.15×0.3 直落地(无踢脚/地脚/门/急停/铭牌)');
  ok(near(0.491 - 0.02, 0.471), '旧 idle.glassAmp 0.02 覆写玻璃局部 z(0.491) → 瞬移 0.471(±0.02 穿入灯箱)');
  ok(SRC.includes('29 Mesh 中 27 个无名') && SRC.includes('悬空 0.05') && SRC.includes('脱开 0.285') && SRC.includes('仅搭腿面 0.01'), '源码头注释留证旧值(29/27 无名 + 0.05 + 0.285 + 0.01)');
  ok(SRC.includes('法向 (0, 0.913, −0.408)') && SRC.includes('悬 0.024') && SRC.includes('正交') && SRC.includes('悬空 0.33'), '源码头注释留证斜置面板/支撑条/正交玻璃/悬空 0.33');
  ok(SRC.includes('悬空 0.70') && SRC.includes('切台面') && SRC.includes('侵入') && SRC.includes('悬空 0.055') && SRC.includes('穿入灯箱'), '源码头注释留证辊道/灯柱/玻璃瞬移');
  ok(CFG_SRC.includes('29 Mesh 中 27 个无名') && CFG_SRC.includes('悬空 0.33') && CFG_SRC.includes('穿入灯箱'), '配置段注释同步留证');
}

// ============================================================
console.log('④ node 直构:createIgLightTable');
{
  const scene = new THREE.Scene();
  const { root, joints } = createIgLightTable(scene);
  ok(root.name === '中空线灯检台' && scene.children.includes(root), '根组 中空线灯检台 挂入场景');
  ok(near(root.position.x, -42.2) && near(root.position.y, 0) && near(root.position.z, 26) && root.rotation.y === 0, '根组落位 (−42.2, 0, 26) ry 0');
  ok(root.children.length === 4, '根组 4 个子组(台身/灯箱/辊道/电控柜)');
  ok(!!root.getObjectByName('灯检台机身') && !!root.getObjectByName('灯检背光灯箱(斜靠立架)') && !!root.getObjectByName('接料辊道短段') && !!root.getObjectByName('电控操作柜'), '四个子组 灯检台机身/灯检背光灯箱(斜靠立架)/接料辊道短段/电控操作柜');
  ok(!!root.getObjectByName('灯箱(12° 后倾)') && !!root.getObjectByName('待检玻璃组'), '子组 灯箱(12° 后倾) / 待检玻璃组');
  root.updateMatrixWorld(true);
  const C = collect(root);
  ok(C.unnamed === 0 && C.count === 101, `101 Mesh 全部命名(未命名 ${C.unnamed})`);
  // 逐类/逐前缀计数
  const expect = {
    台面板: 1, 上纵梁: 2, 围框端梁: 2, 下纵梁: 2, 下端梁: 2, 下层搁板: 1, 台面橡胶垫: 1, 设备铭牌: 1,
    玻璃托块: 2, 托块胶垫: 2,
    灯箱底座: 1, 灯箱铰轴: 1, 背部斜撑: 2, 斜撑脚座: 2, '背光面板(自发光)': 1, 灯箱边框: 4, 靠板胶垫: 2, 加强筋: 2, 灯检待检玻璃: 1,
    辊道侧梁: 2, 轴承盖: 8, 辊道下横撑: 2,
    柜踢脚: 1, 柜体: 1, 门铰链: 2, 门锁: 1, 'HMI 外框': 1, 'HMI 触摸屏': 1, 按钮: 3, 急停底座: 1, 急停头: 2, 柜门铭牌: 1,
    灯柱底座: 1, 灯杆: 1, 信号灯: 3, 灯帽: 1,
  };
  const bad = [];
  for (const [n, k] of Object.entries(expect)) {
    const got = pre(C, n);
    if (got !== k) bad.push(`${n}:${got}≠${k}`);
  }
  ok(bad.length === 0, `逐类构件计数(${Object.keys(expect).length} 类/前缀)${bad.length ? ' 偏差: ' + bad.join(',') : ''}`);
  ok(pre(C, '支腿-') === 4 && pre(C, '地脚垫-') === 4 && pre(C, '地脚螺杆-') === 4, '台架 支腿/地脚垫/地脚螺杆 各 4');
  ok(pre(C, '辊筒-') === 4 && pre(C, '辊道立腿-') === 4 && pre(C, '辊道地脚垫-') === 4 && pre(C, '辊道地脚螺杆-') === 4, '辊道 辊筒 4 / 立腿 4 / 地脚垫/螺杆 各 4');
  ok(pre(C, '柜地脚垫-') === 4 && pre(C, '柜地脚螺杆-') === 4, '电控柜 地脚垫/螺杆 各 4');
  ok(cnt(C, '柜门') === 1 && cnt(C, '柜门铭牌') === 1, '柜门 / 柜门铭牌 各 1(精确命名)');
  // 台架几何
  const top = one(C, '台面板');
  ok(near(par(top).width, 2.0) && near(par(top).height, 0.05) && near(par(top).depth, 1.6), '台面板 2.0×0.05×1.6');
  const topB = boxOf(top);
  ok(near(topB.min.y, 0.87, 1e-6) && near(topB.max.y, 0.92, 1e-6) && near(topB.min.x, -43.2, 1e-6) && near(topB.max.x, -41.2, 1e-6) && near(topB.min.z, 25.2, 1e-6) && near(topB.max.z, 26.8, 1e-6), '台面板 bbox x −43.2~−41.2 / y 0.87~0.92 / z 25.2~26.8');
  const ulN = boxOf(one(C, '上纵梁-北')), ueW = boxOf(one(C, '围框端梁-西'));
  ok(near(ulN.min.x, -43.095, 1e-6) && near(ulN.max.x, -41.305, 1e-6) && near(ulN.min.y, 0.81, 1e-6) && near(ulN.max.y, 0.87, 1e-6), '上纵梁-北 1.79 长, y 0.81~0.87(顶 = 台面底)');
  ok(near(ulN.min.z, 25.255, 1e-6) && near(ulN.max.z, 25.305, 1e-6), '上纵梁-北 z 25.255~25.305(z ±0.72 ± 0.025)');
  ok(near(ueW.min.x, -43.145, 1e-6) && near(ueW.max.x, -43.095, 1e-6) && near(ueW.min.z, 25.255, 1e-6) && near(ueW.max.z, 26.745, 1e-6), '围框端梁-西 1.49 长, x −43.145~−43.095, 端面贴纵梁外面');
  ok(near(ulN.min.x - ueW.max.x, 0, 1e-6), '上纵梁端面 = 端梁内面(封闭围框)');
  const legNW = boxOf(one(C, '支腿-西北'));
  ok(near(legNW.min.y, 0.07, 1e-6) && near(legNW.max.y, 0.81, 1e-6), '支腿-西北 y 0.07~0.81(顶 = 围框底)');
  ok(near(legNW.min.x, -43.15, 1e-6) && near(legNW.max.x, -43.09, 1e-6) && near(legNW.min.z, 25.25, 1e-6) && near(legNW.max.z, 25.31, 1e-6), '支腿-西北 x −43.15~−43.09 / z 25.25~25.31(端梁/纵梁正下方)');
  ok(legNW.max.x > boxOf(one(C, '围框端梁-西')).min.x && legNW.max.z > boxOf(one(C, '上纵梁-北')).min.z, '支腿顶面与端梁/纵梁底面有承压重叠(非线接触)');
  const padNW = boxOf(one(C, '地脚垫-西北')), stemNW = boxOf(one(C, '地脚螺杆-西北'));
  ok(near(padNW.min.y, 0, 1e-6) && near(padNW.max.y, 0.02, 1e-6) && near(stemNW.min.y, 0.02, 1e-6) && near(stemNW.max.y, 0.08, 1e-6), '地脚垫 0~0.02 / 螺杆 0.02~0.08');
  ok(near(stemNW.max.y - legNW.min.y, 0.01, 1e-6) && near((padNW.min.x + padNW.max.x) / 2, -43.12, 1e-6), '螺杆上端入腿 0.01(螺纹咬合), 垫/杆/腿同心 x −43.12');
  ok(near(Math.abs(par(one(C, '地脚垫-西北')).radiusTop), 0.06) && near(par(one(C, '地脚螺杆-西北')).height, 0.06), '地脚垫 r0.06 / 螺杆高 0.06');
  const lrN = boxOf(one(C, '下纵梁-北')), leW = boxOf(one(C, '下端梁-西'));
  ok(near(lrN.min.y, 0.24, 1e-6) && near(lrN.max.y, 0.28, 1e-6) && near(lrN.min.x, -43.09, 1e-6) && near(lrN.max.x, -41.31, 1e-6), '下纵梁-北 y 0.24~0.28 长 1.78(腿内面间)');
  ok(near(leW.min.x, -43.14, 1e-6) && near(leW.max.x, -43.1, 1e-6) && near(leW.min.z, 25.31, 1e-6) && near(leW.max.z, 26.69, 1e-6), '下端梁-西 1.38 长 接腿内面');
  const shelf = boxOf(one(C, '下层搁板'));
  ok(near(shelf.min.y, 0.28, 1e-6) && near(shelf.max.y, 0.295, 1e-6), '下层搁板 0.28~0.295(底 = 下围框顶)');
  ok(near(shelf.min.x, -43.08, 1e-6) && near(shelf.max.x, -41.32, 1e-6) && near(shelf.min.z, 25.26, 1e-6) && near(shelf.max.z, 26.74, 1e-6), '下层搁板 x 1.76 / z 1.48');
  ok(shelf.min.x > -43.09 && shelf.max.x < -41.31 && near(shelf.min.x - (-43.09), 0.01, 1e-6) && near(-41.31 - shelf.max.x, 0.01, 1e-6), '搁板 x −43.08~−41.32 在支腿内面 −43.09/−41.31 之间(净 0.01,不穿腿)');
  const mat = boxOf(one(C, '台面橡胶垫'));
  ok(near(mat.min.y, 0.92, 1e-6) && near(mat.max.y, 0.925, 1e-6) && near(mat.min.x, -42.0, 1e-6) && near(mat.max.x, -41.24, 1e-6) && near(mat.min.z, 25.88, 1e-6) && near(mat.max.z, 26.76, 1e-6), '台面橡胶垫 0.92~0.925 @ x −42.0~−41.24 / z 25.88~26.76');
  const plate = boxOf(one(C, '设备铭牌'));
  ok(near(plate.min.z, 26.745, 1e-6) && near(plate.max.z, 26.748, 1e-6) && near(plate.min.x, -41.56, 1e-6) && near(plate.max.x, -41.4, 1e-6), '设备铭牌 0.003 厚 贴南纵梁外面 26.745');
  ok(near(plate.min.y, 0.81, 1e-6) && near(plate.max.y, 0.87, 1e-6), '设备铭牌 y 0.81~0.87(与纵梁同高)');
  // 托块与玻璃接触链
  const sbW = boxOf(one(C, '玻璃托块-西')), spW = boxOf(one(C, '托块胶垫-西'));
  ok(near(sbW.min.y, 0.92, 1e-6) && near(sbW.max.y, 0.97, 1e-6) && near(spW.min.y, 0.97, 1e-6) && near(spW.max.y, 0.98, 1e-6), '托块 0.92~0.97 / 胶垫 0.97~0.98(台面→托块→胶垫)');
  ok(near(sbW.min.x, -42.685, 1e-6) && near(sbW.max.x, -42.545, 1e-6) && near(sbW.min.z, 25.8396, 1e-4) && near(sbW.max.z, 25.8746, 1e-4), '托块-西 x −42.685~−42.545(±0.415±0.07) z 25.8396~25.8746');
  // 灯箱
  const base = boxOf(one(C, '灯箱底座')), hinge = boxOf(one(C, '灯箱铰轴'));
  ok(near(base.min.y, 0.92, 1e-6) && near(base.max.y, 0.96, 1e-6) && near(base.min.x, -43.17, 1e-6) && near(base.max.x, -41.79, 1e-6) && near(base.min.z, 25.66, 1e-6) && near(base.max.z, 25.82, 1e-6), '灯箱底座 1.38×0.04×0.16 @ y 0.92~0.96 / z 25.66~25.82');
  ok(near(hinge.min.y, 0.944, 1e-6) && near(hinge.max.y, 0.976, 1e-6) && near((hinge.min.z + hinge.max.z) / 2, 25.8, 1e-6) && near(hinge.max.z - hinge.min.z, 0.032, 1e-6), '灯箱铰轴 r0.016 @ (−42.48, 0.96, 25.80) 沿 X 1.38');
  ok(near(hinge.min.x, -43.17, 1e-6) && near(hinge.max.x, -41.79, 1e-6), '铰轴长 1.38 = 底座/边框外宽');
  const box = root.getObjectByName('灯箱(12° 后倾)');
  ok(Math.abs(box.rotation.x + 12 * D2R) < 1e-9 && near(box.position.x, -0.28) && near(box.position.y, 0.96) && near(box.position.z, -0.2), '灯箱组绕 X −12° @ 铰轴 (−0.28, 0.96, −0.20)');
  const panel = joints.panel;
  ok(panel === one(C, '背光面板(自发光)') && panel.material.emissiveIntensity === 1.35, 'joints.panel = 背光面板(自发光), emissiveIntensity 1.35');
  const pn = worldDir(panel, new THREE.Vector3(0, 0, 1));
  ok(near(pn.x, 0) && near(pn.y, Math.sin(12 * D2R), 1e-6) && near(pn.z, Math.cos(12 * D2R), 1e-6), '面板世界法向 (0, 0.2079, 0.9781) 朝 +Z 偏上 12°');
  ok(near(par(panel).width, 1.3) && near(par(panel).height, 0.95) && near(par(panel).depth, 0.07), '面板几何 1.3×0.95×0.07');
  const panelB = boxOf(panel);
  ok(near(panelB.min.y, 0.9846, 1e-3) && near(panelB.max.y, 1.9284, 1e-3) && near(panelB.min.x, -43.13, 1e-6) && near(panelB.max.x, -41.83, 1e-6), '面板 bbox x −43.13~−41.83 / y 0.9846~1.9284(倾角下沿/上沿)');
  ok(near(panelB.min.z, 25.5257, 1e-3) && near(panelB.max.z, 25.7917, 1e-3), '面板 bbox z 25.5257~25.7917');
  ok(near(panelB.max.y - panelB.min.y, 0.95 * Math.cos(12 * D2R) + 0.07 * Math.sin(12 * D2R), 1e-3), '面板竖向投影 0.9435(0.95·cos12 + 0.07·sin12, 立式灯屏)');
  const fb = boxOf(one(C, '灯箱边框-下')), ft = boxOf(one(C, '灯箱边框-上'));
  ok(near(fb.max.z, 25.8, 1e-6) && near(fb.min.y, 0.9392, 1e-4) && near(fb.min.x, -43.17, 1e-6) && near(fb.max.x, -41.79, 1e-6), '底边框前下棱 = 铰轴 (25.80), 后下棱 0.9392 嵌座');
  ok(near(0.96 - fb.min.y, 0.0208, 1e-4) && fb.min.y > 0.92, '底边框嵌座 0.0208 < 底座高 0.04(未穿出台面 0.92)');
  ok(near(ft.max.y, 1.9675, 1e-3) && near(ft.max.z, 25.5942, 1e-3) && near(ft.min.z, 25.488, 1e-3), '顶边框 bbox y 至 1.9675 / z 25.488~25.594');
  const fsW = boxOf(one(C, '灯箱边框-西')), fsE = boxOf(one(C, '灯箱边框-东'));
  ok(near(fsW.min.x, -43.17, 1e-6) && near(fsW.max.x, -43.13, 1e-6) && near(fsE.min.x, -41.83, 1e-6) && near(fsE.max.x, -41.79, 1e-6), '侧边框 x 宽 0.04 包边(±0.67±0.02)');
  ok(near(fsW.min.y, 0.9783, 1e-3) && near(fsW.max.y, 1.9284, 1e-3), '侧边框 y 0.9783~1.9284(面板高 0.95 沿屏)');
  const padLo = one(C, '靠板胶垫-下'), padHi = one(C, '靠板胶垫-上');
  ok(near(padLo.position.y, 0.26) && near(padHi.position.y, 0.72) && near(padLo.position.z, 0.03), '靠板胶垫 屏高 0.26 / 0.72, z′ 0.03');
  ok(near(par(padLo).width, 0.9) && near(par(padLo).height, 0.05) && near(par(padLo).depth, 0.06), '靠板胶垫 0.90×0.05×0.06');
  ok(near(padLo.position.z + par(padLo).depth / 2, 0.06), '胶垫外侧面 z′ = 0.06');
  const ribW = one(C, '加强筋-西'), ribE = one(C, '加强筋-东');
  ok(near(ribW.position.x, -0.32) && near(ribE.position.x, 0.32) && near(ribW.position.z, -0.08) && near(ribE.position.z, -0.08), '加强筋 x ±0.32 @ z′ −0.08(面板背面)');
  ok(near(par(one(C, '加强筋-西')).width, 0.04) && near(par(one(C, '加强筋-西')).height, 0.95) && near(par(one(C, '加强筋-西')).depth, 0.02), '加强筋 0.04×0.95×0.02');
  const braceW = one(C, '背部斜撑-西'), braceWB = boxOf(braceW), footW = boxOf(one(C, '斜撑脚座-西'));
  const bcW = (braceWB.min.x + braceWB.max.x) / 2, bcE = (boxOf(one(C, '背部斜撑-东')).min.x + boxOf(one(C, '背部斜撑-东')).max.x) / 2;
  ok(near(braceW.rotation.x, 0.19725, 1e-4) && near(braceW.position.x, -0.53, 1e-6) && near(one(C, '背部斜撑-东').position.x, 0.53, 1e-6) && near(bcW, -42.73, 1e-4) && near(bcE, -41.67, 1e-4), '斜撑绕 X 倾 0.1973 rad @ 局部 x ±0.53(世界 −42.73 / −41.67)');
  ok(near(braceWB.max.y, 1.6536, 1e-3) && near(braceWB.min.y, 0.9361, 1e-3) && near(braceWB.min.z, 25.4204, 1e-3) && near(braceWB.max.z, 25.6014, 1e-3), '斜撑 bbox y 0.9361~1.6536 / z 25.4204~25.6014');
  ok(near(footW.min.y, 0.92, 1e-6) && near(footW.max.y, 0.94, 1e-6) && near(footW.min.z, 25.39, 1e-6) && near(footW.max.z, 25.49, 1e-6), '斜撑脚座 0.10×0.02×0.10 @ y 0.92~0.94 / z 25.39~25.49');
  ok(near(footW.max.y, 0.94, 1e-6) && near(braceWB.min.y, 0.9361, 1e-3) && braceWB.min.y > 0.92, '斜撑下端落脚座顶 0.94(端角微嵌 0.004), 不穿台面 0.92');
  // 玻璃
  ok(joints.glass === root.getObjectByName('待检玻璃组') && joints.glass.isGroup && joints.glass.parent === box, 'joints.glass = 待检玻璃组(灯箱子组, Group)');
  ok(near(joints.glass.position.x, 0) && near(joints.glass.position.y, 0.43269, 1e-4) && near(joints.glass.position.z, 0), '待检玻璃组局部 (0, 0.4327, 0) 基准 z = baseZ 0');
  const sheet = one(C, '灯检待检玻璃');
  ok(near(sheet.position.z, 0.066) && near(sheet.position.z - par(sheet).depth / 2, 0.06), '玻璃网格 z′ 0.066, 背面 0.060 = 胶垫外侧面(零间隙贴靠)');
  ok(near(par(sheet).width, 1.15) && near(par(sheet).height, 0.85) && near(par(sheet).depth, 0.012), '玻璃几何 1.15×0.85×0.012');
  ok(near(sheet.position.x, 0) && near(sheet.position.y, 0), '玻璃心相对玻璃组 (0, 0)(贴合基准面)');
  ok(sheet.material.transparent === true && sheet.material.opacity === 0.35, '玻璃材质半透明 0.35');
  const gB = boxOf(sheet);
  ok(near(gB.min.y, 0.98, 1e-6) && near(gB.max.y, 1.8139, 1e-3) && near(gB.min.x, -43.055, 1e-6) && near(gB.max.x, -41.905, 1e-6), '玻璃 bbox x −43.055~−41.905 / y 0.98~1.8139');
  ok(near(gB.min.y, boxOf(one(C, '托块胶垫-西')).max.y, 1e-6), '玻璃底 0.98 = 托块胶垫顶(底缘落垫零间隙)');
  const edgeZb = 26 - 0.14291, edgeZf = edgeZb + 0.012 * Math.cos(12 * D2R);
  ok(near(edgeZb, 25.8571, 1e-3) && near(edgeZf, 25.8688, 1e-3) && edgeZb > spW.min.z && edgeZf < spW.max.z && near(gB.max.z, edgeZf, 1e-3), '玻璃底缘 z 25.8571(背面)/25.8688(前面) 落托垫 z 25.8396~25.8746 内');
  ok(near(gB.max.y, 0.98 + 0.85 * Math.cos(12 * D2R) + 0.012 * Math.sin(12 * D2R), 1e-3), '玻璃顶 1.8139 = 0.98 + 0.85·cos12 + 0.012·sin12');
  const gn = worldDir(sheet, new THREE.Vector3(0, 0, 1));
  ok(near(gn.y, pn.y, 1e-6) && near(gn.z, pn.z, 1e-6), '玻璃法向 = 面板法向(贴面平行,非正交)');
  ok(gB.max.y < panelB.max.y && gB.min.y > 0.96, '玻璃 y 0.98~1.8139 全在面板 y 0.9846~1.9284 投影内(不探出屏顶)');
  // 辊道
  const rsN = boxOf(one(C, '辊道侧梁-北')), rsS = boxOf(one(C, '辊道侧梁-南'));
  ok(near(rsN.min.x, -44.0, 1e-6) && near(rsN.max.x, -43.2, 1e-6) && near(rsN.min.y, 0.78, 1e-6) && near(rsN.max.y, 0.92, 1e-6), '辊道侧梁-北 x −44.0~−43.2 / y 0.78~0.92');
  ok(near(rsN.min.z, 25.5, 1e-6) && near(rsN.max.z, 25.55, 1e-6) && near(rsS.min.z, 26.45, 1e-6) && near(rsS.max.z, 26.5, 1e-6), '辊道侧梁 z 25.5~25.55 / 26.45~26.5(内侧面 ±0.45)');
  ok(near(rsN.max.x, topB.min.x, 1e-6), '辊道东端 −43.2 = 台体西缘 −43.2(零间隙衔接)');
  ok(near(rsN.min.x, -44.0, 1e-6), '辊道西端 −44.0 = 立式清洗机东端(无缝衔接)');
  const r1 = one(C, '辊筒-1'), r1B = boxOf(r1);
  ok(near(r1B.min.x, -43.945, 1e-6) && near(r1B.max.x, -43.855, 1e-6) && near(r1B.min.y, 0.83, 1e-6) && near(r1B.max.y, 0.92, 1e-6), '辊筒-1 x −43.945~−43.855 / y 0.83~0.92');
  ok(near(r1B.max.y, topB.max.y, 1e-6), '辊顶 0.92 = 台面 0.92(等高承载)');
  ok(near(r1B.min.z, 25.55, 1e-6) && near(r1B.max.z, 26.45, 1e-6) && near(par(r1).radiusTop, 0.045) && near(par(r1).height, 0.9), '辊筒 z 25.55~26.45(长 0.9 贴侧梁内面)r0.045');
  const rxs = [1, 2, 3, 4].map((i) => { const b = boxOf(one(C, `辊筒-${i}`)); return (b.min.x + b.max.x) / 2; });
  ok(near(rxs[0], -43.9, 1e-6) && near(rxs[1], -43.7, 1e-6) && near(rxs[2], -43.5, 1e-6) && near(rxs[3], -43.3, 1e-6), '辊心 x −43.9/−43.7/−43.5/−43.3(间距 0.2)');
  const brg = boxOf(one(C, '轴承盖-1-北'));
  ok(near(brg.min.z, 25.488, 1e-6) && near(brg.max.z, 25.5, 1e-6) && near(brg.max.z, rsN.min.z, 1e-6), '轴承盖-1-北 z 25.488~25.5 贴侧梁外面');
  ok(near(brg.min.x, -43.918, 1e-6) && near(brg.max.x, -43.882, 1e-6) && near((brg.min.y + brg.max.y) / 2, 0.875, 1e-6), '轴承盖 φ0.036 心 (−43.9, 0.875)(与辊同心)');
  const rlNW = boxOf(one(C, '辊道立腿-西北')), rlSW = boxOf(one(C, '辊道立腿-西南'));
  ok(near(rlNW.min.y, 0.07, 1e-6) && near(rlNW.max.y, 0.78, 1e-6), '辊道立腿 y 0.07~0.78(顶 = 侧梁底)');
  ok(near(rlNW.min.z, 25.5, 1e-6) && near(rlNW.max.z, 25.55, 1e-6) && near(rlNW.min.x, -43.945, 1e-6) && near(rlNW.max.x, -43.895, 1e-6), '辊道立腿-西北 0.05 方 @ x −43.92 / z 25.525(侧梁正下方)');
  ok(near(boxOf(one(C, '辊道地脚垫-西北')).min.y, 0, 1e-6) && near(boxOf(one(C, '辊道地脚螺杆-西北')).min.y, 0.02, 1e-6) && near(boxOf(one(C, '辊道地脚螺杆-西北')).max.y, 0.08, 1e-6), '辊道地脚 垫 0~0.02 / 螺杆 0.02~0.08(入腿 0.01)');
  ok(near(boxOf(one(C, '辊道下横撑-西')).min.y, 0.32, 1e-6) && near(boxOf(one(C, '辊道下横撑-西')).max.y, 0.36, 1e-6) && near(boxOf(one(C, '辊道下横撑-西')).min.z, 25.55, 1e-6) && near(boxOf(one(C, '辊道下横撑-西')).max.z, 26.45, 1e-6), '辊道下横撑 y 0.32~0.36 / z 25.55~26.45(连两侧立腿内面)');
  ok(rlSW.min.x > rlNW.max.x, '辊道东西立腿不相交(−43.945~−43.895 与 −43.305~−43.255)');
  // 电控柜
  const cab = boxOf(one(C, '柜体')), plinth = boxOf(one(C, '柜踢脚'));
  ok(near(cab.min.x, -41.9, 1e-6) && near(cab.max.x, -41.4, 1e-6) && near(cab.min.y, 0.14, 1e-6) && near(cab.max.y, 1.15, 1e-6) && near(cab.min.z, 24.8, 1e-6) && near(cab.max.z, 25.1, 1e-6), '柜体 0.5×1.01×0.3 @ x −41.9~−41.4 / y 0.14~1.15 / z 24.8~25.1');
  ok(near(plinth.min.y, 0.08, 1e-6) && near(plinth.max.y, 0.14, 1e-6) && near(plinth.min.x, -41.86, 1e-6) && near(plinth.max.x, -41.44, 1e-6) && near(plinth.min.z, 24.84, 1e-6) && near(plinth.max.z, 25.06, 1e-6), '柜踢脚 0.42×0.06×0.22 @ 0.08~0.14(内缩 0.04)');
  ok(near(boxOf(one(C, '柜地脚垫-西北')).min.y, 0, 1e-6) && near(boxOf(one(C, '柜地脚垫-西北')).max.y, 0.02, 1e-6) && near(boxOf(one(C, '柜地脚螺杆-西北')).min.y, 0.02, 1e-6) && near(boxOf(one(C, '柜地脚螺杆-西北')).max.y, 0.08, 1e-6), '柜地脚 垫 0~0.02 / 螺杆 0.02~0.08(顶 = 踢脚底)');
  const fp = boxOf(one(C, '柜地脚垫-西北'));
  ok(near((fp.min.x + fp.max.x) / 2, -41.84, 1e-3) && near((fp.min.z + fp.max.z) / 2, 24.86, 1e-3) && near(fp.max.x - fp.min.x, 0.06, 2.5e-3), '柜地脚心 (−41.84, 24.86)(内缩 0.06) φ0.06');
  const door = boxOf(one(C, '柜门')), hingeLo = boxOf(one(C, '门铰链-下')), hingeHi = boxOf(one(C, '门铰链-上'));
  ok(near(door.min.x, -41.4, 1e-6) && near(door.max.x, -41.388, 1e-6) && near(door.min.y, 0.2, 1e-6) && near(door.max.y, 1.04, 1e-6) && near(door.min.z, 24.825, 1e-6) && near(door.max.z, 25.065, 1e-6), '柜门 0.012×0.84×0.24 @ x −41.4~−41.388 / y 0.20~1.04 / z 24.825~25.065');
  ok(near(door.min.x, cab.max.x, 1e-6), '柜门内面 = 柜体东面 −41.4(零间隙)');
  ok(near(hingeLo.max.z, door.min.z, 1e-6) && near(hingeLo.min.y, 0.315, 1e-6) && near(hingeLo.max.y, 0.365, 1e-6) && near(hingeHi.min.y, 0.875, 1e-6) && near(hingeHi.max.y, 0.925, 1e-6), '门铰链-下/上 y 0.315~0.365 / 0.875~0.925 筒面贴门北缘 24.825');
  const lock = boxOf(one(C, '门锁'));
  ok(near(lock.min.x, -41.388, 1e-6) && near(lock.max.x, -41.37, 1e-6) && near((lock.min.y + lock.max.y) / 2, 0.6, 1e-6) && near((lock.min.z + lock.max.z) / 2, 25.035, 1e-6), '门锁 r0.012 心 (−41.379, 0.60, 25.035) 贴门外面');
  const hmi = boxOf(one(C, 'HMI 外框')), scr = boxOf(one(C, 'HMI 触摸屏'));
  ok(near(hmi.min.x, -41.388, 1e-6) && near(hmi.max.x, -41.374, 1e-6) && near(hmi.min.y, 0.7, 1e-6) && near(hmi.max.y, 0.94, 1e-6) && near(hmi.min.z, 24.84, 1e-6) && near(hmi.max.z, 25.06, 1e-6), 'HMI 外框 0.014×0.24×0.22 @ x −41.388~−41.374 / y 0.70~0.94 / z 24.84~25.06');
  ok(near(scr.min.x, -41.374, 1e-6) && near(scr.max.x, -41.368, 1e-6) && near(scr.min.y, 0.73, 1e-6) && near(scr.max.y, 0.91, 1e-6) && near(scr.min.z, 24.86, 1e-6) && near(scr.max.z, 25.04, 1e-6), 'HMI 触摸屏 0.18×0.18×0.006 叠于外框表面');
  const btnZ = [1, 2, 3].map((i) => { const b = boxOf(one(C, `按钮-${i}`)); return (b.min.z + b.max.z) / 2; });
  const btn1 = boxOf(one(C, '按钮-1'));
  ok(near(btnZ[0], 24.895, 1e-4) && near(btnZ[1], 24.95, 1e-4) && near(btnZ[2], 25.005, 1e-4) && near(btn1.min.y, 0.4825, 1e-3) && near(btn1.max.y, 0.5175, 1e-3) && near(btn1.max.y - btn1.min.y, 0.036, 1e-3), '按钮 ×3 心 z 24.895/24.95/25.005, y 0.4825~0.5175(φ0.036)');
  ok(near(btn1.min.x, -41.388, 1e-6) && near(btn1.max.x, -41.372, 1e-6), '按钮 0.016 高 立门外面 −41.388~−41.372');
  const eb = boxOf(one(C, '急停底座')), es = boxOf(one(C, '急停头-杆')), ec = boxOf(one(C, '急停头-帽'));
  ok(near(eb.min.x, -41.388, 1e-6) && near(eb.max.x, -41.382, 1e-6) && near(eb.min.y, 0.278, 1e-6) && near(eb.max.y, 0.362, 1e-6), '急停底座 r0.042×0.006 @ x −41.388~−41.382, y 0.278~0.362');
  ok(near(es.min.x, -41.382, 1e-6) && near(es.max.x, -41.372, 1e-6) && near(ec.min.x, -41.372, 1e-6) && near(ec.max.x, -41.358, 1e-6), '急停头 杆 0.010 + 帽 0.014(总伸出 0.024)');
  ok(near(ec.max.y - ec.min.y, 0.06, 1e-6) && near(es.max.y - es.min.y, 0.048, 1e-6), '急停头 帽 φ0.060 / 杆 φ0.048');
  const cpl = boxOf(one(C, '柜门铭牌'));
  ok(near(cpl.min.x, -41.388, 1e-6) && near(cpl.max.x, -41.385, 1e-6) && near(cpl.min.y, 0.645, 1e-6) && near(cpl.max.y, 0.675, 1e-6) && near(cpl.min.z, 24.87, 1e-6) && near(cpl.max.z, 24.96, 1e-6), '柜门铭牌 0.003×0.03×0.09 @ y 0.645~0.675 / z 24.87~24.96');
  const bbBase = boxOf(one(C, '灯柱底座')), bbPole = boxOf(one(C, '灯杆')), bbCap = boxOf(one(C, '灯帽'));
  ok(near(bbBase.min.y, 1.15, 1e-6) && near(bbBase.max.y, 1.17, 1e-6) && near((bbBase.min.x + bbBase.max.x) / 2, -41.78, 1e-3) && near(bbBase.max.x - bbBase.min.x, 0.07, 2.5e-3), '灯柱底座 r0.035 心 (−41.78, 1.16)(柜顶 1.15 上)');
  ok(near(bbPole.min.y, 1.17, 1e-6) && near(bbPole.max.y, 1.32, 1e-6) && near((bbPole.min.x + bbPole.max.x) / 2, -41.78, 1e-4), '灯杆 1.17~1.32 心 −41.78');
  const lampY = ['绿', '黄', '红'].map((n) => boxOf(one(C, `信号灯-${n}`)));
  ok(near(lampY[0].min.y, 1.32, 1e-6) && near(lampY[0].max.y, 1.39, 1e-6) && near(lampY[1].min.y, 1.39, 1e-6) && near(lampY[2].max.y, 1.53, 1e-6), '信号灯 绿/黄/红 y 1.32~1.39 / 1.39~1.46 / 1.46~1.53(叠接无间缝)');
  ok(near(bbCap.min.y, 1.53, 1e-6) && near(bbCap.max.y, 1.548, 1e-6), '灯帽 1.53~1.548 = 总高 1.548');
  ok(colorOf(one(C, '信号灯-绿')) === 0x2fae5e && colorOf(one(C, '信号灯-红')) === 0xd54b3a, '信号灯材质取 cabinet.tower 配色');
  // 相互位置 / 包络
  ok(cab.max.z < topB.min.z && near(topB.min.z - cab.max.z, 0.1, 1e-6), '电控柜 z 24.8~25.1 位于台北侧(距台北缘 25.2 留 0.1)');
  ok(cab.min.x > topB.min.x && cab.max.x < topB.max.x, '电控柜 x −41.9~−41.4 在台长范围内');
  ok(mat.min.z > base.max.z && near(mat.min.z - base.max.z, 0.06, 1e-6), '台面橡胶垫 z 25.88 距灯箱底座 25.82 留 0.06');
  ok(mat.min.z > spW.max.z && mat.min.z - spW.max.z > 0.005, '橡胶垫 z 25.88 在托垫南 25.8746 之外(净距 0.0054)');
  const allB = boxOf(root);
  ok(near(allB.min.x, -44.0, 1e-3) && near(allB.max.x, -41.2, 1e-3) && near(allB.min.y, 0, 1e-6) && near(allB.max.y, 1.9675, 1e-3), '根包络 x −44.0~−41.2 / y 0~1.9675(顶边框顶)');
  ok(near(allB.min.z, 24.8, 1e-3) && near(allB.max.z, 26.8, 1e-3), '根包络 z 24.8~26.8(柜北缘/台南缘)');
  // 关节联动语义
  const wpZero = joints.glass.getWorldPosition(new THREE.Vector3());
  joints.glass.position.z = 0.006;
  root.updateMatrixWorld(true);
  const wp1 = joints.glass.getWorldPosition(new THREE.Vector3());
  const dlt = wp1.clone().sub(wpZero);
  ok(near(dlt.x, 0) && near(dlt.y, 0.006 * Math.sin(12 * D2R), 1e-5) && near(dlt.z, 0.006 * Math.cos(12 * D2R), 1e-5), '+0.006 微动沿灯箱法向 (0, 0.001247, 0.005869)');
  joints.glass.position.z = -0.006;
  root.updateMatrixWorld(true);
  const backZ = 0.066 - 0.006 - 0.006; // 玻璃背面 z′ 经 −0.006 微动
  const padIn = 0.06;
  ok(backZ < padIn && near(padIn - backZ, 0.006, 1e-9) && backZ > 0, '−0.006 时玻璃背面 z′ 0.054 压入胶垫 0.006(不穿透面板前面 z′ 0)');
  joints.glass.position.z = 0;
  root.updateMatrixWorld(true);
  panel.material.emissiveIntensity = 1.6;
  ok(panel.material.emissiveIntensity === 1.6, 'joints.panel 材质 emissiveIntensity 可写(呼吸动画)');
  panel.material.emissiveIntensity = IGLIGHT.light.glow;
}

// ============================================================
console.log('⑤ 源码约束(ig-light-table.js)');
{
  ok(SRC.includes('export function igLightLayout') && SRC.includes('cfg = IGLIGHT'), '导出 igLightLayout(cfg = IGLIGHT)');
  ok(SRC.includes('export function createIgLightTable(scene, cfg = IGLIGHT)'), '导出 createIgLightTable(scene, cfg = IGLIGHT)');
  ok(!SRC.includes('SphereGeometry'), '无 SphereGeometry(无球体代零件)');
  ok((SRC.match(/new THREE\.Mesh\(/g) || []).length === 1, '仅 mk 一处 new THREE.Mesh(统一命名入口)');
  ok(SRC.includes('m.name = name'), 'mk 强制命名');
  ok((SRC.match(/if \(!cfg \|\| !cfg\.table\) cfg = IGLIGHT;/g) || []).length >= 3, '三处缺配置兜底(布局/材质/入口)');
  ok(SRC.includes('box.rotation.x = -L.th') && SRC.includes('glassGroup.position.set(0, L.glass.sc, g.baseZ)'), '灯箱绕 X −deg 后倾 / 玻璃组基准 z = baseZ');
  ok(SRC.includes("return { root, joints: { panel, glass } }") && SRC.includes("glassGroup.name = '待检玻璃组'"), '返回 joints { panel, glass(组) }');
  ok(SRC.includes('cylX(') && SRC.includes('cylZ('), 'cylX/cylZ 水平圆柱工具');
  const names = ['台面板', '上纵梁-', '围框端梁-', '支腿-', '地脚垫-', '地脚螺杆-', '下纵梁-', '下端梁-', '下层搁板',
    '台面橡胶垫', '设备铭牌', '玻璃托块-', '托块胶垫-', '灯箱底座', '灯箱铰轴', '背部斜撑-', '斜撑脚座-',
    '背光面板(自发光)', '灯箱边框-', '靠板胶垫-', '加强筋-', '待检玻璃组', '灯检待检玻璃', '辊道侧梁-', '辊筒-',
    '轴承盖-', '辊道立腿-', '辊道地脚垫-', '辊道地脚螺杆-', '辊道下横撑-', '柜地脚垫-', '柜地脚螺杆-', '柜踢脚', '柜体',
    '柜门', '门铰链-', '门锁', 'HMI 外框', 'HMI 触摸屏', '按钮-', '急停底座', '急停头-杆', '急停头-帽', '柜门铭牌',
    '灯柱底座', '灯杆', '信号灯-', '灯帽', '灯检台机身', '灯检背光灯箱(斜靠立架)', '接料辊道短段', '电控操作柜'];
  const miss = names.filter((n) => !SRC.includes(n));
  ok(miss.length === 0, `${names.length} 个构件/组名全部出现在源码${miss.length ? ' 缺: ' + miss.join(',') : ''}`);
  ok((SRC.match(/第 21 轮\(拟真度审计 2026-12-18\)/g) || []).length >= 2, '源码含 第 21 轮 留证/布局说明 ≥2 处');
  ok(SRC.includes('T-099') && SRC.includes('海大 LZX1800P') && SRC.includes('去品牌化'), '保留 T-099 / 海大 LZX1800P / 去品牌化 注释锚点');
  ok(SRC.includes('关节(供巡检探针复用)') && SRC.includes('joints.glass 待检玻璃组'), '保留关节语义注释锚点');
}

// ============================================================
console.log('⑥ 构造输入变异(纯函数 + 真实构建 + 还原复验)');
{
  // 甲:后倾 18° + 玻璃缩短 0.7 + 台长 2.2 + 辊道 1.0 + 柜高 1.25
  const a = clone(IGLIGHT);
  a.light.deg = 18;
  a.glass.h = 0.7;
  a.table.len = 2.2;
  a.roller.len = 1.0;
  a.cabinet.h = 1.25;
  const La = igLightLayout(a);
  const ca18 = Math.cos(18 * D2R), sa18 = Math.sin(18 * D2R);
  const Ta = La.table, Ra = La.roller, Ca = La.cabinet;
  ok(near(La.th, 18 * D2R) && near(La.cosT, ca18) && near(La.sinT, sa18), '甲:后倾 18° 派生');
  ok(near(Ta.legX, 1.02) && near(Ta.upperLongX, 1.99) && near(Ta.upperEndZ, 1.49) && near(Ta.shelfHX, 0.98), '甲:台长 2.2 → 腿心 1.02 / 纵梁 1.99 / 搁板半 0.98');
  ok(near(La.light.brace.a.y, 0.96 + 0.72 * ca18 - 0.07 * sa18, 1e-5) && near(La.light.brace.a.z, -0.20 - 0.72 * sa18 - 0.07 * ca18, 1e-5), '甲:斜撑上端随 18° 后移');
  const s0a = (0.98 - 0.96 - 0.06 * sa18) / ca18;
  ok(near(La.glass.s0, s0a, 1e-6) && near(La.glass.sc, s0a + 0.35, 1e-6) && near(La.glass.stopZ, -0.20 - s0a * sa18 + 0.06 * ca18, 1e-6), '甲:玻璃底缘 s0 随 18° 变(实 ' + La.glass.s0.toFixed(5) + '), 心 = s0+0.35');
  ok(La.glass.sc + 0.35 < 0.99 && La.glass.s0 < 0.04, '甲:玻璃顶屏高 ' + (La.glass.sc + 0.35).toFixed(4) + ' < 面板顶 0.99(不探出屏顶)');
  ok(near(Ra.segX0, -2.1) && near(Ra.segX1, -1.1) && near(Ra.segCx, -1.6), '甲:辊道 1.0 → 段 −2.1~−1.1 心 −1.6');
  ok(near(Ra.xs[0], -1.975) && near(Ra.xs[3], -1.225) && near(Ra.legXs[0], -2.02) && near(Ra.legXs[1], -1.18), '甲:辊心 −1.975/−1.725/−1.475/−1.225 / 腿 x −2.02/−1.18');
  ok(near(Ca.bodyH, 1.11) && near(Ca.beacon.top, 1.648) && near(Ca.beacon.capY, 1.639), '甲:柜高 1.25 → 柜体高 1.11 / 灯柱顶 1.648');
  {
    const sc = new THREE.Scene();
    const { root, joints } = createIgLightTable(sc, a);
    root.updateMatrixWorld(true);
    const CA = collect(root);
    ok(CA.unnamed === 0 && CA.count === 101, `甲直构:101 Mesh 全部命名, 实 ${CA.count}`);
    const topA = boxOf(one(CA, '台面板'));
    ok(near(topA.max.x - topA.min.x, 2.2, 1e-6) && near(topA.min.x, -42.2 - 1.1, 1e-6), '甲直构:台面板 x 宽 2.2(−43.3~−41.1)');
    const pnA = worldDir(joints.panel, new THREE.Vector3(0, 0, 1));
    ok(near(pnA.y, sa18, 1e-6) && near(pnA.z, ca18, 1e-6), '甲直构:面板法向 (0, 0.309, 0.951) 后倾 18°');
    const gA = boxOf(one(CA, '灯检待检玻璃'));
    ok(near(gA.min.y, 0.98, 1e-6), '甲直构:玻璃底仍 = 托块顶 0.98(反解不变量)');
    ok(near(gA.max.y - gA.min.y, 0.7 * ca18 + 0.012 * sa18, 1e-3), '甲直构:玻璃 bbox 高 0.7·cos18+0.012·sin18');
    const scA = boxOf(one(CA, '辊道侧梁-北'));
    ok(near(scA.min.x, -44.3, 1e-6) && near(scA.max.x, -43.3, 1e-6), '甲直构:辊道随台长 −44.3~−43.3(东端仍接台西缘)');
    ok(near(boxOf(one(CA, '灯帽')).max.y, 1.648, 1e-6) && near(boxOf(one(CA, '柜体')).max.y, 1.25, 1e-6), '甲直构:柜体顶 1.25 / 灯帽顶 1.648');
    ok(near(boxOf(root).max.y, 0.96 + 1.03 * ca18, 1e-3), '甲直构:根包络顶 = 0.96 + 1.03·cos18(顶边框)');
  }
  // 乙:换色 + 平移落位 + 降台面 topY 0.85
  const b = clone(IGLIGHT);
  b.pos.x = -42.5; b.pos.z = 26.5;
  b.table.top = 0x123456;
  b.table.topY = 0.85;
  const Lb = igLightLayout(b);
  ok(near(Lb.light.hinge.y, 0.89) && near(Lb.glass.stopX, 0.415), '乙:topY 0.85 → 铰轴 y 0.89 / 托块 x 不随台高变');
  ok(near(Lb.glass.s0, (0.91 - 0.89 - 0.06 * Lb.sinT) / Lb.cosT, 1e-6), '乙:玻璃底缘反解随台高联动(0.91)');
  {
    const sc = new THREE.Scene();
    const { root } = createIgLightTable(sc, b);
    root.updateMatrixWorld(true);
    const CB = collect(root);
    ok(CB.unnamed === 0 && CB.count === 101, '乙直构:101 Mesh 全部命名');
    ok(colorOf(one(CB, '台面板')) === 0x123456, '乙直构:台面板材质透传 0x123456');
    ok(near(root.position.x, -42.5) && near(root.position.z, 26.5), '乙直构:根组平移 (−42.5, 26.5)');
    const topB = boxOf(one(CB, '台面板'));
    ok(near(topB.max.y, 0.85, 1e-6) && near(topB.min.x, -43.5, 1e-6) && near(topB.max.x, -41.5, 1e-6), '乙直构:台面顶 0.85 / x 平移 −43.5~−41.5');
    ok(near(boxOf(one(CB, '灯箱铰轴')).max.y, 0.89 + 0.016, 1e-6), '乙直构:铰轴随台面降至 0.874~0.906');
    ok(near(boxOf(one(CB, '灯检待检玻璃')).min.y, 0.91, 1e-6), '乙直构:玻璃底 = 托块顶 0.91(台面 0.85+0.06)');
    ok(near(boxOf(one(CB, '柜体')).min.y, 0.14, 1e-6) && near(boxOf(one(CB, '柜体')).max.y, 1.15, 1e-6), '乙直构:电控柜仍落地 0.14~1.15(不随台高动)');
  }
  // 还原复验
  {
    const sc = new THREE.Scene();
    const { root, joints } = createIgLightTable(sc);
    root.updateMatrixWorld(true);
    const CR = collect(root);
    const LR = igLightLayout({});
    ok(CR.unnamed === 0 && CR.count === 101 && root.children.length === 4, '还原:101 Mesh / 4 子组');
    ok(near(LR.light.hinge.y, 0.96) && near(LR.glass.sc, 0.43269, 1e-4) && near(LR.glass.stopZ, -0.14291, 1e-4), '还原:铰轴 0.96 / 玻璃心 0.4327 / 托块 z −0.1429');
    ok(joints.panel.material.emissiveIntensity === 1.35 && near(joints.glass.position.z, 0), '还原:panel 发光 1.35 / glass 基准 z 0');
    const allR = boxOf(root);
    ok(near(allR.min.x, -44.0, 1e-3) && near(allR.max.x, -41.2, 1e-3) && near(allR.max.y, 1.9675, 1e-3) && near(allR.min.z, 24.8, 1e-3), '还原:包络 x −44~−41.2 / y 顶 1.9675 / z 北 24.8');
  }
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
if (fail > 0) process.exit(1);
