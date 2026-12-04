// 工序观测清洗(DT-304)。
// 依据 04-离线校准与效果验证详细设计 第 5 章(清洗规则)与第 3.2 节(OperationObservation),
// 把 RawMeasurement 原始记录加工成可拟合的工序观测,并产出可复现的清洗报告。
//
// 清洗规则(与 04 §5 一一对应):
//   R1 时间带时区,统一 ISO 8601;无时区时间按规则拒绝或显式假设时区并留痕       §5.1
//   R2 结束必须晚于开始,等价于 duration 必须为正                                §5.1
//   R3 未同步时钟标记低质量,默认不进入样本(可配置)                             §5.1
//   R4 长中断拆分或单独记录,绝不把中断时间算成加工时间                          §5.1
//   R5 未完成记录 censored,永不进入拟合样本                                     §5.2
//   R6 返工记录与原工序关联,不当独立正常样本                                   §5.2
//   R7 换型时间独立于纯加工时间(单独字段 + 报告汇总)                           §5.2
//   R8 同一片多次测量不当独立样本                                               §5.2
//   R9 演示压缩时间不得混入真实工时(DEMO 来源 / timeScale != 1 直接排除)        §5.1
//   R10 禁止静默丢弃:每条原始记录都必须出现在观测或排除清单里                    §5.4
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO。

import { CLOCK_QUALITY, RESULT, DEMO_SOURCE_SYSTEMS } from './schema.js';

export const CLEANING_RULES_VERSION = 'clean-v1';

// 排除原因枚举(报告与拟合两侧共用,变更需升 rulesVersion)
export const EXCLUSION_REASONS = Object.freeze({
  RAW_INVALID: 'RAW_INVALID', // 原始记录不是对象
  DEMO_COMPRESSED_TIME: 'DEMO_COMPRESSED_TIME', // 演示压缩时间混入
  TIME_MISSING: 'TIME_MISSING', // 时间线索完全缺失,无法计算工时
  TIME_INVALID: 'TIME_INVALID', // 时间无法解析
  TIME_NO_TIMEZONE: 'TIME_NO_TIMEZONE', // 时间无时区且未授权假设
  TIME_END_NOT_AFTER_START: 'TIME_END_NOT_AFTER_START', // 结束不晚于开始 / 负时长
  CENSORED_NO_END: 'CENSORED_NO_END', // 未完成(有开始无结束)
  CENSORED_FLAGGED: 'CENSORED_FLAGGED', // 来源显式标记未完成
  CLOCK_UNSYNCED: 'CLOCK_UNSYNCED', // 时钟未同步
  CLOCK_UNKNOWN: 'CLOCK_UNKNOWN', // 时钟质量未知
  DURATION_TOO_SHORT: 'DURATION_TOO_SHORT',
  DURATION_TOO_LONG: 'DURATION_TOO_LONG',
  PURE_DURATION_NON_POSITIVE: 'PURE_DURATION_NON_POSITIVE', // 中断+换型吃满时长
  DEFECT_CODE_MISSING: 'DEFECT_CODE_MISSING', // FAIL 无缺陷码,不可归因
  RESULT_UNKNOWN: 'RESULT_UNKNOWN',
  DUPLICATE_PIECE_MEASUREMENT: 'DUPLICATE_PIECE_MEASUREMENT', // 同一片重复测量
  REWORK: 'REWORK', // 按规则剔除返工(默认不剔除,只关联)
});

export const WARNING_CODES = Object.freeze({
  TIMEZONE_ASSUMED: 'TIMEZONE_ASSUMED',
  START_DERIVED: 'START_DERIVED',
  END_DERIVED: 'END_DERIVED',
  END_FROM_DURATION_OVERRIDDEN: 'END_FROM_DURATION_OVERRIDDEN',
  INTERRUPTION_NOT_SPLIT: 'INTERRUPTION_NOT_SPLIT',
  REWORK_TARGET_MISSING: 'REWORK_TARGET_MISSING',
  SPLIT_MIN_DURATION: 'SPLIT_MIN_DURATION',
  DURATION_MISMATCH: 'DURATION_MISMATCH',
  RAW_NOT_ACCOUNTED: 'RAW_NOT_ACCOUNTED',
});

// 默认规则:保守取值,宁可少样本也不引入偏差
export const DEFAULT_CLEANING_RULES = Object.freeze({
  rulesVersion: CLEANING_RULES_VERSION,
  minDurationSeconds: 1, // 低于 1s 视为误触发/重复扫描
  maxDurationSeconds: 4 * 3600, // 超过 4h 视为跨班/漏记
  longInterruptionSeconds: 600, // 超过 10min 中断:拆分或单独记录
  includeUnsyncedClock: false, // 未同步时钟默认不进样本
  includeUnknownClock: false, // 时钟质量未知默认不进样本
  includeUnknownResult: true, // 结果未知可保留(只影响 qualityPass)
  excludeRework: false, // 返工默认关联但不剔除
  keepDuplicateMeasurements: false, // 同一片多次测量只留最早一条
  assumeTimezoneOffsetMinutes: null, // 未授权时不猜时区
});

// ---------- 归一化规则 ----------

export function normalizeCleaningRules(rules) {
  const r = { ...DEFAULT_CLEANING_RULES, ...(rules || {}) };
  const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const out = {
    rulesVersion:
      typeof r.rulesVersion === 'string' && r.rulesVersion.trim() !== ''
        ? r.rulesVersion
        : DEFAULT_CLEANING_RULES.rulesVersion,
    minDurationSeconds: Math.max(0, num(r.minDurationSeconds, DEFAULT_CLEANING_RULES.minDurationSeconds)),
    maxDurationSeconds: Math.max(
      num(r.minDurationSeconds, DEFAULT_CLEANING_RULES.minDurationSeconds),
      num(r.maxDurationSeconds, DEFAULT_CLEANING_RULES.maxDurationSeconds),
    ),
    longInterruptionSeconds: Math.max(
      0,
      num(r.longInterruptionSeconds, DEFAULT_CLEANING_RULES.longInterruptionSeconds),
    ),
    includeUnsyncedClock: r.includeUnsyncedClock === true,
    includeUnknownClock: r.includeUnknownClock === true,
    includeUnknownResult: r.includeUnknownResult !== false,
    excludeRework: r.excludeRework === true,
    keepDuplicateMeasurements: r.keepDuplicateMeasurements === true,
    assumeTimezoneOffsetMinutes:
      typeof r.assumeTimezoneOffsetMinutes === 'number' && Number.isFinite(r.assumeTimezoneOffsetMinutes)
        ? r.assumeTimezoneOffsetMinutes
        : null,
  };
  return out;
}

// ---------- 时间处理 ----------

const NAIVE_ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)$/;
const WITH_TZ_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/;

function isValidIso(value) {
  if (typeof value !== 'string' || !WITH_TZ_ISO.test(value)) return false;
  if (!Number.isFinite(Date.parse(value))) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const probe = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    probe.getUTCFullYear() === Number(m[1]) &&
    probe.getUTCMonth() === Number(m[2]) - 1 &&
    probe.getUTCDate() === Number(m[3])
  );
}

function offsetSuffix(minutes) {
  if (minutes === 0) return '+00:00';
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

// 解析单个时间戳:返回 { ms, iso, state }
// state: 'ok' | 'missing' | 'naive' | 'invalid'
export function resolveTimestamp(value, rules) {
  if (value === null || value === undefined || value === '') {
    return { ms: null, iso: null, state: 'missing', assumed: false };
  }
  if (typeof value !== 'string') {
    return { ms: null, iso: null, state: 'invalid', assumed: false };
  }
  const trimmed = value.trim();
  if (trimmed === '') return { ms: null, iso: null, state: 'missing', assumed: false };

  if (isValidIso(trimmed)) {
    return { ms: Date.parse(trimmed), iso: trimmed, state: 'ok', assumed: false };
  }

  const naive = NAIVE_ISO.exec(trimmed);
  if (naive) {
    if (rules.assumeTimezoneOffsetMinutes === null) {
      return { ms: null, iso: null, state: 'naive', assumed: false };
    }
    const iso = `${naive[1]}T${naive[2]}${offsetSuffix(rules.assumeTimezoneOffsetMinutes)}`;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return { ms: null, iso: null, state: 'invalid', assumed: false };
    return { ms, iso, state: 'ok', assumed: true };
  }

  return { ms: null, iso: null, state: 'invalid', assumed: false };
}

function offsetOfIso(iso) {
  if (typeof iso !== 'string') return null;
  const m = /(Z|[+-]\d{2}:?\d{2})$/.exec(iso);
  if (!m) return null;
  if (m[1] === 'Z') return 0;
  const sign = m[1][0] === '-' ? -1 : 1;
  const digits = m[1].replace(':', '').slice(1);
  return sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4)));
}

// 输出时间:毫秒值与原值一致时原样保留(可追溯),派生值沿用参考时间的时区写法
function toIso(ms, referenceIso) {
  if (
    typeof referenceIso === 'string' &&
    isValidIso(referenceIso) &&
    Date.parse(referenceIso) === ms
  ) {
    return referenceIso;
  }
  const off = offsetOfIso(referenceIso);
  if (off === null) return new Date(ms).toISOString();
  const d = new Date(ms + off * 60000);
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const body =
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
  return `${body}${offsetSuffix(off)}`;
}

const round3 = (v) => Math.round(v * 1000) / 1000;

// ---------- 从原始记录里读可选补采字段 ----------

function readRaw(raw, key) {
  if (!raw || typeof raw !== 'object') return undefined;
  const payload = raw.rawPayload;
  if (payload && typeof payload === 'object' && payload[key] !== undefined) return payload[key];
  return raw[key];
}

function readNumber(raw, key) {
  const v = readRaw(raw, key);
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function readString(raw, key) {
  const v = readRaw(raw, key);
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function productOf(raw) {
  const p = (raw && raw.product) || {};
  const pick = (k) => (typeof p[k] === 'number' && Number.isFinite(p[k]) ? p[k] : null);
  return {
    thicknessMm: pick('thicknessMm'),
    widthMm: pick('widthMm'),
    heightMm: pick('heightMm'),
    orderType: typeof p.orderType === 'string' && p.orderType.trim() !== '' ? p.orderType : null,
  };
}

// 原始记录的稳定标识:优先 recordId,缺失时退化为来源行号,保证可对账
function rawKey(raw, index) {
  const id = raw && typeof raw.recordId === 'string' && raw.recordId.trim() !== '' ? raw.recordId : null;
  if (id) return id;
  const row = raw && raw.rawPayload && raw.rawPayload.csvRow;
  return row ? `#row${row}` : `#idx${index}`;
}

// ---------- 主入口 ----------

/**
 * @param {Array<object>} rawRecords RawMeasurement 数组
 * @param {object} [rules] 清洗规则(见 DEFAULT_CLEANING_RULES)
 * @returns {{ observations: object[], report: object }}
 */
export function cleanObservations(rawRecords, rules) {
  const r = normalizeCleaningRules(rules);
  const inputs = Array.isArray(rawRecords) ? rawRecords : [];
  const warnings = [];
  const interruptions = [];
  const exclusionCounts = Object.create(null);
  const observations = [];
  const idCounts = new Map();
  const seenPiece = new Map(); // "pieceId|operationId" -> 首个样本的 rawKey
  let splitCount = 0;
  let setupCount = 0;
  let setupSecondsTotal = 0;
  let interruptionCount = 0;
  let interruptionSecondsTotal = 0;

  const quality = {
    clockSynced: 0,
    clockUnsynced: 0,
    clockUnknown: 0,
    timeMissing: 0,
    timeInvalid: 0,
    timeNoTimezone: 0,
    derivedEnd: 0,
    derivedStart: 0,
    demoCompressed: 0,
    missingDefectCode: 0,
    invalidRaw: 0,
  };

  const bump = (reason) => {
    exclusionCounts[reason] = (exclusionCounts[reason] || 0) + 1;
  };

  const nextObservationId = (base) => {
    const seed = `OBS:${base}`;
    const n = (idCounts.get(seed) || 0) + 1;
    idCounts.set(seed, n);
    return n === 1 ? seed : `${seed}#${n}`;
  };

  // 按开始时间稳定排序(同一开始时间按 recordId),保证清洗结果可复现
  const indexed = inputs.map((raw, index) => ({ raw, index }));
  indexed.sort((a, b) => {
    const ta = readString(a.raw, 'startAtIso') || '';
    const tb = readString(b.raw, 'startAtIso') || '';
    if (ta !== tb) return ta < tb ? -1 : 1;
    const ka = rawKey(a.raw, a.index);
    const kb = rawKey(b.raw, b.index);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.index - b.index;
  });

  // 记录 disposition:每条原始记录都必须落到 included / excluded / split 之一
  const disposition = new Map();

  for (const { raw, index } of indexed) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      quality.invalidRaw += 1;
      const key = `#idx${index}`;
      const observation = buildObservation({
        observationId: nextObservationId(key),
        rawRecordIds: [key],
        raw: null,
        product: { thicknessMm: null, widthMm: null, heightMm: null, orderType: null },
        startIso: null,
        endIso: null,
        durationSeconds: 0,
        included: false,
        exclusionReason: EXCLUSION_REASONS.RAW_INVALID,
        censored: false,
        interruptionSeconds: 0,
        setupSeconds: 0,
        qualityPass: null,
        defectCode: null,
        rulesVersion: r.rulesVersion,
      });
      observations.push(observation);
      disposition.set(key, 'excluded');
      bump(EXCLUSION_REASONS.RAW_INVALID);
      warnings.push({
        code: WARNING_CODES.RAW_NOT_ACCOUNTED,
        recordId: key,
        message: `第 ${index} 条原始记录不是对象,已按 RAW_INVALID 排除`,
      });
      continue;
    }

    const key = rawKey(raw, index);
    const product = productOf(raw);
    const setupSecondsRaw = readNumber(raw, 'setupSeconds');
    const setupSeconds = setupSecondsRaw !== null && setupSecondsRaw >= 0 ? setupSecondsRaw : 0;
    const interruptionRaw = readNumber(raw, 'interruptionSeconds');
    const interruptionSeconds = interruptionRaw !== null && interruptionRaw >= 0 ? interruptionRaw : 0;
    const result = typeof raw.result === 'string' ? raw.result : null;
    const defectCode = typeof raw.defectCode === 'string' && raw.defectCode.trim() !== '' ? raw.defectCode : null;
    const clockQuality = typeof raw.clockQuality === 'string' ? raw.clockQuality : null;

    const base = {
      rawKey: key,
      raw,
      product,
      setupSeconds,
      interruptionSeconds,
      result,
      defectCode,
      clockQuality,
    };

    // ---- R9 演示压缩时间:直接排除,不得混入真实工时 ----
    const timeScale = readNumber(raw, 'timeScale');
    const isDemoSource = DEMO_SOURCE_SYSTEMS.includes(raw.sourceSystem);
    const isCompressed = (timeScale !== null && timeScale !== 1) || readRaw(raw, 'compressed') === true;
    if (isDemoSource || isCompressed) {
      quality.demoCompressed += 1;
      pushExcluded(base, EXCLUSION_REASONS.DEMO_COMPRESSED_TIME, {
        reasoning: isDemoSource
          ? `来源为演示系统 ${String(raw.sourceSystem)},压缩时间不得混入真实工时`
          : `timeScale=${String(timeScale)} 表示压缩时间,不得混入真实工时`,
      });
      continue;
    }

    // ---- R1 时间解析 ----
    const startResolved = resolveTimestamp(raw.startAtIso, r);
    const endResolved = resolveTimestamp(raw.endAtIso, r);
    const durationMsRaw = typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs) ? raw.durationMs : null;

    if (startResolved.state === 'invalid' || endResolved.state === 'invalid') {
      quality.timeInvalid += 1;
      pushExcluded(base, EXCLUSION_REASONS.TIME_INVALID, {
        reasoning: `时间无法解析:start=${String(raw.startAtIso)} end=${String(raw.endAtIso)}`,
      });
      continue;
    }
    if (startResolved.state === 'naive' || endResolved.state === 'naive') {
      quality.timeNoTimezone += 1;
      pushExcluded(base, EXCLUSION_REASONS.TIME_NO_TIMEZONE, {
        reasoning: '时间缺少时区偏移,且未授权 assumeTimezoneOffsetMinutes,不能与其他来源比较',
      });
      continue;
    }
    if (startResolved.assumed || endResolved.assumed) {
      warnings.push({
        code: WARNING_CODES.TIMEZONE_ASSUMED,
        recordId: key,
        message: `记录 ${key} 的时间缺少时区,已按 rules.assumeTimezoneOffsetMinutes=${r.assumeTimezoneOffsetMinutes} 假设`,
      });
    }

    // ---- 时间线索补全 ----
    let startMs = startResolved.ms;
    let endMs = endResolved.ms;

    if (startMs === null && endMs === null && durationMsRaw === null) {
      quality.timeMissing += 1;
      pushExcluded(base, EXCLUSION_REASONS.CENSORED_NO_END, {
        censored: true,
        reasoning: '没有任何时间线索(无开始/结束/时长),按未完成记录 censored 处理',
      });
      continue;
    }

    if (endMs === null && startMs !== null && durationMsRaw !== null && durationMsRaw > 0) {
      endMs = startMs + durationMsRaw;
      quality.derivedEnd += 1;
      warnings.push({
        code: WARNING_CODES.END_DERIVED,
        recordId: key,
        message: `记录 ${key} 缺结束时间,已按开始时间 + durationMs(${durationMsRaw}) 推导`,
      });
    }
    if (startMs === null && endMs !== null && durationMsRaw !== null && durationMsRaw > 0) {
      startMs = endMs - durationMsRaw;
      quality.derivedStart += 1;
      warnings.push({
        code: WARNING_CODES.START_DERIVED,
        recordId: key,
        message: `记录 ${key} 缺开始时间,已按结束时间 - durationMs(${durationMsRaw}) 推导`,
      });
    }
    if (startMs === null) {
      quality.timeMissing += 1;
      pushExcluded(base, EXCLUSION_REASONS.TIME_MISSING, {
        reasoning: '缺开始时间,且无法从结束时间与时长反推',
      });
      continue;
    }
    if (endMs === null) {
      // 有开始无结束:未完成记录(04 §5.2)
      pushExcluded(base, EXCLUSION_REASONS.CENSORED_NO_END, {
        censored: true,
        startIso: toIso(startMs, startResolved.iso),
        endIso: null,
        reasoning: '只有开始时间、没有结束时间:未完成记录,标记 censored',
      });
      continue;
    }

    // ---- R2 结束必须晚于开始 ----
    if (endMs <= startMs) {
      pushExcluded(base, EXCLUSION_REASONS.TIME_END_NOT_AFTER_START, {
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: `结束时间不晚于开始时间(${raw.startAtIso} -> ${raw.endAtIso}),时长非正`,
      });
      continue;
    }

    // 显式 durationMs 与起止跨度不一致:以起止为准,但必须留痕
    const spanMs = endMs - startMs;
    if (durationMsRaw !== null && Math.abs(durationMsRaw - spanMs) > 1000) {
      warnings.push({
        code: WARNING_CODES.DURATION_MISMATCH,
        recordId: key,
        message: `记录 ${key} 的 durationMs(${durationMsRaw}) 与起止跨度(${spanMs}ms)相差超过 1s,以起止时间为准`,
      });
    }

    // ---- 显式 censored 标记 ----
    if (readRaw(raw, 'censored') === true) {
      pushExcluded(base, EXCLUSION_REASONS.CENSORED_FLAGGED, {
        censored: true,
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: '来源显式标记 censored,不得作为完整样本',
      });
      continue;
    }

    // ---- R3 时钟质量 ----
    if (clockQuality === CLOCK_QUALITY.UNSYNCED) {
      quality.clockUnsynced += 1;
      if (!r.includeUnsyncedClock) {
        pushExcluded(base, EXCLUSION_REASONS.CLOCK_UNSYNCED, {
          startIso: toIso(startMs, startResolved.iso),
          endIso: toIso(endMs, endResolved.iso),
          reasoning: '时钟未同步,时间不可比(可用 rules.includeUnsyncedClock 放开)',
        });
        continue;
      }
    } else if (clockQuality === CLOCK_QUALITY.UNKNOWN) {
      quality.clockUnknown += 1;
      if (!r.includeUnknownClock) {
        pushExcluded(base, EXCLUSION_REASONS.CLOCK_UNKNOWN, {
          startIso: toIso(startMs, startResolved.iso),
          endIso: toIso(endMs, endResolved.iso),
          reasoning: '时钟质量未知,按低质量排除(可用 rules.includeUnknownClock 放开)',
        });
        continue;
      }
    } else {
      quality.clockSynced += 1;
    }

    // ---- R7 换型独立 + 时长区间 ----
    const durationSeconds = round3(spanMs / 1000);
    if (durationSeconds < r.minDurationSeconds) {
      pushExcluded(base, EXCLUSION_REASONS.DURATION_TOO_SHORT, {
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: `时长 ${durationSeconds}s 低于下限 ${r.minDurationSeconds}s`,
      });
      continue;
    }
    if (durationSeconds > r.maxDurationSeconds) {
      pushExcluded(base, EXCLUSION_REASONS.DURATION_TOO_LONG, {
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: `时长 ${durationSeconds}s 超过上限 ${r.maxDurationSeconds}s,疑似跨班或漏记`,
      });
      continue;
    }
    const pureSeconds = round3(durationSeconds - interruptionSeconds - setupSeconds);
    if (pureSeconds <= 0) {
      pushExcluded(base, EXCLUSION_REASONS.PURE_DURATION_NON_POSITIVE, {
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: `净加工时长 ${pureSeconds}s 非正:中断 ${interruptionSeconds}s + 换型 ${setupSeconds}s 吃满总时长`,
      });
      continue;
    }

    // ---- 质检结果 ----
    if (result === RESULT.FAIL && defectCode === null) {
      quality.missingDefectCode += 1;
      pushExcluded(base, EXCLUSION_REASONS.DEFECT_CODE_MISSING, {
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: '结果为 FAIL 但没有 defectCode,无法归因',
      });
      continue;
    }
    if (result === RESULT.UNKNOWN && !r.includeUnknownResult) {
      pushExcluded(base, EXCLUSION_REASONS.RESULT_UNKNOWN, {
        startIso: toIso(startMs, startResolved.iso),
        endIso: toIso(endMs, endResolved.iso),
        reasoning: '质检结果未知且规则不允许保留',
      });
      continue;
    }

    // ---- R8 同一片多次测量:只留最早一条独立样本 ----
    const pieceId = typeof raw.pieceId === 'string' && raw.pieceId.trim() !== '' ? raw.pieceId.trim() : null;
    const hasReworkHint = readString(raw, 'reworkOf') !== null;
    if (pieceId && !hasReworkHint && !r.keepDuplicateMeasurements) {
      const dedupeKey = `${pieceId}|${raw.operationId || ''}`;
      if (seenPiece.has(dedupeKey)) {
        pushExcluded(base, EXCLUSION_REASONS.DUPLICATE_PIECE_MEASUREMENT, {
          startIso: toIso(startMs, startResolved.iso),
          endIso: toIso(endMs, endResolved.iso),
          reasoning: `同一片 ${pieceId} 在工序 ${String(raw.operationId)} 已有更早样本 ${seenPiece.get(dedupeKey)},不重复计入`,
        });
        continue;
      }
      seenPiece.set(dedupeKey, key);
    }

    // ---- R4 长中断:能拆则拆,不能拆则单独记录 ----
    const interruptionStartResolved = resolveTimestamp(readString(raw, 'interruptionStartIso'), r);
    const canSplit =
      interruptionSeconds > r.longInterruptionSeconds &&
      interruptionStartResolved.ms !== null &&
      interruptionStartResolved.ms > startMs &&
      interruptionStartResolved.ms < endMs;

    if (canSplit) {
      const splitMs = interruptionStartResolved.ms;
      const first = { startMs, endMs: splitMs };
      const secondStart = splitMs + interruptionSeconds * 1000;
      const second = { startMs: secondStart, endMs };
      const firstDur = round3((first.endMs - first.startMs) / 1000);
      const secondDur = round3((second.endMs - second.startMs) / 1000);
      if (firstDur >= r.minDurationSeconds && secondDur >= r.minDurationSeconds) {
        const obsId = nextObservationId(key);
        const firstObs = buildObservation({
          observationId: `${obsId}/seg1`,
          rawRecordIds: [key],
          raw,
          product,
          startIso: toIso(first.startMs, startResolved.iso),
          endIso: toIso(first.endMs, endResolved.iso),
          durationSeconds: firstDur,
          included: true,
          exclusionReason: null,
          censored: false,
          interruptionSeconds: 0,
          setupSeconds: 0, // 换型归属第一段之前,单独计入报告
          qualityPass: qualityPassOf(result),
          defectCode,
          rulesVersion: r.rulesVersion,
          extra: { splitFrom: obsId, segmentIndex: 1, sourceKey: key },
        });
        const secondObs = buildObservation({
          observationId: `${obsId}/seg2`,
          rawRecordIds: [key],
          raw,
          product,
          startIso: toIso(second.startMs, startResolved.iso),
          endIso: toIso(second.endMs, endResolved.iso),
          durationSeconds: secondDur,
          included: true,
          exclusionReason: null,
          censored: false,
          interruptionSeconds: 0,
          setupSeconds: 0,
          qualityPass: qualityPassOf(result),
          defectCode,
          rulesVersion: r.rulesVersion,
          extra: { splitFrom: obsId, segmentIndex: 2, sourceKey: key },
        });
        observations.push(firstObs, secondObs);
        splitCount += 1;
        disposition.set(key, 'split');
        interruptionCount += 1;
        interruptionSecondsTotal = round3(interruptionSecondsTotal + interruptionSeconds);
        interruptions.push({
          rawRecordId: key,
          observationIds: [firstObs.observationId, secondObs.observationId],
          startAtIso: toIso(splitMs, startResolved.iso),
          endAtIso: toIso(secondStart, endResolved.iso),
          durationSeconds: round3(interruptionSeconds),
          split: true,
          reason: `中断 ${round3(interruptionSeconds)}s 超过阈值 ${r.longInterruptionSeconds}s,已拆为两段加工观测`,
        });
        if (setupSeconds > 0) {
          setupCount += 1;
          setupSecondsTotal = round3(setupSecondsTotal + setupSeconds);
        }
        continue;
      }
      warnings.push({
        code: WARNING_CODES.SPLIT_MIN_DURATION,
        recordId: key,
        message: `记录 ${key} 中断拆分后有分段短于 ${r.minDurationSeconds}s,改为单独记录中断`,
      });
    } else if (interruptionSeconds > r.longInterruptionSeconds) {
      warnings.push({
        code: WARNING_CODES.INTERRUPTION_NOT_SPLIT,
        recordId: key,
        message: `记录 ${key} 中断 ${round3(interruptionSeconds)}s 超过阈值但缺少合法的 interruptionStartIso,只能单独记录`,
      });
    }

    // 单条观测(含短中断/无法拆分的长中断)
    const observation = buildObservation({
      observationId: nextObservationId(key),
      rawRecordIds: [key],
      raw,
      product,
      startIso: toIso(startMs, startResolved.iso),
      endIso: toIso(endMs, endResolved.iso),
      durationSeconds,
      included: true,
      exclusionReason: null,
      censored: false,
      interruptionSeconds: round3(interruptionSeconds),
      setupSeconds: round3(setupSeconds),
      qualityPass: qualityPassOf(result),
      defectCode,
      rulesVersion: r.rulesVersion,
      extra: { sourceKey: key },
    });
    observations.push(observation);
    disposition.set(key, 'included');

    if (interruptionSeconds > 0) {
      interruptionCount += 1;
      interruptionSecondsTotal = round3(interruptionSecondsTotal + interruptionSeconds);
      interruptions.push({
        rawRecordId: key,
        observationIds: [observation.observationId],
        startAtIso: null,
        endAtIso: null,
        durationSeconds: round3(interruptionSeconds),
        split: false,
        reason: '中断时长已从净加工时长中扣除,单独记录',
      });
    }
    if (setupSeconds > 0) {
      setupCount += 1;
      setupSecondsTotal = round3(setupSecondsTotal + setupSeconds);
    }

    // 内部 helper:把当前原始记录整体排除(生成一条 excluded 观测,保证不静默丢弃)
    function pushExcluded(scopeBase, reason, opts = {}) {
      const startIso = opts.startIso !== undefined ? opts.startIso : null;
      const endIso = opts.endIso !== undefined ? opts.endIso : null;
      const observation = buildObservation({
        observationId: nextObservationId(scopeBase.rawKey),
        rawRecordIds: [scopeBase.rawKey],
        raw: scopeBase.raw,
        product: scopeBase.product,
        startIso,
        endIso,
        durationSeconds:
          startIso && endIso ? round3((Date.parse(endIso) - Date.parse(startIso)) / 1000) : 0,
        included: false,
        exclusionReason: reason,
        censored: opts.censored === true,
        interruptionSeconds: round3(scopeBase.interruptionSeconds),
        setupSeconds: round3(scopeBase.setupSeconds),
        qualityPass: null,
        defectCode: scopeBase.defectCode,
        rulesVersion: r.rulesVersion,
        extra: { sourceKey: scopeBase.rawKey, reasoning: opts.reasoning || null },
      });
      // 排除观测的时间若缺失,补回已知的一侧,便于人工复核
      if (observation.startAtIso === null && opts.startIso) observation.startAtIso = opts.startIso;
      observations.push(observation);
      disposition.set(scopeBase.rawKey, 'excluded');
      bump(reason);
      return observation;
    }
  }

  // ---------- R6 返工关联(第二遍:需要先有全部观测 ID) ----------
  const byRawId = new Map();
  for (const obs of observations) {
    const raw = obs.__rawRef;
    if (raw && typeof raw === 'object') {
      if (typeof raw.recordId === 'string' && raw.recordId !== '' && !byRawId.has(`R:${raw.recordId}`)) {
        byRawId.set(`R:${raw.recordId}`, obs.observationId);
      }
      if (
        typeof raw.sourceRecordId === 'string' &&
        raw.sourceRecordId !== '' &&
        !byRawId.has(`S:${raw.sourceRecordId}`)
      ) {
        byRawId.set(`S:${raw.sourceRecordId}`, obs.observationId);
      }
    }
  }

  let reworkCount = 0;
  let reworkLinked = 0;
  for (const obs of observations) {
    const raw = obs.__rawRef;
    if (!raw || typeof raw !== 'object') continue;
    const target = readString(raw, 'reworkOf');
    if (!target) continue;
    reworkCount += 1;
    const hit = byRawId.get(`R:${target}`) || byRawId.get(`S:${target}`);
    if (hit && hit !== obs.observationId) {
      obs.reworkOfObservationId = hit;
      reworkLinked += 1;
    } else {
      obs.reworkOfObservationId = null;
      warnings.push({
        code: WARNING_CODES.REWORK_TARGET_MISSING,
        recordId: obs.observationId,
        message: `返工记录引用的原工序 "${target}" 不在本数据集内,无法关联(仍保留样本,标记为非独立)`,
      });
    }
    // 返工记录默认保留(它是真实的返工工时),但按规则可整体剔除
    if (r.excludeRework && obs.included) {
      obs.included = false;
      obs.exclusionReason = EXCLUSION_REASONS.REWORK;
      disposition.set(obs.rawRecordIds[0], 'excluded');
      bump(EXCLUSION_REASONS.REWORK);
    }
  }

  // 清理内部引用字段,保持输出可 JSON 序列化
  for (const obs of observations) delete obs.__rawRef;

  // ---------- 对账:禁止静默丢弃 ----------
  const accounted = new Set();
  for (const obs of observations) for (const id of obs.rawRecordIds) accounted.add(id);
  const unaccounted = [];
  for (const { raw, index } of indexed) {
    const key = raw && typeof raw === 'object' && !Array.isArray(raw) ? rawKey(raw, index) : `#idx${index}`;
    if (!accounted.has(key)) unaccounted.push(key);
  }
  for (const key of unaccounted) {
    warnings.push({
      code: WARNING_CODES.RAW_NOT_ACCOUNTED,
      recordId: key,
      message: `原始记录 ${key} 没有对应任何观测(违反禁止静默丢弃,需排查清洗规则)`,
    });
  }

  const includedCount = observations.filter((o) => o.included).length;
  const excludedCount = observations.length - includedCount;
  const censoredCount = observations.filter((o) => o.censored).length;
  const independentCount = observations.filter(
    (o) => o.included && !o.censored && o.reworkOfObservationId === null,
  ).length;

  // 排除原因计数之和必须等于排除观测数(否则说明有记录被重复计入)
  const exclusionSum = Object.values(exclusionCounts).reduce((a, b) => a + b, 0);

  const report = {
    cleaningRulesVersion: r.rulesVersion,
    rulesApplied: {
      minDurationSeconds: r.minDurationSeconds,
      maxDurationSeconds: r.maxDurationSeconds,
      longInterruptionSeconds: r.longInterruptionSeconds,
      includeUnsyncedClock: r.includeUnsyncedClock,
      includeUnknownClock: r.includeUnknownClock,
      includeUnknownResult: r.includeUnknownResult,
      excludeRework: r.excludeRework,
      keepDuplicateMeasurements: r.keepDuplicateMeasurements,
      assumeTimezoneOffsetMinutes: r.assumeTimezoneOffsetMinutes,
    },
    rawRecordCount: inputs.length,
    observationCount: observations.length,
    includedCount,
    excludedCount,
    censoredCount,
    independentObservationCount: independentCount,
    splitCount,
    reworkCount,
    reworkLinkedCount: reworkLinked,
    changeoverCount: setupCount,
    changeoverSecondsTotal: setupSecondsTotal,
    interruptionCount,
    interruptionSecondsTotal,
    exclusionCounts,
    exclusionSum,
    recordDisposition: Object.fromEntries(disposition),
    interruptions,
    warnings,
    quality,
    unaccountedRecordIds: unaccounted,
  };

  return { observations, report };
}

// 质检结果 -> 布尔(未知用 null,契约原则 6)
function qualityPassOf(result) {
  if (result === RESULT.PASS) return true;
  if (result === RESULT.FAIL) return false;
  return null;
}

// 统一构造观测,避免字段散落(observationId 等必填字段在此保证存在)
function buildObservation(input) {
  const extra = input.extra || {};
  const observation = {
    observationId: input.observationId,
    rawRecordIds: input.rawRecordIds.slice(),
    equipmentId: input.raw && typeof input.raw.equipmentId === 'string' ? input.raw.equipmentId : null,
    operationId: input.raw && typeof input.raw.operationId === 'string' ? input.raw.operationId : null,
    product: input.product || { thicknessMm: null, widthMm: null, heightMm: null, orderType: null },
    shiftId: input.raw && typeof input.raw.shiftId === 'string' ? input.raw.shiftId : null,
    startAtIso: input.startIso,
    endAtIso: input.endIso,
    durationSeconds: input.durationSeconds,
    included: input.included,
    exclusionReason: input.exclusionReason,
    censored: input.censored,
    interruptionSeconds: input.interruptionSeconds,
    setupSeconds: input.setupSeconds,
    reworkOfObservationId: null,
    qualityPass: input.qualityPass,
    defectCode: input.defectCode,
    cleaningRulesVersion: input.rulesVersion,
    // 以下为溯源扩展字段(消费者对未知字段 tolerant)
    lineId: input.raw && typeof input.raw.lineId === 'string' ? input.raw.lineId : null,
    stationId: input.raw && typeof input.raw.stationId === 'string' ? input.raw.stationId : null,
    sourceSystem: input.raw && typeof input.raw.sourceSystem === 'string' ? input.raw.sourceSystem : null,
    clockQuality: input.raw && typeof input.raw.clockQuality === 'string' ? input.raw.clockQuality : null,
    sourceRecordId: input.raw && typeof input.raw.sourceRecordId === 'string' ? input.raw.sourceRecordId : null,
    sourceKey: extra.sourceKey || null,
    splitFrom: extra.splitFrom || null,
    segmentIndex: typeof extra.segmentIndex === 'number' ? extra.segmentIndex : null,
    exclusionReasoning: extra.reasoning || null,
  };
  // 内部引用仅供第二遍关联,输出前删除
  Object.defineProperty(observation, '__rawRef', {
    value: input.raw || null,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  return observation;
}
