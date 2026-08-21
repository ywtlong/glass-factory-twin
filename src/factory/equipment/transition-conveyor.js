// 夹胶线过渡输送机(T-121 巡检第 21 项):合片室与真空辊压机之间的标准衔接输送设备
// 组成:① 机身框架(侧板 + 端板 + 支腿,台面 = 全线等高 topY);
//      ② 输送辊道(橡胶辊 ×9,轴沿 Z,顶面 = topY,承接合片完成夹层单元);
//      ③ 两侧护栏(安全警示黄,防玻璃滑落);
//      ④ 台上过渡夹层单元(下玻璃 + PVB + 上玻璃,与合片室/辊压机同款,
//         随输送节拍沿 X 往复 —— 高速转送离室 → 变速与辊压机同速进机);
//      ⑤ 变频电控箱(触控屏 + 变频调速数显 + 三色信号灯,机架南侧操作位)。
// 去品牌化:参考行业主流夹胶线过渡输送机(GD2500"卧式框架结构…主传送为链传送,
//      传送速度为变频调速数字显示")通用形态,不含品牌标识。
// 工艺语义(中玻网):"在经过过渡输送台进入辊压机。由于辊压的速度较慢、合片速度
//      快、过渡台主要起到减轻合片室压力的作用";兰迪"合片定位后自动高速经过渡
//      输送段传送至初压机前端,然后自动变速与初压机同速运行" —— 夹胶线标准
//      组成第 5 项,消除"合片室 → 辊压机"之间的输送断头。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.rollers 辊道滚动(×9)、joints.glass 台上过渡玻璃(沿 X 输送微动)。
import * as THREE from 'three';
import { TRANSFER } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const u = TRANSFER;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.1, roughness: 0.85 }),
    rail: new THREE.MeshStandardMaterial({ color: u.conveyor.rail, metalness: 0.4, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.glass.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    pvb: new THREE.MeshStandardMaterial({
      color: u.glass.pvbColor,
      transparent: true,
      opacity: u.glass.pvbOpacity,
      metalness: 0,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    speed: new THREE.MeshStandardMaterial({ color: u.cabinet.speed, emissive: u.cabinet.speed, emissiveIntensity: 0.7, roughness: 0.3 }),
  };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿)----------
// 与 IGOUT 输出台同构:两侧长侧板围出台面槽 + 两端短端板让位辊道 + 支腿 ×4 + 底部横撑
function addFrame(group, mats) {
  const f = TRANSFER.frame;
  const g = new THREE.Group();
  g.name = '过渡输送机机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  // 两侧长侧板(沿 X,围出台面槽)
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  // 两端短端板(沿 Z,仅下部小段,让位辊道)
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, 0.3, f.wid), mats.body, { receiveShadow: true });
    end.position.set(s * (f.len / 2 - 0.04), f.topY - 0.3 / 2 - 0.08, 0);
    g.add(end);
  }
  // 支腿 ×4(角位)
  const legH = f.topY - sideH; // 支腿从侧板下沿到地坪
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, legH, 0.1), mats.leg);
      leg.position.set(sx * (f.len / 2 - 0.3), legH / 2, sz * (f.wid / 2 - 0.35));
      g.add(leg);
    }
  }
  // 底部横撑(两段,防倾覆)
  for (const sx of [-1, 1]) {
    const brace = mesh(new THREE.BoxGeometry(f.len - 0.5, 0.08, 0.08), mats.leg);
    brace.position.set(0, 0.15, sx * 0.6);
    g.add(brace);
  }
  group.add(g);
}

// ---------- ② 输送辊道(InstancedMesh:9 根橡胶辊合 1 mesh,同步滚动) ----------
// 性能:9 根同型 CylinderGeometry 共享,主循环 im.rotation.y = t * speed(轴 Z → 绕 Y 转 = 滚动)
//   原逐 mesh 收集 joints.rollers 的模式不再适用(InstancedMesh 整体 1 个引用),
//   改在 createTransfer 处直接把 addRollers 返回值赋给 joints.rollers
function addRollers(group, mats) {
  const c = TRANSFER.conveyor;
  const f = TRANSFER.frame;
  const g = new THREE.Group();
  g.name = '过渡输送辊道(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: c.rollerStart,
    topY: f.topY, axis: 'z', mat: mats.roller, segments: 14,
  });
  g.add(im);
  group.add(g);
  return im; // joints.rollers 直接 = im(替代原 traverse 收集)
}

// ---------- ③ 两侧护栏(安全警示黄,沿 X 通长 + 端部短段)----------
function addGuardrails(group, mats) {
  const c = TRANSFER.conveyor;
  const f = TRANSFER.frame;
  const g = new THREE.Group();
  g.name = '输送护栏';
  const railH = c.railH;
  // 两侧沿 X 通长护栏(顶面略高于辊道顶,防玻璃滑落)
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(f.len - 0.2, railH, 0.03), mats.rail, { castShadow: false });
    rail.position.set(0, f.topY + railH / 2, s * (f.wid / 2 + 0.02));
    g.add(rail);
    // 护栏支柱 ×2(端部,黄黑警示语义由护栏色承担)
    for (const sx of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.04, railH, 0.04), mats.rail, { castShadow: false });
      post.position.set(sx * (f.len / 2 - 0.12), f.topY + railH / 2, s * (f.wid / 2 + 0.02));
      g.add(post);
    }
  }
  group.add(g);
}

// ---------- ④ 台上过渡夹层单元(下玻璃 + PVB + 上玻璃,与合片室同款)----------
function addStack(group, mats) {
  const gl = TRANSFER.glass;
  const f = TRANSFER.frame;
  const g = new THREE.Group();
  g.name = '过渡夹层单元';

  const lower = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  lower.position.set(0, f.topY + gl.t / 2, 0);
  g.add(lower);

  const pvb = mesh(new THREE.BoxGeometry(gl.len, gl.pvbT, gl.wid), mats.pvb);
  pvb.position.set(0, f.topY + gl.t + gl.pvbT / 2, 0);
  g.add(pvb);

  const upper = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  upper.position.set(0, f.topY + gl.t * 2 + gl.pvbT + gl.t / 2, 0);
  g.add(upper);

  group.add(g);
  return g;
}

// ---------- ⑤ 变频电控箱(触控屏 + 变频调速数显 + 三色信号灯)----------
function addCabinet(group, mats) {
  const c = TRANSFER.cabinet;
  const g = new THREE.Group();
  g.name = '变频电控箱';
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel, { receiveShadow: true });
  body.position.set(c.x, c.h / 2, c.z);
  g.add(body);
  // 触控屏(箱正面,面朝台侧)
  const screen = mesh(new THREE.BoxGeometry(0.24, 0.18, 0.02), mats.screen);
  screen.position.set(c.x + 0.02, c.h * 0.62, c.z + c.d / 2 + 0.01);
  g.add(screen);
  // 变频调速数显(触控屏下方,蓝色自发光 = 变频调速数字显示,GD2500)
  const speed = mesh(new THREE.BoxGeometry(0.18, 0.08, 0.02), mats.speed);
  speed.position.set(c.x + 0.02, c.h * 0.38, c.z + c.d / 2 + 0.01);
  g.add(speed);
  // 三色信号灯(箱顶)
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: c.tower[i], emissive: c.tower[i], emissiveIntensity: 0.6, roughness: 0.3 }));
    lamp.position.set(c.x - 0.1 + i * 0.1, c.h + 0.04, c.z);
    g.add(lamp);
  }
  group.add(g);
}

// ---------- 入口:构建夹胶线过渡输送机 ----------
export function createTransitionConveyor(scene) {
  const group = new THREE.Group();
  group.name = '过渡输送机';
  const mats = createMaterials();

  addFrame(group, mats);
  const rollersIM = addRollers(group, mats);
  addGuardrails(group, mats);
  const gGlass = addStack(group, mats); // 台上过渡夹层单元(返回组)
  addCabinet(group, mats);

  // T-121:应用配置落位(合片室东墙 21.5 与辊压机西端 30 之间,工艺流向沿 X 向东承接)
  group.position.set(TRANSFER.pos.x, 0, TRANSFER.pos.z);
  if (TRANSFER.pos.ry) group.rotation.y = TRANSFER.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {};
  joints.rollers = rollersIM; // 单个 InstancedMesh(原 9 个 mesh 数组)
  joints.glass = gGlass;

  return { root: group, joints, scene };
}
