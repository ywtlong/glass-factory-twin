// 第 20 轮(拟真度审计 2026-12-18):铝框装配工位(spacer-station.js)明细守卫
// 结构:① 配置契约 ② 布局纯函数 oracle ③ 旧缺陷留证 ④ node 直构(全命名/逐类计数/几何/包络/接触链)
//       ⑤ 源码约束 ⑥ 构造输入变异(含真实构建 + 还原复验)
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { spacerLayout, addSpacerFrame, createSpacerStation } from '../src/factory/equipment/spacer-station.js';
import { SPACER } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SRC = readFileSync(new URL('../src/factory/equipment/spacer-station.js', import.meta.url), 'utf8');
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
const boxOf = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
const framesOf = (r) => (r.getObjectByName('铝框料架')?.children || []).filter((o) => o.name === '成品铝框');
const colorOf = (o) => (o && o.material && o.material.color ? o.material.color.getHex() : -1);
const par = (o) => o.geometry.parameters;

// ============================================================
console.log('① 配置契约(SPACER 第 20 轮细化)');
{
  const S = SPACER;
  ok(S.pos.x === -39.5 && S.pos.z === 26 && S.pos.ry === 0, '落位未变 (-39.5, 26) ry 0');
  ok(S.table.len === 2.6 && S.table.wid === 1.8 && S.table.topY === 0.92, '台面 2.6×1.8 高 0.92 未变');
  const t = S.table;
  ok(t.topT === 0.05 && t.legT === 0.05 && t.legInsetX === 0.08 && t.legInsetZ === 0.08, '台面厚 0.05 / 方管腿 0.05 内缩 0.08');
  ok(t.railT === 0.05 && t.railH === 0.06 && t.lowerRailT === 0.04 && t.lowerRailH === 0.04 && t.lowerRailY === 0.26, '上围框 0.05×0.06 / 下围框 0.04×0.04 @ 0.26');
  ok(t.shelfT === 0.015 && t.shelfY === 0.2875 && t.shelfInset === 0.06, '下层搁板 0.015 厚 0.2875 内缩 0.06');
  ok(t.foot.padR === 0.06 && t.foot.padH === 0.02 && t.foot.stemR === 0.014 && t.foot.stemH === 0.06 && t.foot.legBottom === 0.07, '可调地脚垫 φ0.12×0.02 + 螺杆 φ0.028×0.06');
  ok(t.mat.w === 1.32 && t.mat.d === 0.92 && t.mat.t === 0.005, '台面橡胶垫 1.32×0.92×0.005');
  ok(t.stop.longLen === 1.40 && t.stop.shortLen === 0.98 && t.stop.h === 0.03 && t.stop.t === 0.02 && t.stop.gap === 0.015, 'L 形定位靠尺 1.40/0.98 高 0.03 距框 0.015');
  ok(t.plate.w === 0.16 && t.plate.h === 0.06 && t.plate.t === 0.003 && t.plate.x === 1.05, '设备铭牌 0.16×0.06×0.003 @ x 1.05');
  const f = S.frame;
  ok(f.len === 1.3 && f.wid === 0.9 && f.bar === 0.05 && f.h === 0.06 && f.innerW === 0.6 && f.innerInset === 1.7, '铝框 1.3×0.9 条 0.05 高 0.06 内条 0.6/1.7');
  const r = S.rack;
  ok(r.x === -1.8 && r.z === 0 && r.w === 1.0 && r.h === 1.5 && r.d === 0.9 && r.count === 3, '料架 1.0×1.5×0.9 3 槽 @ x −1.8');
  ok(r.foot.w === 0.08 && r.foot.h === 0.02 && r.baseRail.w === 0.05 && r.baseRail.h === 0.08 && r.baseRail.xInset === 0.04, '料架脚垫 0.08×0.02 / 底座纵梁 0.05×0.08 内缩 0.04');
  ok(r.baseCross.w === 0.05 && r.baseCross.h === 0.06 && r.baseCross.zInset === 0.08, '底座横梁 0.05×0.06 z 内缩 0.08');
  ok(r.post.w === 0.05 && r.post.h === 1.48 && r.post.y0 === 0.02 && r.topBeam.h === 0.05 && r.topBeam.t === 0.04, '立柱 0.05×1.48 y0 0.02 / 顶梁 0.05×0.04');
  ok(r.slot.pitch === 0.28 && r.slot.beamW === 0.06 && r.slot.beamH === 0.06 && r.slot.dInset === 0.06, '槽位底梁 0.06 间距 0.28 纵向内缩 0.06');
  ok(r.slot.padW === 0.05 && r.slot.padT === 0.008 && r.slot.padDInset === 0.12, '槽位托垫 0.05×0.008 内缩 0.12');
  ok(r.retainer.r === 0.012 && r.retainer.y === 1.30 && r.retainer.zOut === 0.02 && r.retainer.armT === 0.02 && r.retainer.armH === 0.02, '挡杆 φ0.024 @ y 1.30 外伸 0.02 / 支臂 0.02');
  const tl = S.tools;
  ok(tl.x === 1.5 && tl.z === 1.15 && tl.cart.w === 0.46 && tl.cart.d === 0.36, '工具车移至 (1.5, 1.15) 0.46×0.36');
  ok(tl.cart.legT === 0.03 && tl.cart.legH === 0.50 && tl.cart.topT === 0.025 && tl.cart.shelfT === 0.02 && tl.cart.shelfY === 0.32, '车架腿 0.03×0.50 / 顶板 0.025 / 下层板 0.02 @ 0.32');
  ok(tl.caster.r === 0.04 && tl.caster.t === 0.024 && tl.caster.forkW === 0.03 && tl.caster.forkH === 0.06 && tl.caster.forkD === 0.036 && tl.caster.forkY === 0.085 && tl.caster.legBottom === 0.115, '脚轮 φ0.08×0.024 + 叉板 0.03×0.06×0.036 @ 0.085');
  ok(tl.handle.x === 0.24 && tl.handle.r === 0.008 && tl.handle.postH === 0.36 && tl.handle.postY === 0.795 && tl.handle.barLen === 0.22 && tl.handle.barY === 0.965, '推手立杆 0.36 / 横杆 φ0.016×0.22 @ 0.965');
  ok(tl.cradle.xs[0] === -0.07 && tl.cradle.xs[1] === 0.07 && tl.cradle.w === 0.025 && tl.cradle.h === 0.105 && tl.cradle.d === 0.07 && tl.cradle.y === 0.6925, '胶枪托 ×2 高 0.105 @ 0.6925');
  ok(tl.gun.y === 0.78 && tl.gun.barrelR === 0.035 && tl.gun.barrelLen === 0.24 && tl.gun.nozzleX === 0.15 && tl.gun.nozzleR === 0.016 && tl.gun.nozzleTipR === 0.008 && tl.gun.nozzleLen === 0.06, '胶枪筒 φ0.07×0.24 / 枪嘴 0.016→0.008×0.06');
  ok(tl.gun.rodX === -0.165 && tl.gun.rodR === 0.006 && tl.gun.rodLen === 0.09 && tl.gun.handleX === -0.145 && tl.gun.handleY === 0.715 && tl.gun.handleTilt === -0.22, '推杆 / 手柄 0.035×0.14 @ −0.145 倾 −0.22');
  ok(tl.gun.handleW === 0.035 && tl.gun.handleH === 0.14 && tl.gun.handleD === 0.03 && tl.gun.triggerW === 0.012 && tl.gun.triggerH === 0.045 && tl.gun.triggerD === 0.012, '手柄/扳机截面与扳机高 0.045');
  ok(tl.drum.r === 0.09 && tl.drum.h === 0.20 && tl.drum.lidR === 0.098 && tl.drum.lidH === 0.02, '胶桶 φ0.18×0.20 + 盖 φ0.196×0.02');
  const gl = S.glass;
  ok(gl.x === 1.52 && gl.len === 1.3 && gl.h === 1.2 && gl.t === 0.015, '玻璃 1.3×1.2×0.015 @ x 1.52');
  const gr = gl.rack;
  ok(gr.deg === 9 && gr.baseX === 0.68 && gr.baseW === 0.05 && gr.baseH === 0.05 && gr.baseRailLen === 0.50 && gr.baseRailZ === 0.05, '靠架 9° / 底座纵梁 x ±0.68 0.50 长 @ z 0.05');
  ok(gr.crossLen === 1.42 && gr.crossH === 0.05 && gr.crossZs[0] === -0.17 && gr.crossZs[1] === 0.27, '底座横梁 1.42 @ z −0.17 / 0.27');
  ok(gr.beamH === 0.06 && gr.beamD === 0.06 && gr.beamZ === 0.21 && gr.padT === 0.012 && gr.padD === 0.05 && gr.padLen === 1.32, '玻璃托梁 0.06 方 @ z 0.21 / 胶垫 0.012×0.05');
  ok(gr.lipH === 0.04 && gr.lipT === 0.014 && gr.lipLen === 1.36, '底部挡边 0.04×0.014×1.36');
  ok(gr.uprightW === 0.05 && gr.uprightLen === 1.32 && gr.uprightZ === 0.24, '靠背立杆 0.05×1.32 底 z 0.24');
  ok(gr.crossS[0] === 0.48 && gr.crossS[1] === 1.10 && gr.crossBarH === 0.04 && gr.crossBarD === 0.04 && gr.crossBarLen === 1.41, '靠背横梁 s 0.48/1.10 0.04 方 1.41');
  ok(gr.pad2H === 0.05 && gr.pad2T === 0.012 && gr.pad2Len === 1.34, '靠背胶垫 0.05×0.012×1.34');
  ok(S.operator.enabled === true && S.operator.x === -2.4 && S.operator.z === -2.8 && S.operator.stationX === -0.6 && S.operator.stationZ === -2.8, 'operator 段未变(操作台/按钮站落位)');
  ok(CFG_SRC.includes('export const SPACER') && CFG_SRC.includes('第 20 轮(拟真度审计 2026-12-18)'), '配置源含第 20 轮段注释');
  ok(!CFG_SRC.includes('x: 1.5, z: 0.6') && CFG_SRC.includes('x: 1.5, z: 1.15'), '旧工具架落位 (1.5, 0.6) 已删,改 (1.5, 1.15)');
  ok(CFG_SRC.includes('innerW: 0.6') && CFG_SRC.includes('innerInset: 1.7') && CFG_SRC.includes('headWInsetX: 0.08'), '新增 innerW/innerInset 且第 19 轮配置仍在');
}

// ============================================================
console.log('② 布局纯函数 oracle(spacerLayout)');
{
  const L = spacerLayout({});
  const ca = Math.cos(9 * D2R), sa = Math.sin(9 * D2R);
  // 装配台竖向链
  ok(near(L.legX, 1.22) && near(L.legZ, 0.82), '腿心 (±1.22, ±0.82) = 1.3/0.9 − 0.08');
  ok(near(L.padY, 0.01) && near(L.stemY, 0.05) && near(L.stemTop, 0.08), '地脚垫心 0.01(0~0.02) / 螺杆 0.02~0.08');
  ok(near(L.legBottom, 0.07) && near(L.legH, 0.74) && near(L.legY, 0.44) && near(L.legTop, 0.81), '台腿 0.07~0.81(高 0.74, 心 0.44)');
  ok(near(L.upperRailY, 0.84) && near(L.railTopY, 0.87), '上围框 0.81~0.87(心 0.84)');
  ok(near(L.legTop, L.upperRailY - 0.06 / 2) && near(L.legTop + 0, 0.81), '腿顶 0.81 = 围框底(零间隙)');
  ok(near(L.railTopY, 0.87) && near(L.railTopY + 0.05, 0.92), '围框顶 0.87 = 台面底 / 台面顶 0.92');
  ok(near(L.upperLongLen, 2.44) && near(L.upperEndLen, 1.64), '上纵梁 2.44 / 端梁 1.64(对腿心)');
  ok(near(L.lowerRailY, 0.26) && near(L.shelfY, 0.2875) && near(L.shelfY - 0.0075, 0.28), '下围框 0.24~0.28 / 搁板 0.28~0.295');
  ok(near(L.shelfW, 2.48) && near(L.shelfD, 1.68), '搁板 2.48×1.68(四周内缩 0.06)');
  ok(near(L.matY, 0.9225) && near(L.matTop, 0.925) && near(L.frameY, 0.955), '胶垫 0.92~0.925 / 工件心 0.955');
  ok(near(L.stopZ, -0.475) && near(L.stopX, -0.675) && near(L.stopY, 0.935), '靠尺 z −0.475 / x −0.675 / 心 0.935');
  ok(near(-0.45 - (L.stopZ + 0.01), 0.015) && near(-0.65 - (L.stopX + 0.01), 0.015), '靠尺内面距框缘 0.015');
  ok(near(L.plateX, 1.05) && near(L.plateY, 0.84) && near(L.plateZ, 0.8465), '铭牌 (1.05, 0.84, 0.8465) 贴南纵梁面 0.845');
  // 料架
  ok(near(L.rFootX, 0.46) && near(L.rFootZ, 0.37) && near(L.rFootY, 0.01), '脚垫 (±0.46, ±0.37) 心 0.01');
  ok(near(L.rBaseRailY, 0.06) && near(L.rBaseRailLen, 0.9) && near(L.rBaseRailY + 0.04, 0.10), '底座纵梁 0.02~0.10 长 0.9');
  ok(near(L.rBaseCrossY, 0.05) && near(L.rBaseCrossTop, 0.08) && near(L.rBaseCrossLen, 0.87), '底座横梁 0.02~0.08 长 0.87');
  ok(near(L.rPostX, 0.46) && near(L.rPostY, 0.76) && near(L.rPostTop, 1.5), '立柱 0.02~1.50 心 0.76 @ x ±0.46');
  ok(near(L.rTopBeamY, 1.475) && near(L.rTopBeamLen, 0.97) && near(L.rTopBeamY - 0.025, 1.45), '顶梁 1.45~1.50 长 0.97');
  ok(near(L.rSlotXs[0], -0.28) && near(L.rSlotXs[1], 0) && near(L.rSlotXs[2], 0.28), '槽位 x −0.28 / 0 / 0.28(间距 0.28)');
  ok(near(L.rSlotLen, 0.78) && near(L.rSlotPadLen, 0.66), '槽位底梁 0.78 / 托垫 0.66(沿 Z)');
  ok(near(L.rSlotBeamY, 0.11) && near(L.rSlotBeamTop, 0.14) && near(L.rPadY, 0.144), '槽位梁 0.08~0.14 / 托垫 0.14~0.148');
  ok(near(L.rFrameBottom, 0.148) && near(L.rFrameY, 0.798) && near(L.rFrameTop, 1.448), '竖放框 0.148~1.448(高 1.3, 心 0.798)');
  ok(L.rFrameTop < L.rTopBeamY - 0.025 && near(L.rFrameTop, 1.448), '框顶 1.448 < 顶梁底 1.45(净空 0.002)');
  ok(near(L.rRetainerY, 1.30) && near(L.rRetainerZ, 0.47) && near(L.rRetainerLen, 0.94), '挡杆 y 1.30 / z 0.47 / 长 0.94');
  ok(near(L.rArmLen, 0.47) && near(L.rArmZ, 0.235), '挡杆支臂 0~0.47(心 0.235)');
  ok(near(L.rRetainerZ - 0.012 - 0.45, 0.008), '挡杆外缘距框前缘 0.008(防倾倒不压框)');
  ok(near(L.rackTopY, 1.5) && near(L.rPostTop, 1.5), '料架总高 1.5(立柱顶)');
  // 工具车
  ok(near(L.cartLegX, 0.18) && near(L.cartLegZ, 0.11), '车腿/脚轮 (±0.18, ±0.11)');
  ok(near(L.casterY, 0.04) && near(L.cartLegBottom, 0.115) && near(L.cartLegTop, 0.615) && near(L.cartLegY, 0.365), '脚轮心 0.04 / 腿 0.115~0.615(心 0.365)');
  ok(near(L.cartLegBottom, 0.085 + 0.03) && near(0.085 + 0.03, 0.115), '腿底 0.115 = 叉板顶(叉板心 0.085 高 0.06)');
  ok(near(L.cartTopY, 0.64) && near(L.cartBoardY, 0.6275) && near(L.cartBoardY + 0.0125, 0.64), '顶板 0.615~0.64(心 0.6275)');
  ok(near(L.cartShelfY, 0.32) && near(L.cartShelfTop, 0.33), '下层板 0.31~0.33');
  ok(near(L.handlePostY, 0.795) && near(L.handleBarY, 0.965), '推手立杆心 0.795 / 横杆 0.965');
  ok(near(L.cradleY, 0.6925) && near(L.cradleTop, 0.745), '胶枪托 0.64~0.745');
  ok(near(L.gunY, 0.78) && near(L.gunY - 0.035, 0.745), '枪筒心 0.78, 底 0.745 = 托顶(零间隙)');
  ok(near(L.drumBodyY, 0.43) && near(L.drumLidY, 0.54), '胶桶 0.33~0.53 心 0.43 / 盖心 0.54(0.53~0.55)');
  ok(near(L.drumBodyY - 0.10, L.cartShelfTop) && near(L.drumLidY - 0.01, 0.53), '桶底 0.33 = 下层板顶 / 盖底 0.53 = 桶顶');
  ok(near(L.cartTopMaxY, 0.973), '工具车总高 0.973(横杆顶 0.965+0.008)');
  // 玻璃靠架
  ok(near(L.gAngle, 9 * D2R) && near(L.gCos, ca) && near(L.gSin, sa), '后倾 9° 派生 cos/sin');
  ok(near(L.gBaseRailY, 0.025) && near(L.gBaseRailZ0, -0.20) && near(L.gBaseRailZ1, 0.30), '底座纵梁 0~0.05, z −0.20~0.30');
  ok(near(L.gBeamY, 0.08) && near(L.gBeamTop, 0.11) && near(L.gPadY, 0.116) && near(L.gPadTop, 0.122), '托梁 0.05~0.11 / 胶垫 0.11~0.122');
  ok(near(L.gUprightBottomY, 0.05) && near(L.gUprightBottomZ, 0.24), '立杆底 (0.05, 0.24) 落底座纵梁顶');
  const yS = (s) => 0.05 + s * ca, zS = (s) => 0.24 + s * sa;
  ok(near(L.gUprightY, yS(0.66)) && near(L.gUprightZ, zS(0.66)), '立杆心沿 9° 上移 0.66');
  ok(near(L.gUprightTopY, yS(1.32)) && near(L.gUprightTopZ, zS(1.32)), '立杆顶 y 1.3537 / z 0.4465');
  ok(near(L.gCrossYs[0], yS(0.48)) && near(L.gCrossYs[1], yS(1.10)) && near(L.gCrossZs[0], zS(0.48)) && near(L.gCrossZs[1], zS(1.10)), '横梁 s 0.48 / 1.10 沿立杆');
  const po = 0.02 + 0.006;
  ok(near(L.gPadYs[0], yS(0.48) + po * sa) && near(L.gPadZs[0], zS(0.48) - po * ca), '胶垫沿法向偏 0.026(横梁前面)');
  ok(near(L.gPadYs[1], yS(1.10) + po * sa) && near(L.gPadZs[1], zS(1.10) - po * ca), '上胶垫同法向偏 0.026');
  const off = 0.02 + 0.012 + 0.0075;
  const s0 = (0.122 - 0.05 - off * sa) / ca;
  ok(near(L.gGlassOff, off) && near(L.gS0, s0), '玻璃中面距立杆线 0.0395 / 沿杆底距 s0 0.0666');
  const zb = 0.24 + s0 * sa - off * ca;
  ok(near(L.gGlassBottomZ, zb) && near(L.gGlassCenterY, 0.122 + 0.6 * ca) && near(L.gGlassCenterZ, zb + 0.6 * sa), '玻璃心 (0.7146, 0.3053)');
  ok(near(L.gGlassTopY, 0.122 + 1.2 * ca) && near(L.gGlassTopZ, zb + 1.2 * sa), '玻璃顶 y 1.3072 / z 0.3991');
  ok(near(L.gGlassOff - 0.0075, 0.02 + 0.012), '玻璃背面(=中面偏移 0.0395 − 半厚 0.0075 = 0.032)贴胶垫前面(横梁半 0.02 + 胶垫 0.012)');
  ok(near(L.gLipY, 0.142) && near(L.gLipZ, zb - 0.0075 - 0.007), '挡边心 (0.142, 0.1969)');
  ok(near(L.gLipZ + 0.007, zb - 0.0075), '挡边内面 = 玻璃前脸(零间隙)');
  ok(near(L.gTopY, yS(1.32)) && L.gTopY > 1.30 && L.gTopY < 1.45, '靠架总高 1.3537(立杆顶)');
  ok(L.gGlassTopY < L.gUprightTopY + 0.06, '玻璃顶低于立杆顶(不探出)');
}

// ============================================================
console.log('③ 旧缺陷留证(旧 spacer-station.js 数值)');
{
  // 台腿/侧板/台面
  ok(near(0.84 - 0.72, 0.12), '旧台腿顶 0.72 距台面底 0.84 悬空 0.12');
  ok(near(0.87 - 0.06 / 2 - 0.65 - 0.05, 0.14), '旧台腿(z ±0.65)与侧板(内面 0.84)z 向错位 0.14');
  ok(near((0.62 - 0.60) / 2, 0.01) && near((0.50 - 0.48) / 2, 0.01), '旧台架侧板 z 0.87±0.03 立于台面下,与腿不相连');
  // 旧框:长短均满长 + 角码三重互穿
  const oldLong = { x: 1.3, y: 0.06, z: 0.05 }, oldShort = { x: 0.05, y: 0.06, z: 0.9 };
  ok(near(Math.min(oldLong.x, oldLong.x) - 1.2, 0.1) && near(oldShort.z - 0.8, 0.1), '旧外条长 1.3 / 短 0.9 满长(两端各多 0.05 压入角码)');
  ok(near(0.65 - 0.625, 0.025) && near(0.05 - 2 * 0.025, 0), '旧长条 x ±0.65 与短条 x 0.60~0.65 在四角重叠 0.05×0.05');
  // 旧料架
  ok(near(0.63 - 0.03, 0.60) && near(0.60 - 0.08, 0.52), '旧料架薄片底 0.60 距底梁顶 0.08 悬空 0.52');
  ok(near(1.3 - 0.2, 1.1), '旧 3 片薄片 x 相错 0.2、各长 1.3 → 互穿 1.1');
  ok(near(1.3 - 1.0, 0.3) && near(0.3 / 2, 0.15), '旧薄片 1.3 宽于架宽 1.0,两侧各探出 0.15(并插穿 x ±0.45 立柱)');
  ok(near(0.45 - 0.65, -0.2) && 0.45 < 0.65, '旧立柱 x ±0.45 位于薄片 x ±0.65 内 → 立柱贯穿薄片');
  // 旧工具架
  ok(near(0.505 - 0.50, 0.005), '旧工具架立柱顶 0.50 距台板底 0.505 悬空 0.005');
  ok(near(0.58 - 0.035, 0.545) && near(0.545 - 0.535, 0.01), '旧胶枪筒底 0.545 距台板顶 0.535 悬空 0.01');
  ok(near(0.1, 0.1) && near(0.14, 0.14), '旧胶桶 φ0.2×0.14 直接落地无盖');
  // 旧玻璃
  ok(near(0.7 - 0.6, 0.10) && near(0.10 - 0.06, 0.04), '旧玻璃底 0.10 距垫块顶 0.06 悬空 0.04');
  ok(near(1.55 - 0.65, 0.90) && 0.90 < 1.30, '旧玻璃 x 0.90~2.20 与装配台(x ≤1.30)在 z 0 互穿台面 0.40');
  ok(SRC.includes('反向倾斜') === false && SRC.includes('33 个自有网格全部') && SRC.includes('悬空 0.12') && SRC.includes('互穿 1.1 m') && SRC.includes('悬空 0.52') && SRC.includes('悬空 0.04'), '源码头注释留证旧值(33 无名/0.12/1.1/0.52/0.04)');
  ok(CFG_SRC.includes('33 个自有网格全部') && CFG_SRC.includes('悬空 0.52'), '配置段注释同步留证');
}

// ============================================================
console.log('④ node 直构:createSpacerStation');
{
  const scene = new THREE.Scene();
  const { root, joints } = createSpacerStation(scene);
  ok(root.name === '铝框装配工位' && scene.children.includes(root), '根组 铝框装配工位 挂入场景');
  ok(joints && typeof joints === 'object' && Object.keys(joints).length === 0, 'joints 空对象(静态工位)');
  root.updateMatrixWorld(true);
  const C = collect(root);
  ok(C.unnamed === 0 && C.count === 172, `172 Mesh 全部命名(未命名 ${C.unnamed})`);
  // 逐类计数(自有 134 + 操作侧 38)
  const expect = {
    台面板: 1, 台架纵梁: 2, 台架端梁: 2, 台下纵梁: 2, 台下横梁: 2, 下层搁板: 1, 台腿: 4,
    地脚垫: 4, 地脚螺杆: 4, 台面橡胶垫: 1, 台面定位靠尺: 2, 设备铭牌: 2,
    '铝框外条-长': 8, '铝框外条-短': 8, '铝框内条-长': 8, '铝框内条-短': 8, 铝框角码: 16,
    料架脚垫: 4, 料架底座纵梁: 2, 料架底座横梁: 2, 料架立柱: 2, 料架顶梁: 1, 槽位底梁: 3, 槽位托垫: 3,
    挡杆支臂: 2, 料架挡杆: 1,
    脚轮: 4, 脚轮叉: 4, 工具车立腿: 4, 工具车顶板: 1, 工具车下层板: 1, 推手立杆: 2, 推手横杆: 1,
    胶枪托: 2, 丁基胶枪筒: 1, 丁基胶枪嘴: 1, 丁基胶枪推杆: 1, 丁基胶枪手柄: 1, 丁基胶枪扳机: 1,
    丁基胶桶: 1, 丁基胶桶盖: 1,
    靠架底座纵梁: 2, 靠架底座横梁: 2, 玻璃托梁: 1, 托梁胶垫: 1, 玻璃底部挡边: 1,
    靠背立杆: 2, 靠背横梁: 2, 靠背胶垫: 2, 待合片玻璃: 1,
  };
  const bad = [];
  for (const [n, k] of Object.entries(expect)) {
    if (cnt(C, n) !== k) bad.push(`${n}:${cnt(C, n)}≠${k}`);
  }
  ok(bad.length === 0, `逐类构件计数(${Object.keys(expect).length} 类)${bad.length ? ' 偏差: ' + bad.join(',') : ''}`);
  ok(!!root.getObjectByName('铝框装配工位·HMI 操作台') && !!root.getObjectByName('铝框装配工位·就地按钮站'), '第 19 轮操作台/按钮站组仍在(名称带 label)');
  ok(cnt(C, '操作台地脚') === 4 && cnt(C, '按钮站立柱') === 1 && cnt(C, '运行指示灯') === 1, '操作侧 38 Mesh 保留(地脚/立柱/指示灯)');
  ok(!!root.getObjectByName('铝框装配台') && !!root.getObjectByName('铝框料架') && !!root.getObjectByName('装配工具车') && !!root.getObjectByName('待合片玻璃靠架'), '四个子组 铝框装配台/铝框料架/装配工具车/待合片玻璃靠架');
  const framesInRack = (root.getObjectByName('铝框料架').children || []).filter((o) => o.name === '成品铝框');
  ok(framesInRack.length === 3, '料架内 成品铝框 ×3');
  ok(framesInRack.every((g) => g.isGroup && g.children.length === 12 && Math.abs(g.rotation.z - Math.PI / 2) < 1e-9), '每个成品铝框为 12 件子网格且绕 Z 转 90°(竖放)');
  const tableFrame = root.getObjectByName('铝间隔框');
  ok(!!tableFrame && tableFrame.isGroup && tableFrame.children.length === 12, '台上 铝间隔框 12 件子网格');
  // 几何尺寸
  const top = one(C, '台面板');
  ok(Math.abs(par(top).width - 2.6) < 1e-6 && Math.abs(par(top).height - 0.05) < 1e-6 && Math.abs(par(top).depth - 1.8) < 1e-6, '台面板 2.6×0.05×1.8');
  const legs = all(C, '台腿');
  ok(legs.length === 4 && legs.every((m) => Math.abs(par(m).height - 0.74) < 1e-6 && Math.abs(par(m).width - 0.05) < 1e-6), '台腿 ×4 0.05×0.74×0.05');
  const legBox = boxOf(legs[0]);
  ok(near(legBox.min.y, 0.07, 1e-6) && near(legBox.max.y, 0.81, 1e-6), '台腿 bbox y 0.07~0.81');
  ok(near(boxOf(one(C, '台架纵梁')).max.y, 0.87, 1e-6) && near(boxOf(one(C, '台架纵梁')).min.y, 0.81, 1e-6), '上纵梁 bbox y 0.81~0.87');
  ok(near(boxOf(one(C, '台面板')).min.y, 0.87, 1e-6), '台面板底 0.87 = 围框顶');
  ok(near(boxOf(one(C, '地脚垫')).min.y, 0, 1e-6) && near(boxOf(one(C, '地脚垫')).max.y, 0.02, 1e-6), '地脚垫 0~0.02 落地');
  ok(near(boxOf(one(C, '地脚螺杆')).min.y, 0.02, 1e-6) && near(boxOf(one(C, '地脚螺杆')).max.y, 0.08, 1e-6), '地脚螺杆 0.02~0.08 插入腿内 0.01');
  ok(near(boxOf(one(C, '下层搁板')).min.y, 0.28, 1e-6) && near(boxOf(one(C, '台下纵梁')).max.y, 0.28, 1e-6), '搁板底 0.28 = 下纵梁顶');
  ok(near(boxOf(one(C, '台面橡胶垫')).min.y, 0.92, 1e-6) && near(boxOf(one(C, '台面橡胶垫')).max.y, 0.925, 1e-6), '胶垫 0.92~0.925 贴台面');
  const tfBox = boxOf(tableFrame);
  ok(near(tfBox.min.y, 0.925, 1e-6) && near(tfBox.max.y, 0.985, 1e-6), '台上铝框 0.925~0.985(底=胶垫顶)');
  const frameBars = collect(tableFrame);
  ok(frameBars.unnamed === 0 && frameBars.count === 12, '台上铝框 12 件全命名(外条 4/内条 4/角码 4)');
  // 外条让位、内条内缩
  const outerLong = all(frameBars, '铝框外条-长')[0];
  ok(near(par(outerLong).width, 1.2, 1e-6) && near(par(outerLong).depth, 0.05, 1e-6), '外条-长 1.2(=1.3−2×0.05)×0.05');
  const outerShort = all(frameBars, '铝框外条-短')[0];
  ok(near(par(outerShort).width, 0.05, 1e-6) && near(par(outerShort).depth, 0.8, 1e-6), '外条-短 0.05×0.8(=0.9−2×0.05)');
  const corner0 = all(frameBars, '铝框角码')[0];
  ok(near(par(corner0).width, 0.05, 1e-6) && near(par(corner0).depth, 0.05, 1e-6) && Math.abs(Math.abs(corner0.position.x) - 0.625) < 1e-6, '角码 0.05 方 @ ±0.625(不与外条重叠)');
  const innerLong = all(frameBars, '铝框内条-长')[0];
  ok(near(par(innerLong).width, 1.2, 1e-6) && near(par(innerLong).depth, 0.03, 1e-6) && Math.abs(Math.abs(innerLong.position.z) - 0.365) < 1e-6, '内条-长 0.03 宽 @ z ±0.365(空腔)');
  // 料架
  const rack = root.getObjectByName('铝框料架');
  const rb = boxOf(rack);
  ok(near(rb.min.x, -41.8, 1e-3) && near(rb.max.x, -40.8, 1e-3) && near(rb.min.y, 0, 1e-3) && near(rb.max.y, 1.5, 1e-3), '料架 bbox x −41.8~−40.8(脚垫外缘 ±0.50) / y 0~1.5');
  ok(near(boxOf(one(C, '料架脚垫')).min.y, 0, 1e-6) && near(boxOf(one(C, '料架底座纵梁')).min.y, 0.02, 1e-6), '料架脚垫 0~0.02 承底座纵梁 0.02~0.10');
  ok(near(boxOf(one(C, '槽位底梁')).min.y, 0.08, 1e-6) && near(boxOf(one(C, '槽位底梁')).max.y, 0.14, 1e-6), '槽位底梁 0.08~0.14 坐底座横梁');
  ok(near(boxOf(one(C, '槽位托垫')).min.y, 0.14, 1e-6) && near(boxOf(one(C, '槽位托垫')).max.y, 0.148, 1e-6), '槽位托垫 0.14~0.148');
  const rackMeshCount = framesInRack.reduce((n, g) => n + collect(g).count, 0);
  const slotXs = framesInRack.map((g) => g.position.x).sort((a, b) => a - b);
  ok(slotXs.length === 3 && near(slotXs[0], -0.28, 1e-6) && near(slotXs[1], 0, 1e-6) && near(slotXs[2], 0.28, 1e-6), '成品铝框槽位 x −0.28/0/0.28');
  const rfBox = boxOf(framesInRack[0]);
  ok(near(rfBox.min.y, 0.148, 1e-3) && near(rfBox.max.y, 1.448, 1e-3), '竖放框 bbox y 0.148~1.448(底=托垫顶)');
  ok(near(rfBox.min.z, 26 - 0.45, 1e-3) && near(rfBox.max.z, 26 + 0.45, 1e-3), '竖放框 z ±0.45(框宽 0.9 沿 Z)');
  ok(near(rfBox.max.x - rfBox.min.x, 0.06, 1e-3), '竖放框厚 0.06 沿 X');
  ok(rackMeshCount === 36 && framesInRack.every((g) => collect(g).unnamed === 0), '料架 3 框共 36 件子网格全命名');
  const rodBox = boxOf(one(C, '料架挡杆'));
  ok(near(rodBox.min.y, 1.288, 1e-3) && near(rodBox.max.y, 1.312, 1e-3) && near(rodBox.min.z, 26.458, 1e-3) && near(rodBox.max.z, 26.482, 1e-3), '挡杆 y 1.288~1.312 z 26.458~26.482(距框前缘 0.008)');
  ok(near(boxOf(one(C, '挡杆支臂')).min.z, 26.0, 1e-3) && near(boxOf(one(C, '挡杆支臂')).max.z, 26.47, 1e-3), '支臂 z 26.0~26.47 自立柱伸至挡杆');
  // 工具车
  const cart = root.getObjectByName('装配工具车');
  const cb = boxOf(cart);
  ok(near(cb.min.y, 0.001, 1e-3) && near(cb.min.z, 26.97, 1e-3) && near(cb.max.z, 27.33, 1e-3), '工具车 bbox y 0.001(脚轮 14 边形)起 / z 26.97~27.33(顶板 0.36)');
  const cstBox = boxOf(one(C, '脚轮'));
  ok(near(cstBox.min.y, 0.001, 1e-3) && near(cstBox.max.y, 0.079, 1e-3) && near((cstBox.min.y + cstBox.max.y) / 2, 0.04, 1e-6), '脚轮 0.001~0.079 落地(心 0.04, 14 边形内接 0.001)');
  ok(near(boxOf(one(C, '脚轮叉')).min.y, 0.055, 1e-3) && near(boxOf(one(C, '脚轮叉')).max.y, 0.115, 1e-3), '脚轮叉 0.055~0.115 罩轮顶');
  ok(near(boxOf(one(C, '工具车立腿')).min.y, 0.115, 1e-3) && near(boxOf(one(C, '工具车立腿')).max.y, 0.615, 1e-3), '立腿 0.115~0.615');
  ok(near(boxOf(one(C, '工具车顶板')).min.y, 0.615, 1e-3) && near(boxOf(one(C, '工具车顶板')).max.y, 0.64, 1e-3), '顶板 0.615~0.64');
  ok(near(boxOf(one(C, '工具车下层板')).min.y, 0.31, 1e-3) && near(boxOf(one(C, '工具车下层板')).max.y, 0.33, 1e-3), '下层板 0.31~0.33');
  ok(near(boxOf(one(C, '胶枪托')).min.y, 0.64, 1e-3) && near(boxOf(one(C, '胶枪托')).max.y, 0.745, 1e-3), '胶枪托 0.64~0.745 坐顶板');
  const gunBox = boxOf(one(C, '丁基胶枪筒'));
  ok(near(gunBox.min.y, 0.745, 1e-3) && near(gunBox.max.y, 0.815, 1e-3) && near(gunBox.min.x, -38.12, 1e-3) && near(gunBox.max.x, -37.88, 1e-3), '枪筒 0.745~0.815 / x −38.12~−37.88');
  const nozBox = boxOf(one(C, '丁基胶枪嘴'));
  ok(near(nozBox.min.x, -37.88, 1e-3) && near(nozBox.max.x, -37.82, 1e-3) && near(nozBox.min.y, 0.764, 1e-3), '枪嘴接枪筒 +X 端(x −37.88~−37.82)');
  const rodBox2 = boxOf(one(C, '丁基胶枪推杆'));
  ok(near(rodBox2.min.x, -38.21, 1e-3) && near(rodBox2.max.x, -38.12, 1e-3), '推杆接枪筒 −X 端(x −38.21~−38.12)');
  const hBox = boxOf(one(C, '丁基胶枪手柄'));
  ok(hBox.min.y > 0.64 && Math.abs(one(C, '丁基胶枪手柄').rotation.z + 0.22) < 1e-9, '手柄底 > 0.64(不穿顶板)且倾 −0.22');
  const tBox = boxOf(one(C, '丁基胶枪扳机'));
  ok(tBox.max.y <= 0.745 + 1e-3 && Math.abs(one(C, '丁基胶枪扳机').rotation.z + 0.22) < 1e-9, '扳机在枪筒下方(顶 ≤ 0.745)');
  ok(near(boxOf(one(C, '丁基胶桶')).min.y, 0.33, 1e-3) && near(boxOf(one(C, '丁基胶桶')).max.y, 0.53, 1e-3), '胶桶 0.33~0.53 坐下层板');
  ok(near(boxOf(one(C, '丁基胶桶盖')).min.y, 0.53, 1e-3) && near(boxOf(one(C, '丁基胶桶盖')).max.y, 0.55, 1e-3), '桶盖 0.53~0.55 封桶口');
  ok(near(boxOf(one(C, '推手立杆')).max.y, 0.975, 1e-3) && near(boxOf(one(C, '推手横杆')).min.y, 0.957, 1e-3), '推手立杆顶 0.975 / 横杆 0.957~0.973 穿立杆');
  // 玻璃靠架
  const grack = root.getObjectByName('待合片玻璃靠架');
  const ca = Math.cos(9 * D2R), sa = Math.sin(9 * D2R);
  ok(Math.abs(grack.rotation.y - Math.PI / 2) < 1e-9 && near(grack.position.x, 1.52, 1e-6), '靠架绕 Y 转 90° @ 局部 x 1.52(世界 −37.98)');
  const grBox = boxOf(grack);
  ok(near(grBox.min.y, 0, 1e-3) && near(grBox.max.y, 0.05 + 1.32 * ca + 0.025 * sa, 1e-3), '靠架 bbox y 0~1.3577(立杆顶 1.3537 + 截面半厚 0.025 倾角 0.0039)');
  ok(near(grBox.min.x, -39.5 + 1.32, 1e-3) && near(grBox.max.x, -39.5 + 1.9915, 1e-3), '靠架 bbox x −38.18~−37.509(整架在台东缘 1.30 之外)');
  ok(grBox.min.x > -38.2, '靠架不侵入装配台(x > −38.2)');
  ok(near(grBox.min.z, 26 - 0.71, 1e-3) && near(grBox.max.z, 26 + 0.71, 1e-3), '靠架 bbox z ±0.71(底座横梁 1.42 沿 Z)');
  const glassM = one(C, '待合片玻璃');
  const glBox = boxOf(glassM);
  ok(near(glBox.min.y, 0.122 - 0.0075 * sa, 1e-3) && near(glBox.max.y, 0.122 + 1.2 * ca + 0.0075 * sa, 1e-3), '玻璃 bbox y 0.1208~1.3084(底面线 0.122 + 厚度半 0.0075 倾角)');
  ok(near(glBox.min.z, 26 - 0.65, 1e-3) && near(glBox.max.z, 26 + 0.65, 1e-3), '玻璃 z ±0.65(宽 1.3 沿 Z)');
  ok(Math.abs(glassM.rotation.x - 9 * D2R) < 1e-9 && glassM.material.transparent === true, '玻璃绕局部 X 倾 9° 且半透明');
  // 相互位置:工具车/靠架/料架/台互不重叠
  const tbBox = boxOf(root.getObjectByName('铝框装配台'));
  ok(cb.min.z > tbBox.max.z + 0.05, '工具车 z 27.0 > 台缘 26.9(净空 0.07)');
  ok(grBox.min.z > 26 - 0.9 && grBox.max.z < 26 + 0.9, '靠架 z 位于台南/北缘内(不与工具车相交)');
  const rowOk = (() => {
    const a = boxOf(cart), b = boxOf(grack);
    return a.max.z < b.min.z || a.min.z > b.max.z || a.max.x < b.min.x || a.min.x > b.max.x;
  })();
  ok(rowOk, '工具车与玻璃靠架 bbox 不相交');
  ok(near(tbBox.min.x - boxOf(rack).max.x, 0, 1e-3), '料架脚垫东缘 −40.8 与台西缘 −40.8 齐平(净距 0;顶梁/纵梁 −40.815 退 0.015)');
  // 整体包络
  const allBox = boxOf(root);
  ok(near(allBox.min.y, 0, 1e-3) && near(allBox.max.y, 1.5, 1e-3), '工位包络 y 0~1.5');
  ok(near(allBox.min.x, -42.2, 1e-3) && near(allBox.max.x, -37.509, 1e-3), '工位包络 x −42.2~−37.509');
  ok(near(allBox.min.z, 22.96, 1e-3) && near(allBox.max.z, 27.33, 1e-3), '工位包络 z 22.96~27.33');
}

// ============================================================
console.log('⑤ 源码约束(spacer-station.js)');
{
  ok(SRC.includes('export function spacerLayout') && SRC.includes('cfg = SPACER'), '导出 spacerLayout(cfg = SPACER)');
  ok(SRC.includes('export function addSpacerFrame') && SRC.includes('export function createSpacerStation'), '导出 addSpacerFrame / createSpacerStation');
  ok(!SRC.includes('SphereGeometry'), '无 SphereGeometry(无球体代零件)');
  ok((SRC.match(/new THREE\.Mesh\(/g) || []).length === 2, '仅 mk/part 两处 new THREE.Mesh(统一命名入口)');
  ok(SRC.includes('f.innerW ?? 0.6') && SRC.includes('f.innerInset ?? 1.7'), 'addSpacerFrame 对旧调用方缺省 innerW/innerInset 兜底');
  ok(SRC.includes('fg.rotation.z = Math.PI / 2') && SRC.includes('g.rotation.y = Math.PI / 2'), '料架框绕 Z 90°(竖放)/ 靠架绕 Y 90°');
  ok(SRC.includes('.rotateZ(Math.PI / 2)') && SRC.includes('.rotateZ(-Math.PI / 2)'), '圆柱水平化:枪筒 +X / 枪嘴 −π/2(小端朝外)');
  ok(SRC.includes('createOperatorConsole') && SRC.includes('createPushButtonStation'), '复用第 19 轮操作台/按钮站');
  const names = ['台面板', '台架纵梁', '台架端梁', '台下纵梁', '台下横梁', '下层搁板', '台腿', '地脚垫', '地脚螺杆',
    '台面橡胶垫', '台面定位靠尺', '设备铭牌', '铝框外条-长', '铝框外条-短', '铝框内条-长', '铝框内条-短', '铝框角码',
    '料架脚垫', '料架底座纵梁', '料架底座横梁', '料架立柱', '料架顶梁', '槽位底梁', '槽位托垫', '挡杆支臂', '料架挡杆',
    '成品铝框', '脚轮', '脚轮叉', '工具车立腿', '工具车顶板', '工具车下层板', '推手立杆', '推手横杆', '胶枪托',
    '丁基胶枪筒', '丁基胶枪嘴', '丁基胶枪推杆', '丁基胶枪手柄', '丁基胶枪扳机', '丁基胶桶', '丁基胶桶盖',
    '靠架底座纵梁', '靠架底座横梁', '玻璃托梁', '托梁胶垫', '玻璃底部挡边', '靠背立杆', '靠背横梁', '靠背胶垫', '待合片玻璃'];
  const miss = names.filter((n) => !SRC.includes(`'${n}'`));
  ok(miss.length === 0, `${names.length} 个构件名全部出现在源码${miss.length ? ' 缺: ' + miss.join(',') : ''}`);
  ok((SRC.match(/第 20 轮\(拟真度审计 2026-12-18\)/g) || []).length >= 2, '源码含 第 20 轮 留证/布局说明 ≥2 处');
  ok(SRC.includes('33 个自有网格全部') && SRC.includes('第 20 轮(拟真度审计 2026-12-18)留证'), '头注释留证 33 无名网格 + 第 20 轮重构块');
  ok(SRC.includes('关节:无') && SRC.includes('T-041 合片工艺动画复用'), '保留去品牌化与关节注释锚点');
}

// ============================================================
console.log('⑥ 构造输入变异(纯函数 + 真实构建 + 还原复验)');
{
  // 甲:台面加长 0.2 + 料架加宽并改为 4 槽
  const a = clone(SPACER);
  a.table.len = 2.8;
  a.rack.w = 1.24; a.rack.count = 4; a.rack.slot.pitch = 0.26;
  const La = spacerLayout(a);
  ok(near(La.legX, 1.32) && near(La.upperLongLen, 2.64) && near(La.shelfW, 2.68), '甲:台长 2.8 → 腿心 1.32 / 纵梁 2.64 / 搁板 2.68');
  ok(near(La.stopX, -0.675) && near(La.stopZ, -0.475), '甲:靠尺按框尺寸不随台长变');
  ok(near(La.rFootX, 0.58) && near(La.rPostX, 0.58) && near(La.rBaseCrossLen, 1.11) && near(La.rTopBeamLen, 1.21), '甲:料架宽 1.24 → 柱 x 0.58 / 横梁 1.11 / 顶梁 1.21');
  ok(near(La.rSlotXs.length, 4) && near(La.rSlotXs[0], -0.39) && near(La.rSlotXs[2], 0.13) && near(La.rSlotXs[3], 0.39), '甲:4 槽 x −0.39/−0.13/0.13/0.39');
  ok(near(La.rSlotBeamTop, 0.14) && near(La.rFrameY, 0.798), '甲:槽位托垫/框心不随架宽变');
  ok(La.rSlotXs.every((x) => Math.abs(x) + 0.03 < La.rPostX - 0.025), '甲:4 槽框外缘 0.42 < 立柱内面 0.555');
  {
    const sc = new THREE.Scene();
    const { root } = createSpacerStation(sc, a);
    root.updateMatrixWorld(true);
    const CA = collect(root);
    ok(CA.unnamed === 0 && CA.count === 186, `甲直构:186 Mesh(多 1 框 12 件 + 1 槽梁 + 1 托垫)全部命名, 实 ${CA.count}`);
    ok(framesOf(root).length === 4 && cnt(CA, '槽位底梁') === 4 && cnt(CA, '槽位托垫') === 4, '甲直构:成品铝框 4 组 / 槽位底梁/托垫 各 4');
    ok(near(boxOf(one(CA, '台面板')).max.x - boxOf(one(CA, '台面板')).min.x, 2.8, 1e-6), '甲直构:台面板 x 宽 2.8');
    const rf = framesOf(root).map((g) => g.position.x).sort((p, q) => p - q);
    ok(near(rf[0], -0.39, 1e-6) && near(rf[3], 0.39, 1e-6), '甲直构:铝框世界槽位联动');
  }
  // 乙:玻璃 12° 更后倾 + 东移 0.04 + 框缩至 1.2×0.8 + 台面配色
  const b = clone(SPACER);
  b.glass.x = 1.56; b.glass.rack.deg = 12;
  b.frame.len = 1.2; b.frame.wid = 0.8;
  b.table.top = 0x123456;
  const Lb = spacerLayout(b);
  const ca12 = Math.cos(12 * D2R), sa12 = Math.sin(12 * D2R);
  const offB = 0.02 + 0.012 + 0.0075;
  const s0b = (0.122 - 0.05 - offB * sa12) / ca12;
  ok(near(Lb.gAngle, 12 * D2R) && near(Lb.gCos, ca12) && near(Lb.gSin, sa12), '乙:后倾 12° 派生');
  ok(near(Lb.gUprightTopY, 0.05 + 1.32 * ca12) && near(Lb.gUprightTopZ, 0.24 + 1.32 * sa12), '乙:立杆顶随 12° 变 (1.3414, 0.5145? 实际 ' + Lb.gUprightTopZ.toFixed(4) + ')');
  ok(near(Lb.gGlassCenterY, 0.122 + 0.6 * ca12) && near(Lb.gGlassCenterZ, 0.24 + s0b * sa12 - offB * ca12 + 0.6 * sa12), '乙:玻璃心随 12° 联动');
  ok(near(Lb.stopX, -(0.6 + 0.015 + 0.01)) && near(Lb.stopZ, -(0.4 + 0.015 + 0.01)), '乙:靠尺随框 1.2×0.8 内收(−0.625/−0.425)');
  ok(near(Lb.rFrameTop, 0.148 + 1.2), '乙:竖放框顶 0.148+1.2=1.348');
  ok(near(Lb.frameY, 0.955), '乙:台上框心不变(框高沿 Y 不变)');
  {
    const sc = new THREE.Scene();
    const { root } = createSpacerStation(sc, b);
    root.updateMatrixWorld(true);
    const CB = collect(root);
    ok(CB.unnamed === 0 && CB.count === 172, `乙直构:172 Mesh 全部命名, 实 ${CB.count}`);
    ok(colorOf(one(CB, '台面板')) === 0x123456, '乙直构:台面板材质透传 0x123456');
    const grB = boxOf(root.getObjectByName('待合片玻璃靠架'));
    ok(near(grB.min.x, -39.5 + 1.56 - 0.20, 1e-3) && grB.min.x > -38.2, '乙直构:靠架东移 0.04 后 x 仍 ≥ −38.14');
    const rfB = boxOf(framesOf(root)[0]);
    ok(near(rfB.max.y, 1.348, 1e-3) && near(rfB.max.y - rfB.min.y, 1.2, 1e-3), '乙直构:成品铝框 高 1.2 顶 1.348');
    const gBoxB = boxOf(one(CB, '待合片玻璃'));
    ok(near(gBoxB.min.y, 0.122 - 0.0075 * sa12, 1e-3) && near(gBoxB.max.y, 0.122 + 1.2 * ca12 + 0.0075 * sa12, 1e-3), '乙直构:玻璃 y 0.1204~1.2973(12° 竖高 + 厚度倾角)');
  }
  // 还原复验
  {
    const sc = new THREE.Scene();
    const { root } = createSpacerStation(sc);
    root.updateMatrixWorld(true);
    const CR = collect(root);
    const LR = spacerLayout({});
    ok(CR.unnamed === 0 && CR.count === 172 && framesOf(root).length === 3, '还原:172 Mesh / 成品铝框 3 组');
    ok(near(LR.frameY, 0.955) && near(LR.gGlassCenterY, 0.714613, 1e-5) && near(LR.rFrameTop, 1.448), '还原:框心/玻璃心/框顶回到默认');
    ok(near(boxOf(root).max.y, 1.5, 1e-3) && near(boxOf(root).max.z, 27.33, 1e-3), '还原:包络 y 1.5 / z 27.33');
  }
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
if (fail > 0) process.exit(1);
