// 磨边联线自动下片台(T-098):磨边联线标准尾端工位(清洗机之后)
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,辊道居中,台长沿 X 行进方向);
//      ② 辊道(橡胶辊 ×9,轴沿 X,顶面 = topY 承接清洗机出料玻璃);
//      ③ 东端定位挡块(横跨台宽挡板 + 橡胶缓冲条 + 顶沿警示黄);
//      ④ 卸片机械手(台东侧立柱式:立柱 + 回转悬臂 + 升降杆 + 吸盘架
//        (2×3 真空吸盘阵列,吸住演示玻璃),悬臂绕 Y 在台面 ↔ A 架间
//        摆动,吸盘架绕 X 平放↔竖立,把清洗后玻璃卸到 A 架上);
//      ⑤ A 型玻璃架(机械手立柱正北,斜腿 + 顶梁 + 托垫 + 竖立玻璃暂存,
//        等待 AGV 转运);
//      ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯,台西侧);
//      ⑦ 辊道上待卸玻璃(演示工件,沿 X 往复模拟清洗机送片)。
// 去品牌化:参考行业主流磨边联线自动下片台(辊道卸片 + 吸盘翻转机械手)形态,
//      与钢化线下片台(T-013)同构,不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):joints.rollers[9] 辊道滚动、
//      joints.glass 玻璃沿 X 送进、joints.arm 悬臂绕 Y 摆动、joints.lift 吸盘架
//      升降、joints.flip 吸盘架绕 X 翻转(与 arm 同相联动成取放循环)。
import * as THREE from 'three';
import { EDGEDOWN } from '../../config/equipment-config.js';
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
  const d = EDGEDOWN;
  return {
    body: new THREE.MeshStandardMaterial({ color: d.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: d.conveyor.roller, roughness: 0.85 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.3 }),
    stop: new THREE.MeshStandardMaterial({ color: d.stop.color, metalness: 0.55, roughness: 0.5 }),
    bumper: new THREE.MeshStandardMaterial({ color: d.stop.bumper, roughness: 0.9 }),
    stripe: new THREE.MeshStandardMaterial({ color: d.stop.stripe, metalness: 0.3, roughness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    cup: new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.9 }), // 真空吸盘(黑橡胶)
    hose: new THREE.MeshStandardMaterial({ color: d.manipulator.hose, metalness: 0.4, roughness: 0.6 }),
    rackFrame: new THREE.MeshStandardMaterial({ color: d.rack.frame, metalness: 0.6, roughness: 0.45 }),
    rackPad: new THREE.MeshStandardMaterial({ color: d.rack.cushion, roughness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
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
  const f = EDGEDOWN.frame;
  const g = new THREE.Group();
  g.name = '下片台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, sideH, f.wid), mats.body);
    end.position.set(s * (f.len / 2 - 0.04), sideTop, 0);
    g.add(end);
  }

  const legH = f.topY - sideH - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, legH, 0.16), mats.leg);
    leg.position.set(sx * (f.len / 2 - 0.5), sideTop - sideH / 2 - legH / 2, sz * (f.wid / 2 - 0.35));
    g.add(leg);
  }
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(f.len - 0.6, 0.08, 0.08), mats.leg);
    cross.position.set(0, 0.14, s * (f.wid / 2 - 0.45));
    g.add(cross);
  }

  group.add(g);
}

// ---------- ② 辊道(InstancedMesh:同型橡胶辊 ×9 同步滚动,玻璃沿 X 行进) ----------
// 物理特例:edge-down 玻璃沿 X 移动,圆柱轴沿 X(垂直于玻璃的厚度方向),
//   辊子沿 X 等距排布 — 与钢化/磨边线(玻璃沿 Z)的排布不同(那边圆柱轴 X,沿 Z 排布)
// 性能:9 根合 1 InstancedMesh,主循环 im.rotation.y = t * speed(轴 X → 绕 Y 转 = 滚动)
function addConveyor(group, mats) {
  const f = EDGEDOWN.frame;
  const c = EDGEDOWN.conveyor;
  const g = new THREE.Group();
  g.name = '辊道(InstancedMesh)';
  // 特例构造:圆柱轴 X + 沿 X 排布
  const geom = new THREE.CylinderGeometry(c.rollerR, c.rollerR, c.rollerLen, 12);
  const im = new THREE.InstancedMesh(geom, mats.roller, c.rollerCount);
  im.name = '输送辊(轴沿 X)';
  im.castShadow = false; im.receiveShadow = false;
  const m = new THREE.Matrix4();
  const trans = new THREE.Matrix4();
  const rotZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2); // 圆柱本地 Y → X
  for (let i = 0; i < c.rollerCount; i++) {
    const rx = c.rollerStart + i * c.rollerGap;
    trans.makeTranslation(rx, f.topY - c.rollerR, 0);
    m.copy(trans).multiply(rotZ);
    im.setMatrixAt(i, m);
  }
  im.instanceMatrix.needsUpdate = true;
  g.add(im);
  group.add(g);
  return im;
}

// ---------- ③ 东端定位挡块(支脚 + 挡板 + 橡胶缓冲条 + 顶沿警示条) ----------
function addStop(group, mats) {
  const f = EDGEDOWN.frame;
  const s = EDGEDOWN.stop;
  const g = new THREE.Group();
  g.name = '东端定位挡块';

  for (const sz of [-0.8, 0.8]) {
    const post = mesh(new THREE.BoxGeometry(0.08, s.postH, 0.08), mats.stop);
    post.position.set(s.x, f.topY + s.postH / 2, sz);
    g.add(post);
  }
  const plate = mesh(new THREE.BoxGeometry(0.06, s.h, s.wid), mats.stop, { receiveShadow: true });
  plate.position.set(s.x, f.topY + s.postH + s.h / 2, 0);
  g.add(plate);
  const bumper = mesh(new THREE.BoxGeometry(0.03, 0.04, s.wid), mats.bumper);
  bumper.position.set(s.x + 0.045, f.topY + s.postH + 0.045, 0);
  g.add(bumper);
  const stripe = mesh(new THREE.BoxGeometry(0.061, 0.04, s.wid), mats.stripe);
  stripe.position.set(s.x, f.topY + s.postH + s.h + 0.02, 0);
  g.add(stripe);

  group.add(g);
}

// ---------- ④ 卸片机械手(立柱 + 回转悬臂 + 升降杆 + 吸盘架) ----------
// 结构:立柱(台东侧)→ 悬臂组(绕 Y 摆动:0 指向台面取片,armMax 摆向北侧 A 架)
//      → 升降组(沿 Y 下探,吸盘架在悬臂末端下方)→ 吸盘架组(绕 X 平放↔竖立)。
// 返回 { arm, lift, flip } 供动画:arm.rotation.y / lift.position.y / flip.rotation.x
function addManipulator(group, mats) {
  const m = EDGEDOWN.manipulator;
  const g = new THREE.Group();
  g.name = '卸片机械手(立柱+悬臂+吸盘架)';

  // 立柱底座(钢底座板)
  const base = mesh(new THREE.BoxGeometry(0.6, 0.12, 0.6), mats.leg);
  base.position.set(m.baseX, 0.06, m.baseZ);
  g.add(base);
  // 立柱
  const col = mesh(new THREE.BoxGeometry(m.colW, m.colH, m.colW), mats.leg);
  col.position.set(m.baseX, m.colH / 2, m.baseZ);
  g.add(col);
  // 回转支承(立柱顶,支撑悬臂摆动)
  const pivot = mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 12), mats.steel);
  pivot.position.set(m.baseX, m.colH + 0.08, m.baseZ);
  g.add(pivot);

  // 悬臂组(绕 Y 摆动;悬臂沿 -X 指向台中心)
  const arm = new THREE.Group();
  arm.name = '悬臂(绕 Y 摆动)';
  arm.position.set(m.baseX, m.colH + 0.16, m.baseZ);
  // 悬臂梁(沿 -X 伸出)
  const beam = mesh(new THREE.BoxGeometry(m.armLen, m.armH, 0.18), mats.body);
  beam.position.set(-m.armLen / 2, 0, 0);
  arm.add(beam);
  // 下斜撑(立柱侧 → 悬臂中段,增强刚度)
  const braceLen = Math.hypot(1.2, 0.9);
  const brace = mesh(new THREE.BoxGeometry(braceLen, 0.08, 0.08), mats.leg);
  brace.position.set(-1.0, -0.55, 0);
  brace.rotation.z = Math.atan2(0.9, 1.2);
  arm.add(brace);
  // 末端配重(短尾 + 配重块,平衡吸盘载重)
  const tail = mesh(new THREE.BoxGeometry(0.5, m.armH, 0.18), mats.body);
  tail.position.set(0.35, 0, 0);
  arm.add(tail);
  const cw = mesh(new THREE.BoxGeometry(0.3, 0.3, 0.24), mats.leg);
  cw.position.set(0.6, 0.08, 0);
  arm.add(cw);
  // 悬臂顶沿警示条(安全黄,运动部件醒目提示)
  const stripe = mesh(new THREE.BoxGeometry(m.armLen - 0.2, 0.05, 0.185), mats.stripe);
  stripe.position.set(-m.armLen / 2 + 0.1, m.armH / 2 + 0.025, 0);
  arm.add(stripe);

  // 升降组(吸盘架在悬臂末端下方升降)
  const lift = new THREE.Group();
  lift.name = '吸盘架升降组';
  lift.position.set(-m.armLen, 0, 0);
  // 伸缩立柱(真实吸盘翻转机械手:悬臂末端固定段 → 吸盘架随动段,行程中
  //  telescoping 伸缩,始终连接臂端与吸盘架而绝不穿地;由 main.js 每帧按
  //  吸盘架相对臂端的竖向距离驱动 rodLen/rodY,几何自洽)。
  const rod = mesh(new THREE.CylinderGeometry(0.045, 0.055, 1, 10), mats.steel, { castShadow: false });
  rod.name = '伸缩立柱';
  rod.rotation.x = Math.PI / 2; // 轴沿 Z(与 X 臂/吸盘架平面垂直,呈"竖向"立柱观感)
  lift.add(rod);
  lift.userData.rod = rod; // 供 main.js 每帧伸缩

  // 吸盘架组(绕 X 翻转:平放取片 ↔ 竖立放架)
  const flip = new THREE.Group();
  flip.name = '吸盘架(绕 X 翻转)';
  // 吸盘架(不锈钢扁框,位于玻璃上方)
  const frame = mesh(new THREE.BoxGeometry(m.frameWid, 0.05, m.frameLen), mats.steel, { castShadow: false });
  frame.position.set(0, 0, 0);
  flip.add(frame);
  // 真空吸盘阵列(2×3,朝下吸玻璃上表面)
  for (let i = 0; i < m.rows; i++) {
    for (let j = 0; j < m.cols; j++) {
      const cup = mesh(new THREE.CylinderGeometry(m.cupR, m.cupR * 0.7, 0.07, 10), mats.cup, { castShadow: false });
      cup.name = '真空吸盘(黑橡胶)'; // 命名供巡检探针逐位验证(与 T-013 同构)
      cup.position.set((j - (m.cols - 1) / 2) * m.gap * 0.5, -0.055, (i - (m.rows - 1) / 2) * m.gap);
      flip.add(cup);
    }
  }
  // 真空软管(装饰,自吸盘架引向悬臂)
  const hose = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), mats.hose, { castShadow: false });
  hose.position.set(0.18, -0.35, 0);
  hose.rotation.x = 0.4;
  flip.add(hose);
  // 吸盘上的演示玻璃(随架平放↔竖立,核心看点)
  const sheet = mesh(new THREE.BoxGeometry(m.glassWid, 0.015, m.glassLen), mats.glass, { castShadow: false });
  sheet.name = '卸片玻璃(吸盘架)';
  sheet.position.set(0, -0.1, 0);
  flip.add(sheet);

  // 装配:立柱顶(世界) → 悬臂 → 升降杆 → 吸盘架
  lift.add(flip);
  arm.add(lift);
  g.add(arm);

  group.add(g);
  return { arm, lift, flip };
}

// ---------- ⑤ A 型玻璃架(斜腿 + 顶梁 + 托垫 + 竖立玻璃暂存) ----------
function addRack(group, mats) {
  const r = EDGEDOWN.rack;
  const g = new THREE.Group();
  g.name = 'A型玻璃架(卸片暂存)';

  // A 端架 ×2(斜腿沿 Z 开档,顶梁相连;A 面垂直于 X,开口朝南面向机械手)
  for (const sx of [-1, 1]) {
    const x = r.x + sx * r.w * 0.4;
    for (const sz of [-1, 1]) {
      const botZ = r.z + sz * r.depth * 0.75;
      const topZ = r.z;
      const legLen = Math.hypot(topZ - botZ, r.h);
      const leg = mesh(new THREE.BoxGeometry(0.07, legLen, 0.07), mats.rackFrame);
      leg.position.set(x, r.h / 2, (botZ + topZ) / 2);
      leg.rotation.x = Math.atan2(topZ - botZ, r.h); // 斜腿:A 形上窄下宽
      g.add(leg);
    }
  }
  // 顶梁(沿 X 连接两 A 端架顶端)
  const topBeam = mesh(new THREE.BoxGeometry(r.w * 0.8, 0.1, 0.1), mats.rackFrame);
  topBeam.position.set(r.x, r.h, r.z);
  g.add(topBeam);
  // 底部连梁(沿 X ×2,前后开档)
  for (const sz of [-1, 1]) {
    const b = mesh(new THREE.BoxGeometry(r.w * 0.8, 0.08, 0.08), mats.rackFrame);
    b.position.set(r.x, 0.1, r.z + sz * r.depth * 0.75);
    g.add(b);
  }
  // 橡胶托垫(顶梁下方,玻璃靠放处)
  const pad = mesh(new THREE.BoxGeometry(r.w * 0.7, 0.06, 0.12), mats.rackPad);
  pad.position.set(r.x, r.h - 0.08, r.z - 0.03);
  g.add(pad);
  // 架上竖立玻璃 ×count(靠放略倾,开口侧朝南)
  for (let i = 0; i < r.count; i++) {
    const sheet = mesh(new THREE.BoxGeometry(1.2, 1.5, 0.015), mats.glass, { castShadow: false });
    sheet.position.set(r.x + (i - (r.count - 1) / 2) * 0.55, 0.77, r.z - 0.35);
    sheet.rotation.x = r.lean; // 顶部向南靠向架体
    g.add(sheet);
  }

  group.add(g);
}

// ---------- ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = EDGEDOWN.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.02, 0.24, 0.34), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.72, c.z);
  g.add(screen);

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

// ---------- ⑦ 辊道上待卸玻璃(演示工件,沿 X 往复模拟清洗机送片) ----------
function addGlass(group, mats) {
  const f = EDGEDOWN.frame;
  const gl = EDGEDOWN.glass;
  const g = new THREE.Group();
  g.name = '辊道送料玻璃(沿 X 往复)';

  const sheet = mesh(new THREE.BoxGeometry(gl.len, 0.015, gl.wid), mats.glass);
  sheet.name = '下片台玻璃片';
  sheet.position.set(gl.baseX, f.topY + 0.008, 0);
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- 下片节拍纯函数(T-098,node 可测零 THREE) ----------
// 输入仿真时间 t(秒)与节拍配置,输出机械手取放循环的驱动量:
//   feed 送片相位(0..1:玻璃沿 X 送入台面,吸盘架平放待命)
//   rise 抬升相位(0..1:吸盘架抬起 + 绕 X 翻至竖立)
//   swing 摆架相位(0..1:悬臂绕 Y 从台面摆向 A 架)
//   drop 放片相位(0..1:吸盘架下降放片入架)
// 节拍语义(真实下片台作业):送片吸片(feedF)→ 抬升翻转(riseF)→ 摆架(swingF)
//   → 放片(dropF)→ 回位(dropF..1:吸盘架抬起 → 悬臂摆回台面 → 平放下降)。
// 非法/退化节拍配置防御:cycleDur 非有限或 ≤0 回退默认周期;各段比例非有限
//   或 ≤0 回退默认值(残缺自定义 idle 仅 {cycleDur:0} 时解构 undefined → NaN,
//   必须逐字段防御);t 非有限 → 0(相位起点)零 NaN。
export function downCycle(t, idle = EDGEDOWN.idle) {
  const def = EDGEDOWN.idle;
  const num = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const cd = num(idle.cycleDur, def.cycleDur);
  const feedF = num(idle.feedF, def.feedF);
  const riseF = num(idle.riseF, def.riseF);
  const swingF = num(idle.swingF, def.swingF);
  const dropF = num(idle.dropF, def.dropF);
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (tt / cd) % 1; // 循环相位 0..1
  // 各段内线性相位(smoothstep 缓动,无跳变)
  const seg = (p0, p1) => {
    const x = Math.min(Math.max((ph - p0) / Math.max(p1 - p0, 1e-6), 0), 1);
    return x * x * (3 - 2 * x); // smoothstep
  };
  // 送片:玻璃沿 X 进台(feed 段推进,之后保持)
  const feed = ph <= feedF ? seg(0, feedF) : 1;
  // 抬升翻转:吸盘架抬起(升距 0..1),同时绕 X 翻至竖立(角 0..π/2)
  const rise = ph >= feedF && ph < riseF ? seg(feedF, riseF) : ph >= riseF ? 1 : 0;
  // 摆架:悬臂绕 Y 从台面(0)摆向 A 架(armMax)
  const swing = ph >= riseF && ph < swingF ? seg(riseF, swingF) : ph >= swingF ? 1 : 0;
  // 放片:吸盘架下降放片(升距 1..0)
  const drop = ph >= swingF && ph < dropF ? 1 - seg(swingF, dropF) : ph >= dropF ? 0 : 1;
  return { feed, rise, swing, drop, phase: ph };
}

// ---------- 入口:构建磨边联线自动下片台 ----------
export function createEdgeDown(scene) {
  const d = EDGEDOWN;
  const root = new THREE.Group();
  root.name = '磨边联线自动下片台';
  const mats = createMaterials();

  addFrame(root, mats);
  const rollers = addConveyor(root, mats);
  addStop(root, mats);
  const manipulator = addManipulator(root, mats);
  addRack(root, mats);
  addCabinet(root, mats);
  const glass = addGlass(root, mats);

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return {
    root,
    joints: {
      rollers, // 辊道滚动
      glass, // 玻璃沿 X 送进
      arm: manipulator.arm, // 悬臂绕 Y 台↔架摆动
      lift: manipulator.lift, // 吸盘架升降
      flip: manipulator.flip, // 吸盘架绕 X 平放↔竖立
    },
  };
}
