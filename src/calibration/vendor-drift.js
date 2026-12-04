// IMP-12 厂商参数漂移判定（现场实测 vs 厂商推算）
// ============================================================================
// 作用：把"现场实测回来后，厂商样本推算值漂了多少"变成可计算、可判定的量。
// 回答三个问题：
//   1. 单条：实测值与厂商推算值差多少（绝对/相对），是否在允许带宽内，严重度几级；
//   2. 汇总：最大偏离在哪条、超限几条、按品类各几条（分组计数必须守恒）；
//   3. 结论：这一批比对能不能判"通过"——空集合一律不足以判定，绝不恒通过。
//
// 设计依据：
//   - docs/2026-12-04-设备参数溯源驱动的孪生迭代改进计划.md IMP-12（数据集版本与漂移）；
//   - docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 6.5 节（外推保护）；
//   - src/twin/data-source-label.js 的 SOURCE_LEVELS（DEMO 0.05 / FITTED 0.55 /
//     MEASURED 0.75 / LIVE 0.9）——这是"基准可信度"的唯一定义源，本模块只镜像其数值。
//
// 约束：纯逻辑。零 THREE、零 DOM、零文件 IO、零网络、零 Date.now()、零随机数；
// 同一输入必须产出同一输出（可复现），因此本模块可以直接被 node 单测覆盖。
//
// 口径说明（重要，不要误读）：
//   厂商推算值（VENDOR 口径）在 data-source-label 里映射为 FITTED，属"拟合级"证据，
//   不是实测。所以"允许带宽"只是**初值**：来源越弱带宽越宽，只是承认"我们本来就不准"，
//   并不等于允许偏差合理。现场标定拿到第一批实测后，必须用 bandOverrides 收紧带宽，
//   否则本模块给出的 ok 只说明"没偏离到荒唐的地步"，不说明参数可信。

export const VENDOR_DRIFT_SCHEMA_VERSION = '1.0';

// 基准可信度：镜像 src/twin/data-source-label.js 的 SOURCE_LEVELS.baseConfidence。
// 刻意不 import 上层模块（避免 calibration 依赖 twin），数值一致性由
// scripts/test-vendor-drift.mjs 的单调性断言守住：等级越高，带宽必须越窄。
export const BASIS_CONFIDENCE = Object.freeze({
  DEMO: 0.05,
  FITTED: 0.55,
  MEASURED: 0.75,
  LIVE: 0.9,
});

// 严重度。insufficient 不是"没问题"，而是"没法判"——两者绝不能合并。
export const DRIFT_SEVERITY = Object.freeze({
  OK: 'ok',
  WARN: 'warn',
  CRITICAL: 'critical',
  INSUFFICIENT: 'insufficient',
});

// 结论状态：pass 才算通过；fail 要返工；insufficient 表示样本不足，同样是"不通过"。
export const DRIFT_VERDICT_STATUS = Object.freeze({
  PASS: 'pass',
  FAIL: 'fail',
  INSUFFICIENT: 'insufficient',
});

// 允许带宽的默认推导：relBand = (1 - baseConfidence) / 2，夹在 [0.02, 0.5]。
// 依据：baseConfidence 是"质量未知时的默认可信度"，其补集 (1 - baseConfidence) 是
// "不可信度"；把不可信度的一半作为允许相对偏差，是"承认不确定、但不纵容走样"的折中。
//   DEMO     → 0.475（演示值几乎无依据，带宽最宽）
//   FITTED   → 0.225（厂商推算：本项目当前的主用口径）
//   MEASURED → 0.125
//   LIVE     → 0.05
export const BAND_FLOOR = 0.02;
export const BAND_CEILING = 0.5;

// 记录自身的 confidence 会在此基础上再放宽：high 1.0 / medium 1.5 / low 2.5 倍。
// 理由：同一份厂商资料里，medium/low 记录本来就是二手/经销商页转述，数值更可疑，
// 对它们的"合理性检查"应当更松，否则会把"资料质量差"误报成"参数漂移"。
export const CONFIDENCE_BAND_FACTOR = Object.freeze({ high: 1, medium: 1.5, low: 2.5 });

// 参与漂移比对的数值字段（键名与 vendor-params.generated.js 一致）+ 单位，用于 reason 文案。
export const DRIFTABLE_FIELDS = Object.freeze([
  Object.freeze({ field: 'maxLengthMm', unit: 'mm' }),
  Object.freeze({ field: 'maxWidthMm', unit: 'mm' }),
  Object.freeze({ field: 'minLengthMm', unit: 'mm' }),
  Object.freeze({ field: 'minWidthMm', unit: 'mm' }),
  Object.freeze({ field: 'thicknessMinMm', unit: 'mm' }),
  Object.freeze({ field: 'thicknessMaxMm', unit: 'mm' }),
  Object.freeze({ field: 'installedPowerKva', unit: 'kVA' }),
  Object.freeze({ field: 'installedPowerKw', unit: 'kW' }),
  Object.freeze({ field: 'lineSpeedMMin', unit: 'm/min' }),
  Object.freeze({ field: 'lineLengthM', unit: 'm' }),
  Object.freeze({ field: 'accuracyMm', unit: 'mm' }),
  Object.freeze({ field: 'weightKg', unit: 'kg' }),
  Object.freeze({ field: 'designPressureMpa', unit: 'MPa' }),
  Object.freeze({ field: 'operatingPressureMpa', unit: 'MPa' }),
  Object.freeze({ field: 'designTempC', unit: '℃' }),
  Object.freeze({ field: 'operatingTempC', unit: '℃' }),
  Object.freeze({ field: 'cycleTimeH', unit: 'h' }),
]);

const FIELD_UNITS = new Map(DRIFTABLE_FIELDS.map((item) => [item.field, item.unit]));

export class VendorDriftError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VendorDriftError';
    this.code = code;
  }
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const round = (v, digits = 4) => {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
};
// 相对偏差的百分比显示：保留一位小数，避免 reason 里出现 0.16666666666666666 这种噪声。
const pct = (r) => `${round(r * 100, 1)}%`;

// 默认带宽：由基准可信度反推，再按记录置信度放宽。
export function defaultBand(basis = 'FITTED', confidence = 'high') {
  const key = typeof basis === 'string' ? basis.trim().toUpperCase() : 'FITTED';
  const conf = BASIS_CONFIDENCE[key];
  if (conf === undefined) {
    // 未知档位 fail-closed：按最弱档（DEMO）算带宽，宽一点好过悄悄当成实测。
    return defaultBand('DEMO', confidence);
  }
  const factor = CONFIDENCE_BAND_FACTOR[confidence];
  const confFactor = isNum(factor) ? factor : CONFIDENCE_BAND_FACTOR.low;
  const raw = ((1 - conf) / 2) * confFactor;
  const relBand = Math.min(BAND_CEILING, Math.max(BAND_FLOOR, raw));
  return {
    basis: key,
    confidence: isNum(factor) ? confidence : 'low',
    relBand: round(relBand, 4),
    // 绝对带宽默认为 0：只有相对带宽生效。对"从 0 到 1"的极小量，
    // 相对带宽会失真，调用方可显式给 absBand。
    absBand: 0,
    source: 'default',
    note: '默认带宽由基准可信度反推（(1-baseConfidence)/2 × 置信度系数），仅作初值，需现场标定后收紧',
  };
}

// 带宽解析：默认 → 记录级覆盖 → 调用级覆盖，逐层优先。
export function resolveBand(basis, confidence, override) {
  const base = defaultBand(basis, confidence);
  if (override === undefined || override === null) return base;
  if (!isPlainObject(override)) {
    throw new VendorDriftError('DRIFT_BAND_INVALID', '带宽覆盖必须是对象 {relBand, absBand}');
  }
  const relBand = override.relBand === undefined ? base.relBand : override.relBand;
  const absBand = override.absBand === undefined ? base.absBand : override.absBand;
  if (!isNum(relBand) || relBand < 0 || !isNum(absBand) || absBand < 0) {
    throw new VendorDriftError('DRIFT_BAND_INVALID', '带宽必须是 >= 0 的有限数');
  }
  return {
    ...base,
    relBand: round(relBand, 4),
    absBand: round(absBand, 4),
    source: 'override',
    note: isNum(override.relBand) || isNum(override.absBand)
      ? '调用方显式给定的带宽（优先于默认值）'
      : base.note,
  };
}

// 从厂商快照建基线：把每条设备的每个可漂移字段摊成一行，附上该行的允许带宽。
// 不接受空快照：没有厂商推算值就无从谈漂移，直接抛错而不是返回空基线（空基线会让
// 后续所有比对静默变成"不适用"，最后 verdict 恒真）。
export function createBaseline({ vendorParams, measuredSamples, bandOverrides } = {}) {
  if (!isPlainObject(vendorParams) || !Array.isArray(vendorParams.equipment)) {
    throw new VendorDriftError('DRIFT_BASELINE_INVALID', '建基线需要 vendor-params 快照（含 equipment 数组）');
  }
  if (vendorParams.equipment.length === 0) {
    throw new VendorDriftError('DRIFT_BASELINE_EMPTY', '厂商快照 equipment 为空，无法建立基线');
  }
  const overrides = isPlainObject(bandOverrides) ? bandOverrides : {};

  const entries = [];
  const missingBandKeys = [];
  for (const record of vendorParams.equipment) {
    if (!isPlainObject(record) || typeof record.equipmentId !== 'string') continue;
    for (const { field, unit } of DRIFTABLE_FIELDS) {
      const vendorValue = record[field];
      if (!isNum(vendorValue)) continue;
      // 记录级覆盖优先于调用级默认；键形如 'EQ-LG-A2436.maxLengthMm' 或 'maxLengthMm'
      const override = overrides[`${record.equipmentId}.${field}`] ?? overrides[field];
      const band = resolveBand('FITTED', record.confidence, override);
      if (band.source === 'default') missingBandKeys.push(`${record.equipmentId}.${field}`);
      entries.push({
        equipmentId: record.equipmentId,
        vendorId: record.vendorId ?? null,
        category: record.category ?? '未分类',
        model: record.model ?? null,
        field,
        unit,
        vendorValue,
        vendorBasis: 'FITTED',
        confidence: record.confidence ?? null,
        band,
      });
    }
  }

  const measuredSampleCount = Array.isArray(measuredSamples) ? measuredSamples.length : 0;
  // 2026-12-04 补：此前无实测样本时只是 measuredSampleCount=0，调用方极易把它读成
  //   "基线建好了、只是还没比对"，从而把空集当成默认通过（假绿）。这里给出显式状态位，
  //   让"没有实测可比的基线"成为可判定的机器状态，而不是靠调用方自觉去看计数。
  const hasMeasuredSamples = measuredSampleCount > 0;
  const warnings = [];
  if (entries.length === 0) {
    warnings.push('基线没有任何可漂移字段：厂商快照里缺少数值参数');
  }
  if (!hasMeasuredSamples) {
    warnings.push('未提供现场实测样本：基线只有厂商推算值（FITTED），无从比对漂移，不得据此判定参数可信');
  }

  return {
    schemaVersion: VENDOR_DRIFT_SCHEMA_VERSION,
    sourceSha256: typeof vendorParams.sourceSha256 === 'string' ? vendorParams.sourceSha256 : null,
    vendorSchemaVersion: vendorParams.schemaVersion ?? null,
    retrievedAt: vendorParams.retrievedAt ?? null,
    entries,
    measuredSampleCount,
    hasMeasuredSamples,
    // 'NO_MEASURED'：没有实测样本，基线**不可用于判定**；
    // 'READY'：有实测样本且基线含可比字段，可进入 driftOf/verdict。
    // 'NO_FIELDS'：连厂商数值字段都没有，基线为空。
    dataState: entries.length === 0 ? 'NO_FIELDS' : (hasMeasuredSamples ? 'READY' : 'NO_MEASURED'),
    comparable: entries.length > 0 && hasMeasuredSamples,
    // 有多少行还在用默认带宽：这个数越大，"ok"的说服力越弱，必须如实报出来。
    defaultBandCount: missingBandKeys.length,
    warnings,
  };
}

function findEntry(baseline, measured) {
  if (!isPlainObject(baseline) || !Array.isArray(baseline.entries)) return null;
  const { equipmentId, field } = isPlainObject(measured) ? measured : {};
  return baseline.entries.find((e) => e.equipmentId === equipmentId && e.field === field) || null;
}

// 单条漂移。measured 形如 { equipmentId, field, value, category?, sampleCount? }。
// 任何一种"没法比"的情况都返回 severity='insufficient'，并给出中文原因；
// 绝不把缺失/非法值折成 0 偏差（那等于把"没测"说成"完全一致"）。
export function driftOf(baseline, measured) {
  if (!isPlainObject(measured)) {
    return {
      ok: false,
      severity: DRIFT_SEVERITY.INSUFFICIENT,
      withinBand: null,
      absDelta: null,
      relDelta: null,
      reason: '实测样本格式非法（应为 {equipmentId, field, value}）',
      equipmentId: null,
      field: null,
      category: '未分类',
    };
  }
  const entry = findEntry(baseline, measured);
  if (!entry) {
    return {
      ok: false,
      severity: DRIFT_SEVERITY.INSUFFICIENT,
      withinBand: null,
      absDelta: null,
      relDelta: null,
      reason: `基线中没有 ${measured.equipmentId ?? '(缺 equipmentId)'} 的 ${measured.field ?? '(缺 field)'} 厂商推算值，无从比较`,
      equipmentId: measured.equipmentId ?? null,
      field: measured.field ?? null,
      category: isPlainObject(measured) && typeof measured.category === 'string' ? measured.category : '未分类',
    };
  }

  const value = measured.value;
  if (!isNum(value)) {
    return {
      ok: false,
      severity: DRIFT_SEVERITY.INSUFFICIENT,
      withinBand: null,
      absDelta: null,
      relDelta: null,
      reason: `实测值 ${JSON.stringify(value ?? null)} 不是有限数，无法与厂商推算值 ${entry.vendorValue} ${entry.unit} 比较`,
      equipmentId: entry.equipmentId,
      field: entry.field,
      category: entry.category,
      vendorValue: entry.vendorValue,
      band: entry.band,
    };
  }

  const absDelta = Math.abs(value - entry.vendorValue);
  const relDelta = entry.vendorValue === 0 ? (absDelta === 0 ? 0 : Infinity) : absDelta / Math.abs(entry.vendorValue);
  const { relBand, absBand } = entry.band;
  // 相对带宽与绝对带宽是"或"的关系：任一满足即视为在带内。
  // 这样 absBand 只用于给极小量兜底，不会把正常的相对判据放宽。
  const withinBand = relDelta <= relBand || (absBand > 0 && absDelta <= absBand);

  let severity = DRIFT_SEVERITY.OK;
  if (!withinBand) {
    const nearRel = relDelta <= relBand * 2;
    const nearAbs = absBand > 0 && absDelta <= absBand * 2;
    severity = nearRel || nearAbs ? DRIFT_SEVERITY.WARN : DRIFT_SEVERITY.CRITICAL;
  }

  const sign = value === entry.vendorValue ? '±' : (value > entry.vendorValue ? '+' : '-');
  const reason = withinBand
    ? `实测 ${value} ${entry.unit} 相对厂商推算 ${entry.vendorValue} ${entry.unit} 偏离 ${sign}${pct(relDelta)}（${absDelta} ${entry.unit}），在允许带宽 ${pct(relBand)} 内`
    : `实测 ${value} ${entry.unit} 相对厂商推算 ${entry.vendorValue} ${entry.unit} 偏离 ${sign}${pct(relDelta)}（${absDelta} ${entry.unit}），超出允许带宽 ${pct(relBand)}，严重度 ${severity}`;

  return {
    ok: true,
    equipmentId: entry.equipmentId,
    field: entry.field,
    unit: entry.unit,
    category: entry.category,
    model: entry.model,
    vendorValue: entry.vendorValue,
    measuredValue: value,
    absDelta: round(absDelta, 4),
    relDelta: Number.isFinite(relDelta) ? round(relDelta, 4) : Infinity,
    band: entry.band,
    withinBand,
    severity,
    reason,
  };
}

// 汇总：最大偏离、超限条数、按品类分组。
// byCategory 的计数必须守恒（各组之和 = total），这是"分类没漏项"的唯一可验证保证。
export function aggregateDrift(drifts) {
  const list = Array.isArray(drifts) ? drifts.filter((d) => isPlainObject(d)) : [];
  const byCategory = {};
  const counts = { ok: 0, warn: 0, critical: 0, insufficient: 0 };
  const exceeded = [];
  let maxRel = null;

  for (const drift of list) {
    const category = typeof drift.category === 'string' && drift.category ? drift.category : '未分类';
    if (!byCategory[category]) {
      byCategory[category] = { total: 0, ok: 0, warn: 0, critical: 0, insufficient: 0 };
    }
    const bucket = byCategory[category];
    bucket.total += 1;
    const severity = drift.severity === DRIFT_SEVERITY.OK
      || drift.severity === DRIFT_SEVERITY.WARN
      || drift.severity === DRIFT_SEVERITY.CRITICAL
      ? drift.severity
      : DRIFT_SEVERITY.INSUFFICIENT;
    bucket[severity] += 1;
    counts[severity] += 1;

    if (severity === DRIFT_SEVERITY.WARN || severity === DRIFT_SEVERITY.CRITICAL) {
      exceeded.push({
        equipmentId: drift.equipmentId ?? null,
        field: drift.field ?? null,
        category,
        severity,
        relDelta: drift.relDelta ?? null,
      });
    }
    if (isNum(drift.relDelta) && (maxRel === null || drift.relDelta > maxRel.relDelta)) {
      maxRel = {
        equipmentId: drift.equipmentId ?? null,
        field: drift.field ?? null,
        category,
        relDelta: drift.relDelta,
        severity,
      };
    }
  }

  const categoryTotals = Object.values(byCategory).reduce((sum, b) => sum + b.total, 0);

  return {
    schemaVersion: VENDOR_DRIFT_SCHEMA_VERSION,
    total: list.length,
    ...counts,
    maxRelDelta: maxRel,
    exceeded,
    exceededCount: exceeded.length,
    byCategory,
    // 守恒自检：分类合计必须等于总数，否则说明有样本按品类被吞掉了。
    categorySum: categoryTotals,
    categorySumConserved: categoryTotals === list.length,
  };
}

// 结论机器码：中文文案会改，机器码不会。界面/报告只认 code，文案仅供参考展示。
// NO_DATA 与 ALL_INSUFFICIENT 必须分开：前者是"还没采集"，后者是"采集了但一条都比不了"，
// 两者都不可判通过，但处置动作完全不同（去采集 / 去查字段对不上）。
export const DRIFT_VERDICT_CODES = Object.freeze({
  NO_DATA: 'DRIFT_NO_DATA',
  ALL_INSUFFICIENT: 'DRIFT_ALL_INSUFFICIENT',
  CRITICAL: 'DRIFT_CRITICAL',
  WARN: 'DRIFT_WARN',
  PASS: 'DRIFT_PASS',
});

// 一句话结论。空集合与全 insufficient 都必须判"不足以定论"，不通过。
export function verdict(drifts) {
  const list = Array.isArray(drifts) ? drifts.filter((d) => isPlainObject(d)) : [];
  if (list.length === 0) {
    return {
      status: DRIFT_VERDICT_STATUS.INSUFFICIENT,
      code: DRIFT_VERDICT_CODES.NO_DATA,
      pass: false,
      reason: '没有可比对的漂移样本（实测集为空），不足以判定参数是否漂移',
      counts: { ok: 0, warn: 0, critical: 0, insufficient: 0 },
    };
  }
  const agg = aggregateDrift(list);
  const counts = { ok: agg.ok, warn: agg.warn, critical: agg.critical, insufficient: agg.insufficient };
  if (agg.critical > 0) {
    return {
      status: DRIFT_VERDICT_STATUS.FAIL,
      code: DRIFT_VERDICT_CODES.CRITICAL,
      pass: false,
      reason: `${agg.critical} 条参数严重超带宽（最大相对偏离 ${pct(agg.maxRelDelta ? agg.maxRelDelta.relDelta : 0)}），需重新标定`,
      counts,
    };
  }
  if (agg.warn > 0) {
    return {
      status: DRIFT_VERDICT_STATUS.FAIL,
      code: DRIFT_VERDICT_CODES.WARN,
      pass: false,
      reason: `${agg.warn} 条参数超出允许带宽（最大相对偏离 ${pct(agg.maxRelDelta ? agg.maxRelDelta.relDelta : 0)}），需复核`,
      counts,
    };
  }
  if (agg.ok === 0) {
    return {
      status: DRIFT_VERDICT_STATUS.INSUFFICIENT,
      code: DRIFT_VERDICT_CODES.ALL_INSUFFICIENT,
      pass: false,
      reason: `${agg.insufficient} 条样本全部无法比对，不足以判定`,
      counts,
    };
  }
  return {
    status: DRIFT_VERDICT_STATUS.PASS,
    code: DRIFT_VERDICT_CODES.PASS,
    pass: true,
    reason: `${agg.ok} 条参数均在允许带宽内（最大相对偏离 ${pct(agg.maxRelDelta ? agg.maxRelDelta.relDelta : 0)}）`,
    counts,
  };
}

// ---------------------------------------------------------------------------
// 附：两版快照的逐字段差异（改进计划 IMP-12 原文条款：新增/删除/修改清单）
// 复用 drift.js 的"逐字段对比"思路，但这里比的是厂商快照，不是校准参数集，
// 所以字段口径独立：每条「修改」必须同时带旧值与新值，只报"变了"无法复核。
export function diffSnapshots(prev, next) {
  const read = (snap) => {
    if (!isPlainObject(snap) || !Array.isArray(snap.equipment)) {
      throw new VendorDriftError('DRIFT_SNAPSHOT_INVALID', '快照对比需要含 equipment 数组的对象');
    }
    const map = new Map();
    for (const record of snap.equipment) {
      if (isPlainObject(record) && typeof record.equipmentId === 'string') map.set(record.equipmentId, record);
    }
    return map;
  };
  const before = read(prev);
  const after = read(next);

  const added = [];
  const removed = [];
  const modified = [];
  let unchanged = 0;

  for (const [id, record] of after) {
    if (!before.has(id)) {
      added.push(id);
      continue;
    }
    const oldRecord = before.get(id);
    const keys = new Set([...Object.keys(oldRecord), ...Object.keys(record)]);
    let changed = false;
    for (const key of keys) {
      const oldValue = oldRecord[key];
      const newValue = record[key];
      if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue;
      changed = true;
      modified.push({ equipmentId: id, field: key, prevValue: oldValue ?? null, nextValue: newValue ?? null });
    }
    if (!changed) unchanged += 1;
  }
  for (const id of before.keys()) {
    if (!after.has(id)) removed.push(id);
  }

  return {
    schemaVersion: VENDOR_DRIFT_SCHEMA_VERSION,
    prevSha256: typeof prev.sourceSha256 === 'string' ? prev.sourceSha256 : null,
    nextSha256: typeof next.sourceSha256 === 'string' ? next.sourceSha256 : null,
    added,
    removed,
    modified,
    unchanged,
    // 每条修改都带旧值，这条不变量由测试守住（缺旧值的修改无法复核，等同没报）。
    modifiedHavePrevValue: modified.every((m) => Object.prototype.hasOwnProperty.call(m, 'prevValue')),
  };
}

export const fieldUnit = (field) => FIELD_UNITS.get(field) ?? null;
