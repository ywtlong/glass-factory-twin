// 厂区可燃气体与有毒气体检测报警系统(GDAS, Gas Detection and Alarm System)可
// 视化层(T-194 质量巡检 · 公辅/能源/介质/servicing/安全 第十九维度)
// ----------------------------------------------------------------------------
// 设计依据:GB 50493-2009《石油化工可燃气体和有毒气体检测报警设计规范》+ GB
// 12358-2006《作业场所环境气体检测报警仪 通用技术要求》+ GB 15322.1-2019《可
// 燃气体探测器 第 1 部分:工业及商业用途点型可燃气体探测器》+ GBZ/T 223-2009
// 《工作场所有毒气体检测报警装置设置规范》+ GB 50058-2014《爆炸危险环境电力装
// 置设计规范》+ AQ 3036-2010《危险化学品重大危险源安全监控通用技术规范》:
// ① 可燃气体探测器(催化燃烧式/红外式) — 释放源距检测器 ≤10m (GB 50493 §4),
//   服务天然气(主成分 CH4)调压间/钢化炉/燃气主管;
// ② 一氧化碳(CO)探测器(电化学式) — 燃烧器上方监测不完全燃烧产物;
// ③ 氧气(O2)探测器(电化学式) — 密闭空间/中空线氩气工位/高压釜区缺氧报警;
// ④ 气体报警控制器(19" 壁挂) — 接收 4~20mA 多路信号,声光报警+数字显示;
// ⑤ 紧急切断电磁阀 — GB 50493 §5.4 联动切断,事故时 ≤30s 关闭燃气主管;
// ⑥ 声光报警器 — 红色频闪 + 蜂鸣器,事故预警;
// ⑦ 厂区入口安全提示屏 — 户外 LED "注意:可燃气体区域 禁止烟火".
// 服务对象:
//   - 燃气调压计量间(西墙外 x=-49, z=-4,T-178 GASPIPE.source);
//   - 燃气型钢化炉(0, 7.6,T-011 FURNACE);
//   - 燃气主管沿线(西墙-49 至炉中心 0,架空 y=2.2);
//   - 中空线氩气充气工位(-30.8, 24.5,T-130 ARGONFILL);
//   - 高压釜(45, 26,T-018 AUTOCLAVE);
//   - 化学品存储区(夹胶线南侧空地).
// 此前 T-178~T-193 已落地十八大厂级介质/系统,独缺"室内/危险源气体实时检测与
// 紧急联锁"这一工业安全强制项;落地后形成"水·电·气·真空·消防·环境·CCTV·
// 防雷·门禁·通信·应急·广播·空调·照明·FAS·环保·屋顶光伏·ANDON·GDAS
// 气体检测"**十九大厂级介质/系统可视化层闭环**,与 T-178 燃气(进料源)+ T-179
// 通风(烟气出)+ T-180 消防(应急响应)+ T-184 门禁(操作员考勤)+ T-190 FAS(异常
// 联动)形成"工业安全"完整闭环(进-测-警-切-排-灭 6 联防:气进/检测/声光/切断
// /通风/消防).
// ----------------------------------------------------------------------------
// 设计:
//  ① 1 调压间 CH4 探测器(x=-49.5,y=2.0,z=-4.0 贴调压间外墙 + 释放源 ≤5m);
//  ② 1 调压间声光报警器(x=-50.5,y=3.4,z=-4.0 贴外墙顶部 红色频闪 + 蜂鸣器);
//  ③ 1 紧急切断电磁阀(x=-47.5,y=2.0,z=-4.0 装于主管入口 红色线圈);
//  ④ 4 钢化炉区 CH4 探测器(炉 0,7.6 周围 4 角 ±2.0m 距燃烧器 ≤10m);
//  ⑤ 1 钢化炉烟气 CO 探测器(0,3.6,7.6 燃烧器上方 1.6m);
//  ⑥ 1 钢化炉区声光报警器(-2.4,3.0,32.4 钢化线北端 高处警示);
//  ⑦ 1 燃气主管沿线 CH4 探测器(-25,1.4,-4 主管中点);
//  ⑧ 1 中空线 O2 探测器(-30.8,1.4,23.5 氩气工位 0.6m 缺氧报警);
//  ⑨ 1 高压釜 O2 探测器(41.5,1.6,26.0 高压氧区域);
//  ⑩ 1 化学品区 CH4 探测器(47,1.8,30 危险品区域);
//  ⑪ 1 气体报警集中控制器(中控室贴西墙 x=-55,z=-12.5,与 T-191 EMS z=-10 /
//     T-193 ANDON z=-7 公辅西侧"十一联"补位 — 1.8×0.5×2.0m 19" 壁挂 +
//     LCD 屏 + 16 路 4-20mA 信号指示灯 + 状态绿);
//  ⑫ 1 厂区入口可燃气体提示屏(主入口 z=37,3.6×1.4m 户外 LED + "注意:可燃
//     气体区域 禁止烟火" 警示黄);
//  ⑬ 6 标识牌(GDAS·调压间 / GDAS·钢化炉区 / GDAS·燃气主管 / GDAS·氩气工位
//     / GDAS·气体报警控制器 / GDAS·厂区入口提示屏).
// 共 10 探测器 + 2 声光报警器 + 1 紧急切断电磁阀 + 1 集中报警控制器 +
// 1 厂区入口提示屏 + 6 标识牌 ≈ ~120 mesh 节点,纯场景几何增量,UI 零改动,
// 设备表 25 台不变;
// ⑭ 全部构件 userData.diagram 标记 → pick-identify 读作"气体检测报警(示意)";
// ⑮ 主循环 animate 调 gdasSystem.update(t) 推进 3 层动画:1) 10 探测器状态
//    灯微脉动(0.4Hz 巡检心跳);2) 2 声光报警器红色频闪(0.6s 周期,日常
//    待机常绿,事故时变红快闪);3) 1 集中报警控制器 LCD 屏微呼吸 + 16 路信号
//    灯轮巡;4) 厂区入口 LED 提示屏正常绿"注意:可燃气体区域"循环滚动.
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底.
// =============================================================================
import * as THREE from 'three';

// ---------- 标题 ----------
const TITLE = '气体检测报警(示意)';
const SUB = '可燃/有毒气体检测 + 紧急切断 + 声光报警';

// ---------- 文字纹理工厂(DOM 兜底,失败返回 group 兜底) ----------
let _canvasCache = null;
function getCanvas(size) {
  if (typeof document === 'undefined') return null;
  if (!_canvasCache) {
    _canvasCache = document.createElement('canvas');
  }
  _canvasCache.width = size.w;
  _canvasCache.height = size.h;
  return _canvasCache;
}
function makeTextTexture(text, opts) {
  const {
    size = { w: 256, h: 64 },
    bg = 'rgba(28, 36, 48, 0.92)',
    fg = '#fbbf24',
    font = 'bold 28px sans-serif',
    align = 'center',
    valign = 'middle',
  } = opts || {};
  const c = getCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = valign;
  ctx.fillText(text, size.w / 2, size.h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 标牌工厂(挂在立柱/外墙 1.2m 位置,中文 28px 暖黄底) ----------
function makeLabel(text, color = 0xfbbf24) {
  const c = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
  if (!c) return new THREE.Group();
  c.width = 512; c.height = 96;
  const ctx = c.getContext('2d');
  // 暖黄底
  ctx.fillStyle = 'rgba(28, 36, 48, 0.92)';
  ctx.fillRect(0, 0, 512, 96);
  // 黄色边
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 92);
  // 文字
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const geo = new THREE.PlaneGeometry(2.4, 0.45);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.diagram = true;
  mesh.userData.diagramTitle = TITLE;
  mesh.userData.diagramSub = SUB;
  return mesh;
}

// ---------- 通用材质工厂 ----------
function makeMat(color, opts) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.4, ...(opts || {}) });
}
function makeEmissiveMat(color, emissive, intensity = 0.6) {
  return new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity: intensity,
    metalness: 0.2, roughness: 0.5,
  });
}

// ============================================================================
// 可燃气体探测器(催化燃烧式/红外式) 1:1 几何
// ============================================================================
function addCombustibleDetector(parent, cfg, det) {
  const g = new THREE.Group();
  // 安装支架(L 形 0.15m 长 立管 0.4m)
  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.4, 0.04),
    makeMat(0x4a5560, { metalness: 0.7 }),
  );
  bracket.position.set(0, 0.2, 0);
  g.add(bracket);
  // 探测器壳体(圆柱 r=0.06 h=0.18)
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16),
    makeMat(cfg.housingColor),
  );
  housing.position.set(0, 0.4, 0);
  g.add(housing);
  // 顶部警示红帽(CH4 探测器)
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.06, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: cfg.housingCH4, emissive: cfg.housingCH4, emissiveIntensity: 0.2 }),
  );
  cap.position.set(0, 0.51, 0);
  g.add(cap);
  // 进气格栅(底面)
  const grille = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a1f25, metalness: 0.4, roughness: 0.7 }),
  );
  grille.position.set(0, 0.30, 0);
  g.add(grille);
  // 状态 LED 灯(蓝绿色)
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 8),
    new THREE.MeshStandardMaterial({
      color: cfg.housingAccent, emissive: cfg.housingAccent, emissiveIntensity: 0.7,
    }),
  );
  led.position.set(0.04, 0.4, 0.045);
  led.userData.kind = 'detectorLED';
  g.add(led);
  // 标签牌"CH4"
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.08, 0.04),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('CH₄', { size: { w: 64, h: 32 }, bg: 'rgba(196, 74, 53, 0.95)', fg: '#fff', font: 'bold 22px sans-serif' }), transparent: true }),
  );
  label.position.set(0, 0.41, 0.061);
  g.add(label);
  // 接线
  const wire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x1a1f25 }),
  );
  wire.position.set(0, 0.55, 0);
  g.add(wire);
  g.position.set(det.pos.x, det.pos.y, det.pos.z);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  parent.add(g);
  return { group: g, led, kind: 'CH4' };
}

// CO / O2 探测器(同 CH4 但不同顶部颜色 + 标签)
function addCOOrO2Detector(parent, cfg, det, kind) {
  const g = new THREE.Group();
  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.4, 0.04),
    makeMat(0x4a5560, { metalness: 0.7 }),
  );
  bracket.position.set(0, 0.2, 0);
  g.add(bracket);
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16),
    makeMat(cfg.housingColor),
  );
  housing.position.set(0, 0.4, 0);
  g.add(housing);
  // 顶部色 CO=深灰 / O2=深蓝
  const capColor = (kind === 'CO') ? cfg.housingCO : cfg.housingO2;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.06, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: capColor, emissive: capColor, emissiveIntensity: 0.15 }),
  );
  cap.position.set(0, 0.51, 0);
  g.add(cap);
  const grille = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a1f25, metalness: 0.4, roughness: 0.7 }),
  );
  grille.position.set(0, 0.30, 0);
  g.add(grille);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 8),
    new THREE.MeshStandardMaterial({
      color: cfg.housingAccent, emissive: cfg.housingAccent, emissiveIntensity: 0.7,
    }),
  );
  led.position.set(0.04, 0.4, 0.045);
  led.userData.kind = 'detectorLED';
  g.add(led);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.08, 0.04),
    new THREE.MeshBasicMaterial({ map: makeTextTexture(kind, { size: { w: 64, h: 32 }, bg: `rgba(${kind === 'CO' ? '107, 111, 118' : '58, 110, 165'}, 0.95)`, fg: '#fff', font: 'bold 22px sans-serif' }), transparent: true }),
  );
  label.position.set(0, 0.41, 0.061);
  g.add(label);
  const wire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x1a1f25 }),
  );
  wire.position.set(0, 0.55, 0);
  g.add(wire);
  g.position.set(det.pos.x, det.pos.y, det.pos.z);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  parent.add(g);
  return { group: g, led, kind };
}

// 声光报警器(红色警灯 + 蜂鸣器) — 贴墙顶置
function addStrobe(parent, cfg, det) {
  const g = new THREE.Group();
  // 安装板
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.18, 0.03),
    makeMat(cfg.housingColor),
  );
  g.add(plate);
  // 警灯罩(红色半透)
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: cfg.strobeRed, emissive: cfg.strobeRed, emissiveIntensity: 0.3,
      transparent: true, opacity: 0.85, metalness: 0.1, roughness: 0.4,
    }),
  );
  lamp.position.set(0, 0.09, 0.04);
  lamp.userData.kind = 'strobeLamp';
  g.add(lamp);
  // 蜂鸣器(底面栅格圆盘)
  const buzzer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a1f25, metalness: 0.5, roughness: 0.6 }),
  );
  buzzer.position.set(0, -0.06, 0.04);
  g.add(buzzer);
  // LED 状态灯(绿)
  const statusLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.008, 6, 6),
    new THREE.MeshStandardMaterial({
      color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.5,
    }),
  );
  statusLed.position.set(0.04, 0.05, 0.05);
  statusLed.userData.kind = 'strobeLED';
  g.add(statusLed);
  g.position.set(det.pos.x, det.pos.y, det.pos.z);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  parent.add(g);
  return { group: g, lamp, statusLed };
}

// 紧急切断电磁阀(主管入口,深钢灰阀体 + 红色线圈)
function addSolenoidValve(parent, cfg, det) {
  const g = new THREE.Group();
  // 阀体(立式圆柱)
  const valve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.32, 16),
    makeMat(cfg.solenoidColor),
  );
  valve.position.set(0, 0.16, 0);
  g.add(valve);
  // 顶部红色线圈
  const coil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12),
    new THREE.MeshStandardMaterial({
      color: cfg.solenoidRed, emissive: cfg.solenoidRed, emissiveIntensity: 0.3,
    }),
  );
  coil.position.set(0, 0.39, 0);
  coil.userData.kind = 'solenoidCoil';
  g.add(coil);
  // 进出气法兰
  const flangeTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16),
    makeMat(0x6b6f76),
  );
  flangeTop.position.set(0, 0.33, 0);
  g.add(flangeTop);
  const flangeBot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16),
    makeMat(0x6b6f76),
  );
  flangeBot.position.set(0, 0, 0);
  g.add(flangeBot);
  // 标签牌 "电磁阀"
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, 0.05),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('EMV', { size: { w: 96, h: 40 }, bg: 'rgba(194, 58, 47, 0.95)', fg: '#fff', font: 'bold 22px sans-serif' }), transparent: true }),
  );
  label.position.set(0.085, 0.2, 0);
  g.add(label);
  g.position.set(det.pos.x, det.pos.y, det.pos.z);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  parent.add(g);
  return { group: g, coil };
}

// 气体报警集中控制器(19" 壁挂 LCD + 16 路信号灯)
function addController(parent, cfg) {
  const c = cfg.controller;
  const g = new THREE.Group();
  // 机柜主体
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(c.w, c.h, c.d),
    makeMat(cfg.controllerColor),
  );
  cabinet.position.set(0, c.h / 2, 0);
  g.add(cabinet);
  // LCD 屏(17")
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.4),
    new THREE.MeshStandardMaterial({
      color: 0x0c2e3d, emissive: 0x39c6e0, emissiveIntensity: 0.5,
      metalness: 0.1, roughness: 0.5,
    }),
  );
  lcd.position.set(0, c.h - 0.35, c.d / 2 + 0.001);
  lcd.userData.kind = 'controllerLCD';
  g.add(lcd);
  // LCD 屏面文字(气路实时数据条)
  const lcdText = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.38),
    new THREE.MeshBasicMaterial({
      map: makeTextTexture('CH4 12%LEL\nCO 18ppm\nO2 20.8%', {
        size: { w: 512, h: 320 }, bg: 'rgba(12, 46, 61, 0.0)', fg: '#39c6e0', font: 'bold 18px monospace', valign: 'top',
      }),
      transparent: true,
    }),
  );
  lcdText.position.set(0, c.h - 0.35, c.d / 2 + 0.002);
  g.add(lcdText);
  // 16 路 4-20mA 信号指示灯(2×8)
  const signalLeds = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        new THREE.MeshStandardMaterial({
          color: cfg.controllerAccent, emissive: cfg.controllerAccent, emissiveIntensity: 0.6,
        }),
      );
      led.position.set(
        -0.5 + col * 0.14,
        c.h - 0.95 - row * 0.12,
        c.d / 2 + 0.001,
      );
      led.userData.kind = 'controllerSignalLED';
      led.userData.idx = row * 8 + col;
      g.add(led);
      signalLeds.push(led);
    }
  }
  // 4 操作按钮(绿/黄/红/消音)
  const btnColors = [0x4ade80, 0xfbbf24, 0xef4444, 0x39c6e0];
  const btnLabels = ['RUN', 'PRE', 'ALM', 'ACK'];
  for (let i = 0; i < 4; i++) {
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: btnColors[i], emissive: btnColors[i], emissiveIntensity: 0.3 }),
    );
    btn.position.set(-0.5 + i * 0.35, 0.1, c.d / 2 + 0.005);
    btn.rotation.x = Math.PI / 2;
    g.add(btn);
  }
  // 顶部状态灯(运行/预警/报警 — 3 灯)
  const topLeds = [];
  const topColors = [0x4ade80, 0xfbbf24, 0xef4444];
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 12, 8),
      new THREE.MeshStandardMaterial({
        color: topColors[i], emissive: topColors[i], emissiveIntensity: 0.5,
      }),
    );
    led.position.set(-0.6 + i * 0.6, c.h + 0.06, 0);
    led.userData.kind = 'controllerTopLED';
    led.userData.color = topColors[i];
    g.add(led);
    topLeds.push(led);
  }
  // 散热百叶(机柜背面 4 条)
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.015, 0.005),
      new THREE.MeshStandardMaterial({ color: 0x1a1f25, metalness: 0.6, roughness: 0.5 }),
    );
    louver.position.set(0, c.h - 0.5 + i * 0.08, -c.d / 2 - 0.003);
    g.add(louver);
  }
  g.position.set(c.pos.x, c.pos.y, c.pos.z);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  parent.add(g);
  return { group: g, lcd, lcdText, signalLeds, topLeds };
}

// 厂区入口可燃气体提示屏(户外 LED 警示黄)
function addWarningSign(parent, cfg) {
  const c = cfg.warningSign;
  const g = new THREE.Group();
  // 立柱 × 2
  for (let i = 0; i < 2; i++) {
    const pole = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, c.h + 0.6, 0.08),
      makeMat(0x4a5560, { metalness: 0.7 }),
    );
    pole.position.set(-c.w / 2 + 0.15 + i * (c.w - 0.3), (c.h + 0.6) / 2, 0);
    g.add(pole);
  }
  // 屏柜
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(c.w, c.h, c.d),
    makeMat(cfg.ledScreenColor),
  );
  frame.position.set(0, c.h / 2 + 0.6, 0);
  g.add(frame);
  // 屏面(深底)
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(c.w - 0.1, c.h - 0.1),
    new THREE.MeshStandardMaterial({
      color: 0x1a1f25, emissive: 0xfbbf24, emissiveIntensity: 0.4,
    }),
  );
  screen.position.set(0, c.h / 2 + 0.6, c.d / 2 + 0.001);
  screen.userData.kind = 'warningLED';
  g.add(screen);
  // 屏面文字(滚动)
  const screenText = new THREE.Mesh(
    new THREE.PlaneGeometry(c.w - 0.15, c.h - 0.15),
    new THREE.MeshBasicMaterial({
      map: makeTextTexture('⚠ 注意:可燃气体区域\n禁止烟火 禁止吸烟\nGDAS 在线监测中', {
        size: { w: 1024, h: 384 }, bg: 'rgba(26, 31, 37, 0.0)', fg: '#fbbf24', font: 'bold 48px sans-serif', valign: 'top',
      }),
      transparent: true,
    }),
  );
  screenText.position.set(0, c.h / 2 + 0.6, c.d / 2 + 0.002);
  g.add(screenText);
  // 防雨棚
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(c.w + 0.2, 0.04, 0.5),
    makeMat(0x4a5560, { metalness: 0.6 }),
  );
  canopy.position.set(0, c.h + 0.62, 0.15);
  g.add(canopy);
  g.position.set(c.pos.x, c.pos.y, c.pos.z);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  parent.add(g);
  return { group: g, screen };
}

// ============================================================================
// 归一化(防漂移:逐字段独立防御非法值)
// ============================================================================
export function normalizeGDAS(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  return {
    enabled: o.enabled !== false,
    housingColor: col(o.housingColor, 0x2c3542),
    housingAccent: col(o.housingAccent, 0x39c6e0),
    redAlarm: col(o.redAlarm, 0xef4444),
    yellowPre: col(o.yellowPre, 0xfbbf24),
    housingCH4: col(o.housingCH4, 0xc44a35),
    housingCO: col(o.housingCO, 0x6b6f76),
    housingO2: col(o.housingO2, 0x3a6ea5),
    controllerColor: col(o.controllerColor, 0x1a1f25),
    controllerAccent: col(o.controllerAccent, 0x4ade80),
    solenoidColor: col(o.solenoidColor, 0x2c3542),
    solenoidRed: col(o.solenoidRed, 0xc23a2f),
    strobeRed: col(o.strobeRed, 0xc81e1e),
    strobeYellow: col(o.strobeYellow, 0xfbbf24),
    signageColor: col(o.signageColor, 0xfbbf24),
    ledScreenColor: col(o.ledScreenColor, 0x1a1f25),
    ledGreen: col(o.ledGreen, 0x4ade80),
    ledRed: col(o.ledRed, 0xef4444),
    labelColor: col(o.labelColor, 0xfbbf24),
    regStationDetector: o.regStationDetector && Number.isFinite(o.regStationDetector.pos?.x)
      ? o.regStationDetector : { pos: { x: -49.5, y: 2.0, z: -4.0 }, name: 'GDAS·调压间·CH4 探测器' },
    regStationStrobe: o.regStationStrobe && Number.isFinite(o.regStationStrobe.pos?.x)
      ? o.regStationStrobe : { pos: { x: -50.5, y: 3.4, z: -4.0 }, name: 'GDAS·调压间·声光报警器' },
    regStationSolenoid: o.regStationSolenoid && Number.isFinite(o.regStationSolenoid.pos?.x)
      ? o.regStationSolenoid : { pos: { x: -47.5, y: 2.0, z: -4.0 }, name: 'GDAS·调压间·紧急切断电磁阀' },
    furnaceDetectors: Array.isArray(o.furnaceDetectors) && o.furnaceDetectors.length === 4
      ? o.furnaceDetectors
      : [
          { id: 'gd-temper-1', pos: { x: -2.0, y: 1.8, z: 5.6 }, name: 'GDAS·钢化炉·CH4·西南' },
          { id: 'gd-temper-2', pos: { x: 2.0, y: 1.8, z: 5.6 }, name: 'GDAS·钢化炉·CH4·东南' },
          { id: 'gd-temper-3', pos: { x: -2.0, y: 1.8, z: 9.6 }, name: 'GDAS·钢化炉·CH4·西北' },
          { id: 'gd-temper-4', pos: { x: 2.0, y: 1.8, z: 9.6 }, name: 'GDAS·钢化炉·CH4·东北' },
        ],
    furnaceCO: o.furnaceCO && Number.isFinite(o.furnaceCO.pos?.x)
      ? o.furnaceCO : { pos: { x: 0, y: 3.6, z: 7.6 }, name: 'GDAS·钢化炉·CO 探测器' },
    furnaceStrobe: o.furnaceStrobe && Number.isFinite(o.furnaceStrobe.pos?.x)
      ? o.furnaceStrobe : { pos: { x: -2.4, y: 3.0, z: 32.4 }, name: 'GDAS·钢化炉区·声光报警器' },
    pipeMidDetector: o.pipeMidDetector && Number.isFinite(o.pipeMidDetector.pos?.x)
      ? o.pipeMidDetector : { pos: { x: -25, y: 1.4, z: -4 }, name: 'GDAS·燃气主管·CH4 探测器' },
    argonO2: o.argonO2 && Number.isFinite(o.argonO2.pos?.x)
      ? o.argonO2 : { pos: { x: -30.8, y: 1.4, z: 23.5 }, name: 'GDAS·中空线·O2 探测器' },
    autoclaveO2: o.autoclaveO2 && Number.isFinite(o.autoclaveO2.pos?.x)
      ? o.autoclaveO2 : { pos: { x: 41.5, y: 1.6, z: 26.0 }, name: 'GDAS·高压釜·O2 探测器' },
    chemicalDetector: o.chemicalDetector && Number.isFinite(o.chemicalDetector.pos?.x)
      ? o.chemicalDetector : { pos: { x: 47.0, y: 1.8, z: 30.0 }, name: 'GDAS·化学品区·CH4 探测器' },
    controller: o.controller && Number.isFinite(o.controller.pos?.x)
      ? {
          pos: o.controller.pos,
          name: o.controller.name || 'GDAS·报警集中控制器',
          w: fin(o.controller.w, 1.8), d: fin(o.controller.d, 0.5), h: fin(o.controller.h, 2.0),
        }
      : { pos: { x: -55.0, y: 0, z: -12.5 }, name: 'GDAS·报警集中控制器', w: 1.8, d: 0.5, h: 2.0 },
    warningSign: o.warningSign && Number.isFinite(o.warningSign.pos?.x)
      ? {
          pos: o.warningSign.pos,
          name: o.warningSign.name || 'GDAS·厂区入口·可燃气体提示屏',
          w: fin(o.warningSign.w, 3.6), h: fin(o.warningSign.h, 1.4), d: fin(o.warningSign.d, 0.3),
        }
      : { pos: { x: -55, y: 3.2, z: 37 }, name: 'GDAS·厂区入口·可燃气体提示屏', w: 3.6, h: 1.4, d: 0.3 },
    labels: o.labels !== false,
  };
}

// ============================================================================
// 主入口
// ============================================================================
export function createGDAS(scene, rawCfg) {
  const cfg = normalizeGDAS(rawCfg);
  const group = new THREE.Group();
  group.name = '厂区可燃气体与有毒气体检测报警系统(示意)';
  group.userData.diagram = true;
  group.userData.diagramTitle = TITLE;
  group.userData.diagramSub = SUB;

  const detectorLeds = [];   // 12 探测器状态灯(心跳)
  const strobeLamps = [];    // 4 声光报警器警灯
  const strobeLEDs = [];     // 4 声光报警器状态 LED
  const solenoidCoils = [];  // 1 紧急切断电磁阀线圈
  const controllerRefs = []; // 报警控制器(LCD + 16 路信号灯 + 3 顶部灯)
  let partCount = 0;

  // ① 调压间 CH4 探测器
  const regD = addCombustibleDetector(group, cfg, cfg.regStationDetector);
  detectorLeds.push(regD.led);
  partCount += 6;

  // ② 调压间声光报警器
  const regS = addStrobe(group, cfg, cfg.regStationStrobe);
  strobeLamps.push(regS.lamp);
  strobeLEDs.push(regS.statusLed);
  partCount += 4;

  // ③ 紧急切断电磁阀
  const regV = addSolenoidValve(group, cfg, cfg.regStationSolenoid);
  solenoidCoils.push(regV.coil);
  partCount += 4;

  // ④ 钢化炉区 4 角 CH4 探测器
  for (const det of cfg.furnaceDetectors) {
    const r = addCombustibleDetector(group, cfg, det);
    detectorLeds.push(r.led);
    partCount += 6;
  }

  // ⑤ 钢化炉烟气 CO 探测器
  const coDet = addCOOrO2Detector(group, cfg, cfg.furnaceCO, 'CO');
  detectorLeds.push(coDet.led);
  partCount += 6;

  // ⑥ 钢化炉区声光报警器
  const furS = addStrobe(group, cfg, cfg.furnaceStrobe);
  strobeLamps.push(furS.lamp);
  strobeLEDs.push(furS.statusLed);
  partCount += 4;

  // ⑦ 燃气主管沿线 CH4 探测器
  const midD = addCombustibleDetector(group, cfg, cfg.pipeMidDetector);
  detectorLeds.push(midD.led);
  partCount += 6;

  // ⑧ 中空线 O2 探测器
  const o2a = addCOOrO2Detector(group, cfg, cfg.argonO2, 'O₂');
  detectorLeds.push(o2a.led);
  partCount += 6;

  // ⑨ 高压釜 O2 探测器
  const o2b = addCOOrO2Detector(group, cfg, cfg.autoclaveO2, 'O₂');
  detectorLeds.push(o2b.led);
  partCount += 6;

  // ⑩ 化学品区 CH4 探测器
  const chemD = addCombustibleDetector(group, cfg, cfg.chemicalDetector);
  detectorLeds.push(chemD.led);
  partCount += 6;

  // ⑪ 气体报警集中控制器
  const ctrl = addController(group, cfg);
  controllerRefs.push(ctrl);
  partCount += 32; // 1 机柜 + 1 LCD + 1 LCD 文字 + 16 信号灯 + 4 按钮 + 3 顶部灯 + 4 百叶 + 2 衬底

  // ⑫ 厂区入口可燃气体提示屏
  const warn = addWarningSign(group, cfg);
  controllerRefs.push({ warningScreen: warn.screen });
  partCount += 8; // 2 立柱 + 1 屏柜 + 1 屏面 + 1 屏面文字 + 1 防雨棚 + 2 衬底

  // ⑬ 标识牌 × 6
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: 'GDAS·燃气调压间', pos: { x: -50, y: 1.2, z: -4 } },
      { text: 'GDAS·钢化炉区', pos: { x: -1.5, y: 1.0, z: 5.5 } },
      { text: 'GDAS·燃气主管', pos: { x: -25, y: 2.4, z: -4 } },
      { text: 'GDAS·氩气工位', pos: { x: -31, y: 1.0, z: 23.5 } },
      { text: 'GDAS·气体报警控制器', pos: { x: -55.4, y: 2.2, z: -12.5 } },
      { text: 'GDAS·厂区入口提示屏', pos: { x: -55.4, y: 2.2, z: 37 } },
    ];
    for (const lt of labels) {
      const lab = makeLabel(lt.text, cfg.labelColor);
      if (lab) {
        lab.position.set(lt.pos.x, lt.pos.y, lt.pos.z);
        // 标牌朝向:大致面对来向
        lab.userData.diagram = true;
        lab.userData.diagramTitle = TITLE;
        lab.userData.diagramSub = SUB;
        group.add(lab);
        partCount++;
        labelCount++;
      }
    }
  }

  scene.add(group);

  return {
    root: group,
    enabled: true,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    update(t) {
      // 1) 12 探测器状态 LED 心跳(0.4Hz 巡检,绿青蓝微脉动)
      for (const led of detectorLeds) {
        if (!led || !led.material) continue;
        const beat = Math.sin(t * 2.5 + led.position.x * 0.3 + led.position.z * 0.5);
        led.material.emissiveIntensity = 0.5 + 0.2 * beat;
      }
      // 2) 4 声光报警器警灯(待机状态 0.6s 周期低强度绿,演示时偶尔变红快闪)
      for (let i = 0; i < strobeLamps.length; i++) {
        const lamp = strobeLamps[i];
        if (!lamp || !lamp.material) continue;
        const cycle = (t + i * 1.7) % 4.8;
        // 80% 时间绿色低强度(待机)
        if (cycle < 3.84) {
          lamp.material.color.setHex(0x4ade80);
          lamp.material.emissive.setHex(0x4ade80);
          lamp.material.emissiveIntensity = 0.25 + 0.1 * Math.sin(t * 1.5 + i);
        } else {
          // 20% 时间红色快闪(0.3s 周期)
          const flash = (cycle - 3.84) / 0.96; // 0~1
          const on = Math.sin(flash * Math.PI * 5) > 0;
          lamp.material.color.setHex(on ? 0xef4444 : 0x6b0e0e);
          lamp.material.emissive.setHex(on ? 0xef4444 : 0x6b0e0e);
          lamp.material.emissiveIntensity = on ? 0.95 : 0.15;
        }
      }
      // 3) 4 声光报警器状态 LED(绿/红随警灯)
      for (let i = 0; i < strobeLEDs.length; i++) {
        const led = strobeLEDs[i];
        if (!led || !led.material) continue;
        const cycle = (t + i * 1.7) % 4.8;
        if (cycle < 3.84) {
          led.material.color.setHex(0x4ade80);
          led.material.emissive.setHex(0x4ade80);
          led.material.emissiveIntensity = 0.4 + 0.1 * Math.sin(t * 1.5 + i);
        } else {
          led.material.color.setHex(0xef4444);
          led.material.emissive.setHex(0xef4444);
          led.material.emissiveIntensity = 0.9;
        }
      }
      // 4) 紧急切断电磁阀线圈(待机红灯低强度,演示时偶尔高亮代表"切断中")
      for (const coil of solenoidCoils) {
        if (!coil || !coil.material) continue;
        const cycle = (t + 0.5) % 6.0;
        if (cycle < 5.0) {
          // 待机
          coil.material.emissiveIntensity = 0.3 + 0.05 * Math.sin(t * 1.2);
        } else {
          // 切断(高亮 1s)
          coil.material.emissiveIntensity = 0.9;
        }
      }
      // 5) 报警控制器 LCD 屏微呼吸
      for (const ref of controllerRefs) {
        if (ref.lcd && ref.lcd.material) {
          ref.lcd.material.emissiveIntensity = 0.4 + 0.1 * Math.sin(t * 0.8);
        }
        // 16 路信号灯轮巡(0.3Hz 每路 1.6s 闪烁)
        if (ref.signalLeds) {
          for (let i = 0; i < ref.signalLeds.length; i++) {
            const led = ref.signalLeds[i];
            if (!led || !led.material) continue;
            const phase = (t * 0.6 + i * 0.1) % 1.6;
            led.material.emissiveIntensity = phase < 0.3 ? 0.8 : 0.3;
          }
        }
        // 3 顶部状态灯(运行/预警/报警 — 演示时常亮+轻脉动)
        if (ref.topLeds) {
          for (let i = 0; i < ref.topLeds.length; i++) {
            const led = ref.topLeds[i];
            if (!led || !led.material) continue;
            const beat = Math.sin(t * 1.0 + i * 1.5);
            led.material.emissiveIntensity = 0.5 + 0.15 * beat;
          }
        }
        // 厂区入口 LED 屏(微呼吸)
        if (ref.warningScreen && ref.warningScreen.material) {
          ref.warningScreen.material.emissiveIntensity = 0.35 + 0.1 * Math.sin(t * 0.7);
        }
      }
    },
    stats: {
      enabled: true,
      detectorCount: detectorLeds.length,        // 10 (调压间 CH4 1 + 钢化炉 4 + 钢化炉 CO 1 + 主管 CH4 1 + 中空 O2 1 + 高压釜 O2 1 + 化学品 CH4 1)
      strobeCount: strobeLamps.length,           // 2 (调压间 1 + 钢化炉区 1)
      solenoidCount: solenoidCoils.length,      // 1 (调压间紧急切断电磁阀)
      controllerCount: 1,                       // 1 (公辅西侧"十一联"补位 z=-12.5)
      warningSignCount: 1,                      // 1 (厂区入口可燃气体提示屏 z=37)
      labelCount,
      parts: partCount,
    },
  };
}
