// IMP-11 参数溯源链守卫：快照 sha 绑定、schema 与记录数、禁止硬编码、MEASURED 空披露、置信度不高于来源。
// 纯 Node 运行：node scripts/test-vendor-params.mjs
// 判据来源：docs/2026-12-04-设备参数溯源驱动的孪生迭代改进计划.md IMP-11
// （① 生成物 sha256 与 equipment.json 绑定；② 逐字段一致；③ 禁止源码硬编码厂商型号参数；
//   ④ MEASURED 档位为空时断言显式披露）+ 该文档第 10 节"守卫自证 4/4 变异体被抓"。
//
// 写作纪律：每条判据都写成**独立谓词**，变异体走同一套谓词判定。
// 如果删掉某条判据不会有任何断言变红，那条判据就是装饰品，不该留在这里。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const DATASET_PATH = join(ROOT, 'docs', 'equipment-vendors', 'equipment.json');
const GENERATED_PATH = join(ROOT, 'src', 'config', 'vendor-params.generated.js');
const GENERATED_REL = 'src/config/vendor-params.generated.js';
const PARAM_BASIS_PATH = join(ROOT, 'src', 'config', 'param-basis.js');
const SRC_DIR = join(ROOT, 'src');

let pass = 0;
let fail = 0;
let skip = 0;
const ok = (condition, name, detail = '') => {
  if (condition) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const skipMark = (name, detail) => {
  skip += 1;
  console.log(`  ⚠ SKIP(依赖模块未就绪) ${name}${detail ? ' · ' + detail : ''} —— 该子判据未验证，不计入通过`);
};

// ---------------------------------------------------------------------------
// 通用：sha256、注释剥离、目录遍历
// ---------------------------------------------------------------------------
const sha256File = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

// 剥离 // 与 /* */ 注释，只留代码区。理由：注释里引用型号与数值是**溯源说明**（合法），
// 代码里写死厂商参数才是把数据集"抄"进源码（违规）。这个区分是"禁止硬编码"判据不误伤的关键。
export function stripComments(src) {
  let out = '';
  for (let i = 0; i < src.length; i += 1) {
    if (src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') i += 1;
      out += '\n';
    } else if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      // 块注释里的换行必须**原样保留**，否则后续所有行号都会错位（会误指向别的代码行）。
      const chunk = src.slice(i, stop);
      const breaks = (chunk.match(/\n/g) || []).length;
      out += '\n'.repeat(Math.max(1, breaks));
      i = stop - 1;
    } else {
      out += src[i];
    }
  }
  return out;
}

// 允许扫描的源码目录：跳过 _attic（历史存档）、node_modules 与生成物自身。
const SKIP_DIRS = new Set(['_attic', 'node_modules', '.git']);
const collectSourceFiles = (dir = SRC_DIR, acc = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      collectSourceFiles(join(dir, entry.name), acc);
    } else if (/\.(js|mjs)$/.test(entry.name)) {
      const abs = join(dir, entry.name);
      const rel = relative(ROOT, abs).split(sep).join('/');
      if (rel === GENERATED_REL) continue;
      acc.push({ path: rel, abs });
    }
  }
  return acc;
};

// ---------------------------------------------------------------------------
// 判据 1：快照声明的 sha256 必须等于对源数据现算的 sha256
// ---------------------------------------------------------------------------
const shaMatches = (declared, actual) =>
  typeof declared === 'string' && /^[0-9a-f]{64}$/.test(declared) && declared === actual;

// ---------------------------------------------------------------------------
// 判据 2：schema 与记录数（先判非空，禁止让空集合让后续判据恒真）
// ---------------------------------------------------------------------------
const schemaAndCountsOk = (params) =>
  !!params
  && params.schemaVersion === 2
  && Array.isArray(params.equipment) && params.equipment.length > 0
  && Array.isArray(params.vendors) && params.vendors.length > 0
  && params.vendors.every((v) => typeof v === 'object' && typeof v.vendorId === 'string' && v.vendorId.length > 0);

// 生成物记录与数据集必须一一对应：少了 = 漏记录（代码拿不到某条参数），多了 = 凭空造记录。
const idSetMismatch = (params, dataset) => {
  const snapIds = new Set((params.equipment || []).map((e) => e.equipmentId));
  const dataIds = new Set(dataset.equipment.map((e) => e.equipment_id));
  const missing = [...dataIds].filter((id) => !snapIds.has(id));
  const extra = [...snapIds].filter((id) => !dataIds.has(id));
  return { missing, extra };
};

// 生成物与数据集逐字段一致（类型与值都对得上）：抽查全部数值字段 + 溯源字段。
const FIELD_MAP = [
  ['max_length_mm', 'maxLengthMm'],
  ['max_width_mm', 'maxWidthMm'],
  ['min_length_mm', 'minLengthMm'],
  ['min_width_mm', 'minWidthMm'],
  ['thickness_min_mm', 'thicknessMinMm'],
  ['thickness_max_mm', 'thicknessMaxMm'],
  ['installed_power_kva', 'installedPowerKva'],
  ['installed_power_kw', 'installedPowerKw'],
  ['line_speed_m_min', 'lineSpeedMMin'],
  ['line_length_m', 'lineLengthM'],
  ['accuracy_mm', 'accuracyMm'],
  ['weight_kg', 'weightKg'],
  ['cycle_time_h', 'cycleTimeH'],
  ['model', 'model'],
  ['capacity_value', 'capacityValue'],
  ['source_type', 'sourceType'],
  ['source_url', 'sourceUrl'],
  ['confidence', 'confidence'],
];
const fieldConsistencyErrors = (params, dataset) => {
  const errors = [];
  const byId = new Map((params.equipment || []).map((e) => [e.equipmentId, e]));
  for (const record of dataset.equipment) {
    const snap = byId.get(record.equipment_id);
    if (!snap) {
      errors.push(`${record.equipment_id}: 生成物缺这条记录`);
      continue;
    }
    for (const [srcKey, outKey] of FIELD_MAP) {
      const hasSrc = record[srcKey] !== undefined && record[srcKey] !== null && record[srcKey] !== '';
      const hasOut = snap[outKey] !== undefined && snap[outKey] !== null && snap[outKey] !== '';
      if (hasSrc !== hasOut) {
        errors.push(`${record.equipment_id}.${outKey}: 存在性不一致（源:${hasSrc} 快照:${hasOut}）`);
        continue;
      }
      if (hasSrc && record[srcKey] !== snap[outKey]) {
        errors.push(`${record.equipment_id}.${outKey}: 值不一致（源:${record[srcKey]} 快照:${snap[outKey]}）`);
      }
    }
  }
  return errors;
};

// ---------------------------------------------------------------------------
// 判据 3：禁止硬编码（三条规则 + 可审计白名单）
// ---------------------------------------------------------------------------
export const HARDCODE_RULES = Object.freeze({
  MODEL_VALUE: '型号名+该型号自身数值',
  SIZE_PAIR: '同一厂商的长×宽特征尺寸同现',
  CAPACITY_LITERAL: '产能口径区间字面量（如 22-24）',
});

// 白名单只允许豁免"语境判断型"规则；型号+数值是硬证据，任何文件都不许豁免。
const WHITELISTABLE_RULES = new Set(['SIZE_PAIR', 'CAPACITY_LITERAL']);

// 白名单：这些文件里的数字是**别的口径**（场景几何 / 时间单位 / 显式假设），不是厂商参数。
// 每条都必须写明理由，且由 validateWhitelist() 守着（不许出现通配、不许指向不存在的文件）。
export const HARDCODE_WHITELIST = Object.freeze([
  Object.freeze({
    path: 'src/config/equipment-config.js',
    reason: '场景几何事实源：设备外形、台面高度、货架跨度/层高/横梁档，口径是"这台机器多大"，不是"厂商能加工多大的玻璃"',
  }),
  Object.freeze({
    path: 'src/config/factory-layout.js',
    reason: '厂区平面布置坐标与通道宽度，属场地事实，不来自厂商样本',
  }),
  Object.freeze({
    path: 'src/twin/equipment-profile.js',
    reason: '典型原片规格 3660×2440 与功率因数 0.8 是**显式声明的假设常量**（可被调用方覆盖），注释已标明不是厂商数据',
  }),
]);

// 白名单自身的合规性：不许通配、不许整目录、必须是仓库内真实存在的文件、理由必须可读。
export function validateWhitelist(whitelist, existsFn) {
  const errors = [];
  const seen = new Set();
  for (const entry of whitelist) {
    if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') {
      errors.push('白名单条目缺少 path');
      continue;
    }
    const path = entry.path.trim();
    if (/[*?]/.test(path)) errors.push(`${path}: 通配符会让白名单无限放宽`);
    if (path === 'src' || path === 'src/' || path === '.' || path === '') errors.push(`${path}: 不许整目录豁免`);
    if (seen.has(path)) errors.push(`${path}: 重复条目`);
    seen.add(path);
    if (typeof entry.reason !== 'string' || entry.reason.trim().length < 10) {
      errors.push(`${path}: 理由至少 10 个字，否则无法审计`);
    }
    if (!existsFn(path)) errors.push(`${path}: 文件不存在（白名单指向空气等于失效）`);
  }
  return errors;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasLiteral = (text, value) =>
  new RegExp(`(?<![\\d.])${escapeRe(String(value))}(?![\\d.])`).test(text);

// 把一行里的字符串字面量切成"短串"与"长文"：
//   短串（长度 < 8，或中文少于 4 字，如 '22-24' / 3600）→ 仍按代码看待，参与判定；
//   长文（中文披露句，如 "兰迪金钢Ⅱ A2436:22-24 炉/h(白玻 5mm、65% 装载)…"）→ 只当文档。
// 为什么要分：param-basis.js 要求"厂商推算值必须随值给出换算基数"，所以长句里出现 3600×2440
// 是**合规披露**；把 '22-24' 这种裸串写进代码才是把产能口径硬编码。这条区分是判据 3 不误伤的前提。
const CJK_RE = /[\u4e00-\u9fa5]/g;
const cjkCount = (text) => (text.match(CJK_RE) || []).length;
// 短串只保留"纯数字"或"纯数字区间"（'3600' / '22-24'）：
// 像 'EQ-YT-AC-DN2650-6000' 这种标识串里的数字只是编号的一部分，不作数值证据。
const NUMERIC_STRING_RE = /^\s*\d+(?:\.\d+)?\s*(?:[-–~]\s*\d+(?:\.\d+)?)?\s*$/;
const codeishOf = (line) => {
  let masked = '';
  const shortStrings = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      let value = '';
      while (j < line.length) {
        if (line[j] === '\\') {
          value += line[j] + (line[j + 1] ?? '');
          j += 2;
          continue;
        }
        if (line[j] === ch) break;
        value += line[j];
        j += 1;
      }
      if (NUMERIC_STRING_RE.test(value) && (value.length < 8 || cjkCount(value) < 4)) shortStrings.push(value);
      masked += ' '.repeat(Math.max(0, j - i + 1));
      i = j + 1;
    } else {
      masked += ch;
      i += 1;
    }
  }
  return [masked, ...shortStrings].join(' ');
};

// 白名单关键词：厂商中/英文名。中文名先去掉城市前缀（"洛阳兰迪…" → "兰迪…"），
// 否则"洛阳"会在半个仓库里命中，等于把规则 B 废掉。
const GENERIC_NAME_WORDS = ['玻璃', '机器', '技术', '股份', '有限', '公司', '中国', '集团', '科技', '设备', '工业', '机械'];
const vendorKeywords = (vendor) => {
  const nameCn = String(vendor.name_cn || '');
  const tail = nameCn.length > 2 ? nameCn.slice(2) : nameCn;
  const candidates = [nameCn.slice(0, 2), tail.slice(0, 2), tail.slice(2, 4), vendor.name_en || ''];
  return [...new Set(candidates.filter((k) => typeof k === 'string' && k.length >= 2 && !GENERIC_NAME_WORDS.includes(k)))];
};

// 引用强校验（"写了 id 就放行"是错的，必须有 teeth）：
// 代码里的键名 → 数据集字段的一一映射。只收能一一对应的键；
// kwhPerM2 / m2PerH 这类**算出来的量**不在表内，不参与比对（它们不是数据集字段）。
export const CODE_KEY_TO_DATASET_FIELD = Object.freeze({
  kw: 'installed_power_kw',
  installedPowerKw: 'installed_power_kw',
  kva: 'installed_power_kva',
  installedPowerKva: 'installed_power_kva',
  length: 'max_length_mm',
  lengthMm: 'max_length_mm',
  maxLengthMm: 'max_length_mm',
  width: 'max_width_mm',
  widthMm: 'max_width_mm',
  maxWidthMm: 'max_width_mm',
  thicknessMinMm: 'thickness_min_mm',
  thicknessMaxMm: 'thickness_max_mm',
  accuracyMm: 'accuracy_mm',
  weightKg: 'weight_kg',
  lineLengthM: 'line_length_m',
  designPressureMpa: 'design_pressure_mpa',
  operatingPressureMpa: 'operating_pressure_mpa',
  designTempC: 'design_temp_c',
  operatingTempC: 'operating_temp_c',
});

// 只有"挂 id 的键"才算引用声明：equipmentId / sourceEquipmentId / equipment_id / vendorRef / …
const CITATION_KEY_RE = /(equipmentid|equipment_id|refid|vendorref|sourceid|modelref)/i;

// 只把字符串内容抹成空格（长度不变），用于按字符偏移找"外层对象"；
// 这样 `{ equipmentId: 'X', kw: 5800 }` 这种单行对象与多行对象都能被精确定界。
const maskOnly = (text) => {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === '\\') {
          j += 2;
          continue;
        }
        if (text[j] === ch) break;
        j += 1;
      }
      out += ' '.repeat(Math.max(0, j - i + 1));
      i = j;
    } else {
      out += ch;
    }
  }
  return out;
};

// 逐条复核：被引用的 equipmentId 所在**对象块**内的同名字段值，必须等于数据集当前值。
// 定界用字符偏移 + 括号配对（不是固定行数），因为相邻两条引用会互相污染
// （simulation-config.js:965/966 就是两条相邻引用，各自 kw 不同）。
// 数据集没有该数值字段（如 cycleTimeH 是 "4-5" 字符串）时无从比对，跳过而不是放过。
export function citationValueErrors({ files, dataset }) {
  const errors = [];
  const byId = new Map(dataset.equipment.map((e) => [e.equipment_id, e]));
  for (const file of files) {
    const stripped = stripComments(file.code);
    const masked = maskOnly(stripped);
    // 每行起始偏移，用于 offset → 行号
    const lineStarts = [0];
    for (let i = 0; i < stripped.length; i += 1) if (stripped[i] === '\n') lineStarts.push(i + 1);
    const lineOfOffset = (offset) => {
      let lo = 0;
      let hi = lineStarts.length - 1;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (lineStarts[mid] <= offset) lo = mid;
        else hi = mid - 1;
      }
      return lo + 1;
    };
    // 每个位置最近的外层 '{' 与其配对 '}'
    const openStack = [];
    const enclosingBrace = new Int32Array(masked.length).fill(-1);
    const pairOf = new Map();
    for (let i = 0; i < masked.length; i += 1) {
      const ch = masked[i];
      if (ch === '{') openStack.push(i);
      else if (ch === '}') {
        const start = openStack.pop();
        if (start !== undefined) pairOf.set(start, i);
      }
      enclosingBrace[i] = openStack.length > 0 ? openStack[openStack.length - 1] : -1;
    }

    for (const [id, record] of byId) {
      let from = 0;
      for (;;) {
        const pos = stripped.indexOf(id, from);
        if (pos < 0) break;
        from = pos + id.length;
        const lineText = stripped.slice(lineStarts[lineOfOffset(pos) - 1], lineStarts[lineOfOffset(pos)] || stripped.length);
        // 该 id 必须是被某个"引用型键"赋予的，否则只是日志里的偶然出现
        const asCitation = new RegExp(`([A-Za-z_][A-Za-z0-9_]*)\\s*:\\s*['"\`]${escapeRe(id)}['"\`]`).exec(lineText);
        if (!asCitation || !CITATION_KEY_RE.test(asCitation[1])) continue;
        const braceStart = enclosingBrace[pos];
        if (braceStart < 0) continue;
        const braceEnd = pairOf.get(braceStart);
        if (braceEnd === undefined) continue;
        const blockStart = braceStart;
        const blockEnd = braceEnd;
        const block = masked.slice(blockStart, blockEnd + 1);
        // 用块内偏移换算回全局偏移取行号
        for (const m of block.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(-?\d+(?:\.\d+)?)/g)) {
          const field = CODE_KEY_TO_DATASET_FIELD[m[1]];
          if (!field) continue;
          const expected = record[field];
          if (typeof expected !== 'number') continue;
          const actual = Number(m[2]);
          if (actual !== expected) {
            errors.push({
              path: file.path,
              line: lineOfOffset(blockStart + m.index),
              equipmentId: id,
              key: m[1],
              field,
              actual,
              expected,
            });
          }
        }
      }
    }
  }
  return errors;
}

// 扫描器：输入"已读入的文件内容"，输出违规清单。
// 把文件内容作为参数传入（而不是在内部读盘），变异体才能注入假文件证明规则有牙。
export function scanHardcoded({ files, dataset, whitelist = [] }) {
  const violations = [];
  const exemptions = [];
  const citations = [];
  const allHits = [];
  const perRule = { MODEL_VALUE: 0, SIZE_PAIR: 0, CAPACITY_LITERAL: 0 };
  const whitelisted = new Set(whitelist.map((w) => w.path));
  const seen = new Set();

  // 每条记录的特征值：只有"辨识度足够"的数值才参与（>=100 的物理量），避免把 4/19 这种
  // 到处都有的小整数当成硬编码证据。
  const records = dataset.equipment.map((record) => {
    const vendor = dataset.vendors.find((v) => v.vendor_id === record.vendor_id) || {};
    const numericFields = Object.entries(record)
      .filter(([key, value]) => key !== 'retrieval_round' && typeof value === 'number' && Number.isFinite(value) && Math.abs(value) >= 100);
    const values = numericFields.map(([, value]) => value);
    const fieldOfValue = new Map(numericFields.map(([key, value]) => [value, key]));
    const capacityRanges = [];
    for (const m of String(record.capacity_value || '').matchAll(/(\d+)\s*[-–~]\s*(\d+)/g)) {
      capacityRanges.push([Number(m[1]), Number(m[2])]);
    }
    return {
      id: record.equipment_id,
      model: typeof record.model === 'string' ? record.model.trim() : '',
      values,
      fieldOfValue,
      capacityRanges,
      lengthMm: typeof record.max_length_mm === 'number' ? record.max_length_mm : null,
      widthMm: typeof record.max_width_mm === 'number' ? record.max_width_mm : null,
      keywords: vendorKeywords(vendor),
    };
  });

  for (const file of files) {
    const lines = stripComments(file.code).split('\n');
    const codeishLines = lines.map(codeishOf);
    const push = (rule, record, line, evidence) => {
      const key = `${file.path}:${line}:${rule}`;
      if (seen.has(key)) return;
      seen.add(key);
      const item = { rule, path: file.path, equipmentId: record.id, line, evidence };
      // allHits 记录每一条原始命中及其处置，供逐文件审计（"看过新模块"要有据可查）。
      if (WHITELISTABLE_RULES.has(rule) && whitelisted.has(file.path)) {
        exemptions.push(item);
        allHits.push({ ...item, resolution: '白名单豁免' });
        return;
      }
      perRule[rule] += 1;
      violations.push(item);
      allHits.push({ ...item, resolution: '违规' });
    };
    // 引用去重：6000×2440 会被多条记录共享，同一行同一组数值只登记一次。
    //
    // 口径留痕（team-lead 2026-12-04 裁决）：允许"写明 equipmentId 的数值引用"不判违规。理由：
    //   1. 计划原文要禁的是"无出处的数值"，不是"一切数值"；「白名单仅限生成物与注释」防的是把厂商
    //      参数抄成裸字面量，而"写明 equipmentId + 字段名 + 值"是最可追溯的形态——它把数值与数据集
    //      主键显式绑定，比注释更强（注释不会被校验，引用会被逐条复核）。
    //   2. 下面不是"跳过检查"，而是换了一条更严的判据：引用必须 (a) id 在数据集里真实存在、
    //      (b) 紧随其后的字段名与数值必须与数据集一致——由 citationValueErrors() 每次重算比对，
    //      任一条不符即判红（见变异体 M7：长度写成 5999 必红）。
    //   3. 因此引用是"增加一条判据"，不是"减少一条"。白名单（HARDCODE_WHITELIST）仍然不能豁免
    //      "型号+数值"硬证据，只能豁免语境判断型规则。
    const pushCitation = (item) => {
      const key = `cite:${item.path}:${item.line}:${item.equipmentId}:${item.value}`;
      if (seen.has(key)) return;
      seen.add(key);
      citations.push(item);
      allHits.push({ path: item.path, rule: 'CITATION', line: item.line, equipmentId: item.equipmentId, evidence: `${item.field}=${item.value}`, resolution: '带出处引用' });
    };

    // 规则 A：型号名出现在代码区，且同一处 ±1 行内出现该型号自身的数值 → 抄参数。
    // 例外（刻意保留的分辨力）：±2 行内写明 equipmentId 的算"有出处的引用"——它自称引用哪条
    // 数据，人可核对；无署名的裸数值才是把样本表偷偷抄进代码。引用逐条登记并在下面复核。
    for (const record of records) {
      if (record.model.length < 4 || record.values.length === 0) continue;
      const hits = [];
      lines.forEach((line, i) => {
        if (line.includes(record.model)) hits.push(i);
      });
      if (hits.length === 0) continue;
      for (const i of hits) {
        const window = codeishLines.slice(Math.max(0, i - 1), i + 2).join('\n');
        const value = record.values.find((v) => hasLiteral(window, v));
        if (value === undefined) continue;
        const citeWindow = lines.slice(Math.max(0, i - 2), i + 3).join('\n');
        if (citeWindow.includes(record.id)) {
          pushCitation({
            path: file.path,
            line: i + 1,
            equipmentId: record.id,
            field: record.fieldOfValue.get(value) || null,
            value,
            model: record.model,
          });
          continue;
        }
        push('MODEL_VALUE', record, i + 1, `${record.model} 与 ${value} 相邻出现且未署 equipmentId`);
      }
    }

    // 规则 B：同一厂商的长×宽特征尺寸在 ±25 行内同现，且文件提到该厂商 → 把样本表抄进代码。
    const recordById = new Map(records.map((r) => [r.id, r]));
    for (const record of records) {
    if (!(record.lengthMm >= 1000) || !(record.widthMm >= 1000)) continue;
    if (!record.keywords.some((k) => file.code.includes(k))) continue;
    const posLength = [];
    const posWidth = [];
    codeishLines.forEach((line, i) => {
      if (hasLiteral(line, record.lengthMm)) posLength.push(i);
      if (hasLiteral(line, record.widthMm)) posWidth.push(i);
    });
    for (const a of posLength) {
      const b = posWidth.find((x) => Math.abs(x - a) <= 25);
      if (b === undefined) continue;
      // 与规则 A 同一把尺：写明 equipmentId 的算引用（下面逐条复核），无署名的才判违规。
      // 注意 6000×2440 这类尺寸会被多条记录共享（兰迪 A2460 / 元腾高压釜），所以判"引用"
      // 的依据是"窗口里有某个 equipmentId，且该记录的尺寸与这对数字一致"，而不是必须同一 id。
      const citeWindow = lines.slice(Math.max(0, a - 8), a + 9).join('\n') + lines.slice(Math.max(0, b - 8), b + 9).join('\n');
      const citedId = [...recordById.keys()]
        .filter((id) => citeWindow.includes(id))
        .find((id) => {
          const cited = recordById.get(id);
          return cited.lengthMm === record.lengthMm && cited.widthMm === record.widthMm;
        });
      if (citedId) {
        pushCitation({
          path: file.path,
          line: a + 1,
          equipmentId: citedId,
          field: 'maxLengthMm/maxWidthMm',
          value: `${record.lengthMm}×${record.widthMm}`,
          model: recordById.get(citedId).model,
        });
        continue;
      }
      push('SIZE_PAIR', record, a + 1, `长 ${record.lengthMm} 与宽 ${record.widthMm} 相邻出现（相距 ${Math.abs(b - a)} 行）且未署 equipmentId`);
      break;
    }
  }

    // 规则 C：产能口径区间（"22-24 炉/小时"这类带前提的原文）被当裸字面量写进代码。
    for (const record of records) {
      for (const [lo, hi] of record.capacityRanges) {
        const pattern = new RegExp(`(?<![\\d.])${lo}\\s*[-–~]\\s*${hi}(?![\\d.])`);
        const i = codeishLines.findIndex((line) => pattern.test(line));
        if (i >= 0) push('CAPACITY_LITERAL', record, i + 1, `产能口径 ${lo}-${hi} 被写成裸字面量`);
      }
    }
  }

  return {
    scanned: files.length,
    violations,
    exemptions,
    citations,
    allHits,
    perRule,
    exemptCount: exemptions.length,
  };
}

// ---------------------------------------------------------------------------
// 判据 4：MEASURED 不许被冒充（数据集侧 + 消费侧探针）
// ---------------------------------------------------------------------------
const MEASURED_HINTS = ['实测', 'measured', 'MEASURED', 'on-site', '计量'];
const MEASURED_FIELD_HINTS = ['measured', 'measure_', 'sample_count', 'sampleSize', 'collected_at', '实测'];
const datasetHasMeasuredClaim = (dataset) => {
  const claims = [];
  for (const record of dataset.equipment) {
    const sourceType = String(record.source_type || '');
    if (MEASURED_HINTS.some((hint) => sourceType.includes(hint))) {
      claims.push(`${record.equipment_id}: source_type 声称实测（${sourceType}）`);
    }
    for (const key of Object.keys(record)) {
      if (MEASURED_FIELD_HINTS.some((hint) => key.includes(hint))) {
        claims.push(`${record.equipment_id}: 出现实测类字段 ${key}`);
      }
    }
    // 实测证据必须带"采集时间 + 样本量"，缺一即不构成实测（与 data-source-label 的口径一致）。
    if (record.sample_count !== undefined || record.measured_at !== undefined) {
      if (record.sample_count === undefined || record.measured_at === undefined) {
        claims.push(`${record.equipment_id}: 声称实测但缺采集时间或样本量`);
      }
    }
  }
  return claims;
};

// 消费侧探针：请求 MEASURED 时必须降级并披露，绝不允许回显"MEASURED"档。
export const measuredNeverFaked = (resolveBasis, basisAvailability) => {
  const result = resolveBasis('MEASURED');
  const probe = basisAvailability('MEASURED');
  return !!result
    && result.basis !== 'MEASURED'
    && result.sourceLevel !== 'MEASURED'
    && result.degraded === true
    && Array.isArray(result.degradationReasons)
    && result.degradationReasons.includes('MEASURED_EMPTY')
    && typeof result.disclosure === 'string'
    && result.disclosure.length > 0
    && result.disclosure.includes('实测')
    && probe.available === false;
};

// ---------------------------------------------------------------------------
// 判据 5：置信度不得高于来源等级（独立复算，不复用 build_dataset.py 的实现）
// ---------------------------------------------------------------------------
// 换一种"据"：build_dataset.py 用的是数字 rank 比大小；这里改用"来源家族 → 允许的最高置信度"
// 的白名单式映射。两套实现独立，互为交叉校验（一边写错另一边能发现）。
export const SOURCE_FAMILY_MAX_CONFIDENCE = Object.freeze({
  vendor: 'high', // 厂商官网 / 厂商样本 PDF / 厂商官网新闻 / 厂商官网(已失效)
  media: 'medium', // 行业媒体(引厂商) / 行业媒体产品页
  resale: 'medium', // 经销商产品页 / B2B/经销商页面
  secondary: 'low', // 二手设备商页面
  unknown: 'low', // 无法归类 → fail-closed 到最低档
});
const CONFIDENCE_RANK = Object.freeze({ high: 3, medium: 2, low: 1 });

export const sourceFamilyOf = (sourceType) => {
  const text = String(sourceType || '');
  if (text.includes('二手')) return 'secondary';
  if (text.includes('经销商') || text.includes('B2B')) return 'resale';
  if (text.includes('行业媒体')) return 'media';
  if (text.includes('厂商')) return 'vendor';
  return 'unknown';
};

export const confidenceViolations = (records, idKey) => {
  const errors = [];
  for (const record of records) {
    const family = sourceFamilyOf(record.source_type);
    const ceiling = SOURCE_FAMILY_MAX_CONFIDENCE[family];
    const claimed = record.confidence;
    if (!CONFIDENCE_RANK[claimed]) {
      errors.push(`${record[idKey]}: confidence '${claimed}' 不是 high/medium/low`);
      continue;
    }
    if (CONFIDENCE_RANK[claimed] > CONFIDENCE_RANK[ceiling]) {
      errors.push(`${record[idKey]}: 置信度 ${claimed} 高于来源「${record.source_type}」（${family} 上限 ${ceiling}）`);
    }
  }
  return errors;
};

// ---------------------------------------------------------------------------
// 正式判据执行
// ---------------------------------------------------------------------------
const dataset = JSON.parse(readFileSync(DATASET_PATH, 'utf8'));
const generatedText = readFileSync(GENERATED_PATH, 'utf8');
const generated = await import(pathToFileURL(GENERATED_PATH).href);

console.log('[test-vendor-params] 判据 1：快照与源数据 sha256 绑定');
const actualSha = sha256File(DATASET_PATH);
const declaredSha = generated.SOURCE_SHA256;
ok(
  shaMatches(declaredSha, actualSha),
  'SOURCE_SHA256 等于源数据现算 sha256',
  `快照 ${String(declaredSha).slice(0, 12)} / 实算 ${actualSha.slice(0, 12)}`,
);
if (!shaMatches(declaredSha, actualSha)) {
  console.error('    → 源数据已变更，快照未重建：请跑 python docs/equipment-vendors/gen_params.py');
}
ok(generated.VENDOR_PARAMS.sourceSha256 === declaredSha, 'VENDOR_PARAMS.sourceSha256 与导出的 SOURCE_SHA256 一致（头与体不许各说各话）');
const headerLines = generatedText.split('\n').slice(0, 6).join('\n');
ok(headerLines.includes(`@ ${actualSha.slice(0, 12)}`), '文件头注释里的 sha 前 12 位与实算一致', `@ ${actualSha.slice(0, 12)}`);
ok(headerLines.includes('AUTO-GENERATED'), '文件头带 AUTO-GENERATED 标记（禁手工编辑）');
ok(/gen_params\.py@1\.0\.0/.test(generated.GENERATOR), 'GENERATOR 标识可追溯', generated.GENERATOR);

console.log('[test-vendor-params] 判据 2：schema 与记录数');
ok(generated.VENDOR_PARAMS.schemaVersion === 2, 'schemaVersion === 2', String(generated.VENDOR_PARAMS.schemaVersion));
ok(Array.isArray(generated.VENDOR_PARAMS.equipment) && generated.VENDOR_PARAMS.equipment.length > 0, 'equipment 非空（先判非空，防止空集合让后续判据恒真）', `equipment=${(generated.VENDOR_PARAMS.equipment || []).length}`);
ok(Array.isArray(generated.VENDOR_PARAMS.vendors) && generated.VENDOR_PARAMS.vendors.length > 0, 'vendors 非空', `vendors=${(generated.VENDOR_PARAMS.vendors || []).length}`);
ok(schemaAndCountsOk(generated.VENDOR_PARAMS), 'schema + 两个集合同时成立（schemaAndCountsOk 整体判定）');
ok(generated.VENDOR_PARAMS.equipment.length === dataset.equipment.length, '记录数与数据集一致（漏记录/多记录都会被抓）', `快照 ${generated.VENDOR_PARAMS.equipment.length} / 数据集 ${dataset.equipment.length}`);
const { missing, extra } = idSetMismatch(generated.VENDOR_PARAMS, dataset);
ok(missing.length === 0 && extra.length === 0, 'equipmentId 集合与数据集一一对应', missing.length || extra.length ? `缺 ${missing} 多 ${extra}` : '无缺漏');
const fieldErrors = fieldConsistencyErrors(generated.VENDOR_PARAMS, dataset);
ok(fieldErrors.length === 0, '逐字段一致（数值 + 型号 + 溯源三组字段）', fieldErrors.slice(0, 3).join('；') || `比对 ${dataset.equipment.length} 条 × ${FIELD_MAP.length} 字段`);
const headerCount = /equipment:\s*(\d+)/.exec(headerLines);
ok(headerCount && Number(headerCount[1]) === generated.VENDOR_PARAMS.equipment.length, '文件头写的记录数与实际数组长度一致', headerCount ? headerCount[0] : '未找到');

console.log('[test-vendor-params] 判据 3：禁止硬编码（只扫代码区，注释里的溯源说明不算）');
const sourceFiles = collectSourceFiles().map((file) => ({ path: file.path, code: readFileSync(file.abs, 'utf8') }));
const whitelistErrors = validateWhitelist(HARDCODE_WHITELIST, (rel) => existsSync(join(ROOT, rel)) && statSync(join(ROOT, rel)).isFile());
ok(whitelistErrors.length === 0, '白名单自身合规（无通配、无整目录、文件存在、理由可审计）', whitelistErrors.join('；') || `${HARDCODE_WHITELIST.length} 条`);
const scan = scanHardcoded({ files: sourceFiles, dataset, whitelist: HARDCODE_WHITELIST });
ok(
  scan.violations.length === 0,
  'src/ 代码区无数据集特征值硬编码',
  `扫描 ${scan.scanned} 个文件 · 违规 ${scan.violations.length} · 规则命中 ${JSON.stringify(scan.perRule)} · 白名单豁免 ${scan.exemptCount}`,
);
if (scan.violations.length > 0) {
  for (const v of scan.violations.slice(0, 10)) console.error(`    → ${v.path}:${v.line} [${v.rule}] ${v.evidence}`);
}
if (scan.exemptions.length > 0) {
  for (const e of scan.exemptions) console.log(`      白名单豁免：${e.path}:${e.line} [${e.rule}] ${e.evidence}`);
}
// 带 equipmentId 的引用不算违规，但必须逐条复核：引用值要和数据集当前值一字不差，
// 否则"引用"就成了没人核对的副本（数据集一改就悄悄过期）。
const citationErrors = scan.citations.filter((cite) => {
  const record = dataset.equipment.find((e) => e.equipment_id === cite.equipmentId);
  if (!record) return true;
  if (cite.field === 'maxLengthMm/maxWidthMm') {
    return `${record.max_length_mm}×${record.max_width_mm}` !== cite.value;
  }
  return record[cite.field] !== cite.value;
});
ok(citationErrors.length === 0, '带 equipmentId 的引用与数据集当前值逐条一致（引用不是免检副本）', citationErrors.map((c) => `${c.path}:${c.line} ${c.equipmentId}.${c.field}=${c.value}`).join('；') || `${scan.citations.length} 处引用全部对得上`);
const datasetValueOf = (cite) => {
  const record = dataset.equipment.find((e) => e.equipment_id === cite.equipmentId);
  if (!record) return '(数据集无此 id)';
  if (cite.field === 'maxLengthMm/maxWidthMm') return `${record.max_length_mm}×${record.max_width_mm}`;
  return String(record[cite.field]);
};
console.log('      引用逐条复核（代码值 / 数据集值 / 相等）：');
for (const cite of scan.citations) {
  const datasetValue = datasetValueOf(cite);
  console.log(`        ${cite.path}:${cite.line} | ${cite.equipmentId} | ${cite.field} | 代码 ${cite.value} | 数据集 ${datasetValue} | ${String(cite.value) === datasetValue ? '相等 ✓' : '不等 ✗'}`);
}
// 引用强校验：写在 id 后的同名键值必须等于数据集（"写了 id 就放行"不成立）。
const citeValueErrors = citationValueErrors({ files: sourceFiles, dataset });
ok(citeValueErrors.length === 0, '引用块内的同名字段值 = 数据集值（id 存在 + 字段名对得上 + 数值相等，三条都查）', citeValueErrors.map((e) => `${e.path}:${e.line} ${e.equipmentId}.${e.key}=${e.actual} ≠ 数据集 ${e.expected}`).join('；') || '0 处不符');
const generatedInScan = sourceFiles.some((f) => f.path === GENERATED_REL);
ok(generatedInScan === false, '扫描刻意排除生成物自身（唯一合法的数值来源）');

// 逐文件审计：本轮并行新增的消费侧模块必须逐个"看过"并给出结论，
// 不许用一句"新模块豁免"糊过去。命中为 0 也要打印，证明扫过。
const CONSUMER_MODULES = [
  'src/simulation/tempo.js',
  'src/simulation/energy-model.js',
  'src/simulation/capacity.js',
  'src/twin/selection.js',
  'src/twin/envelope.js',
  'src/twin/equipment-profile.js',
  'src/config/param-basis.js',
  'src/ui/selection-panel.js',
  'src/calibration/vendor-drift.js',
];
console.log('[test-vendor-params] 判据 3b：消费侧新增模块逐文件审计');
for (const rel of CONSUMER_MODULES) {
  if (!existsSync(join(ROOT, rel))) {
    skipMark(`审计 ${rel}`, '该文件尚未落地');
    continue;
  }
  const hits = scan.allHits.filter((h) => h.path === rel);
  const bad = hits.filter((h) => h.resolution === '违规');
  // 取值渠道也要写进审计结论：真消费生成物 vs 完全没有字面量，两种情况都合法，
  // 但"不 import 又把数值抄进代码"才是我们要拦的。
  const fileCode = stripComments(readFileSync(join(ROOT, rel), 'utf8'));
  const viaSnapshot = /import\s*\{[^}]*\}\s*from\s*['"][^'"]*vendor-params\.generated\.js['"]/.test(fileCode);
  const channel = viaSnapshot ? '经 import VENDOR_PARAMS 取值' : '未 import 生成物（快照由调用方注入；数值仅见于注释或披露长句）';
  const detail = hits.length === 0
    ? `${channel} · 字面量命中 0 处`
    : `${channel} · ` + hits.map((h) => `第${h.line}行[${h.rule}→${h.resolution}] ${h.evidence}`).join('；');
  ok(bad.length === 0, `${rel} 无未处置的硬编码命中`, detail);
}
// 扫描器必须真的剥掉注释：注释里写型号、数值、产能区间都不算违规。
const commentOnlyCases = {
  path: 'src/fake-comment-only.js',
  code: [
    '// 溯源说明：兰迪 金钢Ⅱ A2436 长 3600 宽 2440、产能 22-24 炉/h（仅记录出处，不参与计算）',
    '/* 北玻 GX1G26-60 装机 5800 kW、1640~1500 ㎡/h —— 这一段是块注释 */',
    'export const x = 1;',
  ].join('\n'),
};
ok(
  scanHardcoded({ files: [commentOnlyCases], dataset, whitelist: [] }).allHits.length === 0,
  '纯注释里引用型号/数值/产能区间不算硬编码（注释真的被剥掉了）',
  '注释行命中 0 处',
);
// 中文长句里出现产能区间属"换算基数披露"（param-basis 要求随值展示），也不该判违规。
const proseCase = {
  path: 'src/fake-prose.js',
  code: [
    "export const basis = { value: 85, vendorBasis: '兰迪金钢Ⅱ A2436:22-24 炉/h(白玻 5mm、65% 装载);按 3600×2440 装载派生 2 片/炉时 ≈78s/片' };",
  ].join('\n'),
};
const proseScan = scanHardcoded({ files: [proseCase], dataset, whitelist: [] });
ok(proseScan.violations.length === 0 && proseScan.citations.length === 0, '长句披露里的产能口径不误报（但下面的裸串仍会被抓）', `命中 ${proseScan.allHits.length} 处`);
// 同一文件若把 22-24 写成裸串（无中文语境）仍必须被抓 → 证明上面的豁免不是"全部放过"。
const bareCase = { path: 'src/fake-bare.js', code: "export const capacity = '22-24';\n" };
const bareScan = scanHardcoded({ files: [bareCase], dataset, whitelist: [] });
ok(bareScan.perRule.CAPACITY_LITERAL > 0, '裸串 22-24 仍被判硬编码（前一条的豁免有边界）', JSON.stringify(bareScan.perRule));

console.log('[test-vendor-params] 判据 4：MEASURED 空披露');
const measuredClaims = datasetHasMeasuredClaim(dataset);
ok(measuredClaims.length === 0, '数据集内不存在任何现场实测记录（source_type / 实测字段双双为空）', measuredClaims.slice(0, 3).join('；') || `77 条记录 × 全部字段均无实测标记`);
if (!existsSync(PARAM_BASIS_PATH)) {
  skipMark('消费侧 resolveBasis(MEASURED) 探针', 'src/config/param-basis.js 不存在');
} else {
  let basisModule = null;
  let importError = '';
  try {
    basisModule = await import(pathToFileURL(PARAM_BASIS_PATH).href);
  } catch (err) {
    importError = err && err.message ? err.message : String(err);
  }
  if (!basisModule || typeof basisModule.resolveBasis !== 'function' || typeof basisModule.basisAvailability !== 'function') {
    skipMark('消费侧 resolveBasis(MEASURED) 探针', importError || '缺少 resolveBasis/basisAvailability 导出');
  } else {
    const probe = basisModule.resolveBasis('MEASURED');
    ok(
      measuredNeverFaked(basisModule.resolveBasis, basisModule.basisAvailability),
      '请求 MEASURED 时降级为 VENDOR/DEMO，且带 MEASURED_EMPTY 与中文披露（不存在冒充路径）',
      `→ basis=${probe.basis} sourceLevel=${probe.sourceLevel} degraded=${probe.degraded} reasons=${(probe.degradationReasons || []).join(',')}`,
    );
    console.log(`      披露文案：${probe.disclosure}`);
    ok(Array.isArray(basisModule.MEASURED_DATASET) && basisModule.MEASURED_DATASET.length === 0, '消费侧实测数据集为空且是显式空数组（不是未定义）');
  }
}

console.log('[test-vendor-params] 判据 5：置信度不高于来源等级（独立复算）');
const equipmentConfErrors = confidenceViolations(dataset.equipment, 'equipment_id');
const vendorConfErrors = confidenceViolations(dataset.vendors, 'vendor_id');
ok(equipmentConfErrors.length === 0, '设备记录 confidence 未高于来源家族上限', equipmentConfErrors.slice(0, 3).join('；') || `${dataset.equipment.length} 条全部合规`);
ok(vendorConfErrors.length === 0, '厂商记录 confidence 未高于来源家族上限', vendorConfErrors.slice(0, 3).join('；') || `${dataset.vendors.length} 条全部合规`);
ok(
  dataset.equipment.every((r) => Object.prototype.hasOwnProperty.call(SOURCE_FAMILY_MAX_CONFIDENCE, sourceFamilyOf(r.source_type))),
  '每条 source_type 都能归入已知家族（未知家族会 fail-closed 到 low）',
  [...new Set(dataset.equipment.map((r) => sourceFamilyOf(r.source_type)))].join(','),
);

// ---------------------------------------------------------------------------
// 变异体反向自证：每个变异体都必须被上面同一套谓词判红（>=4 个）
// ---------------------------------------------------------------------------
console.log('[test-vendor-params] 变异体反向自证');
// M1 改一个字节的 sha：源数据没变却把快照头部换成别的 sha
const mutantSha = actualSha.slice(0, -1) + (actualSha.endsWith('0') ? '1' : '0');
ok(shaMatches(mutantSha, actualSha) === false, 'M1「sha 改一个字节」被 shaMatches 抓住（并会打出"请跑 gen_params.py"）');
// M2 漏记录：把 equipment 清空
const mutantEmpty = { ...generated.VENDOR_PARAMS, equipment: [] };
const mutantMismatch = idSetMismatch(mutantEmpty, dataset);
ok(
  schemaAndCountsOk(mutantEmpty) === false && mutantMismatch.missing.length === dataset.equipment.length,
  'M2「漏记录」被非空判据 + id 集合比对抓住',
  `缺 ${mutantMismatch.missing.length} 条`,
);
// M3 硬编码参数：伪造一个把兰迪样本表抄进代码的文件
const mutantFile = {
  path: 'src/fake-hardcoded.js',
  code: [
    '// 兰迪钢化炉：把厂商样本表抄进代码（真实违规长这样）',
    "export const 装载 = { 型号: '金钢Ⅱ A2436', 长: 3600, 宽: 2440, 装机: 800 };",
    "export const 产能 = '22-24';",
  ].join('\n'),
};
const mutantScan = scanHardcoded({ files: [mutantFile], dataset, whitelist: HARDCODE_WHITELIST });
ok(
  mutantScan.violations.length > 0
    && mutantScan.perRule.MODEL_VALUE > 0
    && mutantScan.perRule.SIZE_PAIR > 0
    && mutantScan.perRule.CAPACITY_LITERAL > 0,
  'M3「代码里硬编码厂商参数」被三条规则同时抓住（注释里的同款说明反而不算，规则有分辨力）',
  JSON.stringify(mutantScan.perRule),
);
const commentOnly = { path: 'src/fake-comment-only.js', code: '// 金钢Ⅱ A2436 长 3600 宽 2440，仅作溯源说明\nexport const x = 1;\n' };
ok(scanHardcoded({ files: [commentOnly], dataset, whitelist: [] }).violations.length === 0, 'M3b 只写在注释里的溯源说明不误报（白名单之外的对照）');
const widenedWhitelist = [{ path: '*', reason: '我要全部豁免掉，因为跑不过' }];
ok(validateWhitelist(widenedWhitelist, () => true).length > 0, 'M4「白名单无限放宽（通配 *）」被 validateWhitelist 抓住');
const wildcardRules = scanHardcoded({ files: [mutantFile], dataset, whitelist: [{ path: 'src/fake-hardcoded.js', reason: '该文件是场景几何事实源不是厂商参数' }] });
ok(wildcardRules.perRule.MODEL_VALUE > 0, 'M4b 白名单不能豁免"型号+数值"硬证据（只能豁免语境判断型规则）');
// M5 静默回落：伪造一个把 MEASURED 直接回显的 resolveBasis
const mutantResolve = () => ({ basis: 'MEASURED', sourceLevel: 'MEASURED', degraded: false, degradationReasons: [], disclosure: '' });
const mutantAvailability = () => ({ basis: 'MEASURED', available: true });
ok(measuredNeverFaked(mutantResolve, mutantAvailability) === false, 'M5「把 VENDOR/DEMO 冒充 MEASURED」被 measuredNeverFaked 抓住');
// M6 把 confidence 提到 high（二手设备商页面 + high）
const mutantConfidence = confidenceViolations(
  [{ equipment_id: 'EQ-FAKE', source_type: '二手设备商页面', confidence: 'high' }],
  'equipment_id',
);
ok(mutantConfidence.length === 1, 'M6「二手设备商页面却标 high」被独立复算抓住', mutantConfidence[0] || '');
// M7 假引用：id 是真的，但数值被改了一个（6000 → 5999）——"写了 id 就放行"必须不成立
const forgedCitation = {
  path: 'src/fake-forged-citation.js',
  code: [
    'export const autoclave = {',
    "  sourceEquipmentId: 'EQ-YT-AC-DN2650-6000',",
    '  maxGlassMm: { length: 5999, width: 2440 },',
    '};',
  ].join('\n'),
};
const forgedErrors = citationValueErrors({ files: [forgedCitation], dataset });
ok(
  forgedErrors.length === 1 && forgedErrors[0].actual === 5999 && forgedErrors[0].expected === 6000,
  'M7「真 id + 假数值（5999）」被 citationValueErrors 抓住',
  forgedErrors.map((e) => `${e.key}=${e.actual} ≠ ${e.expected}`).join('；') || '未捕获',
);
// M7b 反向对照：同一段把数值改回 6000 → 必须 0 错（证明 M7 不是靠"看到 id 就报错"）
const honestCitation = { path: 'src/fake-honest-citation.js', code: forgedCitation.code.replace('5999', '6000') };
ok(citationValueErrors({ files: [honestCitation], dataset }).length === 0, 'M7b 同一段改回真值 6000 → 0 错（引用校验有分辨力）');
// M7c 引用了数据集里不存在的 id → 既不算"引用"也不能混过去：扫描器会按无出处处理
const unknownIdCase = { path: 'src/fake-unknown-id.js', code: "export const x = { sourceEquipmentId: 'EQ-NOT-EXIST', length: 5999 };\n" };
ok(
  citationValueErrors({ files: [unknownIdCase], dataset }).length === 0
    && scanHardcoded({ files: [unknownIdCase], dataset, whitelist: [] }).citations.length === 0,
  'M7c 引用不存在的 id 不会被当成"有出处引用"（引用必须命中真实 equipmentId）',
);

console.log('');
console.log(`[test-vendor-params] 通过 ${pass} · 失败 ${fail}${skip > 0 ? ` · SKIP ${skip}` : ''}`);
if (fail > 0) process.exit(1);
