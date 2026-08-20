// 门禁/周界防范系统可视化层(T-184 质量巡检 · 安防/弱电 系统普查新维度)
// 说明:对照 GB 50348-2018《安全防范工程技术标准》+ GB/T 37078-2018《出入口控制
//   系统技术要求》+ GA/T 394-2007《出入口控制系统技术要求》+ GB 10408.4-2000
//   《入侵探测器 第 4 部分:主动红外入侵探测器》,真实玻璃深加工厂(大型物资储备
//   单位/重要部位)GB 50348 强制要求"新建/改建/扩建项目应与主体工程同时设计/施工/
//   投入使用"。Web 搜索印证系统组成:
//   ① 出入口控制系统(ACS) = 门禁控制器 + 读卡器(EM/IC 卡)+ 电控锁 + 出门按钮 +
//      门磁 + 紧急破碎按钮 + 对讲门口机 + 门禁管理主机;每门 1 套;
//   ② 入侵报警系统(IDS) = 防区主机(总线/地址码制 32 防区)+ 主动红外对射探测器
//      (周界围墙立柱,4 角各 1 对,光束沿 X/Z 边形成封闭周界)+ 报警喇叭(110dB,4 角
//      外柱)+ 报警闪灯(红色频闪,4 角外柱,周期 0.8s);
//   ③ 联网管理:门禁管理主机 + 报警主机统一在监控中心显示,实时事件推送;
//
// 此前 T-182 CCTV 视频监控 + T-129 厂房大门 + T-180 消防 + T-183 防雷接地 已构建
// 大量"安全"维度,但独缺"门禁/周界防范"维度;落地门禁/周界防范 与 CCTV + 厂房大门
// + 消防 + 防雷接地 形成"安全防范工程"完整闭环(消防·监控·门禁·防雷 闭环),使
// "车间设备连接与布局连线"合理性(安全防范维度)一眼可读。
//
// 设计:
//  ① 纯几何增量(配置 ACCESS + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 6 道门禁点(主入口原片/成品 ×2 + 监控中心/中央控制/消防/高压釜控制 ×4);
//     每道门 = 门禁控制器(挂墙 0.20×0.30m)+ 读卡器(0.10×0.10m 门外侧)+ 出门按钮
//     (0.10×0.10m 门内侧 黄圈)+ 电控锁(0.20×0.08m 门上)+ 门磁(0.10×0.02m 门框)
//     = 5 件,共 30 件;
//  ③ 1 个对讲门口机(主入口原片进料门外);
//  ④ 1 台门禁管理主机(监控中心内,深色 19" 机柜 + 17" 液晶屏 + 状态指示灯);
//  ⑤ 周界防范 = 4 立柱(厂房 4 角外 3m),每柱顶 1 发射端 + 1 接收端(沿 X/Z 边形成
//     封闭周界光束)= 8 件 + 4 个报警喇叭 + 4 个报警闪灯(频闪 0.8s)= 8 件 = 16 件;
//  ⑥ 1 台防区主机(中控室,总线制 32 防区 + LED 指示灯 + LCD 屏);
//  ⑦ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture;
//  ⑧ 所有构件 userData.diagram 标记 → pick-identify 读作"门禁/周界防范(示意)"。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeAccess(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const rect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: Number.isFinite(o.factoryRect.xMin) ? o.factoryRect.xMin : -55,
        xMax: Number.isFinite(o.factoryRect.xMax) ? o.factoryRect.xMax : 55,
        zMin: Number.isFinite(o.factoryRect.zMin) ? o.factoryRect.zMin : -18,
        zMax: Number.isFinite(o.factoryRect.zMax) ? o.factoryRect.zMax : 30,
      }
    : { xMin: -55, xMax: 55, zMin: -18, zMax: 30 };
  const doorAccess = Array.isArray(o.doorAccess)
    ? o.doorAccess.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const irPairs = Array.isArray(o.irPairs)
    ? o.irPairs.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const sirens = Array.isArray(o.sirens)
    ? o.sirens.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const strobes = Array.isArray(o.strobes)
    ? o.strobes.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const doorStation = o.doorStation && Number.isFinite(o.doorStation.pos?.x)
    ? o.doorStation : null;
  const acsHost = o.acsHost && Number.isFinite(o.acsHost.pos?.x)
    ? o.acsHost : null;
  const alarmHost = o.alarmHost && Number.isFinite(o.alarmHost.pos?.x)
    ? o.alarmHost : null;
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    controllerColor: col(o.controllerColor, 0x2c3542),
    controllerAccent: col(o.controllerAccent, 0x39c6e0),
    readerColor: col(o.readerColor, 0x4a5360),
    readerAccent: col(o.readerAccent, 0x4ade80),
    buttonColor: col(o.buttonColor, 0x6b7a88),
    buttonAccent: col(o.buttonAccent, 0xf2c200),
    lockColor: col(o.lockColor, 0x6b7a88),
    doorSensorColor: col(o.doorSensorColor, 0x39424b),
    doorstationColor: col(o.doorstationColor, 0x39424b),
    hostColor: col(o.hostColor, 0x1a1f25),
    hostAccent: col(o.hostAccent, 0x39c6e0),
    irEmitterColor: col(o.irEmitterColor, 0x2c3542),
    irReceiverColor: col(o.irReceiverColor, 0x2c3542),
    irLensColor: col(o.irLensColor, 0x14191f),
    sirenColor: col(o.sirenColor, 0xc23a2f),
    strobeColor: col(o.strobeColor, 0xff5b3a),
    perimeterPoleColor: col(o.perimeterPoleColor, 0x6b7a88),
    perimeterPoleH: pos(o.perimeterPoleH, 3.5),
    perimeterPoleOff: pos(o.perimeterPoleOff, 3.0),
    labelColor: col(o.labelColor, 0x39c6e0),
    doorAccess, irPairs, sirens, strobes,
    doorStation, acsHost, alarmHost,
    strobePeriod: pos(o.strobePeriod, 0.8),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '门禁/周界防范(示意)';
const SUB = '门禁控制器 + 读卡器 + 电控锁 + 出门按钮 + 门磁 + 对讲门口机 + 门禁管理主机 + 红外对射 + 报警喇叭 + 报警闪灯 + 防区主机';

// 通用构件标记
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机;DOM 缺失返回 null)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 320, py = 64;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + color.toString(16).padStart(6, '0');
  const r = 10, x = 3, y = 3, w = px - 6, h = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(14,23,34,0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hex;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(2.0, 0.4, 1);
  return sp;
}

// 单段管/杆(沿 a→b 定向;通用 addStrut 沿用 LIGHTNING 模式)
function addStrut(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mesh.userData.diagram = true;
  mesh.userData.diagramTitle = TITLE;
  mesh.userData.diagramSub = SUB;
  group.add(mesh);
}

// —— ① 门禁单门(每道门 = 门禁控制器 + 读卡器 + 出门按钮 + 电控锁 + 门磁) ——
function addDoorAccess(group, cfg, onPart) {
  const ctrlMat = new THREE.MeshStandardMaterial({ color: cfg.controllerColor, metalness: 0.4, roughness: 0.5 });
  const ctrlAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.controllerAccent, emissive: cfg.controllerAccent, emissiveIntensity: 0.6, toneMapped: false,
  });
  const readerMat = new THREE.MeshStandardMaterial({ color: cfg.readerColor, metalness: 0.3, roughness: 0.6 });
  const readerAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.readerAccent, emissive: cfg.readerAccent, emissiveIntensity: 0.7, toneMapped: false,
  });
  const buttonMat = new THREE.MeshStandardMaterial({ color: cfg.buttonColor, metalness: 0.3, roughness: 0.6 });
  const buttonAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.buttonAccent, emissive: cfg.buttonAccent, emissiveIntensity: 0.4, toneMapped: false,
  });
  const lockMat = new THREE.MeshStandardMaterial({ color: cfg.lockColor, metalness: 0.6, roughness: 0.4 });
  const sensorMat = new THREE.MeshStandardMaterial({ color: cfg.doorSensorColor, metalness: 0.3, roughness: 0.6 });

  let doors = 0;
  for (const d of cfg.doorAccess) {
    const isOut = d.side === 'out';
    const sign = isOut ? 1 : -1; // 室外:向外推,室内:向内推
    // 门禁控制器(挂墙 0.20×0.30m,深钢灰,前板状态指示灯 2 个)
    const ctrl = mark(new THREE.Group());
    ctrl.position.set(d.pos.x, d.pos.y, d.pos.z);
    if (d.ry) ctrl.rotation.y = d.ry;
    group.add(ctrl); onPart();
    const box = mark(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.30, 0.05), ctrlMat));
    ctrl.add(box); onPart();
    // 状态指示灯 2 个(青蓝,通电态) ——
    for (const dy of [0.05, -0.05]) {
      const led = mark(new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.025),
        new THREE.MeshStandardMaterial({ color: cfg.controllerAccent, emissive: cfg.controllerAccent, emissiveIntensity: 0.8, toneMapped: false })));
      led.position.set(0.06, dy, 0.026);
      ctrl.add(led); onPart();
    }
    // 读卡器(0.10×0.10m,深灰,感应区青绿发光)
    const reader = mark(new THREE.Group());
    reader.position.set(d.pos.x + sign * 0.25, d.pos.y - 0.05, d.pos.z);
    if (d.ry) reader.rotation.y = d.ry;
    group.add(reader); onPart();
    const rBox = mark(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.03), readerMat));
    reader.add(rBox); onPart();
    const rLed = mark(new THREE.Mesh(new THREE.CircleGeometry(0.025, 12), readerAccentMat));
    rLed.position.set(0, 0, 0.016);
    reader.add(rLed); onPart();
    // 出门按钮(0.10×0.10m,黄圈中心)
    const btn = mark(new THREE.Group());
    btn.position.set(d.pos.x - sign * 0.25, d.pos.y - 0.05, d.pos.z);
    if (d.ry) btn.rotation.y = d.ry;
    group.add(btn); onPart();
    const bBox = mark(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.03), buttonMat));
    btn.add(bBox); onPart();
    const bLed = mark(new THREE.Mesh(new THREE.CircleGeometry(0.025, 12), buttonAccentMat));
    bLed.position.set(0, 0, 0.016);
    btn.add(bLed); onPart();
    // 电控锁(0.20×0.08m,门扇上方,钢灰)
    const lock = mark(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 0.05), lockMat));
    lock.position.set(d.pos.x, d.pos.y + 0.30, d.pos.z + sign * 0.05);
    if (d.ry) lock.rotation.y = d.ry;
    group.add(lock); onPart();
    // 门磁(0.10×0.02m,门框条)
    const sensor = mark(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.02, 0.02), sensorMat));
    sensor.position.set(d.pos.x + sign * 0.12, d.pos.y - 0.20, d.pos.z);
    if (d.ry) sensor.rotation.y = d.ry;
    group.add(sensor); onPart();
    doors++;
  }
  return doors;
}

// —— ② 对讲门口机(主入口,人员呼叫值班室/监控中心) ——
function addDoorStation(group, cfg, onPart) {
  if (!cfg.doorStation) return 0;
  const d = cfg.doorStation;
  const g = mark(new THREE.Group());
  g.position.set(d.pos.x, d.pos.y, d.pos.z);
  if (d.ry) g.rotation.y = d.ry;
  group.add(g); onPart();
  // 主机箱(0.20×0.28m,深钢灰)
  const mat = new THREE.MeshStandardMaterial({ color: cfg.doorstationColor, metalness: 0.4, roughness: 0.5 });
  const body = mark(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.28, 0.06), mat));
  g.add(body); onPart();
  // 摄像头小孔(顶)
  const cam = mark(new THREE.Mesh(new THREE.CircleGeometry(0.012, 8),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.6, roughness: 0.3 })));
  cam.position.set(0, 0.10, 0.031);
  g.add(cam); onPart();
  // 呼叫按钮(中部,大圆按钮 青蓝发光)
  const callBtn = mark(new THREE.Mesh(new THREE.CircleGeometry(0.025, 16),
    new THREE.MeshStandardMaterial({ color: cfg.controllerAccent, emissive: cfg.controllerAccent, emissiveIntensity: 0.9, toneMapped: false })));
  callBtn.position.set(0, 0, 0.031);
  g.add(callBtn); onPart();
  // 扬声器栅格(底)
  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.5, roughness: 0.5 });
  for (let i = 0; i < 5; i++) {
    const slot = mark(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.005), speakerMat));
    slot.position.set(0, -0.07 + i * 0.025, 0.031);
    g.add(slot); onPart();
  }
  return 1;
}

// —— ③ 门禁管理主机(监控中心内,深色 19" 机柜 + 17" 液晶屏 + 状态指示灯) ——
function addAcsHost(group, cfg, onPart) {
  if (!cfg.acsHost) return 0;
  const h = cfg.acsHost;
  const g = mark(new THREE.Group());
  g.position.set(h.pos.x, h.pos.y, h.pos.z);
  group.add(g); onPart();
  // 机柜(0.6×1.8×0.6m)
  const mat = new THREE.MeshStandardMaterial({ color: cfg.hostColor, metalness: 0.4, roughness: 0.5 });
  const cab = mark(new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), mat));
  cab.position.y = h.h / 2;
  g.add(cab); onPart();
  // 17" 液晶屏(深色屏 + 青蓝发光,装在机柜正面顶部)
  if (h.screen) {
    const screenBezel = mark(new THREE.Mesh(new THREE.BoxGeometry(h.screen.w + 0.02, h.screen.h + 0.02, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.3, roughness: 0.6 })));
    screenBezel.position.set(0, h.h - h.screen.h / 2 - 0.1, h.d / 2 + 0.01);
    g.add(screenBezel); onPart();
    const screen = mark(new THREE.Mesh(new THREE.PlaneGeometry(h.screen.w, h.screen.h),
      new THREE.MeshStandardMaterial({ color: h.screen.color, emissive: h.screen.accent, emissiveIntensity: 0.5, toneMapped: false })));
    screen.position.set(0, h.h - h.screen.h / 2 - 0.1, h.d / 2 + 0.021);
    g.add(screen); onPart();
  }
  // 状态指示灯 4 个(青蓝,装在屏下方)
  for (let i = 0; i < 4; i++) {
    const led = mark(new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.025),
      new THREE.MeshStandardMaterial({ color: cfg.hostAccent, emissive: cfg.hostAccent, emissiveIntensity: 0.8, toneMapped: false })));
    led.position.set(-0.20 + i * 0.08, h.h - 0.4, h.d / 2 + 0.011);
    g.add(led); onPart();
  }
  // 散热百叶(底)
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.3, roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    const slot = mark(new THREE.Mesh(new THREE.BoxGeometry(h.w * 0.7, 0.015, 0.005), ventMat));
    slot.position.set(0, 0.10 + i * 0.04, h.d / 2 + 0.011);
    g.add(slot); onPart();
  }
  return 1;
}

// —— ④ 红外对射探测器(周界 4 角立柱,1 立柱 = 1 发射 + 1 接收) ——
// 同时构建 4 根立柱(避免重复)
function addIrBeams(group, cfg, onPart) {
  const irMat = new THREE.MeshStandardMaterial({ color: cfg.irEmitterColor, metalness: 0.4, roughness: 0.5 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: cfg.irLensColor, emissive: 0xff3322, emissiveIntensity: 0.6, toneMapped: false,
  });
  const poleMat = new THREE.MeshStandardMaterial({ color: cfg.perimeterPoleColor, metalness: 0.4, roughness: 0.5 });

  // 按位置聚合,4 立柱各 2 件(发射+接收)
  const poles = new Map();
  for (const p of cfg.irPairs) {
    const key = `${p.pos.x.toFixed(3)},${p.pos.z.toFixed(3)}`;
    if (!poles.has(key)) poles.set(key, []);
    poles.get(key).push(p);
  }

  let beamCount = 0;
  let poleCount = 0;
  for (const [, list] of poles) {
    const pos = list[0].pos;
    // 立柱(3.5m 高 0.1m 半径)
    const pole = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, cfg.perimeterPoleH, 8), poleMat));
    pole.position.set(pos.x, cfg.perimeterPoleH / 2, pos.z);
    group.add(pole); onPart();
    poleCount++;
    // 每柱 1 发射器 + 1 接收器
    for (const p of list) {
      const beam = mark(new THREE.Group());
      beam.position.set(pos.x, pos.y, pos.z);
      // 朝向由 dir 决定(朝 X+ / X- / Z+ / Z-)
      switch (p.dir) {
        case 'east':  beam.rotation.y = -Math.PI / 2; break;
        case 'west':  beam.rotation.y =  Math.PI / 2; break;
        case 'south': beam.rotation.y =  Math.PI;     break;
        case 'north': beam.rotation.y =  0;           break;
        default:      beam.rotation.y = 0;
      }
      group.add(beam); onPart();
      // 设备箱(0.20×0.10×0.05m)
      const box = mark(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.05), irMat));
      beam.add(box); onPart();
      // 红外镜头(深色,发光表示对射光束)
      const lens = mark(new THREE.Mesh(new THREE.CircleGeometry(0.025, 16), lensMat));
      lens.position.set(p.isEmitter ? 0.105 : 0.105, 0, 0.026);
      beam.add(lens); onPart();
      // 顶部小型遮阳罩
      const sun = mark(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.08), irMat));
      sun.position.set(0.05, 0.06, 0);
      beam.add(sun); onPart();
      beamCount++;
    }
  }
  return { beamCount, poleCount };
}

// —— ⑤ 报警喇叭(110dB,周界四角外柱) ——
function addSirens(group, cfg, onPart) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.sirenColor, metalness: 0.3, roughness: 0.5 });
  let n = 0;
  for (const s of cfg.sirens) {
    const g = mark(new THREE.Group());
    g.position.set(s.pos.x, s.pos.y, s.pos.z);
    group.add(g); onPart();
    // 喇叭主体(喇叭口朝下/外,梯形)
    const body = mark(new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.18, 8, 1, true), mat));
    body.rotation.x = Math.PI; // 喇叭口朝外
    g.add(body); onPart();
    // 安装底座
    const base = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), mat));
    base.position.y = 0.10;
    g.add(base); onPart();
    n++;
  }
  return n;
}

// —— ⑥ 报警闪灯(红色频闪,周界四角外柱) ——
function addStrobes(group, cfg, onPart) {
  const lensMat = new THREE.MeshStandardMaterial({
    color: cfg.strobeColor, emissive: cfg.strobeColor, emissiveIntensity: 0.8, toneMapped: false,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.4, roughness: 0.5 });
  const strobes = [];
  for (const s of cfg.strobes) {
    const g = mark(new THREE.Group());
    g.position.set(s.pos.x, s.pos.y, s.pos.z);
    group.add(g); onPart();
    // 底座(深色)
    const base = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), baseMat));
    base.position.y = 0.02;
    g.add(base); onPart();
    // 红色频闪灯罩(半球)
    const lens = mark(new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), lensMat));
    lens.position.y = 0.04;
    g.add(lens); onPart();
    strobes.push({ id: s.id, lensMat });
  }
  return strobes;
}

// —— ⑦ 防区主机(总线制 32 防区,落位中控室) ——
function addAlarmHost(group, cfg, onPart) {
  if (!cfg.alarmHost) return 0;
  const h = cfg.alarmHost;
  const g = mark(new THREE.Group());
  g.position.set(h.pos.x, h.pos.y, h.pos.z);
  group.add(g); onPart();
  // 机柜(0.55×1.7×0.5m)
  const mat = new THREE.MeshStandardMaterial({ color: cfg.controllerColor, metalness: 0.4, roughness: 0.5 });
  const cab = mark(new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), mat));
  cab.position.y = h.h / 2;
  g.add(cab); onPart();
  // LCD 屏(顶部)
  const lcd = mark(new THREE.Mesh(new THREE.PlaneGeometry(h.w * 0.6, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x0c2e3d, emissive: 0x39c6e0, emissiveIntensity: 0.5, toneMapped: false })));
  lcd.position.set(0, h.h - 0.18, h.d / 2 + 0.001);
  g.add(lcd); onPart();
  // 防区 LED 指示灯 4×8 = 32 个(2 行 4 列,模拟 32 防区)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 16; col++) {
      const led = mark(new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.012),
        new THREE.MeshStandardMaterial({ color: h.ledAccent, emissive: h.ledAccent, emissiveIntensity: 0.7, toneMapped: false })));
      led.position.set(-h.w * 0.4 + col * (h.w * 0.8 / 15), h.h - 0.45 - row * 0.04, h.d / 2 + 0.001);
      g.add(led); onPart();
    }
  }
  // 报警指示灯 1 个(红色,中部,演示常态)
  const alarmLed = mark(new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.025),
    new THREE.MeshStandardMaterial({ color: h.ledAlarm, emissive: h.ledAlarm, emissiveIntensity: 0.3, toneMapped: false })));
  alarmLed.position.set(0, h.h - 0.7, h.d / 2 + 0.001);
  g.add(alarmLed); onPart();
  // 键盘区(底部,小方块代表 12 按键)
  const keyMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.3, roughness: 0.6 });
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const k = mark(new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.005), keyMat));
      k.position.set(-0.04 + col * 0.04, 0.15 + row * 0.04, h.d / 2 + 0.003);
      g.add(k); onPart();
    }
  }
  return 1;
}

// 创建门禁/周界防范系统可视化层(返回 { root, enabled, setEnabled, update, stats })
export function createAccess(scene, rawCfg) {
  const cfg = normalizeAccess(rawCfg);
  const group = new THREE.Group();
  group.name = '门禁/周界防范层';

  let partCount = 0;
  const onPart = () => { partCount++; };

  // ① 门禁点 ×6
  const doors = addDoorAccess(group, cfg, onPart);
  // ② 对讲门口机 ×1
  const doorStation = addDoorStation(group, cfg, onPart);
  // ③ 门禁管理主机 ×1
  const acsHost = addAcsHost(group, cfg, onPart);
  // ④ 周界红外对射(4 立柱 × 2 = 8 件)
  const irStats = addIrBeams(group, cfg, onPart);
  // ⑤ 报警喇叭 ×4
  const sirens = addSirens(group, cfg, onPart);
  // ⑥ 报警闪灯 ×4(返回 strobes 含 lensMat 用于 update 频闪)
  const strobes = addStrobes(group, cfg, onPart);
  // ⑦ 防区主机 ×1
  const alarmHost = addAlarmHost(group, cfg, onPart);

  // ⑧ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labelTexts = [
      { text: '门禁·主入口·门禁控制器', pos: { x: cfg.doorAccess[0]?.pos.x ?? 50, y: cfg.doorAccess[0]?.pos.y + 0.5 ?? 2.1, z: cfg.doorAccess[0]?.pos.z - 0.6 ?? -40.9 } },
      { text: '门禁·监控中心·管理主机', pos: { x: cfg.acsHost?.pos.x ?? -55, y: cfg.acsHost?.pos.y + 2.2 ?? 2.2, z: cfg.acsHost?.pos.z + 0.7 ?? 12.2 } },
      { text: '周界防范·红外对射 + 报警喇叭/闪灯', pos: { x: 0, y: 0.3, z: cfg.factoryRect.zMin - 4.5 } },
      { text: '门禁·防区主机·32 防区', pos: { x: cfg.alarmHost?.pos.x ?? -45.5, y: cfg.alarmHost?.pos.y + 2.2 ?? 2.2, z: cfg.alarmHost?.pos.z - 0.7 ?? 8.8 } },
    ];
    for (const lt of labelTexts) {
      const lab = makeLabel(lt.text, cfg.labelColor);
      if (lab) {
        lab.position.set(lt.pos.x, lt.pos.y, lt.pos.z);
        lab.userData.diagram = true;
        lab.userData.diagramTitle = TITLE;
        lab.userData.diagramSub = SUB;
        group.add(lab);
        partCount++;
        labelCount++;
      }
    }
  }

  // 暴露到场景
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // 内部状态:报警闪灯频闪相位(0/1)
  let strobePhase = 0;
  let lastT = 0;

  return {
    root: group,
    enabled: cfg.enabled,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    update(t) {
      // 报警闪灯红色频闪(周期 strobePeriod):亮 0.4T / 暗 0.6T
      if (!strobes || strobes.length === 0) return;
      if (!Number.isFinite(t)) t = lastT + 1 / 60;
      const dt = Number.isFinite(t - lastT) ? Math.max(0, t - lastT) : 1 / 60;
      lastT = t;
      strobePhase = (strobePhase + dt) % cfg.strobePeriod;
      const onT = cfg.strobePeriod * 0.4;
      const intensity = strobePhase < onT ? 1.2 : 0.18;
      for (const s of strobes) {
        if (s.lensMat) s.lensMat.emissiveIntensity = intensity;
      }
    },
    stats: {
      enabled: cfg.enabled,
      doorAccess: doors,
      doorStation: doorStation ? 1 : 0,
      acsHost: acsHost ? 1 : 0,
      irBeams: irStats.beamCount,
      irPoles: irStats.poleCount,
      sirens,
      strobes: strobes.length,
      alarmHost: alarmHost ? 1 : 0,
      labels: labelCount,
      parts: partCount,
    },
  };
}
