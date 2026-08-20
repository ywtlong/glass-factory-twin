// 消防系统可视化层(T-180 质量巡检 · 安全/servicing 系统普查新维度)
// 说明:对照 GB50016-2014《建筑设计防火规范》与 GB50974-2014《消防给水及消火栓系统
//  技术规范》,玻璃深加工厂(建筑面积远大于 300m²、单层远大于 1500m²)为强制设防对象,
//  须配置完整的"消防给水 + 自动灭火 + 室外消火栓"系统。Web 搜索印证:
//  ① 建筑面积 >300m² 的厂房应设室内消火栓(阀门中心距地 1.1m,与 T-122 室内消火栓箱一致);
//  ② 单层面积 >1500m² 或总建 >3000m² 应设自动喷水灭火系统(屋顶闭式喷头管网);
//  ③ 厂区周界应设室外消火栓(距外墙 ≥5m、间距 ≤120m);
//  ④ 消防水源须为独立消防水池(≥50m³)或压力水罐 + 消防泵房(独立专用电路)。
//  既有 T-122 fire-safety.js 仅落地"室内消火栓箱/灭火器箱/疏散指示/应急照明"等末端器材,
//  但缺"水源 → 管网 → 喷头/室外栓"的供水连线可视化,真实消防系统呈"无源之器"。
//  本模块把这条"消防供水连线"以示意网络显式呈现,与 T-175 压缩空气(气)、T-176 动力配电
//  (电)、T-177 给排水(水)、T-178 天然气(气)、T-179 通风排烟(环境)互补,构成厂级
//  "水·电·气·消防·环境"五大介质/系统可视化层,使"车间设备连接与布局连线"合理性一眼可读。
// 设计:
//  ① 纯几何增量(配置 FIREPIPE + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 消防给水管网沿厂房四周净空(红,GB 7231 消防=红),架空 mainY=2.5m,低于给水管 3.2/
//     气管 3.4/母线 5.0 分层互不干扰;自动喷淋干管于屋架下 sprinklerY=15.0m(高于母线 5.0);
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记 → pick-identify 识别为"消防系统(示意)"而非漂浮;
//  ⑤ 自动喷淋闭式喷头采用 InstancedMesh(单/双 draw call 承载全厂喷头,性能友好)。
import * as THREE from 'three';
import { FIREFIGHT } from '../config/factory-layout.js';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeFirePipe(cfg) {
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
  const outdoor = Array.isArray(o.outdoor)
    ? o.outdoor.filter((d) => d && Number.isFinite(d.x) && Number.isFinite(d.z))
    : [];
  const sp = o.sprinkler && typeof o.sprinkler === 'object' ? o.sprinkler : {};
  const sprinkler = {
    xMin: Number.isFinite(sp.xMin) ? sp.xMin : -52,
    xMax: Number.isFinite(sp.xMax) ? sp.xMax : 52,
    xStep: pos(sp.xStep, 6),
    zBranches: Array.isArray(sp.zBranches) && sp.zBranches.length
      ? sp.zBranches.filter((v) => Number.isFinite(v))
      : [-12, -4, 4, 12, 20],
    headDrop: pos(sp.headDrop, 0.45),
  };
  return {
    enabled: o.enabled !== false,
    mainY: finMin(o.mainY, 2.0, 2.5),        // 室内消防给水管网架空高度(下限 2.0m)
    sprinklerY: finMin(o.sprinklerY, 10, 15.0),   // 自动喷淋干管高度(屋架下,下限 10m)
    sprinklerBranchY: finMin(o.sprinklerBranchY, 9, 14.6), // 喷淋支管(喷头接管)高度(下限 9m)
    mainColor: col(o.mainColor, 0xc0392b),     // 消防红(GB 7231 消防=红)
    sprinklerColor: col(o.sprinklerColor, 0xb83227), // 喷淋管略深红
    valveColor: col(o.valveColor, 0xd98a1f),  // 报警阀/消火栓手轮(橙黄,设备识别)
    labelColor: col(o.labelColor, 0xff8a80),
    ringRadius: pos(o.ringRadius, 0.06),
    dropRadius: pos(o.dropRadius, 0.05),
    hangerEvery: pos(o.hangerEvery, 14),
    source: o.source && Number.isFinite(o.source.x) && Number.isFinite(o.source.z)
      ? { x: o.source.x, z: o.source.z } : { x: -64, z: -40 }, // 消防水池·泵房(室外 NW 角)
    ring, outdoor, sprinkler,
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '消防系统(示意)';
const SUB = '消防水池·泵房→消防给水管网→室内消火栓 / 自动喷淋 / 室外消火栓(GB50016·GB50974 强制)';

// 单段管(圆柱,沿 a→b 定向;水平/竖直通用)
function addPipe(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mark(mesh);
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
  sp.scale.set(2.4, 0.6, 1);
  mark(sp);
  return sp;
}

// 通用构件标记(阀体/手轮/接头/吊架/室外栓/泵房 等)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 室内消火栓箱落点(取自 FIREFIGHT.points 中 hasHydrant 的点,单一事实源)
function hydrantPoints() {
  const pts = (FIREFIGHT && Array.isArray(FIREFIGHT.points)) ? FIREFIGHT.points : [];
  return pts.filter((p) => p && p.hasHydrant).map((p) => ({ x: p.x, z: p.z, y: FIREFIGHT.hydrant ? FIREFIGHT.hydrant.y : 1.1 }));
}

// ---------- 消防水池·泵房(源) ----------
function buildPumpHouse(group, s, mats) {
  const g = new THREE.Group();
  g.position.set(s.x, 0, s.z);
  // 泵房(半透墙体 + 红色消防标识线脚,呼应消防主题)
  const room = mark(new THREE.Mesh(new THREE.BoxGeometry(6, 4, 5), mats.roomMat));
  room.position.y = 2;
  g.add(room);
  // 消防水池(半埋地圆柱,露出地面部分)
  const tank = mark(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3, 20), mats.tankMat));
  tank.position.set(2.4, 1.5, 0);
  g.add(tank);
  // 消防泵 ×2(红色立式泵体 + 电机)
  for (const px of [-1.6, -0.4]) {
    const pump = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 14), mats.mainMat));
    pump.position.set(px, 0.45, -1.4);
    g.add(pump);
    const motor = mark(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), mats.darkMat));
    motor.position.set(px, 1.1, -1.4);
    g.add(motor);
  }
  // 湿式报警阀组(橙色阀体,喷淋系统强制组成)
  const alarm = mark(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.5), mats.valveMat));
  alarm.position.set(-1.6, 0.6, 1.4);
  g.add(alarm);
  // 铭牌标识"消防"
  const sign = mark(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.4), mats.signMat));
  sign.position.set(0, 4.1, 2.55);
  g.add(sign);
  group.add(g);
  return g;
}

// ---------- 地上式室外消火栓(周界外,距外墙 ≥5m) ----------
function buildOutdoorHydrant(group, pt, mats) {
  const g = new THREE.Group();
  g.position.set(pt.x, 0, pt.z);
  g.name = '室外消火栓';
  // 阀体立柱(红色地上栓,高 1.0m)
  const post = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.0, 12), mats.mainMat));
  post.position.y = 0.5;
  g.add(post);
  // 顶盖(阀帽)
  const cap = mark(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), mats.valveMat));
  cap.position.y = 1.0;
  g.add(cap);
  // 出水口 ×2(侧向,橙黄接头)
  for (const sx of [-1, 1]) {
    const out = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10), mats.valveMat));
    out.rotation.z = Math.PI / 2;
    out.position.set(sx * 0.16, 0.45, 0);
    g.add(out);
  }
  // 底座法兰
  const base = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 14), mats.darkMat));
  base.position.y = 0.04;
  g.add(base);
  // 地下进水短管(接入埋地消防管网,示意)
  const feed = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), mats.mainMat));
  feed.position.y = -0.15;
  g.add(feed);
  group.add(g);
  return g;
}

// 创建消防系统可视化层(返回 { root, enabled, setEnabled, stats })
export function createFirePipe(scene, rawCfg) {
  const cfg = normalizeFirePipe(rawCfg);
  const group = new THREE.Group();
  group.name = '消防系统层';
  const mainMat = new THREE.MeshStandardMaterial({ color: cfg.mainColor, metalness: 0.3, roughness: 0.55 });
  const spkMat = new THREE.MeshStandardMaterial({ color: cfg.sprinklerColor, metalness: 0.3, roughness: 0.55 });
  const valveMat = new THREE.MeshStandardMaterial({ color: cfg.valveColor, metalness: 0.3, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  const roomMat = new THREE.MeshStandardMaterial({ color: 0x8fa6b8, transparent: true, opacity: 0.5, metalness: 0.2, roughness: 0.7 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x6f7e88, metalness: 0.25, roughness: 0.7 });
  const signMat = new THREE.MeshBasicMaterial({ color: 0xc0392b, toneMapped: false });
  const mats = { mainMat, spkMat, valveMat, darkMat, roomMat, tankMat, signMat };

  const mY = cfg.mainY, sY = cfg.sprinklerY, bY = cfg.sprinklerBranchY;
  const r = cfg.ring;
  const v = (x, yy, z) => new THREE.Vector3(x, yy, z);
  let mainSeg = 0, hydrantDrops = 0, valveCount = 0, hangerCount = 0, labelCount = 0;
  let sprinklerMains = 0, sprinklerBranches = 0, outdoorHydrants = 0, stationParts = 0;

  // —— ① 室内消防给水管网环形主管(红,四边,mainY)——
  const corners = [
    { x: r.xMin, z: r.zMin }, { x: r.xMax, z: r.zMin },
    { x: r.xMax, z: r.zMax }, { x: r.xMin, z: r.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, mY, a.z), v(b.x, mY, b.z), cfg.ringRadius, mainMat);
    mainSeg++;
  }

  // —— ② 吊架(主管四边,每 hangerEvery 米一组)——
  const edges = [[corners[0], corners[1]], [corners[1], corners[2]], [corners[2], corners[3]], [corners[3], corners[0]]];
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

  // —— ③ 消防水池·泵房(源)+ 出厂立管接入环网 ——
  buildPumpHouse(group, cfg.source, mats); stationParts += 7;
  addPipe(group, v(cfg.source.x, 0.6, cfg.source.z), v(cfg.source.x, mY, cfg.source.z), cfg.ringRadius, mainMat); mainSeg++;
  const srp = nearestRing(cfg.source.x, cfg.source.z, r);
  addPipe(group, v(cfg.source.x, mY, cfg.source.z), v(srp.x, mY, srp.z), cfg.ringRadius, mainMat); mainSeg++;
  const inlet = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 10), valveMat));
  inlet.position.set(cfg.source.x, 0.7, cfg.source.z);
  group.add(inlet); valveCount++;

  // —— ④ 室内消火栓接入口(10 个,取自 FIREFIGHT.points,与室内消火栓箱接通)——
  const hps = hydrantPoints();
  for (const hp of hps) {
    const srp2 = nearestRing(hp.x, hp.z, r);
    // 环网→箱上方(水平,红)+ 下行立管(红至箱阀门高)+ 消火栓阀
    addPipe(group, v(srp2.x, mY, srp2.z), v(hp.x, mY, hp.z), cfg.dropRadius, mainMat); mainSeg++;
    addPipe(group, v(hp.x, mY, hp.z), v(hp.x, hp.y, hp.z), cfg.dropRadius, mainMat); mainSeg++;
    const valve = mark(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), valveMat));
    valve.position.set(hp.x, hp.y - 0.05, hp.z);
    group.add(valve); valveCount++;
    hydrantDrops++;
  }

  // —— ⑤ 自动喷淋灭火系统(屋架下:干管 + 支管 + 闭式喷头)——
  // 干管(红,四边,高于母线槽 5.0):sprinklerY
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, sY, a.z), v(b.x, sY, b.z), cfg.ringRadius, spkMat);
    sprinklerMains++;
  }
  // 支管(沿 Z 在 zBranches 处贯通 X,红,略低于干管)
  for (const zb of cfg.sprinkler.zBranches) {
    addPipe(group, v(cfg.sprinkler.xMin, bY, zb), v(cfg.sprinkler.xMax, bY, zb), cfg.dropRadius, spkMat);
    sprinklerBranches++;
    // 支管与干管的连接立管(四角→各支管由最近干管边引出)
    const srp3 = nearestRing(cfg.sprinkler.xMin, zb, r);
    addPipe(group, v(srp3.x, bY, zb), v(srp3.x, sY, srp3.z), cfg.dropRadius, spkMat);
    sprinklerBranches++;
  }
  // 闭式喷头(下垂型,InstancedMesh 承载全厂喷头,性能友好)
  const xs = [];
  for (let x = cfg.sprinkler.xMin; x <= cfg.sprinkler.xMax + 1e-6; x += cfg.sprinkler.xStep) xs.push(+x.toFixed(2));
  const headPos = [];
  for (const zb of cfg.sprinkler.zBranches) for (const x of xs) headPos.push({ x, y: bY - cfg.sprinkler.headDrop, z: zb });
  const headN = headPos.length;
  if (headN > 0) {
    const bodyGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8); // 喷头本体
    const defGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12);  // 溅水盘(下垂)
    const bodyIM = new THREE.InstancedMesh(bodyGeo, spkMat, headN);
    const defIM = new THREE.InstancedMesh(defGeo, spkMat, headN);
    bodyIM.name = '喷淋喷头本体(InstancedMesh)';
    defIM.name = '喷淋喷头溅水盘(InstancedMesh)';
    const dummy = new THREE.Object3D();
    headPos.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.07, p.z); dummy.updateMatrix(); bodyIM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, p.y, p.z); dummy.updateMatrix(); defIM.setMatrixAt(i, dummy.matrix);
    });
    bodyIM.instanceMatrix.needsUpdate = true;
    defIM.instanceMatrix.needsUpdate = true;
    mark(bodyIM); mark(defIM);
    group.add(bodyIM); group.add(defIM);
  }

  // —— ⑥ 室外消火栓(周界外)——
  for (const pt of cfg.outdoor) {
    buildOutdoorHydrant(group, pt, mats);
    outdoorHydrants++;
  }

  // —— ⑦ 标识牌 ——
  if (cfg.labels) {
    for (const p of corners) {
      const labM = makeLabel('消防给水', cfg.mainColor);
      if (labM) { labM.position.set(p.x, mY + 0.7, p.z); group.add(labM); labelCount++; }
      const labS = makeLabel('自动喷淋', cfg.sprinklerColor);
      if (labS) { labS.position.set(p.x, sY + 0.7, p.z); group.add(labS); labelCount++; }
    }
    const labSrc = makeLabel('消防水池·泵房', cfg.labelColor);
    if (labSrc) { labSrc.position.set(cfg.source.x, sY + 1.0, cfg.source.z); group.add(labSrc); labelCount++; }
    for (const pt of cfg.outdoor) {
      const labO = makeLabel('室外消火栓', cfg.labelColor);
      if (labO) { labO.position.set(pt.x, 1.5, pt.z); group.add(labO); labelCount++; }
    }
  }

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
      mainSegments: mainSeg, hydrantDrops, sprinklerMains, sprinklerBranches,
      sprinklerHeads: headN, outdoorHydrants, stationParts,
      valves: valveCount, hangers: hangerCount, labels: labelCount, enabled,
    },
  };
}
