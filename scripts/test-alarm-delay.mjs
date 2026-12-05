// P2 ⑧ 第四子项「产生侧 on/off-delay 抖振抑制计时器」守卫 · 八段
// ----------------------------------------------------------------------------
// ① 独立字面量参数对照(不从产品模块求值后自比)+ 零 import / 零 THREE / 零 DOM
// ② 行为级(on/off 边界、尖峰抑制、回弹清零、关闭态、台账容量、纯函数性)
// ③ 恒空实现注入同一 delayVerdict() 反向自证(≥8 项专属失败)
// ④ 六类 data: URL 变异归因互异 + 跨语义层「改一方而另一方不变」不别名化验证
// ⑤ 产品侧真实消费(去注释代码区八处接线 / 注释伪装 / 恒空切片 8/8 反证)
// ⑥ 关闭态换据:改前备份 alarm.js 作独立 oracle,确定性时序逐帧行为等价
//    + 全量维度补齐 / M5 型尾部污染反证 / 启用态分支变异反证(M2 收口加固)
// ⑦ 文档防漂移四件套(§29 按列精确取值 + 十行出处锚点 + 四行变异 4/4)
// ⑧ 零回归边界:历史语义核逐字节 / 跨模块边界清单 / 三套既有守卫换据不削弱
// 退出码即权威;断言数由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripUiBinding, uiBindingMarkerCounts } from './_lib/mainjs-ui-binding.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const BAK = 'scripts/_attic/_bak-pdca-20261116-0002/';
let pass = 0;
const fails = [];
const labels = new Map();
const ok = (cond, name, label = 'GENERAL') => {
  if (cond) pass += 1;
  else { fails.push(`[${label}] ${name}`); labels.set(label, (labels.get(label) || 0) + 1); }
};
const eq = (a, b, name, label = 'GENERAL') =>
  ok(Object.is(a, b), `${name}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`, label);
const section = (s) => console.log(`\n${s}`);

// 去注释器(带字符串状态,避免 '://' 与字符串伪装成注释/代码)
function stripComments(text) {
  let out = '', i = 0, mode = 'code';
  while (i < text.length) {
    const c = text[i], n = text[i + 1] || '';
    if (mode === 'code') {
      if (c === '/' && n === '/') { mode = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && n === '*') { mode = 'block'; out += '  '; i += 2; continue; }
      if (c === "'" || c === '"' || c === '`') { mode = c; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (mode === 'line') { if (c === '\n') { mode = 'code'; out += '\n'; } else out += ' '; i += 1; continue; }
    if (mode === 'block') {
      if (c === '*' && n === '/') { mode = 'code'; out += '  '; i += 2; continue; }
      out += c === '\n' ? '\n' : ' '; i += 1; continue;
    }
    if (c === '\\') { out += c + n; i += 2; continue; }
    if (c === mode) { mode = 'code'; out += c; i += 1; continue; }
    out += c === '\n' ? '\n' : c; i += 1;
  }
  return out;
}
function stripStrings(text) {
  let out = '', i = 0, q = '';
  while (i < text.length) {
    const c = text[i], n = text[i + 1] || '';
    if (!q) {
      if (c === "'" || c === '"' || c === '`') { q = c; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (c === '\\') { out += '  '; i += 2; continue; }
    if (c === q) { q = ''; out += c; i += 1; continue; }
    out += c === '\n' ? '\n' : ' '; i += 1;
  }
  return out;
}

const SRC = read('src/config/alarm-delay.js');
const mod = await import('../src/config/alarm-delay.js');
const url = (s) => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');

section('① 独立字面量参数对照 + 零 import / 零 THREE / 零 DOM');
{
  // 独立字面量:不从产品模块求值后自比
  const LIT = Object.freeze({ onSec: 2, offSec: 3, enabled: true, maxTracked: 24 });
  const DEC = Object.freeze(['idle', 'hold', 'raise', 'clear']);
  eq(Object.keys(mod.ALARM_DELAY_SPEC).length, 4, '① 规格恰 4 键', 'SPEC');
  for (const k of Object.keys(LIT)) eq(mod.ALARM_DELAY_SPEC[k], LIT[k], `① 规格 ${k} 逐位相等`, 'SPEC');
  ok(Object.isFrozen(mod.ALARM_DELAY_SPEC), '① 规格顶层冻结', 'SPEC');
  ok(Object.isFrozen(mod.ALARM_DELAY_DECISIONS) &&
    DEC.every((d, i) => mod.ALARM_DELAY_DECISIONS[i] === d) && mod.ALARM_DELAY_DECISIONS.length === 4,
    '① 决策词表独立声明且冻结', 'DECISION');
  const spec = mod.alarmDelaySpec();
  ok(Object.isFrozen(spec) && spec.onSec === 2 && spec.offSec === 3 && spec.enabled === true && spec.maxTracked === 24,
    '① 规格快照四键精确', 'SPEC');
  const bad = mod.alarmDelaySpec({ onSec: NaN, offSec: -1, maxTracked: 0, enabled: false });
  ok(bad.onSec === 2 && bad.offSec === 3 && bad.maxTracked === 24 && bad.enabled === false,
    '① 非法 override 回退冻结规格(零 NaN)', 'SPEC');
  const ov = mod.alarmDelaySpec({ onSec: 5, offSec: 7, maxTracked: 3 });
  ok(ov.onSec === 5 && ov.offSec === 7 && ov.maxTracked === 3, '① 合法 override 真实生效', 'SPEC');
  eq(Object.keys(mod).length, 8, '① 导出恰 8 个符号', 'API');
  const EXPORTS = ['ALARM_DELAY_SPEC', 'ALARM_DELAY_DECISIONS', 'alarmDelaySpec',
    'createAlarmDelayState', 'alarmDelayKeyOf', 'stepAlarmDelay', 'alarmDelayPhaseOf', 'alarmDelayStats'];
  for (const k of EXPORTS) ok(k in mod, `① 导出 ${k} 存在`, 'API');
  const code = stripStrings(stripComments(SRC));
  ok(!/\bimport\s|\brequire\s*\(|\bexport\s+\*|from\s+['"]/.test(code),
    '① 代码区零静态 import / 动态 import() / require / re-export', 'PURITY');
  ok(!/\bnew THREE\.|\bdocument\.|\bwindow\.|\bnavigator\.|from ['"]three['"]/.test(code),
    '① 代码区零 THREE / 零 DOM', 'PURITY');
  ok(!/from\s+['"].*palette|from\s+['"].*alarm-(advice|debounce|grouping)/.test(code),
    '① 不 import 任何色板 / 其它语义层(§16.5)', 'PURITY');
}

// 共用判据:恒空实现 / 变异 / 真实模块使用同一函数,防自证恒真
function delayVerdict(m) {
  const bad = new Set();
  const call = (fn, ...a) => { try { return typeof fn === 'function' ? fn(...a) : null; } catch { return null; } };
  const S = m.ALARM_DELAY_SPEC || {};
  if (!(S.onSec === 2 && S.offSec === 3 && S.enabled === true && S.maxTracked === 24 &&
    Object.isFrozen(m.ALARM_DELAY_SPEC))) bad.add('SPEC');
  const spec = call(m.alarmDelaySpec) || {};
  if (!(spec.onSec === 2 && spec.offSec === 3)) bad.add('SPEC_SNAPSHOT');
  // P1 尖峰:on 计时中 → 下一帧条件消失即清零,不产生任何事件
  const r1 = call(m.stepAlarmDelay, {}, 'k', true, false, 0.1, {}) || {};
  if (!(r1.decision === 'idle' && r1.onHeld > 0)) bad.add('ON_PENDING');
  const r2 = call(m.stepAlarmDelay, r1.state || {}, 'k', false, false, 0.1, {}) || {};
  if (!(r2.decision === 'idle' && (r2.state || {}).k === undefined)) bad.add('SPIKE_SUPPRESS');
  const one = call(m.stepAlarmDelay, {}, 'k', true, false, 0.1, {}) || {};
  if (one.decision === 'raise') bad.add('NO_IMMEDIATE_DEFAULT');
  // P2 on-delay 边界:连续 2 仿真秒才产生
  let st = {}, d = '';
  for (let i = 0; i < 20; i++) { const x = call(m.stepAlarmDelay, st, 'k', true, false, 0.1, {}) || {}; st = x.state || st; d = x.decision; }
  if (d !== 'raise') bad.add('ON_WINDOW');
  // P3 off-delay 边界:连续 3 仿真秒才恢复
  st = {}; d = '';
  for (let i = 0; i < 30; i++) { const x = call(m.stepAlarmDelay, st, 'k', false, true, 0.1, {}) || {}; st = x.state || st; d = x.decision; }
  if (d !== 'clear') bad.add('OFF_WINDOW');
  // P4 关闭态即时决策(换据不削弱)
  const off = call(m.stepAlarmDelay, {}, 'k', true, false, 0.1, { enabled: false }) || {};
  if (off.decision !== 'raise') bad.add('DISABLED');
  // P5 纯函数性:入参台账不被改写
  const s0 = { k: { on: 0.5, off: 0 } };
  call(m.stepAlarmDelay, s0, 'k', true, false, 0.1, {});
  if (!(s0.k.on === 0.5)) bad.add('PURE');
  // P6 归一键 / 阶段 / 统计
  if (call(m.alarmDelayKeyOf, '  k  ') !== 'k' || call(m.alarmDelayKeyOf, 5) !== '') bad.add('KEY');
  if (call(m.alarmDelayPhaseOf, { k: { on: 1, off: 0 } }, 'k') !== 'on') bad.add('PHASE');
  const stats = call(m.alarmDelayStats, { k: { on: 1, off: 0 } }, {}) || {};
  if (!(stats.tracked === 1 && stats.onPending === 1 && stats.onSec === 2 && Array.isArray(stats.phases))) bad.add('STATS');
  // P7 容量上限:maxTracked=2 时第三键淘汰最早
  let cap = {};
  for (const k of ['a', 'b', 'c']) { const x = call(m.stepAlarmDelay, cap, k, true, false, 0.1, { maxTracked: 2 }) || {}; cap = x.state || cap; }
  if (Object.keys(cap).length !== 2 || cap.a !== undefined) bad.add('CAPACITY');
  return bad;
}

section('② 行为级:on / off 边界、尖峰抑制、回弹清零、关闭态、统计');
{
  const empty = delayVerdict(mod);
  eq(empty.size, 0, '② 真实事实源通过共用 delayVerdict 全部判据', 'BEHAVIOR');
  const S = { onSec: 2, offSec: 3 };
  // 边界以独立字面量钉死,不用产品常量自比
  let st = {}, last;
  for (let i = 0; i < 19; i++) last = mod.stepAlarmDelay(st, 'k', true, false, 0.1, S), st = last.state;
  eq(last.onHeld > 1.9 && last.onHeld < 2, true, '② 累计 1.9 仿真秒未达 onSec', 'BOUNDARY');
  eq(last.decision, 'idle', '② onSec−ε 不产生事件', 'BOUNDARY');
  eq(mod.stepAlarmDelay(st, 'k', true, false, 0.1, S).decision, 'raise', '② onSec 恰好产生事件', 'BOUNDARY');
  st = {};
  for (let i = 0; i < 29; i++) last = mod.stepAlarmDelay(st, 'k', false, true, 0.1, S), st = last.state;
  eq(last.offHeld > 2.9 && last.offHeld < 3, true, '② 累计 2.9 仿真秒未达 offSec', 'BOUNDARY');
  eq(last.decision, 'idle', '② offSec−ε 不恢复', 'BOUNDARY');
  eq(mod.stepAlarmDelay(st, 'k', false, true, 0.1, S).decision, 'clear', '② offSec 恰好允许恢复', 'BOUNDARY');
  // 回弹:off 计时清零且不产生第二条
  st = {};
  for (let i = 0; i < 10; i++) st = mod.stepAlarmDelay(st, 'k', false, true, 0.1, S).state;
  const re = mod.stepAlarmDelay(st, 'k', true, true, 0.1, S);
  eq(re.decision, 'idle', '② 条件回弹不产生新事件', 'REBOUND');
  eq(re.onHeld, 0, '② 回弹后 on 计时清零', 'REBOUND');
  eq(re.offHeld, 0, '② 回弹后 off 计时清零', 'REBOUND');
  // δ≤0 / NaN 不累计
  const z = mod.stepAlarmDelay({}, 'k', true, false, 0, S);
  eq(z.onHeld, 0, '② δ=0 不累计计时', 'BOUNDARY');
  const n = mod.stepAlarmDelay({}, 'k', true, false, NaN, S);
  eq(n.onHeld, 0, '② δ=NaN 不累计(无 NaN 污染台账)', 'BOUNDARY');
  // 台账统计逐键精确
  const stats = mod.alarmDelayStats({ a: { on: 1, off: 0 }, b: { on: 0, off: 2 } }, {});
  eq(stats.tracked, 2, '② 统计 tracked', 'STATS');
  eq(stats.onPending, 1, '② 统计 onPending', 'STATS');
  eq(stats.offPending, 1, '② 统计 offPending', 'STATS');
  eq(JSON.stringify(stats.phases), JSON.stringify([['a', 'on'], ['b', 'off']]), '② 阶段表精确', 'STATS');
}

section('③ 恒空实现注入同一 delayVerdict() 反向自证');
{
  const EMPTY_IMPL = {
    ALARM_DELAY_SPEC: {}, ALARM_DELAY_DECISIONS: [],
    alarmDelaySpec: () => ({}), createAlarmDelayState: () => ({}),
    alarmDelayKeyOf: () => '', stepAlarmDelay: (state) => ({ state, decision: 'idle', onHeld: 0, offHeld: 0 }),
    alarmDelayPhaseOf: () => 'idle', alarmDelayStats: () => ({}),
  };
  const bad = delayVerdict(EMPTY_IMPL);
  ok(bad.size >= 8, `③ 恒空实现产 ≥8 项专属失败(实际 ${bad.size}: ${[...bad].join(',')})`, 'SELF_PROOF');
  for (const tag of ['SPEC', 'SPEC_SNAPSHOT', 'ON_PENDING', 'ON_WINDOW', 'OFF_WINDOW', 'DISABLED', 'STATS', 'KEY']) {
    ok(bad.has(tag), `③ 恒空实现命中 ${tag}`, 'SELF_PROOF');
  }
  ok(bad.has('PHASE'), '③ 恒空实现命中 PHASE', 'SELF_PROOF');
}

section('④ 六类 data: URL 变异归因互异 + 跨语义层不别名化');
{
  const VARIANTS = [
    ['V_ON', 'if (on >= spec.onSec)', 'if (on >= spec.onSec * 10)', 'ON_WINDOW'],
    ['V_OFF', 'if (off >= spec.offSec)', 'if (off >= spec.offSec * 10)', 'OFF_WINDOW'],
    ['V_DISABLE', 'enabled: o.enabled === undefined ? ALARM_DELAY_SPEC.enabled : !!o.enabled,', 'enabled: false,', 'NO_IMMEDIATE_DEFAULT'],
    ['V_STATS', 'tracked: keys.length,', 'tracked: 0,', 'STATS'],
    ['V_PURE', 'const next = { ...base };', 'Object.assign(base, { k: { on, off } }); const next = base;', 'PURE'],
    ['V_KEY', "return typeof id === 'string' ? id.trim() : '';", "return typeof id === 'string' ? id : '';", 'KEY'],
  ];
  const sets = [];
  for (const [tag, from, to, expected] of VARIANTS) {
    ok(SRC.includes(from), `④ ${tag} 变异锚点存在`, 'MUTATION');
    let m = null;
    try { m = await import(url(SRC.replace(from, to))); } catch { /* 交由判据失败归因 */ }
    const bad = m ? delayVerdict(m) : new Set(['LOAD_FAIL']);
    ok(bad.has(expected), `④ ${tag} 命中专属标签 ${expected}(实际 ${[...bad].join(',')})`, 'MUTATION');
    sets.push([tag, [...bad].sort().join('|')]);
  }
  const uniq = new Set(sets.map(([, s]) => s));
  eq(uniq.size, sets.length, '④ 六类变异归因集合两两互异', 'MUTATION');
  // 「改一方而另一方不变」:改本层 onSec,去抖显示层窗口仍为 60(不别名化)
  const mutated = await import(url(SRC.replace('onSec: 2,', 'onSec: 9,')));
  eq(mutated.ALARM_DELAY_SPEC.onSec, 9, '④ 本层 onSec 已被改写', 'NO_ALIAS');
  const debounce = await import('../src/config/alarm-debounce.js');
  const debounceSrc = read('src/config/alarm-debounce.js');
  ok(debounce.ALARM_DEBOUNCE_SPEC.windowSec === 60 && debounceSrc.includes('windowSec: 60'),
    '④ 改本层而 §27 显示层 windowSec=60 不变(不别名化)', 'NO_ALIAS');
  ok(!debounceSrc.includes('alarm-delay') && !debounceSrc.includes('ALARM_DELAY_SPEC'),
    '④ 显示层事实源不引用产生层(§16.5 语义层独立)', 'NO_ALIAS');
}

// 共用产品侧消费判据:去注释代码区,注释伪装 / 恒空切片必须全失败
const CONSUME = [
  "from '../config/alarm-delay.js'", 'const delayCfg = this.cfg.delay || null;',
  'if (!delayCfg || !delayCfg.enabled)', 'alarmDelaySpec(delayCfg)',
  'stepAlarmDelay(this._delayState, key, hit, !!ev, delta, spec)', 'this._delayState = step.state',
  'alarmDelayKeyOf(src.id)', 'createAlarmDelayState()', 'alarmDelayStats(', 'delayStats()',
];
function consumeVerdict(text) {
  // 只去注释、保留字符串内容:接线锚点本身含 import 路径字符串字面量,
  // 若连字符串一起清空会把真实 import 误判为缺失(守卫自身缺陷,首跑已暴露)。
  const code = stripComments(text);
  return CONSUME.filter((a) => !code.includes(a));
}
section('⑤ 产品侧真实消费(去注释代码区 / 注释伪装 / 恒空切片反证)');
{
  const alarmSrc = read('src/data/alarm.js');
  const missing = consumeVerdict(alarmSrc);
  eq(missing.length, 0, `⑤ 十处真实消费全部命中(缺 ${missing.join(' / ')})`, 'CONSUME');
  const empty = consumeVerdict('');
  eq(empty.length, CONSUME.length, '⑤ 恒空切片 10/10 失败(非空恒真反证)', 'CONSUME');
  const fake = CONSUME.map((a) => `// ${a}`).join('\n');
  eq(consumeVerdict(fake).length, CONSUME.length, '⑤ 注释伪装 10/10 失败', 'CONSUME');
  const simSrc = read('src/config/simulation-config.js');
  ok(stripComments(simSrc).includes('delay: { enabled: true }'), '⑤ SIM.alarm.delay 启用开关真实落盘', 'CONSUME');
  ok(!/onSec\s*:\s*2|offSec\s*:\s*3/.test(simSrc.slice(simSrc.indexOf('  alarm: {'), simSrc.indexOf('  alarm: {') + 1400)),
    '⑤ 秒数不散落在 SIM.alarm(唯一事实源在 alarm-delay.js)', 'CONSUME');
  const ac = new (await import('../src/data/alarm.js')).AlarmCenter({ hold: 1, simFirst: 999, listMax: 6 }, { seed: 1 });
  ok(ac.delayStats().enabled === false && ac.delayStats().tracked === 0,
    '⑤ 关闭态 delayStats 如实上报 enabled=false(不伪装启用)', 'CONSUME');
}

section('⑥ 关闭态换据:改前备份 oracle 逐帧行为等价 + 启用态端到端');
{
  const bakSrc = read(BAK + 'alarm.js');
  const MULBERRY = `function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}`;
  const oracleSrc = bakSrc.replace(/import \{ mulberry32 \} from '\.\/kpi\.js';/, MULBERRY);
  ok(oracleSrc !== bakSrc && !oracleSrc.includes("from './kpi.js'"), '⑥ oracle 已注入独立等价 RNG', 'ORACLE');
  const oracle = await import(url(oracleSrc));
  const now = await import('../src/data/alarm.js');
  const cfg = { hold: 1, simFirst: 10, simEvery: 3, simHold: 2, maxEvents: 8, listMax: 6 };
  // M2 收口加固(2026-11-16 03:26,红队 A1-7 / M5):原判据只比 snapshot()
  // (events 前 listMax=6 条)/ activeCount / latestActive 三维度。独立复算实测
  // 240 帧中有 213 帧 B.events.length>6,把索引 ≥6 的旧事件 text 污染后三维度
  // 仍 equal=true(mutB=1 / mutA=0) —— 对比维度缺失属实。按「换据不削弱」
  // 增加全量事件与内部台账维度,不改关闭态语义、不扩大产品改动面。
  const fullState = (c) => JSON.stringify({
    events: c.events,
    nextSimAt: c.nextSimAt,
    seq: c._seq,
    bySrc: [...c._bySrc.keys()],
    lastTriggerAt: [...c._lastTriggerAt.entries()],
  });
  // 共用 240 帧对比函数:合法基准 / M5 型变异使用同一判据集(防自证恒真)
  const compareFrames = (BCls) => {
    const A = new oracle.AlarmCenter({ ...cfg }, { seed: 42 });
    const B = new BCls({ ...cfg }, { seed: 42 });
    let legacy = true, full = true, framesGt6 = 0, maxEv = 0;
    for (let i = 0; i < 240; i++) {
      const raw = i % 37 === 0 ? { tempOver: 1 } : (i % 53 === 0 ? { waiting: 1, mistPct: 20, workCount: 1 } : {});
      A.update(1, { devRaw: raw }); B.update(1, { devRaw: raw });
      if (B.events.length > 6) framesGt6 += 1;
      maxEv = Math.max(maxEv, B.events.length);
      if (JSON.stringify(A.snapshot()) !== JSON.stringify(B.snapshot()) ||
        A.activeCount() !== B.activeCount() ||
        JSON.stringify(A.latestActive()) !== JSON.stringify(B.latestActive())) legacy = false;
      if (fullState(A) !== fullState(B)) full = false;
    }
    return { A, B, legacy, full, framesGt6, maxEv };
  };
  const base = compareFrames(now.AlarmCenter);
  const A = base.A, B = base.B;
  ok(base.legacy, '⑥ 关闭态 240 帧快照 / activeCount / latestActive 逐帧与改前 oracle 完全一致', 'ORACLE');
  ok(base.legacy && base.full,
    '⑥ 关闭态 240 帧全量 events / nextSimAt / _seq / _bySrc / _lastTriggerAt 亦逐帧一致(维度补齐)', 'ORACLE');
  ok(base.framesGt6 > 100 && base.maxEv > 6,
    `⑥ 取证:确有 ${base.framesGt6} 帧全量 events>listMax、峰值 ${base.maxEv}(旧三维度切片盲区真实存在)`, 'ORACLE');

  // M5 型内存变异反证:把现版 alarm.js 两条依赖内联成自包含 data: URL 模块,
  // 在 update() 末尾污染索引 ≥6 的旧事件 text。旧三维度判据应无感、新增全量
  // 维度必须检出 —— 「合法基准被接受 + 单类变异被拒」的换据不削弱反证。
  const nowSrc = read('src/data/alarm.js');
  const delayInlined = SRC.replace(/^export /gm, '');
  const selfContained = (variant) => {
    let s = nowSrc
      .replace(/import \{ mulberry32 \} from '\.\/kpi\.js';/, MULBERRY)
      .replace(/import \{[^}\n]*\} from '\.\.\/config\/alarm-delay\.js';[^\n]*/, () => delayInlined);
    if (variant) s = variant(s);
    return s;
  };
  const bClean = selfContained(null);
  ok(!/^import /m.test(bClean) && bClean.includes('function stepAlarmDelay('),
    '⑥ 自包含变体已内联两条依赖且无残留静态 import', 'ORACLE');
  const TAIL_ANCHOR = '    for (const ev of due) this._resolve(ev);\n    return this;';
  const m5Src = selfContained((s) => s.replace(TAIL_ANCHOR,
    '    for (const ev of due) this._resolve(ev);\n' +
    "    if (this.events.length > 6) this.events[this.events.length - 1].text += '[MUT]';\n" +
    '    return this;'));
  ok(nowSrc.includes(TAIL_ANCHOR) && m5Src !== bClean && m5Src.includes("'[MUT]'"),
    '⑥ M5 型变异锚点有效且已生效', 'ORACLE');
  const m5 = compareFrames((await import(url(m5Src))).AlarmCenter);
  ok(m5.legacy === true, '⑥ M5 型尾部污染在旧三维度判据下无感(红队 A1-7 反例复现)', 'ORACLE');
  ok(m5.full === false, '⑥ 新增全量维度检出 M5 型尾部污染(换据不削弱反证)', 'ORACLE');
  ok(m5.B.events.some((e) => String(e.text).includes('[MUT]')) &&
    !m5.A.events.some((e) => String(e.text).includes('[MUT]')),
    '⑥ M5 污染只落 B 侧全量 events 尾部,A 侧 oracle 干净', 'ORACLE');

  A.inject({ id: 'edge_chipping', device: 'edging', name: '磨边崩边', level: 'warn', text: 'x' });
  B.inject({ id: 'edge_chipping', device: 'edging', name: '磨边崩边', level: 'warn', text: 'x' });
  ok(JSON.stringify(A.snapshot()) === JSON.stringify(B.snapshot()), '⑥ 关闭态 inject 逐位一致', 'ORACLE');
  A.ackAll(); B.ackAll();
  ok(JSON.stringify(A.snapshot()) === JSON.stringify(B.snapshot()), '⑥ 关闭态 ackAll 逐位一致', 'ORACLE');
  A.reset(); B.reset();
  ok(JSON.stringify(A.snapshot()) === JSON.stringify(B.snapshot()), '⑥ 关闭态 reset 逐位一致', 'ORACLE');
  ok(B.delayStats().enabled === false, '⑥ 关闭态台账未被启用态逻辑污染', 'ORACLE');

  // M2 收口加固(2026-11-16 03:26,红队 A1-5 / A1-6 / A3-3):原 ⑥ 段后半是一组
  // 产品自证 eq(),无法证明「改坏启用态分支时会被拒」。按 ④ 段 VARIANTS 同形态
  // 抽成共用 enabledVerdict():合法基准须全绿,单分支变异须精确命中对应标签。
  const ENABLED_TAGS = ['SPIKE', 'SPIKE_STATS', 'ON_DELAY', 'ACTIVE', 'OFF_HOLD',
    'OFF_PENDING', 'REBOUND', 'RECOVER', 'INJECT_IMMEDIATE', 'SIM_SOURCE', 'MINGAP'];
  const enabledVerdict = (Cls) => {
    const bad = new Set();
    const enabled = { ...cfg, delay: { enabled: true } };
    const C = new Cls(enabled, { seed: 7 });
    C.update(0.1, { devRaw: { tempOver: 1 } }); C.update(0.1, { devRaw: {} });
    if (C.snapshot().total !== 0) bad.add('SPIKE');
    if (C.delayStats().tracked !== 0) bad.add('SPIKE_STATS');
    for (let i = 0; i < 20; i++) C.update(0.1, { devRaw: { tempOver: 1 } });
    if (C.snapshot().total !== 1) bad.add('ON_DELAY');
    if (C.activeCount() !== 1) bad.add('ACTIVE');
    for (let i = 0; i < 10; i++) C.update(0.1, { devRaw: {} });
    if (C.snapshot().events[0]?.state !== 'active') bad.add('OFF_HOLD');
    if (C.delayStats().offPending !== 1) bad.add('OFF_PENDING');
    for (let i = 0; i < 10; i++) C.update(0.1, { devRaw: { tempOver: 1 } });
    if (C.snapshot().total !== 1) bad.add('REBOUND');
    for (let i = 0; i < 30; i++) C.update(0.1, { devRaw: {} });
    if (C.snapshot().events[0]?.state !== 'resolved') bad.add('RECOVER');
    // 离散异常 inject() 与演示模拟源不延时(适用范围边界)
    const D = new Cls(enabled, { seed: 9 });
    const inj = D.inject({ id: 'estop', device: 'furnace', name: '急停', level: 'alarm', text: 'x' });
    if (!(!!inj && inj.state === 'active')) bad.add('INJECT_IMMEDIATE');
    for (let i = 0; i < 12; i++) D.update(1, { devRaw: {} });
    if (!D.snapshot().events.some((e) => e.sim)) bad.add('SIM_SOURCE');
    // minGap 并联保留
    const E = new Cls({ ...enabled, hold: 1 }, { seed: 11 });
    for (let i = 0; i < 20; i++) E.update(0.1, { devRaw: { workCount: 1, mistPct: 20 } });
    for (let i = 0; i < 40; i++) E.update(0.1, { devRaw: {} });
    for (let i = 0; i < 20; i++) E.update(0.1, { devRaw: { workCount: 1, mistPct: 20 } });
    if (E.snapshot().events.filter((e) => e.sourceId === 'mistLow').length !== 1) bad.add('MINGAP');
    return bad;
  };
  const realBad = enabledVerdict(now.AlarmCenter);
  eq(realBad.size, 0, `⑥ 启用态合法基准 ${ENABLED_TAGS.length} 项行为判据全通过`, 'ENABLED');
  for (const tag of ENABLED_TAGS) ok(!realBad.has(tag), `⑥ 启用态 ${tag} 判据通过`, 'ENABLED');
  const V_ENABLED = [
    ['V_RAISE', "if (step.decision === 'raise') {", 'if (false) {', 'ON_DELAY'],
    ['V_CLEAR', "} else if (step.decision === 'clear' && ev && this.simT - ev.time > this.cfg.hold) {",
      '} else if (false) {', 'RECOVER'],
  ];
  for (const [tag, from, to, expect] of V_ENABLED) {
    ok(nowSrc.includes(from), `⑥ ${tag} 变异锚点存在`, 'ENABLED');
    let vBad = new Set(['LOAD_FAIL']);
    try {
      vBad = enabledVerdict((await import(url(selfContained((s) => s.replace(from, to))))).AlarmCenter);
    } catch { /* 归因交由判据,不吞掉失败 */ }
    ok(vBad.has(expect),
      `⑥ ${tag} 启用态分支改坏被 ${expect} 判据检出(实际 ${[...vBad].join(',')})`, 'ENABLED');
  }
}

section('⑦ 文档防漂移四件套(§29 按列精确取值 + 十行出处锚点 + 四行变异 4/4)');
{
  const params = read('docs/authenticity-params.md');
  const s29 = params.indexOf('### 29.');
  const s29End = params.indexOf('\n### ', s29 + 1);
  // §29 为当前末节时允许切到文件末尾;若后续新增 §30 则按同级标题截断
  ok(s29 > 0 && (s29End === -1 || s29End > s29), '⑦ §29 章节切片有效(末节 / 按下一节标题截断)', 'DOC_S29');
  const body = params.slice(s29, s29End > 0 ? s29End : params.length);
  const rows = body.split('\n').filter((l) => /^\|/.test(l) && !/^\| ---/.test(l) && !/^\| 参数/.test(l));
  const EXPECTED = [
    ['on-delay 窗口', '2 仿真秒连续命中'],
    ['off-delay 窗口', '3 仿真秒连续消失'],
    ['触发判据', 'onSec−ε 不产生 / onSec 产生'],
    ['恢复判据', 'offSec−ε 不恢复 / offSec 恢复'],
    ['条件回弹', 'off 计时归零、事件不增'],
    ['并列保持口径', '两判据皆满足才恢复'],
    ['同源防刷屏', 'minGap 并联保留'],
    ['适用范围', '仅带 trigger 的 6 规则源;inject/模拟源不延时'],
    ['关闭态换据', '缺省/enabled:false 历史路径逐字保留'],
    ['台账上限', 'maxTracked 24 键,超出淘汰最早'],
  ];
  // M2 收口加固(2026-11-16 03:26,红队 A4-2 / D′):原 rowVerdict 对「真实值含
  // 出处」列只有 cols[1].length > 0 一条约束,实测把该列换成「伪造出处
  // GB 99999-XXXX」后仍判 true(仅清空才 false),属防复发失守 —— 三套既有
  // 守卫早有 LIT_S26/27/28_SOURCE 逐行锚点,本守卫 00:02 轮退回弱形态。
  // 按同形态补十行独立出处锚点 + 逐行断言 + 伪造出处变异反证;旧三条变异
  // 判据一条不删,仅补传对应锚点(换据不削弱,且避免 src 缺失造成假通过)。
  const LIT_S29_SOURCE = [
    'SIM.alarm.hold 6 s 的 1/3', 'SIM.alarm.hold 6 s 的 1/2',
    'ISA-18.2', 'IEC 62682', '抖振抑制',
    'cfg.hold', 'minGap 30 / 40 s', '离散事件',
    '换据不削弱', 'ALARM_SOURCES 9 源',
  ];
  const colsOf = (l) => l.split('|').slice(1, -1).map((c) => c.trim());
  const rowVerdict = (line, exp, src) => {
    if (!line || !/^\|/.test(line)) return false;
    const cols = colsOf(line);
    return cols.length === 5 && cols[0] === exp[0] && cols[2] === exp[1] &&
      cols[3] === '0' && cols[4] === '符合' && cols[1].includes(src);
  };
  eq(rows.length, 10, '⑦ §29 参数对照表恰 10 行', 'DOC_S29');
  for (let i = 0; i < EXPECTED.length; i++) {
    ok(rowVerdict(rows[i], EXPECTED[i], LIT_S29_SOURCE[i]),
      `⑦ §29 第 ${i + 1} 行按列精确取值(参数/出处/模型取值/偏差/判定)`, 'DOC_S29');
    ok((rows[i] || '').length > 0 && colsOf(rows[i])[1].includes(LIT_S29_SOURCE[i]),
      `⑦ §29 第 ${i + 1} 行「真实值含出处」列独立锚点成立`, 'DOC_S29');
  }
  ok(LIT_S29_SOURCE.every((s) => s.length > 0) && new Set(LIT_S29_SOURCE).size === 10,
    '⑦ 十行出处锚点非空且互异(防悬空登记值)', 'DOC_S29');
  ok(!rowVerdict(rows[0], ['on-delay 窗口', '999 仿真秒'], LIT_S29_SOURCE[0]),
    '⑦ 行变异 A(模型取值改写)被拒', 'DOC_S29');
  ok(!rowVerdict((rows[1] || '').replace('| 0 |', '| 9 |'), EXPECTED[1], LIT_S29_SOURCE[1]),
    '⑦ 行变异 B(偏差列改写)被拒', 'DOC_S29');
  ok(!rowVerdict((rows[2] || '').replace('| 符合 |', '| 偏离 |'), EXPECTED[2], LIT_S29_SOURCE[2]),
    '⑦ 行变异 C(判定列改写)被拒', 'DOC_S29');
  ok(!rowVerdict((rows[0] || '').replace('SIM.alarm.hold 6 s 的 1/3 且 > 单帧 delta 上限',
    '伪造出处 GB 99999-XXXX'), EXPECTED[0], LIT_S29_SOURCE[0]),
    '⑦ 行变异 D(真实值列换伪造出处)被拒 —— 红队 A4-2 反证', 'DOC_S29');

  const design = read('docs/cockpit-interaction-redesign.md');
  ok(design.includes('| 5w |') && design.includes('产生侧 on/off-delay 抖振抑制计时器') &&
    design.includes('2026-11-16 00:02'), '⑦ 设计文档 5w 行已回填', 'DOC_DESIGN');
  ok(/\|\s*6\s*\|.*产生侧 on\/off-delay 计时器已落地/.test(design),
    '⑦ 设计文档第 6 行按真实进度回填', 'DOC_DESIGN');
  const backlog = read('BACKLOG.md');
  ok(backlog.includes('2026-11-16 00:02 U-14 PDCA') && backlog.includes('产生侧 on/off-delay 抖振抑制计时器'),
    '⑦ BACKLOG 完成记录已回填', 'DOC_BACKLOG');
  // 2026-11-27 换据(不削弱):PROGRESS 越 64KB 后历史指针行按既定机制迁入
  //   docs/progress-archive.md(原文不改写、零丢失);取证源扩为「主文件 ∪ 归档」,
  //   判据语义不变(该轮指针与 on/off-delay 锚点仍须逐字存在)。
  const progress = read('PROGRESS.md') + '\n' + read('docs/progress-archive.md');
  // 2026-11-16 02:52 轮换据(不削弱):旧判据用「当前指针(2026-11-16 00:02 更新)」
  // 字面量锚点,而每轮把上一轮「当前指针」改标「上一指针」是文档状态演进的预期
  // 行为(18:13 / 20:49 两轮已就同形态缺陷订正过)。改为按时间戳正则定位该行,
  // 判据形态不变:仍要求 00:02 指针行存在且本行含 on/off-delay。
  const ptr00 = progress.split('\n').find((l) =>
    /^>\s\*\*(当前|上一)指针\(2026-11-16 00:02 更新\)\*\*/.test(l)) || '';
  ok(ptr00.length > 0 && ptr00.includes('on/off-delay'),
    '⑦ PROGRESS 00:02 指针行存在且含 on/off-delay(按时间戳定位,防标签演进失效)', 'DOC_PROGRESS');
  const brief = 'docs/2026-11-16-0002-PDCA-P2-8产生侧on-off-delay抖振抑制计时器简报.md';
  ok(fs.existsSync(path.join(ROOT, brief)) && fs.statSync(path.join(ROOT, brief)).size > 4000,
    '⑦ 本轮简报落盘且 >4000 B', 'DOC_BRIEF');
  ok(fs.existsSync(path.join(ROOT, BAK, 'MANIFEST.md')) &&
    read(BAK + 'MANIFEST.md').includes('21 份改前原件'), '⑦ 备份 MANIFEST 如实披露范围', 'DOC_BACKUP');
}

section('⑧ 零回归边界:历史语义核逐字节 / 跨模块清单 / 三套守卫换据不削弱');
{
  const bak = read(BAK + 'alarm.js');
  const now = read('src/data/alarm.js');
  const srcBlock = bak.slice(bak.indexOf('export const ALARM_SOURCES = ['), bak.indexOf('// ---------- 报警中心'));
  const tail = bak.slice(bak.indexOf('  _resolve(ev) {'), bak.lastIndexOf('}\n'));
  const loop = bak.slice(bak.indexOf('    // ① 规则触发/恢复'), bak.indexOf('    // ② 演示模拟注入'));
  ok(srcBlock.length > 1500 && now.includes(srcBlock), '⑧ ALARM_SOURCES 定义块逐字节未改', 'KERNEL');
  ok(tail.length > 2000 && now.includes(tail), '⑧ 公开 API 语义核(_resolve→activeCount)逐字节未改', 'KERNEL');
  ok(loop.length > 300 && now.includes(loop), '⑧ 历史规则触发/恢复循环逐字保留于关闭态分支', 'KERNEL');
  const resetOld = bak.slice(bak.indexOf('  reset() {'), bak.indexOf('  // 每帧推进'));
  const resetNew = now.slice(now.indexOf('  reset() {'), now.indexOf('  // 每帧推进'));
  const delayLine = '    this._delayState = createAlarmDelayState(); // ⑧ 产生侧 on/off-delay 计时台账(随时钟重置整体清零)\n';
  ok(resetNew.replace(delayLine, '') === resetOld && resetNew.split('\n').length === resetOld.split('\n').length + 1,
    '⑧ reset() 仅新增一行台账初始化,其余逐字节未改', 'KERNEL');
  const headOld = bak.slice(0, bak.indexOf('// ---------- 报警中心'));
  const headNew = now.slice(0, now.indexOf('// ---------- 报警中心'));
  const imp = "import { alarmDelaySpec, alarmDelayKeyOf, stepAlarmDelay, alarmDelayStats, createAlarmDelayState } from '../config/alarm-delay.js'; // ⑧ 产生侧 on/off-delay 抖振抑制计时器(零 THREE/DOM 事实源)\n";
  ok(headNew.replace(imp, '') === headOld, '⑧ 文件头仅新增一条事实源 import', 'KERNEL');
  ok(now.includes('  delayStats() {'), '⑧ 新增 delayStats() 为唯一新增公开方法', 'KERNEL');

  // 跨模块边界清单:以下文件均逐字节未改(状态机下游消费点由既有节拍驱动)
  const boundary = [
    ['src/main.js', 'main.js', '主循环 / 声音 T-097 / 3D 报警环 / 遥测 alarm.activeCount / __ALARM__ 钩子'],
    ['src/ui/alarm-panel.js', 'alarm-panel.js', '报警面板(§26/§27/§28 三层消费)'],
    ['src/ui/device-panel.js', 'device-panel.js', '设备面板'],
    ['src/config/alarm-palette.js', 'alarm-palette.js', '告警等级色语义层'],
    ['src/config/alarm-advice.js', 'alarm-advice.js', '处置建议语义层'],
    ['src/config/alarm-debounce.js', 'alarm-debounce.js', '显示层去抖语义层'],
    // 2026-11-16 06:12 轮「换据不削弱」订正:分组事实源本轮按 20:49 M2 P2-9
    // 登记的契约边界销账(自定义阈值与 title 阈值文案同源),整文件逐字节边界
    // 已不成立。该条精确换据为下方 ⑧-⑨ 三段更强判据(整文件逐字节 →
    // 历史语义核逐字节 + 四处增量精确披露 + 行为变异反向自证),不作删弱;
    // 其余九份仍按原形态逐字节锁定,清单项数由 10 → 9 如实登记。
    ['scripts/test-alarm.mjs', 'test-alarm.mjs', '状态机历史冒烟 41 断言'],
    ['scripts/test-anomaly-engine.mjs', 'test-anomaly-engine.mjs', '异常引擎 inject 冒烟'],
    ['scripts/test-shortcut-hints.mjs', 'test-shortcut-hints.mjs', '快捷键白名单'],
  ];
  for (const [nowPath, old, why] of boundary) {
    // 2026-11-25 轮换据（不削弱）：src/main.js 因 ⑨ UI 绑定新增三处标记接线，
    // 整文件逐字节边界不成立。判据形态仍以改前备份为 oracle，改为「剥离 ⑨ 标记块后
    // 逐字节相等」+ 三条反向自证（漏剥 / 标记缺失 / 区外污染），检出力只增不减。
    const nowBuf = fs.readFileSync(path.join(ROOT, nowPath));
    const oldBuf = fs.readFileSync(path.join(ROOT, BAK, old));
    const isMain = nowPath === 'src/main.js';
    const same = isMain
      ? Buffer.compare(Buffer.from(stripUiBinding(nowBuf.toString('utf8')), 'utf8'), oldBuf) === 0
      : Buffer.compare(nowBuf, oldBuf) === 0;
    ok(same, `⑧ ${nowPath} 与改前备份逐字节一致(${why})${isMain ? ' · 剥离 ⑨ UI 绑定块后' : ''}`, 'BOUNDARY');
    if (isMain) {
      const src = nowBuf.toString('utf8');
      const mk = uiBindingMarkerCounts(src);
      const restored = stripUiBinding(src);
      ok(mk.imp === 1 && mk.render === 1 && mk.begin === 1 && mk.end === 1 && mk.fimp === 1 && mk.focus === 1,
        '⑧ main.js ⑨ 标记各恰好一次（无重复插入 / 半块残留）', 'BOUNDARY');
      ok(stripUiBinding(src, { skip: 'block' }).length > oldBuf.toString('utf8').length,
        '⑧ 换据反向自证：漏剥挂载块 → 字节数必变大、比对必失败', 'BOUNDARY');
      ok(Buffer.compare(Buffer.from(restored.replace('function drilldownApply(', 'function  drilldownApply('), 'utf8'), oldBuf) !== 0,
        '⑧ 换据反向自证：剥离区外单字污染 → 逐字节比对必失败', 'BOUNDARY');
    }
  }
  // ⑧-⑨ 换据(2026-11-16 06:12 轮):分组事实源本轮按 20:49 M2 P2-9 已登记
  // 契约边界销账,由「整文件逐字节」换为「历史语义核逐字节 + 增量精确披露 +
  // 变异反向自证」三段。判据形态不变(仍以改前备份为 oracle)、检出力不降反升。
  {
    const gpNow = read('src/config/alarm-grouping.js');
    const gpBak = read(BAK + 'alarm-grouping.js');
    const COMMENT_BLOCK = `//   · ⑨ 契约边界销账(2026-11-16 06:12 轮):20:49 M2 红队 P2-9 登记
//     「opts.collapseAfter 自定义阈值真实生效,但 alarmGroupSummaryAttrs() 的
//     title 阈值文案仍固定取规格常量 3」为已登记未修复边界。本轮把「本次
//     实际生效阈值」收敛到 alarmCollapseThresholdOf() 唯一纯函数,摘要项携带
//     该值、title 由该值派生、摘要属性同源暴露,杜绝阈值与文案漂移。
//     产品路径 alarm-panel.js 不传 opts.collapseAfter → 阈值恒为 3,
//     默认 title 与改前 oracle 逐字节一致(零视觉 / 零仿真行为变化)。
`;
    const FN_BLOCK = `// ⑨ 契约边界销账(2026-11-16 06:12 轮):本次实际生效的折叠阈值,唯一解析处。
// 仅接受有限数(负数亦按调用方显式意图透传,与改造前判据逐位等价);非法值
// (undefined / NaN / Infinity / 字符串 / 对象)一律回退冻结规格常量 3。
// groupAlarmRows() 与 alarmGroupSummaryAttrs() 共用,使「折叠行为」与「title
// 阈值文案」不再可能漂移(20:49 M2 红队 P2-9 登记的已登记未修复边界)。
export function alarmCollapseThresholdOf(opts) {
  const v = opts && opts.collapseAfter;
  return Number.isFinite(v) ? v : ALARM_GROUPING_SPEC.collapseAfter;
}

`;
    const SUMMARY_FIELD = `      // ⑨ 本轮唯一新增字段:把本次实际生效的折叠阈值随摘要项下发给 title 派生,
      // 使「折叠行为」与「阈值文案」在同一对象上闭环,杜绝 P2-9 的口径漂移。
      collapseAfter,
`;
    const ATTRS_COMMENT = `  // ⑨ 契约边界销账:阈值文案改由「本次实际生效阈值」派生。摘要项由
  // groupAlarmRows() 下发 collapseAfter;旧调用点(手工构造 { hiddenCount, group })
  // 无该字段时经同一解析函数回退冻结规格常量 3,默认路径 title 逐字节不变。
  const collapseAfter = alarmCollapseThresholdOf(item);
`;
    for (const [tag, s] of [['头注释', COMMENT_BLOCK], ['阈值纯函数', FN_BLOCK],
      ['摘要项字段', SUMMARY_FIELD], ['摘要属性注释', ATTRS_COMMENT]]) {
      ok(gpNow.includes(s), `⑧-⑨ 增量精确披露:${tag}存在`, 'BOUNDARY');
    }
    const restored = gpNow
      .replace(COMMENT_BLOCK, '')
      .replace(FN_BLOCK, '')
      .replace(`  // ⑨ 契约边界:阈值改由唯一解析函数产出(与改造前判据逐位等价),并随摘要项下发。
  const collapseAfter = alarmCollapseThresholdOf(opts);`,
        `  const collapseAfter = Number.isFinite(opts.collapseAfter)
    ? opts.collapseAfter : ALARM_GROUPING_SPEC.collapseAfter;`)
      .replace(SUMMARY_FIELD, '')
      .replace(ATTRS_COMMENT, '')
      .replace('title: `${group} 分组折叠 ${n} 条(同组超过 ${collapseAfter} 行);状态机仍保留这些事件,点击展开`',
        'title: `${group} 分组折叠 ${n} 条(同组超过 ${ALARM_GROUPING_SPEC.collapseAfter} 行);状态机仍保留这些事件,点击展开`')
      .replace('    hiddenCount: n,\n    collapseAfter,\n  });', '    hiddenCount: n,\n  });');
    ok(restored === gpBak, '⑧-⑨ 分组事实源剥掉本轮增量后历史语义核与改前备份逐字节一致', 'BOUNDARY');
    // 反向自证:把「语义核不变」当作可证伪判据 —— 故意漏剥一处增量必须不等
    ok(gpNow !== gpBak, '⑧-⑨ 增量确实存在(反向自证:全等即恒真反证)', 'BOUNDARY');
    ok(gpNow.replace(COMMENT_BLOCK, '') !== gpBak,
      '⑧-⑨ 少剥一处增量即与改前备份不等(语义核判据可证伪)', 'BOUNDARY');
    const G = await import('../src/config/alarm-grouping.js');
    const inp = Array.from({ length: 5 }, (_, k) => ({
      key: `k${k}`, event: { id: `e${k}`, time: 5 - k }, ids: [`e${k}`], repeat: 1, group: 'P2',
    }));
    const sm = G.groupAlarmRows(inp, { collapseAfter: 1 }).find((x) => x.kind === 'summary');
    ok(!!sm && sm.collapseAfter === 1 &&
      G.alarmGroupSummaryAttrs(sm).title.includes('同组超过 1 行'),
      '⑧-⑨ 自定义阈值 1 时折叠行为与 title 文案同源(P2-9 已销账)', 'BOUNDARY');
    const dflt = G.groupAlarmRows(inp).find((x) => x.kind === 'summary');
    ok(!!dflt && G.alarmGroupSummaryAttrs(dflt).title.includes('同组超过 3 行'),
      '⑧-⑨ 默认路径 title 阈值仍为 3(产品行为零变化)', 'BOUNDARY');
  }
  const simBak = read(BAK + 'simulation-config.js');
  const simNow = read('src/config/simulation-config.js');
  // simulation-config.js 为 CRLF 文件,锚点须兼容两种行尾(守卫自身缺陷,首跑已暴露)
  const END_ANCHOR = /  },\r?\n\r?\n  \/\/ ⑲/;
  const oldAlarm = simBak.indexOf('  alarm: {');
  const newAlarm = simNow.indexOf('  alarm: {');
  const oldHit = simBak.slice(oldAlarm).search(END_ANCHOR);
  const newHit = simNow.slice(newAlarm).search(END_ANCHOR);
  const oldEnd = oldHit >= 0 ? oldHit + oldAlarm : -1;
  const newEnd = newHit >= 0 ? newHit + newAlarm : -1;
  ok(oldEnd > 0 && newEnd > 0, '⑧ SIM.alarm 段尾锚点有效', 'BOUNDARY');
  // U-17(2026-11-26)换据(不削弱):simulation-config.js 的 **transits 块**(桥①②跨线转运
  //   折线)随桥路径避让同步改道 → 原「前缀逐字节」判据必然失配。判据改为「剥离 transits
  //   块后**全文**逐字节一致」(oracle 仍是改前备份;块外任何一个字符变化都会失败,检出力
  //   比"前缀"更强),另配 3 条反向自证:标记唯一性 / 块前注入 / 块后注入。
  // U-17(2026-11-26)换据(不削弱):simulation-config.js 的 **transits 块**(桥①②跨线转运
  //   折线)随桥路径避让同步改道 → 原「前缀逐字节」判据必然失配。判据改为「剥离 transits
  //   块后,prefix / suffix 仍与改前备份逐字节一致」(oracle 仍是改前备份;块外任何一个
  //   字符变化都会失败),另配 3 条反向自证:标记唯一性 / 块前注入 / 块后注入。
  const T_START = '    transits: [';
  const T_END = String.fromCharCode(10) + '    ],';
  const stripTransits = (src) => {
    const k = src.indexOf(T_START);
    const m = src.indexOf(T_END, k);
    if (k < 0 || m < 0) return null;
    return { out: src.slice(0, k) + '[TRANSITS]' + src.slice(m + T_END.length), body: src.slice(k, m + T_END.length) };
  };
  // U-18a(2026-12-02)换据(不削弱):均质炉北迁同步改了 `patrol` 段(巡检末点改名 + 依据注释),
  //   而该段落在 SIM.alarm **之前** ⇒ 原「前缀逐字节」必然失配。判据形态不变(oracle 仍是
  //   改前备份),改为**同时剥离 transits 与 patrol 两个整段**后比 prefix/suffix —— 块外任何
  //   一个字符变化仍会失败。patrol 段自身由 `test-a5-patrol.mjs`(59 断言:位置/净距/步态/
  //   联锁)独立锁定,剥离不等于失去覆盖;另配 3 条反向自证(标记唯一性 / 块前注入 / 块后注入)。
  // 剥离范围 = 「patrol 段上方依据注释 → patrol 块尾」整段(注释在 `patrol: {` 之前,
  //   只剥对象体会漏掉注释;起点用两版都存在的注释首行,终点用块尾 2 空格缩进 `},`)。
  const P_START = '  //   路线几何(**单一事实源**)';
  const P_END = String.fromCharCode(10) + '  },';
  const stripPatrol = (src) => {
    const k = src.indexOf(P_START);
    if (k < 0) return null;
    const pi = src.indexOf('  patrol: {', k);
    if (pi < 0) return null;
    const m = src.indexOf(P_END, pi);
    if (m < 0) return null;
    return { out: src.slice(0, k) + '[PATROL]' + src.slice(m + P_END.length), body: src.slice(k, m + P_END.length) };
  };
  const sOld = stripTransits(simBak);
  const sNew = stripTransits(simNow);
  ok(!!sOld && !!sNew, '⑧ U-17 transits 块首尾锚点有效(两侧均可定位)', 'BOUNDARY');
  ok(simBak.split(T_START).length === 2 && simNow.split(T_START).length === 2,
    '⑧ transits 标记各恰好一次(防重复插入 / 半块残留)', 'BOUNDARY');
  ok(!!sOld && sOld.body.includes("id: 'cut-edge'") && sOld.body.includes('points: ['),
    '⑧ 剥离区确为跨线转运折线块(非误剥邻段)', 'BOUNDARY');
  const pOld = sOld && stripPatrol(sOld.out);
  const pNew = sNew && stripPatrol(sNew.out);
  ok(!!pOld && !!pNew, '⑧ U-18a patrol 段首尾锚点有效(两侧均可定位)', 'BOUNDARY');
  ok(simBak.split(P_START).length === 2 && simNow.split(P_START).length === 2,
    '⑧ patrol 标记各恰好一次(防重复插入 / 半块残留)', 'BOUNDARY');
  ok(!!pOld && pOld.body.includes('walkSpeed') && pOld.body.includes('nodes: ['),
    '⑧ 剥离区确为巡检动线段(含 walkSpeed / nodes,非误剥邻段)', 'BOUNDARY');
  // ══ U-19(2026-12-04)换据(不削弱):本轮 IMP-04/05/06(节拍口径)+ IMP-07/08(能耗/产能
  //   厂商溯源)各自改了 simulation-config.js:
  //     · IMP-04/05/06 新增 `SIM.tempoBasis`、`SIM.autoclave` 两个整块,并在 `schedule.line`
  //       上方插了 3 行口径注释 → 属于「仅新版存在」的插入;
  //     · IMP-07/08 在 `kpi.energy.equip` 段内**逐行改写**既有 4 个功率行的注释、新增
  //       provenance 子对象,并在 `energy.intensity` 段内插注释与 `basis` 子对象 → 属于
  //       「两版都有、段内被改」,删除法救不了,只能整段换成标记后比对。
  //   ⇒ 原「剥离 transits + patrol 后 prefix/suffix 逐字节一致」必然失配(与 U-17/U-18a 同一
  //   类假红:oracle 锁的是"整文件不许动",而计划本来就要求动这个文件)。
  //   换据手法沿用前两轮,一条不改:
  //     ① 两版都有的整段 → **替换为同名标记**(marker),两侧同标记 ⇒ 段外逐字节仍可比;
  //     ② 仅新版有的整段(本轮新增)→ **从新版删除**,再与旧版逐字节比。
  //   为什么**没有**削弱检出力(逐条可指认):
  //     · 每处剥离都配「块前注入 1 字符必红 / 块后注入 1 字符必红」的反向自证 —— 若哪一处
  //       实质是"多剥了邻段",注入点会被一起吞掉、断言就变绿,故自证能抓出"连带剥大";
  //     · 每处剥离都配"独占一行唯一性"(防重复插入/半块残留)与"剥离区语义"(防锚点写错
  //       剥到邻段)断言;
  //     · 被剥 6 处各自有独立守卫锁死内容,剥离不等于失去覆盖:
  //         tempoBasis / autoclave        → scripts/test-tempo.mjs(41 断言 + 5 变异体)
  //         kpi.energy.equip / provenance → test-energy.mjs / test-a4-constants.mjs /
  //                                         test-energy-model.mjs(逐字段比对配置与模型)
  //         energy.intensity              → test-a4-constants.mjs ⑩(单位电耗口径标定)
  //         schedule.line 上方口径注释     → test-scheduler.mjs / test-process-reasonableness.mjs
  //   删掉其中任一剥离会怎样:该段立刻回到"逐字节比对"范围,而它本轮**确实**变了 ⇒ 下方
  //   prefix / suffix 两条断言(以及对应反向自证)立即判红 —— 即剥离是"显式声明本轮改动",
  //   不是"给未来偷偷改数留门":任何未声明的第 7 处改动仍会让 prefix/suffix 失配。
  // 工具:找"独占一行"的键行(行首 + 键后立即行尾),避免命中同行内嵌对象
  //   (例:`      equip: { 磨边: 8, ... }` 与 `      autoclave: { x: 45.0, ... }` 必须排除)。
  const findKeyLineFrom = (src, key, from, allowPrefix) => {
    let at = from;
    for (;;) {
      const k = src.indexOf(key, at);
      if (k < 0) return -1;
      const lineStart = k === 0 || src[k - 1] === String.fromCharCode(10);
      const c = src[k + key.length];
      const lineEnd = c === String.fromCharCode(13) || c === String.fromCharCode(10);
      if (lineStart && (allowPrefix || lineEnd)) return k;
      at = k + 1;
    }
  };
  const countKeyLine = (src, key, allowPrefix) => {
    let from = 0;
    let n = 0;
    for (;;) {
      const k = findKeyLineFrom(src, key, from, allowPrefix);
      if (k < 0) return n;
      n += 1;
      from = k + 1;
    }
  };
  // 向上吃掉紧邻的整行注释(与键行同缩进的 '//' 行):块上方的依据注释也是本轮新增内容,
  //   只剥对象体会漏掉它(patrol 段当年就是踩这个)。
  const walkBackComments = (src, keyStart) => {
    const keyIndent = (src.slice(keyStart).match(/^[ \t]*/) || [''])[0].length;
    let start = keyStart;
    for (;;) {
      if (start === 0) break;
      const ls = src.lastIndexOf(String.fromCharCode(10), start - 2) + 1;
      const line = src.slice(ls, start).replace(/\r?\n$/, '');
      const ind = (line.match(/^[ \t]*/) || [''])[0].length;
      if (!/^[ \t]*\/\//.test(line) || ind !== keyIndent) break;
      start = ls;
    }
    return start;
  };
  // 六处剥离区:S = 两版都有(换标记) / N = 仅新版(删除);must = 语义断言(防误剥邻段)
  const ZONES = [
    { id: 'EQUIP', mode: 'both', key: '      equip: {', end: String.fromCharCode(10) + '      },', eatBlank: false, must: ['钢化', '320', '成品'], label: 'kpi.energy.equip(装机功率表)' },
    { id: 'INTENSITY', mode: 'both', key: '    intensity: {', end: String.fromCharCode(10) + '    },', eatBlank: false, must: ['temperKwhPerM2', 'industryRange', 'demoRange', 'basis: {'], label: 'energy.intensity(单位电耗口径)' },
    { id: 'TEMPO', mode: 'new', key: '  tempoBasis: {', end: String.fromCharCode(10) + '  },', eatBlank: true, must: ['TEMPERING', 'basis'], label: 'SIM.tempoBasis(IMP-04/05/06 节拍口径标注)' },
    { id: 'AUTO', mode: 'new', key: '  autoclave: {', end: String.fromCharCode(10) + '  },', eatBlank: true, must: ['cycleHours', 'sourceEquipmentId'], label: 'SIM.autoclave(IMP-06 高压釜批次字段)' },
    // PROV 紧贴在 `equip` 的收尾 `},` 之后(无空行分隔)⇒ 删除时须连带吃掉块自身那一行的
    //   前导换行,否则 `[EQUIP]` 之后会残留一个空行、与备份失配(实测:首跑 1 处差 2 字符)。
    { id: 'PROV', mode: 'new', key: '      provenance: {', end: String.fromCharCode(10) + '      },', eatBlank: true, eatLead: true, must: ['vendorRange', 'positionInRange'], label: 'kpi.energy.provenance(IMP-07 厂商溯源表)' },
    // SCHED_NOTE 只删本轮新增的 3 行口径注释;上方 `// 连续钢化炉节拍参数…` 三行是**改前就有**的,
    //   故必须 walkBack:false,否则会把既有注释一起剥掉(实测:会多剥 62 字符)。
    // DT-105(2026-12-05):状态机种子字段新增在 SIM.spawn 段内 —— 该段位于 SIM.alarm
    //   **之前**,不声明就是一处未声明的段外改动,prefix 判据必须报警。块 = 3 行依据注释
    //   + 1 行 seed(walkBack 吃掉紧邻同缩进注释);until 取"块尾之后的第一行"
    //   (即 `  },` 收尾 spawn 段),保证 seedCount/interval/cap 一行都不动。
    { id: 'SPAWN_SEED', mode: 'new', key: '    seed: 20260819,', end: null, until: '  },', walkBack: true, must: ['seed: 20260819'], label: 'SIM.spawn.seed(DT-105 确定性种子)' },
    { id: 'SCHED_NOTE', mode: 'new', prefix: true, key: '    // 口径(IMP-04)', end: null, until: '    line: { typLen: 1.8', eatBlank: false, walkBack: false, must: ['炉节拍', '通过时间'], label: 'schedule.line 上方口径注释(IMP-04)' },
  ];
  // strip=true ⇒ 从新版删除;strip=false ⇒ 两版同替换为标记
  const applyZone = (src, z, strip) => {
    const k = findKeyLineFrom(src, z.key, 0, z.prefix === true);
    if (k < 0) return null;
    const start = z.walkBack === false ? k : walkBackComments(src, k);
    let end;
    if (z.end) {
      const m = src.indexOf(z.end, k + z.key.length);
      if (m < 0) return null;
      end = m + z.end.length;
      if (z.eatBlank) {
        const tail = src.slice(end, end + 4);
        if (tail.startsWith(String.fromCharCode(13, 10, 13, 10))) end += 4;
        else if (tail.startsWith(String.fromCharCode(10, 10))) end += 2;
      }
    } else {
      const m = src.indexOf(z.until, k);
      if (m < 0) return null;
      end = m;
    }
    const body = src.slice(start, end);
    let delStart = start;
    if (strip && z.eatLead) {
      if (src[delStart - 1] === String.fromCharCode(10)) delStart -= 1;
      if (src[delStart - 1] === String.fromCharCode(13)) delStart -= 1;
    }
    const out = strip
      ? src.slice(0, delStart) + src.slice(end)
      : src.slice(0, start) + '[' + z.id + ']' + src.slice(end);
    return { out, body, start, end, delStart };
  };
  // 旧版:只剥"两版都有"的两处(energy.equip / energy.intensity)
  const stripOldAll = (src) => {
    const a = stripTransits(src);
    if (!a) return null;
    const b = stripPatrol(a.out);
    if (!b) return null;
    const zones = ZONES.filter((z) => z.mode === 'both');
    const c = applyZone(b.out, zones[0], false);
    if (!c) return null;
    const d = applyZone(c.out, zones[1], false);
    if (!d) return null;
    return d.out;
  };
  // 新版:旧版两处 + 仅新版四处(删除)
  const stripNewAll = (src) => {
    const base = stripOldAll(src);
    if (base === null) return null;
    let out = base;
    for (const z of ZONES.filter((x) => x.mode === 'new')) {
      const r = applyZone(out, z, true);
      if (!r) return null;
      out = r.out;
    }
    return out;
  };
  const prefixOf = (text) => {
    if (typeof text !== 'string') return null;
    const at = text.indexOf('  alarm: {');
    return at < 0 ? null : text.slice(0, at);
  };
  // 逐区断言:锚点可定位 + 独占一行唯一 + 剥离区语义(两版都要过,否则等于"剥错段")
  const zoneBodies = {};
  {
    let oldCur = pOld.out;
    let newCur = pNew.out;
    for (const z of ZONES) {
      const okOld = applyZone(oldCur, z, z.mode === 'new' ? true : false);
      const okNew = applyZone(newCur, z, z.mode === 'new' ? true : false);
      ok(!!okNew, `⑧-U19 ${z.label} 锚点在新版可定位`, 'BOUNDARY');
      if (z.mode === 'both') {
        ok(!!okOld, `⑧-U19 ${z.label} 锚点在校前备份可定位(两版同一段)`, 'BOUNDARY');
        ok(countKeyLine(simBak, z.key, z.prefix === true) === 1 && countKeyLine(simNow, z.key, z.prefix === true) === 1,
          `⑧-U19 ${z.label} 键行独占一行且各恰好一次(防重复插入 / 半块残留)`, 'BOUNDARY');
      } else {
        ok(countKeyLine(simNow, z.key, z.prefix === true) === 1 && countKeyLine(simBak, z.key, z.prefix === true) === 0,
          `⑧-U19 ${z.label} 键行独占一行且仅新版出现一次(旧版无此块)`, 'BOUNDARY');
      }
      const body = okNew ? okNew.body : '';
      zoneBodies[z.id] = body;
      ok(z.must.every((s) => body.includes(s)),
        `⑧-U19 剥离区确为${z.label}(含 ${z.must.join(' / ')},非误剥邻段)`, 'BOUNDARY');
      newCur = okNew ? okNew.out : newCur;
      oldCur = okOld ? okOld.out : oldCur;
    }
  }
  // 锚点失效必须**变成判据**,不许变成崩溃(守卫崩了等于报不出结论,比红更糟):
  //   两侧各一条「剥离链可执行」断言 → 哪一侧失效一眼可见;下游一律用哨兵串兜底,
  //   哨兵与任何真实文本都不相等 ⇒ 后续逐字节/前后缀判据全部判红,而不是抛 TypeError。
  const oS0 = stripOldAll(simBak), nS0 = stripNewAll(simNow);
  const NUL = String.fromCharCode(0);
  const missingZone = (src, isOld) => ZONES
    .filter((z) => !isOld || z.mode === 'both')
    .filter((z) => !applyZone(src, z, z.mode === 'new'))
    .map((z) => z.id).join(',') || '(前序 transits/patrol 段)';
  ok(oS0 !== null, `⑧-U19 备份侧剥离链锚点全部可定位(失效:${oS0 === null ? missingZone(simBak, true) : '无'})`, 'BOUNDARY');
  ok(nS0 !== null, `⑧-U19 新版侧剥离链锚点全部可定位(失效:${nS0 === null ? missingZone(simNow, false) : '无'})`, 'BOUNDARY');
  const oS = oS0 === null ? NUL + 'STRIP-FAILED-OLD' : oS0;
  const nS = nS0 === null ? NUL + 'STRIP-FAILED-NEW' : nS0;
  // 反向自证:每处剥离区 块前/块后各注入 1 字符,prefix 判据必须失配
  //   (若某处实质"连带剥大",注入的字符会被一起吞掉 → 断言变绿 → 这一对自证就会抓出来)
  const poisonAt = (src, at) => src.slice(0, at) + 'X' + src.slice(at);
  // 注入点必须落在**剥离区之外**、且不破坏锚点行首条件,否则 stripNewAll 直接返回 null
  //   (那是"注入方式问题",不是"检出力"证据)。故注入点取「块首那一行的前导换行之前」
  //   与「块尾之后(换行之前)」,两侧都在剥离区外、且块锚点仍独占一行。
  const stepBackLine = (src, at) => {
    let i = at;
    if (i > 0 && src[i - 1] === String.fromCharCode(10)) i -= 1;
    if (i > 0 && src[i - 1] === String.fromCharCode(13)) i -= 1;
    return i;
  };
  const oldPrefix = prefixOf(oS);
  // intensity 落在 SIM.alarm **之后** ⇒ 它的注入只能由 suffix 判据抓(与 ⑧ 的 suffix 断言同源);
  //   其余五处都在 SIM.alarm 之前 ⇒ 由 prefix 判据抓。两者都是"块外逐字节"判据,强弱等价。
  const SUF_MARK = '  // ⑲';
  const suffixOf = (text) => {
    if (typeof text !== 'string') return null;
    const a = text.indexOf('  alarm: {');
    if (a < 0) return null;
    const b = text.indexOf(SUF_MARK, a);
    return b < 0 ? null : text.slice(b);
  };
  const oldSuffix = suffixOf(oS);
  const nowAlarmAt = simNow.indexOf('  alarm: {');
  for (const z of ZONES) {
    const hit = applyZone(simNow, z, true);
    const isAfter = !!hit && hit.start > nowAlarmAt;
    const at = hit ? stepBackLine(simNow, hit.start) : -1;
    // 块尾注入点:until 型(无 end)区若注入在 until 锚首,会被同一次删除吞掉 ⇒ 取锚文本之后。
    const after = hit ? (z.end ? hit.end : hit.end + z.until.length) : -1;
    const judge = (p) => (isAfter ? suffixOf(p) : prefixOf(p));
    const base = isAfter ? oldSuffix : oldPrefix;
    const pFront = at > 0 ? judge(stripNewAll(poisonAt(simNow, at))) : undefined;
    const pBack = after > 0 ? judge(stripNewAll(poisonAt(simNow, after))) : undefined;
    ok(at > 0 && pFront !== null && pFront !== base,
      `⑧-U19 反向自证:${z.label} 块前注入 1 字符 → ${isAfter ? 'suffix' : 'prefix'} 判据必须失配(证明未把邻段一起剥掉)`, 'BOUNDARY');
    ok(after > 0 && pBack !== null && pBack !== base,
      `⑧-U19 反向自证:${z.label} 块后注入 1 字符 → ${isAfter ? 'suffix' : 'prefix'} 判据必须失配`, 'BOUNDARY');
  }
  const oldAlarmS = oS.indexOf('  alarm: {');
  const newAlarmS = nS.indexOf('  alarm: {');
  const END_MARK = '  // ⑲';
  const oldEndS = oS.indexOf(END_MARK, oldAlarmS);
  const newEndS = nS.indexOf(END_MARK, newAlarmS);
  ok(oldEndS > 0 && newEndS > 0, '⑧ 剥离后 SIM.alarm 段首尾锚点仍有效', 'BOUNDARY');
  ok(nS.slice(0, newAlarmS) === oS.slice(0, oldAlarmS), '⑧ 剥离 U-17 transits + U-18a patrol + U-19 六处(tempoBasis/autoclave/provenance/schedule 注释/equip/intensity)后:SIM.alarm 段**之前**逐字节一致', 'BOUNDARY');
  ok(nS.slice(newEndS) === oS.slice(oldEndS), '⑧ 剥离后 SIM.alarm 段**之后**全文逐字节未改', 'BOUNDARY');
  // 段内:原文与新版的最长公共前后缀之和必须覆盖原文全长(即原文只被**插入**、未被改写),
  //   插入区只能是启用开关 + 出处注释(≤1200 字符);插入位置无关,允许块在段中任意处。
  const oldSection = oS.slice(oldAlarmS, oldEndS);
  const newSection = nS.slice(newAlarmS, newEndS);
  let pfx = 0;
  while (pfx < oldSection.length && pfx < newSection.length && oldSection[pfx] === newSection[pfx]) pfx += 1;
  let sfx = 0;
  while (sfx < oldSection.length - pfx && sfx < newSection.length - pfx &&
    oldSection[oldSection.length - 1 - sfx] === newSection[newSection.length - 1 - sfx]) sfx += 1;
  ok(pfx + sfx === oldSection.length, `⑧ alarm 段原文只被插入未被改写(公共前缀 ${pfx} + 后缀 ${sfx} = 原文 ${oldSection.length})`, 'BOUNDARY');
  const delta = newSection.slice(pfx, newSection.length - sfx);
  ok(delta.includes('delay: { enabled: true }') && delta.length > 0 && delta.length < 1200,
    `⑧ 段内新增仅为启用开关与其出处注释(实际 ${delta.length} 字符)`, 'BOUNDARY');
  const poison = (src, at) => src.slice(0, at) + 'X' + src.slice(at);
  const both = (src) => { const a = stripTransits(src); if (!a) return null; const b = stripPatrol(a.out); return b ? b.out : null; };
  const kNew = simNow.indexOf(T_START);
  const mNew = simNow.indexOf(T_END, kNew);
  ok(both(poison(simNow, kNew)) !== oS,
    '⑧ 反向自证:transits 块前注入 1 字符 → 前缀判据必须失败(证明未把邻段一起剥掉)', 'BOUNDARY');
  ok(both(poison(simNow, mNew + T_END.length + 5)) !== oS,
    '⑧ 反向自证:transits 块后注入 1 字符 → suffix 判据必须失败', 'BOUNDARY');
  // U-18a patrol 剥离的反向自证:块前/块后注入 1 字符都必须被抓(证明 patrol 不是"连带剥大")
  const pNewAt = stripTransits(simNow).out.indexOf(P_START);
  const pEndAt = stripTransits(simNow).out.indexOf(P_END, pNewAt);
  ok(both(poison(simNow, pNewAt)) !== oS,
    '⑧ 反向自证:patrol 段前注入 1 字符 → 前缀判据必须失败', 'BOUNDARY');
  ok(both(poison(simNow, pEndAt + P_END.length - 1)) !== oS,
    '⑧ 反向自证:patrol 段后注入 1 字符 → 判据必须失败', 'BOUNDARY');

  // M2 收口登记(2026-11-16 03:26,红队 A3-4 / §5 第 4 项):以下 GA/GD/GG 的
  // includes 是「守卫源码文本自证」,不是产品行为实测;三套守卫自身全绿由
  // npm run test:all 兜底,上方 boundary 循环对 10 份边界的 Buffer.compare 才是
  // 逐字节证据(main.js / device-panel.js 均已在 10 份清单内)。红队建议「对
  // main.js / device-panel.js 直接 Buffer.compare」已由既有实现满足,故该项
  // 降级为「已登记未修复边界」,本轮不扩大改动面、不删弱任何既有判据。
  // 三套既有守卫按「换据不削弱」订正:不再把整文件 alarm.js 逐字节一致当判据
  const GA = read('scripts/test-alarm-advice.mjs');
  const GD = read('scripts/test-alarm-debounce.mjs');
  const GG = read('scripts/test-alarm-grouping.mjs');
  ok(GA.includes('⑧ 关闭态换据') && GA.includes('oracleSrc') && !GA.includes("eq(read('src/data/alarm.js'), bak"),
    '⑧ 首子项守卫已按语义核 + 关闭态 oracle 换据', 'REBASE');
  ok(GD.includes('⑧ 关闭态换据') && GD.includes('ALARM_SOURCES 定义块逐字节未改'),
    '⑧ 去抖守卫已按语义核换据且判据形态未削弱', 'REBASE');
  // 2026-11-16 06:47 结构化换据(回填前实跑 REBASE=1 暴露守卫自身缺陷):
  // 原判据用全局 !GG.includes("['src/data/alarm.js', 'alarm.js']") 表达
  // 「⑧ 段已撤销对首子项守卫的整文件逐字节锁定」,但本轮 ⑨ 段另立的零回归
  // 边界如实登记了 alarm.js,被过宽的文本自证误伤。改为按章节切片的结构化
  // 判据:⑧ 段确无该锁定 + ⑨ 段确有该锁定 + 单处注入反向自证,两段均保留
  // main.js 逐字节边界,检出力只增不减,不删弱任何既有边界。
  // ⑦ M2 收口再换据(2026-11-16 07:2x,红队 P2-4):上一版仅用 indexOf 单锚点
  // 定位 ⑨ 标题,红队实跑证实「在 ⑧ 段尾部插入同名假标题」可前移切片边界,
  // 使 ⑧ 段尾部脱离 LOCK_ALARM 检查并由 GG9 存在性判据掩护旧锁定。
  // 改为「唯一性计数 + lastIndexOf」双锚点:⑨ 标题全文须恰 1 处,切片取最后一处;
  // 并补同名注释注入 / 旧锁定掩护两组反向自证。真实字节门禁仍是 9 份
  // Buffer.compare 与 ⑧-⑨ 段 restored === gpBak,不以文本自证替代。
  const H9 = '// ---------- ⑨ 契约边界销账专项';
  const count9 = (txt) => txt.split(H9).length - 1;
  const gg8At = GG.indexOf("section('⑧ 零回归边界");
  const gg9At = GG.lastIndexOf(H9);
  ok(gg8At > 0 && gg9At > gg8At && count9(GG) === 1,
    '⑧ REBASE 双锚点有效:⑨ 标题全文恰 1 处且 ⑧ 在其之前', 'REBASE');
  const GG8 = gg8At > 0 ? GG.slice(gg8At, gg9At > gg8At ? gg9At : GG.length) : '';
  const GG9 = gg9At > 0 ? GG.slice(gg9At) : '';
  const LOCK_ALARM = "['src/data/alarm.js', 'alarm.js']";
  const LOCK_MAIN = "['src/main.js', 'main.js']";
  const gg8Verdict = (body) => body.includes('⑧ 关闭态换据') &&
    !body.includes(LOCK_ALARM) && body.includes(LOCK_MAIN);
  ok(gg8Verdict(GG8), '⑧ 分组守卫 ⑧ 段已按语义核换据并保留 main.js 边界', 'REBASE');
  ok(!gg8Verdict(GG8 + `\n    ${LOCK_ALARM},`),
    '⑧ 章节切片判据可证伪:注入旧锁定即被拒(反向自证)', 'REBASE');
  ok(GG9.includes(LOCK_ALARM) && GG9.includes(LOCK_MAIN),
    '⑧ ⑨ 段另立零回归边界,未借换据删弱(alarm.js / main.js 均逐字节锁定)', 'REBASE');
  // 同名注释注入反证:计数由 1 → 2,唯一性断言必拒;即便在假标题之后加回旧锁定亦同
  const FAKE9 = H9 + '(假标题) ----------\n';
  const injected9 = GG.slice(0, gg9At - 400) + FAKE9 + GG.slice(gg9At - 400);
  ok(count9(injected9) === 2 && count9(injected9) !== 1,
    '⑧ 双锚点可证伪:同名注释注入即被唯一性计数拒绝(P2-4 反例闭环)', 'REBASE');
  const shielded9 = injected9.replace(FAKE9, FAKE9 + LOCK_ALARM + '\n');
  ok(count9(shielded9) === 2 && gg8Verdict(shielded9.slice(gg8At, shielded9.indexOf(H9))),
    '⑧ 旧锁定被假标题掩护时仍由 ⑧ 段 / 唯一性计数双判据拒绝', 'REBASE');
  ok(GD.includes("['src/main.js', 'main.js']") && GG.includes("['src/main.js', 'main.js']"),
    '⑧ main.js 未被改动,两套守卫的逐字节边界继续成立(未借换据删弱)', 'REBASE');
  ok(!/addEventListener\('keydown'|KEYHINTS/.test(now) && !/\bnew THREE\.|\bnew Mesh\(|InstancedMesh\(/.test(now + SRC),
    '⑧ 零新增快捷键 / 零新增几何 / mesh 0', 'BOUNDARY');
}

console.log(`\n通过 ${pass} / 失败 ${fails.length}`);
if (fails.length) {
  for (const f of fails) console.log(`  ✗ ${f}`);
  console.log('归因分布: ' + [...labels.entries()].map(([k, v]) => `${k}=${v}`).join(' / '));
  process.exitCode = 1;
} else {
  console.log('退出码 0:P2 ⑧ 产生侧 on/off-delay 抖振抑制计时器守卫全绿');
}
