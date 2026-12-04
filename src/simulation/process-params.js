// 工艺参数驱动仿真(U-05):钢化加热时间/风压随玻璃厚度与品种变化(温度曲线联动);
// 高压釜三段曲线(升压→保压保温→泄压)面板化;中空充氩浓度显示;
// 同一订单不同规格走不同参数 —— 阶段时长按玻璃工艺参数动态计算,替代固定时长。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 钢化:阶段时长 = 加热保温 soakTime(随厚度,production-data temperParams)+
//     进出炉/风栅常数 20s —— 5mm 玻璃 = 65+20 = 85s(与原固定值一致,向后兼容);
//     4mm → 76s、6mm → 94s,同一订单不同厚度在钢化段真实拉开节奏;
//  ② 高压釜:三段曲线(升压 15s→保压保温 40s→泄压 12s,总 67s)供夹胶线面板化
//     (设备参数面板「工艺阶段」文本行);
//  ③ 充氩浓度:中空线 igpress 充氩基线 90% ± 微调(设备参数面板「充氩浓度」行);
//  ④ forState(state) → fn(piece) → 秒:玻璃级阶段时长钩子(glass-sim 消费,
//     未注入/未知状态回退固定 stageDuration —— 向后兼容);
//  ⑤ 温度曲线联动:temperLoad(th) 厚度加权吸热系数(厚玻璃吸热多,炉温微降),
//     main.js 传给 TempSim.update ctx.temperLoad。
import { temperParams, autoclaveCurve } from './production-data.js';
// U-20 口径贯通:中空/夹胶段节拍由 tempo.js 按厂商口径推算(缺输入 fail-closed)。
//   只 import 纯逻辑模块(零 THREE / 零 DOM),不破坏本模块的 node 可测性。
import { resolveIgTempo, resolveLamTempo } from './tempo.js';

export function normalizeProcSettings(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    enabled: o.enabled !== undefined ? !!o.enabled : true,
    // 钢化进出炉/风栅段常数(秒):soakTime 之外的时间(5mm → 65+20=85 与旧固定值一致)
    temperBase: Number.isFinite(o.temperBase) && o.temperBase >= 0 ? o.temperBase : 20,
    // 充氩浓度基线(%,中空线 igpress)
    argonBase: Number.isFinite(o.argonBase) && o.argonBase > 0 && o.argonBase <= 100 ? o.argonBase : 90,
    // 厚度加权吸热系数(每 +1mm 相对 5mm 的负荷增量,温度曲线联动)
    temperLoadPerMm: Number.isFinite(o.temperLoadPerMm) && o.temperLoadPerMm >= 0 ? o.temperLoadPerMm : 0.15,
    autoclave: o.autoclave && typeof o.autoclave === 'object' ? o.autoclave : autoclaveCurve(),

    // ---------- U-20 新增:中空 / 夹胶段是否采用厂商口径节拍 ----------
    // **默认全部 false** —— 保持 forState 与改前逐字一致(既有 277 条守卫不受影响)。
    // 开启后中空按"(板长+站间距)×60÷线速"推算,夹胶辊压段按厂商口径;
    // 缺任何必要输入则**回退固定时长**并在 snapshot 披露,绝不返回 0。
    igVendorTempo: o.igVendorTempo === true,
    lamVendorTempo: o.lamVendorTempo === true,
    // 中空线速(m/min)与站间距(m)、默认板长(m)。线速**不给就整体回退**
    //   (中空节拍强依赖线速,猜一个数等于编造厂商参数)。
    igLineSpeedMMin: Number.isFinite(o.igLineSpeedMMin) && o.igLineSpeedMMin > 0 ? o.igLineSpeedMMin : null,
    igStationGapM: Number.isFinite(o.igStationGapM) && o.igStationGapM >= 0 ? o.igStationGapM : 1.2,
    igPanelLengthM: Number.isFinite(o.igPanelLengthM) && o.igPanelLengthM > 0 ? o.igPanelLengthM : 1.8,
  };
}

// ---------- 工艺参数表(工厂) ----------
// temper/autoclave 可注入(默认复用 production-data 的 temperParams/autoclaveCurve)。
export function createProcessParams({ settings, temper, autoclave } = {}) {
  const cfg = normalizeProcSettings(settings);
  const temperFn = typeof temper === 'function' ? temper : temperParams;
  const curve = autoclave && typeof autoclave === 'object'
    ? autoclave
    : (typeof autoclave === 'function' ? autoclave() : cfg.autoclave);

  // U-20:最近一次回退原因(IG / LAM 各一)。null = 未回退或该段未启用厂商口径。
  //   存在的意义是**可证伪的披露**:面板能显示"本段用的是固定时长,因为缺线速",
  //   而不是让观众以为这就是厂商节拍。
  let lastIgFallback = null;
  let lastLamFallback = null;

  // 钢化阶段时长(秒):soakTime(随厚度)+ 进出炉常数
  function temperDurationOf(piece) {
    if (!cfg.enabled) return null;
    const th = piece && piece.type && Number.isFinite(piece.type.thickness) ? piece.type.thickness : 5;
    const p = temperFn(th);
    return +(p.soakTime + cfg.temperBase).toFixed(1);
  }

  // 高压釜整段耗时(秒,三段之和;夹胶线节拍参考/面板展示)
  function autoclaveDuration() {
    return (curve.stages || []).reduce((s, st) => s + (st.dur || 0), 0);
  }

  // 高压釜空载停位(工艺不推进时的显示阶段)
  const AUTOCLAVE_IDLE_STAGE = '待机';

  // 高压釜当前工艺阶段(simT 秒 + 夹胶线在制数 → 阶段名;有料时循环走三段曲线)
  // B-6 修复(2026-09-29,§2.6「仿真逻辑失真」):原实现无条件按 simT % total 循环
  //   推进升压/保压/泄压三段工艺,与釜内/夹胶线是否有玻璃**无关** —— 空釜也在跑
  //   整段工艺曲线,不真实(真实高压釜空载不升压)。
  //   现改为由 **夹胶线在制数 load(片)** 驱动:
  //     · load ≤ 0(无玻璃在夹胶线/釜内)→ 工艺停在待机态 AUTOCLAVE_IDLE_STAGE,
  //       不再循环推进(空载视为已泄压完成/待机);
  //     · load > 0(有玻璃在制)→ 按既有三段节奏循环推进(与原行为一致)。
  //   向后兼容:load 缺省(undefined/null,旧调用方/旧测试)→ 视为有料,保持原
  //   循环行为(签名由 (simT) 扩为 (simT, load),旧调用点不需改即可运行)。
  function autoclaveStageAt(simT, load) {
    const stages = curve.stages || [];
    if (!stages.length) return '';
    if (load !== undefined && load !== null) {
      const n = Number(load);
      if (!(n > 0)) return AUTOCLAVE_IDLE_STAGE; // 空载:工艺不推进,停在待机
    }
    const total = stages.reduce((s, st) => s + (st.dur || 0), 0) || 1;
    let t = (simT || 0) % total;
    for (const st of stages) {
      if (t < (st.dur || 0)) return st.name;
      t -= st.dur || 0;
    }
    return stages[stages.length - 1].name;
  }

  // 充氩浓度(%):基线 + 品种微调(演示级;未来可由真实充气量驱动)
  // 出处(2026-11-10 补):GB/T 11944-2012《中空玻璃》要求充气中空玻璃初始氩气
  //   含量 ≥85%,产线以 90% 为充气目标值 → argonBase=90 落在标准区间内。
  //   品种微调(+2)属演示级设定,无逐型号出处,登记 docs/authenticity-params.md §19。
  function argonPct(piece) {
    const tint = piece && piece.type && piece.type.name ? piece.type.name : '';
    const delta = tint.includes('Low-E') || tint.includes('超白') ? 2 : 0; // 高性能膜/超白略高
    return Math.min(99, cfg.argonBase + delta);
  }

  // 厚度加权吸热系数:相对 5mm 的负荷增量(厚玻璃吸热多 → 炉温微降)
  function temperLoad(thickness) {
    const th = Number.isFinite(thickness) ? thickness : 5;
    return +(1 + (th - 5) * cfg.temperLoadPerMm).toFixed(3);
  }

  // ---------- U-20 口径贯通:中空 / 夹胶段接入厂商节拍 ----------
  // 背景:上面 forState 原先只接 TEMPERING,INSULATING(24s)与 LAMINATING(14s)
  //   是**固定值、不随规格变化** —— 大板与小片同节拍,与物理事实不符。
  //   而 `src/simulation/tempo.js` 已能按规格推算(中空 = (板长+站间距)×60÷线速,
  //   1.8m→30s / 2.4m→36s),但那条链的末端此前**没有接到产品上**。
  //
  // 接入原则(**向后兼容是第一约束**):
  //   ① 默认 `igVendorTempo=false` / `lamVendorTempo=false` → forState 行为与改前
  //      **逐字不变**(仍只返回 TEMPERING 钩子),既有 277 条守卫与全部时序断言不受影响;
  //   ② 开启后若 tempo 返回 null(缺线速/缺规格)→ **回退固定时长**并记一次
  //      fallback 原因,绝不返回 0 或负数(那会让玻璃瞬间迁移,是可见的假象);
  //   ③ 中空缺少真实线速时**不猜**:`igLineSpeedMMin` 未给就整体回退固定 24s,
  //      并在 snapshot 里如实标 basis='DEMO_FALLBACK' + 原因,面板可披露。
  //   ④ 夹胶只影响**辊压段**(LAMINATING);高压釜是批次工艺(小时级),不可塞进
  //      秒级阶段时长 —— 这条口径红线在 tempo.js 里已分离,此处不重新合并。

  // 板长(m)。**按玻璃自身尺寸取值**,跨字段三档回退:
  //   ① piece.panelLengthM —— 显式覆盖(测试/外部注入用);
  //   ② piece.height / piece.width —— GlassPiece 的真实字段(米,出厂即带),
  //      取两者较长边作为"进入中空线的板材长度"(玻璃在辊道上以长边顺行进给);
  //   ③ cfg.igPanelLengthM —— 都没有时的演示默认值(1.8 m)。
  //   2026-12-04 修的正是这里:上一版只读 ①,而**全库没有任何产品代码写
  //   panelLengthM**(grep 仅本文件与 tempo.js 命中)⇒ 即使开开关,所有玻璃都吃
  //   默认 1.8 m,"按规格推算"等于没生效 —— 与"equipment.json 零消费"同一类错误。
  function panelLengthOf(piece) {
    const explicit = Number(piece && piece.panelLengthM);
    if (Number.isFinite(explicit) && explicit > 0) return explicit;
    const w = Number(piece && piece.width);
    const h = Number(piece && piece.height);
    const longSide = Math.max(Number.isFinite(w) && w > 0 ? w : 0, Number.isFinite(h) && h > 0 ? h : 0);
    if (longSide > 0) return +longSide.toFixed(4);
    return cfg.igPanelLengthM;
  }

  // 中空单站节拍(秒)。板长来源见 panelLengthOf(玻璃真实尺寸优先,默认值垫底)。
  function igDurationOf(piece) {
    if (!cfg.enabled || !cfg.igVendorTempo) return null;
    const panelLengthM = panelLengthOf(piece);
    const r = resolveIgTempo({
      panelLengthM,
      stationGapM: cfg.igStationGapM,
      lineSpeedMMin: cfg.igLineSpeedMMin,
    });
    if (!r || !(r.secondsPerStation > 0)) {
      lastIgFallback = r && r.reason ? r.reason : 'IG_TEMPO_UNAVAILABLE';
      return null; // 回退固定 24s(glass-sim 的 stageDurationOf 负责)
    }
    lastIgFallback = null;
    return +r.secondsPerStation.toFixed(2);
  }

  // 夹胶辊压段节拍(秒)。仅供 LAMINATING;高压釜另计(不可混入)。
  function lamDurationOf() {
    if (!cfg.enabled || !cfg.lamVendorTempo) return null;
    const r = resolveLamTempo();
    const v = r && r.roller && r.roller.secondsPerSheet;
    if (!(v > 0)) {
      lastLamFallback = 'LAM_TEMPO_UNAVAILABLE';
      return null;
    }
    lastLamFallback = null;
    return +v.toFixed(2);
  }

  // 玻璃级阶段时长钩子:state → fn(piece) → 秒(秒>0 用,否则回退固定时长)
  function forState(state) {
    if (!cfg.enabled) return null;
    if (state === 'TEMPERING') return temperDurationOf;
    if (state === 'INSULATING') return cfg.igVendorTempo ? igDurationOf : null;
    if (state === 'LAMINATING') return cfg.lamVendorTempo ? lamDurationOf : null;
    return null;
  }

  function snapshot() {
    return {
      enabled: cfg.enabled,
      temperBase: cfg.temperBase,
      argonBase: cfg.argonBase,
      temper: { th5: temperDurationOf({ type: { thickness: 5 } }), th4: temperDurationOf({ type: { thickness: 4 } }), th6: temperDurationOf({ type: { thickness: 6 } }) },
      autoclave: { total: autoclaveDuration(), stages: (curve.stages || []).map((s) => ({ name: s.name, dur: s.dur, to: s.to, temp: s.temp })) },
      argon: argonPct({ type: { name: '白玻' } }),
      // U-20:中空/夹胶段的厂商口径状态。basis 三值:
      //   'VENDOR'        —— 已开启且 tempo 推算成功(seconds 为厂商口径值)
      //   'DEMO_FALLBACK' —— 已开启但缺输入,已回退固定时长(reason 说明缺什么)
      //   'DEMO'          —— 未开启厂商口径(沿用固定时长,与改前一致)
      igTempo: {
        basis: !cfg.igVendorTempo ? 'DEMO' : (lastIgFallback ? 'DEMO_FALLBACK' : 'VENDOR'),
        seconds: cfg.igVendorTempo ? (igDurationOf(null) ?? null) : null,
        lineSpeedMMin: cfg.igLineSpeedMMin,
        stationGapM: cfg.igStationGapM,
        // 默认板长(未传 piece 时的兜底值);实际每片按 panelLengthOf() 取自身长边
        panelLengthM: cfg.igPanelLengthM,
        panelLengthSource: 'piece 长边 > piece.panelLengthM > 配置默认',
        reason: lastIgFallback,
      },
      lamTempo: {
        basis: !cfg.lamVendorTempo ? 'DEMO' : (lastLamFallback ? 'DEMO_FALLBACK' : 'VENDOR'),
        seconds: cfg.lamVendorTempo ? (lamDurationOf() ?? null) : null,
        reason: lastLamFallback,
      },
    };
  }

  return { temperDurationOf, autoclaveCurve: curve, autoclaveDuration, autoclaveStageAt, argonPct, temperLoad, forState, snapshot, igDurationOf, lamDurationOf, panelLengthOf };
}
