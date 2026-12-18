// 设备操作侧附件:落地 HMI 操作台 + 就地按钮站(S3 建模真实性迭代;第 19 轮拟真度审计重构)
// ----------------------------------------------------------------------------
// 背景:建模真实性普查发现 23/46 个设备模块缺"操作侧"附件 —— 真实工业设备 100% 配备
//   操作员交互界面(落地 HMI 操作台 + 就地按钮站),缺了就像"设备自己在跑没人管",
//   观众近距离看设备特写(按 3)时真实感不足。钢化炉 / 风栅急冷段 / 高压釜 /
//   智能仓储等核心设备均在缺失名单内。
// 本模块先补齐三大卖点之首「钢化炉内部透视」镜头必然拍到的两处:钢化炉加热段 +
//   风栅急冷段(均属按 3「设备特写」机位覆盖范围)。
// 设计(对照真实产线):
//  ① 落地操作台:底座柜 + 25° 斜面台 + 触摸屏(HMI,自发光)+ 启停按钮 + 状态灯;
//  ② 就地按钮站:立柱 + 按钮盒 + 急停蘑菇头(红,**黄色背景板**)+ 启动(绿)/ 停止(红);
// 官方依据(MP-21,U-13 溯源 §3.3 P2,台账 docs/modeling-provenance.md):
//   · **GB/T 16754-2021《机械安全 急停功能 设计原则》**(等同采用 **ISO 13850:2015**):
//     "致动器(按钮、拉绳等)必须为**红色**,背景(安装面板)应为**黄色**;急停按钮通常为
//     红色蘑菇头按钮带**黄色背景**";"急停装置应位于**每个操作控制站**,除非风险评估显示
//     没有必要";"预定手动触发的急停装置,其致动机构宜安装在站立面(地面/平台面)
//     **0.6m~1.7m**";"电气急停装置应采用**机械锁闩的直接断开原理**";"按下后……**手动
//     复位**,禁止自动复位"(对照 IEC 60204-1 电气设备要求、ISO 13849-1/IEC 62061
//     性能等级至少 PLr=c 或 SIL1)。
//   · 落地 HMI 操作台形态为**通用工业人机界面面板**(底座柜 + 斜面台 + 触摸屏 + 启停按钮
//     + 状态灯)通用做法,不涉品牌。
//   本模型据此核对:按钮站高 1.2m、急停致动器高约 1.16m → **均落在 0.6~1.7m 区间**;
//   急停红色致动器已配**黄色背景板**(MP-21 补:原模型缺黄底,属国标强制项,故破例做这一
//   处非注释级修正,非纯注释)。
//  ③ 纯几何增量,不进可点击设备清单(设备表 25 台零漂移),userData.diagram 标记
//     → 拾取读作"XX 操作台(示意)"而非漂浮;
//  ④ 全部构件随父组落位,调用方只给相对坐标。
// 落位约束(已实测扫描):钢化炉 x=0/z=7.6(炉体 x∈[-1.35,1.35])、风栅 x=0/z=20.5;
//   两者西侧 x=-2.8 地面层无占用(参观通道在 x=-44;配电层动力柜在东侧 x=2,
//   与本操作台分列炉体两侧、语义不同不冲突)。
// ----------------------------------------------------------------------------
// 第 19 轮(拟真度审计 2026-12-18)留证 → 重构:23 台设备共用本模块,旧实现全部网格 `.name` 为空:
//   · HMI 操作台:柜体 0.6×0.8×0.48(y 0~0.8)直落地面无地脚;「踢脚」为 0.62×0.04×0.5 整箱外凸 0.01
//     (非内凹踢脚);「斜面台板」Box(0.6,0.05,0.4128) 绕 X −25° 后法向 = (0, 0.9063, −0.4226)
//     朝上偏后 —— 斜面**反向倾斜**、屏面背对操作员(+Z),台板 AABB 最低点 0.820 悬空于柜顶 0.80 之上 0.020;
//     触摸屏 Box(0.22,0.012,0.16) 心到斜面中心面 +0.0121、半厚 0.006 ⇒ 外表面 0.0181 < 斜面半厚 0.025,
//     整块**埋在斜板内不可见**;3 按钮(φ0.044×0.018)心到斜面中心面 −0.0559、背面 −0.0469 距斜板底面 −0.025
//     **悬空 0.0219 且朝下**;运行灯为 r 0.026 球体悬于 (0.22, 1.13, −0.16),距斜面上表面 0.2366、
//     距柜顶 0.304,无灯座灯杆;无柜门/铰链/门锁/铭牌/HMI 外框/急停。
//   · 就地按钮站:底板 0.16×0.03×0.16 薄板插 φ0.064 立柱,无法兰/柱帽;按钮盒 0.15×0.2×0.09 前脸 z 0.095;
//     急停黄底板(z 0.041~0.049)与红蘑菇头(z 0.035~0.065)整体**埋在盒内 0.030~0.046 不可见**
//     (GB/T 16754 强制项失效);启停按钮仅凸出 0.013 无护圈;无铭牌/指示灯。
// 本轮重构(配置见 equipment-config.js `OPERATORCONSOLE`;`consoleLayout`/`stationLayout` 派生全部坐标):
//   · 操作台:4 可调地脚(0~0.02)+ 内凹踢脚(0.54×0.08×0.42,内缩 0.03)+ 柜体(0.10~0.74)
//     + 柜门 0.42×0.54×0.012 + 铰链 ×2 + 门锁 + 铭牌 + 24° 斜置操作台箱体(上缘高 h=1.10,
//     侧封板 ×2 落到柜内、前挡板、后挡板)+ HMI 外框 0.30×0.24×0.016 + 触摸屏 0.22×0.16×0.006(微凸 0.002)
//     + 启/停/复位按钮 ×3(φ0.044×0.018)+ 急停黄底 φ0.104×0.008 + 红蘑菇头 φ0.072/φ0.060×0.030(致动器高 1.12)
//     + 后部灯柱(底座/灯杆/运行指示灯);
//   · 按钮站:底板 0.18×0.02 + 法兰 φ0.11×0.012 + 立柱 φ0.052 + 柱帽 + 按钮盒 0.16×0.26×0.10(前脸 z 0.110)
//     + 铭牌 + 急停黄底(面 0.118)+ 红蘑菇头(0.118~0.148)+ 启/停按钮 ×2 + 盒顶指示灯;
//   · 两处急停均暴露 `setEstopPressed`(单网格沿 Z 下沉 0.022,ISO 13850 按下保持/手动复位)。
import * as THREE from 'three';
import { OPERATORCONSOLE } from '../../config/equipment-config.js';

const OC = OPERATORCONSOLE;

// ---------- 配置归一化 ----------
export function normalizeOperatorConsole(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  // 尺寸须为正有限数:负值/0/NaN 一律回退默认(防负尺寸几何导致包围盒反转)
  const fin = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  return {
    enabled: o.enabled !== false,
    label: String(o.label || '操作台'),
    cabinetColor: col(o.cabinetColor, 0x39424b),   // 柜体深灰
    panelColor: col(o.panelColor, 0x2b333c),       // 斜面板
    screenColor: col(o.screenColor, 0x39c6e0),     // HMI 屏(青蓝自发光)
    btnRunColor: col(o.btnRunColor, 0x4ade80),     // 启动绿
    btnStopColor: col(o.btnStopColor, 0xe05252),   // 停止红
    estopColor: col(o.estopColor, 0xd93a2f),       // 急停红
    postColor: col(o.postColor, 0x4a5460),         // 立柱钢灰
    // 台体尺寸(米,真实落地操作台:高 1.1m 左右、宽 0.6m)
    w: fin(o.w, OC.console.w), d: fin(o.d, OC.console.d), h: fin(o.h, OC.console.h),
    // 屏(10" ~ 0.22×0.16)
    screenW: fin(o.screenW, OC.console.screen.w), screenH: fin(o.screenH, OC.console.screen.h),
    // 就地按钮站
    stationH: fin(o.stationH, OC.station.stationH),
  };
}

// ---------- HMI 操作台布局(纯函数,局部原点 = 地面落点中心;屏朝 +Z) ----------
// 第 19 轮(拟真度审计 2026-12-18)几何:24° 斜面朝 +Z 操作员,斜置头宽 0.44(两侧留柜顶台面)、
// 楔形侧封板贴柜顶,前/后挡板封斜面与柜顶间隙,灯柱立柜顶左后角,急停/按钮/触摸屏均外露可触。
export function consoleLayout(cfg) {
  const c = normalizeOperatorConsole(cfg);
  const k = OC.console;
  const w = c.w, d = c.d, h = c.h;
  const footH = k.foot.h;
  const plinthH = k.plinth.h;
  const cabY0 = footH + plinthH;                 // 0.10 柜体底(踢脚顶)
  const cabY1 = h - k.body.drop;                 // 0.74 柜体顶
  const cabH = cabY1 - cabY0;
  const plinthW = w - 2 * k.plinth.inset;
  const plinthD = d - 2 * k.plinth.inset;
  const plinthY = footH + plinthH / 2;
  const footXs = [-(w / 2 - k.foot.insetX), w / 2 - k.foot.insetX];
  const footZs = [-(d / 2 - k.foot.insetZ), d / 2 - k.foot.insetZ];
  const footY = footH / 2;
  // 24° 斜面:上缘(后)高 h、下缘(前)zFront
  const deg = k.slope.deg;
  const angle = deg * Math.PI / 180;
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  const slopeLen = k.slope.len, headT = k.slope.headT;
  const headW = w - 2 * k.slope.headWInsetX;      // 斜置头宽 0.44(柜顶两侧留台面，后左角立灯柱)
  const zFront = d / 2 - k.slope.frontInset;
  const yFront = h - slopeLen * sinA;
  const yc = h - (slopeLen / 2) * sinA;          // 斜面中心面原点 y
  const zc = zFront - (slopeLen / 2) * cosA;     // 斜面中心面原点 z
  const zBackTop = zFront - slopeLen * cosA;
  const frontBotY = yFront - headT * cosA;
  const frontBotZ = zFront - headT * sinA;
  const backBotY = h - headT * cosA;
  const backBotZ = zBackTop - headT * sinA;
  // 前挡板(柜顶 → 箱体前下缘)/ 后挡板(柜顶 → 箱体后下缘)
  const riserH = frontBotY - cabY1;
  const riserT = k.slope.riserT;
  const riserY = cabY1 + riserH / 2;
  const riserZ = frontBotZ - riserT / 2;
  const rearH = backBotY - cabY1;
  const rearT = k.slope.rearT;
  const rearY = cabY1 + rearH / 2;
  const rearZ = backBotZ - rearT / 2;
  // 侧封板:三角形楔形侧板(前下角 = 前挡板底、后下角 = 后挡板底、上缘贴箱体底面 A→B)
  const sideT = k.slope.sideT;
  const sideX = headW / 2 - sideT / 2;
  const riserW = headW - 2 * sideT;               // 前/后挡板与侧封板内缘齐平
  const rearW = headW - 2 * sideT;
  // 柜门 / 铰链 / 门锁 / 铭牌
  const doorW = k.door.w, doorH = k.door.h, doorT = k.door.t;
  const doorY = cabY0 + cabH / 2;
  const doorZ = d / 2 + doorT / 2;
  const doorFront = d / 2 + doorT;
  const hingeX = -(doorW / 2 + k.door.hingeDX);
  const hingeYs = [doorY - k.door.hingeDY, doorY + k.door.hingeDY];
  const hingeZ = doorFront + 0.002;              // 铰链筒半埋门面 0.007、外露 0.011
  const lockX = doorW / 2 - k.door.lockDX;
  const lockY = doorY;
  const lockZ = doorFront + k.door.lockH / 2;
  const plateX = k.plate.x;
  const plateY = doorY + doorH / 2 - k.plate.yF;
  const plateZ = doorFront + k.plate.t / 2;
  // HMI 外框 + 屏(斜面局部系:x 宽 / y 沿斜面向上 / z 法向、z=0 即台面)
  const bezelW = c.screenW + 2 * k.screen.bezelPad;
  const bezelH = c.screenH + 2 * k.screen.bezelPad;
  const bezelT = k.screen.bezelT;
  const screenT = k.screen.screenT;
  const screenY = k.screen.y;
  const screenZ = bezelT - screenT / 2 + k.screen.raised;
  // 台面按钮 ×3 / 急停
  const btnXs = k.btn.xs.slice();
  const btnY = k.btn.y, btnR = k.btn.r, btnH = k.btn.h, btnZ = btnH / 2;
  const estopX = k.estop.x, estopY = k.estop.y;
  const estopBaseZ = k.estop.baseT / 2;
  const estopZ = k.estop.baseT + k.estop.headH / 2;
  const estopTop = k.estop.baseT + k.estop.headH;
  // 后部灯柱(柜顶后左角,避让后挡板 rearW/2)
  const lampX = -(w / 2 - k.lamp.xFit);
  const lampZ = -(d / 2 - k.lamp.zInset);
  const lampBaseY = cabY1 + k.lamp.baseH / 2;
  const poleY = cabY1 + k.lamp.baseH + k.lamp.poleH / 2;
  const poleTop = cabY1 + k.lamp.baseH + k.lamp.poleH;
  const lampY = poleTop + k.lamp.lampH / 2;
  const lampTop = poleTop + k.lamp.lampH;
  const bezelTopY = yc + (screenY + bezelH / 2) * sinA + bezelT * cosA;
  const topY = Math.max(h, bezelTopY, lampTop);
  return {
    w, d, h, footH, footY, footXs, footZs, plinthH, plinthW, plinthD, plinthY, headW,
    cabY0, cabY1, cabH, deg, angle, cosA, sinA, slopeLen, headT, zFront, yFront, yc, zc, zBackTop,
    frontBotY, frontBotZ, backBotY, backBotZ, riserH, riserW, riserT, riserY, riserZ,
    rearH, rearW, rearT, rearY, rearZ, sideT, sideX,
    doorW, doorH, doorT, doorY, doorZ, doorFront, hingeX, hingeYs, hingeZ,
    lockX, lockY, lockZ, plateX, plateY, plateZ,
    bezelW, bezelH, bezelT, screenT, screenY, screenZ,
    btnXs, btnY, btnR, btnH, btnZ,
    estopX, estopY, estopBaseZ, estopZ, estopTop,
    lampX, lampZ, lampBaseY, poleY, poleTop, lampY, lampTop, bezelTopY, topY,
  };
}

// ---------- 就地按钮站立柱布局(纯函数,局部原点 = 地面落点中心) ----------
// 第 19 轮(拟真度审计 2026-12-18):底板 + 法兰 + 立柱 + 顶帽,按钮盒抱柱前伸,急停/启停外露、指示灯置盒顶。
export function stationLayout(cfg) {
  const c = normalizeOperatorConsole(cfg);
  const s = OC.station;
  const H = c.stationH;
  const baseW = s.base.w, baseH = s.base.h, baseY = baseH / 2;
  const flangeR = s.flange.r, flangeH = s.flange.h, flangeY = baseH + flangeH / 2;
  const postR = s.post.r, postH = H - baseH, postY = (baseH + H) / 2;
  const capR = s.post.capR, capH = s.post.capH, capY = H + capH / 2, capTop = H + capH;
  const boxW = s.box.w, boxH = s.box.h, boxD = s.box.d;
  const boxY = H - s.box.yF;
  const boxTop = boxY + boxH / 2, boxBottom = boxY - boxH / 2;
  const boxRear = postR - s.box.embed;           // 盒背贴柱(前侧嵌入柱面 0.016)
  const boxZ = boxRear + boxD / 2;
  const boxFront = boxRear + boxD;
  const estopY = boxY + s.estop.dy;
  const estopBaseZ = boxFront + s.estop.baseT / 2;
  const estopZ = boxFront + s.estop.baseT + s.estop.headH / 2;
  const estopTop = boxFront + s.estop.baseT + s.estop.headH;
  const btnX = s.btn.dx, btnY = boxY + s.btn.dy, btnZ = boxFront + s.btn.h / 2;
  const plateY = boxY + s.plate.dy, plateZ = boxFront + s.plate.t / 2;
  const lampBaseY = boxTop + s.lamp.baseH / 2;
  const lampY = boxTop + s.lamp.baseH + s.lamp.h / 2;
  const lampTop = boxTop + s.lamp.baseH + s.lamp.h;
  const topY = Math.max(capTop, lampTop);
  return {
    stationH: H, baseW, baseH, baseY, flangeR, flangeH, flangeY,
    postR, postH, postY, capR, capH, capY, capTop,
    boxW, boxH, boxD, boxY, boxTop, boxBottom, boxRear, boxZ, boxFront,
    estopY, estopBaseZ, estopZ, estopTop, btnX, btnY, btnZ, plateY, plateZ,
    lampBaseY, lampY, lampTop, topY,
  };
}

const TITLE = '设备操作台(示意)';
const SUB = '操作员交互界面 · HMI 触摸屏 + 启停按钮 + 急停按钮站';

function mark(obj, label) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = label ? `${label}(示意)` : TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

function addMesh(parent, name, geo, mat, x, y, z, label) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.set(x, y, z);
  mark(m, label);
  parent.add(m);
  return m;
}

function makeMaterials(c) {
  const std = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  return {
    cab: std(c.cabinetColor, 0.5, 0.5),
    panel: std(c.panelColor, 0.45, 0.42),
    screen: new THREE.MeshStandardMaterial({
      color: c.screenColor, emissive: c.screenColor, emissiveIntensity: 0.55, metalness: 0.1, roughness: 0.3,
    }),
    btnRun: std(c.btnRunColor, 0.2, 0.45),
    btnStop: std(c.btnStopColor, 0.2, 0.45),
    btnReset: std(0x8d99a3, 0.2, 0.45),
    estop: std(c.estopColor, 0.15, 0.4),
    estopBase: std(0xf0c419, 0.2, 0.5),
    post: std(c.postColor, 0.55, 0.45),
    dark: std(0x1c2128, 0.4, 0.6),
    plinth: std(0x22282f, 0.4, 0.6),
    plate: std(0x9aa7b3, 0.6, 0.35),
    lamp: new THREE.MeshStandardMaterial({
      color: c.btnRunColor, emissive: c.btnRunColor, emissiveIntensity: 0.7, metalness: 0.2, roughness: 0.35,
    }),
  };
}

// ---------- ① 落地 HMI 操作台 ----------
// 局部原点 = 地面落点中心;ry 绕 Y 朝向(0 = 屏朝 +Z)
export function createOperatorConsole(cfg) {
  const c = normalizeOperatorConsole(cfg);
  const L = consoleLayout(c);
  const k = OC.console;
  const M = makeMaterials(c);
  const g = new THREE.Group();
  g.name = `${c.label}·HMI 操作台`;

  // 落地:4 可调地脚(0~0.02)→ 内凹踢脚 → 柜体
  const footGeo = new THREE.CylinderGeometry(k.foot.r, k.foot.r, k.foot.h, 12);
  for (const x of L.footXs) {
    for (const z of L.footZs) addMesh(g, '操作台地脚', footGeo, M.dark, x, L.footY, z, c.label);
  }
  addMesh(g, '操作台踢脚板', new THREE.BoxGeometry(L.plinthW, L.plinthH, L.plinthD), M.plinth, 0, L.plinthY, 0, c.label);
  addMesh(g, '操作台柜体', new THREE.BoxGeometry(c.w, L.cabH, c.d), M.cab, 0, L.cabY0 + L.cabH / 2, 0, c.label);

  // 柜门(正面 +Z):门板 + 铰链 ×2 + 门锁 + 铭牌
  addMesh(g, '操作台柜门', new THREE.BoxGeometry(L.doorW, L.doorH, L.doorT), M.panel, 0, L.doorY, L.doorZ, c.label);
  const hingeGeo = new THREE.CylinderGeometry(k.door.hingeR, k.door.hingeR, k.door.hingeH, 10);
  for (const y of L.hingeYs) addMesh(g, '柜门铰链', hingeGeo, M.plate, L.hingeX, y, L.hingeZ, c.label);
  const lockGeo = new THREE.CylinderGeometry(k.door.lockR, k.door.lockR, k.door.lockH, 12).rotateX(Math.PI / 2);
  addMesh(g, '柜门锁', lockGeo, M.plate, L.lockX, L.lockY, L.lockZ, c.label);
  addMesh(g, '设备铭牌', new THREE.BoxGeometry(k.plate.w, k.plate.h, k.plate.t), M.plate, L.plateX, L.plateY, L.plateZ, c.label);

  // 斜置操作台箱体(面板局部系:x 宽 / y 沿斜面向上 / z 台面法向,z=0 = 台面)
  const panel = new THREE.Group();
  panel.name = '斜面操作台';
  panel.position.set(0, L.yc, L.zc);
  panel.rotation.x = L.angle - Math.PI / 2;
  g.add(panel);
  addMesh(panel, '斜面操作台箱体', new THREE.BoxGeometry(L.headW, L.slopeLen, L.headT), M.cab, 0, 0, -L.headT / 2, c.label);
  // 三角形侧封板(截面四边形:前下 D(柜顶) → 前上 A(箱体前下缘) → 后上 B(箱体后下缘) → 后下 C(柜顶))
  const cheek = new THREE.Shape();
  cheek.moveTo(L.frontBotZ, L.cabY1);
  cheek.lineTo(L.frontBotZ, L.frontBotY);
  cheek.lineTo(L.backBotZ, L.backBotY);
  cheek.lineTo(L.backBotZ, L.cabY1);
  cheek.closePath();
  const cheekGeo = new THREE.ExtrudeGeometry(cheek, { depth: L.sideT, bevelEnabled: false });
  cheekGeo.rotateY(-Math.PI / 2);
  cheekGeo.translate(L.sideT, 0, 0);
  addMesh(g, '斜面侧封板', cheekGeo, M.cab, -L.headW / 2, 0, 0, c.label);
  addMesh(g, '斜面侧封板', cheekGeo, M.cab, L.headW / 2 - L.sideT, 0, 0, c.label);
  addMesh(g, '斜面前挡板', new THREE.BoxGeometry(L.riserW, L.riserH, L.riserT), M.cab, 0, L.riserY, L.riserZ, c.label);
  addMesh(g, '斜面后挡板', new THREE.BoxGeometry(L.rearW, L.rearH, L.rearT), M.cab, 0, L.rearY, L.rearZ, c.label);

  // HMI 外框 + 触摸屏
  addMesh(panel, 'HMI 触摸屏外框', new THREE.BoxGeometry(L.bezelW, L.bezelH, L.bezelT), M.panel, 0, L.screenY, L.bezelT / 2, c.label);
  addMesh(panel, 'HMI 触摸屏', new THREE.BoxGeometry(c.screenW, c.screenH, L.screenT), M.screen, 0, L.screenY, L.screenZ, c.label);

  // 台面按钮 ×3(启动绿 / 停止红 / 复位灰;轴向沿台面法向 +Z)
  const btnGeo = new THREE.CylinderGeometry(L.btnR, L.btnR, L.btnH, 12).rotateX(Math.PI / 2);
  const btnDefs = [
    { name: '启动按钮', mat: M.btnRun },
    { name: '停止按钮', mat: M.btnStop },
    { name: '复位按钮', mat: M.btnReset },
  ];
  for (let i = 0; i < btnDefs.length; i++) {
    addMesh(panel, btnDefs[i].name, btnGeo, btnDefs[i].mat, L.btnXs[i], L.btnY, L.btnZ, c.label);
  }

  // 急停:黄底板 + 红蘑菇头(致动器高 1.12,落 GB/T 16754 0.6~1.7 m)
  const estBaseGeo = new THREE.CylinderGeometry(k.estop.baseR, k.estop.baseR, k.estop.baseT, 16).rotateX(Math.PI / 2);
  addMesh(panel, '急停按钮底板', estBaseGeo, M.estopBase, L.estopX, L.estopY, L.estopBaseZ, c.label);
  const estGeo = new THREE.CylinderGeometry(k.estop.headTopR, k.estop.headBotR, k.estop.headH, 14).rotateX(Math.PI / 2);
  const estop = addMesh(panel, '急停按钮', estGeo, M.estop, L.estopX, L.estopY, L.estopZ, c.label);
  const estopZ0 = estop.position.z;
  // A5:急停"按下态"(ISO 13850 机械锁闩按下保持、手动复位;单网格沿台面法向下沉 0.022)
  g.setEstopPressed = (pressed) => {
    estop.position.z = estopZ0 - (pressed ? k.press : 0);
  };

  // 后部灯柱:底座 + 灯杆 + 运行指示灯(柜顶后左角)
  addMesh(g, '灯柱底座', new THREE.CylinderGeometry(k.lamp.baseR, k.lamp.baseR, k.lamp.baseH, 12), M.post, L.lampX, L.lampBaseY, L.lampZ, c.label);
  addMesh(g, '灯杆', new THREE.CylinderGeometry(k.lamp.poleR, k.lamp.poleR, k.lamp.poleH, 10), M.post, L.lampX, L.poleY, L.lampZ, c.label);
  addMesh(g, '运行指示灯', new THREE.CylinderGeometry(k.lamp.lampR, k.lamp.lampR, k.lamp.lampH, 12), M.lamp, L.lampX, L.lampY, L.lampZ, c.label);

  return g;
}

// ---------- ② 就地按钮站(立柱式) ----------
// 局部原点 = 地面落点中心
export function createPushButtonStation(cfg) {
  const c = normalizeOperatorConsole(cfg);
  const L = stationLayout(c);
  const s = OC.station;
  const M = makeMaterials(c);
  const g = new THREE.Group();
  g.name = `${c.label}·就地按钮站`;

  // 落地:底板 + 法兰 + 立柱 + 柱帽
  addMesh(g, '按钮站底板', new THREE.BoxGeometry(L.baseW, L.baseH, L.baseW), M.plinth, 0, L.baseY, 0, c.label);
  addMesh(g, '按钮站法兰', new THREE.CylinderGeometry(L.flangeR, L.flangeR, L.flangeH, 16), M.post, 0, L.flangeY, 0, c.label);
  addMesh(g, '按钮站立柱', new THREE.CylinderGeometry(L.postR, L.postR, L.postH, 12), M.post, 0, L.postY, 0, c.label);
  addMesh(g, '立柱顶帽', new THREE.CylinderGeometry(L.capR, L.capR, L.capH, 12), M.post, 0, L.capY, 0, c.label);

  // 按钮盒(正面朝 +Z,盒背嵌入柱面 0.016)
  addMesh(g, '按钮盒', new THREE.BoxGeometry(L.boxW, L.boxH, L.boxD), M.panel, 0, L.boxY, L.boxZ, c.label);
  addMesh(g, '按钮站铭牌', new THREE.BoxGeometry(s.plate.w, s.plate.h, s.plate.t), M.plate, 0, L.plateY, L.plateZ, c.label);

  // 急停背景黄板(GB/T 16754-2021 / ISO 13850:2015 强制:致动器须红色、背景须黄色)
  const estBackGeo = new THREE.CylinderGeometry(s.estop.baseR, s.estop.baseR, s.estop.baseT, 16).rotateX(Math.PI / 2);
  addMesh(g, '急停按钮底板', estBackGeo, M.estopBase, 0, L.estopY, L.estopBaseZ, c.label);
  // 急停蘑菇头(红,顶部朝 +Z)
  const estGeo = new THREE.CylinderGeometry(s.estop.headTopR, s.estop.headBotR, s.estop.headH, 14).rotateX(Math.PI / 2);
  const estop = addMesh(g, '急停按钮', estGeo, M.estop, 0, L.estopY, L.estopZ, c.label);
  const estopZ0 = estop.position.z;

  // 启动(绿)/ 停止(红)按钮
  const btnGeo = new THREE.CylinderGeometry(s.btn.r, s.btn.r, s.btn.h, 10).rotateX(Math.PI / 2);
  addMesh(g, '启动按钮', btnGeo, M.btnRun, -L.btnX, L.btnY, L.btnZ, c.label);
  addMesh(g, '停止按钮', btnGeo, M.btnStop, L.btnX, L.btnY, L.btnZ, c.label);

  // 盒顶状态指示灯
  addMesh(g, '指示灯座', new THREE.CylinderGeometry(s.lamp.baseR, s.lamp.baseR, s.lamp.baseH, 12), M.post, 0, L.lampBaseY, L.boxZ, c.label);
  addMesh(g, '状态指示灯', new THREE.CylinderGeometry(s.lamp.r, s.lamp.r, s.lamp.h, 12), M.lamp, 0, L.lampY, L.boxZ, c.label);

  // A5(2026-09-29 人因与安全联锁):急停"**按下态**" —— 急停触发时蘑菇头**下沉**。
  //   依据 GB/T 16754-2021 / ISO 13850:2015:电气急停装置应采用"**机械锁闩的直接断开原理**",
  //   按下后保持按下位置、须**手动复位**才弹起。以 **Group 方法**形式暴露,
  //   **不改返回值类型** → 23+ 调用方(各设备模块)零改动。
  g.setEstopPressed = (pressed) => {
    estop.position.z = estopZ0 - (pressed ? s.press : 0);
  };

  return g;
}
