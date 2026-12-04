// 数字孪生纯逻辑底座对外的唯一入口(DT-101/102/103)。
// 下游(process-engine / simulation / legacy-adapter)只从这里取符号,
// 不直接深层引用具体文件,方便后续替换实现。
// 本文件及其依赖全部为零 THREE、零 DOM 的纯逻辑模块,node 与浏览器通用。

export {
  FACTORY_MODEL_SCHEMA_VERSION,
  DEFAULT_MODEL_VERSION,
  MACRO_STATES,
  ENTITY_KINDS,
  BUFFER_POLICIES,
  RESOURCE_MODES,
  SETUP_POLICIES,
  EQUIPMENT_KINDS,
  createFactoryModel,
} from './model.js';

export { ISSUE_CODES, validateFactoryModel, formatIssues } from './model-validation.js';

export {
  DEFAULT_PRIORITY,
  QUEUE_ERRORS,
  assertUsTime,
  createEventQueue,
} from './event-queue.js';

export {
  FAILURE_REASONS,
  ACQUIRE_MODES,
  RESOURCE_ERRORS,
  isCalendarAvailable,
  isFailureReason,
  resourcesFromIds,
  createResourceManager,
} from './resources.js';

export {
  EVENT_SCHEMA_VERSION,
  DEFAULT_MAX_EVENTS,
  EVENT_QUANTITY_UNITS,
  DEFAULT_VOLATILE_FIELDS,
  EVENT_FIELDS,
  EVENT_LOG_ERRORS,
  canonicalJson,
  canonicalEvent,
  hashHex128,
  eventDigest,
  validateEvent,
  createEventLog,
  eventLogFromJSON,
} from './event-log.js';

// DT-106/107/108:钢化线语义模型 + 离散事件运行器
export {
  STEEL_LINE_MODEL_VERSION,
  STEEL_LINE_ID,
  STEEL_LINE_NAME,
  STEEL_ROUTE_ID,
  DEFAULT_RAW_STOCK,
  STEEL_STATIONS,
  STEEL_BUFFERS,
  STEEL_EQUIPMENT,
  STEEL_CALENDARS,
  DURATION_PROVIDER_IDS,
  THICKNESS_BASE_MM,
  THICKNESS_FACTOR_PER_MM,
  thicknessFactor,
  SETUP_US_PER_MM,
  setupDurationUs,
  createSteelLineModel,
} from './steel-line-model.js';

export {
  DES_STATUS,
  DES_PHASES,
  DES_REASONS,
  createDesRunner,
} from './des-runner.js';

// DT-109/110:旧视图适配器与影子对照
export {
  DIFF_CLASSES,
  BLOCKING_CLASSES,
  DIFF_CODES,
  STATE_NAMES,
  TIME_DRIFT_TOLERANCE_SECONDS,
  classOfCode,
  readDesSnapshot,
  readLegacy,
  toLegacyView,
  compareLegacy,
} from './legacy-adapter.js';

export { DEFAULT_MAX_SAMPLES, createShadowRunner } from './shadow.js';
