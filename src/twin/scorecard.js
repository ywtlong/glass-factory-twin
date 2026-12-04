// DT-401 真实度评分卡纯逻辑
// 作用：把"数字孪生到底像不像真的"拆成 6 个固定权重维度，每个评估单元给出双分数
// （成熟度 M 取 0..4、证据置信度 C 取 0..1），再加权聚合成机器可校验的发布门禁。
// 设计依据：docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 8 节。
// 约束：纯逻辑，零 THREE、零 DOM、零时间与随机依赖，不读写文件，可直接在 Node 中单测。
// 口径：维度分 = (M / 4) * C，即成熟度按证据置信度打折；单元分 = 六维加权和。

export const SCORECARD_SCHEMA_VERSION = '1.0';

// 成熟度上限，对应 04 文档 8.3 的 0..4 五档。
export const MATURITY_MAX = 4;

// 维度权重固定：出处 15%、几何 20%、工艺行为 25%、系统因果 20%、数据真实性 10%、可视交互 10%。
// 冻结后不允许运行时改写，改权重等于改评分语义。
export const DIMENSIONS = Object.freeze([
  Object.freeze({ id: 'provenance', label: '出处与规格', weight: 0.15 }),
  Object.freeze({ id: 'geometry', label: '几何与形态', weight: 0.2 }),
  Object.freeze({ id: 'process', label: '工艺与行为', weight: 0.25 }),
  Object.freeze({ id: 'causality', label: '系统因果', weight: 0.2 }),
  Object.freeze({ id: 'dataTruth', label: '数据真实性', weight: 0.1 }),
  Object.freeze({ id: 'visual', label: '可视与交互证据', weight: 0.1 }),
]);

export const DIMENSION_IDS = Object.freeze(DIMENSIONS.map((dim) => dim.id));

// 成熟度分档含义，仅供报告与提示语使用，不参与计算。
export const MATURITY_LABELS = Object.freeze([
  '0 占位或无法验证',
  '1 有定性出处，形态/行为未核',
  '2 关键参数和形态有可复现证据',
  '3 行为与真实工艺对照，偏差受控',
  '4 系统因果闭合，并经独立证伪和真实场景验证',
]);

// 发布门禁阻断码：前 6 条为 04 文档 8.4 的硬约束，其余为数据缺失与阈值不足。
export const BLOCKER_CODES = Object.freeze({
  SCORECARD_EMPTY: 'SCORECARD_EMPTY',
  KEY_PARAM_NO_PROVENANCE: 'KEY_PARAM_NO_PROVENANCE',
  CRITERION_SELF_CERTIFIED: 'CRITERION_SELF_CERTIFIED',
  UNEXPLAINED_BASELINE_DRIFT: 'UNEXPLAINED_BASELINE_DRIFT',
  P1_OPEN: 'P1_OPEN',
  DEMO_COMPRESSION_UNDISCLOSED: 'DEMO_COMPRESSION_UNDISCLOSED',
  REALDATA_FALLBACK_SILENT: 'REALDATA_FALLBACK_SILENT',
  TOTAL_SCORE_BELOW_MIN: 'TOTAL_SCORE_BELOW_MIN',
  DIMENSION_SCORE_BELOW_MIN: 'DIMENSION_SCORE_BELOW_MIN',
  MATURITY_BELOW_MIN: 'MATURITY_BELOW_MIN',
});

// 门禁阈值：总分 0.70、单维不低于 0.50、单维成熟度不低于 2（占位级不得发布）。
export const RELEASE_THRESHOLDS = Object.freeze({
  minTotal: 0.7,
  minDimensionScore: 0.5,
  minDimensionMaturity: 2,
  minUnits: 1,
});

const EPS = 1e-9;
const DIMENSION_BY_ID = new Map(DIMENSIONS.map((dim) => [dim.id, dim]));

export class ScorecardError extends Error {
  constructor(code, message, path = null) {
    super(message);
    this.name = 'ScorecardError';
    this.code = code;
    this.path = path;
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function entryWeight(unit) {
  return unit.weight === undefined ? 1 : unit.weight;
}

// 校验单个评估单元，返回问题清单而不抛错，便于一次性报全所有越界。
function validateUnit(unit, index) {
  const issues = [];
  const base = `units[${index}]`;
  if (!isPlainObject(unit)) {
    issues.push({ code: 'UNIT_NOT_OBJECT', message: '评估单元必须是对象', path: base });
    return issues;
  }
  if (typeof unit.unitId !== 'string' || unit.unitId.trim() === '') {
    issues.push({ code: 'UNIT_ID_MISSING', message: '评估单元缺少 unitId', path: `${base}.unitId` });
  }
  const weight = entryWeight(unit);
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) {
    issues.push({ code: 'UNIT_WEIGHT_INVALID', message: '单元权重必须是大于 0 的有限数', path: `${base}.weight` });
  }
  const scores = unit.scores;
  if (!isPlainObject(scores)) {
    issues.push({ code: 'SCORES_MISSING', message: '评估单元缺少 scores 维度分数', path: `${base}.scores` });
    return issues;
  }
  for (const key of Object.keys(scores)) {
    if (!DIMENSION_BY_ID.has(key)) {
      issues.push({ code: 'DIMENSION_UNKNOWN', message: `未知维度 ${key}`, path: `${base}.scores.${key}` });
    }
  }
  for (const dim of DIMENSIONS) {
    const entry = scores[dim.id];
    const path = `${base}.scores.${dim.id}`;
    if (!isPlainObject(entry)) {
      issues.push({ code: 'DIMENSION_MISSING', message: `缺少维度 ${dim.label}（${dim.id}）`, path });
      continue;
    }
    const maturity = entry.maturity;
    if (typeof maturity !== 'number' || !Number.isFinite(maturity)) {
      issues.push({ code: 'MATURITY_OUT_OF_RANGE', message: `成熟度必须是 0..${MATURITY_MAX} 的数`, path: `${path}.maturity` });
    } else if (!Number.isInteger(maturity)) {
      issues.push({ code: 'MATURITY_NOT_INTEGER', message: '成熟度必须是整数档位', path: `${path}.maturity` });
    } else if (maturity < 0 || maturity > MATURITY_MAX) {
      issues.push({ code: 'MATURITY_OUT_OF_RANGE', message: `成熟度 ${maturity} 越界，允许 0..${MATURITY_MAX}`, path: `${path}.maturity` });
    }
    const confidence = entry.confidence;
    if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      issues.push({ code: 'CONFIDENCE_OUT_OF_RANGE', message: `证据置信度必须是 0..1 的数，收到 ${String(confidence)}`, path: `${path}.confidence` });
    }
  }
  return issues;
}

function assertUnit(unit, index) {
  const issues = validateUnit(unit, index);
  if (issues.length > 0) {
    const first = issues[0];
    throw new ScorecardError(first.code, first.message, first.path);
  }
}

// 归一化为固定形状，丢弃未知字段，保证下游聚合只看到 6 个维度。
function normalizeUnit(unit) {
  const scores = {};
  for (const dim of DIMENSIONS) {
    const entry = unit.scores[dim.id];
    scores[dim.id] = { maturity: entry.maturity, confidence: entry.confidence };
  }
  return {
    unitId: unit.unitId,
    label: typeof unit.label === 'string' ? unit.label : null,
    weight: entryWeight(unit),
    scores,
  };
}

// 创建评分卡：校验并固化维度表与单元列表。
// 空单元列表允许创建（便于先出骨架），但聚合与门禁会给出 SCORECARD_EMPTY。
export function createScorecard(options = {}) {
  if (!isPlainObject(options)) {
    throw new ScorecardError('OPTIONS_NOT_OBJECT', 'createScorecard 需要对象参数');
  }
  const units = options.units === undefined ? [] : options.units;
  if (!Array.isArray(units)) {
    throw new ScorecardError('UNITS_NOT_ARRAY', 'units 必须是数组', 'units');
  }
  const issues = [];
  const seen = new Set();
  units.forEach((unit, index) => {
    issues.push(...validateUnit(unit, index));
    if (isPlainObject(unit) && typeof unit.unitId === 'string' && unit.unitId.trim() !== '') {
      if (seen.has(unit.unitId)) {
        issues.push({ code: 'UNIT_ID_DUPLICATE', message: `unitId 重复：${unit.unitId}`, path: `units[${index}].unitId` });
      }
      seen.add(unit.unitId);
    }
  });
  if (issues.length > 0) {
    const first = issues[0];
    throw new ScorecardError(first.code, first.message, first.path);
  }
  return {
    schemaVersion: SCORECARD_SCHEMA_VERSION,
    releaseId: options.releaseId === undefined ? null : options.releaseId,
    modelVersion: options.modelVersion === undefined ? null : options.modelVersion,
    parameterVersion: options.parameterVersion === undefined ? null : options.parameterVersion,
    dimensions: DIMENSIONS.map((dim) => ({ id: dim.id, label: dim.label, weight: dim.weight })),
    units: units.map(normalizeUnit),
  };
}

// 单单元打分：维度分 = (M / 4) * C，单元分 = Σ(维度权重 × 维度分)。
export function scoreUnit(unit, unitIndex = 0) {
  assertUnit(unit, unitIndex);
  const normalized = normalizeUnit(unit);
  const scores = {};
  let total = 0;
  let minMaturity = MATURITY_MAX;
  for (const dim of DIMENSIONS) {
    const entry = normalized.scores[dim.id];
    const normalizedMaturity = entry.maturity / MATURITY_MAX;
    const score = normalizedMaturity * entry.confidence;
    const weighted = dim.weight * score;
    total += weighted;
    if (entry.maturity < minMaturity) minMaturity = entry.maturity;
    scores[dim.id] = {
      maturity: entry.maturity,
      confidence: entry.confidence,
      normalized: normalizedMaturity,
      score,
      weighted,
    };
  }
  return {
    unitId: normalized.unitId,
    label: normalized.label,
    weight: normalized.weight,
    scores,
    total,
    total100: total * 100,
    minMaturity,
  };
}

// 解析输入：既接受评分卡对象，也接受裸单元数组。
function resolveUnits(input) {
  if (Array.isArray(input)) return input;
  if (isPlainObject(input) && Array.isArray(input.units)) return input.units;
  throw new ScorecardError('UNITS_NOT_ARRAY', '需要评分卡对象或评估单元数组', 'units');
}

// 聚合：单元按 weight 加权平均；维度分同样按单元权重加权，贡献 = 维度权重 × 维度分，
// 因此 Σ贡献 与总分恒等（同一线性组合）。
export function aggregateScore(input) {
  const units = resolveUnits(input);
  if (units.length === 0) {
    return {
      ok: false,
      code: BLOCKER_CODES.SCORECARD_EMPTY,
      unitCount: 0,
      total: null,
      total100: null,
      dimensions: {},
      units: [],
    };
  }
  const scored = units.map((unit, index) => scoreUnit(unit, index));
  const weightSum = scored.reduce((sum, item) => sum + item.weight, 0);
  const dimensions = {};
  let total = 0;
  for (const dim of DIMENSIONS) {
    let acc = 0;
    let minMaturity = MATURITY_MAX;
    for (const item of scored) {
      const entry = item.scores[dim.id];
      acc += item.weight * entry.score;
      if (entry.maturity < minMaturity) minMaturity = entry.maturity;
    }
    const score = acc / weightSum;
    const contribution = dim.weight * score;
    total += contribution;
    dimensions[dim.id] = {
      id: dim.id,
      label: dim.label,
      weight: dim.weight,
      score,
      score100: score * 100,
      contribution,
      minMaturity,
    };
  }
  return {
    ok: true,
    code: null,
    unitCount: scored.length,
    total,
    total100: total * 100,
    dimensions,
    units: scored.map((item) => ({
      unitId: item.unitId,
      label: item.label,
      weight: item.weight,
      total: item.total,
      total100: item.total100,
      minMaturity: item.minMaturity,
    })),
  };
}

// 硬约束检查：缺省即视为不满足（fail-closed），避免忘记填 checks 就放行。
const HARD_CHECKS = Object.freeze([
  {
    key: 'keyParametersProvenanced',
    code: BLOCKER_CODES.KEY_PARAM_NO_PROVENANCE,
    message: '关键安全/工艺参数缺少出处，不得评可发布真实度',
  },
  {
    key: 'criteriaIndependent',
    code: BLOCKER_CODES.CRITERION_SELF_CERTIFIED,
    message: '关键判据恒真或与产品同源自证',
  },
  {
    key: 'baselineDriftExplained',
    code: BLOCKER_CODES.UNEXPLAINED_BASELINE_DRIFT,
    message: '存在未解释的基线漂移',
  },
  {
    key: 'demoCompressionDisclosed',
    code: BLOCKER_CODES.DEMO_COMPRESSION_UNDISCLOSED,
    message: '演示压缩时间未在界面披露',
  },
  {
    key: 'realDataFallbackDisclosed',
    code: BLOCKER_CODES.REALDATA_FALLBACK_SILENT,
    message: '真实数据回退演示参数但界面未提示',
  },
]);

// 发布门禁：六类硬约束 + 阈值（总分、单维分、单维成熟度）+ 空评分卡。
// checks 字段：keyParametersProvenanced / criteriaIndependent / baselineDriftExplained /
// demoCompressionDisclosed / realDataFallbackDisclosed 取 true 表示已满足，
// openP1Count 取 0 表示 P1 全部关闭。
export function evaluateReleaseGate(options = {}) {
  if (!isPlainObject(options)) {
    throw new ScorecardError('OPTIONS_NOT_OBJECT', 'evaluateReleaseGate 需要对象参数');
  }
  const source = options.scorecard === undefined ? options.units : options.scorecard;
  const checks = isPlainObject(options.checks) ? options.checks : {};
  const limits = Object.assign({}, RELEASE_THRESHOLDS, isPlainObject(options.thresholds) ? options.thresholds : {});
  const blockers = [];

  const aggregate = aggregateScore(source);
  if (!aggregate.ok) {
    blockers.push({
      code: BLOCKER_CODES.SCORECARD_EMPTY,
      kind: 'hard',
      message: '评分卡没有任何评估单元，无法计算真实度',
    });
  } else if (aggregate.unitCount < limits.minUnits) {
    blockers.push({
      code: BLOCKER_CODES.SCORECARD_EMPTY,
      kind: 'hard',
      message: `评估单元数 ${aggregate.unitCount} 少于门禁要求 ${limits.minUnits}`,
    });
  }

  for (const rule of HARD_CHECKS) {
    if (checks[rule.key] !== true) {
      blockers.push({ code: rule.code, kind: 'hard', message: rule.message });
    }
  }
  if (checks.openP1Count !== 0) {
    blockers.push({
      code: BLOCKER_CODES.P1_OPEN,
      kind: 'hard',
      message: `P1 未关闭：${checks.openP1Count === undefined ? '未提供 openP1Count' : checks.openP1Count}`,
    });
  }

  if (aggregate.ok) {
    if (aggregate.total < limits.minTotal - EPS) {
      blockers.push({
        code: BLOCKER_CODES.TOTAL_SCORE_BELOW_MIN,
        kind: 'threshold',
        message: `总分 ${(aggregate.total * 100).toFixed(2)} 低于最低要求 ${(limits.minTotal * 100).toFixed(2)}`,
      });
    }
    for (const dim of DIMENSIONS) {
      const item = aggregate.dimensions[dim.id];
      if (item.score < limits.minDimensionScore - EPS) {
        blockers.push({
          code: BLOCKER_CODES.DIMENSION_SCORE_BELOW_MIN,
          kind: 'threshold',
          dimension: dim.id,
          message: `维度 ${dim.label} 得分 ${(item.score * 100).toFixed(2)} 低于单维下限 ${(limits.minDimensionScore * 100).toFixed(2)}`,
        });
      }
      if (item.minMaturity < limits.minDimensionMaturity) {
        blockers.push({
          code: BLOCKER_CODES.MATURITY_BELOW_MIN,
          kind: 'threshold',
          dimension: dim.id,
          message: `维度 ${dim.label} 存在成熟度 ${item.minMaturity} 的单元，低于门禁要求 ${limits.minDimensionMaturity}`,
        });
      }
    }
  }

  const blockerCodes = [];
  for (const blocker of blockers) {
    if (!blockerCodes.includes(blocker.code)) blockerCodes.push(blocker.code);
  }
  return {
    releaseGate: blockers.length === 0,
    status: blockers.length === 0 ? 'pass' : 'blocked',
    schemaVersion: SCORECARD_SCHEMA_VERSION,
    unitCount: aggregate.unitCount,
    score: aggregate.total,
    score100: aggregate.total100,
    thresholds: limits,
    blockers,
    blockerCodes,
  };
}
