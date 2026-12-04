// 数据可用性审计(DT-301)。
// 依据 04-离线校准与效果验证详细设计 第 2 章(数据边界)、第 4.3 节(最小补采字段)、
// 第 6.4 节(样本不足须报告无法验证)与第 16 章验收清单("无法验证项如实报告")。
//
// 审计目标不是"给数据打分",而是在校准之前回答四个问题:
//   1. 必填字段到底覆盖了多少(逐字段覆盖率,而不是笼统一句"数据不全");
//   2. 样本量够不够拟合(不足时不得给通过结论);
//   3. 时间范围覆盖多长(回放一个真实班次至少需要跨班数据);
//   4. 设备 / 工序 / 厚度分组是否有空洞(只有单一厚度的样本不能声称覆盖全线)。
// 任何缺口都进 gaps 清单并带上可执行提示(补采哪个字段 / 补采多少样本),
// 空集合一律 level=NONE、ok=false,绝不因为"没有错误"就当成通过。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO,直接吃 RawMeasurement 数组(字段可残缺)。

export const AVAILABILITY_LEVELS = Object.freeze({
  NONE: 'NONE', // 无可用记录
  INSUFFICIENT: 'INSUFFICIENT', // 字段覆盖率或样本量不达标,无法校准
  PARTIAL: 'PARTIAL', // 主指标达标,但分组/时间跨度有空洞,只能做局部校准
  SUFFICIENT: 'SUFFICIENT', // 满足全部要求
});

export const AVAILABILITY_CODES = Object.freeze({
  INPUT_INVALID: 'CAL_AVAIL_INPUT_INVALID',
  NO_RECORDS: 'CAL_AVAIL_NO_RECORDS',
  REQUIRED_FIELD_MISSING: 'CAL_AVAIL_REQUIRED_FIELD_MISSING',
  COVERAGE_LOW: 'CAL_AVAIL_COVERAGE_LOW',
  SAMPLE_LOW: 'CAL_AVAIL_SAMPLE_LOW',
  TIME_RANGE_MISSING: 'CAL_AVAIL_TIME_RANGE_MISSING',
  TIME_SPAN_LOW: 'CAL_AVAIL_TIME_SPAN_LOW',
  GROUP_EMPTY: 'CAL_AVAIL_GROUP_EMPTY',
  GROUP_SAMPLE_LOW: 'CAL_AVAIL_GROUP_SAMPLE_LOW',
});

// 默认要求:字段取自 04 §4.3 最小补采字段(去掉 orderId/batchId 等可空维度的强制要求)
export const DEFAULT_REQUIREMENTS = Object.freeze({
  requiredFields: Object.freeze([
    'equipmentId',
    'operationId',
    'startAtIso',
    'endAtIso',
    'shiftId',
    'product.thicknessMm',
    'product.widthMm',
    'product.heightMm',
    'product.orderType',
  ]),
  minSamples: 20,
  minCoverage: 0.9,
  minSpanHours: 4,
  groupFields: Object.freeze(['equipmentId', 'operationId', 'product.thicknessMm']),
  groupMinSamples: 5,
  maxListedSamples: 5,
});

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// 点路径取值:支持 "product.thicknessMm" 这类嵌套字段
function readPath(obj, path) {
  const parts = String(path).split('.');
  let cur = obj;
  for (const part of parts) {
    if (!isPlainObject(cur) && !Array.isArray(cur)) return undefined;
    if (!has(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

// 字段"有值"的判定:undefined / null / 空串 / NaN 都算缺失。
// 数字 0 与布尔 false 是合法取值,不能按假值处理(否则 0mm 厚度会被误判缺失)。
function hasUsableValue(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === 'object';
}

function recordKeyOf(record, index) {
  if (isPlainObject(record)) {
    if (isNonEmptyString(record.recordId)) return record.recordId;
    if (isNonEmptyString(record.sourceRecordId)) return record.sourceRecordId;
  }
  return `#idx${index}`;
}

const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})$/;

function isIsoMs(value) {
  if (typeof value !== 'string' || !ISO_WITH_TZ.test(value)) return false;
  return Number.isFinite(Date.parse(value));
}

// 取"这条记录代表的时间点":优先开始时间,退化到观测时间(用于时间范围统计)
function timeMsOf(record) {
  for (const field of ['startAtIso', 'observedAtIso', 'endAtIso']) {
    const v = record[field];
    if (isIsoMs(v)) return Date.parse(v);
  }
  return null;
}

function normalizeRequirements(requirements) {
  const r = isPlainObject(requirements) ? requirements : {};
  const fields =
    Array.isArray(r.requiredFields) && r.requiredFields.length > 0
      ? r.requiredFields.filter(isNonEmptyString)
      : DEFAULT_REQUIREMENTS.requiredFields.slice();
  const groupFields =
    Array.isArray(r.groupFields) && r.groupFields.length > 0
      ? r.groupFields.filter(isNonEmptyString)
      : DEFAULT_REQUIREMENTS.groupFields.slice();
  const num = (v, fallback) => (isNum(v) ? v : fallback);
  return {
    requiredFields: fields,
    minSamples: Math.max(0, num(r.minSamples, DEFAULT_REQUIREMENTS.minSamples)),
    // 覆盖率阈值必须落在 [0,1],否则审计结论无意义
    minCoverage: Math.min(1, Math.max(0, num(r.minCoverage, DEFAULT_REQUIREMENTS.minCoverage))),
    minSpanHours: Math.max(0, num(r.minSpanHours, DEFAULT_REQUIREMENTS.minSpanHours)),
    groupFields,
    groupMinSamples: Math.max(1, num(r.groupMinSamples, DEFAULT_REQUIREMENTS.groupMinSamples)),
    maxListedSamples: Math.max(1, num(r.maxListedSamples, DEFAULT_REQUIREMENTS.maxListedSamples)),
  };
}

function emptyResult(requirements, errors, level) {
  return {
    ok: false,
    level,
    recordCount: 0,
    usableCount: 0,
    sample: { count: 0, minSamples: requirements.minSamples, sufficient: false, shortfall: requirements.minSamples },
    timeRange: null,
    fields: [],
    missingFields: [],
    groups: [],
    gaps: [],
    requirements,
    errors,
    verdict: level === AVAILABILITY_LEVELS.NONE ? '数据为空,无法验证' : '数据不足,无法验证',
  };
}

/**
 * 审计原始记录的数据可用性。
 *
 * @param {object[]} rawRecords RawMeasurement 数组(字段允许残缺,残缺本身就是审计对象)
 * @param {object} [requirements] 覆盖 DEFAULT_REQUIREMENTS 的要求
 * @returns {object} 审计报告,含 level / ok / gaps / fields / groups / timeRange
 */
export function auditDataAvailability(rawRecords, requirements) {
  const req = normalizeRequirements(requirements);
  const errors = [];

  if (!Array.isArray(rawRecords)) {
    errors.push({
      code: AVAILABILITY_CODES.INPUT_INVALID,
      field: 'rawRecords',
      message: '原始记录必须是数组,数组以外的输入无法审计',
    });
    const res = emptyResult(req, errors, AVAILABILITY_LEVELS.NONE);
    res.gaps = [{ code: AVAILABILITY_CODES.INPUT_INVALID, field: 'rawRecords', message: '输入不是数组', hint: '传入 RawMeasurement 数组' }];
    return res;
  }
  if (rawRecords.length === 0) {
    errors.push({
      code: AVAILABILITY_CODES.NO_RECORDS,
      field: 'rawRecords',
      message: '没有任何原始记录,数据不足,无法验证(不得报告为通过)',
    });
    const res = emptyResult(req, errors, AVAILABILITY_LEVELS.NONE);
    res.gaps = [
      {
        code: AVAILABILITY_CODES.NO_RECORDS,
        field: 'rawRecords',
        message: '数据集为空,无样本可审计',
        hint: '按 04 §4.3 补采至少一个班次的工序级记录',
      },
    ];
    return res;
  }

  const records = rawRecords;
  const total = records.length;
  const gaps = [];
  const keys = records.map((r, i) => recordKeyOf(r, i));

  // ---------- 1. 逐字段覆盖率 ----------
  const fields = req.requiredFields.map((field) => {
    let present = 0;
    const missingSamples = [];
    for (let i = 0; i < total; i++) {
      const value = isPlainObject(records[i]) ? readPath(records[i], field) : undefined;
      if (hasUsableValue(value)) {
        present += 1;
      } else if (missingSamples.length < req.maxListedSamples) {
        missingSamples.push(keys[i]);
      }
    }
    const coverage = total > 0 ? present / total : 0;
    const meetsMinCoverage = coverage >= req.minCoverage - 1e-12;
    if (!meetsMinCoverage) {
      const code = present === 0 ? AVAILABILITY_CODES.REQUIRED_FIELD_MISSING : AVAILABILITY_CODES.COVERAGE_LOW;
      gaps.push({
        code,
        field,
        message:
          present === 0
            ? `必填字段 ${field} 全缺失(0/${total})`
            : `必填字段 ${field} 覆盖率 ${(coverage * 100).toFixed(2)}% 低于要求 ${(req.minCoverage * 100).toFixed(0)}%`,
        hint: `补采字段 ${field},至少补 ${Math.max(0, Math.ceil(req.minCoverage * total) - present)} 条记录`,
        presentCount: present,
        missingCount: total - present,
        coverage,
      });
    }
    return {
      field,
      presentCount: present,
      missingCount: total - present,
      coverage,
      meetsMinCoverage,
      missingSamples,
    };
  });

  // ---------- 2. 样本量 ----------
  // "可用样本"= 记录了未同步时钟也不拒绝,只要求能取到时长线索;
  // 这里只统计字段完整度,真正的样本有效性由清洗层判定(职责分离)。
  const usableCount = records.filter((r) => isPlainObject(r)).length;
  const sample = {
    count: usableCount,
    minSamples: req.minSamples,
    sufficient: usableCount >= req.minSamples,
    shortfall: Math.max(0, req.minSamples - usableCount),
  };
  if (!sample.sufficient) {
    gaps.push({
      code: AVAILABILITY_CODES.SAMPLE_LOW,
      field: 'sampleCount',
      message: `样本量 ${usableCount} 少于要求 ${req.minSamples},拟合不可信`,
      hint: `至少再补采 ${sample.shortfall} 条工序级记录`,
      presentCount: usableCount,
      missingCount: sample.shortfall,
      coverage: req.minSamples > 0 ? usableCount / req.minSamples : 0,
    });
  }

  // ---------- 3. 时间范围 ----------
  let minMs = null;
  let maxMs = null;
  let noTimeCount = 0;
  for (const r of records) {
    const ms = isPlainObject(r) ? timeMsOf(r) : null;
    if (ms === null) {
      noTimeCount += 1;
      continue;
    }
    if (minMs === null || ms < minMs) minMs = ms;
    if (maxMs === null || ms > maxMs) maxMs = ms;
  }
  let timeRange = null;
  if (minMs !== null && maxMs !== null) {
    const spanMs = maxMs - minMs;
    const spanHours = spanMs / 3600000;
    timeRange = {
      startIso: new Date(minMs).toISOString(),
      endIso: new Date(maxMs).toISOString(),
      spanMs,
      spanHours,
      recordsWithoutTime: noTimeCount,
    };
    if (spanHours < req.minSpanHours) {
      gaps.push({
        code: AVAILABILITY_CODES.TIME_SPAN_LOW,
        field: 'startAtIso',
        message: `时间跨度 ${spanHours.toFixed(2)}h 小于要求 ${req.minSpanHours}h,不足以回放一个班次`,
        hint: `补采跨班记录,至少补足 ${req.minSpanHours}h`,
        presentCount: 0,
        missingCount: 0,
        coverage: req.minSpanHours > 0 ? spanHours / req.minSpanHours : 0,
      });
    }
  } else {
    gaps.push({
      code: AVAILABILITY_CODES.TIME_RANGE_MISSING,
      field: 'startAtIso',
      message: '所有记录都取不到带时区的时间,无法确定数据时间范围',
      hint: '补采 startAtIso / observedAtIso(ISO 8601 带时区)',
      presentCount: 0,
      missingCount: total,
      coverage: 0,
    });
  }

  // ---------- 4. 分组覆盖 ----------
  const groups = req.groupFields.map((field) => {
    const counts = new Map();
    let unassigned = 0;
    for (const r of records) {
      const value = isPlainObject(r) ? readPath(r, field) : undefined;
      if (!hasUsableValue(value)) {
        unassigned += 1;
        continue;
      }
      const key = String(value);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const levels = Array.from(counts.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([key, count]) => ({ key, count, sufficient: count >= req.groupMinSamples }));
    const lowLevels = levels.filter((x) => !x.sufficient);
    if (levels.length === 0) {
      gaps.push({
        code: AVAILABILITY_CODES.GROUP_EMPTY,
        field,
        message: `分组字段 ${field} 没有任何有效取值,无法按此维度分组`,
        hint: `补采 ${field}`,
        levelCount: 0,
        lowLevelCount: 0,
      });
    } else if (lowLevels.length > 0) {
      gaps.push({
        code: AVAILABILITY_CODES.GROUP_SAMPLE_LOW,
        field,
        message: `分组字段 ${field} 有 ${lowLevels.length}/${levels.length} 个分组样本少于 ${req.groupMinSamples}`,
        hint: `为分组 ${lowLevels.map((x) => x.key).join(', ')} 补采样本`,
        levelCount: levels.length,
        lowLevelCount: lowLevels.length,
      });
    }
    return {
      field,
      levelCount: levels.length,
      unassignedCount: unassigned,
      groupMinSamples: req.groupMinSamples,
      allLevelsSufficient: levels.length > 0 && lowLevels.length === 0,
      levels,
    };
  });

  // ---------- 5. 结论分级 ----------
  const missingFields = fields.filter((f) => !f.meetsMinCoverage).map((f) => f.field);
  const fieldOk = missingFields.length === 0;
  const groupOk = groups.every((g) => g.allLevelsSufficient);
  const timeOk = timeRange !== null && timeRange.spanHours >= req.minSpanHours;

  let level = AVAILABILITY_LEVELS.SUFFICIENT;
  if (!fieldOk || !sample.sufficient) {
    level = AVAILABILITY_LEVELS.INSUFFICIENT;
  } else if (!groupOk || !timeOk) {
    level = AVAILABILITY_LEVELS.PARTIAL;
  }

  const ok = level === AVAILABILITY_LEVELS.SUFFICIENT;
  // 无法通过的项必须进 errors,便于上层报告直接引用"不能验证的部分"(04 §13 第 10 条)
  if (!ok) {
    for (const gap of gaps) {
      errors.push({ code: gap.code, field: gap.field, message: gap.message });
    }
  }

  return {
    ok,
    level,
    recordCount: total,
    usableCount,
    sample,
    timeRange,
    fields,
    missingFields,
    groups,
    gaps,
    requirements: req,
    errors,
    // 报告用一句可直接落盘的结论,避免上层各写一套话术
    verdict: ok
      ? `数据可用:${total} 条记录,时间跨度 ${timeRange ? timeRange.spanHours.toFixed(2) : 0}h,满足校准要求`
      : `数据不足,无法验证:${gaps.length} 项缺口(等级 ${level})`,
  };
}
