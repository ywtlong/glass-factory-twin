// 厂区布局标识层(T-004):将 config/factory-layout.js 中的产线/仓储/AGV 布局参数"可视化"。
// 绘制:区域半透明色带 + 边界线 + 中文铭牌 + 工艺流向箭头 + AGV 主干道标线。
// 作用:① 布局"所见即所得"——改 config 中的坐标/尺寸/颜色即一键调整布局;
//      ② 为 M2(产线设备建模)提供清晰的落位锚点。
// 开关:LAYOUT.showZones=false 可整体隐藏本层(设备建模完成后)。
import * as THREE from 'three';
import {
  LINES,
  WAREHOUSE,
  STOCKYARD,
  FINISHED,
  AGV,
  LAYOUT,
} from '../config/factory-layout.js';

// ---------- 中文铭牌(CanvasTexture + Sprite,始终面向相机) ----------
function createLabel(text, colorHex) {
  const s = LAYOUT.labelSize;
  const px = Math.max(256, Math.round(s * 220));
  const w = px;
  const h = Math.round(px * 0.34);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const c = new THREE.Color(colorHex);
  const rgb = `${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0}`;

  // 深色半透明底 + 圆角
  ctx.fillStyle = 'rgba(8,12,18,0.74)';
  roundRect(ctx, 0, 0, w, h, h * 0.3);
  ctx.fill();
  // 左侧主题色条
  ctx.fillStyle = `rgb(${rgb})`;
  roundRect(ctx, h * 0.22, h * 0.2, h * 0.55, h * 0.6, h * 0.12);
  ctx.fill();
  // 中文文字
  ctx.fillStyle = '#e8eef5';
  ctx.font = `bold ${h * 0.52}px "Microsoft YaHei","PingFang SC",sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, h * 1.05, h * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  sprite.scale.set(s * 3.2, s * 1.08, 1);
  return sprite;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- 区域标识(色带 + 边界 + 铭牌 + 流向箭头) ----------
function addZone(group, def) {
  // 区域平面尺寸(axis='x' 时 length 沿 X;axis='z' 时 length 沿 Z)
  const w = def.axis === 'x' ? def.length : def.width;
  const d = def.axis === 'x' ? def.width : def.length;

  // 半透明色带(贴地微抬,避免 z-fighting)
  const band = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: LAYOUT.zoneOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  band.rotation.x = -Math.PI / 2;
  band.position.set(def.x, 0.02, def.z);
  group.add(band);

  // 区域边界线(细线框)
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.02, d)),
    new THREE.LineBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: 0.55,
    })
  );
  edge.position.set(def.x, 0.028, def.z);
  group.add(edge);

  // 中文铭牌(区域左下角)
  const label = createLabel(def.name, def.color);
  label.position.set(def.x - w / 2 + 2.6, 0.06, def.z - d / 2 + 2.6);
  group.add(label);

  // 工艺流向箭头(沿中线 1/4、1/2、3/4 处)
  addFlowArrows(group, def);
}

function addFlowArrows(group, def) {
  // 箭头图形(默认指向 +X)
  const shape = new THREE.Shape();
  shape.moveTo(1.1, 0);
  shape.lineTo(0, 0.5);
  shape.lineTo(0, 0.18);
  shape.lineTo(-1.1, 0.18);
  shape.lineTo(-1.1, -0.18);
  shape.lineTo(0, -0.18);
  shape.lineTo(0, -0.5);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2); // 平铺到地面
  const mat = new THREE.MeshBasicMaterial({
    color: def.color,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const step = def.length / 4;
  for (let i = 1; i <= 3; i++) {
    const a = new THREE.Mesh(geo, mat);
    const t = -def.length / 2 + step * i; // 沿流向轴的位置
    a.position.set(
      def.axis === 'x' ? def.x + t : def.x,
      0.03,
      def.axis === 'z' ? def.z + t : def.z
    );
    if (def.axis === 'z') a.rotation.y = Math.PI / 2; // 指向 +Z
    group.add(a);
  }
}

// ---------- AGV 主干道(双实线 + 中心虚线) ----------
function addLanes(group) {
  const solid = new THREE.LineBasicMaterial({
    color: AGV.laneColor,
    transparent: true,
    opacity: 0.45,
  });
  const dash = new THREE.LineDashedMaterial({
    color: AGV.laneColor,
    transparent: true,
    opacity: 0.3,
    dashSize: 1.5,
    gapSize: 1.2,
  });
  for (const ln of AGV.lanes) {
    const dx = ln.x2 - ln.x1;
    const dz = ln.z2 - ln.z1;
    const len = Math.hypot(dx, dz) || 1;
    // 垂直方向的单位向量(车道双线偏移方向)
    const nx = -dz / len;
    const nz = dx / len;
    for (const s of [-1, 1]) {
      const pts = [
        new THREE.Vector3(ln.x1 + nx * AGV.halfWidth * s, 0.026, ln.z1 + nz * AGV.halfWidth * s),
        new THREE.Vector3(ln.x2 + nx * AGV.halfWidth * s, 0.026, ln.z2 + nz * AGV.halfWidth * s),
      ];
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), solid));
    }
    // 中心虚线
    const center = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(ln.x1, 0.026, ln.z1),
        new THREE.Vector3(ln.x2, 0.026, ln.z2),
      ]),
      dash
    );
    center.computeLineDistances();
    group.add(center);
  }
}

// ---------- 入口:构建厂区布局标识层 ----------
export function createLayoutZones(scene) {
  const group = new THREE.Group();
  group.name = '厂区布局标识层';
  if (!LAYOUT.showZones) return group; // 一键隐藏(M2 建模完成后)

  for (const ln of LINES) addZone(group, ln);
  addZone(group, WAREHOUSE);
  addZone(group, STOCKYARD);
  addZone(group, FINISHED);
  addLanes(group);

  scene.add(group);
  return group;
}
