// IMP-07(2026-12-04)能耗模型 —— 把 KPI 面板里"手工标定的单台设备功率"
//   接回**厂商装机容量快照**(src/config/vendor-params.generated.js),使每个功率值
//   都能回答三个可证伪的问题:
//     ① 厂商区间是多少(min / max / median / p25 / p75,以及样本条数);
//     ② 模型值落在区间第几分位(positionInRange 0~1;低于下沿 → 0,高于上沿 → 1);
//     ③ 哪些记录被采纳、哪些被排除(排除原因必须写出来,不许静默丢弃)。
//
// 定位:纯逻辑 —— 零 THREE / 零 DOM / 零文件 IO / 零 Date.now(),node 直接 import。
//   本模块**不读** SIM 配置(不产生"配置 → 模型 → 配置"的回环):功率参数一律由调用方
//   显式传入,默认值只用于"厂商侧取值",不覆盖演示侧标定值。
//
// 口径纪律(已核准,不许"顺手修正"):
//   · **kVA ≠ kW**。功率因数是**显式假设**(POWER_FACTOR = 0.8),不是实测值;任何
//     kVA → kW 换算都必须乘它,并把"这是假设"写进返回值的 assumption 字段。
//   · 装机容量是**铭牌上限**(installed),不是实际运行功率;模型功率必须 ≤ 装机容量
//     (物理约束,由 plantPowerKw 的 upperBoundKw 与其自身 breakdown 供测试断言)。
//   · **字段缺失 = 无厂商依据 = null,绝不填 0**。填 0 会让"没查到"伪装成"查到 0 kW",
//     这是本项目最忌讳的静默伪造。
//   · 置信度默认**只消费 high**(数据集 README §2:low 禁止入模,medium 需显式 opt-in),
//     排除的条数与原因一并返回。
//   · 单位电耗 kWh/m² 是**比值型指标**:演示把投料节奏压缩近 20 倍,演示口径与真实口径
//     必须**两个都返回**(见 energyPerM2),否则面板无法标注基准、也无法守卫"演示节奏
//     不被悄悄改变"。
import { VENDOR_PARAMS } from '../config/vendor-params.generated.js';

/**
 * 功率因数(POWER_FACTOR)—— **假设值,非实测**。
 * 依据:kVA 是视在功率(S = √3·U·I),kW 是有功功率(P = S·cosφ)。玻璃厂感性负载
 *   占比高(风机、水泵、变压器),行业惯例 cosφ ≈ 0.8(补偿后 0.9+)。本演示取 0.8
 *   **保守下限**,使"kVA×0.8"得到的 kW 偏大 → 反算产能偏大 → 结论偏乐观,
 *   属于"宁可高估能力也不虚报"的方向;真实值须现场功率因数表实测后替换。
 */
export const POWER_FACTOR = 0.8;

/** 置信度等级(数值越大越可信;默认门槛 = high) */
const CONFIDENCE_RANK = { high: 3, medium: 2, low: 1 };

/**
 * 演示工位(中文状态名)→ 厂商数据集品类(category)映射。
 * · vendorCategories 为空 = **该工位在数据集里没有可比的装机容量记录**(不是 0 kW);
 * · note 说明为什么可比 / 不可比 —— "不可比"必须写清楚是"上限参考"还是"口径不同"。
 */
export const CATEGORY_VENDOR_MAP = Object.freeze({
  待切割: Object.freeze({
    vendorCategories: Object.freeze([]),
    note: '上片台/翻片机构:数据集仅有产品线确认(银锐"上下片"),无独立装机容量记录 → 无厂商依据',
  }),
  切割: Object.freeze({
    vendorCategories: Object.freeze(['切割机', '切割线']),
    note: '切割机/切割线装机容量(保留价 363 EVO 24 kVA 等);切割线记录只确认产品线,无装机容量',
  }),
  磨边: Object.freeze({
    vendorCategories: Object.freeze(['磨边机', '四边磨线']),
    note: '磨边机/四边磨线;四边磨线(GDTM)只确认型号,无装机容量记录',
  }),
  清洗: Object.freeze({
    vendorCategories: Object.freeze(['清洗机']),
    note: '清洗机:数据集仅有 1 条(风刀式),未公布装机容量 → 无厂商依据',
  }),
  钢化: Object.freeze({
    vendorCategories: Object.freeze(['钢化炉']),
    note: '走式/连续钢化炉装机容量(kVA 与 kW 混刊,统一按 POWER_FACTOR 折算到 kW 后合并统计)',
  }),
  中空: Object.freeze({
    vendorCategories: Object.freeze(['中空线', '中空线(封胶机)']),
    note: '中空线含封胶机;中空线多为"秒/周期"产能口径,装机容量只有 2 条公布',
  }),
  夹胶: Object.freeze({
    vendorCategories: Object.freeze(['夹胶高压釜', '夹胶切割机']),
    note: '夹胶段:数据集只公布**高压釜**装机(批次工艺,55~188 kW)与夹胶切割机(无装机容量);'
      + '辊压段无厂商记录 → 釜容量只作**上限参考**,不可与辊压即时功率横比',
  }),
  成品: Object.freeze({
    vendorCategories: Object.freeze([]),
    note: '成品区无工艺设备(输送/理片),不参与能耗模型 → 无厂商依据',
  }),
  // 独立品类键(方案 A):光伏连续炉**不并入** 钢化 主组 —— 两条记录是 2.5/3.2mm 光伏玻璃
  //   连续线(GX1G26-60/42,4300~5800 kW),与走式钢化炉(中位 875 kW)差一个数量级,
  //   且产能口径是 m²/h 而非"炉/小时"。并组会把钢化区间上沿从 5000 拉到 5800、污染
  //   min/median/p25/p75 —— 这是"不同工艺不可横比",不是"可接受的有损映射"。
  光伏连续: Object.freeze({
    vendorCategories: Object.freeze(['钢化炉(光伏连续)']),
    note: '光伏玻璃连续钢化炉:装机 4300~5800 kW、产能口径 m²/h(全线电耗),'
      + '与走式钢化炉(炉/小时,中位 875 kW)**不可横比**;单独统计,只作上限参考,不并入 钢化 主组',
    comparableWith: null,
  }),
});

/** 取记录的有功功率(kW):优先 kW 原值,其次 kVA × 功率因数;**都没有 → null**。 */
export function recordPowerKw(record, { powerFactor = POWER_FACTOR } = {}) {
  if (!record || typeof record !== 'object') return null;
  if (typeof record.installedPowerKw === 'number' && Number.isFinite(record.installedPowerKw)) {
    return record.installedPowerKw;
  }
  if (typeof record.installedPowerKva === 'number' && Number.isFinite(record.installedPowerKva)) {
    const f = Number.isFinite(powerFactor) ? powerFactor : POWER_FACTOR;
    return round(record.installedPowerKva * f, 3);
  }
  return null; // 缺失 = 无厂商依据(不是 0)
}

const round = (v, n = 3) => {
  const p = 10 ** n;
  return Math.round(v * p) / p;
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** 中位数(偶数条取中间两值均值)。空数组 → null(不返回 0) */
export function median(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** 线性插值分位数(q ∈ 0~1);空数组 → null */
export function quantile(values, q) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 1) return s[0];
  const i = (s.length - 1) * clamp01(q);
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

/**
 * 品类**别名表**(数据集正式品类名 → 工位名)。
 * 为什么要:模型内部工位名是简称(`钢化` / `切割` / `磨边` / `中空` / `夹胶`),
 *   数据集 `category` 字段是正式名(`钢化炉` / `切割机` / `磨边机` / `中空线` / `夹胶高压釜`…)。
 *   任何调用方拿着 `record.category` 回头问"这个品类厂商区间多少"都会走到正式名 ——
 *   若不做归一,vendorCandidates 会静默返回空 pool + known:false,**把"名字没对上"
 *   伪装成"厂商没有公布数据"**(本项目最典型的静默失败)。
 *
 * 生成方式:从 CATEGORY_VENDOR_MAP 的 vendorCategories **反向自动生成**(单一事实源,
 *   不手写第二遍,避免两处漂移)。数据集每个正式品类名都必须在某个键的 vendorCategories
 *   里出现一次 —— 漏登记会直接让 vendorCandidates 报 UNKNOWN_CATEGORY(不会静默空串池)。
 *
 * ⚠️ 归一到同一个键**不等于**能合并统计(2026-12-04 复核):
 *   同一键下有多个正式名时(切割/磨边/中空/夹胶),**按正式名查询只返回该名自己的记录**,
 *   按工位简称查询才返回整组 —— 见 vendorCandidates 的 scope 字段。
 */
export const CATEGORY_ALIASES = Object.freeze((() => {
  const out = Object.create(null);
  for (const [key, map] of Object.entries(CATEGORY_VENDOR_MAP)) {
    for (const vc of map.vendorCategories) if (!out[vc]) out[vc] = key;
  }
  return out;
})());

/**
 * 品类名归一:内部简称 与 数据集正式品类名 都可解析。
 * @returns {{key:string|null, input:string, reason:string|null, matchedVia:'key'|'alias'|null,
 *            scope:'group'|'category'|null}}
 *   · reason = 'UNKNOWN_CATEGORY' —— 名字根本不在映射表里(拼写错/新品类)→ 调用方应报错或披露
 *   · reason = null             —— 已解析,继续看 vendorCandidates 的 NO_VENDOR_RECORDS
 *   · scope  = 'group'(内部工位简称,取整组)/ 'category'(数据集正式品类名,只取该名自己的记录)
 */
export function resolveCategory(name) {
  const input = typeof name === 'string' ? name.trim() : name;
  if (typeof input !== 'string' || input === '') {
    return { key: null, input, reason: 'UNKNOWN_CATEGORY', matchedVia: null, scope: null };
  }
  if (Object.prototype.hasOwnProperty.call(CATEGORY_VENDOR_MAP, input)) {
    return { key: input, input, reason: null, matchedVia: 'key', scope: 'group' };
  }
  const hit = CATEGORY_ALIASES[input];
  if (hit) {
    return { key: hit, input, reason: null, matchedVia: 'alias', scope: 'category' };
  }
  return { key: null, input, reason: 'UNKNOWN_CATEGORY', matchedVia: null, scope: null };
}

/**
 * 该品类厂商装机容量的候选清单 + 统计。
 * opts: {
 *   records      —— 记录源(默认厂商快照;测试可注入构造记录)
 *   minConfidence—— 'high'(默认)| 'medium' | 'low'
 *   powerFactor  —— 覆盖默认功率因数假设
 * }
 * 返回:{ category(归一名), input(原始入参), known, reason, matchedVia, scope,
 *        vendorCategories, bySubCategory:[{category,count}], pool:[...],
 *        candidates:[...], excluded:[{equipmentId,reason}], stats }
 *   · scope —— 'group':入参是工位简称(如 `钢化`/`中空`),pool = 该组全部子品类记录;
 *              'category':入参是数据集正式品类名(如 `中空线(封胶机)`),pool **只含该名自己的记录**。
 *     ⚠️ 这条规则是 2026-12-04 复核强加的:此前"归一到同一组"直接把整组 pool 返回,
 *        查 `钢化炉(光伏连续)` 拿到 41 条(实为 2 条)、查 `中空线(封胶机)` 拿到 11 条(实为 1 条),
 *        组内不同工艺互相污染统计。**归一名 ≠ 可合并统计**。
 *   · pool —— 该品类**全部**记录(含无装机容量的);
 *   · candidates —— 有装机容量且过置信度门槛的记录(每项带 kw / kwSource);
 *   · excluded —— 被排除的记录 + 明确原因(缺失 / 置信度不足);
 *   · reason —— 机器判据,两种"空"必须可区分:
 *       'UNKNOWN_CATEGORY'  名字没对上(拼写错/未登记品类)→ 调用方应报错;
 *       'NO_VENDOR_RECORDS' 名字对了但数据集确实没有该品类记录 → 才是真正"无厂商依据"。
 */
export function vendorCandidates(category, opts = {}) {
  const {
    records = VENDOR_PARAMS.equipment,
    minConfidence = 'high',
    powerFactor = POWER_FACTOR,
  } = opts;
  const rc = resolveCategory(category);
  if (!rc.key) {
    // 名字没对上:pool 为空是**解析失败**,不是"厂商没数据"
    return {
      category: null, input: rc.input, known: false, reason: 'UNKNOWN_CATEGORY', matchedVia: null,
      scope: null, vendorCategories: [], bySubCategory: [], pool: [], candidates: [], excluded: [], stats: null,
    };
  }
  const map = CATEGORY_VENDOR_MAP[rc.key];
  // 按正式名查询 → 只取该名自己的记录;按工位简称查询 → 取整组(见 scope 注释)
  const pool = rc.scope === 'category'
    ? records.filter((r) => r.category === rc.input)
    : records.filter((r) => map.vendorCategories.includes(r.category));
  const bySubCategory = map.vendorCategories.map((c) => ({
    category: c,
    count: records.filter((r) => r.category === c).length,
  }));
  const noSource = map.vendorCategories.length === 0 || pool.length === 0;
  if (noSource) {
    return {
      category: rc.key, input: rc.input, known: false, reason: 'NO_VENDOR_RECORDS', matchedVia: rc.matchedVia,
      scope: rc.scope, vendorCategories: [...map.vendorCategories], bySubCategory,
      note: map.note, pool: [], candidates: [], excluded: [], stats: null,
    };
  }
  const rankFloor = CONFIDENCE_RANK[minConfidence] ?? CONFIDENCE_RANK.high;
  const candidates = [];
  const excluded = [];
  for (const r of pool) {
    const kw = recordPowerKw(r, { powerFactor });
    if (kw === null) {
      excluded.push({ equipmentId: r.equipmentId, model: r.model, reason: '无装机容量字段(缺失 ≠ 0)' });
      continue;
    }
    const rank = CONFIDENCE_RANK[r.confidence] ?? 0;
    if (rank < rankFloor) {
      excluded.push({ equipmentId: r.equipmentId, model: r.model, reason: `置信度 ${r.confidence} 低于门槛 ${minConfidence}` });
      continue;
    }
    candidates.push({
      equipmentId: r.equipmentId,
      vendorId: r.vendorId,
      model: r.model,
      category: r.category,
      installedPowerKva: typeof r.installedPowerKva === 'number' ? r.installedPowerKva : null,
      installedPowerKw: typeof r.installedPowerKw === 'number' ? r.installedPowerKw : null,
      kw,
      kwSource: typeof r.installedPowerKw === 'number' ? 'kw' : 'kva×功率因数',
      confidence: r.confidence,
      sourceType: r.sourceType,
      sourceUrl: r.sourceUrl ?? null,
    });
  }
  const values = candidates.map((c) => c.kw);
  const stats = values.length === 0 ? null : {
    count: values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    median: round(median(values), 3),
    p25: round(quantile(values, 0.25), 3),
    p75: round(quantile(values, 0.75), 3),
  };
  return {
    category: rc.key, input: rc.input, known: true, reason: null, matchedVia: rc.matchedVia,
    scope: rc.scope,
    vendorCategories: [...map.vendorCategories], bySubCategory, note: map.note,
    pool, candidates, excluded, stats,
  };
}

/** 一个数值相对厂商区间的位置:{positionInRange(0~1), relation, gapKw} */
function positionOf(min, max, value) {
  const span = max - min;
  if (value < min) return { positionInRange: 0, relation: 'below', gapKw: round(min - value, 3) };
  if (value > max) return { positionInRange: 1, relation: 'above', gapKw: round(value - max, 3) };
  // 区间退化(单条样本/同值)时位置无意义,取中点 0.5 并由 relation 标明"在区间内"
  return { positionInRange: span === 0 ? 0.5 : round(clamp01((value - min) / span), 4), relation: 'inside', gapKw: 0 };
}

/**
 * **模型值**相对厂商区间的位置(IMP-07 验收④的核心:位置可算、可证伪)。
 * 与 equipmentPowerKw 的区别:equipmentPowerKw 回答"厂商侧取值是多少",
 * 本函数回答"**我们模型里的那个数**(如钢化 320 kW)落在厂商区间第几分位"。
 *
 * @param {string} category 工位名
 * @param {number} value    模型中该工位的功率 kW
 * @param {object} [opts]   { minConfidence, records, powerFactor }
 */
export function vendorPosition(category, value, opts = {}) {
  const vc = vendorCandidates(category, opts);
  if (!vc.stats) {
    return {
      category: vc.category, input: vc.input, value, stats: null, reason: vc.reason,
      positionInRange: null, relation: null, gapKw: null,
    };
  }
  const p = positionOf(vc.stats.min, vc.stats.max, value);
  return { category: vc.category, input: vc.input, value, stats: vc.stats, reason: null, ...p };
}

/**
 * 从厂商装机容量取该品类的"模型功率"。
 *
 * opts:{
 *   strategy      —— 'median'(默认)|'max'|'min'|'specific'|'byCapacityBand'
 *   equipmentId   —— strategy='specific' 时必填(按 equipmentId 精确取)
 *   band          —— strategy='byCapacityBand' 时必填 {min,max}(按 kW 档位筛选)
 *   minConfidence —— 置信度门槛,默认 high
 *   powerFactor   —— 覆盖功率因数假设
 *   records       —— 记录源(测试注入)
 * }
 *
 * 返回:{
 *   category(归一名), input(原始入参), reason(null=成功;否则见下), kw(null 表示无厂商依据),
 *   basis, assumption, strategy,
 *   equipmentId(被选中记录;中位数插值时 null), candidates, stats, excluded,
 *   positionInRange(0~1), relation('below'|'inside'|'above'), gapKw(越界距离,0 表示在区间内)
 * }
 * 说明:kw 为 null 时 positionInRange / relation / gapKw 全为 null —— 无区间可比。
 *   reason 用来区分"为什么没有值",禁止混为一谈:
 *     'UNKNOWN_CATEGORY'  —— 品类名没对上(拼写错/未登记)→ 调用方应报错或披露,不是"厂商没数据";
 *     'NO_VENDOR_RECORDS' —— 品类名对了,但数据集确实没有该品类记录(真·无厂商依据);
 *     'NO_POWER_FIELD'    —— 有记录,但无一条过置信度门槛且公布装机容量;
 *     'BAND_EMPTY' / 'SPECIFIC_NOT_FOUND' —— 筛选条件没有命中。
 * ⚠️ 本函数的 positionInRange 描述的是**厂商侧取值**(median/max/specific 选出来的那个数)的位置;
 *    "我们模型里的 320 kW 落在第几分位"请用 vendorPosition(category, modelKw) —— 两者语义不同。
 * ⚠️ category 参数同时接受内部工位简称(`钢化`)与数据集正式品类名(`钢化炉`)—— 见 CATEGORY_ALIASES。
 */
export function equipmentPowerKw(category, opts = {}) {
  const {
    strategy = 'median',
    equipmentId = null,
    band = null,
    minConfidence = 'high',
    powerFactor = POWER_FACTOR,
    records = VENDOR_PARAMS.equipment,
  } = opts;

  const vc = vendorCandidates(category, { records, minConfidence, powerFactor });
  const base = {
    category: vc.category, input: vc.input, matchedVia: vc.matchedVia ?? null,
    strategy,
    powerFactor,
    assumption: `kVA→kW 采用功率因数假设 cosφ=${powerFactor}(非实测;见 POWER_FACTOR 注释)`,
    candidates: vc.candidates.map((c) => ({ equipmentId: c.equipmentId, model: c.model, kw: c.kw, confidence: c.confidence })),
    excluded: vc.excluded,
    stats: vc.stats,
    note: vc.note ?? null,
  };

  // 两种"空"必须可区分(否则"名字没对上"会被误读成"厂商没公布"):reason 见下,basis 为面向人的标签
  const none = (reason, basis) => ({
    ...base, kw: null, equipmentId: null, reason, basis,
    positionInRange: null, relation: null, gapKw: null,
  });
  if (vc.reason === 'UNKNOWN_CATEGORY') return none('UNKNOWN_CATEGORY', 'unknown-category');
  if (!vc.known) {
    // NO_VENDOR_RECORDS:品类名对了,但数据集确实没有该品类记录
    return none('NO_VENDOR_RECORDS', 'no-vendor-record');
  }
  if (vc.candidates.length === 0) {
    return none('NO_POWER_FIELD', vc.pool.length === 0 ? 'no-vendor-record' : 'no-vendor-basis-within-threshold');
  }

  const pool = strategy === 'byCapacityBand' && band
    ? vc.candidates.filter((c) => c.kw >= band.min && c.kw <= band.max)
    : vc.candidates;
  if (pool.length === 0) return none('BAND_EMPTY', 'band-empty');

  const stats = {
    count: pool.length,
    min: Math.min(...pool.map((c) => c.kw)),
    max: Math.max(...pool.map((c) => c.kw)),
    median: round(median(pool.map((c) => c.kw)), 3),
    p25: round(quantile(pool.map((c) => c.kw), 0.25), 3),
    p75: round(quantile(pool.map((c) => c.kw), 0.75), 3),
  };

  let kw = null;
  let pickedId = null;
  if (strategy === 'specific') {
    const hit = pool.find((c) => c.equipmentId === equipmentId);
    if (!hit) {
      return none('SPECIFIC_NOT_FOUND', 'specific-not-found');
    }
    kw = hit.kw;
    pickedId = hit.equipmentId;
  } else if (strategy === 'max') {
    kw = stats.max;
    pickedId = pool.find((c) => c.kw === stats.max).equipmentId;
  } else if (strategy === 'min') {
    kw = stats.min;
    pickedId = pool.find((c) => c.kw === stats.min).equipmentId;
  } else { // median(默认)—— 中位数插值时不落在单条记录上,equipmentId 置 null(不冒充某台设备)
    kw = stats.median;
    pickedId = pool.some((c) => c.kw === stats.median) ? pool.find((c) => c.kw === stats.median).equipmentId : null;
  }

  const pos = positionOf(stats.min, stats.max, kw);
  return {
    ...base,
    stats,
    kw: round(kw, 3),
    equipmentId: pickedId,
    reason: null,
    basis: strategy === 'specific' ? '厂商装机容量(指定型号)' : `厂商装机容量(${strategy} → ${stats.count} 条样本)`,
    positionInRange: pos.positionInRange,
    relation: pos.relation,
    gapKw: pos.gapKw,
  };
}

/**
 * 全厂电功率(纯函数,参数全显式)。
 * **复用既有语义**(src/data/kpi.js / src/data/energy.js 逐位一致):
 *   · 基础负载 base + 持续运行负载 constantKw(AGV + 堆垛机);
 *   · 工位:count <= 0 → 设备停机,不计功率(既有的 `if (n <= 0) continue`);
 *   · 否则 load = min(1, count / fullSheets),功率 = kw × (idleFrac + (1 - idleFrac) × load),
 *     即"待机段 + 负载段"。
 *
 * @param {object} p
 * @param {number} p.base        基础负载 kW(照明/空调/公辅)
 * @param {number} p.constantKw  持续运行负载 kW(AGV + 堆垛机)
 * @param {Array}  p.items       [{ name, kw, count, loadFrac? }] —— kw = null 的项自动跳过并记入 skipped
 * @param {number} p.idleFrac    待机功耗占额定功率比
 * @param {number} p.fullSheets  "满载"参考片数
 * @param {number} [p.loadFrac]  全局负载率覆盖(不传则按 count/fullSheets 计算)
 * @returns {{kw:number, baseKw:number, constantKw:number, equipmentKw:number,
 *            breakdown:Array, upperBoundKw:number, skipped:Array}}
 */
export function plantPowerKw({ base = 0, constantKw = 0, items = [], idleFrac = 0.3, fullSheets = 8, loadFrac = null } = {}) {
  if (!(idleFrac >= 0 && idleFrac <= 1)) throw new RangeError(`plantPowerKw: idleFrac 必须在 [0,1] 内(收到 ${idleFrac})`);
  if (!(fullSheets > 0)) throw new RangeError(`plantPowerKw: fullSheets 必须为正(收到 ${fullSheets})`);
  if (!Array.isArray(items)) throw new TypeError('plantPowerKw: items 必须是数组');

  let equipmentKw = 0;
  let upperBoundKw = 0;
  const breakdown = [];
  const skipped = [];
  for (const it of items) {
    const name = it && it.name != null ? it.name : '(未命名)';
    const kw = it && typeof it.kw === 'number' && Number.isFinite(it.kw) ? it.kw : null;
    if (kw === null) { skipped.push({ name, reason: 'kw 缺失(无厂商依据),不按 0 计入' }); continue; }
    const count = Number.isFinite(it.count) ? it.count : 0;
    if (count <= 0) { breakdown.push({ name, kw, count, load: 0, contribution: 0, idle: false }); continue; } // 停机,不计功率(既有语义)
    const load = Number.isFinite(it.loadFrac) ? clamp01(it.loadFrac)
      : (Number.isFinite(loadFrac) ? clamp01(loadFrac) : Math.min(1, count / fullSheets));
    const contribution = kw * (idleFrac + (1 - idleFrac) * load);
    equipmentKw += contribution;
    upperBoundKw += kw; // 铭牌上限(物理约束:contribution ≤ kw)
    breakdown.push({ name, kw, count, load: round(load, 4), contribution: round(contribution, 3), idle: false });
  }
  return {
    kw: round(base + constantKw + equipmentKw, 3),
    baseKw: base,
    constantKw,
    equipmentKw: round(equipmentKw, 3),
    breakdown,
    upperBoundKw: round(upperBoundKw + base + constantKw, 3),
    skipped,
  };
}

const judgeRange = (range, value) => {
  const [min, max] = range;
  const inRange = value >= min && value <= max;
  const deviation = inRange ? 0 : round(value < min ? min - value : value - max, 4);
  return {
    range: [min, max],
    inRange,
    deviation,
    relation: value < min ? 'below' : value > max ? 'above' : 'inside',
  };
};

/**
 * 单位电耗 kWh/m² —— **两个口径都返回**(演示口径 + 真实口径)。
 *
 * 为什么必须两个:演示把投料节奏压缩近 20 倍(spawn.interval 6 s/片),直接用演示累计
 *   kWh ÷ 演示累计 m² 会得到 ≈0.22 kWh/m²,比行业真值(3.63~4.39)低一个数量级 ——
 *   这是**口径失真**而非模型错。面板必须能标注"演示 1:N 折算",同时守卫"演示节奏
 *   不被悄悄改变"(演示口径要留在 demoRange 内)。
 *
 * @param {object} p
 * @param {number} p.kwh            累计耗电 kWh(分子,按时间积分)
 * @param {number} p.areaM2         累计成品面积 m²(分母,按件计)
 * @param {number} p.demoTimeScale  演示时间压缩比(必填,正数;禁止默认 1 —— 默认 1 会把
 *                                  口径失真藏起来,面板也就无法标注基准)
 * @param {number[]} [p.industryRange] 行业参考区间(默认 3.63~4.39,全工序钢化成品)
 * @param {number[]} [p.demoRange]     演示口径期望区间(默认 0.13~0.32)
 */
export function energyPerM2({
  kwh, areaM2, demoTimeScale, industryRange = [3.63, 4.39], demoRange = [0.13, 0.32],
} = {}) {
  if (typeof kwh !== 'number' || !Number.isFinite(kwh) || kwh < 0) {
    throw new TypeError(`energyPerM2: kwh 必须是 ≥0 的有限数(收到 ${kwh})`);
  }
  if (typeof areaM2 !== 'number' || !Number.isFinite(areaM2) || areaM2 < 0) {
    throw new TypeError(`energyPerM2: areaM2 必须是 ≥0 的有限数(收到 ${areaM2})`);
  }
  if (typeof demoTimeScale !== 'number' || !Number.isFinite(demoTimeScale) || demoTimeScale <= 0) {
    throw new TypeError('energyPerM2: demoTimeScale 必须显式传入正数(收到 '
      + `${demoTimeScale});禁止默认 1 —— 那会把演示节奏压缩造成的口径失真隐藏掉`);
  }
  const demoBasis = areaM2 > 0 ? kwh / areaM2 : 0; // 无产出 → 0(与 EnergySim 语义一致,不外推)
  const realBasis = demoBasis * demoTimeScale;
  const industry = judgeRange(industryRange, round(realBasis, 4));
  const demo = judgeRange(demoRange, round(demoBasis, 4));
  const scaleNote = Number.isFinite(demoTimeScale) && demoTimeScale !== 1
    ? `演示节奏 1:${demoTimeScale}(演示 1 s ≈ 真实 ${demoTimeScale} s);演示口径不可直接对标行业`
    : '演示时间压缩比为 1:演示口径与真实口径相同(仅在演示节奏未被压缩时成立)';
  return {
    demoBasis: round(demoBasis, 4),
    realBasis: round(realBasis, 4),
    scale: demoTimeScale,
    kwh,
    areaM2,
    industry, // 真实口径 vs 行业区间
    demo,     // 演示口径 vs 演示区间
    inRange: industry.inRange,   // 顶层便利字段(面板判据)
    deviation: industry.deviation,
    basisNote: areaM2 > 0 ? scaleNote : '无成品产出(m²=0):单位电耗不做外推,显示 --',
  };
}
