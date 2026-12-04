// 原片包吊运行车守卫(U-19-D 阶段二,2026-11-30)
// ---------------------------------------------------------------------------
// 被测对象:
//   ① `src/sim/raw-crane.js` —— 规格派生 `craneSpec()`、节拍编排 `buildPlan()`、
//      相位求值 `craneCycle()`、共用判据 `craneVerdict()`(零 THREE 零 DOM,node 直测);
//   ② `src/config/factory-layout.js` RAWYARD.crane —— 轨道/桥架/吊具/周转架落位与速度;
//   ③ 产品侧真实消费:crane 装配模块消费 sim 三函数、stockyard 打包「吊运单元」、
//      main.js 装配并每帧推进(源码级断言,防"纯函数写好了但没人用")。
//
// 判据纪律(本项目踩过的坑):
//   · 落包判据**不能**拿"计划自己的目标"当基准(那是同源自证 = 代数恒真)→ 用独立给出的
//     `landings`(支承面实测值)当 oracle,变异体把落点抬高 50mm 必须被抓;
//   · 试吊高度以支承面为基准,不用计划起点;
//   · 变异体喂**同一套** verdict,断言"基准 0 失败 + 每个变异体失败数 ≥1 且归因含关键字";
//   · 几何硬约束(走行高度越过规格标签牌、周转架落在堆场内且不压包垛/分区)用配置推算,
//     不采信注释。
import { readFileSync } from 'node:fs';
import { craneSpec, buildPlan, craneCycle, craneVerdict } from '../src/sim/raw-crane.js';
import { RAWYARD, SITE, BUILDING } from '../src/config/factory-layout.js';

let ok = 0; let fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) ok += 1; else { fail += 1; log.push(`  ✗ ${msg}`); }
}

const spec = craneSpec(RAWYARD);
const S = RAWYARD.stack;
const R = RAWYARD.rack;

// ---------- 与建模同源的"真实包位姿"复算(独立表达式,供 oracle 用) ----------
// 堆场局部坐标:出库包 = 1 号架北侧第 1 包(与 FIFO 序号 1 同源)
function packPose(rackIdx, sz, k) {
  const pkgT = (S.n - 1) * (S.t + S.padT) + S.t;
  const gap = S.packGap ?? 0.05;
  const stepP = pkgT + gap;
  const off = (k - (S.packsPerSide - 1) / 2) * stepP;
  const offMax = ((S.packsPerSide - 1) / 2) * stepP + pkgT / 2;
  const liftY = 0.07 + offMax * Math.sin(S.lean);
  const tilt = -sz * S.lean;
  return {
    x: R.xPos[rackIdx],
    yBottom: liftY + off * sz * Math.sin(S.lean),
    z: sz * S.zOff + off * Math.cos(S.lean),
    tilt,
  };
}
const src = packPose(0, -1, 0);
const st = spec.stand;
const dst = { x: st.x, z: st.z, yBottom: st.sleepTop, tilt: -st.lean };
const plan = buildPlan(spec, src, dst);
// 落点 oracle **独立派生**(M2 P2-1c:直接展开 src/dst 是浅拷贝,基准用例下与计划端点逐值相同 = 半个恒真)。
//   A 架垫木:由 RAWYARD.rack.stack 的几何关系独立算式给(与 packPose 同一独立推导);
//   周转架垫木:直接取 config 的 stand 字段,不经 plan。
const landings = [
  { name: 'A型架垛底垫木', ...packPose(0, -1, 0) },
  {
    name: '周转架垫木',
    x: RAWYARD.crane.stand.x, z: RAWYARD.crane.stand.z,
    yBottom: RAWYARD.crane.stand.sleepTop, tilt: -RAWYARD.crane.stand.lean,
  },
];
const OBSTACLES = [
  { name: '规格标签牌', top: RAWYARD.label.y + RAWYARD.label.h / 2 },
  { name: 'A型架顶梁', top: R.h }, // 2.62
  { name: '包垛顶(含序号牌)', top: packPose(0, -1, 0).yBottom + S.h + (RAWYARD.fifo.topLift || 0) },
];
const baseOpts = { obstacles: OBSTACLES, srcLanding: landings[0], dstLanding: landings[1], dt: 0.05 };

// =====================================================================
// §1 规格派生(单包尺寸/质量、吊点标高、额定利用率)
// =====================================================================
section('§1 规格派生 craneSpec');
{
  const pkgT = (S.n - 1) * (S.t + S.padT) + S.t;
  assert(Math.abs(spec.packT - pkgT) < 1e-9, `包厚 = ${pkgT.toFixed(3)}(实际 ${spec.packT.toFixed(3)})`);
  assert(Math.abs(spec.packMassKg - S.n * S.w * S.h * S.t * 2500) < 1,
    `整包质量 = ${(S.n * S.w * S.h * S.t * 2500).toFixed(0)}kg(实际 ${spec.packMassKg.toFixed(0)})`);
  // 吊点标高 = 轨道顶 − 梁高 − 端车 − 主梁 − 小车(逐层相减,任何一层写错都落到这里)
  const expectTrolley = spec.railY - spec.railH - spec.truckH - spec.bridgeH - spec.trolleyH;
  assert(Math.abs(spec.trolleyY - expectTrolley) < 1e-9, `吊点标高 ${expectTrolley.toFixed(3)}(实际 ${spec.trolleyY.toFixed(3)})`);
  const util = spec.packMassKg / spec.ratedKg;
  assert(util > 0.2 && util < 0.9, `额定利用率 ${(util * 100).toFixed(1)}% ∈ (20%,90%)`);
  assert(spec.packOriginY < -2.4, `吊具→包底偏置 ${spec.packOriginY.toFixed(2)} < −2.4(包高 2.44)`);
  assert(spec.packOriginZ < -0.15, `吊具→包面偏置 ${spec.packOriginZ.toFixed(3)} < −0.15(吸盘唇口+半包厚)`);
  assert(spec.ropeMin > 0 && spec.ropeMax > spec.ropeMin, `绳长区间 ${spec.ropeMin}..${spec.ropeMax} 合法`);
}

// =====================================================================
// §2 节拍编排(段时长由距离/速度派生,周期首尾闭合)
// =====================================================================
section('§2 节拍编排 buildPlan / craneCycle');
{
  const kinds = plan.segments.map((s) => s.kind);
  const expect = ['descend', 'trial', 'lift', 'traverse', 'lower', 'release'];
  assert(plan.segments.length === 12, `段数 12(两腿各 6,实际 ${plan.segments.length})`);
  assert(expect.every((k, i) => kinds[i] === k && kinds[i + 6] === k), `段序 ${expect.join('→')} ×2(实际 ${kinds.join(',')})`);
  assert(plan.segments.every((s) => s.t1 - s.t0 > 0.05), '每段时长 > 0.05s(无零时长/负时长)');
  assert(plan.period > 15 && plan.period < 45, `周期 ${plan.period.toFixed(1)}s ∈ (15,45)`);
  // 大车在走行段恒为绑定轴(X 距离最长)⇒ 实测峰值必须**贴近**配置值(容差 5%),
  // 否则"段时长被手改成拍脑袋百分比"这类改动会静默通过(M2 P2-1b:原来只判 ≤)。
  {
    const tr0 = plan.segments[3];
    const mid = craneCycle((tr0.t0 + tr0.t1) / 2, plan);
    const h = 1e-4;
    const vX = Math.abs(craneCycle((tr0.t0 + tr0.t1) / 2 + h, plan).bridgeX - mid.bridgeX) / h;
    assert(vX >= spec.travelSpeed * 0.95 && vX <= spec.travelSpeed * 1.06,
      `走行段大车实测速度 ${vX.toFixed(3)} ∈ [0.95,1.06]×${spec.travelSpeed}`);
  }
  // 每段时长必须与速度/距离一致(抽 traverse 段:时长 = max(dx/vx, dz/vz))
  const tr = plan.segments[3];
  const expectTr = Math.max(Math.abs(dst.x - src.x) / spec.travelSpeed, Math.abs(dst.z - src.z) / spec.trolleySpeed);
  assert(Math.abs((tr.t1 - tr.t0) - expectTr) < 1e-6, `走行段时长 = ${expectTr.toFixed(3)}s(实际 ${(tr.t1 - tr.t0).toFixed(3)})`);
  // 相位:起点空钩下行、走行段带载、落包后空钩
  const c0 = craneCycle(0, plan);
  assert(c0.kind === 'descend' && c0.loaded === false, `t=0 = 空钩下降(实际 ${c0.kind}/${c0.loaded})`);
  const cMid = craneCycle(tr.t0 + (tr.t1 - tr.t0) / 2, plan);
  assert(cMid.loaded === true && cMid.kind === 'traverse', `走行中段带载(实际 ${cMid.kind}/${cMid.loaded})`);
  assert(Math.abs(cMid.pose.yBottom - spec.carryBottom) < 1e-9, `走行包底 = ${spec.carryBottom}(实际 ${cMid.pose.yBottom})`);
  // 周期首尾关节逐位闭合(末段升到走行高度,而不是"抬 0.45m")
  const cEnd = craneCycle(plan.period, plan);
  assert(Math.abs(c0.bridgeX - cEnd.bridgeX) < 1e-9 && Math.abs(c0.trolleyZ - cEnd.trolleyZ) < 1e-9
    && Math.abs(c0.hookY - cEnd.hookY) < 1e-9, '周期首尾关节逐位闭合');
  // 退化输入不产生 NaN
  for (const t of [NaN, -12.5, Infinity, 1e9]) {
    const s = craneCycle(t, plan);
    assert(Number.isFinite(s.bridgeX) && Number.isFinite(s.trolleyZ) && Number.isFinite(s.hookY),
      `t=${t} 不产生 NaN`);
  }
  // 吊具偏置核对:竖直相位下「吊点 − 包底边」必须等于 config 派生的偏置(独立算式,
  // 不是把 hookFromPose 的式子抄回来 —— 那样是代数恒真,M2 P3-1e)
  {
    const tr = plan.segments[3]; // 带载走行段:倾角恒为 0
    const s = craneCycle((tr.t0 + tr.t1) / 2, plan);
    const expectY = spec.drop + spec.spreader.h / 2 + spec.spreader.topGap + spec.packH;
    const expectZ = spec.cupLip + spec.packT / 2;
    assert(Math.abs(s.tilt) < 1e-9, `取垂直相位(实际倾角 ${s.tilt})`);
    assert(Math.abs((s.hookY - s.pose.yBottom) - expectY) < 1e-6,
      `吊点−包底 = ${expectY.toFixed(3)}(实际 ${(s.hookY - s.pose.yBottom).toFixed(3)})`);
    assert(Math.abs((s.trolleyZ - s.pose.z) - expectZ) < 1e-6,
      `吊点−包面 = ${expectZ.toFixed(3)}(实际 ${(s.trolleyZ - s.pose.z).toFixed(3)})`);
  }
}

// =====================================================================
// §3 共用判据 craneVerdict(基准全绿 + 变异体同判据被抓)
// =====================================================================
section('§3 共用判据 craneVerdict');
{
  const base = craneVerdict(spec, plan, baseOpts);
  assert(base.length === 0, `合法基准 0 失败(实际 ${base.length}:${base.join(' | ')})`);
  const cases = [
    {
      name: '走行高度压到 2.0(会撞包垛顶)',
      fails: craneVerdict({ ...spec, carryBottom: 2.0 }, buildPlan({ ...spec, carryBottom: 2.0 }, src, dst), baseOpts),
      key: '走行包底',
    },
    {
      name: '取消试吊(trial=0)',
      fails: craneVerdict({ ...spec, trial: 0 }, buildPlan({ ...spec, trial: 0 }, src, dst), baseOpts),
      key: '试吊高度',
    },
    {
      name: '落包抬高 50mm(悬空落包)',
      fails: craneVerdict(spec, buildPlan(spec, src, { ...dst, yBottom: dst.yBottom + 0.05 }), baseOpts),
      key: '落包底边',
    },
    {
      name: '落包水平偏 0.30m',
      fails: craneVerdict(spec, buildPlan(spec, src, { ...dst, x: dst.x + 0.30 }), baseOpts),
      key: '落包水平对位',
    },
    {
      name: '起升速度超限(限速 0.4,实跑 1.2)',
      fails: craneVerdict({ ...spec, hoistSpeed: 0.4 }, plan, baseOpts),
      key: '起升速度',
    },
    {
      name: '额定 1t 吊 2.68t 整包',
      fails: craneVerdict({ ...spec, ratedKg: 1000 }, plan, baseOpts),
      key: '载荷利用率',
    },
    {
      name: '取料位跑到大车行程外',
      fails: craneVerdict(spec, buildPlan(spec, { ...src, x: 6.0 }, dst), baseOpts),
      key: '取料位',
    },
  ];
  for (const c of cases) {
    assert(c.fails.length >= 1, `变异体「${c.name}」被抓到(${c.fails.length} 条)`);
    assert(c.fails.some((f) => f.includes(c.key)), `变异体「${c.name}」归因含「${c.key}」(实际 ${c.fails.join(' | ') || '无'})`);
  }
}

// =====================================================================
// §4 几何硬约束(走行净空、周转架落位、轨道不落地、吊杆在屋架网格上)
// =====================================================================
section('§4 几何硬约束');
{
  // ① 带载走行高度必须越过沿途最高障碍(规格标签牌顶 = label.y + h/2)
  const labelTop = RAWYARD.label.y + RAWYARD.label.h / 2;
  const packTop = Math.max(...[packPose(0, -1, 0), packPose(0, 1, 0), packPose(1, -1, 0), packPose(1, 1, 0)]
    .map((p) => p.yBottom + S.h + (RAWYARD.fifo.topLift || 0)));
  const need = Math.max(labelTop, R.h, packTop) + 0.10;
  assert(spec.carryBottom >= need, `走行包底 ${spec.carryBottom} ≥ 最高障碍 ${Math.max(labelTop, R.h, packTop).toFixed(2)} + 0.10`);
  // ② 周转架落在堆场界内(8m × 14m 空地),且不压 A 架包垛、不压待检/破损区
  const yard = { x0: -4, x1: 4, z0: -7, z1: 7 };
  const sx0 = st.x - st.w / 2; const sx1 = st.x + st.w / 2;
  assert(sx0 > yard.x0 && sx1 < yard.x1, `周转架 X 跨度 ${sx0.toFixed(2)}..${sx1.toFixed(2)} 在堆场内`);
  const packZmax = Math.max(...[packPose(0, -1, 0), packPose(0, 1, 0), packPose(1, -1, 0), packPose(1, 1, 0)]
    .map((p) => Math.abs(p.z))) + 0.12;
  assert(st.z - st.d / 2 > packZmax, `周转架北缘 ${(st.z - st.d / 2).toFixed(2)} 距架区包垛 ${packZmax.toFixed(2)} 有净距`);
  for (const [k, z] of [['det', RAWYARD.zone.det], ['dmg', RAWYARD.zone.dmg]]) {
    const zOverlap = !(st.z + st.d / 2 < z.z - z.d / 2 || st.z - st.d / 2 > z.z + z.d / 2);
    const xOverlap = !(sx1 < z.x - z.w / 2 || sx0 > z.x + z.w / 2);
    assert(!(zOverlap && xOverlap), `周转架不与${k === 'det' ? '待检区' : '破损区'}重叠`);
  }
  // ③ 轨道梁不落地(悬挂式):梁底标高必须高于 A 架顶 + 包垛顶 + 吊运包高
  const railBottom = spec.railY - spec.railH;
  assert(railBottom > 8.0, `轨道梁底 ${railBottom.toFixed(2)} > 8.0(不落地/不压设备)`);
  assert(spec.railY + Math.max(0.2, (spec.hanger.chordY - spec.railY)) <= spec.hanger.chordY + 1e-9,
    `吊杆上端 ${spec.hanger.chordY} = 屋架下弦标高`);
  // ④ 吊杆必须落在屋架 X 网格上(柱距 bay,屋架从 −W/2 起每 bay 一榀)
  const trussX = [];
  for (let i = 0; i <= Math.round(SITE.buildingWidth / BUILDING.bay); i += 1) {
    trussX.push(-SITE.buildingWidth / 2 + i * BUILDING.bay);
  }
  for (const hx of spec.hanger.x) {
    const world = RAWYARD.pos.x + hx; // 堆场局部 → 世界
    assert(trussX.some((x) => Math.abs(x - world) < 1e-6), `吊杆 x=${world} 落在屋架网格上`);
  }
  // ⑤ 靠放方向(独立几何):包顶边必须比底边更靠架心(z=0);周转架包顶须朝架区一侧倒
  {
    const H = S.h;
    const topZ = src.z + H * Math.sin(src.tilt);
    assert(Math.abs(topZ) < Math.abs(src.z), `A 架包顶边 ${topZ.toFixed(3)} 比底边 ${src.z.toFixed(3)} 更靠架心(倾角方向正确)`);
    const sTop = dst.z + H * Math.sin(dst.tilt);
    assert(sTop < dst.z, `周转架包顶边 ${sTop.toFixed(3)} < 底边 ${dst.z.toFixed(3)}(朝架区倒,靠背柱在背面)`);
  }
  // ⑥ 周转架不压北主干道带(局部 z[2,8];M2 P2-4b:改前判据集没有这条)
  {
    const z0 = st.z - st.d / 2; const z1 = st.z + st.d / 2;
    assert(z1 <= 2.0 - 0.10, `周转架南缘 ${z1.toFixed(2)} 距北主干道带(z≥2.0)≥0.10`);
    assert(z0 >= 0, `周转架北缘 ${z0.toFixed(2)} 在堆场内`);
  }
  // ⑦ 大车行程覆盖取料位与落包位(两端各余 0.2)
  assert(src.x > spec.travelX[0] && src.x < spec.travelX[1], `取料位 x=${src.x} 在行程内`);
  assert(dst.x > spec.travelX[0] && dst.x < spec.travelX[1], `落包位 x=${dst.x} 在行程内`);
  // ⑥ 小车行程 |Z| 不超过跨度(留 0.1)
  const zNeed = Math.max(Math.abs(src.z), Math.abs(dst.z)) + 0.5;
  assert(zNeed <= Math.max(...spec.railZ), `小车需覆盖 |Z| ${zNeed.toFixed(2)} ≤ 轨道半跨 ${Math.max(...spec.railZ)}`);
}

// =====================================================================
// §5 产品侧真实消费(源码级:纯函数写好了必须有人用)
// =====================================================================
section('§5 产品侧真实消费');
{
  const sim = readFileSync('src/sim/raw-crane.js', 'utf8');
  const eq = readFileSync('src/factory/equipment/raw-crane.js', 'utf8');
  const main = readFileSync('src/main.js', 'utf8');
  const yard = readFileSync('src/factory/stockyard.js', 'utf8');
  assert(!/from ['"]three['"]/.test(sim), 'sim/raw-crane.js 零 THREE 依赖(node 直测前提)');
  assert(/export function craneSpec/.test(sim) && /export function buildPlan/.test(sim)
    && /export function craneCycle/.test(sim) && /export function craneVerdict/.test(sim),
    'sim 导出 craneSpec/buildPlan/craneCycle/craneVerdict');
  assert(/import \{[^}]*craneSpec[^}]*buildPlan[^}]*craneCycle[^}]*\} from '\.\.\/\.\.\/sim\/raw-crane\.js'/.test(eq),
    '装配模块从 sim 导入三函数(节拍不另写一套)');
  assert((eq.match(/craneCycle\(/g) || []).length >= 2, `装配模块调用 craneCycle ≥2 次(实际 ${(eq.match(/craneCycle\(/g) || []).length})`);
  assert(/createRawCrane\(scene, \{ cfg: RAWYARD, yardGroup: yard, target: yardCraneTarget/.test(main), 'main.js 装配行车并传入堆场与目标包');
  assert(/rawCrane\.update\(delta\)/.test(main), 'main.js 每帧推进行车(受全局暂停/倍速统调)');
  assert(/window\.__RAWCrane__ = rawCrane/.test(main), 'main.js 暴露 __RAWCrane__ 取证钩子');
  assert(/吊运单元/.test(yard) && /im\.units\.map\(/.test(yard) && /packs, craneTarget: target/.test(yard),
    'stockyard 打包吊运单元并输出位姿台账');
  assert(/craneTarget: target/.test(yard), 'stockyard 输出 FIFO 首包作为吊运目标');
  // 剥离标记计数恰为 8(1 import + 1 解构替换 + 5 装配块 + 1 主循环):标记若被贴到**既有语句**上,
  // 剥离会把真实改动一起剥掉而仍判"复原"(M2 P3-7b)
  {
    const { uiBindingMarkerCounts } = await import('./_lib/mainjs-ui-binding.mjs');
    const c = uiBindingMarkerCounts(main);
    assert(c.crane === 8, `U19D2-CRANE 标记恰 8 处(实际 ${c.crane})`);
  }
}

// =====================================================================
console.log(`\n结果：${ok} 通过 / ${fail} 失败`);
if (fail) { console.log(log.join('\n')); process.exitCode = 1; }
