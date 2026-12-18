// 立式理片笼 / 分隔贮存架(Harp Rack,T-108 · 真实性提升 P1-1)
// 定位:切割掰片后、过桥前的"玻璃图书馆"式理片缓存区(依据 R1 恒玻嘉昱"66 原片架如
//      玻璃图书馆"、R9 Glass Harp Rack:钢/铝框架 + PVC 包覆斜杆分隔每片玻璃 + 尼龙滚轮
//      底托 + 脚踏锁定 + 编号槽位用于 IGU 内外片配对)。真实深加工厂切后必有理片笼
//      暂存分拣,再经桥送下道工序——与 T-107 过桥串联成完整物流骨架。
// 设计:
//  ① 钢结构:两侧立柱 + 底/顶横梁,去品牌化工业蓝灰(与过桥同色系);
//  ② PVC 包覆斜杆分隔(每片独立槽):cols+1 根斜杆沿宽度轴均布,整体后倾 tilt°;
//  ③ 尼龙滚轮底托:每槽位底部一小段滚轮(演示级,静态);
//  ④ 脚踏锁定:底前缘一踏板(演示级静态);
//  ⑤ 占位玻璃:glassCount 片竖直玻璃斜置槽中(演示级少量,表现"已理片");
//  ⑥ update(dt):占位玻璃中"活动片"轻微升降(模拟上下片,确定性、无 NaN)。
// 真实性(【真实度 A】):R9 厂商规格 + R1/R4 理片系统。演示级说明见设备铭牌/帮助浮层。
//
// ============================ 第 17 轮(拟真度审计 2026-12-18) ============================
// 对照真实 Harp Rack(钢制方管框架 + 万向脚轮 + 斜置 PVC 包覆钢管分隔 + 尼龙滚轮底托 +
// 脚踏制动 + 槽位编号牌)逐项核查,旧实现问题:
//   ① 底架:W+0.2 × 0.12 × 0.9 的实心基座板铺满整个占地(0.9 m 深实心块),无底纵梁/横梁/脚轮,
//      立柱仅 2 根且同落在 z=0(前后无支撑),顶框只有 1 根 z=0 的 W×0.1 横梁;
//   ② 分隔杆:0.04×H×0.92 的 BoxGeometry「斜杆」实为 0.92 m 深整片隔板,把每个槽位从底到顶
//      封死(玻璃根本放不进);且所有斜杆/玻璃的倾角中心 z=midZ,与 z=0 的顶框脱开 0.28 m;
//   ③ 滚轮:每槽 1 只 r 0.04 滚轮 @ y 0.16(顶 0.20),而占位玻璃底 y 0.275 ⇒ 玻璃悬空 0.075 m
//      「够不到滚轮」,且滚轮无轮轴/无支架;
//   ④ 脚踏:0.18×0.06×0.28 方块 @ y 0.10(底 0.07)悬空、无踏板座/踏板臂/拉索/脚轮制动;
//   ⑤ 全部构件无命名(仅 root 有名),无槽位编号牌/设备铭牌/轮轴/支架。
// 本轮重构:配置 `HARP` 承载结构尺寸(脚轮/底架/立柱/顶框/滚轮/斜杆/玻璃/脚踏制动/牌),
//   导出纯函数 `harpLayout(cfg, C = HARP)` 派生全部坐标(守卫独立 oracle + 构造输入变异);
//   每座理片笼由 HARP_RACKS[i] 的 cols/slotPitch/slotH/slotD/tilt/glassCount/配色驱动:
//   - 4 只万向脚轮(轮 φ0.12 + 叉板 ×2 + 叉顶板 + 转盘,总高 0.15 = 底架纵梁底);
//   - 底架纵梁 ×2(沿 Z 80×100,前后各挑出脚轮 0.06)+ 底架横梁 ×2(z=±0.42·slotD)+ 滚轮托梁 ×1;
//   - 钢架立柱 ×4(80×80,底 0.25 纵梁顶 → 顶 0.25+slotH)+ 顶部横梁 ×2 + 顶部纵梁 ×2(80×80);
//   - 斜置分隔杆 ×(cols+1)(PVC 包覆钢管 φ30,底落滚轮托梁、顶抵顶框后横梁,倾角 tilt);
//   - 尼龙滚轮 ×cols(φ70 轴沿 X @ 轮顶 = 玻璃底缘接触线)+ 滚轮轴 ×cols + 滚轮支架 ×2/槽;
//   - 占位玻璃:底面落滚轮顶(零间隙)、背面靠分隔杆(法向偏移 t/2 + rodR),倾斜 tilt;
//   - 脚踏锁定:踏板座 + 踏板轴 + 脚踏板臂 + 脚踏板(近地 0.03)+ 脚轮制动臂 ×2 + 制动拉索;
//   - 槽位编号牌 ×cols + 设备铭牌。
import * as THREE from 'three';
import { glassMaterial } from '../materials.js';
import { HARP } from '../../config/equipment-config.js';

const DEG = Math.PI / 180;

// ---------- 布局纯函数:由 HARP_RACKS[i] + HARP 派生全部构件坐标(不创建任何对象) ----------
export function harpLayout(cfg, C = HARP) {
  const cols = cfg.cols ?? 6;
  const slotPitch = cfg.slotPitch ?? 0.5;
  const slotH = cfg.slotH ?? 1.9;
  const slotD = cfg.slotD ?? 1.0;
  const tilt = (cfg.tilt ?? 8) * DEG;
  const sn = Math.sin(tilt);
  const cs = Math.cos(tilt);
  const W = cols * slotPitch;                    // 架宽(槽位区)
  const GH = slotH * C.glass.hRatio;             // 占位玻璃高
  const GW = slotPitch * C.glass.wRatio;         // 占位玻璃宽
  const GT = C.glass.t;

  // 底架 / 脚轮
  const casterH = C.caster.h;
  const railTop = casterH + C.base.railH;        // 0.25 = 纵梁顶
  const postX = W / 2 + C.post.off;              // 柱心 x
  const zB = -slotD * C.base.depthRatio;         // 后柱 z
  const zF = slotD * C.base.depthRatio;          // 前柱 z
  const railLen = (zF - zB) + 2 * C.base.over;   // 0.96
  const tieLen = 2 * (postX - C.base.railW / 2); // 两纵梁内面净距
  const tieY = railTop - C.base.tieH / 2;        // 横梁顶 = 纵梁顶

  // 脚轮竖向分解(caster.h 由下至上:叉板下段 + 叉板 + 叉顶板 + 转盘)
  const casterTopZone = C.caster.swivelH + C.caster.plateT;
  const forkTopY = casterH - casterTopZone;      // 叉板顶 0.11
  const forkY = forkTopY - C.caster.forkH / 2;   // 叉板心 0.0725
  const forkPlateY = casterH - C.caster.swivelH - C.caster.plateT / 2; // 叉顶板心 0.116
  const swivelY = casterH - C.caster.swivelH / 2;                  // 转盘心 0.136
  const wheelY = C.caster.wheelR;                // 轮心 = 轮半径(轮底着地)
  const casters = [
    { x: postX, z: zF, front: true }, { x: -postX, z: zF, front: true },
    { x: postX, z: zB, front: false }, { x: -postX, z: zB, front: false },
  ];

  // 立柱 / 顶框
  const postTopY = railTop + slotH;              // 2.15
  const postH = slotH;
  const postY = railTop + postH / 2;
  const topBeamY = postTopY - C.top.beam / 2;    // 2.11
  const topXLen = 2 * postX + C.post.w;          // 3.20
  const topZLen = (zF - zB) - C.top.beam;        // 0.76

  // 滚轮(每槽 1 只,轴沿 X)
  const rollerLen = slotPitch * C.roller.lenRatio;
  const rollerY = railTop + C.roller.lift;       // 0.30
  const rollerTop = rollerY + C.roller.r;        // 0.335 = 玻璃底缘接触线
  const rollerXs = Array.from({ length: cols }, (_, i) => -W / 2 + slotPitch * (i + 0.5));
  const brkOff = rollerLen / 2 + C.roller.brkW / 2;
  const brkY = railTop + C.roller.brkH / 2;      // 支架底 = 托梁顶
  const axleLen = rollerLen + 2 * C.roller.axleOver;

  // 斜置分隔杆(倾角 tilt,底落滚轮托梁、顶抵顶框后横梁)
  const rodR = C.rod.r;
  const rodBottomY = railTop + rodR;             // 杆底 = 托梁顶 + r
  const rodTopY = postTopY - C.rod.topGap;       // 杆顶 2.13(顶框后梁高 2.07~2.15 内)
  const rodTopZ = zB + C.top.beam / 2 + rodR;    // 杆顶贴后横梁前面
  const rodLen = (rodTopY - rodBottomY) / cs;
  const rodBottomZ = rodTopZ + rodLen * sn; // 杆底在杆顶前方(+Z)
  const rodY = (rodBottomY + rodTopY) / 2;
  const rodZ = (rodBottomZ + rodTopZ) / 2;
  const rodXs = Array.from({ length: cols + 1 }, (_, i) => -W / 2 + i * slotPitch);

  // 占位玻璃(底面轮顶接触、背面靠杆:法向偏移 off = t/2 + rodR)
  const off = GT / 2 + rodR;
  const glassBottomY = rollerTop + (GT / 2) * sn; // 底缘中心(补偿厚度倾角,最低角 = 轮顶)
  const sB = (glassBottomY - rodBottomY - off * sn) / cs; // 玻璃底缘在杆上的参数位置
  const glassBottomZ = rodBottomZ - sB * sn + off * cs;
  const rollerZ = glassBottomZ;                    // 滚轮 z = 玻璃底缘 z(接触线正下方)
  const glassY = glassBottomY + (GH / 2) * cs;
  const glassZ = glassBottomZ - (GH / 2) * sn;
  const glassLowestY = glassY - ((GH / 2) * cs + (GT / 2) * sn);
  const glassTopY = glassY + ((GH / 2) * cs + (GT / 2) * sn);

  // 脚踏锁定
  const pedalX = W / 2 - C.pedal.x;
  const pivotZ = zF;
  const pivotY = railTop + C.pedal.brkH - C.pedal.axleR; // 0.30(踏板座内)
  const padMidY = C.pedal.padY + C.pedal.padH / 2;        // 0.0425
  const padCenterZ = pivotZ + C.pedal.reach;              // 0.64
  const armDY = padMidY - pivotY;
  const armDZ = padCenterZ - pivotZ;
  const armLen = Math.hypot(armDY, armDZ);
  const armTilt = -Math.asin(armDY / armLen);             // 绕 X:臂端向前下伸
  const armY = (pivotY + padMidY) / 2;
  const armZ = (pivotZ + padCenterZ) / 2;
  const brakeArmX = postX + C.pedal.brakeArmDX;
  const brakeArmTopY = C.pedal.brakeArmY + C.pedal.brakeArmH / 2;
  const armMidY = pivotY + armDY * 0.45;
  const armMidZ = pivotZ + armDZ * 0.45;
  const cablePts = [
    [pedalX, armMidY, armMidZ],
    [pedalX + 0.14, armMidY - 0.05, armMidZ + 0.04],
    [postX + 0.09, 0.20, zF + 0.10],
    [brakeArmX, brakeArmTopY, zF],
  ];

  // 牌
  const tagY = topBeamY;
  const tagZ = zF + C.top.beam / 2 + C.slotTag.t / 2;
  const plateY = tieY;
  const plateZ = zF + C.base.tieW / 2 + C.plate.t / 2;

  return {
    cols, slotPitch, slotH, slotD, tilt, sin: sn, cos: cs, W, GH, GW, GT, off,
    casterH, railTop, postX, zB, zF, railLen, tieLen, tieY, casters,
    forkTopY, forkY, forkPlateY, swivelY, wheelY, casterXOff: C.caster.wheelW / 2 + C.caster.forkT / 2,
    postTopY, postH, postY, topBeamY, topXLen, topZLen,
    rollerLen, rollerY, rollerTop, rollerXs, brkOff, brkY, axleLen, rollerZ,
    rodR, rodBottomY, rodTopY, rodTopZ, rodBottomZ, rodLen, rodY, rodZ, rodXs,
    glassBottomY, glassBottomZ, glassY, glassZ, glassLowestY, glassTopY,
    pedalX, pivotZ, pivotY, padMidY, padCenterZ, armLen, armTilt, armY, armZ,
    brakeArmX, brakeArmTopY, armMidY, armMidZ, cablePts,
    tagY, tagZ, plateY, plateZ,
  };
}

// 单座理片笼:cfg = { id, name, pos:{x,z,ry}, cols, slotPitch, slotH, slotD, tilt,
//                     frameColor, pvcColor, rollerColor, glassColor, glassCount }
export function createHarpRack(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'harp-rack';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const C = HARP;
  const L = harpLayout(cfg, C);

  const frameColor = cfg.frameColor ?? 0x4a5560;
  const pvcColor = cfg.pvcColor ?? 0x6fae8f;
  const rollerColor = cfg.rollerColor ?? 0x3a4250;

  const mat = {
    frame: new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.5, roughness: 0.55 }),
    pvc: new THREE.MeshStandardMaterial({ color: pvcColor, metalness: 0.1, roughness: 0.8 }),
    roller: new THREE.MeshStandardMaterial({ color: rollerColor, metalness: 0.4, roughness: 0.6 }),
    glass: glassMaterial({ color: cfg.glassColor ?? 0x9fc4dc, opacity: 0.45 }),
    foot: new THREE.MeshStandardMaterial({ color: C.pedalColor, metalness: 0.3, roughness: 0.6 }),
    cable: new THREE.MeshStandardMaterial({ color: C.cableColor, metalness: 0.3, roughness: 0.7 }),
    tag: new THREE.MeshStandardMaterial({ color: C.tagColor, metalness: 0.1, roughness: 0.85 }),
    plate: new THREE.MeshStandardMaterial({ color: C.plateColor, metalness: 0.6, roughness: 0.4 }),
  };

  const add = (geo, m, x, y, z, rx = 0, rz = 0) => {
    const g = new THREE.Mesh(geo, m);
    g.position.set(x, y, z);
    if (rx) g.rotation.x = rx;
    if (rz) g.rotation.z = rz;
    g.castShadow = true;
    g.receiveShadow = true;
    root.add(g);
    return g;
  };

  // ① 万向脚轮 ×4(轮体 + 叉板 ×2 + 叉顶板 + 转盘 + 轮轴)
  for (const ct of L.casters) {
    const wheel = add(new THREE.CylinderGeometry(C.caster.wheelR, C.caster.wheelR, C.caster.wheelW, 16), mat.roller, ct.x, L.wheelY, ct.z, 0, Math.PI / 2);
    wheel.name = '脚轮';
    for (const sx of [-1, 1]) {
      const fp = add(new THREE.BoxGeometry(C.caster.forkT, C.caster.forkH, C.caster.forkD), mat.frame, ct.x + sx * L.casterXOff, L.forkY, ct.z);
      fp.name = '脚轮叉板';
    }
    const pt = add(new THREE.BoxGeometry(C.caster.plateW, C.caster.plateT, C.caster.forkD), mat.frame, ct.x, L.forkPlateY, ct.z);
    pt.name = '脚轮顶板';
    const sw = add(new THREE.CylinderGeometry(C.caster.swivelR, C.caster.swivelR, C.caster.swivelH, 12), mat.frame, ct.x, L.swivelY, ct.z);
    sw.name = '脚轮转盘';
    const ax = add(new THREE.CylinderGeometry(C.caster.axleR, C.caster.axleR, C.caster.wheelW + 2 * C.caster.forkT + 0.02, 8), mat.plate, ct.x, L.wheelY, ct.z, 0, Math.PI / 2);
    ax.name = '脚轮轴';
  }

  // ② 底架:纵梁 ×2(沿 Z)+ 横梁 ×2(前后)+ 滚轮托梁 ×1
  for (const sx of [-1, 1]) {
    const rail = add(new THREE.BoxGeometry(C.base.railW, C.base.railH, L.railLen), mat.frame, sx * L.postX, L.casterH + C.base.railH / 2, 0);
    rail.name = '底架纵梁';
  }
  for (const z of [L.zB, L.zF]) {
    const tie = add(new THREE.BoxGeometry(L.tieLen, C.base.tieH, C.base.tieW), mat.frame, 0, L.tieY, z);
    tie.name = '底架横梁';
  }
  const rollerBeam = add(new THREE.BoxGeometry(L.tieLen, C.base.tieH, C.base.tieW), mat.frame, 0, L.tieY, L.rollerZ);
  rollerBeam.name = '滚轮托梁';

  // ③ 钢架立柱 ×4 + 顶部横梁 ×2 + 顶部纵梁 ×2
  for (const sx of [-1, 1]) {
    for (const z of [L.zB, L.zF]) {
      const post = add(new THREE.BoxGeometry(C.post.w, L.postH, C.post.w), mat.frame, sx * L.postX, L.postY, z);
      post.name = '钢架立柱';
    }
  }
  for (const z of [L.zB, L.zF]) {
    const tb = add(new THREE.BoxGeometry(L.topXLen, C.top.beam, C.top.beam), mat.frame, 0, L.topBeamY, z);
    tb.name = '顶部横梁';
  }
  for (const sx of [-1, 1]) {
    const ts = add(new THREE.BoxGeometry(C.top.beam, C.top.beam, L.topZLen), mat.frame, sx * L.postX, L.topBeamY, 0);
    ts.name = '顶部纵梁';
  }

  // ④ 斜置分隔杆 ×(cols+1):PVC 包覆钢管,底落滚轮托梁、顶抵顶框后横梁
  for (const x of L.rodXs) {
    const rod = add(new THREE.CylinderGeometry(C.rod.r, C.rod.r, L.rodLen, 10), mat.pvc, x, L.rodY, L.rodZ, -L.tilt);
    rod.name = '斜置分隔杆';
  }

  // ⑤ 尼龙滚轮 ×cols(轴沿 X)+ 滚轮轴 + 滚轮支架 ×2/槽
  for (const x of L.rollerXs) {
    const rl = add(new THREE.CylinderGeometry(C.roller.r, C.roller.r, L.rollerLen, 16), mat.roller, x, L.rollerY, L.rollerZ, 0, Math.PI / 2);
    rl.name = '尼龙滚轮';
    const ax = add(new THREE.CylinderGeometry(C.roller.axleR, C.roller.axleR, L.axleLen, 8), mat.plate, x, L.rollerY, L.rollerZ, 0, Math.PI / 2);
    ax.name = '滚轮轴';
    for (const sx of [-1, 1]) {
      const bk = add(new THREE.BoxGeometry(C.roller.brkW, C.roller.brkH, C.roller.brkD), mat.frame, x + sx * L.brkOff, L.brkY, L.rollerZ);
      bk.name = '滚轮支架';
    }
  }

  // ⑥ 占位玻璃:底面落滚轮顶、背面靠分隔杆,倾斜 tilt
  const holders = [];
  const gCount = cfg.glassCount ?? Math.min(L.cols, 4);
  for (let k = 0; k < gCount; k++) {
    const slot = Math.floor((k + 0.5) * (L.cols / gCount)) % L.cols; // 均匀分散占槽
    const x = -L.W / 2 + L.slotPitch * (slot + 0.5);
    const g = add(new THREE.BoxGeometry(L.GW, L.GH, L.GT), mat.glass, x, L.glassY, L.glassZ, -L.tilt);
    g.castShadow = false;
    g.name = '槽内玻璃';
    if (k === 0) holders.push(g); // 活动片(轻微升降)
  }

  // ⑦ 槽位编号牌 ×cols + 设备铭牌
  for (const x of L.rollerXs) {
    const tg = add(new THREE.BoxGeometry(C.slotTag.w, C.slotTag.h, C.slotTag.t), mat.tag, x, L.tagY, L.tagZ);
    tg.name = '槽位编号牌';
  }
  const plate = add(new THREE.BoxGeometry(C.plate.w, C.plate.h, C.plate.t), mat.plate, 0, L.plateY, L.plateZ);
  plate.name = '设备铭牌';

  // ⑧ 脚踏锁定:踏板座 + 踏板轴 + 踏板臂 + 踏板 + 脚轮制动臂 ×2(前轮)+ 制动拉索
  const mount = add(new THREE.BoxGeometry(C.pedal.brkW, C.pedal.brkH, C.pedal.brkD), mat.foot, L.pedalX, L.railTop + C.pedal.brkH / 2, L.pivotZ);
  mount.name = '踏板座';
  const pin = add(new THREE.CylinderGeometry(C.pedal.axleR, C.pedal.axleR, C.pedal.axleLen, 8), mat.plate, L.pedalX, L.pivotY, L.pivotZ, 0, Math.PI / 2);
  pin.name = '踏板轴';
  const arm = add(new THREE.BoxGeometry(C.pedal.armW, C.pedal.armH, L.armLen), mat.foot, L.pedalX, L.armY, L.armZ, L.armTilt);
  arm.name = '脚踏板臂';
  const pad = add(new THREE.BoxGeometry(C.pedal.padW, C.pedal.padH, C.pedal.padD), mat.foot, L.pedalX, L.padMidY, L.padCenterZ);
  pad.name = '脚踏板';
  for (const ct of L.casters) {
    if (!ct.front) continue;
    const ba = add(new THREE.BoxGeometry(C.pedal.brakeArmW, C.pedal.brakeArmH, C.pedal.brakeArmD), mat.frame,
      Math.sign(ct.x) * L.brakeArmX, C.pedal.brakeArmY, ct.z);
    ba.name = '脚轮制动臂';
  }
  const cableCurve = new THREE.CatmullRomCurve3(L.cablePts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, C.pedal.cableSeg, C.pedal.cableR, 6, false), mat.cable);
  cable.name = '制动拉索';
  cable.castShadow = true;
  root.add(cable);

  scene.add(root);

  let phase = 0;
  const baseY = L.glassY;
  return {
    root,
    update(dt) {
      phase += dt;
      if (holders.length) {
        // 活动片轻微升降(模拟上下片),确定性、无 NaN
        holders[0].position.y = baseY + Math.sin(phase * 0.6) * 0.04;
      }
    },
  };
}

// 批量实例化(供 main.js 调用):返回理片笼实例数组(各含 root/update)
export function createHarpRacks(scene, defs) {
  return defs.map((d) => createHarpRack(scene, d));
}
