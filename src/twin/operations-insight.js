// DT-402/403 运营洞察纯逻辑
// 作用：把仿真事件流里的"等待"翻译成可归因的运营结论——按资源/原因聚合等待次数与时长，
// 计算等待可解释率，排出瓶颈资源 TopN，并生成给使用者的建议文案。
// 设计依据：docs/digital-twin-leapfrog/02-语义内核与资源约束仿真详细设计.md 第 7 节（资源与获取失败原因）、
// docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 10 节（30 秒找到前三个等待原因）。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟与随机依赖，不读写文件、不访问网络，可直接在 Node 中单测。
// 口径：等待事件必须带 reasonCode；无法识别的原因一律归 UNKNOWN 且**照常计入可解释率分母**，
//       目的是让"说不清原因的等待"暴露出来，而不是被统计悄悄吞掉。

export const INSIGHT_SCHEMA_VERSION = '1.0';

// 02 文档 7.2 定义的获取失败原因，是唯一可解释的原因集合。
export const REASON_CODES = Object.freeze([
  'BUSY',
  'DOWN',
  'SETUP',
  'CALENDAR',
  'MATERIAL',
  'CAPACITY',
]);

// 未登记/缺失原因的统一归口。它不是"已知原因"，只用于让缺口可计数。
export const UNKNOWN_REASON = 'UNKNOWN';

// 事件未带 resourceId 时的归口，避免把空字符串当成一个资源去排序。
export const UNASSIGNED_RESOURCE = 'UNASSIGNED';

// 视为等待的事件类型。既接受语义化事件名，也接受 02 文档 7.2 的获取失败事件名。
export const WAIT_EVENT_TYPES = Object.freeze([
  'RESOURCE_WAIT',
  'WAIT_STARTED',
  'WAIT_ENDED',
  'RESOURCE_BLOCKED',
  'RESOURCE_ACQUIRE_FAILED',
  'QUEUE_WAIT',
]);

// 默认取前三个等待原因，对应 04 文档 10.1 的第 2 条任务。
export const DEFAULT_TOP_REASONS = 3;

// 原因的中文短标签，仅用于建议文案，不参与任何计算与排序。
export const REASON_LABELS = Object.freeze({
  BUSY: '资源被占用',
  DOWN: '设备停机',
  SETUP: '换型或首件确认',
  CALENDAR: '班制不可用',
  MATERIAL: '物料不齐',
  CAPACITY: '产能上限',
  UNKNOWN: '未归因',
});

const KNOWN_REASON_SET = new Set(REASON_CODES);
const WAIT_TYPE_SET = new Set(WAIT_EVENT_TYPES);
const US_PER_SEC = 1e6;

export class InsightError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'InsightError';
    this.code = code;
  }
}

const fail = (code, message) => {
  throw new InsightError(code, message);
};

const assertArray = (value, field) => {
  if (!Array.isArray(value)) {
    fail('INSIGHT_INPUT_INVALID', `${field} 必须是数组，实际为 ${typeof value}`);
  }
};

// reasonCode 归一：去空白、转大写；空值归 UNKNOWN。大小写不影响归因，避免采集端写法差异造成假未知。
const normalizeReason = (raw) => {
  if (raw === null || raw === undefined) return UNKNOWN_REASON;
  const text = String(raw).trim().toUpperCase();
  if (!text) return UNKNOWN_REASON;
  return KNOWN_REASON_SET.has(text) ? text : UNKNOWN_REASON;
};

const normalizeResourceId = (raw) => {
  if (raw === null || raw === undefined) return UNASSIGNED_RESOURCE;
  const text = String(raw).trim();
  return text ? text : UNASSIGNED_RESOURCE;
};

// 等待时长统一成微秒：优先 waitUs，其次 durationUs、waitMs、waitSec，全缺省视为 0。
const resolveWaitUs = (event) => {
  const candidates = [
    [event.waitUs, 1],
    [event.durationUs, 1],
    [event.waitMs, 1e3],
    [event.waitSec, US_PER_SEC],
  ];
  for (const [value, scale] of candidates) {
    if (value === null || value === undefined) continue;
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
      fail('INSIGHT_WAIT_DURATION_INVALID', `等待时长非法: ${String(value)}`);
    }
    return num * scale;
  }
  return 0;
};

const isWaitEvent = (event) => {
  if (!event || typeof event !== 'object') return false;
  if (event.isWait === true) return true;
  const type = event.eventType === null || event.eventType === undefined
    ? ''
    : String(event.eventType).trim().toUpperCase();
  if (WAIT_TYPE_SET.has(type)) return true;
  // 兜底：显式给出等待时长的记录也算等待，便于接入旧数据。
  return event.waitUs !== null && event.waitUs !== undefined;
};

// 把原始事件规整成等待记录；非等待事件返回 null，由调用方过滤。
export const normalizeWaitEvent = (event) => {
  if (!isWaitEvent(event)) return null;
  return {
    resourceId: normalizeResourceId(event.resourceId),
    reasonCode: normalizeReason(event.reasonCode),
    waitUs: resolveWaitUs(event),
  };
};

const collectWaitRecords = (events) => {
  assertArray(events, 'events');
  const records = [];
  for (const event of events) {
    const record = normalizeWaitEvent(event);
    if (record) records.push(record);
  }
  return records;
};

// 秒数保留到微秒精度，避免 0.1 + 0.2 这类浮点噪声污染断言与文案。
const toSec = (us) => Math.round(us) / US_PER_SEC;

const compareDescThenAsc = (a, b, descKeys, ascKeys) => {
  for (const key of descKeys) {
    const diff = b[key] - a[key];
    // 差值小于 1 微秒视为并列，避免浮点误差破坏稳定排序。
    if (Math.abs(diff) > 1e-6) return diff > 0 ? 1 : -1;
  }
  for (const key of ascKeys) {
    if (a[key] < b[key]) return -1;
    if (a[key] > b[key]) return 1;
  }
  return 0;
};

const sumBy = (records, key) => records.reduce((acc, item) => acc + item[key], 0);

// 按 (resourceId, reasonCode) 双键聚合，是等待归因的最小事实表。
export const aggregateWaitReasons = (events) => {
  const records = collectWaitRecords(events);
  const bucketMap = new Map();
  for (const record of records) {
    const key = `${record.resourceId}\u0000${record.reasonCode}`;
    const bucket = bucketMap.get(key) || {
      resourceId: record.resourceId,
      reasonCode: record.reasonCode,
      known: KNOWN_REASON_SET.has(record.reasonCode),
      count: 0,
      waitUs: 0,
    };
    bucket.count += 1;
    bucket.waitUs += record.waitUs;
    bucketMap.set(key, bucket);
  }

  const buckets = [...bucketMap.values()]
    .map((bucket) => ({
      resourceId: bucket.resourceId,
      reasonCode: bucket.reasonCode,
      known: bucket.known,
      count: bucket.count,
      waitUs: bucket.waitUs,
      waitSec: toSec(bucket.waitUs),
    }))
    .sort((a, b) => compareDescThenAsc(a, b, ['waitUs', 'count'], ['resourceId', 'reasonCode']));

  const resourceMap = new Map();
  const reasonMap = new Map();
  for (const record of records) {
    const resource = resourceMap.get(record.resourceId) || {
      resourceId: record.resourceId,
      count: 0,
      waitUs: 0,
    };
    resource.count += 1;
    resource.waitUs += record.waitUs;
    resourceMap.set(record.resourceId, resource);

    const reason = reasonMap.get(record.reasonCode) || {
      reasonCode: record.reasonCode,
      known: KNOWN_REASON_SET.has(record.reasonCode),
      count: 0,
      waitUs: 0,
    };
    reason.count += 1;
    reason.waitUs += record.waitUs;
    reasonMap.set(record.reasonCode, reason);
  }

  const byResource = [...resourceMap.values()]
    .map((item) => ({ ...item, waitSec: toSec(item.waitUs) }))
    .sort((a, b) => compareDescThenAsc(a, b, ['waitUs', 'count'], ['resourceId']));

  const byReason = [...reasonMap.values()]
    .map((item) => ({ ...item, waitSec: toSec(item.waitUs) }))
    .sort((a, b) => compareDescThenAsc(a, b, ['count', 'waitUs'], ['reasonCode']));

  const unknownCount = records.filter((record) => !KNOWN_REASON_SET.has(record.reasonCode)).length;
  const totalWaitUs = records.length > 0 ? sumBy(records, 'waitUs') : null;

  return {
    schemaVersion: INSIGHT_SCHEMA_VERSION,
    waitEventCount: records.length,
    // 空集合不返回 0 秒：0 会被误读成"确实没有等待"，而事实是"没有数据"。
    totalWaitUs,
    totalWaitSec: totalWaitUs === null ? null : toSec(totalWaitUs),
    knownCount: records.length - unknownCount,
    unknownCount,
    buckets,
    byResource,
    byReason,
  };
};

// 可解释率 = 已知原因等待次数 / 等待事件总数；空集合返回 null（无数据不等于 0 可解释）。
export const explainabilityRate = (events) => {
  const { waitEventCount, knownCount } = aggregateWaitReasons(events);
  if (waitEventCount === 0) return null;
  return knownCount / waitEventCount;
};

const requireNonNegativeFinite = (value, label) => {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    fail('INSIGHT_RESOURCE_FIELD_INVALID', `${label} 必须是非负数，实际为 ${String(value)}`);
  }
  return num;
};

const readUtilization = (resource, label) => {
  const raw = resource.utilization;
  const num = Number(raw);
  // 利用率是 0..1 的比率，越界说明上游单位写错（比如写成了百分数），必须显式报错而不是静默截断。
  if (!Number.isFinite(num) || num < 0 || num > 1) {
    fail('INSIGHT_UTILIZATION_OUT_OF_RANGE', `${label} 利用率必须落在 0..1，实际为 ${String(raw)}`);
  }
  return num;
};

const readCapacity = (resource, label) => {
  const raw = resource.capacity;
  if (raw === null || raw === undefined) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    fail('INSIGHT_CAPACITY_INVALID', `${label} 容量必须是正数，实际为 ${String(raw)}`);
  }
  return num;
};

const normalizeResource = (resource, index) => {
  if (!resource || typeof resource !== 'object') {
    fail('INSIGHT_INPUT_INVALID', `resources[${index}] 必须是对象`);
  }
  const resourceId = normalizeResourceId(resource.resourceId ?? resource.id);
  const label = `资源 ${resourceId}`;
  return {
    resourceId,
    // 调用方声明的人类可读名（dt-boot 的 LABELS：TEMPERING → 钢化炉）。
    // 首版这里把 label 丢了，rankBottlenecks 的输出只有 resourceId ⇒ 面板
    // `b.label || b.resourceId` 兜底成英文码，客户看到「LAMINATING 100%」
    // （2026-12-07 真机截图实证）。这里只做**透传**：不参与排序、不参与校验，
    // 缺省时仍是 null，交由面板决定怎么显示（不得静默编造中文名）。
    label: typeof resource.label === 'string' && resource.label.length > 0 ? resource.label : null,
    kind: resource.kind ? String(resource.kind) : null,
    capacity: readCapacity(resource, label),
    utilization: readUtilization(resource, label),
    queueLength: requireNonNegativeFinite(resource.queueLength, `${label} 队列长度`),
    // 资源自身声明的等待/阻塞时长优先；未声明时由等待事件推导（见 rankBottlenecks）。
    waitUs: resource.waitUs === null || resource.waitUs === undefined
      ? null
      : requireNonNegativeFinite(resource.waitUs, `${label} 等待时长`),
    blockedUs: resource.blockedUs === null || resource.blockedUs === undefined
      ? null
      : requireNonNegativeFinite(resource.blockedUs, `${label} 阻塞时长`),
  };
};

// 瓶颈排序：利用率优先，其次队列、等待时长、阻塞时长，最后按 resourceId 升序兜底。
// 兜底键的作用是让"四项全并列"的资源顺序与输入顺序无关，保证同一输入永远同一结果。
export const rankBottlenecks = (resources, events) => {
  assertArray(resources, 'resources');
  const aggregation = aggregateWaitReasons(events);

  const waitByResource = new Map();
  for (const item of aggregation.byResource) {
    waitByResource.set(item.resourceId, item);
  }
  // 阻塞时长按"原因属于资源侧不可用"的事件累计，与新资源被排队区分。
  const blockedReasons = new Set(['BUSY', 'DOWN', 'SETUP', 'CALENDAR', 'CAPACITY']);
  const blockedUsByResource = new Map();
  const reasonCountByResource = new Map();
  for (const event of events) {
    const record = normalizeWaitEvent(event);
    if (!record) continue;
    if (!blockedReasons.has(record.reasonCode)) continue;
    blockedUsByResource.set(
      record.resourceId,
      (blockedUsByResource.get(record.resourceId) || 0) + record.waitUs,
    );
    const counter = reasonCountByResource.get(record.resourceId) || new Map();
    counter.set(record.reasonCode, (counter.get(record.reasonCode) || 0) + 1);
    reasonCountByResource.set(record.resourceId, counter);
  }

  const rows = resources.map((resource, index) => {
    const base = normalizeResource(resource, index);
    const derived = waitByResource.get(base.resourceId);
    const waitUs = base.waitUs === null ? (derived ? derived.waitUs : 0) : base.waitUs;
    const blockedUs = base.blockedUs === null
      ? (blockedUsByResource.get(base.resourceId) || 0)
      : base.blockedUs;
    const counter = reasonCountByResource.get(base.resourceId);
    let topReason = null;
    if (counter && counter.size > 0) {
      topReason = [...counter.entries()]
        .sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))[0][0];
    }
    return {
      resourceId: base.resourceId,
      // 与 normalizeResource 同源透传（不在这里另起一套映射，否则又变成两份事实源）
      label: base.label === undefined ? null : base.label,
      kind: base.kind,
      capacity: base.capacity,
      utilization: base.utilization,
      queueLength: base.queueLength,
      waitUs,
      waitSec: toSec(waitUs),
      blockedUs,
      blockedSec: toSec(blockedUs),
      waitCount: derived ? derived.count : 0,
      topReason,
    };
  });

  rows.sort((a, b) => compareDescThenAsc(
    a,
    b,
    ['utilization', 'queueLength', 'waitUs', 'blockedUs'],
    ['resourceId'],
  ));

  return rows.map((row, index) => ({ rank: index + 1, ...row }));
};

// 取前 n 个等待原因，按次数优先、时长次之排序；并列时按原因码升序，保证稳定。
export const topReasons = (events, n = DEFAULT_TOP_REASONS) => {
  const count = Number(n);
  if (!Number.isInteger(count) || count <= 0) {
    fail('INSIGHT_TOP_N_INVALID', `topReasons 的 n 必须是正整数，实际为 ${String(n)}`);
  }
  const { byReason, waitEventCount } = aggregateWaitReasons(events);
  return byReason.slice(0, count).map((item) => ({
    reasonCode: item.reasonCode,
    label: REASON_LABELS[item.reasonCode] || item.reasonCode,
    known: item.known,
    count: item.count,
    waitUs: item.waitUs,
    waitSec: item.waitSec,
    // 占比以等待次数为分母，供 UI 画条形图；无数据时返回 null 而不是 0。
    share: waitEventCount > 0 ? item.count / waitEventCount : null,
  }));
};

const pct = (ratio) => `${Math.round(ratio * 1000) / 10}%`;

const buildSuggestions = (snapshot) => {
  const lines = [];
  const { waitEventCount, unknownCount, bottlenecks, reasons } = snapshot;

  if (waitEventCount === 0) {
    // 没有等待事件时给出可执行的下一步，而不是编造"零等待"的结论。
    lines.push('当前时间窗口没有等待事件，无法归因；请先运仿真或扩大窗口后再看瓶颈。');
    return lines;
  }

  const top = bottlenecks[0];
  if (top) {
    // DT-405 同轮修：这里原先直接用 top.resourceId，于是 DT-404 那个
    // "normalizeResource 丢 label"缺陷只修了列表行，**建议文案仍是英文资源码** ——
    // 面板底部那句「首要瓶颈为 LAMINATING」就是它。同一份数据的两处消费必须同源，
    // 否则"修了一半"看起来像修好了（列表是中文、文案是英文，最容易被当成两个模型）。
    const topName = top.label || top.resourceId;
    lines.push(
      `首要瓶颈为 ${topName}：利用率 ${pct(top.utilization)}、队列 ${top.queueLength}、`
      + `累计等待 ${top.waitSec}s。优先扩容或把负载分流到同类资源。`,
    );
  } else {
    lines.push('未提供资源利用率数据，只能按等待时长排序，建议补齐资源快照。');
  }

  if (reasons.length > 0) {
    const names = reasons.map((item) => `${item.label}(${item.count} 次)`).join('、');
    lines.push(`前三等待原因：${names}。先处理占比最高的原因，再复测瓶颈排名。`);
  }

  if (unknownCount > 0) {
    lines.push(
      `有 ${unknownCount} 次等待缺少可用 reasonCode，已归入 UNKNOWN；`
      + '这部分不可解释，建议先补齐采集再评估改善幅度。',
    );
  }

  return lines;
};

// 一张快照就是 DT-402/403 的全部可见结论：瓶颈 TopN + 前三原因 + 可解释率 + 建议文案。
export const buildInsightSnapshot = (events, resources) => {
  const aggregation = aggregateWaitReasons(events);
  const bottlenecks = resources === null || resources === undefined
    ? []
    : rankBottlenecks(resources, events);
  const reasons = topReasons(events, DEFAULT_TOP_REASONS);
  const rate = aggregation.waitEventCount === 0
    ? null
    : aggregation.knownCount / aggregation.waitEventCount;

  const snapshot = {
    schemaVersion: INSIGHT_SCHEMA_VERSION,
    empty: aggregation.waitEventCount === 0,
    waitEventCount: aggregation.waitEventCount,
    totalWaitUs: aggregation.totalWaitUs,
    totalWaitSec: aggregation.totalWaitSec,
    explainability: {
      rate,
      knownCount: aggregation.knownCount,
      unknownCount: aggregation.unknownCount,
      total: aggregation.waitEventCount,
      // 只有"没有未知原因"才算完全可解释；无数据时给 null，避免被当成达标。
      fullyExplained: aggregation.waitEventCount === 0 ? null : aggregation.unknownCount === 0,
    },
    bottleneckTop: bottlenecks.slice(0, DEFAULT_TOP_REASONS),
    bottleneckAll: bottlenecks,
    reasonTop: reasons,
    resourceCount: bottlenecks.length,
    suggestions: [],
  };

  snapshot.suggestions = buildSuggestions({
    waitEventCount: aggregation.waitEventCount,
    unknownCount: aggregation.unknownCount,
    bottlenecks,
    reasons,
  });

  return snapshot;
};
