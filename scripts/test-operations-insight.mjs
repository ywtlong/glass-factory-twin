// DT-402/403 运营洞察守卫：等待聚合、原因归一、可解释率边界、瓶颈排序与并列稳定、文案、空集合、越界校验、变异体反证。
// 纯 Node 运行：node scripts/test-operations-insight.mjs
// 判据来源：docs/digital-twin-leapfrog/02-语义内核与资源约束仿真详细设计.md 第 7 节、
//           docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 10 节、
//           docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-402/DT-403。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_TOP_REASONS,
  InsightError,
  REASON_CODES,
  UNASSIGNED_RESOURCE,
  UNKNOWN_REASON,
  WAIT_EVENT_TYPES,
  aggregateWaitReasons,
  buildInsightSnapshot,
  explainabilityRate,
  normalizeWaitEvent,
  rankBottlenecks,
  topReasons,
} from '../src/twin/operations-insight.js';
import { FAILURE_REASONS } from '../src/factory-twin/index.js';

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
    ok(err instanceof InsightError && err.code === code, name, `code=${err.code || err.name}`);
  }
};

// 六个等待事件，覆盖：同键聚合、大小写归一、毫秒单位、秒单位、未知原因、缺 reasonCode。
const waitEvents = [
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', reasonCode: 'BUSY', waitUs: 2_000_000 },
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', reasonCode: 'busy', waitUs: 1_000_000 },
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-EDGE-01', reasonCode: 'MATERIAL', waitUs: 3_000_000 },
  { eventType: 'RESOURCE_ACQUIRE_FAILED', resourceId: 'EQ-TEMPER-01', reasonCode: 'DOWN', waitMs: 5_000 },
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-EDGE-01', reasonCode: 'WEIRD-CODE', waitSec: 1.5 },
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', waitUs: 500_000 },
];
// 混入非等待事件，验证"只看等待"而不是把所有事件都算成等待。
const mixedEvents = waitEvents.concat([
  { eventType: 'PROCESS_STARTED', resourceId: 'EQ-CUT-01', reasonCode: 'BUSY' },
  { eventType: 'RESOURCE_ACQUIRED', resourceId: 'EQ-CUT-01', reasonCode: 'BUSY' },
]);

const resources = [
  { resourceId: 'EQ-CUT-01', kind: 'MACHINE', capacity: 1, utilization: 0.92, queueLength: 3 },
  { resourceId: 'EQ-EDGE-01', kind: 'MACHINE', capacity: 2, utilization: 0.92, queueLength: 1 },
  { resourceId: 'EQ-TEMPER-01', kind: 'MACHINE', capacity: 1, utilization: 0.92, queueLength: 3 },
  { resourceId: 'BUF-EDGE-IN', kind: 'BUFFER', capacity: 4, utilization: 0.4, queueLength: 4 },
];

console.log('[test-operations-insight] 原因码与事件契约');
ok(REASON_CODES.join(',') === 'BUSY,DOWN,SETUP,CALENDAR,MATERIAL,CAPACITY', '原因码与 02 文档 7.2 完全一致', `${REASON_CODES.length} 条`);
ok(UNKNOWN_REASON === 'UNKNOWN' && UNASSIGNED_RESOURCE === 'UNASSIGNED', '未知原因与缺资源归口常量固定');
ok(WAIT_EVENT_TYPES.includes('RESOURCE_ACQUIRE_FAILED'), '获取失败事件被视为等待');
ok(
  REASON_CODES.slice().sort().join(',') === FAILURE_REASONS.slice().sort().join(','),
  '原因码集合与 DT-103 资源管理器的 FAILURE_REASONS 一致（防止两处漂移）',
  FAILURE_REASONS.join(','),
);
ok(DEFAULT_TOP_REASONS === 3, '默认取前三原因，对应 04 文档 10.1');
ok(normalizeWaitEvent({ eventType: 'PROCESS_STARTED' }) === null, '非等待事件归一为 null');
const normalizedLower = normalizeWaitEvent({ eventType: 'resource_wait', resourceId: ' EQ-CUT-01 ', reasonCode: ' busy ', waitUs: 2_000_000 });
ok(normalizedLower.resourceId === 'EQ-CUT-01' && normalizedLower.reasonCode === 'BUSY', '资源与原因去空白并大写归一');
ok(normalizeWaitEvent({ eventType: 'RESOURCE_WAIT', resourceId: 'EQ-X', reasonCode: 'NOPE' }).reasonCode === UNKNOWN_REASON, '未登记原因归 UNKNOWN');
ok(normalizeWaitEvent({ eventType: 'RESOURCE_WAIT', reasonCode: '' }).reasonCode === UNKNOWN_REASON, '空字符串原因归 UNKNOWN');
ok(normalizeWaitEvent({ eventType: 'RESOURCE_WAIT' }).resourceId === UNASSIGNED_RESOURCE, '缺 resourceId 归 UNASSIGNED');
ok(normalizeWaitEvent({ eventType: 'RESOURCE_WAIT', waitMs: 2_000 }).waitUs === 2_000_000, 'waitMs 换算成微秒');
throwsCode(
  () => normalizeWaitEvent({ eventType: 'RESOURCE_WAIT', waitUs: -1 }),
  'INSIGHT_WAIT_DURATION_INVALID',
  '负等待时长直接报错，不静默取绝对值',
);
throwsCode(() => aggregateWaitReasons(null), 'INSIGHT_INPUT_INVALID', 'events 非数组时报错');

console.log('[test-operations-insight] 按资源/原因聚合');
const agg = aggregateWaitReasons(mixedEvents);
ok(agg.waitEventCount === 6, '只统计等待事件，非等待事件被排除', String(agg.waitEventCount));
ok(close(agg.totalWaitUs, 13_000_000), '等待总时长 13s（含 ms/sec 换算）', String(agg.totalWaitSec));
ok(close(agg.totalWaitSec, 13), '秒口径与微秒口径一致', String(agg.totalWaitSec));
ok(agg.knownCount === 4 && agg.unknownCount === 2, '未知原因 2 次，已知 4 次');
const busyBucket = agg.buckets.find((b) => b.resourceId === 'EQ-CUT-01' && b.reasonCode === 'BUSY');
ok(busyBucket.count === 2 && close(busyBucket.waitUs, 3_000_000), '(EQ-CUT-01,BUSY) 聚合为 2 次 3s');
ok(agg.buckets.length === 5, '五个 (资源,原因) 组合', String(agg.buckets.length));
ok(agg.buckets[0].reasonCode === 'DOWN' && close(agg.buckets[0].waitUs, 5_000_000), '跨资源聚合按等待时长降序，首条为 DOWN 5s');
ok(agg.buckets[1].reasonCode === 'BUSY' && agg.buckets[1].count === 2, '时长并列时按次数降序，BUSY(2 次) 排在 MATERIAL(1 次) 前');
ok(agg.byResource.map((r) => r.resourceId).join('>') === 'EQ-TEMPER-01>EQ-EDGE-01>EQ-CUT-01', '资源维度按等待时长降序');
ok(agg.byReason.map((r) => r.reasonCode).join('>') === 'BUSY>UNKNOWN>DOWN>MATERIAL', '原因维度按次数优先、时长为次', agg.byReason.map((r) => r.reasonCode).join(','));
ok(agg.byReason.find((r) => r.reasonCode === UNKNOWN_REASON).known === false, 'UNKNOWN 桶被标记为不可解释');

console.log('[test-operations-insight] 可解释率边界');
ok(close(explainabilityRate(waitEvents), 4 / 6), '混合样本可解释率 4/6', String(explainabilityRate(waitEvents)));
ok(explainabilityRate([]) === null, '空集合返回 null 而不是伪造 0', String(explainabilityRate([])));
const allKnown = [
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', reasonCode: 'BUSY', waitUs: 1_000_000 },
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', reasonCode: 'SETUP', waitUs: 1_000_000 },
];
ok(explainabilityRate(allKnown) === 1, '全已知原因时上界为 1');
const allUnknown = [
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', reasonCode: 'ZZZ', waitUs: 1_000_000 },
  { eventType: 'RESOURCE_WAIT', resourceId: 'EQ-CUT-01', waitUs: 2_000_000 },
];
ok(explainabilityRate(allUnknown) === 0, '全未知原因时下界为 0');
ok(explainabilityRate(mixedEvents) === explainabilityRate(waitEvents), '非等待事件不改变可解释率分母');

console.log('[test-operations-insight] 空集合语义');
const emptyAgg = aggregateWaitReasons([]);
ok(emptyAgg.waitEventCount === 0 && emptyAgg.buckets.length === 0, '空集合聚合结果为空数组');
ok(emptyAgg.totalWaitUs === null && emptyAgg.totalWaitSec === null, '空集合不给 0 秒，而是 null（无数据不等于零等待）');
ok(topReasons([]).length === 0, '空集合前三原因为空数组');
ok(rankBottlenecks([], []).length === 0, '无资源时瓶颈列表为空数组');

console.log('[test-operations-insight] 资源利用率校验');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1', utilization: 92, queueLength: 1 }], []), 'INSIGHT_UTILIZATION_OUT_OF_RANGE', '利用率写成百分数 92 被拒绝');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1', utilization: -0.1 }], []), 'INSIGHT_UTILIZATION_OUT_OF_RANGE', '利用率为负被拒绝');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1', utilization: 1.2 }], []), 'INSIGHT_UTILIZATION_OUT_OF_RANGE', '利用率大于 1 被拒绝');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1' }], []), 'INSIGHT_UTILIZATION_OUT_OF_RANGE', '缺利用率被拒绝而不是默认 0');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1', utilization: Number.NaN }], []), 'INSIGHT_UTILIZATION_OUT_OF_RANGE', 'NaN 利用率被拒绝');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1', utilization: 0.5, queueLength: -2 }], []), 'INSIGHT_RESOURCE_FIELD_INVALID', '负队列长度被拒绝');
throwsCode(() => rankBottlenecks([{ resourceId: 'R1', utilization: 0.5, capacity: 0 }], []), 'INSIGHT_CAPACITY_INVALID', '零容量被拒绝');
ok(rankBottlenecks([{ resourceId: 'R1', utilization: 0 }], [])[0].utilization === 0, '利用率下界 0 合法');
ok(rankBottlenecks([{ resourceId: 'R1', utilization: 1 }], [])[0].utilization === 1, '利用率上界 1 合法');

console.log('[test-operations-insight] 瓶颈排序与并列稳定');
const ranking = rankBottlenecks(resources, waitEvents);
ok(ranking[0].resourceId === 'EQ-TEMPER-01' && ranking[0].rank === 1, '利用率与队列并列时，等待时长更长的 EQ-TEMPER-01 排第一');
ok(ranking[1].resourceId === 'EQ-CUT-01', '同利用率同队列下 EQ-CUT-01 第二');
ok(ranking[2].resourceId === 'EQ-EDGE-01', '队列更短的 EQ-EDGE-01 第三');
ok(ranking[3].resourceId === 'BUF-EDGE-IN', '利用率 0.4 的缓冲排在最后，说明利用率优先级最高');
ok(ranking[0].topReason === 'DOWN' && close(ranking[0].blockedSec, 5), 'EQ-TEMPER-01 阻塞来自 DOWN 共 5s');
ok(ranking[2].blockedUs === 0, 'MATERIAL 属于物料侧等待，不计入资源阻塞');
ok(close(ranking[2].waitSec, 4.5), '事件推导的等待时长挂到对应资源', String(ranking[2].waitSec));
ok(ranking.every((row, i) => row.rank === i + 1), 'rank 从 1 连续编号');
const tieResources = [
  { resourceId: 'RES-B', utilization: 0.5, queueLength: 2 },
  { resourceId: 'RES-A', utilization: 0.5, queueLength: 2 },
];
const tieForward = rankBottlenecks(tieResources, []).map((r) => r.resourceId).join('>');
const tieBackward = rankBottlenecks(tieResources.slice().reverse(), []).map((r) => r.resourceId).join('>');
ok(tieForward === 'RES-A>RES-B', '四项全并列时按 resourceId 升序', tieForward);
ok(tieForward === tieBackward, '并列顺序与输入顺序无关（稳定可复现）');
const utilFirst = rankBottlenecks([
  { resourceId: 'RES-WAIT', utilization: 0.1, queueLength: 0 },
  { resourceId: 'RES-FULL', utilization: 0.99, queueLength: 0 },
], [{ eventType: 'RESOURCE_WAIT', resourceId: 'RES-WAIT', reasonCode: 'BUSY', waitUs: 9_000_000 }]);
ok(utilFirst[0].resourceId === 'RES-FULL', '利用率优先于等待时长，不会把等待最长的资源误判为瓶颈');

console.log('[test-operations-insight] 前三等待原因');
const reasons = topReasons(mixedEvents);
ok(reasons.length === 3, '默认返回三条原因', String(reasons.length));
ok(reasons.map((r) => r.reasonCode).join('>') === 'BUSY>UNKNOWN>DOWN', '前三原因顺序：BUSY>UNKNOWN>DOWN', reasons.map((r) => r.reasonCode).join(','));
ok(close(reasons[0].share, 2 / 6), '原因占比以等待次数为分母', String(reasons[0].share));
ok(reasons[0].label === '资源被占用', '原因带中文标签供文案使用', reasons[0].label);
ok(topReasons(mixedEvents, 1).length === 1 && topReasons(mixedEvents, 10).length === 4, 'n 截断生效且不超过实际原因数');
throwsCode(() => topReasons(mixedEvents, 0), 'INSIGHT_TOP_N_INVALID', 'n=0 被拒绝');
throwsCode(() => topReasons(mixedEvents, 1.5), 'INSIGHT_TOP_N_INVALID', 'n 非整数被拒绝');

console.log('[test-operations-insight] 洞察快照与建议文案');
const snapshot = buildInsightSnapshot(mixedEvents, resources);
ok(snapshot.empty === false && snapshot.schemaVersion === '1.0', '快照带 schema 版本且非空标记正确');
ok(snapshot.bottleneckTop.length === 3 && snapshot.bottleneckAll.length === 4, '瓶颈 TopN 取 3 条但保留全量');
// 调用方声明的人类可读名必须**透传**到瓶颈记录（2026-12-07 真机截图缺陷：
// 面板显示出 `LAMINATING 100%` 英文资源码，因为 normalizeResource 把 label 丢了）。
// 三条并列：有 label 时透传、无 label 时为 null（不编造）、null 不参与排序。
const labelled = rankBottlenecks([
  { resourceId: 'TEMPERING', label: '钢化炉', utilization: 0.9, queueLength: 1 },
  { resourceId: 'CUTTING', label: '切割机', utilization: 0.5, queueLength: 1 },
], []);
ok(labelled[0].label === '钢化炉' && labelled[1].label === '切割机', '瓶颈记录透传调用方 label',
  labelled.map((r) => `${r.resourceId}=${r.label}`).join(','));
const noLabel = rankBottlenecks([{ resourceId: 'X1', utilization: 0.5, queueLength: 0 }], []);
ok(noLabel[0].label === null, '未声明 label 时为 null（不得静默编造中文名）', String(noLabel[0].label));
const sortedWithLabel = rankBottlenecks([
  { resourceId: 'A', label: '甲', utilization: 0.2, queueLength: 0 },
  { resourceId: 'B', label: '乙', utilization: 0.8, queueLength: 0 },
], []).map((r) => r.resourceId).join('>');
ok(sortedWithLabel === 'B>A', 'label 不参与排序（排序口径未变）', sortedWithLabel);
ok(snapshot.reasonTop.length === 3, '快照内含前三等待原因');
ok(close(snapshot.explainability.rate, 4 / 6) && snapshot.explainability.unknownCount === 2, '快照可解释率与未知计数一致');
ok(snapshot.explainability.fullyExplained === false, '存在未知原因时不算完全可解释');
ok(snapshot.suggestions.length === 3, '建议文案：瓶颈 + 原因 + 未知缺口', String(snapshot.suggestions.length));
ok(snapshot.suggestions[0].includes('EQ-TEMPER-01') && snapshot.suggestions[0].includes('92%'), '首条建议点名瓶颈资源与利用率', snapshot.suggestions[0]);
ok(snapshot.suggestions[1].includes('资源被占用') && snapshot.suggestions[1].includes('前三等待原因'), '第二条建议给出前三原因', snapshot.suggestions[1]);
ok(snapshot.suggestions[2].includes('UNKNOWN') && snapshot.suggestions[2].includes('2 次'), '第三条建议暴露不可解释缺口', snapshot.suggestions[2]);

// DT-405 同轮修：建议文案也必须用 label，不能退回英文资源码。
// 真机实测面板底部出现「首要瓶颈为 LAMINATING」—— DT-404 只修了列表行、漏了这条文案。
// 两条并列：有 label 时必须用中文名；无 label 时才允许回退到 resourceId（不得编造）。
const labelledSnapshot = buildInsightSnapshot(mixedEvents, [
  { resourceId: 'EQ-TEMPER-01', label: '钢化炉', kind: 'MACHINE', capacity: 1, utilization: 0.92, queueLength: 3 },
  { resourceId: 'LAMINATING', label: '夹胶线', kind: 'MACHINE', capacity: 1, utilization: 0.8, queueLength: 1 },
]);
ok(labelledSnapshot.suggestions[0].includes('钢化炉'), '建议文案用调用方 label（不是英文资源码）', labelledSnapshot.suggestions[0]);
ok(!labelledSnapshot.suggestions[0].includes('EQ-TEMPER-01'), '建议文案不再出现英文资源码', labelledSnapshot.suggestions[0]);
// 无 label 时回退到 resourceId 是**允许的**（有据可依），但绝不能凭空造中文。
const bareSnapshot = buildInsightSnapshot(mixedEvents, [
  { resourceId: 'EQ-TEMPER-01', kind: 'MACHINE', capacity: 1, utilization: 0.92, queueLength: 3 },
]);
ok(bareSnapshot.suggestions[0].includes('EQ-TEMPER-01'), '无 label 时建议回退到 resourceId（不编造）', bareSnapshot.suggestions[0]);
const emptySnapshot = buildInsightSnapshot([], resources);
ok(emptySnapshot.empty === true && emptySnapshot.explainability.rate === null, '空快照不伪造可解释率');
ok(emptySnapshot.explainability.fullyExplained === null, '空快照的"完全可解释"为 null 而不是 true');
ok(emptySnapshot.suggestions[0].includes('没有等待事件'), '空快照给出可执行下一步而不是零等待结论', emptySnapshot.suggestions[0]);
ok(emptySnapshot.reasonTop.length === 0 && emptySnapshot.bottleneckTop.length > 0, '无等待事件时仍可看资源利用率排名');
const noResourceSnapshot = buildInsightSnapshot(waitEvents, []);
ok(noResourceSnapshot.resourceCount === 0 && noResourceSnapshot.bottleneckTop.length === 0, '无资源时瓶颈为空');
ok(noResourceSnapshot.suggestions.some((line) => line.includes('未提供资源利用率')), '无资源时文案提示补齐资源快照');

console.log('[test-operations-insight] 纯逻辑守卫');
const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.resolve(here, '../src/twin/operations-insight.js'), 'utf8');
ok(!/from\s+['"]three/.test(source), '实现不引用 THREE');
ok(!/\bdocument\b|\bwindow\b/.test(source), '实现不引用 DOM');
ok(!/Math\.random|Date\.now|new Date\(/.test(source), '实现不依赖时钟与随机，结果可复现');
const digestOf = (events, res) => JSON.stringify(buildInsightSnapshot(events, res));
ok(digestOf(mixedEvents, resources) === digestOf(mixedEvents.slice(), resources.slice()), '同输入两次快照字节一致（确定性）');

console.log('[test-operations-insight] 变异体反证：错误实现必须被上述断言捕获');
// 变异体 1：把未知原因从可解释率分母里剔掉，会把 4/6 夸大成 1。
const mutantDropUnknown = (events) => {
  const records = events.map((e) => normalizeWaitEvent(e)).filter(Boolean).filter((r) => r.reasonCode !== UNKNOWN_REASON);
  return records.length / records.length;
};
ok(explainabilityRate(waitEvents) < 1, '正式实现：未知原因计入分母，可解释率 <1', String(explainabilityRate(waitEvents)));
ok(mutantDropUnknown(waitEvents) === 1, '变异体剔分母得 1.0，与正式值不同 → 会被捕获');
// 变异体 2：只按次数排序，会把时长更长的 DOWN 排到 BUSY 后面。
const mutantCountOnly = (events) => {
  const map = new Map();
  for (const e of events) {
    const r = normalizeWaitEvent(e);
    if (!r) continue;
    const prev = map.get(r.reasonCode) || { reasonCode: r.reasonCode, count: 0 };
    prev.count += 1;
    map.set(r.reasonCode, prev);
  }
  // 只按次数排，且并列时保留插入顺序，丢掉"时长次之"的判定。
  return [...map.values()].sort((a, b) => b.count - a.count);
};
const formalOrder = topReasons(mixedEvents, 4).map((r) => r.reasonCode).join('>');
const mutantOrder = mutantCountOnly(mixedEvents).map((r) => r.reasonCode).join('>');
ok(mutantOrder !== formalOrder, '变异体仅按次数排序与正式顺序不同 → 会被捕获', `${mutantOrder} vs ${formalOrder}`);
// 变异体 3：把利用率当成百分数比较，会改变瓶颈第一名。
const mutantPercentScale = (res) => res.slice().sort((a, b) => (b.utilization * 100) - (a.utilization * 100));
ok(mutantPercentScale(resources)[3].resourceId === 'BUF-EDGE-IN', '缩小 100 倍排序在纯利用率场景下不可区分（说明必须靠校验拦住单位错误）');
ok(rankBottlenecks(resources, waitEvents)[0].resourceId !== 'BUF-EDGE-IN', '正式实现按 0..1 口径排序，缓冲不会进前三');
// 变异体 4：空集合返回 0，会被"不许伪造 0"的断言捕获。
const mutantZeroOnEmpty = () => 0;
ok(emptyAgg.totalWaitUs === null && mutantZeroOnEmpty() === 0, '变异体返回 0 秒与正式 null 不同 → 会被捕获');
// 变异体 5：忽略 reasonCode 的未知归口，直接返回原始字符串。
const mutantRawReason = (event) => String(event.reasonCode || '');
ok(mutantRawReason({ reasonCode: 'WEIRD-CODE' }) === 'WEIRD-CODE', '变异体保留原始未知码');
ok(normalizeWaitEvent({ eventType: 'RESOURCE_WAIT', reasonCode: 'WEIRD-CODE' }).reasonCode === UNKNOWN_REASON, '正式实现把未知码收敛到 UNKNOWN → 与变异体不同');

console.log('[test-operations-insight] 空文本与并列文案防重');
ok(buildInsightSnapshot(allKnown, [{ resourceId: 'EQ-CUT-01', utilization: 1, queueLength: 0 }]).explainability.fullyExplained === true, '全部已知原因时可解释标记为 true');
ok(!buildInsightSnapshot(allKnown, []).suggestions.some((line) => line.includes('UNKNOWN')), '无未知原因时文案不出现 UNKNOWN 噪声');

console.log(`\n[test-operations-insight] 通过 ${pass} / 失败 ${fail}`);
if (fail > 0) process.exit(1);
