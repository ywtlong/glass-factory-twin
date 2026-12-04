// P2 ⑧ 第二子项「告警去抖(同源抖振聚合显示)」守卫 · 八段
// ----------------------------------------------------------------------------
// ① 独立字面量参数对照(不从产品模块求值后自比)
// ② 行为级聚合规则(窗口 / 三字段 / 边界 60 与 60.1 / 代表事件 / 关闭态换据)
// ③ 恒空实现注入同一 debounceVerdict() 反向自证
// ④ 五类 data: URL 变异归因互异 + 跨语义层「改一方而另一方不变」变异验证
// ⑤ 产品侧真实消费(去注释 refresh 切片 / 注释伪装 / 恒空切片 6/6 反证)
// ⑥ 最小 DOM 垫片行为级(3 条抖振 → 1 行 ×3 + 整组确认 / 跨窗口 → 2 行 / 首子项换据)
// ⑦ 文档防漂移四件套(§27 按列精确取值 + 三行变异 3/3 + 交付物落盘,回填前失败)
// ⑧ 零回归边界(状态机语义核逐字节 + 关闭态换据 / 事实源 / main.js 逐字节未改 / 零快捷键 / 零等级色值)
// 退出码即权威;断言数由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripUiBinding, uiBindingMarkerCounts } from './_lib/mainjs-ui-binding.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const BAK = 'scripts/_attic/_bak-pdca-20261115-1813/';
let pass = 0;
const fails = [];
const labels = new Map();
const ok = (c, m, label = 'BASE') => {
  if (c) pass += 1;
  else { fails.push(m); labels.set(label, (labels.get(label) || 0) + 1); }
};
const eq = (a, b, m, label = 'BASE') => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`, label);
const section = (t) => console.log(`\n--- ${t} ---`);

import {
  ALARM_DEBOUNCE_SPEC, alarmDebounceKeyOf, normalizeDebounceLevel, normalizeDebounceState,
  alarmDebounceGroupKeyOf, debounceAlarmRows, alarmDebounceRowAttrs,
  alarmDebounceStats, alarmDebounceSpec,
} from '../src/config/alarm-debounce.js';

// ---------- 独立期望字面量(守卫内硬编码,与产品模块 / 文档表三方不同源) ----------
const LIT_SPEC = { windowSec: 60, keyFields: ['sourceId', 'level', 'state'], maxRepeat: 99, enabled: true };
const LIT_KEY = [
  ['co-sheet', 'changeover'], ['co-material', 'changeover'],
  ['estop-reset-123', 'estop_reset'], ['furnaceOver', 'furnaceOver'],
  ['simPower', 'simPower'], ['', ''],
];
const LIT_LEVEL = [['alarm', 'alarm'], ['warn', 'warn'], ['info', 'info'], ['bogus', 'warn'], [undefined, 'warn']];
const LIT_STATE = [['active', 'active'], ['acked', 'acked'], ['resolved', 'resolved'], ['bogus', 'active'], [undefined, 'active']];
const LIT_S27_MODEL = [
  '60 仿真秒',
  'sourceId / level / state 三字段',
  '0 ≤ Δt ≤ 60 仿真秒',
  '组内最新 time 的事件',
  '×N(N>1 才显)',
  '99',
  'enabled=false 逐条独立',
  '整组 ids 逐条 ack',
  'src/data/alarm.js 逐字节未改',
  '不 import 任何色板/处置语义层',
];
const LIT_S27_SOURCE = [
  'minGap 40/30', 'ALARM_SOURCES', 'ISA-101', '时间倒序', 'HPHMI',
  '防溢出', '换据不削弱', 'GB/T 25000.51', 'src/data/alarm.js', '§16.5',
];

const ev = (id, time, extra = {}) => ({
  id, sourceId: 'roller_jam', level: 'alarm', state: 'active', time,
  name: '辊道堵片', text: '全线堵片', device: 'furnace', ...extra,
});
const CHATTER = [ev('A', 3), ev('B', 2), ev('C', 1)];
const WIDE = [ev('A', 300), ev('B', 2), ev('C', 1)];

// 共用判据:真实模块 / 恒空实现 / data: URL 变异副本注入同一函数,防文本自证
function debounceVerdict(m) {
  const bad = new Set();
  try {
    const s = m.ALARM_DEBOUNCE_SPEC;
    if (!s || s.windowSec !== 60) bad.add('SPEC_WINDOW');
    if (!s || s.maxRepeat !== 99) bad.add('SPEC_MAX');
    if (!s || JSON.stringify(s.keyFields) !== JSON.stringify(LIT_SPEC.keyFields)) bad.add('SPEC_KEYS');
    if (Object.isFrozen(m.ALARM_DEBOUNCE_SPEC) !== true) bad.add('SPEC_FREEZE');
    if (m.alarmDebounceKeyOf({ sourceId: 'co-sheet' }) !== 'changeover') bad.add('KEY_CO');
    if (m.alarmDebounceKeyOf({ sourceId: 'estop-reset-9' }) !== 'estop_reset') bad.add('KEY_ESTOP');
    const g = m.debounceAlarmRows(CHATTER);
    if (!Array.isArray(g) || g.length !== 1) bad.add('MERGE_GROUPS');
    if (!g || !g[0] || g[0].repeat !== 3) bad.add('MERGE_REPEAT');
    if (!g || !g[0] || !g[0].event || g[0].event.id !== 'A') bad.add('MERGE_REPRESENTATIVE');
    if (!g || !g[0] || JSON.stringify(g[0].ids) !== JSON.stringify(['A', 'B', 'C'])) bad.add('MERGE_IDS');
    const w = m.debounceAlarmRows(WIDE);
    if (!Array.isArray(w) || w.length !== 2) bad.add('MERGE_GAP');
    const lvl = m.debounceAlarmRows([
      ev('A', 3), ev('B', 2, { level: 'warn' }),
    ]);
    if (!Array.isArray(lvl) || lvl.length !== 2) bad.add('MERGE_LEVEL');
    const st = m.debounceAlarmRows([
      ev('A', 3), ev('B', 2, { state: 'resolved' }),
    ]);
    if (!Array.isArray(st) || st.length !== 2) bad.add('MERGE_STATE');
    const r = m.alarmDebounceRowAttrs(g[0]);
    if (!r || r.label !== '×3' || r.dataRepeat !== '3') bad.add('ROW_LABEL');
    if (!r || JSON.stringify(r.ackIds) !== JSON.stringify(['A', 'B', 'C'])) bad.add('ROW_ACKIDS');
    const t = m.alarmDebounceStats(CHATTER);
    if (!t || t.suppressed !== 2 || t.displayed !== 1 || t.maxRepeat !== 3) bad.add('STATS');
  } catch (e) {
    bad.add('THROW:' + (e && e.message ? e.message.slice(0, 40) : 'unknown'));
  }
  return bad;
}

section('① 独立字面量参数对照:规格 / 归一键 / 等级 / 生命周期态 / 规格快照');
{
  eq(JSON.stringify(ALARM_DEBOUNCE_SPEC), JSON.stringify(LIT_SPEC), '① 冻结规格与独立字面量逐位相等', 'BASE');
  ok(Object.isFrozen(ALARM_DEBOUNCE_SPEC), '① ALARM_DEBOUNCE_SPEC 顶层冻结', 'BASE');
  ok(Object.isFrozen(ALARM_DEBOUNCE_SPEC.keyFields), '① keyFields 数组冻结', 'BASE');
  for (const [raw, want] of LIT_KEY) {
    eq(alarmDebounceKeyOf({ sourceId: raw }), want, `① 归一键 ${raw || '空'} → ${want}`, 'BASE');
  }
  for (const [raw, want] of LIT_LEVEL) eq(normalizeDebounceLevel(raw), want, `① 等级归一 ${String(raw)} → ${want}`, 'BASE');
  for (const [raw, want] of LIT_STATE) eq(normalizeDebounceState(raw), want, `① 生命周期归一 ${String(raw)} → ${want}`, 'BASE');
  eq(alarmDebounceGroupKeyOf(ev('A', 1)), 'roller_jam|alarm|active', '① 分组键三字段拼接精确', 'BASE');
  eq(alarmDebounceGroupKeyOf({ sourceId: 'co-sheet', level: 'warn', state: 'resolved' }),
    'changeover|warn|resolved', '① co-* 归一后分组键精确', 'BASE');
  eq(JSON.stringify(alarmDebounceSpec()), JSON.stringify(LIT_SPEC), '① 规格快照与独立字面量相等', 'BASE');
  eq(debounceVerdict({ ALARM_DEBOUNCE_SPEC, alarmDebounceKeyOf, normalizeDebounceLevel,
    normalizeDebounceState, alarmDebounceGroupKeyOf, debounceAlarmRows,
    alarmDebounceRowAttrs, alarmDebounceStats, alarmDebounceSpec }).size, 0,
  '① 真实模块经共用判据零违规', 'BASE');
}

section('② 行为级聚合规则:窗口边界 / 三字段 / 代表事件 / 关闭态换据 / 计数徽标');
{
  const g = debounceAlarmRows(CHATTER);
  eq(g.length, 1, '② 三条同源同态窗口内 → 1 显示行', 'BASE');
  eq(g[0].repeat, 3, '② repeat = 3', 'BASE');
  eq(JSON.stringify(g[0].ids), JSON.stringify(['A', 'B', 'C']), '② ids 时间倒序含全组', 'BASE');
  eq(g[0].event.id, 'A', '② 代表事件 = 组内最新', 'BASE');
  eq(g[0].newestTime, 3, '② newestTime = 3', 'BASE');
  eq(g[0].oldestTime, 1, '② oldestTime = 1', 'BASE');
  ok(Object.isFrozen(g) && Object.isFrozen(g[0]) && Object.isFrozen(g[0].ids), '② 返回结构与 ids 冻结', 'BASE');
  const w = debounceAlarmRows(WIDE);
  eq(w.length, 2, '② 跨窗口(300 vs 2/1) → 2 显示行', 'BASE');
  eq(JSON.stringify(w.map((x) => x.repeat)), JSON.stringify([1, 2]), '② repeat 分布 [1,2]', 'BASE');
  const edgeIn = debounceAlarmRows([ev('A', 62), ev('B', 2)]);
  const edgeOut = debounceAlarmRows([ev('A', 62.1), ev('B', 2)]);
  eq(edgeIn.length, 1, '② Δt = 60 恰在窗口内 → 合并', 'BASE');
  eq(edgeOut.length, 2, '② Δt = 60.1 越窗 → 不合并', 'BASE');
  eq(debounceAlarmRows([ev('A', 3), ev('B', 2, { sourceId: 'estop' })]).length, 2, '② 不同源 → 不合并', 'BASE');
  eq(debounceAlarmRows([ev('A', 3), ev('B', 2, { level: 'warn' })]).length, 2, '② 不同等级 → 不合并', 'BASE');
  eq(debounceAlarmRows([ev('A', 3), ev('B', 2, { state: 'resolved' })]).length, 2, '② 不同生命周期态 → 不合并', 'BASE');
  const shuffled = debounceAlarmRows([ev('C', 1), ev('A', 3), ev('B', 2)]);
  eq(shuffled[0].event.id, 'A', '② 乱序输入仍按时间倒序取代表', 'BASE');
  const off = debounceAlarmRows(CHATTER, { enabled: false });
  eq(off.length, 3, '② 关闭态逐条独立(换据不削弱)', 'BASE');
  eq(off.every((x) => x.repeat === 1), true, '② 关闭态 repeat 全 1', 'BASE');
  eq(JSON.stringify(off.map((x) => x.event.id)), JSON.stringify(['A', 'B', 'C']), '② 关闭态行序与改造前一致', 'BASE');
  const attrs = alarmDebounceRowAttrs(g[0]);
  eq(attrs.label, '×3', '② 计数徽标文本 ×3', 'BASE');
  eq(attrs.dataRepeat, '3', '② data-repeat = 3', 'BASE');
  ok(attrs.title.includes('同源抖振合并 3 次') && attrs.title.includes('状态机仍保留 3 条事件'),
    '② title 含合并次数与状态机口径说明', 'BASE');
  eq(JSON.stringify(attrs.ackIds), JSON.stringify(['A', 'B', 'C']), '② ackIds 覆盖整组', 'BASE');
  eq(alarmDebounceRowAttrs(off[0]).label, '', '② repeat=1 不显示徽标', 'BASE');
  eq(alarmDebounceRowAttrs({ repeat: 1000, ids: [] }).repeat, 99, '② maxRepeat=99 钳制', 'BASE');
  const st = alarmDebounceStats(CHATTER);
  eq(JSON.stringify(st), JSON.stringify({ total: 3, displayed: 1, suppressed: 2, maxRepeat: 3, enabled: true }),
    '② 统计 total/displayed/suppressed/maxRepeat 精确', 'BASE');
  eq(alarmDebounceStats([]).displayed, 0, '② 空输入零显示行', 'BASE');
}

section('③ 恒空实现注入同一 debounceVerdict() 反向自证');
{
  const EMPTY = {
    ALARM_DEBOUNCE_SPEC: {}, alarmDebounceKeyOf: () => '', normalizeDebounceLevel: () => '',
    normalizeDebounceState: () => '', alarmDebounceGroupKeyOf: () => '',
    debounceAlarmRows: () => [], alarmDebounceRowAttrs: () => ({}),
    alarmDebounceStats: () => ({}), alarmDebounceSpec: () => ({}),
  };
  const bad = debounceVerdict(EMPTY);
  ok(bad.size >= 8, `③ 恒空实现产 ≥8 个专属失败(实际 ${bad.size})`, 'SELF_HOLLOW');
  for (const k of ['SPEC_WINDOW', 'KEY_CO', 'MERGE_GROUPS', 'MERGE_REPEAT', 'ROW_LABEL', 'STATS']) {
    ok(bad.has(k), `③ 恒空实现检出专属标签 ${k}`, 'SELF_HOLLOW');
  }
  ok(debounceVerdict({ ...EMPTY, debounceAlarmRows: (xs) => xs.map((x) => ({ repeat: 1, ids: [x.id], event: x })) }).size >= 6,
    '③ 半恒空(逐条独立)仍被检出', 'SELF_HOLLOW');
}

section('④ 五类 data: URL 变异归因互异 + 跨语义层不别名化');
{
  const src = read('src/config/alarm-debounce.js');
  const url = (s) => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
  const VARIANTS = [
    ['V1', 'windowSec: 60,', 'windowSec: 0,', 'SPEC_WINDOW'],
    ['V2', "key.startsWith('co-')", "key.startsWith('zz-')", 'KEY_CO'],
    ['V3', '|${normalizeDebounceState(ev && ev.state)}', "|''", 'MERGE_STATE'],
    ['V4', '|${normalizeDebounceLevel(ev && ev.level)}', "|''", 'MERGE_LEVEL'],
    ['V5', 'b.time - a.time || a.i - b.i', 'a.time - b.time || a.i - b.i', 'MERGE_REPRESENTATIVE'],
  ];
  const seen = new Map();
  for (const [name, from, to, tag] of VARIANTS) {
    ok(src.includes(from), `④ ${name} 变异锚点存在于产品源码`, 'VARIANT');
    let mod;
    try { mod = await import(url(src.replace(from, to))); } catch (e) {
      ok(false, `④ ${name} 变异模块加载失败: ${e.message}`, 'VARIANT');
      continue;
    }
    const bad = [...debounceVerdict(mod)].sort();
    ok(bad.includes(tag), `④ ${name} 产专属标签 ${tag}(实际 ${bad.join(',')})`, 'VARIANT');
    seen.set(name, bad.join('|'));
    ok(bad.length > 0, `④ ${name} 至少 1 项失败`, 'VARIANT');
  }
  const uniq = new Set([...seen.values(), [...debounceVerdict({
    ALARM_DEBOUNCE_SPEC, alarmDebounceKeyOf, normalizeDebounceLevel, normalizeDebounceState,
    alarmDebounceGroupKeyOf, debounceAlarmRows, alarmDebounceRowAttrs, alarmDebounceStats,
    alarmDebounceSpec,
  })].sort().join('|')]);
  eq(uniq.size, VARIANTS.length + 1, '④ 五类变异 + 原件的归因集合两两互异', 'VARIANT');
  // 不别名化:改去抖归一键,处置语义层归一键必须不变(不同语义层独立声明)
  const advice = await import('../src/config/alarm-advice.js');
  const mutated = await import(url(src.replace("key.startsWith('co-')", "key.startsWith('zz-')")));
  eq(mutated.alarmDebounceKeyOf({ sourceId: 'co-sheet' }), 'co-sheet', '④ 变异版去抖键不再归一 co-*', 'VARIANT');
  eq(advice.alarmAdviceKeyOf({ sourceId: 'co-sheet' }), 'changeover', '④ 处置语义层归一键不受影响(不别名化)', 'VARIANT');
  ok(!src.includes("from '../config/alarm-advice.js'") && !src.includes("from '../config/alarm-palette.js'"),
    '④ 去抖事实源零跨层 import', 'VARIANT');
  ok(/^export function alarmDebounceKeyOf/m.test(src) && /^export function alarmAdviceKeyOf/m.test(read('src/config/alarm-advice.js')),
    '④ 两个语义层各自独立声明归一键', 'VARIANT');
}

section('⑤ 产品侧真实消费:去注释 refresh 切片 + 注释伪装 + 恒空切片 6/6 反证');
{
  const ap = read('src/ui/alarm-panel.js');
  const stripped = ap.replace(/^\s*\/\/.*$/gm, '');
  const refresh = stripped.slice(stripped.indexOf('function refresh(snap)'), stripped.indexOf('function setAckHandler'));
  const consumeVerdict = (s) => [
    s.includes('alarmDebounceStats(snap.events)'),
    s.includes('debounceAlarmRows(snap.events)'),
    s.includes('const rep = alarmDebounceRowAttrs(grp);'),
    s.includes("row.setAttribute('data-repeat', rep.dataRepeat)"),
    s.includes('title="${rep.title}"'),
    s.includes('rep.ackIds'),
  ];
  ok(refresh.length > 500, '⑤ refresh 切片有效(防恒空切片假通过)', 'CONSUME');
  ok(stripped.includes("from '../config/alarm-debounce.js'"), '⑤ 面板 import 去抖事实源', 'CONSUME');
  const cv = consumeVerdict(refresh);
  for (let i = 0; i < cv.length; i += 1) ok(cv[i], `⑤ 第 ${i + 1} 处接线成立`, 'CONSUME');
  // ⑧ 首子项「换据不削弱」:四处既有锚点仍逐字保留
  for (const anchor of ['alarmAdviceRowAttrs(e);', 'data-priority="${adv.group}"',
    'data-advice="${adv.advice}"', 'title="${adv.title}"']) {
    ok(refresh.includes(anchor), `⑤ 既有处置建议锚点未失效:${anchor.slice(0, 20)}`, 'CONSUME');
  }
  const camouflaged = refresh.replace('const rep = alarmDebounceRowAttrs(grp);', '/* alarmDebounceRowAttrs(grp) */');
  ok(consumeVerdict(camouflaged)[2] === false, '⑤ 注释伪装被同一判据检出', 'CONSUME');
  const hollow = refresh
    .replace('const stats = alarmDebounceStats(snap.events);', 'const stats = { suppressed: 0, displayed: 0 };')
    .replace('debounceAlarmRows(snap.events)', '(snap.events || [])')
    .replace('const rep = alarmDebounceRowAttrs(grp);', 'const rep = { dataRepeat: "", repeat: 1, label: "", title: "", ackIds: [] };')
    .replace("row.setAttribute('data-repeat', rep.dataRepeat)", "row.setAttribute('data-repeat', '')")
    .replace('title="${rep.title}"', 'title=""')
    .replace('rep.ackIds', '[e.id]');
  ok(consumeVerdict(refresh).every(Boolean) && consumeVerdict(hollow).every((v) => v === false),
    '⑤ 恒空切片注入同一判据 6/6 失败(非文本自证)', 'CONSUME');
  ok(!/var\(--scada-(?:red|red-soft|yellow|text-faint|green-bright)\)/.test(ap.slice(ap.indexOf('.al-rep'), ap.indexOf('@keyframes alarmBlink'))),
    '⑤ 去抖徽标未新增任何等级色值', 'CONSUME');
}

section('⑥ 最小 DOM 垫片行为级:3 条抖振 → 1 行 ×3 + 整组确认 / 跨窗口 → 2 行');
{
  function makeNode(sel) {
    return {
      _sel: sel, textContent: '', id: '', className: '', _html: '', _attrs: {}, _handlers: {}, _nodes: {},
      style: { cssText: '', color: '' }, children: [],
      setAttribute(k, v) { this._attrs[k] = v; },
      getAttribute(k) { return this._attrs[k]; },
      appendChild(c) { this.children.push(c); },
      addEventListener(t, fn) { this._handlers[t] = fn; },
      fire(t) { if (this._handlers[t]) this._handlers[t](); },
      querySelector(s) { return this._find(s); },
      querySelectorAll() { return []; },
      _find(s) {
        if (s === '#albadge' || s === '#allist' || s === '#alallslot' || s === '.al-all' || s === '.al-ack' || s === '.al-loc') {
          if (!this._nodes[s]) this._nodes[s] = makeNode(s);
          return this._nodes[s];
        }
        return null;
      },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; this.children = []; },
    };
  }
  const rootNode = makeNode('#alarmpanel');
  let divCount = 0;
  globalThis.document = {
    createElement: (tag) => (tag === 'div' && divCount++ === 0 ? rootNode : makeNode(tag)),
    body: { appendChild() {} }, head: { appendChild() {} },
  };
  let panel;
  try {
    const mod = await import('../src/ui/alarm-panel.js');
    panel = mod.createAlarmPanel();
  } catch (e) {
    ok(false, `⑥ 产品模块经垫片加载失败: ${e.message}`, 'DOM');
  }
  if (panel) {
    const acked = [];
    panel.setAckHandler((id) => acked.push(id));
    const listNode = rootNode._find('#allist');
    const snapOf = (events) => ({ total: events.length, active: events.length, acked: 0, simT: 10, events });
    panel.refresh(snapOf(CHATTER));
    const rows = listNode.children;
    eq(rows.length, 1, '⑥ 三条同源抖振渲染为 1 行', 'DOM');
    eq(rows[0]._attrs['data-repeat'], '3', '⑥ 行 data-repeat = 3', 'DOM');
    ok(rows[0].innerHTML.includes('×3') && rows[0].innerHTML.includes('同源抖振合并 3 次'),
      '⑥ 行内 ×3 徽标与中文合并说明真实渲染', 'DOM');
    eq(rootNode._attrs['data-debounced'], '2', '⑥ root data-debounced = 2', 'DOM');
    eq(rootNode._attrs['data-displayed'], '1', '⑥ root data-displayed = 1', 'DOM');
    ok(rows[0].innerHTML.includes('data-priority="P1"'), '⑥ ⑧ 首子项优先级徽标仍在', 'DOM');
    rows[0]._find('.al-ack').fire('click');
    eq(JSON.stringify(acked), JSON.stringify(['A', 'B', 'C']), '⑥ 一次确认覆盖整组 3 个 id', 'DOM');
    panel.refresh(snapOf(WIDE));
    const wide = listNode.children;
    eq(wide.length, 2, '⑥ 跨窗口渲染 2 行', 'DOM');
    eq(JSON.stringify(wide.map((r) => r._attrs['data-repeat'])), JSON.stringify(['1', '2']),
      '⑥ 跨窗口 data-repeat 分布 [1,2]', 'DOM');
    const mixed = [
      ev('D', 10, { sourceId: 'furnaceOver' }), ev('E', 9, { sourceId: 'glueTemp', level: 'warn', state: 'acked' }),
      ev('F', 8, { sourceId: 'co-sheet', level: 'warn', state: 'resolved' }),
    ];
    panel.refresh(snapOf(mixed));
    eq(listNode.children.length, 3, '⑥ 三条不同源仍渲染 3 行(首子项换据不削弱)', 'DOM');
    eq(JSON.stringify(listNode.children.map((r) => r.innerHTML.includes('data-priority="'))),
      JSON.stringify([true, true, true]), '⑥ 三行均保留处置建议分组徽标', 'DOM');
  }
  delete globalThis.document;
}

section('⑦ 文档防漂移四件套:§27 按列精确取值 + 设计文档 5u + BACKLOG/PROGRESS + 简报/备份(回填前失败)');
{
  const params = read('docs/authenticity-params.md');
  // 与 params 既有 §20~§26 保持同一标题层级(### NN.),按标题锚点定位而非固定偏移
  const s27 = params.indexOf('### 27. 告警去抖');
  // 2026-11-15 20:49 轮订正(换据不削弱):旧写法 slice(s27) 把 §27 起点一直切到
  // 文件末尾,后续新增章节(§28 告警分组重排)的十行表格会被一并计入致 20/10 假失败,
  // 与 18:13 轮「当前指针字面量锚点随标签演进失效」同构。按「下一节同级标题」截断,
  // 判据形态不变(仍取 §27 十行按列精确取值),并补切片有效性断言防恒空切片假通过。
  const s27End = s27 >= 0 ? params.indexOf('\n### ', s27 + 1) : -1;
  const sec27 = s27 >= 0 ? params.slice(s27, s27End > s27 ? s27End : undefined) : '';
  ok(s27 > 0, '⑦ params §27 章节标题存在', 'DOC_S27');
  ok(s27End > s27 && sec27.startsWith('### 27. 告警去抖') && !sec27.includes('### 28.'),
    '⑦ §27 章节切片按下一节标题截断且有效(防后续章节污染)', 'DOC_S27');
  const rows27 = sec27.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*-+/.test(l) && !/^\|\s*参数/.test(l));
  eq(rows27.length, 10, '⑦ §27 参数对照表恰 10 行(结构化解析)', 'DOC_S27');
  const cells = (r) => r.split('|').slice(1, -1).map((c) => c.trim());
  ok(rows27.length === 10 && rows27.every((r) => cells(r).length === 5), '⑦ §27 每行恰五列', 'DOC_S27');
  const rowVerdict = (row, i) => {
    const c = cells(row);
    return c.length === 5 && c[2] === LIT_S27_MODEL[i] && c[3] === '0' && c[4] === '符合' &&
      !c[2].includes('待补') && c[1].includes(LIT_S27_SOURCE[i]);
  };
  if (rows27.length === 10) {
    for (let i = 0; i < 10; i += 1) {
      ok(rowVerdict(rows27[i], i), `⑦ §27 第 ${i + 1} 行共用 rowVerdict 全列通过`, 'DOC_S27');
    }
    // 三行内存变异 3/3:模型取值 / 偏差 / 判定 任一篡改须被同一 rowVerdict 检出
    for (const [i, from, to] of [[0, LIT_S27_MODEL[0], '65 仿真秒'], [3, '0', '3'], [6, '符合', '偏离']]) {
      const mutated = rows27[i].replace(from, to);
      ok(!rowVerdict(mutated, i), `⑦ §27 第 ${i + 1} 行内存变异被同一 rowVerdict 检出`, 'DOC_S27');
    }
  }
  ok(sec27.length > 1200, '⑦ §27 章节长度下界 >1200 B', 'DOC_S27');
  const design = read('docs/cockpit-interaction-redesign.md');
  const line5u = design.split('\n').find((l) => l.startsWith('| 5u |'));
  ok(!!line5u && line5u.includes('告警去抖') && line5u.includes('同源抖振聚合'),
    '⑦ 设计文档 5u 行含本轮交付锚点', 'DOC_DESIGN');
  const line6 = design.split('\n').find((l) => l.startsWith('| 6 |'));
  ok(!!line6 && line6.includes('⑧ 去抖已落地'), '⑦ 设计文档第 6 行按真实进度回填', 'DOC_DESIGN');
  const backlog = read('BACKLOG.md');
  ok(backlog.includes('2026-11-15 18:13') && backlog.includes('告警去抖'),
    '⑦ BACKLOG 本轮完成记录落盘', 'DOC_BACKLOG');
  // 2026-11-27 换据(⑨-3 轮,不削弱):PROGRESS 越 64KB 后历史指针行已迁入
  //   docs/progress-archive.md(原文不改写、零丢失);取证源扩为「主文件 ∪ 归档」,
  //   判据语义不变(本轮记录仍须逐字存在)。
  ok((read('PROGRESS.md') + '\n' + read('docs/progress-archive.md')).includes('2026-11-15 18:13'), '⑦ PROGRESS 本轮记录落盘', 'DOC_PROGRESS');
  const brief = 'docs/2026-11-15-1813-PDCA-P2-8告警去抖同源抖振聚合显示简报.md';
  ok(fs.existsSync(path.join(ROOT, brief)) && fs.statSync(path.join(ROOT, brief)).size > 4000,
    '⑦ 本轮简报落盘且 >4000 B', 'DOC_BRIEF');
  ok(fs.existsSync(path.join(ROOT, BAK, 'MANIFEST.md')) && read(BAK + 'MANIFEST.md').includes('17 份'),
    '⑦ 备份 MANIFEST 落盘且如实披露范围', 'DOC_BACKUP');
}

section('⑧ 零回归边界:状态机语义核 / 零快捷键 / mesh 0 / 语义层独立');
{
  // ⑧ 关闭态换据(2026-11-16 00:02 轮):产生侧 on/off-delay 计时器按 BACKLOG
  // 20:49 记录 ⑨ 的「跨模块边界取证 + 守卫换据方案」落地,须改 src/data/alarm.js;
  // 旧「整文件逐字节一致」判据不再适用。改为语义核逐字节 + 关闭态行为等价
  // (scripts/test-alarm-delay.mjs ⑥ 段以改前 oracle 240 帧逐帧比对)+
  // 启用态另立判据,其余逐字节边界(main.js / 设备面板 / 语义层)一条不删。
  const oracleSrc = read(BAK + 'alarm.js');
  const nowAlarm = read('src/data/alarm.js');
  const srcBlock = oracleSrc.slice(oracleSrc.indexOf('export const ALARM_SOURCES = ['), oracleSrc.indexOf('// ---------- 报警中心'));
  const tail = oracleSrc.slice(oracleSrc.indexOf('  _resolve(ev) {'), oracleSrc.lastIndexOf('}\n'));
  const loop = oracleSrc.slice(oracleSrc.indexOf('    // ① 规则触发/恢复'), oracleSrc.indexOf('    // ② 演示模拟注入'));
  ok(srcBlock.length > 1500 && nowAlarm.includes(srcBlock), '⑧ ALARM_SOURCES 定义块逐字节未改', 'ZERO_REGRESSION');
  ok(tail.length > 2000 && nowAlarm.includes(tail), '⑧ 公开 API 语义核(_resolve→activeCount)逐字节未改', 'ZERO_REGRESSION');
  ok(loop.length > 300 && nowAlarm.includes(loop), '⑧ 历史规则触发/恢复循环逐字保留于关闭态分支', 'ZERO_REGRESSION');
  const resetOld = oracleSrc.slice(oracleSrc.indexOf('  reset() {'), oracleSrc.indexOf('  // 每帧推进'));
  const resetNew = nowAlarm.slice(nowAlarm.indexOf('  reset() {'), nowAlarm.indexOf('  // 每帧推进'));
  const delayLine = '    this._delayState = createAlarmDelayState(); // ⑧ 产生侧 on/off-delay 计时台账(随时钟重置整体清零)\n';
  ok(resetNew.replace(delayLine, '') === resetOld, '⑧ reset() 仅新增一行台账初始化,其余逐字节未改', 'ZERO_REGRESSION');
  ok(nowAlarm.includes("from '../config/alarm-delay.js'") && nowAlarm.includes('if (!delayCfg || !delayCfg.enabled)'),
    '⑧ 新增事实源接线与关闭态分支真实存在', 'ZERO_REGRESSION');
  const pairs = [
    ['src/config/alarm-palette.js', 'alarm-palette.js'],
    ['src/config/alarm-advice.js', 'alarm-advice.js'],
    ['src/main.js', 'main.js'],
    ['src/ui/device-panel.js', 'device-panel.js'],
  ];
  for (const [now, old] of pairs) {
    // 2026-11-25 轮换据（不削弱）：main.js 因 ⑨ UI 绑定新增三处标记接线，
    // 判据由「整文件逐字节」换为「剥离 ⑨ 标记块后逐字节相等」，oracle 仍是改前备份；
    // 另加两条反向自证（漏剥挂载块 → 长度变大 / 区外污染 → 比对失败）。
    const nowBuf = fs.readFileSync(path.join(ROOT, now));
    const oldBuf = fs.readFileSync(path.join(ROOT, BAK, old));
    const isMain = now === 'src/main.js';
    const same = isMain
      ? Buffer.compare(Buffer.from(stripUiBinding(nowBuf.toString('utf8')), 'utf8'), oldBuf) === 0
      : Buffer.compare(nowBuf, oldBuf) === 0;
    ok(same, `⑧ ${now} 与改前备份逐字节一致${isMain ? ' · 剥离 ⑨ UI 绑定块后' : ''}`, 'ZERO_REGRESSION');
    if (isMain) {
      const src = nowBuf.toString('utf8');
      const mk = uiBindingMarkerCounts(src);
      ok(mk.imp === 1 && mk.render === 1 && mk.begin === 1 && mk.end === 1 && mk.fimp === 1 && mk.focus === 1,
        '⑧ main.js ⑨ 标记各恰好一次（换据前提成立）', 'ZERO_REGRESSION');
      ok(stripUiBinding(src, { skip: 'block' }).length > oldBuf.toString('utf8').length,
        '⑧ 换据反向自证：漏剥挂载块 → 长度变大', 'ZERO_REGRESSION');
    }
  }
  const src = read('src/config/alarm-debounce.js');
  // 注释里出现「零 THREE / 零 DOM」等说明文字,判据只作用于去注释后的代码区,
  // 避免把说明文字误判为副作用(守卫自身缺陷,首跑已暴露并当轮修正)。
  const code = src.replace(/^\s*\/\/.*$/gm, '');
  ok(!/\bnew THREE\.|\bdocument\.|\bwindow\.|from ['"]three['"]/.test(code),
    '⑧ 去抖事实源零 THREE / 零 DOM(去注释代码区)', 'ZERO_REGRESSION');
  const ap = read('src/ui/alarm-panel.js');
  ok(ap.includes("from '../config/alarm-advice.js'") && ap.includes("from '../config/alarm-palette.js'"),
    '⑧ 既有两层事实源接线保留', 'ZERO_REGRESSION');
  ok(!/addEventListener\('keydown'|KEYHINTS/.test(ap), '⑧ 面板零新增快捷键', 'ZERO_REGRESSION');
  ok(!/new THREE\.|new Mesh|InstancedMesh/.test(ap + src), '⑧ 零新增几何 / mesh 0', 'ZERO_REGRESSION');
}

console.log(`\n通过 ${pass} / 失败 ${fails.length}`);
if (fails.length) {
  for (const f of fails) console.log(`  ✗ ${f}`);
  console.log('归因分布: ' + [...labels.entries()].map(([k, v]) => `${k}=${v}`).join(' / '));
  process.exitCode = 1;
} else {
  console.log('退出码 0:P2 ⑧ 告警去抖守卫全绿');
}
