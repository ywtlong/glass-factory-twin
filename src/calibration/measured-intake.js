// MEASURED 现场实测采集骨架（IMP-02 / IMP-12 的输入端）
// ============================================================================
// 本模块**只做接入口，不含任何实测数据**。现状是 `MEASURED_DATASET = []`（见
// src/config/param-basis.js），所以 resolveBasis('MEASURED') 永远降级回 VENDOR、
// vendor-drift 永远没有基线、最终验收因 GATE_FAILED 挂起。缺的不是代码，是**现场数据**。
//
// 因此本模块提供的是"将来真有现场数据时，填表就能用"的四件东西：
//   1. MEASURED_FIELD_SCHEMA —— 字段/单位/合理区间/是否必填的唯一 schema；
//   2. parseMeasuredCsv(text) —— 现场导出的 CSV → 记录数组（表头必须英文键名）；
//   3. validateMeasuredRecord(rec) —— 逐条校验，缺来源/缺时间戳/越界/单位不符/未知字段一律报错；
//   4. intakeSummary(records) —— 汇总，且**空集合必须明确返回"未采集"**。
//
// 为什么空集合要单独一条状态（本项目反复踩过的坑）：
//   如果 intakeSummary([]) 返回"0 条拒绝 = 全部通过"，那么"有没有数据"这件事就被判据吞掉了，
//   后续任何基于它的 gate 都会恒真。所以空集合返回 status=EMPTY / ok=false / collected=false，
//   并直接引用 src/config/param-basis.js 的 MEASURED_DATASET_STATUS.reason 作为文案，
//   **不在本文件里另写一份中文披露**（披露文案双源是上一轮的缺陷，不许重演）。
//
// 与 vendor-drift 的对齐（不 import，只对齐形状）：
//   createBaseline({measuredSamples}) 只数长度；driftOf(baseline, measured) 要的是
//   {equipmentId, field, value, category?, sampleCount?}。本模块的 driftable 字段与
//   DRIFTABLE_FIELDS 逐字段同名同单位，toDriftSamples() 直接产出该形状。
//   对齐关系由 scripts/test-measured-intake.mjs 第 ⑧ 组守卫（schema ⊇ DRIFTABLE_FIELDS）。
//
// 约束：纯逻辑。零 THREE、零 DOM、零文件 IO、零网络、零 Date.now()、零随机数。
//   （CSV 文本由调用方读进来传参；本模块不碰 fs。时间戳只做格式校验，不判"是否未来"，
//   因为判未来必然要读时钟，会破坏纯函数可复现性。）
//
// 一条数据都不许在这里出现：任何 demo/示例行都会把"未采集"变成"看起来采集了"。

import { parseCsvTable, normalizeHeaderName } from './import-csv.js';
import { MEASURED_DATASET_STATUS } from '../config/param-basis.js';

export const MEASURED_INTAKE_SCHEMA_VERSION = '1.0';

// 采集导入的状态码。EMPTY 是**一等公民**：没有数据不是"没问题"，是"无法判定"。
export const MEASURED_INTAKE_STATUS = Object.freeze({
  EMPTY: 'EMPTY', // 一条记录都没有 → 未采集
  ACCEPTED: 'ACCEPTED', // 全部通过且必填字段已覆盖
  INCOMPLETE: 'INCOMPLETE', // 记录都合法，但必填字段没采集齐
  PARTIAL: 'PARTIAL', // 有记录被拒
  REJECTED: 'REJECTED', // 记录全部被拒
});

// CSV 解析层状态（与上面的汇总状态分开：解析失败 ≠ 校验失败）
export const MEASURED_PARSE_STATUS = Object.freeze({
  EMPTY: 'EMPTY',
  OK: 'OK',
  ERROR: 'ERROR',
});

// 拒绝/报错原因码。界面与报告按码判定，中文只做人读。
export const MEASURED_INTAKE_CODES = Object.freeze({
  // ---- CSV 结构层 ----
  CSV_EMPTY: 'MEASURED_CSV_EMPTY',
  CSV_MISSING_COLUMN: 'MEASURED_CSV_MISSING_COLUMN',
  CSV_UNKNOWN_COLUMN: 'MEASURED_CSV_UNKNOWN_COLUMN',
  CSV_ROW_FIELD_COUNT: 'MEASURED_CSV_ROW_FIELD_COUNT',
  // ---- 单条记录 ----
  RECORD_NOT_OBJECT: 'MEASURED_RECORD_NOT_OBJECT',
  EQUIPMENT_MISSING: 'MEASURED_EQUIPMENT_MISSING',
  FIELD_UNKNOWN: 'MEASURED_FIELD_UNKNOWN',
  VALUE_INVALID: 'MEASURED_VALUE_INVALID',
  UNIT_MISSING: 'MEASURED_UNIT_MISSING',
  UNIT_MISMATCH: 'MEASURED_UNIT_MISMATCH',
  VALUE_OUT_OF_RANGE: 'MEASURED_VALUE_OUT_OF_RANGE',
  OBSERVED_AT_MISSING: 'MEASURED_OBSERVED_AT_MISSING',
  OBSERVED_AT_INVALID: 'MEASURED_OBSERVED_AT_INVALID',
  SOURCE_MISSING: 'MEASURED_SOURCE_MISSING',
  SOURCE_INVALID: 'MEASURED_SOURCE_INVALID',
  SOURCE_SCHEME_UNKNOWN: 'MEASURED_SOURCE_SCHEME_UNKNOWN',
  SOURCE_SYSTEM_MISSING: 'MEASURED_SOURCE_SYSTEM_MISSING',
  SAMPLE_COUNT_MISSING: 'MEASURED_SAMPLE_COUNT_MISSING',
  SAMPLE_COUNT_INVALID: 'MEASURED_SAMPLE_COUNT_INVALID',
  OPERATOR_MISSING: 'MEASURED_OPERATOR_MISSING',
});

// 允许的来源 scheme。现场数据的"来源"不是网页，是 MES/PLC 导出或人工计时记录，
// 所以 http(s) 只是其中一种；其余必须写明协议，不许用一个裸文件名糊过去。
export const MEASURED_SOURCE_SCHEMES = Object.freeze([
  'http', 'https', 'mes', 'plc', 'opc', 'file', 'manual',
]);

// 人工计时的来源必须留操作者姓名（否则无法回访复现）。
const SCHEME_REQUIRE_OPERATOR = 'manual';

// ---------------------------------------------------------------------------
// 字段 schema：唯一事实源
// ---------------------------------------------------------------------------
// kind='driftable' 的字段必须与 src/calibration/vendor-drift.js 的 DRIFTABLE_FIELDS
// 逐字段同名同单位（守卫第 ⑧ 组强制）；kind='profile-extra' 是 equipment-profile
// 派生结果的实测输入，没有对应的厂商快照字段，因此不参与漂移比对。
//
// 合理区间的取法：宽到不会误拒真实工况（含大板钢化炉、夹胶高压釜），窄到能抓住
// 单位混淆（mm↔cm↔m、kW↔kVA、s↔min、℃↔K）——单位错一位就会越界，这是刻意设计。
// required=true 表示"这档口径要可用，至少要有这些字段的实测"，不是"每行都必须填"。

const F = (field, unit, min, max, required, kind, consumer, note) => Object.freeze({
  field,
  unit,
  min,
  max,
  required,
  kind,
  driftableField: kind === 'driftable' ? field : null,
  consumer,
  note,
});

export const MEASURED_FIELD_SCHEMA = Object.freeze([
  // ---- 与 DRIFTABLE_FIELDS 一一对应的 17 项 ----
  F('maxLengthMm', 'mm', 100, 20000, true, 'driftable', 'equipment-profile.envelopeM / size.maxLengthMm', '最大可加工长度（装载能力，不是机器外形）'),
  F('maxWidthMm', 'mm', 100, 10000, true, 'driftable', 'equipment-profile.envelopeM / size.maxWidthMm', '最大可加工宽度（装载能力，不是机器外形）'),
  F('minLengthMm', 'mm', 50, 10000, false, 'driftable', 'equipment-profile.envelopeM / size.minLengthMm', '最小可加工长度'),
  F('minWidthMm', 'mm', 50, 10000, false, 'driftable', 'equipment-profile.envelopeM / size.minWidthMm', '最小可加工宽度'),
  F('thicknessMinMm', 'mm', 0.5, 100, true, 'driftable', 'equipment-profile.thicknessRangeMm', '单片玻璃最小厚度（不是中空/夹胶总厚度）'),
  F('thicknessMaxMm', 'mm', 0.5, 200, true, 'driftable', 'equipment-profile.thicknessRangeMm', '单片玻璃最大厚度（不是中空/夹胶总厚度）'),
  F('installedPowerKva', 'kVA', 0.1, 10000, false, 'driftable', 'equipment-profile.powerKw（仅当无 kW 时）', '装机容量（视在功率）；与 kW 不可互换'),
  F('installedPowerKw', 'kW', 0.1, 10000, true, 'driftable', 'equipment-profile.powerKw', '装机有功功率；现场以电表/铭牌读数为准，不得用 kVA×功率因数代填'),
  F('lineSpeedMMin', 'm/min', 0.1, 200, false, 'driftable', 'equipment-profile.extras.lineSpeedMMin', '线速（现场计时：走一段长度除以时间）'),
  F('lineLengthM', 'm', 0.5, 1000, false, 'driftable', 'equipment-profile.extras.lineLengthM', '线体长度（卷尺/激光测距）'),
  F('accuracyMm', 'mm', 0.001, 100, false, 'driftable', 'equipment-profile.extras.accuracyMm', '定位/切割精度（须注明测量方法与样本量）'),
  F('weightKg', 'kg', 1, 200000, false, 'driftable', 'equipment-profile.extras.weightKg', '设备重量（铭牌/地磅）'),
  F('designPressureMpa', 'MPa', 0.1, 50, false, 'driftable', 'equipment-profile.extras.designPressureMpa', '设计压力（铭牌/技术协议）'),
  F('operatingPressureMpa', 'MPa', 0.01, 50, false, 'driftable', 'equipment-profile.extras.operatingPressureMpa', '工作压力（现场压力表读数）'),
  F('designTempC', '℃', -50, 1200, false, 'driftable', 'equipment-profile.extras.designTempC', '设计温度'),
  F('operatingTempC', '℃', -50, 1200, false, 'driftable', 'equipment-profile.extras.operatingTempC', '工作温度（炉温曲线/热电偶）'),
  F('cycleTimeH', 'h', 0.0001, 72, true, 'driftable', 'vendor-drift 漂移比对的节拍字段', '单片/单周期节拍，单位小时；实测按秒计时后须显式换算成小时'),
  // ---- equipment-profile 派生结果的实测输入（无厂商快照同名字段，故不参与漂移） ----
  F('cycleSecondsPerPiece', 's/片', 0.1, 36000, false, 'profile-extra', 'equipment-profile.cycleSeconds().value', '现场计时的单片节拍；与 cycleTimeH 是同一量的两种单位，二者填其一即可，禁止同时填入互相矛盾的值'),
  F('sheetCountPerCycle', '片', 1, 20, false, 'profile-extra', 'equipment-profile.cycleSeconds().sheetsPerCycle', '每炉/每周期片数；把「秒/炉」折成「秒/片」或把秒折成 cycleTimeH 时的换算基数'),
]);

const SCHEMA_BY_FIELD = new Map(MEASURED_FIELD_SCHEMA.map((item) => [item.field, item]));

export const DRIFTABLE_MEASURED_FIELDS = Object.freeze(
  MEASURED_FIELD_SCHEMA.filter((item) => item.kind === 'driftable').map((item) => item.field),
);

// 必填字段（口径可用的最低要求）：节拍、装机功率、装载尺寸、单片厚度。
export const MEASURED_REQUIRED_FIELDS = Object.freeze(
  MEASURED_FIELD_SCHEMA.filter((item) => item.required === true).map((item) => item.field),
);

// ---------------------------------------------------------------------------
// 记录结构：CSV 表头 = 记录键名（英文），值里可以出现中文
// ---------------------------------------------------------------------------

// 必填列（缺任何一列，这批 CSV 都不足以进档）。
export const MEASURED_REQUIRED_COLUMNS = Object.freeze([
  'equipmentId',
  'field',
  'value',
  'unit',
  'observedAt',
  'sourceUrl',
  'sourceSystem',
  'sampleCount',
]);

// 可选列。
export const MEASURED_OPTIONAL_COLUMNS = Object.freeze([
  'category',
  'operator',
  'note',
]);

// 模板表头（docs/measured-intake-template.csv 必须与之一致，守卫第 ⑨ 组强制）。
export const MEASURED_TEMPLATE_COLUMNS = Object.freeze([
  ...MEASURED_REQUIRED_COLUMNS,
  ...MEASURED_OPTIONAL_COLUMNS,
]);

const ALL_COLUMNS = new Set(MEASURED_TEMPLATE_COLUMNS.map((c) => normalizeHeaderName(c)));
const REQUIRED_COLUMNS_NORM = MEASURED_REQUIRED_COLUMNS.map((c) => normalizeHeaderName(c));

// ---------------------------------------------------------------------------
// 单位归一：只接受物理上等价的写法，绝不"看着像就放过"
// ---------------------------------------------------------------------------
// 例：℃ / °C / 摄氏度 等价；kW / KW / kw 等价；
//     但 mm / cm / m 不等价，kVA / kW 不等价 —— 这些正是必须拒的。
const UNIT_ALIASES = new Map([
  ['°c', '℃'],
  ['c', '℃'],
  ['degc', '℃'],
  ['摄氏度', '℃'],
  ['℃', '℃'],
  ['kva', 'kVA'],
  ['kw', 'kW'],
  ['s/片', 's/片'],
  ['s/pcs', 's/片'],
  ['秒/片', 's/片'],
  ['片', '片'],
  ['pcs', '片'],
  ['件', '片'],
  ['m/min', 'm/min'],
  ['m／min', 'm/min'],
]);

export function normalizeMeasuredUnit(unit) {
  if (typeof unit !== 'string') return null;
  const text = unit.trim().replace(/\s+/g, '');
  if (text === '') return null;
  const key = text.toLowerCase();
  return UNIT_ALIASES.get(key) ?? UNIT_ALIASES.get(text) ?? text;
}

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNum = (value) => typeof value === 'number' && Number.isFinite(value);
const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';

const fieldDefOf = (field) => (typeof field === 'string' ? SCHEMA_BY_FIELD.get(field.trim()) ?? null : null);
export const measuredFieldDef = fieldDefOf;

// 记录级必填文本键（值里允许中文，但键名固定英文）。sourceUrl 单列，因为要按协议判定。

// ---------------------------------------------------------------------------
// 时间戳：必须带时区，否则"什么时候测的"无法复核
// ---------------------------------------------------------------------------
const ISO_WITH_TZ = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function isMeasuredTimestamp(value) {
  if (typeof value !== 'string') return false;
  const m = ISO_WITH_TZ.exec(value.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] === undefined ? 0 : Number(m[6]);
  // 只做格式合理性检查（不读时钟："是不是未来"需要 Date.now，破坏纯函数可复现性）。
  if (year < 2000 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (hour > 23 || minute > 59 || second > 60) return false;
  return Number.isFinite(Date.parse(value.trim()));
}

// 来源引用：必须带协议。'report.csv' 这种裸文件名不算来源。
export function parseMeasuredSource(value) {
  if (!isNonEmptyString(value)) return { ok: false, code: MEASURED_INTAKE_CODES.SOURCE_MISSING, scheme: null };
  const text = value.trim();
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/\S+$/.exec(text);
  if (!m) return { ok: false, code: MEASURED_INTAKE_CODES.SOURCE_INVALID, scheme: null };
  const scheme = m[1].toLowerCase();
  if (!MEASURED_SOURCE_SCHEMES.includes(scheme)) {
    return { ok: false, code: MEASURED_INTAKE_CODES.SOURCE_SCHEME_UNKNOWN, scheme };
  }
  return { ok: true, code: null, scheme };
}

// ---------------------------------------------------------------------------
// 单条校验
// ---------------------------------------------------------------------------
// 逐项检查、不短路：一行有 3 个问题就报 3 条，便于现场一次改完。
// 返回 {ok, errors:[{code, field, message, ...}]}，ok=true 当且仅当 errors 为空。
export function validateMeasuredRecord(record) {
  const errors = [];
  const push = (code, field, message, extra) => {
    errors.push({ code, field: field ?? null, message, ...(extra || {}) });
  };

  if (!isPlainObject(record)) {
    push(MEASURED_INTAKE_CODES.RECORD_NOT_OBJECT, null, '记录必须是普通对象（CSV 行解析结果），实际为 ' + JSON.stringify(record ?? null));
    return { ok: false, errors };
  }

  // 1) 设备、字段与采集系统：没有这些就无法定位"哪台设备、哪个参数、谁采的"
  // sourceUrl 由下面的来源检查统一处理（避免同一原因报两条）
  if (!isNonEmptyString(record.equipmentId)) {
    push(MEASURED_INTAKE_CODES.EQUIPMENT_MISSING, 'equipmentId', '缺少 equipmentId：实测记录必须能定位到具体设备');
  }
  if (!isNonEmptyString(record.sourceSystem)) {
    push(MEASURED_INTAKE_CODES.SOURCE_SYSTEM_MISSING, 'sourceSystem', '缺少 sourceSystem：必须写明采集系统或采集方式（MES / PLC / 人工计时 / 电能表）');
  }

  const def = fieldDefOf(record.field);
  if (!isNonEmptyString(record.field)) {
    push(MEASURED_INTAKE_CODES.FIELD_UNKNOWN, 'field', '缺少 field：不知道该行测的是哪个参数');
  } else if (!def) {
    push(
      MEASURED_INTAKE_CODES.FIELD_UNKNOWN,
      'field',
      `字段 "${String(record.field).trim()}" 不在 MEASURED_FIELD_SCHEMA 内（可填：${MEASURED_FIELD_SCHEMA.map((i) => i.field).join(', ')}）`,
      { allowed: MEASURED_FIELD_SCHEMA.map((i) => i.field) },
    );
  }

  // 2) 数值：非有限数一律拒（不折成 0 —— 折 0 等于把"没测"说成"测得 0"）
  if (!isNum(record.value)) {
    push(
      MEASURED_INTAKE_CODES.VALUE_INVALID,
      'value',
      `实测值 ${JSON.stringify(record.value ?? null)} 不是有限数；缺测请留空并整行删除，不得填 0 或 null 进档`,
    );
  }

  // 3) 单位与区间：只在字段已识别时才能判（未知字段没有基准单位）
  if (def) {
    if (!isNonEmptyString(record.unit)) {
      push(MEASURED_INTAKE_CODES.UNIT_MISSING, 'unit', `缺少 unit：${def.field} 的单位固定为 ${def.unit}`);
    } else {
      const actual = normalizeMeasuredUnit(record.unit);
      const expected = normalizeMeasuredUnit(def.unit);
      if (actual !== expected) {
        push(
          MEASURED_INTAKE_CODES.UNIT_MISMATCH,
          'unit',
          `单位不符：${def.field} 必须是 ${def.unit}，实际为 ${String(record.unit).trim()}`,
          { expectedUnit: def.unit, actualUnit: String(record.unit).trim() },
        );
      }
    }
    if (isNum(record.value) && (record.value < def.min || record.value > def.max)) {
      push(
        MEASURED_INTAKE_CODES.VALUE_OUT_OF_RANGE,
        'value',
        `数值越界：${def.field} = ${record.value} ${def.unit}，合理区间为 [${def.min}, ${def.max}]（越界通常是单位或小数点写错）`,
        { min: def.min, max: def.max },
      );
    }
  }

  // 4) 采集时间戳：格式 + 时区
  if (record.observedAt === undefined || record.observedAt === null || record.observedAt === '') {
    push(MEASURED_INTAKE_CODES.OBSERVED_AT_MISSING, 'observedAt', '缺少采集时间戳 observedAt（无时间戳的记录无法判断是否过期）');
  } else if (!isMeasuredTimestamp(record.observedAt)) {
    push(
      MEASURED_INTAKE_CODES.OBSERVED_AT_INVALID,
      'observedAt',
      `采集时间戳格式不合法："${String(record.observedAt)}"，要求 ISO-8601 且带时区，如 2026-12-04T09:30:00+08:00`,
    );
  }

  // 5) 来源：必须是可回访的引用（URL 或 mes:// plc:// opc:// file:// manual://）
  const source = parseMeasuredSource(record.sourceUrl);
  if (!source.ok) {
    push(source.code, 'sourceUrl', `来源不可回访：sourceUrl = ${JSON.stringify(record.sourceUrl ?? null)}，要求带协议（${MEASURED_SOURCE_SCHEMES.join(' / ')}）`);
  }
  // 人工计时来源必须留操作者
  if (source.ok && source.scheme === SCHEME_REQUIRE_OPERATOR && !isNonEmptyString(record.operator)) {
    push(MEASURED_INTAKE_CODES.OPERATOR_MISSING, 'operator', 'manual:// 来源必须填 operator（人工计时须能追溯到人）');
  }

  // 6) 样本量：进档的最低条件之一（见 param-basis 注释"必须带采集时间与样本量才能进档"）
  if (record.sampleCount === undefined || record.sampleCount === null || record.sampleCount === '') {
    push(MEASURED_INTAKE_CODES.SAMPLE_COUNT_MISSING, 'sampleCount', '缺少 sampleCount：单次点测不足以代表工况，须给出样本量');
  } else {
    const n = Number(record.sampleCount);
    if (!Number.isInteger(n) || n < 1 || n > 1000000) {
      push(MEASURED_INTAKE_CODES.SAMPLE_COUNT_INVALID, 'sampleCount', `sampleCount 必须是 1..1000000 的整数，实际为 ${JSON.stringify(record.sampleCount)}`);
    }
  }

  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// CSV 解析：表头英文键名，值允许中文
// ---------------------------------------------------------------------------
// 复用 calibration/import-csv.js 的 parseCsvTable（BOM / CRLF / 引号 / 分号自动探测
// 都已实现），本层只做"表头 → 记录键名"的映射与逐行构造，不重复实现 CSV 词法。
// 数值转换失败不在这里静默修正：留 rawValue 原文，交给 validateMeasuredRecord 报错。

const stripThousands = (text) => String(text).replace(/[,\s]/g, '').replace(/，/g, '');

export function parseMeasuredCsv(text) {
  const table = parseCsvTable(typeof text === 'string' ? text : '');
  const errors = [];

  // 注释行：首列以 # 开头的整行跳过。模板 CSV 的说明就写在注释行里，
  // 现场手填时也可以直接注释掉一行作废的记录（比删行更可追溯）。
  const dataRows = [];
  let commentLineCount = 0;
  for (const row of table.rows) {
    const firstCell = row.cells.map((c) => String(c).trim()).find((c) => c !== '');
    if (firstCell === undefined) continue;
    if (firstCell.startsWith('#')) {
      commentLineCount += 1;
      continue;
    }
    dataRows.push(row);
  }

  if (table.header.length === 0 || dataRows.length === 0) {
    errors.push({
      code: MEASURED_INTAKE_CODES.CSV_EMPTY,
      field: null,
      message: `CSV 无数据：只有表头没有数据行，或内容为空 —— ${MEASURED_DATASET_STATUS.reason}`,
    });
    return {
      schemaVersion: MEASURED_INTAKE_SCHEMA_VERSION,
      status: MEASURED_PARSE_STATUS.EMPTY,
      ok: false,
      header: table.header,
      records: [],
      errors,
      rowCount: 0,
      blankLineCount: table.blankLineCount,
      commentLineCount,
      delimiter: table.delimiter,
      missingColumns: [],
      unknownColumns: [],
    };
  }

  // 表头归一：sample_count / sampleCount 同键，便于现场手写
  const headerPlan = table.header.map((name) => {
    const norm = normalizeHeaderName(name);
    return { csvName: name, key: ALL_COLUMNS.has(norm) ? MEASURED_TEMPLATE_COLUMNS.find((c) => normalizeHeaderName(c) === norm) : null };
  });

  const presentNorm = new Set(headerPlan.filter((h) => h.key).map((h) => normalizeHeaderName(h.key)));
  const missingColumns = MEASURED_REQUIRED_COLUMNS.filter((c) => !presentNorm.has(normalizeHeaderName(c)));
  if (missingColumns.length > 0) {
    errors.push({
      code: MEASURED_INTAKE_CODES.CSV_MISSING_COLUMN,
      field: null,
      columns: missingColumns,
      message: `缺少必填列：${missingColumns.join(', ')}（缺列意味着这批数据无法进档，不做默认值兜底）`,
    });
  }

  const unknownColumns = headerPlan.filter((h) => h.key === null).map((h) => h.csvName);
  if (unknownColumns.length > 0) {
    errors.push({
      code: MEASURED_INTAKE_CODES.CSV_UNKNOWN_COLUMN,
      field: null,
      columns: unknownColumns,
      message: `表头存在未知列：${unknownColumns.join(', ')}（列名必须是英文键名，见 docs/measured-intake-template.csv）`,
    });
  }

  const records = [];
  for (const row of dataRows) {
    if (row.cells.length !== table.header.length) {
      errors.push({
        code: MEASURED_INTAKE_CODES.CSV_ROW_FIELD_COUNT,
        field: null,
        row: row.lineNumber,
        message: `第 ${row.lineNumber} 行有 ${row.cells.length} 个字段，表头为 ${table.header.length} 个，该行未导入`,
      });
      continue;
    }
    const record = { csvRow: row.lineNumber };
    headerPlan.forEach((plan, idx) => {
      if (plan.key === null) return;
      const cell = row.cells[idx] === undefined ? '' : row.cells[idx];
      const trimmed = typeof cell === 'string' ? cell.trim() : cell;
      if (plan.key === 'value') {
        if (trimmed === '') {
          record.value = null; // 留 null 让校验器报"值非法"，绝不补 0
          record.rawValue = '';
        } else {
          const n = Number(stripThousands(trimmed));
          record.value = Number.isFinite(n) ? n : null;
          record.rawValue = trimmed;
        }
        return;
      }
      if (plan.key === 'sampleCount') {
        if (trimmed === '') {
          record.sampleCount = null;
        } else {
          const n = Number(stripThousands(trimmed));
          record.sampleCount = Number.isFinite(n) ? n : trimmed; // 非法值原样保留，交给校验器报错
        }
        return;
      }
      record[plan.key] = trimmed === '' ? null : trimmed;
    });
    records.push(record);
  }

  // 有结构错误时仍返回已解析记录（便于一次看全问题），但 ok=false
  const status = records.length === 0
    ? MEASURED_PARSE_STATUS.EMPTY
    : (errors.length > 0 ? MEASURED_PARSE_STATUS.ERROR : MEASURED_PARSE_STATUS.OK);

  if (records.length === 0 && errors.length === 0) {
    errors.push({
      code: MEASURED_INTAKE_CODES.CSV_EMPTY,
      field: null,
      message: `CSV 无数据行 —— ${MEASURED_DATASET_STATUS.reason}`,
    });
  }

  return {
    schemaVersion: MEASURED_INTAKE_SCHEMA_VERSION,
    status,
    ok: status === MEASURED_PARSE_STATUS.OK,
    header: table.header,
    records,
    errors,
    rowCount: records.length,
    blankLineCount: table.blankLineCount,
    commentLineCount,
    delimiter: table.delimiter,
    missingColumns,
    unknownColumns,
  };
}

// ---------------------------------------------------------------------------
// 汇总
// ---------------------------------------------------------------------------
// 核心判据：空集合 → status=EMPTY / ok=false / collected=false。
// 绝不允许"0 条拒绝"被读成"全部通过"。
function emptyCoverage() {
  return {
    required: [...MEASURED_REQUIRED_FIELDS],
    covered: [],
    missing: [...MEASURED_REQUIRED_FIELDS],
    complete: false,
    requiredCount: MEASURED_REQUIRED_FIELDS.length,
    coveredCount: 0,
  };
}

export function coverageOf(acceptedRecords) {
  const list = Array.isArray(acceptedRecords) ? acceptedRecords.filter(isPlainObject) : [];
  const coveredSet = new Set(list.map((r) => (typeof r.field === 'string' ? r.field.trim() : null)).filter((f) => f && SCHEMA_BY_FIELD.has(f)));
  // cycleTimeH 与 cycleSecondsPerPiece 是同一量的两种单位：填了任一即视为节拍已覆盖。
  if (coveredSet.has('cycleSecondsPerPiece')) coveredSet.add('cycleTimeH');
  if (coveredSet.has('cycleTimeH')) coveredSet.add('cycleSecondsPerPiece');
  const required = MEASURED_REQUIRED_FIELDS;
  const covered = required.filter((f) => coveredSet.has(f));
  const missing = required.filter((f) => !coveredSet.has(f));
  return {
    required: [...required],
    covered,
    missing,
    complete: missing.length === 0 && covered.length === required.length && required.length > 0,
    requiredCount: required.length,
    coveredCount: covered.length,
  };
}

// 产给 vendor-drift 的样本形状：{equipmentId, field, value, category?, sampleCount?}
// 只导出 driftable 字段（profile-extra 在基线上没有对应项，强行导出只会得到 insufficient）。
export function toDriftSamples(records) {
  const list = Array.isArray(records) ? records : [];
  const out = [];
  for (const rec of list) {
    if (!isPlainObject(rec)) continue;
    const def = fieldDefOf(rec.field);
    if (!def || def.kind !== 'driftable') continue;
    if (!isNum(rec.value)) continue;
    if (!isNonEmptyString(rec.equipmentId)) continue;
    out.push({
      equipmentId: rec.equipmentId.trim(),
      field: def.field,
      value: rec.value,
      unit: def.unit,
      category: isNonEmptyString(rec.category) ? rec.category.trim() : '未分类',
      sampleCount: Number.isFinite(Number(rec.sampleCount)) ? Number(rec.sampleCount) : null,
      observedAt: isNonEmptyString(rec.observedAt) ? rec.observedAt.trim() : null,
      sourceUrl: isNonEmptyString(rec.sourceUrl) ? rec.sourceUrl.trim() : null,
    });
  }
  return out;
}

export function intakeSummary(records) {
  const list = Array.isArray(records) ? records : [];
  const empty = list.length === 0;

  const accepted = [];
  const rejected = [];
  const reasons = {};
  const reasonMessages = {};
  const results = [];

  for (const rec of list) {
    const result = validateMeasuredRecord(rec);
    results.push({ record: rec, result });
    if (result.ok) {
      accepted.push(rec);
      continue;
    }
    rejected.push({ record: rec, errors: result.errors });
    for (const err of result.errors) {
      reasons[err.code] = (reasons[err.code] || 0) + 1;
      if (!reasonMessages[err.code]) reasonMessages[err.code] = err.message;
    }
  }

  const coverage = accepted.length > 0 ? coverageOf(accepted) : emptyCoverage();
  const driftSamples = toDriftSamples(accepted);

  let status;
  if (empty) status = MEASURED_INTAKE_STATUS.EMPTY;
  else if (accepted.length === 0) status = MEASURED_INTAKE_STATUS.REJECTED;
  else if (rejected.length > 0) status = MEASURED_INTAKE_STATUS.PARTIAL;
  else if (coverage.complete) status = MEASURED_INTAKE_STATUS.ACCEPTED;
  else status = MEASURED_INTAKE_STATUS.INCOMPLETE;

  const ok = status === MEASURED_INTAKE_STATUS.ACCEPTED;

  // 消息：空集合直接引用 param-basis 的唯一披露文案（不另写变体，避免披露双源）。
  let message;
  if (empty) message = MEASURED_DATASET_STATUS.reason;
  else if (status === MEASURED_INTAKE_STATUS.REJECTED) message = `全部 ${list.length} 条记录未通过校验，不可进档`;
  else if (status === MEASURED_INTAKE_STATUS.PARTIAL) message = `${accepted.length} 条可进档、${rejected.length} 条被拒；被拒记录修好前本批数据不完整`;
  else if (status === MEASURED_INTAKE_STATUS.INCOMPLETE) message = `记录均合法，但必填字段仍缺 ${coverage.missing.join(', ')}，口径尚不可用`;
  else message = `${accepted.length} 条记录通过校验，必填字段已覆盖`;

  return {
    schemaVersion: MEASURED_INTAKE_SCHEMA_VERSION,
    status,
    ok,
    collected: accepted.length > 0,
    total: list.length,
    acceptedCount: accepted.length,
    rejectedCount: rejected.length,
    reasons,
    reasonMessages,
    coverage,
    driftSampleCount: driftSamples.length,
    driftSamples,
    rejected,
    results,
    message,
  };
}

// 便捷入口：CSV 文本 → 汇总（解析 + 校验一步到位，供将来 UI 直接调）。
// 解析层有结构错误时，把结构错误也算进 reasons，但绝不把"解析失败"冒充成"记录被拒"。
export function intakeFromCsv(text) {
  const parsed = parseMeasuredCsv(text);
  const summary = intakeSummary(parsed.records);
  if (parsed.errors.length === 0) return { ...summary, parse: parsed };
  const reasons = { ...summary.reasons };
  const reasonMessages = { ...summary.reasonMessages };
  for (const err of parsed.errors) {
    reasons[err.code] = (reasons[err.code] || 0) + 1;
    if (!reasonMessages[err.code]) reasonMessages[err.code] = err.message;
  }
  return {
    ...summary,
    // 有结构错误时即便有记录通过，也不得判 ok
    ok: false,
    status: parsed.records.length === 0 ? MEASURED_INTAKE_STATUS.EMPTY : MEASURED_INTAKE_STATUS.PARTIAL,
    reasons,
    reasonMessages,
    parse: parsed,
    message: parsed.errors[0] ? parsed.errors[0].message : summary.message,
  };
}
