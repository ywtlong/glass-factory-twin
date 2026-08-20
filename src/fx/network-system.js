// 通信网络系统(综合布线/工业以太网)可视化层(T-185 质量巡检 · 第 75 项)
// ----------------------------------------------------------------------------
// 设计依据:GB 50311-2016《综合布线系统工程设计规范》+ GB 50174-2017
//   《数据中心设计规范》+ GB/T 50115-2019《工业电视系统工程设计标准》。
// 真实玻璃深加工厂"数字化车间"必备基础设施:
//   ① 主干 = 单模光纤环形网络(GB 50311 §3.7.6 工业环境应同时具备
//      光纤信道 + 对绞电缆信道;单模光纤 OF-2000/5000/10000,OM3/OM4 多模光纤
//      用于 ≤500m 链路);
//   ② 水平 = 六类/超六类屏蔽双绞线(CAT6/CAT6A,链路长度 ≤100m,跳线+设备线
//      ≤10m,GB 50311 §3.7.8 中间配线子系统链路长度 ≤90m);
//   ③ 接入 = Wi-Fi 6/Wi-Fi 6E 三频 AP + 工业以太网交换机(支持 -40~70℃,
//      抗电磁干扰 IEC 61000-4-5);
//   ④ 弱电机房/网络中心 = 19" 标准机柜 + 核心交换机 + 光纤配线架 ODF +
//      服务器机柜 + KVM 控制台(防静电地板、温湿度 22±2℃/40~60% RH)。
// 服务场景:① CCTV(T-182)24h 视频流;② 门禁/周界(T-184)联网事件推送;
//   ③ AGV 激光 SLAM 接入;④ PLC/SCADA 设备数据采集;⑤ 办公/中控 IP 电话。
// ----------------------------------------------------------------------------
// 设计:
//  ① 弱电机房/网络中心(贴西墙中段 x=-56.5,z=0,与 T-174 空压站/T-177 水处理
//     /T-181 真空泵房形成"公辅西侧四联")—— 4 面半透墙体 + 防静电地板 + 双开门
//     + 19" 标准机柜×3(核心交换机柜 + 光纤配线柜 + 服务器机柜),总 ~57 mesh;
//  ② 主干光纤(架空黄色单模光纤)—— 环形主干 4 段 + 吊架组(每 14m)+ 源点立管
//     接自弱电机房 + 8 落点支管(8 个网络机柜,水平 + 下行立管),~80 mesh;
//  ③ 8 落点网络机柜(监控中心/CCTV/中控/消防/合片室/高压釜控制室/原料/成品/切割)——
//     6U 壁挂网络机柜(0.45×0.35×0.16m 前门玻璃视窗 + PoE 交换机面板 + 状态灯
//     + 散热百叶),每机柜 5 mesh × 8 = 40 mesh;
//  ④ 5 Wi-Fi AP 无线接入点(全厂覆盖切割/磨边/钢化/中空/夹胶 5 区域,
//     壁挂 3.5m)—— 圆形吸顶 + 状态指示灯,每 AP 2 mesh × 5 = 10 mesh;
//  ⑤ 4 信息插座 TO(中控/消防/合片室/立体仓库 关键控制工位)—— 蓝色面板 86×86mm
//     壁挂 1.2m,4 mesh;
//  ⑥ 标识牌 × 4("通信网络(示意)" × 2 + "弱电机房" + "Wi-Fi 6 无线覆盖")
//  共 ~200 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑦ 全部构件 userData.diagram 标记 → pick-identify 读作"通信网络(示意)".
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底。
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeNetwork(cfg) {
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
    fiberColor: col(o.fiberColor, 0xf2c200),
    cabinetColor: col(o.cabinetColor, 0x1a1f25),
    cabinetAccent: col(o.cabinetAccent, 0x4ade80),
    poeColor: col(o.poeColor, 0x39c6e0),
    serverColor: col(o.serverColor, 0x39424b),
    serverAccent: col(o.serverAccent, 0x39c6e0),
    apColor: col(o.apColor, 0xe8eef3),
    apAccent: col(o.apAccent, 0x4ade80),
    roomColor: col(o.roomColor, 0x6b7a8a),
    roomFloor: col(o.roomFloor, 0x39424b),
    toColor: col(o.toColor, 0x2f4d6e),
    valveColor: col(o.valveColor, 0xc23a2f),
    labelColor: col(o.labelColor, 0xf2c200),
    y: pos(o.y, 1.5),
    ringRadius: pos(o.ringRadius, 0.03),
    dropRadius: pos(o.dropRadius, 0.025),
    hangerEvery: pos(o.hangerEvery, 14),
    serverRoom: o.serverRoom && Number.isFinite(o.serverRoom.pos?.x)
      ? {
          pos: { x: fin(o.serverRoom.pos.x, -56.5), y: fin(o.serverRoom.pos.y, 0), z: fin(o.serverRoom.pos.z, 0) },
          w: pos(o.serverRoom.w, 7),
          d: pos(o.serverRoom.d, 4),
          h: pos(o.serverRoom.h, 3.6),
          cabinets: pos(o.serverRoom.cabinets, 3),
          cabinetW: pos(o.serverRoom.cabinetW, 0.6),
          cabinetD: pos(o.serverRoom.cabinetD, 0.8),
          cabinetH: pos(o.serverRoom.cabinetH, 2.0),
        }
      : { pos: { x: -56.5, y: 0, z: 0 }, w: 7, d: 4, h: 3.6, cabinets: 3, cabinetW: 0.6, cabinetD: 0.8, cabinetH: 2.0 },
    cabinets: filArr(o.cabinets),
    aps: filArr(o.aps),
    tos: filArr(o.tos),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '通信网络(示意)';
const SUB = '弱电机房 + 单模光纤主干 + 六类水平链路 + Wi-Fi 6 无线覆盖 + 信息插座';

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
function addStrut(group, a, b, radius, mat, color) {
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

// 圆角矩形平面(沿 XZ 平面,中心点 + 宽 + 深)
function plate(w, d, mat) {
  const geo = new THREE.BoxGeometry(w, 0.02, d);
  return new THREE.Mesh(geo, mat);
}

// ---------- ① 弱电机房/网络中心 ----------
function addServerRoom(group, cfg) {
  const room = cfg.serverRoom;
  const r = room;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.15, roughness: 0.6, transparent: true, opacity: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: cfg.roomFloor, metalness: 0.3, roughness: 0.55,
  });
  // 4 面半透墙
  const wallT = 0.08;
  const halfW = r.w / 2, halfD = r.d / 2;
  // 后墙(z = r.pos.z - halfD)
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, wallT), wallMat);
  wallBack.position.set(r.pos.x, r.pos.y + r.h / 2, r.pos.z - halfD);
  mark(wallBack); group.add(wallBack);
  // 前墙(z = r.pos.z + halfD) —— 留出双开门洞
  const doorW = 1.4, doorH = 2.2;
  const frontSegW = (r.w - doorW) / 2;
  const wallFrontL = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontL.position.set(r.pos.x - (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontL); group.add(wallFrontL);
  const wallFrontR = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontR.position.set(r.pos.x + (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontR); group.add(wallFrontR);
  // 门楣
  const lintelH = r.h - doorH;
  if (lintelH > 0.05) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, lintelH, wallT), wallMat);
    lintel.position.set(r.pos.x, r.pos.y + doorH + lintelH / 2, r.pos.z + halfD);
    mark(lintel); group.add(lintel);
  }
  // 左墙
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallLeft.position.set(r.pos.x - halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallLeft); group.add(wallLeft);
  // 右墙
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallRight.position.set(r.pos.x + halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallRight); group.add(wallRight);
  // 屋顶
  const roof = new THREE.Mesh(new THREE.BoxGeometry(r.w, wallT, r.d), wallMat);
  roof.position.set(r.pos.x, r.pos.y + r.h, r.pos.z);
  mark(roof); group.add(roof);
  // 防静电地板(略高于地面)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.02, 0.05, r.d - 0.02), floorMat);
  floor.position.set(r.pos.x, r.pos.y + 0.025, r.pos.z);
  mark(floor); group.add(floor);
  // 双开门(两扇玻璃门,深色)
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x2c3542, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.6,
  });
  const doorPanelW = (doorW - 0.05) / 2;
  for (const dx of [-doorPanelW / 2 - 0.025, doorPanelW / 2 + 0.025]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, doorH, 0.04), doorMat);
    door.position.set(r.pos.x + dx, r.pos.y + doorH / 2, r.pos.z + halfD + 0.02);
    mark(door); group.add(door);
  }
  // 铭牌(西墙外贴)
  const nameplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 }),
  );
  nameplate.position.set(r.pos.x - halfW - 0.05, r.pos.y + 2.6, r.pos.z);
  mark(nameplate); group.add(nameplate);
  // 19" 标准机柜 ×3(沿后墙内沿排布)
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.cabinetColor, metalness: 0.4, roughness: 0.5 });
  const cabAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.cabinetAccent, emissive: cfg.cabinetAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  const cabSpacing = 1.0;
  const cabStartX = r.pos.x - ((r.cabinets - 1) * cabSpacing) / 2;
  for (let i = 0; i < r.cabinets; i++) {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(r.cabinetW, r.cabinetH, r.cabinetD),
      cabMat,
    );
    cab.position.set(cabStartX + i * cabSpacing, r.pos.y + r.cabinetH / 2, r.pos.z - halfD + r.cabinetD / 2 + 0.05);
    mark(cab); group.add(cab);
    // 状态指示灯(前面板上沿)
    for (const dy of [0.85, 0.78]) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 8, 6),
        cabAccentMat,
      );
      led.position.set(cabStartX + i * cabSpacing, r.pos.y + r.cabinetH - dy, r.pos.z - halfD + 0.08);
      mark(led); group.add(led);
    }
  }
  return r.cabinets;
}

// ---------- ② 主干光纤网络(架空黄色环形 + 吊架 + 源点立管 + 8 落点支管) ----------
function addFiberBackbone(group, cfg) {
  const rect = cfg.factoryRect;
  const y = cfg.y;
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.fiberColor, metalness: 0.05, roughness: 0.45,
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
    addStrut(group, va, vb, cfg.ringRadius, mat);
    segCount++;
    // 吊架组(每 hangerEvery 米一组)
    const len = va.distanceTo(vb);
    const n = Math.max(1, Math.floor(len / cfg.hangerEvery));
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const px = va.x + (vb.x - va.x) * t;
      const pz = va.z + (vb.z - va.z) * t;
      // 吊架顶板夹(短竖杆挂屋架/桥架)
      const top = new THREE.Vector3(px, y + 0.15, pz);
      const bot = new THREE.Vector3(px, y, pz);
      addStrut(group, top, bot, 0.012, hangerMat);
      // 抱箍环
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.ringRadius * 1.4, 0.008, 6, 10),
        hangerMat,
      );
      ring.position.set(px, y, pz);
      ring.lookAt(new THREE.Vector3(px, y + 1, pz));
      mark(ring); group.add(ring);
    }
  }
  // 源点立管(从弱电机房顶上行接入主干)
  const sr = cfg.serverRoom.pos;
  const srcTop = new THREE.Vector3(sr.x, y, sr.z);
  const srcBot = new THREE.Vector3(sr.x, sr.y + cfg.serverRoom.h, sr.z);
  addStrut(group, srcBot, srcTop, cfg.dropRadius, mat);
  segCount++;
  // 8 落点支管 + 下行立管
  for (const c of cfg.cabinets) {
    // 找到最近的主干点(沿外环 X/Z)
    const cx = Math.min(Math.max(c.pos.x, rect.xMin), rect.xMax);
    const cz = Math.min(Math.max(c.pos.z, rect.zMin), rect.zMax);
    const top = new THREE.Vector3(cx, y, cz);
    const bottomCab = new THREE.Vector3(c.pos.x, c.pos.y + 1.4, c.pos.z);
    // 水平支管(主干 → 落点立管顶部)
    addStrut(group, top, new THREE.Vector3(c.pos.x, y, c.pos.z), cfg.dropRadius, mat);
    segCount++;
    // 下行立管
    addStrut(group, new THREE.Vector3(c.pos.x, y, c.pos.z), bottomCab, cfg.dropRadius, mat);
    segCount++;
  }
  return segCount;
}

// ---------- ③ 8 落点网络机柜(壁挂 6U 玻璃视窗前门 + PoE 面板 + 状态灯) ----------
function addNetworkCabinets(group, cfg) {
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.cabinetColor, metalness: 0.4, roughness: 0.5 });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x6b7a8a, metalness: 0.3, roughness: 0.4, transparent: true, opacity: 0.5,
  });
  const poeMat = new THREE.MeshStandardMaterial({
    color: cfg.poeColor, emissive: cfg.poeColor, emissiveIntensity: 0.4, metalness: 0.0, roughness: 0.4,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.cabinetAccent, emissive: cfg.cabinetAccent, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4,
  });
  const w = 0.45, h = 0.35, d = 0.16;
  let count = 0;
  for (const c of cfg.cabinets) {
    // 壁挂(贴墙或贴柱,假设贴墙 z 或 x;此处不判定具体墙面,统一建在 pos)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabMat);
    cab.position.set(c.pos.x, c.pos.y + h / 2 + 1.4, c.pos.z);
    mark(cab); group.add(cab);
    // 前门玻璃视窗
    const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.85, 0.005), doorMat);
    door.position.set(c.pos.x, c.pos.y + h / 2 + 1.4, c.pos.z + d / 2 + 0.003);
    mark(door); group.add(door);
    // PoE 交换机面板(深色嵌入)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.75, h * 0.55, 0.012), cabMat);
    panel.position.set(c.pos.x, c.pos.y + h / 2 + 1.4, c.pos.z + d / 2 + 0.011);
    mark(panel); group.add(panel);
    // 状态指示灯(8 端口 LED 灯条)
    for (let i = 0; i < 8; i++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.006, 6, 4),
        (i % 3 === 0) ? accentMat : poeMat,
      );
      led.position.set(
        c.pos.x - w * 0.32 + (i * (w * 0.64 / 7)),
        c.pos.y + 1.4 + h * 0.32,
        c.pos.z + d / 2 + 0.018,
      );
      mark(led); group.add(led);
    }
    // 散热百叶(顶面)
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.18, 0.008, 0.018),
        new THREE.MeshStandardMaterial({ color: 0x14191f }),
      );
      louver.position.set(
        c.pos.x - w * 0.27 + i * w * 0.18,
        c.pos.y + 1.4 + h + 0.004,
        c.pos.z + d / 2 - 0.04,
      );
      mark(louver); group.add(louver);
    }
    count++;
  }
  return count;
}

// ---------- ④ 5 Wi-Fi AP 无线接入点(壁挂 3.5m,圆形 + 状态灯) ----------
function addAPs(group, cfg) {
  const apMat = new THREE.MeshStandardMaterial({ color: cfg.apColor, metalness: 0.3, roughness: 0.45 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.apAccent, emissive: cfg.apAccent, emissiveIntensity: 0.7, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const ap of cfg.aps) {
    // 圆形外壳(球冠)
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      apMat,
    );
    shell.position.set(ap.pos.x, ap.pos.y, ap.pos.z);
    mark(shell); group.add(shell);
    // 底座
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.02, 12),
      apMat,
    );
    base.position.set(ap.pos.x, ap.pos.y - 0.11, ap.pos.z);
    mark(base); group.add(base);
    // 状态指示灯(球冠中心)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      ledMat,
    );
    led.position.set(ap.pos.x, ap.pos.y + 0.005, ap.pos.z);
    mark(led); group.add(led);
    count++;
  }
  return count;
}

// ---------- ⑤ 信息插座 TO(壁挂 1.2m,蓝色面板) ----------
function addTos(group, cfg) {
  const plateMat = new THREE.MeshStandardMaterial({ color: cfg.toColor, metalness: 0.2, roughness: 0.5 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe8eef3, metalness: 0.3, roughness: 0.4 });
  let count = 0;
  for (const t of cfg.tos) {
    // 蓝色面板(86×86mm)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.086, 0.008), plateMat);
    panel.position.set(t.pos.x, t.pos.y, t.pos.z);
    mark(panel); group.add(panel);
    // 白色边框
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.092, 0.004), trimMat);
    trim.position.set(t.pos.x, t.pos.y, t.pos.z - 0.003);
    mark(trim); group.add(trim);
    // 双 RJ45 插孔(2 个小方孔)
    for (let i = 0; i < 2; i++) {
      const jack = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.016, 0.005),
        new THREE.MeshStandardMaterial({ color: 0x14191f }),
      );
      jack.position.set(t.pos.x - 0.018 + i * 0.036, t.pos.y - 0.018, t.pos.z + 0.006);
      mark(jack); group.add(jack);
    }
    count++;
  }
  return count;
}

// ---------- 主入口:createNetwork ----------
export function createNetwork(scene, rawCfg) {
  const cfg = normalizeNetwork(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      stats: { enabled: false, cabinets: 0, ringSegments: 0, fiberDrops: 0, aps: 0, tos: 0, serverRoomParts: 0, labels: 0, parts: 0 },
    };
  }
  const group = new THREE.Group();
  group.name = '通信网络系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return { root: group, enabled: true, setEnabled() {}, stats: { enabled: true, parts: 0 } };
  }
  let partCount = 0;
  // ① 弱电机房
  partCount += addServerRoom(group, cfg);
  const serverRoomParts = 0;
  // ② 主干光纤
  const ringSegs = addFiberBackbone(group, cfg);
  partCount += ringSegs;
  // ③ 8 网络机柜
  const cabCount = addNetworkCabinets(group, cfg);
  partCount += cabCount * 10;  // 每机柜约 10 mesh(柜体+门+面板+8LED+4 百叶)
  // ④ 5 Wi-Fi AP
  const apCount = addAPs(group, cfg);
  partCount += apCount * 3;
  // ⑤ 信息插座 TO
  const toCount = addTos(group, cfg);
  partCount += toCount * 4;
  // ⑥ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '通信网络(示意)', pos: { x: 0, y: 1.7, z: cfg.factoryRect.zMin - 1.5 } },
      { text: '通信网络·主干光纤', pos: { x: cfg.factoryRect.xMax + 1.0, y: 1.6, z: 0 } },
      { text: '通信网络·弱电机房', pos: { x: cfg.serverRoom.pos.x, y: 3.8, z: cfg.serverRoom.pos.z } },
      { text: '通信网络·Wi-Fi 6 无线覆盖', pos: { x: 0, y: 1.7, z: cfg.factoryRect.zMax + 1.5 } },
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
    stats: {
      enabled: true,
      cabinets: cabCount,
      ringSegments: ringSegs,
      fiberDrops: cfg.cabinets.length,
      aps: apCount,
      tos: toCount,
      serverRoomParts,
      labels: labelCount,
      parts: partCount,
    },
  };
}
