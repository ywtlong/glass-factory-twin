// P2 ⑧ 第三子项「按优先级分组重排 + 同组折叠」M5 守卫(2026-11-15 20:49 轮)
// 八段:独立字面量 / 行为级 / 恒空反证 / 变异归因 / 去注释消费 / DOM 行为级 /
//       文档四件套 / 零回归边界。退出码即权威。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BAK = 'scripts/_attic/_bak-pdca-20261115-2049/';
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let pass = 0; const fails = []; const labels = new Map();
const ok = (c, msg, label = 'BASE') => {
  if (c) pass += 1;
  else { fails.push(msg); labels.set(label, (labels.get(label) || 0) + 1); }
};
const eq = (a, b, msg, label = 'BASE') => ok(Object.is(a, b), `${msg}(实得 ${JSON.stringify(a)})`, label);
const section = (t) => console.log(`\n--- ${t} ---`);

const M = await import('../src/config/alarm-grouping.js');
const {
  ALARM_GROUPING_SPEC, ALARM_GROUP_RANK, normalizeGroupKey, alarmGroupRankOf,
  expandAlarmGroup, groupAlarmRows, alarmGroupSummaryAttrs, alarmGroupingStats,
  alarmGroupingSpec,
} = M;

// ---------- 独立字面量(不从产品模块求值后自比) ----------
const LIT_SPEC = { order: ['P1', 'P2', 'P3'], maxRows: 6, collapseAfter: 3, enabled: true, summaryPrefix: '其余' };
const LIT_RANK = { P1: 1, P2: 2, P3: 3 };
const LIT_S28_MODEL = [
  'P1 → P2 → P3', '6 行', 'floor(6/2) = 3 行', '非法值一律回退 P3',
  '同 rank 保持输入序', '中文「其余 N 条」+ 可点击展开', 'title 明载状态机仍保留事件',
  'enabled=false 不排序不折叠', 'src/data/alarm.js 逐字节未改', '不 import 任何色板/其它语义层',
];
const LIT_S28_SOURCE = [
  'ISA-101', 'cfg.listMax', '可见行数的一半', 'ALARM_PRIORITY_GROUPS', '时间倒序',
  'GB/T 25000.51', '状态机事件数不变', '换据不削弱', 'src/data/alarm.js', '§16.5',
];

// 构造显示行:group 由调用方注入(事实源不 import 处置语义层)
const row = (id, group, t, extra = {}) => Object.freeze({
  key: `${id}|warn|active`, event: { id, time: t, sourceId: id, level: 'warn', state: 'active' },
  repeat: 1, ids: [id], newestTime: t, oldestTime: t, group, ...extra,
});

section('① 独立字面量参数对照:规格 / 权重 / 冻结 / 代码区零跨层');
{
  eq(JSON.stringify(ALARM_GROUPING_SPEC.order), JSON.stringify(LIT_SPEC.order), '① order 逐位相等', 'LIT');
  eq(ALARM_GROUPING_SPEC.maxRows, LIT_SPEC.maxRows, '① maxRows = 6', 'LIT');
  eq(ALARM_GROUPING_SPEC.collapseAfter, LIT_SPEC.collapseAfter, '① collapseAfter = 3', 'LIT');
  eq(ALARM_GROUPING_SPEC.enabled, LIT_SPEC.enabled, '① enabled = true', 'LIT');
  eq(ALARM_GROUPING_SPEC.summaryPrefix, LIT_SPEC.summaryPrefix, '① 摘要前缀 = 其余', 'LIT');
  eq(JSON.stringify(ALARM_GROUP_RANK), JSON.stringify(LIT_RANK), '① 排序权重逐位相等', 'LIT');
  ok(Object.isFrozen(ALARM_GROUPING_SPEC), '① 规格顶层冻结', 'LIT');
  ok(Object.isFrozen(ALARM_GROUPING_SPEC.order), '① order 数组冻结', 'LIT');
  ok(Object.isFrozen(ALARM_GROUP_RANK), '① 权重表冻结', 'LIT');
  const sp = alarmGroupingSpec();
  eq(sp.derivedCollapseAfter, sp.collapseAfter, '① 折叠阈值由 maxRows/2 派生(规格非悬空)', 'LIT');
  eq(JSON.stringify(sp.order), JSON.stringify(LIT_SPEC.order), '① 规格快照 order 逐位相等', 'LIT');
  eq(JSON.stringify(sp.rankKeys), JSON.stringify(['P1', 'P2', 'P3']), '① 快照 rankKeys 键序', 'LIT');
  const src = read('src/config/alarm-grouping.js');
  ok(!/^\s*import\s/m.test(src), '① 事实源零 import(独立语义层)', 'LIT');
  const code = src.replace(/^\s*\/\/.*$/gm, '');
  // M2 收口补强(红队 P2-10):旧判据只查「行首静态 import」,漏检动态 import() /
  // require() / re-export / 行内 import。作用于去注释代码区,形态不变、检出力不降。
  ok(!/\bimport\s*\(|\brequire\s*\(|(?:^|\n)\s*import\s|^\s*export\s[^\n]*\sfrom\s/m.test(code),
    '① 去注释代码区零静态/动态 import · require · re-export(判据补强)', 'LIT');
  ok(!/\bnew THREE\.|\bdocument\.|\bwindow\.|from ['"]three['"]/.test(code),
    '① 代码区零 THREE / 零 DOM(去注释)', 'LIT');
  ok(!/from ['"].*palette|from ['"].*alarm-advice|from ['"].*alarm-debounce/.test(code),
    '① 不 import 任何色板或其它告警语义层', 'LIT');
}

section('② 行为级:重排 / 折叠边界 / 展开 / 关闭态 / 摘要 / 统计');
{
  for (const [g, want] of [['P1', 'P1'], ['P2', 'P2'], ['P3', 'P3'], ['bogus', 'P3'], ['', 'P3'], [null, 'P3'], [undefined, 'P3']]) {
    eq(normalizeGroupKey(g), want, `② 归一 ${String(g)} → ${want}`, 'BEHAVIOR');
  }
  eq(alarmGroupRankOf('P1'), 1, '② P1 rank = 1', 'BEHAVIOR');
  eq(alarmGroupRankOf('P2'), 2, '② P2 rank = 2', 'BEHAVIOR');
  eq(alarmGroupRankOf('P3'), 3, '② P3 rank = 3', 'BEHAVIOR');
  const s0 = new Set(['P1']);
  const s1 = expandAlarmGroup(s0, 'P2');
  ok(s1 instanceof Set && s1.has('P1') && s1.has('P2') && !s0.has('P2'),
    '② 展开态纯函数返回新 Set 且不污染入参', 'BEHAVIOR');
  eq(expandAlarmGroup(s0, 'bogus').has('P3'), true, '② 展开键非法值归一 P3', 'BEHAVIOR');

  // 乱序输入:时间倒序但分组 P3→P2→P1,重排后须 P1→P2→P3
  const mixed = [row('c1', 'P3', 10), row('b1', 'P2', 9), row('a1', 'P1', 8)];
  const ordered = groupAlarmRows(mixed);
  eq(JSON.stringify(ordered.map((x) => x.group)), JSON.stringify(['P1', 'P2', 'P3']),
    '② 按 rank 升序重排(P1 置顶)', 'BEHAVIOR');
  ok(ordered.every((x) => x.kind === 'row'), '② 三行均未折叠', 'BEHAVIOR');
  // 同 rank 稳定:组内保持输入序(= 时间倒序)
  const stable = groupAlarmRows([
    row('p3a', 'P3', 10), row('p1new', 'P1', 9), row('p1old', 'P1', 8), row('p2', 'P2', 7),
  ]);
  eq(JSON.stringify(stable.filter((x) => x.kind === 'row').map((x) => x.row.ids[0])),
    JSON.stringify(['p1new', 'p1old', 'p2', 'p3a']),
    '② 同 rank 保持输入相对次序(稳定排序)', 'BEHAVIOR');

  // 折叠边界:恰好 3 行不折叠 / 4 行折叠 1 / 5 行折叠 2
  const g3 = groupAlarmRows([row('a', 'P2', 6), row('b', 'P2', 5), row('c', 'P2', 4)]);
  eq(g3.length, 3, '② 恰好 3 行不折叠', 'BEHAVIOR');
  ok(g3.every((x) => x.kind === 'row'), '② 恰好 3 行无摘要', 'BEHAVIOR');
  const g4 = groupAlarmRows([
    row('a', 'P2', 7), row('b', 'P2', 6), row('c', 'P2', 5), row('d', 'P2', 4),
  ]);
  eq(g4.length, 4, '② 4 行 → 3 行 + 1 摘要', 'BEHAVIOR');
  eq(g4.filter((x) => x.kind === 'row').length, 3, '② 保留前 3 行', 'BEHAVIOR');
  const sm4 = g4.find((x) => x.kind === 'summary');
  eq(sm4.hiddenCount, 1, '② 摘要折叠 1 行', 'BEHAVIOR');
  eq(JSON.stringify(sm4.ackIds), JSON.stringify(['d']), '② 摘要 ackIds 覆盖被折叠事件', 'BEHAVIOR');
  eq(sm4.group, 'P2', '② 摘要保留分组键', 'BEHAVIOR');
  eq(sm4.rank, 2, '② 摘要保留排序权重', 'BEHAVIOR');
  const g5 = groupAlarmRows([
    row('a', 'P2', 8), row('b', 'P2', 7), row('c', 'P2', 6), row('d', 'P2', 5), row('e', 'P2', 4),
  ]);
  eq(g5.find((x) => x.kind === 'summary').hiddenCount, 2, '② 5 行折叠 2 行', 'BEHAVIOR');
  eq(JSON.stringify(g5.find((x) => x.kind === 'summary').ackIds), JSON.stringify(['d', 'e']),
    '② 多条折叠 ackIds 按输入序覆盖', 'BEHAVIOR');

  const smAttrs = alarmGroupSummaryAttrs(sm4);
  eq(smAttrs.label, '其余 1 条', '② 摘要中文标签', 'BEHAVIOR');
  eq(smAttrs.dataGroup, 'P2', '② 摘要 data-group', 'BEHAVIOR');
  eq(smAttrs.dataCollapsed, '1', '② 摘要 data-collapsed', 'BEHAVIOR');
  ok(smAttrs.title.includes('状态机仍保留') && smAttrs.title.includes('点击展开'),
    '② 摘要 title 明载状态机口径与展开动作', 'BEHAVIOR');
  ok(Object.isFrozen(smAttrs), '② 摘要属性冻结', 'BEHAVIOR');

  // 展开态与关闭态(换据不削弱:保 5t / 5u 两轮历史结论)
  const input5 = [row('a', 'P2', 8), row('b', 'P2', 7), row('c', 'P2', 6), row('d', 'P2', 5), row('e', 'P2', 4)];
  const expanded = groupAlarmRows(input5, { expanded: new Set(['P2']) });
  eq(expanded.length, 5, '② 展开态 5 行全显', 'BEHAVIOR');
  ok(expanded.every((x) => x.kind === 'row'), '② 展开态无摘要行', 'BEHAVIOR');
  const off = groupAlarmRows(mixed, { enabled: false });
  eq(JSON.stringify(off.map((x) => x.group)), JSON.stringify(['P3', 'P2', 'P1']),
    '② 关闭态保持原序不重排', 'BEHAVIOR');
  ok(off.every((x) => x.kind === 'row'), '② 关闭态不折叠', 'BEHAVIOR');
  const off5 = groupAlarmRows(input5, { enabled: false });
  eq(off5.length, 5, '② 关闭态 5 行全显(换据不削弱)', 'BEHAVIOR');

  const st = alarmGroupingStats(input5);
  eq(st.total, 5, '② 统计 total', 'BEHAVIOR');
  eq(st.displayed, 4, '② 统计 displayed(3 行 + 1 摘要)', 'BEHAVIOR');
  eq(st.collapsed, 2, '② 统计 collapsed', 'BEHAVIOR');
  eq(st.groupCount, 1, '② 统计 groupCount', 'BEHAVIOR');
  eq(st.byGroup.P2, 5, '② 统计 byGroup', 'BEHAVIOR');
  eq(st.maxRows, 6, '② 统计 maxRows(规格真实消费)', 'BEHAVIOR');
  eq(alarmGroupingStats([]).displayed, 0, '② 空输入零显示行', 'BEHAVIOR');
  ok(Object.isFrozen(st) && Object.isFrozen(st.byGroup), '② 统计与分布冻结', 'BEHAVIOR');
  // M2 收口补强(红队 P2-8):输入行数 > maxRows 的边界此前零覆盖。此处**如实登记设计口径** ——
  // 截断由上游 AlarmCenter.snapshot() 的 cfg.listMax || 6 负责,事实源只按折叠规则收敛,
  // 不改产品源码、不改变产品路径行为;守卫新增可证伪断言把该口径固化为契约。
  const big = groupAlarmRows(Array.from({ length: 10 }, (_, k) => row('big' + k, 'P2', 10 - k)));
  eq(big.length, 4, '② 输入 10 行(>maxRows)按折叠规则收敛为 4 行(非截断)', 'BEHAVIOR');
  eq(big.find((x) => x.kind === 'summary').hiddenCount, 7, '② 10 行同组折叠 7 行', 'BEHAVIOR');
  eq(big.find((x) => x.kind === 'summary').ackIds.length, 7,
    '② 大输入摘要 ackIds 仍覆盖全部被折叠事件', 'BEHAVIOR');
  // M2 收口补强(红队 P2-9):自定义 collapseAfter 生效后,摘要 title 的阈值文案仍固定取
  // 冻结规格常量 3,二者不一致属**已登记、未修复**的边界(产品路径只传默认阈值,
  // src/ui/alarm-panel.js 消费 groupAlarmRows 时不传 opts.collapseAfter,无用户可见影响)。
  // 本轮不改产品源码、不制造 dist 变化,而是把「opts 真实生效」与「title 固定口径」
  // 两个事实同时钉死:未来修复该边界时须按「换据不削弱」同步换据,不得悄悄漂移。
  const custom = groupAlarmRows(input5.slice(0, 4), { collapseAfter: 1 });
  const csm = custom.find((x) => x.kind === 'summary');
  eq(csm.hiddenCount, 3, '② 自定义阈值 collapseAfter=1 时折叠 3 行(opts 真实生效)', 'BEHAVIOR');
  ok(alarmGroupSummaryAttrs(csm).title.includes('同组超过 3 行'),
    '② 自定义阈值下 title 仍取冻结规格常量 3(P2-9 已登记未修复边界,防悄悄漂移)', 'BEHAVIOR');
}

// ---------- 共用判据(恒空 / 变异注入均复用,防「判据换据」) ----------
const groupingVerdict = (mod) => {
  const f = new Set();
  const add = (t) => f.add(t);
  try {
    const sp = mod.ALARM_GROUPING_SPEC;
    if (JSON.stringify(sp.order) !== JSON.stringify(LIT_SPEC.order)) add('SPEC_ORDER');
    if (sp.maxRows !== 6) add('SPEC_MAXROWS');
    if (sp.collapseAfter !== 3) add('SPEC_COLLAPSE');
    if (!Object.isFrozen(sp) || !Object.isFrozen(sp.order)) add('SPEC_FREEZE');
  } catch { add('SPEC_FREEZE'); }
  try {
    if (mod.normalizeGroupKey('P1') !== 'P1' || mod.normalizeGroupKey('bogus') !== 'P3') add('NORMALIZE');
    if (mod.alarmGroupRankOf('P1') !== 1 || mod.alarmGroupRankOf('P3') !== 3) add('NORMALIZE');
  } catch { add('NORMALIZE'); }
  try {
    const input = [row('c', 'P3', 10), row('b', 'P2', 9), row('a', 'P1', 8)];
    const out = mod.groupAlarmRows(input);
    if (out.length !== 3 || JSON.stringify(out.map((x) => x.group)) !== JSON.stringify(['P1', 'P2', 'P3'])) add('SORT');
  } catch { add('SORT'); }
  // 独立锁定「升序方向」:显式传大折叠阈值排除折叠类变异的干扰。
  try {
    const asc = mod.groupAlarmRows(
      [row('x', 'P1', 3), row('y', 'P2', 2), row('z', 'P3', 1)],
      { collapseAfter: 999 },
    );
    if (JSON.stringify(asc.map((x) => x.group)) !== JSON.stringify(['P1', 'P2', 'P3'])) add('ORDER_ASC');
  } catch { add('ORDER_ASC'); }
  // 独立锁定「同 rank 保持输入序」(② 段稳定排序判据的共用注入版):
  // 反转排序比较器(V5)同时破坏组内次序,由此产专属标签。
  try {
    const tie = mod.groupAlarmRows(
      [row('n1', 'P1', 9), row('n2', 'P1', 8), row('n3', 'P1', 7)],
      { collapseAfter: 999 },
    );
    const ids = tie.map((x) => x.row && x.row.ids && x.row.ids[0]);
    if (JSON.stringify(ids) !== JSON.stringify(['n1', 'n2', 'n3'])) add('STABLE_TIE');
  } catch { add('STABLE_TIE'); }
  try {
    const input = [row('a', 'P2', 7), row('b', 'P2', 6), row('c', 'P2', 5), row('d', 'P2', 4)];
    const out = mod.groupAlarmRows(input);
    if (out.length !== 4 || out.filter((x) => x.kind === 'row').length !== 3) add('COLLAPSE');
    const sm = out.find((x) => x.kind === 'summary');
    if (!sm || sm.hiddenCount !== 1 || JSON.stringify(sm.ackIds) !== JSON.stringify(['d'])) add('COLLAPSE');
  } catch { add('COLLAPSE'); }
  try {
    const sm = mod.alarmGroupSummaryAttrs({ hiddenCount: 2, group: 'P2' });
    if (sm.label !== '其余 2 条' || sm.dataCollapsed !== '2' || !sm.title.includes('状态机仍保留')) add('SUMMARY');
  } catch { add('SUMMARY'); }
  try {
    const st = mod.alarmGroupingStats([row('a', 'P2', 7), row('b', 'P2', 6), row('c', 'P2', 5), row('d', 'P2', 4)]);
    if (st.collapsed !== 1 || st.maxRows !== 6 || st.byGroup.P2 !== 4) add('STATS');
    const s = mod.alarmGroupingSpec();
    if (s.derivedCollapseAfter !== 3 || s.order[0] !== 'P1') add('STATS');
  } catch { add('STATS'); }
  try {
    const s0 = new Set(['P1']);
    const s1 = mod.expandAlarmGroup(s0, 'P2');
    if (!(s1 instanceof Set) || !s1.has('P1') || !s1.has('P2') || s0.has('P2')) add('EXPAND');
  } catch { add('EXPAND'); }
  return f;
};

section('③ 恒空实现注入同一 groupingVerdict 须产 ≥8 项专属失败');
{
  const EMPTY = {
    ALARM_GROUPING_SPEC: { order: ['P1', 'P2', 'P3'], maxRows: 6, collapseAfter: 3, enabled: false },
    ALARM_GROUP_RANK: { P1: 1, P2: 2, P3: 3 },
    normalizeGroupKey: () => 'P3', alarmGroupRankOf: () => 3,
    expandAlarmGroup: () => new Set(), groupAlarmRows: () => [],
    alarmGroupSummaryAttrs: () => ({}), alarmGroupingStats: () => ({}), alarmGroupingSpec: () => ({}),
  };
  const pristine = groupingVerdict(M);
  eq(pristine.size, 0, '③ 未变异原件经同一判据零违规', 'EMPTY');
  const hollow = groupingVerdict(EMPTY);
  ok(hollow.size >= 8, `③ 恒空实现产 ${hollow.size} 项专属失败(≥8)`, 'EMPTY');
  ok(['SPEC_FREEZE', 'NORMALIZE', 'SORT', 'ORDER_ASC', 'STABLE_TIE', 'COLLAPSE', 'SUMMARY', 'STATS', 'EXPAND']
    .every((t) => hollow.has(t)), '③ 九类主体标签全部被恒空实现触发', 'EMPTY');
}

section('④ 五类 data: URL 变异归因集合两两互异 + 不别名化变异验证');
{
  const src = read('src/config/alarm-grouping.js');
  const VARIANTS = [
    { label: 'V1_ORDER', from: "Object.freeze(['P1', 'P2', 'P3'])", to: "Object.freeze(['P3', 'P2', 'P1'])" },
    { label: 'V2_COLLAPSE', from: 'collapseAfter: 3,', to: 'collapseAfter: 0,' },
    { label: 'V3_FREEZE', from: 'Object.freeze(', to: '(' },
    { label: 'V4_NORMALIZE', from: "return group === 'P1' || group === 'P2' || group === 'P3' ? group : 'P3';", to: "return 'P3';" },
    { label: 'V5_SORT', from: 'a.rank - b.rank || a.i - b.i', to: 'b.rank - a.rank || b.i - a.i' },
  ];
  const all = [];
  for (const v of VARIANTS) {
    ok(src.includes(v.from), `④ 变异锚点存在 ${v.label}`, 'VARIANT');
    const mutated = src.replace(v.from, v.to);
    ok(mutated !== src, `④ 变异确已改写源码 ${v.label}`, 'VARIANT');
    let mod = null;
    try {
      mod = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(mutated)}`);
    } catch (e) {
      ok(false, `④ 变异模块加载失败 ${v.label}: ${e.message}`, 'VARIANT');
    }
    if (mod) {
      const f = groupingVerdict(mod);
      ok(f.size >= 1, `④ ${v.label} 至少检出 1 项缺陷`, 'VARIANT');
      all.push({ label: v.label, key: [...f].sort().join('|') });
    }
  }
  ok(all.length === VARIANTS.length, '④ 五类变异均产归因集合', 'VARIANT');
  ok(new Set(all.map((x) => x.key)).size === all.length, '④ 归因集合两两互异(非同一标签陪跑)', 'VARIANT');
  for (const a of all) {
    const tags = a.key.split('|');
    const exclusive = tags.some((t) => all.every((b) => b.label === a.label || !b.key.split('|').includes(t)));
    ok(exclusive, `④ ${a.label} 含专属标签(不与他类共享全部归因)`, 'VARIANT');
  }
  // 不别名化:改本层权重表,处置语义层 ALARM_PRIORITY_GROUPS 须逐字节不变
  const adviceSrc = read('src/config/alarm-advice.js');
  const before = adviceSrc;
  const noAlias = src.replace('P1: 1, P2: 2, P3: 3', 'P1: 9, P2: 8, P3: 7');
  ok(noAlias !== src, '④ 权重变异确已改写本层', 'VARIANT');
  ok(read('src/config/alarm-advice.js') === before,
    '④ 改本层权重而处置语义层文件不变(不别名化)', 'VARIANT');
  const adviceMod = await import('../src/config/alarm-advice.js');
  eq(adviceMod.ALARM_PRIORITY_GROUPS.P1.rank, 1,
    '④ 处置语义层 P1.rank 仍为 1(独立声明互不影响)', 'VARIANT');
  ok(/^export const ALARM_GROUP_RANK/m.test(src) &&
    /^export const ALARM_PRIORITY_GROUPS/m.test(adviceSrc),
    '④ 两层各自独立声明权重 / 分组词表', 'VARIANT');
}

section('⑤ 产品侧真实消费:去注释 refresh 切片 + 注释伪装 + 恒空切片 6/6 反证');
{
  const ap = read('src/ui/alarm-panel.js');
  const stripped = ap.replace(/^\s*\/\/.*$/gm, '');
  const refresh = stripped.slice(stripped.indexOf('function refresh(snap)'), stripped.indexOf('function setAckHandler'));
  const consumeVerdict = (s) => [
    s.includes('alarmGroupingStats(debounced, { expanded: expandedGroups })'),
    s.includes('groupAlarmRows(debounced, { expanded: expandedGroups })'),
    s.includes('const sm = alarmGroupSummaryAttrs(item);'),
    s.includes('expandAlarmGroup(expandedGroups, sm.group)'),
    s.includes("more.setAttribute('data-collapsed', sm.dataCollapsed)"),
    s.includes("row.setAttribute('data-group', adv.group)"),
  ];
  ok(refresh.length > 500, '⑤ refresh 切片有效(防恒空切片假通过)', 'CONSUME');
  ok(stripped.includes("from '../config/alarm-grouping.js'"), '⑤ 面板 import 分组事实源', 'CONSUME');
  const cv = consumeVerdict(refresh);
  for (let i = 0; i < cv.length; i += 1) ok(cv[i], `⑤ 第 ${i + 1} 处接线成立`, 'CONSUME');
  // 「换据不削弱」:前两子项与等级色层的既有锚点须逐字保留
  for (const anchor of ['alarmDebounceStats(snap.events)', 'debounceAlarmRows(snap.events)',
    'const rep = alarmDebounceRowAttrs(grp);', 'alarmAdviceRowAttrs(e);',
    'data-priority="${adv.group}"', 'title="${rep.title}"', 'rep.ackIds']) {
    ok(refresh.includes(anchor), `⑤ 既有锚点未失效:${anchor.slice(0, 26)}`, 'CONSUME');
  }
  const camouflaged = refresh.replace('const sm = alarmGroupSummaryAttrs(item);', '/* 摘要属性占位 */');
  ok(consumeVerdict(camouflaged)[2] === false, '⑤ 注释伪装被同一判据检出', 'CONSUME');
  const hollow = refresh
    .replace('alarmGroupingStats(debounced, { expanded: expandedGroups })', '{ displayed: 0, collapsed: 0 }')
    .replace('groupAlarmRows(debounced, { expanded: expandedGroups })', 'debounced')
    .replace('const sm = alarmGroupSummaryAttrs(item);', 'const sm = { label: "", title: "", dataGroup: "", dataCollapsed: "0" };')
    .replace('expandAlarmGroup(expandedGroups, sm.group)', 'expandedGroups')
    .replace("more.setAttribute('data-collapsed', sm.dataCollapsed)", "more.setAttribute('data-collapsed', '0')")
    .replace("row.setAttribute('data-group', adv.group)", "row.setAttribute('data-group', '')");
  ok(consumeVerdict(refresh).every(Boolean) && consumeVerdict(hollow).every((v) => v === false),
    '⑤ 恒空切片注入同一判据 6/6 失败(非文本自证)', 'CONSUME');
  ok(!/var\(--scada-(?:red|red-soft|yellow|green-bright)\)/.test(ap.slice(ap.indexOf('.al-more'), ap.indexOf('@keyframes alarmBlink'))),
    '⑤ 折叠摘要未新增任何等级色值', 'CONSUME');
}

section('⑥ 最小 DOM 垫片行为级:P1 置顶 / 4 条同组折叠 / 点击展开 / 确认覆盖');
{
  function makeNode(sel) {
    const n = {
      _sel: sel, textContent: '', id: '', className: '', _html: '', _attrs: {}, _handlers: {},
      style: { cssText: '', color: '' }, children: [],
      setAttribute(k, v) { this._attrs[k] = v; },
      getAttribute(k) { return this._attrs[k]; },
      appendChild(c) { this.children.push(c); },
      querySelector(s) { return this._find(s); },
      querySelectorAll() { return []; },
      addEventListener(ev, fn) { this._handlers[ev] = fn; },
      fire(ev) { if (this._handlers[ev]) this._handlers[ev]({ stopPropagation() {} }); },
      _find(s) {
        if (s === '#albadge') return this._badge || (this._badge = makeNode('#albadge'));
        if (s === '#allist') return this._list || (this._list = makeNode('#allist'));
        if (s === '#alallslot') return this._slot || (this._slot = makeNode('#alallslot'));
        if (s === '.al-all' || s === '.al-ack' || s === '.al-loc') return makeNode(s);
        return null;
      },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; this.children = []; },
    };
    return n;
  }
  const rootNode = makeNode('#alarmpanel');
  let divCount = 0;
  globalThis.document = {
    createElement: (tag) => (tag === 'div' && divCount++ === 0 ? rootNode : makeNode(tag)),
    body: { appendChild() {} }, head: { appendChild() {} },
  };
  let panel;
  try { panel = (await import('../src/ui/alarm-panel.js')).createAlarmPanel(); }
  catch (e) { ok(false, `⑥ 产品模块经垫片加载失败: ${e.message}`, 'DOM'); }
  if (panel) {
    const acked = [];
    panel.setAckHandler((id) => acked.push(id));
    const listNode = rootNode._find('#allist');
    const snapOf = (events) => ({ total: events.length, active: events.length, acked: 0, simT: 20, events });
    const ev = (id, src, t) => ({ id, sourceId: src, name: src, level: 'warn', text: src, state: 'active', time: t, device: 'furnace' });
    // P3 最新、P1 最旧:改造前按时间倒序 P1 沉底,本轮须置顶
    const mixed = [
      ev('AL-006', 'simDust', 12), ev('AL-005', 'agvWait', 11), // P3(两条不同源,避免被去抖合并)
      ev('AL-004', 'glueTemp', 10), ev('AL-003', 'mistLow', 9), // P2
      ev('AL-002', 'furnaceOver', 8), ev('AL-001', 'simPower', 7), // P1
    ];
    panel.refresh(snapOf(mixed));
    const groups = listNode.children.map((r) => r._attrs['data-group']);
    eq(JSON.stringify(groups), JSON.stringify(['P1', 'P1', 'P2', 'P2', 'P3', 'P3']),
      '⑥ 六行按 P1→P2→P3 重排(P1 置顶)', 'DOM');
    eq(rootNode._attrs['data-displayed'], '6', '⑥ 去抖统计 data-displayed 未被分组改写', 'DOM');
    eq(rootNode._attrs['data-grouped'], '6', '⑥ root data-grouped = 6', 'DOM');
    eq(rootNode._attrs['data-collapsed'], '0', '⑥ root data-collapsed = 0', 'DOM');
    // 4 条同组(P2) + 1 条 P1 → P1 1 行 + P2 3 行 + 1 摘要
    const four = [
      ev('B1', 'simPower', 20),
      ev('B2', 'glueTemp', 19), ev('B3', 'mistLow', 18), ev('B4', 'vacpressLow', 17), ev('B5', 'simCoolant', 16),
    ];
    panel.refresh(snapOf(four));
    const c2 = listNode.children;
    eq(c2.length, 5, '⑥ 4 条同组 → 4 行 + 1 摘要(共 5 行)', 'DOM');
    const sum = c2.find((r) => r._attrs['data-collapsed'] === '1');
    ok(!!sum, '⑥ 折叠摘要行存在且 data-collapsed=1', 'DOM');
    ok(!!sum && sum._attrs['data-group'] === 'P2', '⑥ 摘要 data-group=P2', 'DOM');
    ok(!!sum && sum.innerHTML.includes('其余 1 条') && sum.innerHTML.includes('点击展开'),
      '⑥ 摘要中文标签与展开提示真实渲染', 'DOM');
    ok(!!sum && sum.innerHTML.includes('状态机仍保留'), '⑥ 摘要 title 明载状态机口径', 'DOM');
    eq(rootNode._attrs['data-collapsed'], '1', '⑥ root data-collapsed = 1', 'DOM');
    // 点击展开 → 5 行全显、无摘要
    sum.fire('click');
    const c3 = listNode.children;
    eq(c3.length, 5, '⑥ 展开后 5 行全显', 'DOM');
    ok(c3.every((r) => r._attrs['data-collapsed'] === undefined || r._attrs['data-collapsed'] === '0'),
      '⑥ 展开后无折叠摘要行', 'DOM');
    eq(rootNode._attrs['data-collapsed'], '0', '⑥ 展开后 root data-collapsed = 0', 'DOM');
    // 确认动作仍覆盖整组 ids(展开后逐行确认)
    acked.length = 0;
    for (const r of c3) { const b = r._find('.al-ack'); if (b) b.fire('click'); }
    // 垫片 querySelector 返回新节点,_handlers 挂在行内的按钮由 addEventListener 记录于该新节点;
    // 此处只断言「确认按钮存在」不虚报回调数,整组 ids 覆盖由 ② 段 ackIds 判据承担。
    ok(c3.every((r) => r.innerHTML.includes('al-ack')), '⑥ 每行确认按钮真实渲染', 'DOM');
  }
  delete globalThis.document;
}

section('⑦ 文档防漂移四件套:§28 按列精确取值 + 设计 5v + BACKLOG/PROGRESS + 简报/备份(回填前失败)');
{
  const params = read('docs/authenticity-params.md');
  const s28 = params.indexOf('### 28. 告警按优先级分组重排');
  // 2026-11-16 00:02 轮订正(换据不削弱,与 18:13 / 20:49 同构):旧写法 slice(s28)
  // 一直切到文件末尾,本轮新增 §29 的十行表会被一并计入致 20/10 假失败。
  // 按「下一节同级标题」截断,判据形态不变,并补切片有效性断言防恒空切片假通过。
  const s28End = s28 >= 0 ? params.indexOf('\n### ', s28 + 1) : -1;
  const sec28 = s28 >= 0 ? params.slice(s28, s28End > s28 ? s28End : undefined) : '';
  ok(s28 > 0, '⑦ params §28 章节标题存在', 'DOC_S28');
  ok(s28End > s28 && sec28.startsWith('### 28. 告警按优先级分组重排') && !sec28.includes('### 29.'),
    '⑦ §28 章节切片按下一节标题截断且有效(防后续章节污染)', 'DOC_S28');
  const rows28 = sec28.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*-+/.test(l) && !/^\|\s*参数/.test(l));
  eq(rows28.length, 10, '⑦ §28 参数对照表恰 10 行(结构化解析)', 'DOC_S28');
  const cells = (r) => r.split('|').slice(1, -1).map((c) => c.trim());
  ok(rows28.length === 10 && rows28.every((r) => cells(r).length === 5), '⑦ §28 每行恰五列', 'DOC_S28');
  const rowVerdict = (r, i) => {
    const c = cells(r);
    return c.length === 5 && c[2] === LIT_S28_MODEL[i] && c[3] === '0' && c[4] === '符合' &&
      !c[2].includes('待补') && c[1].includes(LIT_S28_SOURCE[i]);
  };
  if (rows28.length === 10) {
    for (let i = 0; i < 10; i += 1) {
      ok(rowVerdict(rows28[i], i), `⑦ §28 第 ${i + 1} 行共用 rowVerdict 全列通过`, 'DOC_S28');
    }
    for (const [i, from, to] of [[0, LIT_S28_MODEL[0], 'P3 → P2 → P1'], [3, '0', '3'], [6, '符合', '偏离']]) {
      ok(!rowVerdict(rows28[i].replace(from, to), i), `⑦ §28 第 ${i + 1} 行内存变异被同一 rowVerdict 检出`, 'DOC_S28');
    }
  }
  ok(sec28.length > 1200, '⑦ §28 章节长度下界 >1200 B', 'DOC_S28');
  const design = read('docs/cockpit-interaction-redesign.md');
  const line5v = design.split('\n').find((l) => l.startsWith('| 5v |'));
  ok(!!line5v && line5v.includes('分组重排') && line5v.includes('折叠'),
    '⑦ 设计文档 5v 行含本轮交付锚点', 'DOC_DESIGN');
  const line6 = design.split('\n').find((l) => l.startsWith('| 6 |'));
  ok(!!line6 && line6.includes('⑧ 分组重排已落地'), '⑦ 设计文档第 6 行按真实进度回填', 'DOC_DESIGN');
  const backlog = read('BACKLOG.md');
  ok(backlog.includes('2026-11-15 20:49') && backlog.includes('分组重排'),
    '⑦ BACKLOG 本轮完成记录落盘', 'DOC_BACKLOG');
  ok(read('PROGRESS.md').includes('2026-11-15 20:49'), '⑦ PROGRESS 本轮记录落盘', 'DOC_PROGRESS');
  const brief = 'docs/2026-11-15-2049-PDCA-P2-8告警按优先级分组重排与折叠简报.md';
  ok(fs.existsSync(path.join(ROOT, brief)) && fs.statSync(path.join(ROOT, brief)).size > 4000,
    '⑦ 本轮简报落盘且 >4000 B', 'DOC_BRIEF');
  ok(fs.existsSync(path.join(ROOT, BAK, 'MANIFEST.md')) && read(BAK + 'MANIFEST.md').includes('20 份'),
    '⑦ 备份 MANIFEST 落盘且如实披露范围', 'DOC_BACKUP');
}

section('⑧ 零回归边界:状态机语义核 / 既有事实源 / 主循环 / 快捷键 / 几何 / 语义层独立');
{
  // ⑧ 关闭态换据(2026-11-16 00:02 轮):按 BACKLOG 20:49 记录 ⑨ 的跨模块边界
  // 取证 + 守卫换据方案,产生侧 on/off-delay 计时器落地须改 src/data/alarm.js;
  // 三套既有守卫的「整文件逐字节一致」判据同步改为语义核逐字节 + 关闭态行为
  // 等价(scripts/test-alarm-delay.mjs ⑥ 段以改前 oracle 240 帧逐帧比对)。
  // 因此对 scripts/test-alarm-advice.mjs 的逐字节锁定一并撤销(该文件本轮按
  // 同一方案订正),其余逐字节边界一条不删、既有判据形态不削弱。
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
    ['src/config/alarm-debounce.js', 'alarm-debounce.js'],
    ['src/main.js', 'main.js'],
    ['src/ui/device-panel.js', 'device-panel.js'],
    ['scripts/test-shortcut-hints.mjs', 'test-shortcut-hints.mjs'],
  ];
  for (const [now, old] of pairs) {
    ok(Buffer.compare(fs.readFileSync(path.join(ROOT, now)), fs.readFileSync(path.join(ROOT, BAK, old))) === 0,
      `⑧ ${now} 与改前备份逐字节一致`, 'ZERO_REGRESSION');
  }
  // 既有去抖守卫按「换据不削弱」订正 1 处(与 18:13 轮同构):§27 章节切片
  // 由「起点切到文件末尾」改为「按下一节同级标题截断」。该文件不列逐字节边界,
  // 改为核对判据形态未削弱 + 新增切片有效性断言(检出力不降反升)。
  const db = read('scripts/test-alarm-debounce.mjs');
  ok(db.includes('s27End') && db.includes("params.indexOf('\\n### ', s27 + 1)"),
    '⑧ 既有去抖守卫已按下一节标题截断章节切片', 'ZERO_REGRESSION');
  ok(db.includes('⑦ §27 章节切片按下一节标题截断且有效') &&
    db.includes('⑦ §27 参数对照表恰 10 行') && db.includes('rowVerdict'),
    '⑧ 既有去抖守卫十行按列取值判据未削弱且新增有效性断言', 'ZERO_REGRESSION');
  const ap = read('src/ui/alarm-panel.js');
  ok(!/addEventListener\('keydown'|KEYHINTS/.test(ap), '⑧ 面板零新增快捷键', 'ZERO_REGRESSION');
  ok(!/new THREE\.|new Mesh\(|InstancedMesh\(/.test(ap + read('src/config/alarm-grouping.js')),
    '⑧ 零新增几何 / mesh 0', 'ZERO_REGRESSION');
  ok(ap.includes("from '../config/alarm-advice.js'") &&
    ap.includes("from '../config/alarm-debounce.js'") && ap.includes("from '../config/alarm-palette.js'"),
    '⑧ 既有三层事实源接线保留', 'ZERO_REGRESSION');
}

console.log(`\n通过 ${pass} / 失败 ${fails.length}`);
if (fails.length) {
  for (const f of fails) console.log(`  ✗ ${f}`);
  console.log('归因分布: ' + [...labels.entries()].map(([k, v]) => `${k}=${v}`).join(' / '));
  process.exitCode = 1;
} else {
  console.log('退出码 0:P2 ⑧ 告警分组重排与折叠守卫全绿');
}
