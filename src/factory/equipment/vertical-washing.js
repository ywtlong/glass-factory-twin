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
//
// ============================ 第 16 轮(拟真度审计 2026-12-18) ============================
// 对照真实立式玻璃清洗机(门架式 + 上下夹送 + 三级刷洗 + 全高喷淋 + 风刀干燥)逐项核查后重构:
//   ① 接地:旧只有中央 0.9 m 宽基座板,塔体立柱(z ±0.55)落在板外 0.04 m 悬空、东段 3.5 m
//      门架无立柱 ⇒ 补两侧边梁(0.02~0.14)+ 横梁 ×4 + 调整地脚 ×12 + 立柱补至 4 根;
//   ② 输送轮:旧 10 只滚筒直接搁在板上、无轴无座 ⇒ 补轮轴 ×10(沿 Z)+ 轴承座 ×20;
//   ③ 上缘夹送轮:旧轮位 z ±0.1 / y 2.05 ⇒ 轮缘距玻璃顶 0.10 m、距玻璃面 0.075 m,实际
//      「悬空不夹」;且旧写法对 mesh 设 rotation.x=π/2 而主循环写 rotation.z ⇒ 合成 Ry(−θ)
//      轮水平打转不滚动。改为:双轮并排骑玻璃顶缘(z ±0.018、y 1.938 = 玻璃顶 1.9 + r 0.05
//      − 压紧 0.012),几何自身轴向 Z(rotateX),补叉架 ×12 + 轮轴 ×12 + 真螺旋压紧弹簧 ×12
//      + 单梁(2.06)+ 悬梁横担 ×2 + 吊杆 ×4;
//   ④ 喷淋:旧竖管 h 1.2 自地面起、3 喷嘴只覆盖 0.35~0.85、无供水管 ⇒ 竖管 0.35~1.97 全高、
//      5 喷嘴 0.55~1.65 朝玻璃面,上横管跨玻璃顶(1.97 > 1.90),下引管/出水横管/泵出口立管接泵;
//   ⑤ 水泵:旧为单只 0.24×0.24×0.3 方块悬空 0.23 m ⇒ 泵座 + 泵体(蜗壳)+ 联轴器护罩 +
//      电机 + 电机底脚;
//   ⑥ 风刀:旧四把风刀 + 电热管孤立,顶部风机箱与风刀无风道 ⇒ 风刀分配箱(刀顶集气)+ 供风立管
//      接风机箱底;
//   ⑦ 刷辊:驱动电机底 1.77 距刷辊顶 1.75 悬空 0.02 m ⇒ 上轴承座(1.75~1.83)接通;
//   ⑧ 导向轮/水箱/电控柜:导向轮 4 只无支臂/立柱 ⇒ 补支臂 ×4 + 立柱 ×4;水箱封闭方盒 ⇒ 液位管
//      + 排水阀 + 手轮;电控柜仅柜体+屏+灯(灯悬空 0.06)⇒ 柜门 + 铰链 ×2 + 门把 + 铭牌 + 灯座。
//   全部构件命名;布局由 export function vwashLayout(cfg) 纯函数派生(守卫独立 oracle)。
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

// ---------- 真螺旋弹簧几何(压紧弹簧:沿 Y 的圆柱螺旋线 → TubeGeometry) ----------
function coilGeometry(radius, wire, turns, height) {
  const pts = [];
  const n = Math.max(16, Math.round(turns * 12));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, -height / 2 + t * height, Math.sin(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, n, wire, 6, false);
}

// ---------- 布局纯函数(全部派生值,守卫独立 oracle 对照) ----------
export function vwashLayout(cfg = VWASH) {
  const f = cfg.frame, c = cfg.conveyor, b = cfg.base, br = cfg.brush, p = cfg.pinch;
  const r = cfg.rinse, a = cfg.air, t = cfg.tank, pu = cfg.pump, gl = cfg.guide, cab = cfg.cabinet, tw = cfg.tower;
  // 输送轮
  const rollerY = f.topY - c.r;
  const rollerXs = [];
  for (let i = 0; i < c.count; i++) rollerXs.push(c.start + i * c.gap);
  const blkY = f.baseH + c.blkH / 2;
  // 底架
  const railY = b.railY0 + b.railH / 2;
  const railTop = b.railY0 + b.railH;
  const tieY = railTop - b.tieH / 2;
  // 刷辊
  const brushTop = br.y + br.len / 2;
  const bearingY = brushTop + br.bearingH / 2;
  const motorY = brushTop + br.bearingH + br.motorH / 2;
  // 夹送轮
  const beamBottom = p.beamY - p.beamH / 2;
  const springY = beamBottom - p.springH / 2;
  const forkTop = beamBottom - p.springH;
  const forkY = forkTop - p.forkH / 2;
  const forkZ = p.z + p.h / 2 + p.forkT / 2;
  const glassTop = f.topY + cfg.glass.h;
  // 风刀/风机
  const knifeTop = a.y + a.h / 2;
  const manifoldX = (a.xs[0] + a.xs[1]) / 2;
  const manifoldY = knifeTop + a.manifoldH / 2;
  const manifoldTop = manifoldY + a.manifoldH / 2;
  const fanBoxY = tw.topY + 0.72;
  const fanBoxBottom = fanBoxY - a.fanBoxH / 2;
  const ductH = fanBoxBottom - manifoldTop;
  const ductY = (fanBoxBottom + manifoldTop) / 2;
  // 导向轮
  const armY = gl.y + gl.h / 2 + gl.armH / 2;
  const postH = armY - f.baseH;
  const postY = (armY + f.baseH) / 2;
  // 水泵/管路
  const pumpCenterY = pu.baseH + pu.bodyR;
  const pumpBodyX = pu.x - 0.08;
  const pumpMotorX = pu.x + 0.15;
  const pumpCouplingX = pu.x;
  const pumpFootY = pu.baseH + pu.footH / 2;
  const outY = pumpCenterY + pu.bodyR;
  const pumpRiserH = r.feedY - outY;
  const pumpRiserYc = (outY + r.feedY) / 2;
  const feedZ0 = t.z;
  const feedZ1 = -r.z;
  const feedLen = Math.abs(feedZ1 - feedZ0);
  const feedZc = (feedZ0 + feedZ1) / 2;
  const crossLen = Math.abs(pumpBodyX - r.x);
  const crossXc = (pumpBodyX + r.x) / 2;
  // 水箱附件
  const level = { x: t.x + t.level.xOff, y: t.level.y, z: t.z + t.d / 2 + t.level.zOff, r: t.level.r, h: t.level.h };
  const drain = { x: t.x + t.drain.xOff, y: t.drain.y, z: t.z + t.d / 2 + t.drain.len / 2, r: t.drain.r, len: t.drain.len };
  const drainWheelZ = t.z + t.d / 2 + t.drain.len + 0.01;
  // 电控柜
  const cabFront = cab.x + cab.w / 2;
  const doorX = cabFront + cab.door.t / 2;
  const doorFront = cabFront + cab.door.t;
  const screenX = doorFront + 0.011;
  const hingeX = doorFront + 0.002;
  const hingeYs = [cab.door.y - cab.hinge.dy, cab.door.y + cab.hinge.dy];
  const hingeZ = cab.z - cab.hinge.dz;
  const handleZ = cab.z + cab.handle.dz;
  const nameplateZ = cab.z + cab.nameplate.dz;
  const lampBaseY = cab.h + cab.lampBase.h / 2;

  return {
    rollerY, rollerXs, blkY,
    railY, railTop, tieY,
    brushTop, bearingY, motorY,
    glassTop, beamBottom, springY, forkTop, forkY, forkZ,
    knifeTop, manifoldX, manifoldY, manifoldTop, fanBoxY, fanBoxBottom, ductH, ductY,
    armY, postH, postY,
    pumpCenterY, pumpBodyX, pumpMotorX, pumpCouplingX, pumpFootY, outY, pumpRiserH, pumpRiserYc,
    feedZ0, feedZ1, feedLen, feedZc, crossLen, crossXc,
    level, drain, drainWheelZ,
    cabFront, doorX, doorFront, screenX, hingeX, hingeYs, hingeZ, handleZ, nameplateZ, lampBaseY,
  };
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

// ---------- ① 底部基座板 + 底架(边梁/横梁/调整地脚)+ 输送轮组(轴沿 Z) ----------
function addBase(group, mats, lay) {
  const f = VWASH.frame;
  const b = VWASH.base;
  const g = new THREE.Group();
  g.name = '底部基座与输送轮';

  // 基座板(沿 X 通长,输送轮与塔体立柱的落脚)
  const plate = mesh(new THREE.BoxGeometry(0.9, f.baseH, f.len), mats.body, { receiveShadow: true });
  plate.name = '输送机基座板';
  plate.position.set(0, f.baseH / 2, 0);
  g.add(plate);

  // 两侧边梁(第 16 轮:承塔体立柱,消除旧立柱落在板外 0.04 m 悬空)
  for (const sz of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(b.railLen, b.railH, b.railW), mats.leg);
    rail.name = '底架边梁';
    rail.position.set(0, lay.railY, sz * b.railZ);
    g.add(rail);
  }
  // 横梁(沿 Z 跨接基座板与两边梁,落于各立柱下)
  for (const x of VWASH.tower.colX) {
    const tie = mesh(new THREE.BoxGeometry(b.tieW, b.tieH, b.tieLen), mats.leg);
    tie.name = '底架横梁';
    tie.position.set(x, lay.tieY, 0);
    g.add(tie);
  }
  // 调整地脚(边梁下,离地 20 mm 便于冲洗)
  for (const x of b.feetX) {
    for (const sz of [-1, 1]) {
      const foot = mesh(new THREE.CylinderGeometry(b.footR, b.footR, b.footH, 10), mats.steel);
      foot.name = '调整地脚';
      foot.position.set(x, b.footH / 2, sz * b.railZ);
      g.add(foot);
    }
  }

  group.add(g);
}

// ---------- 立式输送轮(InstancedMesh) + 轮轴/轴承座 ----------
// 物理:玻璃沿 X 移动,圆柱轴沿 Z(滚动方向 = X);轮顶 = 玻璃底缘承载面
// 性能:count 根合 1 InstancedMesh,主循环 im 逐 instance 自转(见 roller-helper)
function addConveyor(group, mats, lay) {
  const c = VWASH.conveyor;
  const g = new THREE.Group();
  g.name = '立式输送轮(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.r, len: c.len, count: c.count,
    gap: c.gap, start: c.start,
    topY: VWASH.frame.topY, axis: 'z', mat: mats.roller, segments: 14, name: '立式输送轮',
  });
  g.add(im);
  // 轮轴 ×10(沿 Z)+ 轴承座 ×20(座于基座板顶)
  for (const x of lay.rollerXs) {
    const axle = mesh(new THREE.CylinderGeometry(c.axleR, c.axleR, c.axleLen, 8), mats.steel, { castShadow: false });
    axle.name = '输送轮轴';
    axle.position.set(x, lay.rollerY, 0);
    axle.rotation.x = Math.PI / 2;
    g.add(axle);
    for (const sz of [-1, 1]) {
      const blk = mesh(new THREE.BoxGeometry(c.blkW, c.blkH, c.blkD), mats.leg);
      blk.name = '输送轮轴承座';
      blk.position.set(x, lay.blkY, sz * c.blkZ);
      g.add(blk);
    }
  }
  group.add(g);
  return im;
}

// ---------- ② 两侧刷辊塔(塔体立柱 + 竖直刷辊 + 轴承座 + 驱动电机 + 喷淋竖管) ----------
function addBrushTower(group, mats, lay) {
  const b = VWASH.brush;
  const r = VWASH.rinse;
  const t = VWASH.tower;
  const g = new THREE.Group();
  g.name = '刷辊塔与喷淋(左右各一塔)';
  const brushes = [];

  for (const sz of [-1, 1]) {
    // 塔体立柱 ×4(承载刷辊与顶架;第 16 轮补至 4 根,消除东段悬臂)
    for (const cx of t.colX) {
      const col = mesh(new THREE.BoxGeometry(0.12, t.colH, 0.12), mats.leg);
      col.name = '塔体立柱';
      col.position.set(cx, VWASH.frame.baseH + t.colH / 2, sz * t.z);
      g.add(col);
    }
    // 竖直刷辊 ×3(轴沿 Y,贴玻璃面;刷毛恰擦玻璃两面)
    b.xs.forEach((x, i) => {
      const brush = mesh(new THREE.CylinderGeometry(b.r, b.r, b.len, 14), mats.bristle);
      brush.name = '竖直刷辊';
      brush.position.set(x, b.y, sz * b.z);
      g.add(brush);
      // 刷轴(辊芯)
      const core = mesh(new THREE.CylinderGeometry(b.r * 0.45, b.r * 0.45, b.len, 8), mats.steel, { castShadow: false });
      core.name = '刷轴';
      core.position.set(x, b.y, sz * b.z);
      g.add(core);
      // 刷辊上轴承座(第 16 轮:接通刷辊顶 1.75 与电机底,消除旧 0.02 m 悬空)
      const bearing = mesh(new THREE.CylinderGeometry(b.bearingR, b.bearingR, b.bearingH, 12), mats.motor);
      bearing.name = '刷辊上轴承座';
      bearing.position.set(x, lay.bearingY, sz * b.z);
      g.add(bearing);
      // 塔顶驱动电机(安全橙,运动部件)
      const motor = mesh(new THREE.CylinderGeometry(0.06, 0.06, b.motorH, 10), mats.motor);
      motor.name = '塔顶驱动电机';
      motor.position.set(x, lay.motorY, sz * b.z);
      g.add(motor);
      brushes.push(brush);
    });
    // 喷淋竖管(两刷辊之间,朝玻璃面喷淋;第 16 轮:全高 0.35~1.97)
    const pipe = mesh(new THREE.CylinderGeometry(r.r, r.r, r.h, 10), mats.pipe, { castShadow: false });
    pipe.name = '喷淋竖管';
    pipe.position.set(r.x, r.y0 + r.h / 2, sz * r.z);
    g.add(pipe);
    // 喷嘴 ×5(扇锥朝玻璃面:窄口朝 -sz·Z)
    for (let k = 0; k < r.nozzles; k++) {
      const tN = r.nozzles > 1 ? k / (r.nozzles - 1) : 0;
      const ny = r.nozzleY0 + (r.nozzleY1 - r.nozzleY0) * tN;
      const nozzle = mesh(new THREE.CylinderGeometry(r.nozzleR * 0.45, r.nozzleR, r.nozzleLen, 8), mats.steel, { castShadow: false });
      nozzle.name = '喷淋喷嘴';
      nozzle.position.set(r.x, ny, sz * (r.z - r.r - r.nozzleLen / 2));
      nozzle.rotation.x = -sz * Math.PI / 2;
      g.add(nozzle);
    }
  }

  group.add(g);
  return brushes;
}

// ---------- 喷淋供水管路(第 16 轮:泵 → 出水横管 → 下引管 → 竖管;上横管跨玻璃顶) ----------
function addSprayFeed(group, mats, lay) {
  const r = VWASH.rinse;
  const pu = VWASH.pump;
  const t = VWASH.tank;
  const g = new THREE.Group();
  g.name = '喷淋供水管路';

  // 上横管(沿 Z,跨 ±z,过玻璃顶上方)
  const top = mesh(new THREE.CylinderGeometry(r.r, r.r, r.topLen, 10), mats.pipe, { castShadow: false });
  top.name = '喷淋上横管';
  top.position.set(r.x, r.topY, 0);
  top.rotation.x = Math.PI / 2;
  g.add(top);
  // 下引管(沿 Z,泵侧水箱 z → 北侧竖管 z=-r.z;高于水箱顶 0.7)
  const drop = mesh(new THREE.CylinderGeometry(r.feedR, r.feedR, lay.feedLen, 10), mats.pipe, { castShadow: false });
  drop.name = '喷淋下引管';
  drop.position.set(r.x, r.feedY, lay.feedZc);
  drop.rotation.x = Math.PI / 2;
  g.add(drop);
  // 出水横管(沿 X,泵出口立管 → 下引管)
  const cross = mesh(new THREE.CylinderGeometry(pu.outR, pu.outR, lay.crossLen, 10), mats.pipe, { castShadow: false });
  cross.name = '泵出水横管';
  cross.position.set(lay.crossXc, r.feedY, t.z);
  cross.rotation.z = Math.PI / 2;
  g.add(cross);
  // 泵出口立管(泵体顶 → 出水横管)
  const riser = mesh(new THREE.CylinderGeometry(pu.outR, pu.outR, lay.pumpRiserH, 10), mats.pipe, { castShadow: false });
  riser.name = '泵出口立管';
  riser.position.set(lay.pumpBodyX, lay.pumpRiserYc, t.z);
  g.add(riser);

  group.add(g);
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

// ---------- ③ 风刀干燥段(竖直斜口楔形风刀 ×4 + 加热电热管 + 分配箱 + 供风立管 + 顶罩 + 风机箱) ----------
function addAirKnife(group, mats, lay) {
  const a = VWASH.air;
  const g = new THREE.Group();
  g.name = '风刀干燥段(斜口楔形风刀+加热)';
  const fan = new THREE.Group();
  fan.name = '干燥风机叶轮(绕 Y 旋转)';

  // 竖直斜口楔形风刀 ×4(每侧 2,刀口窄缝朝玻璃面)
  for (const sz of [-1, 1]) {
    for (const x of a.xs) {
      const knife = mesh(wedgeBarVerticalGeometry(a.h, a.w, a.wedgeD, sz), mats.steel);
      knife.name = '风刀';
      knife.position.set(x, a.y, sz * a.z);
      g.add(knife);
      // 加热风刀电热管(刀后,沿 Y,暖橙自发光示意高温烘干 30-50℃)
      const heater = mesh(new THREE.CylinderGeometry(0.022, 0.022, a.h, 10), mats.heater);
      heater.name = '风刀电热管';
      heater.position.set(x, a.y, sz * (a.z + 0.07));
      g.add(heater);
    }
  }

  // 风刀分配箱(第 16 轮:四把风刀集气于刀顶箱,补旧风刀无风道)
  const manifold = mesh(new THREE.BoxGeometry(a.manifoldW, a.manifoldH, a.manifoldD), mats.body);
  manifold.name = '风刀分配箱';
  manifold.position.set(lay.manifoldX, lay.manifoldY, 0);
  g.add(manifold);
  // 供风立管(分配箱顶 → 风机箱底)
  const duct = mesh(new THREE.CylinderGeometry(a.ductR, a.ductR, lay.ductH, 12), mats.steel);
  duct.name = '风刀供风立管';
  duct.position.set(lay.manifoldX, lay.ductY, 0);
  g.add(duct);

  // 干燥段顶罩(半透明,覆盖风刀段)
  const hood = mesh(new THREE.BoxGeometry(a.xs[1] - a.xs[0] + 0.6, 0.06, 1.3), mats.hood);
  hood.name = '干燥段顶罩';
  hood.position.set(lay.manifoldX, VWASH.tower.topY + 0.35, 0);
  g.add(hood);

  // 顶部风机箱(风筒 + 叶轮,向两侧风刀供风)
  const box = mesh(new THREE.BoxGeometry(0.5, a.fanBoxH, 0.5), mats.body);
  box.name = '风机箱';
  box.position.set(lay.manifoldX, lay.fanBoxY, 0);
  g.add(box);
  const housing = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 12), mats.steel);
  housing.name = '风机风筒';
  housing.position.set(lay.manifoldX, VWASH.tower.topY + 1.0, 0);
  g.add(housing);
  fan.position.set(lay.manifoldX, VWASH.tower.topY + 1.0, 0);
  // T-195 整改:原叶片长边 0.28 沿 **旋转轴 Y** 展开且无径向偏移,绕 Y 转不会向外
  //   张开(3 片板全叠在轴心),且 0.28 > 风筒高 0.22 上下戳出。改为径向展开范式:
  //   叶片长边沿径向 X(0.17 < 风筒半径 0.2)+ 径向偏移 + 绕 Y 均布 + 安装角倾斜。
  const hub = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), mats.leg, { castShadow: false });
  hub.name = '叶轮轮毂';
  fan.add(hub);
  const pitch = Number.isFinite(VWASH.fanBladePitch) ? VWASH.fanBladePitch : 0.42; // 安装角(≈24°)
  for (let k = 0; k < 3; k++) {
    const blade = mesh(new THREE.BoxGeometry(0.17, 0.02, 0.09), mats.leg, { castShadow: false });
    blade.name = '风机叶片';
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
    beam.name = '顶部纵梁';
    beam.position.set(0, t.topY, sz * t.z);
    g.add(beam);
  }
  // 横撑 ×4(沿 Z 连接两纵梁,锁定门架)
  for (const x of [-2.5, -0.5, 1.0, 2.4]) {
    const cross = mesh(new THREE.BoxGeometry(0.1, 0.1, t.z * 2), mats.leg);
    cross.name = '门架横撑';
    cross.position.set(x, t.topY, 0);
    g.add(cross);
  }
  // 清洗段顶罩(半透明,覆盖刷辊塔)
  const hood = mesh(new THREE.BoxGeometry(2.2, 0.06, 1.3), mats.hood);
  hood.name = '清洗段顶罩';
  hood.position.set(-1.5, t.topY + 0.35, 0);
  g.add(hood);

  group.add(g);
}

// ---------- ⑨ 上缘夹送轮组(MP-03:悬梁 + 双轮并排骑玻璃顶缘 + 叉架/轮轴/真螺旋压紧弹簧) ----------
// 真实立式清洗机玻璃由"下缘输送轮 + 上缘夹送轮"对压同步传送;夹送轮压于玻璃顶缘,
// 轮面橡胶防滑、轴沿 Z 与输送轮同向滚动;第 16 轮修正轮位/轴系(见文件头 ③)。
function addPinchRolls(group, mats, lay) {
  const p = VWASH.pinch;
  const g = new THREE.Group();
  g.name = '上缘夹送轮组(MP-03)';
  const wheels = [];
  const rubberMat = new THREE.MeshStandardMaterial({ color: p.rubber, roughness: 0.85 });
  // 轮几何:轴向先转到 Z —— 主循环只写 rotation.z,若对 mesh 静态设 rotation.x=π/2,
  //   Euler XYZ 合成 Rx(π/2)·Rz(θ) = Ry(−θ)·Rx(π/2) ⇒ 轮绕 Y 水平打转(旧缺陷)。
  const wheelGeo = new THREE.CylinderGeometry(p.r, p.r, p.h, 16);
  wheelGeo.rotateX(Math.PI / 2);
  // 压紧弹簧几何(真螺旋,12 轮共用)
  const springGeo = coilGeometry(p.springR, p.springWire, p.springTurns, p.springH);

  for (const sz of [-1, 1]) {
    for (const x of p.xs) {
      const wheel = mesh(wheelGeo, rubberMat, { castShadow: false });
      wheel.name = '夹送轮';
      wheel.position.set(x, p.y, sz * p.z);
      g.add(wheel);
      wheels.push(wheel);
      // 叉架(贴轮外侧,自悬梁底垂至轮下缘)
      const fork = mesh(new THREE.BoxGeometry(p.forkW, p.forkH, p.forkT), mats.body);
      fork.name = '夹送轮叉架';
      fork.position.set(x, lay.forkY, sz * lay.forkZ);
      g.add(fork);
      // 轮轴(沿 Z,自轮心平面穿入叉架)
      const axle = mesh(new THREE.CylinderGeometry(p.axleR, p.axleR, p.axleL, 8), mats.steel, { castShadow: false });
      axle.name = '夹送轮轴';
      axle.position.set(x, p.y, sz * (p.axleL / 2));
      axle.rotation.x = Math.PI / 2;
      g.add(axle);
      // 压紧弹簧(叉架顶 → 悬梁底)
      const spring = mesh(springGeo, mats.steel, { castShadow: false });
      spring.name = '夹送轮压紧弹簧';
      spring.position.set(x, lay.springY, sz * lay.forkZ);
      g.add(spring);
    }
  }

  // 夹送悬梁 ×1(沿 X 通长,承载全部轮组,悬于玻璃顶缘上方)
  const beam = mesh(new THREE.BoxGeometry(VWASH.frame.len - 0.8, p.beamH, p.beamD), mats.body);
  beam.name = '夹送悬梁';
  beam.position.set(0, p.beamY, 0);
  g.add(beam);
  // 悬梁横担 ×2(沿 Z 接门架顶纵梁)+ 吊杆 ×4
  for (const sx of [-1, 1]) {
    const bar = mesh(new THREE.BoxGeometry(p.hangerBarW, p.hangerBarH, p.hangerBarLen), mats.leg);
    bar.name = '悬梁横担';
    bar.position.set(sx * p.hangerX, p.beamY, 0);
    g.add(bar);
    for (const sz of [-1, 1]) {
      const rod = mesh(new THREE.CylinderGeometry(p.hangerR, p.hangerR, VWASH.tower.topY - p.beamY, 8), mats.steel, { castShadow: false });
      rod.name = '夹送悬梁吊杆';
      rod.position.set(sx * p.hangerX, (VWASH.tower.topY + p.beamY) / 2, sz * VWASH.tower.z);
      g.add(rod);
    }
  }

  group.add(g);
  return wheels; // joints.pinch = 12 夹送轮(逐根绕 Z 滚动)
}

// ---------- ⑤ 两端侧导向轮(竖直轴,贴玻璃面防倾倒 + 支臂/立柱) ----------
function addGuide(group, mats, lay) {
  const gl = VWASH.guide;
  const g = new THREE.Group();
  g.name = '侧导向轮';

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = mesh(new THREE.CylinderGeometry(gl.r, gl.r, gl.h, 12), mats.steel, { castShadow: false });
      wheel.name = '侧导向轮';
      wheel.position.set(sx * gl.x, gl.y, sz * gl.z);
      g.add(wheel);
      // 支臂(轮顶 → 机外侧,沿 Z)
      const arm = mesh(new THREE.BoxGeometry(gl.armW, gl.armH, gl.armLen), mats.leg);
      arm.name = '导向轮支臂';
      arm.position.set(sx * gl.x, lay.armY, sz * gl.armZ);
      g.add(arm);
      // 立柱(基座板顶 → 支臂)
      const post = mesh(new THREE.CylinderGeometry(gl.postR, gl.postR, lay.postH, 10), mats.leg);
      post.name = '导向轮立柱';
      post.position.set(sx * gl.x, lay.postY, sz * gl.postZ);
      g.add(post);
    }
  }

  group.add(g);
}

// ---------- ⑥ 清洗水箱(液位管/排水阀)+ 水泵(泵座/泵体/联轴器/电机) ----------
function addTank(group, mats, lay) {
  const t = VWASH.tank;
  const pu = VWASH.pump;
  const g = new THREE.Group();
  g.name = '清洗水箱与水泵';

  const box = mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mats.tank, { receiveShadow: true });
  box.name = '清洗水箱';
  box.position.set(t.x, t.h / 2, t.z);
  g.add(box);
  // 液位管(箱正面向外,半嵌)
  const lv = mesh(new THREE.CylinderGeometry(t.level.r, t.level.r, t.level.h, 10), mats.glass, { castShadow: false });
  lv.name = '水箱液位管';
  lv.position.set(lay.level.x, lay.level.y, lay.level.z);
  g.add(lv);
  // 排水阀(箱底正面,轴沿 Z)+ 手轮
  const drain = mesh(new THREE.CylinderGeometry(t.drain.r, t.drain.r, t.drain.len, 10), mats.steel);
  drain.name = '排水阀';
  drain.position.set(lay.drain.x, lay.drain.y, lay.drain.z);
  drain.rotation.x = Math.PI / 2;
  g.add(drain);
  const hw = mesh(new THREE.TorusGeometry(t.drain.wheelR, t.drain.wheelT, 8, 14), mats.motor);
  hw.name = '排水阀手轮';
  hw.position.set(lay.drain.x, lay.drain.y, lay.drainWheelZ);
  g.add(hw);
  // 水泵:泵座 + 泵体(蜗壳)+ 联轴器护罩 + 电机 + 电机底脚
  const base = mesh(new THREE.BoxGeometry(pu.baseW, pu.baseH, pu.baseD), mats.leg, { receiveShadow: true });
  base.name = '水泵座';
  base.position.set(pu.x, pu.baseH / 2, pu.z);
  g.add(base);
  const body = mesh(new THREE.CylinderGeometry(pu.bodyR, pu.bodyR, pu.bodyL, 16), mats.tank);
  body.name = '水泵体';
  body.position.set(lay.pumpBodyX, lay.pumpCenterY, pu.z);
  body.rotation.z = Math.PI / 2;
  g.add(body);
  const coupling = mesh(new THREE.CylinderGeometry(pu.couplingR, pu.couplingR, pu.couplingL, 12), mats.motor);
  coupling.name = '联轴器护罩';
  coupling.position.set(lay.pumpCouplingX, lay.pumpCenterY, pu.z);
  coupling.rotation.z = Math.PI / 2;
  g.add(coupling);
  const foot = mesh(new THREE.BoxGeometry(pu.footW, pu.footH, pu.footD), mats.leg);
  foot.name = '水泵电机底脚';
  foot.position.set(lay.pumpMotorX, lay.pumpFootY, pu.z);
  g.add(foot);
  const motor = mesh(new THREE.CylinderGeometry(pu.motorR, pu.motorR, pu.motorL, 14), mats.body);
  motor.name = '水泵电机';
  motor.position.set(lay.pumpMotorX, lay.pumpCenterY, pu.z);
  motor.rotation.z = Math.PI / 2;
  g.add(motor);

  group.add(g);
}

// ---------- ⑦ 电控柜(柜体 + 柜门/铰链/门把/铭牌 + 触控屏 + 信号灯座 + 三色信号灯) ----------
function addCabinet(group, mats, lay) {
  const c = VWASH.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.name = '电控柜柜体';
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  // 柜门(+X 面)
  const door = mesh(new THREE.BoxGeometry(c.door.t, c.door.h, c.door.w), mats.panel);
  door.name = '柜门';
  door.position.set(lay.doorX, c.door.y, c.z);
  g.add(door);
  // 铰链 ×2
  for (const y of lay.hingeYs) {
    const hinge = mesh(new THREE.CylinderGeometry(c.hinge.r, c.hinge.r, c.hinge.h, 8), mats.steel, { castShadow: false });
    hinge.name = '柜门铰链';
    hinge.position.set(lay.hingeX, y, lay.hingeZ);
    g.add(hinge);
  }
  // 门把
  const handle = mesh(new THREE.BoxGeometry(c.handle.t, c.handle.h, c.handle.w), mats.steel);
  handle.name = '柜门把手';
  handle.position.set(lay.doorFront + c.handle.t / 2, c.handle.y, lay.handleZ);
  g.add(handle);
  // 设备铭牌
  const plate = mesh(new THREE.BoxGeometry(c.nameplate.t, c.nameplate.h, c.nameplate.w), mats.steel, { castShadow: false });
  plate.name = '设备铭牌';
  plate.position.set(lay.doorFront + c.nameplate.t / 2, c.nameplate.y, lay.nameplateZ);
  g.add(plate);
  // 触控屏(装于柜门外)
  const screen = mesh(new THREE.BoxGeometry(0.02, 0.24, 0.34), mats.screen);
  screen.name = '触控屏';
  screen.position.set(lay.screenX, c.h * 0.72, c.z);
  g.add(screen);
  // 信号灯座(第 16 轮:旧三色灯悬空 0.06 m)
  const lampBase = mesh(new THREE.CylinderGeometry(c.lampBase.r, c.lampBase.r, c.lampBase.h, 12), mats.leg);
  lampBase.name = '信号灯座';
  lampBase.position.set(c.x, lay.lampBaseY, c.z);
  g.add(lampBase);
  // 三色信号灯
  c.tower.forEach((color, i) => {
    const lamp = mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }),
    );
    lamp.name = '三色信号灯';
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

// ---------- 入口:构建中空线立式清洗干燥段 ----------
export function createVerticalWashing(scene) {
  const d = VWASH;
  const root = new THREE.Group();
  root.name = '中空线立式清洗干燥段';
  const mats = createMaterials();
  const lay = vwashLayout(VWASH);

  addBase(root, mats, lay);
  const rollers = addConveyor(root, mats, lay);
  const brushes = addBrushTower(root, mats, lay);
  addSprayFeed(root, mats, lay);
  const fan = addAirKnife(root, mats, lay);
  const pinch = addPinchRolls(root, mats, lay);
  addTopFrame(root, mats);
  addGuide(root, mats, lay);
  addTank(root, mats, lay);
  addCabinet(root, mats, lay);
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
