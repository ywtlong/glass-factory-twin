// 厂区安全标识层(T-030):黄黑警示线 / 绿色安全通道 / 人行横道 / 安全出口标识 / 地面字样
// + 设备周边警示线(T-087):钢化炉高温 / 风栅高压气流 / 高压釜高压三处高危设备围线
// 说明:
//  ① 黄黑警示线:贴内墙脚一圈(防撞),45° 黄黑斜纹 CanvasTexture 贴细长条;
//  ② 绿色安全通道:半透明安全绿带 + 两侧白色边线,连接产线参观动线(参数 config/SAFETY.lanes);
//  ③ 人行横道(斑马线):参观通道 × AGV 南主干道交叉处,白色横条(人行过街);
//  ④ 安全出口标识:消防绿底 + 白色奔跑小人 + 中文"安全出口",挂内墙高处(自发光式,不参与光照);
//  ⑤ 地面"安全通道"字样:白字绿描边,贴通道带增强辨识;
//  ⑥ 设备周边警示线(T-087):三处高危设备(钢化炉/风栅/高压釜)外廓贴地黄黑斜纹细条
//     (GB 2893 安全色 / 设备警戒线划线规范:危险设备周围划警示线,高压设备区域加宽),
//     矩形外廓由 config/EQUIPHAZARD.zones 派生,均避开 AGV 车道与参观通道。
// 层高约定:墙脚警示线 y=0.006、通道带 y=0.012、边线 0.013、斑马线 0.0135、地面字 0.0145,
//      与布局标识层(0.02)错层,避免 z-fighting;设备周边警示线同墙脚警示线层(0.006)。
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
// 本模块定位:**安全标志与安全色标记**,为 GB 2894-2025 的直接落地:禁止(红/带斜杠圆环)、
//   警告(黄底黑边三角)、指令(蓝底白圆)、提示(绿底白方)四类几何形制与配色,**对比色**
//   按标准取白(红蓝绿)与黑(黄)。

import * as THREE from 'three';
import { SAFETY, EQUIPHAZARD } from '../config/factory-layout.js';

// ---------- 黄黑斜纹纹理(45° 警示条纹,单例缓存) ----------
let _hazardTex = null;
function makeHazardTexture() {
  if (_hazardTex) return _hazardTex;
  const w = 256;
  const h = 64;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e8b31a'; // 警示黄底
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#222a33'; // 黑斜条(45°)
  const n = 8;
  const step = w / n;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, h);
    ctx.lineTo(i * step + step * 0.55, h);
    ctx.lineTo(i * step + step * 0.55, 0);
    ctx.lineTo(i * step, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  _hazardTex = tex;
  return tex;
}

// ---------- 安全出口标识纹理(消防绿底 + 白奔跑小人 + 中文) ----------
function makeExitSignTexture() {
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d');
  // 消防绿底
  ctx.fillStyle = '#137a3d';
  ctx.fillRect(0, 0, s, s);
  // 白色内边框
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, s - 28, s - 28);
  // 奔跑小人(火柴人式:头 + 前倾身体 + 前后摆臂 + 跨步双腿)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(256, 170, 26, 0, Math.PI * 2); ctx.stroke(); // 头
  ctx.beginPath(); ctx.moveTo(256, 203); ctx.lineTo(247, 258); ctx.stroke(); // 身体(前倾)
  ctx.beginPath(); ctx.moveTo(256, 211); ctx.lineTo(300, 245); ctx.stroke(); // 前摆臂
  ctx.beginPath(); ctx.moveTo(256, 211); ctx.lineTo(212, 245); ctx.stroke(); // 后摆臂
  ctx.beginPath(); ctx.moveTo(247, 258); ctx.lineTo(291, 300); ctx.lineTo(285, 336); ctx.stroke(); // 前跨腿
  ctx.beginPath(); ctx.moveTo(247, 258); ctx.lineTo(205, 300); ctx.lineTo(213, 336); ctx.stroke(); // 后蹬腿
  // 文字
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('安全出口', 256, 392);
  ctx.font = '20px "Arial",sans-serif';
  ctx.fillText('EXIT', 256, 436);
  ctx.font = '15px "Arial",sans-serif';
  ctx.fillText('EXIT', 118, 48);
  ctx.fillText('EXIT', 394, 48);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 地面"安全通道"字样纹理(白字 + 绿色描边 + 双向箭头,透明底) ----------
function makeLaneSignTexture() {
  const w = 512;
  const h = 170;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  // 两端方向箭头(白色三角,指示通道方向)
  ctx.fillStyle = '#ffffff';
  const arrowR = (x) => { // 顶点 x,开口朝左 → 指向 +X
    ctx.beginPath();
    ctx.moveTo(x, h / 2);
    ctx.lineTo(x - 46, h / 2 - 34);
    ctx.lineTo(x - 46, h / 2 + 34);
    ctx.closePath();
    ctx.fill();
  };
  const arrowL = (x) => { // 顶点 x,开口朝右 → 指向 -X
    ctx.beginPath();
    ctx.moveTo(x, h / 2);
    ctx.lineTo(x + 46, h / 2 - 34);
    ctx.lineTo(x + 46, h / 2 + 34);
    ctx.closePath();
    ctx.fill();
  };
  arrowR(w - 62);
  arrowL(62);
  // 中央"安全通道"文字(白字 + 深绿描边,贴地可辨)
  ctx.font = 'bold 76px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#137a3d';
  ctx.strokeText('安全通道', w / 2, h / 2 + 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('安全通道', w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- ① 墙脚黄黑警示线(内墙脚防撞一圈) ----------
function addHazardWalls(group) {
  const hz = SAFETY.hazard;
  const g = new THREE.Group();
  g.name = '墙脚黄黑警示线';
  const baseMat = new THREE.MeshStandardMaterial({
    map: makeHazardTexture(),
    roughness: 0.6,
    metalness: 0.1,
    envMapIntensity: 0.5,
  });
  for (const wl of SAFETY.walls) {
    const geo = wl.xAxis
      ? new THREE.BoxGeometry(wl.len, hz.h, hz.w)
      : new THREE.BoxGeometry(hz.w, hz.h, wl.len);
    // 独立纹理属性(共享画布 image,repeat 各自独立,斜纹沿条长方向重复)
    const mat = baseMat.clone();
    mat.map = baseMat.map.clone();
    // Box 顶面(+Y)UV:U 沿 X;条沿 X 时按长度重复,条沿 Z 时按宽度方向(1)与长度方向(Z)设置
    mat.map.repeat.set(
      wl.xAxis ? wl.len / hz.stripeM : 1,
      wl.xAxis ? 1 : wl.len / hz.stripeM
    );
    const msh = new THREE.Mesh(geo, mat);
    msh.position.set(wl.x, hz.y, wl.z);
    msh.receiveShadow = true;
    g.add(msh);
  }
  group.add(g);
}

// ---------- ② 绿色安全通道带 + 白色边线 ----------
function addSafetyLanes(group) {
  const g = new THREE.Group();
  g.name = '绿色安全通道';
  const bandMat = new THREE.MeshStandardMaterial({
    color: SAFETY.laneColor,
    roughness: 0.72,
    metalness: 0,
    transparent: true,
    opacity: SAFETY.laneOpacity,
    envMapIntensity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: SAFETY.edgeColor,
    transparent: true,
    opacity: SAFETY.edgeOpacity,
  });
  for (const ln of SAFETY.lanes) {
    // 横向通道(x1/x2 定义,沿 X);纵向通道(z1/z2 定义,沿 Z)
    const isX = ln.x1 !== undefined;
    const len = isX ? ln.x2 - ln.x1 : ln.z2 - ln.z1;
    const cx = isX ? (ln.x1 + ln.x2) / 2 : ln.x;
    const cz = isX ? ln.z : (ln.z1 + ln.z2) / 2;
    // 通道带(绿色半透明,贴地微抬)
    const band = new THREE.Mesh(new THREE.PlaneGeometry(ln.w, Math.abs(len)), bandMat);
    band.rotation.x = -Math.PI / 2;
    band.position.set(cx, 0.012, cz);
    g.add(band);
    // 两侧白色边线
    for (const s of [-1, 1]) {
      const p1 = new THREE.Vector3();
      const p2 = new THREE.Vector3();
      if (isX) {
        p1.set(ln.x1, 0.013, cz + (s * ln.w) / 2);
        p2.set(ln.x2, 0.013, cz + (s * ln.w) / 2);
      } else {
        p1.set(cx + (s * ln.w) / 2, 0.013, ln.z1);
        p2.set(cx + (s * ln.w) / 2, 0.013, ln.z2);
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), edgeMat));
    }
  }
  group.add(g);
}

// ---------- ③ 人行横道(斑马线):参观通道 × AGV 主干道交叉处 ----------
function addCrosswalk(group) {
  const cw = SAFETY.crosswalk;
  const g = new THREE.Group();
  g.name = '人行横道斑马线';
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  for (let i = 0; i < cw.count; i++) {
    const x = cw.x + (i - (cw.count - 1) / 2) * cw.step;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(cw.w, cw.d), mat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(x, 0.0135, cw.z);
    g.add(bar);
  }
  group.add(g);
}

// ---------- ④ 地面"安全通道"字样(贴通道带) ----------
function addLaneSigns(group) {
  const g = new THREE.Group();
  g.name = '地面安全通道字样';
  const tex = makeLaneSignTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false, // 保持白字鲜亮
  });
  for (const sg of SAFETY.laneSign) {
    // 外层组负责朝向(绕 Y),内层平面再平铺(-X 旋转),使字样沿通道方向
    const wrap = new THREE.Group();
    wrap.position.set(sg.x, 0.0145, sg.z);
    if (sg.axis === 'z') wrap.rotation.y = Math.PI / 2; // 纵向通道:字样沿 Z
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.h), mat);
    m.rotation.x = -Math.PI / 2;
    wrap.add(m);
    g.add(wrap);
  }
  group.add(g);
}

// ---------- ⑤ 安全出口标识牌(挂内墙高处,自发光式) ----------
function addExitSigns(group) {
  const g = new THREE.Group();
  g.name = '安全出口标识';
  const tex = makeExitSignTexture();
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
  const s = SAFETY.exitSize;
  for (const ex of SAFETY.exits) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat);
    m.position.set(ex.x, SAFETY.exitY, ex.z);
    m.rotation.y = ex.ry;
    g.add(m);
  }
  group.add(g);
}

// ---------- ⑥ 设备周边警示线(高危设备外廓贴地围线,GB 2893 安全色) ----------
// 每 zone = 一个矩形外廓(设备 + 安全净空),画四条边(沿 X 两条 + 沿 Z 两条),
// 贴地与墙脚警示线同层同纹理;斜纹沿条长方向重复(与 addHazardWalls 同手法)。
function addEquipHazard(group) {
  if (!EQUIPHAZARD || !EQUIPHAZARD.enabled) return;
  const eh = EQUIPHAZARD;
  const g = new THREE.Group();
  g.name = '设备周边警示线';
  const baseMat = new THREE.MeshStandardMaterial({
    map: makeHazardTexture(),
    roughness: 0.6,
    metalness: 0.1,
    envMapIntensity: 0.5,
  });
  for (const zone of eh.zones || []) {
    const seg = [];
    // 沿 X 的两条边(南北):xHalf 长,中心 (cx, cz±zHalf)
    seg.push({ len: zone.xHalf * 2, x: zone.cx, z: zone.cz - zone.zHalf, xAxis: true });
    seg.push({ len: zone.xHalf * 2, x: zone.cx, z: zone.cz + zone.zHalf, xAxis: true });
    // 沿 Z 的两条边(东西):zHalf 长,中心 (cx±xHalf, cz)
    seg.push({ len: zone.zHalf * 2, x: zone.cx - zone.xHalf, z: zone.cz, xAxis: false });
    seg.push({ len: zone.zHalf * 2, x: zone.cx + zone.xHalf, z: zone.cz, xAxis: false });
    for (const s of seg) {
      const geo = s.xAxis
        ? new THREE.BoxGeometry(s.len, eh.h, eh.w)
        : new THREE.BoxGeometry(eh.w, eh.h, s.len);
      const mat = baseMat.clone();
      mat.map = baseMat.map.clone();
      // Box 顶面(+Y)UV:条沿 X 时 U 沿 X 按长度重复;条沿 Z 时 V 沿 Z 按长度重复
      mat.map.repeat.set(
        s.xAxis ? s.len / eh.stripeM : 1,
        s.xAxis ? 1 : s.len / eh.stripeM
      );
      const msh = new THREE.Mesh(geo, mat);
      msh.position.set(s.x, eh.y, s.z);
      msh.name = `警示线-${zone.name}-${s.xAxis ? (s.z < zone.cz ? '南' : '北') : (s.x < zone.cx ? '西' : '东')}`;
      msh.receiveShadow = true;
      g.add(msh);
    }
  }
  group.add(g);
}

// ---------- 入口:构建厂区安全标识层 ----------
export function createSafetyMarkings(scene) {
  const group = new THREE.Group();
  group.name = '厂区安全标识(T-030)';
  addHazardWalls(group);
  addSafetyLanes(group);
  addCrosswalk(group);
  addLaneSigns(group);
  addExitSigns(group);
  addEquipHazard(group); // T-087 设备周边警示线(钢化炉/风栅/高压釜高危围线)
  scene.add(group);
  return group;
}
