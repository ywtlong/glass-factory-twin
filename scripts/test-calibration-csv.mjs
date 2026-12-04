// DT-303 离线校准 CSV 导入守卫
import { importRawRecords, parseCsvTable } from '../src/calibration/import-csv.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const HEADER = 'recordId,sourceSystem,sourceRecordId,equipmentId,operationId,startAtIso,endAtIso,clockQuality,shiftId,quantity,unit,result,thicknessMm,widthMm,heightMm,orderType';
const row = (id = 'R1', notes = '') => `${id},MES,S1,EQ1,OP1,2026-12-04T08:00:00+08:00,2026-12-04T08:01:00+08:00,SYNCED,DAY,1,PANE,PASS,6,1000,2000,钢化${notes}`;

console.log('[test-calibration-csv] 基础解析');
const base = importRawRecords(`${HEADER}\n${row()}\n`);
ok(base.errors.length === 0, '合法 CSV 无错误');
ok(base.records.length === 1, '产出一条记录');
ok(base.records[0].recordId === 'R1', 'recordId 映射正确');
ok(base.records[0].product.thicknessMm === 6, '厚度转数字');
ok(base.records[0].quantity === 1, '数量转整数');
ok(base.records[0].unit === 'PANE', '单位保留');
ok(base.records[0].rawPayload.csvRow === 2, '原始行号保留');

console.log('[test-calibration-csv] BOM 与换行');
const bom = importRawRecords(`\uFEFF${HEADER}\r\n${row()}\r\n`);
ok(bom.hasBom === true, '识别 BOM');
ok(bom.errors.length === 0, 'BOM 不产生错误');
ok(bom.records.length === 1, 'CRLF 行数正确');
const blank = parseCsvTable(`${HEADER}\n\n${row()}\n\n`);
ok(blank.blankLineCount === 2, '空行计数正确');

console.log('[test-calibration-csv] 分隔符与引号');
const semi = importRawRecords(`${HEADER.replace(/,/g, ';')}\n${row().replace(/,/g, ';')}\n`);
ok(semi.delimiter === ';', '识别分号分隔');
ok(semi.records.length === 1 && semi.records[0].recordId === 'R1', '分号 CSV 可导入');
const quoted = importRawRecords(`${HEADER}\nR1,MES,S1,EQ1,OP1,2026-12-04T08:00:00+08:00,2026-12-04T08:01:00+08:00,SYNCED,DAY,1,PANE,PASS,6,1000,2000,"钢化,超白"\n`);
ok(quoted.records[0].product.orderType === '钢化,超白', '引号内逗号不拆列');

console.log('[test-calibration-csv] 缺列与重复列');
const missing = importRawRecords('recordId,sourceSystem\nR1,MES\n');
ok(missing.errors.some((e) => e.code === 'CSV_MISSING_COLUMN'), '缺必填列报错');
const duplicate = parseCsvTable('recordId,recordId\nA,B\n');
ok(duplicate.errors.some((e) => e.code === 'CSV_DUPLICATE_COLUMN'), '重复列名报错');
const empty = parseCsvTable('');
ok(empty.errors.some((e) => e.code === 'CSV_EMPTY_INPUT'), '空输入报错');

console.log('[test-calibration-csv] 行级错误与警告');
const badNumber = importRawRecords(`${HEADER}\n${row('R1').replace(',6,1000,2000,', ',abc,1000,2000,')}\n`);
ok(badNumber.warnings.some((e) => e.code === 'CSV_BAD_NUMBER'), '非法数字记警告并置 null');
const dupId = importRawRecords(`${HEADER}\n${row('R1')}\n${row('R1')}\n`);
ok(dupId.warnings.some((e) => e.code === 'CSV_DUPLICATE_RECORD_ID'), '重复 recordId 记警告');
const unknownUnit = importRawRecords(`${HEADER}\n${row('R1').replace(',PANE,', ',BOX,')}\n`);
ok(unknownUnit.warnings.some((e) => e.code === 'CSV_UNKNOWN_UNIT'), '未知单位记警告');
const unmapped = importRawRecords(`${HEADER},备注\n${row('R1')},现场\n`);
ok(unmapped.unmappedColumns.includes('备注'), '未映射列被记录');
ok(unmapped.errors.length === 0, '未映射列不阻断');

const fieldCount = importRawRecords(`${HEADER}\nR1,MES\n`);
ok(fieldCount.errors.some((e) => e.code === 'CSV_ROW_FIELD_COUNT'), '字段数不匹配报错');

console.log(`\n[test-calibration-csv] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
