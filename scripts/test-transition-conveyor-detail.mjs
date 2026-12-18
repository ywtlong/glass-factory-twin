// 第 22 轮(拟真度审计 2026-12-18):夹胶线过渡输送机(transition-conveyor.js)明细守卫
// 结构:① 配置契约 ② 布局纯函数 oracle ③ 旧缺陷留证 ④ node 直构(全命名/逐类计数/几何/包络/接触链)
//       ⑤ 源码约束 ⑥ 构造输入变异(含真实构建 + 还原复验)
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { transferLayout, createTransitionConveyor } from '../src/factory/equipment/transition-conveyor.js';
import { TRANSFER } from '../src/config/equipment-config.js';
import { spinRollers } from '../src/factory/equipment/roller-helper.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SRC = readFileSync(new URL('../src/factory/equipment/transition-conveyor.js', import.meta.url), 'utf8');
const CFG_SRC = readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');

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
const bb = (o, x0, x1, y0, y1, z0, z1, eps = 1e-4) => {
  const b = boxOf(o);
  return near(b.min.x, x0, eps) && near(b.max.x, x1, eps) && near(b.min.y, y0, eps)
    && near(b.max.y, y1, eps) && near(b.min.z, z0, eps) && near(b.max.z, z1, eps);
};

// ============================================================
console.log('① 配置契约(TRANSFER 第 22 轮细化)');
{
  const S = TRANSFER;
  ok(S.pos.x === 24.5 && S.pos.z === 26 && S.pos.ry === 0, '落位未变 (24.5, 26) ry 0');
  const f = S.frame;
  ok(f.len === 5.0 && f.wid === 1.9 && f.topY === 0.92, '机身 5.0×1.9 台面高 0.92 未变');
  ok(typeof f.body === 'number' && typeof f.leg === 'number', '侧梁/端梁配色 + 支腿/下围框/链罩配色');
  ok(f.beamH === 0.16 && f.beamT === 0.06, '侧梁 0.06×0.16');
  ok(f.legT === 0.08 && f.legInsetX === 0.30, '方管支腿 0.08 端距 0.30');
  ok(f.foot.padR === 0.05 && f.foot.padH === 0.02 && f.foot.stemR === 0.012 && f.foot.stemH === 0.06 && f.foot.legBottom === 0.07, '可调地脚 φ0.10×0.02 + 螺杆 φ0.024×0.06 腿底 0.07');
  ok(f.lower.railH === 0.06 && f.lower.railT === 0.05 && f.lower.y === 0.24 && f.lower.crossX === 1.0 && f.lower.crossT === 0.05, '下纵梁 0.05×0.06 @ 0.24 / 下横撑 x ±1.0');
  ok(f.chain.x === 0.20 && f.chain.len === 4.40 && f.chain.h === 0.10 && f.chain.t === 0.045, '链传动罩 4.40×0.10×0.045 @ x 0.20');
  ok(f.plate.w === 0.16 && f.plate.h === 0.06 && f.plate.t === 0.003 && f.plate.y === 0.84, '设备铭牌 0.16×0.06×0.003 @ 0.84');
  const c = S.conveyor;
  ok(c.rollerCount === 9 && c.rollerR === 0.06 && c.rollerLen === 1.7, '辊道 9 辊 r0.06 辊长 1.7 未变');
  ok(c.rollerStart === -2.0 && c.rollerGap === 0.5 && c.rail === 0xe0b53a && c.railH === 0.14, '辊道起止 −2.0 / 步距 0.5 / 护栏黄 0xe0b53a 高 0.14 未变');
  ok(c.bearing.w === 0.07 && c.bearing.h === 0.10 && c.bearing.d === 0.04, '轴承座 0.07×0.10×0.04');
  ok(c.post.w === 0.04 && c.post.d === 0.04 && c.post.h === 0.10 && c.post.insetX === 0.35, '护栏立柱 0.04 方 高 0.10 端内缩 0.35');
  ok(c.railBar.t === 0.05 && c.railBar.h === 0.04 && c.railBar.endInset === 0.15, '护栏横杆 0.05×0.04 端内缩 0.15');
  const g = S.glass;
  ok(g.len === 1.4 && g.wid === 0.9 && g.t === 0.015 && g.pvbT === 0.01, '夹层单元 1.4×0.9 玻璃 0.015 / PVB 0.01 未变');
  ok(typeof g.color === 'number' && typeof g.pvbColor === 'number' && g.pvbOpacity === 0.4, '玻璃/PVB 半透明材质未变');
  const cb = S.cabinet;
  ok(cb.w === 0.5 && cb.h === 0.9 && cb.d === 0.4 && cb.x === -1.6 && cb.z === 1.55, '电控箱 0.5×0.9×0.4 @ (−1.6, 1.55) 未变(h = 柜顶 0.90)');
  ok(typeof cb.color === 'number' && cb.screen === 0x1f2a36 && cb.speed === 0x2c5f8a && cb.tower.length === 3, '柜体/触控屏/变频数显/三色灯 ×3');
  ok(cb.plinth.h === 0.06 && cb.plinth.inset === 0.04 && cb.plinth.y0 === 0.08, '踢脚 0.06 高 @ 0.08~0.14 内缩 0.04');
  ok(cb.foot.padR === 0.03 && cb.foot.padH === 0.02 && cb.foot.stemR === 0.01 && cb.foot.stemH === 0.06 && cb.foot.insetX === 0.06 && cb.foot.insetZ === 0.06, '柜地脚 ×4 内缩 0.06');
  ok(cb.door.y0 === 0.20 && cb.door.y1 === 0.84 && cb.door.w === 0.24 && cb.door.t === 0.012, '柜门 0.24×0.012 y 0.20~0.84');
  ok(cb.door.hingeR === 0.008 && cb.door.hingeH === 0.05 && cb.door.hingeYs[0] === 0.32 && cb.door.hingeYs[1] === 0.72 && cb.door.lockDx === 0.085 && cb.door.lockY === 0.52 && cb.door.lockR === 0.012 && cb.door.lockH === 0.018, '铰链 ×2 y 0.32/0.72 西缘 / 门锁 y 0.52 东偏 0.085');
  ok(cb.hmi.y === 0.72 && cb.hmi.w === 0.26 && cb.hmi.h === 0.20 && cb.hmi.t === 0.014 && cb.hmi.scrW === 0.22 && cb.hmi.scrH === 0.16 && cb.hmi.scrT === 0.006, 'HMI 外框 0.26×0.20×0.014 + 屏 0.22×0.16×0.006 @ 0.72');
  ok(cb.speedDisp.y === 0.55 && cb.speedDisp.w === 0.14 && cb.speedDisp.h === 0.07 && cb.speedDisp.t === 0.008, '变频数显 0.14×0.07×0.008 @ 0.55');
  ok(cb.btn.y === 0.36 && cb.btn.dxs[0] === -0.06 && cb.btn.dxs[1] === 0 && cb.btn.dxs[2] === 0.06 && cb.btn.r === 0.016 && cb.btn.h === 0.014, '按钮 ×3 沿 X −0.06/0/+0.06 @ 0.36');
  ok(cb.estop.y === 0.27 && cb.estop.baseR === 0.042 && cb.estop.baseT === 0.006 && cb.estop.headR === 0.030 && cb.estop.headStemR === 0.022 && cb.estop.headH === 0.022, '急停 黄底 r0.042×0.006 + 杆 r0.022 + 蘑菇帽 r0.030 总高 0.022');
  ok(cb.plate.w === 0.10 && cb.plate.h === 0.034 && cb.plate.t === 0.003 && cb.plate.y === 0.46, '柜门铭牌 0.10×0.034×0.003 @ 0.46');
  const bn = cb.beacon;
  ok(bn.baseR === 0.035 && bn.baseH === 0.02 && bn.poleR === 0.012 && bn.poleH === 0.10 && bn.lampR === 0.030 && bn.lampH === 0.06 && bn.capR === 0.024 && bn.capH === 0.016, '三色灯柱 底座/灯杆 0.10/灯段 ×3 0.06/灯帽 0.016');
  ok(S.idle.rollerSpeed === 1.6 && S.idle.glassAmp === 0.8 && S.idle.glassSpeed === 0.08, 'idle 节拍 1.6 / 0.8 / 0.08 未变');
  ok(CFG_SRC.includes('export const TRANSFER') && CFG_SRC.includes('第 22 轮(拟真度审计 2026-12-18)'), '配置源含第 22 轮段注释');
  ok(CFG_SRC.includes('25 个 Mesh 全部无名') && CFG_SRC.includes('错位 0.22') && CFG_SRC.includes('横向并排'), '配置段注释含旧缺陷留证');
}

// ============================================================
console.log('② 布局纯函数 oracle(transferLayout)');
{
  const L = transferLayout({});
  ok(near(L.halfLen, 2.5) && near(L.halfWid, 0.95), '半长 2.5 / 半宽 0.95');
  // 台架
  ok(near(L.beamBottom, 0.76) && near(L.sideCy, 0.84) && near(L.sideLen, 4.88), '侧梁 0.76~0.92(心 0.84),长 4.88 = 5.0 − 2×0.06');
  ok(near(L.sideCy + 0.08, 0.92) && near(L.sideCy - 0.08, 0.76), '侧梁顶 0.92 = topY / 底 0.76');
  ok(near(L.sideZ, 0.92) && near(L.sideZ + 0.03, 0.95) && near(L.sideZ - 0.03, 0.89), '侧梁心 z ±0.92,外面 ±0.95 / 内面 ±0.89');
  ok(near(L.endX, 2.47) && near(L.endX + 0.03, 2.5) && near(L.endX - 0.03, 2.44), '端梁心 x ±2.47,外面 ±2.5 / 内面 ±2.44');
  ok(near(L.sideLen / 2, 2.44) && near(L.sideLen / 2, L.endX - 0.03), '侧梁端面 2.44 = 端梁内面(围框闭合零间隙)');
  ok(near(L.legX, 2.2) && near(L.legZ, 0.91), '腿心 (±2.20, ±0.91) = 2.5−0.30 / 0.95−0.04');
  ok(near(L.legTop, 0.76) && near(L.legBottom, 0.07) && near(L.legH, 0.69) && near(L.legCy, 0.415), '腿 0.07~0.76(高 0.69,心 0.415)');
  ok(near(L.legTop, L.beamBottom), '腿顶 0.76 = 侧梁底(零间隙)');
  ok(near(L.padCy, 0.01) && near(L.stemCy, 0.05) && near(L.stemTop, 0.08), '地脚垫心 0.01 / 螺杆心 0.05 顶 0.08');
  ok(near(L.stemTop - L.legBottom, 0.01), '螺杆顶 0.08 入腿 0.01');
  ok(near(L.lowerCy, 0.27) && near(L.lowerHalfLen, 2.16) && near(L.lowerZ, 0.91) && near(L.lowerInnerZ, 0.885), '下纵梁 0.24~0.30(心 0.27),长 4.32 半 2.16 @ z ±0.91,内面 0.885');
  ok(near(L.lowerHalfLen, L.legX - 0.04), '下纵梁端面 2.16 = 腿内面(2.20−0.04)');
  ok(near(L.crossX, 1.0) && near(L.chainCy, 0.84) && near(L.chainZ, 0.9725) && near(L.plateX, -2.5015), '下横撑 x ±1.0 / 链罩心 z 0.9725 / 铭牌 x −2.5015');
  ok(near(L.chainZ - 0.0225, 0.95) && near(L.chainZ + 0.0225, 0.995), '链罩 z 0.95~0.995 贴南侧梁外面 0.95');
  ok(near(L.plateX + 0.0015, -2.5), '铭牌内面 −2.5 贴西端梁外面');
  // 辊道
  ok(near(L.rollerCy, 0.86) && near(L.rollerCy + 0.06, 0.92), '辊心 0.86,辊顶 0.92 = 台面');
  ok(near(L.rollerEndZ, 0.85) && near(L.bearingZ, 0.87), '辊端 z ±0.85 / 轴承座心 z ±0.87');
  ok(near(L.bearingZ - 0.02, 0.85) && near(L.bearingZ + 0.02, 0.89), '轴承座内面 0.85 = 辊端 / 外面 0.89 = 侧梁内面');
  ok(L.rollerXs.length === 9 && near(L.rollerXs[0], -2.0) && near(L.rollerXs[4], 0) && near(L.rollerXs[8], 2.0), '辊 x −2.0~2.0 步距 0.5(9 根)');
  ok(near(L.rollerXs[8] + 0.06, 2.06) && near(L.rollerXs[0] - 0.06, -2.06) && 2.06 < 2.44, '首末辊外缘 ±2.06 在端梁内面 ±2.44 内(净 0.38)');
  // 护栏
  ok(near(L.postX, 2.15) && near(L.postZ, 0.92) && near(L.railZ, 0.92), '立柱 x ±2.15(端内 0.35) / 立柱与横杆 z ±0.92(侧梁心)');
  ok(near(L.postBot, 0.92) && near(L.postTop, 1.02) && near(L.postCy, 0.97), '立柱 0.92~1.02(心 0.97)');
  ok(near(L.railBot, 1.02) && near(L.railTop, 1.06) && near(L.railCy, 1.04), '横杆 1.02~1.06(心 1.04)');
  ok(near(L.railTop - 0.92, 0.14) && near(L.railLen, 4.70), '护栏顶 = topY + railH 0.14 = 1.06 / 横杆长 4.70(端内 0.15)');
  ok(near(L.postBot, L.railBot - 0.10), '立柱顶 1.02 = 横杆底(零间隙)');
  // 夹层单元
  ok(near(L.lowerGlassCy, 0.9275) && near(L.lowerTop, 0.935) && near(L.pvbCy, 0.94) && near(L.pvbTop, 0.945), '下玻璃 0.92~0.935 / PVB 0.935~0.945');
  ok(near(L.upperGlassCy, 0.9525) && near(L.stackTop, 0.96), '上玻璃 0.945~0.96(心 0.9525)');
  ok(near(L.pvbCy - L.lowerTop, 0.005) && near(L.pvbTop, L.upperGlassCy - 0.0075), 'PVB 底 0.935 = 下玻璃顶 / PVB 顶 0.945 = 上玻璃底(零间隙)');
  ok(near(L.lowerGlassCy - 0.0075, 0.92), '下玻璃底 0.92 = 辊顶 0.92');
  // 电控箱
  ok(near(L.footDX, 0.19) && near(L.footDZ, 0.14), '柜地脚 (±0.19, ±0.14) = 0.25−0.06 / 0.20−0.06');
  ok(near(L.cPadCy, 0.01) && near(L.cStemCy, 0.05) && near(L.cStemTop, 0.08), '柜地脚垫心 0.01 / 螺杆心 0.05 顶 0.08');
  ok(near(L.plinthY0, 0.08) && near(L.plinthTop, 0.14) && near(L.plinthCy, 0.11) && near(L.plinthW, 0.42) && near(L.plinthD, 0.32), '踢脚 0.08~0.14(心 0.11) 0.42×0.32');
  ok(near(L.bodyH, 0.76) && near(L.bodyCy, 0.52) && near(L.bodyTop, 0.9), '柜体 0.14~0.90(高 0.76 心 0.52)');
  ok(near(L.plinthTop, 0.14) && near(L.bodyCy - L.bodyH / 2, 0.14), '踢脚顶 0.14 = 柜体底');
  ok(near(L.doorX0, -1.72) && near(L.doorX1, -1.48) && near(L.doorCx, -1.6) && near(L.doorCy, 0.52) && near(L.doorH, 0.64), '柜门 x −1.72~−1.48 心 (−1.6, 0.52) 高 0.64');
  ok(near(L.doorZc, 1.756) && near(L.doorFront, 1.762) && near(L.doorFront - 0.012, 1.75), '柜门 z 1.75~1.762(心 1.756) 贴柜体南面 1.75');
  ok(near(L.hingeX, -1.728) && near(L.hingeZ, 1.756) && near(L.hingeX + 0.008, -1.72), '铰链心 (−1.728, 1.756) 筒面切门西缘 −1.72');
  ok(near(L.lockX, -1.515) && near(L.lockZ, 1.771) && near(L.lockZ - 0.009, 1.762), '门锁心 (−1.515, 1.771) 底面贴门面 1.762');
  ok(near(L.hmiCy, 0.72) && near(L.hmiZc, 1.769) && near(L.hmiFront, 1.776) && near(L.scrZc, 1.779) && near(L.scrFront, 1.782), 'HMI 外框 1.762~1.776 / 屏 1.776~1.782');
  ok(near(L.speedCy, 0.55) && near(L.speedZc, 1.766) && near(L.speedFront, 1.77), '变频数显心 0.55, z 1.762~1.770');
  ok(L.btnXs.length === 3 && near(L.btnXs[0], -1.66) && near(L.btnXs[1], -1.6) && near(L.btnXs[2], -1.54) && near(L.btnZc, 1.769), '按钮 x −1.66/−1.60/−1.54, z 心 1.769');
  ok(near(L.estStemH, 0.01) && near(L.estCapH, 0.012) && near(L.estStemH + L.estCapH, 0.022), '急停头 杆 0.010 + 帽 0.012 = headH 0.022');
  ok(near(L.estBaseZc, 1.765) && near(L.estStemZc, 1.773) && near(L.estCapZc, 1.784) && near(L.estFront, 1.79), '急停 z 1.762~1.768 / 1.768~1.778 / 1.778~1.790(前端 1.79)');
  ok(near(L.plateZc, 1.7635) && near(L.plateZc - 0.0015, 1.762), '柜门铭牌心 1.7635 贴门面 1.762');
  ok(near(L.beaconX, -1.6) && near(L.beaconZ, 1.55) && near(L.bBaseCy, 0.91) && near(L.bPoleCy, 0.97), '灯柱 (−1.6, 1.55): 底座心 0.91 / 灯杆心 0.97');
  ok(near(L.bLampY0, 1.05) && near(L.bLampStep, 0.06) && near(L.bCapCy, 1.208) && near(L.beaconTop, 1.216), '灯段心 1.05/1.11/1.17 / 灯帽心 1.208 / 顶 1.216');
  ok(near(L.bBaseCy - 0.01, 0.9) && near(L.bPoleCy - 0.05, 0.92) && near(L.bLampY0 - 0.03, 1.02) && near(L.bCapCy - 0.008, 1.2), '灯柱零间隙链 0.90→0.92→1.02→1.20→1.216');
}

// ============================================================
console.log('③ 旧缺陷留证(旧 transition-conveyor.js 数值)');
{
  ok(near(0.92 - 0.5, 0.42) && near(0.92 - 0.92 + 0.5 / 2 - 0.25, 0) && near(0.92 - 0.25, 0.67), '旧侧板 0.5 高 心 0.67(y 0.42~0.92)');
  ok(near(0.92 - 0.5, 0.42) && near(0.92 - 0.5, 0.42), '旧支腿高 legH = 0.92−0.5 = 0.42(0~0.42)');
  ok(near(1.9 / 2 - 0.35, 0.6) && near(0.6 + 0.05, 0.65) && near(1.9 / 2 - 0.04 - 0.04, 0.87), '旧支腿 z 心 ±0.60(0.55~0.65) / 侧板内面 0.87');
  ok(near(0.87 - 0.65, 0.22), '旧支腿顶 0.42 与侧板底 0.42 等高于 z ±0.60,但侧板在 z 0.87~0.95 错位 0.22(腿顶悬空无承托)');
  ok(near(0.92 - 0.15 - 0.08, 0.69) && near(0.69 + 0.15, 0.84), '旧端板 0.08×0.3×1.9 @ y 0.69(0.54~0.84)');
  ok(near(0.92 - 0.84, 0.08) && near(5.0 / 2 - 0.04, 2.46) && near(2.46 - 0.04, 2.42), '旧端板顶 0.84 距侧板顶 0.92 差 0.08,x 2.42~2.50');
  ok(near(2.5 - 2.42, 0.08) && near(0.92 - 0.42, 0.5), '旧端板与侧板四角重叠区 0.08×0.30×0.08(互穿)');
  ok(near(1.9 / 2 - 0.04 - 0.04, 0.87) && near(1.7 / 2, 0.85) && near(0.87 - 0.85, 0.02), '旧辊端 z ±0.85 距侧板内面 0.87 悬空 0.02(无轴承座)');
  ok(near(1.9 / 2 + 0.02, 0.97) && near(0.97 - 0.015, 0.955) && near(0.955 - 0.95, 0.005), '旧护栏心 z ±0.97(内面 0.955)距侧板外面 0.95 悬空 0.005');
  ok(near(5.0 / 2 - 0.12, 2.38) && near(0.97 + 0.02, 0.99) && near(0.99 - 0.95, 0.04), '旧护栏立柱 0.04 方 @ (±2.38, ±0.97) z 0.95~0.99');
  ok(near(0.92 + 0.14 - 0.92, 0.14) && near(0.92 + 0.07, 0.99) && near(0.99 - 0.07, 0.92), '旧立柱/横杆 y 同为 0.92~1.06 → 立柱与横杆完全互穿');
  ok(near(0.92 + 0.015 * 2 + 0.01 + 0.015 / 2, 0.9675) && near(0.9675 - 0.0075, 0.96), '旧上玻璃心 0.9675(0.96~0.975,公式多算一层 t)');
  ok(near(0.92 + 0.015 + 0.01, 0.945) && near(0.96 - 0.945, 0.015), '旧上玻璃底 0.96 距 PVB 顶 0.945 悬空 0.015');
  ok(near(0.9 / 2, 0.45) && near(-1.6 + 0.02, -1.58) && near(-1.58 - (-1.6), 0.02), '旧电控箱直落地 0~0.90,触控屏心 x −1.58 偏心 0.02');
  ok(near(0.9 * 0.62, 0.558) && near(0.9 * 0.38, 0.342), '旧触控屏心 0.558 / 变频数显心 0.342');
  ok(near(0.9 + 0.04, 0.94) && near(0.94 - 0.03, 0.91) && near(0.91 - 0.9, 0.01), '旧三色灯心 0.94(r 0.025, 0.91~0.97)底距箱顶 0.90 悬空 0.01');
  ok(near((-1.6 + 0.1) - (-1.6 - 0.1), 0.2) && near(0.1 - 0.025 - 0.025, 0.05), '旧三色灯横向并排(-1.7/−1.6/−1.5)灯间缝 0.05、非立式叠装');
  ok(SRC.includes('25 个 Mesh 全部无名') && SRC.includes('错位 0.22') && SRC.includes('悬空 0.02') && SRC.includes('悬空 0.005'), '源码头注释留证(25/无名 + 错位 0.22 + 悬空 0.02/0.005)');
  ok(SRC.includes('0.08×0.30×0.08') && SRC.includes('悬空 0.015') && SRC.includes('横向并排') && SRC.includes('灯间缝 0.05'), '源码头注释留证(角部互穿 + 悬空 0.015 + 横向并排/灯间缝 0.05)');
  ok(SRC.includes('多算一层 t') && SRC.includes('悬空 0.01') && CFG_SRC.includes('悬空 0.015'), '头注释/配置注释留证上玻璃悬空 0.015 与三色灯悬空 0.01');
}

// ============================================================
console.log('④ node 直构:createTransitionConveyor');
{
  const scene = new THREE.Scene();
  const { root, joints } = createTransitionConveyor(scene);
  ok(root.name === '过渡输送机' && scene.children.includes(root), '根组 过渡输送机 挂入场景');
  ok(near(root.position.x, 24.5) && near(root.position.y, 0) && near(root.position.z, 26) && root.rotation.y === 0, '根组落位 (24.5, 0, 26) ry 0');
  ok(root.children.length === 5, '根组 5 个子组(机身/辊道/护栏/夹层单元/电控箱)');
  const g1 = root.getObjectByName('过渡输送机机身'), g2 = root.getObjectByName('过渡输送辊道(InstancedMesh)');
  const g3 = root.getObjectByName('输送护栏'), g4 = root.getObjectByName('过渡夹层单元'), g5 = root.getObjectByName('变频电控箱');
  ok(!!g1 && !!g2 && !!g3 && !!g4 && !!g5, '五个子组命名齐全');
  ok(g1.children.length === 22 && g2.children.length === 19 && g3.children.length === 6 && g4.children.length === 3 && g5.children.length === 30, '子组子件数 22 / 19 / 6 / 3 / 30');
  root.updateMatrixWorld(true);
  const C = collect(root);
  ok(C.unnamed === 0 && C.count === 80, `80 Mesh 全部命名(未命名 ${C.unnamed})`);
  const expect = {
    '侧梁-': 2, '端梁-': 2, '支腿-': 4, '地脚垫-': 4, '地脚螺杆-': 4, '下纵梁-': 2, '下横撑-': 2,
    链传动罩: 1, 设备铭牌: 1, 过渡输送辊筒: 1, 轴承座: 18, 护栏立柱: 4, '护栏-': 2,
    夹层下玻璃: 1, 夹层PVB胶片: 1, 夹层上玻璃: 1,
    '柜地脚垫-': 4, '柜地脚螺杆-': 4, 柜踢脚: 1, 柜体: 1, 门铰链: 2, 门锁: 1,
    'HMI 外框': 1, 'HMI 触摸屏': 1, 变频数显: 1, 按钮: 3, 急停底座: 1, 急停头: 2, 柜门铭牌: 1,
    灯柱底座: 1, 灯杆: 1, 信号灯: 3, 灯帽: 1,
  };
  const bad = [];
  for (const [n, k] of Object.entries(expect)) {
    const got = pre(C, n);
    if (got !== k) bad.push(`${n}:${got}≠${k}`);
  }
  ok(bad.length === 0, `逐类/前缀构件计数(${Object.keys(expect).length + 1} 类)${bad.length ? ' 偏差: ' + bad.join(',') : ''}`);
  ok(cnt(C, '柜门') === 1 && cnt(C, '柜门铭牌') === 1 && pre(C, '护栏-') === 2, '柜门/柜门铭牌/护栏- 精确计数(前缀不串)');
  // 台架几何
  ok(bb(one(C, '侧梁-北'), 22.06, 26.94, 0.76, 0.92, 25.05, 25.11), '侧梁-北 x 22.06~26.94 / y 0.76~0.92 / z 25.05~25.11');
  ok(bb(one(C, '侧梁-南'), 22.06, 26.94, 0.76, 0.92, 26.89, 26.95), '侧梁-南 z 26.89~26.95');
  ok(bb(one(C, '端梁-西'), 22.0, 22.06, 0.76, 0.92, 25.05, 26.95), '端梁-西 x 22.00~22.06 / z 25.05~26.95');
  ok(bb(one(C, '端梁-东'), 26.94, 27.0, 0.76, 0.92, 25.05, 26.95), '端梁-东 x 26.94~27.00');
  ok(near(par(one(C, '端梁-西')).width, 0.06) && near(par(one(C, '端梁-西')).height, 0.16) && near(par(one(C, '端梁-西')).depth, 1.9), '端梁 0.06×0.16×1.9');
  ok(near(boxOf(one(C, '侧梁-北')).max.x, boxOf(one(C, '端梁-东')).min.x) && near(boxOf(one(C, '侧梁-北')).min.x, boxOf(one(C, '端梁-西')).max.x), '侧梁端面 = 端梁内面(围框闭合)');
  ok(near(boxOf(one(C, '侧梁-北')).max.y, boxOf(one(C, '端梁-西')).max.y) && near(boxOf(one(C, '侧梁-北')).max.y, 0.92), '侧梁顶 = 端梁顶 = 0.92');
  ok(bb(one(C, '支腿-西北'), 22.26, 22.34, 0.07, 0.76, 25.05, 25.13), '支腿-西北 x 22.26~22.34 / y 0.07~0.76 / z 25.05~25.13');
  ok(bb(one(C, '支腿-东南'), 26.66, 26.74, 0.07, 0.76, 26.87, 26.95), '支腿-东南 x 26.66~26.74 / z 26.87~26.95');
  ok(near(par(one(C, '支腿-西北')).width, 0.08) && near(boxOf(one(C, '支腿-西北')).max.y, boxOf(one(C, '侧梁-北')).min.y), '支腿 0.08 方,顶 0.76 = 侧梁底');
  const padNW = boxOf(one(C, '地脚垫-西北')), stemNW = boxOf(one(C, '地脚螺杆-西北'));
  ok(near(padNW.min.y, 0, 1e-6) && near(padNW.max.y, 0.02, 1e-6) && near(stemNW.min.y, 0.02, 1e-6) && near(stemNW.max.y, 0.08, 1e-6), '地脚垫 0~0.02 / 螺杆 0.02~0.08');
  ok(near(stemNW.max.y - boxOf(one(C, '支腿-西北')).min.y, 0.01, 1e-6), '螺杆顶 0.08 入腿 0.01(腿底 0.07)');
  ok(near((padNW.min.x + padNW.max.x) / 2, 22.3, 1e-6) && near((padNW.min.z + padNW.max.z) / 2, 25.09, 1e-6), '地脚垫心 (22.30, 25.09) = 腿心');
  ok(near(padNW.max.x - padNW.min.x, 0.0975, 2e-3) && near(stemNW.max.x - stemNW.min.x, 0.0235, 2e-3), '地脚垫 φ0.10(14 边形 0.0975) / 螺杆 φ0.024(16 边形 0.0235)');
  ok(bb(one(C, '下纵梁-北'), 22.34, 26.66, 0.24, 0.3, 25.065, 25.115), '下纵梁-北 x 22.34~26.66 / y 0.24~0.30 / z 25.065~25.115');
  ok(bb(one(C, '下横撑-西'), 23.475, 23.525, 0.24, 0.3, 25.115, 26.885), '下横撑-西 x 23.475~23.525 / z 25.115~26.885');
  ok(near(boxOf(one(C, '下纵梁-北')).min.x, boxOf(one(C, '支腿-西北')).max.x) && near(boxOf(one(C, '下横撑-西')).min.z, boxOf(one(C, '下纵梁-北')).max.z), '下纵梁端面 = 腿内面 / 下横撑端面 = 下纵梁内面');
  ok(bb(one(C, '链传动罩'), 22.5, 26.9, 0.79, 0.89, 26.95, 26.995), '链传动罩 x 22.50~26.90 / y 0.79~0.89 / z 26.95~26.995');
  ok(near(boxOf(one(C, '链传动罩')).min.z, boxOf(one(C, '侧梁-南')).max.z), '链罩内面 26.95 = 南侧梁外面');
  ok(bb(one(C, '设备铭牌'), 21.997, 22.0, 0.81, 0.87, 25.92, 26.08), '设备铭牌 x 21.997~22.00 / y 0.81~0.87 / z 25.92~26.08');
  ok(near(boxOf(one(C, '设备铭牌')).max.x, boxOf(one(C, '端梁-西')).min.x), '铭牌内面 22.00 = 西端梁外面');
  // 辊道
  const im = joints.rollers;
  ok(im && im.isInstancedMesh && im === one(C, '过渡输送辊筒(InstancedMesh×9)') && im.count === 9, 'joints.rollers = InstancedMesh ×9(命名)');
  ok(im.name === '过渡输送辊筒(InstancedMesh×9)' && im.userData.roller.axis === 'z', '辊筒 IM 名称 + 纵轴 z');
  const rp = im.userData.roller.pos;
  ok(rp.length === 27 && near(rp[0], -2) && near(rp[1], 0.86) && near(rp[2], 0) && near(rp[24], 2) && near(rp[25], 0.86), '辊心 (−2.0, 0.86, 0) … (2.0, 0.86, 0) 沿 X 排布');
  const imB = boxOf(im);
  ok(near(imB.max.y, 0.92, 1e-3) && near(imB.min.y, 0.8, 1e-3), '辊筒 y 0.80~0.92(顶 = 台面 0.92)');
  ok(near(imB.min.z, 25.15, 1e-3) && near(imB.max.z, 26.85, 1e-3), '辊身 z 25.15~26.85(长 1.7,端 z ±0.85)');
  ok(spinRollers(im, 0.5) === true && near(im.userData.roller.spin, 0.5), 'spinRollers(0.5) 成功,spin 记录 0.5');
  const m0 = new THREE.Matrix4();
  im.getMatrixAt(0, m0);
  ok(near(m0.elements[12], -2, 1e-6) && near(m0.elements[13], 0.86, 1e-6) && near(m0.elements[14], 0, 1e-6), '自转后第 1 辊辊心位置不变 (−2.0, 0.86, 0)');
  ok(near(m0.elements[1], Math.sin(0.5), 1e-4) && near(m0.elements[0], Math.cos(0.5), 1e-4) && near(m0.elements[2], 0, 1e-6), '第 1 辊姿态绕 Z 自转 0.5 rad(元素 cos/sin,无翻跟头)');
  ok(bb(one(C, '轴承座-1-北'), 22.465, 22.535, 0.81, 0.91, 25.11, 25.15), '轴承座-1-北 x 22.465~22.535 / y 0.81~0.91 / z 25.11~25.15');
  ok(bb(one(C, '轴承座-9-南'), 26.465, 26.535, 0.81, 0.91, 26.85, 26.89), '轴承座-9-南 x 26.465~26.535 / z 26.85~26.89');
  ok(near(boxOf(one(C, '轴承座-1-北')).min.z, boxOf(one(C, '侧梁-北')).max.z) && near(boxOf(one(C, '侧梁-北')).max.z, 25.11, 1e-6) && near(boxOf(one(C, '轴承座-1-北')).max.z, 25.15, 1e-6), '轴承座外面 25.11 = 侧梁内面 / 内面 25.15 = 辊端');
  ok(near(par(one(C, '轴承座-5-北')).width, 0.07) && near(par(one(C, '轴承座-5-北')).height, 0.10) && near(par(one(C, '轴承座-5-北')).depth, 0.04), '轴承座 0.07×0.10×0.04');
  ok(near((boxOf(one(C, '轴承座-5-北')).min.y + boxOf(one(C, '轴承座-5-北')).max.y) / 2, 0.86, 1e-6), '轴承座心 y 0.86 = 辊轴心');
  // 护栏
  ok(bb(one(C, '护栏立柱-西北'), 22.33, 22.37, 0.92, 1.02, 25.06, 25.10), '护栏立柱-西北 x 22.33~22.37 / y 0.92~1.02 / z 25.06~25.10');
  ok(bb(one(C, '护栏-北'), 22.15, 26.85, 1.02, 1.06, 25.055, 25.105), '护栏-北 x 22.15~26.85 / y 1.02~1.06 / z 25.055~25.105');
  ok(near(boxOf(one(C, '护栏立柱-西北')).min.y, boxOf(one(C, '侧梁-北')).max.y), '立柱底 0.92 = 侧梁顶');
  ok(near(boxOf(one(C, '护栏-北')).min.y, boxOf(one(C, '护栏立柱-西北')).max.y), '横杆底 1.02 = 立柱顶');
  ok(near(boxOf(one(C, '护栏-北')).max.y - 0.92, 0.14), '护栏顶 1.06 = topY + railH 0.14');
  ok(near(colorOf(one(C, '护栏-北')), 0xe0b53a) && near(colorOf(one(C, '护栏立柱-西北')), 0xe0b53a), '护栏安全警示黄 0xe0b53a');
  // 夹层单元
  ok(joints.glass === g4 && joints.glass.name === '过渡夹层单元', 'joints.glass = 过渡夹层单元组');
  ok(bb(one(C, '夹层下玻璃'), 23.8, 25.2, 0.92, 0.935, 25.55, 26.45), '夹层下玻璃 x 23.8~25.2 / y 0.92~0.935 / z 25.55~26.45');
  ok(bb(one(C, '夹层PVB胶片'), 23.8, 25.2, 0.935, 0.945, 25.55, 26.45), '夹层PVB胶片 y 0.935~0.945');
  ok(bb(one(C, '夹层上玻璃'), 23.8, 25.2, 0.945, 0.96, 25.55, 26.45), '夹层上玻璃 y 0.945~0.96');
  ok(near(boxOf(one(C, '夹层下玻璃')).min.y, boxOf(im).max.y, 1e-3), '下玻璃底 0.92 = 辊筒顶 0.92(承托零间隙)');
  ok(near(boxOf(one(C, '夹层PVB胶片')).min.y, boxOf(one(C, '夹层下玻璃')).max.y) && near(boxOf(one(C, '夹层PVB胶片')).max.y, boxOf(one(C, '夹层上玻璃')).min.y), '三层玻璃/PVB 零间隙叠合');
  const gOpt = one(C, '夹层下玻璃').material;
  ok(gOpt.transparent && gOpt.opacity === 0.55 && gOpt.side === THREE.DoubleSide && near(colorOf(one(C, '夹层PVB胶片')), 0x9fd4e8), '玻璃/PVB 半透明材质透传');
  joints.glass.position.x = 0.8;
  root.updateMatrixWorld(true);
  ok(near(boxOf(one(C, '夹层下玻璃')).min.x, 24.6) && near(boxOf(one(C, '夹层下玻璃')).max.x, 26.0), 'joints.glass.position.x = 0.8 → 玻璃组沿 X 平移(演示节拍兼容)');
  joints.glass.position.x = 0;
  root.updateMatrixWorld(true);
  ok(near(boxOf(one(C, '夹层下玻璃')).min.x, 23.8), '玻璃组 x 复位 0');
  // 电控箱
  const padC = boxOf(one(C, '柜地脚垫-西北')), stemC = boxOf(one(C, '柜地脚螺杆-西北'));
  ok(near(padC.min.y, 0, 1e-6) && near(padC.max.y, 0.02, 1e-6) && near(stemC.min.y, 0.02, 1e-6) && near(stemC.max.y, 0.08, 1e-6), '柜地脚垫 0~0.02 / 螺杆 0.02~0.08');
  ok(near((padC.min.x + padC.max.x) / 2, 22.71, 1e-6) && near((padC.min.z + padC.max.z) / 2, 27.41, 1e-6), '柜地脚-西北 心 (22.71, 27.41) = 柜心 (−0.19, −0.14)');
  ok(bb(one(C, '柜踢脚'), 22.69, 23.11, 0.08, 0.14, 27.39, 27.71), '柜踢脚 x 22.69~23.11 / y 0.08~0.14 / z 27.39~27.71');
  ok(bb(one(C, '柜体'), 22.65, 23.15, 0.14, 0.9, 27.35, 27.75), '柜体 x 22.65~23.15 / y 0.14~0.90 / z 27.35~27.75');
  ok(near(boxOf(one(C, '柜踢脚')).max.y, boxOf(one(C, '柜体')).min.y) && near(boxOf(one(C, '柜踢脚')).min.y, stemC.max.y), '柜脚顶 0.08 = 踢脚底 / 踢脚顶 0.14 = 柜体底');
  ok(bb(one(C, '柜门'), 22.78, 23.02, 0.2, 0.84, 27.75, 27.762), '柜门 x 22.78~23.02 / y 0.20~0.84 / z 27.75~27.762');
  ok(near(boxOf(one(C, '柜门')).min.z, boxOf(one(C, '柜体')).max.z), '柜门内面 27.75 = 柜体南面');
  const hgL = boxOf(one(C, '门铰链-下')), hgU = boxOf(one(C, '门铰链-上'));
  ok(bb(one(C, '门铰链-下'), 22.7642, 22.7798, 0.295, 0.345, 27.748, 27.764, 2e-3), '门铰链-下 x 22.764~22.780 / y 0.295~0.345 / z 27.748~27.764');
  ok(bb(one(C, '门铰链-上'), 22.7642, 22.7798, 0.695, 0.745, 27.748, 27.764, 2e-3), '门铰链-上 y 0.695~0.745');
  ok(near(hgL.max.x, boxOf(one(C, '柜门')).min.x, 2e-3) && near(hgU.max.x, hgL.max.x), '铰链筒面切柜门西缘 22.78(14 边形内接)');
  ok(bb(one(C, '门锁'), 22.9733, 22.9967, 0.508, 0.532, 27.762, 27.78, 2e-3), '门锁 x 22.973~22.997 / y 0.508~0.532 / z 27.762~27.780');
  ok(near(boxOf(one(C, '门锁')).min.z, boxOf(one(C, '柜门')).max.z), '门锁底面 27.762 = 柜门外面');
  ok(bb(one(C, 'HMI 外框'), 22.77, 23.03, 0.62, 0.82, 27.762, 27.776), 'HMI 外框 x 22.77~23.03 / y 0.62~0.82 / z 27.762~27.776');
  ok(bb(one(C, 'HMI 触摸屏'), 22.79, 23.01, 0.64, 0.8, 27.776, 27.782), 'HMI 触摸屏 x 22.79~23.01 / y 0.64~0.80 / z 27.776~27.782');
  ok(near(boxOf(one(C, 'HMI 外框')).min.z, boxOf(one(C, '柜门')).max.z) && near(boxOf(one(C, 'HMI 触摸屏')).min.z, boxOf(one(C, 'HMI 外框')).max.z), 'HMI 外框贴门面 27.762 / 屏贴外框 27.776');
  ok(near(colorOf(one(C, 'HMI 触摸屏')), 0x1f2a36) && one(C, 'HMI 触摸屏').material.emissiveIntensity === 0.5, '触控屏 0x1f2a36 自发光 0.5');
  ok(bb(one(C, '变频数显'), 22.83, 22.97, 0.515, 0.585, 27.762, 27.77), '变频数显 x 22.83~22.97 / y 0.515~0.585 / z 27.762~27.770');
  ok(near(colorOf(one(C, '变频数显')), 0x2c5f8a) && one(C, '变频数显').material.emissiveIntensity === 0.7, '变频数显 0x2c5f8a 自发光 0.7');
  ok(bb(one(C, '按钮-1'), 22.8244, 22.8556, 0.344, 0.376, 27.762, 27.776, 2e-3), '按钮-1 x 22.824~22.856 / y 0.344~0.376 / z 27.762~27.776');
  ok(near((boxOf(one(C, '按钮-1')).min.x + boxOf(one(C, '按钮-1')).max.x) / 2, 22.84, 2e-3) && near((boxOf(one(C, '按钮-3')).min.x + boxOf(one(C, '按钮-3')).max.x) / 2, 22.96, 2e-3), '按钮-1/3 心 x 22.84 / 22.96(间距 0.06)');
  ok(near(colorOf(one(C, '按钮-1')), 0x2fae5e) && near(colorOf(one(C, '按钮-2')), 0xd9534f) && near(colorOf(one(C, '按钮-3')), 0xe0b53a), '按钮 绿/红/黄 配色');
  ok(bb(one(C, '急停底座'), 22.858, 22.942, 0.228, 0.312, 27.762, 27.768, 2e-3), '急停底座 x 22.858~22.942 / y 0.228~0.312 / z 27.762~27.768');
  ok(bb(one(C, '急停头-杆'), 22.8786, 22.9214, 0.248, 0.292, 27.768, 27.778, 2e-3), '急停头-杆 x 22.879~22.921 / y 0.248~0.292 / z 27.768~27.778');
  ok(bb(one(C, '急停头-帽'), 22.87, 22.93, 0.24, 0.3, 27.778, 27.79, 2e-3), '急停头-帽 x 22.870~22.930 / y 0.240~0.300 / z 27.778~27.790');
  ok(near(boxOf(one(C, '急停头-杆')).min.z, boxOf(one(C, '急停底座')).max.z) && near(boxOf(one(C, '急停头-帽')).min.z, boxOf(one(C, '急停头-杆')).max.z), '急停 底座→杆→帽 z 向零间隙叠接');
  ok(near(colorOf(one(C, '急停底座')), 0xe0b53a) && near(colorOf(one(C, '急停头-帽')), 0xd54b3a), '急停 黄底 0xe0b53a / 红帽 0xd54b3a');
  ok(bb(one(C, '柜门铭牌'), 22.85, 22.95, 0.443, 0.477, 27.762, 27.765), '柜门铭牌 x 22.85~22.95 / y 0.443~0.477 / z 27.762~27.765');
  ok(bb(one(C, '灯柱底座'), 22.8659, 22.9341, 0.9, 0.92, 27.515, 27.585, 1e-3), '灯柱底座 x 22.866~22.934 / y 0.90~0.92 / z 27.515~27.585');
  ok(bb(one(C, '灯杆'), 22.8883, 22.9117, 0.92, 1.02, 27.538, 27.562, 1e-3), '灯杆 x 22.888~22.912 / y 0.92~1.02');
  ok(bb(one(C, '信号灯-绿'), 22.8708, 22.9292, 1.02, 1.08, 27.52, 27.58, 1e-3), '信号灯-绿 y 1.02~1.08');
  ok(bb(one(C, '信号灯-黄'), 22.8708, 22.9292, 1.08, 1.14, 27.52, 27.58, 1e-3), '信号灯-黄 y 1.08~1.14');
  ok(bb(one(C, '信号灯-红'), 22.8708, 22.9292, 1.14, 1.2, 27.52, 27.58, 1e-3), '信号灯-红 y 1.14~1.20');
  ok(bb(one(C, '灯帽'), 22.8766, 22.9234, 1.2, 1.216, 27.526, 27.574, 1e-3), '灯帽 x 22.877~22.923 / y 1.20~1.216');
  ok(near(boxOf(one(C, '灯柱底座')).min.y, boxOf(one(C, '柜体')).max.y) && near(boxOf(one(C, '灯杆')).min.y, boxOf(one(C, '灯柱底座')).max.y), '灯柱底座底 0.90 = 柜体顶 / 底座顶 0.92 = 灯杆底');
  ok(near(boxOf(one(C, '信号灯-绿')).min.y, boxOf(one(C, '灯杆')).max.y) && near(boxOf(one(C, '信号灯-黄')).min.y, boxOf(one(C, '信号灯-绿')).max.y) && near(boxOf(one(C, '灯帽')).min.y, boxOf(one(C, '信号灯-红')).max.y), '灯杆顶 1.02 = 绿灯底 / 绿→黄→红→灯帽 零间隙叠接');
  ok(near(colorOf(one(C, '信号灯-绿')), 0x2fae5e) && near(colorOf(one(C, '信号灯-黄')), 0xe0b53a) && near(colorOf(one(C, '信号灯-红')), 0xd54b3a), '三色灯 绿/黄/红 配色');
  ok(one(C, '信号灯-绿').material.emissiveIntensity === 0.8 && one(C, '信号灯-绿').material !== one(C, '信号灯-黄').material, '三色灯独立自发光材质(0.8)');
  // 包络
  const env = boxOf(root);
  ok(near(env.min.x, 21.997, 1e-3) && near(env.max.x, 27.0, 1e-6) && near(env.min.y, 0, 1e-6) && near(env.max.y, 1.216, 1e-6) && near(env.min.z, 25.04, 1e-3) && near(env.max.z, 27.79, 1e-3), '根包络 [21.997, 0, 25.04] ~ [27.0, 1.216, 27.79]');
  ok(near(boxOf(root.getObjectByName('变频电控箱')).min.z, 27.35, 1e-3) && boxOf(root.getObjectByName('变频电控箱')).min.z - boxOf(one(C, '链传动罩')).max.z > 0.3, '电控箱北面 27.35 距链罩南面 26.995 留 0.355(不侵入机身)');
}

// ============================================================
console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function transferLayout(cfg = TRANSFER)') && SRC.includes('export function createTransitionConveyor(scene, cfg = TRANSFER)'), '导出 transferLayout / createTransitionConveyor 均带 cfg = TRANSFER 默认参数');
  ok(!SRC.includes('SphereGeometry'), '无 SphereGeometry(全 Box/Cylinder 工程构件)');
  ok((SRC.match(/new THREE\.Mesh\(/g) || []).length === 1 && SRC.includes('m.name = name'), '仅 mk 一处 new THREE.Mesh(,强制 m.name = name');
  ok((SRC.match(/if \(!cfg \|\| !cfg\.frame\) cfg = TRANSFER;/g) || []).length >= 3, '缺配置兜底 ≥3 处(createMaterials/transferLayout/createTransitionConveyor)');
  ok(SRC.includes('createRollerInstanced({') && SRC.includes('name: `过渡输送辊筒(InstancedMesh×${c.rollerCount})`'), '辊道经 createRollerInstanced 合批并显式命名');
  ok(!SRC.includes('im.rotation') && SRC.includes('spinRollers 逐根绕自身纵轴自转'), '源码不直接写 IM rotation(自转由主循环 spinRollers 负责)');
  ok(SRC.includes('root.position.set(d.pos.x, 0, d.pos.z)') && SRC.includes('if (d.pos.ry) root.rotation.y = d.pos.ry'), '落位 root.position/rotation 由 pos 驱动');
  ok(SRC.includes('return { root, joints: { rollers, glass }, scene };'), '返回 { root, joints: { rollers, glass }, scene }(main.js/__TRANSFER__ 兼容)');
  ok(SRC.includes("g.name = '过渡夹层单元'") && SRC.includes("glassGroup") === false && SRC.includes('const glass = addStack(root, mats, cfg, L);'), 'joints.glass = 夹层单元组');
  ok(SRC.includes('function cylX(') && SRC.includes('function cylZ(') && SRC.includes('function cylY('), '圆柱辅助 cylX/cylZ/cylY 齐备');
  const names = ['过渡输送机', '过渡输送机机身', '侧梁-', '端梁-', '支腿-', '地脚垫-', '地脚螺杆-', '下纵梁-', '下横撑-',
    '链传动罩', '设备铭牌', '过渡输送辊道(InstancedMesh)', '轴承座-', '输送护栏', '护栏立柱-', '护栏-',
    '夹层下玻璃', '夹层PVB胶片', '夹层上玻璃', '变频电控箱', '柜地脚垫-', '柜地脚螺杆-', '柜踢脚', '柜体', '柜门',
    '门铰链-下', '门铰链-上', '门锁', 'HMI 外框', 'HMI 触摸屏', '变频数显', '按钮-', '急停底座', '急停头-杆', '急停头-帽',
    '柜门铭牌', '灯柱底座', '灯杆', '信号灯-', '灯帽'];
  const miss = names.filter((n) => !SRC.includes(n));
  ok(miss.length === 0, `构件/子组名字面量 ${names.length} 项齐全${miss.length ? ' 缺: ' + miss.join(',') : ''}`);
  ok(SRC.includes('第 22 轮(拟真度审计 2026-12-18)') && CFG_SRC.includes('第 22 轮(拟真度审计 2026-12-18)'), '源/配置均含第 22 轮审计注释');
  ok(SRC.includes('T-121') && SRC.includes('去品牌化') && SRC.includes('关节(供 T-035 骨骼封装 / 巡检探针复用)') && SRC.includes('joints.rollers') && SRC.includes('joints.glass'), '保留 T-121/去品牌化/关节说明头注释');
  ok(SRC.includes('GD2500') && SRC.includes('链传送') && SRC.includes('高速转送离室'), '保留工艺依据注释');
  ok(SRC.includes('const CORNERS = [') && SRC.includes('function addFrame(') && SRC.includes('function addRollers(') && SRC.includes('function addGuardrail(') && SRC.includes('function addStack(') && SRC.includes('function addCabinet('), '五个分件构建函数齐备');
}

// ============================================================
console.log('⑥ 构造输入变异');
{
  // 甲:长台 + 宽台(等比放宽辊长) + 11 辊 + 台高 1.0
  const cA = clone(TRANSFER);
  cA.frame.len = 6.2; cA.frame.wid = 2.2; cA.frame.legInsetX = 0.4; cA.frame.topY = 1.0;
  cA.conveyor.rollerCount = 11; cA.conveyor.rollerStart = -2.5; cA.conveyor.rollerLen = 2.0;
  const LA = transferLayout(cA);
  ok(near(LA.halfLen, 3.1) && near(LA.sideLen, 6.08) && near(LA.endX, 3.07) && near(LA.legX, 2.7), '甲:半长 3.1 / 侧梁 6.08 / 端梁心 3.07 / 腿心 2.7');
  ok(near(LA.lowerHalfLen, 2.66) && near(LA.postX, 2.75) && near(LA.railLen, 5.9), '甲:下纵梁半 2.66 / 立柱心 2.75 / 横杆 5.90');
  ok(near(LA.sideZ, 1.07) && near(LA.legZ, 1.06) && near(LA.chainZ, 1.1225) && near(LA.bearingZ, 1.02), '甲:侧梁心 1.07 / 腿心 1.06 / 链罩心 1.1225 / 轴承座心 1.02');
  ok(LA.rollerXs.length === 11 && near(LA.rollerXs[0], -2.5) && near(LA.rollerXs[10], 2.5), '甲:辊 11 根 −2.5~2.5');
  ok(near(LA.beamBottom, 0.84) && near(LA.legTop, 0.84) && near(LA.legH, 0.77) && near(LA.legCy, 0.455), '甲:侧梁底 0.84 = 腿顶 / 腿高 0.77 心 0.455');
  ok(near(LA.rollerCy, 0.94) && near(LA.postTop, 1.1) && near(LA.railTop, 1.14), '甲:辊心 0.94 / 立柱顶 1.10 / 护栏顶 1.14');
  ok(near(LA.lowerGlassCy, 1.0075) && near(LA.stackTop, 1.04), '甲:夹层 1.0~1.04(下玻璃心 1.0075)');
  {
    const scene = new THREE.Scene();
    const { root } = createTransitionConveyor(scene, cA);
    root.updateMatrixWorld(true);
    const C = collect(root);
    ok(C.unnamed === 0 && C.count === 84, `甲直构:84 Mesh 全命名(轴承座 22,未命名 ${C.unnamed})`);
    ok(pre(C, '轴承座') === 22 && cnt(C, '过渡输送辊筒(InstancedMesh×11)') === 1, '甲直构:轴承座 22 / IM 名称含 ×11');
    ok(bb(one(C, '侧梁-北'), 21.46, 27.54, 0.84, 1.0, 24.9, 24.96, 1e-3), '甲直构:侧梁-北 x 21.46~27.54 / y 0.84~1.0 / z 24.90~24.96');
    ok(bb(one(C, '夹层下玻璃'), 23.8, 25.2, 1.0, 1.015, 25.55, 26.45), '甲直构:夹层下玻璃 y 1.0~1.015(x 23.8~25.2)');
    ok(near(boxOf(one(C, '地脚垫-西北')).min.y, 0, 1e-6) && near(boxOf(one(C, '支腿-西北')).max.y, 0.84, 1e-6), '甲直构:地脚仍落地 0,腿顶随侧梁底升至 0.84');
    ok(near(boxOf(root.getObjectByName('变频电控箱')).max.y, 1.216, 1e-6) && near(boxOf(root).max.y, 1.216, 1e-6), '甲直构:电控箱/灯柱不随台高动(顶仍 1.216)');
    const env = boxOf(root);
    ok(near(env.min.x, 21.397, 1e-3) && near(env.max.x, 27.6, 1e-6) && near(env.min.z, 24.89, 1e-3), '甲直构:包络 x 21.397(铭牌外面)~27.6 / z 北 24.89(地脚垫外缘)');
  }
  // 乙:落位平移 + 台高 0.96 + 玻璃 1.6×1.0×0.02 / PVB 0.012 + 柜高 1.05 + 灯色替换
  const cB = clone(TRANSFER);
  cB.pos.x = 10; cB.pos.z = -5; cB.frame.topY = 0.96;
  cB.glass.len = 1.6; cB.glass.wid = 1.0; cB.glass.t = 0.02; cB.glass.pvbT = 0.012;
  cB.cabinet.h = 1.05; cB.cabinet.tower = [0x111111, 0x222222, 0x333333];
  const LB = transferLayout(cB);
  ok(near(LB.beamBottom, 0.8) && near(LB.rollerCy, 0.9) && near(LB.postTop, 1.06) && near(LB.railTop, 1.1), '乙:侧梁底 0.80 / 辊心 0.90 / 立柱顶 1.06 / 护栏顶 1.10');
  ok(near(LB.lowerGlassCy, 0.97) && near(LB.pvbCy, 0.986) && near(LB.upperGlassCy, 1.002) && near(LB.stackTop, 1.012), '乙:夹层 0.96~1.012(心 0.97 / 0.986 / 1.002)');
  ok(near(LB.bodyH, 0.91) && near(LB.bodyCy, 0.595) && near(LB.bodyTop, 1.05) && near(LB.beaconTop, 1.366), '乙:柜体 0.14~1.05(高 0.91 心 0.595) / 灯柱顶 1.366');
  {
    const scene = new THREE.Scene();
    const { root } = createTransitionConveyor(scene, cB);
    root.updateMatrixWorld(true);
    const C = collect(root);
    ok(C.count === 80 && C.unnamed === 0, '乙直构:80 Mesh 全命名');
    ok(near(root.position.x, 10) && near(root.position.z, -5), '乙直构:根组平移 (10, −5)');
    ok(bb(one(C, '夹层下玻璃'), 9.2, 10.8, 0.96, 0.98, -5.5, -4.5), '乙直构:夹层下玻璃 9.2~10.8 / y 0.96~0.98 / z −5.5~−4.5');
    ok(bb(one(C, '夹层上玻璃'), 9.2, 10.8, 0.992, 1.012, -5.5, -4.5), '乙直构:夹层上玻璃 y 0.992~1.012');
    ok(near(boxOf(one(C, '过渡输送辊筒(InstancedMesh×9)')).max.y, 0.96, 1e-3), '乙直构:辊顶 0.96 = 新台面');
    ok(bb(one(C, '柜体'), 8.15, 8.65, 0.14, 1.05, -3.65, -3.25, 1e-4), '乙直构:柜体 8.15~8.65 / y 0.14~1.05 / z −3.65~−3.25');
    ok(near(boxOf(one(C, '灯帽')).max.y, 1.366, 1e-6), '乙直构:灯帽顶 1.366(柜体 1.05 + 0.316)');
    ok(near(colorOf(one(C, '信号灯-绿')), 0x111111) && near(colorOf(one(C, '信号灯-红')), 0x333333), '乙直构:三色灯材质随 tower 透传 0x111111/0x333333');
    ok(boxOf(root.getObjectByName('过渡输送机机身')).min.y <= 0.08, '乙直构:机身仍落地');
  }
  // 还原复验(原始 TRANSFER 再构)
  {
    const scene = new THREE.Scene();
    const { root } = createTransitionConveyor(scene, TRANSFER);
    root.updateMatrixWorld(true);
    const C = collect(root);
    ok(C.count === 80 && C.unnamed === 0 && root.children.length === 5, '还原:80 Mesh / 5 子组 / 未命名 0');
    ok(near(boxOf(one(C, '侧梁-北')).min.y, 0.76, 1e-6) && near(boxOf(one(C, '侧梁-北')).max.y, 0.92, 1e-6), '还原:侧梁 0.76~0.92');
    ok(near(boxOf(one(C, '夹层下玻璃')).min.y, 0.92, 1e-6) && near(boxOf(one(C, '夹层上玻璃')).max.y, 0.96, 1e-6), '还原:夹层 0.92~0.96');
    ok(near(boxOf(one(C, '过渡输送辊筒(InstancedMesh×9)')).max.y, 0.92, 1e-3) && one(C, '过渡输送辊筒(InstancedMesh×9)').count === 9, '还原:辊筒 9 根 顶 0.92');
    ok(near(boxOf(one(C, '柜体')).min.y, 0.14, 1e-6) && near(boxOf(one(C, '柜体')).max.y, 0.9, 1e-6), '还原:柜体 0.14~0.90');
    ok(near(boxOf(one(C, '灯帽')).max.y, 1.216, 1e-6), '还原:灯帽顶 1.216');
    const env = boxOf(root);
    ok(near(env.min.x, 21.997, 1e-3) && near(env.max.x, 27.0, 1e-6) && near(env.min.z, 25.04, 1e-3) && near(env.max.z, 27.79, 1e-3), '还原:包络一致 [21.997, 25.04]~[27.0, 27.79]');
  }
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
