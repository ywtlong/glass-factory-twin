// 铝框装配工位(T-015):中空玻璃铝间隔框人工装配
// 组成:① 装配台(不锈钢台面 + 围框梁 + 方管腿 + 可调地脚 + 下层搁板 + 台面橡胶垫 + L 形定位靠尺);
//      ② 台上铝间隔框工件(矩形铝条框:外条 + 内条夹空腔 + 四角角码);
//      ③ 立式铝框料架(台西侧:底座/立柱/槽位托梁+胶垫/防倾倒挡杆,槽内竖放成品铝框 ×3 待用);
//      ④ 装配工具车(台南东侧:脚轮 + 车架 + 顶板/下层板 + 推手;丁基胶枪卧于枪托,胶桶带盖置下层板);
//      ⑤ 待合片玻璃靠架(台东侧:底座 + 玻璃托梁/胶垫/挡边 + 9° 后倾靠背立杆/横梁/胶垫,竖靠 1 片待装配玻璃)。
// 去品牌化:参考行业主流中空线铝框装配工位形态(水平装配台 + 铝框料架 + 玻璃靠架),
//      不含品牌标识。铝框样式同时用于合片压合机(IGPRESS)/打胶机(GLUE)三层合片工件,
//      供 T-041 合片工艺动画复用。
// 第 20 轮(拟真度审计 2026-12-18)留证 → 重构:旧实现 33 个自有网格全部 `.name` 为空、坐标写死:
//   装配台:台面 2.6×0.08×1.8 直压「台架侧板」(0.06 厚 @ z ±0.87);4 条 0.1×0.72×0.1 支腿 @ (±1.05, z ±0.65)
//     顶 0.72 距台面底 0.84 悬空 0.12、与侧板 z 向错位 0.14(腿/板/面互不相连);无地脚/螺杆/下层搁板/橡胶垫/定位靠尺;
//   铝间隔框:外条长短均满长(长 1.3/短 0.9 互压),与 4 角码在四角三层互穿;内条贴齐外条端部无空腔;
//   料架:立柱 ×2 @ x ±0.45 插穿「竖放铝框」—— 旧框为 1.3×0.06×0.9 横置薄片(非矩形框),3 片仅沿 x 相错 0.2 却各长 1.3
//     (互穿 1.1 m),心高 0.63 底 0.60 距底梁顶 0.08 悬空 0.52;无脚垫/槽位托梁/胶垫/挡杆,立柱直接落地;
//   工具架:0.05×0.5 立柱顶 0.5 距台板底 0.505 悬空 0.005;胶枪筒 r 0.035 底 0.545 距台板顶 0.535 悬空 0.01,
//     无托架/手柄/扳机/推杆;胶桶 r 0.1 直接落地无盖;
//   待合片玻璃:1.3×1.2 薄片竖立、底面 y 0.10 距垫块顶 0.06 悬空 0.04,仅绕 Y 转 −0.18(无后倾),
//     无靠架/靠背/底托/挡边 —— 且 x 0.9~2.2 与装配台(x ≤1.3)在 z 0 处互穿台面。
// 关节:无(人工装配工位,静态展示)。
import * as THREE from 'three';
import { SPACER } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

const D2R = Math.PI / 180;

// ---------- 标准网格:统一投射/接收阴影 + 强制命名 ----------
function mk(parent, name, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// 水平轴圆柱(X 向轴:默认 Y 轴绕 Z 转 90°)
function cylX(r, len, seg = 12, r2 = r) {
  return new THREE.CylinderGeometry(r2, r, len, seg).rotateZ(Math.PI / 2);
}
// 沿 Z 轴圆柱:绕 X 转 90°
function cylZ(r, len, seg = 12) {
  return new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
}

// ---------- 材质 ----------
function createMaterials(cfg = SPACER) {
  if (!cfg || !cfg.table) cfg = SPACER;
  const d = cfg;
  return {
    top: new THREE.MeshStandardMaterial({ color: d.table.top, metalness: 0.85, roughness: 0.25 }),
    body: new THREE.MeshStandardMaterial({ color: d.table.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.table.leg, metalness: 0.6, roughness: 0.45 }),
    alu: new THREE.MeshStandardMaterial({ color: d.frame.color, metalness: 0.9, roughness: 0.3 }),
    corner: new THREE.MeshStandardMaterial({ color: d.frame.corner, metalness: 0.75, roughness: 0.3 }),
    rack: new THREE.MeshStandardMaterial({ color: d.rack.color, metalness: 0.6, roughness: 0.45 }),
    tools: new THREE.MeshStandardMaterial({ color: d.tools.color, metalness: 0.5, roughness: 0.5 }),
    gun: new THREE.MeshStandardMaterial({ color: 0xc8d2dc, metalness: 0.6, roughness: 0.4 }),
    drum: new THREE.MeshStandardMaterial({ color: 0x5b6570, metalness: 0.4, roughness: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1c2229, metalness: 0.05, roughness: 0.92 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.35 }),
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

// ---------- 布局纯函数(局部原点 = 工位落点中心;+X 沿产线向东,+Z 南) ----------
// 第 20 轮(拟真度审计 2026-12-18):台腿→围框→台面零间隙,料架槽位托梁+胶垫+挡杆,工具车脚轮,玻璃靠架 9° 后倾。
export function spacerLayout(cfg = SPACER) {
  if (!cfg || !cfg.table) cfg = SPACER; // 缺配置兜底(默认参数只对 undefined 生效)
  const t = cfg.table, f = cfg.frame, r = cfg.rack, tl = cfg.tools, gl = cfg.glass;

  // ---- ① 装配台 ----
  const legX = t.len / 2 - t.legInsetX;
  const legZ = t.wid / 2 - t.legInsetZ;
  const padY = t.foot.padH / 2;
  const stemY = t.foot.padH + t.foot.stemH / 2;
  const stemTop = t.foot.padH + t.foot.stemH;
  const legBottom = t.foot.legBottom;
  const railTopY = t.topY - t.topT;
  const upperRailY = railTopY - t.railH / 2;
  const legTop = railTopY - t.railH;
  const legH = legTop - legBottom;
  const legY = legBottom + legH / 2;
  const upperLongLen = 2 * legX;
  const upperEndLen = 2 * legZ;
  const lowerRailY = t.lowerRailY;
  const shelfY = t.shelfY;
  const shelfW = t.len - 2 * t.shelfInset;
  const shelfD = t.wid - 2 * t.shelfInset;
  const matY = t.topY + t.mat.t / 2;
  const matTop = t.topY + t.mat.t;
  const frameY = matTop + f.h / 2;
  const stopZ = -(f.wid / 2 + t.stop.gap + t.stop.t / 2);
  const stopX = -(f.len / 2 + t.stop.gap + t.stop.t / 2);
  const stopY = t.topY + t.stop.h / 2;
  const plateX = t.plate.x;
  const plateY = upperRailY;
  const plateZ = legZ + t.railT / 2 + t.plate.t / 2;

  // ---- ② 铝框料架 ----
  const rFootX = r.w / 2 - r.baseRail.xInset;
  const rFootZ = r.d / 2 - r.baseCross.zInset;
  const rFootY = r.foot.h / 2;
  const rBaseRailY = r.foot.h + r.baseRail.h / 2;
  const rBaseRailLen = r.d;
  const rBaseCrossY = r.foot.h + r.baseCross.h / 2;
  const rBaseCrossTop = r.foot.h + r.baseCross.h;
  const rBaseCrossLen = 2 * rFootX - r.baseCross.w;
  const rPostX = rFootX;
  const rPostY = r.post.y0 + r.post.h / 2;
  const rPostTop = r.post.y0 + r.post.h;
  const rTopBeamY = r.h - r.topBeam.h / 2;
  const rTopBeamLen = 2 * rPostX + r.post.w;
  const rSlotXs = [];
  for (let i = 0; i < r.count; i++) {
    rSlotXs.push((i - (r.count - 1) / 2) * r.slot.pitch);
  }
  const rSlotLen = r.d - 2 * r.slot.dInset;
  const rSlotPadLen = r.d - 2 * r.slot.padDInset;
  const rSlotBeamY = rBaseCrossTop + r.slot.beamH / 2;
  const rSlotBeamTop = rBaseCrossTop + r.slot.beamH;
  const rPadY = rSlotBeamTop + r.slot.padT / 2;
  const rFrameBottom = rSlotBeamTop + r.slot.padT;
  const rFrameY = rFrameBottom + f.len / 2; // 竖放:框高 = f.len
  const rFrameTop = rFrameBottom + f.len;
  const rRetainerY = r.retainer.y;
  const rRetainerZ = r.d / 2 + r.retainer.zOut;
  const rArmLen = rRetainerZ;
  const rArmZ = rRetainerZ / 2;
  const rRetainerLen = 2 * rPostX + r.retainer.armT;
  const rackTopY = Math.max(rPostTop, rFrameTop);

  // ---- ③ 装配工具车 ----
  const ct = tl.cart, cs = tl.caster, hd = tl.handle, gd = tl.gun;
  const cartLegX = ct.w / 2 - ct.legInsetX;
  const cartLegZ = ct.d / 2 - ct.legInsetZ;
  const casterY = cs.r;
  const cartLegBottom = cs.legBottom;
  const cartLegTop = cartLegBottom + ct.legH;
  const cartLegY = cartLegBottom + ct.legH / 2;
  const cartTopY = cartLegTop + ct.topT;
  const cartBoardY = cartLegTop + ct.topT / 2;
  const cartShelfY = ct.shelfY;
  const cartShelfTop = ct.shelfY + ct.shelfT / 2;
  const handlePostY = hd.postY;
  const handleBarY = hd.barY;
  const cradleY = tl.cradle.y;
  const cradleTop = cradleY + tl.cradle.h / 2;
  const gunY = gd.y;
  const drumBodyY = cartShelfTop + tl.drum.h / 2;
  const drumLidY = cartShelfTop + tl.drum.h + tl.drum.lidH / 2;
  const cartTopMaxY = Math.max(handleBarY + hd.r, gunY + gd.barrelR, drumLidY + tl.drum.lidH / 2);

  // ---- ④ 待合片玻璃靠架 ----
  const gr = gl.rack;
  const gAngle = gr.deg * D2R;
  const gCos = Math.cos(gAngle), gSin = Math.sin(gAngle);
  const gBaseRailY = gr.baseH / 2;
  const gBaseRailZ0 = gr.baseRailZ - gr.baseRailLen / 2;
  const gBaseRailZ1 = gr.baseRailZ + gr.baseRailLen / 2;
  const gBeamY = gr.baseH + gr.beamH / 2;
  const gBeamTop = gr.baseH + gr.beamH;
  const gPadY = gBeamTop + gr.padT / 2;
  const gPadTop = gBeamTop + gr.padT;
  const gUprightBottomY = gr.crossH;
  const gUprightBottomZ = gr.uprightZ;
  const gUprightY = gUprightBottomY + (gr.uprightLen / 2) * gCos;
  const gUprightZ = gUprightBottomZ + (gr.uprightLen / 2) * gSin;
  const gUprightTopY = gUprightBottomY + gr.uprightLen * gCos;
  const gUprightTopZ = gUprightBottomZ + gr.uprightLen * gSin;
  const gCrossYs = gr.crossS.map((s) => gUprightBottomY + s * gCos);
  const gCrossZs = gr.crossS.map((s) => gUprightBottomZ + s * gSin);
  const gPadOff = gr.crossBarD / 2 + gr.pad2T / 2;
  const gPadYs = gr.crossS.map((s) => gUprightBottomY + s * gCos + gPadOff * gSin);
  const gPadZs = gr.crossS.map((s) => gUprightBottomZ + s * gSin - gPadOff * gCos);
  const gGlassOff = gr.crossBarD / 2 + gr.pad2T + gl.t / 2; // 立杆中心线 → 玻璃中面
  const gS0 = (gPadTop - gUprightBottomY - gGlassOff * gSin) / gCos;
  const gGlassBottomZ = gUprightBottomZ + gS0 * gSin - gGlassOff * gCos;
  const gGlassCenterY = gPadTop + (gl.h / 2) * gCos;
  const gGlassCenterZ = gGlassBottomZ + (gl.h / 2) * gSin;
  const gGlassTopY = gPadTop + gl.h * gCos;
  const gGlassTopZ = gGlassBottomZ + gl.h * gSin;
  const gLipY = gPadTop + gr.lipH / 2;
  const gLipZ = gGlassBottomZ - gl.t / 2 - gr.lipT / 2;
  const gTopY = Math.max(gUprightTopY, gGlassTopY, gLipY + gr.lipH / 2);

  return {
    // 装配台
    legX, legZ, padY, stemY, stemTop, legBottom, legH, legY, legTop, upperRailY, railTopY,
    upperLongLen, upperEndLen, lowerRailY, shelfY, shelfW, shelfD, matY, matTop, frameY,
    stopX, stopZ, stopY, plateX, plateY, plateZ, tableTopY: t.topY,
    // 料架
    rFootX, rFootZ, rFootY, rBaseRailY, rBaseRailLen, rBaseCrossY, rBaseCrossTop, rBaseCrossLen,
    rPostX, rPostY, rPostTop, rTopBeamY, rTopBeamLen, rSlotXs, rSlotLen, rSlotPadLen,
    rSlotBeamY, rSlotBeamTop, rPadY, rFrameBottom, rFrameY, rFrameTop,
    rRetainerY, rRetainerZ, rArmLen, rArmZ, rRetainerLen, rackTopY,
    // 工具车
    cartLegX, cartLegZ, casterY, cartLegBottom, cartLegTop, cartLegY, cartTopY, cartBoardY,
    cartShelfY, cartShelfTop, handlePostY, handleBarY, cradleY, cradleTop, gunY,
    drumBodyY, drumLidY, cartTopMaxY,
    // 玻璃靠架
    gAngle, gCos, gSin, gBaseRailY, gBaseRailZ0, gBaseRailZ1, gBeamY, gBeamTop, gPadY, gPadTop,
    gUprightBottomY, gUprightBottomZ, gUprightY, gUprightZ, gUprightTopY, gUprightTopZ,
    gCrossYs, gCrossZs, gPadYs, gPadZs, gGlassOff, gS0, gGlassBottomZ, gGlassCenterY, gGlassCenterZ,
    gGlassTopY, gGlassTopZ, gLipY, gLipZ, gTopY,
  };
}

// ---------- ② 铝间隔框(矩形铝条框:外条 + 内条夹空腔 + 四角角码) ----------
// 真实中空玻璃铝间隔框:铝合金型材弯折成矩形框,框内装分子筛干燥剂,
// 内外条之间为型材空腔;四角用角码/插角连接。本函数同时被
// 合片压合机(ig-press.js)/打胶机(glue-machine.js)用作三层合片工件的中间层(样式同款)。
export function addSpacerFrame(parent, mats, cfg, x, y, z, ry = 0) {
  const f = cfg;
  const g = new THREE.Group();
  g.name = '铝间隔框';
  const bar = f.bar; // 铝条截面宽
  const innerW = (f.innerW ?? 0.6) * bar; // 内条宽
  const innerInset = (f.innerInset ?? 1.7) * bar; // 内条心距外缘
  const halfL = f.len / 2;
  const halfW = f.wid / 2;
  const part = (name, w, h, d, px, py, pz, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.name = name;
    m.castShadow = false;
    m.receiveShadow = false;
    m.position.set(px, py, pz);
    g.add(m);
  };

  // 外条-长(沿 X,两端让出角码:len − 2·bar),z = ±(halfW − bar/2)
  for (const sz of [-1, 1]) {
    part('铝框外条-长', f.len - 2 * bar, f.h, bar, 0, 0, sz * (halfW - bar / 2), mats.alu);
  }
  // 外条-短(沿 Z,两端让出角码:wid − 2·bar),x = ±(halfL − bar/2)
  for (const sx of [-1, 1]) {
    part('铝框外条-短', bar, f.h, f.wid - 2 * bar, sx * (halfL - bar / 2), 0, 0, mats.alu);
  }
  // 内条-长(与外条夹型材空腔),z = ±(halfW − innerInset)
  for (const sz of [-1, 1]) {
    part('铝框内条-长', f.len - 2 * bar, f.h, innerW, 0, 0, sz * (halfW - innerInset), mats.alu);
  }
  // 内条-短,x = ±(halfL − innerInset)
  for (const sx of [-1, 1]) {
    part('铝框内条-短', innerW, f.h, f.wid - 2 * bar, sx * (halfL - innerInset), 0, 0, mats.alu);
  }
  // 四角角码(不锈钢小方块,连接长/短外条)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      part('铝框角码', bar, f.h, bar, sx * (halfL - bar / 2), 0, sz * (halfW - bar / 2), mats.corner);
    }
  }

  g.position.set(x, y, z);
  if (ry) g.rotation.y = ry;
  parent.add(g);
  return g;
}

// ---------- ① 装配台 ----------
function addTable(root, mats, L, cfg) {
  const t = cfg.table;
  const g = new THREE.Group();
  g.name = '铝框装配台';

  // 不锈钢台面(顶面 = topY)
  mk(g, '台面板', new THREE.BoxGeometry(t.len, t.topT, t.wid), mats.top, 0, L.railTopY + t.topT / 2, 0);
  // 台面围框(上纵梁 ×2 沿 X / 端梁 ×2 沿 Z)
  for (const sz of [-1, 1]) {
    mk(g, '台架纵梁', new THREE.BoxGeometry(L.upperLongLen, t.railH, t.railT), mats.body, 0, L.upperRailY, sz * L.legZ);
  }
  for (const sx of [-1, 1]) {
    mk(g, '台架端梁', new THREE.BoxGeometry(t.railT, t.railH, L.upperEndLen), mats.body, sx * L.legX, L.upperRailY, 0);
  }
  // 下围框(搁板托梁)
  for (const sz of [-1, 1]) {
    mk(g, '台下纵梁', new THREE.BoxGeometry(L.upperLongLen, t.lowerRailH, t.lowerRailT), mats.body, 0, L.lowerRailY, sz * L.legZ);
  }
  for (const sx of [-1, 1]) {
    mk(g, '台下横梁', new THREE.BoxGeometry(t.lowerRailT, t.lowerRailH, L.upperEndLen), mats.body, sx * L.legX, L.lowerRailY, 0);
  }
  // 下层搁板
  mk(g, '下层搁板', new THREE.BoxGeometry(L.shelfW, t.shelfT, L.shelfD), mats.body, 0, L.shelfY, 0);
  // 台腿 ×4 + 可调地脚(胶垫 + 螺杆)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mk(g, '台腿', new THREE.BoxGeometry(t.legT, L.legH, t.legT), mats.leg, sx * L.legX, L.legY, sz * L.legZ);
      mk(g, '地脚垫', new THREE.CylinderGeometry(t.foot.padR, t.foot.padR, t.foot.padH, 14), mats.rubber, sx * L.legX, L.padY, sz * L.legZ);
      mk(g, '地脚螺杆', new THREE.CylinderGeometry(t.foot.stemR, t.foot.stemR, t.foot.stemH, 8), mats.corner, sx * L.legX, L.stemY, sz * L.legZ);
    }
  }
  // 台面橡胶垫(承托铝框,防刮伤)
  mk(g, '台面橡胶垫', new THREE.BoxGeometry(t.mat.w, t.mat.t, t.mat.d), mats.rubber, 0, L.matY, 0);
  // L 形定位靠尺(北侧长靠尺 + 西侧短靠尺,铝框贴靠定位)
  mk(g, '台面定位靠尺', new THREE.BoxGeometry(t.stop.longLen, t.stop.h, t.stop.t), mats.corner, 0, L.stopY, L.stopZ);
  mk(g, '台面定位靠尺', new THREE.BoxGeometry(t.stop.t, t.stop.h, t.stop.shortLen), mats.corner, L.stopX, L.stopY, 0);
  // 设备铭牌(南侧上纵梁外侧面)
  mk(g, '设备铭牌', new THREE.BoxGeometry(t.plate.w, t.plate.h, t.plate.t), mats.plate, L.plateX, L.plateY, L.plateZ);

  root.add(g);
}

// ---------- ③ 立式铝框料架(台西侧,竖放成品铝框 ×count) ----------
function addRack(root, mats, L, cfg) {
  const r = cfg.rack;
  const g = new THREE.Group();
  g.name = '铝框料架';

  // 脚垫 ×4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mk(g, '料架脚垫', new THREE.BoxGeometry(r.foot.w, r.foot.h, r.foot.w), mats.leg, sx * L.rFootX, L.rFootY, sz * L.rFootZ);
    }
  }
  // 底座纵梁 ×2(沿 Z)+ 底座横梁 ×2(沿 X)
  for (const sx of [-1, 1]) {
    mk(g, '料架底座纵梁', new THREE.BoxGeometry(r.baseRail.w, r.baseRail.h, L.rBaseRailLen), mats.rack, sx * L.rFootX, L.rBaseRailY, 0);
  }
  for (const sz of [-1, 1]) {
    mk(g, '料架底座横梁', new THREE.BoxGeometry(L.rBaseCrossLen, r.baseCross.h, r.baseCross.w), mats.rack, 0, L.rBaseCrossY, sz * L.rFootZ);
  }
  // 立柱 ×2 + 顶梁
  for (const sx of [-1, 1]) {
    mk(g, '料架立柱', new THREE.BoxGeometry(r.post.w, r.post.h, r.post.w), mats.rack, sx * L.rPostX, L.rPostY, 0);
  }
  mk(g, '料架顶梁', new THREE.BoxGeometry(L.rTopBeamLen, r.topBeam.h, r.topBeam.t), mats.rack, 0, L.rTopBeamY, 0);
  // 槽位底梁 + 橡胶托垫(每槽一道,沿 Z)
  for (const x of L.rSlotXs) {
    mk(g, '槽位底梁', new THREE.BoxGeometry(r.slot.beamW, r.slot.beamH, L.rSlotLen), mats.rack, x, L.rSlotBeamY, 0);
    mk(g, '槽位托垫', new THREE.BoxGeometry(r.slot.padW, r.slot.padT, L.rSlotPadLen), mats.rubber, x, L.rPadY, 0);
  }
  // 防倾倒挡杆(前侧 z = d/2 + zOut)+ 支臂 ×2
  for (const sx of [-1, 1]) {
    mk(g, '挡杆支臂', new THREE.BoxGeometry(r.retainer.armT, r.retainer.armH, L.rArmLen), mats.rack, sx * L.rPostX, L.rRetainerY, L.rArmZ);
  }
  mk(g, '料架挡杆', cylX(r.retainer.r, L.rRetainerLen, 10), mats.corner, 0, L.rRetainerY, L.rRetainerZ);
  // 竖放成品铝框 ×count(矩形框体,绕 Z 转 90°:框长沿 Y、框宽沿 Z)
  for (const x of L.rSlotXs) {
    const fg = addSpacerFrame(g, mats, cfg.frame, x, L.rFrameY, 0);
    fg.name = '成品铝框';
    fg.rotation.z = Math.PI / 2;
  }

  g.position.set(r.x, 0, r.z);
  root.add(g);
}

// ---------- ④ 装配工具车(台南东侧:丁基胶枪卧于枪托 + 胶桶带盖置下层板) ----------
function addTools(root, mats, L, cfg) {
  const tl = cfg.tools;
  const ct = tl.cart, cs = tl.caster, hd = tl.handle, cr = tl.cradle, gd = tl.gun, dr = tl.drum;
  const g = new THREE.Group();
  g.name = '装配工具车';

  // 脚轮 ×4(轮 + 叉板)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mk(g, '脚轮', cylX(cs.r, cs.t, 14), mats.rubber, sx * L.cartLegX, L.casterY, sz * L.cartLegZ);
      mk(g, '脚轮叉', new THREE.BoxGeometry(cs.forkW, cs.forkH, cs.forkD), mats.tools, sx * L.cartLegX, cs.forkY, sz * L.cartLegZ);
    }
  }
  // 车架立腿 ×4 + 顶板 + 下层板
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mk(g, '工具车立腿', new THREE.BoxGeometry(ct.legT, ct.legH, ct.legT), mats.tools, sx * L.cartLegX, L.cartLegY, sz * L.cartLegZ);
    }
  }
  mk(g, '工具车顶板', new THREE.BoxGeometry(ct.w, ct.topT, ct.d), mats.tools, 0, L.cartBoardY, 0);
  mk(g, '工具车下层板', new THREE.BoxGeometry(ct.shelfW, ct.shelfT, ct.shelfD), mats.tools, 0, L.cartShelfY, 0);
  // 推手(立杆 ×2 + 横杆)
  for (const sz of [-1, 1]) {
    mk(g, '推手立杆', new THREE.BoxGeometry(0.018, hd.postH, 0.018), mats.tools, hd.x, L.handlePostY, sz * L.cartLegZ);
  }
  mk(g, '推手横杆', cylZ(hd.r, hd.barLen, 10), mats.tools, hd.x, L.handleBarY, 0);
  // 胶枪托 ×2(顶板)
  for (const cx of cr.xs) {
    mk(g, '胶枪托', new THREE.BoxGeometry(cr.w, cr.h, cr.d), mats.tools, cx, L.cradleY, 0);
  }
  // 手动丁基胶枪(枪筒/枪嘴/推杆/手柄/扳机)
  mk(g, '丁基胶枪筒', cylX(gd.barrelR, gd.barrelLen, 14), mats.gun, 0, L.gunY, 0);
  // 枪嘴:半径大端接枪筒、小端为出胶口(+X)
  mk(g, '丁基胶枪嘴', new THREE.CylinderGeometry(gd.nozzleTipR, gd.nozzleR, gd.nozzleLen, 10).rotateZ(-Math.PI / 2), mats.gun, gd.nozzleX, L.gunY, 0);
  mk(g, '丁基胶枪推杆', cylX(gd.rodR, gd.rodLen, 8), mats.gun, gd.rodX, L.gunY, 0);
  const handle = mk(g, '丁基胶枪手柄', new THREE.BoxGeometry(gd.handleW, gd.handleH, gd.handleD), mats.gun, gd.handleX, gd.handleY, 0);
  handle.rotation.z = gd.handleTilt;
  const trigger = mk(g, '丁基胶枪扳机', new THREE.BoxGeometry(gd.triggerW, gd.triggerH, gd.triggerD), mats.gun, gd.triggerX, gd.triggerY, 0);
  trigger.rotation.z = gd.handleTilt;
  // 丁基胶桶 + 盖(下层板)
  mk(g, '丁基胶桶', new THREE.CylinderGeometry(dr.r, dr.r, dr.h, 16), mats.drum, 0, L.drumBodyY, 0);
  mk(g, '丁基胶桶盖', new THREE.CylinderGeometry(dr.lidR, dr.lidR, dr.lidH, 16), mats.drum, 0, L.drumLidY, 0);

  g.position.set(tl.x, 0, tl.z);
  root.add(g);
}

// ---------- ⑤ 待合片玻璃靠架(台东侧,绕 Y 转 90°:玻璃面沿 Z,进深沿 X) ----------
function addGlassRack(root, mats, L, cfg) {
  const gl = cfg.glass;
  const gr = gl.rack;
  const g = new THREE.Group();
  g.name = '待合片玻璃靠架';

  // 底座纵梁 ×2(沿 Z)+ 底座横梁 ×2(沿 X)
  for (const sx of [-1, 1]) {
    mk(g, '靠架底座纵梁', new THREE.BoxGeometry(gr.baseW, gr.baseH, gr.baseRailLen), mats.rack, sx * gr.baseX, L.gBaseRailY, gr.baseRailZ);
  }
  for (const cz of gr.crossZs) {
    mk(g, '靠架底座横梁', new THREE.BoxGeometry(gr.crossLen, gr.crossH, gr.baseW), mats.rack, 0, gr.crossH / 2, cz);
  }
  // 玻璃托梁 + 橡胶托垫(顶 = 玻璃底)
  mk(g, '玻璃托梁', new THREE.BoxGeometry(gr.crossLen, gr.beamH, gr.beamD), mats.rack, 0, L.gBeamY, gr.beamZ);
  mk(g, '托梁胶垫', new THREE.BoxGeometry(gr.padLen, gr.padT, gr.padD), mats.rubber, 0, L.gPadY, gr.beamZ);
  // 底部挡边(防玻璃前滑)
  mk(g, '玻璃底部挡边', new THREE.BoxGeometry(gr.lipLen, gr.lipH, gr.lipT), mats.corner, 0, L.gLipY, L.gLipZ);
  // 靠背立杆 ×2(后倾 deg°)
  for (const sx of [-1, 1]) {
    const m = mk(g, '靠背立杆', new THREE.BoxGeometry(gr.uprightW, gr.uprightLen, gr.uprightW), mats.rack, sx * gr.baseX, L.gUprightY, L.gUprightZ);
    m.rotation.x = L.gAngle;
  }
  // 靠背横梁 ×2 + 靠背胶垫 ×2(横梁前脸)
  for (let i = 0; i < gr.crossS.length; i++) {
    const cb = mk(g, '靠背横梁', new THREE.BoxGeometry(gr.crossBarLen, gr.crossBarH, gr.crossBarD), mats.rack, 0, L.gCrossYs[i], L.gCrossZs[i]);
    cb.rotation.x = L.gAngle;
    const pd = mk(g, '靠背胶垫', new THREE.BoxGeometry(gr.pad2Len, gr.pad2H, gr.pad2T), mats.rubber, 0, L.gPadYs[i], L.gPadZs[i]);
    pd.rotation.x = L.gAngle;
  }
  // 待合片玻璃(后倾 deg° 靠于胶垫,底边落托梁胶垫、前缘贴挡边)
  const sheet = mk(g, '待合片玻璃', new THREE.BoxGeometry(gl.len, gl.h, gl.t), mats.glass, 0, L.gGlassCenterY, L.gGlassCenterZ);
  sheet.rotation.x = L.gAngle;
  sheet.castShadow = true;

  g.position.set(gl.x, 0, 0);
  g.rotation.y = Math.PI / 2;
  root.add(g);
}

// ---------- 入口:构建铝框装配工位 ----------
export function createSpacerStation(scene, cfg = SPACER) {
  if (!cfg || !cfg.table) cfg = SPACER;
  const L = spacerLayout(cfg);
  const root = new THREE.Group();
  root.name = '铝框装配工位';
  const mats = createMaterials(cfg);

  addTable(root, mats, L, cfg);
  addSpacerFrame(root, mats, cfg.frame, 0, L.frameY, 0); // 台上铝框工件
  addRack(root, mats, L, cfg);
  addTools(root, mats, L, cfg);
  addGlassRack(root, mats, L, cfg);

  // S3 建模真实性:操作侧附件(真实铝框装配工位 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台体南侧(相对坐标,见 SPACER.operator)
  if (cfg.operator && cfg.operator.enabled !== false) {
    const oc = cfg.operator;
    const console1 = createOperatorConsole({ label: '铝框装配工位', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '铝框装配工位', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(cfg.pos.x, 0, cfg.pos.z);
  if (cfg.pos.ry) root.rotation.y = cfg.pos.ry;

  scene.add(root);
  return {
    root,
    joints: {}, // 人工装配工位:无运动关节(T-041 合片动画将复用 addSpacerFrame)
  };
}
