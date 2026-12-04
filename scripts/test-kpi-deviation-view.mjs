// P1 ⑦ 后续观察项「KPI 偏差文本 ellipsis 截断可读性治理」M5 守卫(九段)
// ⑨ 段 = 2026-11-16 13:13 M2 收口轮红队 P2 处置验收(纯守卫加固,零产品行为改动)
// ----------------------------------------------------------------------------
// ① 独立字面量 / 冻结 / 恰七导出 / 零依赖 ② 4 卡 × 3 态 = 12 组参数对照
// ③ CSS 渲染指令级 + 规格变更反证 ④ 恒空反证(共用 viewVerdict,合法基准被接受)
// ⑤ 五类 data: URL 变异按机理预言的完整标签集合逐位一致 + 单标签污染反证
// ⑥ 产品侧真实消费 + 最小 DOM 垫片行为级 + 改前 oracle 逐字节
// ⑦ 文档防漂移四件套(§32 十行按列取值 + 三行变异 + 交付物,**回填前失败**)
// ⑧ 零回归边界 / MANIFEST 全量闭合 / mesh 0 / 零快捷键 / 遗留注释漂移复核
// 退出码即权威;断言数由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as MOD from '../src/config/kpi-deviation-view.js';
import { kpiTrendCardAttrs } from '../src/config/kpi-trend.js';
import { stripUiBinding, uiBindingMarkerCounts } from './_lib/mainjs-ui-binding.mjs';

const read = (p) => fs.readFileSync(p, 'utf8');
const bytes = (p) => fs.readFileSync(p);
const sha16 = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
let pass = 0;
const fails = [];
const TAGS = {};
const ok = (c, m, tag) => { if (c) pass += 1; else { fails.push(m); TAGS[tag || 'OTHER'] = (TAGS[tag || 'OTHER'] || 0) + 1; } };
const eq = (a, b, m, tag) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`, tag);
const section = (s) => { void s; };
const toUrl = (src) => 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');

// 带字符串状态的去注释器(防 '://' 与字符串伪装),返回代码区文本
function stripComments(src) {
  let out = '', i = 0, quote = '', state = 'code';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; i += 2; continue; }
      if (c === '"' || c === "'" || c === '`') { quote = c; state = 'str'; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (state === 'line') { if (c === '\n') { state = 'code'; out += '\n'; } i += 1; continue; }
    if (state === 'block') { if (c === '*' && n === '/') { state = 'code'; i += 2; } else i += 1; continue; }
    if (state === 'str') {
      out += c;
      if (c === '\\') { out += n || ''; i += 2; continue; }
      if (c === quote) state = 'code';
      i += 1; continue;
    }
  }
  return out;
}

const FACT_SRC = read('src/config/kpi-deviation-view.js');
const PANEL_SRC = read('src/ui/kpi-panel.js');
const TREND_SRC = read('src/config/kpi-trend.js');
const MAIN_SRC = read('src/main.js');
const PARAMS = read('docs/authenticity-params.md');
const DESIGN = read('docs/cockpit-interaction-redesign.md');
const BACKLOG = read('BACKLOG.md');
const PROGRESS = read('PROGRESS.md');
// 2026-11-28 换据（F-07 轮，不削弱）：PROGRESS 触 64KB 后历史指针行按纪律迁入
//   docs/progress-archive.md（本轮迁出 11-16 09:50 / 13:13 等 7 行）→ 取「主文件 ∪ 归档」，
//   判据语义不变（锚点仍须在留痕链里逐字存在），只是不再假定它一定还在主文件里。
const PROGRESS_CHAIN = PROGRESS + '\n' + read('docs/progress-archive.md');
const BAK_DIR = 'scripts/_attic/_bak-pdca-20261116-0950';
const BAK_MANIFEST = BAK_DIR + '/MANIFEST.md';
const BAK_PANEL = BAK_DIR + '/kpi-panel.js';
const BAK_TREND = BAK_DIR + '/kpi-trend.js';
const BAK_MAIN = BAK_DIR + '/main.js';
const BRIEF = 'docs/2026-11-16-0950-PDCA-KPI偏差文本可读性治理简报.md';

// ---------- 独立字面量(守卫内硬编码,不读产品模块求值后自比) ----------
const LIT_SPEC = Object.freeze({
  layout: 'stack', sparkHeightPx: 14, devFontPx: 9, devLineHeight: 1.3,
  separator: ' ', overflowPolicy: 'visible', titlePolicy: 'full',
});
const LIT_KEYS = Object.freeze(['out', 'q', 'e', 'o']);
const LIT_EXPORTS = Object.freeze([
  'KPI_DEVIATION_VIEW_SPEC', 'KPI_DEVIATION_VIEW_DECISIONS', 'KPI_DEVIATION_VIEW_KEYS',
  'kpiDeviationCompactText', 'kpiDeviationViewAttrs', 'kpiDeviationTrendCss',
  'kpiDeviationViewSpec',
]);
// 4 卡 × 3 态(below / within / above)紧凑文案逐位预期
const LIT_CASES = Object.freeze([
  ['out', 100, '目标150 偏-50'], ['out', 150, '目标150 偏0'], ['out', 180, '目标150 偏+30'],
  ['q', 0.80, '目标94 偏-14'], ['q', 0.94, '目标94 偏0'], ['q', 0.99, '目标94 偏+5'],
  ['e', 60, '基准88 负载增量-28'], ['e', 88, '基准88 负载增量0'], ['e', 120, '基准88 负载增量+32'],
  ['o', 0.70, '目标85 偏-15'], ['o', 0.85, '目标85 偏0'], ['o', 0.95, '目标85 偏+10'],
]);
const LIT_S32_MODEL = Object.freeze([
  'stack', '14px', '9px', '1.3', '单空格', 'visible', 'full', '4 卡 × 3 态', 'clip', '逐字节未改',
]);
const LIT_S32_SOURCE = Object.freeze([
  '16:14', '18:57', '§1 C4', '§3.1', '5r', '§24', '09:50', 'GB/T 25000.51', '换据不削弱', '07:30',
]);

// ---------- ① 规格 / 冻结 / 恰七导出 / 零依赖 ----------
section('① 独立字面量规格 / 顶层冻结 / 恰七导出 / 零 import·零 THREE·零 DOM');
eq(JSON.stringify(Object.entries(MOD.KPI_DEVIATION_VIEW_SPEC)), JSON.stringify(Object.entries(LIT_SPEC)), '① 规格七键逐位等于独立字面量');
ok(Object.isFrozen(MOD.KPI_DEVIATION_VIEW_SPEC), '① 规格顶层冻结');
ok(Object.isFrozen(MOD.KPI_DEVIATION_VIEW_DECISIONS), '① 决策词表顶层冻结');
for (const k of ['layout', 'overflow', 'title']) ok(Object.isFrozen(MOD.KPI_DEVIATION_VIEW_DECISIONS[k]), `① 决策词表 ${k} 冻结`);
ok(Object.isFrozen(MOD.KPI_DEVIATION_VIEW_KEYS), '① 四卡键序数组冻结');
eq(JSON.stringify([...MOD.KPI_DEVIATION_VIEW_KEYS]), JSON.stringify([...LIT_KEYS]), '① 四卡键序逐位一致');
const EXPORT_NAMES = Object.keys(MOD).sort();
eq(JSON.stringify(EXPORT_NAMES), JSON.stringify([...LIT_EXPORTS].sort()), '① 恰七导出、名称集合逐位一致');
const CODE = stripComments(FACT_SRC);
// P2-3 加固：零依赖判据补具名 re-export；旧正则形态留作「原缺口」独立自证，不删弱既有判据
const ZERO_DEP = /\bimport\s|\brequire\s*\(|\bexport\s+\*\s+from|\bexport\s*\{[^}]*\}\s*from/;
const LEGACY_ZERO_DEP = /\bimport\s|\brequire\s*\(|\bexport\s+\*\s+from/;
ok(!ZERO_DEP.test(CODE), '① 代码区零静态/动态 import 与 re-export(含具名 re-export)');
const ALIAS_INJECTION = "export { KPI_TREND_KEYS as KPI_DEVIATION_VIEW_KEYS } from '../config/kpi-trend.js';";
eq(LEGACY_ZERO_DEP.test(ALIAS_INJECTION), false, '① 旧正则确实漏判具名 re-export(原缺口独立自证)');
eq(ZERO_DEP.test(ALIAS_INJECTION), true, '① 扩展判据检出该变异(合法基准被接受 + 变异被拒)');
eq(LEGACY_ZERO_DEP.test(CODE) === false && ZERO_DEP.test(CODE) === false, true, '① 现行事实源在两套判据下均为零依赖');
ok(!/\bTHREE\b|\bnew\s+(THREE\.)?(Instanced)?Mesh\b/.test(CODE), '① 代码区零 THREE / 零几何构造');
ok(!/\bdocument\.|\bwindow\.|\baddEventListener\(/.test(CODE), '① 代码区零 DOM / 零事件监听');
const stripSample = 'const u = "https://x/y"; const h = window.__KPITREND__;';
ok(stripComments(stripSample).includes('window.__KPITREND__'), '① 去注释器带字符串状态,:// 不误判为行注释');
ok(stripComments('// 注释里的 import\nconst a = 1;').includes('const a = 1;'), '① 注释内 import 不污染代码区判定');

// ---------- ② 12 组参数对照(below / within / above) ----------
section('② 4 卡 × 3 态紧凑文案参数对照 + 信息零丢失');
for (const [kind, v, expected] of LIT_CASES) {
  const snap = kind === 'out' ? { rateUnits: v }
    : kind === 'q' ? { quality: v }
      : kind === 'e' ? { powerKw: v } : { oee: v };
  const a = kpiTrendCardAttrs(kind, snap, []);
  const got = MOD.kpiDeviationCompactText(a);
  eq(got, expected, `② ${kind} @${v} 紧凑文案逐位等于独立字面量`, 'PARAM');
  const view = MOD.kpiDeviationViewAttrs(a);
  eq(view.compactText, expected, `② ${kind} @${v} 展示属性同源`, 'PARAM');
  ok(view.chars === got.length && view.sourceChars === a.deviationText.length, `② ${kind} @${v} 字符统计自洽`, 'PARAM');
  ok(view.chars <= view.sourceChars, `② ${kind} @${v} 紧凑不长于原文`, 'PARAM');
  ok(!view.compactText.includes('·') && !view.compactText.includes('…'), `② ${kind} @${v} 无分隔符 / 省略号`, 'PARAM');
  ok(view.compactText.includes('目标') || (view.compactText.includes('基准') && view.compactText.includes('负载增量')), `② ${kind} @${v} 中文语义关键词保留`, 'PARAM');
  eq(view.fullText, a.title, `② ${kind} @${v} 完整三元组与既有 title 同源`, 'PARAM');
  ok(view.fullText.includes('当前') && (view.fullText.includes('目标') || view.fullText.includes('基准')), `② ${kind} @${v} title 含当前与目标/基准`, 'PARAM');
  eq(view.view, 'stack', `② ${kind} @${v} 布局标识`);
  eq(view.overflow, 'visible', `② ${kind} @${v} 溢出策略`);
  eq(view.titlePolicy, 'full', `② ${kind} @${v} title 策略`);
}
// 非法输入不得抛错 / 不得伪造合法文案
const badView = MOD.kpiDeviationViewAttrs({});
eq(badView.compactText, '', '② 空输入紧凑文案为空串');
eq(badView.fullText, '', '② 空输入完整文案为空串');
ok(Number.isFinite(MOD.kpiDeviationViewAttrs({ deviationText: '目标 150 · 偏 +12' }).chars), '② 部分字段输入不抛错');

// ---------- ③ CSS 渲染指令级 + 规格变更反证 ----------
section('③ 覆盖 CSS 渲染指令级取证 + 规格参数变更反证');
const CSS = MOD.kpiDeviationTrendCss();
ok(CSS.includes('flex-direction:column'), '③ 趋势行改两行堆叠');
ok(CSS.includes('width:100%'), '③ spark 与偏差文本各占整卡宽度');
ok(CSS.includes('white-space:normal') && CSS.includes('overflow:visible'), '③ 允许换行、溢出可见');
ok(CSS.includes('text-overflow:clip') && !CSS.includes('text-overflow:ellipsis'), '③ 关闭省略号截断');
ok(CSS.includes('height:14px') && CSS.includes('font:9px/1.3'), '③ 字号/行高/高度由冻结规格派生');
const cssMut = MOD.kpiDeviationTrendCss({ ...LIT_SPEC, sparkHeightPx: 20, devFontPx: 11, overflowPolicy: 'ellipsis' });
ok(cssMut.includes('height:20px') && cssMut.includes('font:11px/'), '③ 改规格后渲染指令随动(非存在性恒真)');
ok(cssMut.includes('text-overflow:ellipsis'), '③ 关闭态换据可复现旧截断形态(保历史结论)');
ok(CSS !== cssMut, '③ 默认态与关闭态渲染指令不等');
const specSnap = MOD.kpiDeviationViewSpec();
eq(JSON.stringify(Object.entries(specSnap.spec)), JSON.stringify(Object.entries(LIT_SPEC)), '③ 规格快照逐位等于独立字面量');
eq(JSON.stringify(specSnap.keys), JSON.stringify([...LIT_KEYS]), '③ 规格快照键序逐位一致');
ok(Object.isFrozen(specSnap) && Object.isFrozen(specSnap.decisions.layout), '③ 规格快照冻结');

// ---------- ④ 恒空反证(共用 viewVerdict,合法基准被接受) ----------
section('④ 共用 viewVerdict:合法基准被接受 + 恒空实现产 ≥8 项专属失败');
function viewVerdict(mod, src) {
  const f = [];
  const code = stripComments(src);
  const spec = mod.KPI_DEVIATION_VIEW_SPEC;
  if (!spec || spec.layout !== 'stack') f.push('SPEC_LAYOUT');
  if (!spec || !Object.isFrozen(spec)) f.push('SPEC_FROZEN');
  if (!mod.KPI_DEVIATION_VIEW_DECISIONS || !Object.isFrozen(mod.KPI_DEVIATION_VIEW_DECISIONS)) f.push('DECISIONS_FROZEN');
  if (JSON.stringify([...(mod.KPI_DEVIATION_VIEW_KEYS || [])]) !== JSON.stringify(['out', 'q', 'e', 'o'])) f.push('KEYS_ORDER');
  const a = mod.kpiDeviationViewAttrs({
    deviationText: '目标 150 · 偏 +12',
    title: '产量 当前 162件/h / 目标 150件/h / 偏差 +12件/h(above)', tone: 'good',
  });
  if (!a.compactText.includes('目标') || a.compactText.includes('·') || a.compactText.length >= a.sourceChars) f.push('COMPACT_EFFECT');
  if (!a.fullText.includes('当前')) f.push('FULL_TITLE');
  const css = mod.kpiDeviationTrendCss();
  if (!css.includes('flex-direction:column')) f.push('CSS_STACK');
  if (!css.includes('text-overflow:clip')) f.push('CSS_CLIP');
  if (/\bimport\s|\brequire\s*\(|\bdocument\.|\bwindow\./.test(code)) f.push('ZERO_DEP');
  return f.sort();
}
eq(viewVerdict(MOD, FACT_SRC).length, 0, '④ 合法基准被接受(零失败)');
const EMPTY_IMPL = `
export const KPI_DEVIATION_VIEW_SPEC = { layout: '' };
export const KPI_DEVIATION_VIEW_DECISIONS = {};
export const KPI_DEVIATION_VIEW_KEYS = [];
export function kpiDeviationCompactText() { return ''; }
export function kpiDeviationViewAttrs() { return { compactText: '', fullText: '', sourceChars: 15 }; }
export function kpiDeviationTrendCss() { return ''; }
export function kpiDeviationViewSpec() { return {}; }
`;
const emptyMod = await import(toUrl(EMPTY_IMPL));
const emptyFindings = viewVerdict(emptyMod, EMPTY_IMPL);
ok(emptyFindings.length >= 8, `④ 恒空实现产 ≥8 项专属失败(实际 ${emptyFindings.length})`);
for (const t of ['SPEC_LAYOUT', 'SPEC_FROZEN', 'DECISIONS_FROZEN', 'KEYS_ORDER', 'COMPACT_EFFECT', 'FULL_TITLE', 'CSS_STACK', 'CSS_CLIP']) {
  ok(emptyFindings.includes(t), `④ 恒空失败含专属标签 ${t}`);
}

// ---------- ⑤ 五类 data: URL 变异:按机理预言的完整标签集合逐位一致 ----------
section('⑤ 五类变异归因集合按机理预言逐位一致 + 单标签污染/叠加反证');
const MUTS = [
  ['V_SPEC', FACT_SRC.replace("layout: 'stack'", "layout: 'inline'"), ['SPEC_LAYOUT']],
  ['V_COMPACT', FACT_SRC.replace('.filter(Boolean).join(sep);', ".filter(Boolean).join(' · ');"), ['COMPACT_EFFECT']],
  ['V_CSS', FACT_SRC.replace("const clip = spec.overflowPolicy === 'visible' ? 'clip' : 'ellipsis';", "const clip = 'ellipsis';"), ['CSS_CLIP']],
  ['V_KEYS', FACT_SRC.replace("Object.freeze(['out', 'q', 'e', 'o'])", "Object.freeze(['out', 'q', 'e'])"), ['KEYS_ORDER']],
  ['V_TITLE', FACT_SRC.replace("const fullText = (typeof a.title === 'string' && a.title) ? a.title : raw;", 'const fullText = compactText;'), ['FULL_TITLE']],
];
for (const [name, src, expected] of MUTS) {
  ok(src !== FACT_SRC, `⑤ ${name} 变异体生效`);
  let mod;
  try { mod = await import(toUrl(src)); } catch { mod = null; }
  ok(!!mod, `⑤ ${name} 变异体可加载`);
  if (!mod) continue;
  const actual = viewVerdict(mod, src);
  eq(JSON.stringify(actual), JSON.stringify([...expected].sort()), `⑤ ${name} 完整标签集合逐位等于机理预言`, 'MUT');
  ok(!actual.includes('ZERO_DEP'), `⑤ ${name} 不产生跨类误报`, 'MUT');
  // 单标签污染反向自证:预言集合多塞一个标签即不相等
  ok(JSON.stringify(actual) !== JSON.stringify([...expected, 'CSS_CLIP'].sort()), `⑤ ${name} 单标签污染被拒`, 'MUT');
}
// 叠加变异:两个缺陷同时存在时必须同时报出两个标签(非恒真/非子集吞并)
const stacked = MUTS[0][1].replace("const clip = spec.overflowPolicy === 'visible' ? 'clip' : 'ellipsis';", "const clip = 'ellipsis';");
const stackedMod = await import(toUrl(stacked));
eq(JSON.stringify(viewVerdict(stackedMod, stacked)), JSON.stringify(['CSS_CLIP', 'SPEC_LAYOUT']), '⑤ 叠加变异两标签同时被检出');
// 不别名化:改本层键序而 KPI_TREND_KEYS / §24 不变
const aliasMut = await import(toUrl(MUTS[3][1]));
eq(JSON.stringify([...aliasMut.KPI_DEVIATION_VIEW_KEYS]), JSON.stringify(['out', 'q', 'e']), '⑤ 变异体本层键序已改');
eq(JSON.stringify([...MOD.KPI_DEVIATION_VIEW_KEYS]), JSON.stringify([...LIT_KEYS]), '⑤ 现行本层键序未被变异污染');
ok(read('src/config/kpi-trend.js').includes("Object.freeze(['out', 'q', 'e', 'o'])"), '⑤ KPI_TREND_KEYS 与展示层独立声明、未随本层改');
eq(Buffer.compare(bytes('src/config/kpi-trend.js'), bytes(BAK_TREND)), 0, '⑤ 不别名化变异不触碰 kpi-trend.js 原件');

// ---------- ⑥ 产品侧真实消费 + DOM 行为级 + 改前 oracle ----------
section('⑥ 去注释代码区消费判据 + 恒空/注释伪装反证 + 最小 DOM 垫片');
const PANEL_CODE = stripComments(PANEL_SRC);
function consumeVerdict(panelSrc) {
  const p = stripComments(panelSrc), pn = p.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '""');
  const f = [];
  const flag = (c, label) => { if (c) f.push(label); };
  flag(!p.includes("from '../config/kpi-deviation-view.js'"), 'IMPORT');
  flag(!/kpiDeviationViewAttrs\(a\)/.test(pn), 'VIEW_ATTRS_CALL');
  flag(!/kpiDeviationTrendCss\(\)/.test(pn), 'CSS_CALL');
  flag(!/dev\.textContent = v\.compactText/.test(pn), 'COMPACT_WRITE');
  flag(!/dev\.title = v\.fullText/.test(pn), 'TITLE_WRITE');
  flag(!/dev\.dataset\.view = v\.view/.test(pn), 'VIEW_WRITE');
  flag(!/kpiTrendCardAttrs\(/.test(pn), 'LEGACY_CONSUME');
  flag(!/card\.title = a\.title/.test(pn), 'LEGACY_TITLE');
  return f.sort();
}
eq(consumeVerdict(PANEL_SRC).length, 0, '⑥ 现行面板接线零违规');
ok(consumeVerdict('').length >= 8, '⑥ 恒空切片产 ≥8 项失败');
const disguised = PANEL_SRC.replace('const v = kpiDeviationViewAttrs(a);', '// const v = kpiDeviationViewAttrs(a);\n        const v = {};');
ok(disguised !== PANEL_SRC, '⑥ 注释伪装变异体生效');
ok(consumeVerdict(disguised).includes('VIEW_ATTRS_CALL'), '⑥ 注释伪装被去注释判据检出');
const stringDisguised = PANEL_SRC.replace('const v = kpiDeviationViewAttrs(a);', 'const _needle = "kpiDeviationViewAttrs(a)"; const v = {};');
ok(consumeVerdict(stringDisguised).includes('VIEW_ATTRS_CALL'), '⑥ 字符串伪装被剥离字符串判据检出');

// 最小 DOM 垫片:真加载 kpi-panel.js 并观察 refresh() 写入
function makeNode(sel) {
  const node = {
    _sel: sel, textContent: '', title: '', id: '', style: { cssText: '' }, dataset: {},
    points: '', _attrs: {}, _cards: {},
    setAttribute(k, v) { this._attrs[k] = v; if (k === 'points') this.points = v; },
    getAttribute(k) { return this._attrs[k]; },
    appendChild() {}, insertAdjacentHTML(pos, html) {
      this._trendHtml = (this._trendHtml || '') + html;
      if (html.includes('<polyline')) this.line = makeNode('.kpi-spark polyline');
      if (html.includes('kpi-dev')) this.dev = makeNode('.kpi-dev');
    },
    querySelector(s) { return find(this, s); },
    querySelectorAll(s) { const n = find(this, s); return n ? [n] : []; },
  };
  return node;
}
function find(scope, sel) {
  const m = /\[data-k="([^"]+)"\]/.exec(sel);
  const key = m ? m[1] : null;
  const card = key ? (scope._cards ? scope._cards[key] : null) : null;
  if (sel.includes('.kpi-main b')) return (card || scope)._mainB || ((card || scope)._mainB = makeNode('.kpi-main b'));
  if (sel.includes('.kpi-sub')) return (card || scope)._sub || ((card || scope)._sub = makeNode('.kpi-sub'));
  if (sel.includes('.kpi-spark polyline')) return (card || scope).line || null;
  if (sel.includes('.kpi-dev')) return (card || scope).dev || null;
  if (sel === '#kpidate') return scope._date || (scope._date = makeNode('#kpidate'));
  if (key) return card || null;
  return null;
}
const rootNode = makeNode('#kpipanel');
Object.defineProperty(rootNode, 'innerHTML', {
  get() { return this._html || ''; },
  set(v) {
    this._html = v;
    for (const mm of v.matchAll(/data-k="([^"]+)"/g)) if (!this._cards[mm[1]]) this._cards[mm[1]] = makeNode(`[data-k="${mm[1]}"]`);
  },
});
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = () => 0;
globalThis.document = {
  createElement: (tag) => (tag === 'div' ? rootNode : makeNode(tag)),
  body: { appendChild() {} }, head: { appendChild() {} },
};
const { createKpiPanel } = await import('../src/ui/kpi-panel.js');
const panel = createKpiPanel();
globalThis.setInterval = realSetInterval;
const SNAP = {
  good: 12, rate: 24, quality: 0.94, output: 13, powerKw: 320, energyKwh: 12.5,
  oee: 0.78, avail: 0.95, perf: 0.885, wip: 10, loadRate: 0.5, loadOcc: 8, loadCap: 16,
  bufferRate: 0.4, bufferOcc: 14, bufferCap: 34, outUnits: 6, rateUnits: 12, wipUnits: 5,
};
panel.refresh(SNAP);
for (const k of LIT_KEYS) {
  const c = rootNode._cards[k], a = kpiTrendCardAttrs(k, SNAP, []), v = MOD.kpiDeviationViewAttrs(a);
  ok(!!c && !!c.dev, `⑥ ${k} 卡与偏差节点存在(DOM 行为级)`);
  eq(c.dev.textContent, v.compactText, `⑥ ${k} dev.textContent = 紧凑文案(DOM 行为级)`, 'DOM');
  eq(c.dev.title, v.fullText, `⑥ ${k} dev.title = 完整三元组(DOM 行为级)`, 'DOM');
  eq(c.dev.dataset.view, 'stack', `⑥ ${k} data-view 由展示层事实源写入`, 'DOM');
  eq(c.dev.dataset.tone, a.tone, `⑥ ${k} data-tone 沿用既有口径`, 'DOM');
  eq(c.title, a.title, `⑥ ${k} card.title 与改前逐位一致`, 'DOM');
  ok(!String(c.dev.textContent).includes('…'), `⑥ ${k} 偏差文本无省略号`, 'DOM');
}
// 改前 oracle:既有事实源逐字节未改 → 九键口径不变(不靠自证)
eq(Buffer.compare(bytes('src/config/kpi-trend.js'), bytes(BAK_TREND)), 0, '⑥ kpi-trend.js 与改前备份逐字节一致');
// 2026-11-25 轮换据（⑨ UI 绑定，不削弱）：main.js 新增三处标记接线后整文件逐字节
// 边界不成立 → 换为「剥离 ⑨ UI 绑定块后逐字节一致」，oracle 仍是改前备份，
// 另配三条反向自证（漏剥 / 标记缺失 / 区外污染），检出力只增不减。
{
  const mainSrc = read('src/main.js');
  const mainBak = read(BAK_MAIN);
  eq(stripUiBinding(mainSrc), mainBak, '⑥ main.js 剥离 ⑨ UI 绑定块后与改前备份逐字节一致');
  const mk = uiBindingMarkerCounts(mainSrc);
  ok(mk.imp === 1 && mk.render === 1 && mk.begin === 1 && mk.end === 1 && mk.fimp === 1 && mk.focus === 1,
    '⑥ main.js ⑨ 标记各恰好一次（换据前提成立）');
  ok(stripUiBinding(mainSrc, { skip: 'block' }).length > mainBak.length,
    '⑥ 换据反向自证：漏剥挂载块 → 长度变大');
  ok(Buffer.compare(Buffer.from(stripUiBinding(mainSrc).replace('function drilldownApply(', 'function  drilldownApply('), 'utf8'),
    bytes(BAK_MAIN)) !== 0, '⑥ 换据反向自证：剥离区外单字污染 → 比对必失败');
}
ok(bytes(BAK_PANEL).length > 0, '⑥ 改前 kpi-panel.js 原件可用于取证');

// ---------- ⑦ 文档防漂移四件套(回填前失败、回填后全绿) ----------
section('⑦ §32 十行按列取值 + 三行变异 + 交付物 + MANIFEST 闭合');
const sec32 = (() => {
  const s = PARAMS.indexOf('### 32.');
  if (s < 0) return '';
  const e = PARAMS.indexOf('\n### ', s + 1);
  return PARAMS.slice(s, e < 0 ? PARAMS.length : e);
})();
ok(sec32.startsWith('### 32.'), '⑦ params §32 标题锚点成立', 'DOC_PARAMS');
// P2-2 加固：全文标题唯一性 + 完整等价伪段注入反证（首锚点可前移的缺口由唯一性判据拦截）
const uniq32 = (src) => (src.match(/^### 32\./gm) || []).length === 1;
eq(uniq32(PARAMS), true, '⑦ §32 唯一性判据接受合法基准(全文恰 1 个同级标题)', 'DOC_PARAMS');
const pseudo32 = sec32 + '\n### 33. 注入边界\n' + PARAMS;
eq((pseudo32.match(/^### 32\./gm) || []).length, 2, '⑦ 完整等价伪段注入构造有效(标题数 2)', 'DOC_PARAMS');
eq(uniq32(pseudo32), false, '⑦ 唯一性判据拒绝完整等价伪段(红队 P2-2 修复反证)', 'DOC_PARAMS');
ok(pseudo32.indexOf('### 32.') === 0 && pseudo32.includes(LIT_S32_MODEL[0]),
  '⑦ 伪段首切片内容等价(证明唯一性判据是该绕过的唯一拦截点)', 'DOC_PARAMS');
ok(sec32.length > 900 && sec32.length < 6000, `⑦ §32 长度落在 (900,6000)(实际 ${sec32.length})`, 'DOC_PARAMS');
const rows32 = sec32.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| ---'));
ok(rows32.length >= 11, `⑦ §32 表头 + 十行表(实际 ${rows32.length} 行)`, 'DOC_PARAMS');
const body32 = rows32.slice(1);
ok(body32.length >= 10, `⑦ §32 恰十行表体(实际 ${body32.length})`, 'DOC_PARAMS');
if (body32.length >= 10) {
  const colsOf = (r) => r.split('|').map((c) => c.trim()).filter(Boolean);
  for (let i = 0; i < 10; i += 1) {
    eq(colsOf(body32[i])[2], LIT_S32_MODEL[i], `⑦ §32 第 ${i + 1} 行模型取值按列精确`, 'DOC_PARAMS');
    eq(colsOf(body32[i])[4], '符合', `⑦ §32 第 ${i + 1} 行判定列「符合」`, 'DOC_PARAMS');
  }
  for (const needle of LIT_S32_SOURCE) ok(sec32.includes(needle), `⑦ §32 含出处锚点 ${needle}`, 'DOC_PARAMS');
  // 三行内存变异 3/3:改任一行的模型取值,按列判据须检出
  for (const i of [0, 4, 8]) {
    const mutated = PARAMS.replace(body32[i], body32[i].replace(LIT_S32_MODEL[i], '篡改值'));
    const ms = mutated.indexOf('### 32.'), me = mutated.indexOf('\n### ', ms + 1);
    const mSec = mutated.slice(ms, me < 0 ? mutated.length : me);
    const mRow = mSec.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| ---'))[i + 1];
    ok(mRow && !mRow.includes(LIT_S32_MODEL[i]), `⑦ §32 第 ${i + 1} 行内存变异被按列判据检出`, 'DOC_PARAMS');
  }
}
const row5z = DESIGN.split('\n').find((l) => l.startsWith('| 5z |'));
ok(!!row5z, '⑦ 设计文档 §5 存在 5z 行', 'DOC_DESIGN');
if (row5z) {
  ok(row5z.includes('§32'), '⑦ 5z 行含 §32 参数表锚点', 'DOC_DESIGN');
  ok(row5z.includes('kpi-deviation-view.js'), '⑦ 5z 行含事实源锚点', 'DOC_DESIGN');
  ok(row5z.includes('test-kpi-deviation-view.mjs'), '⑦ 5z 行含守卫锚点', 'DOC_DESIGN');
}
ok(fs.existsSync(BRIEF) && fs.statSync(BRIEF).size > 4000, `⑦ 本轮简报落盘且 >4000 B`, 'DOC_BRIEF');
ok(BACKLOG.includes('2026-11-16 09:50') && BACKLOG.includes('KPI 偏差'), '⑦ BACKLOG 含本轮完成记录锚点', 'DOC_BACKLOG');
ok(PROGRESS_CHAIN.includes('09:50') && PROGRESS_CHAIN.includes('KPI 偏差'), '⑦ PROGRESS(主文件 ∪ 归档)含本轮当前指针锚点', 'DOC_PROGRESS');
ok(fs.statSync('PROGRESS.md').size < 65536, '⑦ PROGRESS 未超 64KB');
// MANIFEST 按 fs.readdirSync 全量闭合(含隐藏件)+ 逐份字节/sha 全量比对
const dirFiles = fs.readdirSync(BAK_DIR).filter((f) => f !== 'MANIFEST.md');
const manifest = read(BAK_MANIFEST);
const mRows = manifest.split('\n').filter((l) => /^\| \d+ \|/.test(l));
eq(mRows.length, dirFiles.length, '⑦ MANIFEST 登记行数 = 目录文件数 − 1(全量闭合)');
for (const f of dirFiles) {
  ok(mRows.some((r) => r.split('|').map((c) => c.trim()).filter(Boolean)[1] === f), `⑦ MANIFEST 登记 ${f}`);
}
for (const r of mRows) {
  const cols = r.split('|').map((c) => c.trim()).filter(Boolean);
  const [, f, size, sha] = cols;
  const b = bytes(BAK_DIR + '/' + f);
  eq(b.length, Number(size), `⑦ ${f} 字节数与登记一致`);
  eq(sha16(b), sha, `⑦ ${f} sha256 前 16 位与登记一致`);
}
// P2-1 加固：恒真陪跑断言 → 共用 closureVerdict 的可证伪反证（注入虚拟隐藏件必被拒）
const hiddenCandidate = fs.readdirSync(BAK_DIR).includes('.hidden_probe');
const closureVerdict = (files, rows) => rows.length === files.length &&
  files.every((f) => rows.some((r) => r.includes(f)));
eq(hiddenCandidate, false, '⑦ 真实目录当前无点前缀隐藏件(可证伪)');
eq(closureVerdict(dirFiles, mRows), true, '⑦ 全量闭合判据接受真实目录(合法基准被接受)');
eq(closureVerdict([...dirFiles, '.hidden_probe'], mRows), false,
  '⑦ 注入虚拟隐藏件后全量闭合判据被违反(红队 P2-1 修复反证)');
ok(mRows.every((r) => !r.includes('.hidden_probe')), '⑦ 虚拟隐藏件确未被登记(反证前提成立)');

// ---------- ⑧ 零回归边界 / 遗留注释漂移复核 / mesh 0 / 零快捷键 ----------
section('⑧ 零回归边界 + 遗留复核守卫化 + mesh 0 + 零新增快捷键');
for (const [cur, bak, label] of [
  ['src/config/kpi-trend.js', BAK_TREND, 'kpi-trend.js'],
  ['src/main.js', BAK_MAIN, 'main.js'],
  ['scripts/test-kpi-trend.mjs', BAK_DIR + '/test-kpi-trend.mjs', 'test-kpi-trend.mjs'],
  ['scripts/probe-kpi-trend.mjs', BAK_DIR + '/probe-kpi-trend.mjs', 'probe-kpi-trend.mjs'],
  ['docs/authenticity-params.md', BAK_DIR + '/authenticity-params.md', 'params(改前)'],
]) {
  // params 本轮按纪律追加 §32,不是零回归边界;此处仅作改前原件可读性核验
  if (label === 'params(改前)') { ok(bytes(cur).length >= bytes(bak).length, '⑧ params 仅尾部追加、未删改历史字节'); continue; }
  // 2026-11-25 轮换据（⑨ UI 绑定，不削弱）：main.js 的整文件逐字节边界换为
  // 「剥离 ⑨ UI 绑定块后逐字节一致」；其余四份仍按原形态逐字节锁定。
  if (label === 'main.js') {
    eq(stripUiBinding(read(cur)), read(bak), '⑧ main.js 剥离 ⑨ UI 绑定块后与改前备份逐字节一致');
    continue;
  }
  // 2026-11-27 换据（⑨-3 轮，不削弱）：PROGRESS 越 64KB 后历史指针行迁入 docs/progress-archive.md，
  //   test-kpi-trend ⑦ 的取证源由「主文件」扩为「主文件 ∪ 归档」（判据语义不变：锚点仍须逐字存在）。
  //   整文件逐字节硬锁因此换为**增量精确披露**：两侧差异行必须与本轮登记的 6 增 / 2 删逐行吻合 ——
  //   任何未登记改动（加断言、删断言、改判据）都会被这组集合比对抓出，不放行整文件。
  if (label === 'test-kpi-trend.mjs') {
    const DECLARED_ADDED = [
      "// 2026-11-27 换据(⑨-3 轮):PROGRESS 越 64KB 后历史指针行已迁入 docs/progress-archive.md,",
      "//   「本轮指针锚点」判据的取证源由「主文件」扩为「主文件 ∪ 归档」—— 判据语义不变",
      "//   (锚点必须在留痕链里逐字存在),只是不再假定它一定还在主文件里(原文不改写、零丢失)。",
      "const PROGRESS_CHAIN = PROGRESS + '\\n' + read('../docs/progress-archive.md');",
      "ok(PROGRESS_CHAIN.includes('21:20') && PROGRESS_CHAIN.includes('⑦-1'), '⑦ PROGRESS(主文件 ∪ 归档)含本轮当前指针锚点');",
      "ok(PROGRESS_CHAIN.includes('2026-11-14'), '⑦ PROGRESS(主文件 ∪ 归档)含 2026-11-14 当前指针');",
    ].sort();
    const DECLARED_REMOVED = [
      "ok(PROGRESS.includes('21:20') && PROGRESS.includes('⑦-1'), '⑦ PROGRESS 含本轮当前指针锚点');",
      "ok(PROGRESS.includes('2026-11-14'), '⑦ PROGRESS 含 2026-11-14 当前指针');",
    ].sort();
    const curL = read(cur).split('\n');
    const bakL = read(bak).split('\n');
    const addedL = curL.filter((l) => !bakL.includes(l)).sort();
    const removedL = bakL.filter((l) => !curL.includes(l)).sort();
    eq(addedL.length, DECLARED_ADDED.length, '⑧ test-kpi-trend.mjs 新增行数等于登记数(增量精确披露)');
    eq(removedL.length, DECLARED_REMOVED.length, '⑧ test-kpi-trend.mjs 删除行数等于登记数(增量精确披露)');
    eq(addedL.join('\u0001'), DECLARED_ADDED.join('\u0001'), '⑧ test-kpi-trend.mjs 新增行逐行与登记吻合(无未登记断言)');
    eq(removedL.join('\u0001'), DECLARED_REMOVED.join('\u0001'), '⑧ test-kpi-trend.mjs 删除行逐行与登记吻合(无未登记删除)');
    continue;
  }
  eq(Buffer.compare(bytes(cur), bytes(bak)), 0, `⑧ ${label} 与改前备份逐字节一致`);
}
// params 前缀逐字节不变(唯一仲裁 = 前 N 字节)
// 2026-12-03 U-19-C2 M2 收口:M2 红队 P2-B-04 指出 §14.2 的巡检描述滞后于代码(F-17 已删
//   下片台节点、炉门也已不在路线上),按纪律**订正并留痕**。这属已披露增量,故判据改为
//   「把三处已披露订正逐字回退后,前缀必须与改前备份逐字节一致」—— oracle 仍是改前备份,
//   任何第 4 处未披露的改写都回退不掉,直接判红(下方有「每处订正必须命中恰好 1 次」的守卫)。
const PARAM_CORRECTIONS = [
  [
    '南通道西端 → 除膜机 → 灯检台/折弯机 → 合片压合 → 打胶机 → 过桥分叉观察位,**4 个设备巡检点 + 1 个观察位**(**订正 2026-12-03**：原文「6 点覆盖全线」含 F-17 已删除的钢化下片台与 F-17/§49 已北移离开路线的均质炉炉门；口径按代码 `SIM.patrol.nodes` 5 检查点)',
    '南通道西端 → 除膜机 → 灯检台/折弯机 → 合片压合 → 打胶机 → 钢化下片台 → 均质炉炉门,**6 个巡检点覆盖全线重点设备**',
  ],
  ['**30 s/点**(5 检查点/轮;订正 2026-12-03,F-17 后节点 7→6、检查点 6→5)', '**30 s/点**(6 点/轮)'],
  ['- 5 个巡检点**每轮各检查一次**(订正 2026-12-03,F-17 删除下片台节点)', '- 6 个巡检点**每轮各检查一次**'],
];
for (const [cur, bak] of PARAM_CORRECTIONS) {
  eq(PARAMS.split(cur).length - 1, 1, `⑧ 已披露订正命中恰好 1 次(${cur.slice(0, 18)}…)`);
}
const paramsBefore = bytes(BAK_DIR + '/authenticity-params.md');
const paramsReverted = Buffer.from(PARAM_CORRECTIONS.reduce((t, [cur, bak]) => t.split(cur).join(bak), PARAMS), 'utf8');
eq(sha16(paramsReverted.subarray(0, paramsBefore.length)), sha16(paramsBefore), '⑧ params 改前 N 字节前缀逐字节未改写(三处已披露订正回退后)');
// 既有 §24 十行表体未被本轮改写
const sec24Before = (() => { const s = paramsBefore.toString('utf8').indexOf('### 24.'); const e = paramsBefore.toString('utf8').indexOf('\n### ', s + 1); return paramsBefore.toString('utf8').slice(s, e < 0 ? paramsBefore.length : e); })();
const sec24Now = (() => { const s = PARAMS.indexOf('### 24.'); const e = PARAMS.indexOf('\n### ', s + 1); return PARAMS.slice(s, e < 0 ? PARAMS.length : e); })();
eq(sec24Now, sec24Before, '⑧ 既有 §24 十行表体逐字节未改(换据不削弱)');
// 7 卡主值渲染语句逐条保留
for (const needle of ['[data-k="out"] .kpi-main b', "q.querySelector('.kpi-main b')", '[data-k="wip"] .kpi-main b', '[data-k="buf"] .kpi-sub']) {
  ok(PANEL_SRC.includes(needle), `⑧ 既有主值渲染语句保留 ${needle}`);
}
// 零新增快捷键:KEYHINTS 片段与改前 main.js 逐位一致
const keyhintSlice = (s) => (s.match(/KEYHINTS[\s\S]{0,1200}/) || [''])[0];
eq(keyhintSlice(MAIN_SRC), keyhintSlice(read(BAK_MAIN)), '⑧ KEYHINTS 片段逐位未变(零新增快捷键)');
ok(!PANEL_SRC.includes("addEventListener('keydown'") && !PANEL_SRC.includes('addEventListener("keydown"'), '⑧ 面板未新增键盘监听');
// 遗留复核守卫化:06:12 已销账项不得仍列为「后续子项」
const DD_HEAD = read('src/config/drilldown-process.js').split('// ---------- 信息架构规格')[0];
ok(DD_HEAD.includes('06:12 轮销账'), '⑧ 遗留漂移已回填:06:12 销账项不再列为待办');
ok(!/自定义折叠阈值 title 口径[^。]*仍属后续子项/.test(DD_HEAD), '⑧ 头注释不再把已销账项写成待办');
ok(read('src/config/drilldown-process.js').split('export const DRILLDOWN_PROCESS_SPEC')[1] ===
   read(BAK_DIR + '/drilldown-process.js').split('export const DRILLDOWN_PROCESS_SPEC')[1], '⑧ 注释回填未夹带任何行为/规格变更');
ok(!/\bnew\s+(THREE\.)?(Instanced)?Mesh\b/.test(FACT_SRC), '⑧ 事实源零几何构造(mesh 0)');

// ---------- ⑨ 红队 P2 处置验收 / 取证链守卫化 / 收口文档四件套 ----------
section('⑨ 红队 P2 处置验收 + 取证链守卫化 + 收口文档四件套');
const REPORT = 'docs/2026-11-16-0950-M2-独立证伪复核.md';
const REPORT_PREFIX = 31847;
const REPORT_SHA16 = '8b72722d4b73464e';
const C3_SRC = read('scripts/_attic/m2-redteam-0950-C.mjs');
const CR_SRC = read('scripts/_attic/m2-redteam-0950-C-restore.mjs');
// P2-4 / P2-5 部分补位：把红队独立还原取证固化为可证伪守卫判据；产品探针自身仍不自证，如实登记为边界
const RESTORE_LITS = Object.freeze([
  'rail.className 与改前逐字一致',
  'rail.style.cssText 与改前逐字一致',
  '#kpipanel cssText 与改前逐字一致',
  '临时 data 属性已清除',
]);
const restoreVerdict = (src) => RESTORE_LITS.every((n) => src.includes(n));
eq(restoreVerdict(C3_SRC), true, '⑨ 红队 C-3 还原取证链四项断言齐全(P2-4 取证链守卫化)');
eq(restoreVerdict(C3_SRC.replace(RESTORE_LITS[0], '删失')), false, '⑨ 删任一项后取证链完整性判据被拒(反向自证)');
// 守卫自身缺陷订正：时点在 C-restore 中为数组 + 模板拼接，不能用完整字面量检索；
// 改按结构判据（时点数组 + 输出模板）+ 删时点反向自证，检出力不降。
// 订正记录：首版写成 includes("'还原+' + t + 'ms'")，而脚本实际为 '还原+' + t + 'ms: cls='，
// 闭合引号不存在 → 恒 false；由「回填前失败」窗口暴露，改为正则结构判据（2026-11-24 恢复轮）。
const timeVerdict = (src) => /for \(const t of \[0, 300, 1000, 2000\]\)/.test(src) &&
  /'还原\+' \+ t \+ 'ms/.test(src);
eq(timeVerdict(CR_SRC), true, '⑨ C-restore 四时点取证结构齐全(P2-5 时序证据守卫化)');
eq(timeVerdict(CR_SRC.replace('[0, 300, 1000, 2000]', '[0, 300]')), false,
  '⑨ 删去两个时点后时序完整性判据被拒(反向自证)');
eq(timeVerdict(CR_SRC.replace("'还原+' + t + 'ms", "'还原态'")), false,
  '⑨ 删去还原时点输出模板后时序完整性判据被拒(第二条反向自证)');
// 收口文档四件套：回填前失败须精确落本段，回填后全绿
const reportNow = bytes(REPORT);
ok(reportNow.length > REPORT_PREFIX, '⑨ M2 报告仅尾部追加、总字节增长', 'DOC_REPORT');
eq(sha16(reportNow.subarray(0, REPORT_PREFIX)), REPORT_SHA16,
  '⑨ 报告前缀 31,847 B 逐字节未改写(唯一仲裁 head -c)', 'DOC_REPORT');
const reportTail = reportNow.subarray(REPORT_PREFIX).toString('utf8');
ok(reportTail.includes('## 七、主引擎逐条复算收口'), '⑨ 报告尾部第七节落盘', 'DOC_REPORT');
ok(reportTail.includes('P1 = 0'), '⑨ 收口节明载 P1=0 接受', 'DOC_REPORT');
const briefTxt = read(BRIEF);
ok(briefTxt.includes('## 十一、'), '⑨ 09:50 简报尾部第十一节落盘', 'DOC_BRIEF');
ok(briefTxt.includes('progress-archive.md') && briefTxt.includes('.js.map') && briefTxt.includes('.trash/'),
  '⑨ P2-6 三类漏披露文件逐项补记', 'DOC_BRIEF');
ok(briefTxt.includes('区间判据'), '⑨ P2-7 M3 区间口径订正补记', 'DOC_BRIEF');
ok(BACKLOG.includes('2026-11-16 13:13') && BACKLOG.includes('M2 逐条复算收口'), '⑨ BACKLOG 本轮完成记录锚点', 'DOC_BACKLOG');
ok(PROGRESS_CHAIN.includes('13:13') && PROGRESS_CHAIN.includes('M2 逐条复算收口'), '⑨ PROGRESS(主文件 ∪ 归档)本轮当前指针锚点', 'DOC_PROGRESS');
ok(fs.statSync('PROGRESS.md').size < 65536, '⑨ PROGRESS 未超 64KB', 'DOC_PROGRESS');
// P2-8 前向修正：0950 MANIFEST 尾部追加订正、本轮 MANIFEST 不写易漂移段号
const MAN0950 = read(BAK_MANIFEST);
ok(MAN0950.includes('段号漂移订正'), '⑨ P2-8 0950 MANIFEST 段号漂移已尾部追加订正', 'DOC_MANIFEST');
const D1313 = 'scripts/_attic/_bak-pdca-20261116-1313';
const MAN1313 = read(D1313 + '/MANIFEST.md');
ok(!/由本轮守卫 ⑨ 段执行/.test(MAN1313) && MAN1313.includes('不写易漂移的守卫段号'),
  '⑨ 本轮 MANIFEST 前向修正(不写段号)', 'DOC_MANIFEST');
const mRows1313 = MAN1313.split('\n').filter((l) => /^\| \d+ \|/.test(l));
const dir1313 = fs.readdirSync(D1313).filter((f) => f !== 'MANIFEST.md');
eq(mRows1313.length, dir1313.length, '⑨ 本轮备份 MANIFEST 按 readdirSync 全量闭合');
let b1313 = 0; let s1313 = 0;
for (const r of mRows1313) {
  const [, f, size, sha] = r.split('|').map((c) => c.trim()).filter(Boolean);
  const b = bytes(D1313 + '/' + f);
  if (b.length === Number(size)) b1313 += 1;
  if (sha16(b) === sha) s1313 += 1;
}
eq(b1313, dir1313.length, '⑨ 本轮备份逐份字节数全量一致');
eq(s1313, dir1313.length, '⑨ 本轮备份逐份 sha256 前 16 位全量一致');

// ---------- 汇总 ----------
const total = pass + fails.length;
console.log(`test-kpi-deviation-view: ${pass}/${fails.length} (总 ${total})`);
if (fails.length) {
  console.log('失败归属:', JSON.stringify(TAGS));
  for (const f of fails.slice(0, 40)) console.log('  FAIL', f);
  process.exit(1);
}
console.log('退出码 0 · 全部通过');
