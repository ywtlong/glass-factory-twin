// 磨边联线前段"自动测量台"(T-123 质量巡检第 23 项):磨边联线标准首站
// 组成:① 机身框架(侧板 + 端板 + 支腿,台面 = 全线等高 topY);
//      ② 输送辊道(橡胶辊 ×6,轴沿 Z,顶面 = topY,承接切割来料);
//      ③ 靠边找正导向轮组(台面北侧竖装小轮 ×5,玻璃靠边找正 = 测量基准);
//      ④ Y 向测量门架(两侧立柱 + 顶梁 + 测量头沿顶梁 Z 往返扫描,
//         底部绿色激光测头自发光,模拟 Y 尺寸测量);
//      ⑤ 厚度测量测头(顶梁下探,间歇下探模拟厚度测量);
//      ⑥ 到位阻挡装置(东端挡块:玻璃测量时定位靠齐);
//      ⑦ 测量控制台(触控屏实时显示 L×W×T 读数 + 三色信号灯);
//      ⑧ 台上待测玻璃(浅色尺寸标注角标线,随定位微动)。
// 去品牌化:参考行业通用"自动检测台/测量台"形态(专利 CN109341619A
//      多工位免定位玻璃卧检测台"X/Y 轴测量组件 + 厚度测量组件,结果在
//      控制台实时显示并同步传磨边机" / 双直边磨边生产线"自动检测台实现
//      玻璃长宽尺寸自动检测,精度 ±0.2mm" / glas.BV 理片系统"检测台测量
//      玻璃长宽尺寸" / 兰迪"自动测量台…联线"),不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.rollers 辊道滚动(×6)、joints.head 测量头组(扫描)、
//      joints.thick 厚度测头(下探)、joints.glass 台上待测玻璃(定位微动)。
import * as THREE from 'three';
import { MEASURING } from '../../config/equipment-config.js';

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const u = MEASURING;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: u.conveyor.roller, metalness: 0.1, roughness: 0.85 }),
    wheel: new THREE.MeshStandardMaterial({ color: u.align.color, metalness: 0.5, roughness: 0.4 }),
    beam: new THREE.MeshStandardMaterial({ color: u.gantry.beam, metalness: 0.55, roughness: 0.5 }),
    stripe: new THREE.MeshStandardMaterial({ color: u.gantry.beamStripe, metalness: 0.4, roughness: 0.5 }),
    col: new THREE.MeshStandardMaterial({ color: u.gantry.col, metalness: 0.6, roughness: 0.45 }),
    head: new THREE.MeshStandardMaterial({ color: u.head.color, metalness: 0.55, roughness: 0.35 }),
    lens: new THREE.MeshStandardMaterial({ color: u.head.lens, emissive: u.head.lens, emissiveIntensity: 0.9, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.sheet.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    mark: new THREE.MeshStandardMaterial({ color: u.sheet.mark, roughness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    read: new THREE.MeshStandardMaterial({ color: u.cabinet.read, emissive: u.cabinet.read, emissiveIntensity: 0.8, roughness: 0.3 }),
  };
}

// ---------- 测量节拍纯函数(靠边找正 → Y 向扫描 → 厚度下探 → 出料) ----------
// 输入 t 与配置,输出确定性节拍状态;非法/退化配置逐字段防御零 NaN;
// main.js 待机演示与 node 冒烟共用,防实现漂移(与 molCycle/butylCycle 同族)。
export function measureCycle(t, cfg = {}) {
  const dur = Number.isFinite(cfg.cycleDur) && cfg.cycleDur > 0 ? cfg.cycleDur : 4.2;
  const amp = Number.isFinite(cfg.scanAmp) && cfg.scanAmp >= 0 ? cfg.scanAmp : 0.55;
  const c01 = (v, d) => (Number.isFinite(v) && v >= 0 ? Math.min(v, 1) : d);
  const lF = c01(cfg.locateF, 0.22);
  const sF = c01(cfg.scanF, 0.42);
  const tF = c01(cfg.thickF, 0.16);
  const tt = Number.isFinite(t) ? t : 0; // 非法 t(NaN/∞)回退 0,零 NaN
  const ph = ((tt % dur) / dur + 1) % 1; // 相位 0..1(负 t 取模安全)

  const locate = ph < lF ? 1 : 0; // 靠边找正段
  const inScan = ph >= lF && ph < lF + sF;
  const inThick = ph >= lF + sF && ph < lF + sF + tF;
  const scan = inScan ? 1 : 0;
  const thick = inThick ? 1 : 0;

  // 测量头沿顶梁 Z 线性往返(扫描段内 0→+amp→-amp→0 全宽穿越,测 Y 尺寸)
  const sLocal = inScan ? (ph - lF) / Math.max(sF, 1e-6) : 0;
  const headZ = inScan
    ? (sLocal < 0.25 ? sLocal * 4 : sLocal < 0.75 ? (2 - sLocal * 4) : sLocal * 4 - 4) * amp
    : 0;

  // 厚度测头下探(厚测段内 smoothstep 下探 0..1)
  const tLocal = inThick ? Math.min(Math.max((ph - lF - sF) / Math.max(tF, 1e-6), 0), 1) : 0;
  const thickTravel = inThick ? tLocal * tLocal * (3 - 2 * tLocal) : 0;

  // 信号灯:定位/待机绿(0),测量中黄(1),红灯仅报警不触发
  const lampIdx = scan || thick ? 1 : 0;

  return { phase: ph, locate, scan, thick, headZ, thickTravel, lampIdx };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿)----------
function addFrame(group, mats) {
  const f = MEASURING.frame;
  const g = new THREE.Group();
  g.name = '测量台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, 0.3, f.wid), mats.body, { receiveShadow: true });
    end.position.set(s * (f.len / 2 - 0.04), f.topY - 0.3 / 2 - 0.08, 0);
    g.add(end);
  }
  const legH = f.topY - sideH;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, legH, 0.1), mats.leg);
      leg.position.set(sx * (f.len / 2 - 0.25), legH / 2, sz * (f.wid / 2 - 0.3));
      g.add(leg);
    }
  }
  for (const sx of [-1, 1]) {
    const brace = mesh(new THREE.BoxGeometry(f.len - 0.4, 0.08, 0.08), mats.leg);
    brace.position.set(0, 0.15, sx * 0.5);
    g.add(brace);
  }
  group.add(g);
}

// ---------- ② 输送辊道(橡胶辊 ×6,轴沿 Z)----------
function addRollers(group, mats) {
  const c = MEASURING.conveyor;
  const f = MEASURING.frame;
  const g = new THREE.Group();
  g.name = '测量台输送辊道';
  for (let i = 0; i < c.rollerCount; i++) {
    const x = c.rollerStart + i * c.rollerGap;
    const roll = mesh(new THREE.CylinderGeometry(c.rollerR, c.rollerR, c.rollerLen, 12), mats.roller);
    roll.rotation.x = Math.PI / 2; // 轴沿 Z
    roll.position.set(x, f.topY - c.rollerR, 0);
    roll.name = `测量辊${i + 1}`;
    g.add(roll);
  }
  group.add(g);
}

// ---------- ③ 靠边找正导向轮组(台面北侧竖装小轮 ×5)----------
function addAlignWheels(group, mats) {
  const a = MEASURING.align;
  const f = MEASURING.frame;
  const g = new THREE.Group();
  g.name = '靠边导向轮组';
  for (let i = 0; i < a.count; i++) {
    const x = a.startX + i * a.gap;
    const wheel = mesh(new THREE.CylinderGeometry(a.r, a.r, a.w, 10), mats.wheel, { castShadow: false });
    wheel.rotation.z = Math.PI / 2; // 轴沿 X,立式小轮贴玻璃边
    wheel.position.set(x, f.topY + a.w / 2, a.z);
    wheel.name = `导向轮${i + 1}`;
    g.add(wheel);
  }
  group.add(g);
}

// ---------- ④ Y 向测量门架(立柱 ×2 + 顶梁 + 测量头)----------
// 返回 { g, head, thick }:g = 门架组(立柱/顶梁),head = 测量头组(沿顶梁 Z 扫描),
//   thick = 厚度测头(顶梁下探,随 head 移动)
function addGantry(group, mats) {
  const gt = MEASURING.gantry;
  const hd = MEASURING.head;
  const f = MEASURING.frame;
  const g = new THREE.Group();
  g.name = '测量门架';

  // 两侧立柱(跨台,立于台面南北两侧地坪)
  for (const s of [-1, 1]) {
    const col = mesh(new THREE.BoxGeometry(gt.colW, gt.colH, gt.colD), mats.col);
    col.position.set(gt.headX, f.topY + gt.colH / 2, s * (f.wid / 2 + 0.15));
    g.add(col);
  }
  // 顶梁(沿 Z,横跨台面)
  const beam = mesh(new THREE.BoxGeometry(gt.beamW, gt.beamH, gt.beamLen), mats.beam);
  beam.position.set(gt.headX, f.topY + gt.colH - gt.beamH / 2, 0);
  g.add(beam);
  // 顶梁警示条(安全橙)
  const stripe = mesh(new THREE.BoxGeometry(gt.beamW + 0.005, 0.03, gt.beamLen * 0.7), mats.stripe, { castShadow: false });
  stripe.position.set(gt.headX, f.topY + gt.colH - gt.beamH - 0.02, 0);
  g.add(stripe);

  // 测量头组(悬于顶梁下方,沿顶梁 Z 往复扫描 = Y 向尺寸测量)
  const head = new THREE.Group();
  head.name = '测量头';
  const shell = mesh(new THREE.BoxGeometry(hd.w, hd.h, hd.d), mats.head);
  head.add(shell);
  // 底部绿色激光测头(自发光)
  const lens = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), mats.lens, { castShadow: false });
  lens.position.y = -hd.h / 2 - 0.025;
  head.add(lens);
  head.position.set(gt.headX, f.topY + gt.colH - gt.beamH - hd.h / 2 - 0.02, 0);
  g.add(head);

  // 厚度测量测头(顶梁下探:间歇下探模拟厚度测量,随 head 沿 Z 同步)
  const thick = new THREE.Group();
  thick.name = '厚度测头';
  const probe = mesh(new THREE.CylinderGeometry(hd.thick.r, hd.thick.r, hd.thick.travel, 8),
    new THREE.MeshStandardMaterial({ color: hd.thick.color, emissive: hd.thick.color, emissiveIntensity: 0.7, roughness: 0.3 }),
    { castShadow: false });
  probe.position.y = -hd.thick.travel / 2 - 0.02;
  thick.add(probe);
  // 收起位(顶梁下):随测量头在顶梁上的 X 向位置偏置(错开激光测头,互不遮挡)
  thick.position.set(gt.headX + 0.1, f.topY + gt.colH - gt.beamH - 0.04, 0);
  g.add(thick);

  group.add(g);
  return { g, head, thick };
}

// ---------- ⑤ 到位阻挡装置(东端挡块:横跨台宽)----------
function addStopper(group, mats) {
  const st = MEASURING.stopper;
  const f = MEASURING.frame;
  const g = new THREE.Group();
  g.name = '到位阻挡装置';
  const body = mesh(new THREE.BoxGeometry(st.w, st.h, st.d), mats.body, { receiveShadow: true });
  body.position.set(st.x, f.topY + st.h / 2, st.z ?? 0);
  g.add(body);
  // 顶沿警示黄(防撞提示)
  const cap = mesh(new THREE.BoxGeometry(st.w + 0.01, 0.03, st.d + 0.01), mats.stripe, { castShadow: false });
  cap.position.set(st.x, f.topY + st.h + 0.015, st.z ?? 0);
  g.add(cap);
  group.add(g);
}

// ---------- ⑥ 测量控制台(触控屏读数 + 三色信号灯)----------
// 返回灯具数组(供 setIdle 三色灯轮换 / 探针)
function addCabinet(group, mats) {
  const c = MEASURING.cabinet;
  const g = new THREE.Group();
  g.name = '测量控制台';
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel, { receiveShadow: true });
  body.position.set(c.x, c.h / 2, c.z);
  g.add(body);
  // 触控屏(读数,自发光,朝向台侧)
  const screen = mesh(new THREE.BoxGeometry(0.26, 0.2, 0.02), mats.screen);
  screen.position.set(c.x, c.h * 0.62, c.z + c.d / 2 + 0.01);
  g.add(screen);
  // 测量读数条(屏下方,绿色自发光 = 实时 L×W×T 读数)
  const read = mesh(new THREE.BoxGeometry(0.2, 0.07, 0.02), mats.read);
  read.position.set(c.x, c.h * 0.36, c.z + c.d / 2 + 0.01);
  g.add(read);
  // 三色信号灯(柜顶)
  const lamps = [];
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: c.tower[i], emissive: c.tower[i], emissiveIntensity: 0.6, roughness: 0.3 }));
    lamp.position.set(c.x - 0.1 + i * 0.1, c.h + 0.04, c.z);
    g.add(lamp);
    lamps.push(lamp);
  }
  group.add(g);
  return lamps;
}

// ---------- ⑦ 台上待测玻璃(尺寸标注角标线)----------
function addSheet(group, mats) {
  const s = MEASURING.sheet;
  const f = MEASURING.frame;
  const g = new THREE.Group();
  g.name = '待测玻璃';
  const glass = mesh(new THREE.BoxGeometry(s.len, s.t, s.wid), mats.glass);
  glass.position.set(s.baseX, f.topY + s.t / 2, 0);
  g.add(glass);
  // 四角尺寸标注角标线(浅灰短线,示意测量)
  const hl = s.len / 2, hw = s.wid / 2, mk = 0.12;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // 沿 X 的标注短线(北/南边)
      const mx = mesh(new THREE.BoxGeometry(mk, 0.008, 0.008), mats.mark, { castShadow: false });
      mx.position.set(s.baseX + sx * (hl - mk / 2), f.topY + s.t + 0.012, sz * hw);
      g.add(mx);
      // 沿 Z 的标注短线(西/东边)
      const mz = mesh(new THREE.BoxGeometry(0.008, 0.008, mk), mats.mark, { castShadow: false });
      mz.position.set(s.baseX + sx * hl, f.topY + s.t + 0.012, sz * (hw - mk / 2));
      g.add(mz);
    }
  }
  group.add(g);
  return g;
}

// ---------- 入口:构建磨边联线前段自动测量台 ----------
export function createMeasuringTable(scene) {
  const group = new THREE.Group();
  group.name = '自动测量台';
  const mats = createMaterials();

  addFrame(group, mats);
  addRollers(group, mats);
  addAlignWheels(group, mats);
  const { g: gantry, head, thick } = addGantry(group, mats);
  addStopper(group, mats);
  const lamps = addCabinet(group, mats);
  const gGlass = addSheet(group, mats);

  // T-123:应用配置落位(磨边线西端进料端,工艺流向沿 X 向东承接切割来料)
  group.position.set(MEASURING.pos.x, 0, MEASURING.pos.z);
  if (MEASURING.pos.ry) group.rotation.y = MEASURING.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {};
  joints.rollers = [];
  group.traverse((o) => {
    if (o.name && /^测量辊\d+$/.test(o.name)) joints.rollers.push(o);
  });
  joints.head = head; // 测量头组(沿顶梁 Z 扫描)
  joints.thick = thick; // 厚度测头(顶梁下探)
  joints.glass = gGlass; // 台上待测玻璃(定位微动)
  joints.lamps = lamps; // 三色信号灯(绿/黄/红)

  return { root: group, joints, scene };
}
