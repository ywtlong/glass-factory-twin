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

  // 玻璃级阶段时长钩子:state → fn(piece) → 秒(秒>0 用,否则回退固定时长)
  function forState(state) {
    if (!cfg.enabled) return null;
    if (state === 'TEMPERING') return temperDurationOf;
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
    };
  }

  return { temperDurationOf, autoclaveCurve: curve, autoclaveDuration, autoclaveStageAt, argonPct, temperLoad, forState, snapshot };
}
