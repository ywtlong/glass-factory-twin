// DT-302 schema 校验器测试:纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:RawMeasurement 必填/单位/时间带时区/日历合法性/结束早于开始/缺时间线索/
// FAIL 缺缺陷码/数量单位枚举;OperationObservation 纳入与排除原因互斥、censored 约束、
// durationSeconds 与跨度一致、净时长非负;CalibrationDataset 版本、来源、计数一致性。
import {
  validateRawMeasurement,
  validateOperationObservation,
  validateCalibrationDataset,
  validateRawMeasurements,
  validateOperationObservations,
  isIsoWithTimezone,
  parseIsoMs,
  ERROR_CODES,
  CALIBRATION_SCHEMA_VERSION,
} from '../src/calibration/schema.js';

let ok = 0;
let fail = 0;
const log = [];
const errors = [];
function section(name) {
  log.push(`\n# ${name}`);
}
function assert(cond, msg) {
  if (cond) ok++;
  else {
    fail++;
    log.push(`  ✗ ${msg}`);
  }
}
const codesOf = (result) => result.errors.map((e) => e.code);
const hasCode = (result, code) => codesOf(result).includes(code);
const fieldsOf = (result) => result.errors.map((e) => e.field);

// ---------- 夹具 ----------
function raw(over = {}) {
  return {
    recordId: 'R-0001',
    sourceSystem: 'MES',
    sourceRecordId: 'MES-0001',
    extractedAt: '2026-12-04T09:00:00+08:00',
    observedAtIso: '2026-12-04T08:00:00+08:00',
    clockQuality: 'SYNCED',
    equipmentId: 'EQ-FURNACE-01',
    stationId: 'ST-FURNACE',
    lineId: 'TEMPERING',
    shiftId: 'SHIFT-A',
    orderId: 'PO-001',
    pieceId: 'GL-0001',
    kitId: null,
    batchId: 'BATCH-01',
    product: { thicknessMm: 5, widthMm: 1200, heightMm: 800, orderType: 'TEMPERED' },
    operationId: 'OP-TEMPER',
    startAtIso: '2026-12-04T08:00:00+08:00',
    endAtIso: '2026-12-04T08:01:25+08:00',
    durationMs: 85000,
    result: 'PASS',
    defectCode: null,
    quantity: 1,
    unit: 'PANE',
    measurements: { temperTemp: { value: 640, unit: 'C' } },
    rawPayload: { csvRow: 2 },
    ...over,
  };
}

function observation(over = {}) {
  return {
    observationId: 'OBS:R-0001',
    rawRecordIds: ['R-0001'],
    equipmentId: 'EQ-FURNACE-01',
    operationId: 'OP-TEMPER',
    product: { thicknessMm: 5, widthMm: 1200, heightMm: 800, orderType: 'TEMPERED' },
    shiftId: 'SHIFT-A',
    startAtIso: '2026-12-04T08:00:00+08:00',
    endAtIso: '2026-12-04T08:01:25+08:00',
    durationSeconds: 85,
    included: true,
    exclusionReason: null,
    censored: false,
    interruptionSeconds: 0,
    setupSeconds: 0,
    reworkOfObservationId: null,
    qualityPass: true,
    defectCode: null,
    cleaningRulesVersion: 'clean-v1',
    ...over,
  };
}

function dataset(over = {}) {
  return {
    datasetId: 'CAL-TEMPER-2026-12',
    schemaVersion: '1.0',
    extractedAt: '2026-12-04T09:00:00+08:00',
    sourceSystems: ['MES', 'PLC', 'MANUAL'],
    rawRecordCount: 1200,
    includedObservationCount: 980,
    excludedObservationCount: 220,
    cleaningRulesVersion: 'clean-v1',
    inputDigest: 'sha256:abc123',
    parameterSetIds: ['params-2026-12-04-v1'],
    ...over,
  };
}

// ---------- 时间工具 ----------
section('时间工具');
{
  assert(CALIBRATION_SCHEMA_VERSION === '1.0', 'schema 版本常量为 1.0');
  assert(isIsoWithTimezone('2026-12-04T08:00:00+08:00'), '带 +08:00 偏移合法');
  assert(isIsoWithTimezone('2026-12-04T00:00:00Z'), '带 Z 合法');
  assert(isIsoWithTimezone('2026-12-04T00:00:00.250Z'), '带毫秒合法');
  assert(!isIsoWithTimezone('2026-12-04T08:00:00'), '无时区不合法(04 §5.1 要求统一时区)');
  assert(!isIsoWithTimezone('2026-12-04 08:00:00+08:00'), '空格分隔不合法');
  assert(!isIsoWithTimezone('2026-02-31T08:00:00+08:00'), '2 月 31 日不合法(不做静默顺延)');
  assert(parseIsoMs('2026-12-04T08:00:00+08:00') === Date.parse('2026-12-04T00:00:00Z'), 'parseIsoMs 按绝对时刻解析');
  assert(parseIsoMs('2026-12-04T08:00:00') === null, '无时区返回 null 而不是本地时间猜测');
}

// ---------- RawMeasurement ----------
section('RawMeasurement 基本通过');
{
  const r = validateRawMeasurement(raw());
  assert(r.ok === true, `完整记录应通过,实际错误 ${JSON.stringify(r.errors)}`);
  assert(r.errors.length === 0, '通过时错误列表为空');
}

section('RawMeasurement 必填与枚举');
{
  const noEquipment = raw();
  delete noEquipment.equipmentId;
  const r1 = validateRawMeasurement(noEquipment);
  assert(hasCode(r1, ERROR_CODES.REQUIRED_MISSING), '缺 equipmentId 报 REQUIRED_MISSING');
  assert(fieldsOf(r1).includes('equipmentId'), '错误定位到 equipmentId 字段');

  const badSource = validateRawMeasurement(raw({ sourceSystem: 'ERP' }));
  assert(hasCode(badSource, ERROR_CODES.SOURCE_UNKNOWN), '未知来源系统报 SOURCE_UNKNOWN');

  const badClock = validateRawMeasurement(raw({ clockQuality: 'SYNC' }));
  assert(hasCode(badClock, ERROR_CODES.ENUM_INVALID), '非法时钟质量报 ENUM_INVALID');

  const badResult = validateRawMeasurement(raw({ result: 'OK' }));
  assert(hasCode(badResult, ERROR_CODES.ENUM_INVALID), '非法结果枚举报 ENUM_INVALID');

  const badUnit = validateRawMeasurement(raw({ unit: 'EA' }));
  assert(hasCode(badUnit, ERROR_CODES.UNIT_INVALID), '非法数量单位报 UNIT_INVALID');

  const badQty = validateRawMeasurement(raw({ quantity: 1.5 }));
  assert(hasCode(badQty, ERROR_CODES.TYPE_INVALID), '非整数数量报 TYPE_INVALID');
  const zeroQty = validateRawMeasurement(raw({ quantity: 0 }));
  assert(hasCode(zeroQty, ERROR_CODES.TYPE_INVALID), '数量 0 报 TYPE_INVALID');
}

section('RawMeasurement 时间校验');
{
  const naive = validateRawMeasurement(raw({ startAtIso: '2026-12-04T08:00:00' }));
  assert(hasCode(naive, ERROR_CODES.TIME_NO_TIMEZONE), '无时区开始时间报 TIME_NO_TIMEZONE');

  const reversed = validateRawMeasurement(raw({ endAtIso: '2026-12-04T07:59:00+08:00' }));
  assert(hasCode(reversed, ERROR_CODES.TIME_ORDER_INVALID), '结束早于开始报 TIME_ORDER_INVALID');

  const same = validateRawMeasurement(raw({ endAtIso: '2026-12-04T08:00:00+08:00' }));
  assert(hasCode(same, ERROR_CODES.TIME_ORDER_INVALID), '结束等于开始同样非法(时长为 0)');

  const noTime = validateRawMeasurement(raw({ startAtIso: null, endAtIso: null, durationMs: null }));
  assert(hasCode(noTime, ERROR_CODES.TIME_MISSING), '三类时间线索全缺报 TIME_MISSING');

  const zeroDuration = validateRawMeasurement(raw({ durationMs: 0 }));
  assert(hasCode(zeroDuration, ERROR_CODES.DURATION_INVALID), 'durationMs=0 报 DURATION_INVALID');

  const negDuration = validateRawMeasurement(raw({ durationMs: -5000 }));
  assert(hasCode(negDuration, ERROR_CODES.DURATION_INVALID), '负时长报 DURATION_INVALID');

  const badCalendar = validateRawMeasurement(raw({ observedAtIso: '2026-13-01T08:00:00+08:00' }));
  assert(hasCode(badCalendar, ERROR_CODES.TIME_INVALID), '13 月报 TIME_INVALID');
}

section('RawMeasurement 产品与质检');
{
  const noThickness = raw();
  noThickness.product = { widthMm: 1200, heightMm: 800, orderType: 'TEMPERED' };
  const r1 = validateRawMeasurement(noThickness);
  assert(fieldsOf(r1).includes('product.thicknessMm'), '缺厚度定位到 product.thicknessMm');

  const badOrder = raw({ product: { thicknessMm: 5, widthMm: 1200, heightMm: 800, orderType: 'TEMP' } });
  assert(hasCode(validateRawMeasurement(badOrder), ERROR_CODES.ENUM_INVALID), '非法订单类型报 ENUM_INVALID');

  const zeroThickness = raw({ product: { thicknessMm: 0, widthMm: 1200, heightMm: 800, orderType: 'TEMPERED' } });
  assert(
    hasCode(validateRawMeasurement(zeroThickness), ERROR_CODES.UNIT_INVALID),
    '厚度 0 报 UNIT_INVALID(单位/量纲异常)',
  );

  const failNoDefect = validateRawMeasurement(raw({ result: 'FAIL', defectCode: null }));
  assert(hasCode(failNoDefect, ERROR_CODES.DEFECT_CODE_MISSING), 'FAIL 无缺陷码报 DEFECT_CODE_MISSING');

  const failWithDefect = validateRawMeasurement(raw({ result: 'FAIL', defectCode: 'BUBBLE' }));
  assert(failWithDefect.ok === true, 'FAIL 带缺陷码应通过');

  const passWithDefect = validateRawMeasurement(raw({ result: 'PASS', defectCode: 'BUBBLE' }));
  assert(hasCode(passWithDefect, ERROR_CODES.ENUM_INVALID), 'PASS 携带缺陷码报错(避免语义矛盾)');

  const badMeasure = raw({ measurements: { temperTemp: { value: 640, unit: 'CELSIUS' } } });
  assert(
    hasCode(validateRawMeasurement(badMeasure), ERROR_CODES.UNIT_INVALID),
    '测量单位不在白名单报 UNIT_INVALID',
  );

  const nullMeasure = raw({ measurements: { temperTemp: { value: null, unit: 'C' } } });
  assert(validateRawMeasurement(nullMeasure).ok === true, '测量值未知用 null 是合法的');
}

section('RawMeasurement 批量');
{
  const batch = validateRawMeasurements([raw(), raw({ recordId: 'R-0002', quantity: -1 })]);
  assert(batch.ok === false, '批量里有一条非法即为 false');
  assert(batch.errors.length > 0 && batch.errors[0].index >= 0, '批量错误带行索引');
  assert(batch.results.length === 2 && batch.results[0].ok && !batch.results[1].ok, '逐条结果可定位');
  assert(validateRawMeasurements([]).ok === true, '空数组视为通过');
}

// ---------- OperationObservation ----------
section('OperationObservation');
{
  const good = validateOperationObservation(observation());
  assert(good.ok === true, `合法观测应通过,实际 ${JSON.stringify(good.errors)}`);

  const noReason = validateOperationObservation(
    observation({ observationId: 'OBS:X', included: false, exclusionReason: null, durationSeconds: 0, startAtIso: null, endAtIso: null }),
  );
  assert(hasCode(noReason, ERROR_CODES.EXCLUSION_REASON_MISSING), '排除样本缺原因报 EXCLUSION_REASON_MISSING');

  const reasonOnIncluded = validateOperationObservation(observation({ exclusionReason: 'DURATION_TOO_SHORT' }));
  assert(
    hasCode(reasonOnIncluded, ERROR_CODES.EXCLUSION_REASON_UNEXPECTED),
    '纳入样本带排除原因报 EXCLUSION_REASON_UNEXPECTED',
  );

  const censoredIncluded = validateOperationObservation(observation({ censored: true }));
  assert(hasCode(censoredIncluded, ERROR_CODES.ENUM_INVALID), 'censored=true 却 included=true 报错');

  const spanMismatch = validateOperationObservation(observation({ durationSeconds: 200 }));
  assert(
    hasCode(spanMismatch, ERROR_CODES.DURATION_SPAN_MISMATCH),
    'durationSeconds 与起止跨度不一致报 DURATION_SPAN_MISMATCH',
  );

  const pureNegative = validateOperationObservation(observation({ interruptionSeconds: 80, setupSeconds: 10 }));
  assert(
    hasCode(pureNegative, ERROR_CODES.DURATION_INVALID),
    '中断+换型超过总时长报 DURATION_INVALID',
  );

  const noRaw = validateOperationObservation(observation({ rawRecordIds: [] }));
  assert(hasCode(noRaw, ERROR_CODES.TYPE_INVALID), '空 rawRecordIds 报错(禁止无源样本)');

  const excludedOk = validateOperationObservation(
    observation({
      observationId: 'OBS:EX1',
      included: false,
      exclusionReason: 'TIME_MISSING',
      durationSeconds: 0,
      startAtIso: null,
      endAtIso: null,
      censored: true,
      equipmentId: null,
      qualityPass: null,
    }),
  );
  assert(excludedOk.ok === true, `排除样本可缺时间/设备,实际 ${JSON.stringify(excludedOk.errors)}`);

  const badQuality = validateOperationObservation(observation({ qualityPass: 'YES' }));
  assert(hasCode(badQuality, ERROR_CODES.TYPE_INVALID), 'qualityPass 非布尔报 TYPE_INVALID');

  const batchObs = validateOperationObservations([observation(), observation({ observationId: 'OBS:2', shiftId: null })]);
  assert(batchObs.ok === false && batchObs.errors[0].index === 1, '批量观测错误定位到第 2 条');
}

// ---------- CalibrationDataset ----------
section('CalibrationDataset');
{
  const good = validateCalibrationDataset(dataset());
  assert(good.ok === true, `合法数据集应通过,实际 ${JSON.stringify(good.errors)}`);

  const noRules = dataset();
  delete noRules.cleaningRulesVersion;
  assert(hasCode(validateCalibrationDataset(noRules), ERROR_CODES.REQUIRED_MISSING), '缺清洗规则版本报 REQUIRED_MISSING');

  const badVersion = validateCalibrationDataset(dataset({ schemaVersion: '2.0' }));
  assert(hasCode(badVersion, ERROR_CODES.VERSION_UNSUPPORTED), '主版本 2.0 报 VERSION_UNSUPPORTED');

  const badVersionFormat = validateCalibrationDataset(dataset({ schemaVersion: 'v1' }));
  assert(hasCode(badVersionFormat, ERROR_CODES.TYPE_INVALID), 'schemaVersion 格式错误报 TYPE_INVALID');

  const dupSource = validateCalibrationDataset(dataset({ sourceSystems: ['MES', 'MES'] }));
  assert(hasCode(dupSource, ERROR_CODES.SOURCE_DUPLICATE), '来源重复报 SOURCE_DUPLICATE');

  const unknownSource = validateCalibrationDataset(dataset({ sourceSystems: ['MES', 'ORA'] }));
  assert(hasCode(unknownSource, ERROR_CODES.SOURCE_UNKNOWN), '未知来源报 SOURCE_UNKNOWN');

  const silentDrop = validateCalibrationDataset(
    dataset({ rawRecordCount: 100, includedObservationCount: 0, excludedObservationCount: 0 }),
  );
  assert(hasCode(silentDrop, ERROR_CODES.COUNT_INCONSISTENT), '有原始记录但样本数全 0 视为静默丢弃');

  const emptyButCounted = validateCalibrationDataset(
    dataset({ rawRecordCount: 0, includedObservationCount: 5, excludedObservationCount: 0 }),
  );
  assert(hasCode(emptyButCounted, ERROR_CODES.COUNT_INCONSISTENT), '原始记录为 0 却宣称有样本,报不一致');

  const negativeCount = validateCalibrationDataset(dataset({ excludedObservationCount: -3 }));
  assert(hasCode(negativeCount, ERROR_CODES.TYPE_INVALID), '负计数报 TYPE_INVALID');

  const noDigest = validateCalibrationDataset(dataset({ inputDigest: null }));
  assert(hasCode(noDigest, ERROR_CODES.TYPE_INVALID), 'inputDigest 为 null 报 TYPE_INVALID');

  const badExtracted = validateCalibrationDataset(dataset({ extractedAt: '2026-12-04 09:00' }));
  assert(
    hasCode(badExtracted, ERROR_CODES.TIME_NO_TIMEZONE),
    '导出时间缺时区报 TIME_NO_TIMEZONE',
  );

  const nonArrayParams = validateCalibrationDataset(dataset({ parameterSetIds: 'params-1' }));
  assert(hasCode(nonArrayParams, ERROR_CODES.TYPE_INVALID), 'parameterSetIds 非数组报 TYPE_INVALID');

  assert(validateCalibrationDataset(null).ok === false, 'null 数据集不通过且不抛异常');
  assert(validateOperationObservation(undefined).ok === false, 'undefined 观测不通过且不抛异常');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (errors.length) console.log(errors.join('\n'));
if (fail > 0) {
  console.error('FAIL');
  process.exit(1);
}
console.log('OK');
