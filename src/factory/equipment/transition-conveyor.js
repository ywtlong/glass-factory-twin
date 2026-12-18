// 夹胶线过渡输送机(T-121 巡检第 21 项):合片室与真空辊压机之间的标准衔接输送设备
// 组成:① 机身框架(长侧梁 ×2 + 端梁 ×2 + 方管支腿 ×4 + 可调地脚 + 下纵梁/下横撑
//         + 南侧链传动罩 + 设备铭牌);
//      ② 输送辊道(橡胶辊 ×9,轴沿 Z,顶面 = topY,辊端轴承座 ×18 坐于侧梁内面);
//      ③ 两侧护栏(安全警示黄,立柱 ×4 立于侧梁顶 + 横杆 ×2 顶 = topY + railH);
//      ④ 台上过渡夹层单元(下玻璃 + PVB + 上玻璃,与合片室/辊压机同款,
//         随输送节拍沿 X 往复 —— 高速转送离室 → 变速与辊压机同速进机);
//      ⑤ 变频电控箱(地脚/踢脚/柜体/柜门/铰链/门锁 + HMI 触控屏 + 变频调速数显
//         + 按钮 ×3 + 急停 + 铭牌 + 柜顶三色信号灯柱,机架南侧操作位)。
// 去品牌化:参考行业主流夹胶线过渡输送机(GD2500"卧式框架结构…主传送为链传送,
//      传送速度为变频调速数字显示")通用形态,不含品牌标识。
// 工艺语义(中玻网):"在经过过渡输送台进入辊压机。由于辊压的速度较慢、合片速度
//      快、过渡台主要起到减轻合片室压力的作用";兰迪"合片定位后自动高速经过渡
//      输送段传送至初压机前端,然后自动变速与初压机同速运行" —— 夹胶线标准
//      组成第 5 项,消除"合片室 → 辊压机"之间的输送断头。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.rollers 辊道滚动(InstancedMesh ×9,spinRollers 逐根自转)、
//      joints.glass 台上过渡夹层单元组(沿 X 输送微动,基准 x=0)。
// 第 22 轮(拟真度审计 2026-12-18)留证 → 重构:旧实现 25 个 Mesh 全部无名
//   (仅 InstancedMesh 由 roller-helper 默认命名);侧板 Box(5.0, 0.5, 0.08) @ z ±0.91
//   (y 0.42~0.92)直落,4 条 0.1×0.42×0.1 支腿 @ (±2.2, ±0.6) 顶 0.42 在 z ±0.60 处
//   上无承托(侧板底 0.42 位于 z 0.87~0.95,错位 0.22)、无地脚/螺杆/下围框/横撑;
//   端板 0.08×0.3×1.9 @ x ±2.46 顶 0.84 距侧板顶 0.92 差 0.08,与侧板四角互穿
//   0.08×0.30×0.08;辊端 z ±0.85 距侧板内面 0.87 悬空 0.02、无轴承座;
//   护栏 4.8×0.14×0.03 @ z ±0.97 内面 0.955 距侧板外面 0.95 悬空 0.005,立柱
//   0.04×0.14×0.04 @ (±2.38, ±0.97) 与护栏完全互穿、底仅棱线搭在侧板顶;
//   夹层单元上玻璃心 0.9675 底 0.96 距 PVB 顶 0.945 悬空 0.015(公式多算一层 t);
//   电控箱 0.5×0.9×0.4 直落地(y 0~0.90)无踢脚/地脚/柜门/铰链/门锁/按钮/急停/铭牌,
//   触控屏心 x −1.58 偏心 0.02;三色灯 φ0.05×0.06 横向并排 @ (−1.7/−1.6/−1.5, 0.91~0.97,
//   1.55) 底距箱顶 0.90 悬空 0.01、灯间缝 0.05、无灯座/灯杆/灯帽。
// 重构几何(局部原点 = 落点中心;+X 东 / +Z 南;派生量见 transferLayout):
//   台架(22 Mesh):侧梁 0.06×0.16 ×2 @ z ±0.92(顶 0.92/底 0.76,长 4.88);
//     端梁 0.06×0.16×1.9 ×2 @ x ±2.47(0.76~0.92);方管腿 0.08 ×4 @ (±2.20, ±0.91)
//     0.07~0.76;地脚垫 φ0.10×0.02(0~0.02)+ 螺杆 φ0.024×0.06(0.02~0.08 入腿 0.01);
//     下纵梁 0.05×0.06 ×2 @ z ±0.91(0.24~0.30,长 4.32 端顶腿内面);下横撑 0.05×0.06
//     ×2 @ x ±1.0(长 1.77 顶下纵梁内面);链传动罩 4.40×0.10×0.045 贴南侧梁外面
//     (z 0.95~0.995, y 0.79~0.89);铭牌 0.003×0.06×0.16 贴西端梁外面 x −2.5015。
//   辊道(19 Mesh):InstancedMesh ×9 辊 φ0.12×1.7 @ x −2.0~2.0 步距 0.5(轴心 0.86,
//     顶 0.92 = 台面),辊端 z ±0.85;轴承座 0.07×0.10×0.04 ×18 @ z ±0.87
//     (内面 0.85 = 辊端,外面 0.89 = 侧梁内面)。
//   护栏(6 Mesh):立柱 0.04×0.10×0.04 ×4 @ (±2.15, ±0.92) 0.92~1.02;横杆
//     4.70×0.04×0.05 ×2 @ z ±0.92(1.02~1.06 = topY + railH)。
//   夹层单元(3 Mesh):下玻璃 1.4×0.015×0.9(0.92~0.935)+ PVB 1.4×0.01×0.9
//     (0.935~0.945)+ 上玻璃(0.945~0.96),三层零间隙叠合。
//   电控箱(30 Mesh):落位 (−1.6, 1.55);地脚 ×4(相对柜心 ±0.19/±0.14)→ 踢脚
//     0.42×0.06×0.32 @ 0.08~0.14 → 柜体 0.5×0.76×0.4 @ 0.14~0.90;柜门 0.24×0.64×0.012
//     贴南面(z 1.75~1.762, y 0.20~0.84),西缘铰链 ×2 r0.008×0.05 @ y 0.32/0.72,
//     门锁 r0.012×0.018 @ y 0.52;HMI 外框 0.26×0.20×0.014 + 屏 0.22×0.16×0.006 @ y 0.72;
//     变频数显 0.14×0.07×0.008 @ y 0.55;按钮 ×3 r0.016×0.014 @ y 0.36(间距 0.06);
//     急停 底座 r0.042×0.006 + 杆 r0.022×0.010 + 帽 r0.030×0.012 @ y 0.27;铭牌
//     0.10×0.034×0.003 @ y 0.46;灯柱 底座 r0.035×0.02(0.90~0.92)+ 杆 r0.012×0.10
//     (0.92~1.02)+ 灯段 ×3 r0.030×0.06(1.02~1.20)+ 灯帽 r0.024×0.016(总高 1.216)。
import * as THREE from 'three';
import { TRANSFER } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化

const NORTH = '北', SOUTH = '南', WEST = '西', EAST = '东';
const CORNERS = [
  [-1, -1, WEST + NORTH],
  [1, -1, EAST + NORTH],
  [-1, 1, WEST + SOUTH],
  [1, 1, EAST + SOUTH],
];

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
// 轴沿 X 圆柱(螺杆/灯杆等水平件)
function cylX(r, len, seg = 16, r2 = r) {
  return new THREE.CylinderGeometry(r2, r, len, seg).rotateZ(Math.PI / 2);
}
// 轴沿 Z 圆柱(按钮/门锁/急停头)
function cylZ(r, len, seg = 16, r2 = r) {
  return new THREE.CylinderGeometry(r2, r, len, seg).rotateX(Math.PI / 2);
}
// 轴沿 Y 圆柱(地脚/铰链/灯柱)
function cylY(r, len, seg = 14, r2 = r) {
  return new THREE.CylinderGeometry(r2, r, len, seg);
}

// ---------- 材质 ----------
function createMaterials(cfg = TRANSFER) {
  if (!cfg || !cfg.frame) cfg = TRANSFER;
  const d = cfg;
  return {
    body: new THREE.MeshStandardMaterial({ color: d.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.1, roughness: 0.85 }),
    rail: new THREE.MeshStandardMaterial({ color: d.conveyor.rail, metalness: 0.4, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    pvb: new THREE.MeshStandardMaterial({
      color: d.glass.pvbColor,
      transparent: true,
      opacity: d.glass.pvbOpacity,
      metalness: 0,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    door: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.45, roughness: 0.42 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    speed: new THREE.MeshStandardMaterial({ color: d.cabinet.speed, emissive: d.cabinet.speed, emissiveIntensity: 0.7, roughness: 0.3 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x1c2229, metalness: 0.1, roughness: 0.9 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.35 }),
    bearing: new THREE.MeshStandardMaterial({ color: 0x6d7884, metalness: 0.65, roughness: 0.45 }),
    hinge: new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.8, roughness: 0.3 }),
    lamp: d.cabinet.tower.map((color) =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.3 })),
    btn: [
      new THREE.MeshStandardMaterial({ color: 0x2fae5e, metalness: 0.2, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xd9534f, metalness: 0.2, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0xe0b53a, metalness: 0.2, roughness: 0.5 }),
    ],
    estopBase: new THREE.MeshStandardMaterial({ color: 0xe0b53a, metalness: 0.3, roughness: 0.5 }),
    estopHead: new THREE.MeshStandardMaterial({ color: 0xd54b3a, metalness: 0.3, roughness: 0.45 }),
  };
}

// ---------- 派生布局(纯函数,参数单一事实源 = TRANSFER) ----------
export function transferLayout(cfg = TRANSFER) {
  if (!cfg || !cfg.frame) cfg = TRANSFER;
  const f = cfg.frame, c = cfg.conveyor, gl = cfg.glass, cb = cfg.cabinet;
  const halfLen = f.len / 2;
  const halfWid = f.wid / 2;
  // --- 台架 ---
  const beamBottom = f.topY - f.beamH;
  const sideCy = f.topY - f.beamH / 2;
  const sideLen = f.len - 2 * f.beamT;
  const sideZ = halfWid - f.beamT / 2;
  const endX = halfLen - f.beamT / 2;
  const legX = halfLen - f.legInsetX;
  const legZ = halfWid - f.legT / 2;
  const legBottom = f.foot.legBottom;
  const legTop = beamBottom;
  const legH = legTop - legBottom;
  const legCy = (legTop + legBottom) / 2;
  const padCy = f.foot.padH / 2;
  const stemCy = f.foot.padH + f.foot.stemH / 2;
  const stemTop = f.foot.padH + f.foot.stemH;
  const lowerCy = f.lower.y + f.lower.railH / 2;
  const lowerHalfLen = legX - f.legT / 2;
  const lowerZ = legZ;
  const lowerInnerZ = lowerZ - f.lower.railT / 2;
  const crossX = f.lower.crossX;
  const chainCy = sideCy;
  const chainZ = halfWid + f.chain.t / 2;
  const plateX = -(halfLen + f.plate.t / 2);
  // --- 辊道 ---
  const rollerCy = f.topY - c.rollerR;
  const rollerEndZ = c.rollerLen / 2;
  const bearingZ = rollerEndZ + c.bearing.d / 2;
  const rollerXs = [];
  for (let i = 0; i < c.rollerCount; i++) rollerXs.push(c.rollerStart + i * c.rollerGap);
  // --- 护栏 ---
  const postX = halfLen - c.post.insetX;
  const postBot = f.topY;
  const postTop = postBot + c.post.h;
  const postCy = (postBot + postTop) / 2;
  const railBot = postTop;
  const railCy = railBot + c.railBar.h / 2;
  const railTop = railBot + c.railBar.h;
  const railLen = f.len - 2 * c.railBar.endInset;
  const postZ = sideZ;
  const railZ = sideZ;
  // --- 夹层单元 ---
  const lowerGlassCy = f.topY + gl.t / 2;
  const lowerTop = f.topY + gl.t;
  const pvbCy = lowerTop + gl.pvbT / 2;
  const pvbTop = lowerTop + gl.pvbT;
  const upperGlassCy = pvbTop + gl.t / 2;
  const stackTop = pvbTop + gl.t;
  // --- 电控箱 ---
  const cx = cb.x, cz = cb.z;
  const footDX = cb.w / 2 - cb.foot.insetX;
  const footDZ = cb.d / 2 - cb.foot.insetZ;
  const cPadCy = cb.foot.padH / 2;
  const cStemCy = cb.foot.padH + cb.foot.stemH / 2;
  const cStemTop = cb.foot.padH + cb.foot.stemH;
  const plinthY0 = cb.plinth.y0;
  const plinthTop = plinthY0 + cb.plinth.h;
  const plinthCy = (plinthY0 + plinthTop) / 2;
  const plinthW = cb.w - 2 * cb.plinth.inset;
  const plinthD = cb.d - 2 * cb.plinth.inset;
  const bodyH = cb.h - plinthTop;
  const bodyCy = (plinthTop + cb.h) / 2;
  const frontZ = cz + cb.d / 2;
  const doorX0 = cx - cb.door.w / 2;
  const doorX1 = cx + cb.door.w / 2;
  const doorCx = cx;
  const doorCy = (cb.door.y0 + cb.door.y1) / 2;
  const doorH = cb.door.y1 - cb.door.y0;
  const doorZc = frontZ + cb.door.t / 2;
  const doorFront = frontZ + cb.door.t;
  const hingeX = doorX0 - cb.door.hingeR;
  const hingeZ = doorZc;
  const lockX = doorCx + cb.door.lockDx;
  const lockZ = doorFront + cb.door.lockH / 2;
  const hmiCy = cb.hmi.y;
  const hmiZc = doorFront + cb.hmi.t / 2;
  const hmiFront = doorFront + cb.hmi.t;
  const scrZc = hmiFront + cb.hmi.scrT / 2;
  const scrFront = hmiFront + cb.hmi.scrT;
  const speedCy = cb.speedDisp.y;
  const speedZc = doorFront + cb.speedDisp.t / 2;
  const speedFront = doorFront + cb.speedDisp.t;
  const btnXs = cb.btn.dxs.map((d) => cx + d);
  const btnZc = doorFront + cb.btn.h / 2;
  const estStemH = 0.010;
  const estCapH = cb.estop.headH - estStemH;
  const estBaseZc = doorFront + cb.estop.baseT / 2;
  const estStemZc = doorFront + cb.estop.baseT + estStemH / 2;
  const estCapZc = doorFront + cb.estop.baseT + estStemH + estCapH / 2;
  const estFront = doorFront + cb.estop.baseT + cb.estop.headH;
  const plateZc = doorFront + cb.plate.t / 2;
  const beaconX = cx, beaconZ = cz;
  const bBaseCy = cb.h + cb.beacon.baseH / 2;
  const bPoleCy = cb.h + cb.beacon.baseH + cb.beacon.poleH / 2;
  const bLampY0 = cb.h + cb.beacon.baseH + cb.beacon.poleH + cb.beacon.lampH / 2;
  const bLampStep = cb.beacon.lampH;
  const bCapCy = cb.h + cb.beacon.baseH + cb.beacon.poleH + 3 * cb.beacon.lampH + cb.beacon.capH / 2;
  const beaconTop = bCapCy + cb.beacon.capH / 2;
  return {
    halfLen, halfWid, beamBottom, sideCy, sideLen, sideZ, endX,
    legX, legZ, legBottom, legTop, legH, legCy, padCy, stemCy, stemTop,
    lowerCy, lowerHalfLen, lowerZ, lowerInnerZ, crossX, chainCy, chainZ, plateX,
    rollerCy, rollerEndZ, bearingZ, rollerXs,
    postX, postBot, postTop, postCy, railBot, railCy, railTop, railLen, postZ, railZ,
    lowerGlassCy, lowerTop, pvbCy, pvbTop, upperGlassCy, stackTop,
    footDX, footDZ, cPadCy, cStemCy, cStemTop, plinthY0, plinthTop, plinthCy, plinthW, plinthD,
    bodyH, bodyCy, bodyTop: cb.h, doorX0, doorX1, doorCx, doorCy, doorH, doorZc, doorFront,
    hingeX, hingeZ, lockX, lockZ, hmiCy, hmiZc, hmiFront, scrZc, scrFront,
    speedCy, speedZc, speedFront, btnXs, btnZc,
    estStemH, estCapH, estBaseZc, estStemZc, estCapZc, estFront, plateZc,
    beaconX, beaconZ, bBaseCy, bPoleCy, bLampY0, bLampStep, bCapCy, beaconTop,
  };
}

// ---------- ① 机身框架(侧梁 + 端梁 + 支腿/地脚 + 下围框 + 链罩 + 铭牌) ----------
function addFrame(root, mats, cfg, L) {
  const f = cfg.frame;
  const g = new THREE.Group();
  g.name = '过渡输送机机身';
  // 两侧长侧梁(沿 X,0.06×0.16,顶 = topY)
  mk(g, `侧梁-${NORTH}`, new THREE.BoxGeometry(L.sideLen, f.beamH, f.beamT), mats.body, 0, L.sideCy, -L.sideZ);
  mk(g, `侧梁-${SOUTH}`, new THREE.BoxGeometry(L.sideLen, f.beamH, f.beamT), mats.body, 0, L.sideCy, L.sideZ);
  // 两端端梁(沿 Z,夹在侧梁两端之间,外端面 = ±len/2)
  mk(g, `端梁-${WEST}`, new THREE.BoxGeometry(f.beamT, f.beamH, f.wid), mats.body, -L.endX, L.sideCy, 0);
  mk(g, `端梁-${EAST}`, new THREE.BoxGeometry(f.beamT, f.beamH, f.wid), mats.body, L.endX, L.sideCy, 0);
  // 方管支腿 ×4 + 可调地脚(垫 + 螺杆,顶入腿 0.01)
  for (const [sx, sz, tag] of CORNERS) {
    mk(g, `支腿-${tag}`, new THREE.BoxGeometry(f.legT, L.legH, f.legT), mats.leg, sx * L.legX, L.legCy, sz * L.legZ);
    mk(g, `地脚垫-${tag}`, cylY(f.foot.padR, f.foot.padH, 14), mats.pad, sx * L.legX, L.padCy, sz * L.legZ);
    mk(g, `地脚螺杆-${tag}`, cylY(f.foot.stemR, f.foot.stemH, 14), mats.plate, sx * L.legX, L.stemCy, sz * L.legZ);
  }
  // 下纵梁 ×2(端顶支腿内面) + 下横撑 ×2(端顶下纵梁内面)
  mk(g, `下纵梁-${NORTH}`, new THREE.BoxGeometry(2 * L.lowerHalfLen, f.lower.railH, f.lower.railT), mats.leg, 0, L.lowerCy, -L.lowerZ);
  mk(g, `下纵梁-${SOUTH}`, new THREE.BoxGeometry(2 * L.lowerHalfLen, f.lower.railH, f.lower.railT), mats.leg, 0, L.lowerCy, L.lowerZ);
  mk(g, `下横撑-${WEST}`, new THREE.BoxGeometry(f.lower.crossT, f.lower.railH, 2 * L.lowerInnerZ), mats.leg, -L.crossX, L.lowerCy, 0);
  mk(g, `下横撑-${EAST}`, new THREE.BoxGeometry(f.lower.crossT, f.lower.railH, 2 * L.lowerInnerZ), mats.leg, L.crossX, L.lowerCy, 0);
  // 南侧链传动罩(贴南侧梁外面,覆盖辊端链轮段)
  mk(g, '链传动罩', new THREE.BoxGeometry(f.chain.len, f.chain.h, f.chain.t), mats.leg, f.chain.x, L.chainCy, L.chainZ);
  // 设备铭牌(贴西端梁外面)
  mk(g, '设备铭牌', new THREE.BoxGeometry(f.plate.t, f.plate.h, f.plate.w), mats.plate, L.plateX, f.plate.y, 0);
  root.add(g);
}

// ---------- ② 输送辊道(InstancedMesh:9 根橡胶辊合 1 mesh + 辊端轴承座 ×18) ----------
// 性能:9 根同型 CylinderGeometry 共享,主循环 spinRollers 逐根绕自身纵轴自转
function addRollers(root, mats, cfg, L) {
  const c = cfg.conveyor, f = cfg.frame;
  const g = new THREE.Group();
  g.name = '过渡输送辊道(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: c.rollerStart,
    topY: f.topY, axis: 'z', mat: mats.roller, segments: 14,
    name: `过渡输送辊筒(InstancedMesh×${c.rollerCount})`,
  });
  if (im) {
    im.castShadow = false;
    im.receiveShadow = false;
    g.add(im);
  }
  // 辊端轴承座 ×2/辊:内面 = 辊端 z ±0.85,外面 = 侧梁内面 z ±0.89
  L.rollerXs.forEach((x, i) => {
    mk(g, `轴承座-${i + 1}-${NORTH}`, new THREE.BoxGeometry(c.bearing.w, c.bearing.h, c.bearing.d), mats.bearing, x, L.rollerCy, -L.bearingZ);
    mk(g, `轴承座-${i + 1}-${SOUTH}`, new THREE.BoxGeometry(c.bearing.w, c.bearing.h, c.bearing.d), mats.bearing, x, L.rollerCy, L.bearingZ);
  });
  root.add(g);
  return im;
}

// ---------- ③ 两侧护栏(立柱 ×4 立于侧梁顶 + 横杆 ×2 顶 = topY + railH) ----------
function addGuardrail(root, mats, cfg, L) {
  const c = cfg.conveyor;
  const g = new THREE.Group();
  g.name = '输送护栏';
  for (const [sx, sz, tag] of CORNERS) {
    mk(g, `护栏立柱-${tag}`, new THREE.BoxGeometry(c.post.w, c.post.h, c.post.d), mats.rail, sx * L.postX, L.postCy, sz * L.postZ);
  }
  mk(g, `护栏-${NORTH}`, new THREE.BoxGeometry(L.railLen, c.railBar.h, c.railBar.t), mats.rail, 0, L.railCy, -L.railZ);
  mk(g, `护栏-${SOUTH}`, new THREE.BoxGeometry(L.railLen, c.railBar.h, c.railBar.t), mats.rail, 0, L.railCy, L.railZ);
  root.add(g);
}

// ---------- ④ 台上过渡夹层单元(下玻璃 + PVB + 上玻璃,三层零间隙叠合) ----------
function addStack(root, mats, cfg, L) {
  const gl = cfg.glass;
  const g = new THREE.Group();
  g.name = '过渡夹层单元';
  mk(g, '夹层下玻璃', new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass, 0, L.lowerGlassCy, 0);
  mk(g, '夹层PVB胶片', new THREE.BoxGeometry(gl.len, gl.pvbT, gl.wid), mats.pvb, 0, L.pvbCy, 0);
  mk(g, '夹层上玻璃', new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass, 0, L.upperGlassCy, 0);
  root.add(g);
  return g;
}

// ---------- ⑤ 变频电控箱(地脚/踢脚/柜体/柜门/铰链/门锁 + HMI + 数显 + 按钮 + 急停 + 灯柱) ----------
function addCabinet(root, mats, cfg, L) {
  const c = cfg.cabinet;
  const g = new THREE.Group();
  g.name = '变频电控箱';
  // 可调地脚 ×4(垫 0~0.02 + 螺杆 0.02~0.08)
  for (const [sx, sz, tag] of CORNERS) {
    mk(g, `柜地脚垫-${tag}`, cylY(c.foot.padR, c.foot.padH, 14), mats.pad, c.x + sx * L.footDX, L.cPadCy, c.z + sz * L.footDZ);
    mk(g, `柜地脚螺杆-${tag}`, cylY(c.foot.stemR, c.foot.stemH, 14), mats.plate, c.x + sx * L.footDX, L.cStemCy, c.z + sz * L.footDZ);
  }
  // 踢脚(0.08~0.14) + 柜体(0.14~h)
  mk(g, '柜踢脚', new THREE.BoxGeometry(L.plinthW, c.plinth.h, L.plinthD), mats.leg, c.x, L.plinthCy, c.z);
  mk(g, '柜体', new THREE.BoxGeometry(c.w, L.bodyH, c.d), mats.panel, c.x, L.bodyCy, c.z);
  // 柜门(南面,z 1.75~1.762) + 铰链 ×2(西缘) + 门锁
  mk(g, '柜门', new THREE.BoxGeometry(c.door.w, L.doorH, c.door.t), mats.door, L.doorCx, L.doorCy, L.doorZc);
  mk(g, '门铰链-下', cylY(c.door.hingeR, c.door.hingeH, 14), mats.hinge, L.hingeX, c.door.hingeYs[0], L.hingeZ);
  mk(g, '门铰链-上', cylY(c.door.hingeR, c.door.hingeH, 14), mats.hinge, L.hingeX, c.door.hingeYs[1], L.hingeZ);
  mk(g, '门锁', cylZ(c.door.lockR, c.door.lockH, 14), mats.hinge, L.lockX, c.door.lockY, L.lockZ);
  // HMI 外框 + 触摸屏
  mk(g, 'HMI 外框', new THREE.BoxGeometry(c.hmi.w, c.hmi.h, c.hmi.t), mats.panel, L.doorCx, L.hmiCy, L.hmiZc);
  mk(g, 'HMI 触摸屏', new THREE.BoxGeometry(c.hmi.scrW, c.hmi.scrH, c.hmi.scrT), mats.screen, L.doorCx, L.hmiCy, L.scrZc);
  // 变频调速数显(蓝自发光,GD2500"传送速度为变频调速数字显示")
  mk(g, '变频数显', new THREE.BoxGeometry(c.speedDisp.w, c.speedDisp.h, c.speedDisp.t), mats.speed, L.doorCx, L.speedCy, L.speedZc);
  // 按钮 ×3
  L.btnXs.forEach((x, i) => {
    mk(g, `按钮-${i + 1}`, cylZ(c.btn.r, c.btn.h, 14), mats.btn[i], x, c.btn.y, L.btnZc);
  });
  // 急停(黄底 + 杆 + 蘑菇帽)
  mk(g, '急停底座', cylZ(c.estop.baseR, c.estop.baseT, 16), mats.estopBase, L.doorCx, c.estop.y, L.estBaseZc);
  mk(g, '急停头-杆', cylZ(c.estop.headStemR, L.estStemH, 14), mats.plate, L.doorCx, c.estop.y, L.estStemZc);
  mk(g, '急停头-帽', cylZ(c.estop.headR, L.estCapH, 16), mats.estopHead, L.doorCx, c.estop.y, L.estCapZc);
  // 柜门铭牌
  mk(g, '柜门铭牌', new THREE.BoxGeometry(c.plate.w, c.plate.h, c.plate.t), mats.plate, L.doorCx, c.plate.y, L.plateZc);
  // 柜顶三色信号灯柱(底座 → 灯杆 → 灯段 绿/黄/红 → 灯帽)
  mk(g, '灯柱底座', cylY(c.beacon.baseR, c.beacon.baseH, 14), mats.plate, L.beaconX, L.bBaseCy, L.beaconZ);
  mk(g, '灯杆', cylY(c.beacon.poleR, c.beacon.poleH, 14), mats.plate, L.beaconX, L.bPoleCy, L.beaconZ);
  ['绿', '黄', '红'].forEach((tag, i) => {
    mk(g, `信号灯-${tag}`, cylY(c.beacon.lampR, c.beacon.lampH, 14), mats.lamp[i], L.beaconX, L.bLampY0 + i * L.bLampStep, L.beaconZ);
  });
  mk(g, '灯帽', cylY(c.beacon.capR, c.beacon.capH, 14), mats.plate, L.beaconX, L.bCapCy, L.beaconZ);
  root.add(g);
}

// ---------- 入口:构建夹胶线过渡输送机 ----------
export function createTransitionConveyor(scene, cfg = TRANSFER) {
  if (!cfg || !cfg.frame) cfg = TRANSFER;
  const d = cfg;
  const L = transferLayout(cfg);
  const mats = createMaterials(cfg);
  const root = new THREE.Group();
  root.name = '过渡输送机';

  addFrame(root, mats, cfg, L);
  const rollers = addRollers(root, mats, cfg, L);
  addGuardrail(root, mats, cfg, L);
  const glass = addStack(root, mats, cfg, L); // 台上过渡夹层单元(返回组)
  addCabinet(root, mats, cfg, L);

  // T-121:应用配置落位(合片室东墙 21.5 与辊压机西端 30 之间,工艺流向沿 X 向东承接)
  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  return { root, joints: { rollers, glass }, scene };
}
