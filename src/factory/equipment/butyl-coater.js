// 丁基胶涂布机(T-103):中空玻璃"第一道密封"标准工位
// 组成:① 机身框架(侧板 + 端板 + 支腿,台面 = 全线等高 topY);
//      ② 台上待涂铝间隔框(矩形铝框 + 四角角码 + 黑色丁基胶条示意,
//         与 SPACER.frame 同款;丁基胶 = 第一道密封);
//      ③ 涂布龙门(两侧立柱 + 顶部横梁,胶枪头沿横梁下矩形轨迹);
//      ④ 涂布头(MP-13:胶缸供胶 → 双涂布轮[挤压轮 φ30 + 成型轮 φ24,轮距 6~20mm
//         可调]压出胶条 + 调节手轮 + 调整螺钉 + 出胶嘴,绕铝框四边涂布,朝向沿切线;
//         溯源 docs/modeling-provenance.md §3.2#13);
//      ⑤ 热熔胶箱(胶缸 + 同轴液压缸/挤胶活塞 + 加热盘 ×3/加热棒 ×2 + 排气阀 +
//         温控数显(130℃)+ 加热指示灯);
//      ⑥ 集气排烟罩(罩体 + 排烟管,涂布废气收集);
//      ⑦ 电控柜(触控屏 + 三色信号灯,台南侧操作位)。
// 去品牌化:参考行业主流丁基胶涂布机通用形态(工作台 + 龙门涂布 +
// 热熔胶箱),不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.gun 胶枪头(绕框四边矩形轨迹 + 切线朝向)、
//      joints.gunTip 出胶嘴(涂布中微脉动)、joints.frame 待涂铝框、
//      joints.melterScreen 温控数显、joints.melterLamp 加热指示灯、
//      joints.hood 排烟罩。
import * as THREE from 'three';
import { BUTYLCOAT } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { createThreeMaterial } from '../../core/pbr-three-bridge.js'; // 第7轮: 铝框/铝条走 aluminum 槽(单一事实源)

// ---------- 涂布节拍纯函数(胶枪头沿铝框四边矩形轨迹匀速涂布)----------
// 返回:phase 循环相位 0..1、px/pz 枪头相对框中心位置(m)、ry 枪头朝向
//      (沿行进切线,弧度;枪头模型默认 +Z,绕 Y 旋转对齐运动方向)。
// 非法/退化配置防御:cycleDur/halfX/halfZ 非有限或 ≤0 → 回退默认值,
// 任何输入不产生 NaN(与 T-093 breakCycle / T-099 hstCycle 同族)。
//
// A1 残余「涂胶/输送速度」参数对齐(2026-11-07,U-14 真实性迭代):
//   官方依据摘句 —— 济南贝佳 JT02(顺企网/粉体网)"涂胶速度:0~22m/min"、"四档变频调速";
//   麦克玛(切它网)、济南天翔/济南明达(中玻网)、昌盛数控(企业站)五源同值;
//   工艺要求恒速涂布(胶条均匀连续),真机由变频传送实现 **0~22 m/min 可调恒线速**。
//   ⚠️ 旧实现四段**等时长**(各 T/4)而长边 2a ≠ 短边 2b → 长边 52.1 m/min、
//   短边 37.1 m/min,与"匀速"注释矛盾(胶条厚度会随边长跳变)。本轮改为
//   **按弧长分配相位**:s = ph × 周长,四段时长 ∝ 各自弧长,全程线速度恒为 周长/T。
//   演示工作点 ≈44.6 m/min 高于官方上限(演示压缩,约 2×)属**有意偏离**,
//   按 A4 第 7 轮纪律只登记不面板化(不得把演示口径挂面板当真值);见
//   `BUTYLCOAT.spec.coatSpeedDemoNote` 与 docs/authenticity-params.md §2。
//   溯源 docs/modeling-provenance.md §3.2#13(涂布头机构)、参数出处见上。
export function butylTrack(cfg) {
  const c = cfg || {};
  const dur = Number.isFinite(c.cycleDur) && c.cycleDur > 0 ? c.cycleDur : 6.4;
  const a = Number.isFinite(c.halfX) && c.halfX > 0 ? c.halfX : 0.7; // 半长
  const b = Number.isFinite(c.halfZ) && c.halfZ > 0 ? c.halfZ : 0.5; // 半宽
  // 四段弧长(底边→右边→顶边→左边),单一事实源:butylCycle 与参数对照断言共用
  const seg = [2 * a, 2 * b, 2 * a, 2 * b];
  const perimeter = seg[0] + seg[1] + seg[2] + seg[3]; // = 4(a+b)
  return {
    halfX: a, halfZ: b, cycleDur: dur, seg, perimeter,
    speedMs: perimeter / dur, // 恒定线速度 m/s
    speedMPerMin: (perimeter / dur) * 60, // 恒定线速度 m/min
    // 四段终点相位 = 累计弧长 / 周长(拐角命中时刻,取代旧版等时段 0.25/0.5/0.75)
    cornerPh: [seg[0] / perimeter, (seg[0] + seg[1]) / perimeter,
      (seg[0] + seg[1] + seg[2]) / perimeter, 1],
  };
}

export function butylCycle(t, cfg) {
  const tr = butylTrack(cfg);
  const tt = Number.isFinite(t) ? t : 0;
  // 相位归一 0..1(负 t / 超长 t 均安全,不产生 NaN)
  const ph = (((tt % tr.cycleDur) + tr.cycleDur) % tr.cycleDur) / tr.cycleDur;
  const s = ph * tr.perimeter; // 沿轨迹已行进弧长(m) —— 匀速 ⇒ 弧长与时间成正比
  const c1 = tr.seg[0];
  const c2 = c1 + tr.seg[1];
  const c3 = c2 + tr.seg[2];
  let px = 0;
  let pz = 0;
  let ry = 0;
  if (s < c1) { // 底边 → +X
    const f = s / tr.seg[0];
    px = -tr.halfX + 2 * tr.halfX * f; pz = -tr.halfZ; ry = Math.PI / 2;
  } else if (s < c2) { // 右边 → +Z
    const f = (s - c1) / tr.seg[1];
    px = tr.halfX; pz = -tr.halfZ + 2 * tr.halfZ * f; ry = 0;
  } else if (s < c3) { // 顶边 → -X
    const f = (s - c2) / tr.seg[2];
    px = tr.halfX - 2 * tr.halfX * f; pz = tr.halfZ; ry = -Math.PI / 2;
  } else { // 左边 → -Z
    const f = (s - c3) / tr.seg[3];
    px = -tr.halfX; pz = tr.halfZ - 2 * tr.halfZ * f; ry = Math.PI;
  }
  return { phase: +ph.toFixed(4), px, pz, ry };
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
  const u = BUTYLCOAT;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    // 第7轮: 待涂铝间隔框走 PBR 材质槽 aluminum(单一事实源 = pbr-materials.js,不自写 color/metalness/roughness)
    alu: createThreeMaterial('aluminum'),
    corner: new THREE.MeshStandardMaterial({ color: u.work.corner, metalness: 0.8, roughness: 0.35 }),
    butyl: new THREE.MeshStandardMaterial({ color: u.work.butyl, metalness: 0.05, roughness: 0.9 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    melter: new THREE.MeshStandardMaterial({ color: u.melter.color, metalness: 0.4, roughness: 0.5 }),
    drum: new THREE.MeshStandardMaterial({ color: 0x8a96a2, metalness: 0.7, roughness: 0.35 }),
    // MP-13:涂布头/双轮/手轮(不锈钢 + 合金钢轮)与加热件(暖橙)
    rollSteel: new THREE.MeshStandardMaterial({ color: u.gun.roll.color, metalness: 0.75, roughness: 0.35 }),
    hotPart: new THREE.MeshStandardMaterial({ color: u.melter.hot, emissive: u.melter.hot, emissiveIntensity: 0.35, roughness: 0.5 }),
    hoodFrame: new THREE.MeshStandardMaterial({ color: u.hood.frame, metalness: 0.5, roughness: 0.5 }),
    hoodGlass: new THREE.MeshStandardMaterial({
      color: u.hood.glass, transparent: true, opacity: 0.35, roughness: 0.15, side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿,同输出固化台样式)----------
function addFrame(group, mats) {
  const f = BUTYLCOAT.frame;
  const g = new THREE.Group();
  g.name = '涂布台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, 0.3, f.wid), mats.body, { receiveShadow: true });
    end.position.set(s * (f.len / 2 - 0.04), f.topY - 0.3 / 2 - 0.08, 0);
    g.add(end);
  }
  const legH = f.topY - sideH;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, legH, 0.1), mats.leg);
      leg.position.set(sx * (f.len / 2 - 0.3), legH / 2, sz * (f.wid / 2 - 0.35));
      g.add(leg);
    }
  }
  for (const sx of [-1, 1]) {
    const brace = mesh(new THREE.BoxGeometry(f.len - 0.5, 0.08, 0.08), mats.leg);
    brace.position.set(0, 0.15, sx * 0.6);
    g.add(brace);
  }
  group.add(g);
}

// ---------- ② 台上待涂铝间隔框(铝框 + 四角角码 + 黑色丁基胶条)----------
function addFrameWork(group, mats) {
  const w = BUTYLCOAT.work;
  const f = BUTYLCOAT.frame;
  const g = new THREE.Group();
  g.name = '待涂铝框';
  const y = f.topY + w.h / 2; // 框中心高(铝框立于台面,空腔厚 h)

  // 铝框四边(外条 + 内条夹空腔:每边两条铝条 + 两端角码)
  const barGeo = new THREE.BoxGeometry(w.bar, w.h, w.len - 2 * w.bar); // 沿 X 长边
  const barGeoZ = new THREE.BoxGeometry(w.wid - 2 * w.bar, w.h, w.bar); // 沿 Z 短边
  // 长边 ×2(X 向):外条 z=±wid/2、内条 z=±(wid/2-bar)
  for (const s of [-1, 1]) {
    for (const inner of [0, 1]) {
      const bar = mesh(barGeo, mats.alu, { receiveShadow: true });
      bar.position.set(0, y, s * (w.wid / 2 - (inner ? w.bar : 0)));
      g.add(bar);
    }
  }
  // 短边 ×2(Z 向)
  for (const s of [-1, 1]) {
    for (const inner of [0, 1]) {
      const bar = mesh(barGeoZ, mats.alu, { receiveShadow: true });
      bar.position.set(s * (w.len / 2 - (inner ? w.bar : 0)), y, 0);
      g.add(bar);
    }
  }
  // 四角角码(不锈钢,连接长/短边)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = mesh(new THREE.BoxGeometry(w.bar, w.h, w.bar), mats.corner);
      c.position.set(sx * (w.len / 2 - w.bar / 2), y, sz * (w.wid / 2 - w.bar / 2));
      g.add(c);
    }
  }
  // 黑色丁基胶条(第一道密封完成态示意:紧贴铝条外侧的带状胶条 ×4)
  const bW = w.butylW;
  const s1 = mesh(new THREE.BoxGeometry(w.len, w.h + 0.01, bW), mats.butyl, { receiveShadow: true });
  s1.position.set(0, y, w.wid / 2 - w.bar + bW / 2 + 0.001);
  g.add(s1);
  const s2 = s1.clone();
  s2.position.z = -(w.wid / 2 - w.bar + bW / 2 + 0.001);
  g.add(s2);
  const s3 = mesh(new THREE.BoxGeometry(bW, w.h + 0.01, w.wid), mats.butyl, { receiveShadow: true });
  s3.position.set(w.len / 2 - w.bar + bW / 2 + 0.001, y, 0);
  g.add(s3);
  const s4 = s3.clone();
  s4.position.x = -(w.len / 2 - w.bar + bW / 2 + 0.001);
  g.add(s4);
  group.add(g);
}

// ---------- ③ 涂布龙门(两侧立柱 + 顶部横梁)----------
function addGantry(group, mats) {
  const g = BUTYLCOAT.gantry;
  const root = new THREE.Group();
  root.name = '涂布龙门';
  // 两侧立柱(台面南北外侧)
  for (const s of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(g.post, g.postH, g.post), mats.body, { receiveShadow: true });
    post.position.set(s * g.postX, g.postH / 2, 0);
    root.add(post);
  }
  // 顶部横梁(沿 Z,覆盖台宽,承载枪头)
  const beam = mesh(new THREE.BoxGeometry(g.beam, g.beam, g.beamW), mats.body, { receiveShadow: true });
  beam.position.set(0, g.postH - g.beam / 2, 0);
  root.add(beam);
  // 横梁上滑轨(枪头行走示意:细长条,梁下)
  const rail = mesh(new THREE.BoxGeometry(0.03, 0.03, g.beamW - 0.1), mats.leg);
  rail.position.set(0, g.postH - g.beam - 0.03, 0);
  root.add(rail);
  // 台面西端"待涂 → 已涂"流转方向标识(去品牌化:仅设备自铭牌位)
  group.add(root);
}

// ---------- ④ 涂布头(胶缸供胶 → 双涂布轮压出胶条,绕框四边涂布) ----------
// MP-13(U-13 溯源 §3.2#13,台账 docs/modeling-provenance.md):
//   官方依据:济南盛信丁基胶涂布机"打胶装置 = 打胶头 + 开关轴 + 打胶座 + 加热棒 +
//   调整装置;打胶头可通过手轮调节间距,调整螺钉调节打胶流量";参数字典"胶头可调
//   范围 6~20mm、打胶温度 100~140℃、挤胶压力 9~15MPa";百度爱采购"涂布头为关键
//   部件,耐磨合金钢制,内部精密流道 + 可调节刮刀"。
//   形态:涂布头座(装夹双轮)+ **挤压轮**(φ30,先行挤压排气)+ **成型轮**(φ24,
//   压出定形胶条)+ 双轮轮距 gap(6~20mm 可调)+ 调节手轮 + 调整螺钉 + 出胶嘴;
//   双轮随涂布滚动(轮轴沿 X,垂直行进方向)。
function addGun(group, mats) {
  const g = BUTYLCOAT.gun;
  const rd = g.roll;
  const root = new THREE.Group();
  root.name = '胶枪头';
  // 枪体(垂直短柱,连接横梁滑座 → 涂布头)
  const body = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 12), mats.drum);
  body.position.y = -0.1;
  root.add(body);
  // 滑座(枪体顶,贴横梁)
  const slide = mesh(new THREE.BoxGeometry(0.1, 0.06, 0.14), mats.body);
  slide.position.y = 0.02;
  root.add(slide);

  // 涂布头座(双轮装夹体,水平扁座)
  const head = mesh(new THREE.BoxGeometry(rd.headW, rd.headH, rd.headD), mats.rollSteel);
  head.position.y = rd.y + 0.055;
  root.add(head);

  // 双涂布轮组:挤压轮 + 成型轮(轮轴沿 X → 行进方向 +Z 上滚动)
  const rollers = [];
  const pairs = [
    { r: rd.pressR, dz: rd.gap / 2, name: '挤压轮' },
    { r: rd.formR, dz: -rd.gap / 2, name: '成型轮' },
  ];
  for (const pr of pairs) {
    const holder = new THREE.Group(); // 定向组:local Y → 世界 X(轮轴)
    holder.name = pr.name;
    holder.rotation.z = Math.PI / 2;
    const roll = mesh(new THREE.CylinderGeometry(pr.r, pr.r, rd.len, 14), mats.rollSteel);
    holder.add(roll);
    holder.position.set(0, rd.y, pr.dz);
    root.add(holder);
    rollers.push(roll); // 自转轴 = 局部 Y(父组已把轴摆到 X)
  }

  // 出胶嘴(细锥下探至双轮隙上方,胶自轮隙压出成条)
  const tip = new THREE.Group();
  tip.name = '出胶嘴';
  const nozzle = mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.09, 10), mats.butyl);
  nozzle.position.set(0, rd.y + rd.pressR + 0.045, 0);
  tip.add(nozzle);
  root.add(tip);

  // 调节手轮 + 调整螺钉(官方:手轮调轮距 6~20mm,螺钉调流量)
  const wheel = new THREE.Group();
  wheel.name = '轮距调节手轮';
  const hub = mesh(new THREE.CylinderGeometry(rd.wheelHubR, rd.wheelHubR, 0.026, 10), mats.rollSteel);
  wheel.add(hub);
  const rim = mesh(new THREE.TorusGeometry(rd.wheelR, rd.wheelTube, 6, 16), mats.rollSteel);
  wheel.add(rim);
  for (let i = 0; i < 3; i++) {
    const spoke = mesh(new THREE.CylinderGeometry(0.004, 0.004, rd.wheelR, 6), mats.rollSteel);
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = (i / 3) * Math.PI * 2;
    wheel.add(spoke);
  }
  wheel.rotation.y = Math.PI / 2; // 手轮面朝行进侧(操作可视)
  wheel.position.set(rd.headW / 2 + 0.02, rd.y + 0.055, 0);
  root.add(wheel);
  const screw = mesh(new THREE.CylinderGeometry(rd.screwR, rd.screwR, rd.screwH, 8), mats.rollSteel);
  screw.rotation.z = Math.PI / 2; // 螺钉轴沿 X(微调流量)
  screw.position.set(-rd.headW / 2 - 0.015, rd.y + 0.055, 0);
  root.add(screw);

  group.add(root);
  return { gun: root, gunTip: tip, rollers };
}

// ---------- ⑤ 热熔胶箱(胶缸 + 加热带 + 温控数显 + 加热指示灯)----------
function addMelter(group, mats) {
  const m = BUTYLCOAT.melter;
  const root = new THREE.Group();
  root.name = '热熔胶箱';
  const box = mesh(new THREE.BoxGeometry(m.w, m.h, m.d), mats.melter, { receiveShadow: true });
  box.position.set(m.x, m.h / 2, m.z);
  root.add(box);
  // 胶缸(顶置圆柱,丁基胶投入口)
  const drum = mesh(new THREE.CylinderGeometry(m.drumR, m.drumR, m.drumH, 16), mats.drum);
  drum.position.set(m.x, m.h + m.drumH / 2, m.z);
  root.add(drum);
  // MP-13:胶缸加热盘 ×3(环,缸身抱箍) + 加热棒 ×2(缸侧,暖橙) + 顶端排气阀
  const drumCy = m.h + m.drumH / 2;
  for (let i = 0; i < 3; i++) {
    const band = mesh(new THREE.CylinderGeometry(m.bandR, m.bandR, m.bandH, 16), mats.hotPart, { castShadow: false });
    band.position.set(m.x, drumCy - m.drumH / 2 + (i + 1) * (m.drumH / 4), m.z);
    root.add(band);
  }
  for (const sx of [-1, 1]) {
    const rod = mesh(new THREE.CylinderGeometry(m.rodR, m.rodR, m.rodH, 8), mats.hotPart);
    rod.position.set(m.x + sx * (m.drumR + 0.02), drumCy, m.z);
    root.add(rod);
  }
  const valve = mesh(new THREE.CylinderGeometry(m.valveR, m.valveR, m.valveH, 8), mats.rollSteel);
  valve.position.set(m.x + m.drumR * 0.4, m.h + m.drumH + m.valveH / 2, m.z);
  root.add(valve);
  // MP-13:液压缸与挤胶活塞(同轴置于胶缸之上;官方"胶缸和液压缸同轴安装")
  const cyl = mesh(new THREE.CylinderGeometry(m.cylR, m.cylR, m.cylH, 14), mats.rollSteel);
  cyl.position.set(m.x, m.h + m.drumH + m.valveH + m.cylH / 2, m.z);
  root.add(cyl);
  const piston = mesh(new THREE.CylinderGeometry(m.pistonR, m.pistonR, m.pistonH, 10), mats.rollSteel);
  piston.position.set(m.x, m.h + m.drumH + m.valveH + m.cylH + m.pistonH / 2, m.z);
  root.add(piston);
  // 温控数显屏(箱正面,自发光模拟点亮,显示 130℃)
  const screen = mesh(new THREE.BoxGeometry(0.2, 0.14, 0.02), mats.screen);
  screen.position.set(m.x + m.w / 2 + 0.01, m.h * 0.62, m.z);
  root.add(screen);
  // 加热指示灯(琥珀,熔融加热中常亮,idle 呼吸)
  const lamp = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10),
    new THREE.MeshStandardMaterial({ color: m.lamp, emissive: m.lamp, emissiveIntensity: 1.0, roughness: 0.3 }));
  lamp.position.set(m.x + m.w / 2 - 0.08, m.h * 0.85, m.z);
  root.add(lamp);
  group.add(root);
  return { screen, lamp };
}

// ---------- ⑥ 集气排烟罩(罩体 + 排烟管,涂布废气收集)----------
function addHood(group, mats) {
  const h = BUTYLCOAT.hood;
  const root = new THREE.Group();
  root.name = '排烟罩';
  const yc = h.y + h.h / 2; // 罩体中心高
  // 罩体金属框架(四立柱 + 顶框)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.05, h.h, 0.05), mats.hoodFrame);
      post.position.set(sx * (h.len / 2 - 0.025), yc, sz * (h.wid / 2 - 0.025));
      root.add(post);
    }
  }
  // 顶板(亚克力罩面)
  const top = mesh(new THREE.BoxGeometry(h.len, 0.04, h.wid), mats.hoodGlass);
  top.position.y = h.y + h.h;
  root.add(top);
  // 侧板(四面亚克力,半透明;面向观众一侧留观察面)
  for (const sz of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(h.len, h.h - 0.06, 0.03), mats.hoodGlass);
    side.position.set(0, yc, sz * (h.wid / 2 - 0.015));
    root.add(side);
  }
  // 排烟管(顶中央短管向上收口)
  const duct = mesh(new THREE.CylinderGeometry(h.ductR, h.ductR, 0.5, 12), mats.hoodFrame);
  duct.position.y = h.y + h.h + 0.25;
  root.add(duct);
  group.add(root);
}

// ---------- ⑦ 电控柜 ----------
function addCabinet(group, mats) {
  const c = BUTYLCOAT.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel, { receiveShadow: true });
  body.position.set(c.x, c.h / 2, c.z);
  g.add(body);
  const screen = mesh(new THREE.BoxGeometry(0.3, 0.22, 0.02), mats.screen);
  screen.position.set(c.x + 0.02, c.h * 0.62, c.z + c.d / 2 + 0.01);
  g.add(screen);
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: c.tower[i], emissive: c.tower[i], emissiveIntensity: 0.6, roughness: 0.3 }));
    lamp.position.set(c.x - 0.1 + i * 0.1, c.h + 0.04, c.z);
    g.add(lamp);
  }
  group.add(g);
}

// ---------- 主构建:createButylCoater(scene) ----------
export function createButylCoater(scene) {
  const group = new THREE.Group();
  group.name = '丁基胶涂布机';
  const mats = createMaterials();

  addFrame(group, mats);
  addFrameWork(group, mats);
  addGantry(group, mats);
  const gun = addGun(group, mats);
  // 初始落位:胶枪头悬于龙门横梁之下、铝框正上方待命位(与 main.js 动画首帧
  // gun.y=BUTYLCOAT.gantry.gunY 一致);避免空闲/未播放剧本时枪头停在本地 y=0
  // 而埋入地面(物理落位缺失)。动画每帧会覆盖 x/z/y/朝向。
  gun.gun.position.set(0, BUTYLCOAT.gantry.gunY, 0);
  const melter = addMelter(group, mats);
  addHood(group, mats);
  addCabinet(group, mats);

  // S3 建模真实性:操作侧附件(真实丁基胶涂布机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 BUTYLCOAT.operator)
  if (BUTYLCOAT.operator && BUTYLCOAT.operator.enabled !== false) {
    const oc = BUTYLCOAT.operator;
    const console1 = createOperatorConsole({ label: '丁基胶涂布机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    group.add(console1);
    const station = createPushButtonStation({ label: '丁基胶涂布机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    group.add(station);
  }

  // 应用配置落位(铝框装配工位与合片压合机之间的转运空档)
  group.position.set(BUTYLCOAT.pos.x, 0, BUTYLCOAT.pos.z);
  if (BUTYLCOAT.pos.ry) group.rotation.y = BUTYLCOAT.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {
    gun: gun.gun,
    gunTip: gun.gunTip,
    gunRollers: gun.rollers, // MP-13:双涂布轮(挤压轮 + 成型轮;主循环随涂布滚动)
    frame: null,
    melterScreen: melter.screen,
    melterLamp: melter.lamp,
    hood: null,
  };
  group.traverse((o) => {
    if (o.name === '待涂铝框') joints.frame = o;
    if (o.name === '排烟罩') joints.hood = o;
  });

  return { root: group, joints, scene };
}
