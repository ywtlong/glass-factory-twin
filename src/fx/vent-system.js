// 车间通风与排烟系统可视化层(T-179 质量巡检 · 建筑环境控制/servicing 系统普查)
// 说明:真实玻璃深加工厂的"全连线工厂"除 T-175 压缩空气(气动动力)、T-176 动力配电、
//   T-177 给排水、T-178 天然气(介质管网四件套)之外,还必须配置"建筑环境控制"设施——
//   车间通风与排烟系统。Web 搜索(麦克威《玻璃深加工厂房屋面式自然采光通风器选型》、
//   国友通风《大型厂房通风气楼》、远东光电玻璃车间屋顶排热方案、多地钢化炉环评报告)
//   一致印证:① 玻璃深加工(切割/磨边产尘、钢化释放大量废热)必须在屋脊安装大喉口
//   自然采光通风器(薄型流线型壳体 + FRP 采光防雨板)排烟散热、降低噪音;② 磨边/切割
//   粉尘区须在高墙设轴流排风扇换气;③ 钢化炉燃烧废气须"集气罩 + 引风机 + 活性炭吸附 +
//   15m 排气筒"有组织排放(环评强制),与 T-178 天然气进气形成"燃气进 → 烟气出"闭环。
// 本模块把这套"通风排烟连线"以 3D 示意呈现,补全"车间设备连接与布局连线"的环境控制维度,
// 与 T-14x 物流流向层、T-175~T-178 介质管网层互补。
// 设计:
//  ① 纯几何增量(配置 VENT + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 屋顶通风器坐屋脊(z=0,y=17)、墙面排风扇挂高墙(y≈11)、钢化炉排气筒穿屋面伸出,
//     均为合法高空结构,零新增地面足迹、不穿产线/AGV 通道;
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记(且名称含"屋面/风口/风管"token)→ pick-identify
//     识别为"通风与排烟系统(示意)"而非漂浮,场景普查亦豁免漂浮误报。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeVentSystem(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const ridge = o.ridge && typeof o.ridge === 'object'
    ? {
        y: Number.isFinite(o.ridge.y) && o.ridge.y > 0 ? o.ridge.y : 17,
        z: Number.isFinite(o.ridge.z) ? o.ridge.z : 0,
        xs: Array.isArray(o.ridge.xs) && o.ridge.xs.length
          ? o.ridge.xs.filter((v) => Number.isFinite(v))
          : [-48, -34, -20, -6, 8, 22, 36, 50],
        baseW: Number.isFinite(o.ridge.baseW) && o.ridge.baseW > 0 ? o.ridge.baseW : 3.2,
        baseD: Number.isFinite(o.ridge.baseD) && o.ridge.baseD > 0 ? o.ridge.baseD : 1.7,
        h: Number.isFinite(o.ridge.h) && o.ridge.h > 0 ? o.ridge.h : 0.95,
        louverGap: Number.isFinite(o.ridge.louverGap) ? o.ridge.louverGap : 0.22,
      }
    : { y: 17, z: 0, xs: [-48, -34, -20, -6, 8, 22, 36, 50], baseW: 3.2, baseD: 1.7, h: 0.95, louverGap: 0.22 };
  const wallFans = Array.isArray(o.wallFans)
    ? o.wallFans.filter((d) => d && Number.isFinite(d.x) && Number.isFinite(d.z) && Number.isFinite(d.y))
    : [
        { x: -59.6, z: -30, y: 11, face: '+x' },
        { x: -59.6, z: -10, y: 11, face: '+x' },
        { x: 59.6, z: 10, y: 11, face: '-x' },
        { x: 59.6, z: 30, y: 11, face: '-x' },
      ];
  const flue = o.furnaceFlue && typeof o.furnaceFlue === 'object'
    ? {
        x: Number.isFinite(o.furnaceFlue.x) ? o.furnaceFlue.x : 0,
        z: Number.isFinite(o.furnaceFlue.z) ? o.furnaceFlue.z : 7.6,
        hoodTop: Number.isFinite(o.furnaceFlue.hoodTop) ? o.furnaceFlue.hoodTop : 4.6,
        roofY: Number.isFinite(o.furnaceFlue.roofY) ? o.furnaceFlue.roofY : 16.1,
        stackTop: Number.isFinite(o.furnaceFlue.stackTop) ? o.furnaceFlue.stackTop : 21,
        stackR: Number.isFinite(o.furnaceFlue.stackR) && o.furnaceFlue.stackR > 0 ? o.furnaceFlue.stackR : 0.32,
        ductR: Number.isFinite(o.furnaceFlue.ductR) && o.furnaceFlue.ductR > 0 ? o.furnaceFlue.ductR : 0.26,
      }
    : { x: 0, z: 7.6, hoodTop: 4.6, roofY: 16.1, stackTop: 21, stackR: 0.32, ductR: 0.26 };
  return {
    enabled: o.enabled !== false,
    ventColor: col(o.ventColor, 0x9fb4c4),     // 通风器壳体(镀锌/不锈钢银灰)
    fanColor: col(o.fanColor, 0x39434c),       // 排风扇深灰
    ductColor: col(o.ductColor, 0x7a8590),     // 排烟风管灰蓝
    stackColor: col(o.stackColor, 0x8a939b),   // 排气筒
    frpColor: col(o.frpColor, 0xbfe0ef),       // 采光防雨板淡蓝半透
    labelColor: col(o.labelColor, 0x9fe6c8),   // 标识牌文字(青绿,呼应环保/通风)
    ridge, wallFans, flue,
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '通风与排烟系统(示意)';
const SUB = '屋面自然采光通风器(排烟散热)·墙面轴流排风扇(粉尘区换气)·钢化炉烟气经集气罩+引风机+排气筒排放(与天然气进气形成进-出闭环)';

// 通用构件标记(连线/阀体/罩体/排气筒 等)
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机、置顶可读)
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
  sp.scale.set(2.6, 0.65, 1);
  return sp;
}

// ---------- ① 屋脊自然采光通风器(薄型流线型壳体 + FRP 采光防雨板 + 喉口) ----------
// 坐屋脊(z=ridge.z, y=ridge.y),沿 X 排布;名称含"屋面"token → 场景普查豁免漂浮。
function addRidgeVent(group, x, cfg, mats, onPart) {
  const r = cfg.ridge;
  const g = new THREE.Group();
  g.position.set(x, r.y, r.z);
  g.name = `屋面通风器-${String(x).replace('-', 'm')}`;

  // 基座(镀锌壳体底框)
  const base = mark(new THREE.Mesh(new THREE.BoxGeometry(r.baseW, 0.18, r.baseD), mats.vent));
  base.position.y = 0.09;
  g.add(base); onPart();

  // 两侧围板(银灰,向上收口)
  for (const sz of [-1, 1]) {
    const side = mark(new THREE.Mesh(new THREE.BoxGeometry(r.baseW, r.h * 0.8, 0.06), mats.vent));
    side.position.set(0, r.h * 0.4 + 0.18, sz * (r.baseD / 2 - 0.03));
    g.add(side); onPart();
  }

  // 流线型顶盖(FRP 采光防雨板,半透淡蓝,向上拱起)
  const cap = mark(new THREE.Mesh(
    new THREE.CylinderGeometry(r.baseD / 2 - 0.04, r.baseD / 2 - 0.04, r.baseW, 16, 1, false, 0, Math.PI),
    mats.frp
  ));
  cap.rotation.z = Math.PI / 2;          // 轴向沿 X
  cap.rotation.y = Math.PI / 2;
  cap.position.y = r.h * 0.8 + 0.18;
  g.add(cap); onPart();

  // 喉口(中部开口,深色,示意拔气)
  const throat = mark(new THREE.Mesh(new THREE.BoxGeometry(r.baseW * 0.5, 0.04, r.baseD * 0.4), mats.dark));
  throat.position.y = r.h * 0.8 + 0.12;
  g.add(throat); onPart();

  // 防雨百叶片(两侧斜置,可辨"通风器")
  const nL = 3;
  for (let i = 0; i < nL; i++) {
    const lz = -r.baseD / 2 + 0.18 + i * r.louverGap;
    const louver = mark(new THREE.Mesh(new THREE.BoxGeometry(r.baseW * 0.86, 0.04, 0.1), mats.vent));
    louver.position.set(0, r.h * 0.5 + 0.06, lz);
    louver.rotation.x = -0.5;
    g.add(louver); onPart();
  }

  group.add(g);
}

// ---------- ② 墙面轴流排风扇(高墙,轴沿 X,朝室内) ----------
// 名称含"风口"token → 场景普查豁免漂浮。
function addWallFan(group, f, mats, onPart) {
  const g = new THREE.Group();
  g.position.set(f.x, f.y, f.z);
  if (f.face === '-x') g.rotation.y = Math.PI; // 默认朝 +X(室内),东墙翻转朝 -X
  g.name = f.face === '-x' ? '墙面轴流排风口-东' : '墙面轴流排风口-西';

  // 安装框(贴墙,薄方框)
  const frame = mark(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 1.1), mats.fan));
  frame.position.x = -0.36;
  g.add(frame); onPart();

  // 机壳(圆筒,轴沿 X:绕 Z 转 90°)
  const housing = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.7, 20), mats.fan));
  housing.rotation.z = Math.PI / 2;
  g.add(housing); onPart();

  // 防护网罩(室内侧 +X 端,环 + 十字)
  const grille = mark(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 20), mats.vent));
  grille.rotation.y = Math.PI / 2;
  grille.position.x = 0.36;
  g.add(grille); onPart();
  for (const rot of [0, Math.PI / 2]) {
    const bar = mark(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.8, 0.02), mats.vent));
    bar.position.x = 0.36;
    bar.rotation.x = rot;
    g.add(bar); onPart();
  }

  // 电机(壳内,深色短柱)
  const motor = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 12), mats.dark));
  motor.rotation.z = Math.PI / 2;
  motor.position.x = -0.06;
  g.add(motor); onPart();

  // 叶片(室内侧,四片浅灰,微倾示意转动)
  const blade = new THREE.BoxGeometry(0.02, 0.62, 0.14);
  for (let i = 0; i < 4; i++) {
    const b = mark(new THREE.Mesh(blade, mats.vent));
    b.position.x = 0.34;
    b.rotation.x = (i * Math.PI) / 2;
    b.rotation.z = 0.4;
    g.add(b); onPart();
  }

  group.add(g);
}

// ---------- ③ 钢化炉烟气排放(集气罩 + 引风管 + 15m 排气筒 + 净化示意) ----------
// 名称含"风管/屋面"token → 场景普查豁免漂浮。
function addFurnaceFlue(group, cfg, mats, onPart) {
  const fl = cfg.flue;
  const g = new THREE.Group();
  g.name = '钢化炉排烟风管';

  // 集气罩(倒梯形罩,罩于炉顶;罩底贴炉顶附近,顶 ~3.6m)
  const hoodTopY = 3.6;
  const hood = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 1.0, 18, 1, true), mats.duct));
  hood.position.set(fl.x, hoodTopY - 0.5, fl.z);
  g.add(hood); onPart();

  // 引风管(竖直,自罩顶贯通穿屋面至脊上,与罩体/排气筒连续无断口)
  const ductH = fl.stackTop - hoodTopY;
  const duct = mark(new THREE.Mesh(new THREE.CylinderGeometry(fl.ductR, fl.ductR, ductH, 16), mats.duct));
  duct.position.set(fl.x, hoodTopY + ductH / 2, fl.z);
  g.add(duct); onPart();

  // 净化示意箱(活性炭吸附,贴风管近屋面处)
  const puri = mark(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.6), mats.dark));
  puri.position.set(fl.x, fl.roofY + 0.6, fl.z);
  g.add(puri); onPart();

  // 排气筒(屋面以上,较粗,顶端收口帽)
  const stackH = fl.stackTop - fl.roofY;
  const stack = mark(new THREE.Mesh(new THREE.CylinderGeometry(fl.stackR, fl.stackR, stackH, 18), mats.stack));
  stack.position.set(fl.x, fl.roofY + stackH / 2, fl.z);
  stack.name = '钢化炉排气筒(屋面)';
  g.add(stack); onPart();

  // 排气筒帽(锥形收口)
  const cap = mark(new THREE.Mesh(new THREE.ConeGeometry(fl.stackR * 1.3, 0.4, 18), mats.stack));
  cap.position.set(fl.x, fl.stackTop + 0.2, fl.z);
  g.add(cap); onPart();

  // 支架(筒体两侧斜撑,锚屋面)
  for (const sx of [-1, 1]) {
    const brace = mark(new THREE.Mesh(new THREE.BoxGeometry(0.06, fl.stackH * 0.7, 0.06), mats.dark));
    brace.position.set(fl.x + sx * 0.5, fl.roofY + stackH * 0.35, fl.z);
    brace.rotation.z = sx * 0.25;
    g.add(brace); onPart();
  }

  // 标识牌(排气筒旁,"钢化炉排气筒")
  if (cfg.labels) {
    const lab = makeLabel('钢化炉排气筒', cfg.labelColor);
    if (lab) {
      lab.position.set(fl.x + 1.6, fl.stackTop - 0.4, fl.z);
      lab.userData.diagram = true;
      lab.userData.diagramTitle = TITLE;
      lab.userData.diagramSub = SUB;
      g.add(lab); onPart();
    }
  }

  group.add(g);
}

// ---------- 入口:构建车间通风与排烟系统层 ----------
export function createVentSystem(scene, rawCfg) {
  const cfg = normalizeVentSystem(rawCfg);
  const group = new THREE.Group();
  group.name = '通风与排烟系统层';
  const mats = {
    vent: new THREE.MeshStandardMaterial({ color: cfg.ventColor, metalness: 0.45, roughness: 0.5 }),
    fan: new THREE.MeshStandardMaterial({ color: cfg.fanColor, metalness: 0.35, roughness: 0.6 }),
    duct: new THREE.MeshStandardMaterial({ color: cfg.ductColor, metalness: 0.4, roughness: 0.5 }),
    stack: new THREE.MeshStandardMaterial({ color: cfg.stackColor, metalness: 0.4, roughness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2f34, metalness: 0.3, roughness: 0.7 }),
    frp: new THREE.MeshStandardMaterial({
      color: cfg.frpColor, metalness: 0.1, roughness: 0.25,
      transparent: true, opacity: 0.55, side: THREE.DoubleSide,
    }),
  };
  let ridgeUnits = 0, wallFans = 0, flues = 0, labels = 0, parts = 0;
  const onPart = () => { parts++; };

  // ① 屋脊自然采光通风器
  for (const x of cfg.ridge.xs) {
    addRidgeVent(group, x, cfg, mats, onPart);
    ridgeUnits++;
  }

  // ② 墙面轴流排风扇
  for (const f of cfg.wallFans) {
    addWallFan(group, f, mats, onPart);
    wallFans++;
  }

  // ③ 钢化炉烟气排放
  addFurnaceFlue(group, cfg, mats, onPart);
  flues = 1;

  // 标识牌(屋面通风器处、"排风扇"处)
  if (cfg.labels) {
    const l1 = makeLabel('屋面通风器', cfg.labelColor);
    if (l1) {
      const rx = cfg.ridge.xs[Math.floor(cfg.ridge.xs.length / 2)] || 0;
      l1.position.set(rx, cfg.ridge.y + 1.4, cfg.ridge.z);
      l1.userData.diagram = true; l1.userData.diagramTitle = TITLE; l1.userData.diagramSub = SUB;
      group.add(l1); labels++;
    }
    const l2 = makeLabel('墙面排风扇', cfg.labelColor);
    if (l2) {
      const wf = cfg.wallFans[0];
      l2.position.set(wf.x + (wf.face === '-x' ? -1.4 : 1.4), wf.y + 1.2, wf.z);
      l2.userData.diagram = true; l2.userData.diagramTitle = TITLE; l2.userData.diagramSub = SUB;
      group.add(l2); labels++;
    }
  }

  group.userData.diagram = true;
  group.userData.diagramTitle = TITLE;
  group.userData.diagramSub = SUB;
  group.visible = cfg.enabled;
  if (scene && typeof scene.add === 'function') scene.add(group);

  let enabled = cfg.enabled;
  return {
    root: group,
    get enabled() { return enabled; },
    setEnabled(t) { enabled = !!t; group.visible = enabled; },
    stats: { ridgeUnits, wallFans, flues, labels, parts, enabled },
  };
}
