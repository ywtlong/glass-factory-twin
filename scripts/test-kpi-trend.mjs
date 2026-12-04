// U-14 驾驶舱 P1 ⑦-1 守卫:KPI 卡 sparkline + 目标偏差单一事实源
// ----------------------------------------------------------------------------
// 段位:① 事实源独立字面量 / 冻结 / 零 THREE·DOM   ② M5 参数对照(可证伪,非仅存在性)
//      ③ 共用 trendVerdict() + 恒空 ESM 注入同一主体断言集产 ≥6 失败
//      ④ 五类 data: URL 变异归因集合全互异、专属标签精确(保留 export)
//      ⑤ 接线防漂移(去注释代码区)+ 注释伪装反证 + 恒空切片反证 + 零硬编码规格
//      ⑥ DOM 行为级:最小 document/canvas 垫片真加载 kpi-panel.js,refresh() 写四卡属性
//      ⑦ 文档防漂移四件套(标题双锚点 / 内容锚点 / 长度下界 / 交付物落盘),回填前失败
//      ⑧ 零新增快捷键(KEYHINTS 键集合独立字面量) / L1 覆盖面边界 / mesh 0
//      ⑨ M2(2026-11-14 收口轮)新增:主循环节流数值与 refreshSec 闭环 + 篡改反证
// 2026-11-14 M2 报告收口:③ export 名集合 / 能耗中性专属标签,④ 六类变异,
//   ⑤ 词法剥离器(字符串状态 + stripStrings) / 构造期不采样接线 / 节流数值,
//   ⑥ 垫片条件造节点 / 构造期窗口为空 / 采样数 6→5,⑦ 本轮收口文档锚点。
// 退出码即权威;断言数字由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  KPI_TREND, KPI_TREND_METRICS, KPI_TREND_KEYS,
  kpiTrendValueOf, appendTrendSample, sparklinePoints, deviationOf,
  kpiTrendCardAttrs, kpiTrendMarkup, kpiTrendSpecSnapshot,
} from '../src/config/kpi-trend.js';

const P = (rel) => fileURLToPath(new URL(rel, import.meta.url));
let pass = 0; const fails = [];
const ok = (cond, msg) => { if (cond) pass += 1; else fails.push(msg); };
const eq = (a, b, msg) => ok(Object.is(a, b), `${msg}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);
const section = (s) => console.log(s);
const read = (rel) => (existsSync(P(rel)) ? readFileSync(P(rel), 'utf8') : '');
const size = (rel) => (existsSync(P(rel)) ? statSync(P(rel)).size : 0);
// 按标题切片(① 段出处章节校验与 ⑦ 段文档防漂移共用)
const sectionOf = (src, title) => {
  const start = src.indexOf(title);
  if (start < 0) return '';
  const next = src.indexOf('\n### ', start + title.length);
  return next < 0 ? src.slice(start) : src.slice(start, next);
};

const CFG = read('../src/config/kpi-trend.js');
const PANEL = read('../src/ui/kpi-panel.js');
const MJ = read('../src/main.js');
const LAYOUT = read('../src/config/factory-layout.js');
const BAK_PANEL = read('./_attic/_bak-pdca-20261113-2120/kpi-panel.js');
const BAK_MJ = read('./_attic/_bak-pdca-20261113-2120/main.js');
const PARAMS = read('../docs/authenticity-params.md');
const DESIGN = read('../docs/cockpit-interaction-redesign.md');
const BACKLOG = read('../BACKLOG.md');
const PROGRESS = read('../PROGRESS.md');
const BRIEF = '../docs/2026-11-13-2120-PDCA-⑦-1-KPI卡迷你趋势与目标偏差简报.md';

// 词法剥离器(M2 E-4/E-5 收口,等长替换,供 ① 零依赖判据与 ⑤ 接线防漂移共用):
//   · 注释里出现的产品符号(如 window.__KPITREND__ 说明文字)不得被误当作真实代码依赖;
//   · 增加 'quote' 字符串状态(' / " / `),字符串内的 // 不再被误判为行注释起点(E-5);
//   · stripStrings 等长抹掉字符串内容(保留引号与换行),使字符串字面量伪装
//     无法冒充真实函数调用(E-4)。两者逐字符等长,⑤ 段长度自证仍成立。
function stripComments(src) {
  let out = '', i = 0, state = 'code', quote = '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (state === 'code' && (c === '"' || c === "'" || c === '`')) {
      state = 'quote'; quote = c; out += c; i += 1; continue;
    }
    if (state === 'quote') {
      if (c === '\\' && i + 1 < src.length) { out += '  '; i += 2; continue; }
      if (c === quote) { state = 'code'; quote = ''; }
      out += c; i += 1; continue;
    }
    if (c === '/' && n === '/') { out += '  '; i += 2; state = 'line'; continue; }
    if (c === '/' && n === '*') { out += '  '; i += 2; state = 'block'; continue; }
    if (state === 'line') { if (c === '\n') { out += c; state = 'code'; } else out += ' '; i += 1; continue; }
    if (state === 'block') {
      if (c === '*' && n === '/') { out += '  '; i += 2; state = 'code'; continue; }
      out += c === '\n' ? '\n' : ' '; i += 1; continue;
    }
    out += c; i += 1;
  }
  return out;
}
function stripStrings(src) {
  let out = '', i = 0, state = 'code', quote = '';
  while (i < src.length) {
    const c = src[i];
    if (state === 'code' && (c === '"' || c === "'" || c === '`')) {
      state = 'quote'; quote = c; out += c; i += 1; continue;
    }
    if (state === 'quote') {
      if (c === '\\' && i + 1 < src.length) { out += '  '; i += 2; continue; }
      if (c === quote) { state = 'code'; quote = ''; out += c; i += 1; continue; }
      out += c === '\n' ? '\n' : ' '; i += 1; continue;
    }
    out += c; i += 1;
  }
  return out;
}

// ---------- ① 独立字面量:不读产品模块自证 ----------
section('① 事实源零 THREE·DOM、三层冻结、规格与目标值同独立字面量逐位相等');
const SPEC_REF = Object.freeze({ samples: 24, width: 72, height: 20, pad: 2, tolerance: 0.10, refreshSec: 0.25, decimals: 2 });
const METRIC_REF = Object.freeze({
  out: Object.freeze({ key: 'out', label: '产量', unit: '件/h', target: 150, higher: true, alert: true }),
  q: Object.freeze({ key: 'q', label: '良率', unit: '%', target: 94, higher: true, alert: true }),
  e: Object.freeze({ key: 'e', label: '能耗', unit: 'kW', target: 88, higher: false, alert: false }),
  o: Object.freeze({ key: 'o', label: 'OEE', unit: '%', target: 85, higher: true, alert: true }),
});
const KEYS_REF = Object.freeze(['out', 'q', 'e', 'o']);
const cfgCode = stripComments(CFG);
ok(!/from ['"]three['"]/.test(cfgCode) && !/\bdocument\./.test(cfgCode) && !/\bwindow\./.test(cfgCode), '① 事实源代码区零 THREE / 零 DOM / 零 window 依赖(注释说明文字不算)');
ok(Object.isFrozen(KPI_TREND), '① 规格表冻结');
ok(Object.isFrozen(KPI_TREND_METRICS) && KEYS_REF.every((k) => Object.isFrozen(KPI_TREND_METRICS[k])), '① 指标表两层冻结');
ok(Object.isFrozen(KPI_TREND_KEYS), '① 键序数组冻结');
for (const k of Object.keys(SPEC_REF)) eq(KPI_TREND[k], SPEC_REF[k], `① KPI_TREND.${k}`);
eq(Object.keys(KPI_TREND).length, 7, '① 规格键数 = 7');
for (const k of KEYS_REF) for (const f of Object.keys(METRIC_REF[k])) eq(KPI_TREND_METRICS[k][f], METRIC_REF[k][f], `① ${k}.${f}`);
eq(Object.keys(KPI_TREND_METRICS).length, 4, '① 指标键数 = 4');
eq(JSON.stringify(KPI_TREND_KEYS), JSON.stringify(KEYS_REF), '① 键序逐位相等');
// M2 D-2 收口:四项 source 章节指针逐项独立字面量核准(150→§6.5 / 94→§8.5 / 88·85→§11),
//   并改以 params 文档锚点校验真实章节内容,不再对 source 字符串做 includes('§11') 自证。
const SOURCE_REF = Object.freeze({ out: '§6.5', q: '§8.5', e: '§11', o: '§11' });
for (const k of KEYS_REF) {
  ok(!!KPI_TREND_METRICS[k].source && KPI_TREND_METRICS[k].source.startsWith(SOURCE_REF[k]), `① ${k} 出处章节指针 = ${SOURCE_REF[k]}`);
}
ok(sectionOf(PARAMS, '### 6.5').includes('150 件/h'), '① params §6.5 真含 150 件/h 出处');
ok(sectionOf(PARAMS, '### 8.5').includes('94'), '① params §8.5 真含 94% 出处');
ok(sectionOf(PARAMS, '## 11.').includes('85') && sectionOf(PARAMS, '## 11.').includes('88'), '① params §11 真含 85% 与 88 kW 出处');
// M2 A-3 收口:导出名集合独立字面量,供 ③ trendVerdict 显式校验(不靠 THREW 兜底)
const EXPECTED_EXPORTS = Object.freeze([
  'KPI_TREND', 'KPI_TREND_METRICS', 'KPI_TREND_KEYS', 'kpiTrendValueOf',
  'appendTrendSample', 'sparklinePoints', 'deviationOf', 'kpiTrendCardAttrs',
  'kpiTrendMarkup', 'kpiTrendSpecSnapshot',
].sort());

// ---------- ② M5 参数对照(独立字面量复算,非存在性断言) ----------
section('② M5 可证伪判据:折线坐标 / 环形缓冲 / 三态偏差 / 卡片属性 逐位对照');
eq(sparklinePoints([0, 10]), '2.00,18.00 70.00,2.00', '② [0,10] 归一化端点');
eq(sparklinePoints([]), '', '② 空序列返回空串');
eq(sparklinePoints([5, 5, 5]), '2.00,10.00 70.00,10.00', '② 平坦序列水平中线');
eq(sparklinePoints([NaN, 3, Infinity, 5]), '2.00,18.00 70.00,2.00', '② 非有限值过滤后仍归一');
eq(sparklinePoints([0, 5, 10]).split(' ').length, 3, '② 三点序列点数');
eq(sparklinePoints([0, 5, 10]).split(' ')[1], '36.00,10.00', '② 三点序列中点');
eq(JSON.stringify(appendTrendSample([1, 2, 3], 4, SPEC_REF)), '[1,2,3,4]', '② 未超容量原序追加');
eq(JSON.stringify(appendTrendSample([1, 2, 3], 4, { ...SPEC_REF, samples: 3 })), '[2,3,4]', '② 超容量环形截断');
eq(JSON.stringify(appendTrendSample([1, 2], NaN, SPEC_REF)), '[1,2]', '② NaN 不入窗');
eq(JSON.stringify(appendTrendSample('bad', 7, SPEC_REF)), '[7]', '② 非数组历史防御');
let ring = [];
for (let i = 0; i < 30; i += 1) ring = appendTrendSample(ring, i, SPEC_REF);
eq(ring.length, 24, '② 24 采样点窗口上限');
eq(ring[0], 6, '② 窗口首值 = 6');
eq(ring[23], 29, '② 窗口末值 = 29');
eq(kpiTrendValueOf('out', { rateUnits: 162 }), 162, '② 产量取件/h 速率');
eq(kpiTrendValueOf('q', { quality: 0.94 }), 94, '② 良率取百分数');
eq(kpiTrendValueOf('e', { powerKw: 88 }), 88, '② 能耗取当前 kW');
eq(kpiTrendValueOf('o', { oee: 0.78 }), 78, '② OEE 取百分数');
ok(Number.isNaN(kpiTrendValueOf('out', {})), '② 缺字段返回 NaN');
ok(Number.isNaN(kpiTrendValueOf('bogus', { rateUnits: 1 })), '② 未知指标返回 NaN');
const DEV_CASES = [
  ['o', 78, 'within', 'ok'], ['o', 70, 'below', 'warn'], ['o', 95, 'above', 'good'],
  ['q', 94, 'within', 'ok'], ['q', 80, 'below', 'warn'], ['q', 110, 'above', 'good'],
  ['out', 162, 'within', 'ok'], ['out', 100, 'below', 'warn'], ['out', 200, 'above', 'good'],
  ['e', 88, 'within', 'info'], ['e', 400, 'above', 'info'], ['e', 20, 'below', 'info'],
];
for (const [k, v, st, tone] of DEV_CASES) {
  const d = deviationOf(k, v);
  eq(d.status, st, `② deviationOf(${k},${v}).status`);
  eq(d.tone, tone, `② deviationOf(${k},${v}).tone`);
}
eq(deviationOf('o', 78).pct, -7 / 85, '② 相对偏差按目标值作分母');
eq(deviationOf('bogus', 1).status, 'invalid', '② 未知指标 invalid');
eq(deviationOf('o', NaN).status, 'invalid', '② 非法值 invalid');
const card = kpiTrendCardAttrs('out', { rateUnits: 162 }, []);
eq(card.deviationText, '目标 150 · 偏 +12', '② 卡片偏差文本');
eq(card.title, '产量 当前 162件/h / 目标 150件/h / 偏差 +12件/h(within)', '② 当前/目标/偏差三元组');
// M2 D-3 收口:基准量(能耗)文案客观可断言,不再用「目标/偏差」描述基础负载
const eCard = kpiTrendCardAttrs('e', { powerKw: 400 }, []);
eq(eCard.deviationText, '基准 88 · 负载增量 +312', '② 能耗基准量文案不含「目标/偏」');
eq(eCard.tone, 'info', '② 能耗 400 kW 仍恒中性不上告警');
ok(eCard.title.includes('负载增量') && !eCard.title.includes('偏差'), '② 能耗 title 用基准/负载增量口径');
eq(card.sampleCount, 1, '② 首帧样本数');
eq(card.points, '2.00,10.00 70.00,10.00', '② 首帧折线水平中线');
eq(card.target, 150, '② 卡片目标值');
eq(kpiTrendCardAttrs('q', { quality: 0.8 }, []).tone, 'warn', '② 良率低于目标给琥珀');
eq(kpiTrendCardAttrs('e', { powerKw: 400 }, []).tone, 'info', '② 能耗偏差恒中性');
ok(kpiTrendMarkup().includes('viewBox="0 0 72 20"'), '② 趋势行视口由规格派生');
ok(kpiTrendMarkup().includes('<polyline points=""/>'), '② 趋势行含空折线占位');
ok(kpiTrendMarkup().includes('class="kpi-dev"'), '② 趋势行含偏差文本节点');
const snapshot = kpiTrendSpecSnapshot();
eq(JSON.stringify(snapshot.keys), JSON.stringify(KEYS_REF), '② 规格快照键序');
eq(snapshot.spec.samples, 24, '② 规格快照采样点数');
eq(Object.keys(snapshot.metrics).length, 4, '② 规格快照指标数');

// ---------- ③ 共用判据 + 恒空 ESM 注入同一主体断言集 ----------
section('③ trendVerdict() 正常实现零违规;恒空 ESM 注入同一主体产 ≥6 失败');
function trendVerdict(mod) {
  const findings = [];
  const flag = (cond, label) => { if (cond) findings.push(label); };
  try {
    // M2 A-3:显式校验导出名集合,去掉任意 export 都会命中 EXPORTS(不再靠 THREW 兜底)
    flag(JSON.stringify(Object.keys(mod).sort()) !== JSON.stringify(EXPECTED_EXPORTS), 'EXPORTS');
    // M2 E-6:能耗恒中性专属标签,覆盖 M11 类变体
    flag(mod.deviationOf('e', 400).tone !== 'info', 'DEV_E_NEUTRAL');
    flag(mod.KPI_TREND.samples !== 24, 'SPEC_SAMPLES');
    flag(JSON.stringify(mod.KPI_TREND_KEYS) !== JSON.stringify(KEYS_REF), 'KEYS');
    flag(mod.sparklinePoints([0, 10]) !== '2.00,18.00 70.00,2.00', 'PTS');
    flag(mod.sparklinePoints([5, 5, 5]) !== '2.00,10.00 70.00,10.00', 'PTS_FLAT');
    flag(JSON.stringify(mod.appendTrendSample([1, 2, 3], 4, { samples: 3 })) !== '[2,3,4]', 'RING');
    flag(mod.deviationOf('q', 80).tone !== 'warn', 'DEV');
    flag(mod.kpiTrendCardAttrs('out', { rateUnits: 162 }, []).deviationText !== '目标 150 · 偏 +12', 'CARD');
    flag(!mod.kpiTrendMarkup().includes('viewBox="0 0 72 20"'), 'MARKUP');
  } catch {
    findings.push('THREW');
  }
  return findings;
}
// 传完整模块 namespace(手工拼对象会因缺 2 个导出命中 EXPORTS,属判据口径而非缺陷)
const realMod = await import('../src/config/kpi-trend.js');
eq(trendVerdict(realMod).length, 0, '③ 正常实现零违规');
// 恒空实现必须保留全部 export(ESM 去 export 会失主体,按 18:50 轮纪律)
const EMPTY_SRC = [
  'export const KPI_TREND = { samples: 0 };',
  'export const KPI_TREND_METRICS = {};',
  'export const KPI_TREND_KEYS = [];',
  'export function kpiTrendValueOf(){ return 0; }',
  'export function appendTrendSample(){ return []; }',
  'export function sparklinePoints(){ return ""; }',
  'export function deviationOf(){ return { status: "within", tone: "ok" }; }',
  'export function kpiTrendCardAttrs(){ return { deviationText: "" }; }',
  'export function kpiTrendMarkup(){ return ""; }',
  'export function kpiTrendSpecSnapshot(){ return {}; }',
].join('\n');
const loadSrc = (src) => import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const emptyMod = await loadSrc(EMPTY_SRC);
const emptyFindings = trendVerdict(emptyMod);
ok(emptyFindings.length >= 6, `③ 恒空实现产 ${emptyFindings.length} 项失败(≥6)`);
ok(!emptyFindings.includes('THREW'), '③ 恒空实现保留 export、主体未丢失');
for (const label of ['SPEC_SAMPLES', 'KEYS', 'PTS', 'PTS_FLAT', 'RING', 'DEV', 'CARD', 'MARKUP']) {
  ok(emptyFindings.includes(label), `③ 恒空实现命中专属标签 ${label}`);
}
ok(emptyFindings.includes('DEV_E_NEUTRAL'), '③ 恒空实现命中能耗恒中性专属标签');
// M2 A-3 反向自证:去掉 2 个此前未被 verdict 调用的 export,必须命中 EXPORTS
const drop2Src = CFG.replace('export function kpiTrendValueOf', 'function kpiTrendValueOf')
  .replace('export function kpiTrendSpecSnapshot', 'function kpiTrendSpecSnapshot');
const drop2Mod = await loadSrc(drop2Src);
ok(trendVerdict(drop2Mod).includes('EXPORTS'), '③ 部分去 export 变体被 EXPORTS 判据检出');

// ---------- ④ 五类 data: URL 变异,归因集合全互异且专属标签精确 ----------
section('④ 六类变异注入同一判据,归因标签集合全互异、专属标签精确');
const MUTATIONS = [
  { id: 'V1_样本数', needle: 'samples: 24,', repl: 'samples: 999,', own: 'SPEC_SAMPLES' },
  { id: 'V2_容差带', needle: 'tolerance: 0.10,', repl: 'tolerance: 0.90,', own: 'DEV' },
  { id: 'V3_目标值', needle: 'target: 150,', repl: 'target: 999,', own: 'CARD' },
  { id: 'V4_视口', needle: 'viewBox="0 0 ${spec.width} ${spec.height}"', repl: 'viewBox="0 0 1 1"', own: 'MARKUP' },
  { id: 'V5_平坦序列', needle: 'if (max - min < 1e-9) return flat;', repl: 'if (max - min < 1e-9) return "";', own: 'PTS_FLAT' },
  // M2 E-6 收口:M11「能耗恒中性被改成 warn」变体须被专属标签检出
  { id: 'V6_能耗恒中性', needle: "if (!m.alert) tone = 'info';", repl: "if (!m.alert) tone = 'warn';", own: 'DEV_E_NEUTRAL' },
];
const mutationSets = [];
for (const m of MUTATIONS) {
  ok(CFG.includes(m.needle), `④ ${m.id} 变异锚点存在`);
  const mutated = CFG.replace(m.needle, m.repl);
  ok(mutated !== CFG, `④ ${m.id} 变异确实生效`);
  const mod = await loadSrc(mutated);
  const found = trendVerdict(mod);
  ok(found.length > 0, `④ ${m.id} 被判据检出`);
  ok(found.includes(m.own), `④ ${m.id} 命中专属标签 ${m.own}`);
  mutationSets.push(found.slice().sort().join(','));
}
ok(MUTATIONS.length >= 6, '④ 变异集合非空且 ≥6(A-5 空集 eq(0,0) 恒真同构加固)');
eq(new Set(mutationSets).size, MUTATIONS.length, '④ 六类变异归因集合全互异');
// 恒空实现与任何单一变异的归因集合也不相同(防「恒空 = 某变异」退化)
for (let i = 0; i < mutationSets.length; i += 1) {
  ok(mutationSets[i] !== emptyFindings.slice().sort().join(','), `④ ${MUTATIONS[i].id} 归因集合不等于恒空集合`);
}

// ---------- ⑤ 接线防漂移(去注释代码区)+ 注释伪装反证 + 恒空切片反证 ----------
section('⑤ 词法剥离接线判据 + 注释/字符串伪装/恒空切片/不采样摘除 反向自证 + 零硬编码规格');
const stripSample = 'const a = 1; // 伪装串 kpiTrendCardAttrs\n/* 块注释 */ const b = 2;';
ok(stripComments(stripSample).length === stripSample.length, '⑤ 去注释器等长替换');
ok(!stripComments(stripSample).includes('伪装串'), '⑤ 去注释器确实剔除注释内容');
// M2 E-5:字符串内 // 不得抹掉同行后续真实代码
const urlLine = 'const u = "https://x/y"; const h = window.__KPITREND__;';
ok(stripComments(urlLine).includes('window.__KPITREND__'), '⑤ 字符串内 // 不再被误判为行注释(E-5)');
ok(stripStrings(urlLine).includes('window.__KPITREND__'), '⑤ 字符串剥离保留同行真实代码');
function wiringVerdict(panelSrc, mainSrc) {
  const p = stripComments(panelSrc), m = stripComments(mainSrc);
  const pn = stripStrings(p), mn = stripStrings(m); // 真实调用类判据用剥离字符串的副本
  const findings = [];
  const flag = (cond, label) => { if (cond) findings.push(label); };
  flag(!p.includes("from '../config/kpi-trend.js'"), 'IMPORT');
  flag(!/function refresh\(snap, opts\)[\s\S]*?kpiTrendCardAttrs\(/.test(pn), 'REFRESH_CONSUMES');
  flag(!pn.includes('kpiTrendMarkup()'), 'MARKUP_CALL');
  flag(!pn.includes('trendStats'), 'STATS_EXPORT');
  flag(!/line\.setAttribute\([\s\S]{0,40}a\.points\)/.test(pn), 'POLYLINE_WRITE');
  flag(!pn.includes('card.dataset.target'), 'DATASET_WRITE');
  // M2 F-4:构造期占位刷新必须显式传 { sample: false },否则占位污染窗口
  flag(!/refresh\(\{[\s\S]*?\}, \{ sample: false \}\);/.test(p), 'BOOT_NO_SAMPLE');
  flag(!mn.includes('window.__KPITREND__'), 'HOOK');
  flag(!mn.includes('kpiPanel.trendStats()'), 'HOOK_CONSUMES');
  return findings;
}
eq(wiringVerdict(PANEL, MJ).length, 0, '⑤ 现行接线零违规');
eq(wiringVerdict('', '').length, 9, '⑤ 恒空切片产 9 项失败');
// 注释伪装:删真实接线、把同串塞进注释,判据仍须检出
const disguisedPanel = PANEL.replace('const a = kpiTrendCardAttrs(k, snap, trendHistory[k]);', '// const a = kpiTrendCardAttrs(k, snap, trendHistory[k]);\n      const a = {};');
ok(disguisedPanel !== PANEL, '⑤ 注释伪装变异生效');
ok(wiringVerdict(disguisedPanel, MJ).includes('REFRESH_CONSUMES'), '⑤ 注释伪装被去注释判据检出');
// M2 E-4:字符串字面量伪装(真实消费已删、同函数内塞入 needle 字符串)也必须被检出
const stringDisguised = PANEL.replace(
  'const a = kpiTrendCardAttrs(k, snap, trendHistory[k]);',
  'const _needle = "kpiTrendCardAttrs("; const a = {};',
);
ok(stringDisguised !== PANEL, '⑤ 字符串伪装变异生效');
ok(wiringVerdict(stringDisguised, MJ).includes('REFRESH_CONSUMES'), '⑤ 字符串伪装被剥离字符串的判据检出(E-4)');
// M2 F-4 接线反向自证:摘除 { sample: false } 后判据须报 BOOT_NO_SAMPLE
const bootMutated = PANEL.replace('}, { sample: false });', '});');
ok(bootMutated !== PANEL, '⑤ 构造期不采样接线摘除变体生效');
ok(wiringVerdict(bootMutated, MJ).includes('BOOT_NO_SAMPLE'), '⑤ 摘除不采样接线被检出(F-4)');
// 渲染层零硬编码规格数字(全部由事实源派生)
const panelCode = stripComments(PANEL);
ok(!/samples\s*:\s*24/.test(panelCode), '⑤ 面板不硬编码采样点数');
ok(!/target\s*:\s*150/.test(panelCode), '⑤ 面板不硬编码目标值');
ok(!/viewBox="0 0 72 20"/.test(panelCode), '⑤ 面板不硬编码 SVG 视口');
ok(!/tolerance\s*:\s*0\.10/.test(panelCode), '⑤ 面板不硬编码容差');
// 第二行三卡未纳入治理面(L1 四卡边界):源码插入循环只遍历 KPI_TREND_KEYS
ok(/for \(const k of KPI_TREND_KEYS\)[\s\S]*?insertAdjacentHTML\('beforeend', kpiTrendMarkup\(\)\)/.test(panelCode), '⑤ 趋势行仅按事实源键序插入');
ok(!/data-k="wip"[\s\S]{0,240}?kpi-trend/.test(PANEL), '⑤ 第二行 WIP 卡不含趋势行');

// ---------- ⑥ DOM 行为级:最小垫片真加载 kpi-panel.js ----------
section('⑥ 最小 document 垫片行为级:refresh() 真写四卡折线/偏差/属性,过程型卡不写入');
function makeNode(sel) {
  const node = {
    _sel: sel, textContent: '', title: '', id: '', style: { cssText: '' }, dataset: {},
    points: '', _attrs: {}, children: [],
    setAttribute(k, v) { this._attrs[k] = v; if (k === 'points') this.points = v; },
    getAttribute(k) { return this._attrs[k]; },
    appendChild() {}, insertAdjacentHTML(pos, html) {
      // M2 C-5 收口:只有 HTML 真含对应节点才造节点,不给行为级断言「免费通过」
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
const blankNode = makeNode('blank');
blankNode.insertAdjacentHTML('beforeend', '');
ok(!blankNode.line && !blankNode.dev, '⑥ 垫片按 HTML 内容条件造节点,空 HTML 反证成立(C-5)');
const rootNode = makeNode('#kpipanel');
rootNode._cards = {};
Object.defineProperty(rootNode, 'innerHTML', {
  get() { return this._html || ''; },
  set(v) {
    this._html = v;
    for (const mm of v.matchAll(/data-k="([^"]+)"/g)) {
      if (!this._cards[mm[1]]) this._cards[mm[1]] = makeNode(`[data-k="${mm[1]}"]`);
    }
  },
});
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = () => 0; // 产品侧的 1s 时钟定时器不入调度,避免垫片挂起
globalThis.document = {
  createElement: () => makeNode('created'),
  body: { appendChild() {} }, head: { appendChild() {} },
};
// 产品模块在 createKpiPanel() 内才碰 DOM,先替换 root 的 createElement 返回值
globalThis.document.createElement = (tag) => (tag === 'div' ? rootNode : makeNode(tag));
const { createKpiPanel } = await import('../src/ui/kpi-panel.js');
const panel = createKpiPanel();
globalThis.setInterval = realSetInterval;
// M2 F-4 收口:构造期占位不得进入趋势窗口(原期望 counts=6 把污染固化为合法首样本)
const bootStats = panel.trendStats();
for (const k of KEYS_REF) {
  eq(bootStats.counts[k], 0, `⑥ ${k} 构造期趋势窗口为空(F-4)`);
  eq(bootStats.last[k], null, `⑥ ${k} 构造期末值 = null(占位未入窗)`);
}
const SNAP = {
  good: 12, rate: 24, quality: 0.94, output: 13, powerKw: 320, energyKwh: 12.5,
  oee: 0.78, avail: 0.95, perf: 0.885, wip: 10, loadRate: 0.5, loadOcc: 8, loadCap: 16,
  bufferRate: 0.4, bufferOcc: 14, bufferCap: 34, outUnits: 6, rateUnits: 12, wipUnits: 5,
};
// M2 F-4 连锁订正:原 quality 单调递增序列在 min..max 归一化后与产量序列折线恒等,
//   旧版「不恒等」判据之所以通过全靠被污染的占位首点制造形状差异。改用真实波动序列,
//   让「不恒等」来自实测波动而非占位;产量末值仍为 180,既有参数对照不变。
const Q_WAVE = [0.90, 0.95, 0.92, 0.97, 0.91];
for (let i = 0; i < 5; i += 1) panel.refresh({ ...SNAP, rateUnits: 100 + i * 20, quality: Q_WAVE[i], powerKw: 200 + i * 40 });
const st = panel.trendStats();
eq(JSON.stringify(st.spec.keys), JSON.stringify(KEYS_REF), '⑥ 运行时规格快照键序');
for (const k of KEYS_REF) {
  const c = rootNode._cards[k];
  ok(!!c, `⑥ ${k} 卡存在`);
  eq(st.counts[k], 5, `⑥ ${k} 采样数 = 5(构造期占位不采样 + 5 次 refresh)`);
  ok(c.line && c.line.points.length > 0, `⑥ ${k} 折线 points 非空`);
  ok(c.line.points.includes(','), `⑥ ${k} 折线为坐标串`);
  // M2 D-3 收口:能耗卡走「基准/负载增量」口径,其余三卡保留「目标/偏差」三元组
  if (k === 'e') {
    ok(c.dev && c.dev.textContent.includes('基准') && c.dev.textContent.includes('负载增量'), `⑥ ${k} 基准文本已写`);
    ok(c.title.includes('当前') && c.title.includes('基准') && !c.title.includes('偏差'), `⑥ ${k} title 用基准口径`);
  } else {
    ok(c.dev && c.dev.textContent.includes('目标'), `⑥ ${k} 偏差文本已写`);
    ok(c.title.includes('当前') && c.title.includes('目标') && c.title.includes('偏差'), `⑥ ${k} title 含三元组`);
  }
  ok(c.dataset.trendSamples === '5', `⑥ ${k} data-trend-samples`);
  ok(['above', 'within', 'below'].includes(c.dataset.status), `⑥ ${k} data-status 三态之一`);
  ok(['ok', 'warn', 'good', 'info'].includes(c.dev.dataset.tone), `⑥ ${k} data-tone 合法`);
}
eq(String(METRIC_REF.out.target), rootNode._cards.out.dataset.target, '⑥ 产量目标写进 data-target');
eq(String(METRIC_REF.o.target), rootNode._cards.o.dataset.target, '⑥ OEE 目标写进 data-target');
ok(rootNode._cards.out.line.points !== rootNode._cards.q.line.points, '⑥ 不同序列折线不恒等');
ok(!rootNode._cards.wip.line, '⑥ 第二行 WIP 卡无折线(边界未纳入)');
ok(!rootNode._cards.load.line && !rootNode._cards.buf.line, '⑥ 第二行另两卡无折线');
eq(st.last.out, 180, '⑥ 产量末值取最后一次 rateUnits');

// ---------- ⑦ 文档防漂移四件套(回填前失败、回填后全绿) ----------
section('⑦ 文档防漂移:标题双锚点 / 内容锚点 / 长度下界 / 交付物落盘');
const sec24 = sectionOf(PARAMS, '### 24.');
ok(sec24.startsWith('### 24.'), '⑦ params §24 标题锚点成立');
ok(sec24.length > 900 && sec24.length < 6000, `⑦ params §24 长度落在 (900,6000)(实际 ${sec24.length})`);
const rows = sec24.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| ---'));
ok(rows.length >= 11, `⑦ params §24 表头 + 十行表(实际 ${rows.length} 行)`);
const bodyRows = rows.slice(1);
const verdicts = bodyRows.map((r) => (r.split('|').map((c) => c.trim()).filter(Boolean)[4] || ''));
ok(bodyRows.length >= 10 && verdicts.slice(0, 10).every((v) => v === '符合'), '⑦ §24 十行判定列全「符合」');
for (const [k, v] of Object.entries(METRIC_REF)) {
  ok(sec24.includes(String(v.target)), `⑦ §24 含 ${k} 目标值 ${v.target}`);
}
ok(sec24.includes('kpi-trend.js') && sec24.includes('test-kpi-trend.mjs'), '⑦ §24 含实现与守卫锚点');
const row5r = DESIGN.split('\n').find((l) => l.startsWith('| 5r |'));
ok(!!row5r, '⑦ 设计文档 §5 存在 5r 行');
if (row5r) {
  ok(row5r.includes('§24'), '⑦ 5r 行含 §24 参数表锚点');
  ok(row5r.includes('kpi-trend.js'), '⑦ 5r 行含事实源锚点');
  ok(row5r.includes('test-kpi-trend.mjs'), '⑦ 5r 行含守卫锚点');
  ok(row5r.includes('⑦-1'), '⑦ 5r 行含 ⑦-1 标识');
}
ok(size(BRIEF) > 4000, `⑦ 本轮简报落盘且 >4000 B(实际 ${size(BRIEF)})`);
ok(BACKLOG.includes('2026-11-13 21:20') && BACKLOG.includes('⑦-1'), '⑦ BACKLOG 含本轮完成记录锚点');
// 2026-11-27 换据(⑨-3 轮):PROGRESS 越 64KB 后历史指针行已迁入 docs/progress-archive.md,
//   「本轮指针锚点」判据的取证源由「主文件」扩为「主文件 ∪ 归档」—— 判据语义不变
//   (锚点必须在留痕链里逐字存在),只是不再假定它一定还在主文件里(原文不改写、零丢失)。
const PROGRESS_CHAIN = PROGRESS + '\n' + read('../docs/progress-archive.md');
ok(PROGRESS_CHAIN.includes('21:20') && PROGRESS_CHAIN.includes('⑦-1'), '⑦ PROGRESS(主文件 ∪ 归档)含本轮当前指针锚点');
ok(size('../PROGRESS.md') < 65536, `⑦ PROGRESS 未超 64KB(实际 ${size('../PROGRESS.md')})`);
// 2026-11-14 M2 收口轮文档四件套(回填前失败、回填后全绿)
const RECHECK_BRIEF = '../docs/2026-11-14-1614-PDCA-M2报告收口与⑦-1缺陷修复简报.md';
ok(size(RECHECK_BRIEF) > 4000, `⑦ 收口简报落盘 >4000 B(实际 ${size(RECHECK_BRIEF)})`);
ok(BACKLOG.includes('2026-11-14') && BACKLOG.includes('M2 报告收口'), '⑦ BACKLOG 含 2026-11-14 收口完成记录');
ok(PROGRESS_CHAIN.includes('2026-11-14'), '⑦ PROGRESS(主文件 ∪ 归档)含 2026-11-14 当前指针');
ok(read('../docs/2026-11-13-2120-M2-独立证伪复核.md').includes('主引擎收口记录'), '⑦ M2 报告尾部含收口记录(原文不改写)');
ok(sec24.includes('收口补记'), '⑦ params §24 含本轮收口补记');

// ---------- ⑧ 零新增快捷键 / 边界 / mesh 0 ----------
section('⑧ 零新增快捷键(KEYHINTS 键集合独立字面量)、L1 四卡边界、mesh 0、既有主值口径未改');
// M2 A-2 收口:删除「面板 KEYHINTS 空串比空串」恒真判据(两侧切片长度实测均为 0),
//   改为对真实键位表 src/config/factory-layout.js 的 KEYHINTS 条目集合逐位校验。
const KEYHINT_BLOCK = (LAYOUT.match(/export const KEYHINTS = \{[\s\S]*?\n\};/) || [''])[0];
const KEY_REF = Object.freeze(['Space', 'R', 'E', 'G', 'Q', '1', '2', '3', '4', '5', '6', '7',
  'U', 'X', 'K', 'L', 'A', 'H', 'Esc', 'N', 'P', 'B', 'O', 'T', 'V', 'F', 'J']);
const KEYHINT_KEYS = [...KEYHINT_BLOCK.matchAll(/\{ key: '([^']+)'/g)].map((m) => m[1]);
eq(KEYHINT_KEYS.length, 27, '⑧ KEYHINTS 快捷键条目数 = 27(独立字面量)');
eq(JSON.stringify(KEYHINT_KEYS), JSON.stringify(KEY_REF), '⑧ KEYHINTS 键集合逐位未变(零新增快捷键)');
ok(KEYHINT_BLOCK.includes("act: 'screenmark'"), '⑧ U 键 screenmark 条目仍在(⑥-1 复用钩子)');
const keyhintSlice = (src) => (src.match(/KEYHINTS[\s\S]{0,1200}/) || [''])[0];
ok(keyhintSlice(MJ).length > 0, '⑧ main.js KEYHINTS 切片非空(判据不恒真)');
eq(keyhintSlice(MJ), keyhintSlice(BAK_MJ), '⑧ main.js KEYHINTS 片段逐位未变');
ok(!PANEL.includes('addEventListener(\'keydown\'') && !PANEL.includes('addEventListener("keydown"'), '⑧ 面板未新增键盘监听');
// 既有 7 卡主值渲染语句逐条保留(只追加趋势行,不改主值口径)
const MUST_KEEP = [
  '[data-k="out"] .kpi-main b', '[data-k="out"] .kpi-sub',
  "q.querySelector('.kpi-main b')", "q.querySelector('.kpi-sub')",
  "e.querySelector('.kpi-main b')", "o.querySelector('.kpi-main b')",
  '[data-k="wip"] .kpi-main b', '[data-k="load"] .kpi-main b', '[data-k="buf"] .kpi-sub',
];
for (const needle of MUST_KEEP) ok(PANEL.includes(needle), `⑧ 原有渲染语句保留 ${needle}`);
ok(!/from ['"]three['"]/.test(CFG) && !/\bnew\s+(THREE\.)?(Instanced)?Mesh\b/.test(CFG), '⑧ 事实源零 THREE 引用 / 零几何构造 / mesh 0');
ok(BAK_PANEL.length > 0 && BAK_MJ.length > 0, '⑧ 改前备份原件可用于逐字符取证');

// ---------- ⑨ M2 C-4 收口:主循环 0.25s 节流数值与冻结规格闭环 ----------
section('⑨ 主循环节流数值与 KPI_TREND.refreshSec 闭环(静态断言 + 篡改反证)');
const throttleOf = (src) => {
  const m = /simPanelT\s*>=\s*([0-9.]+)/.exec(stripComments(src));
  return m ? Number(m[1]) : NaN;
};
eq(throttleOf(MJ), SPEC_REF.refreshSec, '⑨ 主循环 simPanelT 阈值 = refreshSec 独立字面量 0.25');
ok(MJ.includes('kpiPanel.refresh('), '⑨ 主循环仍有 KPI 面板刷新调用');
const badThrottle = MJ.replace('if (simPanelT >= 0.25)', 'if (simPanelT >= 0.5)');
ok(badThrottle !== MJ, '⑨ 节流数值篡改变体生效');
ok(throttleOf(badThrottle) !== SPEC_REF.refreshSec, '⑨ 节流数值被改后判据可检出(不再只是文档巧合)');

console.log(`=== 守卫结果:通过 ${pass} / 失败 ${fails.length} ===`);
if (fails.length) {
  for (const f of fails) console.log('  失败: ' + f);
  process.exit(1);
}
