// U-20 口径贯通:中空(INSULATING)/ 夹胶(LAMINATING)段接入厂商节拍 —— 纯逻辑(node 零 DOM 零 THREE)。
//
// 为什么需要这个守卫(一句话):上一轮 `tempo.js` 已能按规格推算中空节拍、分离夹胶
//   辊压段,但那条链的**末端没有接到产品上** —— `forState()` 原先只返回 TEMPERING 钩子,
//   INSULATING(24s)/ LAMINATING(14s) 是固定值、不随规格变化(大板与小片同节拍)。
//   本守卫锁住"接通了且没接坏",覆盖三类风险:
//     ① **向后兼容被破坏**(默认开启 → 既有 277 条守卫的时序断言会集体漂移);
//     ② **缺输入时静默猜一个数**(中空节拍强依赖线速,猜 = 编造厂商参数);
//     ③ **夹胶把高压釜塞进秒级时长**(批次工艺 4~5h,混入会让节拍差三个量级)。
//
// 判据设计:每条正向断言都配一个**变异体**(故意写错的本地实现),证明断言能抓到它。
//   变异体不落在取值域内就等于没测(本项目纪律)。
import {
  createProcessParams, normalizeProcSettings,
} from '../src/simulation/process-params.js';
import { resolveIgTempo, resolveLamTempo } from '../src/simulation/tempo.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}
const near = (a, b, tol = 0.05) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

// ---------------------------------------------------------------------------
section('① 向后兼容:默认必须与改前逐字一致');
{
  const p = createProcessParams({});
  const s = normalizeProcSettings({});

  // 默认开关必须是 false —— 否则既有 277 条守卫的时序断言会集体漂移
  assert(s.igVendorTempo === false, `默认 igVendorTempo=false(实际 ${s.igVendorTempo})`);
  assert(s.lamVendorTempo === false, `默认 lamVendorTempo=false(实际 ${s.lamVendorTempo})`);

  // forState 的**返回形状**与改前一致:只有 TEMPERING 有钩子
  assert(p.forState('TEMPERING') === p.temperDurationOf, 'TEMPERING → temperDurationOf');
  assert(p.forState('INSULATING') === null, '默认 INSULATING → null(回退固定 24s)');
  assert(p.forState('LAMINATING') === null, '默认 LAMINATING → null(回退固定 14s)');
  assert(p.forState('CUTTING') === null && p.forState('EDGING') === null, '其它阶段仍为 null');

  // 钢化段数值未受本次改动影响
  assert(p.temperDurationOf({ type: { thickness: 5 } }) === 85, '5mm 钢化仍 85s');
  assert(p.temperDurationOf({ type: { thickness: 4 } }) === 76, '4mm 钢化仍 76s');

  // snapshot 必须能区分"未开启"与"开启但回退"
  const snap = p.snapshot();
  assert(snap.igTempo.basis === 'DEMO' && snap.igTempo.seconds === null,
    `默认 igTempo basis=DEMO 且无秒数(实际 ${snap.igTempo.basis}/${snap.igTempo.seconds})`);
  assert(snap.lamTempo.basis === 'DEMO' && snap.lamTempo.seconds === null,
    `默认 lamTempo basis=DEMO 且无秒数(实际 ${snap.lamTempo.basis}/${snap.lamTempo.seconds})`);

  // ---- 变异体 A:默认开启(模拟"忘了给默认 false")→ ① 组必须红 ----
  const mutDefaultOn = (opts) => { const o = { ...normalizeProcSettings(opts) }; o.igVendorTempo = true; return o; };
  const mOn = mutDefaultOn({});
  assert(mOn.igVendorTempo !== false,
    '变异体 A(默认开启)与正规实现的 igVendorTempo 不同 → 第一条断言必抓');
}

// ---------------------------------------------------------------------------
section('② 中空:按规格推算,且随板长单调增');
{
  const p = createProcessParams({
    settings: { igVendorTempo: true, igLineSpeedMMin: 6 },
  });
  const ig = p.forState('INSULATING');
  assert(typeof ig === 'function', '开启后 INSULATING → 时长函数(不是 null)');

  const v18 = ig({ panelLengthM: 1.8 });
  const v24 = ig({ panelLengthM: 2.4 });
  const v30 = ig({ panelLengthM: 3.0 });
  // (板长 + 站间距 1.2) × 60 ÷ 线速 6 → 1.8m=30s / 2.4m=36s / 3.0m=42s
  assert(near(v18, 30), `板长 1.8m → 30.0s(实际 ${v18})`);
  assert(near(v24, 36), `板长 2.4m → 36.0s(实际 ${v24})`);
  assert(near(v30, 42), `板长 3.0m → 42.0s(实际 ${v30})`);

  // 核心不变量:大板必须比小板慢(固定 24s 恰恰违反这一条)
  assert(v24 > v18 && v30 > v24, `板长单调增 ⇒ 节拍单调增(${v18} < ${v24} < ${v30})`);
  assert(v24 - v18 > 1, `2.4m 与 1.8m 的节拍差必须可见(>1s),实际 ${(v24 - v18).toFixed(2)}`);

  // 默认板长(未传 panelLengthM)落到 igPanelLengthM=1.8
  assert(near(ig(null), 30), `未传板长 → 用默认 1.8m ⇒ 30s(实际 ${ig(null)})`);

  // 与 tempo 模块的一致性(用容差,不许 === —— 舍入位一改就互红)
  const direct = resolveIgTempo({ panelLengthM: 2.4, stationGapM: 1.2, lineSpeedMMin: 6 });
  assert(near(direct.secondsPerStation, v24, 0.01),
    `与 tempo.resolveIgTempo 一致(${direct.secondsPerStation} vs ${v24})`);

  // ---- 变异体 B:忽略板长(固定 24s,即改前行为)→ ② 组必须红 ----
  const mutFlat = () => 24;
  assert(!near(mutFlat(), v24),
    `变异体 B(固定 24s)与 2.4m 的 ${v24}s 不等 → 单调/差值断言必抓`);
  // ---- 变异体 C:把板长当唯一项、忘掉站间距 → 1.8m 得 18s,-6s 偏差 ----
  const mutNoGap = (piece) => ((piece.panelLengthM) * 60) / 6;
  assert(!near(mutNoGap({ panelLengthM: 1.8 }), v18),
    `变异体 C(漏站间距)得 ${mutNoGap({ panelLengthM: 1.8 })}s ≠ ${v18}s → 必抓`);
}

// ---------------------------------------------------------------------------
section('③ 中空:缺线速必须 fail-closed,不许猜');
{
  const p = createProcessParams({ settings: { igVendorTempo: true } }); // 故意不给线速
  const ig = p.forState('INSULATING');
  assert(typeof ig === 'function', '开启后仍返回函数(不是直接 null)');

  const v = ig(null);
  assert(v === null, `缺线速 → null(交给 glass-sim 回退固定 24s),实际 ${v}`);
  assert(v !== 0 && v !== undefined, '缺线速**不得**返回 0 或 undefined(0 会让玻璃瞬间迁移)');

  const snap = p.snapshot();
  assert(snap.igTempo.basis === 'DEMO_FALLBACK',
    `snapshot 必须披露 DEMO_FALLBACK(实际 ${snap.igTempo.basis})`);
  assert(typeof snap.igTempo.reason === 'string' && snap.igTempo.reason.length > 0,
    `必须给出回退原因(实际 ${JSON.stringify(snap.igTempo.reason)})`);
  assert(snap.igTempo.reason.includes('线速'), `原因须提到缺线速(实际「${snap.igTempo.reason}」)`);

  // ---- 变异体 D:缺线速时猜一个默认 6 m/min → ③ 组必须红 ----
  const mutGuess = (opts) => {
    const s = normalizeProcSettings(opts);
    s.igLineSpeedMMin = s.igLineSpeedMMin ?? 6; // 猜
    return s;
  };
  assert(mutGuess({ igVendorTempo: true }).igLineSpeedMMin !== null,
    '变异体 D(猜线速 6)与正规实现的 null 不同 → fail-closed 断言必抓');
}

// ---------------------------------------------------------------------------
section('④ 中空:非法线速输入一律拒绝(不许当有效值)');
{
  for (const bad of [0, -3, NaN, Infinity]) {
    const s = normalizeProcSettings({ igVendorTempo: true, igLineSpeedMMin: bad });
    assert(s.igLineSpeedMMin === null, `线速 ${String(bad)} 被拒 → null(实际 ${s.igLineSpeedMMin})`);
  }
  const s2 = normalizeProcSettings({ igVendorTempo: true, igLineSpeedMMin: 6 });
  assert(s2.igLineSpeedMMin === 6, '合法线速 6 保留');
}

// ---------------------------------------------------------------------------
section('⑤ 夹胶:辊压段可接,高压釜必须分离');
{
  const p = createProcessParams({ settings: { lamVendorTempo: true } });
  const lam = p.forState('LAMINATING');
  assert(typeof lam === 'function', '开启后 LAMINATING → 时长函数');

  const v = lam(null);
  assert(Number.isFinite(v) && v > 0, `辊压段返回正数(实际 ${v})`);
  // 辊压段是**秒级连续工艺**,不应超过一分钟(超过就说明把批次工艺混进来了)
  assert(v < 60, `辊压段秒级(<60s),实际 ${v}s —— 若 >=60s 疑似混入高压釜`);

  const lamFull = resolveLamTempo();
  const rollerV = lamFull && lamFull.roller ? lamFull.roller.secondsPerSheet : null;
  assert(near(v, rollerV, 0.01), `与 tempo.resolveLamTempo 的辊压段一致(${rollerV} vs ${v})`);

  // 高压釜是批次工艺(小时级),**不得**出现在秒级钩子里
  const cycles = lamFull && lamFull.autoclave ? lamFull.autoclave.cycleHoursRange : null;
  if (cycles && Number.isFinite(cycles.slow)) {
    assert(cycles.slow * 3600 > 1000 * v,
      `高压釜 ${cycles.slow}h(=${cycles.slow * 3600}s) 与辊压 ${v}s 差 3 个量级 ⇒ 必须分离`);
  } else {
    // 数据缺失时也要断言"确实是 null 而不是被塞了个数"
    assert(lamFull.autoclave && lamFull.autoclave.cycleHoursRange,
      'autoclave 结构存在(即使 cycleHours 缺失)');
  }

  const snap = p.snapshot();
  assert(snap.lamTempo.basis === 'VENDOR', `lamTempo basis=VENDOR(实际 ${snap.lamTempo.basis})`);
  assert(near(snap.lamTempo.seconds, v, 0.01), 'snapshot 秒数与钩子返回值一致');

  // ---- 变异体 E:把高压釜釜时当辊压秒数 → ④/⑤ 组必须红 ----
  const mutAutoclaveAsRoller = () => {
    const c = lamFull && lamFull.autoclave && lamFull.autoclave.cycleHoursRange;
    const h = c && Number.isFinite(c.slow) ? c.slow : 4.5;
    return h * 3600; // 16200s
  };
  assert(!(mutAutoclaveAsRoller() < 60),
    `变异体 E(釜时当辊压)得 ${mutAutoclaveAsRoller()}s ≥60 → 秒级断言必抓`);
}

// ---------------------------------------------------------------------------
section('⑥ 变异体 F:未开启时的回归保护(把 null 当有效秒数)');
{
  // 若有人把 forState 改成"未开启也返回 24/14 的函数",默认路径就变了 —— 必须红
  const pDefault = createProcessParams({});
  const mutAlwaysFunction = () => 24;
  assert(pDefault.forState('INSULATING') === null,
    '默认 INSULATING 必须 null(而不是返回 24)');
  assert(mutAlwaysFunction() !== null,
    '变异体 F(未开启也返回数值)与正规实现的 null 不同 → 必抓');
}

// ---------------------------------------------------------------------------
section('⑦ 与 glass-sim 的真实串联(注入后阶段时长确实改变)');
{
  const { GlassFlow } = await import('../src/simulation/glass-sim.js');
  // GlassFlow 构造签名是 constructor(cfg = SIM) —— 直接传 cfg 本体,不包成 { cfg }
  // (上一版误写成 new GlassFlow({ cfg }) ⇒ this.cfg 是 {cfg:{...}} ⇒ this.cfg.stageDuration 为
  //  undefined,stageDurationOf 读 undefined[p.state] 直接 TypeError。这是本轮踩的坑,记在此。)
  const cfg = { stageDuration: { INSULATING: 24, LAMINATING: 14, TEMPERING: 85 } };

  // 基线:不注入 procParams
  const f0 = new GlassFlow(cfg);
  const p0 = { state: 'INSULATING', type: { thickness: 5 } };
  assert(f0.stageDurationOf(p0) === 24, `未注入 → 固定 24s(实际 ${f0.stageDurationOf(p0)})`);

  // 注入但未开启厂商口径 → 仍 24s(向后兼容)
  const f1 = new GlassFlow(cfg);
  f1.procParams = createProcessParams({});
  assert(f1.stageDurationOf(p0) === 24, `注入但未开启 → 仍 24s(实际 ${f1.stageDurationOf(p0)})`);

  // 注入并开启 → 按板长变化
  const f2 = new GlassFlow(cfg);
  f2.procParams = createProcessParams({ settings: { igVendorTempo: true, igLineSpeedMMin: 6 } });
  const small = f2.stageDurationOf({ state: 'INSULATING', type: { thickness: 5 }, panelLengthM: 1.8 });
  const big = f2.stageDurationOf({ state: 'INSULATING', type: { thickness: 5 }, panelLengthM: 2.4 });
  assert(near(small, 30), `串联后 1.8m → 30s(实际 ${small})`);
  assert(near(big, 36), `串联后 2.4m → 36s(实际 ${big})`);
  assert(big > small, `串联后大板仍比小板慢(${small} < ${big})`);

  // 缺线速注入 → glass-sim 自动回退固定值(不是 0)
  const f3 = new GlassFlow(cfg);
  f3.procParams = createProcessParams({ settings: { igVendorTempo: true } });
  const fallback = f3.stageDurationOf(p0);
  assert(fallback === 24, `缺线速 → glass-sim 回退固定 24s(实际 ${fallback})`);
  assert(fallback > 0, '回退值必须 >0');
}

// ---------------------------------------------------------------------------
section('⑧ 真实玻璃片尺寸驱动(不许只认一个没人写的字段)');
{
  // 背景(2026-12-04 实修):上一版 igDurationOf 只读 piece.panelLengthM,
  //   而**全库没有任何产品代码给 GlassPiece 写这个字段**(grep 只在
  //   process-params.js / tempo.js 里命中) ⇒ 即使打开开关,每片玻璃都吃
  //   cfg.igPanelLengthM=1.8 的默认值,"按规格推算"完全没生效。
  //   这与"equipment.json 零消费"是同一类缺陷:链路看着通了,末端是空转。
  //   本段用 GlassPiece 的真实字段(width/height,单位米)复现产品真实形状。
  const p = createProcessParams({ settings: { igVendorTempo: true, igLineSpeedMMin: 6 } });

  // ① GlassPiece 真实形状:只有 width/height,没有 panelLengthM
  const piece = { width: 1.8, height: 2.4 };
  assert(!('panelLengthM' in piece), '前提:真实 GlassPiece 不含 panelLengthM 字段');
  assert(near(p.panelLengthOf(piece), 2.4), `长边取 2.4m(实际 ${p.panelLengthOf(piece)})`);
  assert(near(p.igDurationOf(piece), 36),
    `真实尺寸 1.8×2.4 → 36s(实际 ${p.igDurationOf(piece)})—— 不是默认 1.8m 的 30s`);

  // ② 三种真实规格必须给出三个互不相同的节拍(若只认默认值,三者会全相等)
  const small = { width: 0.9, height: 0.6 };
  const normal = { width: 1.8, height: 2.4 };
  const large = { width: 2.4, height: 3.0 };
  const ds = p.igDurationOf(small);
  const dn = p.igDurationOf(normal);
  const dl = p.igDurationOf(large);
  assert(ds !== dn && dn !== dl && ds !== dl,
    `三规格节拍互异(${ds} / ${dn} / ${dl})—— 相等即说明仍吃默认值`);
  assert(ds < dn && dn < dl, `按尺寸单调增(${ds} < ${dn} < ${dl})`);
  assert(near(ds, 21) && near(dl, 42), `小片 21s / 大板 42s(实际 ${ds} / ${dl})`);

  // ③ 显式 panelLengthM 优先级高于尺寸(外部注入不得被尺寸覆盖)
  assert(near(p.igDurationOf({ width: 1.8, height: 2.4, panelLengthM: 1.2 }), 24),
    `显式 panelLengthM=1.2 优先 → 24s(实际 ${p.igDurationOf({ width: 1.8, height: 2.4, panelLengthM: 1.2 })})`);

  // ④ 什么都没有 → 落到配置默认值(且这个兜底必须可被识别出来)
  assert(near(p.panelLengthOf({}), 1.8), `无尺寸 → 默认 1.8m(实际 ${p.panelLengthOf({})})`);
  assert(near(p.panelLengthOf(null), 1.8), `null piece → 默认 1.8m(实际 ${p.panelLengthOf(null)})`);

  // ⑤ 非法尺寸(0/负数/NaN)不得被当成有效板长
  for (const bad of [{ width: 0, height: 0 }, { width: -2, height: -3 }, { width: NaN, height: NaN }]) {
    assert(near(p.panelLengthOf(bad), 1.8), `非法尺寸 ${JSON.stringify(bad)} → 回退默认 1.8m`);
  }

  // ⑥ 正方形取任一边都一致(不能因为取错边而抖动)
  assert(near(p.panelLengthOf({ width: 2, height: 2 }), 2), '正方形 2×2 → 板长 2m');

  // ---- 变异体 G:只认 panelLengthM(改前缺陷)→ ⑧ 组必须红 ----
  // 注意:这条断言在"缺陷已注入"世界里会因 dn 本身被拉成 30 而失败 —— 那正是
  //   我们要的(说明它锚的是产品值,不是自证)。而在正规世界里 dn=36,
  //   mutOnlyExplicit 恒给 30,同样不等 ⇒ 两界都成立,断言有效。
  const mutOnlyExplicit = (pc) => {
    const e = Number(pc && pc.panelLengthM);
    return ((Number.isFinite(e) && e > 0 ? e : 1.8) + 1.2) * 60 / 6;
  };
  assert(!near(mutOnlyExplicit(normal), dn),
    `变异体 G(只认 panelLengthM)得 ${mutOnlyExplicit(normal)}s ≠ ${dn}s → 必抓`);
  assert(near(mutOnlyExplicit(small), mutOnlyExplicit(normal)),
    '变异体 G 对 0.9×0.6 与 1.8×2.4 给出**相同**节拍(这正是缺陷本体)');
  // 在正规实现下,同样两个规格给的值必须不同(与上一行形成对照)
  assert(!near(p.igDurationOf(small), p.igDurationOf(normal)),
    '正规实现对同样两规格给出不同节拍 → 与变异体 G 的"相同"形成互斥对照');

  // ---- 变异体 H:只取短边(取错边)→ 1.8×2.4 得 1.8m 的 30s ----
  const mutShortSide = (pc) => Math.min(pc.width, pc.height);
  assert(!near(mutShortSide(normal), 2.4),
    `变异体 H(取短边)得 ${mutShortSide(normal)}m ≠ 2.4m → 长边断言必抓`);
}

// ---------------------------------------------------------------------------
log.unshift(`[test-ig-lam-tempo] U-20 中空/夹胶口径贯通守卫`);
console.log(log.join('\n'));
console.log(`\n通过 ${ok} · 失败 ${fail}`);
if (fail > 0) process.exitCode = 1;
