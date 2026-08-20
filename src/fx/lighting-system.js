// 智能照明控制系统(Smart Lighting Control)可视化层(T-189 质量巡检 · 公辅/能源/介质/servicing 新维度)
// ----------------------------------------------------------------------------
// 设计依据:GB 50034-2013《建筑照明设计标准》+ GB 50016-2014《建筑设计防火规范》
//   第 10 章 应急照明 + GB 17945-2010《消防应急照明和疏散指示系统》+ JGJ 16-2008
//   《民用建筑电气设计规范》+ 安科瑞 Acrel-Bus 智能照明 KNX/EIB 总线技术规范:
//     ① KNX 总线架构(ISO/IEC 14543-3 + GB/T 2099 建筑自动化总线)—— 全数字双向
//        通信 + 分布式控制 + 即插即用,总线设备地址可达 65535 点,典型玻璃厂 200~500 点;
//     ② 智能照明主机(中央管理)—— 时间表/场景/天文时钟/逻辑联动,Web/触控屏集中监控;
//     ③ 区域控制器(8/16 路开关驱动器)—— 每区域独立控制,带 LCD + 状态反馈 + 应急强切;
//     ④ 照度传感器 + 人体存在传感器(红外+微波双鉴)—— 自动调光/人来灯亮/人走灯灭;
//     ⑤ 场景控制面板(86 型壁挂)—— 4 键(白班/夜班/清扫/全关),现场操作员一键切换;
//     ⑥ 应急照明联动 —— GB 50016 §10.1.5 应急照明 EPS 集中电源供电,断电自动点亮,
//        与 T-186 应急供电 + T-180 消防火灾报警强制强切至全亮;
//     ⑦ 工业以太网集成(IP/KNX 网关)—— 与 T-185 通信网络联网,纳入 BMS 中央监控.
// 此前 T-180~T-188 已落地十三大厂级介质/系统,独缺"智能照明"这一建筑节能/管理
// 核心子系统;本轮落地后形成"水·电·气·真空·消防·环境·CCTV·防雷·门禁·通信·
// 应急·广播·空调·照明"**十四大厂级系统可视化层闭环**,与 T-186 应急供电(应急
// 照明 EPS 电源)+ T-180 消防(火灾强切)+ T-185 通信(BMS 联网)形成"应急照明
// 联动"完整闭环(四联防:消防·应急·通信·照明).
// ----------------------------------------------------------------------------
// 落位方案(公辅西侧七联新成员,贴西墙,与 T-174~T-188 六大公辅系统相邻统一管理):
//   公辅西侧由北向南:真空 16 → PA 15 → CCTV 12 → 空压 10 → 照明 5 → 网络 0 → 水 -20 → 应急 -25
//   智能照明主机房落位 x=-56.5,z=5(夹在空压 z=10 与网络 z=0 之间的公辅缓冲带);
//   KNX 总线母线 y=1.8 架空,严格分层:动力母线 5.0 > 应急母线 4.0 > 紧急广播 2.0 >
//   KNX 照明 1.8 > 主干光纤 1.5(自上而下,分层互不干扰,新风管 8.0 最高).
// ----------------------------------------------------------------------------
// 设计:
//  ① 智能照明主机房(贴西墙 z=5,公辅西侧七联中段,统一管理)—— 4 面半透墙体 +
//     防静电地板 + 双开门 + 19" 标准机柜×2(主/备 KNX 网关)+ 智能照明主机 + 服务器 +
//     LCD 触摸控制屏 + 状态指示灯,~50 mesh;
//  ② KNX 总线母线(架空绿色 GB/T 2099 KNX 标识)—— 4 段环形主干 + 吊架组(14m 间距)
//     + 源点立管接自主机房 + 8 落点支管(8 个区域控制器),~50 mesh;
//  ③ 8 智能照明配电柜(车间区域控制器:切割/磨边/钢化/中空/夹胶/原料/成品/控制室)
//     —— 0.6×0.8×0.2m 壁挂 1.6m + 8 路开关驱动器 KNX 8x16A 面板 + LCD 状态屏 +
//     应急照明切换模块 + 散热百叶 + 状态指示灯,每柜 ~10 mesh = 80;
//  ④ 5 照度传感器(车间天顶,圆形吸顶)—— ¢0.10m 球冠 + 感应区 + 状态指示灯,
//     每点 ~2 mesh = 10;
//  ⑤ 5 人体存在传感器(壁挂 2.8m 红外+微波双鉴)—— 0.12×0.08m 矩形 + 透镜 +
//     状态指示灯,每点 ~2 mesh = 10;
//  ⑥ 4 场景控制面板(86×86mm 壁挂 1.2m)—— 4 键(白班/夜班/清扫/全关)+ LED 反馈,
//     每面板 ~6 mesh = 24;
//  ⑦ 标识牌 × 5("智能照明(示意)"×2 + "KNX 总线" + "智能照明主机房" + "应急照明联动").
//  共 ~229 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑧ 全部构件 userData.diagram 标记 → pick-identify 读作"智能照明(示意)";
//  ⑨ 主循环 animate 调 lightingSystem.update(t) 推进照度传感器 LED 微呼吸 +
//     人体存在传感器 LED 检测闪烁(0.5Hz 演示检测活动).
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底.
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeLighting(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const rect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: Number.isFinite(o.factoryRect.xMin) ? o.factoryRect.xMin : -55,
        xMax: Number.isFinite(o.factoryRect.xMax) ? o.factoryRect.xMax : 55,
        zMin: Number.isFinite(o.factoryRect.zMin) ? o.factoryRect.zMin : -18,
        zMax: Number.isFinite(o.factoryRect.zMax) ? o.factoryRect.zMax : 30,
      }
    : { xMin: -55, xMax: 55, zMin: -18, zMax: 30 };
  const filArr = (arr) => Array.isArray(arr)
    ? arr.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    knxColor: col(o.knxColor, 0x4ade80),
    knxAccent: col(o.knxAccent, 0x2ec25e),
    roomColor: col(o.roomColor, 0x6b7a8a),
    roomFloor: col(o.roomFloor, 0x39424b),
    rackColor: col(o.rackColor, 0x1a1f25),
    rackAccent: col(o.rackAccent, 0x4ade80),
    hostColor: col(o.hostColor, 0x2c3542),
    hostAccent: col(o.hostAccent, 0x39c6e0),
    sensorColor: col(o.sensorColor, 0xe8eef3),
    sensorAccent: col(o.sensorAccent, 0x4ade80),
    sceneColor: col(o.sceneColor, 0xe8eef3),
    sceneAccent: col(o.sceneAccent, 0x39c6e0),
    cabColor: col(o.cabColor, 0x2c3542),
    cabAccent: col(o.cabAccent, 0x39c6e0),
    emergColor: col(o.emergColor, 0xfff2df),
    emergAccent: col(o.emergAccent, 0x4ade80),
    labelColor: col(o.labelColor, 0x4ade80),
    controlRoom: o.controlRoom && Number.isFinite(o.controlRoom.pos?.x)
      ? {
          pos: { x: fin(o.controlRoom.pos.x, -56.5), y: fin(o.controlRoom.pos.y, 0), z: fin(o.controlRoom.pos.z, 5) },
          w: pos(o.controlRoom.w, 5),
          d: pos(o.controlRoom.d, 3.5),
          h: pos(o.controlRoom.h, 3.6),
          racks: pos(o.controlRoom.racks, 2),
          rackW: pos(o.controlRoom.rackW, 0.6),
          rackD: pos(o.controlRoom.rackD, 0.6),
          rackH: pos(o.controlRoom.rackH, 2.0),
        }
      : { pos: { x: -56.5, y: 0, z: 5 }, w: 5, d: 3.5, h: 3.6, racks: 2, rackW: 0.6, rackD: 0.6, rackH: 2.0 },
    knx: o.knx && typeof o.knx === 'object'
      ? {
          mainY: pos(o.knx.mainY, 1.8),
          branchY: pos(o.knx.branchY, 1.7),
          mainRadius: pos(o.knx.mainRadius, 0.022),
          branchRadius: pos(o.knx.branchRadius, 0.018),
          hangerEvery: pos(o.knx.hangerEvery, 14),
        }
      : { mainY: 1.8, branchY: 1.7, mainRadius: 0.022, branchRadius: 0.018, hangerEvery: 14 },
    cabinets: filArr(o.cabinets),
    luxSensors: filArr(o.luxSensors),
    occSensors: filArr(o.occSensors),
    scenePanels: filArr(o.scenePanels),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '智能照明(示意)';
const SUB = '智能照明主机房 + KNX 总线母线 + 8 区域控制器 + 5 照度传感器 + 5 人体存在传感器 + 4 场景控制面板 + 应急照明联动';

// 通用构件标记
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机;DOM 缺失返回 null 兜底)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 320, py = 64;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + color.toString(16).padStart(6, '0');
  const r = 10, x = 3, y = 3, w = px - 6, h = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(20,24,32,0.92)';
  ctx.fill();
  ctx.strokeStyle = hex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 26px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.48, 1);
  return sp;
}

// 单段线(走线 / 支架臂,圆柱通用;水平/竖直/斜向皆可)
function addStrut(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mark(mesh);
  group.add(mesh);
  return mesh;
}

// ---------- ① 智能照明主机房/Smart Lighting Control Room ----------
function addControlRoom(group, cfg) {
  const r = cfg.controlRoom;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.15, roughness: 0.6, transparent: true, opacity: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: cfg.roomFloor, metalness: 0.3, roughness: 0.55,
  });
  let partCount = 0;
  // 4 面半透墙
  const wallT = 0.08;
  const halfW = r.w / 2, halfD = r.d / 2;
  // 后墙(z = r.pos.z - halfD)
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, wallT), wallMat);
  wallBack.position.set(r.pos.x, r.pos.y + r.h / 2, r.pos.z - halfD);
  mark(wallBack); group.add(wallBack); partCount++;
  // 前墙(z = r.pos.z + halfD) —— 留出双开门洞
  const doorW = 1.4, doorH = 2.2;
  const frontSegW = (r.w - doorW) / 2;
  const wallFrontL = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontL.position.set(r.pos.x - (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontL); group.add(wallFrontL); partCount++;
  const wallFrontR = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontR.position.set(r.pos.x + (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontR); group.add(wallFrontR); partCount++;
  // 门楣
  const lintelH = r.h - doorH;
  if (lintelH > 0.05) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, lintelH, wallT), wallMat);
    lintel.position.set(r.pos.x, r.pos.y + doorH + lintelH / 2, r.pos.z + halfD);
    mark(lintel); group.add(lintel); partCount++;
  }
  // 左墙
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallLeft.position.set(r.pos.x - halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallLeft); group.add(wallLeft); partCount++;
  // 右墙
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallRight.position.set(r.pos.x + halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallRight); group.add(wallRight); partCount++;
  // 屋顶
  const roof = new THREE.Mesh(new THREE.BoxGeometry(r.w, wallT, r.d), wallMat);
  roof.position.set(r.pos.x, r.pos.y + r.h, r.pos.z);
  mark(roof); group.add(roof); partCount++;
  // 防静电地板
  const floor = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.02, 0.05, r.d - 0.02), floorMat);
  floor.position.set(r.pos.x, r.pos.y + 0.025, r.pos.z);
  mark(floor); group.add(floor); partCount++;
  // 双开门
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x2c3542, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.6,
  });
  const doorPanelW = (doorW - 0.05) / 2;
  for (const dx of [-doorPanelW / 2 - 0.025, doorPanelW / 2 + 0.025]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, doorH, 0.04), doorMat);
    door.position.set(r.pos.x + dx, r.pos.y + doorH / 2, r.pos.z + halfD + 0.02);
    mark(door); group.add(door); partCount++;
  }
  // 19" 标准机柜 ×2(主/备 KNX 网关,沿后墙内沿排布)
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.rackColor, metalness: 0.4, roughness: 0.5 });
  const cabAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.rackAccent, emissive: cfg.rackAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  const cabSpacing = 1.0;
  const cabStartX = r.pos.x - ((r.racks - 1) * cabSpacing) / 2;
  for (let i = 0; i < r.racks; i++) {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(r.rackW, r.rackH, r.rackD),
      cabMat,
    );
    cab.position.set(cabStartX + i * cabSpacing, r.pos.y + r.rackH / 2, r.pos.z - halfD + r.rackD / 2 + 0.05);
    mark(cab); group.add(cab); partCount++;
    // 状态指示灯(前面板上沿)
    for (const dy of [0.85, 0.78]) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 8, 6),
        cabAccentMat,
      );
      led.position.set(cabStartX + i * cabSpacing, r.pos.y + r.rackH - dy, r.pos.z - halfD + 0.08);
      mark(led); group.add(led); partCount++;
    }
  }
  // 智能照明主机(前墙内壁中部)
  const host = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.4, 0.2),
    new THREE.MeshStandardMaterial({ color: cfg.hostColor, metalness: 0.4, roughness: 0.5 }),
  );
  host.position.set(r.pos.x, r.pos.y + 1.8, r.pos.z - halfD + 0.15);
  mark(host); group.add(host); partCount++;
  // LCD 屏(青蓝自发光)
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.25),
    new THREE.MeshStandardMaterial({
      color: cfg.hostAccent, emissive: cfg.hostAccent, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4,
    }),
  );
  lcd.position.set(r.pos.x, r.pos.y + 1.8, r.pos.z - halfD + 0.26);
  mark(lcd); group.add(lcd); partCount++;
  // 服务器
  const server = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.18, 0.5),
    new THREE.MeshStandardMaterial({ color: cfg.rackColor, metalness: 0.4, roughness: 0.5 }),
  );
  server.position.set(r.pos.x, r.pos.y + 0.6, r.pos.z - halfD + 0.32);
  mark(server); group.add(server); partCount++;
  // 铭牌
  const nameplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 }),
  );
  nameplate.position.set(r.pos.x - halfW - 0.05, r.pos.y + 2.6, r.pos.z);
  mark(nameplate); group.add(nameplate); partCount++;
  return partCount;
}

// ---------- ② KNX 总线母线(架空绿色 GB/T 2099 标识 + 8 落点支管) ----------
function addKnxBus(group, cfg) {
  const rect = cfg.factoryRect;
  const y = cfg.knx.mainY;
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.knxColor, metalness: 0.05, roughness: 0.45,
  });
  const hangerMat = new THREE.MeshStandardMaterial({
    color: 0x6b7a88, metalness: 0.5, roughness: 0.5,
  });
  // 矩形环形主干(4 段:西-南-东-北)
  const corners = [
    { x: rect.xMin, z: rect.zMin },
    { x: rect.xMax, z: rect.zMin },
    { x: rect.xMax, z: rect.zMax },
    { x: rect.xMin, z: rect.zMax },
  ];
  let segCount = 0;
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const va = new THREE.Vector3(a.x, y, a.z);
    const vb = new THREE.Vector3(b.x, y, b.z);
    addStrut(group, va, vb, cfg.knx.mainRadius, mat);
    segCount++;
    // 吊架组(每 hangerEvery 米一组)
    const len = va.distanceTo(vb);
    const n = Math.max(1, Math.floor(len / cfg.knx.hangerEvery));
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const px = va.x + (vb.x - va.x) * t;
      const pz = va.z + (vb.z - va.z) * t;
      // 吊架顶板夹(短竖杆挂屋架/桥架)
      const top = new THREE.Vector3(px, y + 0.15, pz);
      const bot = new THREE.Vector3(px, y, pz);
      addStrut(group, top, bot, 0.01, hangerMat);
      // 抱箍环
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.knx.mainRadius * 1.4, 0.006, 6, 10),
        hangerMat,
      );
      ring.position.set(px, y, pz);
      ring.lookAt(new THREE.Vector3(px, y + 1, pz));
      mark(ring); group.add(ring);
    }
  }
  // 源点立管(从主机房顶上行接入主干)
  const cr = cfg.controlRoom.pos;
  const srcTop = new THREE.Vector3(cr.x, y, cr.z);
  const srcBot = new THREE.Vector3(cr.x, cr.y + cfg.controlRoom.h, cr.z);
  addStrut(group, srcBot, srcTop, cfg.knx.branchRadius, mat);
  segCount++;
  // 8 落点支管 + 下行立管
  for (const c of cfg.cabinets) {
    const cx = Math.min(Math.max(c.pos.x, rect.xMin), rect.xMax);
    const cz = Math.min(Math.max(c.pos.z, rect.zMin), rect.zMax);
    const top = new THREE.Vector3(cx, y, cz);
    const bottomCab = new THREE.Vector3(c.pos.x, c.pos.y + 1.6, c.pos.z);
    // 水平支管
    addStrut(group, top, new THREE.Vector3(c.pos.x, y, c.pos.z), cfg.knx.branchRadius, mat);
    segCount++;
    // 下行立管
    addStrut(group, new THREE.Vector3(c.pos.x, y, c.pos.z), bottomCab, cfg.knx.branchRadius, mat);
    segCount++;
  }
  return segCount;
}

// ---------- ③ 8 智能照明配电柜(区域控制器,壁挂 1.6m) ----------
function addCabinets(group, cfg) {
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.cabColor, metalness: 0.4, roughness: 0.5 });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x6b7a8a, metalness: 0.3, roughness: 0.4, transparent: true, opacity: 0.5,
  });
  const lcdMat = new THREE.MeshStandardMaterial({
    color: cfg.cabAccent, emissive: cfg.cabAccent, emissiveIntensity: 0.4, metalness: 0.0, roughness: 0.4,
  });
  const statusMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4,
  });
  const w = 0.6, h = 0.8, d = 0.2;
  let count = 0;
  for (const c of cfg.cabinets) {
    // 壁挂柜体
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabMat);
    cab.position.set(c.pos.x, c.pos.y + h / 2 + 1.6, c.pos.z);
    mark(cab); group.add(cab);
    // 前门玻璃视窗
    const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.85, 0.005), doorMat);
    door.position.set(c.pos.x, c.pos.y + h / 2 + 1.6, c.pos.z + d / 2 + 0.003);
    mark(door); group.add(door);
    // LCD 状态屏
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.12), lcdMat);
    lcd.position.set(c.pos.x, c.pos.y + h / 2 + 1.6 + 0.25, c.pos.z + d / 2 + 0.006);
    mark(lcd); group.add(lcd);
    // 8 路开关驱动器指示灯
    for (let i = 0; i < 8; i++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.006, 6, 4),
        (i % 3 === 0) ? statusMat : lcdMat,
      );
      led.position.set(
        c.pos.x - w * 0.32 + (i * (w * 0.64 / 7)),
        c.pos.y + 1.6 + h * 0.32,
        c.pos.z + d / 2 + 0.011,
      );
      mark(led); group.add(led);
    }
    // 应急照明切换模块指示灯(底部)
    for (let i = 0; i < 2; i++) {
      const emLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.008, 6, 4),
        new THREE.MeshStandardMaterial({
          color: 0xf2c200, emissive: 0xf2c200, emissiveIntensity: 0.7, metalness: 0.0, roughness: 0.4,
        }),
      );
      emLed.position.set(
        c.pos.x - w * 0.18 + i * w * 0.36,
        c.pos.y + 1.6 - h * 0.35,
        c.pos.z + d / 2 + 0.011,
      );
      mark(emLed); group.add(emLed);
    }
    // 散热百叶(顶面)
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.18, 0.008, 0.018),
        new THREE.MeshStandardMaterial({ color: 0x14191f }),
      );
      louver.position.set(
        c.pos.x - w * 0.27 + i * w * 0.18,
        c.pos.y + 1.6 + h + 0.004,
        c.pos.z + d / 2 - 0.04,
      );
      mark(louver); group.add(louver);
    }
    count++;
  }
  return count;
}

// ---------- ④ 5 照度传感器(车间天顶,圆形吸顶) ----------
function addLuxSensors(group, cfg, luxLeds) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.sensorColor, metalness: 0.3, roughness: 0.45 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.sensorAccent, emissive: cfg.sensorAccent, emissiveIntensity: 0.7, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.luxSensors) {
    // 圆形外壳(球冠,朝下)
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.10, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      shellMat,
    );
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    // 朝下
    shell.rotation.x = Math.PI;
    mark(shell); group.add(shell);
    // 底座
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.02, 12),
      shellMat,
    );
    base.position.set(s.pos.x, s.pos.y - 0.10, s.pos.z);
    mark(base); group.add(base);
    // 状态指示灯(球冠中心)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      ledMat,
    );
    led.position.set(s.pos.x, s.pos.y - 0.105, s.pos.z);
    mark(led); group.add(led);
    // 保存引用供 update 使用
    luxLeds.push(led);
    count++;
  }
  return count;
}

// ---------- ⑤ 5 人体存在传感器(壁挂 2.8m 红外+微波双鉴) ----------
function addOccSensors(group, cfg, occLeds) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.sensorColor, metalness: 0.3, roughness: 0.45 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x14191f, metalness: 0.1, roughness: 0.3,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.sensorAccent, emissive: cfg.sensorAccent, emissiveIntensity: 0.8, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.occSensors) {
    // 矩形外壳
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), shellMat);
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(shell); group.add(shell);
    // 透镜(深色)
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), lensMat);
    lens.position.set(s.pos.x, s.pos.y, s.pos.z + 0.022);
    mark(lens); group.add(lens);
    // 状态指示灯(底部,代表检测活动闪烁)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 6, 4),
      ledMat,
    );
    led.position.set(s.pos.x + 0.05, s.pos.y - 0.025, s.pos.z + 0.022);
    mark(led); group.add(led);
    // 保存引用供 update 使用
    occLeds.push(led);
    count++;
  }
  return count;
}

// ---------- ⑥ 4 场景控制面板(86×86mm 壁挂 1.2m) ----------
function addScenePanels(group, cfg, sceneLeds) {
  const plateMat = new THREE.MeshStandardMaterial({ color: cfg.sceneColor, metalness: 0.2, roughness: 0.5 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe8eef3, metalness: 0.3, roughness: 0.4 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.sceneAccent, emissive: cfg.sceneAccent, emissiveIntensity: 0.7, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const p of cfg.scenePanels) {
    // 白色面板
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.086, 0.012), plateMat);
    panel.position.set(p.pos.x, p.pos.y, p.pos.z);
    mark(panel); group.add(panel);
    // 边框
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.092, 0.004), trimMat);
    trim.position.set(p.pos.x, p.pos.y, p.pos.z - 0.003);
    mark(trim); group.add(trim);
    // 4 按钮(2x2 网格)
    for (let i = 0; i < 4; i++) {
      const btnX = p.pos.x - 0.022 + (i % 2) * 0.044;
      const btnY = p.pos.y - 0.022 + Math.floor(i / 2) * 0.044;
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.004, 16),
        new THREE.MeshStandardMaterial({
          color: i === 0 ? 0xe8eef3 : 0xb8c4d0,  // 第一个按钮(白班)高亮
          metalness: 0.3, roughness: 0.4,
        }),
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(btnX, btnY, p.pos.z + 0.008);
      mark(btn); group.add(btn);
      // 按钮 LED 反馈
      const btnLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.003, 6, 4),
        (i === 0) ? ledMat : new THREE.MeshStandardMaterial({ color: 0x6b7a8a, metalness: 0.2, roughness: 0.5 }),
      );
      btnLed.position.set(btnX, btnY - 0.012, p.pos.z + 0.012);
      mark(btnLed); group.add(btnLed);
    }
    // 整体 LED 状态指示
    const statusLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 6, 4),
      ledMat,
    );
    statusLed.position.set(p.pos.x, p.pos.y + 0.034, p.pos.z + 0.012);
    mark(statusLed); group.add(statusLed);
    // 保存引用供 update 使用
    sceneLeds.push(statusLed);
    count++;
  }
  return count;
}

// ---------- 主入口:createLighting ----------
export function createLighting(scene, rawCfg) {
  const cfg = normalizeLighting(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      stats: { enabled: false, controlRoomParts: 0, cabinets: 0, luxSensors: 0, occSensors: 0, scenePanels: 0, busSegments: 0, labels: 0, parts: 0 },
      update() {},
    };
  }
  const group = new THREE.Group();
  group.name = '智能照明控制系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return {
      root: group, enabled: true, setEnabled() {},
      stats: { enabled: true, parts: 0 }, update() {},
    };
  }
  // 引用保存供 update 推进
  const luxLeds = [];
  const occLeds = [];
  const sceneLeds = [];
  let partCount = 0;
  // ① 智能照明主机房
  const controlRoomParts = addControlRoom(group, cfg);
  partCount += controlRoomParts;
  // ② KNX 总线母线
  const busSegs = addKnxBus(group, cfg);
  partCount += busSegs;
  // ③ 8 智能照明配电柜
  const cabCount = addCabinets(group, cfg);
  partCount += cabCount * 14;  // 每柜约 14 mesh(柜+门+LCD+8LED+2应急LED+4 百叶)
  // ④ 5 照度传感器
  const luxCount = addLuxSensors(group, cfg, luxLeds);
  partCount += luxCount * 3;
  // ⑤ 5 人体存在传感器
  const occCount = addOccSensors(group, cfg, occLeds);
  partCount += occCount * 3;
  // ⑥ 4 场景控制面板
  const sceneCount = addScenePanels(group, cfg, sceneLeds);
  partCount += sceneCount * 14;  // 每面板约 14 mesh(面板+边框+4按钮+4LED+1状态LED)
  // ⑦ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '智能照明(示意)', pos: { x: 0, y: 1.7, z: cfg.factoryRect.zMin - 1.5 } },
      { text: '智能照明·KNX 总线', pos: { x: cfg.factoryRect.xMax + 1.0, y: 1.7, z: 0 } },
      { text: '智能照明·主机房', pos: { x: cfg.controlRoom.pos.x, y: 3.8, z: cfg.controlRoom.pos.z } },
      { text: '智能照明·应急照明联动', pos: { x: 0, y: 1.7, z: cfg.factoryRect.zMax + 1.5 } },
      { text: '智能照明·区域控制器', pos: { x: cfg.factoryRect.xMax + 1.0, y: 1.7, z: 22 } },
    ];
    for (const lt of labels) {
      const lab = makeLabel(lt.text, cfg.labelColor);
      if (lab) {
        lab.position.set(lt.pos.x, lt.pos.y, lt.pos.z);
        lab.userData.diagram = true;
        lab.userData.diagramTitle = TITLE;
        lab.userData.diagramSub = SUB;
        group.add(lab);
        partCount++;
        labelCount++;
      }
    }
  }
  scene.add(group);
  return {
    root: group,
    enabled: true,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    update(t) {
      // 照度传感器 LED 微呼吸(0.6+0.4*sin(t*1.0))
      const luxBase = 0.6;
      const luxAmp = 0.4;
      const luxFreq = 1.0;
      for (let i = 0; i < luxLeds.length; i++) {
        const v = luxBase + luxAmp * Math.sin(t * luxFreq + i * 0.7);
        // 兼容材质 emissiveIntensity 调整
        if (luxLeds[i] && luxLeds[i].material) {
          luxLeds[i].material.emissiveIntensity = v;
        }
      }
      // 人体存在传感器 LED 检测闪烁(0.5Hz 占空比,模拟检测到人体活动)
      const occPeriod = 2.0;  // 0.5Hz
      for (let i = 0; i < occLeds.length; i++) {
        const phase = ((t + i * 0.4) % occPeriod) / occPeriod;
        const v = phase < 0.5 ? 0.3 + 0.6 * (phase * 2) : 0.9 - 0.6 * ((phase - 0.5) * 2);
        if (occLeds[i] && occLeds[i].material) {
          occLeds[i].material.emissiveIntensity = v;
        }
      }
      // 场景控制面板 LED 微脉动(0.5+0.3*sin(t*0.8))
      const sceneBase = 0.5;
      const sceneAmp = 0.3;
      const sceneFreq = 0.8;
      for (let i = 0; i < sceneLeds.length; i++) {
        const v = sceneBase + sceneAmp * Math.sin(t * sceneFreq + i * 0.5);
        if (sceneLeds[i] && sceneLeds[i].material) {
          sceneLeds[i].material.emissiveIntensity = v;
        }
      }
    },
    stats: {
      enabled: true,
      controlRoomParts,
      cabinets: cabCount,
      luxSensors: luxCount,
      occSensors: occCount,
      scenePanels: sceneCount,
      busSegments: busSegs,
      labels: labelCount,
      parts: partCount,
    },
  };
}
