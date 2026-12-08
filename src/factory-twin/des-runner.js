// 钢化线离散事件仿真运行器(DT-108 / DT-106 / DT-107 / DT-112)。
// 设计依据:02 文档 6(离散事件引擎)、7(资源/缓冲/日历)、8(工艺路线与齐套)、9(事件日志)、13(确定性)。
//
// 时间与确定性铁律:
//   · 仿真时间一律整数微秒,只在 advanceTo 的门槛上判断"还能不能处理";
//   · 事件处理只依赖事件自身的 atUs,绝不依赖"这一帧推进了多少" ——
//     因此 advanceTo(1000) 与 advanceTo(100) x10 得到逐字节相同的事件流(30x 等效推进);
//   · 同一 atUs 的调工顺序固定为"片的创建序",缓冲内部固定 FIFO(只有队头有资格上机),
//     不依赖 Map/Set 的遍历顺序。
//
// 生产语义:
//   · 每道工序 = 一台设备资源 + 一个入口缓冲 + 一个出口缓冲(缓冲也是资源,走 DT-103);
//   · 出口缓冲满时上游"不得释放设备"(02 文档 7.3)—— 进入 BLOCKED 并保留 lease;
//   · 设备故障时,落在该设备上的工序暂停(PAUSED),lease 保留,恢复后按剩余时长续跑;
//   · 原片库存是单调递减的投料配额:缺料即 WAIT_MATERIAL 阻塞,库存不为负(DT-107);
//   · 所有等待都能被解释:waitReason 进快照,并累计到 stats.waitReasons。
//
// 纯逻辑:零 THREE、零 DOM、零 IO、零随机、零计时器。

import { assertUsTime, createEventQueue } from './event-queue.js';
import { createResourceManager, FAILURE_REASONS } from './resources.js';
import { createEventLog } from './event-log.js';
import { createSteelLineModel, THICKNESS_BASE_MM } from './steel-line-model.js';

// 片在仿真内部的运行状态(对外用 phase 投影,见 02 文档 5.3)
export const DES_STATUS = Object.freeze({
  WAIT_MATERIAL: 'WAIT_MATERIAL', // 缺原片:库存已空
  WAIT_ENTRY: 'WAIT_ENTRY', // 有料但入口缓冲满
  IN_BUFFER: 'IN_BUFFER', // 已在缓冲中排队等设备
  PROCESS: 'PROCESS', // 正在加工,持有设备 lease
  PAUSED: 'PAUSED', // 设备故障,工序暂停,lease 保留
  BLOCKED: 'BLOCKED', // 已加工完,出口缓冲满,lease 保留
  DONE: 'DONE', // 已入库
  SCRAPPED: 'SCRAPPED', // 报废
});

// 对外运行相位(取 02 文档 5.3 的枚举;REWORK 表示返工回炉中)
export const DES_PHASES = Object.freeze(['PROCESS', 'WAITING_RESOURCE', 'IN_BUFFER', 'REWORK', 'SCRAPPED', 'FINISHED']);

// 等待/异常原因码:既进事件日志 reasonCode,也进 stats.waitReasons
export const DES_REASONS = Object.freeze({
  MATERIAL: 'MATERIAL', // 缺原片(断料)
  BUFFER_FULL: 'BUFFER_FULL', // 入口缓冲满
  OUTPUT_BLOCKED: 'OUTPUT_BLOCKED', // 出口缓冲满(阻塞)
  BUSY: 'BUSY', // 设备被占
  DOWN: 'DOWN', // 设备故障
  SETUP: 'SETUP', // 换型中
  CALENDAR: 'CALENDAR', // 非班制时间
  CAPACITY: 'CAPACITY', // 容量不足
  KIT_WAIT: 'KIT_WAIT', // 齐套门:配片不得超前主片
  REWORK: 'REWORK', // 返工
  SCRAP: 'SCRAP', // 报废
  BRANCH_SKIPPED: 'BRANCH_SKIPPED', // 订单类型无工艺分支,按主线直达合并段(DT-111)
});

// 工艺分支相关的原因码与事件名(DT-111):集中一处,面板与门禁按码筛选
export const BRANCH_REASONS = Object.freeze({
  UNKNOWN_ORDER_TYPE: 'BRANCH_UNKNOWN_TYPE', // 订单类型未声明分支(如"钢化"),主线直达
  BRANCH_MISMATCH: 'BRANCH_MISMATCH', // 片被送到不属于自己支线的机台
  KIT_MISSING: 'IG_KIT_MISSING', // 中空片未成组(无 kitId)就进了合片站
  KIT_MATE_DONE: 'IG_KIT_MATE_DONE', // 中空件的主片已完工(构成 1 件 = 2 片)
  BRANCH_COMPLETED: 'BRANCH_COMPLETED', // 支线走完,回到合并段(入库)
});

// 分支工位站名:中空/夹胶各一支,顺序即工艺顺序(与 steel-line-model 一致)
export const BRANCH_STATION_KEYS = Object.freeze({
  中空: Object.freeze(['IG_WASH', 'IG_PRESS', 'IG_SEAL']),
  夹胶: Object.freeze(['LAM_LAYUP', 'LAM_ROLL', 'LAM_AUTOCLAVE']),
});

// 队列事件类型(内部调度用;与日志 eventType 分开,前者驱动时间,后者留痕)
const RUN_EVENT = Object.freeze({  PIECE_CREATED: 'RUN_PIECE_CREATED',
  OP_FINISHED: 'RUN_OP_FINISHED',
  RESOURCE_RESTORED: 'RUN_RESOURCE_RESTORED',
  SETUP_FINISHED: 'RUN_SETUP_FINISHED',
});

// 优先级:数值小者先处理。创建最早、完工次之、状态通知最后。
const PRIORITY = Object.freeze({
  PIECE_CREATED: 10,
  OP_FINISHED: 50,
  RESOURCE_RESTORED: 60,
  SETUP_FINISHED: 60,
});

// 事件日志允许的可选字段白名单(与 event-log.js 的 EVENT_FIELDS 对齐)
const LOG_OPTIONAL_FIELDS = Object.freeze([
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
  'attributes',
]);

// 缓冲占用失败 -> 业务原因(缓冲满一律归为 BUFFER_FULL)
const BUFFER_FAILURE_REASON = Object.freeze({ BUSY: DES_REASONS.BUFFER_FULL, CAPACITY: DES_REASONS.BUFFER_FULL });

// 取整保护:任何时长都必须是正整数微秒
function toPositiveInt(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Math.max(1, Math.round(value));
}

// ---------- 运行器 ----------

// createDesRunner({ model, seed, eventLog, runId, parameterVersion, maxEvents, modelOptions })
// model 省略时按默认钢化线建模;eventLog 省略时新建内存环形日志。
export function createDesRunner(options) {
  const opts = options && typeof options === 'object' ? options : {};
  if (opts.model !== undefined && !(opts.model && Array.isArray(opts.model.stations))) {
    // 传了模型却缺 stations:说明拿错了对象(例如直接传 createFactoryModel 的产物),
    // 静默回退默认模型会让"改了模型却没生效"极难排查,这里直接拒绝。
    throw new Error('createDesRunner 的 model 必须是 createSteelLineModel 的产物(需含 stations)');
  }
  const steelModel = opts.model && opts.model.stations ? opts.model : createSteelLineModel(opts.modelOptions);
  const seed = typeof opts.seed === 'number' && Number.isInteger(opts.seed) ? opts.seed : 0;
  const runId = typeof opts.runId === 'string' && opts.runId !== '' ? opts.runId : 'RUN-STEEL-01';
  const parameterVersion =
    typeof opts.parameterVersion === 'string' && opts.parameterVersion !== '' ? opts.parameterVersion : 'params-demo-v1';

  // 工序视图:按**完整工艺链**展开(主线前段 + 中空/夹胶支线 + 合并段),index 即 opIndex。
  // 注意不能再用 steelModel.stations(那只是主线 8 站):漏掉支线会让 opIndex 越界(DT-111)。
  const operations = steelModel.chain.map((station) => ({
    operationId: station.operationId,
    stationId: station.stationId,
    equipmentId: station.equipmentId,
    inputBufferId: station.inputBufferId,
    outputBufferId: station.outputBufferId,
    macroState: station.macroState,
    key: station.key,
    name: station.name,
    branchKey: station.branchKey === undefined ? null : station.branchKey,
  }));
  const operationCount = operations.length;
  const temperIndex = steelModel.temperIndex;
  const edgeIndex = steelModel.edgeIndex;

  const eventLog =
    opts.eventLog && typeof opts.eventLog.append === 'function'
      ? opts.eventLog
      : createEventLog({
          runId,
          modelVersion: steelModel.modelVersion,
          parameterVersion,
          seed,
          maxEvents:
            typeof opts.maxEvents === 'number' && Number.isInteger(opts.maxEvents) && opts.maxEvents > 0
              ? opts.maxEvents
              : 5000,
        });

  const queue = createEventQueue();
  let resources = createResourceManager({ resources: steelModel.resourceSpecs, calendars: steelModel.calendars });

  // ---------- 可变状态(全部私有,只通过快照泄露只读拷贝) ----------
  let nowUs = 0;
  let stepSeq = 0;
  let pieceSeq = 0;
  let orderSeq = 0;
  let kitSeq = 0;
  let lastFinishedId = null;
  let resetCount = 0;
  let eventCount = 0;
  let rawStockRemaining = steelModel.rawStockCapacity;

  const pieces = new Map(); // id -> 内部片记录(插入序 = 创建序 = 调工优先级)
  const pieceOrder = [];
  const bufferQueue = new Map(); // bufferId -> [pieceId](FIFO)
  const bufferCapacity = new Map(); // bufferId -> 容量(快照/日志用,避免反复查资源快照)
  for (let i = 0; i < steelModel.resourceSpecs.length; i += 1) {
    const spec = steelModel.resourceSpecs[i];
    if (spec.kind === 'BUFFER') bufferCapacity.set(spec.id, spec.capacity);
  }
  const waitReasons = Object.create(null);
  const resourceBusyUs = new Map();
  const starvedSinceUs = new Map();
  const starvedUs = new Map();
  const setupStartUs = new Map();
  const setupUs = new Map();
  const downSinceUs = new Map();
  const downUs = new Map();

  function initMaps() {
    for (let i = 0; i < steelModel.bufferIds.length; i += 1) bufferQueue.set(steelModel.bufferIds[i], []);
    for (let i = 0; i < steelModel.resourceSpecs.length; i += 1) {
      const id = steelModel.resourceSpecs[i].id;
      resourceBusyUs.set(id, 0);
      setupUs.set(id, 0);
      downUs.set(id, 0);
      downSinceUs.set(id, null);
      setupStartUs.set(id, null);
    }
    for (let i = 0; i < operationCount; i += 1) {
      starvedSinceUs.set(i, null);
      starvedUs.set(i, 0);
    }
  }
  initMaps();

  // ---------- 日志 ----------
  function logEvent(eventType, fields) {
    stepSeq += 1;
    const payload = {
      atUs: fields.atUs === undefined ? nowUs : fields.atUs,
      stepId: `STEP-${String(stepSeq).padStart(6, '0')}`,
      eventType,
      entityType: fields.entityType === undefined ? 'piece' : fields.entityType,
      entityId: fields.entityId,
      quantity: fields.quantity === undefined ? { value: 1, unit: 'PANE' } : fields.quantity,
    };
    for (let i = 0; i < LOG_OPTIONAL_FIELDS.length; i += 1) {
      const key = LOG_OPTIONAL_FIELDS[i];
      if (fields[key] !== undefined) payload[key] = fields[key];
    }
    eventLog.append(payload);
    eventCount += 1;
    return payload;
  }

  function bumpReason(reason) {
    if (typeof reason !== 'string' || reason === '') return;
    waitReasons[reason] = (waitReasons[reason] || 0) + 1;
  }

  // ---------- 相位 / 宏观态 ----------
  function derivePhase(piece) {
    if (piece.status === DES_STATUS.DONE) return 'FINISHED';
    if (piece.status === DES_STATUS.SCRAPPED) return 'SCRAPPED';
    if (piece.status === DES_STATUS.PROCESS || piece.status === DES_STATUS.PAUSED) return 'PROCESS';
    if (piece.status === DES_STATUS.IN_BUFFER) return piece.inRework ? 'REWORK' : 'IN_BUFFER';
    return 'WAITING_RESOURCE';
  }

  function syncPhase(piece) {
    const next = derivePhase(piece);
    if (next !== piece.phase) {
      piece.phase = next;
      piece.phaseSinceUs = nowUs;
    }
  }

  // 宏观态迁移:只前进(返工由 recordDefect 显式重置 opIndex,state 仍随缓冲回退)
  function syncState(piece, macroState, reason) {
    if (macroState === null || macroState === undefined) return piece.state;
    const from = piece.state;
    if (from !== macroState) {
      piece.state = macroState;
      piece.stateEnteredUs = nowUs;
      piece.history.push({ state: macroState, atUs: nowUs, station: piece.stationId, reason: reason === undefined ? null : reason });
    }
    return from;
  }

  function macroOfBuffer(bufferId) {
    const macro = steelModel.macroStateOfBuffer(bufferId);
    return macro === null ? 'PENDING_CUT' : macro;
  }

  // ---------- 工艺分支(DT-111) ----------
  // 片在自己支线区间内 = 此刻可以上支线机台;不在任何支线(主线前段 / 合并段)= 无约束。
  // 支线设备声明了 dedicatedTo(只服务一种订单),错配即拒绝上机并记 IG_BRANCH_MISMATCH,
  // 这样"中空片跑到夹胶线上"不会静默发生,而是成为可观测缺陷。
  function branchAllows(piece, opIndex) {
    const branchKey = steelModel.branchAt(opIndex);
    if (branchKey === null) return { ok: true, branchKey: null };
    const expected = steelModel.branchOfOrderType(piece.orderType);
    if (expected === null) return { ok: false, branchKey, reason: 'UNKNOWN_ORDER_TYPE' };
    if (expected !== branchKey) return { ok: false, branchKey, reason: 'BRANCH_MISMATCH' };
    const station = operationAt(opIndex);
    if (station && station.branchKey !== undefined && station.branchKey !== null && station.branchKey !== branchKey) {
      return { ok: false, branchKey, reason: 'STATION_BRANCH_MISMATCH' };
    }
    return { ok: true, branchKey };
  }

  // 跳过不属于本片的支线区间:主线片(未知类型)直接跨过全部支线段。
  // 返回是否发生了跳过 —— 发生在"片刚走完钢化段最后一站"的时刻。
  function skipForeignBranches(piece) {
    let skipped = false;
    for (let guard = 0; guard < operationCount; guard += 1) {
      const branchKey = steelModel.branchAt(piece.opIndex);
      if (branchKey === null) break;
      const expected = steelModel.branchOfOrderType(piece.orderType);
      if (expected === branchKey) break;
      if (expected === null) {
        // 未声明工艺分支的订单类型(如"钢化"):按主线直线走到合并段,
        // 记为 BRANCH_SKIPPED 事件,便于追溯"这片为什么没进任何支线"
        logEvent('BRANCH_SKIPPED', {
          entityId: piece.id,
          orderId: piece.orderId,
          pieceId: piece.id,
          kitId: piece.kitId,
          reasonCode: BRANCH_REASONS.UNKNOWN_ORDER_TYPE,
          attributes: { orderType: piece.orderType, branchKey, opIndex: piece.opIndex },
        });
        bumpReason(BRANCH_REASONS.UNKNOWN_ORDER_TYPE);
        piece.opIndex = steelModel.mergeStartIndex;
        piece.branchKey = null;
        skipped = true;
        break;
      }
      // 声明了类型但跑错支线 = 硬缺陷,不跳过,交由 branchAllows 拒机
      break;
    }
    return skipped;
  }

  function operationAt(opIndex) {
    return opIndex >= 0 && opIndex < operationCount ? operations[opIndex] : null;
  }

  // ---------- 缓冲 ----------
  function bufferEntries(bufferId) {
    const list = bufferQueue.get(bufferId);
    return list === undefined ? [] : list;
  }

  function tryEnterBuffer(piece, bufferId) {
    const acquired = resources.tryAcquire({ resourceId: bufferId, atUs: nowUs, ownerId: piece.id });
    if (!acquired.ok) {
      bumpReason(BUFFER_FAILURE_REASON[acquired.reason] || acquired.reason);
      return false;
    }
    const fromState = piece.state;
    piece.bufferLeaseId = acquired.leaseId;
    piece.bufferId = bufferId;
    bufferEntries(bufferId).push(piece.id);
    const toState = macroOfBuffer(bufferId);
    piece.state = toState;
    if (fromState !== toState) {
      piece.stateEnteredUs = nowUs;
      piece.history.push({ state: toState, atUs: nowUs, station: piece.stationId, reason: 'BUFFER' });
    }
    logEvent('BUFFER_ENTERED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      resourceId: bufferId,
      leaseId: acquired.leaseId,
      fromState,
      toState,
      attributes: { used: bufferEntries(bufferId).length, capacity: bufferCapacity.get(bufferId) || 0 },
    });
    return true;
  }

  function exitBuffer(piece) {
    if (piece.bufferLeaseId === null) {
      piece.bufferId = null;
      return;
    }
    const bufferId = piece.bufferId;
    resources.release(piece.bufferLeaseId, nowUs);
    const list = bufferEntries(bufferId);
    const at = list.indexOf(piece.id);
    if (at >= 0) list.splice(at, 1);
    logEvent('BUFFER_EXITED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      resourceId: bufferId,
      leaseId: piece.bufferLeaseId,
      fromState: piece.state,
    });
    piece.bufferLeaseId = null;
    piece.bufferId = null;
  }

  // 缓冲 FIFO:只有队头有资格占用设备
  function isBufferHead(piece) {
    const list = bufferEntries(piece.bufferId);
    return list.length > 0 && list[0] === piece.id;
  }

  // ---------- 设备 ----------
  function releaseEquipment(piece) {
    if (piece.equipmentLeaseId === null) return;
    resources.release(piece.equipmentLeaseId, nowUs);
    const spent = Math.max(0, nowUs - piece.opStartedUs);
    resourceBusyUs.set(piece.resourceId, (resourceBusyUs.get(piece.resourceId) || 0) + spent);
    const op = operations[Math.min(piece.opIndex, operationCount - 1)];
    logEvent('RESOURCE_RELEASED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      resourceId: piece.resourceId,
      leaseId: piece.equipmentLeaseId,
      operationId: op.operationId,
      attributes: { heldUs: spent },
    });
    piece.equipmentLeaseId = null;
    piece.resourceId = null;
  }

  // 排一次工序完成事件;token 让"故障暂停前的旧事件"失效
  function scheduleFinish(piece, durationUs) {
    piece.opToken += 1;
    piece.opStartedUs = nowUs;
    piece.opFinishUs = nowUs + toPositiveInt(durationUs);
    queue.push({
      atUs: piece.opFinishUs,
      priority: PRIORITY.OP_FINISHED,
      eventType: RUN_EVENT.OP_FINISHED,
      entityId: piece.id,
      pieceId: piece.id,
      token: piece.opToken,
    });
  }

  // 齐套门 ----------
  // 配片不得超前主片(02 文档 8.3:lead 与 mate 同态)。
  // DT-111 修正:原先拿"是否同一 opIndex"判,一旦支线比主线长(中空 3 站 > 直线),
  // 主片被出口阻塞卡住时配片就永远追不上 ⇒ 整批件死锁(实测 6 片全部 BLOCKED/IN_BUFFER)。
  // 正确语义是"不得抢在主片**前面**":配片只要不领先主片即可上机,落后无妨。
  function kitBlocked(piece) {
    if (piece.kitRole !== 'mate' || piece.kitLeadId === null) return false;
    const lead = pieces.get(piece.kitLeadId);
    if (!lead) return false;
    if (lead.status === DES_STATUS.DONE || lead.status === DES_STATUS.SCRAPPED) return false;
    // 02 文档 8.3 原话是"配片不得超前主片"。注意:若写成"必须同 opIndex 才放行",
    // 配片会被锁在原站、主片继续前进,"同态"永远无法达成 ⇒ 整批件死锁(实测 6 片全卡)。
    // 因此只拦"配片领先主片",落后/同站均放行;主片完工或报废后解除约束。
    return piece.opIndex > lead.opIndex;
  }

  // ---------- 调工:把一片尽可能往前推,直到卡住 ----------
  // 返回 true 表示本次发生了状态变化(供 dispatchAll 决定是否再扫一轮)
  function pump(piece) {
    if (piece.status === DES_STATUS.DONE || piece.status === DES_STATUS.SCRAPPED) return false;
    // 分支拒机后的片:停在原地等人排程。若还放它继续 pump,它会被拖进自己的支线起点,
    // "错站"这件事就再也看不见了(实测改判后拒机原因被下一轮 dispatch 抹成 null)。
    if (piece.waitReason === BRANCH_REASONS.BRANCH_MISMATCH) return false;
    if (piece.status === DES_STATUS.PROCESS || piece.status === DES_STATUS.PAUSED) return false;

    let progressed = false;
    for (let guard = 0; guard < operationCount + 6; guard += 1) {
      if (piece.status === DES_STATUS.DONE || piece.status === DES_STATUS.SCRAPPED) return progressed;

      // ① 缺原片:库存 0 是正常缺料,库存为负是硬错误(不变量会报)
      if (piece.status === DES_STATUS.WAIT_MATERIAL) {
        if (rawStockRemaining <= 0) {
          if (piece.waitReason !== DES_REASONS.MATERIAL) {
            piece.waitReason = DES_REASONS.MATERIAL;
            piece.blocked = true;
            bumpReason(DES_REASONS.MATERIAL);
            logEvent('RESOURCE_REQUESTED', {
              entityType: 'material',
              entityId: piece.id,
              orderId: piece.orderId,
              pieceId: piece.id,
              resourceId: 'RAW-STOCK',
              reasonCode: DES_REASONS.MATERIAL,
              attributes: { remaining: rawStockRemaining },
            });
          }
          syncPhase(piece);
          return progressed;
        }
        rawStockRemaining -= 1;
        logEvent('MATERIAL_RESERVED', {
          entityType: 'material',
          entityId: 'RAW-STOCK',
          orderId: piece.orderId,
          pieceId: piece.id,
          resourceId: 'RAW-STOCK',
          attributes: { remaining: rawStockRemaining },
        });
        piece.waitReason = null;
        piece.blocked = false;
        piece.status = DES_STATUS.WAIT_ENTRY;
        progressed = true;
        continue;
      }

      // ② 有料待入入口缓冲
      if (piece.status === DES_STATUS.WAIT_ENTRY) {
        const op = operations[piece.opIndex];
        if (!tryEnterBuffer(piece, op.inputBufferId)) {
          piece.waitReason = DES_REASONS.BUFFER_FULL;
          piece.blocked = true;
          syncPhase(piece);
          return progressed;
        }
        piece.waitReason = null;
        piece.blocked = false;
        piece.status = DES_STATUS.IN_BUFFER;
        progressed = true;
        continue;
      }

      // ③ 在缓冲里等设备
      if (piece.status === DES_STATUS.IN_BUFFER) {
        if (!isBufferHead(piece)) {
          piece.waitReason = DES_REASONS.BUFFER_FULL;
          syncPhase(piece);
          return progressed;
        }
        if (kitBlocked(piece)) {
          if (piece.waitReason !== DES_REASONS.KIT_WAIT) {
            piece.waitReason = DES_REASONS.KIT_WAIT;
            bumpReason(DES_REASONS.KIT_WAIT);
          }
          syncPhase(piece);
          return progressed;
        }
        // DT-111 分支门:错配订单不得上支线机台(硬缺陷,不静默)
        const gate = branchAllows(piece, piece.opIndex);
        if (!gate.ok) {
          const reason = gate.reason === 'UNKNOWN_ORDER_TYPE' ? BRANCH_REASONS.UNKNOWN_ORDER_TYPE : BRANCH_REASONS.BRANCH_MISMATCH;
          if (piece.waitReason !== reason) {
            piece.waitReason = reason;
            piece.blocked = true;
            bumpReason(reason);
            logEvent('BRANCH_REJECTED', {
              entityId: piece.id,
              orderId: piece.orderId,
              pieceId: piece.id,
              kitId: piece.kitId,
              operationId: operationAt(piece.opIndex) ? operationAt(piece.opIndex).operationId : null,
              resourceId: operationAt(piece.opIndex) ? operationAt(piece.opIndex).equipmentId : null,
              reasonCode: reason,
              attributes: { orderType: piece.orderType, branchKey: gate.branchKey, opIndex: piece.opIndex },
            });
          }
          syncPhase(piece);
          return progressed;
        }
        const op = operations[piece.opIndex];
        const acquired = resources.tryAcquire({ resourceId: op.equipmentId, atUs: nowUs, ownerId: piece.id });
        if (!acquired.ok) {
          const reason = FAILURE_REASONS.indexOf(acquired.reason) >= 0 ? acquired.reason : DES_REASONS.BUSY;
          if (piece.waitReason !== reason) {
            piece.waitReason = reason;
            bumpReason(reason);
            logEvent('RESOURCE_REQUESTED', {
              entityId: piece.id,
              orderId: piece.orderId,
              pieceId: piece.id,
              resourceId: op.equipmentId,
              operationId: op.operationId,
              reasonCode: reason,
              fromState: piece.state,
              toState: op.macroState,
              attributes: { used: acquired.used, capacity: acquired.capacity },
            });
          }
          syncPhase(piece);
          return progressed;
        }

        // 成功:退出缓冲 -> 上机
        exitBuffer(piece);
        piece.equipmentLeaseId = acquired.leaseId;
        piece.resourceId = op.equipmentId;
        piece.stationId = op.stationId;
        piece.status = DES_STATUS.PROCESS;
        piece.waitReason = null;
        piece.blocked = false;
        piece.inRework = false;
        const fromState = syncState(piece, op.macroState, 'OPERATION_START');
        syncPhase(piece);
        const durationUs = steelModel.durationUsOf(op.operationId, piece);
        scheduleFinish(piece, durationUs);
        logEvent('RESOURCE_ACQUIRED', {
          entityId: piece.id,
          orderId: piece.orderId,
          pieceId: piece.id,
          resourceId: op.equipmentId,
          leaseId: acquired.leaseId,
          operationId: op.operationId,
        });
        logEvent('OPERATION_STARTED', {
          entityId: piece.id,
          orderId: piece.orderId,
          pieceId: piece.id,
          kitId: piece.kitId,
          resourceId: op.equipmentId,
          leaseId: acquired.leaseId,
          operationId: op.operationId,
          fromState,
          toState: op.macroState,
          attributes: { durationUs, opIndex: piece.opIndex, thickness: piece.thickness },
        });
        if (piece.opIndex >= temperIndex) piece.tempered = true;
        return true; // 时间驱动:等 OP_FINISHED
      }

      // ④ 加工完成但出口缓冲满:保留设备 lease,阻塞等待(02 文档 7.3)
      if (piece.status === DES_STATUS.BLOCKED) {
        const op = operations[piece.opIndex];
        if (!tryEnterBuffer(piece, op.outputBufferId)) {
          if (piece.waitReason !== DES_REASONS.OUTPUT_BLOCKED) {
            piece.waitReason = DES_REASONS.OUTPUT_BLOCKED;
            piece.blocked = true;
            bumpReason(DES_REASONS.OUTPUT_BLOCKED);
            logEvent('RESOURCE_REQUESTED', {
              entityId: piece.id,
              orderId: piece.orderId,
              pieceId: piece.id,
              resourceId: op.outputBufferId,
              operationId: op.operationId,
              reasonCode: DES_REASONS.OUTPUT_BLOCKED,
              attributes: { holder: op.equipmentId },
            });
          }
          syncPhase(piece);
          return progressed;
        }
        releaseEquipment(piece);
        piece.opIndex += 1;
        piece.waitReason = null;
        piece.blocked = false;
        // DT-111 支线交接。判定必须用**刚走完的那一站**所在区间,不能用"下一站":
        // 支线末站的下一站是另一条支线的起点(中空末站 op9 -> op10 属夹胶),
        // 按下一站判会把片拉回本支线起点无限循环(实测 lead 从打胶机跑回立洗)。
        const finishedBranch = steelModel.branchAt(piece.opIndex - 1);
        const nextBranch = steelModel.branchAt(piece.opIndex);
        if (finishedBranch !== null) {
          const expected = steelModel.branchOfOrderType(piece.orderType);
          if (expected !== null && expected === finishedBranch && nextBranch === finishedBranch) {
            piece.branchKey = finishedBranch; // 本支线内部,继续
          } else if (expected !== null && expected === finishedBranch) {
            // 本支线走完(下一站已不属于本支线):直达合并段首站
            logEvent('BRANCH_COMPLETED', {
              entityId: piece.id,
              orderId: piece.orderId,
              pieceId: piece.id,
              kitId: piece.kitId,
              reasonCode: BRANCH_REASONS.BRANCH_COMPLETED,
              attributes: { branchKey: finishedBranch, orderType: piece.orderType, opIndex: piece.opIndex },
            });
            piece.opIndex = steelModel.mergeStartIndex;
            piece.branchKey = null;
          } else {
            // 走错支线:改到自己的支线起点,不静默吞掉(拒机时落 BRANCH_REJECTED)
            const target = steelModel.enterBranch(piece.orderType);
            if (target < 0) {
              skipForeignBranches(piece);
            } else {
              piece.opIndex = target;
              piece.branchKey = piece.orderType;
            }
          }
        } else if (nextBranch !== null) {
          // 主线 -> 支线(刚走完钢化段末站):按订单类型选线
          const expected = steelModel.branchOfOrderType(piece.orderType);
          if (expected === null) {
            skipForeignBranches(piece);
          } else if (expected === nextBranch) {
            piece.branchKey = nextBranch;
          } else {
            piece.opIndex = steelModel.enterBranch(expected);
            piece.branchKey = expected;
          }
        } else {
          piece.branchKey = null;
        }
        if (piece.opIndex >= operationCount) {
          completePiece(piece);
          return true;
        }
        // DT-111 修正:这里"已进入下一站出口缓冲"的是本片,缓冲租赁号已在 tryEnterBuffer
        // 里换过,但 piece.bufferId 指的仍是下一站的入口缓冲 —— 必须先清掉旧引用,
        // 否则下轮 pump 会把片当成"还在旧缓冲里"而读错队列(isBufferHead 恒 false ⇒ 永久卡死)。
        // 旧实现在直线工艺下凑巧不炸(每站出口缓冲 == 下一站入口缓冲且片恰好是队头),
        // 支线合并(出支线后落回 BUF-STORE-IN)才把这个假设打破。
        piece.bufferId = piece.bufferId === operations[piece.opIndex].inputBufferId ? operations[piece.opIndex].inputBufferId : piece.bufferId;
        piece.status = DES_STATUS.IN_BUFFER;
        progressed = true;
        continue;
      }

      return progressed;
    }
    return progressed;
  }

  function completePiece(piece) {
    const fromState = piece.state;
    piece.status = DES_STATUS.DONE;
    piece.finishedAtUs = nowUs;
    lastFinishedId = piece.id;
    syncPhase(piece);
    syncState(piece, macroOfBuffer(operations[operationCount - 1].outputBufferId), 'FINISHED');
    logEvent('PIECE_FINISHED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      resourceId: piece.bufferId,
      fromState,
      toState: piece.state,
      attributes: { leadTimeUs: nowUs - piece.createdAtUs, reworkCount: piece.reworkCount },
    });
  }

  // 断料统计:设备有可用容量 + 入口缓冲为空 = 断料。只在事件时点结算,与推进粒度无关。
  function accrueStarvation(atUs) {
    for (let i = 0; i < operationCount; i += 1) {
      const op = operations[i];
      const idle = resources.availableCapacity(op.equipmentId, atUs) > 0;
      const inputEmpty = bufferEntries(op.inputBufferId).length === 0;
      const starved = idle && inputEmpty;
      const since = starvedSinceUs.get(i);
      if (starved) {
        if (since === null) starvedSinceUs.set(i, atUs);
      } else if (since !== null) {
        starvedUs.set(i, (starvedUs.get(i) || 0) + Math.max(0, atUs - since));
        starvedSinceUs.set(i, null);
      }
    }
  }

  // 全量调工:按创建序反复扫,直到没有任何片能再前进
  function dispatchAll(atUs) {
    const target = atUs === undefined ? nowUs : atUs;
    let changed = true;
    let rounds = 0;
    while (changed && rounds < 16) {
      changed = false;
      rounds += 1;
      for (let i = 0; i < pieceOrder.length; i += 1) {
        const piece = pieces.get(pieceOrder[i]);
        if (!piece) continue;
        if (pump(piece)) changed = true;
      }
    }
    accrueStarvation(target);
  }

  // ---------- 事件处理 ----------
  function onOpFinished(event) {
    const piece = pieces.get(event.entityId);
    if (!piece) return;
    if (piece.status !== DES_STATUS.PROCESS) return; // 已暂停或已报废
    if (event.token !== piece.opToken) return; // 陈旧事件(暂停前排的那条)
    const spent = Math.max(0, nowUs - piece.opStartedUs);
    piece.processedUs += spent;
    piece.status = DES_STATUS.BLOCKED;
    piece.waitReason = null;
    const op = operations[piece.opIndex];
    logEvent('OPERATION_FINISHED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      resourceId: op.equipmentId,
      leaseId: piece.equipmentLeaseId,
      operationId: op.operationId,
      fromState: piece.state,
      toState: piece.state,
      attributes: { durationUs: spent, opIndex: piece.opIndex },
    });
  }

  function resumePaused(resourceId) {
    const resumed = [];
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (!piece || piece.status !== DES_STATUS.PAUSED || piece.resourceId !== resourceId) continue;
      piece.status = DES_STATUS.PROCESS;
      const remaining = piece.pausedRemainingUs;
      piece.pausedRemainingUs = 0;
      piece.waitReason = null;
      scheduleFinish(piece, remaining);
      resumed.push(piece.id);
    }
    return resumed;
  }

  function onResourceRestored(event) {
    const resourceId = event.resourceId;
    resources.setAvailable(resourceId, true, nowUs);
    const since = downSinceUs.get(resourceId);
    if (since !== null) {
      downUs.set(resourceId, (downUs.get(resourceId) || 0) + Math.max(0, nowUs - since));
      downSinceUs.set(resourceId, null);
    }
    const resumed = resumePaused(resourceId);
    logEvent('RESOURCE_RESTORED', {
      entityType: 'resource',
      entityId: resourceId,
      resourceId,
      attributes: { resumedPieces: resumed, resumedCount: resumed.length },
    });
  }

  function onSetupFinished(event) {
    const resourceId = event.resourceId;
    const startedUs = setupStartUs.get(resourceId);
    if (typeof startedUs === 'number') setupUs.set(resourceId, (setupUs.get(resourceId) || 0) + Math.max(0, nowUs - startedUs));
    setupStartUs.set(resourceId, null);
    logEvent('SETUP_FINISHED', {
      entityType: 'resource',
      entityId: resourceId,
      resourceId,
    });
  }

  function applyEvent(event) {
    switch (event.eventType) {
      case RUN_EVENT.OP_FINISHED:
        onOpFinished(event);
        break;
      case RUN_EVENT.RESOURCE_RESTORED:
        onResourceRestored(event);
        break;
      case RUN_EVENT.SETUP_FINISHED:
        onSetupFinished(event);
        break;
      default:
        // RUN_PIECE_CREATED 只是排序标记:片在 startPiece 时已建好
        break;
    }
  }

  // ---------- 时间推进 ----------
  function stepOnce() {
    const event = queue.pop();
    if (!event) return false;
    nowUs = event.atUs;
    applyEvent(event);
    dispatchAll(nowUs);
    return true;
  }

  function advanceTo(targetUs) {
    const target = assertUsTime(targetUs, 'advanceTo.targetUs');
    if (target < nowUs) throw new Error(`advanceTo 不允许回退:当前 ${nowUs},目标 ${target}`);
    let processed = 0;
    for (;;) {
      const next = queue.peekAtUs();
      if (next === null || next > target) break;
      stepOnce();
      processed += 1;
      if (processed > 200000) throw new Error('advanceTo 单次处理事件过多,疑似事件风暴');
    }
    nowUs = target;
    return Object.freeze({
      atUs: nowUs,
      processedEvents: processed,
      pendingEvents: queue.size(),
      finished: countStatus(DES_STATUS.DONE),
      blocked: countStatus(DES_STATUS.BLOCKED),
      waiting:
        countStatus(DES_STATUS.WAIT_MATERIAL) + countStatus(DES_STATUS.WAIT_ENTRY) + countStatus(DES_STATUS.IN_BUFFER),
    });
  }

  function advanceBy(deltaUs) {
    const delta = assertUsTime(deltaUs, 'advanceBy.deltaUs');
    return advanceTo(nowUs + delta);
  }

  function countStatus(status) {
    let n = 0;
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (piece && piece.status === status) n += 1;
    }
    return n;
  }

  // ---------- 投料 ----------
  function createPieceRecord(spec) {
    pieceSeq += 1;
    const id = `GL-${String(pieceSeq).padStart(4, '0')}`;
    const thickness = typeof spec.thickness === 'number' && Number.isFinite(spec.thickness) ? spec.thickness : THICKNESS_BASE_MM;
    const piece = {
      id,
      seq: pieceSeq,
      orderId: spec.orderId === undefined ? null : spec.orderId,
      kitId: spec.kitId === undefined ? null : spec.kitId,
      kitRole: spec.kitRole === undefined ? null : spec.kitRole,
      kitLeadId: spec.kitLeadId === undefined ? null : spec.kitLeadId,
      width: typeof spec.width === 'number' && Number.isFinite(spec.width) ? spec.width : 1.8,
      height: typeof spec.height === 'number' && Number.isFinite(spec.height) ? spec.height : 2.4,
      thickness,
      glassName: typeof spec.glassName === 'string' && spec.glassName !== '' ? spec.glassName : '白玻',
      tint: typeof spec.tint === 'number' && Number.isFinite(spec.tint) ? spec.tint : 0xbfd8ea,
      orderType: typeof spec.orderType === 'string' && spec.orderType !== '' ? spec.orderType : '夹胶',
      opIndex: 0,
      status: DES_STATUS.WAIT_MATERIAL,
      phase: 'WAITING_RESOURCE',
      phaseSinceUs: nowUs,
      state: 'PENDING_CUT',
      stateEnteredUs: nowUs,
      stationId: operations[0].stationId,
      bufferId: null,
      bufferLeaseId: null,
      resourceId: null,
      equipmentLeaseId: null,
      opToken: 0,
      opStartedUs: null,
      opFinishUs: null,
      pausedRemainingUs: 0,
      processedUs: 0,
      waitReason: null,
      blocked: false,
      inRework: false,
      reworkCount: 0,
      tempered: false,
      scrapped: false,
      scrapReason: null,
      createdAtUs: nowUs,
      finishedAtUs: null,
      history: [{ state: 'PENDING_CUT', atUs: nowUs, station: operations[0].stationId, reason: 'CREATED' }],
    };
    pieces.set(id, piece);
    pieceOrder.push(id);
    logEvent('PIECE_CREATED', {
      entityId: id,
      orderId: piece.orderId,
      pieceId: id,
      kitId: piece.kitId,
      toState: 'PENDING_CUT',
      toPhase: 'WAITING_RESOURCE',
      attributes: {
        width: piece.width,
        height: piece.height,
        thickness: piece.thickness,
        orderType: piece.orderType,
        glassName: piece.glassName,
        kitRole: piece.kitRole,
      },
    });
    queue.push({
      atUs: nowUs,
      priority: PRIORITY.PIECE_CREATED,
      eventType: RUN_EVENT.PIECE_CREATED,
      entityId: id,
      pieceId: id,
    });
    return piece;
  }

  // startPiece(spec) -> pieceId
  // spec: { orderId, width, height, thickness, glassName, tint, orderType, kitId, kitRole }
  // DT-106:厚度由订单下发进入片级任务,本函数不做任何随机抽样。
  function startPiece(spec) {
    const input = spec && typeof spec === 'object' ? spec : {};
    const piece = createPieceRecord(input);
    return piece.id;
  }

  // startOrder(orderId, count, spec) -> pieceId[]
  // kitting=true 时按"1 件 = 2 片"(lead + mate)成组投料(02 文档 8.3)
  function startOrder(orderId, count, spec) {
    const input = spec && typeof spec === 'object' ? spec : {};
    const units = typeof count === 'number' && Number.isFinite(count) && count > 0 ? Math.floor(count) : 1;
    let oid = typeof orderId === 'string' && orderId !== '' ? orderId : null;
    if (oid === null) {
      orderSeq += 1;
      oid = `PO-${String(orderSeq).padStart(4, '0')}`;
    }
    logEvent('ORDER_ACCEPTED', {
      entityType: 'order',
      entityId: oid,
      orderId: oid,
      quantity: { value: units, unit: 'UNIT' },
      attributes: { kitting: input.kitting === true },
    });
    const ids = [];
    for (let i = 0; i < units; i += 1) {
      if (input.kitting === true) {
        kitSeq += 1;
        const kitId = `KIT-${String(kitSeq).padStart(4, '0')}`;
        logEvent('KIT_CREATED', {
          entityType: 'kit',
          entityId: kitId,
          orderId: oid,
          kitId,
          quantity: { value: 2, unit: 'PANE' },
          attributes: { unitType: 'INSULATING' },
        });
        const lead = createPieceRecord({ ...input, orderId: oid, kitId, kitRole: 'lead' });
        const mate = createPieceRecord({ ...input, orderId: oid, kitId, kitRole: 'mate', kitLeadId: lead.id });
        ids.push(lead.id, mate.id);
      } else {
        const piece = createPieceRecord({ ...input, orderId: oid, kitId: null, kitRole: null });
        ids.push(piece.id);
      }
    }
    return ids;
  }

  // 补货:原片入库并唤醒缺料阻塞的片(库存只增不减,永不为负)
  function restock(amount) {
    const n = typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
    if (n <= 0) return Object.freeze({ ok: false, reason: 'INVALID_AMOUNT', remaining: rawStockRemaining });
    rawStockRemaining += n;
    logEvent('MATERIAL_RESERVED', {
      entityType: 'material',
      entityId: 'RAW-STOCK',
      resourceId: 'RAW-STOCK',
      quantity: { value: n, unit: 'SHEET' },
      attributes: { remaining: rawStockRemaining, restock: true },
    });
    dispatchAll(nowUs);
    return Object.freeze({ ok: true, remaining: rawStockRemaining });
  }

  // ---------- 故障 / 换型 / 返工 ----------

  // injectFault(resourceId, durationUs):立即置故障,到期自动恢复
  function injectFault(resourceId, durationUs) {
    if (!steelModel.resourceSpecs.some((item) => item.id === resourceId)) {
      return Object.freeze({ ok: false, reason: 'UNKNOWN_RESOURCE' });
    }
    const duration = toPositiveInt(durationUs);
    resources.setAvailable(resourceId, false, nowUs);
    downSinceUs.set(resourceId, nowUs);
    // 落在该设备上的工序暂停,lease 保留(02 文档 7.4)
    const paused = [];
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (!piece || piece.status !== DES_STATUS.PROCESS || piece.resourceId !== resourceId) continue;
      piece.pausedRemainingUs = Math.max(1, piece.opFinishUs - nowUs);
      piece.status = DES_STATUS.PAUSED;
      piece.opToken += 1; // 作废故障前那条完成事件
      piece.waitReason = DES_REASONS.DOWN;
      bumpReason(DES_REASONS.DOWN);
      syncPhase(piece);
      paused.push(piece.id);
    }
    logEvent('RESOURCE_FAILED', {
      entityType: 'resource',
      entityId: resourceId,
      resourceId,
      reasonCode: DES_REASONS.DOWN,
      attributes: { durationUs: duration, pausedPieces: paused, pausedCount: paused.length },
    });
    queue.push({
      atUs: nowUs + duration,
      priority: PRIORITY.RESOURCE_RESTORED,
      eventType: RUN_EVENT.RESOURCE_RESTORED,
      entityId: resourceId,
      resourceId,
    });
    return Object.freeze({ ok: true, resourceId, untilUs: nowUs + duration, paused: paused.length });
  }

  // restore(resourceId):提前恢复(到点的自动恢复事件仍会幂等执行一次)
  function restore(resourceId) {
    if (!steelModel.resourceSpecs.some((item) => item.id === resourceId)) {
      return Object.freeze({ ok: false, reason: 'UNKNOWN_RESOURCE' });
    }
    onResourceRestored({ resourceId });
    dispatchAll(nowUs);
    return Object.freeze({ ok: true, resourceId });
  }

  // startSetup(resourceId, durationUs, name):换型。设备必须空闲,否则拒绝。
  function startSetup(resourceId, durationUs, name) {
    if (!steelModel.resourceSpecs.some((item) => item.id === resourceId)) {
      return Object.freeze({ ok: false, reason: 'UNKNOWN_RESOURCE' });
    }
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (
        piece &&
        piece.resourceId === resourceId &&
        (piece.status === DES_STATUS.PROCESS || piece.status === DES_STATUS.PAUSED || piece.status === DES_STATUS.BLOCKED)
      ) {
        return Object.freeze({ ok: false, reason: 'RESOURCE_BUSY' });
      }
    }
    const duration = toPositiveInt(durationUs);
    try {
      resources.beginSetup(resourceId, { durationUs: duration, name: name === undefined ? null : name }, nowUs);
    } catch (err) {
      return Object.freeze({ ok: false, reason: err.code || 'SETUP_REJECTED' });
    }
    setupStartUs.set(resourceId, nowUs);
    logEvent('SETUP_STARTED', {
      entityType: 'resource',
      entityId: resourceId,
      resourceId,
      reasonCode: DES_REASONS.SETUP,
      attributes: { durationUs: duration, name: name === undefined ? null : name },
    });
    queue.push({
      atUs: nowUs + duration,
      priority: PRIORITY.SETUP_FINISHED,
      eventType: RUN_EVENT.SETUP_FINISHED,
      entityId: resourceId,
      resourceId,
    });
    dispatchAll(nowUs);
    return Object.freeze({ ok: true, resourceId, untilUs: nowUs + duration });
  }

  // recordDefect(pieceId, reason):质检判 NG。钢化不可逆 + 返工次数上限,超出即报废。
  function recordDefect(pieceId, reason) {
    const piece = pieces.get(pieceId);
    if (!piece) return Object.freeze({ ok: false, reason: 'UNKNOWN_PIECE' });
    if (piece.status === DES_STATUS.DONE) return Object.freeze({ ok: false, reason: 'ALREADY_FINISHED' });
    if (piece.status === DES_STATUS.SCRAPPED) return Object.freeze({ ok: false, reason: 'ALREADY_SCRAPPED' });
    const defect = typeof reason === 'string' && reason !== '' ? reason : '崩边';
    const maxRework = 2;
    if (piece.tempered && (defect === '崩边' || defect === '表面划伤')) {
      return scrapPiece(piece, `${defect}(已钢化,不可返工)`);
    }
    if (piece.reworkCount >= maxRework) {
      return scrapPiece(piece, `${defect}(返工 ${piece.reworkCount} 次仍未合格)`);
    }
    exitBuffer(piece);
    releaseEquipment(piece);
    piece.opToken += 1; // 作废旧的完成事件
    piece.reworkCount += 1;
    piece.inRework = true;
    piece.opIndex = edgeIndex;
    piece.status = DES_STATUS.WAIT_ENTRY;
    piece.waitReason = DES_REASONS.REWORK;
    bumpReason(DES_REASONS.REWORK);
    syncPhase(piece);
    logEvent('REWORK_REQUESTED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      operationId: operations[edgeIndex].operationId,
      reasonCode: defect,
      attributes: { reworkCount: piece.reworkCount },
    });
    dispatchAll(nowUs);
    return Object.freeze({ ok: true, action: 'REWORK', pieceId: piece.id, opIndex: piece.opIndex, reworkCount: piece.reworkCount, reason: defect });
  }

  function scrapPiece(piece, reason) {
    exitBuffer(piece);
    releaseEquipment(piece);
    piece.opToken += 1;
    piece.status = DES_STATUS.SCRAPPED;
    piece.scrapped = true;
    piece.scrapReason = reason;
    piece.finishedAtUs = nowUs;
    syncPhase(piece);
    logEvent('PIECE_SCRAPPED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      operationId: piece.opIndex < operationCount ? operations[piece.opIndex].operationId : null,
      reasonCode: DES_REASONS.SCRAP,
      attributes: { detail: reason },
    });
    dispatchAll(nowUs);
    return Object.freeze({ ok: true, action: 'SCRAP', pieceId: piece.id, reason });
  }

  // reroute(pieceId, orderType):订单改判(改单/插单)。
  // 真实场景:客户把中空单元改成夹胶件,片还在线上。产品必须让它按新工艺走,
  // 而"走错支线机台"要被分支门拒绝(BRANCH_REJECTED),不能静默混过去。
  function reroute(pieceId, orderType) {
    const piece = pieces.get(pieceId);
    if (!piece) return Object.freeze({ ok: false, reason: 'UNKNOWN_PIECE' });
    if (piece.status === DES_STATUS.DONE || piece.status === DES_STATUS.SCRAPPED) {
      return Object.freeze({ ok: false, reason: 'ALREADY_TERMINAL' });
    }
    if (typeof orderType !== 'string' || orderType === '') return Object.freeze({ ok: false, reason: 'INVALID_ORDER_TYPE' });
    const from = piece.orderType;
    piece.orderType = orderType;
    logEvent('ORDER_REROUTED', {
      entityId: piece.id,
      orderId: piece.orderId,
      pieceId: piece.id,
      kitId: piece.kitId,
      attributes: { fromOrderType: from, toOrderType: orderType, branchAvailable: steelModel.branchOfOrderType(orderType) !== null },
    });
    // 真缺陷修复:改判必须**立即**核对当前所在机台是否仍合法。
    // 早先只改字段、不校验,片在 PROCESS 态会一路跑完原支线(实测夹胶片改中空后
    // 仍从夹胶支线完工出线)—— 分支门只在"上机瞬间"生效,挡不住已在机台上的片。
    const currentBranch = steelModel.branchAt(piece.opIndex);
    const expected = steelModel.branchOfOrderType(orderType);
    if (currentBranch !== null && expected !== currentBranch) {
      if (piece.status === DES_STATUS.PROCESS || piece.status === DES_STATUS.PAUSED) {
        // 已在上机的工序:作废旧完成事件,退回本工序入口缓冲并标记原因,
        // 由分支门拒它上机(BRANCH_REJECTED),等人重新排程 —— 不静默跑完。
        piece.opToken += 1;
        releaseEquipment(piece);
        piece.status = DES_STATUS.BLOCKED;
        piece.pausedRemainingUs = 0;
      }
      piece.waitReason = BRANCH_REASONS.BRANCH_MISMATCH;
      piece.blocked = true;
      bumpReason(BRANCH_REASONS.BRANCH_MISMATCH);
      logEvent('BRANCH_REJECTED', {
        entityId: piece.id,
        orderId: piece.orderId,
        pieceId: piece.id,
        kitId: piece.kitId,
        operationId: operationAt(piece.opIndex) ? operationAt(piece.opIndex).operationId : null,
        resourceId: operationAt(piece.opIndex) ? operationAt(piece.opIndex).equipmentId : null,
        reasonCode: BRANCH_REASONS.BRANCH_MISMATCH,
        attributes: { orderType, branchKey: currentBranch, opIndex: piece.opIndex, via: 'REROUTE' },
      });
      syncPhase(piece);
    }
    dispatchAll(nowUs);
    return Object.freeze({ ok: true, pieceId: piece.id, from, to: orderType });
  }

  // ---------- 快照与统计 ----------
  function pieceSnapshot(piece) {
    return {
      id: piece.id,
      seq: piece.seq,
      orderId: piece.orderId,
      kitId: piece.kitId,
      kitRole: piece.kitRole,
      // DT-111:配片必须能说清"我追的是哪片主片",否则齐套等待原因在前端无法解释
      kitLeadId: piece.kitLeadId,
      width: piece.width,
      height: piece.height,
      thickness: piece.thickness,
      glassName: piece.glassName,
      tint: piece.tint,
      orderType: piece.orderType,
      state: piece.state,
      stateT: Math.max(0, (nowUs - piece.stateEnteredUs) / 1000000),
      phase: piece.phase,
      status: piece.status,
      opIndex: piece.opIndex,
      operationId: piece.opIndex < operationCount ? operations[piece.opIndex].operationId : null,
      stationId: piece.stationId,
      resourceId: piece.resourceId,
      bufferId: piece.bufferId,
      waitReason: piece.waitReason,
      blocked: piece.blocked,
      inRework: piece.inRework,
      reworkCount: piece.reworkCount,
      tempered: piece.tempered,
      scrapped: piece.scrapped,
      scrapReason: piece.scrapReason,
      createdAtUs: piece.createdAtUs,
      stateEnteredUs: piece.stateEnteredUs,
      phaseSinceUs: piece.phaseSinceUs,
      finishedAtUs: piece.finishedAtUs,
      processedUs: piece.processedUs,
      history: piece.history.map((item) => ({ ...item })),
    };
  }

  function countPhase(predicate) {
    let n = 0;
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (piece && predicate(piece)) n += 1;
    }
    return n;
  }

  function computeStats() {
    const total = pieceOrder.length;
    const finished = countPhase((p) => p.status === DES_STATUS.DONE);
    const scrapped = countPhase((p) => p.status === DES_STATUS.SCRAPPED);
    const inProcess = countPhase((p) => p.status === DES_STATUS.PROCESS);
    const paused = countPhase((p) => p.status === DES_STATUS.PAUSED);
    const inBuffer = countPhase((p) => p.status === DES_STATUS.IN_BUFFER);
    const waitingMaterial = countPhase((p) => p.status === DES_STATUS.WAIT_MATERIAL);
    const waitingEntry = countPhase((p) => p.status === DES_STATUS.WAIT_ENTRY);
    const blocked = countPhase((p) => p.status === DES_STATUS.BLOCKED);
    const reworked = countPhase((p) => p.reworkCount > 0);

    // 件口径:中空单元配片(mate)不计件,也不计投料单位(02 文档 8.3)
    const unitsFinished = countPhase((p) => p.status === DES_STATUS.DONE && p.kitRole !== 'mate');
    const wipUnits = countPhase((p) => p.status !== DES_STATUS.DONE && p.status !== DES_STATUS.SCRAPPED && p.kitRole !== 'mate');

    const perState = Object.create(null);
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (!piece || piece.status === DES_STATUS.SCRAPPED) continue;
      perState[piece.state] = (perState[piece.state] || 0) + 1;
    }

    return Object.freeze({
      atUs: nowUs,
      total,
      finished,
      scrapped,
      wip: total - finished - scrapped,
      unitsFinished,
      wipUnits,
      reworked,
      inProcess,
      paused,
      inBuffer,
      waitingMaterial,
      waitingEntry,
      blocked,
      rawStockRemaining,
      waitReasons: Object.freeze({ ...waitReasons }),
      perState: Object.freeze(perState),
      pendingEvents: queue.size(),
      eventCount,
    });
  }

  function resourceStats() {
    const rows = [];
    for (let i = 0; i < steelModel.resourceSpecs.length; i += 1) {
      const spec = steelModel.resourceSpecs[i];
      const busy = resourceBusyUs.get(spec.id) || 0;
      const elapsed = nowUs;
      const capacityUs = elapsed * spec.capacity;
      rows.push(
        Object.freeze({
          id: spec.id,
          kind: spec.kind,
          capacity: spec.capacity,
          busyUs: busy,
          idleUs: Math.max(0, capacityUs - busy),
          setupUs: setupUs.get(spec.id) || 0,
          downUs: downUs.get(spec.id) || 0,
          utilization: capacityUs > 0 ? Math.round(Math.min(1, busy / capacityUs) * 10000) / 10000 : 0,
        }),
      );
    }
    return Object.freeze(rows);
  }

  function stationStats() {
    const rows = [];
    for (let i = 0; i < operationCount; i += 1) {
      const op = operations[i];
      const since = starvedSinceUs.get(i);
      const open = since === null ? 0 : Math.max(0, nowUs - since);
      rows.push(
        Object.freeze({
          stationId: op.stationId,
          operationId: op.operationId,
          equipmentId: op.equipmentId,
          inputBufferId: op.inputBufferId,
          outputBufferId: op.outputBufferId,
          bufferUsed: bufferEntries(op.inputBufferId).length,
          starvedUs: (starvedUs.get(i) || 0) + open,
        }),
      );
    }
    return Object.freeze(rows);
  }

  // 不变量自检:资源容量、数量守恒、片只属于一个位置、齐套成对、库存不为负
  function checkInvariants() {
    const issues = [];
    const resourceViolations = resources.checkInvariants();
    for (let i = 0; i < resourceViolations.length; i += 1) {
      issues.push({ code: 'RESOURCE_' + resourceViolations[i].code, detail: { ...resourceViolations[i] } });
    }
    if (rawStockRemaining < 0) issues.push({ code: 'NEGATIVE_STOCK', detail: { remaining: rawStockRemaining } });

    const total = pieceOrder.length;
    const accounted =
      countStatus(DES_STATUS.DONE) +
      countStatus(DES_STATUS.SCRAPPED) +
      countStatus(DES_STATUS.WAIT_MATERIAL) +
      countStatus(DES_STATUS.WAIT_ENTRY) +
      countStatus(DES_STATUS.IN_BUFFER) +
      countStatus(DES_STATUS.PROCESS) +
      countStatus(DES_STATUS.PAUSED) +
      countStatus(DES_STATUS.BLOCKED);
    if (accounted !== total) issues.push({ code: 'QUANTITY_MISMATCH', detail: { total, accounted } });

    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (!piece) continue;
      if (piece.status === DES_STATUS.PROCESS && piece.equipmentLeaseId === null) {
        issues.push({ code: 'PROCESS_WITHOUT_LEASE', detail: { pieceId: piece.id } });
      }
      if (piece.status === DES_STATUS.PROCESS && piece.opFinishUs === null) {
        issues.push({ code: 'PROCESS_WITHOUT_FINISH', detail: { pieceId: piece.id } });
      }
      if (piece.opIndex < 0 || piece.opIndex > operationCount) {
        issues.push({ code: 'OP_INDEX_OUT_OF_RANGE', detail: { pieceId: piece.id, opIndex: piece.opIndex } });
      }
      if (piece.status === DES_STATUS.DONE && piece.opIndex !== operationCount) {
        issues.push({ code: 'DONE_BEFORE_LAST_OP', detail: { pieceId: piece.id, opIndex: piece.opIndex } });
      }
    }

    // 齐套:同一 kitId 必须 lead / mate 各一
    const kits = new Map();
    for (let i = 0; i < pieceOrder.length; i += 1) {
      const piece = pieces.get(pieceOrder[i]);
      if (!piece || !piece.kitId) continue;
      const entry = kits.get(piece.kitId) || { lead: 0, mate: 0 };
      if (piece.kitRole === 'lead') entry.lead += 1;
      if (piece.kitRole === 'mate') entry.mate += 1;
      kits.set(piece.kitId, entry);
    }
    for (const entry of kits) {
      const kitId = entry[0];
      const pair = entry[1];
      if (pair.lead !== 1 || pair.mate !== 1) issues.push({ code: 'KIT_PAIR_INCOMPLETE', detail: { kitId, lead: pair.lead, mate: pair.mate } });
    }
    return Object.freeze(issues.map((item) => Object.freeze(item)));
  }

  // snapshot():当前时刻的只读事实视图,供 legacy-adapter 与 UI 消费
  function snapshot() {
    const resourceSnapshot = resources.snapshot(nowUs);
    const capacityById = new Map();
    for (let i = 0; i < resourceSnapshot.resources.length; i += 1) {
      capacityById.set(resourceSnapshot.resources[i].id, resourceSnapshot.resources[i]);
    }
    const bufferRows = steelModel.bufferIds.map((id) => {
      const list = bufferEntries(id);
      const row = capacityById.get(id);
      return Object.freeze({
        id,
        capacity: row ? row.capacity : 0,
        used: list.length,
        free: row ? row.free : 0,
        entries: Object.freeze(list.slice()),
      });
    });
    return Object.freeze({
      atUs: nowUs,
      runId: eventLog.runId(),
      seed,
      modelVersion: steelModel.modelVersion,
      lineId: steelModel.lineId,
      pieces: Object.freeze(pieceOrder.map((id) => pieceSnapshot(pieces.get(id)))),
      order: Object.freeze(pieceOrder.slice()),
      buffers: Object.freeze(bufferRows),
      resources: resourceSnapshot.resources,
      rawStock: Object.freeze({ capacity: steelModel.rawStockCapacity, remaining: rawStockRemaining }),
      lastFinishedId,
      stats: computeStats(),
      invariants: checkInvariants(),
      eventCount,
      resetCount,
    });
  }

  // reset():把仿真恢复到初始状态(RUN_RESET 事务;日志 seq 不回退,旧事件仍可追溯)
  function reset() {
    queue.clear();
    pieceOrder.length = 0;
    pieces.clear();
    for (let i = 0; i < steelModel.bufferIds.length; i += 1) bufferQueue.set(steelModel.bufferIds[i], []);
    for (const key of Object.keys(waitReasons)) delete waitReasons[key];
    resourceBusyUs.forEach((_value, key) => resourceBusyUs.set(key, 0));
    setupUs.forEach((_value, key) => setupUs.set(key, 0));
    downUs.forEach((_value, key) => downUs.set(key, 0));
    downSinceUs.forEach((_value, key) => downSinceUs.set(key, null));
    setupStartUs.forEach((_value, key) => setupStartUs.set(key, null));
    starvedUs.forEach((_value, key) => starvedUs.set(key, 0));
    starvedSinceUs.forEach((_value, key) => starvedSinceUs.set(key, null));
    rawStockRemaining = steelModel.rawStockCapacity;
    nowUs = 0;
    lastFinishedId = null;
    resetCount += 1;
    resources = createResourceManager({ resources: steelModel.resourceSpecs, calendars: steelModel.calendars });
    logEvent('RUN_RESET', {
      entityType: 'run',
      entityId: eventLog.runId(),
      attributes: { resetCount },
    });
    return Object.freeze({ ok: true, atUs: nowUs, resetCount });
  }

  return Object.freeze({
    // 时钟
    nowUs: () => nowUs,
    nowSeconds: () => nowUs / 1000000,
    advanceTo,
    advanceBy,
    pendingEvents: () => queue.size(),
    // 投料
    startPiece,
    startOrder,
    restock,
    // 干预
    injectFault,
    restore,
    startSetup,
    recordDefect,
    reroute,
    // 观测
    snapshot,
    stats: computeStats,
    resourceStats,
    stationStats,
    checkInvariants,
    piece: (id) => {
      const piece = pieces.get(id);
      return piece ? pieceSnapshot(piece) : null;
    },
    lastFinished: () => lastFinishedId,
    // 日志
    eventLog,
    digest: () => eventLog.digest(),
    events: () => eventLog.events(),
    // 模型
    model: steelModel,
    reset,
  });
}

export default createDesRunner;
