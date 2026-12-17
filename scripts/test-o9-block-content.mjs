// ⑨ 块内容约束守卫（2026-12-17 第 6 轮 · 销账 BACKLOG ⑨-5，由 M2 P2-1 派生）
//
// 背景（为什么需要它）：⑨ UI 绑定把增量集中放进 main.js 的 `⑨UI-BINDING BEGIN … END` 块与
//   8 条带标记的增量行；既有守卫（test-drilldown-process / test-focus-route / test-panel-context 等）
//   的「剥离后与 11-16 基线逐字节一致」只保证**块外**没被改，**块内 / 标记行内写什么完全不设防** ——
//   在块内塞一条任意无标记副作用语句，剥离照常成功、全部守卫照常全绿（M2 P2-1 的最大证据盲区）。
//
// 本守卫把盲区补上（两道独立锁，缺一不可）：
//   ① 内容 sha256 锁：块（含首尾标记行）与 8 条标记行，各自按 LF 归一后的整行/整块文本算 sha256，
//      与登记摘要逐位相等；任何增删改（哪怕一个字节）即红。
//   ② 符号白名单：块内去注释后的顶层语句只允许
//        mountDrilldownBar({...});            （1 处，模块挂载）
//        function applyFocusFlight(f) {...}   （相机飞行）
//        function drilldownLeafMeta(pathIds)  （层级中文名）
//        function applyDrilldownContext(f, p) （面板上下文分层）
//      出现任何其它顶层语句（window.__X = 1; / const _evil = ...; 等）→ 白名单直接判红。
//
// 判据集（同一 verdict 函数喂真实源码与内存变异体）：
//   V1 首/尾标记缺失 · V2 块摘要不符 · V3 白名单违规 · V4 标记行缺失或重复 · V5 标记行摘要不符
//
// 维护口径：⑨ 块或标记行将来**经立项**合法修改时，必须同步重算本文件的 BLOCK_SHA / MARK_SHA
//   并在 BACKLOG 对应轮次说明；本守卫只认摘要，不放行任何「顺手改一行」。
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { stripUiBinding } from './_lib/mainjs-ui-binding.mjs';

let pass = 0;
const failures = [];
function ok(tag, cond) {
  if (cond) pass += 1;
  else failures.push(tag);
}

const MAIN_PATH = new URL('../src/main.js', import.meta.url);
const MAIN = readFileSync(MAIN_PATH, 'utf8');
const LF = (s) => String(s).replace(/\r\n/g, '\n');
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

// ── 登记摘要（2026-12-17 实测，main.js 行 318..385 / 8 条标记行） ─────────────
const BLOCK_SHA = 'f1754746f29d7bcc9e167cb78552a5319dcef43409027cf1a63967aeb1782a95';
const MARK_SHA = Object.freeze({
  '⑨UI-BINDING(import)': 'ef0742416f08075753b0df6921f22f72ae6e47a47c30e9e8cdca2d44bdb2daee',
  '⑨UI-BINDING(focus-import)': 'a9264e64dc2f598f77908b42ce4e8573cb79d8587aa79fe391690e960a5071a9',
  '⑨UI-BINDING(ctx-import)': 'be448f920794d2a4d960a06fa41bdb077bdbbb9b42e7207351657ab9200a99de',
  '⑨UI-BINDING(ctx-levels)': 'e87ebb85e8a408b2dd4175bd944919f3314fc5a58dd8a4542a5b6b4f79740df4',
  '⑨UI-BINDING(render)': '019fb2768ab42e603af67e8110eebb292e247538551276b64ee81d3a12e13012',
  '⑨UI-BINDING(focus)': '259dcd2406ec5898ba3db6c3613ebcb18e90e4fae9e7d2f020274fd1c51287ba',
  '⑨UI-BINDING(ctx-apply)': 'f93dd662f56494ac95f57e4916adc7502f07c5c486425ed8b1fe796aa97b9361',
  '⑨UI-BINDING(ctx-device-clear)': 'a1ea95d48e3d8eaaa427a87c4b854662aa5266a6acbb084230645eb13ddd4979',
});
const ALLOWED_FUNCS = ['applyFocusFlight', 'drilldownLeafMeta', 'applyDrilldownContext'];

// 去行注释（保留字符串内的 //；块内无块注释）
function stripLineComment(line) {
  let q = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '\\') { i++; continue; }
      if (c === q) q = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '/' && line[i + 1] === '/') return line.slice(0, i);
  }
  return line;
}

// 提取 ⑨ 块（不含尾换行）：首标记行 .. 尾标记行（含）
function extractBlock(src) {
  const lines = LF(src).split('\n');
  const b0 = lines.findIndex((l) => l.includes('⑨UI-BINDING BEGIN'));
  let b1 = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].includes('⑨UI-BINDING END')) { b1 = i; break; }
  }
  if (b0 < 0 || b1 <= b0) return null;
  return { text: lines.slice(b0, b1 + 1).join('\n'), from: b0 + 1, to: b1 + 1, lines: lines.slice(b0, b1 + 1) };
}

// 白名单:块内去注释后的顶层语句只允许注释/空行 + 1 个 mountDrilldownBar 调用 + 3 个具名函数声明。
// 返回 '' (通过) 或 'W原因:行内容摘要'。
function whitelistVerdict(blockText) {
  const lines = LF(blockText).split('\n').map(stripLineComment);
  const seenFuncs = [];
  let mountCalls = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t) continue;                                  // 空行 / 纯注释行
    if (/^\s/.test(raw)) return 'W1 顶层缩进语句(不在任何声明内): ' + t.slice(0, 60);
    if (t.startsWith('mountDrilldownBar({')) {         // 顶层调用(多行)
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== '});') j++;
      if (j >= lines.length) return 'W2 mountDrilldownBar 调用未闭合';
      mountCalls += 1;
      i = j;
      continue;
    }
    const fm = t.match(/^function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{$/);
    if (fm) {                                          // 顶层函数声明(多行,列 0 的 } 结束)
      if (!ALLOWED_FUNCS.includes(fm[1])) return 'W3 未列入白名单的函数: ' + fm[1];
      seenFuncs.push(fm[1]);
      let j = i + 1;
      while (j < lines.length && !lines[j].startsWith('}')) j++;
      if (j >= lines.length) return 'W4 函数未闭合: ' + fm[1];
      i = j;
      continue;
    }
    if (t === '}' || t === '});') return 'W5 孤立的闭合行';
    return 'W6 未列入白名单的顶层语句: ' + t.slice(0, 60);
  }
  if (mountCalls !== 1) return 'W7 mountDrilldownBar 调用次数=' + mountCalls + '(应为 1)';
  const uniq = seenFuncs.slice().sort();
  if (uniq.length !== ALLOWED_FUNCS.length || ALLOWED_FUNCS.slice().sort().some((n, k) => uniq[k] !== n)) {
    return 'W8 函数集合与白名单不符: ' + seenFuncs.join(',');
  }
  return '';
}

// 同一判据集:真实源码与内存变异体共用。返回第一条违规 id（空串 = 通过）。
function verdict(src) {
  const blk = extractBlock(src);
  if (!blk) return 'V1-marker-missing';
  if (sha(blk.text) !== BLOCK_SHA) return 'V2-block-digest';
  if (whitelistVerdict(blk.text) !== '') return 'V3-whitelist';
  const lines = LF(src).split('\n');
  for (const token of Object.keys(MARK_SHA)) {
    const hits = lines.filter((l) => l.includes(token));
    if (hits.length !== 1) return 'V4-marker-count:' + token;
    if (sha(hits[0].trimEnd()) !== MARK_SHA[token]) return 'V5-marker-digest:' + token;
  }
  return '';
}

// ── ① 产品源码 ────────────────────────────────────────────────────────────
ok('真实 main.js 通过全部内容约束(块摘要+白名单+8 条标记行摘要)', verdict(MAIN) === '');
const realBlock = extractBlock(MAIN);
ok('⑨ 块可定位(首标记 .. 尾标记)',
  !!realBlock && realBlock.lines[0].includes('⑨UI-BINDING BEGIN')
  && realBlock.lines[realBlock.lines.length - 1].includes('⑨UI-BINDING END'));
ok('⑨ 块行区间锚定(318..385)', !!realBlock && realBlock.from === 318 && realBlock.to === 385);
ok('⑨ 块真源码摘要 === 登记摘要', !!realBlock && sha(realBlock.text) === BLOCK_SHA);
ok('⑨ 块真源码白名单通过', !!realBlock && whitelistVerdict(realBlock.text) === '');
ok('白名单函数集合恰 3 个', !!realBlock && ALLOWED_FUNCS.every((n) => realBlock.text.includes('function ' + n + '(')));

const linesOfMain = LF(MAIN).split('\n');
for (const token of Object.keys(MARK_SHA)) {
  const hits = linesOfMain.filter((l) => l.includes(token));
  ok(`标记行 ${token} 恰 1 次`, hits.length === 1);
  ok(`标记行 ${token} 摘要匹配`, hits.length === 1 && sha(hits[0].trimEnd()) === MARK_SHA[token]);
}

// ── ② 与既有剥离判据的衔接（不削弱） ────────────────────────────────────
const stripped = stripUiBinding(MAIN);
const skippedBlock = stripUiBinding(MAIN, { skip: 'block' });
ok('stripUiBinding(MAIN) 仍回 11-16 基线 337,052 B', Buffer.byteLength(stripped, 'utf8') === 337052);
ok('剥离后不含 ⑨ 块首标记(块确实被剥掉)', !stripped.includes('⑨UI-BINDING BEGIN'));
ok('skip:block 时块保留(长度更大且含首标记)', skippedBlock.length > stripped.length && skippedBlock.includes('⑨UI-BINDING BEGIN'));

// ── ③ 内存变异体:同一 verdict 判据集 ────────────────────────────────────
const MUTATIONS = [
  ['M1 块内注入无标记副作用', 'V2-block-digest',
    MAIN.replace('// ⑨UI-BINDING BEGIN', '// ⑨UI-BINDING BEGIN\nwindow.__EVIL__ = 1;')],
  ['M2 改函数体内一处逻辑', 'V2-block-digest',
    MAIN.replace('  drilldownState.flight = r;', '  drilldownState.flight = r; window.__X = 1;')],
  ['M3 块内顶层语句(白名单直测)', null,
    MAIN.replace('function drilldownLeafMeta(pathIds) {', 'window.__EVIL__ = 1;\nfunction drilldownLeafMeta(pathIds) {')],
  ['M4 标记行前后夹带语句', 'V5-marker-digest:⑨UI-BINDING(render)',
    MAIN.replace('  renderDrilldownBar(pathIds); //', '  window.__X = 1; renderDrilldownBar(pathIds); //')],
  ['M5 重复一条标记行', 'V4-marker-count:⑨UI-BINDING(import)',
    MAIN.replace("import { mountDrilldownBar, renderDrilldownBar } from './ui/drilldown-bar.js'; // ⑨UI-BINDING(import)",
      "import { mountDrilldownBar, renderDrilldownBar } from './ui/drilldown-bar.js'; // ⑨UI-BINDING(import)\nimport { mountDrilldownBar as _m2 } from './ui/drilldown-bar.js'; // ⑨UI-BINDING(import)")],
  ['M6 删除尾标记', 'V1-marker-missing',
    MAIN.replace('// ⑨UI-BINDING END', '')],
];
const gotIds = [];
for (const [label, want, mutant] of MUTATIONS) {
  ok(`变异体自证已注入(${label})`, mutant !== MAIN);
  const v = verdict(mutant);
  if (want) {
    ok(`变异体被抓(${label}) 归因=${v}`, v === want);
    gotIds.push(v);
  } else {
    // M3：摘要锁先命中(V2)；另外白名单函数对变异后的块文本独立判红(证明白名单不是摘要的摆设)
    const blk = extractBlock(mutant);
    const w = blk ? whitelistVerdict(blk.text) : '';
    ok(`变异体被抓(${label}) 摘要=${v} 白名单=${w.slice(0, 12)}`, v === 'V2-block-digest' && w.startsWith('W6'));
    gotIds.push('W6-whitelist');
  }
}
ok('6 个变异体全部被抓(6/6)', gotIds.length === 6 && gotIds.every(Boolean));
ok('归因集合精确:V1 / V2 / V4 / V5 + 白名单 W6', new Set(gotIds).size === 5
  && gotIds.includes('V1-marker-missing') && gotIds.includes('V2-block-digest')
  && gotIds.includes('V4-marker-count:⑨UI-BINDING(import)')
  && gotIds.includes('V5-marker-digest:⑨UI-BINDING(render)')
  && gotIds.includes('W6-whitelist'));

// 白名单独立反证:把合法块里塞进一个顶层 const(摘要会变,但白名单也须独立报 W6)
const blockOnly = realBlock ? realBlock.text : '';
const evilBlock = blockOnly.replace('function applyDrilldownContext(', 'const _evil = 1;\nfunction applyDrilldownContext(');
ok('白名单独立抓顶层 const(W6)', whitelistVerdict(evilBlock).startsWith('W6'));
ok('白名单独立抓未登记函数(W3)', whitelistVerdict(blockOnly.replace('function drilldownLeafMeta(', 'function sneaky(')).startsWith('W3'));
ok('白名单独立抓顶层缩进语句(W1)', whitelistVerdict(blockOnly.replace('mountDrilldownBar({', '  sneak();\nmountDrilldownBar({')).startsWith('W1'));

// 恒空反证:若去掉摘要与白名单锁(恒空判据),M1/M2 会被放行 —— 证明拦截来自本守卫的锁
const emptyVerdict = () => '';
ok('反向自证:恒空判据对 M1/M2 放行', emptyVerdict(MUTATIONS[0][2]) === '' && emptyVerdict(MUTATIONS[1][2]) === '' && gotIds[0] === 'V2-block-digest');

// ── 汇总 ──────────────────────────────────────────────────────────────────
console.log('test-o9-block-content · ' + pass + ' 通过 / ' + failures.length + ' 失败');
if (failures.length) {
  failures.forEach((f) => console.log('  ✗ ' + f));
  process.exit(1);
}
console.log('  块 sha256=' + BLOCK_SHA.slice(0, 16) + '… · 8 条标记行摘要 · 变异体 ' + MUTATIONS.length + ' 类全部被抓');
process.exit(0);
