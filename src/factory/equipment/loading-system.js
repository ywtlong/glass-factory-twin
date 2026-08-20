// 原片上片系统(T-007):切割线上片配套 —— A 型原片架 + 上片台 + 吸盘机械手
// 组成:① A 型原片架(双 A 端架 + 连梁 + 斜靠玻璃垛 + 托垫);
//      ② 上片台(辊道台面 + 台架支腿 + 定位挡块 + 待喂玻璃堆垛);
//      ③ 吸盘机械手(立柱 + 悬臂 + 真空吸盘阵列 2×3 + 吸盘软管)。
// 去品牌化:参考行业主流"真空吸盘自动上片机"形态,不含任何品牌标识。
// 关节(供 T-038 取片动画 / T-035 骨骼封装复用):joints.armPivot 绕 Y 摆动、
//      joints.flip 绕 X 翻转(吸盘架在架↔台间俯仰取放)。
import * as THREE from 'three';
import { LOADING } from '../../config/equipment-config.js';

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const l = LOADING;
  return {
    frame: new THREE.MeshStandardMaterial({ color: l.rack.frame, metalness: 0.65, roughness: 0.4 }),
    table: new THREE.MeshStandardMaterial({ color: l.table.frame, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: l.table.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: l.table.roller, roughness: 0.85 }),
    cushion: new THREE.MeshStandardMaterial({ color: l.rack.cushion, roughness: 0.9 }),
    hose: new THREE.MeshStandardMaterial({ color: l.manipulator.hose, metalness: 0.5, roughness: 0.5 }),
    // 玻璃:与切割机台面原片同款(半透明 + 双面,厚度感)
    glass: new THREE.MeshStandardMaterial({
      color: l.rack.glass,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① A 型原片架(双 A 端架 + 连梁 + 斜靠玻璃垛) ----------
function addRack(group, mats) {
  const r = LOADING.rack;
  const g = new THREE.Group();
  g.name = 'A 型原片架';

  // 双 A 端架(前/后,沿 Z):两条斜腿 + 顶梁,从侧面看呈"A"形
  const foot = r.depth / 2 - 0.075; // 单脚水平开档(顶梁投影在脚中点上方)
  const apexY = r.h - 0.08; // 斜腿顶点高度(顶梁底)
  const phi = Math.atan2(foot, apexY); // 斜腿与垂直线的夹角
  const legLen = Math.hypot(foot, apexY); // 斜腿长度
  for (const s of [-1, 1]) {
    // 顶梁(连接两斜腿顶端)
    const topBar = mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), mats.frame);
    topBar.position.set(0, r.h, s * (r.w / 2 - 0.06));
    g.add(topBar);
    // 前斜腿(顶端向 -X 收拢至顶梁;rotation.z=+φ 使箱体顶端移向 -X)
    const front = mesh(new THREE.BoxGeometry(0.09, legLen, 0.09), mats.frame);
    front.position.set(foot / 2, apexY / 2, s * (r.w / 2 - 0.06));
    front.rotation.z = phi;
    g.add(front);
    // 后斜腿(对称,顶端移向 +X)
    const back = mesh(new THREE.BoxGeometry(0.09, legLen, 0.09), mats.frame);
    back.position.set(-foot / 2, apexY / 2, s * (r.w / 2 - 0.06));
    back.rotation.z = -phi;
    g.add(back);
  }

  // 底部纵梁 ×2(沿 Z,稳固端架)
  for (const s of [-1, 1]) {
    const baseBeam = mesh(new THREE.BoxGeometry(0.08, 0.08, r.w - 0.1), mats.frame);
    baseBeam.position.set(s * foot * 0.82, 0.06, 0);
    g.add(baseBeam);
  }

  // 玻璃托放连梁(沿 Z):底部前托梁(玻璃下缘)+ 上部后靠梁(玻璃上缘靠放)
  const frontBar = mesh(new THREE.BoxGeometry(0.07, 0.07, r.w - 0.1), mats.frame);
  frontBar.position.set(0.42, 0.32, 0);
  g.add(frontBar);
  const upperBar = mesh(new THREE.BoxGeometry(0.07, 0.07, r.w - 0.1), mats.frame);
  upperBar.position.set(-0.1, 1.88, 0);
  g.add(upperBar);

  // 橡胶/木质托垫(玻璃接触处,防划伤):前托梁顶面 + 后靠梁前立面
  const padFront = mesh(new THREE.BoxGeometry(0.03, 0.05, r.w - 0.18), mats.cushion);
  padFront.position.set(0.42, 0.345, 0);
  g.add(padFront);
  const padBack = mesh(new THREE.BoxGeometry(0.05, 0.03, r.w - 0.18), mats.cushion);
  padBack.position.set(-0.065, 1.88, 0);
  g.add(padBack);

  // 斜靠玻璃垛(8 片,逐片外移 + 透明度渐变,营造原片堆垛层次感)
  // 玻璃下缘落在前托梁,上缘靠向后靠梁 —— 绕 Z 转 +lean 使顶端移向 -X
  const sheetH = 1.65;
  const sheetW = r.w - 0.35;
  const sinL = Math.sin(r.lean);
  const cosL = Math.cos(r.lean);
  for (let i = 0; i < r.count; i++) {
    const bottomX = 0.4 + i * 0.02;
    const bottomY = 0.3 + i * 0.012;
    const mat = mats.glass.clone();
    mat.opacity = 0.42 + (i % 3) * 0.05;
    const sheet = mesh(new THREE.BoxGeometry(0.01, sheetH, sheetW), mat);
    sheet.position.set(bottomX - (sinL * sheetH) / 2, bottomY + (cosL * sheetH) / 2, 0);
    sheet.rotation.z = r.lean;
    g.add(sheet);
  }

  g.position.set(r.x, 0, 0);
  group.add(g);
}

// ---------- ② 上片台(辊道台面 + 支腿 + 定位挡块 + 待喂玻璃堆垛) ----------
function addTable(group, mats) {
  const t = LOADING.table;
  const g = new THREE.Group();
  g.name = '上片台';

  // 台面框架(顶面 = topY,与切割机台面等高)
  const top = mesh(new THREE.BoxGeometry(t.len, 0.1, t.wid), mats.table, { receiveShadow: true });
  top.position.y = t.topY - 0.05;
  g.add(top);

  // 辊道(沿 Z 的辊子沿 X 排布 —— 玻璃沿 X 方向喂入切割机)
  const nRoller = Math.floor(t.len / 0.22);
  for (let i = 0; i <= nRoller; i++) {
    const roller = mesh(new THREE.CylinderGeometry(0.045, 0.045, t.wid - 0.3, 12), mats.roller);
    roller.rotation.x = Math.PI / 2; // 圆柱轴沿 Z
    roller.position.set(-t.len / 2 + i * (t.len / nRoller), t.topY + 0.035, 0);
    g.add(roller);
  }

  // 台架支腿 ×4
  const legH = t.topY - 0.1;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.12, legH, 0.12), mats.leg);
    leg.position.set(sx * (t.len / 2 - 0.25), legH / 2, sz * (t.wid / 2 - 0.25));
    g.add(leg);
  }

  // 定位挡块 ×2(北侧边缘,玻璃靠齐基准)
  for (const ex of [-0.35, 0.35]) {
    const stopper = mesh(new THREE.BoxGeometry(0.05, 0.09, 0.05), mats.table);
    stopper.position.set(ex, t.topY + 0.08, -t.wid / 2 + 0.06);
    g.add(stopper);
  }

  // 台上待喂玻璃堆垛(东侧,准备喂入切割机;置于辊顶之上避免穿插)
  for (let i = 0; i < t.stack; i++) {
    const mat = mats.glass.clone();
    mat.opacity = 0.42 + i * 0.06;
    const sheet = mesh(new THREE.BoxGeometry(1.5, 0.012, 1.15), mat);
    sheet.position.set(t.len / 2 - 0.72, t.topY + 0.09 + i * 0.014, 0);
    g.add(sheet);
  }

  group.add(g);
}

// ---------- ③ 吸盘机械手(立柱 + 悬臂 + 真空吸盘阵列 2×3) ----------
function addManipulator(group, mats) {
  const m = LOADING.manipulator;
  const g = new THREE.Group();
  g.name = '吸盘机械手';

  // 立柱底座 + 立柱(线体南侧)
  const base = mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), mats.table);
  base.position.y = 0.06;
  g.add(base);
  const col = mesh(new THREE.BoxGeometry(0.28, m.colH, 0.28), mats.frame);
  col.position.y = m.colH / 2;
  g.add(col);

  // 顶部回转支承(圆柱转台,悬臂摆动支点)
  const turntable = mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 12), mats.table);
  turntable.position.y = m.colH + 0.02;
  g.add(turntable);

  // 悬臂摆动关节(绕 Y;悬臂沿 Z 向线体方向伸出)
  const armPivot = new THREE.Group();
  armPivot.name = '悬臂(沿 Y 摆动)';
  armPivot.position.y = m.colH + 0.09;
  g.add(armPivot);

  const arm = mesh(new THREE.BoxGeometry(0.16, m.armH, m.armLen), mats.table);
  arm.position.z = -m.armLen / 2;
  armPivot.add(arm);

  // 悬臂下斜撑(桁架感,提升结构可信度)
  const brace = mesh(new THREE.BoxGeometry(0.08, 0.1, m.armLen * 0.7), mats.frame);
  brace.position.set(0.08, -m.armH / 2 - 0.06, -m.armLen * 0.62);
  armPivot.add(brace);

  // 吸盘架翻转关节(绕 X 俯仰,位于悬臂末端下方)
  const flip = new THREE.Group();
  flip.name = '吸盘架(沿 X 翻转)';
  flip.position.set(0, -m.armH / 2, -m.armLen);
  armPivot.add(flip);

  // 吸盘架安装板(矩形)
  const board = mesh(new THREE.BoxGeometry(m.frameWid, 0.05, m.frameLen), mats.table);
  board.position.y = -0.03;
  flip.add(board);

  // 真空吸盘阵列 rows×cols(每吸盘:橡胶吸盘 + 唇口)
  const cupMat = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.7 });
  for (let rIdx = 0; rIdx < m.rows; rIdx++) {
    for (let cIdx = 0; cIdx < m.cols; cIdx++) {
      const cx = (cIdx - (m.cols - 1) / 2) * m.gap;
      const cz = (rIdx - (m.rows - 1) / 2) * m.gap;
      const cup = mesh(new THREE.CylinderGeometry(m.cupR, m.cupR, 0.1, 14), cupMat);
      cup.position.set(cx, -0.08, cz);
      flip.add(cup);
      const lip = mesh(new THREE.CylinderGeometry(m.cupR + 0.012, m.cupR + 0.012, 0.03, 14), mats.roller);
      lip.position.set(cx, -0.135, cz);
      flip.add(lip);
    }
  }

  // 真空软管 ×2(立柱→悬臂→吸盘架,示意真空回路)
  const hoseCol = mesh(new THREE.CylinderGeometry(0.02, 0.02, m.colH * 0.8, 8), mats.hose);
  hoseCol.position.set(0.1, m.colH * 0.4, 0.1);
  g.add(hoseCol);
  const hoseArm = mesh(new THREE.CylinderGeometry(0.016, 0.016, m.armLen * 0.9, 8), mats.hose);
  hoseArm.position.set(0.06, -m.armH / 2, -m.armLen * 0.45);
  armPivot.add(hoseArm);

  g.position.set(m.x, 0, m.z);
  group.add(g);
  return { armPivot, flip };
}

// ---------- 入口:构建原片上片系统 ----------
export function createLoadingSystem(scene) {
  const l = LOADING;
  const root = new THREE.Group();
  root.name = '原片上片系统';
  const mats = createMaterials();

  addRack(root, mats);
  addTable(root, mats);
  const joints = addManipulator(root, mats);

  root.position.set(l.pos.x, 0, l.pos.z);
  if (l.pos.ry) root.rotation.y = l.pos.ry;

  scene.add(root);
  return { root, joints }; // joints: { armPivot(绕 Y 摆动), flip(绕 X 翻转) }
}
