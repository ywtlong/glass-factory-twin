// DT-303 CSV 导入器测试:纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:BOM、CRLF/LF、双引号转义、引号内逗号与换行、逗号/分号分隔探测、
// 表头别名映射、缺列报错、字段数不符、空行、数字转换与非法数字告警、
// 原始单元格保留、测量列、重复主键、来源兜底,以及导入结果可被 schema 校验。
import {
  importRawRecords,
  parseCsvTable,
  parseCsvRows,
  detectDelimiter,
  stripBom,
  normalizeHeaderName,
  MINIMUM_REQUIRED_COLUMNS,
} from '../src/calibration/import-csv.js';
import { validateRawMeasurements } from '../src/calibration/schema.js';

let ok = 0;
let fail = 0;
const log = [];
function section(name) {
  log.push(`\n# ${name}`);
}
function assert(cond, msg) {
  if (cond) ok++;
  else {
    fail++;
    log.push(`  ✗ ${msg}`);
  }
}
const codesOf = (list) => (list || []).map((e) => e.code);
const hasCode = (list, code) => codesOf(list).includes(code);

// ---------- 夹具:一条完整可校验的记录 ----------
const HEADER = [
  'recordId',
  'sourceSystem',
  'sourceRecordId',
  'equipmentId',
  'stationId',
  'lineId',
  'operationId',
  'startAt',
  'endAt',
  'clockQuality',
  'shiftId',
  'quantity',
  'unit',
  'result',
  'thicknessMm',
  'widthMm',
  'heightMm',
  'orderType',
  'pieceId',
  'defectCode',
  'durationMs',
  'extractedAt',
  'observedAt',
  'interruptionSeconds',
  'setupSeconds',
  'reworkOf',
];

const ROW_1 = [
  'R-0001',
  'MES',
  'MES-0001',
  'EQ-FURNACE-01',
  'ST-FURNACE',
  'TEMPERING',
  'OP-TEMPER',
  '2026-12-04T08:00:00+08:00',
  '2026-12-04T08:01:25+08:00',
  'SYNCED',
  'SHIFT-A',
  '1',
  'PANE',
  'PASS',
  '5',
  '1200',
  '800',
  'TEMPERED',
  'GL-0001',
  '',
  '85000',
  '2026-12-04T09:00:00+08:00',
  '2026-12-04T08:01:25+08:00',
  '0',
  '0',
  '',
];

const ROW_2 = [
  'R-0002',
  'PLC',
  'PLC-0002',
  'EQ-FURNACE-01',
  'ST-FURNACE',
  'TEMPERING',
  'OP-TEMPER',
  '2026-12-04T08:10:00+08:00',
  '2026-12-04T08:11:30+08:00',
  'SYNCED',
  'SHIFT-A',
  '1',
  'PANE',
  'FAIL',
  '6',
  '1500',
  '900',
  'LAMINATED',
  'GL-0002',
  'BUBBLE',
  '90000',
  '2026-12-04T09:00:00+08:00',
  '2026-12-04T08:11:30+08:00',
  '0',
  '0',
  '',
];

const line = (cells) => cells.join(',');
const BASIC_CSV = `${line(HEADER)}\n${line(ROW_1)}\n${line(ROW_2)}\n`;

// ---------- 基础工具 ----------
section('BOM / 分隔符 / 表头归一');
{
  assert(stripBom('\uFEFFabc') === 'abc', 'BOM 被剥离');
  assert(stripBom('abc') === 'abc', '无 BOM 原样返回');
  assert(detectDelimiter('a,b,c\n1,2,3') === ',', '逗号文件探测为逗号');
  assert(detectDelimiter('a;b;c\n1;2;3') === ';', '分号文件探测为分号');
  assert(detectDelimiter('a;b;"x;y;z"\n1;2;3') === ';', '引号内的分号不参与计数');
  assert(normalizeHeaderName('Start_At') === 'startat', '表头归一:大小写与下划线被消除');
  assert(normalizeHeaderName(' 观察 时间 ') === '观察时间', '表头归一:空白被消除');
}

section('BOM + CRLF 导入');
{
  const crlf = '\uFEFF' + BASIC_CSV.replace(/\n/g, '\r\n');
  const out = importRawRecords(crlf);
  assert(out.hasBom === true, '识别出 BOM');
  assert(out.delimiter === ',', '识别逗号分隔');
  assert(out.rowCount === 2, `CRLF + BOM 仍解析出 2 行,实际 ${out.rowCount}`);
  assert(out.errors.length === 0, `无错误,实际 ${JSON.stringify(out.errors)}`);
  assert(out.records[0].recordId === 'R-0001', '首字段未被 BOM 污染');
  assert(out.records[1].recordId === 'R-0002', '第二行完整解析');
  assert(out.records[0].rawPayload.csvRow === 2, 'rawPayload 记录原始行号(表头为第 1 行)');
}

section('引号:逗号 / 换行 / 转义双引号');
{
  const rowQuoted = ROW_1.slice();
  rowQuoted[2] = '"MES-0003,含逗号"';
  const csv = `${line(HEADER)}\n${line(rowQuoted)}\n`;
  const out = importRawRecords(csv);
  assert(out.records[0].sourceRecordId === 'MES-0003,含逗号', '引号内的逗号保留为字段内容');
  assert(out.errors.length === 0, '引号内逗号不导致列错位');

  // 追加一个引号内含换行的未映射列,验证解析器不会把一行拆成两行
  const csv2 = `${line(HEADER)},备注\n${line(ROW_1)},"备\n注"\n`;
  const out2 = importRawRecords(csv2);
  assert(out2.rowCount === 1, `引号内换行不产生额外记录,实际 ${out2.rowCount}`);
  assert(out2.records[0].rawPayload['备注'] === '备\n注', '引号内换行原样保留在 rawPayload');
  assert(out2.records[0].rawPayload.csvRow === 2, '含换行的记录行号仍是起始行 2');

  const escaped = `${line(HEADER)},备注\n${line(ROW_1)},"他说""退回""了"\n`;
  const out3 = importRawRecords(escaped);
  assert(out3.records[0].rawPayload['备注'] === '他说"退回"了', '"" 转义还原为单个双引号');
  assert(out3.records[0].recordId === 'R-0001', '转义引号不影响其他列');

  const rows = parseCsvRows('a,"b,c"\r\n"d""e",f\n');
  assert(rows.length === 2, 'parseCsvRows 处理 CRLF 与 LF 混排');
  assert(rows[1].cells[0] === 'd"e' && rows[1].cells[1] === 'f', 'parseCsvRows 正确还原转义');
}

section('分号分隔');
{
  const semi = `${HEADER.join(';')}\n${ROW_1.join(';')}\n${ROW_2.join(';')}\n`;
  const out = importRawRecords(semi);
  assert(out.delimiter === ';', '自动探测分号');
  assert(out.rowCount === 2, '分号文件解析出 2 条记录');
  assert(out.records[0].equipmentId === 'EQ-FURNACE-01', '分号文件字段正确落位');
}

section('表头别名映射');
{
  const header2 = HEADER.map((h) => (h === 'startAt' ? 'start_at' : h === 'endAt' ? 'END_AT' : h));
  const csv = `${header2.join(',')}\n${ROW_1.join(',')}\n`;
  const out = importRawRecords(csv);
  assert(out.records[0].startAtIso === '2026-12-04T08:00:00+08:00', 'start_at 映射到 startAtIso');
  assert(out.records[0].endAtIso === '2026-12-04T08:01:25+08:00', 'END_AT 映射到 endAtIso');
  assert(out.columnMap['start_at'] === 'startAtIso', 'columnMap 暴露实际映射关系');
}

section('缺列报错');
{
  const headerNoClock = HEADER.filter((h) => h !== 'clockQuality');
  const csv = `${headerNoClock.join(',')}\n`;
  const out = importRawRecords(csv);
  assert(hasCode(out.errors, 'CSV_MISSING_COLUMN'), '缺必填列报 CSV_MISSING_COLUMN');
  const missingErr = out.errors.find((e) => e.code === 'CSV_MISSING_COLUMN');
  assert(missingErr.columns.includes('clockQuality'), '缺列错误列出具体列名');
  assert(out.missingColumns.length === 1 && out.missingColumns[0] === 'clockQuality', 'missingColumns 暴露缺列');
  assert(
    MINIMUM_REQUIRED_COLUMNS.includes('startAtIso') && MINIMUM_REQUIRED_COLUMNS.includes('equipmentId'),
    '最小必填列覆盖 04 §4.3 补采字段',
  );

  const empty = importRawRecords('\uFEFF\n\n');
  assert(hasCode(empty.errors, 'CSV_EMPTY_INPUT'), '空输入报 CSV_EMPTY_INPUT');
  assert(empty.rowCount === 0, '空输入没有记录');
}

section('字段数与空行');
{
  const csv = `${line(HEADER)}\n${line(ROW_1)}\n${line(ROW_1.slice(0, 5))}\n\n${line(ROW_2)}\n`;
  const out = importRawRecords(csv);
  assert(hasCode(out.errors, 'CSV_ROW_FIELD_COUNT'), '字段数不符报 CSV_ROW_FIELD_COUNT');
  assert(out.rowCount === 2, `坏行被跳过但仍记录错误,实际 ${out.rowCount} 条`);
  const bad = out.errors.find((e) => e.code === 'CSV_ROW_FIELD_COUNT');
  assert(bad.row === 3, `错误定位到原始行号 3,实际 ${bad.row}`);

  const table = parseCsvTable(`${line(HEADER)}\n\n${line(ROW_1)}\n\n`);
  assert(table.blankLineCount === 2, '空行被计数而不是当成记录');
  assert(table.rows.length === 1, '空行不计入数据行');
}

section('类型转换');
{
  const out = importRawRecords(BASIC_CSV);
  assert(out.records[0].quantity === 1 && out.records[1].quantity === 1, '数量转为数字');
  assert(out.records[0].durationMs === 85000, 'durationMs 转为数字');
  assert(out.records[0].product.thicknessMm === 5, '厚度进入 product 嵌套字段');
  assert(out.records[1].product.orderType === 'LAMINATED', '订单类型进入 product');
  assert(out.records[0].defectCode === null, '空单元格转 null 而不是空串');
  assert(out.records[0].rawPayload.interruptionSeconds === 0, '补采字段进入 rawPayload');

  const bad = `${line(HEADER)}\n${line(ROW_1.map((c, i) => (i === 11 ? 'abc' : c)))}\n`;
  const outBad = importRawRecords(bad);
  assert(hasCode(outBad.warnings, 'CSV_BAD_NUMBER'), '非法数字产生 CSV_BAD_NUMBER 告警');
  assert(outBad.records[0].quantity === null, '非法数字置 null 而不是 0');
}

section('原始内容保留与测量列');
{
  const csv = `${line(HEADER)},备注,temperTemp\n${line(ROW_1)},"现场补录",640\n`;
  const out = importRawRecords(csv, { measurementColumns: { temperTemp: { key: 'temperTemp', unit: 'C' } } });
  assert(out.unmappedColumns.includes('备注'), '未映射列进入 unmappedColumns');
  assert(out.records[0].rawPayload['备注'] === '现场补录', '未映射列内容保留在 rawPayload');
  assert(out.records[0].measurements.temperTemp.value === 640, '测量列按 measurementColumns 映射');
  assert(out.records[0].measurements.temperTemp.unit === 'C', '测量列带显式单位');
  assert(out.records[0].rawPayload.csv.recordId === 'R-0001', 'rawPayload.csv 保留整行原始单元格');
}

section('主键与来源兜底');
{
  const dup = `${line(HEADER)}\n${line(ROW_1)}\n${line(ROW_1)}\n`;
  const out = importRawRecords(dup);
  assert(hasCode(out.warnings, 'CSV_DUPLICATE_RECORD_ID'), '重复 recordId 产生告警');
  assert(out.rowCount === 2, '重复主键不静默丢弃行(交由后续规则处理)');

  const headerNoSource = HEADER.filter((h) => h !== 'sourceSystem');
  const rowNoSource = ROW_1.filter((_, i) => HEADER[i] !== 'sourceSystem');
  const out2 = importRawRecords(`${headerNoSource.join(',')}\n${rowNoSource.join(',')}\n`, {
    sourceSystemFallback: 'MANUAL',
    requiredColumns: MINIMUM_REQUIRED_COLUMNS.filter((c) => c !== 'sourceSystem'),
  });
  assert(out2.records[0].sourceSystem === 'MANUAL', '缺来源列时按调用方声明兜底');
  assert(hasCode(out2.warnings, 'CSV_SOURCE_FALLBACK'), '兜底必须留痕(不允许静默伪装)');
}

section('导入结果可被 schema 校验');
{
  const out = importRawRecords(BASIC_CSV);
  const check = validateRawMeasurements(out.records);
  assert(check.ok === true, `导入的 2 条记录通过 RawMeasurement 校验,实际 ${JSON.stringify(check.errors)}`);

  const failRecord = out.records[1];
  assert(failRecord.result === 'FAIL' && failRecord.defectCode === 'BUBBLE', 'FAIL 记录携带缺陷码');

  const missingTimeHeader = HEADER.map((h) => (h === 'startAt' ? 'start_at_typo' : h));
  const out3 = importRawRecords(`${missingTimeHeader.join(',')}\n${ROW_1.join(',')}\n`);
  assert(hasCode(out3.errors, 'CSV_MISSING_COLUMN'), '时间列改写错名即报缺列,不静默当空值');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) {
  console.error('FAIL');
  process.exit(1);
}
console.log('OK');
