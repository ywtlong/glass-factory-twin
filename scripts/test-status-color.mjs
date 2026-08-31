// V2-09 全局状态色 / 高级灰(ISA-101)测试:纯逻辑(node 零 DOM)。
// 覆盖:normalizeStatusCls 归一+回退、statusColorMap 四态齐全、
//       isException(warn/alarm true, idle/run false)、applyAdvancedGray 高级灰判定、
//       mapBadgeToPanel 映射一致性、非法输入防御。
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
  assert(m.idle === '#565b64', 'idle=高级灰 #565b64');
  assert(m.run === '#3b82f6', 'run=蓝 #3b82f6(ISA-101)');
  assert(m.warn === '#eab308', 'warn=黄 #eab308');
  assert(m.alarm === '#ef4444', 'alarm=红 #ef4444');
  const snapshot = JSON.stringify(m);
  statusColorMap().idle = '#000000'; // 试图污染
  assert(JSON.stringify(m) === snapshot, '返回副本,源表不被外部污染');
  assert(PANEL_STATUS_COLORS.idle === '#565b64', '源表常量未被污染');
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
  assert(r.a.cls === 'idle' && r.a.dim === true && r.a.accent === '#565b64', 'idle → 高级灰(dim,灰 accent)');
  assert(r.b.cls === 'run' && r.b.dim === true && r.b.accent === '#3b82f6', 'run → 高级灰(dim,蓝 accent)');
  assert(r.c.cls === 'warn' && r.c.dim === false && r.c.accent === '#eab308', 'warn → 不灰化,保留黄 accent');
  assert(r.d.cls === 'alarm' && r.d.dim === false && r.d.accent === '#ef4444', 'alarm → 不灰化,保留红 accent');
  // "异常才高亮、正常大面积高级灰":全部正常时全 dim,全部异常时零 dim
  const allNormal = applyAdvancedGray({ p1: 'idle', p2: 'run' });
  const allWarn = applyAdvancedGray({ p1: 'warn', p2: 'alarm' });
  assert(Object.values(allNormal).every((v) => v.dim === true), '全正常 → 全部高级灰(dim)');
  assert(Object.values(allWarn).every((v) => v.dim === false), '全异常 → 全部高亮(不 dim)');
}

section('mapBadgeToPanel:3D 徽章 → 面板级色码(同源)');
{
  const pairs = [
    ['idle', '#565b64'], ['run', '#3b82f6'], ['warn', '#eab308'], ['alarm', '#ef4444'],
  ];
  for (const [cls, color] of pairs) {
    const r = mapBadgeToPanel(cls);
    assert(r.cls === cls && r.color === color, `${cls} → ${color}`);
  }
  // 非法统一回退 idle
  for (const bad of [undefined, null, 'RUNNING', 'FAULT', 'stale', '', 0]) {
    const r = mapBadgeToPanel(bad);
    assert(r.cls === 'idle' && r.color === '#565b64', `非法 ${JSON.stringify(bad)} → idle 灰`);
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
  assert(s.x.cls === 'idle' && s.x.dim === true && s.x.accent === '#565b64', '面板值为非法 cls → 归一 idle 高级灰');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
