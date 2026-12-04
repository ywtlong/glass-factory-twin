// 桥式起重机/行车(T-094,质量巡检第 9 项 · 真实性改进)
// 依据(Web 搜索 2026-08-07):玻璃加工厂 2 吨 FEM 标准双梁行车"主要用于搬运
// 大型玻璃板(3×6m 原片,5~19mm 厚),可配备真空吸盘等专用起重工具,确保精确
// 搬运、减少玻璃破损,在切割、磨边和回火过程中的玻璃运输中起关键作用";
// 久久厂房网"行车=桥式起重机,横跨厂房两侧轨道的核心起重设备,轨道与厂房柱距
// 精准匹配"。
// 结构(1:1 简化建模,去品牌化):牛腿承轨(承轨梁 + 钢轨沿厂房谷线钢柱 z=±20 内侧
// z=±CRANE.track.z 铺设,由每根谷线钢柱上的牛腿 corbel 支承,非悬浮);大车桥架 =
// 端梁×2(连接双主梁 + 行走轮×4 骑轨)+ 主梁×2(双梁,沿 X 平行、沿 Z 跨两轨道);
// 小车沿主梁(双梁顶)微动;电动葫芦(卷筒+电机)钢丝绳×2 吊真空吸盘吊具(横担 +
// 吸盘阵列 + 真空泵箱)。
// 动画:大车沿 X 往复(切割线上料端 x0 ⇄ 钢化线东检修区 x1),吊具在两端点
// "低位抓/放原片"、中段"高位走行",小车沿主梁缓慢微动 —— 原片吊运 + 设备
// 检修的工艺叙事;相位计算走 craneCycle 纯函数(node 可测,与 main.js 共用防漂移)。
// 定位:厂房级可动设施(与工矿灯/桥架同级),不进可点击设备清单(DEVICE_DEFS)。
import * as THREE from 'three';
import { CRANE, BUILDING, SITE } from '../../config/factory-layout.js';

// ---------- smoothstep(段内平滑插值,消除端点/中段切换跳变) ----------
function ss(x) {
  const v = Math.min(1, Math.max(0, x));
  return v * v * (3 - 2 * v);
}

// ---------- 行车节拍纯函数(T-094,node 可测零 THREE) ----------
// 输入仿真时间 t(秒)与 CRANE 配置,输出:
//   x       = 大车桥架沿轨道 X 的位置(往返循环,0..1 相位 = 去程 + 回程);
//   ropeLen = 钢丝绳长(高位走行 minLen ⇄ 端点低位抓放 maxLen,平滑过渡);
//   trolleyZ= 小车沿主梁 Z 的微动偏移(sin 缓摆);
//   phase   = 往返相位 0..1;low = 是否处于端点低位抓放窗口。
// 非法/退化配置防御:速度/行程/周期非有限回退默认,不产生 NaN。
export function craneCycle(t, cfg = CRANE) {
  const { travel, move, hoist, trolley } = cfg;
  const span = Number.isFinite(travel.x1 - travel.x0) ? travel.x1 - travel.x0 : 1;
  const speed = Number.isFinite(move.speed) && move.speed > 0 ? move.speed : 1;
  const leg = span / speed; // 单程时长(s)
  const cyc = Math.max(leg * 2, 1e-3); // 往返周期
  const ph = (t / cyc) % 1;
  const u = ph < 0.5 ? ph * 2 : 2 - ph * 2; // 位置归一 0..1(去程 0→1 / 回程 1→0)
  const x = travel.x0 + u * span;
  // 吊具绳长:端点低位窗口(每端 waitF 比例,下降抓/放片)⇄ 中段高位走行
  const w = Math.min(Math.max(Number(hoist.waitF) || 0.14, 0), 0.5);
  let drop = 0; // 0=高位 1=全降
  if (u < w) drop = 1 - ss(u / w);
  else if (u > 1 - w) drop = 1 - ss((1 - u) / w);
  const minL = Math.max(Number(hoist.minLen) || 0.01, 0.01);
  const maxL = Math.max(Number(hoist.maxLen) || minL, minL);
  const ropeLen = minL + (maxL - minL) * drop; // drop=1(端点低位)→ maxLen 全降抓放;drop=0(中段)→ minLen 高位走行
  // 小车沿主梁微动(演示氛围,独立于大车相位)
  const amp = Math.max(Number(trolley.amp) || 0, 0);
  const period = Number.isFinite(trolley.period) && trolley.period > 0 ? trolley.period : 1;
  const trolleyZ = Math.sin((t / period) * Math.PI * 2) * amp;
  return { x, ropeLen, trolleyZ, phase: ph, low: drop > 0.5 };
}

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质(去品牌化:橙黄安全色 + 深灰蓝,与厂房钢构同族) ----------
function createMaterials() {
  const c = CRANE.colors;
  return {
    girder: new THREE.MeshStandardMaterial({ color: c.girder, metalness: 0.6, roughness: 0.42 }),
    endbeam: new THREE.MeshStandardMaterial({ color: c.endbeam, metalness: 0.7, roughness: 0.38 }),
    rail: new THREE.MeshStandardMaterial({ color: c.rail, metalness: 0.8, roughness: 0.3 }),
    rope: new THREE.MeshStandardMaterial({ color: c.rope, metalness: 0.85, roughness: 0.35 }),
    hoist: new THREE.MeshStandardMaterial({ color: c.hoist, metalness: 0.6, roughness: 0.4 }),
    suction: new THREE.MeshStandardMaterial({ color: c.suction, metalness: 0.45, roughness: 0.5 }),
    pad: new THREE.MeshStandardMaterial({ color: c.pad, metalness: 0.05, roughness: 0.85 }),
  };
}

// ---------- ① 牛腿承轨:承轨梁 + 轨道 + 牛腿(沿厂房长轴 X,z=±track.z 两侧) ----------
// S4 · L2 ②:原悬浮承轨梁改为牛腿承轨 —— 每根谷线钢柱(z=±20)上设牛腿 corbel,
//   承轨梁与钢轨置于牛腿顶面(z=±track.z=±19.2,柱内侧 inset),由牛腿支承(非悬浮)。
function addTrack(scene, mats) {
  const t = CRANE.track;
  const cb = CRANE.corbel;
  const g = new THREE.Group();
  g.name = '行车承轨梁轨道';
  // 牛腿 corbel:位于每根谷线钢柱(z=±20)上,沿 X 按柱距 bay 分布(与 BUILDING/SITE 一致)
  const W = SITE.buildingWidth, bay = BUILDING.bay, colD = BUILDING.column.d;
  const zc = 20; // 谷线钢柱 z(±zc 两侧)
  for (const s of [-1, 1]) {
    for (let x = -W / 2 + bay; x <= W / 2 - bay + 1e-6; x += bay) {
      // 托板(水平,支承承轨梁底部;外端接柱内面,投影 proj 向内)
      const shelf = mesh(new THREE.BoxGeometry(cb.w, cb.h, cb.proj), mats.endbeam, { receiveShadow: true });
      shelf.name = '行车牛腿';
      shelf.position.set(x, t.y - cb.h / 2, s * (zc - colD / 2 - cb.proj / 2));
      g.add(shelf);
      // 腹板(竖,贴柱内面,连柱与托板,呈 L 形牛腿)
      const web = mesh(new THREE.BoxGeometry(cb.w, cb.webH, cb.webT), mats.endbeam, { receiveShadow: true });
      web.name = '行车牛腿腹板';
      web.position.set(x, t.y - cb.h / 2 + cb.webH / 2, s * (zc - colD / 2 - cb.webT / 2));
      g.add(web);
    }
    // 承轨梁(工字梁简化矩形截面,沿 X 通长,坐牛腿顶面)
    const beam = mesh(new THREE.BoxGeometry(t.len, t.h, t.w), mats.endbeam, { receiveShadow: true });
    beam.name = '行车承轨梁';
    beam.position.set(0, t.y + t.h / 2, s * t.z);
    g.add(beam);
    // 轨道钢轨(梁顶面扁条)
    const rail = mesh(new THREE.BoxGeometry(t.len, CRANE.rail.h, CRANE.rail.w), mats.rail);
    rail.name = '轨道钢轨';
    rail.position.set(0, t.y + t.h + CRANE.rail.h / 2, s * t.z);
    g.add(rail);
  }
  scene.add(g);
  return g; // 承轨梁轨道组 = 行车场景根组(静态,标识/定位用)
}

// ---------- ② 电动葫芦(小车下方:电机 + 卷筒 + 端板) ----------
function addHoistTrolley(parent, mats) {
  const g = new THREE.Group();
  g.name = '小车电动葫芦';
  // 小车走行架(跨双主梁,骑顶行走;沿 X 跨度 = 双梁间距 + 主梁宽 + 余量)
  const spanX = CRANE.girder.gap + 2 * CRANE.girder.w + 0.3;
  const truck = mesh(new THREE.BoxGeometry(spanX, 0.14, 0.9), mats.endbeam);
  truck.position.y = 0.05;
  g.add(truck);
  // 葫芦电机(卷筒侧)
  const motor = mesh(new THREE.BoxGeometry(0.24, 0.22, 0.3), mats.hoist);
  motor.position.set(0.22, -0.12, 0);
  g.add(motor);
  // 卷筒(轴向 Z,钢丝绳缠绕)
  const drum = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 12), mats.hoist);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(-0.16, -0.1, 0);
  g.add(drum);
  // 卷筒端板 ×2
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 12), mats.endbeam);
    end.rotation.x = Math.PI / 2;
    end.position.set(-0.16, -0.1, s * 0.27);
    g.add(end);
  }
  parent.add(g);
  return g;
}

// ---------- ③ 真空吸盘吊具(横担 + 吸盘阵列 + 真空泵箱,随绳升降) ----------
function addSuctionBeam(parent, mats) {
  const g = new THREE.Group();
  g.name = '真空吸盘吊具';
  const n = CRANE.geom.suctionN || 4;
  const span = 2.4; // 横担长(吊运 3×6m 原片,横担沿 X)
  // 连接杆(绳接点 → 横担)
  const rod = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.4, 8), mats.rope);
  rod.name = '吊具连接杆';
  rod.position.y = 0.15;
  g.add(rod);
  // 横担(铝型材,沿 X)
  const bar = mesh(new THREE.BoxGeometry(span, 0.1, 0.13), mats.suction);
  bar.name = '吸盘横担';
  bar.position.y = -0.08;
  g.add(bar);
  // 吸盘阵列(等距布置;橡胶胶垫 + 金属吸盘座)
  for (let i = 0; i < n; i++) {
    const px = -span / 2 + (span / (n - 1 || 1)) * i;
    const cup = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.06, 14), mats.pad);
    cup.name = '吸盘胶垫';
    cup.position.set(px, -0.19, 0);
    g.add(cup);
    const boss = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8), mats.suction);
    boss.name = '吸盘座';
    boss.position.set(px, -0.13, 0);
    g.add(boss);
  }
  // 真空泵箱(横担中部侧挂)
  const pump = mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), mats.hoist);
  pump.name = '真空泵箱';
  pump.position.set(0, -0.02, 0.18);
  g.add(pump);
  parent.add(g);
  return g;
}

// ---------- ④ 大车桥架(双主梁 + 端梁×2 + 行走轮×4 + 小车葫芦绳索吊具) ----------
// S4 · L2 ②:主梁单 → 双(双梁行车)。两主梁沿 X 平行、间距 gap,端梁×2 连接,
//   行走轮×4 位于四角骑双轨(z=±track.z);小车跨双梁顶微动。
// 返回 { carriage, trolley, hoist, ropeL, ropeR } 关节:
//   carriage 整体沿 X 移动(大车行走);trolley 沿主梁 Z 微动;hoist 沿 Y 升降(绳长);
//   ropeL/ropeR 钢丝绳(scale.y + position.y 由 main.js 按绳长同步,顶固定底随吊具)。
function buildCarriage(scene, mats) {
  const t = CRANE.track;
  const gd = CRANE.girder;
  const eb = CRANE.endbeam;
  const wl = CRANE.wheel;
  const g = new THREE.Group();
  g.name = '行车大车桥架';
  g.position.y = t.y; // 桥架底面 = 轨道标高(端梁骑轨)
  const gx = gd.gap / 2; // 双主梁半间距(沿 X)
  // 双主梁(沿 Z 跨两轨,两根平行,间距 gap 沿 X)
  for (const sx of [-1, 1]) {
    const girder = mesh(new THREE.BoxGeometry(gd.w, gd.h, t.z * 2), mats.girder, { receiveShadow: true });
    girder.name = '主梁';
    girder.position.set(sx * gx, eb.h + gd.h / 2 - 0.05, 0);
    g.add(girder);
  }
  // 端梁 ×2(主梁两端沿 Z,连接双主梁)+ 行走轮 ×4(四角骑轨)
  const endBeamLen = gd.gap + 2 * gd.w;
  for (const s of [-1, 1]) {
    const ebMesh = mesh(new THREE.BoxGeometry(endBeamLen, eb.h, eb.w), mats.endbeam, { receiveShadow: true });
    ebMesh.name = '端梁';
    ebMesh.position.set(0, eb.h / 2 - 0.05, s * t.z);
    g.add(ebMesh);
    for (const cx of [-1, 1]) {
      const wheel = mesh(new THREE.CylinderGeometry(wl.r, wl.r, wl.w, 14), mats.rail);
      wheel.name = '行走轮';
      wheel.rotation.z = Math.PI / 2; // 轴向 X(沿轨道滚动)
      wheel.position.set(cx * gx, 0, s * t.z);
      g.add(wheel);
    }
  }
  // 小车(沿主梁 Z 微动):葫芦 + 绳索 + 吊具(双梁:小车跨两主梁,骑顶行走)
  const trolley = new THREE.Group();
  trolley.name = '行车小车';
  trolley.position.y = eb.h + gd.h - 0.05; // 挂主梁顶面
  g.add(trolley);
  addHoistTrolley(trolley, mats);
  // 钢丝绳 ×2(x=±ropeX 对称,顶端固定绳顶 y,底端随吊具)
  const ropeGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 6);
  const mkRope = (rx) => {
    const r = new THREE.Mesh(ropeGeo, mats.rope);
    r.name = '钢丝绳';
    r.position.set(rx, CRANE.geom.ropeTop - 0.5, 0);
    r.scale.y = 1;
    trolley.add(r);
    return r;
  };
  const ropeL = mkRope(-CRANE.geom.ropeX);
  const ropeR = mkRope(CRANE.geom.ropeX);
  // 吊具(hoist 关节,沿 Y 升降;顶部连接点局部 y = geom.hoistTop)
  const hoist = addSuctionBeam(trolley, mats);
  hoist.position.y = CRANE.geom.hoistBase; // 初始绳长 0(吊具贴葫芦底)
  scene.add(g);
  return { carriage: g, trolley, hoist, ropeL, ropeR };
}

// ---------- 入口:构建桥式起重机 ----------
// 返回 { root, joints }:root = 承轨梁轨道组(静态);joints = 大车/小车/吊具/绳索
// 关节,供 main.js crane.setIdle 按 craneCycle 相位驱动(走 Equipment 时钟体系)。
export function createOverheadCrane(scene) {
  const mats = createMaterials();
  const trackRoot = addTrack(scene, mats); // 承轨梁轨道组 = 行车场景根组(静态)
  const j = buildCarriage(scene, mats);
  return { root: trackRoot, joints: j };
}
