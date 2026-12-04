// 工厂语义模型(DT-101):把厂区规格(spec)编译成只读、可查询的语义模型,供离散事件仿真读取。
// 设计约束(见 02-语义内核与资源约束仿真详细设计 第 5 节):
//   ① 纯逻辑模块,零 THREE、零 DOM、零随机、零网络;node 冒烟可直接测;
//   ② ID 稳定:一律来自规格文本,不派生自数组下标,不使用随机 UUID;
//   ③ 对外只暴露查询函数,内部 Map 不导出,任何调用方都无法就地改动事实;
//   ④ 校验与建模分离:本模块只做"结构归一 + 索引",判定交给 model-validation.js。
//
// 模型两层路线:macroState(旧八态,给 UI 与兼容投影)、operation/route(真实工序,给 DES)。

export const FACTORY_MODEL_SCHEMA_VERSION = '1.0';
export const DEFAULT_MODEL_VERSION = 'factory-glass-v1';

// 旧八态:唯一合法的宏观状态集合,不允许在本模块新增或改名
export const MACRO_STATES = Object.freeze([
  'PENDING_CUT',
  'CUTTING',
  'EDGING',
  'WASHING',
  'TEMPERING',
  'INSULATING',
  'LAMINATING',
  'FINISHED',
]);

// 实体种类(小写为查询键,与规格里的数组名对应)
export const ENTITY_KINDS = Object.freeze(['line', 'equipment', 'buffer', 'operation', 'route', 'station', 'calendar']);

export const BUFFER_POLICIES = Object.freeze(['FIFO', 'LIFO', 'PRIORITY']);
export const RESOURCE_MODES = Object.freeze(['EXCLUSIVE', 'SHARED', 'BATCH']);
export const SETUP_POLICIES = Object.freeze(['NONE', 'EXPLICIT', 'AUTO']);
export const EQUIPMENT_KINDS = Object.freeze(['MACHINE', 'BATCH', 'BUFFER', 'TRANSPORT']);

// 规格数组名 -> 实体种类
const SPEC_FIELD = Object.freeze({
  line: 'lines',
  equipment: 'equipment',
  buffer: 'buffers',
  operation: 'operations',
  route: 'routes',
  station: 'stations',
  calendar: 'calendars',
});

// ---------- 归一工具(全部纯函数,不做副作用) ----------

// 深冻结:模型对外只读,冻结后调用方误写会抛 TypeError(严格模式)
function deepFreeze(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) deepFreeze(value[i]);
    return Object.freeze(value);
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i += 1) deepFreeze(value[keys[i]]);
    return Object.freeze(value);
  }
  return value;
}

// ID 归一:非空字符串才认为是有效 ID,其余一律 null(由校验器报 MISSING_ID),绝不臆造
function toId(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text === '' ? null : text;
}

// 文本归一:非字符串返回 null
function toText(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

// ID 数组归一:剔除空项,保持原顺序(顺序即工艺顺序,不可排序)
function toIdList(value) {
  if (!Array.isArray(value)) return Object.freeze([]);
  const out = [];
  for (let i = 0; i < value.length; i += 1) {
    const id = toId(value[i]);
    if (id !== null) out.push(id);
  }
  return Object.freeze(out);
}

// 容量归一:仅有限数字接受,其余 null(校验器据此报 INVALID_CAPACITY)
function toCapacity(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toShift(value) {
  const startUs = typeof value?.startUs === 'number' && Number.isFinite(value.startUs) ? value.startUs : null;
  const endUs = typeof value?.endUs === 'number' && Number.isFinite(value.endUs) ? value.endUs : null;
  return { startUs, endUs };
}

// ---------- 各实体归一(只保留契约字段,未知字段不落地,避免污染事实) ----------

function normalizeLine(raw) {
  return {
    id: toId(raw.id),
    name: toText(raw.name),
    stationIds: toIdList(raw.stationIds),
    routeIds: toIdList(raw.routeIds),
  };
}

function normalizeEquipment(raw) {
  return {
    id: toId(raw.id),
    devKey: toId(raw.devKey),
    kind: toText(raw.kind) || 'MACHINE',
    capacity: toCapacity(raw.capacity),
    calendarId: toId(raw.calendarId),
    setupPolicy: toText(raw.setupPolicy) || 'NONE',
  };
}

function normalizeBuffer(raw) {
  return {
    id: toId(raw.id),
    kind: 'BUFFER',
    capacity: toCapacity(raw.capacity),
    policy: toText(raw.policy) || 'FIFO',
  };
}

function normalizeOperation(raw) {
  return {
    id: toId(raw.id),
    macroState: toText(raw.macroState),
    routeId: toId(raw.routeId),
    resourceIds: toIdList(raw.resourceIds),
    inputBufferId: toId(raw.inputBufferId),
    outputBufferId: toId(raw.outputBufferId),
    durationProvider: toId(raw.durationProvider),
  };
}

function normalizeRoute(raw) {
  return {
    id: toId(raw.id),
    operationIds: toIdList(raw.operationIds),
  };
}

function normalizeStation(raw) {
  return {
    id: toId(raw.id),
    equipmentId: toId(raw.equipmentId),
    operationIds: toIdList(raw.operationIds),
    inputBufferId: toId(raw.inputBufferId),
    outputBufferId: toId(raw.outputBufferId),
  };
}

function normalizeCalendar(raw) {
  const shifts = Array.isArray(raw.shifts) ? raw.shifts.map(toShift) : [];
  const downtime = Array.isArray(raw.downtime) ? raw.downtime.map(toShift) : [];
  return {
    id: toId(raw.id),
    shifts: Object.freeze(shifts),
    downtime: Object.freeze(downtime),
  };
}

const NORMALIZERS = Object.freeze({
  line: normalizeLine,
  equipment: normalizeEquipment,
  buffer: normalizeBuffer,
  operation: normalizeOperation,
  route: normalizeRoute,
  station: normalizeStation,
  calendar: normalizeCalendar,
});

// 规格里的实体数组:接受数组,或 { id: {...} } 映射;其他形态视为空
function toRawList(input) {
  if (!Array.isArray(input)) {
    if (input && typeof input === 'object') {
      return Object.keys(input).map((key) => {
        const item = input[key];
        if (item && typeof item === 'object') return { id: key, ...item };
        return { id: key };
      });
    }
    return [];
  }
  return input.filter((item) => item && typeof item === 'object');
}

// ---------- 建模主体 ----------

// createFactoryModel(spec) -> 冻结的只读模型对象
// spec: { schemaVersion?, modelVersion?, metadata?, lines?, equipment?, buffers?, operations?, routes?,
//         stations?, calendars?, durationProviders? }
export function createFactoryModel(spec) {
  const source = spec && typeof spec === 'object' ? spec : {};

  // 每个种类:有序列表(规格顺序 = 事实顺序) + 首现索引(ID 重复时索引保留首次出现)
  const tables = Object.create(null);
  const duplicateSet = new Set();
  const idOwners = new Map(); // id -> 种类集合(跨种类重复也要报)

  for (let k = 0; k < ENTITY_KINDS.length; k += 1) {
    const kind = ENTITY_KINDS[k];
    const normalize = NORMALIZERS[kind];
    const rawList = toRawList(source[SPEC_FIELD[kind]]);
    const list = [];
    const index = new Map();
    for (let i = 0; i < rawList.length; i += 1) {
      const entity = deepFreeze(normalize(rawList[i]));
      list.push(entity);
      const id = entity.id;
      if (id === null) continue;
      if (index.has(id)) duplicateSet.add(id);
      else index.set(id, entity);
      const owners = idOwners.get(id) || new Set();
      if (owners.size > 0 && !owners.has(kind)) duplicateSet.add(id);
      owners.add(kind);
      idOwners.set(id, owners);
    }
    tables[kind] = { list: Object.freeze(list), index };
  }

  const metadata = deepFreeze({
    name: toText(source?.metadata?.name) || '工厂',
    units: toText(source?.metadata?.units) || 'm',
    upAxis: toText(source?.metadata?.upAxis) || 'Y',
    coordinateSystem: toText(source?.metadata?.coordinateSystem) || 'factory-local',
  });

  const durationProviders = Object.freeze(
    Array.isArray(source.durationProviders)
      ? source.durationProviders.map(toId).filter((id) => id !== null)
      : [],
  );

  // 内部只读访问器:越界种类直接返回空表,不抛异常(查询 API 必须对缺失宽容)
  function tableOf(kind) {
    return tables[kind] || { list: Object.freeze([]), index: new Map() };
  }

  function list(kind) {
    return tableOf(kind).list;
  }

  function get(kind, id) {
    const key = toId(id);
    if (key === null) return null;
    return tableOf(kind).index.get(key) || null;
  }

  function has(kind, id) {
    return get(kind, id) !== null;
  }

  // 路线顺序:取 operation 声明的 routeId,再在该 route 上定位前驱/后继
  function routeOfOperation(operationId) {
    const operation = get('operation', operationId);
    if (!operation || operation.routeId === null) return null;
    return get('route', operation.routeId);
  }

  function operationsOfRoute(routeId) {
    const route = get('route', routeId);
    if (!route) return Object.freeze([]);
    const out = [];
    for (let i = 0; i < route.operationIds.length; i += 1) {
      const operation = get('operation', route.operationIds[i]);
      if (operation) out.push(operation);
    }
    return Object.freeze(out);
  }

  // 后继工序:同一条 route 上紧邻的下一个工序;末尾或无路线返回 null
  function nextOperation(operationId) {
    const operation = get('operation', operationId);
    if (!operation) return null;
    const route = routeOfOperation(operationId);
    if (!route) return null;
    const at = route.operationIds.indexOf(operation.id);
    if (at < 0 || at >= route.operationIds.length - 1) return null;
    return get('operation', route.operationIds[at + 1]);
  }

  // 前驱工序:与 nextOperation 对称,供阻塞/回退判定使用
  function previousOperation(operationId) {
    const operation = get('operation', operationId);
    if (!operation) return null;
    const route = routeOfOperation(operationId);
    if (!route) return null;
    const at = route.operationIds.indexOf(operation.id);
    if (at <= 0) return null;
    return get('operation', route.operationIds[at - 1]);
  }

  // 工序占用的资源实体(设备/缓冲),按声明顺序返回已存在的部分
  function resourcesOfOperation(operationId) {
    const operation = get('operation', operationId);
    if (!operation) return Object.freeze([]);
    const out = [];
    for (let i = 0; i < operation.resourceIds.length; i += 1) {
      const id = operation.resourceIds[i];
      const entity = get('equipment', id) || get('buffer', id);
      if (entity) out.push(entity);
    }
    return Object.freeze(out);
  }

  function duplicateIds() {
    return Object.freeze([...duplicateSet].sort());
  }

  function counts() {
    const out = Object.create(null);
    for (let k = 0; k < ENTITY_KINDS.length; k += 1) {
      const kind = ENTITY_KINDS[k];
      out[kind] = tables[kind].list.length;
    }
    return Object.freeze(out);
  }

  // 导出纯 JSON 视图:深度拷贝,写它不会影响模型事实
  function toJSON() {
    const doc = {
      schemaVersion: model.schemaVersion,
      modelVersion: model.modelVersion,
      metadata: { ...metadata },
    };
    for (let k = 0; k < ENTITY_KINDS.length; k += 1) {
      const kind = ENTITY_KINDS[k];
      const items = tables[kind].list;
      doc[SPEC_FIELD[kind]] = items.map((item) => JSON.parse(JSON.stringify(item)));
    }
    if (durationProviders.length > 0) doc.durationProviders = [...durationProviders];
    return doc;
  }

  const model = deepFreeze({
    schemaVersion: FACTORY_MODEL_SCHEMA_VERSION,
    modelVersion: toText(source.modelVersion) || DEFAULT_MODEL_VERSION,
    metadata,
    durationProviders,
    // 通用查询
    list,
    get,
    has,
    counts,
    duplicateIds,
    toJSON,
    // 便捷查询(按种类)
    getLine: (id) => get('line', id),
    getEquipment: (id) => get('equipment', id),
    getBuffer: (id) => get('buffer', id),
    getOperation: (id) => get('operation', id),
    getRoute: (id) => get('route', id),
    getStation: (id) => get('station', id),
    getCalendar: (id) => get('calendar', id),
    listLines: () => list('line'),
    listEquipment: () => list('equipment'),
    listBuffers: () => list('buffer'),
    listOperations: () => list('operation'),
    listRoutes: () => list('route'),
    // 关系查询
    routeOfOperation,
    operationsOfRoute,
    nextOperation,
    previousOperation,
    resourcesOfOperation,
  });

  return model;
}
