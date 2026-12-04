// 夹层玻璃修边机(T-155,质量巡检 · 真实性改进 —— 高压釜后标准后处理工序)
// 依据(Web 搜索 2026-08-17,多权威一致):贵州贵玻"第七步:修边、清洁与
//   外观修整 —— 通过专业修边设备,切除玻璃四边多余的 PVB 膜边与密封胶";
//   聚玻大课堂"夹层玻璃制作到此,还有收尾工作……进行修剪,割除周围多余
//   胶片";宜城防火玻璃"打磨多余溢出胶片;侧边涂刷防水密封胶" —— 高压釜
//   出料后,夹层玻璃四边残留多余 PVB 膜边(胶片尺寸比玻璃大 5~10mm),须
//   经专业修边设备切除、打磨,方可清洁包装入库。此前夹胶线缺真实"修边"工序。
// 结构(1:1 简化建模,去品牌化):修边工作台(与辊道等高 0.92)+ 龙门架(跨
//   玻璃,刀架沿横梁 X 往复)+ 修边刀架(刀臂下伸至台面边,端部旋转修边刀
//   圆盘刃高速旋切 PVB 膜边)+ 台上夹层玻璃(两片玻璃 + 外伸 PVB 膜边待修)
//   + 废料收集槽(台面四边,承接修下的 PVB 膜条)+ 线边电控柜 + 三色状态灯。
// 动画:修边节拍走 trimCycle 纯函数(node 可测,main.js 与冒烟测试共用防
//   漂移)—— 刀架沿玻璃两条长边往复 + 旋转修边刀持续高速旋转;经 Equipment
//   时钟体系受暂停/倍速/重置统调;__LAMTRIM__ 钩子供自动化验证。
// 定位:夹胶线线边配套设备(与氩气充气机同族,可点设备清单视同 argonFill)。
import * as THREE from 'three';
import { LAMTRIM } from '../../config/equipment-config.js';

// ---------- 修边节拍纯函数(T-155,node 可测零 THREE) ----------
// t: 设备本地时钟(仿真秒,由 Equipment 时钟体系推进);cfg: LAMTRIM(全配置)。
// 返回 { phase, edge, knifeX, knifeZ, bladeAngle }:
//   phase      周期相位 0..1(循环)
//   edge       当前修边 0=+Z 顶长边 / 1=-Z 底长边
//   knifeX     刀架 X 偏移(局部,沿玻璃长边往复,-hx..+hx)
//   knifeZ     刀架 Z 偏移(局部,贴玻璃长边 ±hz)
//   bladeAngle 旋转修边刀累计转角(rad,持续高速旋转)
// 非法/退化配置防御:cycleDur 非有限或 ≤0 → 回退 9.0;edgeF 非有限或越界
//   → 回退 0.5;t 非有限 → 相位钳 0(恒待机,零 NaN);玻璃尺寸缺失回退默认。
export function trimCycle(t, cfg = LAMTRIM) {
  const id = (cfg && cfg.idle) || {};
  const g = (cfg && cfg.glass) || {};
  const dur = Number.isFinite(id.cycleDur) && id.cycleDur > 0 ? id.cycleDur : 9.0;
  const edgeF = Number.isFinite(id.edgeF) && id.edgeF > 0 && id.edgeF < 1 ? id.edgeF : 0.5;
  const t0 = Number.isFinite(t) ? t : 0;
  const phase = ((t0 % dur) + dur) % dur / dur;
  const p = Math.min(1, Math.max(0, phase));
  const hx = Math.max(0.1, (Number.isFinite(g.len) ? g.len : 2.6) / 2 - 0.15);
  const hz = Math.max(0.1, (Number.isFinite(g.wid) ? g.wid : 1.9) / 2 - 0.15);
  let knifeX, knifeZ, edge;
  if (p < edgeF) {
    const u = p / edgeF;        // 0..1
    knifeX = -hx + u * 2 * hx;  // -hx → +hx
    knifeZ = hz;                // +Z 顶长边
    edge = 0;
  } else {
    const u = (p - edgeF) / (1 - edgeF);
    knifeX = hx - u * 2 * hx;   // +hx → -hx
    knifeZ = -hz;               // -Z 底长边
    edge = 1;
  }
  const spin = (cfg && cfg.blade && Number.isFinite(cfg.blade.spin)) ? cfg.blade.spin : 34;
  const bladeAngle = t0 * spin; // 持续高速旋转
  return {
    phase: +p.toFixed(3),
    edge,
    knifeX: +knifeX.toFixed(3),
    knifeZ: +knifeZ.toFixed(3),
    bladeAngle: +bladeAngle.toFixed(3),
  };
}

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const c = LAMTRIM.colors;
  return {
    frame: new THREE.MeshStandardMaterial({ color: c.frame, metalness: 0.55, roughness: 0.5 }),
    beam: new THREE.MeshStandardMaterial({ color: c.beam, metalness: 0.6, roughness: 0.45 }),
    head: new THREE.MeshStandardMaterial({ color: c.head, metalness: 0.5, roughness: 0.5 }),
    arm: new THREE.MeshStandardMaterial({ color: c.arm, metalness: 0.6, roughness: 0.4 }),
    blade: new THREE.MeshStandardMaterial({ color: c.blade, metalness: 0.85, roughness: 0.25 }),
    bladeEdge: new THREE.MeshStandardMaterial({ color: c.bladeEdge, metalness: 0.7, roughness: 0.35 }),
    guard: new THREE.MeshStandardMaterial({ color: c.guard, metalness: 0.5, roughness: 0.55 }),
    tableTop: new THREE.MeshStandardMaterial({ color: c.tableTop, metalness: 0.5, roughness: 0.55 }),
    tableLeg: new THREE.MeshStandardMaterial({ color: c.tableLeg, metalness: 0.55, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: c.glass, metalness: 0.0, roughness: 0.05, transmission: 0.85,
      transparent: true, opacity: 0.65, thickness: 0.05, ior: 1.5,
    }),
    pvb: new THREE.MeshStandardMaterial({
      color: c.pvb, metalness: 0.0, roughness: 0.4, transparent: true, opacity: 0.55,
    }),
    scrap: new THREE.MeshStandardMaterial({ color: c.scrap, metalness: 0.0, roughness: 0.6 }),
    cabinet: new THREE.MeshStandardMaterial({ color: c.cabinet, metalness: 0.55, roughness: 0.45 }),
    panel: new THREE.MeshStandardMaterial({ color: c.panel, metalness: 0.6, roughness: 0.4 }),
    lampIdle: new THREE.MeshStandardMaterial({ color: c.lampIdle, emissive: c.lampIdle, emissiveIntensity: 0.12, roughness: 0.3 }),
    lampRun: new THREE.MeshStandardMaterial({ color: c.lampRun, emissive: c.lampRun, emissiveIntensity: 0.1, roughness: 0.3 }),
    lampAlarm: new THREE.MeshStandardMaterial({ color: c.lampAlarm, emissive: c.lampAlarm, emissiveIntensity: 0.08, roughness: 0.3 }),
  };
}

// ---------- ① 修边工作台(台面 + 四角台腿,与辊道等高 0.92) ----------
function addTable(group, mats) {
  const t = LAMTRIM.table;
  const top = mesh(new THREE.BoxGeometry(t.len, 0.08, t.wid), mats.tableTop, { receiveShadow: true });
  top.name = '修边工作台面';
  top.position.y = t.topY;
  group.add(top);
  const legGeo = new THREE.CylinderGeometry(t.legR, t.legR, t.topY, 10);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(legGeo, mats.tableLeg);
    leg.name = '修边台腿';
    leg.position.set(sx * (t.len / 2 - 0.15), t.topY / 2, sz * (t.wid / 2 - 0.15));
    group.add(leg);
  }
}

// ---------- ② 龙门架(两立柱跨台两侧 + 顶横梁,刀架挂点) ----------
function addGantry(group, mats) {
  const g = LAMTRIM.gantry;
  const t = LAMTRIM.table;
  const postGeo = new THREE.CylinderGeometry(g.postR, g.postR, g.h, 12);
  for (const sz of [-1, 1]) {
    const post = mesh(postGeo, mats.frame);
    post.name = '龙门立柱';
    post.position.set(0, g.h / 2, sz * (t.wid / 2 + 0.1));
    group.add(post);
  }
  const beam = mesh(new THREE.BoxGeometry(t.len + 0.2, g.beamH, g.beamW), mats.beam);
  beam.name = '龙门横梁';
  beam.position.set(0, g.beamY, 0);
  group.add(beam);
}

// ---------- ③ 修边刀架(挂横梁,刀臂下伸至台面边 + 旋转修边刀) ----------
function addTrimHead(group, mats) {
  const g = LAMTRIM.gantry;
  const hd = LAMTRIM.head;
  const t = LAMTRIM.table;
  const head = new THREE.Group();
  head.name = '修边刀架';
  // 横梁挂座(刀架箱体,挂于横梁下方)
  const box = mesh(new THREE.BoxGeometry(hd.w, hd.h, hd.d), mats.head);
  box.name = '刀架箱体';
  box.position.y = g.beamY - hd.h / 2 - 0.02;
  head.add(box);
  // 刀臂(自箱体下伸至台面边)
  const arm = mesh(new THREE.BoxGeometry(hd.armW, hd.armH, hd.armW), mats.arm);
  arm.name = '修边刀臂';
  // 刀臂须锚定在「横梁(beamY) → 台面边(topY)」区间,中心高取二者中点,
  //   使臂底正好落在台面(topY=0.92)而不是穿入地面/台体。
  arm.position.y = (g.beamY + t.topY) / 2;
  head.add(arm);
  // 旋转修边刀(圆盘刃):orient 组把圆盘轴转到沿 Z(竖直圆盘,面对玻璃边),
  //   blade 子网格绕自身轴(局部 Y)旋转 = 世界 Z,演示高速旋切。
  const orient = new THREE.Group();
  orient.name = '修边刀盘座';
  orient.position.y = t.topY + 0.12; // 刀盘中心略高于台面(贴玻璃边)
  const blade = mesh(new THREE.CylinderGeometry(LAMTRIM.blade.r, LAMTRIM.blade.r, LAMTRIM.blade.t, 28), mats.blade);
  blade.name = '旋转修边刀';
  blade.rotation.x = Math.PI / 2; // 轴转到沿 Z(圆盘竖直,面对 ±Z 玻璃长边)
  orient.add(blade);
  // 刀刃环(磨砂钢,贴圆盘外缘)
  // 2026-11-10 减面:刀刃环 8×28(448)→ 6×16(192);刀盘直径 ~0.2m,分段差不可辨
  const edge = mesh(new THREE.TorusGeometry(LAMTRIM.blade.r, 0.006, 6, 16), mats.bladeEdge);
  edge.name = '刀刃';
  edge.rotation.x = Math.PI / 2;
  orient.add(edge);
  // 半罩(安全防护罩,背向玻璃侧)
  const guard = mesh(new THREE.CylinderGeometry(LAMTRIM.blade.guard, LAMTRIM.blade.guard, 0.02, 20, 1, false, Math.PI * 0.15, Math.PI * 1.5), mats.guard);
  guard.name = '修边刀安全罩';
  guard.rotation.x = Math.PI / 2;
  guard.position.z = -0.02;
  orient.add(guard);
  head.add(orient);
  group.add(head);
  return { head, blade };
}

// ---------- ④ 台上夹层玻璃(两片玻璃 + 外伸 PVB 膜边待修) ----------
function addGlass(group, mats) {
  const gl = LAMTRIM.glass;
  const topY = LAMTRIM.table.topY;
  // 两片玻璃(夹胶 sandwic,上下错位贴合)
  const glassA = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  glassA.name = '夹层玻璃(上片)';
  glassA.position.y = topY + 0.05 + gl.t / 2;
  group.add(glassA);
  const glassB = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  glassB.name = '夹层玻璃(下片)';
  glassB.position.y = topY + 0.05 - gl.t / 2;
  group.add(glassB);
  // PVB 膜(比玻璃大 pvbOver,外伸待修除)—— 半透米白,夹在两片玻璃间并外伸
  const pvb = mesh(new THREE.BoxGeometry(gl.len + gl.pvbOver * 2, gl.t * 0.9, gl.wid + gl.pvbOver * 2), mats.pvb);
  pvb.name = 'PVB 膜边(待修)';
  pvb.position.y = topY + 0.05;
  group.add(pvb);
}

// ---------- ⑤ 废料收集槽(台面四边,承接修下的 PVB 膜条) ----------
function addScrap(group, mats) {
  const sc = LAMTRIM.scrap;
  const t = LAMTRIM.table;
  const topY = LAMTRIM.table.topY;
  const mkTrough = (name, len, w, x, z) => {
    const tr = mesh(new THREE.BoxGeometry(len, sc.h, w), mats.scrap, { receiveShadow: true });
    tr.name = name;
    tr.position.set(x, topY + 0.02, z);
    group.add(tr);
  };
  mkTrough('废料槽(长边)', sc.len, sc.wid, 0, t.wid / 2 - sc.wid / 2);
  mkTrough('废料槽(长边)', sc.len, sc.wid, 0, -(t.wid / 2 - sc.wid / 2));
  mkTrough('废料槽(短边)', sc.wid, sc.wid, t.len / 2 - sc.wid / 2, 0);
  mkTrough('废料槽(短边)', sc.wid, sc.wid, -(t.len / 2 - sc.wid / 2), 0);
}

// ---------- ⑥ 线边电控柜 + 三色状态灯 ----------
function addCabinet(group, mats) {
  const cab = LAMTRIM.cabinet;
  const t = LAMTRIM.table;
  const g = new THREE.Group();
  g.name = '修边机电控柜';
  const body = mesh(new THREE.BoxGeometry(cab.w, cab.h, cab.d), mats.cabinet);
  body.name = '电控柜柜体';
  body.position.y = cab.h / 2;
  g.add(body);
  const panel = mesh(new THREE.BoxGeometry(cab.w * 0.7, cab.h * 0.55, 0.02), mats.panel);
  panel.name = '电控柜操作面板';
  panel.position.set(0, cab.h * 0.55, cab.d / 2 + 0.02);
  g.add(panel);
  // 三色状态灯(柜顶:运行橙 / 待机绿 / 报警红)
  const lampGeo = new THREE.SphereGeometry(LAMTRIM.lamp.r, 12, 10);
  const mkLamp = (name, mat, idx) => {
    const l = mesh(lampGeo, mat);
    l.name = name;
    l.position.set((idx - 1) * 0.11, cab.h + LAMTRIM.lamp.r * 0.8, cab.d / 2 - 0.02);
    g.add(l);
    return l;
  };
  const lampRun = mkLamp('修边运行灯', mats.lampRun, 0);
  const lampIdle = mkLamp('修边待机灯', mats.lampIdle, 1);
  const lampAlarm = mkLamp('修边报警灯', mats.lampAlarm, 2);
  // 柜体落位:工作台 -X 侧线边(不挡刀架行程)
  g.position.set(-(t.len / 2 + cab.w / 2 + 0.1), 0, 0);
  group.add(g);
  return { lampRun, lampIdle, lampAlarm };
}

// ---------- 入口:构建夹层玻璃修边机 ----------
export function createLaminateTrimmer(scene, cfg = LAMTRIM) {
  const root = new THREE.Group();
  root.name = '夹层玻璃修边机';
  const mats = createMaterials();

  addTable(root, mats);
  addGantry(root, mats);
  const head = addTrimHead(root, mats);
  addGlass(root, mats);
  addScrap(root, mats);
  const lamps = addCabinet(root, mats);

  root.position.set(cfg.pos.x, 0, cfg.pos.z);
  scene.add(root);
  return {
    root,
    joints: {
      head: head.head,   // 修边刀架(沿横梁 X + 刀臂 Z 跟随玻璃长边)
      blade: head.blade, // 旋转修边刀(持续高速旋转)
      lampRun: lamps.lampRun,   // 运行橙灯(修边段呼吸)
      lampIdle: lamps.lampIdle, // 待机绿灯(常亮)
      lampAlarm: lamps.lampAlarm, // 报警红灯(常暗)
    },
  };
}
