// 零依赖 CSV 导入器(DT-303)。
// 依据 04-离线校准与效果验证详细设计 第 4 章(采集与导入 / 数据字典 / 最小补采字段)
// 与 05-接口契约与数据Schema 第 5 章(CalibrationDataset 必需字段)。
//
// 设计取舍:
//   1. 不引入第三方 CSV 库 —— 构建体积与供应链风险都要控,解析器本身足够小;
//   2. 解析与映射分离:parseCsvTable 只认分隔符与引号,importRawRecords 才做表头映射;
//   3. 表头映射容忍别名(startAt / start_at / 开始时间 归一后同键),
//      缺必填列直接报错而不是补齐默认值 —— 缺列意味着这批数据不可校准;
//   4. 类型转换失败不静默:转 null 同时写入 warnings,由清洗层决定是否排除;
//   5. 原始单元格全量保留在 rawPayload.csv 中(04 §5.4 保留原始记录)。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO,输入字符串,输出普通对象。

import { QUANTITY_UNITS, CLOCK_QUALITY_VALUES, RESULT_VALUES, SOURCE_SYSTEMS } from './schema.js';

// ---------- 基础:去 BOM / 分隔符探测 ----------

export function stripBom(text) {
  const s = typeof text === 'string' ? text : '';
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

// 分隔符探测:只看表头行,且跳过引号内的分隔符。
// 现场导出常见两种:逗号(MES 英文导出)与分号(欧洲/Excel 中文区域导出)。
export function detectDelimiter(text) {
  const s = stripBom(typeof text === 'string' ? text : '');
  let inQuotes = false;
  let comma = 0;
  let semicolon = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') {
      if (inQuotes && s[i + 1] === '"') {
        i++; // 转义双引号
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === ',') comma++;
    else if (ch === ';') semicolon++;
    else if (ch === '\n') break; // 表头行结束
  }
  return semicolon > comma ? ';' : ',';
}

// ---------- 解析:引号 / CRLF / LF ----------

// 返回 [{ cells: string[], lineNumber: number }]。
// 支持:双引号包裹字段、"" 转义、字段内换行、CRLF 与 LF 混排。
export function parseCsvRows(text, delimiter) {
  const s = stripBom(typeof text === 'string' ? text : '');
  const d = delimiter || detectDelimiter(s);
  const rows = [];
  let cells = [];
  let cur = '';
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cur += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      if (ch === '\n') line++;
      cur += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      if (cur.length === 0) {
        inQuotes = true;
      } else {
        // 非字段起始位置的引号:按普通字符处理,避免整行解析失败
        cur += ch;
      }
      i++;
      continue;
    }

    if (ch === d) {
      cells.push(cur);
      cur = '';
      i++;
      continue;
    }

    if (ch === '\r') {
      i++; // CRLF 的 CR 丢弃,只认 LF 作为行结束
      continue;
    }

    if (ch === '\n') {
      cells.push(cur);
      rows.push({ cells, lineNumber: rowLine });
      cells = [];
      cur = '';
      line++;
      rowLine = line;
      i++;
      continue;
    }

    cur += ch;
    i++;
  }

  if (cur.length > 0 || cells.length > 0) {
    cells.push(cur);
    rows.push({ cells, lineNumber: rowLine });
  }

  return rows;
}

// ---------- 表:表头 + 数据行 ----------

export function parseCsvTable(text, options = {}) {
  const raw = typeof text === 'string' ? text : '';
  const hasBom = raw.charCodeAt(0) === 0xfeff;
  const delimiter = options.delimiter || detectDelimiter(raw);
  const allRows = parseCsvRows(raw, delimiter);
  const errors = [];

  // 空行(全部单元格为空)不是记录,计入 blankLineCount 以便报告
  const nonBlank = allRows.filter((r) => r.cells.some((c) => c.trim() !== ''));
  const blankLineCount = allRows.length - nonBlank.length;

  if (nonBlank.length === 0) {
    errors.push({ code: 'CSV_EMPTY_INPUT', row: null, message: 'CSV 内容为空(去 BOM 后没有任何行)' });
    return {
      header: [],
      headerLine: null,
      rows: [],
      delimiter,
      hasBom,
      blankLineCount,
      errors,
    };
  }

  const headerRow = nonBlank[0];
  const header = headerRow.cells.map((c) => c.trim());
  const rows = nonBlank.slice(1);

  // 表头自检:空列名 / 重复列名
  const seen = new Map();
  header.forEach((name, idx) => {
    if (name === '') {
      errors.push({
        code: 'CSV_EMPTY_COLUMN_NAME',
        row: headerRow.lineNumber,
        message: `表头第 ${idx + 1} 列没有列名,无法映射`,
      });
      return;
    }
    if (seen.has(name)) {
      errors.push({
        code: 'CSV_DUPLICATE_COLUMN',
        row: headerRow.lineNumber,
        message: `表头列名重复:"${name}"(第 ${seen.get(name) + 1} 列与第 ${idx + 1} 列)`,
      });
    } else {
      seen.set(name, idx);
    }
  });

  return {
    header,
    headerLine: headerRow.lineNumber,
    rows,
    delimiter,
    hasBom,
    blankLineCount,
    errors,
  };
}

// ---------- 表头归一与映射 ----------

// 归一规则:去空白、去下划线/连字符/点、转小写,使 startAt / start_at / start-at 同键。
export function normalizeHeaderName(name) {
  return String(name || '')
    .replace(/[\s_\-.]/g, '')
    .trim()
    .toLowerCase();
}

// 默认列映射:归一后的 CSV 列名 -> raw record 的目标字段路径。
// 覆盖 04 §4.3 最小补采字段全集。
export const DEFAULT_COLUMN_MAP = Object.freeze({
  recordid: 'recordId',
  recordsid: 'recordId',
  sourceid: 'sourceRecordId',
  sourcerecordid: 'sourceRecordId',
  source: 'sourceSystem',
  sourcesystem: 'sourceSystem',
  extractedat: 'extractedAt',
  observedat: 'observedAtIso',
  observedatiso: 'observedAtIso',
  clockquality: 'clockQuality',
  clock: 'clockQuality',
  equipmentid: 'equipmentId',
  equipment: 'equipmentId',
  stationid: 'stationId',
  station: 'stationId',
  lineid: 'lineId',
  line: 'lineId',
  shiftid: 'shiftId',
  shift: 'shiftId',
  orderid: 'orderId',
  order: 'orderId',
  pieceid: 'pieceId',
  piece: 'pieceId',
  kitid: 'kitId',
  kit: 'kitId',
  batchid: 'batchId',
  batch: 'batchId',
  operationid: 'operationId',
  operation: 'operationId',
  opid: 'operationId',
  startat: 'startAtIso',
  startatiso: 'startAtIso',
  starttime: 'startAtIso',
  endat: 'endAtIso',
  endatiso: 'endAtIso',
  endtime: 'endAtIso',
  durationms: 'durationMs',
  result: 'result',
  qcresult: 'result',
  defectcode: 'defectCode',
  quantity: 'quantity',
  qty: 'quantity',
  unit: 'unit',
  thicknessmm: 'product.thicknessMm',
  widthmm: 'product.widthMm',
  heightmm: 'product.heightMm',
  ordertype: 'product.orderType',
  // 以下三项不在 RawMeasurement 顶层接口内,按 04 §4.3 补采字段存入 rawPayload
  interruptionseconds: 'rawPayload.interruptionSeconds',
  setupseconds: 'rawPayload.setupSeconds',
  reworkof: 'rawPayload.reworkOf',
  timescale: 'rawPayload.timeScale',
});

// 必填列(按归一后的列名判断,别名任一命中即可)。
// 缺失任何一列都表示这批数据不足以做工序级校准(04 §2.2)。
export const MINIMUM_REQUIRED_COLUMNS = Object.freeze([
  'recordId',
  'sourceSystem',
  'sourceRecordId',
  'equipmentId',
  'operationId',
  'startAtIso',
  'clockQuality',
  'shiftId',
  'quantity',
  'unit',
  'result',
]);

// 字段类型:number 用宽松转换(空 -> null),其余按字符串传递,由 schema 严格校验
const NUMBER_FIELDS = new Set([
  'durationMs',
  'quantity',
  'product.thicknessMm',
  'product.widthMm',
  'product.heightMm',
  'rawPayload.interruptionSeconds',
  'rawPayload.setupSeconds',
  'rawPayload.timeScale',
]);

const INT_FIELDS = new Set(['quantity']);

function setPath(target, path, value) {
  const parts = path.split('.');
  let node = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!node[key] || typeof node[key] !== 'object') node[key] = {};
    node = node[key];
  }
  node[parts[parts.length - 1]] = value;
}

// 空串/仅空白一律视为 null(契约原则 6:未知值用 null,不用魔法数字)
function emptyToNull(raw) {
  const v = typeof raw === 'string' ? raw.trim() : raw;
  if (v === '' || v === undefined) return null;
  return v;
}

function coerceNumber(raw, field, ctx) {
  const v = emptyToNull(raw);
  if (v === null) return null;
  // 允许千分位逗号与全角空格,其余非数字一律报 warning 并置 null
  const cleaned = String(v).replace(/[,\s]/g, '').replace(/，/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) {
    ctx.warnings.push({
      code: 'CSV_BAD_NUMBER',
      row: ctx.rowNumber,
      field,
      message: `第 ${ctx.rowNumber} 行 ${field} 不是数字:"${String(raw)}",已置为 null`,
    });
    return null;
  }
  if (INT_FIELDS.has(field)) {
    if (!Number.isInteger(n)) {
      ctx.warnings.push({
        code: 'CSV_BAD_NUMBER',
        row: ctx.rowNumber,
        field,
        message: `第 ${ctx.rowNumber} 行 ${field} 不是整数:"${String(raw)}",已置为 null`,
      });
      return null;
    }
  }
  return n;
}

// ---------- 主入口:把 CSV 文本转成 raw records ----------

/**
 * @param {string} text CSV 文本(可带 BOM,CRLF/LF 均可)
 * @param {object} [options]
 * @param {string} [options.delimiter] 强制分隔符,默认自动探测
 * @param {object} [options.columnMap] 追加/覆盖列映射(归一列名 -> 字段路径)
 * @param {string[]} [options.requiredColumns] 必填字段路径,默认 MINIMUM_REQUIRED_COLUMNS
 * @param {object} [options.measurementColumns] 测量列: { 'CSV 列名': { key, unit } }
 * @param {string} [options.sourceSystemFallback] CSV 无 sourceSystem 列时的兜底来源(仍会记录 warning)
 */
export function importRawRecords(text, options = {}) {
  const table = parseCsvTable(text, options);
  const errors = [...table.errors];
  const warnings = [];
  const records = [];

  if (table.header.length === 0) {
    return {
      records,
      errors,
      warnings,
      header: table.header,
      rowCount: 0,
      delimiter: table.delimiter,
      hasBom: table.hasBom,
      blankLineCount: table.blankLineCount,
      columnMap: {},
      unmappedColumns: [],
    };
  }

  const map = { ...DEFAULT_COLUMN_MAP, ...(options.columnMap || {}) };
  const measurementColumns = options.measurementColumns || {};

  // 列索引 -> 目标字段路径
  const headerPlan = table.header.map((name) => {
    const norm = normalizeHeaderName(name);
    if (measurementColumns[name]) return { csvName: name, path: null, measurement: measurementColumns[name] };
    const path = map[norm];
    return { csvName: name, path: path || null, measurement: null };
  });

  const mappedPaths = new Set(headerPlan.filter((h) => h.path).map((h) => h.path));
  const unmappedColumns = headerPlan.filter((h) => !h.path && !h.measurement).map((h) => h.csvName);

  // 缺列检查:一眼报全,不做默认值兜底
  const requiredColumns = options.requiredColumns || MINIMUM_REQUIRED_COLUMNS;
  const missingColumns = requiredColumns.filter((p) => !mappedPaths.has(p));
  if (missingColumns.length > 0) {
    errors.push({
      code: 'CSV_MISSING_COLUMN',
      row: table.headerLine,
      columns: missingColumns,
      message: `缺少必填列:${missingColumns.join(', ')}(数据集不足以做工序级校准)`,
    });
    // 缺列时仍继续解析,便于一次看到所有问题;但调用方应视为导入失败
  }

  for (const row of table.rows) {
    if (row.cells.length !== table.header.length) {
      errors.push({
        code: 'CSV_ROW_FIELD_COUNT',
        row: row.lineNumber,
        message: `第 ${row.lineNumber} 行有 ${row.cells.length} 个字段,表头为 ${table.header.length} 个,该行未导入`,
      });
      continue;
    }

    const ctx = { warnings, rowNumber: row.lineNumber };
    const draft = {
      recordId: null,
      sourceSystem: null,
      sourceRecordId: null,
      extractedAt: null,
      observedAtIso: null,
      clockQuality: null,
      equipmentId: null,
      stationId: null,
      lineId: null,
      shiftId: null,
      orderId: null,
      pieceId: null,
      kitId: null,
      batchId: null,
      product: { thicknessMm: null, widthMm: null, heightMm: null, orderType: null },
      operationId: null,
      startAtIso: null,
      endAtIso: null,
      durationMs: null,
      result: null,
      defectCode: null,
      quantity: null,
      unit: null,
      measurements: {},
      rawPayload: {},
    };

    const rawCsv = {};
    headerPlan.forEach((plan, idx) => {
      const cell = row.cells[idx];
      if (plan.measurement) {
        const def = plan.measurement;
        const key = def.key || plan.csvName;
        const unit = def.unit || 'RATIO';
        const v = coerceNumber(cell, key, ctx);
        draft.measurements[key] = { value: v, unit };
        rawCsv[plan.csvName] = cell;
        return;
      }
      if (!plan.path) {
        // 未映射列不丢:整体保留在 rawPayload.csv 中
        if (cell !== '') draft.rawPayload[plan.csvName] = cell;
        rawCsv[plan.csvName] = cell;
        return;
      }
      rawCsv[plan.csvName] = cell;
      if (NUMBER_FIELDS.has(plan.path)) {
        setPath(draft, plan.path, coerceNumber(cell, plan.path, ctx));
      } else {
        setPath(draft, plan.path, emptyToNull(cell));
      }
    });

    // 来源兜底:显式传入才补,并且必须留痕(不允许静默伪装成实测)
    if (draft.sourceSystem === null && options.sourceSystemFallback) {
      draft.sourceSystem = options.sourceSystemFallback;
      warnings.push({
        code: 'CSV_SOURCE_FALLBACK',
        row: row.lineNumber,
        message: `第 ${row.lineNumber} 行缺少 sourceSystem,已按调用方声明填 "${options.sourceSystemFallback}"`,
      });
    }

    draft.rawPayload.csvRow = row.lineNumber;
    draft.rawPayload.csv = rawCsv;
    draft.rawPayload.csvFile = options.fileName || null;
    records.push(draft);
  }

  // 数据集内 recordId 重复检查(主键唯一,契约原则 2)
  const seenIds = new Map();
  for (const rec of records) {
    if (typeof rec.recordId !== 'string' || rec.recordId === '') continue;
    if (seenIds.has(rec.recordId)) {
      warnings.push({
        code: 'CSV_DUPLICATE_RECORD_ID',
        row: rec.rawPayload.csvRow,
        message: `recordId "${rec.recordId}" 重复(首次出现在第 ${seenIds.get(rec.recordId)} 行)`,
      });
    } else {
      seenIds.set(rec.recordId, rec.rawPayload.csvRow);
    }
  }

  // 枚举提示:不合法的值留给 schema 报错,这里只做一眼能看到的汇总
  for (const rec of records) {
    const rowNo = rec.rawPayload.csvRow;
    if (rec.sourceSystem !== null && !SOURCE_SYSTEMS.includes(rec.sourceSystem)) {
      warnings.push({
        code: 'CSV_UNKNOWN_SOURCE',
        row: rowNo,
        message: `第 ${rowNo} 行 sourceSystem "${rec.sourceSystem}" 不在白名单内`,
      });
    }
    if (rec.clockQuality !== null && !CLOCK_QUALITY_VALUES.includes(rec.clockQuality)) {
      warnings.push({
        code: 'CSV_UNKNOWN_CLOCK_QUALITY',
        row: rowNo,
        message: `第 ${rowNo} 行 clockQuality "${rec.clockQuality}" 不在 [${CLOCK_QUALITY_VALUES.join(', ')}] 内`,
      });
    }
    if (rec.result !== null && !RESULT_VALUES.includes(rec.result)) {
      warnings.push({
        code: 'CSV_UNKNOWN_RESULT',
        row: rowNo,
        message: `第 ${rowNo} 行 result "${rec.result}" 不在 [${RESULT_VALUES.join(', ')}] 内`,
      });
    }
    if (rec.unit !== null && !QUANTITY_UNITS.includes(rec.unit)) {
      warnings.push({
        code: 'CSV_UNKNOWN_UNIT',
        row: rowNo,
        message: `第 ${rowNo} 行 unit "${rec.unit}" 不在 [${QUANTITY_UNITS.join(', ')}] 内`,
      });
    }
  }

  return {
    records,
    errors,
    warnings,
    header: table.header,
    rowCount: records.length,
    delimiter: table.delimiter,
    hasBom: table.hasBom,
    blankLineCount: table.blankLineCount,
    columnMap: Object.fromEntries(headerPlan.filter((h) => h.path).map((h) => [h.csvName, h.path])),
    unmappedColumns,
    missingColumns,
  };
}
