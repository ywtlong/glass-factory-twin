// 中空线立式清洗干燥段(T-014):立式玻璃清洗机
// 组成:① 底部基座板 + 立式输送轮组(轴沿 Z,承载玻璃下缘,玻璃竖直传送);
//      ② 两侧刷辊塔(玻璃两面各一塔:塔体立柱 + 竖直刷辊 ×3 沿 X 排列
//        (进料端粗洗/中段中洗/出料端精洗 —— MP-03 溯源真实三级清洗)
//        + 塔顶驱动电机 + 喷淋竖管(带喷嘴));
//      ③ 风刀干燥段(出料端,每侧竖直风刀 ×2 口朝玻璃面 + 干燥段顶罩
//        + 顶部风机箱(风筒 + 叶轮));
//      ④ 门架顶架(塔体立柱 + 顶部纵梁/横撑 + 清洗/干燥段半透明顶罩);
//      ⑤ 两端侧导向轮(竖直轴,贴玻璃面防倾倒);
//      ⑥ 清洗水箱 + 水泵(线体北侧);
//      ⑦ 电控柜(柜体 + 触控屏 + 三色信号灯,北侧出料端);
//      ⑧ 立式玻璃(演示工件,竖直穿机,沿 X 往复模拟清洗干燥)。
// MP-03(U-13 溯源 §3.1#3,docs/modeling-provenance.md):
//      ⑨ 上缘夹送轮组(MP-03:悬梁 + 每侧 6 轮,与下缘输送轮对压同步传送
//        —— LiSEC VL 立式清洗机上缘夹送结构,缺它玻璃"只托不夹"悬空失真)。
// 去品牌化:参考行业主流立式玻璃清洗机(门架式机身 + 竖直刷辊 + 风刀)形态,不含品牌标识。
// 关节(供 T-041 中空工艺动画 / T-035 骨骼封装复用):joints.rollers[10] 输送轮滚动
//      (轴沿 Z)、joints.brushes[6] 刷辊旋转(竖直轴,每侧 3 根相邻反向)、
//      joints.glass 玻璃沿 X 往复、joints.fan 干燥风机叶轮旋转、
//      joints.pinch 夹送轮滚动(轴沿 Z,与输送轮同速)。
import * as THREE from 'three';
import { VWASH } from '../../config/equipment-config.js';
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
  const d = VWASH;
  return {
    body: new THREE.MeshStandardMaterial({ color: d.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: d.conveyor.color, roughness: 0.85 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.3 }),
    bristle: new THREE.MeshStandardMaterial({ color: d.brush.bristle, roughness: 0.85 }),
    motor: new THREE.MeshStandardMaterial({ color: d.brush.motor, metalness: 0.45, roughness: 0.4 }),
    pipe: new THREE.MeshStandardMaterial({ color: d.rinse.pipe, metalness: 0.4, roughness: 0.6 }),
    heater: new THREE.MeshStandardMaterial({ color: d.air.heater, emissive: d.air.heater, emissiveIntensity: 0.35, roughness: 0.5 }),
    hood: new THREE.MeshStandardMaterial({
      color: d.air.hood, transparent: true, opacity: 0.45, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide,
    }),
    tank: new THREE.MeshStandardMaterial({ color: d.tank.color, metalness: 0.5, roughness: 0.4 }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① 底部基座板 + 立式输送轮组(轴沿 Z,承载玻璃下缘) ----------
function addBase(group, mats) {
  const f = VWASH.frame;
  const g = new THREE.Group();
  g.name = '底部基座与输送轮';

  // 基座板(沿 X 通长,输送轮与塔体立柱的落脚)
  const plate = mesh(new THREE.BoxGeometry(0.9, f.baseH, f.len), mats.body, { receiveShadow: true });
  plate.position.set(0, f.baseH / 2, 0);
  g.add(plate);

  group.add(g);
}

// ---------- 立式输送轮(InstancedMesh:同型橡胶轮 ×N 同步滚动,玻璃沿 X 移动) ----------
// 物理:玻璃沿 X 移动,圆柱轴沿 Z(滚动方向 = X);轮顶 = 玻璃底缘承载面
// 性能:count 根合 1 InstancedMesh,主循环 im.rotation.y = t * speed(轴 Z → 绕 Y 转 = 滚动)
function addConveyor(group, mats) {
  const c = VWASH.conveyor;
  const g = new THREE.Group();
  g.name = '立式输送轮(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.r, len: c.len, count: c.count,
    gap: c.gap, start: c.start,
    topY: VWASH.frame.topY, axis: 'z', mat: mats.roller, segments: 14,
  });
  g.add(im);
  group.add(g);
  return im;
}

// ---------- ② 两侧刷辊塔(塔体立柱 + 竖直刷辊 + 驱动电机 + 喷淋竖管) ----------
function addBrushTower(group, mats) {
  const b = VWASH.brush;
  const r = VWASH.rinse;
  const t = VWASH.tower;
  const g = new THREE.Group();
  g.name = '刷辊塔与喷淋(左右各一塔)';
  const brushes = [];

  for (const sz of [-1, 1]) {
    // 塔体立柱 ×2(承载刷辊与顶架)
    for (const cx of t.colX) {
      const col = mesh(new THREE.BoxGeometry(0.12, t.colH, 0.12), mats.leg);
      col.position.set(cx, VWASH.frame.baseH + t.colH / 2, sz * t.z);
      g.add(col);
    }
    // 竖直刷辊 ×2(轴沿 Y,贴玻璃面;刷毛恰擦玻璃两面)
    b.xs.forEach((x, i) => {
      const brush = mesh(new THREE.CylinderGeometry(b.r, b.r, b.len, 14), mats.bristle);
      brush.name = '竖直刷辊';
      brush.position.set(x, b.y, sz * b.z);
      g.add(brush);
      // 刷轴(辊芯)
      const core = mesh(new THREE.CylinderGeometry(b.r * 0.45, b.r * 0.45, b.len, 8), mats.steel, { castShadow: false });
      core.position.set(x, b.y, sz * b.z);
      g.add(core);
      // 塔顶驱动电机(安全橙,运动部件)
      const motor = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), mats.motor);
      motor.position.set(x, b.y + b.len / 2 + 0.1, sz * b.z);
      g.add(motor);
      brushes.push(brush);
    });
    // 喷淋竖管(两刷辊之间,朝玻璃面喷淋)
    const pipe = mesh(new THREE.CylinderGeometry(r.r, r.r, r.h, 8), mats.pipe, { castShadow: false });
    pipe.position.set(r.x, r.h / 2, sz * r.z);
    g.add(pipe);
    for (let k = 0; k < r.nozzles; k++) {
      const nozzle = mesh(new THREE.SphereGeometry(0.022, 8, 6), mats.steel, { castShadow: false });
      nozzle.position.set(r.x + 0.04, 0.35 + k * (r.h - 0.7) / (r.nozzles - 1), sz * r.z);
      g.add(nozzle);
    }
  }

  group.add(g);
  return brushes;
}

// ---------- 立式斜口楔形风刀几何(竖直条,刀口窄缝朝玻璃 ±Z) ----------
// 三角形截面(背面宽边沿 X,apex 朝 faceSign 方向=±Z 即玻璃面),沿 Y 拉伸成
// 竖直棱柱;与卧式清洗机(T-009/T-165)的斜口铝合金风刀同构,
// 仅因玻璃竖直传送改为竖直风刀,保持三台清洗机风刀形态统一。
function wedgeBarVerticalGeometry(h, w, d, faceSign) {
  const hw = w / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0); // 背底一端
  shape.lineTo(hw, 0); // 背底另一端(背面宽边沿 X)
  shape.lineTo(0, faceSign * d); // apex 朝玻璃(±Z)
  shape.lineTo(-hw, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geo.translate(0, 0, -h / 2); // 沿拉伸方向(Y)居中
  geo.rotateX(-Math.PI / 2); // 拉伸方向 Z→Y,使竖条沿 Y(高 h),apex 朝 ±Z
  return geo;
}

// ---------- ③ 风刀干燥段(竖直斜口楔形风刀 ×4 + 加热电热管 + 顶罩 + 风机箱) ----------
function addAirKnife(group, mats) {
  const a = VWASH.air;
  const g = new THREE.Group();
  g.name = '风刀干燥段(斜口楔形风刀+加热)';
  const fan = new THREE.Group();
  fan.name = '干燥风机叶轮(绕 Y 旋转)';

  // 竖直斜口楔形风刀 ×4(每侧 2,刀口窄缝朝玻璃面)
  for (const sz of [-1, 1]) {
    for (const x of a.xs) {
      const knife = mesh(wedgeBarVerticalGeometry(a.h, a.w, a.wedgeD, sz), mats.steel);
      knife.position.set(x, a.y, sz * a.z);
      g.add(knife);
      // 加热风刀电热管(刀后,沿 Y,暖橙自发光示意高温烘干 30-50℃)
      const heater = mesh(new THREE.CylinderGeometry(0.022, 0.022, a.h, 10), mats.heater);
      heater.position.set(x, a.y, sz * (a.z + 0.07));
      g.add(heater);
    }
  }

  // 干燥段顶罩(半透明,覆盖风刀段)
  const hood = mesh(new THREE.BoxGeometry(a.xs[1] - a.xs[0] + 0.6, 0.06, 1.3), mats.hood);
  hood.position.set((a.xs[0] + a.xs[1]) / 2, VWASH.tower.topY + 0.35, 0);
  g.add(hood);

  // 顶部风机箱(风筒 + 叶轮,向两侧风刀供风)
  const box = mesh(new THREE.BoxGeometry(0.5, 0.34, 0.5), mats.body);
  box.position.set((a.xs[0] + a.xs[1]) / 2, VWASH.tower.topY + 0.72, 0);
  g.add(box);
  const housing = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 12), mats.steel);
  housing.position.set((a.xs[0] + a.xs[1]) / 2, VWASH.tower.topY + 1.0, 0);
  g.add(housing);
  fan.position.set((a.xs[0] + a.xs[1]) / 2, VWASH.tower.topY + 1.0, 0);
  // T-195 整改:原叶片长边 0.28 沿 **旋转轴 Y** 展开且无径向偏移,绕 Y 转不会向外
  //   张开(3 片板全叠在轴心),且 0.28 > 风筒高 0.22 上下戳出。改为径向展开范式:
  //   叶片长边沿径向 X(0.17 < 风筒半径 0.2)+ 径向偏移 + 绕 Y 均布 + 安装角倾斜。
  const hub = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), mats.leg, { castShadow: false });
  fan.add(hub);
  const pitch = Number.isFinite(VWASH.fanBladePitch) ? VWASH.fanBladePitch : 0.42; // 安装角(≈24°)
  for (let k = 0; k < 3; k++) {
    const blade = mesh(new THREE.BoxGeometry(0.17, 0.02, 0.09), mats.leg, { castShadow: false });
    blade.position.set(0.085, 0, 0); // 径向偏移:叶根 0 → 叶尖 0.17
    blade.rotation.x = pitch; // 绕径向轴倾斜 → 旋转时沿 Y 压风
    const pivot = new THREE.Group(); // 均布臂:只负责绕 Y 转到第 k 个方位
    pivot.rotation.y = (k * Math.PI * 2) / 3;
    pivot.add(blade);
    fan.add(pivot);
  }
  g.add(fan);

  group.add(g);
  return fan;
}

// ---------- ④ 门架顶架(顶部纵梁 + 横撑 + 清洗段半透明顶罩) ----------
function addTopFrame(group, mats) {
  const t = VWASH.tower;
  const g = new THREE.Group();
  g.name = '门架顶架';

  // 顶部纵梁 ×2(沿 X 通长,连接左右塔顶)
  for (const sz of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(VWASH.frame.len - 0.4, 0.14, 0.14), mats.body);
    beam.position.set(0, t.topY, sz * t.z);
    g.add(beam);
  }
  // 横撑 ×4(沿 Z 连接两纵梁,锁定门架)
  for (const x of [-2.5, -0.5, 1.0, 2.4]) {
    const cross = mesh(new THREE.BoxGeometry(0.1, 0.1, t.z * 2), mats.leg);
    cross.position.set(x, t.topY, 0);
    g.add(cross);
  }
  // 清洗段顶罩(半透明,覆盖刷辊塔)
  const hood = mesh(new THREE.BoxGeometry(2.2, 0.06, 1.3), mats.hood);
  hood.position.set(-1.5, t.topY + 0.35, 0);
  g.add(hood);

  group.add(g);
}

// ---------- ⑤ 两端侧导向轮(竖直轴,贴玻璃面防倾倒) ----------
function addGuide(group, mats) {
  const gl = VWASH.guide;
  const g = new THREE.Group();
  g.name = '侧导向轮';

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = mesh(new THREE.CylinderGeometry(gl.r, gl.r, gl.h, 12), mats.steel, { castShadow: false });
      wheel.position.set(sx * gl.x, gl.y, sz * gl.z);
      g.add(wheel);
    }
  }

  group.add(g);
}

// ---------- ⑥ 清洗水箱 + 水泵(线体北侧) ----------
function addTank(group, mats) {
  const t = VWASH.tank;
  const g = new THREE.Group();
  g.name = '清洗水箱与水泵';

  const box = mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mats.tank, { receiveShadow: true });
  box.position.set(t.x, t.h / 2, t.z);
  g.add(box);
  // 水泵(箱侧小电机)
  const pump = mesh(new THREE.BoxGeometry(0.24, 0.24, 0.3), mats.body);
  pump.position.set(t.x + t.w / 2 + 0.16, 0.35, t.z);
  g.add(pump);

  group.add(g);
}

// ---------- ⑦ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = VWASH.cabinet;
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

// ---------- ⑧ 立式玻璃(演示工件,竖直穿机,沿 X 往复清洗干燥) ----------
function addGlass(group, mats) {
  const gl = VWASH.glass;
  const g = new THREE.Group();
  g.name = '立式玻璃(竖直穿机,沿 X 往复)';

  // Box 尺寸顺序:(宽=沿X, 高=沿Y, 深=沿Z);立式玻璃沿 X 长、沿 Y 高、沿 Z 厚
  const sheet = mesh(new THREE.BoxGeometry(gl.len, gl.h, gl.t), mats.glass);
  sheet.name = '中空线立式玻璃';
  sheet.position.set(0, VWASH.frame.topY + gl.h / 2, 0); // 底缘搁在输送轮上
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- ⑨ 上缘夹送轮组(MP-03:悬梁 + 每侧 6 轮,与下缘输送轮对压) ----------
// 真实立式清洗机玻璃由"下缘输送轮 + 上缘夹送轮"对压同步传送;夹送轮悬于
// 上横梁下方,轮面橡胶防滑,高度与玻璃顶缘对齐,轴沿 Z 与输送轮同向滚动。
// 注:两侧 Z 对称布点,roller-helper 等距范式无法表达双侧布点,12 轮小体量
// 逐 mesh 建模(主循环逐根 rotation.z 滚动,与 spinRollers 语义一致)。
function addPinchRolls(group, mats) {
  const p = VWASH.pinch;
  const g = new THREE.Group();
  g.name = '上缘夹送轮组(MP-03)';
  const wheels = [];
  const rubberMat = new THREE.MeshStandardMaterial({ color: p.rubber, roughness: 0.85 });

  for (const sz of [-1, 1]) {
    for (const x of p.xs) {
      const wheel = mesh(new THREE.CylinderGeometry(p.r, p.r, p.h, 12), rubberMat, { castShadow: false });
      wheel.name = '夹送轮';
      wheel.position.set(x, p.y, sz * p.z);
      wheel.rotation.x = Math.PI / 2; // 圆柱轴 Y→Z(与输送轮同向,滚动绕 Z)
      g.add(wheel);
      wheels.push(wheel);
    }
  }

  // 夹送悬梁 ×2(沿 X 通长,承载两侧轮组,悬于玻璃顶缘上方)
  for (const sz of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(VWASH.frame.len - 0.8, 0.08, 0.06), mats.body);
    beam.position.set(0, p.beamY, sz * p.z);
    g.add(beam);
  }
  // 悬梁立撑 ×4(连门架顶纵梁 → 悬梁,受力示意)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const strut = mesh(new THREE.CylinderGeometry(0.018, 0.018, VWASH.tower.topY - p.beamY, 6), mats.steel, { castShadow: false });
      strut.position.set(sx * (VWASH.frame.len / 2 - 0.6), (VWASH.tower.topY + p.beamY) / 2, sz * p.z);
      g.add(strut);
    }
  }

  group.add(g);
  return wheels; // joints.pinch = 12 夹送轮(逐根绕 Z 滚动)
}

// ---------- 入口:构建中空线立式清洗干燥段 ----------
export function createVerticalWashing(scene) {
  const d = VWASH;
  const root = new THREE.Group();
  root.name = '中空线立式清洗干燥段';
  const mats = createMaterials();

  addBase(root, mats);
  const rollers = addConveyor(root, mats);
  const brushes = addBrushTower(root, mats);
  const fan = addAirKnife(root, mats);
  const pinch = addPinchRolls(root, mats);
  addTopFrame(root, mats);
  addGuide(root, mats);
  addTank(root, mats);
  addCabinet(root, mats);
  const glass = addGlass(root, mats);

  // S3 建模真实性:操作侧附件(真实立式清洗机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 VWASH.operator)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '立式清洗机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '立式清洗机', ...oc });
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
      rollers, // 输送轮滚动(轴沿 Z)
      brushes, // 刷辊旋转(竖直轴,相邻反向)
      glass, // 玻璃沿 X 往复(竖直穿机)
      fan, // 干燥风机叶轮旋转
      pinch, // 上缘夹送轮滚动(MP-03,轴沿 Z,与输送轮同速)
    },
  };
}
