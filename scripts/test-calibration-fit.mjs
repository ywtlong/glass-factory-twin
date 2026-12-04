// DT-305 / DT-306 工序时长拟合、留出集切分与评估守卫。
// 覆盖:分组、样本不足、lognormal、经验 CDF、时间/订单切分、WAPE 手算对照、
//      95% 区间覆盖、外推拒绝、空集合、参数版本与发布流转、变异体(防止实现被改坏)。
import {
  FIT_ERROR_CODES,
  FIT_VERSION,
  checkApplicability,
  empiricalCdf,
  evaluateAcceptance,
  evaluateFit,
  fitDurationModel,
  groupKeyOf,
  predictDuration,
  splitHoldout,
} from '../src/calibration/fit.js';
import {
  PARAMETER_ERROR_CODES,
  PARAMETER_SOURCES,
  PARAMETER_STATUS,
  createParameterSet,
  publishParameterSet,
  resolveParameter,
  validateParameterSet,
} from '../src/calibration/parameters.js';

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
const codes = (r) => (r.errors || []).map((e) => e.code);

// 清洗产物形态的观测(OperationObservation,orderId/batchId 为可选扩展字段)
const obs = (o = {}) => ({
  observationId: 'OBS-1',
  rawRecordIds: ['R1'],
  equipmentId: 'EQ-TEMPER-01',
  operationId: 'OP-TEMPER',
  product: { thicknessMm: 6, widthMm: 1000, heightMm: 2000, orderType: 'TEMPERED' },
  shiftId: 'DAY',
  startAtIso: '2026-12-04T08:00:00+08:00',
  endAtIso: '2026-12-04T08:01:00+08:00',
  durationSeconds: 60,
  included: true,
  exclusionReason: null,
  censored: false,
  interruptionSeconds: 0,
  setupSeconds: 0,
  reworkOfObservationId: null,
  qualityPass: true,
  defectCode: null,
  cleaningRulesVersion: 'clean-v1',
  ...o,
});

// 固定时长序列,保证统计量可手算
const withDurations = (durations, extra = {}) =>
  durations.map((d, i) =>
    obs({
      observationId: `OBS-${i + 1}`,
      durationSeconds: d,
      orderId: `ORD-${i + 1}`,
      ...extra,
    }),
  );

// ---------- 1. 空集合与输入校验 ----------
console.log('[test-calibration-fit] 空集合与输入校验');
const empty = fitDurationModel([]);
ok(empty.ok === false, '空集合拒绝拟合');
ok(codes(empty).includes(FIT_ERROR_CODES.NO_OBSERVATIONS), '空集合错误码明确', codes(empty).join(','));
const nullInput = fitDurationModel(null);
ok(nullInput.ok === false && codes(nullInput).includes(FIT_ERROR_CODES.OBSERVATIONS_INVALID), '非数组输入被拒');
const badGroupBy = fitDurationModel(withDurations([1, 2, 3]), { groupBy: ['lineId'] });
ok(badGroupBy.ok === false && codes(badGroupBy).includes(FIT_ERROR_CODES.GROUP_BY_INVALID), '非法分组维度被拒');
const badMin = fitDurationModel(withDurations([1, 2, 3]), { minSamples: 0 });
ok(badMin.ok === false && codes(badMin).includes(FIT_ERROR_CODES.MIN_SAMPLES_INVALID), '非法 minSamples 被拒');
const badType = fitDurationModel(withDurations([1, 2, 3]), { types: ['weibull'] });
ok(badType.ok === false && codes(badType).includes(FIT_ERROR_CODES.MODEL_TYPE_INVALID), '未知模型类型被拒');
const allExcluded = fitDurationModel([obs({ included: false, exclusionReason: 'CLOCK_UNSYNCED' })]);
ok(allExcluded.ok === false, '全部被排除时拒绝拟合(不产出空参数)');
ok(
  allExcluded.errors.length > 0 && /没有任何可拟合样本/.test(allExcluded.errors[0].message),
  '拒绝理由显式说明样本为空',
);

// ---------- 2. 分组与统计量 ----------
console.log('[test-calibration-fit] 分组与统计量');
const five = withDurations([10, 20, 30, 40, 50]);
const fit5 = fitDurationModel(five, { minSamples: 5 });
ok(fit5.ok === true && fit5.groups.length === 1, '同一设备同一工序归为一组');
ok(fit5.groups[0].groupKey === 'EQ-TEMPER-01|OP-TEMPER', '分组键由设备与工序组成', fit5.groups[0].groupKey);
ok(fit5.groups[0].sampleCount === 5, '样本量正确');
ok(near(fit5.groups[0].mean, 30), '均值手算对照 30', String(fit5.groups[0].mean));
ok(near(fit5.groups[0].std, Math.sqrt(250)), '样本标准差(n-1)对照 sqrt(250)');
ok(near(fit5.groups[0].median, 30), '中位数对照 30');
ok(near(fit5.groups[0].quantiles.p05, 12), 'p05 线性插值对照 12');
ok(near(fit5.groups[0].quantiles.p95, 48), 'p95 线性插值对照 48');
ok(
  Object.keys(fit5.groups[0].quantiles).length === 5,
  '输出 5 个分位点',
  Object.keys(fit5.groups[0].quantiles).join(','),
);
ok(
  fit5.groups[0].meanConfidenceInterval.lower < 30 && fit5.groups[0].meanConfidenceInterval.upper > 30,
  '均值 95% 置信区间包含均值',
);
ok(fit5.fitVersion === FIT_VERSION, '拟合产物带版本号', fit5.fitVersion);
ok(fit5.groups[0].applicability.modelSource === 'FITTED', '适用范围标记来源 FITTED');

// 不同设备 / 不同厚度应分开:厚度参与分组后 2 组
const multi = [
  ...withDurations([10, 20, 30, 40, 50], { equipmentId: 'EQ-A' }),
  ...withDurations([60, 70, 80, 90, 100], {
    equipmentId: 'EQ-B',
    observationId: 'OBS-B',
  }),
];
const fitMulti = fitDurationModel(multi, { minSamples: 5 });
ok(fitMulti.groups.length === 2, '不同设备分成两组');
const thicknessMix = [
  ...withDurations([10, 20, 30, 40, 50], { product: { thicknessMm: 6, orderType: 'TEMPERED' } }),
  ...withDurations([60, 70, 80, 90, 100], {
    product: { thicknessMm: 12, orderType: 'TEMPERED' },
    observationId: 'OBS-T',
  }),
];
const fitThickness = fitDurationModel(thicknessMix, {
  minSamples: 5,
  groupBy: ['equipmentId', 'operationId', 'thicknessMm'],
});
ok(fitThickness.groups.length === 2, '按厚度细分后分成两组');
ok(
  fitThickness.groups.map((g) => g.groupKey).join(',') === 'EQ-TEMPER-01|OP-TEMPER|12,EQ-TEMPER-01|OP-TEMPER|6',
  '厚度进入分组键且顺序稳定',
  fitThickness.groups.map((g) => g.groupKey).join(','),
);
ok(fitThickness.groups[0].applicability.thicknessMm.min === 12, '适用范围记录厚度区间');
ok(
  fitMulti.groups[0].sampleCount + fitMulti.groups[1].sampleCount === 10,
  '分组样本量守恒',
);

// ---------- 2b. 时长口径(纯加工 vs 总时长) ----------
console.log('[test-calibration-fit] 时长口径');
const withStoppage = [
  obs({ observationId: 'OBS-P1', durationSeconds: 60, interruptionSeconds: 10, setupSeconds: 5 }),
  obs({ observationId: 'OBS-P2', durationSeconds: 60, interruptionSeconds: 10, setupSeconds: 5 }),
  obs({ observationId: 'OBS-P3', durationSeconds: 60, interruptionSeconds: 10, setupSeconds: 5 }),
  obs({ observationId: 'OBS-P4', durationSeconds: 60, interruptionSeconds: 10, setupSeconds: 5 }),
  obs({ observationId: 'OBS-P5', durationSeconds: 60, interruptionSeconds: 10, setupSeconds: 5 }),
];
const fitPure = fitDurationModel(withStoppage, { minSamples: 5 });
ok(near(fitPure.groups[0].mean, 45), '默认拟合纯加工时长 = 60-10-5', String(fitPure.groups[0].mean));
ok(fitPure.durationMode === 'pure', '拟合结果记录时长口径');
const fitTotal = fitDurationModel(withStoppage, { minSamples: 5, durationMode: 'total' });
ok(near(fitTotal.groups[0].mean, 60), '显式 total 口径时用总时长');
const badMode = fitDurationModel(withStoppage, { minSamples: 5, durationMode: 'wall-clock' });
ok(codes(badMode).includes(FIT_ERROR_CODES.DURATION_MODE_INVALID), '非法时长口径被拒');
// 评估侧必须沿用同一口径:总时长 60 + 中断 15 的留出样本,纯时长正好 45
const evalPure = evaluateFit(
  fitPure,
  [obs({ observationId: 'OBS-H1', durationSeconds: 60, interruptionSeconds: 15, setupSeconds: 0 })],
  { modelType: 'mean' },
);
ok(near(evalPure.mae, 0), '评估用纯加工时长比对(口径一致,误差为 0)', String(evalPure.mae));

// 截断样本不得进入拟合(04 §5.2)
const censoredFit = fitDurationModel(
  [...withDurations([10, 20, 30, 40, 50]), obs({ observationId: 'OBS-CEN', included: true, censored: true })],
  { minSamples: 5 },
);
ok(censoredFit.groups[0].sampleCount === 5, '截断样本被剔除');
ok(
  censoredFit.ignored.some((x) => x.reason === 'CENSORED'),
  '截断样本的忽略原因显式记录',
);

// ---------- 3. 样本不足 ----------
console.log('[test-calibration-fit] 样本不足');
const thin = fitDurationModel(five, { minSamples: 20 });
ok(thin.ok === true, '结构合法时仍返回结果(不是抛错)');
ok(thin.groups[0].status === 'INSUFFICIENT', '样本不足分组标记 INSUFFICIENT');
ok(Object.keys(thin.groups[0].models).length === 0, '样本不足不产出参数(不冒充已验证)');
ok(thin.insufficientCount === 1 && thin.usableCount === 0, '计数区分可用与不足');
ok(
  thin.groups[0].warnings.some((w) => w.code === 'FIT_INSUFFICIENT_SAMPLES'),
  '样本不足带显式告警',
);

// ---------- 4. 对数正态 ----------
console.log('[test-calibration-fit] 对数正态');
const lognormal = fit5.groups[0].models.lognormal;
const logs = [10, 20, 30, 40, 50].map((v) => Math.log(v));
const meanLog = logs.reduce((a, b) => a + b, 0) / logs.length;
ok(near(lognormal.muLog, meanLog), 'muLog 等于对数均值(手算对照)');
ok(Math.abs(lognormal.median - Math.exp(meanLog)) < 1e-9, '中位数 = exp(muLog)');
ok(Math.abs(lognormal.median - 26.0517) < 0.01, '中位数数值对照 26.05', lognormal.median.toFixed(4));
ok(lognormal.median < lognormal.mean, '对数正态右偏:中位数小于均值');
ok(lognormal.sigmaLog > 0, 'sigmaLog 为正');
ok(lognormal.interval.lower < lognormal.median && lognormal.interval.upper > lognormal.median, '预测区间包含中位数');
ok(
  lognormal.interval.lower > 0,
  '对数正态区间下界为正(不会给出负数工时)',
  String(lognormal.interval.lower),
);

// ---------- 5. 经验 CDF ----------
console.log('[test-calibration-fit] 经验 CDF');
const empirical = fit5.groups[0].models.empirical;
ok(empirical.sortedDurations.length === 5, '经验模型保留全部排序样本');
ok(empirical.quantileTable.length === 21, '分位表按 5% 网格输出 21 点');
ok(near(empiricalCdf(empirical.sortedDurations, 10), 0), '经验 CDF 在最小值处为 0');
ok(near(empiricalCdf(empirical.sortedDurations, 50), 1), '经验 CDF 在最大值处为 1');
ok(near(empiricalCdf(empirical.sortedDurations, 30), 0.5), '经验 CDF 在中位数处为 0.5');
ok(near(empiricalCdf(empirical.sortedDurations, 5), 0), '低于最小值的 CDF 为 0');
ok(near(empiricalCdf(empirical.sortedDurations, 60), 1), '高于最大值的 CDF 为 1');
ok(near(empirical.median, 30), '经验模型中位数对照 30');
const predEmpirical = predictDuration(empirical);
ok(near(predEmpirical.point, 30), '经验模型点预测用中位数');
ok(
  predEmpirical.interval.lower > 10 &&
    predEmpirical.interval.lower < 30 &&
    predEmpirical.interval.upper > 30 &&
    predEmpirical.interval.upper < 50,
  '经验 95% 区间收紧到 [q2.5, q97.5] 而非全距',
  `[${predEmpirical.interval.lower.toFixed(1)}, ${predEmpirical.interval.upper.toFixed(1)}]`,
);

// ---------- 6. WAPE / MAE / 偏差 手算对照 ----------
console.log('[test-calibration-fit] WAPE 手算对照');
// 常数模型代表旧演示参数:预测恒为 100s,留出集实际 [90,110,80,130]
const constantFit = fitDurationModel(five, { minSamples: 5, types: ['constant'], constantSeconds: 100 });
const constantHoldout = withDurations([90, 110, 80, 130]);
const evalConstant = evaluateFit(constantFit, constantHoldout, { modelType: 'constant' });
ok(evalConstant.ok === true, '常数模型评估成功');
ok(evalConstant.sampleCount === 4, '评估样本数 4');
ok(near(evalConstant.absErrorSum, 70), '绝对误差和手算 70');
ok(near(evalConstant.actualSum, 410), '实际值之和手算 410');
ok(near(evalConstant.wape, 70 / 410), 'WAPE = 70/410(手算对照)', String(evalConstant.wape));
ok(near(evalConstant.mae, 17.5), 'MAE = 17.5');
ok(near(evalConstant.bias, -2.5), '偏差 = 预测-实际 的均值 = -2.5');
ok(
  !near(evalConstant.wape, evalConstant.mae),
  '变异体防线:WAPE 不是 MAE(误把分母写成样本数会被抓到)',
);
ok(!near(evalConstant.bias, 2.5), '变异体防线:偏差符号为 预测-实际');
ok(evalConstant.coverage95 === 0, '退化区间覆盖率为 0(旧演示参数没有预测能力)');
ok(evalConstant.groupErrors.length === 1, '输出分组误差');
ok(near(evalConstant.groupErrors[0].wape, 70 / 410), '分组 WAPE 与总体一致');

// ---------- 7. 区间覆盖率(含边界) ----------
console.log('[test-calibration-fit] 95% 区间覆盖率');
// 手工模型:点预测 100,区间 [90,120],验证"边界算覆盖"
const handModel = [
  {
    groupKey: groupKeyOf(obs(), ['equipmentId', 'operationId']),
    status: 'FITTED',
    models: {
      mean: { type: 'mean', point: 100, sd: 0, sampleCount: 30, interval: { level: 0.95, lower: 90, upper: 120 } },
    },
    applicability: { equipmentId: 'EQ-TEMPER-01', operationId: 'OP-TEMPER', thicknessMm: { min: 6, max: 6 } },
  },
];
const coverageHoldout = withDurations([95, 100, 120, 130]);
const evalCoverage = evaluateFit(handModel, coverageHoldout, { modelType: 'mean' });
ok(evalCoverage.coverage95 === 0.75, '覆盖率手算 3/4 = 0.75(上界 120 计入)', String(evalCoverage.coverage95));
ok(near(evalCoverage.wape, 55 / 445), '该组 WAPE = 55/445', String(evalCoverage.wape));
ok(evalCoverage.coverageWithinTarget === false, '0.75 不在 90%~98% 目标区间');

// 真实拟合的端到端:训练 28 条 / 留出 12 条
const noisy = [];
for (let i = 0; i < 40; i++) {
  noisy.push(
    obs({
      observationId: `OBS-N${i}`,
      durationSeconds: 100 + (i % 5) * 2 - 4,
      startAtIso: new Date(Date.parse('2026-12-04T08:00:00+08:00') + i * 5 * 60000).toISOString(),
      orderId: `ORD-N${i}`,
    }),
  );
}
const splitNoisy = splitHoldout(noisy, { by: 'time', ratio: 0.3 });
const fitNoisy = fitDurationModel(splitNoisy.train, { minSamples: 10 });
const evalNoisy = evaluateFit(fitNoisy, splitNoisy.holdout, { modelType: 'mean' });
ok(evalNoisy.ok === true && evalNoisy.sampleCount === splitNoisy.holdoutCount, '端到端评估样本数与留出集一致');
ok(evalNoisy.wape < 0.05, '端到端 WAPE 小于 5%', String(evalNoisy.wape));
ok(evalNoisy.coverage95 === 1, '同分布留出集全部落入区间');
ok(evalNoisy.coverageWithinTarget === false, '覆盖率 100% 同样不达标(区间过宽也是问题)');

// ---------- 8. 时间切分 ----------
console.log('[test-calibration-fit] 时间切分');
const timeObs = [];
for (let i = 0; i < 10; i++) {
  timeObs.push(
    obs({
      observationId: `OBS-T${i}`,
      orderId: `ORD-T${i}`,
      startAtIso: new Date(Date.parse('2026-12-04T08:00:00+08:00') + i * 10 * 60000).toISOString(),
    }),
  );
}
const timeSplit = splitHoldout(timeObs, { by: 'time', ratio: 0.3 });
ok(timeSplit.ok === true, '时间切分成功');
ok(timeSplit.trainCount === 7 && timeSplit.holdoutCount === 3, '按 0.3 留出切出 7/3');
const maxTrainMs = Math.max(...timeSplit.train.map((o) => Date.parse(o.startAtIso)));
const minHoldoutMs = Math.min(...timeSplit.holdout.map((o) => Date.parse(o.startAtIso)));
ok(maxTrainMs < minHoldoutMs, '训练集时间全部早于留出集(用未来验证过去)');
ok(timeSplit.orderOverlap.length === 0, '无订单跨集');
ok(typeof timeSplit.cutoffIso === 'string' && Number.isFinite(Date.parse(timeSplit.cutoffIso)), '给出切分时点');

// 跨界订单必须整体进入留出集
const straddle = timeObs.map((o, i) =>
  i === 6 || i === 7 ? { ...o, orderId: 'ORD-STRADDLE' } : o,
);
const straddleSplit = splitHoldout(straddle, { by: 'time', ratio: 0.3 });
ok(straddleSplit.orderOverlap.length === 0, '跨界订单未出现跨集');
ok(straddleSplit.trainCount === 6 && straddleSplit.holdoutCount === 4, '跨界订单整体移入留出集(7/3 -> 6/4)');
ok(
  straddleSplit.holdout.filter((o) => o.orderId === 'ORD-STRADDLE').length === 2,
  '该订单两条样本都在留出集',
);

// ---------- 9. 订单切分 ----------
console.log('[test-calibration-fit] 订单切分');
const orderObs = [];
for (let i = 0; i < 6; i++) {
  for (let j = 0; j < 2; j++) {
    orderObs.push(
      obs({
        observationId: `OBS-O${i}-${j}`,
        orderId: `ORD-O${i}`,
        durationSeconds: 60 + i,
        startAtIso: new Date(Date.parse('2026-12-04T08:00:00+08:00') + (i * 2 + j) * 10 * 60000).toISOString(),
      }),
    );
  }
}
const orderSplit = splitHoldout(orderObs, { by: 'order', ratio: 0.5 });
ok(orderSplit.ok === true, '订单切分成功');
ok(orderSplit.orderOverlap.length === 0, '订单切分无订单跨集');
ok(orderSplit.trainCount + orderSplit.holdoutCount === 12, '订单切分样本量守恒');
ok(orderSplit.holdoutOrderCount === 3 && orderSplit.trainOrderCount === 3, '6 个订单按一半切分');
ok(
  orderSplit.holdout.length === orderSplit.holdoutOrderCount * 2,
  '留出集按整订单成组进入',
);
const orderSplitAgain = splitHoldout(orderObs, { by: 'order', ratio: 0.5 });
ok(
  orderSplit.holdout.map((o) => o.observationId).join(',') ===
    orderSplitAgain.holdout.map((o) => o.observationId).join(','),
  '订单切分可复现(确定性哈希,不依赖随机数)',
);
const orderSplitFlipped = splitHoldout(orderObs.slice().reverse(), { by: 'order', ratio: 0.5 });
ok(
  orderSplit.holdoutOrderCount === orderSplitFlipped.holdoutOrderCount,
  '输入顺序改变不影响切分规模',
  `${orderSplit.holdoutOrderCount} vs ${orderSplitFlipped.holdoutOrderCount}`,
);

// ---------- 10. 切分失败路径 ----------
console.log('[test-calibration-fit] 切分失败路径');
const oneSample = splitHoldout(withDurations([60]), { by: 'time', ratio: 0.3 });
ok(oneSample.ok === false, '单条样本拒绝切分');
ok(codes(oneSample).includes(FIT_ERROR_CODES.SPLIT_INSUFFICIENT_SAMPLES), '样本不足错误码明确');
ok(/无法切分/.test(oneSample.errors[0].message), '样本不足给出说明文案');
const badRatio = splitHoldout(timeObs, { by: 'time', ratio: 1.5 });
ok(codes(badRatio).includes(FIT_ERROR_CODES.SPLIT_RATIO_INVALID), '非法比例被拒');
const badBy = splitHoldout(timeObs, { by: 'random', ratio: 0.3 });
ok(codes(badBy).includes(FIT_ERROR_CODES.SPLIT_BY_INVALID), '非法切分口径被拒');
const singleOrder = splitHoldout(withDurations([10, 20, 30], { orderId: 'ORD-ONLY' }), { by: 'order', ratio: 0.3 });
ok(singleOrder.ok === false, '只有一个订单时拒绝订单切分(无法避免泄漏)');
const excludedNoise = splitHoldout(
  [...timeObs, obs({ observationId: 'OBS-BAD', included: false, exclusionReason: 'TIME_INVALID' })],
  { by: 'time', ratio: 0.3 },
);
ok(excludedNoise.ignoredCount === 1, '切分忽略非纳入样本并计数');
// 清洗产物若缺 orderId/batchId,订单级防泄漏会降级,必须显式告警而不是假装做过
const noOrder = withDurations([10, 20, 30, 40]).map((o) => {
  const copy = { ...o };
  delete copy.orderId;
  return copy;
});
const noOrderSplit = splitHoldout(noOrder, { by: 'time', ratio: 0.5 });
ok(noOrderSplit.orderAttribution.solo === 4, '无订单归属的样本计入 solo');
ok(
  noOrderSplit.warnings.some((w) => w.code === 'SPLIT_ORDER_UNATTRIBUTED'),
  '缺订单归属时发出 SPLIT_ORDER_UNATTRIBUTED 告警',
);
const batchOnly = splitHoldout(
  withDurations([10, 20, 30, 40]).map((o) => {
    const copy = { ...o, batchId: o.orderId };
    delete copy.orderId;
    return copy;
  }),
  { by: 'order', ratio: 0.5 },
);
ok(batchOnly.orderAttribution.byBatchId === 4, '批次字段可作为订单归属的退路');

// ---------- 11. 外推拒绝 ----------
console.log('[test-calibration-fit] 外推拒绝');
const fitThick = fitDurationModel(
  [
    ...withDurations([100, 102, 104, 106, 108], { product: { thicknessMm: 6, orderType: 'TEMPERED' } }),
    ...withDurations([200, 202, 204, 206, 208], {
      product: { thicknessMm: 8, orderType: 'TEMPERED' },
      observationId: 'OBS-TH',
    }),
  ],
  { minSamples: 5, groupBy: ['equipmentId', 'operationId', 'thicknessMm'] },
);
const app6 = fitThick.groups.find((g) => g.groupKey.endsWith('|6')).applicability;
const inScope = checkApplicability(app6, { equipmentId: 'EQ-TEMPER-01', operationId: 'OP-TEMPER', thicknessMm: 6 });
ok(inScope.ok === true, '范围内查询通过');
const outThickness = checkApplicability(app6, { thicknessMm: 12 });
ok(outThickness.ok === false, '厚度越界被拒');
ok(outThickness.code === 'CALIBRATION_OUT_OF_SCOPE', '沿用契约错误码 CALIBRATION_OUT_OF_SCOPE');
const outEquipment = checkApplicability(app6, { equipmentId: 'EQ-OTHER' });
ok(outEquipment.ok === false && outEquipment.field === 'equipmentId', '设备越界被拒并指明字段');
const noApp = checkApplicability(null, { thicknessMm: 6 });
ok(noApp.ok === false, '缺适用范围按拒绝处理(不静默外推)');

// 评估侧:越界样本默认不计入指标
const fitScope = fitDurationModel(withDurations([100, 102, 104, 106, 108]), { minSamples: 5 });
const outOfScopeHoldout = [
  obs({ observationId: 'OBS-IN', durationSeconds: 103 }),
  obs({
    observationId: 'OBS-OUT',
    durationSeconds: 300,
    product: { thicknessMm: 25, orderType: 'TEMPERED' },
  }),
];
const evalScope = evaluateFit(fitScope, outOfScopeHoldout, { modelType: 'mean' });
ok(evalScope.sampleCount === 1, '越界样本默认不计入评估');
ok(evalScope.outOfScopeCount === 1, '越界样本单独计数');
ok(near(evalScope.mae, Math.abs(fitScope.groups[0].models.mean.point - 103)), '指标只由范围内样本计算');
const evalFallback = evaluateFit(fitScope, outOfScopeHoldout, {
  modelType: 'mean',
  onOutOfScope: 'fallback',
  fallbackModel: { type: 'constant', point: 300, value: 300, interval: { level: 0.95, lower: 300, upper: 300 } },
});
ok(evalFallback.sampleCount === 2, '显式 fallback 后越界样本计入');
ok(evalFallback.outOfScopeCount === 0, 'fallback 不计为越界');

// ---------- 12. 评估失败路径 ----------
console.log('[test-calibration-fit] 评估失败路径');
const evalEmpty = evaluateFit(fit5, []);
ok(evalEmpty.ok === false && codes(evalEmpty).includes(FIT_ERROR_CODES.EVAL_EMPTY_HOLDOUT), '空留出集拒绝评估');
const evalUnknownGroup = evaluateFit(fit5, [obs({ equipmentId: 'EQ-UNKNOWN', durationSeconds: 30 })]);
ok(evalUnknownGroup.ok === false, '未拟合分组不参与评估');
ok(codes(evalUnknownGroup).includes(FIT_ERROR_CODES.EVAL_NO_MATCHED_SAMPLES), '无匹配样本错误码明确');
ok(evalUnknownGroup.unmatchedCount === 1, '未匹配样本被计数(不静默丢弃)');
const evalInsufficient = evaluateFit(thin, withDurations([30, 40]));
ok(evalInsufficient.ok === false, '样本不足分组不产出评估结论');
ok(
  evalInsufficient.unmatched[0].reason === 'INSUFFICIENT_SAMPLES',
  '未匹配原因指明样本不足',
);
const evalBadModel = evaluateFit(fit5, withDurations([30]), { modelType: 'weibull' });
ok(evalBadModel.ok === false && codes(evalBadModel).includes(FIT_ERROR_CODES.EVAL_MODEL_INVALID), '未知模型类型拒绝评估');

// ---------- 13. 验收判定 ----------
console.log('[test-calibration-fit] 验收判定(04 6.4)');
const acceptPass = evaluateAcceptance({
  baselineWape: 0.3,
  candidateWape: 0.18,
  coverage95: 0.94,
  sampleCount: 120,
});
ok(acceptPass.verdict === 'PASS', 'WAPE 改善 40% 且覆盖率 94% 判定通过');
ok(near(acceptPass.improvement, 0.4), '改善幅度手算 40%');
const acceptFail = evaluateAcceptance({ baselineWape: 0.3, candidateWape: 0.28, coverage95: 0.94, sampleCount: 120 });
ok(acceptFail.verdict === 'FAIL', 'WAPE 只改善 6.7% 判定不通过');
const acceptCoverage = evaluateAcceptance({ baselineWape: 0.3, candidateWape: 0.2, coverage95: 0.85, sampleCount: 120 });
ok(acceptCoverage.verdict === 'FAIL', '覆盖率 85% 判定不通过');
ok(acceptCoverage.checks.coverageInRange === false, '覆盖率检查项为 false');
const acceptThin = evaluateAcceptance({ baselineWape: 0.3, candidateWape: 0.1, coverage95: 0.94, sampleCount: 5 });
ok(acceptThin.verdict === 'INSUFFICIENT_SAMPLES', '样本不足只报无法验证,不给通过');
ok(acceptThin.improvement === null, '样本不足不编造改善幅度');

// ---------- 14. 参数集:版本 / 来源 / 发布 ----------
console.log('[test-calibration-fit] 参数集版本与发布');
const createdAt = '2026-12-04T09:00:00+08:00';
const created = createParameterSet({
  fit: fitMulti,
  datasetId: 'CAL-TEMPER-2026-12',
  modelVersion: 'model-1.0',
  createdAt,
});
ok(created.ok === true, '由拟合结果创建参数集', JSON.stringify(created.errors));
ok(/^params-2026-12-04-v1$/.test(created.parameterSet.parameterVersion), '版本号按日期自动生成', created.parameterSet.parameterVersion);
ok(created.parameterSet.status === PARAMETER_STATUS.DRAFT, '新建参数集为 DRAFT');
ok(created.parameterSet.parameters.length === 2, '每个已拟合分组导出一个参数条目');
ok(
  created.parameterSet.parameters.every(
    (p) => p.source === PARAMETER_SOURCES.FITTED && p.evidence.sampleCount === 5 && p.evidence.fitVersion === FIT_VERSION,
  ),
  '参数条目带 FITTED 来源与样本量证据',
);
ok(
  created.parameterSet.parameters.every(
    (p) => p.applicability && (p.applicability.equipmentId === 'EQ-A' || p.applicability.equipmentId === 'EQ-B'),
  ),
  '每条参数都带适用范围',
);
ok(validateParameterSet(created.parameterSet).ok === true, '创建结果通过校验');
ok(created.parameterSet.schemaVersion === '1.0', '参数集声明 schema 版本');

const published = publishParameterSet(created.parameterSet, { now: '2026-12-04T10:00:00+08:00', publishedBy: 'qa' });
ok(published.ok === true, 'DRAFT 可发布为 PUBLISHED');
ok(published.parameterSet.status === PARAMETER_STATUS.PUBLISHED, '发布后状态为 PUBLISHED');
ok(published.parameterSet.publishedAt === '2026-12-04T10:00:00+08:00', '记录发布时间');
ok(created.parameterSet.status === PARAMETER_STATUS.DRAFT, '发布不修改原对象(版本不可原地变更)');
const republish = publishParameterSet(published.parameterSet, { now: '2026-12-04T11:00:00+08:00' });
ok(republish.ok === false && codes(republish).includes(PARAMETER_ERROR_CODES.INVALID_TRANSITION), '已发布版本不可重发');
const retirePublish = publishParameterSet(
  { ...created.parameterSet, status: PARAMETER_STATUS.RETIRED },
  { now: '2026-12-04T11:00:00+08:00' },
);
ok(codes(retirePublish).includes(PARAMETER_ERROR_CODES.INVALID_TRANSITION), '已退役版本不可发布');

// DEMO 参数不得发布
const demoSet = createParameterSet({
  datasetId: 'CAL-DEMO',
  modelVersion: 'model-1.0',
  createdAt,
  parameters: [
    {
      parameterId: 'OD:DEMO',
      kind: 'operationDuration',
      source: PARAMETER_SOURCES.DEMO,
      values: { seconds: 12 },
      applicability: { equipmentId: 'EQ-DEMO', operationId: 'OP-DEMO' },
      evidence: { demo: true },
    },
  ],
});
ok(demoSet.ok === true, 'DEMO 参数集可以创建(用于演示)');
const demoPublish = publishParameterSet(demoSet.parameterSet, { now: '2026-12-04T10:00:00+08:00' });
ok(demoPublish.ok === false, 'DEMO 参数集禁止发布');
ok(
  codes(demoPublish).includes(PARAMETER_ERROR_CODES.DEMO_NOT_PUBLISHABLE),
  '给出演示值不可发布的明确错误码',
);

// 校验负例
const missingEvidence = validateParameterSet({
  ...created.parameterSet,
  parameters: [
    {
      parameterId: 'OD:BAD',
      kind: 'operationDuration',
      source: PARAMETER_SOURCES.FITTED,
      modelType: 'mean',
      values: { seconds: 10 },
      applicability: { equipmentId: 'EQ-A' },
      evidence: { fitVersion: FIT_VERSION },
    },
  ],
});
ok(
  missingEvidence.ok === false && missingEvidence.errors.some((e) => e.code === PARAMETER_ERROR_CODES.EVIDENCE_MISSING),
  'FITTED 缺样本量被拒',
);
const dupKey = validateParameterSet({
  ...created.parameterSet,
  parameters: [created.parameterSet.parameters[0], { ...created.parameterSet.parameters[0] }],
});
ok(
  dupKey.ok === false && dupKey.errors.some((e) => e.code === PARAMETER_ERROR_CODES.KEY_DUPLICATE),
  '重复参数 ID 被拒',
);
const noAppParam = validateParameterSet({
  ...created.parameterSet,
  parameters: [{ ...created.parameterSet.parameters[0], applicability: undefined }],
});
ok(
  noAppParam.ok === false && noAppParam.errors.some((e) => e.code === PARAMETER_ERROR_CODES.APPLICABILITY_MISSING),
  '缺适用范围被拒',
);
const badVersion = validateParameterSet({ ...created.parameterSet, parameterVersion: 'bad version!' });
ok(
  badVersion.ok === false && badVersion.errors.some((e) => e.code === PARAMETER_ERROR_CODES.VERSION_INVALID),
  '非法版本号被拒',
);
const emptyParams = createParameterSet({ datasetId: 'CAL-EMPTY', modelVersion: 'model-1.0', createdAt, parameters: [] });
ok(emptyParams.ok === false, '空参数集不可创建');
const thinFitSet = createParameterSet({ fit: thin, datasetId: 'CAL-THIN', modelVersion: 'model-1.0', createdAt });
ok(thinFitSet.ok === false, '样本不足的拟合结果不能生成参数集');

// 仿真侧取参数
const resolved = resolveParameter(published.parameterSet, { equipmentId: 'EQ-A', operationId: 'OP-TEMPER' });
ok(resolved.ok === true && resolved.parameter.kind === 'operationDuration', '已发布参数集可被仿真命中');
const resolveDraft = resolveParameter(created.parameterSet, { equipmentId: 'EQ-A', operationId: 'OP-TEMPER' });
ok(resolveDraft.ok === false && resolveDraft.code === 'PARAM_NOT_PUBLISHED', '仿真不加载未发布参数');
const resolveMissing = resolveParameter(published.parameterSet, { equipmentId: 'EQ-NONE', operationId: 'OP-NONE' });
ok(resolveMissing.ok === false && resolveMissing.code === 'PARAM_NOT_FOUND', '未命中参数显式失败(禁止静默外推)');
const resolveOutScope = resolveParameter(published.parameterSet, {
  equipmentId: 'EQ-A',
  operationId: 'OP-TEMPER',
  thicknessMm: 99,
});
ok(resolveOutScope.ok === false && resolveOutScope.code === 'CALIBRATION_OUT_OF_SCOPE', '取参数时厚度越界被拒');

console.log(`\n[test-calibration-fit] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
