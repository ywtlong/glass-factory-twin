// 分子筛灌装机(T-120 巡检第 20 项):中空玻璃铝间隔框分子筛灌装标准工位
// 组成:① 立式柜体(不锈钢骨架 + 工业蓝灰面板 + 底脚);
//      ② 顶部料箱(分子筛储存:透明视窗内可见 3A 干燥剂颗粒 + 上料盖);
//      ③ 真空泵上料装置(柜侧:泵体 + 电机 + 上料管至料箱);
//      ④ 灌装枪头(柜正面工作位:枪头下探灌入铝框空腔,自动钻孔/灌装/封孔);
//      ⑤ 待灌铝间隔框(与 SPACER.frame 同款样式,置于灌装工作台);
//      ⑥ 电控柜(PLC 触摸屏 + 三色信号灯)。
// 去品牌化:参考行业主流分子筛灌装机通用形态(立式柜体 + 顶部料箱 +
// 真空泵上料 + 灌装枪头 + PLC 触摸屏),不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.gun 灌装枪头(下探/抬起往复灌装)、joints.hopper 料箱盖、
//      joints.screen 触摸屏、joints.lamp 三色信号灯。
import * as THREE from 'three';
import { MOLSIEVE } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 灌装节拍纯函数(枪头下探灌装 → 微脉动 → 抬起循环)----------
// 返回:phase 循环相位 0..1、gunLift 枪头归一升降(0=待命高,1=下探到铝框)、
//      beadPulse 料箱颗粒微动偏移(m)、lampIdx 三色灯索引(绿/黄轮换)。
// 非法/退化配置防御:cycleDur/gunTravel/beadFreq/beadAmp 非有限或 ≤0 →
// 回退默认值,任何输入不产生 NaN(与 T-093 breakCycle / T-103 butylCycle 同族)。
export function molCycle(t, cfg) {
  const c = cfg || {};
  const dur = Number.isFinite(c.cycleDur) && c.cycleDur > 0 ? c.cycleDur : 5.2;
  const amp = Number.isFinite(c.beadAmp) && c.beadAmp >= 0 ? c.beadAmp : 0.01;
  const freq = Number.isFinite(c.beadFreq) && c.beadFreq > 0 ? c.beadFreq : 0.8;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (((tt % dur) + dur) % dur) / dur; // 相位归一 0..1
  // 枪头:下探(0~0.3)→ 灌装脉动保持(0.3~0.7)→ 抬起(0.7~1)
  let gunLift = 0;
  if (ph < 0.3) {
    gunLift = ph / 0.3; // 匀速下探
  } else if (ph < 0.7) {
    gunLift = 1; // 灌装保持
  } else {
    gunLift = 1 - (ph - 0.7) / 0.3; // 匀速抬起
  }
  // 料箱颗粒微动(真空上料吸附感:平滑呼吸)
  const beadPulse = Math.sin(tt * freq) * amp;
  // 三色灯:灌装期绿灯,待命/抬起期黄灯(红灯仅报警,演示不触发)
  const lampIdx = ph >= 0.3 && ph < 0.7 ? 0 : 1;
  return { phase: +ph.toFixed(4), gunLift: +gunLift.toFixed(4), beadPulse, lampIdx };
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
  const u = MOLSIEVE;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.hopper.glass, transparent: true, opacity: 0.45, roughness: 0.15,
    }),
    lid: new THREE.MeshStandardMaterial({ color: u.hopper.lid, metalness: 0.7, roughness: 0.35 }),
    beads: new THREE.MeshStandardMaterial({ color: u.hopper.beads, roughness: 0.85 }),
    pump: new THREE.MeshStandardMaterial({ color: u.vacuum.color, metalness: 0.55, roughness: 0.45 }),
    pipe: new THREE.MeshStandardMaterial({ color: u.vacuum.pipe, metalness: 0.5, roughness: 0.5 }),
    gun: new THREE.MeshStandardMaterial({ color: u.gun.color, metalness: 0.7, roughness: 0.3 }),
    alu: new THREE.MeshStandardMaterial({ color: u.work.color, metalness: 0.85, roughness: 0.3 }),
    corner: new THREE.MeshStandardMaterial({ color: u.work.corner, metalness: 0.8, roughness: 0.35 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
  };
}

// ---------- ① 立式柜体(骨架 + 面板 + 底脚) ----------
function addFrame(group, mats) {
  const f = MOLSIEVE.frame;
  const g = new THREE.Group();
  g.name = '灌装机柜体';

  // 底脚
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const foot = mesh(new THREE.BoxGeometry(0.12, f.baseH, 0.12), mats.leg);
      foot.position.set(sx * (f.len / 2 - 0.3), f.baseH / 2, sz * (f.wid / 2 - 0.35));
      g.add(foot);
    }
  }
  // 柜体下部面板(高约 0.6,工作台下段)
  const lowPanel = mesh(new THREE.BoxGeometry(f.len - 0.1, 0.6, f.wid - 0.1), mats.body, { receiveShadow: true });
  lowPanel.position.set(0, f.baseH + 0.3, 0);
  g.add(lowPanel);
  // 柜体中段背板(工作台后,支撑料箱)
  const midPanel = mesh(new THREE.BoxGeometry(f.len - 0.1, 0.9, 0.08), mats.body, { receiveShadow: true });
  midPanel.position.set(0, f.baseH + 0.6 + 0.45, -(f.wid / 2 - 0.05));
  g.add(midPanel);
  // 侧骨架立柱(四角)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.08, f.h, 0.08), mats.leg);
      post.position.set(sx * (f.len / 2 - 0.05), f.h / 2, sz * (f.wid / 2 - 0.05));
      g.add(post);
    }
  }
  // 顶板
  const top = mesh(new THREE.BoxGeometry(f.len, 0.06, f.wid), mats.leg, { receiveShadow: true });
  top.position.set(0, f.h - 0.03, 0);
  g.add(top);
  group.add(g);
}

// ---------- ② 顶部料箱(透明视窗 + 分子筛颗粒 + 上料盖) ----------
function addHopper(group, mats) {
  const h = MOLSIEVE.hopper;
  const root = new THREE.Group();
  root.name = '分子筛料箱';

  // 料箱体(透明视窗:前后透明,两侧板实体)
  const box = mesh(new THREE.BoxGeometry(h.w, h.h, h.d), mats.glass, { castShadow: false });
  box.position.set(0, h.y + h.h / 2, 0);
  root.add(box);
  // 分子筛颗粒(料箱内下半段淡蓝颗粒群:数个小球阵列示意)
  const beadGeo = new THREE.SphereGeometry(0.035, 8, 8);
  let bi = 0;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 3; j++) {
      const bead = mesh(beadGeo, mats.beads, { castShadow: false });
      bead.position.set(
        -h.w / 2 + 0.12 + i * 0.12,
        h.y + 0.12 + (bi % 2) * 0.06,
        -h.d / 2 + 0.15 + j * 0.25,
      );
      bead.scale.setScalar(0.7 + ((bi * 7) % 3) * 0.2);
      root.add(bead);
      bi++;
    }
  }
  // 料箱盖(顶部上料口盖)
  const lid = mesh(new THREE.BoxGeometry(h.w * 0.7, 0.05, h.d * 0.7), mats.lid);
  lid.position.set(0, h.y + h.h + 0.025, 0);
  root.add(lid);
  group.add(root);
  return { beads: root.children.filter((o) => o.geometry && o.geometry.type === 'SphereGeometry') };
}

// ---------- ③ 真空泵上料装置(泵体 + 电机 + 上料管) ----------
function addVacuum(group, mats) {
  const v = MOLSIEVE.vacuum;
  const root = new THREE.Group();
  root.name = '真空泵上料装置';

  // 泵体(圆柱 + 底座)
  const pumpBody = mesh(new THREE.CylinderGeometry(v.w / 2.2, v.w / 2.2, v.h, 14), mats.pump, { receiveShadow: true });
  pumpBody.position.set(v.x, v.h / 2 + 0.15, v.z);
  root.add(pumpBody);
  const base = mesh(new THREE.BoxGeometry(v.w + 0.08, 0.08, v.d + 0.08), mats.leg);
  base.position.set(v.x, 0.12, v.z);
  root.add(base);
  // 上料管(泵体 → 顶部料箱)
  const pipe = mesh(new THREE.CylinderGeometry(0.025, 0.025, MOLSIEVE.hopper.y - 0.2, 8), mats.pipe);
  pipe.position.set(v.x, (MOLSIEVE.hopper.y - 0.2) / 2 + 0.2, v.z);
  root.add(pipe);
  group.add(root);
}

// ---------- ④ 灌装枪头(下探/抬起,柜正面工作位) ----------
function addGun(group, mats) {
  const g = MOLSIEVE.gun;
  const root = new THREE.Group();
  root.name = '灌装枪头';

  // 枪管(垂直,自待命高下探)
  const barrel = mesh(new THREE.CylinderGeometry(g.barrelR, g.barrelR, g.barrelH, 12), mats.gun);
  barrel.position.y = -g.barrelH / 2;
  root.add(barrel);
  // 灌装嘴(细锥,枪管下端)
  const nozzle = mesh(new THREE.CylinderGeometry(g.nozzleR, g.nozzleR * 0.6, g.nozzleH, 10), mats.gun);
  nozzle.position.y = -g.barrelH - g.nozzleH / 2;
  root.add(nozzle);
  // 枪头法兰(枪管顶,连接升降机构)
  const flange = mesh(new THREE.CylinderGeometry(g.barrelR * 1.8, g.barrelR * 1.8, 0.05, 12), mats.leg);
  flange.position.y = 0.03;
  root.add(flange);

  // 待命位(初始:枪头位于柜正面工作位待命高;动画每帧会覆盖 y)
  root.position.set(g.x, g.baseY, g.z);
  group.add(root);
  return root;
}

// ---------- ⑤ 待灌铝间隔框(与 SPACER.frame 同款样式) ----------
function addFrameWork(group, mats) {
  const w = MOLSIEVE.work;
  const g = new THREE.Group();
  g.name = '待灌铝框';
  const y = w.y + w.h / 2; // 框中心高(置于灌装工作台面)

  // 铝框四边(外条 + 内条夹空腔:每边两条铝条 + 两端角码)
  const barGeo = new THREE.BoxGeometry(w.bar, w.h, w.len - 2 * w.bar);
  const barGeoZ = new THREE.BoxGeometry(w.wid - 2 * w.bar, w.h, w.bar);
  for (const s of [-1, 1]) {
    for (const inner of [0, 1]) {
      const bar = mesh(barGeo, mats.alu, { receiveShadow: true });
      bar.position.set(0, y, s * (w.wid / 2 - (inner ? w.bar : 0)));
      g.add(bar);
    }
  }
  for (const s of [-1, 1]) {
    for (const inner of [0, 1]) {
      const bar = mesh(barGeoZ, mats.alu, { receiveShadow: true });
      bar.position.set(s * (w.len / 2 - (inner ? w.bar : 0)), y, 0);
      g.add(bar);
    }
  }
  // 四角角码
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = mesh(new THREE.BoxGeometry(w.bar, w.h, w.bar), mats.corner);
      c.position.set(sx * (w.len / 2 - w.bar / 2), y, sz * (w.wid / 2 - w.bar / 2));
      g.add(c);
    }
  }
  group.add(g);
}

// ---------- ⑥ 电控柜(PLC 触摸屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = MOLSIEVE.cabinet;
  const g = new THREE.Group();
  g.name = '灌装机电控柜';
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel, { receiveShadow: true });
  body.position.set(c.x, c.h / 2 + 0.15, c.z);
  g.add(body);
  const screen = mesh(new THREE.BoxGeometry(0.3, 0.2, 0.02), mats.screen);
  screen.position.set(c.x + 0.02, c.h * 0.6 + 0.15, c.z + c.d / 2 + 0.01);
  g.add(screen);
  const lamps = [];
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: c.tower[i], emissive: c.tower[i], emissiveIntensity: 0.6, roughness: 0.3 }));
    lamp.position.set(c.x - 0.09 + i * 0.09, c.h + 0.22, c.z);
    g.add(lamp);
    lamps.push(lamp);
  }
  group.add(g);
  return { screen, lamps };
}

// ---------- 主构建:createMolecularFiller(scene) ----------
export function createMolecularFiller(scene) {
  const group = new THREE.Group();
  group.name = '分子筛灌装机';
  const mats = createMaterials();

  addFrame(group, mats);
  const hopper = addHopper(group, mats);
  addVacuum(group, mats);
  const gun = addGun(group, mats);
  addFrameWork(group, mats);
  const cab = addCabinet(group, mats);

  // S3 建模真实性:操作侧附件(真实分子筛灌装机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位柜体南侧(相对坐标,见 MOLSIEVE.operator)
  if (MOLSIEVE.operator && MOLSIEVE.operator.enabled !== false) {
    const oc = MOLSIEVE.operator;
    const console1 = createOperatorConsole({ label: '分子筛灌装机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    group.add(console1);
    const station = createPushButtonStation({ label: '分子筛灌装机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    group.add(station);
  }

  // 应用配置落位(铝框装配工位北侧"铝框准备区")
  group.position.set(MOLSIEVE.pos.x, 0, MOLSIEVE.pos.z);
  if (MOLSIEVE.pos.ry) group.rotation.y = MOLSIEVE.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {
    gun,
    hopper: null,
    screen: cab.screen,
    lamps: cab.lamps,
    beads: hopper.beads,
    frame: null,
  };
  group.traverse((o) => {
    if (o.name === '分子筛料箱') joints.hopper = o;
    if (o.name === '待灌铝框') joints.frame = o;
  });

  return { root: group, joints, scene };
}
