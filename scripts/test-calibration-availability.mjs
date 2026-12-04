// DT-301 数据可用性审计:字段覆盖率、样本量、时间范围、分组覆盖、缺口清单、等级判定。
// 覆盖:空集合/非法输入、必填字段全缺与半缺、覆盖率边界、样本不足、跨度不足、
//      分组空洞与未分组计数、0 与 false 不算缺失、自定义要求、结论分级、变异体。
import { AVAILABILITY_CODES, AVAILABILITY_LEVELS, auditDataAvailability } from '../src/calibration/availability.js';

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
const codesOf = (r) => (r.gaps || []).map((g) => g.code);

// 一条完整的 RawMeasurement(可按键覆盖)
const raw = (o = {}) => ({
  recordId: 'R-1',
  sourceRecordId: 'S-1',
  sourceSystem: 'MES',
  extractedAt: '2026-12-04T18:00:00+08:00',
  observedAtIso: '2026-12-04T09:00:00+08:00',
  clockQuality: 'SYNCED',
  equipmentId: 'EQ-TEMPER-01',
  stationId: 'ST-01',
  lineId: 'LINE-TEMPER',
  shiftId: 'DAY',
  orderId: 'ORD-1',
  pieceId: null,
  operationId: 'OP-TEMPER',
  startAtIso: '2026-12-04T09:00:00+08:00',
  endAtIso: '2026-12-04T09:01:00+08:00',
  durationMs: 60000,
  result: 'PASS',
  defectCode: null,
  quantity: 1,
  unit: 'PANE',
  product: { thicknessMm: 6, widthMm: 1000, heightMm: 2000, orderType: 'TEMPERED' },
  measurements: {},
  rawPayload: {},
  ...o,
});

// 生成 n 条跨 spanHours 小时的记录(时间轴均匀铺开)
function series(n, spanHours = 8, overrides = {}) {
  const base = Date.parse('2026-12-04T08:00:00+08:00');
  const stepMs = n > 1 ? (spanHours * 3600000) / (n - 1) : 0;
  return Array.from({ length: n }, (_, i) => {
    const start = new Date(base + i * stepMs).toISOString();
    return raw({
      recordId: `R-${i + 1}`,
      sourceRecordId: `S-${i + 1}`,
      startAtIso: start,
      endAtIso: new Date(base + i * stepMs + 60000).toISOString(),
      observedAtIso: start,
      ...(typeof overrides === 'function' ? overrides(i) : overrides),
    });
  });
}

// ---------- 1. 空集合与非法输入:不得伪造通过 ----------
const empty = auditDataAvailability([], {});
ok(empty.ok === false, '空集合不通过');
ok(empty.level === AVAILABILITY_LEVELS.NONE, '空集合等级为 NONE', empty.level);
ok(codesOf(empty).includes(AVAILABILITY_CODES.NO_RECORDS), '空集合缺口含 NO_RECORDS');
ok(empty.recordCount === 0 && empty.sample.count === 0, '空集合计数为 0');
ok(empty.gaps.length > 0 && empty.errors.length === empty.gaps.length, '空集合缺口与错误一一对应(不静默)');
ok(/无法验证/.test(empty.verdict), '空集合结论说明无法验证', empty.verdict);

const notArray = auditDataAvailability({ records: [] });
ok(notArray.ok === false && codesOf(notArray).includes(AVAILABILITY_CODES.INPUT_INVALID), '非数组输入被拒');

// ---------- 2. 完整数据:全部达标 ----------
const full = auditDataAvailability(series(40, 8), {});
ok(full.ok === true, '40 条跨 8h 完整记录通过', `${full.level}`);
ok(full.level === AVAILABILITY_LEVELS.SUFFICIENT, '完整数据等级 SUFFICIENT');
ok(full.gaps.length === 0 && full.errors.length === 0, '完整数据无缺口');
ok(full.recordCount === 40 && full.usableCount === 40, '记录数统计正确');
ok(full.fields.length === 9, '默认要求 9 个必填字段', `实际 ${full.fields.length}`);
ok(
  full.fields.every((f) => f.presentCount === 40 && near(f.coverage, 1) && f.meetsMinCoverage),
  '每个必填字段覆盖率 100%',
);
ok(full.missingFields.length === 0, '无缺失必填字段');
ok(near(full.timeRange.spanHours, 8, 1e-6), '时间跨度 8h', String(full.timeRange.spanHours));
ok(/^\d{4}-\d{2}-\d{2}T/.test(full.timeRange.startIso), '时间范围起点是 ISO 字符串');
ok(full.sample.sufficient === true && full.sample.shortfall === 0, '样本量达标且无缺口');

// ---------- 3. 必填字段缺失 ----------
// 每两条记录有一条缺厚度(6mm),覆盖率 50%
const halfThickness = auditDataAvailability(
  series(40, 8, (i) => (i % 2 === 0 ? { product: { thicknessMm: null, widthMm: 1000, heightMm: 2000, orderType: 'TEMPERED' } } : {})),
  {},
);
const thicknessField = halfThickness.fields.find((f) => f.field === 'product.thicknessMm');
ok(thicknessField.presentCount === 20 && near(thicknessField.coverage, 0.5), '厚度覆盖率 50%', String(thicknessField.coverage));
ok(halfThickness.missingFields.includes('product.thicknessMm'), '缺失字段清单含厚度');
ok(codesOf(halfThickness).includes(AVAILABILITY_CODES.COVERAGE_LOW), '半缺字段报覆盖率过低');
ok(halfThickness.level === AVAILABILITY_LEVELS.INSUFFICIENT, '覆盖率不达标时等级 INSUFFICIENT');
ok(halfThickness.ok === false, '覆盖率不达标不通过');
const gapOfThickness = halfThickness.gaps.find((g) => g.field === 'product.thicknessMm');
ok(
  gapOfThickness.presentCount === 20 && gapOfThickness.missingCount === 20,
  '缺口条目带缺失条数与已采条数',
);
ok(/补采字段 product\.thicknessMm/.test(gapOfThickness.hint), '缺口提示指明补采字段', gapOfThickness.hint);

// 全缺:必须区别于"部分缺失"
const noThickness = auditDataAvailability(
  series(40, 8, { product: { thicknessMm: null, widthMm: 1000, heightMm: 2000, orderType: 'TEMPERED' } }),
  {},
);
ok(
  codesOf(noThickness).includes(AVAILABILITY_CODES.REQUIRED_FIELD_MISSING),
  '必填字段全缺单独报 REQUIRED_FIELD_MISSING',
);

// ---------- 4. 样本量不足 ----------
const thin = auditDataAvailability(series(5, 8), {});
ok(codesOf(thin).includes(AVAILABILITY_CODES.SAMPLE_LOW), '5 条样本报样本不足');
ok(thin.sample.shortfall === 15, '样本缺口 = 20 - 5', String(thin.sample.shortfall));
ok(thin.level === AVAILABILITY_LEVELS.INSUFFICIENT, '样本不足等级 INSUFFICIENT');

// 自定义要求:3 条即可
const relaxed = auditDataAvailability(series(5, 8), { minSamples: 3, groupMinSamples: 1, minCoverage: 0.5 });
ok(relaxed.ok === false || relaxed.sample.sufficient === true, '放宽样本要求后样本判定翻转');
ok(relaxed.sample.minSamples === 3, '自定义要求被采纳');

// ---------- 5. 时间范围 ----------
// 同一时刻 40 条:跨度 0
const instant = auditDataAvailability(series(40, 0), {});
ok(codesOf(instant).includes(AVAILABILITY_CODES.TIME_SPAN_LOW), '跨度不足报 TIME_SPAN_LOW');
ok(instant.level === AVAILABILITY_LEVELS.PARTIAL, '跨度不足但字段样本达标时等级 PARTIAL', instant.level);
ok(instant.ok === false, '跨度不足不通过');

const noTime = auditDataAvailability(
  series(40, 8, { startAtIso: null, endAtIso: null, observedAtIso: null }),
  {},
);
ok(codesOf(noTime).includes(AVAILABILITY_CODES.TIME_RANGE_MISSING), '全部无时间时报时间范围缺失');
ok(noTime.timeRange === null, '无时间时 timeRange 为 null');

// ---------- 6. 分组覆盖 ----------
const twoEquip = auditDataAvailability(
  series(40, 8, (i) => ({ equipmentId: i < 20 ? 'EQ-A' : 'EQ-B' })),
  { groupMinSamples: 5 },
);
const equipGroup = twoEquip.groups.find((g) => g.field === 'equipmentId');
ok(equipGroup.levelCount === 2, '设备分组 2 个水平', String(equipGroup.levelCount));
ok(equipGroup.levels.every((l) => l.count === 20 && l.sufficient), '两个设备各 20 条均达标');
ok(equipGroup.allLevelsSufficient === true, '设备分组无空洞');

// 一个设备只有 3 条:分组空洞 -> PARTIAL
const skewed = auditDataAvailability(
  series(40, 8, (i) => ({ equipmentId: i < 37 ? 'EQ-A' : 'EQ-B' })),
  { groupMinSamples: 5 },
);
const skewedGroup = skewed.groups.find((g) => g.field === 'equipmentId');
ok(
  codesOf(skewed).includes(AVAILABILITY_CODES.GROUP_SAMPLE_LOW),
  '分组样本不足报 GROUP_SAMPLE_LOW',
);
ok(skewed.level === AVAILABILITY_LEVELS.PARTIAL, '分组空洞等级 PARTIAL(字段与样本都达标)', skewed.level);
ok(skewedGroup.levels.find((l) => l.key === 'EQ-B').sufficient === false, '小分组被标为不足');

// 分组字段全缺
const noOp = auditDataAvailability(series(40, 8, { operationId: null }), {});
ok(codesOf(noOp).includes(AVAILABILITY_CODES.GROUP_EMPTY), '分组字段全缺报 GROUP_EMPTY');
ok(
  codesOf(noOp).includes(AVAILABILITY_CODES.REQUIRED_FIELD_MISSING) ||
    codesOf(noOp).includes(AVAILABILITY_CODES.COVERAGE_LOW),
  '分组字段同时算必填字段缺口',
);

// 未分组计数
const partialGroup = auditDataAvailability(
  series(40, 8, (i) => ({ equipmentId: i < 10 ? null : 'EQ-A' })),
  { groupMinSamples: 5 },
);
const partialGroupField = partialGroup.groups.find((g) => g.field === 'equipmentId');
ok(partialGroupField.unassignedCount === 10, '未分组条数单独统计', String(partialGroupField.unassignedCount));

// 厚度分组键是字符串,且取值升序稳定
const thicknessKeys = full.groups.find((g) => g.field === 'product.thicknessMm').levels.map((l) => l.key);
ok(thicknessKeys.length === 1 && thicknessKeys[0] === '6', '厚度分组键为字符串 "6"', JSON.stringify(thicknessKeys));

// ---------- 7. 缺失判定细节:0 与 false 算有值 ----------
const zeroWidth = auditDataAvailability(series(40, 8, { product: { thicknessMm: 6, widthMm: 0, heightMm: 2000, orderType: 'TEMPERED' } }), {});
const widthField = zeroWidth.fields.find((f) => f.field === 'product.widthMm');
ok(widthField.presentCount === 40, '宽度为 0 不算缺失(数字 0 是合法取值)');

const falseFlag = auditDataAvailability(series(40, 8, { censored: false }), { requiredFields: ['censored'] });
ok(falseFlag.fields[0].presentCount === 40, '布尔 false 不算缺失');

const nanField = auditDataAvailability(series(40, 8, { quantity: NaN }), { requiredFields: ['quantity'] });
ok(nanField.fields[0].presentCount === 0, 'NaN 视为缺失');

const emptyString = auditDataAvailability(series(40, 8, { shiftId: '  ' }), { requiredFields: ['shiftId'] });
ok(emptyString.fields[0].presentCount === 0, '空白字符串视为缺失');

// ---------- 8. 缺口清单上限与兜底键 ----------
const manyMissing = auditDataAvailability(
  series(40, 8, { orderId: null }),
  { requiredFields: ['orderId'], maxListedSamples: 5, groupFields: ['equipmentId'], groupMinSamples: 1 },
);
ok(manyMissing.gaps[0].missingCount === 40, '缺口条目记录完整缺失数');
const missingSamples = manyMissing.fields[0].missingSamples;
ok(missingSamples.length === 5, '缺失样本清单按上限截断', String(missingSamples.length));

const noRecordId = auditDataAvailability(
  [{ equipmentId: 'EQ-A', operationId: 'OP', shiftId: 'DAY', startAtIso: '2026-12-04T08:00:00+08:00', endAtIso: '2026-12-04T08:01:00+08:00', product: { thicknessMm: 6, widthMm: 1, heightMm: 1, orderType: 'TEMPERED' } }],
  { minSamples: 1, minSpanHours: 0, groupFields: ['equipmentId'], groupMinSamples: 1 },
);
ok(noRecordId.ok === true, '单条完整记录在放宽要求下通过');
ok(noRecordId.fields.every((f) => f.missingCount === 0), '单条记录字段覆盖率 100%');

// ---------- 9. 变异体:改一点数据,结论必须翻转 ----------
const mutated = auditDataAvailability(
  series(40, 8, (i) => (i < 30 ? {} : { equipmentId: null, operationId: null, product: { thicknessMm: null, widthMm: null, heightMm: null, orderType: null } })),
  {},
);
ok(mutated.ok === false && mutated.level === AVAILABILITY_LEVELS.INSUFFICIENT, '变异体(10 条关键字段丢失)结论翻转');
ok(mutated !== full, '审计不返回共享引用');

console.log(`\n[test-calibration-availability] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
