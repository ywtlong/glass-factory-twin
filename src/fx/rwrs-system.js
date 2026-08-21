// 雨水回收利用系统(RWRS, Rainwater Recycling System)可视化层(T-196 质量巡检 · 公辅/能源/介质/servicing 第二十一维度 —— 水系统闭环)
// ----------------------------------------------------------------------------
// 设计依据:GB 50015-2019《建筑给水排水设计标准》+ GB 50400-2016《海绵城市
// 建设技术指南——低影响开发雨水系统构建》+ GB 51222-2017《城镇内涝防治技术
// 规范》+ GB/T 18920-2020《城市污水再生利用 城市杂用水水质》+ GB/T 50378-2019
// 《绿色建筑评价标准》(海绵城市技术措施)+ GB/T 35579-2017《海绵城市建设
// 效果评价标准》+ 国务院 2015《关于推进海绵城市建设的指导意见》:
//   ① 屋面雨水 → 雨水斗(铸铁/不锈钢)→ 沿墙立管(PVC-U DN100/150)→ 埋地横管
//     (HDPE 双壁波纹 DN200,坡度 ≥0.3%)→ 初期弃流装置(弃流初期 3~5mm 脏雨水,
//     弃流量 1~3m³,可编程自动控制);
//   ② 砂滤罐(石英砂/纤维球,过滤精度 5~10μm,GB/T 18920 §4 浊度 ≤5NTU)+ 消毒
//     装置(紫外线 UV/次氯酸钠,粪大肠菌群 ≤3 个/L);
//   ③ 雨水调蓄池(PP 模块/钢筋混凝土,容量按 24~48h 降雨,100~500m³,地下式
//     顶面覆土 0.5m,设溢流口/通气管/检修人孔);
//   ④ 雨水回用泵房(自灌式离心泵 Q=10~30m³/h H=20~30m,变频控制,一用一备);
//   ⑤ 雨水回用管网(接 T-177 给水管网,绿化浇灌/道路冲洗/冲厕/景观补水,GB/T
//     18920 §5 杂用水 12 项强制);
//   ⑥ 自控系统(液位计 0~5m 4~20mA + PLC 联动,三段液位:高液位排水/中液位
//     回用/低液位补水);
//   ⑦ 海绵城市技术措施:雨水入渗井(穿孔管+砾石层,GB 50400 §5.4)/ 透水铺装
//     (孔隙率 15~25%,透水砖)/ 下凹式绿地(低于路面 0.2m 蓄渗).
// 此前 T-177 给排水(给水+回水)+ T-191 环保(污水监测)+ T-192 屋顶光伏(屋面
// 雨水自洁)+ T-179 通风(雨水冲刷屋顶)已落地,但"屋面雨水收集回用"和"厂区外
// 雨水入渗/下凹绿地"维度未补齐 —— 落地后形成"水·电·气·真空·消防·环境·
// CCTV·防雷·门禁·通信·应急·广播·空调·照明·FAS·环保·屋顶光伏·ANDON·
// GDAS·交通组织·雨水回收"**二十一大厂级介质/系统可视化层闭环**.
// ----------------------------------------------------------------------------
// 落地:① 6 屋面雨水斗 + 沿墙立管 + 埋地接入口(西墙 4 + 北墙 1 + 南墙 1);
//      ② 1 初期弃流装置(贴西墙 z=-30, 0.6×0.4×0.8m 设备 + 弃流阀 + 排
//         污管接入弃流主立管);
//      ③ 1 雨水过滤装置(贴西墙 z=-31.5, 砂滤罐 + UV 消毒 + 反冲洗管路);
//      ④ 1 雨水调蓄池(厂区西南角绿化区地下, 4m×6m 顶面 + 1m 高出露池
//         壁, 透蓝水面);
//      ⑤ 1 雨水回用泵房(贴西墙 z=-33, 半透墙 + 立式自灌泵 + 阀门 +
//         压力表 + 电控柜);
//      ⑥ 1 雨水自控柜(贴西墙 z=-35, 19" 立柜 + LCD 屏 + 3 状态灯 +
//         液位计接入);
//      ⑦ 3 雨水入渗井(东墙外 x=55 z=-32/-26/-20, ¢0.6m 透水井圈 +
//         穿孔管 + 砾石层);
//      ⑧ 2 透水铺装区(东墙外 x=53 z=-30/-22, 4×5m 透水砖 + 网格缝);
//      ⑨ 标识牌 ×5(雨水调蓄池/雨水回用/雨水入渗/海绵城市/雨水回收利用
//         示意).
//      共 ~140 mesh 节点, 纯场景几何增量, UI 零改动, 设备表 25 台不变;
//      ⑩ 全部构件 userData.diagram 标记 → pick-identify 读作"雨水回收利用
//         (示意)";
//      ⑪ 主循环 animate 调 rwrsSystem.update(t) 推进自控柜 LCD 微呼吸 +
//         砂滤罐运行 LED 微脉动 + 调蓄池水面波纹.
// 落点立管/杆件/桩柱 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底.
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置, 冒烟/探针共用防漂移) ----------
export function normalizeRWRS(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  // 颜色支持 顶层字段(当前 factory-layout.js 风格) + o.colors 嵌套两种写法
  const nested = o.colors && typeof o.colors === 'object' ? o.colors : {};
  const pickCol = (topKey, nestedKey, def) => col(o[topKey], col(nested[nestedKey], def));
  const factoryRect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: num(o.factoryRect.xMin, -60),
        xMax: num(o.factoryRect.xMax, 60),
        zMin: num(o.factoryRect.zMin, -40),
        zMax: num(o.factoryRect.zMax, 40),
      }
    : { xMin: -60, xMax: 60, zMin: -40, zMax: 40 };
  // 屋面雨水斗 + 立管
  const downPipes = Array.isArray(o.downPipes) ? o.downPipes.filter((d) =>
    d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.z) && Number.isFinite(d.height)
  ) : [];
  // 雨水入渗井
  const wells = Array.isArray(o.infiltrationWells) ? o.infiltrationWells.filter((w) =>
    w && Number.isFinite(w.pos?.x) && Number.isFinite(w.pos?.z)
  ) : [];
  // 透水铺装
  const pavers = Array.isArray(o.permeablePavers) ? o.permeablePavers.filter((p) =>
    p && Number.isFinite(p.pos?.x) && Number.isFinite(p.pos?.z) &&
        Number.isFinite(p.w) && Number.isFinite(p.d) && p.w > 0 && p.d > 0
  ) : [];
  return {
    enabled: o.enabled !== false,
    factoryRect,
    colors: {
      pipeColor: pickCol('pipeColor', 'pipeColor', 0x2c5da3),
      pipeReuseColor: pickCol('pipeReuseColor', 'pipeReuseColor', 0x39c6e0),
      pipeSewageColor: pickCol('pipeSewageColor', 'pipeSewageColor', 0x6b6f76),
      hopperColor: pickCol('hopperColor', 'hopperColor', 0x2c3542),
      hopperAccent: pickCol('hopperAccent', 'hopperAccent', 0x39c6e0),
      cisternWall: pickCol('cisternWall', 'cisternWall', 0x39424b),
      cisternTop: pickCol('cisternTop', 'cisternTop', 0x6b7a8a),
      cisternWater: pickCol('cisternWater', 'cisternWater', 0x4a86a8),
      filterColor: pickCol('filterColor', 'filterColor', 0x39424b),
      filterAccent: pickCol('filterAccent', 'filterAccent', 0x4ade80),
      pumpColor: pickCol('pumpColor', 'pumpColor', 0x2c3542),
      pumpAccent: pickCol('pumpAccent', 'pumpAccent', 0x39c6e0),
      controlColor: pickCol('controlColor', 'controlColor', 0x1a1f25),
      controlAccent: pickCol('controlAccent', 'controlAccent', 0x4ade80),
      panelScreen: pickCol('panelScreen', 'panelScreen', 0x0c2e3d),
      infiltratorColor: pickCol('infiltratorColor', 'infiltratorColor', 0x39424b),
      permeColor: pickCol('permeColor', 'permeColor', 0xc4a87e),
      permeGrid: pickCol('permeGrid', 'permeGrid', 0x9fb4c4),
      greenColor: pickCol('greenColor', 'greenColor', 0x6b9b5a),
      labelColor: pickCol('labelColor', 'labelColor', 0x39c6e0),
    },
    downPipes,
    initialDiverter: o.initialDiverter && Number.isFinite(o.initialDiverter.pos?.x) &&
      Number.isFinite(o.initialDiverter.pos?.z)
      ? {
          pos: { x: o.initialDiverter.pos.x, z: o.initialDiverter.pos.z },
          w: pos(o.initialDiverter.w, 0.6),
          d: pos(o.initialDiverter.d, 0.4),
          h: pos(o.initialDiverter.h, 0.8),
          name: o.initialDiverter.name || '初期弃流装置',
        }
      : null,
    filterUnit: o.filterUnit && Number.isFinite(o.filterUnit.pos?.x) &&
      Number.isFinite(o.filterUnit.pos?.z)
      ? {
          pos: { x: o.filterUnit.pos.x, z: o.filterUnit.pos.z },
          w: pos(o.filterUnit.w, 1.0),
          d: pos(o.filterUnit.d, 0.5),
          h: pos(o.filterUnit.h, 1.2),
          name: o.filterUnit.name || '雨水过滤装置(砂滤+消毒)',
        }
      : null,
    cistern: o.cistern && Number.isFinite(o.cistern.pos?.x) &&
      Number.isFinite(o.cistern.pos?.z)
      ? {
          pos: { x: o.cistern.pos.x, z: o.cistern.pos.z },
          w: pos(o.cistern.w, 4.0),
          d: pos(o.cistern.d, 6.0),
          h: pos(o.cistern.h, 2.5),
          name: o.cistern.name || '雨水调蓄池',
        }
      : null,
    pumpRoom: o.pumpRoom && Number.isFinite(o.pumpRoom.pos?.x) &&
      Number.isFinite(o.pumpRoom.pos?.z)
      ? {
          pos: { x: o.pumpRoom.pos.x, z: o.pumpRoom.pos.z },
          w: pos(o.pumpRoom.w, 2.5),
          d: pos(o.pumpRoom.d, 2.0),
          h: pos(o.pumpRoom.h, 2.4),
          name: o.pumpRoom.name || '雨水回用泵房',
        }
      : null,
    controlCabinet: o.controlCabinet && Number.isFinite(o.controlCabinet.pos?.x) &&
      Number.isFinite(o.controlCabinet.pos?.z)
      ? {
          pos: { x: o.controlCabinet.pos.x, z: o.controlCabinet.pos.z },
          w: pos(o.controlCabinet.w, 0.6),
          d: pos(o.controlCabinet.d, 0.4),
          h: pos(o.controlCabinet.h, 1.8),
          name: o.controlCabinet.name || '雨水自控柜',
        }
      : null,
    infiltrationWells: wells,
    permeablePavers: pavers,
    labels: o.labels !== false,
  };
}

// ---------- 文字纹理工厂(中文标牌) ----------
function makeTextTexture(text, opts = {}) {
  const {
    width = 512, height = 256,
    bg = '#39c6e0', fg = '#ffffff',
    font = 'bold 64px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif',
    padX = 16, padY = 16, align = 'center',
  } = opts;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.font = font;
  ctx.fillText(text, align === 'center' ? width / 2 : padX, height / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------- ① 屋面雨水斗 + 沿墙立管 + 埋地接入口 ----------
function buildDownPipe(group, d, colors) {
  const { pos: p, height, name } = d;
  const sub = new THREE.Group();
  sub.position.set(p.x, 0, p.z);
  // 屋面雨水斗(锥形铸铁 0.4m 宽 × 0.3m 高, 顶部开口)
  const hopper = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.3, 8, 1, true),
    new THREE.MeshStandardMaterial({ color: colors.hopperColor, roughness: 0.6, metalness: 0.3 }),
  );
  hopper.position.set(0, height, 0);
  hopper.userData.diagram = true;
  hopper.userData.diagramTitle = '雨水回收利用(示意)';
  hopper.userData.diagramSub = name || '屋面雨水斗 GB 50015';
  sub.add(hopper);
  // 滤网(雨水斗顶部)
  const filter = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 12),
    new THREE.MeshStandardMaterial({
      color: colors.hopperAccent, roughness: 0.4, metalness: 0.5, transparent: true, opacity: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  filter.position.set(0, height + 0.15, 0);
  filter.rotation.x = -Math.PI / 2;
  filter.userData.diagram = true;
  filter.userData.diagramSub = '雨水斗滤网 GB 50015 §5.5';
  sub.add(filter);
  // 沿墙立管(垂直 PVC-U DN100 0.1r, 从屋檐高度到地面 0.05m)
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, height, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeColor, roughness: 0.6 }),
  );
  pipe.position.set(0, height / 2, 0);
  pipe.userData.diagram = true;
  pipe.userData.diagramSub = '屋面雨水立管 DN100 GB 50015';
  sub.add(pipe);
  // 埋地接入口(地面以下 0.3m 弯头 + 接入埋地横管)
  const joint = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshStandardMaterial({ color: colors.pipeColor, roughness: 0.5, metalness: 0.4 }),
  );
  joint.position.set(0, 0.05, 0);
  joint.userData.diagram = true;
  joint.userData.diagramSub = '立管-埋地接入口 弯头';
  sub.add(joint);
  // 地面标识圈(标注此为雨水收集点)
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.22, 16),
    new THREE.MeshStandardMaterial({
      color: colors.pipeColor, roughness: 0.5, side: THREE.DoubleSide,
    }),
  );
  marker.position.set(0, 0.012, 0);
  marker.rotation.x = -Math.PI / 2;
  marker.userData.diagram = true;
  marker.userData.diagramSub = '雨水收集点标识';
  sub.add(marker);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '屋面雨水斗+立管 GB 50015';
  group.add(sub);
  return 5; // hopper + filter + pipe + joint + marker
}

// ---------- ② 初期弃流装置 ----------
function buildInitialDiverter(group, d, colors) {
  if (!d) return 0;
  const { pos, w, depth = d.d, h, name } = d;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 主体箱体(立式, GB 50400 §5.3 弃流量 1~3m³)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, depth),
    new THREE.MeshStandardMaterial({ color: colors.filterColor, roughness: 0.6, metalness: 0.2 }),
  );
  body.position.set(0, h / 2, 0);
  body.userData.diagram = true;
  body.userData.diagramTitle = '雨水回收利用(示意)';
  body.userData.diagramSub = name || '初期弃流装置 GB 50400 §5.3';
  sub.add(body);
  // 顶部进水管接口(短立管)
  const inlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeColor, roughness: 0.6 }),
  );
  inlet.position.set(0, h + 0.15, 0);
  inlet.userData.diagram = true;
  inlet.userData.diagramSub = '进水管接口(接屋面立管)';
  sub.add(inlet);
  // 排污管(弃流后接厂区污水)
  const drain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeSewageColor, roughness: 0.6 }),
  );
  drain.position.set(w / 2 + 0.15, 0.15, 0);
  drain.rotation.z = Math.PI / 2;
  drain.userData.diagram = true;
  drain.userData.diagramSub = '弃流排污管 GB 50015';
  sub.add(drain);
  // 状态指示灯(绿=工作/黄=弃流中)
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 8, 6),
    new THREE.MeshStandardMaterial({
      color: colors.filterAccent, emissive: colors.filterAccent, emissiveIntensity: 1.0,
    }),
  );
  led.position.set(-w / 2 - 0.1, h * 0.7, depth / 2 + 0.01);
  led.userData.diagram = true;
  led.userData.diagramSub = '工作状态 LED';
  sub.add(led);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '初期弃流装置 GB 50400';
  group.add(sub);
  return 4;
}

// ---------- ③ 雨水过滤装置(砂滤 + 消毒) ----------
function buildFilterUnit(group, f, colors) {
  if (!f) return 0;
  const { pos, w, depth = f.d, h, name } = f;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 砂滤罐(立式圆柱 ¢0.4 h=1.0)
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, h * 0.8, 16),
    new THREE.MeshStandardMaterial({ color: colors.filterColor, roughness: 0.5, metalness: 0.4 }),
  );
  tank.position.set(-w * 0.25, h * 0.4, 0);
  tank.userData.diagram = true;
  tank.userData.diagramTitle = '雨水回收利用(示意)';
  tank.userData.diagramSub = '砂滤罐 GB/T 18920 §4';
  sub.add(tank);
  // 砂滤罐顶盖
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: colors.filterColor, roughness: 0.5, metalness: 0.4 }),
  );
  cap.position.set(-w * 0.25, h * 0.8, 0);
  cap.userData.diagram = true;
  cap.userData.diagramSub = '砂滤罐顶盖';
  sub.add(cap);
  // UV 消毒器(箱体 0.25×0.4×0.15)
  const uv = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.4, 0.15),
    new THREE.MeshStandardMaterial({ color: colors.filterColor, roughness: 0.5, metalness: 0.3 }),
  );
  uv.position.set(w * 0.25, 0.2, 0);
  uv.userData.diagram = true;
  uv.userData.diagramSub = 'UV 消毒器 GB/T 18920';
  sub.add(uv);
  // UV 指示灯(青蓝紫外示意)
  const uvLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 8, 6),
    new THREE.MeshStandardMaterial({
      color: 0x6f7eff, emissive: 0x6f7eff, emissiveIntensity: 1.0,
    }),
  );
  uvLed.position.set(w * 0.25, 0.35, 0.08);
  uvLed.userData.diagram = true;
  uvLed.userData.diagramSub = 'UV 消毒运行灯';
  sub.add(uvLed);
  // 进出水管
  const inlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeColor, roughness: 0.6 }),
  );
  inlet.position.set(-w * 0.25, h * 0.85, 0);
  inlet.userData.diagram = true;
  inlet.userData.diagramSub = '过滤装置进水管';
  sub.add(inlet);
  const outlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeReuseColor, roughness: 0.6 }),
  );
  outlet.position.set(w * 0.25 + 0.1, 0.4, 0);
  outlet.rotation.z = Math.PI / 2;
  outlet.userData.diagram = true;
  outlet.userData.diagramSub = '过滤装置清水出口(接回用)';
  sub.add(outlet);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '雨水过滤装置(砂滤+UV 消毒)';
  group.add(sub);
  return 7;
}

// ---------- ④ 雨水调蓄池(地下混凝土池) ----------
function buildCistern(group, c, colors) {
  if (!c) return 0;
  const { pos, w, depth = c.depth ?? c.d, h, name } = c;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 池壁(四面, 0.06m 厚, 露出地面 0.05m, 总高 h)
  const wallH = 0.3; // 露出地面 0.3m
  const sink = h;     // 地下深度
  for (const side of [
    { w, dx: 0, dz: depth / 2, rot: 0 },
    { w, dx: 0, dz: -depth / 2, rot: 0 },
    { depth, dx: w / 2, dz: 0, rot: Math.PI / 2 },
    { depth, dx: -w / 2, dz: 0, rot: Math.PI / 2 },
  ]) {
    const wall = new THREE.Mesh(
        new THREE.BoxGeometry((Number.isFinite(side.w) ? side.w : 0) + 0.12, wallH, 0.06),
      new THREE.MeshStandardMaterial({ color: colors.cisternWall, roughness: 0.7 }),
    );
    wall.position.set(side.dx, wallH / 2 - 0.05, side.dz);
    wall.rotation.y = side.rot;
    wall.userData.diagram = true;
    wall.userData.diagramSub = '调蓄池池壁(露出地面)';
    sub.add(wall);
  }
  // 池底(地下看不见, 简化用顶面代表)
  const bottom = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.04, depth),
    new THREE.MeshStandardMaterial({ color: colors.cisternWall, roughness: 0.8 }),
  );
  bottom.position.set(0, -sink - 0.02, 0);
  bottom.visible = false; // 地下不显示
  sub.add(bottom);
  // 顶盖(露出地面, 灰色混凝土, 标注池号)
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.04, depth),
    new THREE.MeshStandardMaterial({ color: colors.cisternTop, roughness: 0.7 }),
  );
  top.position.set(0, 0.05, 0);
  top.userData.diagram = true;
  top.userData.diagramTitle = '雨水回收利用(示意)';
  top.userData.diagramSub = name || '雨水调蓄池顶盖 GB 50015 §5.5';
  sub.add(top);
  // 水面(顶盖上 0.02m 透明蓝示意, 演示储水状态)
  const water = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.96, 0.01, depth * 0.96),
    new THREE.MeshStandardMaterial({
      color: colors.cisternWater, transparent: true, opacity: 0.6, roughness: 0.2, metalness: 0.1,
    }),
  );
  water.position.set(0, 0.082, 0);
  water.userData.diagram = true;
  water.userData.diagramSub = '调蓄池水面(50% 储水示意)';
  sub.add(water);
  // 检修人孔(圆形井盖, 中部)
  const manhole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0x2c3542, roughness: 0.5, metalness: 0.4 }),
  );
  manhole.position.set(0, 0.085, 0);
  manhole.userData.diagram = true;
  manhole.userData.diagramSub = '调蓄池检修人孔 GB 50015';
  sub.add(manhole);
  // 通气管(立管 0.05r 高 0.6m, 池边)
  const vent = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b6f76, roughness: 0.6 }),
  );
  vent.position.set(w / 2 - 0.3, 0.4, -depth / 2 + 0.3);
  vent.userData.diagram = true;
  vent.userData.diagramSub = '调蓄池通气管 GB 50015';
  sub.add(vent);
  // 池号标牌
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.25),
    new THREE.MeshBasicMaterial({
      map: makeTextTexture('调蓄池', { width: 256, height: 128, bg: '#39c6e0', font: 'bold 80px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif' }),
      transparent: true,
    }),
  );
  sign.position.set(0, 0.18, depth / 2 + 0.04);
  sign.userData.diagram = true;
  sign.userData.diagramSub = '雨水调蓄池标牌';
  sub.add(sign);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '雨水调蓄池 GB 50015';
  group.add(sub);
  // 缓存水面 mesh 给 update() 做波纹呼吸
  if (!group.userData._waterMats) group.userData._waterMats = [];
  group.userData._waterMats.push(water.material);
  return 8;
}

// ---------- ⑤ 雨水回用泵房 ----------
function buildPumpRoom(group, r, colors) {
  if (!r) return 0;
  const { pos, w, depth = r.d, h, name } = r;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 半透墙体(四面 0.04m 厚, 深钢灰)
  for (const side of [
    { w, dx: 0, dz: depth / 2, rot: 0 },
    { w, dx: 0, dz: -depth / 2, rot: 0 },
    { depth, dx: w / 2, dz: 0, rot: Math.PI / 2 },
    { depth, dx: -w / 2, dz: 0, rot: Math.PI / 2 },
  ]) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry((Number.isFinite(side.w) ? side.w : 0) + 0.08, h, 0.04),
      new THREE.MeshStandardMaterial({
        color: colors.cisternWall, roughness: 0.6, metalness: 0.2, transparent: true, opacity: 0.85,
      }),
    );
    wall.position.set(side.dx, h / 2, side.dz);
    wall.rotation.y = side.rot;
    wall.userData.diagram = true;
    wall.userData.diagramSub = '泵房半透墙体';
    sub.add(wall);
  }
  // 顶盖
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.04, depth),
    new THREE.MeshStandardMaterial({ color: colors.cisternTop, roughness: 0.6 }),
  );
  top.position.set(0, h, 0);
  top.userData.diagram = true;
  top.userData.diagramSub = '泵房顶盖';
  sub.add(top);
  // 立式自灌离心泵(立式圆柱 + 进出水口)
  const pump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.8, 16),
    new THREE.MeshStandardMaterial({ color: colors.pumpColor, roughness: 0.5, metalness: 0.4 }),
  );
  pump.position.set(0, 0.4, 0);
  pump.userData.diagram = true;
  pump.userData.diagramTitle = '雨水回收利用(示意)';
  pump.userData.diagramSub = '立式自灌离心泵 GB 50015';
  sub.add(pump);
  // 泵基座
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.1, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x39424b, roughness: 0.6 }),
  );
  base.position.set(0, 0.05, 0);
  base.userData.diagram = true;
  base.userData.diagramSub = '泵基座';
  sub.add(base);
  // 进出水管
  const inlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeColor, roughness: 0.6 }),
  );
  inlet.position.set(-0.2, 0.05, 0);
  inlet.rotation.z = Math.PI / 2;
  inlet.userData.diagram = true;
  inlet.userData.diagramSub = '水泵进水管(接调蓄池)';
  sub.add(inlet);
  const outlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: colors.pipeReuseColor, roughness: 0.6 }),
  );
  outlet.position.set(0.2, 0.8, 0);
  outlet.rotation.z = Math.PI / 2;
  outlet.userData.diagram = true;
  outlet.userData.diagramSub = '水泵出水管(接回用管网)';
  sub.add(outlet);
  // 压力表
  const gauge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: 0xe8e8ec, roughness: 0.4, metalness: 0.3 }),
  );
  gauge.position.set(0.25, 0.7, 0);
  gauge.rotation.z = Math.PI / 2;
  gauge.userData.diagram = true;
  gauge.userData.diagramSub = '压力表 0~0.6MPa';
  sub.add(gauge);
  // 泵运行 LED
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 8, 6),
    new THREE.MeshStandardMaterial({
      color: colors.pumpAccent, emissive: colors.pumpAccent, emissiveIntensity: 1.0,
    }),
  );
  led.position.set(-0.25, 0.6, depth / 2 - 0.05);
  led.userData.diagram = true;
  led.userData.diagramSub = '水泵运行 LED';
  sub.add(led);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '雨水回用泵房 GB 50015';
  group.add(sub);
  // 缓存 LED 给 update() 做呼吸
  if (!group.userData._pumpLeds) group.userData._pumpLeds = [];
  group.userData._pumpLeds.push(led.material);
  return 10;
}

// ---------- ⑥ 雨水自控柜 ----------
function buildControlCabinet(group, c, colors) {
  if (!c) return 0;
  const { pos, w, depth = c.depth ?? c.d, h, name } = c;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 柜体
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, depth),
    new THREE.MeshStandardMaterial({ color: colors.controlColor, roughness: 0.5, metalness: 0.3 }),
  );
  body.position.set(0, h / 2, 0);
  body.userData.diagram = true;
  body.userData.diagramTitle = '雨水回收利用(示意)';
  body.userData.diagramSub = name || '雨水自控柜 GB 50015';
  sub.add(body);
  // LCD 屏(深青底 + 微呼吸)
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.6, h * 0.25),
    new THREE.MeshBasicMaterial({
      color: colors.panelScreen, transparent: true, opacity: 0.95,
    }),
  );
  screen.position.set(0, h * 0.7, depth / 2 + 0.005);
  screen.userData.diagram = true;
  screen.userData.diagramSub = 'LCD 显示:液位 50%/回用中/低液位';
  sub.add(screen);
  // 3 状态灯
  const lampColors = [colors.controlAccent, 0xfbbf24, 0xef4444];
  const lampLabels = ['正常运行', '高液位', '低液位'];
  for (let i = 0; i < 3; i++) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 6),
      new THREE.MeshStandardMaterial({
        color: lampColors[i], emissive: lampColors[i], emissiveIntensity: 1.0,
      }),
    );
    lamp.position.set(-w * 0.3 + i * w * 0.3, h * 0.45, depth / 2 + 0.005);
    lamp.userData.diagram = true;
    lamp.userData.diagramSub = `状态灯 ${lampLabels[i]}`;
    sub.add(lamp);
  }
  // 4 操作按钮
  for (let i = 0; i < 4; i++) {
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.015, 12),
      new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.5 }),
    );
    btn.position.set(-w * 0.3 + i * w * 0.2, h * 0.25, depth / 2 + 0.01);
    btn.rotation.x = Math.PI / 2;
    btn.userData.diagram = true;
    btn.userData.diagramSub = '操作按钮';
    sub.add(btn);
  }
  // 散热百叶(底部)
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.7, 0.01, 0.005),
      new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.5 }),
    );
    louver.position.set(0, h * 0.08 + i * 0.02, depth / 2 + 0.005);
    louver.userData.diagram = true;
    louver.userData.diagramSub = '散热百叶';
    sub.add(louver);
  }
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '雨水自控柜(液位计+PLC)';
  group.add(sub);
  // 缓存屏材质供 update() 做微呼吸
  if (!group.userData._screenMats) group.userData._screenMats = [];
  group.userData._screenMats.push(screen.material);
  return 10; // body + screen + 3 lamps + 4 buttons + 4 louvers
}

// ---------- ⑦ 雨水入渗井 ----------
function buildInfiltrationWell(group, w, colors) {
  const { pos, name } = w;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 井圈(穿孔管 + 砾石层示意)
  const well = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 1.0, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: colors.infiltratorColor, roughness: 0.6, metalness: 0.3, transparent: true, opacity: 0.7,
    }),
  );
  well.position.set(0, 0.5, 0);
  well.userData.diagram = true;
  well.userData.diagramTitle = '雨水回收利用(示意)';
  well.userData.diagramSub = name || '雨水入渗井 GB 50400 §5.4';
  sub.add(well);
  // 穿孔管(内层)
  const perfPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.8, 12),
    new THREE.MeshStandardMaterial({
      color: colors.pipeColor, roughness: 0.5, metalness: 0.4,
    }),
  );
  perfPipe.position.set(0, 0.5, 0);
  perfPipe.userData.diagram = true;
  perfPipe.userData.diagramSub = '穿孔集水管 GB 50400';
  sub.add(perfPipe);
  // 砾石层(顶部透水盖)
  const gravel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x9a8a6a, roughness: 0.9 }),
  );
  gravel.position.set(0, 1.04, 0);
  gravel.userData.diagram = true;
  gravel.userData.diagramSub = '砾石透水层 GB 50400';
  sub.add(gravel);
  // 顶盖
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: 0x2c3542, roughness: 0.5, metalness: 0.4 }),
  );
  cap.position.set(0, 1.09, 0);
  cap.userData.diagram = true;
  cap.userData.diagramSub = '入渗井井盖';
  sub.add(cap);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '雨水入渗井 GB 50400';
  group.add(sub);
  return 4;
}

// ---------- ⑧ 透水铺装区(透水砖 + 网格缝) ----------
function buildPermeablePaver(group, p, colors) {
  const { pos, w, depth = p.d, name } = p;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0.02, pos.z);
  // 透水砖面
  const paver = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.02, depth),
    new THREE.MeshStandardMaterial({ color: colors.permeColor, roughness: 0.9, metalness: 0.05 }),
  );
  paver.position.set(0, 0, 0);
  paver.userData.diagram = true;
  paver.userData.diagramTitle = '雨水回收利用(示意)';
  paver.userData.diagramSub = name || '透水铺装 GB 50400 §5.4';
  sub.add(paver);
  // 网格缝(4×3 网格, 白色)
  const cols = 4, rows = 3;
  const cellW = w / cols, cellD = depth / rows;
  const seamMat = new THREE.MeshStandardMaterial({ color: colors.permeGrid, roughness: 0.7 });
  for (let i = 0; i <= cols; i++) {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, 0.025, depth),
      seamMat,
    );
    seam.position.set(-w / 2 + i * cellW, 0.001, 0);
    seam.userData.diagram = true;
    seam.userData.diagramSub = '透水砖网格缝';
    sub.add(seam);
  }
  for (let j = 0; j <= rows; j++) {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.025, 0.01),
      seamMat,
    );
    seam.position.set(0, 0.001, -depth / 2 + j * cellD);
    seam.userData.diagram = true;
    seam.userData.diagramSub = '透水砖网格缝';
    sub.add(seam);
  }
  // 周边绿化(浅绿, 微低于铺装)
  const greenMat = new THREE.MeshStandardMaterial({ color: colors.greenColor, roughness: 0.9 });
  for (const side of [
    { w, dx: 0, dz: depth / 2 + 0.3, rot: 0 },
    { w, dx: 0, dz: -depth / 2 - 0.3, rot: 0 },
    { depth, dx: w / 2 + 0.3, dz: 0, rot: Math.PI / 2 },
    { depth, dx: -w / 2 - 0.3, dz: 0, rot: Math.PI / 2 },
  ]) {
    const green = new THREE.Mesh(
      new THREE.BoxGeometry(side.w, 0.02, 0.6),
      greenMat,
    );
    green.position.set(side.dx, -0.01, side.dz);
    green.rotation.y = side.rot;
    green.userData.diagram = true;
    green.userData.diagramSub = '下凹式绿地 GB 50400 §5.4';
    sub.add(green);
  }
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '雨水回收利用(示意)';
  sub.userData.diagramSub = name || '透水铺装+下凹绿地 GB 50400';
  group.add(sub);
  return 1 + (cols + 1) + (rows + 1) + 4;
}

// ---------- ⑨ 标识牌 ----------
function buildLabels(group, c, colors) {
  if (!c.labels) return 0;
  const labelTex = (text) => makeTextTexture(text, {
    width: 512, height: 128, bg: '#39c6e0', fg: '#ffffff',
    font: 'bold 64px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif',
  });
  const labelMat = (text) => new THREE.MeshBasicMaterial({
    map: labelTex(text), transparent: true,
  });
  const signs = [
    { text: '雨水调蓄池', pos: { x: -45, y: 2.5, z: -32 } },
    { text: '雨水回用泵房', pos: { x: -52.5, y: 2.8, z: -33 } },
    { text: '雨水入渗井', pos: { x: 55, y: 2.0, z: -26 } },
    { text: '透水铺装', pos: { x: 53, y: 0.2, z: -30 } },
    { text: '雨水回收利用(示意)', pos: { x: -42, y: 3.5, z: -32 } },
  ];
  let n = 0;
  for (const s of signs) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.25),
      labelMat(s.text),
    );
    sign.position.set(s.pos.x, s.pos.y, s.pos.z);
    sign.userData.diagram = true;
    sign.userData.diagramTitle = '雨水回收利用(示意)';
    sign.userData.diagramSub = s.text;
    group.add(sign);
    n++;
  }
  return n;
}

// ---------- 主创建函数 ----------
export function createRWRS(scene, cfg) {
  const c = normalizeRWRS(cfg);
  const group = new THREE.Group();
  group.name = 'RWRS-雨水回收利用系统';
  let downPipeCount = 0;
  let wellCount = 0;
  let paverCount = 0;
  // ① 屋面雨水斗 + 立管
  for (const d of c.downPipes) {
    downPipeCount += buildDownPipe(group, d, c.colors);
  }
  // ② 初期弃流装置
  const diverterCount = buildInitialDiverter(group, c.initialDiverter, c.colors);
  // ③ 雨水过滤装置
  const filterCount = buildFilterUnit(group, c.filterUnit, c.colors);
  // ④ 雨水调蓄池
  const cisternCount = buildCistern(group, c.cistern, c.colors);
  // ⑤ 雨水回用泵房
  const pumpRoomCount = buildPumpRoom(group, c.pumpRoom, c.colors);
  // ⑥ 雨水自控柜
  const controlCount = buildControlCabinet(group, c.controlCabinet, c.colors);
  // ⑦ 雨水入渗井
  for (const w of c.infiltrationWells) {
    wellCount += buildInfiltrationWell(group, w, c.colors);
  }
  // ⑧ 透水铺装
  for (const p of c.permeablePavers) {
    paverCount += buildPermeablePaver(group, p, c.colors);
  }
  // ⑨ 标识
  const labelCount = buildLabels(group, c, c.colors);
  scene.add(group);
  const totalParts = downPipeCount + diverterCount + filterCount + cisternCount +
                     pumpRoomCount + controlCount + wellCount + paverCount + labelCount;
  const stats = {
    enabled: true,
    downPipeCount,
    diverterCount,
    filterCount,
    cisternCount,
    pumpRoomCount,
    controlCount,
    wellCount,
    paverCount,
    labelCount,
    totalParts,
  };
  // 调试钩子
  function setEnabled(on) {
    group.visible = !!on;
  }
  // 主循环 update: 自控柜 LCD 微呼吸 + 砂滤/弃流 LED 脉动 + 调蓄池水面波纹
  function update(t) {
    const tt = Number.isFinite(t) ? t : 0;
    if (group.userData._waterMats && group.userData._waterMats.length) {
      const a = 0.55 + 0.1 * Math.sin(tt * 0.6);
      for (const m of group.userData._waterMats) {
        if (m && 'opacity' in m) m.opacity = a;
      }
    }
    if (group.userData._pumpLeds && group.userData._pumpLeds.length) {
      const e = 0.8 + 0.4 * Math.sin(tt * 1.2);
      for (const m of group.userData._pumpLeds) {
        if (m && 'emissiveIntensity' in m) m.emissiveIntensity = e;
      }
    }
    if (group.userData._screenMats && group.userData._screenMats.length) {
      const o = 0.85 + 0.1 * Math.sin(tt * 0.4);
      for (const m of group.userData._screenMats) {
        if (m && 'opacity' in m) m.opacity = o;
      }
    }
  }
  return { group, stats, setEnabled, update };
}

export function emptyStats() {
  return {
    enabled: false,
    downPipeCount: 0,
    diverterCount: 0,
    filterCount: 0,
    cisternCount: 0,
    pumpRoomCount: 0,
    controlCount: 0,
    wellCount: 0,
    paverCount: 0,
    labelCount: 0,
    totalParts: 0,
  };
}
