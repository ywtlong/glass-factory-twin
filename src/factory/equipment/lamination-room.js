// 夹胶线合片室(T-017):洁净室围护 + 合片台 + PVB 胶片合片
// 组成:① 洁净室围护(型材立柱 + 玻璃幕墙,南墙移门开口,可透视内部);
//      ② 顶部 FFU 风机过滤机组(箱体在棚顶、叶轮在棚内下表面可视);
//      ③ 合片台(不锈钢台面,与各产线等高 topY=0.92;MP-08 台面定位刻线贴花
//         —— 玻璃对位基准线,合片定位输送机标配,溯源 docs/modeling-provenance.md);
//      ③b PVB 膜静电消除棒(MP-08:横杆 + 白瓷绝缘子 + 离子发射针尖,铺膜前
//         除静电,真实夹胶线标配,溯源 docs/modeling-provenance.md);
//      ④ 台上夹层单元工件(下玻璃 + PVB 胶片 + 上玻璃,静置待预压);
//      ⑤ PVB 胶膜铺摊机(T-104:龙门铺膜架 + 膜卷 ×3 悬于台面上方 +
//         电动放膜卷筒自转 + 切膜刀沿 X 往复(自动切割)+ 铺摊膜垂至台面);
//      ⑥ 门侧净化级别铭牌(万级洁净室,CanvasTexture 中文标识)。
// 方位:夹胶线工艺流向沿 X 向东;房间南墙(z=+halfW)面向 AGV 南主干道
//      (z=33),设移门开口,玻璃经 AGV 从南侧送入合片。
// 去品牌化:参考行业主流夹胶线合片洁净室(玻璃围护 + FFU 送风)形态,
//      不含品牌标识。
// 关节(供 T-041 夹胶工艺动画 / T-035 骨骼封装复用):
//      joints.ffus[4] FFU 风机叶轮旋转(洁净室顶部,棚内可视)、
//      joints.workpiece 台上夹层单元工件组(T-041 起由工位玻璃显隐接管)、
//      joints.rolls[3] PVB 膜卷自转(电动放膜/收膜,相邻反向防视觉同步)、
//      joints.knife 切膜刀沿 X 往复(自动切割,coovee"实现胶膜横向切割")、
//      joints.sheet 铺摊膜(下垂膜面微动,放膜送料示意)、
//      joints.trolley 剪式吊架行走框架(沿 X 电动行走,华彩"行走为电动")、
//      joints.scissor 剪式升降臂(交叉臂)、
//      joints.carrier 吸盘架(沿 Y 气动升降,低位吸片/放片)。
import * as THREE from 'three';
import { CLEANROOM } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 双道门节拍纯函数(T-139)----------
// 输入:t 时间(s,任意有限数)、cfg 来自 CLEANROOM.doors。
// 输出:{ phase 0..1 循环相位、openF 0..1 当前开门度、lampOn true=开门中/关门中;
//        slide: 0=全闭(门扇合拢),1=全开(门扇外推至 slideFrac) }。
// 三段:0..openF 缓启开门(0→1)、openF..(openF+holdF) 保持开门(1)、
//      (openF+holdF)..1 缓闭开门(1→0)。smoothstep 过渡。
// 非法/退化配置防御:duration/openF/holdF/closeF 非有限或 ≤0 → 回退默认;
//   slideFrac 非有限或 ≤0 → 1;任何输入不产生 NaN(与 T-093 breakCycle /
//   T-103 butylCycle / T-120 molCycle / T-126 bendCycle 同族,node 冒烟全测)。
export function doorCycle(t, cfg) {
  const c = cfg || {};
  const dur = Number.isFinite(c.cycleDur) && c.cycleDur > 0 ? c.cycleDur : 8.0;
  const openF = Number.isFinite(c.openF) && c.openF > 0 ? c.openF : 0.4;
  const holdF = Number.isFinite(c.holdF) && c.holdF > 0 ? c.holdF : 0.25;
  const closeF = Number.isFinite(c.closeF) && c.closeF > 0 ? c.closeF : 0.35;
  const slideFrac = Number.isFinite(c.slideFrac) && c.slideFrac > 0 ? Math.min(c.slideFrac, 1) : 0.92;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (((tt % dur) + dur) % dur) / dur; // 相位归一 0..1
  let open; // 0=全闭,1=全开
  if (ph < openF) {
    // 缓启:0→1,smoothstep
    const x = ph / openF;
    open = x * x * (3 - 2 * x);
  } else if (ph < openF + holdF) {
    open = 1; // 保持全开
  } else if (ph < 1) {
    // 缓闭:1→0,smoothstep
    const x = (ph - openF - holdF) / closeF;
    open = 1 - x * x * (3 - 2 * x);
  } else {
    open = 0;
  }
  // slide:门扇实际滑出量(0=合拢,slideFrac=最大外推位)
  const slide = +(open * slideFrac).toFixed(4);
  // 灯亮:开门段(0..openF) + 保持段(openF..openF+holdF) + 缓闭段(开→闭过渡)
  //   = 开门度>0 即亮(同步工人进出语义)
  const lampOn = open > 0.02;
  return { phase: +ph.toFixed(4), open: +open.toFixed(4), slide, lampOn };
}

// T-141 PVB 切膜刀五段节拍纯函数(压脚降下 → 保压 → 切刀降下 → 保压切割 → 抬起复位)
// 返回字段:
//   phase  0..1 周期相位
//   pressY 压脚 Y 位移(0=待命高位,>0 实际下压位移,m)
//   cutY   切刀组 Y 位移(0=待命高位,>0 实际下切位移,m)
//   heat   加热灯 0=待命低亮 / 1=切膜中明亮 / 2=抬起过渡(中等亮)
//   stage  'press' / 'holdPress' / 'cut' / 'holdCut' / 'release' / 'idle'
export function cutFilmCycle(t, cfg) {
  const c = cfg || {};
  const kn = c.knife || {};
  const dur = Number.isFinite(kn.cycleDur) && kn.cycleDur > 0 ? kn.cycleDur : 6.0;
  const cutTravel = Number.isFinite(kn.cutTravel) && kn.cutTravel > 0 ? kn.cutTravel : 0.18;
  const pressTravel = Number.isFinite(kn.pressTravel) && kn.pressTravel > 0 ? kn.pressTravel : 0.06;
  const seg = kn.cutCycle || {};
  const fPress = Number.isFinite(seg.press) && seg.press > 0 ? seg.press : 0.18;
  const fHoldP = Number.isFinite(seg.holdPress) && seg.holdPress >= 0 ? seg.holdPress : 0.08;
  const fCut = Number.isFinite(seg.cut) && seg.cut > 0 ? seg.cut : 0.42;
  const fHoldC = Number.isFinite(seg.holdCut) && seg.holdCut >= 0 ? seg.holdCut : 0.08;
  const fRel = Number.isFinite(seg.release) && seg.release > 0 ? seg.release : 0.24;
  // 五段归一比例(防退化配置 = 总和归 1,各段比例 = 原始比例 / 总和)
  const sum = fPress + fHoldP + fCut + fHoldC + fRel;
  const sPress = sum > 0 ? fPress / sum : 0.18;
  const sHoldP = sum > 0 ? fHoldP / sum : 0.08;
  const sCut = sum > 0 ? fCut / sum : 0.42;
  const sHoldC = sum > 0 ? fHoldC / sum : 0.08;
  // 切刀段起点
  const pCutStart = sPress + sHoldP;
  const pHoldCStart = pCutStart + sCut;
  const pRelStart = pHoldCStart + sHoldC;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (((tt % dur) + dur) % dur) / dur; // 相位归一 0..1
  let pressY = 0;
  let cutY = 0;
  let heat = 0;
  let stage = 'idle';
  if (ph < sPress) {
    // ① 压脚降下:smoothstep 0→pressTravel
    const x = ph / sPress;
    pressY = pressTravel * x * x * (3 - 2 * x);
    stage = 'press';
  } else if (ph < pCutStart) {
    // ② 保压:压脚贴紧膜
    pressY = pressTravel;
    stage = 'holdPress';
  } else if (ph < pHoldCStart) {
    // ③ 切刀降下:smoothstep 0→cutTravel
    const x = (ph - pCutStart) / sCut;
    pressY = pressTravel;
    cutY = cutTravel * x * x * (3 - 2 * x);
    heat = 1; // 切膜期明亮琥珀
    stage = 'cut';
  } else if (ph < pRelStart) {
    // ④ 保压切割:切刀压紧膜
    pressY = pressTravel;
    cutY = cutTravel;
    heat = 1;
    stage = 'holdCut';
  } else {
    // ⑤ 抬起复位:切刀与压脚同时 smoothstep 回 0
    const x = (ph - pRelStart) / (1 - pRelStart);
    const up = 1 - x * x * (3 - 2 * x);
    pressY = pressTravel * up;
    cutY = cutTravel * up;
    heat = x < 0.5 ? 1 : 0; // 前半亮、后半回低亮
    stage = 'release';
  }
  return {
    phase: +ph.toFixed(4),
    pressY: +pressY.toFixed(4),
    cutY: +cutY.toFixed(4),
    heat: heat ? 1 : 0,
    stage,
  };
}

// ---------- 材质 ----------
function createMaterials() {
  const d = CLEANROOM;
  return {
    glass: new THREE.MeshStandardMaterial({
      color: d.room.glassColor,
      transparent: true,
      opacity: d.room.glassOpacity,
      metalness: 0.15,
      roughness: 0.12,
      side: THREE.DoubleSide,
    }),
    frame: new THREE.MeshStandardMaterial({ color: d.room.frame, metalness: 0.6, roughness: 0.45 }),
    base: new THREE.MeshStandardMaterial({ color: d.room.base, metalness: 0.4, roughness: 0.55 }),
    ceiling: new THREE.MeshStandardMaterial({
      color: d.room.ceiling,
      transparent: true,
      opacity: d.room.ceilingOpacity,
      metalness: 0.4,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }),
    ffuBox: new THREE.MeshStandardMaterial({ color: d.ffu.color, metalness: 0.55, roughness: 0.35 }),
    fan: new THREE.MeshStandardMaterial({ color: d.ffu.fan, metalness: 0.4, roughness: 0.5 }),
    top: new THREE.MeshStandardMaterial({ color: d.table.top, metalness: 0.85, roughness: 0.25 }),
    body: new THREE.MeshStandardMaterial({ color: d.table.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.table.leg, metalness: 0.6, roughness: 0.45 }),
    glassWork: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    pvb: new THREE.MeshStandardMaterial({
      color: d.pvb.color,
      transparent: true,
      opacity: d.pvb.opacity,
      metalness: 0,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
    rack: new THREE.MeshStandardMaterial({ color: d.spreader.colors.frame, metalness: 0.6, roughness: 0.45 }),
    roll: new THREE.MeshStandardMaterial({
      color: d.spreader.colors.roll,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.5,
    }),
    knife: new THREE.MeshStandardMaterial({ color: d.spreader.colors.knife, metalness: 0.55, roughness: 0.4 }),
    screen: new THREE.MeshStandardMaterial({
      color: d.spreader.colors.screen,
      emissive: d.spreader.colors.screen,
      emissiveIntensity: 0.6,
      metalness: 0.3,
      roughness: 0.35,
    }),
    lampOn: new THREE.MeshStandardMaterial({
      color: d.spreader.cabinet.lamp,
      emissive: d.spreader.cabinet.lamp,
      emissiveIntensity: 1.1,
      metalness: 0.2,
      roughness: 0.4,
    }),
    rail: new THREE.MeshStandardMaterial({ color: d.hoist.colors.rail, metalness: 0.7, roughness: 0.35 }),
    sucker: new THREE.MeshStandardMaterial({ color: d.hoist.colors.sucker, metalness: 0.3, roughness: 0.55 }),
    // T-139 双道门材质:门扇玻璃(半透明青蓝)/不锈钢框/导轨/拉手/防撞条/指示灯
    doorGlass: new THREE.MeshStandardMaterial({
      color: d.doors.color.glass, transparent: true, opacity: d.doors.color.glassOpacity,
      metalness: 0.1, roughness: 0.1, side: THREE.DoubleSide,
    }),
    doorFrame: new THREE.MeshStandardMaterial({ color: d.doors.color.frame, metalness: 0.85, roughness: 0.25 }),
    doorRail: new THREE.MeshStandardMaterial({ color: d.doors.color.rail, metalness: 0.55, roughness: 0.45 }),
    doorHandle: new THREE.MeshStandardMaterial({ color: d.doors.color.handle, metalness: 0.9, roughness: 0.15 }),
    doorStrip: new THREE.MeshStandardMaterial({ color: d.doors.color.strip, metalness: 0.2, roughness: 0.55 }),
    doorLampOff: new THREE.MeshStandardMaterial({
      color: d.doors.color.indicator, emissive: 0x222a33, emissiveIntensity: 0.18,
      metalness: 0.3, roughness: 0.45,
    }),
    doorLampOn: new THREE.MeshStandardMaterial({
      color: d.doors.color.indicatorOpen, emissive: d.doors.color.indicatorOpen,
      emissiveIntensity: 1.4, metalness: 0.25, roughness: 0.35,
    }),
    // T-141 切膜刀机构材质:压脚(深灰) / 气缸(亮不锈钢) / 活塞杆(不锈钢) /
    // 加热指示灯(琥珀色发光,主循环切膜期切到 matHeatOn 高亮、待命回 matHeatOff)
    press: new THREE.MeshStandardMaterial({ color: d.spreader.colors.press, metalness: 0.4, roughness: 0.55 }),
    cyl: new THREE.MeshStandardMaterial({ color: d.spreader.colors.cyl, metalness: 0.85, roughness: 0.25 }),
    rod: new THREE.MeshStandardMaterial({ color: d.spreader.colors.rod, metalness: 0.9, roughness: 0.18 }),
    heatLampOff: new THREE.MeshStandardMaterial({
      color: d.spreader.colors.heat, emissive: 0x2a1d0a, emissiveIntensity: 0.25,
      metalness: 0.3, roughness: 0.5,
    }),
    heatLampOn: new THREE.MeshStandardMaterial({
      color: d.spreader.colors.heat, emissive: d.spreader.colors.heat,
      emissiveIntensity: 1.6, metalness: 0.25, roughness: 0.4,
    }),
  };
}

// ---------- ① 洁净室围护(型材立柱 + 玻璃幕墙,南墙移门开口) ----------
// 结构:四角 + 各墙中点立柱;下 0.5m 地脚围板墙裙(近实),其上玻璃幕墙;
//      南墙(z=+halfW,面向 AGV 南主干道)留移门开口,两侧装门框柱,
//      门顶上方玻璃通长 + 门框上梁;
//      T-139 新增:东墙(x=+halfL,面向过渡输送机 TRANSFER)留第二道门洞
//      (PVB 工艺"出口和入口均为双道门"),门框柱 + 上梁 + 门两侧玻璃。
function addEnclosure(group, mats) {
  const r = CLEANROOM.room;
  const halfL = r.len / 2;
  const halfW = r.wid / 2;
  const g = new THREE.Group();
  g.name = '洁净室围护';

  // 立柱(四角 + 四墙中点;南墙/东墙门框柱位于门开口两侧)
  const postPos = [
    [-halfL, -halfW], [halfL, -halfW], [-halfL, halfW], [halfL, halfW], // 四角
    [0, -halfW], [0, halfW], [-halfL, 0], [halfL, 0], // 各墙中点
    [-r.doorW / 2, halfW], [r.doorW / 2, halfW], // 南墙门框柱
    [halfL, -r.doorEW / 2], [halfL, r.doorEW / 2], // 东墙门框柱(T-139 双道门)
  ];
  for (const [x, z] of postPos) {
    const post = mesh(new THREE.BoxGeometry(0.08, r.wallH, 0.08), mats.frame);
    post.position.set(x, r.wallH / 2, z);
    g.add(post);
  }

  // 顶棚(半透明,可见 FFU 叶轮;顶棚下沿 = 墙高)
  const ceiling = mesh(new THREE.BoxGeometry(r.len, 0.06, r.wid), mats.ceiling);
  ceiling.position.set(0, r.wallH - 0.03, 0);
  g.add(ceiling);

  // 地脚围板墙裙(下 0.5m,近实;东墙留门洞,T-139):四墙下 0.5m,近实
  const baseH = 0.5;
  const baseY = baseH / 2;
  const baseT = 0.04;

  // 玻璃幕墙(墙裙以上;北墙通长,南墙留门开口,东西墙通长;T-139 东墙留门)
  const wallTop = r.wallH;
  const wallH = wallTop - baseH;
  const wallY = baseH + wallH / 2;
  // 北墙(沿 X)
  const wN = mesh(new THREE.BoxGeometry(r.len, wallH, r.wallT), mats.glass);
  wN.position.set(0, wallY, -halfW + r.wallT / 2);
  g.add(wN);
  // 西墙(沿 Z,通长)
  const wW = mesh(new THREE.BoxGeometry(r.wallT, wallH, r.wid), mats.glass);
  wW.position.set(-halfL + r.wallT / 2, wallY, 0);
  g.add(wW);
  // 东墙(T-139:留门洞,门洞宽 doorEW = 2.2):上/下两段(门顶以上通长 + 门两侧)
  //   东墙门顶以上玻璃(门顶到墙顶,沿 Z 通长)
  const eAbove = mesh(new THREE.BoxGeometry(r.wallT, wallTop - r.doorEH, r.wid), mats.glass);
  eAbove.position.set(halfL - r.wallT / 2, r.doorEH + (wallTop - r.doorEH) / 2, 0);
  g.add(eAbove);
  //   东墙门两侧玻璃(墙裙到门顶)
  for (const sz of [-1, 1]) {
    const segLen = Math.abs(halfW - sz * (r.doorEW / 2)) - r.wallT / 2;
    const w = mesh(new THREE.BoxGeometry(r.wallT, r.doorEH - baseH, segLen), mats.glass);
    w.position.set(halfL - r.wallT / 2, baseH + (r.doorEH - baseH) / 2, sz * (r.doorEW / 2 + segLen / 2));
    g.add(w);
  }
  // 南墙:门上方玻璃(门顶到墙顶,沿 X 通长)
  const above = mesh(new THREE.BoxGeometry(r.len, wallTop - r.doorH, r.wallT), mats.glass);
  above.position.set(0, r.doorH + (wallTop - r.doorH) / 2, halfW - r.wallT / 2);
  g.add(above);
  // 南墙:门两侧玻璃(墙裙到门顶)
  for (const sx of [-1, 1]) {
    const segLen = Math.abs(halfL - sx * (r.doorW / 2)) - r.wallT / 2;
    const w = mesh(new THREE.BoxGeometry(segLen, r.doorH - baseH, r.wallT), mats.glass);
    w.position.set(sx * (r.doorW / 2 + segLen / 2), baseH + (r.doorH - baseH) / 2, halfW - r.wallT / 2);
    g.add(w);
  }

  // 地脚围板墙裙(东墙留门洞,T-139):四墙下 0.5m,近实;东墙门开口处断开
  //   北墙(z=-halfW,沿 X 通长)
  const bN = mesh(new THREE.BoxGeometry(r.len, baseH, baseT), mats.base, { receiveShadow: true });
  bN.position.set(0, baseY, -halfW + baseT / 2);
  g.add(bN);
  //   西墙(沿 Z 通长)
  const bW = mesh(new THREE.BoxGeometry(baseT, baseH, r.wid), mats.base, { receiveShadow: true });
  bW.position.set(-halfL + baseT / 2, baseY, 0);
  g.add(bW);
  //   南墙(z=+halfW,分两段,留门开口)
  for (const sx of [-1, 1]) {
    const segLen = Math.abs(halfL - sx * (r.doorW / 2)) - baseT / 2;
    const b = mesh(new THREE.BoxGeometry(segLen, baseH, baseT), mats.base, { receiveShadow: true });
    b.position.set(sx * (r.doorW / 2 + segLen / 2), baseY, halfW - baseT / 2);
    g.add(b);
  }
  //   东墙(T-139:分两段,留门洞)
  for (const sz of [-1, 1]) {
    const segLen = Math.abs(halfW - sz * (r.doorEW / 2)) - baseT / 2;
    const b = mesh(new THREE.BoxGeometry(baseT, baseH, segLen), mats.base, { receiveShadow: true });
    b.position.set(halfL - baseT / 2, baseY, sz * (r.doorEW / 2 + segLen / 2));
    g.add(b);
  }

  // 门框上梁(南墙门洞顶,沿 X 跨门宽)
  const doorLintel = mesh(new THREE.BoxGeometry(r.doorW + 0.2, 0.08, 0.1), mats.frame);
  doorLintel.position.set(0, r.doorH, halfW);
  g.add(doorLintel);
  // T-139 东墙门框上梁(沿 Z 跨门宽)
  const eLintel = mesh(new THREE.BoxGeometry(0.1, 0.08, r.doorEW + 0.2), mats.frame);
  eLintel.position.set(halfL, r.doorEH, 0);
  g.add(eLintel);

  group.add(g);
}

// ---------- ② FFU 风机过滤机组(箱体在棚顶,叶轮在棚内下表面) ----------
// 洁净室顶部标配:沿 X 一排 count 台,向下送风维持洁净度;
// 叶轮为 joints.ffus(棚内可视,旋转即送风运行示意)。
function addFfu(group, mats) {
  const f = CLEANROOM.ffu;
  const r = CLEANROOM.room;
  const g = new THREE.Group();
  g.name = 'FFU 风机过滤机组';
  const fans = [];

  const start = -((f.count - 1) * f.w) / 2;
  for (let i = 0; i < f.count; i++) {
    const x = start + i * f.w;
    // 箱体(棚顶,凸出屋面)
    const box = mesh(new THREE.BoxGeometry(f.w - 0.06, f.h, f.w * 0.8), mats.ffuBox);
    box.position.set(x, r.wallH + f.h / 2 - 0.03, f.z);
    g.add(box);
    // 棚内叶轮(下表面可视,绕 Y 旋转)
    const fan = mesh(new THREE.CylinderGeometry(f.fanR, f.fanR, 0.04, 16), mats.fan, { castShadow: false });
    fan.position.set(x, r.wallH - 0.08, f.z);
    g.add(fan);
    fans.push(fan);
  }

  group.add(g);
  return fans;
}

// ---------- ③ 合片台(不锈钢台面 + 台架 + 支腿,与其他产线等高) ----------
function addTable(group, mats) {
  const t = CLEANROOM.table;
  const g = new THREE.Group();
  g.name = '合片台';

  const top = mesh(new THREE.BoxGeometry(t.len, 0.08, t.wid), mats.top, { receiveShadow: true });
  top.position.set(0, t.topY - 0.04, 0);
  g.add(top);

  const side = mesh(new THREE.BoxGeometry(t.len, 0.12, 0.06), mats.body);
  side.position.set(0, t.topY - 0.14, -(t.wid / 2 - 0.03));
  g.add(side);
  const side2 = side.clone();
  side2.position.z = t.wid / 2 - 0.03;
  g.add(side2);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, t.topY - 0.2, 0.1), mats.leg);
      leg.position.set(sx * (t.len / 2 - 0.25), (t.topY - 0.2) / 2, sz * (t.wid / 2 - 0.25));
      g.add(leg);
    }
  }

  group.add(g);
  addMarkLines(group, mats, t); // MP-08:台面定位刻线贴花(合片对位基准)
}

// MP-08(U-13 溯源 §3.1#8)台面定位刻线贴花:合片定位输送机标配的玻璃对位
// 基准线(中玻网"2.合片定位输送机")—— 主定位线沿 Z 横贯台面 + 十字中线,
// 白色贴花(微抬 1mm 防 z-fighting),人工合片按线对齐玻璃与 PVB 膜。
function addMarkLines(group, mats, t) {
  const ml = t.markLines;
  const g = new THREE.Group();
  g.name = '台面定位刻线';
  const lineMat = new THREE.MeshBasicMaterial({ color: ml.color }); // 贴花不受光照,高辨识
  const topY = t.topY + 0.001; // 台面上表面微抬防穿插

  // 主定位线(沿 Z 横贯台面,玻璃前缘对齐基准)
  const main = new THREE.Mesh(new THREE.PlaneGeometry(0.03, t.wid - 0.2), lineMat);
  main.rotation.x = -Math.PI / 2;
  main.position.set(ml.offset, topY, 0);
  g.add(main);

  // 十字中线(沿 X 短臂 + 沿 Z 短臂,台面几何中心)
  const crossX = new THREE.Mesh(new THREE.PlaneGeometry(ml.crossHalf * 2, 0.025), lineMat);
  crossX.rotation.x = -Math.PI / 2;
  crossX.position.set(0, topY, 0);
  g.add(crossX);
  const crossZ = new THREE.Mesh(new THREE.PlaneGeometry(0.025, ml.crossHalf * 2), lineMat);
  crossZ.rotation.x = -Math.PI / 2;
  crossZ.position.set(0, topY, 0);
  g.add(crossZ);

  group.add(g);
}

// MP-08(U-13 溯源 §3.1#8)PVB 膜静电消除棒:铺膜前除静电(真实夹胶线标配 ——
// PVB 膜高绝缘易积静电吸尘/卷曲,铺膜前以离子棒中和)。形态:横向离子棒
// (深钢灰金属管 + 两端白瓷绝缘子 + 顶悬吊支杆)+ 棒底离子发射针尖(青色)。
// 落位:台面西侧铺膜区上方(膜卷 rollY=1.62 之下、铺摊膜面之上),跨台面宽。
function addStaticBar(group, mats) {
  const sb = CLEANROOM.staticBar;
  const g = new THREE.Group();
  g.name = 'PVB静电消除棒';
  const barMat = new THREE.MeshStandardMaterial({ color: sb.bar, metalness: 0.6, roughness: 0.4 });
  const insMat = new THREE.MeshStandardMaterial({ color: sb.insulator, metalness: 0.1, roughness: 0.5 });
  const emMat = new THREE.MeshBasicMaterial({ color: sb.emitter }); // 发射针尖自发光示意电离

  // 横向离子棒(轴沿 Z,横跨台面宽)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(sb.barR, sb.barR, sb.barLen, 16), barMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(sb.x, sb.y, 0);
  bar.castShadow = true;
  g.add(bar);

  // 两端白瓷绝缘子(伞裙状短圆柱,与棒体同轴)
  for (const sz of [-1, 1]) {
    const ins = new THREE.Mesh(
      new THREE.CylinderGeometry(sb.insulatorR, sb.insulatorR, sb.insulatorH, 12),
      insMat,
    );
    ins.rotation.x = Math.PI / 2;
    ins.position.set(sb.x, sb.y, sz * (sb.barLen / 2 - sb.insulatorH / 2));
    g.add(ins);
    // 悬吊支杆(绝缘子顶至顶梁下方)
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(sb.hangerR, sb.hangerR, sb.hangerH, 8), barMat);
    hang.position.set(sb.x, sb.y + sb.hangerH / 2 + sb.insulatorH / 2, sz * (sb.barLen / 2 - sb.insulatorH / 2));
    g.add(hang);
  }

  // 离子发射针尖(棒底一排 5 枚,青色自发光示意电离放电)
  for (let i = 0; i < 5; i++) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.03, 6), emMat);
    tip.position.set(sb.x, sb.y - sb.barR - 0.015, (i - 2) * sb.barLen / 6);
    tip.rotation.x = Math.PI; // 尖朝下
    g.add(tip);
  }

  group.add(g);
}

// ---------- ④ 台上夹层单元工件(下玻璃 + PVB 胶片 + 上玻璃) ----------
// 夹胶玻璃核心工艺:两片玻璃夹 PVB 胶片(真实 0.76/1.52mm,演示放大
// 至 10mm 便于辨识),叠成夹层单元后送真空辊压机预压排泡。
function addStack(group, mats) {
  const gl = CLEANROOM.glass;
  const g = new THREE.Group();
  g.name = '夹层单元工件';

  const lower = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glassWork);
  lower.position.set(0, CLEANROOM.table.topY + gl.t / 2, 0);
  g.add(lower);

  const pvb = mesh(new THREE.BoxGeometry(gl.len, gl.pvbT, gl.wid), mats.pvb);
  pvb.position.set(0, CLEANROOM.table.topY + gl.t + gl.pvbT / 2, 0);
  g.add(pvb);

  const upper = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glassWork);
  upper.position.set(0, CLEANROOM.table.topY + gl.t * 2 + gl.pvbT + gl.t / 2, 0);
  g.add(upper);

  group.add(g);
  return g; // T-041:暴露工件组(joints.workpiece,供显隐接管)
}

// ---------- ⑤ PVB 胶膜铺摊机(龙门铺膜架 + 膜卷 ×3 + 切膜刀 + 铺摊膜) ----------
// T-104 升级(原简化"立式卷料架 + 卷筒×2"→ 标准铺膜机):
//   · 龙门铺膜架:立柱×2(沿 Z 两侧)+ 顶梁,横跨合片台宽,膜卷悬于台面上方;
//   · PVB 膜卷 ×3(华耀"装载 3 卷",轴沿 Z,卷筒自转 = 电动放膜/收膜);
//   · 放膜导辊(卷筒前下小辊,随放膜联动);
//   · 切膜刀(顶梁下沿滑轨 + 刀座,沿 X 往复 = 自动切割机构,coovee 横向切割);
//   · 铺摊膜(从放膜辊下垂至合片台面的半透明 PVB 膜,铺摊态随放膜微动);
//   · 电控盒(立柱侧:触摸屏 + 运行指示灯,铺膜运行示意)。
// 关节:rolls[3] 卷筒自转(外层组定向 + 内层圆柱自转)/ knife 切膜刀 / sheet 铺摊膜。
function addSpreader(group, mats) {
  const s = CLEANROOM.spreader;
  const g = new THREE.Group();
  g.name = 'PVB 胶膜铺摊机';
  const rolls = [];
  const halfSpan = s.span / 2;

  // 龙门铺膜架:立柱×2(沿 Z 两侧)+ 顶梁(跨 Z)+ 后斜撑(稳定门架)
  const postGeo = new THREE.BoxGeometry(s.postW, s.postH, s.postW);
  for (const sz of [-1, 1]) {
    const post = mesh(postGeo, mats.rack);
    post.position.set(0, s.postH / 2, sz * (halfSpan - s.postW / 2));
    g.add(post);
  }
  const beam = mesh(new THREE.BoxGeometry(0.1, 0.08, s.span), mats.rack);
  beam.position.set(0, s.postH - 0.04, 0);
  g.add(beam);

  // PVB 膜卷 ×3(轴沿 Z;外层组 rotation.x=π/2 定向,内层圆柱 rotation.z 自转,
  // 相邻反向防视觉同步 —— 电动放膜/收膜卷筒)
  const startX = -((s.rolls - 1) * s.rollGap) / 2;
  for (let i = 0; i < s.rolls; i++) {
    const holder = new THREE.Group(); // 定向组(轴转至 Z)
    holder.rotation.x = Math.PI / 2;
    holder.position.set(startX + i * s.rollGap, s.rollY, 0);
    const roll = mesh(new THREE.CylinderGeometry(s.rollR, s.rollR, s.rollLen, 18), mats.roll, { castShadow: false });
    roll.name = 'PVB 膜卷';
    holder.add(roll);
    g.add(holder);
    rolls.push(roll);
  }

  // 放膜导辊(卷筒前下,轴沿 Z,随放膜自转)
  for (const x of [startX, startX + (s.rolls - 1) * s.rollGap]) {
    const feed = mesh(new THREE.CylinderGeometry(s.feedR, s.feedR, s.rollLen - 0.1, 10), mats.rack, { castShadow: false });
    feed.rotation.x = Math.PI / 2;
    feed.position.set(x, s.rollY - s.rollR - 0.1, 0);
    g.add(feed);
  }

  // T-141 PVB 切膜刀机构 1:1 形态精修(标准"气缸 + 压脚 + 立式加热切刀"三件套)
  // 真实 PVB 切膜机(web 搜索):
  // · 奥吉斯/科拓"胶膜切割采用电热切刀,温度 80~120℃,防止切膜时膜边缘撕扯变形"
  // · coovee"自动切割机构,实现胶膜横向切割"
  // · 华耀"刀座气缸驱动切刀下压,切刀下方有压脚切膜前先把 PVB 膜压紧,防切偏"
  // 节拍 = 压脚降下 → 切刀降下 → 保压切割 → 切刀抬起 → 压脚抬起(五段 smoothstep)
  const knife = new THREE.Group();
  knife.name = '切膜刀';
  // 滑轨(顶梁下沿导轨,沿 X 往复切割;导轨本身不沿 Y 动)
  const rail = mesh(new THREE.BoxGeometry(s.span - 0.3, 0.04, 0.05), mats.rack, { castShadow: false });
  rail.name = '切膜刀滑轨';
  rail.position.set(0, s.knife.y + s.knife.holderH / 2 + 0.04, 0);
  g.add(rail);

  // 切刀组(可沿 Y 下降,含刀座 + 立式加热刀片 + 加热指示灯)
  const bladeGroup = new THREE.Group();
  bladeGroup.name = '切膜刀组';
  // 切刀座(横盒,装夹刀片)
  const holder = mesh(
    new THREE.BoxGeometry(s.knife.holderW, s.knife.holderH, s.knife.holderD),
    mats.knife,
    { castShadow: false }
  );
  holder.name = '切膜刀座';
  holder.position.set(0, 0, 0);
  bladeGroup.add(holder);
  // 立式加热切刀(刀片竖直向下,自刀座下垂至贴近膜面)
  const blade = mesh(
    new THREE.BoxGeometry(s.knife.bladeW, s.knife.bladeH, s.knife.bladeT),
    mats.knife,
    { castShadow: false }
  );
  blade.name = '立式加热切刀';
  blade.position.set(0, -s.knife.holderH / 2 - s.knife.bladeH / 2, 0);
  bladeGroup.add(blade);
  // 加热指示灯(琥珀色,贴刀座侧面;切膜期主循环联动呼吸)
  //   初始材质 = heatLampOff(低亮);切膜段主循环切到 heatLampOn(高亮琥珀)
  const heatLamp = mesh(
    new THREE.BoxGeometry(0.04, 0.04, 0.02),
    mats.heatLampOff,
    { castShadow: false }
  );
  heatLamp.name = '加热指示灯';
  heatLamp.position.set(s.knife.holderW / 2 + 0.02, 0, 0);
  // 材质引用挂在 mesh.userData,主循环零分配
  heatLamp.userData.matOn = mats.heatLampOn;
  heatLamp.userData.matOff = mats.heatLampOff;
  bladeGroup.add(heatLamp);
  // 切刀组初始位置 = 滑轨下方,横向 X 由主循环驱动,纵向 Y 由 cutCycle 驱动
  bladeGroup.position.set(0, s.knife.y, 0);
  knife.add(bladeGroup);

  // 气缸(切刀组正上方,固定在顶梁下方,缸体不动,活塞杆随切刀组 Y 联动)
  const cyl = mesh(
    new THREE.CylinderGeometry(s.knife.cylR, s.knife.cylR, s.knife.cylH, 16),
    mats.cyl,
    { castShadow: false }
  );
  cyl.name = '切膜气缸';
  cyl.position.set(0, s.knife.y + s.knife.holderH / 2 + s.knife.cylH / 2 + 0.05, 0);
  knife.add(cyl);
  // 活塞杆(从气缸底部下垂到切刀组顶部,气缸不动时杆长 = 缸底到刀座顶)
  const rod = mesh(
    new THREE.CylinderGeometry(s.knife.rodR, s.knife.rodR, 0.1, 12),
    mats.rod,
    { castShadow: false }
  );
  rod.name = '切膜活塞杆';
  // 杆中心位于气缸底部与刀座顶部之间
  const rodLen = 0.1;
  rod.position.set(0, s.knife.y + s.knife.holderH / 2 + rodLen / 2, 0);
  knife.add(rod);

  // 压脚(切刀组前下 X 偏移,切膜前先压紧膜,防切偏;沿 Y 升降独立于切刀)
  const pressFoot = new THREE.Group();
  pressFoot.name = '压脚';
  const pressPlate = mesh(
    new THREE.BoxGeometry(s.knife.pressW, s.knife.pressH, s.knife.pressD),
    mats.press,
    { castShadow: false }
  );
  pressPlate.name = '压脚板';
  pressPlate.position.set(0, 0, 0);
  pressFoot.add(pressPlate);
  // 压脚连接杆(竖直小杆,从压脚板到切刀组底部,做机械连接示意)
  const pressStem = mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8),
    mats.rod,
    { castShadow: false }
  );
  pressStem.name = '压脚连接杆';
  pressStem.position.set(0, s.knife.pressH / 2 + 0.04, 0);
  pressFoot.add(pressStem);
  // 压脚初始位置 = 切刀组下方 pressOffset 处,自身 Y 由主循环驱动
  pressFoot.position.set(s.knife.pressOffset, s.knife.y - s.knife.holderH / 2 - s.knife.bladeH - 0.05, 0);
  knife.add(pressFoot);

  g.add(knife);

  // 铺摊膜(从放膜辊下垂至合片台面的半透明 PVB 膜,铺摊态;随放膜微动)
  const sheet = new THREE.Group();
  sheet.name = '铺摊膜';
  const sheetMesh = mesh(new THREE.PlaneGeometry(s.sheet.len, s.sheet.w), mats.roll, { castShadow: false });
  sheetMesh.name = 'PVB 铺摊膜面';
  sheetMesh.rotation.x = -Math.PI / 2;
  sheetMesh.position.set(0, CLEANROOM.table.topY + s.sheet.len / 2 + 0.02, 0);
  sheet.add(sheetMesh);
  g.add(sheet);

  // 电控盒(立柱侧:触摸屏 + 运行指示灯)
  const cab = s.cabinet;
  const cabinet = mesh(new THREE.BoxGeometry(cab.w, cab.h, 0.14), mats.rack);
  cabinet.position.set(-0.12, cab.y, -halfSpan + 0.1);
  g.add(cabinet);
  const screen = mesh(new THREE.BoxGeometry(cab.w * 0.6, 0.16, 0.02), mats.screen, { castShadow: false });
  screen.position.set(-0.12, cab.y + cab.h * 0.3, -halfSpan + 0.185);
  g.add(screen);
  const lamp = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), mats.lampOn, { castShadow: false });
  lamp.position.set(-0.12, cab.y - cab.h * 0.28, -halfSpan + 0.185);
  g.add(lamp);

  g.position.set(s.x, 0, s.z);
  group.add(g);
  // T-141 扩展切刀机构关节:bladeGroup 切刀组(可 Y 下降) + pressFoot 压脚(独立 Y 升降)
  //   + cyl 气缸(固定) + rod 活塞杆(随切刀组 Y 联动) + heatLamp 加热指示灯
  return { rolls, knife, sheet, bladeGroup, pressFoot, cyl, rod, heatLamp };
}

// ---------- ⑥ 门侧净化级别铭牌(CanvasTexture 中文标识,面朝南) ----------
function addSign(group, mats) {
  const r = CLEANROOM.room;
  // 南墙门东侧:竖式铭牌 "合片室 / 万级洁净",面朝 AGV 南主干道
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d141c';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#c8a03c';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 248);
  ctx.fillStyle = '#e8eef5';
  ctx.font = 'bold 30px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('合片室', 64, 70);
  ctx.fillStyle = '#c8a03c';
  ctx.font = '22px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('万级洁净', 64, 150);
  ctx.fillText('CLASS 10000', 64, 195);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  const sign = mesh(
    new THREE.PlaneGeometry(0.34, 0.68),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
    { castShadow: false }
  );
  // 门东侧 0.45m,贴南墙内侧(面朝南 +Z)
  sign.position.set(r.doorW / 2 + 0.45, r.wallH * 0.72, r.wid / 2 - 0.045);
  group.add(sign);
}

// ---------- ⑥b 双道玻璃移门(T-139 合片室入口/出口,PVB 工艺"出口和入口均为双道门")----------
//   每道门由 2 扇左右对开玻璃移门组成(双道 × 2 扇 = 4 扇):
//     · 入口(南墙 z=+halfW,门洞宽 r.doorW=2.2 高 r.doorH=2.2,AGV 来料进)
//     · 出口(东墙 x=+halfL,门洞宽 r.doorEW=2.2 高 r.doorEH=2.2,夹层单元送预压)
//   每扇门:钢框玻璃(1.06×2.18×0.04m)+ 门框(竖/横不锈钢)+ 拉手(竖管内侧中段)
//         + 门底防撞条(警示黄 GB 2893)+ 上导轨(深灰,门洞宽跨)+ 地面导向槽
//   待机节拍:左右两扇同步缓启→保持→缓闭循环(doorCycle 纯函数,周期 8s)
//   返回:{ south:{left,right,track,indL,indR}, east:{left,right,track,indL,indR} }
//         各 left/right 为门扇 group(animation 通过其 position.x 驱动),
//         indL/indR 为指示灯 mesh(开门亮青/关门暗)
function addDoors(group, mats) {
  const r = CLEANROOM.room;
  const d = CLEANROOM.doors;
  const halfL = r.len / 2;
  const halfW = r.wid / 2;
  const baseH = 0.5;
  const g = new THREE.Group();
  g.name = '合片室双道门';

  // 单道门(墙体定位:z 面南墙 +Z,x 面东墙 +X;两扇门以中线对称外推)
  //   缓启段:左扇从中线 → 左侧外推 slideFrac×halfSpan;右扇 → 右侧
  //   滑动方向:南墙门扇沿 X 滑动(±X 方向外推),东墙门扇沿 Z 滑动(±Z 方向外推)
  function buildOneDoor(centerX, centerZ, normalAxis, spanW, spanH, trackAxisSign) {
    //   normalAxis:'z'=门在 Z 面墙上(南/北墙),门扇沿 X 滑; 'x'=门在 X 面墙上(东/西墙),门扇沿 Z 滑
    //   trackAxisSign:+1/-1 控制门扇是 + 还是 - 方向外推
    const halfSpan = spanW / 2; // 门洞半宽(单扇初始位置相对中线)
    const doorTrack = new THREE.Group();
    doorTrack.name = `门道-${centerX.toFixed(2)}-${centerZ.toFixed(2)}`;
    // 上导轨(沿门洞宽跨,贴门框上梁下方)
    const track = mesh(new THREE.BoxGeometry(spanW + 0.1, d.railH, d.railW), mats.doorRail);
    if (normalAxis === 'z') {
      track.position.set(0, spanH + 0.04, trackAxisSign * (d.railW / 2 + 0.02));
    } else {
      track.position.set(trackAxisSign * (d.railW / 2 + 0.02), spanH + 0.04, 0);
      track.rotation.y = Math.PI / 2;
    }
    doorTrack.add(track);
    // 地面导向槽(门扇下沿嵌入 U 槽,沿门洞宽跨)
    const guide = mesh(new THREE.BoxGeometry(spanW + 0.05, d.guideFloor, 0.05), mats.doorFrame, { castShadow: false });
    if (normalAxis === 'z') {
      guide.position.set(0, d.guideFloor / 2, trackAxisSign * 0.03);
    } else {
      guide.position.set(trackAxisSign * 0.03, d.guideFloor / 2, 0);
    }
    doorTrack.add(guide);
    // 左门扇 + 右门扇(各 1.06m 宽,初始位置 = 中线 ± halfSpan)
    const panels = [];
    for (const side of [-1, 1]) {
      const panel = new THREE.Group();
      panel.name = `门扇-${side > 0 ? '右' : '左'}`;
      // 玻璃(1.06×2.18×0.04)
      const glass = mesh(
        new THREE.BoxGeometry(d.panelW, d.panelH, d.panelT),
        mats.doorGlass,
        { receiveShadow: true }
      );
      glass.name = '门扇玻璃';
      panel.add(glass);
      // 门框(四边不锈钢 U 形:顶/底/左/右)
      const fT = d.frameW; // 框宽 0.04
      // 顶
      const ftop = mesh(new THREE.BoxGeometry(d.panelW + fT * 2, fT, d.panelT + fT * 2), mats.doorFrame);
      ftop.position.set(0, d.panelH / 2 + fT / 2, 0);
      panel.add(ftop);
      // 底
      const fbot = ftop.clone();
      fbot.position.set(0, -d.panelH / 2 - fT / 2, 0);
      panel.add(fbot);
      // 左/右立柱
      for (const sx of [-1, 1]) {
        const fside = mesh(new THREE.BoxGeometry(fT, d.panelH, d.panelT + fT * 2), mats.doorFrame);
        fside.position.set(sx * (d.panelW / 2 + fT / 2), 0, 0);
        panel.add(fside);
      }
      // 拉手(竖管,门扇内侧中段偏左/偏右)
      const handle = mesh(
        new THREE.CylinderGeometry(d.handleR, d.handleR, d.handleLen, 8),
        mats.doorHandle,
        { castShadow: false }
      );
      handle.position.set(side * -d.panelW * 0.18, 0, 0);
      panel.add(handle);
      // 门底防撞条(警示黄 GB 2893)
      const strip = mesh(
        new THREE.BoxGeometry(d.panelW + 0.02, d.stripH, d.stripW),
        mats.doorStrip,
        { castShadow: false }
      );
      strip.position.set(0, -d.panelH / 2 + d.stripH / 2 + 0.05, 0);
      panel.add(strip);
      // 门扇初始位置:合拢态位于中线 ± halfSpan(中央 + side×(halfSpan - panelW/2)
      //   实际玻璃中心位于中线 ± (halfSpan - panelW/2))
      const initialOffset = side * (halfSpan - d.panelW / 2);
      if (normalAxis === 'z') {
        // 南墙门扇沿 X 滑动
        panel.position.set(initialOffset, d.panelH / 2 + baseH, centerZ + trackAxisSign * (d.panelT / 2 + r.wallT / 2));
      } else {
        // 东墙门扇沿 Z 滑动
        panel.position.set(centerX + trackAxisSign * (d.panelT / 2 + r.wallT / 2), d.panelH / 2 + baseH, initialOffset);
      }
      doorTrack.add(panel);
      panels.push(panel);
    }
    // 门顶状态指示灯 ×2(每扇门上方一个,开门亮青/关门暗)
    const indL = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.018, 12), mats.doorLampOff, { castShadow: false });
    const indR = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.018, 12), mats.doorLampOff, { castShadow: false });
    if (normalAxis === 'z') {
      indL.position.set(-halfSpan * 0.7, spanH + 0.12, trackAxisSign * (d.railW / 2 + 0.02));
      indR.position.set(halfSpan * 0.7, spanH + 0.12, trackAxisSign * (d.railW / 2 + 0.02));
      indL.rotation.x = Math.PI / 2;
      indR.rotation.x = Math.PI / 2;
    } else {
      indL.position.set(trackAxisSign * (d.railW / 2 + 0.02), spanH + 0.12, -halfSpan * 0.7);
      indR.position.set(trackAxisSign * (d.railW / 2 + 0.02), spanH + 0.12, halfSpan * 0.7);
      indL.rotation.y = Math.PI / 2;
      indR.rotation.y = Math.PI / 2;
    }
    doorTrack.add(indL);
    doorTrack.add(indR);
    // 将开/关灯材质引用挂到 userData,主循环按 doorCycle.lampOn 切换(零分配)
    indL.userData.matOn = mats.doorLampOn;
    indL.userData.matOff = mats.doorLampOff;
    indR.userData.matOn = mats.doorLampOn;
    indR.userData.matOff = mats.doorLampOff;
    // 整体位置(doorTrack 始终挂在门洞处;panel 通过其 position 字段做位移)
    doorTrack.position.set(centerX, 0, centerZ);
    g.add(doorTrack);
    return { doorTrack, panels, indL, indR };
  }

  // 入口门(南墙 z=+halfW,门扇朝 +Z 方向外推到室外观测面;AGV 来料口)
  const south = buildOneDoor(0, halfW, 'z', r.doorW, r.doorH, +1);
  // 出口门(东墙 x=+halfL,门扇朝 +X 方向外推到室外观测面;夹层单元送预压)
  const east = buildOneDoor(halfL, 0, 'x', r.doorEW, r.doorEH, +1);

  group.add(g);
  return { south, east };
}

// ---------- ⑦ 剪式行走吸盘吊架(桁架轨道 + 行走框架 + 剪式升降臂 + 吸盘架) ----------
// T-105 巡检第 19 项(夹胶线标准组成"3 剪式行走吸盘吊架"):
//   · 桁架轨道:两根沿 X 的轨道梁(行走方向)+ 端部立柱支撑,标高 2.4(乐威"轨道
//     下平面标高 2460mm");
//   · 行走框架:跨两轨的横梁(沿 Z)+ 端轮座,电动行走(华彩"吸盘架行走为电动方式",
//     乐威"行走速度 9m/min")—— joints.trolley 沿 X 移动;
//   · 剪式升降臂:X 交叉臂 ×2 组(前后),上端铰接行走框架底、下端铰接吸盘架顶,
//     气动升降(华彩"吸盘升降为气动方式",专利"提升高度达到 300 毫米");
//   · 吸盘架:矩形架 + 吸盘 10 只(华彩"吸盘数量:10 只",2 行 5 列)—— joints.carrier
//     沿 Y 升降(低位贴玻璃吸片/放片,高位抬起行走);
//   · 真空泵箱(行走框架上:泵体 + 运行指示灯)+ 电控盒(触控屏)。
// 工艺语义(中玻网):"第一片经过清洗的玻璃进入合片室的铺膜台后,定好位,用剪式
//   吸吊架将玻璃吊起。等第二片清洗好玻璃进入合片室的铺膜台,定好位,选用合适的
//   PVB 膜铺好,然后将吸盘上的玻璃放在铺好膜的玻璃上" —— 与铺膜机配套完成
//   "取片 → 行走 → 叠片"合片移位叠片。
// 节拍(hoistCycle 纯函数,node 冒烟共用):行走三角波往复(西→东→西)+ 升降按
//   归一化端点距离:两端(吸片/放片)低位、中段抬起行走。
export function hoistCycle(ph, cfg) {
  // 归一相位 0..1 → {x, lift}:行走位移 x(-travel..travel)、吸盘架抬升量 lift(0..maxLift)
  const t = cfg.travel;
  const m = cfg.maxLift;
  const tri = ph < 0.5 ? ph * 2 : (1 - ph) * 2; // 三角波 0→1→0(西→东→西)
  const x = -t + tri * 2 * t;
  // 升降:归一化端点距离 nx = |x|/travel ∈ [0,1];两端(lowBand 以上)低位吸片/放片,
  // 中段(midBand 以下)抬起行走,两带之间线性过渡
  const nx = Math.abs(x) / Math.max(t, 1e-6);
  const low = nx > cfg.lowBand ? 1 : nx < cfg.midBand ? 0 : (nx - cfg.midBand) / Math.max(cfg.lowBand - cfg.midBand, 1e-6);
  return { x, lift: m * (1 - low) };
}

function addHoist(group, mats) {
  const h = CLEANROOM.hoist;
  const g = new THREE.Group();
  g.name = '剪式行走吸盘吊架';
  const halfLen = h.railLen / 2;

  // 桁架轨道:两根沿 X 的轨道梁(z=±railGap)+ 端部立柱 ×4 + 端部连接梁 ×2
  for (const sz of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(h.railLen, h.railW, h.railW), mats.rail, { castShadow: false });
    rail.position.set(0, h.railY, sz * h.railGap);
    g.add(rail);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.06, h.railY, 0.06), mats.rack);
      post.position.set(sx * (halfLen - 0.05), h.railY / 2, sz * h.railGap);
      g.add(post);
    }
    // 端部连接梁(沿 Z,连接两轨,增强桁架刚度)
    const endBeam = mesh(new THREE.BoxGeometry(h.railW, h.railW, h.railGap * 2), mats.rack, { castShadow: false });
    endBeam.position.set(sx * halfLen, h.railY, 0);
    g.add(endBeam);
  }

  // 行走框架(沿 Z 横梁跨两轨 + 端轮座 ×2)—— joints.trolley 沿 X 电动行走
  const trolley = new THREE.Group();
  trolley.name = '行走框架';
  const frameBeam = mesh(new THREE.BoxGeometry(h.frame.w, h.frame.h, h.railGap * 2 + h.railW), mats.rack);
  frameBeam.position.set(0, h.railY - h.frame.h / 2 - 0.02, 0);
  trolley.add(frameBeam);
  for (const sz of [-1, 1]) {
    const wheelSeat = mesh(new THREE.BoxGeometry(h.frame.w + 0.06, 0.1, 0.12), mats.rack);
    wheelSeat.position.set(0, h.railY - 0.06, sz * (h.railGap + h.railW / 2));
    trolley.add(wheelSeat);
  }

  // 剪式升降臂:X 交叉臂 ×2 组(前后 z=±0.12),上端铰接行走框架底、下端铰接
  // 吸盘架顶(静态交叉示意;吸盘架升降由 joints.carrier 表现,剪式角度联动)
  const scissor = new THREE.Group();
  scissor.name = '剪式升降臂';
  const topY = h.scissorBaseY; // 上端挂点(行走框架底)
  const botY = h.suckerLowY + h.maxLift / 2 + 0.05; // 下端挂点(吸盘架顶中部高度)
  const dx = 2 * h.scissorHalfW;
  const dy = topY - botY;
  const armLen = Math.sqrt(dx * dx + dy * dy);
  const ang = Math.atan2(dx, dy); // 臂与垂直方向夹角
  for (const sz of [-0.12, 0.12]) {
    for (const dir of [-1, 1]) {
      const arm = mesh(new THREE.BoxGeometry(h.scissorW, armLen, h.scissorW), mats.arm, { castShadow: false });
      arm.name = '剪式交叉臂';
      // 上端铰接 (±halfW, topY),下端铰接 (∓halfW, botY):臂中心在 (0, midY),旋转 dir*ang
      arm.position.set(0, (topY + botY) / 2, sz);
      arm.rotation.z = dir * ang;
      scissor.add(arm);
    }
  }
  trolley.add(scissor);

  // 吸盘架(矩形架 + 吸盘 10 只,2 行 5 列)—— joints.carrier 沿 Y 升降(气动)
  const carrier = new THREE.Group();
  carrier.name = '吸盘架';
  const tray = mesh(new THREE.BoxGeometry(h.sucker.w, h.sucker.h, h.sucker.d), mats.rack);
  tray.position.y = h.sucker.h / 2;
  carrier.add(tray);
  const sx0 = -((h.sucker.nX - 1) * h.sucker.r * 2.4) / 2;
  const sz0 = -((h.sucker.nZ - 1) * h.sucker.r * 2.4) / 2;
  for (let ix = 0; ix < h.sucker.nX; ix++) {
    for (let iz = 0; iz < h.sucker.nZ; iz++) {
      const cup = mesh(new THREE.CylinderGeometry(h.sucker.r, h.sucker.r * 0.7, h.sucker.h, 12), mats.sucker, { castShadow: false });
      cup.name = '真空吸盘';
      cup.position.set(sx0 + ix * h.sucker.r * 2.4, 0, sz0 + iz * h.sucker.r * 2.4);
      carrier.add(cup);
    }
  }
  carrier.position.y = h.suckerLowY + h.maxLift; // 初始高位(行走态)
  scissor.add(carrier);

  // 真空泵箱(行走框架上:泵体 + 运行指示灯)+ 电控盒(触控屏)
  const pump = mesh(new THREE.BoxGeometry(h.pump.w, h.pump.h, h.pump.w * 0.8), mats.rack);
  pump.name = '真空泵箱';
  pump.position.set(-0.2, h.railY - 0.02, h.railGap + 0.16);
  trolley.add(pump);
  const pumpLamp = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), mats.lampOn, { castShadow: false });
  pumpLamp.name = '真空泵指示灯';
  pumpLamp.position.set(-0.2, h.railY + h.pump.h / 2 - 0.02, h.railGap + 0.2);
  trolley.add(pumpLamp);
  const cab = mesh(new THREE.BoxGeometry(0.2, 0.3, 0.12), mats.rack);
  cab.name = '吊架电控盒';
  cab.position.set(0.26, h.railY - 0.02, h.railGap + 0.14);
  trolley.add(cab);
  const cabScreen = mesh(new THREE.BoxGeometry(0.14, 0.08, 0.02), mats.screen, { castShadow: false });
  cabScreen.position.set(0.26, h.railY + 0.1, h.railGap + 0.21);
  trolley.add(cabScreen);

  g.add(trolley);
  g.position.set(h.x, 0, h.z);
  group.add(g);
  return { trolley, scissor, carrier };
}

// ---------- ⑥-b 合片室环境温湿度监控(T-148) ----------
// 真实依据:PVB 干法合片对温湿度极敏感(温度 18-28℃ / 湿度 18-30%RH);
// 真实玻璃净化车间强制配备壁挂式 T/H LED 数显屏 + 室内传感器探头。
// 本函数构建:①南墙外 T/H LED 数显屏 ②室内西墙温湿度传感器探头
// 关节:screen(CanvasTexture 实时重绘数显)/sensorLed(状态色点,随 status 切换)
// 配套导出 envMonitorTexture(snap, d) 纯函数,主循环每帧调用驱动纹理重绘。
function addEnvMonitor(group, mats) {
  const e = CLEANROOM.envMonitor;
  const g = new THREE.Group();
  g.name = '合片室环境温湿度监控';

  // ① 壁挂 T/H LED 数显屏(南墙外,z=wid/2+0.06,贴墙)
  const display = e.display;
  const screenGrp = new THREE.Group();
  screenGrp.name = '温湿度数显屏';
  screenGrp.position.set(display.x, display.y, display.z);
  // 外壳
  const case_ = mesh(new THREE.BoxGeometry(display.w, display.h, display.t), mats.panel || new THREE.MeshStandardMaterial({ color: display.body }));
  case_.name = '数显屏外壳';
  screenGrp.add(case_);
  // 边框(略凸出于外壳正面)
  const bezel = mesh(new THREE.BoxGeometry(display.w + 0.02, display.h + 0.02, 0.01),
    new THREE.MeshStandardMaterial({ color: display.bezel, metalness: 0.4, roughness: 0.6 }));
  bezel.position.z = display.t / 2 + 0.005;
  screenGrp.add(bezel);
  // LED 屏区(CanvasTexture 实时绘制)
  const tex = makeEnvMonitorTexture({ t: 23, h: 25, setT: e.setT, setH: e.setH, status: 'OK' }, display);
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const screen = mesh(new THREE.PlaneGeometry(display.screenW, display.screenH), screenMat, { castShadow: false });
  screen.position.z = display.t / 2 + 0.011;
  screen.name = '温湿度LED屏';
  screenGrp.add(screen);
  g.add(screenGrp);

  // ② 室内温湿度传感器探头(西墙内,贴墙,高挂)
  const sensor = e.sensor;
  const sensorGrp = new THREE.Group();
  sensorGrp.name = '温湿度传感器探头';
  sensorGrp.position.set(sensor.x, sensor.y, sensor.z);
  // 壁挂小盒
  const box = mesh(new THREE.BoxGeometry(sensor.boxW, sensor.boxH, sensor.boxD),
    new THREE.MeshStandardMaterial({ color: sensor.body, metalness: 0.1, roughness: 0.7 }));
  box.name = '传感器外壳';
  sensorGrp.add(box);
  // 探头杆(自盒底伸出圆柱)
  const probe = mesh(new THREE.CylinderGeometry(sensor.probeR, sensor.probeR, sensor.probeL, 8),
    new THREE.MeshStandardMaterial({ color: sensor.probeColor, metalness: 0.6, roughness: 0.4 }), { castShadow: false });
  probe.position.set(0, -sensor.boxH / 2 - sensor.probeL / 2, 0);
  sensorGrp.add(probe);
  // 状态指示灯(球体,材质引用挂 userData 供主循环驱动 color/emissive)
  const ledMat = new THREE.MeshStandardMaterial({
    color: sensor.ledColor, emissive: sensor.ledColor, emissiveIntensity: 1.0,
    metalness: 0.2, roughness: 0.5,
  });
  const led = mesh(new THREE.SphereGeometry(sensor.ledR, 10, 8), ledMat, { castShadow: false });
  led.position.set(0, sensor.boxH / 2 - 0.02, sensor.boxD / 2 + 0.005);
  led.name = '传感器状态灯';
  sensorGrp.add(led);
  g.add(sensorGrp);

  group.add(g);
  return { screen, screenMat, led, ledMat, screenTexture: tex, group: g };
}

// 数显屏纹理工厂(纯函数 + DOM 守卫)
// 输入:snap {t, h, setT, setH, status} + d 来自 CLEANROOM.envMonitor.display
// 输出:CanvasTexture(主循环可直接替换 material.map,旧纹理需 dispose)
export function envMonitorTexture(snap, d) {
  if (typeof document === 'undefined') return null; // node 环境守卫
  const W = 384, H = 232; // 4:3 高清
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // 屏底
  ctx.fillStyle = hexCSS(d.screenBg);
  ctx.fillRect(0, 0, W, H);
  // 标题
  ctx.fillStyle = hexCSS(d.titleColor);
  ctx.font = '600 18px "Microsoft YaHei", "PingFang SC", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('合片室环境监控', W / 2, 26);
  // 状态色点(右上)
  const statusColors = {
    OK: '#2fae5e', WARN: '#e0b53a', ALARM: '#d54b3a', OFFLINE: '#6a7280',
  };
  const sc = statusColors[snap.status] || statusColors.OFFLINE;
  ctx.fillStyle = sc;
  ctx.beginPath();
  ctx.arc(W - 22, 22, 7, 0, Math.PI * 2);
  ctx.fill();
  // 状态文字
  const statusText = { OK: '正常', WARN: '预警', ALARM: '超限', OFFLINE: '离线' }[snap.status] || '未知';
  ctx.fillStyle = sc;
  ctx.font = '600 12px "Microsoft YaHei", "PingFang SC", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(statusText, W - 36, 26);
  // 温度大数字
  ctx.fillStyle = hexCSS(d.tempColor);
  ctx.font = '700 56px "Consolas", "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(formatNum(snap.t, 1), 24, 100);
  // 温度单位 + 设定值
  ctx.fillStyle = hexCSS(d.setColor);
  ctx.font = '500 14px "Microsoft YaHei", "PingFang SC", monospace';
  ctx.fillText('℃  设定 ' + formatNum(snap.setT, 0), 168, 100);
  // 湿度大数字
  ctx.fillStyle = hexCSS(d.humColor);
  ctx.font = '700 56px "Consolas", "Courier New", monospace';
  ctx.fillText(formatNum(snap.h, 1), 24, 168);
  // 湿度单位 + 设定值
  ctx.fillStyle = hexCSS(d.setColor);
  ctx.font = '500 14px "Microsoft YaHei", "PingFang SC", monospace';
  ctx.fillText('%RH  设定 ' + formatNum(snap.setH, 0), 168, 168);
  // 底部小字:工艺窗口提示
  ctx.fillStyle = hexCSS(d.setColor);
  ctx.font = '500 11px "Microsoft YaHei", "PingFang SC", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('工艺窗口: 18~28℃  /  18~30%RH', W / 2, 210);

  const tex = new (window.THREE || THREE).CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// hex → CSS color helper
function hexCSS(h) {
  return '#' + (h & 0xffffff).toString(16).padStart(6, '0');
}

// 数字格式化(NaN 安全)
function formatNum(v, decimals) {
  if (!Number.isFinite(v)) return '--';
  return v.toFixed(decimals);
}

// 内部首次创建(从 envMonitorTexture 派生,挂在数显屏 mesh 上)
function makeEnvMonitorTexture(snap, d) {
  const tex = envMonitorTexture(snap, d);
  if (!tex) {
    // node 守卫:返回占位纹理(空 CanvasTexture)
    if (typeof document === 'undefined') {
      // 返回一个 fake 占位(不实际渲染,仅满足 setIdle 引用)
      return { dispose() {}, needsUpdate: false, image: { width: 0, height: 0 } };
    }
  }
  return tex;
}

// ---------- 入口:构建夹胶线合片室 ----------
export function createLaminationRoom(scene) {
  const d = CLEANROOM;
  const root = new THREE.Group();
  root.name = '夹胶线合片室';
  const mats = createMaterials();

  addEnclosure(root, mats);
  const fans = addFfu(root, mats);
  addTable(root, mats);
  addStaticBar(root, mats); // MP-08:PVB 膜静电消除棒(铺膜前除静电,真实标配)
  const stack = addStack(root, mats); // 台上夹层单元工件(返回组)
  const spreader = addSpreader(root, mats); // T-104 PVB 胶膜铺摊机(返回关节)
  const hoist = addHoist(root, mats); // T-105 剪式行走吸盘吊架(返回关节)
  addSign(root, mats);
  const doors = addDoors(root, mats); // T-139 双道玻璃移门(南墙入口 + 东墙出口,各 2 扇)
  const envMon = addEnvMonitor(root, mats); // T-148 合片室环境温湿度监控(数显屏 + 传感器)

  // S3 建模真实性:操作侧附件(真实洁净室 100% 配备,缺了像"设备自己在跑没人管")
  // 落位室北侧(相对坐标,见 CLEANROOM.operator;南墙为 AGV 入口移门通道)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '合片室', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '合片室', ...oc });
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
      ffus: fans, // FFU 风机叶轮旋转(洁净室运行示意)
      workpiece: stack, // 台上夹层单元工件组(T-041 显隐接管)
      rolls: spreader.rolls, // T-104 PVB 膜卷 ×3 自转(电动放膜/收膜,相邻反向)
      knife: spreader.knife, // T-104/T-141 切膜刀(沿 X 往复 = 自动横向切割,kn 整体 X 动)
      sheet: spreader.sheet, // T-104 铺摊膜(下垂膜面微动)
      // T-141 切膜刀机构 1:1 形态精修关节:
      //   bladeGroup 切刀组(刀座+立式加热切刀+加热指示灯,可沿 Y 下降 cutY)
      //   pressFoot 压脚(切刀组前下,可沿 Y 独立下降 pressY,先压后切)
      //   cyl 切膜气缸(固定在顶梁下方,不动)
      //   rod 切膜活塞杆(随切刀组 Y 联动,杆长 = 缸底到刀座顶)
      //   heatLamp 加热指示灯(琥珀色,切膜期切到 matOn 高亮)
      bladeGroup: spreader.bladeGroup,
      pressFoot: spreader.pressFoot,
      cyl: spreader.cyl,
      rod: spreader.rod,
      heatLamp: spreader.heatLamp,
      trolley: hoist.trolley, // T-105 行走框架(沿 X 电动行走)
      scissor: hoist.scissor, // T-105 剪式升降臂(交叉臂示意)
      carrier: hoist.carrier, // T-105 吸盘架(沿 Y 气动升降,低位吸/放片)
      // T-139 双道门关节(供主循环按 doorCycle 纯函数驱动):
      //   south.left / south.right:南墙门左/右门扇(沿 X 滑动外推)
      //   east.left / east.right:东墙门左/右门扇(沿 Z 滑动外推)
      //   indL/indR:每道门 × 2 指示灯(开门亮青、关门暗)
      doorSouthL: doors.south.panels[0], doorSouthR: doors.south.panels[1],
      doorEastL: doors.east.panels[0], doorEastR: doors.east.panels[1],
      doorSouthIndL: doors.south.indL, doorSouthIndR: doors.south.indR,
      doorEastIndL: doors.east.indL, doorEastIndR: doors.east.indR,
      // T-148 环境温湿度监控(供主循环按 roomEnvState 驱动纹理重绘 + 状态色):
      //   screen 数显屏 mesh(材质 .map 替换即可更新)
      //   screenMat 数显屏材质(map 引用)
      //   led 传感器状态灯 mesh
      //   ledMat 传感器状态灯材质(color/emissive 切换)
      //   screenTexture 初始纹理
      envScreen: envMon.screen,
      envScreenMat: envMon.screenMat,
      envScreenTex: envMon.screenTexture,
      envLed: envMon.led,
      envLedMat: envMon.ledMat,
      envMonGroup: envMon.group,
    },
  };
}
