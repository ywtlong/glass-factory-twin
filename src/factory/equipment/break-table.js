// 气浮掰片台(T-093):切割线第三工位(标准组件,上片 → 切割 → 掰片 → 磨边)
// 组成:① 机架(侧板 + 端板 + 支腿,台面 = 其他产线等高 topY);
//      ② 气浮台面(毛毡面 + 密布气浮孔方阵 InstancedMesh —— 真实台面密布小气孔
//         [CN203545878U 每 100mm² 一孔 / CN102363562A 均匀方阵],第 4 轮由 4×3 示意升级;
//         高压离心风机供风形成气垫,玻璃悬浮台面轻松移位防划伤);
//      ③ 掰片系统(1 横 2 纵顶杆,气缸驱动:顶条穿过台面缝隙周期顶起,
//         把切割后玻璃沿刀痕掰开 —— 真实掰片台"顶杆 + 脚踏开关"作业);
//      ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯,台南侧操作位)。
// MP-02(U-13 溯源 §3.1#2,docs/modeling-provenance.md):
//      ⓪ 顶升掰片横梁(钢梁 + 底面软衬条 + 两端升降油缸,悬于玻璃上方;
//         掰片段下压压裂刀痕,与顶杆错峰联动 —— 真实气浮掰片台标配);
//      ⑦ 分拣斜轨(台东侧下坡滑轨 + 两侧挡边 + 末端落地支腿,
//         掰片后成品/余料滑向东侧取片位 —— 真实掰片台东侧分拣结构)。
// 去品牌化:参考行业主流气浮掰片台(华世力/瑞果/三鑫等厂商公开形态),
//      不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.rods 3 根顶杆整体升降(掰片节拍)、joints.sheet 台面玻璃(随顶杆微抬)、
//      joints.ram 顶升横梁(压裂节拍下压/回抬)。
import * as THREE from 'three';
import { BREAKTABLE } from '../../config/equipment-config.js';

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const u = BREAKTABLE;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    felt: new THREE.MeshStandardMaterial({ color: u.table.felt, metalness: 0.1, roughness: 0.95 }),
    hole: new THREE.MeshStandardMaterial({ color: u.table.hole, roughness: 0.9 }),
    bar: new THREE.MeshStandardMaterial({ color: 0x8f9aa6, metalness: 0.7, roughness: 0.35 }),
    pvc: new THREE.MeshStandardMaterial({ color: u.rods.pvc, metalness: 0.05, roughness: 0.6 }),
    fan: new THREE.MeshStandardMaterial({ color: u.fan.box, metalness: 0.55, roughness: 0.5 }),
    tube: new THREE.MeshStandardMaterial({ color: u.fan.tube, metalness: 0.75, roughness: 0.3 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.sheet.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    score: new THREE.MeshStandardMaterial({ color: u.sheet.score, roughness: 0.6 }),
    ram: new THREE.MeshStandardMaterial({ color: u.ram.body, metalness: 0.6, roughness: 0.4 }),
    ramPad: new THREE.MeshStandardMaterial({ color: u.ram.pad, metalness: 0.05, roughness: 0.6 }),
    chuteFelt: new THREE.MeshStandardMaterial({ color: u.chute.felt, metalness: 0.1, roughness: 0.95 }),
    chuteLip: new THREE.MeshStandardMaterial({ color: u.chute.lip, metalness: 0.7, roughness: 0.35 }),
  };
}

// ---------- ① 机架(侧板 + 端板 + 支腿 + 底部横撑) ----------
function addFrame(group, mats) {
  const f = BREAKTABLE.frame;
  const g = new THREE.Group();
  g.name = '掰片台机身';

  const sideTop = f.topY - f.sideH / 2;
  // 两侧长侧板(沿 X,围出台面槽)
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, f.sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  // 两端板(封口)
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, f.sideH, f.wid), mats.body);
    end.position.set(s * (f.len / 2 - 0.04), sideTop, 0);
    g.add(end);
  }
  // 支腿 ×4
  const legH = f.topY - f.sideH - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, legH, 0.16), mats.leg);
    leg.position.set(sx * (f.len / 2 - 0.5), sideTop - f.sideH / 2 - legH / 2, sz * (f.wid / 2 - 0.35));
    g.add(leg);
  }
  // 底部横撑(沿 X 两根,承载风机/稳固机身)
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(f.len - 0.6, 0.08, 0.08), mats.leg);
    cross.position.set(0, 0.14, s * (f.wid / 2 - 0.45));
    g.add(cross);
  }

  group.add(g);
}

// ---------- 气浮孔位纯函数(供建模与守卫复用;独立于 THREE) ----------
// 均匀方阵布孔:孔位在毛毡面内居中均布,避让顶杆缝隙带(横杆 z=0 / 纵杆 x 位)
export function airHolePositions(t, f, rods) {
  const innerX = f.len - 0.16 - 2 * t.holeMargin;
  const innerZ = f.wid - 0.16 - 2 * t.holeMargin;
  const cols = Math.max(1, Math.floor(innerX / t.holePitchX) + 1);
  const rows = Math.max(1, Math.floor(innerZ / t.holePitchZ) + 1);
  const px = cols > 1 ? innerX / (cols - 1) : 0;
  const pz = rows > 1 ? innerZ / (rows - 1) : 0;
  const band = rods.gap / 2 + t.holeBand;
  const rodXs = rods.verticals.map((v) => v.x);
  const out = [];
  for (let ix = 0; ix < cols; ix++) {
    const hx = -((cols - 1) * px) / 2 + ix * px;
    if (rodXs.some((vx) => Math.abs(hx - vx) < band)) continue;
    for (let iz = 0; iz < rows; iz++) {
      const hz = -((rows - 1) * pz) / 2 + iz * pz;
      if (Math.abs(hz - (rods.cross?.z ?? 0)) < band) continue;
      out.push([hx, hz]);
    }
  }
  return out;
}

// ---------- ② 气浮台面(毛毡面 + 气孔点阵 + 顶杆缝隙) ----------
function addTable(group, mats) {
  const f = BREAKTABLE.frame;
  const t = BREAKTABLE.table;
  const g = new THREE.Group();
  g.name = '气浮台面';

  // 毛毡台面(顶面 = topY;气浮孔/缝隙略抬防 z-fighting)
  const felt = mesh(new THREE.BoxGeometry(f.len - 0.16, 0.05, f.wid - 0.16), mats.felt, { receiveShadow: true });
  felt.name = '毛毡台面';
  felt.position.set(0, f.topY - 0.025, 0);
  g.add(felt);

  // 气浮孔密布点阵(第 4 轮拟真度审计:旧 4×3=12 孔示意 → 均布方阵 InstancedMesh,
  // 孔位避让顶杆缝隙带;依据 CN203545878U 每 100mm² 一孔 / CN102363562A 均匀方阵)
  const pts = airHolePositions(t, f, BREAKTABLE.rods);
  const holeGeo = new THREE.CircleGeometry(t.holeR, 8);
  holeGeo.rotateX(-Math.PI / 2); // 平贴台面(法线朝上)
  const holes = new THREE.InstancedMesh(holeGeo, mats.hole, pts.length);
  holes.name = '气浮孔(密布点阵 InstancedMesh)';
  holes.castShadow = false;
  holes.receiveShadow = false;
  const hm = new THREE.Matrix4();
  for (let i = 0; i < pts.length; i++) {
    hm.makeTranslation(pts[i][0], f.topY + 0.004, pts[i][1]); // 略抬 4mm 防 z-fighting
    holes.setMatrixAt(i, hm);
  }
  holes.instanceMatrix.needsUpdate = true;
  g.add(holes);

  // 顶杆伸出缝隙(3 条深色细缝:1 横沿 Z + 2 纵沿 X,顶杆从台面下穿出)
  const gapGeo = new THREE.BoxGeometry(0.03, 0.012, BREAKTABLE.rods.cross.len);
  const g1 = mesh(gapGeo, mats.hole);
  g1.name = '顶杆缝隙(横)';
  g1.position.set(0, f.topY + 0.006, 0);
  g.add(g1);
  const g2 = mesh(new THREE.BoxGeometry(BREAKTABLE.rods.verticals[0].len, 0.012, 0.03), mats.hole);
  for (const v of BREAKTABLE.rods.verticals) {
    const gv = g2.clone();
    gv.name = '顶杆缝隙(纵)';
    gv.position.set(v.x, f.topY + 0.006, 0);
    g.add(gv);
  }

  group.add(g);
}

// ---------- ③ 掰片系统(1 横 2 纵顶杆,整体升降关节) ----------
// 真实掰片:把切割刀痕放在顶杆中间 → 关气垫 → 脚踏开关 → 气缸顶出顶杆掰开玻璃。
// 顶杆 = 钢/铝杆 + 软质 PVC 顶条(防划伤玻璃);顶条顶从台面下穿缝隙伸出。
function addRods(group, mats) {
  const f = BREAKTABLE.frame;
  const r = BREAKTABLE.rods;
  const g = new THREE.Group();
  g.name = '掰片顶杆(1横2纵)';

  // 顶杆整体升降:基线 = 顶条顶面在台面下 0.06(不可见),动画升到台上 0.04
  const baseY = f.topY - r.barH - 0.06;

  function makeRod(len, name, axis) {
    const rod = new THREE.Group();
    rod.name = name;
    // 顶条(钢/铝杆体,顶面贴软质 PVC 条)
    const bar = mesh(new THREE.BoxGeometry(axis === 'z' ? 0.045 : len, r.barH, axis === 'z' ? len : 0.045), mats.bar);
    rod.add(bar);
    const pvc = mesh(new THREE.BoxGeometry(axis === 'z' ? 0.05 : len, 0.012, axis === 'z' ? len : 0.05), mats.pvc);
    pvc.position.y = r.barH / 2 + 0.006;
    rod.add(pvc);
    rod.position.y = baseY;
    g.add(rod);
    return rod;
  }

  // 1 横(沿 Z,居中)
  makeRod(r.cross.len, '横向顶杆(沿Z)', 'z');
  // 2 纵(沿 X,两侧)
  for (const v of r.verticals) {
    const rod = makeRod(v.len, '纵向顶杆(沿X)', 'x');
    rod.position.x = v.x;
  }

  group.add(g);
  return g; // joints.rods = 顶杆组(整体升降)
}

// ---------- ⓪ 顶升掰片横梁(MP-02:钢梁 + 底面软衬条 + 两端升降油缸) ----------
// 真实掰片台"顶升横梁"沿横向刀痕布置,油缸驱动整体下压压裂刀痕,
// 与顶杆错峰联动(横梁先压裂 → 顶杆再顶起分离);梁底衬条防压伤玻璃。
function addRam(group, mats) {
  const r = BREAKTABLE.ram;
  const g = new THREE.Group();
  g.name = '顶升掰片横梁';

  // 横梁体(沿 Z,悬于玻璃上方)
  const beam = mesh(new THREE.BoxGeometry(r.w, r.h, r.len), mats.ram);
  beam.name = '横梁体';
  beam.position.set(0, r.y + r.h / 2, 0);
  g.add(beam);
  // 底面软质衬条(防压伤玻璃,与顶杆 PVC 同色)
  const pad = mesh(new THREE.BoxGeometry(r.w + 0.01, 0.012, r.len - 0.06), mats.ramPad);
  pad.position.set(0, r.y - 0.006, 0);
  g.add(pad);
  // 两端升降油缸(缸体自梁体上探,导向示意)
  for (const s of [-1, 1]) {
    const cyl = mesh(new THREE.CylinderGeometry(r.cylR, r.cylR, r.cylTop - r.y, 10), mats.ram);
    cyl.position.set(0, (r.y + r.cylTop) / 2, s * (r.len / 2 - 0.12));
    g.add(cyl);
  }

  group.add(g);
  return g; // joints.ram = 横梁(压裂节拍整体下压/回抬)
}

// ---------- ④ 供风系统(离心风机箱 + 顶筒 + 供风管接入台面) ----------
function addFan(group, mats) {
  const f = BREAKTABLE.frame;
  const fan = BREAKTABLE.fan;
  const g = new THREE.Group();
  g.name = '供风系统(离心风机)';

  // 风机箱(台架南侧地面)
  const box = mesh(new THREE.BoxGeometry(fan.w, fan.h, fan.d), mats.fan);
  box.name = '离心风机箱';
  box.position.set(fan.x, fan.h / 2, fan.z);
  g.add(box);
  // 顶部出风筒(短圆筒,风机出风示意)
  const tube = mesh(new THREE.CylinderGeometry(fan.tubeR, fan.tubeR * 0.9, 0.22, 12), mats.tube);
  tube.position.set(fan.x, fan.h + 0.11, fan.z);
  g.add(tube);
  // 供风管:风机顶 → 台面南缘下方(接入台面气浮腔,示意气垫供风路径)
  const pipe = mesh(new THREE.CylinderGeometry(0.05, 0.05, fan.h + f.topY - 0.35, 8), mats.tube);
  pipe.position.set(fan.x, fan.h + 0.22 + (fan.h + f.topY - 0.35) / 2 - 0.1, fan.z);
  g.add(pipe);

  group.add(g);
}

// ---------- ⑤ 台面待掰玻璃(带纵横切割痕,随顶杆微抬) ----------
function addSheet(group, mats) {
  const f = BREAKTABLE.frame;
  const s = BREAKTABLE.sheet;
  const g = new THREE.Group();
  g.name = '待掰片玻璃';

  // 玻璃(半透明,顶面贴台面)
  const sheet = mesh(new THREE.BoxGeometry(s.len, s.t, s.wid), mats.glass.clone());
  sheet.name = '掰片台玻璃片';
  sheet.position.set(0, f.topY + s.t / 2, 0);
  g.add(sheet);
  // 纵横切割痕(深色细条,示意已划线的待掰片玻璃:2 纵 + 1 横)
  for (const sx of [-0.35, 0.3]) {
    const score = mesh(new THREE.BoxGeometry(0.008, 0.018, s.wid - 0.2), mats.score);
    score.position.set(sx, f.topY + s.t + 0.004, 0);
    g.add(score);
  }
  const scoreH = mesh(new THREE.BoxGeometry(s.len - 0.2, 0.018, 0.008), mats.score);
  scoreH.position.set(0, f.topY + s.t + 0.004, -0.15);
  g.add(scoreH);

  group.add(g);
  return g; // joints.sheet = 玻璃(顶杆顶起时微抬)
}

// ---------- ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯,台南侧操作位) ----------
function addCabinet(group, mats) {
  const c = BREAKTABLE.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.02, 0.22, 0.3), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.72, c.z); // 屏朝东(台侧操作位)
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

// ---------- ⑦ 分拣斜轨(MP-02:台东侧下坡滑轨 + 两侧挡边 + 末端支腿) ----------
// 掰片完成后成品/余料沿斜轨滑向台东侧面取片(真实掰片台东侧分拣结构,
// 轨面毛毡防划伤,两侧不锈钢挡边防跑偏,末端落地支腿承载)。
function addChute(group, mats) {
  const c = BREAKTABLE.chute;
  const g = new THREE.Group();
  g.name = '分拣斜轨';

  // 斜轨板(沿 X 向东下坡:西端贴台面高,东端下坡 slope)
  const dropAng = Math.atan2(c.slope, c.len);
  const board = mesh(new THREE.BoxGeometry(c.len / Math.cos(dropAng), c.thick, c.wid), mats.chuteFelt, { receiveShadow: true });
  board.name = '斜轨板';
  board.position.set(c.x + c.len / 2, BREAKTABLE.frame.topY - c.slope / 2 - c.thick / 2, 0);
  board.rotation.z = -dropAng;
  g.add(board);
  // 两侧挡边(沿坡面同向)
  for (const s of [-1, 1]) {
    const lip = mesh(new THREE.BoxGeometry(c.len / Math.cos(dropAng), 0.05, 0.03), mats.chuteLip);
    lip.position.set(c.x + c.len / 2, BREAKTABLE.frame.topY - c.slope / 2 + 0.02, s * (c.wid / 2));
    lip.rotation.z = -dropAng;
    g.add(lip);
  }
  // 末端落地支腿 ×2
  const legH = BREAKTABLE.frame.topY - c.slope - c.thick;
  for (const s of [-1, 1]) {
    const leg = mesh(new THREE.BoxGeometry(0.06, legH, 0.06), mats.chuteLip);
    leg.position.set(c.x + c.len - 0.1, legH / 2, s * (c.wid / 2 - 0.08));
    g.add(leg);
  }

  group.add(g);
}

// ---------- 掰片节拍纯函数(T-093,node 可测零 THREE) ----------
// 输入仿真时间 t(秒)与节拍配置,输出顶杆升程 0..1 与循环相位 0..1:
//   "顶起(掰片)→ 保持(沿刀痕掰开)→ 回落(复位)"三段循环;
//   smoothstep 缓动消除段切换跳变;main.js setIdle 与冒烟测试共用防漂移。
export function breakCycle(t, idle = BREAKTABLE.idle) {
  // 非法/退化节拍配置防御:cycleDur 非有限或 ≤0 回退默认周期,不产生 NaN
  const cd = Number.isFinite(idle.cycleDur) && idle.cycleDur > 0 ? idle.cycleDur : BREAKTABLE.idle.cycleDur;
  const { riseF, holdF, fallF } = idle;
  const ph = (t / cd) % 1; // 循环相位 0..1
  const ss = (x) => x * x * (3 - 2 * x); // smoothstep(消除段切换跳变)
  let lift = 0; // 顶杆升程 0..1
  if (ph < riseF) {
    lift = ss(ph / riseF); // 顶起(掰片)
  } else if (ph < riseF + holdF) {
    lift = 1; // 保持顶起(沿刀痕掰开)
  } else {
    lift = 1 - ss(Math.min((ph - riseF - holdF) / fallF, 1)); // 回落复位
  }
  return { lift, phase: ph };
}

// ---------- 顶升横梁节拍纯函数(MP-02,node 可测零 THREE) ----------
// 与顶杆共用循环相位 ph:压裂段(顶起段末 ramDropF 内)下压,回抬段(ramUpF 内)复位;
// 错峰设计:横梁在顶杆升至顶前先压裂刀痕,顶杆保持段横梁已开始回抬。
// 输入:共用相位 ph(0..1)与 idle 配置;输出横梁下压量 0..1。
export function ramCycle(ph, idle = BREAKTABLE.idle) {
  const dropF = Number.isFinite(idle.ramDropF) && idle.ramDropF > 0 ? idle.ramDropF : 0.16;
  const upF = Number.isFinite(idle.ramUpF) && idle.ramUpF > 0 ? idle.ramUpF : 0.2;
  const ss = (x) => x * x * (3 - 2 * x); // smoothstep(与顶杆同款缓动)
  const start = 1 - dropF; // 压裂段起点(循环末尾)
  let drop = 0;
  if (ph >= start) {
    drop = ss((ph - start) / dropF); // 压裂段:下压
  } else if (ph < upF) {
    drop = 1 - ss(ph / upF); // 回抬段:复位
  }
  return { drop };
}

// ---------- 入口:构建气浮掰片台 ----------
export function createBreakTable(scene) {
  const d = BREAKTABLE;
  const root = new THREE.Group();
  root.name = '气浮掰片台';
  const mats = createMaterials();

  addFrame(root, mats);
  addTable(root, mats);
  const rods = addRods(root, mats);
  const ram = addRam(root, mats);
  addFan(root, mats);
  addChute(root, mats);
  const sheet = addSheet(root, mats);
  addCabinet(root, mats);

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return { root, joints: { rods, sheet, ram } }; // rods 顶杆整体升降 / sheet 台面玻璃(随顶杆微抬) / ram 顶升横梁
}
