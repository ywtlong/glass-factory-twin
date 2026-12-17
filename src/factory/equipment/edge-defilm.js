// 中空线 Low-E 除膜机(T-097):中空线首站 —— 立式清洗前的边部除膜工序
// 组成:① 底部基座板 + 立式输送轮组(轴沿 Z,承载玻璃下缘,玻璃竖直传送);
//      ② 两侧除膜磨轮塔(玻璃左右边部各一组:塔体立柱 + 竖直金刚石磨轮
//        (紧贴玻璃边部,磨削 LOW-E 镀膜边沿)+ 塔顶驱动电机 + 第 6 轮:磨轮轴下
//        轴承座 + 进给滑座/调节丝杆/手轮[除膜宽度 10~150mm 可调]);
//      ③ 集尘接口(磨轮上方吸尘罩 + 集尘管,除膜粉尘接入北侧除尘管道);
//      ④ 门架顶架(塔体立柱 + 顶部纵梁/横撑 + 半透明防护顶罩);
//      ⑤ 电控柜(柜体 + 触控屏 + 三色信号灯,北侧出料端);
//      ⑥ 立式玻璃(演示工件,边部除膜带示意:两侧边沿浅亮 = 已磨掉的镀膜区,
//        竖直穿机,沿 X 往复模拟除膜)。
// 依据(附录 B 本轮):韩江全自动中空玻璃生产线设备清单第 1 项
//      "Low-E 除膜机 HJ-LFRM-2008:除膜宽度 10~150mm,除膜速度
//      直线 0~25m/min,磨轮转速 0~2000rpm" —— Low-E 除膜是中空线
//      立式清洗前对镀膜玻璃的标准预处理(边部去膜后丁基胶/密封胶
//      才能与玻璃本体粘接),当前中空线从立式清洗开始,缺首站。
// 去品牌化:参考行业主流立式除膜机(门架式机身 + 边部竖直磨轮)形态,不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):joints.rollers[6] 输送轮滚动
//      (轴沿 Z)、joints.wheels[2] 除膜磨轮旋转(竖直轴)、joints.glass 玻璃沿 X 往复。
import * as THREE from 'three';
import { DEEDGE } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { createRollerInstanced } from './roller-helper.js'; // 性能优化
import { createThreeMaterial } from '../../core/pbr-three-bridge.js'; // 第7轮: 镀膜玻璃走 glass_coated 槽(单一事实源)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const d = DEEDGE;
  return {
    body: new THREE.MeshStandardMaterial({ color: d.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: d.conveyor.color, roughness: 0.85 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.3 }),
    wheel: new THREE.MeshStandardMaterial({ color: d.wheel.wheel, metalness: 0.7, roughness: 0.35 }),
    band: new THREE.MeshStandardMaterial({ color: d.wheel.band, metalness: 0.75, roughness: 0.3 }),
    motor: new THREE.MeshStandardMaterial({ color: d.wheel.motor, metalness: 0.45, roughness: 0.4 }),
    col: new THREE.MeshStandardMaterial({ color: d.wheel.col, metalness: 0.6, roughness: 0.45 }),
    duct: new THREE.MeshStandardMaterial({ color: d.air.duct, metalness: 0.55, roughness: 0.5 }),
    hood: new THREE.MeshStandardMaterial({
      color: d.air.hood, transparent: true, opacity: 0.5, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide,
    }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    tower: [0x2fae5e, 0xe0b53a, 0xd54b3a].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7 }),
    ),
    // 第7轮: Low-E 镀膜玻璃工件走 PBR 材质槽 glass_coated(数值单一事实源 = pbr-materials.js;
    // 设备侧不再自写 color/opacity/metalness/roughness 字面量。中/低画质档 transmission 由
    // glass-refraction 档位开关统一归零,不在设备侧另写档位判断)。
    glass: createThreeMaterial('glass_coated'),
    edge: new THREE.MeshStandardMaterial({
      color: d.glass.edge,
      transparent: true,
      opacity: 0.72,
      metalness: 0.1,
      roughness: 0.15,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① 底部基座板 + 立式输送轮组(轴沿 Z,承载玻璃下缘) ----------
function addBase(group, mats) {
  const f = DEEDGE.frame;
  const g = new THREE.Group();
  g.name = '底部基座与输送轮';

  // 基座板(沿 X 通长,输送轮与塔体立柱的落脚)
  const plate = mesh(new THREE.BoxGeometry(0.9, f.baseH, f.len), mats.body, { receiveShadow: true });
  plate.position.set(0, f.baseH / 2, 0);
  g.add(plate);

  group.add(g);
}

// ---------- 立式输送轮(InstancedMesh:count 根橡胶轮合 1 mesh,同步滚动) ----------
// 性能:玻璃沿 X 移动,圆柱轴沿 Z(滚动方向 = X);主循环 im.rotation.y = t * speed
function addConveyor(group, mats) {
  const c = DEEDGE.conveyor;
  const g = new THREE.Group();
  g.name = '立式输送轮(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.r, len: c.len, count: c.count,
    gap: c.gap, start: c.start,
    topY: DEEDGE.frame.topY, axis: 'z', mat: mats.roller, segments: 14,
  });
  g.add(im);
  group.add(g);
  return im;
}

// ---------- ② 两侧除膜磨轮塔(塔体立柱 + 竖直金刚石磨轮 + 驱动电机) ----------
function addWheelTower(group, mats) {
  const w = DEEDGE.wheel;
  const g = new THREE.Group();
  g.name = '除膜磨轮塔(左右边部各一组)';
  const wheels = [];

  for (const sz of [-1, 1]) {
    // 塔体立柱 ×2(承载磨轮与顶架)
    for (const cx of w.colX) {
      const col = mesh(new THREE.BoxGeometry(0.12, w.colH, 0.12), mats.col);
      col.position.set(cx, DEEDGE.frame.baseH + w.colH / 2, sz * w.zCol);
      g.add(col);
    }
    // 竖直金刚石磨轮 ×2(轴沿 Y,紧贴玻璃左右边部;进料端/出料端交错覆盖)
    w.xs.forEach((x, i) => {
      const wheel = mesh(new THREE.CylinderGeometry(w.r, w.r, w.len, 16), mats.wheel);
      wheel.name = '除膜磨轮';
      wheel.position.set(x, w.y, sz * w.z);
      g.add(wheel);
      // 磨轮表面环带(拉丝金属带,示意金刚石磨削面)
      const band = mesh(new THREE.CylinderGeometry(w.r + 0.005, w.r + 0.005, w.len * 0.35, 16), mats.band, { castShadow: false });
      band.position.set(x, w.y, sz * w.z);
      g.add(band);
      // 磨轮轴(不锈钢)
      const core = mesh(new THREE.CylinderGeometry(w.r * 0.25, w.r * 0.25, w.len + 0.06, 8), mats.steel, { castShadow: false });
      core.position.set(x, w.y, sz * w.z);
      g.add(core);
      // 塔顶驱动电机(安全橙,高速磨削)
      const motor = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), mats.motor);
      motor.position.set(x, w.y + w.len / 2 + 0.1, sz * w.z);
      g.add(motor);
      // 第 6 轮:磨轮轴下轴承座(原磨轮轴底端 y=w.y-w.len/2=0.25 悬空 0.11m 无支承;
      //   轴承座落在基座板顶 frame.baseH=0.14 → 高 = w.y-w.len/2-baseH,顶面正好托住轴端)
      const seatH = w.y - w.len / 2 - DEEDGE.frame.baseH;
      const seat = mesh(new THREE.CylinderGeometry(w.feed.seatR, w.feed.seatR, seatH, 12), mats.col);
      seat.name = '磨轮下轴承座';
      seat.position.set(x, DEEDGE.frame.baseH + seatH / 2, sz * w.z);
      g.add(seat);
      wheels.push(wheel);
    });
    // 第 6 轮:磨轮进给滑座 + 调节丝杆 + 手轮(除膜宽度 10~150mm 可调,立柱顶外侧)
    const fd = w.feed;
    const fx = w.colX[1];
    const slide = mesh(new THREE.BoxGeometry(fd.slideW, fd.slideH, fd.slideD), mats.col);
    slide.name = '磨轮进给滑座';
    slide.position.set(fx, fd.slideY, sz * (w.zCol - fd.slideIn));
    g.add(slide);
    const screw = mesh(new THREE.CylinderGeometry(fd.screwR, fd.screwR, fd.screwLen, 10), mats.steel);
    screw.name = '除膜宽度调节丝杆';
    screw.rotation.x = Math.PI / 2; // 轴沿 Z(进给方向)
    screw.position.set(fx, fd.slideY, sz * w.zCol);
    g.add(screw);
    const hand = mesh(new THREE.CylinderGeometry(fd.handR, fd.handR, fd.handT, 16), mats.motor);
    hand.name = '除膜宽度调节手轮';
    hand.rotation.x = Math.PI / 2; // 轮面朝外(轴沿 Z)
    hand.position.set(fx, fd.slideY, sz * (w.zCol + fd.handOut));
    g.add(hand);
    // 集尘罩(磨轮上方,除膜粉尘捕集)
    const hood = mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), mats.hood, { castShadow: false });
    hood.position.set(w.xs[1], DEEDGE.air.y, sz * (w.z + 0.18));
    g.add(hood);
  }

  // 集尘管(北侧磨轮塔上沿,接入北侧除尘管道)
  const duct = mesh(new THREE.CylinderGeometry(DEEDGE.air.r, DEEDGE.air.r, DEEDGE.frame.len * 0.8, 10), mats.duct);
  duct.rotation.z = Math.PI / 2; // 沿 X
  duct.position.set(0, DEEDGE.air.y + 0.05, -DEEDGE.wheel.zCol);
  g.add(duct);

  group.add(g);
  return wheels;
}

// ---------- ③ 门架顶架(立柱 + 纵梁/横撑 + 半透明防护顶罩) ----------
function addTower(group, mats) {
  const t = DEEDGE.tower;
  const g = new THREE.Group();
  g.name = '门架与防护顶罩';

  for (const sz of [-1, 1]) {
    for (const cx of t.colX) {
      const col = mesh(new THREE.BoxGeometry(0.12, t.colH, 0.12), mats.col);
      col.position.set(cx, DEEDGE.frame.baseH + t.colH / 2, sz * t.z);
      g.add(col);
    }
    // 顶部纵梁(沿 X,连接同侧两立柱)
    const beam = mesh(new THREE.BoxGeometry(DEEDGE.frame.len, 0.12, 0.12), mats.body);
    beam.position.set(0, t.topY, sz * t.z);
    g.add(beam);
  }
  // 横撑(沿 Z,连接两侧纵梁)
  const cross = mesh(new THREE.BoxGeometry(0.1, 0.12, t.z * 2), mats.body);
  cross.position.set(-DEEDGE.frame.len / 2 + 0.4, t.topY, 0);
  g.add(cross);
  // 半透明防护顶罩(除膜段上方,集尘防护)
  const hood = mesh(new THREE.BoxGeometry(DEEDGE.frame.len * 0.7, 0.02, 1.3), mats.hood, { castShadow: false });
  hood.position.set(-0.3, t.topY - 0.1, 0);
  g.add(hood);

  group.add(g);
}

// ---------- ④ 电控柜(柜体 + 触控屏 + 三色信号灯,北侧出料端) ----------
function addCabinet(group, mats) {
  const c = DEEDGE.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);
  // 触控屏(柜体北侧立面,自发光模拟点亮)
  const screen = mesh(new THREE.BoxGeometry(0.02, 0.3, 0.36), mats.screen);
  screen.position.set(c.x, c.h * 0.7, c.z - c.d / 2 - 0.011);
  g.add(screen);
  // 三色信号灯(柜顶,绿/黄/红)
  const baseY = c.h + 0.06;
  c.tower.forEach((color, i) => {
    const light = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 8), mats.tower[i]);
    light.position.set(c.x - 0.12 + i * 0.12, baseY, c.z);
    g.add(light);
  });

  group.add(g);
}

// ---------- 立边除膜带布局纯函数(第 6 轮,node 可测) ----------
// 输入 DEEDGE.glass,返回两条立边除膜带在玻璃局部 X 轴的区间(相对玻璃中心):
//   [{ side:-1, x0:-len/2, x1:-len/2+edgeW, w:edgeW }, { side:1, ... }]
// 真实口径:除膜宽度 = 自立边(玻璃立边,即 X 方向两端)沿玻璃面内缩的宽度,
//   与韩江 HJ-LFRM-2008 规格「除膜宽度 10~150mm」同量纲(10mm=0.01 ≤ edgeW ≤ 0.15)。
export function edgeBandSpans(s = DEEDGE.glass) {
  const half = s.len / 2;
  return [
    { side: -1, x0: -half, x1: -half + s.edgeW, w: s.edgeW },
    { side: 1, x0: half - s.edgeW, x1: half, w: s.edgeW },
  ];
}

// ---------- ⑤ 立式玻璃(边部除膜带示意:两侧边沿浅亮 = 已磨掉的镀膜区) ----------
function addGlass(group, mats) {
  const f = DEEDGE.frame;
  const s = DEEDGE.glass;
  const g = new THREE.Group();
  g.name = '除膜玻璃(边部除膜带示意)';

  // 玻璃主体(竖直,底缘搁输送轮)
  const sheet = mesh(new THREE.BoxGeometry(s.len, s.h, s.t), mats.glass.clone());
  sheet.position.set(s.baseX, f.topY + s.h / 2, 0);
  g.add(sheet);

  // 两侧立边除膜带(Low-E 镀膜在玻璃左右立边沿被磨掉的区域):
  //   第 6 轮纠正 —— 旧实现为贴在玻璃两面的整面大板(s.len*0.92 × s.h*0.9 × s.edgeW,
  //   占玻璃面 83%,且沿 Z 凸出 0.12m),并非「边部条带」;改为真正的立边条带:
  //   沿 X 自立边内缩 edgeW、高覆盖玻璃主体、厚 s.t+0.004 包住两面与立边。
  for (const sp of edgeBandSpans(s)) {
    const edge = mesh(new THREE.BoxGeometry(sp.w, s.h * 0.98, s.t + 0.004), mats.edge.clone(), { castShadow: false });
    edge.name = '立边除膜带';
    edge.position.set(s.baseX + (sp.x0 + sp.x1) / 2, f.topY + s.h / 2, 0);
    g.add(edge);
  }

  group.add(g);
  return g; // joints.glass
}

// ---------- 入口:构建 Low-E 除膜机 ----------
export function createEdgeDefilm(scene) {
  const d = DEEDGE;
  const root = new THREE.Group();
  root.name = 'Low-E 除膜机';
  const mats = createMaterials();

  addBase(root, mats);
  const rollers = addConveyor(root, mats);
  const wheels = addWheelTower(root, mats);
  addTower(root, mats);
  addCabinet(root, mats);
  const glass = addGlass(root, mats);

  // S3 建模真实性:操作侧附件(真实除膜机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 DEEDGE.operator)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '除膜机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '除膜机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return { root, joints: { rollers, wheels, glass } }; // 输送轮滚动 / 磨轮旋转 / 玻璃往复
}
