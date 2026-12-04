// 厂房消防设施(T-122,质量巡检第 22 项 · 安监强制空白项)
// 组成:① 室内消火栓箱(SN65 壁挂式:红色烤漆箱体 + 玻璃视窗 + 卷盘/水带/水枪/阀门,
//        阀门中心高 1.1m = GB50016-2014 要求) + ② 灭火器箱(4kg×2 ABC 干粉:
//        红色箱体 + 玻璃门 + 两具灭火器(罐体/阀头/压力表/提手),箱底离地 ≈0.05m,
//        GB50140-2005 要求) —— 组合布置于内墙面 10 点;
//        ③ 疏散指示标志(绿底白箭头,挂墙 1.0m = 疏散指示 1m 以下)
//        ④ 应急照明灯(白色双头灯,挂墙 1.6m = 应急照明 1.5m 以上)
// 说明:全部为厂房级配套设施(非可点击设备,设备表 25 台不变,DEV_ORDER 零漂移),
//      参数集中在 config/factory-layout.js 的 FIREFIGHT 段;纯静态几何(无动画),
//      经 createFireSafety(scene) 挂入场景并返回 { group, stats } 供自动化验证。
// MP-22(U-13 溯源 §3.3 P3,台账 docs/modeling-provenance.md)—— 本模块为**环境/建筑/标识类**构件,
// 本轮仅补溯源注释,不改几何。官方依据:
// · **GB 2894-2025《安全色和安全标志》**(2025-05-30 发布、**2026-03-01 实施**;**整合替代**
//   GB 2893-2008《安全色》、GB 2894-2008《安全标志及其使用导则》、GB 7231-2003《工业管道
//   的基本识别色、识别符号和安全标识》):安全色含义 —— **红=禁止/停止/危险**(及消防设备
//   设施;**黄=注意/警告**;蓝=指令/必须遵守;绿=通行/安全/提示;对比色红蓝绿用白、黄用黑;
//   标志分禁止/警告/指令/提示四类。
// · **GB 50016-2014(2018 版)《建筑设计防火规范》**:3.7.1 厂房安全出口应分散布置(相邻
//   2 个安全出口最近边缘水平距离≥5m);3.7.2 每个防火分区安全出口不应少于 2 个(强制性
//   条文);3.7.4 厂房内任一点至最近安全出口的直线距离限值;3.7.5 疏散门最小净宽≥0.90m、
//   疏散走道≥1.40m、疏散楼梯≥1.10m;6.1.1 消防应急照明、防火分区与防火门设置要求。
// · `docs/reality-upgrade-plan.md` §1.2(真实工厂布局核心规律:产线长轴平行排列、以输送
//   过桥与缓存架连接、物流主干道贯通)与 §2(存储/环境细节批次)。
// 本模块定位:**消防设施(消火栓/灭火器/报警/应急照明/疏散指示)**,依据 GB 50016-2014
//   (2018 版)第 8 章消防设施相关要求:灭火器设在明显便于取用处且不得影响疏散、室内消火栓
//   醒目无遮挡;消防设施标识用**红色**(GB 2894-2025 红=消防设备设施信息)。

import * as THREE from 'three';
import { FIREFIGHT } from '../config/factory-layout.js';

// ---------- 纹理(CanvasTexture 单例缓存) ----------
// ① 消火栓字样牌:消防红底 + 白字"消火栓"
let _hydrantTex = null;
function makeHydrantSignTexture() {
  if (_hydrantTex) return _hydrantTex;
  const w = 512;
  const h = 140;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c62828'; // 消防红底
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; // 白镶边
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('消火栓', w / 2, h / 2 + 2);
  _hydrantTex = new THREE.CanvasTexture(cv);
  _hydrantTex.anisotropy = 4;
  return _hydrantTex;
}

// ② 灭火器字样牌:消防红底 + 白字"灭火器"
let _extTex = null;
function makeExtSignTexture() {
  if (_extTex) return _extTex;
  const w = 512;
  const h = 140;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c62828';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('灭火器', w / 2, h / 2 + 2);
  _extTex = new THREE.CanvasTexture(cv);
  _extTex.anisotropy = 4;
  return _extTex;
}

// ③ 疏散指示面板:疏散绿底 + 白奔跑小人 + 白箭头(dir:-1 朝左 / 1 朝右)+ 白字
// 形态参照 GB13495《消防安全标志》"安全出口/疏散方向"标志:绿底、白色图形符号
let _guideCache = {};
function makeGuideTexture(dir) {
  if (_guideCache[dir]) return _guideCache[dir];
  const w = 512;
  const h = 220;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#137a3d'; // 疏散绿底
  ctx.fillRect(0, 0, w, h);
  // 白内边框
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  // 箭头(指向 dir 方向:dir=1 朝右,dir=-1 朝左)
  const ax = dir > 0 ? w - 96 : 96;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(ax, h / 2);
  ctx.lineTo(ax - dir * 78, h / 2 - 52);
  ctx.lineTo(ax - dir * 78, h / 2 + 52);
  ctx.closePath();
  ctx.fill();
  // 奔跑小人(居中偏箭头侧)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cx = dir > 0 ? 196 : 316;
  ctx.beginPath(); ctx.arc(cx, 76, 22, 0, Math.PI * 2); ctx.stroke(); // 头
  ctx.beginPath(); ctx.moveTo(cx, 104); ctx.lineTo(cx - 8, 156); ctx.stroke(); // 身体
  ctx.beginPath(); ctx.moveTo(cx, 112); ctx.lineTo(cx + 42, 140); ctx.stroke(); // 前摆臂
  ctx.beginPath(); ctx.moveTo(cx, 112); ctx.lineTo(cx - 42, 140); ctx.stroke(); // 后摆臂
  ctx.beginPath(); ctx.moveTo(cx - 8, 156); ctx.lineTo(cx + 34, 192); ctx.lineTo(cx + 28, 212); ctx.stroke(); // 前跨腿
  ctx.beginPath(); ctx.moveTo(cx - 8, 156); ctx.lineTo(cx - 46, 192); ctx.lineTo(cx - 40, 212); ctx.stroke(); // 后蹬腿
  // 文字(小人另一侧,与箭头呼应)
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('安全出口', dir > 0 ? 336 : 176, 176);
  ctx.font = '20px "Arial",sans-serif';
  ctx.fillText('EXIT', dir > 0 ? 336 : 176, 208);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  _guideCache[dir] = tex;
  return tex;
}

// ---------- 材质(单例) ----------
function makeMats() {
  const red = new THREE.MeshStandardMaterial({
    color: FIREFIGHT.hydrant.color,
    roughness: 0.42,
    metalness: 0.32,
    envMapIntensity: 0.6,
  });
  const doorRed = new THREE.MeshStandardMaterial({
    color: FIREFIGHT.hydrant.doorColor,
    roughness: 0.4,
    metalness: 0.3,
    envMapIntensity: 0.6,
  });
  const white = new THREE.MeshStandardMaterial({
    color: FIREFIGHT.hydrant.rimColor,
    roughness: 0.5,
    metalness: 0.15,
    envMapIntensity: 0.6,
  });
  const glass = new THREE.MeshBasicMaterial({
    color: 0x9fd8ef,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x2b2b2b,
    roughness: 0.6,
    metalness: 0.2,
  });
  const lightGray = new THREE.MeshStandardMaterial({
    color: 0xd8d8d8,
    roughness: 0.35,
    metalness: 0.5,
    envMapIntensity: 0.7,
  });
  const hydrantSign = new THREE.MeshBasicMaterial({
    map: makeHydrantSignTexture(),
    toneMapped: false,
  });
  const extSign = new THREE.MeshBasicMaterial({
    map: makeExtSignTexture(),
    toneMapped: false,
  });
  const guideMats = {}; // dir → 材质
  const guideGeo = new THREE.PlaneGeometry(FIREFIGHT.guide.w, FIREFIGHT.guide.h);
  for (const dir of [-1, 1]) {
    guideMats[dir] = new THREE.MeshBasicMaterial({
      map: makeGuideTexture(dir),
      toneMapped: false,
      side: THREE.DoubleSide,
    });
  }
  const emergencyMat = new THREE.MeshStandardMaterial({
    color: FIREFIGHT.emergency.color,
    roughness: 0.35,
    metalness: 0.15,
    emissive: FIREFIGHT.emergency.glow,
    emissiveIntensity: FIREFIGHT.emergency.glowIntensity,
  });
  const emergencyHeadMat = new THREE.MeshStandardMaterial({
    color: FIREFIGHT.emergency.headColor,
    roughness: 0.4,
    emissive: FIREFIGHT.emergency.glow,
    emissiveIntensity: FIREFIGHT.emergency.glowIntensity * 1.6,
  });
  return { red, doorRed, white, glass, dark, lightGray, hydrantSign, extSign, guideMats, guideGeo, emergencyMat, emergencyHeadMat };
}

// ---------- 消火栓箱(SN65 壁挂式):箱体 + 玻璃视窗 + 卷盘/水带/水枪/阀门 + 字样牌 ----------
// 局部坐标:原点 = 箱体中心(贴墙,后方贴墙,z 轴朝厂内),组外已定位 y=hydrant.y
function buildHydrant(mats) {
  const hy = FIREFIGHT.hydrant;
  const g = new THREE.Group();
  const dz = hy.d / 2;
  // 箱体(后板 + 四侧一体,红色烤漆)
  const body = new THREE.Mesh(new THREE.BoxGeometry(hy.w, hy.h, hy.d), mats.red);
  body.position.z = 0;
  g.add(body);
  // 箱门(略亮红,前移)
  const door = new THREE.Mesh(new THREE.BoxGeometry(hy.w - 0.04, hy.h - 0.04, 0.03), mats.doorRed);
  door.position.z = dz + 0.012;
  door.name = '消火栓箱门';
  g.add(door);
  // 玻璃视窗(半透明,箱门中下部)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(hy.glassW, hy.glassH), mats.glass);
  glass.position.set(0, -0.05, dz + 0.035);
  glass.name = '消火栓玻璃视窗';
  g.add(glass);
  // 消防软管卷盘(红圆盘,轴朝 z,箱内后部)
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(hy.reelR, hy.reelR, hy.reelT, 24), mats.doorRed);
  reel.rotation.x = Math.PI / 2;
  reel.position.set(-0.08, -0.1, -0.03);
  reel.name = '消防软管卷盘';
  g.add(reel);
  // 水带(白色折叠段 ×2,箱内中下部)
  for (let i = 0; i < 2; i++) {
    const hose = new THREE.Mesh(new THREE.BoxGeometry(hy.hoseW, 0.015, 0.24), mats.white);
    hose.position.set(0.08 + i * 0.06, -0.12, -0.03);
    hose.name = '消火栓水带';
    g.add(hose);
  }
  // 铝水枪(轴朝 z,斜置)
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(hy.nozzleR, hy.nozzleR, hy.nozzleL, 10), mats.lightGray);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0.08, -0.02, -0.02);
  nozzle.name = '消防水枪';
  g.add(nozzle);
  // 阀门手轮(圆盘,箱内上部)
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(hy.valveR, hy.valveR, 0.014, 20), mats.lightGray);
  valve.rotation.x = Math.PI / 2;
  valve.position.set(0, 0.13, -0.03);
  valve.name = '消火栓阀门';
  g.add(valve);
  // 字样牌"消火栓"(箱门上部,自发光不参与光照)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(hy.signW, hy.signH), mats.hydrantSign);
  sign.position.set(0, hy.signY, dz + 0.045);
  sign.name = '消火栓字样牌';
  g.add(sign);
  return g;
}

// ---------- 灭火器箱(4kg×2):箱体 + 玻璃门 + 两具灭火器(罐体/阀头/压力表/提手/软管) + 字样牌 ----------
function buildExtinguisherBox(mats) {
  const ex = FIREFIGHT.extinguisher;
  const g = new THREE.Group();
  const dz = ex.d / 2;
  // 箱体(红)
  g.add(new THREE.Mesh(new THREE.BoxGeometry(ex.w, ex.h, ex.d), mats.red));
  // 箱门(略亮红)
  const door = new THREE.Mesh(new THREE.BoxGeometry(ex.w - 0.04, ex.h - 0.04, 0.03), mats.doorRed);
  door.position.z = dz + 0.012;
  door.name = '灭火器箱门';
  g.add(door);
  // 玻璃门视窗(可见灭火器)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(ex.glassW, ex.glassH), mats.glass);
  glass.position.set(0, 0.02, dz + 0.035);
  glass.name = '灭火器箱玻璃门';
  g.add(glass);
  // 两具灭火器(4kg 红罐 + 阀头 + 压力表 + 提手 + 喷射软管)
  for (const sx of [-1, 1]) {
    const can = new THREE.Group();
    // 罐体(红,箱内下部)
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(ex.cylR, ex.cylR, ex.cylH, 16), mats.doorRed);
    cyl.position.y = -0.05;
    cyl.name = '灭火器罐体';
    can.add(cyl);
    // 阀头(深红短圆柱)
    const head = new THREE.Mesh(new THREE.CylinderGeometry(ex.cylR * 0.55, ex.cylR * 0.7, ex.headH, 12), mats.dark);
    head.position.y = -0.05 + ex.cylH / 2 + ex.headH / 2;
    head.name = '灭火器阀头';
    can.add(head);
    // 压力表(白圆盘,圆面朝前)
    const press = new THREE.Mesh(new THREE.CylinderGeometry(ex.pressR, ex.pressR, 0.012, 12), mats.white);
    press.rotation.x = Math.PI / 2;
    press.position.set(0, -0.05 + ex.cylH / 2 + ex.headH, dz * 0.6);
    press.name = '灭火器压力表';
    can.add(press);
    // 提手(黑色横条,阀头顶)
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), mats.dark);
    handle.position.set(0, -0.05 + ex.cylH / 2 + ex.headH + 0.028, 0.01);
    handle.name = '灭火器提手';
    can.add(handle);
    // 喷射软管(黑色细条,斜垂)
    const hose = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.16), mats.dark);
    hose.position.set(0.02, -0.05 + ex.cylH / 2 - 0.1, 0.02);
    hose.rotation.x = 0.5;
    hose.name = '灭火器软管';
    can.add(hose);
    can.position.x = sx * 0.16;
    can.name = sx < 0 ? '灭火器左' : '灭火器右';
    g.add(can);
  }
  // 字样牌"灭火器"(箱门上部)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(ex.signW, ex.signH), mats.extSign);
  sign.position.set(0, ex.signY, dz + 0.045);
  sign.name = '灭火器字样牌';
  g.add(sign);
  return g;
}

// ---------- 疏散指示标志(绿底白箭头,挂墙 1.0m) ----------
function buildGuide(mats, dir) {
  const gd = FIREFIGHT.guide;
  const g = new THREE.Group();
  const panel = new THREE.Mesh(mats.guideGeo, mats.guideMats[dir]);
  panel.position.z = 0.028; // 距墙面微前
  panel.name = '疏散指示面板';
  g.add(panel);
  // 细支架(贴墙)
  const br = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.03), mats.dark);
  br.position.z = 0.012;
  br.name = '疏散指示支架';
  g.add(br);
  return g;
}

// ---------- 应急照明灯(白色双头灯,挂墙 1.6m) ----------
function buildEmergency(mats) {
  const em = FIREFIGHT.emergency;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(em.w, em.h, em.d), mats.emergencyMat);
  body.position.z = em.d / 2;
  body.name = '应急照明灯体';
  g.add(body);
  // 双灯头(左右两端,微前探,微光)
  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.07, em.h * 0.55, em.d * 0.75), mats.emergencyHeadMat);
    head.position.set(sx * (em.w / 2 - 0.06), 0, em.d / 2 + em.d * 0.28);
    head.name = '应急照明灯头';
    g.add(head);
  }
  // 墙座
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.12, em.h * 0.8, 0.02), mats.dark);
  base.position.z = 0.01;
  base.name = '应急照明墙座';
  g.add(base);
  return g;
}

// ---------- 入口:构建厂房消防设施层 ----------
export function createFireSafety(scene) {
  const group = new THREE.Group();
  group.name = '厂房消防设施(T-122)';
  const mats = makeMats();
  const stats = { hydrants: 0, extBoxes: 0, guides: 0, lights: 0 };
  if (!FIREFIGHT || !FIREFIGHT.enabled) {
    scene.add(group);
    return { group, stats };
  }
  // ① 消防器材点(消火栓箱 + 灭火器箱,贴内墙面)
  const pts = FIREFIGHT.points || [];
  pts.forEach((pt, i) => {
    const pg = new THREE.Group();
    pg.position.set(pt.x, 0, pt.z);
    pg.rotation.y = pt.ry;
    pg.name = `消防器材点-${String(i + 1).padStart(2, '0')}`;
    if (pt.hasHydrant) {
      const hy = buildHydrant(mats);
      hy.position.y = FIREFIGHT.hydrant.y;
      hy.name = `消火栓箱-${String(i + 1).padStart(2, '0')}`;
      pg.add(hy);
      stats.hydrants += 1;
    }
    if (pt.hasExt) {
      const ex = buildExtinguisherBox(mats);
      ex.position.y = FIREFIGHT.extinguisher.y;
      ex.name = `灭火器箱-${String(i + 1).padStart(2, '0')}`;
      pg.add(ex);
      stats.extBoxes += 1;
    }
    group.add(pg);
  });
  // ② 疏散指示标志(挂墙 1.0m)
  (FIREFIGHT.guides || []).forEach((gd, i) => {
    const g = buildGuide(mats, gd.dir);
    g.position.set(gd.x, FIREFIGHT.guide.y, gd.z);
    g.rotation.y = gd.ry;
    g.name = `疏散指示-${String(i + 1).padStart(2, '0')}`;
    group.add(g);
    stats.guides += 1;
  });
  // ③ 应急照明灯(挂墙 1.6m)
  (FIREFIGHT.lights || []).forEach((lt, i) => {
    const g = buildEmergency(mats);
    g.position.set(lt.x, FIREFIGHT.emergency.y, lt.z);
    g.rotation.y = lt.ry;
    g.name = `应急照明-${String(i + 1).padStart(2, '0')}`;
    group.add(g);
    stats.lights += 1;
  });
  scene.add(group);
  return { group, stats };
}
