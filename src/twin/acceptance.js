// DT-409/410 验收判定纯逻辑
// 作用：把阶段闸门（G0~G11）、真实度评分卡、性能控制组、视觉盲评、用户任务实验这五类证据
// 合成一份可机器读的验收结论：通过 / 条件通过 / 失败，并列出阻断码、未验证项与附加条件。
// 设计依据：docs/digital-twin-leapfrog/README.md 第 7 节（阶段闸门表）、第 8 节（效果证明方法）、
// docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 9/10/11 节与第 16 节验收清单、
// docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-410（通过/条件通过/失败明确）。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟、零随机、零文件 IO；同输入同输出。
//
// 核心原则（fail-closed）：缺证据一律不算通过。没跑的闸门、没交的实验、无法分辨的结果，
// 都不能因为"没报错"就默认达标；未验证项会被单独列出，避免结论里出现无凭据的绿色。

import { evaluateReleaseGate } from './scorecard.js';

export const ACCEPTANCE_SCHEMA_VERSION = '1.0';

// G0~G11 闸门表。required 的取舍口径：
//   G6 视觉性能由 performance 输入（DT-408 控制组实验）作为权威证据，闸门本身在 gate runner 里
//   默认 skip（无头环境 fps 不可作判据），因此这里标为可选；
//   G9 线上哨兵只在发布后执行，发布前验收只能是"条件通过"，故标为可选并计入附加条件。
export const GATES = Object.freeze([
  Object.freeze({ id: 'G0', name: '基线', required: true }),
  Object.freeze({ id: 'G1', name: '契约', required: true }),
  Object.freeze({ id: 'G2', name: '静态', required: true }),
  Object.freeze({ id: 'G3', name: '单元', required: true }),
  Object.freeze({ id: 'G4', name: '装配', required: true }),
  Object.freeze({ id: 'G5', name: '行为', required: true }),
  Object.freeze({ id: 'G6', name: '视觉性能', required: false }),
  Object.freeze({ id: 'G7', name: '真实度', required: true }),
  Object.freeze({ id: 'G8', name: '制品', required: true }),
  Object.freeze({ id: 'G9', name: '线上', required: false }),
  Object.freeze({ id: 'G10', name: '回退', required: true }),
  Object.freeze({ id: 'G11', name: '证据', required: true }),
]);

export const GATE_IDS = Object.freeze(GATES.map((gate) => gate.id));

// 验收硬指标。集中放在这里，便于报告直接引用"阈值"列，不要在别处再写一份魔法数字。
export const ACCEPTANCE_TARGETS = Object.freeze({
  visualReviewers: 5,
  visualMedianGain: 2,
  visualPreferenceRate: 0.8,
  bottleneckFindSec: 30,
  whatIfClicks: 3,
  sourceRecognitionRate: 1,
  userTaskSuccessRate: 0.9,
});

// 阻断码。命名规则：GATE_* 闸门类、SCORECARD_* 真实度类、PERF_* 性能类、
// VISUAL_* 视觉类、USER_* 用户任务类。severity=blocker 直接判失败，
// severity=conditional 只有在没有 blocker 时把结论降为"条件通过"。
export const ACCEPTANCE_CODES = Object.freeze({
  GATE_REQUIRED_MISSING: 'GATE_REQUIRED_MISSING',
  GATE_REQUIRED_SKIPPED: 'GATE_REQUIRED_SKIPPED',
  GATE_FAILED: 'GATE_FAILED',
  GATE_INCONCLUSIVE: 'GATE_INCONCLUSIVE',
  SCORECARD_MISSING: 'SCORECARD_MISSING',
  SCORECARD_BLOCKED: 'SCORECARD_BLOCKED',
  PERF_MISSING: 'PERF_MISSING',
  PERF_BUDGET_EXCEEDED: 'PERF_BUDGET_EXCEEDED',
  PERF_INCONCLUSIVE: 'PERF_INCONCLUSIVE',
  VISUAL_MISSING: 'VISUAL_MISSING',
  VISUAL_SAMPLE_SMALL: 'VISUAL_SAMPLE_SMALL',
  VISUAL_MEDIAN_BELOW_TARGET: 'VISUAL_MEDIAN_BELOW_TARGET',
  VISUAL_PREFERENCE_BELOW_TARGET: 'VISUAL_PREFERENCE_BELOW_TARGET',
  VISUAL_NO_DISCRIMINATION: 'VISUAL_NO_DISCRIMINATION',
  VISUAL_SEMANTIC_REGRESSION: 'VISUAL_SEMANTIC_REGRESSION',
  USER_TASKS_MISSING: 'USER_TASKS_MISSING',
  USER_TASK_TIME_EXCEEDED: 'USER_TASK_TIME_EXCEEDED',
  USER_TASK_CLICKS_EXCEEDED: 'USER_TASK_CLICKS_EXCEEDED',
  USER_TASK_SOURCE_UNRECOGNIZED: 'USER_TASK_SOURCE_UNRECOGNIZED',
  USER_TASK_SUCCESS_RATE_LOW: 'USER_TASK_SUCCESS_RATE_LOW',
});

const EPS = 1e-9;

// 闸门状态归一。未知写法一律视为"未执行"，不允许模糊状态混进通过集合。
const PASS_STATES = new Set(['pass', 'passed', 'ok', 'success']);
const FAIL_STATES = new Set(['fail', 'failed', 'error']);
const SKIP_STATES = new Set(['skip', 'skipped', 'not-run', 'notrun', 'pending', 'todo', '']);
const INCONCLUSIVE_STATES = new Set(['inconclusive', 'unknown', 'flaky']);

export class AcceptanceError extends Error {
  constructor(code, message, path = null) {
    super(message);
    this.name = 'AcceptanceError';
    this.code = code;
    this.path = path;
  }
}

const fail = (code, message, path = null) => {
  throw new AcceptanceError(code, message, path);
};

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const toNumber = (value) => {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeGateStatus = (raw) => {
  if (raw === null || raw === undefined) return 'missing';
  const text = String(raw).trim().toLowerCase();
  if (PASS_STATES.has(text)) return 'pass';
  if (FAIL_STATES.has(text)) return 'fail';
  if (INCONCLUSIVE_STATES.has(text)) return 'inconclusive';
  if (SKIP_STATES.has(text)) return 'skipped';
  return 'missing';
};

// gates 同时接受两种形态：数组 [{id|gate, status}] 与对象 {G0: 'pass'}。
// 数组里重复的 id 只认第一条，避免后写的记录悄悄覆盖前一条失败。
function readGates(gates) {
  const map = new Map();
  if (gates === undefined || gates === null) return map;
  if (Array.isArray(gates)) {
    gates.forEach((item, index) => {
      if (!isPlainObject(item)) {
        fail('ACCEPTANCE_INPUT_INVALID', `gates[${index}] 必须是对象`, `gates[${index}]`);
      }
      const id = typeof item.id === 'string' ? item.id.trim().toUpperCase() : String(item.gate || '').trim().toUpperCase();
      if (id === '') {
        fail('ACCEPTANCE_INPUT_INVALID', `gates[${index}] 缺少 id`, `gates[${index}].id`);
      }
      if (!map.has(id)) map.set(id, item.status === undefined ? item.result : item.status);
    });
    return map;
  }
  if (!isPlainObject(gates)) {
    fail('ACCEPTANCE_INPUT_INVALID', 'gates 必须是数组或对象', 'gates');
  }
  for (const [key, value] of Object.entries(gates)) {
    const id = key.trim().toUpperCase();
    if (!map.has(id)) map.set(id, isPlainObject(value) ? value.status : value);
  }
  return map;
}

// 评分卡证据：既接受 scorecard.js 的 evaluateReleaseGate 结果，也接受裸评分卡自动跑门禁。
function evaluateScorecardEvidence(scorecard, checks) {
  if (scorecard === undefined || scorecard === null) {
    return { provided: false, releaseGate: null, blockerCodes: [], result: null };
  }
  if (isPlainObject(scorecard) && typeof scorecard.releaseGate === 'boolean') {
    return {
      provided: true,
      releaseGate: scorecard.releaseGate,
      blockerCodes: Array.isArray(scorecard.blockerCodes) ? scorecard.blockerCodes.slice() : [],
      result: scorecard,
    };
  }
  const result = evaluateReleaseGate({ scorecard, checks: isPlainObject(checks) ? checks : {} });
  return { provided: true, releaseGate: result.releaseGate, blockerCodes: result.blockerCodes, result };
}

function evaluatePerformanceEvidence(performance) {
  if (performance === undefined || performance === null) {
    return { provided: false };
  }
  if (!isPlainObject(performance)) {
    fail('ACCEPTANCE_INPUT_INVALID', 'performance 必须是对象', 'performance');
  }
  // 允许直接传 experiment.comparePerformance 的结果：conclusive 字段可直接复用。
  const conclusive = performance.conclusive === undefined ? null : performance.conclusive === true;
  const lowResolution = performance.lowResolution === true;
  const budgetExceeded = performance.budgetExceeded === true;
  return { provided: true, conclusive, lowResolution, budgetExceeded, raw: performance };
}

function evaluateVisualEvidence(visual) {
  if (visual === undefined || visual === null) {
    return { provided: false };
  }
  if (!isPlainObject(visual)) {
    fail('ACCEPTANCE_INPUT_INVALID', 'visual 必须是对象', 'visual');
  }
  // 兼容 experiment.summarizeVisualRatings 的 overall 结构。
  const overall = isPlainObject(visual.overall) ? visual.overall : visual;
  return {
    provided: true,
    reviewerCount: toNumber(overall.reviewerCount),
    medianGain: toNumber(overall.medianGain),
    preferenceRate: toNumber(overall.preferenceRate),
    // 反向自证：隐藏高精度资产后评审仍要能看出差异，否则说明方法没有分辨力。
    discriminating: overall.discriminating === undefined ? null : overall.discriminating === true,
    semanticRegression: overall.semanticRegression === true,
    raw: visual,
  };
}

function evaluateUserTaskEvidence(userTasks) {
  if (userTasks === undefined || userTasks === null) {
    return { provided: false };
  }
  if (!isPlainObject(userTasks)) {
    fail('ACCEPTANCE_INPUT_INVALID', 'userTasks 必须是对象', 'userTasks');
  }
  const overall = isPlainObject(userTasks.overall) ? userTasks.overall : userTasks;
  return {
    provided: true,
    bottleneckFindSec: toNumber(overall.bottleneckFindSec ?? overall.bottleneckSec),
    whatIfClicks: toNumber(overall.whatIfClicks),
    sourceRecognitionRate: toNumber(overall.sourceRecognitionRate),
    successRate: toNumber(overall.successRate),
    raw: userTasks,
  };
}

const blocker = (code, message, extra = {}) => ({ code, severity: 'blocker', message, ...extra });
const conditional = (code, message, extra = {}) => ({ code, severity: 'conditional', message, ...extra });

function buildSummary(status, blockers, unverified, conditions) {
  if (status === 'pass') {
    return `验收通过：硬门禁与效果实验全部达标，无未验证项。`;
  }
  if (status === 'conditional') {
    const parts = [];
    if (conditions.length > 0) parts.push(`需补充：${conditions.join('；')}`);
    if (unverified.length > 0) parts.push(`未验证项 ${unverified.length} 个`);
    return `条件通过：硬门禁已达标，但仍有前置条件未闭合。${parts.join('。')}`;
  }
  const codes = [...new Set(blockers.filter((item) => item.severity === 'blocker').map((item) => item.code))];
  return `验收失败：存在 ${codes.length} 类阻断（${codes.join('、')}），必须先关闭再重新验收。`;
}

// 主入口。
// 所有证据均可缺省，但缺省会被判为未验证（fail-closed），不会被当成达标。
export function evaluateAcceptance(input = {}) {
  if (!isPlainObject(input)) {
    fail('ACCEPTANCE_INPUT_INVALID', 'evaluateAcceptance 需要对象参数');
  }
  const targets = Object.assign({}, ACCEPTANCE_TARGETS, isPlainObject(input.targets) ? input.targets : {});
  const gateMap = readGates(input.gates);

  const blockers = [];
  const conditions = [];
  const unverified = [];
  const gateRows = [];

  // 1. 闸门：required 未通过即阻断；可选闸门未通过只记未验证并计入条件。
  for (const gate of GATES) {
    const status = normalizeGateStatus(gateMap.get(gate.id));
    const ok = status === 'pass';
    gateRows.push({ id: gate.id, name: gate.name, required: gate.required, status, ok });

    if (ok) continue;

    if (status === 'fail') {
      blockers.push(blocker(ACCEPTANCE_CODES.GATE_FAILED, `闸门 ${gate.id}（${gate.name}）失败`, { gate: gate.id }));
      continue;
    }
    if (status === 'inconclusive') {
      blockers.push(blocker(
        ACCEPTANCE_CODES.GATE_INCONCLUSIVE,
        `闸门 ${gate.id}（${gate.name}）结果不确定，不确定不等于通过`,
        { gate: gate.id },
      ));
      continue;
    }
    if (gate.required) {
      const code = status === 'skipped'
        ? ACCEPTANCE_CODES.GATE_REQUIRED_SKIPPED
        : ACCEPTANCE_CODES.GATE_REQUIRED_MISSING;
      blockers.push(blocker(
        code,
        status === 'skipped'
          ? `必过闸门 ${gate.id}（${gate.name}）被跳过，必过闸门不允许跳过`
          : `必过闸门 ${gate.id}（${gate.name}）没有结果`,
        { gate: gate.id },
      ));
      continue;
    }
    unverified.push({
      id: `gate:${gate.id}`,
      label: `闸门 ${gate.id}（${gate.name}）`,
      reason: status === 'skipped' ? '已跳过，需在具备前置条件时补跑' : '未执行',
    });
    conditions.push(`补跑闸门 ${gate.id}（${gate.name}）`);
  }

  // 2. 真实度评分卡：硬约束优先级最高，缺卡直接判未验证。
  const scorecardEvidence = evaluateScorecardEvidence(input.scorecard, input.scorecardChecks);
  if (!scorecardEvidence.provided) {
    blockers.push(blocker(ACCEPTANCE_CODES.SCORECARD_MISSING, '未提供真实度评分卡，无法判定可发布真实度'));
  } else if (scorecardEvidence.releaseGate !== true) {
    const codes = scorecardEvidence.blockerCodes.length > 0 ? scorecardEvidence.blockerCodes.join('、') : '未给出阻断码';
    blockers.push(blocker(
      ACCEPTANCE_CODES.SCORECARD_BLOCKED,
      `真实度评分卡未通过发布门禁：${codes}`,
      { scorecardBlockerCodes: scorecardEvidence.blockerCodes },
    ));
  }

  // 3. 性能控制组：超预算阻断；低分辨力（噪声掩膜吃掉差异）只能算条件通过。
  const performanceEvidence = evaluatePerformanceEvidence(input.performance);
  if (!performanceEvidence.provided) {
    blockers.push(blocker(ACCEPTANCE_CODES.PERF_MISSING, '未提供性能控制组实验结果'));
  } else {
    if (performanceEvidence.budgetExceeded) {
      blockers.push(blocker(ACCEPTANCE_CODES.PERF_BUDGET_EXCEEDED, '性能差异超出分档预算，必须先降级或优化'));
    }
    if (performanceEvidence.conclusive === false || performanceEvidence.lowResolution) {
      blockers.push(conditional(
        ACCEPTANCE_CODES.PERF_INCONCLUSIVE,
        '性能结论不可分辨（会话噪声超过阈值），不能当作通过',
      ));
      conditions.push('重跑性能实验并压低会话噪声，直到指标差异超过噪声掩膜');
    }
  }

  // 4. 视觉盲评：人数、中位数提升、偏好率、反向自证、语义零回退，五项都要有据。
  const visualEvidence = evaluateVisualEvidence(input.visual);
  if (!visualEvidence.provided) {
    blockers.push(blocker(ACCEPTANCE_CODES.VISUAL_MISSING, '未提供视觉盲评结果'));
  } else {
    if (visualEvidence.reviewerCount === null || visualEvidence.reviewerCount < targets.visualReviewers) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.VISUAL_SAMPLE_SMALL,
        `盲评人数 ${visualEvidence.reviewerCount === null ? '未提供' : visualEvidence.reviewerCount} 少于要求的 ${targets.visualReviewers} 人`,
      ));
    }
    if (visualEvidence.medianGain === null || visualEvidence.medianGain < targets.visualMedianGain - EPS) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.VISUAL_MEDIAN_BELOW_TARGET,
        `视觉评分中位数提升 ${visualEvidence.medianGain === null ? '未提供' : visualEvidence.medianGain} 分，低于目标 ${targets.visualMedianGain} 分`,
      ));
    }
    if (visualEvidence.preferenceRate === null || visualEvidence.preferenceRate < targets.visualPreferenceRate - EPS) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.VISUAL_PREFERENCE_BELOW_TARGET,
        `偏好新版比例 ${visualEvidence.preferenceRate === null ? '未提供' : Math.round(visualEvidence.preferenceRate * 1000) / 10 + '%'}，低于目标 ${Math.round(targets.visualPreferenceRate * 100)}%`,
      ));
    }
    // 没有反向自证就无法排除"评审其实分不出来"，必须显式核对，不能默认通过。
    if (visualEvidence.discriminating !== true) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.VISUAL_NO_DISCRIMINATION,
        visualEvidence.discriminating === false
          ? '反向自证失败：隐藏高精度资产后评审无法识别差异，说明评审方法没有分辨力'
          : '缺少反向自证记录，无法证明评审有分辨力',
      ));
    }
    if (visualEvidence.semanticRegression) {
      blockers.push(blocker(ACCEPTANCE_CODES.VISUAL_SEMANTIC_REGRESSION, '视觉提升伴随语义功能回退'));
    }
  }

  // 5. 用户任务实验：30 秒找瓶颈、3 次点击完成 What-if、来源辨认 100%、成功率达标。
  const userEvidence = evaluateUserTaskEvidence(input.userTasks);
  if (!userEvidence.provided) {
    blockers.push(blocker(ACCEPTANCE_CODES.USER_TASKS_MISSING, '未提供用户任务实验结果'));
  } else {
    if (userEvidence.bottleneckFindSec === null || userEvidence.bottleneckFindSec > targets.bottleneckFindSec + EPS) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.USER_TASK_TIME_EXCEEDED,
        `找到瓶颈用时 ${userEvidence.bottleneckFindSec === null ? '未提供' : userEvidence.bottleneckFindSec} 秒，超过目标 ${targets.bottleneckFindSec} 秒`,
      ));
    }
    if (userEvidence.whatIfClicks === null || userEvidence.whatIfClicks > targets.whatIfClicks + EPS) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.USER_TASK_CLICKS_EXCEEDED,
        `完成 What-if 用了 ${userEvidence.whatIfClicks === null ? '未提供' : userEvidence.whatIfClicks} 次点击，超过目标 ${targets.whatIfClicks} 次`,
      ));
    }
    if (userEvidence.sourceRecognitionRate === null || userEvidence.sourceRecognitionRate < targets.sourceRecognitionRate - EPS) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.USER_TASK_SOURCE_UNRECOGNIZED,
        `数据来源辨认率 ${userEvidence.sourceRecognitionRate === null ? '未提供' : Math.round(userEvidence.sourceRecognitionRate * 1000) / 10 + '%'}，未达到 100%`,
      ));
    }
    if (userEvidence.successRate === null || userEvidence.successRate < targets.userTaskSuccessRate - EPS) {
      blockers.push(blocker(
        ACCEPTANCE_CODES.USER_TASK_SUCCESS_RATE_LOW,
        `任务成功率 ${userEvidence.successRate === null ? '未提供' : Math.round(userEvidence.successRate * 1000) / 10 + '%'}，低于目标 ${Math.round(targets.userTaskSuccessRate * 100)}%`,
      ));
    }
  }

  const blockerEntries = blockers.filter((item) => item.severity === 'blocker');
  const conditionalEntries = blockers.filter((item) => item.severity === 'conditional');
  let status = 'pass';
  if (blockerEntries.length > 0) {
    status = 'fail';
  } else if (conditionalEntries.length > 0 || conditions.length > 0 || unverified.length > 0) {
    status = 'conditional';
  }

  const blockerCodes = [];
  for (const item of blockers) {
    if (!blockerCodes.includes(item.code)) blockerCodes.push(item.code);
  }

  return {
    schemaVersion: ACCEPTANCE_SCHEMA_VERSION,
    status,
    ok: status === 'pass',
    pass: status === 'pass',
    conditional: status === 'conditional',
    failed: status === 'fail',
    releaseReady: status === 'pass',
    targets,
    gates: gateRows,
    gateFailures: gateRows.filter((row) => !row.ok).map((row) => row.id),
    blockers,
    blockerCodes,
    conditions,
    unverified,
    unverifiedCount: unverified.length,
    checks: {
      scorecard: {
        provided: scorecardEvidence.provided,
        releaseGate: scorecardEvidence.releaseGate,
        blockerCodes: scorecardEvidence.blockerCodes,
      },
      performance: {
        provided: performanceEvidence.provided,
        conclusive: performanceEvidence.conclusive,
        lowResolution: performanceEvidence.lowResolution === true,
        budgetExceeded: performanceEvidence.budgetExceeded === true,
      },
      visual: {
        provided: visualEvidence.provided,
        reviewerCount: visualEvidence.reviewerCount,
        medianGain: visualEvidence.medianGain,
        preferenceRate: visualEvidence.preferenceRate,
        discriminating: visualEvidence.discriminating,
        semanticRegression: visualEvidence.semanticRegression === true,
      },
      userTasks: {
        provided: userEvidence.provided,
        bottleneckFindSec: userEvidence.bottleneckFindSec,
        whatIfClicks: userEvidence.whatIfClicks,
        sourceRecognitionRate: userEvidence.sourceRecognitionRate,
        successRate: userEvidence.successRate,
      },
    },
    summary: buildSummary(status, blockers, unverified, conditions),
  };
}
