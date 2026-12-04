// 设备状态徽章测试(U-11-06):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:状态键映射(4 态)、色码表、配置归一、徽章系统状态机(挂载/可见/指纹刷新)。
import {
  badgeKeyOfStatus, BADGE_COLORS, normalizeBadgeOpts, createDeviceBadgeSystem,
} from '../src/fx/device-status-badge.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('状态键映射(4 态)');
{
  assert(badgeKeyOfStatus({ cls: 'run' }) === 'RUNNING', 'run → RUNNING');
  assert(badgeKeyOfStatus({ cls: 'idle' }) === 'STANDBY', 'idle → STANDBY');
  assert(badgeKeyOfStatus({ cls: 'warn' }) === 'WARN', 'warn → WARN');
  assert(badgeKeyOfStatus({ cls: 'alarm' }) === 'ALARM', 'alarm → ALARM');
  assert(badgeKeyOfStatus({}) === 'STANDBY', '缺省 → STANDBY');
  assert(badgeKeyOfStatus(null) === 'STANDBY', 'null → STANDBY(防御)');
  assert(badgeKeyOfStatus(undefined) === 'STANDBY', 'undefined → STANDBY(防御)');
}

section('4 态色码表');
{
  assert(BADGE_COLORS.RUNNING.label === '运行' && /^#[0-9a-fA-F]{6}$/.test(BADGE_COLORS.RUNNING.css), '运行态应有 css 色码');
  assert(BADGE_COLORS.STANDBY.label === '待机', '待机态 label');
  assert(BADGE_COLORS.WARN.label === '警示', '警示态 label');
  assert(BADGE_COLORS.ALARM.label === '报警', '报警态 label');
  assert(new Set(Object.keys(BADGE_COLORS)).size === 4, '恰 4 态');
}

section('配置归一');
{
  const o0 = normalizeBadgeOpts({});
  assert(o0.textPx === 40 && o0.width === 0.85 && o0.lift === 0.9, '默认参数');
  const o1 = normalizeBadgeOpts({ textPx: 'x', width: -1, lift: 0 });
  assert(o1.textPx === 40 && o1.width === 0.85 && o1.lift === 0, '非法 textPx/width 回退,合法 lift=0 保留');
  const o2 = normalizeBadgeOpts({ textPx: 30, width: 1.2, height: 0.32, dotPx: 14 });
  assert(o2.textPx === 30 && o2.width === 1.2 && o2.height === 0.32 && o2.dotPx === 14, '覆盖生效');
}

section('徽章系统状态机(node 无 DOM)');
{
  const roots = new Map();
  // M2 P2-6:夹具色值改用 §3.3 权威值(本组只验状态机流转,不验色值),
  // 避免后人把旧绿/旧灰误读为设备四态色残留。
  const states = new Map([
    ['cutting', { cls: 'run', text: '运行中', color: '#8a95a3' }],
    ['furnace', { cls: 'idle', text: '待机', color: '#8a95a3' }],
    ['loading', null],
  ]);
  const sys = createDeviceBadgeSystem({
    keys: ['loading', 'cutting', 'furnace', 'unknown'],
    rootOf: (k) => roots.get(k) || null,
    statusOf: (k) => states.get(k) || null,
  });
  sys.update(); // node 无 document → no-op,但 snapshot 应可查
  const s0 = sys.snapshot();
  assert(s0.count === 4, '应登记 4 个 key');
  assert(Array.isArray(s0.visible) && s0.visible.length === 0, '无 DOM 时无可见徽章(安全 no-op)');
  assert(s0.states.length === 4, 'states 指纹应含全部 key');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
