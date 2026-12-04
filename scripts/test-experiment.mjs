// DT-406/407/408 实验统计守卫：盲评中位数与偏好率、任务时间与点击数、噪声掩膜与低分辨力、边界与变异体。
// 纯 Node 运行：node scripts/test-experiment.mjs
// 判据来源：docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 9/10/11 节。
import {
  DEFAULT_NOISE_RATIO,
  EXPERIMENT_SCHEMA_VERSION,
  ExperimentError,
  USER_TASK_TARGETS,
  VISUAL_TARGETS,
  comparePerformance,
  summarizeUserTasks,
  summarizeVisualRatings,
} from '../src/twin/experiment.js';

let pass = 0;
let fail = 0;
const ok = (condition, name, detail = '') => {
  if (condition) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const close = (a, b, eps = 1e-9) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= eps;
const throwsCode = (fn, code, name) => {
  try {
    fn();
    ok(false, name, '未抛错');
  } catch (err) {
    ok(err instanceof ExperimentError && err.code === code, name, `code=${err.code || err.name}`);
  }
};

// 6 名评审 × 2 个场景：改前一律 2 分；改后 5 人给 4 分、1 人给 3 分。
// 中位数改前 2、改后 4，提升 2 分；偏好率 6/6 = 100%。
const sixReviewers = () => {
  const rows = [];
  for (let reviewer = 1; reviewer <= 6; reviewer += 1) {
    for (const sceneId of ['temper-close', 'factory-aerial']) {
      rows.push({ reviewerId: `R${reviewer}`, sceneId, version: 'before', score: 2 });
      rows.push({ reviewerId: `R${reviewer}`, sceneId, version: 'after', score: reviewer <= 5 ? 4 : 3 });
    }
  }
  return rows;
};

console.log('[test-experiment] 视觉盲评：中位数与偏好率');
const visual = summarizeVisualRatings(sixReviewers(), { discriminating: true });
ok(visual.reviewerCount === 6 && visual.sceneCount === 2, '统计评审数与场景数', `${visual.reviewerCount} 人/${visual.sceneCount} 场景`);
ok(close(visual.overall.medianBefore, 2), '改前中位数为 2', `before=${visual.overall.medianBefore}`);
ok(close(visual.overall.medianAfter, 4), '改后中位数为 4', `after=${visual.overall.medianAfter}`);
ok(close(visual.overall.medianGain, 2), '中位数提升 2 分（恰好达到目标）', `gain=${visual.overall.medianGain}`);
ok(visual.overall.meetsMedianTarget === true, '达到中位数目标');
ok(close(visual.overall.preferenceRate, 1), '6 名评审全部偏好新版', `rate=${visual.overall.preferenceRate}`);
ok(visual.overall.meetsPreferenceTarget === true, '达到偏好率目标（≥80%）');
ok(visual.overall.meetsTargets === true, '三项（人数/中位数/偏好）同时达标');
ok(visual.overall.conclusive === true, '评审人数达到 5 人门槛，结论可采信');
ok(visual.preference.afterCount === 6 && visual.preference.beforeCount === 0, '偏好计数正确');

console.log('[test-experiment] 视觉盲评：偶数样本与平票');
const even = summarizeVisualRatings([
  { reviewerId: 'R1', sceneId: 's', version: 'before', score: 2 },
  { reviewerId: 'R1', sceneId: 's', version: 'after', score: 4 },
  { reviewerId: 'R2', sceneId: 's', version: 'before', score: 3 },
  { reviewerId: 'R2', sceneId: 's', version: 'after', score: 4 },
]);
ok(close(even.overall.medianBefore, 2.5), '偶数样本中位数取中间两数均值', `before=${even.overall.medianBefore}`);
ok(close(even.overall.medianAfter, 4), '改后中位数为 4');
ok(even.overall.conclusive === false, '评审不足 5 人时结论不可采信');
ok(even.warnings.some((text) => text.includes('少于要求')), '给出人数不足的提示');
ok(even.sceneRows[0].conclusive === false, '单场景对照不足 3 份时标为不可采信');

const ties = summarizeVisualRatings([
  { reviewerId: 'R1', sceneId: 's', version: 'before', score: 3 },
  { reviewerId: 'R1', sceneId: 's', version: 'after', score: 3 },
  { reviewerId: 'R2', sceneId: 's', version: 'before', score: 2 },
  { reviewerId: 'R2', sceneId: 's', version: 'after', score: 4 },
]);
ok(ties.preference.tieCount === 1, '打平记平票', `tie=${ties.preference.tieCount}`);
ok(close(ties.preference.rate, 0.5), '偏好率分母含平票（保守口径）', `rate=${ties.preference.rate}`);
ok(close(ties.preference.rateExcludingTies, 1), '剔除平票后偏好率为 100%', `rate=${ties.preference.rateExcludingTies}`);
ok(close(ties.overall.medianGain, 1), '含平票样本的中位数提升只有 1 分', `gain=${ties.overall.medianGain}`);
ok(ties.overall.meetsMedianTarget === false, '未达 2 分目标时不冒充达标');

console.log('[test-experiment] 视觉盲评：缺失对照与非法输入');
const missingPair = summarizeVisualRatings([
  { reviewerId: 'R1', sceneId: 's', version: 'before', score: 2 },
  { reviewerId: 'R2', sceneId: 's', version: 'after', score: 4 },
]);
ok(missingPair.rowCount === 2, '保留原始打分条数');
ok(missingPair.overall.medianGain === null, '没有成对对照时不给提升分（不拿单侧冒充）');
ok(missingPair.overall.pairedCount === 0, '成对对照数为 0');
ok(missingPair.warnings.some((text) => text.includes('缺少一侧')), '提示存在缺失对照');
ok(summarizeVisualRatings(sixReviewers(), { discriminating: false }).overall.meetsTargets === false, '反向自证失败时整体不达标');
ok(summarizeVisualRatings(sixReviewers()).overall.discriminating === null, '未提供反向自证时为 null（不默认通过）');
throwsCode(() => summarizeVisualRatings([{ reviewerId: 'R1', sceneId: 's', version: 'before', score: 9 }]), 'EXPERIMENT_INPUT_INVALID', '评分越过 5 分制上限抛错');
throwsCode(() => summarizeVisualRatings([{ reviewerId: 'R1', sceneId: 's', version: 'later', score: 3 }]), 'EXPERIMENT_INPUT_INVALID', 'version 非 before/after 抛错');
throwsCode(() => summarizeVisualRatings([{ sceneId: 's', version: 'before', score: 3 }]), 'EXPERIMENT_INPUT_INVALID', '缺 reviewerId 抛错');
throwsCode(() => summarizeVisualRatings('nope'), 'EXPERIMENT_INPUT_INVALID', '非数组入参抛错');

// 任务记录：T1 找瓶颈（p90 需 ≤30s）、T3 完成 What-if（中位数 ≤3 次）、T4 判断来源（辨认率 100%）。
const taskRows = () => [
  { participantId: 'P1', taskId: 'T1-bottleneck', durationSec: 18, clicks: 2, success: true },
  { participantId: 'P2', taskId: 'T1-bottleneck', durationSec: 22, clicks: 3, success: true },
  { participantId: 'P3', taskId: 'T1-bottleneck', durationSec: 25, clicks: 2, success: true },
  { participantId: 'P1', taskId: 'T3-whatif', durationSec: 40, clicks: 3, success: true },
  { participantId: 'P2', taskId: 'T3-whatif', durationSec: 55, clicks: 3, success: true },
  { participantId: 'P1', taskId: 'T4-source', durationSec: 8, clicks: 1, success: true, correct: true },
  { participantId: 'P2', taskId: 'T4-source', durationSec: 12, clicks: 1, success: true, correct: true },
];

console.log('[test-experiment] 用户任务：时间与点击数');
const tasks = summarizeUserTasks(taskRows());
ok(tasks.tasks.length === 3, '按 taskId 分组统计', `groups=${tasks.tasks.length}`);
const bottleneck = tasks.tasks.find((item) => item.taskId === 'T1-bottleneck');
ok(close(bottleneck.medianDurationSec, 22), '找瓶颈任务中位数 22 秒', `median=${bottleneck.medianDurationSec}`);
ok(close(bottleneck.p90DurationSec, 25), 'p90 用最近秩法取真实观测值', `p90=${bottleneck.p90DurationSec}`);
ok(close(tasks.overall.bottleneckFindSec, 25), '验收用的找瓶颈用时取 p90', `value=${tasks.overall.bottleneckFindSec}`);
ok(tasks.overall.meetsTargets.bottleneckFindSec === true, 'p90 25 秒满足 30 秒目标');
const whatIf = tasks.tasks.find((item) => item.taskId === 'T3-whatif');
ok(close(whatIf.medianClicks, 3), 'What-if 点击数中位数为 3', `clicks=${whatIf.medianClicks}`);
ok(tasks.overall.meetsTargets.whatIfClicks === true, '3 次点击恰好达标（边界）');
ok(close(tasks.overall.sourceRecognitionRate, 1), '来源辨认任务全部答对', `rate=${tasks.overall.sourceRecognitionRate}`);
ok(tasks.overall.meetsTargets.sourceRecognitionRate === true, '辨认率 100% 达标');
ok(close(tasks.overall.successRate, 1), '所有任务均成功');
ok(tasks.overall.allTargetsMet === true, '四项验收指标全部达标');

const slow = summarizeUserTasks(taskRows().map((row) => (
  row.taskId === 'T1-bottleneck' ? { ...row, durationSec: row.durationSec + 20 } : row
)));
ok(slow.overall.meetsTargets.bottleneckFindSec === false, '找瓶颈超过 30 秒时目标不达标');
const wrongSource = summarizeUserTasks(taskRows().map((row) => (
  row.taskId === 'T4-source' && row.participantId === 'P2' ? { ...row, correct: false } : row
)));
ok(close(wrongSource.overall.sourceRecognitionRate, 0.5), '答错一半时辨认率为 50%', `rate=${wrongSource.overall.sourceRecognitionRate}`);
const implicitFail = summarizeUserTasks([{ taskId: 'T1-bottleneck', durationSec: 10 }]);
ok(implicitFail.overall.successRate === 0, 'success 缺省按失败处理（fail-closed）');
ok(implicitFail.overall.meetsTargets.successRate === false, '缺省成功率为 0 时不达标');
const noSourceTask = summarizeUserTasks(taskRows().filter((row) => row.taskId !== 'T4-source'));
ok(noSourceTask.overall.sourceRecognitionRate === null, '缺少来源任务时辨认率为 null 而不是 1');
ok(noSourceTask.overall.meetsTargets.sourceRecognitionRate === false, '缺证据不算达标');
ok(noSourceTask.warnings.some((text) => text.includes('来源')), '提示缺少来源辨认任务');
throwsCode(() => summarizeUserTasks([{ taskId: 'T1', durationSec: -5 }]), 'EXPERIMENT_INPUT_INVALID', '负时长抛错');

console.log('[test-experiment] 性能对照：噪声掩膜与低分辨力');
const perf = comparePerformance({ fps: 60, drawCalls: 400, frameCpuMs: 10 }, { fps: 61, drawCalls: 430, frameCpuMs: 10.02 }, 0.01);
const fps = perf.metrics.find((item) => item.metric === 'fps');
const draws = perf.metrics.find((item) => item.metric === 'drawCalls');
const cpu = perf.metrics.find((item) => item.metric === 'frameCpuMs');
ok(close(fps.pct, 1 / 60, 1e-4), 'fps 变化率按相对基线计算', `pct=${fps.pct}`);
ok(fps.masked === false && fps.verdict === 'improved', '超出噪声的 fps 提升判为改善', `verdict=${fps.verdict}`);
ok(draws.verdict === 'regressed', 'drawCalls 上升按越低越好判为回退', `verdict=${draws.verdict}`);
ok(cpu.masked === true && cpu.verdict === 'masked', '0.2% 变化落在 1% 噪声掩膜内判为不可分辨', `verdict=${cpu.verdict}`);
ok(perf.maskedMetrics.join(',') === 'frameCpuMs', '掩膜指标清单只含被掩掉的项');
ok(perf.conclusive === true, '噪声未超阈值时实验可分辨');
ok(perf.lowResolution === false, '噪声等于阈值不算低分辨力');
ok(perf.improvements.includes('fps') && perf.regressions.includes('drawCalls'), '改善与回退分别归类');
ok(close(DEFAULT_NOISE_RATIO, 0.01), '默认噪声阈值为 1%（对应文档 11.3）');

const noisy = comparePerformance({ fps: 60 }, { fps: 65 }, 0.02);
ok(noisy.lowResolution === true, '会话噪声超过 1% 标低分辨力');
ok(noisy.conclusive === false, '低分辨力时整体结论不可判定');
ok(noisy.lowResolutionMetrics.includes('fps'), '低分辨力指标被点名');
ok(noisy.warnings.some((text) => text.includes('低分辨力')), '给出低分辨力提示');

const perMetric = comparePerformance({ fps: 60, drawCalls: 400 }, { fps: 61, drawCalls: 440 }, { ratio: 0.01, perMetric: { drawCalls: 0.2 } });
ok(perMetric.metrics.find((item) => item.metric === 'drawCalls').masked === true, '单指标噪声可单独放宽');
ok(perMetric.metrics.find((item) => item.metric === 'fps').masked === false, '不同指标使用各自的噪声阈值');

const budget = comparePerformance({ fps: 60 }, { fps: 50 }, { ratio: 0.01, budget: { fps: 0.05 } });
ok(budget.budget.exceeded === true, '差异超出分档预算时标记超预算');
ok(budget.budget.exceededMetrics.includes('fps'), '超预算指标被点名');
const withinBudget = comparePerformance({ fps: 60 }, { fps: 59 }, { ratio: 0.001, budget: { fps: 0.05 } });
ok(withinBudget.budget.exceeded === false, '预算内不标记超预算');

console.log('[test-experiment] 性能对照：边界与确定性');
const zeroBase = comparePerformance({ raycastMs: 0 }, { raycastMs: 1 }, 0.01);
ok(zeroBase.metrics[0].pct === null, '基线为 0 时百分比返回 null');
ok(zeroBase.metrics[0].masked === false, '基线为 0 时按绝对值判定为可分辨');
const partial = comparePerformance({ fps: 60, triangles: 1000 }, { fps: 61 }, 0.01);
ok(partial.missing.length === 1 && partial.missing[0].metric === 'triangles', '只在一侧出现的指标进 missing');
ok(partial.metricCount === 1, '缺失指标不参与差值计算');
const emptyPerf = comparePerformance({}, {}, 0.01);
ok(emptyPerf.conclusive === false && emptyPerf.metrics.length === 0, '无指标时结论不可判定');
const neutral = comparePerformance({ memoryMb: 100 }, { memoryMb: 90 }, 0.01);
ok(neutral.metrics[0].direction === 'lower', 'memory 类指标默认越低越好');
ok(neutral.metrics[0].verdict === 'improved', '内存下降判为改善');
const overridden = comparePerformance({ memoryMb: 100 }, { memoryMb: 90 }, 0.01, { directions: { memoryMb: 'neutral' } });
ok(overridden.metrics[0].verdict === 'changed', '方向可被显式覆盖为中性');
throwsCode(() => comparePerformance({ fps: 60 }, { fps: 61 }, -1), 'EXPERIMENT_INPUT_INVALID', '负噪声抛错');
throwsCode(() => comparePerformance({ fps: 60 }, { fps: 61 }, { perMetric: { fps: -0.1 } }), 'EXPERIMENT_INPUT_INVALID', '负单指标噪声抛错');
const deterministic = JSON.stringify(comparePerformance({ fps: 60 }, { fps: 61 }, 0.01));
ok(deterministic === JSON.stringify(comparePerformance({ fps: 60 }, { fps: 61 }, 0.01)), '同输入两次结果完全一致');
ok(visual.schemaVersion === EXPERIMENT_SCHEMA_VERSION, '输出带 schema 版本');
ok(VISUAL_TARGETS.minReviewers === 5 && VISUAL_TARGETS.medianGain === 2, '视觉目标常量与文档一致');
ok(USER_TASK_TARGETS.bottleneckFindSec === 30 && USER_TASK_TARGETS.whatIfClicks === 3, '用户任务目标常量与文档一致');

// 变异体反证：把掩膜判定改成"只要变化就算改善"，下面的不变量必然失效。
const maskInvariant = (result) => result.metrics.every((item) => !item.masked || item.verdict === 'masked');
ok(maskInvariant(perf) === true, '不变量：被掩膜的指标不得给出改善/回退结论（真实结果）');
ok(
  maskInvariant({ metrics: [{ metric: 'x', masked: true, verdict: 'improved' }] }) === false,
  '变异体：伪造"掩膜内仍判改善"会被不变量抓住',
);

console.log('');
console.log(`[test-experiment] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
