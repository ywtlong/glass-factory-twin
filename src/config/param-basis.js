// IMP-02/IMP-03 设备参数口径三档纯逻辑
// 作用：回答"这个参数从哪来"——演示压缩值（DEMO）、厂商样本推算（VENDOR）、现场实测（MEASURED），
// 并把"请求了某一档但拿不到数据"这件事变成可判定的降级结果 + 可直接渲染的中文披露文案。
// 设计依据：docs/2026-12-04-设备参数溯源驱动的孪生迭代改进计划.md 第 4 节（IMP-02/IMP-03）、
// 第 3.2 节三条铁律、第 10 节验收标准（口径可切换 / 不伪造 / 单文件回退）。
//
// 与 src/twin/data-source-label.js 的分工（两者正交，务必分清）：
//   · 本模块的 basis 描述"这个数从哪来"（来源口径：演示 / 厂商样本 / 实测）；
//   · data-source-label.js 的 SOURCE_LEVELS 描述"这个数有多可信"（DEMO/FITTED/MEASURED/LIVE 等级）。
//   同一个数可以既"来自厂商样本"（basis=VENDOR）又有自己的可信度（对应 FITTED 级）。
//   因此**不把 VENDOR 塞进 SOURCE_LEVELS 的 rank 序**（那会篡改"可信度"的语义），
//   只提供一份显式映射 basisToSourceLevelMap：
//     DEMO → DEMO，VENDOR → FITTED，MEASURED → MEASURED。
//   VENDOR 是厂商样本推算，属拟合性质但不是现场拟合，所以映射到 FITTED 但**不等于** FITTED。
//
// 三条铁律（fail-closed）：
//   1. 请求 MEASURED 但现场实测数据集为空时，必须返回 available=false 并给出披露文案，
//      绝不允许回退到 VENDOR/DEMO 之后仍然显示"实测"。
//   2. 任何一次降级都必须产生 degradation（机器码 + 中文原因），并汇总进 disclosure。
//   3. DEMO 一律不得对外展示（与 data-source-label.js 第 3 条一致）。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟读取（不调 Date.now）、不读写文件、不发网络请求。

export const PARAM_BASIS_SCHEMA_VERSION = '1.0';

// 三档口径的唯一定义源。rank 只表达"证据强度"的先后，不参与可信度计算，
// 也不与 SOURCE_LEVELS 的 rank 混用（两套 rank 语义不同，禁止互相比较）。
export const PARAM_BASES = Object.freeze([
  Object.freeze({
    id: 'DEMO',
    label: '演示口径',
    badge: '演示',
    tone: 'risk',
    rank: 0,
    description: '程序生成或人工填写的演示压缩值，为保留可视节奏而设定，不代表任何厂商或现场工况。',
    conversionNote: '无换算基数，直接取演示配置值（如钢化段 85 s）。',
    // 演示值不得对外展示，这条与 data-source-label 的 DEMO 规则一致。
    externalSafe: false,
  }),
  Object.freeze({
    id: 'VENDOR',
    label: '厂商样本口径',
    badge: '厂商样本',
    tone: 'warn',
    rank: 1,
    description: '由厂商公开样本参数按显式换算基数推算，属拟合性质，不是现场拟合，更不是实测值。',
    conversionNote: '必须随值一起给出换算基数（如 22 炉/h、白玻 5mm、65% 装载、kVA×0.8 功率因数）。',
    externalSafe: true,
  }),
  Object.freeze({
    id: 'MEASURED',
    label: '现场实测口径',
    badge: '实测',
    tone: 'ok',
    rank: 2,
    description: '现场 MES/PLC 导出或人工计时得到的实测值，带采集时间与样本量。',
    conversionNote: '不做换算，直接使用实测值；现场实测数据集当前为空。',
    externalSafe: true,
  }),
]);

export const PARAM_BASIS_IDS = Object.freeze(PARAM_BASES.map((item) => item.id));

// 默认口径：DEMO。理由见改进计划 3.2 铁律二——不覆盖演示值，保护视觉节奏。
export const DEFAULT_PARAM_BASIS = 'DEMO';

const BASIS_BY_ID = new Map(PARAM_BASES.map((item) => [item.id, item]));

// 现场实测数据集：**当前为空**。这不是占位符，而是事实——现场节拍/功率/良率需通过
// MES/PLC 导出、现场计时、电表读数采集，公开资料不能替代（见数据集 README 第 8 节）。
// 任何调用方都不得向本数组塞入推测值：一旦有数据，必须带采集时间与样本量才能进档。
export const MEASURED_DATASET = Object.freeze([]);

export const MEASURED_DATASET_STATUS = Object.freeze({
  collected: false,
  sampleCount: 0,
  reason: '现场实测数据尚未采集',
  note: '现场实测值须来自 MES/PLC 导出、现场计时或电表读数，不得由厂商样本推算冒充。',
});

// 降级原因的机器码，供界面与报告引用（中文文案不许当作判据）。
export const BASIS_DEGRADATION_CODES = Object.freeze({
  BASIS_UNKNOWN: 'BASIS_UNKNOWN',
  MEASURED_EMPTY: 'MEASURED_EMPTY',
  VENDOR_UNAVAILABLE: 'VENDOR_UNAVAILABLE',
  DEMO_FALLBACK: 'DEMO_FALLBACK',
});

// 口径 → 数据来源等级的显式映射。VENDOR 映射到 FITTED：厂商样本推算属拟合性质，
// 但不是现场拟合，所以只能说"拟合级可信"，不能说"就是拟合数据"。
export const basisToSourceLevelMap = Object.freeze({
  DEMO: 'DEMO',
  VENDOR: 'FITTED',
  MEASURED: 'MEASURED',
});

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// 规范化口径标识：大小写与空白不敏感；无法识别返回 null（由调用方 fail-closed 到 DEMO）。
export const normalizeBasisId = (basis) => {
  if (typeof basis !== 'string') return null;
  const upper = basis.trim().toUpperCase();
  return BASIS_BY_ID.has(upper) ? upper : null;
};

// 判定"实测数据是否可用"。接受三种写法：
//   undefined/null        → 用 MEASURED_DATASET_STATUS（当前不可用）
//   true / 正整数          → 视为可用
//   {collected, sampleCount} → 两项都要成立
const measuredUsable = (measured) => {
  if (measured === undefined || measured === null) return false;
  if (measured === true) return true;
  if (typeof measured === 'number') return Number.isFinite(measured) && measured > 0;
  if (isPlainObject(measured)) {
    const count = Number(measured.sampleCount);
    const collected = measured.collected === true || (Number.isFinite(count) && count > 0);
    return collected && (!Number.isFinite(count) || count > 0);
  }
  return false;
};

// 可用性归一化。默认认为 DEMO 与 VENDOR 可用（演示配置与厂商快照都在仓库里），
// MEASURED 不可用（数据集为空）——默认值就走 fail-closed，不靠调用方记得传参。
const normalizeAvailability = (availability) => {
  if (!isPlainObject(availability)) {
    return { demo: true, vendor: true, measured: MEASURED_DATASET_STATUS };
  }
  return {
    demo: availability.demo !== false,
    vendor: availability.vendor !== false,
    measured: availability.measured === undefined ? MEASURED_DATASET_STATUS : availability.measured,
  };
};

// 单档可用性探针：返回 {basis, available, reason}，供 UI 直接问"这档现在能用吗"。
// 请求 MEASURED 且数据集为空时，固定返回
//   {basis:'MEASURED', available:false, reason:'现场实测数据尚未采集'}
export function basisAvailability(basis, availability = {}) {
  const requested = normalizeBasisId(basis);
  const avail = normalizeAvailability(availability);
  if (requested === null) {
    return {
      basis: DEFAULT_PARAM_BASIS,
      requested: null,
      available: avail.demo,
      reason: avail.demo ? null : '演示配置未注册，无法提供该口径',
    };
  }
  if (requested === 'DEMO') {
    return {
      basis: 'DEMO',
      requested,
      available: avail.demo,
      reason: avail.demo ? null : '演示配置未注册，无法提供该口径',
    };
  }
  if (requested === 'VENDOR') {
    return {
      basis: 'VENDOR',
      requested,
      available: avail.vendor,
      reason: avail.vendor ? null : '厂商参数快照缺失，无法推算厂商样本口径',
    };
  }
  const usable = measuredUsable(avail.measured);
  const status = isPlainObject(avail.measured) ? avail.measured : MEASURED_DATASET_STATUS;
  return {
    basis: 'MEASURED',
    requested,
    available: usable,
    reason: usable ? null : (status.reason || '现场实测数据尚未采集'),
    sampleCount: usable && Number.isFinite(Number(status.sampleCount)) ? Number(status.sampleCount) : 0,
  };
}

// 主入口：请求某档口径，返回"实际生效的档位 + 是否降级 + 披露文案"。
// 降级链：MEASURED 不可用 → VENDOR；VENDOR 也不可用 → DEMO。
export function resolveBasis(requested, availability = {}) {
  const avail = normalizeAvailability(availability);
  const degradation = [];
  let requestedId = normalizeBasisId(requested);

  // 未指定：按默认档（DEMO）处理，不算降级。
  if (requested === undefined || requested === null || (typeof requested === 'string' && requested.trim() === '')) {
    requestedId = DEFAULT_PARAM_BASIS;
  } else if (requestedId === null) {
    // fail-closed：口径不可识别时按演示口径处理，并强制披露。
    degradation.push({
      code: BASIS_DEGRADATION_CODES.BASIS_UNKNOWN,
      message: `口径标识 ${JSON.stringify(typeof requested === 'string' ? requested : null)} 无法识别，按演示口径处理`,
    });
    requestedId = DEFAULT_PARAM_BASIS;
  }

  let effectiveId = requestedId;

  if (requestedId === 'MEASURED' && !basisAvailability('MEASURED', avail).available) {
    // 铁律一：实测不可得时必须显式降级，且降级结果不许继续自称实测。
    degradation.push({
      code: BASIS_DEGRADATION_CODES.MEASURED_EMPTY,
      message: '现场实测数据尚未采集',
    });
    if (basisAvailability('VENDOR', avail).available) {
      effectiveId = 'VENDOR';
    } else {
      effectiveId = 'DEMO';
      degradation.push({
        code: BASIS_DEGRADATION_CODES.VENDOR_UNAVAILABLE,
        message: '厂商参数快照缺失，无法退回厂商样本口径',
      });
      degradation.push({
        code: BASIS_DEGRADATION_CODES.DEMO_FALLBACK,
        message: '已回落到演示口径',
      });
    }
  } else if (requestedId === 'VENDOR' && !basisAvailability('VENDOR', avail).available) {
    effectiveId = 'DEMO';
    degradation.push({
      code: BASIS_DEGRADATION_CODES.VENDOR_UNAVAILABLE,
      message: '厂商参数快照缺失，无法推算厂商样本口径',
    });
    degradation.push({
      code: BASIS_DEGRADATION_CODES.DEMO_FALLBACK,
      message: '已回落到演示口径',
    });
  }

  const level = BASIS_BY_ID.get(effectiveId) || BASIS_BY_ID.get(DEFAULT_PARAM_BASIS);
  const requestedLevel = BASIS_BY_ID.get(requestedId) || level;
  const degraded = effectiveId !== requestedId;

  // 披露文案：直接给可渲染的一句话，避免界面自己拼措辞造成口径不一致。
  const discloseParts = [`当前参数口径：${level.label}（${level.badge}）`];
  if (degraded) {
    discloseParts.push(`请求口径为${requestedLevel.label}，已降级为${level.label}`);
  }
  if (degradation.length > 0) {
    discloseParts.push(degradation.map((item) => item.message).join('；'));
  }
  if (effectiveId === 'VENDOR') {
    discloseParts.push('厂商样本推算值，非现场实测，须同时给出换算基数');
  }
  if (effectiveId === 'DEMO') {
    discloseParts.push('演示值，不得对外展示或作为对外结论依据');
  }

  const externalAllowed = level.externalSafe === true;
  return {
    schemaVersion: PARAM_BASIS_SCHEMA_VERSION,
    requested: requestedId,
    basis: effectiveId,
    available: basisAvailability(effectiveId, avail).available,
    label: level.label,
    badge: level.badge,
    tone: externalAllowed ? level.tone : (level.tone === 'ok' ? 'warn' : 'risk'),
    description: level.description,
    conversionNote: level.conversionNote,
    degraded,
    fallbackFrom: degraded ? requestedId : null,
    degradation,
    degradationReasons: degradation.map((item) => item.code),
    disclosure: discloseParts.join('，'),
    requiresDisclosure: degraded || degradation.length > 0 || effectiveId === 'DEMO' || effectiveId === 'VENDOR',
    // 数据来源等级映射：只做映射，不改 SOURCE_LEVELS 的语义。
    sourceLevel: basisToSourceLevelMap[effectiveId] || 'DEMO',
    sourceLevelNote: effectiveId === 'VENDOR'
      ? 'VENDOR 映射到 FITTED：厂商样本推算属拟合性质，但不等于现场拟合'
      : null,
    external: {
      allowed: externalAllowed,
      reason: externalAllowed
        ? '该口径可用于对外展示，但必须同时标注口径与换算基数'
        : (effectiveId === 'DEMO'
          ? '演示值不得对外展示'
          : '该口径当前不可用，不得对外展示'),
    },
  };
}

// 口径中文标签 / 徽标。无法识别返回 null，让界面自己走兜底，而不是显示一个假标签。
export const basisLabel = (basis) => {
  const id = normalizeBasisId(basis);
  return id === null ? null : BASIS_BY_ID.get(id).label;
};

export const basisBadge = (basis) => {
  const id = normalizeBasisId(basis);
  return id === null ? null : BASIS_BY_ID.get(id).badge;
};

export const describeBasis = (basis) => {
  const id = normalizeBasisId(basis);
  return id === null ? null : BASIS_BY_ID.get(id).description;
};

// 口径 → 数据来源等级 id（不返回等级元数据，元数据在 data-source-label.js）。
export const basisToSourceLevel = (basis) => {
  const id = normalizeBasisId(basis);
  if (id === null) return null;
  return basisToSourceLevelMap[id] || null;
};
