// 中空线翻转台(T-092 + T-142 气浮):合片压合输出 ↔ 打胶输入的转序衔接设备
// 组成:① 机身框架(侧板 + 端板 + 支腿,台面 = 其他产线等高 topY);
//      ② 翻转架(台身西端横轴 + 轴承座 + 翻板 + 板底加强筋,绕 X 翻转:
//         平放接料 ↔ 立起转序,复刻真实中空线"翻转台"组件);
//      ③ 翻板上中空玻璃(演示工件,随板立/平翻转;**T-142 起玻璃悬浮
//         于翻板面气垫之上**,不直接接触翻板,防膜面划伤);
//      ④ 液压推杆(台架内,缸体固定 + 活塞杆顶翻板,示意翻转驱动);
//      ⑤ 电控柜(柜体 + 触控屏 + 三色信号灯,台北侧操作位);
//      ⑥ T-142 气浮台面(台面槽内毛毡面 + 4×3 气孔点阵,玻璃悬浮台面
//         轻松移位,复刻正意 ZBF3624 / 利江特能 / 窗利来"汽浮输送避免
//         膜面划伤"真实工艺);
//      ⑦ T-142 翻板气浮(翻板上下两面均布气孔点阵,玻璃随板翻转时持续
//         悬浮,气垫不离);
//      ⑧ T-142 高压风机箱(立式离心风机,台北侧东端;
//         叶轮 6 桨叶绕 Y 旋转,出风口接供风管);
//      ⑨ T-142 供风管路(风机顶筒 → 沿台身西端水平管 → 下行支管
//         接入台面气浮腔;副管接入翻板气浮腔);
//      ⑩ T-142 气浮运行指示灯(电控柜西侧顶,绿/红双色,绿脉动表示
//         气浮运行);
//      ⑪ T-142 气流粒子(从台面气孔喷出微粒,冷白蓝半透明,演示气垫
//         动态效果,粒子 Y 上行 + 横向散布 + 寿命重生)。
// 去品牌化:参考行业主流中空玻璃翻转台(液压翻转 + 气浮台面)形态,
//      不含品牌标识。
// 关节(供 T-035 骨骼封装 / T-041 工艺动画 / 巡检探针复用):
//      joints.flip 翻板绕 X 立/平翻转、joints.glass 翻板上玻璃(随板
//         悬浮 +0.012);T-142 新增:
//      joints.fan 叶轮(气浮风机旋转)、joints.airLamp 气浮运行指示灯。
import * as THREE from 'three';
import { IGFLIP } from '../../config/equipment-config.js';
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
  const u = IGFLIP;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    plate: new THREE.MeshStandardMaterial({ color: u.flip.color, metalness: 0.6, roughness: 0.45 }),
    rib: new THREE.MeshStandardMaterial({ color: u.flip.rib, metalness: 0.55, roughness: 0.5 }),
    bearing: new THREE.MeshStandardMaterial({ color: u.flip.bearing, metalness: 0.75, roughness: 0.3 }),
    cyl: new THREE.MeshStandardMaterial({ color: u.cylinder.color, metalness: 0.75, roughness: 0.3 }),
    rod: new THREE.MeshStandardMaterial({ color: u.cylinder.rod, metalness: 0.7, roughness: 0.35 }),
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
    // T-142 气浮新增材质
    felt: new THREE.MeshStandardMaterial({ color: u.airFloat.felt, metalness: 0.05, roughness: 0.95 }),
    hole: new THREE.MeshStandardMaterial({ color: u.airFloat.holeColor, metalness: 0.1, roughness: 0.9 }),
    fanBox: new THREE.MeshStandardMaterial({ color: u.airFan.box, metalness: 0.6, roughness: 0.45 }),
    fanBody: new THREE.MeshStandardMaterial({ color: u.airFan.body, metalness: 0.6, roughness: 0.45 }),
    fanTube: new THREE.MeshStandardMaterial({ color: u.airFan.tube, metalness: 0.75, roughness: 0.3 }),
    impeller: new THREE.MeshStandardMaterial({ color: u.airFan.impeller.color, metalness: 0.65, roughness: 0.4 }),
    duct: new THREE.MeshStandardMaterial({ color: u.airFan.tube, metalness: 0.75, roughness: 0.3 }),
    airLampG: new THREE.MeshStandardMaterial({
      color: u.airLamp.green, emissive: u.airLamp.green, emissiveIntensity: 0.85, roughness: 0.4,
    }),
    airLampR: new THREE.MeshStandardMaterial({
      color: u.airLamp.red, emissive: u.airLamp.red, emissiveIntensity: 0.0, roughness: 0.4,
    }),
  };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿 + 底部横撑) ----------
function addFrame(group, mats) {
  const f = IGFLIP.frame;
  const g = new THREE.Group();
  g.name = '翻转台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  // 两侧长侧板(沿 X,围出台面槽)
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  // 两端板(封口,略低于侧板,留进出料口感)
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, sideH, f.wid), mats.body);
    end.position.set(s * (f.len / 2 - 0.04), sideTop, 0);
    g.add(end);
  }
  // 支腿 ×4(侧板下方至地面)
  const legH = f.topY - sideH - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, legH, 0.16), mats.leg);
    leg.position.set(sx * (f.len / 2 - 0.5), sideTop - sideH / 2 - legH / 2, sz * (f.wid / 2 - 0.35));
    g.add(leg);
  }
  // 底部横撑(沿 X 两根,稳固机身)
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(f.len - 0.6, 0.08, 0.08), mats.leg);
    cross.position.set(0, 0.14, s * (f.wid / 2 - 0.45));
    g.add(cross);
  }

  group.add(g);
}

// ---------- ②⑥ 气浮台面(机身槽内 + 毛毡面 + 气孔点阵) ----------
// 在机身顶面(topY)下方铺设毛毡层 + 4×3 网格气孔,作为翻转台静态
// 气浮腔示意(玻璃悬浮时直接落在毛毡面 + 气垫之上)
function addAirTable(group, mats) {
  const a = IGFLIP.airFloat;
  const g = new THREE.Group();
  g.name = '气浮台面(台面槽内)';

  // 毛毡面(在 topY 下方,留出气孔点阵高度,顶面 = topY - a.feltT)
  const feltY = IGFLIP.frame.topY - a.feltT;
  const felt = mesh(
    new THREE.BoxGeometry(IGFLIP.frame.len - 0.4, a.feltT, IGFLIP.frame.wid - 0.2),
    mats.felt, { receiveShadow: true },
  );
  felt.position.set(0, feltY / 2 + 0.2, 0); // 中心点 y = feltY/2(略抬)
  g.add(felt);

  // 气孔点阵(4×3 网格,深色小圆盘,示意"密布气孔")
  const cols = 4, rows = 3;
  const spanX = (cols - 1) * a.holeGapX;
  const spanZ = (rows - 1) * a.holeGapZ;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const hole = mesh(
        new THREE.CircleGeometry(a.holeR, 12),
        mats.hole,
      );
      hole.rotation.x = -Math.PI / 2; // 面朝 +Y
      // 位置(台面局部坐标,中心点 0,0;毛毡面顶 = topY - a.feltT)
      const x = -spanX / 2 + i * a.holeGapX;
      const z = -spanZ / 2 + j * a.holeGapZ;
      hole.position.set(x, IGFLIP.frame.topY - 0.001, z); // 微抬 0.001 防 z-fighting
      g.add(hole);
    }
  }

  group.add(g);
  return g;
}

// ---------- ③⑦ 翻转架(台身西端横轴 + 轴承座 + 翻板 + 板底加强筋 + 翻板气浮) ----------
// 翻板绕 X 轴(台身西端横轴)翻转:平放(0°,板面 = topY 接料)↔ 立起
// (-maxDeg,玻璃竖立转序,面朝参观通道)。轴在台身西端(pivotX),
// 翻板自轴向东展开(本地 +X 伸出),平放时板中心在 pivotX + len/2。
// T-142:翻板上下两面加 3×2 气孔点阵,玻璃悬浮 +0.012(始终不贴靠翻板)
function addFlip(group, mats) {
  const f = IGFLIP.frame;
  const fl = IGFLIP.flip;
  const a = IGFLIP.airFloat;
  const g = new THREE.Group();
  g.name = '翻转架(台西端横轴)';

  const pivotY = f.topY - fl.t / 2; // 翻转轴高:翻板平放时板面恰在 topY
  // 轴承座 ×2(横轴两端,支于台面)
  for (const s of [-1, 1]) {
    const pedestal = mesh(new THREE.BoxGeometry(0.18, 0.32, 0.13), mats.bearing);
    pedestal.name = '翻转轴承座';
    pedestal.position.set(fl.pivotX, pivotY - 0.19, s * (fl.wid / 2 - 0.3));
    g.add(pedestal);
  }
  // 翻转轴(沿 X,架在轴承座之间,供翻板铰接)
  const axle = mesh(new THREE.CylinderGeometry(0.035, 0.035, fl.wid + 0.12, 10), mats.bearing);
  axle.name = '翻转轴(沿 X)';
  axle.rotation.z = Math.PI / 2; // 轴沿 X
  axle.position.set(fl.pivotX, pivotY, 0);
  g.add(axle);

  // 翻板组件(绕 X 翻转;本地:板西缘 = x 0 落在翻转轴上,向 +X 展开)
  const pivot = new THREE.Group();
  pivot.name = '翻板(绕 X 翻转)';
  // 板面(平放时板面顶 = 本地 y0 = topY;板中心置本地 x +len/2)
  const plate = mesh(new THREE.BoxGeometry(fl.len, fl.t, fl.wid), mats.plate, { receiveShadow: true });
  plate.position.set(fl.len / 2, 0, 0);
  pivot.add(plate);
  // 板底加强筋 ×2(沿 Z,增强翻板刚度)
  for (const s of [-1, 1]) {
    const rib = mesh(new THREE.BoxGeometry(fl.len - 0.2, 0.11, 0.06), mats.rib);
    rib.position.set(fl.len / 2, -fl.t / 2 - 0.055, s * (fl.wid / 2 - 0.35));
    pivot.add(rib);
  }

  // T-142 翻板气孔点阵(3×2,板上表面 + 板下表面)
  // 板上表面:孔朝 +Y,玻璃悬浮于此面 +0.012,气垫持续顶住玻璃
  const cols = 3, rows = 2;
  const spanX = (cols - 1) * a.holeGapX * 0.9;
  const spanZ = (rows - 1) * a.holeGapZ * 0.9;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const upper = mesh(new THREE.CircleGeometry(a.holeR, 12), mats.hole);
      upper.rotation.x = -Math.PI / 2;
      upper.position.set(
        fl.len / 2 - spanX / 2 + i * a.holeGapX * 0.9,
        fl.t / 2 + 0.001, // 板上表面微抬防 z-fighting
        -spanZ / 2 + j * a.holeGapZ * 0.9,
      );
      pivot.add(upper);
      // 板下表面(气浮腔示意)
      const lower = mesh(new THREE.CircleGeometry(a.holeR, 12), mats.hole);
      lower.rotation.x = Math.PI / 2; // 面朝 -Y
      lower.position.set(
        fl.len / 2 - spanX / 2 + i * a.holeGapX * 0.9,
        -fl.t / 2 - 0.001,
        -spanZ / 2 + j * a.holeGapZ * 0.9,
      );
      pivot.add(lower);
    }
  }

  // 板上中空玻璃(演示工件,随板立/平翻转;T-142 起玻璃悬浮于
  // 翻板面之上 +0.012,不贴靠,材质独立克隆 —— 与全厂玻璃淡出动画
  // 隔离,不互相影响)
  const sheet = mesh(new THREE.BoxGeometry(IGFLIP.glass.len, IGFLIP.glass.t, IGFLIP.glass.wid), mats.glass.clone());
  sheet.name = '翻转台玻璃片(气浮悬浮)';
  sheet.position.set(fl.len / 2, fl.t / 2 + a.floatGap + IGFLIP.glass.t / 2, 0);
  pivot.add(sheet);

  pivot.position.set(fl.pivotX, pivotY, 0);
  g.add(pivot);

  // 液压推杆 ×2(台架内:缸体固定台面下 + 活塞杆顶翻板底,随翻板联动)
  for (const s of [-1, 1]) {
    const cyl = mesh(new THREE.CylinderGeometry(IGFLIP.cylinder.r, IGFLIP.cylinder.r, IGFLIP.cylinder.len, 10), mats.cyl);
    cyl.rotation.x = Math.PI / 2; // 轴沿 X(推杆斜顶,演示示意即可水平布置)
    cyl.position.set(fl.pivotX - 0.25, f.topY - 0.18, s * (fl.wid / 2 - 0.55));
    g.add(cyl);
  }

  group.add(g);
  return { pivot, sheet }; // joints.flip = pivot(绕 X 立/平翻转)/ joints.glass = 板上玻璃(随板)
}

// ---------- ⑧ 高压风机箱(立式离心风机,台北侧东端) ----------
// 叶轮 6 桨叶绕 Y 旋转;出风口在顶,接供风管
function addAirFan(group, mats) {
  const f = IGFLIP.airFan;
  const g = new THREE.Group();
  g.name = '高压风机箱(气浮动力)';

  // 底座(落地)
  const base = mesh(new THREE.BoxGeometry(f.w + 0.1, 0.08, f.d + 0.1), mats.fanBody);
  base.position.set(f.x, 0.04, f.z);
  g.add(base);

  // 风机箱主体
  const box = mesh(new THREE.BoxGeometry(f.w, f.h - 0.16, f.d), mats.fanBox);
  box.position.set(f.x, 0.08 + (f.h - 0.16) / 2, f.z);
  g.add(box);

  // 顶筒(出风口,接供风管)
  const tube = mesh(new THREE.CylinderGeometry(f.tubeR, f.tubeR, f.tubeH, 12), mats.fanTube);
  tube.position.set(f.x, f.h - 0.08 + f.tubeH / 2, f.z);
  g.add(tube);

  // 顶筒顶面"出风"暗色(气浮运行示意)
  const tubeTop = mesh(new THREE.CircleGeometry(f.tubeR * 0.95, 12), mats.hole);
  tubeTop.rotation.x = -Math.PI / 2;
  tubeTop.position.set(f.x, f.h - 0.08 + f.tubeH + 0.001, f.z);
  g.add(tubeTop);

  // 叶轮(6 桨叶绕 Y 旋转;位于风机箱内,顶面贴顶筒底)
  // 用 Group 包裹叶轮,主循环旋转叶轮
  const impellerGroup = new THREE.Group();
  impellerGroup.name = '叶轮(气浮风机)';
  impellerGroup.position.set(f.x, f.h - 0.18, f.z);
  // 中心轮毂
  const hub = mesh(
    new THREE.CylinderGeometry(f.impeller.r * 0.25, f.impeller.r * 0.25, f.impeller.h, 8),
    mats.impeller,
  );
  impellerGroup.add(hub);
  // 6 桨叶(径向矩形,从中心向四周伸出)
  const bladeR = f.impeller.r * 0.95;
  const bladeW = f.impeller.h * 0.7, bladeL = bladeR - f.impeller.r * 0.3;
  for (let i = 0; i < f.impeller.blades; i++) {
    const blade = mesh(new THREE.BoxGeometry(bladeL, f.impeller.h * 0.45, bladeW), mats.impeller);
    blade.position.set(bladeL / 2 + f.impeller.r * 0.3, 0, 0);
    // 旋转摆放(6 等分,绕 Y)
    const wrapper = new THREE.Group();
    wrapper.rotation.y = (i / f.impeller.blades) * Math.PI * 2;
    wrapper.add(blade);
    impellerGroup.add(wrapper);
  }
  g.add(impellerGroup);

  // 铭牌(柜身前面板,小字标识"高压风机 · 气浮")
  const tag = mesh(new THREE.BoxGeometry(f.w * 0.5, 0.12, 0.01), new THREE.MeshStandardMaterial({
    color: 0x1f2a36, metalness: 0.3, roughness: 0.5,
  }));
  tag.position.set(f.x, 0.5, f.z + f.d / 2 + 0.011);
  g.add(tag);

  group.add(g);
  return { impellerGroup, base }; // joints.fan = impellerGroup(绕 Y 旋转)
}

// ---------- ⑨ 供风管路(顶筒 → 沿台身 → 气浮腔) ----------
// 主风管:水平,沿台身西端 -1.5 走;支风管:从主风管端 → 垂直下行到气浮腔;
// 副风管:直接到翻板气浮腔(沿翻板底面,演示)
function addAirDuct(group, mats) {
  const d = IGFLIP.airDuct;
  const g = new THREE.Group();
  g.name = '供风管路';

  // 主风管(水平,沿 Z 负向,接风机顶筒 → 至台身西端 -1.5)
  // 风机顶筒出口 = {x:1.45, y:0.7, z:-1.55};台身西端 = {x:-1.5, y:0.7, z:-1.45}
  const m0 = d.main.from, m1 = d.main.to;
  // 用两点间 CylinderGeometry(沿两点连线方向)
  const mainLen = Math.hypot(m1.x - m0.x, 0, m1.z - m0.z);
  const main = mesh(new THREE.CylinderGeometry(d.main.r, d.main.r, mainLen, 10), mats.duct);
  // 旋转:从 +Y 方向摆到 (m1 - m0) 方向
  main.position.set((m0.x + m1.x) / 2, m0.y, (m0.z + m1.z) / 2);
  // 圆柱沿 +Y,需旋转到 X 负向且稍 Z 位移
  const dir = new THREE.Vector3(m1.x - m0.x, 0, m1.z - m0.z).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  main.quaternion.copy(quat);
  g.add(main);

  // 主风管端 → 折弯下到台面气浮腔(z=0 居中,Y 下到气浮腔 0.5)
  const b0 = d.branch.from, b1 = d.branch.to;
  // 折弯支管:从 b0 水平延伸到 b0.x + 0 → 下到 b1
  // 水平段(沿 X 负向从 -1.5 → -1.5,无水平位移,所以直接下行)
  const vLen = b0.y - b1.y; // 0.2
  const vert = mesh(new THREE.CylinderGeometry(d.branch.r, d.branch.r, vLen, 10), mats.duct);
  vert.position.set((b0.x + b1.x) / 2, (b0.y + b1.y) / 2, (b0.z + b1.z) / 2);
  g.add(vert);

  // 折弯 90° 弯头 ×2(风机顶筒 + 主风管 + 支风管)
  // 弯头用 TorusGeometry 1/4 弧(简化:用小球覆盖节点,美观即可)
  for (const p of [m0, b0]) {
    const elbow = mesh(new THREE.SphereGeometry(d.main.r * 1.1, 8, 8), mats.duct);
    elbow.position.set(p.x, p.y, p.z);
    g.add(elbow);
  }

  // 副风管(到翻板气浮腔,沿翻板底面下方向 +X 延伸到翻板中)
  const f0 = d.toFlip;
  const sidePipe = mesh(new THREE.CylinderGeometry(f0.r, f0.r, f0.len, 10), mats.duct);
  // 沿 X 方向(从主支管端 -1.5 +0.3 = -1.2 延伸到 0.3 翻板中)
  sidePipe.position.set((-1.2 + f0.x) / 2, f0.y, f0.z);
  sidePipe.rotation.z = Math.PI / 2; // 由 +Y 旋到 +X
  g.add(sidePipe);
  // 副风管端部小弯头
  const endCap = mesh(new THREE.SphereGeometry(f0.r * 1.1, 8, 8), mats.duct);
  endCap.position.set(f0.x, f0.y, f0.z);
  g.add(endCap);

  group.add(g);
}

// ---------- ⑩ 气浮运行指示灯(电控柜西侧顶,绿/红双色,绿脉动) ----------
function addAirLamp(group, mats) {
  const l = IGFLIP.airLamp;
  const g = new THREE.Group();
  g.name = '气浮运行指示灯(电控柜顶)';

  // 绿(气浮运行,脉动)
  const green = mesh(new THREE.SphereGeometry(0.045, 12, 8), mats.airLampG);
  green.name = '气浮运行-绿';
  green.position.set(l.x, l.y, l.z);
  g.add(green);

  // 红(气浮故障,默认灭)
  const red = mesh(new THREE.SphereGeometry(0.045, 12, 8), mats.airLampR);
  red.name = '气浮故障-红';
  red.position.set(l.x + 0.13, l.y, l.z);
  g.add(red);

  // 安装支架(短杆,贴电控柜顶)
  const stem = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), mats.bearing);
  stem.position.set(l.x + 0.065, l.y - 0.06, l.z);
  g.add(stem);

  group.add(g);
  return { green, red };
}

// ---------- ⑪ 气流粒子(从台面气孔喷出微粒,演示气垫) ----------
// 粒子数:与气孔数匹配(台面 12 孔 + 翻板 6 孔,演示用 36 粒子 = 3 个粒子/孔)
function addAirParticle(group, mats) {
  const p = IGFLIP.airParticle;
  const af = IGFLIP.airFloat;

  // 粒子初始位置:基于台面 12 个气孔位置(略偏移循环分配)
  const positions = new Float32Array(p.count * 3);
  const velocities = new Float32Array(p.count * 3);
  const lives = new Float32Array(p.count);

  const cols = 4, rows = 3;
  for (let k = 0; k < p.count; k++) {
    // 在气孔附近取样(每个气孔 3 粒子)
    const holeIdx = k % (cols * rows);
    const i = holeIdx % cols;
    const j = Math.floor(holeIdx / cols);
    const spanX = (cols - 1) * af.holeGapX;
    const spanZ = (rows - 1) * af.holeGapZ;
    const x0 = -spanX / 2 + i * af.holeGapX + (Math.random() - 0.5) * af.holeR * 2;
    const z0 = -spanZ / 2 + j * af.holeGapZ + (Math.random() - 0.5) * af.holeR * 2;
    // Y 略低于台面,粒子向上喷出
    positions[k * 3 + 0] = x0;
    positions[k * 3 + 1] = IGFLIP.frame.topY - 0.005;
    positions[k * 3 + 2] = z0;
    velocities[k * 3 + 0] = (Math.random() - 0.5) * p.spread;
    velocities[k * 3 + 1] = p.speed * (0.7 + Math.random() * 0.3);
    velocities[k * 3 + 2] = (Math.random() - 0.5) * p.spread;
    // 寿命错开(每个气孔 3 粒子相位不同,持续呈现)
    lives[k] = Math.random() * p.life;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: p.color,
    size: p.size,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const points = new THREE.Points(geom, mat);
  points.name = '气流粒子(气浮气垫示意)';
  group.add(points);

  // 返回元数据供主循环驱动
  return { points, velocities, lives, positions, count: p.count, life: p.life, topY: IGFLIP.frame.topY };
}

// ---------- ⑤ 电控柜(柜体 + 触控屏 + 三色信号灯,台北侧操作位) ----------
function addCabinet(group, mats) {
  const c = IGFLIP.cabinet;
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

// ---------- 入口:构建中空线翻转台 ----------
export function createIgFlipTable(scene) {
  const d = IGFLIP;
  const root = new THREE.Group();
  root.name = '中空玻璃翻转台';
  const mats = createMaterials();

  addFrame(root, mats);
  addAirTable(root, mats);
  const { pivot, sheet } = addFlip(root, mats);
  const { impellerGroup: fanImpeller } = addAirFan(root, mats);
  addAirDuct(root, mats);
  const airLamp = addAirLamp(root, mats);
  const airParticle = addAirParticle(root, mats);
  addCabinet(root, mats);

  // S3 建模真实性:操作侧附件(真实翻转台 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台体南侧(相对坐标,见 IGFLIP.operator)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '翻转台', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '翻转台', ...oc });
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
      flip: pivot, // 翻板绕 X 立/平翻转
      glass: sheet, // 翻板上玻璃(随板,气浮悬浮)
      fan: fanImpeller, // T-142 叶轮(气浮风机,主循环绕 Y 旋转)
      airLampG: airLamp.green, // T-142 气浮运行-绿
      airLampR: airLamp.red, // T-142 气浮故障-红
    },
    // 暴露气流粒子驱动元数据(主循环步进位置/速度/寿命)
    _airParticle: airParticle,
  };
}
