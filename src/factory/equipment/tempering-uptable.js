// 钢化线上片台(T-010):辊道输送 + 定位挡板 + 翻片机构
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,辊道居中,台长沿 Z 行进方向);
//      ② 辊道(橡胶辊 ×11,轴沿 X,顶面 = topY 承载玻璃,玻璃沿 Z 向北送料);
//      ③ 侧导向轨(辊道两侧沿 Z 长条 + 支脚,约束玻璃行进);
//      ④ 翻片机构(台尾南端:翻转轴 + 轴承座 + 翻板 + 板底加强筋 + 板上玻璃,
//        翻板绕 X 轴立/平翻转,把 AGV 送来的竖直玻璃"放平"落到辊道面);
//      ⑤ 定位挡板(台头北端:横跨台宽的挡板 + 橡胶缓冲条 + 顶沿警示黄);
//      ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯,台西侧);
//      ⑦ 辊道上玻璃(演示工件,沿 Z 往复模拟向炉送片)。
// 去品牌化:参考行业主流钢化线上片台(翻板落片 + 辊道 + 定位挡板)形态,不含品牌标识。
// 关节(供 T-037 输送仿真 / T-035 骨骼封装复用):joints.rollers[11] 辊道滚动、
//      joints.flip 翻片机构绕 X 翻转、joints.flipSheet 翻板上玻璃(T-091 送片衔接
//      显隐用)、joints.glass 玻璃沿 Z 往复(送料动线)。
import * as THREE from 'three';
import { UPTABLE } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化:同型辊合 1 InstancedMesh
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
  const u = UPTABLE;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: u.conveyor.roller, roughness: 0.85 }),
    guide: new THREE.MeshStandardMaterial({ color: u.guide.color, metalness: 0.75, roughness: 0.3 }),
    plate: new THREE.MeshStandardMaterial({ color: u.flip.plate, metalness: 0.55, roughness: 0.5 }),
    rib: new THREE.MeshStandardMaterial({ color: u.flip.rib, metalness: 0.6, roughness: 0.45 }),
    bearing: new THREE.MeshStandardMaterial({ color: u.flip.bearing, metalness: 0.75, roughness: 0.3 }),
    stop: new THREE.MeshStandardMaterial({ color: u.stop.color, metalness: 0.55, roughness: 0.5 }),
    bumper: new THREE.MeshStandardMaterial({ color: u.stop.bumper, roughness: 0.9 }),
    stripe: new THREE.MeshStandardMaterial({ color: u.stop.stripe, metalness: 0.3, roughness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.glass.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿 + 横撑) ----------
function addFrame(group, mats) {
  const f = UPTABLE.frame;
  const g = new THREE.Group();
  g.name = '上片台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  // 两侧长侧板(沿 Z,围出辊道槽)
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(0.08, sideH, f.len), mats.body, { receiveShadow: true });
    side.position.set(s * (f.wid / 2 - 0.04), sideTop, 0);
    g.add(side);
  }
  // 两端板(封口,略低于侧板,留进出料口感)
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(f.wid, sideH, 0.08), mats.body);
    end.position.set(0, sideTop, s * (f.len / 2 - 0.04));
    g.add(end);
  }

  // 支腿 ×4(侧板下方至地面)
  const legH = f.topY - sideH - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, legH, 0.16), mats.leg);
    leg.position.set(sx * (f.wid / 2 - 0.35), sideTop - sideH / 2 - legH / 2, sz * (f.len / 2 - 0.5));
    g.add(leg);
  }

  // 底部横撑(沿 Z 两根,稳固机身)
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(0.08, 0.08, f.len - 0.6), mats.leg);
    cross.position.set(s * (f.wid / 2 - 0.45), 0.14, 0);
    g.add(cross);
  }

  group.add(g);
}

// ---------- ② 辊道(InstancedMesh:同型橡胶辊合 1 mesh,11 根同步滚动) ----------
// 物理:玻璃沿 Z 行进 → 辊轴须垂直于行进方向 → 圆柱轴沿 X
// 性能:N 根合 1 InstancedMesh,主循环 im.rotation.x = t * speed 单赋值
function addConveyor(group, mats) {
  const f = UPTABLE.frame;
  const c = UPTABLE.conveyor;
  const g = new THREE.Group();
  g.name = '辊道(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: c.rollerStart,
    topY: f.topY, axis: 'x', mat: mats.roller, segments: 12,
  });
  g.add(im);
  group.add(g);
  return im;
}

// ---------- ③ 侧导向轨(辊道两侧沿 Z 长条 + 支脚) ----------
function addGuides(group, mats) {
  const f = UPTABLE.frame;
  const d = UPTABLE.guide;
  const g = new THREE.Group();
  g.name = '侧导向轨';

  const railLen = 5.0; // 导轨长(覆盖辊道中段,两端让位翻片/挡板)
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(0.05, 0.06, railLen), mats.guide);
    rail.position.set(s * d.x, f.topY + d.y, 0.5);
    g.add(rail);
    // 导轨支脚 ×3(台面 → 导轨,跨辊道侧)
    for (const sz of [-1.5, 0.5, 2.5]) {
      const post = mesh(new THREE.BoxGeometry(0.04, d.y, 0.04), mats.guide);
      post.position.set(s * d.x, f.topY + d.y / 2, sz);
      g.add(post);
    }
  }

  group.add(g);
}

// ---------- ④ 翻片机构(台尾南端:翻转轴 + 轴承座 + 翻板 + 板上玻璃) ----------
// 翻板绕 X 轴(台尾横轴)翻转:立起(近竖直,接 AGV 竖放的玻璃)→ 翻平(玻璃落到辊道面)。
// 结构:pivot 组 = 翻板 + 板底加强筋 + 玻璃(整体绕 X 翻转);轴承座 + 翻转轴为静态台架。
function addFlip(group, mats) {
  const f = UPTABLE.frame;
  const fl = UPTABLE.flip;
  const g = new THREE.Group();
  g.name = '翻片机构(台尾)';

  const pivotY = f.topY - fl.t / 2; // 翻转轴高:翻板平放时板面恰在 topY
  // 轴承座 ×2(台尾横轴两端,支于地面)
  for (const s of [-1, 1]) {
    const pedestal = mesh(new THREE.BoxGeometry(0.22, 0.35, 0.14), mats.rib);
    pedestal.position.set(s * (fl.wid / 2 - 0.25), pivotY - 0.175 - 0.03, fl.pivotZ);
    g.add(pedestal);
  }
  // 翻转轴(沿 X,架在轴承座之间,供翻板铰接)
  const axle = mesh(new THREE.CylinderGeometry(0.035, 0.035, fl.wid + 0.1, 10), mats.bearing);
  axle.rotation.z = Math.PI / 2; // 轴沿 X
  axle.position.set(0, pivotY, fl.pivotZ);
  g.add(axle);

  // 翻板组件(绕 X 翻转;本地:板南缘 = z 0 落在翻转轴上)
  const pivot = new THREE.Group();
  pivot.name = '翻板(绕 X 翻转)';
  // 板面(平放时板面顶 = 本地 y0 = topY;板中心置本地 z -len/2)
  const plate = mesh(new THREE.BoxGeometry(fl.wid, fl.t, fl.len), mats.plate, { receiveShadow: true });
  plate.position.set(0, 0, -fl.len / 2);
  pivot.add(plate);
  // 板底加强筋 ×2(沿 X,增强翻板刚度)
  for (const s of [-1, 1]) {
    const rib = mesh(new THREE.BoxGeometry(0.06, 0.12, fl.len - 0.2), mats.rib);
    rib.position.set(s * (fl.wid / 2 - 0.3), -fl.t / 2 - 0.06, -fl.len / 2);
    pivot.add(rib);
  }
  // 板上玻璃(演示工件,随板立/平翻转;材质独立克隆 —— T-091 辊道送料玻璃
  // 进炉时 opacity 淡出,不得影响翻板上玻璃)
  const sheet = mesh(new THREE.BoxGeometry(fl.glassLen, 0.015, fl.glassWid), mats.glass.clone());
  sheet.name = '翻片玻璃';
  sheet.position.set(0, fl.t / 2 + 0.008, -fl.len / 2 + 0.05);
  pivot.add(sheet);

  pivot.position.set(0, pivotY, fl.pivotZ);
  g.add(pivot);

  group.add(g);
  return { pivot, sheet }; // joints.flip = pivot(绕 X 立/平翻转)/ joints.flipSheet = 板上玻璃(送片衔接显隐用)
}

// ---------- ⑤ 定位挡板(台头北端:支脚 + 挡板 + 橡胶缓冲条 + 顶沿警示条) ----------
function addStop(group, mats) {
  const f = UPTABLE.frame;
  const s = UPTABLE.stop;
  const g = new THREE.Group();
  g.name = '定位挡板(台头)';

  // 支脚 ×2(台面以上)
  for (const sx of [-0.95, 0.95]) {
    const post = mesh(new THREE.BoxGeometry(0.08, s.postH, 0.08), mats.stop);
    post.position.set(sx, f.topY + s.postH / 2, s.z);
    g.add(post);
  }
  // 挡板(横跨台宽,玻璃送抵后对齐定位)
  const plate = mesh(new THREE.BoxGeometry(s.wid, s.h, 0.06), mats.stop, { receiveShadow: true });
  plate.position.set(0, f.topY + s.postH + s.h / 2, s.z);
  g.add(plate);
  // 橡胶缓冲条(挡板朝玻璃侧,防碰伤玻璃边)
  const bumper = mesh(new THREE.BoxGeometry(s.wid, 0.05, 0.03), mats.bumper);
  bumper.position.set(0, f.topY + s.postH + 0.055, s.z + 0.045);
  g.add(bumper);
  // 顶沿警示条(安全黄,醒目提示)
  const stripe = mesh(new THREE.BoxGeometry(s.wid, 0.05, 0.061), mats.stripe);
  stripe.position.set(0, f.topY + s.postH + s.h + 0.025, s.z);
  g.add(stripe);

  group.add(g);
}

// ---------- ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = UPTABLE.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.02, 0.24, 0.34), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.72, c.z); // 屏朝东(台侧操作位)
  g.add(screen);

  // 三色信号灯(绿/黄/红,柜顶竖排)
  c.tower.forEach((color, i) => {
    const lamp = mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }),
    );
    lamp.position.set(c.x, c.h + 0.1 + i * 0.09, c.z);
    g.add(lamp);
  });

  group.add(g);
}

// ---------- ⑦ 辊道上玻璃(演示工件,沿 Z 往复模拟向炉送片) ----------
function addGlass(group, mats) {
  const f = UPTABLE.frame;
  const gl = UPTABLE.glass;
  const g = new THREE.Group();
  g.name = '辊道送料玻璃(沿 Z 往复)';

  const sheet = mesh(new THREE.BoxGeometry(gl.len, 0.015, gl.wid), mats.glass);
  sheet.name = '上片台玻璃片';
  sheet.position.set(0, f.topY + 0.008, gl.baseZ);
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- 入口:构建钢化线上片台 ----------
export function createTemperingUptable(scene) {
  const u = UPTABLE;
  const root = new THREE.Group();
  root.name = '钢化线上片台';
  const mats = createMaterials();

  addFrame(root, mats);
  const rollers = addConveyor(root, mats);
  addGuides(root, mats);
  const { pivot, sheet } = addFlip(root, mats);
  addStop(root, mats);
  addCabinet(root, mats);
  const glass = addGlass(root, mats);

  // S3 建模真实性:操作侧附件(真实上片台 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台体西侧(相对坐标,见 UPTABLE.operator;台长沿 Z 玻璃向北行进)
  if (u.operator && u.operator.enabled !== false) {
    const oc = u.operator;
    const console1 = createOperatorConsole({ label: '上片台', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '上片台', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(u.pos.x, 0, u.pos.z);
  if (u.pos.ry) root.rotation.y = u.pos.ry;

  scene.add(root);
  return { root, joints: { rollers, flip: pivot, flipSheet: sheet, glass } }; // rollers[11] 滚动 / flip 立平翻转 / flipSheet 板上玻璃 / glass 沿 Z 往复
}
