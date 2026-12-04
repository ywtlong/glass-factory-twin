// DT-304 校准观测清洗守卫
import { EXCLUSION_REASONS, cleanObservations } from '../src/calibration/clean.js';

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

console.log(`\n[test-calibration-clean] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
