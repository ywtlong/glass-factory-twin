// 铝框装配工位(T-015):中空玻璃铝间隔框人工装配
// 组成:① 装配台(不锈钢台面 + 台架 + 支腿,台面与各产线等高 topY=0.92);
//      ② 台上铝间隔框工件(矩形铝条框:外条 + 内条夹空腔 + 四角角码);
//      ③ 立式铝框料架(台西侧,竖放成品铝框 ×3 待用);
//      ④ 工具架(台南侧,手动丁基胶枪 + 胶桶,人工预涂示意);
//      ⑤ 待合片玻璃(台东侧竖靠 1 片:清洗干燥后等待装配)。
// 去品牌化:参考行业主流中空线铝框装配工位形态(水平装配台 + 铝框料架),
//      不含品牌标识。铝框样式同时用于合片压合机(IGPRESS)三层合片工件,
//      供 T-041 合片工艺动画复用。
// 关节:无(人工装配工位,静态展示)。
import * as THREE from 'three';
import { SPACER } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const d = SPACER;
  return {
    top: new THREE.MeshStandardMaterial({ color: d.table.top, metalness: 0.85, roughness: 0.25 }),
    body: new THREE.MeshStandardMaterial({ color: d.table.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.table.leg, metalness: 0.6, roughness: 0.45 }),
    alu: new THREE.MeshStandardMaterial({ color: d.frame.color, metalness: 0.9, roughness: 0.3 }),
    corner: new THREE.MeshStandardMaterial({ color: d.frame.corner, metalness: 0.75, roughness: 0.3 }),
    rack: new THREE.MeshStandardMaterial({ color: d.rack.color, metalness: 0.6, roughness: 0.45 }),
    tools: new THREE.MeshStandardMaterial({ color: d.tools.color, metalness: 0.5, roughness: 0.5 }),
    gun: new THREE.MeshStandardMaterial({ color: 0xc8d2dc, metalness: 0.6, roughness: 0.4 }),
    drum: new THREE.MeshStandardMaterial({ color: 0x5b6570, metalness: 0.4, roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ② 铝间隔框(矩形铝条框:外条 + 内条夹空腔 + 四角角码) ----------
// 真实中空玻璃铝间隔框:铝合金型材弯折成矩形框,框内装分子筛干燥剂,
// 内外条之间为型材空腔;四角用角码/插角连接。本函数同时被
// 合片压合机(ig-press.js)用作三层合片工件的中间层(样式同款)。
export function addSpacerFrame(parent, mats, cfg, x, y, z, ry = 0) {
  const f = cfg;
  const g = new THREE.Group();
  g.name = '铝间隔框';
  const bar = f.bar; // 铝条截面宽
  const halfL = f.len / 2;
  const halfW = f.wid / 2;

  // 外条(框外缘一圈,4 根)
  const longOuter = mesh(new THREE.BoxGeometry(f.len, f.h, bar), mats.alu, { castShadow: false });
  longOuter.position.set(0, 0, -halfW + bar / 2);
  g.add(longOuter);
  const longOuter2 = longOuter.clone();
  longOuter2.position.z = halfW - bar / 2;
  g.add(longOuter2);
  const shortOuter = mesh(new THREE.BoxGeometry(bar, f.h, f.wid), mats.alu, { castShadow: false });
  shortOuter.position.set(-halfL + bar / 2, 0, 0);
  g.add(shortOuter);
  const shortOuter2 = shortOuter.clone();
  shortOuter2.position.x = halfL - bar / 2;
  g.add(shortOuter2);

  // 内条(紧贴外条内侧,与外条之间形成型材空腔,4 根)
  const longInner = mesh(new THREE.BoxGeometry(f.len - bar * 2, f.h, bar * 0.6), mats.alu, { castShadow: false });
  longInner.position.set(0, 0, -halfW + bar * 1.7);
  g.add(longInner);
  const longInner2 = longInner.clone();
  longInner2.position.z = halfW - bar * 1.7;
  g.add(longInner2);
  const shortInner = mesh(new THREE.BoxGeometry(bar * 0.6, f.h, f.wid - bar * 2), mats.alu, { castShadow: false });
  shortInner.position.set(-halfL + bar * 1.7, 0, 0);
  g.add(shortInner);
  const shortInner2 = shortInner.clone();
  shortInner2.position.x = halfL - bar * 1.7;
  g.add(shortInner2);

  // 四角角码(不锈钢小方块,连接外条)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = mesh(new THREE.BoxGeometry(bar, f.h, bar), mats.corner, { castShadow: false });
      corner.position.set(sx * (halfL - bar / 2), 0, sz * (halfW - bar / 2));
      g.add(corner);
    }
  }

  g.position.set(x, y, z);
  if (ry) g.rotation.y = ry;
  parent.add(g);
  return g;
}

// ---------- ① 装配台(不锈钢台面 + 台架 + 支腿) ----------
function addTable(group, mats) {
  const t = SPACER.table;
  const g = new THREE.Group();
  g.name = '铝框装配台';

  // 不锈钢台面(顶面 = topY)
  const top = mesh(new THREE.BoxGeometry(t.len, 0.08, t.wid), mats.top, { receiveShadow: true });
  top.position.set(0, t.topY - 0.04, 0);
  g.add(top);

  // 台架(两侧长侧板沿 X + 端板)+ 支腿 ×4
  const side = mesh(new THREE.BoxGeometry(t.len, 0.12, 0.06), mats.body);
  side.position.set(0, t.topY - 0.14, -(t.wid / 2 - 0.03));
  g.add(side);
  const side2 = side.clone();
  side2.position.z = t.wid / 2 - 0.03;
  g.add(side2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, t.topY - 0.2, 0.1), mats.leg);
      leg.position.set(sx * (t.len / 2 - 0.25), (t.topY - 0.2) / 2, sz * (t.wid / 2 - 0.25));
      g.add(leg);
    }
  }

  group.add(g);
}

// ---------- ③ 立式铝框料架(台西侧,竖放成品铝框 ×3) ----------
function addRack(group, mats) {
  const r = SPACER.rack;
  const f = SPACER.frame;
  const g = new THREE.Group();
  g.name = '铝框料架';

  // 架体:两根立柱 + 顶梁 + 底梁
  const post = mesh(new THREE.BoxGeometry(0.06, r.h, 0.06), mats.rack);
  post.position.set(-r.w / 2 + 0.05, r.h / 2, 0);
  g.add(post);
  const post2 = post.clone();
  post2.position.x = r.w / 2 - 0.05;
  g.add(post2);
  const topBeam = mesh(new THREE.BoxGeometry(r.w, 0.06, 0.06), mats.rack);
  topBeam.position.set(0, r.h - 0.03, 0);
  g.add(topBeam);
  const botBeam = mesh(new THREE.BoxGeometry(r.w, 0.08, 0.08), mats.rack);
  botBeam.position.set(0, 0.04, 0);
  g.add(botBeam);

  // 竖放成品铝框 ×count(扁矩形框体,银色薄片示意,轻靠架内)
  for (let i = 0; i < r.count; i++) {
    const frame = mesh(new THREE.BoxGeometry(f.len, f.h, f.wid), mats.alu, { castShadow: false });
    frame.position.set(-r.w / 2 + 0.3 + i * 0.2, r.h * 0.42, 0);
    g.add(frame);
  }

  g.position.set(r.x, 0, r.z);
  group.add(g);
}

// ---------- ④ 工具架(台南侧:手动丁基胶枪 + 胶桶) ----------
function addTools(group, mats) {
  const t = SPACER.tools;
  const g = new THREE.Group();
  g.name = '装配工具架';

  // 工具架(小立柱 + 台板)
  const post = mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), mats.tools);
  post.position.set(0, 0.25, 0);
  g.add(post);
  const board = mesh(new THREE.BoxGeometry(0.4, 0.03, 0.28), mats.tools);
  board.position.set(0, 0.52, 0);
  g.add(board);

  // 手动丁基胶枪(枪筒 + 扳机座,示意)
  const gunBody = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), mats.gun, { castShadow: false });
  gunBody.rotation.z = Math.PI / 2;
  gunBody.position.set(-0.06, 0.58, 0);
  g.add(gunBody);
  const gunNozzle = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), mats.gun, { castShadow: false });
  gunNozzle.rotation.z = Math.PI / 2;
  gunNozzle.position.set(-0.25, 0.58, 0);
  g.add(gunNozzle);

  // 丁基胶桶(矮圆柱)
  const drum = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 12), mats.drum, { castShadow: false });
  drum.position.set(0.12, 0.07, 0);
  g.add(drum);

  g.position.set(t.x, 0, t.z);
  group.add(g);
}

// ---------- ⑤ 待合片玻璃(台东侧竖靠 1 片,等待装配) ----------
function addGlass(group, mats) {
  const gl = SPACER.glass;
  const g = new THREE.Group();
  g.name = '待合片玻璃(竖靠)';

  const sheet = mesh(new THREE.BoxGeometry(gl.len, gl.h, gl.t), mats.glass);
  sheet.position.set(0, gl.h / 2 + 0.1, 0);
  g.add(sheet);
  // 靠放支点(地面小垫块)
  const pad = mesh(new THREE.BoxGeometry(0.3, 0.06, 0.2), mats.leg, { castShadow: false });
  pad.position.set(0, 0.03, 0);
  g.add(pad);

  g.position.set(gl.x, 0, 0);
  g.rotation.y = -0.18; // 微斜靠放(面向台侧)
  group.add(g);
}

// ---------- 入口:构建铝框装配工位 ----------
export function createSpacerStation(scene) {
  const d = SPACER;
  const root = new THREE.Group();
  root.name = '铝框装配工位';
  const mats = createMaterials();

  addTable(root, mats);
  addSpacerFrame(root, mats, d.frame, 0, d.table.topY + d.frame.h / 2, 0); // 台上铝框工件
  addRack(root, mats);
  addTools(root, mats);
  addGlass(root, mats);

  // S3 建模真实性:操作侧附件(真实铝框装配工位 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台体南侧(相对坐标,见 SPACER.operator)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '铝框装配工位', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '铝框装配工位', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return {
    root,
    joints: {}, // 人工装配工位:无运动关节(T-041 合片动画将复用 addSpacerFrame)
  };
}
