// U-20 产能与能耗核算 · 旁路入口(不修改 main.js,不占用 dt-boot.js)
// ---------------------------------------------------------------------------
// 背景(本轮修的缺陷):src/simulation/capacity.js 在产品侧被引用 **0 次** ——
//   模块写好了、单测过了,运行时一行都不走。它的上游 energy-model.js 的
//   energyPerM2() 同样没有产品侧消费点(EnergySim 自己乘了压缩比)。本文件是
//   这两个模块的**第一处产品侧调用点**,把结论渲染成面板并挂到 window.__CAPACITY__。
//
// 设计:
//   · 独立 module script(在 main.js 之后加载),等 __GLASS_SIM__ / __CLOCK__ /
//     __ENERGY__ 就绪后挂载面板;任何异常吞掉写进 __CAPACITY__.lastError,不阻断主场景。
//   · 产能是**静态设计能力**(厂商快照 → 周期产能 × 装载率 / 装机 ÷ 单位电耗),一次算好;
//     能耗强度是**动态读数**(EnergySim 累计 kWh ÷ 累计㎡),每秒刷新。
//   · demoTimeScale **显式传**:取自 SIM.energy.intensity.demoTimeScale(18.2)。
//     不传就会被 energyPerM2 抛 TypeError —— 这是刻意的 fail-closed,不许默认 1
//     (默认 1 会把"演示节奏压缩"造成的口径失真藏起来)。
//   · 与 src/twin/operations-insight.js 的运营瓶颈**不互相覆盖**:面板内写明口径差异
//     (设计能力 vs 运行态等待),两边各自回答不同问题。
import { capacityPerHour, bottleneck, energyPerM2ByCategory } from './simulation/capacity.js';
import { energyPerM2 } from './simulation/energy-model.js';
import { SIM } from './config/simulation-config.js';
import { createCapPanel } from './ui/cap-panel.js';

// 装载率:兰迪金钢Ⅱ A2436 厂商给定条件(白玻 5mm、65% 装载)—— 条件不是常量,
//   所以必须显式传出,不能靠 capacityPerHour 的默认值(它没有默认值,只有抛错)。
const LOADING_RATIO = 0.65;

// 参与核算的工序。品类名用**数据集正式名**(scope='category':只取该名自己的记录),
//   避免「中空线(封胶机) 13 kW」把「中空线 37.5 kW」的中位数拉到 25 kW —— 这是
//   energy-model 明确警告过的"归一名 ≠ 可合并统计"。
const CATEGORY_INPUTS = Object.freeze([
  {
    id: '钢化',
    label: '钢化',
    query: '钢化',
    // 功率路径用**演示标定值** 320 kW(SIM.kpi.energy.equip['钢化'],与
    //   SIM.energy.intensity.basis.realCapacityM2PerH 的派生式同源);
    //   不传则取厂商装机 median 875 kW —— 那是铭牌上限,反算产能为"上限参考"。
    overrides: Object.freeze({ powerKw: SIM.kpi.energy.equip['钢化'] }),
  },
  {
    id: '中空',
    label: '中空',
    query: '中空线',
    // 厂商容量单位是「秒/周期(双中空900×600,热熔胶)」:周期面积 = 2 × 0.9 × 0.6 = 1.08 ㎡。
    //   不给则节拍路径的 m²/h 为 null(模块不猜周期面积)。
    overrides: Object.freeze({ areaPerCycleM2: 2 * 0.9 * 0.6 }),
  },
  {
    id: '夹胶',
    label: '夹胶',
    query: '夹胶高压釜',
    // 夹胶段:数据集只有「夹胶高压釜」(批次工艺,置信度 medium,不过 high 门槛)
    //   → 功率路径缺依据;也无周期产能字段 → 两条路径都不可算。面板如实显示"不可算",
    //   不计入瓶颈比较(不臆造)。
    overrides: Object.freeze({}),
  },
]);

const fmt = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '—');

let started = false;
let panel = null;
let timer = null;
const state = { tick: 0, lastError: null, capacity: null, energy: null };

function computeCapacity() {
  const rows = [];
  const entries = [];
  for (const input of CATEGORY_INPUTS) {
    try {
      const res = capacityPerHour(input.query, { loadingRatio: LOADING_RATIO, ...input.overrides });
      const cycle = res.cyclePath.m2PerH;
      const power = res.powerPath.m2PerH;
      const used = power != null ? power : cycle;
      const detailBits = [];
      detailBits.push(`节拍 ${fmt(cycle)}`);
      detailBits.push(`功率 ${fmt(power)}`);
      // 功率路径的分母(工序单位电耗)随行标注:'产能是按哪一档电耗算的'必须可追溯
      if (res.energyPerM2 && res.energyPerM2.known) detailBits.push(`${res.energyPerM2.value} kWh/㎡`);
      if (res.consistent === false) detailBits.push(`两路径差 ${res.ratio} 倍`);
      // 不可算时把模块自己给的两条路径依据原样抬上来(不写"无数据"这种无信息的兜底)
      const detail = used == null
        ? `节拍：${res.cyclePath.basis}；功率：${res.powerPath.basis}`
        : detailBits.join(' · ');
      rows.push({
        id: input.id,
        label: input.label,
        cycleM2H: cycle,
        powerM2H: power,
        consistent: res.consistent,
        headline: used != null ? `${fmt(used)} ㎡/h` : '不可算',
        detail,
        warn: res.consistent === false,
      });
      entries.push({ category: input.query, ...input.overrides });
    } catch (e) {
      rows.push({
        id: input.id,
        label: input.label,
        cycleM2H: null,
        powerM2H: null,
        consistent: null,
        headline: '不可算',
        detail: String(e && e.message ? e.message : e).slice(0, 40),
        warn: true,
      });
    }
  }
  let bn = null;
  try {
    bn = bottleneck(entries, { loadingRatio: LOADING_RATIO });
  } catch (e) {
    bn = { bottleneck: null, table: [], reason: String(e && e.message ? e.message : e) };
  }
  // 工序单位电耗区间(节能审查意见)—— 供面板披露"产能用的是哪一档电耗"与行业对照
  const energyRanges = ['钢化', '中空', '夹胶'].map((cat) => {
    const e = energyPerM2ByCategory(cat);
    return {
      label: cat,
      min: e.min,
      max: e.max,
      value: e.value,
      inSensibleBand: e.inSensibleBand,
      source: e.source,
    };
  });
  const b = bn.bottleneck;
  return {
    rows,
    energyRanges,
    loadingRatio: LOADING_RATIO,
    bottleneck: b
      ? {
        category: b.category,
        inputCategory: b.inputCategory,
        m2PerH: b.m2PerH,
        pathUsed: b.pathUsed,
        reason: b.category === '钢化'
          ? '钢化为必经工序 ⇒ 全厂产能上限（设计口径）'
          : '设计能力最紧的一段（厂商样本口径）',
      }
      : { category: null, reason: bn.reason || '无可用产能数据，不臆造瓶颈' },
    table: bn.table,
    excluded: rows.filter((r) => r.headline === '不可算').map((r) => r.label),
    demoTimeScale: SIM.energy.intensity.demoTimeScale,
    industryRange: SIM.energy.intensity.industryRange,
  };
}

function computeEnergy() {
  const es = window.__ENERGY__;
  if (!es || typeof es.snapshot !== 'function') return null;
  const snap = es.snapshot();
  const kwh = snap && snap.electric ? snap.electric.kwh : null;
  const areaM2 = snap && snap.intensity ? snap.intensity.m2 : null;
  if (!Number.isFinite(kwh) || !Number.isFinite(areaM2)) return null;
  // demoTimeScale 显式传入:缺失必抛(模块刻意 fail-closed,禁止默认 1)
  return energyPerM2({
    kwh,
    areaM2,
    demoTimeScale: SIM.energy.intensity.demoTimeScale,
    industryRange: SIM.energy.intensity.industryRange,
    demoRange: SIM.energy.intensity.demoRange,
  });
}

function refresh() {
  try {
    state.tick += 1;
    if (!state.capacity) state.capacity = computeCapacity();
    state.energy = computeEnergy();
    if (panel) panel.update({ ...state.capacity, energy: state.energy });
    if (window.__CAPACITY__) {
      window.__CAPACITY__.tick = state.tick;
      window.__CAPACITY__.capacity = state.capacity;
      window.__CAPACITY__.energy = state.energy;
    }
    return state.capacity;
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    if (window.__CAPACITY__) window.__CAPACITY__.lastError = state.lastError;
    return null;
  }
}

async function boot() {
  if (started) return;
  started = true;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    if (window.__GLASS_SIM__ && window.__CLOCK__ && window.__ENERGY__ && document.body) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!window.__GLASS_SIM__ || !window.__CLOCK__) {
    window.__CAPACITY__ = { ready: false, lastError: 'GLASS_SIM/CLOCK 未就绪' };
    return;
  }
  try {
    panel = createCapPanel();
    window.__CAPACITY__ = {
      ready: true,
      tick: 0,
      capacity: null,
      energy: null,
      lastError: null,
      loadingRatio: LOADING_RATIO,
      demoTimeScale: SIM.energy.intensity.demoTimeScale,
      // 供真机探针在浏览器内直接验证 fail-closed(缺 demoTimeScale 必抛)
      energyPerM2,
      capacityPerHour,
      panel,
      refresh,
      stop: () => { if (timer) clearInterval(timer); timer = null; },
    };
    refresh();
    timer = setInterval(refresh, 1000);
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    window.__CAPACITY__ = { ready: false, lastError: state.lastError };
  }
}

boot();
