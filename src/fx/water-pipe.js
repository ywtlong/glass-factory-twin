// 给排水管网(车间集中供排水)可视化层(T-177 质量巡检 · 介质/能源/servicing 系统普查)
// 说明:真实玻璃深加工厂为典型"湿法作业"厂 —— 磨边机冷却水、清洗机冲洗水均为耗水大户,
//  且按环保要求须"闭式循环":废水经三级沉淀池(WATERPLANT,T-109 环评强制项)沉淀过滤后
//  由循环水泵房加压回送设备,构成一个"给水→设备→回水→沉淀→再给水"的闭式水循环。
//  本模块把这条"供排水连线"以架空双环网(给水绿管 + 回水灰管)示意网络显式呈现:
//  ① 给水环(绿)架空 y≈3.2m 自三级沉淀池循环水泵房出厂口引出 → 各清洗/磨边/钻孔设备上方
//     落点;② 回水环(灰)架空 y≈2.8m 自各设备废水出口汇回三级沉淀池(闭式循环);③ 冷却塔
//     (室外 x=64)经外墙外接给/回水管接入,构成完整水系统。与 T-175 压缩空气管网(气)、
//  T-176 动力配电(电)互补,使"车间设备连接与布局连线"合理性(水介质维度)一眼可读、可证,
//  与 T-14x 物流流向层(玻璃流转)三足鼎立。
// 设计:
//  ① 纯几何增量(配置 WATERPIPE + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 架空双环网沿厂房四周净空,零新增路由风险(给水/回水分层互不干扰、且低于气管 3.4/母线 5.0);
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记 → pick-identify 识别为"给排水管网(示意)"而非漂浮。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeWaterPipe(cfg) {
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
    supplyY: Number.isFinite(o.supplyY) && o.supplyY >= 2.5 ? o.supplyY : 3.2, // 给水管架空高度
    drainY: Number.isFinite(o.drainY) && o.drainY >= 2.0 ? o.drainY : 2.8,    // 回水管架空高度(略低分层)
    supplyColor: col(o.supplyColor, 0x2f9f6f), // 给水管道标识绿(行业常用)
    drainColor: col(o.drainColor, 0x5a6470),   // 回水/排水管道钢灰
    valveColor: col(o.valveColor, 0xc23a2f),   // 阀门手轮红(设备识别)
    labelColor: col(o.labelColor, 0x9fe6c8),
    ringRadius: Number.isFinite(o.ringRadius) && o.ringRadius > 0 ? o.ringRadius : 0.06,
    dropRadius: Number.isFinite(o.dropRadius) && o.dropRadius > 0 ? o.dropRadius : 0.05,
    hangerEvery: Number.isFinite(o.hangerEvery) && o.hangerEvery > 0 ? o.hangerEvery : 14,
    source: o.source && Number.isFinite(o.source.x) && Number.isFinite(o.source.z)
      ? { x: o.source.x, z: o.source.z } : { x: -50, z: -20 }, // 接自三级沉淀池循环水泵房
    ring, consumers,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '给排水管网(示意)';
const SUB = '三级沉淀池循环水泵房→架空给水管→清洗/磨边设备→回水管→三级沉淀(闭式循环)';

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

// 通用构件标记(阀体/手轮/接头/吊架/沉淀池接入口 等)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 创建给排水管网层(返回 { root, enabled, setEnabled, stats })
export function createWaterPipe(scene, rawCfg) {
  const cfg = normalizeWaterPipe(rawCfg);
  const group = new THREE.Group();
  group.name = '给排水管网层';
  const supplyMat = new THREE.MeshStandardMaterial({ color: cfg.supplyColor, metalness: 0.3, roughness: 0.55 });
  const drainMat = new THREE.MeshStandardMaterial({ color: cfg.drainColor, metalness: 0.3, roughness: 0.6 });
  const valveMat = new THREE.MeshStandardMaterial({ color: cfg.valveColor, metalness: 0.3, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  const sY = cfg.supplyY, dY = cfg.drainY;
  const r = cfg.ring;
  const v = (x, yy, z) => new THREE.Vector3(x, yy, z);
  let supplySeg = 0, drainSeg = 0, consumerCount = 0, valveCount = 0, hangerCount = 0, labelCount = 0;

  // —— ① 给水环(绿,四边)——
  const corners = [
    { x: r.xMin, z: r.zMin }, { x: r.xMax, z: r.zMin },
    { x: r.xMax, z: r.zMax }, { x: r.xMin, z: r.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, sY, a.z), v(b.x, sY, b.z), cfg.ringRadius, supplyMat);
    supplySeg++;
  }
  // —— ② 回水环(灰,四边)——
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addPipe(group, v(a.x, dY, a.z), v(b.x, dY, b.z), cfg.ringRadius, drainMat);
    drainSeg++;
  }

  // —— ③ 吊架(两环各四边,每 hangerEvery 米一组:顶板夹 + 抱箍)——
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
      for (const yy of [sY, dY]) {
        const clamp = mark(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), darkMat));
        clamp.position.set(hx, yy + 0.12, hz);
        group.add(clamp); hangerCount++;
        const band = mark(new THREE.Mesh(new THREE.TorusGeometry(cfg.ringRadius + 0.03, 0.02, 6, 12), darkMat));
        band.position.set(hx, yy, hz);
        band.rotation.x = Math.PI / 2;
        group.add(band); hangerCount++;
      }
    }
  }

  // —— ④ 源点(三级沉淀池循环水泵房):立管上行 + 分别接入给水环/回水环;回水管在源点汇流 ——
  const s = cfg.source;
  // 源立管(地面→给水高度)
  addPipe(group, v(s.x, 0.6, s.z), v(s.x, sY, s.z), cfg.ringRadius, supplyMat); supplySeg++;
  const srp = nearestRing(s.x, s.z, r);
  // 源→给水环水平接入(绿)
  addPipe(group, v(s.x, sY, s.z), v(srp.x, sY, srp.z), cfg.ringRadius, supplyMat); supplySeg++;
  // 源→回水环水平接入(灰,回水流回沉淀池)
  addPipe(group, v(s.x, dY, s.z), v(srp.x, dY, srp.z), cfg.ringRadius, drainMat); drainSeg++;
  // 源处接入口标记(沉淀池回水接入口)
  const inlet = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 10), valveMat));
  inlet.position.set(s.x, 0.7, s.z);
  group.add(inlet); valveCount++;

  // —— ⑤ 各用水设备:给水支管(环→设备,下行) + 回水支管(设备→环,上行) + 阀门 ——
  for (const c of cfg.consumers) {
    const srp2 = nearestRing(c.x, c.z, r);
    // 给水:环网点→设备上方(水平,绿)+ 下行立管(绿)+ 给水阀
    addPipe(group, v(srp2.x, sY, srp2.z), v(c.x, sY, c.z), cfg.dropRadius, supplyMat); supplySeg++;
    addPipe(group, v(c.x, sY, c.z), v(c.x, 0.85, c.z), cfg.dropRadius, supplyMat); supplySeg++;
    const sValve = mark(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), valveMat));
    sValve.position.set(c.x, 0.73, c.z);
    group.add(sValve); valveCount++;
    // 回水:设备废水出口(高 0.85)→ 环网点(水平,灰)+ 上行立管(灰)+ 回水阀
    addPipe(group, v(c.x, 0.85, c.z), v(c.x, dY, c.z), cfg.dropRadius, drainMat); drainSeg++;
    addPipe(group, v(c.x, dY, c.z), v(srp2.x, dY, srp2.z), cfg.dropRadius, drainMat); drainSeg++;
    const dValve = mark(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), drainMat));
    dValve.position.set(c.x, dY + 0.08, c.z);
    group.add(dValve); valveCount++;
    consumerCount++;
  }

  // —— ⑥ 标识牌("给水"(绿)/"回水"(灰)沿环网四角,源点另标"三级沉淀池循环水泵房")——
  for (const p of corners) {
    const labS = makeLabel('给水', cfg.supplyColor); // 绿
    if (labS) { labS.position.set(p.x, sY + 0.7, p.z); mark(labS); group.add(labS); labelCount++; }
    const labD = makeLabel('回水', cfg.drainColor);   // 灰
    if (labD) { labD.position.set(p.x, dY + 0.7, p.z); mark(labD); group.add(labD); labelCount++; }
  }
  const labSrc = makeLabel('三级沉淀池循环水泵房', cfg.labelColor);
  if (labSrc) { labSrc.position.set(s.x, sY + 1.1, s.z); mark(labSrc); group.add(labSrc); labelCount++; }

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
      supplySegments: supplySeg, drainSegments: drainSeg, consumers: consumerCount,
      valves: valveCount, hangers: hangerCount, labels: labelCount, enabled,
    },
  };
}
