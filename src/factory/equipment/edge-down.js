// 磨边联线自动下片台(T-098):磨边联线标准尾端工位(清洗机之后)
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,辊道居中,台长沿 X 行进方向);
//      ② 辊道(橡胶辊 ×9,轴沿 X,顶面 = topY 承接清洗机出料玻璃);
//      ③ 东端定位挡块(横跨台宽挡板 + 橡胶缓冲条 + 顶沿警示黄);
//      ④ 卸片机械手(台东侧立柱式:立柱 + 回转悬臂 + 升降杆 + 吸盘架
//        (2×3 真空吸盘阵列,吸住演示玻璃)+ 真空回路(第 14 轮:双层吸盘内层支撑杯/
//        吸盘杆/支分配管/真空总管/每行独立气阀/真空压力表/软管,MP-11 同构),
//        悬臂绕 Y 在台面 ↔ A 架间摆动,吸盘架绕 X 平放↔竖立,把清洗后玻璃卸到 A 架上);
//      ⑤ A 型玻璃架(机械手立柱正北,斜腿 + 顶梁 + 聚氨酯滚棒(第 5 轮:靠放面
//        贴合玻璃底面 + 底承托梁滚棒托下缘,MP-12 口径)+ 竖立玻璃暂存,等待 AGV 转运);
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
    // 第 14 轮:吸盘架真空回路材质(MP-11 同构)
    vacCup: new THREE.MeshStandardMaterial({ color: d.manipulator.vac.cup, roughness: 0.9 }),
    vacSteel: new THREE.MeshStandardMaterial({ color: d.manipulator.vac.steel, metalness: 0.75, roughness: 0.3 }),
    vacFace: new THREE.MeshStandardMaterial({ color: d.manipulator.vac.face, roughness: 0.5 }),
    vacNeedle: new THREE.MeshStandardMaterial({ color: d.manipulator.vac.needle, roughness: 0.5 }),
    vacKnob: new THREE.MeshStandardMaterial({ color: d.manipulator.vac.knob, roughness: 0.5 }),
    rackFrame: new THREE.MeshStandardMaterial({ color: d.rack.frame, metalness: 0.6, roughness: 0.45 }),
    // 第 5 轮:托垫升级为聚氨酯滚棒(与 DOWNTABLE MP-12 同规格;PU 琥珀黄 + 不锈钢轴头)
    rackRoller: new THREE.MeshStandardMaterial({ color: d.rack.roller.color, roughness: 0.6, metalness: 0.05 }),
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
// T-195 全面整改(轴向 + 整排刚体翻转):
//   原"特例构造"圆柱纵轴 X + 沿 X 排布 → 9 根辊串成一根长管,完全是错的物理几何。
//   正确几何:玻璃沿 X 行进 → 辊子必须横向(纵轴沿 Z),沿 X 排布,顶面 = topY。
//   改用共享 helper 后:**主循环绝不能** im.rotation.y = ...(整排刚体翻转);
//   主循环 spinRollers(im, θ) 逐根绕自身纵轴自转。
function addConveyor(group, mats) {
  const f = EDGEDOWN.frame;
  const c = EDGEDOWN.conveyor;
  const g = new THREE.Group();
  g.name = '辊道(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: c.rollerStart,
    topY: f.topY, axis: 'z', mat: mats.roller, segments: 12,
    name: '输送辊(轴沿 Z)',
  });
  if (!im) return null;
  g.add(im);
  group.add(g);
  return im; // 单个 InstancedMesh,主循环 spinRollers(im, t * speed) 逐根自转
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

// ---------- 卸片机械手吸盘架真空回路布局纯函数(第 14 轮,node 可测零 THREE,MP-11 同构) ----------
// 输入 EDGEDOWN.manipulator,输出相对 flip(吸盘架)组的全部布局(局部坐标):
//   frameTopY/frameBotY 架板上/下表面;cupY/cupH 外层橡胶碗中心/高(顶 cupTopY 底 cupBotY);
//   cupXs/rowZs 吸盘列 x / 行 z(与外层碗同一派生,外层碗亦消费本函数,保证同源);
//   manY 分配管轴心 y(架背面 frameTopY + manGap + manR);
//   stems 每吸盘杆(杯顶 cupTopY → manY 穿架连接支分配管);innerCups 内层支撑杯位置;
//   branches 每行支分配管(沿 X,自总管 headerX 至 cx+tail);
//   header 真空总管(沿 Z,x=headerX,y=manY,z∈±headerZ);rows 每行气阀(阀体轴沿 X 套
//   支管东端、红色旋钮立阀体顶);gauge 真空压力表(表盘贴架背面西南角);hosePts 真空
//   软管控制点(总管北端 → 沿架背面 → 跨北端面外引;全程在背面 +y,不侵入玻璃 -y 侧)。
export function manipVacLayout(m = EDGEDOWN.manipulator) {
  const v = m.vac;
  const fh = m.frameH;
  const frameTopY = fh / 2;
  const frameBotY = -fh / 2;
  const cupY = -0.055; // 外层橡胶碗中心(第 1 轮既有,位置不动)
  const cupH = 0.07; // 外层橡胶碗高
  const cupTopY = cupY + cupH / 2; // -0.02
  const cupBotY = cupY - cupH / 2; // -0.09
  const glassTopY = -0.1 + 0.015 / 2; // -0.0925(演示玻璃厚 0.015、中心 y=-0.1)
  const cupXs = [];
  for (let j = 0; j < m.cols; j++) cupXs.push((j - (m.cols - 1) / 2) * m.gap * 0.5);
  const rowZs = [];
  for (let i = 0; i < m.rows; i++) rowZs.push((i - (m.rows - 1) / 2) * m.gap);
  const cx = ((m.cols - 1) / 2) * m.gap * 0.5;
  const cz = ((m.rows - 1) / 2) * m.gap;
  const manY = frameTopY + v.manGap + v.manR;
  const stemLen = manY - cupTopY;
  const stems = [];
  const innerCups = [];
  for (const z of rowZs) {
    for (const x of cupXs) {
      stems.push({ x, y: (manY + cupTopY) / 2, z, len: stemLen });
      innerCups.push({ x, y: v.innerY, z });
    }
  }
  const branchX0 = v.headerX;
  const branchX1 = cx + v.tail;
  const branchLen = branchX1 - branchX0;
  const branchCx = (branchX0 + branchX1) / 2;
  const branches = rowZs.map((z) => ({ x: branchCx, y: manY, z, len: branchLen }));
  const headerZ = cz + v.tail;
  const header = { x: v.headerX, y: manY, z: 0, len: headerZ * 2 };
  const rows = rowZs.map((z) => {
    const valveX = branchX1 - v.valveH / 2;
    return {
      z,
      valveX,
      valveY: manY,
      knobX: valveX,
      knobY: manY + v.valveR + v.knobH / 2,
    };
  });
  const gauge = {
    x: v.gaugeX,
    y: frameTopY + v.gaugeT / 2,
    z: v.gaugeZ,
    ringY: frameTopY + v.gaugeT / 2,
    needleY: frameTopY + v.gaugeT + 0.002,
    needleX: v.gaugeX + v.gaugeR * 0.32,
    needleZ: v.gaugeZ + 0.006,
    needleRotY: -0.5,
  };
  const z0 = -headerZ; // 总管北端
  const hoseFloorY = frameTopY + v.hoseR + 0.006; // 软管贴架背面走线轴心下限
  const hosePts = [
    [v.headerX, manY, z0],
    [v.headerX, manY + 0.004, z0 - 0.12],
    [v.headerX + 0.05, manY - 0.002, z0 - 0.23],
    [v.headerX + 0.14, hoseFloorY, -(m.frameLen / 2 + 0.07)],
  ];
  return {
    frameTopY, frameBotY, cupY, cupH, cupTopY, cupBotY, glassTopY,
    cupXs, rowZs, cx, cz, manY, stemLen, stems, innerCups,
    branches, header, rows, gauge, hoseFloorY, hosePts,
  };
}

// ---------- ④c 吸盘架真空回路(第 14 轮,MP-11 同构) ----------
// 形态:内层支撑杯 + 吸盘杆(6)嵌于外层橡胶碗内/穿架 → 每行沿 X 支分配管(2)→ 西侧
//   沿 Z 真空总管(1)→ 每行独立气阀(2,红旋钮)→ 架背面西南角真空压力表(白面红针)
//   → 总管北端真空软管跨北端面外引。
function addManipVacuum(flip, mats, m, lay) {
  const v = m.vac;
  const g = new THREE.Group();
  g.name = '吸盘架真空回路';

  // ① 双层吸盘内层支撑杯(嵌于外层橡胶碗内,底高于碗口) + 吸盘杆(杯顶穿架至支分配管轴心)
  lay.innerCups.forEach((p) => {
    const inner = mesh(new THREE.CylinderGeometry(v.innerR, v.innerR, v.innerH, 10), mats.vacCup, { castShadow: false });
    inner.name = '真空吸盘内层支撑杯';
    inner.position.set(p.x, p.y, p.z);
    g.add(inner);
  });
  lay.stems.forEach((p) => {
    const stem = mesh(new THREE.CylinderGeometry(v.stemR, v.stemR, p.len, 8), mats.vacSteel, { castShadow: false });
    stem.name = '吸盘杆';
    stem.position.set(p.x, p.y, p.z);
    g.add(stem);
  });

  // ② 每行支分配管(沿 X,汇流该行各列吸盘杆)
  lay.branches.forEach((b) => {
    const pipe = mesh(new THREE.CylinderGeometry(v.manR, v.manR, b.len, 10), mats.vacSteel, { castShadow: false });
    pipe.name = '真空支分配管';
    pipe.rotation.z = Math.PI / 2; // 轴沿 X
    pipe.position.set(b.x, b.y, b.z);
    g.add(pipe);
  });

  // ③ 真空总管(沿 Z,汇流各支分配管,架西侧避开悬臂梁端)
  const hd = lay.header;
  const header = mesh(new THREE.CylinderGeometry(v.headerR, v.headerR, hd.len, 10), mats.vacSteel, { castShadow: false });
  header.name = '真空总管';
  header.rotation.x = Math.PI / 2; // 轴沿 Z
  header.position.set(hd.x, hd.y, hd.z);
  g.add(header);

  // ④ 每行独立气阀(阀体轴沿 X 套支管东端 + 红色旋钮立阀体顶)
  lay.rows.forEach((r) => {
    const valve = mesh(new THREE.CylinderGeometry(v.valveR, v.valveR, v.valveH, 8), mats.vacSteel, { castShadow: false });
    valve.name = '真空气阀';
    valve.rotation.z = Math.PI / 2;
    valve.position.set(r.valveX, r.valveY, r.z);
    g.add(valve);
    const knob = mesh(new THREE.CylinderGeometry(v.knobR, v.knobR, v.knobH, 8), mats.vacKnob, { castShadow: false });
    knob.name = '真空气阀旋钮';
    knob.position.set(r.knobX, r.knobY, r.z);
    g.add(knob);
  });

  // ⑤ 真空压力表(表盘贴架背面,表圈 + 白面 + 红针偏转 -0.5 rad 示意 -70~-90 kPa)
  const ga = lay.gauge;
  const face = mesh(new THREE.CylinderGeometry(v.gaugeR, v.gaugeR, v.gaugeT, 16), mats.vacFace, { castShadow: false });
  face.name = '真空压力表表盘';
  face.position.set(ga.x, ga.y, ga.z);
  g.add(face);
  const ring = mesh(new THREE.TorusGeometry(v.gaugeR, 0.008, 6, 18), mats.vacSteel, { castShadow: false });
  ring.name = '真空压力表表圈';
  ring.rotation.x = Math.PI / 2;
  ring.position.set(ga.x, ga.ringY, ga.z);
  g.add(ring);
  const needle = mesh(new THREE.BoxGeometry(v.gaugeR * 0.8, 0.004, 0.008), mats.vacNeedle, { castShadow: false });
  needle.name = '真空压力表指针';
  needle.position.set(ga.needleX, ga.needleY, ga.needleZ);
  needle.rotation.y = ga.needleRotY;
  g.add(needle);

  // ⑥ 真空软管(总管北端 → 沿架背面 → 跨北端面外引;不侵入玻璃 -y 侧)
  const curve = new THREE.CatmullRomCurve3(lay.hosePts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const hose = mesh(new THREE.TubeGeometry(curve, 20, v.hoseR, 8, false), mats.hose, { castShadow: false });
  hose.name = '真空软管';
  g.add(hose);

  flip.add(g);
  return g;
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
  const lay = manipVacLayout(m);
  // 吸盘架(不锈钢扁框,位于玻璃上方)
  const frame = mesh(new THREE.BoxGeometry(m.frameWid, m.frameH, m.frameLen), mats.steel, { castShadow: false });
  frame.position.set(0, 0, 0);
  flip.add(frame);
  // 真空吸盘阵列(2×3,朝下吸玻璃上表面;外层橡胶碗,内层支撑杯/吸盘杆见 addManipVacuum)
  for (let i = 0; i < m.rows; i++) {
    for (let j = 0; j < m.cols; j++) {
      const cup = mesh(new THREE.CylinderGeometry(m.cupR, m.cupR * 0.7, lay.cupH, 10), mats.cup, { castShadow: false });
      cup.name = '真空吸盘(黑橡胶)'; // 命名供巡检探针逐位验证(与 T-013 同构)
      cup.position.set(lay.cupXs[j], lay.cupY, lay.rowZs[i]);
      flip.add(cup);
    }
  }
  // 第 14 轮:吸盘架真空回路(MP-11 同构:内层支撑杯/吸盘杆/支分配管/总管/气阀/压力表/软管)
  addManipVacuum(flip, mats, m, lay);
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

// ---------- A 架聚氨酯滚棒布局纯函数(第 5 轮,node 可测;与 DOWNTABLE MP-12 同口径) ----------
// 输入 EDGEDOWN.rack 配置,输出(全部相对架中心坐标 = 设备根局部坐标):
//   back   靠放面滚棒中心 [{x,y,z,yl}] —— 贴绕 X 倾 lean 后的玻璃底面(局部 +z 面):
//          底面外法向 n = (0, -sinL, cosL)(斜面朝下偏南),滚棒中心 = 底面上接触点 + backR·n
//          ⇒ 滚棒表面到玻璃底面的法向距离恒 = backR(整面真实贴合,非悬空排布)
//   base   底承滚棒中心 [{x,y,z}] —— 托玻璃下缘最低角点(局部 y=-h/2,z=-t/2),
//          滚棒顶 = 角点 y,沿架宽 X 等距 baseGap 排布
//   rail   底承托梁 {x,y,z,w,h,d} —— 座梁顶面 = 底承滚棒中心 y - baseR
//   corner 玻璃下缘最低角点 {y,z}
export function rackRollerLayout(r = EDGEDOWN.rack) {
  const rl = r.roller;
  const sh = r.sheet;
  const L = r.lean;
  const c = Math.cos(L);
  const s = Math.sin(L);
  const zSheet = r.z - sh.zOff;
  const back = [];
  for (let i = 0; i < rl.backN; i++) {
    const yl = sh.h * 0.2 + (i - (rl.backN - 1) / 2) * rl.backGap; // 沿玻璃斜面(局部 y)
    const py = sh.y + yl * c - (sh.t / 2) * s; // 底面上接触点(世界)
    const pz = zSheet + yl * s + (sh.t / 2) * c;
    back.push({ x: r.x, y: py - rl.backR * s, z: pz + rl.backR * c, yl });
  }
  const cornerY = sh.y - (sh.h / 2) * c + (sh.t / 2) * s; // 下缘最低角点
  const cornerZ = zSheet - (sh.h / 2) * s - (sh.t / 2) * c;
  const base = [];
  for (let k = 0; k < rl.baseN; k++) {
    base.push({ x: r.x + (k - (rl.baseN - 1) / 2) * rl.baseGap, y: cornerY - rl.baseR, z: cornerZ });
  }
  const railH = 0.08;
  const rail = {
    x: r.x, y: cornerY - rl.baseR * 2 - railH / 2, z: cornerZ, w: r.w * 0.8, h: railH, d: 0.1,
  };
  return { back, base, rail, corner: { y: cornerY, z: cornerZ }, lean: L };
}

// ---------- A 架聚氨酯滚棒组(第 5 轮:靠放面滚棒 + 底承滚棒 + 托梁) ----------
function addRackRollers(g, mats, r, lay) {
  const rl = r.roller;
  const gRoll = new THREE.Group();
  gRoll.name = 'A架聚氨酯滚棒';
  // ① 靠放面滚棒(沿玻璃斜面贴合底面,轴沿 X,两端带不锈钢轴头)
  lay.back.forEach((p) => {
    const roll = mesh(new THREE.CylinderGeometry(rl.backR, rl.backR, rl.backLen, 12), mats.rackRoller);
    roll.name = '靠放面聚氨酯滚棒';
    roll.rotation.z = Math.PI / 2; // 轴沿 X
    roll.position.set(p.x, p.y, p.z);
    gRoll.add(roll);
    for (const sx of [-1, 1]) {
      const stub = mesh(new THREE.CylinderGeometry(rl.backR * 0.35, rl.backR * 0.35, 0.05, 8), mats.rackShaft);
      stub.name = '靠放面滚棒轴头';
      stub.rotation.z = Math.PI / 2;
      stub.position.set(p.x + sx * (rl.backLen / 2 + 0.022), p.y, p.z);
      gRoll.add(stub);
    }
  });
  // ② 底承滚棒(托梁上托玻璃下缘,轴沿 X,沿架宽排布,玻璃沿 Z 推入时滚动)
  lay.base.forEach((p) => {
    const roll = mesh(new THREE.CylinderGeometry(rl.baseR, rl.baseR, rl.baseGap * 0.8, 10), mats.rackRoller);
    roll.name = '底承聚氨酯滚棒';
    roll.rotation.z = Math.PI / 2;
    roll.position.set(p.x, p.y, p.z);
    gRoll.add(roll);
  });
  // ③ 底承托梁 + 两端支座(座梁顶面承滚棒,支座落地)
  const rf = lay.rail;
  const rail = mesh(new THREE.BoxGeometry(rf.w, rf.h, rf.d), mats.rackFrame);
  rail.name = '底承托梁';
  rail.position.set(rf.x, rf.y, rf.z);
  gRoll.add(rail);
  const postH = rf.y - rf.h / 2;
  for (const sx of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(0.06, postH, 0.06), mats.rackFrame);
    post.name = '底承托梁支座';
    post.position.set(rf.x + sx * rf.w * 0.42, postH / 2, rf.z);
    gRoll.add(post);
  }
  g.add(gRoll);
  return gRoll;
}

// ---------- ⑤ A 型玻璃架(斜腿 + 顶梁 + 聚氨酯滚棒 + 竖立玻璃暂存) ----------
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
  // 第 5 轮:旧平板托垫(BoxGeometry(r.w*0.7,0.06,0.12) @ y=r.h-0.08=2.12,高于玻璃顶
  //   1.68 悬空不接触)取消 → 聚氨酯滚棒:靠放面 3 根贴玻璃底面 + 底承 5 根托下缘
  //   (布局由 rackRollerLayout 从玻璃变换反算,滚棒与玻璃同一几何基准)
  const lay = rackRollerLayout(r);
  addRackRollers(g, mats, r, lay);
  // 架上竖立玻璃 ×count(靠放略倾,开口侧朝南;几何取自 r.sheet,与滚棒同源)
  const sh = r.sheet;
  for (let i = 0; i < r.count; i++) {
    const sheet = mesh(new THREE.BoxGeometry(sh.len, sh.h, sh.t), mats.glass, { castShadow: false });
    sheet.name = '架上竖立玻璃';
    sheet.position.set(r.x + (i - (r.count - 1) / 2) * sh.pitch, sh.y, r.z - sh.zOff);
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
