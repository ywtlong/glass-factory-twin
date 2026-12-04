// 离线回放与误差评估(DT-308)。
// 依据 04-离线校准与效果验证详细设计 第 7 章(回放验证)与第 7.3 节(建议门禁):
//   - 回放输入固定:订单 / 设备日历 / 故障事件 / 参数版本 / seed 由调用方传入(本模块不改写);
//   - 比较指标:完工数、完工时间、WIP、等待时间、瓶颈利用率、OEE、良率、返工、停机、订单交付;
//   - 门禁:节拍 WAPE 改善 >= 20%、OEE 绝对误差 <= 5 个百分点、良率 <= 2 个百分点、
//     完工数相对误差 <= 10%。
//
// 回放模型(刻意保持最小的离散事件语义,便于手算核对):
//   1. 事件按开始时间稳定排序(同一时刻按 observationId),保证同输入同输出、无随机;
//   2. 每个资源按 capacity 个并行槽位推进,事件到达时若槽位全忙则排队等待(wait 计入
//      RESOURCE_BUSY),绝不"压缩"或"跳过"等待,否则 WIP 与节拍会被高估;
//   3. 时长口径优先用日志实测(endAt - startAt);实测缺失时用 durationSeconds;
//      再缺则用参数集给的 durations[operationId](此时算"仿真时长",在 warnings 里留痕);
//   4. censored(未完)事件不产生完工,只计入期末 WIP,不当成已完成(04 §5.2)。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO;不读时钟、不用随机数(同输入必同输出)。

export const REPLAY_CODES = Object.freeze({
  INPUT_INVALID: 'CAL_REPLAY_INPUT_INVALID',
  EMPTY_OBSERVATIONS: 'CAL_REPLAY_EMPTY_OBSERVATIONS',
  DURATION_UNKNOWN: 'CAL_REPLAY_DURATION_UNKNOWN',
  TIME_INVALID: 'CAL_REPLAY_TIME_INVALID',
  CENSORED_UNFINISHED: 'CAL_REPLAY_CENSORED_UNFINISHED',
  IDEAL_CYCLE_MISSING: 'CAL_REPLAY_IDEAL_CYCLE_MISSING',
  COMPARE_INVALID: 'CAL_REPLAY_COMPARE_INVALID',
  COMPARE_NO_GROUPS: 'CAL_REPLAY_COMPARE_NO_GROUPS',
});

// 04 §7.3 建议门禁:kind 表示误差口径(REL 相对 / ABS_PP 绝对百分点 / ABS 绝对值)
export const DEFAULT_REPLAY_GATES = Object.freeze({
  completedCount: { kind: 'REL', limit: 0.1, label: '完工数相对误差' },
  oee: { kind: 'ABS', limit: 0.05, label: 'OEE 绝对误差' },
  yieldRate: { kind: 'ABS', limit: 0.02, label: '良率绝对误差' },
});

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})$/;

function isoMs(value) {
  if (typeof value !== 'string' || !ISO_WITH_TZ.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function safeDiv(a, b) {
  if (!isNum(a) || !isNum(b) || b === 0) return null;
  return a / b;
}

function clamp01(v) {
  if (!isNum(v)) return null;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

// 参数集 durations 支持三种形态:对象映射、数组条目、null
function buildDurationIndex(durations) {
  const index = new Map();
  if (isPlainObject(durations)) {
    for (const key of Object.keys(durations)) {
      const v = durations[key];
      if (isNum(v)) index.set(key, v);
      else if (isPlainObject(v) && isNum(v.seconds)) index.set(key, v.seconds);
    }
  } else if (Array.isArray(durations)) {
    for (const item of durations) {
      if (!isPlainObject(item)) continue;
      const key = isNonEmptyString(item.operationId) ? item.operationId : item.parameterId;
      const seconds = isNum(item.seconds) ? item.seconds : isPlainObject(item.values) ? item.values.seconds : null;
      if (isNonEmptyString(key) && isNum(seconds)) index.set(key, seconds);
    }
  }
  return index;
}

// 资源定义:数组或对象映射都接受;capacity 缺省 1(单机)
function buildResourceIndex(resources) {
  const index = new Map();
  const push = (res) => {
    if (!isPlainObject(res)) return;
    const key = isNonEmptyString(res.resourceKey)
      ? res.resourceKey
      : isNonEmptyString(res.resourceId)
        ? res.resourceId
        : isNonEmptyString(res.equipmentId)
          ? res.equipmentId
          : isNonEmptyString(res.operationId)
            ? res.operationId
            : null;
    if (key === null) return;
    index.set(key, {
      resourceKey: key,
      capacity: isNum(res.capacity) && res.capacity >= 1 ? Math.floor(res.capacity) : 1,
      // 计划时间:未给时由回放窗口推导(见 replayObservations)
      plannedSeconds: isNum(res.plannedSeconds) && res.plannedSeconds >= 0 ? res.plannedSeconds : null,
      idealCycleSeconds: isNum(res.idealCycleSeconds) && res.idealCycleSeconds > 0 ? res.idealCycleSeconds : null,
      downtimeSeconds: isNum(res.downtimeSeconds) && res.downtimeSeconds >= 0 ? res.downtimeSeconds : 0,
      operationId: isNonEmptyString(res.operationId) ? res.operationId : null,
    });
  };
  if (Array.isArray(resources)) resources.forEach(push);
  else if (isPlainObject(resources)) {
    for (const key of Object.keys(resources)) {
      const v = resources[key];
      push(isPlainObject(v) ? { resourceKey: key, ...v } : { resourceKey: key });
    }
  }
  return index;
}

// 事件取资源键:resourceId > equipmentId > operationId(三级退化,保证总能落到槽位)
function resourceKeyOf(event) {
  if (isNonEmptyString(event.resourceId)) return event.resourceId;
  if (isNonEmptyString(event.equipmentId)) return event.equipmentId;
  if (isNonEmptyString(event.operationId)) return event.operationId;
  return null;
}

/**
 * 按时间推进回放一批工序事件。
 *
 * @param {object} input
 * @param {object[]} input.observations 工序观测(或仿真事件),按时间推进
 * @param {object|object[]} [input.durations] 参数集时长:缺失实测时长时的回退来源
 * @param {object|object[]} [input.resources] 资源定义:capacity / plannedSeconds / idealCycleSeconds
 * @param {object} [input.dueDates] 订单交期映射 { orderId: iso }
 * @param {object} [options]
 * @param {string} [options.startAtIso] 回放窗口起点(默认取最早事件)
 * @param {string} [options.endAtIso] 回放窗口终点(默认取最晚完成)
 * @returns {object} 回放结果:完工数 / WIP / 等待 / OEE / 良率 / 订单交付
 */
export function replayObservations(input, options = {}) {
  const errors = [];
  const warnings = [];
  const src = isPlainObject(input) ? input : {};
  const observationList = Array.isArray(src.observations) ? src.observations : null;

  if (observationList === null) {
    errors.push({
      code: REPLAY_CODES.INPUT_INVALID,
      field: 'observations',
      message: 'observations 必须是数组,否则无法回放',
    });
    return emptyReplay(errors, warnings);
  }
  if (observationList.length === 0) {
    errors.push({
      code: REPLAY_CODES.EMPTY_OBSERVATIONS,
      field: 'observations',
      message: '回放事件为空,无法给出任何指标(不得报告为通过)',
    });
    return emptyReplay(errors, warnings);
  }

  const durationIndex = buildDurationIndex(src.durations);
  const resourceIndex = buildResourceIndex(src.resources);
  const dueDates = isPlainObject(src.dueDates) ? src.dueDates : {};

  // ---------- 1. 事件归一化 + 稳定排序 ----------
  const events = [];
  let skippedCount = 0;
  let excludedCount = 0;
  let censoredCount = 0;

  for (let i = 0; i < observationList.length; i++) {
    const raw = observationList[i];
    if (!isPlainObject(raw)) {
      skippedCount += 1;
      warnings.push({
        code: REPLAY_CODES.INPUT_INVALID,
        eventId: `#idx${i}`,
        message: '事件不是对象,已跳过',
      });
      continue;
    }
    const eventId = isNonEmptyString(raw.observationId)
      ? raw.observationId
      : isNonEmptyString(raw.eventId)
        ? raw.eventId
        : `#idx${i}`;

    // 被清洗规则排除的事件不参与回放,但必须计数留痕(禁止静默丢弃)
    if (raw.included === false) {
      excludedCount += 1;
      continue;
    }

    const startMs = isoMs(raw.startAtIso);
    const endMs = isoMs(raw.endAtIso);
    if (startMs === null && endMs === null) {
      skippedCount += 1;
      warnings.push({
        code: REPLAY_CODES.TIME_INVALID,
        eventId,
        message: '事件既无开始时间也无结束时间,无法定位到时间轴',
      });
      continue;
    }

    // 时长口径:实测跨度 > durationSeconds > 参数集回退
    let durationSeconds = null;
    let durationSource = null;
    if (startMs !== null && endMs !== null && endMs > startMs) {
      durationSeconds = (endMs - startMs) / 1000;
      durationSource = 'MEASURED_SPAN';
    } else if (isNum(raw.durationSeconds) && raw.durationSeconds > 0) {
      durationSeconds = raw.durationSeconds;
      durationSource = 'MEASURED_DURATION';
    } else {
      const opKey = isNonEmptyString(raw.operationId) ? raw.operationId : null;
      const eqKey = isNonEmptyString(raw.equipmentId) ? raw.equipmentId : null;
      const fallback =
        (opKey && eqKey && durationIndex.has(`${eqKey}:${opKey}`) ? durationIndex.get(`${eqKey}:${opKey}`) : null) ??
        (opKey && durationIndex.has(opKey) ? durationIndex.get(opKey) : null);
      if (isNum(fallback) && fallback > 0) {
        durationSeconds = fallback;
        durationSource = 'PARAMETER_FALLBACK';
        warnings.push({
          code: REPLAY_CODES.DURATION_UNKNOWN,
          eventId,
          message: `事件缺实测时长,回退到参数集 ${fallback}s(仿真时长,非实测)`,
        });
      }
    }

    if (durationSeconds === null) {
      skippedCount += 1;
      warnings.push({
        code: REPLAY_CODES.DURATION_UNKNOWN,
        eventId,
        message: '事件没有可用时长(实测与参数集都没有),无法推进时间轴',
      });
      continue;
    }

    const startAt = startMs !== null ? startMs : endMs - durationSeconds * 1000;
    const censored = raw.censored === true;
    if (censored) censoredCount += 1;

    events.push({
      eventId,
      orderId: isNonEmptyString(raw.orderId) ? raw.orderId : null,
      pieceId: isNonEmptyString(raw.pieceId) ? raw.pieceId : null,
      operationId: isNonEmptyString(raw.operationId) ? raw.operationId : null,
      resourceKey: resourceKeyOf(raw),
      startMs: startAt,
      durationSeconds,
      durationSource,
      censored,
      qualityPass: raw.qualityPass === true ? true : raw.qualityPass === false ? false : null,
      interruptionSeconds: isNum(raw.interruptionSeconds) && raw.interruptionSeconds > 0 ? raw.interruptionSeconds : 0,
      setupSeconds: isNum(raw.setupSeconds) && raw.setupSeconds > 0 ? raw.setupSeconds : 0,
      quantity: isNum(raw.quantity) && raw.quantity > 0 ? raw.quantity : 1,
    });
  }

  events.sort((a, b) => {
    if (a.startMs !== b.startMs) return a.startMs - b.startMs;
    if (a.eventId !== b.eventId) return a.eventId < b.eventId ? -1 : 1;
    return 0;
  });

  if (events.length === 0) {
    errors.push({
      code: REPLAY_CODES.EMPTY_OBSERVATIONS,
      field: 'observations',
      message: `没有可回放的事件(跳过 ${skippedCount} 条 / 排除 ${excludedCount} 条),报告无法验证`,
    });
    const res = emptyReplay(errors, warnings);
    res.excludedCount = excludedCount;
    res.skippedCount = skippedCount;
    return res;
  }

  // ---------- 2. 时间推进 ----------
  // 资源槽位:按资源键维护 capacity 个"下一次空闲时刻",取最早空闲槽位即经典多机 FIFO。
  const slots = new Map();
  const resourceStats = new Map();
  const wipChanges = [];
  let completedCount = 0;
  let completedUnits = 0;
  let waitTotalSeconds = 0;
  let waitingCount = 0;
  const completedPieces = new Set();
  let minStartMs = null;
  let maxFinishMs = null;
  const orderAgg = new Map();

  const statsOf = (key) => {
    if (!resourceStats.has(key)) {
      const def = resourceIndex.get(key);
      resourceStats.set(key, {
        resourceKey: key,
        capacity: def ? def.capacity : 1,
        units: 0,
        completedUnits: 0,
        goodUnits: 0,
        busySeconds: 0,
        waitSeconds: 0,
        waitingCount: 0,
        downtimeSeconds: def ? def.downtimeSeconds : 0,
        plannedSeconds: def ? def.plannedSeconds : null,
        idealCycleSeconds: def ? def.idealCycleSeconds : null,
        measuredDurationSum: 0,
        measuredDurationCount: 0,
        parameterFallbackCount: 0,
      });
    }
    return resourceStats.get(key);
  };

  for (const ev of events) {
    // 无资源键的事件不占用槽位,按到达即开工处理(避免把数据缺口算成等待)
    const key = ev.resourceKey === null ? '__UNASSIGNED__' : ev.resourceKey;
    const stats = statsOf(key);
    const capacity = stats.capacity;

    if (!slots.has(key)) slots.set(key, new Array(capacity).fill(-Infinity));
    const resourceSlots = slots.get(key);

    let earliestSlot = 0;
    for (let s = 1; s < resourceSlots.length; s++) {
      if (resourceSlots[s] < resourceSlots[earliestSlot]) earliestSlot = s;
    }
    const slotFreeAt = resourceSlots[earliestSlot];
    const startedAt = Math.max(ev.startMs, isNum(slotFreeAt) ? slotFreeAt : ev.startMs);
    const waitSeconds = Math.max(0, (startedAt - ev.startMs) / 1000);
    if (waitSeconds > 0) {
      waitTotalSeconds += waitSeconds;
      waitingCount += 1;
      stats.waitSeconds += waitSeconds;
      stats.waitingCount += 1;
    }

    // WIP 在"到达"时 +1(排队中的件仍然在制),完工时 -1;
    // 若按"开工"才 +1,排队堆积会被算成 0 WIP,掩盖瓶颈。
    wipChanges.push({ atMs: ev.startMs, delta: 1, kind: 'ARRIVE', eventId: ev.eventId });

    if (minStartMs === null || ev.startMs < minStartMs) minStartMs = ev.startMs;
    stats.units += ev.quantity;
    stats.busySeconds += ev.durationSeconds;
    stats.downtimeSeconds += ev.interruptionSeconds;
    if (ev.durationSource === 'MEASURED_SPAN' || ev.durationSource === 'MEASURED_DURATION') {
      stats.measuredDurationSum += ev.durationSeconds;
      stats.measuredDurationCount += 1;
    } else if (ev.durationSource === 'PARAMETER_FALLBACK') {
      stats.parameterFallbackCount += 1;
    }

    // 截断事件占用槽位到回放窗口结束,但不产生完工(04 §5.2)
    if (ev.censored) {
      continue;
    }

    const finishMs = startedAt + ev.durationSeconds * 1000;
    resourceSlots[earliestSlot] = finishMs;
    wipChanges.push({ atMs: finishMs, delta: -1, kind: 'FINISH', eventId: ev.eventId });

    completedCount += 1;
    completedUnits += ev.quantity;
    stats.completedUnits += ev.quantity;
    if (ev.qualityPass === true) stats.goodUnits += ev.quantity;
    if (ev.pieceId !== null) completedPieces.add(ev.pieceId);
    else if (ev.orderId !== null) completedPieces.add(`${ev.orderId}:${ev.eventId}`);
    else completedPieces.add(ev.eventId);

    if (maxFinishMs === null || finishMs > maxFinishMs) maxFinishMs = finishMs;

    const orderKey = ev.orderId === null ? '__UNASSIGNED__' : ev.orderId;
    if (!orderAgg.has(orderKey)) {
      orderAgg.set(orderKey, {
        orderId: ev.orderId,
        units: 0,
        completedUnits: 0,
        firstStartMs: ev.startMs,
        lastFinishMs: null,
        pendingCount: 0,
        censoredCount: 0,
      });
    }
    const agg = orderAgg.get(orderKey);
    agg.completedUnits += ev.quantity;
    if (agg.lastFinishMs === null || finishMs > agg.lastFinishMs) agg.lastFinishMs = finishMs;
  }

  // WIP 变化序列:先按时间排序(同一时刻先释放后进入,避免虚高峰值),再累计成曲线。
  // 这样输出的 series 是单调时间轴,可以直接画图,也能手算核对峰值。
  wipChanges.sort((a, b) => {
    if (a.atMs !== b.atMs) return a.atMs - b.atMs;
    const rank = (x) => (x.kind === 'FINISH' ? 0 : 1);
    return rank(a) - rank(b);
  });
  const wipSeries = [];
  let peakWip = 0;
  let runningWip = 0;
  for (const c of wipChanges) {
    runningWip += c.delta;
    if (runningWip > peakWip) peakWip = runningWip;
    wipSeries.push({
      atMs: c.atMs,
      atIso: new Date(c.atMs).toISOString(),
      wip: runningWip,
      kind: c.kind,
      eventId: c.eventId,
    });
  }

  // 截断事件留下的 WIP:回放结束时仍未完工
  const finalWip = runningWip;
  if (censoredCount > 0) {
    warnings.push({
      code: REPLAY_CODES.CENSORED_UNFINISHED,
      eventId: null,
      message: `有 ${censoredCount} 条截断事件未完工,计入期末 WIP,不计入完工数`,
    });
  }

  const windowStartMs = isoMs(options.startAtIso) !== null ? isoMs(options.startAtIso) : minStartMs;
  const windowEndMs = isoMs(options.endAtIso) !== null ? isoMs(options.endAtIso) : maxFinishMs;
  const spanSeconds =
    isNum(windowStartMs) && isNum(windowEndMs) && windowEndMs > windowStartMs
      ? (windowEndMs - windowStartMs) / 1000
      : 0;

  // ---------- 3. OEE(04 §7.2)= 可用率 x 性能 x 质量 ----------
  // 每个资源单独算再按单位数加权汇总,避免"用整厂平均掩盖瓶颈设备"。
  const byResource = Array.from(resourceStats.values())
    .sort((a, b) => (a.resourceKey < b.resourceKey ? -1 : a.resourceKey > b.resourceKey ? 1 : 0))
    .map((s) => {
      const planned = s.plannedSeconds !== null ? s.plannedSeconds : spanSeconds;
      const runSeconds = Math.max(0, planned - s.downtimeSeconds);
      const availability = safeDiv(runSeconds, planned);
      // 理想节拍必须由资源声明。没声明就取实测平均时长会让 performance 恒等于 1,
      // 那等于把"性能损失"直接定义成 0,属于自证;此时 OEE 一率为 null 并留警告。
      const idealCycle = s.idealCycleSeconds !== null ? s.idealCycleSeconds : null;
      const performance = isNum(idealCycle) ? safeDiv(idealCycle * s.completedUnits, runSeconds) : null;
      // OEE 质量分量按"总产出"算:质检结论未知的件计入产出但不计为合格(严格口径);
      // 良率 yield.rate 则只统计有判定结论的样本,两者口径不同,报告里不能互相替代。
      const quality = safeDiv(s.goodUnits, s.completedUnits);
      const oee = [availability, performance, quality].every(isNum)
        ? clamp01(availability) * clamp01(performance) * clamp01(quality)
        : null;
      return {
        resourceKey: s.resourceKey,
        // 无资源键的事件聚成 __UNASSIGNED__:它反映数据缺口,不参与整厂 OEE 汇总
        unassigned: s.resourceKey === '__UNASSIGNED__',
        capacity: s.capacity,
        units: s.units,
        completedUnits: s.completedUnits,
        goodUnits: s.goodUnits,
        plannedSeconds: planned,
        downtimeSeconds: s.downtimeSeconds,
        runSeconds,
        busySeconds: s.busySeconds,
        idealCycleSeconds: idealCycle,
        idealCycleSource: isNum(idealCycle) ? 'DECLARED' : null,
        // 实测平均时长仅作参考,不冒充理想节拍
        measuredMeanSeconds:
          s.measuredDurationCount > 0 ? s.measuredDurationSum / s.measuredDurationCount : null,
        availability: clamp01(availability),
        performance: clamp01(performance),
        quality: clamp01(quality),
        oee,
        utilization: clamp01(safeDiv(s.busySeconds, planned)),
        waitSeconds: s.waitSeconds,
        waitingCount: s.waitingCount,
        parameterFallbackCount: s.parameterFallbackCount,
      };
    });

  // 汇总 OEE:各分量按"实际时长/单位数"加权,而不是简单平均各资源 OEE
  let aggPlanned = 0;
  let aggRun = 0;
  let aggIdeal = 0;
  let aggGood = 0;
  let aggUnits = 0;
  for (const r of byResource) {
    if (r.unassigned) continue;
    aggPlanned += r.plannedSeconds || 0;
    aggRun += r.runSeconds || 0;
    if (isNum(r.idealCycleSeconds)) aggIdeal += r.idealCycleSeconds * r.completedUnits;
    aggGood += r.goodUnits || 0;
    aggUnits += r.completedUnits || 0;
  }
  const aggAvailability = clamp01(safeDiv(aggRun, aggPlanned));
  // 只有声明了理想节拍的资源才进性能分母,否则宁可给 null 也不给"性能 100%"的假结论
  const aggPerformance = aggIdeal > 0 ? clamp01(safeDiv(aggIdeal, aggRun)) : null;
  const aggQuality = clamp01(safeDiv(aggGood, aggUnits));
  const oeeValue =
    [aggAvailability, aggPerformance, aggQuality].every(isNum)
      ? aggAvailability * aggPerformance * aggQuality
      : null;
  const missingIdealCycle = byResource.filter((r) => !r.unassigned && !isNum(r.idealCycleSeconds));
  if (oeeValue === null) {
    warnings.push({
      code: REPLAY_CODES.IDEAL_CYCLE_MISSING,
      eventId: null,
      message:
        missingIdealCycle.length > 0
          ? `${missingIdealCycle.length} 个资源未声明 idealCycleSeconds,OEE 性能分量与 OEE 记为 null(不用实测均值自证)`
          : '缺少可用产出或计划工时,OEE 记为 null',
    });
  }

  // ---------- 4. 良率 ----------
  let passCount = 0;
  let failCount = 0;
  let unknownQualityCount = 0;
  for (const ev of events) {
    if (ev.censored) continue;
    if (ev.qualityPass === true) passCount += 1;
    else if (ev.qualityPass === false) failCount += 1;
    else unknownQualityCount += 1;
  }
  const yieldRate = safeDiv(passCount, passCount + failCount);

  // ---------- 5. 订单交付 ----------
  const orders = Array.from(orderAgg.values())
    .filter((o) => o.orderId !== null)
    .sort((a, b) => (a.orderId < b.orderId ? -1 : a.orderId > b.orderId ? 1 : 0))
    .map((o) => {
      const dueIso = isNonEmptyString(dueDates[o.orderId]) ? dueDates[o.orderId] : null;
      const dueMs = isoMs(dueIso);
      const deliveredAtIso = isNum(o.lastFinishMs) ? new Date(o.lastFinishMs).toISOString() : null;
      return {
        orderId: o.orderId,
        completedUnits: o.completedUnits,
        deliveredAtIso,
        dueAtIso: dueIso,
        onTime: isNum(dueMs) && isNum(o.lastFinishMs) ? o.lastFinishMs <= dueMs : null,
        leadTimeSeconds: isNum(o.lastFinishMs) ? (o.lastFinishMs - o.firstStartMs) / 1000 : null,
        status: deliveredAtIso === null ? 'IN_PROGRESS' : 'COMPLETED',
      };
    });
  const onTimeKnown = orders.filter((o) => o.onTime !== null);
  const onTimeCount = onTimeKnown.filter((o) => o.onTime).length;

  const unassignedOrderUnits = orderAgg.has('__UNASSIGNED__') ? orderAgg.get('__UNASSIGNED__').completedUnits : 0;

  return {
    ok: true,
    eventCount: events.length,
    excludedCount,
    skippedCount,
    censoredCount,
    completedCount,
    completedPieces: completedPieces.size,
    completedUnits,
    throughput: {
      perHour: spanSeconds > 0 ? completedUnits / (spanSeconds / 3600) : null,
      perSecond: spanSeconds > 0 ? completedUnits / spanSeconds : null,
    },
    wip: {
      peak: peakWip,
      final: finalWip,
      series: wipSeries,
    },
    wait: {
      totalSeconds: waitTotalSeconds,
      averageSeconds: waitingCount > 0 ? waitTotalSeconds / waitingCount : null,
      waitingCount,
    },
    oee: {
      value: oeeValue,
      availability: aggAvailability,
      performance: aggPerformance,
      quality: aggQuality,
      byResource,
    },
    yield: {
      passCount,
      failCount,
      unknownCount: unknownQualityCount,
      rate: yieldRate,
    },
    orders,
    delivery: {
      orderCount: orders.length,
      onTimeCount,
      onTimeKnownCount: onTimeKnown.length,
      onTimeRate: safeDiv(onTimeCount, onTimeKnown.length),
      unassignedUnits: unassignedOrderUnits,
    },
    resourceUtilization: byResource.map((r) => ({
      resourceKey: r.resourceKey,
      units: r.completedUnits,
      busySeconds: r.busySeconds,
      plannedSeconds: r.plannedSeconds,
      utilization: r.utilization,
    })),
    window: {
      startIso: isNum(windowStartMs) ? new Date(windowStartMs).toISOString() : null,
      endIso: isNum(windowEndMs) ? new Date(windowEndMs).toISOString() : null,
      spanSeconds,
    },
    warnings,
    errors,
  };
}

function emptyReplay(errors, warnings) {
  return {
    ok: false,
    eventCount: 0,
    excludedCount: 0,
    skippedCount: 0,
    censoredCount: 0,
    completedCount: 0,
    completedPieces: 0,
    completedUnits: 0,
    throughput: { perHour: null, perSecond: null },
    wip: { peak: 0, final: 0, series: [] },
    wait: { totalSeconds: 0, averageSeconds: null, waitingCount: 0 },
    oee: { value: null, availability: null, performance: null, quality: null, byResource: [] },
    yield: { passCount: 0, failCount: 0, unknownCount: 0, rate: null },
    orders: [],
    delivery: { orderCount: 0, onTimeCount: 0, onTimeKnownCount: 0, onTimeRate: null, unassignedUnits: 0 },
    resourceUtilization: [],
    window: { startIso: null, endIso: null, spanSeconds: 0 },
    warnings,
    errors,
  };
}

// ---------- 误差比较 ----------

function emptyAcc() {
  return { n: 0, absErrorSum: 0, actualSum: 0, biasSum: 0, simSum: 0 };
}

function finalizeAcc(acc) {
  return {
    sampleCount: acc.n,
    simSum: acc.simSum,
    actualSum: acc.actualSum,
    absErrorSum: acc.absErrorSum,
    // WAPE 的权重是实际值之和,不是样本数(分母写成 n 就退化成 MAE)
    wape: acc.actualSum > 0 ? acc.absErrorSum / acc.actualSum : null,
    mae: acc.n > 0 ? acc.absErrorSum / acc.n : null,
    bias: acc.n > 0 ? acc.biasSum / acc.n : null,
  };
}

function comparePairs(pairs) {
  const acc = emptyAcc();
  const items = [];
  for (const p of pairs) {
    const sim = p.sim;
    const actual = p.actual;
    const absError = Math.abs(sim - actual);
    const signed = sim - actual;
    acc.n += 1;
    acc.absErrorSum += absError;
    acc.actualSum += Math.abs(actual);
    acc.simSum += sim;
    acc.biasSum += signed;
    items.push({
      groupKey: p.groupKey,
      sim,
      actual,
      absError,
      signedError: signed,
      relError: actual !== 0 ? signed / Math.abs(actual) : null,
    });
  }
  return { ...finalizeAcc(acc), items };
}

function gateCheck(gate, simValue, actualValue) {
  if (!isNum(simValue) || !isNum(actualValue)) {
    return { ...gate, sim: simValue, actual: actualValue, absError: null, relError: null, pass: null };
  }
  const signed = simValue - actualValue;
  const absError = Math.abs(signed);
  const relError = actualValue !== 0 ? signed / Math.abs(actualValue) : null;
  const measured = gate.kind === 'REL' ? Math.abs(relError === null ? Infinity : relError) : absError;
  return {
    ...gate,
    sim: simValue,
    actual: actualValue,
    absError,
    relError,
    measured,
    pass: isNum(measured) ? measured <= gate.limit + 1e-12 : false,
  };
}

/**
 * 比较模拟回放与实测回放的偏差(04 §7.2/§7.3)。
 *
 * 分组误差口径:
 *   - order:按订单完工单位数,是最贴近"节拍 WAPE"的口径(单位一致);
 *   - resource:按资源完工单位数,用于识别瓶颈设备的局部偏差;
 *   - headline:头部指标(完工数 / OEE / 良率),数字量级不同,只报绝对/相对误差,
 *     不分摊进 WAPE,否则会把"百分点"和"件"混在一个分母里。
 *
 * @param {object} sim 模拟回放结果
 * @param {object} actual 实测回放结果
 * @param {object} [options]
 * @param {object} [options.gates] 覆盖 DEFAULT_REPLAY_GATES
 * @returns {object} { ok, metrics, gates, wape, mae, bias, groupErrors, verdict }
 */
export function compareReplay(sim, actual, options = {}) {
  const errors = [];
  const invalid = (msg) => {
    errors.push({ code: REPLAY_CODES.COMPARE_INVALID, field: 'sim/actual', message: msg });
    return {
      ok: false,
      verdict: 'INVALID_INPUT',
      metrics: [],
      gates: [],
      wape: { order: null, resource: null },
      mae: { order: null, resource: null },
      bias: { order: null, resource: null },
      groupErrors: { order: [], resource: [] },
      errors,
    };
  };
  if (!isPlainObject(sim) || !isPlainObject(actual)) return invalid('模拟与实测回放结果都必须是对象');
  if (!isNum(sim.completedCount) || !isNum(actual.completedCount)) {
    return invalid('回放结果缺少 completedCount,无法比较(检查 replayObservations 是否成功)');
  }

  // ---------- 头部指标 ----------
  const gatesIn = isPlainObject(options.gates) ? options.gates : {};
  const gateDefs = {
    ...DEFAULT_REPLAY_GATES,
    ...(isPlainObject(gatesIn) ? gatesIn : {}),
  };
  const metrics = [
    { key: 'completedCount', label: '完工数', sim: sim.completedCount, actual: actual.completedCount },
    { key: 'completedUnits', label: '完工单位数', sim: sim.completedUnits, actual: actual.completedUnits },
    { key: 'wipPeak', label: 'WIP 峰值', sim: sim.wip ? sim.wip.peak : null, actual: actual.wip ? actual.wip.peak : null },
    {
      key: 'waitAverageSeconds',
      label: '平均等待(秒)',
      sim: sim.wait ? sim.wait.averageSeconds : null,
      actual: actual.wait ? actual.wait.averageSeconds : null,
    },
    {
      key: 'oee',
      label: 'OEE',
      sim: sim.oee ? sim.oee.value : null,
      actual: actual.oee ? actual.oee.value : null,
      gate: gateDefs.oee,
    },
    {
      key: 'yieldRate',
      label: '良率',
      sim: sim.yield ? sim.yield.rate : null,
      actual: actual.yield ? actual.yield.rate : null,
      gate: gateDefs.yieldRate,
    },
  ].map((m) => {
    const gate = m.gate ? gateCheck(m.gate, m.sim, m.actual) : null;
    return {
      key: m.key,
      label: m.label,
      sim: m.sim,
      actual: m.actual,
      absError: isNum(m.sim) && isNum(m.actual) ? Math.abs(m.sim - m.actual) : null,
      signedError: isNum(m.sim) && isNum(m.actual) ? m.sim - m.actual : null,
      relError: isNum(m.sim) && isNum(m.actual) && m.actual !== 0 ? (m.sim - m.actual) / Math.abs(m.actual) : null,
      gate,
    };
  });

  // 完工数门禁用相对误差(04 §7.3 "完工数相对误差 <= 10%")
  const completedGate = gateCheck(gateDefs.completedCount, sim.completedCount, actual.completedCount);
  const gates = [completedGate, metrics.find((m) => m.key === 'oee').gate, metrics.find((m) => m.key === 'yieldRate').gate].filter(
    (g) => g !== null && g !== undefined,
  );

  // ---------- 分组误差 ----------
  const orderPairs = [];
  const actualOrders = new Map();
  for (const o of Array.isArray(actual.orders) ? actual.orders : []) {
    if (!isPlainObject(o) || !isNonEmptyString(o.orderId)) continue;
    actualOrders.set(o.orderId, isNum(o.completedUnits) ? o.completedUnits : 0);
  }
  for (const o of Array.isArray(sim.orders) ? sim.orders : []) {
    if (!isPlainObject(o) || !isNonEmptyString(o.orderId)) continue;
    if (!actualOrders.has(o.orderId)) continue; // 只比较两侧都存在的订单,避免凭空增删进 WAPE
    orderPairs.push({
      groupKey: o.orderId,
      sim: isNum(o.completedUnits) ? o.completedUnits : 0,
      actual: actualOrders.get(o.orderId),
    });
  }
  const orderStats = comparePairs(orderPairs);
  // 只比较两侧都存在的分组:单侧存在的分组单独报,避免"少算订单"被 WAPE 稀释
  const simOnlyOrders = (Array.isArray(sim.orders) ? sim.orders : [])
    .filter((o) => isPlainObject(o) && isNonEmptyString(o.orderId) && !actualOrders.has(o.orderId))
    .map((o) => o.orderId);
  const actualOnlyOrders = Array.from(actualOrders.keys()).filter(
    (id) => !(Array.isArray(sim.orders) ? sim.orders : []).some((o) => isPlainObject(o) && o.orderId === id),
  );

  const resourcePairs = [];
  const actualRes = new Map();
  for (const r of Array.isArray(actual.resourceUtilization) ? actual.resourceUtilization : []) {
    if (!isPlainObject(r) || !isNonEmptyString(r.resourceKey)) continue;
    actualRes.set(r.resourceKey, isNum(r.units) ? r.units : 0);
  }
  for (const r of Array.isArray(sim.resourceUtilization) ? sim.resourceUtilization : []) {
    if (!isPlainObject(r) || !isNonEmptyString(r.resourceKey)) continue;
    if (!actualRes.has(r.resourceKey)) continue;
    resourcePairs.push({
      groupKey: r.resourceKey,
      sim: isNum(r.units) ? r.units : 0,
      actual: actualRes.get(r.resourceKey),
    });
  }
  const resourceStats = comparePairs(resourcePairs);

  if (orderPairs.length === 0 && resourcePairs.length === 0) {
    errors.push({
      code: REPLAY_CODES.COMPARE_NO_GROUPS,
      field: 'orders/resourceUtilization',
      message: '两侧没有共同的订单或资源分组,分组误差无法计算(报告无法验证,不得当成 0 误差)',
    });
  }

  const gatePassed = gates.length > 0 && gates.every((g) => g.pass === true);
  const hasComparable = orderPairs.length > 0 || resourcePairs.length > 0;
  let verdict;
  if (!hasComparable) verdict = 'INSUFFICIENT';
  else if (gatePassed) verdict = 'PASS';
  else verdict = 'FAIL';

  return {
    ok: hasComparable,
    verdict,
    metrics,
    gates,
    gatePassed,
    wape: { order: orderStats.wape, resource: resourceStats.wape },
    mae: { order: orderStats.mae, resource: resourceStats.mae },
    bias: { order: orderStats.bias, resource: resourceStats.bias },
    groupErrors: { order: orderStats.items, resource: resourceStats.items },
    missingGroups: { simOnlyOrders, actualOnlyOrders },
    orderSampleCount: orderPairs.length,
    resourceSampleCount: resourcePairs.length,
    errors,
  };
}
