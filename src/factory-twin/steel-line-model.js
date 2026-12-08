// 钢化线语义模型(DT-106 / DT-107 / DT-108 的模型底座)。
// 设计依据:02 文档 5.1 两层路线、5.2 核心实体、8.1 钢化线试点、7.3 缓冲、7.4 日历。
// 定位:把"连续钢化线"的工位、设备、缓冲、路线、工序时长一次性声明清楚,
//       交给 model.js 做只读归一,再由 des-runner.js 消费。本模块只产出事实,
//       不含任何仿真循环、不推进时间、不做随机。
//
// 工艺链(与 02 文档 8.1 对齐):
//   上片 LOADING -> 切割 CUTTING -> 磨边 EDGING -> 清洗 WASHING ->
//   钢化 TEMPERING -> 急冷 QUENCH -> 下片 UNLOADING -> 入库 WAREHOUSE
// 宏观八态投影(旧 UI 只认这套,不允许新增):
//   PENDING_CUT -> CUTTING -> EDGING -> WASHING -> TEMPERING -> FINISHED
//
// 硬约束:
//   · 纯逻辑:零 THREE、零 DOM、零 IO、零随机、零全局可变状态;
//   · 所有 ID 为固定字面量,便于日志与快照做字节级比对;
//   · 时长一律"整数微秒",由 provider 现场计算,不做浮点累加;
//   · 原片库存(rawStock)是单调递减的投料配额 —— 缺料即阻塞,库存不为负(DT-107)。

import { createFactoryModel, MACRO_STATES } from './model.js';

// 模型版本:进入事件日志的 modelVersion,改动工艺链或时长必须升版本
export const STEEL_LINE_MODEL_VERSION = 'steel-line-v1';

export const STEEL_LINE_ID = 'LINE-STEEL-01';
export const STEEL_LINE_NAME = '连续钢化线';
export const STEEL_ROUTE_ID = 'ROUTE-STEEL-01';

// 模型默认原片库存(张):一枚原片 = 一片待加工玻璃
export const DEFAULT_RAW_STOCK = 12;

// 微秒基准:1 秒 = 1e6 微秒
const US_PER_SECOND = 1000000;

// 工位声明表。顺序即工艺顺序,同时也是"合法路线"的唯一事实来源。
// macroState 决定该工位在旧八态里的投影位置:
//   · 下片(UNLOADING)仍属钢化线内(TEMPERING);
//   · 入库(WAREHOUSE)才切到 FINISHED —— 与 02 文档 8.1 的宏观投影一致。
export const STEEL_STATIONS = Object.freeze([
  Object.freeze({
    key: 'LOADING',
    name: '上片',
    stationId: 'ST-LOAD',
    operationId: 'OP-LOAD',
    equipmentId: 'EQ-LOADER-01',
    inputBufferId: 'BUF-LOAD-IN',
    outputBufferId: 'BUF-CUT-IN',
    macroState: 'PENDING_CUT',
    baseSeconds: 4,
  }),
  Object.freeze({
    key: 'CUTTING',
    name: '切割',
    stationId: 'ST-CUT',
    operationId: 'OP-CUT',
    equipmentId: 'EQ-CUT-01',
    inputBufferId: 'BUF-CUT-IN',
    outputBufferId: 'BUF-EDGE-IN',
    macroState: 'CUTTING',
    baseSeconds: 7,
  }),
  Object.freeze({
    key: 'EDGING',
    name: '磨边',
    stationId: 'ST-EDGE',
    operationId: 'OP-EDGE',
    equipmentId: 'EQ-EDGE-01',
    inputBufferId: 'BUF-EDGE-IN',
    outputBufferId: 'BUF-WASH-IN',
    macroState: 'EDGING',
    baseSeconds: 6,
  }),
  Object.freeze({
    key: 'WASHING',
    name: '清洗',
    stationId: 'ST-WASH',
    operationId: 'OP-WASH',
    equipmentId: 'EQ-WASH-01',
    inputBufferId: 'BUF-WASH-IN',
    outputBufferId: 'BUF-TEMPER-IN',
    macroState: 'WASHING',
    baseSeconds: 5,
  }),
  Object.freeze({
    key: 'TEMPERING',
    name: '钢化',
    stationId: 'ST-TEMPER',
    operationId: 'OP-TEMPER',
    equipmentId: 'EQ-TEMPER-01',
    inputBufferId: 'BUF-TEMPER-IN',
    outputBufferId: 'BUF-QUENCH-IN',
    macroState: 'TEMPERING',
    baseSeconds: 85,
  }),
  Object.freeze({
    key: 'QUENCH',
    name: '急冷',
    stationId: 'ST-QUENCH',
    operationId: 'OP-QUENCH',
    equipmentId: 'EQ-QUENCH-01',
    inputBufferId: 'BUF-QUENCH-IN',
    outputBufferId: 'BUF-UNLOAD-IN',
    macroState: 'TEMPERING',
    baseSeconds: 12,
  }),
  Object.freeze({
    key: 'UNLOADING',
    name: '下片',
    stationId: 'ST-UNLOAD',
    operationId: 'OP-UNLOAD',
    equipmentId: 'EQ-UNLOAD-01',
    inputBufferId: 'BUF-UNLOAD-IN',
    outputBufferId: 'BUF-STORE-IN',
    macroState: 'TEMPERING',
    baseSeconds: 6,
  }),
  Object.freeze({
    key: 'WAREHOUSE',
    name: '入库',
    stationId: 'ST-STORE',
    operationId: 'OP-STORE',
    equipmentId: 'EQ-STORE-01',
    inputBufferId: 'BUF-STORE-IN',
    outputBufferId: 'BUF-FINISHED',
    macroState: 'FINISHED',
    baseSeconds: 3,
  }),
]);

// 缓冲声明表:一台设备前一个缓冲,缓冲满即上游阻塞(02 文档 7.3)。
// macroState 是"停在该缓冲里的片"投影到旧八态的位置(即下游工位的宏观态)。
export const STEEL_BUFFERS = Object.freeze([
  Object.freeze({ id: 'BUF-LOAD-IN', name: '上片待料', capacity: 2, macroState: 'PENDING_CUT' }),
  Object.freeze({ id: 'BUF-CUT-IN', name: '切割前', capacity: 2, macroState: 'CUTTING' }),
  Object.freeze({ id: 'BUF-EDGE-IN', name: '磨边前', capacity: 3, macroState: 'EDGING' }),
  Object.freeze({ id: 'BUF-WASH-IN', name: '清洗前', capacity: 3, macroState: 'WASHING' }),
  Object.freeze({ id: 'BUF-TEMPER-IN', name: '钢化前', capacity: 4, macroState: 'TEMPERING' }),
  Object.freeze({ id: 'BUF-QUENCH-IN', name: '急冷前', capacity: 3, macroState: 'TEMPERING' }),
  Object.freeze({ id: 'BUF-UNLOAD-IN', name: '下片前', capacity: 3, macroState: 'TEMPERING' }),
  Object.freeze({ id: 'BUF-STORE-IN', name: '待入库', capacity: 4, macroState: 'FINISHED' }),
  Object.freeze({ id: 'BUF-FINISHED', name: '成品库', capacity: 20, macroState: 'FINISHED' }),
]);

// 设备声明表。BATCH = 炉膛/风栅这类可同时容纳多片的热工设备;
// setupPolicy = EXPLICIT 表示换型必须显式下发(DT-103 契约),不允许隐式插入。
export const STEEL_EQUIPMENT = Object.freeze([
  Object.freeze({ id: 'EQ-LOADER-01', name: '上片台', kind: 'MACHINE', capacity: 1, setupPolicy: 'NONE' }),
  Object.freeze({ id: 'EQ-CUT-01', name: '切割机', kind: 'MACHINE', capacity: 1, setupPolicy: 'EXPLICIT' }),
  Object.freeze({ id: 'EQ-EDGE-01', name: '磨边机', kind: 'MACHINE', capacity: 1, setupPolicy: 'EXPLICIT' }),
  Object.freeze({ id: 'EQ-WASH-01', name: '清洗机', kind: 'MACHINE', capacity: 1, setupPolicy: 'NONE' }),
  Object.freeze({ id: 'EQ-TEMPER-01', name: '钢化炉', kind: 'BATCH', capacity: 3, setupPolicy: 'EXPLICIT', calendarId: 'CAL-STEEL' }),
  Object.freeze({ id: 'EQ-QUENCH-01', name: '风栅急冷', kind: 'BATCH', capacity: 3, setupPolicy: 'NONE' }),
  Object.freeze({ id: 'EQ-UNLOAD-01', name: '下片台', kind: 'MACHINE', capacity: 1, setupPolicy: 'NONE' }),
  Object.freeze({ id: 'EQ-STORE-01', name: '入库登记', kind: 'MACHINE', capacity: 1, setupPolicy: 'NONE' }),
]);

// 日历:钢化线三班连续生产,24 小时可用(此处只声明窗口,停机窗留给外部注入)
export const STEEL_CALENDARS = Object.freeze([
  Object.freeze({ id: 'CAL-STEEL', shifts: Object.freeze([Object.freeze({ startUs: 0, endUs: 86400000000 })]), downtime: Object.freeze([]) }),
]);

// 工序时长 provider 的 ID 表:operation.durationProvider 引用这里
export const DURATION_PROVIDER_IDS = Object.freeze({
  LOADING: 'DP-LOAD',
  CUTTING: 'DP-CUT',
  EDGING: 'DP-EDGE',
  WASHING: 'DP-WASH',
  TEMPERING: 'DP-TEMPER',
  QUENCH: 'DP-QUENCH',
  UNLOADING: 'DP-UNLOAD',
  WAREHOUSE: 'DP-STORE',
});

// 厚度系数:基准 5mm 为 1.0,每加厚 1mm 增加 6% 节拍(钢化/切割对厚度最敏感,
// 这里用统一系数保持"可解释、可校准"——后续 DT-305 拟合只需替换本函数)。
export const THICKNESS_BASE_MM = 5;
export const THICKNESS_FACTOR_PER_MM = 0.06;

export function thicknessFactor(thickness) {
  const t = typeof thickness === 'number' && Number.isFinite(thickness) ? thickness : THICKNESS_BASE_MM;
  const extra = Math.max(0, t - THICKNESS_BASE_MM);
  return 1 + extra * THICKNESS_FACTOR_PER_MM;
}

// 换型时长(微秒):厚度切换需要重新标定压辊/风压,按厚度差线性给值。
// 与 DT-103 的 beginSetup 契约配套:返回正整数微秒,直接可下发。
export const SETUP_US_PER_MM = 60 * US_PER_SECOND;

export function setupDurationUs(fromThickness, toThickness) {
  const a = typeof fromThickness === 'number' && Number.isFinite(fromThickness) ? fromThickness : THICKNESS_BASE_MM;
  const b = typeof toThickness === 'number' && Number.isFinite(toThickness) ? toThickness : THICKNESS_BASE_MM;
  const delta = Math.abs(b - a);
  // 最小换型时长 1 分钟(即使厚度相同也要走一次确认流程),避免 0 时长被资源管理器拒收
  return Math.max(60 * US_PER_SECOND, Math.round(delta * SETUP_US_PER_MM));
}

// ---------- 中空/夹胶工艺分支(DT-111) ----------
//
// 背景:钢化线模型原先是一条**直线**(上片→…→入库),钢化后无分支。但真实深加工厂
// 钢化后按订单类型二选一:中空(两片 + 铝框合片打胶)或夹胶(合片 + 辊压 + 高压釜)。
// 旧 `SIM.transitions` 已声明 TEMPERING → [INSULATING, LAMINATING](src/config/simulation-config.js),
// 而 DES 里 `orderType` 只当标签用、`kitting` 只用来成组投料 —— 等于"分支只存在于配置里"。
//
// 本段把分支做成模型事实:
//   · 每台设备/缓冲可只属于某条支线(dedicatedTo),另一支线的片不得占用;
//   · 支线工位的时长 provider 是**中空/夹胶分支专用的**(DP-IG-* / DP-LAM-*),
//     主线工位(DP-CUT/DP-TEMPER…)的时长与顺序一个字都不改 —— 钢化段行为零扰动;
//   · 支线设备**不注册**到资源管理器(资源表不改),由 runner 在"进入支线工位"时
//     按片形态校验(防数据错配),支线阻塞由该站自身容量表达。
//
// 口径前提(与 src/config/simulation-config.js stageDuration 的 DEMO 压缩值一致,
// 见 docs/authenticity-params.md A2 行):
//   中空:立洗 → 铝框合片 → 打胶 → 下线。工位时长 6/8/10/3 s,合计 27 s;
//         orderType 为中空的片若**未成组**(无 kitId),合片站放行但记 IG_KIT_MISSING,
//         不计缺陷 —— 因为历史上存在单片成中空的演示路径,这里转成可观测告警。
//   夹胶:合片 → 真空辊压 → 高压釜 → 下线。工位时长 5/4/30/3 s,合计 42 s。
// 两支线都在 WAREHOUSE(入库)合并回主线,之后仍是旧八态 FINISHED。

// 支线键:与 SIM.orderTypes 的 id 逐字一致(中空 / 夹胶),不做缩写
export const BRANCH_KEYS = Object.freeze({ INSULATING: '中空', LAMINATING: '夹胶' });

// 支线声明。key 即 orderType 的中文名,决定"哪种订单走这条线"。
export const BRANCH_DEFINITIONS = Object.freeze({
  中空: Object.freeze({
    key: '中空',
    macroState: 'INSULATING',
    stations: Object.freeze([
      Object.freeze({ key: 'IG_WASH', name: '中空立洗', stationId: 'ST-IG-WASH', equipmentId: 'EQ-IG-WASH-01', bufferId: 'BUF-IG-WASH-IN', baseSeconds: 6 }),
      Object.freeze({ key: 'IG_PRESS', name: '铝框合片', stationId: 'ST-IG-PRESS', equipmentId: 'EQ-IG-PRESS-01', bufferId: 'BUF-IG-PRESS-IN', baseSeconds: 8 }),
      Object.freeze({ key: 'IG_SEAL', name: '自动打胶', stationId: 'ST-IG-SEAL', equipmentId: 'EQ-IG-SEAL-01', bufferId: 'BUF-IG-SEAL-IN', baseSeconds: 10 }),
    ]),
  }),
  夹胶: Object.freeze({
    key: '夹胶',
    macroState: 'LAMINATING',
    stations: Object.freeze([
      Object.freeze({ key: 'LAM_LAYUP', name: '夹胶合片', stationId: 'ST-LAM-LAYUP', equipmentId: 'EQ-LAM-LAYUP-01', bufferId: 'BUF-LAM-LAYUP-IN', baseSeconds: 5 }),
      Object.freeze({ key: 'LAM_ROLL', name: '真空辊压', stationId: 'ST-LAM-ROLL', equipmentId: 'EQ-LAM-ROLL-01', bufferId: 'BUF-LAM-ROLL-IN', baseSeconds: 4 }),
      Object.freeze({ key: 'LAM_AUTOCLAVE', name: '高压釜', stationId: 'ST-LAM-AC', equipmentId: 'EQ-LAM-AC-01', bufferId: 'BUF-LAM-AC-IN', baseSeconds: 30 }),
    ]),
  }),
});

// 分支工位的时长 provider ID:按支线 + 工位键拼,便于日志与门禁按前缀筛选
export function branchDurationProviderId(branchKey, stationKey) {
  return `DP-${stationKey.replace(/_/g, '-')}`;
}

// 工艺链展开:主线工位(钢化之前)+ 支线工位(每支线各一份)+ 合并工位(入库及之后)。
// 顺序即 opIndex 的含义,runner 的 pump 依次推进,因此"分支"表现为"片沿自己的链走"。
export const MERGE_FROM_STATION_KEY = 'WAREHOUSE';

// 把 STEEL_STATIONS 切成三段:前段(到钢化)、后段(从入库起)、以及被替代的中段
function splitStations() {  const mergeIndex = STEEL_STATIONS.findIndex((s) => s.key === MERGE_FROM_STATION_KEY);
  if (mergeIndex <= 0) {
    throw new Error('钢化线模型缺少合并工位(入库),无法展开工艺分支');
  }
  return {
    head: STEEL_STATIONS.slice(0, mergeIndex),
    tail: STEEL_STATIONS.slice(mergeIndex),
  };
}

// 支线出口缓冲:取本支线下一个工位的入口缓冲;已是最后一站则取合并段首站(入库)的入口缓冲。
// 单独成函数是为了让"链式衔接"只有一个事实源,不被两处手写字符串拼错。
function resolveBranchOutputBuffer(branchKey, station) {
  const stations = BRANCH_DEFINITIONS[branchKey].stations;
  const own = stations.findIndex((s) => s.key === station.key);
  if (own < 0) throw new Error(`支线 ${branchKey} 中找不到工位 ${station.key}`);
  if (own + 1 < stations.length) return stations[own + 1].bufferId;
  const mergeStation = STEEL_STATIONS.find((s) => s.key === MERGE_FROM_STATION_KEY);
  if (!mergeStation) throw new Error('钢化线模型缺少合并工位(入库)');
  return mergeStation.inputBufferId;
}

// 展开后的工艺链:head + (支线 A 工位…) + (支线 B 工位…) + tail
// 注意:head/tail 的元素是原 STEEL_STATIONS 里的同一对象(不改字面量),
// 支线工位是**新对象**,带 branchKey 字段,便于 runner 判定"此刻在哪条支线"。
export function expandStationChain() {
  const { head, tail } = splitStations();
  const branchStations = [];
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    const branch = BRANCH_DEFINITIONS[branchKey];
    for (const station of branch.stations) {
      branchStations.push(
        Object.freeze({
          key: station.key,
          name: station.name,
          stationId: station.stationId,
          operationId: `OP-${station.key.replace(/_/g, '-')}`,
          equipmentId: station.equipmentId,
          inputBufferId: station.bufferId,
          // 出口缓冲 = 下一站的入口缓冲(与主线一致:一站一入一出的链式结构)。
          // 支线最后一站(打胶/高压釜)的出口就是合并段(入库)的入口缓冲。
          outputBufferId: resolveBranchOutputBuffer(branchKey, station),
          macroState: branch.macroState,
          baseSeconds: station.baseSeconds,
          branchKey,
        }),
      );
    }
  }
  return Object.freeze([...head, ...branchStations, ...tail]);
}

// 把秒换算成整数微秒:统一在这里取整,保证全链路只有一个取整点
function toUs(seconds, scale) {
  const value = seconds * scale * US_PER_SECOND;
  return Math.max(1, Math.round(value));
}

// 校验工位数字段:任何返回非正数或非有限值的输入都退回基础时长(不静默产出 0)
function normalizePieceContext(piece) {
  const p = piece && typeof piece === 'object' ? piece : {};
  return {
    thickness: typeof p.thickness === 'number' && Number.isFinite(p.thickness) ? p.thickness : THICKNESS_BASE_MM,
    width: typeof p.width === 'number' && Number.isFinite(p.width) ? p.width : 1.8,
    height: typeof p.height === 'number' && Number.isFinite(p.height) ? p.height : 2.4,
    orderType: typeof p.orderType === 'string' ? p.orderType : '夹胶',
  };
}

// ---------- 规格(spec)构造 ----------

function buildSpec(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const capacityOverride = opts.capacities && typeof opts.capacities === 'object' ? opts.capacities : {};

  const bufferCapacity = (defaultCapacity, id) => {
    const override = capacityOverride[id];
    return typeof override === 'number' && Number.isFinite(override) && override > 0 ? Math.floor(override) : defaultCapacity;
  };
  const equipmentCapacity = (defaultCapacity, id) => {
    const override = capacityOverride[id];
    return typeof override === 'number' && Number.isFinite(override) && override > 0 ? Math.floor(override) : defaultCapacity;
  };

  // DT-111:规格里包含支线工位。顺序 = expandStationChain 的顺序(分支段夹在 head 与 tail 之间),
  // 这样 model.route 的 operationIds 顺序与 runner 的 opIndex 语义一致。
  const chain = expandStationChain();

  const stations = chain.map((station) =>
    Object.freeze({
      id: station.stationId,
      equipmentId: station.equipmentId,
      operationIds: Object.freeze([station.operationId]),
      inputBufferId: station.inputBufferId,
      outputBufferId: station.outputBufferId,
    }),
  );

  // 支线设备:主线设备声明表照旧,再补齐支线设备(每条支线 3 台,均为单件机台)
  const branchEquipment = [];
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    for (const station of BRANCH_DEFINITIONS[branchKey].stations) {
      branchEquipment.push(
        Object.freeze({
          id: station.equipmentId,
          name: station.name,
          kind: 'MACHINE',
          capacity: 1,
          setupPolicy: 'NONE',
          // dedicatedTo:该机台只服务此支线,runner 据此拒绝错配订单(中空片不得上夹胶线)
          dedicatedTo: branchKey,
        }),
      );
    }
  }
  const allEquipment = [...STEEL_EQUIPMENT, ...branchEquipment];

  const equipment = allEquipment.map((item) =>
    Object.freeze({
      id: item.id,
      devKey: item.id,
      kind: item.kind,
      capacity: equipmentCapacity(item.capacity, item.id),
      calendarId: item.calendarId === undefined ? null : item.calendarId,
      setupPolicy: item.setupPolicy,
      dedicatedTo: item.dedicatedTo === undefined ? null : item.dedicatedTo,
    }),
  );

  // 支线缓冲:每台支线设备前一个入口缓冲(容量 2),与主线缓冲同策略 FIFO
  const branchBuffers = [];
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    for (const station of BRANCH_DEFINITIONS[branchKey].stations) {
      branchBuffers.push(Object.freeze({ id: station.bufferId, name: `${station.name}前`, capacity: 2, macroState: BRANCH_DEFINITIONS[branchKey].macroState }));
    }
  }

  const buffers = [...STEEL_BUFFERS, ...branchBuffers].map((item) =>
    Object.freeze({
      id: item.id,
      capacity: bufferCapacity(item.capacity, item.id),
      policy: 'FIFO',
    }),
  );

  // 工序:一条工序 = 一台设备 + 一个入口缓冲 + 一个出口缓冲
  const operations = chain.map((station) =>
    Object.freeze({
      id: station.operationId,
      macroState: station.macroState,
      routeId: STEEL_ROUTE_ID,
      resourceIds: Object.freeze([station.equipmentId]),
      inputBufferId: station.inputBufferId,
      outputBufferId: station.outputBufferId,
      durationProvider:
        station.branchKey === undefined
          ? DURATION_PROVIDER_IDS[station.key]
          : branchDurationProviderId(station.branchKey, station.key),
      branchKey: station.branchKey === undefined ? null : station.branchKey,
    }),
  );

  const providers = Object.values(DURATION_PROVIDER_IDS).slice();
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    for (const station of BRANCH_DEFINITIONS[branchKey].stations) {
      providers.push(branchDurationProviderId(branchKey, station.key));
    }
  }

  return Object.freeze({
    modelVersion: STEEL_LINE_MODEL_VERSION,
    metadata: Object.freeze({ name: STEEL_LINE_NAME, units: 'm', upAxis: 'Y', coordinateSystem: 'factory-local' }),
    lines: Object.freeze([
      Object.freeze({
        id: STEEL_LINE_ID,
        name: STEEL_LINE_NAME,
        stationIds: Object.freeze(chain.map((s) => s.stationId)),
        routeIds: Object.freeze([STEEL_ROUTE_ID]),
      }),
    ]),
    stations: Object.freeze(stations),
    equipment: Object.freeze(equipment),
    buffers: Object.freeze(buffers),
    operations: Object.freeze(operations),
    routes: Object.freeze([Object.freeze({ id: STEEL_ROUTE_ID, operationIds: Object.freeze(chain.map((s) => s.operationId)) })]),
    calendars: STEEL_CALENDARS,
    durationProviders: Object.freeze(providers),
  });
}

// ---------- 建模主体 ----------

// createSteelLineModel(options) -> 只读的钢化线模型包
// options: { capacities?: { [entityId]: number }, durationScale?: number, rawStock?: number }
//   · capacities     覆盖某个设备/缓冲容量(压测、故障演练、瓶颈 what-if 用);
//   · durationScale  节拍整体缩放(默认 1;测试用小值把 85 秒压到毫秒级);
//   · rawStock       原片库存张数(默认 DEFAULT_RAW_STOCK)。
// 返回包内 model 是 model.js 的只读模型,其余字段是 DES 需要的"已解析视图",
// 避免 runner 反复做字符串拼接与 Map 查找。
export function createSteelLineModel(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const durationScale =
    typeof opts.durationScale === 'number' && Number.isFinite(opts.durationScale) && opts.durationScale > 0 ? opts.durationScale : 1;
  const rawStock =
    typeof opts.rawStock === 'number' && Number.isFinite(opts.rawStock) && opts.rawStock >= 0 ? Math.floor(opts.rawStock) : DEFAULT_RAW_STOCK;

  const spec = buildSpec(opts);
  const model = createFactoryModel(spec);

  // DT-111:展开后的工艺链(head + 支线 + tail)。runner 用 chain 判"片在哪条支线"
  const chain = expandStationChain();
  const operationCount = chain.length;
  const mergeStartIndex = chain.findIndex((s) => s.key === MERGE_FROM_STATION_KEY);
  const tailCount = operationCount - mergeStartIndex;

  // 支线区间:[branchStart, branchEnd)。片只有在自己的支线区间内才能上机
  const branchRanges = Object.create(null);
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    let start = -1;
    let end = -1;
    for (let i = 0; i < chain.length; i += 1) {
      if (chain[i].branchKey === branchKey) {
        if (start < 0) start = i;
        end = i + 1;
      }
    }
    branchRanges[branchKey] = Object.freeze({ start, end });
  }

  // 工位 -> 下标索引:runner 用下标比较"是否已过钢化",比字符串比较快也更直白
  const stationIndex = new Map();
  const operationIndex = new Map();
  chain.forEach((station, index) => {
    stationIndex.set(station.stationId, index);
    operationIndex.set(station.operationId, index);
  });

  const bufferById = new Map();
  STEEL_BUFFERS.forEach((buffer) => bufferById.set(buffer.id, buffer));
  // 支线缓冲的宏观态与工位一致(停在"打胶前"缓冲 = 中空态),供 runner 投影用
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    for (const station of BRANCH_DEFINITIONS[branchKey].stations) {
      bufferById.set(station.bufferId, { id: station.bufferId, name: `${station.name}前`, macroState: BRANCH_DEFINITIONS[branchKey].macroState });
    }
  }

  const equipmentById = new Map();
  STEEL_EQUIPMENT.forEach((equipment) => equipmentById.set(equipment.id, equipment));
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    for (const station of BRANCH_DEFINITIONS[branchKey].stations) {
      equipmentById.set(station.equipmentId, { id: station.equipmentId, name: station.name, setupPolicy: 'NONE', dedicatedTo: branchKey });
    }
  }

  // 容量以只读模型为准(规格里可能被非法值置空,此时退回声明值,绝不产出 0 容量)
  const resolvedCapacity = (entity, fallback) =>
    entity && typeof entity.capacity === 'number' && Number.isFinite(entity.capacity) && entity.capacity > 0 ? entity.capacity : fallback;

  // 资源规格:设备与缓冲统一注册到 DT-103 资源管理器(缓冲即资源的一种,02 文档 7.3)。
  // DT-111:支线设备/缓冲必须一并注册 —— 否则 runner 的 starve 统计与 buffer acquire
  // 会拿到 UNKNOWN_RESOURCE。支线设备容量 1(单件机台),缓冲容量 2。
  const branchEquipmentSpecs = [];
  const branchBufferSpecs = [];
  for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
    for (const station of BRANCH_DEFINITIONS[branchKey].stations) {
      branchEquipmentSpecs.push(
        Object.freeze({
          id: station.equipmentId,
          kind: 'MACHINE',
          capacity: resolvedCapacity(model.getEquipment(station.equipmentId), 1),
          calendarId: null,
          available: true,
        }),
      );
      branchBufferSpecs.push(
        Object.freeze({
          id: station.bufferId,
          kind: 'BUFFER',
          capacity: resolvedCapacity(model.getBuffer(station.bufferId), 2),
          calendarId: null,
          available: true,
        }),
      );
    }
  }

  const resourceSpecs = Object.freeze([
    ...STEEL_EQUIPMENT.map((item) =>
      Object.freeze({
        id: item.id,
        kind: item.kind,
        capacity: resolvedCapacity(model.getEquipment(item.id), item.capacity),
        calendarId: item.calendarId === undefined ? null : item.calendarId,
        available: true,
      }),
    ),
    ...STEEL_BUFFERS.map((item) =>
      Object.freeze({
        id: item.id,
        kind: 'BUFFER',
        capacity: resolvedCapacity(model.getBuffer(item.id), item.capacity),
        calendarId: null,
        available: true,
      }),
    ),
    ...branchEquipmentSpecs,
    ...branchBufferSpecs,
  ]);

  // 时长 provider:按工位键分派,返回整数微秒。
  // 纯函数:同一 (工序, 片参数) 必然同一时长,不依赖时间与随机。
  function durationUsOf(operationId, piece) {
    const index = operationIndex.get(operationId);
    if (index === undefined) {
      throw new Error(`钢化线模型没有工序 ${String(operationId)}`);
    }
    const station = chain[index];
    const ctx = normalizePieceContext(piece);
    const factor = thicknessFactor(ctx.thickness);
    // 只在最后一步取整:基础时长先统一到微秒,再乘厚度系数
    return Math.max(1, Math.round(toUs(station.baseSeconds, durationScale) * factor));
  }

  // 换型时长:工位键或设备 id 都能查(设备是换型载体)
  function setupDurationFor(equipmentId, fromThickness, toThickness) {
    const equipment = equipmentById.get(equipmentId);
    if (!equipment || equipment.setupPolicy !== 'EXPLICIT') return 0;
    return setupDurationUs(fromThickness, toThickness);
  }

  // 宏观态投影:工序 -> 旧八态;越界返回 null(调用方必须自行兜底,不臆造)
  function macroStateOfOperation(operationId) {
    const index = operationIndex.get(operationId);
    return index === undefined ? null : chain[index].macroState;
  }

  function macroStateOfBuffer(bufferId) {
    const buffer = bufferById.get(bufferId);
    return buffer ? buffer.macroState : null;
  }

  // 自检:宏观态必须落在旧八态白名单内,否则模型与 UI 投影会漂移
  function checkMacroStates() {
    const bad = [];
    chain.forEach((station) => {
      if (MACRO_STATES.indexOf(station.macroState) < 0) bad.push({ kind: 'station', id: station.stationId, macroState: station.macroState });
    });
    STEEL_BUFFERS.forEach((buffer) => {
      if (MACRO_STATES.indexOf(buffer.macroState) < 0) bad.push({ kind: 'buffer', id: buffer.id, macroState: buffer.macroState });
    });
    // 支线同样要落在旧八态白名单内(中空 / 夹胶)
    for (const branchKey of Object.keys(BRANCH_DEFINITIONS)) {
      const macroState = BRANCH_DEFINITIONS[branchKey].macroState;
      if (MACRO_STATES.indexOf(macroState) < 0) bad.push({ kind: 'branch', id: branchKey, macroState });
    }
    return Object.freeze(bad.map((item) => Object.freeze(item)));
  }

  return Object.freeze({
    modelVersion: STEEL_LINE_MODEL_VERSION,
    lineId: STEEL_LINE_ID,
    routeId: STEEL_ROUTE_ID,
    // 主线工位声明表(不含支线):既有消费方按"主线 8 站"遍历,语义不变
    stations: STEEL_STATIONS,
    // chain:完整工艺链 = 主线前段 + 支线 + 合并段;opIndex 口径以 chain 为准(DT-111)
    chain,
    branchRanges,
    mergeStartIndex,
    tailCount,
    branchKeys: Object.freeze(Object.keys(BRANCH_DEFINITIONS)),
    stationIds: Object.freeze(chain.map((s) => s.stationId)),
    operationIds: Object.freeze(chain.map((s) => s.operationId)),
    equipmentIds: Object.freeze(chain.map((s) => s.equipmentId)),
    bufferIds: Object.freeze([
      ...STEEL_BUFFERS.map((b) => b.id),
      ...Object.keys(BRANCH_DEFINITIONS).flatMap((k) => BRANCH_DEFINITIONS[k].stations.map((st) => st.bufferId)),
    ]),
    operationCount: chain.length,
    temperIndex: stationIndex.get('ST-TEMPER'),
    edgeIndex: stationIndex.get('ST-EDGE'),
    storeIndex: stationIndex.get('ST-STORE'),
    // 支线判定:给定 opIndex 返回所属支线键(不在支线区间内则为 null)
    branchAt: (opIndex) => {
      for (const branchKey of Object.keys(branchRanges)) {
        const range = branchRanges[branchKey];
        if (opIndex >= range.start && opIndex < range.end) return branchKey;
      }
      return null;
    },
    // 订单类型 -> 支线键;未知类型返回 null(fail-closed,不猜)
    branchOfOrderType: (orderType) => (Object.prototype.hasOwnProperty.call(BRANCH_DEFINITIONS, orderType) ? orderType : null),
    // 合并段之前的入口:按订单类型返回支线起点 opIndex;未知类型返回 -1
    enterBranch: (orderType) => {
      if (!Object.prototype.hasOwnProperty.call(BRANCH_DEFINITIONS, orderType)) return -1;
      return branchRanges[orderType].start;
    },
    bufferSpecs: STEEL_BUFFERS,
    resourceSpecs,
    calendars: STEEL_CALENDARS,
    rawStockCapacity: rawStock,
    durationScale,
    durationUsOf,
    setupDurationFor,
    macroStateOfOperation,
    macroStateOfBuffer,
    stationIndexOf: (stationId) => {
      const index = stationIndex.get(stationId);
      return index === undefined ? -1 : index;
    },
    operationIndexOf: (operationId) => {
      const index = operationIndex.get(operationId);
      return index === undefined ? -1 : index;
    },
    checkMacroStates,
    model,
    spec,
  });
}

export default createSteelLineModel;
