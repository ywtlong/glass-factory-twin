// CNC 玻璃切割机(T-006 初版 / T-022 细节升级):切割线核心设备 —— 桥式龙门式数控玻璃切割机
// 组成:① 切割台面(毛毡气浮台,玻璃原片平放,带切割痕示意);
//      ② 桥式龙门(双侧导轨 + 齿条 + 端梁 + 驱动齿轮 + 导向轮 + 横梁 + 警示条 + 端部急停);
//      ③ 横梁刀头(行走小车 + 切割头主轴 + U 形刀轮座/刀轮/压簧/切割油滴嘴 + 润滑油壶);
//      ④ 电控柜(柜体 + 触控屏 + 三色信号灯 + 通风栅 + 门缝线 + 运行灯 + 红色急停蘑菇头);
//      ⑤ 安全围栏(立柱 + 上下横杆 + 黄黑踢脚板,西侧留来料口、东端留操作门)。
// MP-04(U-13 溯源 §3.1#4,docs/modeling-provenance.md):① 台下气浮风机箱组
//      (3 箱沿 X 阵列直连气室,分区供风 —— Bavelloni/Lisec 桥切多风机形态);
//      ② 电控压力缸(切割压力按玻璃厚度程序分级,非纯弹簧浮动);
//      ③ 沿桥油管(桥端油箱沿横梁布管至刀头滴注,集中供油非独立油壶)。
// 第 3 轮拟真度审计(CN104129913A / CN202201817):浮动刀杆 — 真实螺旋压缩弹簧
//      + 导杆 + 滚花调压螺母 + 直线轴承套 + 导向轮/摆臂/拉簧(替换旧实心圆柱示意)。
// 去品牌化:参考行业主流玻璃切割机(桥式结构)形态,不含任何品牌标识。
// 关节(T-035 骨骼封装登记):joints.bridge 沿 X 往复、joints.carriage 沿 Z 往复、
//      joints.gears 驱动齿轮滚动、joints.guides 导向轮滚动;
//      龙门寻位/刀头往复/齿轮啮合动画已内嵌设备自管(T-035),供 M4 切割动画按名取关节。
// 材质(T-021 全厂材质库):导轨/齿条/齿轮/刀轮等金属件用拉丝不锈钢,柜体用工程塑料,
//      围栏用安全黄粉末喷涂,毛毡台面保留平铺哑光。
import * as THREE from 'three';
import { CUTTING } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { brushedMetal, paintedMetal, glassMaterial, plasticMaterial } from '../materials.js';
import { Equipment } from './equipment-base.js'; // T-035 统一设备基类(骨骼封装样板)
// MP-23(2026-09-29 真实性改进):移除切割火花 —— 玻璃冷加工不产生火花(物理失真),
// 见 modeling-authenticity-analysis.md §2.5;故 sparkStep(火花粒子步进)不再引入,切割轨迹 evalCutTrace 保留。
import { evalCutTrace } from '../../simulation/cut-trace.js'; // T-038 切割轨迹逻辑(真实工艺)
import { walkPath } from '../../simulation/production-data.js'; // U-02 真实刀路行走器

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 螺旋弹簧几何(第 3 轮:真实螺旋线圈,轴沿 Y,中心在原点) ----------
export function makeCoilGeo(R, wireR, turns, height, segPerTurn = 16) {
  const total = Math.max(8, Math.round(turns * segPerTurn));
  const pts = [];
  for (let i = 0; i <= total; i++) {
    const u = i / total;
    const a = u * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * R, -height / 2 + u * height, Math.sin(a) * R));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), total * 2, wireR, 6, false);
}

// ---------- 第 3 轮:浮动刀杆细节(CN104129913A / CN202201817) ----------
// 真实玻璃切割刀头不是"实心圆柱当弹簧":刀杆穿过直线轴承套,由螺旋压缩弹簧经
// 滚花调压螺母无级调压;落刀时导向轮先触玻璃,摆臂上的拉簧吸收冲击并稳定压力。

// ---------- 材质(T-021 材质库接入:金属件拉丝不锈钢、柜体/围栏塑料喷涂) ----------
function createMaterials() {
  const c = CUTTING;
  return {
    frame: paintedMetal({ color: c.table.frame }), // 台架(工业蓝灰烤漆)
    leg: paintedMetal({ color: c.table.leg, roughness: 0.5 }), // 支腿/导轨支架
    rail: paintedMetal({ color: c.gantry.rail, roughness: 0.38 }), // 导轨
    beam: paintedMetal({ color: c.gantry.beam }), // 横梁
    accent: paintedMetal({ color: c.gantry.carriage, roughness: 0.45 }), // 运动件(安全橙)
    dark: paintedMetal({ color: c.head.spindle, roughness: 0.4 }), // 主轴
    felt: new THREE.MeshStandardMaterial({ color: c.table.felt, roughness: 0.9 }), // 毛毡(平铺哑光)
    steelLight: brushedMetal({ color: c.head.wheel, repeat: 2 }), // 刀轮/刀轮座(拉丝不锈钢)
    glass: glassMaterial({ color: c.sheet.glass, opacity: 0.55 }), // 玻璃原片
    cabinet: plasticMaterial({ color: c.cabinet.color, roughness: 0.5 }), // 电控柜
    screen: new THREE.MeshStandardMaterial({
      color: c.cabinet.screen,
      emissive: 0x2a5a8a,
      emissiveIntensity: 0.6,
      roughness: 0.3,
    }),
    rack: brushedMetal({ color: c.gantry.rack.color, repeat: 4 }), // 导轨齿条
    gear: brushedMetal({ color: c.gantry.gear.color, repeat: 4 }), // 驱动齿轮
    guide: paintedMetal({ color: c.gantry.guide.color, roughness: 0.4 }), // 导向轮
    spring: brushedMetal({ color: c.head.spring.color }), // 压紧弹簧
    oilNozzle: plasticMaterial({ color: c.head.oilNozzle.color, roughness: 0.3 }), // 切割油滴嘴
    estop: plasticMaterial({ color: c.cabinet.estop.red, roughness: 0.3 }), // 急停蘑菇头(红)
    estopBase: plasticMaterial({ color: c.cabinet.estop.base, roughness: 0.4 }), // 急停底座(警示黄)
    fence: plasticMaterial({ color: c.fence.color, roughness: 0.5 }), // 围栏(安全黄粉末喷涂)
    fenceDark: plasticMaterial({ color: c.fence.kickDark, roughness: 0.5 }), // 踢脚黑色段
    vent: new THREE.MeshStandardMaterial({ color: c.cabinet.vent.color, roughness: 0.7 }), // 通风栅
    // T-169 碎玻璃收集系统材质
    culletSteel: paintedMetal({ color: c.cullet.hopper.color, roughness: 0.55, metalness: 0.4 }), // 收集斗/输送机架(工业灰)
    belt: new THREE.MeshStandardMaterial({ color: c.cullet.conveyor.belt, roughness: 0.85 }), // 输送皮带(深黑)
    binGlass: new THREE.MeshStandardMaterial({
      color: c.cullet.bin.glass, roughness: 0.4, metalness: 0.0,
      transparent: true, opacity: 0.22, // 半透,可见箱内碎玻璃
    }),
    binBody: paintedMetal({ color: c.cullet.bin.body, roughness: 0.55 }), // 收集箱壳体
    caster: plasticMaterial({ color: c.cullet.bin.caster, roughness: 0.5 }), // 脚轮
    frag: new THREE.MeshStandardMaterial({ color: c.cullet.bin.frag, roughness: 0.5, metalness: 0.1 }), // 碎玻璃
    // S3-② 桥侧拖链(深色工程塑料坦克链)
    chainMat: new THREE.MeshStandardMaterial({ color: CUTTING.dragChain.color, roughness: 0.7, metalness: 0.1 }),
    // S3-② 360° 回转刀头回转台(亮钢)
    yawMat: brushedMetal({ color: CUTTING.head.yaw.color, repeat: 2 }),
  };
}

// ---------- 急停按钮(红蘑菇头 + 警示黄底座,通用小件) ----------
function addEstop(parent, mats, y, opts = {}) {
  const e = CUTTING.cabinet.estop;
  const r = opts.r ?? e.r;
  const h = opts.h ?? e.h;
  const baseR = opts.baseR ?? e.baseR;
  const baseH = opts.baseH ?? e.baseH;
  const x = opts.x ?? 0;
  const z = opts.z ?? 0;
  const base = mesh(new THREE.CylinderGeometry(baseR, baseR, baseH, 16), mats.estopBase);
  base.position.set(x, y + baseH / 2, z);
  parent.add(base);
  const btn = mesh(new THREE.CylinderGeometry(r, r * 0.9, h, 16), mats.estop);
  btn.position.set(x, y + baseH + h / 2, z);
  parent.add(btn);
}

// ---------- ① 切割台面(毛毡气浮台) ----------
function addTable(group, mats) {
  const t = CUTTING.table;
  const g = new THREE.Group();
  g.name = '切割台面';

  // 台面主体(框架,顶面即工作高度 topY)
  const frame = mesh(new THREE.BoxGeometry(t.length, 0.1, t.width), mats.frame, { receiveShadow: true });
  frame.position.y = t.topY - 0.05;
  g.add(frame);

  // 毛毡工作面(略高于台面,避免 z-fighting)
  const felt = mesh(
    new THREE.BoxGeometry(t.length - 0.12, 0.02, t.width - 0.12),
    mats.felt,
    { receiveShadow: true }
  );
  felt.position.y = t.topY + 0.01;
  g.add(felt);

  // 台架支腿 ×4(台面下至地面)
  const legH = t.topY - 0.1;
  const legGeo = new THREE.BoxGeometry(0.14, legH, 0.14);
  const legPos = [
    [-t.length / 2 + 0.3, -t.width / 2 + 0.3],
    [t.length / 2 - 0.3, -t.width / 2 + 0.3],
    [-t.length / 2 + 0.3, t.width / 2 - 0.3],
    [t.length / 2 - 0.3, t.width / 2 - 0.3],
  ];
  for (const [x, z] of legPos) {
    const l = mesh(legGeo, mats.leg);
    l.position.set(x, legH / 2, z);
    g.add(l);
  }

  // 底部横撑(沿长边一条,增强台架整体感)
  const cross = mesh(new THREE.BoxGeometry(t.length - 0.6, 0.1, 0.1), mats.frame);
  cross.position.set(0, 0.15, 0);
  g.add(cross);

  group.add(g);
}

// ---------- ①-b 台面气浮系统(T-162 对照真实切割线:切割台密布气浮孔 + 离心供风机) ----------
// 真实切割机台面与掰片台一样,密布 4mm 气浮孔,高压离心风机供风形成气垫,
// 玻璃悬浮台面轻松移位、防划伤;此前切割台仅毛毡面、缺气浮孔与供风,差距明显。
// ① 气浮孔阵列(InstancedMesh 密集点阵,1 次 draw call,性能中性);
// ② 台下气室(风室,连接风机供风);③ 离心供风机(箱体 + 出风筒 + 供风管接入台下)。
function addAirTable(root, mats) {
  const c = CUTTING.airtable;
  const t = CUTTING.table;
  const g = new THREE.Group();
  g.name = '台面气浮系统';

  // ① 气浮孔阵列(InstancedMesh:整块台面点阵一次绘制)
  const h = c.hole;
  // 台面可用布孔区(去掉边缘留白)
  const x0 = -t.length / 2 + h.inset;
  const x1 = t.length / 2 - h.inset;
  const z0 = -t.width / 2 + h.inset;
  const z1 = t.width / 2 - h.inset;
  const nX = Math.max(1, Math.floor((x1 - x0) / h.gapX));
  const nZ = Math.max(1, Math.floor((z1 - z0) / h.gapZ));
  const holeGeo = new THREE.CylinderGeometry(h.r, h.r, 0.012, 6);
  holeGeo.rotateX(Math.PI / 2); // 轴沿 Y,平贴台面顶
  const holeMat = new THREE.MeshStandardMaterial({ color: h.color, roughness: 0.9 });
  const holes = new THREE.InstancedMesh(holeGeo, holeMat, nX * nZ);
  holes.name = '气浮孔阵列';
  holes.castShadow = false;
  holes.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  let hi = 0;
  for (let ix = 0; ix < nX; ix++) {
    const hx = x0 + (ix + 0.5) * ((x1 - x0) / nX);
    for (let iz = 0; iz < nZ; iz++) {
      const hz = z0 + (iz + 0.5) * ((z1 - z0) / nZ);
      m4.makeTranslation(hx, t.topY + 0.006, hz); // 略抬于毛毡顶,凹陷孔感
      holes.setMatrixAt(hi++, m4);
    }
  }
  holes.count = hi;
  holes.instanceMatrix.needsUpdate = true;
  g.add(holes);

  // ② 台下气室(风室:薄壳箱体略小于台面,示意气垫供风腔)
  const plenum = mesh(
    new THREE.BoxGeometry(t.length - 0.3, 0.12, t.width - 0.3),
    new THREE.MeshStandardMaterial({ color: c.plenum.color, metalness: 0.5, roughness: 0.6 }),
    { receiveShadow: true }
  );
  plenum.name = '台下气室(风室)';
  plenum.position.y = t.topY - 0.09; // 台面下沿
  g.add(plenum);

  // ③ 离心供风机(箱体 + 顶部出风筒 + 供风管接入台下气室)
  const f = c.fan;
  const fan = new THREE.Group();
  fan.name = '离心供风机';
  const box = mesh(new THREE.BoxGeometry(f.w, f.h, f.d), new THREE.MeshStandardMaterial({ color: f.box, metalness: 0.55, roughness: 0.5 }));
  box.name = '风机箱';
  box.position.set(f.x, f.h / 2, f.z);
  fan.add(box);
  const tube = mesh(new THREE.CylinderGeometry(f.tubeR, f.tubeR * 0.9, 0.22, 14), new THREE.MeshStandardMaterial({ color: f.tube, metalness: 0.75, roughness: 0.3 }));
  tube.name = '出风筒';
  tube.position.set(f.x, f.h + 0.11, f.z);
  fan.add(tube);
  // 供风管:风机顶 → 台下气室南缘(示意高压风供入气室,气垫动力源)
  const pipeLen = Math.abs(z1 - f.z) + 0.4;
  const pipe = mesh(new THREE.CylinderGeometry(0.055, 0.055, pipeLen, 8), new THREE.MeshStandardMaterial({ color: f.tube, metalness: 0.75, roughness: 0.3 }));
  pipe.name = '供风管';
  pipe.rotation.x = Math.PI / 2; // 沿 Z 横置
  pipe.position.set(f.x, f.h * 0.7, (f.z + z1) / 2);
  fan.add(pipe);

  // MP-04 台下气浮风机箱组(3 箱沿 X 阵列直连气室,分区供风 —— 真实桥切
  //   Bavelloni/Lisec 形态:台面 6.5m 由多台风机箱沿台下排布,单风机不足)
  if (c.fanBoxes && c.fanBoxes.n > 0) {
    const fb = c.fanBoxes;
    const boxes = new THREE.Group();
    boxes.name = '台下气浮风机箱组(MP-04)';
    const boxMat = new THREE.MeshStandardMaterial({ color: fb.box, metalness: 0.55, roughness: 0.5 });
    const grilleMat = new THREE.MeshStandardMaterial({ color: fb.grille, roughness: 0.9 });
    for (let i = 0; i < fb.n; i++) {
      const bx = -t.length / 2 + (t.length / (fb.n + 1)) * (i + 1); // 沿 X 等分
      const bxm = mesh(new THREE.BoxGeometry(fb.w, fb.h, fb.d), boxMat);
      bxm.name = `气浮风机箱#${i + 1}`;
      bxm.position.set(bx, fb.y, fb.z);
      boxes.add(bxm);
      // 进风栅(箱体南面深色格栅片)
      const gr = mesh(new THREE.BoxGeometry(fb.w * 0.7, fb.h * 0.5, 0.02), grilleMat, { castShadow: false });
      gr.position.set(bx, fb.y, fb.z + fb.d / 2 + 0.011);
      boxes.add(gr);
      // 立式出风短管(箱顶 → 台下气室)
      const duct = mesh(new THREE.CylinderGeometry(0.05, 0.05, t.topY - 0.15 - fb.y - fb.h / 2, 8), new THREE.MeshStandardMaterial({ color: f.tube, metalness: 0.75, roughness: 0.3 }), { castShadow: false });
      duct.position.set(bx, fb.y + fb.h / 2 + (t.topY - 0.15 - fb.y - fb.h / 2) / 2, fb.z);
      boxes.add(duct);
    }
    fan.add(boxes);
  }

  g.add(fan);
  root.add(g);
}

// ---------- ①-c 碎玻璃收集系统(T-169 对照真实数控切割机"废料自动收集"标配) ----------
// 真实切割机切割产生碎玻璃/边角料,需实时归集避免堆积、便于回收资源化;此前
// 切割台仅有气浮台 + 台下气室、缺废料收集装置,差距明显。本轮补齐:
// ① 台下漏斗收集斗(四壁内倾汇流,承接气浮台缝隙下落碎料);
// ② 碎玻璃输送机(皮带沿台体长轴东送,端部辊筒);
// ③ 地面收集箱(带脚轮,半透可见箱内碎玻璃,示意回收料集中存放)。
function addCulletCollection(root, mats) {
  const c = CUTTING.cullet;
  const g = new THREE.Group();
  g.name = '碎玻璃收集系统';

  // ① 台下漏斗收集斗(四壁内倾:上口大、下口小,汇流至输送机上方)
  const t = CUTTING.table;
  const hp = c.hopper;
  const topL = t.length - 0.35, topW = t.width - 0.35; // 上口(略小于台面)
  const botL = topL * 0.34, botW = topW * 0.34; // 下口(汇流收窄)
  const wallT = hp.wall;
  const wallMat = mats.culletSteel;
  const addHopperWall = (w, d, x, z, ry) => {
    const panel = mesh(new THREE.BoxGeometry(w, hp.topY - hp.botY, d), wallMat, { receiveShadow: true });
    panel.position.set(x, (hp.topY + hp.botY) / 2, z);
    panel.rotation.y = ry || 0;
    g.add(panel);
  };
  // 四壁(沿 X 长边两片 + 沿 Z 短边两片,均向中心内倾)
  const dh = hp.topY - hp.botY; // 垂直高度
  const runZ = (topW - botW) / 2; // 短边壁水平内收
  const runX = (topL - botL) / 2; // 长边壁水平内收
  const slope = Math.atan2(runZ, dh); // 短边壁内倾角(由垂直向内倾)
  const slopeX = Math.atan2(runX, dh); // 长边壁内倾角
  const slantZ = Math.hypot(dh, runZ); // 短边壁斜长
  const slantX = Math.hypot(dh, runX); // 长边壁斜长
  // 长边壁(沿 X,绕 X 轴由垂直向内倾 slope)
  for (const sz of [-1, 1]) {
    const zc = sz * (topW / 2 - runZ / 2); // 壁中心 Z(介于上/下口之间)
    const panel = mesh(new THREE.BoxGeometry(topL, slantZ, wallT), wallMat, { receiveShadow: true });
    panel.position.set(0, (hp.topY + hp.botY) / 2, zc);
    panel.rotation.x = -sz * slope; // +Z 壁顶向 -Z 内倾(反之亦然)
    g.add(panel);
  }
  // 短边壁(沿 Z,绕 Z 轴由垂直向内倾 slopeX)
  for (const sx of [-1, 1]) {
    const xc = sx * (topL / 2 - runX / 2);
    const panel = mesh(new THREE.BoxGeometry(wallT, slantX, topW), wallMat, { receiveShadow: true });
    panel.position.set(xc, (hp.topY + hp.botY) / 2, 0);
    panel.rotation.z = sx * slopeX; // +X 壁顶向 -X 内倾(反之亦然)
    g.add(panel);
  }
  // 下口汇流底板(带中心落料口,碎料落入下方输送机)
  const mouth = mesh(new THREE.BoxGeometry(botL, wallT, botW), wallMat);
  mouth.position.set(0, hp.botY, 0);
  g.add(mouth);

  // ② 碎玻璃输送机(皮带沿 X,端部辊筒;位于收集斗下方,承接落料东送)
  const cv = c.conveyor;
  const cvLen = cv.x1 - cv.x0;
  const cvMidX = (cv.x0 + cv.x1) / 2;
  const frame = mesh(new THREE.BoxGeometry(cvLen, cv.d, cv.w), mats.culletSteel, { receiveShadow: true });
  frame.name = '输送机机架';
  frame.position.set(cvMidX, cv.y, 0);
  g.add(frame);
  // 皮带(顶面,深色)
  const belt = mesh(new THREE.BoxGeometry(cvLen, 0.02, cv.w - 0.04), mats.belt, { receiveShadow: true });
  belt.name = '输送皮带';
  belt.position.set(cvMidX, cv.y + cv.d / 2 + 0.01, 0);
  g.add(belt);
  // 端部辊筒 ×2(沿 Z 轴,示意皮带传动)
  for (const ex of [cv.x0, cv.x1]) {
    const roller = mesh(new THREE.CylinderGeometry(cv.rollerR, cv.rollerR, cv.w, 12), mats.culletSteel);
    roller.rotation.x = Math.PI / 2; // 轴沿 Z
    roller.position.set(ex, cv.y + cv.d / 2 + 0.01, 0);
    g.add(roller);
  }

  // ③ 地面收集箱(东端,带脚轮;半透箱壁可见箱内碎玻璃)
  const b = c.bin;
  const bin = new THREE.Group();
  bin.name = '碎玻璃收集箱';
  // 箱体四壁(半透,露出内部碎料)
  const bw = b.w, bh = b.h, bd = b.d, wall = 0.03;
  const addBinWall = (w, d, x, z) => {
    const panel = mesh(new THREE.BoxGeometry(w, bh, d), mats.binGlass, { receiveShadow: true });
    panel.position.set(x, bh / 2, z);
    bin.add(panel);
  };
  addBinWall(bw, wall, 0, bd / 2); // 前(南)
  addBinWall(bw, wall, 0, -bd / 2); // 后(北)
  addBinWall(wall, bd, -bw / 2, 0); // 左
  addBinWall(wall, bd, bw / 2, 0); // 右
  // 箱底
  const base = mesh(new THREE.BoxGeometry(bw, wall, bd), mats.binBody);
  base.position.y = wall / 2;
  bin.add(base);
  // 箱内碎玻璃(InstancedMesh:不规则小块堆,1 次绘制)
  const fragGeo = new THREE.BoxGeometry(0.05, 0.03, 0.04);
  const frags = new THREE.InstancedMesh(fragGeo, mats.frag, b.fragN);
  frags.name = '箱内碎玻璃';
  frags.castShadow = false;
  frags.receiveShadow = true;
  const fm = new THREE.Matrix4();
  const fe = new THREE.Euler();
  const fq = new THREE.Quaternion();
  const fp = new THREE.Vector3();
  const fs = new THREE.Vector3();
  for (let i = 0; i < b.fragN; i++) {
    const fx = (Math.random() - 0.5) * (bw - 0.1);
    const fz = (Math.random() - 0.5) * (bd - 0.1);
    const fy = wall + 0.015 + Math.random() * (bh * 0.62); // 堆高约箱高 62%
    fe.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    fq.setFromEuler(fe);
    const sc = 0.6 + Math.random() * 0.9;
    fp.set(fx, fy, fz);
    fs.set(sc, sc, sc);
    fm.compose(fp, fq, fs);
    frags.setMatrixAt(i, fm);
  }
  frags.instanceMatrix.needsUpdate = true;
  bin.add(frags);
  // 脚轮 ×4(带刹车型工业脚轮,示意可推至回收点)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const caster = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), mats.caster);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(sx * (bw / 2 - 0.08), -bh / 2 + 0.05, sz * (bd / 2 - 0.08));
      bin.add(caster);
    }
  }
  bin.position.set(b.x, bh / 2, b.z); // 落位(东端地面)
  g.add(bin);

  root.add(g);
}

// ---------- ② 桥式龙门(导轨 + 齿条 + 端梁 + 驱动齿轮 + 导向轮 + 横梁;整体沿 X 往复) ----------
function addGantry(root, mats) {
  const t = CUTTING.table;
  const gn = CUTTING.gantry;
  const bridge = new THREE.Group();
  bridge.name = '桥式龙门(沿 X 往复)';

  // 导轨 ×2(沿 X,轨顶与台面齐平,便于玻璃从台面进出)
  const railY = t.topY - 0.09; // 导轨中心高度(高 0.18 → 轨顶 = topY)
  const railGeo = new THREE.BoxGeometry(gn.railLen, 0.18, 0.2);
  for (const s of [-1, 1]) {
    const rail = mesh(railGeo, mats.rail);
    rail.position.set(0, railY, s * gn.railHalfGap);
    bridge.add(rail);
    // 导轨支架(间隔 1.6m,落于地面)
    const nPost = Math.max(4, Math.round(gn.railLen / 1.6));
    const postH = railY - 0.09;
    for (let i = 0; i <= nPost; i++) {
      const px = -gn.railLen / 2 + i * (gn.railLen / nPost);
      const post = mesh(new THREE.BoxGeometry(0.16, postH, 0.16), mats.leg);
      post.position.set(px, postH / 2, s * gn.railHalfGap);
      bridge.add(post);
    }

    // T-022 导轨齿条(沿 X 全长,轨顶面内侧;与端梁驱动齿轮啮合,龙门行走的真实传动)
    const rackBase = mesh(
      new THREE.BoxGeometry(gn.railLen, gn.rack.h, gn.rack.w),
      mats.rack,
      { receiveShadow: true }
    );
    rackBase.position.set(0, railY + 0.09 + gn.rack.h / 2, s * gn.railHalfGap);
    bridge.add(rackBase);
    const nTooth = Math.floor(gn.railLen / gn.rack.pitch);
    const toothGeo = new THREE.BoxGeometry(gn.rack.toothW, gn.rack.toothH, gn.rack.w);
    for (let i = 0; i < nTooth; i++) {
      const tx = -gn.railLen / 2 + gn.rack.pitch * (i + 0.5);
      const tooth = mesh(toothGeo, mats.rack);
      tooth.position.set(tx, railY + 0.09 + gn.rack.h + gn.rack.toothH / 2, s * gn.railHalfGap);
      bridge.add(tooth);
    }
  }

  // 端梁 ×2(骑在导轨上行走)
  const railTop = railY + 0.09;
  const gears = [];
  const guides = [];
  for (const s of [-1, 1]) {
    const ec = mesh(new THREE.BoxGeometry(0.72, 0.42, 0.34), mats.beam);
    ec.position.set(0, railTop + 0.21, s * gn.railHalfGap);
    bridge.add(ec);
    // 端梁外侧驱动电机(运动部件,安全橙)
    const motor = mesh(new THREE.BoxGeometry(0.3, 0.24, 0.22), mats.accent);
    motor.position.set(0, railTop + 0.12, s * (gn.railHalfGap + 0.28));
    bridge.add(motor);

    // T-022 端梁底部驱动齿轮(轴沿 Z,骑在齿条上;滚动角 = -桥位移/半径,与龙门同步)
    for (const gx of [-0.18, 0.18]) {
      const gear = mesh(new THREE.CylinderGeometry(gn.gear.r, gn.gear.r, gn.gear.w, 20), mats.gear);
      // 欧拉 XYZ:先绕 X 转 90° 使圆柱轴沿 Z,再绕(旋转后的)Y 即几何轴滚动(动画改 rotation.y)
      gear.rotation.set(Math.PI / 2, 0, 0);
      gear.position.set(gx, railTop + gn.gear.r, s * gn.railHalfGap);
      bridge.add(gear);
      gears.push(gear);
    }

    // T-022 端梁内侧导向轮(贴导轨侧面,轴沿 Y 竖直,约束行走不偏移)
    for (const gy of [-0.1, 0.18]) {
      const gd = mesh(
        new THREE.CylinderGeometry(gn.guide.r, gn.guide.r, gn.guide.w, 12),
        mats.guide
      );
      gd.rotation.z = Math.PI / 2; // 轴沿 Y(竖直)贴合导轨侧面
      gd.position.set(0.28, railTop + 0.26 + gy, s * (gn.railHalfGap - 0.18));
      bridge.add(gd);
      guides.push(gd);
    }
  }

  // 横梁(跨 Z,连接两端梁)
  const span = gn.railHalfGap * 2 + 0.34;
  const beamY = railTop + 0.42 + 0.2; // 端梁顶面 + 梁半高 → 梁底贴端梁顶
  const beam = mesh(new THREE.BoxGeometry(0.32, 0.4, span), mats.beam);
  beam.position.set(0, beamY, 0);
  bridge.add(beam);
  // 横梁警示条(前侧细条,安全橙,提升运动部件辨识度)
  const stripe = mesh(new THREE.BoxGeometry(0.34, 0.05, span), mats.accent);
  stripe.position.set(0.18, beamY, 0);
  bridge.add(stripe);

  // MP-04 沿桥切割油管(桥端油箱 → 沿横梁背侧 → 刀头滴注嘴:真实桥切为
  //   集中供油沿桥布管,油箱挂桥端,非小车独立油壶)
  const ol = CUTTING.head.oilLine;
  if (ol) {
    const oilTank = mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), mats.oilNozzle);
    oilTank.name = '桥端油箱';
    oilTank.position.set(0, beamY + 0.32, -span / 2 + 0.14);
    bridge.add(oilTank);
    const lineLen = span - 0.3;
    const oilLine = mesh(new THREE.CylinderGeometry(ol.r, ol.r, lineLen, 8), mats.oilNozzle, { castShadow: false });
    oilLine.rotation.x = Math.PI / 2; // 沿 Z 横置(贴横梁背侧)
    oilLine.position.set(-0.19, beamY - 0.08, 0.15);
    bridge.add(oilLine);
  }

  // T-022 横梁两端急停按钮(操作员就近紧急停机)
  for (const sz of [-1, 1]) {
    addEstop(bridge, mats, beamY - 0.2, { r: 0.035, h: 0.02, baseR: 0.045, baseH: 0.012, z: sz * (span / 2 - 0.05) });
  }

  // ③ 横梁刀头(行走小车 + 切割头;相对横梁沿 Z 往复)
  const cart = new THREE.Group();
  cart.name = '横梁刀头(沿 Z 往复)';
  cart.position.y = beamY; // T-038 修复 T-006 遗留坐标 bug:小车必须抬到横梁中心高
  // (此前漏设此值,刀头/刀轮/火花整体悬在台面下方 1.5m,刀轮根本压不到玻璃面)

  const cartBox = mesh(new THREE.BoxGeometry(0.46, 0.62, 0.56), mats.accent);
  cart.add(cartBox); // 小车包覆横梁,中心与横梁中心等高(局部 y=0)

  // 切割头主轴:从横梁下沿伸至玻璃表面(玻璃顶 = topY + 0.03)
  const cartHalfH = 0.31;
  const spindleH = beamY - cartHalfH - (t.topY + 0.03) + 0.04;
  const spindle = mesh(new THREE.BoxGeometry(0.15, spindleH, 0.15), mats.dark);
  spindle.position.y = -cartHalfH - spindleH / 2;
  cart.add(spindle);

  // S3-② 360° 回转刀头:U 形刀轮座整体装于回转台,绕竖直轴偏航定向(异形/圆角切割)
  const yaw = CUTTING.head.yaw;
  const headYaw = new THREE.Group();
  headYaw.name = '刀头回转台(360°)';
  cart.add(headYaw);
  if (yaw && yaw.enabled !== false) {
    const tur = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), mats.yawMat, { castShadow: false });
    tur.position.y = -cartHalfH - 0.03;
    headYaw.add(tur);
    // 角度编码器指示盘(随回转台偏航,指示当前切割角度)
    const ind = mesh(new THREE.CylinderGeometry(yaw.indicatorR, yaw.indicatorR, 0.02, 16), mats.yawMat, { castShadow: false });
    ind.position.y = -cartHalfH - 0.01;
    headYaw.add(ind);
  }

  // T-022 刀轮组件(U 形刀轮座 + 刀轮 + 压紧弹簧 + 切割油滴嘴),刀轮底沿压玻璃面
  const wm = CUTTING.head.wheelMount;
  const wheelTopY = -cartHalfH - spindleH + 0.13; // 主轴下端往上一点(U 形座顶)
  const armGeo = new THREE.BoxGeometry(wm.armW, wm.armH, wm.armD);
  for (const sz of [-1, 1]) {
    const arm = mesh(armGeo, mats.steelLight);
    arm.position.set(0, wheelTopY - wm.armH / 2, sz * (wm.gap / 2 + wm.armD / 2));
    headYaw.add(arm);
  }
  const mountTop = mesh(new THREE.BoxGeometry(0.05, 0.02, wm.gap + wm.armD), mats.steelLight);
  mountTop.position.set(0, wheelTopY - 0.01, 0);
  headYaw.add(mountTop);
  // 刀轮轴 + 刀轮(轴沿 Z,滚动方向 = 小车行走方向)
  const wheelY = wheelTopY - wm.armH + 0.02; // 轮中心(臂下端附近)
  const axle = mesh(new THREE.CylinderGeometry(0.006, 0.006, wm.gap, 8), mats.spring);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, wheelY, 0);
  headYaw.add(axle);
  const wheel = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), mats.steelLight);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, wheelY, 0);
  headYaw.add(wheel);
  // 第 3 轮拟真度审计:浮动刀杆细节(CN104129913A / CN202201817)
  // ① 螺旋压缩弹簧(真实螺旋线圈,围绕导杆;替换旧"实心圆柱示意")
  const fh = CUTTING.head.float;
  const fhX = 0.07, fhZ = 0.06;
  const coilCY = wheelTopY - 0.09 + fh.coilH / 2;
  const coil = mesh(makeCoilGeo(fh.coilR, fh.coilWire, fh.coilTurns, fh.coilH), mats.spring, { castShadow: false });
  coil.name = '螺旋压缩弹簧(浮动刀杆)';
  coil.position.set(fhX, coilCY, fhZ);
  headYaw.add(coil);
  // ② 导杆(穿过弹簧中心)
  const rod = mesh(new THREE.CylinderGeometry(fh.rodR, fh.rodR, fh.rodH, 10), mats.steelLight, { castShadow: false });
  rod.name = '刀杆导杆';
  rod.position.set(fhX, coilCY, fhZ);
  headYaw.add(rod);
  // ③ 滚花调压螺母(导杆顶:旋转改变弹簧预紧力 → 无级调压)
  const knurl = mesh(new THREE.CylinderGeometry(fh.knurlR, fh.knurlR, fh.knurlH, 14), mats.spring, { castShadow: false });
  knurl.name = '滚花调压螺母';
  knurl.position.set(fhX, coilCY + fh.coilH / 2 + fh.knurlH / 2 + 0.002, fhZ);
  headYaw.add(knurl);
  // ④ 直线轴承套(弹簧下端:刀杆在套内滑动,摩擦阻力小 → 压力恒定)
  const bush = mesh(new THREE.CylinderGeometry(fh.bushingR, fh.bushingR, fh.bushingH, 12), mats.steelLight, { castShadow: false });
  bush.name = '直线轴承套';
  bush.position.set(fhX, coilCY - fh.coilH / 2 - fh.bushingH / 2, fhZ);
  headYaw.add(bush);
  // ⑤ 导向轮 + 摆臂 + 拉簧(导向轮沿行进方向前置,底沿与刀轮同压玻璃面;拉簧缓镇压)
  const gwy = wheelY - 0.05 + fh.guideWheelR;
  const gw = mesh(new THREE.CylinderGeometry(fh.guideWheelR, fh.guideWheelR, fh.guideWheelW, 14), mats.steelLight, { castShadow: false });
  gw.name = '导向轮(先触玻璃)';
  gw.rotation.x = Math.PI / 2;
  gw.position.set(0, gwy, fh.guideZ);
  headYaw.add(gw);
  const gwArm = mesh(new THREE.BoxGeometry(fh.armW, fh.armLen, fh.armW), mats.steelLight, { castShadow: false });
  gwArm.name = '导向轮摆臂';
  gwArm.rotation.x = -fh.armTilt;
  gwArm.position.set(0, (gwy + wheelTopY - 0.02) / 2, (0.06 + fh.guideZ) / 2);
  headYaw.add(gwArm);
  const gwSpring = mesh(makeCoilGeo(fh.springR, fh.springWire, fh.springTurns, fh.springH), mats.spring, { castShadow: false });
  gwSpring.name = '导向轮拉簧';
  gwSpring.rotation.x = 0.5;
  gwSpring.position.set(fh.armW, wheelTopY - 0.08, 0.08);
  headYaw.add(gwSpring);
  // MP-04 电控压力缸(主轴后侧,缸体+活塞杆:真实桥切切割压力电控分级可调,
  //   按玻璃厚度程序设定,非纯弹簧浮动)
  const pc = CUTTING.head.pressCyl;
  if (pc) {
    const cyl = mesh(new THREE.CylinderGeometry(pc.r, pc.r, pc.h, 12), new THREE.MeshStandardMaterial({ color: pc.color, metalness: 0.6, roughness: 0.4 }));
    cyl.position.set(0.12, -cartHalfH - pc.h / 2 + 0.02, 0);
    headYaw.add(cyl);
    const rod = mesh(new THREE.CylinderGeometry(pc.rodR, pc.rodR, spindleH * 0.5, 8), mats.steelLight, { castShadow: false });
    rod.position.set(0.12, -cartHalfH - pc.h - spindleH * 0.25 + 0.02, 0);
    headYaw.add(rod);
  }
  // 切割油滴嘴(细蓝管,斜向刀轮,示意切割油自动润滑)
  const nz = CUTTING.head.oilNozzle;
  const nozzle = mesh(new THREE.CylinderGeometry(nz.r, nz.r, nz.len, 8), mats.oilNozzle);
  nozzle.rotation.x = Math.PI / 2 - 0.5;
  nozzle.position.set(-0.06, wheelY + 0.03, 0.1);
  headYaw.add(nozzle);

  // MP-23(2026-09-29 真实性改进):移除切割火花 —— 玻璃冷加工不产生火花(物理失真),
  // 见 modeling-authenticity-analysis.md §2.5;原 T-038 火花粒子系统(Points + sparkStep
  // 步进,挂在刀头小车下)整体删除,刀轮接触点仅保留切割油滴嘴与"切割痕"示意。

  // 润滑油壶(小车顶部,示意切割油自动润滑)
  const oil = mesh(new THREE.BoxGeometry(0.2, 0.16, 0.18), mats.steelLight);
  oil.position.set(0, cartHalfH + 0.08, 0);
  cart.add(oil);

  bridge.add(cart);
  root.add(bridge);
  const dragChain = addDragChain(bridge, mats); // S3-② 桥侧拖链(随刀头小车)
  return { bridge, carriage: cart, gears, guides, headYaw, dragChain };
}

// ---------- S3-② 桥侧拖链(随刀头小车沿 Z 往复的线缆坦克链) ----------
function addDragChain(bridge, mats) {
  const c = CUTTING.dragChain;
  if (!c || c.enabled === false) return null;
  const g = new THREE.Group();
  g.name = '桥侧拖链(随刀头小车)';
  // 固定端锚(桥端)
  const anchor = mesh(new THREE.BoxGeometry(0.08, c.h * 1.4, 0.08), mats.chainMat, { castShadow: false });
  anchor.position.set(c.xOffset, c.y, c.anchorZ);
  g.add(anchor);
  // 链节(随刀头小车沿 Z 排布,逐帧重定位)
  const linkGeo = new THREE.BoxGeometry(c.w, c.h, c.linkLen);
  const links = [];
  for (let i = 0; i < c.n; i++) {
    const lk = mesh(linkGeo, mats.chainMat, { castShadow: false });
    lk.position.set(c.xOffset, c.y, c.anchorZ);
    g.add(lk);
    links.push(lk);
  }
  bridge.add(g);
  return { group: g, links, anchorZ: c.anchorZ, xOffset: c.xOffset, y: c.y, n: c.n };
}

// S3-② 拖链逐帧更新:链节沿"桥端锚 → 刀头小车"线段均布
function updateDragChain(chain, carriageZ) {
  if (!chain) return;
  const a = chain.anchorZ;
  const b = carriageZ;
  const n = chain.n;
  for (let i = 0; i < n; i++) {
    const zc = a + (b - a) * (i / (n - 1));
    chain.links[i].position.set(chain.xOffset, chain.y, zc);
  }
}

// ---------- ④ 电控柜(柜体 + 触控屏 + 三色信号灯 + 通风栅 + 门缝 + 运行灯 + 急停) ----------
function addCabinet(root, mats) {
  const c = CUTTING.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.cabinet);
  body.position.y = c.h / 2;
  g.add(body);

  // 触控屏(柜体上部,微发光模拟点亮)
  const scr = mesh(new THREE.BoxGeometry(0.5, 0.32, 0.03), mats.screen);
  scr.position.set(0, c.h * 0.78, c.d / 2 + 0.02);
  g.add(scr);

  // T-022 柜门分缝线(竖直深色细条,模拟双开门中缝,柜体下部)
  const doorLine = mesh(new THREE.BoxGeometry(0.015, 0.5, 0.015), mats.vent);
  doorLine.position.set(0, c.h * 0.32, c.d / 2 + 0.015);
  g.add(doorLine);

  // T-022 下部通风栅格(散热百叶,横条 ×4)
  for (let i = 0; i < 4; i++) {
    const slit = mesh(
      new THREE.BoxGeometry(c.vent.w, c.vent.slit, 0.02),
      mats.vent
    );
    slit.position.set(0, c.vent.y + i * c.vent.gap, c.d / 2 + 0.015);
    g.add(slit);
  }

  // T-022 柜门运行指示灯(绿色常亮)
  const run = mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10),
    new THREE.MeshStandardMaterial({
      color: c.runLight,
      emissive: c.runLight,
      emissiveIntensity: 0.9,
    })
  );
  run.position.set(-0.25, c.h * 0.62, c.d / 2 + 0.02);
  g.add(run);

  // T-022 红色蘑菇头急停按钮(柜门上部,紧急停机)
  addEstop(g, mats, c.estop.y, { x: c.estop.x });

  // 三色信号灯(柜顶:绿/黄/红,自发光)
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.09, 10),
      new THREE.MeshStandardMaterial({
        color: c.tower[i],
        emissive: c.tower[i],
        emissiveIntensity: 0.5,
      })
    );
    lamp.position.set((i - 1) * 0.09, c.h + 0.05, 0);
    g.add(lamp);
  }

  g.position.set(c.x, 0, c.z);
  root.add(g);
}

// ---------- ⑤ 安全围栏(立柱 + 上下横杆 + 黄黑踢脚板;西侧来料口 / 东端操作门) ----------
function addFence(root, mats) {
  const f = CUTTING.fence;
  const g = new THREE.Group();
  g.name = '安全围栏';

  // 围栏轮廓(矩形角点,坐标相对机器中心)
  const halfX = f.xHalf;
  const halfZ = f.zHalf;
  // 西侧来料口(正对上片台方向,开口 ±feedHalf)、东端操作门(自 z=-gateHalf 至南端,开口 2·gateHalf)
  const feed = f.feedHalf;
  const gate = f.gateHalf;

  // 立柱位置(沿边,按柱距布置,角点/口沿共用,Set 去重)
  const posts = new Map();
  const put = (x, z) => posts.set(`${x.toFixed(3)},${z.toFixed(3)}`, [x, z]);
  const edge = (a, b, axis) => {
    const len = axis === 'x' ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]);
    const n = Math.max(1, Math.round(len / f.postGap));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      put(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
    }
  };

  // 北边 / 南边(沿 X 通长)
  edge([-halfX, -halfZ], [halfX, -halfZ], 'x');
  edge([-halfX, halfZ], [halfX, halfZ], 'x');
  // 西边(留来料口:z ∈ [-feed, feed] 开口)
  edge([-halfX, -halfZ], [-halfX, -feed], 'z');
  edge([-halfX, feed], [-halfX, halfZ], 'z');
  // 东边(留操作门:z ∈ [-gate, halfZ] 开门)
  edge([halfX, -halfZ], [halfX, -gate], 'z');
  edge([halfX, gate], [halfX, halfZ], 'z');

  const postGeo = new THREE.BoxGeometry(f.postW, f.postH, f.postW);
  const railSegs = [];
  const addRail = (a, b, axis) => {
    const len = axis === 'x' ? b[0] - a[0] : b[1] - a[1];
    if (Math.abs(len) < 0.05) return;
    railSegs.push({ a, b, axis });
  };
  addRail([-halfX, -halfZ], [halfX, -halfZ], 'x');
  addRail([-halfX, halfZ], [halfX, halfZ], 'x');
  addRail([-halfX, -halfZ], [-halfX, -feed], 'z');
  addRail([-halfX, feed], [-halfX, halfZ], 'z');
  addRail([halfX, -halfZ], [halfX, -gate], 'z');
  addRail([halfX, gate], [halfX, halfZ], 'z');

  // 立柱
  for (const [, [x, z]] of posts) {
    const p = mesh(postGeo, mats.fence);
    p.position.set(x, f.postH / 2, z);
    g.add(p);
  }

  // 上下横杆 + 黄黑踢脚板(沿连续段生成,黄黑交替段)
  for (const seg of railSegs) {
    const { a, b, axis } = seg;
    const len = axis === 'x' ? b[0] - a[0] : b[1] - a[1];
    const mid = axis === 'x' ? (a[0] + b[0]) / 2 : (a[1] + b[1]) / 2;
    const cx = axis === 'x' ? mid : a[0];
    const cz = axis === 'x' ? a[1] : mid;
    const geo = axis === 'x'
      ? new THREE.BoxGeometry(Math.abs(len), f.railW, f.railW)
      : new THREE.BoxGeometry(f.railW, f.railW, Math.abs(len));
    for (const ry of f.railY) {
      const rail = mesh(geo, mats.fence);
      rail.position.set(cx, ry, cz);
      g.add(rail);
    }
    // 踢脚板(黄黑交替,每段 ~0.55m)
    const kickLen = Math.abs(len);
    const nKick = Math.max(1, Math.round(kickLen / 0.55));
    for (let i = 0; i < nKick; i++) {
      const k0 = (i / nKick) * kickLen;
      const k1 = ((i + 1) / nKick) * kickLen;
      const kc = (k0 + k1) / 2;
      const mat = i % 2 === 0 ? mats.fence : mats.fenceDark;
      const kx = axis === 'x' ? a[0] + kc : a[0];
      const kz = axis === 'x' ? a[1] : a[1] + kc;
      const kg = axis === 'x'
        ? new THREE.BoxGeometry(k1 - k0, f.kickH, 0.04)
        : new THREE.BoxGeometry(0.04, f.kickH, k1 - k0);
      const kick = mesh(kg, mat, { receiveShadow: true });
      kick.position.set(kx, f.kickH / 2, kz);
      g.add(kick);
    }
  }

  root.add(g);
}

// ---------- T-171 安全光幕(机械安全联锁防护) ----------
// 真实玻璃数控切割机切割平台周边标配:发射器 + 接收器立柱(铝合金外壳 + 钢化玻璃
// 镜头保护罩)分置操作门两侧,可见光束阵列横跨开口形成无形安全屏障;控制器(安全
// 继电器)挂于立柱,运行绿灯常亮。镜头面朝向门内(发射器朝 +Z、接收器朝 -Z)。
function addLightCurtain(root) {
  const lc = CUTTING.lightCurtain;
  const g = new THREE.Group();
  g.name = '安全光幕';

  const housingMat = new THREE.MeshStandardMaterial({ color: lc.housing, metalness: 0.6, roughness: 0.4 });
  const lensMat = new THREE.MeshStandardMaterial({ color: lc.lens, metalness: 0.3, roughness: 0.5 });

  const poleGeo = new THREE.BoxGeometry(lc.poleW, lc.poleH, lc.poleD);
  const lensGeo = new THREE.BoxGeometry(lc.poleW * 0.72, lc.poleH * 0.86, 0.012);

  // 发射器(南端 z0,镜头朝 +Z)/ 接收器(北端 z1,镜头朝 -Z)
  const mkPole = (z, faceDir) => {
    const pole = new THREE.Mesh(poleGeo, housingMat);
    pole.position.set(lc.gateX, lc.poleH / 2, z);
    pole.castShadow = true;
    g.add(pole);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    const off = lc.poleD / 2 + 0.006;
    lens.position.set(lc.gateX + (faceDir === '+' ? off : -off), lc.poleH * 0.5, z);
    g.add(lens);
  };
  mkPole(lc.z0, '+');
  mkPole(lc.z1, '-');

  // 可见光束阵列(沿 Z 横跨两立柱,示意 25mm 分辨率红外光束的可见光警示)
  const beamLen = lc.z1 - lc.z0;
  const beamMat = new THREE.MeshBasicMaterial({ color: lc.beamColor, transparent: true, opacity: lc.beamAlpha });
  const beamGeo = new THREE.BoxGeometry(0.004, 0.006, beamLen);
  for (let i = 0; i < lc.beamCount; i++) {
    const y = lc.poleH * (0.08 + ((i + 0.5) / lc.beamCount) * 0.84);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(lc.gateX, y, (lc.z0 + lc.z1) / 2);
    g.add(beam);
  }

  // 控制器盒(安全继电器 / 光幕控制器,挂于发射器立柱外侧)+ 运行绿灯
  const ctrl = new THREE.Mesh(
    new THREE.BoxGeometry(lc.ctrlW, lc.ctrlH, lc.ctrlD),
    new THREE.MeshStandardMaterial({ color: lc.ctrlColor, metalness: 0.4, roughness: 0.6 })
  );
  ctrl.position.set(lc.gateX - lc.poleD / 2 - lc.ctrlD / 2 - 0.01, lc.poleH * 0.5, lc.z0);
  ctrl.castShadow = true;
  g.add(ctrl);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.013, 12, 12),
    new THREE.MeshStandardMaterial({ color: lc.indicator, emissive: lc.indicator, emissiveIntensity: 1.2 })
  );
  led.position.set(ctrl.position.x, ctrl.position.y + lc.ctrlH / 2 - 0.03, lc.z0 + lc.ctrlD / 2 + 0.001);
  g.add(led);

  root.add(g);
}

// ---------- 台面待切割玻璃原片(演示工件 + 切割痕示意) ----------
function addGlassSheet(group, mats) {
  const t = CUTTING.table;
  const s = CUTTING.sheet;
  const g = new THREE.Group();
  g.name = '台面玻璃原片(待切割)';

  const sheet = mesh(new THREE.BoxGeometry(s.len, 0.02, s.wid), mats.glass);
  sheet.position.set(0.8, t.topY + 0.03, 0);
  g.add(sheet);

  // 切割痕(细长深色线条,示意刀轮已划线,待分片)
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x18222c });
  for (const lz of [-0.3, 0.05, 0.4]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(s.len * 0.82, 0.005, 0.008), lineMat);
    line.position.set(0.8, t.topY + 0.045, lz);
    g.add(line);
  }
  for (const lx of [0.2, 0.9]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.005, s.wid * 0.82), lineMat);
    line.position.set(lx, t.topY + 0.045, 0);
    g.add(line);
  }

  group.add(g);
  return g; // T-038:返回组引用,createCuttingMachine 可整体隐藏(由动态"切割中玻璃"接管)
}

// ---------- U-02 真实排版图叠加层(原片整板 + 片轮廓 + 双色刀路) ----------
// plan:{ sheet:{x,z,rects,utilization,remnant}, path:[{x,z,cut}], tint }
//   叠加层挂 cutting 设备 root,坐标即台面局部坐标(板材中心对齐 (0,0));
//   用 LineSegments 表达轮廓/刀路(近乎零 mesh,不冲击性能预算)。
function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material.dispose();
    }
  });
}
function buildPlanOverlay(eq, plan, C) {
  const topY = C.table.topY;
  if (eq._planGroup) {
    eq.root.remove(eq._planGroup);
    disposeGroup(eq._planGroup);
  }
  const g = new THREE.Group();
  g.name = '切割排版图(U-02)';

  // ① 原片整板(半透玻璃,随订单品种色)
  const sheetMat = new THREE.MeshStandardMaterial({
    color: plan.tint, transparent: true, opacity: 0.3, roughness: 0.15, metalness: 0.0,
  });
  eq._sheetMat = sheetMat;
  const sheetMesh = new THREE.Mesh(new THREE.BoxGeometry(plan.sheet.x, 0.012, plan.sheet.z), sheetMat);
  sheetMesh.name = '原片整板';
  sheetMesh.position.set(0, topY + 0.02, 0);
  sheetMesh.receiveShadow = true;
  g.add(sheetMesh);

  // ② 片轮廓(闭合矩形,浅青) + ③ 刀路(切割段橙 / 空程灰)
  const outlinePts = [];
  for (const r of plan.sheet.rects) {
    const x0 = r.x - r.w / 2, x1 = r.x + r.w / 2, z0 = r.z - r.h / 2, z1 = r.z + r.h / 2;
    outlinePts.push(
      x0, z0, 0, x1, z0, 0, x1, z0, 0, x1, z1, 0,
      x1, z1, 0, x0, z1, 0, x0, z1, 0, x0, z0, 0,
    );
  }
  const cutPts = [];
  const rapidPts = [];
  const y = topY + 0.035;
  for (let i = 0; i < plan.path.length - 1; i++) {
    const a = plan.path[i];
    const b = plan.path[i + 1];
    if (a.cut) cutPts.push(a.x, y, a.z, b.x, y, b.z);
    else rapidPts.push(a.x, y, a.z, b.x, y, b.z);
  }
  const mkLines = (pts, color, opacity, name) => {
    if (!pts.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    const ls = new THREE.LineSegments(geo, mat);
    ls.name = name;
    return ls;
  };
  const outline = mkLines(outlinePts, 0x67ddd8, 0.5, '片轮廓');
  if (outline) g.add(outline);
  const cut = mkLines(cutPts, 0xff8a3c, 0.95, '切割段刀路');
  if (cut) g.add(cut);
  const rapid = mkLines(rapidPts, 0x4a5a66, 0.5, '空程刀路');
  if (rapid) g.add(rapid);

  eq.root.add(g);
  eq._planGroup = g;
}

// ---------- 入口:构建 CNC 玻璃切割机(T-035 骨骼封装:返回 Equipment 实例,动画设备自管) ----------
export function createCuttingMachine(scene, opts = {}) {
  const c = CUTTING;
  const eq = new Equipment('CNC 玻璃切割机'); // 基类自带 root 根组(后续 root.* 用法不变)
  const root = eq.root;
  root.name = 'CNC 玻璃切割机';
  const mats = createMaterials();

  addTable(root, mats);
  addAirTable(root, mats); // T-162:台面气浮孔阵列 + 台下气室 + 离心供风机
  addCulletCollection(root, mats); // T-169:台下漏斗收集斗 + 碎玻璃输送机 + 地面收集箱
  const joints = addGantry(root, mats); // { bridge(沿 X), carriage(沿 Z), gears(驱动齿轮), guides(导向轮) }
  addCabinet(root, mats);
  addFence(root, mats);
  addLightCurtain(root); // T-171:东端操作门安全光幕(机械安全联锁防护)
  const sheetGroup = addGlassSheet(root, mats);
  sheetGroup.visible = false; // T-038:静态台面玻璃隐藏,由动态"切割中玻璃"按状态机接管显示

  // T-038 台面"切割中玻璃"(状态机 CUTTING 状态绑定):刀头绕其走矩形切割轨迹,
  // 尺寸按玻璃宽高裁剪到台面可容纳,品种色随状态机联动(showCutting/hideCutting)
  const cutGlass = mesh(new THREE.BoxGeometry(1.0, 0.012, 0.7), mats.glass.clone());
  cutGlass.name = '切割中玻璃';
  cutGlass.position.set(CUTTING.trace.cx, CUTTING.table.topY + 0.032, CUTTING.trace.cz);
  cutGlass.visible = false;
  root.add(cutGlass);
  eq.showCutting = (piece) => {
    // U-02:已挂真实排版图时,整板随当前切割片品种色联动,排版图常驻可见
    if (eq._plan && eq._planGroup) {
      const tint = piece && piece.type ? piece.type.tint : eq._plan.tint;
      if (eq._sheetMat) eq._sheetMat.color.setHex(tint);
      eq._planGroup.visible = true;
      return;
    }
    // 尺寸裁剪:长边沿 X(行进方向),适配台面长 6.5 / 宽 3.4 的显示范围
    const s = Math.min(2.2 / piece.width, 1.1 / piece.height, 1);
    const gx = piece.width * s;
    const gz = piece.height * s;
    cutGlass.geometry.dispose();
    cutGlass.geometry = new THREE.BoxGeometry(Math.max(gx, 0.5), 0.012, Math.max(gz, 0.4));
    cutGlass.material.color.setHex(piece.type.tint); // 品种色联动(T-036 玻璃分色)
    cutGlass.visible = true;
  };
  eq.hideCutting = () => {
    if (eq._plan) return; // U-02:排版图常驻,不随状态机隐藏
    cutGlass.visible = false;
  };

  // U-02 真实排版 + 刀路:传入 plan 则构建排版图叠加层并切到刀路驱动
  eq._plan = null;
  // MP-23:原 _prevX/_prevZ(仅为火花喷射方向 dirHint 记录刀头上一帧位置)已随火花一并移除
  eq.setPlan = (plan) => {
    eq._plan = plan || null;
    if (!plan) {
      if (eq._planGroup) eq._planGroup.visible = false;
      cutGlass.visible = false;
      return;
    }
    buildPlanOverlay(eq, plan, CUTTING);
    cutGlass.visible = false; // 真实排版图替代单件"切割中玻璃"
  };
  if (opts.plan) eq.setPlan(opts.plan);

  // T-035 骨骼封装:登记关节(供 M4 切割动画按名取关节)
  eq.reg('bridge', joints.bridge); // 桥式龙门(沿 X 往复)
  eq.reg('carriage', joints.carriage); // 横梁刀头小车(沿 Z 往复)
  eq.reg('gears', joints.gears); // 驱动齿轮 ×2(随桥滚动)
  eq.reg('guides', joints.guides); // 导向轮 ×4(随桥滚动)
  eq.reg('headYaw', joints.headYaw); // S3-② 360° 回转刀头(绕竖轴偏航定向)
  eq.reg('dragChain', joints.dragChain); // S3-② 桥侧拖链(随刀头小车线缆坦克链)
  // MP-23:原 eq.reg('sparks', …) 随火花粒子系统一并移除(玻璃冷加工不产生火花)

  // S3 建模真实性:操作侧附件(真实切割机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机台南侧(相对坐标,见 CUTTING.operator)
  if (c.operator && c.operator.enabled !== false) {
    const oc = c.operator;
    const console1 = createOperatorConsole({ label: '切割机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '切割机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  eq.at(c.pos.x, 0, c.pos.z, c.pos.ry || 0);

  // 待机动画(设备自管,T-035 从 main.js 主循环迁入;T-038 升级为矩形切割轨迹):
  // 刀头沿玻璃轮廓走四边(底→右→顶→左,角点 smoothstep 减速)+ 驱动齿轮与
  // 导轨齿条啮合滚动(滚动角 = -桥位移/齿轮半径);参数见 config/CUTTING.trace,
  // 轨迹逻辑见 cut-trace.js。
  // MP-23:刀轮接触点"火花粒子"已移除 —— 玻璃冷加工不产生火花(物理失真),
  // 见 modeling-authenticity-analysis.md §2.5;故 delta 不再被本动画使用。
  eq.setIdle((t) => {
    const tr = CUTTING.trace;
    // 统一取刀头当前位置(真实刀路优先,否则固定矩形轨迹)
    const pos = eq._plan ? walkPath(t, eq._plan.path, 0.22) : evalCutTrace(t, tr);
    eq.joints.bridge.position.x = pos.x;
    eq.joints.carriage.position.z = pos.z;
    const gearR = CUTTING.gantry.gear.r;
    eq.joints.gears.forEach((g) => {
      g.rotation.y = -eq.joints.bridge.position.x / gearR; // 齿轮随龙门位移滚动
    });
    // S3-② 360° 回转刀头:随行进方向偏航定向(异形/圆角/斜线切割时刀轮须对准切线)
    // 取 t+Δ 处的超前点计算行进切向角,令刀头回转台偏航对齐切线。
    const ahead = eq._plan ? walkPath(t + 0.08, eq._plan.path, 0.22) : evalCutTrace(t + 0.08, tr);
    const dx = ahead.x - pos.x;
    const dz = ahead.z - pos.z;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) {
      // local +X 对齐行进方向:绕 +Y 正旋转使 +X→-Z,故取 -atan2(dz,dx)
      eq.joints.headYaw.rotation.y = -Math.atan2(dz, dx);
    }
    // S3-② 桥侧拖链:链节沿"桥端锚 → 刀头小车"线段逐帧均布(随 carriage.z 伸缩)
    updateDragChain(eq.joints.dragChain, eq.joints.carriage.position.z);
    // MP-23:原此处"火花粒子步进 sparkStep"(沿切割段行进方向喷射)已移除
  });

  eq.addTo(scene);
  return eq; // Equipment 实例(含 root/joints/update,兼容原接口)
}
