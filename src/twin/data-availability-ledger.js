// DT-301 数据可用性调研台账(唯一事实源)
// ---------------------------------------------------------------------------
// 依据 docs/digital-twin-leapfrog/06-WBS与验收矩阵.md §5 的 DT-301 验收句:
//   「字段、样本、来源、缺口清单」四项齐备。
// 依据 04-离线校准与效果验证详细设计 第 2 章(数据边界)、§4.3(最小补采字段)、
//   §6.4(样本不足须报告"无法验证")、第 16 章(无法验证项如实报告)。
//
// 本模块回答的问题不是"给数据打分",而是：
//   现场到底有哪些数据能用来标定/回放我们的钢化线孪生?缺的是哪一块?补采要先补哪个字段?
//
// 三条铁律(与 param-basis.js 同口径,fail-closed):
//   1. 台账只记**已确证的事实**。没采集到的,一律 `collected:false` + `reason`,不得塞推测值。
//   2. 样本量为 0 时 `verdict` 的 level 只能是 NONE / INSUFFICIENT,**绝不允许**因为
//      "没有发现错误"而返回 SUFFICIENT(纪律 D:空集合不得默认通过)。
//   3. 覆盖率的**分母是这条数据源要求的全部资源**(数据源自身声明的 `covers`),
//      不是"台账里恰好登记了的资源";否则漏登记一条资源反而让覆盖率变好看。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO / 零时钟读取(不调 Date.now),可由 node 直接单测。
// ---------------------------------------------------------------------------

export const LEDGER_SCHEMA_VERSION = '1.0';

// 数据源类型。决定"它能不能用于标定"以及"披露时必须怎么写"。
export const SOURCE_KINDS = Object.freeze({
  MES_EXPORT: 'MES_EXPORT', // MES/ERP 导出的工单、过站、报工流水
  PLC_LOG: 'PLC_LOG', // PLC/HMI 趋势与报警日志
  MANUAL_TIMING: 'MANUAL_TIMING', // 人工秒表计时(按工位按班次)
  MANUAL_INSPECTION: 'MANUAL_INSPECTION', // 质检记录/报废单
  ENERGY_METER: 'ENERGY_METER', // 电表/气表读数
  VENDOR_SAMPLE: 'VENDOR_SAMPLE', // 厂商公开样本(非现场数据,**不得**用于现场标定)
  DERIVED_REPOSITORY: 'DERIVED_REPOSITORY', // 仓库内既有派生数据(演示/快照/常量表)
});

export const SOURCE_KIND_LABELS = Object.freeze({
  MES_EXPORT: 'MES 导出',
  PLC_LOG: 'PLC 日志',
  MANUAL_TIMING: '人工计时',
  MANUAL_INSPECTION: '质检记录',
  ENERGY_METER: '电表读数',
  VENDOR_SAMPLE: '厂商样本',
  DERIVED_REPOSITORY: '仓库既有数据',
});

// 只有前五类是**现场数据**,才可用于 MEASURED 口径。
// VENDOR_SAMPLE 与 DERIVED_REPOSITORY 不得支撑任何"实测"结论 —— 这是纪律 C 的延伸。
export const FIELD_DATA_KINDS = Object.freeze(Object.keys(SOURCE_KINDS).filter((k) => k !== 'VENDOR_SAMPLE' && k !== 'DERIVED_REPOSITORY'));

// 采集状态。区分"没数据"与"有数据但不合规(缺采集时间/缺样本量)"。
export const COLLECTION_STATES = Object.freeze({
  COLLECTED: 'COLLECTED', // 已采集且带采集时间与样本量
  PARTIAL: 'PARTIAL', // 有数据但缺关键元信息(采集时间/覆盖资源不全)
  NEVER: 'NEVER', // 从未采集
  UNREACHABLE: 'UNREACHABLE', // 采集受阻(无导出权限/接口不通),原因必须写明
});

// 台账必须是**声明的 + 冻结的**。ts 字段是"这次登记的时刻",由调用方显式给出,
// 本模块不读时钟(纯逻辑可复现),也绝不自己编一个看起来像真的时间。
const SOURCES = [
  Object.freeze({
    id: 'SRC-MES-STATION-LOG',
    name: 'MES 过站流水',
    kind: SOURCE_KINDS.MES_EXPORT,
    state: COLLECTION_STATES.NEVER,
    collected: false,
    reason: '现场 MES 未开放导出权限,采集接口与字段口径均未确认',
    // 这条数据源理论上覆盖钢化线全部 14 道工序 + 2 条支线
    covers: 'STEEL_LINE_ALL_OPERATIONS',
    fields: Object.freeze([
      'workOrderId', 'pieceId', 'operationId', 'equipmentId',
      'arriveAtIso', 'departAtIso', 'shiftId', 'operatorId',
      'thicknessMm', 'widthMm', 'heightMm', 'orderType',
    ]),
    requiredFields: Object.freeze(['pieceId', 'operationId', 'equipmentId', 'arriveAtIso', 'departAtIso']),
    sampleCount: 0,
    spanHours: 0,
    // 能支撑哪些校准任务。空 = 不能支撑任何任务(绝不默认"能用")
    supports: Object.freeze(['DT-305', 'DT-306', 'DT-308']),
    note: '这是唯一能同时喂饱节拍拟合与回放的数据源;缺它则 DT-305 只能在演示值上自证。',
  }),
  Object.freeze({
    id: 'SRC-PLC-TEMPER-CURVE',
    name: '钢化炉 PLC 温度/风压曲线',
    kind: SOURCE_KINDS.PLC_LOG,
    state: COLLECTION_STATES.NEVER,
    collected: false,
    reason: '炉体 PLC 历史库保留周期未知,未确认可导出的时间跨度',
    covers: 'EQ-TEMPER-01',
    fields: Object.freeze(['atIso', 'zoneTempTopC', 'zoneTempBottomC', 'quenchPressureKpa', 'recipeId', 'batchId']),
    requiredFields: Object.freeze(['atIso', 'zoneTempTopC', 'batchId']),
    sampleCount: 0,
    spanHours: 0,
    supports: Object.freeze(['DT-305', 'DT-308']),
    note: '回放"节拍"只需过站流水;但回放"炉温曲线"必须有它,否则温度曲线只能继续用演示值。',
  }),
  Object.freeze({
    id: 'SRC-MANUAL-STATION-TIMING',
    name: '工位人工秒表计时',
    kind: SOURCE_KINDS.MANUAL_TIMING,
    state: COLLECTION_STATES.NEVER,
    collected: false,
    reason: '需现场配合,尚未安排计时班次',
    covers: 'MANUAL_STATIONS',
    fields: Object.freeze(['equipmentId', 'operationId', 'startAtIso', 'endAtIso', 'shiftId', 'operatorId', 'pieceCount']),
    requiredFields: Object.freeze(['equipmentId', 'operationId', 'startAtIso', 'endAtIso', 'pieceCount']),
    sampleCount: 0,
    spanHours: 0,
    // 人工计时的作用是"在 MES 不到位时至少能标定节拍",不能支撑逐片回放
    supports: Object.freeze(['DT-305']),
    note: 'MES 缺位时的最小替代方案,但只能标定节拍均值,无法支撑片级回放。',
  }),
  Object.freeze({
    id: 'SRC-QC-DEFECT-LOG',
    name: '质检与报废记录',
    kind: SOURCE_KINDS.MANUAL_INSPECTION,
    state: COLLECTION_STATES.NEVER,
    collected: false,
    reason: '质检台账为纸质/表格离散记录,未结构化,缺片级关联键',
    covers: 'EQ-TEMPER-01,EQ-QUENCH-01,EQ-STORE-01',
    fields: Object.freeze(['inspectAtIso', 'pieceId', 'defectCode', 'disposition', 'inspectorId']),
    requiredFields: Object.freeze(['inspectAtIso', 'pieceId', 'defectCode']),
    sampleCount: 0,
    spanHours: 0,
    supports: Object.freeze(['DT-306']),
    note: '良率误差报告(DT-308)绕不开它;没有它,良率只能标 DEMO 并显式披露。',
  }),
  Object.freeze({
    id: 'SRC-ENERGY-METER',
    name: '电表/气表读数',
    kind: SOURCE_KINDS.ENERGY_METER,
    state: COLLECTION_STATES.NEVER,
    collected: false,
    reason: '仅有月度电费账单,无分设备/分工序计量',
    covers: 'EQ-TEMPER-01,EQ-QUENCH-01,EQ-LAM-AC-01',
    fields: Object.freeze(['atIso', 'equipmentId', 'activeEnergyKwh', 'reactiveEnergyKvarh']),
    requiredFields: Object.freeze(['atIso', 'equipmentId', 'activeEnergyKwh']),
    sampleCount: 0,
    spanHours: 0,
    supports: Object.freeze([]),
    note: '分设备计量缺失 ⇒ 能耗只能继续按厂商功率推算,不得声称实测。',
  }),
  Object.freeze({
    id: 'SRC-VENDOR-DATASET',
    name: '厂商公开样本数据集',
    kind: SOURCE_KINDS.VENDOR_SAMPLE,
    state: COLLECTION_STATES.COLLECTED,
    collected: true,
    reason: null,
    covers: 'STEEL_LINE_ALL_OPERATIONS',
    fields: Object.freeze(['vendorName', 'modelName', 'capacityNote', 'throughputPerHour', 'ratedPowerKva']),
    requiredFields: Object.freeze(['vendorName', 'throughputPerHour']),
    // 厂商样本是"已整理的既有资产",不是现场采集;这里记的是条目数,不是"样本量"
    sampleCount: 30,
    spanHours: 0,
    supports: Object.freeze(['DT-307']),
    note: '仅可支撑 VENDOR 口径参数推算;按纪律 C,厂商"炉/小时"前提不同不可横比。',
  }),
  Object.freeze({
    id: 'SRC-REPO-DEMO-CONFIG',
    name: '仓库演示参数配置',
    kind: SOURCE_KINDS.DERIVED_REPOSITORY,
    state: COLLECTION_STATES.COLLECTED,
    collected: true,
    reason: null,
    covers: 'STEEL_LINE_ALL_OPERATIONS',
    fields: Object.freeze(['equipmentId', 'operationId', 'durationUs', 'durationScale']),
    requiredFields: Object.freeze(['equipmentId', 'operationId', 'durationUs']),
    sampleCount: 14,
    spanHours: 0,
    supports: Object.freeze(['DT-308']),
    note: '这是当前产品实际在用的节拍来源;它能"跑起来",但不构成任何真实度证据。',
  }),
];

export const LEDGER = Object.freeze(SOURCES.map((s) => Object.freeze({ ...s, fields: Object.freeze([...s.fields]), requiredFields: Object.freeze([...s.requiredFields]), supports: Object.freeze([...s.supports]) })));

// 按 WBS 顺序列出所有需要数据支撑的任务。台账必须逐项回答"能不能做"。
// 顺序即依赖序(DT-305 → DT-306 → DT-307 → DT-308)。
export const TASK_REQUIREMENTS = Object.freeze([
  Object.freeze({ taskId: 'DT-305', name: '工序时长拟合', needsSupportFrom: Object.freeze(['DT-305']) }),
  Object.freeze({ taskId: 'DT-306', name: '留出集评估', needsSupportFrom: Object.freeze(['DT-306']) }),
  Object.freeze({ taskId: 'DT-307', name: '参数发布与版本', needsSupportFrom: Object.freeze(['DT-307']) }),
  Object.freeze({ taskId: 'DT-308', name: '钢化线回放', needsSupportFrom: Object.freeze(['DT-308']) }),
]);

// 缺口等级。NONE 表示"完全没有现场数据",这是当前真实状态。
export const GAP_LEVELS = Object.freeze(['NONE', 'INSUFFICIENT', 'PARTIAL', 'SUFFICIENT']);

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// 一条数据源的"字段齐备度":requiredFields 全部声明 + 非空。
// 注意:声明了字段 ≠ 采集到了数据。字段清单是"这条来源按设计应该长什么样",
// 所以缺字段是**调研缺口**(设计与现场对不上),不是采集缺口。
export function auditFields(source) {
  const gaps = [];
  if (!isPlainObject(source)) return Object.freeze({ ok: false, declared: 0, required: 0, missing: Object.freeze([]), gaps: Object.freeze([{ code: 'SOURCE_INVALID', detail: '数据源不是对象' }]) });
  const fields = Array.isArray(source.fields) ? source.fields.filter(isNonEmptyString) : [];
  const required = Array.isArray(source.requiredFields) ? source.requiredFields.filter(isNonEmptyString) : [];
  if (fields.length === 0) gaps.push({ code: 'FIELDS_NOT_DECLARED', detail: '未声明任何字段,无法判断能从这条来源取到什么' });
  if (required.length === 0) gaps.push({ code: 'REQUIRED_NOT_DECLARED', detail: '未声明必填字段,等于没有采集口径' });
  const missing = required.filter((f) => fields.indexOf(f) < 0);
  for (const f of missing) gaps.push({ code: 'FIELD_MISSING', detail: `必填字段 ${f} 不在字段清单内` });
  // 必填字段倒挂:声明了必填却一个可选字段都没写,说明调研还没做到位
  if (required.length > 0 && fields.length === required.length && required.every((f) => fields.indexOf(f) >= 0)) {
    gaps.push({ code: 'NO_OPTIONAL_FIELDS', detail: '只声明了必填字段,未调研可选字段(采集成本会低估)' });
  }
  return Object.freeze({
    ok: gaps.length === 0,
    declared: fields.length,
    required: required.length,
    missing: Object.freeze(missing),
    gaps: Object.freeze(gaps.map((g) => Object.freeze(g))),
  });
}

// 一条数据源的采集状态判定。**这里是最容易静默放过缺陷的地方**:
// 只要写 collected:true 就能"看起来有数据",所以必须交叉验证 state / reason / sampleCount。
export function auditSource(source) {
  const gaps = [];
  if (!isPlainObject(source)) {
    return Object.freeze({ id: null, ok: false, usable: false, state: null, sampleCount: 0, fieldAudit: auditFields(null), gaps: Object.freeze([Object.freeze({ code: 'SOURCE_INVALID', detail: '数据源不是对象' })]) });
  }
  const id = isNonEmptyString(source.id) ? source.id : null;
  if (id === null) gaps.push({ code: 'SOURCE_ID_MISSING', detail: '数据源缺 id,无法被引用' });
  const state = typeof source.state === 'string' && Object.prototype.hasOwnProperty.call(COLLECTION_STATES, source.state) ? source.state : null;
  if (state === null) gaps.push({ code: 'STATE_UNKNOWN', detail: `采集状态 ${String(source.state)} 不在枚举内` });
  if (!isNonEmptyString(source.reason) && state !== COLLECTION_STATES.COLLECTED) {
    gaps.push({ code: 'REASON_MISSING', detail: '非已采集状态必须写明原因,否则缺口无法追踪' });
  }
  const sampleCount = Number.isFinite(source.sampleCount) ? source.sampleCount : 0;
  if (state === COLLECTION_STATES.COLLECTED && !(sampleCount > 0)) {
    gaps.push({ code: 'COLLECTED_BUT_EMPTY', detail: '声称已采集但样本量为 0(或未填),按未采集处理' });
  }
  if (state === COLLECTION_STATES.COLLECTED && Number.isFinite(source.spanHours) === false) {
    gaps.push({ code: 'SPAN_NOT_DECLARED', detail: '已采集数据源必须给出时间跨度,否则无法判断能否跨班回放' });
  }
  const fieldAudit = auditFields(source);
  for (const g of fieldAudit.gaps) gaps.push(g);
  if (!Array.isArray(source.supports) || source.supports.length === 0) {
    gaps.push({ code: 'SUPPORTS_EMPTY', detail: '未声明可支撑任务;空集合不得默认"什么都能支撑"' });
  }
  // usable 的判定比 gaps 更严:必须是已采集 + 样本 > 0 + 没有 COLLECTED_BUT_EMPTY。
  const usable = state === COLLECTION_STATES.COLLECTED && sampleCount > 0 && !gaps.some((g) => g.code === 'COLLECTED_BUT_EMPTY');
  return Object.freeze({
    id,
    kind: source.kind || null,
    name: source.name || id,
    state,
    ok: gaps.length === 0,
    usable,
    isFieldData: FIELD_DATA_KINDS.indexOf(source.kind) >= 0,
    sampleCount,
    spanHours: Number.isFinite(source.spanHours) ? source.spanHours : 0,
    fieldAudit,
    gaps: Object.freeze(gaps.map((g) => Object.freeze(g))),
  });
}

// 覆盖率的分母来源:数据源自己声明的 covers。**不得**用"台账里登记了几条"当分母。
// STEEL_LINE_ALL_OPERATIONS 展开为钢化线真实 14 道工序的资源集,**顺序必须与
// factory-twin/steel-line-model 的 chain 逐位一致**(STORE 是合并段最后一站,不是第 8 站)。
// 顺序在这里有意义:下游按工序序输出缺口,顺序错会让"下一个要补哪站"指错地方。
// 该一致性由 scripts/test-data-availability.mjs ① 段逐位断言(不是靠注释保证)。
export const ALL_OPERATION_RESOURCES = Object.freeze([
  'EQ-LOADER-01', 'EQ-CUT-01', 'EQ-EDGE-01', 'EQ-WASH-01',
  'EQ-TEMPER-01', 'EQ-QUENCH-01', 'EQ-UNLOAD-01',
  'EQ-IG-WASH-01', 'EQ-IG-PRESS-01', 'EQ-IG-SEAL-01',
  'EQ-LAM-LAYUP-01', 'EQ-LAM-ROLL-01', 'EQ-LAM-AC-01',
  'EQ-STORE-01',
]);

// 人工计时覆盖的工位:契约是"主线 7 站 + 入库"共 8 个(支线 6 台机台不含在内,
// 理由是支线机台多数与主线共用人手,单独计时没有意义)。
export const MANUAL_STATION_RESOURCES = Object.freeze([
  'EQ-LOADER-01', 'EQ-CUT-01', 'EQ-EDGE-01', 'EQ-WASH-01',
  'EQ-TEMPER-01', 'EQ-QUENCH-01', 'EQ-UNLOAD-01', 'EQ-STORE-01',
]);

const COVERAGE_EXPANSION = Object.freeze({
  STEEL_LINE_ALL_OPERATIONS: ALL_OPERATION_RESOURCES,
  MANUAL_STATIONS: MANUAL_STATION_RESOURCES,
});

// 把 covers 字段展开成资源 id 数组。未知符号 **抛错**(纪律 A:不得静默返回空数组)。
export function expandCoverage(covers) {
  if (covers === undefined || covers === null) {
    throw new TypeError('expandCoverage: 缺少 covers 声明');
  }
  if (Array.isArray(covers)) {
    const ids = covers.filter(isNonEmptyString);
    if (ids.length === 0) throw new TypeError('expandCoverage: 覆盖资源数组为空');
    return Object.freeze(ids);
  }
  if (typeof covers !== 'string' || covers.trim().length === 0) {
    throw new TypeError(`expandCoverage: covers 类型非法 ${typeof covers}`);
  }
  const key = covers.trim();
  if (has(COVERAGE_EXPANSION, key)) return COVERAGE_EXPANSION[key];
  // 也允许直接写逗号分隔的资源 id 列表
  const ids = key.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
  const unknown = ids.filter((id) => ALL_OPERATION_RESOURCES.indexOf(id) < 0 && MANUAL_STATION_RESOURCES.indexOf(id) < 0);
  if (ids.length === 0 || unknown.length > 0) {
    throw new Error(`expandCoverage: 无法识别的覆盖符号 ${key}(未知资源 ${unknown.join('/') || '无'})`);
  }
  return Object.freeze(ids);
}

// 现场数据覆盖了哪些工序:把所有"可用且属现场数据"的来源覆盖集求并。
// 返回的 total 是全工序集大小,covered 是去重后的并集。
export function fieldCoverage(ledger = LEDGER) {
  const covered = new Set();
  const byResource = new Map();
  let fieldSourceCount = 0;
  for (const src of ledger) {
    const audit = auditSource(src);
    if (!audit.isFieldData || !audit.usable) continue;
    fieldSourceCount += 1;
    const ids = expandCoverage(src.covers);
    for (const id of ids) {
      covered.add(id);
      const list = byResource.get(id) || [];
      list.push(src.id);
      byResource.set(id, list);
    }
  }
  const total = ALL_OPERATION_RESOURCES.length;
  const coveredIds = ALL_OPERATION_RESOURCES.filter((id) => covered.has(id));
  const missing = ALL_OPERATION_RESOURCES.filter((id) => !covered.has(id));
  return Object.freeze({
    total,
    coveredCount: coveredIds.length,
    coverage: total > 0 ? Math.round((coveredIds.length / total) * 10000) / 10000 : 0,
    coveredIds: Object.freeze(coveredIds),
    missingIds: Object.freeze(missing),
    fieldSourceCount,
    byResource: Object.freeze(Object.fromEntries([...byResource].map(([k, v]) => [k, Object.freeze([...v])]))),
  });
}

// 逐任务的"能不能做"。判据:**至少一条可用且属现场数据的来源**声明支持它。
// 只有厂商样本/仓库演示数据支持 ⇒ 判 canDo=false 且给出 mustDisclose(纪律 C/D)。
export function auditTaskReadiness(ledger = LEDGER) {
  const audits = ledger.map((s) => ({ src: s, audit: auditSource(s) }));
  const rows = [];
  for (const req of TASK_REQUIREMENTS) {
    const fieldBackers = [];
    const weakBackers = [];
    for (const { src, audit } of audits) {
      if (!Array.isArray(src.supports) || src.supports.indexOf(req.taskId) < 0) continue;
      if (audit.usable && audit.isFieldData) fieldBackers.push(src.id);
      else weakBackers.push({ id: src.id, kind: src.kind, state: audit.state, usable: audit.usable });
    }
    const canDo = fieldBackers.length > 0;
    rows.push(Object.freeze({
      taskId: req.taskId,
      name: req.name,
      canDo,
      fieldBackers: Object.freeze(fieldBackers),
      weakBackers: Object.freeze(weakBackers.map((w) => Object.freeze(w))),
      // 只有弱支撑时 Disclosure 必须写明"用的是厂商/演示数据,不是实测"
      mustDisclose: !canDo,
      disclosure: canDo
        ? `可基于现场数据执行(来源 ${fieldBackers.join('、')})`
        : `现场数据缺失,只能以${weakBackers.length > 0 ? '厂商样本/演示值' : '演示值'}执行,结论不得表述为实测`,
    }));
  }
  return Object.freeze({ rows: Object.freeze(rows), readyCount: rows.filter((r) => r.canDo).length, total: rows.length });
}

// 缺口清单:按"先补哪个"排序(补一条能解锁最多任务者优先)。
// 排序口径公开可复核:解锁任务数降序 → 数据源 id 升序(稳定排序,不随机)。
export function gapList(ledger = LEDGER) {
  const readiness = auditTaskReadiness(ledger);
  const blocked = new Map();
  for (const row of readiness.rows) {
    if (row.canDo) continue;
    for (const w of row.weakBackers) {
      const entry = blocked.get(w.id) || [];
      if (w.state !== COLLECTION_STATES.COLLECTED || !w.usable) entry.push(row.taskId);
      blocked.set(w.id, entry);
    }
  }
  const gaps = [];
  for (const src of ledger) {
    const audit = auditSource(src);
    if (audit.usable) continue;
    const unlocks = (blocked.get(src.id) || []).slice().sort();
    gaps.push(Object.freeze({
      sourceId: src.id,
      name: src.name,
      kind: src.kind,
      state: audit.state,
      reason: src.reason || null,
      unlockCount: unlocks.length,
      unlocks: Object.freeze(unlocks),
      // 补采要先补哪个字段:取第一个必填字段(调研还没确认的),没有则取第一个字段
      firstField: (audit.fieldAudit.missing[0] || (Array.isArray(src.requiredFields) && src.requiredFields[0]) || (Array.isArray(src.fields) && src.fields[0]) || null),
      // 需要多少样本:沿用 availability.js 的默认门槛(20 条 / 0.9 覆盖 / 4 小时)
      neededSamples: 20,
      neededSpanHours: 4,
    }));
  }
  gaps.sort((a, b) => (b.unlockCount - a.unlockCount) || (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0));
  return Object.freeze(gaps);
}

// 总判定。这是 DT-301 的"验收句自证"入口:
// SUFFICIENT 需要 ①全工序覆盖 ②每个待办任务都可做 ③没有未采集的现场来源。
// 三条都成立才算通过 —— 当前真实状态是 NONE(现场来源 0 条可用)。
export function auditLedger(ledger = LEDGER) {
  if (!Array.isArray(ledger) || ledger.length === 0) {
    return Object.freeze({
      level: 'NONE',
      ok: false,
      codes: Object.freeze(['LEDGER_EMPTY']),
      disclosure: '数据台账为空,不能据此声称任何数据可用性',
      coverage: null,
      readiness: null,
      gaps: Object.freeze([]),
    });
  }
  const coverage = fieldCoverage(ledger);
  const readiness = auditTaskReadiness(ledger);
  const gaps = gapList(ledger);
  const codes = [];
  if (coverage.fieldSourceCount === 0) codes.push('NO_FIELD_SOURCE');
  if (coverage.coverage === 0) codes.push('COVERAGE_ZERO');
  if (coverage.coverage > 0 && coverage.coverage < 1) codes.push('COVERAGE_PARTIAL');
  if (readiness.readyCount < readiness.total) codes.push('TASK_NOT_READY');
  if (gaps.length > 0) codes.push('GAPS_OPEN');
  let level;
  if (coverage.fieldSourceCount === 0) level = 'NONE';
  else if (coverage.coverage < 1 || readiness.readyCount === 0) level = 'INSUFFICIENT';
  else if (readiness.readyCount < readiness.total || gaps.length > 0) level = 'PARTIAL';
  else level = 'SUFFICIENT';
  const ok = level === 'SUFFICIENT';
  const disclosure = ok
    ? '现场数据覆盖全部工序且各任务均有现场数据支撑'
    : `现场数据尚不足以支撑校准:覆盖 ${Math.round(coverage.coverage * 100)}%(${coverage.coveredCount}/${coverage.total} 工序),待办任务可执行 ${readiness.readyCount}/${readiness.total},未闭合缺口 ${gaps.length} 条`;
  return Object.freeze({ level, ok, codes: Object.freeze(codes), disclosure, coverage, readiness, gaps });
}

export default auditLedger;
