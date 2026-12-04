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
