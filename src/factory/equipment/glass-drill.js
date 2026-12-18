// 玻璃数控钻孔机(T-127 巡检第 27 项):玻璃深加工厂"打孔区"标准设备
// 组成:① 机身框架(底脚 + 侧板柜体 + 不锈钢工作台面,台面 0.92 与全线等高);
//      ② 钻孔龙门(跨台面:立柱 ×2 + 顶梁,上电主轴挂顶梁下 = 立式安装);
//      ③ 上下对钻电主轴(上钻头组 + 下钻头组,同轴对钻:下钻先钻下平面、
//         上钻再钻上平面,自动补偿;金刚石空心套料钻高速磨削);
//      ③b 扩口吸气锥罩(MP-16:密封连接罩 + 扩口锥罩[罩口朝玻璃] + 侧向输尘软管,
//         挂在上钻头组内随进给升降,负压捕集钻屑玻璃粉;溯源 docs/modeling-provenance.md §3.2#16);
//      ④ 待钻玻璃(台面工作位,带五金安装孔位标记圈,松开段换位微动);
//      ⑤ 定位夹紧(X 向定位挡块 + 上下压脚气缸,钻孔时玻璃固定);
//      ⑥ 冷却水系统(工业冷水机 + 冷却水管 + 钻头喷水环 + 压脚回水盘);
//      ⑦ 电控柜(PLC 触摸屏 + 三色信号灯);
//      ⑧ 自动修钻装置(磨石立柱,钻孔达到数量后刃磨钻头)。
// 去品牌化:参考行业主流玻璃数控钻孔机通用形态(水平工作台 + 龙门上下
// 对钻 + 冷水机 + PLC 触摸屏),不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.drill{upper,lower} 上下对钻电主轴(进给升降 + 高速自转)、
//      joints.sheet 待钻玻璃(换位微动)、joints.clamp 压脚组(夹紧/松开)、
//      joints.screen 触摸屏、joints.lamps 三色信号灯。
import * as THREE from 'three';
import { DRILL } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 钻孔节拍纯函数(夹紧 → 下钻 → 上钻 → 松开换位循环)----------
// 返回:phase 循环相位 0..1、clamp 夹紧 0..1(0 松开 / 1 夹紧)、
//      lower 下钻头进给 0..1(钻下平面)、upper 上钻头进给 0..1(钻上平面)、
//      coolant 冷却水开关 0..1(钻孔期喷淋)、lampIdx 三色灯索引(绿/黄轮换)、
//      sheetX 待钻玻璃换位微动(m,仅松开换位段)。
// 非法/退化配置防御:cycleDur/feed 非有限或 ≤0 → 回退默认值,任何输入
// 不产生 NaN(与 T-093 breakCycle / T-103 butylCycle / T-120 molCycle /
// T-126 bendCycle 同族,node 冒烟全测)。
export function drillCycle(t, cfg) {
  const c = cfg || {};
  const dur = Number.isFinite(c.cycleDur) && c.cycleDur > 0 ? c.cycleDur : 7.0;
  const feed = Number.isFinite(c.feed) && c.feed > 0 ? c.feed : 0.34;
  const amp = Number.isFinite(c.amp) && c.amp > 0 ? c.amp : 0.06;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (((tt % dur) + dur) % dur) / dur; // 相位归一 0..1
  const p = (s, e) => (ph - s) / (e - s); // 段内归一 0..1(ph 在 [s,e])
  const seg = (s, e) => (ph >= s && ph <= e ? Math.min(1, Math.max(0, p(s, e))) : 0);
  // 五段:夹紧(0~0.15)→ 下钻进给(0.15~0.4)→ 上钻进给(0.5~0.75)→
  //      上钻退回(0.75~0.85)→ 松开换位(0.85~1);0.4~0.5 下钻退回保持段
  const clamp = ph < 0.15 ? seg(0, 0.15) : ph >= 0.85 ? 1 - seg(0.85, 1) : 1;
  // 下钻:0.15~0.4 进给至玻璃下平面,0.4~0.5 退回(先钻下平面)
  let lower = 0;
  if (ph < 0.4) {
    lower = ph >= 0.15 ? seg(0.15, 0.4) : 0;
  } else if (ph < 0.5) {
    lower = 1 - seg(0.4, 0.5);
  }
  // 上钻:0.5~0.75 进给钻上平面,0.75~0.85 退回(后钻上平面)
  let upper = 0;
  if (ph >= 0.5) {
    upper = ph < 0.75 ? seg(0.5, 0.75) : ph < 0.85 ? 1 - seg(0.75, 0.85) : 0;
  }
  // 冷却水:钻孔期(0.15~0.85)喷淋,夹紧/换位停
  const coolant = ph >= 0.15 && ph <= 0.85 ? 1 : 0;
  // 三色灯:钻孔期绿灯,夹紧/换位待命黄灯(红灯仅报警,演示不触发)
  const lampIdx = ph >= 0.15 && ph <= 0.85 ? 0 : 1;
  // 待钻玻璃:仅松开换位段(0.85~1)横向移位示下一孔位,钻孔期固定(定位夹紧)
  const sheetX = ph >= 0.85 ? Math.sin(seg(0.85, 1) * Math.PI) * amp : 0;
  return {
    phase: +ph.toFixed(4),
    clamp: +clamp.toFixed(4),
    lower: +lower.toFixed(4),
    upper: +upper.toFixed(4),
    coolant: +coolant.toFixed(4),
    lampIdx,
    sheetX: +sheetX.toFixed(4),
  };
}

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const u = DRILL;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    steel: new THREE.MeshStandardMaterial({ color: u.gantry.color, metalness: 0.7, roughness: 0.3 }),
    motor: new THREE.MeshStandardMaterial({ color: u.spindle.motor, metalness: 0.55, roughness: 0.45 }),
    bit: new THREE.MeshStandardMaterial({ color: u.spindle.bit, metalness: 0.8, roughness: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: u.sheet.color, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.92 }),
    hole: new THREE.MeshStandardMaterial({ color: u.sheet.hole, roughness: 0.5 }),
    clamp: new THREE.MeshStandardMaterial({ color: u.clamp.color, metalness: 0.4, roughness: 0.5 }),
    foot: new THREE.MeshStandardMaterial({ color: u.clamp.color2, metalness: 0.55, roughness: 0.45 }),
    coolant: new THREE.MeshStandardMaterial({ color: u.coolant.color, metalness: 0.5, roughness: 0.5 }),
    water: new THREE.MeshStandardMaterial({ color: u.coolant.water, transparent: true, opacity: 0.75, roughness: 0.15 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    dresser: new THREE.MeshStandardMaterial({ color: u.dresser.color, metalness: 0.5, roughness: 0.5 }),
    stone: new THREE.MeshStandardMaterial({ color: u.dresser.stone, metalness: 0.3, roughness: 0.7 }),
    collector: new THREE.MeshStandardMaterial({ color: u.dust.collector.color, metalness: 0.5, roughness: 0.5 }),
  };
}

// ---------- ① 机身框架(底脚 + 侧板柜体 + 工作台面) ----------
function addFrame(group, mats) {
  const f = DRILL.frame;
  const g = new THREE.Group();
  g.name = '钻孔机机身';

  // 底脚
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const foot = mesh(new THREE.BoxGeometry(0.14, f.baseH, 0.14), mats.leg);
      foot.position.set(sx * (f.len / 2 - 0.3), f.baseH / 2, sz * (f.wid / 2 - 0.35));
      g.add(foot);
    }
  }
  // 侧板柜体(工作台面之下:内藏下钻头组/水箱)
  const body = mesh(new THREE.BoxGeometry(f.len - 0.12, f.h - f.baseH, f.wid - 0.12), mats.body, { receiveShadow: true });
  body.position.set(0, f.baseH + (f.h - f.baseH) / 2, 0);
  g.add(body);
  // 不锈钢工作台面(与全线等高 topY,玻璃水平流转)
  const top = mesh(new THREE.BoxGeometry(f.len, 0.04, f.wid), mats.steel, { receiveShadow: true });
  top.position.set(0, f.topY + 0.02, 0);
  g.add(top);
  // 台面四边边沿(防玻璃滑落,薄条)
  for (const s of [-1, 1]) {
    const railX = mesh(new THREE.BoxGeometry(f.len, 0.05, 0.025), mats.leg);
    railX.position.set(0, f.topY + 0.055, s * (f.wid / 2 - 0.012));
    g.add(railX);
    const railZ = mesh(new THREE.BoxGeometry(0.025, 0.05, f.wid), mats.leg);
    railZ.position.set(s * (f.len / 2 - 0.012), f.topY + 0.055, 0);
    g.add(railZ);
  }
  group.add(g);
}

// ---------- ② 钻孔龙门(跨台面:立柱 ×2 + 顶梁) ----------
function addGantry(group, mats) {
  const gr = DRILL.gantry;
  const g = new THREE.Group();
  g.name = '钻孔龙门';
  // 立柱 ×2(台面南北两侧)
  for (const sz of [-1, 1]) {
    const col = mesh(new THREE.CylinderGeometry(gr.colR, gr.colR * 1.4, gr.colH, 12), mats.steel, { receiveShadow: true });
    col.position.set(0, DRILL.frame.topY + gr.colH / 2, sz * (DRILL.frame.wid / 2 - 0.18));
    g.add(col);
  }
  // 顶梁(跨台面,挂上电主轴)
  const beam = mesh(new THREE.CylinderGeometry(gr.beamR, gr.beamR, gr.beamLen, 12), mats.steel, { receiveShadow: true });
  beam.geometry.rotateZ(Math.PI / 2); // 梁沿 Z(跨台面)
  beam.position.set(0, gr.beamY, 0);
  g.add(beam);
  // 顶梁驱动箱(中间,电主轴安装座)
  const mount = mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), mats.motor);
  mount.position.set(0, gr.beamY - 0.08, 0);
  g.add(mount);
  group.add(g);
}

// ---------- ③ 上下对钻电主轴(同轴对钻:下钻先钻下平面、上钻再钻上平面)----------
function addSpindles(group, mats) {
  const s = DRILL.spindle;
  const cw = DRILL.coolant; // 冷却水环半径在 coolant 块(ringR 不在 spindle;旧 s.ringR=undefined → Torus 默认半径 1 → 2 m 圆环,2026-12-18 全项目审查修)
  const upper = new THREE.Group();
  upper.name = '上钻头组';
  // 电主轴壳体(立式圆柱,挂顶梁下)
  const uBody = mesh(new THREE.CylinderGeometry(s.holderR, s.holderR, s.holder, 12), mats.motor);
  uBody.position.y = -s.holder / 2;
  upper.add(uBody);
  // 金刚石钻头(自壳体下伸,空心套料钻)
  const uBit = mesh(new THREE.CylinderGeometry(s.bitR, s.bitR, s.bitLen, 10), mats.bit);
  uBit.position.y = -(s.holder + s.bitLen / 2);
  upper.add(uBit);
  // 钻头喷水环(钻孔时喷冷却水)
  const uRing = mesh(new THREE.TorusGeometry(cw.ringR, 0.008, 8, 16), mats.coolant, { castShadow: false });
  uRing.position.y = -(s.holder + 0.02);
  upper.add(uRing);
  // MP-16:钻孔位上方扩口吸气锥罩(密封连接罩 + 扩口锥罩 + 输尘软管)
  //   挂在上钻头组内 → 随进给升降,罩口始终对准玻璃钻孔区(官方"随钻头上下")
  addSuctionHood(upper, mats, s);
  upper.position.set(s.x, s.upH, s.z); // 基准高(回位位)
  group.add(upper);

  const lower = new THREE.Group();
  lower.name = '下钻头组';
  const lBody = mesh(new THREE.CylinderGeometry(s.holderR, s.holderR, s.holder, 12), mats.motor);
  lBody.position.y = s.holder / 2;
  lower.add(lBody);
  const lBit = mesh(new THREE.CylinderGeometry(s.bitR, s.bitR, s.bitLen, 10), mats.bit);
  lBit.position.y = s.holder + s.bitLen / 2;
  lower.add(lBit);
  const lRing = mesh(new THREE.TorusGeometry(cw.ringR, 0.008, 8, 16), mats.coolant, { castShadow: false });
  lRing.position.y = s.holder + 0.02;
  lower.add(lRing);
  lower.position.set(s.x, s.downY, s.z); // 基准高(台面下,回位位)
  group.add(lower);

  return { upper, lower };
}

// ---------- 钻头组扩口吸气锥罩(MP-16,U-13 溯源 §3.2#16,台账 docs/modeling-provenance.md) ----------
// 官方依据:专利 CN202520307971"机罩外侧设置**密封连接罩**,密封连接罩下侧安装
//   **扩口吸气锥罩**,钻头穿过至扩口吸气锥罩下侧;密封连接罩侧边接通连通管…收集箱
//   侧边固定抽气风机";专利 CN207578741U"钻头外部套设**防尘罩**,防尘罩侧面设输尘管…
//   防尘罩滑动安装在滑筒上"(随钻头上下)。
// 形态:密封连接罩(套主轴壳体下端)+ 扩口吸气锥罩(上小下大,罩口朝玻璃,罩口唇边
//   加厚)+ 侧向输尘软管;整体挂在上钻头组 → 随进给升降,负压捕集钻屑与玻璃粉。
function addSuctionHood(upper, mats, s) {
  const h = DRILL.dust.hood;
  const g = new THREE.Group();
  g.name = '扩口吸气锥罩';
  const hoodMat = new THREE.MeshStandardMaterial({
    color: h.color, metalness: 0.15, roughness: 0.5,
    transparent: true, opacity: h.opacity, side: THREE.DoubleSide,
  });
  const ductMat = new THREE.MeshStandardMaterial({ color: DRILL.dust.ductColor, metalness: 0.55, roughness: 0.5 });

  // ① 密封连接罩(套在上电主轴壳体中段)
  const sealY = -(s.holder * 0.55);
  const seal = mesh(new THREE.CylinderGeometry(h.sealR, h.sealR, h.sealH, 14), hoodMat, { castShadow: false });
  seal.position.y = sealY;
  g.add(seal);

  // ② 扩口吸气锥罩(上小下大,罩口朝玻璃;钻头穿至罩口下侧)
  const coneY = sealY - h.sealH / 2 - h.coneH / 2;
  const cone = mesh(new THREE.CylinderGeometry(h.coneRTop, h.coneRBot, h.coneH, 16, 1, true), hoodMat, { castShadow: false });
  cone.position.y = coneY;
  g.add(cone);
  // 罩口唇边(加厚一圈,强调罩口)
  const lip = mesh(new THREE.TorusGeometry(h.coneRBot, h.lipR, 6, 18), hoodMat, { castShadow: false });
  lip.rotation.x = Math.PI / 2;
  lip.position.y = coneY - h.coneH / 2;
  g.add(lip);

  // ③ 侧向输尘软管(罩体 → 主机风管;沿 +X 倾出)
  const hose = mesh(new THREE.CylinderGeometry(h.hoseR, h.hoseR, h.hoseLen, 8), ductMat, { castShadow: false });
  hose.rotation.z = Math.PI / 2 - h.hoseTilt; // 沿 X 斜向上引出
  hose.position.set(h.coneRTop + h.hoseLen * 0.35, coneY + h.coneH * 0.2, 0);
  g.add(hose);

  upper.add(g);
  return g;
}

// ---------- ④ 待钻玻璃(台面工作位,带五金安装孔位标记圈) ----------
function addSheet(group, mats) {
  const s = DRILL.sheet;
  const root = new THREE.Group();
  root.name = '待钻玻璃';
  // 玻璃板
  const glass = mesh(new THREE.BoxGeometry(s.w, s.h, s.d), mats.glass, { receiveShadow: true });
  glass.position.set(0, 0, 0);
  root.add(glass);
  // 五金安装孔位标记圈(深色小圆环:把手孔/合页孔示意,钻孔工位)
  const holeGeo = new THREE.TorusGeometry(0.035, 0.006, 6, 12);
  for (const [hx, hz] of [[-0.32, -0.28], [0.32, -0.28], [0, 0.3]]) {
    const ring = mesh(holeGeo, mats.hole, { castShadow: false });
    ring.position.set(hx, s.h / 2 + 0.002, hz);
    ring.rotation.x = -Math.PI / 2;
    root.add(ring);
  }
  root.position.set(s.x, s.y, s.z);
  group.add(root);
  return root;
}

// ---------- ⑤ 定位夹紧(X 向定位挡块 + 上下压脚) ----------
function addClamp(group, mats) {
  const c = DRILL.clamp;
  const g = new THREE.Group();
  g.name = '定位夹紧';
  // X 向定位挡块(台面西端,玻璃靠边定位)
  const stop = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.clamp, { receiveShadow: true });
  stop.position.set(c.x, DRILL.frame.topY + c.h / 2 + 0.02, c.z);
  g.add(stop);
  // 压脚组(上下夹紧玻璃边缘,钻孔时固定)
  const feet = new THREE.Group();
  feet.name = '压脚';
  // 上下压脚须夹持台面高度(topY=0.92)处的玻璃边缘 —— 玻璃中心高 sheet.y≈0.945,
  //   上压脚在下压侧、下压脚在玻璃下缘托持,二者都锚定于台面高度,禁止落到地面下。
  const glassY = DRILL.sheet.y; // 玻璃中心高(台面之上)
  const gapY = (c.gap || 0.07) + c.footH / 2; // 压脚面与玻璃面的间隙换算为中心偏移
  const upperFoot = mesh(new THREE.BoxGeometry(c.footW, c.footH, c.footD), mats.foot);
  upperFoot.position.set(c.x + 0.1, glassY + gapY, c.z);
  feet.add(upperFoot);
  const lowerFoot = mesh(new THREE.BoxGeometry(c.footW, c.footH, c.footD), mats.foot);
  lowerFoot.position.set(c.x + 0.1, glassY - gapY, c.z);
  feet.add(lowerFoot);
  g.add(feet);
  group.add(g);
  return feet;
}

// ---------- ⑥ 冷却水系统(工业冷水机 + 水管 + 回水盘) ----------
function addCoolant(group, mats) {
  const c = DRILL.coolant;
  const g = new THREE.Group();
  g.name = '冷却水箱';
  // 工业冷水机柜(机身内,水箱 + 制冷机组)
  const unit = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.coolant, { receiveShadow: true });
  unit.position.set(c.x, DRILL.frame.baseH + c.h / 2 + 0.05, c.z);
  g.add(unit);
  // 冷水机顶部出风栅格(散热)
  const vent = mesh(new THREE.BoxGeometry(c.w * 0.7, 0.02, c.d * 0.7), mats.steel, { castShadow: false });
  vent.position.set(c.x, DRILL.frame.baseH + c.h + 0.06, c.z);
  g.add(vent);
  // 冷却水管(冷水机 → 钻头喷水环)
  const pipe = mesh(new THREE.CylinderGeometry(c.pipeR, c.pipeR, 1.3, 8), mats.coolant, { castShadow: false });
  pipe.position.set(c.x + 0.1, DRILL.frame.topY + 0.5, c.z + 0.2);
  pipe.geometry.rotateZ(Math.PI / 2);
  g.add(pipe);
  // 压脚回水盘(台面钻孔位下方,废水引流回机架水箱)
  const pan = mesh(new THREE.BoxGeometry(0.4, 0.02, 0.3), mats.steel, { receiveShadow: true });
  pan.position.set(0, DRILL.frame.topY - 0.03, 0);
  g.add(pan);
  const water = mesh(new THREE.BoxGeometry(0.36, 0.01, 0.26), mats.water, { castShadow: false });
  water.position.set(0, DRILL.frame.topY - 0.015, 0);
  g.add(water);
  group.add(g);
}

// ---------- ⑦ 电控柜(PLC 触摸屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = DRILL.cabinet;
  const g = new THREE.Group();
  g.name = '钻孔机电控柜';
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel, { receiveShadow: true });
  body.position.set(c.x, c.h / 2 + 0.15, c.z);
  g.add(body);
  const screen = mesh(new THREE.BoxGeometry(0.26, 0.18, 0.02), mats.screen);
  screen.position.set(c.x + 0.02, c.h * 0.62 + 0.15, c.z + c.d / 2 + 0.01);
  g.add(screen);
  const lamps = [];
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: c.tower[i], emissive: c.tower[i], emissiveIntensity: 0.6, roughness: 0.3 }));
    lamp.position.set(c.x - 0.09 + i * 0.09, c.h + 0.22, c.z);
    g.add(lamp);
    lamps.push(lamp);
  }
  group.add(g);
  return { screen, lamps };
}

// ---------- ⑧ 自动修钻装置(磨石立柱,钻孔达到数量后刃磨钻头) ----------
function addDresser(group, mats) {
  const d = DRILL.dresser;
  const g = new THREE.Group();
  g.name = '自动修钻装置';
  const post = mesh(new THREE.CylinderGeometry(d.postR, d.postR * 1.4, d.postH, 10), mats.dresser, { receiveShadow: true });
  post.position.set(d.x, DRILL.frame.topY + d.postH / 2, d.z);
  g.add(post);
  const stone = mesh(new THREE.CylinderGeometry(d.stoneR, d.stoneR * 0.8, 0.1, 12), mats.stone, { receiveShadow: true });
  stone.position.set(d.x, DRILL.frame.topY + d.postH + 0.06, d.z);
  g.add(stone);
  group.add(g);
}

// ---------- ⑨ 局部除尘系统(T-172 真实化:玻璃粉脉冲吸灰机 + 集尘罩 + 风管) ----------
// 形态:钻孔区集尘罩(半透,罩住上下对钻磨削区防玻璃粉飞扬)+ Z 形风管(罩顶 →
//      机身北侧脉冲除尘器)+ 脉冲除尘器(箱体 + 滤筒 ×2 + 脉冲阀箱 + 灰斗 + 支腿 + 铭牌)。
// 依据(Web 搜索 2026-08-17):b2b 玻璃工业吸尘/玻璃粉脉冲吸灰机 —— 玻璃钻孔设备标配
//      吸尘;"玻璃粉脉冲吸灰机"由 风机 + 滤筒 + 脉冲反吹 + 集尘箱 组成,捕集 0.5~10μm
//      玻璃粉,排放 <2mg/m³,保护工人呼吸健康(矽肺风险);滤芯 3~6 月更换。
function addDust(group, mats) {
  const d = DRILL.dust;
  const f = DRILL.frame;
  const g = new THREE.Group();
  g.name = '钻孔机局部除尘';

  const hoodMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd6, metalness: 0.2, roughness: 0.5, transparent: true, opacity: 0.26, side: THREE.DoubleSide });
  const ductMat = new THREE.MeshStandardMaterial({ color: d.ductColor, metalness: 0.55, roughness: 0.5 });

  // 集尘罩(罩住钻孔区,上下对钻磨削区)
  const hood = mesh(new THREE.BoxGeometry(d.hoodW, d.hoodH, d.hoodD), hoodMat, { castShadow: false });
  hood.position.set(0, f.topY + 0.55, 0); // 罩体中心(包住上电主轴与钻孔接触区)
  g.add(hood);

  // Z 形风管(罩顶 → 机身北侧脉冲除尘器)
  const topY0 = f.topY + 0.55 + d.hoodH / 2; // 罩顶
  const runY = topY0 + 0.25; // 水平段高
  const colZ = d.collector.z;
  const colTopY = f.baseH + d.collector.h; // 除尘器箱体顶
  // 罩顶立管
  const vUp = mesh(new THREE.CylinderGeometry(0.04, 0.04, runY - topY0, 8), ductMat, { castShadow: false });
  vUp.position.set(0, (topY0 + runY) / 2, 0);
  g.add(vUp);
  // 水平段(沿 -Z 到除尘器上方)
  const horiz = mesh(new THREE.CylinderGeometry(0.04, 0.04, Math.abs(colZ), 8), ductMat, { castShadow: false });
  horiz.rotation.x = Math.PI / 2;
  horiz.position.set(0, runY, colZ / 2);
  g.add(horiz);
  // 下行立管(水平段 → 除尘器顶)
  const vDown = mesh(new THREE.CylinderGeometry(0.04, 0.04, runY - colTopY, 8), ductMat, { castShadow: false });
  vDown.position.set(0, (runY + colTopY) / 2, colZ);
  g.add(vDown);

  // 脉冲除尘器(机身北侧地面)
  const c = d.collector;
  const coll = new THREE.Group();
  coll.name = '玻璃粉脉冲除尘器';
  const cx = c.x, cz = c.z, cy = f.baseH + c.h / 2;
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, metalness: 0.3, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x5b6570, metalness: 0.5, roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.5, roughness: 0.5 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.3 });
  // 箱体
  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.collector, { receiveShadow: true });
  box.position.set(cx, cy, cz);
  coll.add(box);
  // 滤筒 ×2(箱体顶,竖直)
  for (const sx of [-0.13, 0.13]) {
    const cart = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 14), steelMat, { castShadow: false });
    cart.position.set(cx + sx, cy + c.h / 2 + 0.17, cz);
    coll.add(cart);
  }
  // 脉冲阀箱(滤筒顶)
  const pulse = mesh(new THREE.BoxGeometry(0.34, 0.08, 0.12), darkMat, { castShadow: false });
  pulse.position.set(cx, cy + c.h / 2 + 0.39, cz);
  coll.add(pulse);
  // 灰斗(箱体下,倒锥)
  const hopper = mesh(new THREE.CylinderGeometry(c.w * 0.4, c.w * 0.18, 0.18, 4), mats.collector, { castShadow: false });
  hopper.position.set(cx, f.baseH - 0.02, cz);
  coll.add(hopper);
  // 支腿 ×4
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = mesh(new THREE.BoxGeometry(0.04, f.baseH, 0.04), legMat, { castShadow: false });
    leg.position.set(cx + sx * (c.w / 2 - 0.07), f.baseH / 2, cz + sz * (c.d / 2 - 0.07));
    coll.add(leg);
  }
  // 铭牌位(浅色饰条,去品牌化)
  const plate = mesh(new THREE.BoxGeometry(c.w * 0.6, 0.1, 0.02), plateMat, { castShadow: false });
  plate.position.set(cx, cy + 0.12, cz + c.d / 2 + 0.01);
  coll.add(plate);
  // MP-16:抽气风机(箱体侧面)+ 密封门(带滤尘网)—— 官方"收集箱侧边固定抽气风机"
  //   "收集箱端口处转动安装密封门,收集箱内侧滑动安装滤尘网"
  const fn = d.fan;
  const fanBody = mesh(new THREE.BoxGeometry(fn.w, fn.h, fn.d), darkMat, { castShadow: false });
  fanBody.position.set(cx - c.w / 2 - fn.w / 2 - 0.01, cy, cz);
  coll.add(fanBody);
  const impeller = mesh(new THREE.CylinderGeometry(fn.impR, fn.impR, 0.02, 14), plateMat, { castShadow: false });
  impeller.rotation.z = Math.PI / 2; // 叶轮面朝 X(风机轴)
  impeller.position.set(cx - c.w / 2 - fn.w - 0.02, cy, cz);
  coll.add(impeller);
  for (const sz of [-1, 1]) {
    const grill = mesh(new THREE.BoxGeometry(0.012, fn.h * 0.7, fn.d * 0.7), plateMat, { castShadow: false });
    grill.position.set(cx - c.w / 2 - fn.w / 2 - 0.01, cy, cz + sz * (fn.d / 2 - 0.02));
    coll.add(grill);
  }
  const dr = d.door;
  const door = mesh(new THREE.BoxGeometry(dr.t, dr.h, dr.w), plateMat, { castShadow: false });
  door.position.set(cx + c.w / 2 + dr.t / 2 + 0.005, cy - 0.05, cz);
  coll.add(door);
  for (const sy of [-1, 1]) {
    const hinge = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6), legMat, { castShadow: false });
    hinge.position.set(cx + c.w / 2 + dr.t + 0.01, cy - 0.05 + sy * (dr.h / 2 - 0.03), cz);
    coll.add(hinge);
  }
  const filterMesh = mesh(new THREE.BoxGeometry(0.008, dr.h * 0.8, dr.w * 0.85), steelMat, { castShadow: false });
  filterMesh.position.set(cx + c.w / 2 - 0.02, cy + 0.1, cz); // 箱内滤尘网(滑装)
  coll.add(filterMesh);
  g.add(coll);

  group.add(g);
}

// ---------- 主构建:createGlassDrill(scene) ----------
export function createGlassDrill(scene) {
  const group = new THREE.Group();
  group.name = '玻璃数控钻孔机';
  const mats = createMaterials();

  addFrame(group, mats);
  addGantry(group, mats);
  const spindles = addSpindles(group, mats);
  const sheet = addSheet(group, mats);
  const clampFeet = addClamp(group, mats);
  addCoolant(group, mats);
  const cab = addCabinet(group, mats);
  addDresser(group, mats);
  addDust(group, mats); // T-172 钻孔机局部除尘(集尘罩 + 脉冲除尘器 + 风管)

  // S3 建模真实性:操作侧附件(真实钻孔机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 DRILL.operator)
  if (DRILL.operator && DRILL.operator.enabled !== false) {
    const oc = DRILL.operator;
    const console1 = createOperatorConsole({ label: '钻孔机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    group.add(console1);
    const station = createPushButtonStation({ label: '钻孔机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    group.add(station);
  }

  // 应用配置落位(切割区东端,掰片台东侧)
  group.position.set(DRILL.pos.x, 0, DRILL.pos.z);
  if (DRILL.pos.ry) group.rotation.y = DRILL.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {
    drill: spindles, // 上下对钻电主轴 {upper, lower}
    sheet,
    clamp: clampFeet, // 压脚组
    screen: cab.screen,
    lamps: cab.lamps,
  };

  return { root: group, joints, scene };
}
