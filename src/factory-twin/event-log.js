// 确定性事件日志(DT-104):离散事件仿真的可重放审计流。
// 设计依据:02 文档第 9 节(事件信封 / 日志策略 / 重放不变量)、
//          05 文档第 4 节(FactoryEvent schema、数量单位、排序键)。
// 契约要点:
//   · 信封字段固定一套,未知字段一律拒收,避免 schema 漂移;
//   · atUs 必须是整数微秒且 >= 0(复用事件队列的 assertUsTime 闸门);
//   · seq 由日志统一分配,单调递增,绝不回退(环形覆盖也不回退);
//   · 内存 sink 有上限,超限按环形缓冲覆盖最旧事件,并计数被丢弃条数;
//   · digest 用 canonical JSON(键按码点序)+ FNV-1a 128 位指纹,
//     默认剔除 seq / eventId 这类"日志定位符"易变字段,保证同输入同指纹;
//   · 禁止每个事件同步序列化或远程请求:digest 只在显式调用时计算。
// 纯逻辑模块:零 THREE、零 DOM、零 IO、零随机、零计时器、零全局状态。

import { assertUsTime } from './event-queue.js';
import { DEFAULT_MODEL_VERSION } from './model.js';

// 信封 schema 版本:与 05 文档第 4 节一致,破坏性变更必须升主版本
export const EVENT_SCHEMA_VERSION = '1.0';

// 默认环形缓冲上限:1 万条足够覆盖一次试点班次,且不会撑爆内存
export const DEFAULT_MAX_EVENTS = 10000;

// 数量单位白名单(05 文档 4.1)
export const EVENT_QUANTITY_UNITS = Object.freeze(['PANE', 'UNIT', 'M2', 'SHEET', 'COUNT']);

// 默认易变字段:seq / eventId 依赖日志位置(环形覆盖、分批落盘都会改变绝对编号),
// 不属于语义,做跨运行一致性校验时必须剔除。
export const DEFAULT_VOLATILE_FIELDS = Object.freeze(['seq', 'eventId']);

// 信封全部字段(顺序无关,仅用于未知字段检测与文档化)
export const EVENT_FIELDS = Object.freeze([
  'schemaVersion',
  'runId',
  'seq',
  'eventId',
  'atUs',
  'stepId',
  'eventType',
  'entityType',
  'entityId',
  'orderId',
  'pieceId',
  'kitId',
  'resourceId',
  'fromState',
  'toState',
  'fromPhase',
  'toPhase',
  'operationId',
  'leaseId',
  'reasonCode',
  'causalityId',
  'modelVersion',
  'parameterVersion',
  'seed',
  'quantity',
  'attributes',
]);

// 任何情况下都必填的字符串字段
const REQUIRED_TEXT_FIELDS = ['stepId', 'eventType', 'entityType', 'entityId'];
// 可空字符串字段:未知值用 null,不用魔法值(05 文档契约原则 6)
const NULLABLE_TEXT_FIELDS = [
  'orderId',
  'pieceId',
  'kitId',
  'resourceId',
  'fromState',
  'toState',
  'fromPhase',
  'toPhase',
  'operationId',
  'leaseId',
  'reasonCode',
  'causalityId',
];

const KNOWN_FIELDS = new Set(EVENT_FIELDS);
const UNIT_SET = new Set(EVENT_QUANTITY_UNITS);

// 错误码:调用方按 code 分类,不靠字符串匹配 message
export const EVENT_LOG_ERRORS = Object.freeze({
  INVALID_CONFIG: 'INVALID_CONFIG',
  INVALID_EVENT: 'INVALID_EVENT',
  MISSING_FIELD: 'MISSING_FIELD',
  INVALID_FIELD: 'INVALID_FIELD',
  UNKNOWN_FIELD: 'UNKNOWN_FIELD',
  SEQ_MISMATCH: 'SEQ_MISMATCH',
  RUN_MISMATCH: 'RUN_MISMATCH',
  VERSION_MISMATCH: 'VERSION_MISMATCH',
  INVALID_DIGEST_VALUE: 'INVALID_DIGEST_VALUE',
  INVALID_JSON: 'INVALID_JSON',
});

function logError(code, message, extra) {
  const err = new Error(message);
  err.code = code;
  if (extra) err.issues = extra;
  return err;
}

// 码点序比较:不依赖 localeCompare,跨环境稳定
function compareCodePoint(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyText(value) {
  return typeof value === 'string' && value !== '';
}

function pushIssue(issues, field, code, message) {
  issues.push({ field, code, message });
}

// ---------------------------------------------------------------------------
// canonical JSON
// ---------------------------------------------------------------------------

// 递归按键名码点序重建对象:同内容不同键序必须得到同一字节流
function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value).sort(compareCodePoint)) out[key] = sortKeysDeep(value[key]);
    return out;
  }
  return value;
}

// 严格编码器:NaN / Infinity / undefined / 函数 / 循环引用一律抛错,
// 因为 JSON.stringify 会把它们静默变成 null 或删除,导致指纹失真。
function encodeCanonical(value, stack) {
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'number') {
    if (!Number.isFinite(value)) {
      throw logError(EVENT_LOG_ERRORS.INVALID_DIGEST_VALUE, `canonical JSON 不接受非有限数字: ${String(value)}`);
    }
    // 整数微秒走整数分支,浮点保留 JS 最短往返表示
    return String(value);
  }
  if (type === 'string') return JSON.stringify(value);
  if (type === 'undefined') {
    throw logError(EVENT_LOG_ERRORS.INVALID_DIGEST_VALUE, 'canonical JSON 不接受 undefined');
  }
  if (type !== 'object') {
    throw logError(EVENT_LOG_ERRORS.INVALID_DIGEST_VALUE, `canonical JSON 不接受 ${type} 类型`);
  }
  if (stack.includes(value)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_DIGEST_VALUE, 'canonical JSON 不接受循环引用');
  }
  stack.push(value);
  let out;
  if (Array.isArray(value)) {
    const parts = [];
    for (let i = 0; i < value.length; i += 1) parts.push(encodeCanonical(value[i], stack));
    out = `[${parts.join(',')}]`;
  } else {
    const keys = Object.keys(value).sort(compareCodePoint);
    const parts = [];
    for (const key of keys) {
      const item = value[key];
      // 对象上的 undefined 视为"未设置",与 JSON.stringify 语义一致地跳过
      if (item === undefined) continue;
      parts.push(`${JSON.stringify(key)}:${encodeCanonical(item, stack)}`);
    }
    out = `{${parts.join(',')}}`;
  }
  stack.pop();
  return out;
}

// canonicalJson(value) -> 稳定字符串:键按码点序,无空白,数字严格
export function canonicalJson(value) {
  return encodeCanonical(value, []);
}

// 单事件规范化:深拷贝 + 键排序 + 剔除易变字段,便于直接比较或落盘
export function canonicalEvent(event, options = {}) {
  const volatileFields = Array.isArray(options.volatileFields) ? options.volatileFields : DEFAULT_VOLATILE_FIELDS;
  const drop = new Set(volatileFields);
  const sorted = sortKeysDeep(event);
  const out = {};
  for (const key of Object.keys(sorted)) {
    if (drop.has(key)) continue;
    out[key] = sorted[key];
  }
  return out;
}

// 非加密指纹:4 条 FNV-1a 32 位车道拼成 128 位十六进制。
// 只用于在线一致性校验(发现"两边事件流不一致"),不承担抗碰撞安全职责。
const HASH_LANES = 4;
const HASH_PRIME = 16777619;
const HASH_SEEDS = [2166136261, 84696351, 3735928559, 2654435761];

export function hashHex128(text) {
  const lanes = HASH_SEEDS.slice();
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    for (let lane = 0; lane < HASH_LANES; lane += 1) {
      lanes[lane] = Math.imul(lanes[lane] ^ code, HASH_PRIME) >>> 0;
    }
  }
  let out = '';
  for (let lane = 0; lane < HASH_LANES; lane += 1) out += lanes[lane].toString(16).padStart(8, '0');
  return out;
}

// 单事件指纹:同内容不同键序 / 不同 seq 但同语义 -> 同一 digest
export function eventDigest(event, options = {}) {
  return hashHex128(canonicalJson(canonicalEvent(event, options)));
}

// ---------------------------------------------------------------------------
// 校验
// ---------------------------------------------------------------------------

// validateEvent(event, {partial}) -> { ok, issues }
// partial=true 时允许省略由日志补齐的字段(schemaVersion / runId / seq / eventId /
// modelVersion / parameterVersion / seed),其余字段一律必填。
export function validateEvent(event, options = {}) {
  const partial = options.partial === true;
  const issues = [];
  if (!isPlainObject(event)) {
    pushIssue(issues, '<event>', EVENT_LOG_ERRORS.INVALID_EVENT, '事件必须是纯对象');
    return { ok: false, issues };
  }

  for (const key of Object.keys(event)) {
    if (!KNOWN_FIELDS.has(key)) {
      pushIssue(issues, key, EVENT_LOG_ERRORS.UNKNOWN_FIELD, `未知字段 ${key},信封不允许扩展`);
    }
  }

  // schemaVersion:有则必须是 1.0
  if (event.schemaVersion !== undefined && event.schemaVersion !== EVENT_SCHEMA_VERSION) {
    pushIssue(
      issues,
      'schemaVersion',
      EVENT_LOG_ERRORS.VERSION_MISMATCH,
      `schemaVersion 必须为 ${EVENT_SCHEMA_VERSION},收到 ${String(event.schemaVersion)}`,
    );
  } else if (!partial && event.schemaVersion === undefined) {
    pushIssue(issues, 'schemaVersion', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 schemaVersion');
  }

  // runId
  if (event.runId !== undefined && !isNonEmptyText(event.runId)) {
    pushIssue(issues, 'runId', EVENT_LOG_ERRORS.INVALID_FIELD, 'runId 必须是非空字符串');
  } else if (!partial && event.runId === undefined) {
    pushIssue(issues, 'runId', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 runId');
  }

  // seq:非负整数
  if (event.seq !== undefined) {
    if (typeof event.seq !== 'number' || !Number.isInteger(event.seq) || event.seq < 0) {
      pushIssue(issues, 'seq', EVENT_LOG_ERRORS.INVALID_FIELD, `seq 必须是非负整数,收到 ${String(event.seq)}`);
    }
  } else if (!partial) {
    pushIssue(issues, 'seq', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 seq');
  }

  // eventId
  if (event.eventId !== undefined && !isNonEmptyText(event.eventId)) {
    pushIssue(issues, 'eventId', EVENT_LOG_ERRORS.INVALID_FIELD, 'eventId 必须是非空字符串');
  } else if (!partial && event.eventId === undefined) {
    pushIssue(issues, 'eventId', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 eventId');
  }

  // atUs:整数微秒且 >= 0(负数 / 小数 / NaN / Infinity 全部拒收)
  if (event.atUs === undefined) {
    pushIssue(issues, 'atUs', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 atUs');
  } else {
    try {
      assertUsTime(event.atUs, 'atUs');
    } catch (err) {
      pushIssue(issues, 'atUs', err.code || EVENT_LOG_ERRORS.INVALID_FIELD, err.message);
    }
  }

  // 必填文本字段
  for (const field of REQUIRED_TEXT_FIELDS) {
    if (event[field] === undefined) {
      pushIssue(issues, field, EVENT_LOG_ERRORS.MISSING_FIELD, `缺少 ${field}`);
    } else if (!isNonEmptyText(event[field])) {
      pushIssue(issues, field, EVENT_LOG_ERRORS.INVALID_FIELD, `${field} 必须是非空字符串`);
    }
  }

  // 可空文本字段:只能是 null 或非空字符串
  for (const field of NULLABLE_TEXT_FIELDS) {
    if (event[field] === undefined) continue;
    if (event[field] === null) continue;
    if (!isNonEmptyText(event[field])) {
      pushIssue(issues, field, EVENT_LOG_ERRORS.INVALID_FIELD, `${field} 必须是 null 或非空字符串`);
    }
  }

  // 版本串
  for (const field of ['modelVersion', 'parameterVersion']) {
    if (event[field] !== undefined && !isNonEmptyText(event[field])) {
      pushIssue(issues, field, EVENT_LOG_ERRORS.INVALID_FIELD, `${field} 必须是非空字符串`);
    } else if (!partial && event[field] === undefined) {
      pushIssue(issues, field, EVENT_LOG_ERRORS.MISSING_FIELD, `缺少 ${field}`);
    }
  }

  // seed:整数(允许 0 与负数,但必须是安全整数)
  if (event.seed !== undefined) {
    if (typeof event.seed !== 'number' || !Number.isInteger(event.seed) || !Number.isSafeInteger(event.seed)) {
      pushIssue(issues, 'seed', EVENT_LOG_ERRORS.INVALID_FIELD, `seed 必须是安全整数,收到 ${String(event.seed)}`);
    }
  } else if (!partial) {
    pushIssue(issues, 'seed', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 seed');
  }

  // quantity:{ value: 非负整数, unit: 白名单 }
  if (event.quantity === undefined) {
    pushIssue(issues, 'quantity', EVENT_LOG_ERRORS.MISSING_FIELD, '缺少 quantity');
  } else if (!isPlainObject(event.quantity)) {
    pushIssue(issues, 'quantity', EVENT_LOG_ERRORS.INVALID_FIELD, 'quantity 必须是 { value, unit } 对象');
  } else {
    const { value, unit } = event.quantity;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      pushIssue(issues, 'quantity.value', EVENT_LOG_ERRORS.INVALID_FIELD, `quantity.value 必须是非负整数,收到 ${String(value)}`);
    }
    if (typeof unit !== 'string' || !UNIT_SET.has(unit)) {
      pushIssue(
        issues,
        'quantity.unit',
        EVENT_LOG_ERRORS.INVALID_FIELD,
        `quantity.unit 必须属于 ${EVENT_QUANTITY_UNITS.join('/')},收到 ${String(unit)}`,
      );
    }
    for (const key of Object.keys(event.quantity)) {
      if (key !== 'value' && key !== 'unit') {
        pushIssue(issues, `quantity.${key}`, EVENT_LOG_ERRORS.UNKNOWN_FIELD, `quantity 不支持字段 ${key}`);
      }
    }
  }

  // attributes:纯对象(允许嵌套,内容不做业务校验)
  if (event.attributes !== undefined && !isPlainObject(event.attributes)) {
    pushIssue(issues, 'attributes', EVENT_LOG_ERRORS.INVALID_FIELD, 'attributes 必须是纯对象');
  }

  return { ok: issues.length === 0, issues };
}

// ---------------------------------------------------------------------------
// 日志
// ---------------------------------------------------------------------------

function normalizeOptions(options) {
  const opts = isPlainObject(options) ? options : {};
  const maxEvents = opts.maxEvents === undefined ? DEFAULT_MAX_EVENTS : opts.maxEvents;
  if (typeof maxEvents !== 'number' || !Number.isInteger(maxEvents) || maxEvents <= 0) {
    throw logError(
      EVENT_LOG_ERRORS.INVALID_CONFIG,
      `maxEvents 必须是正整数,收到 ${String(opts.maxEvents)}`,
    );
  }
  const runId = opts.runId === undefined ? 'RUN-0001' : opts.runId;
  if (!isNonEmptyText(runId)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, 'runId 必须是非空字符串');
  }
  const modelVersion = opts.modelVersion === undefined ? DEFAULT_MODEL_VERSION : opts.modelVersion;
  if (!isNonEmptyText(modelVersion)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, 'modelVersion 必须是非空字符串');
  }
  const parameterVersion = opts.parameterVersion === undefined ? 'params-v1' : opts.parameterVersion;
  if (!isNonEmptyText(parameterVersion)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, 'parameterVersion 必须是非空字符串');
  }
  const seed = opts.seed === undefined ? 0 : opts.seed;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || !Number.isSafeInteger(seed)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, `seed 必须是安全整数,收到 ${String(opts.seed)}`);
  }
  const volatileFields = Array.isArray(opts.volatileFields) ? opts.volatileFields.slice() : DEFAULT_VOLATILE_FIELDS.slice();
  // startSeq / restore 只供 fromJSON 还原快照用:
  // 环形覆盖或 clear 之后,存活事件的 seq 不从 0 起,必须把游标一起带回来。
  const startSeq = opts.startSeq === undefined ? 0 : opts.startSeq;
  if (typeof startSeq !== 'number' || !Number.isInteger(startSeq) || startSeq < 0) {
    throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, `startSeq 必须是非负整数,收到 ${String(opts.startSeq)}`);
  }
  const restore = isPlainObject(opts.restore) ? opts.restore : {};
  const droppedCount = restore.droppedCount === undefined ? 0 : restore.droppedCount;
  if (typeof droppedCount !== 'number' || !Number.isInteger(droppedCount) || droppedCount < 0) {
    throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, `restore.droppedCount 必须是非负整数,收到 ${String(restore.droppedCount)}`);
  }
  const lastAtUs = restore.lastAtUs === undefined ? null : restore.lastAtUs;
  if (lastAtUs !== null) assertUsTime(lastAtUs, 'restore.lastAtUs');
  return { maxEvents, runId, modelVersion, parameterVersion, seed, volatileFields, startSeq, droppedCount, lastAtUs };
}

function padSeq(seq) {
  return String(seq).padStart(6, '0');
}

// 深冻结:日志一经写入即为只读,外部拿到的引用不能篡改已记录的语义,
// 否则 digest 与重放结论会随调用方的手滑而漂移。
function deepFreeze(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Object.isFrozen(value)) return value;
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return Object.freeze(value);
}

// createEventLog(options) -> 确定性事件日志
// options: { maxEvents, runId, modelVersion, parameterVersion, seed, volatileFields }
// 方法:append / events / size / capacity / droppedCount / nextSeq / lastAtUs /
//       query / replay / digest / toJSON / clear / [Symbol.iterator]
export function createEventLog(options = {}) {
  const config = normalizeOptions(options);
  const { maxEvents, runId, modelVersion, parameterVersion, seed, volatileFields } = config;
  const buffer = new Array(maxEvents); // 环形缓冲槽位,稀疏数组不占实际内存
  let head = 0; // 最旧事件的槽位
  let count = 0; // 当前有效事件数
  let nextSeq = config.startSeq; // 下一条事件的 seq(单调递增,环形覆盖不回退)
  let dropped = config.droppedCount; // 因超限被覆盖的最旧事件条数
  let lastAtUs = config.lastAtUs; // 最后一条事件的仿真时间,仅作诊断用

  // 按环形顺序读取槽位,得到"插入序"(即 seq 递增序)
  function readRaw() {
    const out = new Array(count);
    for (let i = 0; i < count; i += 1) out[i] = buffer[(head + i) % maxEvents];
    return out;
  }

  function makeEventId(seq, eventType, entityId) {
    return `${runId}:${padSeq(seq)}:${eventType}:${entityId}`;
  }

  // 归一化 + 校验 + 分配 seq,返回可写入的完整信封
  function normalize(event) {
    const check = validateEvent(event, { partial: true });
    if (!check.ok) {
      throw logError(
        EVENT_LOG_ERRORS.INVALID_EVENT,
        `事件不合法: ${check.issues.map((issue) => `${issue.field}:${issue.message}`).join('; ')}`,
        check.issues,
      );
    }

    // 归属与版本必须与日志一致,否则同一日志里混入多个运行,重放不变量失效
    if (event.runId !== undefined && event.runId !== runId) {
      throw logError(EVENT_LOG_ERRORS.RUN_MISMATCH, `runId 不匹配:日志为 ${runId},事件为 ${event.runId}`);
    }
    if (event.modelVersion !== undefined && event.modelVersion !== modelVersion) {
      throw logError(
        EVENT_LOG_ERRORS.VERSION_MISMATCH,
        `modelVersion 不匹配:日志为 ${modelVersion},事件为 ${event.modelVersion}`,
      );
    }
    if (event.parameterVersion !== undefined && event.parameterVersion !== parameterVersion) {
      throw logError(
        EVENT_LOG_ERRORS.VERSION_MISMATCH,
        `parameterVersion 不匹配:日志为 ${parameterVersion},事件为 ${event.parameterVersion}`,
      );
    }
    if (event.seed !== undefined && event.seed !== seed) {
      throw logError(EVENT_LOG_ERRORS.VERSION_MISMATCH, `seed 不匹配:日志为 ${seed},事件为 ${event.seed}`);
    }

    // seq:允许显式传入,但必须正好等于下一条(显式传错说明调用方在绕开日志分配)
    if (event.seq !== undefined && event.seq !== nextSeq) {
      throw logError(EVENT_LOG_ERRORS.SEQ_MISMATCH, `seq 必须等于 ${nextSeq},收到 ${event.seq}`);
    }
    const seq = nextSeq;

    const eventId = event.eventId === undefined ? makeEventId(seq, event.eventType, event.entityId) : event.eventId;

    const normalized = {
      schemaVersion: EVENT_SCHEMA_VERSION,
      runId,
      seq,
      eventId,
      atUs: event.atUs,
      stepId: event.stepId,
      eventType: event.eventType,
      entityType: event.entityType,
      entityId: event.entityId,
      orderId: event.orderId === undefined ? null : event.orderId,
      pieceId: event.pieceId === undefined ? null : event.pieceId,
      kitId: event.kitId === undefined ? null : event.kitId,
      resourceId: event.resourceId === undefined ? null : event.resourceId,
      fromState: event.fromState === undefined ? null : event.fromState,
      toState: event.toState === undefined ? null : event.toState,
      fromPhase: event.fromPhase === undefined ? null : event.fromPhase,
      toPhase: event.toPhase === undefined ? null : event.toPhase,
      operationId: event.operationId === undefined ? null : event.operationId,
      leaseId: event.leaseId === undefined ? null : event.leaseId,
      reasonCode: event.reasonCode === undefined ? null : event.reasonCode,
      causalityId: event.causalityId === undefined ? null : event.causalityId,
      modelVersion,
      parameterVersion,
      seed,
      quantity: { value: event.quantity.value, unit: event.quantity.unit },
      attributes: event.attributes === undefined ? {} : event.attributes,
    };
    return deepFreeze(normalized);
  }

  // append(event) -> 归一化后的只读事件;失败抛带 code 的错误
  function append(event) {
    const normalized = normalize(event);
    if (count < maxEvents) {
      buffer[(head + count) % maxEvents] = normalized;
      count += 1;
    } else {
      // 环形覆盖:最旧一条被顶掉,seq 继续递增,digest 只覆盖存活部分
      buffer[head] = normalized;
      head = (head + 1) % maxEvents;
      dropped += 1;
    }
    nextSeq += 1;
    lastAtUs = normalized.atUs;
    return normalized;
  }

  // events() -> 存活事件数组(插入序只读快照)
  function events() {
    return readRaw();
  }

  // 过滤条件归一:单值或数组都接受,数组转 Set
  function toMatcher(value) {
    if (value === undefined || value === null) return null;
    if (Array.isArray(value)) return new Set(value);
    return new Set([value]);
  }

  function matches(event, filters) {
    if (filters.fromUs !== undefined && event.atUs < filters.fromUs) return false;
    if (filters.toUs !== undefined && event.atUs > filters.toUs) return false;
    if (filters.eventType && !filters.eventType.has(event.eventType)) return false;
    if (filters.entityType && !filters.entityType.has(event.entityType)) return false;
    if (filters.entityId && !filters.entityId.has(event.entityId)) return false;
    if (filters.orderId && !filters.orderId.has(event.orderId)) return false;
    if (filters.pieceId && !filters.pieceId.has(event.pieceId)) return false;
    if (filters.resourceId && !filters.resourceId.has(event.resourceId)) return false;
    return true;
  }

  // query({ fromUs, toUs, eventType, entityType, entityId, orderId, pieceId, resourceId, order })
  // 时间窗闭区间;order 默认 'asc'(atUs 升序,同刻按 seq),'desc' 反向。
  // 结果按 (atUs, seq) 排序,保证与插入顺序无关的可复现视图。
  function query(queryOptions = {}) {
    const opts = isPlainObject(queryOptions) ? queryOptions : {};
    if (opts.fromUs !== undefined) assertUsTime(opts.fromUs, 'fromUs');
    if (opts.toUs !== undefined) assertUsTime(opts.toUs, 'toUs');
    const fromUs = opts.fromUs;
    const toUs = opts.toUs;
    if (fromUs !== undefined && toUs !== undefined && fromUs > toUs) {
      throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, `时间窗非法: fromUs=${fromUs} > toUs=${toUs}`);
    }
    const order = opts.order === 'desc' ? 'desc' : 'asc';
    const filters = {
      fromUs,
      toUs,
      eventType: toMatcher(opts.eventType),
      entityType: toMatcher(opts.entityType),
      entityId: toMatcher(opts.entityId),
      orderId: toMatcher(opts.orderId),
      pieceId: toMatcher(opts.pieceId),
      resourceId: toMatcher(opts.resourceId),
    };
    const hits = [];
    for (let i = 0; i < count; i += 1) {
      const event = buffer[(head + i) % maxEvents];
      if (matches(event, filters)) hits.push(event);
    }
    hits.sort((a, b) => {
      if (a.atUs !== b.atUs) return order === 'asc' ? a.atUs - b.atUs : b.atUs - a.atUs;
      return order === 'asc' ? a.seq - b.seq : b.seq - a.seq;
    });
    return hits;
  }

  // replay(visitor, options) -> 按插入序(seq 递增)逐条回调,便于状态机重放
  function replay(visitor, replayOptions = {}) {
    if (typeof visitor !== 'function') {
      throw logError(EVENT_LOG_ERRORS.INVALID_CONFIG, 'replay 需要 visitor 函数');
    }
    const opts = isPlainObject(replayOptions) ? replayOptions : {};
    if (opts.fromUs !== undefined) assertUsTime(opts.fromUs, 'fromUs');
    if (opts.toUs !== undefined) assertUsTime(opts.toUs, 'toUs');
    const list = readRaw();
    let visited = 0;
    for (const event of list) {
      if (opts.fromUs !== undefined && event.atUs < opts.fromUs) continue;
      if (opts.toUs !== undefined && event.atUs > opts.toUs) continue;
      visitor(event, visited);
      visited += 1;
    }
    return visited;
  }

  // digest() -> 事件流指纹(canonical JSON + 128 位 FNV-1a)
  // 默认剔除 seq / eventId:跨运行比对时编号与定位符不参与语义。
  function digest(digestOptions = {}) {
    const opts = isPlainObject(digestOptions) ? digestOptions : {};
    const volatile = Array.isArray(opts.volatileFields) ? opts.volatileFields : volatileFields;
    const payload = readRaw().map((event) => canonicalEvent(event, { volatileFields: volatile }));
    return hashHex128(canonicalJson(payload));
  }

  // toJSON() -> 可序列化快照(含环形状态与配置,支持 fromJSON 精确还原)
  function toJSON() {
    return {
      schemaVersion: EVENT_SCHEMA_VERSION,
      runId,
      maxEvents,
      modelVersion,
      parameterVersion,
      seed,
      volatileFields: volatileFields.slice(),
      nextSeq,
      droppedCount: dropped,
      lastAtUs,
      events: readRaw(),
    };
  }

  // clear():清空事件与丢弃计数,seq 不回退。
  // 理由:复用旧 seq 会生成重复 eventId,破坏"eventId 唯一"的可重放前提。
  function clear() {
    for (let i = 0; i < count; i += 1) buffer[(head + i) % maxEvents] = undefined;
    head = 0;
    count = 0;
    dropped = 0;
    lastAtUs = null;
  }

  function makeIterator() {
    let index = 0;
    return {
      next() {
        if (index >= count) return { value: undefined, done: true };
        const event = buffer[(head + index) % maxEvents];
        index += 1;
        return { value: event, done: false };
      },
      [Symbol.iterator]() {
        return this;
      },
    };
  }

  const log = {
    append,
    events,
    size() {
      return count;
    },
    capacity() {
      return maxEvents;
    },
    droppedCount() {
      return dropped;
    },
    nextSeq() {
      return nextSeq;
    },
    lastAtUs() {
      return lastAtUs;
    },
    runId() {
      return runId;
    },
    seed() {
      return seed;
    },
    modelVersion() {
      return modelVersion;
    },
    parameterVersion() {
      return parameterVersion;
    },
    query,
    replay,
    digest,
    toJSON,
    clear,
    [Symbol.iterator]: makeIterator,
  };
  return Object.freeze(log);
}

// fromJSON(snapshot, options) -> 事件日志(把 toJSON 的结果原样还原,digest 不变)
// options.maxEvents 可覆盖快照容量(必须 >= 快照内事件数,否则历史会被立刻覆盖)
export function eventLogFromJSON(snapshot, options = {}) {
  if (!isPlainObject(snapshot)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_JSON, '快照必须是纯对象');
  }
  const events = snapshot.events;
  if (!Array.isArray(events)) {
    throw logError(EVENT_LOG_ERRORS.INVALID_JSON, '快照缺少 events 数组');
  }
  const opts = isPlainObject(options) ? options : {};
  // 存活事件的首条 seq 就是续写游标(环形覆盖后不为 0);空快照则沿用快照的 nextSeq
  const startSeq = events.length > 0 ? events[0].seq : snapshot.nextSeq;
  const log = createEventLog({
    maxEvents: opts.maxEvents === undefined ? snapshot.maxEvents : opts.maxEvents,
    runId: snapshot.runId,
    modelVersion: snapshot.modelVersion,
    parameterVersion: snapshot.parameterVersion,
    seed: snapshot.seed,
    volatileFields: snapshot.volatileFields,
    startSeq,
    restore: { droppedCount: snapshot.droppedCount, lastAtUs: snapshot.lastAtUs },
  });
  if (events.length > log.capacity()) {
    throw logError(
      EVENT_LOG_ERRORS.INVALID_JSON,
      `快照含 ${events.length} 条事件,超过容量 ${log.capacity()}`,
    );
  }
  for (const event of events) {
    // 快照里的信封已完整:seq / eventId / 版本字段原样回填,仍交给 append 复核
    log.append(event);
  }
  return log;
}

export default createEventLog;
