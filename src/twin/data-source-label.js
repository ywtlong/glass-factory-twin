// DT-405 数据来源标识纯逻辑
// 作用：把"这条数据到底是实测、拟合、实时还是演示"变成机器可判定的等级 + 中文标签 + 置信度，
// 并回答两个合规问题：界面上必须披露什么、这份数据能不能对外展示。
// 设计依据：docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 3 节（数据分层）、
// 第 8.4 节（"真实数据回退演示但界面未提示"属于不得评可发布真实度的硬约束）、
// docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-405（实测/演示可辨认，辨认率 100%）。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟读取（不调 Date.now），不读写文件、不发网络请求。
//
// 分级口径（由弱到强）：
//   DEMO     演示数据，人拍的或程序生成的示例值，不来自任何现场记录；
//   FITTED   拟合数据，来自现场历史样本的参数拟合值，能代表"典型工况"但不是当期实测；
//   MEASURED 实测数据，来自现场记录/导出，有采集时间与样本量；
//   LIVE     实时数据，来自在线通道且未超时。
// 三条不可妥协的规则：
//   1. 无法识别来源时一律按 DEMO 处理（fail-closed），宁可低估也不冒充实测。
//   2. LIVE 超时后必须降级并披露，不得继续挂着"实时"标签。
//   3. DEMO 永远不允许对外展示；任何降级都必须产生 disclosure 文案。

export const SOURCE_LABEL_SCHEMA_VERSION = '1.0';

// 等级元数据。rank 只用于比较强弱，baseConfidence 是"该等级在质量未知时的默认可信度"。
// DEMO 的 0.05 不是"几乎可信"，而是"只比零多一点"，确保加权后不会盖过实测。
export const SOURCE_LEVELS = Object.freeze([
  Object.freeze({
    id: 'DEMO',
    rank: 0,
    label: '演示数据',
    badge: '演示',
    baseConfidence: 0.05,
    tone: 'risk',
    description: '程序生成或人工填写的示例数据，不代表现场工况。',
  }),
  Object.freeze({
    id: 'FITTED',
    rank: 1,
    label: '拟合数据',
    badge: '拟合',
    baseConfidence: 0.55,
    tone: 'warn',
    description: '由现场历史样本拟合得到的参数，代表典型工况，不是当期实测值。',
  }),
  Object.freeze({
    id: 'MEASURED',
    rank: 2,
    label: '实测数据',
    badge: '实测',
    baseConfidence: 0.75,
    tone: 'ok',
    description: '来自现场记录或系统导出的样本，带采集时间与样本量。',
  }),
  Object.freeze({
    id: 'LIVE',
    rank: 3,
    label: '实时数据',
    badge: '实时',
    baseConfidence: 0.9,
    tone: 'ok',
    description: '来自在线通道并处于有效期内的数据。',
  }),
]);

export const SOURCE_MODE_IDS = Object.freeze(SOURCE_LEVELS.map((item) => item.id));

const LEVEL_BY_ID = new Map(SOURCE_LEVELS.map((item) => [item.id, item]));

// LIVE 超时后的降级目标。降到 FITTED 而不是 MEASURED：超时说明"当期没有可信采样"，
// 只能退回历史拟合口径；继续标实测会把过期数据说成新测量，正是 8.4 禁止的情形。
export const LIVE_STALE_FALLBACK = 'FITTED';

// 对外展示（给客户/管理层/外部评审）的最低置信度。低于此值只允许内部参考。
export const MIN_EXTERNAL_CONFIDENCE = 0.4;

// 判定"超时"的默认有效期。可由调用方按数据通道覆盖。
export const DEFAULT_STALE_TTL_SEC = 300;

// 质量因子权重：样本量 0.4、覆盖度 0.3、精度 0.3；缺项时按已有项重新归一，
// 全缺时给中性 0.5——既不奖励"没交质量报告"，也不把它当成零分。
const QUALITY_WEIGHTS = Object.freeze({ sample: 0.4, coverage: 0.3, accuracy: 0.3 });
const NEUTRAL_QUALITY_FACTOR = 0.5;

// 样本量达到该值即认为"样本充足"，不做对数缩放，避免 1 万条样本把因子推到失真。
const SAMPLE_SUFFICIENT = 30;

// 降级/异常原因的机器码，供界面与报告引用，避免中文文案被用作判据。
export const DEGRADATION_CODES = Object.freeze({
  MODE_UNKNOWN: 'MODE_UNKNOWN',
  LIVE_STALE: 'LIVE_STALE',
  MEASURED_STALE: 'MEASURED_STALE',
  QUALITY_MISSING: 'QUALITY_MISSING',
  QUALITY_POOR: 'QUALITY_POOR',
});

export class SourceLabelError extends Error {
  constructor(code, message, path = null) {
    super(message);
    this.name = 'SourceLabelError';
    this.code = code;
    this.path = path;
  }
}

const fail = (code, message, path = null) => {
  throw new SourceLabelError(code, message, path);
};

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const round = (value, digits = 3) => {
  if (!Number.isFinite(value)) return null;
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

// stale 支持三种写法：布尔、{ageSec, ttlSec}、省略。省略按"未超时"处理，
// 但会记一条提示，让"没填时效"这件事可见而不是被默认成新鲜。
function resolveStale(stale, defaultTtl) {
  if (stale === undefined || stale === null) {
    return { stale: false, ageSec: null, ttlSec: defaultTtl, declared: false };
  }
  if (typeof stale === 'boolean') {
    return { stale, ageSec: null, ttlSec: defaultTtl, declared: true };
  }
  if (!isPlainObject(stale)) {
    fail('SOURCE_LABEL_INPUT_INVALID', 'stale 必须是布尔值或 {ageSec, ttlSec} 对象', 'stale');
  }
  const ttlSec = stale.ttlSec === undefined
    ? defaultTtl
    : Number(stale.ttlSec);
  if (!Number.isFinite(ttlSec) || ttlSec <= 0) {
    fail('SOURCE_LABEL_INPUT_INVALID', `ttlSec 必须是正数，实际为 ${String(stale.ttlSec)}`, 'stale.ttlSec');
  }
  if (stale.ageSec === undefined || stale.ageSec === null) {
    if (typeof stale.expired === 'boolean') {
      return { stale: stale.expired, ageSec: null, ttlSec, declared: true };
    }
    return { stale: false, ageSec: null, ttlSec, declared: false };
  }
  const ageSec = Number(stale.ageSec);
  if (!Number.isFinite(ageSec) || ageSec < 0) {
    fail('SOURCE_LABEL_INPUT_INVALID', `ageSec 必须是非负数，实际为 ${String(stale.ageSec)}`, 'stale.ageSec');
  }
  return { stale: ageSec > ttlSec, ageSec, ttlSec, declared: true };
}

const readUnit = (value, label) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    fail('SOURCE_LABEL_INPUT_INVALID', `${label} 必须是有限数，实际为 ${String(value)}`, `quality.${label}`);
  }
  return parsed;
};

// 质量因子：0..1。三个分量各自归一后加权，缺项不计入分母。
function computeQualityFactor(quality) {
  if (quality === undefined || quality === null) {
    return { factor: NEUTRAL_QUALITY_FACTOR, components: null, missing: true };
  }
  if (!isPlainObject(quality)) {
    fail('SOURCE_LABEL_INPUT_INVALID', 'quality 必须是对象', 'quality');
  }
  const components = {};
  let weightSum = 0;
  let acc = 0;

  if (quality.sampleSize !== undefined) {
    const sampleSize = readUnit(quality.sampleSize, 'sampleSize');
    if (sampleSize < 0) {
      fail('SOURCE_LABEL_INPUT_INVALID', 'sampleSize 不得为负数', 'quality.sampleSize');
    }
    components.sample = clamp01(sampleSize / SAMPLE_SUFFICIENT);
    weightSum += QUALITY_WEIGHTS.sample;
    acc += QUALITY_WEIGHTS.sample * components.sample;
  }
  if (quality.coverage !== undefined) {
    const coverage = readUnit(quality.coverage, 'coverage');
    if (coverage < 0 || coverage > 1) {
      fail('SOURCE_LABEL_INPUT_INVALID', `coverage 必须落在 0..1，实际为 ${coverage}`, 'quality.coverage');
    }
    components.coverage = coverage;
    weightSum += QUALITY_WEIGHTS.coverage;
    acc += QUALITY_WEIGHTS.coverage * coverage;
  }
  if (quality.wape !== undefined) {
    const wape = readUnit(quality.wape, 'wape');
    if (wape < 0) {
      fail('SOURCE_LABEL_INPUT_INVALID', 'wape 不得为负数', 'quality.wape');
    }
    // WAPE 是相对误差，0.3 及以上视为"没有精度可言"，映射到 0。
    components.accuracy = clamp01(1 - wape / 0.3);
    weightSum += QUALITY_WEIGHTS.accuracy;
    acc += QUALITY_WEIGHTS.accuracy * components.accuracy;
  }

  if (weightSum === 0) {
    return { factor: NEUTRAL_QUALITY_FACTOR, components: null, missing: true };
  }
  return { factor: acc / weightSum, components, missing: false };
}

const confidenceTier = (confidence) => {
  if (!Number.isFinite(confidence)) return '未知';
  if (confidence >= 0.75) return '高';
  if (confidence >= 0.5) return '中';
  if (confidence >= MIN_EXTERNAL_CONFIDENCE) return '低';
  return '不可用';
};

// 主入口。
// 参数：
//   sourceMode  DEMO / FITTED / MEASURED / LIVE（大小写与空白不敏感）
//   stale       true / false / {ageSec, ttlSec} / {expired}
//   quality     {sampleSize, coverage, wape}，可缺省
//   staleTtlSec 覆盖默认有效期（可选）
export function labelDataSource(input = {}) {
  if (!isPlainObject(input)) {
    fail('SOURCE_LABEL_INPUT_INVALID', 'labelDataSource 需要对象参数');
  }
  const defaultTtl = input.staleTtlSec === undefined
    ? DEFAULT_STALE_TTL_SEC
    : Number(input.staleTtlSec);
  if (!Number.isFinite(defaultTtl) || defaultTtl <= 0) {
    fail('SOURCE_LABEL_INPUT_INVALID', `staleTtlSec 必须是正数，实际为 ${String(input.staleTtlSec)}`, 'staleTtlSec');
  }

  const degradation = [];
  const rawMode = input.sourceMode;
  let mode = null;
  if (typeof rawMode === 'string' && rawMode.trim() !== '') {
    const upper = rawMode.trim().toUpperCase();
    if (LEVEL_BY_ID.has(upper)) mode = upper;
  }
  if (mode === null) {
    // fail-closed：来源不可识别时按演示数据处理，并强制披露。
    mode = 'DEMO';
    degradation.push({
      code: DEGRADATION_CODES.MODE_UNKNOWN,
      message: `来源标识 ${JSON.stringify(rawMode === undefined ? null : rawMode)} 无法识别，按演示数据处理`,
    });
  }

  const staleInfo = resolveStale(input.stale, defaultTtl);
  const quality = computeQualityFactor(input.quality);
  if (quality.missing && mode !== 'DEMO') {
    degradation.push({
      code: DEGRADATION_CODES.QUALITY_MISSING,
      message: '未提供样本量/覆盖度/精度，可信度按中性值折算',
    });
  }

  let level = LEVEL_BY_ID.get(mode);
  let effectiveId = mode;
  let confidencePenalty = 1;

  // LIVE 超时：降级到 FITTED 并披露。这是 8.4 硬约束的直接实现。
  if (mode === 'LIVE' && staleInfo.stale) {
    effectiveId = LIVE_STALE_FALLBACK;
    level = LEVEL_BY_ID.get(LIVE_STALE_FALLBACK);
    degradation.push({
      code: DEGRADATION_CODES.LIVE_STALE,
      message: staleInfo.ageSec === null
        ? '实时数据已超时，降级为拟合口径'
        : `实时数据已 ${Math.round(staleInfo.ageSec)} 秒未更新（有效期 ${staleInfo.ttlSec} 秒），降级为拟合口径`,
    });
  } else if (mode === 'MEASURED' && staleInfo.stale) {
    // 历史实测本来就不是当期值，超时只打折不降级，但必须提示采集时间。
    confidencePenalty = 0.85;
    degradation.push({
      code: DEGRADATION_CODES.MEASURED_STALE,
      message: '实测样本采集时间较早，仅代表当时工况',
    });
  }

  const confidence = round(clamp01(level.baseConfidence * quality.factor * confidencePenalty), 3);
  if (confidence < MIN_EXTERNAL_CONFIDENCE && mode !== 'DEMO') {
    degradation.push({
      code: DEGRADATION_CODES.QUALITY_POOR,
      message: `综合可信度 ${confidence} 低于对外展示下限 ${MIN_EXTERNAL_CONFIDENCE}，仅限内部参考`,
    });
  }

  // 对外展示判定：DEMO 一律禁止；其余要求置信度过线，且 LIVE 不得处于超时状态。
  let externalAllowed = true;
  let externalReason = '可用于对外展示，需在图表角标注明数据来源等级';
  if (effectiveId === 'DEMO') {
    externalAllowed = false;
    externalReason = '演示数据不得对外展示，也不得作为对外结论的依据';
  } else if (confidence < MIN_EXTERNAL_CONFIDENCE) {
    externalAllowed = false;
    externalReason = `综合可信度低于 ${MIN_EXTERNAL_CONFIDENCE}，不建议对外展示`;
  } else if (mode === 'LIVE' && staleInfo.stale) {
    externalAllowed = false;
    externalReason = '实时数据已超时，不得以"实时"口径对外展示，如需对外请改用拟合口径并注明';
  }

  // 披露文案：无论等级如何都给出可直接渲染的一句话，避免界面自己拼措辞导致口径不一致。
  // ⚠️ 「（由 X 降级）」**不得**在这里 push —— 那一句只对"降级"成立，对"回退"不成立。
  // M2 2026-12-07 R5：原实现此处先按 `effectiveId !== mode` push（未知来源回退到 DEMO 时
  // effectiveId 与 mode 都是 DEMO 所以不触发，但异常兜底路径绕过了这一层，
  // 面板上出现「来源不可识别（由 DEMO 降级）」——两句互斥的话并排）。
  // 现在统一由下面的 isFallback 分支决定说哪一句，两处只留一处。
  const discloseParts = [`数据来源：${level.label}`];
  // DT-405：区分"降级"与"回退"。同一句"（由 X 降级）"会掩盖两者：
  //   · 降级 LIVE→FITTED = 数据过期，来源本身没错，只是当期不可信；
  //   · 回退 任何→DEMO = 来源都认不出来（fail-closed），比过期严重一层。
  // 客户看到"由演示数据降级"会当成系统故障；看到"来源标识不可识别"才知道是数据管道没接好。
  // 混用文案等于把两类问题说成同一类。
  const isFallback = degradation.some((item) => item.code === DEGRADATION_CODES.MODE_UNKNOWN);
  if (isFallback) {
    discloseParts.push('（来源标识不可识别，已按演示数据回退）');
  } else if (effectiveId !== mode) {
    discloseParts.push(`（由 ${LEVEL_BY_ID.get(mode).label} 降级）`);
  }
  if (staleInfo.ageSec !== null) {
    discloseParts.push(`采集时间距今 ${Math.round(staleInfo.ageSec)} 秒`);
  }
  if (quality.components && quality.components.sample !== undefined) {
    discloseParts.push(`样本量充足度 ${Math.round(quality.components.sample * 100)}%`);
  }
  if (input.demoCompressionFactor !== undefined) {
    // 演示压缩系数一旦给出就必须披露，否则等于隐瞒时间尺度（04 文档 8.4）。
    const factor = Number(input.demoCompressionFactor);
    if (!Number.isFinite(factor) || factor <= 0) {
      fail('SOURCE_LABEL_INPUT_INVALID', 'demoCompressionFactor 必须是正数', 'demoCompressionFactor');
    }
    discloseParts.push(`演示时间已压缩 ${factor}x，非真实工时`);
  }
  if (degradation.length > 0) {
    discloseParts.push(degradation.map((item) => item.message).join('；'));
  }

  return {
    schemaVersion: SOURCE_LABEL_SCHEMA_VERSION,
    mode,
    level: effectiveId,
    rank: level.rank,
    label: level.label,
    badge: level.badge,
    description: level.description,
    confidence,
    confidencePct: round(confidence * 100, 1),
    confidenceTier: confidenceTier(confidence),
    qualityFactor: round(quality.factor, 3),
    qualityComponents: quality.components,
    stale: staleInfo.stale,
    staleDeclared: staleInfo.declared,
    ageSec: staleInfo.ageSec === null ? null : round(staleInfo.ageSec, 0),
    ttlSec: staleInfo.ttlSec,
    degraded: effectiveId !== mode,
    degradationReasons: degradation.map((item) => item.code),
    // DT-405：degraded 保持原口径「最终等级与声明等级不同」——不能把"来源认不出来"
    // 也算成降级，否则超时降级(MEASURED 打折)与回退(DEMO)混在同一个布尔里。
    // 回退与降级的分辨交给 degradedKind：FALLBACK 认不出来 / DEMOTE 降级 / NONE 无。
    degraded: effectiveId !== mode,
    degradedKind: degradation.some((item) => item.code === DEGRADATION_CODES.MODE_UNKNOWN)
      ? 'FALLBACK'
      : (effectiveId !== mode ? 'DEMOTE' : 'NONE'),
    degradation,
    disclosure: discloseParts.join('，'),
    external: {
      allowed: externalAllowed,
      reason: externalReason,
    },
    // tone 只是语义令牌（risk/warn/ok），具体颜色由界面层决定，本模块不碰 DOM。
    tone: externalAllowed ? level.tone : (level.tone === 'ok' ? 'warn' : 'risk'),
    requiresDisclosure: effectiveId === 'DEMO' || degradation.length > 0,
  };
}

// 便捷判定：只关心"能不能对外说"的调用方可直接用这个，避免读整块结果。
export const isExternalDisplayAllowed = (input = {}) => labelDataSource(input).external.allowed;

// 把等级映射成中文短语，供图例/表格复用。
export const describeSourceLevel = (mode) => {
  if (typeof mode !== 'string') return null;
  const level = LEVEL_BY_ID.get(mode.trim().toUpperCase());
  return level === null || level === undefined ? null : level.label;
};

// ---------------------------------------------------------------------------
// IMP-03 追加：参数口径（basis）与数据来源等级（SOURCE_LEVELS）的显式映射
// ---------------------------------------------------------------------------
// 分工（务必分清，两者正交，不要合并）：
//   · src/config/param-basis.js 的 basis 回答"这个数从哪来"：DEMO / VENDOR / MEASURED；
//   · 本文件的 SOURCE_LEVELS 回答"这个数有多可信"：DEMO / FITTED / MEASURED / LIVE。
//   VENDOR 是"厂商样本推算"，属拟合性质但不是现场拟合，所以映射到 FITTED，
//   但**不等于** FITTED——不要因为映射相同就把两者当成一回事，也不要因此往
//   SOURCE_LEVELS 里新增一个 VENDOR 等级（那会篡改"可信度"的语义与 rank 序）。
// 映射表本身在 param-basis.js 里（basisToSourceLevelMap），此处只做"取等级元数据"，
// 保证只有一处事实源。
import { basisLabel, basisToSourceLevelMap } from '../config/param-basis.js';

// 口径 → 等级元数据（{id, rank, label, badge, baseConfidence, tone, description}）。
// 无法识别的口径返回 null，让调用方走 fail-closed，而不是默认成某个等级。
export const basisToSourceLevel = (basis) => {
  if (typeof basis !== 'string') return null;
  const key = basis.trim().toUpperCase();
  const levelId = basisToSourceLevelMap[key];
  if (!levelId) return null;
  const level = LEVEL_BY_ID.get(levelId);
  return level === null || level === undefined ? null : level;
};

// 便捷版：只要中文等级名（如 VENDOR → "拟合数据"），供图例复用。
export const describeBasisAsSourceLevel = (basis) => {
  const level = basisToSourceLevel(basis);
  return level === null ? null : level.label;
};

// 把"标签结果 + 口径"合起来回答"这条数据对外能不能说"：
// 先看等级（labelDataSource 的 external.allowed），再叠加口径约束——
// DEMO 口径永远不可对外；VENDOR 口径必须同时标注"厂商样本"与换算基数。
export const resolveBasisDisclosure = (label, basis) => {
  const level = basisToSourceLevel(basis);
  if (level === null) {
    return { level: null, allowed: false, disclosure: '口径无法识别，按不可对外处理' };
  }
  const labelAllowed = label && label.external ? label.external.allowed === true : false;
  const basisAllows = level.id !== 'DEMO';
  const allowed = labelAllowed && basisAllows;
  const parts = [];
  if (label && label.disclosure) parts.push(label.disclosure);
  // 口径标签取 param-basis 的中文名（如「厂商样本口径」），等级名另列，避免两者混称。
  parts.push(`参数口径：${basisLabel(basis) || '无法识别'}（数据来源等级：${level.label}）`);
  if (!allowed) {
    parts.push(basisAllows ? '可信度不足，不得对外展示' : '演示口径不得对外展示');
  }
  return { level, allowed, disclosure: parts.join('，') };
};
