// DT-304 校准观测清洗守卫
import { EXCLUSION_REASONS, cleanObservations } from '../src/calibration/clean.js';
import { validateOperationObservations } from '../src/calibration/schema.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const base = (o = {}) => ({
  recordId: 'R1',
  sourceSystem: 'MES',
  sourceRecordId: 'S1',
  equipmentId: 'EQ1',
  operationId: 'OP1',
  startAtIso: '2026-12-04T08:00:00+08:00',
  endAtIso: '2026-12-04T08:01:00+08:00',
  clockQuality: 'SYNCED',
  shiftId: 'DAY',
  quantity: 1,
  unit: 'PANE',
  result: 'PASS',
  product: { thicknessMm: 6, widthMm: 1000, heightMm: 2000, orderType: '钢化' },
  ...o,
});

console.log('[test-calibration-clean] 合法样本');
const good = cleanObservations([base()]);
ok(good.observations.length === 1, '一条输入产出一条观测');
ok(good.observations[0].included === true, '合法样本 included');
ok(good.observations[0].durationSeconds === 60, '时长 60s');
ok(good.report.includedCount === 1 && good.report.excludedCount === 0, '计数正确');
ok(good.report.exclusionSum === 0, '排除计数合计 0');
ok(good.report.unaccountedRecordIds.length === 0, '无未归因记录');
ok(good.report.cleaningRulesVersion === 'clean-v1', '规则版本固定');

console.log('[test-calibration-clean] 时间与时钟');
const badEnd = cleanObservations([base({ endAtIso: '2026-12-04T07:59:00+08:00' })]);
ok(badEnd.observations[0].exclusionReason === EXCLUSION_REASONS.TIME_END_NOT_AFTER_START, '结束早于开始被排除');
ok(badEnd.report.exclusionCounts.TIME_END_NOT_AFTER_START === 1, '排除原因计数');
const noEnd = cleanObservations([base({ endAtIso: null })]);
ok(noEnd.observations[0].censored === true, '无结束标记 censored');
ok(noEnd.observations[0].exclusionReason === EXCLUSION_REASONS.CENSORED_NO_END, 'censored 原因正确');
const unsynced = cleanObservations([base({ clockQuality: 'UNSYNCED' })]);
ok(unsynced.observations[0].included === false, '未同步时钟默认排除');
ok(unsynced.observations[0].exclusionReason === EXCLUSION_REASONS.CLOCK_UNSYNCED, '未同步原因正确');
const unsyncedAllowed = cleanObservations([base({ clockQuality: 'UNSYNCED' })], { includeUnsyncedClock: true });
ok(unsyncedAllowed.observations[0].included === true, '显式允许后可纳入未同步时钟');

console.log('[test-calibration-clean] 时长边界');
const short = cleanObservations([base({ endAtIso: '2026-12-04T08:00:00.500+08:00' })]);
ok(short.observations[0].exclusionReason === EXCLUSION_REASONS.DURATION_TOO_SHORT, '低于 minDuration 被排除');
const long = cleanObservations([base({ endAtIso: '2026-12-04T13:00:00+08:00' })]);
ok(long.observations[0].exclusionReason === EXCLUSION_REASONS.DURATION_TOO_LONG, '超过 maxDuration 被排除');
const pureZero = cleanObservations([base({ interruptionSeconds: 60 })]);
ok(pureZero.observations[0].exclusionReason === EXCLUSION_REASONS.PURE_DURATION_NON_POSITIVE, '中断吃满时长被排除');

console.log('[test-calibration-clean] 中断拆分');
const split = cleanObservations([base({
  endAtIso: '2026-12-04T08:20:00+08:00',
  interruptionSeconds: 700,
  interruptionStartIso: '2026-12-04T08:05:00+08:00',
})]);
ok(split.observations.length === 2, '长中断拆为两段');
ok(split.report.splitCount === 1, '拆分计数 1');
ok(split.observations[0].segmentIndex === 1 && split.observations[1].segmentIndex === 2, '段序号正确');
ok(split.observations[0].durationSeconds === 300 && split.observations[1].durationSeconds === 200, '两段时长正确');
ok(split.report.interruptionSecondsTotal === 700, '中断总时长记录');

console.log('[test-calibration-clean] 返工与重复测量');
const rework = cleanObservations([base({ recordId: 'R1' }), base({ recordId: 'R2', reworkOf: 'R1' })]);
ok(rework.report.reworkCount === 1, '返工计数 1');
ok(rework.report.reworkLinkedCount === 1, '返工关联成功');
ok(rework.observations[1].reworkOfObservationId === 'OBS:R1', '返工指向原观测');
const dup = cleanObservations([
  base({ recordId: 'R1', pieceId: 'P1' }),
  base({ recordId: 'R2', pieceId: 'P1', startAtIso: '2026-12-04T08:02:00+08:00', endAtIso: '2026-12-04T08:03:00+08:00' }),
]);
ok(dup.report.includedCount === 1, '同片重复只保留一条');
ok(dup.report.exclusionCounts.DUPLICATE_PIECE_MEASUREMENT === 1, '重复测量原因计数');

console.log('[test-calibration-clean] 非法输入与归因闭合');
const invalid = cleanObservations([null, 'x', { recordId: 'R9' }]);
ok(invalid.report.excludedCount === 3, '三条非法/缺时间记录全部排除');
ok(invalid.report.unaccountedRecordIds.length === 0, '每条原始记录都有 disposition');
ok(invalid.report.exclusionSum === 3, '排除计数与记录数闭合');
ok(invalid.report.quality.invalidRaw === 2, '非对象原始记录计入 invalidRaw');

// ---------- 以下补充:时间推导 / 时区授权 / 演示压缩 / 换型 / 质检 / 规则开关 / 与 schema 对账 ----------
console.log('[test-calibration-clean] 时间推导与时区');
const derivedEnd = cleanObservations([base({ endAtIso: null, durationMs: 45000 })]);
ok(derivedEnd.observations[0].included === true, '缺结束但有 durationMs 时按开始+时长推导并纳入');
ok(derivedEnd.observations[0].durationSeconds === 45, '推导后时长为 45s');
ok(
  derivedEnd.report.warnings.some((w) => w.code === 'END_DERIVED'),
  '结束时间推导必须留痕(END_DERIVED)',
);
const naiveTime = cleanObservations([base({ startAtIso: '2026-12-04T08:00:00' })]);
ok(
  naiveTime.observations[0].exclusionReason === EXCLUSION_REASONS.TIME_NO_TIMEZONE,
  '无时区时间默认排除,不猜时区',
);
const assumedTz = cleanObservations([base({ startAtIso: '2026-12-04T08:00:00' })], {
  assumeTimezoneOffsetMinutes: 480,
});
ok(assumedTz.observations[0].included === true, '显式授权假设时区后可纳入');
ok(assumedTz.observations[0].startAtIso === '2026-12-04T08:00:00+08:00', '假设时区后输出带偏移');
ok(
  assumedTz.report.warnings.some((w) => w.code === 'TIMEZONE_ASSUMED'),
  '假设时区必须留痕(TIMEZONE_ASSUMED)',
);
const garbageTime = cleanObservations([base({ startAtIso: '不是时间' })]);
ok(garbageTime.observations[0].exclusionReason === EXCLUSION_REASONS.TIME_INVALID, '非法时间字符串被排除');

console.log('[test-calibration-clean] 演示压缩时间');
const demoSource = cleanObservations([base({ sourceSystem: 'DEMO' })]);
ok(
  demoSource.observations[0].exclusionReason === EXCLUSION_REASONS.DEMO_COMPRESSED_TIME,
  '演示来源不得混入真实工时',
);
const compressed = cleanObservations([base({ timeScale: 0.05 })]);
ok(
  compressed.observations[0].exclusionReason === EXCLUSION_REASONS.DEMO_COMPRESSED_TIME,
  'timeScale != 1 视为压缩时间并排除',
);
ok(compressed.report.quality.demoCompressed === 1, '报告统计演示压缩记录数');

console.log('[test-calibration-clean] 换型与净时长');
const setup = cleanObservations([
  base({ endAtIso: '2026-12-04T08:10:00+08:00', setupSeconds: 300 }),
]);
ok(setup.observations[0].setupSeconds === 300, '换型时长独立记录在观测上');
ok(setup.observations[0].durationSeconds === 600, '换型不改变总时长(由拟合侧扣除)');
ok(setup.report.changeoverCount === 1, '报告统计换型次数');
ok(setup.report.changeoverSecondsTotal === 300, '报告统计换型总时长');
const eatAll = cleanObservations([base({ interruptionSeconds: 40, setupSeconds: 30 })]);
ok(
  eatAll.observations[0].exclusionReason === EXCLUSION_REASONS.PURE_DURATION_NON_POSITIVE,
  '中断+换型超过总时长被排除(不做静默钳制)',
);
const noSplitPoint = cleanObservations([
  base({ endAtIso: '2026-12-04T09:00:00+08:00', interruptionSeconds: 900 }),
]);
ok(noSplitPoint.report.splitCount === 0, '缺 interruptionStartIso 时不拆分');
ok(noSplitPoint.report.interruptions[0].split === false, '无法拆分的中断单独记录');
ok(
  noSplitPoint.report.warnings.some((w) => w.code === 'INTERRUPTION_NOT_SPLIT'),
  '无法拆分必须告警',
);

console.log('[test-calibration-clean] 质检与规则开关');
const failNoCode = cleanObservations([base({ result: 'FAIL' })]);
ok(
  failNoCode.observations[0].exclusionReason === EXCLUSION_REASONS.DEFECT_CODE_MISSING,
  'FAIL 无缺陷码被排除(不可归因)',
);
const failOk = cleanObservations([base({ result: 'FAIL', defectCode: 'BUBBLE' })]);
ok(failOk.observations[0].included === true, 'FAIL 带缺陷码仍纳入(不良品也是真实工时)');
ok(failOk.observations[0].qualityPass === false, 'FAIL 映射为 qualityPass=false');
ok(cleanObservations([base({ result: 'UNKNOWN' })]).observations[0].qualityPass === null, 'UNKNOWN 映射为 null');
const strictUnknown = cleanObservations([base({ result: 'UNKNOWN' })], { includeUnknownResult: false });
ok(
  strictUnknown.observations[0].exclusionReason === EXCLUSION_REASONS.RESULT_UNKNOWN,
  '规则可剔除结果未知样本',
);
const unknownClock = cleanObservations([base({ clockQuality: 'UNKNOWN' })]);
ok(unknownClock.observations[0].exclusionReason === EXCLUSION_REASONS.CLOCK_UNKNOWN, '时钟质量未知默认排除');
const orphanRework = cleanObservations([base({ reworkOf: 'S-缺失' })]);
ok(
  orphanRework.report.warnings.some((w) => w.code === 'REWORK_TARGET_MISSING'),
  '返工目标缺失必须告警',
);
ok(orphanRework.observations[0].reworkOfObservationId === null, '关联失败保持 null,不伪造');
const noRework = cleanObservations([base(), base({ recordId: 'R2', reworkOf: 'R1' })], { excludeRework: true });
ok(noRework.report.exclusionCounts.REWORK === 1, '规则可整体剔除返工样本');
const keepDup = cleanObservations(
  [
    base({ recordId: 'R1', pieceId: 'P9' }),
    base({ recordId: 'R2', pieceId: 'P9', startAtIso: '2026-12-04T08:02:00+08:00', endAtIso: '2026-12-04T08:03:00+08:00' }),
  ],
  { keepDuplicateMeasurements: true },
);
ok(keepDup.report.includedCount === 2, '规则允许时保留重复测量');

console.log('[test-calibration-clean] 规则版本与可复现');
const customRules = cleanObservations([base()], { rulesVersion: 'clean-v9' });
ok(customRules.observations[0].cleaningRulesVersion === 'clean-v9', '自定义规则版本写入观测');
ok(customRules.report.cleaningRulesVersion === 'clean-v9', '自定义规则版本写入报告');
ok(
  cleanObservations([base()], { minDurationSeconds: 'x' }).report.rulesApplied.minDurationSeconds === 1,
  '非法规则值回退默认而不是 NaN',
);
ok(cleanObservations([]).observations.length === 0, '空输入安全返回');
ok(cleanObservations([base()]).observations[0].durationSeconds === 60, '同输入同规则结果可复现');

console.log('[test-calibration-clean] 清洗产物与 schema 对账');
// 用满足 RawMeasurement 全部必填字段的记录,验证清洗产物能直接进 OperationObservation 校验
const full = (o = {}) =>
  base({
    extractedAt: '2026-12-04T09:00:00+08:00',
    observedAtIso: '2026-12-04T08:01:00+08:00',
    stationId: 'ST1',
    lineId: 'TEMPERING',
    orderId: 'PO1',
    kitId: null,
    batchId: 'B1',
    product: { thicknessMm: 6, widthMm: 1000, heightMm: 2000, orderType: 'TEMPERED' },
    measurements: {},
    rawPayload: {},
    ...o,
  });
const mixed = cleanObservations([
  full({ recordId: 'R1', pieceId: 'G1' }),
  full({ recordId: 'R2', pieceId: 'G2', endAtIso: '2026-12-04T07:00:00+08:00' }),
  full({ recordId: 'R3', pieceId: 'G3', endAtIso: null, durationMs: null }),
  full({ recordId: 'R4', pieceId: 'G4', clockQuality: 'UNSYNCED' }),
]);
const schemaCheck = validateOperationObservations(mixed.observations);
ok(schemaCheck.ok === true, `清洗产物通过 OperationObservation 校验,实际 ${JSON.stringify(schemaCheck.errors)}`);
ok(
  mixed.observations.filter((x) => !x.included).every((x) => typeof x.exclusionReason === 'string'),
  '排除观测都带 exclusionReason',
);
ok(
  Object.keys(mixed.report.recordDisposition).length === mixed.report.rawRecordCount,
  '每条原始记录都有处置记录(禁止静默丢弃)',
);
ok(mixed.report.exclusionSum === mixed.report.excludedCount, '排除原因合计等于排除观测数');
ok(mixed.report.censoredCount === 1, 'censored 计数正确');

console.log(`\n[test-calibration-clean] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
