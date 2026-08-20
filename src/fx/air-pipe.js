// 压缩空气管网(车间集中供气)可视化层(T-175 质量巡检 · 介质/能源/servicing 系统普查)
// 说明:真实玻璃深加工厂压缩空气系统 = 空压站(空压机+储气罐+干燥机+过滤器,T-174 已补齐)
//   → 车间架空环形管网(浅蓝标识,沿厂房立柱/墙面,高度≥2.5m)→ 支管落点接各气动设备
//   (截止阀可控,末端接气动元件)。据 Web 搜索(压缩空气管道安装规范 / 车间管网布局方案):
//   大中型工厂优先采用"环形管网"(双向供气、压力稳定、检修不停产);管道沿立柱/墙面架空
//   安装高度≥2.5m,避开行车/叉车;支管末端装截止阀便于单机检修;管道设坡度并设疏水点
//   排放冷凝水。本模块把这条"供气连线"以架空环形示意网络(主管+支管落点+截止阀+吊架+
//   压缩空气标识+疏水点)显式呈现,使"车间设备连接与布局连线"合理性(能源介质维度)一眼
//   可读、可证,与 T-14x 物流流向层(玻璃流转)互补。
// 设计:
//  ① 纯几何增量(配置 AIRPIPE + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 架空环形管网(矩形四边主管)沿厂房四周净空,零新增路由风险;
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记 → pick-identify 识别为"压缩空气管网(示意)"而非漂浮。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeAirPipe(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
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
  return {
    enabled: o.enabled !== false,
    y: Number.isFinite(o.y) && o.y >= 2.5 ? o.y : 3.4,      // 架空高度(规范≥2.5m)
    color: col(o.color, 0x2f8fd0),                          // 压缩空气管道标识浅蓝(行业规范)
    valveColor: col(o.valveColor, 0xc23a2f),                // 截止阀手轮红(设备识别)
    labelColor: col(o.labelColor, 0x9fd8ff),
    ringRadius: Number.isFinite(o.ringRadius) && o.ringRadius > 0 ? o.ringRadius : 0.06,
    dropRadius: Number.isFinite(o.dropRadius) && o.dropRadius > 0 ? o.dropRadius : 0.05,
    hangerEvery: Number.isFinite(o.hangerEvery) && o.hangerEvery > 0 ? o.hangerEvery : 14,
    source: o.source && Number.isFinite(o.source.x) && Number.isFinite(o.source.z)
      ? { x: o.source.x, z: o.source.z } : { x: -49, z: 10 }, // 接自压缩空气站出厂口
    ring, drops,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '压缩空气管网(示意)';
const SUB = '车间集中供气 · 空压站→架空环形管网→气动设备(截止阀可控)';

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

// 通用构件标记(阀体/手轮/接头/吊架/疏水碗 等)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 创建压缩空气管网层(返回 { root, enabled, setEnabled, stats })
export function createAirPipe(scene, rawCfg) {
  const cfg = normalizeAirPipe(rawCfg);
  const group = new THREE.Group();
  group.name = '压缩空气管网层';
  const pipeMat = new THREE.MeshStandardMaterial({ color: cfg.color, metalness: 0.4, roughness: 0.5 });
  const valveMat = new THREE.MeshStandardMaterial({ color: cfg.valveColor, metalness: 0.3, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  const y = cfg.y;
  const r = cfg.ring;
  const v = (x, yy, z) => new THREE.Vector3(x, yy, z);
  let segCount = 0, dropCount = 0, valveCount = 0, hangerCount = 0, labelCount = 0;

  // —— ① 环形主管(四边)——
  const corners = [
    { x: r.xMin, z: r.zMin }, { x: r.xMax, z: r.zMin },
    { x: r.xMax, z: r.zMax }, { x: r.xMin, z: r.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, y, a.z), v(b.x, y, b.z), cfg.ringRadius, pipeMat);
    segCount++;
  }

  // —— ② 吊架(沿四边,每 hangerEvery 米一组:顶板夹 + 抱箍)——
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
      clamp.position.set(hx, y + 0.12, hz);
      group.add(clamp); hangerCount++;
      const band = mark(new THREE.Mesh(new THREE.TorusGeometry(cfg.ringRadius + 0.03, 0.02, 6, 12), darkMat));
      band.position.set(hx, y, hz);
      band.rotation.x = Math.PI / 2;
      group.add(band); hangerCount++;
    }
  }

  // —— ③ 接自空压站(源点):立管上行 + 水平接入环形管网 ——
  const s = cfg.source;
  addPipe(group, v(s.x, 0.6, s.z), v(s.x, y, s.z), cfg.ringRadius, pipeMat); segCount++;
  const rp = nearestRing(s.x, s.z, r);
  addPipe(group, v(s.x, y, s.z), v(rp.x, y, rp.z), cfg.ringRadius, pipeMat); segCount++;

  // —— ④ 各用气点:支管(水平,环网点→设备上方)+ 落点立管 + 截止阀 + 末端接头 ——
  for (const d of cfg.drops) {
    const rp2 = nearestRing(d.x, d.z, r);
    addPipe(group, v(rp2.x, y, rp2.z), v(d.x, y, d.z), cfg.dropRadius, pipeMat); segCount++;
    addPipe(group, v(d.x, y, d.z), v(d.x, 0.9, d.z), cfg.dropRadius, pipeMat); segCount++;
    dropCount++;
    const valve = mark(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), valveMat));
    valve.position.set(d.x, 0.78, d.z);
    group.add(valve); valveCount++;
    const wheel = mark(new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 14), valveMat));
    wheel.position.set(d.x, 0.9, d.z);
    wheel.rotation.x = Math.PI / 2;
    group.add(wheel); valveCount++;
    const coup = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 8), darkMat));
    coup.position.set(d.x, 0.62, d.z);
    group.add(coup); valveCount++;
  }

  // —— ⑤ 疏水点(冷凝水排放,环网一角):集水碗 + 排水短管(体现 1‰~3‰ 坡度排冷凝水规范)——
  const dx = r.xMin, dz = r.zMin;
  const bowl = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.12, 12), darkMat));
  bowl.position.set(dx + 1.0, 0.1, dz);
  group.add(bowl);
  addPipe(group, v(dx + 1.0, 0.1, dz), v(dx + 1.0, y, dz), 0.03, darkMat); segCount++;

  // —— ⑥ 标识牌("压缩空气",沿环网四角)——
  for (const p of corners) {
    const lab = makeLabel('压缩空气', cfg.labelColor);
    if (lab) {
      lab.position.set(p.x, y + 0.7, p.z);
      lab.userData.diagram = true;
      lab.userData.diagramTitle = TITLE;
      lab.userData.diagramSub = SUB;
      group.add(lab); labelCount++;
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
      ringSegments: 4, segments: segCount, drops: dropCount,
      valves: valveCount, hangers: hangerCount, labels: labelCount, enabled,
    },
  };
}
