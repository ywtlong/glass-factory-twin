// P2 ⑧ 首子项守卫:告警优先级分组 + 处置建议「单一事实源」
// (U-14 / 驾驶舱交互范式重构,2026-11-14 22:20 轮)
//
// 八段判据(退出码即权威):
//   ① 独立字面量参数对照:三档分组 / 15 条登记源 / 15 条建议文本 / 三档兜底逐位相等
//      —— 守卫内硬编码字面量,不 import 事实源求值后再自比(防同义反复)。
//   ② 纯函数行为级:归一键 / 等级归一 / 已知源 / 未知源兜底 / 非法入参 / 行属性 / 覆盖统计 / 规格快照。
//   ③ 恒空实现注入同一 adviceVerdict 须产 ≥N 失败(反向自证)。
//   ④ 六类 data: URL 内存变异注入同一 verdict,归因标签集合全互异且专属标签精确。
//   ⑤ 产品侧真实消费:去注释代码区静态锚点 + 注释伪装反证 + 恒空切片反证 + 零 DOM 纯函数导出。
//   ⑥ 最小 DOM 垫片行为级:refresh() 真写 data-priority / data-advice / title,且分组来自事实源。
//   ⑦ 文档防漂移四件套:params §26 十行表按列精确取值 + 设计文档 5t 行 + BACKLOG 完成记录
//      + 简报 >4000 B;回填前失败、回填后全绿;三行内存变异 3/3 反向自证。
//   ⑧ 零回归边界(2026-11-16 00:02 关闭态换据):零新增快捷键 / mesh 0 /
//      src/data/alarm.js 语义核逐字节 + 关闭态行为等价 /
//      告警等级色守卫 ④ 段判据不被破坏 / 三语义层不硬对照(事实源零色板 import)。
//
// M5 可证伪判据:① alarm 级登记源分组 rank 必须 = 1(P1);② warn 级 rank 必须 ≥ 2
//   (不得跃升 P1);③ info 级 rank 必须 = 3(P3);④ 每条建议文本 ≥12 字且非空;
//   ⑤ 未知源按 level 走兜底,同名归一键 co-* → changeover、estop-reset* → estop_reset。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALARM_PRIORITY_GROUPS, ALARM_ADVICE, ALARM_ADVICE_FALLBACK,
  alarmAdviceKeyOf, normalizeAdviceLevel, alarmAdviceOf,
  alarmAdviceRowAttrs, alarmAdviceStats, alarmAdviceSpec,
} from '../src/config/alarm-advice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const labels = [];
const ok = (cond, name, label) => {
  if (cond) { pass += 1; } else { fail += 1; console.log(`  ✗ ${name}`); if (label) labels.push(label); }
};
const eq = (a, b, name, label) => ok(Object.is(a, b) || a === b, `${name}(实际 ${JSON.stringify(a)} ≠ ${JSON.stringify(b)})`, label);
const section = (t) => console.log(`\n${t}`);

// ============ 独立字面量(守卫内硬编码,不从产品模块求值) ============
const LIT_GROUPS = { P1: { label: '立即处置', rank: 1 }, P2: { label: '当班处置', rank: 2 }, P3: { label: '关注观察', rank: 3 } };
const LIT_ADVICE = {
  furnaceOver: ['alarm', 'P1', '核对加热区热电偶读数与功率输出,按工艺曲线降温;持续超限则停机检查加热元件'],
  simPower: ['alarm', 'P1', '核查厂区配电与大功率设备启停时序,必要时切除非关键负荷'],
  autoclavePress: ['warn', 'P2', '确认釜内压力与泄压阀状态,按高压釜规程分级泄压,禁止带压开釜'],
  glueTemp: ['warn', 'P2', '核对胶桶加热与温控设定,检查胶料批次黏度,必要时换桶'],
  agvWait: ['warn', 'P3', '确认交叉口避让雷达与调度占用,通行后自动恢复,无需人工干预'],
  mistLow: ['warn', 'P2', '检查磨削冷却喷嘴与水雾压力,补液后复核崩边率'],
  vacpressLow: ['warn', 'P2', '检查真空泵与密封条,复核真空表读数达标后再合片'],
  simDust: ['warn', 'P3', '检查库区除尘与通风,确认玻璃表面清洁度'],
  simCoolant: ['warn', 'P2', '补加冷却水塔液位,检查循环泵与管路泄漏'],
  edge_chipping: ['warn', 'P2', '离线料箱已收次品,核对磨轮磨损与进给速度'],
  roller_jam: ['alarm', 'P1', '现场确认堵片位置,清除叠片后按规程复位辊道,禁止伸手进入运行区'],
  estop: ['alarm', 'P1', '确认急停触发原因,排除后按 GB/T 16754-2021 复位并逐级恢复产线'],
  rework: ['warn', 'P2', '返工件已回流重磨,核对露点/气泡复检记录'],
  estop_reset: ['info', 'P3', '产线已恢复,观察首件工艺参数与设备状态'],
  changeover: ['warn', 'P3', '换型参数已下发,核对首件规格与刀路后恢复满速'],
};
const LIT_FALLBACK = {
  alarm: ['P1', '立即确认报警设备状态,按现场规程停机排查后再恢复'],
  warn: ['P2', '当班核对设备参数与工艺设定,记录偏差并跟踪复测'],
  info: ['P3', '记录事件并观察后续运行,无需人工干预'],
};
const LIT_KEYS = Object.keys(LIT_ADVICE);
// §26 十行表「模型取值」列的独立字面量(守卫内硬编码,不读产品模块求值后自比)。
// M2 P2-2 加固:旧版 ⑦ 段只校验偏差 / 判定 / 无「待补」三个格式列,
// 把 `P1.rank = 1` 改成 9、或把出处改成伪造章节仍会 185/0 全绿(V7/V8)。
const LIT_S26_MODEL = [
  '`ALARM_PRIORITY_GROUPS` = 3 档(P1、P2、P3)',
  '`P1.rank` = 1 且 `P1.label` = 立即处置',
  '`P2.rank` = 2 且 `P2.label` = 当班处置',
  '`P3.rank` = 3 且 `P3.label` = 关注观察',
  '`ALARM_ADVICE` = 15 键(4 alarm、10 warn、1 info)',
  '`alarmAdviceSpec().minAdviceChars` = 12 字',
  '4 条 alarm 登记源 `rank` 全 = 1(P1)',
  '10 条 warn 登记源 `rank` 全 ≥ 2(不落 P1)',
  '1 条 info 登记源 `rank` = 3(P3)',
  '`ALARM_ADVICE_FALLBACK` = 3 档(alarm→P1、warn→P2、info→P3)',
];
// 「真实值含出处」列必须出现的锚点(逐行独立,防伪造出处绕过)
const LIT_S26_SOURCE = [
  'ISA-101', 'GB/T 16754-2021', '§3.2', '自动恢复', '6 规则触发源',
  'GB/T 25000.51', 'ISA-101', '不得跃升', '信息类只观察', 'M5⑤',
];

// 共用判据函数:对任意「实现」返回违规标签集合。恒空 / 变异实现须产专属违规。
// 实现 = { groups, advice, fallback, keyOf, levelOf, adviceOf, rowAttrs, stats, spec }
function adviceVerdict(mod) {
  const bad = [];
  const G = mod.groups, A = mod.advice, F = mod.fallback;
  if (!G || !A || !F) return ['EMPTY_IMPL'];
  // 顶层冻结(去冻结变异可检出)
  if (!Object.isFrozen(G) || !Object.isFrozen(A) || !Object.isFrozen(F)) bad.push('NO_FREEZE');
  // 三档分组逐位对照
  const gk = Object.keys(G || {});
  if (gk.length !== 3 || gk.join(',') !== Object.keys(LIT_GROUPS).join(',')) bad.push('GROUP_KEYS');
  for (const k of Object.keys(LIT_GROUPS)) {
    const g = (G || {})[k];
    if (!g || g.label !== LIT_GROUPS[k].label || g.rank !== LIT_GROUPS[k].rank) { bad.push('GROUP_META'); break; }
  }
  // 15 条登记源逐位对照(键序 / level / group / advice 全文)
  const ak = Object.keys(A || {});
  if (ak.length !== LIT_KEYS.length || ak.join(',') !== LIT_KEYS.join(',')) bad.push('SOURCE_KEYS');
  for (const k of LIT_KEYS) {
    const e = (A || {})[k], lit = LIT_ADVICE[k];
    if (!e || e.level !== lit[0] || e.group !== lit[1] || e.advice !== lit[2]) { bad.push('SOURCE_VALUES'); break; }
  }
  // M5 可证伪判据:alarm ⇒ rank 1 / warn ⇒ rank ≥2 / info ⇒ rank 3
  for (const k of LIT_KEYS) {
    const e = (A || {})[k];
    if (!e) continue;
    const rank = (G[e.group] || {}).rank;
    const lv = e.level;
    if ((lv === 'alarm' && rank !== 1) || (lv === 'warn' && !(rank >= 2)) || (lv === 'info' && rank !== 3)) {
      bad.push('PRIORITY_BY_LEVEL'); break;
    }
  }
  // 建议文本非空且 ≥12 字
  for (const k of LIT_KEYS) {
    const t = ((A || {})[k] || {}).advice;
    if (typeof t !== 'string' || t.length < 12) { bad.push('ADVICE_TEXT'); break; }
  }
  // 三档兜底逐位对照
  for (const k of Object.keys(LIT_FALLBACK)) {
    const e = (F || {})[k], lit = LIT_FALLBACK[k];
    if (!e || e.group !== lit[0] || e.advice !== lit[1]) { bad.push('FALLBACK_VALUES'); break; }
  }
  // 归一键行为(去归一变异可检出)
  if (typeof mod.keyOf === 'function') {
    if (mod.keyOf({ sourceId: 'co-sheet' }) !== 'changeover') bad.push('NO_KEY_NORMALIZE');
    if (mod.keyOf({ id: 'estop-reset-42.0' }) !== 'estop_reset') bad.push('NO_KEY_NORMALIZE');
    if (mod.keyOf({ sourceId: 'furnaceOver' }) !== 'furnaceOver') bad.push('NO_KEY_NORMALIZE');
  } else bad.push('NO_KEY_NORMALIZE');
  // 等级归一行为
  if (typeof mod.levelOf === 'function') {
    if (mod.levelOf('bogus') !== 'warn' || mod.levelOf('alarm') !== 'alarm' || mod.levelOf('info') !== 'info') bad.push('NO_LEVEL_NORMALIZE');
  } else bad.push('NO_LEVEL_NORMALIZE');
  // 已知源 / 未知源兜底 / 行属性(零 DOM 纯函数被消费)
  if (typeof mod.adviceOf === 'function' && typeof mod.rowAttrs === 'function') {
    const known = mod.adviceOf({ sourceId: 'furnaceOver', level: 'alarm' });
    if (!known || known.group !== 'P1' || !known.matched || known.advice !== LIT_ADVICE.furnaceOver[2]) bad.push('NO_ADVICE_OF');
    const unknown = mod.adviceOf({ sourceId: 'unknown-x', level: 'warn' });
    if (!unknown || unknown.group !== 'P2' || unknown.matched !== false || unknown.advice !== LIT_FALLBACK.warn[1]) bad.push('NO_FALLBACK_BEHAVIOR');
    if (!mod.adviceOf(null) || mod.adviceOf(null).group !== 'P2') bad.push('NO_NULL_GUARD');
    const row = mod.rowAttrs({ sourceId: 'furnaceOver', level: 'alarm' });
    if (!row || row.group !== 'P1' || row.dataPriority !== 'P1' ||
        row.advice !== LIT_ADVICE.furnaceOver[2] ||
        !String(row.title || '').includes('处置建议') ||
        !String(row.title || '').includes(LIT_ADVICE.furnaceOver[2])) bad.push('NO_ROW_ATTRS');
  } else { bad.push('NO_ADVICE_OF'); bad.push('NO_ROW_ATTRS'); }
  // 覆盖统计 / 规格快照
  if (typeof mod.stats === 'function') {
    const s = mod.stats([{ sourceId: 'furnaceOver', level: 'alarm' }, { sourceId: 'x', level: 'warn' }]);
    if (!s || s.total !== 2 || s.matched !== 1 || s.fallback !== 1 || s.byGroup.P1 !== 1 || s.byGroup.P2 !== 1) bad.push('NO_STATS');
  } else bad.push('NO_STATS');
  if (typeof mod.spec === 'function') {
    const sp = mod.spec();
    if (!sp || sp.sourceCount !== 15 || sp.groupCount !== 3 || sp.minAdviceChars !== 12) bad.push('NO_SPEC');
  } else bad.push('NO_SPEC');
  return [...new Set(bad)];
}

const REAL = {
  groups: ALARM_PRIORITY_GROUPS, advice: ALARM_ADVICE, fallback: ALARM_ADVICE_FALLBACK,
  keyOf: alarmAdviceKeyOf, levelOf: normalizeAdviceLevel, adviceOf: alarmAdviceOf,
  rowAttrs: alarmAdviceRowAttrs, stats: alarmAdviceStats, spec: alarmAdviceSpec,
};

section('① 独立字面量参数对照:三档分组 / 15 条登记源 / 建议全文 / 三档兜底');
{
  const bad = adviceVerdict(REAL);
  eq(bad.length, 0, `① 真实实现零违规(实际 ${bad.join(',')})`, 'REAL_DIRTY');
  eq(Object.keys(ALARM_PRIORITY_GROUPS).length, 3, '① 分组档数 = 3', 'GROUP_COUNT');
  eq(Object.keys(ALARM_ADVICE).length, 15, '① 登记源键数 = 15', 'SOURCE_COUNT');
  ok(Object.isFrozen(ALARM_PRIORITY_GROUPS) && Object.isFrozen(ALARM_PRIORITY_GROUPS.P1), '① 分组表两层冻结', 'FREEZE');
  ok(Object.isFrozen(ALARM_ADVICE) && Object.values(ALARM_ADVICE).every(Object.isFrozen), '① 词表两层冻结', 'FREEZE');
  ok(Object.isFrozen(ALARM_ADVICE_FALLBACK) && Object.values(ALARM_ADVICE_FALLBACK).every(Object.isFrozen), '① 兜底表两层冻结', 'FREEZE');
  const src = read('src/config/alarm-advice.js');
  const code = src.replace(/^\s*\/\/.*$/gm, '');
  // M2 P2-1 防复发:文档曾四处写「7 纯函数」,代码实际只有 6 个 export function。
  // 计数由代码文本独立取证(不靠文档自我声明),与 ⑦ 段四处文档口径闭环。
  eq((src.match(/^export function /gm) || []).length, 6,
    '① 事实源 export function 实为 6 个(防「7 纯函数」规格计数失实)', 'SPEC_COUNT');
  ok(!/from ['"]three['"]/.test(code) && !/\bdocument\./.test(code) && !/\bwindow\./.test(code),
    '① 事实源去注释代码区零 THREE / 零 DOM / 零 window', 'LAYER_DIRTY');
  ok(!/from ['"].*palette/.test(code), '① 事实源不 import 任何色板(语义层独立)', 'CROSS_LAYER');
}

section('② 纯函数行为级:归一 / 已知源 / 未知兜底 / 非法入参 / 行属性 / 统计 / 规格');
{
  eq(alarmAdviceKeyOf({ sourceId: 'co-param' }), 'changeover', '② 换型源 co-* 归一为 changeover', 'KEY');
  eq(alarmAdviceKeyOf({ id: 'co-material' }), 'changeover', '② 换型源 id 回退路径同样归一', 'KEY');
  eq(alarmAdviceKeyOf({ id: 'estop-reset-12.3' }), 'estop_reset', '② 急停复位带时刻后缀归一', 'KEY');
  eq(alarmAdviceKeyOf({}), '', '② 空事件归一键为空串', 'KEY');
  eq(alarmAdviceKeyOf(null), '', '② null 事件归一键为空串', 'KEY');
  eq(alarmAdviceKeyOf({ sourceId: 'estop', id: 'AL-001' }), 'estop', '② sourceId 优先于 id', 'KEY');
  eq(normalizeAdviceLevel('alarm'), 'alarm', '② 等级归一 alarm', 'LEVEL');
  eq(normalizeAdviceLevel('info'), 'info', '② 等级归一 info', 'LEVEL');
  for (const bogus of ['bogus', '', null, undefined, 0]) eq(normalizeAdviceLevel(bogus), 'warn', `② 非法等级 ${String(bogus)} 回退 warn`, 'LEVEL');
  for (const k of LIT_KEYS) {
    const lit = LIT_ADVICE[k];
    const a = alarmAdviceOf({ sourceId: k, level: lit[0] });
    eq(a.group, lit[1], `② ${k} 分组 = ${lit[1]}`, 'ADVICE_OF');
    eq(a.advice, lit[2], `② ${k} 建议全文逐位相等`, 'ADVICE_OF');
    ok(a.matched === true && Object.isFrozen(a), `② ${k} matched=true 且返回值冻结`, 'ADVICE_OF');
    eq(a.rank, LIT_GROUPS[lit[1]].rank, `② ${k} rank = ${LIT_GROUPS[lit[1]].rank}`, 'ADVICE_OF');
  }
  for (const [lv, lit] of Object.entries(LIT_FALLBACK)) {
    const a = alarmAdviceOf({ sourceId: 'not-registered', level: lv });
    eq(a.group, lit[0], `② 未知源 ${lv} 兜底分组 = ${lit[0]}`, 'FALLBACK');
    eq(a.advice, lit[1], `② 未知源 ${lv} 兜底建议全文逐位相等`, 'FALLBACK');
    ok(a.matched === false, `② 未知源 ${lv} matched=false`, 'FALLBACK');
  }
  const row = alarmAdviceRowAttrs({ sourceId: 'estop', level: 'alarm' });
  eq(row.dataPriority, 'P1', '② 行属性 dataPriority = P1', 'ROW');
  eq(row.groupLabel, '立即处置', '② 行属性中文分组标签', 'ROW');
  ok(row.title.includes('处置建议') && row.title.includes(LIT_ADVICE.estop[2]), '② title 含完整处置建议', 'ROW');
  ok(Object.isFrozen(row), '② 行属性返回值冻结', 'ROW');
  const st = alarmAdviceStats([
    { sourceId: 'furnaceOver', level: 'alarm' }, { sourceId: 'simPower', level: 'alarm' },
    { sourceId: 'co-sheet', level: 'warn' }, { sourceId: 'zzz', level: 'warn' },
  ]);
  eq(st.total, 4, '② 覆盖统计 total = 4', 'STATS');
  eq(st.matched, 3, '② 覆盖统计 matched = 3(含换型归一命中)', 'STATS');
  eq(st.fallback, 1, '② 覆盖统计 fallback = 1', 'STATS');
  eq(st.byGroup.P1, 2, '② 覆盖统计 P1 = 2', 'STATS');
  eq(st.byGroup.P2, 1, '② 覆盖统计 P2 = 1(未知 warn 兜底)', 'STATS');
  eq(st.byGroup.P3, 1, '② 覆盖统计 P3 = 1(换型)', 'STATS');
  eq(alarmAdviceStats(null).total, 0, '② 非数组入参不抛错且 total=0', 'STATS');
  const sp = alarmAdviceSpec();
  eq(sp.sourceCount, 15, '② 规格快照 sourceCount = 15', 'SPEC');
  eq(sp.groupCount, 3, '② 规格快照 groupCount = 3', 'SPEC');
  eq(sp.sourceKeys.join(','), LIT_KEYS.join(','), '② 规格快照键序与独立字面量一致', 'SPEC');
  eq(sp.groupKeys.join(','), 'P1,P2,P3', '② 规格快照分组键序', 'SPEC');
}

section('③ 恒空实现注入同一 adviceVerdict 须产 ≥8 失败(反向自证)');
{
  const EMPTY = {
    groups: {}, advice: {}, fallback: {},
    keyOf: () => '', levelOf: () => '', adviceOf: () => null,
    rowAttrs: () => null, stats: () => null, spec: () => null,
  };
  const bad = adviceVerdict(EMPTY);
  ok(bad.length >= 8, `③ 恒空实现产 ≥8 失败(实际 ${bad.length}: ${bad.join(',')})`, 'EMPTY_REVERSE');
  for (const must of ['GROUP_KEYS', 'SOURCE_KEYS', 'FALLBACK_VALUES', 'NO_KEY_NORMALIZE',
    'NO_LEVEL_NORMALIZE', 'NO_ADVICE_OF', 'NO_ROW_ATTRS', 'NO_STATS', 'NO_SPEC', 'NO_FREEZE']) {
    // 恒空对象字面量未冻结,NO_FREEZE 也在其中;其余归因必须齐备
    if (must !== 'NO_FREEZE') ok(bad.includes(must), `③ 恒空实现归因含 ${must}`, 'EMPTY_REVERSE');
  }
  ok(bad.includes('NO_FREEZE'), '③ 恒空实现未冻结被检出(冻结判据非摆设)', 'EMPTY_REVERSE');
  eq(adviceVerdict({ groups: null, advice: null, fallback: null })[0], 'EMPTY_IMPL', '③ 全空实现专属标签 EMPTY_IMPL', 'EMPTY_REVERSE');
}

section('④ 六类 data: URL 内存变异注入同一 verdict,归因集合全互异且专属标签精确');
{
  const src = read('src/config/alarm-advice.js');
  const VARIANTS = [
    { label: 'NO_FREEZE', must: 'NO_FREEZE',
      from: 'export const ALARM_ADVICE = Object.freeze({', to: 'export const ALARM_ADVICE = ({' },
    { label: 'NO_KEY_NORMALIZE', must: 'NO_KEY_NORMALIZE',
      from: "  if (key.startsWith('co-')) return 'changeover';", to: '  /* 变异:换型归一被摘除 */' },
    { label: 'NO_FALLBACK_BEHAVIOR', must: 'NO_FALLBACK_BEHAVIOR',
      from: "  const fallback = ALARM_ADVICE_FALLBACK[level];", to: "  const fallback = ALARM_ADVICE_FALLBACK.alarm;" },
    { label: 'SOURCE_VALUES', must: 'SOURCE_VALUES',
      from: '核对加热区热电偶读数与功率输出,按工艺曲线降温;持续超限则停机检查加热元件',
      to: '变异:本条建议被改写' },
    { label: 'PRIORITY_BY_LEVEL', must: 'PRIORITY_BY_LEVEL',
      from: "    level: 'warn', group: 'P2',\n    advice: '确认釜内压力与泄压阀状态,按高压釜规程分级泄压,禁止带压开釜',",
      to: "    level: 'warn', group: 'P1',\n    advice: '确认釜内压力与泄压阀状态,按高压釜规程分级泄压,禁止带压开釜'," },
    { label: 'NO_ROW_ATTRS', must: 'NO_ROW_ATTRS',
      from: "    title: `${a.groupLabel} · 处置建议:${a.advice}`,", to: "    title: `${a.groupLabel}`," },
  ];
  const url = (s) => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
  const got = [];
  for (const v of VARIANTS) {
    ok(src.includes(v.from), `④ 变异锚点存在 ${v.label}`, 'VARIANT_ANCHOR');
    let mod;
    try { mod = await import(url(src.replace(v.from, v.to))); }
    catch (e) { ok(false, `④ ${v.label} data: URL 加载失败: ${e.message}`, 'VARIANT_LOAD'); got.push('LOAD_FAIL'); continue; }
    const impl = {
      groups: mod.ALARM_PRIORITY_GROUPS, advice: mod.ALARM_ADVICE, fallback: mod.ALARM_ADVICE_FALLBACK,
      keyOf: mod.alarmAdviceKeyOf, levelOf: mod.normalizeAdviceLevel, adviceOf: mod.alarmAdviceOf,
      rowAttrs: mod.alarmAdviceRowAttrs, stats: mod.alarmAdviceStats, spec: mod.alarmAdviceSpec,
    };
    const bad = adviceVerdict(impl);
    ok(bad.includes(v.must), `④ ${v.label} 专属归因 ${v.must} 精确命中(实际 ${bad.join(',')})`, 'VARIANT_VERDICT');
    got.push(bad.join('|'));
  }
  eq(new Set(got).size, VARIANTS.length, '④ 六类变异归因集合全互异', 'VARIANT_DISTINCT');
  // 未变异原件经 data: URL 加载须零违规(证明变异归因来自变异本身,非加载方式)
  const pristine = await import(url(src));
  eq(adviceVerdict({
    groups: pristine.ALARM_PRIORITY_GROUPS, advice: pristine.ALARM_ADVICE, fallback: pristine.ALARM_ADVICE_FALLBACK,
    keyOf: pristine.alarmAdviceKeyOf, levelOf: pristine.normalizeAdviceLevel, adviceOf: pristine.alarmAdviceOf,
    rowAttrs: pristine.alarmAdviceRowAttrs, stats: pristine.alarmAdviceStats, spec: pristine.alarmAdviceSpec,
  }).length, 0, '④ 未变异原件经 data: URL 加载零违规', 'VARIANT_PRISTINE');
}

section('⑤ 产品侧真实消费:去注释代码区锚点 + 注释伪装反证 + 恒空切片反证');
{
  const ap = read('src/ui/alarm-panel.js');
  const stripped = ap.replace(/^\s*\/\/.*$/gm, '');
  const refresh = stripped.slice(stripped.indexOf('function refresh(snap)'), stripped.indexOf('function setAckHandler'));
  // 共用消费判据(真实切片 / 注释伪装 / 恒空切片三者同一断言集,防文本自证)
  const consumeVerdict = (s) => [
    s.includes('alarmAdviceRowAttrs(e);'),
    s.includes('data-priority="${adv.group}"'),
    s.includes('data-advice="${adv.advice}"'),
    s.includes('title="${adv.title}"'),
  ];
  ok(refresh.length > 500, '⑤ refresh 切片有效(防恒空切片假通过)', 'CONSUME');
  ok(stripped.includes("from '../config/alarm-advice.js'"), '⑤ alarm-panel import 处置建议事实源', 'CONSUME');
  const cv = consumeVerdict(refresh);
  ok(cv[0], '⑤ refresh 真实消费零 DOM 纯函数', 'CONSUME');
  ok(cv[1] && cv[2] && cv[3], '⑤ refresh 三处行属性均由纯函数派生', 'CONSUME');
  ok(!/var\(--scada-(?:red|red-soft|yellow|green-bright)\)/.test(refresh),
    '⑤ refresh 未新增任何硬编码等级色(告警等级色守卫 ④ 段判据不破坏)', 'CONSUME');
  // 注释伪装反证:删掉真实接线但注释里保留同串,去注释后仍须检出
  const camouflaged = refresh.replace('const adv = alarmAdviceRowAttrs(e);', '/* alarmAdviceRowAttrs(e) */');
  ok(consumeVerdict(camouflaged)[0] === false, '⑤ 注释伪装变异已被构造且被同一判据检出', 'CONSUME');
  ok(!camouflaged.includes('const adv'), '⑤ 去注释后接线确实消失(非文本自证)', 'CONSUME');
  // 恒空切片反证:四处接线一并抹除后,同一消费判据须 4/4 失败
  // (旧版误把 truthy 空对象当 EMPTY_IMPL 注入 adviceVerdict,属守卫自身判据缺陷,已订正)
  const hollow = refresh
    .replace('const adv = alarmAdviceRowAttrs(e);', 'const adv = { group: "", advice: "", title: "" };')
    .replace('data-priority="${adv.group}"', 'data-priority=""')
    .replace('data-advice="${adv.advice}"', 'data-advice=""')
    .replace('title="${adv.title}"', 'title=""');
  ok(consumeVerdict(refresh).every(Boolean) && consumeVerdict(hollow).every((v) => v === false),
    '⑤ 恒空切片注入同一消费判据 4/4 失败(非文本自证)', 'CONSUME');
  ok(/^export function alarmAdviceRowAttrs\(ev\)/m.test(read('src/config/alarm-advice.js')),
    '⑤ 零 DOM 纯函数已导出供 node 回归直接调用', 'CONSUME');
}

section('⑥ 最小 DOM 垫片行为级:refresh() 真写分组 / 建议 / title');
{
  function makeNode(sel) {
    return {
      _sel: sel, textContent: '', id: '', className: '', _html: '', _attrs: {},
      style: { cssText: '', color: '' }, children: [],
      setAttribute(k, v) { this._attrs[k] = v; },
      getAttribute(k) { return this._attrs[k]; },
      appendChild(c) { this.children.push(c); },
      querySelector(s) { return this._find(s); },
      querySelectorAll() { return []; },
      addEventListener() {},
      _find(s) {
        if (s === '#albadge') return this._badge || (this._badge = makeNode('#albadge'));
        if (s === '#allist') return this._list || (this._list = makeNode('#allist'));
        if (s === '#alallslot') return this._slot || (this._slot = makeNode('#alallslot'));
        if (s === '.al-all' || s === '.al-ack' || s === '.al-loc') return makeNode(s);
        return null;
      },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; this.children = []; }, // 列表每次全量重建
    };
  }
  const rootNode = makeNode('#alarmpanel');
  // createAlarmPanel() 内 root.querySelector 需能拿到 #albadge / #allist / #alallslot;
  // createAlarmPanel 首个 div 是 root,refresh 后续 div 是告警行(二者必须区分,
  // 否则 row 与 root 同体会污染行为级断言)。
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
    const SNAP = {
      total: 3, active: 2, acked: 1, simT: 12.3,
      events: [
        { id: 'AL-003', sourceId: 'furnaceOver', name: '钢化炉加热段', level: 'alarm', text: '加热区温度超限', state: 'active', time: 10.1, device: 'furnace' },
        { id: 'AL-002', sourceId: 'glueTemp', name: '中空自动打胶机', level: 'warn', text: '胶料温度异常', state: 'acked', time: 8.2, device: 'glue' },
        { id: 'AL-001', sourceId: 'co-sheet', name: '产线换型', level: 'warn', text: '产线换型', state: 'resolved', time: 5.0, device: 'cutting' },
      ],
    };
    panel.refresh(SNAP);
    const rows = rootNode._find('#allist').children.map((r) => r.innerHTML);
    eq(rows.length, 3, '⑥ refresh 渲染 3 行(列表真实重建)', 'DOM');
    // M2 P2-4 加固:行判据必须锁定**承载属性**本身,不能只查「行 HTML 含建议全文」。
    // 红队 V4 证明:去掉 data-advice 但 title 仍含建议时,旧 `rows[0].includes(advice)`
    // 恒真,⑥ 段会假通过,只能靠 ⑤ 段静态锚点兜底 —— 防御纵深不足。
    const rowHtmlVerdict = (html, group, advice, label) => [
      html.includes(`data-priority="${group}"`),
      html.includes(`data-advice="${advice}"`),
      html.includes(`title="${label} · 处置建议:${advice}"`),
    ];
    const v0 = rowHtmlVerdict(rows[0], 'P1', LIT_ADVICE.furnaceOver[2], '立即处置');
    ok(v0[0], '⑥ 炉温超限行 data-priority="P1" 属性精确锁定', 'DOM');
    ok(v0[1], '⑥ 炉温超限行 data-advice="完整建议" 属性精确锁定', 'DOM');
    ok(v0[2], '⑥ 炉温超限行 title="中文分组 · 处置建议:完整建议" 属性精确锁定', 'DOM');
    ok(rowHtmlVerdict(rows[1], 'P2', LIT_ADVICE.glueTemp[2], '当班处置').every(Boolean),
      '⑥ 胶温异常行三属性全锁定(已确认态沿用分组不变)', 'DOM');
    ok(rowHtmlVerdict(rows[2], 'P3', LIT_ADVICE.changeover[2], '关注观察').every(Boolean),
      '⑥ 换型行 co-sheet 归一为 P3 + 三属性全锁定', 'DOM');
    // 反向自证 3/3:分别抹除三个属性,同一 rowHtmlVerdict 的对应位须精确失败
    const noAdvice = rows[0].replace(`data-advice="${LIT_ADVICE.furnaceOver[2]}"`, '');
    const noPriority = rows[0].replace('data-priority="P1"', '');
    const noTitle = rows[0].replace(`title="立即处置 · 处置建议:${LIT_ADVICE.furnaceOver[2]}"`, '');
    ok(rowHtmlVerdict(noAdvice, 'P1', LIT_ADVICE.furnaceOver[2], '立即处置')[1] === false,
      '⑥ 抹除 data-advice 后同一行判据精确失败(V4 变异反证)', 'DOM');
    ok(rowHtmlVerdict(noPriority, 'P1', LIT_ADVICE.furnaceOver[2], '立即处置')[0] === false,
      '⑥ 抹除 data-priority 后同一行判据精确失败', 'DOM');
    ok(rowHtmlVerdict(noTitle, 'P1', LIT_ADVICE.furnaceOver[2], '立即处置')[2] === false,
      '⑥ 抹除 title 后同一行判据精确失败', 'DOM');
    // 未知源走兜底
    panel.refresh({ total: 1, active: 1, acked: 0, simT: 20, events: [
      { id: 'AL-009', sourceId: 'never-registered', name: '未知设备', level: 'warn', text: '未知告警', state: 'active', time: 19, device: '' },
    ] });
    const one = rootNode._find('#allist').children.map((r) => r.innerHTML);
    ok(rowHtmlVerdict(one[0], 'P2', LIT_FALLBACK.warn[1], '当班处置').every(Boolean),
      '⑥ 未知源渲染走 warn 兜底 P2 + 三属性全锁定', 'DOM');
  }
  delete globalThis.document;
}

section('⑦ 文档防漂移四件套:§26 按列精确取值 + 设计文档 5t + BACKLOG + 简报(回填前失败)');
{
  const params = read('docs/authenticity-params.md');
  const s26 = params.indexOf('### 26. 告警优先级分组与处置建议');
  ok(s26 > 0, '⑦ params §26 章节标题存在', 'DOC_S26');
  const sec26 = s26 > 0 ? params.slice(s26, s26 + 4200) : '';
  // 按列精确取值:解析 Markdown 表格,「模型取值」列逐位相等,「判定」列独立校验
  const rows = sec26.split('\n').filter((l) => /^\|/.test(l) && !/^\| ---/.test(l) && !/^\| 参数/.test(l));
  eq(rows.length, 10, '⑦ §26 参数对照表恰 10 行(结构化解析)', 'DOC_S26');
  const cells = (r) => r.split('|').map((c) => c.trim()).filter((_, i, a) => i > 0 && i < a.length - 1);
  ok(rows.length === 10 && rows.every((r) => cells(r).length === 5), '⑦ §26 每行恰五列', 'DOC_S26');
  // M2 P2-2 加固:「按列精确取值」必须真正校验**数值与出处**,不能只校验格式列。
  // rowVerdict 同时锁五列结构 / 偏差 / 判定 / 模型取值逐位字面量 / 出处锚点。
  const rowVerdict = (r, i) => {
    const c = cells(r);
    return c.length === 5 && c[3] === '0' && c[4] === '符合' && !c[2].includes('待补')
      && c[2] === LIT_S26_MODEL[i] && c[1].includes(LIT_S26_SOURCE[i]);
  };
  if (rows.length === 10) {
    for (let i = 0; i < rows.length; i += 1) {
      const c = cells(rows[i]);
      ok(c[3] === '0' && c[4] === '符合', `⑦ §26 偏差列=0 且判定列=符合:${c[0].slice(0, 14)}`, 'DOC_S26');
      ok(!c[2].includes('待补'), `⑦ §26 模型取值列无「待补」:${c[0].slice(0, 14)}`, 'DOC_S26');
      ok(c[2] === LIT_S26_MODEL[i], `⑦ §26 第 ${i + 1} 行「模型取值」列与独立字面量逐位相等`, 'DOC_S26');
      ok(c[1].includes(LIT_S26_SOURCE[i]), `⑦ §26 第 ${i + 1} 行「真实值含出处」列锚点成立`, 'DOC_S26');
      ok(rowVerdict(rows[i], i), `⑦ §26 第 ${i + 1} 行共用 rowVerdict 全列通过`, 'DOC_S26');
    }
  }
  // 五行内存变异反向自证:改偏差 / 改判定 / 清空整行 / 改模型取值(V7) / 伪造出处(V8)
  const base = rows[0] || '| x | y | z | 0 | 符合 |';
  const mutants = [
    base.replace(/\| 0 \| 符合 \|/, '| 9 | 符合 |'),
    base.replace(/\| 0 \| 符合 \|/, '| 0 | 偏离 |'),
    base.replace(/\| 0 \| 符合 \|/, '| 待补 | 待补 |'),
    base.replace(LIT_S26_MODEL[0], LIT_S26_MODEL[0].replace('3 档', '9 档')),
    base.replace(LIT_S26_SOURCE[0], '伪造出处 GB 99999'),
  ];
  let caught = 0;
  for (const m of mutants) if (!rowVerdict(m, 0) || m.includes('待补')) caught += 1;
  eq(caught, 5, '⑦ 五行内存变异 5/5 被共用 rowVerdict 检出(含 V7 数值 / V8 出处)', 'DOC_S26');
  const design = read('docs/cockpit-interaction-redesign.md');
  ok(/\| 5t \|/.test(design) && design.includes('alarm-advice.js'), '⑦ 设计文档 5t 行已登记处置建议事实源', 'DOC_DESIGN');
  ok(!/\| 6 \| P2 告警分组 \+ 下钻 \| ⬜ 待执行 \|/.test(design), '⑦ 设计文档 §5 第 6 行已按真实进度回填(不冒充全量完成)', 'DOC_DESIGN');
  const backlog = read('BACKLOG.md');
  ok(backlog.includes('2026-11-14 22:20 U-14 PDCA') && backlog.includes('P2 ⑧ 首子项'),
    '⑦ BACKLOG 已回填本轮完成记录', 'DOC_BACKLOG');
  // 2026-11-27 换据(⑨-3 轮,不削弱):PROGRESS 越 64KB 后历史指针行已迁入
  //   docs/progress-archive.md(原文不改写、零丢失)。取证源由「主文件」扩为「主文件 ∪ 归档」——
  //   判据语义不变(回填的指针与记录仍须逐字存在),只是不再假定一定还在主文件里。
  //   切片边界不受影响:22:20 与 19:45 两段指针在归档中仍按时间升序相邻。
  const progress = read('PROGRESS.md') + '\n' + read('docs/progress-archive.md');
  ok(progress.includes('22:20') && progress.includes('P2 ⑧'), '⑦ PROGRESS 指针与记录已回填', 'DOC_PROGRESS');
  // 2026-11-15 18:13 轮订正(换据不削弱):每轮把旧「当前指针」改标「上一指针」是
  // 文档状态演进的预期行为,旧判据 indexOf('当前指针(2026-11-14 22:20') 会返回 -1
  // 致切片失效、⑤ 项假失败(全量回归首跑 214/1 已暴露)。改为按时间戳正则定位
  // 标题行,判据形态不变(仍按记录边界切片 + 计数逐字检查),并补切片有效性断言
  // 防「恒空切片」假通过 —— 检出力不降反升。
  const p22 = progress.search(/^> \*\*(?:当前|上一)指针\(2026-11-14 22:20 更新\)/m);
  const p1945 = progress.search(/^> \*\*(?:当前|上一)指针\(2026-11-14 19:45 更新\)/m);
  ok(p22 > 0 && p1945 > p22 && p1945 - p22 > 400,
    '⑦ PROGRESS 22:20 / 19:45 指针切片有效(按时间戳定位,防标签演进失效)', 'DOC_S26');
  const briefPath = 'docs/2026-11-14-2220-PDCA-P2-8告警处置建议与优先级分组简报.md';
  ok(fs.existsSync(path.join(ROOT, briefPath)) && read(briefPath).length > 4000,
    '⑦ 本轮简报落盘且 >4000 B', 'DOC_BRIEF');
  // M2 P2-1 防复发:五处文档的纯函数计数须与 ① 段代码实测的 6 个 export function 一致。
  // 按标题 / 记录边界切片(§24 与 21:20 记录里的 kpi-trend「七个纯函数」是正确的历史事实,
  // 不在切片内),避免全文子串误伤。
  const slices = [
    ['params §26', sec26, '六个纯函数', '七个纯函数'],
    ['BACKLOG 22:20 记录',
      backlog.slice(backlog.indexOf('2026-11-14 22:20 U-14 PDCA'), backlog.indexOf('2026-11-14 19:45 U-14 PDCA')),
      '6 个纯函数', '7 个纯函数'],
    ['设计文档 5t 行', design.split('\n').find((l) => l.startsWith('| 5t |')) || '', '6 纯函数', '7 纯函数'],
    ['PROGRESS 22:20 指针',
      progress.slice(p22, p1945),
      '6 纯函数', '7 纯函数'],
    ['本轮简报', read(briefPath), '六个纯函数', '七个纯函数'],
  ];
  for (const [name, text, good, bad] of slices) {
    ok(text.includes(good) && !text.includes(bad), `⑦ ${name} 纯函数计数已订正为 6(防 P2-1 复发)`, 'DOC_S26');
  }
  // 长度下界 + 交付物落盘(防占位清空绕过)
  ok(sec26.length > 1200, '⑦ §26 章节长度下界 >1200 B', 'DOC_S26');
  ok(fs.existsSync(path.join(ROOT, 'scripts/probe-alarm-advice.mjs')), '⑦ 异源真机探针落盘', 'DOC_PROBE');
  ok(fs.existsSync(path.join(ROOT, 'scripts/_attic/_bak-pdca-20261114-2220/MANIFEST.md')),
    '⑦ 备份 MANIFEST 落盘且如实披露范围', 'DOC_BACKUP');
}

section('⑧ 零回归边界:状态机语义核 / 零快捷键 / mesh 0 / 语义层独立');
{
  // ⑧ 关闭态换据(2026-11-16 00:02 轮):按 BACKLOG 20:49 记录 ⑨ 的「跨模块边界
  // 取证 + 守卫换据方案」,产生侧 on/off-delay 计时器须改 src/data/alarm.js,
  // 旧「整文件逐字节一致」判据不再适用。按「换据不削弱」改为语义核逐字节 +
  // 关闭态行为等价(由 scripts/test-alarm-delay.mjs ⑥ 段以改前 oracle 240 帧
  // 逐帧比对承担)+ 启用态另立判据(该守卫 ②⑥ 段),不删弱任何既有断言。
  const oracleSrc = read('scripts/_attic/_bak-pdca-20261114-2220/alarm.js');
  const nowAlarm = read('src/data/alarm.js');
  const srcBlock = oracleSrc.slice(oracleSrc.indexOf('export const ALARM_SOURCES = ['), oracleSrc.indexOf('// ---------- 报警中心'));
  const tail = oracleSrc.slice(oracleSrc.indexOf('  _resolve(ev) {'), oracleSrc.lastIndexOf('}\n'));
  const loop = oracleSrc.slice(oracleSrc.indexOf('    // ① 规则触发/恢复'), oracleSrc.indexOf('    // ② 演示模拟注入'));
  ok(srcBlock.length > 1500 && nowAlarm.includes(srcBlock), '⑧ ALARM_SOURCES 定义块逐字节未改', 'REGRESSION');
  ok(tail.length > 2000 && nowAlarm.includes(tail), '⑧ 公开 API 语义核(_resolve→activeCount)逐字节未改', 'REGRESSION');
  ok(loop.length > 300 && nowAlarm.includes(loop), '⑧ 历史规则触发/恢复循环逐字保留于关闭态分支', 'REGRESSION');
  const resetOld = oracleSrc.slice(oracleSrc.indexOf('  reset() {'), oracleSrc.indexOf('  // 每帧推进'));
  const resetNew = nowAlarm.slice(nowAlarm.indexOf('  reset() {'), nowAlarm.indexOf('  // 每帧推进'));
  const delayLine = '    this._delayState = createAlarmDelayState(); // ⑧ 产生侧 on/off-delay 计时台账(随时钟重置整体清零)\n';
  ok(resetNew.replace(delayLine, '') === resetOld, '⑧ reset() 仅新增一行台账初始化,其余逐字节未改', 'REGRESSION');
  ok(nowAlarm.includes("from '../config/alarm-delay.js'") && nowAlarm.includes('if (!delayCfg || !delayCfg.enabled)'),
    '⑧ 新增事实源接线与关闭态分支真实存在', 'REGRESSION');
  ok(!/eq\(read\('src\/data\/alarm\.js'\), bak/.test(read('scripts/test-alarm-advice.mjs')),
    '⑧ 旧整文件逐字节判据已撤销(改为语义核换据)', 'REGRESSION');
  const bakPalette = read('scripts/_attic/_bak-pdca-20261114-2220/alarm-palette.js');
  eq(read('src/config/alarm-palette.js'), bakPalette, '⑧ 告警等级色事实源逐字节未变', 'REGRESSION');
  const hints = read('scripts/test-shortcut-hints.mjs');
  ok(!/alarm-advice|⑧/.test(hints.slice(hints.indexOf('known') , hints.indexOf('known') + 900)),
    '⑧ 快捷键白名单未新增任何键(零新增快捷键)', 'REGRESSION');
  const ap = read('src/ui/alarm-panel.js');
  ok(!/\bnew THREE\.|new Mesh\(|InstancedMesh\(/.test(ap), '⑧ 面板层零新增几何 / mesh 0', 'REGRESSION');
  const src = read('src/config/alarm-advice.js');
  ok(!/from ['"].*palette|from ['"]three['"]/.test(src), '⑧ 事实源不与任何色板/THREE 硬耦合', 'REGRESSION');
  ok(LIT_KEYS.length === 15 && Object.keys(LIT_FALLBACK).length === 3,
    '⑧ 独立字面量表自身键数稳定(防守卫被稀释)', 'REGRESSION');
}

console.log(`\n通过 ${pass} / 失败 ${fail}`);
if (fail) { console.log('失败标签: ' + [...new Set(labels)].join(', ')); process.exit(1); }
console.log('退出码 0:告警处置建议单一事实源守卫全绿');
