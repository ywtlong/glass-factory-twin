// 真空辊压机(T-017):夹胶玻璃预压排泡
// 组成:① 机身框架(侧板 + 端板 + 支腿,工作台高与各产线等高 topY=0.92);
//      ② 下工作台(不锈钢台面 + 真空吸附孔均布方阵[第 7 轮:满台面 120mm 孔距 InstancedMesh]);
//      ③ 夹层单元工件(下玻璃 + PVB 胶片 + 上玻璃,样式与合片室同款);
//      ④ 硅胶真空袋(半透明,覆盖工件,四边压边条固定);
//      ⑤ 龙门压辊机构(四立柱 + 顶梁 + 可升降压辊架:横梁 + 压辊 + 辊轴
//         + 压辊端轴承座/端盖 + 压紧调节机构[第 13 轮:弹簧预紧/丝杠/锁母/手轮]);
//      ⑥ 真空泵(机身北侧:泵体 + 真空管路接入台面);
//      ⑦ 电控柜(机身北侧偏西)。
// 工艺:合片后的夹层单元平放工作台 → 覆盖硅胶真空袋 → 真空泵抽出袋内
//      空气使袋面紧贴玻璃 → 龙门压辊沿 X 往复滚压,把 PVB 与玻璃间的
//      气泡排出(预压)→ 送高压釜(T-018)高温高压最终压合。
// 去品牌化:参考行业主流夹胶线真空预压机(真空袋 + 辊压)形态,不含品牌标识。
// 关节(供 T-041 夹胶工艺动画 / T-035 骨骼封装复用):
//      joints.roller 压辊架(升降 + 沿 X 往复滚压,压辊自转)、
//      joints.workpiece 夹层单元工件组(T-041 起由工位玻璃显隐接管)。
import * as THREE from 'three';
import { VACPRESS } from '../../config/equipment-config.js';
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
  const d = VACPRESS;
  return {
    body: new THREE.MeshStandardMaterial({ color: d.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.frame.leg, metalness: 0.6, roughness: 0.45 }),
    top: new THREE.MeshStandardMaterial({ color: d.platen.topColor, metalness: 0.85, roughness: 0.25 }),
    hole: new THREE.MeshStandardMaterial({ color: d.platen.hole, metalness: 0.5, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    pvb: new THREE.MeshStandardMaterial({
      color: d.glass.pvbColor,
      transparent: true,
      opacity: d.glass.pvbOpacity,
      metalness: 0,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
    bag: new THREE.MeshStandardMaterial({
      color: d.bag.color,
      transparent: true,
      opacity: d.bag.opacity,
      metalness: 0.05,
      roughness: 0.3,
      side: THREE.DoubleSide,
    }),
    clamp: new THREE.MeshStandardMaterial({ color: d.bag.clamp, metalness: 0.4, roughness: 0.6 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.3 }),
    roller: new THREE.MeshStandardMaterial({ color: d.roller.color, roughness: 0.8 }),
    pump: new THREE.MeshStandardMaterial({ color: d.pump.color, metalness: 0.5, roughness: 0.4 }),
    pipe: new THREE.MeshStandardMaterial({ color: d.pump.pipe, metalness: 0.5, roughness: 0.4 }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    // T-150 红外加热管炽热材质(自发光强度由主循环按 vacpressHeaterState 驱动)
    heaterGlow: new THREE.MeshStandardMaterial({
      color: d.heater.glowColor,
      emissive: d.heater.glowColor,
      emissiveIntensity: d.heater.offIntensity,
      roughness: 0.55,
      metalness: 0.1,
    }),
    dial: new THREE.MeshStandardMaterial({ color: 0xdfe6ec, metalness: 0.4, roughness: 0.4 }),
    needle: new THREE.MeshStandardMaterial({ color: 0xd54b3a, emissive: 0x4a1208, emissiveIntensity: 0.5, roughness: 0.5 }),
    // 第 13 轮:压辊端轴承座 + 压紧调节机构钢件 / 手轮
    press: new THREE.MeshStandardMaterial({ color: d.press.color, metalness: 0.7, roughness: 0.35 }),
    pressWheel: new THREE.MeshStandardMaterial({ color: d.press.wheelColor, metalness: 0.5, roughness: 0.5 }),
    // S3-④ 压辊端加热环炽热材质(辊压预热宜 75~80℃,辊端加热环暖橙微辉;稳态由主循环驱动)
    rollerHeat: new THREE.MeshStandardMaterial({
      color: d.rollerHeat.glowColor,
      emissive: d.rollerHeat.glowColor,
      emissiveIntensity: 0, // 稳态由主循环 vacpressHeaterState 驱动
      roughness: 0.5,
      metalness: 0.2,
    }),
  };
}

// S3-④ 辊端加热温度指示牌贴图(节点环境无 document 时降级为橙色发光板,保证 node 直构不崩)
function makeHeatLabelMat(rh) {
  try {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0e1216'; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ff6a2a'; ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 244, 116);
    ctx.fillStyle = '#ff8a4a'; ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('加热辊', 128, 50);
    ctx.fillStyle = '#ffd9bf'; ctx.font = 'bold 48px sans-serif';
    ctx.fillText(rh.setTemp + '℃', 128, 104);
    const tex = new THREE.CanvasTexture(cv);
    return new THREE.MeshStandardMaterial({ map: tex, emissive: rh.glowColor, emissiveIntensity: 0.22, roughness: 0.6, metalness: 0.1 });
  } catch (e) {
    return new THREE.MeshStandardMaterial({ color: 0x161b20, emissive: rh.glowColor, emissiveIntensity: 0.22, roughness: 0.6, metalness: 0.1 });
  }
}

// ---------- 压辊加热状态机(纯函数,node 可测,零 THREE 依赖) ----------
// 入参:t 时间(s,可负/NaN 回退 0);cfg VACPRESS.heater 配置段。
// 出参:{ on 加热开关 / glow 自发光强度 / temp 实际温度℃ / level 占量程比 0..1 }。
// 防御:cfg 缺失或 enabled=false → 关闭态(零 NaN);各字段逐字段有限性回退。
export function vacpressHeaterState(t, cfg) {
  if (!cfg || cfg.enabled === false) {
    return { on: false, glow: 0, temp: 0, level: 0 };
  }
  const setpoint = Number.isFinite(cfg.setpoint) ? cfg.setpoint : 80;
  const breathe = Number.isFinite(cfg.breathe) ? cfg.breathe : 0.7;
  const glowI = Number.isFinite(cfg.glowIntensity) ? cfg.glowIntensity : 0.9;
  const offI = Number.isFinite(cfg.offIntensity) ? cfg.offIntensity : 0.06;
  const span = Number.isFinite(cfg.tempSpan) && cfg.tempSpan > 0 ? cfg.tempSpan : 250;
  const tt = Number.isFinite(t) ? t : 0;
  // 稳态温度轻微呼吸(±2℃),实际 ≈ 设定;占量程比约束 0..1
  const temp = setpoint + Math.sin(tt * breathe) * 2;
  const level = Math.max(0, Math.min(1, temp / span));
  // 炽热辉光在 glowI 附近微呼吸,底线 offI(管体始终可见)
  const glow = Math.max(0, offI + (glowI - offI) * (0.85 + 0.15 * Math.sin(tt * breathe)));
  return { on: true, glow, temp, level };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿) ----------
function addFrame(group, mats) {
  const f = VACPRESS.frame;
  const g = new THREE.Group();
  g.name = '机身框架';

  // 两侧长侧板(沿 X)+ 两端板
  const side = mesh(new THREE.BoxGeometry(f.len, 0.14, 0.06), mats.body);
  side.position.set(0, f.topY - 0.13, -(f.wid / 2 - 0.03));
  g.add(side);
  const side2 = side.clone();
  side2.position.z = f.wid / 2 - 0.03;
  g.add(side2);
  const end = mesh(new THREE.BoxGeometry(0.06, 0.14, f.wid), mats.body);
  end.position.set(-(f.len / 2 - 0.03), f.topY - 0.13, 0);
  g.add(end);
  const end2 = end.clone();
  end2.position.x = f.len / 2 - 0.03;
  g.add(end2);

  // 支腿 ×4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.12, f.topY - 0.2, 0.12), mats.leg);
      leg.position.set(sx * (f.len / 2 - 0.35), (f.topY - 0.2) / 2, sz * (f.wid / 2 - 0.35));
      g.add(leg);
    }
  }

  group.add(g);
}

// ---------- 真空吸附孔布局纯函数(第 7 轮,node 可测) ----------
// 输入 VACPRESS.platen 配置,返回孔位 [x, z] 数组(相对台面中心,单位 m):
//   在 [-(len/2-margin), +(len/2-margin)] × [-(wid/2-margin), +(wid/2-margin)] 内
//   按 holePitch 等距布孔,列/行数 = floor(内缩跨距 / pitch) + 1,整体居中对称。
// 真实口径:真空袋压机下台面为整面吸附板(满布吸附孔),孔阵必须覆盖工件全域。
export function platenHolePositions(p = VACPRESS.platen) {
  const spanX = p.len - 2 * p.holeMargin;
  const spanZ = p.wid - 2 * p.holeMargin;
  const nx = Math.floor(spanX / p.holePitch + 1e-9) + 1;
  const nz = Math.floor(spanZ / p.holePitch + 1e-9) + 1;
  const pitchX = nx > 1 ? spanX / (nx - 1) : 0;
  const pitchZ = nz > 1 ? spanZ / (nz - 1) : 0;
  const pts = [];
  for (let ix = 0; ix < nx; ix++) {
    const x = nx > 1 ? -spanX / 2 + ix * pitchX : 0;
    for (let iz = 0; iz < nz; iz++) {
      const z = nz > 1 ? -spanZ / 2 + iz * pitchZ : 0;
      pts.push([x, z]);
    }
  }
  return pts;
}

// ---------- ② 下工作台(不锈钢台面 + 真空吸附孔均布方阵) ----------
function addPlaten(group, mats) {
  const p = VACPRESS.platen;
  const f = VACPRESS.frame;
  const g = new THREE.Group();
  g.name = '下工作台';

  // 不锈钢台面(顶面 = topY)
  const top = mesh(new THREE.BoxGeometry(p.len, p.t, p.wid), mats.top, { receiveShadow: true });
  top.position.set(0, f.topY - p.t / 2, 0);
  g.add(top);

  // 真空吸附孔均布方阵(第 7 轮:旧 5×3 示意点 → 满台面均布孔阵,InstancedMesh 合 1 件)
  const pts = platenHolePositions(p);
  const holeGeo = new THREE.CircleGeometry(p.holeR, 8);
  holeGeo.rotateX(-Math.PI / 2); // 水平朝上(贴台面)
  const holes = new THREE.InstancedMesh(holeGeo, mats.hole, pts.length);
  holes.name = '真空吸附孔(均布方阵 InstancedMesh)';
  holes.castShadow = false;
  holes.receiveShadow = false;
  const hm = new THREE.Matrix4();
  for (let i = 0; i < pts.length; i++) {
    hm.makeTranslation(pts[i][0], f.topY + 0.002, pts[i][1]);
    holes.setMatrixAt(i, hm);
  }
  holes.instanceMatrix.needsUpdate = true;
  g.add(holes);

  group.add(g);
}

// ---------- ③ 夹层单元工件(下玻璃 + PVB 胶片 + 上玻璃) ----------
function addGlass(group, mats) {
  const gl = VACPRESS.glass;
  const f = VACPRESS.frame;
  const g = new THREE.Group();
  g.name = '夹层单元工件';

  const lower = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  lower.position.set(0, f.topY + gl.t / 2, 0);
  g.add(lower);

  const pvb = mesh(new THREE.BoxGeometry(gl.len, gl.pvbT, gl.wid), mats.pvb);
  pvb.position.set(0, f.topY + gl.t + gl.pvbT / 2, 0);
  g.add(pvb);

  const upper = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  upper.position.set(0, f.topY + gl.t * 2 + gl.pvbT + gl.t / 2, 0);
  g.add(upper);

  group.add(g);
  return g; // T-041:暴露工件组(joints.workpiece,供显隐接管)
}

// ---------- ④ 硅胶真空袋(半透明覆盖工件,四边压边条) ----------
function addBag(group, mats) {
  const b = VACPRESS.bag;
  const f = VACPRESS.frame;
  const gl = VACPRESS.glass;
  const g = new THREE.Group();
  g.name = '硅胶真空袋';

  // 袋体(覆盖工件,略大于玻璃,四边压平在台面上)
  const topY = f.topY + gl.t * 2 + gl.pvbT; // 工件顶面
  const bag = mesh(new THREE.BoxGeometry(b.len, b.t, b.wid), mats.bag);
  bag.position.set(0, topY + b.t / 2, 0);
  g.add(bag);

  // 四边压边条(袋边固定在台面上,深色)
  const clampT = 0.03;
  const clampW = 0.1;
  for (const sz of [-1, 1]) {
    const c = mesh(new THREE.BoxGeometry(b.len, clampT, clampW), mats.clamp, { castShadow: false });
    c.position.set(0, topY - b.t / 2 + clampT / 2, sz * (b.wid / 2 - clampW / 2));
    g.add(c);
  }
  for (const sx of [-1, 1]) {
    const c = mesh(new THREE.BoxGeometry(clampW, clampT, b.wid), mats.clamp, { castShadow: false });
    c.position.set(sx * (b.len / 2 - clampW / 2), topY - b.t / 2 + clampT / 2, 0);
    g.add(c);
  }

  group.add(g);
}

// ---------- ⑤ 龙门压辊机构(四立柱 + 顶梁 + 可升降压辊架) ----------
// 压辊架为可动关节:横梁 + 压辊(轴沿 Z,自转滚压),整体升降压袋;
// 立柱/顶梁固定(龙门),压辊架在龙门内沿 X 往复滚压排泡。
function addRig(group, mats) {
  const r = VACPRESS.rig;
  const g = new THREE.Group();
  g.name = '龙门压辊框架';

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(r.post, r.postH, r.post), mats.leg);
      post.position.set(sx * r.postX, r.postH / 2, sz * r.postZ);
      g.add(post);
    }
  }
  for (const sz of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(r.postX * 2 + 0.3, r.beamH, r.beamH), mats.body);
    beam.position.set(0, r.postH - r.beamH / 2, sz * r.postZ);
    g.add(beam);
  }

  group.add(g);
}

// ---------- 压辊端轴承座 + 压紧调节布局纯函数(第 13 轮,node 可测) ----------
// 输入 VACPRESS.press 与 VACPRESS.roller 配置,返回压辊两端(±Z 各一套)构件坐标(相对压辊架组原点):
//   横梁 Box(0.14,0.14,len+0.2) 中心在组原点 → 梁顶 +0.07 / 梁底 -0.07;辊心 rollerY = -(r.r + 0.08);
//   轴承座中心 y = rollerY(顶面 = 梁底)、z = ±(r.len/2 + slotZ);端盖盖在轴承座外端面;
//   调节机构自梁顶向上堆叠:压缩弹簧 rings 环 → 丝杠自弹簧顶向上 → 门架立柱顶托顶板 →
//   锁母压顶板上方 → 手轮(轮毂 + 轮缘 + 轮辐)套在丝杠顶端。
export function pressAdjustLayout(p = VACPRESS.press, r = VACPRESS.roller) {
  const carrierH = 0.14; // 与 addRoller 的横梁 Box(0.14,0.14,...) 一致
  const beamTopY = carrierH / 2;
  const beamBottomY = -carrierH / 2;
  const rollerY = -(r.r + 0.08);
  const zB = r.len / 2 + p.slotZ;
  const springY = [];
  for (let i = 0; i < p.springRings; i++) springY.push(beamTopY + p.springTube + i * p.springGap);
  const springTopY = beamTopY + p.springTube * 2 + (p.springRings - 1) * p.springGap;
  const rodY = springTopY + p.rodH / 2;
  const rodTopY = springTopY + p.rodH;
  const supportY = beamTopY + p.frameH;
  const ribX = p.plateW / 2 - p.ribW / 2;
  const ribY = beamTopY + p.frameH / 2;
  const plateY = supportY + p.plateT / 2;
  const plateTopY = supportY + p.plateT;
  const nutY = plateTopY + p.nutH / 2;
  const wheelY = plateTopY + p.nutH + p.hubH / 2;
  return {
    beamTopY, beamBottomY, rollerY, zB,
    blockTopY: rollerY + p.blockH / 2,
    coverZ: zB + p.blockD / 2 + p.coverT / 2,
    springY, springTopY, rodY, rodTopY,
    supportY, ribX, ribY, plateY, plateTopY, nutY, wheelY,
    wheelTopY: wheelY + p.hubH / 2,
    wheelRimOutZ: zB + p.wheelR + p.wheelTube,
  };
}

// ---------- ⑨ 压辊端轴承座 + 压紧调节机构(第 13 轮,仿 MP-10 挤水辊压紧机构) ----------
// 旧实现辊轴端只是两根悬空短轴(无支承);本轮每端补:轴承座 + 端盖 + 压紧门架(2 立柱 + 顶板)
// + 螺纹调节丝杠 + 六角锁母 + 手轮(轮毂/轮缘/3 轮辐),两端弹簧环合 1 个 InstancedMesh。
function addPressAdjust(rigGroup, mats) {
  const p = VACPRESS.press;
  const r = VACPRESS.roller;
  const lay = pressAdjustLayout(p, r);
  const g = new THREE.Group();
  g.name = '压辊端轴承座与压紧调节机构';
  for (const sz of [-1, 1]) {
    const z = sz * lay.zB;
    // ① 辊端轴承座(顶贴横梁底,中心在辊心) + 端盖
    const block = mesh(new THREE.BoxGeometry(p.blockW, p.blockH, p.blockD), mats.press);
    block.name = '压辊端轴承座';
    block.position.set(0, lay.rollerY, z);
    g.add(block);
    const cover = mesh(new THREE.CylinderGeometry(p.coverR, p.coverR, p.coverT, 16), mats.press, { castShadow: false });
    cover.rotation.x = Math.PI / 2; // 轴沿 Z,盖面朝外
    cover.name = '轴承座端盖';
    cover.position.set(0, lay.rollerY, sz * lay.coverZ);
    g.add(cover);
    // ② 压紧门架立柱 ×2(梁顶 → 顶板底) + 顶板
    for (const sx of [-1, 1]) {
      const rib = mesh(new THREE.BoxGeometry(p.ribW, p.frameH, p.ribD), mats.press, { castShadow: false });
      rib.name = '压紧门架立柱';
      rib.position.set(sx * lay.ribX, lay.ribY, z);
      g.add(rib);
    }
    const plate = mesh(new THREE.BoxGeometry(p.plateW, p.plateT, p.plateD), mats.press, { castShadow: false });
    plate.name = '压紧门架顶板';
    plate.position.set(0, lay.plateY, z);
    g.add(plate);
    // ③ 螺纹调节丝杠(自弹簧顶向上穿顶板,顶端进手轮轮毂)
    const rod = mesh(new THREE.CylinderGeometry(p.rodR, p.rodR, p.rodH, 8), mats.press, { castShadow: false });
    rod.name = '压紧调节丝杠';
    rod.position.set(0, lay.rodY, z);
    g.add(rod);
    // ④ 六角锁紧螺母(压顶板上方)
    const nut = mesh(new THREE.CylinderGeometry(p.nutR, p.nutR, p.nutH, 6), mats.press, { castShadow: false });
    nut.name = '压紧锁紧螺母';
    nut.position.set(0, lay.nutY, z);
    g.add(nut);
    // ⑤ 手轮(轮毂 + 轮缘 + 轮辐)
    const hub = mesh(new THREE.CylinderGeometry(p.hubR, p.hubR, p.hubH, 12), mats.pressWheel, { castShadow: false });
    hub.name = '压紧调节手轮轮毂';
    hub.position.set(0, lay.wheelY, z);
    g.add(hub);
    const rim = mesh(new THREE.TorusGeometry(p.wheelR, p.wheelTube, 6, 18), mats.pressWheel, { castShadow: false });
    rim.rotation.x = Math.PI / 2;
    rim.name = '压紧调节手轮轮缘';
    rim.position.set(0, lay.wheelY, z);
    g.add(rim);
    for (let i = 0; i < p.spokes; i++) {
      const ang = (i / p.spokes) * Math.PI * 2;
      const spoke = mesh(new THREE.CylinderGeometry(0.005, 0.005, p.wheelR, 6), mats.pressWheel, { castShadow: false });
      spoke.rotation.z = Math.PI / 2; // 轴沿 X → 径向
      spoke.rotation.y = ang;
      spoke.name = '压紧调节手轮轮辐';
      spoke.position.set(0, lay.wheelY, z);
      g.add(spoke);
    }
  }
  // ⑥ 压缩弹簧:两端 × springRings 环合 1 个 InstancedMesh(圆环堆叠近似螺旋)
  const ringGeo = new THREE.TorusGeometry(p.springR, p.springTube, 6, 14);
  ringGeo.rotateX(Math.PI / 2); // 环面水平(套在丝杠外)
  const springs = new THREE.InstancedMesh(ringGeo, mats.press, 2 * p.springRings);
  springs.name = '压紧弹簧(InstancedMesh)';
  springs.castShadow = false;
  springs.receiveShadow = false;
  const sm = new THREE.Matrix4();
  let si = 0;
  for (const sz of [-1, 1]) {
    for (let i = 0; i < p.springRings; i++) {
      sm.makeTranslation(0, lay.springY[i], sz * lay.zB);
      springs.setMatrixAt(si++, sm);
    }
  }
  springs.instanceMatrix.needsUpdate = true;
  g.add(springs);

  rigGroup.add(g);
  return g;
}

function addRoller(group, mats) {
  const r = VACPRESS.roller;
  const g = new THREE.Group();
  g.name = '压辊架(升降+往复)';

  // 辊架横梁(沿 Z,连接压辊两端,随升降/往复)
  const carrier = mesh(new THREE.BoxGeometry(0.14, 0.14, r.len + 0.2), mats.body, { castShadow: false });
  g.add(carrier);

  // 压辊(橡胶辊,轴沿 Z:组内圆柱旋转.x=PI/2,绕本地 Y 即绕辊轴自转)
  const axis = new THREE.Group();
  axis.name = '压辊(沿 Z 自转)';
  axis.rotation.x = Math.PI / 2;
  const roller = mesh(new THREE.CylinderGeometry(r.r, r.r, r.len, 16), mats.roller, { castShadow: false });
  axis.add(roller);
  axis.position.set(0, -r.r - 0.08, 0); // 辊顶贴横梁底,辊心在梁下
  g.add(axis);

  // 辊轴端头(不锈钢短轴,露于辊两端)
  for (const sz of [-1, 1]) {
    const shaft = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), mats.steel, { castShadow: false });
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, -r.r - 0.08, sz * (r.len / 2 + 0.06));
    g.add(shaft);
  }

  // S3-④ 压辊端加热环(辊压预热 75~80℃:辊两端套暖橙炽热环,直观呈现"加热辊压")
  // 环默认 XY 平面、对称轴沿 Z = 辊轴,直接套在辊端外侧,共享 rollerHeat 炽热材质。
  const rh = VACPRESS.rollerHeat;
  const heatRings = [];
  if (rh && rh.enabled !== false) {
    const ringGeo = new THREE.TorusGeometry(rh.ringR, 0.025, 8, 20);
    for (const sz of [-1, 1]) {
      const ring = mesh(ringGeo, mats.rollerHeat, { castShadow: false });
      ring.position.set(0, -r.r - 0.08, sz * (r.len / 2 - 0.06));
      ring.name = '压辊端加热环';
      g.add(ring);
      heatRings.push(ring);
    }
    // S3-④ 温度指示牌(+Z 辊端:示意"加热辊 80℃",贴图失败降级为橙色发光板)
    // 第 13 轮:z 由 len/2+0.12 外移为 len/2+0.16,让开压辊端轴承座端盖(外端面 z=1.215)
    if (rh.tempIndicator) {
      const indZ = r.len / 2 + 0.16;
      const post = mesh(new THREE.BoxGeometry(0.025, 0.2, 0.025), mats.steel, { castShadow: false });
      post.position.set(0, -r.r - 0.08 + 0.1, indZ);
      g.add(post);
      const lbMat = makeHeatLabelMat(rh);
      const plate = mesh(new THREE.BoxGeometry(0.24, 0.12, 0.012), lbMat, { castShadow: false });
      plate.position.set(0, -r.r - 0.08 + 0.22, indZ); // 牌面朝 +Z(操作侧可视)
      plate.name = '压辊加热温度牌';
      g.add(plate);
    }
  }

  group.add(g);
  return { rig: g, roller, heatRings };
}

// ---------- ⑥ 真空泵(泵体 + 真空管路接入台面) ----------
function addPump(group, mats) {
  const p = VACPRESS.pump;
  const f = VACPRESS.frame;
  const g = new THREE.Group();
  g.name = '真空泵';

  // 泵体(落地,机身北侧)
  const body = mesh(new THREE.BoxGeometry(p.w, p.h, p.d), mats.pump);
  body.position.set(p.x, p.h / 2, p.z);
  g.add(body);
  // 泵顶表头(真空压力表示意:小圆柱 + 表盘)
  const gauge = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), mats.steel, { castShadow: false });
  gauge.position.set(p.x + p.w / 2 - 0.12, p.h + 0.05, p.z);
  g.add(gauge);

  // 真空管路:泵顶 → 跨过机身北侧板 → 接入台面北缘(沿 X 一段 + 竖管)
  const pipeR = 0.025;
  const zLine = -f.wid / 2 - 0.12; // 北侧板外管路线
  const pLen = Math.abs(p.x) + VACPRESS.platen.len / 2 + 0.4; // 泵到台面北缘的水平跨距
  const hor = mesh(new THREE.CylinderGeometry(pipeR, pipeR, pLen, 8), mats.pipe, { castShadow: false });
  hor.rotation.x = Math.PI / 2; // 轴沿 X
  hor.position.set((p.x + VACPRESS.platen.len / 2) / 2, f.topY * 0.62, zLine);
  g.add(hor);
  // 竖管:台面北缘下探接台面(接入吸附孔)
  const vert = mesh(new THREE.CylinderGeometry(pipeR, pipeR, f.topY * 0.62, 8), mats.pipe, { castShadow: false });
  vert.position.set(0.5, f.topY * 0.31, zLine);
  g.add(vert);

  group.add(g);
}

// ---------- ⑦ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = VACPRESS.cabinet;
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

// ---------- ⑧ 压辊加热段(红外石英管 ×3 区 + 指针式温度计) ----------
// 真实"预热预压机"标配:加热段分高低温独立 3 区加温,石英玻璃管红外加热直接
// 加热 PVB 胶片;温度控制可任意设定(0~250℃)。压辊上下方各 3 根加热管(固定
// 于龙门内,覆盖压辊往复工作区),炽热态暖橙微呼吸;龙门顶梁端部装指针式温
// 度计(设定 80℃ 稳态),直观呈现"预热预压"温控形态。
function addHeater(group, mats) {
  const h = VACPRESS.heater;
  const g = new THREE.Group();
  g.name = '压辊加热段(红外石英管)';

  const travel = VACPRESS.idle.travelAmp; // 往复行程半程(加热区覆盖压辊工作区)
  // 上加热管:位于压辊抬升(待料)位顶面之上 gap 处(压辊最高位置时仍在其下方,不碰撞)
  const topY = VACPRESS.roller.baseY - 0.08 + h.tubeGap;
  // 下加热管:台面下方(透过台面照射玻璃,位于台面底之下,不与压辊/工件干涉)
  // 复核修正(2026-12-18): 原 topY-0.08=0.84 时管顶 0.862 > 台面底 0.860, 穿模 2mm;
  // 改按「台面底 - 管半径 - 余量」定位, 管顶 0.850 < 台面底 0.860 净空 10mm。
  const botY = VACPRESS.platen.topY - VACPRESS.platen.t - h.tubeR - 0.01;
  const xs = [];
  for (let k = 0; k < h.zones; k++) {
    xs.push(h.zones === 1 ? 0 : -travel + (k * 2 * travel) / (h.zones - 1));
  }

  const tubes = [];
  for (const x of xs) {
    const top = mesh(new THREE.CylinderGeometry(h.tubeR, h.tubeR, h.tubeLen, 10), mats.heaterGlow, { castShadow: false });
    top.rotation.x = Math.PI / 2; // 轴沿 Z
    top.position.set(x, topY, 0);
    top.name = '上红外加热管';
    g.add(top);
    tubes.push(top);

    const bot = mesh(new THREE.CylinderGeometry(h.tubeR, h.tubeR, h.tubeLen, 10), mats.heaterGlow, { castShadow: false });
    bot.rotation.x = Math.PI / 2;
    bot.position.set(x, botY, 0);
    bot.name = '下红外加热管';
    g.add(bot);
    tubes.push(bot);
  }

  // 指针式温度计(龙门顶梁东端,表盘朝 +Z 正前方):表盘 + 红指针(随温度偏转)
  const r = VACPRESS.rig;
  const dial = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 20), mats.dial, { castShadow: false });
  dial.rotation.x = Math.PI / 2; // 轴沿 Z,圆面朝 ±Z
  dial.position.set(r.postX - 0.1, r.postH + 0.12, r.postZ + 0.08);
  dial.name = '温度计表盘';
  g.add(dial);
  // 指针(细条,绕 Z 轴在表盘面内偏转,初始指向 0℃)
  const needle = mesh(new THREE.BoxGeometry(0.005, 0.07, 0.006), mats.needle, { castShadow: false });
  needle.position.set(r.postX - 0.1, r.postH + 0.12 + 0.035, r.postZ + 0.08 + 0.02);
  needle.name = '温度计指针';
  g.add(needle);

  group.add(g);
  return { group: g, tubes, dial, needle };
}

// ---------- 入口:构建真空辊压机 ----------
export function createVacuumPress(scene) {
  const d = VACPRESS;
  const root = new THREE.Group();
  root.name = '真空辊压机';
  const mats = createMaterials();

  addFrame(root, mats);
  addPlaten(root, mats);
  const wk = addGlass(root, mats); // 夹层单元工件(返回组)
  addBag(root, mats);
  addRig(root, mats);
  const { rig, roller, heatRings } = addRoller(root, mats);
  addPressAdjust(rig, mats); // 第 13 轮:压辊端轴承座/端盖 + 压紧调节机构(随压辊架升降/往复)
  addPump(root, mats);
  addCabinet(root, mats);
  const heater = addHeater(root, mats); // T-150 压辊加热段(红外石英管 ×3 区 + 温度计)

  // 压辊架基准位(龙门内,台面上方)
  rig.position.set(0, d.roller.baseY, 0);

  // S3 建模真实性:操作侧附件(真实真空辊压机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 VACPRESS.operator;北侧为电控柜/压辊加热段)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '真空辊压机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '真空辊压机', ...oc });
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
      rollerRig: rig, // 压辊架(升降 + 沿 X 往复滚压)
      roller, // 压辊(自转)
      workpiece: wk, // 夹层单元工件组(T-041 显隐接管)
      // T-150 压辊加热段关节(供主循环按 vacpressHeaterState 驱动炽热辉光 + 温度指针)
      heaterGroup: heater.group, // 加热段组(场景树命名节点)
      heaterTubes: heater.tubes, // 红外加热管 ×6(上/下各 3)
      heaterGlowMat: mats.heaterGlow, // 共享炽热材质(主循环改 emissiveIntensity)
      heaterNeedle: heater.needle, // 温度计指针(随温度偏转)
      heaterDial: heater.dial, // 温度计表盘
      // S3-④ 压辊端加热环共享炽热材质 + 环组(主循环按 vacpressHeaterState 驱动 emissiveIntensity)
      rollerHeatMat: mats.rollerHeat,
      rollerHeatRings: heatRings,
    },
  };
}
