// 原片上片系统(T-007):切割线上片配套 —— A 型原片架 + 上片台 + 吸盘机械手
// 组成:① A 型原片架(双 A 端架 + 连梁 + 斜靠玻璃垛 + 托垫);
//      ② 上片台(辊道台面 + 台架支腿 + 定位挡块 + 待喂玻璃堆垛);
//      ③ 吸盘机械手(立柱 + 悬臂 + 真空吸盘阵列 2×3 + 吸盘软管;
//         MP-19:悬臂尾端补**吸盘臂配重块**[配重臂 + 配重板叠 ×4 + 螺杆/锁紧螺母,
//         平衡悬臂自重力矩],立柱西侧地面补**真空罐**(真空缓冲罐:切向进气口 + 顶部
//         抽气口 + 罐顶真空压力表 + 下部排污阀);溯源 §3.2#19)。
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
    // MP-19:真空罐(罐体不锈钢/封头深钢灰/支腿/警示环/真空压力表)与配重件(螺杆)
    vacBody: new THREE.MeshStandardMaterial({ color: l.manipulator.vacTank.color, metalness: 0.75, roughness: 0.32 }),
    vacCap: new THREE.MeshStandardMaterial({ color: l.manipulator.vacTank.cap, metalness: 0.6, roughness: 0.45 }),
    vacLeg: new THREE.MeshStandardMaterial({ color: l.manipulator.vacTank.leg, metalness: 0.5, roughness: 0.5 }),
    vacBand: new THREE.MeshStandardMaterial({ color: l.manipulator.vacTank.band, metalness: 0.35, roughness: 0.5 }),
    vacRod: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.3 }),
    vacGauge: new THREE.MeshBasicMaterial({ color: 0xe8eef2 }), // 表盘(白面)
    cwtRod: new THREE.MeshStandardMaterial({ color: l.manipulator.cwt.rod, metalness: 0.75, roughness: 0.3 }),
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

  // MP-19:吸盘臂配重块(悬臂尾端反向配重,平衡悬臂自重力矩)
  const cwt = addCounterweight(armPivot, mats, m);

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
  // MP-19:真空罐(真空缓冲罐,立柱西侧地面)
  const vacTank = addVacTank(g, mats, m);
  return { armPivot, flip, vacTank, cwt };
}

// ---------- 真空罐 / 真空缓冲罐(MP-19,U-13 溯源 §3.2#19,台账 docs/modeling-provenance.md) ----------
// 官方依据:神威气动《真空系统与真空吸盘》"完整的真空系统 = 真空发生装置(泵/发生器)
//   + 真空执行元件(吸盘)+ 检测控制元件(真空开关/电磁阀/过滤器)+ **辅助元件:真空罐
//   —— 储存真空能量,提高系统响应速度,在突发泄漏时提供缓冲**";明曜机械/化工仪器网
//   《真空缓冲罐的作用》"**稳定真空度、缓冲压力波动**;**气液/气固分离**(重力沉降、
//   挡板滤网,保护真空泵);**防止倒吸**;结构上**进气口设在侧面切线方向、抽气口在罐
//   上部、液体从下部排出**,罐顶加真空压力表接控制柜";上片机侧参数印证(中玻网/阿仪网/
//   晶菱)"真空系统采用品牌真空泵,真空压力 -70~-90kPa"。
// 形态:立式罐体 + 上下封头 + 支腿 ×3 + 侧面切向进气口 + 顶部抽气口 + 罐顶真空压力表
//   + 下部排污阀(带手轮)+ 罐→立柱真空管路。
function addVacTank(group, mats, m) {
  const v = m.vacTank;
  const g = new THREE.Group();
  g.name = '真空罐(缓冲罐)';

  // 罐体(直筒)+ 上下封头
  const bodyY = v.legH + v.capH + v.h / 2;
  const body = mesh(new THREE.CylinderGeometry(v.r, v.r, v.h, 18), mats.vacBody);
  body.position.set(v.x, bodyY, v.z);
  g.add(body);
  for (const sy of [-1, 1]) {
    const cap = mesh(new THREE.CylinderGeometry(v.r * (sy > 0 ? 0.62 : 1), v.r, v.capH, 18), mats.vacCap);
    cap.position.set(v.x, bodyY + sy * (v.h / 2 + v.capH / 2), v.z);
    g.add(cap);
  }
  // 支腿 ×3(均布)
  for (let i = 0; i < v.legN; i++) {
    const a = (i / v.legN) * Math.PI * 2 + 0.4;
    const leg = mesh(new THREE.CylinderGeometry(v.legR, v.legR, v.legH, 8), mats.vacLeg);
    leg.position.set(v.x + Math.cos(a) * v.r * 0.66, v.legH / 2, v.z + Math.sin(a) * v.r * 0.66);
    g.add(leg);
  }
  // 罐体警示环(目视化)
  const band = mesh(new THREE.TorusGeometry(v.r + 0.004, 0.012, 6, 22), mats.vacBand, { castShadow: false });
  band.rotation.x = Math.PI / 2;
  band.position.set(v.x, bodyY - v.h * 0.18, v.z);
  g.add(band);

  // 侧面切向进气口(自真空泵/吸盘回路切向进罐 —— 官方"进气口设在侧面切线方向")
  const inlet = mesh(new THREE.CylinderGeometry(v.inletR, v.inletR, 0.24, 10), mats.vacCap);
  inlet.rotation.z = Math.PI / 2;
  inlet.rotation.y = 0.5; // 切向偏转
  inlet.position.set(v.x - v.r - 0.1, bodyY - v.h * 0.22, v.z + 0.07);
  g.add(inlet);
  // 顶部抽气口(接真空泵)
  const outlet = mesh(new THREE.CylinderGeometry(v.outletR, v.outletR, 0.16, 10), mats.vacCap);
  outlet.position.set(v.x, bodyY + v.h / 2 + v.capH + 0.08, v.z);
  g.add(outlet);
  // 罐顶真空压力表(表盘 + 短管;官方"罐顶加真空压力表接控制柜")
  const gTube = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), mats.vacRod);
  gTube.position.set(v.x + 0.09, bodyY + v.h / 2 + v.capH + 0.05, v.z);
  g.add(gTube);
  const gaugeFace = mesh(new THREE.CylinderGeometry(v.gaugeR, v.gaugeR, v.gaugeT, 16), mats.vacGauge, { castShadow: false });
  gaugeFace.position.set(v.x + 0.09, bodyY + v.h / 2 + v.capH + 0.11, v.z);
  g.add(gaugeFace);
  const gaugeRing = mesh(new THREE.TorusGeometry(v.gaugeR, 0.008, 6, 18), mats.vacRod, { castShadow: false });
  gaugeRing.position.set(v.x + 0.09, bodyY + v.h / 2 + v.capH + 0.11, v.z);
  g.add(gaugeRing);
  // 下部排污阀(短管 + 手轮;官方"液体从下部排出")
  const drain = mesh(new THREE.CylinderGeometry(v.drainR, v.drainR, 0.1, 8), mats.vacCap);
  drain.position.set(v.x, v.legH + 0.02, v.z);
  g.add(drain);
  const wheel = mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 14), mats.vacRod, { castShadow: false });
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(v.x + 0.06, v.legH + 0.02, v.z);
  g.add(wheel);
  // 罐 → 立柱真空管路
  const pipe = mesh(new THREE.CylinderGeometry(v.pipeR, v.pipeR, 0.5, 8), mats.vacRod);
  pipe.rotation.z = Math.PI / 2 - 0.35;
  pipe.position.set(v.x + 0.3, bodyY + 0.3, v.z - 0.2);
  g.add(pipe);

  group.add(g);
  return g;
}

// ---------- 吸盘臂配重块(MP-19:悬臂尾端反向配重) ----------
// 依据说明:属**悬臂机构平衡工程通例**(平衡悬臂自重力矩、降低回转载荷),**未检索到
//   玻璃上片机关于配重块的专门条文/标准** —— 本处按通例建模,不引用标准号;同族可引
//   上片机悬臂驱动方式(利江 LT-3525"吸盘架翻转机构:伺服马达/精密减速机,曲柄连杆
//   驱动""吸盘臂水平移动:齿轮齿条")。
// 形态:配重臂(悬臂尾端反向伸出,+Z 侧)+ 配重板叠 ×4 + 螺杆 + 锁紧螺母 ×2。
function addCounterweight(armPivot, mats, m) {
  const c = m.cwt;
  const g = new THREE.Group();
  g.name = '吸盘臂配重块';

  // 配重臂(自转轴反向伸出)
  const arm = mesh(new THREE.BoxGeometry(c.armW, c.armH, c.armLen), mats.frame);
  arm.position.z = c.armLen / 2;
  g.add(arm);
  // 配重板叠(逐片沿 Z 排布,总重心靠尾端)
  const plateMat = new THREE.MeshStandardMaterial({ color: c.color, metalness: 0.5, roughness: 0.55 });
  const stackZ0 = c.armLen * 0.55;
  const stackSpan = (c.plates - 1) * (c.plateH + c.gap);
  for (let i = 0; i < c.plates; i++) {
    const plate = mesh(new THREE.BoxGeometry(c.plateW, c.plateH, c.plateD), plateMat);
    plate.position.set(0, -c.plateH / 2, stackZ0 + i * (c.plateH + c.gap));
    g.add(plate);
  }
  // 贯穿螺杆 ×1 + 锁紧螺母 ×2(压在板叠两端)
  const rod = mesh(new THREE.CylinderGeometry(c.rodR, c.rodR, c.rodLen, 8), mats.cwtRod);
  rod.rotation.x = Math.PI / 2;
  rod.position.set(c.plateW / 2 - c.rodOffset, -c.plateH * 0.5, stackZ0 + stackSpan / 2);
  g.add(rod);
  for (const sz of [-1, 1]) {
    const nut = mesh(new THREE.CylinderGeometry(c.rodR * 1.8, c.rodR * 1.8, 0.016, 6), mats.cwtRod);
    nut.rotation.x = Math.PI / 2;
    nut.position.set(c.plateW / 2 - c.rodOffset, -c.plateH * 0.5, stackZ0 + stackSpan / 2 + sz * (stackSpan / 2 + 0.012));
    g.add(nut);
  }

  armPivot.add(g);
  return g;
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
