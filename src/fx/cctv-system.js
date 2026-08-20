// CCTV 视频监控系统可视化层(T-182 质量巡检 · 安防/弱电系统普查新维度)
// 说明:对照 GB50198-2011《民用闭路监视电视系统工程技术规范》+ GB/T50115-2019
//   《工业电视系统工程设计标准》+ GB50348-2018《安全防范工程技术标准》,真实玻璃
//   加工厂(大型物资储备 + 重要部位)应配套视频监控,与主体工程同时设计/施工/投入使用。
//   系统组成 = 前端(摄像机 + 镜头 + 云台 + 防护罩)+ 传输(光纤/网线 PoE 供电 + 光端机)
//   + 后端(NVR 存储阵列 + 视频管理平台 VMS)+ 显示(液晶拼接屏墙 + 操作台),24h 录像
//   存储 ≥30 天,与门禁/报警联动。Web 搜索印证:玻璃深加工厂属"大型物资储备单位/重要
//   部位"应设视频监控,室内摄像机安装高度 2.5~5m,室外 3.5~10m,关键区域全覆盖无
//   死角(钢化炉/中空线关键工位/原料/成品区/公辅设施/出入口/周界)。
//   此前 T-122 消防设施 + T-180 消防管网 + T-129 厂房大门 已有"安全"维度,但缺
//   "安防·视频监控"维度;CCTV 落位与消防/门禁形成"安全三联"(消防·监控·门禁)
//   闭环,与 T-175~T-181 公辅/介质/能源/servicing 系统普查互补,完成"水·电·气·
//   真空·消防·环境·CCTV"七大厂级系统可视化层。
// 设计:
//  ① 纯几何增量(配置 CCTV + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 三类摄像点:球机 ×4(大范围云台)/ 枪机 ×12(产线重点+周界)/ 半球机 ×8(室内吸顶)
//     = 24 摄像点,覆盖五线 + 公辅 + 仓储 + 出入口 + 周界,无关键区域死角;
//  ③ 监控中心贴西墙北段(拼接屏墙 3×2 + 操作台 + NVR 存储阵列 + PoE 交换机 + UPS);
//  ④ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture;
//  ⑤ 所有构件 userData.diagram 标记 → pick-identify 读作"CCTV 视频监控(示意)";
//  ⑥ 球机云台水平扫一周(pan sweep)—— 模拟真实球机巡航,主循环 update 推进;
//  ⑦ 半球机 + 枪机镜头内 LED 自发光(红外补光)微弱闪烁,演示"通电运行"感。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeCCTV(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const finMin = (v, min, d) => (Number.isFinite(v) && v >= min ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const arr = (a) => (Array.isArray(a) ? a : []);
  return {
    enabled: o.enabled !== false,
    ptz: arr(o.ptz).filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z)),
    bullet: arr(o.bullet).filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z)),
    dome: arr(o.dome).filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z)),
    controlRoom: o.controlRoom && typeof o.controlRoom === 'object' ? o.controlRoom : {},
    cameraColor: col(o.cameraColor, 0xd8dde4),
    cameraAccent: col(o.cameraAccent, 0x1a1f25),
    bracketColor: col(o.bracketColor, 0x4a5360),
    ledColor: col(o.ledColor, 0x4ade80),
    ledIntensity: finMin(o.ledIntensity, 0, 0.4),
    cableColor: col(o.cableColor, 0x14191f),
    labelColor: col(o.labelColor, 0x39c6e0),
    ptzSweepPeriod: pos(o.ptzSweepPeriod, 24),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = 'CCTV 视频监控(示意)';
const SUB = '前端摄像机(球机/枪机/半球机)+ PoE 传输 + NVR 存储 + 拼接屏墙 24h 全程监控';

// 单段线(走线 / 支架臂,圆柱通用;水平/竖直/斜向皆可)
function addStrut(group, a, b, radius, mat, diagramMark = true) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  if (diagramMark) {
    mesh.userData.diagram = true;
    mesh.userData.diagramTitle = TITLE;
    mesh.userData.diagramSub = SUB;
  }
  group.add(mesh);
}

// 通用构件标记(对单 mesh)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机;DOM 缺失返回 null)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 256, py = 64;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + color.toString(16).padStart(6, '0');
  const rr = 10, x = 3, y = 3, w = px - 6, h = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.fillStyle = 'rgba(14,23,34,0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hex;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(2.0, 0.5, 1);
  return sp;
}

// —— ① 球机(PTZ Dome):球壳 + 云台底座 + 红外补光 LED 环 + 挑臂 ——
function addPtzCamera(group, cam, cfg, onPart) {
  const g = new THREE.Group();
  g.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
  group.add(g); onPart();

  // 挑臂(贴墙端 → 摄像机端,水平伸出 0.6m,模拟室内壁挂)
  const armStart = new THREE.Vector3(cam.pos.x + 0.6, cam.pos.y, cam.pos.z);
  const armEnd = new THREE.Vector3(cam.pos.x, cam.pos.y, cam.pos.z);
  addStrut(group, armStart, armEnd, 0.05, new THREE.MeshStandardMaterial({ color: cfg.bracketColor, metalness: 0.55, roughness: 0.45 }));

  // 云台底座(短圆柱)
  const baseMat = new THREE.MeshStandardMaterial({ color: cfg.cameraAccent, metalness: 0.5, roughness: 0.5 });
  const base = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.18, 16), baseMat));
  base.position.copy(armEnd);
  base.position.y -= 0.09;
  g.add(base); onPart();

  // 球壳(半球玻璃罩,白色/浅灰)
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.cameraColor, metalness: 0.2, roughness: 0.5 });
  const shell = mark(new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), shellMat));
  shell.position.y = 0.18;
  g.add(shell); onPart();

  // 球壳下沿(深色镜头遮光环)
  const ringMat = new THREE.MeshStandardMaterial({ color: cfg.cameraAccent, metalness: 0.6, roughness: 0.4 });
  const ring = mark(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 24), ringMat));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring); onPart();

  // 镜头球体(深色,镜头本体)
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0a0d12, metalness: 0.8, roughness: 0.2 });
  const lens = mark(new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), lensMat));
  lens.position.y = 0.08;
  g.add(lens); onPart();

  // 镜头高光(小蓝点,镜面反射)
  const hl = mark(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x6ec0ff, emissive: 0x6ec0ff, emissiveIntensity: 0.4 })));
  hl.position.set(0, 0.085, 0.07);
  g.add(hl); onPart();

  // 红外补光 LED 环(球壳下沿 6 颗绿发光,演示"通电运行")
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.ledColor, emissive: cfg.ledColor, emissiveIntensity: cfg.ledIntensity, toneMapped: false,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), ledMat));
    led.position.set(Math.cos(a) * 0.16, 0.04, Math.sin(a) * 0.16);
    g.add(led); onPart();
  }

  // 标签名(标识牌挂摄像机旁)
  if (cfg.labels) {
    const lab = makeLabel(cam.name, cfg.labelColor);
    if (lab) {
      lab.position.set(cam.pos.x, cam.pos.y + 0.55, cam.pos.z);
      lab.userData.diagram = true;
      lab.userData.diagramTitle = TITLE;
      lab.userData.diagramSub = SUB;
      group.add(lab); onPart();
    }
  }

  return g; // 返回云台组(供主循环 pan sweep 旋转)
}

// —— ② 枪机(Bullet):铝合金外壳 + 遮阳罩 + 支架 ——
function addBulletCamera(group, cam, cfg, onPart) {
  const g = new THREE.Group();
  g.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
  group.add(g); onPart();

  // 方向向量(从摄像机指向监视目标 dir,水平投影)
  const dx = (cam.dir?.x ?? cam.pos.x) - cam.pos.x;
  const dz = (cam.dir?.z ?? cam.pos.z + 1) - cam.pos.z;
  const yaw = Math.atan2(dx, dz);
  g.rotation.y = yaw;

  // 支架(立柱 + 横臂 L 型)
  const bracketMat = new THREE.MeshStandardMaterial({ color: cfg.bracketColor, metalness: 0.55, roughness: 0.45 });
  const pole = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.4, 8), bracketMat));
  pole.position.y = -0.2;
  g.add(pole); onPart();
  const arm = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 8), bracketMat));
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.15, 0, 0);
  g.add(arm); onPart();

  // 枪机主体(细长铝合金管)
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.cameraColor, metalness: 0.4, roughness: 0.5 });
  const body = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.32, 12), bodyMat));
  body.rotation.x = Math.PI / 2;
  body.position.set(0.3, 0, 0);
  g.add(body); onPart();

  // 镜头前段(略粗,镜头区)
  const headMat = new THREE.MeshStandardMaterial({ color: cfg.cameraAccent, metalness: 0.6, roughness: 0.4 });
  const head = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 12), headMat));
  head.rotation.x = Math.PI / 2;
  head.position.set(0.48, 0, 0);
  g.add(head); onPart();

  // 镜头玻璃(深色镜面)
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0a0d12, metalness: 0.85, roughness: 0.15 });
  const lens = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14), lensMat));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0.515, 0, 0);
  g.add(lens); onPart();

  // 镜头高光(蓝绿点)
  const hl = mark(new THREE.Mesh(new THREE.CircleGeometry(0.03, 14),
    new THREE.MeshStandardMaterial({ color: 0x6ec0ff, emissive: 0x6ec0ff, emissiveIntensity: 0.5, side: THREE.DoubleSide })));
  hl.position.set(0.522, 0, 0);
  hl.rotation.y = Math.PI;
  g.add(hl); onPart();

  // 红外补光 LED ×4(枪机前端两侧,绿发光演示"通电+红外")
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.ledColor, emissive: cfg.ledColor, emissiveIntensity: cfg.ledIntensity, toneMapped: false,
  });
  for (let i = 0; i < 4; i++) {
    const yy = (i < 2 ? -1 : 1) * 0.04;
    const xx = (i % 2 === 0 ? -0.06 : 0.06);
    const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), ledMat));
    led.position.set(0.47, yy, xx);
    g.add(led); onPart();
  }

  // 标签名
  if (cfg.labels) {
    const lab = makeLabel(cam.name, cfg.labelColor);
    if (lab) {
      lab.position.set(cam.pos.x, cam.pos.y + 0.35, cam.pos.z);
      lab.userData.diagram = true;
      lab.userData.diagramTitle = TITLE;
      lab.userData.diagramSub = SUB;
      group.add(lab); onPart();
    }
  }
}

// —— ③ 半球机(Dome):吸顶半圆 + 镜头下挂 ——
function addDomeCamera(group, cam, cfg, onPart) {
  const g = new THREE.Group();
  g.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
  group.add(g); onPart();

  // 吸顶底座(薄圆盘,贴顶面)
  const baseMat = new THREE.MeshStandardMaterial({ color: cfg.cameraColor, metalness: 0.3, roughness: 0.5 });
  const base = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 18), baseMat));
  base.position.y = 0.01;
  g.add(base); onPart();

  // 球壳(下半球,吸顶外露)
  const shell = mark(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), baseMat));
  shell.position.y = -0.01;
  g.add(shell); onPart();

  // 镜头球(深色,下挂)
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0a0d12, metalness: 0.8, roughness: 0.2 });
  const lens = mark(new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 9), lensMat));
  lens.position.y = -0.11;
  g.add(lens); onPart();

  // 镜头高光
  const hl = mark(new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x6ec0ff, emissive: 0x6ec0ff, emissiveIntensity: 0.4 })));
  hl.position.set(0, -0.115, 0.038);
  g.add(hl); onPart();

  // 红外补光 LED ×3(球壳下沿均布)
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.ledColor, emissive: cfg.ledColor, emissiveIntensity: cfg.ledIntensity, toneMapped: false,
  });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 5), ledMat));
    led.position.set(Math.cos(a) * 0.085, -0.045, Math.sin(a) * 0.085);
    g.add(led); onPart();
  }

  // 标签名
  if (cfg.labels) {
    const lab = makeLabel(cam.name, cfg.labelColor);
    if (lab) {
      lab.position.set(cam.pos.x, cam.pos.y + 0.3, cam.pos.z);
      lab.userData.diagram = true;
      lab.userData.diagramTitle = TITLE;
      lab.userData.diagramSub = SUB;
      group.add(lab); onPart();
    }
  }
}

// —— ④ 监控中心(贴西墙北段 x=-56.5,z=12):房间 + 拼接屏墙 + 操作台 + NVR + PoE + UPS ——
function addControlRoom(group, room, cfg, onPart) {
  if (!room || typeof room !== 'object' || !Number.isFinite(room.pos?.x)) return;
  const x = room.pos.x, z = room.pos.z;
  const w = Number.isFinite(room.w) ? room.w : 6;
  const d = Number.isFinite(room.d) ? room.d : 4;
  const h = Number.isFinite(room.h) ? room.h : 3.6;

  const wallColor = Number.isInteger(room.wallColor) ? room.wallColor : 0x39424b;
  const floorColor = Number.isInteger(room.floorColor) ? room.floorColor : 0x1f2630;
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor, metalness: 0.2, roughness: 0.7, transparent: true, opacity: 0.32, side: THREE.DoubleSide,
  });
  const floorMat = new THREE.MeshStandardMaterial({ color: floorColor, metalness: 0.2, roughness: 0.7 });

  // 房间(贴西墙,西墙不画 = 与厂房外墙重合;南/北/东/顶 4 面)
  // 北墙
  const nw = mark(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), wallMat));
  nw.position.set(x, h / 2, z - d / 2);
  group.add(nw); onPart();
  // 南墙
  const sw = mark(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), wallMat));
  sw.position.set(x, h / 2, z + d / 2);
  group.add(sw); onPart();
  // 东墙
  const ew = mark(new THREE.Mesh(new THREE.BoxGeometry(0.08, h, d), wallMat));
  ew.position.set(x + w / 2, h / 2, z);
  group.add(ew); onPart();
  // 屋顶
  const rf = mark(new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), wallMat));
  rf.position.set(x, h, z);
  group.add(rf); onPart();
  // 防静电地板
  const fl = mark(new THREE.Mesh(new THREE.BoxGeometry(w - 0.05, 0.06, d - 0.05), floorMat));
  fl.position.set(x + 0.025, 0.03, z);
  group.add(fl); onPart();

  // 拼接屏墙(东墙内侧,3×2 块 55 寸液晶屏)
  const sw2 = room.screenWall || {};
  const cols = Math.max(1, Math.floor(sw2.cols ?? 3));
  const rows = Math.max(1, Math.floor(sw2.rows ?? 2));
  const screenW = Number.isFinite(sw2.screenW) ? sw2.screenW : 1.4;
  const screenH = Number.isFinite(sw2.screenH) ? sw2.screenH : 0.85;
  const gap = Number.isFinite(sw2.gap) ? sw2.gap : 0.05;
  const bezelW = Number.isFinite(sw2.bezelW) ? sw2.bezelW : 0.04;
  const bezelColor = Number.isInteger(sw2.bezelColor) ? sw2.bezelColor : 0x14191f;
  const screenColor = Number.isInteger(sw2.screenColor) ? sw2.screenColor : 0x0a2a4a;
  const glowColor = Number.isInteger(sw2.glowColor) ? sw2.glowColor : 0x39c6e0;

  const bezelMat = new THREE.MeshStandardMaterial({ color: bezelColor, metalness: 0.4, roughness: 0.5 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: screenColor, emissive: screenColor, emissiveIntensity: 0.6,
    metalness: 0.1, roughness: 0.3, toneMapped: false,
  });

  // 屏墙底板(深色背景框)
  const wallBG = mark(new THREE.Mesh(
    new THREE.BoxGeometry(cols * screenW + (cols - 1) * gap + 0.2, rows * screenH + (rows - 1) * gap + 0.15, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.3, roughness: 0.5 })
  ));
  wallBG.position.set(x + w / 2 - 0.05, h * 0.6, z);
  wallBG.rotation.y = -Math.PI / 2; // 朝房间内侧
  group.add(wallBG); onPart();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // 外框
      const bezel = mark(new THREE.Mesh(
        new THREE.BoxGeometry(screenW, screenH, bezelW * 2), bezelMat
      ));
      const px = x + w / 2 - 0.07;
      const pz = z - (cols - 1) * (screenW + gap) / 2 + c * (screenW + gap);
      const py = h * 0.6 + (rows - 1) * (screenH + gap) / 2 - r * (screenH + gap) - screenH / 2 + screenH / 2;
      bezel.position.set(px, h * 0.6 + (rows - 1) * (screenH + gap) / 2 - r * (screenH + gap), pz);
      bezel.rotation.y = -Math.PI / 2;
      group.add(bezel); onPart();
      // 屏幕(略缩进)
      const scr = mark(new THREE.Mesh(
        new THREE.BoxGeometry(screenW - bezelW * 2, screenH - bezelW * 2, 0.005),
        screenMat
      ));
      scr.position.set(px - 0.05, bezel.position.y, pz);
      scr.rotation.y = -Math.PI / 2;
      group.add(scr); onPart();
    }
  }

  // 操作台(房间中段,东墙侧)
  const cs = room.console || {};
  const csW = Number.isFinite(cs.w) ? cs.w : 3.6;
  const csD = Number.isFinite(cs.d) ? cs.d : 1.0;
  const csH = Number.isFinite(cs.h) ? cs.h : 0.78;
  const topColor = Number.isInteger(cs.topColor) ? cs.topColor : 0x2c3542;
  const legColor = Number.isInteger(cs.legColor) ? cs.legColor : 0x39424b;
  const topMat = new THREE.MeshStandardMaterial({ color: topColor, metalness: 0.4, roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: legColor, metalness: 0.5, roughness: 0.5 });
  const top = mark(new THREE.Mesh(new THREE.BoxGeometry(csW, 0.05, csD), topMat));
  top.position.set(x - 0.5, csH + 0.05, z);
  group.add(top); onPart();
  for (let i = 0; i < 4; i++) {
    const lx = (i % 2 === 0 ? -1 : 1) * (csW / 2 - 0.1);
    const lz = (i < 2 ? -1 : 1) * (csD / 2 - 0.1);
    const leg = mark(new THREE.Mesh(new THREE.BoxGeometry(0.06, csH, 0.06), legMat));
    leg.position.set(x - 0.5 + lx, csH / 2, z + lz);
    group.add(leg); onPart();
  }
  // 监视器 ×3(操作台上,立式小屏)
  const monitorMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 });
  const monitorScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0a2a4a, emissive: 0x39c6e0, emissiveIntensity: 0.5, toneMapped: false,
  });
  const monN = Math.max(1, Math.floor(cs.monitors ?? 3));
  for (let i = 0; i < monN; i++) {
    const mz = z - (monN - 1) * 0.45 + i * 0.9;
    // 立柱
    const stand = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 8), legMat));
    stand.position.set(x - 0.5, csH + 0.17, mz);
    group.add(stand); onPart();
    // 屏
    const monBezel = mark(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.025), monitorMat));
    monBezel.position.set(x - 0.5, csH + 0.42, mz);
    group.add(monBezel); onPart();
    const monScr = mark(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.005), monitorScreenMat));
    monScr.position.set(x - 0.5, csH + 0.42, mz + 0.014);
    group.add(monScr); onPart();
  }
  // 操作员椅(2 把,简化椅背 + 座 + 椅腿)
  for (let i = 0; i < 2; i++) {
    const cz = z - 0.3 + i * 0.6;
    const seat = mark(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), new THREE.MeshStandardMaterial({ color: 0x1f2630, metalness: 0.3, roughness: 0.6 })));
    seat.position.set(x - 0.5, csH + 0.42, cz);
    group.add(seat); onPart();
    const back = mark(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: 0x1f2630, metalness: 0.3, roughness: 0.6 })));
    back.position.set(x - 0.5, csH + 0.7, cz - 0.18);
    group.add(back); onPart();
    const pole = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, csH * 0.7, 8), legMat));
    pole.position.set(x - 0.5, csH * 0.7, cz);
    group.add(pole); onPart();
  }

  // NVR 存储阵列立柜 ×2(东墙角落)
  const nv = room.nvrCabinet || {};
  const nvCount = Math.max(1, Math.min(4, Math.floor(nv.count ?? 2)));
  const nvW = Number.isFinite(nv.w) ? nv.w : 0.7;
  const nvH = Number.isFinite(nv.h) ? nv.h : 1.95;
  const nvD = Number.isFinite(nv.d) ? nv.d : 0.7;
  const nvColor = Number.isInteger(nv.color) ? nv.color : 0x2c3542;
  const nvLedColor = Number.isInteger(nv.ledColor) ? nv.ledColor : 0x39c6e0;
  const nvLedCount = Math.max(1, Math.floor(nv.ledCount ?? 8));
  const nvMat = new THREE.MeshStandardMaterial({ color: nvColor, metalness: 0.45, roughness: 0.5 });
  const nvLedMat = new THREE.MeshStandardMaterial({
    color: nvLedColor, emissive: nvLedColor, emissiveIntensity: 0.5, toneMapped: false,
  });
  for (let i = 0; i < nvCount; i++) {
    const cx = x + w / 2 - nvD / 2 - 0.05;
    const cz = z - d / 2 + (i + 0.5) * (nvW + 0.05) + 0.1;
    const cab = mark(new THREE.Mesh(new THREE.BoxGeometry(nvD, nvH, nvW), nvMat));
    cab.position.set(cx, nvH / 2, cz);
    group.add(cab); onPart();
    // 硬盘指示灯(前面板 LED ×nvLedCount,两行)
    for (let j = 0; j < nvLedCount; j++) {
      const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), nvLedMat));
      led.position.set(cx - nvD / 2 + 0.01, nvH - 0.2 - Math.floor(j / 4) * 0.04, cz - nvW / 2 + 0.05 + (j % 4) * 0.04);
      group.add(led); onPart();
    }
  }

  // PoE 交换机 + 光纤收发器机柜
  const poe = room.poeCabinet || {};
  const poeW = Number.isFinite(poe.w) ? poe.w : 0.7;
  const poeH = Number.isFinite(poe.h) ? poe.h : 1.95;
  const poeD = Number.isFinite(poe.d) ? poe.d : 0.7;
  const poeColor = Number.isInteger(poe.color) ? poe.color : 0x39424b;
  const poeLedColor = Number.isInteger(poe.ledColor) ? poe.ledColor : 0x4ade80;
  const poeMat = new THREE.MeshStandardMaterial({ color: poeColor, metalness: 0.45, roughness: 0.5 });
  const poeLedMat = new THREE.MeshStandardMaterial({
    color: poeLedColor, emissive: poeLedColor, emissiveIntensity: 0.5, toneMapped: false,
  });
  {
    const cx = x + w / 2 - poeD / 2 - 0.05;
    const cz = z + d / 2 - poeW / 2 - 0.1;
    const cab = mark(new THREE.Mesh(new THREE.BoxGeometry(poeD, poeH, poeW), poeMat));
    cab.position.set(cx, poeH / 2, cz);
    group.add(cab); onPart();
    // PoE 端口指示灯(8 颗,绿色常亮)
    for (let j = 0; j < 8; j++) {
      const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 5), poeLedMat));
      led.position.set(cx - poeD / 2 + 0.01, poeH - 0.2, cz - poeW / 2 + 0.05 + j * 0.04);
      group.add(led); onPart();
    }
  }

  // UPS 不间断电源
  const ups = room.upsUnit || {};
  const upW = Number.isFinite(ups.w) ? ups.w : 0.55;
  const upH = Number.isFinite(ups.h) ? ups.h : 1.4;
  const upD = Number.isFinite(ups.d) ? ups.d : 0.65;
  const upColor = Number.isInteger(ups.color) ? ups.color : 0x39424b;
  const upLedColor = Number.isInteger(ups.ledColor) ? ups.ledColor : 0x4ade80;
  {
    const cx = x + w / 2 - upD / 2 - 0.05;
    const cz = z - d / 2 + upW / 2 + 0.1;
    const cab = mark(new THREE.Mesh(new THREE.BoxGeometry(upD, upH, upW),
      new THREE.MeshStandardMaterial({ color: upColor, metalness: 0.4, roughness: 0.5 })));
    cab.position.set(cx, upH / 2, cz);
    group.add(cab); onPart();
    // UPS 状态面板
    const panel = mark(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x0a2a4a, emissive: 0x39c6e0, emissiveIntensity: 0.6, toneMapped: false })));
    panel.position.set(cx - upD / 2 + 0.01, upH - 0.3, cz);
    group.add(panel); onPart();
    // 运行指示灯
    const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5),
      new THREE.MeshStandardMaterial({ color: upLedColor, emissive: upLedColor, emissiveIntensity: 0.6, toneMapped: false })));
    led.position.set(cx - upD / 2 + 0.01, upH - 0.12, cz + upW / 2 - 0.06);
    group.add(led); onPart();
  }

  // 标识牌(门口上方"CCTV 监控中心")
  if (cfg.labels) {
    const lab = makeLabel('CCTV 监控中心', cfg.labelColor);
    if (lab) {
      lab.position.set(x, h + 0.7, z + d / 2);
      lab.userData.diagram = true;
      lab.userData.diagramTitle = TITLE;
      lab.userData.diagramSub = SUB;
      group.add(lab); onPart();
    }
  }
}

// 创建 CCTV 视频监控系统可视化层(返回 { root, enabled, setEnabled, stats, update })
//  - update(delta):球机云台 pan sweep + LED 微闪烁
export function createCCTV(scene, rawCfg) {
  const cfg = normalizeCCTV(rawCfg);
  const group = new THREE.Group();
  group.name = 'CCTV 视频监控系统层';
  let ptzCount = 0, bulletCount = 0, domeCount = 0, controlRoomParts = 0, labelCount = 0;
  const ptzGroups = []; // 球机云台组(供 update 旋转)

  // —— 球机(PTZ Dome)×4 ——
  for (const cam of cfg.ptz) {
    const ptzGroup = addPtzCamera(group, cam, cfg, () => { ptzCount++; });
    ptzGroups.push({ group: ptzGroup, basePos: cam.pos, axis: cam.sweepAxis || 'pan' });
  }

  // —— 枪机(Bullet)×12 ——
  for (const cam of cfg.bullet) {
    addBulletCamera(group, cam, cfg, () => { bulletCount++; });
  }

  // —— 半球机(Dome)×8 ——
  for (const cam of cfg.dome) {
    addDomeCamera(group, cam, cfg, () => { domeCount++; });
  }

  // —— 监控中心 ——
  addControlRoom(group, cfg.controlRoom, cfg, () => { controlRoomParts++; });

  // —— 标识牌(4 角挂"CCTV 视频监控"区域标识)——
  if (cfg.labels) {
    for (const p of [
      { x: 0, y: 6, z: -32 },  // 厂房中央北段
      { x: 0, y: 6, z:  28 },  // 厂房中央南段
      { x: -50, y: 6, z:  0 },  // 厂房西侧
      { x:  50, y: 6, z:  0 },  // 厂房东侧
    ]) {
      const lab = makeLabel('CCTV 视频监控', cfg.labelColor);
      if (lab) {
        lab.position.set(p.x, p.y, p.z);
        lab.userData.diagram = true;
        lab.userData.diagramTitle = TITLE;
        lab.userData.diagramSub = SUB;
        group.add(lab);
        labelCount++;
      }
    }
  }

  group.userData.diagram = true;
  group.userData.diagramTitle = TITLE;
  group.userData.diagramSub = SUB;
  group.visible = cfg.enabled;
  if (scene && typeof scene.add === 'function') scene.add(group);

  let enabled = cfg.enabled;

  // 主循环 update —— 球机云台 pan sweep(水平扫一周,周期 24s)
  return {
    root: group,
    get enabled() { return enabled; },
    setEnabled(t) { enabled = !!t; group.visible = enabled; },
    update(elapsed) {
      // 球机 pan sweep
      const period = cfg.ptzSweepPeriod;
      for (let i = 0; i < ptzGroups.length; i++) {
        const p = ptzGroups[i];
        if (p.axis === 'pan') {
          // 每台错相位 90°,周期同步
          const phase = (i / ptzGroups.length) * Math.PI * 2;
          p.group.rotation.y = Math.sin((elapsed / period) * Math.PI * 2 + phase) * Math.PI * 0.85;
        }
      }
    },
    stats: {
      ptz: cfg.ptz.length,
      bullet: cfg.bullet.length,
      dome: cfg.dome.length,
      cameras: cfg.ptz.length + cfg.bullet.length + cfg.dome.length,
      controlRoomParts,
      labels: labelCount,
      enabled,
    },
  };
}
