// 工序时长拟合与留出集评估(DT-305 / DT-306)。
// 依据 04-离线校准与效果验证详细设计 第 6 章与 05-接口契约与数据Schema 第 5/9 章:
//   §6.1 模型     常数 / 均值(正态)/ 对数正态 / 经验 CDF
//   §6.2 防泄漏   按时间划分训练与留出;同订单、同批次不得跨集;记录样本量与置信区间
//   §6.3 评估     WAPE / MAE / 偏差 / 95% 预测区间覆盖率 / 分组误差
//   §6.4 验收     留出集 WAPE 相比旧演示参数下降 ≥20%;覆盖率 90%~98%;样本不足报告无法验证
//   §6.5 外推保护 超出设备/厚度/产品/班次适用范围:显式回退或拒绝,禁止静默外推
//
// 设计取舍:
//   1. 纯逻辑,零 THREE / 零 DOM / 零 IO;不使用随机数,订单切分用确定性哈希,结果可复现;
//   2. 参数只做描述统计与分布参数估计,不做回归拟合(回归留给后续任务,避免过度设计);
//   3. 统计量不做四舍五入,避免"看起来对"的假精度,由报告层决定展示精度;
//   4. 样本不足的分组不产出模型(models 为空),评估侧显式计为 insufficient,
//      绝不拿 n=2 的分组冒充"已验证";
//   5. 适用范围随模型一起输出,评估与仿真两侧共用 checkApplicability 判定外推。

// 拟合产物版本:模型字段或统计口径变更时必须升版,报告需记录该版本。
export const FIT_VERSION = 'fit-v1';

// 支持的模型类型(04 §6.1)
export const DURATION_MODEL_TYPES = Object.freeze(['mean', 'normal', 'lognormal', 'empirical', 'constant']);

// 允许的分组维度:equipmentId + operationId 为基本粒度,厚度/订单类型/班次为可选细分。
export const GROUP_BY_FIELDS = Object.freeze(['equipmentId', 'operationId', 'thicknessMm', 'orderType', 'shiftId']);
export const DEFAULT_GROUP_BY = Object.freeze(['equipmentId', 'operationId']);

// 默认最少样本量:低于该值的分组只报告计数,不产出参数(04 §6.4 样本不足须报告无法验证)。
export const DEFAULT_MIN_SAMPLES = 20;

// 评估口径默认值(04 §6.4)
export const DEFAULT_INTERVAL_LEVEL = 0.95;
export const DEFAULT_MIN_IMPROVEMENT = 0.2;
export const DEFAULT_COVERAGE_RANGE = Object.freeze([0.9, 0.98]);

// 错误码:与 05 第 9 章风格一致;CALIBRATION_OUT_OF_SCOPE 直接沿用契约错误码。
export const FIT_ERROR_CODES = Object.freeze({
  NO_OBSERVATIONS: 'FIT_NO_OBSERVATIONS',
  OBSERVATIONS_INVALID: 'FIT_OBSERVATIONS_INVALID',
  GROUP_BY_INVALID: 'FIT_GROUP_BY_INVALID',
  MIN_SAMPLES_INVALID: 'FIT_MIN_SAMPLES_INVALID',
  MODEL_TYPE_INVALID: 'FIT_MODEL_TYPE_INVALID',
  DURATION_MODE_INVALID: 'FIT_DURATION_MODE_INVALID',
  CONSTANT_MISSING: 'FIT_CONSTANT_SECONDS_MISSING',
  LOGNORMAL_NONPOSITIVE: 'FIT_LOGNORMAL_NONPOSITIVE',
  SPLIT_BY_INVALID: 'SPLIT_BY_INVALID',
  SPLIT_RATIO_INVALID: 'SPLIT_RATIO_INVALID',
  SPLIT_NO_VALID_INPUT: 'SPLIT_NO_VALID_INPUT',
  SPLIT_INSUFFICIENT_SAMPLES: 'SPLIT_INSUFFICIENT_SAMPLES',
  EVAL_EMPTY_HOLDOUT: 'EVAL_EMPTY_HOLDOUT',
  EVAL_NO_MATCHED_SAMPLES: 'EVAL_NO_MATCHED_SAMPLES',
  EVAL_MODEL_INVALID: 'EVAL_MODEL_INVALID',
  OUT_OF_SCOPE: 'CALIBRATION_OUT_OF_SCOPE',
});

// ---------- 基础统计 ----------

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

export function meanOf(values) {
  if (!Array.isArray(values) || values.length === 0) return NaN;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

// 样本标准差(n-1):n<2 时无定义,按 0 返回,同时由调用方标记 stdDefined=false。
export function stdOf(values) {
  if (!Array.isArray(values) || values.length < 2) return 0;
  const m = meanOf(values);
  let acc = 0;
  for (const v of values) acc += (v - m) * (v - m);
  return Math.sqrt(acc / (values.length - 1));
}

// 分位数:线性插值(与 R type 7 / numpy 默认一致),h = (n-1)p。
export function quantileOfSorted(sorted, p) {
  if (!Array.isArray(sorted) || sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0];
  const pp = Math.min(1, Math.max(0, p));
  const h = (sorted.length - 1) * pp;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

export function quantileOf(values, p) {
  if (!Array.isArray(values) || values.length === 0) return NaN;
  const sorted = values.slice().sort((a, b) => a - b);
  return quantileOfSorted(sorted, p);
}

// 标准正态分位数(Acklam 有理逼近,精度优于 1e-9,足够覆盖率判定使用)
export function normalQuantile(p) {
  if (!(typeof p === 'number') || Number.isNaN(p)) return NaN;
  if (p <= 0) return p === 0 ? -Infinity : NaN;
  if (p >= 1) return p === 1 ? Infinity : NaN;
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
    -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q;
  let r;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > pHigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return (
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  q = p - 0.5;
  r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

// 双侧 95% 学生 t 临界值:小样本必须用 t 而不是 1.96,否则区间偏窄、覆盖率虚低。
const T_975 = Object.freeze({
  1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228,
  11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131, 16: 2.12, 17: 2.11, 18: 2.101, 19: 2.093, 20: 2.086,
  21: 2.08, 22: 2.074, 23: 2.069, 24: 2.064, 25: 2.06, 26: 2.056, 27: 2.052, 28: 2.048, 29: 2.045, 30: 2.042,
});

export function tCritical95(df) {
  if (!isNum(df) || df < 1) return normalQuantile(0.975);
  const k = Math.floor(df);
  if (k <= 30) return T_975[k];
  if (k <= 60) return 2.0; // 31~60 近似值,足够判定覆盖率,不需要做到 1e-6
  return normalQuantile(0.975);
}

// ---------- 分组键 ----------

function normalizeGroupBy(groupBy) {
  if (groupBy === undefined || groupBy === null) return DEFAULT_GROUP_BY.slice();
  const list = Array.isArray(groupBy) ? groupBy : [groupBy];
  const out = [];
  for (const field of list) {
    if (!GROUP_BY_FIELDS.includes(field)) return null;
    if (!out.includes(field)) out.push(field);
  }
  return out.length > 0 ? out : null;
}

function groupValueOf(observation, field) {
  if (field === 'thicknessMm') {
    const p = observation && observation.product;
    return p && isNum(p.thicknessMm) ? p.thicknessMm : null;
  }
  const v = observation ? observation[field] : null;
  return isNonEmptyString(v) ? v : null;
}

export function groupKeyOf(observation, groupBy) {
  const fields = Array.isArray(groupBy) ? groupBy : DEFAULT_GROUP_BY;
  const parts = [];
  for (const field of fields) {
    const v = groupValueOf(observation, field);
    parts.push(v === null ? '*' : String(v));
  }
  return parts.join('|');
}

// 建组字段是否齐全:equipmentId / operationId 是基本粒度,缺失时该样本不可归组。
function missingGroupFields(observation) {
  const missing = [];
  if (!isNonEmptyString(observation.equipmentId)) missing.push('equipmentId');
  if (!isNonEmptyString(observation.operationId)) missing.push('operationId');
  return missing;
}

// ---------- 时长口径 ----------

/**
 * 纯加工时长 = 总时长 - 中断 - 换型(04 §5.2:换型与故障时间必须独立于加工时间)。
 * 拟合的"工序时长"指纯加工时间,否则换型多的班次会把参数整体拉长。
 */
export function pureDurationOf(observation) {
  if (!isPlainObject(observation)) return null;
  const total = observation.durationSeconds;
  if (!isNum(total)) return null;
  const interruption = isNum(observation.interruptionSeconds) ? observation.interruptionSeconds : 0;
  const setup = isNum(observation.setupSeconds) ? observation.setupSeconds : 0;
  return total - interruption - setup;
}

// 取样本时长:拟合/切分/评估三处必须用同一口径,否则指标会互相矛盾
export function durationOf(observation, mode = 'pure') {
  if (mode === 'total') {
    return isPlainObject(observation) && isNum(observation.durationSeconds) ? observation.durationSeconds : null;
  }
  return pureDurationOf(observation);
}

// 一条观测能否进入拟合:纳入、未截断、时长有效
function sampleRejectReason(observation, durationMode) {
  if (!isPlainObject(observation)) return 'NOT_OBJECT';
  if (observation.included !== true) return 'NOT_INCLUDED';
  // 截断样本(未完成)不得作为完整工时(04 §5.2)
  if (observation.censored === true) return 'CENSORED';
  const d = durationOf(observation, durationMode);
  if (d === null || d <= 0) return 'DURATION_INVALID';
  return null;
}

// ---------- 适用范围 ----------

function buildApplicability(observations, groupBy) {
  const thicknesses = [];
  const shifts = new Set();
  const orderTypes = new Set();
  let equipmentId = null;
  let operationId = null;
  for (const o of observations) {
    const p = o.product || {};
    if (isNum(p.thicknessMm)) thicknesses.push(p.thicknessMm);
    if (isNonEmptyString(o.shiftId)) shifts.add(o.shiftId);
    if (isNonEmptyString(p.orderType)) orderTypes.add(p.orderType);
    if (equipmentId === null && isNonEmptyString(o.equipmentId)) equipmentId = o.equipmentId;
    if (operationId === null && isNonEmptyString(o.operationId)) operationId = o.operationId;
  }
  return {
    groupBy: groupBy.slice(),
    equipmentId,
    operationId,
    thicknessMm:
      thicknesses.length > 0
        ? { min: Math.min.apply(null, thicknesses), max: Math.max.apply(null, thicknesses) }
        : null,
    shiftIds: Array.from(shifts).sort(),
    orderTypes: Array.from(orderTypes).sort(),
    sampleCount: observations.length,
    modelSource: 'FITTED',
  };
}

/**
 * 外推保护(04 §6.5):查询条件超出适用范围时返回 ok:false + CALIBRATION_OUT_OF_SCOPE。
 * 未知条件(如厚度缺失)不据此拒绝,交由调用方显式处理,避免把"没数据"误判成"越界"。
 */
export function checkApplicability(applicability, query = {}) {
  const out = (field, message) => ({ ok: false, code: FIT_ERROR_CODES.OUT_OF_SCOPE, field, message });
  if (!isPlainObject(applicability)) {
    return out('applicability', '缺少适用范围,无法判断是否外推,按拒绝处理');
  }
  if (isNonEmptyString(query.equipmentId) && isNonEmptyString(applicability.equipmentId)) {
    if (query.equipmentId !== applicability.equipmentId) {
      return out(
        'equipmentId',
        `设备 ${query.equipmentId} 超出拟合适用范围 ${applicability.equipmentId},禁止静默外推`,
      );
    }
  }
  if (isNonEmptyString(query.operationId) && isNonEmptyString(applicability.operationId)) {
    if (query.operationId !== applicability.operationId) {
      return out(
        'operationId',
        `工序 ${query.operationId} 超出拟合适用范围 ${applicability.operationId},禁止静默外推`,
      );
    }
  }
  if (isNum(query.thicknessMm)) {
    const range = applicability.thicknessMm;
    if (!range) {
      return out('thicknessMm', '拟合样本未覆盖厚度维度,无法确认厚度适用性');
    }
    if (query.thicknessMm < range.min || query.thicknessMm > range.max) {
      return out(
        'thicknessMm',
        `厚度 ${query.thicknessMm}mm 超出拟合范围 [${range.min}, ${range.max}]mm,禁止静默外推`,
      );
    }
  }
  if (isNonEmptyString(query.shiftId)) {
    const list = Array.isArray(applicability.shiftIds) ? applicability.shiftIds : [];
    if (list.length > 0 && !list.includes(query.shiftId)) {
      return out('shiftId', `班次 ${query.shiftId} 未出现在拟合样本 [${list.join(', ')}] 中`);
    }
  }
  if (isNonEmptyString(query.orderType)) {
    const list = Array.isArray(applicability.orderTypes) ? applicability.orderTypes : [];
    if (list.length > 0 && !list.includes(query.orderType)) {
      return out('orderType', `订单类型 ${query.orderType} 未出现在拟合样本 [${list.join(', ')}] 中`);
    }
  }
  return { ok: true, code: null, field: null, message: null };
}

// ---------- 单组参数估计 ----------

function buildMeanModel(values, level) {
  const n = values.length;
  const point = meanOf(values);
  const sd = stdOf(values);
  const t = tCritical95(n - 1);
  const halfWidth = t * sd * Math.sqrt(1 + 1 / n);
  return {
    type: 'mean',
    point,
    sd,
    stdDefined: n >= 2,
    sampleCount: n,
    interval: { level, lower: point - halfWidth, upper: point + halfWidth },
  };
}

function buildNormalModel(values, level) {
  const n = values.length;
  const mu = meanOf(values);
  const sigma = stdOf(values);
  const t = tCritical95(n - 1);
  const halfWidth = t * sigma * Math.sqrt(1 + 1 / n);
  return {
    type: 'normal',
    mu,
    sigma,
    stdDefined: n >= 2,
    sampleCount: n,
    interval: { level, lower: mu - halfWidth, upper: mu + halfWidth },
  };
}

// 对数正态:要求全部样本为正,否则该组不产出该模型(不静默截断到 0.001)
function buildLognormalModel(values, level) {
  const n = values.length;
  for (const v of values) {
    if (!(v > 0)) return { model: null, warning: { code: FIT_ERROR_CODES.LOGNORMAL_NONPOSITIVE, value: v } };
  }
  const logs = values.map((v) => Math.log(v));
  const muLog = meanOf(logs);
  const sigmaLog = stdOf(logs);
  const z = normalQuantile(1 - (1 - level) / 2);
  const inflate = Math.sqrt(1 + 1 / n);
  return {
    model: {
      type: 'lognormal',
      muLog,
      sigmaLog,
      stdDefined: n >= 2,
      // 对数正态的均值、中位数、标准差(报告需要,避免消费者各自换算)
      mean: Math.exp(muLog + (sigmaLog * sigmaLog) / 2),
      median: Math.exp(muLog),
      sd:
        n >= 2
          ? Math.sqrt((Math.exp(sigmaLog * sigmaLog) - 1) * Math.exp(2 * muLog + sigmaLog * sigmaLog))
          : 0,
      sampleCount: n,
      interval: {
        level,
        lower: Math.exp(muLog - z * sigmaLog * inflate),
        upper: Math.exp(muLog + z * sigmaLog * inflate),
      },
    },
    warning: null,
  };
}

// 经验 CDF:保留排序样本,消费者可自行求任意分位数,不做分布假设
function buildEmpiricalModel(values, level) {
  const n = values.length;
  const sorted = values.slice().sort((a, b) => a - b);
  const grid = [];
  for (let i = 0; i <= 20; i++) {
    const p = i / 20;
    grid.push({ p, value: quantileOfSorted(sorted, p) });
  }
  const tail = (1 - level) / 2;
  return {
    type: 'empirical',
    sampleCount: n,
    sortedDurations: sorted,
    quantileTable: grid,
    median: quantileOfSorted(sorted, 0.5),
    interval: {
      level,
      lower: quantileOfSorted(sorted, tail),
      upper: quantileOfSorted(sorted, 1 - tail),
    },
  };
}

// 常数模型:代表"旧演示参数",用于与拟合参数做 WAPE 对照(04 §6.4)
function buildConstantModel(values, constantSeconds, level) {
  const value = isNum(constantSeconds) ? constantSeconds : meanOf(values);
  return {
    type: 'constant',
    value,
    point: value,
    valueSource: isNum(constantSeconds) ? 'OPTION' : 'GROUP_MEAN',
    sampleCount: values.length,
    // 常数模型没有不确定性,区间退化为一点;覆盖率必然很低,这正是"旧参数不具预测能力"的证据
    interval: { level, lower: value, upper: value },
  };
}

// 经验 CDF 求值:与 quantileOfSorted 互逆(线性插值口径)
export function empiricalCdf(sortedDurations, x) {
  const s = Array.isArray(sortedDurations) ? sortedDurations : [];
  const n = s.length;
  if (n === 0 || !isNum(x)) return NaN;
  if (n === 1) return x >= s[0] ? 1 : 0;
  if (x < s[0]) return 0;
  if (x >= s[n - 1]) return 1;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= x) lo = mid;
    else hi = mid;
  }
  const span = s[hi] - s[lo];
  const frac = span > 0 ? (x - s[lo]) / span : 0;
  return (lo + frac) / (n - 1);
}

// ---------- 主入口:拟合 ----------

/**
 * 按分组拟合工序时长分布。
 *
 * @param {object[]} observations OperationObservation 数组(清洗产物)
 * @param {object} [options]
 * @param {string[]|string} [options.groupBy] 分组维度,默认 ['equipmentId','operationId']
 * @param {number} [options.minSamples] 每组最少样本,低于则只报计数不产出参数
 * @param {string[]} [options.types] 需要拟合的模型类型
 * @param {number} [options.constantSeconds] 常数模型的取值(缺省用组均值)
 * @param {number} [options.intervalLevel] 区间水平,默认 0.95
 * @returns {{ok:boolean, fitVersion:string, groupBy:string[], groups:object[], errors:object[]}}
 */
export function fitDurationModel(observations, options = {}) {
  const errors = [];
  const groupBy = normalizeGroupBy(options.groupBy);
  const level = isNum(options.intervalLevel) && options.intervalLevel > 0 && options.intervalLevel < 1
    ? options.intervalLevel
    : DEFAULT_INTERVAL_LEVEL;

  if (groupBy === null) {
    errors.push({
      code: FIT_ERROR_CODES.GROUP_BY_INVALID,
      field: 'groupBy',
      message: `分组维度必须是 [${GROUP_BY_FIELDS.join(', ')}] 的子集`,
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy: [], groups: [], errors, ignored: [] };
  }

  const minSamples = options.minSamples === undefined ? DEFAULT_MIN_SAMPLES : options.minSamples;
  if (!isNum(minSamples) || minSamples < 1 || !Number.isInteger(minSamples)) {
    errors.push({
      code: FIT_ERROR_CODES.MIN_SAMPLES_INVALID,
      field: 'minSamples',
      message: `minSamples 必须是 >=1 的整数,实际 ${String(options.minSamples)}`,
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored: [] };
  }

  const durationMode = options.durationMode === undefined ? 'pure' : options.durationMode;
  if (durationMode !== 'pure' && durationMode !== 'total') {
    errors.push({
      code: FIT_ERROR_CODES.DURATION_MODE_INVALID,
      field: 'durationMode',
      message: `durationMode 只能是 pure 或 total,实际 "${String(durationMode)}"`,
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored: [] };
  }

  let types = options.types === undefined ? ['mean', 'normal', 'lognormal', 'empirical'] : options.types;
  if (!Array.isArray(types) || types.length === 0) {
    errors.push({
      code: FIT_ERROR_CODES.MODEL_TYPE_INVALID,
      field: 'types',
      message: 'types 必须是非空的模型类型数组',
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored: [] };
  }
  for (const t of types) {
    if (!DURATION_MODEL_TYPES.includes(t)) {
      errors.push({
        code: FIT_ERROR_CODES.MODEL_TYPE_INVALID,
        field: 'types',
        message: `未知模型类型 "${String(t)}",允许 [${DURATION_MODEL_TYPES.join(', ')}]`,
      });
    }
  }
  if (types.includes('constant') && options.constantSeconds !== undefined && !isNum(options.constantSeconds)) {
    errors.push({
      code: FIT_ERROR_CODES.CONSTANT_MISSING,
      field: 'constantSeconds',
      message: 'constantSeconds 必须是有限数字(秒)',
    });
  }
  if (errors.length > 0) {
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored: [] };
  }
  types = Array.from(new Set(types));

  if (!Array.isArray(observations)) {
    errors.push({
      code: FIT_ERROR_CODES.OBSERVATIONS_INVALID,
      field: 'observations',
      message: 'observations 必须是 OperationObservation 数组',
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored: [] };
  }
  if (observations.length === 0) {
    errors.push({
      code: FIT_ERROR_CODES.NO_OBSERVATIONS,
      field: 'observations',
      message: '没有可拟合的观测:空集合无法产出参数集',
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored: [] };
  }

  // 分组并记录被忽略的样本与被忽略的原因(禁止静默丢弃)
  const buckets = new Map();
  const ignored = [];
  for (let i = 0; i < observations.length; i++) {
    const o = observations[i];
    const reject = sampleRejectReason(o, durationMode);
    if (reject !== null) {
      ignored.push({ index: i, observationId: o && o.observationId ? o.observationId : null, reason: reject });
      continue;
    }
    const missing = missingGroupFields(o);
    if (missing.length > 0) {
      ignored.push({
        index: i,
        observationId: o.observationId || null,
        reason: 'GROUP_FIELD_MISSING',
        fields: missing,
      });
      continue;
    }
    const key = groupKeyOf(o, groupBy);
    if (!buckets.has(key)) buckets.set(key, { key, observations: [], values: [] });
    const bucket = buckets.get(key);
    bucket.observations.push(o);
    bucket.values.push(durationOf(o, durationMode));
  }

  if (buckets.size === 0) {
    errors.push({
      code: FIT_ERROR_CODES.OBSERVATIONS_INVALID,
      field: 'observations',
      message: `没有任何可拟合样本(忽略 ${ignored.length} 条),请先执行清洗或检查 included 标记`,
    });
    return { ok: false, fitVersion: FIT_VERSION, groupBy, groups: [], errors, ignored };
  }

  // 稳定顺序:按分组键排序,保证同一输入多次拟合输出完全一致
  const keys = Array.from(buckets.keys()).sort();
  const groups = [];
  for (const key of keys) {
    const bucket = buckets.get(key);
    const values = bucket.values;
    const sorted = values.slice().sort((a, b) => a - b);
    const n = values.length;
    const group = {
      groupKey: key,
      groupBy: groupBy.slice(),
      sampleCount: n,
      sufficient: n >= minSamples,
      status: n >= minSamples ? 'FITTED' : 'INSUFFICIENT',
      mean: meanOf(values),
      std: stdOf(values),
      stdDefined: n >= 2,
      median: quantileOfSorted(sorted, 0.5),
      min: sorted[0],
      max: sorted[n - 1],
      quantiles: {
        p05: quantileOfSorted(sorted, 0.05),
        p25: quantileOfSorted(sorted, 0.25),
        p50: quantileOfSorted(sorted, 0.5),
        p75: quantileOfSorted(sorted, 0.75),
        p95: quantileOfSorted(sorted, 0.95),
      },
      // 均值的 95% 置信区间(04 §6.2 要求记录置信区间)
      meanConfidenceInterval: (() => {
        const halfWidth = tCritical95(n - 1) * (stdOf(values) / Math.sqrt(n));
        const m = meanOf(values);
        return { level, lower: m - halfWidth, upper: m + halfWidth, halfWidth };
      })(),
      applicability: buildApplicability(bucket.observations, groupBy),
      models: {},
      warnings: [],
      minSamples,
    };

    if (group.sufficient) {
      for (const type of types) {
        if (type === 'mean') group.models.mean = buildMeanModel(values, level);
        else if (type === 'normal') group.models.normal = buildNormalModel(values, level);
        else if (type === 'lognormal') {
          const built = buildLognormalModel(values, level);
          if (built.model) group.models.lognormal = built.model;
          else {
            group.warnings.push({
              code: built.warning.code,
              message: `组 ${key} 存在非正样本(${String(built.warning.value)}),无法拟合对数正态`,
            });
          }
        } else if (type === 'empirical') group.models.empirical = buildEmpiricalModel(values, level);
        else if (type === 'constant') group.models.constant = buildConstantModel(values, options.constantSeconds, level);
      }
    } else {
      group.warnings.push({
        code: 'FIT_INSUFFICIENT_SAMPLES',
        message: `组 ${key} 样本量 ${n} 低于下限 ${minSamples},无法验证,不产出参数`,
      });
    }

    groups.push(group);
  }

  return {
    ok: true,
    fitVersion: FIT_VERSION,
    groupBy: groupBy.slice(),
    types: types.slice(),
    minSamples,
    durationMode,
    intervalLevel: level,
    usableCount: groups.filter((g) => g.status === 'FITTED').length,
    insufficientCount: groups.filter((g) => g.status === 'INSUFFICIENT').length,
    sampleCount: groups.reduce((a, g) => a + g.sampleCount, 0),
    ignoredCount: ignored.length,
    groups,
    ignored,
    errors,
  };
}

// 取某条观测命中的分组模型;评估侧与回放侧共用,避免各自拼 key。
export function findGroup(fit, observation) {
  if (!isPlainObject(fit) || !Array.isArray(fit.groups) || !isPlainObject(observation)) return null;
  const key = groupKeyOf(observation, fit.groupBy || DEFAULT_GROUP_BY);
  const group = fit.groups.find((g) => g.groupKey === key) || null;
  return group ? { groupKey: key, group } : null;
}

// ---------- 预测 ----------

/**
 * 取点预测与预测区间。
 * @param {object} groupModel fitDurationModel 产出的单个模型(mean/normal/lognormal/empirical/constant)
 * @returns {{point:number, interval:{level:number,lower:number,upper:number}, type:string}|null}
 */
export function predictDuration(groupModel) {
  if (!isPlainObject(groupModel) || !DURATION_MODEL_TYPES.includes(groupModel.type)) return null;
  const t = groupModel.type;
  if (t === 'mean' || t === 'constant') {
    return { type: t, point: groupModel.point, interval: groupModel.interval };
  }
  if (t === 'normal') {
    return { type: t, point: groupModel.mu, interval: groupModel.interval };
  }
  if (t === 'lognormal') {
    // 绝对误差损失下中位数是最优位置估计,WAPE/MAE 与仿真都用中位数
    return { type: t, point: groupModel.median, interval: groupModel.interval };
  }
  // 经验分布:点预测用中位数,区间用分位数
  return { type: t, point: groupModel.median, interval: groupModel.interval };
}

// ---------- 留出集切分 ----------

// FNV-1a 32 位:确定性哈希,替代随机打乱,保证切分可复现
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function parseObservationMs(observation) {
  for (const field of ['startAtIso', 'endAtIso']) {
    const v = observation && observation[field];
    if (isNonEmptyString(v)) {
      const ms = Date.parse(v);
      if (Number.isFinite(ms)) return ms;
    }
  }
  return null;
}

// 订单归属:同订单、同批次都不能跨集(04 §6.2)。无订单的观测自成一组,避免被误判为同批。
export function orderKeyOf(observation) {
  if (!isPlainObject(observation)) return null;
  if (isNonEmptyString(observation.orderId)) return `O:${observation.orderId}`;
  if (isNonEmptyString(observation.batchId)) return `B:${observation.batchId}`;
  return `S:${observation.observationId || 'anonymous'}`;
}

/**
 * 切分训练集与留出集。
 *
 * @param {object[]} observations OperationObservation 数组
 * @param {object} [options]
 * @param {'time'|'order'} [options.by] 切分口径,默认 time(时间靠后的一段做留出)
 * @param {number} [options.ratio] 留出集比例(0,1),默认 0.3
 * @param {number} [options.minPerSide] 每侧最少条数,默认 1
 * @returns {{ok:boolean, train:object[], holdout:object[], errors:object[]}}
 */
export function splitHoldout(observations, options = {}) {
  const errors = [];
  const by = options.by === undefined ? 'time' : options.by;
  const ratio = options.ratio === undefined ? 0.3 : options.ratio;
  const minPerSide = options.minPerSide === undefined ? 1 : options.minPerSide;

  if (by !== 'time' && by !== 'order') {
    errors.push({
      code: FIT_ERROR_CODES.SPLIT_BY_INVALID,
      field: 'by',
      message: `切分口径必须是 time 或 order,实际 "${String(by)}"`,
    });
  }
  if (!isNum(ratio) || ratio <= 0 || ratio >= 1) {
    errors.push({
      code: FIT_ERROR_CODES.SPLIT_RATIO_INVALID,
      field: 'ratio',
      message: `留出集比例必须在 (0,1) 内,实际 ${String(ratio)}`,
    });
  }
  if (!isNum(minPerSide) || minPerSide < 1 || !Number.isInteger(minPerSide)) {
    errors.push({
      code: FIT_ERROR_CODES.SPLIT_INSUFFICIENT_SAMPLES,
      field: 'minPerSide',
      message: `minPerSide 必须是 >=1 的整数,实际 ${String(minPerSide)}`,
    });
  }
  if (errors.length > 0) {
    return { ok: false, by, ratio, train: [], holdout: [], errors, trainCount: 0, holdoutCount: 0 };
  }

  const inputs = Array.isArray(observations) ? observations : [];
  const durationMode = options.durationMode === undefined ? 'pure' : options.durationMode;
  const ignored = [];
  const valid = [];
  for (let i = 0; i < inputs.length; i++) {
    const o = inputs[i];
    const reject = sampleRejectReason(o, durationMode);
    if (reject !== null) {
      ignored.push({ index: i, observationId: o && o.observationId ? o.observationId : null, reason: reject });
      continue;
    }
    if (parseObservationMs(o) === null) {
      ignored.push({ index: i, observationId: o.observationId || null, reason: 'TIME_INVALID' });
      continue;
    }
    valid.push(o);
  }

  // 订单归属统计:清洗层若未带 orderId/batchId,订单级泄漏保护就退化为"每条自成一组",
  // 必须显式告警,否则报告会误以为做过订单级防泄漏。
  const orderAttribution = { byOrderId: 0, byBatchId: 0, solo: 0 };
  for (const o of valid) {
    if (isNonEmptyString(o.orderId)) orderAttribution.byOrderId += 1;
    else if (isNonEmptyString(o.batchId)) orderAttribution.byBatchId += 1;
    else orderAttribution.solo += 1;
  }
  const warnings = [];
  if (orderAttribution.solo > 0) {
    warnings.push({
      code: 'SPLIT_ORDER_UNATTRIBUTED',
      message: `${orderAttribution.solo}/${valid.length} 条观测既无 orderId 也无 batchId,按独立单元切分,订单级防泄漏未生效`,
    });
  }

  if (valid.length < minPerSide * 2) {
    errors.push({
      code: FIT_ERROR_CODES.SPLIT_INSUFFICIENT_SAMPLES,
      field: 'observations',
      message: `有效样本 ${valid.length} 条,两侧各需 ${minPerSide} 条(合计 ${minPerSide * 2}),无法切分,报告无法验证`,
    });
    return {
      ok: false,
      by,
      ratio,
      train: [],
      holdout: [],
      errors,
      ignored,
      orderAttribution,
      warnings,
      trainCount: 0,
      holdoutCount: 0,
    };
  }

  let train = [];
  let holdout = [];
  let cutoffIso = null;

  if (by === 'time') {
    // 时间切分:按开始时间升序,靠后的一段做留出集(用未来验证过去,防泄漏)
    const ordered = valid
      .map((o) => ({ o, ms: parseObservationMs(o) }))
      .sort((a, b) => {
        if (a.ms !== b.ms) return a.ms - b.ms;
        const ia = a.o.observationId || '';
        const ib = b.o.observationId || '';
        return ia < ib ? -1 : ia > ib ? 1 : 0;
      });
    const n = ordered.length;
    let cut = Math.floor(n * (1 - ratio));
    cut = Math.max(minPerSide, Math.min(n - minPerSide, cut));

    train = ordered.slice(0, cut).map((x) => x.o);
    holdout = ordered.slice(cut).map((x) => x.o);

    // 同订单不得跨集:跨界的订单整体移到留出集,宁可少训练样本也不泄漏
    const trainOrders = new Set(train.map(orderKeyOf));
    const holdOrders = new Set(holdout.map(orderKeyOf));
    const straddling = new Set();
    for (const key of trainOrders) if (holdOrders.has(key)) straddling.add(key);
    if (straddling.size > 0) {
      const moved = [];
      train = train.filter((o) => {
        if (straddling.has(orderKeyOf(o))) {
          moved.push(o);
          return false;
        }
        return true;
      });
      holdout = holdout.concat(moved).sort((a, b) => parseObservationMs(a) - parseObservationMs(b));
    }
    let minHoldoutMs = Infinity;
    for (const o of holdout) minHoldoutMs = Math.min(minHoldoutMs, parseObservationMs(o));
    cutoffIso = Number.isFinite(minHoldoutMs) ? new Date(minHoldoutMs).toISOString() : null;
  } else {
    // 订单切分:先按订单分组,再用确定性哈希排序,取尾部若干订单做留出集,
    // 这样既不依赖输入顺序,也不会把同一订单拆开。
    const groups = new Map();
    for (const o of valid) {
      const key = orderKeyOf(o);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    }
    const keys = Array.from(groups.keys()).sort((a, b) => {
      const ha = fnv1a(a);
      const hb = fnv1a(b);
      if (ha !== hb) return ha - hb;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    if (keys.length < 2) {
      errors.push({
        code: FIT_ERROR_CODES.SPLIT_INSUFFICIENT_SAMPLES,
        field: 'orderId',
        message: `有效订单组只有 ${keys.length} 个,无法在不跨集的前提下切分,报告无法验证`,
      });
      return {
        ok: false,
        by,
        ratio,
        train: [],
        holdout: [],
        errors,
        ignored,
        orderAttribution,
        warnings,
        trainCount: 0,
        holdoutCount: 0,
      };
    }
    let holdoutGroups = Math.ceil(keys.length * ratio);
    holdoutGroups = Math.max(1, Math.min(keys.length - 1, holdoutGroups));
    const holdoutKeys = new Set(keys.slice(keys.length - holdoutGroups));
    for (const o of valid) {
      if (holdoutKeys.has(orderKeyOf(o))) holdout.push(o);
      else train.push(o);
    }
    let minHoldoutMs = Infinity;
    for (const o of holdout) minHoldoutMs = Math.min(minHoldoutMs, parseObservationMs(o));
    cutoffIso = Number.isFinite(minHoldoutMs) ? new Date(minHoldoutMs).toISOString() : null;
  }

  // 切分后复核:两侧都要够数,且订单集合不得相交
  const trainOrders = new Set(train.map(orderKeyOf));
  const holdOrders = new Set(holdout.map(orderKeyOf));
  const overlap = [];
  for (const key of trainOrders) if (holdOrders.has(key)) overlap.push(key);

  if (train.length < minPerSide || holdout.length < minPerSide) {
    errors.push({
      code: FIT_ERROR_CODES.SPLIT_INSUFFICIENT_SAMPLES,
      field: 'observations',
      message: `切分后训练 ${train.length} 条 / 留出 ${holdout.length} 条,未达到每侧 ${minPerSide} 条,报告无法验证`,
    });
  }
  if (overlap.length > 0) {
    // 理论上不会发生,出现即说明去泄漏逻辑被改坏(变异体防线)
    errors.push({
      code: FIT_ERROR_CODES.SPLIT_INSUFFICIENT_SAMPLES,
      field: 'orderId',
      message: `订单跨训练/留出集:${overlap.join(', ')},数据泄漏`,
    });
  }

  return {
    ok: errors.length === 0,
    by,
    ratio,
    minPerSide,
    cutoffIso,
    durationMode,
    trainCount: train.length,
    holdoutCount: holdout.length,
    trainOrderCount: trainOrders.size,
    holdoutOrderCount: holdOrders.size,
    orderOverlap: overlap,
    orderAttribution,
    warnings,
    train,
    holdout,
    ignored,
    ignoredCount: ignored.length,
    errors,
  };
}

// ---------- 评估 ----------

// 兼容两种入参:fitDurationModel 的返回值,或直接给分组模型数组
function normalizeFitForEval(model) {
  // 数组形态:假定每项自带 groupKey 与 models
  if (Array.isArray(model)) return { groupBy: DEFAULT_GROUP_BY, groups: model.filter(isPlainObject) };
  if (!isPlainObject(model)) return null;
  if (Array.isArray(model.groups)) return model;
  return null;
}

// 分组误差:按数据集自带的分组键聚合(WAPE 分母为组内实际值之和)
function emptyAccumulator() {
  return { n: 0, absErrorSum: 0, actualSum: 0, squaredErrorSum: 0, biasSum: 0, covered: 0 };
}

function finalizeAccumulator(acc) {
  return {
    sampleCount: acc.n,
    // WAPE 的权重是实际值之和,不是样本数:分母错写成 n 会把 WAPE 算成 MAE
    actualSum: acc.actualSum,
    absErrorSum: acc.absErrorSum,
    wape: acc.actualSum > 0 ? acc.absErrorSum / acc.actualSum : null,
    mae: acc.n > 0 ? acc.absErrorSum / acc.n : null,
    rmse: acc.n > 0 ? Math.sqrt(acc.squaredErrorSum / acc.n) : null,
    bias: acc.n > 0 ? acc.biasSum / acc.n : null,
    coverage: acc.n > 0 ? acc.covered / acc.n : null,
  };
}

/**
 * 在留出集上评估拟合质量(04 §6.3)。
 *
 * @param {object} model fitDurationModel 的返回值
 * @param {object[]} holdout 留出集观测
 * @param {object} [options]
 * @param {string} [options.modelType] 使用哪种模型,默认 mean
 * @param {'reject'|'fallback'} [options.onOutOfScope] 越界样本的处理,默认 reject(不计入指标)
 * @param {object} [options.fallbackModel] fallback 模式下使用的模型
 * @returns {object} { ok, wape, mae, bias, coverage95, groupErrors, errors }
 */
export function evaluateFit(model, holdout, options = {}) {
  const errors = [];
  const fit = normalizeFitForEval(model);
  const modelType = options.modelType === undefined ? 'mean' : options.modelType;
  const onOutOfScope = options.onOutOfScope === undefined ? 'reject' : options.onOutOfScope;

  if (!fit || !DURATION_MODEL_TYPES.includes(modelType)) {
    errors.push({
      code: FIT_ERROR_CODES.EVAL_MODEL_INVALID,
      field: 'model',
      message: `模型无效或不支持:${String(modelType)}`,
    });
    return {
      ok: false,
      wape: null,
      mae: null,
      bias: null,
      coverage95: null,
      groupErrors: [],
      errors,
      sampleCount: 0,
    };
  }
  if (!Array.isArray(holdout)) {
    errors.push({
      code: FIT_ERROR_CODES.EVAL_EMPTY_HOLDOUT,
      field: 'holdout',
      message: '留出集必须是数组',
    });
    return {
      ok: false,
      wape: null,
      mae: null,
      bias: null,
      coverage95: null,
      groupErrors: [],
      errors,
      sampleCount: 0,
    };
  }
  if (holdout.length === 0) {
    errors.push({
      code: FIT_ERROR_CODES.EVAL_EMPTY_HOLDOUT,
      field: 'holdout',
      message: '留出集为空,无法评估,报告无法验证',
    });
    return {
      ok: false,
      wape: null,
      mae: null,
      bias: null,
      coverage95: null,
      groupErrors: [],
      errors,
      sampleCount: 0,
    };
  }

  const total = emptyAccumulator();
  const byGroup = new Map();
  const unmatched = [];
  const outOfScope = [];
  let intervalLevel = null;
  let ignoredCount = 0;
  // 评估必须与拟合用同一时长口径(纯加工 vs 总时长),否则指标会系统性偏移
  const evalDurationMode = fit.durationMode === 'total' ? 'total' : 'pure';

  for (let i = 0; i < holdout.length; i++) {
    const o = holdout[i];
    if (sampleRejectReason(o, evalDurationMode) !== null) {
      ignoredCount += 1;
      continue;
    }
    const hit = findGroup(fit, o);
    if (!hit || !hit.group || !isPlainObject(hit.group.models)) {
      unmatched.push({ observationId: o.observationId || null, reason: 'GROUP_NOT_FITTED' });
      continue;
    }
    if (hit.group.status !== 'FITTED') {
      unmatched.push({ observationId: o.observationId || null, reason: 'INSUFFICIENT_SAMPLES' });
      continue;
    }
    let groupModel = hit.group.models[modelType];
    if (!isPlainObject(groupModel)) {
      unmatched.push({ observationId: o.observationId || null, reason: 'MODEL_TYPE_MISSING' });
      continue;
    }

    // 外推保护:超出适用范围默认拒绝计入,绝不静默外推(04 §6.5)
    const scope = checkApplicability(hit.group.applicability, {
      equipmentId: o.equipmentId,
      operationId: o.operationId,
      thicknessMm: o.product ? o.product.thicknessMm : null,
      shiftId: o.shiftId,
      orderType: o.product ? o.product.orderType : null,
    });
    if (!scope.ok) {
      if (onOutOfScope === 'fallback' && isPlainObject(options.fallbackModel)) {
        groupModel = options.fallbackModel;
      } else {
        outOfScope.push({ observationId: o.observationId || null, field: scope.field, message: scope.message });
        continue;
      }
    }

    const prediction = predictDuration(groupModel);
    if (!prediction) {
      unmatched.push({ observationId: o.observationId || null, reason: 'MODEL_TYPE_MISSING' });
      continue;
    }

    const actual = durationOf(o, evalDurationMode);
    const error = prediction.point - actual;
    const absError = Math.abs(error);
    const covered =
      isNum(prediction.interval.lower) &&
      isNum(prediction.interval.upper) &&
      actual >= prediction.interval.lower &&
      actual <= prediction.interval.upper;
    intervalLevel = prediction.interval.level;

    total.n += 1;
    total.absErrorSum += absError;
    total.actualSum += actual;
    total.squaredErrorSum += error * error;
    total.biasSum += error;
    if (covered) total.covered += 1;

    const key = hit.groupKey;
    if (!byGroup.has(key)) byGroup.set(key, emptyAccumulator());
    const g = byGroup.get(key);
    g.n += 1;
    g.absErrorSum += absError;
    g.actualSum += actual;
    g.squaredErrorSum += error * error;
    g.biasSum += error;
    if (covered) g.covered += 1;
  }

  if (total.n === 0) {
    errors.push({
      code: FIT_ERROR_CODES.EVAL_NO_MATCHED_SAMPLES,
      field: 'holdout',
      message: `留出集没有可评估样本(未匹配 ${unmatched.length} 条 / 越界 ${outOfScope.length} 条),报告无法验证`,
    });
    return {
      ok: false,
      wape: null,
      mae: null,
      bias: null,
      coverage95: null,
      modelType,
      groupErrors: [],
      unmatched,
      unmatchedCount: unmatched.length,
      outOfScope,
      outOfScopeCount: outOfScope.length,
      ignoredCount,
      errors,
      sampleCount: 0,
    };
  }

  const metrics = finalizeAccumulator(total);
  const [coverageMin, coverageMax] = options.coverageRange || DEFAULT_COVERAGE_RANGE;
  const coverage95 = metrics.coverage;

  const groupErrors = Array.from(byGroup.entries())
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([groupKey, acc]) => ({ groupKey, ...finalizeAccumulator(acc) }));

  return {
    ok: true,
    modelType,
    intervalLevel,
    sampleCount: metrics.sampleCount,
    wape: metrics.wape,
    mae: metrics.mae,
    rmse: metrics.rmse,
    bias: metrics.bias,
    coverage95,
    // 04 §6.4:覆盖率应落在 90%~98%,过高说明区间过宽,过低说明亏欠
    coverageWithinTarget: coverage95 !== null && coverage95 >= coverageMin && coverage95 <= coverageMax,
    actualSum: metrics.actualSum,
    absErrorSum: total.absErrorSum,
    groupErrors,
    unmatched,
    unmatchedCount: unmatched.length,
    outOfScope,
    outOfScopeCount: outOfScope.length,
    ignoredCount,
    errors,
  };
}

/**
 * 验收判定(04 §6.4):留出集 WAPE 相比基线下降 ≥20%,覆盖率 90%~98%,样本量足够。
 * 样本不足时 verdict 为 INSUFFICIENT_SAMPLES,不给"通过"结论。
 */
export function evaluateAcceptance(input = {}) {
  const minSamples = isNum(input.minSamples) ? input.minSamples : DEFAULT_MIN_SAMPLES;
  const minImprovement = isNum(input.minImprovement) ? input.minImprovement : DEFAULT_MIN_IMPROVEMENT;
  const coverageRange = input.coverageRange || DEFAULT_COVERAGE_RANGE;
  const messages = [];

  const sampleCount = input.sampleCount;
  if (!isNum(sampleCount) || sampleCount < minSamples) {
    messages.push(`留出集样本 ${String(sampleCount)} 少于 ${minSamples},报告无法验证`);
    return {
      ok: false,
      verdict: 'INSUFFICIENT_SAMPLES',
      improvement: null,
      checks: { sampleSufficient: false, wapeImproved: null, coverageInRange: null },
      messages,
    };
  }

  const baselineWape = input.baselineWape;
  const candidateWape = input.candidateWape;
  if (!isNum(baselineWape) || !isNum(candidateWape) || baselineWape <= 0) {
    messages.push('基线 WAPE 或候选 WAPE 缺失/非正,无法计算相对改善');
    return {
      ok: false,
      verdict: 'INVALID_INPUT',
      improvement: null,
      checks: { sampleSufficient: true, wapeImproved: null, coverageInRange: null },
      messages,
    };
  }

  const improvement = (baselineWape - candidateWape) / baselineWape;
  const wapeImproved = improvement >= minImprovement - 1e-12;
  if (!wapeImproved) {
    messages.push(
      `WAPE 改善 ${(improvement * 100).toFixed(2)}% 低于要求 ${(minImprovement * 100).toFixed(0)}%`,
    );
  }

  let coverageInRange = null;
  if (isNum(input.coverage95)) {
    coverageInRange = input.coverage95 >= coverageRange[0] && input.coverage95 <= coverageRange[1];
    if (!coverageInRange) {
      messages.push(
        `95% 区间覆盖率 ${(input.coverage95 * 100).toFixed(2)}% 不在 ${coverageRange[0] * 100}%~${coverageRange[1] * 100}% 内`,
      );
    }
  } else {
    messages.push('缺少覆盖率,无法判定区间质量');
  }

  const ok = wapeImproved && coverageInRange === true;
  return {
    ok,
    verdict: ok ? 'PASS' : 'FAIL',
    improvement,
    checks: { sampleSufficient: true, wapeImproved, coverageInRange },
    messages,
  };
}
