// 异常聚焦测试(U-11-09):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、报警轮询触发(仅 active+alarm 级)、指纹去重、warn 不抢镜头、
// 用户操作暂停与恢复、snapshot。
import { normalizeAlarmFocusOpts, createAlarmFocus } from '../src/fx/alarm-focus.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// 可控时钟
function makeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

function snapOf(events) {
  return { total: events.length, active: events.filter((e) => e.state === 'active').length, events };
}

section('配置归一');
{
  const o0 = normalizeAlarmFocusOpts({});
  assert(o0.pauseMs === 15000, '默认暂停 15s');
  assert(o0.focusLevels.join(',') === 'alarm', '默认只聚焦 alarm 级');
  const o1 = normalizeAlarmFocusOpts({ pauseMs: 'x', focusLevels: [] });
  assert(o1.pauseMs === 15000 && o1.focusLevels.join(',') === 'alarm', '非法值回退默认');
  const o2 = normalizeAlarmFocusOpts({ pauseMs: 0, focusLevels: ['alarm', 'warn'] });
  assert(o2.pauseMs === 0 && o2.focusLevels.join(',') === 'alarm,warn', '合法覆盖生效');
}

section('报警轮询触发');
{
  const fired = [];
  const clock = makeClock(0);
  const af = createAlarmFocus({
    alarmSnap: () => snapOf([
      { id: 'AL-001', state: 'active', level: 'alarm', device: 'furnace', text: '加热区温度超限' },
      { id: 'AL-002', state: 'active', level: 'warn', device: 'iglight', text: '灯检良率偏低' },
    ]),
    onFocusAlarm: (ev) => fired.push(ev.id),
    now: clock.now,
  });
  const hit1 = af.poll();
  assert(hit1 && hit1.id === 'AL-001', '应聚焦最新 active alarm 级报警(AL-001 在前)');
  assert(fired.join(',') === 'AL-001', '回调应只触发一次');
  const hit2 = af.poll();
  assert(hit2 === null && fired.length === 1, '同报警重复轮询不重复聚焦(指纹去重)');
  const s = af.snapshot();
  assert(s.focusedCount === 1 && s.paused === false, 'snapshot:已聚焦 1 条、未暂停');
}

section('warn 级不抢镜头');
{
  const fired = [];
  const af = createAlarmFocus({
    alarmSnap: () => snapOf([
      { id: 'AL-003', state: 'active', level: 'warn', device: 'iglight', text: '灯检良率偏低' },
      { id: 'AL-004', state: 'acked', level: 'alarm', device: 'furnace', text: '已确认' },
    ]),
    onFocusAlarm: (ev) => fired.push(ev.id),
    now: () => 0,
  });
  assert(af.poll() === null && fired.length === 0, 'warn 与 acked 均不应触发聚焦');
}

section('用户操作暂停与恢复');
{
  const fired = [];
  const clock = makeClock(0);
  const af = createAlarmFocus({
    alarmSnap: () => snapOf([{ id: 'AL-005', state: 'active', level: 'alarm', device: 'cutting', text: '刀头压力低' }]),
    onFocusAlarm: (ev) => fired.push(ev.id),
    now: clock.now,
  });
  af.userActed(); // 用户拖拽/选设备
  assert(af.snapshot().paused === true, 'userActed 后应暂停');
  assert(af.poll() === null, '暂停期间不聚焦');
  clock.advance(15001);
  assert(af.snapshot().paused === false, '暂停到期应恢复');
  const hit = af.poll();
  assert(hit && hit.id === 'AL-005', '恢复后应聚焦');
  af.userActed();
  clock.advance(14999);
  assert(af.poll() === null, '再次暂停生效');
  clock.advance(2);
  assert(af.poll() === null && fired.length === 1, '已聚焦过的报警即使到期也不再聚焦');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
