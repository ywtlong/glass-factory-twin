// 第 23 轮(拟真度审计 2026-12-18):桥式起重机/行车(overhead-crane.js)明细守卫
// 结构:① 配置契约 ② craneLayout 纯函数 oracle ③ 旧缺陷留证 ④ node 直构(全命名/逐类计数/几何/接触链/包络/驱动对位)
//       ⑤ 源码约束 ⑥ 构造输入变异(含真实构建 + 还原复验)
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { craneLayout, craneCycle, createOverheadCrane } from '../src/factory/equipment/overhead-crane.js';
import { CRANE, BUILDING, SITE } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };
const near = (a, b, eps = 1e-5) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SRC = readFileSync(new URL('../src/factory/equipment/overhead-crane.js', import.meta.url), 'utf8');
const CFG_SRC = readFileSync(new URL('../src/config/factory-layout.js', import.meta.url), 'utf8');
const MAIN_SRC = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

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
const colorOf = (o) => (o && o.material && o.material.color ? o.material.color.getHex() : -1);
const par = (o) => o.geometry.parameters;
const bb = (o, x0, x1, y0, y1, z0, z1, eps = 1e-4) => {
  const b = boxOf(o);
  return near(b.min.x, x0, eps) && near(b.max.x, x1, eps) && near(b.min.y, y0, eps)
    && near(b.max.y, y1, eps) && near(b.min.z, z0, eps) && near(b.max.z, z1, eps);
};
// 按名字取「按位置排序后的第 i 个」(同名多件时区分 ±X / ±Z / 端头)
const sortedBy = (c, name, axis = 'x') => all(c, name).slice().sort((a, b) => boxOf(a).min[axis] - boxOf(b).min[axis] || boxOf(a).max[axis] - boxOf(b).max[axis]);
const kMin = (c, name, axis = 'x') => sortedBy(c, name, axis)[0];
const kMax = (c, name, axis = 'x') => { const a = sortedBy(c, name, axis); return a[a.length - 1]; };

// ============================================================
console.log('① 配置契约(CRANE 第 23 轮细化,旧键语义不变)');
{
  const C = CRANE;
  ok(C.enabled === true, '总开关 enabled 未变');
  ok(C.track.z === 19.2 && C.track.inset === 0.8 && C.track.y === 9.6 && C.track.len === 118 && C.track.w === 0.5 && C.track.h === 0.42, '承轨梁 track z 19.2 / inset 0.8 / y 9.6 / len 118 / w 0.5 / h 0.42 未变');
  ok(C.track.flangeT === 0.04 && C.track.webT === 0.14, '工字形承轨梁 翼缘 0.04 / 腹板 0.14');
  ok(C.rail.w === 0.09 && C.rail.h === 0.07, '钢轨 0.09×0.07 未变');
  ok(C.girder.w === 0.34 && C.girder.h === 0.62 && C.girder.gap === 1.8 && C.girder.railW === 0.05 && C.girder.railH === 0.05 && C.girder.railInset === 0.35, '主梁 0.34×0.62 gap 1.8(旧 1.4)+ 小车轨 0.05/0.05 缩进 0.35');
  ok(C.endbeam.w === 0.5 && C.endbeam.h === 0.36 && C.endbeam.bufR === 0.075 && C.endbeam.bufLen === 0.16 && C.endbeam.bufBaseT === 0.02 && C.endbeam.bufBaseH === 0.2, '端梁 0.5×0.36(旧 w0.3)+ 缓冲器 φ0.075×0.16 底座 0.02×0.20');
  ok(C.wheel.r === 0.1 && C.wheel.w === 0.1, '行走轮 r0.1 w0.1(旧 w0.08)');
  const wa = C.wheelAssy;
  ok(wa.flangeR === 0.12 && wa.flangeT === 0.015 && wa.blockW === 0.14 && wa.blockH === 0.2 && wa.blockD === 0.12 && wa.blockGap === 0.01 && wa.blockClear === 0.04, '行走轮组件:轮缘 r0.12/0.015 + 轴承箱 0.14×0.20×0.12 gap 0.01 clear 0.04');
  ok(wa.axleR === 0.03 && wa.axleLen === 0.38 && wa.axleEnd === 0.005 && wa.capR === 0.045 && wa.capT === 0.02, '轮轴 r0.03 长 0.38 入箱 0.005 / 端盖 r0.045×0.02');
  const cb = C.corbel;
  ok(cb.proj === 1.0 && cb.w === 0.6 && cb.h === 0.3 && cb.webH === 1.2 && cb.webT === 0.18 && cb.bottomT === 0.05 && cb.bottomOut === 0.1, '牛腿 w 0.6(旧 1.0)/ 腹板 1.2×0.18 托板 0.3 下翼缘 0.05 外伸 0.1');
  ok(C.travel.x0 === -46 && C.travel.x1 === 34 && C.move.speed === 4.5 && C.hoist.minLen === 2.8 && C.hoist.maxLen === 7.2 && C.hoist.waitF === 0.14, '行程/速度/绳长/低位窗口未变');
  ok(C.trolley.amp === 2.6 && C.trolley.period === 37, '小车微动未变');
  const gm = C.geom;
  ok(gm.hoistBase === -0.55 && gm.ropeTop === -0.5 && gm.ropePad === 0.06 && gm.ropeX === 0.12 && gm.hoistTop === 0.35 && gm.suctionN === 4, 'geom 锚点未变(−0.55 / −0.5 / 0.06 / 0.12 / 0.35 / 4)');
  ok(C.trolleyBaseY === 11.42, '小车安装高度 trolleyBaseY 11.42 = 小车轨道顶 + 车轮 r0.06');
  const c = C.colors;
  ok(c.girder === 0xd99a2b && c.endbeam === 0x2c3542 && c.rail === 0x8a939e && c.rope === 0x1d242c && c.hoist === 0xc8903a && c.suction === 0x3a4a58 && c.pad === 0x16191e, '旧配色 7 项未变');
  ok(c.steel === 0x77808b && c.walkway === 0x4d5866 && c.beacon === 0xff9a3c && c.dial === 0xdfe6ee, '新增配色 钢件/走台/报警灯/表盘');
  const rc = C.railClip, st = C.stop, tg = C.trolleyGeom, hg = C.hoistGeom, sp = C.spreader, wk = C.walkway, su = C.supply;
  ok(rc.len === 0.12 && rc.d === 0.1 && rc.h === 0.035 && rc.step === 2.0 && rc.boltR === 0.02 && rc.boltH === 0.02, '压板 0.12×0.1×0.035 步距 2.0 + 螺栓 r0.02×0.02');
  ok(st.blockL === 0.22 && st.blockH === 0.64 && st.blockW === 0.5 && st.padT === 0.06 && st.padH === 0.28 && st.padW === 0.3, '车挡 0.22×0.64×0.5 + 缓冲垫 0.06×0.28×0.3');
  ok(tg.wheelR === 0.06 && tg.wheelW === 0.07 && tg.flangeR === 0.075 && tg.flangeT === 0.012 && tg.wheelBase === 0.45 && tg.frameT === 0.07 && tg.frameH === 0.24 && tg.frameLen === 1.3 && tg.frameOut === 0.085, '小车车轮 r0.06 w0.07 轮缘 0.075/0.012 轴距 0.45 车架 0.07×0.24×1.3');
  ok(tg.crossZ === 0.5 && tg.crossH === 0.1 && tg.crossT === 0.1 && tg.hangerZ === 0.24 && tg.hangerH === 0.1 && tg.hangerT === 0.08 && tg.baseT === 0.04 && tg.baseD === 0.6 && tg.baseClear === 0.03 && tg.axleR === 0.02 && tg.axleLen === 0.12 && tg.axleDx === 0.02, '横梁/吊挂梁/葫芦底板/减振 0.03/轮轴 0.02×0.12');
  ok(hg.drumR === 0.11 && hg.drumLen === 0.5 && hg.flangeR === 0.13 && hg.flangeT === 0.02 && hg.reducerW === 0.22 && hg.reducerH === 0.3 && hg.reducerD === 0.32, '卷筒 r0.11 长 0.5 端板 r0.13/0.02 减速器 0.22×0.3×0.32');
  ok(hg.motorR === 0.085 && hg.motorLen === 0.22 && hg.termW === 0.1 && hg.termH === 0.05 && hg.termD === 0.1 && hg.brakeR === 0.085 && hg.brakeT === 0.024 && hg.hubR === 0.03 && hg.hubLen === 0.04 && hg.caliperW === 0.05 && hg.caliperH === 0.12 && hg.caliperD === 0.07, '电机 r0.085×0.22 接线盒 0.1×0.05×0.1 制动轮 r0.085×0.024 轮毂 r0.03×0.04 制动器 0.05×0.12×0.07');
  ok(sp.lugW === 0.05 && sp.lugH === 0.1 && sp.lugD === 0.08 && sp.eqLen === 0.6 && sp.eqH === 0.06 && sp.eqD === 0.1 && sp.swivelR === 0.03 && sp.swivelH === 0.08, '吊耳 0.05×0.1×0.08 平衡梁 0.6×0.06×0.1 回转吊轴 r0.03×0.08');
  ok(sp.beamLen === 2.4 && sp.beamH === 0.12 && sp.beamD === 0.14 && sp.cupOffsets[0] === 0.9 && sp.cupOffsets[1] === 0.3 && sp.bossR === 0.0275 && sp.bossH === 0.1, '横担 2.4×0.12×0.14 吸盘 x ±0.9/±0.3 座 r0.0275×0.1');
  ok(sp.tiers.length === 3 && sp.tiers[0][2] === 0.025 && sp.tiers[1][2] === 0.025 && sp.tiers[2][2] === 0.035 && sp.tiers[0][0] === 0.045 && sp.tiers[2][1] === 0.08, '三级波纹吸盘 [顶径, 底径, 高] 0.025+0.025+0.035 = 0.085');
  ok(sp.pumpW === 0.26 && sp.pumpH === 0.14 && sp.pumpD === 0.18 && sp.pumpX === 0.45 && sp.beaconBaseR === 0.04 && sp.beaconBaseH === 0.02 && sp.beaconR === 0.035 && sp.beaconH === 0.05 && sp.beaconCapR === 0.03 && sp.beaconCapH === 0.012, '真空泵箱 0.26×0.14×0.18 @ x0.45 + 报警灯 底座/灯罩/灯帽');
  ok(sp.gaugeR === 0.03 && sp.gaugeT === 0.02 && sp.gaugeX === -0.4 && sp.plateW === 0.16 && sp.plateH === 0.05 && sp.plateT === 0.003, '真空表 r0.03×0.02 @ x−0.4 铭牌 0.16×0.05×0.003');
  ok(wk.w === 0.55 && wk.t === 0.04 && wk.topInset === 0.02 && wk.lenInset === 0.2 && wk.railH === 1.0 && wk.railT === 0.04 && wk.midDy === 0.475 && wk.midT === 0.03 && wk.postW === 0.04 && wk.postStep === 2.5, '走台 0.55×0.04 topInset 0.02 lenInset 0.2 扶手 1.0 中横杆 0.475 立柱 0.04 步距 2.5');
  ok(wk.bracketH === 0.06 && wk.bracketT === 0.06 && wk.bracketStep === 2.5 && wk.bracketEnd === 0.05 && wk.toeH === 0.08 && wk.toeT === 0.015, '托架 0.06 步距 2.5 端 0.05 踢脚 0.08×0.015');
  ok(su.len === 100 && su.cx === -6 && su.stripW === 0.04 && su.stripH === 0.04 && su.stripDy.length === 3 && su.stripDy[0] === 0.56 && su.stripDy[2] === 0.72 && su.bracketStep === 4, '滑触线 长 100 心 −6 三相条 0.04 步距 0.56/0.64/0.72 支架步距 4');
  ok(su.bracketW === 0.06 && su.bracketH === 0.28 && su.bracketD === 0.07 && su.bracketDy === 0.65 && su.armX === 0.35 && su.armW === 0.08 && su.armH === 0.06 && su.armDy === 0.45 && su.headW === 0.1 && su.headH === 0.26 && su.headT === 0.04 && su.headDy === 0.64, '支架 0.06×0.28×0.07 @0.65 集电臂 0.35/0.08/0.06 @0.45 集电头 0.1×0.26×0.04 @0.64');
  ok(CFG_SRC.includes('第 23 轮(拟真度审计 2026-12-18)留证') && CFG_SRC.includes('export const CRANE'), '配置源含第 23 轮段注释');
  ok(CFG_SRC.includes('轮底 9.5 埋入承轨梁') && CFG_SRC.includes('错位 0.098') && CFG_SRC.includes('5 个无名') && CFG_SRC.includes('rotation.z = π/2'), '配置段注释含旧缺陷留证(轮底/错位/无名)');
}

// ============================================================
console.log('② craneLayout 纯函数 oracle');
{
  const L = craneLayout({});
  const colX = [];
  for (let x = -SITE.buildingWidth / 2 + BUILDING.bay; x <= SITE.buildingWidth / 2 - BUILDING.bay + 1e-6; x += BUILDING.bay) colX.push(+x.toFixed(6));
  ok(L.colXs.length === 14 && near(L.colXs[0], -52) && near(L.colXs[13], 52), '谷线钢柱 X 列 14 个(−52…52,bay 8)');
  ok(near(L.colFace, 19.75) && near(L.colD, 0.5), '柱内面 |z| 19.75 / 柱截面 0.5');
  ok(near(L.railTop, 10.09) && near(L.webH, 0.34), '轨顶 10.09 = 9.6+0.42+0.07 / 腹板高 0.34 = 0.42−2×0.04');
  ok(near(L.wheelCy, 10.19) && near(L.wheelCy - L.railTop, 0.1), '行走轮心 10.19,轮底 10.09 = 轨顶零间隙');
  ok(near(L.blockBottom, 10.13) && near(L.blockCy, 10.23) && near(L.blockTop, 10.33), '轴承箱 10.13~10.33(心 10.23)');
  ok(near(L.blockBottom, L.railTop + 0.04), '轴承箱底 = 轨顶 + blockClear 0.04(托住轮轴)');
  ok(near(L.endbeamBottom, 10.33) && near(L.endbeamCy, 10.51) && near(L.endbeamTop, 10.69), '端梁 10.33~10.69(心 10.51)');
  ok(near(L.endbeamBottom, L.blockTop), '端梁底 10.33 = 轴承箱顶(零间隙)');
  ok(near(L.girderBottom, 10.69) && near(L.girderCy, 11.0) && near(L.girderTop, 11.31), '主梁 10.69~11.31(心 11.0)');
  ok(near(L.girderBottom, L.endbeamTop), '主梁底 10.69 = 端梁顶(零间隙)');
  ok(near(L.girderLen, 37.9) && near(L.girderLen / 2, 18.95), '主梁长 37.9 半 18.95 = 端梁内面(track.z − endbeam.w/2)');
  ok(near(L.girderHalf, 0.9) && near(L.endbeamLen, 2.48), '双主梁心 ±0.9 / 端梁长 2.48 = gap + 2×w');
  ok(near(L.wheelZ, 19.2) && near(L.blockZOff, 0.12) && near(L.axleZ0, 0.175), '行走轮心 z 19.2 / 轴承箱心偏 0.12 / 轮轴端 0.175');
  ok(near(L.blockZOff, 0.05 + 0.01 + 0.06) && near(L.axleZ0, 0.12 + 0.06 - 0.005) && near(L.axleZ0 * 2, 0.38 - 0.03), '轴承箱心 = 轮半宽 + gap + 箱半深;轴端入箱 0.005(axleZ0 = axleLen/2 − axleR 0.03)');
  ok(near(L.trolleyRailTop, 11.36) && near(L.trolleyRailLen, 37.2), '小车轨道顶 11.36 / 长 37.2 = 37.9 − 2×0.35');
  ok(near(L.trolleyBaseY, 11.42) && near(L.trolleyFrameBottom, 11.42) && near(L.trolleyFrameTop, 11.66), '小车架 11.42~11.66');
  ok(near(L.trolleyBaseY, L.trolleyRailTop + 0.06) && near(L.trolleyBaseY, CRANE.trolleyBaseY), '小车架底 11.42 = 轨顶 + 车轮 r0.06 = 配置 trolleyBaseY');
  ok(near(L.hangerBottom, 11.32) && near(L.baseBottom, 11.28) && near(L.reducerTop, 11.25) && near(L.reducerBottom, 10.95), '吊挂梁底 11.32 / 底板底 11.28 / 减振垫顶 11.25 / 减速器底 10.95');
  ok(near(L.hangerBottom, 11.42 - 0.1) && near(L.baseBottom, L.hangerBottom - 0.04) && near(L.reducerTop, L.baseBottom - 0.03), '吊挂梁→底板→减振垫 0.03 零间隙链');
  ok(near(L.hoistBase, -0.55) && near(L.ropeTop, -0.5) && near(L.hoistTop, 0.35), '锚点 hoistBase −0.55 / ropeTop −0.5 / hoistTop 0.35');
  ok(near(L.drumCy, -0.39) && near(L.drumCy - 0.11, L.ropeTop), '卷筒心 −0.39,r0.11 底 = ropeTop −0.50(零间隙)');
  ok(near(L.drumZ0, 0.27), '端板心 |z| 0.27 = 0.25 + 0.02');
  ok(near(L.beamTopY, 0.11) && near(L.beamBottomY, -0.01) && near(L.bossBottomY, -0.11), '横担顶 0.11 / 底 −0.01 / 吸盘座底 −0.11');
  ok(near(L.cupHeight, 0.085) && near(L.cupBottomY, -0.195), '三级波纹吸盘总高 0.085 底 −0.195');
  ok(near(L.hoistTop - L.beamTopY, 0.24), '吊耳顶 0.35 − 横担顶 0.11 = 吊耳 0.10 + 平衡梁 0.06 + 回转轴 0.08(零间隙链)');
  ok(near(L.walkwayTop, 10.71) && near(L.walkwayBottom, 10.67) && near(L.handrailTop, 11.71) && near(L.walkwayLen, 37.5), '走台 10.67~10.71 / 扶手顶 11.71 / 长 37.5');
  ok(near(L.walkwayTop, L.girderBottom + 0.02) && near(L.handrailTop - L.walkwayTop, 1.0), '踏板顶 = 主梁底 + topInset 0.02 / 扶手高 1.0');
  ok(L.handrailTop + 0.0 < 11.79 && near(11.79 - L.handrailTop, 0.08), '扶手顶 11.71 < 屋架下弦 11.79(净空 0.08)');
  ok(near(L.supFaceZ, 18.95) && near(L.walkwayCyZ, 18.675), '承轨梁内侧面 18.95 / 踏板心 18.675');
  ok(near(L.walkwayCyZ + 0.275, 18.95) && near(L.walkwayCyZ - 0.275, 18.4), '踏板 z 18.40~18.95(外缘贴承轨梁内面)');
  ok(near(L.supStripZ, 18.86) && near(L.supBracketCy, 10.74) && near(L.supHeadCy, 10.73), '导体条心 18.86 / 支架心 10.74 / 集电头心 10.73');
  ok(L.supStripY.length === 3 && near(L.supStripY[0], 10.65) && near(L.supStripY[1], 10.73) && near(L.supStripY[2], 10.81), '三相导体条 y 10.65/10.73/10.81(轨顶 + 0.56/0.64/0.72)');
  ok(L.clipXs.length === 58 && near(L.clipXs[0], -57) && near(L.clipXs[57], 57), '压板 X 58 位(−57…57 步距 2.0)');
  ok(L.postXs.length === 15 && near(L.postXs[0], -18.7) && near(L.postXs[14], 16.3), '走台支撑 15 位(−18.7…16.3 步距 2.5;北端 18.7 由扶手端收口)');
  ok(L.postXs.every((x) => x >= -L.walkwayLen / 2 && x <= L.walkwayLen / 2), '走台支撑 X 全在踏板长 ±18.75 内');
  ok(L.supXs.length === 24 && near(L.supXs[0], -52) && near(L.supXs[23], 40), '滑触线支架 24 位(−52…40 步距 4)');
  ok(near(L.stopX, 58.89), '车挡块心 x 58.89 = 59 − 0.11');
  ok(near(L.corbelTop, 9.6) && near(L.corbelCy, 9.45) && near(L.corbelBottom, 9.3) && near(L.corbelZ, 19.25), '牛腿 9.30~9.60(心 9.45) 心 z 19.25');
  ok(near(L.corbelTop, CRANE.track.y) && near(L.corbelZ + 0.5, 19.75) && near(L.corbelZ - 0.5, 18.75), '牛腿顶 = 承轨梁底 9.6 / 外缘 19.75 = 柱内面 / 内缘 18.75');
  // craneCycle 契约不变(节拍未破坏)
  const s0 = craneCycle(0, CRANE);
  ok(s0.x === -46 && s0.ropeLen === 7.2 && s0.low === true && s0.phase === 0, 'craneCycle(0) 契约不变(x −46 / ropeLen 7.2 / low true)');
}

// ============================================================
console.log('③ 旧缺陷留证(旧实现在旧坐标系下的数值 + 源码/配置注释留证)');
{
  // ① 旧桥架组 position.y = 9.6(承轨梁底)。轨顶 10.09。行走轮心局部 0 → 世界 9.6,r0.1 底 9.5
  ok(near(9.6 - 0.1, 9.5) && near(10.09 - 9.5, 0.59), '旧行走轮心 9.6,r0.1 → 轮底 9.5 距轨顶 10.09 差 0.59(埋入承轨梁 0.10)');
  ok(near(9.6 - 0.05, 9.55) && near(9.6 + 0.31, 9.91) && near(9.91 - 9.6, 0.31), '旧端梁局部 −0.05~0.31 → 世界 9.55~9.91,与承轨梁 9.6~10.02 互穿 0.31');
  // ② 旧行走轮 rotation.z = π/2(轴向 X,轮面 YZ,滚向 Z);轮宽 0.08 < 轨头 0.09
  ok(0.08 < 0.09 && near(0.09 - 0.08, 0.01), '旧轮宽 0.08 窄于轨头 0.09(差 0.01),无轮缘/轴/轴承箱');
  // ③ 旧牛腿腹板 9.45~10.65:与托板 9.30~9.60 上半重叠 0.15;顶高出轨顶 0.56;托板 1.0 比柱 0.5 每侧悬出 0.25
  ok(near(9.45, 9.6 - 0.3 / 2) && near(10.65, 9.45 + 1.2) && near(10.65 - 9.6, 1.05) && near(10.65 - 10.09, 0.56), '旧腹板 y 9.45~10.65(高 1.2);底落在托板中面 9.45,顶高出轨顶 0.56');
  ok(near(9.6 - 9.45, 0.15) && near(9.6 - 9.3, 0.3), '腹板底 9.45 落在托板 9.30~9.60 中面,与托板上半重叠 0.15');
  ok(near((1.0 - 0.5) / 2, 0.25), '托板宽 1.0 而钢柱截面 0.5,两侧各悬出 0.25');
  // ④ 旧承轨梁单一矩形 0.5×0.42,无压板/车挡/缓冲器/滑触线
  ok(near(0.5 * 0.42, 0.21) && near(9.6 + 0.42, 10.02) && near(10.02 + 0.07, 10.09), '旧承轨梁矩形 0.5×0.42(9.60~10.02),钢轨 10.02~10.09');
  // ⑤ 旧小车车架 Box(2.38,0.14,0.9) 局部 −0.02~0.12 → 世界 10.51~10.65,压入主梁顶 10.53 达 0.02;x ±1.19 超主梁 ±0.87 达 0.32
  ok(near(9.6 + 0.12, 9.72) && near(0.12 - (-0.02), 0.14), '旧小车车架 高 0.14(局部 −0.02~0.12;旧坐标随桥架组 9.6 基准)');
  ok(near(10.53 - 10.51, 0.02), '旧车架底 10.51 压入主梁顶 10.53 达 0.02(旧主梁顶)');
  ok(near(2.38 / 2, 1.19) && near(1.19 - 0.87, 0.32), '旧车架 x ±1.19 超出旧主梁外面 ±0.87 达 0.32');
  // ⑥ 旧葫芦电机顶 10.52 / 卷筒顶 10.54 互穿车架底 10.51 达 0.01/0.03;卷筒 x −0.27~−0.05 → 绳 +0.12 距外缘 0.17 悬空
  ok(near(10.52 - 10.51, 0.01) && near(10.54 - 10.51, 0.03), '旧电机/卷筒顶 10.52/10.54 互穿车架底 10.51 达 0.01/0.03');
  ok(near(0.12 - (-0.05), 0.17), '旧卷筒外缘 x −0.05 → 绳 +0.12 距外缘 0.17 悬空');
  // ⑦ 旧吊具顶仅中央 φ0.044 立杆,双绳 ±0.12 与杆横向错位 0.098;泵箱悬空 0.025;吸盘外伸 0.09
  ok(near(0.12 - 0.022, 0.098) && near(0.044 / 2, 0.022), '旧双绳 ±0.12 与中央 φ0.044 立杆横向错位 0.098');
  ok(near(0.27 - 0.09, 0.18) && near(0.18 - 0.065 - 0.09, 0.025), '旧泵箱 z 0.09~0.27 距横担背 0.065 悬空 0.025');
  ok(near(1.20 - 1.11, 0.09) && near(0.18 / 2, 0.09), '旧吸盘中心在横担端面 ±1.20,φ0.18 盘体外伸 0.09');
  // ⑧ 旧 86 Mesh 中 5 无名
  ok(near(86 - 5, 81), '旧 86 Mesh 中 5 个无名 → 仅 81 个有名字');
  // ⑨ 旧 main.js 公式: botY − ropeTop = (hoistBase − ropeLen + hoistTop) − ropeTop = 0.30 − ropeLen
  const oldSlack = (gm, ropeLen) => gm.hoistBase - ropeLen + gm.hoistTop - gm.ropeTop;
  ok(near(oldSlack(CRANE.geom, CRANE.hoist.minLen), 0.3 - 2.8) && oldSlack(CRANE.geom, CRANE.hoist.minLen) < 0, '旧公式 ropeLen=2.8 → botY−ropeTop = −2.50(负 → 绳被 clamp 成 0.01)');
  ok(oldSlack(CRANE.geom, CRANE.hoist.maxLen) < 0, '旧公式 ropeLen=7.2 → 同样为负(绳恒 1 cm,顶随绳长下沉)');
  // 源码/配置注释留证(逐字匹配)
  ok(SRC.includes('旧实现缺陷留证(逐项实测)') && SRC.includes('轮底 9.5 埋入承轨梁') && SRC.includes('互穿 0.31'), '源码头注释留证 ①(轮底 9.5 / 互穿 0.31)');
  ok(SRC.includes('rotation.z = π/2') && SRC.includes('轮宽 0.08 窄于轨头宽 0.09'), '源码头注释留证 ②(轴向 X / 轮宽 0.08<0.09)');
  ok(SRC.includes('与托板上半重叠 0.15') && SRC.includes('高出轨顶 10.09 达 0.56') && SRC.includes('两侧各悬出 0.25'), '源码头注释留证 ③(重叠 0.15 / 高出 0.56 / 悬出 0.25)');
  ok(SRC.includes('单一矩形截面 0.5×0.42') && SRC.includes('无轨道压板/车挡/缓冲器/滑触线'), '源码头注释留证 ④(非工字形 / 无压板车挡滑触线)');
  ok(SRC.includes('压入主梁顶 10.53 达') && SRC.includes('超出主梁外面 ±0.87 达 0.32'), '源码头注释留证 ⑤(压入 0.02 / 超出 0.32)');
  ok(SRC.includes('互穿车架底 10.51 达 0.01 / 0.03') && SRC.includes('距卷筒外缘 0.17 悬空'), '源码头注释留证 ⑥(电机卷筒互穿 / 绳悬空 0.17)');
  ok(SRC.includes('横向错位 0.098') && SRC.includes('悬空 0.025') && SRC.includes('外伸 0.09'), '源码头注释留证 ⑦(错位 0.098 / 悬空 0.025 / 外伸 0.09)');
  ok(SRC.includes('旧 86 Mesh 中 5 个无名') && SRC.includes('无检修走台/护栏/铭牌'), '源码头注释留证 ⑧(5 无名 / 无走台护栏铭牌)');
  ok(SRC.includes('恒为负') && SRC.includes('绳长被 clamp 成 0.01') && SRC.includes('绳顶随 ropeLen 下沉'), '源码头注释留证 ⑨(旧驱动公式绳长恒 1 cm)');
  ok(CFG_SRC.includes('轮底 9.5 埋入承轨梁') && CFG_SRC.includes('互穿 0.31') && CFG_SRC.includes('0.15') && CFG_SRC.includes('0.32'), '配置注释留证(与源码同源)');
}

// ============================================================
console.log('④ node 直构:createOverheadCrane');
{
  const scene = new THREE.Scene();
  const { root, joints } = createOverheadCrane(scene);
  ok(root.name === '行车承轨梁轨道' && scene.children.includes(root), '根组 行车承轨梁轨道 挂入场景');
  ok(!!joints.carriage && !!joints.trolley && !!joints.hoist && !!joints.ropeL && !!joints.ropeR, 'joints 5 键 carriage/trolley/hoist/ropeL/ropeR 齐备');
  ok(joints.carriage.name === '行车大车桥架' && joints.trolley.name === '行车小车' && joints.hoist.name === '真空吸盘吊具', '关节组命名 桥架/小车/吊具');
  ok(near(joints.carriage.position.y, 10.09), 'carriage 组 y = railTop 10.09(局部原点 = 轨顶)');
  ok(near(joints.trolley.position.y, 1.33) && joints.trolley.parent === joints.carriage, 'trolley 挂 carriage 下,局部 y 1.33(小车架底)');
  ok(joints.hoist.parent === joints.trolley && near(joints.hoist.position.y, -0.55), 'hoist 挂 trolley 下,初始 y −0.55(hoistBase)');
  ok(joints.ropeL.parent === joints.carriage && joints.ropeR.parent === joints.carriage, '绳 ×2 挂 carriage 下(局部原点 = 轨顶)');
  scene.updateMatrixWorld(true);
  const C = collect(scene);
  ok(C.unnamed === 0 && C.count === 598, `598 Mesh 全部命名(未命名 ${C.unnamed})`);
  ok(cnt(C, '钢丝绳-左') === 1 && cnt(C, '钢丝绳-右') === 1, '钢丝绳 左/右 各 1(独立命名)');
  // 逐类计数(全部 66 类,按升序打印偏差)
  const expect = {
    行车牛腿: 28, 行车牛腿腹板: 28, 行车牛腿下翼缘: 28, 行车牛腿加劲肋: 28,
    行车承轨梁: 2, 承轨梁腹板: 2, 承轨梁下翼缘: 2, 轨道钢轨: 2,
    轨道压板: 116, 轨道压板螺栓: 116, 行车车挡: 4, 车挡缓冲垫: 4,
    检修走台踏板: 2, 走台踢脚板: 2, 走台扶手: 2, 走台中横杆: 2, 走台立柱: 30, 走台托架: 30,
    滑触线支架: 48, 滑触线导体条: 6, 滑触线集电臂: 2, 滑触线集电头: 2,
    行走轮: 4, 行走轮缘: 8, 行走轮轴承箱: 8, 行走轮轴: 4, 行走轮端盖: 8, 轴承箱吊板: 8,
    主梁: 2, 小车轨道: 2, 端梁: 2, 端梁缓冲器底座: 4, 端梁缓冲器: 4,
    小车架纵梁: 2, 小车架横梁: 2, 小车车轮: 4, 小车车轮缘: 4, 小车车轮轴: 4, 小车吊挂梁: 2,
    葫芦底板: 1, 葫芦减振垫: 1, 葫芦减速器: 1, 葫芦卷筒: 1, 葫芦卷筒端板: 2,
    葫芦制动轮: 1, 葫芦制动轮毂: 1, 葫芦制动器: 1, 葫芦电机: 1, 葫芦接线盒: 1,
    吊具吊耳: 2, 吊具平衡梁: 1, 吊具回转吊轴: 1, 吸盘横担: 1, 吸盘座: 4,
    '吸盘波纹-1': 4, '吸盘波纹-2': 4, '吸盘波纹-3': 4,
    真空泵箱: 1, 报警灯底座: 1, 报警灯罩: 1, 报警灯帽: 1, 真空表: 1, 设备铭牌: 1,
  };
  const bad = [];
  for (const [n, k] of Object.entries(expect)) { const got = cnt(C, n); if (got !== k) bad.push(`${n}:${got}≠${k}`); }
  ok(bad.length === 0, `逐类计数 ${Object.keys(expect).length} 类${bad.length ? ' 偏差: ' + bad.join(',') : ''}`);
  ok(Object.keys(expect).length === 63, '逐类清单 63 项(与源码命名一一对应)');
  // —— 承轨梁轨道层(静态根组) ——
  ok(bb(kMin(C, '行车牛腿'), -52.3, -51.7, 9.3, 9.6, -19.75, -18.75), '行车牛腿 −X 侧 x −52.3~−51.7 / y 9.30~9.60 / z −19.75~−18.75');
  ok(near(boxOf(kMax(C, '行车牛腿')).max.z, 19.75) && near(boxOf(kMin(C, '行车牛腿')).min.z, -19.75), '牛腿外缘 z = ±19.75 = 谷线钢柱内面');
  ok(bb(kMin(C, '行车牛腿腹板'), -52.24, -51.76, 8.1, 9.3, -19.75, -19.57), '牛腿腹板 x −52.24~−51.76 / y 8.10~9.30 / z −19.75~−19.57');
  ok(bb(kMin(C, '行车牛腿下翼缘'), -52.24, -51.76, 8.05, 8.1, -19.75, -19.47), '牛腿下翼缘 y 8.05~8.10(腹板底)z −19.75~−19.47(前伸 0.10)');
  ok(bb(kMin(C, '行车牛腿加劲肋'), -52.09, -51.91, 8.1, 9.3, -19.57, -19.53), '牛腿加劲肋 x −52.09~−51.91 y 8.10~9.30 z −19.57~−19.53');
  ok(near(boxOf(kMin(C, '行车牛腿腹板')).min.y, boxOf(kMin(C, '行车牛腿下翼缘')).max.y, 1e-6), '腹板底 8.10 = 下翼缘顶(零间隙)');
  ok(near(boxOf(kMin(C, '行车牛腿腹板')).max.y, boxOf(kMin(C, '行车牛腿')).min.y, 1e-6), '腹板顶 9.30 = 托板底(零间隙)');
  ok(near(boxOf(kMin(C, '行车牛腿')).max.y, 9.6, 1e-6), '牛腿托板顶 9.60 = 承轨梁底');
  const ws = (c, n) => kMin(c, n);
  ok(bb(ws(C, '行车承轨梁'), -59, 59, 9.98, 10.02, -19.45, -18.95), '承轨梁上翼缘(行车承轨梁)x −59~59 / y 9.98~10.02 / z −19.45~−18.95');
  ok(bb(ws(C, '承轨梁腹板'), -59, 59, 9.64, 9.98, -19.27, -19.13), '承轨梁腹板 y 9.64~9.98 / z −19.27~−19.13');
  ok(bb(ws(C, '承轨梁下翼缘'), -59, 59, 9.6, 9.64, -19.45, -18.95), '承轨梁下翼缘 y 9.60~9.64');
  ok(near(boxOf(kMin(C, '行车承轨梁')).min.y, boxOf(kMin(C, '承轨梁腹板')).max.y, 1e-6) && near(boxOf(kMin(C, '承轨梁腹板')).min.y, boxOf(kMin(C, '承轨梁下翼缘')).max.y, 1e-6), '工字形三段 上翼缘→腹板→下翼缘 零间隙叠接');
  ok(bb(ws(C, '轨道钢轨'), -59, 59, 10.02, 10.09, -19.245, -19.155), '轨道钢轨 y 10.02~10.09 / z −19.245~−19.155(轨头宽 0.09)');
  ok(near(boxOf(kMin(C, '轨道钢轨')).min.y, boxOf(kMin(C, '行车承轨梁')).max.y, 1e-6), '钢轨底 10.02 = 承轨梁顶(零间隙)');
  ok(bb(ws(C, '轨道压板'), -57.06, -56.94, 10.015, 10.05, -19.155, -19.055), '轨道压板 x 心 −57 / y 10.015~10.05 / z −19.155~−19.055');
  ok(near(colorOf(one(C, '轨道压板')), 0x77808b) && near(colorOf(one(C, '轨道压板螺栓')), 0x77808b), '压板/螺栓 钢件色 0x77808b');
  ok(bb(ws(C, '轨道压板螺栓'), -57.0173, -56.9827, 10.05, 10.07, -19.125, -19.085, 2e-3), '压板螺栓 x −57.017~−56.983 / y 10.05~10.07(坐在压板顶)z −19.125~−19.085');
  ok(near(boxOf(kMin(C, '轨道压板螺栓')).min.y, boxOf(kMin(C, '轨道压板')).max.y, 1e-6), '螺栓底 10.05 = 压板顶');
  // 压板左右交替:偶数位在南(z=−19.105)奇数位在北(z=−19.105 镜像)
  const clips = all(C, '轨道压板').filter((m) => m.position.x === -57);
  ok(clips.length === 2 && clips.some((m) => m.position.z > 0) && clips.some((m) => m.position.z < 0), '压板每 X 位左右各 1(交替分布)');
  ok(all(C, '轨道压板').every((m) => Math.abs(Math.abs(m.position.z) - 19.105) < 1e-6 || Math.abs(Math.abs(m.position.z) - 19.295) < 1e-6), '压板 |z| ∈ {19.105, 19.295}(轨头两侧,每侧两条各贴一边)');
  ok(bb(ws(C, '行车车挡'), -59, -58.78, 9.52, 10.16, -19.45, -18.95), '行车车挡 −X 端 x −59~−58.78 / y 9.52~10.16 / z −19.45~−18.95');
  ok(bb(ws(C, '车挡缓冲垫'), -59.06, -59, 9.88, 10.16, -19.35, -19.05), '车挡缓冲垫 x −59.06~−59 / y 9.88~10.16 / z −19.35~−19.05');
  ok(near(boxOf(kMin(C, '车挡缓冲垫')).max.x, boxOf(kMin(C, '行车车挡')).min.x, 1e-6), '缓冲垫内面 = 车挡块端面(零间隙)');
  ok(near(colorOf(one(C, '行车车挡')), 0xd99a2b) && near(colorOf(one(C, '车挡缓冲垫')), 0x16191e), '车挡橙黄 0xd99a2b / 缓冲垫黑 0x16191e');
  // 走台
  ok(bb(ws(C, '检修走台踏板'), -18.75, 18.75, 10.67, 10.71, -18.95, -18.4), '检修走台踏板 x −18.75~18.75 / y 10.67~10.71 / z −18.95~−18.40');
  ok(near(boxOf(kMin(C, '检修走台踏板')).max.z, 18.95, 1e-6) || near(Math.abs(boxOf(kMin(C, '检修走台踏板')).min.z), 18.95, 1e-6), '踏板外缘 z = ±18.95 = 承轨梁内侧面');
  ok(bb(ws(C, '走台踢脚板'), -18.75, 18.75, 10.71, 10.79, -18.415, -18.4), '走台踢脚板 y 10.71~10.79 / z −18.415~−18.40');
  ok(bb(ws(C, '走台扶手'), -18.75, 18.75, 11.67, 11.71, -18.44, -18.4), '走台扶手 y 11.67~11.71 / z −18.44~−18.40');
  ok(bb(ws(C, '走台中横杆'), -18.75, 18.75, 11.17, 11.2, -18.435, -18.405), '走台中横杆 y 11.17~11.20');
  ok(bb(ws(C, '走台立柱'), -18.72, -18.68, 10.71, 11.67, -18.44, -18.4), '走台立柱 x −18.72~−18.68 / y 10.71~11.67 / z −18.44~−18.40');
  ok(bb(ws(C, '走台托架'), -18.73, -18.67, 10.61, 10.67, -18.84, -18.4), '走台托架 x −18.73~−18.67 / y 10.61~10.67 / z −18.84~−18.40');
  ok(near(boxOf(kMin(C, '检修走台踏板')).max.y, boxOf(kMin(C, '走台立柱')).min.y, 1e-6), '立柱底 10.71 = 踏板顶(零间隙)');
  ok(near(boxOf(kMin(C, '走台立柱')).max.y, boxOf(kMin(C, '走台扶手')).min.y, 1e-6), '立柱顶 11.67 = 扶手底(零间隙)');
  ok(near(boxOf(kMin(C, '走台托架')).max.y, boxOf(kMin(C, '检修走台踏板')).min.y, 1e-6), '托架顶 10.67 = 踏板底(零间隙)');
  ok(near(boxOf(kMin(C, '走台中横杆')).min.y, 11.17, 1e-6) && near(boxOf(kMin(C, '走台中横杆')).max.y, 11.2, 1e-6), '中横杆 10.71 + midDy 0.475 = 11.185(心)高 0.03');
  ok(near(colorOf(one(C, '检修走台踏板')), 0x4d5866) && near(colorOf(one(C, '走台扶手')), 0x4d5866), '走台件 0x4d5866');
  // 滑触线
  ok(bb(ws(C, '滑触线支架'), -52.03, -51.97, 10.6, 10.88, -18.95, -18.88), '滑触线支架 x −52.03~−51.97 / y 10.60~10.88 / z −18.95~−18.88');
  ok(near(boxOf(kMin(C, '滑触线支架')).max.z, 18.95, 1e-6) || near(Math.abs(boxOf(kMin(C, '滑触线支架')).min.z), 18.95, 1e-6), '支架外侧面 z = ±18.95 = 承轨梁内侧面(贴装零间隙)');
  ok(bb(ws(C, '滑触线导体条'), -56, 44, 10.63, 10.67, -18.88, -18.84), '滑触线导体条(下相)x −56~44 / y 10.63~10.67 / z −18.88~−18.84');
  const strips = all(C, '滑触线导体条').filter((m) => m.position.z < 0).sort((a, b) => a.position.y - b.position.y);
  ok(strips.length === 3 && near(strips[0].position.y, 10.65) && near(strips[1].position.y, 10.73) && near(strips[2].position.y, 10.81), '北侧三相导体条心 y 10.65/10.73/10.81');
  ok(near(boxOf(kMin(C, '滑触线导体条')).max.z, 18.88, 1e-6) || near(Math.abs(boxOf(kMin(C, '滑触线导体条')).min.z), 18.88, 1e-6), '导体条外侧面 z = ±18.88 = 支架内面(相接)');
  ok(near(colorOf(one(C, '滑触线导体条')), 0xc8903a), '导体条橙黄 0xc8903a(绝缘护套色)');
  // —— 大车桥架层 ——
  ok(bb(ws(C, '行走轮'), -0.9975, -0.8025, 10.09, 10.29, -19.25, -19.15), '行走轮 −X/−Z x −0.9975~−0.8025 / y 10.09~10.29 / z −19.25~−19.15');
  ok(near(boxOf(kMin(C, '行走轮')).min.y, 10.09, 1e-6), '行走轮底 10.09 = 轨顶(零间隙,旧 9.5 埋入)');
  ok(near(colorOf(one(C, '行走轮')), 0x8a939e) && near(colorOf(one(C, '行走轮轴承箱')), 0x2c3542), '行走轮 钢灰 0x8a939e / 轴承箱 深灰蓝 0x2c3542');
  ok(bb(ws(C, '行走轮轴承箱'), -0.97, -0.83, 10.13, 10.33, -19.14, -19.02), '行走轮轴承箱 −X/−Z x −0.97~−0.83 / y 10.13~10.33 / z −19.14~−19.02');
  ok(bb(ws(C, '行走轮缘'), -1.017, -0.783, 10.07, 10.31, -19.15, -19.135), '行走轮缘(近侧)x −1.017~−0.783 / y 10.07~10.31 / z −19.15~−19.135');
  ok(bb(ws(C, '行走轮端盖'), -0.9428, -0.8572, 10.145, 10.235, -19.025, -19.005, 1e-3), '行走轮端盖 x −0.943~−0.857 / y 10.145~10.235 / z −19.025~−19.005');
  ok(bb(ws(C, '行走轮轴'), -0.9285, -0.8715, 10.16, 10.22, -19.39, -19.01, 1e-3), '行走轮轴 x −0.9285~−0.8715 / y 10.16~10.22 / z −19.39~−19.01(穿两轴承箱)');
  ok(bb(ws(C, '轴承箱吊板'), -0.942, -0.858, 10.33, 10.69, -19.1, -19.06, 1e-3), '轴承箱吊板 x −0.942~−0.858 / y 10.33~10.69 / z −19.10~−19.06');
  ok(near(boxOf(kMin(C, '行走轮轴承箱')).max.y, 10.33, 1e-6) && near(boxOf(kMin(C, '端梁')).min.y, 10.33, 1e-6), '轴承箱顶 10.33 = 端梁底(零间隙)');
  ok(bb(ws(C, '端梁'), -1.24, 1.24, 10.33, 10.69, -19.45, -18.95), '端梁 x −1.24~1.24 / y 10.33~10.69 / z −19.45~−18.95');
  ok(bb(ws(C, '主梁'), -1.07, -0.73, 10.69, 11.31, -18.95, 18.95), '主梁 −X x −1.07~−0.73 / y 10.69~11.31 / z −18.95~18.95');
  ok(near(boxOf(kMin(C, '主梁')).min.y, boxOf(kMin(C, '端梁')).max.y, 1e-6), '主梁底 10.69 = 端梁顶(零间隙)');
  ok(near(boxOf(kMin(C, '主梁')).max.z, 18.95, 1e-6) && near(boxOf(kMin(C, '端梁')).min.z, -19.45, 1e-6), '主梁端面 z ±18.95 = 端梁内面(端梁外伸 0.5)');
  ok(bb(ws(C, '小车轨道'), -0.925, -0.875, 11.31, 11.36, -18.6, 18.6), '小车轨道 −X x −0.925~−0.875 / y 11.31~11.36 / z −18.6~18.6');
  ok(near(boxOf(kMin(C, '小车轨道')).min.y, boxOf(kMin(C, '主梁')).max.y, 1e-6), '小车轨道底 11.31 = 主梁顶(零间隙)');
  ok(bb(ws(C, '端梁缓冲器底座'), -1.35, -1.15, 10.41, 10.61, -19.3, -19.1), '端梁缓冲器底座 −X/−Z x −1.35~−1.15 / y 10.41~10.61 / z −19.30~−19.10');
  ok(bb(ws(C, '端梁缓冲器'), -1.42, -1.26, 10.4387, 10.5813, -19.275, -19.125, 1e-3), '端梁缓冲器 x −1.42~−1.26 / y 10.439~10.581 / z −19.275~−19.125');
  ok(near(boxOf(kMin(C, '端梁缓冲器底座')).max.x, 1.24 + 0.02, 1e-6) === false && near(boxOf(kMin(C, '端梁缓冲器')).min.x, -1.42, 1e-3), '缓冲器装于端梁两端(x ±1.24 外)');
  // 集电臂/集电头
  ok(bb(ws(C, '滑触线集电臂'), -0.04, 0.04, 10.25, 10.31, -18.95, -18.6), '滑触线集电臂 x −0.04~0.04 / y 10.25~10.31 / z −18.95~−18.60');
  ok(bb(ws(C, '滑触线集电头'), -0.05, 0.05, 10.6, 10.86, -18.88, -18.84), '滑触线集电头 x −0.05~0.05 / y 10.60~10.86 / z −18.88~−18.84');
  ok(near(Math.abs(boxOf(kMin(C, '滑触线集电头')).min.z), 18.88, 1e-6) && near(Math.abs(boxOf(kMin(C, '滑触线集电头')).max.z), 18.84, 1e-6), '集电头夹三相导体条 z 18.84~18.88(骑条)');
  ok(boxOf(kMin(C, '滑触线集电头')).min.y <= 10.65 && boxOf(kMin(C, '滑触线集电头')).max.y >= 10.81, '集电头 y 10.60~10.86 覆盖三相条 10.65~10.81');
  // —— 小车层 ——
  ok(bb(ws(C, '小车车轮'), -0.935, -0.865, 11.36, 11.48, -0.51, -0.39), '小车车轮 −X/−Z x −0.935~−0.865 / y 11.36~11.48 / z −0.51~−0.39');
  ok(near(boxOf(kMin(C, '小车车轮')).min.y, 11.36, 1e-6) && near(boxOf(kMin(C, '小车轨道')).max.y, 11.36, 1e-6), '小车车轮底 11.36 = 小车轨道顶(零间隙)');
  ok(bb(ws(C, '小车车轮缘'), -0.947, -0.935, 11.345, 11.495, -0.525, -0.375), '小车车轮缘 x −0.947~−0.935(外侧)y 11.345~11.495 / z −0.525~−0.375');
  ok(bb(ws(C, '小车车轮轴'), -0.96, -0.84, 11.4, 11.44, -0.47, -0.43), '小车车轮轴 x −0.96~−0.84 / y 11.40~11.44 / z −0.47~−0.43');
  ok(bb(ws(C, '小车架纵梁'), -0.935, -0.865, 11.42, 11.66, -0.65, 0.65), '小车架纵梁 −X x −0.935~−0.865 / y 11.42~11.66 / z −0.65~0.65');
  ok(near(boxOf(kMin(C, '小车架纵梁')).min.y, 11.42, 1e-6), '小车架底 11.42 = 小车车轮心(零间隙)');
  ok(bb(ws(C, '小车架横梁'), -0.968, 0.968, 11.49, 11.59, -0.55, -0.45), '小车架横梁 x −0.968~0.968 / y 11.49~11.59 / z −0.55~−0.45');
  ok(bb(ws(C, '小车吊挂梁'), -0.94, -0.86, 11.32, 11.42, -0.12, 0.12), '小车吊挂梁 x −0.94~−0.86 / y 11.32~11.42 / z −0.12~0.12');
  ok(near(boxOf(kMin(C, '小车架纵梁')).min.y, boxOf(kMin(C, '小车吊挂梁')).max.y, 1e-6), '吊挂梁顶 11.42 = 车架底(零间隙)');
  ok(bb(ws(C, '葫芦底板'), -0.968, 0.968, 11.28, 11.32, -0.3, 0.3), '葫芦底板 x −0.968~0.968 / y 11.28~11.32 / z −0.3~0.3');
  ok(near(boxOf(kMin(C, '葫芦底板')).max.y, boxOf(kMin(C, '小车吊挂梁')).min.y, 1e-6), '底板顶 11.32 = 吊挂梁底(零间隙)');
  ok(bb(ws(C, '葫芦减振垫'), -0.099, 0.099, 11.25, 11.28, -0.144, 0.144, 1e-3), '葫芦减振垫 y 11.25~11.28(填 0.03 间隙)');
  ok(bb(ws(C, '葫芦减速器'), -0.11, 0.11, 10.95, 11.25, -0.16, 0.16), '葫芦减速器 x −0.11~0.11 / y 10.95~11.25 / z −0.16~0.16');
  ok(near(boxOf(one(C, '葫芦减振垫')).max.y, 11.28, 1e-6) && near(boxOf(one(C, '葫芦减速器')).max.y, 11.25, 1e-6), '减振垫顶 11.28 = 底板底 / 减速器顶 11.25 = 减振垫底(零间隙)');
  ok(near(colorOf(one(C, '葫芦减振垫')), 0x16191e) && near(colorOf(one(C, '葫芦减速器')), 0xc8903a), '减振垫黑 / 减速器橙黄');
  ok(bb(ws(C, '葫芦卷筒'), -0.11, 0.11, 9.59, 9.81, -0.25, 0.25), '葫芦卷筒 x −0.11~0.11 / y 9.59~9.81 / z −0.25~0.25');
  ok(near(boxOf(one(C, '葫芦卷筒')).min.y, 9.59, 1e-6), '卷筒底 9.59 = railTop + ropeTop(−0.5)(绳顶切点,零间隙)');
  ok(bb(ws(C, '葫芦卷筒端板'), -0.13, 0.13, 9.57, 9.83, -0.27, -0.25), '卷筒端板 −Z x −0.13~0.13 / y 9.57~9.83 / z −0.27~−0.25');
  ok(bb(ws(C, '葫芦制动轮'), -0.085, 0.085, 9.615, 9.785, 0.27, 0.294, 1e-3), '制动轮 x −0.085~0.085 / y 9.615~9.785 / z 0.27~0.294');
  ok(bb(ws(C, '葫芦制动轮毂'), -0.03, 0.03, 9.67, 9.73, 0.294, 0.334, 1e-3), '制动轮毂 y 9.67~9.73 / z 0.294~0.334');
  ok(bb(ws(C, '葫芦制动器'), 0.07, 0.12, 9.64, 9.76, 0.247, 0.317, 1e-3), '制动器 x 0.07~0.12 / y 9.64~9.76 / z 0.247~0.317');
  ok(bb(ws(C, '葫芦电机'), -0.085, 0.085, 9.685, 9.855, -0.5, -0.28, 1e-3), '葫芦电机 x −0.085~0.085 / y 9.685~9.855 / z −0.5~−0.28');
  ok(bb(ws(C, '葫芦接线盒'), -0.05, 0.05, 9.855, 9.905, -0.44, -0.34, 1e-3), '葫芦接线盒 x −0.05~0.05 / y 9.855~9.905 / z −0.44~−0.34');
  ok(near(boxOf(one(C, '葫芦接线盒')).min.y, boxOf(one(C, '葫芦电机')).max.y, 1e-3), '接线盒底 9.855 = 电机顶(零间隙)');
  ok(near(boxOf(one(C, '葫芦电机')).min.y, 9.685, 1e-3) && near(boxOf(one(C, '葫芦卷筒')).max.y, 9.81, 1e-6), '电机 9.685~9.855(心高于卷筒心 0.07) / 卷筒顶 9.81');
  ok(near(colorOf(one(C, '葫芦卷筒')), 0xc8903a) && near(colorOf(one(C, '葫芦电机')), 0xc8903a) && near(colorOf(one(C, '葫芦制动轮')), 0x77808b), '卷筒/电机 0xc8903a / 制动轮 钢 0x77808b');
  // —— 吊具层(静态位置:吊耳顶 = railTop + (−0.55 + 1.33 + 0.35) = 11.22) ——
  ok(bb(ws(C, '吊具吊耳'), -0.145, -0.095, 11.12, 11.22, -0.04, 0.04), '吊具吊耳 −X x −0.145~−0.095 / y 11.12~11.22 / z −0.04~0.04');
  ok(bb(ws(C, '吊具平衡梁'), -0.3, 0.3, 11.06, 11.12, -0.05, 0.05), '吊具平衡梁 x −0.3~0.3 / y 11.06~11.12 / z −0.05~0.05');
  ok(bb(ws(C, '吊具回转吊轴'), -0.0285, 0.0285, 10.98, 11.06, -0.03, 0.03, 1e-3), '吊具回转吊轴 x ±0.0285 / y 10.98~11.06 / z ±0.03');
  ok(near(boxOf(kMin(C, '吊具吊耳')).min.y, boxOf(kMin(C, '吊具平衡梁')).max.y, 1e-6) && near(boxOf(kMin(C, '吊具平衡梁')).min.y, boxOf(one(C, '吊具回转吊轴')).max.y, 1e-6), '吊耳→平衡梁→回转吊轴 零间隙叠接');
  ok(bb(ws(C, '吸盘横担'), -1.2, 1.2, 10.86, 10.98, -0.07, 0.07), '吸盘横担 x −1.2~1.2 / y 10.86~10.98 / z −0.07~0.07');
  ok(near(boxOf(one(C, '吸盘横担')).max.y, boxOf(one(C, '吊具回转吊轴')).min.y, 1e-6), '横担顶 10.98 = 回转吊轴底(零间隙)');
  ok(bb(ws(C, '吸盘座'), -0.9262, -0.8738, 10.76, 10.86, -0.0275, 0.0275, 1e-3), '吸盘座 x −0.926~−0.874 / y 10.76~10.86 / z ±0.0275');
  ok(near(boxOf(kMin(C, '吸盘座')).max.y, boxOf(one(C, '吸盘横担')).min.y, 1e-6), '吸盘座顶 10.86 = 横担底(零间隙)');
  ok(bb(ws(C, '吸盘波纹-1'), -0.9487, -0.8513, 10.735, 10.76, -0.05, 0.05, 1e-3), '吸盘波纹-1 x −0.949~−0.851 / y 10.735~10.76 / z ±0.05');
  ok(bb(ws(C, '吸盘波纹-2'), -0.9634, -0.8366, 10.71, 10.735, -0.065, 0.065, 1e-3), '吸盘波纹-2 x −0.963~−0.837 / y 10.71~10.735 / z ±0.065');
  ok(bb(ws(C, '吸盘波纹-3'), -0.978, -0.822, 10.675, 10.71, -0.08, 0.08, 1e-3), '吸盘波纹-3 x −0.978~−0.822 / y 10.675~10.71 / z ±0.08');
  ok(near(boxOf(kMin(C, '吸盘波纹-1')).max.y, boxOf(kMin(C, '吸盘座')).min.y, 1e-6) && near(boxOf(kMin(C, '吸盘波纹-2')).max.y, boxOf(kMin(C, '吸盘波纹-1')).min.y, 1e-6) && near(boxOf(kMin(C, '吸盘波纹-3')).max.y, boxOf(kMin(C, '吸盘波纹-2')).min.y, 1e-6), '吸盘 座→波纹1→2→3 零间隙叠接');
  ok(near(boxOf(kMin(C, '吸盘波纹-3')).min.y, boxOf(kMin(C, '吊具吊耳')).max.y - 0.545, 1e-6), '吸盘底 10.675 = 吊耳顶 − 0.545(吊具总高链 0.24+0.12+0.1+0.085)');
  ok(near(colorOf(one(C, '吸盘座')), 0x3a4a58) && near(colorOf(one(C, '吸盘波纹-1')), 0x16191e), '吸盘座 蓝灰 0x3a4a58 / 波纹胶垫 黑 0x16191e');
  ok(bb(ws(C, '真空泵箱'), 0.32, 0.58, 10.85, 10.99, 0.07, 0.25), '真空泵箱 x 0.32~0.58 / y 10.85~10.99 / z 0.07~0.25');
  ok(near(boxOf(one(C, '真空泵箱')).min.z, boxOf(one(C, '吸盘横担')).max.z, 1e-6), '泵箱背面 10.99 → z 0.07 = 横担背面 0.07(贴装零间隙)');
  ok(near(colorOf(one(C, '真空泵箱')), 0xc8903a), '真空泵箱 0xc8903a');
  ok(bb(ws(C, '报警灯底座'), 0.412, 0.488, 10.99, 11.01, 0.12, 0.2, 1e-3), '报警灯底座 x 0.412~0.488 / y 10.99~11.01 / z 0.12~0.20');
  ok(bb(ws(C, '报警灯罩'), 0.4167, 0.4833, 11.01, 11.06, 0.125, 0.195, 1e-3), '报警灯罩 x 0.417~0.483 / y 11.01~11.06 / z 0.125~0.195');
  ok(bb(ws(C, '报警灯帽'), 0.4215, 0.4785, 11.06, 11.072, 0.13, 0.19, 1e-3), '报警灯帽 x 0.422~0.479 / y 11.06~11.072 / z 0.13~0.19');
  ok(near(colorOf(one(C, '报警灯罩')), 0xff9a3c) && one(C, '报警灯罩').material.emissive.getHex() === 0xff9a3c && one(C, '报警灯罩').material.emissiveIntensity === 0.9, '报警灯罩 琥珀 0xff9a3c 自发光 0.9');
  ok(near(colorOf(one(C, '报警灯底座')), 0x77808b) && near(colorOf(one(C, '报警灯帽')), 0x77808b), '灯底座/灯帽 钢 钢灰 0x77808b');
  ok(near(boxOf(one(C, '报警灯底座')).min.y, boxOf(one(C, '真空泵箱')).max.y, 1e-6) && near(boxOf(one(C, '报警灯罩')).min.y, boxOf(one(C, '报警灯底座')).max.y, 1e-6) && near(boxOf(one(C, '报警灯帽')).min.y, boxOf(one(C, '报警灯罩')).max.y, 1e-6), '泵箱顶 10.99 → 灯底座 → 灯罩 → 灯帽 零间隙叠接');
  ok(bb(ws(C, '真空表'), -0.43, -0.37, 10.89, 10.95, -0.09, -0.07, 1e-3), '真空表 x −0.43~−0.37 / y 10.89~10.95 / z −0.09~−0.07');
  ok(near(boxOf(one(C, '真空表')).max.z, boxOf(one(C, '吸盘横担')).min.z, 1e-6), '真空表内面 −0.07 = 横担前面(贴装)');
  ok(bb(ws(C, '设备铭牌'), -0.08, 0.08, 10.895, 10.945, -0.073, -0.07), '设备铭牌 x −0.08~0.08 / y 10.895~10.945 / z −0.073~−0.07');
  ok(near(colorOf(one(C, '真空表')), 0xdfe6ee) && near(colorOf(one(C, '设备铭牌')), 0x77808b), '真空表盘 0xdfe6ee / 铭牌 钢 0x77808b');
  // —— 绳(静态初始:顶 = 9.59、底 8.59,仅作参照;驱动后见 ⑥) ——
  ok(bb(ws(C, '钢丝绳-左'), -0.1321, -0.1079, 8.59, 9.59, -0.014, 0.014, 1e-3), '钢丝绳-左(静态)x −0.12±0.014 / y 8.59~9.59 / z ±0.014');
  ok(bb(ws(C, '钢丝绳-右'), 0.1079, 0.1321, 8.59, 9.59, -0.014, 0.014, 1e-3), '钢丝绳-右 x 0.12±0.014');
  ok(near(boxOf(one(C, '钢丝绳-左')).max.y, boxOf(one(C, '葫芦卷筒')).min.y, 1e-6), '静态绳顶 9.59 = 卷筒底(零间隙)');
  // —— 材质 ——
  ok(one(C, '主梁').material.color.getHex() === 0xd99a2b && one(C, '端梁').material.color.getHex() === 0x2c3542 && one(C, '轨道钢轨').material.color.getHex() === 0x8a939e && one(C, '钢丝绳-左').material.color.getHex() === 0x1d242c, '主梁/端梁/钢轨/绳 配色透传');
  const matSet = new Set(); C.meshes.forEach((m) => matSet.add(m.material));
  ok(matSet.size === 11, `材质实例 11 份(按类共享,实际 ${matSet.size})`);
  // —— 包络 ——
  const env = boxOf(scene);
  ok(near(env.min.x, -59.06, 1e-3) && near(env.max.x, 59, 1e-6) && near(env.min.y, 8.05, 1e-6) && near(env.max.y, 11.71, 1e-6) && near(env.min.z, -19.75, 1e-6) && near(env.max.z, 19.75, 1e-6), '场景包络 [−59.06, 8.05, −19.75] ~ [59, 11.71, 19.75]');
  ok(env.max.y < 11.79 && env.min.y > 8.0, '包络介于 8.0 ~ 11.79(屋架下弦)之间,不侵入屋面');
  ok(near(Math.abs(env.min.z), 19.75, 1e-6), 'z 向最大 19.75 = 谷线钢柱内面(牛腿不超出柱面)');
}

// ============================================================
console.log('④b 驱动对位(main.js setIdle 公式,绳长三档 2.8 / 5 / 7.2)');
{
  // 从 main.js 源码抽出 setIdle 回调体,直接用 new Function 执行,确保守卫验证的是「真实公式」非手抄
  const m = MAIN_SRC.match(/crane\.setIdle\(\(t\) => \{[\s\S]*?\n\}\);/);
  ok(!!m, 'main.js 存在 crane.setIdle 驱动段');
  const body = m[0].replace('crane.setIdle((t) => {', '').replace(/\}\);\s*$/, '');
  const run = new Function('t', 'crane', 'CRANE', 'craneCycle', 'window', body);
  const scene = new THREE.Scene();
  const { root, joints } = createOverheadCrane(scene);
  const crane = { joints };
  const win = {};
  const raw = (x) => x;
  for (const ropeLen of [CRANE.hoist.minLen, 5, CRANE.hoist.maxLen]) {
    run(0, crane, { ...CRANE, hoist: { ...CRANE.hoist, minLen: ropeLen, maxLen: ropeLen } }, () => ({ x: -46, ropeLen, trolleyZ: 0, phase: 0, low: ropeLen > 5 }), win);
    scene.updateMatrixWorld(true);
    const C = collect(scene);
    const rope = boxOf(one(C, '钢丝绳-左'));
    const drum = boxOf(one(C, '葫芦卷筒'));
    const lug = boxOf(kMax(C, '吊具吊耳', 'y'));
    const cup = boxOf(kMax(C, '吸盘波纹-3', 'y'));
    ok(near(rope.max.y, 9.59, 1e-6) && near(drum.min.y, 9.59, 1e-6), `绳长 ${ropeLen}:绳顶 ${rope.max.y.toFixed(3)} = 卷筒底 9.59(固定)`);
    ok(near(rope.min.y, lug.max.y, 1e-6), `绳长 ${ropeLen}:绳底 ${rope.min.y.toFixed(3)} = 吊耳顶 ${lug.max.y.toFixed(3)}(零间隙)`);
    ok(near(rope.max.y - rope.min.y, ropeLen, 1e-4), `绳长 ${ropeLen}:绳圆柱高 ${(rope.max.y - rope.min.y).toFixed(4)} = ropeLen(旧 0.01)`);
    ok(near(lug.max.y - cup.min.y, 0.545, 1e-6), `绳长 ${ropeLen}:吊耳顶 → 吸盘底 链长 0.545`);
    ok(near(boxOf(one(C, '钢丝绳-右')).max.y, rope.max.y, 1e-9) && near(boxOf(one(C, '钢丝绳-右')).min.y, rope.min.y, 1e-9), `绳长 ${ropeLen}:左右绳等高`);
    ok(win.__CRANE__ && win.__CRANE__.ropeLen === ropeLen, `绳长 ${ropeLen}:__CRANE__.ropeLen 透出`);
  }
  // 旧公式对照:若沿用旧 botY 公式,ropeLen=2.8 时 len 被 clamp 成 0.01
  const lenOld = Math.max(CRANE.geom.hoistBase - 2.8 + CRANE.geom.hoistTop - CRANE.geom.ropeTop, 0.01);
  ok(near(lenOld, 0.01), '旧公式 ropeLen=2.8 → len = 0.01(复现旧缺陷)');
  // 驱动后还原(重新构建)
  const s2 = new THREE.Scene();
  const { joints: j2 } = createOverheadCrane(s2);
  s2.updateMatrixWorld(true);
  ok(near(j2.hoist.position.y, -0.55, 1e-9) && near(j2.ropeL.position.y, -1.0, 1e-9) && near(j2.ropeL.scale.y, 1, 1e-9), '还原:hoist y −0.55 / 绳心 −1.0 / 绳高 1(初始态)');
  ok(near(boxOf(j2.ropeL).max.y, 9.59, 1e-6) && near(boxOf(j2.ropeL).min.y, 8.59, 1e-6), '还原:静态绳 8.59~9.59');
}

// ============================================================
console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function craneLayout(cfg = CRANE)') && SRC.includes('export function craneCycle(') && SRC.includes('export function createOverheadCrane(scene, cfg = CRANE)'), '导出 craneLayout / craneCycle / createOverheadCrane 带 cfg = CRANE 默认参数');
  ok(!SRC.includes('SphereGeometry'), '无 SphereGeometry(全 Box/Cylinder 工程构件)');
  ok((SRC.match(/new THREE\.Mesh\(/g) || []).length === 1 && SRC.includes('m.name = name'), '仅 mk 一处 new THREE.Mesh(,强制 m.name = name');
  ok((SRC.match(/function DEF\(cfg\)/g) || []).length === 1 && (SRC.match(/cfg = DEF\(cfg\)/g) || []).length >= 2, '缺配置兜底 DEF 已调用(≥2 处:createMaterials/构建入口)');
  ok(SRC.includes('function curBox(') && SRC.includes('function curCyl(') && SRC.includes('curBox._c = new Map()') && SRC.includes('curCyl._c = new Map()'), '几何缓存 curBox/curCyl 齐备');
  ok(SRC.includes("g.name = '行车承轨梁轨道'") && SRC.includes("g.name = '行车大车桥架'") && SRC.includes("trolley.name = '行车小车'") && SRC.includes("hoist.name = '真空吸盘吊具'"), '四层组名字面量');
  ok(SRC.includes('return { root: trackRoot, joints: j };') && SRC.includes('return { trolley, hoist, ropeL, ropeR };'), '返回 { root, joints } 契约');
  ok(SRC.includes("g.position.y = L.railTop") && SRC.includes('trolley.position.y = tRel') && SRC.includes('hoist.position.y = L.hoistBase'), '组位置由布局量驱动(railTop / tRel / hoistBase)');
  ok(SRC.includes('new THREE.CylinderGeometry(0.014, 0.014, 1, 6)') && SRC.includes('const mkRope = (rx, nm) =>'), '绳 单位高圆柱 φ0.028 6 段 + mkRope');
  ok(!SRC.includes('const len = Math.max') && !SRC.includes('botY'), '源码不含旧绳长/旧 botY 公式残留');
  ok(SRC.includes('第 23 轮(拟真度审计 2026-12-18)') || SRC.includes('第 23 轮拟真度审计重构'), '源码头含第 23 轮审计注释');
  ok(SRC.includes('T-094') && SRC.includes('去品牌化') && SRC.includes('关节'), '保留 T-094/去品牌化/关节说明');
  ok(SRC.includes('依据(Web 搜索 2026-08-07)') && SRC.includes('真空吸盘'), '保留工艺依据注释');
  ok(SRC.includes("m.castShadow = true") && SRC.includes("m.receiveShadow = true"), 'mk 统一 cast/receive 阴影');
  ok(SRC.includes('function craneCycle(') && SRC.includes('function addTrack(') && SRC.includes('function addTrolley(') && SRC.includes('function buildCarriage('), '分段构建函数齐备');
  // 命名清单 63 项逐一字面量存在
  const names = ['行车承轨梁轨道', '行车牛腿', '行车牛腿腹板', '行车牛腿下翼缘', '行车牛腿加劲肋', '行车承轨梁', '承轨梁腹板', '承轨梁下翼缘', '轨道钢轨', '轨道压板', '轨道压板螺栓',
    '行车车挡', '车挡缓冲垫', '检修走台踏板', '走台踢脚板', '走台扶手', '走台中横杆', '走台立柱', '走台托架', '滑触线支架', '滑触线导体条', '滑触线集电臂', '滑触线集电头',
    '行走轮', '行走轮缘', '行走轮轴承箱', '行走轮轴', '行走轮端盖', '轴承箱吊板', '主梁', '小车轨道', '端梁', '端梁缓冲器底座', '端梁缓冲器',
    '小车架纵梁', '小车架横梁', '小车车轮', '小车车轮缘', '小车车轮轴', '小车吊挂梁', '葫芦底板', '葫芦减振垫', '葫芦减速器', '葫芦卷筒', '葫芦卷筒端板',
    '葫芦制动轮', '葫芦制动轮毂', '葫芦制动器', '葫芦电机', '葫芦接线盒', '钢丝绳-左', '钢丝绳-右', '吊具吊耳', '吊具平衡梁', '吊具回转吊轴', '吸盘横担',
    '吸盘座', '吸盘波纹-', '真空泵箱', '报警灯底座', '报警灯罩', '报警灯帽', '真空表', '设备铭牌', '行车大车桥架', '行车小车', '真空吸盘吊具'];
  const miss = names.filter((n) => !SRC.includes(n));
  ok(miss.length === 0, `构件/子组名字面量 ${names.length} 项齐全${miss.length ? ' 缺: ' + miss.join(',') : ''}`);
}

// ============================================================
console.log('⑥ 构造输入变异(含真实构建 + 还原复验)');
{
  // 甲:大跨度 + 加宽双梁 + 加长走台/滑触线 → 派生量与件数联动
  const cA = clone(CRANE);
  cA.track.len = 100; cA.track.z = 18.5; cA.track.y = 10.2;
  cA.girder.gap = 2.2; cA.girder.w = 0.4; cA.girder.h = 0.7;
  cA.walkway.postStep = 2.0; cA.supply.len = 80; cA.supply.cx = 0;
  const LA = craneLayout(cA);
  ok(near(LA.railTop, 10.69) && near(LA.wheelCy, 10.79) && near(LA.blockBottom, 10.73) && near(LA.endbeamBottom, 10.93), '甲:轨顶 10.69 抬升 → 轮心 10.79 / 轴承箱底 10.73 / 端梁底 10.93');
  ok(near(LA.girderBottom, 11.29) && near(LA.girderTop, 11.99) && near(LA.trolleyRailTop, 12.04) && near(LA.trolleyBaseY, 12.1), '甲:主梁 11.29~11.99 / 小车轨顶 12.04 / 小车架底 12.10');
  ok(near(LA.girderLen, 2 * (18.5 - 0.25)) && near(LA.girderHalf, 1.1) && near(LA.endbeamLen, 2.2 + 2 * 0.4), '甲:主梁长 = 2×(18.5−0.25) = 36.5 / 双梁心 ±1.1 / 端梁长 3.0');
  ok(LA.clipXs.length === 49 && near(LA.clipXs[0], -48) && near(LA.clipXs[48], 48), '甲:压板位 49(−48…48 步距 2 = 2×48+1 → 48+1 位)');
  ok(LA.supXs.length === 19 && near(LA.supXs[0], -36) && near(LA.supXs[18], 36), '甲:滑触线支架位 19(长 80 心 0 → −36…36 步距 4)');
  ok(near(LA.stopX, 100 / 2 - 0.11), '甲:车挡块心 49.89');
  ok(LA.postXs.length > 15, '甲:走台支撑随 postStep 2.0 变密(>15)');
  {
    const s = new THREE.Scene();
    const { root } = createOverheadCrane(s, cA);
    s.updateMatrixWorld(true);
    const C = collect(s);
    ok(C.unnamed === 0 && C.count === 568, `甲直构:${C.count} Mesh 全命名(压板位 49×2 + 支架 19×2 + 走台支撑 19×2 → 自行派生)`);
    ok(cnt(C, '轨道压板') === 98 && cnt(C, '轨道压板螺栓') === 98, '甲直构:压板/螺栓各 98(49 位 × 2 侧)');
    ok(cnt(C, '滑触线支架') === 38 && cnt(C, '滑触线导体条') === 6, '甲直构:支架 38(19×2)/ 导体条 6');
    ok(cnt(C, '主梁') === 2 && near(boxOf(kMin(C, '主梁')).min.y, 11.29, 1e-6), '甲直构:主梁 2,底 11.29');
    ok(bb(one(C, '轨道钢轨'), -50, 50, 10.62, 10.69, -18.545, -18.455), '甲直构:轨道钢轨 x −50~50 / y 10.62~10.69 / z −18.545~−18.455(track.z 18.5)');
    ok(near(boxOf(kMin(C, '行走轮')).min.y, 10.69, 1e-6), '甲直构:行走轮底 10.69 = 新轨顶');
  }
  // 乙:吊具整体链参数变异(吸盘 3 级高度/泵箱/报警灯尺寸),派生链随动
  const cB = clone(CRANE);
  cB.spreader.tiers = [[0.05, 0.06, 0.03], [0.06, 0.07, 0.03], [0.08, 0.09, 0.05]];
  cB.spreader.beamLen = 3.0; cB.spreader.pumpW = 0.3; cB.geom.hoistTop = 0.42;
  const LB = craneLayout(cB);
  ok(near(LB.cupHeight, 0.11) && near(LB.cupBottomY, LB.bossBottomY - 0.11, 1e-5) && near(LB.cupBottomY, -0.15, 1e-5), '乙:吸盘总高 0.11(0.03+0.03+0.05)→ 吸盘底 = 座底 −0.04 − 0.11 = −0.15');
  ok(near(LB.beamTopY, 0.42 - 0.1 - 0.06 - 0.08), '乙:吊耳顶 0.42 → 横担顶 0.18(随 hoistTop 上移 0.07)');
  {
    const s = new THREE.Scene();
    createOverheadCrane(s, cB);
    s.updateMatrixWorld(true);
    const C = collect(s);
    ok(near(boxOf(one(C, '吸盘横担')).max.x - boxOf(one(C, '吸盘横担')).min.x, 3.0, 1e-6), '乙直构:横担长 3.0(随 beamLen)');
    ok(near(boxOf(kMax(C, '吸盘波纹-3', 'x')).min.y, boxOf(one(C, '吸盘横担')).min.y - 0.1 - 0.11, 1e-6), '乙直构:吸盘底 = 横担底 − 0.21');
    ok(near(boxOf(one(C, '真空泵箱')).max.x - boxOf(one(C, '真空泵箱')).min.x, 0.3, 1e-6), '乙直构:泵箱宽 0.3');
    ok(near(boxOf(kMax(C, '吊具吊耳', 'y')).max.y, boxOf(one(C, '吸盘横担')).max.y + 0.24, 1e-6), '乙直构:吊耳顶 = 横担顶 + 0.24(链不变)');
  }
  // 丙:绳长变异仍满足驱动契约(复用真实 main.js 公式)
  {
    const m = MAIN_SRC.match(/crane\.setIdle\(\(t\) => \{[\s\S]*?\n\}\);/);
    const body = m[0].replace('crane.setIdle((t) => {', '').replace(/\}\);\s*$/, '');
    const run = new Function('t', 'crane', 'CRANE', 'craneCycle', 'window', body);
    const s = new THREE.Scene();
    const { joints } = createOverheadCrane(s);
    run(0, { joints }, CRANE, () => ({ x: 12, ropeLen: 4.4, trolleyZ: 1.5, phase: 0.3, low: false }), {});
    s.updateMatrixWorld(true);
    const C = collect(s);
    ok(near(boxOf(one(C, '钢丝绳-左')).max.y, 9.59, 1e-6) && near(boxOf(one(C, '钢丝绳-左')).min.y, 9.59 - 4.4, 1e-4), '丙:绳 9.59 → 5.19(长 4.4)');
    ok(near(boxOf(kMax(C, '吊具吊耳', 'y')).max.y, 5.19, 1e-6), '丙:吊耳顶 5.19 = 绳底');
    ok(near(boxOf(kMax(C, '吸盘波纹-3', 'y')).min.y, 5.19 - 0.545, 1e-6), '丙:吸盘底 = 吊耳顶 − 0.545');
    ok(near(joints.carriage.position.x, 12, 1e-9), '丙:大车 x 12 透传');
  }
  // 还原复验(原始 CRANE 再构)
  {
    const s = new THREE.Scene();
    const { root } = createOverheadCrane(s, CRANE);
    s.updateMatrixWorld(true);
    const C = collect(s);
    ok(C.count === 598 && C.unnamed === 0, '还原:598 Mesh 全命名');
    ok(near(boxOf(kMin(C, '行走轮')).min.y, 10.09, 1e-6) && near(boxOf(kMin(C, '主梁')).min.y, 10.69, 1e-6), '还原:行走轮底 10.09 / 主梁底 10.69');
    ok(near(boxOf(one(C, '葫芦卷筒')).min.y, 9.59, 1e-6) && near(boxOf(one(C, '吸盘波纹-3')).min.y, 10.675, 1e-6), '还原:卷筒底 9.59 / 吸盘底 10.675');
    const env = boxOf(s);
    ok(near(env.min.x, -59.06, 1e-3) && near(env.max.x, 59, 1e-6) && near(env.min.y, 8.05, 1e-6) && near(env.max.y, 11.71, 1e-6), '还原:包络一致 [−59.06, 8.05]~[59, 11.71]');
  }
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
