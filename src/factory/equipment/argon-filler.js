// 中空线氩气充气机(T-130,质量巡检第 30 项 · 真实性改进)
// 依据(Web 搜索 2026-08-13):广东亿鹏达环评主要设备"氩气充气机 1台";
//   天宝机器"在中空玻璃生产线的合片板压出口处进行充氩气操作,充氩气
//   结束后中空玻璃进入打胶生产线为中空玻璃打结构胶" —— 充气工位 =
//   合片板压(第一道密封)出口、打胶(第二道密封)之前;沈飞 ZCQYK-Z
//   智能充气机"外形 1100×500×1260mm,六通道,实时检测并显示充入氩气
//   含量,达到设定含量充气自动停止并报警提示";苏州 ZCJ02"底座为四只
//   万向轮,移动灵活,与中空线配套即实现在线快速充氩气";德国赫兰德
//   "充气浓度稳定在 90% 以上,满足国标/欧标/美标对充气浓度的要求"。
//   节能中空玻璃(LOW-E + 氩气)是行业标配工艺,此前中空线合片压合
//   (充气板压)后直接翻转打胶,缺出口独立充气工位。
// 结构(1:1 简化建模,去品牌化):万向轮底座 + 立式充气柜(柜体 + 数显
//   浓度屏 + 操作按钮 + 充气状态三色灯)+ 多路充气软管/充气枪(朝中空线
//   压接玻璃边条充气孔)+ 氩气气瓶组(钢瓶 ×2 + 瓶头阀 + 汇流排减压器)。
// 动画:充气节拍走 argonCycle 纯函数(node 可测,main.js 与冒烟测试共用
//   防漂移)—— 待机 → 充气(浓度 0→92% 数显爬升 + 橙灯呼吸 + 软管微颤)
//   → 充满自动停止(绿灯亮)→ 循环。经 Equipment 时钟体系受暂停/倍速/
//   重置统调;__ARGONFILL__ 钩子供自动化验证(浓度/相位/状态)。
// 定位:中空线线边配套设备(与涂布机/灌装机同族,非可点击设备清单)。
import * as THREE from 'three';
import { ARGONFILL } from '../../config/equipment-config.js';

// ---------- 充气节拍纯函数(T-130,node 可测零 THREE) ----------
// t: 设备本地时钟(仿真秒,由 Equipment 时钟体系推进);cfg: ARGONFILL.idle。
// 返回 { phase, filling, done, pct }:
//   phase   周期相位 0..1(循环)
//   filling 充气中 ? 1 : 0(充气段:充气头压接玻璃边条,浓度爬升)
//   done    充满自动停止 ? 1 : 0(浓度达设定值,绿灯亮 + 提示)
//   pct     当前氩气浓度 0..target(数显屏显示值,充气段 smoothstep 爬升,
//           充满段保持 target —— 复刻"实时检测显示含量,达到设定自动停止")
// 非法/退化配置防御:cycleDur 非有限或 ≤0 → 回退 6.0;target 非有限或
//   ≤0 → 回退 0.92;fillF/doneF 非有限或越界 → 回退 0.7/0.15;
//   t 非有限 → 相位钳 0(恒待机,零 NaN)。
export function argonCycle(t, cfg = ARGONFILL.idle) {
  const dur = Number.isFinite(cfg.cycleDur) && cfg.cycleDur > 0 ? cfg.cycleDur : 6.0;
  const target = Number.isFinite(cfg.target) && cfg.target > 0 ? cfg.target : 0.92;
  const fillF = Number.isFinite(cfg.fillF) && cfg.fillF > 0 && cfg.fillF < 1 ? cfg.fillF : 0.7;
  const doneF = Number.isFinite(cfg.doneF) && cfg.doneF > 0 && cfg.doneF < 1 - fillF ? cfg.doneF : 0.15;
  const t0 = Number.isFinite(t) ? t : 0;
  const phase = ((t0 % dur) + dur) % dur / dur;
  const p = Math.min(1, Math.max(0, phase));
  const filling = p < fillF ? 1 : 0;
  const done = p >= fillF && p < fillF + doneF ? 1 : 0;
  const u = Math.min(1, Math.max(0, p / fillF)); // 充气段内进度 0..1
  const smooth = u * u * (3 - 2 * u); // smoothstep:慢启动 → 快速 → 渐稳
  const pct = done ? target : +((target * smooth).toFixed(3));
  return { phase: +p.toFixed(3), filling, done, pct };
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
  const c = ARGONFILL.cabinet;
  const h = ARGONFILL.hoses;
  const cy = ARGONFILL.cylinders;
  const b = ARGONFILL.base;
  return {
    cabinet: new THREE.MeshStandardMaterial({ color: c.body, metalness: 0.55, roughness: 0.45 }),
    panel: new THREE.MeshStandardMaterial({ color: c.panel, metalness: 0.6, roughness: 0.4 }),
    screen: new THREE.MeshStandardMaterial({ color: c.screen, emissive: c.screenLit, emissiveIntensity: 0.15, roughness: 0.35 }),
    lampFilling: new THREE.MeshStandardMaterial({ color: 0xff9a3c, emissive: 0xff9a3c, emissiveIntensity: 0.1, roughness: 0.3 }),
    lampDone: new THREE.MeshStandardMaterial({ color: 0x2fae5e, emissive: 0x2fae5e, emissiveIntensity: 0.12, roughness: 0.3 }),
    lampAlarm: new THREE.MeshStandardMaterial({ color: 0xd9534f, emissive: 0xd9534f, emissiveIntensity: 0.1, roughness: 0.3 }),
    btn: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.5, roughness: 0.4 }),
    hose: new THREE.MeshStandardMaterial({ color: h.color, metalness: 0.4, roughness: 0.6 }),
    tip: new THREE.MeshStandardMaterial({ color: h.tipColor, metalness: 0.4, roughness: 0.5 }),
    cylinder: new THREE.MeshStandardMaterial({ color: cy.color, metalness: 0.75, roughness: 0.3 }),
    collar: new THREE.MeshStandardMaterial({ color: cy.collar, metalness: 0.7, roughness: 0.35 }),
    manifold: new THREE.MeshStandardMaterial({ color: cy.manifold, metalness: 0.7, roughness: 0.4 }),
    base: new THREE.MeshStandardMaterial({ color: b.color, metalness: 0.5, roughness: 0.55 }),
    wheel: new THREE.MeshStandardMaterial({ color: 0x14181c, metalness: 0.6, roughness: 0.5 }),
  };
}

// ---------- ① 万向轮底座(底盘 + 四角万向轮,ZCJ02"移动灵活") ----------
function addBase(group, mats) {
  const g = new THREE.Group();
  g.name = '充气机底座';
  const b = ARGONFILL.base;
  const deck = mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mats.base, { receiveShadow: true });
  deck.name = '充气机底盘';
  deck.position.y = b.h / 2;
  g.add(deck);
  const wheelGeo = new THREE.SphereGeometry(b.wheelR, 12, 10);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const w = new THREE.Mesh(wheelGeo, mats.wheel);
    w.name = '万向轮';
    w.position.set(sx * (b.w / 2 - b.wheelR - 0.04), b.wheelR, sz * (b.d / 2 - b.wheelR - 0.02));
    g.add(w);
  }
  group.add(g);
}

// ---------- ② 立式充气柜(柜体 + 数显浓度屏 + 操作按钮 + 三色状态灯) ----------
function addCabinet(group, mats) {
  const g = new THREE.Group();
  g.name = '充气机柜';
  const c = ARGONFILL.cabinet;

  // 柜体(落地立柜,深灰蓝 + 操作面板加深分缝)
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.cabinet);
  body.name = '充气柜柜体';
  body.position.y = c.h / 2;
  g.add(body);
  const face = mesh(new THREE.BoxGeometry(c.w * 0.5, c.h * 0.72, c.d * 0.55), mats.panel);
  face.name = '充气柜操作面板';
  face.position.set(-c.w * 0.12, c.h * 0.5 + 0.01, c.d / 2 + 0.01);
  g.add(face);

  // 数显浓度屏(操作面板上部:氩气含量 % 实时显示;充气时青亮)
  const screen = mesh(new THREE.BoxGeometry(c.screenW, c.screenH, 0.02), mats.screen);
  screen.name = '氩气浓度数显屏';
  screen.position.set(-c.w * 0.12, c.h * 0.66, c.d / 2 + 0.035);
  g.add(screen);

  // 操作按钮(设定 / 启动 / 停止,小圆钮,操作面板下部)
  const btnGeo = new THREE.CylinderGeometry(c.btnR, c.btnR, 0.02, 12);
  const btnDefs = [[-0.06, '设定按钮'], [0.05, '启动按钮'], [0.16, '停止按钮']];
  for (const [bx, name] of btnDefs) {
    const btn = new THREE.Mesh(btnGeo, mats.btn);
    btn.name = name;
    btn.rotation.x = Math.PI / 2;
    btn.position.set(-c.w * 0.12 + bx, c.h * 0.42, c.d / 2 + 0.035);
    g.add(btn);
  }

  // 充气状态三色灯(柜顶:充气橙 / 充满绿 / 报警红,与 SCADA 状态灯语义一致)
  const lampGeo = new THREE.SphereGeometry(c.lampR, 12, 10);
  const mkLamp = (name, mat, idx) => {
    const l = new THREE.Mesh(lampGeo, mat);
    l.name = name;
    l.position.set(-c.w * 0.12 + (idx - 1) * 0.11, c.h + c.lampR * 0.8, c.d / 2 - 0.02);
    g.add(l);
    return l;
  };
  const lampFilling = mkLamp('充气中状态灯', mats.lampFilling, 0);
  const lampDone = mkLamp('充满完成状态灯', mats.lampDone, 1);
  const lampAlarm = mkLamp('充气报警状态灯', mats.lampAlarm, 2);

  group.add(g);
  return { screen, lampFilling, lampDone, lampAlarm };
}

// ---------- ③ 多路充气软管/充气枪(柜体南侧引出,朝中空线压接玻璃边条) ----------
function addHoses(group, mats) {
  const g = new THREE.Group();
  g.name = '充气软管组';
  const h = ARGONFILL.hoses;
  const c = ARGONFILL.cabinet;
  for (let i = 0; i < h.n; i += 1) {
    const hose = mesh(new THREE.CylinderGeometry(h.r, h.r, h.len, 8), mats.hose);
    hose.name = '充气软管';
    // 自柜体南侧(+Z)引出,水平前伸朝中空线;枪头压接线边玻璃(约 0.9m 高)。
    // 圆柱默认轴沿 Y,rotation.x=π/2 使其转为沿 Z 水平前伸;再绕 Y 微偏分束。
    const fan = (i % 2 === 0 ? -1 : 1) * (0.12 + 0.06 * i); // 分束偏角(±0.12~0.30 rad)
    hose.rotation.x = Math.PI / 2; // 水平沿 Z
    hose.rotation.y = fan; // 绕 Y 偏转分束
    const hx = c.w * 0.3 + i * 0.14 - c.w * 0.2;
    const hy = c.h * 0.55 - i * 0.05; // 自柜体中部偏高引出(保持 > 0.5m)
    const hz = c.d / 2 + h.len * 0.42; // 前伸出柜体南侧
    hose.position.set(hx, hy, hz);
    g.add(hose);
    // 充气枪/充气嘴(软管末端,安全橙 —— 压接中空玻璃边条充气孔)
    const tip = mesh(new THREE.CylinderGeometry(h.r * 1.6, h.r * 1.6, 0.09, 8), mats.tip);
    tip.name = '充气枪';
    tip.rotation.x = Math.PI / 2;
    tip.rotation.y = fan;
    // 枪头从软管末端沿 +Z 微降至线边玻璃高(保持 > 0,不穿地)
    const drop = Math.cos(fan) * h.len * 0.06; // 微小俯降(< 0.1m)
    tip.position.set(hx + Math.sin(fan) * h.len, hy - drop, hz + Math.cos(fan) * h.len * 0.9);
    g.add(tip);
  }
  group.add(g);
  return g;
}

// ---------- ④ 氩气气瓶组(柜体北侧:钢瓶 ×2 + 瓶头阀 + 汇流排减压器) ----------
function addCylinders(group, mats) {
  const g = new THREE.Group();
  g.name = '氩气气瓶组';
  const cy = ARGONFILL.cylinders;
  const c = ARGONFILL.cabinet;
  const b = ARGONFILL.base;
  const bottleGeo = new THREE.CylinderGeometry(cy.r, cy.r, cy.h, 16);
  for (let i = 0; i < cy.n; i += 1) {
    const bottle = mesh(bottleGeo, mats.cylinder);
    bottle.name = '氩气钢瓶';
    bottle.position.set(c.w * 0.28 + i * 0.34 - c.w * 0.4, cy.h / 2 + b.h, -c.d * 0.55);
    g.add(bottle);
    // 瓶头阀(瓶顶阀体 + 瓶帽)
    const valve = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.1, 8), mats.collar);
    valve.name = '瓶头阀';
    valve.position.set(bottle.position.x, cy.h + b.h + 0.06, bottle.position.z);
    g.add(valve);
  }
  // 汇流排(横管连接两瓶 + 减压器,供气至柜体)
  const rail = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), mats.manifold);
  rail.name = '氩气汇流排';
  rail.rotation.x = Math.PI / 2;
  rail.position.set(c.w * 0.28 - c.w * 0.4 + 0.17, cy.h * 0.5 + b.h + 0.16, -c.d * 0.55);
  g.add(rail);
  const reducer = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), mats.manifold);
  reducer.name = '减压器';
  reducer.position.set(c.w * 0.28 - c.w * 0.4 + 0.17, cy.h * 0.5 + b.h + 0.32, -c.d * 0.55);
  g.add(reducer);
  group.add(g);
}

// ---------- 入口:构建氩气充气机 ----------
// 落位:中空线合片压合机东端线边北侧(合片板压出口,充气完成后进翻转台
// 转平送打胶机水平封胶);柜体南侧软管朝向中空线(z=26),北侧气瓶组朝操作带。
export function createArgonFiller(scene) {
  const root = new THREE.Group();
  root.name = '氩气充气机';
  const mats = createMaterials();

  addBase(root, mats);
  const cab = addCabinet(root, mats);
  const hoses = addHoses(root, mats);
  addCylinders(root, mats);

  root.position.set(ARGONFILL.pos.x, 0, ARGONFILL.pos.z);
  scene.add(root);
  return {
    root,
    joints: {
      screen: cab.screen, // 数显浓度屏(充气时青亮,强度随浓度)
      lampFilling: cab.lampFilling, // 充气橙灯(充气段呼吸)
      lampDone: cab.lampDone, // 充满绿灯(达设定浓度自动停止)
      lampAlarm: cab.lampAlarm, // 报警红灯(常暗,异常语义)
      hoses, // 充气软管组(充气段微颤)
    },
  };
}
