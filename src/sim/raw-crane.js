// 原片包吊运行车(U-19-D 阶段二)· 纯逻辑事实源
// ---------------------------------------------------------------------------
// 定位:原片库「整包吊运」的节拍与净空判据都在这里,零 THREE 零 DOM,node 直测。
// 为什么需要(以代码为证,不采信文档):
//   U-19-D 阶段一补了先进先出标识与待检/破损分区,但**原片包怎么离开 A 型架**这一环仍缺:
//   全厂唯一的行车是 T-094 桥式起重机(承轨梁 z=±19.2、大车行程 x∈[-46,34]),
//   而原片堆场在 z∈[-37,-23] —— 几何上够不到(跨度 38.4m 之外),吊包只能"凭空消失"。
//
// 形态与改判(相对 BACKLOG 记的「门式起重机」,见 docs/authenticity-params.md §44):
//   门式起重机的两条地轨必须落在架区外侧。本库 8m×14m 空地被 2 座 3.8m 长 A 型架
//   (沿 X 占 7.73m/8m)与待检区、破损区占满,地轨无处落;立柱还会扫过取片车往返行程
//   (车体 x 局部 +1.85..+3.76、z 局部 -6.35..-1.65)。改判**悬挂式单梁起重机**:
//   两条运行轨道梁吊在屋架下弦(y=12.0)上,y≈9.6,不占地面、不与任何地面设施干涉。
//
// 物理模型(唯一事实源):行车把「吊运单元」的**底边中点 + 倾角**作为主运动量 ——
//   包在架上、架上周转架时是倾斜的(12.9° / 8°),带载走行时必须竖直并抬到
//   `carryBottom`(越过规格标签牌顶 3.12)。起重机各关节(大车 X / 小车 Z / 吊钩 Y)
//   由该主运动量**反解**,而不是各自拍脑袋插值 —— 这样"落包落不准"在数学上就无处可藏。
//
// 坑(本项目踩过的):
//   · 段时长必须由「距离 / 速度」派生,不能给拍脑袋的百分比 —— 否则判据里的速度断言
//     只是复述百分比,对"速度超限"零敏感;
//   · 周期首尾必须逐位闭合(末段是"空钩升到走行高度"而不是"抬 0.4m"),否则循环处
//     吊钩会瞬移 4m;
//   · 变异体要喂同一套 `craneVerdict`:走行高度压到 2.0 / 试吊 0 / 速度 ×3 / 落包偏 50mm。
import { RAWYARD } from '../config/factory-layout.js';

const num = (v, d) => (Number.isFinite(v) ? v : d);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------- 规格派生(唯一的"从配置到几何"入口) ----------
// 单包尺寸/质量、吊具-包的相对偏置、小车标高全部由 RAWYARD 派生,避免第二套事实源。
export function craneSpec(yard = RAWYARD) {
  const c = (yard && yard.crane) || {};
  const S = (yard && yard.stack) || {};
  const n = num(S.n, 15);
  const t = num(S.t, 0.008);
  const padT = num(S.padT, 0.004);
  const packH = num(S.h, 2.44);
  const packW = num(S.w, 3.66);
  const packT = Math.max((n - 1) * (t + padT) + t, t); // 一包厚度(片数 × 节距 + 首片厚)
  const sp = c.spreader || {};
  const drop = num(sp.drop, 0.43); // 吊点 → 吸盘横担中心
  const spH = num(sp.h, 0.16);
  const cupLip = num(sp.cupLip, 0.16); // 吸盘唇口到横担中线的 Z 偏置(包面贴合位置)
  // 吊运单元原点(包底边中点)相对吊点的偏置(局部坐标:y 向下为负,z 向包面侧为负)
  // 注意:堆垛原点在**包底**(createGlassStack 的片体 y = h/2),不是几何中心。
  const topGap = num(sp.topGap, 0.1); // 包顶面与横担底的净距(须让开顶面上的入库序号牌 +0.04)
  const packOriginY = -(drop + spH / 2 + topGap + packH);
  const packOriginZ = -(cupLip + packT / 2);
  const railY = num(c.railY, 9.9);
  const truckH = num(c.truckH, 0.28);
  const bridgeH = num(c.bridgeH, 0.42);
  const trolleyH = num(c.trolleyH, 0.3);
  const trolleyY = railY - num(c.railH, 0.32) - truckH - bridgeH - trolleyH; // 吊点标高(轨道下挂)
  const stand = c.stand || {};
  return {
    packW, packH, packT, sheets: n,
    packMassKg: n * packW * packH * t * 2500, // 玻璃 2500 kg/m³
    drop, spH, cupLip, topGap,
    packOriginY, packOriginZ,
    railY, railH: num(c.railH, 0.32), railW: num(c.railW, 0.22),
    railZ: c.railZ || [-2.6, 2.6],
    railX: c.railX || [-4, 5],
    hanger: c.hanger || { x: [-3, 5], w: 0.09, chordY: 12 },
    truckH, bridgeH, bridgeW: num(c.bridgeW, 0.26), trolleyH, trolleyY,
    travelSpeed: num(c.travelSpeed, 2.2),
    trolleySpeed: num(c.trolleySpeed, 1.6),
    hoistSpeed: num(c.hoistSpeed, 1.2),
    travelX: c.travelX || [
      Math.min(num(stand.x, 1.9), -2.1) - 0.2,
      Math.max(num(stand.x, 1.9), -2.1) + 0.2,
    ],
    carryBottom: num(c.carryBottom, 3.3),
    trial: num(c.trial, 0.3),
    ratedKg: num(c.ratedKg, 5000),
    ropeMin: num(c.ropeMin, 1.9),
    ropeMax: num(c.ropeMax, 7.2),
    stand: {
      x: num(stand.x, 1.9), z: num(stand.z, 1.45), lean: num(stand.lean, 0.14),
      sleepTop: num(stand.sleepTop, 0.1), w: num(stand.w, 3.9), d: num(stand.d, 0.9),
      postH: num(stand.postH, 2.55), postW: num(stand.postW, 0.09), stopH: num(stand.stopH, 0.18),
    },
    spreader: { len: num(sp.len, 3.86), h: spH, w: num(sp.w, 0.12), cups: num(sp.cups, 8), cupR: num(sp.cupR, 0.075), topGap },
  };
}

// ---------- 位姿 → 关节(反解) ----------
// pose = { x, z, yBottom, tilt }:吊运单元的**底边中点**(x,z)与标高 + 绕 X 倾角。
// 单元原点就在包底边中点(createGlassStack 的片体 y=h/2),因此吊点 = 原点 − R_x(tilt)·偏置,
// 没有"H/2 修正"这一类容易写反的项(包的倾角转动本来就绕底边,不是绕重心)。
export function hookFromPose(spec, pose) {
  const cos = Math.cos(pose.tilt);
  const sin = Math.sin(pose.tilt);
  const ry = spec.packOriginY * cos - spec.packOriginZ * sin;
  const rz = spec.packOriginY * sin + spec.packOriginZ * cos;
  return { x: pose.x, y: pose.yBottom - ry, z: pose.z - rz };
}

// ---------- 节拍编排:6 段 × 2 腿 ----------
// 每腿:下降贴合 → 试吊 → 提升到走行高度 → 带载走行 → 下降落包 → 空钩升到走行高度。
// 段时长一律由「距离 / 速度」派生(见文件头坑①);末段回到走行高度 ⇒ 周期首尾逐位闭合。
export function buildPlan(spec, src, dst) {
  const carryPose = (x, z) => ({ x, z, yBottom: spec.carryBottom, tilt: 0 });
  const leg = (from, to, t0, legIdx) => {
    const p0 = carryPose(from.x, from.z);
    const segs = [];
    let t = t0;
    const push = (kind, dur, a, b, loaded) => {
      segs.push({ kind, leg: legIdx, t0: t, t1: t + dur, from: a, to: b, loaded, dst: kind === 'lower' ? to : null });
      t += dur;
    };
    // ① 下降贴合(空钩):吊具降到包面贴合位,倾角同时摆到该包的靠放角
    push('descend', Math.abs(hookFromPose(spec, p0).y - hookFromPose(spec, from).y) / spec.hoistSpeed,
      p0, { ...from }, false);
    // ② 试吊(GB/T 6067.1:吊离支承面 200~300mm 停车检查,慢速)
    const trialPose = { ...from, yBottom: from.yBottom + spec.trial, tilt: 0 };
    const h0 = hookFromPose(spec, from);
    const h1 = hookFromPose(spec, trialPose);
    push('trial', Math.abs(h0.y - h1.y) / (spec.hoistSpeed * 0.5), from, trialPose, true);
    // ③ 提升到走行高度
    const p1 = carryPose(from.x, from.z);
    push('lift', Math.abs(h1.y - hookFromPose(spec, p1).y) / spec.hoistSpeed, trialPose, p1, true);
    // ④ 带载走行(大车 X + 小车 Z 联动,时长取两者较大)
    const p2 = carryPose(to.x, to.z);
    push('traverse', Math.max(
      Math.abs(to.x - from.x) / spec.travelSpeed,
      Math.abs(to.z - from.z) / spec.trolleySpeed,
    ), p1, p2, true);
    // ⑤ 下降落包(倾角摆到落点的靠放角)
    push('lower', Math.abs(hookFromPose(spec, p2).y - hookFromPose(spec, to).y) / spec.hoistSpeed,
      p2, { ...to }, true);
    // ⑥ 空钩升到走行高度(周期闭合:回到 carryPose,而不是"抬 0.45m")
    const p3 = carryPose(to.x, to.z);
    push('release', Math.abs(hookFromPose(spec, to).y - hookFromPose(spec, p3).y) / spec.hoistSpeed,
      to, p3, false);
    return segs;
  };
  const a = leg(src, dst, 0, 0); // 架 → 周转架
  const b = leg(dst, src, a[a.length - 1].t1, 1); // 周转架 → 架
  const segments = [...a, ...b];
  return {
    src, dst, segments, period: segments[segments.length - 1].t1,
    spec, trolleyY: spec.trolleyY,
  };
}

// ---------- 相位 → 状态 ----------
// 返回主运动量(pose)+ 反解出的关节(bridgeX/trolleyZ/hookY)+ 载荷标志。
// t 可负 / 可为 NaN:取模保护,恒返回有限值(防 NaN 扩散到场景)。
export function craneCycle(t, plan) {
  const P = plan.period;
  const tt = Number.isFinite(t) ? ((t % P) + P) % P : 0;
  const segs = plan.segments;
  let seg = segs[segs.length - 1];
  for (let i = 0; i < segs.length; i += 1) {
    if (tt < segs[i].t1 || i === segs.length - 1) { seg = segs[i]; break; }
  }
  const span = Math.max(seg.t1 - seg.t0, 1e-9);
  const u = clamp01((tt - seg.t0) / span);
  const pose = {
    x: seg.from.x + (seg.to.x - seg.from.x) * u,
    z: seg.from.z + (seg.to.z - seg.from.z) * u,
    yBottom: seg.from.yBottom + (seg.to.yBottom - seg.from.yBottom) * u,
    tilt: seg.from.tilt + (seg.to.tilt - seg.from.tilt) * u,
  };
  const hook = hookFromPose(plan.spec, pose);
  return {
    t: tt, phase: tt / P, kind: seg.kind, leg: seg.leg, loaded: seg.loaded,
    pose, tilt: pose.tilt,
    bridgeX: hook.x, trolleyZ: hook.z, hookY: hook.y,
    ropeLen: plan.trolleyY - hook.y,
  };
}

// ---------- 判据(节点守卫用;**真机探针不 import 它**,⑧ 段是独立的浏览器内断言) ----------
// opts: { obstacles: [{name, top}], dt, supportTop, massKg }
// 返回失败项文案数组(空 = 全绿)。变异体只改输入,不改判据。
export function craneVerdict(spec, plan, opts = {}) {
  const fails = [];
  const add = (cond, msg) => { if (!cond) fails.push(msg); };
  const dt = opts.dt || 0.05;
  // 独立 oracle:两端支承面(取料架垛底垫木 / 周转架垫木),由调用方按实测给出。
  // 不能拿计划自己的 from/to 当基准 —— 那是同源自证(改错了也全绿,U-19-D 阶段一踩过)。
  const srcLanding = opts.srcLanding || { x: plan.src.x, z: plan.src.z, yBottom: plan.src.yBottom, tilt: plan.src.tilt };
  const dstLanding = opts.dstLanding || { x: plan.dst.x, z: plan.dst.z, yBottom: plan.dst.yBottom, tilt: plan.dst.tilt };
  const landingOf = (leg) => (leg === 0 ? srcLanding : dstLanding); // 该腿的**取料**支承面
  const dropOf = (leg) => (leg === 0 ? dstLanding : srcLanding); // 该腿的**落包**支承面
  const n = Math.max(1, Math.round(plan.period / dt));
  const step = plan.period / n; // 等分采样,保证覆盖 [0, P) 且末点回到起点
  let prev = craneCycle(0, plan);
  let vBridge = 0; let vTrolley = 0; let vHook = 0;
  let carryMin = Infinity; let ropeMin = Infinity; let ropeMax = -Infinity;
  let zMax = 0;
  const trialRise = { 0: -Infinity, 1: -Infinity };
  for (let i = 1; i <= n; i += 1) {
    const s = craneCycle(i * step, plan);
    vBridge = Math.max(vBridge, Math.abs(s.bridgeX - prev.bridgeX) / step);
    vTrolley = Math.max(vTrolley, Math.abs(s.trolleyZ - prev.trolleyZ) / step);
    vHook = Math.max(vHook, Math.abs(s.hookY - prev.hookY) / step);
    zMax = Math.max(zMax, Math.abs(s.trolleyZ)); // 量吊点而不是包(M2 P3-1d:包 z 比吊点少 0.248)
    ropeMin = Math.min(ropeMin, s.ropeLen);
    ropeMax = Math.max(ropeMax, s.ropeLen);
    if (s.loaded && s.kind === 'traverse') carryMin = Math.min(carryMin, s.pose.yBottom);
    if (s.kind === 'trial') {
      trialRise[s.leg] = Math.max(trialRise[s.leg], s.pose.yBottom - landingOf(s.leg).yBottom);
    }
    prev = s;
  }
  // 速度容差 1.06:下降/落包段倾角与标高联动,吊点速度相对"按端点差/时长"的名义值有
  // ~3% 的起伏(cosθ 项);这不是缺陷,但真实超速(×1.5)仍会被抓。
  add(vBridge <= spec.travelSpeed * 1.06, `大车速度 ${vBridge.toFixed(2)} m/s ≤ ${spec.travelSpeed}`);
  add(vTrolley <= spec.trolleySpeed * 1.06, `小车速度 ${vTrolley.toFixed(2)} m/s ≤ ${spec.trolleySpeed}`);
  add(vHook <= spec.hoistSpeed * 1.06, `起升速度 ${vHook.toFixed(2)} m/s ≤ ${spec.hoistSpeed}`);
  add(ropeMin >= spec.ropeMin && ropeMax <= spec.ropeMax,
    `绳长 ${ropeMin.toFixed(2)}..${ropeMax.toFixed(2)} ∈ [${spec.ropeMin},${spec.ropeMax}]`);
  // 带载走行净空:包底必须高于沿途最高障碍 + 0.10
  const obs = opts.obstacles || [];
  const obsTop = obs.reduce((m, o) => Math.max(m, o.top), -Infinity);
  if (Number.isFinite(obsTop)) {
    add(carryMin >= obsTop + 0.1, `走行包底 ${carryMin.toFixed(2)} ≥ 最高障碍 ${obsTop.toFixed(2)} + 0.10`);
  }
  // 试吊高度(GB/T 6067.1:200~300mm)——每条腿各按自己的取料支承面算
  for (const leg of [0, 1]) {
    add(trialRise[leg] >= 0.2 && trialRise[leg] <= 0.35,
      `腿 ${leg} 试吊高度 ${trialRise[leg].toFixed(2)} m ∈ [0.20,0.35]`);
  }
  // 落包精度:第 i 次 lower 段末必须落在**独立给出的落包支承面**上
  const lowers = plan.segments.filter((s) => s.kind === 'lower');
  lowers.forEach((seg, i) => {
    const L = dropOf(seg.leg);
    const s = craneCycle(seg.t1 - 1e-6, plan);
    add(Math.abs(s.pose.yBottom - L.yBottom) < 0.005,
      `第 ${i + 1} 次落包底边 = 支承面 ${L.yBottom.toFixed(3)}(实际 ${s.pose.yBottom.toFixed(3)})`);
    add(Math.hypot(s.pose.x - L.x, s.pose.z - L.z) < 0.02,
      `第 ${i + 1} 次落包水平对位 ≤0.02m(实际 ${Math.hypot(s.pose.x - L.x, s.pose.z - L.z).toFixed(3)})`);
    add(Math.abs(s.tilt - L.tilt) < 0.01, `第 ${i + 1} 次落包倾角 = 靠放角 ${L.tilt.toFixed(3)}(实际 ${s.tilt.toFixed(3)})`);
  });
  // 小车行程在桥架跨度内(两端各留 0.10 余量)
  add(zMax <= Math.max(...spec.railZ) - 0.1, `小车 |Z| 最大 ${zMax.toFixed(2)} ≤ 跨度端 ${(Math.max(...spec.railZ) - 0.1).toFixed(2)}`);
  // 大车行程
  add(plan.src.x >= spec.travelX[0] && plan.src.x <= spec.travelX[1], '取料位在大车行程内');
  add(plan.dst.x >= spec.travelX[0] && plan.dst.x <= spec.travelX[1], '落包位在大车行程内');
  // 额定载荷利用率
  const util = (opts.massKg || spec.packMassKg) / spec.ratedKg;
  add(util >= 0.2 && util <= 0.9, `载荷利用率 ${(util * 100).toFixed(1)}% ∈ [20%,90%]`);
  // 周期首尾闭合(末段须回到走行高度)。
  // 坑(M2 P2-1a):craneCycle 内部对 t 取模 ⇒ 比 craneCycle(0) 与 craneCycle(P) **恒真**;
  //   必须取周期末端的**极近但不等于 P** 的相位,并与结构断言「末段终点 = 首段起点」并用。
  const a = craneCycle(0, plan);
  const b = craneCycle(plan.period * (1 - 1e-9), plan);
  const dClose = Math.max(Math.abs(a.bridgeX - b.bridgeX), Math.abs(a.trolleyZ - b.trolleyZ), Math.abs(a.hookY - b.hookY));
  add(dClose < 1e-4, `周期首尾关节位姿闭合(差 ${dClose.toExponential(2)} < 1e-4)`);
  const segFirst = plan.segments[0];
  const segLast = plan.segments[plan.segments.length - 1];
  const samePose = ['x', 'z', 'yBottom', 'tilt'].every((k) => Math.abs(segLast.to[k] - segFirst.from[k]) < 1e-9);
  add(samePose, '末段终点 = 首段起点(结构断言,不依赖取模)');
  return fails;
}
