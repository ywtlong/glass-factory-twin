// 四边磨边机(T-008 初建 / T-025 细节升级):磨边线核心设备 —— 玻璃四边金刚石磨边加工
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,传送带居中);
//      ② 传送带(皮带 + 两端驱动滚筒,玻璃沿 X 行进);
//      ③ 压梁(传送带上方压辊,防玻璃翘起);
//      ④ 磨头组 ×4(T-025 升级:金刚石磨轮组(磨削带 + 基体端盖 + 锁紧螺母)+
//         进给丝杠(丝杠轴 + 螺纹环 + 双轴承座 + 调节手轮),磨头沿 Z 可进给适配玻璃厚度);
//      ⑤ 冷却水装置(冷却水箱 + 水泵 + 主管/分配管 + 竖管/横臂 + 喷淋嘴朝磨削接触点);
//      ⑥ 传送带上待磨玻璃(演示工件,边缘磨亮);
//      ⑦ 冷却水雾粒子特效(T-025:每磨头在磨轮与玻璃接触点持续喷洒,重力回落)。
// 去品牌化:参考行业主流四边磨边机(直线传送 + 四磨头)形态,不含任何品牌标识。
// 关节(供 T-035 骨骼 / T-039 水雾特效复用):joints.wheels[4] 磨轮自转、
//      joints.drums[2] 滚筒转动、joints.glass 玻璃沿 X 往复、joints.sprays[4] 水雾粒子。
import * as THREE from 'three';
import { EDGING } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { brushedMetal, paintedMetal, glassMaterial, rubberMaterial } from '../materials.js'; // T-021 材质库

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质(T-025:整体接入 T-021 全厂材质库,替换原平铺 MeshStandardMaterial) ----------
function createMaterials() {
  const e = EDGING;
  return {
    body: paintedMetal({ color: e.frame.body }), // 侧板/端板(烤漆工业蓝灰)
    leg: paintedMetal({ color: e.frame.leg }), // 支腿/横撑(烤漆深钢灰)
    belt: rubberMaterial({ color: e.conveyor.belt }), // 皮带(橡胶哑光)
    drum: brushedMetal({ color: e.conveyor.drum }), // 驱动滚筒(拉丝不锈钢)
    hub: paintedMetal({ color: e.head.hub }), // 电机座/滑座(安全橙烤漆)
    wheelBand: brushedMetal({ color: e.head.wheelBand }), // 金刚石磨削带(拉丝亮银,圆周面)
    wheelBase: paintedMetal({ color: e.head.wheelBase }), // 磨轮基体端盖(深钢灰)
    screw: brushedMetal({ color: e.head.screw.color }), // 进给丝杠/螺纹环(拉丝不锈钢)
    handwheel: paintedMetal({ color: e.head.screw.handColor }), // 调节手轮(安全橙烤漆)
    guard: paintedMetal({ color: e.head.guard }), // 磨轮罩(安全黄烤漆)
    tank: paintedMetal({ color: e.coolant.tankColor }), // 冷却水箱(工业蓝烤漆)
    pipe: brushedMetal({ color: e.coolant.pipe }), // 水管(拉丝不锈钢)
    nozzle: brushedMetal({ color: e.coolant.nozzle }), // 喷淋嘴(拉丝不锈钢)
    grating: brushedMetal({ color: e.coolant.grating }), // 水箱沉淀/滤网过滤格栅
    dust: paintedMetal({ color: e.dust.ductColor }), // 集尘支管(与中央除尘管道同色)
    glass: glassMaterial({ color: e.glass.color }), // 玻璃高光(淡蓝透明)
    hmiBody: paintedMetal({ color: e.hmi.body }), // 电控柜柜体(工业深灰)
    hmiScreen: new THREE.MeshStandardMaterial({ color: e.hmi.screen, emissive: e.hmi.screenLit, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 }), // 触摸屏(通电青蓝)
    lampGreen: new THREE.MeshStandardMaterial({ color: e.hmi.lampGreen, emissive: e.hmi.lampGreen, emissiveIntensity: 0.6, roughness: 0.4 }), // 绿(运行)
    lampYellow: new THREE.MeshStandardMaterial({ color: e.hmi.lampYellow, emissive: 0xe0cf55, emissiveIntensity: 0.25, roughness: 0.4 }), // 黄(待机/提醒,暗)
    lampRed: new THREE.MeshStandardMaterial({ color: e.hmi.lampRed, emissive: e.hmi.lampRed, emissiveIntensity: 0.18, roughness: 0.4 }), // 红(报警,暗)
  };
}

// ---------- ⑧ PLC 触摸屏电控操作台(T-163 真实化:双边磨边机标准配置) ----------
// 形态:立式电控柜(柜体 + 触摸屏 HMI 通电青蓝 + 顶部三色信号灯);落位机身东端
//      外侧地面,与冷却水箱相邻构成"水电气 + 控制"一体操作岛,正对玻璃进出料方向。
function addControlCabinet(group, mats) {
  const h = EDGING.hmi;
  const g = new THREE.Group();
  g.name = 'PLC 触摸屏电控操作台';

  // 柜体(立式,顶面 = h)
  const body = mesh(new THREE.BoxGeometry(h.w, h.h, h.d), mats.hmiBody, { receiveShadow: true });
  body.position.set(h.x, h.h / 2, h.z);
  g.add(body);

  // 触摸屏 HMI(柜体上部斜面朝操作侧 -Z,通电青蓝自发光)
  const screen = mesh(new THREE.BoxGeometry(h.w * 0.72, 0.42, 0.03), mats.hmiScreen);
  screen.position.set(h.x, h.h * 0.72, h.z - h.d / 2 - 0.015);
  screen.rotation.x = -0.18; // 微仰,便于站立操作阅读
  g.add(screen);

  // 三色信号灯(柜顶,绿/黄/红 一字排开)
  const lampYs = h.h + 0.04;
  const specs = [
    { m: mats.lampGreen, dx: -0.12 },
    { m: mats.lampYellow, dx: 0 },
    { m: mats.lampRed, dx: 0.12 },
  ];
  for (const s of specs) {
    const lamp = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), s.m);
    lamp.position.set(h.x + s.dx, lampYs, h.z);
    g.add(lamp);
  }

  // 柜底接线端子盒(矮盒,示意强电进出)
  const term = mesh(new THREE.BoxGeometry(h.w * 0.8, 0.1, h.d * 0.8), mats.pipe);
  term.position.set(h.x, 0.05, h.z);
  g.add(term);

  group.add(g);
}

// ---------- ⑨ 水箱沉淀/滤网过滤格栅(T-163 真实化:循环沉淀过滤水箱) ----------
// 真实双边磨边机"磨边在带循环沉淀、滤网过滤的水箱结构";在水箱顶盖开口处铺不锈钢
// 网纹格栅(纵横细杆),示意玻璃屑沉淀过滤,玻璃沫不回带污染磨削面。
function addTankGrille(group, mats) {
  const c = EDGING.coolant;
  const t = c.tank;
  const g = new THREE.Group();
  g.name = '水箱沉淀过滤格栅';

  const topY = t.h; // 水箱顶面(相对机身 root)
  const cx = t.x, cz = t.z;
  const barR = 0.012;
  const nX = 5, nZ = 4; // 纵横杆数

  // 纵向杆(沿 Z)
  for (let i = 0; i < nZ; i++) {
    const dz = -t.d / 2 + (t.d / (nZ - 1)) * i;
    const bar = mesh(new THREE.CylinderGeometry(barR, barR, t.w * 0.86, 6), mats.grating);
    bar.rotation.x = Math.PI / 2; // 轴沿 Z
    bar.position.set(cx, topY + 0.012, cz + dz);
    g.add(bar);
  }
  // 横向杆(沿 X)
  for (let i = 0; i < nX; i++) {
    const dx = -t.w / 2 + (t.w / (nX - 1)) * i;
    const bar = mesh(new THREE.CylinderGeometry(barR, barR, t.d * 0.86, 6), mats.grating);
    bar.rotation.z = Math.PI / 2; // 轴沿 X
    bar.position.set(cx + dx, topY + 0.012, cz);
    g.add(bar);
  }

  group.add(g);
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿 + 横撑) ----------
function addFrame(group, mats) {
  const f = EDGING.frame;
  const g = new THREE.Group();
  g.name = '磨边机机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  // 两侧长侧板(沿 X,围出传送带槽)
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
    leg.position.set(sx * (f.len / 2 - 0.35), sideTop - sideH / 2 - legH / 2, sz * (f.wid / 2 - 0.3));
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

// ---------- ② 传送带(皮带 + 两端驱动滚筒;皮带面顶 = topY) ----------
function addConveyor(group, mats) {
  const f = EDGING.frame;
  const c = EDGING.conveyor;
  const g = new THREE.Group();
  g.name = '传送带';

  // 皮带面(顶面 = topY,玻璃承载面)
  const belt = mesh(new THREE.BoxGeometry(c.beltLen, 0.04, c.beltWid), mats.belt, { receiveShadow: true });
  belt.position.y = f.topY - 0.02;
  g.add(belt);

  // 两端驱动滚筒(轴沿 Z;包轴组,供自转动画)
  const drums = [];
  for (const s of [-1, 1]) {
    const axis = new THREE.Group();
    axis.name = '驱动滚筒(沿 Z 自转)';
    axis.rotation.x = Math.PI / 2; // 组内圆柱轴转至沿 Z
    const drum = mesh(new THREE.CylinderGeometry(c.drumR, c.drumR, c.drumLen, 14), mats.drum);
    axis.add(drum);
    axis.position.set(s * (c.beltLen / 2 + 0.05), f.topY - 0.02 - c.drumR, 0);
    g.add(axis);
    drums.push(drum);
  }

  group.add(g);
  return drums;
}

// ---------- ③ 压梁(传送带上方,压辊朝下接触玻璃) ----------
function addPress(group, mats) {
  const f = EDGING.frame;
  const p = EDGING.press;
  const g = new THREE.Group();
  g.name = '压梁';

  const beam = mesh(new THREE.BoxGeometry(p.len, p.h, p.w), mats.body);
  beam.position.y = f.topY + 0.42;
  g.add(beam);

  // 压辊 ×N(梁底,朝下压玻璃;轴沿 Z)
  for (let i = 0; i < p.rollerCount; i++) {
    const rx = -p.len / 2 + (p.len / (p.rollerCount - 1)) * i;
    const axis = new THREE.Group();
    axis.rotation.x = Math.PI / 2; // 圆柱轴沿 Z
    const roller = mesh(new THREE.CylinderGeometry(p.rollerR, p.rollerR, 0.8, 12), mats.belt);
    axis.add(roller);
    axis.position.set(rx, beam.position.y - p.h / 2 - p.rollerR, 0);
    g.add(axis);
  }

  // 压梁支架 ×2(两端连到机身侧板)
  for (const s of [-1, 1]) {
    const brk = mesh(new THREE.BoxGeometry(0.12, 0.4, 0.12), mats.leg);
    brk.position.set(s * (p.len / 2 - 0.5), beam.position.y - p.h / 2 - 0.2, 0);
    g.add(brk);
  }

  group.add(g);
}

// ---------- ④ 磨头组 ×4(T-025 升级:金刚石磨轮组 + 进给丝杠) ----------
// 磨轮贴玻璃左右边(z = ±(玻璃半宽 + 轮内缘贴边)),沿 X 交错:进料端(-)粗磨、出料端(+)精磨
// 金刚石磨轮组 = 圆周面磨削带(金刚石磨料亮银)+ 上下基体端盖(深钢灰,外露外圈磨料带)+ 锁紧螺母
// 进给丝杠 = 水平沿 Z 穿过电机座滑座(磨头进给调整),两端轴承座 + 外侧调节手轮
function addHeads(group, mats) {
  const f = EDGING.frame;
  const h = EDGING.head;
  const sc = h.screw;
  const g = new THREE.Group();
  g.name = '磨头组 ×4';
  const wheels = [];

  for (let i = 0; i < 4; i++) {
    const hg = new THREE.Group();
    hg.name = `磨头组${i + 1}(${h.xs[i] < 0 ? '粗磨' : '精磨'})`;
    const zSide = h.zs[i]; // 磨轮所在侧(±)
    const sign = zSide > 0 ? 1 : -1; // 侧向(右侧 + / 左侧 -)
    const colZ = sign * (f.wid / 2 - 0.1); // 立柱立于侧板顶

    // 立柱(侧板顶向上,支撑磨头)
    const colH = 0.55;
    const col = mesh(new THREE.BoxGeometry(0.14, colH, 0.14), mats.body);
    col.position.set(h.xs[i], h.topY + colH / 2, colZ);
    hg.add(col);

    // 悬臂(立柱顶 → 磨轮上方,沿 Z 内伸)
    const arm = mesh(new THREE.BoxGeometry(0.09, 0.12, Math.abs(colZ - zSide) + 0.1), mats.body);
    arm.position.set(h.xs[i], h.topY + colH - 0.08, (colZ + zSide) / 2);
    hg.add(arm);

    // 电机座/滑座(安全橙,运动部件;位于磨轮正上方,丝杠穿过 = 进给滑座)
    const wheelTopY = h.topY + 0.04 + h.wheelR; // 磨轮中心高(贴玻璃边中心) + 半径 → 轮顶
    const hub = mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), mats.hub);
    hub.position.set(h.xs[i], wheelTopY + 0.09, zSide);
    hg.add(hub);

    // ---- 金刚石磨轮组(轴垂直沿 Y,磨玻璃 Z 向边;自转绕 Y) ----
    const wheelGroup = new THREE.Group();
    wheelGroup.name = '金刚石磨轮组(自转)';
    // 磨削带:圆周面,金刚石磨料亮银(拉丝不锈钢质感)
    const band = mesh(new THREE.CylinderGeometry(h.wheelR, h.wheelR, h.wheelT, 24), mats.wheelBand);
    wheelGroup.add(band);
    // 基体端盖 ×2(上下端面,深钢灰;半径 0.62R → 外圈露出 0.38R 磨料带,真实磨轮结构)
    for (const s of [-1, 1]) {
      const cap = mesh(new THREE.CylinderGeometry(h.wheelR * h.hubCoreR, h.wheelR * h.hubCoreR, h.wheelT * 0.5 + 0.002, 20), mats.wheelBase);
      cap.position.y = s * h.wheelT * 0.26;
      wheelGroup.add(cap);
    }
    // 锁紧螺母(上端盖中心,轮轴顶端)
    const nut = mesh(new THREE.CylinderGeometry(h.nutR, h.nutR, h.nutH, 6), mats.leg);
    nut.position.y = h.wheelT * 0.26 + h.nutH / 2;
    wheelGroup.add(nut);
    wheelGroup.position.set(h.xs[i], h.topY + 0.04, zSide);
    hg.add(wheelGroup);
    wheels.push(wheelGroup); // 引用磨轮组(动画 rotation.y 自转,子件随转)

    // 磨轮罩(护罩,安全警示黄;罩住磨轮朝外一侧)
    const guard = mesh(new THREE.BoxGeometry(h.wheelT + 0.02, h.wheelR * 1.4, h.wheelR * 1.1), mats.guard);
    guard.position.set(h.xs[i], h.topY + 0.04, zSide - sign * 0.14);
    hg.add(guard);

    // ---- 进给丝杠(水平沿 Z 穿过滑座;内端靠磨轮外侧,外端伸到立柱外侧装手轮) ----
    const innerZ = zSide - sign * sc.inset; // 丝杠内端(靠玻璃侧)
    const outerZ = colZ + sign * sc.outer; // 丝杠外端(立柱外侧)
    const screwY = wheelTopY + 0.09; // 与滑座中心同高(丝杠穿过滑座)
    const screwLen = Math.abs(outerZ - innerZ);
    // 丝杠轴(细长圆柱,轴沿 Z)
    const shaft = mesh(new THREE.CylinderGeometry(sc.r, sc.r, screwLen, 10), mats.screw);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(h.xs[i], screwY, (innerZ + outerZ) / 2);
    hg.add(shaft);
    // 螺纹环 ×N(细环套丝杠,视觉螺纹感;均匀分布)
    for (let k = 0; k < sc.threadN; k++) {
      const ring = mesh(new THREE.TorusGeometry(sc.threadR, 0.004, 6, 12), mats.screw);
      ring.position.set(h.xs[i], screwY, innerZ + sign * (0.05 + k * (screwLen - 0.1) / (sc.threadN - 1)));
      hg.add(ring);
    }
    // 轴承座 ×2(内端小座包丝杠 / 外端支座上装手轮)
    const brgIn = mesh(new THREE.BoxGeometry(sc.brg, sc.brg, 0.07), mats.leg);
    brgIn.position.set(h.xs[i], screwY, innerZ - sign * 0.035);
    hg.add(brgIn);
    const brgOut = mesh(new THREE.BoxGeometry(sc.brg + 0.02, sc.brg + 0.02, 0.08), mats.leg);
    brgOut.position.set(h.xs[i], screwY, outerZ + sign * 0.04);
    hg.add(brgOut);
    // 调节手轮(轮缘环 + 辐条 ×3 + 中心毂;面垂直 Z,旋动即调节进给)
    const hw = new THREE.Group();
    hw.name = '进给调节手轮';
    const rim = mesh(new THREE.TorusGeometry(sc.handR, 0.013, 8, 20), mats.handwheel);
    hw.add(rim);
    for (let k = 0; k < 3; k++) {
      const spoke = mesh(new THREE.BoxGeometry(sc.handR * 1.7, 0.012, 0.008), mats.handwheel);
      spoke.rotation.z = (k / 3) * Math.PI; // 三辐条绕 Z 均布
      hw.add(spoke);
    }
    const hubC = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), mats.leg);
    hubC.rotation.x = Math.PI / 2; // 中心毂轴沿 Z(穿丝杠)
    hw.add(hubC);
    hw.position.set(h.xs[i], screwY, outerZ + sign * (0.04 + sc.handR + 0.015));
    hg.add(hw);

    g.add(hg);
  }

  group.add(g);
  return wheels;
}

// ---------- ⑤ 冷却水装置(水箱 + 水泵 + 主管/分配管 + 竖管/横臂 + 喷淋嘴) ----------
// 回路示意:水箱(南侧)→ 主管沿 Z → 分配管沿 X 贴南侧板 → 竖管升至磨头 → 横臂内伸 → 喷淋嘴朝磨削接触点
function addCoolant(group, mats) {
  const f = EDGING.frame;
  const c = EDGING.coolant;
  const h = EDGING.head;
  const g = new THREE.Group();
  g.name = '冷却水装置';
  const pipeR = 0.02;

  // 冷却水箱(机身南侧地面)
  const tank = mesh(new THREE.BoxGeometry(c.tank.w, c.tank.h, c.tank.d), mats.tank);
  tank.position.set(c.tank.x, c.tank.h / 2, c.tank.z);
  g.add(tank);
  // 水箱铭牌位(浅色饰条,去品牌化)
  const plate = mesh(new THREE.BoxGeometry(c.tank.w * 0.5, 0.08, 0.02), mats.nozzle);
  plate.position.set(c.tank.x, c.tank.h * 0.7, c.tank.z + c.tank.d / 2 + 0.01);
  g.add(plate);

  // 水泵(水箱顶)
  const pump = mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), mats.body);
  pump.position.set(c.tank.x, c.tank.h + 0.11, c.tank.z);
  g.add(pump);

  // 主管:水箱 → 机身南侧(沿 Z,细圆柱,轴转至沿 Z)
  const yM = f.topY * 0.55; // 管路水平高度
  const zMain = f.wid / 2 + 0.05; // 分配管贴南侧板外
  const pipe1 = mesh(new THREE.CylinderGeometry(pipeR, pipeR, Math.abs(c.tank.z - zMain) + 0.3, 8), mats.pipe);
  pipe1.rotation.x = Math.PI / 2;
  pipe1.position.set(c.tank.x, yM, (c.tank.z + zMain) / 2);
  g.add(pipe1);

  // 分配管:沿 X 贴南侧板(z = zMain),从水箱侧延伸到机身对侧
  const pipe2 = mesh(new THREE.CylinderGeometry(pipeR, pipeR, f.len + 0.6, 8), mats.pipe);
  pipe2.rotation.z = Math.PI / 2;
  pipe2.position.set(0, yM, zMain);
  g.add(pipe2);

  // 每磨头:竖管(分配管 → 磨头高度)+ 横臂(侧板外 → 磨轮上方)+ 喷淋嘴(朝磨削接触点)
  for (let i = 0; i < 4; i++) {
    const bx = h.xs[i];
    const zSide = h.zs[i];
    const riserLen = f.topY + 0.3 - yM;
    const riser = mesh(new THREE.CylinderGeometry(0.015, 0.015, riserLen, 6), mats.pipe);
    riser.position.set(bx, yM + riserLen / 2, zMain);
    g.add(riser);
    const armLen = Math.abs(zMain - zSide);
    const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, armLen, 6), mats.pipe);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(bx, f.topY + 0.3, (zMain + zSide) / 2);
    g.add(arm);
    // 喷淋嘴(锥尖朝下指向磨轮与玻璃接触点;磨轮中心高,冷却水直喷磨削区)
    const nozzle = mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.1, 8), mats.nozzle);
    nozzle.position.set(bx, f.topY + 0.05, zSide);
    nozzle.rotation.x = Math.PI; // 锥尖(小半径端)朝下,喷口对准磨削接触点
    g.add(nozzle);
  }

  group.add(g);
}

// ---------- ⑩ 局部除尘系统(T-172 真实化:磨边机磨削区隔离罩 + 集尘支管) ----------
// 形态:4 个磨削区隔离罩(半透钢灰,罩住磨轮磨削区防粉尘崩离)+ 集尘水平母管(机身顶)
//      + 4 根罩顶立管 + 1 根立管(母管 → 中央除尘支管起点 世界 x=-36,z=4,y=3.0),
//      接入既有中央除尘管道(environment-details.js ③),实现"设备 → 中央除尘"连线合理性。
// 依据(Web 搜索 2026-08-17):山东耀东 CN222767987U 玻璃磨边装置"隔离罩 + 导气管 +
//      吸尘器"捕集玻璃粉尘;新日环保/柯尔森 磨边机除尘器 = 吸尘罩 + 除尘管道 + 除尘器
//      + 风机;玻璃磨边产生大量玻璃粉尘,须配置除尘系统(职业健康/设备磨损)。
function addDustHood(group, mats) {
  const f = EDGING.frame;
  const h = EDGING.head;
  const d = EDGING.dust;
  const g = new THREE.Group();
  g.name = '磨边机局部除尘';

  // 隔离罩材质(半透钢灰,罩内磨轮/水雾仍可见)
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd6, metalness: 0.2, roughness: 0.5, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
  const topY = f.topY + 0.04; // 磨轮中心基准高
  const hoodBot = topY + h.wheelR + d.hood.h - 0.05; // 隔离罩底(略包住磨轮顶)

  // 4 个磨削区隔离罩(罩住磨轮磨削区)+ 罩顶立管 + 水平连接管(沿 Z 接母管)
  for (let i = 0; i < 4; i++) {
    const hood = mesh(new THREE.BoxGeometry(d.hood.w, d.hood.h, d.hood.d), hoodMat, { castShadow: false });
    hood.position.set(h.xs[i], hoodBot - d.hood.h / 2, h.zs[i]);
    g.add(hood);
    // 罩顶立管(隔离罩顶 → 水平母管)
    const vH = d.headerY - hoodBot;
    const vd = mesh(new THREE.CylinderGeometry(0.03, 0.03, vH, 8), mats.dust, { castShadow: false });
    vd.position.set(h.xs[i], hoodBot + vH / 2, h.zs[i]);
    g.add(vd);
    // 水平连接管(罩顶立管 → 母管 z=0,沿 Z)
    const conn = mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.abs(h.zs[i]), 8), mats.dust, { castShadow: false });
    conn.rotation.x = Math.PI / 2;
    conn.position.set(h.xs[i], d.headerY, h.zs[i] / 2);
    g.add(conn);
  }

  // 集尘水平母管(沿 X 跨机身,机身中心 z=0)
  const header = mesh(new THREE.CylinderGeometry(0.05, 0.05, f.len + 0.4, 10), mats.dust, { castShadow: false });
  header.rotation.z = Math.PI / 2;
  header.position.set(0, d.headerY, 0);
  g.add(header);

  // 立管(母管 → 中央除尘支管起点:本地 x=0,z=0 → 世界 x=-36,z=4,y=3.0)
  const riserH = d.riserTopY - d.headerY;
  const riser = mesh(new THREE.CylinderGeometry(0.05, 0.05, riserH, 10), mats.dust, { castShadow: false });
  riser.position.set(0, d.headerY + riserH / 2, 0);
  g.add(riser);
  // 立管顶 T 形接入弯(小盒示意接入中央支管起点)
  const cap = mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mats.dust, { castShadow: false });
  cap.position.set(0, d.riserTopY, 0);
  g.add(cap);

  group.add(g);
}

// ---------- ⑥ 传送带上待磨玻璃(演示工件,边缘磨亮) ----------
function addGlass(group, mats) {
  const f = EDGING.frame;
  const gl = EDGING.glass;
  const g = new THREE.Group();
  g.name = '待磨玻璃(沿 X 往复)';

  const sheet = mesh(new THREE.BoxGeometry(gl.len, 0.015, gl.wid), mats.glass);
  sheet.name = '待磨玻璃片';
  sheet.position.set(gl.baseX, f.topY + 0.03, 0);
  g.add(sheet);

  // 磨亮边缘示意(四边细亮条,强调已加工边)
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8e4ee, metalness: 0.6, roughness: 0.2 });
  for (const s of [-1, 1]) {
    const e1 = mesh(new THREE.BoxGeometry(gl.len, 0.02, 0.03), edgeMat);
    e1.position.set(gl.baseX, f.topY + 0.035, s * (gl.wid / 2 - 0.015));
    g.add(e1);
    const e2 = mesh(new THREE.BoxGeometry(0.03, 0.02, gl.wid), edgeMat);
    e2.position.set(gl.baseX + s * (gl.len / 2 - 0.015), f.topY + 0.035, 0);
    g.add(e2);
  }

  group.add(g);
  return sheet;
}

// ---------- ⑦ 冷却水雾粒子特效(T-025:每磨头在磨轮与玻璃接触点喷洒) ----------
// 粒子 = Points(BufferGeometry, DynamicDrawUsage),局部坐标(相对机身 root);
// 初始在接触点附近错开散布(立即呈现雾状),main.js 每帧按速度/重力/生命周期更新。
function addSprayFx(group, mats) {
  const h = EDGING.head;
  const sp = EDGING.spray;
  const g = new THREE.Group();
  g.name = '冷却水雾粒子';
  const sprays = [];

  const ptMat = new THREE.PointsMaterial({
    color: sp.color,
    size: sp.size,
    transparent: true,
    opacity: sp.opacity,
    depthWrite: false, // 雾粒子不写深度,柔和叠加
    sizeAttenuation: true,
  });

  const contactY = h.topY + 0.04 - h.wheelR + 0.02; // 磨轮底部贴玻璃边 → 磨削接触点高

  for (let i = 0; i < 4; i++) {
    const count = sp.count;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const life = new Float32Array(count);
    const lifeMax = new Float32Array(count);
    const origin = new Float32Array([h.xs[i], contactY, h.zs[i]]);
    // 磨轮 i 自转方向(i%2 反向)→ 接触点表面线速度方向 → 水雾被甩出的主要方向
    const dir = i % 2 === 0 ? 1 : -1;

    for (let j = 0; j < count; j++) {
      // 初始:接触点附近微小散布,并随机分配剩余寿命(呈现持续雾状而非同步喷射)
      positions[j * 3] = origin[0] + (Math.random() - 0.5) * 0.03;
      positions[j * 3 + 1] = origin[1] + (Math.random() - 0.5) * 0.03;
      positions[j * 3 + 2] = origin[2] + (Math.random() - 0.5) * 0.03;
      // 初速:Z 向甩出(随磨轮旋转方向)+ X 随机飞散 + 轻微上扬,受重力回落
      velocities[j * 3] = (Math.random() - 0.5) * 0.7;
      velocities[j * 3 + 1] = 0.12 + Math.random() * 0.35;
      velocities[j * 3 + 2] = dir * (0.35 + Math.random() * 0.6);
      lifeMax[j] = sp.life[0] + Math.random() * (sp.life[1] - sp.life[0]);
      life[j] = Math.random() * lifeMax[j];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const pts = new THREE.Points(geo, ptMat);
    pts.name = `冷却水雾粒子${i + 1}`;
    g.add(pts);
    sprays.push({ pts, positions, velocities, life, lifeMax, origin, dir, count });
  }

  group.add(g);
  return sprays;
}

// ---------- 入口:构建四边磨边机 ----------
export function createEdgingMachine(scene) {
  const e = EDGING;
  const root = new THREE.Group();
  root.name = '四边磨边机';
  const mats = createMaterials();

  addFrame(root, mats);
  const drums = addConveyor(root, mats);
  addPress(root, mats);
  const wheels = addHeads(root, mats);
  addCoolant(root, mats);
  addTankGrille(root, mats); // T-163 水箱沉淀/滤网过滤格栅
  addControlCabinet(root, mats); // T-163 PLC 触摸屏电控操作台
  addDustHood(root, mats); // T-172 磨边机局部除尘(隔离罩 + 集尘支管接入中央除尘)
  const glass = addGlass(root, mats);
  const sprays = addSprayFx(root, mats);

  // S3 建模真实性:操作侧附件(真实磨边机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 EDGING.operator;北侧为上刷驱动电机)
  if (e.operator && e.operator.enabled !== false) {
    const oc = e.operator;
    const console1 = createOperatorConsole({ label: '磨边机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '磨边机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(e.pos.x, 0, e.pos.z);
  if (e.pos.ry) root.rotation.y = e.pos.ry;

  scene.add(root);
  return { root, joints: { wheels, drums, glass, sprays } }; // wheels[4] 磨轮组自转 / drums[2] 滚动 / glass 往复 / sprays[4] 水雾
}
