// IMP-09 设备选型对比（纯逻辑）
//
// 作用：把 vendor-params.generated.js 里 18 家厂商 / 77 条机型记录，变成可解释的"选型比较"：
//   ① 按品类 + 需求（最大板尺寸、单片厚度）筛出候选；
//   ② 只在**同产能口径**的机型之间比产能，跨口径一律判不可比；
//   ③ 打分权重参数化，breakdown 逐项列出得分来源，回答"为什么 A 排在 B 前"。
//
// 三条正确性红线（改代码不得违反，scripts/test-selection.mjs 逐条守）：
//  ① 不许把 capacityValue 的裸数字直接排序。22 炉/小时（5 mm 白玻 65% 装载）与
//     11 炉次/小时（6 mm 白玻全版单工位、单片 ≤2 ㎡）前提不同，直接排大小是伪比较。
//     处理办法：先解析口径（单位种类 + 厚度 + 装载率/单片面积上限 + 玻璃种类），
//     口径原文完全一致的才成组；组内能折算成 ㎡/小时的折算（名义炉次 × 装载面积 × 装载率），
//     折不了（多厚度档位、缺装载面积、缺产能）的就标 comparable:false 并说明原因。
//  ② 缺字段 = 无厂商依据，返回 null / 'unknown'，**不是 0、也不是 false**。
//     尺寸判定走三值逻辑：'fits' / 'no-fit' / 'unknown'。
//  ③ low 置信度记录默认不进候选（IMP-09 明文），但要显式列在 excluded 里说清为什么。
//
// 约束：零 THREE、零 DOM、零文件 IO、零 IO、零 Date.now()，node 可直接 import。

import { VENDOR_PARAMS } from '../config/vendor-params.generated.js';
import { loadingEnvelopeOf } from './envelope.js';

export const SELECTION_SCHEMA_VERSION = '1.0.0';

// 置信度三档：数值只用于打分与排序门槛，不参与任何"可信"以外的语义。
export const CONFIDENCE_RANK = Object.freeze({ high: 3, medium: 2, low: 1 });
export const CONFIDENCE_SCORE = Object.freeze({ high: 1, medium: 0.6, low: 0.2 });
export const CONFIDENCE_LABEL = Object.freeze({ high: '高', medium: '中', low: '低' });
export const CONFIDENCE_WARNING = Object.freeze({
  high: null,
  medium: '中置信度：来源为 B2B/经销商页面、行业媒体或厂商官网已失效，数值未经厂商现行样本复核',
  low: '低置信度：来源为二手设备商页面，按 IMP-09 默认不进候选',
});

// 打分权重（可被调用方整体覆盖；breakdown 会带上实际使用的权重，便于审计）。
export const DEFAULT_WEIGHTS = Object.freeze({
  capacity: 0.35, // 产能：仅同口径组内可比，跨组不归一
  envelope: 0.25, // 装载面积（能加工多大板）：物理量，跨厂商可比
  power: 0.15, // 装机功率：kVA 与 kW 不同单位，只在同单位内归一，低者优
  accuracy: 0.1, // 加工精度 ±mm：低者优
  confidence: 0.15, // 来源置信度
});

export const DIMENSION_LABELS = Object.freeze({
  capacity: '产能（同口径组内）',
  envelope: '装载面积',
  power: '装机功率（同单位）',
  accuracy: '加工精度',
  confidence: '来源置信度',
});

export const CAPACITY_KIND_LABELS = Object.freeze({
  batchPerHour: '炉次/小时',
  areaPerHour: '平方米/小时',
  secPerCycle: '秒/周期',
  secPerBatch: '秒/炉',
});

export const SIZE_VERDICT = Object.freeze({ FITS: 'fits', NO_FIT: 'no-fit', UNKNOWN: 'unknown' });

export class SelectionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SelectionError';
    this.code = code;
  }
}

const EPS = 1e-9;

// ---------- 基础取值 ----------

function numOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null; // 缺失 / 0 / 负值 一律"未采集"
  return n;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

const VENDOR_BY_ID = new Map((VENDOR_PARAMS.vendors || []).map((v) => [v.vendorId, v]));
const EQUIPMENT_BY_ID = new Map((VENDOR_PARAMS.equipment || []).map((e) => [e.equipmentId, e]));

export function vendorOf(vendorId) {
  return VENDOR_BY_ID.get(vendorId) || null;
}

export function vendorNameOf(vendorId) {
  const v = VENDOR_BY_ID.get(vendorId);
  if (!v) return '厂商未知';
  return v.nameCn || v.nameEn || vendorId;
}

export function equipmentById(equipmentId) {
  return EQUIPMENT_BY_ID.get(equipmentId) || null;
}

// 数据集里真实存在的品类名（从快照派生，绝不手写清单：数据集增删品类时这里自动跟着变）。
const DATASET_CATEGORIES = Object.freeze(
  Array.from(new Set((VENDOR_PARAMS.equipment || []).map((e) => e.category).filter((c) => typeof c === 'string' && c !== ''))).sort()
);

export function knownCategories() {
  return DATASET_CATEGORIES.slice();
}

// 品类别名表：**显式登记**，不是模糊匹配。键 = 内部/口语简称（KPI 配置里用的就是这套），
// 值 = 数据集正式品类名 + 是否有损 + 中文说明。
// 为什么要有：simulation-config 的 kpi.energy.equip / linesPanel 用 '切割/磨边/清洗/钢化/中空/夹胶'
// 这些简称；若直接拿简称查选型，会拿到"看起来正常的空表"，等于把"品类名没对上"显示成"没有机型"。
export const CATEGORY_ALIASES = Object.freeze({
  钢化: { to: '钢化炉', lossy: false, note: '内部简称 → 正式品类名「钢化炉」' },
  切割: { to: '切割机', lossy: false, note: '内部简称 → 正式品类名「切割机」（不含切割线）' },
  磨边: { to: '磨边机', lossy: false, note: '内部简称 → 正式品类名「磨边机」' },
  中空: { to: '中空线', lossy: false, note: '内部简称 → 正式品类名「中空线」（封胶机另属「中空线(封胶机)」）' },
  清洗: { to: '清洗机', lossy: false, note: '内部简称 → 正式品类名「清洗机」' },
  夹胶: {
    to: '夹胶高压釜',
    lossy: true,
    note:
      '「夹胶」在数据集里对应两类设备：夹胶高压釜（批次工艺，整炉进釜）与夹胶切割机（连续设备）；' +
      '此处只映射到「夹胶高压釜」，属有损映射 —— 高压釜是批次工艺，不能与选型表里的连续设备横比产能',
  },
});

// 品类解析：把"调用方传进来的字符串"翻译成数据集品类，并给出可区分的结果码。
//   status: 'ALL'（未指定） | 'OK' | 'OK_ALIAS' | 'NO_EQUIPMENT_IN_CATEGORY' | 'UNKNOWN_CATEGORY'
//   reason: null | 'NO_EQUIPMENT_IN_CATEGORY' | 'UNKNOWN_CATEGORY'（供调用方 switch，不必解析中文）
// records 可注入（仅用于判定"该品类下有没有记录"），默认取数据集全量。
export function categoryStatus(requested, records) {
  const list = Array.isArray(records) ? records : VENDOR_PARAMS.equipment || [];
  const available = DATASET_CATEGORIES.slice();
  const availableText = available.join(' / ');
  const req = requested === undefined || requested === null || requested === '' ? null : String(requested);

  if (req === null) {
    const empty = list.length === 0;
    return {
      requested: null,
      resolved: null,
      known: true,
      status: empty ? 'NO_EQUIPMENT_IN_CATEGORY' : 'ALL',
      alias: null,
      lossy: false,
      available,
      reason: empty ? 'NO_EQUIPMENT_IN_CATEGORY' : null,
      message: empty ? '数据集中没有任何机型记录' : null,
    };
  }

  if (available.includes(req)) {
    const count = list.filter((e) => e.category === req).length;
    return {
      requested: req,
      resolved: req,
      known: true,
      status: count > 0 ? 'OK' : 'NO_EQUIPMENT_IN_CATEGORY',
      alias: null,
      lossy: false,
      available,
      reason: count > 0 ? null : 'NO_EQUIPMENT_IN_CATEGORY',
      message: count > 0 ? null : `品类「${req}」是数据集正式品类，但当前没有机型记录`,
    };
  }

  const alias = CATEGORY_ALIASES[req];
  if (alias && available.includes(alias.to)) {
    const count = list.filter((e) => e.category === alias.to).length;
    return {
      requested: req,
      resolved: alias.to,
      known: true,
      status: count > 0 ? 'OK_ALIAS' : 'NO_EQUIPMENT_IN_CATEGORY',
      alias: { from: req, to: alias.to, lossy: alias.lossy, note: alias.note },
      lossy: alias.lossy,
      available,
      reason: count > 0 ? null : 'NO_EQUIPMENT_IN_CATEGORY',
      message: count > 0 ? `${alias.note}${alias.lossy ? '（有损映射，已披露）' : ''}` : `「${req}」映射到「${alias.to}」，但该品类当前没有机型记录`,
    };
  }

  // 既不是正式品类、也没有登记别名：明确告知，而不是返回空表当结果
  return {
    requested: req,
    resolved: null,
    known: false,
    status: 'UNKNOWN_CATEGORY',
    alias: null,
    lossy: false,
    available,
    reason: 'UNKNOWN_CATEGORY',
    message: `品类名「${req}」不在数据集里（可能是拼写错误或内部口语简称）；可选品类：${availableText}`,
  };
}

// 品类筛选：字符串精确匹配；数组则任一命中；`prefix:true` 时按前缀（'钢化炉' 会带出 '钢化炉(光伏连续)'）。
// 简称先经 categoryStatus 归一（钢化 → 钢化炉）；完全无法识别的品类返回空数组，由调用方读
// categoryStatus().reason 区分"品类不认识"与"品类下没机型"。
export function listEquipment(category, options = {}) {
  const all = VENDOR_PARAMS.equipment || [];
  if (category === null || category === undefined || category === '') return all.slice();
  const wanted = (Array.isArray(category) ? category : [category]).map((c) => {
    const status = categoryStatus(c);
    return status.resolved === null ? c : status.resolved;
  });
  const prefix = options.prefix === true;
  return all.filter((e) => wanted.some((c) => (prefix ? String(e.category || '').startsWith(c) : e.category === c)));
}

// 数据集品类分布（面板摘要与守卫都用它，避免各自数一遍数出偏差）。
export function categorySummary() {
  const map = new Map();
  for (const e of VENDOR_PARAMS.equipment || []) {
    const key = e.category || '未分类';
    map.set(key, (map.get(key) || 0) + 1);
  }
  return Array.from(map.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

// ---------- 产能口径解析 ----------

// 单位种类识别顺序有讲究：先长串再短串，避免 '炉/小时' 抢走 '炉次/小时'。
const CAPACITY_KINDS = Object.freeze([
  { id: 'areaPerHour', match: /平方米\s*\/\s*小时/ },
  { id: 'secPerCycle', match: /秒\s*\/\s*周期/ },
  { id: 'secPerBatch', match: /秒\s*\/\s*炉/ },
  { id: 'batchPerHour', match: /炉(?:次)?\s*\/\s*小时/ },
]);

// "22-24" / "1640;1500" / "240" → 段列表。段数 > 1 表示原文按厚度分档给了多组数，
// 此时不得擅自取一个代表值（那就是编数据）。
function parseValueSegments(raw) {
  return String(raw)
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s !== '')
    .map((text) => {
      const range = text.match(/^(\d+(?:\.\d+)?)\s*[-–~至]\s*(\d+(?:\.\d+)?)$/);
      if (range) {
        const low = Number(range[1]);
        const high = Number(range[2]);
        return { text, low, high, mid: (low + high) / 2 };
      }
      const single = text.match(/^(\d+(?:\.\d+)?)$/);
      if (single) {
        const v = Number(single[1]);
        return { text, low: v, high: v, mid: v };
      }
      // 带括号说明的尾巴（例如 "15-20(Low-E5mm)"）再试一次纯数字提取
      const loose = text.match(/^(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)/);
      if (loose) {
        const low = Number(loose[1]);
        const high = Number(loose[2]);
        return { text, low, high, mid: (low + high) / 2 };
      }
      return { text, low: null, high: null, mid: null };
    });
}

// 解析一条记录的全部产能前提。返回结构即"口径档案"，面板与测试都读它。
// 关键：basisText 用原文（空白折叠）而非我推断的 enum —— 厂商口径只要有一个字不同
// （多一个 Low-E 括号、多一个"炉次"），就当成不同口径，宁可保守也不混比。
export function parseCapacity(equipment) {
  const rawValue = equipment && equipment.capacityValue !== undefined ? equipment.capacityValue : null;
  const rawUnit = equipment && equipment.capacityUnit !== undefined ? equipment.capacityUnit : null;
  if (rawValue === null || rawUnit === null) {
    return {
      present: false,
      raw: { value: null, unit: null },
      kind: null,
      kindLabel: null,
      segments: [],
      thicknessMmList: [],
      glassType: null,
      loadRatio: null,
      loadAreaCapM2: null,
      igConfig: null,
      basisText: null,
      groupKey: 'NO_CAPACITY',
      note: '厂商未公布产能（缺失 ≠ 0），不参与任何产能比较',
    };
  }
  const unitText = String(rawUnit).replace(/\s+/g, ' ').trim();
  const kindHit = CAPACITY_KINDS.find((k) => k.match.test(unitText)) || null;
  const segments = parseValueSegments(rawValue);
  const thicknessMmList = [];
  const thicknessRe = /(\d+(?:\.\d+)?)\s*mm/gi;
  let m;
  while ((m = thicknessRe.exec(unitText)) !== null) {
    const v = Number(m[1]);
    if (Number.isFinite(v) && !thicknessMmList.includes(v)) thicknessMmList.push(v);
  }
  const ratioHit = unitText.match(/(\d{1,3})\s*%\s*装载/);
  const areaCapHit = unitText.match(/单片\s*[≤<]?\s*(\d+(?:\.\d+)?)\s*㎡/);
  const glassType = /Low-E/i.test(unitText) ? 'Low-E' : /白玻/.test(unitText) ? '白玻' : null;
  const igConfig = /双中空/.test(unitText) ? '双中空' : /三玻/.test(unitText) ? '三玻' : null;
  const kind = kindHit ? kindHit.id : null;
  const basisText = unitText;
  return {
    present: true,
    raw: { value: String(rawValue), unit: String(rawUnit) },
    kind,
    kindLabel: kind ? CAPACITY_KIND_LABELS[kind] : null,
    segments,
    // 厚度前提：>1 个值说明原文按厚度分档，属多值口径
    thicknessMmList,
    thicknessMm: thicknessMmList.length === 1 ? thicknessMmList[0] : null,
    glassType,
    loadRatio: ratioHit ? Number(ratioHit[1]) / 100 : null,
    loadAreaCapM2: areaCapHit ? Number(areaCapHit[1]) : null,
    igConfig,
    basisText,
    multiCase: segments.length !== 1 || thicknessMmList.length > 1,
    groupKey: kind ? `${kind}|${basisText}` : `UNPARSED|${basisText}`,
    note: kind ? null : `产能单位无法识别（"${unitText}"），不参与产能比较`,
  };
}

export function basisOf(equipment) {
  const parsed = parseCapacity(equipment);
  return {
    equipmentId: equipment ? equipment.equipmentId : null,
    model: equipment ? equipment.model : null,
    raw: parsed.raw,
    kind: parsed.kind,
    kindLabel: parsed.kindLabel,
    thicknessMm: parsed.thicknessMm,
    thicknessMmList: parsed.thicknessMmList,
    glassType: parsed.glassType,
    loadRatio: parsed.loadRatio,
    loadAreaCapM2: parsed.loadAreaCapM2,
    igConfig: parsed.igConfig,
    groupKey: parsed.groupKey,
    multiCase: parsed.multiCase === true,
    note: parsed.note,
  };
}

// 装载面积（㎡）：长宽都有值才算，半边缺失 = 未知（不是半个面积）。
function loadAreaM2Of(equipment) {
  const len = numOrNull(equipment.maxLengthMm);
  const wid = numOrNull(equipment.maxWidthMm);
  if (len === null || wid === null) return null;
  return round2((len / 1000) * (wid / 1000));
}

// 组内可比的数值：能折成统一量纲就折，折不了就 null + 中文原因。
// baseline 记录折算方式，使"A 的 131 ㎡/小时"和"B 的 19 炉次/小时"不会被误当成同量纲。
export function normalizeCapacity(equipment) {
  const parsed = parseCapacity(equipment);
  if (!parsed.present) {
    return {
      value: null,
      unit: null,
      lowerIsBetter: false,
      baseline: null,
      formula: null,
      reason: '厂商未公布产能（缺失 ≠ 0），无可比数值',
    };
  }
  if (parsed.multiCase) {
    return {
      value: null,
      unit: null,
      lowerIsBetter: false,
      baseline: null,
      formula: null,
      reason: `原文给出 ${parsed.segments.length} 个产能档位 / ${parsed.thicknessMmList.length} 个厚度前提（"${parsed.raw.value}" / "${parsed.raw.unit}"），无法归一为单一数值，不参与排序`,
    };
  }
  const seg = parsed.segments[0];
  if (!seg || seg.mid === null) {
    return {
      value: null,
      unit: null,
      lowerIsBetter: false,
      baseline: null,
      formula: null,
      reason: `产能数值 "${parsed.raw.value}" 无法解析为数字，不参与排序`,
    };
  }
  if (parsed.kind === 'batchPerHour') {
    const area = loadAreaM2Of(equipment);
    if (parsed.loadRatio !== null && area !== null) {
      return {
        value: round2(seg.mid * area * parsed.loadRatio),
        unit: '㎡/小时',
        lowerIsBetter: false,
        baseline: 'derived-area-per-hour',
        formula: `名义 ${seg.mid} 炉/小时 × 装载面积 ${area} ㎡ × 装载率 ${parsed.loadRatio}`,
        reason: null,
      };
    }
    return {
      value: seg.mid,
      unit: '炉次/小时',
      lowerIsBetter: false,
      baseline: 'group-raw',
      formula: null,
      reason: '装载面积或装载率未公布：只能在同口径组内按"炉次/小时"原文比较，不能与其他厂商折算',
    };
  }
  if (parsed.kind === 'areaPerHour') {
    return {
      value: seg.mid,
      unit: '㎡/小时',
      lowerIsBetter: false,
      baseline: 'area-per-hour',
      formula: null,
      reason: null,
    };
  }
  if (parsed.kind === 'secPerCycle' || parsed.kind === 'secPerBatch') {
    return {
      value: seg.mid,
      unit: parsed.kindLabel,
      lowerIsBetter: true,
      baseline: parsed.kind,
      formula: null,
      reason: null,
    };
  }
  return {
    value: null,
    unit: null,
    lowerIsBetter: false,
    baseline: null,
    formula: null,
    reason: '产能单位无法识别，不参与排序',
  };
}

// 两台机型能否在同一张表里比产能。这是本模块最重要的正确性开关：
// 口径原文不同 → false（哪怕数字看起来能排大小）；同口径但无法归一 → false。
export function capacitiesComparable(idA, idB) {
  const a = equipmentById(idA);
  const b = equipmentById(idB);
  if (!a || !b) {
    return { comparable: false, code: 'EQUIPMENT_NOT_FOUND', reason: '数据集中缺少该机型记录' };
  }
  const pa = parseCapacity(a);
  const pb = parseCapacity(b);
  if (!pa.present || !pb.present) {
    return {
      comparable: false,
      code: 'CAPACITY_MISSING',
      reason: '至少一方未公布产能，无法比较',
      groupKeyA: pa.groupKey,
      groupKeyB: pb.groupKey,
    };
  }
  if (pa.groupKey !== pb.groupKey) {
    return {
      comparable: false,
      code: 'CAPACITY_BASIS_DIFFERENT',
      reason: `产能前提不同，不可横比（${a.model}：${pa.raw.value} ${pa.raw.unit}；${b.model}：${pb.raw.value} ${pb.raw.unit}）`,
      groupKeyA: pa.groupKey,
      groupKeyB: pb.groupKey,
    };
  }
  const na = normalizeCapacity(a);
  const nb = normalizeCapacity(b);
  if (na.value === null || nb.value === null) {
    return {
      comparable: false,
      code: 'CAPACITY_NOT_NORMALIZABLE',
      reason: `同口径但无法归一为同一量纲（${na.reason || nb.reason}）`,
      groupKeyA: pa.groupKey,
      groupKeyB: pb.groupKey,
    };
  }
  if (na.unit !== nb.unit) {
    return {
      comparable: false,
      code: 'CAPACITY_UNIT_MISMATCH',
      reason: `折算后量纲不同（${na.unit} vs ${nb.unit}），不可横比`,
      groupKeyA: pa.groupKey,
      groupKeyB: pb.groupKey,
    };
  }
  return {
    comparable: true,
    code: null,
    reason: `同口径（${pa.basisText}），可组内横比`,
    unit: na.unit,
    groupKeyA: pa.groupKey,
    groupKeyB: pb.groupKey,
  };
}

// ---------- 需求三值判定 ----------

// 单轴判定：需求值 vs 厂商的 min~max。缺上界 → 'unknown'（不排除、不放行）。
function judgeAxis(needValue, minValue, maxValue, axisLabel) {
  if (needValue === null || needValue === undefined) {
    return { verdict: 'skip', reason: null };
  }
  if (maxValue === null && minValue === null) {
    return { verdict: 'unknown', reason: `${axisLabel}未公布（缺失 ≠ 0），无法判定是否装得下` };
  }
  if (maxValue !== null && needValue > maxValue + EPS) {
    return { verdict: 'no-fit', reason: `需求${axisLabel} ${needValue} mm 超过装载上限 ${maxValue} mm` };
  }
  if (minValue !== null && needValue < minValue - EPS) {
    return { verdict: 'no-fit', reason: `需求${axisLabel} ${needValue} mm 小于最小加工尺寸 ${minValue} mm` };
  }
  if (maxValue === null) {
    return { verdict: 'unknown', reason: `${axisLabel}上限未公布（只知道下限 ${minValue} mm），无法判定` };
  }
  return { verdict: 'fits', reason: null };
}

// 尺寸需求评估（三值）：'no-fit' > 'unknown' > 'fits' 的优先级，
// 即只要有一轴确定装不下就判 no-fit；没有确定不符、但有轴未知就判 unknown。
export function evaluateSizeRequirement(equipment, requirement) {
  if (!equipment || typeof equipment !== 'object') {
    throw new SelectionError('EQUIPMENT_INVALID', '机型记录必须是对象');
  }
  const req = requirement || {};
  const axes = [
    {
      axis: 'length',
      label: '长度',
      need: numOrNull(req.lengthMm),
      min: numOrNull(equipment.minLengthMm),
      max: numOrNull(equipment.maxLengthMm),
    },
    {
      axis: 'width',
      label: '宽度',
      need: numOrNull(req.widthMm),
      min: numOrNull(equipment.minWidthMm),
      max: numOrNull(equipment.maxWidthMm),
    },
  ];
  const detail = {};
  const reasons = [];
  let blocked = false;
  let unknown = false;
  for (const a of axes) {
    const judged = judgeAxis(a.need, a.min, a.max, a.label);
    detail[a.axis] = {
      needMm: a.need,
      minMm: a.min,
      maxMm: a.max,
      verdict: judged.verdict === 'skip' ? 'skip' : judged.verdict,
      reason: judged.reason,
    };
    if (judged.verdict === 'no-fit') {
      blocked = true;
      reasons.push(judged.reason);
    } else if (judged.verdict === 'unknown') {
      unknown = true;
      reasons.push(judged.reason);
    }
  }
  // 厚度：thicknessMinMm / thicknessMaxMm 是**单片**厚度，不是中空/夹胶总厚度
  const needThickness = numOrNull(req.thicknessMm);
  if (needThickness !== null) {
    const tMin = numOrNull(equipment.thicknessMinMm);
    const tMax = numOrNull(equipment.thicknessMaxMm);
    let verdict = 'fits';
    let reason = null;
    if (tMin === null && tMax === null) {
      verdict = 'unknown';
      reason = '单片厚度范围未公布（缺失 ≠ 0），无法判定';
    } else if (tMax !== null && needThickness > tMax + EPS) {
      verdict = 'no-fit';
      reason = `单片厚度 ${needThickness} mm 超过上限 ${tMax} mm`;
    } else if (tMin !== null && needThickness < tMin - EPS) {
      verdict = 'no-fit';
      reason = `单片厚度 ${needThickness} mm 小于下限 ${tMin} mm`;
    } else if (tMin === null || tMax === null) {
      verdict = 'unknown';
      reason = '单片厚度范围只有单侧边界，无法判定';
    }
    detail.thickness = { needMm: needThickness, minMm: tMin, maxMm: tMax, verdict, reason };
    if (verdict === 'no-fit') {
      blocked = true;
      reasons.push(reason);
    } else if (verdict === 'unknown') {
      unknown = true;
      reasons.push(reason);
    }
  }
  const verdict = blocked ? 'no-fit' : unknown ? 'unknown' : 'fits';
  return { verdict, reasons, detail };
}

// 需求筛选：三值分组返回。unknown 既不进 fits 也不进 rejected —— 缺字段不得被静默排除，
// 也不得被当成"装得下"。
export function filterByRequirement(options = {}) {
  const requirement = options.requirement || {
    lengthMm: options.lengthMm,
    widthMm: options.widthMm,
    thicknessMm: options.thicknessMm,
  };
  const catStatus = categoryStatus(options.category, VENDOR_PARAMS.equipment || []);
  const records = listEquipment(options.category, { prefix: options.categoryPrefix === true });
  const fits = [];
  const unknown = [];
  const rejected = [];
  for (const record of records) {
    const judged = evaluateSizeRequirement(record, requirement);
    const entry = {
      equipmentId: record.equipmentId,
      vendorId: record.vendorId,
      vendorName: vendorNameOf(record.vendorId),
      model: record.model,
      category: record.category,
      confidence: record.confidence,
      verdict: judged.verdict,
      reasons: judged.reasons,
      detail: judged.detail,
      envelope: loadingEnvelopeOf(record),
    };
    if (judged.verdict === 'fits') fits.push(entry);
    else if (judged.verdict === 'unknown') unknown.push(entry);
    else rejected.push(entry);
  }
  return {
    requirement: {
      lengthMm: numOrNull(requirement.lengthMm),
      widthMm: numOrNull(requirement.widthMm),
      thicknessMm: numOrNull(requirement.thicknessMm),
    },
    fits,
    unknown,
    rejected,
    counts: { fits: fits.length, unknown: unknown.length, rejected: rejected.length, total: records.length },
    // 与 compareEquipment 同一套品类信号：空结果必须能区分"品类不认识"与"没有机型"
    categoryKnown: catStatus.known,
    categoryResolved: catStatus.resolved,
    reason: catStatus.reason,
    categoryMessage: catStatus.message,
    availableCategories: catStatus.available,
  };
}

// ---------- 打分 ----------

function minMaxScore(values, lowerIsBetter) {
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (clean.length === 0) return () => null;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  if (max - min <= EPS) {
    // 组内同值：给中性 0.5，并让调用方写明"同值无法区分"，而不是假装有第一二名。
    return () => 0.5;
  }
  return (v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    const t = (v - min) / (max - min);
    return clamp01(lowerIsBetter ? 1 - t : t);
  };
}

function mergeWeights(weights) {
  const merged = Object.assign({}, DEFAULT_WEIGHTS);
  if (weights && typeof weights === 'object') {
    for (const key of Object.keys(DEFAULT_WEIGHTS)) {
      const v = weights[key];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) merged[key] = v;
    }
  }
  return merged;
}

function powerOf(equipment) {
  const kva = numOrNull(equipment.installedPowerKva);
  const kw = numOrNull(equipment.installedPowerKw);
  if (kva !== null) return { value: kva, unit: 'kVA', field: 'installedPowerKva' };
  if (kw !== null) return { value: kw, unit: 'kW', field: 'installedPowerKw' };
  return { value: null, unit: null, field: null };
}

function confidenceInfo(record) {
  const conf = record.confidence || null;
  return {
    confidence: conf,
    rank: conf ? CONFIDENCE_RANK[conf] || 0 : 0,
    score: conf ? (CONFIDENCE_SCORE[conf] === undefined ? 0.2 : CONFIDENCE_SCORE[conf]) : 0,
    label: conf ? CONFIDENCE_LABEL[conf] || conf : '未标注',
    warning: conf ? CONFIDENCE_WARNING[conf] || null : '未标注置信度，默认按低置信处理',
  };
}

// 打分：先收集各维原始值，再按"同口径组内"（产能）与"同单位内"（功率）归一。
// 缺失维度 normalized = null（不是 0），最终分 = 可用维度加权和 / 可用权重和，
// 并用 coverage 披露"证据完整度"，避免"只有置信度一项可用"的记录拿高分。
function scoreCandidates(entries, weights, groupContext) {
  const totalWeight = Object.keys(weights).reduce((s, k) => s + weights[k], 0);
  const capacityScorerByGroup = new Map();
  const powerScorerByUnit = new Map();

  for (const entry of entries) {
    const group = groupContext.get(entry.groupKey);
    if (group && group.capacityComparable) {
      if (!capacityScorerByGroup.has(entry.groupKey)) {
        capacityScorerByGroup.set(
          entry.groupKey,
          minMaxScore(group.members.map((m) => m.capacity.value), group.lowerIsBetter)
        );
      }
    }
  }
  const powerUnits = new Set(entries.map((e) => e.power.unit).filter(Boolean));
  for (const unit of powerUnits) {
    const values = entries.filter((e) => e.power.unit === unit).map((e) => e.power.value);
    powerScorerByUnit.set(unit, minMaxScore(values, true));
  }
  const envelopeScorer = minMaxScore(entries.map((e) => e.envelope.areaM2), false);
  const accuracyScorer = minMaxScore(entries.map((e) => numOrNull(e.raw.accuracyMm)), true);

  for (const entry of entries) {
    const breakdown = {};
    // ① 产能（仅同口径组内可比）
    {
      const group = groupContext.get(entry.groupKey);
      const comparable = !!(group && group.capacityComparable);
      const scorer = comparable ? capacityScorerByGroup.get(entry.groupKey) : null;
      const normalized = comparable && entry.capacity.value !== null && scorer ? scorer(entry.capacity.value) : null;
      breakdown.capacity = {
        key: 'capacity',
        label: DIMENSION_LABELS.capacity,
        weight: weights.capacity,
        available: normalized !== null,
        raw: entry.capacity.value,
        unit: entry.capacity.unit,
        normalized,
        score: normalized,
        weighted: normalized === null ? 0 : weights.capacity * normalized,
        note: comparable
          ? entry.capacity.formula
            ? `组内归一（${entry.capacity.formula}）`
            : `组内归一（${entry.capacity.unit} 同口径）${group.sameValue ? '；组内同值，无法区分' : ''}`
          : `不参与：${group ? group.capacityReason : '无可比口径组'}（产能数字禁止跨口径排序）`,
      };
    }
    // ② 装载面积（物理量，跨厂商可比）
    {
      const area = entry.envelope.areaM2;
      const normalized = area === null ? null : envelopeScorer(area);
      breakdown.envelope = {
        key: 'envelope',
        label: DIMENSION_LABELS.envelope,
        weight: weights.envelope,
        available: normalized !== null,
        raw: area,
        unit: '㎡',
        normalized,
        score: normalized,
        weighted: normalized === null ? 0 : weights.envelope * normalized,
        note:
          area === null
            ? '装载长宽未公布（缺失 ≠ 0），本维度不可用'
            : `装载面积 = 长 ${entry.envelope.lengthMm} mm × 宽 ${entry.envelope.widthMm} mm（装载尺寸 ≠ 设备外形）`,
      };
    }
    // ③ 装机功率（同单位内归一，低者优）
    {
      const unit = entry.power.unit;
      const scorer = unit ? powerScorerByUnit.get(unit) : null;
      const normalized = unit && entry.power.value !== null && scorer ? scorer(entry.power.value) : null;
      breakdown.power = {
        key: 'power',
        label: DIMENSION_LABELS.power,
        weight: weights.power,
        available: normalized !== null,
        raw: entry.power.value,
        unit,
        normalized,
        score: normalized,
        weighted: normalized === null ? 0 : weights.power * normalized,
        note:
          unit === null
            ? '厂商未公布装机功率（缺失 ≠ 0），本维度不可用'
            : `同单位内归一（kVA 与 kW 不混算）${powerUnits.size > 1 ? '；候选中存在两种功率单位，只在同单位内比较' : ''}`,
      };
    }
    // ④ 加工精度（±mm，低者优；样本常带"1000×1000 mm 玻璃"前提）
    {
      const acc = numOrNull(entry.raw.accuracyMm);
      const normalized = acc === null ? null : accuracyScorer(acc);
      breakdown.accuracy = {
        key: 'accuracy',
        label: DIMENSION_LABELS.accuracy,
        weight: weights.accuracy,
        available: normalized !== null,
        raw: acc,
        unit: acc === null ? null : '±mm',
        normalized,
        score: normalized,
        weighted: normalized === null ? 0 : weights.accuracy * normalized,
        note: acc === null ? '厂商未公布精度（缺失 ≠ 0），本维度不可用' : '精度常附带试件尺寸前提，落地前须回查样本',
      };
    }
    // ⑤ 来源置信度
    {
      const info = entry.provenance;
      const normalized = info.score;
      breakdown.confidence = {
        key: 'confidence',
        label: DIMENSION_LABELS.confidence,
        weight: weights.confidence,
        available: true,
        raw: info.confidence,
        unit: null,
        normalized,
        score: normalized,
        weighted: weights.confidence * normalized,
        note: info.warning || `来源 ${info.sourceType || '未标注'}，置信度${info.label}`,
      };
    }
    let weightedSum = 0;
    let availableWeight = 0;
    for (const key of Object.keys(breakdown)) {
      const item = breakdown[key];
      if (item.available) {
        weightedSum += item.weighted;
        availableWeight += item.weight;
      }
    }
    const score = availableWeight > 0 ? weightedSum / availableWeight : null;
    entry.breakdown = breakdown;
    entry.availableWeight = round2(availableWeight);
    entry.totalWeight = round2(totalWeight);
    entry.coverage = totalWeight > 0 ? round2(availableWeight / totalWeight) : 0;
    entry.score = score === null ? null : Math.round(score * 10000) / 10000;
    entry.score100 = score === null ? null : Math.round(score * 10000) / 100;
    // 证据分档：分数是"已有证据下的相对优劣"，维度越少越容易拿高分（例如只有装载面积 +
    // 置信度两项就可能是 1.0）。因此排序先按证据完整度分档，再按分数，避免"证据最少的
    // 机型排第一"。档位只影响排序，不改写任何分数（缺失维度不进分母，不是当成 0 计分）。
    entry.evidenceTier = entry.coverage >= 0.6 ? 0 : entry.coverage >= 0.35 ? 1 : 2;
  }
}

// ---------- 主入口 ----------

// 选型对比。
// options = { category, categoryPrefix, filter:{ requirement, minConfidence, includeLow, limit }, weights }
// 返回：
//   groups    —— 按产能口径分组视图（组内排序；跨组不共表）
//   ranked    —— 组主序拍平：同一组内按 score 降序，组边界处 groupRank 从 1 重数
//   unverified—— 尺寸需求命中"缺字段"的候选（未公布，单列，不排除也不放行）
//   excluded  —— 硬排除（低置信 / 尺寸确定不符），每条带中文原因
//   capacityTable —— 仅"可组内横比"的组
export function compareEquipment(options = {}) {
  const category = options.category === undefined ? null : options.category;
  const weights = mergeWeights(options.weights);
  const filter = options.filter || {};
  const requirement = filter.requirement || null;
  const minConfidence = filter.minConfidence === undefined ? 'medium' : filter.minConfidence;
  const includeLow = filter.includeLow === true;
  const minRank = includeLow ? 0 : CONFIDENCE_RANK[minConfidence] === undefined ? CONFIDENCE_RANK.medium : CONFIDENCE_RANK[minConfidence];

  // 品类先解析成数据集正式品类：不认识的品类必须显式报 UNKNOWN_CATEGORY，
  // 绝不能返回一份"看起来正常的空表"（那等于把"名字没对上"显示成"厂商没有机型"）。
  const catStatus = categoryStatus(category, VENDOR_PARAMS.equipment || []);
  const records = listEquipment(category, { prefix: options.categoryPrefix === true });
  const excluded = [];
  const unverified = [];
  const survivors = [];

  for (const record of records) {
    const info = confidenceInfo(record);
    const judged = requirement ? evaluateSizeRequirement(record, requirement) : null;
    // 排除/待确认的理由统一由 explainExcluded 生成：它按记录自身事实（缺装载长度＝弧度/宽度码、
    // 置信度、产能口径）逐条给中文原因，避免同一件事在两处写出两套说法。
    const explained = explainExcluded(record.equipmentId, { requirement, includeLow });
    const base = {
      equipmentId: record.equipmentId,
      vendorId: record.vendorId,
      vendorName: vendorNameOf(record.vendorId),
      model: record.model,
      category: record.category,
      confidence: info.confidence,
      confidenceLabel: info.label,
      sourceType: record.sourceType || null,
      envelope: loadingEnvelopeOf(record),
    };
    const hardExcluded = info.rank < minRank || (judged !== null && judged.verdict === 'no-fit');
    if (hardExcluded) {
      excluded.push(
        Object.assign({}, base, {
          codes: explained.codes,
          reason: explained.reason,
          reasons: explained.reasons,
          notes: explained.notes,
        })
      );
      continue;
    }
    if (judged !== null && judged.verdict === 'unknown') {
      // 未公布 ≠ 装得下：单列"待确认"，既不进排序也不排除
      unverified.push(
        Object.assign({}, base, {
          requirement: judged.detail,
          codes: explained.codes,
          reason: explained.reasons.join('；'),
          reasons: explained.reasons,
          notes: explained.notes,
        })
      );
      continue;
    }
    survivors.push(record);
  }

  // 口径分组
  const groupMap = new Map();
  for (const record of survivors) {
    const parsed = parseCapacity(record);
    const key = parsed.groupKey;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        key,
        basisText: parsed.basisText,
        kind: parsed.kind,
        kindLabel: parsed.kindLabel,
        thicknessMm: parsed.thicknessMm,
        loadRatio: parsed.loadRatio,
        loadAreaCapM2: parsed.loadAreaCapM2,
        glassType: parsed.glassType,
        members: [],
      });
    }
    groupMap.get(key).members.push(record);
  }

  // 组级可比性：同口径 ≥2 台且都能归一 → 才允许产能横比
  const groupContext = new Map();
  for (const [key, group] of groupMap) {
    const normalized = group.members.map((m) => normalizeCapacity(m));
    const values = normalized.map((n) => n.value);
    const units = new Set(normalized.map((n) => n.unit).filter(Boolean));
    let capacityComparable = false;
    let capacityReason = null;
    if (key === 'NO_CAPACITY') {
      capacityReason = '全组均未公布产能（缺失 ≠ 0），只做尺寸与功率对比';
    } else if (group.members.length < 2) {
      capacityReason = `该口径在本品类内仅 ${group.members.length} 台，无横比对象，产能不参与排序`;
    } else if (values.some((v) => v === null)) {
      capacityReason = '同口径但存在无法归一的记录（多档位/缺装载面积），产能不参与排序';
    } else if (units.size > 1) {
      capacityReason = `同口径但折算后量纲不一致（${Array.from(units).join(' / ')}），产能不参与排序`;
    } else {
      capacityComparable = true;
    }
    const cleanValues = values.filter((v) => v !== null);
    const sameValue = cleanValues.length > 1 && Math.max(...cleanValues) - Math.min(...cleanValues) <= EPS;
    groupContext.set(key, {
      capacityComparable,
      capacityReason,
      lowerIsBetter: normalized.some((n) => n.lowerIsBetter),
      sameValue,
      unit: units.size === 1 ? Array.from(units)[0] : null,
      members: group.members.map((m, i) => ({ equipmentId: m.equipmentId, capacity: normalized[i] })),
      group,
    });
  }

  // 组装打分条目
  const entries = survivors.map((record) => {
    const parsed = parseCapacity(record);
    const capacity = normalizeCapacity(record);
    const envelope = loadingEnvelopeOf(record);
    const info = confidenceInfo(record);
    const power = powerOf(record);
    return {
      equipmentId: record.equipmentId,
      vendorId: record.vendorId,
      vendorName: vendorNameOf(record.vendorId),
      model: record.model,
      category: record.category,
      confidence: info.confidence,
      sourceType: record.sourceType || null,
      sourceUrl: record.sourceUrl || null,
      sourceDate: record.sourceDate || null,
      groupKey: parsed.groupKey,
      basis: basisOf(record),
      capacity,
      envelope,
      power,
      // 原始参数：面板直接按原文展示，不做二次换算
      raw: {
        maxLengthMm: numOrNull(record.maxLengthMm),
        maxWidthMm: numOrNull(record.maxWidthMm),
        minLengthMm: numOrNull(record.minLengthMm),
        minWidthMm: numOrNull(record.minWidthMm),
        thicknessMinMm: numOrNull(record.thicknessMinMm),
        thicknessMaxMm: numOrNull(record.thicknessMaxMm),
        installedPowerKva: numOrNull(record.installedPowerKva),
        installedPowerKw: numOrNull(record.installedPowerKw),
        accuracyMm: numOrNull(record.accuracyMm),
        lineSpeedMMin: numOrNull(record.lineSpeedMMin),
        capacityValue: record.capacityValue === undefined ? null : record.capacityValue,
        capacityUnit: record.capacityUnit === undefined ? null : record.capacityUnit,
      },
      provenance: {
        confidence: info.confidence,
        confidenceLabel: info.label,
        confidenceWarning: info.warning,
        // score 是置信度的归一值（high=1 / medium=0.6 / low=0.2），供打分函数直接消费；
        // 未标注置信度按低置信处理（0.2），不是 0、也不是 1。
        score: info.score,
        sourceType: record.sourceType || null,
        sourceUrl: record.sourceUrl || null,
        sourceDate: record.sourceDate || null,
      },
    };
  });

  scoreCandidates(entries, weights, groupContext);

  // 组内排序（同组按 score 降序；null 分垫底；再按覆盖度、机型 id 稳定收敛）
  const groups = [];
  for (const [key, ctx] of groupContext) {
    const members = entries.filter((e) => e.groupKey === key);
    members.sort(compareEntries);
    members.forEach((m, i) => {
      m.groupRank = i + 1;
      m.groupSize = members.length;
      m.capacityComparable = ctx.capacityComparable;
      m.capacityReason = ctx.capacityReason;
      m.capacity.comparable = ctx.capacityComparable;
      m.capacity.ranked = ctx.capacityComparable;
      m.capacity.groupKey = key;
      m.capacity.groupSize = members.length;
      if (!ctx.capacityComparable) m.capacity.incomparableReason = ctx.capacityReason;
      m.capacity.groupRank = null;
    });
    // 产能名次单独算：按产能数值排（不是按综合分排），否则"产能排序表"会用综合分误导读者
    const capacityOrdered = members
      .filter((m) => m.capacity.value !== null)
      .slice()
      .sort((a, b) => (ctx.lowerIsBetter ? a.capacity.value - b.capacity.value : b.capacity.value - a.capacity.value) || String(a.equipmentId).localeCompare(String(b.equipmentId)));
    if (ctx.capacityComparable) {
      capacityOrdered.forEach((m, i) => {
        m.capacity.groupRank = i + 1;
      });
    }
    const best = members.length > 0 ? members[0].score : null;
    groups.push({
      key,
      basisText: ctx.group.basisText || (key === 'NO_CAPACITY' ? '产能未公布（厂商样本未给）' : '产能口径未能解析'),
      kindLabel: ctx.group.kindLabel,
      thicknessMm: ctx.group.thicknessMm,
      loadRatio: ctx.group.loadRatio,
      loadAreaCapM2: ctx.group.loadAreaCapM2,
      glassType: ctx.group.glassType,
      size: members.length,
      capacityComparable: ctx.capacityComparable,
      capacityReason: ctx.capacityReason,
      capacityUnit: ctx.unit,
      lowerIsBetter: ctx.lowerIsBetter,
      sameValue: ctx.sameValue,
      bestScore: best,
      bestEvidenceTier: members.length > 0 ? members[0].evidenceTier : 2,
      members,
    });
  }
  groups.sort((a, b) => {
    // 组间排序只用于版面呈现：证据档 → 组内最高分 → 组员数 → 口径键，全程不跨组比较分数含义
    if (a.bestEvidenceTier !== b.bestEvidenceTier) return a.bestEvidenceTier - b.bestEvidenceTier;
    const sa = a.bestScore === null ? -1 : a.bestScore;
    const sb = b.bestScore === null ? -1 : b.bestScore;
    if (Math.abs(sb - sa) > 1e-9) return sb - sa;
    if (b.size !== a.size) return b.size - a.size;
    return a.key.localeCompare(b.key);
  });

  const ranked = [];
  let rank = 0;
  for (const group of groups) {
    for (const member of group.members) {
      rank += 1;
      member.rank = rank;
      ranked.push(member);
    }
  }

  // 仅"可组内横比"的组进入产能排序表
  const capacityTable = groups
    .filter((g) => g.capacityComparable)
    .map((g) => ({
      groupKey: g.key,
      basisText: g.basisText,
      unit: g.capacityUnit,
      lowerIsBetter: g.lowerIsBetter,
      sameValue: g.sameValue,
      items: g.members
        .slice()
        .sort((a, b) => (a.capacity.groupRank === null ? 99 : a.capacity.groupRank) - (b.capacity.groupRank === null ? 99 : b.capacity.groupRank))
        .map((m) => ({
          equipmentId: m.equipmentId,
          vendorName: m.vendorName,
          model: m.model,
          value: m.capacity.value,
          unit: m.capacity.unit,
          formula: m.capacity.formula,
          groupRank: m.capacity.groupRank,
        })),
    }));

  const limit = numOrNull(filter.limit);
  const finalRanked = limit === null ? ranked : ranked.slice(0, limit);

  return {
    schemaVersion: SELECTION_SCHEMA_VERSION,
    category,
    categoryResolved: catStatus.resolved,
    // categoryKnown=false 时 ranked/excluded 一定为空，调用方必须读 reason 而不是把空表当结论
    categoryKnown: catStatus.known,
    reason: catStatus.reason,
    categoryMessage: catStatus.message,
    categoryStatus: catStatus.status,
    categoryAlias: catStatus.alias,
    availableCategories: catStatus.available,
    requirement: requirement
      ? {
          lengthMm: numOrNull(requirement.lengthMm),
          widthMm: numOrNull(requirement.widthMm),
          thicknessMm: numOrNull(requirement.thicknessMm),
        }
      : null,
    weights,
    ranked: finalRanked,
    groups,
    unverified,
    excluded,
    capacityTable,
    summary: {
      total: records.length,
      ranked: ranked.length,
      unverified: unverified.length,
      excluded: excluded.length,
      groups: groups.length,
      comparableGroups: capacityTable.length,
    },
    notes: [
      // 品类问题永远排在第一条：它决定整张表是否成立
      ...(catStatus.message ? [catStatus.message] : []),
      '产能只在同一口径组内排序：不同厂商的 thickness/装载率/单片面积前提不同，数字大小不可横比',
      '装载尺寸（maxLengthMm/maxWidthMm）是"能加工的最大玻璃"，不等于设备外形',
      'single 字段缺失一律标"未公布"，不回落为 0，也不静默排除；品类名不认识同样显式报 UNKNOWN_CATEGORY，不返回空表冒充结论',
    ],
  };
}

// 排序：证据分档优先（完整证据不被"只有一两项数据的机型"挤下去），再比分数，
// 再比覆盖度，最后按机型 id 字典序，保证多次调用顺序稳定（可复现）。
function compareEntries(a, b) {
  if (a.evidenceTier !== b.evidenceTier) return a.evidenceTier - b.evidenceTier;
  const sa = a.score === null ? -1 : a.score;
  const sb = b.score === null ? -1 : b.score;
  if (Math.abs(sb - sa) > 1e-9) return sb - sa;
  if (Math.abs(b.coverage - a.coverage) > 1e-9) return b.coverage - a.coverage;
  return String(a.equipmentId).localeCompare(String(b.equipmentId));
}

// ---------- 排除/不适配理由 ----------

// 从记录自身的事实推出"为什么它不能参与比较"。全部中文，且必须指向具体缺失字段。
export function explainExcluded(equipmentId, options = {}) {
  const record = equipmentById(equipmentId);
  if (!record) {
    return {
      equipmentId,
      found: false,
      excluded: true,
      codes: ['NOT_FOUND'],
      reason: '数据集中没有该机型记录',
      reasons: ['数据集中没有该机型记录'],
      notes: [],
    };
  }
  const codes = [];
  const reasons = [];
  const notes = [];
  const info = confidenceInfo(record);
  const includeLow = options.includeLow === true;

  // ① 装载长度缺失：利奥达的"最大弧度"、北玻的"型号宽度码"都从这里说清
  if (numOrNull(record.maxLengthMm) === null) {
    const noteText = String(record.notes || '');
    if (/弧度/.test(noteText)) {
      const arc = noteText.match(/最大弧度\s*(\d+)\s*mm/);
      codes.push('SIZE_UNKNOWN');
      reasons.push(
        `该记录未给出装载长度（利奥达官网只给最大弧度${arc ? ' ' + arc[1] + ' mm' : ''}，弧度是弯曲弧长方向的尺寸，不是装载长度），无法与装载长度需求比对`
      );
    } else if (/宽度码/.test(noteText)) {
      const code = noteText.match(/宽度码\s*([A-Z])\s*=\s*(\d+)\s*mm/);
      codes.push('SIZE_UNKNOWN');
      reasons.push(
        `样本只给型号宽度码${code ? `（${code[1]}=${code[2]} mm 可从型号读出）` : ''}，未给装载长度；宽度码不等于装载长边，长边须回查实机`
      );
    } else {
      codes.push('SIZE_UNKNOWN');
      reasons.push('装载长度未公布（缺失 ≠ 0），无法与装载长度需求比对');
    }
  }
  // ② 尺寸需求。逐轴补原因，但"长度未公布"若已在 ① 说清（弧度/宽度码）就不再重复一遍。
  const requirement = options.requirement || null;
  const pushReason = (text) => {
    if (!text) return;
    const lengthAlreadyExplained =
      /^长度未公布/.test(text) && reasons.some((r) => r.indexOf('装载长度') >= 0 && r.indexOf('未') >= 0);
    if (lengthAlreadyExplained) return;
    if (!reasons.includes(text)) reasons.push(text);
  };
  if (requirement) {
    const judged = evaluateSizeRequirement(record, requirement);
    if (judged.verdict === 'no-fit') {
      codes.push('SIZE_NO_FIT');
      for (const r of judged.reasons) pushReason(r);
    } else if (judged.verdict === 'unknown') {
      for (const r of judged.reasons) pushReason(r);
      if (!codes.includes('SIZE_UNKNOWN')) codes.push('SIZE_UNKNOWN');
    }
  }
  // ③ 置信度
  if (!includeLow && info.rank < CONFIDENCE_RANK.medium) {
    codes.push('LOW_CONFIDENCE');
    reasons.push(`来源为${record.sourceType || '未标注来源'}（置信度${info.label}），按 IMP-09 默认不进候选`);
  }
  // ④ 产能
  const capacity = normalizeCapacity(record);
  if (capacity.value === null) {
    codes.push('CAPACITY_NOT_COMPARABLE');
    notes.push(capacity.reason);
  } else {
    notes.push(`产能可按口径内比较：${capacity.value} ${capacity.unit}${capacity.formula ? `（${capacity.formula}）` : ''}`);
  }
  if (numOrNull(record.accuracyMm) === null) notes.push('精度未公布（缺失 ≠ 0）');

  const excluded = codes.some((c) => c === 'LOW_CONFIDENCE' || c === 'SIZE_NO_FIT' || c === 'SIZE_UNKNOWN');
  return {
    equipmentId: record.equipmentId,
    found: true,
    model: record.model,
    vendorName: vendorNameOf(record.vendorId),
    category: record.category,
    confidence: info.confidence,
    confidenceLabel: info.label,
    excluded,
    codes,
    reason: reasons.length > 0 ? reasons.join('；') : '字段齐全，未被排除',
    reasons,
    notes,
  };
}
