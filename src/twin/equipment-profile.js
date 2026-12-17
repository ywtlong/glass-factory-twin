// IMP-02 设备档案层（EquipmentProfile）纯逻辑
// 作用：把 src/config/vendor-params.generated.js 里的一条厂商快照记录包成可消费的档案对象，
// 并把"厂商给的口径"换算成孪生能用的量：节拍（秒/片）、装机功率（kW）、装载包络（m）、厚度区间（mm）。
// 设计依据：docs/2026-12-04-设备参数溯源驱动的孪生迭代改进计划.md 第 4 节 IMP-02、
// 第 10 节验收标准（数值可复算 / 不伪造 / 单文件回退）；数据口径见 docs/equipment-vendors/README.md。
//
// 三条口径铁律（写进代码而不是只写进文档）：
//   1. 字段缺失 ≠ 0。缺失代表"无厂商依据"，一律返回 null + reason，绝不填 0 或行业均值。
//   2. 产能口径不可混用。厂商的"炉/小时"都带前提（玻璃品种、厚度、装载率、单片面积、工位数），
//      本模块把前提解析成结构化 condition 随值一起返回；不同型号不同前提的节拍不得互相比大小。
//   3. 装载尺寸 ≠ 设备外形。envelopeM() 返回的 loadingEnvelope 只能用于判断"玻璃能不能进设备"，
//      设备外形（machineFootprint）厂商资料未给，固定返回 null。
//
// 置信度闸门（与数据集使用规则一致，见 README 第 5 节）：
//   · high   默认可用；
//   · medium 必须显式 opt-in（opts.allowConfidence 里带上 'medium'）才可用于推算，否则返回
//            reason='MEDIUM_CONFIDENCE_OPT_IN'；
//   · low    永远禁止用于参数推算（二手设备页只能做量级 sanity check），返回 reason='LOW_CONFIDENCE'。
// 约束：纯逻辑，零 THREE、零 DOM、零时钟读取（不调 Date.now）、不读写文件、不发网络请求。

import { VENDOR_PARAMS, SOURCE_SHA256, GENERATOR } from '../config/vendor-params.generated.js';
import { basisLabel, basisToSourceLevelMap } from '../config/param-basis.js';

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

// 装机容量 kVA → kW 的功率因数：**显式假设**，不是厂商数据。
// 语义：kVA 是视在功率、kW 是有功功率，二者只在功率因数确定时才可互换。
// 0.8 是工业配电常用取值，仅用于"没有厂商 kW 数据时给一个可解释的上限参考"。
export const DEFAULT_POWER_FACTOR = 0.8;

// 典型原片尺寸（mm）：2440 宽 × 3660 长（国内浮法玻璃常用原片规格）。
// 只作为"每炉片数"的换算基数传入，绝不在函数体里硬编码；调用方可用 opts 覆盖。
export const DEFAULT_TYPICAL_SHEET_LENGTH_MM = 3660;
export const DEFAULT_TYPICAL_SHEET_WIDTH_MM = 2440;

// 产能口径类型。厂商资料里出现四种写法，换算规则完全不同，必须先分类再换算。
export const CAPACITY_KINDS = Object.freeze({
  FURNACE_PER_HOUR: 'FURNACE_PER_HOUR', // 炉/小时、炉次/小时
  SECONDS_PER_CYCLE: 'SECONDS_PER_CYCLE', // 秒/炉、秒/周期
  AREA_PER_HOUR: 'AREA_PER_HOUR', // 平方米/小时
  SHEETS_PER_HOUR: 'SHEETS_PER_HOUR', // 片/小时（数据集口径表列明的第三类；F-27 收编，见 capacity.js 委托）
  UNKNOWN: 'UNKNOWN',
});

// 无法给出数值时的机器码。界面按码做提示，不解析中文。
export const PROFILE_REASONS = Object.freeze({
  PROFILE_NOT_FOUND: 'PROFILE_NOT_FOUND',
  LOW_CONFIDENCE: 'LOW_CONFIDENCE',
  MEDIUM_CONFIDENCE_OPT_IN: 'MEDIUM_CONFIDENCE_OPT_IN',
  NO_VENDOR_CAPACITY: 'NO_VENDOR_CAPACITY',
  NO_VENDOR_POWER: 'NO_VENDOR_POWER',
  NO_VENDOR_LOADING_SIZE: 'NO_VENDOR_LOADING_SIZE',
  NO_VENDOR_FOOTPRINT: 'NO_VENDOR_FOOTPRINT',
  NO_VENDOR_THICKNESS: 'NO_VENDOR_THICKNESS',
  NO_SHEETS_PER_CYCLE: 'NO_SHEETS_PER_CYCLE',
  INVALID_POWER_FACTOR: 'INVALID_POWER_FACTOR',
  INVALID_TYPICAL_SHEET: 'INVALID_TYPICAL_SHEET',
});

export const DEFAULT_ACCEPTED_CONFIDENCE = Object.freeze(['high']);

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const num = (value) => (Number.isFinite(value) ? value : null);

const round = (value, digits = 1) => {
  if (!Number.isFinite(value)) return null;
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

// 按分隔符切分，但不切括号内部（括号里的分号属于同一个前提说明，不能当成分隔）。
const splitTopLevel = (text, sep) => {
  if (typeof text !== 'string' || text === '') return [];
  const out = [];
  let depth = 0;
  let buf = '';
  for (const ch of text) {
    if (ch === '(' || ch === '（') depth += 1;
    else if (ch === ')' || ch === '）') depth = Math.max(0, depth - 1);
    if (ch === sep && depth === 0) {
      out.push(buf.trim());
      buf = '';
      continue;
    }
    buf += ch;
  }
  out.push(buf.trim());
  return out.filter((item) => item !== '');
};

const extractParen = (text) => {
  if (typeof text !== 'string') return '';
  const m = /[(（]([\s\S]*)[)）]/.exec(text);
  return m ? m[1].trim() : '';
};

// 解析 "22-24" / "15" / "1640;1500" 里的一段数值为区间。
// 逗号/波浪线写法的区间（如 "22~24"、"11–13"）一并支持。
const parseRange = (text) => {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/[,，]/g, '').trim();
  const m = /(\d+(?:\.\d+)?)\s*(?:[-~–—至]\s*(\d+(?:\.\d+)?))?/.exec(cleaned);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] === undefined ? a : Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  return { min, max, nominal: round((min + max) / 2, 2), raw: text.trim() };
};

// 把厂商产能前提解析成结构化条件。解析不出来就留 null —— 不猜。
export function parseCondition(text) {
  const raw = typeof text === 'string' ? text.trim() : '';
  const condition = {
    raw,
    glassType: null,
    thicknessMm: null,
    loadingRatio: null,
    maxSheetAreaM2: null,
    singleStation: false,
    pieceSizeMm: null,
    sheetType: null,
    sealing: null,
    series: null,
  };
  if (raw === '') return condition;

  const glass = /(白玻|超白|Low-E|LOW-E|low-e|三银)/.exec(raw);
  if (glass) {
    const g = glass[1];
    condition.glassType = /low-e/i.test(g) ? 'Low-E' : g;
  }
  const th = /(\d+(?:\.\d+)?)\s*mm/i.exec(raw);
  if (th) condition.thicknessMm = Number(th[1]);
  const load = /(\d+(?:\.\d+)?)\s*%\s*装载/.exec(raw);
  if (load) condition.loadingRatio = Number(load[1]) / 100;
  const area = /单片\s*[≤<]?\s*(\d+(?:\.\d+)?)\s*(?:㎡|m²|m2|平方米)/i.exec(raw);
  if (area) condition.maxSheetAreaM2 = Number(area[1]);
  condition.singleStation = /单工位/.test(raw);
  const size = /(\d{3,5})\s*[×xX*]\s*(\d{3,5})/.exec(raw);
  if (size) {
    const a = Number(size[1]);
    const b = Number(size[2]);
    condition.pieceSizeMm = { lengthMm: Math.max(a, b), widthMm: Math.min(a, b), raw: size[0] };
  }
  const sheetType = /(双中空|三玻|单中空|夹胶|中空)/.exec(raw);
  if (sheetType) condition.sheetType = sheetType[1];
  const sealing = /(热熔胶|硅酮|聚硫|丁基)/.exec(raw);
  if (sealing) condition.sealing = sealing[1];
  const series = /(标准系列|高端系列|顶级系列)/.exec(raw);
  if (series) condition.series = series[1];
  return condition;
}

// 条件转中文短语（进 assumption，让"这个秒数是在什么前提下算的"跟着值一起走）。
export function describeCondition(condition) {
  if (!isPlainObject(condition)) return null;
  const parts = [];
  if (condition.series) parts.push(condition.series);
  if (condition.glassType) parts.push(condition.glassType);
  if (Number.isFinite(condition.thicknessMm)) parts.push(`${condition.thicknessMm} mm 厚`);
  if (Number.isFinite(condition.loadingRatio)) parts.push(`${Math.round(condition.loadingRatio * 100)}% 装载`);
  if (condition.sheetType) parts.push(condition.sheetType);
  if (condition.pieceSizeMm) parts.push(`单片 ${condition.pieceSizeMm.lengthMm}×${condition.pieceSizeMm.widthMm} mm`);
  if (condition.sealing) parts.push(condition.sealing);
  if (Number.isFinite(condition.maxSheetAreaM2)) parts.push(`单片≤${condition.maxSheetAreaM2} ㎡`);
  if (condition.singleStation) parts.push('单工位');
  return parts.length > 0 ? parts.join('、') : (condition.raw || null);
}

// 产能单位分类。先判类型再换算，绝不对未知单位瞎套 3600。
const classifyKind = (head) => {
  const text = typeof head === 'string' ? head.replace(/\s/g, '') : '';
  if (/^(炉|炉次)\/小时|^(炉|炉次)\/h$/i.test(text)) return CAPACITY_KINDS.FURNACE_PER_HOUR;
  if (/^秒\/(周期|炉|件|片)/.test(text)) return CAPACITY_KINDS.SECONDS_PER_CYCLE;
  if (/^(平方米|平方|㎡|m2|m²)\/小时/i.test(text)) return CAPACITY_KINDS.AREA_PER_HOUR;
  if (/^片\/(小时|h)$/i.test(text)) return CAPACITY_KINDS.SHEETS_PER_HOUR;
  return CAPACITY_KINDS.UNKNOWN;
};

// 取单位串的首段（分号分段）并去掉括号前提，只留"单位头"。
const splitUnitHead = (rawUnit) => (splitTopLevel(rawUnit, ';')[0] || '').replace(/[(（][\s\S]*$/, '').trim();

// 只做单位分类（不看数值）：容量单位 → CAPACITY_KINDS。
// parseCapacity 与下游 capacity.js（F-27 委托）共用这一套分类，避免"capacity 侧再写一遍单位正则"。
export function classifyCapacityUnit(capacityUnit) {
  const raw = typeof capacityUnit === 'string' ? capacityUnit.trim() : '';
  if (raw === '') return CAPACITY_KINDS.UNKNOWN;
  return classifyKind(splitUnitHead(raw));
}

// 把 capacityValue 的顶层数值段逐段解析成区间（与 parseCapacity 共用 splitTopLevel/parseRange 原语）。
// 供只需要数值包络的旧调用方（capacity.js 的 parseCapacityValue 兼容层）委托，避免第二套数字解析。
export function parseCapacityRanges(capacityValue) {
  const raw = capacityValue === undefined || capacityValue === null ? '' : String(capacityValue).trim();
  if (raw === '') return [];
  const out = [];
  for (const seg of splitTopLevel(raw, ';')) {
    const range = parseRange(seg);
    if (range !== null) out.push({ raw: seg, range });
  }
  return out;
}

// 把一条快照记录的 capacityValue / capacityUnit 解析成结构化口径。
// 例：capacityValue="22-24"，capacityUnit="炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)"
//   → kind=FURNACE_PER_HOUR，primary.perHour={min:22,max:24,nominal:23}，
//     primary.condition={glassType:'白玻',thicknessMm:5,loadingRatio:0.65}，
//     alternatives=[{perHour:{15..20}, condition:{glassType:'Low-E',thicknessMm:5}}]
export function parseCapacity(record) {
  const rawValue = record && record.capacityValue !== undefined && record.capacityValue !== null
    ? String(record.capacityValue).trim()
    : '';
  const rawUnit = record && typeof record.capacityUnit === 'string' ? record.capacityUnit.trim() : '';
  const result = {
    kind: CAPACITY_KINDS.UNKNOWN,
    rawValue,
    rawUnit,
    head: '',
    premiseRaw: '',
    primary: null,
    alternatives: [],
    valueSegments: [],
    warnings: [],
  };
  if (rawUnit === '') {
    result.warnings.push({ code: 'NO_CAPACITY_UNIT', message: '厂商资料未给出产能单位，无法换算' });
    return result;
  }

  const unitSegments = splitTopLevel(rawUnit, ';');
  result.head = splitUnitHead(rawUnit);
  result.kind = classifyKind(result.head);
  result.premiseRaw = extractParen(unitSegments[0] || '');
  result.valueSegments = splitTopLevel(rawValue, ';');

  if (result.kind === CAPACITY_KINDS.UNKNOWN) {
    result.warnings.push({
      code: 'UNKNOWN_CAPACITY_KIND',
      message: `产能单位 ${JSON.stringify(rawUnit)} 不在已知换算规则内（炉/小时、秒/周期、平方米/小时），不做换算`,
    });
    return result;
  }

  // 主口径：单位第一段 + 数值第一段
  const primaryRange = parseRange(result.valueSegments[0] || '');
  if (primaryRange === null) {
    result.warnings.push({ code: 'NO_CAPACITY_VALUE', message: '厂商资料未给出产能数值，无法换算' });
    return result;
  }
  result.primary = {
    condition: parseCondition(result.premiseRaw),
    range: primaryRange,
  };
  if (result.kind === CAPACITY_KINDS.FURNACE_PER_HOUR) result.primary.perHour = primaryRange;
  if (result.kind === CAPACITY_KINDS.SECONDS_PER_CYCLE) result.primary.seconds = primaryRange;
  if (result.kind === CAPACITY_KINDS.AREA_PER_HOUR) result.primary.areaPerHour = primaryRange;
  if (result.kind === CAPACITY_KINDS.SHEETS_PER_HOUR) result.primary.sheetsPerHour = primaryRange;

  // 备选口径：单位里的第二段起（形如 "15-20(Low-E5mm)"），每段自带数值与前提。
  const unitAlternatives = unitSegments.slice(1);
  for (const seg of unitAlternatives) {
    const range = parseRange(seg);
    if (range === null) {
      result.alternatives.push({
        raw: seg,
        condition: parseCondition(extractParen(seg)),
        range: null,
        note: '该条件下厂商未给出数值',
      });
      continue;
    }
    // 备选口径的前提：优先取括号内说明，括号内为空时整段文字就是前提（如「三玻26秒」）。
    const altConditionText = extractParen(seg) || seg;
    const alt = {
      raw: seg,
      condition: parseCondition(altConditionText),
      range,
    };
    if (result.kind === CAPACITY_KINDS.FURNACE_PER_HOUR) alt.perHour = range;
    if (result.kind === CAPACITY_KINDS.SECONDS_PER_CYCLE) alt.seconds = range;
    if (result.kind === CAPACITY_KINDS.AREA_PER_HOUR) alt.areaPerHour = range;
    if (result.kind === CAPACITY_KINDS.SHEETS_PER_HOUR) alt.sheetsPerHour = range;
    result.alternatives.push(alt);
  }

  // 数值段多于"单位段"承载的条件数：说明厂商给了多个数值但没说明各自前提（如光伏连续炉）。
  const extraValues = result.valueSegments.slice(1 + unitAlternatives.length);
  for (const seg of extraValues) {
    result.alternatives.push({
      raw: seg,
      condition: null,
      range: parseRange(seg),
      note: '厂商给出第二个产能数值但未说明对应前提，不做采用',
    });
    result.warnings.push({
      code: 'PREMISE_AMBIGUOUS',
      message: `产能数值 ${seg} 缺少对应前提说明，未纳入换算`,
    });
  }

  return result;
}

// ---------------------------------------------------------------------------
// 索引
// ---------------------------------------------------------------------------

const EQUIPMENT_INDEX = new Map((VENDOR_PARAMS.equipment || []).map((item) => [item.equipmentId, item]));
const VENDOR_INDEX = new Map((VENDOR_PARAMS.vendors || []).map((item) => [item.vendorId, item]));

// ---------------------------------------------------------------------------
// 档案对象
// ---------------------------------------------------------------------------

// 建档案：找不到返回 null（不抛异常，更不造假档案）。
// opts 目前只用于将来扩展（例如强制指定 vendorId），不改变字段语义。
export function createProfile(equipmentId, opts = {}) {
  const key = typeof equipmentId === 'string' ? equipmentId.trim() : '';
  if (key === '') return null;
  const rec = EQUIPMENT_INDEX.get(key);
  if (!rec) return null;
  const vendor = VENDOR_INDEX.get(rec.vendorId) || null;

  const maxLengthMm = num(rec.maxLengthMm);
  const maxWidthMm = num(rec.maxWidthMm);
  const profile = {
    id: rec.equipmentId,
    equipmentId: rec.equipmentId,
    vendorId: rec.vendorId || null,
    vendorName: vendor ? vendor.nameCn : null,
    vendorNameEn: vendor ? vendor.nameEn : null,
    category: rec.category || null,
    model: rec.model || null,
    confidence: rec.confidence || null,
    sourceUrl: rec.sourceUrl || null,
    sourceType: rec.sourceType || null,
    sourceDate: rec.sourceDate || null,
    retrievalRound: rec.retrievalRound === undefined ? null : rec.retrievalRound,
    capacity: parseCapacity(rec),
    // 功率：kVA 与 kW 分开存，绝不在档案里就把两者合并（换算发生在 powerKw 里，带假设）。
    power: {
      installedPowerKva: num(rec.installedPowerKva),
      installedPowerKw: num(rec.installedPowerKw),
    },
    // 尺寸：max* 是装载能力（能加工多大），不是机器外形。
    size: {
      maxLengthMm,
      maxWidthMm,
      minLengthMm: num(rec.minLengthMm),
      minWidthMm: num(rec.minWidthMm),
      maxAreaM2: maxLengthMm !== null && maxWidthMm !== null
        ? round((maxLengthMm * maxWidthMm) / 1e6, 3)
        : null,
    },
    // 厚度：单片可加工厚度；中空/夹胶总厚度在 notes 里，不可用本字段代替。
    thickness: {
      minMm: num(rec.thicknessMinMm),
      maxMm: num(rec.thicknessMaxMm),
    },
    extras: {
      lineSpeedMMin: num(rec.lineSpeedMMin),
      lineLengthM: num(rec.lineLengthM),
      accuracyMm: num(rec.accuracyMm),
      weightKg: num(rec.weightKg),
      designPressureMpa: num(rec.designPressureMpa),
      operatingPressureMpa: num(rec.operatingPressureMpa),
      designTempC: num(rec.designTempC),
      operatingTempC: num(rec.operatingTempC),
      cycleTimeH: num(rec.cycleTimeH),
    },
    notes: rec.notes || null,
    provenance: {
      schemaVersion: VENDOR_PARAMS.schemaVersion,
      retrievedAt: VENDOR_PARAMS.retrievedAt,
      retrievedAtRound2: VENDOR_PARAMS.retrievedAtRound2 || null,
      sourceSha256: SOURCE_SHA256,
      generator: GENERATOR,
      sourceType: rec.sourceType || null,
      confidence: rec.confidence || null,
      // 档案数据都是厂商快照推算，对应来源等级 FITTED（显式映射，不改 SOURCE_LEVELS）。
      basisSourceLevel: basisToSourceLevelMap.VENDOR,
      note: opts.note || null,
    },
  };

  // 便于"档案对象直接调派生方法"的写法；派生逻辑仍在下面的纯函数里，方法只是转发。
  profile.derived = Object.freeze({
    cycleSeconds: (o) => cycleSeconds(profile, o),
    powerKw: (o) => powerKw(profile, o),
    envelopeM: (o) => envelopeM(profile, o),
    thicknessRangeMm: (o) => thicknessRangeMm(profile, o),
  });
  return profile;
}

// 按条件列档案（供选型/守卫枚举用，不做任何派生）。
export function listProfiles(filter = {}) {
  const f = isPlainObject(filter) ? filter : {};
  const out = [];
  for (const item of VENDOR_PARAMS.equipment || []) {
    if (f.category && item.category !== f.category) continue;
    if (f.vendorId && item.vendorId !== f.vendorId) continue;
    if (f.confidence && item.confidence !== f.confidence) continue;
    const p = createProfile(item.equipmentId);
    if (p) out.push(p);
  }
  return out;
}

const ensureProfile = (profileOrId) => {
  if (typeof profileOrId === 'string') return createProfile(profileOrId);
  if (isPlainObject(profileOrId) && typeof profileOrId.id === 'string' && isPlainObject(profileOrId.provenance)) {
    return profileOrId;
  }
  return null;
};

const normalizeAccepted = (allowConfidence) => {
  if (typeof allowConfidence === 'string') return [allowConfidence.trim().toLowerCase()].filter(Boolean);
  if (Array.isArray(allowConfidence)) {
    return allowConfidence.map((item) => String(item).trim().toLowerCase()).filter(Boolean);
  }
  return DEFAULT_ACCEPTED_CONFIDENCE;
};

// 置信度闸门：low 永远拒绝；medium 需显式 opt-in；缺失置信度按 low 处理（fail-closed）。
const confidenceGate = (profile, opts) => {
  const conf = typeof profile.confidence === 'string' ? profile.confidence.trim().toLowerCase() : 'low';
  if (conf === 'low' || conf === '') {
    return {
      reason: PROFILE_REASONS.LOW_CONFIDENCE,
      message: 'low 置信来源（二手设备页等）禁止用于参数推算，只能做量级 sanity check',
    };
  }
  const accepted = normalizeAccepted(opts ? opts.allowConfidence : undefined);
  if (!accepted.includes(conf)) {
    return {
      reason: PROFILE_REASONS.MEDIUM_CONFIDENCE_OPT_IN,
      message: `${conf} 置信记录需显式 opt-in（opts.allowConfidence 带上 '${conf}'）后才可用于推算，默认只消费 high`,
    };
  }
  return null;
};

const provenanceOf = (profile) => ({
  schemaVersion: profile.provenance.schemaVersion,
  sourceSha256: profile.provenance.sourceSha256,
  retrievedAt: profile.provenance.retrievedAt,
  sourceType: profile.provenance.sourceType,
  confidence: profile.provenance.confidence,
  sourceUrl: profile.sourceUrl,
  basisSourceLevel: basisToSourceLevelMap.VENDOR,
});

// ---------------------------------------------------------------------------
// 节拍：把三种产能口径统一换算成秒
// ---------------------------------------------------------------------------

// 每炉（每周期）片数：优先取显式入参，其次按厂商给出的单片面积上限，最后按装载尺寸派生。
// 装载尺寸派生公式（显式用典型原片尺寸，不在函数体里硬编码）：
//   floor(maxLengthMm / 典型原片长) × floor(maxWidthMm / 典型原片宽)
const resolveSheetsPerCycle = (profile, opts, condition) => {
  const o = isPlainObject(opts) ? opts : {};
  if (Number.isFinite(o.sheetsPerCycle) && o.sheetsPerCycle > 0) {
    return { sheets: Math.floor(o.sheetsPerCycle), source: 'EXPLICIT', detail: '调用方显式指定每炉片数' };
  }
  const sheetLengthMm = Number.isFinite(o.typicalSheetLengthMm)
    ? o.typicalSheetLengthMm
    : DEFAULT_TYPICAL_SHEET_LENGTH_MM;
  const sheetWidthMm = Number.isFinite(o.typicalSheetWidthMm)
    ? o.typicalSheetWidthMm
    : DEFAULT_TYPICAL_SHEET_WIDTH_MM;
  if (!(sheetLengthMm > 0) || !(sheetWidthMm > 0)) {
    return { sheets: null, source: 'INVALID_TYPICAL_SHEET', reason: PROFILE_REASONS.INVALID_TYPICAL_SHEET };
  }
  // 单片面积上限 + 单工位：厂商口径本身就是"一炉一片"，不需要再按尺寸铺排。
  if (isPlainObject(condition) && Number.isFinite(condition.maxSheetAreaM2) && condition.singleStation) {
    return {
      sheets: 1,
      source: 'SHEET_AREA_LIMIT',
      detail: `厂商口径为单工位、单片≤${condition.maxSheetAreaM2} ㎡，按每炉 1 片计`,
    };
  }
  const L = profile.size.maxLengthMm;
  const W = profile.size.maxWidthMm;
  if (!Number.isFinite(L) || !Number.isFinite(W)) {
    return {
      sheets: null,
      source: 'NO_LOADING_SIZE',
      reason: PROFILE_REASONS.NO_SHEETS_PER_CYCLE,
    };
  }
  const alongLength = Math.floor(L / sheetLengthMm);
  const alongWidth = Math.floor(W / sheetWidthMm);
  const raw = alongLength * alongWidth;
  if (raw >= 1) {
    return {
      sheets: raw,
      source: 'LOADING_ENVELOPE',
      detail: `装载 ${L}×${W} mm ÷ 典型原片 ${sheetLengthMm}×${sheetWidthMm} mm，长边 ${alongLength} 片 × 短边 ${alongWidth} 片`,
    };
  }
  // 装载包络放不下整张典型原片：炉内至少要装 1 片（现场按成品尺寸切小片进炉），
  // 这里按 1 片计并在 warnings 里披露"节拍偏保守"，而不是返回 0 片把节拍算成无穷大。
  return {
    sheets: 1,
    source: 'LOADING_ENVELOPE_CLAMPED',
    clamped: true,
    detail: `装载 ${L}×${W} mm 放不下整张典型原片 ${sheetLengthMm}×${sheetWidthMm} mm，按每炉 1 片计`,
  };
};

const cycleResult = (profile, fields) => ({
  basis: 'VENDOR',
  basisLabel: basisLabel('VENDOR'),
  available: fields.available === true,
  value: fields.value === undefined ? null : fields.value,
  unit: fields.unit || null,
  valueRange: fields.valueRange || null,
  perCycleS: fields.perCycleS || null,
  sheetsPerCycle: fields.sheetsPerCycle === undefined ? null : fields.sheetsPerCycle,
  capacityKind: fields.capacityKind || (profile.capacity ? profile.capacity.kind : null),
  capacityPerHour: fields.capacityPerHour || null,
  condition: fields.condition || null,
  conditionText: fields.condition ? describeCondition(fields.condition) : null,
  alternatives: fields.alternatives || [],
  assumption: fields.assumption || null,
  assumptionCodes: fields.assumptionCodes || [],
  warnings: fields.warnings || [],
  formula: fields.formula || null,
  reason: fields.reason || null,
  message: fields.message || null,
  confidence: profile.confidence,
  equipmentId: profile.equipmentId,
  provenance: provenanceOf(profile),
});

// 炉节拍（秒/片 或 原生单位的秒数）。
// 关键口径：厂商给的是"炉/小时"，秒/炉 = 3600 / 炉每小时；秒/片 = 秒/炉 / 每炉片数。
// 每炉片数由装载尺寸与典型原片尺寸派生，典型原片尺寸必须由调用方/opts 传入。
export function cycleSeconds(profileOrId, opts = {}) {
  const profile = ensureProfile(profileOrId);
  if (!profile) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      value: null,
      unit: null,
      valueRange: null,
      perCycleS: null,
      sheetsPerCycle: null,
      capacityKind: null,
      condition: null,
      assumption: null,
      assumptionCodes: [],
      alternatives: [],
      warnings: [],
      reason: PROFILE_REASONS.PROFILE_NOT_FOUND,
      message: '未找到设备档案，无厂商依据',
      equipmentId: null,
      confidence: null,
      provenance: null,
    };
  }
  const gate = confidenceGate(profile, opts);
  if (gate) {
    return cycleResult(profile, { reason: gate.reason, message: gate.message });
  }
  const cap = profile.capacity;
  if (!cap || cap.kind === CAPACITY_KINDS.UNKNOWN || !cap.primary) {
    return cycleResult(profile, {
      reason: PROFILE_REASONS.NO_VENDOR_CAPACITY,
      message: '该型号厂商资料未给出可换算的产能，无厂商依据（不填默认值）',
    });
  }
  const condition = cap.primary.condition;
  const conditionText = describeCondition(condition);
  const warnings = (cap.warnings || []).map((w) => ({ ...w }));

  if (cap.kind === CAPACITY_KINDS.FURNACE_PER_HOUR) {
    const perHour = cap.primary.perHour;
    const sheetInfo = resolveSheetsPerCycle(profile, opts, condition);
    if (!Number.isFinite(sheetInfo.sheets) || sheetInfo.sheets <= 0) {
      return cycleResult(profile, {
        reason: PROFILE_REASONS.NO_SHEETS_PER_CYCLE,
        message: '厂商资料既未给出装载尺寸，也未给出单片面积上限，无法换算每炉片数',
        condition,
        capacityPerHour: perHour,
        warnings,
      });
    }
    if (sheetInfo.clamped) {
      warnings.push({
        code: 'SHEETS_CLAMPED_TO_ONE',
        message: `${sheetInfo.detail}，节拍偏保守`,
      });
    }
    // 炉每小时越大 → 单炉秒数越短，所以 min/max 要反着对应。
    const furnaceCycle = {
      min: round(3600 / perHour.max, 1),
      nominal: round(3600 / perHour.nominal, 1),
      max: round(3600 / perHour.min, 1),
    };
    const value = round(furnaceCycle.nominal / sheetInfo.sheets, 1);
    const valueRange = {
      min: round(furnaceCycle.min / sheetInfo.sheets, 1),
      max: round(furnaceCycle.max / sheetInfo.sheets, 1),
    };
    // 口径不一致时只警告、不外推：厂商产能是特定前提下的样本，
    // 按装载率/厚度线性外推会把"厂商样本"变成"编造值"，这里宁可不给。
    if (isPlainObject(opts)) {
      if (Number.isFinite(opts.loadingRatio) && Number.isFinite(condition.loadingRatio)
        && Math.abs(opts.loadingRatio - condition.loadingRatio) > 1e-9) {
        warnings.push({
          code: 'LOADING_RATIO_MISMATCH',
          message: `厂商产能前提为 ${Math.round(condition.loadingRatio * 100)}% 装载，传入 ${Math.round(opts.loadingRatio * 100)}%；本函数不做线性外推`,
        });
      }
      if (Number.isFinite(opts.thicknessMm) && Number.isFinite(condition.thicknessMm)
        && opts.thicknessMm !== condition.thicknessMm) {
        warnings.push({
          code: 'THICKNESS_MISMATCH',
          message: `厂商产能前提为 ${condition.thicknessMm} mm 玻璃，传入 ${opts.thicknessMm} mm；节拍随厚度变化，本函数不做外推`,
        });
      }
    }
    const assumptions = [
      `厂商产能 ${perHour.min === perHour.max ? perHour.min : `${perHour.min}–${perHour.max}`} 炉/h（${conditionText || '前提厂商未说明'}）`,
      `每炉 ${sheetInfo.sheets} 片：${sheetInfo.detail}`,
      '换算：秒/炉 = 3600 ÷ 炉每小时；秒/片 = 秒/炉 ÷ 每炉片数',
    ];
    return cycleResult(profile, {
      available: true,
      value,
      unit: 's/片',
      valueRange,
      perCycleS: furnaceCycle,
      sheetsPerCycle: sheetInfo.sheets,
      capacityPerHour: perHour,
      condition,
      alternatives: cap.alternatives,
      assumption: assumptions.join('；'),
      assumptionCodes: ['FURNACE_PER_HOUR', `SHEETS_${sheetInfo.source}`],
      warnings,
      formula: '3600 / 炉每小时 / 每炉片数',
      message: null,
    });
  }

  if (cap.kind === CAPACITY_KINDS.SECONDS_PER_CYCLE) {
    const seconds = cap.primary.seconds;
    const isPerFurnace = /秒\/炉/.test(cap.head);
    // "秒/周期" 且为中空线：一个周期就是一件中空成品，按 1 件计；
    // "秒/炉" 但厂商没给装载尺寸：每炉片数未知，只能给秒/炉，不硬折成单片。
    const sheets = isPerFurnace
      ? (Number.isFinite(profile.size.maxLengthMm) && Number.isFinite(profile.size.maxWidthMm)
        ? resolveSheetsPerCycle(profile, opts, condition).sheets
        : null)
      : 1;
    const assumptions = [
      `厂商直接给出 ${seconds.min === seconds.max ? seconds.min : `${seconds.min}–${seconds.max}`} ${isPerFurnace ? '秒/炉' : '秒/周期'}（${conditionText || '前提厂商未说明'}）`,
    ];
    if (sheets === null) {
      assumptions.push('厂商未给出装载尺寸，每炉片数未知，故只给秒/炉，不折算单片');
    } else if (!isPerFurnace) {
      assumptions.push('一个周期 = 一件成品，按 1 件计');
    }
    return cycleResult(profile, {
      available: true,
      value: round(seconds.nominal, 1),
      unit: isPerFurnace ? 's/炉' : 's/件',
      valueRange: { min: round(seconds.min, 1), max: round(seconds.max, 1) },
      perCycleS: { min: round(seconds.min, 1), nominal: round(seconds.nominal, 1), max: round(seconds.max, 1) },
      sheetsPerCycle: sheets,
      condition,
      alternatives: cap.alternatives,
      assumption: assumptions.join('；'),
      assumptionCodes: [isPerFurnace ? 'SECONDS_PER_FURNACE' : 'SECONDS_PER_CYCLE'],
      warnings,
      formula: isPerFurnace ? '直接取厂商秒/炉' : '直接取厂商秒/周期',
      message: null,
    });
  }

  if (cap.kind === CAPACITY_KINDS.AREA_PER_HOUR) {
    const areaPerHour = cap.primary.areaPerHour;
    const o = isPlainObject(opts) ? opts : {};
    const pieceAreaM2 = Number.isFinite(o.pieceAreaM2)
      ? o.pieceAreaM2
      : round((DEFAULT_TYPICAL_SHEET_LENGTH_MM * DEFAULT_TYPICAL_SHEET_WIDTH_MM) / 1e6, 3);
    if (!(pieceAreaM2 > 0)) {
      return cycleResult(profile, {
        reason: PROFILE_REASONS.NO_SHEETS_PER_CYCLE,
        message: '按面积口径换算需要单片面积，传入的 pieceAreaM2 非法',
        condition,
        capacityPerHour: areaPerHour,
        warnings,
      });
    }
    const value = (pieceAreaM2 * 3600) / areaPerHour.nominal;
    const valueRange = {
      min: round((pieceAreaM2 * 3600) / areaPerHour.max, 1),
      max: round((pieceAreaM2 * 3600) / areaPerHour.min, 1),
    };
    return cycleResult(profile, {
      available: true,
      value: round(value, 1),
      unit: 's/片',
      valueRange,
      perCycleS: { min: valueRange.min, nominal: round(value, 1), max: valueRange.max },
      sheetsPerCycle: 1,
      capacityPerHour: areaPerHour,
      condition,
      alternatives: cap.alternatives,
      assumption: [
        `厂商产能 ${areaPerHour.min === areaPerHour.max ? areaPerHour.min : `${areaPerHour.min}–${areaPerHour.max}`} ㎡/h（${conditionText || '前提厂商未说明'}）`,
        `单片面积按 ${pieceAreaM2} ㎡ 计`,
        '换算：秒/片 = 单片面积 × 3600 ÷ ㎡每小时',
      ].join('；'),
      assumptionCodes: ['AREA_PER_HOUR'],
      warnings,
      formula: '单片面积 × 3600 / ㎡每小时',
      message: null,
    });
  }

  if (cap.kind === CAPACITY_KINDS.SHEETS_PER_HOUR) {
    const sheets = cap.primary.sheetsPerHour;
    const nom = round(3600 / sheets.nominal, 1);
    const min = round(3600 / sheets.max, 1);
    const max = round(3600 / sheets.min, 1);
    return cycleResult(profile, {
      available: true,
      value: nom,
      unit: 's/片',
      valueRange: { min, max },
      perCycleS: { min, nominal: nom, max },
      sheetsPerCycle: 1,
      capacityPerHour: sheets,
      condition,
      alternatives: cap.alternatives,
      assumption: [
        `厂商直接给出 ${sheets.min === sheets.max ? sheets.min : `${sheets.min}–${sheets.max}`} 片/h（${conditionText || '前提厂商未说明'}）`,
        '换算：秒/片 = 3600 ÷ 片每小时',
      ].join('；'),
      assumptionCodes: ['SHEETS_PER_HOUR'],
      warnings,
      formula: '3600 / 片每小时',
      message: null,
    });
  }

  return cycleResult(profile, {
    reason: PROFILE_REASONS.NO_VENDOR_CAPACITY,
    message: '产能口径不在已知换算规则内，无厂商依据',
    warnings,
  });
}

// ---------------------------------------------------------------------------
// 装机功率：kVA ≠ kW
// ---------------------------------------------------------------------------

// 返回 kW。规则：
//   · 厂商直接给 kW   → 用原值，assumed=false；
//   · 只有 kVA        → kVA × 功率因数（默认 0.8，显式假设），assumed=true；
//   · 两者都没有      → value=null（**不填 0**），reason='NO_VENDOR_POWER'。
export function powerKw(profileOrId, opts = {}) {
  const profile = ensureProfile(profileOrId);
  const o = isPlainObject(opts) ? opts : {};
  if (!profile) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      value: null,
      unit: 'kW',
      assumed: false,
      reason: PROFILE_REASONS.PROFILE_NOT_FOUND,
      message: '未找到设备档案，无厂商依据',
      equipmentId: null,
      provenance: null,
    };
  }
  const gate = confidenceGate(profile, opts);
  if (gate) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      value: null,
      unit: 'kW',
      assumed: false,
      reason: gate.reason,
      message: gate.message,
      equipmentId: profile.equipmentId,
      confidence: profile.confidence,
      provenance: provenanceOf(profile),
    };
  }
  const powerFactor = o.powerFactor === undefined ? DEFAULT_POWER_FACTOR : Number(o.powerFactor);
  if (!Number.isFinite(powerFactor) || powerFactor <= 0 || powerFactor > 1) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      value: null,
      unit: 'kW',
      assumed: false,
      reason: PROFILE_REASONS.INVALID_POWER_FACTOR,
      message: `功率因数必须是 (0,1] 内的数，实际为 ${String(o.powerFactor)}`,
      powerFactor: null,
      equipmentId: profile.equipmentId,
      confidence: profile.confidence,
      provenance: provenanceOf(profile),
    };
  }

  const kw = profile.power.installedPowerKw;
  if (Number.isFinite(kw)) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: true,
      value: round(kw, 1),
      unit: 'kW',
      assumed: false,
      source: 'installedPowerKw',
      powerFactor: null,
      kva: profile.power.installedPowerKva,
      assumption: '厂商直接给出装机功率 kW，无换算假设',
      formula: '直接取厂商 kW',
      reason: null,
      message: null,
      equipmentId: profile.equipmentId,
      confidence: profile.confidence,
      provenance: provenanceOf(profile),
    };
  }

  const kva = profile.power.installedPowerKva;
  if (Number.isFinite(kva)) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: true,
      value: round(kva * powerFactor, 1),
      unit: 'kW',
      assumed: true,
      source: 'installedPowerKva',
      powerFactor,
      kva,
      assumption: `厂商只给装机容量 ${kva} kVA，按 kVA×${powerFactor} 假定功率因数换算为 kW（kVA≠kW，功率因数未由厂商给出）`,
      formula: 'kVA × 功率因数',
      reason: null,
      message: null,
      equipmentId: profile.equipmentId,
      confidence: profile.confidence,
      provenance: provenanceOf(profile),
    };
  }

  return {
    basis: 'VENDOR',
    basisLabel: basisLabel('VENDOR'),
    available: false,
    value: null,
    unit: 'kW',
    assumed: false,
    source: null,
    powerFactor: null,
    kva: null,
    reason: PROFILE_REASONS.NO_VENDOR_POWER,
    message: '厂商资料未给出装机容量，无厂商依据（不填 0，也不套行业均值）',
    assumption: null,
    equipmentId: profile.equipmentId,
    confidence: profile.confidence,
    provenance: provenanceOf(profile),
  };
}

// ---------------------------------------------------------------------------
// 装载包络 vs 设备外形
// ---------------------------------------------------------------------------

// 装载包络（米）：只回答"玻璃最大能进多大"，不回答"机器多大"。
// 返回值里 loadingEnvelope 与 machineFootprint 分列，后者只有在厂商给出外形尺寸时才有值。
// 数据集当前不收录设备外形尺寸（见 README 第 7 节：外形/占地只能用装载尺寸作包络），
// 所以 machineFootprint 恒为 null + reason='NO_VENDOR_FOOTPRINT'。
export function envelopeM(profileOrId, opts = {}) {
  const profile = ensureProfile(profileOrId);
  if (!profile) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      loadingEnvelope: null,
      machineFootprint: null,
      reason: PROFILE_REASONS.PROFILE_NOT_FOUND,
      message: '未找到设备档案，无厂商依据',
      equipmentId: null,
      provenance: null,
    };
  }
  const gate = confidenceGate(profile, opts);
  if (gate) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      loadingEnvelope: null,
      machineFootprint: null,
      reason: gate.reason,
      message: gate.message,
      equipmentId: profile.equipmentId,
      confidence: profile.confidence,
      provenance: provenanceOf(profile),
    };
  }
  const L = profile.size.maxLengthMm;
  const W = profile.size.maxWidthMm;
  const hasLoading = Number.isFinite(L) && Number.isFinite(W);
  return {
    basis: 'VENDOR',
    basisLabel: basisLabel('VENDOR'),
    available: hasLoading,
    // 装载包络：能进炉/进台面的最大玻璃尺寸（米）。
    loadingEnvelope: hasLoading
      ? {
        lengthM: round(L / 1000, 3),
        widthM: round(W / 1000, 3),
        areaM2: round((L * W) / 1e6, 3),
        minLengthMm: profile.size.minLengthMm,
        minWidthMm: profile.size.minWidthMm,
      }
      : null,
    // 设备外形：厂商资料未给，固定 null。不得把装载尺寸当机器尺寸用。
    machineFootprint: null,
    footprintReason: PROFILE_REASONS.NO_VENDOR_FOOTPRINT,
    footprintMessage: '厂商资料未给出设备外形/占地尺寸，装载尺寸不能代替外形尺寸',
    reason: hasLoading ? null : PROFILE_REASONS.NO_VENDOR_LOADING_SIZE,
    message: hasLoading
      ? '装载包络仅用于判断玻璃能否进入设备，不得用于设备几何建模'
      : '厂商资料未给出最大装载尺寸，无厂商依据',
    disclaimer: '装载尺寸 = "能加工多大"，不是"机器多大"；两者不可互换',
    equipmentId: profile.equipmentId,
    confidence: profile.confidence,
    provenance: provenanceOf(profile),
  };
}

// ---------------------------------------------------------------------------
// 厚度区间：单片厚度 ≠ 中空/夹胶总厚度
// ---------------------------------------------------------------------------

// 返回单片可加工厚度区间（mm）。
// 重要口径：本字段是**单片玻璃厚度**。中空玻璃的中空件总厚度（如 12–60 mm）与
// 夹胶玻璃的 PVB 复合后总厚度都不是这个区间，不能拿本函数的结果去判定中空/夹胶规格。
export function thicknessRangeMm(profileOrId, opts = {}) {
  const profile = ensureProfile(profileOrId);
  if (!profile) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      minMm: null,
      maxMm: null,
      spanMm: null,
      singleGlazingOnly: true,
      reason: PROFILE_REASONS.PROFILE_NOT_FOUND,
      message: '未找到设备档案，无厂商依据',
      equipmentId: null,
      provenance: null,
    };
  }
  const gate = confidenceGate(profile, opts);
  if (gate) {
    return {
      basis: 'VENDOR',
      basisLabel: basisLabel('VENDOR'),
      available: false,
      minMm: null,
      maxMm: null,
      spanMm: null,
      singleGlazingOnly: true,
      reason: gate.reason,
      message: gate.message,
      equipmentId: profile.equipmentId,
      confidence: profile.confidence,
      provenance: provenanceOf(profile),
    };
  }
  const minMm = profile.thickness.minMm;
  const maxMm = profile.thickness.maxMm;
  const has = Number.isFinite(minMm) || Number.isFinite(maxMm);
  return {
    basis: 'VENDOR',
    basisLabel: basisLabel('VENDOR'),
    available: has,
    minMm,
    maxMm,
    spanMm: Number.isFinite(minMm) && Number.isFinite(maxMm) ? round(maxMm - minMm, 2) : null,
    // 命名即约束：这是单片厚度，不是中空/夹胶总厚度。
    singleGlazingOnly: true,
    note: '单片玻璃厚度区间；中空件总厚度与夹胶复合总厚度见厂商备注，不能用本区间判定',
    reason: has ? null : PROFILE_REASONS.NO_VENDOR_THICKNESS,
    message: has ? null : '厂商资料未给出可加工厚度，无厂商依据',
    equipmentId: profile.equipmentId,
    confidence: profile.confidence,
    provenance: provenanceOf(profile),
  };
}
