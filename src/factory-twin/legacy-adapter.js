// Legacy 适配器(DT-109 / DT-110):把 DES 快照投影成旧 GlassFlow 的只读形状,并给出差异分类。
// 设计依据:02 文档 10(Legacy Adapter)、11(影子对照与切换)。
//
// 两条铁律:
//   ① 适配器只读 DES 事实、只写新对象 —— 旧实现(GlassFlow / Scheduler)一行都不改,
//      这样 legacy 模式与 shadow 模式可以同时存在,切换失败可直接回退;
//   ② 差异必须分类,不能只说"不一致"。四类语义固定:
//        EXPECTED  —— 语义差异(旧帧驱动与新事件驱动的时序不同),不阻断切换;
//        ADAPTER   —— 适配器自己的投影错误(字段缺失/类型错/口径错),阻断;
//        DATA_LOSS —— 事实在投影过程中丢失(少了片、少了订单),阻断;
//        INVARIANT —— 不变量被破坏(数量不守恒、完工多于总数),阻断。
//
// 纯逻辑:零 THREE、零 DOM、零 IO、零随机。

import { MACRO_STATES } from './model.js';

// 差异分类(顺序即严重度,后三类阻断切换)
export const DIFF_CLASSES = Object.freeze(['EXPECTED', 'ADAPTER', 'DATA_LOSS', 'INVARIANT']);

// 阻断切换的三类
export const BLOCKING_CLASSES = Object.freeze(['ADAPTER', 'DATA_LOSS', 'INVARIANT']);

// 旧八态的中文名:必须与 src/config/simulation-config.js 的 SIM.states 逐字一致。
// 这里不 import 配置文件,是为了让适配器保持"零应用依赖"的纯逻辑单元
// (配置一旦引入 THREE 也不会把纯逻辑层拖垮);不一致会由 diff 的 LEGACY_STATE_UNKNOWN 立刻暴露。
export const STATE_NAMES = Object.freeze({
  PENDING_CUT: '待切割',
  CUTTING: '切割',
  EDGING: '磨边',
  WASHING: '清洗',
  TEMPERING: '钢化',
  INSULATING: '中空',
  LAMINATING: '夹胶',
  FINISHED: '成品',
});

// 差异码:固定集合,便于下游按码做门禁
export const DIFF_CODES = Object.freeze({
  DES_INVARIANT: 'DES_INVARIANT', // DES 自检不通过
  DES_QUANTITY: 'DES_QUANTITY', // DES 数量不守恒
  DES_STATE_UNKNOWN: 'DES_STATE_UNKNOWN', // DES 宏观态越界
  LEGACY_SHAPE: 'LEGACY_SHAPE', // 旧视图结构不对(缺 pieces / order)
  LEGACY_STATE_UNKNOWN: 'LEGACY_STATE_UNKNOWN', // 旧视图状态越界
  LEGACY_FIELD_MISSING: 'LEGACY_FIELD_MISSING', // 旧视图缺关键字段(尺寸/品类)
  LEGACY_STATE_T_INVALID: 'LEGACY_STATE_T_INVALID', // 旧视图 stateT 非法
  LEGACY_THICKNESS: 'LEGACY_THICKNESS', // 厚度口径不一致(DT-106 关键字段)
  LEGACY_KIT_ROLE: 'LEGACY_KIT_ROLE', // 齐套角色不一致
  LEGACY_ORDER_INDEX: 'LEGACY_ORDER_INDEX', // order 索引与 pieces 不一致
  LEGACY_PIECE_MISSING: 'LEGACY_PIECE_MISSING', // DES 的片在旧视图里消失
  LEGACY_PIECE_EXTRA: 'LEGACY_PIECE_EXTRA', // 旧视图多出 DES 没有的片
  LEGACY_ORDER_SET: 'LEGACY_ORDER_SET', // 订单集合不一致
  LEGACY_TOTAL: 'LEGACY_TOTAL', // 总片数不一致
  LEGACY_STATE_DISTRIBUTION: 'LEGACY_STATE_DISTRIBUTION', // 状态分布不一致(时序差异)
  LEGACY_FINISHED: 'LEGACY_FINISHED', // 完工片数不一致(时序差异)
  LEGACY_UNITS: 'LEGACY_UNITS', // 件数口径不一致
  LEGACY_SCRAPPED: 'LEGACY_SCRAPPED', // 报废数不一致
  LEGACY_TIME_DRIFT: 'LEGACY_TIME_DRIFT', // 时钟不同步
  LEGACY_STATS_INVALID: 'LEGACY_STATS_INVALID', // 旧 stats 自相矛盾(wip 为负等)
  LEGACY_PROVIDER_EMPTY: 'LEGACY_PROVIDER_EMPTY', // shadow:旧侧没有提供视图
});

// 每类差异的默认归属:集中在一处,改判据只改这里
const CODE_CLASS = Object.freeze({
  DES_INVARIANT: 'INVARIANT',
  DES_QUANTITY: 'INVARIANT',
  DES_STATE_UNKNOWN: 'INVARIANT',
  LEGACY_SHAPE: 'ADAPTER',
  LEGACY_STATE_UNKNOWN: 'ADAPTER',
  LEGACY_FIELD_MISSING: 'ADAPTER',
  LEGACY_STATE_T_INVALID: 'ADAPTER',
  LEGACY_THICKNESS: 'ADAPTER',
  LEGACY_KIT_ROLE: 'ADAPTER',
  LEGACY_ORDER_INDEX: 'DATA_LOSS',
  LEGACY_PIECE_MISSING: 'DATA_LOSS',
  LEGACY_PIECE_EXTRA: 'DATA_LOSS',
  LEGACY_ORDER_SET: 'DATA_LOSS',
  LEGACY_TOTAL: 'DATA_LOSS',
  LEGACY_STATE_DISTRIBUTION: 'EXPECTED',
  LEGACY_FINISHED: 'EXPECTED',
  LEGACY_UNITS: 'EXPECTED',
  LEGACY_SCRAPPED: 'EXPECTED',
  LEGACY_TIME_DRIFT: 'EXPECTED',
  LEGACY_STATS_INVALID: 'INVARIANT',
  LEGACY_PROVIDER_EMPTY: 'DATA_LOSS',
});

// 时间漂移容差(秒):影子对照是同刻采样,超过 1 秒才认为时钟不同步
export const TIME_DRIFT_TOLERANCE_SECONDS = 1;

export function classOfCode(code) {
  return CODE_CLASS[code] || 'ADAPTER';
}

// ---------- DES 快照 -> 旧视图 ----------

// 读入参:runner 或 snapshot 都能接受
export function readDesSnapshot(input) {
  if (!input || typeof input !== 'object') return null;
  if (typeof input.snapshot === 'function' && typeof input.advanceTo === 'function') return input.snapshot();
  return input;
}

// 单片投影:严格保持旧字段名(id/width/height/type/orderType/orderId/state/stateT/history/createdAt)
function toLegacyPiece(piece) {
  return {
    id: piece.id,
    width: piece.width,
    height: piece.height,
    type: { name: piece.glassName, tint: piece.tint, thickness: piece.thickness },
    orderType: piece.orderType,
    orderId: piece.orderId,
    state: piece.state,
    stateT: piece.stateT,
    history: Array.isArray(piece.history) ? piece.history.map((item) => ({ ...item })) : [],
    createdAt: piece.createdAtUs / 1000000,
    kitId: piece.kitId,
    kitRole: piece.kitRole,
    scrapped: piece.scrapped === true,
    reworkCount: piece.reworkCount,
    phase: piece.phase,
    // 只读附加信息:旧消费者不认也不会出错
    phaseSinceUs: piece.phaseSinceUs,
    finishedAtUs: piece.finishedAtUs,
  };
}

// 旧 stats 口径:与 GlassFlow.stats() 同名同义(件口径 mate 不计件、面积双口径)
function legacyStats(pieces, order) {
  const perState = {};
  for (const key of MACRO_STATES) perState[STATE_NAMES[key]] = 0;
  let finished = 0;
  let unitsFinished = 0;
  let wipUnits = 0;
  let scrapped = 0;
  let reworked = 0;
  let finishedM2 = 0;
  let finishedUnitsM2 = 0;
  for (const id of order) {
    const piece = pieces.get(id);
    if (!piece) continue;
    if (piece.scrapped) {
      scrapped += 1;
      continue;
    }
    if (piece.reworkCount > 0) reworked += 1;
    const name = STATE_NAMES[piece.state];
    if (name !== undefined) perState[name] = (perState[name] || 0) + 1;
    const isMate = piece.kitRole === 'mate';
    if (piece.state === 'FINISHED') {
      finished += 1;
      const m2 = (piece.width || 0) * (piece.height || 0);
      finishedM2 += m2;
      if (!isMate) {
        unitsFinished += 1;
        finishedUnitsM2 += m2;
      }
    } else if (!isMate) {
      wipUnits += 1;
    }
  }
  return {
    total: order.length,
    wip: order.length - finished - scrapped,
    finished,
    unitsFinished,
    wipUnits,
    finishedM2,
    finishedUnitsM2,
    scrapped,
    reworked,
    degraded: 0,
    perState,
  };
}

// toLegacyView(snapshot, options) -> LegacyFlowView
// options: { nowSeconds?: number }(覆盖 time,便于对拍不同时钟)
export function toLegacyView(desInput, options) {
  const snapshot = readDesSnapshot(desInput);
  if (!snapshot) throw new Error('toLegacyView 需要 DES 快照或 runner');
  const opts = options && typeof options === 'object' ? options : {};

  const pieces = new Map();
  const order = [];
  const list = Array.isArray(snapshot.pieces) ? snapshot.pieces : [];
  for (let i = 0; i < list.length; i += 1) {
    const view = toLegacyPiece(list[i]);
    pieces.set(view.id, view);
    order.push(view.id);
  }

  const time = typeof opts.nowSeconds === 'number' && Number.isFinite(opts.nowSeconds) ? opts.nowSeconds : snapshot.atUs / 1000000;

  const view = {
    time,
    order,
    pieces,
    lastFinished: snapshot.lastFinishedId === undefined ? null : snapshot.lastFinishedId,
    getById(id) {
      return pieces.get(id) || null;
    },
    byState(stateKey) {
      const out = [];
      for (let i = 0; i < order.length; i += 1) {
        const piece = pieces.get(order[i]);
        if (piece && piece.state === stateKey) out.push(piece);
      }
      return out;
    },
    stats() {
      return legacyStats(pieces, order);
    },
  };
  return view;
}

// ---------- 旧侧归一 ----------

// readLegacy(input) -> { time, order, pieces: Map, stats: object, lastFinished }
// 接受三种输入:toLegacyView 的产物、GlassFlow 实例、纯对象 { order, pieces }。
export function readLegacy(input) {
  if (!input || typeof input !== 'object') return null;
  const pieces = input.pieces instanceof Map ? input.pieces : new Map();
  const order = Array.isArray(input.order) ? input.order.slice() : [...pieces.keys()];
  let stats = null;
  if (typeof input.stats === 'function') {
    try {
      stats = input.stats();
    } catch (err) {
      stats = null;
    }
  } else if (input.stats && typeof input.stats === 'object') {
    stats = input.stats;
  }
  if (stats === null) {
    // 没有 stats() 的旧视图:按同口径现算,避免把"没提供"误判成"数据丢失"
    const map = new Map();
    for (let i = 0; i < order.length; i += 1) {
      const piece = pieces.get(order[i]);
      if (piece) map.set(order[i], piece);
    }
    stats = legacyStats(map, order);
  }
  return {
    time: typeof input.time === 'number' && Number.isFinite(input.time) ? input.time : null,
    order,
    pieces,
    stats,
    lastFinished: input.lastFinished === undefined ? null : input.lastFinished,
  };
}

// ---------- 差异聚合 ----------

function createCollector() {
  const map = new Map();
  return {
    add(code, message, sample) {
      const entry = map.get(code) || { code, class: classOfCode(code), message, count: 0, samples: [] };
      entry.count += 1;
      if (sample !== undefined && entry.samples.length < 5) entry.samples.push(sample);
      map.set(code, entry);
    },
    list() {
      return [...map.keys()]
        .sort()
        .map((code) => {
          const entry = map.get(code);
          return Object.freeze({
            code: entry.code,
            class: entry.class,
            message: entry.message,
            count: entry.count,
            samples: Object.freeze(entry.samples.slice()),
          });
        });
    },
  };
}

// compareLegacy(desInput, legacyInput, options) -> 差异报告
// options: { stateToleranceSeconds?, allowExpectedOnly? }
export function compareLegacy(desInput, legacyInput, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const snapshot = readDesSnapshot(desInput);
  if (!snapshot) throw new Error('compareLegacy 需要 DES 快照或 runner');
  const legacy = readLegacy(legacyInput);
  const collector = createCollector();

  // ---- 1. DES 自检(先证事实自身成立,再谈投影是否忠实) ----
  const invariants = Array.isArray(snapshot.invariants) ? snapshot.invariants : [];
  for (let i = 0; i < invariants.length; i += 1) {
    collector.add(DIFF_CODES.DES_INVARIANT, 'DES 不变量被破坏', invariants[i].code);
  }
  const desPieces = Array.isArray(snapshot.pieces) ? snapshot.pieces : [];
  const desTotal = snapshot.stats && typeof snapshot.stats.total === 'number' ? snapshot.stats.total : desPieces.length;
  if (desTotal !== desPieces.length) {
    collector.add(DIFF_CODES.DES_QUANTITY, 'DES 总片数与快照长度不一致', `${desTotal} != ${desPieces.length}`);
  }
  const desById = new Map();
  for (let i = 0; i < desPieces.length; i += 1) {
    const piece = desPieces[i];
    desById.set(piece.id, piece);
    if (MACRO_STATES.indexOf(piece.state) < 0) {
      collector.add(DIFF_CODES.DES_STATE_UNKNOWN, 'DES 宏观态越出旧八态白名单', `${piece.id}:${String(piece.state)}`);
    }
  }

  // ---- 2. 旧视图结构 ----
  if (!legacy) {
    collector.add(DIFF_CODES.LEGACY_SHAPE, '旧侧没有可读视图', null);
    return finalizeReport(collector, snapshot, null);
  }
  if (!(legacy.pieces instanceof Map) || !Array.isArray(legacy.order)) {
    collector.add(DIFF_CODES.LEGACY_SHAPE, '旧视图缺少 pieces(Map) 或 order(数组)', null);
    return finalizeReport(collector, snapshot, legacy);
  }

  // ---- 3. 时钟 ----
  if (legacy.time !== null) {
    const drift = Math.abs(legacy.time - snapshot.atUs / 1000000);
    if (drift > TIME_DRIFT_TOLERANCE_SECONDS) {
      collector.add(DIFF_CODES.LEGACY_TIME_DRIFT, '旧视图时钟与 DES 仿真时间不同步', `${legacy.time} vs ${snapshot.atUs / 1000000}`);
    }
  }

  // ---- 4. order 索引自洽 ----
  for (let i = 0; i < legacy.order.length; i += 1) {
    if (!legacy.pieces.has(legacy.order[i])) {
      collector.add(DIFF_CODES.LEGACY_ORDER_INDEX, 'order 里的 id 在 pieces 中不存在', legacy.order[i]);
    }
  }
  if (legacy.order.length !== legacy.pieces.size) {
    collector.add(
      DIFF_CODES.LEGACY_ORDER_INDEX,
      'order 长度与 pieces 数量不一致',
      `${legacy.order.length} vs ${legacy.pieces.size}`,
    );
  }

  // ---- 5. 片集合 ----
  for (let i = 0; i < desPieces.length; i += 1) {
    if (!legacy.pieces.has(desPieces[i].id)) {
      collector.add(DIFF_CODES.LEGACY_PIECE_MISSING, 'DES 存在的片在旧视图中丢失', desPieces[i].id);
    }
  }
  for (const id of legacy.pieces.keys()) {
    if (!desById.has(id)) {
      collector.add(DIFF_CODES.LEGACY_PIECE_EXTRA, '旧视图出现 DES 没有的片', id);
    }
  }

  // ---- 6. 订单集合 ----
  const desOrders = new Set();
  for (let i = 0; i < desPieces.length; i += 1) {
    if (desPieces[i].orderId !== null && desPieces[i].orderId !== undefined) desOrders.add(desPieces[i].orderId);
  }
  const legacyOrders = new Set();
  for (const id of legacy.order) {
    const piece = legacy.pieces.get(id);
    if (piece && piece.orderId !== null && piece.orderId !== undefined) legacyOrders.add(piece.orderId);
  }
  for (const orderId of desOrders) {
    if (!legacyOrders.has(orderId)) collector.add(DIFF_CODES.LEGACY_ORDER_SET, 'DES 的订单在旧视图中没有对应片', orderId);
  }
  for (const orderId of legacyOrders) {
    if (!desOrders.has(orderId)) collector.add(DIFF_CODES.LEGACY_ORDER_SET, '旧视图的订单在 DES 中不存在', orderId);
  }

  // ---- 7. 逐片字段 ----
  for (const [id, piece] of legacy.pieces) {
    const source = desById.get(id);
    if (!source) continue;
    if (MACRO_STATES.indexOf(piece.state) < 0) {
      collector.add(DIFF_CODES.LEGACY_STATE_UNKNOWN, '旧视图状态越出旧八态白名单', `${id}:${String(piece.state)}`);
    }
    if (!Number.isFinite(piece.width) || !Number.isFinite(piece.height) || !piece.type || typeof piece.type !== 'object') {
      collector.add(DIFF_CODES.LEGACY_FIELD_MISSING, '旧视图缺尺寸或品类字段', id);
    }
    if (typeof piece.stateT !== 'number' || !Number.isFinite(piece.stateT) || piece.stateT < 0) {
      collector.add(DIFF_CODES.LEGACY_STATE_T_INVALID, '旧视图 stateT 非有限数或为负', `${id}:${String(piece.stateT)}`);
    }
    if (piece.type && Number.isFinite(piece.type.thickness) && piece.type.thickness !== source.thickness) {
      collector.add(DIFF_CODES.LEGACY_THICKNESS, '厚度口径不一致', `${id}:${piece.type.thickness} != ${source.thickness}`);
    }
    if ((piece.kitRole || null) !== (source.kitRole || null)) {
      collector.add(DIFF_CODES.LEGACY_KIT_ROLE, '齐套角色不一致', `${id}:${String(piece.kitRole)} != ${String(source.kitRole)}`);
    }
  }

  // ---- 8. 汇总口径 ----
  const legacyStatsValue = legacy.stats;
  if (legacyStatsValue.total !== desTotal) {
    collector.add(DIFF_CODES.LEGACY_TOTAL, '旧视图总片数与 DES 不一致', `${legacyStatsValue.total} vs ${desTotal}`);
  }
  if (legacyStatsValue.finished !== (snapshot.stats ? snapshot.stats.finished : 0)) {
    collector.add(
      DIFF_CODES.LEGACY_FINISHED,
      '完工片数不同(旧帧机与新事件驱动时序差异)',
      `${legacyStatsValue.finished} vs ${snapshot.stats ? snapshot.stats.finished : 0}`,
    );
  }
  if (legacyStatsValue.unitsFinished !== (snapshot.stats ? snapshot.stats.unitsFinished : 0)) {
    collector.add(
      DIFF_CODES.LEGACY_UNITS,
      '件数口径不同(中空 mate 计件规则差异)',
      `${legacyStatsValue.unitsFinished} vs ${snapshot.stats ? snapshot.stats.unitsFinished : 0}`,
    );
  }
  if (legacyStatsValue.scrapped !== (snapshot.stats ? snapshot.stats.scrapped : 0)) {
    collector.add(DIFF_CODES.LEGACY_SCRAPPED, '报废数不同', `${legacyStatsValue.scrapped} vs ${snapshot.stats ? snapshot.stats.scrapped : 0}`);
  }
  if (legacyStatsValue.wip < 0 || legacyStatsValue.finished > legacyStatsValue.total) {
    collector.add(DIFF_CODES.LEGACY_STATS_INVALID, '旧 stats 自相矛盾(wip 为负或完工超总数)', `${legacyStatsValue.wip}`);
  }

  // 状态分布:逐状态比较,差异聚合为一条 EXPECTED
  const desPerState = (snapshot.stats && snapshot.stats.perState) || {};
  const legacyPerState = legacyStatsValue.perState || {};
  for (const key of MACRO_STATES) {
    const name = STATE_NAMES[key];
    const a = legacyPerState[name] === undefined ? 0 : legacyPerState[name];
    const b = desPerState[key] === undefined ? 0 : desPerState[key];
    if (a !== b) collector.add(DIFF_CODES.LEGACY_STATE_DISTRIBUTION, '状态分布不同(时序差异,不阻断)', `${name}:${a} vs ${b}`);
  }

  return finalizeReport(collector, snapshot, legacy, opts);
}

function finalizeReport(collector, snapshot, legacy, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const diffs = collector.list();
  const byClass = { EXPECTED: 0, ADAPTER: 0, DATA_LOSS: 0, INVARIANT: 0 };
  const blocking = [];
  for (let i = 0; i < diffs.length; i += 1) {
    const diff = diffs[i];
    byClass[diff.class] = (byClass[diff.class] || 0) + 1;
    if (BLOCKING_CLASSES.indexOf(diff.class) >= 0) blocking.push(diff.code);
  }
  const ok = blocking.length === 0;
  return Object.freeze({
    ok,
    desAtUs: snapshot.atUs,
    legacyTime: legacy && legacy.time !== null ? legacy.time : null,
    diffs: Object.freeze(diffs),
    byClass: Object.freeze(byClass),
    blocking: Object.freeze(blocking),
    allowExpectedOnly: opts.allowExpectedOnly === true,
  });
}

export default compareLegacy;
