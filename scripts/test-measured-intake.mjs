// MEASURED 现场实测采集骨架守卫：schema 有界、空集合不判通过、非法输入逐项拒绝、不许偷偷塞数据。
// 纯 Node 直跑：node scripts/test-measured-intake.mjs（退出码即权威：0 通过 / 非 0 失败）
//
// 为什么需要这个守卫（一句话）：本模块是"将来有现场数据时填表就能用"的接入口，
//   它最大的风险不是算错，而是**在没数据的情况下看起来像有数据**：
//     ① 空集合被读成"0 条拒绝 = 全部通过"（本项目反复踩过的坑，会让下游 gate 恒真）；
//     ② 校验器太松 → 假数据也能进档，MEASURED 档就不再是"实测"；
//     ③ 校验器太紧 → 真数据全被拒，反过来让"空集合判空"永远为真（所以必须有④合法反证）。
//
// 判据设计：每条正向断言配一个变异体（故意写错的本地实现），证明断言能抓到它。
//   变异体不落在取值域内就等于没测。
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MEASURED_FIELD_SCHEMA,
  MEASURED_INTAKE_CODES,
  MEASURED_INTAKE_STATUS,
  MEASURED_REQUIRED_COLUMNS,
  MEASURED_REQUIRED_FIELDS,
  MEASURED_TEMPLATE_COLUMNS,
  coverageOf,
  intakeFromCsv,
  intakeSummary,
  isMeasuredTimestamp,
  normalizeMeasuredUnit,
  parseMeasuredCsv,
  toDriftSamples,
  validateMeasuredRecord,
} from '../src/calibration/measured-intake.js';
import {
  MEASURED_DATASET,
  MEASURED_DATASET_STATUS,
} from '../src/config/param-basis.js';
import { DRIFTABLE_FIELDS, createBaseline, driftOf, DRIFT_SEVERITY } from '../src/calibration/vendor-drift.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MODULE_PATH = join(HERE, '..', 'src', 'calibration', 'measured-intake.js');
const TEMPLATE_PATH = join(HERE, '..', 'docs', 'measured-intake-template.csv');
const DOC_PATH = join(HERE, '..', 'docs', 'measured-intake.md');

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

// ---------------------------------------------------------------------------
// 判据（写成独立谓词：正向断言与"变异体必红"走同一套谓词，才证明断言有分辨力）
// ---------------------------------------------------------------------------

// ③ 空集合必须判"未采集"，且绝不允许是 ok 类状态
const judgeEmptyNotCollected = (summary) =>
  summary.status === MEASURED_INTAKE_STATUS.EMPTY
  && summary.ok === false
  && summary.collected === false
  && summary.total === 0
  && summary.acceptedCount === 0
  && summary.status !== MEASURED_INTAKE_STATUS.ACCEPTED
  && summary.message === MEASURED_DATASET_STATUS.reason;

// ④ 合法记录必须通过（反证：防止"全部拒绝"让 ③ 恒真）
const judgeAccepted = (result) => result.ok === true && Array.isArray(result.errors) && result.errors.length === 0;

// ⑤ 逐项拒绝：必须 ok=false 且报出指定码（光"不通过"不够，要说清为什么）
const judgeRejectedWith = (result, code) =>
  result.ok === false
  && Array.isArray(result.errors)
  && result.errors.some((e) => e.code === code);

const hasErrorCode = (summary, code) => Object.prototype.hasOwnProperty.call(summary.reasons, code);

// ---------------------------------------------------------------------------
console.log('[test-measured-intake] MEASURED 采集骨架（本文件不含任何实测数据）');

// ---------------------------------------------------------------------------
console.log('\n# ① schema 非空，且每个字段都有单位与区间');
{
  ok(Array.isArray(MEASURED_FIELD_SCHEMA) && MEASURED_FIELD_SCHEMA.length > 0,
    'MEASURED_FIELD_SCHEMA 非空', `${MEASURED_FIELD_SCHEMA.length} 个字段`);
  ok(MEASURED_FIELD_SCHEMA.every((item) => typeof item.unit === 'string' && item.unit.trim() !== ''),
    '每个字段都有单位');
  ok(MEASURED_FIELD_SCHEMA.every((item) => Number.isFinite(item.min) && Number.isFinite(item.max) && item.min < item.max),
    '每个字段都有有限且递增的合理区间 [min, max]');
  ok(MEASURED_FIELD_SCHEMA.every((item) => typeof item.required === 'boolean'),
    '每个字段都声明了是否必填');
  ok(MEASURED_FIELD_SCHEMA.every((item) => item.kind === 'driftable' || item.kind === 'profile-extra'),
    '每个字段都标了 kind（driftable / profile-extra）');
  ok(MEASURED_FIELD_SCHEMA.every((item) => typeof item.consumer === 'string' && item.consumer !== ''),
    '每个字段都写清被哪个下游消费');
  const names = MEASURED_FIELD_SCHEMA.map((item) => item.field);
  ok(new Set(names).size === names.length, '字段名不重复', `${new Set(names).size}/${names.length}`);
  // 反作弊：schema 里不许带任何"示例值"，否则等于在常量里存了假数据
  ok(MEASURED_FIELD_SCHEMA.every((item) => !('value' in item) && !('sampleValue' in item) && !('demoValue' in item)),
    'schema 里没有任何示例值/演示值字段（不许把假数据写进常量）');
  ok(MEASURED_REQUIRED_FIELDS.length > 0 && MEASURED_REQUIRED_FIELDS.every((f) => names.includes(f)),
    '必填字段列表非空且都在 schema 内', MEASURED_REQUIRED_FIELDS.join(', '));
  ok(normalizeMeasuredUnit('kw') === 'kW' && normalizeMeasuredUnit('℃') === '℃',
    '单位归一只做物理等价（kw→kW、℃→℃）');
  ok(normalizeMeasuredUnit('cm') !== normalizeMeasuredUnit('mm'),
    '单位归一**不得**把 cm 折成 mm（这会让单位错位蒙混过关）');
}

// ---------------------------------------------------------------------------
console.log('\n# ② 空 CSV 必须报"无数据"，不是成功');
{
  for (const [label, text] of [
    ['空字符串', ''],
    ['只有空白与换行', '\n\n   \n'],
    ['只有表头没有数据行', MEASURED_TEMPLATE_COLUMNS.join(',') + '\n'],
  ]) {
    const parsed = parseMeasuredCsv(text);
    ok(parsed.status === 'EMPTY', `${label} → status=EMPTY`, `实际 ${parsed.status}`);
    ok(parsed.ok === false, `${label} → ok=false`);
    ok(parsed.records.length === 0, `${label} → 记录数 0`, String(parsed.records.length));
    ok(parsed.errors.some((e) => e.code === MEASURED_INTAKE_CODES.CSV_EMPTY),
      `${label} → 报 MEASURED_CSV_EMPTY`, JSON.stringify(parsed.errors.map((e) => e.code)));
  }

  // ---- 变异体 A：空输入当成"解析成功"（最常见的恒真缺陷）→ ② 组必须红 ----
  const mutantEmptyOk = () => ({ status: 'OK', ok: true, records: [], errors: [] });
  ok(!(mutantEmptyOk().status === 'EMPTY' && mutantEmptyOk().ok === false),
    '变异体 A（空输入返回 OK）与正规实现不同 → ② 组必抓');
}

// ---------------------------------------------------------------------------
console.log('\n# ③ intakeSummary([]) 必须判"未采集"，不得判通过');
{
  const summary = intakeSummary([]);
  ok(judgeEmptyNotCollected(summary), '空集合 → status=EMPTY / ok=false / collected=false', JSON.stringify({
    status: summary.status, ok: summary.ok, collected: summary.collected,
  }));
  ok(summary.status === MEASURED_INTAKE_STATUS.EMPTY, '状态值等于显式常量 EMPTY', summary.status);
  ok(summary.message === MEASURED_DATASET_STATUS.reason,
    '文案直接引用 param-basis 的唯一披露（不另写变体）', summary.message);
  ok(Object.keys(summary.reasons).length === 0, '空集合不产生"0 条拒绝"式的假清白', JSON.stringify(summary.reasons));
  ok(summary.coverage.complete === false && summary.coverage.missing.length === MEASURED_REQUIRED_FIELDS.length,
    '空集合的必填覆盖率为 0（不视为已覆盖）', `${summary.coverage.coveredCount}/${summary.coverage.requiredCount}`);
  ok(summary.driftSamples.length === 0, '空集合不产出任何漂移样本');
  ok(toDriftSamples([]).length === 0 && toDriftSamples(null).length === 0,
    'toDriftSamples([]) / (null) 返回空数组（不臆造样本）');
  // 非数组输入同样必须判空，不许抛异常更不许判通过
  ok(intakeSummary(undefined).status === MEASURED_INTAKE_STATUS.EMPTY
    && intakeSummary(null).ok === false,
    'intakeSummary(undefined/null) 同样判 EMPTY');

  // ---- 披露文案单一来源：模块源码里不许出现该文案的字面量 ----
  const moduleText = readFileSync(MODULE_PATH, 'utf8');
  ok(!moduleText.includes(MEASURED_DATASET_STATUS.reason),
    '模块源码不含披露文案字面量（避免披露双源，只能引用 param-basis 常量）');

  // ---- 变异体 B：空集合返回"0 条拒绝 = 全部通过"→ ③ 组必须红 ----
  const mutantEmptyPass = () => ({
    status: MEASURED_INTAKE_STATUS.ACCEPTED,
    ok: true,
    collected: true,
    total: 0,
    acceptedCount: 0,
    reasons: {},
    coverage: { complete: true, missing: [] },
    driftSamples: [],
    message: '0 条记录，0 条错误',
  });
  ok(!judgeEmptyNotCollected(mutantEmptyPass()),
    '变异体 B（空集合判 ACCEPTED）被 ③ 判据否掉 → 判据有效');
}

// ---------------------------------------------------------------------------
// 合法记录：在测试里构造，**不写进产品常量**（写进常量就等于编数据）
const LEGAL_RECORD = Object.freeze({
  equipmentId: 'EQ-LG-A2436',
  field: 'installedPowerKw',
  value: 260,
  unit: 'kW',
  observedAt: '2026-12-04T09:30:00+08:00',
  sourceUrl: 'mes://LINE-A/export/2026-12-04-0930.csv',
  sourceSystem: 'MES',
  sampleCount: 30,
  category: '钢化炉',
  operator: '张工',
  note: '电能表读数，峰段 30 次采样中位数',
});
const legalVariant = (patch) => ({ ...LEGAL_RECORD, ...patch });

console.log('\n# ④ 合法记录必须通过（反证：防止"全拒"让 ③ 恒真）');
{
  const result = validateMeasuredRecord(LEGAL_RECORD);
  ok(judgeAccepted(result), '合法记录通过校验', JSON.stringify(result.errors));
  ok(result.errors.length === 0, '合法记录不产生任何错误');

  // 每个 schema 字段各造一条合法记录（用区间中点），全部必须通过 —— 防止某个字段被写死成必拒
  const midRecords = MEASURED_FIELD_SCHEMA.map((def, i) => legalVariant({
    field: def.field,
    value: Number(((def.min + def.max) / 2).toFixed(6)),
    unit: def.unit,
    sampleCount: i + 1,
  }));
  const midResults = midRecords.map((rec) => validateMeasuredRecord(rec));
  const rejectedNames = midRecords
    .map((rec, i) => (midResults[i].ok ? null : `${rec.field}:${JSON.stringify(midResults[i].errors.map((e) => e.code))}`))
    .filter(Boolean);
  ok(rejectedNames.length === 0, `${midRecords.length} 个 schema 字段的区间中点全部可接受`, rejectedNames.join(' '));

  // 区间端点也必须通过（min/max 是闭区间，不许写成开区间把边界值误拒）
  const endpointRecords = MEASURED_FIELD_SCHEMA.flatMap((def) => [
    legalVariant({ field: def.field, value: def.min, unit: def.unit }),
    legalVariant({ field: def.field, value: def.max, unit: def.unit }),
  ]);
  ok(endpointRecords.every((rec) => validateMeasuredRecord(rec).ok),
    'schema 区间端点（min/max）都算合法（闭区间）');

  // 单位等价的合法写法也必须通过（否则现场手写 ℃ / °C 会被无理由拒掉）
  ok(validateMeasuredRecord(legalVariant({ field: 'operatingTempC', value: 680, unit: '°C' })).ok,
    'operatingTempC 写成 °C 也通过（物理等价单位）');

  // 汇总：合法记录 + 必填字段齐全 → ACCEPTED
  const fullSet = MEASURED_REQUIRED_FIELDS.map((field) => {
    const def = MEASURED_FIELD_SCHEMA.find((item) => item.field === field);
    return legalVariant({ field, value: Number(((def.min + def.max) / 2).toFixed(6)), unit: def.unit });
  });
  const fullSummary = intakeSummary(fullSet);
  ok(fullSummary.status === MEASURED_INTAKE_STATUS.ACCEPTED && fullSummary.ok === true,
    '必填字段采齐 → status=ACCEPTED', `${fullSummary.status} ${fullSummary.acceptedCount}/${fullSummary.total}`);
  ok(fullSummary.coverage.complete === true && fullSummary.coverage.missing.length === 0,
    '必填覆盖率标记为完整');
  ok(fullSummary.driftSamples.length === fullSummary.acceptedCount,
    '全部可漂移字段都产出了漂移样本（无静默丢弃）',
    `${fullSummary.driftSamples.length}/${fullSummary.acceptedCount}`);

  // 非未采集合：collected 必须为 true（与③形成互斥对照）
  ok(fullSummary.collected === true, '有合法记录时 collected=true（与空集合形成对照）');
}

// ---------------------------------------------------------------------------
console.log('\n# ⑤ 逐项拒绝：缺来源 / 缺时标 / 越界 / 单位不符 / 未知字段 等一律报错');
const REJECT_CASES = [
  ['缺来源 URL', MEASURED_INTAKE_CODES.SOURCE_MISSING, legalVariant({ sourceUrl: null })],
  ['来源是裸文件名（无协议）', MEASURED_INTAKE_CODES.SOURCE_INVALID, legalVariant({ sourceUrl: 'report-0930.csv' })],
  ['来源协议不认识', MEASURED_INTAKE_CODES.SOURCE_SCHEME_UNKNOWN, legalVariant({ sourceUrl: 'ftp://x/y.csv' })],
  ['缺采集时间戳', MEASURED_INTAKE_CODES.OBSERVED_AT_MISSING, legalVariant({ observedAt: '' })],
  ['时间戳缺时区', MEASURED_INTAKE_CODES.OBSERVED_AT_INVALID, legalVariant({ observedAt: '2026-12-04 09:30:00' })],
  ['时间戳月份非法', MEASURED_INTAKE_CODES.OBSERVED_AT_INVALID, legalVariant({ observedAt: '2026-13-04T09:30:00+08:00' })],
  ['数值越界（过大）', MEASURED_INTAKE_CODES.VALUE_OUT_OF_RANGE, legalVariant({ value: 99999 })],
  ['数值越界（负数）', MEASURED_INTAKE_CODES.VALUE_OUT_OF_RANGE, legalVariant({ value: -5 })],
  ['值不是数字', MEASURED_INTAKE_CODES.VALUE_INVALID, legalVariant({ value: '约 260 左右' })],
  ['缺值（null 占位）', MEASURED_INTAKE_CODES.VALUE_INVALID, legalVariant({ value: null })],
  ['单位不符（kW 写成 kVA）', MEASURED_INTAKE_CODES.UNIT_MISMATCH, legalVariant({ unit: 'kVA' })],
  ['单位不符（mm 写成 cm）', MEASURED_INTAKE_CODES.UNIT_MISMATCH, legalVariant({ field: 'maxLengthMm', value: 360, unit: 'cm' })],
  ['缺单位', MEASURED_INTAKE_CODES.UNIT_MISSING, legalVariant({ unit: '' })],
  ['未知字段', MEASURED_INTAKE_CODES.FIELD_UNKNOWN, legalVariant({ field: 'maxLengthCm' })],
  ['缺字段名', MEASURED_INTAKE_CODES.FIELD_UNKNOWN, legalVariant({ field: null })],
  ['缺设备编号', MEASURED_INTAKE_CODES.EQUIPMENT_MISSING, legalVariant({ equipmentId: '' })],
  ['缺采集系统', MEASURED_INTAKE_CODES.SOURCE_SYSTEM_MISSING, legalVariant({ sourceSystem: null })],
  ['缺样本量', MEASURED_INTAKE_CODES.SAMPLE_COUNT_MISSING, legalVariant({ sampleCount: null })],
  ['样本量非整数', MEASURED_INTAKE_CODES.SAMPLE_COUNT_INVALID, legalVariant({ sampleCount: 2.5 })],
  ['样本量为 0', MEASURED_INTAKE_CODES.SAMPLE_COUNT_INVALID, legalVariant({ sampleCount: 0 })],
  ['manual 来源缺操作者', MEASURED_INTAKE_CODES.OPERATOR_MISSING, legalVariant({ sourceUrl: 'manual://shift-A/timing-07', operator: null })],
  ['记录不是对象', MEASURED_INTAKE_CODES.RECORD_NOT_OBJECT, 'a,b,c'],
  ['记录是数组', MEASURED_INTAKE_CODES.RECORD_NOT_OBJECT, [LEGAL_RECORD]],
];

const REJECT_JUDGES = REJECT_CASES.map(([, code]) => (result) => judgeRejectedWith(result, code));
{
  const results = REJECT_CASES.map(([, , rec]) => validateMeasuredRecord(rec));
  REJECT_CASES.forEach(([label, code], i) => {
    ok(REJECT_JUDGES[i](results[i], code), `${label} → 拒绝并报 ${code}`,
      results[i].ok ? '实际却通过了（缺陷）' : JSON.stringify(results[i].errors.map((e) => e.code)));
  });

  // 一行多问题时必须全报，不许只报第一条（否则现场要反复试错）
  const multi = validateMeasuredRecord(legalVariant({ sourceUrl: null, observedAt: null, sampleCount: null, value: 1e9 }));
  ok(multi.errors.length >= 4, '一行多个问题一次报全（不短路）', `${multi.errors.length} 条`);

  // 汇总层：被拒记录必须计入 reasons 且 status 不得是 ACCEPTED
  const summary = intakeSummary([LEGAL_RECORD, legalVariant({ sourceUrl: null })]);
  ok(summary.status === MEASURED_INTAKE_STATUS.PARTIAL && summary.ok === false,
    '部分被拒 → status=PARTIAL / ok=false', summary.status);
  ok(hasErrorCode(summary, MEASURED_INTAKE_CODES.SOURCE_MISSING), '拒绝原因按码分组统计');
  ok(summary.acceptedCount === 1 && summary.rejectedCount === 1, '接受/拒绝计数之和守恒',
    `${summary.acceptedCount}+${summary.rejectedCount}=${summary.total}`);
  ok(summary.driftSamples.length === 1, '被拒记录不进漂移样本（1 条合法 → 1 条样本）',
    String(summary.driftSamples.length));

  // 全部被拒 → REJECTED，仍然不是通过
  const allBad = intakeSummary([legalVariant({ unit: 'kVA' }), legalVariant({ field: 'nope' })]);
  ok(allBad.status === MEASURED_INTAKE_STATUS.REJECTED && allBad.ok === false && allBad.collected === false,
    '全部被拒 → status=REJECTED / ok=false / collected=false', allBad.status);

  // 必填没采齐 → INCOMPLETE（合法但不完整，同样不通过）
  const incomplete = intakeSummary([LEGAL_RECORD]);
  ok(incomplete.status === MEASURED_INTAKE_STATUS.INCOMPLETE && incomplete.ok === false,
    '记录合法但必填字段未采齐 → status=INCOMPLETE / ok=false', incomplete.status);
  ok(incomplete.message.includes('必填'), 'INCOMPLETE 的文案点明缺必填字段', incomplete.message);
}

// ---------------------------------------------------------------------------
console.log('\n# ⑥ MEASURED_DATASET 仍是空数组（防止后续偷偷塞假数据）');
{
  ok(Array.isArray(MEASURED_DATASET), 'MEASURED_DATASET 是数组');
  ok(MEASURED_DATASET.length === 0, 'MEASURED_DATASET 长度仍为 0', String(MEASURED_DATASET.length));
  ok(MEASURED_DATASET_STATUS.collected === false, 'MEASURED_DATASET_STATUS.collected 仍为 false');
  ok(MEASURED_DATASET_STATUS.sampleCount === 0, '实测样本量仍为 0', String(MEASURED_DATASET_STATUS.sampleCount));

  // 模板 CSV 必须只有表头 + 注释，绝不能有数据行
  const templateText = readFileSync(TEMPLATE_PATH, 'utf8');
  const parsedTemplate = parseMeasuredCsv(templateText);
  ok(parsedTemplate.records.length === 0, '模板 CSV 不含任何数据行', `${parsedTemplate.records.length} 行`);
  ok(parsedTemplate.status === 'EMPTY' && parsedTemplate.ok === false,
    '模板 CSV 解析结果为空（未采集），不是"通过"', parsedTemplate.status);
  ok(parsedTemplate.commentLineCount > 0, '模板 CSV 带注释行（说明为什么是空的）', String(parsedTemplate.commentLineCount));
  ok(readFileSync(DOC_PATH, 'utf8').includes('现场实测数据尚未采集'),
    'docs/measured-intake.md 明确写出"现场实测数据尚未采集"');
}

// ---------------------------------------------------------------------------
console.log('\n# ⑦ 变异体：validateMeasuredRecord 改成恒返回 {ok:true} → ⑤ 必须变红');
{
  const lenientValidate = () => ({ ok: true, errors: [] });
  const mutantResults = REJECT_CASES.map(([, , rec]) => lenientValidate(rec));
  ok(mutantResults.every((r) => r.ok === true),
    '变异体对所有非法输入都返回 ok（这正是缺陷本体）');

  const redCount = REJECT_CASES.reduce(
    (n, [, code], i) => (REJECT_JUDGES[i](mutantResults[i], code) ? n : n + 1),
    0,
  );
  ok(redCount === REJECT_CASES.length,
    `变异体使 ⑤ 的 ${redCount}/${REJECT_CASES.length} 条断言变红（全红才说明 ⑤ 不恒真）`);

  // 汇总层同样必须变红：如果汇总把空集合算成 ACCEPTED，③ 判据必须否掉它
  const mutantSummary = { ...intakeSummary([]), status: MEASURED_INTAKE_STATUS.ACCEPTED, ok: true, collected: true };
  ok(!judgeEmptyNotCollected(mutantSummary),
    '变异体式汇总（空集合判 ACCEPTED）被 ③ 判据否掉 → ③ 不恒真');
}

// ---------------------------------------------------------------------------
console.log('\n# ⑧ 与 vendor-drift 对齐：schema ⊇ DRIFTABLE_FIELDS，且单位一致');
{
  const schemaByField = new Map(MEASURED_FIELD_SCHEMA.map((item) => [item.field, item]));
  const uncovered = DRIFTABLE_FIELDS.filter((item) => !schemaByField.has(item.field));
  ok(uncovered.length === 0, `schema 覆盖全部 ${DRIFTABLE_FIELDS.length} 个可漂移字段`,
    uncovered.length ? `未覆盖：${uncovered.map((i) => i.field).join(', ')}` : '');

  const unitMismatch = DRIFTABLE_FIELDS.filter((item) => {
    const def = schemaByField.get(item.field);
    return !def || def.unit !== item.unit;
  });
  ok(unitMismatch.length === 0, 'schema 单位与 DRIFTABLE_FIELDS 逐字段一致',
    unitMismatch.length ? unitMismatch.map((i) => `${i.field}:${i.unit}≠${schemaByField.get(i.field)?.unit}`).join(' ') : '');

  const driftableInSchema = MEASURED_FIELD_SCHEMA.filter((item) => item.kind === 'driftable').map((item) => item.field);
  ok(driftableInSchema.length === DRIFTABLE_FIELDS.length,
    'driftable 字段数与 DRIFTABLE_FIELDS 相同（无多无少）', `${driftableInSchema.length}/${DRIFTABLE_FIELDS.length}`);

  // 真正喂给 driftOf：形状必须被直接接受（否则"接入口"是假的）
  const eq = VENDOR_PARAMS.equipment.find((item) => item.equipmentId === LEGAL_RECORD.equipmentId);
  ok(Boolean(eq), `厂商快照里存在 ${LEGAL_RECORD.equipmentId}`, eq ? eq.model : '缺失');
  const fieldForDrift = 'installedPowerKva';
  const vendorValue = eq ? eq[fieldForDrift] : undefined;
  ok(Number.isFinite(vendorValue), `厂商快照给出 ${fieldForDrift}=${vendorValue}（用于构造比对样本）`);

  const baseline = createBaseline({ vendorParams: VENDOR_PARAMS, measuredSamples: [] });
  ok(baseline.measuredSampleCount === 0, '空样本建基线时 measuredSampleCount=0（基线不假装有实测）');

  // 测试内构造"实测=厂商值"（仅为验证形状，不写进产品常量）
  const sampleRecord = legalVariant({ field: fieldForDrift, value: vendorValue, unit: 'kVA' });
  const samples = toDriftSamples([sampleRecord]);
  ok(samples.length === 1 && samples[0].equipmentId === LEGAL_RECORD.equipmentId && samples[0].field === fieldForDrift,
    'toDriftSamples 产出 driftOf 需要的 {equipmentId, field, value} 形状', JSON.stringify(samples[0]));
  const drift = driftOf(baseline, samples[0]);
  ok(drift.ok === true && drift.severity === DRIFT_SEVERITY.OK && drift.withinBand === true,
    'driftOf 直接接受该样本并判 ok（形状对齐，不是"看着像"）', drift.reason);

  // profile-extra 字段不得混进漂移样本（基线上没有对应项，混进去只会得到 insufficient）
  const extraSample = toDriftSamples([legalVariant({ field: 'cycleSecondsPerPiece', value: 42, unit: 's/片' })]);
  ok(extraSample.length === 0, 'profile-extra 字段不产出漂移样本（避免无谓的 insufficient）', String(extraSample.length));

  // 覆盖率的等价口径：填 cycleSecondsPerPiece 即视为节拍已覆盖
  ok(coverageOf([{ field: 'cycleSecondsPerPiece' }, { field: 'cycleTimeH' }]).covered.length
    === coverageOf([{ field: 'cycleTimeH' }]).covered.length,
    'cycleSecondsPerPiece 与 cycleTimeH 视为同一量的覆盖（不重复计数）');
}

// ---------------------------------------------------------------------------
console.log('\n# ⑨ CSV 解析与模板一致性');
{
  const header = MEASURED_TEMPLATE_COLUMNS.join(',');
  const row = [
    'EQ-LG-A2436', 'installedPowerKw', '260', 'kW', '2026-12-04T09:30:00+08:00',
    'mes://LINE-A/export/0930.csv', 'MES', '30', '钢化炉', '张工', '电能表读数',
  ].join(',');
  const parsed = parseMeasuredCsv(`${header}\n${row}\n`);
  ok(parsed.status === 'OK' && parsed.ok === true, '合法 CSV 解析为 OK', parsed.status);
  ok(parsed.records.length === 1, '一条数据行 → 一条记录');
  ok(validateMeasuredRecord(parsed.records[0]).ok === true,
    '解析出的记录可直接通过校验（表头 → 记录键名映射正确）',
    JSON.stringify(validateMeasuredRecord(parsed.records[0]).errors));
  // 值里的中文必须原样保留（表头英文，值中文）
  ok(parsed.records[0].operator === '张工' && parsed.records[0].category === '钢化炉',
    '值里的中文不被破坏');

  // 表头必须是英文键名：中文列名一律当未知列报错
  const cnHeader = parseMeasuredCsv([['设备编号', '字段', '值'], ['EQ-LG-A2436', 'installedPowerKw', '260']].join('\n'));
  ok(cnHeader.errors.some((e) => e.code === MEASURED_INTAKE_CODES.CSV_MISSING_COLUMN),
    '中文表头 → 报缺列（表头必须英文键名）');
  ok(cnHeader.errors.some((e) => e.code === MEASURED_INTAKE_CODES.CSV_UNKNOWN_COLUMN),
    '中文表头 → 同时报未知列（一次报全）');

  // 缺列不兜底
  const missingCol = parseMeasuredCsv('equipmentId,field,value\nEQ-LG-A2436,installedPowerKw,260\n');
  ok(missingCol.errors.some((e) => e.code === MEASURED_INTAKE_CODES.CSV_MISSING_COLUMN)
    && missingCol.ok === false,
    '缺必填列 → ok=false（不做默认值兜底）');

  // 空值不折成 0
  const emptyValue = parseMeasuredCsv(`${header}\nEQ-LG-A2436,installedPowerKw,,kW,2026-12-04T09:30:00+08:00,mes://a/b,MES,30,,,\n`);
  ok(emptyValue.records.length === 1 && emptyValue.records[0].value === null,
    '空数值保留为 null（绝不折成 0）', JSON.stringify(emptyValue.records[0].value));
  ok(validateMeasuredRecord(emptyValue.records[0]).ok === false,
    '空数值记录必须被拒（缺测 ≠ 测得 0）');

  // 非数字原样保留并报错
  const badNumber = parseMeasuredCsv(`${header}\nEQ-LG-A2436,installedPowerKw,约260,kW,2026-12-04T09:30:00+08:00,mes://a/b,MES,30,,,\n`);
  ok(badNumber.records[0].value === null && badNumber.records[0].rawValue === '约260',
    '非数字保留原文并置 null（不静默改成 0）', JSON.stringify(badNumber.records[0].rawValue));

  // 行字段数与表头不符 → 该行不导入
  const shortRow = parseMeasuredCsv(`${header}\nEQ-LG-A2436,installedPowerKw,260\n`);
  ok(shortRow.errors.some((e) => e.code === MEASURED_INTAKE_CODES.CSV_ROW_FIELD_COUNT)
    && shortRow.records.length === 0,
    '字段数不符的行不导入并报错');

  // 注释行跳过（模板自身就靠这个把说明写在 CSV 里）
  const commented = parseMeasuredCsv(`${header}\n# 这是一行注释，含逗号,也不算数据\n${row}\n`);
  ok(commented.records.length === 1 && commented.commentLineCount === 1,
    '注释行（首列 #）被跳过，不计入数据', `${commented.records.length} 记录 / ${commented.commentLineCount} 注释`);

  // intakeFromCsv 一步到位：结构错误必须压住 ok
  const fullSummary = intakeFromCsv(`${header}\n${row}\n`);
  ok(fullSummary.parse.status === 'OK' && fullSummary.acceptedCount === 1,
    'intakeFromCsv 解析 + 校验一步到位', fullSummary.status);
  const brokenSummary = intakeFromCsv('equipmentId,field\nEQ-LG-A2436,installedPowerKw\n');
  ok(brokenSummary.ok === false && brokenSummary.parse.status === 'ERROR',
    'intakeFromCsv 遇结构错误 → ok=false', brokenSummary.status);

  // 时间戳判据本体（防止有人把正则改成"什么都能过"）
  ok(isMeasuredTimestamp('2026-12-04T09:30:00+08:00') && isMeasuredTimestamp('2026-12-04T01:30Z'),
    '带时区的 ISO-8601 视为合法时间戳');
  ok(!isMeasuredTimestamp('2026-12-04') && !isMeasuredTimestamp('2026/12/04 09:30') && !isMeasuredTimestamp(1733293800000),
    '无时区/非 ISO/数字时间戳一律不合法');
}

// ---------------------------------------------------------------------------
console.log(`\n[test-measured-intake] 通过 ${pass} · 失败 ${fail}`);
console.log('本轮未采集任何实测数据，MEASURED_DATASET 仍为空数组 —— 本守卫只锁接入口，不锁数据');
if (fail > 0) process.exitCode = 1;
