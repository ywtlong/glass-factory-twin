// 厂房大门与安全出口(T-129,质量巡检第 29 项 · 厂房封闭缺口补齐)
// 组成:① 物流卷帘门 ×2(原片进料门 / 成品发运门 —— 贴外墙,货车/AGV 通行通道:
//        门框 + 门洞暗区(敞开洞口)+ 顶部卷筒 + 下垂帘面(叠瓦横条纹理,
//        演示态 88% 卷起)+ 导轨 ×2 + 门楣铭牌(白底蓝字"原片进料口/成品发运口"));
//      ② 人员安全出口门 ×4(北墙 ×2 / 西墙 ×1 / 南墙 ×1 —— 贴内墙双开平开门:
//        门框 + 门扇 ×2(带观察窗/逃生推杆把手)+ 门槛 + 门楣"安全出口"灯箱
//        (疏散绿底白字自发光,GB13495);与 SAFETY.exits 标识牌 / FIREFIGHT.lights
//        应急照明一一对应 —— GB50016"每个安全出口门洞上侧安装应急照明 +
//        安全出口指示标志")。
// 说明:真实玻璃深加工厂(环评平面布置 / 厂房实景)必有物流大门与人员安全出口门,
//      此前厂房四面彩钢墙裙完全封闭无任何门洞 —— 原片进料/成品发运无物流通道,
//      T-122 疏散指示箭头与"安全出口"标识牌指向的出口无实体门,视觉语义断裂。
//      全部为厂房级配套设施(非可点击设备,设备表 25 台不变,DEV_ORDER 零漂移),
//      参数集中在 config/factory-layout.js 的 FACTORYDOORS 段;纯静态几何
//      (卷帘固定半开演示态),经 createFactoryDoors(scene) 挂入场景并返回
//      { group, stats } 供自动化验证。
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
// 本模块定位:**厂房门/卷帘门/疏散门**,依据 GB 50016 3.7.5(疏散门最小净宽≥0.90m)与
//   6.1.1(防火门设置);疏散门应为**平开门**(推闩式另按专用标准)。玻璃门/玻璃隔断按
//   GB 2894-2025 应设"小心玻璃"类**警告标志**(黄底黑边)。

import * as THREE from 'three';
import { FACTORYDOORS } from '../config/factory-layout.js';

// ---------- 纹理(CanvasTexture 单例缓存,DOM 守卫) ----------
let _shutterTex = null;
function makeShutterTexture(opts) {
  if (_shutterTex) return _shutterTex;
  if (typeof document === 'undefined') return null;
  const w = 128;
  const h = 512;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  // 叠瓦帘片:浅钢灰底 + 横向深灰瓦楞条(自上而下逐片搭接)
  ctx.fillStyle = '#9aa7b3';
  ctx.fillRect(0, 0, w, h);
  const n = 24; // 帘片数(竖向瓦楞)
  for (let i = 0; i < n; i++) {
    const y = (i / n) * h;
    ctx.fillStyle = i % 2 === 0 ? '#8b98a5' : '#a7b3bf'; // 明暗相间瓦楞
    ctx.fillRect(0, y, w, h / n);
    ctx.fillStyle = 'rgba(28,33,40,0.55)'; // 瓦楞下缘阴影(搭接感)
    ctx.fillRect(0, y + (h / n) * 0.72, w, (h / n) * 0.28);
  }
  ctx.strokeStyle = 'rgba(28,33,40,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  _shutterTex = new THREE.CanvasTexture(cv);
  _shutterTex.anisotropy = 4;
  return _shutterTex;
}

let _signCache = {};
function makeSignTexture(label, bg, textColor) {
  const key = label;
  if (_signCache[key]) return _signCache[key];
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 220;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(28,33,40,0.4)'; // 细边框
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 110px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(label, w / 2, h / 2 + 6);
  _signCache[key] = new THREE.CanvasTexture(cv);
  _signCache[key].anisotropy = 4;
  return _signCache[key];
}

// 安全出口灯箱(疏散绿底白字自发光,GB13495 语义)
let _exitSignTex = null;
function makeExitSignTexture() {
  if (_exitSignTex) return _exitSignTex;
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 220;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#137a3d'; // 疏散绿
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; // 白边框
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('安全出口', w / 2, h / 2 + 6);
  _exitSignTex = new THREE.CanvasTexture(cv);
  _exitSignTex.anisotropy = 4;
  return _exitSignTex;
}

// ---------- ① 物流卷帘门(贴外墙;组内局部坐标:墙平面 z=0,内侧 +z) ----------
function buildRollDoor(opts) {
  const g = new THREE.Group();
  const matFrame = new THREE.MeshStandardMaterial({ color: opts.frameColor, roughness: 0.55, metalness: 0.35 });
  const matShutter = new THREE.MeshStandardMaterial({ color: opts.shutterColor, roughness: 0.6, metalness: 0.3 });
  const matRail = new THREE.MeshStandardMaterial({ color: opts.railColor, roughness: 0.5, metalness: 0.4 });
  const matOpening = new THREE.MeshStandardMaterial({ color: opts.openingColor, roughness: 0.9, metalness: 0 });
  const shutTex = makeShutterTexture();
  if (shutTex) matShutter.map = shutTex;
  const signTex = makeSignTexture(opts.label, opts.labelColor, opts.labelText);
  const W = opts.w;
  const H = opts.h;
  const o = opts.open; // 帘面卷起比例(0..1)

  // 门洞暗区(敞开洞口,双面可视,贴墙内沿 0.03m 防 z-fight)
  const open = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matOpening);
  open.position.z = 0.03;
  open.name = '卷帘门门洞(暗区)';
  g.add(open);

  // 门框(两侧立柱 + 顶横梁,穿过墙身形成门洞包边)
  const colW = 0.24;
  for (const sx of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(colW, H + 0.5, 0.24), matFrame);
    col.position.set(sx * (W / 2 + colW / 2), (H + 0.5) / 2, 0);
    col.name = '卷帘门门框(立柱)';
    g.add(col);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(W + colW * 2, 0.24, 0.26), matFrame);
  head.position.set(0, H + 0.5, 0);
  head.name = '卷帘门门框(顶梁)';
  g.add(head);

  // 顶部卷筒(轴线沿 X,帘面卷绕)
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, W - 0.4, 16), matShutter);
  roll.rotation.z = Math.PI / 2; // 轴沿 X
  roll.position.set(0, H + 0.34, 0.02);
  roll.name = '卷帘卷筒';
  g.add(roll);

  // 下垂帘面(叠瓦横条;演示态卷起比例 o → 垂下高 = (1-o)×H + 卷筒衔接余量)
  const dropH = Math.max(0.18, H * (1 - o) + 0.12);
  const matDrop = matShutter.clone();
  matDrop.map = shutTex || null;
  const drop = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, dropH), matDrop);
  drop.position.set(0, dropH / 2 - 0.06, 0.05);
  drop.name = '卷帘帘面(半开)';
  g.add(drop);

  // 导轨 ×2(两侧竖条,卷帘升降轨道)
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, H + 0.4, 0.09), matRail);
    rail.position.set(sx * (W / 2 + 0.02), (H + 0.4) / 2, 0.06);
    rail.name = '卷帘导轨';
    g.add(rail);
  }

  // 门楣铭牌(白底蓝字:原片进料口 / 成品发运口)
  if (signTex) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.56),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6, metalness: 0.1 })
    );
    sign.position.set(0, H + 1.0, 0.08);
    sign.name = '门楣铭牌';
    g.add(sign);
  }
  return g;
}

// ---------- ② 人员安全出口门(双开平开门,贴内墙) ----------
function buildExitDoor(opts) {
  const g = new THREE.Group();
  const W = opts.w;
  const H = opts.h;
  const matFrame = new THREE.MeshStandardMaterial({ color: opts.frameColor, roughness: 0.55, metalness: 0.35 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: opts.leafColor, roughness: 0.5, metalness: 0.3 });
  const matGlass = new THREE.MeshStandardMaterial({
    color: opts.glassColor, transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.1,
  });
  const matHandle = new THREE.MeshStandardMaterial({ color: opts.handleColor, roughness: 0.4, metalness: 0.5 });
  const matThreshold = new THREE.MeshStandardMaterial({ color: opts.thresholdColor, roughness: 0.7, metalness: 0.2 });
  const exitTex = makeExitSignTexture();

  // 门框(两侧立柱 + 顶横梁)
  const colW = 0.16;
  for (const sx of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(colW, H + 0.3, 0.16), matFrame);
    col.position.set(sx * (W / 2 + colW / 2), (H + 0.3) / 2, 0);
    col.name = '安全出口门框(立柱)';
    g.add(col);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(W + colW * 2, 0.16, 0.18), matFrame);
  head.position.set(0, H + 0.3, 0);
  head.name = '安全出口门框(顶梁)';
  g.add(head);

  // 双开平开门扇 ×2(每扇带观察窗 + 逃生推杆把手)
  const leafW = W / 2 - 0.045; // 单扇宽(中缝 0.09)
  const leafH = H - 0.18;
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(leafW, leafH), matLeaf);
    leaf.position.set(sx * (leafW / 2 + 0.045), leafH / 2 + 0.09, 0.05);
    leaf.name = '安全出口门扇';
    g.add(leaf);
    // 观察窗(门扇上部中央,便于看清门外)
    const win = new THREE.Mesh(new THREE.PlaneGeometry(leafW * 0.42, 0.52), matGlass);
    win.position.set(sx * (leafW / 2 + 0.045), H * 0.62, 0.065);
    win.name = '安全出口门观察窗';
    g.add(win);
    // 逃生推杆把手(门扇内缘竖向杆,工业黄)
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.5, 0.045), matHandle);
    handle.position.set(sx * (leafW / 2 + 0.045) - sx * (leafW / 2 - 0.045), 1.05, 0.075);
    handle.name = '安全出口门把手';
    g.add(handle);
  }

  // 门槛(底部横条)
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, 0.14), matThreshold);
  threshold.position.set(0, 0.03, 0.02);
  threshold.name = '安全出口门槛';
  g.add(threshold);

  // 门楣"安全出口"灯箱(疏散绿底白字自发光,GB13495;门洞上侧规范位)
  if (exitTex) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.34),
      new THREE.MeshStandardMaterial({
        map: exitTex, emissive: 0x137a3d, emissiveIntensity: 0.6, roughness: 0.5,
      })
    );
    sign.position.set(0, H + 0.62, 0.07);
    sign.name = '安全出口灯箱';
    g.add(sign);
  }
  return g;
}

// ---------- 入口:构建厂房大门与安全出口层 ----------
export function createFactoryDoors(scene) {
  const group = new THREE.Group();
  group.name = '厂房大门与安全出口(T-129)';
  const stats = { rolls: 0, exits: 0, rollNames: [], exitLabels: [] };
  if (!FACTORYDOORS || !FACTORYDOORS.enabled) {
    scene.add(group);
    return { group, stats };
  }
  // ① 物流卷帘门(贴外墙)
  (FACTORYDOORS.roll || []).forEach((d) => {
    const g = buildRollDoor(d);
    g.position.set(d.pos.x, 0, d.pos.z);
    g.rotation.y = d.pos.ry;
    g.name = d.name;
    group.add(g);
    stats.rolls += 1;
    stats.rollNames.push(d.name);
  });
  // ② 人员安全出口门(贴内墙,与 SAFETY.exits / 应急照明一一对应)
  const exCfg = FACTORYDOORS.exit || {};
  (exCfg.points || []).forEach((p) => {
    const g = buildExitDoor({ ...exCfg, ...p });
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.ry;
    g.name = `安全出口门-${stats.exits + 1}`;
    group.add(g);
    stats.exits += 1;
    stats.exitLabels.push(`安全出口门-${stats.exits}`);
  });
  scene.add(group);
  return { group, stats };
}
