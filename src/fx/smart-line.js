// 智能连线(物流流向)可视化层(T-14x,M9-③ 布局连线合理性)
// 说明:真实玻璃深加工"全厂智能化连线"原则(据 yrglass / hxblkj 等智能连线方案)= 玻璃全程
//   不落地、不换架,沿封闭传送轨道连续流转(原片仓储→切割→磨边清洗→钢化→中空/夹胶→成品仓储),
//   AGV 按路线转运玻璃架。本模块把这条"智能连线"以地面层示意网络(连线 + 流向箭头 + 站节点
//   + 中文站名)显式呈现,使"车间设备连接与布局连线"合理性一眼可读、可证(参考智能连线平面图)。
// 设计:
//  ① 纯几何增量(配置 SMARTLINE + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 连线复用已验证净空的 BRIDGES 坐标 + 北/南主干道走廊(零新增路由风险);
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),站名标签用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记 → pick-identify 识别为"智能连线示意"而非孤立漂浮元素。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeSmartLine(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const legs = Array.isArray(o.legs) ? o.legs.filter((l) => Array.isArray(l) && l.length >= 2) : [];
  const nodes = Array.isArray(o.nodes)
    ? o.nodes.filter((n) => n && Number.isFinite(n.x) && Number.isFinite(n.z))
    : [];
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  return {
    enabled: o.enabled !== false,
    y: Number.isFinite(o.y) && o.y >= 0 ? o.y : 0.06,
    color: col(o.color, 0x36c5f0),
    arrowColor: col(o.arrowColor, 0xffb347),
    nodeColor: col(o.nodeColor, 0x123a4a),
    lineRadius: Number.isFinite(o.lineRadius) && o.lineRadius > 0 ? o.lineRadius : 0.07,
    nodeRadius: Number.isFinite(o.nodeRadius) && o.nodeRadius > 0 ? o.nodeRadius : 0.55,
    labelY: Number.isFinite(o.labelY) && o.labelY > 0 ? o.labelY : 1.3,
    labelColor: col(o.labelColor, 0x9fdcff),
    arrowSize: Number.isFinite(o.arrowSize) && o.arrowSize > 0 ? o.arrowSize : 0.5,
    legs,
    nodes,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);

// 单段连线(圆柱,沿 a→b 定向)
function addSeg(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mesh.userData.diagram = true;
  group.add(mesh);
}

// 流向箭头(锥,置于段中点,指向 b)
function addArrow(group, a, b, size, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  if (dir.length() < 1e-4) return;
  const geo = new THREE.ConeGeometry(size * 0.5, size, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  // 箭头是地面流向标记,锥轴沿行进方向水平放置 → 锥底圆盘为竖直圆,
  //   其最低点 = 中心 y - 底半径。原实现中心 y≈cfg.y=0.06,底半径 0.25 → 穿地 -0.19。
  //   抬升中心到「底半径」高度,使锥底圆盘最低点恰落在 y=0 地坪上(不穿地)。
  mesh.position.y = Math.max(mesh.position.y, size * 0.5);
  mesh.userData.diagram = true;
  group.add(mesh);
}

// 站名标签(CanvasTexture → Sprite,始终朝向相机、置顶可读)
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
  ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(2.4, 0.6, 1);
  return sp;
}

// 创建智能连线层(返回 { root, enabled, setEnabled, stats })
export function createSmartLine(scene, rawCfg) {
  const cfg = normalizeSmartLine(rawCfg);
  const group = new THREE.Group();
  group.name = '智能连线层';
  const lineMat = new THREE.MeshBasicMaterial({ color: cfg.color, toneMapped: false });
  const arrowMat = new THREE.MeshBasicMaterial({ color: cfg.arrowColor, toneMapped: false });
  const nodeMat = new THREE.MeshBasicMaterial({ color: cfg.nodeColor, toneMapped: false });
  const v = (p) => new THREE.Vector3(p.x, cfg.y, p.z);

  let segCount = 0, arrowCount = 0, nodeCount = 0;
  for (const leg of cfg.legs) {
    for (let i = 0; i < leg.length - 1; i++) {
      const a = v(leg[i]), b = v(leg[i + 1]);
      addSeg(group, a, b, cfg.lineRadius, lineMat); segCount++;
      addArrow(group, a, b, cfg.arrowSize, arrowMat); arrowCount++;
    }
  }
  for (const n of cfg.nodes) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(cfg.nodeRadius, cfg.nodeRadius, 0.04, 28), nodeMat);
    disc.position.set(n.x, cfg.y + 0.02, n.z);
    disc.userData.diagram = true;
    group.add(disc); nodeCount++;
    const lab = makeLabel(n.name, cfg.labelColor);
    if (lab) {
      lab.position.set(n.x, cfg.y + cfg.labelY, n.z);
      lab.userData.diagram = true;
      group.add(lab);
    }
  }
  group.userData.diagram = true;
  group.userData.diagramTitle = '智能连线(物流流向示意)';
  group.userData.diagramSub = '玻璃深加工全厂智能连线 · 原片→切割→磨边→钢化→中空/夹胶→成品';
  group.visible = cfg.enabled;

  if (scene && typeof scene.add === 'function') scene.add(group);

  let enabled = cfg.enabled;
  return {
    root: group,
    get enabled() { return enabled; },
    setEnabled(t) { enabled = !!t; group.visible = enabled; },
    stats: { legs: cfg.legs.length, segments: segCount, arrows: arrowCount, nodes: nodeCount, enabled },
  };
}
