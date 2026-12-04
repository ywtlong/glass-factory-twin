// 物料迁移承载审计 · 清单导出(交底书05 的举证材料生成器)
//
// 目的:把 auditTransports() 的逐段判定结果导出为表格文件,便于作为申请附件的
//       实证材料提交 —— 每行一段迁移、承载方式、严重程度、说明,一目了然。
//
// 用法:
//   node scripts/export-transport-audit.mjs              # 输出 CSV
//   node scripts/export-transport-audit.mjs --csv out.csv
import { mkdirSync, writeFileSync } from 'node:fs';
import { auditTransports, auditSummary, PROCESS_GRAPH, canonicalRoute } from '../src/simulation/world-model.js';
import { SIM } from '../src/config/simulation-config.js';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--csv');
const OUT = outIdx >= 0 ? args[outIdx + 1] : 'docs/transport-audit.csv';

mkdirSync('docs', { recursive: true });

const rows = auditTransports(SIM);
const summary = auditSummary(SIM);

// CSV 转义:含逗号/引号/换行的字段加引号并转义内部引号
const q = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const header = ['序号', '源状态', '目标状态', '承载方式', '严重程度', '说明'];
const lines = [header.join(',')];
rows.forEach((r, i) => {
  lines.push([i + 1, r.from, r.to, r.transport, r.severity, r.issue].map(q).join(','));
});

// 附:统计与工艺图(便于人工核对节点边界)
lines.push('');
lines.push(['【统计】'].map(q).join(','));
lines.push(['合法迁移总数', summary.total].map(q).join(','));
lines.push(['合格', summary.ok].map(q).join(','));
lines.push(['轻微', summary.low].map(q).join(','));
lines.push(['中等', summary.medium].map(q).join(','));
lines.push(['高(悬空)', summary.high].map(q).join(','));
lines.push('');
lines.push(['【违规项】'].map(q).join(','));
if (summary.violations.length === 0) {
  lines.push(['无'].map(q).join(','));
} else {
  summary.violations.forEach((v) => {
    lines.push([v.from, v.to, v.transport, v.severity, v.issue].map(q).join(','));
  });
}
lines.push('');
lines.push(['【规范工艺图节点】'].map(q).join(','));
PROCESS_GRAPH.nodes.forEach((n) => {
  lines.push([n.key, n.name, n.kind].map(q).join(','));
});
lines.push('');
lines.push(['【按订单类型导出的规范路线】'].map(q).join(','));
lines.push(['夹胶', canonicalRoute('夹胶').join(' → ')].map(q).join(','));
lines.push(['中空', canonicalRoute('中空').join(' → ')].map(q).join(','));

writeFileSync(OUT, '\uFEFF' + lines.join('\n'), 'utf8'); // BOM 便于 Excel 正确识别中文

console.log('=== 物料迁移承载审计 · 导出 ===');
console.log(summary.lines.join('\n'));
console.log('');
console.log('逐段判定(前 12 行):');
console.log('  源状态 → 目标状态'.padEnd(34) + '承载方式'.padEnd(12) + '严重度');
rows.slice(0, 12).forEach((r) => {
  console.log(`  ${(r.from + ' → ' + r.to).padEnd(32)} ${r.transport.padEnd(11)} ${r.severity}`);
});
console.log('');
console.log(`违规项 ${summary.violations.length} 条 | 已导出 ${OUT}(${rows.length} 段迁移)`);

// 有违规项时以非零退出,便于作构建门禁
process.exit(summary.high > 0 ? 1 : 0);
