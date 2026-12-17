// IMP-08(2026-12-04)产能模型 —— 产能反算与单位电耗
//
// 目的:把"产能"从一个拍脑袋的常数,变成**两条互相独立的推算路径**,并让两条路径
//   彼此校验(不一致就报出来,不允许静默取平均):
//     路径 A(功率路径):装机功率 kW ÷ 该工序单位电耗 kWh/m² = m²/h
//     路径 B(节拍路径):厂商公布的周期产能(炉/小时、秒/炉、m²/h)× 装载率 = m²/h
//   两条路径的比值超过容差 → 返回 { consistent:false, reason },由调用方决定如何披露。
//
// 定位:纯逻辑 —— 零 THREE / 零 DOM / 零文件 IO / 零 Date.now(),node 直接 import。
//
// 口径纪律:
//   · **装载率必须显式传入**(兰迪 A2436 的 65% 是厂商给定条件,不是常量):
//     缺省时**抛错**而不是默认 100% —— 默认 100% 会让产能凭空放大 1/0.65 ≈ 1.54 倍。
//   · 装机容量是铭牌上限,用它反算得的是"能力上限产能",不是实测产能;所以路径 A 用它
//     算出的产能只作**上限参考**,与路径 B(厂商公布周期产能)对照时容差要允许"上限高于
//     实际"这一方向,但两边差出一个量级就必须报警。
//   · 分工序单位电耗来自节能审查意见(佛山高明/三水/南海),与厂商数据集的"装机容量"是
//     **两类证据**,不得混为一谈:前者是"运行能耗",后者是"铭牌上限"。
//   · F-27 口径委托(2026-12-17):「原始记录 → 可用产能」的解析(单位分类 kind、主口径 primary、
//     前提 premiseRaw/condition、备选口径 alternatives、警告 warnings)唯一事实源是
//     src/twin/equipment-profile.js 的 parseCapacity。本模块此前自己又写了一套数字/单位正则,
//     把括号里的前提整段丢掉("22-24 炉/小时(白玻5mm,65%装载)" 只剩 22~24)——与"跨口径永不共表"
//     红线冲突。现在本模块只保留「按品类汇总 / 瓶颈排序」这一层,解析全部委托 equipment-profile。
import { VENDOR_PARAMS } from '../config/vendor-params.generated.js';
import { POWER_FACTOR, equipmentPowerKw, vendorCandidates, resolveCategory } from './energy-model.js';
import {
  CAPACITY_KINDS, parseCapacity, parseCapacityRanges, classifyCapacityUnit,
} from '../twin/equipment-profile.js';

/**
 * 分工序单位电耗区间(kWh/m²)—— 来源:佛山高明/三水/南海玻璃深加工项目节能审查意见
 * (与本项目 simulation-config.js 内既有注释同源,见 docs/authenticity-params.md §11/§12)。
 * · 钢化:2.61~3.2(单工序,连续炉);
 * · 中空:0.26~0.286(合片/压合/立洗,工序能耗本身很小);
 * · 夹胶:2.789~3.27(含高压釜批次电耗摊到面积)。
 */
export const ENERGY_PER_M2 = Object.freeze({
  钢化: Object.freeze({
    min: 2.61, max: 3.2,
    source: '佛山高明/三水/南海节能审查意见(钢化工序 2.61~3.2 kWh/m²)',
  }),
  中空: Object.freeze({
    min: 0.26, max: 0.286,
    source: '佛山高明/三水/南海节能审查意见(中空工序 0.26~0.286 kWh/m²)',
  }),
  夹胶: Object.freeze({
    min: 2.789, max: 3.27,
    source: '佛山高明/三水/南海节能审查意见(夹胶工序 2.789~3.27 kWh/m²,含高压釜批次电耗摊算)',
  }),
});

/** IMP-08 验收口径:工序单位电耗"合理带"2~4 kWh/m²(超出**警告**,不判错 —— 玻璃品种影响大) */
export const SENSIBLE_BAND = Object.freeze([2, 4]);

const round = (v, n = 3) => {
  const p = 10 ** n;
  return Math.round(v * p) / p;
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * 分工序单位电耗(区间 + 中值 + 出处)。
 * opts.basis:'min'|'mid'(默认)|'max' —— 取值档位必须显式,避免"用区间中点冒充实测"。
 * 返回:{ category(归一名), input(原始入参), known, reason, min, max, mid, value, basis, source,
 *        inSensibleBand, warning }
 *   品类名同时接受工位简称(`钢化`)与数据集正式名(`钢化炉`)—— 与 energy-model 的别名表同源;
 *   reason 区分两种"没有区间":'UNKNOWN_CATEGORY'(名字没对上)/ 'NO_ENERGY_RANGE'(名字对但未登记区间)。
 */
export function energyPerM2ByCategory(category, opts = {}) {
  const rc = resolveCategory(category);
  const key = rc.key || null;
  const row = key ? ENERGY_PER_M2[key] : null;
  if (!row) {
    return {
      category: key, input: rc.input, known: false,
      reason: key ? 'NO_ENERGY_RANGE' : 'UNKNOWN_CATEGORY',
      min: null, max: null, mid: null, value: null, basis: null, source: null,
      inSensibleBand: false,
      warning: key
        ? `未登记该工序的单位电耗区间(${key});须显式传 kwhPerM2,不默认猜测`
        : `未知品类(${rc.input}):既不在工位映射表也没有别名 —— 拼写错还是新品类?若确是真实工序,须显式传 kwhPerM2 并在映射表登记(不默认猜测)`,
    };
  }
  const basis = opts.basis || 'mid';
  const mid = round((row.min + row.max) / 2, 4);
  const value = basis === 'min' ? row.min : basis === 'max' ? row.max : mid;
  const inSensibleBand = value >= SENSIBLE_BAND[0] && value <= SENSIBLE_BAND[1];
  return {
    category: key,
    input: rc.input,
    known: true,
    reason: null,
    min: row.min,
    max: row.max,
    mid,
    value,
    basis,
    source: row.source,
    inSensibleBand,
    warning: inSensibleBand ? null
      : `工序单位电耗 ${value} kWh/m² 超出 ${SENSIBLE_BAND[0]}~${SENSIBLE_BAND[1]} 合理带(仅警告:中空等轻工序本就远低于全工序均值)`,
  };
}

// 本轮口径解析已全部委托 equipment-profile(F-27);这里只做"权威 kind → 本模块旧字段名"的映射。
const UNIT_KIND_BY_CAPACITY_KIND = Object.freeze({
  [CAPACITY_KINDS.FURNACE_PER_HOUR]: 'cyclesPerHour',
  [CAPACITY_KINDS.SECONDS_PER_CYCLE]: 'secondsPerCycle',
  [CAPACITY_KINDS.AREA_PER_HOUR]: 'm2PerHour',
  [CAPACITY_KINDS.SHEETS_PER_HOUR]: 'sheetsPerHour',
});

/**
 * 厂商产能数值解析(兼容导出):返回数值包络 {min,max,mid,raw}。
 * 委托 equipment-profile 的 parseCapacityRanges(与 parseCapacity 同一套数值段解析),
 * 本模块不再自带数字正则。⚠ 跨段聚合只用于兼容旧调用方;产能换算(capacityPerHour)
 * 只用权威 parseCapacity 的 primary(带前提),不得拿本函数的聚合包络做跨口径比较。
 */
export function parseCapacityValue(capacityValue) {
  if (capacityValue == null) return null;
  const segs = parseCapacityRanges(capacityValue);
  if (segs.length === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const seg of segs) {
    if (seg.range.min < min) min = seg.range.min;
    if (seg.range.max > max) max = seg.range.max;
  }
  return { min, max, mid: (min + max) / 2, raw: capacityValue };
}

/**
 * 把厂商 capacity_unit 归一化为"周期/小时"或"m²/h"。
 * 委托 equipment-profile 的 classifyCapacityUnit(同一套 CAPACITY_KINDS 分类),本模块不再自写单位正则。
 * 单位**不互换**(数据集 README §2):秒/炉 → 3600/秒 = 炉/h;炉/h → 原值;m²/h → 直接给面积。
 */
export function parseCapacityUnit(capacityUnit) {
  if (capacityUnit == null) return null;
  return UNIT_KIND_BY_CAPACITY_KIND[classifyCapacityUnit(String(capacityUnit))] || null;
}

/**
 * 产能反算:功率路径 + 节拍路径,并断言两者量级一致性。
 *
 * @param {string} category 工序名(钢化/中空/夹胶/磨边/…)
 * @param {object} opts
 * @param {number} opts.loadingRatio   **必填**,装载率(如兰迪 A2436 的 0.65);缺省抛错
 * @param {number} [opts.powerKw]      功率路径的功率(默认取厂商装机容量 median;
 *                                     若给演示标定值(如 320),可对照"演示口径产能")
 * @param {number} [opts.kwhPerM2]     单位电耗(默认取 ENERGY_PER_M2 中值)
 * @param {number} [opts.glassAreaM2]  单片玻璃面积(用于 片/h 换算;不给则片口径为 null)
 * @param {string} [opts.equipmentId]  节拍路径取哪条记录(默认:该品类中产能字段最全的一条)
 * @param {number} [opts.bedAreaM2]    炉膛/台面最大装载面积(默认由记录 max 尺寸派生)
 * @param {number} [opts.areaPerCycleM2] 每个周期的玻璃面积(秒/周期单位必须显式给,否则节拍路径 m²/h 为 null)
 * @param {'min'|'mid'|'max'} [opts.cycleBasis] 周期产能取值档位(默认 mid)
 * @param {number} [opts.tolerance]    一致性容差(比值带 [1/tol, tol],默认 1.5)
 * @param {number} [opts.powerFactor]  功率因数假设(仅 kVA→kW 用)
 * @param {Array}  [opts.records]      记录源(测试注入)
 *
 * 返回的 cyclePath 携带权威口径(F-27):capacityKind(口径类型)、premiseRaw(厂商前提原文)、
 *   condition(结构化前提)、alternatives(备选口径,如 Low-E)、warnings;顶层 premiseRaw 与之同源。
 */
export function capacityPerHour(category, opts = {}) {
  const {
    loadingRatio,
    glassAreaM2 = null,
    equipmentId = null,
    bedAreaM2 = null,
    areaPerCycleM2 = null,
    cycleBasis = 'mid',
    tolerance = 1.5,
    powerFactor = POWER_FACTOR,
    kwhPerM2 = null,
    records = VENDOR_PARAMS.equipment,
  } = opts;

  // 装载率必须显式:缺省默认 100% 会把产能凭空放大 1/0.65 ≈ 1.54 倍
  if (typeof loadingRatio !== 'number' || !Number.isFinite(loadingRatio) || loadingRatio <= 0 || loadingRatio > 1) {
    throw new RangeError(`capacityPerHour: loadingRatio(装载率)必须显式传入 (0,1] 内的数(收到 ${loadingRatio});`
      + '禁止默认 100%,厂商给定的 65% 是条件不是常量');
  }

  // ⓪ 品类名归一(内部简称 / 数据集正式品类名都接受);未知品类直接抛错,不静默降级
  const rc = resolveCategory(category);
  if (!rc.key) {
    throw new RangeError(`capacityPerHour: 未知品类(${rc.input})—— 既不在工位映射表也没有别名;`
      + '拼写错还是新品类?须显式登记,禁止静默返回"无产能"');
  }
  const cat = rc.key;

  // ① 单位电耗(功率路径分母)
  const epm = kwhPerM2 != null
    ? { category: cat, known: true, reason: null, value: kwhPerM2, min: kwhPerM2, max: kwhPerM2, mid: kwhPerM2, basis: 'explicit', source: '调用方显式传入', inSensibleBand: kwhPerM2 >= SENSIBLE_BAND[0] && kwhPerM2 <= SENSIBLE_BAND[1], warning: null }
    : energyPerM2ByCategory(cat);
  if (!epm.known && kwhPerM2 == null) {
    throw new RangeError(`capacityPerHour: 工序 ${cat} 无登记的单位电耗区间,须显式传 kwhPerM2(不默认猜测)`);
  }

  // ② 厂商记录与满炉面积(用**用户原始入参**归一的 pool:查正式品类名只取该名自己的记录,
  //   查工位简称才取整组 —— 避免"封胶机 1 条"被"中空线 10 条"污染)
  const eq = equipmentPowerKw(category, { records, powerFactor, strategy: 'median' });
  const vc = vendorCandidates(category, { records, powerFactor });
  const pool = vc.pool;
  let rec = null;
  if (equipmentId) rec = pool.find((r) => r.equipmentId === equipmentId) || null;
  // 默认:产能口径经权威 parseCapacity 可解析(单位已识别且主口径有数值)的一条
  if (!rec) rec = pool.find((r) => parseCapacity(r).primary !== null) || null;
  if (!rec && eq.candidates.length > 0) rec = pool.find((r) => r.equipmentId === eq.candidates[0].equipmentId) || null;

  let bed = bedAreaM2;
  if (!(bed > 0)) {
    if (rec && rec.maxLengthMm > 0 && rec.maxWidthMm > 0) bed = (rec.maxLengthMm / 1000) * (rec.maxWidthMm / 1000);
    else bed = null; // 未公布装载尺寸 → 不猜
  }

  // ③ 路径 A:功率 → 产能
  const kw = Number.isFinite(opts.powerKw) ? opts.powerKw : eq.kw;
  const powerPath = kw == null
    ? { kw: null, kwhPerM2: epm.value, m2PerH: null, sheetsPerH: null, basis: '无功率依据(厂商装机容量缺失)', usable: false }
    : {
      kw: round(kw, 3),
      kwSource: Number.isFinite(opts.powerKw) ? '调用方显式传入(如演示标定值)' : `厂商装机容量 ${eq.strategy}(n=${eq.stats ? eq.stats.count : 0})`,
      kwhPerM2: epm.value,
      kwhPerM2Source: epm.source,
      m2PerH: round(kw / epm.value, 2),
      sheetsPerH: glassAreaM2 > 0 ? round(kw / epm.value / glassAreaM2, 2) : null,
      basis: `功率路径:${round(kw, 3)} kW ÷ ${epm.value} kWh/m²`,
      usable: true,
    };

  // ④ 路径 B:节拍 → 产能(口径解析全部委托 equipment-profile.parseCapacity,本模块不复写解析)
  const parsed = rec ? parseCapacity(rec) : null;
  const cap = parsed && parsed.primary ? parsed.primary.range : null;
  const unitKind = parsed ? (UNIT_KIND_BY_CAPACITY_KIND[parsed.kind] || null) : null;
  const premiseRaw = parsed ? parsed.premiseRaw : '';
  const condition = parsed && parsed.primary ? parsed.primary.condition : null;
  let cyclePath = {
    equipmentId: rec ? rec.equipmentId : null,
    capacityValue: rec ? rec.capacityValue ?? null : null,
    capacityUnit: rec ? rec.capacityUnit ?? null : null,
    unitKind,
    capacityKind: parsed ? parsed.kind : null,
    premiseRaw,
    condition,
    alternatives: parsed ? parsed.alternatives : [],
    warnings: parsed ? parsed.warnings : [],
    cyclesPerH: null,
    m2PerH: null,
    sheetsPerH: null,
    basis: rec ? '厂商记录无可用产能字段' : '该工序无可比厂商记录',
    usable: false,
  };
  if (rec && !cap && parsed.kind === CAPACITY_KINDS.UNKNOWN && rec.capacityUnit) {
    // 有数值也有单位,但单位不在权威 CAPACITY_KINDS 内 → 明确说"单位未识别",不冒充"无产能字段"
    cyclePath.basis = `节拍路径:capacity_unit 未识别为可换算单位(${rec.capacityUnit})`;
  }
  if (rec && cap) {
    const v = cycleBasis === 'min' ? cap.min : cycleBasis === 'max' ? cap.max : cap.nominal;
    const premiseNote = premiseRaw ? `(前提:${premiseRaw})` : '';
    let cyclesPerH = null;
    let m2PerH = null;
    let sheetsPerH = null;
    let basis = '';
    if (unitKind === 'cyclesPerHour') {
      cyclesPerH = v;
      m2PerH = bed > 0 ? round(v * bed * loadingRatio, 2) : null;
      basis = `节拍路径:${v} 炉/h${premiseNote} × 满炉 ${bed == null ? '?' : round(bed, 3)} m² × 装载率 ${loadingRatio}`;
    } else if (unitKind === 'secondsPerCycle') {
      cyclesPerH = round(3600 / v, 3);
      const perCycle = areaPerCycleM2 > 0 ? areaPerCycleM2 : (bed > 0 ? bed : null);
      m2PerH = perCycle > 0 ? round(cyclesPerH * perCycle * loadingRatio, 2) : null;
      basis = `节拍路径:${v} 秒/周期${premiseNote} → ${cyclesPerH} 周期/h × ${perCycle == null ? '?' : round(perCycle, 3)} m²/周期`
        + (areaPerCycleM2 > 0 ? '' : '(周期面积按满炉面积估计,厂商未公布 → 精度受限)');
    } else if (unitKind === 'm2PerHour') {
      m2PerH = round(v * loadingRatio, 2);
      cyclesPerH = null;
      basis = `节拍路径:厂商直接给出 ${v} m²/h${premiseNote} × 装载率 ${loadingRatio}`;
    } else if (unitKind === 'sheetsPerHour') {
      sheetsPerH = round(v, 2);
      m2PerH = glassAreaM2 > 0 ? round(v * glassAreaM2, 2) : null;
      basis = `节拍路径:厂商给出 ${v} 片/h${premiseNote}`;
    } else {
      basis = `节拍路径:capacity_unit 未识别为可换算单位(${rec.capacityUnit})`;
    }
    if (sheetsPerH == null && m2PerH != null && glassAreaM2 > 0) sheetsPerH = round(m2PerH / glassAreaM2, 2);
    cyclePath = {
      equipmentId: rec.equipmentId,
      model: rec.model,
      capacityValue: rec.capacityValue ?? null,
      capacityUnit: rec.capacityUnit ?? null,
      unitKind,
      capacityKind: parsed.kind,
      premiseRaw,
      condition,
      alternatives: parsed.alternatives || [],
      warnings: parsed.warnings || [],
      cyclesPerH: cyclesPerH == null ? null : round(cyclesPerH, 3),
      m2PerH,
      sheetsPerH,
      basis,
      usable: m2PerH != null,
    };
  }

  // ⑤ 量级一致性(两条独立路径互证;不一致要报,不掩盖、不取平均)
  let ratio = null;
  let consistent = null;
  let reason = null;
  if (powerPath.m2PerH != null && cyclePath.m2PerH != null && cyclePath.m2PerH > 0) {
    ratio = round(powerPath.m2PerH / cyclePath.m2PerH, 3);
    consistent = ratio >= 1 / tolerance && ratio <= tolerance;
    if (!consistent) {
      reason = `功率路径 ${powerPath.m2PerH} m²/h 与节拍路径 ${cyclePath.m2PerH} m²/h 相差 ${ratio} 倍,`
        + `超出容差 [${round(1 / tolerance, 3)}, ${tolerance}]:`
        + '装机功率是铭牌上限(含备用容量/同时系数未打折),用它反算的产能恒高于厂商周期产能;'
        + '差到量级差说明该功率不是该工序的实际运行功率,不能当"产能"用';
    }
  } else {
    reason = '至少一条路径不可用,无法互证(不推测一致)';
  }

  return {
    category: cat, // 归一名(内部工位简称)
    inputCategory: rc.input, // 原始入参(可能是数据集正式品类名,如"钢化炉")
    matchedVia: rc.matchedVia,
    loadingRatio,
    bedAreaM2: bed == null ? null : round(bed, 4),
    glassAreaM2: glassAreaM2 == null ? null : glassAreaM2,
    energyPerM2: epm,
    wattsBasis: '装机容量 = 铭牌上限(非实测运行功率);功率路径产能据此为上限参考',
    // 厂商节拍口径前提原文(与 cyclePath.premiseRaw 同源;'' 表示该记录无前提说明 → 不得当"通用值"横比)
    premiseRaw: cyclePath.premiseRaw,
    powerPath,
    cyclePath,
    consistent,
    ratio,
    tolerance,
    reason,
  };
}

/**
 * 瓶颈工序识别:产能最小者即瓶颈(**钢化是全线必经工序,其产能即全厂产能上限**)。
 *
 * @param {Array<string|object>} categories 工序名数组,或 { category, ...capacityPerHour 覆盖参数 }
 * @param {object} opts 所有工序共用的 capacityPerHour 参数(如 loadingRatio、glassAreaM2)
 * @returns {{bottleneck:object|null, table:Array, reason:string|null}}
 *   · 空表 → bottleneck 为 null 且 reason 明确写"空表"(绝不返回"第一项"冒充瓶颈)。
 */
export function bottleneck(categories, opts = {}) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return { bottleneck: null, table: [], reason: '空表:无工序可比较(不存在瓶颈)' };
  }
  const table = [];
  for (const entry of categories) {
    const item = typeof entry === 'string' ? { category: entry } : entry;
    const res = capacityPerHour(item.category, { ...opts, ...item, category: undefined });
    const m2 = res.powerPath.m2PerH != null ? res.powerPath.m2PerH : res.cyclePath.m2PerH;
    table.push({
      category: res.category, // 归一名
      inputCategory: item.category, // 原始入参(可为数据集正式品类名)
      m2PerH: m2,
      sheetsPerH: res.powerPath.sheetsPerH != null ? res.powerPath.sheetsPerH : res.cyclePath.sheetsPerH,
      consistent: res.consistent,
      ratio: res.ratio,
      pathUsed: res.powerPath.m2PerH != null ? 'powerPath' : 'cyclePath',
    });
  }
  const usable = table.filter((r) => Number.isFinite(r.m2PerH));
  if (usable.length === 0) {
    return { bottleneck: null, table, reason: '全部工序产能不可算(缺功率/缺节拍依据),不臆造瓶颈' };
  }
  let bn = usable[0];
  for (const r of usable) if (r.m2PerH < bn.m2PerH) bn = r;
  return { bottleneck: bn, table, reason: null };
}
