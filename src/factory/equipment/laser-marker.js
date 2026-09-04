// 激光打码台(T-096,P0-5 前移至切割联线):切割机之后、气浮掰片之前的切割后即时追溯打码工位
// 组成:① 机架(侧板 + 端板 + 支腿,台面 = 其他产线等高 topY);
//      ② 短输送辊道(承接切割段来料,玻璃切割后在此打码再送掰片台,辊轴沿 Z 顶面 = topY);
//      ③ 龙门打标架(横跨台面:两侧立柱 + 顶梁,打标头沿顶梁 Z 往复扫描);
//      ④ 激光打标头(打标头壳 + 镜头 + 光束锥:绿自发光锥照射玻璃表面,
//         随打标头移动 + 脉动 —— 模拟激光刻码作业);
//      ⑤ 激光发生器柜(台面北侧:柜体 + 触控屏 + 绿色运行指示灯);
//      ⑥ 台上待打码玻璃(带深色 2D 点阵打码示意,钢化订单追溯码)。
// 依据(真实工厂 R1/R4 + 李赛克/兰迪):恒玻嘉昱/海南华玻"原片入库→打码→切割→磨边"、
//      李赛克 TPA"激光打标机位于切割之后,钢化订单玻璃由此刻标,半秒完成"——
//      打码台是切割后标准追溯标识工位(钢化订单刻标),P0-5 前移至切割机与掰片台之间。
// 去品牌化:参考行业主流激光打标机通用形态,不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.head 打标头组(沿 Z 往复扫描 + 光束脉动)、joints.sheet 台上玻璃(微动)。
import * as THREE from 'three';
import { LASERMARK } from '../../config/equipment-config.js';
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
  const u = LASERMARK;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: u.conveyor.roller, roughness: 0.85 }),
    col: new THREE.MeshStandardMaterial({ color: u.gantry.col, metalness: 0.6, roughness: 0.45 }),
    beam: new THREE.MeshStandardMaterial({ color: u.gantry.beam, metalness: 0.55, roughness: 0.5 }),
    stripe: new THREE.MeshStandardMaterial({ color: u.gantry.beamStripe, roughness: 0.4 }),
    head: new THREE.MeshStandardMaterial({ color: u.head.color, metalness: 0.75, roughness: 0.3 }),
    lens: new THREE.MeshStandardMaterial({ color: u.head.lens, roughness: 0.4 }),
    beamMat: new THREE.MeshStandardMaterial({
      color: u.head.beam.color,
      emissive: u.head.beam.color,
      emissiveIntensity: u.head.beam.intensity,
      transparent: true,
      opacity: 0.85,
    }),
    cabinet: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x123f2e, emissiveIntensity: 0.4, roughness: 0.4 }),
    light: new THREE.MeshStandardMaterial({ color: u.cabinet.light, emissive: u.cabinet.light, emissiveIntensity: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.sheet.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    code: new THREE.MeshStandardMaterial({ color: u.sheet.code, roughness: 0.6 }),
  };
}

// ---------- ① 机架(侧板 + 端板 + 支腿) ----------
function addFrame(group, mats) {
  const f = LASERMARK.frame;
  const g = new THREE.Group();
  g.name = '打码台机身';

  const sideTop = f.topY - f.legH / 2 || f.topY - 0.22 / 2;
  // 简化:机架 = 台面厚板 + 四支腿(与掰片台同构)
  const topPlate = mesh(new THREE.BoxGeometry(f.len, 0.05, f.wid), mats.body, { receiveShadow: true });
  topPlate.position.set(0, f.topY - 0.025, 0);
  g.add(topPlate);

  const legH = f.topY - 0.05 - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.14, legH, 0.14), mats.leg);
    leg.position.set(sx * (f.len / 2 - 0.4), legH / 2, sz * (f.wid / 2 - 0.3));
    g.add(leg);
  }

  group.add(g);
}

// ---------- ② 短输送辊道(辊轴沿 Z,顶面 = topY 承载玻璃) ----------
function addConveyor(group, mats) {
  const f = LASERMARK.frame;
  const c = LASERMARK.conveyor;
  const g = new THREE.Group();
  g.name = '输送辊道';

  const geo = new THREE.CylinderGeometry(c.rollerR, c.rollerR, c.rollerLen, 10);
  geo.rotateZ(Math.PI / 2); // 轴沿 Z
  for (let i = 0; i < c.rollerCount; i++) {
    const x = -f.len / 2 + c.rollerStart + i * c.rollerGap;
    const r = mesh(geo, mats.roller);
    r.position.set(x, f.topY - 0.03, 0);
    g.add(r);
  }

  group.add(g);
  return g; // joints.rollers 占用名已定,此处仅结构(打码台辊道无独立关节需求)
}

// ---------- ③ 龙门打标架(立柱 ×2 + 顶梁) ----------
function addGantry(group, mats) {
  const f = LASERMARK.frame;
  const g = LASERMARK.gantry;
  const gg = new THREE.Group();
  gg.name = '龙门打标架';

  // 两侧立柱(台面南北侧)
  for (const s of [-1, 1]) {
    const col = mesh(new THREE.BoxGeometry(g.colW, g.colH, g.colD), mats.col);
    col.position.set(0, f.topY + g.colH / 2 - 0.05, s * (f.wid / 2 - 0.05));
    gg.add(col);
  }
  // 顶梁(横跨台面,沿 Z;打标头沿其滑动)
  const beam = mesh(new THREE.BoxGeometry(g.beamW, g.beamH, g.beamLen), mats.beam, { receiveShadow: true });
  beam.position.set(0, f.topY + g.colH - 0.05 + g.beamH / 2, 0);
  gg.add(beam);
  // 顶梁端部警示条(安全橙,两端各一小段)
  for (const s of [-1, 1]) {
    const st = mesh(new THREE.BoxGeometry(g.beamW + 0.01, g.beamH + 0.02, 0.12), mats.stripe);
    st.position.set(0, f.topY + g.colH - 0.05 + g.beamH / 2, s * (g.beamLen / 2 - 0.06));
    gg.add(st);
  }

  group.add(gg);
  return gg;
}

// ---------- ④ 激光打标头(打标头壳 + 镜头 + 光束锥,沿顶梁 Z 往复扫描) ----------
function addHead(group, mats) {
  const f = LASERMARK.frame;
  const h = LASERMARK.head;
  const g = new THREE.Group();
  g.name = '激光打标头';

  // 打标头壳(挂顶梁下)
  const box = mesh(new THREE.BoxGeometry(h.w, h.h, h.d), mats.head);
  box.position.y = -h.h / 2 - 0.02;
  g.add(box);
  // 镜头(底部)
  const lens = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), mats.lens);
  lens.position.y = -h.h - 0.02;
  g.add(lens);
  // 光束锥(镜头下方照射玻璃:半透明绿锥 + 发光强度脉动由 main.js 驱动)
  const beamGeo = new THREE.ConeGeometry(h.beam.r * 6, h.beam.len, 8, 1, true);
  beamGeo.translate(0, -h.beam.len / 2, 0);
  beamGeo.rotateX(Math.PI); // 锥尖朝上(镜头处)、锥底朝下(玻璃面)
  const beam = mesh(beamGeo, mats.beamMat.clone());
  beam.name = '打标光束';
  beam.position.y = -h.h - 0.02 - 0.03;
  g.add(beam);

  // 打标头初始位置(顶梁下方,沿 Z 扫描)
  g.position.y = f.topY + LASERMARK.gantry.colH - 0.05 + LASERMARK.gantry.beamH;
  g.userData.beam = beam; // main.js 光束脉动用

  group.add(g);
  return g; // joints.head
}

// ---------- ⑤ 激光发生器柜(台面北侧:柜体 + 屏 + 绿色运行指示灯) ----------
function addCabinet(group, mats) {
  const c = LASERMARK.cabinet;
  const g = new THREE.Group();
  g.name = '激光发生器柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.cabinet);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.02, 0.2, 0.28), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.72, c.z);
  g.add(screen);

  const light = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), mats.light);
  light.position.set(c.x, c.h + 0.06, c.z);
  g.add(light);

  group.add(g);
}

// ---------- ⑥ 台上待打码玻璃(带深色 2D 点阵打码示意) ----------
function addSheet(group, mats) {
  const f = LASERMARK.frame;
  const s = LASERMARK.sheet;
  const g = new THREE.Group();
  g.name = '待打码玻璃';

  const sheet = mesh(new THREE.BoxGeometry(s.len, s.t, s.wid), mats.glass.clone());
  sheet.position.set(s.baseX, f.topY + s.t / 2 + 0.02, 0);
  g.add(sheet);

  // 2D 点阵打码示意(浅色玻璃面上深色方块点阵,模拟激光刻出的追溯码)
  // 6×3 点阵(留边距,位于玻璃西段 —— 打标头扫描区)
  for (let ix = 0; ix < 6; ix++) {
    for (let iz = 0; iz < 3; iz++) {
      const dot = mesh(new THREE.BoxGeometry(0.025, 0.004, 0.025), mats.code);
      dot.name = '打码点阵';
      dot.position.set(s.baseX - s.len / 2 + 0.22 + ix * 0.055, f.topY + s.t + 0.024, -0.18 + iz * 0.05);
      g.add(dot);
    }
  }

  group.add(g);
  return g; // joints.sheet
}

// ---------- 打码节拍纯函数(T-096,node 可测零 THREE) ----------
// 输入仿真时间 t(秒)与节拍配置,输出打标头扫描位置 0..1(沿顶梁 Z,0=北 1=南)
// 与光束点亮 0/1(扫描间点亮,模拟刻码作业;扫描段点亮比例见 beamF):
//   扫描段(scanF):打标头沿 Z 平滑往返(sin 扫描,无跳变);
//   光束点亮(beamF):扫描段点亮、间隙暗 —— 激光刻码间歇作业节奏。
// 非法/退化节拍配置防御:cycleDur 非有限或 ≤0 回退默认周期;scanF/beamF 非有限
// 或 ≤0 回退默认值(残缺自定义 idle 仅 {cycleDur:0} 时解构 undefined → NaN,
// 必须逐字段防御);t 非有限 → 0(相位起点)零 NaN。
export function markCycle(t, idle = LASERMARK.idle) {
  const def = LASERMARK.idle;
  const cd = Number.isFinite(idle.cycleDur) && idle.cycleDur > 0 ? idle.cycleDur : def.cycleDur;
  const scanF = Number.isFinite(idle.scanF) && idle.scanF > 0 ? idle.scanF : def.scanF;
  const beamF = Number.isFinite(idle.beamF) && idle.beamF > 0 ? idle.beamF : def.beamF;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (tt / cd) % 1; // 循环相位 0..1
  // 打标头扫描:整周期内沿 Z 往返(相位驱动 sin,扫描段外仍平滑回中)
  const scan = 0.5 - 0.5 * Math.cos((ph / Math.max(scanF, 1e-6)) * Math.PI * 2);
  // 光束点亮:扫描段点亮(扫描即刻码),间隙(ph > scanF)暗
  const beam = ph <= beamF ? 1 : 0;
  return { scan: Math.min(Math.max(scan, 0), 1), beam, phase: ph };
}

// ---------- 入口:构建激光打码台 ----------
export function createLaserMarker(scene) {
  const d = LASERMARK;
  const root = new THREE.Group();
  root.name = '激光打码台';
  const mats = createMaterials();

  addFrame(root, mats);
  addConveyor(root, mats);
  addGantry(root, mats);
  const head = addHead(root, mats);
  addCabinet(root, mats);
  const sheet = addSheet(root, mats);

  // S3 建模真实性:操作侧附件(真实激光打标机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台身南侧(相对坐标,见 LASERMARK.operator)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '激光打标机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '激光打标机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return { root, joints: { head, sheet } }; // head 打标头组(扫描+光束) / sheet 台上玻璃(微动)
}
