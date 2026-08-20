// 真空系统可视化层(T-181 质量巡检 · 公辅/能源/介质/servicing 系统普查新维度)
// 说明:真实玻璃深加工厂的真空系统是必备公辅,服务于真空辊压机、吸盘机械手、切割机吸盘
//  等关键设备。Web 搜索印证:
//  ① 真空源 —— 螺杆真空泵(过滤精度 0.05μm,适配玻璃粉尘,5.5~22kW/台,多台并联冗余,4-6 台 + 1 备用);
//  ② 缓冲与分配 —— 缓冲罐(2~3m³ 不锈钢,稳压+泄压阀) + 真空压力传感器 + 真空分配器(每工位 1 个);
//  ③ 管路 —— 主管道 DN≥100mm 不锈钢或 PVC-U + 分支管道 DN≥40~50mm + 环状管网设计(避免单点故障);
//  ④ 工作真空度 —— 一般 -0.4~-0.8bar(-40~-80 kPa),精雕可达 -80~-90 kPa;
//  ⑤ 控制系统 —— PLC 控制 + 真空度实时监测 + 故障报警;
//  ⑥ 应用 —— 真空辊压机(夹胶线核心,真空预压)、吸盘机械手(切割/上片/合片)、切割机吸盘、
//     玻璃钻孔机吸盘、高压釜真空预抽、合片室玻璃吸附、灯检定位台吸附等。
//  既有场景已有真空辊压机(夹胶线核心)、吸盘机械手(切割/上片)、切割机吸盘、夹胶合片室剪式
//  吸盘吊架等,均需真空源,但缺"泵房→主管→分配器→落点"的可视化连线。本模块把"真空介质
//  分配"以架空紫色环网 + 真空泵房(螺杆真空泵 + 缓冲罐 + 控制柜)显式呈现,与 T-175 压缩空气
//  (气)、T-176 动力配电(电)、T-177 给排水(水)、T-178 天然气(气)、T-179 通风排烟(环境)、
//  T-180 消防系统(安全)互补,完成厂级"水·电·气·真空·消防·环境"六大系统可视化层,使
//  "车间设备连接与布局连线"合理性(真空介质维度)一眼可读。
// 设计:
//  ① 纯几何增量(配置 VACUUMPIPE + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 架空紫色环网沿厂房四周净空(y=2.0,低于燃气 2.2 分层互不干扰);
//  ③ 真空泵房贴西墙南段缓冲带(x=-49,z=16),容纳螺杆真空泵×2 + 缓冲罐 + 控制柜;
//  ④ 真空分配器每落点 1 个(简化示意,小箱体 + 真空表 + 截止阀 + 接头),真实工位可独立开关;
//  ⑤ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ⑥ 所有构件 userData.diagram 标记 → pick-identify 识别为"真空系统(示意)"而非漂浮。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeVacuumPipe(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const finMin = (v, min, d) => (Number.isFinite(v) && v >= min ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const ring = o.ring && typeof o.ring === 'object'
    ? {
        xMin: Number.isFinite(o.ring.xMin) ? o.ring.xMin : -55,
        xMax: Number.isFinite(o.ring.xMax) ? o.ring.xMax : 55,
        zMin: Number.isFinite(o.ring.zMin) ? o.ring.zMin : -18,
        zMax: Number.isFinite(o.ring.zMax) ? o.ring.zMax : 30,
      }
    : { xMin: -55, xMax: 55, zMin: -18, zMax: 30 };
  const drops = Array.isArray(o.drops)
    ? o.drops.filter((d) => d && Number.isFinite(d.x) && Number.isFinite(d.z))
    : [];
  const pr = o.pumpRoom && typeof o.pumpRoom === 'object' ? o.pumpRoom : {};
  const pumpRoom = {
    w: pos(pr.w, 4.5), d: pos(pr.d, 3.2), h: pos(pr.h, 3.4),
    pumpCount: Number.isInteger(pr.pumpCount) && pr.pumpCount >= 1 && pr.pumpCount <= 4 ? pr.pumpCount : 2,
    pumpR: pos(pr.pumpR, 0.45), pumpH: pos(pr.pumpH, 1.2),
    tankR: pos(pr.tankR, 0.55), tankH: pos(pr.tankH, 1.8),
    separatorR: pos(pr.separatorR, 0.35), separatorH: pos(pr.separatorH, 0.9),
    silencerR: pos(pr.silencerR, 0.22), silencerH: pos(pr.silencerH, 0.7),
    controlW: pos(pr.controlW, 0.6), controlH: pos(pr.controlH, 1.5), controlD: pos(pr.controlD, 0.35),
  };
  return {
    enabled: o.enabled !== false,
    y: finMin(o.y, 1.5, 2.0),                // 架空主管高度(下限 1.5m)
    mainColor: col(o.mainColor, 0x7d6cc4),    // 真空管道标识紫
    valveColor: col(o.valveColor, 0xc23a2f),  // 截止阀手轮红
    gaugeColor: col(o.gaugeColor, 0x39c6e0),  // 真空表(青蓝)
    labelColor: col(o.labelColor, 0xb9a8e8),  // 标识牌文字色
    pumpColor: col(o.pumpColor, 0x5a6470),    // 真空泵壳体
    tankColor: col(o.tankColor, 0x8a939b),    // 缓冲罐
    roomColor: col(o.roomColor, 0x6b7a8a),    // 真空泵房墙体
    ringRadius: pos(o.ringRadius, 0.06),
    dropRadius: pos(o.dropRadius, 0.05),
    hangerEvery: pos(o.hangerEvery, 14),
    labels: o.labels !== false,
    source: o.source && Number.isFinite(o.source.x) && Number.isFinite(o.source.z)
      ? { x: o.source.x, z: o.source.z } : { x: -49, z: 16 },
    ring, drops, pumpRoom,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '真空系统(示意)';
const SUB = '中央真空泵房(螺杆真空泵+缓冲罐)→架空真空管→真空分配器→吸盘设备';

// 单段管(圆柱,沿 a→b 定向;水平/竖直通用)
function addPipe(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mesh.userData.diagram = true;
  mesh.userData.diagramTitle = TITLE;
  mesh.userData.diagramSub = SUB;
  group.add(mesh);
}

// 矩形环网最近边界点(落点支管由此接入)
function nearestRing(x, z, r) {
  const cx = Math.min(Math.max(x, r.xMin), r.xMax);
  const cz = Math.min(Math.max(z, r.zMin), r.zMax);
  const dl = x - r.xMin, dr = r.xMax - x, db = z - r.zMin, dt = r.zMax - z;
  const m = Math.min(dl, dr, db, dt);
  if (m === dl) return { x: r.xMin, z: cz };
  if (m === dr) return { x: r.xMax, z: cz };
  if (m === db) return { x: cx, z: r.zMin };
  return { x: cx, z: r.zMax };
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机、置顶可读)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 256, py = 64;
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
  ctx.fillStyle = 'rgba(14,23,34,0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hex;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(2.2, 0.55, 1);
  return sp;
}

// 通用构件标记(真空分配器/真空表/截止阀/接头/吊架/泵房构件)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 创建真空系统可视化层(返回 { root, enabled, setEnabled, stats })
export function createVacuumPipe(scene, rawCfg) {
  const cfg = normalizeVacuumPipe(rawCfg);
  const group = new THREE.Group();
  group.name = '真空管网层';
  const mainMat = new THREE.MeshStandardMaterial({ color: cfg.mainColor, metalness: 0.35, roughness: 0.55 });
  const valveMat = new THREE.MeshStandardMaterial({ color: cfg.valveColor, metalness: 0.3, roughness: 0.5 });
  const gaugeMat = new THREE.MeshStandardMaterial({
    color: cfg.gaugeColor, metalness: 0.1, roughness: 0.4,
    emissive: cfg.gaugeColor, emissiveIntensity: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  const pumpMat = new THREE.MeshStandardMaterial({ color: cfg.pumpColor, metalness: 0.4, roughness: 0.5 });
  const tankMat = new THREE.MeshStandardMaterial({ color: cfg.tankColor, metalness: 0.6, roughness: 0.4 });
  const roomMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.2, roughness: 0.7,
    transparent: true, opacity: 0.55,
  });
  const mY = cfg.y;
  const r = cfg.ring;
  const v = (x, yy, z) => new THREE.Vector3(x, yy, z);
  let mainSeg = 0, dropCount = 0, valveCount = 0, hangerCount = 0, labelCount = 0, pumpRoomParts = 0;

  // —— ① 真空环网(紫色,四边)——
  const corners = [
    { x: r.xMin, z: r.zMin }, { x: r.xMax, z: r.zMin },
    { x: r.xMax, z: r.zMax }, { x: r.xMin, z: r.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, mY, a.z), v(b.x, mY, b.z), cfg.ringRadius, mainMat);
    mainSeg++;
  }

  // —— ② 吊架(环网四边,每 hangerEvery 米一组:顶板夹 + 抱箍)——
  const edges = [
    [corners[0], corners[1]], [corners[1], corners[2]],
    [corners[2], corners[3]], [corners[3], corners[0]],
  ];
  for (const [a, b] of edges) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.floor(len / cfg.hangerEvery));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const hx = a.x + (b.x - a.x) * t;
      const hz = a.z + (b.z - a.z) * t;
      const clamp = mark(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), darkMat));
      clamp.position.set(hx, mY + 0.12, hz);
      group.add(clamp); hangerCount++;
      const band = mark(new THREE.Mesh(new THREE.TorusGeometry(cfg.ringRadius + 0.03, 0.02, 6, 12), darkMat));
      band.position.set(hx, mY, hz);
      band.rotation.x = Math.PI / 2;
      group.add(band); hangerCount++;
    }
  }

  // —— ③ 源点(中央真空泵房):立管上行 + 水平接入环网 ——
  const s = cfg.source;
  addPipe(group, v(s.x, 0.6, s.z), v(s.x, mY, s.z), cfg.ringRadius, mainMat); mainSeg++;
  const srp = nearestRing(s.x, s.z, r);
  addPipe(group, v(s.x, mY, s.z), v(srp.x, mY, srp.z), cfg.ringRadius, mainMat); mainSeg++;
  // 源点接出口阀门(红)
  const srcValve = mark(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), valveMat));
  srcValve.position.set(s.x, 0.73, s.z);
  group.add(srcValve); valveCount++;

  // —— ④ 各用真空设备:支管(环→设备,下行) + 真空分配器(小箱+真空表+截止阀+接头) ——
  for (const c of cfg.drops) {
    const srp2 = nearestRing(c.x, c.z, r);
    // 水平支管(紫)
    addPipe(group, v(srp2.x, mY, srp2.z), v(c.x, mY, c.z), cfg.dropRadius, mainMat); mainSeg++;
    // 下行立管(紫)
    addPipe(group, v(c.x, mY, c.z), v(c.x, 1.4, c.z), cfg.dropRadius, mainMat); mainSeg++;
    // 真空分配器小箱(灰,落地高 1.0~1.4)
    const distBox = mark(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.18), darkMat));
    distBox.position.set(c.x + 0.28, 1.0, c.z);
    group.add(distBox);
    // 真空表(青蓝发光,装分配器侧面)
    const gauge = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), gaugeMat));
    gauge.position.set(c.x + 0.28, 1.22, c.z);
    gauge.rotation.x = Math.PI / 2;
    group.add(gauge);
    // 截止阀(红,接分配器底部立管)
    const valve = mark(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), valveMat));
    valve.position.set(c.x + 0.28, 0.78, c.z);
    group.add(valve); valveCount++;
    // 末端接头(小圆盘示意设备吸入口)
    const joint = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), tankMat));
    joint.position.set(c.x, 0.45, c.z);
    group.add(joint);
    dropCount++;
  }

  // —— ⑤ 真空泵房(中央真空站:泵房墙体 + 螺杆真空泵 ×2 + 缓冲罐 + 气液分离罐 +
  //          排气消音器 + PLC 控制柜,贴西墙南段)——
  const pr = cfg.pumpRoom;
  const roomX = s.x, roomZ = s.z;
  // 泵房半透墙体(四面,留门洞)
  const wallThick = 0.12;
  // 后墙(北)
  const backWall = mark(new THREE.Mesh(new THREE.BoxGeometry(pr.w, pr.h, wallThick), roomMat));
  backWall.position.set(roomX, pr.h / 2, roomZ - pr.d / 2);
  group.add(backWall); pumpRoomParts++;
  // 前墙(南,留门洞)
  const frontL = mark(new THREE.Mesh(new THREE.BoxGeometry(pr.w * 0.35, pr.h, wallThick), roomMat));
  frontL.position.set(roomX - pr.w * 0.325, pr.h / 2, roomZ + pr.d / 2);
  group.add(frontL); pumpRoomParts++;
  const frontR = mark(new THREE.Mesh(new THREE.BoxGeometry(pr.w * 0.35, pr.h, wallThick), roomMat));
  frontR.position.set(roomX + pr.w * 0.325, pr.h / 2, roomZ + pr.d / 2);
  group.add(frontR); pumpRoomParts++;
  // 门楣
  const doorHead = mark(new THREE.Mesh(new THREE.BoxGeometry(pr.w * 0.3, 0.25, wallThick), roomMat));
  doorHead.position.set(roomX, pr.h - 0.125, roomZ + pr.d / 2);
  group.add(doorHead); pumpRoomParts++;
  // 左墙(西)
  const leftWall = mark(new THREE.Mesh(new THREE.BoxGeometry(wallThick, pr.h, pr.d), roomMat));
  leftWall.position.set(roomX - pr.w / 2, pr.h / 2, roomZ);
  group.add(leftWall); pumpRoomParts++;
  // 右墙(东)
  const rightWall = mark(new THREE.Mesh(new THREE.BoxGeometry(wallThick, pr.h, pr.d), roomMat));
  rightWall.position.set(roomX + pr.w / 2, pr.h / 2, roomZ);
  group.add(rightWall); pumpRoomParts++;
  // 屋顶(半透)
  const roofSlab = mark(new THREE.Mesh(new THREE.BoxGeometry(pr.w, 0.15, pr.d), roomMat));
  roofSlab.position.set(roomX, pr.h + 0.075, roomZ);
  group.add(roofSlab); pumpRoomParts++;

  // 缓冲罐(立式不锈钢罐,中央)
  const tank = mark(new THREE.Mesh(new THREE.CylinderGeometry(pr.tankR, pr.tankR, pr.tankH, 16), tankMat));
  tank.position.set(roomX, pr.tankH / 2 + 0.15, roomZ);
  group.add(tank); pumpRoomParts++;
  // 缓冲罐封头(球缺)
  const tankCap = mark(new THREE.Mesh(new THREE.SphereGeometry(pr.tankR, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), tankMat));
  tankCap.position.set(roomX, pr.tankH + 0.15, roomZ);
  group.add(tankCap); pumpRoomParts++;
  // 缓冲罐铭牌
  const tankPlate = mark(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.01), darkMat));
  tankPlate.position.set(roomX, 0.7, roomZ + pr.tankR + 0.005);
  group.add(tankPlate); pumpRoomParts++;

  // 螺杆真空泵 ×pr.pumpCount(沿 Z 排于缓冲罐两侧)
  const pumpSpacing = (pr.d - 1.0) / Math.max(1, pr.pumpCount);
  for (let i = 0; i < pr.pumpCount; i++) {
    const offZ = (i - (pr.pumpCount - 1) / 2) * pumpSpacing;
    // 泵壳(卧式圆柱)
    const pumpBody = mark(new THREE.Mesh(new THREE.CylinderGeometry(pr.pumpR, pr.pumpR, pr.pumpH, 16), pumpMat));
    pumpBody.position.set(roomX - pr.w / 2 + pr.pumpR + 0.15, pr.pumpR + 0.15, roomZ + offZ);
    pumpBody.rotation.z = Math.PI / 2;
    group.add(pumpBody); pumpRoomParts++;
    // 电机(后接,深色小圆柱)
    const motor = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.35, 12), darkMat));
    motor.position.set(roomX - pr.w / 2 + pr.pumpR + 0.15 + pr.pumpH / 2 + 0.18, pr.pumpR + 0.15, roomZ + offZ);
    motor.rotation.z = Math.PI / 2;
    group.add(motor); pumpRoomParts++;
    // 泵铭牌
    const pumpPlate = mark(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.01), darkMat));
    pumpPlate.position.set(roomX - pr.w / 2 + pr.pumpR + 0.15, 0.55, roomZ + offZ + pr.pumpR + 0.005);
    group.add(pumpPlate); pumpRoomParts++;
  }

  // 气液分离罐(缓冲罐旁)
  const sep = mark(new THREE.Mesh(new THREE.CylinderGeometry(pr.separatorR, pr.separatorR, pr.separatorH, 14), tankMat));
  sep.position.set(roomX + pr.w / 2 - pr.separatorR - 0.2, pr.separatorH / 2 + 0.15, roomZ);
  group.add(sep); pumpRoomParts++;
  const sepCap = mark(new THREE.Mesh(new THREE.SphereGeometry(pr.separatorR, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), tankMat));
  sepCap.position.set(roomX + pr.w / 2 - pr.separatorR - 0.2, pr.separatorH + 0.15, roomZ);
  group.add(sepCap); pumpRoomParts++;

  // 排气消音器(屋顶,向上排气)
  const sil = mark(new THREE.Mesh(new THREE.CylinderGeometry(pr.silencerR, pr.silencerR * 1.1, pr.silencerH, 12), darkMat));
  sil.position.set(roomX, pr.h + 0.15 + pr.silencerH / 2, roomZ);
  group.add(sil); pumpRoomParts++;
  // 消音器顶部小帽
  const silCap = mark(new THREE.Mesh(new THREE.CylinderGeometry(pr.silencerR * 1.15, pr.silencerR * 0.9, 0.12, 12), darkMat));
  silCap.position.set(roomX, pr.h + 0.15 + pr.silencerH + 0.06, roomZ);
  group.add(silCap); pumpRoomParts++;

  // PLC 控制柜(右墙内)
  const cabinet = mark(new THREE.Mesh(new THREE.BoxGeometry(pr.controlW, pr.controlH, pr.controlD), darkMat));
  cabinet.position.set(roomX + pr.w / 2 - pr.controlD / 2 - 0.05, pr.controlH / 2 + 0.15, roomZ - pr.d / 2 + pr.controlW / 2 + 0.05);
  cabinet.rotation.y = Math.PI / 2;
  group.add(cabinet); pumpRoomParts++;
  // 控制柜屏(青蓝微发光,模拟数显真空度)
  const screen = mark(new THREE.Mesh(
    new THREE.PlaneGeometry(pr.controlW * 0.7, pr.controlH * 0.3),
    new THREE.MeshStandardMaterial({
      color: cfg.gaugeColor, emissive: cfg.gaugeColor, emissiveIntensity: 0.6,
      metalness: 0.1, roughness: 0.5, toneMapped: false,
    })
  ));
  screen.position.set(roomX + pr.w / 2 - pr.controlD - 0.06, pr.controlH * 0.7 + 0.15, roomZ - pr.d / 2 + pr.controlW / 2 + 0.05);
  screen.rotation.y = Math.PI / 2;
  group.add(screen); pumpRoomParts++;
  // 三色信号灯(柜顶,绿/黄/红)
  for (let i = 0; i < 3; i++) {
    const lampColors = [0x3fc25a, 0xe0b53a, 0xc23a2f];
    const lamp = mark(new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8),
      new THREE.MeshStandardMaterial({
        color: lampColors[i], emissive: lampColors[i], emissiveIntensity: 0.8, toneMapped: false,
      })
    ));
    lamp.position.set(roomX + pr.w / 2 - pr.controlD / 2 - 0.05, pr.controlH + 0.18, roomZ - pr.d / 2 + pr.controlW / 2 + 0.05 + (i - 1) * 0.12);
    group.add(lamp); pumpRoomParts++;
  }

  // —— ⑥ 标识牌("真空管"(紫)沿环网四角 + 源点"中央真空泵房")——
  for (const p of corners) {
    const lab = makeLabel('真空管', cfg.mainColor);
    if (lab) { lab.position.set(p.x, mY + 0.7, p.z); mark(lab); group.add(lab); labelCount++; }
  }
  const labSrc = makeLabel('中央真空泵房', cfg.labelColor);
  if (labSrc) { labSrc.position.set(s.x, pr.h + 0.15 + pr.silencerH + 0.3, s.z); mark(labSrc); group.add(labSrc); labelCount++; }

  group.userData.diagram = true;
  group.userData.diagramTitle = TITLE;
  group.userData.diagramSub = SUB;
  group.visible = cfg.enabled;
  if (scene && typeof scene.add === 'function') scene.add(group);

  let enabled = cfg.enabled;
  return {
    root: group,
    get enabled() { return enabled; },
    setEnabled(t) { enabled = !!t; group.visible = enabled; },
    stats: {
      ringSegments: mainSeg, drops: dropCount, valves: valveCount,
      hangers: hangerCount, labels: labelCount, pumpRoomParts, enabled,
    },
  };
}
