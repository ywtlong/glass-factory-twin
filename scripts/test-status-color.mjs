// V2-09 全局状态色 / 高级灰(ISA-101)测试:纯逻辑(node 零 DOM)。
// 覆盖:normalizeStatusCls 归一+回退、statusColorMap 四态齐全、
//       isException(warn/alarm true, idle/run false)、applyAdvancedGray 高级灰判定、
//       mapBadgeToPanel 映射一致性、非法输入防御。
// P1 ⑤ 首子项(2026-11-08):色值收敛到 src/config/status-palette.js 单一事实源后,
// 本文件按**权威值字面量**(docs/cockpit-interaction-redesign.md §3.3)同口径改写,
// 不 import 业务模块取值 → 保持「参数对照断言」而非自证;另补正常态同值判据。
// 三处同源 / 无第 4 色值 / 证伪对照见 scripts/test-status-palette.mjs。
import {
  normalizeStatusCls,
  statusColorMap,
  isException,
  applyAdvancedGray,
  mapBadgeToPanel,
  PANEL_STATUS_COLORS,
} from '../src/fx/device-status-badge.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

section('normalizeStatusCls:4 态归一 + 非法回退');
{
  assert(normalizeStatusCls('idle') === 'idle', 'idle → idle');
  assert(normalizeStatusCls('run') === 'run', 'run → run');
  assert(normalizeStatusCls('warn') === 'warn', 'warn → warn');
  assert(normalizeStatusCls('alarm') === 'alarm', 'alarm → alarm');
  // 非法输入一律回退 idle
  for (const bad of [undefined, null, '', 'RUNNING', 'fault', 'FAULT', 'run ', 3, NaN, {}, [], 'RUN']) {
    assert(normalizeStatusCls(bad) === 'idle', `非法 ${JSON.stringify(bad)} → idle`);
  }
}

section('statusColorMap:4 态色码齐全且不可变');
{
  const m = statusColorMap();
  assert(typeof m === 'object' && m !== null, '返回对象');
  assert(['idle', 'run', 'warn', 'alarm'].every((k) => typeof m[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(m[k])),
    '四态均为 #rrggbb 字符串');
  // 权威值字面量(独立写死,不 import 业务模块 → 参数对照断言,非自证):
  // docs/cockpit-interaction-redesign.md §3.3 —— 正常/运行 中性灰 #8a95a3、
  // 预警 琥珀 #BA7517、报警 红 #E24B4A。
  assert(m.idle === '#8a95a3', 'idle=中性灰 #8a95a3(§3.3 正常态)');
  assert(m.run === '#8a95a3', 'run=中性灰 #8a95a3(§3.3 正常态一律灰,不用彩色)');
  assert(m.warn === '#BA7517', 'warn=琥珀 #BA7517(§3.3 预警)');
  assert(m.alarm === '#E24B4A', 'alarm=红 #E24B4A(§3.3 报警)');
  assert(m.idle === m.run, '正常态 idle/run 同值 —— 颜色只承载异常信号(M5 判据)');
  assert(new Set(Object.values(m)).size === 3, '四态色值集合基数 = 3(灰/琥珀/红),无第 4 种状态色');
  assert(!Object.values(m).includes('#5ad06a') && !Object.values(m).includes('#3b82f6'),
    '不得残留旧运行绿 #5ad06a / 旧面板蓝 #3b82f6');
  const snapshot = JSON.stringify(m);
  statusColorMap().idle = '#000000'; // 试图污染
  assert(JSON.stringify(m) === snapshot, '返回副本,源表不被外部污染');
  assert(PANEL_STATUS_COLORS.idle === '#8a95a3', '源表常量未被污染');
}

section('isException:warn/alarm true, idle/run false');
{
  assert(isException('alarm') === true, 'alarm 为异常');
  assert(isException('warn') === true, 'warn 为异常');
  assert(isException('idle') === false, 'idle 为正常');
  assert(isException('run') === false, 'run 为正常');
  assert(isException(undefined) === false, '非法回退 idle → 非异常');
  assert(isException('fault') === false, 'fault 非法 → 非异常');
  assert(isException('') === false, '空串 → 非异常');
}

section('applyAdvancedGray:正常 dim=true 高级灰,异常保留 accent');
{
  const r = applyAdvancedGray({ a: 'idle', b: 'run', c: 'warn', d: 'alarm' });
  assert(r.a.cls === 'idle' && r.a.dim === true && r.a.accent === '#8a95a3', 'idle → 高级灰(dim,中性灰 accent)');
  assert(r.b.cls === 'run' && r.b.dim === true && r.b.accent === '#8a95a3', 'run → 高级灰(dim,中性灰 accent)');
  assert(r.c.cls === 'warn' && r.c.dim === false && r.c.accent === '#BA7517', 'warn → 不灰化,保留琥珀 accent');
  assert(r.d.cls === 'alarm' && r.d.dim === false && r.d.accent === '#E24B4A', 'alarm → 不灰化,保留红 accent');
  // "异常才高亮、正常大面积高级灰":全部正常时全 dim,全部异常时零 dim
  const allNormal = applyAdvancedGray({ p1: 'idle', p2: 'run' });
  const allWarn = applyAdvancedGray({ p1: 'warn', p2: 'alarm' });
  assert(Object.values(allNormal).every((v) => v.dim === true), '全正常 → 全部高级灰(dim)');
  assert(Object.values(allWarn).every((v) => v.dim === false), '全异常 → 全部高亮(不 dim)');
}

section('mapBadgeToPanel:3D 徽章 → 面板级色码(同源)');
{
  const pairs = [
    ['idle', '#8a95a3'], ['run', '#8a95a3'], ['warn', '#BA7517'], ['alarm', '#E24B4A'],
  ];
  for (const [cls, color] of pairs) {
    const r = mapBadgeToPanel(cls);
    assert(r.cls === cls && r.color === color, `${cls} → ${color}`);
  }
  // 非法统一回退 idle
  for (const bad of [undefined, null, 'RUNNING', 'FAULT', 'stale', '', 0]) {
    const r = mapBadgeToPanel(bad);
    assert(r.cls === 'idle' && r.color === '#8a95a3', `非法 ${JSON.stringify(bad)} → idle 中性灰`);
  }
  // 一致性:状态词同一色码,与 statusColorMap 同源
  const m = statusColorMap();
  for (const cls of ['idle', 'run', 'warn', 'alarm']) {
    assert(mapBadgeToPanel(cls).color === m[cls], `mapBadgeToPanel(${cls}).color === statusColorMap().${cls}`);
  }
}

section('applyAdvancedGray:非法输入防御');
{
  assert(JSON.stringify(applyAdvancedGray(undefined)) === '{}', 'undefined → {}');
  assert(JSON.stringify(applyAdvancedGray(null)) === '{}', 'null → {}');
  assert(JSON.stringify(applyAdvancedGray('str')) === '{}', '字符串 → {}');
  const r = applyAdvancedGray(42);
  assert(typeof r === 'object' && Object.keys(r).length === 0, '数字 → 空对象');
  const s = applyAdvancedGray({ x: 'bad' });
  assert(s.x.cls === 'idle' && s.x.dim === true && s.x.accent === '#8a95a3', '面板值为非法 cls → 归一 idle 高级灰');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
