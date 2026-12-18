// 中空线氩气充气机(T-130,质量巡检第 30 项 · 真实性改进)
// 依据(Web 搜索 2026-08-13):广东亿鹏达环评主要设备"氩气充气机 1台";
//   天宝机器"在中空玻璃生产线的合片板压出口处进行充氩气操作,充氩气
//   结束后中空玻璃进入打胶生产线为中空玻璃打结构胶" —— 充气工位 =
//   合片板压(第一道密封)出口、打胶(第二道密封)之前;沈飞 ZCQYK-Z
//   智能充气机"外形 1100×500×1260mm,六通道,实时检测并显示充入氩气
//   含量,达到设定含量充气自动停止并报警提示";苏州 ZCJ02"底座为四只
//   万向轮,移动灵活,与中空线配套即实现在线快速充氩气";德国赫兰德
//   "充气浓度稳定在 90% 以上,满足国标/欧标/美标对充气浓度的要求"。
//   节能中空玻璃(LOW-E + 氩气)是行业标配工艺,此前中空线合片压合
//   (充气板压)后直接翻转打胶,缺出口独立充气工位。
// 结构(1:1 简化建模,去品牌化):万向轮底座 + 立式充气柜(柜体 + 数显
//   浓度屏 + 操作按钮 + 充气状态三色灯)+ 多路充气软管/充气枪(朝中空线
//   压接玻璃边条充气孔)+ 氩气气瓶组(钢瓶 ×2 + 瓶头阀 + 汇流排减压器)。
// 动画:充气节拍走 argonCycle 纯函数(node 可测,main.js 与冒烟测试共用
//   防漂移)—— 待机 → 充气(浓度 0→92% 数显爬升 + 橙灯呼吸 + 软管微颤)
//   → 充满自动停止(绿灯亮)→ 循环。经 Equipment 时钟体系受暂停/倍速/
//   重置统调;__ARGONFILL__ 钩子供自动化验证(浓度/相位/状态)。
// 定位:中空线线边配套设备(与涂布机/灌装机同族,非可点击设备清单)。
//
// 第 18 轮(拟真度审计)重构:旧实现审计留证(写进 test-argon-filler-detail.mjs)——
//   ① 实心底盘 1.2×0.12×0.6 贴地(y 0~0.12),四角「万向轮」是 r 0.05 球体、球心 y 0.05
//      半埋底盘(轮顶 0.10 < 板底? 板从 y 0 起,轮与板互穿),无叉板/转盘/顶板/轮轴;
//   ② 柜体底 y 0 直接落地,与底盘(y 0~0.12)实体互穿 0.12 m;
//   ③ 操作面板 Box(w 0.55×h 0.907×d 0.275) 中心 z 0.26 ⇒ 前凸出柜面 0.148 m(一块厚板),
//      数显屏(z 0.275~0.295)与按钮(同 z 0.285)全部埋在面板实体(前脸 0.3975)内 0.10 m;
//   ④ 三色灯为 r 0.035 球体、球心仅高出柜顶 0.028(下半 0.007 埋入柜顶),无灯座/灯柱;
//   ⑤ 软管是直圆柱 (len 1.1, 中心 z 0.712, 半长 0.55 ⇒ 尾端 0.162 已插入柜内 0.088),
//      枪头在软管末端之外 0.44 m 悬空(软管远端点 hz+0.55·cos,枪心 hz+0.99·cos),
//      且枪高 0.475~0.631 m 与注释「约 0.9m 高」不符;软管是直管无弧垂/无分气块;
//   ⑥ 气瓶 r 0.14 中心 z −0.275 ⇒ 瓶体 z −0.415..−0.135 探出底盘北缘(半深 0.3)0.115 m;
//   ⑦ 汇流排 φ0.05×0.5 沿 Z 放置(x 0.038, z −0.525..−0.025)伸出台面 0.225 m、不接两瓶
//      瓶头阀(两瓶在 x −0.132 / +0.208);减压器 y 0.965 底 0.895 距汇流排顶 0.83 悬空 0.065,
//      无猪尾管/压力表/供气软管;瓶头阀底 1.18 距瓶顶 1.17 悬空 0.01。
// 本轮重构:`argonLayout(cfg, C = ARGONFILL)` 纯函数派生全部坐标(90+ 键):
//   万向脚轮 ×4(轮/叉板 ×2/顶板/转盘/轮轴/制动臂)+ 前轮制动踏板 ×2 → 接地;
//   方管底架(纵梁 ×2 + 横梁 ×2)+ 台面板 1.2×0.6×0.02(顶 0.27 = 柜底);
//   柜体(底 0.27、顶 1.53)坐台面板:柜门 + 铰链 ×2 + 门把 + 操作面板 + 数显屏 + 按钮 ×3 +
//   急停(座+钮)+ 铭牌 + 右侧散热百叶 ×6;柜顶灯柱底座 + 灯杆 + 三色灯段 ×3 + 灯帽;
//   柜右前侧分气块 + 分气接头 ×4 → 弯垂软管 ×4(CatmullRom Tube)→ 枪架(支臂 ×2 + 枪夹 ×4)
//   上的充气枪 ×4(枪体/枪嘴/枪柄/接头,喷嘴朝下 0.85 m 待用);
//   柜北地面 40L 气瓶 ×2(底座圈/瓶身/肩部/瓶口颈/瓶头阀/手阀轮)+ 固定架(立柱 ×2/横梁 ×2/
//   抱箍 ×2/侧梁 ×4)+ 猪尾管 ×2 → 汇流排 → 减压器 + 压力表 + 供气软管 → 柜背进气接头。
import * as THREE from 'three';
import { ARGONFILL } from '../../config/equipment-config.js';

// ---------- 充气节拍纯函数(T-130,node 可测零 THREE) ----------
// t: 设备本地时钟(仿真秒,由 Equipment 时钟体系推进);cfg: ARGONFILL.idle。
// 返回 { phase, filling, done, pct }:
//   phase   周期相位 0..1(循环)
//   filling 充气中 ? 1 : 0(充气段:充气头压接玻璃边条,浓度爬升)
//   done    充满自动停止 ? 1 : 0(浓度达设定值,绿灯亮 + 提示)
//   pct     当前氩气浓度 0..target(数显屏显示值,充气段 smoothstep 爬升,
//           充满段保持 target —— 复刻"实时检测显示含量,达到设定自动停止")
// 非法/退化配置防御:cycleDur 非有限或 ≤0 → 回退 6.0;target 非有限或
//   ≤0 → 回退 0.92;fillF/doneF 非有限或越界 → 回退 0.7/0.15;
//   t 非有限 → 相位钳 0(恒待机,零 NaN)。
export function argonCycle(t, cfg = ARGONFILL.idle) {
  const dur = Number.isFinite(cfg.cycleDur) && cfg.cycleDur > 0 ? cfg.cycleDur : 6.0;
  const target = Number.isFinite(cfg.target) && cfg.target > 0 ? cfg.target : 0.92;
  const fillF = Number.isFinite(cfg.fillF) && cfg.fillF > 0 && cfg.fillF < 1 ? cfg.fillF : 0.7;
  const doneF = Number.isFinite(cfg.doneF) && cfg.doneF > 0 && cfg.doneF < 1 - fillF ? cfg.doneF : 0.15;
  const t0 = Number.isFinite(t) ? t : 0;
  const phase = ((t0 % dur) + dur) % dur / dur;
  const p = Math.min(1, Math.max(0, phase));
  const filling = p < fillF ? 1 : 0;
  const done = p >= fillF && p < fillF + doneF ? 1 : 0;
  const u = Math.min(1, Math.max(0, p / fillF)); // 充气段内进度 0..1
  const smooth = u * u * (3 - 2 * u); // smoothstep:慢启动 → 快速 → 渐稳
  const pct = done ? target : +((target * smooth).toFixed(3));
  return { phase: +p.toFixed(3), filling, done, pct };
}

// ---------- 布局纯函数:由配置派生全部构件坐标(无 THREE,node 可测) ----------
// 坐标系:root 原点在落位地面中心;+Z 朝中空线(南),+X 朝东;柜体正面在 +Z。
export function argonLayout(cfg = ARGONFILL) {
  const cab = cfg.cabinet;
  const b = cfg.base;
  const cs = cfg.caster;
  const h = cfg.hoses;
  const cy = cfg.cylinders;

  // —— 脚轮与底架 ——
  const wheelR = b.wheelR;
  const casterH = 2 * wheelR + 0.01 + cs.plateT + cs.swivelH; // 0.12 + 间隙 0.01 + 顶板 + 转盘
  const railTop = casterH + b.railH;
  const deckTop = railTop + b.topT;
  const railZ = b.d / 2 - cs.inZ; // 纵梁/脚轮 z = ±0.22
  const tieX = b.w / 2 - b.tieW / 2; // 横梁 x = ±0.57
  const tieLen = 2 * (railZ - b.railW / 2); // 0.38 夹在两纵梁内面之间
  const casterXs = [-(b.w / 2 - cs.inX), b.w / 2 - cs.inX]; // ±0.50
  const casterZs = [-railZ, railZ]; // ±0.22(落在纵梁正下方)
  const forkTopY = casterH - (cs.swivelH + cs.plateT);
  const forkY = forkTopY - cs.forkH / 2;
  const forkPlateY = casterH - cs.swivelH - cs.plateT / 2;
  const swivelY = casterH - cs.swivelH / 2;
  const wheelY = wheelR;
  const casterXOff = cs.wheelW / 2 + cs.forkT / 2;
  const axleLen = cs.wheelW + 2 * cs.forkT + 0.02;
  const railY = casterH + b.railH / 2;
  const tieY = casterH + b.tieH / 2;
  const deckY = railTop + b.topT / 2;
  const brakeDX = cs.brakeDX;

  // —— 柜体 / 柜门 / 面板 ——
  const cabY0 = deckTop;
  const cabY1 = deckTop + cab.h;
  const cabFront = cab.d / 2;
  const cabBack = -cab.d / 2;
  const doorY = cabY0 + cab.door.bottom + cab.door.h / 2;
  const doorZ = cabFront + cab.door.t / 2;
  const doorFront = cabFront + cab.door.t;
  const hingeX = -(cab.door.w / 2 + cab.door.hingeXOff);
  const hingeYs = cab.door.hingeYs.map((dy) => doorY + dy);
  const handleX = cab.door.handleX;
  const handleZ = doorFront + cab.door.handleD / 2;
  const faceX = cab.face.x;
  const faceY = cabY0 + cab.face.y;
  const faceZ = doorFront + cab.face.t / 2;
  const faceFront = doorFront + cab.face.t;
  const screenY = cabY0 + cab.face.screenY;
  const screenZ = faceFront + cab.face.screenT / 2;
  const btnY = cabY0 + cab.face.btnY;
  const btnZ = faceFront + cab.face.btnT / 2;
  const btnXs = cab.face.btnXs.map((dx) => faceX + dx);
  const estopX = faceX + cab.face.estopX;
  const estopBaseZ = faceFront + cab.face.estopBaseH / 2;
  const estopZ = faceFront + cab.face.estopH / 2;
  const plateX = cab.plate.x;
  const plateY = cabY0 + cab.plate.y;
  const plateZ = doorFront + cab.plate.t / 2;
  const louverX = cab.w / 2 + cab.louver.w / 2;
  const louverYs = Array.from({ length: cab.louver.n }, (_, i) => cabY0 + cab.louver.y0 + i * cab.louver.pitch);

  // —— 柜顶三色灯柱 ——
  const towerX = cab.tower.x;
  const towerZ = cab.tower.z;
  const towerBaseY = cabY1 + cab.tower.baseH / 2;
  const poleBottom = cabY1 + cab.tower.baseH;
  const poleY = poleBottom + cab.tower.poleH / 2;
  const poleTop = poleBottom + cab.tower.poleH;
  const lampYs = [0, 1, 2].map((i) => poleTop + cab.tower.segH * (i + 0.5));
  const towerCapY = poleTop + 3 * cab.tower.segH + cab.tower.capH / 2;

  // —— 分气块 / 软管 / 枪架 / 充气枪 ——
  const blockX = cab.w / 2 + h.block.x;
  const blockY = h.block.y;
  const blockZ = h.block.z;
  const portX = blockX + h.block.w / 2 + h.port.len / 2;
  const portYs = h.port.ys.map((dy) => blockY + dy);
  const railX = h.rail.x;
  const rackY = h.rail.y;
  const railZc = h.rail.z;
  const railZ0 = railZc - h.rail.len / 2;
  const railZ1 = railZc + h.rail.len / 2;
  const armX = cab.w / 2 + h.rail.armLen / 2;
  const armZ = h.rail.armZ;
  const clipZs = h.lance.zs;
  const lanceY = h.lance.y;
  const lanceTop = lanceY + h.lance.h / 2;
  const lanceBottom = lanceY - h.lance.h / 2;
  const nozzleY = lanceBottom - h.lance.nozzleH / 2;
  const connY = lanceTop + h.lance.connH / 2;
  const gripX = railX + h.lance.gripDX;
  const gripY = h.lance.gripY;
  // 逐路软管点列(每条自各自分气接头引出,弧垂 sag / 外鼓 bow)
  const hoseRuns = clipZs.map((zk, k) => {
    const y0 = portYs[Math.min(k, portYs.length - 1)];
    const dy = zk - blockZ;
    return [
      [portX + 0.02, y0, blockZ],
      [portX + h.lance.bow * 0.55, y0 - h.lance.sag, blockZ + dy * 0.25],
      [portX + h.lance.bow, (y0 + connY) / 2 + 0.02, blockZ + dy * 0.70],
      [railX + h.lance.bow * 0.55, connY + 0.05, zk],
      [railX, connY, zk],
    ];
  });

  // —— 气瓶组 / 固定架 / 汇流排 / 减压器 / 供气 ——
  const zCyl = -(b.d / 2 + cy.gap + cy.r); // −0.465
  const bottleTop = cy.baseH + cy.bodyH; // 1.23
  const bottleY = cy.baseH + cy.bodyH / 2;
  const shoulderY = bottleTop + cy.shoulderH / 2;
  const neckBottom = bottleTop + cy.shoulderH;
  const neckY = neckBottom + cy.neckH / 2;
  const valveBottom = neckBottom + cy.neckH;
  const valveY = valveBottom + cy.valveH / 2;
  const valveTop = valveBottom + cy.valveH;
  const handwheelY = valveTop + cy.wheelT / 2;
  const bottleH = valveTop + cy.wheelT;
  const postX = cy.rack.postX;
  const postZ = zCyl - cy.r - cy.rack.back;
  const postY = cy.rack.postH / 2;
  const barZ = postZ;
  const barYs = cy.rack.barYs.slice();
  const strapZ = zCyl + cy.r + cy.rack.strapT / 2;
  const strapYs = cy.rack.strapYs.slice();
  const sideX = postX;
  const sideZ = (postZ + strapZ) / 2;
  const sideLen = Math.abs(strapZ - postZ) + 0.02;
  const man = cy.manifoldSeg;
  const manifoldX = man.x;
  const manifoldY = man.y;
  const manifoldZ = postZ - cy.rack.postW / 2 - man.r - 0.005;
  const manifoldLen = man.len;
  const pigtailRuns = cy.xs.map((x) => [
    [x, valveY, zCyl - 0.02],
    [x, valveY - 0.04, zCyl - 0.11],
    [x, manifoldY + 0.08, manifoldZ + 0.06],
    [x, manifoldY + man.r, manifoldZ],
  ]);
  const reducerX = cy.reducer.x;
  const reducerY = manifoldY + man.r + cy.reducer.h / 2;
  const reducerTop = reducerY + cy.reducer.h / 2;
  const gaugeZ = manifoldZ + man.r + cy.reducer.r + cy.reducer.gaugeT / 2;
  const gaugeStemZ = (manifoldZ + cy.reducer.r + gaugeZ - cy.reducer.gaugeT / 2) / 2;
  const inletX = cy.supply.inletX;
  const inletY = cy.supply.inletY;
  const inletZ = cabBack - cy.supply.inletLen / 2;
  const supplyPts = [
    [reducerX, reducerTop, manifoldZ],
    [reducerX + 0.05, reducerTop + 0.04, manifoldZ + 0.14],
    [reducerX + 0.01, inletY + 0.05, (manifoldZ + inletZ) / 2],
    [inletX, inletY, inletZ - cy.supply.inletLen / 2],
  ];

  return {
    wheelR, casterH, railTop, deckTop, railZ, tieX, tieLen, casterXs, casterZs,
    forkTopY, forkY, forkPlateY, swivelY, wheelY, casterXOff, axleLen, railY, tieY, deckY, brakeDX,
    cabY0, cabY1, cabFront, cabBack, doorY, doorZ, doorFront, hingeX, hingeYs, handleX, handleZ,
    faceX, faceY, faceZ, faceFront, screenY, screenZ, btnY, btnZ, btnXs, estopX, estopBaseZ, estopZ,
    plateX, plateY, plateZ, louverX, louverYs,
    towerX, towerZ, towerBaseY, poleY, poleTop, lampYs, towerCapY,
    blockX, blockY, blockZ, portX, portYs, railX, rackY, railZc, railZ0, railZ1, armX, armZ,
    clipZs, lanceY, lanceTop, lanceBottom, nozzleY, connY, gripX, gripY, hoseRuns,
    zCyl, bottleY, bottleTop, shoulderY, neckY, valveY, valveTop, handwheelY, bottleH,
    postX, postZ, postY, postH: cy.rack.postH, barZ, barYs, strapZ, strapYs, sideX, sideZ, sideLen,
    manifoldX, manifoldY, manifoldZ, manifoldLen, pigtailRuns,
    reducerX, reducerY, reducerTop, gaugeZ, gaugeStemZ, inletX, inletY, inletZ, supplyPts,
  };
}

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// 命名并落位
function put(parent, name, geo, mat, x, y, z, opts) {
  const m = mesh(geo, mat, opts);
  m.name = name;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// 空间曲线管(TubeGeometry)
function tube(points, seg, radius, radialSeg = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, seg, radius, radialSeg, false);
}

// ---------- 材质 ----------
function createMaterials(C) {
  const c = C.cabinet;
  const h = C.hoses;
  const cy = C.cylinders;
  const b = C.base;
  return {
    cabinet: new THREE.MeshStandardMaterial({ color: c.body, metalness: 0.55, roughness: 0.45 }),
    panel: new THREE.MeshStandardMaterial({ color: c.panel, metalness: 0.6, roughness: 0.4 }),
    screen: new THREE.MeshStandardMaterial({ color: c.screen, emissive: c.screenLit, emissiveIntensity: 0.15, roughness: 0.35 }),
    lampFilling: new THREE.MeshStandardMaterial({ color: 0xff9a3c, emissive: 0xff9a3c, emissiveIntensity: 0.1, roughness: 0.3 }),
    lampDone: new THREE.MeshStandardMaterial({ color: 0x2fae5e, emissive: 0x2fae5e, emissiveIntensity: 0.12, roughness: 0.3 }),
    lampAlarm: new THREE.MeshStandardMaterial({ color: 0xd9534f, emissive: 0xd9534f, emissiveIntensity: 0.1, roughness: 0.3 }),
    btn: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.5, roughness: 0.4 }),
    hose: new THREE.MeshStandardMaterial({ color: h.color, metalness: 0.4, roughness: 0.6 }),
    tip: new THREE.MeshStandardMaterial({ color: h.tipColor, metalness: 0.4, roughness: 0.5 }),
    cylinder: new THREE.MeshStandardMaterial({ color: cy.color, metalness: 0.75, roughness: 0.3 }),
    collar: new THREE.MeshStandardMaterial({ color: cy.collar, metalness: 0.7, roughness: 0.35 }),
    manifold: new THREE.MeshStandardMaterial({ color: cy.manifold, metalness: 0.7, roughness: 0.4 }),
    base: new THREE.MeshStandardMaterial({ color: b.color, metalness: 0.5, roughness: 0.55 }),
    rail: new THREE.MeshStandardMaterial({ color: b.railColor, metalness: 0.55, roughness: 0.5 }),
    deck: new THREE.MeshStandardMaterial({ color: b.topColor, metalness: 0.45, roughness: 0.55 }),
    wheel: new THREE.MeshStandardMaterial({ color: 0x14181c, metalness: 0.6, roughness: 0.5 }),
    rack: new THREE.MeshStandardMaterial({ color: 0x3a444f, metalness: 0.55, roughness: 0.5 }),
    gauge: new THREE.MeshStandardMaterial({ color: 0xf0ece2, metalness: 0.2, roughness: 0.4 }),
    estop: new THREE.MeshStandardMaterial({ color: c.face.estopColor, metalness: 0.3, roughness: 0.45, emissive: c.face.estopColor, emissiveIntensity: 0.08 }),
    estopBase: new THREE.MeshStandardMaterial({ color: c.face.estopBaseColor, metalness: 0.4, roughness: 0.45 }),
    label: new THREE.MeshStandardMaterial({ color: 0xe6e1d3, metalness: 0.3, roughness: 0.5 }),
  };
}

// ---------- ① 万向脚轮 ×4 + 方管底架 + 台面板 ----------
function addBase(root, L, C, mats) {
  const g = new THREE.Group();
  g.name = '脚轮底架';
  const cs = C.caster;
  const b = C.base;

  const wheelGeo = new THREE.CylinderGeometry(L.wheelR, L.wheelR, cs.wheelW, 18);
  wheelGeo.rotateZ(Math.PI / 2); // 轮轴沿 X
  const axleGeo = new THREE.CylinderGeometry(cs.axleR, cs.axleR, L.axleLen, 8);
  axleGeo.rotateZ(Math.PI / 2);
  const forkPlateGeo = new THREE.BoxGeometry(cs.forkT, cs.forkH, cs.forkD);
  const topPlateGeo = new THREE.BoxGeometry(cs.plateW, cs.plateT, cs.plateW);
  const swivelGeo = new THREE.CylinderGeometry(cs.swivelR, cs.swivelR, cs.swivelH, 14);
  const brakeGeo = new THREE.BoxGeometry(cs.brakeW, cs.brakeH, cs.brakeD);
  const pedalGeo = new THREE.BoxGeometry(cs.pedalW, cs.pedalH, cs.pedalD);

  for (const cx of L.casterXs) {
    const sx = Math.sign(cx);
    for (const cz of L.casterZs) {
      put(g, '脚轮', wheelGeo, mats.wheel, cx, L.wheelY, cz);
      put(g, '脚轮叉板', forkPlateGeo, mats.rail, cx - L.casterXOff, L.forkY, cz);
      put(g, '脚轮叉板', forkPlateGeo, mats.rail, cx + L.casterXOff, L.forkY, cz);
      put(g, '脚轮顶板', topPlateGeo, mats.rail, cx, L.forkPlateY, cz);
      put(g, '脚轮转盘', swivelGeo, mats.rail, cx, L.swivelY, cz);
      put(g, '脚轮轴', axleGeo, mats.wheel, cx, L.wheelY, cz);
      // 制动臂(脚轮外侧)+ 前轮制动踏板
      put(g, '脚轮制动臂', brakeGeo, mats.rail, cx + sx * L.brakeDX, cs.brakeY, cz);
      if (cz > 0) put(g, '制动踏板', pedalGeo, mats.deck, cx + sx * L.brakeDX, cs.pedalY, cz + cs.pedalD / 2 - 0.01);
    }
  }

  // 方管底架:纵梁 ×2(沿 X)+ 横梁 ×2(沿 Z,夹在两纵梁内面之间)
  const railGeo = new THREE.BoxGeometry(b.w, b.railH, b.railW);
  for (const z of [-L.railZ, L.railZ]) put(g, '底架纵梁', railGeo, mats.rail, 0, L.railY, z);
  const tieGeo = new THREE.BoxGeometry(b.tieW, b.tieH, L.tieLen);
  for (const x of [-L.tieX, L.tieX]) put(g, '底架横梁', tieGeo, mats.rail, x, L.tieY, 0);
  put(g, '底架台面板', new THREE.BoxGeometry(b.w, b.topT, b.d), mats.deck, 0, L.deckY, 0, { receiveShadow: true });

  root.add(g);
}

// ---------- ② 立式充气柜(柜体/柜门/面板/屏/按钮/急停/铭牌/百叶/灯柱) ----------
function addCabinet(root, L, C, mats) {
  const g = new THREE.Group();
  g.name = '充气机柜';
  const c = C.cabinet;

  put(g, '充气柜柜体', new THREE.BoxGeometry(c.w, c.h, c.d), mats.cabinet, 0, L.cabY0 + c.h / 2, 0);
  put(g, '柜门', new THREE.BoxGeometry(c.door.w, c.door.h, c.door.t), mats.panel, 0, L.doorY, L.doorZ);
  const hingeGeo = new THREE.CylinderGeometry(c.door.hingeR, c.door.hingeR, c.door.hingeH, 10);
  for (const hy of L.hingeYs) put(g, '柜门铰链', hingeGeo, mats.btn, L.hingeX, hy, L.doorZ);
  put(g, '柜门把手', new THREE.BoxGeometry(c.door.handleW, c.door.handleH, c.door.handleD), mats.btn, L.handleX, L.doorY, L.handleZ);

  // 操作面板(门面上的凸起薄板)+ 数显屏
  put(g, '充气柜操作面板', new THREE.BoxGeometry(c.face.w, c.face.h, c.face.t), mats.panel, L.faceX, L.faceY, L.faceZ);
  const screen = put(g, '氩气浓度数显屏', new THREE.BoxGeometry(c.screenW, c.screenH, c.face.screenT), mats.screen, L.faceX, L.screenY, L.screenZ);
  // 按钮 ×3(设定/启动/停止):轴向沿 Z
  const btnGeo = new THREE.CylinderGeometry(c.btnR, c.btnR, c.face.btnT, 14);
  btnGeo.rotateX(Math.PI / 2);
  const btnNames = ['设定按钮', '启动按钮', '停止按钮'];
  L.btnXs.forEach((bx, i) => put(g, btnNames[i], btnGeo, mats.btn, bx, L.btnY, L.btnZ));
  // 急停(黄底座 + 红蘑菇头)
  const estBaseGeo = new THREE.CylinderGeometry(c.face.estopBaseR, c.face.estopBaseR, c.face.estopBaseH, 16);
  estBaseGeo.rotateX(Math.PI / 2);
  put(g, '急停按钮座', estBaseGeo, mats.estopBase, L.estopX, L.btnY, L.estopBaseZ);
  const estGeo = new THREE.CylinderGeometry(c.face.estopR, c.face.estopR, c.face.estopH, 16);
  estGeo.rotateX(Math.PI / 2);
  put(g, '急停按钮', estGeo, mats.estop, L.estopX, L.btnY, L.estopZ);

  // 设备铭牌(门面右下)+ 右侧散热百叶 ×6
  put(g, '设备铭牌', new THREE.BoxGeometry(c.plate.w, c.plate.h, c.plate.t), mats.label, L.plateX, L.plateY, L.plateZ);
  const louverGeo = new THREE.BoxGeometry(c.louver.w, c.louver.h, c.louver.len);
  for (const ly of L.louverYs) put(g, '柜体散热百叶', louverGeo, mats.cabinet, L.louverX, ly, c.louver.z);

  // 柜顶三色灯柱:底座 + 灯杆 + 三色灯段 ×3 + 灯帽
  put(g, '状态灯柱底座', new THREE.CylinderGeometry(c.tower.baseR, c.tower.baseR, c.tower.baseH, 16), mats.collar, L.towerX, L.towerBaseY, L.towerZ);
  put(g, '状态灯柱', new THREE.CylinderGeometry(c.tower.poleR, c.tower.poleR, c.tower.poleH, 12), mats.collar, L.towerX, L.poleY, L.towerZ);
  const segGeo = new THREE.CylinderGeometry(c.tower.segR, c.tower.segR, c.tower.segH, 16);
  const lampFilling = put(g, '充气中状态灯', segGeo, mats.lampFilling, L.towerX, L.lampYs[0], L.towerZ);
  const lampDone = put(g, '充满完成状态灯', segGeo, mats.lampDone, L.towerX, L.lampYs[1], L.towerZ);
  const lampAlarm = put(g, '充气报警状态灯', segGeo, mats.lampAlarm, L.towerX, L.lampYs[2], L.towerZ);
  put(g, '状态灯帽', new THREE.CylinderGeometry(c.tower.segR, c.tower.segR * 0.82, c.tower.capH, 16), mats.collar, L.towerX, L.towerCapY, L.towerZ);

  root.add(g);
  return { screen, lampFilling, lampDone, lampAlarm };
}

// ---------- ③ 分气块 / 弯垂软管 / 枪架 / 充气枪 ----------
function addHoses(root, L, C, mats) {
  const g = new THREE.Group();
  g.name = '充气软管组';
  const h = C.hoses;
  // 分气块(贴柜体右面)+ 分气接头 ×4(朝 +X)
  put(g, '分气块', new THREE.BoxGeometry(h.block.w, h.block.h, h.block.d), mats.manifold, L.blockX, L.blockY, L.blockZ);
  const portGeo = new THREE.CylinderGeometry(h.port.r, h.port.r, h.port.len, 10);
  portGeo.rotateZ(Math.PI / 2);
  for (const py of L.portYs) put(g, '分气接头', portGeo, mats.manifold, L.portX, py, L.blockZ);

  // 枪架:横梁(沿 Z)+ 支臂 ×2 + 枪夹 ×4
  put(g, '枪架', new THREE.BoxGeometry(h.rail.w, h.rail.h, h.rail.len), mats.rail, L.railX, L.rackY, L.railZc);
  const armGeo = new THREE.BoxGeometry(h.rail.armLen, h.rail.armW, h.rail.armW);
  for (const az of L.armZ) put(g, '枪架支臂', armGeo, mats.rail, L.armX, L.rackY, az);
  const clipGeo = new THREE.TorusGeometry(h.rail.clipR, h.rail.clipWire, 8, 14);
  clipGeo.rotateX(Math.PI / 2); // 环面水平,套住竖直枪体
  for (const zk of L.clipZs) put(g, '枪夹', clipGeo, mats.rail, L.railX, L.rackY, zk);

  // 充气枪 ×4:枪体 + 枪嘴(朝下)+ 枪柄 + 接头 + 弯垂软管
  const bodyGeo = new THREE.CylinderGeometry(h.lance.r, h.lance.r, h.lance.h, 14);
  const nozzleGeo = new THREE.CylinderGeometry(h.lance.nozzleR, h.lance.nozzleTipR, h.lance.nozzleH, 12);
  const gripGeo = new THREE.BoxGeometry(h.lance.gripW, h.lance.gripH, h.lance.gripD);
  const connGeo = new THREE.CylinderGeometry(h.lance.connR, h.lance.connR, h.lance.connH, 10);
  L.clipZs.forEach((zk, k) => {
    put(g, '充气枪', bodyGeo, mats.tip, L.railX, L.lanceY, zk);
    put(g, '充气枪嘴', nozzleGeo, mats.tip, L.railX, L.nozzleY, zk);
    put(g, '充气枪柄', gripGeo, mats.hose, L.gripX, L.gripY, zk);
    put(g, '充气枪接头', connGeo, mats.manifold, L.railX, L.connY, zk);
    put(g, '充气软管', tube(L.hoseRuns[k], h.lance.seg, h.lance.tubeR), mats.hose, 0, 0, 0);
  });

  root.add(g);
  return g;
}

// ---------- ④ 40L 氩气气瓶 ×2 + 固定架 + 汇流排 / 减压器 / 压力表 / 供气软管 ----------
function addCylinders(root, L, C, mats) {
  const g = new THREE.Group();
  g.name = '氩气气瓶组';
  const cy = C.cylinders;
  const r = cy.r;

  const baseRingGeo = new THREE.CylinderGeometry(cy.baseR || r + 0.005, cy.baseR || r + 0.005, cy.baseH, 20);
  const bodyGeo = new THREE.CylinderGeometry(r, r, cy.bodyH, 20);
  const shoulderGeo = new THREE.CylinderGeometry(cy.shoulderTopR, r, cy.shoulderH, 20);
  const neckGeo = new THREE.CylinderGeometry(cy.neckR, cy.neckR, cy.neckH, 12);
  const valveGeo = new THREE.CylinderGeometry(cy.valveTopR, cy.valveR, cy.valveH, 12);
  const wheelGeo = new THREE.CylinderGeometry(cy.wheelR, cy.wheelR, cy.wheelT, 14);
  const pigtailR = cy.manifoldSeg.pigtailR;
  const pigtailSeg = cy.manifoldSeg.pigtailSeg;

  cy.xs.forEach((x, i) => {
    put(g, '氩气钢瓶底座', baseRingGeo, mats.collar, x, cy.baseH / 2, L.zCyl);
    put(g, '氩气钢瓶', bodyGeo, mats.cylinder, x, L.bottleY, L.zCyl);
    put(g, '钢瓶肩部', shoulderGeo, mats.cylinder, x, L.shoulderY, L.zCyl);
    put(g, '瓶口颈', neckGeo, mats.collar, x, L.neckY, L.zCyl);
    put(g, '瓶头阀', valveGeo, mats.collar, x, L.valveY, L.zCyl);
    put(g, '瓶阀手轮', wheelGeo, mats.manifold, x, L.handwheelY, L.zCyl);
    put(g, '瓶阀连接管', tube(L.pigtailRuns[i], pigtailSeg, pigtailR), mats.manifold, 0, 0, 0);
  });

  // 气瓶固定架:立柱 ×2 + 横梁 ×2 + 前抱箍 ×2 + 侧梁 ×4
  const rk = cy.rack;
  const postGeo = new THREE.BoxGeometry(rk.postW, rk.postH, rk.postW);
  for (const sx of [-L.postX, L.postX]) put(g, '气瓶架立柱', postGeo, mats.rack, sx, L.postY, L.postZ);
  const barGeo = new THREE.BoxGeometry(rk.barW, rk.barH, rk.postW);
  for (const by of L.barYs) put(g, '气瓶架横梁', barGeo, mats.rack, 0, by, L.barZ);
  const strapW = 2 * (L.sideX - 0.01);
  const strapGeo = new THREE.BoxGeometry(strapW, rk.strapH, rk.strapT);
  for (const sy of L.strapYs) put(g, '气瓶抱箍', strapGeo, mats.rack, 0, sy, L.strapZ);
  const sideGeo = new THREE.BoxGeometry(0.02, rk.strapH, L.sideLen);
  for (const sy of L.strapYs) {
    put(g, '气瓶抱箍侧梁', sideGeo, mats.rack, -L.sideX, sy, L.sideZ);
    put(g, '气瓶抱箍侧梁', sideGeo, mats.rack, L.sideX, sy, L.sideZ);
  }

  // 汇流排(沿 X)+ 减压器 + 压力表(朝南)+ 压力表接头
  const man = cy.manifoldSeg;
  const manGeo = new THREE.CylinderGeometry(man.r, man.r, L.manifoldLen, 12);
  manGeo.rotateZ(Math.PI / 2);
  put(g, '氩气汇流排', manGeo, mats.manifold, L.manifoldX, L.manifoldY, L.manifoldZ);
  put(g, '减压器', new THREE.CylinderGeometry(cy.reducer.r, cy.reducer.r, cy.reducer.h, 14), mats.manifold, L.reducerX, L.reducerY, L.manifoldZ);
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10);
  stemGeo.rotateX(Math.PI / 2);
  put(g, '压力表接头', stemGeo, mats.manifold, L.reducerX, L.reducerY, L.gaugeStemZ);
  const gaugeGeo = new THREE.CylinderGeometry(cy.reducer.gaugeR, cy.reducer.gaugeR, cy.reducer.gaugeT, 16);
  gaugeGeo.rotateX(Math.PI / 2);
  put(g, '压力表', gaugeGeo, mats.gauge, L.reducerX, L.reducerY, L.gaugeZ);

  // 供气软管(减压器顶 → 柜背进气接头)
  put(g, '供气软管', tube(L.supplyPts, cy.supply.seg, cy.supply.r), mats.hose, 0, 0, 0);
  const inletGeo = new THREE.CylinderGeometry(cy.supply.inletR, cy.supply.inletR, cy.supply.inletLen, 12);
  inletGeo.rotateX(Math.PI / 2);
  put(g, '进气接头', inletGeo, mats.manifold, L.inletX, L.inletY, L.inletZ);

  root.add(g);
}

// ---------- 入口:构建氩气充气机 ----------
// 落位:中空线合片压合机东端线边北侧(合片板压出口,充气完成后进翻转台
// 转平送打胶机水平封胶);柜体南侧/右侧软管与枪架,北侧气瓶组朝操作带。
export function createArgonFiller(scene, cfg = ARGONFILL) {
  const root = new THREE.Group();
  root.name = '氩气充气机';
  const L = argonLayout(cfg);
  const mats = createMaterials(cfg);

  addBase(root, L, cfg, mats);
  const cab = addCabinet(root, L, cfg, mats);
  const hoses = addHoses(root, L, cfg, mats);
  addCylinders(root, L, cfg, mats);

  root.position.set(cfg.pos.x, 0, cfg.pos.z);
  scene.add(root);
  return {
    root,
    joints: {
      screen: cab.screen, // 数显浓度屏(充气时青亮,强度随浓度)
      lampFilling: cab.lampFilling, // 充气橙灯(充气段呼吸)
      lampDone: cab.lampDone, // 充满绿灯(达设定浓度自动停止)
      lampAlarm: cab.lampAlarm, // 报警红灯(常暗,异常语义)
      hoses, // 充气软管组(充气段微颤)
    },
  };
}
