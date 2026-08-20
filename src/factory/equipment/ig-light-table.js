// 中空线灯检定位台(T-099):立式清洗干燥段与铝框装配台之间的灯检定位段
// 组成:① 台架(不锈钢台面 + 支腿 + 底部横撑,台面高与其他产线等高 topY);
//      ② 灯检背光灯箱(台面西段斜靠立架:乳白面板 + 冷白背光发光 + 不锈钢
//         边框 —— 待检玻璃贴面板透光检查,复刻真实中空线"灯检定位段");
//      ③ 待检玻璃(半透明,贴在灯箱面板上 —— 背光透射检查态);
//      ④ 接料辊道短段(台西侧,承接立式清洗机输出玻璃,辊面与台面等高);
//      ⑤ 电控操作盒(台北侧灯检作业操作位:柜体 + 屏面 + 三色信号灯)。
// 依据:海大 LZX1800P 立式自动中空线"进料段、清洗干燥段、灯检定位段、
//       自动合片板压段、翻转出料段"标准组成 —— 灯检定位是真实标准站序,
//       清洗后玻璃经背光检查(崩边/划伤/水渍/Low-E 膜面核对)后定位装配。
// 去品牌化:参考行业主流灯检台形态(不锈钢台架 + 斜靠背光灯箱 + 辊道 +
//       操作盒),不含品牌标识。
// 关节(供巡检探针复用):joints.panel 灯检背光灯箱 / joints.glass 待检玻璃。
import * as THREE from 'three';
import { IGLIGHT } from '../../config/equipment-config.js';

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const u = IGLIGHT;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.table.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.table.leg, metalness: 0.6, roughness: 0.45 }),
    top: new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.6, roughness: 0.35 }), // 不锈钢台面
    light: new THREE.MeshStandardMaterial({
      color: u.light.color,
      emissive: u.light.emissive,
      emissiveIntensity: u.light.glow,
      metalness: 0.0,
      roughness: 0.6,
    }), // 背光面板(自发光)
    frame: new THREE.MeshStandardMaterial({ color: u.light.frame, metalness: 0.7, roughness: 0.35 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.glass.color,
      transparent: true,
      opacity: 0.35,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }), // 待检玻璃(半透明透光)
    roller: new THREE.MeshStandardMaterial({ color: u.roller.color, metalness: 0.55, roughness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
  };
}

// ---------- ① 台架(不锈钢台面 + 支腿 ×4 + 底部横撑) ----------
function addTable(group, mats) {
  const t = IGLIGHT.table;
  const g = new THREE.Group();
  g.name = '灯检台机身';

  // 台面板(厚 0.05,顶面 = topY)
  const top = mesh(new THREE.BoxGeometry(t.len, 0.05, t.wid), mats.top, { receiveShadow: true });
  top.position.set(0, t.topY - 0.025, 0);
  g.add(top);
  // 台面下沿护板(前后两条,遮支腿内空,增强工业感)
  for (const s of [-1, 1]) {
    const skirt = mesh(new THREE.BoxGeometry(t.len - 0.1, 0.18, 0.03), mats.body);
    skirt.position.set(0, t.topY - 0.13, s * (t.wid / 2 - 0.03));
    g.add(skirt);
  }
  // 支腿 ×4(台面板下至地面)
  const legH = t.topY - 0.05 - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.14, legH, 0.14), mats.leg);
    leg.position.set(sx * (t.len / 2 - 0.45), t.topY - 0.05 - legH / 2, sz * (t.wid / 2 - 0.4));
    g.add(leg);
  }
  // 底部横撑(沿 X 两根,稳固机身)
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(t.len - 0.7, 0.08, 0.08), mats.leg);
    cross.position.set(0, 0.14, s * (t.wid / 2 - 0.5));
    g.add(cross);
  }

  group.add(g);
}

// ---------- ② 灯检背光灯箱(台面西段斜靠立架,背光面板朝参观通道亮) ----------
// 立架立于台面(灯箱绕 X 微倾 tilt 后仰),面板中心高于台面,
// 待检玻璃贴面板 —— 透光检查态。返回 { panel, glass } 供 joints 暴露。
function addLightBox(group, mats) {
  const t = IGLIGHT.table;
  const l = IGLIGHT.light;
  const g = new THREE.Group();
  g.name = '灯检背光灯箱(斜靠立架)';

  // 立架底座(台面西段,承接灯箱下缘)
  const base = mesh(new THREE.BoxGeometry(0.5, 0.14, l.wid + 0.14), mats.frame, { receiveShadow: true });
  base.position.set(l.x, t.topY + 0.07, l.z);
  g.add(base);

  // 灯箱组(绕台面处横轴微倾 tilt:面板自垂直后仰,玻璃可自撑)
  const box = new THREE.Group();
  box.name = '灯箱(绕 X 倾 tilt)';
  box.position.set(l.x, t.topY + 0.14, l.z);
  box.rotation.x = -l.tilt;

  // 背光面板(乳白自发光,朝参观通道)
  const panel = mesh(new THREE.BoxGeometry(l.len, l.t, l.wid), mats.light);
  panel.name = '背光面板(自发光)';
  panel.position.set(0, l.len * 0.32, 0); // 面板本体在立架上方
  box.add(panel);
  // 面板边框(不锈钢包边,四边)
  const edgeW = 0.03;
  const p = panel.position;
  for (const s of [-1, 1]) {
    const e1 = mesh(new THREE.BoxGeometry(l.len + edgeW * 2, l.t + edgeW * 2, edgeW), mats.frame);
    e1.position.set(p.x, p.y, s * (l.wid / 2 + edgeW / 2));
    box.add(e1);
    const e2 = mesh(new THREE.BoxGeometry(edgeW, l.t + edgeW * 2, l.wid + edgeW * 2), mats.frame);
    e2.position.set(s * (l.len / 2 + edgeW / 2), p.y, p.z);
    box.add(e2);
  }
  // 灯箱背部支撑条 ×2(斜撑立架 → 面板背面,示意支撑结构)
  for (const s of [-1, 1]) {
    const strut = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.55), mats.frame);
    strut.position.set(-0.18, 0.5, s * 0.3);
    box.add(strut);
  }

  // 待检玻璃(贴面板正面,半透明 —— 背光透射检查态)
  const gl = IGLIGHT.glass;
  const sheet = mesh(new THREE.BoxGeometry(gl.len, gl.h, gl.t), mats.glass);
  sheet.name = '灯检待检玻璃';
  sheet.position.set(0, p.y, l.wid / 2 + gl.t / 2 + 0.01); // 贴面板正面
  box.add(sheet);

  g.add(box);
  group.add(g);
  return { panel, glass: sheet };
}

// ---------- ③ 接料辊道短段(台西侧,承接清洗机输出玻璃) ----------
function addRoller(group, mats) {
  const t = IGLIGHT.table;
  const r = IGLIGHT.roller;
  const g = new THREE.Group();
  g.name = '接料辊道短段';

  // 侧板 ×2(沿 X,支撑辊轴)
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(r.len, 0.22, 0.05), mats.body, { receiveShadow: true });
    side.position.set(-t.len / 2 - r.len / 2 + 0.15, t.topY - 0.11, s * (r.wid / 2 - 0.03));
    g.add(side);
  }
  // 辊筒 ×n(轴沿 Z,承载玻璃下缘滚动)
  for (let i = 0; i < r.n; i++) {
    const roller = mesh(new THREE.CylinderGeometry(r.r, r.r, r.wid, 12), mats.roller);
    roller.rotation.x = Math.PI / 2; // 轴沿 Z
    roller.position.set(-t.len / 2 - r.len / 2 + 0.15 + (i + 0.5) * (r.len / r.n), t.topY + r.r - 0.02, 0);
    g.add(roller);
  }

  group.add(g);
}

// ---------- ④ 电控操作盒(台北侧,灯检作业操作位) ----------
function addCabinet(group, mats) {
  const c = IGLIGHT.cabinet;
  const g = new THREE.Group();
  g.name = '电控操作盒';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.02, 0.2, 0.26), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.68, c.z); // 屏面朝东(台侧操作位)
  g.add(screen);

  // 三色信号灯(绿/黄/红,柜顶竖排)
  c.tower.forEach((color, i) => {
    const lamp = mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }),
    );
    lamp.position.set(c.x, c.h + 0.09 + i * 0.08, c.z);
    g.add(lamp);
  });

  group.add(g);
}

// ---------- 入口:构建中空线灯检定位台 ----------
export function createIgLightTable(scene) {
  const d = IGLIGHT;
  const root = new THREE.Group();
  root.name = '中空线灯检台';
  const mats = createMaterials();

  addTable(root, mats);
  const { panel, glass } = addLightBox(root, mats);
  addRoller(root, mats);
  addCabinet(root, mats);

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return { root, joints: { panel, glass } }; // panel 灯检背光灯箱 / glass 待检玻璃(贴面板)
}
