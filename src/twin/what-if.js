// DT-404 What-if 场景推演纯逻辑
// 作用：给定一条产线基线（工位节拍、并联机台、可用率、前置缓冲、订单需求），
// 施加一串变更（加设备 / 改节拍 / 改缓冲 / 改故障率 / 改订单 / 改时域），
// 输出改前改后的吞吐、WIP、平均等待、瓶颈工位与差量，并给出可行性判定。
// 设计依据：docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-404（3 次点击完成场景）、
// docs/digital-twin-leapfrog/README.md 8.2（瓶颈吞吐预测相对误差 ≤10%，等待原因可解释）。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟与随机依赖；同一输入必须产出同一输出（可复现）。
//
// 模型口径（刻意保持可手算，避免"黑箱仿真"，方便与现场对照）：
//   1. 工位产能 = 3600 / 节拍秒 × 并联机台数 × 可用率，可用率 = 1 - 故障率（占机时间比）。
//   2. 串联产线任一处卡住则全线上限 = 各工位产能最小值（线产能）。
//   3. 需求速率 = 订单总片数 / 时域小时数；实际吞吐 = min(需求速率, 线产能)。
//   4. 工位流入 = min(需求速率, 上游各工位产能最小值)；超出本工位产能的部分按确定性速率堆积，
//      期末队列 = (流入 - 产能) × 时域小时；平均队列取期末的一半（线性增长假设）。
//   5. 平均单件等待 = 平均队列 / 本工位产能（片/(片/秒) = 秒）。
//   6. 提前期 = Σ(节拍秒 / 并联机台) + Σ 平均等待；WIP 按 Little 定律 = 吞吐 × 提前期。
// 全部为确定性算术，不使用随机数，因此"同一输入同一结果"天然成立。

export const WHATIF_SCHEMA_VERSION = '1.0';

// 支持的变更算子。未知算子属于契约错误，直接抛错；已知算子但目标不存在则记为"被拒变更"，
// 因为它可能来自过期的界面状态，应当如实报告而不是让整次推演崩掉。
export const CHANGE_OPS = Object.freeze([
  'addDevice',
  'removeDevice',
  'setMachines',
  'setCycleTime',
  'scaleCycleTime',
  'setBuffer',
  'setFailureRate',
  'setOrder',
  'scaleOrders',
  'addOrder',
  'setHorizon',
  'addStation',
]);

const KNOWN_OPS = new Set(CHANGE_OPS);

const SEC_PER_HOUR = 3600;
const EPS = 1e-9;

// 可行性问题码。blocker 表示该方案物理上跑不通（需求超出产能、无工位），
// warning 表示方案能跑但存在隐患（缓冲不够、变更被拒），不阻断但必须如实展示。
export const FEASIBILITY_CODES = Object.freeze({
  DEMAND_EXCEEDS_CAPACITY: 'DEMAND_EXCEEDS_CAPACITY',
  BUFFER_OVERRUN: 'BUFFER_OVERRUN',
  NO_STATIONS: 'NO_STATIONS',
  CHANGE_STATION_UNKNOWN: 'CHANGE_STATION_UNKNOWN',
  CHANGE_INVALID: 'CHANGE_INVALID',
  ORDER_UNKNOWN: 'ORDER_UNKNOWN',
});

const FATAL_CODES = new Set([
  FEASIBILITY_CODES.DEMAND_EXCEEDS_CAPACITY,
  FEASIBILITY_CODES.NO_STATIONS,
]);

export class WhatIfError extends Error {
  constructor(code, message, path = null) {
    super(message);
    this.name = 'WhatIfError';
    this.code = code;
    this.path = path;
  }
}

const fail = (code, message, path = null) => {
  throw new WhatIfError(code, message, path);
};

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// 输出统一保留 3 位小数：既能挡住 0.1+0.2 的浮点噪声，又足以满足 10% 误差量级的对比。
const round = (value, digits = 3) => {
  if (!Number.isFinite(value)) return null;
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

const readFinite = (value, label, path) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    fail('WHATIF_INPUT_INVALID', `${label} 必须是有限数，实际为 ${String(value)}`, path);
  }
  return parsed;
};

const readPositive = (value, label, path) => {
  const parsed = readFinite(value, label, path);
  if (parsed <= 0) {
    fail('WHATIF_INPUT_INVALID', `${label} 必须大于 0，实际为 ${parsed}`, path);
  }
  return parsed;
};

const readNonNegative = (value, label, path) => {
  const parsed = readFinite(value, label, path);
  if (parsed < 0) {
    fail('WHATIF_INPUT_INVALID', `${label} 不得为负数，实际为 ${parsed}`, path);
  }
  return parsed;
};

const readPositiveInt = (value, label, path) => {
  const parsed = readFinite(value, label, path);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    fail('WHATIF_INPUT_INVALID', `${label} 必须是正整数，实际为 ${String(value)}`, path);
  }
  return parsed;
};

// 故障率是"占机时间比例"，必须落在 [0,1)。等于 1 意味着设备永不产出，属于建模错误。
const readFailureRate = (value, label, path) => {
  const parsed = readFinite(value, label, path);
  if (parsed < 0 || parsed >= 1) {
    fail('WHATIF_INPUT_INVALID', `${label} 必须落在 [0,1)，实际为 ${parsed}`, path);
  }
  return parsed;
};

const readStationId = (value, path) => {
  if (typeof value !== 'string' || value.trim() === '') {
    fail('WHATIF_INPUT_INVALID', 'stationId 必须是非空字符串', path);
  }
  return value.trim();
};

// 缓冲容量用 null 表示"不限"，与 0（不能排队）严格区分，避免 0 被静默当成不限。
const readBuffer = (value, label, path) => {
  if (value === null) return null;
  return readNonNegative(value, label, path);
};

function normalizeStation(station, index) {
  const path = `baseline.stations[${index}]`;
  if (!isPlainObject(station)) {
    fail('WHATIF_INPUT_INVALID', `${path} 必须是对象`, path);
  }
  const stationId = readStationId(station.stationId ?? station.id, `${path}.stationId`);
  return {
    stationId,
    label: typeof station.label === 'string' && station.label.trim() !== '' ? station.label.trim() : stationId,
    machines: readPositiveInt(station.machines === undefined ? 1 : station.machines, `${path}.machines`, `${path}.machines`),
    cycleSec: readPositive(station.cycleSec, `${path}.cycleSec`, `${path}.cycleSec`),
    failureRate: station.failureRate === undefined
      ? 0
      : readFailureRate(station.failureRate, `${path}.failureRate`, `${path}.failureRate`),
    buffer: station.buffer === undefined
      ? null
      : readBuffer(station.buffer, `${path}.buffer`, `${path}.buffer`),
  };
}

function normalizeOrder(order, index) {
  const path = `baseline.orders[${index}]`;
  if (!isPlainObject(order)) {
    fail('WHATIF_INPUT_INVALID', `${path} 必须是对象`, path);
  }
  const orderId = typeof order.orderId === 'string' && order.orderId.trim() !== ''
    ? order.orderId.trim()
    : `ORDER-${index + 1}`;
  return {
    orderId,
    quantity: readNonNegative(order.quantity, `${path}.quantity`, `${path}.quantity`),
  };
}

function normalizeBaseline(baseline) {
  if (!isPlainObject(baseline)) {
    fail('WHATIF_INPUT_INVALID', 'runWhatIf 的 baseline 必须是对象', 'baseline');
  }
  const stationsRaw = baseline.stations === undefined ? [] : baseline.stations;
  if (!Array.isArray(stationsRaw)) {
    fail('WHATIF_INPUT_INVALID', 'baseline.stations 必须是数组', 'baseline.stations');
  }
  const ordersRaw = baseline.orders === undefined ? [] : baseline.orders;
  if (!Array.isArray(ordersRaw)) {
    fail('WHATIF_INPUT_INVALID', 'baseline.orders 必须是数组', 'baseline.orders');
  }
  const stations = stationsRaw.map((station, index) => normalizeStation(station, index));
  const seen = new Set();
  stations.forEach((station, index) => {
    if (seen.has(station.stationId)) {
      fail('WHATIF_INPUT_INVALID', `工位 ID 重复：${station.stationId}`, `baseline.stations[${index}].stationId`);
    }
    seen.add(station.stationId);
  });
  return {
    horizonSec: baseline.horizonSec === undefined
      ? SEC_PER_HOUR
      : readPositive(baseline.horizonSec, 'baseline.horizonSec', 'baseline.horizonSec'),
    stations,
    orders: ordersRaw.map((order, index) => normalizeOrder(order, index)),
  };
}

function normalizeChanges(changes) {
  if (changes === undefined || changes === null) return [];
  if (!Array.isArray(changes)) {
    fail('WHATIF_INPUT_INVALID', 'changes 必须是数组', 'changes');
  }
  changes.forEach((change, index) => {
    const path = `changes[${index}]`;
    if (!isPlainObject(change)) {
      fail('WHATIF_INPUT_INVALID', `${path} 必须是对象`, path);
    }
    const op = typeof change.op === 'string' ? change.op.trim() : '';
    if (!KNOWN_OPS.has(op)) {
      fail('WHATIF_OP_UNKNOWN', `未知变更算子 ${String(change.op)}`, `${path}.op`);
    }
  });
  return changes.map((change) => ({ ...change, op: change.op.trim() }));
}

// 深拷贝只覆盖受支持的字段，保证推演过程绝不回写调用方的基线对象。
function cloneState(state) {
  return {
    horizonSec: state.horizonSec,
    stations: state.stations.map((station) => ({ ...station })),
    orders: state.orders.map((order) => ({ ...order })),
  };
}

const findStation = (state, stationId) => state.stations.find((item) => item.stationId === stationId) || null;

// 单场景计算：先算产能，再算流入/积压/等待，最后按 Little 定律推 WIP。
function computeScenario(state) {
  const horizonHours = state.horizonSec / SEC_PER_HOUR;
  const demandQty = state.orders.reduce((sum, order) => sum + order.quantity, 0);
  const demandRate = demandQty / horizonHours;

  const stations = state.stations.map((station) => {
    const availability = 1 - station.failureRate;
    const capacityPerHour = (SEC_PER_HOUR / station.cycleSec) * station.machines * availability;
    return { ...station, availability, capacityPerHour };
  });

  const rows = [];
  let upstreamCap = Infinity;
  let lineCapacity = Infinity;
  for (const station of stations) {
    // 流入受需求与上游产能双重限制；上游再快也不可能给下游送去更多。
    const inflow = Math.min(demandRate, upstreamCap);
    const load = Math.min(inflow, station.capacityPerHour);
    const utilization = station.capacityPerHour > 0 ? load / station.capacityPerHour : 0;
    const queueRate = Math.max(0, inflow - station.capacityPerHour);
    const queuePieces = queueRate * horizonHours;
    // 有限缓冲时队列只能堆到缓冲容量，多出来的部分在现实中会变成上游阻塞。
    const storedPieces = station.buffer === null ? queuePieces : Math.min(queuePieces, station.buffer);
    // 平均队列取期末的一半（线性增长），再换成平均单件等待秒数。
    const waitSec = station.capacityPerHour > 0
      ? (storedPieces / 2) / station.capacityPerHour * SEC_PER_HOUR
      : 0;
    rows.push({
      stationId: station.stationId,
      label: station.label,
      machines: station.machines,
      cycleSec: station.cycleSec,
      failureRate: station.failureRate,
      buffer: station.buffer,
      availability: station.availability,
      capacityPerHour: station.capacityPerHour,
      inflowPerHour: inflow,
      utilization,
      queuePieces,
      storedPieces,
      waitSec,
      processSec: station.cycleSec / station.machines,
    });
    upstreamCap = Math.min(upstreamCap, station.capacityPerHour);
    lineCapacity = Math.min(lineCapacity, station.capacityPerHour);
  }

  const hasStations = rows.length > 0;
  const effectiveLineCapacity = hasStations ? lineCapacity : 0;
  const throughputPerHour = hasStations ? Math.min(demandRate, effectiveLineCapacity) : 0;
  const leadTimeSec = rows.reduce((sum, row) => sum + row.processSec + row.waitSec, 0);
  const wip = throughputPerHour * leadTimeSec / SEC_PER_HOUR;

  // 瓶颈：先看利用率（谁被占满），再看产能绝对值（谁最慢），最后按工位 ID 升序兜底，
  // 三级兜底保证"并列"时结果与输入顺序无关。
  const ranked = rows.slice().sort((a, b) => {
    if (Math.abs(b.utilization - a.utilization) > 1e-12) return b.utilization - a.utilization;
    if (Math.abs(a.capacityPerHour - b.capacityPerHour) > 1e-12) return a.capacityPerHour - b.capacityPerHour;
    return a.stationId < b.stationId ? -1 : a.stationId > b.stationId ? 1 : 0;
  });
  const bottleneckRow = ranked.length > 0 ? ranked[0] : null;

  const violations = [];
  if (!hasStations) {
    if (demandQty > 0) {
      violations.push({
        code: FEASIBILITY_CODES.NO_STATIONS,
        severity: 'blocker',
        stationId: null,
        message: '需求大于 0 但没有任何工位，无法推演',
      });
    }
  } else if (demandRate > effectiveLineCapacity + EPS) {
    violations.push({
      code: FEASIBILITY_CODES.DEMAND_EXCEEDS_CAPACITY,
      severity: 'blocker',
      stationId: bottleneckRow ? bottleneckRow.stationId : null,
      message: `需求 ${round(demandRate)} 片/小时 超出线产能 ${round(effectiveLineCapacity)} 片/小时，缺口 ${round(demandQty - throughputPerHour * horizonHours)} 片`,
    });
  }

  for (const row of rows) {
    if (row.buffer !== null && row.queuePieces > row.buffer + EPS) {
      violations.push({
        code: FEASIBILITY_CODES.BUFFER_OVERRUN,
        severity: 'warning',
        stationId: row.stationId,
        message: `工位 ${row.label} 需要堆 ${round(row.queuePieces)} 片，超出缓冲 ${row.buffer} 片，上游会被阻塞`,
      });
    }
  }

  return {
    schemaVersion: WHATIF_SCHEMA_VERSION,
    horizonSec: state.horizonSec,
    demandQty: round(demandQty),
    demandPerHour: round(demandRate),
    throughputPerHour: round(throughputPerHour),
    throughputQty: round(throughputPerHour * horizonHours),
    // 需求为 0 时达成率无定义，返回 null 而不是 1，避免"零需求=完美交付"的假结论。
    fulfilmentRate: demandRate > EPS ? round(throughputPerHour / demandRate, 4) : null,
    shortfallQty: round(Math.max(0, demandQty - throughputPerHour * horizonHours)),
    lineCapacityPerHour: hasStations ? round(effectiveLineCapacity) : null,
    wip: round(wip),
    waitSec: round(rows.reduce((sum, row) => sum + row.waitSec, 0)),
    leadTimeSec: round(leadTimeSec),
    bottleneck: bottleneckRow === null
      ? null
      : {
        stationId: bottleneckRow.stationId,
        label: bottleneckRow.label,
        utilization: round(bottleneckRow.utilization, 4),
        capacityPerHour: round(bottleneckRow.capacityPerHour),
        waitSec: round(bottleneckRow.waitSec),
      },
    stations: rows.map((row) => ({
      stationId: row.stationId,
      label: row.label,
      machines: row.machines,
      cycleSec: row.cycleSec,
      failureRate: row.failureRate,
      buffer: row.buffer,
      capacityPerHour: round(row.capacityPerHour),
      utilization: round(row.utilization, 4),
      queuePieces: round(row.queuePieces),
      waitSec: round(row.waitSec),
      blockedUpstream: row.buffer !== null && row.queuePieces > row.buffer + EPS,
    })),
    violations,
    feasible: violations.filter((item) => FATAL_CODES.has(item.code)).length === 0,
  };
}

const rejectChange = (index, change, code, message) => ({
  record: {
    index,
    op: change.op,
    stationId: change.stationId === undefined ? null : change.stationId,
    applied: false,
    code,
    message,
    after: null,
  },
  violations: [{ code, severity: 'warning', stationId: change.stationId ?? null, message }],
});

// 逐条施加变更：每条都记录是否生效与生效后的字段值，便于界面"逐步回放"与审计。
function applyChange(state, change, index) {
  const stationId = change.stationId === undefined ? null : change.stationId;

  if (change.op === 'setHorizon') {
    const horizonSec = Number(change.horizonSec);
    if (!Number.isFinite(horizonSec) || horizonSec <= 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '时域必须是大于 0 的秒数');
    }
    state.horizonSec = horizonSec;
    return {
      record: { index, op: change.op, stationId: null, applied: true, code: null, message: null, after: { horizonSec } },
      violations: [],
    };
  }

  if (change.op === 'addStation') {
    const station = change.station;
    if (!isPlainObject(station)) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, 'addStation 需要 station 对象');
    }
    let normalized;
    try {
      normalized = normalizeStation(station, index);
    } catch (err) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, `新增工位参数非法：${err.message}`);
    }
    if (findStation(state, normalized.stationId) !== null) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, `工位 ${normalized.stationId} 已存在`);
    }
    state.stations.push(normalized);
    return {
      record: {
        index,
        op: change.op,
        stationId: normalized.stationId,
        applied: true,
        code: null,
        message: null,
        after: { stationId: normalized.stationId, cycleSec: normalized.cycleSec, machines: normalized.machines },
      },
      violations: [],
    };
  }

  // 订单类算子不需要工位目标。
  if (change.op === 'scaleOrders') {
    const factor = Number(change.factor);
    if (!Number.isFinite(factor) || factor < 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '订单缩放系数必须是非负数');
    }
    state.orders = state.orders.map((order) => ({ ...order, quantity: order.quantity * factor }));
    const total = state.orders.reduce((sum, order) => sum + order.quantity, 0);
    return {
      record: { index, op: change.op, stationId: null, applied: true, code: null, message: null, after: { totalQty: round(total) } },
      violations: [],
    };
  }

  if (change.op === 'addOrder') {
    const order = change.order;
    if (!isPlainObject(order)) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, 'addOrder 需要 order 对象');
    }
    let normalized;
    try {
      normalized = normalizeOrder(order, state.orders.length);
    } catch (err) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, `新增订单参数非法：${err.message}`);
    }
    state.orders.push(normalized);
    return {
      record: {
        index,
        op: change.op,
        stationId: null,
        applied: true,
        code: null,
        message: null,
        after: { orderId: normalized.orderId, quantity: normalized.quantity },
      },
      violations: [],
    };
  }

  if (change.op === 'setOrder') {
    const orderId = typeof change.orderId === 'string' ? change.orderId.trim() : '';
    const target = state.orders.find((order) => order.orderId === orderId);
    if (!target) {
      return rejectChange(index, change, FEASIBILITY_CODES.ORDER_UNKNOWN, `订单 ${orderId || '(空)'} 不存在`);
    }
    const quantity = Number(change.quantity);
    if (!Number.isFinite(quantity) || quantity < 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '订单数量必须是非负数');
    }
    target.quantity = quantity;
    return {
      record: { index, op: change.op, stationId: null, applied: true, code: null, message: null, after: { orderId, quantity } },
      violations: [],
    };
  }

  // 其余算子都以工位为目标。
  if (typeof stationId !== 'string' || stationId.trim() === '') {
    return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, `${change.op} 需要 stationId`);
  }
  const station = findStation(state, stationId);
  if (!station) {
    return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_STATION_UNKNOWN, `工位 ${stationId} 不存在`);
  }

  const applied = (after) => ({
    record: { index, op: change.op, stationId: station.stationId, applied: true, code: null, message: null, after },
    violations: [],
  });

  if (change.op === 'addDevice' || change.op === 'removeDevice') {
    const count = change.count === undefined ? 1 : Number(change.count);
    if (!Number.isInteger(count) || count <= 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '机台增减数量必须是正整数');
    }
    const next = change.op === 'addDevice' ? station.machines + count : station.machines - count;
    // 机台减到 0 等于把工位删掉，会让串联产线的物理含义消失，这里按非法变更拒绝。
    if (next <= 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, `工位 ${station.stationId} 机台数不能减到 0`);
    }
    station.machines = next;
    return applied({ machines: next });
  }

  if (change.op === 'setMachines') {
    const machines = Number(change.machines);
    if (!Number.isInteger(machines) || machines <= 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '并联机台数必须是正整数');
    }
    station.machines = machines;
    return applied({ machines });
  }

  if (change.op === 'setCycleTime') {
    const cycleSec = Number(change.cycleSec);
    if (!Number.isFinite(cycleSec) || cycleSec <= 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '节拍必须是大于 0 的秒数');
    }
    station.cycleSec = cycleSec;
    return applied({ cycleSec });
  }

  if (change.op === 'scaleCycleTime') {
    const factor = Number(change.factor);
    if (!Number.isFinite(factor) || factor <= 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '节拍缩放系数必须是正数');
    }
    station.cycleSec = station.cycleSec * factor;
    return applied({ cycleSec: round(station.cycleSec) });
  }

  if (change.op === 'setBuffer') {
    // 允许用 null 显式改成"不限"，与数值 0 区分：0 表示不能排队，会让上游立刻阻塞。
    if (change.buffer === null) {
      station.buffer = null;
      return applied({ buffer: null });
    }
    const buffer = Number(change.buffer);
    if (!Number.isFinite(buffer) || buffer < 0) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '缓冲容量必须是非负数或 null');
    }
    station.buffer = buffer;
    return applied({ buffer });
  }

  if (change.op === 'setFailureRate') {
    const failureRate = Number(change.failureRate);
    if (!Number.isFinite(failureRate) || failureRate < 0 || failureRate >= 1) {
      return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, '故障率必须落在 [0,1)');
    }
    station.failureRate = failureRate;
    return applied({ failureRate });
  }

  return rejectChange(index, change, FEASIBILITY_CODES.CHANGE_INVALID, `算子 ${change.op} 尚未实现`);
}

function computeDelta(beforeValue, afterValue, digits = 3) {
  const abs = Number.isFinite(beforeValue) && Number.isFinite(afterValue) ? afterValue - beforeValue : null;
  // 基数为 0 时百分比无定义，返回 null 而不是 Infinity，避免界面显示 "inf%"。
  const pct = Number.isFinite(abs) && Math.abs(beforeValue) > EPS
    ? (abs / Math.abs(beforeValue)) * 100
    : null;
  return {
    before: beforeValue === null ? null : round(beforeValue, digits),
    after: afterValue === null ? null : round(afterValue, digits),
    abs: abs === null ? null : round(abs, digits),
    pct: pct === null ? null : round(pct, 2),
  };
}

function buildSummary(before, after, delta, feasibility) {
  const lines = [];
  const sign = (value) => (value === null ? 'n/a' : `${value >= 0 ? '+' : ''}${value}`);
  lines.push(
    `吞吐 ${before.throughputPerHour} -> ${after.throughputPerHour} 片/小时（${sign(delta.throughputPerHour.pct)}%），`
    + `WIP ${before.wip} -> ${after.wip} 片，平均等待 ${before.waitSec} -> ${after.waitSec} 秒。`,
  );
  if (after.bottleneck) {
    const changedBottleneck = before.bottleneck && before.bottleneck.stationId !== after.bottleneck.stationId;
    lines.push(
      `瓶颈工位为 ${after.bottleneck.label}（利用率 ${Math.round(after.bottleneck.utilization * 1000) / 10}%）`
      + (changedBottleneck ? `，相对基线已从 ${before.bottleneck.label} 转移。` : '，与基线一致。'),
    );
  }
  if (!feasibility.feasible) {
    lines.push('该方案不可行：' + feasibility.violations.filter((item) => item.severity === 'blocker').map((item) => item.message).join('；'));
  } else if (feasibility.violations.length > 0) {
    lines.push('方案可行但存在风险：' + feasibility.violations.map((item) => item.message).join('；'));
  } else {
    lines.push('方案可行，未发现产能或缓冲冲突。');
  }
  return lines.join('');
}

// 对外的唯一入口。返回结构稳定，字段只增不改，方便界面与测试同时消费。
export function runWhatIf(input = {}) {
  if (!isPlainObject(input)) {
    fail('WHATIF_INPUT_INVALID', 'runWhatIf 需要对象参数');
  }
  const baseline = normalizeBaseline(input.baseline);
  const changes = normalizeChanges(input.changes);

  const before = computeScenario(baseline);
  const state = cloneState(baseline);
  const appliedChanges = [];
  const changeViolations = [];
  changes.forEach((change, index) => {
    const outcome = applyChange(state, change, index);
    appliedChanges.push(outcome.record);
    changeViolations.push(...outcome.violations);
  });
  const after = computeScenario(state);

  const violations = [...after.violations, ...changeViolations];
  const blockerCount = violations.filter((item) => FATAL_CODES.has(item.code)).length;

  const delta = {
    throughputPerHour: computeDelta(before.throughputPerHour, after.throughputPerHour),
    throughputQty: computeDelta(before.throughputQty, after.throughputQty),
    wip: computeDelta(before.wip, after.wip),
    waitSec: computeDelta(before.waitSec, after.waitSec),
    leadTimeSec: computeDelta(before.leadTimeSec, after.leadTimeSec),
    bottleneck: {
      before: before.bottleneck ? before.bottleneck.stationId : null,
      after: after.bottleneck ? after.bottleneck.stationId : null,
      changed: (before.bottleneck ? before.bottleneck.stationId : null)
        !== (after.bottleneck ? after.bottleneck.stationId : null),
    },
  };

  const feasibility = {
    feasible: blockerCount === 0,
    blockerCount,
    warningCount: violations.length - blockerCount,
    violations,
  };

  return {
    schemaVersion: WHATIF_SCHEMA_VERSION,
    ok: true,
    baseline: before,
    scenario: after,
    delta,
    feasibility,
    changes: appliedChanges,
    appliedCount: appliedChanges.filter((item) => item.applied).length,
    rejectedCount: appliedChanges.filter((item) => !item.applied).length,
    summary: buildSummary(before, after, delta, feasibility),
  };
}
