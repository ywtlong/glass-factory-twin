// 钢化线下片台(T-013):辊道卸片台 + 卸片机械手(吸盘翻转)+ A 型玻璃架
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,辊道居中,台长沿 Z 行进方向);
//      ② 辊道(橡胶辊 ×9,轴沿 X,顶面 = topY 承接急冷段出炉玻璃);
//      ③ 北端定位挡块(横跨台宽挡板 + 橡胶缓冲条 + 顶沿警示黄);
//      ④ 卸片机械手(台东侧立柱式:立柱 + 回转悬臂 + 升降杆 + 吸盘架
//        (2×3 真空吸盘阵列,吸住演示玻璃),悬臂绕 Y 在台面 ↔ A 架间
//        摆动,吸盘架绕 X 平放↔倾斜,把出炉玻璃卸到 A 架上);
//      ⑤ A 型玻璃架(机械手立柱正南,斜腿 + 顶梁 + **聚氨酯滚棒托垫** + 竖立玻璃暂存;
//         MP-12 由平板托垫升级为 PU 滚棒组,溯源 docs/modeling-provenance.md §3.2#12);
//      ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯,台西侧);
//      ⑦ 辊道上待卸玻璃(演示工件,沿 Z 往复模拟出炉送片)。
// 去品牌化:参考行业主流钢化线下片台(辊道卸片 + 吸盘翻转机械手)形态,不含品牌标识。
// 关节(供 T-040 出炉卸片动画 / T-035 骨骼封装复用):joints.rollers[9] 辊道滚动、
//      joints.glass 玻璃沿 Z 送进、joints.arm 悬臂绕 Y 摆动、joints.lift 吸盘架升降、
//      joints.flip 吸盘架绕 X 翻转(与 arm 同相联动成取放循环)。
import * as THREE from 'three';
import { DOWNTABLE } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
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
  const d = DOWNTABLE;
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
    // MP-12:托垫升级为聚氨酯滚棒(靠放面滚棒组 + 底承滚棒组;溯源 §3.2#12)
    rackPad: new THREE.MeshStandardMaterial({ color: d.rack.roller.color, roughness: 0.6, metalness: 0.05 }),
    rackShaft: new THREE.MeshStandardMaterial({ color: d.rack.roller.shaft, metalness: 0.75, roughness: 0.3 }),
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
  const f = DOWNTABLE.frame;
  const g = new THREE.Group();
  g.name = '下片台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(0.08, sideH, f.len), mats.body, { receiveShadow: true });
    side.position.set(s * (f.wid / 2 - 0.04), sideTop, 0);
    g.add(side);
  }
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(f.wid, sideH, 0.08), mats.body);
    end.position.set(0, sideTop, s * (f.len / 2 - 0.04));
    g.add(end);
  }

  const legH = f.topY - sideH - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, legH, 0.16), mats.leg);
    leg.position.set(sx * (f.wid / 2 - 0.35), sideTop - sideH / 2 - legH / 2, sz * (f.len / 2 - 0.5));
    g.add(leg);
  }
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(0.08, 0.08, f.len - 0.6), mats.leg);
    cross.position.set(s * (f.wid / 2 - 0.45), 0.14, 0);
    g.add(cross);
  }

  group.add(g);
}

// ---------- ② 辊道(InstancedMesh:N 根橡胶辊合 1 mesh,同步滚动) ----------
// 性能:玻璃沿 Z 移动,圆柱轴沿 X(滚动方向 = Z);主循环 im.rotation.x = t * speed
function addConveyor(group, mats) {
  const f = DOWNTABLE.frame;
  const c = DOWNTABLE.conveyor;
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

// ---------- ③ 北端定位挡块(支脚 + 挡板 + 橡胶缓冲条 + 顶沿警示条) ----------
function addStop(group, mats) {
  const f = DOWNTABLE.frame;
  const s = DOWNTABLE.stop;
  const g = new THREE.Group();
  g.name = '北端定位挡块';

  for (const sx of [-0.9, 0.9]) {
    const post = mesh(new THREE.BoxGeometry(0.08, s.postH, 0.08), mats.stop);
    post.position.set(sx, f.topY + s.postH / 2, s.z);
    g.add(post);
  }
  const plate = mesh(new THREE.BoxGeometry(s.wid, s.h, 0.06), mats.stop, { receiveShadow: true });
  plate.position.set(0, f.topY + s.postH + s.h / 2, s.z);
  g.add(plate);
  const bumper = mesh(new THREE.BoxGeometry(s.wid, 0.04, 0.03), mats.bumper);
  bumper.position.set(0, f.topY + s.postH + 0.045, s.z + 0.045);
  g.add(bumper);
  const stripe = mesh(new THREE.BoxGeometry(s.wid, 0.04, 0.061), mats.stripe);
  stripe.position.set(0, f.topY + s.postH + s.h + 0.02, s.z);
  g.add(stripe);

  group.add(g);
}

// ---------- ④ 卸片机械手(立柱 + 回转悬臂 + 升降杆 + 吸盘架) ----------
// 结构:立柱(台东侧)→ 悬臂组(绕 Y 摆动:0 指向台面取片,-armMax 摆向南侧 A 架)
//      → 升降组(沿 Y 下探,吸盘架在悬臂末端下方)→ 吸盘架组(绕 X 平放↔倾斜)。
// 返回 { arm, lift, flip } 供动画:arm.rotation.y / lift.position.y / flip.rotation.x
function addManipulator(group, mats) {
  const m = DOWNTABLE.manipulator;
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
  // 升降杆(悬臂末端 → 吸盘架,模拟伸缩立柱)
  const rod = mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.6, 10), mats.steel, { castShadow: false });
  rod.position.set(0, -0.8, 0);
  lift.add(rod);

  // 吸盘架组(绕 X 翻转:平放取片 ↔ 倾斜放片)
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
      cup.position.set((j - (m.cols - 1) / 2) * m.gap, -0.055, (i - (m.rows - 1) / 2) * m.gap * 0.5);
      flip.add(cup);
    }
  }
  // 真空软管(装饰,自吸盘架引向悬臂)
  const hose = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), mats.hose, { castShadow: false });
  hose.position.set(0.18, -0.35, 0);
  hose.rotation.x = 0.4;
  flip.add(hose);
  // 吸盘上的演示玻璃(随架平放↔倾斜,核心看点)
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

// ---------- A 架聚氨酯滚棒(MP-12,U-13 溯源 §3.2#12,台账 docs/modeling-provenance.md) ----------
// 官方依据:NSMC A-Frame Glass Rack"支撑面 dunnage/padding 可选 Soft Rubber pads、
//   HDPE & UHMW、Urethane pads";Nobler A-Frame Storage Rack"所有接触点配橡胶防滑
//   缓冲垫";钢制 A 型架构成"base + triangular braces + top beams + intermediate beams
//   + positioning rods"。
// 形态:取消平板托垫,改铺**聚氨酯滚棒** —— 靠放面 3 根滚棒(轴沿 X,沿 Z 斜向排布,
//   玻璃面沿滚棒滑入)+ 底承面 5 根短滚棒(轴沿 X,沿架宽排布,托住玻璃下缘),
//   靠放面滚棒两端带不锈钢轴头。
function addRackRollers(g, mats, r) {
  const rl = r.roller;
  const gRoll = new THREE.Group();
  gRoll.name = 'A架聚氨酯滚棒';

  // ① 靠放面滚棒组(顶梁下方:玻璃面靠放处,轴沿 X)
  for (let i = 0; i < rl.backN; i++) {
    const z = r.z - 0.03 - (i - (rl.backN - 1) / 2) * rl.backGap;
    const roll = mesh(new THREE.CylinderGeometry(rl.backR, rl.backR, rl.backLen, 12), mats.rackPad);
    roll.rotation.z = Math.PI / 2; // 轴沿 X
    roll.position.set(r.x, r.h - 0.09, z);
    gRoll.add(roll);
    // 两端轴头(不锈钢)
    for (const sx of [-1, 1]) {
      const stub = mesh(new THREE.CylinderGeometry(rl.backR * 0.35, rl.backR * 0.35, 0.05, 8), mats.rackShaft);
      stub.rotation.z = Math.PI / 2;
      stub.position.set(r.x + sx * (rl.backLen / 2 + 0.022), r.h - 0.09, z);
      gRoll.add(stub);
    }
  }

  // ② 底承滚棒组(前底梁上:托住玻璃下缘,轴沿 X,沿架宽排布)
  const baseY = 0.1 + rl.baseR;
  for (let i = 0; i < rl.baseN; i++) {
    const x = r.x - ((rl.baseN - 1) / 2) * rl.baseGap + i * rl.baseGap;
    const roll = mesh(new THREE.CylinderGeometry(rl.baseR, rl.baseR, rl.baseGap * 0.8, 10), mats.rackPad);
    roll.rotation.z = Math.PI / 2; // 轴沿 X → 玻璃沿 Z 推入时滚动
    roll.position.set(x, baseY, r.z + r.depth * 0.75);
    gRoll.add(roll);
  }

  g.add(gRoll);
  return gRoll;
}

// ---------- ⑤ A 型玻璃架(斜腿 + 顶梁 + 聚氨酯滚棒 + 竖立玻璃暂存) ----------
function addRack(group, mats) {
  const r = DOWNTABLE.rack;
  const g = new THREE.Group();
  g.name = 'A型玻璃架(卸片暂存)';

  // A 端架 ×2(斜腿沿 Z 开档,顶梁相连;A 面垂直于 X,开口朝北面向机械手)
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
  // MP-12:托垫升级为聚氨酯滚棒(靠放面滚棒组 + 底承滚棒组;溯源 §3.2#12)
  addRackRollers(g, mats, r);
  // 架上竖立玻璃 ×count(靠放略倾,开口侧朝北)
  for (let i = 0; i < r.count; i++) {
    const sheet = mesh(new THREE.BoxGeometry(1.2, 1.5, 0.015), mats.glass, { castShadow: false });
    sheet.position.set(r.x + (i - (r.count - 1) / 2) * 0.55, 0.77, r.z + 0.35);
    sheet.rotation.x = -r.lean; // 顶部向南靠向架体
    g.add(sheet);
  }

  group.add(g);
}

// ---------- ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = DOWNTABLE.cabinet;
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

// ---------- ⑦ 辊道上待卸玻璃(演示工件,沿 Z 往复模拟出炉送片) ----------
function addGlass(group, mats) {
  const f = DOWNTABLE.frame;
  const gl = DOWNTABLE.glass;
  const g = new THREE.Group();
  g.name = '辊道送料玻璃(沿 Z 往复)';

  const sheet = mesh(new THREE.BoxGeometry(gl.wid, 0.015, gl.len), mats.glass);
  sheet.name = '下片台玻璃片';
  sheet.position.set(0, f.topY + 0.008, 0);
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- ⑧ 出片质检检查灯(门式灯架 + 白光灯管) ----------
// 真实钢化线下片台出片处标准工位:出炉玻璃经灯光检查架下目检表面
// (风斑/应力斑/划伤)。门架横跨辊道北端,灯管自发光斜照台面,夜间
// 档与整体照明呼应(不投影保性能)。
function addInspectLight(group) {
  const l = DOWNTABLE.inspectLight;
  const g = new THREE.Group();
  g.name = '出片质检检查灯(门架+灯管)';

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.55, roughness: 0.5 });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: l.color,
    emissive: l.color,
    emissiveIntensity: l.glow,
    roughness: 0.35,
  });

  // 两侧立柱(台宽外落地)
  for (const sx of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(0.1, l.postH, 0.1), frameMat);
    post.position.set(sx * (l.span / 2 - 0.05), l.postH / 2, l.z);
    g.add(post);
  }
  // 顶部横梁(连接两柱,灯管悬挂点)
  const beam = mesh(new THREE.BoxGeometry(l.span, 0.1, 0.1), frameMat);
  beam.position.set(l.x, l.postH - 0.05, l.z);
  g.add(beam);
  // 白光灯管(横梁下,斜照台面;两端端盖 + 发光管身)
  const tubeGroup = new THREE.Group();
  tubeGroup.name = '质检灯管(白光)';
  tubeGroup.position.set(l.x, l.tubeY, l.z - 0.15);
  tubeGroup.rotation.x = l.tilt; // 朝台面方向倾斜,斜光照辊道
  const tube = mesh(new THREE.BoxGeometry(l.tubeLen, 0.07, 0.07), tubeMat, { castShadow: false });
  tube.name = '灯管发光体';
  tubeGroup.add(tube);
  for (const ex of [-1, 1]) {
    const cap = mesh(new THREE.BoxGeometry(0.05, 0.1, 0.1), frameMat, { castShadow: false });
    cap.position.set(ex * (l.tubeLen / 2 + 0.035), 0, 0);
    tubeGroup.add(cap);
  }
  g.add(tubeGroup);

  // 柔光罩(半透明白,罩在灯管下侧,质检灯典型形态)
  const diffuser = mesh(new THREE.BoxGeometry(l.tubeLen + 0.06, 0.02, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xfff8ec, transparent: true, opacity: 0.35,
      roughness: 0.9, emissive: 0xfff4dd, emissiveIntensity: 0.25,
    }), { castShadow: false });
  diffuser.position.set(l.x, l.tubeY - 0.05, l.z - 0.15);
  diffuser.rotation.x = l.tilt;
  g.add(diffuser);

  group.add(g);
}

// ---------- 入口:构建钢化线下片台 ----------
export function createDownTable(scene) {
  const d = DOWNTABLE;
  const root = new THREE.Group();
  root.name = '钢化线下片台';
  const mats = createMaterials();

  addFrame(root, mats);
  const rollers = addConveyor(root, mats);
  addStop(root, mats);
  const manipulator = addManipulator(root, mats);
  addRack(root, mats);
  addCabinet(root, mats);
  const glass = addGlass(root, mats);
  addInspectLight(root); // 出片质检检查灯(独立材质,不并入 mats 表)

  // S3 建模真实性:操作侧附件(真实下片台 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台体西侧(相对坐标,见 DOWNTABLE.operator;台长沿 Z 玻璃南北行进)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '下片台', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '下片台', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return {
    root,
    joints: {
      rollers, // 辊道滚动
      glass, // 玻璃沿 Z 送进
      arm: manipulator.arm, // 悬臂绕 Y 台↔架摆动
      lift: manipulator.lift, // 吸盘架升降
      flip: manipulator.flip, // 吸盘架绕 X 平放↔倾斜
    },
  };
}
