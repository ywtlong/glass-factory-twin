// DT-405 数据来源标识守卫：实测/演示可辨认（WBS 验收句），本轮真正要证的是三件事——
//   ① 产品侧真的消费 labelDataSource（纪律 E：有模块无消费 = 未完成）；
//   ② 面板不再把 4 档来源压成 demo/measured 二值，拟合/实测/实时/演示各自可辨认；
//   ③ 回退（来源标识认不出来）与降级（实时过期）在界面与披露文案上可区分。
// 判据来源：docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-405（实测/演示可辨认）、
//           docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 8.4 节（回退不得静默）。
// 纯 Node 运行：node scripts/test-dt405-source-label.mjs
import { readFileSync } from 'node:fs';
import { SOURCE_LEVELS, labelDataSource } from '../src/twin/data-source-label.js';
import { DT_OPS_PANEL_ID, createDtOpsPanel } from '../src/ui/dt-ops-panel.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

// 去注释后再做源码断言 —— 注释里写满"来源标识"字样，直接 includes 会被注释骗过。
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let quote = null;
  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];
    if (quote) {
      out += c;
      if (c === '\\') { out += src[i + 1] ?? ''; i += 2; continue; }
      if (c === quote) quote = null;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
    if (c === '/' && c2 === '/') { while (i < n && src[i] !== '\n') i += 1; continue; }
    if (c === '/' && c2 === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i += 1; i += 2; continue; }
    out += c;
    i += 1;
  }
  return out;
}

// 按函数名切片：避免"整文件 includes"把别处的同名片段算成本函数的实现。
function sliceFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return null;
  // 用花括号配平找函数体结束（去注释后的源码里不会有字符串里的花括号干扰到配平核心逻辑）。
  let depth = 0;
  let begun = false;
  for (let i = start; i < src.length; i += 1) {
    if (src[i] === '{') { depth += 1; begun = true; }
    else if (src[i] === '}') {
      depth -= 1;
      if (begun && depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// ① 产品侧接线取证（纪律 E）
// ---------------------------------------------------------------------------
console.log('[test-dt405-source-label] 产品侧接线');
const bootSrc = stripComments(readFileSync(new URL('../src/dt-boot.js', import.meta.url), 'utf8'));
ok(/import\s*\{[^}]*labelDataSource[^}]*\}\s*from\s*'\.\/twin\/data-source-label\.js'/.test(bootSrc), 'dt-boot 从 data-source-label 导入 labelDataSource');
const buildFn = sliceFn(bootSrc, 'buildSourceLabel');
ok(buildFn !== null, 'dt-boot 存在 buildSourceLabel 函数（来源标签单一事实源）');
// M2 2026-12-07 R6 换据：求值从"直接调 labelDataSource"改为"调可替换的取值器"，
// 而取值器的**默认值**必须是 labelDataSource 本身（不许出现第二个求值口径）。
// 换据不削弱：原来这条要证两件事（用 DATA_SOURCE_MODE 求值 + 无第二处内联字面量），
// 两件都保留，只是把"哪个函数被调"换成"取值器的默认值是谁"。
ok(buildFn !== null && /sourceLabelEvaluator\(\{\s*sourceMode:\s*DATA_SOURCE_MODE\s*\}\)/.test(buildFn),
  'buildSourceLabel 用 DATA_SOURCE_MODE 求值（不再有第二处内联字面量）');
ok(/let sourceLabelEvaluator = labelDataSource;/.test(bootSrc),
  '取值器默认值就是 labelDataSource（换据后仍只有一处求值口径）');
ok(buildFn !== null && buildFn.includes("level: label.level"), 'buildSourceLabel 透传完整等级（不做 toLowerCase 压档）');
ok(buildFn !== null && buildFn.includes("degradedKind:"), 'buildSourceLabel 透传 degradedKind');
// 反向：全文件不得再有把等级小写化的二次加工（那正是改前把 FITTED 压成 demo 的手法）。
ok(!/label\.level\.toLowerCase\(\)/.test(bootSrc), '全文件无 label.level.toLowerCase() 压档');
const modeDecl = bootSrc.match(/const DATA_SOURCE_MODE = '([A-Z]+)';/);
ok(modeDecl !== null, '来源模式是独立常量 DATA_SOURCE_MODE', modeDecl ? modeDecl[1] : '未找到');
ok(modeDecl !== null && SOURCE_LEVELS.some((x) => x.id === modeDecl[1]), 'DATA_SOURCE_MODE 取值在等级白名单内', modeDecl ? modeDecl[1] : '');
// 单一事实源的第二半：产品源码里**不得再出现**第二个来源模式字面量。
// 改前 `labelDataSource({ sourceMode: 'DEMO' })` 就是内联字面量，与钩子/探针各写一份，
// 改一处漏两处会显示成互不相同的来源。
// 数法要排除订单号 'DEMO'（WHATIF_BASELINE.orderId）—— 那是订单标识不是来源模式，
// 直接用 /'DEMO'/ 计数会误伤（本轮实测 count=2 就是它）。
const sourceModeLiteralCount = (bootSrc.match(/sourceMode:\s*'DEMO'/g) || []).length;
ok(sourceModeLiteralCount === 0, "dt-boot 里没有内联 sourceMode: 'DEMO'（全部走 DATA_SOURCE_MODE）", `count=${sourceModeLiteralCount}`);
const demoLiteralCount = (bootSrc.match(/'DEMO'/g) || []).length;
ok(demoLiteralCount === 2, "'DEMO' 字面量共 2 处 = 来源模式 1 + 订单号 1（新增第三处即红）", `count=${demoLiteralCount}`);
// 反向：常量声明行必须真的用这个字面量，而不是另写一处。
ok(/const DATA_SOURCE_MODE = 'DEMO';/.test(bootSrc), 'DATA_SOURCE_MODE 定义行格式正确');

// ---------------------------------------------------------------------------
// ①b 契约一致性：源码里的对象字面量必须逐字段对上真模块的输出。
// 光断言"函数体里有 degradedKind:" 挡不住"透传成常量 'NONE'"（M2 变异体存活即此因）。
// 做法：从 buildSourceLabel 源码**解析**字面量 → 用真模块 result 逐字段比对。
// 手抄一份期望列表会让产品改了字段名而守卫不知道（纪律 H）。
// ---------------------------------------------------------------------------
console.log('[test-dt405-source-label] 契约一致性（源码字面量 ↔ 真模块输出）');
// 从 `return Object.freeze({ ... });` 的**第二个**分支取（第一个是 catch 兜底）。
const literalBlocks = [...(buildFn || '').matchAll(/return Object\.freeze\(\{([\s\S]*?)\}\);/g)].map((m) => m[1]);
ok(literalBlocks.length === 2, 'buildSourceLabel 有成功/兜底两个返回分支', `count=${literalBlocks.length}`);
const successBlock = literalBlocks[0] || '';
// 只取 key: value 行，value 里出现 `label.` 的才是"透传"，其余是常量（常量本身也要对得上）。
const passthrough = [...successBlock.matchAll(/(\w+):\s*label\.(\w+)/g)].map((m) => ({ key: m[1], from: m[2] }));
const declared = passthrough.map((p) => p.from);
for (const field of ['level', 'mode', 'label', 'badge', 'confidencePct', 'degraded', 'degradedKind', 'external', 'disclosure']) {
  ok(declared.includes(field), `buildSourceLabel 透传 ${field}（而不是写常量）`, declared.join(','));
}
// 反向：degradedKind 不得以常量形式出现 —— 这正是 M2 变异体的形态。
ok(/degradedKind:\s*label\.degradedKind/.test(successBlock), 'degradedKind 必须以 label.degradedKind 透传，不得写死常量');
ok(/unknown:\s*label\.degradedKind\s*===\s*'FALLBACK'/.test(successBlock), 'unknown 由 degradedKind 派生（单一判据）');

// 逐字段对照：用真模块对同一模式求值，把源码声明的字段逐个比对。
// 这不是"重算一遍"——比对的是**源码字面量里写了哪些字段、各自取自哪个字段名**。
const probeResult = labelDataSource({ sourceMode: modeDecl ? modeDecl[1] : 'DEMO' });
for (const p of passthrough) {
  const expected = probeResult[p.from];
  ok(expected !== undefined, `真模块输出含字段 ${p.from}（源码字面量引用它才不会读到 undefined）`, typeof expected);
}
ok(passthrough.every((p) => probeResult[p.from] !== undefined), '源码引用的 label 字段全部真实存在（无拼写漂移）');
// 每轮 refresh 重算并写面板 + 钩子（不缓存）。
ok(/const sourceLabel = buildSourceLabel\(\);/.test(bootSrc), 'refresh 每轮调用 buildSourceLabel（不缓存）');

ok(/panel\.updateSourceLabel\(sourceLabel\)/.test(bootSrc), '面板 updateSourceLabel 被真实调用');
ok(/__DT_OPS__\.sourceLabel = sourceLabel/.test(bootSrc), '钩子暴露 sourceLabel 供探针复核');

const panelSrc = stripComments(readFileSync(new URL('../src/ui/dt-ops-panel.js', import.meta.url), 'utf8'));
ok(/data-level="FITTED"/.test(panelSrc) && /data-level="LIVE"/.test(panelSrc), 'CSS 为 FITTED/LIVE 各自定义色档（不再只有 demo/measured 二值）');
ok(/data-unknown="1"/.test(panelSrc), 'CSS 定义了回退态样式');
ok(!/演示观测/.test(panelSrc), '面板不再写死"演示观测"文案（改为取 label 结果）');

// ---------------------------------------------------------------------------
// ①c 布局封顶（纪律 N）：面板内容涨高后必须换排布，不能靠"让它溢出去"。
// 真机实测：新增来源行后面板 717px in 626px 可用区 ⇒ top=-91，标题栏整条被顶出视口。
// 这条判据在 node 侧只能判"防回退的结构存在"，真实几何由 probe-source-label ⑦ 段量。
// ---------------------------------------------------------------------------
console.log('[test-dt405-source-label] 布局封顶（防回退）');
ok(/max-height:calc\(100vh - var\(--dock-h,160px\)/.test(panelSrc), '面板 max-height 与 --dock-h 同源算式（不写死常数）');
ok(/overflow-y:auto/.test(panelSrc), '内容超高时在面板内部滚动，而不是顶出视口');
ok(/\.dtops-keep\{display:block\}/.test(panelSrc) && /\.dtops-fold\{display:none\}/.test(panelSrc), '矮视口媒体查询把可折叠分节收成摘要条');
ok(/keep\(boundarySection\)/.test(panelSrc) && /keep\(sourceSection\)/.test(panelSrc), '数据边界与数据来源两节**常驻**（限定语不得折叠）');
ok(/fold\(modeSection\)/.test(panelSrc) && /fold\(bottleneckSection\)/.test(panelSrc), '生产方式/瓶颈等可折叠');

// ---------------------------------------------------------------------------
// ② 四档来源在面板上可辨认（最小 DOM 垫片，零浏览器）
// ---------------------------------------------------------------------------
function makeDoc() {
  const registry = new Map();
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      id: '', className: '', textContent: '', type: '', children: [],
      style: {}, dataset: {}, _attrs: {}, _listeners: {},
      appendChild(c) { this.children.push(c); if (c.id) registry.set(c.id, c); return c; },
      remove() { if (this.id) registry.delete(this.id); },
      setAttribute(k, v) { this._attrs[k] = String(v); },
      getAttribute(k) { return this._attrs[k] ?? null; },
      addEventListener(k, fn) { (this._listeners[k] ||= []).push(fn); },
      click() { for (const fn of (this._listeners.click || [])) fn(); },
    };
    return el;
  };
  return {
    body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
    createElement: makeEl, getElementById(id) { return registry.get(id) || null; },
  };
}
const walk = (node, out = []) => { out.push(node); for (const c of node.children || []) walk(c, out); return out; };

console.log('[test-dt405-source-label] 四档来源可辨认（面板）');
const doc = makeDoc();
const panel = createDtOpsPanel({ doc, onAction: () => {} });
const badge = () => walk(panel.root).find((x) => x.className === 'dtops-src');
// 注意：容器与徽章都带 dtops-src 前缀，必须精确匹配容器类名，否则会拿到徽章 span。
const sourceRow = () => walk(panel.root).find((x) => (x.className || '').split(/\s+/).includes('dtops-source'));

// 依据产品真实 result 构造：直接调 labelDataSource，避免手抄一份期望值。
const asLabel = (input) => {
  const r = labelDataSource(input);
  return {
    level: r.level, label: r.label, badge: r.badge, confidencePct: r.confidencePct,
    degraded: r.degraded, degradedKind: r.degradedKind,
    unknown: r.degradedKind === 'FALLBACK', external: r.external, disclosure: r.disclosure,
  };
};

const cases = [
  { input: { sourceMode: 'DEMO' }, expect: 'DEMO', mode: 'demo' },
  { input: { sourceMode: 'FITTED' }, expect: 'FITTED', mode: 'demo' },
  { input: { sourceMode: 'MEASURED', quality: { sampleSize: 60 } }, expect: 'MEASURED', mode: 'measured' },
  { input: { sourceMode: 'LIVE', stale: { ageSec: 10, ttlSec: 300 } }, expect: 'LIVE', mode: 'measured' },
];
const seen = new Set();
for (const c of cases) {
  const label = asLabel(c.input);
  panel.update({ source: label, bottleneckTop: [], reasonTop: [], suggestions: [] });
  const b = badge();
  seen.add(b.dataset.level);
  ok(b.dataset.level === c.expect && b.dataset.mode === c.mode, `${c.expect} 档位与色档正确`, `${b.dataset.level}/${b.dataset.mode}`);
  ok(b.textContent === label.label, `${c.expect} 徽章文案取自 label 结果`, b.textContent);
}
// 关键：四档的 data-level 必须互不相同 —— 这一条就是"可辨认"的机器判据。
ok(seen.size === 4, '四档来源在徽章上互不相同（可辨认）', [...seen].join(','));

// ---------------------------------------------------------------------------
// ③ 回退 vs 降级：界面与披露都可区分
// ---------------------------------------------------------------------------
console.log('[test-dt405-source-label] 回退与降级可区分');
const fallback = asLabel({ sourceMode: 'ERP_MES_V9' });
panel.update({ source: fallback, bottleneckTop: [], reasonTop: [], suggestions: [] });
// 来源行读的是 updateSourceLabel 的入参，不是 update() 的 snapshot.source —— 两条路径必须都写。
panel.updateSourceLabel(fallback);
ok(badge().dataset.unknown === '1', '回退态徽章标 data-unknown=1');
ok(sourceRow().dataset.level === 'DEMO', '回退后等级是 DEMO（fail-closed，不冒充实测）');
const fbText = walk(sourceRow()).map((x) => x.textContent || '').join(' ');
ok(/来源等级:演示数据/.test(fbText), '来源行写明"演示数据"', fbText.slice(0, 40));
ok(/对外:不可展示/.test(fbText), '来源行写明"对外:不可展示"（DEMO 硬约束落点）');
ok(/来源标识不可识别/.test(sourceRow().title || ''), '来源行 title 带"来源标识不可识别"披露');

const demote = asLabel({ sourceMode: 'LIVE', stale: { ageSec: 900, ttlSec: 300 } });
panel.update({ source: demote, bottleneckTop: [], reasonTop: [], suggestions: [] });
panel.updateSourceLabel(demote);
ok(badge().dataset.level === 'FITTED' && badge().dataset.unknown === '0', '降级态等级落到 FITTED 且不是回退态', badge().dataset.level);

// 两类必须机器可分辨（这是本守卫的核心判据）。
ok(fallback.degradedKind !== demote.degradedKind, '回退与降级 degradedKind 不同', `${fallback.degradedKind}/${demote.degradedKind}`);
ok(fallback.unknown === true && demote.unknown === false, 'unknown 标志只在回退态为真');

// 纪律 D：缺来源 / 空对象不得显示成任何一档。
panel.update({ bottleneckTop: [], reasonTop: [], suggestions: [] });
panel.updateSourceLabel(null);
ok(badge().dataset.level === 'UNKNOWN' && badge().dataset.unknown === '1', '缺 source 标 UNKNOWN');
ok(sourceRow().dataset.level === 'UNKNOWN', '来源行同步标 UNKNOWN');
const emptyText = walk(sourceRow()).map((x) => x.textContent || '').join(' ');
ok(/待求值/.test(emptyText), '缺来源显示"待求值"而不是"演示数据"', emptyText.slice(0, 40));
panel.updateSourceLabel(null);
ok(sourceRow().dataset.level === 'UNKNOWN', 'updateSourceLabel(null) 不抛错且保持 UNKNOWN');

// M2 2026-12-07 R5 面板层：真机上出现过「来源不可识别（由 DEMO 降级）」——
// 来源标签层已经把两句互斥拆开了，但**面板层**仍按 degraded 拼了一句"（由 X 降级）"，
// 于是回退态下又并排出现。这条判据放在面板层，因为缺陷就发生在这一层。
const unknownLabel = {
  level: 'UNKNOWN',
  declared: null,
  declaredLabel: null,
  label: '来源不可识别',
  badge: null,
  confidencePct: null,
  confidenceTier: '未知',
  degraded: true,
  degradedKind: 'FALLBACK',
  unknown: true,
  external: { allowed: false, reason: '来源标签求值失败，不得对外展示' },
  disclosure: '来源标签求值失败，不得据此声称数据来源',
  mode: 'DEMO',
};
panel.updateSourceLabel(unknownLabel);
const unknownText = walk(sourceRow()).map((x) => x.textContent || '').join(' ');
ok(/不可识别/.test(unknownText), '回退态面板文案说"不可识别"', unknownText.slice(0, 50));
ok(!/降级/.test(unknownText), '回退态面板文案**不得**出现"降级"（来源层已互斥，面板层不得再拼回来）',
  unknownText.slice(0, 60));
// 反向：正常降级（DEMOTE）仍要写"由 X 降级"，否则互斥改造把该说的也删了。
panel.updateSourceLabel({ ...unknownLabel, level: 'FITTED', declared: 'LIVE', declaredLabel: '实时数据', degraded: true, degradedKind: 'DEMOTE', unknown: false, label: '拟合数据' });
const demoteText = walk(sourceRow()).map((x) => x.textContent || '').join(' ');
ok(/降级/.test(demoteText), '降级态面板仍写明"降级"（互斥不得把降级文案一起删掉）', demoteText.slice(0, 60));
panel.updateSourceLabel(null);

// ---------------------------------------------------------------------------
// ④ 反向自证：把实现改回改前的样子，本守卫的判据必须红
// ---------------------------------------------------------------------------
console.log('[test-dt405-source-label] 反向自证（判据非恒真）');
// 模拟改前实现：等级被小写压成 demo/measured 二值。
const legacyBadge = (label) => {
  const mode = String(label.level).toLowerCase();
  return { level: mode, mode: mode === 'measured' || mode === 'live' ? 'measured' : 'demo' };
};
// 改前真实实现只认 'measured'/'live' 两个**小写**字面量，而 label.level 是大写
// ⇒ LIVE 也被判成 demo，取值只有 demo/measured 两种（FITTED 与 DEMO 混为一谈）。
const LEGACY_KNOWN = new Set(['measured', 'live']);
const legacyLevelOf = (label) => (LEGACY_KNOWN.has(String(label.level).toLowerCase()) ? 'measured' : 'demo');
const legacyLevels = new Set(cases.map((c) => legacyLevelOf({ level: c.expect })));
ok(legacyLevels.size !== 4, '改前的二值压档确实只有 <4 种取值（所以上面"四档互不相同"会红）', [...legacyLevels].join(','));
// 模拟"只有一句降级文案"的改前实现：回退与降级分不开。
const legacyKind = (label) => (label.level !== label.mode ? 'DEMOTE' : 'NONE');
ok(
  legacyKind({ level: 'DEMO', mode: 'DEMO' }) === legacyKind({ level: 'FITTED', mode: 'LIVE' }) ||
  legacyKind({ level: 'DEMO', mode: 'DEMO' }) === 'NONE',
  '改前口径下"回退到 DEMO"与"无降级"同码（所以上面可分辨判据会红）',
);
// 源码侧反向：把 DATA_SOURCE_MODE 换成未登记值，白名单断言必须红。
const fakeMode = 'ERP_MES_V9';
ok(SOURCE_LEVELS.some((x) => x.id === fakeMode) === false, '未登记模式名不在白名单（白名单判据有检出能力）', fakeMode);

console.log('');
console.log(`[test-dt405-source-label] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
