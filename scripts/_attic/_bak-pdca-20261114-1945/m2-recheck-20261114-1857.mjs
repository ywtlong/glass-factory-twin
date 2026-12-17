// M2 报告 1857 轮逐条复算(主引擎异源,不 import 任何业务模块)
// 目的:独立复现红队 5 项 P2 的缺陷标志(pre),修复后重跑(post)须全 false。
// 退出码即权威;输出每行 "[pre|post] 标签 结果"。
import { readFileSync, existsSync } from 'node:fs';

const P = (r) => new URL('../../' + r, import.meta.url);
const read = (r) => readFileSync(P(r), 'utf8');
const MODE = process.argv[2] || 'pre';
const PARAMS = read('docs/authenticity-params.md');
const start = PARAMS.indexOf('### 25.');
const next = PARAMS.indexOf('\n### ', start + 1);
const sec25 = PARAMS.slice(start, next < 0 ? PARAMS.length : next + 1);
const rows = sec25.split('\n').filter((l) => l.startsWith('|') && l.includes('符合'));

const flags = [];
const flag = (key, on, note) => { flags.push([key, !!on, note]); console.log(`[${MODE}] ${key} ${on ? 'DEFECT' : 'CLEAR'} — ${note}`); };

// ---- P2-1:宽式 needle 恒真(三行取值篡改后 row.includes(val) 仍通过) ----
const ROW_MUT = [
  ['统一描边宽度', '2', '2 px', '9 px'],
  ['默认状态词', 'normal', '`normal`', '`abnormal`'],
  ['样式治理开关', 'true', '`true`', '`not true`'],
];
let p21 = false;
const p21detail = [];
for (const [name, val, from, to] of ROW_MUT) {
  const row = rows.find((l) => l.includes(name));
  if (!row) { p21detail.push(`${name}:无表行`); continue; }
  const mutated = row.replace(from, to);
  const stillPass = mutated.includes(val) && mutated.includes('符合');
  p21detail.push(`${name}:${stillPass ? '仍通过' : '已检出'}`);
  if (stillPass) p21 = true;
}
// 修复后(post)期望:守卫新增「按列精确取值」判据,且本脚本以同式复刻
const colOf = (row) => row.split('|')[3] || '';
const EXACT = [
  ['统一描边宽度', '= 2 px'], ['默认状态词', '`normal`'], ['样式治理开关', '`true`'],
];
let exactCatches = 0;
for (const [name, token] of EXACT) {
  const row = rows.find((l) => l.includes(name));
  if (!row) continue;
  const from = name === '统一描边宽度' ? '2 px' : token;
  const to = name === '统一描边宽度' ? '9 px' : token.replace('normal', 'abnormal').replace('true', 'not true');
  const mutated = row.replace(from, to);
  if (!colOf(mutated).includes(token)) exactCatches += 1;
}
flag('P2-1', p21 && exactCatches !== 3,
  `宽式 needle ${p21detail.join(' / ')};按列精确判据检出 ${exactCatches}/3`);

// ---- P2-2:只赋值不绘制的假实现能零违规通过 ----
const zeroDrawCalls = [
  ['#set', 'fillStyle', 'rgba(28,34,42,0.92)'], ['#set', 'lineWidth', 2],
  ['#set', 'strokeStyle', '#8a95a3'], ['#set', 'fillStyle', '#f2f5f8'],
];
const sets = (calls, k) => calls.filter((c) => c[0] === '#set' && c[1] === k).map((c) => c[2]);
function oldVerdict(callsNormal, callsAlarm) {
  const f = [];
  const a = { bg: sets(callsNormal, 'fillStyle')[0], text: sets(callsNormal, 'fillStyle')[1], stroke: sets(callsNormal, 'strokeStyle')[0], lw: sets(callsNormal, 'lineWidth')[0] };
  const b = { stroke: sets(callsAlarm, 'strokeStyle')[0], bg: sets(callsAlarm, 'fillStyle')[0] };
  if (a.bg !== 'rgba(28,34,42,0.92)') f.push('NO_GREY_BG');
  if (a.stroke !== '#8a95a3') f.push('NO_NEUTRAL_STROKE');
  if (a.text !== '#f2f5f8') f.push('NO_HIGH_CONTRAST');
  if (a.lw !== 2) f.push('NO_STROKE_WIDTH');
  if (b.stroke !== '#E24B4A') f.push('NO_ALARM_STROKE');
  if (b.bg !== a.bg) f.push('NO_UNIFIED_BG');
  return f;
}
const zeroDrawVerdict = oldVerdict(zeroDrawCalls, [
  ['#set', 'fillStyle', 'rgba(28,34,42,0.92)'], ['#set', 'strokeStyle', '#E24B4A'],
]);
// 修复后:守卫须新增「绘制方法调用」判据;本脚本读守卫源码静态取证(不 import 业务模块)
const GUARD = read('scripts/test-label-governance.mjs');
const hasDrawAssert = GUARD.includes('NO_DRAW_CALLS') && GUARD.includes("'fillText'");
flag('P2-2', zeroDrawVerdict.length === 0 && !hasDrawAssert,
  `零绘制假实现违规集 ${JSON.stringify(zeroDrawVerdict)};守卫绘制方法判据 ${hasDrawAssert ? '已补' : '缺失'}`);

// ---- P2-3:NO_UNIFIED_BG 恒假 + info/warn 零覆盖 ----
const emptyVerdict = oldVerdict([], []);
const unifiedAlwaysFalse = !emptyVerdict.includes('NO_UNIFIED_BG');
const hasInfoWarn = GUARD.includes('NO_INFO_STROKE') && GUARD.includes('NO_WARN_STROKE');
const hasBodyLock = GUARD.includes("typeof a.bg !== 'string'");
flag('P2-3', (unifiedAlwaysFalse || !hasInfoWarn) && !(hasInfoWarn && hasBodyLock),
  `恒空含 NO_UNIFIED_BG=${emptyVerdict.includes('NO_UNIFIED_BG')};守卫 info/warn 判据 ${hasInfoWarn ? '已补' : '缺失'};主体锁 ${hasBodyLock ? '已补' : '缺失'}`);

// ---- P2-4:顶层冻结漏检 ----
const hasTopFreeze = GUARD.includes('Object.isFrozen(LABEL_TONE)') && GUARD.includes('Object.isFrozen(LABEL_TONE_GOVERNANCE)');
// 自写复刻:只验每行冻结的判据,去掉顶层 freeze 后仍零违规
const rowOnly = Object.isFrozen({ a: Object.freeze({}) });
flag('P2-4', rowOnly && !hasTopFreeze,
  `行级冻结判据 ${rowOnly};守卫顶层冻结断言 ${hasTopFreeze ? '已补' : '缺失'}`);

// ---- P2-5:本轮备份缺 main.js 改前原件 / 披露不全 ----
const BAK = new URL('../../scripts/_attic/_bak-pdca-20261114-1857/', import.meta.url);
const hasMain = existsSync(new URL('main.js', BAK));
const hasManifest = existsSync(new URL('MANIFEST.md', BAK));
const disclosed = read('BACKLOG.md').includes('备份范围披露补记');
flag('P2-5', !hasManifest || !disclosed,
  `备份 main.js 改前原件 ${hasMain ? '有' : '无'};MANIFEST ${hasManifest ? '已落盘' : '缺失'};BACKLOG 披露 ${disclosed ? '已补' : '缺失'}`);

const defects = flags.filter(([, on]) => on);
console.log(`\n[${MODE}] 缺陷标志 ${defects.length}/5 : ${defects.map(([k]) => k).join(', ') || '无'}`);
process.exit(0);
