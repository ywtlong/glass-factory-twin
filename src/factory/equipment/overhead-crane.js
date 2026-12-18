// 桥式起重机/行车(T-094,质量巡检第 9 项 · 真实性改进) —— 第 23 轮拟真度审计重构
// 依据(Web 搜索 2026-08-07):玻璃加工厂 2 吨 FEM 标准双梁行车"主要用于搬运大型玻璃板
// (3×6m 原片,5~19mm 厚),可配备真空吸盘等专用起重工具,确保精确搬运、减少玻璃破损";
// 久久厂房网"行车=桥式起重机,横跨厂房两侧轨道的核心起重设备,轨道与厂房柱距精准匹配"。
// 去品牌化:橙黄安全色主梁 + 深灰蓝端梁,不含品牌标识。
// 结构:牛腿承轨(谷线钢柱 z=±20 内侧工字形承轨梁 + 钢轨 + 压板 + 车挡)→ 大车桥架(双主梁
// + 端梁×2 + 行走轮×4 组件 + 聚氨酯缓冲器)→ 主梁顶小车轨道 → 小车(车架 + 车轮×4 +
// 吊挂梁 + 葫芦底板)→ 电动葫芦(减速器 + 卷筒 + 端板×2 + 电机 + 制动器)→ 钢丝绳×2 →
// 真空吸盘吊具(吊耳×2 + 平衡梁 + 回转吊轴 + 横担 + 4 组三级波纹吸盘 + 真空泵箱 + 声光
// 报警灯 + 真空表 + 铭牌);承轨梁内侧设检修走台(踏板 + 托架 + 立柱 + 扶手 + 中横杆 +
// 踢脚板)与安全滑触线(支架 + 三相导体条 + 集电臂 + 集电头)。
// 动画(契约不变):大车沿 X 往复(x0 ⇄ x1)、两端点低位抓放/中段高位走行、小车沿主梁 Z
// 微动 —— 相位走 craneCycle 纯函数;关节 joints = { carriage, trolley, hoist, ropeL, ropeR }。
//   carriage 局部原点 = 轨顶(世界 y = railTop 10.09);trolley 局部原点 = 小车架底
//   (相对 carriage y = trolleyBaseY − railTop);hoist 局部原点 = 吊具顶连接点(hoistTop 0.35)。
// 定位:厂房级可动设施(与工矿灯/桥架同级),不进可点击设备清单(DEVICE_DEFS)。
// ======================= 第 23 轮旧实现缺陷留证(逐项实测) =======================
// ① 旧 buildCarriage 把桥架组 position.y 设为 track.y=9.6(承轨梁底),而轨顶 = 9.6+0.42+0.07
//    = 10.09;行走轮 r0.1 心在局部 y=0 → 世界 9.6,轮底 9.5 埋入承轨梁(9.6~10.02) 0.10、
//    距轨顶 0.59;端梁局部 −0.05~0.31 → 世界 9.55~9.91,底低于轨顶 0.54,与承轨梁互穿 0.31;
// ② 行走轮 rotation.z = π/2 → 轴向 X(顺轨道方向),轮面落在 YZ 平面,滚向 Z 而非大车行走
//    的 X;轮宽 0.08 窄于轨头宽 0.09,无轮缘/轮轴/轴承箱;
// ③ 旧牛腿腹板 y = 9.45~10.65:底 9.45 落在托板(9.30~9.60)中面、与托板上半重叠 0.15、顶
//    10.65 高出轨顶 10.09 达 0.56 成悬臂竖板;托板宽 1.0 而钢柱截面 0.5(两侧各悬出 0.25);
//    牛腿仅托板 + 腹板 2 件,无下翼缘;
// ④ 承轨梁为单一矩形截面 0.5×0.42(非工字形,无翼缘/腹板);无轨道压板/车挡/缓冲器/滑触线;
// ⑤ 小车车架 Box(2.38,0.14,0.9) 局部 y −0.02~0.12 → 世界 10.51~10.65,压入主梁顶 10.53 达
//    0.02;主梁顶无小车轨道、小车无行走轮;车架 x ±1.19 超出主梁外面 ±0.87 达 0.32;
// ⑥ 葫芦电机(顶 10.52)与卷筒(顶 10.54)互穿车架底 10.51 达 0.01 / 0.03;卷筒轴向 Z
//    (rotation.x),双绳却在 x ±0.12(卷筒 x −0.27~−0.05 → +0.12 绳距卷筒外缘 0.17 悬空);
//    无减速器/制动器;
// ⑦ 吊具顶仅中央一根 φ0.044 立杆(y −0.05~0.35),双绳(±0.12)与杆横向错位 0.098;真空泵箱
//    z 0.09~0.27 距横担背 0.065 悬空 0.025;吸盘中心落在横担端面 ±1.20,φ0.18 盘体外伸 0.09;
// ⑧ 旧 86 Mesh 中 5 个无名(小车车架/葫芦电机/卷筒/卷筒端板 ×2);牛腿 28 同名、腹板 28 同名、
//    主梁 2 同名、端梁 2 同名、行走轮 4 同名、钢丝绳 2 同名,无编号不可定位;无检修走台/护栏/铭牌。
// ⑨ 旧 main.js 绳索驱动公式(hoistBase − ropeLen + hoistTop − ropeTop = 0.30 − ropeLen)在 ropeLen ≥ 2.8 时
//    恒为负,绳长被 clamp 成 0.01(1 cm)且绳顶随 ropeLen 下沉而非固定在卷筒底 —— 视觉上双绳从未连接吊具。
//    第 23 轮重定坐标系:绳顶 = ropeTop 固定,绳长 = ropeLen,绳底 = 吊耳顶(主界面公式见 src/main.js setIdle)。
// ======================= 第 23 轮重构派生链(全部由 craneLayout 计算) =======================
// 轨顶 railTop = track.y + track.h + rail.h = 9.6+0.42+0.07 = 10.09
//   → 行走轮心 cy = railTop + wheel.r = 10.19(轮底 10.09 = 轨顶零间隙)
//   → 轴承箱底 10.13(轨顶 + blockClear 0.04)、高 0.20 顶 10.33 = 端梁底
//   → 端梁 10.33~10.69(h 0.36) → 主梁 10.69~11.31(h 0.62,端面 z = ±18.95 = 端梁内面)
//   → 小车轨道 11.31~11.36(railW 0.05 / railH 0.05)→ 小车车轮 r0.06 心 11.42 底 11.36 = 轨顶
//   → 小车架 11.42~11.66(局部 0~0.24)→ 吊挂梁 11.32~11.42 → 葫芦底板 11.28~11.32
//   → 减速器 10.95~11.25(gap 0.03 由减振垫补)→ 卷筒心 11.03(局部 −0.39)r0.11 底 10.92
//     (局部 −0.50 = ropeTop)→ 双绳 x ±0.12 垂至吊耳顶 hoistTop 0.35 → 平衡梁 → 回转吊轴
//     → 吸盘横担(底 −0.01)→ 吸盘座(底 −0.11)→ 三级波纹吸盘(总高 0.085,底 −0.195)
//   → 走台踏板顶 10.71(主梁底 + topInset 0.02)、扶手顶 11.71 < 屋架下弦 11.79(净空 0.08)
//   → 滑触线:承轨梁内侧面 z 18.95 → 支架 18.88~18.95 → 三相导体条 18.84~18.88、y 10.65/
//     10.73/10.81 → 集电头 y 10.60~10.86 骑条。
// 性能:全部构件几何走 curBox/curCyl 共享缓存(同参数同几何对象 → 静态合批合并为
//   InstancedMesh / 顶点合并);每个 Mesh 经 mk() 强制命名;无未命名、无重复几何。
import * as THREE from 'three';
import { CRANE, BUILDING, SITE } from '../../config/factory-layout.js';

// 缺配置兜底(与其它设备模块一致)
function DEF(cfg) {
  return !cfg || !cfg.track ? CRANE : cfg;
}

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
  const ropeLen = minL + (maxL - minL) * drop; // drop=1(端点低位)→ maxLen;drop=0(中段)→ minLen
  // 小车沿主梁微动(演示氛围,独立于大车相位)
  const amp = Math.max(Number(trolley.amp) || 0, 0);
  const period = Number.isFinite(trolley.period) && trolley.period > 0 ? trolley.period : 1;
  const trolleyZ = Math.sin((t / period) * Math.PI * 2) * amp;
  return { x, ropeLen, trolleyZ, phase: ph, low: drop > 0.5 };
}

// ---------- 派生布局纯函数(单一事实源 = CRANE;构建与守卫共用,node 可测) ----------
export function craneLayout(cfg = CRANE) {
  cfg = DEF(cfg);
  const t = cfg.track, rl = cfg.rail, gd = cfg.girder, eb = cfg.endbeam, wl = cfg.wheel, wa = cfg.wheelAssy;
  const cb = cfg.corbel, tg = cfg.trolleyGeom, hg = cfg.hoistGeom, sp = cfg.spreader, wk = cfg.walkway;
  const su = cfg.supply, st = cfg.stop, rc = cfg.railClip, gm = cfg.geom;
  const W = SITE.buildingWidth, bay = BUILDING.bay, colD = BUILDING.column.d;
  // —— 谷线钢柱 X 列(building.js addColumns 同式)——
  const colXs = [];
  for (let x = -W / 2 + bay; x <= W / 2 - bay + 1e-6; x += bay) colXs.push(+x.toFixed(6));
  const colFace = t.z + t.inset - colD / 2; // 谷线钢柱内面 |z|(19.75)
  // —— 轨顶与承轨梁(工字形:上下翼缘 + 腹板) ——
  const railTop = t.y + t.h + rl.h; // 10.09
  const webH = t.h - 2 * t.flangeT; // 0.34
  // —— 大车行走轮组件(局部原点 = 轨顶) ——
  const wheelCy = railTop + wl.r; // 10.19 行走轮心,轮底 = 轨顶
  const blockBottom = railTop + wa.blockClear; // 10.13 轴承箱底
  const blockCy = blockBottom + wa.blockH / 2; // 10.23
  const blockTop = blockBottom + wa.blockH; // 10.33 = 端梁底
  const endbeamBottom = blockTop, endbeamCy = endbeamBottom + eb.h / 2, endbeamTop = endbeamBottom + eb.h; // 10.33/10.51/10.69
  const girderBottom = endbeamTop, girderCy = girderBottom + gd.h / 2, girderTop = girderBottom + gd.h; // 10.69/11.00/11.31
  // 主梁端面 = 端梁内面(z = ±(track.z − endbeam.w/2) = ±18.95)
  const girderLen = 2 * (t.z - eb.w / 2); // 37.90
  const girderHalf = gd.gap / 2; // 0.90 双主梁心 x = ±0.90(内净 = gap − w = 1.46)
  const endbeamLen = gd.gap + 2 * gd.w; // 2.48
  const wheelZ = t.z; // 19.2 行走轮心 z
  const blockZOff = wl.w / 2 + wa.blockGap + wa.blockD / 2; // 0.05+0.01+0.06 = 0.12 轴承箱心 |z| 偏移
  const axleZ0 = blockZOff + wa.blockD / 2 - wa.axleEnd; // 0.38/2 = 0.19 → ax90 端头入箱 0.005
  // —— 主梁顶小车轨道(两端缩进 railInset) ——
  const trolleyRailTop = girderTop + gd.railH; // 11.36
  const trolleyRailLen = girderLen - 2 * gd.railInset; // 37.20
  // —— 小车(局部原点 = 小车架底 = 小车车轮心;相对 carriage 原点 railTop 的 y = trolleyBaseY − railTop)
  const trolleyBaseY = trolleyRailTop + tg.wheelR; // 11.42
  const trolleyFrameBottom = trolleyBaseY; // 11.42
  const trolleyFrameTop = trolleyFrameBottom + tg.frameH; // 11.66
  const hangerBottom = trolleyFrameBottom - tg.hangerH; // 11.32
  const baseBottom = hangerBottom - tg.baseT; // 11.28 葫芦底板底
  const reducerTop = baseBottom - tg.baseClear; // 11.25(减振垫 0.03)
  const reducerBottom = reducerTop - hg.reducerH; // 10.95
  // —— 葫芦(相对 carriage 局部 y:绳长 0 时 hoist 组 position.y = hoistBase) ——
  const hoistBase = gm.hoistBase; // −0.55 吊具组原点初始(局部)
  const ropeTop = gm.ropeTop; // −0.50 卷筒底切点 = 绳顶
  const hoistTop = gm.hoistTop; // 0.35 吊耳顶(吊具组局部)
  const drumCy = ropeTop + hg.drumR; // −0.39 卷筒心(r 0.11 底 = ropeTop 零间隙)
  const drumZ0 = hg.drumLen / 2 + hg.flangeT; // 0.25+0.02 = 0.27 端板心 |z|
  // —— 吊具(hoist 局部;原点 = 吊耳顶 hoistTop) ——
  const beamTopY = hoistTop - sp.lugH - sp.eqH - sp.swivelH; // 0.35−0.10−0.06−0.08 = 0.11
  const beamBottomY = beamTopY - sp.beamH; // −0.01
  const bossBottomY = beamBottomY - sp.bossH; // −0.11
  const cupHeight = sp.tiers.reduce((a, b) => a + b[2], 0); // 0.085
  const cupBottomY = bossBottomY - cupHeight; // −0.195
  // —— 检修走台(踏板顶 = 主梁底 + topInset;外缘贴承轨梁内侧面) ——
  const walkwayTop = girderBottom + wk.topInset; // 10.71
  const walkwayBottom = walkwayTop - wk.t; // 10.67
  const handrailTop = walkwayTop + wk.railH; // 11.71
  const walkwayLen = girderLen - 2 * wk.lenInset; // 37.50
  const supFaceZ = t.z - t.w / 2; // 18.95 承轨梁内侧面
  const walkwayCyZ = supFaceZ - wk.w / 2; // 18.675 踏板心
  // —— 安全滑触线(承轨梁内侧面) ——
  const supStripZ = supFaceZ - su.bracketD - su.stripW / 2; // 18.86 导体条心
  const supStripY = su.stripDy.map((dy) => railTop + dy); // 10.65/10.73/10.81
  const supBracketCy = railTop + su.bracketDy; // 10.74 支架心
  const supHeadCy = railTop + su.headDy; // 10.73 集电头心
  // —— 压板 / 走台支撑位 / 车挡 ——
  const clipXs = [];
  for (let x = -t.len / 2 + rc.step; x <= t.len / 2 - rc.step + 1e-6; x += rc.step) clipXs.push(+x.toFixed(6));
  const postXs = [];
  for (let x = -walkwayLen / 2 + wk.bracketEnd; x <= walkwayLen / 2 - wk.bracketEnd + 1e-6; x += wk.postStep) postXs.push(+x.toFixed(6));
  const supXs = [];
  for (let x = su.cx - su.len / 2 + su.bracketStep; x <= su.cx + su.len / 2 - su.bracketStep + 1e-6; x += su.bracketStep) supXs.push(+x.toFixed(6));
  const stopX = t.len / 2 - st.blockL / 2; // 车挡块心 x(承轨梁端头)
  // —— 牛腿(每根谷线钢柱):托板顶 = track.y(= 承轨梁底),外缘接柱内面 colFace ——
  const corbelTop = t.y; // 9.60
  const corbelCy = corbelTop - cb.h / 2; // 9.45
  const corbelBottom = corbelTop - cb.h; // 9.30
  const corbelZ = colFace - cb.proj / 2; // 19.25
  return {
    colXs, colD, colFace, railTop, webH,
    wheelCy, blockBottom, blockCy, blockTop, endbeamBottom, endbeamCy, endbeamTop,
    girderBottom, girderCy, girderTop, girderLen, girderHalf, endbeamLen, wheelZ, blockZOff, axleZ0,
    trolleyRailTop, trolleyRailLen, trolleyBaseY, trolleyFrameBottom, trolleyFrameTop,
    hangerBottom, baseBottom, reducerTop, reducerBottom, hoistBase, ropeTop, hoistTop, drumCy, drumZ0,
    beamTopY, beamBottomY, bossBottomY, cupHeight, cupBottomY,
    walkwayTop, walkwayBottom, handrailTop, walkwayLen, supFaceZ, walkwayCyZ,
    supStripZ, supStripY, supBracketCy, supHeadCy, clipXs, postXs, supXs, stopX,
    corbelTop, corbelCy, corbelBottom, corbelZ,
  };
}

// ---------- 标准网格工厂:强制命名 + 统一投射/接收阴影 + 共享几何缓存 ----------
// 所有构件几何经 curBox/curCyl 按参数缓存复用(同参数 = 同一 BufferGeometry 对象),
// 静态合批(auto-instance)即可将同名同几何件合并为 InstancedMesh;消除重复几何。
function mk(parent, name, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function curBox(w, h, d) {
  const k = `b:${w}|${h}|${d}`;
  if (!curBox._c.has(k)) curBox._c.set(k, new THREE.BoxGeometry(w, h, d));
  return curBox._c.get(k);
}
curBox._c = new Map();
// 圆柱:轴向 axis = x/y/z;rTop 省略时 = r
function curCyl(r, len, seg, axis, rTop) {
  const k = `c:${r}|${len}|${seg}|${axis}|${rTop === undefined ? r : rTop}`;
  if (!curCyl._c.has(k)) {
    const g = new THREE.CylinderGeometry(rTop === undefined ? r : rTop, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    else if (axis === 'z') g.rotateX(Math.PI / 2);
    curCyl._c.set(k, g);
  }
  return curCyl._c.get(k);
}
curCyl._c = new Map();

// ---------- 材质(去品牌化:橙黄安全色 + 深灰蓝,与厂房钢构同族) ----------
function createMaterials(cfg = CRANE) {
  cfg = DEF(cfg);
  const c = cfg.colors;
  return {
    girder: new THREE.MeshStandardMaterial({ color: c.girder, metalness: 0.6, roughness: 0.42 }),
    endbeam: new THREE.MeshStandardMaterial({ color: c.endbeam, metalness: 0.7, roughness: 0.38 }),
    rail: new THREE.MeshStandardMaterial({ color: c.rail, metalness: 0.8, roughness: 0.3 }),
    rope: new THREE.MeshStandardMaterial({ color: c.rope, metalness: 0.85, roughness: 0.35 }),
    hoist: new THREE.MeshStandardMaterial({ color: c.hoist, metalness: 0.6, roughness: 0.4 }),
    suction: new THREE.MeshStandardMaterial({ color: c.suction, metalness: 0.45, roughness: 0.5 }),
    pad: new THREE.MeshStandardMaterial({ color: c.pad, metalness: 0.05, roughness: 0.85 }),
    steel: new THREE.MeshStandardMaterial({ color: c.steel, metalness: 0.75, roughness: 0.36 }),
    walkway: new THREE.MeshStandardMaterial({ color: c.walkway, metalness: 0.55, roughness: 0.5 }),
    beacon: new THREE.MeshStandardMaterial({ color: c.beacon, emissive: c.beacon, emissiveIntensity: 0.9, roughness: 0.35 }),
    dial: new THREE.MeshStandardMaterial({ color: c.dial, metalness: 0.3, roughness: 0.45 }),
  };
}

// ============================================================================
// 构建分件(局部坐标:大车原点 = 轨顶 railTop;世界 y = railTop + 局部 y)
// ============================================================================
// ---------- ① 牛腿承轨层(静态根组:牛腿/承轨梁/钢轨/压板/车挡/走台/滑触线) ----------
function addTrack(scene, mats, cfg, L) {
  const t = cfg.track, cb = cfg.corbel, rl = cfg.rail, rc = cfg.railClip, st = cfg.stop, wk = cfg.walkway, su = cfg.supply;
  const g = new THREE.Group();
  g.name = '行车承轨梁轨道';
  const zcSign = [-1, 1];
  // —— 牛腿(每根谷线钢柱:托板 + 腹板 + 下翼缘 + 加劲肋) ——
  // 托板 w(X)×h×proj(Z) 顶 = track.y;腹板在托板之下贴柱内面(webT 厚,高 webH);下翼缘
  // 在腹板底外伸 bottomOut;加劲肋(底缘小竖板)同腹板下缘。
  for (const s of zcSign) {
    for (const x of L.colXs) {
      mk(g, '行车牛腿', curBox(cb.w, cb.h, cb.proj), mats.endbeam, x, L.corbelCy, s * L.corbelZ);
      mk(g, '行车牛腿腹板', curBox(cb.w - 0.12, cb.webH, cb.webT), mats.endbeam, x, L.corbelBottom - cb.webH / 2, s * (L.colFace - cb.webT / 2));
      mk(g, '行车牛腿下翼缘', curBox(cb.w - 0.12, cb.bottomT, cb.webT + cb.bottomOut), mats.endbeam, x, L.corbelBottom - cb.webH - cb.bottomT / 2, s * (L.colFace - (cb.webT + cb.bottomOut) / 2));
      // 加劲肋(柱内面侧,腹板中部一道竖肋;沿 Z 贴腹板外侧面)
      mk(g, '行车牛腿加劲肋', curBox(cb.webT, cb.webH, 0.04), mats.endbeam, x, L.corbelBottom - cb.webH / 2, s * (L.colFace - cb.webT - 0.02));
    }
    // —— 工字形承轨梁:上翼缘(顶面)+ 腹板 + 下翼缘(底面),沿 X 通长 ——
    const bend = s * t.z;
    // 工字形三段:上翼缘(名「行车承轨梁」,守卫精确计数 = 2/两侧)+ 腹板 + 下翼缘
    mk(g, '行车承轨梁', curBox(t.len, t.flangeT, t.w), mats.endbeam, 0, t.y + t.h - t.flangeT / 2, bend);
    mk(g, '承轨梁腹板', curBox(t.len, L.webH, t.webT), mats.endbeam, 0, t.y + t.h / 2, bend);
    mk(g, '承轨梁下翼缘', curBox(t.len, t.flangeT, t.w), mats.endbeam, 0, t.y + t.flangeT / 2, bend);
    // —— 轨道钢轨(轨头扁条,坐承轨梁顶面) ——
    mk(g, '轨道钢轨', curBox(t.len, rl.h, rl.w), mats.rail, 0, L.railTop - rl.h / 2, bend);
    // —— 轨道压板 + 压板螺栓(钢轨两侧交替,顺 X 按 step 均布) ——
    L.clipXs.forEach((x, i) => {
      const side = i % 2 === 0 ? 1 : -1; // 左右交替
      const cz = bend + side * (rl.w / 2 + rc.d / 2);
      mk(g, '轨道压板', curBox(rc.len, rc.h, rc.d), mats.steel, x, L.railTop - rl.h + rc.h / 2 - 0.005, cz);
      mk(g, '轨道压板螺栓', curCyl(rc.boltR, rc.boltH, 6, 'y'), mats.steel, x, L.railTop - rl.h + rc.h + rc.boltH / 2 - 0.005, cz);
    });
    // —— 车挡(承轨梁两端)+ 缓冲垫(朝向大车走行侧) ——
    for (const sx of [-1, 1]) {
      mk(g, '行车车挡', curBox(st.blockL, st.blockH, st.blockW), mats.girder, sx * L.stopX, L.railTop - st.blockH / 2 + rl.h, bend);
      mk(g, '车挡缓冲垫', curBox(st.padT, st.padH, st.padW), mats.pad, sx * (L.stopX - sx * (st.blockL / 2 + st.padT / 2)), L.railTop - rl.h, bend);
    }
    // —— 检修走台(承轨梁内侧面):踏板 + 托架 + 立柱 + 扶手 + 中横杆 + 踢脚板 ——
    mk(g, '检修走台踏板', curBox(L.walkwayLen, wk.t, wk.w), mats.walkway, 0, L.walkwayTop - wk.t / 2, s * L.walkwayCyZ);
    mk(g, '走台踢脚板', curBox(L.walkwayLen, wk.toeH, wk.toeT), mats.walkway, 0, L.walkwayTop + wk.toeH / 2, s * (L.walkwayCyZ - wk.w / 2 + wk.toeT / 2));
    // 扶手(沿 X 通长,顶 = handrailTop)+ 中横杆(railH/2 处)
    mk(g, '走台扶手', curBox(L.walkwayLen, wk.railT, wk.railT), mats.walkway, 0, L.handrailTop - wk.railT / 2, s * (L.walkwayCyZ - wk.w / 2 + wk.postW / 2));
    mk(g, '走台中横杆', curBox(L.walkwayLen, wk.midT, wk.midT), mats.walkway, 0, L.walkwayTop + wk.midDy, s * (L.walkwayCyZ - wk.w / 2 + wk.postW / 2));
    for (const x of L.postXs) {
      // 立柱(postW 方,踏板顶 → 扶手底)
      mk(g, '走台立柱', curBox(wk.postW, wk.railH - wk.railT, wk.postW), mats.walkway, x, L.walkwayTop + (wk.railH - wk.railT) / 2, s * (L.walkwayCyZ - wk.w / 2 + wk.postW / 2));
      // 托架(踏板下,贴主梁侧下方三角支撑简化:水平托臂 + 竖肋)
      mk(g, '走台托架', curBox(wk.bracketT, wk.bracketH, wk.w * 0.8), mats.walkway, x, L.walkwayBottom - wk.bracketH / 2, s * (L.walkwayCyZ - wk.w * 0.1));
    }
    // —— 安全滑触线(承轨梁内侧面):支架 + 绝缘子 + 三相导体条 + 集电臂/集电头 ——
    for (const x of L.supXs) {
      mk(g, '滑触线支架', curBox(su.bracketW, su.bracketH, su.bracketD), mats.steel, x, L.supBracketCy, s * (L.supFaceZ - su.bracketD / 2));
    }
    for (let k = 0; k < L.supStripY.length; k++) {
      mk(g, '滑触线导体条', curBox(su.len, su.stripH, su.stripW), mats.hoist, su.cx, L.supStripY[k], s * L.supStripZ);
    }
  }
  scene.add(g);
  return g;
}

// ---------- ② 小车 + 电动葫芦 + 绳索 + 吊具(挂在 carriage 下) ----------
// 坐标:carriage 局部原点 = 轨顶;小车组局部原点 = 小车架底(相对 carriage y = trolleyBaseY − railTop = 1.33);
//   hoist 组局部原点 = 吊具组原点(吊耳顶在组内 y = hoistTop 0.35);
//   main.js 驱动(相对 carriage y):hoist.position.y(小车局部)= (ropeTop − ropeLen − hoistTop) − (trolleyBaseY − railTop),
//   绳顶 = ropeTop 固定、绳长 = ropeLen、绳底 = 吊耳顶(零间隙);
//   卷筒/电机/减速器/制动器以"carriage 局部 y"(世界 − railTop)"表达 ⇒ 小车局部 = 值 − 小车组 y。
function addTrolley(carriage, mats, cfg, L) {
  const t = cfg.track, gd = cfg.girder, eb = cfg.endbeam;
  const tg = cfg.trolleyGeom, hg = cfg.hoistGeom, sp = cfg.spreader, su = cfg.supply;
  const tRel = L.trolleyBaseY - L.railTop; // 1.33 小车组相对 carriage 的 y(局部原点 = 车架底)
  const fx = gd.gap / 2; // 0.90 双主梁心
  const trolley = new THREE.Group();
  trolley.name = '行车小车';
  trolley.position.y = tRel;
  carriage.add(trolley);
  // —— 小车架:纵梁 ×2(沿 Z,骑双主梁上方)+ 横梁 ×2(沿 X) ——
  // 车架底 = 小车局部 0 = 小车车轮心;纵梁心 y = frameH/2(0.12)
  for (const sx of [-1, 1]) {
    mk(trolley, '小车架纵梁', curBox(tg.frameT, tg.frameH, tg.frameLen), mats.endbeam, sx * fx, tg.frameH / 2, 0);
  }
  for (const sz of [-1, 1]) {
    mk(trolley, '小车架横梁', curBox(gd.gap + gd.w * 0.4, tg.crossH, tg.crossT), mats.endbeam, 0, tg.frameH / 2, sz * tg.crossZ);
  }
  // —— 小车车轮 ×4(骑主梁顶小车轨道:轮轴沿 X,轮心 y = 0 → 轮底 = trolleyRailTop)——
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wx = sx * fx, wz = sz * tg.wheelBase;
      mk(trolley, '小车车轮', curCyl(tg.wheelR, tg.wheelW, 12, 'x'), mats.rail, wx, 0, wz);
      mk(trolley, '小车车轮缘', curCyl(tg.flangeR, tg.flangeT, 12, 'x'), mats.rail, wx + sx * (tg.wheelW / 2 + tg.flangeT / 2), 0, wz);
      mk(trolley, '小车车轮轴', curCyl(tg.axleR, tg.axleLen, 8, 'x'), mats.steel, wx, 0, wz);
    }
  }
  // —— 吊挂梁 ×2(沿 Z,顶 = 车架底,底 = 11.32)+ 葫芦底板(横跨两吊挂梁底) ——
  const hangerCy = -(tg.hangerH / 2); // −0.05(顶 0 → 底 −0.10)
  for (const sx of [-1, 1]) {
    mk(trolley, '小车吊挂梁', curBox(tg.hangerT, tg.hangerH, tg.hangerZ), mats.endbeam, sx * fx, hangerCy, 0);
  }
  mk(trolley, '葫芦底板', curBox(gd.gap + gd.w * 0.4, tg.baseT, tg.baseD), mats.endbeam, 0, -(tg.hangerH + tg.baseT / 2), 0);
  // —— 电动葫芦本体(挂在小车下方,y 全部用「小车局部」:轨顶 = −tRel)——
  // 底板底 = −(hangerH + baseT) = −0.14 → 减振垫(gap baseClear 0.03)→ 减速器(高 0.30)
  const baseBot = -(tg.hangerH + tg.baseT);
  mk(trolley, '葫芦减振垫', curBox(hg.reducerW * 0.9, tg.baseClear, hg.reducerD * 0.9), mats.pad, 0, baseBot - tg.baseClear / 2, 0);
  const redCy = baseBot - tg.baseClear - hg.reducerH / 2; // −0.32 → 世界 11.10
  mk(trolley, '葫芦减速器', curBox(hg.reducerW, hg.reducerH, hg.reducerD), mats.hoist, 0, redCy, 0);
  // 卷筒:轴向 Z(双绳 x=±ropeX 落在卷筒圆周上);心 y = ropeTop + drumR = −0.39(carriage 局部)→ 小车局部 −1.72
  const drumCyT = L.ropeTop + hg.drumR - tRel;
  mk(trolley, '葫芦卷筒', curCyl(hg.drumR, hg.drumLen, 12, 'z'), mats.hoist, 0, drumCyT, 0);
  mk(trolley, '葫芦卷筒端板', curCyl(hg.flangeR, hg.flangeT, 12, 'z'), mats.endbeam, 0, drumCyT, -(hg.drumLen / 2 + hg.flangeT / 2));
  mk(trolley, '葫芦卷筒端板', curCyl(hg.flangeR, hg.flangeT, 12, 'z'), mats.endbeam, 0, drumCyT, hg.drumLen / 2 + hg.flangeT / 2);
  // 制动轮(南侧端板外)+ 轮毂 + 制动器
  const brakeZ = hg.drumLen / 2 + hg.flangeT + hg.brakeT / 2;
  mk(trolley, '葫芦制动轮', curCyl(hg.brakeR, hg.brakeT, 12, 'z'), mats.steel, 0, drumCyT, brakeZ);
  mk(trolley, '葫芦制动轮毂', curCyl(hg.hubR, hg.hubLen, 8, 'z'), mats.steel, 0, drumCyT, brakeZ + hg.brakeT / 2 + hg.hubLen / 2);
  mk(trolley, '葫芦制动器', curBox(hg.caliperW, hg.caliperH, hg.caliperD), mats.endbeam, hg.caliperD / 2 + 0.06, drumCyT, brakeZ);
  // 电机(北侧端板外,轴向 Z;轴心高于卷筒心 0.07,配置注释 motorCy −0.32 相对轨顶)
  const motorCyT = L.ropeTop + hg.drumR + 0.07 - tRel;
  const motorZ = -(hg.drumLen / 2 + hg.flangeT + hg.motorLen / 2 + 0.01);
  mk(trolley, '葫芦电机', curCyl(hg.motorR, hg.motorLen, 12, 'z'), mats.hoist, 0, motorCyT, motorZ);
  mk(trolley, '葫芦接线盒', curBox(hg.termW, hg.termH, hg.termD), mats.endbeam, 0, motorCyT + hg.motorR + hg.termH / 2, motorZ);
  // —— 钢丝绳 ×2(单位高圆柱,轴向 Y;挂在 carriage 下,carriage 局部:顶 = ropeTop,底 = ropeTop − len)——
  // main.js 契约:rope.position.y = ropeTop − len/2、scale.y = len(len = ropeLen,顶固定卷筒底切点、底 = 吊耳顶)
  const ropeGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 6);
  const mkRope = (rx, nm) => {
    const r = mk(carriage, nm, ropeGeo, mats.rope, rx, L.ropeTop - 0.5, 0);
    r.scale.y = 1;
    return r;
  };
  const ropeL = mkRope(-cfg.geom.ropeX, '钢丝绳-左');
  const ropeR = mkRope(cfg.geom.ropeX, '钢丝绳-右');

  // —— 真空吸盘吊具(hoist 组局部原点 = 吊具组原点;吊耳顶在组内 y = hoistTop 0.35) ——
  // main.js 契约:hoist.position.y(小车局部)= (ropeTop − ropeLen − hoistTop) − tRel,使吊耳顶(carriage 局部)
  //   = ropeTop − ropeLen = 绳底 ⇒ 组内 y 坐标直接按「吊耳顶 = hoistTop」表达
  //   (chain 自上而下:cups 底 = hoistTop − 0.545 = −0.195)
  const hoist = new THREE.Group();
  hoist.name = '真空吸盘吊具';
  hoist.position.y = L.hoistBase;
  trolley.add(hoist);
  // 吊耳 ×2(顶 = hoistTop;x = ±ropeX,双绳正对吊耳)
  for (const sx of [-1, 1]) {
    mk(hoist, '吊具吊耳', curBox(sp.lugW, sp.lugH, sp.lugD), mats.suction, sx * cfg.geom.ropeX, L.hoistTop - sp.lugH / 2, 0);
  }
  // 平衡梁(沿 X,顶 = 吊耳底)
  const eqTop = L.hoistTop - sp.lugH;
  mk(hoist, '吊具平衡梁', curBox(sp.eqLen, sp.eqH, sp.eqD), mats.suction, 0, eqTop - sp.eqH / 2, 0);
  // 回转吊轴(r swivelR × swivelH,轴向 Y,顶 = 平衡梁底)
  const swTop = eqTop - sp.eqH;
  mk(hoist, '吊具回转吊轴', curCyl(sp.swivelR, sp.swivelH, 10, 'y'), mats.steel, 0, swTop - sp.swivelH / 2, 0);
  // 吸盘横担(沿 X,顶 = 回转吊轴底 = beamTopY 0.11;底 = −0.01)
  const beamCy = L.beamTopY - sp.beamH / 2;
  mk(hoist, '吸盘横担', curBox(sp.beamLen, sp.beamH, sp.beamD), mats.suction, 0, beamCy, 0);
  // 吸盘阵列 ×4(横担下:x = ±cupOffsets;座 bossR×bossH 底 −0.11;三级波纹吸盘总高 0.085 底 −0.195)
  const n = cfg.geom.suctionN || 4;
  const offs = [];
  for (const o of sp.cupOffsets) offs.push(-o, o);
  for (let i = 0; i < Math.min(n, offs.length); i++) {
    const px = offs[i];
    mk(hoist, '吸盘座', curCyl(sp.bossR, sp.bossH, 10, 'y'), mats.suction, px, L.beamBottomY - sp.bossH / 2, 0);
    let ty = L.bossBottomY;
    sp.tiers.forEach((tier, k) => {
      const [rt, rb, h] = tier;
      mk(hoist, `吸盘波纹-${k + 1}`, curCyl(rb, h, 14, 'y', rt), mats.pad, px, ty - h / 2, 0);
      ty -= h;
    });
  }
  // 真空泵箱(横担后侧 z:箱心 = beamD/2 + pumpD/2,贴横担背面零间隙;箱高 pumpH)
  const pumpCy = beamCy + 0.0;
  const pumpZ = sp.beamD / 2 + sp.pumpD / 2;
  mk(hoist, '真空泵箱', curBox(sp.pumpW, sp.pumpH, sp.pumpD), mats.hoist, sp.pumpX, pumpCy, pumpZ);
  // 声光报警灯(泵箱顶):底座 + 灯罩(琥珀自发光)+ 灯帽
  const bx = sp.pumpX, by = pumpCy + sp.pumpH / 2;
  mk(hoist, '报警灯底座', curCyl(sp.beaconBaseR, sp.beaconBaseH, 10, 'y'), mats.steel, bx, by + sp.beaconBaseH / 2, pumpZ);
  mk(hoist, '报警灯罩', curCyl(sp.beaconR, sp.beaconH, 10, 'y'), mats.beacon, bx, by + sp.beaconBaseH + sp.beaconH / 2, pumpZ);
  mk(hoist, '报警灯帽', curCyl(sp.beaconCapR, sp.beaconCapH, 10, 'y'), mats.steel, bx, by + sp.beaconBaseH + sp.beaconH + sp.beaconCapH / 2, pumpZ);
  // 真空表(横担前侧,轴向 Z 小圆盘)
  mk(hoist, '真空表', curCyl(sp.gaugeR, sp.gaugeT, 12, 'z'), mats.dial, sp.gaugeX, beamCy, -(sp.beamD / 2 + sp.gaugeT / 2));
  // 铭牌(横担前侧薄片,贴横担面)
  mk(hoist, '设备铭牌', curBox(sp.plateW, sp.plateH, sp.plateT), mats.steel, 0, beamCy, -(sp.beamD / 2 + sp.plateT / 2));
  return { trolley, hoist, ropeL, ropeR };
}

// ---------- ③ 大车桥架(双主梁 + 端梁×2 + 行走轮×4 + 小车葫芦绳索吊具) ----------
// S4 · L2 ②:主梁单 → 双(双梁行车)。两主梁沿 X 平行、间距 gap,端梁×2 连接,
//   行走轮×4 位于四角骑双轨(z=±track.z);小车跨双梁顶微动。
// 返回 { carriage, trolley, hoist, ropeL, ropeR } 关节:
//   carriage 整体沿 X 移动(大车行走);trolley 沿主梁 Z 微动;hoist 沿 Y 升降(绳长);
//   ropeL/ropeR 钢丝绳(scale.y + position.y 由 main.js 按绳长同步,顶固定底随吊具)。
function buildCarriage(scene, mats, cfg, L) {
  const t = cfg.track, gd = cfg.girder, eb = cfg.endbeam, wl = cfg.wheel, wa = cfg.wheelAssy, su = cfg.supply;
  const g = new THREE.Group();
  g.name = '行车大车桥架';
  g.position.y = L.railTop; // 桥架局部原点 = 轨顶(世界 y = railTop = 10.09)
  // —— 行走轮组件(四角:x = ±girderHalf,轮心 z = ±track.z) ——
  // 轮轴沿 Z(cylZ):踏面宽 wheel.w;轮缘在踏面两侧沿 Z;轴承箱 ×2 分居轮两侧;
  // 轮轴贯穿两箱(端头入箱 axleEnd);端盖贴箱外面。
  for (const s of [-1, 1]) {
    for (const cx of [-1, 1]) {
      const wx = cx * L.girderHalf, wz = s * L.wheelZ;
      mk(g, '行走轮', curCyl(wl.r, wl.w, 14, 'z'), mats.rail, wx, L.wheelCy - L.railTop, wz);
      mk(g, '行走轮缘', curCyl(wa.flangeR, wa.flangeT, 14, 'z'), mats.rail, wx, L.wheelCy - L.railTop, wz + wl.w / 2 + wa.flangeT / 2);
      mk(g, '行走轮缘', curCyl(wa.flangeR, wa.flangeT, 14, 'z'), mats.rail, wx, L.wheelCy - L.railTop, wz - wl.w / 2 - wa.flangeT / 2);
      mk(g, '行走轮轴承箱', curBox(wa.blockW, wa.blockH, wa.blockD), mats.endbeam, wx, L.blockCy - L.railTop, wz + L.blockZOff);
      mk(g, '行走轮轴承箱', curBox(wa.blockW, wa.blockH, wa.blockD), mats.endbeam, wx, L.blockCy - L.railTop, wz - L.blockZOff);
      mk(g, '行走轮轴', curCyl(wa.axleR, wa.axleLen, 10, 'z'), mats.steel, wx, L.wheelCy - L.railTop, wz);
      mk(g, '行走轮端盖', curCyl(wa.capR, wa.capT, 10, 'z'), mats.steel, wx, L.wheelCy - L.railTop, wz + L.axleZ0 + wa.capT / 2);
      mk(g, '行走轮端盖', curCyl(wa.capR, wa.capT, 10, 'z'), mats.steel, wx, L.wheelCy - L.railTop, wz - L.axleZ0 - wa.capT / 2);
      // 轴承箱吊挂板(端梁底 → 轴承箱顶,把轮组挂在端梁下)
      mk(g, '轴承箱吊板', curBox(wa.blockW * 0.6, eb.h, 0.04), mats.endbeam, wx, L.endbeamCy - L.railTop, wz + L.blockZOff);
      mk(g, '轴承箱吊板', curBox(wa.blockW * 0.6, eb.h, 0.04), mats.endbeam, wx, L.endbeamCy - L.railTop, wz - L.blockZOff);
    }
  }
  // —— 双主梁(沿 Z 跨两轨,端面 = 端梁内面 ±18.95)+ 主梁顶小车轨道(两端缩进) ——
  for (const sx of [-1, 1]) {
    mk(g, '主梁', curBox(gd.w, gd.h, L.girderLen), mats.girder, sx * L.girderHalf, L.girderCy - L.railTop, 0);
    mk(g, '小车轨道', curBox(gd.railW, gd.railH, L.trolleyRailLen), mats.rail, sx * L.girderHalf, L.girderTop + gd.railH / 2 - L.railTop, 0);
  }
  // —— 端梁 ×2(沿 X 跨双主梁,心 z = ±track.z)+ 两端聚氨酯缓冲器(底座 + 缓冲头) ——
  for (const s of [-1, 1]) {
    mk(g, '端梁', curBox(L.endbeamLen, eb.h, eb.w), mats.endbeam, 0, L.endbeamCy - L.railTop, s * t.z);
    for (const sx of [-1, 1]) {
      mk(g, '端梁缓冲器底座', curBox(eb.bufBaseH, eb.bufBaseH, eb.bufBaseH), mats.endbeam, sx * (L.endbeamLen / 2 + eb.bufBaseT / 2), L.endbeamCy - L.railTop, s * t.z);
      mk(g, '端梁缓冲器', curCyl(eb.bufR, eb.bufLen, 10, 'x'), mats.pad, sx * (L.endbeamLen / 2 + eb.bufBaseT + eb.bufLen / 2), L.endbeamCy - L.railTop, s * t.z);
    }
    // 集电臂 + 集电头(端梁心 z = ±19.2,内侧面 18.95 → 集电臂沿 Z 伸到导体条 z 18.86,集电头骑条)
    const headZ = s * (L.supStripZ + 0.0);
    mk(g, '滑触线集电臂', curBox(su.armW, su.armH, su.armX), mats.steel, 0, L.supHeadCy - L.railTop - su.armDy, s * (L.supFaceZ - su.armX / 2 + 0.0));
    mk(g, '滑触线集电头', curBox(su.headW, su.headH, su.headT), mats.steel, 0, L.supHeadCy - L.railTop, headZ);
  }
  const j = addTrolley(g, mats, cfg, L);
  scene.add(g);
  return { carriage: g, trolley: j.trolley, hoist: j.hoist, ropeL: j.ropeL, ropeR: j.ropeR };
}

// ---------- 入口:构建桥式起重机 ----------
// 返回 { root, joints }:root = 承轨梁轨道组(静态);joints = 大车/小车/吊具/绳索
// 关节,供 main.js crane.setIdle 按 craneCycle 相位驱动(走 Equipment 时钟体系)。
export function createOverheadCrane(scene, cfg = CRANE) {
  cfg = DEF(cfg);
  const L = craneLayout(cfg);
  const mats = createMaterials(cfg);
  const trackRoot = addTrack(scene, mats, cfg, L); // 承轨梁轨道组 = 行车场景根组(静态)
  const j = buildCarriage(scene, mats, cfg, L);
  return { root: trackRoot, joints: j };
}
