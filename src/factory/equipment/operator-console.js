// 设备操作侧附件:落地 HMI 操作台 + 就地按钮站(S3 建模真实性迭代)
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
import * as THREE from 'three';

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
    w: fin(o.w, 0.6), d: fin(o.d, 0.48), h: fin(o.h, 1.1),
    // 屏(10" ~ 0.22×0.16)
    screenW: fin(o.screenW, 0.22), screenH: fin(o.screenH, 0.16),
    // 就地按钮站
    stationH: fin(o.stationH, 1.2),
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

// ---------- ① 落地 HMI 操作台 ----------
// 局部原点 = 地面落点中心;ry 绕 Y 朝向(0 = 屏朝 +Z)
export function createOperatorConsole(cfg) {
  const c = normalizeOperatorConsole(cfg);
  const g = new THREE.Group();
  g.name = `${c.label}·HMI 操作台`;

  const cabMat = new THREE.MeshStandardMaterial({ color: c.cabinetColor, metalness: 0.5, roughness: 0.5 });
  const panelMat = new THREE.MeshStandardMaterial({ color: c.panelColor, metalness: 0.45, roughness: 0.42 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: c.screenColor, emissive: c.screenColor, emissiveIntensity: 0.55, metalness: 0.1, roughness: 0.3,
  });

  // 底座柜(落地 → 台面下)
  const baseH = c.h - 0.3;
  const base = new THREE.Mesh(new THREE.BoxGeometry(c.w, baseH, c.d), cabMat);
  base.position.y = baseH / 2;
  mark(base, c.label); g.add(base);

  // 底座踢脚(与地面过渡,避免"贴图悬空"感)
  const kick = new THREE.Mesh(new THREE.BoxGeometry(c.w + 0.02, 0.04, c.d + 0.02),
    new THREE.MeshStandardMaterial({ color: 0x22282f, metalness: 0.4, roughness: 0.6 }));
  kick.position.y = 0.02;
  mark(kick, c.label); g.add(kick);

  // 斜面台板(25° 后仰,操作员站立视角正对)
  const slope = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.05, c.d * 0.86), panelMat);
  slope.position.set(0, baseH + 0.13, 0.03);
  slope.rotation.x = -25 * Math.PI / 180;
  mark(slope, c.label); g.add(slope);

  // HMI 触摸屏(嵌在斜面板上,自发光)
  const screen = new THREE.Mesh(new THREE.BoxGeometry(c.screenW, 0.012, c.screenH), screenMat);
  screen.position.set(0, baseH + 0.155, 0.055);
  screen.rotation.x = -25 * Math.PI / 180;
  mark(screen, c.label); g.add(screen);

  // 台面按钮:启动(绿)/ 停止(红)/ 复位(灰)
  const btnDefs = [
    { x: -0.16, color: c.btnRunColor },
    { x: 0.0, color: c.btnStopColor },
    { x: 0.16, color: 0x8d99a3 },
  ];
  for (const b of btnDefs) {
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.018, 12),
      new THREE.MeshStandardMaterial({ color: b.color, metalness: 0.2, roughness: 0.45 }),
    );
    btn.position.set(b.x, baseH + 0.115, 0.13);
    btn.rotation.x = -25 * Math.PI / 180;
    mark(btn, c.label); g.add(btn);
  }

  // 运行状态灯(柜顶,绿 = 自动运行)
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 10, 8),
    new THREE.MeshStandardMaterial({ color: c.btnRunColor, emissive: c.btnRunColor, emissiveIntensity: 0.7 }),
  );
  lamp.position.set(c.w / 2 - 0.08, c.h + 0.03, -c.d / 2 + 0.08);
  mark(lamp, c.label); g.add(lamp);

  return g;
}

// ---------- ② 就地按钮站(立柱式) ----------
// 局部原点 = 地面落点中心
export function createPushButtonStation(cfg) {
  const c = normalizeOperatorConsole(cfg);
  const g = new THREE.Group();
  g.name = `${c.label}·就地按钮站`;

  const postMat = new THREE.MeshStandardMaterial({ color: c.postColor, metalness: 0.55, roughness: 0.45 });

  // 立柱 + 底座
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x2b333c, metalness: 0.5, roughness: 0.5 }));
  pad.position.y = 0.015;
  mark(pad, c.label); g.add(pad);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, c.stationH, 10), postMat);
  post.position.y = c.stationH / 2;
  mark(post, c.label); g.add(post);

  // 按钮盒(正面朝 +Z)
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.5 }));
  box.position.set(0, c.stationH - 0.12, 0.05);
  mark(box, c.label); g.add(box);

  // 急停背景黄板(GB/T 16754-2021 / ISO 13850:2015 强制:致动器须红色、背景须黄色)
  const estopBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.008, 16),
    new THREE.MeshStandardMaterial({ color: 0xf0c419, metalness: 0.2, roughness: 0.5 }),
  );
  estopBack.position.set(0, c.stationH - 0.045, 0.045);
  estopBack.rotation.x = Math.PI / 2;
  mark(estopBack, c.label); g.add(estopBack);

  // 急停蘑菇头(红,顶部)
  const estop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.03, 0.03, 14),
    new THREE.MeshStandardMaterial({ color: c.estopColor, metalness: 0.15, roughness: 0.4 }),
  );
  estop.position.set(0, c.stationH - 0.045, 0.05);
  estop.rotation.x = Math.PI / 2;
  mark(estop, c.label); g.add(estop);

  // 启动(绿)/ 停止(红)按钮
  for (const b of [{ y: -0.06, color: c.btnRunColor }, { y: -0.115, color: c.btnStopColor }]) {
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.016, 10),
      new THREE.MeshStandardMaterial({ color: b.color, metalness: 0.2, roughness: 0.45 }),
    );
    btn.position.set(0, c.stationH - 0.12 + b.y, 0.1);
    btn.rotation.x = Math.PI / 2;
    mark(btn, c.label); g.add(btn);
  }

  // A5(2026-09-29 人因与安全联锁):急停"**按下态**" —— 急停触发时蘑菇头**下沉**。
  //   依据 GB/T 16754-2021 / ISO 13850:2015:电气急停装置应采用"**机械锁闩的直接断开原理**",
  //   按下后保持按下位置、须**手动复位**才弹起。以 **Group 方法**形式暴露,
  //   **不改返回值类型** → 23+ 调用方(各设备模块)零改动。
  const estopZ0 = estop.position.z;
  g.setEstopPressed = (pressed) => {
    estop.position.z = estopZ0 - (pressed ? 0.022 : 0);
  };

  return g;
}
