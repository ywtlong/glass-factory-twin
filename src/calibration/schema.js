// 离线校准数据 schema 校验器(DT-302)。
// 依据 docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 3/4/5 章
// 与 05-接口契约与数据Schema.md 第 1/5/9/10 章:
//   - RawMeasurement        原始记录,不可改写;
//   - OperationObservation  清洗后工序观测;
//   - CalibrationDataset    数据集清单。
// 契约原则:单位显式、时间 ISO 8601 带时区、未知值用 null 不用魔法数字、
// schema 带版本号、消费者对未知字段 tolerant。
// 纯逻辑:零 THREE / 零 DOM / 零 IO,node 直接可测。
// 校验器统一返回 { ok, errors },errors 为 [{ code, field, message }],
// 错误码与 05 文档第 9 章风格一致(大写下划线),便于报告直接落盘。

// ---------- 版本与枚举 ----------

export const CALIBRATION_SCHEMA_VERSION = '1.0';
// 支持的次版本集合:新增可选字段只升次版本,消费者须容忍未知字段。
export const SUPPORTED_SCHEMA_MAJOR = 1;

// 时钟质量(04 §5.1:未同步时钟标记低质量)
export const CLOCK_QUALITY = Object.freeze({
  SYNCED: 'SYNCED',
  UNSYNCED: 'UNSYNCED',
  UNKNOWN: 'UNKNOWN',
});
export const CLOCK_QUALITY_VALUES = Object.freeze([
  CLOCK_QUALITY.SYNCED,
  CLOCK_QUALITY.UNSYNCED,
  CLOCK_QUALITY.UNKNOWN,
]);

// 质检结果(与 FactoryEvent 的 result 语义一致)
export const RESULT = Object.freeze({
  PASS: 'PASS',
  FAIL: 'FAIL',
  UNKNOWN: 'UNKNOWN',
});
export const RESULT_VALUES = Object.freeze([RESULT.PASS, RESULT.FAIL, RESULT.UNKNOWN]);

// 数据来源(04 §2.1 可用数据)
export const SOURCE_SYSTEMS = Object.freeze([
  'MES',
  'PLC',
  'STOPWATCH', // 现场秒表
  'QC', // 质检记录
  'ALARM', // 设备报警
  'SCHEDULE', // 排产表
  'MANUAL', // 人工录入
  'VENDOR', // 厂家参数
  'DEMO', // 演示数据(压缩时间,不得混入真实工时)
]);
// 演示来源必须显式标注,不允许伪装成实测(04 §15 风险表)
export const DEMO_SOURCE_SYSTEMS = Object.freeze(['DEMO']);

// 计件单位(05 §4.1)
export const QUANTITY_UNITS = Object.freeze(['PANE', 'UNIT', 'M2', 'SHEET', 'COUNT']);

// 测量值单位(仅白名单,不做单位换算;超范围由清洗层排除)
export const MEASUREMENT_UNITS = Object.freeze([
  'MM',
  'M',
  'MS',
  'S',
  'MIN',
  'C',
  'K',
  'KG',
  'PA',
  'MPA',
  'LUX',
  'NM',
  'PERCENT',
  'RATIO',
]);

// 订单类型:决定钢化后走中空还是夹胶分支(与工厂模型 macroState 同源)
export const ORDER_TYPES = Object.freeze([
  'TEMPERED', // 单钢
  'INSULATING', // 中空
  'LAMINATED', // 夹胶
  'RAW', // 原片直销
]);

// 标准错误码(便于 test 断言与报告引用)
export const ERROR_CODES = Object.freeze({
  REQUIRED_MISSING: 'CAL_REQUIRED_MISSING',
  TYPE_INVALID: 'CAL_TYPE_INVALID',
  ENUM_INVALID: 'CAL_ENUM_INVALID',
  UNIT_INVALID: 'CAL_UNIT_INVALID',
  TIME_INVALID: 'CAL_TIME_INVALID',
  TIME_NO_TIMEZONE: 'CAL_TIME_NO_TIMEZONE',
  TIME_ORDER_INVALID: 'CAL_TIME_ORDER_INVALID',
  TIME_MISSING: 'CAL_TIME_MISSING',
  DURATION_INVALID: 'CAL_DURATION_INVALID',
  DURATION_SPAN_MISMATCH: 'CAL_DURATION_SPAN_MISMATCH',
  DEFECT_CODE_MISSING: 'CAL_DEFECT_CODE_MISSING',
  SOURCE_UNKNOWN: 'CAL_SOURCE_UNKNOWN',
  SOURCE_DUPLICATE: 'CAL_SOURCE_DUPLICATE',
  COUNT_INCONSISTENT: 'CAL_COUNT_INCONSISTENT',
  VERSION_UNSUPPORTED: 'CAL_VERSION_UNSUPPORTED',
  EXCLUSION_REASON_MISSING: 'CAL_EXCLUSION_REASON_MISSING',
  EXCLUSION_REASON_UNEXPECTED: 'CAL_EXCLUSION_REASON_UNEXPECTED',
});

// ---------- 基础工具 ----------

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);

// 带时区的 ISO 8601:必须出现 Z 或 ±HH:MM / ±HHMM,否则视为无时区
// (04 §5.1"统一 ISO 8601 和时区",无时区的时间不可与其他来源比较)
const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})$/;

export function isIsoWithTimezone(value) {
  if (typeof value !== 'string') return false;
  if (!ISO_WITH_TZ.test(value)) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  // Date.parse 对 2026-02-31 这类日期会静默顺延,这里回查日历合法性
  return isoPartsMatch(value);
}

// 回查年/月/日是否与解析结果对齐(防 2 月 30 日被顺延)
function isoPartsMatch(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}

export function parseIsoMs(value) {
  if (!isIsoWithTimezone(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function pushError(errors, code, field, message) {
  errors.push({ code, field, message });
}

// 必填字段存在性(允许 null 的字段单独用 requiredNullable)
function requireField(obj, field, errors, opts = {}) {
  const label = opts.label || field;
  if (!hasOwn(obj, field) || obj[field] === undefined) {
    pushError(errors, ERROR_CODES.REQUIRED_MISSING, field, `缺少必填字段 ${label}`);
    return false;
  }
  return true;
}

function requireString(obj, field, errors, opts = {}) {
  if (!requireField(obj, field, errors, opts)) return false;
  if (!isNonEmptyString(obj[field])) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, field, `${opts.label || field} 必须是非空字符串`);
    return false;
  }
  return true;
}

// null 合法的字符串字段:键必须存在;有值时不得为空串
function requireNullableString(obj, field, errors, opts = {}) {
  if (!requireField(obj, field, errors, opts)) return false;
  const v = obj[field];
  if (v === null) return true;
  if (!isNonEmptyString(v)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, field, `${opts.label || field} 必须是非空字符串或 null`);
    return false;
  }
  return true;
}

function requireEnum(obj, field, allowed, errors, opts = {}) {
  if (!requireField(obj, field, errors, opts)) return false;
  if (!allowed.includes(obj[field])) {
    pushError(
      errors,
      opts.code || ERROR_CODES.ENUM_INVALID,
      field,
      `${opts.label || field} 取值 "${String(obj[field])}" 不在允许枚举 [${allowed.join(', ')}] 内`,
    );
    return false;
  }
  return true;
}

function requireBoolean(obj, field, errors, opts = {}) {
  if (!requireField(obj, field, errors, opts)) return false;
  if (typeof obj[field] !== 'boolean') {
    pushError(errors, ERROR_CODES.TYPE_INVALID, field, `${opts.label || field} 必须是布尔值`);
    return false;
  }
  return true;
}

function requireNonNegativeNumber(obj, field, errors, opts = {}) {
  if (!requireField(obj, field, errors, opts)) return false;
  const v = obj[field];
  if (!isFiniteNumber(v)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, field, `${opts.label || field} 必须是有限数字`);
    return false;
  }
  if (v < 0) {
    pushError(errors, ERROR_CODES.DURATION_INVALID, field, `${opts.label || field} 不得为负,实际 ${v}`);
    return false;
  }
  return true;
}

// 必须存在的 ISO 时间(不允许 null)
function requireIso(obj, field, errors, opts = {}) {
  if (!requireIsoOrNull(obj, field, errors, opts)) return false;
  if (obj[field] === null) {
    pushError(errors, ERROR_CODES.TIME_MISSING, field, `${opts.label || field} 不可为空`);
    return false;
  }
  return true;
}

// 单个 ISO 时间字段:允许 null(未知),有值必须带时区
function requireIsoOrNull(obj, field, errors, opts = {}) {
  if (!requireField(obj, field, errors, opts)) return false;
  const v = obj[field];
  if (v === null) return true;
  if (typeof v !== 'string') {
    pushError(errors, ERROR_CODES.TYPE_INVALID, field, `${opts.label || field} 必须是 ISO 8601 字符串或 null`);
    return false;
  }
  if (!ISO_WITH_TZ.test(v)) {
    pushError(
      errors,
      ERROR_CODES.TIME_NO_TIMEZONE,
      field,
      `${opts.label || field} 必须是带时区的 ISO 8601(如 2026-12-04T09:00:00+08:00)`,
    );
    return false;
  }
  if (!isIsoWithTimezone(v)) {
    pushError(errors, ERROR_CODES.TIME_INVALID, field, `${opts.label || field} 不是合法时间:${v}`);
    return false;
  }
  return true;
}

// ---------- 产品规格 ProductSpec ----------
// 04 §4.3 最小补采字段:thicknessMm / widthMm / heightMm / orderType。
// 04 §5.3:订单规格、切割规格、产出规格分开保存;禁止静默钳制超板尺寸 —— 此处只校验正数,
// 是否超板由后续工艺层判定,不做静默收敛。
export function validateProductSpec(product, errors, prefix = 'product', opts = {}) {
  const lenient = opts.lenient === true; // 排除样本允许维度未知(null)
  if (!isPlainObject(product)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, prefix, '产品规格必须是对象');
    return false;
  }
  let ok = true;
  for (const field of ['thicknessMm', 'widthMm', 'heightMm']) {
    const path = `${prefix}.${field}`;
    if (!hasOwn(product, field)) {
      pushError(errors, ERROR_CODES.REQUIRED_MISSING, path, `产品规格缺少 ${field}`);
      ok = false;
      continue;
    }
    const v = product[field];
    if (v === null && lenient) continue;
    if (!isFiniteNumber(v)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, path, `${field} 必须是有限数字(mm)`);
      ok = false;
      continue;
    }
    if (v <= 0) {
      pushError(errors, ERROR_CODES.UNIT_INVALID, path, `${field} 必须大于 0mm,实际 ${v}`);
      ok = false;
    }
  }
  if (!hasOwn(product, 'orderType')) {
    pushError(errors, ERROR_CODES.REQUIRED_MISSING, `${prefix}.orderType`, '产品规格缺少 orderType');
    ok = false;
  } else if (product.orderType === null && lenient) {
    // 排除样本允许订单类型未知
  } else if (!ORDER_TYPES.includes(product.orderType)) {
    pushError(
      errors,
      ERROR_CODES.ENUM_INVALID,
      `${prefix}.orderType`,
      `orderType "${String(product.orderType)}" 不在允许枚举 [${ORDER_TYPES.join(', ')}] 内`,
    );
    ok = false;
  }
  return ok;
}

// ---------- MeasurementValue ----------
// { value: number|null, unit: string }:value 未知用 null,unit 必须显式(契约原则 3)。
function validateMeasurements(measurements, errors, prefix = 'measurements') {
  if (!isPlainObject(measurements)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, prefix, 'measurements 必须是对象');
    return false;
  }
  let ok = true;
  for (const key of Object.keys(measurements)) {
    const mv = measurements[key];
    const path = `${prefix}.${key}`;
    if (!isPlainObject(mv)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, path, '测量值必须是 { value, unit } 对象');
      ok = false;
      continue;
    }
    if (!hasOwn(mv, 'value')) {
      pushError(errors, ERROR_CODES.REQUIRED_MISSING, `${path}.value`, '测量值缺少 value');
      ok = false;
    } else if (mv.value !== null && !isFiniteNumber(mv.value)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, `${path}.value`, 'value 必须是有限数字或 null');
      ok = false;
    }
    if (!hasOwn(mv, 'unit')) {
      pushError(errors, ERROR_CODES.REQUIRED_MISSING, `${path}.unit`, '测量值缺少单位');
      ok = false;
    } else if (!MEASUREMENT_UNITS.includes(mv.unit)) {
      pushError(
        errors,
        ERROR_CODES.UNIT_INVALID,
        `${path}.unit`,
        `单位 "${String(mv.unit)}" 不在白名单 [${MEASUREMENT_UNITS.join(', ')}] 内`,
      );
      ok = false;
    }
  }
  return ok;
}

// ---------- RawMeasurement ----------
// 原始记录:不可改写,允许时间缺失(交由清洗层显式排除,禁止静默丢弃)。
export function validateRawMeasurement(record) {
  const errors = [];
  if (!isPlainObject(record)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, 'root', 'RawMeasurement 必须是对象');
    return { ok: false, errors };
  }

  // 标识与出处
  requireString(record, 'recordId', errors, { label: '记录 ID' });
  requireString(record, 'sourceRecordId', errors, { label: '来源记录 ID' });
  requireEnum(record, 'sourceSystem', SOURCE_SYSTEMS, errors, {
    label: '来源系统',
    code: ERROR_CODES.SOURCE_UNKNOWN,
  });
  requireString(record, 'equipmentId', errors, { label: '设备 ID' });
  requireString(record, 'operationId', errors, { label: '工序 ID' });
  requireString(record, 'stationId', errors, { label: '工位 ID' });
  requireString(record, 'lineId', errors, { label: '产线 ID' });
  requireString(record, 'shiftId', errors, { label: '班次 ID' });
  for (const field of ['orderId', 'pieceId', 'kitId', 'batchId']) {
    requireNullableString(record, field, errors);
  }

  // 时间与时钟质量
  requireIso(record, 'observedAtIso', errors, { label: '观测时间' });
  requireIsoOrNull(record, 'startAtIso', errors, { label: '开始时间' });
  requireIsoOrNull(record, 'endAtIso', errors, { label: '结束时间' });
  requireIso(record, 'extractedAt', errors, { label: '导出时间' });
  requireEnum(record, 'clockQuality', CLOCK_QUALITY_VALUES, errors, { label: '时钟质量' });

  // 时长:可空;有值必须为正数(0 与负数都不是有效工序时长)
  if (requireField(record, 'durationMs', errors, { label: '时长(毫秒)' })) {
    const d = record.durationMs;
    if (d !== null) {
      if (!isFiniteNumber(d)) {
        pushError(errors, ERROR_CODES.TYPE_INVALID, 'durationMs', 'durationMs 必须是有限数字或 null(毫秒)');
      } else if (d <= 0) {
        pushError(errors, ERROR_CODES.DURATION_INVALID, 'durationMs', `durationMs 必须大于 0,实际 ${d}`);
      }
    }
  }

  // 至少一条时间线索,否则无法进入清洗(04 §2.2 数据不足须显式报告)
  const hasStart = isIsoWithTimezone(record.startAtIso);
  const hasEnd = isIsoWithTimezone(record.endAtIso);
  const hasDuration = isFiniteNumber(record.durationMs) && record.durationMs > 0;
  if (!hasStart && !hasEnd && !hasDuration) {
    pushError(
      errors,
      ERROR_CODES.TIME_MISSING,
      'startAtIso',
      '开始时间、结束时间、时长三者至少需要一个,否则无法计算工序时长',
    );
  }

  // 结束必须晚于开始(04 §5.1)
  if (hasStart && hasEnd) {
    const s = parseIsoMs(record.startAtIso);
    const e = parseIsoMs(record.endAtIso);
    if (s !== null && e !== null && e <= s) {
      pushError(
        errors,
        ERROR_CODES.TIME_ORDER_INVALID,
        'endAtIso',
        `结束时间必须晚于开始时间(${record.startAtIso} -> ${record.endAtIso})`,
      );
    }
  }

  // 产品规格
  validateProductSpec(record.product, errors, 'product');

  // 结果与缺陷
  requireEnum(record, 'result', RESULT_VALUES, errors, { label: '结果' });
  requireNullableString(record, 'defectCode', errors, { label: '缺陷码' });
  if (record.result === RESULT.FAIL && !isNonEmptyString(record.defectCode)) {
    pushError(
      errors,
      ERROR_CODES.DEFECT_CODE_MISSING,
      'defectCode',
      '结果为 FAIL 时必须给出 defectCode,否则无法归因',
    );
  }
  if (record.result !== RESULT.FAIL && isNonEmptyString(record.defectCode) && record.result === RESULT.PASS) {
    pushError(errors, ERROR_CODES.ENUM_INVALID, 'defectCode', '结果为 PASS 时不应携带 defectCode');
  }

  // 数量与单位
  if (requireField(record, 'quantity', errors, { label: '数量' })) {
    const q = record.quantity;
    if (!isFiniteNumber(q) || !Number.isInteger(q) || q <= 0) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'quantity', `quantity 必须是正整数,实际 ${String(q)}`);
    }
  }
  requireEnum(record, 'unit', QUANTITY_UNITS, errors, { label: '数量单位', code: ERROR_CODES.UNIT_INVALID });

  // 测量值与原始载荷(tolerant:允许为空对象)
  if (requireField(record, 'measurements', errors, { label: '测量值' })) {
    validateMeasurements(record.measurements, errors, 'measurements');
  }
  if (requireField(record, 'rawPayload', errors, { label: '原始载荷' }) && !isPlainObject(record.rawPayload)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, 'rawPayload', 'rawPayload 必须是对象');
  }

  return { ok: errors.length === 0, errors };
}

// ---------- OperationObservation ----------
export function validateOperationObservation(observation) {
  const errors = [];
  if (!isPlainObject(observation)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, 'root', 'OperationObservation 必须是对象');
    return { ok: false, errors };
  }

  requireString(observation, 'observationId', errors, { label: '观测 ID' });
  requireString(observation, 'cleaningRulesVersion', errors, { label: '清洗规则版本' });
  // 设备/工序/班次:纳入样本必须完整;排除样本可能取自残缺原始记录,允许 null
  if (observation.included === true) {
    requireString(observation, 'equipmentId', errors, { label: '设备 ID' });
    requireString(observation, 'operationId', errors, { label: '工序 ID' });
    requireString(observation, 'shiftId', errors, { label: '班次 ID' });
  } else {
    requireNullableString(observation, 'equipmentId', errors, { label: '设备 ID' });
    requireNullableString(observation, 'operationId', errors, { label: '工序 ID' });
    requireNullableString(observation, 'shiftId', errors, { label: '班次 ID' });
  }

  // 溯源:每个观测必须指回至少一条原始记录(禁止无源样本)
  if (requireField(observation, 'rawRecordIds', errors, { label: '原始记录 ID 列表' })) {
    const ids = observation.rawRecordIds;
    if (!Array.isArray(ids) || ids.length === 0) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'rawRecordIds', 'rawRecordIds 必须是非空数组');
    } else if (!ids.every(isNonEmptyString)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'rawRecordIds', 'rawRecordIds 每项必须是非空字符串');
    }
  }

  // 产品规格:纳入样本必须完整,排除样本允许维度未知
  validateProductSpec(observation.product, errors, 'product', { lenient: observation.included !== true });

  // 时间:纳入样本时必须有完整带时区的起止时间;
  // 排除样本允许缺时间或保留"坏数据原样"(例如结束早于开始),因为排除清单本身就是证据。
  const mustHaveTime = observation.included === true;
  const startOk = mustHaveTime
    ? requireIso(observation, 'startAtIso', errors, { label: '开始时间' })
    : requireIsoOrNull(observation, 'startAtIso', errors, { label: '开始时间' });
  const endOk = mustHaveTime
    ? requireIso(observation, 'endAtIso', errors, { label: '结束时间' })
    : requireIsoOrNull(observation, 'endAtIso', errors, { label: '结束时间' });
  if (mustHaveTime && startOk && endOk) {
    const s = parseIsoMs(observation.startAtIso);
    const e = parseIsoMs(observation.endAtIso);
    if (s !== null && e !== null && e <= s) {
      pushError(
        errors,
        ERROR_CODES.TIME_ORDER_INVALID,
        'endAtIso',
        `结束时间必须晚于开始时间(${observation.startAtIso} -> ${observation.endAtIso})`,
      );
    } else if (s !== null && e !== null) {
      // durationSeconds 与时间跨度一致性(容差 1s,允许毫秒截断)
      const span = (e - s) / 1000;
      if (isFiniteNumber(observation.durationSeconds) && Math.abs(span - observation.durationSeconds) > 1) {
        pushError(
          errors,
          ERROR_CODES.DURATION_SPAN_MISMATCH,
          'durationSeconds',
          `durationSeconds(${observation.durationSeconds}) 与起止时间跨度(${span.toFixed(3)}s)不一致`,
        );
      }
    }
  }

  // 时长:纳入样本必须非负且为正;排除样本允许记录真实的负跨度(坏数据原样留证,不做静默钳制)
  if (observation.included === true) {
    requireNonNegativeNumber(observation, 'durationSeconds', errors, { label: '时长(秒)' });
  } else if (requireField(observation, 'durationSeconds', errors, { label: '时长(秒)' })) {
    if (!isFiniteNumber(observation.durationSeconds)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'durationSeconds', 'durationSeconds 必须是有限数字');
    }
  }
  if (isFiniteNumber(observation.durationSeconds) && observation.durationSeconds === 0) {
    // 纳入样本的观测不可能 0 秒;被排除的观测允许 0(例如时间缺失)
    if (observation.included === true) {
      pushError(errors, ERROR_CODES.DURATION_INVALID, 'durationSeconds', '纳入样本的 durationSeconds 不能为 0');
    }
  }
  requireNonNegativeNumber(observation, 'interruptionSeconds', errors, { label: '中断时长(秒)' });
  requireNonNegativeNumber(observation, 'setupSeconds', errors, { label: '换型时长(秒)' });

  // 有效加工时长不得为负:时长 - 中断 - 换型 >= 0(禁止静默钳制,故用错误报出)
  if (
    mustHaveTime &&
    isFiniteNumber(observation.durationSeconds) &&
    observation.durationSeconds > 0 &&
    isFiniteNumber(observation.interruptionSeconds) &&
    isFiniteNumber(observation.setupSeconds)
  ) {
    const pure = observation.durationSeconds - observation.interruptionSeconds - observation.setupSeconds;
    if (pure < 0) {
      pushError(
        errors,
        ERROR_CODES.DURATION_INVALID,
        'durationSeconds',
        `净加工时长(${pure.toFixed(3)}s)为负:中断+换型超过总时长`,
      );
    }
  }

  requireBoolean(observation, 'included', errors, { label: '是否纳入样本' });
  requireBoolean(observation, 'censored', errors, { label: '是否截断' });
  requireNullableString(observation, 'exclusionReason', errors, { label: '排除原因' });
  requireNullableString(observation, 'reworkOfObservationId', errors, { label: '返工原观测 ID' });
  requireNullableString(observation, 'defectCode', errors, { label: '缺陷码' });

  // 纳入与排除原因互斥:排除必须给原因(禁止静默丢弃),纳入不得带原因
  if (observation.included === false) {
    if (!isNonEmptyString(observation.exclusionReason)) {
      pushError(
        errors,
        ERROR_CODES.EXCLUSION_REASON_MISSING,
        'exclusionReason',
        'included=false 时必须给出 exclusionReason',
      );
    }
  } else if (observation.included === true && isNonEmptyString(observation.exclusionReason)) {
    pushError(
      errors,
      ERROR_CODES.EXCLUSION_REASON_UNEXPECTED,
      'exclusionReason',
      'included=true 时不应携带 exclusionReason',
    );
  }

  // 质检布尔:未知用 null(契约原则 6)
  if (requireField(observation, 'qualityPass', errors, { label: '质检通过' })) {
    const q = observation.qualityPass;
    if (q !== null && typeof q !== 'boolean') {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'qualityPass', 'qualityPass 必须是布尔值或 null');
    }
  }

  // 截断观测不得进入拟合样本(04 §5.2)
  if (observation.censored === true && observation.included === true) {
    pushError(errors, ERROR_CODES.ENUM_INVALID, 'censored', 'censored=true 的观测不得 included=true');
  }

  return { ok: errors.length === 0, errors };
}

// ---------- CalibrationDataset ----------
export function validateCalibrationDataset(dataset) {
  const errors = [];
  if (!isPlainObject(dataset)) {
    pushError(errors, ERROR_CODES.TYPE_INVALID, 'root', 'CalibrationDataset 必须是对象');
    return { ok: false, errors };
  }

  requireString(dataset, 'datasetId', errors, { label: '数据集 ID' });
  requireString(dataset, 'cleaningRulesVersion', errors, { label: '清洗规则版本' });
  requireString(dataset, 'inputDigest', errors, { label: '输入摘要' });

  // schema 版本:主版本必须受支持
  if (requireField(dataset, 'schemaVersion', errors, { label: 'schema 版本' })) {
    const v = dataset.schemaVersion;
    if (!isNonEmptyString(v) || !/^\d+\.\d+$/.test(v)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'schemaVersion', 'schemaVersion 必须是 "主.次" 形式,如 1.0');
    } else if (Number(v.split('.')[0]) !== SUPPORTED_SCHEMA_MAJOR) {
      pushError(
        errors,
        ERROR_CODES.VERSION_UNSUPPORTED,
        'schemaVersion',
        `不支持的主版本 ${v},本校验器支持 ${SUPPORTED_SCHEMA_MAJOR}.x`,
      );
    }
  }

  requireIso(dataset, 'extractedAt', errors, { label: '导出时间' });

  // 来源系统:非空、去重、白名单
  if (requireField(dataset, 'sourceSystems', errors, { label: '来源系统' })) {
    const list = dataset.sourceSystems;
    if (!Array.isArray(list) || list.length === 0) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'sourceSystems', 'sourceSystems 必须是非空数组');
    } else {
      const seen = new Set();
      for (const s of list) {
        if (!SOURCE_SYSTEMS.includes(s)) {
          pushError(
            errors,
            ERROR_CODES.SOURCE_UNKNOWN,
            'sourceSystems',
            `未知来源系统 "${String(s)}",允许值 [${SOURCE_SYSTEMS.join(', ')}]`,
          );
        }
        if (seen.has(s)) {
          pushError(errors, ERROR_CODES.SOURCE_DUPLICATE, 'sourceSystems', `来源系统重复:"${String(s)}"`);
        }
        seen.add(s);
      }
    }
  }

  // 计数:非负整数,且样本数与记录数不矛盾
  const counts = ['rawRecordCount', 'includedObservationCount', 'excludedObservationCount'];
  let countsOk = true;
  for (const field of counts) {
    if (!requireField(dataset, field, errors, { label: field })) {
      countsOk = false;
      continue;
    }
    const v = dataset[field];
    if (!isFiniteNumber(v) || !Number.isInteger(v) || v < 0) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, field, `${field} 必须是非负整数,实际 ${String(v)}`);
      countsOk = false;
    }
  }
  if (countsOk) {
    const raw = dataset.rawRecordCount;
    const inc = dataset.includedObservationCount;
    const exc = dataset.excludedObservationCount;
    if (raw === 0 && inc + exc !== 0) {
      pushError(
        errors,
        ERROR_CODES.COUNT_INCONSISTENT,
        'includedObservationCount',
        `原始记录为 0 时样本数必须为 0,实际 纳入 ${inc} / 排除 ${exc}`,
      );
    }
    if (raw > 0 && inc + exc === 0) {
      pushError(
        errors,
        ERROR_CODES.COUNT_INCONSISTENT,
        'excludedObservationCount',
        '原始记录非 0 但纳入与排除样本都为 0:存在静默丢弃',
      );
    }
  }

  // 参数集引用(允许为空,但必须是字符串数组)
  if (requireField(dataset, 'parameterSetIds', errors, { label: '参数集 ID 列表' })) {
    const ids = dataset.parameterSetIds;
    if (!Array.isArray(ids) || !ids.every(isNonEmptyString)) {
      pushError(errors, ERROR_CODES.TYPE_INVALID, 'parameterSetIds', 'parameterSetIds 必须是非空字符串数组');
    }
  }

  return { ok: errors.length === 0, errors };
}

// ---------- 批量校验(便于导入器/清洗层一次报全) ----------
export function validateRawMeasurements(records) {
  const list = Array.isArray(records) ? records : [];
  const results = list.map((r, i) => ({ index: i, ...validateRawMeasurement(r) }));
  const errors = [];
  for (const r of results) {
    for (const e of r.errors) errors.push({ ...e, index: r.index });
  }
  return { ok: errors.length === 0, results, errors };
}

export function validateOperationObservations(observations) {
  const list = Array.isArray(observations) ? observations : [];
  const results = list.map((o, i) => ({ index: i, ...validateOperationObservation(o) }));
  const errors = [];
  for (const r of results) {
    for (const e of r.errors) errors.push({ ...e, index: r.index });
  }
  return { ok: errors.length === 0, results, errors };
}
