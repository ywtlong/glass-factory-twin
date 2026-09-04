// 玻璃清洗机(T-009):磨边线配套 —— 卧式玻璃清洗(毛刷辊刷洗 + 喷淋 + 挤水 + 风刀干燥)
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,输送辊居中);
//      ② 输送辊道(橡胶辊 ×13,玻璃承载输送,顶面 = topY 与磨边机等高);
//      ③ 毛刷辊段(上/下刷辊 ×3 对,刷毛擦玻璃两面,上刷北侧驱动电机);
//      ④ 喷淋段(上/下喷淋管 + 喷嘴 ×6 + 供水回路:水箱/水泵/立管/横管/地坪管
//         + 水循环系统 1:1 真实组成:不锈钢过滤网盖板 / Y 型过滤器 / 液位浮球阀);
//      ⑤ 挤水辊段(上/下海绵辊 ×2 对,对滚挤压脱去玻璃表面大量水,真实卧式清洗机标配);
//      ⑥ 风刀干燥段(上/下斜口铝合金楔形风刀条 ×4 + 加热电热管 + 半透明干燥罩 + 顶部风机 + 供风管);
//      ⑦ 电控柜(柜体 + 触控屏 + 三色信号灯);
//      ⑧ 机内清洗玻璃(演示工件,沿 X 往复穿过毛刷/喷淋/挤水/风刀四段)。
// 去品牌化:参考行业主流卧式玻璃清洗机(毛刷辊 + 挤水辊 + 斜口风刀干燥)形态,不含品牌标识。
// 关节(供 T-039 水雾粒子 / T-035 骨骼封装复用):joints.brushes[6] 刷辊自转(相邻反向)、
//      joints.rollers[13] 输送辊滚动、joints.squeezes[4] 挤水辊对滚、joints.glass 玻璃沿 X 往复。
import * as THREE from 'three';
import { WASHING } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { createRollerInstanced } from './roller-helper.js'; // 性能优化:同型辊合 1 InstancedMesh,主循环单赋值即可同步滚动

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const w = WASHING;
  return {
    body: new THREE.MeshStandardMaterial({ color: w.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: w.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: w.conveyor.roller, roughness: 0.85 }),
    shaft: new THREE.MeshStandardMaterial({ color: w.brush.core, metalness: 0.75, roughness: 0.3 }),
    bristle: new THREE.MeshStandardMaterial({ color: w.brush.bristle, roughness: 0.9 }),
    motor: new THREE.MeshStandardMaterial({ color: w.brush.motor, metalness: 0.4, roughness: 0.5 }),
    pipe: new THREE.MeshStandardMaterial({ color: w.rinse.pipe, metalness: 0.5, roughness: 0.45 }),
    nozzle: new THREE.MeshStandardMaterial({ color: w.rinse.nozzle, metalness: 0.75, roughness: 0.3 }),
    air: new THREE.MeshStandardMaterial({ color: w.air.color, metalness: 0.7, roughness: 0.35 }),
    hood: new THREE.MeshStandardMaterial({ color: w.air.hood, transparent: true, opacity: 0.4, metalness: 0.4, roughness: 0.5 }),
    fan: new THREE.MeshStandardMaterial({ color: w.air.fan, metalness: 0.55, roughness: 0.5 }),
    tank: new THREE.MeshStandardMaterial({ color: w.tank.color, metalness: 0.35, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: w.circulation.screen.color, metalness: 0.75, roughness: 0.3 }),
    strainer: new THREE.MeshStandardMaterial({ color: w.circulation.strainer.color, metalness: 0.7, roughness: 0.35 }),
    plug: new THREE.MeshStandardMaterial({ color: w.circulation.strainer.plug, metalness: 0.5, roughness: 0.5 }),
    floatPipe: new THREE.MeshStandardMaterial({ color: w.circulation.float.pipe, metalness: 0.75, roughness: 0.3 }),
    floatBall: new THREE.MeshStandardMaterial({ color: w.circulation.float.ball, roughness: 0.6 }),
    squeeze: new THREE.MeshStandardMaterial({ color: w.squeeze.color, roughness: 0.95 }),
    heater: new THREE.MeshStandardMaterial({ color: w.air.heater, emissive: w.air.heater, emissiveIntensity: 0.35, roughness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: w.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: w.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({
      color: w.glass.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿 + 横撑,与磨边机同构) ----------
function addFrame(group, mats) {
  const f = WASHING.frame;
  const g = new THREE.Group();
  g.name = '清洗机机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  // 两侧长侧板(沿 X,围出辊道槽)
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

// ---------- ② 输送辊道(InstancedMesh:13 根同型 CylinderGeometry 共享) ----------
// 物理:橡胶输送辊,顶面 = topY 承载玻璃,圆柱轴沿 Z(沿 X 排布)
// 性能:N 根合 1 InstancedMesh,主循环 im.rotation.y = t * speed 单赋值(N instance 同步)
function addConveyor(group, mats) {
  const f = WASHING.frame;
  const c = WASHING.conveyor;
  const g = new THREE.Group();
  g.name = '输送辊道(InstancedMesh)';
  // 起点 -f.len/2 + c.rollerStart,正向;圆柱轴沿 Z,沿 X 排布
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: -f.len / 2 + c.rollerStart,
    topY: f.topY, axis: 'z', mat: mats.roller, segments: 12,
  });
  g.add(im);
  group.add(g);
  // 单个 InstancedMesh 替代数组。⚠ 主循环**不得**写 joints.rollers.rotation.y,
  //   那会让整排辊子连同各自平移绕父级原点整体翻转("一排辊子立起来"),
  //   必须调 spinRollers(im, θ) 逐 instance 绕自身纵轴自转。
  return im;
}

// ---------- ③ 毛刷辊段(上/下刷辊 ×3 对 + 上刷驱动电机) ----------
// 刷辊:刷轴 + 刷芯 + 刷毛(双层圆柱);刷体圆柱轴沿 Z,自转绕圆柱轴(组内 Y)。
// 上刷中心偏置 gapYTop(刷毛下缘恰擦玻璃顶面),下刷 gapYBot(刷毛上缘恰擦玻璃底面)。
function addBrushes(group, mats) {
  const f = WASHING.frame;
  const b = WASHING.brush;
  const g = new THREE.Group();
  g.name = '毛刷辊段';
  const brushes = [];

  for (const x of b.xs) {
    for (const [s, yOff] of [[1, b.gapYTop], [-1, b.gapYBot]]) {
      const axis = new THREE.Group(); // 定位 + 轴方向(刷体圆柱轴沿 Z)
      axis.rotation.x = Math.PI / 2;
      const spin = new THREE.Group(); // 自转组:绕刷体轴(组内 Y)旋转,刷轴/刷芯/刷毛同转
      const shaft = mesh(new THREE.CylinderGeometry(0.02, 0.02, b.len, 8), mats.shaft);
      const core = mesh(new THREE.CylinderGeometry(b.r * 0.42, b.r * 0.42, b.len, 10), mats.shaft);
      const bristle = mesh(new THREE.CylinderGeometry(b.r, b.r, b.len, 16), mats.bristle);
      spin.add(shaft, core, bristle);
      axis.add(spin);
      axis.position.set(x, f.topY + yOff, 0);
      g.add(axis);
      brushes.push(spin);
    }
    // 上刷驱动电机(机身北侧外壁,刷轴高度,安全橙运动部件)
    const motor = mesh(new THREE.BoxGeometry(0.16, 0.16, 0.26), mats.motor);
    motor.position.set(x, f.topY + b.gapYTop, -(f.wid / 2 + 0.15));
    g.add(motor);
  }

  group.add(g);
  return brushes;
}

// ---------- ④ 喷淋段(上/下喷淋管 + 喷嘴 + 供水回路) ----------
// 回路示意:水箱(南侧)→ 上回路立管/横管 → 上喷淋管(朝下喷);
//      水箱 → 地坪管(沿地面)→ 立管 → 下喷淋管(朝上喷)。
// 水箱顶部叠加水循环系统 1:1 真实组成(对照真实卧式清洗机标配):
//  · 不锈钢过滤网盖板(防碎玻璃/杂物入箱,半透可见回水)
//  · Y 型过滤器(泵前吸水管,黄铜滤杯支管 + 排污堵头)
//  · 液位浮球阀(箱顶进水口,浮球随液位浮动自动补水)
function addRinse(group, mats) {
  const f = WASHING.frame;
  const r = WASHING.rinse;
  const t = WASHING.tank;
  const circ = WASHING.circulation;
  const g = new THREE.Group();
  g.name = '喷淋段与供水回路';

  const yUp = f.topY + 0.38; // 上喷淋管高度(玻璃上方)
  const yDn = f.topY - 0.38; // 下喷淋管高度(玻璃下方)
  const span = 1.6; // 喷淋管长度(沿 X,居中于 x=0.15,避开毛刷/风刀段)

  // 上/下喷淋管(带喷嘴 ×3,朝玻璃喷淋)
  for (const [s, y] of [[1, yUp], [-1, yDn]]) {
    const pipe = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, span, 8), mats.pipe);
    pipe.rotation.z = Math.PI / 2; // 轴沿 X
    pipe.position.set(0.15, y, 0);
    g.add(pipe);
    for (const nx of [-0.5, 0.15, 0.8]) {
      const noz = mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.09, 6), mats.nozzle);
      noz.position.set(nx, y + s * 0.06, 0); // 上管朝下喷 / 下管朝上喷
      g.add(noz);
    }
  }

  // 清洗水箱(机身南侧地面)+ 水泵
  const tank = mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mats.tank);
  tank.position.set(t.x, t.h / 2, t.z);
  g.add(tank);
  const pump = mesh(new THREE.BoxGeometry(0.25, 0.2, 0.25), mats.fan);
  pump.position.set(t.x, t.h + 0.1, t.z);
  g.add(pump);

  // —— 水循环系统 1:1 真实组成(箱顶叠加)——
  const tankTop = t.h; // 箱顶世界高度(水箱坐落在地面)
  const sc = circ.screen;
  // (1) 不锈钢过滤网盖板:纵横格栅(InstancedMesh 一次 draw call)
  const grilleGrp = new THREE.Group();
  grilleGrp.name = '过滤网盖板';
  const nxG = Math.max(2, Math.round(t.w / sc.gap)); // 沿 X 格栅数
  const nzG = Math.max(2, Math.round(t.d / sc.gap)); // 沿 Z 格栅数
  const barGeo = new THREE.CylinderGeometry(sc.bar, sc.bar, 1, 6);
  const countG = nxG + nzG;
  const grilleIM = new THREE.InstancedMesh(barGeo, mats.screen, countG);
  const m4 = new THREE.Matrix4();
  let gi = 0;
  for (let i = 0; i < nxG; i++) {
    const gx = -t.w / 2 + (i + 0.5) * (t.w / nxG);
    // 纵向格栅(沿 Z):圆柱默认轴 Y → 转 90° 使轴沿 Z,再沿 Z 拉伸为箱深
    m4.makeRotationX(Math.PI / 2);
    m4.scale(new THREE.Vector3(1, t.d - 0.04, 1));
    m4.setPosition(t.x + gx, tankTop + sc.lift, t.z);
    grilleIM.setMatrixAt(gi++, m4);
  }
  for (let j = 0; j < nzG; j++) {
    const gz = -t.d / 2 + (j + 0.5) * (t.d / nzG);
    // 横向格栅(沿 X):圆柱默认轴 Y → 转 90° 使轴沿 X,再沿 X 拉伸为箱宽
    m4.makeRotationZ(Math.PI / 2);
    m4.scale(new THREE.Vector3(1, t.w - 0.04, 1));
    m4.setPosition(t.x, tankTop + sc.lift, t.z + gz);
    grilleIM.setMatrixAt(gi++, m4);
  }
  grilleIM.instanceMatrix.needsUpdate = true;
  grilleGrp.add(grilleIM);
  // 盖板边框(四角立柱,框住格栅)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post = mesh(new THREE.CylinderGeometry(sc.bar, sc.bar, 0.06, 6), mats.screen);
    post.position.set(t.x + sx * (t.w / 2 - 0.02), tankTop + sc.lift - 0.01, t.z + sz * (t.d / 2 - 0.02));
    grilleGrp.add(post);
  }
  g.add(grilleGrp);

  // (2) Y 型过滤器(泵前吸水管):竖直筒体 + 偏出滤杯支管 + 排污堵头
  const st = circ.strainer;
  const strGrp = new THREE.Group();
  strGrp.name = 'Y型过滤器';
  const body = mesh(new THREE.CylinderGeometry(st.bodyR, st.bodyR, st.bodyH, 10), mats.strainer);
  body.position.set(t.x + 0.22, tankTop + st.bodyH / 2 + 0.03, t.z);
  strGrp.add(body);
  // 滤杯支管(竖直偏出,模拟 Y 形过滤端)
  const cup = mesh(new THREE.CylinderGeometry(st.cupR, st.cupR, st.cupLen, 8), mats.strainer);
  cup.position.set(t.x + 0.22 + (st.cupR + st.bodyR) * 0.8, tankTop + st.bodyH * 0.55, t.z);
  strGrp.add(cup);
  const plug = mesh(new THREE.SphereGeometry(st.cupR * 0.9, 8, 6), mats.plug);
  plug.position.set(t.x + 0.22 + (st.cupR + st.bodyR) * 0.8, tankTop + st.bodyH * 0.55 - st.cupLen / 2, t.z);
  strGrp.add(plug);
  g.add(strGrp);

  // (3) 液位浮球阀(箱顶进水口):进水管 + 横臂 + 浮球(箱内随液位浮动)
  const fl = circ.float;
  const floatGrp = new THREE.Group();
  floatGrp.name = '液位浮球阀';
  const inlet = mesh(new THREE.CylinderGeometry(fl.inletR, fl.inletR, 0.18, 8), mats.floatPipe);
  inlet.position.set(t.x - 0.18, tankTop + 0.10, t.z);
  floatGrp.add(inlet);
  const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, fl.armLen, 6), mats.floatPipe);
  arm.rotation.z = Math.PI / 2; // 沿 X 横臂
  arm.position.set(t.x - 0.18 - fl.armLen / 2, tankTop + 0.02, t.z);
  floatGrp.add(arm);
  const ball = mesh(new THREE.SphereGeometry(fl.ballR, 12, 10), mats.floatBall);
  ball.position.set(t.x - 0.18 - fl.armLen, tankTop - fl.ballR, t.z);
  ball.name = '浮球';
  floatGrp.add(ball);
  g.add(floatGrp);

  // 上回路:立管(水箱侧 → 上喷淋管高)+ 横管(南侧 → 机内 z=0,接入上喷淋管东端)
  const riserA = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, yUp - t.h - 0.1, 8), mats.pipe);
  riserA.position.set(0.15, (t.h + 0.1 + yUp) / 2, t.z - t.d / 2 - 0.05);
  g.add(riserA);
  const crossA = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, t.z - t.d / 2 - 0.05, 8), mats.pipe);
  crossA.rotation.x = Math.PI / 2;
  crossA.position.set(0.15, yUp, (t.z - t.d / 2 - 0.05) / 2);
  g.add(crossA);

  // 下回路:地坪管(水箱底部沿地面 → 机内)+ 立管(地面 → 下喷淋管)
  const feedB = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, t.z - 0.1, 8), mats.pipe);
  feedB.rotation.x = Math.PI / 2;
  feedB.position.set(0.15, 0.07, (t.z - 0.1) / 2);
  g.add(feedB);
  const riserB = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, yDn - 0.07, 8), mats.pipe);
  riserB.position.set(0.15, (0.07 + yDn) / 2, 0);
  g.add(riserB);

  group.add(g);
  return g; // 供水循环系统顶层组(过滤网盖板 / Y型过滤器 / 液位浮球阀 子组)
}

// ---------- ⑤ 挤水辊段(上/下海绵辊 ×2 对,真实卧式清洗机标配脱水工序) ----------
// 玻璃经毛刷/喷淋后表面带大量水,上/下白色海绵辊对滚挤压脱去大部分水,再进风刀吹干。
// 依据:天宝 WX1600"两对挤水辊"、顺庚"上下三对白色海绵挤水辊"、中玻 ZB-2500"挤水段"。
function addSqueeze(group, mats) {
  const f = WASHING.frame;
  const s = WASHING.squeeze;
  const g = new THREE.Group();
  g.name = '挤水辊段';
  const rollers = [];

  // 接水盘(挤水段下方,承接挤落的废水,不锈钢浅盘)
  const tray = mesh(new THREE.BoxGeometry(s.xs[s.xs.length - 1] - s.xs[0] + 0.8, 0.04, f.wid - 0.3), mats.tank);
  tray.position.set((s.xs[0] + s.xs[s.xs.length - 1]) / 2, f.topY - 0.34, 0);
  g.add(tray);

  for (const x of s.xs) {
    for (const [yOff, dir] of [[s.gapYTop, 1], [s.gapYBot, -1]]) {
      const axis = new THREE.Group(); // 定位 + 轴方向(海绵辊圆柱轴沿 Z)
      axis.rotation.x = Math.PI / 2;
      const roller = mesh(new THREE.CylinderGeometry(s.r, s.r, s.len, 14), mats.squeeze);
      axis.add(roller);
      axis.position.set(x, f.topY + yOff, 0);
      g.add(axis);
      rollers.push({ roller, dir }); // 对滚:上/下反向,挤压脱水
    }
  }

  group.add(g);
  return rollers;
}

// ---------- 楔形风刀几何(斜口铝合金风刀:背面厚、刀口窄缝) ----------
// 截面为三角形(背面竖直边 + 朝玻璃一侧的尖缝),沿 Z 拉伸成棱柱;
// 旋转使尖缝朝玻璃(上刀尖朝下 / 下刀尖朝上),贴近真实"小斜口铝合金风刀"。
function wedgeBarGeometry(len, h, d) {
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, -hh); // 背面底
  shape.lineTo(0, hh); // 背面顶(竖直边)
  shape.lineTo(d, 0); // 朝玻璃一侧尖缝
  shape.lineTo(0, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2); // 沿 Z 居中
  return geo;
}

// ---------- ⑤ 风刀干燥段(上/下斜口楔形风刀 + 加热电热管 + 干燥罩 + 风机 + 供风管) ----------
// 出料端干燥:玻璃经挤水段脱去大量水后,由上/下斜口风刀吹干;
// 风刀为斜口铝合金楔形(刀口窄缝朝玻璃);风刀腔内置加热电热管(高温烘干 30-50℃);
// 风机置干燥罩顶,上风刀由短立管供风,下风刀由南侧立管绕行供风。
function addAirKnives(group, mats) {
  const f = WASHING.frame;
  const a = WASHING.air;
  const b = a.bar;
  const g = new THREE.Group();
  g.name = '风刀干燥段';

  const yTop = f.topY + 0.24; // 上风刀中心(玻璃上方)
  const yBot = f.topY - 0.14; // 下风刀中心(辊下朝上吹)
  const hoodCx = (a.xs[0] + a.xs[a.xs.length - 1]) / 2; // 干燥段中心 X
  const hoodLen = a.xs[a.xs.length - 1] - a.xs[0] + 1.0; // 干燥罩长(沿 X)

  // 上/下斜口楔形风刀条 ×4(刀口窄缝朝玻璃,真实"小斜口铝合金风刀")
  for (const x of a.xs) {
    for (const [y, rotZ] of [[yTop, -Math.PI / 2], [yBot, Math.PI / 2]]) {
      const bar = mesh(wedgeBarGeometry(b.len, b.h, a.wedgeD), mats.air);
      bar.position.set(x, y, 0);
      bar.rotation.z = rotZ; // 上刀尖朝下 / 下刀尖朝上
      g.add(bar);
    }
  }

  // 加热风刀电热管(干燥罩内,沿 Z 横跨两风刀之间,暖橙自发光示意高温烘干)
  const heater = mesh(new THREE.CylinderGeometry(0.025, 0.025, b.len + 0.3, 10), mats.heater);
  heater.rotation.x = Math.PI / 2; // 轴沿 Z
  heater.position.set(hoodCx, f.topY + 0.34, 0);
  g.add(heater);

  // 干燥罩(半透明,罩住出料干燥段)
  const hoodTop = mesh(new THREE.BoxGeometry(hoodLen, 0.02, 1.5), mats.hood);
  hoodTop.position.set(hoodCx, f.topY + 0.40, 0);
  g.add(hoodTop);
  for (const s of [-1, 1]) {
    const hoodSide = mesh(new THREE.BoxGeometry(hoodLen, 0.38, 0.02), mats.hood);
    hoodSide.position.set(hoodCx, f.topY + 0.21, s * 0.75);
    g.add(hoodSide);
  }

  // 风刀风机(干燥罩顶)+ 出风格栅(前后两侧)
  const fan = mesh(new THREE.BoxGeometry(0.7, 0.5, 0.6), mats.fan);
  fan.position.set(hoodCx, f.topY + 0.40 + 0.25, 0);
  g.add(fan);
  for (const s of [-1, 1]) {
    const louver = mesh(new THREE.BoxGeometry(0.5, 0.06, 0.02), mats.air);
    louver.position.set(hoodCx, f.topY + 0.40 + 0.25, s * 0.301);
    g.add(louver);
  }

  // 上风刀供风:短立管(罩顶 → 上风刀)
  for (const x of a.xs) {
    const feed = mesh(new THREE.CylinderGeometry(0.018, 0.018, f.topY + 0.38 - (yTop + b.h / 2), 8), mats.pipe);
    feed.position.set(x, (f.topY + 0.38 + yTop + b.h / 2) / 2, 0);
    g.add(feed);
  }
  // 下风刀供风:风机底 → 南侧立管 → 机内横管(沿 X,连接两下风刀)
  const stub = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 8), mats.pipe);
  stub.rotation.x = Math.PI / 2;
  stub.position.set(hoodCx, f.topY + 0.36, 0.425);
  g.add(stub);
  const drop = mesh(new THREE.CylinderGeometry(0.018, 0.018, f.topY + 0.36 - (yBot + b.h / 2), 8), mats.pipe);
  drop.position.set(hoodCx, (f.topY + 0.36 + yBot + b.h / 2) / 2, 0.85);
  g.add(drop);
  const manifold = mesh(new THREE.CylinderGeometry(0.018, 0.018, a.xs[1] - a.xs[0] + 0.3, 8), mats.pipe);
  manifold.rotation.z = Math.PI / 2; // 轴沿 X
  manifold.position.set(hoodCx, yBot + b.h / 2, 0);
  g.add(manifold);

  group.add(g);
}

// ---------- ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = WASHING.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.34, 0.24, 0.02), mats.screen);
  screen.position.set(c.x, c.h * 0.72, c.z + c.d / 2 + 0.011);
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

// ---------- ⑦ 机内清洗玻璃(演示工件) ----------
function addGlass(group, mats) {
  const f = WASHING.frame;
  const gl = WASHING.glass;
  const g = new THREE.Group();
  g.name = '机内清洗玻璃(沿 X 往复)';

  const sheet = mesh(new THREE.BoxGeometry(gl.len, 0.015, gl.wid), mats.glass);
  sheet.name = '清洗玻璃片';
  sheet.position.set(gl.baseX, f.topY + 0.015, 0);
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- 入口:构建玻璃清洗机 ----------
export function createWashingMachine(scene) {
  const w = WASHING;
  const root = new THREE.Group();
  root.name = '玻璃清洗机';
  const mats = createMaterials();

  addFrame(root, mats);
  const rollers = addConveyor(root, mats);
  const brushes = addBrushes(root, mats);
  const rinseGrp = addRinse(root, mats); // 喷淋段 + 水循环系统(过滤网盖板/Y型过滤器/液位浮球阀)
  const squeezes = addSqueeze(root, mats); // 挤水辊段(毛刷/喷淋 → 风刀 之间脱水)
  addAirKnives(root, mats);
  addCabinet(root, mats);
  const glass = addGlass(root, mats);

  // S3 建模真实性:操作侧附件(真实清洗机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 WASHING.operator;北侧为上刷驱动电机)
  if (w.operator && w.operator.enabled !== false) {
    const oc = w.operator;
    const console1 = createOperatorConsole({ label: '清洗机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '清洗机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(w.pos.x, 0, w.pos.z);
  if (w.pos.ry) root.rotation.y = w.pos.ry;

  scene.add(root);
  return {
    root,
    joints: { brushes, rollers, squeezes, glass }, // brushes[6] 自转 / rollers[13] 滚动 / squeezes[4] 对滚 / glass 沿 X 往复
    circulation: rinseGrp, // 水循环系统顶层组(供探针/拾取辨识读取子组)
  };
}
