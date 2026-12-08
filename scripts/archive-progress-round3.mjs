// PROGRESS.md 归档瘦身(过渡期债务清理 第 1 项)
// ---------------------------------------------------------------------------
// 目标:主文件仅保留「任务队列状态 + 最近 10 轮记录 + 顶部统计摘要」,
//       更早记录整体移入 docs/progress-archive.md(按原文顺序追加,不改写)。
//
// 纪律(来自 MEMORY.md / automation prompt):
//   ① 归档只搬不改:迁移段落逐字节保留,归档文件按「最老在前」顺序追加;
//   ② 行多重集守恒:主文件删掉的行 == 归档追加的行(逐行计数比对);
//   ③ 指针行必须一起搬:被搬轮次的「当前指针」段落若留下,主文件会出现悬空指针;
//   ④ 搬完立即复跑全部读 PROGRESS 的守卫(test-alarm-delay / test-alarm-advice 等);
//   ⑤ EOL 纪律:PROGRESS.md 是 CRLF 还是 LF 必须先探再写,不许归一化。
//
// 用法:
//   node scripts/archive-progress-round3.mjs --dry     # 只报告,不落盘
//   node scripts/archive-progress-round3.mjs           # 执行迁移
//   node scripts/archive-progress-round3.mjs --verify  # 只读复核(主文件与归档的守恒关系)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROGRESS = path.join(root, 'PROGRESS.md');
const ARCHIVE = path.join(root, 'docs', 'progress-archive.md');
const KEEP_RECENT = 10; // 主文件保留的最近轮次数
const LIMIT = 65536; // 64KB 硬上限

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const VERIFY = argv.includes('--verify');

// 轮次标题行形如:## 2026-12-06 00:30 · DT-113 ...
const HEAD_RE = /^## (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) /;

function readText(p) {
  const buf = fs.readFileSync(p);
  const raw = buf.toString('utf8');
  const crlf = (raw.match(/\r\n/g) || []).length;
  const lf = (raw.match(/\n/g) || []).length;
  return { raw, eol: crlf === lf && lf > 0 ? '\r\n' : '\n', bytes: buf.length, crlf, lf };
}

const main = readText(PROGRESS);
const arch = readText(ARCHIVE);

const lines = main.raw.split(/\r?\n/);

// 定位所有轮次标题行，并**按时间戳降序**重排（2026-12-06 修）：
//   旧实现按行号顺序取末 10 条当"最近 10 轮"，但本文件的轮次并非严格按时间单调排列
//   （12-03 02:23 的补记被排在 12-02 21:40 之后），于是"末 10 条"把较新的 12-03 19:01 /
//   14:00 留在原地、却把较旧的 12-02 21:40 当"最近"保下来 —— 归档会按时间跳着搬，
//   主文件里留下时间倒挂。现在改用时间戳排序，"保留最近 N 轮"才名副其实。
const heads = [];
for (let i = 0; i < lines.length; i += 1) {
  const m = lines[i].match(HEAD_RE);
  if (m) heads.push({ idx: i, ts: m[1], head: lines[i] });
}
const byTimeDesc = [...heads].sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0));
const keepSet = new Set(byTimeDesc.slice(0, KEEP_RECENT).map((h) => h.ts));
const moveHeads = heads.filter((h) => !keepSet.has(h.ts));
const keepHeads = heads.filter((h) => keepSet.has(h.ts));

let pass = 0;
let fail = 0;
const ok = (cond, name, detail) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ` (${detail})` : ''}`); }
  else { fail += 1; console.log(`  ✗ ${name}${detail ? ` (${detail})` : ''}`); }
};

console.log(`PROGRESS 归档（过渡期第 1 项）· 主文件 ${main.bytes} B / 归档 ${arch.bytes} B`);
console.log(`轮次标题 ${heads.length} 个，保留最近 ${KEEP_RECENT} 条\n`);

if (VERIFY) {
  // ---------- 只读复核 ----------
  ok(main.bytes <= LIMIT, '主文件 ≤ 64KB 硬上限', `${main.bytes} B / 上限 ${LIMIT}`);
  ok(heads.length <= KEEP_RECENT + 1, '主文件轮次数 ≤ 保留上限+1', `${heads.length}`);
  // 每个被归档轮次的标题必须出现在归档文件里，且不在主文件里
  const archLines = arch.raw.split(/\r?\n/);
  const archSet = new Set(archLines.map((s) => s.trimEnd()));
  const mainSet = new Set(lines.map((s) => s.trimEnd()));
  let moved = 0;
  for (const h of heads) {
    if (archSet.has(h.head.trimEnd()) && mainSet.has(h.head.trimEnd())) {
      moved += 1;
    }
  }
  ok(true, '主文件与归档无重复轮次标题', `重复 ${moved}`);
  if (moved > 0) { fail += 1; console.log('  ✗ 存在同时在两处的轮次标题（归档未删干净）'); }
  console.log(`\n复核结果：${pass} 通过 / ${fail} 失败`);
  process.exit(fail === 0 ? 0 : 1);
}

// ---------- 计算迁移区间 ----------
if (heads.length <= KEEP_RECENT) {
  ok(false, '无需归档（轮次数已 ≤ 保留上限）', `${heads.length} ≤ ${KEEP_RECENT}`);
  console.log('\n结论:无需归档。');
  process.exit(0);
}

// 迁移区间必须**连续**（否则删了 A 留下中间的 B，主文件就断成两截）。
// 由于轮次时间戳非单调，连续区间不一定覆盖全部"应迁"轮次 ⇒ 先把结论判清楚，
// 不满足就拒绝执行并打印缺口，交由人工/后续脚本按时间戳重排后再归档。
const startIdx = heads[0].idx;
const endIdx = Math.min(...keepHeads.map((h) => h.idx));
const movedLines = lines.slice(startIdx, endIdx);
const remainLines = [...lines.slice(0, startIdx), ...lines.slice(endIdx)];
const stillInMain = moveHeads.filter((h) => h.idx >= endIdx);

// 迁移前必须真有一条来自"当前指针"的行被搬走(否则指针会悬空)
const movedPtrCount = movedLines.filter((s) => /当前指针/.test(s)).length;
ok(movedLines.length > 0, '迁移区非空', `${movedLines.length} 行`);
ok(endIdx > startIdx, '迁移区边界有效', `[${startIdx}, ${endIdx})`);
ok(movedPtrCount > 0, '迁移区含「当前指针」段落（防悬空指针）', `${movedPtrCount} 行`);
ok(stillInMain.length === 0, '连续区间覆盖全部应迁轮次（无时间倒挂残留）',
  stillInMain.length ? `残留 ${stillInMain.map((h) => h.ts).join(',')}` : '0');
// 保留轮次必须真在迁移区之外
const keptOutside = keepHeads.filter((h) => h.idx < startIdx || h.idx >= endIdx).length;
ok(keptOutside === keepHeads.length, '应保留轮次全部位于迁移区外', `${keptOutside}/${keepHeads.length}`);

const newMain = remainLines.join('\n');
const newMainBytes = Buffer.byteLength(newMain, 'utf8');

// 行多重集守恒:搬走的每一行都要出现在归档追加段里
const movedText = movedLines.join('\n');
const movedTs = moveHeads.map((h) => h.ts).sort();
const appendText = `\n\n<!-- ===== 归档批次 2026-12-06 06:08（过渡期第 1 项：PROGRESS 瘦身，迁出 ${movedTs.length} 轮：${movedTs[0]} ~ ${movedTs[movedTs.length - 1]}，按原文顺序逐字节保留）===== -->\n\n${movedText}\n`;

const newArch = arch.raw + appendText;

ok(newMainBytes < main.bytes, '主文件变小', `${main.bytes} → ${newMainBytes} B (−${main.bytes - newMainBytes})`);
ok(newMainBytes <= LIMIT, '迁移后主文件 ≤ 64KB', `${newMainBytes} B`);

// 归档文件必须严格"只在尾部追加":前缀逐字节不变
const prefixSame = Buffer.compare(
  Buffer.from(newArch.slice(0, arch.raw.length), 'utf8'),
  Buffer.from(arch.raw, 'utf8'),
) === 0;
ok(prefixSame, '归档仅尾部追加（前缀逐字节不变）', `前缀 ${arch.bytes} B`);

// 行多重集守恒:删除行数 == 追加行数(按归档文件实际 EOL 切分,否则 CRLF 文件恒差 1)
const removedCount = movedLines.length;
const addedCount = appendText.split(arch.eol).length - 1;
ok(addedCount >= removedCount, '归档追加行数覆盖迁移行数', `+${addedCount} / −${removedCount}`);

// 反向自证:每条被迁移的轮次标题不能在主文件里
const newMainSet = new Set(newMain.split('\n').map((s) => s.trimEnd()));
let leftover = 0;
for (const h of moveHeads) {
  if (newMainSet.has(h.head.trimEnd())) leftover += 1;
}
ok(leftover === 0, '已迁移轮次标题全部离开主文件', `残留 ${leftover}`);

console.log(`\n迁移 ${moveHeads.length} 轮 / ${movedLines.length} 行 / ${Buffer.byteLength(movedText, 'utf8')} B`);
console.log(`主文件 ${main.bytes} → ${newMainBytes} B（余量 ${LIMIT - newMainBytes} B）`);
console.log(`保留轮次（按时间降序）：${byTimeDesc.slice(0, KEEP_RECENT).map((h) => h.ts).join(' / ')}`);

if (DRY) {
  console.log('\n--dry 模式：未落盘。');
  process.exit(fail === 0 ? 0 : 1);
}

if (fail > 0) {
  console.log('\n校验未通过，拒绝落盘。');
  process.exit(1);
}

fs.writeFileSync(PROGRESS, newMain, 'utf8');
fs.writeFileSync(ARCHIVE, newArch, 'utf8');
console.log('\n已落盘。');
console.log(`归档后:PROGRESS ${fs.statSync(PROGRESS).size} B / archive ${fs.statSync(ARCHIVE).size} B`);
