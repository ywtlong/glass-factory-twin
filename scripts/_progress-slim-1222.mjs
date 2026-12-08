// PROGRESS.md 瘦身（过渡期债务清理 第 1 项 · 2026-12-06 09:22 轮）
// ---------------------------------------------------------------------------
// 目标（用户点名的过渡期第 1 项）：主文件仅保留「任务队列状态 + 最近 10 轮记录 + 顶部统计摘要」。
//
// 本脚本与既有 `archive-progress-round3.mjs` 的差别（为什么新写一个）：
//   旧脚本用「按时间戳排序取末 10 轮 + 首尾连续区间」来定迁移区，但本文件时间戳非单调
//   （12-03 19:01/14:00 之后又接了 12-02 21:40 / 12-03 02:23），于是"最近 10 轮"在行号上
//   形成 **两段不连续区间** [77,98) 与 [194,216)，旧脚本直接拒绝（--dry 4 红 0 落盘）。
//   本次改为**精确区间集合并**：保留区 = 模板头 + 最近 10 轮 + 归档说明节；其余全部迁出。
//
// 纪律（MEMORY.md / automation prompt）：
//   ① 归档只搬不改：迁出的行逐字节保留，按「最老在前」顺序追加到归档尾部；
//   ② 行多重集守恒：迁出行数 == 归档追加行数（逐行比对，非估算）；
//   ③ EOL 纪律：两文件 EOL 均先探，按原 EOL 重建，禁止归一化；
//   ④ 反向自证：挪完后 5 个轮次标题必须全部离开主文件、且全部出现在归档里；
//   ⑤ 追加一个「归档批次」说明节到主文件末尾，给出迁出范围与归档位置（否则读主文件的人
//      不知道 ⑨-4/F-22/性能取证去哪儿了）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROGRESS = path.join(root, 'PROGRESS.md');
const ARCHIVE = path.join(root, 'docs', 'progress-archive.md');
const KEEP_RECENT = 10;
const LIMIT = 65536;
const BATCH_TS = '2026-12-06 09:22';

const DRY = process.argv.includes('--dry');

const readText = (p) => {
  const buf = fs.readFileSync(p);
  const raw = buf.toString('utf8');
  const crlf = (raw.match(/\r\n/g) || []).length;
  const lf = (raw.match(/\n/g) || []).length;
  const eol = crlf > 0 && crlf === lf ? '\r\n' : (crlf === 0 ? '\n' : 'MIXED');
  return { raw, eol, bytes: buf.length, crlf, lf };
};

const main = readText(PROGRESS);
const arch = readText(ARCHIVE);

let pass = 0;
let fail = 0;
const ok = (cond, name, detail) => {
  if (cond) { pass += 1; console.log(`  \u2713 ${name}${detail ? ` (${detail})` : ''}`); }
  else { fail += 1; console.log(`  \u2717 ${name}${detail ? ` (${detail})` : ''}`); }
};

// ---------- EOL 前置断言（EOL 纪律：先探再写，不许归一化）----------
// 归档文件实测是**混合 EOL**：两类历史批次是 CRLF（行 0..614 与 831..864，均以 `---` 收尾），
// 后续各批次是 LF。这不是损坏，是历史追加方式的差异。纪律要求「不归一化」⇒ 追加段一律用
// **文件尾部实际的 EOL**（LF），并断言「追加后 CRLF 计数与追加前完全相等、裸 LF 增量 = 追加文本
// 的行数」，这样既不把历史 CRLF 改掉，也不把新内容混成 CRLF。
ok(main.eol !== 'MIXED', 'PROGRESS.md EOL 单一', `crlf=${main.crlf} lf=${main.lf} -> ${main.eol}`);
if (main.eol === 'MIXED') {
  console.log('\nPROGRESS.md EOL 混合，拒绝落盘。');
  process.exit(1);
}
const archTailIsCrlf = arch.raw.endsWith('\r\n');
const ARCH_EOL = archTailIsCrlf ? '\r\n' : '\n';
console.log(`  \u00b7 progress-archive.md EOL 混合（crlf=${arch.crlf} lf=${arch.lf}），尾部为 ${archTailIsCrlf ? 'CRLF' : 'LF'}，追加段沿用尾部 EOL`);
ok(ARCH_EOL === main.eol, '追加段 EOL 与主文件一致（同为 LF，无需跨文件转换）', `arch=${JSON.stringify(ARCH_EOL)} main=${JSON.stringify(main.eol)}`);

const lines = main.raw.split(main.eol);

// ---------- 定位轮次标题 ----------
const HEAD_RE = /^## (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) ./;
const heads = [];
for (let i = 0; i < lines.length; i += 1) {
  const m = lines[i].match(HEAD_RE);
  if (m) heads.push({ idx: i, ts: m[1], head: lines[i] });
}
const byTimeDesc = [...heads].sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0));
const keepHeads = byTimeDesc.slice(0, KEEP_RECENT);
const keepSet = new Set(keepHeads.map((h) => h.ts));

console.log(`PROGRESS 瘦身 \u00b7 主文件 ${main.bytes} B / 归档 ${arch.bytes} B`);
console.log(`轮次标题 ${heads.length} 个，保留最近 ${KEEP_RECENT} 个，迁出 ${heads.length - KEEP_RECENT} 个`);
ok(heads.length > KEEP_RECENT, '待迁轮次 > 0', `${heads.length} > ${KEEP_RECENT}`);

// ---------- 保留区 = 模板头 ∪ 最近 10 轮 ∪ 归档说明节 ----------
// 模板头：文件开头到首个轮次标题之前（含分隔线）。
const headEnd = heads[0].idx;
// 归档说明节：`## 历史状态摘要` 起，到最后一个迁出轮次标题之前（这一段是说明性摘要，不是轮次记录）。
const summaryIdx = lines.findIndex((l) => l.startsWith('## 历史状态摘要'));
ok(summaryIdx > 0 && summaryIdx < heads[heads.length - 1].idx, '归档说明节定位有效', `line ${summaryIdx}`);

// 每个保留轮次的区间：[该标题行, 下一个轮次标题行) —— 末条取到"归档说明节"或文件末尾。
const keepTsToIdx = new Map(keepHeads.map((h) => [h.ts, h.idx]));
const sortedByLine = [...heads].sort((a, b) => a.idx - b.idx);
const segOf = (h) => {
  const nextHead = sortedByLine.find((x) => x.idx > h.idx);
  const stop = Math.min(
    nextHead ? nextHead.idx : lines.length,
    summaryIdx > h.idx ? summaryIdx : lines.length,
  );
  return [h.idx, stop];
};

// 保留区间（按行号）：[0, headEnd) 与各保留轮次区间；说明节区间单独保留
const keepRanges = [[0, headEnd]];
for (const h of keepHeads) keepRanges.push(segOf(h));
const summaryStop = Math.min(
  ...sortedByLine.filter((x) => x.idx > summaryIdx).map((x) => x.idx),
  lines.length,
);
keepRanges.push([summaryIdx, summaryStop]);
keepRanges.sort((a, b) => a[0] - b[0]);

// 合并相邻/重叠区间
const merged = [];
for (const r of keepRanges) {
  if (merged.length && r[0] <= merged[merged.length - 1][1]) {
    merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
  } else merged.push([r[0], r[1]]);
}

// 迁移区间 = 全文减去保留区间
const moveRanges = [];
let cur = 0;
for (const [s, e] of merged) {
  if (s > cur) moveRanges.push([cur, s]);
  cur = Math.max(cur, e);
}
if (cur < lines.length) moveRanges.push([cur, lines.length]);

// 逐区间裁剪尾部纯空白（空行/占位 `>`/分隔线留在主文件里，避免把结构行搬走）
const isContent = (l) => l.trim() !== '' && !/^>( |>)*$/.test(l) && !/^-{3,}$/.test(l);
const moveSegs = [];
for (const [s, e] of moveRanges) {
  let last = -1;
  for (let i = s; i < e; i += 1) if (isContent(lines[i])) last = i;
  if (last >= s) moveSegs.push([s, last + 1]);
}

const movedTsSet = new Set();
for (const [s, e] of moveSegs) {
  for (let i = s; i < e; i += 1) {
    const m = lines[i].match(HEAD_RE);
    if (m) movedTsSet.add(m[1]);
  }
}
const movedTs = [...movedTsSet].sort();

// ---------- 校验 ----------
ok(moveSegs.length > 0, '迁移区间非空', `${moveSegs.length} 段：${moveSegs.map((r) => `[${r[0]},${r[1]})`).join(' ')}`);
ok(movedTsSet.size === heads.length - KEEP_RECENT, '迁出轮次数 = 总轮次 − 保留 = 应迁数',
  `${movedTsSet.size} == ${heads.length - KEEP_RECENT}`);
const movedPtrCount = moveSegs.reduce(
  (n, [s, e]) => n + lines.slice(s, e).filter((l) => /当前指针/.test(l)).length, 0,
);
ok(movedPtrCount > 0, '迁移区含「当前指针」段落（防悬空指针）', `${movedPtrCount} 行`);

// 保留轮次必须一条都不在迁移区
let keepCache = 0;
for (const h of keepHeads) {
  for (const [s, e] of moveSegs) if (h.idx >= s && h.idx < e) keepCache += 1;
}
ok(keepCache === 0, '保留轮次全部位于迁移区外', `串入 ${keepCache}`);

// ---------- 组装新主文件 ----------
const moveLineSet = new Set();
for (const [s, e] of moveSegs) for (let i = s; i < e; i += 1) moveLineSet.add(i);

const newMainLines = [];
let batchNoteInserted = false;
for (let i = 0; i < lines.length; i += 1) {
  if (moveLineSet.has(i)) {
    if (!batchNoteInserted) {
      // 在第一个迁出点原位留一条「归档说明」，让读主文件的人知道去了哪里
      newMainLines.push(
        `## 归档批次(${BATCH_TS} · 过渡期第 1 项 PROGRESS 瘦身)`,
        '',
        `- 本轮迁出 ${movedTs.length} 轮（${movedTs[0]} ~ ${movedTs[movedTs.length - 1]}）的完整记录，原文逐字节保留于 \`docs/progress-archive.md\` 尾部「归档批次 ${BATCH_TS}」节。`,
        '- 主文件自此仅保留：任务队列状态 + 最近 10 轮记录 + 顶部统计摘要（硬上限 64KB）。',
        '- 迁出轮次含：⑨-4 顶部条所有权治理、F-22 场景级实例化按顶层组归属、性能取证可证伪化、P-28 draw call 治理、U-18a/U-18b 位次与桥④改道，以及更早的 11-28 ~ 11-29 闸门补记。',
        '',
      );
      batchNoteInserted = true;
    }
    continue;
  }
  newMainLines.push(lines[i]);
}
ok(batchNoteInserted, '主文件已插入归档批次说明节');

const newMain = newMainLines.join(main.eol);
const newMainBytes = Buffer.byteLength(newMain, 'utf8');

// ---------- 组装新归档（只在尾部追加）----------
const movedChunks = moveSegs.map(([s, e]) => lines.slice(s, e).join(main.eol));
const movedText = movedChunks.join(`${main.eol}${main.eol}`);
const appendText = [
  '',
  '',
  `<!-- ===== 归档批次 ${BATCH_TS}（过渡期第 1 项：PROGRESS 瘦身，迁出 ${movedTs.length} 轮：${movedTs[0]} ~ ${movedTs[movedTs.length - 1]}，原文逐字节保留、按原文顺序）===== -->`,
  '',
  `## 归档批次(${BATCH_TS} · PROGRESS 瘦身 ${movedTs.length} 轮)`,
  '',
  `迁出自 \`PROGRESS.md\`（迁出后主文件 ${newMainBytes} B）。迁出轮次：${movedTs.join(' / ')}。以下为原文，逐字节保留。`,
  '',
  movedText,
  '',
].join(ARCH_EOL);

const newArch = arch.raw + appendText;

// ---------- 守恒 / 反向自证 ----------
ok(newMainBytes < main.bytes, '主文件变小', `${main.bytes} → ${newMainBytes} B (−${main.bytes - newMainBytes})`);
ok(newMainBytes <= LIMIT, '迁移后主文件 ≤ 64KB', `${newMainBytes} B / 余量 ${LIMIT - newMainBytes} B`);

const prefixSame = newArch.startsWith(arch.raw);
ok(prefixSame, '归档仅尾部追加（前缀逐字节不变）', `前缀 ${arch.bytes} B`);

// 行多重集守恒：逐行比对（迁出行的多重集 ⊆ 归档新增行）
const archAdded = newArch.slice(arch.raw.length);
const archAddedLines = archAdded.split(main.eol);
const countMap = (arr) => {
  const m = new Map();
  for (const l of arr) m.set(l, (m.get(l) || 0) + 1);
  return m;
};
const needCount = countMap([...moveLineSet].map((i) => lines[i]));
const haveCount = countMap(archAddedLines);
let missing = 0;
let missingSample = '';
for (const [l, n] of needCount) {
  const got = haveCount.get(l) || 0;
  if (got < n) {
    missing += n - got;
    if (!missingSample) missingSample = l.slice(0, 60);
  }
}
ok(missing === 0, '行多重集守恒：每一行迁出内容都在归档新增段里', `缺 ${missing}${missingSample ? ` 例:${missingSample}` : ''}`);

// 反向自证：迁出轮次标题全部离开主文件、全部进入归档
// 逐行比对，**不要用 `new Set(全文.split(eol))`** —— 归档是混合 EOL，整文 split 出来每行
// 都带自己的 `\r`，`startsWith('## 2026-…')` 在主文件侧成立、归档侧却不成立，会造出 5 条假红。
const newMainSet = new Set(newMain.split(main.eol));
const leftover = movedTs.filter((ts) => [...newMainSet].some((l) => l.startsWith(`## ${ts} `)));
ok(leftover.length === 0, '已迁轮次标题全部离开主文件', `残留 ${leftover.length}`);
const archAllLines = newArch.split(/\r?\n/);
const notInArch = movedTs.filter((ts) => !archAllLines.some((l) => l.startsWith(`## ${ts} `)));
ok(notInArch.length === 0, '已迁轮次标题全部出现在归档', `缺失 ${notInArch.length}${notInArch.length ? `:${notInArch.join(',')}` : ''}`);

// EOL 不归一化：追加后 CRLF 计数必须与追加前完全相等，裸 LF 增量 = 追加段行数
const crlfAfter = (newArch.match(/\r\n/g) || []).length;
const lfAfter = (newArch.match(/\n/g) || []).length;
const appendedLineCount = appendText.split(ARCH_EOL).length - 1;
ok(crlfAfter === arch.crlf, '历史 CRLF 未被归一化（计数不变）', `${arch.crlf} → ${crlfAfter}`);
ok(lfAfter - arch.lf === appendedLineCount, '裸 LF 增量 = 追加段行数', `+${lfAfter - arch.lf} == ${appendedLineCount}`);

// 保留轮次仍在主文件
const keepMissing = keepHeads.filter((h) => !newMainSet.has(h.head));
ok(keepMissing.length === 0, `保留最近 ${KEEP_RECENT} 轮全部仍在主文件`, `缺 ${keepMissing.length}`);

console.log(`\n迁出 ${movedTs.length} 轮 / ${moveLineSet.size} 行 / ${Buffer.byteLength(movedText, 'utf8')} B`);
console.log(`主文件 ${main.bytes} → ${newMainBytes} B（余量 ${LIMIT - newMainBytes} B）`);
console.log(`保留：${keepHeads.map((h) => h.ts).join(' / ')}`);
console.log(`迁出：${movedTs.join(' / ')}`);

if (DRY) {
  console.log('\n--dry：未落盘。');
  process.exit(fail === 0 ? 0 : 1);
}
if (fail > 0) {
  console.log('\n校验未通过，拒绝落盘。');
  process.exit(1);
}
fs.writeFileSync(PROGRESS, newMain, 'utf8');
fs.writeFileSync(ARCHIVE, newArch, 'utf8');
console.log('\n已落盘。');
console.log(`归档后：PROGRESS ${fs.statSync(PROGRESS).size} B / archive ${fs.statSync(ARCHIVE).size} B`);
