// DT-406/407/408 实验统计纯逻辑
// 作用：把三份原始实验数据（视觉盲评打分、用户任务记录、性能前后对照）算成可判定的结论：
//   1. summarizeVisualRatings：改前改后中位数、提升分、评审偏好率，并按 5 人门槛判是否可采信；
//   2. summarizeUserTasks：任务成功率、完成时间中位数、点击中位数、错误率，并抽出
//      "找瓶颈用时 / What-if 点击数 / 数据来源辨认率"三个验收直接要用的量；
//   3. comparePerformance：逐指标算差量，用噪声掩膜判定"差异是否可分辨"，标低分辨力机位。
// 设计依据：docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 9 节（视觉盲评 ≥5 人、
// 5 分制、中位数 +2、偏好 ≥80%、反向自证）、第 10 节（30 秒找瓶颈、3 次点击 What-if、来源辨认 100%）、
// 第 11.3 节（会话噪声超过 1% 的机位标低分辨力）；06 文档 DT-406/407/408。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟、零随机；排序与汇总全部确定性，同输入同输出。
//
// 统计口径：
//   中位数取偶数个样本时中间两数的均值（会出现 3.5 这类半档分，这是真实的分档结果，不做取整）；
//   偏好率分母包含"平票"评审（保守口径），同时另给剔除平票的 rateExcludingTies 供参考；
//   噪声掩膜：|变化率| <= 噪声比例时判为"不可分辨"，不参与达标/回退结论。

export const EXPERIMENT_SCHEMA_VERSION = '1.0';

// 04 文档 9.3 / 9.4 的目标值，集中在此以免多处硬编码。
export const VISUAL_TARGETS = Object.freeze({
  minReviewers: 5,
  maxScore: 5,
  medianGain: 2,
  preferenceRate: 0.8,
  // 单场景至少 3 份对照打分才算"可采信"的场景级结论。
  minSceneReviews: 3,
});

// 04 文档 10.3 的目标值。
export const USER_TASK_TARGETS = Object.freeze({
  bottleneckFindSec: 30,
  whatIfClicks: 3,
  sourceRecognitionRate: 1,
  successRate: 0.9,
});

// 04 文档 11.3：会话间噪声超过 1% 的机位一律标低分辨力。
export const DEFAULT_NOISE_RATIO = 0.01;

// 指标方向的默认启发式。名字命中"越大越好"的词就按越高越好，命中"越小越好"的词按越低越好，
// 其余按中性处理（只报变化，不判好坏）。调用方可用 options.directions 覆盖。
const HIGHER_IS_BETTER = [/fps/i, /score/i, /rate/i, /throughput/i, /yield/i, /pass/i, /availability/i];
const LOWER_IS_BETTER = [
  /drawcall/i,
  /draw_calls/i,
  /cpu/i,
  /gpu/i,
  /memory/i,
  /triangle/i,
  /texture/i,
  /raycast/i,
  /latency/i,
  /\bms\b/i,
  /boot/i,
  /fcp/i,
  /\blod\b/i,
];

export class ExperimentError extends Error {
  constructor(code, message, path = null) {
    super(message);
    this.name = 'ExperimentError';
    this.code = code;
    this.path = path;
  }
}

const fail = (code, message, path = null) => {
  throw new ExperimentError(code, message, path);
};

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const round = (value, digits = 3) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

const assertRows = (rows, field) => {
  if (!Array.isArray(rows)) {
    fail('EXPERIMENT_INPUT_INVALID', `${field} 必须是数组，实际为 ${typeof rows}`, field);
  }
};

const readNumber = (value, label, path) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    fail('EXPERIMENT_INPUT_INVALID', `${label} 必须是有限数，实际为 ${String(value)}`, path);
  }
  return parsed;
};

function median(values) {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

const mean = (values) => (values.length === 0 ? null : values.reduce((sum, item) => sum + item, 0) / values.length);

// 分位数用最近秩法，避免插值让 p90 落在两个真实观测之间而失去"实测"含义。
function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const rank = Math.ceil(clamp(p, 0, 1) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))];
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const byKeyAsc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------------------
// DT-406 视觉盲评
// ---------------------------------------------------------------------------

const readRatingRow = (row, index, maxScore) => {
  const path = `rows[${index}]`;
  if (!isPlainObject(row)) {
    fail('EXPERIMENT_INPUT_INVALID', `${path} 必须是对象`, path);
  }
  const reviewerId = row.reviewerId === undefined || row.reviewerId === null ? '' : String(row.reviewerId).trim();
  if (reviewerId === '') {
    fail('EXPERIMENT_INPUT_INVALID', `${path}.reviewerId 必填`, `${path}.reviewerId`);
  }
  const sceneId = row.sceneId === undefined || row.sceneId === null ? '' : String(row.sceneId).trim();
  if (sceneId === '') {
    fail('EXPERIMENT_INPUT_INVALID', `${path}.sceneId 必填`, `${path}.sceneId`);
  }
  const versionRaw = row.version === undefined || row.version === null ? '' : String(row.version).trim().toLowerCase();
  if (versionRaw !== 'before' && versionRaw !== 'after') {
    fail('EXPERIMENT_INPUT_INVALID', `${path}.version 只能是 before 或 after，实际为 ${String(row.version)}`, `${path}.version`);
  }
  const score = readNumber(row.score, `${path}.score`, `${path}.score`);
  if (score < 0 || score > maxScore) {
    fail('EXPERIMENT_INPUT_INVALID', `${path}.score 必须落在 0..${maxScore}，实际为 ${score}`, `${path}.score`);
  }
  return { reviewerId, sceneId, version: versionRaw, score };
};

// 把 (评审, 场景) 的打分聚成一张对照表，缺一侧就进 missingPairs，绝不拿单侧平均冒充提升。
function buildPairs(rows) {
  const map = new Map();
  for (const row of rows) {
    const key = `${row.reviewerId}\u0000${row.sceneId}\u0000${row.version}`;
    map.set(key, row.score);
  }
  const reviewers = [...new Set(rows.map((row) => row.reviewerId))].sort(byKeyAsc);
  const scenes = [...new Set(rows.map((row) => row.sceneId))].sort(byKeyAsc);

  const perScene = new Map();
  const perReviewer = new Map();
  const missingPairs = [];

  for (const sceneId of scenes) {
    perScene.set(sceneId, { before: [], after: [], pairs: [] });
  }
  for (const reviewerId of reviewers) {
    perReviewer.set(reviewerId, { before: [], after: [], pairs: [] });
  }

  for (const reviewerId of reviewers) {
    for (const sceneId of scenes) {
      const before = map.get(`${reviewerId}\u0000${sceneId}\u0000before`);
      const after = map.get(`${reviewerId}\u0000${sceneId}\u0000after`);
      if (before === undefined || after === undefined) {
        if (before !== undefined || after !== undefined) missingPairs.push({ reviewerId, sceneId });
        continue;
      }
      perScene.get(sceneId).before.push(before);
      perScene.get(sceneId).after.push(after);
      perScene.get(sceneId).pairs.push({ reviewerId, before, after, delta: after - before });
      perReviewer.get(reviewerId).before.push(before);
      perReviewer.get(reviewerId).after.push(after);
      perReviewer.get(reviewerId).pairs.push({ sceneId, before, after, delta: after - before });
    }
  }
  return { reviewers, scenes, perScene, perReviewer, missingPairs };
}

// 偏好统计：评审级"改后均值 > 改前均值"记为偏好新版；相等记平票。
function countPreferences(pairs) {
  let after = 0;
  let before = 0;
  let tie = 0;
  for (const pair of pairs) {
    if (pair.afterMean > pair.beforeMean) after += 1;
    else if (pair.afterMean < pair.beforeMean) before += 1;
    else tie += 1;
  }
  const total = after + before + tie;
  return {
    afterCount: after,
    beforeCount: before,
    tieCount: tie,
    total,
    // 保守口径：平票计入分母，等于"没有表态偏好新版"。
    rate: total === 0 ? null : after / total,
    rateExcludingTies: after + before === 0 ? null : after / (after + before),
  };
}

export function summarizeVisualRatings(rows, options = {}) {
  assertRows(rows, 'rows');
  if (!isPlainObject(options)) {
    fail('EXPERIMENT_INPUT_INVALID', 'summarizeVisualRatings 的 options 必须是对象');
  }
  const targets = Object.assign({}, VISUAL_TARGETS, isPlainObject(options.targets) ? options.targets : {});
  const parsed = rows.map((row, index) => readRatingRow(row, index, targets.maxScore));
  const { reviewers, scenes, perScene, perReviewer, missingPairs } = buildPairs(parsed);

  const sceneRows = scenes.map((sceneId) => {
    const bucket = perScene.get(sceneId);
    const medianBefore = median(bucket.before);
    const medianAfter = median(bucket.after);
    const medianGain = medianBefore === null || medianAfter === null ? null : medianAfter - medianBefore;
    const preference = countPreferences(bucket.pairs);
    const reviewCount = bucket.pairs.length;
    // 场景级结论必须两侧都有足量对照，否则只能说"样本不足"。
    const conclusive = reviewCount >= targets.minSceneReviews;
    return {
      sceneId,
      reviewCount,
      before: { count: bucket.before.length, median: round(medianBefore), mean: round(mean(bucket.before)) },
      after: { count: bucket.after.length, median: round(medianAfter), mean: round(mean(bucket.after)) },
      medianGain: round(medianGain),
      preferenceRate: round(preference.rate, 4),
      preference,
      conclusive,
      meetsMedianTarget: medianGain !== null && medianGain >= targets.medianGain - 1e-9,
      meetsPreferenceTarget: preference.rate !== null && preference.rate >= targets.preferenceRate - 1e-9,
    };
  });

  // 总体中位数按所有打分点算（不是"场景中位数的中位数"），避免场景数少时权重失真。
  const allBefore = parsed.filter((row) => row.version === 'before').map((row) => row.score);
  const allAfter = parsed.filter((row) => row.version === 'after').map((row) => row.score);
  const overallMedianBefore = median(allBefore);
  const overallMedianAfter = median(allAfter);
  // 没有任何成对对照时，"提升"没有可比性：只报两侧中位数，不报提升分。
  const pairedCount = sceneRows.reduce((sum, row) => sum + row.reviewCount, 0);
  const overallGain = pairedCount === 0 || overallMedianBefore === null || overallMedianAfter === null
    ? null
    : overallMedianAfter - overallMedianBefore;

  const reviewerMeans = reviewers.map((reviewerId) => {
    const bucket = perReviewer.get(reviewerId);
    return {
      reviewerId,
      beforeMean: mean(bucket.before),
      afterMean: mean(bucket.after),
    };
  });
  const overallPreference = countPreferences(reviewerMeans.map((item) => ({
    beforeMean: item.beforeMean,
    afterMean: item.afterMean,
  })));

  const reviewerCount = reviewers.length;
  const conclusive = reviewerCount >= targets.minReviewers;
  const meetsMedianTarget = overallGain !== null && overallGain >= targets.medianGain - 1e-9;
  const meetsPreferenceTarget = overallPreference.rate !== null && overallPreference.rate >= targets.preferenceRate - 1e-9;

  // discriminating 由调用方把反向自证结果传进来（null 表示没做）。
  const discriminating = options.discriminating === undefined ? null : options.discriminating;

  const warnings = [];
  if (missingPairs.length > 0) {
    warnings.push(`有 ${missingPairs.length} 组(评审,场景)缺少一侧打分，已排除，不参与结论`);
  }
  if (!conclusive) {
    warnings.push(`有效评审 ${reviewerCount} 人少于要求的 ${targets.minReviewers} 人，结论不可采信`);
  }
  if (discriminating === null) {
    warnings.push('缺少反向自证：无法证明评审能分辨高低精度资产');
  } else if (discriminating === false) {
    warnings.push('反向自证失败：隐藏高精度资产后评审未能识别差异，评审方法没有分辨力');
  }
  if (sceneRows.some((row) => !row.conclusive)) {
    warnings.push('存在对照样本不足的场景，其场景级结论仅供参考');
  }

  return {
    schemaVersion: EXPERIMENT_SCHEMA_VERSION,
    rowCount: parsed.length,
    reviewerCount,
    sceneCount: scenes.length,
    targets,
    sceneRows,
    scenes: sceneRows,
    inconclusiveScenes: sceneRows.filter((row) => !row.conclusive).map((row) => row.sceneId),
    preference: overallPreference,
    discriminating,
    overall: {
      reviewerCount,
      sceneCount: scenes.length,
      pairedCount,
      medianBefore: round(overallMedianBefore),
      medianAfter: round(overallMedianAfter),
      medianGain: round(overallGain),
      gainTarget: targets.medianGain,
      preferenceRate: round(overallPreference.rate, 4),
      preferenceTarget: targets.preferenceRate,
      meetsMedianTarget,
      meetsPreferenceTarget,
      conclusive,
      discriminating,
      meetsTargets: conclusive && meetsMedianTarget && meetsPreferenceTarget && discriminating !== false,
    },
    warnings,
  };
}

// ---------------------------------------------------------------------------
// DT-407 用户任务实验
// ---------------------------------------------------------------------------

// 任务归类：用任务 ID/类型的关键词把三条验收指标挑出来，避免调用方再手工映射一遍。
const TASK_PATTERNS = Object.freeze({
  bottleneck: [/瓶颈/i, /bottleneck/i, /^t1$/i],
  reason: [/等待原因/i, /reason/i, /^t2$/i],
  whatIf: [/what.?if/i, /试算/i, /^t3$/i],
  source: [/来源/i, /source/i, /^t4$/i],
  section: [/剖视/i, /section/i, /^t5$/i],
});

const classifyTask = (taskId, taskKind) => {
  const candidates = [taskId, taskKind].filter((item) => typeof item === 'string').map((item) => item.trim());
  for (const [kind, patterns] of Object.entries(TASK_PATTERNS)) {
    for (const text of candidates) {
      if (patterns.some((pattern) => pattern.test(text))) return kind;
    }
  }
  return null;
};

export function summarizeUserTasks(rows, options = {}) {
  assertRows(rows, 'rows');
  if (!isPlainObject(options)) {
    fail('EXPERIMENT_INPUT_INVALID', 'summarizeUserTasks 的 options 必须是对象');
  }
  const targets = Object.assign({}, USER_TASK_TARGETS, isPlainObject(options.targets) ? options.targets : {});
  const records = rows.map((row, index) => {
    const path = `rows[${index}]`;
    if (!isPlainObject(row)) {
      fail('EXPERIMENT_INPUT_INVALID', `${path} 必须是对象`, path);
    }
    const taskId = row.taskId === undefined || row.taskId === null ? '' : String(row.taskId).trim();
    if (taskId === '') {
      fail('EXPERIMENT_INPUT_INVALID', `${path}.taskId 必填`, `${path}.taskId`);
    }
    const durationSec = readNumber(row.durationSec, `${path}.durationSec`, `${path}.durationSec`);
    if (durationSec < 0) {
      fail('EXPERIMENT_INPUT_INVALID', `${path}.durationSec 不得为负数`, `${path}.durationSec`);
    }
    const clicks = row.clicks === undefined || row.clicks === null ? null : readNumber(row.clicks, `${path}.clicks`, `${path}.clicks`);
    if (clicks !== null && clicks < 0) {
      fail('EXPERIMENT_INPUT_INVALID', `${path}.clicks 不得为负数`, `${path}.clicks`);
    }
    return {
      participantId: row.participantId === undefined ? null : String(row.participantId),
      taskId,
      kind: classifyTask(taskId, row.taskKind),
      durationSec,
      clicks,
      // success 缺省按失败算：没记录成功就不算完成，符合 fail-closed。
      success: row.success === true,
      errorCount: row.errorCount === undefined ? 0 : readNumber(row.errorCount, `${path}.errorCount`, `${path}.errorCount`),
      difficulty: row.difficulty === undefined || row.difficulty === null
        ? null
        : readNumber(row.difficulty, `${path}.difficulty`, `${path}.difficulty`),
      correct: row.correct === undefined ? null : row.correct === true,
    };
  });

  const groupByTask = new Map();
  for (const record of records) {
    const bucket = groupByTask.get(record.taskId) || [];
    bucket.push(record);
    groupByTask.set(record.taskId, bucket);
  }

  const tasks = [...groupByTask.entries()]
    .sort((a, b) => byKeyAsc(a[0], b[0]))
    .map(([taskId, bucket]) => {
      const successCount = bucket.filter((item) => item.success).length;
      const durations = bucket.map((item) => item.durationSec);
      const clicks = bucket.filter((item) => item.clicks !== null).map((item) => item.clicks);
      const errorSum = bucket.reduce((sum, item) => sum + item.errorCount, 0);
      const difficulties = bucket.filter((item) => item.difficulty !== null).map((item) => item.difficulty);
      const withCorrect = bucket.filter((item) => item.correct !== null);
      const correctCount = withCorrect.filter((item) => item.correct).length;
      return {
        taskId,
        kind: bucket[0].kind,
        attempts: bucket.length,
        successCount,
        successRate: round(successCount / bucket.length, 4),
        medianDurationSec: round(median(durations)),
        p90DurationSec: round(percentile(durations, 0.9)),
        meanDurationSec: round(mean(durations)),
        medianClicks: round(median(clicks)),
        meanErrorCount: round(errorSum / bucket.length),
        errorRate: round(errorSum / bucket.length, 4),
        meanDifficulty: round(mean(difficulties)),
        // 只有记录了正确性的任务（例如"判断数据来源"）才有辨认率。
        correctRate: withCorrect.length === 0 ? null : round(correctCount / withCorrect.length, 4),
      };
    });

  const taskByKind = new Map();
  for (const task of tasks) {
    if (task.kind !== null && !taskByKind.has(task.kind)) taskByKind.set(task.kind, task);
  }

  const participants = new Set(records.map((record) => record.participantId).filter((id) => id !== null));
  const overallSuccess = records.length === 0 ? null : records.filter((item) => item.success).length / records.length;
  const bottleneckTask = taskByKind.get('bottleneck') || null;
  const reasonTask = taskByKind.get('reason') || null;
  const whatIfTask = taskByKind.get('whatIf') || null;
  const sourceTask = taskByKind.get('source') || null;

  // 验收用 p90 而不是中位数：目标是"绝大多数人 30 秒内能找到"，只看中位数会放过长尾。
  const bottleneckP90Sec = bottleneckTask === null ? null : bottleneckTask.p90DurationSec;
  const sourceRecognitionRate = sourceTask === null ? null : sourceTask.correctRate;

  const meetsTargets = {
    bottleneckFindSec: bottleneckP90Sec !== null && bottleneckP90Sec <= targets.bottleneckFindSec + 1e-9,
    whatIfClicks: whatIfTask !== null
      && whatIfTask.medianClicks !== null
      && whatIfTask.medianClicks <= targets.whatIfClicks + 1e-9,
    sourceRecognitionRate: sourceRecognitionRate !== null
      && sourceRecognitionRate >= targets.sourceRecognitionRate - 1e-9,
    successRate: overallSuccess !== null && overallSuccess >= targets.successRate - 1e-9,
  };

  const warnings = [];
  if (bottleneckP90Sec === null) warnings.push('缺少"找瓶颈"任务记录，无法判定 30 秒目标');
  if (whatIfTask === null) warnings.push('缺少 What-if 任务记录，无法判定 3 次点击目标');
  if (sourceRecognitionRate === null) warnings.push('缺少数据来源辨认任务记录，无法判定 100% 辨认率');

  return {
    schemaVersion: EXPERIMENT_SCHEMA_VERSION,
    rowCount: records.length,
    participantCount: participants.size,
    targets,
    tasks,
    overall: {
      attempts: records.length,
      participantCount: participants.size,
      successRate: round(overallSuccess, 4),
      successTarget: targets.successRate,
      // 下面四个量就是验收报告 DT-410 直接引用的字段。
      bottleneckFindSec: round(bottleneckP90Sec),
      bottleneckMedianSec: bottleneckTask === null ? null : bottleneckTask.medianDurationSec,
      bottleneckTarget: targets.bottleneckFindSec,
      reasonTaskMedianSec: reasonTask === null ? null : reasonTask.medianDurationSec,
      whatIfClicks: whatIfTask === null ? null : whatIfTask.medianClicks,
      whatIfClicksTarget: targets.whatIfClicks,
      sourceRecognitionRate,
      sourceRecognitionTarget: targets.sourceRecognitionRate,
      meetsTargets,
      allTargetsMet: Object.values(meetsTargets).every((value) => value === true),
    },
    warnings,
  };
}

// ---------------------------------------------------------------------------
// DT-408 性能控制组
// ---------------------------------------------------------------------------

const flattenMetrics = (input, label) => {
  if (!isPlainObject(input)) {
    fail('EXPERIMENT_INPUT_INVALID', `${label} 必须是对象`, label);
  }
  const source = isPlainObject(input.metrics) ? input.metrics : input;
  const out = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === null || value === undefined) continue;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) continue;
    out[key] = parsed;
  }
  return out;
};

const resolveDirection = (metric, overrides) => {
  if (isPlainObject(overrides) && typeof overrides[metric] === 'string') {
    const text = overrides[metric].toLowerCase();
    if (text === 'higher' || text === 'higherbetter' || text === 'up') return 'higher';
    if (text === 'lower' || text === 'lowerbetter' || text === 'down') return 'lower';
    if (text === 'neutral') return 'neutral';
  }
  if (HIGHER_IS_BETTER.some((pattern) => pattern.test(metric))) return 'higher';
  if (LOWER_IS_BETTER.some((pattern) => pattern.test(metric))) return 'lower';
  return 'neutral';
};

// 噪声参数：数字 = 全指标同一比例；对象可给 perMetric 与阈值。
function resolveNoise(noise) {
  if (noise === undefined || noise === null) {
    return { ratio: DEFAULT_NOISE_RATIO, perMetric: {}, lowResolutionThreshold: DEFAULT_NOISE_RATIO, budget: {} };
  }
  if (typeof noise === 'number') {
    if (!Number.isFinite(noise) || noise < 0) {
      fail('EXPERIMENT_INPUT_INVALID', `noise 必须是非负数，实际为 ${String(noise)}`, 'noise');
    }
    return { ratio: noise, perMetric: {}, lowResolutionThreshold: DEFAULT_NOISE_RATIO, budget: {} };
  }
  if (!isPlainObject(noise)) {
    fail('EXPERIMENT_INPUT_INVALID', 'noise 必须是数字或对象', 'noise');
  }
  const ratio = noise.ratio === undefined ? DEFAULT_NOISE_RATIO : Number(noise.ratio);
  if (!Number.isFinite(ratio) || ratio < 0) {
    fail('EXPERIMENT_INPUT_INVALID', 'noise.ratio 必须是非负数', 'noise.ratio');
  }
  const threshold = noise.lowResolutionThreshold === undefined
    ? DEFAULT_NOISE_RATIO
    : Number(noise.lowResolutionThreshold);
  if (!Number.isFinite(threshold) || threshold < 0) {
    fail('EXPERIMENT_INPUT_INVALID', 'noise.lowResolutionThreshold 必须是非负数', 'noise.lowResolutionThreshold');
  }
  const perMetric = {};
  if (noise.perMetric !== undefined) {
    if (!isPlainObject(noise.perMetric)) {
      fail('EXPERIMENT_INPUT_INVALID', 'noise.perMetric 必须是对象', 'noise.perMetric');
    }
    for (const [key, value] of Object.entries(noise.perMetric)) {
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        fail('EXPERIMENT_INPUT_INVALID', `noise.perMetric.${key} 必须是非负数`, `noise.perMetric.${key}`);
      }
      perMetric[key] = parsed;
    }
  }
  const budget = {};
  if (noise.budget !== undefined) {
    if (!isPlainObject(noise.budget)) {
      fail('EXPERIMENT_INPUT_INVALID', 'noise.budget 必须是对象', 'noise.budget');
    }
    for (const [key, value] of Object.entries(noise.budget)) {
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        fail('EXPERIMENT_INPUT_INVALID', `noise.budget.${key} 必须是非负数`, `noise.budget.${key}`);
      }
      budget[key] = parsed;
    }
  }
  return { ratio, perMetric, lowResolutionThreshold: threshold, budget };
}

export function comparePerformance(before, after, noise = undefined, options = {}) {
  const beforeMetrics = flattenMetrics(before, 'before');
  const afterMetrics = flattenMetrics(after, 'after');
  const noiseSpec = resolveNoise(noise);
  if (!isPlainObject(options)) {
    fail('EXPERIMENT_INPUT_INVALID', 'comparePerformance 的 options 必须是对象');
  }
  const directions = isPlainObject(options.directions) ? options.directions : {};

  const metricIds = [...new Set([...Object.keys(beforeMetrics), ...Object.keys(afterMetrics)])].sort(byKeyAsc);
  if (metricIds.length === 0) {
    return {
      schemaVersion: EXPERIMENT_SCHEMA_VERSION,
      metricCount: 0,
      metrics: [],
      conclusive: false,
      lowResolution: false,
      lowResolutionMetrics: [],
      maskedMetrics: [],
      improvements: [],
      regressions: [],
      unchanged: [],
      missing: [],
      budget: { exceeded: false, exceededMetrics: [], spec: noiseSpec.budget },
      noise: { ratio: noiseSpec.ratio, lowResolutionThreshold: noiseSpec.lowResolutionThreshold },
      warnings: ['没有任何可比较的数值指标'],
    };
  }

  const metrics = [];
  const missing = [];
  for (const metric of metricIds) {
    const beforeValue = beforeMetrics[metric];
    const afterValue = afterMetrics[metric];
    if (beforeValue === undefined || afterValue === undefined) {
      missing.push({ metric, before: beforeValue === undefined ? null : beforeValue, after: afterValue === undefined ? null : afterValue });
      continue;
    }
    const abs = afterValue - beforeValue;
    // 基数为 0 时百分比无定义（不是 0%，也不是无穷大），单独用 abs 判定。
    const pct = Math.abs(beforeValue) > 1e-12 ? abs / Math.abs(beforeValue) : null;
    const ratio = noiseSpec.perMetric[metric] === undefined ? noiseSpec.ratio : noiseSpec.perMetric[metric];
    const magnitude = pct === null ? (abs === 0 ? 0 : Infinity) : Math.abs(pct);
    const masked = magnitude <= ratio + 1e-12;
    const direction = resolveDirection(metric, directions);
    const lowResolution = ratio > noiseSpec.lowResolutionThreshold + 1e-12;

    let verdict;
    if (masked) {
      verdict = 'masked';
    } else if (direction === 'neutral') {
      verdict = 'changed';
    } else {
      const improved = direction === 'higher' ? abs > 0 : abs < 0;
      verdict = improved ? 'improved' : 'regressed';
    }

    metrics.push({
      metric,
      before: round(beforeValue, 4),
      after: round(afterValue, 4),
      abs: round(abs, 4),
      pct: pct === null ? null : round(pct, 4),
      pctLabel: pct === null ? null : round(pct * 100, 2),
      noiseRatio: round(ratio, 4),
      masked,
      direction,
      lowResolution,
      verdict,
    });
  }

  const maskedMetrics = metrics.filter((item) => item.masked).map((item) => item.metric);
  const lowResolutionMetrics = metrics.filter((item) => item.lowResolution).map((item) => item.metric);
  const improvements = metrics.filter((item) => item.verdict === 'improved').map((item) => item.metric);
  const regressions = metrics.filter((item) => item.verdict === 'regressed').map((item) => item.metric);
  const unchanged = metrics.filter((item) => item.verdict === 'masked').map((item) => item.metric);

  // 预算：差异绝对值（不分方向）超过分档预算即视为超预算，因为预算就是资源上限。
  const exceededMetrics = [];
  for (const item of metrics) {
    const budget = noiseSpec.budget[item.metric];
    if (budget === undefined) continue;
    const magnitude = item.pct === null ? (item.abs === 0 ? 0 : Infinity) : Math.abs(item.pct);
    if (magnitude > budget + 1e-12) exceededMetrics.push(item.metric);
  }

  const warnings = [];
  if (missing.length > 0) {
    warnings.push(`有 ${missing.length} 个指标只在一侧出现，未参与比较：${missing.map((item) => item.metric).join('、')}`);
  }
  if (lowResolutionMetrics.length > 0) {
    warnings.push(
      `以下指标会话噪声超过 ${Math.round(noiseSpec.lowResolutionThreshold * 1000) / 10}%，标记为低分辨力：`
      + lowResolutionMetrics.join('、'),
    );
  }
  if (maskedMetrics.length > 0) {
    warnings.push(`${maskedMetrics.length} 个指标的变化落在噪声掩膜内，不能当作改善或回退：${maskedMetrics.join('、')}`);
  }

  const conclusive = metrics.length > 0 && lowResolutionMetrics.length === 0;

  return {
    schemaVersion: EXPERIMENT_SCHEMA_VERSION,
    metricCount: metrics.length,
    metrics,
    // conclusive=false 表示这套实验分辨不出差异，结论必须写成"不可判定"而不是"通过"。
    conclusive,
    lowResolution: lowResolutionMetrics.length > 0,
    lowResolutionMetrics,
    maskedMetrics,
    improvements,
    regressions,
    unchanged,
    missing,
    budget: {
      exceeded: exceededMetrics.length > 0,
      exceededMetrics,
      spec: noiseSpec.budget,
    },
    noise: { ratio: noiseSpec.ratio, lowResolutionThreshold: noiseSpec.lowResolutionThreshold },
    warnings,
  };
}
