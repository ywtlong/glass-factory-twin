// DT-001 基线快照纯逻辑守卫
// 判据：分类优先级、porcelain -z 解析、汇总闭合、未分类必须阻断。
import {
  assertManifestClosure,
  classifyPath,
  parsePorcelainZ,
  statusKind,
  summarizeChanges,
} from './_lib/dt-baseline.mjs';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};

console.log('[test-dt-baseline] 分类规则');
ok(classifyPath('src/main.js').category === 'A', 'src/ 归 A');
ok(classifyPath('public/assets/furnace.glb').category === 'A', 'public/ 归 A');
ok(classifyPath('index.html').category === 'A', 'index.html 归 A');
ok(classifyPath('package.json').category === 'A', 'package.json 归 A');
ok(classifyPath('scripts/test-glass-sim.mjs').category === 'B', 'scripts/test-* 归 B');
ok(classifyPath('docs/digital-twin-leapfrog/README.md').category === 'B', 'docs/ 归 B');
ok(classifyPath('BACKLOG.md').category === 'B', 'BACKLOG 归 B');
ok(classifyPath('scripts/_attic/_verify.mjs').category === 'C', 'scripts/_attic 归 C');
ok(classifyPath('tmp-chrome-err.log').category === 'C', 'tmp-*.log 归 C');
ok(classifyPath('docs-tmp-u18a-bridge.png').category === 'C', 'docs-tmp-* 归 C');
ok(classifyPath('_bak-pdca-20261204-0715/BACKLOG.md').category === 'D', '_bak-pdca-* 归 D');
ok(classifyPath('backups/2026-12-04/a.js').category === 'D', 'backups/ 归 D');
ok(classifyPath('dist/assets/index-abc.js').category === 'D', 'dist/ 归 D');
ok(classifyPath('exports/furnace.glb').category === 'D', 'exports/ 归 D');
ok(classifyPath('mystery.bin').category === 'U', '未知文件必须归 U');

console.log('[test-dt-baseline] 输出目录排除');
ok(
  classifyPath('docs/digital-twin-leapfrog/evidence/baseline-2026-12-04/summary.json', {
    outRel: 'docs/digital-twin-leapfrog/evidence/baseline-2026-12-04',
  }).category === 'D',
  '证据输出目录自身不计入未分类'
);

console.log('[test-dt-baseline] porcelain -z 解析');
const simple = parsePorcelainZ(' M src/main.js\0?? docs/new.md\0D  docs/gone.md\0');
ok(simple.length === 3, '三条状态解析');
ok(simple[0].xy === ' M' && simple[0].path === 'src/main.js', '修改路径正确');
ok(simple[1].xy === '??' && simple[1].path === 'docs/new.md', '未跟踪路径正确');
ok(simple[2].xy === 'D ' && simple[2].path === 'docs/gone.md', '删除路径正确');
ok(statusKind(' M') === 'modified' && statusKind('??') === 'untracked' && statusKind('D ') === 'deleted', '状态类型映射正确');

const renamed = parsePorcelainZ('R  src/new name.js\0src/old name.js\0');
ok(renamed.length === 1, '重命名只产生一条记录');
ok(renamed[0].path === 'src/new name.js', '重命名新路径正确');
ok(renamed[0].origPath === 'src/old name.js', '重命名原路径正确');
ok(statusKind(renamed[0].xy) === 'renamed', '重命名类型正确');

const chinese = parsePorcelainZ('?? docs/中文 文件.md\0');
ok(chinese[0].path === 'docs/中文 文件.md', '中文与空格路径保持原样');

console.log('[test-dt-baseline] 汇总与闭合');
const items = [
  { xy: ' M', kind: 'modified', path: 'src/main.js', category: 'A', size: 100 },
  { xy: '??', kind: 'untracked', path: 'docs/new.md', category: 'B', size: 50 },
  { xy: '??', kind: 'untracked', path: 'tmp-x.log', category: 'C', size: 10 },
  { xy: '??', kind: 'untracked', path: '_bak-x/a.js', category: 'D', size: 5 },
];
const s = summarizeChanges(items);
ok(s.total === 4, '总数正确');
ok(s.byCategory.A.count === 1 && s.byCategory.B.count === 1, 'A/B 计数正确');
ok(s.byCategory.C.count === 1 && s.byCategory.D.count === 1, 'C/D 计数正确');
ok(s.totalBytes === 165, '总字节正确');
ok(s.topDirs[0].count >= 1, '顶层目录统计非空');
ok(assertManifestClosure(items, s).length === 0, '合法集合闭合通过');

const bad = items.concat([{ xy: '??', kind: 'untracked', path: 'mystery.bin', category: 'U', size: 1 }]);
const bs = summarizeChanges(bad);
const errors = assertManifestClosure(bad, bs);
ok(bs.unclassified === 1, '未分类计数正确');
ok(errors.some((e) => e.includes('未分类')), '未分类必须阻断');

const mismatch = assertManifestClosure(items, { ...s, total: 99 });
ok(mismatch.some((e) => e.includes('不一致')), '总数不一致必须报错');

console.log(`\n[test-dt-baseline] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
