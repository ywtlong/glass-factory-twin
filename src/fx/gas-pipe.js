// 天然气(燃气)管道可视化层(T-178 质量巡检 · 介质/能源/servicing 系统普查)
// 说明:真实玻璃深加工厂的"三大厂级介质"为电·水·气。其中"气"除 T-175 已建的
//   车间压缩空气(气动动力)外,还存在"燃气"(天然气/液化石油气)——钢化炉有"燃气型"
//   加热炉(兰迪 LD-AF 等)以天然气为加热能源,大幅降低对电力的依赖;燃气入厂须经
//   "燃气调压计量间"(调压阀+安全切断阀+过滤器+压力表,百度百科《玻璃窑炉燃气调压
//   系统》)稳压、过滤、计量、安全联锁后,经架空黄色燃气管道(GB 7231 工业管道基本
//   识别色:燃气=黄色)配送至用气设备(主要是钢化炉)。本模块把这条"燃气连线"以架空
//   黄色示意网络(调压计量间→环形主管→钢化炉落点)显式呈现,与 T-175 压缩空气(气)、
//   T-176 动力配电(电)、T-177 给排水(水)互补,使"车间设备连接与布局连线"合理性
//   (燃气介质维度)一眼可读、可证,与 T-14x 物流流向层(玻璃流转)互补。
// 设计:
//  ① 纯几何增量(配置 GASPIPE + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 架空环形管网(矩形四边主管)沿厂房四周净空,零新增路由风险;
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记 → pick-identify 识别为"天然气管道(示意)"而非漂浮。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeGasPipe(cfg) {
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
  const consumers = Array.isArray(o.consumers)
    ? o.consumers.filter((d) => d && Number.isFinite(d.x) && Number.isFinite(d.z))
    : [];
  return {
    enabled: o.enabled !== false,
    y: Number.isFinite(o.y) && o.y > 0 ? o.y : 2.2,          // 架空高度(低于水/气/电,分层互不干扰)
    color: col(o.color, 0xf2c200),                           // 燃气管道标识黄(GB 7231:燃气=黄)
    valveColor: col(o.valveColor, 0xc23a2f),                 // 截止阀手轮红(设备识别)
    labelColor: col(o.labelColor, 0xffe27a),                 // 标识牌文字色(暖黄)
    ringRadius: Number.isFinite(o.ringRadius) && o.ringRadius > 0 ? o.ringRadius : 0.06,
    dropRadius: Number.isFinite(o.dropRadius) && o.dropRadius > 0 ? o.dropRadius : 0.05,
    hangerEvery: Number.isFinite(o.hangerEvery) && o.hangerEvery > 0 ? o.hangerEvery : 14,
    source: o.source && Number.isFinite(o.source.x) && Number.isFinite(o.source.z)
      ? { x: o.source.x, z: o.source.z } : { x: -49, z: -4 }, // 燃气调压计量间(厂西侧墙旁)
    ring, consumers,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '天然气管道(示意)';
const SUB = '燃气调压计量间→架空燃气管道→钢化炉(燃气型加热,截止阀可控)';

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
  const rr = 10, x = 3, y = 3, w = px - 6, h = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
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

// 通用构件标记(阀体/手轮/接头/吊架/调压柜/过滤器/压力表 等)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 燃气调压计量间(源点建筑):调压计量柜 + 安全切断阀 + 过滤器 + 压力表 + 标识牌
//  (半透黄墙壳体 + 内部设备;全部标记 diagram。onPart 回调用于统计构件数)
function addGasStation(group, s, cfg, onPart) {
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xb9a24a, metalness: 0.2, roughness: 0.7,
    transparent: true, opacity: 0.22, side: THREE.DoubleSide,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  const valveMat = new THREE.MeshStandardMaterial({ color: cfg.valveColor, metalness: 0.3, roughness: 0.5 });

  // 半透壳体(厂房外附建小站房,w:3 d:2.4 h:2.4)
  const w = 3, d = 2.4, h = 2.4;
  const shell = mark(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat));
  shell.position.set(s.x, h / 2, s.z);
  group.add(shell); onPart();

  // 屋面压顶线(细盒,读出门头轮廓)
  const cap = mark(new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.12, d + 0.2), darkMat));
  cap.position.set(s.x, h + 0.06, s.z);
  group.add(cap); onPart();

  // 内部:调压计量柜(落地控制柜)
  const cab = mark(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.5), darkMat));
  cab.position.set(s.x - 0.7, 0.65, s.z + 0.6);
  group.add(cab); onPart();

  // 内部:安全切断阀(红色阀体 + 手轮)
  const shut = mark(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), valveMat));
  shut.position.set(s.x, 0.5, s.z + 0.6);
  group.add(shut); onPart();
  const swheel = mark(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 14), valveMat));
  swheel.position.set(s.x, 0.62, s.z + 0.6);
  swheel.rotation.x = Math.PI / 2;
  group.add(swheel); onPart();

  // 内部:过滤器(立式滤筒)
  const filt = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 12), darkMat));
  filt.position.set(s.x + 0.7, 0.45, s.z + 0.6);
  group.add(filt); onPart();
  const fcap = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), darkMat));
  fcap.position.set(s.x + 0.7, 0.9, s.z + 0.6);
  group.add(fcap); onPart();

  // 内部:压力表(短管 + 圆形表盘)
  const gstub = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 8), darkMat));
  gstub.position.set(s.x + 0.2, 1.15, s.z + 0.6);
  group.add(gstub); onPart();
  const gauge = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16), valveMat));
  gauge.rotation.x = Math.PI / 2;
  gauge.position.set(s.x + 0.2, 1.28, s.z + 0.6);
  group.add(gauge); onPart();

  // 标识牌(站房上方,"燃气调压计量间")
  const lab = makeLabel('燃气调压计量间', cfg.labelColor);
  if (lab) {
    lab.position.set(s.x, h + 0.7, s.z);
    lab.userData.diagram = true;
    lab.userData.diagramTitle = TITLE;
    lab.userData.diagramSub = SUB;
    group.add(lab); onPart();
  }
}

// 创建天然气管道可视化层(返回 { root, enabled, setEnabled, stats })
export function createGasPipe(scene, rawCfg) {
  const cfg = normalizeGasPipe(rawCfg);
  const group = new THREE.Group();
  group.name = '天然气管道层';
  const pipeMat = new THREE.MeshStandardMaterial({ color: cfg.color, metalness: 0.5, roughness: 0.45 });
  const valveMat = new THREE.MeshStandardMaterial({ color: cfg.valveColor, metalness: 0.3, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  const y = cfg.y;
  const r = cfg.ring;
  const v = (x, yy, z) => new THREE.Vector3(x, yy, z);
  let segCount = 0, dropCount = 0, valveCount = 0, hangerCount = 0, labelCount = 0, stationParts = 0;

  // —— ① 燃气调压计量间(源点建筑)——
  const s = cfg.source;
  addGasStation(group, s, cfg, () => { stationParts++; });

  // —— ② 环形主管(四边)——
  const corners = [
    { x: r.xMin, z: r.zMin }, { x: r.xMax, z: r.zMin },
    { x: r.xMax, z: r.zMax }, { x: r.xMin, z: r.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, y, a.z), v(b.x, y, b.z), cfg.ringRadius, pipeMat);
    segCount++;
  }

  // —— ③ 吊架(沿四边,每 hangerEvery 米一组:顶板夹 + 抱箍)——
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

  // —— ④ 源点接入:立管上行 + 水平接入环形管网 ——
  addPipe(group, v(s.x, 0.6, s.z), v(s.x, y, s.z), cfg.ringRadius, pipeMat); segCount++;
  const rp = nearestRing(s.x, s.z, r);
  addPipe(group, v(s.x, y, s.z), v(rp.x, y, rp.z), cfg.ringRadius, pipeMat); segCount++;

  // —— ⑤ 用气点(钢化炉):支管 + 落点立管 + 截止阀 + 末端接头 ——
  for (const d of cfg.consumers) {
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

  // —— ⑥ 标识牌("天然气",沿环网四角)——
  for (const p of corners) {
    const lab = makeLabel('天然气', cfg.labelColor);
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
      ringSegments: 4, segments: segCount, consumers: dropCount,
      valves: valveCount, hangers: hangerCount, labels: labelCount,
      stationParts, enabled,
    },
  };
}
