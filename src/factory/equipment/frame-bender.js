// 全自动铝框折弯机(T-126 巡检第 26 项):槽铝式中空玻璃工艺链首站
// "铝间隔条加工 → 灌装分子筛 → 打丁基胶 → 上框 → 合片"的铝框制框设备
// 组成:① 立式机身(工作台面 + 柜体 + 底脚,台面 0.92 与全线等高);
//      ② 数控折弯工作头(柜体东端:立柱 + 伺服电机 + 折弯臂绕垂直轴摆动,
//         弯角一次成型 = 一根铝条折成矩形铝框);
//      ③ 铝条储料槽 ×4(柜体北侧立式槽,竖放铝条原料 = 利江"四条自动
//         储料槽,存放 4-6 米铝条原料");
//      ④ 进料铝条(台面西段:一根直铝条平放进料,东端已弯角示意);
//      ⑤ 成型铝框(台面东端:折弯完成态,与 SPACER.frame 同款矩形铝框);
//      ⑥ 电控柜(PLC 触摸屏 + 三色信号灯);
//      ⑦ 边角料桶(柜体东侧地面:铝条边角料收集,环评"集中收集后外售")。
// 去品牌化:参考行业主流全自动铝框折弯机通用形态(立式机身 + 数控折弯
// 工作头 + 储料槽 + PLC 触摸屏),不含品牌标识。
//      ⑧ 定尺挡料机构(MP-15:挡料架[拖板 + 立式挡板]沿 X 平移定尺 + 双丝杆 + 链传动
//         [链轮 ×2 + 链节 ×9] + 驱动电机/联轴器 + 行程开关 ×2 + 台面标尺)与
//         成品框下料托架(矩形管架 + 顶部圆钢滚轮 ×5[高于侧梁] + 行走轮 ×4)。
//         官方依据:机床网"挡料采用电机传动,**通过链传动带动两丝杆同步移动**,数控系统
//         控制挡料尺寸;电动机带动**挡料架前后移动**,最小读数 0.01mm,**前后行程开关
//         限位**";专利 CN107716656A"工作台上设有**标尺**";折弯机托料轮架"**4-5 个圆钢
//         滚轮设于托架顶部且高于两侧支撑梁**,轴承连接运动自由;支架总成采用**矩形管架
//         结构**;行走轮总成经滚轮与地面导轨连接"。
//         溯源 docs/modeling-provenance.md §3.2#15。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):joints.bender 折弯工作头、joints.strip 进料
//      铝条、joints.frame 成型铝框、joints.screen 触摸屏、joints.lamps 三色信号灯、
//      joints.cutter 断料机构、joints.gaugeSlide/gaugeSprockets/gaugeScrews 定尺挡料、
//      joints.outrigRolls 下料托架滚轮。
import * as THREE from 'three';
import { BENDER } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { createThreeMaterial } from '../../core/pbr-three-bridge.js'; // 第7轮: 铝条/折弯铝框走 aluminum 槽(单一事实源)

// ---------- 折弯节拍纯函数(折弯臂摆动折弯 → 保持 → 回位循环)----------
// 返回:phase 循环相位 0..1、bend 折弯臂摆角(rad,0..bendMax 往复)、
//      stripX 进料铝条微动偏移(m)、lampIdx 三色灯索引(绿/黄轮换)。
// 非法/退化配置防御:cycleDur/bendMax 非有限或 ≤0 → 回退默认值,任何
// 输入不产生 NaN(与 T-093 breakCycle / T-103 butylCycle / T-120 molCycle
// 同族,node 冒烟全测)。
export function bendCycle(t, cfg) {
  const c = cfg || {};
  const dur = Number.isFinite(c.cycleDur) && c.cycleDur > 0 ? c.cycleDur : 4.8;
  const maxBend = Number.isFinite(c.bendMax) && c.bendMax > 0 ? c.bendMax : 0.5;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (((tt % dur) + dur) % dur) / dur; // 相位归一 0..1
  // 折弯臂:摆向折弯(0~0.35,0→maxBend)→ 保持折弯(0.35~0.6)→
  //         回位(0.6~1,maxBend→0),弯角一次成型往复
  let bend = 0;
  if (ph < 0.35) {
    bend = (ph / 0.35) * maxBend; // 匀速摆向
  } else if (ph < 0.6) {
    bend = maxBend; // 折弯保持
  } else {
    bend = ((1 - ph) / 0.4) * maxBend; // 匀速回位
  }
  // 进料铝条微动(伺服进料感:随折弯周期小幅进退)
  const stripX = Math.sin(ph * Math.PI * 2) * 0.02;
  // MP-15 定尺挡料架位置(数控定尺:慢速三角波在 0..gaugeTravel 往返,
  //   表示按铝条长度设定挡料距离;周期 gaugeDur 远长于折弯周期,便于肉眼辨识)
  const gDur = Number.isFinite(c.gaugeDur) && c.gaugeDur > 0 ? c.gaugeDur : 18;
  const gTravel = Number.isFinite(c.gaugeTravel) && c.gaugeTravel > 0 ? c.gaugeTravel : 0.12;
  const gp = (((tt % gDur) + gDur) % gDur) / gDur; // 定尺相位 0..1
  const tri = gp < 0.5 ? gp * 2 : (1 - gp) * 2; // 三角波 0..1..0
  const gaugeX = tri * gTravel;
  // 三色灯:折弯期绿灯,回位/待命期黄灯(红灯仅报警,演示不触发)
  const lampIdx = ph < 0.6 ? 0 : 1;
  return {
    phase: +ph.toFixed(4),
    bend: +bend.toFixed(4),
    stripX: +stripX.toFixed(4),
    lampIdx,
    gaugeX: +gaugeX.toFixed(4),
  };
}

// ---------- T-140 断料节拍纯函数(切刀下切 → 保压 → 抬起循环) ----------
// 返回:phase 循环相位 0..1、bladeY 切刀组 Y 偏移(m,0=待命高位,
//      -travel=剪切最低位)、rodY 活塞杆 Y 偏移(随切刀下移压缩量)、
//      lampIdx 三色灯索引(待命绿 / 剪切红 / 复位黄)。
// 节拍(典型液压断料):待命(0~0.4)→ 下降(0.4~0.6,0→-travel)→
//      保压(0.6~0.75,恒 -travel)→ 抬起(0.75~1,-travel→0)。
// 非法/退化配置防御:cutDur/cutTravel 非有限或 ≤0 → 回退默认值,
//      任何输入不产生 NaN(与 bendCycle / breakCycle / butylCycle 同族)。
export function cutCycle(t, cfg) {
  const c = cfg || {};
  const dur = Number.isFinite(c.cutDur) && c.cutDur > 0 ? c.cutDur : 4.8;
  const travel = Number.isFinite(c.cutTravel) && c.cutTravel > 0 ? c.cutTravel : 0.18;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (((tt % dur) + dur) % dur) / dur; // 相位归一 0..1
  // 三段:待命 / 下降 / 保压 / 抬起
  let bladeY = 0;
  if (ph < 0.4) {
    bladeY = 0; // 待命高位
  } else if (ph < 0.6) {
    // 下降(smoothstep 缓动,贴近液压真实下切)
    const u = (ph - 0.4) / 0.2;
    const s = u * u * (3 - 2 * u); // smoothstep
    bladeY = -travel * s;
  } else if (ph < 0.75) {
    bladeY = -travel; // 保压(剪切)
  } else {
    // 抬起
    const u = (ph - 0.75) / 0.25;
    const s = u * u * (3 - 2 * u);
    bladeY = -travel * (1 - s);
  }
  // 活塞杆随切刀下移(切刀降 → 活塞杆相对缸体伸出)
  const rodY = -bladeY; // 切刀降下 0.18m,活塞杆相对缸顶伸出 0.18m
  // 三色灯:待命 0 绿 / 剪切 2 红 / 抬起 1 黄
  let lampIdx = 0;
  if (ph >= 0.4 && ph < 0.75) lampIdx = 2; // 下降+保压期:红
  else if (ph >= 0.75) lampIdx = 1; // 抬起期:黄
  return {
    phase: +ph.toFixed(4),
    bladeY: +bladeY.toFixed(4),
    rodY: +rodY.toFixed(4),
    lampIdx,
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
  const u = BENDER;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    steel: new THREE.MeshStandardMaterial({ color: u.bend.color, metalness: 0.7, roughness: 0.3 }),
    motor: new THREE.MeshStandardMaterial({ color: u.bend.motor, metalness: 0.55, roughness: 0.45 }),
    stock: new THREE.MeshStandardMaterial({ color: u.stock.color, metalness: 0.4, roughness: 0.55 }),
    // 第7轮: 进料铝条/折弯成型铝框走 PBR 材质槽 aluminum(单一事实源 = pbr-materials.js,不自写 color/metalness/roughness)
    alu: createThreeMaterial('aluminum'),
    corner: new THREE.MeshStandardMaterial({ color: u.frameW.corner, metalness: 0.8, roughness: 0.35 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    scrap: new THREE.MeshStandardMaterial({ color: u.scrap.color, metalness: 0.5, roughness: 0.5 }),
    rim: new THREE.MeshStandardMaterial({ color: u.scrap.rim, metalness: 0.4, roughness: 0.45 }),
    // MP-15:定尺挡料机构(挡板/拖板/丝杆/链轮 + 电机)与成品框下料托架(管架/圆钢滚轮/行走轮)
    gauge: new THREE.MeshStandardMaterial({ color: u.gauge.color, metalness: 0.75, roughness: 0.3 }),
    gaugeSteel: new THREE.MeshStandardMaterial({ color: u.gauge.steel, metalness: 0.78, roughness: 0.28 }),
    gaugeMotor: new THREE.MeshStandardMaterial({ color: u.gauge.motor, metalness: 0.55, roughness: 0.45 }),
    gaugeHot: new THREE.MeshBasicMaterial({ color: u.gauge.hot }),
    outrig: new THREE.MeshStandardMaterial({ color: u.outrig.color, metalness: 0.6, roughness: 0.45 }),
    outrigRoll: new THREE.MeshStandardMaterial({ color: u.outrig.roll, metalness: 0.8, roughness: 0.3 }),
    outrigCaster: new THREE.MeshStandardMaterial({ color: u.outrig.caster, roughness: 0.7 }),
    // T-140 断料机构材质
    cutterPost: new THREE.MeshStandardMaterial({ color: 0x6b7682, metalness: 0.7, roughness: 0.3 }),
    cutterBlade: new THREE.MeshStandardMaterial({ color: u.cutter.blade.color, metalness: 0.85, roughness: 0.2 }),
    cutterAnvil: new THREE.MeshStandardMaterial({ color: u.cutter.anvil.color, metalness: 0.65, roughness: 0.4 }),
    cutterCyl: new THREE.MeshStandardMaterial({ color: u.cutter.cyl.color, metalness: 0.7, roughness: 0.3 }),
    cutterRod: new THREE.MeshStandardMaterial({ color: u.cutter.cyl.rod, metalness: 0.85, roughness: 0.2 }),
    // 复位弹簧(盘簧简化,黄色弹簧钢)
    spring: new THREE.MeshStandardMaterial({ color: 0xc8a83a, metalness: 0.6, roughness: 0.4 }),
    // 废料滑板(浅斜板,接切落段滑入边角料桶)
    chute: new THREE.MeshStandardMaterial({ color: 0x7a8693, metalness: 0.55, roughness: 0.5 }),
  };
}

// ---------- ① 立式机身(工作台面 + 柜体 + 底脚) ----------
function addFrame(group, mats) {
  const f = BENDER.frame;
  const g = new THREE.Group();
  g.name = '折弯机机身';

  // 底脚
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const foot = mesh(new THREE.BoxGeometry(0.12, f.baseH, 0.12), mats.leg);
      foot.position.set(sx * (f.len / 2 - 0.28), f.baseH / 2, sz * (f.wid / 2 - 0.32));
      g.add(foot);
    }
  }
  // 柜体下部面板(工作台面之下)
  const body = mesh(new THREE.BoxGeometry(f.len - 0.1, f.topY - f.baseH, f.wid - 0.1), mats.body, { receiveShadow: true });
  body.position.set(0, f.baseH + (f.topY - f.baseH) / 2, 0);
  g.add(body);
  // 不锈钢工作台面(与全线等高 topY,铝条/铝框流转)
  const top = mesh(new THREE.BoxGeometry(f.len, 0.04, f.wid), mats.steel, { receiveShadow: true });
  top.position.set(0, f.topY + 0.02, 0);
  g.add(top);
  // 台面边沿护栏(南侧,防铝条滑落;北侧留给储料槽)
  const rail = mesh(new THREE.BoxGeometry(f.len, 0.06, 0.03), mats.leg);
  rail.position.set(0, f.topY + 0.06, f.wid / 2 - 0.02);
  g.add(rail);
  group.add(g);
}

// ---------- ② 数控折弯工作头(立柱 + 伺服电机 + 折弯臂) ----------
function addBender(group, mats) {
  const b = BENDER.bend;
  const root = new THREE.Group();
  root.name = '折弯工作头';

  // 折弯立柱(自台面立起)
  const post = mesh(new THREE.CylinderGeometry(b.postR, b.postR * 1.3, b.postH, 12), mats.steel, { receiveShadow: true });
  post.position.set(0, b.postH / 2, 0);
  root.add(post);
  // 立柱底座法兰
  const flange = mesh(new THREE.CylinderGeometry(b.postR * 2.2, b.postR * 2.2, 0.05, 12), mats.leg);
  flange.position.set(0, 0.05, 0);
  root.add(flange);
  // 伺服电机(立柱顶,折弯角度数控)
  const motor = mesh(new THREE.CylinderGeometry(b.postR * 1.7, b.postR * 1.7, 0.16, 12), mats.motor);
  motor.position.set(0, b.postH + 0.08, 0);
  root.add(motor);
  // 折弯臂(水平,绕立柱顶垂直轴摆动 = 弯角一次成型)
  const arm = mesh(new THREE.CylinderGeometry(b.armR, b.armR, b.armLen, 10), mats.steel);
  arm.geometry.rotateZ(Math.PI / 2); // 臂沿 X(本地,随摆动组旋转)
  arm.position.set(b.armLen / 2, b.postH + 0.08, 0);
  root.add(arm);
  // 折弯压头(臂端,压铝条弯角)
  const pad = mesh(new THREE.CylinderGeometry(b.armR * 1.6, b.armR * 1.6, 0.07, 10), mats.motor);
  pad.position.set(b.armLen, b.postH + 0.08, 0);
  root.add(pad);

  // 摆动组(折弯臂绕 Y 旋转,动画每帧覆盖 rotation.y)
  const pivot = new THREE.Group();
  pivot.name = '折弯臂';
  pivot.add(arm);
  pivot.add(pad);
  pivot.position.set(0, 0, 0);
  root.add(pivot);

  // 初始位:立柱位于台面东端工作位(折弯头基准高 = 台面)
  root.position.set(b.x, BENDER.frame.topY, b.z);
  group.add(root);
  return { root, pivot };
}

// ---------- ③ 铝条储料槽 ×4(竖放铝条原料) ----------
function addStock(group, mats) {
  const s = BENDER.stock;
  const g = new THREE.Group();
  g.name = '铝条储料槽';
  const slots = [];
  for (let i = 0; i < s.count; i++) {
    const slot = mesh(new THREE.BoxGeometry(s.w, s.h, s.d), mats.stock, { receiveShadow: true });
    slot.position.set(s.x0 + i * s.dx, s.h / 2, s.z);
    g.add(slot);
    // 槽内竖放铝条(露头,各槽错高示不同规格)
    const bar = mesh(new THREE.BoxGeometry(0.02, s.barH, 0.02), mats.alu, { castShadow: false });
    bar.position.set(s.x0 + i * s.dx, s.h + s.barH / 2 - 0.1 - (i % 2) * 0.08, s.z);
    g.add(bar);
    slots.push(slot);
  }
  group.add(g);
  return slots;
}

// ---------- ④ 进料铝条(台面西段,东端已弯角 = 弯角一次成型) ----------
function addStrip(group, mats) {
  const s = BENDER.strip;
  const root = new THREE.Group();
  root.name = '进料铝条';
  // 直铝条(平放台面,沿 X 进料)
  const bar = mesh(new THREE.BoxGeometry(s.len, s.h, s.w), mats.alu, { receiveShadow: true });
  bar.position.set(0, 0, 0);
  root.add(bar);
  // 铝条端部弯角段(西端已折弯 90°:垂直短段示意弯角一次成型)
  const bent = mesh(new THREE.BoxGeometry(s.h, 0.18, s.w), mats.alu, { castShadow: false });
  bent.position.set(s.len / 2 - s.h / 2, 0.09, 0);
  root.add(bent);
  root.position.set(s.x, s.y, s.z);
  group.add(root);
  return root;
}

// ---------- ⑤ 成型铝框(折弯完成态,与 SPACER.frame 同款) ----------
function addFrameWork(group, mats) {
  const w = BENDER.frameW;
  const g = new THREE.Group();
  g.name = '成型铝框';
  const y = w.y + w.h / 2; // 框中心高(置于台面之上)

  // 铝框四边(外条 + 内条夹空腔:每边两条铝条 + 两端角码)
  const barGeo = new THREE.BoxGeometry(w.bar, w.h, w.len - 2 * w.bar);
  const barGeoZ = new THREE.BoxGeometry(w.wid - 2 * w.bar, w.h, w.bar);
  for (const s of [-1, 1]) {
    for (const inner of [0, 1]) {
      const bar = mesh(barGeo, mats.alu, { receiveShadow: true });
      bar.position.set(0, y, s * (w.wid / 2 - (inner ? w.bar : 0)));
      g.add(bar);
    }
  }
  for (const s of [-1, 1]) {
    for (const inner of [0, 1]) {
      const bar = mesh(barGeoZ, mats.alu, { receiveShadow: true });
      bar.position.set(s * (w.len / 2 - (inner ? w.bar : 0)), y, 0);
      g.add(bar);
    }
  }
  // 四角角码
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = mesh(new THREE.BoxGeometry(w.bar, w.h, w.bar), mats.corner);
      c.position.set(sx * (w.len / 2 - w.bar / 2), y, sz * (w.wid / 2 - w.bar / 2));
      g.add(c);
    }
  }
  g.position.set(w.x, 0, w.z);
  group.add(g);
}

// ---------- ⑥ 电控柜(PLC 触摸屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = BENDER.cabinet;
  const g = new THREE.Group();
  g.name = '折弯机电控柜';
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

// ---------- ⑦ 边角料桶(铝条边角料收集) ----------
function addScrap(group, mats) {
  const s = BENDER.scrap;
  const g = new THREE.Group();
  g.name = '边角料桶';
  const drum = mesh(new THREE.CylinderGeometry(s.r, s.r * 0.85, s.h, 14), mats.scrap, { receiveShadow: true });
  drum.position.set(s.x, s.h / 2, s.z);
  g.add(drum);
  // 桶口警示条(黄,目视化)
  const rim = mesh(new THREE.CylinderGeometry(s.r * 0.97, s.r * 0.97, 0.05, 14), mats.rim, { castShadow: false });
  rim.position.set(s.x, s.h - 0.025, s.z);
  g.add(rim);
  // 桶内边角料(数根短铝条头示意)
  for (let i = 0; i < 3; i++) {
    const bit = mesh(new THREE.BoxGeometry(0.12, 0.015, 0.015), mats.alu, { castShadow: false });
    bit.position.set(s.x - 0.06 + i * 0.05, s.h - 0.09 + (i % 2) * 0.025, s.z);
    bit.rotation.y = 0.5 + i * 0.4;
    g.add(bit);
  }
  group.add(g);
}

// ---------- 定尺挡料机构(MP-15,U-13 溯源 §3.2#15,台账 docs/modeling-provenance.md) ----------
// 官方依据:机床网"折弯机挡料采用电机传动,**通过链传动带动两丝杆同步移动**,数控
//   系统控制挡料尺寸";"工作台部分由按钮盒操纵,使电动机带动**挡料架前后移动**,最小
//   读数 0.01mm,**前后位置均有行程开关限位**";专利 CN107716656A"工作台上设有**标尺**"。
// 形态:挡料架(挡板 + 拖板,沿 X 微调定尺)+ 双丝杆 + 链传动(双链轮 + 链节闭环)
//   + 驱动电机(带联轴器)+ 行程开关 ×2 + 台面标尺(定尺读数)。
function addGauge(group, mats) {
  const q = BENDER.gauge;
  const g = new THREE.Group();
  g.name = '定尺挡料机构';

  // 挡料架(拖板 + 立式挡板;沿 X 平移定尺 —— 主循环改变 slide.position.x)
  const slide = new THREE.Group();
  slide.name = '挡料架';
  const carriage = mesh(new THREE.BoxGeometry(q.carriageW, q.carriageH, q.carriageD), mats.gauge);
  slide.add(carriage);
  const plate = mesh(new THREE.BoxGeometry(q.plateW, q.plateH, q.plateD), mats.gauge);
  plate.position.set(q.carriageW / 2 + q.plateW / 2, q.plateH / 2, 0);
  slide.add(plate);
  slide.position.set(q.x, q.y - q.carriageH / 2, q.z);
  g.add(slide);

  // 双丝杆(沿 X,同步转动驱动挡料架)+ 丝杆端座
  const screws = [];
  for (const sz of [-1, 1]) {
    const screw = mesh(new THREE.CylinderGeometry(q.screwR, q.screwR, q.screwLen, 8), mats.gaugeSteel);
    screw.rotation.z = Math.PI / 2; // 轴沿 X
    screw.position.set(q.x + 0.28, q.y - q.carriageH, q.z + sz * 0.09);
    g.add(screw);
    screws.push(screw);
    const seat = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), mats.gaugeSteel);
    seat.position.set(q.x + 0.28 + q.screwLen / 2, q.y - q.carriageH, q.z + sz * 0.09);
    g.add(seat);
  }

  // 链传动(双链轮 + 链节闭环:电机侧经链传动带动两丝杆同步)
  const sprockets = [];
  for (const sx of [-1, 1]) {
    const sp = mesh(new THREE.CylinderGeometry(q.sprocketR, q.sprocketR, q.sprocketT, 12), mats.gaugeSteel);
    sp.rotation.x = Math.PI / 2; // 轴沿 Z(链轮面朝 X)
    sp.position.set(q.x + 0.28 + sx * 0.19, q.y - q.carriageH - 0.06, q.z);
    g.add(sp);
    sprockets.push(sp);
  }
  const linkGeo = new THREE.BoxGeometry(q.chainPitch * 0.72, 0.012, 0.012);
  const chainIM = new THREE.InstancedMesh(linkGeo, mats.gaugeSteel, q.chainN);
  const span = q.chainPitch * q.chainN;
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < q.chainN; i++) {
    m4.makeTranslation(q.x + 0.28 - span / 2 + (i + 0.5) * q.chainPitch, q.y - q.carriageH - 0.06, q.z);
    chainIM.setMatrixAt(i, m4);
  }
  chainIM.instanceMatrix.needsUpdate = true;
  g.add(chainIM);

  // 驱动电机(链轮侧,带联轴器)
  const motor = mesh(new THREE.BoxGeometry(q.motorW, q.motorH, q.motorD), mats.gaugeMotor);
  motor.position.set(q.x + 0.28 + 0.19 + 0.12, q.y - q.carriageH - 0.06, q.z);
  g.add(motor);
  const coupling = mesh(new THREE.CylinderGeometry(q.sprocketR * 0.4, q.sprocketR * 0.4, 0.06, 10), mats.gaugeSteel);
  coupling.rotation.z = Math.PI / 2;
  coupling.position.set(q.x + 0.28 + 0.19 + 0.06, q.y - q.carriageH - 0.06, q.z);
  g.add(coupling);

  // 行程开关 ×2(前后限位,触点暖橙)
  for (const sx of [-1, 1]) {
    const sw = mesh(new THREE.BoxGeometry(q.limitW, q.limitH, q.limitD), mats.gaugeMotor);
    sw.position.set(q.x + sx * (q.travel + 0.06), q.y - q.carriageH - 0.03, q.z);
    g.add(sw);
    const dot = mesh(new THREE.BoxGeometry(0.008, q.limitH * 0.5, q.limitD * 0.5), mats.gaugeHot, { castShadow: false });
    dot.position.set(sw.position.x, sw.position.y, sw.position.z) ;
    g.add(dot);
  }

  // 台面标尺(定尺读数条)
  const ruler = mesh(new THREE.BoxGeometry(q.rulerLen, 0.01, q.rulerW), mats.gaugeSteel);
  ruler.position.set(q.x + 0.35, q.y - q.carriageH - 0.012, q.z + q.carriageD / 2 + 0.02);
  g.add(ruler);

  group.add(g);
  return { root: g, slide, sprockets, screws };
}

// ---------- 成品框下料托架(MP-15,出料端) ----------
// 官方依据:折弯机"托料轮架由 **4-5 个圆钢滚轮**组成,滚轮设置在托料轮架顶部,
//   **高于两侧支撑梁**,滚轮之间通过轴承连接,运动自由,推片料轻快";"支架总成采用
//   **矩形管架结构**";"行走轮总成通过滚轮与地面导轨连接"。
// 形态:矩形管架(四腿 + 边框梁)+ 顶部圆钢滚轮 ×5(高于侧梁)+ 行走轮 ×4。
function addOutrig(group, mats) {
  const o = BENDER.outrig;
  const g = new THREE.Group();
  g.name = '成品框下料托架';

  // 矩形管架:四腿
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(o.tube, o.h, o.tube), mats.outrig);
      leg.position.set(o.x + sx * (o.w / 2 - o.tube / 2), o.h / 2, o.z + sz * (o.d / 2 - o.tube / 2));
      g.add(leg);
    }
  }
  // 边框梁(东西 ×2 + 南北 ×2)
  for (const sz of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(o.w, o.tube, o.tube), mats.outrig);
    beam.position.set(o.x, o.h - o.tube / 2, o.z + sz * (o.d / 2 - o.tube / 2));
    g.add(beam);
  }
  for (const sx of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(o.tube, o.tube, o.d - o.tube * 2), mats.outrig);
    beam.position.set(o.x + sx * (o.w / 2 - o.tube / 2), o.h - o.tube * 1.5, o.z);
    g.add(beam);
  }
  // 顶部圆钢滚轮 ×5(轴沿 Z,高于侧梁;主循环驱动自转)
  const rolls = [];
  for (let i = 0; i < o.rollN; i++) {
    const holder = new THREE.Group(); // 定向组:local Y → 世界 Z(滚轮轴)
    holder.rotation.x = Math.PI / 2;
    const roll = mesh(new THREE.CylinderGeometry(o.rollR, o.rollR, o.rollLen, 12), mats.outrigRoll);
    holder.add(roll);
    holder.position.set(o.x - ((o.rollN - 1) / 2) * o.rollGap + i * o.rollGap, o.h + o.rollR, o.z);
    g.add(holder);
    rolls.push(roll);
  }
  // 行走轮 ×4(万向轮)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const caster = mesh(new THREE.CylinderGeometry(o.casterR, o.casterR, o.casterT, 10), mats.outrigCaster);
      caster.rotation.z = Math.PI / 2; // 轮轴沿 X
      caster.position.set(o.x + sx * (o.w / 2 - 0.06), o.casterR, o.z + sz * (o.d / 2 - 0.06));
      g.add(caster);
    }
  }

  group.add(g);
  return { root: g, rolls };
}

// ---------- T-140 ⑧ 断料机构(济南利江"铝框完成自动断料") ----------
// 组成:① 砧板(台面东端固定下砧,切刀下降剪切位置) + ② 两根导向立柱
//      (跨 z=±0.18 引导切刀组垂直下降) + ③ 上切刀组(横跨两立柱之间,
//      含切刀片 + 切刀座 + 复位弹簧 ×4) + ④ 液压缸(立柱顶上方,驱动
//      切刀组下降) + ⑤ 活塞杆(自缸体伸向切刀组,长度随切刀下移变化) +
//      ⑥ 废料滑板(切落段导向滑入边角料桶)。
// 关节(供 T-035 骨骼封装 / 巡检探针):joints.cutter{root,bladeGroup,rod,
//      anvil} —— bladeGroup 沿 Y 偏移(0=待命高位,-travel=剪切最低位),
//      活塞杆 position.y 同步 = baseY + rodY(伸长)。
function addCutter(group, mats) {
  const c = BENDER.cutter;
  const g = new THREE.Group();
  g.name = '断料机构';

  // ① 砧板(台面东端固定下砧,平放,顶面 y = anvilY)
  const anvil = mesh(
    new THREE.BoxGeometry(c.anvil.w, c.anvil.h, c.anvil.d),
    mats.cutterAnvil,
    { receiveShadow: true }
  );
  anvil.position.set(c.postX, BENDER.frame.topY + c.anvil.h / 2, 0);
  anvil.name = '砧板';
  g.add(anvil);

  // ② 两根导向立柱(自砧板两侧立起,引导切刀组垂直下降)
  for (const sz of c.postZs) {
    const post = mesh(
      new THREE.CylinderGeometry(c.postR, c.postR, c.postH, 10),
      mats.cutterPost,
      { receiveShadow: true }
    );
    post.position.set(c.postX, BENDER.frame.topY + c.postH / 2, sz);
    post.name = '导向立柱';
    g.add(post);
    // 立柱底座法兰(小圆盘贴台面)
    const flange = mesh(
      new THREE.CylinderGeometry(c.postR * 2.2, c.postR * 2.2, 0.025, 10),
      mats.cutterPost,
      { castShadow: false }
    );
    flange.position.set(c.postX, BENDER.frame.topY + 0.0125, sz);
    g.add(flange);
    // 立柱顶端导向套(切刀组沿其滑动的套筒)
    const sleeve = mesh(
      new THREE.CylinderGeometry(c.postR * 1.7, c.postR * 1.7, 0.06, 10),
      mats.cutterCyl,
      { castShadow: false }
    );
    sleeve.position.set(c.postX, BENDER.frame.topY + c.postH - 0.03, sz);
    g.add(sleeve);
  }

  // ③ 上切刀组(横跨两立柱之间,含切刀片 + 切刀座 + 复位弹簧)
  const bladeGroup = new THREE.Group();
  bladeGroup.name = '切刀组';
  // 切刀座(横梁,连两立柱)
  const seat = mesh(
    new THREE.BoxGeometry(0.08, 0.04, 0.5),
    mats.cutterCyl,
    { receiveShadow: true }
  );
  seat.position.set(0, -0.02, 0);
  bladeGroup.add(seat);
  // 切刀片(下沿切割刃,贴砧板上沿)
  const blade = mesh(
    new THREE.BoxGeometry(c.blade.w, c.blade.h, c.blade.d),
    mats.cutterBlade,
    { receiveShadow: true }
  );
  blade.position.set(0, -c.idle.cutTravel - c.blade.h / 2 - 0.04, 0); // 切刀下沿对准砧板上沿(下切后切到位)
  bladeGroup.add(blade);
  // 切刀座上方的弹簧 ×2(每根立柱顶各 1,盘簧简化:圆环堆叠)
  for (const sz of c.postZs) {
    for (let s = 0; s < 4; s++) {
      const ring = mesh(
        new THREE.TorusGeometry(0.025, 0.005, 6, 12),
        mats.spring,
        { castShadow: false }
      );
      ring.position.set(0, 0.04 + s * 0.012, sz);
      ring.rotation.x = Math.PI / 2;
      bladeGroup.add(ring);
    }
  }
  // 初始位:切刀组位于立柱顶(待命高位)
  bladeGroup.position.set(c.postX, BENDER.frame.topY + c.postH - 0.05, 0);
  g.add(bladeGroup);

  // ④ 液压缸(两立柱顶之间的横梁上方,缸体居中)
  const cylY = BENDER.frame.topY + c.postH + c.cyl.h / 2 + 0.05; // 缸体在立柱顶 + 间隙 + 自身半高
  const cyl = mesh(
    new THREE.CylinderGeometry(c.cyl.r, c.cyl.r, c.cyl.h, 12),
    mats.cutterCyl,
    { receiveShadow: true }
  );
  cyl.position.set(c.postX, cylY, 0);
  cyl.name = '液压缸';
  g.add(cyl);
  // 缸顶/缸底固定法兰
  const cylCapTop = mesh(
    new THREE.CylinderGeometry(c.cyl.r * 1.3, c.cyl.r * 1.3, 0.02, 12),
    mats.cutterCyl,
    { castShadow: false }
  );
  cylCapTop.position.set(c.postX, cylY + c.cyl.h / 2 + 0.01, 0);
  g.add(cylCapTop);

  // ⑤ 活塞杆(自缸体下端伸向切刀组,随切刀下移压缩量 = rodY)
  // 活塞杆顶端固定在缸体底部,杆底端固定在切刀组顶部:
  //   切刀组 y = baseY(待命) + bladeY(负)
  //   活塞杆长 = cyl.bottom - bladeGroup.top ≈ 常量;此处建模为
  //   杆随切刀组同步平移 + 杆底部 + 顶部 = 切刀组顶部,杆底部锚定
  //   缸底(切刀下降时杆相对缸体被拉出,杆 y 偏移 = -bladeY 即 +rodY)
  const rod = mesh(
    new THREE.CylinderGeometry(c.cyl.rodR, c.cyl.rodR, c.cyl.rodH, 10),
    mats.cutterRod,
    { castShadow: true }
  );
  // 活塞杆顶端 = 缸体底(固定)
  // 活塞杆底端 = 切刀组顶(动)
  // 平均 y = (cyl.bottom + bladeGroup.top) / 2
  const cylBottom = cylY - c.cyl.h / 2;
  const bladeGroupTop = BENDER.frame.topY + c.postH - 0.05; // 待命位
  const rodMidY = (cylBottom + bladeGroupTop) / 2;
  rod.position.set(c.postX, rodMidY, 0);
  rod.name = '活塞杆';
  g.add(rod);

  // ⑥ 废料滑板(砧板东端向边角料桶的浅斜板,接切落段)
  // 滑板从砧板东端(切刀位)斜向延伸至边角料桶(x = BENDER.scrap.x = 1.05)
  const scrapX = BENDER.scrap.x; // 1.05
  const scrapR = BENDER.scrap.r; // 0.22
  const chuteX0 = c.postX + c.anvil.d / 2 + 0.04; // 滑板起点(砧板东端 + 0.04m 间隙)
  const chuteX1 = scrapX - scrapR * 0.7; // 滑板终点(边角料桶西缘)
  const chuteLen = Math.max(chuteX1 - chuteX0, 0.05);
  const chute = mesh(
    new THREE.BoxGeometry(chuteLen, 0.012, 0.32),
    mats.chute,
    { receiveShadow: true }
  );
  // 滑板中点
  const chuteMidX = (chuteX0 + chuteX1) / 2;
  const chuteY = BENDER.frame.topY + 0.04; // 略高于砧板面
  chute.position.set(chuteMidX, chuteY, 0);
  chute.rotation.z = -0.12; // 微斜(西高东低,边角料滑入桶)
  chute.name = '废料滑板';
  g.add(chute);
  // 滑板两侧挡边(防边角料滚落)
  for (const sz of [-0.155, 0.155]) {
    const side = mesh(
      new THREE.BoxGeometry(chuteLen, 0.025, 0.012),
      mats.cutterAnvil,
      { castShadow: false }
    );
    side.position.set(chuteMidX, chuteY + 0.02, sz);
    side.rotation.z = -0.12;
    g.add(side);
  }

  group.add(g);
  return {
    root: g,
    bladeGroup,
    rod,
    anvil,
    cyl,
    chute,
  };
}

// ---------- 主构建:createFrameBender(scene) ----------
export function createFrameBender(scene) {
  const group = new THREE.Group();
  group.name = '铝框折弯机';
  const mats = createMaterials();

  addFrame(group, mats);
  const bender = addBender(group, mats);
  addStock(group, mats);
  const strip = addStrip(group, mats);
  addFrameWork(group, mats);
  const cab = addCabinet(group, mats);
  addScrap(group, mats);
  const cutter = addCutter(group, mats); // T-140 断料机构
  const gauge = addGauge(group, mats); // MP-15:定尺挡料机构(进料端)
  const outrig = addOutrig(group, mats); // MP-15:成品框下料托架(出料端)

  // S3 建模真实性:操作侧附件(真实铝框折弯机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 BENDER.operator)
  if (BENDER.operator && BENDER.operator.enabled !== false) {
    const oc = BENDER.operator;
    const console1 = createOperatorConsole({ label: '铝框折弯机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    group.add(console1);
    const station = createPushButtonStation({ label: '铝框折弯机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    group.add(station);
  }

  // 应用配置落位(铝框准备区,灌装机西侧同排)
  group.position.set(BENDER.pos.x, 0, BENDER.pos.z);
  if (BENDER.pos.ry) group.rotation.y = BENDER.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {
    bender, // 折弯工作头 {root, pivot}
    strip,
    frame: null,
    screen: cab.screen,
    lamps: cab.lamps,
    cutter, // T-140 断料机构 {root, bladeGroup, rod, anvil, cyl, chute}
    gaugeSlide: gauge.slide, // MP-15:挡料架(主循环按 gaugeX 平移定尺)
    gaugeSprockets: gauge.sprockets, // MP-15:链轮(随定尺联动转动)
    gaugeScrews: gauge.screws, // MP-15:双丝杆
    outrigRolls: outrig.rolls, // MP-15:下料托架圆钢滚轮(随下料自转)
  };
  group.traverse((o) => {
    if (o.name === '成型铝框') joints.frame = o;
  });

  return { root: group, joints, scene };
}
