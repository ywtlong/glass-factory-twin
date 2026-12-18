// 第 19 轮(拟真度审计 2026-12-18):操作侧附件(HMI 落地操作台 + 立柱式就地按钮站)明细守卫
// 结构:① 配置契约 ② 布局纯函数 oracle ③ 旧缺陷留证 ④ node 直构(全命名/逐类计数/几何/包络/急停)
//       ⑤ 源码约束 ⑥ 构造输入变异(含真实构建 + 还原复验)
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import {
  normalizeOperatorConsole, consoleLayout, stationLayout,
  createOperatorConsole, createPushButtonStation,
} from '../src/factory/equipment/operator-console.js';
import { OPERATORCONSOLE } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SRC = readFileSync(new URL('../src/factory/equipment/operator-console.js', import.meta.url), 'utf8');
const CFG_SRC = readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');
const D2R = Math.PI / 180;

function collect(root) {
  const byName = new Map();
  const meshes = [];
  let unnamed = 0, diagram = 0, titled = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes.push(o);
    if (!o.name) unnamed++;
    if (o.userData.diagram) {
      diagram++;
      if (o.userData.diagramTitle) titled++;
    }
    if (!byName.has(o.name)) byName.set(o.name, []);
    byName.get(o.name).push(o);
  });
  return { meshes, byName, unnamed, diagram, titled, count: meshes.length };
}
const one = (c, name) => (c.byName.get(name) || [])[0];
const all = (c, name) => (c.byName.get(name) || []);
const boxOf = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
const colorOf = (o) => (o && o.material && o.material.color ? o.material.color.getHex() : -1);

// ============================================================
console.log('① 配置契约(OPERATORCONSOLE)');
{
  const C = OPERATORCONSOLE;
  ok(!!C && !!C.console && !!C.station, 'OPERATORCONSOLE.console / station 存在');
  const k = C.console, s = C.station;
  ok(k.w === 0.6 && k.d === 0.48 && k.h === 1.1, '操作台默认外形 0.6×0.48×1.1');
  ok(k.foot.r === 0.022 && k.foot.h === 0.02 && k.foot.insetX === 0.08 && k.foot.insetZ === 0.08, '地脚 φ0.044×0.02 内缩 0.08');
  ok(k.plinth.h === 0.08 && k.plinth.inset === 0.03, '内凹踢脚高 0.08 内缩 0.03');
  ok(k.body.drop === 0.36, '柜顶 = h − 0.36');
  ok(k.door.w === 0.42 && k.door.h === 0.54 && k.door.t === 0.012, '柜门 0.42×0.54×0.012');
  ok(k.door.hingeR === 0.009 && k.door.hingeH === 0.06 && k.door.hingeDX === 0.012 && k.door.hingeDY === 0.16, '铰链 r0.009×0.06 左置内缩 0.012');
  ok(k.door.lockR === 0.016 && k.door.lockH === 0.012 && k.door.lockDX === 0.16, '门锁 r0.016 距门心 0.16');
  ok(k.plate.w === 0.10 && k.plate.h === 0.04 && k.plate.x === -0.12 && k.plate.yF === 0.06, '铭牌 0.10×0.04 门顶下 0.06');
  ok(k.slope.deg === 24 && k.slope.len === 0.38 && k.slope.headWInsetX === 0.08 && k.slope.headT === 0.10, '斜面 24°×0.38 头宽内缩 0.08 箱厚 0.10');
  ok(k.slope.sideT === 0.018 && k.slope.frontInset === 0.02 && k.slope.riserT === 0.03 && k.slope.rearT === 0.03, '侧封板 0.018 / 前后挡板 0.03');
  ok(k.screen.w === 0.22 && k.screen.h === 0.16 && k.screen.y === 0.06 && k.screen.bezelPad === 0.04, '屏 0.22×0.16 沿斜面 0.06 外框留边 0.04');
  ok(k.screen.bezelT === 0.016 && k.screen.screenT === 0.006 && k.screen.raised === 0.002, '外框 0.016 / 屏 0.006 微凸 0.002');
  ok(k.btn.y === -0.135 && k.btn.r === 0.022 && k.btn.h === 0.018 && k.btn.xs.length === 3, '台面按钮 ×3 φ0.044×0.018 在斜面下段');
  ok(k.estop.x === 0.16 && k.estop.y === -0.135 && k.estop.baseR === 0.052 && k.estop.baseT === 0.008, '台面急停黄底 φ0.104×0.008 @ (0.16,−0.135)');
  ok(k.estop.headTopR === 0.036 && k.estop.headBotR === 0.030 && k.estop.headH === 0.030, '台面急停蘑菇头 φ0.072/φ0.060×0.030');
  ok(k.lamp.xFit === 0.045 && k.lamp.zInset === 0.04 && k.lamp.poleH === 0.16 && k.lamp.lampH === 0.07, '灯柱后左角 杆 0.16 灯 0.07');
  ok(k.press === 0.022, '操作台急停下沉量 0.022');
  ok(s.stationH === 1.2 && s.base.w === 0.18 && s.base.h === 0.02, '按钮站 1.2 m / 底板 0.18×0.02');
  ok(s.flange.r === 0.055 && s.flange.h === 0.012, '法兰 φ0.11×0.012');
  ok(s.post.r === 0.026 && s.post.capR === 0.031 && s.post.capH === 0.018, '立柱 φ0.052 / 柱帽 φ0.062×0.018');
  ok(s.box.w === 0.16 && s.box.h === 0.26 && s.box.d === 0.10 && s.box.yF === 0.14 && s.box.embed === 0.016, '按钮盒 0.16×0.26×0.10 嵌入柱面 0.016');
  ok(s.estop.dy === 0.06 && s.estop.baseR === 0.052 && s.estop.headTopR === 0.036 && s.estop.headBotR === 0.030 && s.estop.headH === 0.03, '按钮站急停同规格 dy 0.06');
  ok(s.btn.dx === 0.045 && s.btn.dy === -0.065 && s.btn.r === 0.019 && s.btn.h === 0.016, '按钮站启/停按钮 φ0.038×0.016');
  ok(s.lamp.baseR === 0.026 && s.lamp.baseH === 0.014 && s.lamp.r === 0.022 && s.lamp.h === 0.04 && s.press === 0.022, '盒顶指示灯 / 下沉 0.022');
  ok(CFG_SRC.includes('export const OPERATORCONSOLE'), '配置源含 OPERATORCONSOLE 导出');
  ok(CFG_SRC.includes('headWInsetX: 0.08') && CFG_SRC.includes('第 19 轮(拟真度审计 2026-12-18)'), '配置源含第 19 轮段与头宽内缩键');
  ok(!CFG_SRC.includes('riserW: 0.04') && !CFG_SRC.includes('rearW: 0.44'), '配置源已删旧 riserW/rearW 失效键');
}

// ============================================================
console.log('② 布局纯函数 oracle(consoleLayout / stationLayout)');
{
  const L = consoleLayout({});
  const k = OPERATORCONSOLE.console;
  const sinA = Math.sin(24 * D2R), cosA = Math.cos(24 * D2R);
  ok(L.w === 0.6 && L.d === 0.48 && L.h === 1.1, 'w/d/h 默认 0.6/0.48/1.1');
  ok(near(L.footH, 0.02) && near(L.footY, 0.01), '地脚 0~0.02 心 0.01');
  ok(near(L.cabY0, 0.10) && near(L.cabY1, 0.74) && near(L.cabH, 0.64), '柜体 y 0.10~0.74(高 0.64)');
  ok(near(L.plinthY + L.plinthH / 2, L.cabY0) && near(L.footY + L.footH / 2, L.plinthY - L.plinthH / 2), '地脚顶=踢脚底 / 踢脚顶=柜底(零间隙)');
  ok(near(L.plinthW, 0.54) && near(L.plinthD, 0.42), '踢脚 0.54×0.42 四周内缩 0.03');
  ok(near(L.footXs[0], -0.22) && near(L.footXs[1], 0.22) && near(L.footZs[0], -0.16) && near(L.footZs[1], 0.16), '4 地脚 @ (±0.22, ±0.16)');
  ok(near(L.headW, 0.44), '斜置头宽 = 0.6 − 2×0.08 = 0.44');
  ok(near(L.deg, 24) && near(L.angle, 24 * D2R), '斜面角 24°');
  ok(near(L.cosA, cosA) && near(L.sinA, sinA), 'cos/sin 24° 派生');
  ok(near(L.zFront, 0.22) && near(L.yFront, 1.1 - 0.38 * sinA), '斜面前下缘 z 0.22 / y 1.1−L·sin24');
  ok(near(L.yc, 1.1 - 0.19 * sinA) && near(L.zc, 0.22 - 0.19 * cosA), '斜面中心原点 (yc, zc)');
  ok(near(L.yFront + 0.38 * sinA, 1.1) && near(L.zBackTop, 0.22 - 0.38 * cosA), '斜面长 0.38 上缘高 h / 后缘 z −0.1271');
  ok(near(L.yc, (L.yFront + 1.1) / 2) && near(L.zc, (L.zFront + L.zBackTop) / 2), '中心 = 前后缘中点');
  ok(near(L.frontBotY, L.yFront - 0.10 * cosA) && near(L.frontBotZ, L.zFront - 0.10 * sinA), '箱体前下缘 = 台面 − 法向×0.10');
  ok(near(L.backBotY, 1.1 - 0.10 * cosA) && near(L.backBotZ, L.zBackTop - 0.10 * sinA), '箱体后下缘 = 台面 − 法向×0.10');
  ok(near(L.riserH, L.frontBotY - L.cabY1) && near(L.riserY, L.cabY1 + L.riserH / 2) && near(L.riserZ, L.frontBotZ - L.riserT / 2), '前挡板 底柜顶→顶箱体前下缘');
  ok(near(L.rearH, L.backBotY - L.cabY1) && near(L.rearY, L.cabY1 + L.rearH / 2) && near(L.rearZ, L.backBotZ - L.rearT / 2), '后挡板 底柜顶→顶箱体后下缘');
  ok(near(L.riserW, L.headW - 2 * L.sideT) && near(L.rearW, L.headW - 2 * L.sideT), '前/后挡板宽 = 头宽 − 2×侧封板厚(齐平)');
  ok(near(L.sideX, L.headW / 2 - L.sideT / 2), '侧封板中心 x = 头宽/2 − 侧厚/2');
  ok(near(L.doorW, 0.42) && near(L.doorH, 0.54) && near(L.doorT, 0.012), '柜门 0.42×0.54×0.012');
  ok(near(L.doorY, 0.42) && near(L.doorZ, 0.246) && near(L.doorFront, 0.252), '柜门 y 0.42 / 背贴柜面 0.24 / 前脸 0.252');
  ok(L.doorY - L.doorH / 2 > L.cabY0 && L.doorY + L.doorH / 2 < L.cabY1, '柜门上下均缩进柜体(0.15~0.69 内于 0.10~0.74)');
  ok(near(L.hingeX, -(0.21 + 0.012)) && near(L.hingeYs[0], 0.26) && near(L.hingeYs[1], 0.58), '铰链 ×2 @ x −0.222 / y 0.26,0.58');
  ok(L.hingeZ - 0.009 < L.doorFront && L.hingeZ + 0.009 > L.doorFront, '铰链筒跨门面(半埋 0.007 / 外露 0.011)');
  ok(near(L.lockX, 0.05) && near(L.lockY, 0.42) && near(L.lockZ - 0.006, L.doorFront), '门锁 x 0.05 y 0.42 背面贴门面');
  ok(near(L.plateX, -0.12) && near(L.plateY, 0.63) && near(L.plateZ - 0.0015, L.doorFront), '铭牌 (−0.12, 0.63) 背面贴门面');
  ok(near(L.bezelW, 0.30) && near(L.bezelH, 0.24) && near(L.bezelT, 0.016), 'HMI 外框 0.30×0.24×0.016');
  ok(near(L.screenZ, 0.015) && near(L.screenZ - 0.003, 0.012) && near(L.screenZ + 0.003, 0.018), '屏体 0.012~0.018:背嵌框内 0.004 / 面凸 0.002');
  ok(near(L.screenY - L.bezelH / 2, -0.06) && near(L.screenY + L.bezelH / 2, 0.18), '外框沿斜面 −0.06~0.18(上留 0.01)');
  ok(L.screenY + L.bezelH / 2 < L.slopeLen / 2, '外框不越出斜面上缘');
  ok(near(L.btnY, -0.135) && near(L.btnZ, 0.009) && L.btnY + L.btnR < L.screenY - L.bezelH / 2, '按钮在外框下方(顶 −0.113 < 框底 −0.06)');
  ok(L.btnY - L.btnR > -L.slopeLen / 2, '按钮不越出斜面下缘(−0.157 > −0.19)');
  ok(L.btnXs[0] === -0.16 && L.btnXs[1] === -0.06 && L.btnXs[2] === 0.04, '按钮 x −0.16/−0.06/0.04 间距 0.10');
  ok(near(L.estopX, 0.16) && near(L.estopY, -0.135) && near(L.estopBaseZ, 0.004) && near(L.estopZ, 0.023), '急停 @ (0.16,−0.135) 底 0~0.008 头 0.008~0.038');
  ok(L.estopX - 0.052 > L.btnXs[2] + L.btnR, '急停黄底与复位按钮不重叠(0.108 > 0.062)');
  ok(L.estopX + 0.052 < L.headW / 2 && L.estopY - 0.052 > -L.slopeLen / 2, '急停黄底在头宽/斜面内(0.212<0.22, −0.187>−0.19)');
  ok(near(L.estopTop, 0.038), '急停总高 0.008+0.030=0.038');
  const estWorldY = L.yc + L.estopY * sinA + L.estopZ * cosA;
  ok(estWorldY > 0.6 && estWorldY < 1.7, `台面急停致动器高 ${estWorldY.toFixed(3)} m ∈ 0.6~1.7`);
  ok(near(L.lampX, -0.255) && near(L.lampZ, -0.2), '灯柱 @ (−0.255, −0.2) 柜顶后左角');
  ok(near(L.lampBaseY, 0.75) && near(L.poleY, 0.84) && near(L.poleTop, 0.92) && near(L.lampY, 0.955) && near(L.lampTop, 0.99), '灯柱 底座 0.74~0.76 / 杆 0.76~0.92 / 灯 0.92~0.99');
  ok(near(L.lampBaseY - 0.01, L.cabY1) && near(L.poleY - 0.08, 0.76) && near(L.lampY - 0.035, L.poleTop), '灯柱三段无缝串接');
  ok(Math.abs(L.lampX) - 0.026 > L.headW / 2 && Math.abs(L.lampX) + 0.026 < 0.3, '灯柱避让斜头(0.229>0.22)且在柜顶内(0.281<0.30)');
  ok(Math.abs(L.lampZ) + 0.026 < 0.24 && Math.abs(L.lampX) - 0.026 > L.rearW / 2, '灯柱在柜顶深度内且避让后挡板');
  ok(L.lampTop < L.h, '运行灯顶 0.99 低于斜面上缘 1.10');
  ok(near(L.topY, Math.max(L.h, L.bezelTopY, L.lampTop)) && near(L.topY, L.bezelTopY) && L.topY > 1.0 && L.topY < 1.35, `整体顶 ${L.topY.toFixed(4)} 由外框上缘决定(1.0~1.35)`);
  ok(L.cosA > 0 && L.sinA > 0, '斜面法向 y/z 分量均为正(朝上 +Z 对操作员)');

  const S = stationLayout({});
  const s = OPERATORCONSOLE.station;
  ok(near(S.baseW, 0.18) && near(S.baseY, 0.01) && near(S.baseY - 0.01, 0), '底板 0.18×0.02 落地 0~0.02');
  ok(near(S.flangeY, 0.026) && near(S.flangeY - 0.006, S.baseH) && near(S.flangeR, 0.055), '法兰 0.02~0.032 坐底板');
  ok(near(S.postH, 1.18) && near(S.postY, 0.61) && near(S.postY - S.postH / 2, S.baseH) && near(S.postY + S.postH / 2, S.stationH), '立柱 0.02~1.20 穿法兰');
  ok(near(S.capY, 1.209) && near(S.capY - 0.009, S.stationH) && near(S.capTop, 1.218), '柱帽 1.20~1.218 坐柱顶');
  ok(near(S.boxY, 1.06) && near(S.boxTop, 1.19) && near(S.boxBottom, 0.93), '按钮盒 y 0.93~1.19');
  ok(near(S.boxRear, 0.010) && S.boxRear < S.postR && near(S.boxZ, 0.06) && near(S.boxFront, 0.11), '盒背 0.010 嵌入柱面 0.026 / 前脸 z 0.110');
  ok(near(S.estopBaseZ, 0.114) && near(S.estopBaseZ - 0.004, S.boxFront), '急停黄底背贴盒前脸(0.110~0.118)');
  ok(near(S.estopZ, 0.133) && near(S.estopZ - 0.015, S.boxFront + 0.008) && near(S.estopTop, 0.148), '红蘑菇头 0.118~0.148 接黄底');
  ok(near(S.estopY, 1.12) && S.estopY - 0.052 > S.boxBottom && S.estopY + 0.052 < S.boxTop, '急停 y 1.12 在盒面内(1.068~1.172)');
  ok(S.estopY >= 0.6 && S.estopY <= 1.7, `按钮站急停致动器高 ${S.estopY} m ∈ 0.6~1.7`);
  ok(s.estop.baseR > s.estop.headTopR, '黄底半径 0.052 > 红蘑菇头 0.036(背景可见)');
  ok(near(S.btnX, 0.045) && near(S.btnY, 0.995) && near(S.btnZ, 0.118) && near(S.btnZ - 0.008, S.boxFront), '启/停按钮 x ±0.045 y 0.995 背面贴盒面');
  ok(Math.abs(S.btnX) + 0.019 < 0.08 && S.btnY - 0.019 > S.boxBottom, '按钮在盒面内');
  ok(near(S.plateY, 0.955) && near(S.plateZ - 0.0015, S.boxFront) && S.plateY + 0.015 < S.btnY - 0.019, '铭牌 y 0.955 贴盒面且不碰按钮');
  ok(near(S.lampBaseY - 0.007, S.boxTop) && near(S.lampY - 0.02, 1.204) && near(S.lampTop, 1.244), '指示灯 盒顶 1.19→座 1.204→灯 1.244');
  ok(near(S.topY, Math.max(S.capTop, S.lampTop)) && near(S.topY, S.lampTop) && S.topY > 1.1 && S.topY < 1.4, `按钮站总高 ${S.topY} 由指示灯决定(1.1~1.4)`);
}

// ============================================================
console.log('③ 旧缺陷留证(旧 operator-console.js 数值)');
{
  const sin25 = Math.sin(25 * D2R), cos25 = Math.cos(25 * D2R);
  // 旧斜面:Box(0.6,0.05,0.4128) @ (0,0.93,0.03) rotation.x = −25° → 法向 (0, cos25, −sin25)
  const nOld = new THREE.Vector3(0, cos25, -sin25);
  ok(near(nOld.z, -0.4226, 1e-4), `旧斜面法向 z=${nOld.z.toFixed(4)} < 0(朝上偏后,屏背对 +Z 操作员)`);
  const oldHalfY = cos25 * 0.025 + sin25 * (0.48 * 0.86 / 2);
  const oldMinY = 0.93 - oldHalfY;
  ok(near(oldMinY, 0.8201, 1e-3) && near(oldMinY - 0.80, 0.0201, 1e-3), `旧台板最低 ${oldMinY.toFixed(4)} 悬空于柜顶 0.80 之上 0.020`);
  const sc = new THREE.Vector3(0, 0.93, 0.03);
  const dOld = (p) => p.clone().sub(sc).dot(nOld);
  const dScreen = dOld(new THREE.Vector3(0, 0.955, 0.055));
  ok(near(dScreen, 0.0121, 1e-3) && dScreen + 0.006 < 0.025, `旧屏心距斜面中心面 ${dScreen.toFixed(4)}、外面 ${(dScreen + 0.006).toFixed(4)} < 半厚 0.025(埋入 ${(0.025 - dScreen - 0.006).toFixed(4)})`);
  const dBtn = dOld(new THREE.Vector3(0, 0.915, 0.13));
  ok(near(dBtn, -0.0559, 1e-3) && near(dBtn + 0.009, -0.0469, 1e-3) && near(-0.025 - (-0.0469), 0.0219, 1e-3), `旧按钮背面距斜板底面悬空 0.0219(且朝下)`);
  const dLamp = dOld(new THREE.Vector3(0.22, 1.13, -0.16));
  ok(near(dLamp, 0.2616, 1e-3) && near(dLamp - 0.025, 0.2366, 1e-3), `旧球灯距斜面上表面 0.2366(距柜顶 0.304)`);
  ok(near(1.13 - 0.026 - 0.80, 0.304), '旧球灯 r0.026 底 1.104 距柜顶 0.80 共 0.304');
  ok(near((0.62 - 0.60) / 2, 0.01) && near((0.50 - 0.48) / 2, 0.01), '旧踢脚整箱外凸 0.01(非内凹)');
  // 旧按钮站:盒 z 0.005~0.095;黄底 0.041~0.049;红头 0.035~0.065;按钮 0.092~0.108
  ok(near(0.095 - 0.049, 0.046) && near(0.095 - 0.065, 0.030), '旧按钮站:黄底埋入 0.046 / 红蘑菇头埋入 0.030(不可见)');
  ok(near(0.108 - 0.095, 0.013), '旧启停按钮仅凸出盒面 0.013');
  ok(near(0.16 * 0.16, 0.0256) && near(0.03, 0.03), '旧底板 0.16×0.03×0.16 薄板无法兰');
  ok(SRC.includes('反向倾斜') && SRC.includes('埋在盒内 0.030~0.046') && SRC.includes('悬空 0.0219'), '源码头注释留证旧值(反向倾斜/埋盒/悬空)');
}

// ============================================================
console.log('④ node 直构:createOperatorConsole / createPushButtonStation');
{
  const con = createOperatorConsole({ label: '切割机' });
  ok(con.name === '切割机·HMI 操作台', `操作台根组名 ${con.name}`);
  const C = collect(con);
  ok(C.unnamed === 0, `操作台无未命名网格(${C.unnamed})`);
  ok(C.count === 26, `操作台总 Mesh 26(实际 ${C.count})`);
  const expCon = {
    操作台地脚: 4, 操作台踢脚板: 1, 操作台柜体: 1, 操作台柜门: 1, 柜门铰链: 2, 柜门锁: 1, 设备铭牌: 1,
    斜面操作台箱体: 1, 斜面侧封板: 2, 斜面前挡板: 1, 斜面后挡板: 1, 'HMI 触摸屏外框': 1, 'HMI 触摸屏': 1,
    启动按钮: 1, 停止按钮: 1, 复位按钮: 1, 急停按钮底板: 1, 急停按钮: 1, 灯柱底座: 1, 灯杆: 1, 运行指示灯: 1,
  };
  let allCountOk = true;
  for (const [n, c] of Object.entries(expCon)) {
    if (all(C, n).length !== c) { allCountOk = false; ok(false, `操作台 ${n} 期望 ${c} 实际 ${all(C, n).length}`); }
  }
  ok(allCountOk && Object.keys(expCon).length === 21, '操作台 21 类逐类计数一致(4+1+1+1+2+1+1+1+2+1+1+1+1+1+1+1+1+1+1+1+1=26)');
  ok(C.diagram === C.count && C.titled === C.count, '操作台全部构件带 diagram / diagramTitle 标记');
  ok(all(C, '操作台地脚').every((m) => m.userData.diagramTitle === '切割机(示意)'), 'diagramTitle = 切割机(示意)');
  const allCon = new THREE.Box3();
  for (const m of C.meshes) allCon.union(boxOf(m));
  ok(near(allCon.min.x, -0.3, 1e-6) && near(allCon.max.x, 0.3, 1e-6), `操作台包络 x ±0.30(实际 ${allCon.min.x.toFixed(3)}~${allCon.max.x.toFixed(3)})`);
  ok(near(allCon.min.y, 0, 1e-6) && near(allCon.max.y, 1.1105, 1e-3), `操作台包络 y 0~1.1105(实际 ${allCon.min.y.toFixed(3)}~${allCon.max.y.toFixed(3)})`);
  ok(near(allCon.min.z, -0.24, 1e-6) && near(allCon.max.z, 0.264, 1e-3), `操作台包络 z −0.240~0.264(实际 ${allCon.min.z.toFixed(3)}~${allCon.max.z.toFixed(3)})`);

  // 地脚/踢脚/柜体
  const feet = all(C, '操作台地脚');
  ok(feet.every((m) => m.geometry.type === 'CylinderGeometry' && near(m.geometry.parameters.radiusTop, 0.022) && near(m.geometry.parameters.height, 0.02)), '地脚 φ0.044×0.02 圆柱');
  const footPos = feet.map((m) => `${m.position.x.toFixed(2)},${m.position.z.toFixed(2)}`).sort();
  ok(JSON.stringify(footPos) === JSON.stringify(['-0.22,-0.16', '-0.22,0.16', '0.22,-0.16', '0.22,0.16']), `4 地脚落位 ${footPos.join(' | ')}`);
  ok(feet.every((m) => near(boxOf(m).min.y, 0, 1e-6)), '地脚底面 y=0 落地');
  const plinth = boxOf(one(C, '操作台踢脚板'));
  ok(near(plinth.min.y, 0.02, 1e-6) && near(plinth.max.y, 0.10, 1e-6) && near(plinth.max.z, 0.21, 1e-6), '踢脚 y 0.02~0.10 z ±0.21');
  const cab = boxOf(one(C, '操作台柜体'));
  ok(near(cab.min.y, 0.10, 1e-6) && near(cab.max.y, 0.74, 1e-6) && near(cab.max.z, 0.24, 1e-6) && near(cab.min.x, -0.3, 1e-6), '柜体 y 0.10~0.74 x ±0.30 z ±0.24');
  ok(near(plinth.max.z, 0.21) && near(cab.max.z, 0.24) && near(0.24 - 0.21, 0.03), '踢脚四周内缩 0.03(⊂ 柜体)');
  // 柜门/铰链/门锁/铭牌
  const door = boxOf(one(C, '操作台柜门'));
  ok(near(door.min.z, 0.24, 1e-6) && near(door.max.z, 0.252, 1e-6) && near(door.min.y, 0.15, 1e-6) && near(door.max.y, 0.69, 1e-6), '柜门 z 0.240~0.252 y 0.15~0.69 贴柜面');
  const hinges = all(C, '柜门铰链');
  ok(hinges.length === 2 && hinges.every((m) => m.geometry.type === 'CylinderGeometry' && near(m.geometry.parameters.height, 0.06) && near(m.position.x, -0.222)), '铰链 ×2 圆柱 h0.06 @ x −0.222');
  ok(near(hinges[0].position.y, 0.26) && near(hinges[1].position.y, 0.58), '铰链 y 0.26 / 0.58');
  const hb = boxOf(hinges[0]);
  ok(hb.min.z < 0.252 && hb.max.z > 0.252, '铰链筒跨门面(嵌入 0.007 / 外露 0.011)');
  const lock = one(C, '柜门锁');
  ok(lock.geometry.type === 'CylinderGeometry' && near(lock.geometry.parameters.radiusTop, 0.016) && near(lock.position.x, 0.05) && near(lock.position.y, 0.42), '门锁 φ0.032 圆柱 @ (0.05,0.42)');
  ok(near(boxOf(lock).min.z, 0.252, 1e-6), '门锁背面贴门面 0.252');
  const plate = boxOf(one(C, '设备铭牌'));
  ok(near(plate.min.z, 0.252, 1e-6) && near(plate.max.z, 0.255, 1e-6) && near(plate.min.y, 0.61, 1e-6) && near(plate.max.y, 0.65, 1e-6), '铭牌 z 0.252~0.255 y 0.61~0.65');
  // 斜面箱体 / 侧封板 / 前后挡板
  const panel = con.getObjectByName('斜面操作台');
  ok(!!panel && near(panel.rotation.x, 24 * D2R - Math.PI / 2, 1e-9), '斜面操作台组 rotation.x = 24° − π/2');
  const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(panel.getWorldQuaternion(new THREE.Quaternion()));
  ok(nrm.y > 0.9 && nrm.z > 0.4, `台面法向世界 (${nrm.x.toFixed(2)}, ${nrm.y.toFixed(3)}, ${nrm.z.toFixed(3)}) 朝上+Z 对操作员`);
  const upSlope = new THREE.Vector3(0, 1, 0).applyQuaternion(panel.getWorldQuaternion(new THREE.Quaternion()));
  ok(upSlope.y > 0.4 && upSlope.z < -0.9, `斜面 +Y 指向后上 (y ${upSlope.y.toFixed(3)}, z ${upSlope.z.toFixed(3)})`);
  const housing = one(C, '斜面操作台箱体');
  ok(housing.geometry.type === 'BoxGeometry' && near(housing.geometry.parameters.width, 0.44) && near(housing.geometry.parameters.height, 0.38) && near(housing.geometry.parameters.depth, 0.10), '斜面箱体 Box 0.44×0.38×0.10');
  const hb2 = boxOf(housing);
  ok(near(hb2.min.y, 0.8541, 1e-3) && near(hb2.max.y, 1.1, 1e-3) && near(hb2.min.z, -0.1678, 1e-3) && near(hb2.max.z, 0.22, 1e-3), `斜面箱体 AABB y 0.854~1.100 z −0.168~0.220`);
  const cheeks = all(C, '斜面侧封板');
  ok(cheeks.length === 2 && cheeks.every((m) => m.geometry.type === 'ExtrudeGeometry'), '侧封板 ×2 为挤出三角形(ExtrudeGeometry)');
  const cbL = boxOf(cheeks[0]), cbR = boxOf(cheeks[1]);
  const [cbLft, cbRgt] = cbL.min.x < cbR.min.x ? [cbL, cbR] : [cbR, cbL];
  ok(near(cbLft.min.x, -0.22, 1e-6) && near(cbLft.max.x, -0.202, 1e-6) && near(cbRgt.min.x, 0.202, 1e-6) && near(cbRgt.max.x, 0.22, 1e-6), '侧封板 x −0.220~−0.202 / 0.202~0.220(与头宽齐平)');
  ok(near(cbLft.min.y, 0.74, 1e-6) && near(cbLft.max.y, 1.0086, 1e-3) && near(cbLft.min.z, -0.1678, 1e-3) && near(cbLft.max.z, 0.1793, 1e-3), '侧封板楔形 y 0.740~1.009 z −0.168~0.179');
  const riser = boxOf(one(C, '斜面前挡板'));
  ok(near(riser.min.y, 0.74, 1e-6) && near(riser.max.y, 0.8541, 1e-3) && near(riser.min.z, 0.1493, 1e-3) && near(riser.max.z, 0.1793, 1e-3), '前挡板 y 0.740~0.854 z 0.149~0.179');
  ok(near(riser.max.x, 0.202, 1e-6) && near(riser.min.x, -0.202, 1e-6), '前挡板宽 0.404 与侧封板内缘齐平');
  const rear = boxOf(one(C, '斜面后挡板'));
  ok(near(rear.min.y, 0.74, 1e-6) && near(rear.max.y, 1.0086, 1e-3) && near(rear.min.z, -0.1978, 1e-3) && near(rear.max.z, -0.1678, 1e-3), '后挡板 y 0.740~1.009 z −0.198~−0.168');
  ok(near(rear.min.y, cab.max.y, 1e-6) && near(riser.min.y, cab.max.y, 1e-6), '前后挡板底 = 柜顶 0.74(无悬空)');
  // 台面构件:按面板法向投影(背面/前面相对台面 z=0)
  const p0 = panel.getWorldPosition(new THREE.Vector3());
  const dist = (m) => m.getWorldPosition(new THREE.Vector3()).sub(p0).dot(nrm);
  const bezel = one(C, 'HMI 触摸屏外框');
  ok(bezel.geometry.type === 'BoxGeometry' && near(bezel.geometry.parameters.width, 0.30) && near(bezel.geometry.parameters.height, 0.24) && near(bezel.geometry.parameters.depth, 0.016), 'HMI 外框 Box 0.30×0.24×0.016');
  ok(near(dist(bezel), 0.008, 1e-5) && near(dist(bezel) - 0.008, 0, 1e-5), '外框背面 y=0 贴台面 / 心 0.008');
  const scr = one(C, 'HMI 触摸屏');
  ok(scr.geometry.type === 'BoxGeometry' && near(scr.geometry.parameters.width, 0.22) && near(scr.geometry.parameters.height, 0.16) && near(scr.geometry.parameters.depth, 0.006), '触摸屏 Box 0.22×0.16×0.006');
  ok(near(dist(scr), 0.015, 1e-5) && near(dist(scr) - 0.003, 0.012, 1e-5) && near(dist(scr) + 0.003, 0.018, 1e-5), '屏体法向 0.012~0.018(嵌框 0.004 / 凸出 0.002)');
  ok(scr.material.emissive && scr.material.emissive.getHex() === 0x39c6e0, '屏自发光 0x39c6e0');
  const sBox = boxOf(scr), bBox = boxOf(bezel);
  ok(sBox.min.y > bBox.min.y && sBox.max.y < bBox.max.y && sBox.min.z > bBox.min.z && sBox.max.z < bBox.max.z, '屏体世界包围盒完全落在外框内');
  const btns = [one(C, '启动按钮'), one(C, '停止按钮'), one(C, '复位按钮')];
  ok(btns.every((m) => m.geometry.type === 'CylinderGeometry' && near(m.geometry.parameters.radiusTop, 0.022) && near(m.geometry.parameters.height, 0.018)), '台面按钮 ×3 φ0.044×0.018 圆柱');
  ok(btns.every((m) => near(dist(m), 0.009, 1e-5)), '台面按钮背面贴台面(心 0.009)');
  ok(colorOf(btns[0]) === 0x4ade80 && colorOf(btns[1]) === 0xe05252 && colorOf(btns[2]) === 0x8d99a3, '按钮配色 启动绿/停止红/复位灰');
  ok(near(btns[0].position.x, -0.16, 1e-6) && near(btns[1].position.x, -0.06, 1e-6) && near(btns[2].position.x, 0.04, 1e-6), '按钮沿斜面 x −0.16/−0.06/0.04');
  const eb = one(C, '急停按钮底板');
  ok(eb.geometry.type === 'CylinderGeometry' && near(eb.geometry.parameters.radiusTop, 0.052) && near(eb.geometry.parameters.height, 0.008) && colorOf(eb) === 0xf0c419, '急停黄底 φ0.104×0.008 0xf0c419');
  ok(near(dist(eb), 0.004, 1e-5) && near(dist(eb) - 0.004, 0, 1e-5), '急停黄底背面贴台面(0~0.008)');
  const es = one(C, '急停按钮');
  ok(es.geometry.type === 'CylinderGeometry' && near(es.geometry.parameters.radiusTop, 0.036) && near(es.geometry.parameters.radiusBottom, 0.030) && near(es.geometry.parameters.height, 0.03) && colorOf(es) === 0xd93a2f, '急停蘑菇头 φ0.072/φ0.060×0.030 0xd93a2f');
  ok(near(dist(es), 0.023, 1e-5) && near(dist(es) - 0.015, 0.008, 1e-5), '蘑菇头 0.008~0.038 接黄底(不悬空不埋没)');
  ok(typeof con.setEstopPressed === 'function', '操作台暴露 setEstopPressed');
  const ez0 = es.position.z;
  con.setEstopPressed(true);
  ok(near(es.position.z - ez0, -0.022, 1e-9), '操作台急停按下下沉 0.022(沿台面法向)');
  ok(near(dist(es) - 0.015, 0.008 - 0.022, 1e-5), '按下后蘑菇头顶仍有 0.008 露出黄底');
  con.setEstopPressed(false);
  ok(near(es.position.z, ez0, 1e-9), '操作台急停手动复位弹回');
  // 灯柱
  const lBase = one(C, '灯柱底座'), lPole = one(C, '灯杆'), lLamp = one(C, '运行指示灯');
  ok(lBase.geometry.type === 'CylinderGeometry' && near(lBase.geometry.parameters.radiusTop, 0.026) && near(lBase.geometry.parameters.height, 0.02), '灯柱底座 φ0.052×0.02');
  ok(lPole.geometry.type === 'CylinderGeometry' && near(lPole.geometry.parameters.radiusTop, 0.013) && near(lPole.geometry.parameters.height, 0.16), '灯杆 φ0.026×0.16');
  ok(lLamp.geometry.type === 'CylinderGeometry' && near(lLamp.geometry.parameters.radiusTop, 0.024) && near(lLamp.geometry.parameters.height, 0.07), '运行指示灯 φ0.048×0.07');
  const lb = boxOf(lBase), lp = boxOf(lPole), ll = boxOf(lLamp);
  ok(near(lb.min.y, 0.74, 1e-6) && near(lb.max.y, 0.76, 1e-6) && near(lp.min.y, 0.76, 1e-6) && near(lp.max.y, 0.92, 1e-6) && near(ll.min.y, 0.92, 1e-6) && near(ll.max.y, 0.99, 1e-6), '灯柱三段 y 0.74~0.76~0.92~0.99 无缝');
  ok(near(lBase.position.x, -0.255, 1e-6) && near(lBase.position.z, -0.2, 1e-6), '灯柱 @ (−0.255, −0.20)');
  ok(lBase.position.x - 0.026 > -0.3 && lBase.position.x + 0.026 < -0.22, '灯柱避让斜头(外缘 −0.229 < −0.220)且在柜顶内');
  ok(lLamp.material.emissive && lLamp.material.emissive.getHex() === 0x4ade80, '运行指示灯自发光 启动绿');
  ok(eb.position.x + 0.052 < 0.22, '急停黄底在斜头宽度内');

  // ---------- 按钮站 ----------
  const st = createPushButtonStation({ label: '切割机' });
  ok(st.name === '切割机·就地按钮站', `按钮站根组名 ${st.name}`);
  const S = collect(st);
  ok(S.unnamed === 0, `按钮站无未命名网格(${S.unnamed})`);
  ok(S.count === 12, `按钮站总 Mesh 12(实际 ${S.count})`);
  const expSt = {
    按钮站底板: 1, 按钮站法兰: 1, 按钮站立柱: 1, 立柱顶帽: 1, 按钮盒: 1, 按钮站铭牌: 1,
    急停按钮底板: 1, 急停按钮: 1, 启动按钮: 1, 停止按钮: 1, 指示灯座: 1, 状态指示灯: 1,
  };
  let stCountOk = true;
  for (const [n, c] of Object.entries(expSt)) {
    if (all(S, n).length !== c) { stCountOk = false; ok(false, `按钮站 ${n} 期望 ${c} 实际 ${all(S, n).length}`); }
  }
  ok(stCountOk && Object.keys(expSt).length === 12, '按钮站 12 类逐类计数一致');
  ok(S.diagram === S.count && S.titled === S.count, '按钮站全部构件带 diagram / diagramTitle 标记');
  ok(all(S, '按钮站底板').every((m) => m.userData.diagramTitle === '切割机(示意)'), '按钮站 diagramTitle = 切割机(示意)');
  const allSt = new THREE.Box3();
  for (const m of S.meshes) allSt.union(boxOf(m));
  ok(near(allSt.min.x, -0.09, 1e-6) && near(allSt.max.x, 0.09, 1e-6), `按钮站包络 x ±0.09(实际 ${allSt.min.x.toFixed(3)}~${allSt.max.x.toFixed(3)})`);
  ok(near(allSt.min.y, 0, 1e-6) && near(allSt.max.y, 1.244, 1e-3), `按钮站包络 y 0~1.244(实际 ${allSt.min.y.toFixed(3)}~${allSt.max.y.toFixed(3)})`);
  ok(near(allSt.min.z, -0.09, 1e-6) && near(allSt.max.z, 0.148, 1e-3), `按钮站包络 z −0.090~0.148(实际 ${allSt.min.z.toFixed(3)}~${allSt.max.z.toFixed(3)})`);
  const sBase = boxOf(one(S, '按钮站底板'));
  ok(near(sBase.min.y, 0, 1e-6) && near(sBase.max.y, 0.02, 1e-6) && near(sBase.max.x, 0.09, 1e-6), '底板 0.18×0.02×0.18 落地 0~0.02');
  const sFl = one(S, '按钮站法兰');
  ok(sFl.geometry.type === 'CylinderGeometry' && near(sFl.geometry.parameters.radiusTop, 0.055) && near(sFl.geometry.parameters.height, 0.012), '法兰 φ0.11×0.012');
  ok(near(boxOf(sFl).min.y, 0.02, 1e-6) && near(boxOf(sFl).max.y, 0.032, 1e-6), '法兰 y 0.02~0.032 坐底板');
  const sPost = one(S, '按钮站立柱');
  ok(sPost.geometry.type === 'CylinderGeometry' && near(sPost.geometry.parameters.radiusTop, 0.026) && near(sPost.geometry.parameters.height, 1.18), '立柱 φ0.052×1.18');
  ok(near(boxOf(sPost).min.y, 0.02, 1e-6) && near(boxOf(sPost).max.y, 1.2, 1e-6), '立柱 y 0.02~1.20 穿法兰');
  const sCap = one(S, '立柱顶帽');
  ok(sCap.geometry.type === 'CylinderGeometry' && near(sCap.geometry.parameters.radiusTop, 0.031) && near(sCap.geometry.parameters.height, 0.018), '柱帽 φ0.062×0.018');
  ok(near(boxOf(sCap).min.y, 1.2, 1e-6) && near(boxOf(sCap).max.y, 1.218, 1e-6), '柱帽 y 1.20~1.218 坐柱顶');
  const sBoxB = boxOf(one(S, '按钮盒'));
  ok(near(sBoxB.min.y, 0.93, 1e-6) && near(sBoxB.max.y, 1.19, 1e-6) && near(sBoxB.min.z, 0.01, 1e-6) && near(sBoxB.max.z, 0.11, 1e-6), '按钮盒 0.16×0.26×0.10 y 0.93~1.19 z 0.01~0.11');
  ok(sBoxB.min.z < 0.026, '盒背 0.010 嵌入柱面 0.026');
  const sPl = boxOf(one(S, '按钮站铭牌'));
  ok(near(sPl.min.z, 0.11, 1e-6) && near(sPl.max.y, 0.97, 1e-6) && near(sPl.min.y, 0.94, 1e-6), '铭牌 y 0.94~0.97 背面贴盒面 0.11');
  const sEb = one(S, '急停按钮底板');
  ok(sEb.geometry.type === 'CylinderGeometry' && near(sEb.geometry.parameters.radiusTop, 0.052) && near(sEb.geometry.parameters.height, 0.008) && colorOf(sEb) === 0xf0c419, '按钮站急停黄底 φ0.104×0.008 0xf0c419');
  const sEbB = boxOf(sEb);
  ok(near(sEbB.min.z, 0.11, 1e-6) && near(sEbB.max.z, 0.118, 1e-6) && near(sEb.position.y, 1.12, 1e-6), '黄底 z 0.110~0.118 y 1.12(凸出盒面 0.008)');
  const sEs = one(S, '急停按钮');
  ok(sEs.geometry.type === 'CylinderGeometry' && near(sEs.geometry.parameters.radiusTop, 0.036) && near(sEs.geometry.parameters.radiusBottom, 0.030) && near(sEs.geometry.parameters.height, 0.03) && colorOf(sEs) === 0xd93a2f, '按钮站红蘑菇头 φ0.072/φ0.060×0.03 0xd93a2f');
  const sEsB = boxOf(sEs);
  ok(near(sEsB.min.z, 0.118, 1e-6) && near(sEsB.max.z, 0.148, 1e-6) && near(sEs.position.y, 1.12, 1e-6), '红蘑菇头 z 0.118~0.148 y 1.12(凸出盒面 0.038,不再埋没)');
  ok(near(sEsB.min.z - 0.118, 0, 1e-6) && near(sEbB.max.z, 0.118, 1e-6), '蘑菇头背面 = 黄底前面(0.118 零间隙)');
  ok(near(sEs.position.y - sEb.position.y, 0, 1e-9), '红/黄同高(Δ=0 < 0.02)');
  const sRun = one(S, '启动按钮'), sStop = one(S, '停止按钮');
  ok(sRun.geometry.type === 'CylinderGeometry' && near(sRun.geometry.parameters.radiusTop, 0.019) && near(sRun.geometry.parameters.height, 0.016) && colorOf(sRun) === 0x4ade80, '启动按钮 φ0.038×0.016 绿');
  ok(sStop.geometry.type === 'CylinderGeometry' && near(sStop.geometry.parameters.radiusTop, 0.019) && colorOf(sStop) === 0xe05252, '停止按钮 φ0.038×0.016 红');
  ok(near(sRun.position.x, -0.045, 1e-6) && near(sStop.position.x, 0.045, 1e-6) && near(sRun.position.y, 0.995, 1e-6), '启/停按钮 @ x ∓0.045 y 0.995');
  const sRunB = boxOf(sRun);
  ok(near(sRunB.min.z, 0.11, 1e-6) && near(sRunB.max.z, 0.126, 1e-6), '按钮 z 0.110~0.126 背面贴盒面');
  ok(near(boxOf(one(S, '指示灯座')).min.y, 1.19, 1e-6) && near(boxOf(one(S, '指示灯座')).max.y, 1.204, 1e-6), '指示灯座 y 1.19~1.204 坐盒顶');
  const sLamp = one(S, '状态指示灯');
  ok(sLamp.geometry.type === 'CylinderGeometry' && near(sLamp.geometry.parameters.radiusTop, 0.022) && near(sLamp.geometry.parameters.height, 0.04), '状态指示灯 φ0.044×0.04');
  ok(near(boxOf(sLamp).min.y, 1.204, 1e-6) && near(boxOf(sLamp).max.y, 1.244, 1e-6), '状态指示灯 y 1.204~1.244');
  ok(sLamp.material.emissive && sLamp.material.emissive.getHex() === 0x4ade80, '状态指示灯自发光 启动绿');
  // A5:按下态只动一个圆柱
  ok(typeof st.setEstopPressed === 'function', '按钮站暴露 setEstopPressed');
  const cyls = S.meshes.filter((m) => m.geometry.type === 'CylinderGeometry');
  ok(cyls.length === 9, `按钮站圆柱构件 9(法兰/立柱/柱帽/黄底/蘑菇头/2 按钮/灯座/灯,实际 ${cyls.length})`);
  const z0 = cyls.map((m) => m.position.z);
  st.setEstopPressed(true);
  const moved = cyls.map((m, i) => ({ n: m.name, d: m.position.z - z0[i] })).filter((x) => Math.abs(x.d) > 1e-9);
  ok(moved.length === 1 && moved[0].n === '急停按钮' && near(moved[0].d, -0.022, 1e-9), `按下时唯一构件(急停按钮)下沉 −0.022(实际 ${moved.map((x) => x.n + ':' + x.d.toFixed(3)).join(',')})`);
  ok(near(boxOf(sEs).max.z, 0.126, 1e-3), '按下后蘑菇头前端 0.148−0.022=0.126 仍露出黄底(0.118)');
  st.setEstopPressed(false);
  ok(cyls.every((m, i) => near(m.position.z, z0[i], 1e-9)), '复位后全部弹回原位(ISO 13850 手动复位)');
}

// ============================================================
console.log('⑤ 源码约束');
{
  ok(/export function normalizeOperatorConsole\(cfg\)/.test(SRC), '导出 normalizeOperatorConsole(cfg)');
  ok(/export function consoleLayout\(cfg\)/.test(SRC), '导出 consoleLayout(cfg) 纯函数');
  ok(/export function stationLayout\(cfg\)/.test(SRC), '导出 stationLayout(cfg) 纯函数');
  ok(/export function createOperatorConsole\(cfg\)/.test(SRC), '导出 createOperatorConsole(cfg)');
  ok(/export function createPushButtonStation\(cfg\)/.test(SRC), '导出 createPushButtonStation(cfg)');
  ok(SRC.includes("from '../../config/equipment-config.js'") && SRC.includes('OPERATORCONSOLE'), '从配置读取 OPERATORCONSOLE');
  ok(!SRC.includes('SphereGeometry'), '已无球体占位(旧运行灯 SphereGeometry 删除)');
  ok(!SRC.includes('c.h - 0.3') && !SRC.includes('c.w + 0.02'), '已无旧实心柜体/外凸踢脚写法');
  ok(!SRC.includes('slope.rotation.x = -25') && !SRC.includes('new THREE.BoxGeometry(c.screenW, 0.012, c.screenH)'), '已无旧反向斜板/埋没屏写法');
  ok(SRC.includes('ExtrudeGeometry') && SRC.includes('rotateY(-Math.PI / 2)'), '三角形侧封板使用 ExtrudeGeometry + rotateY');
  ok(SRC.includes('.rotateX(Math.PI / 2)'), '圆柱轴向沿 Z(按钮/急停/门锁)rotateX(π/2)');
  const names = ['操作台地脚', '操作台踢脚板', '操作台柜体', '操作台柜门', '柜门铰链', '柜门锁', '设备铭牌', '斜面操作台箱体',
    '斜面侧封板', '斜面前挡板', '斜面后挡板', 'HMI 触摸屏外框', 'HMI 触摸屏', '启动按钮', '停止按钮', '复位按钮',
    '急停按钮底板', '急停按钮', '灯柱底座', '灯杆', '运行指示灯', '按钮站底板', '按钮站法兰', '按钮站立柱', '立柱顶帽',
    '按钮盒', '按钮站铭牌', '指示灯座', '状态指示灯'];
  const missing = names.filter((n) => !SRC.includes(`'${n}'`));
  ok(missing.length === 0, `源码含全部 29 个构件名(缺 ${missing.length}:${missing.join(',')})`);
  ok((SRC.match(/setEstopPressed = \(pressed\)/g) || []).length === 2, '操作台/按钮站各挂 1 个 setEstopPressed');
  ok((SRC.match(/第 19 轮\(拟真度审计 2026-12-18\)/g) || []).length >= 2, '源码含 第 19 轮 留证/重构说明(头注释 + 布局注释)');
  ok(SRC.includes('反向倾斜') && SRC.includes('埋在盒内 0.030~0.046') && SRC.includes('悬空 0.0219'), '头注释留证旧缺陷数值');
  ok(SRC.includes('GB/T 16754-2021') && SRC.includes('ISO 13850') && SRC.includes('黄色背景') && SRC.includes('0.6m~1.7m'), '保留 MP-21 急停国标溯源锚点');
  ok(SRC.includes('机械锁闩的直接断开原理') && SRC.includes('手动复位') && SRC.includes('IEC 60204-1') && SRC.includes('docs/modeling-provenance.md'), '保留锁闩/手动复位/IEC 62061 溯源锚点');
  ok(SRC.includes('userData.diagram = true') && SRC.includes('diagramTitle'), '保留拾取 diagram 标记逻辑');
}

// ============================================================
console.log('⑥ 构造输入变异(配置 clone 真实构建 + 还原复验)');
{
  const cfgA = clone({ label: '变异甲', w: 0.7, h: 1.2, stationH: 1.3 });
  const LA = consoleLayout(cfgA);
  ok(near(LA.w, 0.7) && near(LA.h, 1.2) && near(LA.cabY1, 0.84) && near(LA.cabH, 0.74), '变异甲:柜体 0.10~0.84(高 0.74)');
  ok(near(LA.headW, 0.54) && near(LA.footXs[1], 0.27) && near(LA.plinthW, 0.64), '变异甲:头宽 0.54 / 地脚 ±0.27 / 踢脚宽 0.64');
  ok(near(LA.doorY, 0.47) && near(LA.doorY - 0.27, 0.20) && near(LA.doorY + 0.27, 0.74), '变异甲:柜门 0.20~0.74 随柜体居中');
  ok(near(LA.bezelTopY, 1.2105, 1e-3) && near(LA.topY, LA.bezelTopY) && near(LA.riserH, 0.1141, 1e-3), '变异甲:顶 1.2105 / 前挡板高 0.1141(由 drop 恒定)');
  const SA = stationLayout({ label: '变异甲', stationH: 1.3 });
  ok(near(SA.postH, 1.28) && near(SA.boxY, 1.16) && near(SA.boxTop, 1.29), '变异甲:立柱 1.28 / 盒 1.03~1.29');
  ok(near(SA.estopY, 1.22) && SA.estopY >= 0.6 && SA.estopY <= 1.7, '变异甲:按钮站急停 y 1.22 仍落 0.6~1.7');
  ok(near(SA.capTop, 1.318) && near(SA.lampTop, 1.344) && near(SA.topY, 1.344), '变异甲:柱帽 1.318 / 指示灯顶 1.344');

  const conA = createOperatorConsole(cfgA);
  const stA = createPushButtonStation({ label: '变异甲', stationH: 1.3 });
  const CA = collect(conA), SA2 = collect(stA);
  ok(CA.count === 26 && CA.unnamed === 0 && SA2.count === 12 && SA2.unnamed === 0, '变异甲:真实构建 26 + 12 Mesh 全命名');
  ok(conA.name === '变异甲·HMI 操作台' && stA.name === '变异甲·就地按钮站', '变异甲:根组名随 label');
  const cbA = new THREE.Box3();
  for (const m of CA.meshes) cbA.union(boxOf(m));
  ok(near(cbA.min.y, 0, 1e-6) && near(cbA.max.y, 1.2105, 1e-3), `变异甲:操作台包络底 0 顶 1.2105(实际 ${cbA.min.y.toFixed(3)}~${cbA.max.y.toFixed(3)})`);
  const sbA = new THREE.Box3();
  for (const m of SA2.meshes) sbA.union(boxOf(m));
  ok(near(sbA.min.y, 0, 1e-6) && near(sbA.max.y, 1.344, 1e-3), `变异甲:按钮站包络底 0 顶 1.344(实际 ${sbA.min.y.toFixed(3)}~${sbA.max.y.toFixed(3)})`);
  ok(near(boxOf(one(CA, '操作台柜体')).max.y, 0.84, 1e-6) && near(boxOf(one(CA, '操作台踢脚板')).max.x, 0.32, 1e-6), '变异甲:柜顶 0.84 / 踢脚半宽 0.32');
  ok(near(one(CA, '斜面操作台箱体').geometry.parameters.width, 0.54) && near(one(SA2, '按钮站立柱').geometry.parameters.height, 1.28), '变异甲:箱体宽 0.54 / 立柱高 1.28');

  const cfgB = clone({ label: '变异乙', h: 1.05, screenW: 0.18, screenH: 0.12, cabinetColor: 0x112233, btnRunColor: 0x00ff00, estopColor: 0xaa0000 });
  const LB = consoleLayout(cfgB);
  ok(near(LB.cabY1, 0.69) && near(LB.cabH, 0.59) && near(LB.doorY, 0.395), '变异乙:h 1.05 → 柜 0.10~0.69 / 门心 0.395');
  ok(near(LB.bezelW, 0.26) && near(LB.bezelH, 0.20) && near(LB.bezelTopY, 1.0524, 1e-3), '变异乙:屏 0.18×0.12 → 外框 0.26×0.20 / 顶 1.0524');
  const conB = createOperatorConsole(cfgB);
  const CB = collect(conB);
  ok(CB.count === 26 && CB.unnamed === 0, '变异乙:仍 26 Mesh 全命名');
  ok(conB.name === '变异乙·HMI 操作台', '变异乙:根组名随 label');
  ok(colorOf(one(CB, '操作台柜体')) === 0x112233 && colorOf(one(CB, '启动按钮')) === 0x00ff00 && colorOf(one(CB, '急停按钮')) === 0xaa0000, '变异乙:柜体/启动/急停配色透传');
  ok(colorOf(one(CB, '运行指示灯')) === 0x00ff00 && colorOf(one(CB, '急停按钮底板')) === 0xf0c419, '变异乙:指示灯随启动色 / 黄底恒 0xf0c419');
  ok(near(one(CB, 'HMI 触摸屏外框').geometry.parameters.width, 0.26) && near(one(CB, 'HMI 触摸屏').geometry.parameters.width, 0.18), '变异乙:外框/屏宽随配置');
  const cbB = new THREE.Box3();
  for (const m of CB.meshes) cbB.union(boxOf(m));
  ok(near(cbB.min.y, 0, 1e-6) && near(cbB.max.y, 1.0524, 1e-3), `变异乙:包络顶随 h 降至 1.0524(实际 ${cbB.max.y.toFixed(3)})`);

  // 还原复验
  const con0 = createOperatorConsole({ label: '还原' });
  const st0 = createPushButtonStation({ label: '还原' });
  const C0 = collect(con0), S0 = collect(st0);
  const b0 = new THREE.Box3();
  for (const m of C0.meshes) b0.union(boxOf(m));
  const b0s = new THREE.Box3();
  for (const m of S0.meshes) b0s.union(boxOf(m));
  ok(C0.count === 26 && S0.count === 12 && C0.unnamed === 0 && S0.unnamed === 0, '还原:26 + 12 Mesh 全命名');
  ok(near(b0.min.y, 0, 1e-6) && near(b0.max.y, 1.1105, 1e-3) && near(b0.min.z, -0.24, 1e-6) && near(b0.max.z, 0.264, 1e-3), '还原:操作台包络 y 0~1.1105 z −0.240~0.264');
  ok(near(b0s.min.y, 0, 1e-6) && near(b0s.max.y, 1.244, 1e-3), '还原:按钮站包络 y 0~1.244');
  ok(con0.name === '还原·HMI 操作台' && st0.name === '还原·就地按钮站', '还原:根组名正常');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
