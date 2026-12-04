// 参数漂移监控(DT-310)。
// 依据 04-离线校准与效果验证详细设计 第 3.3 节(CalibratedParameterSet)、第 6.5 节(外推保护)、
// 第 15 章风险表("未解释基线漂移"是硬约束之一)与 06-验收矩阵 DT-310"新数据批次可比较"。
//
// 比较两个参数集时不猜"哪个更好",只回答三类事实并把风险显式标出来:
//   1. 数值漂移:逐参数、逐数字叶子算相对漂移,取最大者作为该参数漂移;超阈值即 blocked;
//   2. 适用范围漂移:设备/工序/厚度区间/班次/订单类型变化;
//      范围变化但版本号没升,视为"悄悄改了适用面",直接 blocked;
//   3. 版本与来源漂移:参数版本、模型版本、生命周期状态、证据来源(DEMO/MEASURED/FITTED)。
//      来源从实测/拟合退化成 DEMO 视为证据降级,blocked(否则等于用演示值替换实测值)。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO;不读写文件、不取当前时间。

export const DRIFT_CODES = Object.freeze({
  INPUT_INVALID: 'CAL_DRIFT_INPUT_INVALID',
  VALUE_THRESHOLD_EXCEEDED: 'CAL_DRIFT_VALUE_THRESHOLD_EXCEEDED',
  AGGREGATE_THRESHOLD_EXCEEDED: 'CAL_DRIFT_AGGREGATE_THRESHOLD_EXCEEDED',
  SCOPE_CHANGED_WITHOUT_VERSION_BUMP: 'CAL_DRIFT_SCOPE_CHANGED_WITHOUT_VERSION_BUMP',
  SOURCE_DOWNGRADE: 'CAL_DRIFT_SOURCE_DOWNGRADE',
  PARAMETER_REMOVED: 'CAL_DRIFT_PARAMETER_REMOVED',
  PARAMETER_ADDED: 'CAL_DRIFT_PARAMETER_ADDED',
  STATUS_CHANGED: 'CAL_DRIFT_STATUS_CHANGED',
  VALUE_MISSING: 'CAL_DRIFT_VALUE_MISSING',
});

// 参数集内部字段:这些字段参与"归属与证据"比较,不参与数值漂移
export const NON_NUMERIC_VALUE_KEYS = Object.freeze(['unit', 'modelType', 'note', 'label']);

export const DEFAULT_DRIFT_THRESHOLDS = Object.freeze({
  // 单参数最大相对漂移:超过即 blocked
  value: 0.2,
  // 整集平均相对漂移:用来发现"每个参数都只漂 15%"的整体性基线漂移
  aggregate: 0.1,
  // 相对漂移分母的下限:防止 prev 接近 0 时相对漂移爆到无穷
  absoluteFloor: 1e-6,
  // 适用范围变化必须伴随版本号变化
  requireVersionBumpOnScopeChange: true,
  // 来源从非 DEMO 退化为 DEMO 视为证据降级
  blockSourceDowngrade: true,
});

export const DRIFT_KINDS = Object.freeze({
  UNCHANGED: 'UNCHANGED',
  VALUE: 'VALUE', // 仅数值漂移
  SCOPE: 'SCOPE', // 仅适用范围变化
  VERSION: 'VERSION', // 仅版本/模型版本变化
  SOURCE: 'SOURCE', // 来源或状态变化
  ADDED: 'ADDED',
  REMOVED: 'REMOVED',
  MIXED: 'MIXED', // 多类同时变化
});

// 证据来源强弱:FITTED / MEASURED 属于实测证据,DEMO 属于演示值,不可替代实测
const SOURCE_RANK = Object.freeze({ DEMO: 0, MEASURED: 1, FITTED: 1 });

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

// 把参数集或参数数组统一成数组
function toParameterArray(input) {
  if (Array.isArray(input)) return input;
  if (isPlainObject(input) && Array.isArray(input.parameters)) return input.parameters;
  return null;
}

function metaOf(input) {
  if (!isPlainObject(input) || Array.isArray(input)) return null;
  return {
    parameterVersion: isNonEmptyString(input.parameterVersion) ? input.parameterVersion : null,
    modelVersion: isNonEmptyString(input.modelVersion) ? input.modelVersion : null,
    datasetId: isNonEmptyString(input.datasetId) ? input.datasetId : null,
    status: isNonEmptyString(input.status) ? input.status : null,
  };
}

// 递归收集数值叶子:values.seconds / values.interval.lower / values.std ...
// 数组也摊平成下标路径,保证 interval 这类结构变化不会被漏掉
function collectNumericLeaves(obj, prefix, out) {
  if (isNum(obj)) {
    out.push({ path: prefix, value: obj });
    return out;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => collectNumericLeaves(item, `${prefix}[${i}]`, out));
    return out;
  }
  if (isPlainObject(obj)) {
    for (const key of Object.keys(obj)) {
      if (NON_NUMERIC_VALUE_KEYS.includes(key) && typeof obj[key] !== 'object') continue;
      const path = prefix === '' ? key : `${prefix}.${key}`;
      collectNumericLeaves(obj[key], path, out);
    }
  }
  return out;
}

function sameArray(a, b) {
  const left = Array.isArray(a) ? a.slice().sort() : [];
  const right = Array.isArray(b) ? b.slice().sort() : [];
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

// 适用范围比较:厚度区间单独比较 min/max,其余字段按集合或相等比较
function compareApplicability(prev, next) {
  const p = isPlainObject(prev) ? prev : {};
  const n = isPlainObject(next) ? next : {};
  const changes = [];

  const eqField = (field) => {
    const a = isNonEmptyString(p[field]) ? p[field] : null;
    const b = isNonEmptyString(n[field]) ? n[field] : null;
    if (a !== b) changes.push({ field, prev: a, next: b });
  };
  eqField('equipmentId');
  eqField('operationId');

  const pa = isPlainObject(p.thicknessMm) ? p.thicknessMm : null;
  const na = isPlainObject(n.thicknessMm) ? n.thicknessMm : null;
  if (pa === null && na !== null) {
    changes.push({ field: 'thicknessMm', prev: null, next: na, reason: 'SCOPE_ADDED' });
  } else if (pa !== null && na === null) {
    changes.push({ field: 'thicknessMm', prev: pa, next: null, reason: 'SCOPE_REMOVED' });
  } else if (pa !== null && na !== null) {
    if (!isNum(pa.min) || !isNum(pa.max) || !isNum(na.min) || !isNum(na.max)) {
      changes.push({ field: 'thicknessMm', prev: pa, next: na, reason: 'SCOPE_INVALID' });
    } else if (pa.min !== na.min || pa.max !== na.max) {
      changes.push({
        field: 'thicknessMm',
        prev: { min: pa.min, max: pa.max },
        next: { min: na.min, max: na.max },
        // 收窄会丢覆盖,放宽会引入外推风险,方向必须区分开
        reason: na.min > pa.min || na.max < pa.max ? 'SCOPE_NARROWED' : 'SCOPE_WIDENED',
      });
    }
  }

  if (!sameArray(p.shiftIds, n.shiftIds)) {
    changes.push({ field: 'shiftIds', prev: p.shiftIds || [], next: n.shiftIds || [] });
  }
  if (!sameArray(p.orderTypes, n.orderTypes)) {
    changes.push({ field: 'orderTypes', prev: p.orderTypes || [], next: n.orderTypes || [] });
  }
  if (!sameArray(p.groupBy, n.groupBy)) {
    changes.push({ field: 'groupBy', prev: p.groupBy || [], next: n.groupBy || [] });
  }
  return changes;
}

// 单参数数值漂移:返回每个叶子的相对漂移与最大值
function compareValues(prevValues, nextValues, thresholds) {
  const prevLeaves = collectNumericLeaves(prevValues, '', []);
  const nextLeaves = collectNumericLeaves(nextValues, '', []);
  const nextMap = new Map(nextLeaves.map((l) => [l.path, l.value]));
  const prevMap = new Map(prevLeaves.map((l) => [l.path, l.value]));
  const entries = [];

  for (const leaf of prevLeaves) {
    if (!nextMap.has(leaf.path)) {
      entries.push({ path: leaf.path, prev: leaf.value, next: null, relativeDrift: null, missing: 'NEXT_MISSING' });
      continue;
    }
    const nextValue = nextMap.get(leaf.path);
    const denom = Math.max(Math.abs(leaf.value), thresholds.absoluteFloor);
    const relativeDrift = Math.abs(nextValue - leaf.value) / denom;
    entries.push({
      path: leaf.path,
      prev: leaf.value,
      next: nextValue,
      absoluteDrift: nextValue - leaf.value,
      relativeDrift,
    });
  }
  for (const leaf of nextLeaves) {
    if (prevMap.has(leaf.path)) continue;
    // 新增叶子无从与旧值比较,按 100% 变化计入(保守),具体原因由 missing 字段标明
    entries.push({
      path: leaf.path,
      prev: null,
      next: leaf.value,
      relativeDrift: 1,
      missing: 'PREV_MISSING',
      absoluteDrift: leaf.value,
    });
  }

  let maxDrift = 0;
  for (const e of entries) {
    if (isNum(e.relativeDrift) && e.relativeDrift > maxDrift) maxDrift = e.relativeDrift;
  }
  return { entries, maxDrift };
}

function normalizeThresholds(thresholds) {
  const t = isPlainObject(thresholds) ? thresholds : {};
  const num = (v, fallback) => (isNum(v) ? v : fallback);
  return {
    value: Math.max(0, num(t.value, DEFAULT_DRIFT_THRESHOLDS.value)),
    aggregate: Math.max(0, num(t.aggregate, DEFAULT_DRIFT_THRESHOLDS.aggregate)),
    absoluteFloor: Math.max(0, num(t.absoluteFloor, DEFAULT_DRIFT_THRESHOLDS.absoluteFloor)),
    requireVersionBumpOnScopeChange:
      t.requireVersionBumpOnScopeChange === undefined
        ? DEFAULT_DRIFT_THRESHOLDS.requireVersionBumpOnScopeChange
        : t.requireVersionBumpOnScopeChange === true,
    blockSourceDowngrade:
      t.blockSourceDowngrade === undefined
        ? DEFAULT_DRIFT_THRESHOLDS.blockSourceDowngrade
        : t.blockSourceDowngrade === true,
  };
}

/**
 * 比较前后两个参数集(04 §15 "未解释基线漂移"硬约束)。
 *
 * @param {object|object[]} prev 旧参数集(或参数数组)
 * @param {object|object[]} next 新参数集(或参数数组)
 * @param {object} [options]
 * @param {object} [options.thresholds] 覆盖 DEFAULT_DRIFT_THRESHOLDS
 * @returns {object} { ok, blocked, verdict, parameters, summary, thresholds, errors }
 */
export function compareParameterSets(prev, next, options = {}) {
  const thresholds = normalizeThresholds(options.thresholds);
  const errors = [];

  const prevList = toParameterArray(prev);
  const nextList = toParameterArray(next);
  if (prevList === null || nextList === null) {
    errors.push({
      code: DRIFT_CODES.INPUT_INVALID,
      field: 'prev/next',
      message: '参数集必须是 { parameters: [...] } 或参数数组',
    });
    return {
      ok: false,
      blocked: true,
      verdict: 'INVALID_INPUT',
      parameters: [],
      summary: emptySummary(),
      thresholds,
      errors,
    };
  }

  const prevMeta = metaOf(prev);
  const nextMeta = metaOf(next);
  const versionBumped = prevMeta !== null && nextMeta !== null && prevMeta.parameterVersion !== nextMeta.parameterVersion;

  // 集合级漂移:版本 / 模型版本 / 状态 / 数据集
  const setLevelChanges = [];
  if (prevMeta !== null && nextMeta !== null) {
    if (prevMeta.parameterVersion !== nextMeta.parameterVersion) {
      setLevelChanges.push({
        field: 'parameterVersion',
        prev: prevMeta.parameterVersion,
        next: nextMeta.parameterVersion,
      });
    }
    if (prevMeta.modelVersion !== nextMeta.modelVersion) {
      setLevelChanges.push({ field: 'modelVersion', prev: prevMeta.modelVersion, next: nextMeta.modelVersion });
    }
    if (prevMeta.status !== nextMeta.status) {
      setLevelChanges.push({ field: 'status', prev: prevMeta.status, next: nextMeta.status });
    }
    if (prevMeta.datasetId !== nextMeta.datasetId) {
      setLevelChanges.push({ field: 'datasetId', prev: prevMeta.datasetId, next: nextMeta.datasetId });
    }
  }

  const prevMap = new Map();
  for (const p of prevList) {
    if (!isPlainObject(p) || !isNonEmptyString(p.parameterId)) continue;
    if (!prevMap.has(p.parameterId)) prevMap.set(p.parameterId, p);
  }
  const nextMap = new Map();
  for (const p of nextList) {
    if (!isPlainObject(p) || !isNonEmptyString(p.parameterId)) continue;
    if (!nextMap.has(p.parameterId)) nextMap.set(p.parameterId, p);
  }

  const ids = Array.from(new Set([...prevMap.keys(), ...nextMap.keys()])).sort();
  const parameters = [];
  const driftValues = [];
  let blockedCount = 0;
  let changedCount = 0;
  let unchangedCount = 0;
  let addedCount = 0;
  let removedCount = 0;

  for (const parameterId of ids) {
    const before = prevMap.get(parameterId) || null;
    const after = nextMap.get(parameterId) || null;
    const blocks = [];
    const notes = [];
    const changeKinds = new Set();

    // ---------- 新增 / 删除 ----------
    if (before === null) {
      addedCount += 1;
      changeKinds.add(DRIFT_KINDS.ADDED);
      notes.push({ code: DRIFT_CODES.PARAMETER_ADDED, message: `参数 ${parameterId} 为新增条目` });
      parameters.push({
        parameterId,
        kind: after && isNonEmptyString(after.kind) ? after.kind : null,
        changeKinds: [DRIFT_KINDS.ADDED],
        maxDrift: null,
        valueDrifts: [],
        scopeChanges: [],
        versionChanges: [],
        sourceChange: null,
        blocked: false,
        blocks,
        notes,
      });
      continue;
    }
    if (after === null) {
      removedCount += 1;
      changeKinds.add(DRIFT_KINDS.REMOVED);
      notes.push({
        code: DRIFT_CODES.PARAMETER_REMOVED,
        message: `参数 ${parameterId} 在新版本中消失,原有覆盖范围失去参数(需显式回退默认值)`,
      });
      parameters.push({
        parameterId,
        kind: isNonEmptyString(before.kind) ? before.kind : null,
        changeKinds: [DRIFT_KINDS.REMOVED],
        maxDrift: null,
        valueDrifts: [],
        scopeChanges: [],
        versionChanges: [],
        sourceChange: null,
        blocked: false,
        blocks,
        notes,
      });
      continue;
    }

    // ---------- 数值漂移 ----------
    const valueCmp = compareValues(before.values || {}, after.values || {}, thresholds);
    if (valueCmp.maxDrift > 0) {
      changeKinds.add(DRIFT_KINDS.VALUE);
      driftValues.push(valueCmp.maxDrift);
    }
    if (valueCmp.maxDrift > thresholds.value + 1e-12) {
      blocks.push({
        code: DRIFT_CODES.VALUE_THRESHOLD_EXCEEDED,
        parameterId,
        field: 'values',
        message: `参数 ${parameterId} 最大相对漂移 ${(valueCmp.maxDrift * 100).toFixed(2)}% 超过阈值 ${(thresholds.value * 100).toFixed(0)}%`,
        measured: valueCmp.maxDrift,
        limit: thresholds.value,
      });
    }
    if (valueCmp.entries.some((e) => e.missing === 'NEXT_MISSING')) {
      blocks.push({
        code: DRIFT_CODES.VALUE_MISSING,
        parameterId,
        field: 'values',
        message: `参数 ${parameterId} 有数值字段在新版本中缺失,取值不完整不可比对`,
      });
    }

    // ---------- 适用范围漂移 ----------
    const scopeChanges = compareApplicability(before.applicability, after.applicability);
    if (scopeChanges.length > 0) {
      changeKinds.add(DRIFT_KINDS.SCOPE);
      if (thresholds.requireVersionBumpOnScopeChange && !versionBumped) {
        blocks.push({
          code: DRIFT_CODES.SCOPE_CHANGED_WITHOUT_VERSION_BUMP,
          parameterId,
          field: 'applicability',
          message: `参数 ${parameterId} 适用范围变化但参数版本未升版(${String(prevMeta && prevMeta.parameterVersion)}),禁止悄悄扩大或收窄适用面`,
          changes: scopeChanges,
        });
      }
    }

    // ---------- 版本 / 来源漂移 ----------
    const versionChanges = [];
    if (isNonEmptyString(before.modelType) || isNonEmptyString(after.modelType)) {
      if (before.modelType !== after.modelType) {
        versionChanges.push({ field: 'modelType', prev: before.modelType || null, next: after.modelType || null });
      }
    }
    if (isNonEmptyString(before.kind) && isNonEmptyString(after.kind) && before.kind !== after.kind) {
      versionChanges.push({ field: 'kind', prev: before.kind, next: after.kind });
    }
    const prevFit = isPlainObject(before.evidence) ? before.evidence.fitVersion : null;
    const nextFit = isPlainObject(after.evidence) ? after.evidence.fitVersion : null;
    if (prevFit !== nextFit) {
      versionChanges.push({ field: 'evidence.fitVersion', prev: prevFit || null, next: nextFit || null });
    }
    if (versionChanges.length > 0) changeKinds.add(DRIFT_KINDS.VERSION);

    let sourceChange = null;
    const prevSource = isNonEmptyString(before.source) ? before.source : null;
    const nextSource = isNonEmptyString(after.source) ? after.source : null;
    if (prevSource !== nextSource) {
      const prevRank = prevSource !== null && SOURCE_RANK[prevSource] !== undefined ? SOURCE_RANK[prevSource] : null;
      const nextRank = nextSource !== null && SOURCE_RANK[nextSource] !== undefined ? SOURCE_RANK[nextSource] : null;
      const downgrade = prevRank !== null && nextRank !== null && nextRank < prevRank;
      sourceChange = {
        prev: prevSource,
        next: nextSource,
        downgrade,
      };
      changeKinds.add(DRIFT_KINDS.SOURCE);
      if (downgrade && thresholds.blockSourceDowngrade) {
        blocks.push({
          code: DRIFT_CODES.SOURCE_DOWNGRADE,
          parameterId,
          field: 'source',
          message: `参数 ${parameterId} 证据来源从 ${prevSource} 退化为 ${nextSource},等于用演示值替换实测值`,
        });
      }
    }

    const kinds = Array.from(changeKinds);
    if (kinds.length === 0) {
      unchangedCount += 1;
    } else {
      changedCount += 1;
    }
    if (kinds.length > 1) kinds.push(DRIFT_KINDS.MIXED);
    if (blocks.length > 0) blockedCount += 1;

    parameters.push({
      parameterId,
      kind: isNonEmptyString(after.kind) ? after.kind : isNonEmptyString(before.kind) ? before.kind : null,
      changeKinds: kinds.length > 0 ? kinds : [DRIFT_KINDS.UNCHANGED],
      maxDrift: valueCmp.entries.length > 0 ? valueCmp.maxDrift : null,
      valueDrifts: valueCmp.entries,
      scopeChanges,
      versionChanges,
      sourceChange,
      blocked: blocks.length > 0,
      blocks,
      notes,
    });
  }

  // ---------- 汇总 ----------
  const aggregateDrift =
    driftValues.length > 0 ? driftValues.reduce((a, b) => a + b, 0) / driftValues.length : 0;
  if (aggregateDrift > thresholds.aggregate + 1e-12) {
    errors.push({
      code: DRIFT_CODES.AGGREGATE_THRESHOLD_EXCEEDED,
      field: 'parameters',
      message: `整集平均相对漂移 ${(aggregateDrift * 100).toFixed(2)}% 超过阈值 ${(thresholds.aggregate * 100).toFixed(0)}%,疑似系统性基线漂移`,
    });
  }

  const statusChanged = setLevelChanges.some((c) => c.field === 'status');
  if (statusChanged) {
    const c = setLevelChanges.find((x) => x.field === 'status');
    errors.push({
      code: DRIFT_CODES.STATUS_CHANGED,
      field: 'status',
      message: `参数集状态由 ${String(c.prev)} 变为 ${String(c.next)},需人工确认是否允许仿真继续加载`,
    });
  }

  // blocked:单参数越阈值 / 范围改而版本未升 / 来源降级 / 整集平均越阈值
  const blocked =
    blockedCount > 0 ||
    errors.some((e) => e.code === DRIFT_CODES.AGGREGATE_THRESHOLD_EXCEEDED);

  const summary = {
    comparedCount: parameters.length,
    changedCount,
    unchangedCount,
    addedCount,
    removedCount,
    blockedCount,
    maxDrift: driftValues.length > 0 ? Math.max.apply(null, driftValues) : 0,
    // 有参数可比但对齐后无漂移时给 0;完全没有可比数值叶子时给 null(未知,不是 0)
    aggregateDrift: driftValues.length > 0 ? aggregateDrift : parameters.length > 0 ? 0 : null,
    versionBumped,
    setLevelChanges,
  };

  return {
    ok: !blocked,
    blocked,
    verdict: blocked ? 'BLOCKED' : 'PASS',
    parameters,
    summary,
    thresholds,
    errors,
  };
}

function emptySummary() {
  return {
    comparedCount: 0,
    changedCount: 0,
    unchangedCount: 0,
    addedCount: 0,
    removedCount: 0,
    blockedCount: 0,
    maxDrift: 0,
    aggregateDrift: null,
    versionBumped: false,
    setLevelChanges: [],
  };
}

// 便捷查询:被阻断的参数条目(便于跑门禁时直接列清单)
export function blockedParameters(report) {
  if (!isPlainObject(report) || !Array.isArray(report.parameters)) return [];
  return report.parameters.filter((p) => p && p.blocked === true);
}
