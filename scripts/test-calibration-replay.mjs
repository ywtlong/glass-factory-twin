// DT-308 回放验证 + DT-309 外推保护:时间推进、WIP、等待、OEE、良率、订单交付、WAPE 手算、门禁。
// 覆盖:空集/非法输入、单事件复算、排队等待、容量 2、截断、排除、参数回退、良率分母、
//      停机对 OEE 的影响、订单交期、WAPE/MAE/偏差手算对照、分组误差、门禁判定、
//      scope 的 ALLOW/FALLBACK/REJECT、禁止静默外推、变异体。
import { REPLAY_CODES, compareReplay, replayObservations } from '../src/calibration/replay.js';
import {
  CalibrationScopeError,
  SCOPE_CODES,
  SCOPE_DECISION,
  assertNoSilentExtrapolation,
  checkScope,
  checkScopeFirstMatch,
} from '../src/calibration/scope.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const near = (a, b, eps = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= eps;
const codesOf = (r) => (r.errors || []).map((e) => e.code);

const AT = (hhmm) => `2026-12-04T${hhmm}:00+08:00`;

// 一条工序事件(清洗后观测形态)
const ev = (o = {}) => ({
  observationId: 'OBS-1',
  observedAtIso: AT('08:00'),
  equipmentId: 'R1',
  operationId: 'OP-TEMPER',
  orderId: 'O1',
  pieceId: 'P1',
  startAtIso: AT('08:00'),
  endAtIso: AT('08:01'),
  durationSeconds: 60,
  included: true,
  censored: false,
  interruptionSeconds: 0,
  setupSeconds: 0,
  qualityPass: true,
  quantity: 1,
  ...o,
});

// ---------- 1. 空集与非法输入 ----------
const empty = replayObservations({ observations: [] });
ok(empty.ok === false, '空事件集不通过');
ok(codesOf(empty).includes(REPLAY_CODES.EMPTY_OBSERVATIONS), '空事件集报 EMPTY_OBSERVATIONS');
ok(empty.completedCount === 0 && empty.wip.peak === 0, '空事件集指标为 0 而非伪造');
ok(empty.oee.value === null && empty.yield.rate === null, '空事件集 OEE 与良率为 null(不伪造 1)');
const notArray = replayObservations({ observations: 'x' });
ok(notArray.ok === false && codesOf(notArray).includes(REPLAY_CODES.INPUT_INVALID), '非数组输入被拒');

// ---------- 2. 单事件复算:OEE = A x P x Q ----------
const single = replayObservations(
  { observations: [ev()], resources: [{ resourceId: 'R1', plannedSeconds: 600, idealCycleSeconds: 60 }] },
);
ok(single.ok === true, '单事件回放成功');
ok(single.completedCount === 1 && single.completedUnits === 1, '完工数 1');
ok(single.wip.peak === 1 && single.wip.final === 0, 'WIP 峰值 1、期末 0', `${single.wip.peak}/${single.wip.final}`);
ok(single.wait.totalSeconds === 0 && single.wait.waitingCount === 0, '单事件无等待');
ok(near(single.oee.availability, 1), '可用率 1(无停机)');
ok(near(single.oee.performance, 0.1), '性能 = 60s x 1 / 600s = 0.1', String(single.oee.performance));
ok(near(single.oee.quality, 1), '质量 1(合格 1/1)');
ok(near(single.oee.value, 0.1), 'OEE = 1 x 0.1 x 1 = 0.1', String(single.oee.value));
ok(near(single.yield.rate, 1) && single.yield.passCount === 1, '良率 1');
ok(single.orders.length === 1 && single.orders[0].status === 'COMPLETED', '订单完成');
ok(near(single.window.spanSeconds, 60), '回放窗口 = 最早开工到最晚完工 = 60s', String(single.window.spanSeconds));
ok(near(single.throughput.perHour, 60), '吞吐 = 1 件 / 60s = 60 件每小时', String(single.throughput.perHour));

// 未声明理想节拍时不得用"实测均值"自证性能 100%
const noIdeal = replayObservations({ observations: [ev()] });
ok(noIdeal.oee.performance === null && noIdeal.oee.value === null, '缺理想节拍时 OEE 记 null(不自我证明)');
ok(
  noIdeal.warnings.some((w) => w.code === REPLAY_CODES.IDEAL_CYCLE_MISSING),
  '缺理想节拍留痕',
);

// ---------- 3. 排队等待:重叠事件必须等待而不是并行 ----------
const queued = replayObservations({
  observations: [
    ev({ observationId: 'E1', startAtIso: AT('08:00'), endAtIso: AT('08:10') }),
    ev({ observationId: 'E2', startAtIso: AT('08:05'), endAtIso: AT('08:15') }),
  ],
});
ok(queued.completedCount === 2, '两个事件都完工');
ok(near(queued.wait.totalSeconds, 300), '第二条等待 300s(资源占用)', String(queued.wait.totalSeconds));
ok(queued.wait.waitingCount === 1, '等待事件计数 1');
ok(near(queued.wait.averageSeconds, 300), '平均等待 300s');
ok(queued.wip.peak === 2, '队列堆积使 WIP 峰值升到 2', String(queued.wip.peak));
ok(queued.wip.final === 0, '全部完工后期末 WIP 归零');
ok(near(queued.window.spanSeconds, 1200), '窗口延伸到 08:20 共 1200s', String(queued.window.spanSeconds));

// ---------- 4. 容量 2:并行不产生等待 ----------
const parallel = replayObservations({
  observations: [
    ev({ observationId: 'E1', startAtIso: AT('08:00'), endAtIso: AT('08:10') }),
    ev({ observationId: 'E2', startAtIso: AT('08:05'), endAtIso: AT('08:15') }),
  ],
  resources: [{ resourceId: 'R1', capacity: 2 }],
});
ok(parallel.wait.totalSeconds === 0, '容量 2 时无等待');
ok(parallel.wip.peak === 2, '并行仍使 WIP 峰值 2(同时在制)');

// ---------- 5. 截断事件:占 WIP 不计完工 ----------
const censored = replayObservations({
  observations: [ev({ observationId: 'C1', endAtIso: null, durationSeconds: null, censored: true })],
  durations: { 'OP-TEMPER': 120 },
});
ok(censored.completedCount === 0, '截断事件不计完工');
ok(censored.wip.final === 1, '截断事件计入期末 WIP', String(censored.wip.final));
ok(censored.censoredCount === 1, '截断计数 1');
ok(
  censored.warnings.some((w) => /截断/.test(w.message)),
  '截断事件留痕(不当成已完成)',
);

// ---------- 6. 排除事件与参数回退 ----------
const excluded = replayObservations({
  observations: [ev({ included: false, exclusionReason: 'CLOCK_UNSYNCED' })],
});
ok(excluded.ok === false && excluded.excludedCount === 1, '全部被排除时无法回放');

const fallback = replayObservations({
  observations: [ev({ observationId: 'F1', endAtIso: null, durationSeconds: null })],
  durations: { 'OP-TEMPER': 120 },
  resources: [{ resourceId: 'R1', plannedSeconds: 600, idealCycleSeconds: 60 }],
});
ok(fallback.completedCount === 1, '缺实测时长时用参数集时长回退');
ok(near(fallback.window.spanSeconds, 120), '回退时长 120s 生效(窗口 08:00-08:02)', String(fallback.window.spanSeconds));
ok(
  fallback.warnings.some((w) => w.code === REPLAY_CODES.DURATION_UNKNOWN),
  '参数回退必须留痕(仿真时长 ≠ 实测)',
);

const noDuration = replayObservations({ observations: [ev({ endAtIso: null, durationSeconds: null })] });
ok(noDuration.ok === false, '完全无时长时无法回放');
ok(
  noDuration.warnings.some((w) => w.code === REPLAY_CODES.DURATION_UNKNOWN),
  '无时长事件进警告清单',
);

// ---------- 7. 良率:未知不计入分母 ----------
const yieldMix = replayObservations({
  observations: [
    ev({ observationId: 'Y1', startAtIso: AT('08:00'), endAtIso: AT('08:01'), qualityPass: true }),
    ev({ observationId: 'Y2', startAtIso: AT('08:02'), endAtIso: AT('08:03'), qualityPass: true }),
    ev({ observationId: 'Y3', startAtIso: AT('08:04'), endAtIso: AT('08:05'), qualityPass: false }),
    ev({ observationId: 'Y4', startAtIso: AT('08:06'), endAtIso: AT('08:07'), qualityPass: null }),
  ],
});
ok(near(yieldMix.yield.rate, 2 / 3), '良率 2/3(未知不进入分母)', String(yieldMix.yield.rate));
ok(yieldMix.yield.unknownCount === 1, '未知质检单独计数');
ok(near(yieldMix.oee.quality, 0.5), 'OEE 质量分量按总产出算:2 合格 / 4 产出 = 0.5(未知不计为合格)', String(yieldMix.oee.quality));

// ---------- 8. 停机拉低可用率 ----------
const downtime = replayObservations(
  {
    observations: [ev({ interruptionSeconds: 150 })],
    resources: [{ resourceId: 'R1', plannedSeconds: 600, idealCycleSeconds: 60 }],
  },
);
ok(near(downtime.oee.availability, 0.75), '停机 150s 使可用率 = 450/600 = 0.75', String(downtime.oee.availability));
ok(near(downtime.oee.value, 0.1), '停机通过性能分量体现:0.75 x (60/450) = 0.1', String(downtime.oee.value));

// ---------- 9. 订单交付与交期 ----------
const delivery = replayObservations({
  observations: [
    ev({ observationId: 'D1', orderId: 'O1', startAtIso: AT('08:00'), endAtIso: AT('08:01') }),
    ev({ observationId: 'D2', orderId: 'O2', startAtIso: AT('08:02'), endAtIso: AT('08:05'), qualityPass: false }),
  ],
  dueDates: { O1: AT('08:10'), O2: AT('08:03') },
});
const o1 = delivery.orders.find((o) => o.orderId === 'O1');
const o2 = delivery.orders.find((o) => o.orderId === 'O2');
ok(o1.onTime === true, 'O1 在交期内交付');
ok(o2.onTime === false, 'O2 超交期');
ok(delivery.delivery.onTimeCount === 1 && delivery.delivery.onTimeRate === 0.5, '准交率 1/2');
ok(o1.leadTimeSeconds !== null && o2.leadTimeSeconds !== null, '订单记录交付周期');

// 无 orderId 的事件不进订单列表,但单位数单独统计
const noOrder = replayObservations({ observations: [ev({ orderId: null })] });
ok(noOrder.orders.length === 0 && noOrder.delivery.unassignedUnits === 1, '无订单号的事件单独统计');

// ---------- 10. 确定性:同输入同输出 ----------
const a1 = replayObservations({ observations: [ev({ observationId: 'S1' }), ev({ observationId: 'S2', startAtIso: AT('08:05'), endAtIso: AT('08:06') })] });
const a2 = replayObservations({ observations: [ev({ observationId: 'S2', startAtIso: AT('08:05'), endAtIso: AT('08:06') }), ev({ observationId: 'S1' })] });
ok(JSON.stringify(a1.wip.series) === JSON.stringify(a2.wip.series), '事件乱序输入产出相同时间轴(稳定排序)');

// ---------- 11. compareReplay:WAPE / MAE / 偏差手算 ----------
// 实际 100/200/300(合计 600),模拟 110/180/330(绝对误差 10+20+30 = 60)
// WAPE = 60/600 = 0.1;MAE = 60/3 = 20;偏差 = (10 - 20 + 30)/3 = 6.666...
const fakeReplay = (o) => ({
  ok: true,
  completedCount: 0,
  completedUnits: 0,
  wip: { peak: 0, final: 0, series: [] },
  wait: { totalSeconds: 0, averageSeconds: null, waitingCount: 0 },
  oee: { value: 0.7 },
  yield: { rate: 0.9 },
  orders: [],
  resourceUtilization: [],
  ...o,
});
const actualRep = fakeReplay({
  completedCount: 300,
  completedUnits: 600,
  wip: { peak: 10, final: 0, series: [] },
  wait: { totalSeconds: 600, averageSeconds: 60, waitingCount: 10 },
  oee: { value: 0.72 },
  yield: { rate: 0.95 },
  orders: [
    { orderId: 'O1', completedUnits: 100 },
    { orderId: 'O2', completedUnits: 200 },
    { orderId: 'O3', completedUnits: 300 },
  ],
  resourceUtilization: [
    { resourceKey: 'R1', units: 40 },
    { resourceKey: 'R2', units: 60 },
  ],
});
const simRep = fakeReplay({
  completedCount: 320,
  completedUnits: 620,
  wip: { peak: 12, final: 0, series: [] },
  wait: { totalSeconds: 700, averageSeconds: 70, waitingCount: 10 },
  oee: { value: 0.74 },
  yield: { rate: 0.94 },
  orders: [
    { orderId: 'O1', completedUnits: 110 },
    { orderId: 'O2', completedUnits: 180 },
    { orderId: 'O3', completedUnits: 330 },
  ],
  resourceUtilization: [
    { resourceKey: 'R1', units: 30 },
    { resourceKey: 'R2', units: 70 },
  ],
});
const cmp = compareReplay(simRep, actualRep);
ok(cmp.ok === true, '比较可用');
ok(near(cmp.wape.order, 0.1), '订单维度 WAPE = 60/600 = 0.1', String(cmp.wape.order));
ok(near(cmp.mae.order, 20), '订单维度 MAE = 60/3 = 20', String(cmp.mae.order));
ok(near(cmp.bias.order, 20 / 3), '订单维度偏差 = 20/3', String(cmp.bias.order));
ok(near(cmp.wape.resource, 0.2), '资源维度 WAPE = 20/100 = 0.2', String(cmp.wape.resource));
ok(cmp.groupErrors.order.length === 3, '订单分组误差 3 条');
ok(near(cmp.groupErrors.order[1].absError, 20), 'O2 绝对误差 20(手算对照)');
ok(near(cmp.groupErrors.order[0].relError, 0.1), 'O1 相对误差 +10%(模拟偏高)', String(cmp.groupErrors.order[0].relError));

// 门禁:完工数 +6.67% <= 10% 通过;OEE 0.02 <= 0.05 通过;良率 0.01 <= 0.02 通过
ok(cmp.gatePassed === true && cmp.verdict === 'PASS', '三项门禁全部通过', cmp.verdict);
const gateOf = (key) => cmp.gates.find((g) => g.label === key);
ok(gateOf('完工数相对误差').pass === true, '完工数相对误差门禁通过');
ok(gateOf('OEE 绝对误差').pass === true, 'OEE 绝对误差门禁通过');

// ---------- 12. 门禁失败与不可比 ----------
const badSim = fakeReplay({
  ...simRep,
  completedCount: 400, // +33% 越界
  completedUnits: 800,
  oee: { value: 0.83 }, // 差 11 个百分点
  yield: { rate: 0.86 }, // 差 9 个百分点
});
const cmpBad = compareReplay(badSim, actualRep);
ok(cmpBad.gatePassed === false && cmpBad.verdict === 'FAIL', '超门禁判定 FAIL');
ok(cmpBad.gates.every((g) => g.pass === false), '三项门禁全部不通过');
ok(cmpBad.gates.find((g) => g.label === '完工数相对误差').measured > 0.1, '完工数误差超出 10% 阈值');

// 放宽阈值后同一数据通过(证明门禁真的在起作用,不是硬编码结论)
const cmpRelaxed = compareReplay(badSim, actualRep, {
  gates: { completedCount: { kind: 'REL', limit: 0.5, label: '完工数相对误差' }, oee: { kind: 'ABS', limit: 0.2, label: 'OEE 绝对误差' }, yieldRate: { kind: 'ABS', limit: 0.2, label: '良率绝对误差' } },
});
ok(cmpRelaxed.verdict === 'PASS', '放宽阈值后同数据通过(门禁参数生效)');

// 没有共同分组:必须报无法验证,不能当成 0 误差
const noGroup = compareReplay(
  fakeReplay({ completedCount: 10, completedUnits: 10, orders: [{ orderId: 'X1', completedUnits: 5 }] }),
  fakeReplay({ completedCount: 10, completedUnits: 10, orders: [{ orderId: 'X2', completedUnits: 5 }] }),
);
ok(noGroup.verdict === 'INSUFFICIENT' && noGroup.wape.order === null, '无共同订单时判 INSUFFICIENT,不伪造 0 误差');
ok(
  noGroup.errors.some((e) => e.code === REPLAY_CODES.COMPARE_NO_GROUPS),
  '无共同分组有明确错误码',
);
ok(noGroup.missingGroups.simOnlyOrders.length === 1 && noGroup.missingGroups.actualOnlyOrders.length === 1, '单侧订单单独列出');

const cmpInvalid = compareReplay({}, actualRep);
ok(cmpInvalid.verdict === 'INVALID_INPUT' && codesOf(cmpInvalid).includes(REPLAY_CODES.COMPARE_INVALID), '非法输入被判无效');

// 变异体:改一个订单的实际值,WAPE 必须变化(而不是常量)
const mutatedActual = fakeReplay({
  ...actualRep,
  orders: [
    { orderId: 'O1', completedUnits: 200 },
    { orderId: 'O2', completedUnits: 200 },
    { orderId: 'O3', completedUnits: 300 },
  ],
});
const cmpMutated = compareReplay(simRep, mutatedActual);
ok(near(cmpMutated.wape.order, (90 + 20 + 30) / 700), '变异体 WAPE 随数据变化 = 140/700', String(cmpMutated.wape.order));

// ---------- 13. DT-309 scope:ALLOW / FALLBACK / REJECT ----------
const param = {
  parameterId: 'OD:EQ-A:OP-TEMPER',
  applicability: {
    equipmentId: 'EQ-A',
    operationId: 'OP-TEMPER',
    thicknessMm: { min: 4, max: 12 },
    shiftIds: ['DAY'],
    orderTypes: ['TEMPERED'],
  },
};
const allow = checkScope(param, { equipmentId: 'EQ-A', operationId: 'OP-TEMPER', thicknessMm: 6, shiftId: 'DAY' });
ok(allow.decision === SCOPE_DECISION.ALLOW && allow.ok === true, '范围内判定 ALLOW');

const reject = checkScope(param, { equipmentId: 'EQ-A', operationId: 'OP-TEMPER', thicknessMm: 25 });
ok(reject.decision === SCOPE_DECISION.REJECT && reject.ok === false, '厚度越界判定 REJECT');
ok(reject.code === SCOPE_CODES.OUT_OF_SCOPE, '越界错误码与 fit.js 一致', reject.code);
ok(/超出拟合范围/.test(reject.message), '越界消息说明原因', reject.message);

const wrongEquip = checkScope(param, { equipmentId: 'EQ-B', operationId: 'OP-TEMPER' });
ok(wrongEquip.decision === SCOPE_DECISION.REJECT && wrongEquip.field === 'equipmentId', '设备不匹配被拒并指明字段');

const noApp = checkScope({ parameterId: 'OD:X' }, {});
ok(noApp.decision === SCOPE_DECISION.REJECT && noApp.code === SCOPE_CODES.APPLICABILITY_MISSING, '缺适用范围按拒绝处理');

// 默认参数:宽适用范围(1~100mm),才能作为真正的全局回退
const fallbackParam = {
  parameterId: 'OD:FALLBACK',
  applicability: { equipmentId: null, operationId: null, thicknessMm: { min: 1, max: 100 }, shiftIds: [], orderTypes: [] },
};
const fb = checkScope(param, { thicknessMm: 25 }, { onOutOfScope: 'fallback', fallbackParameter: fallbackParam });
ok(fb.decision === SCOPE_DECISION.FALLBACK && fb.ok === true, '有显式回退时判定 FALLBACK');
ok(fb.fallbackParameter.parameterId === 'OD:FALLBACK', '回退参数原样带出');
ok(fb.code === SCOPE_CODES.OUT_OF_SCOPE, '回退仍记录越界原因(留痕)');

const fbOut = checkScope(param, { thicknessMm: 25 }, {
  onOutOfScope: 'fallback',
  fallbackParameter: { parameterId: 'OD:BAD', applicability: { thicknessMm: { min: 1, max: 2 } } },
});
ok(fbOut.decision === SCOPE_DECISION.REJECT && fbOut.code === SCOPE_CODES.NO_FALLBACK, '回退参数也越界时拒绝(禁止换一种外推)');

// ---------- 14. assertNoSilentExtrapolation ----------
const asserted = assertNoSilentExtrapolation(allow);
ok(asserted.ok === true && asserted.parameter === param && asserted.usedFallback === false, 'ALLOW 直接返回参数');

const assertedFb = assertNoSilentExtrapolation(fb);
ok(assertedFb.usedFallback === true && assertedFb.parameter.parameterId === 'OD:FALLBACK', 'FALLBACK 返回回退参数并标记');

let thrown = null;
try {
  assertNoSilentExtrapolation(reject);
} catch (e) {
  thrown = e;
}
ok(thrown instanceof CalibrationScopeError, 'REJECT 断言抛 CalibrationScopeError');
ok(thrown && thrown.code === SCOPE_CODES.SILENT_EXTRAPOLATION, '抛错码为 SILENT_EXTRAPOLATION');

let thrownNoFallback = null;
try {
  assertNoSilentExtrapolation({ decision: SCOPE_DECISION.FALLBACK, parameterId: 'OD:X', fallbackParameter: null });
} catch (e) {
  thrownNoFallback = e;
}
ok(thrownNoFallback instanceof CalibrationScopeError, '声明回退但无回退参数也算外推');

let thrownEmpty = null;
try {
  assertNoSilentExtrapolation(null);
} catch (e) {
  thrownEmpty = e;
}
ok(thrownEmpty instanceof CalibrationScopeError, '无判定结论时不许直接取参数');

// ---------- 15. checkScopeFirstMatch ----------
const matched = checkScopeFirstMatch([param, fallbackParam], { equipmentId: 'EQ-B', operationId: 'OP-Z', thicknessMm: 200 });
ok(matched.decision === SCOPE_DECISION.REJECT, '全不匹配时拒绝(含默认参数也越界)');
const matched2 = checkScopeFirstMatch(
  [{ parameterId: 'WRONG', applicability: { equipmentId: 'EQ-Z' } }, param],
  { equipmentId: 'EQ-A', operationId: 'OP-TEMPER', thicknessMm: 6 },
);
ok(matched2.decision === SCOPE_DECISION.ALLOW && matched2.parameterId === 'OD:EQ-A:OP-TEMPER', '按顺序命中第一个适用参数');
const emptyCandidates = checkScopeFirstMatch([], {});
ok(emptyCandidates.code === SCOPE_CODES.PARAMETER_INVALID, '空候选有明确错误码');

console.log(`\n[test-calibration-replay] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
