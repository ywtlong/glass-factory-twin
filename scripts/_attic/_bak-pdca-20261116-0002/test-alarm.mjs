// T-050 报警系统冒烟测试(node scripts/test-alarm.mjs)
// 覆盖:初始快照 / 暂停冻结 / 规则触发与自动恢复 / 规则防抖 / 模拟注入 /
//      同源不重复 / 自动恢复 / ack 确认 / latestActive 优先级 / 事件排序 /
//      长跑无 NaN 与历史裁剪 / reset 清空 / 报警源结构自洽
import { AlarmCenter, ALARM_SOURCES } from '../src/data/alarm.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 初始快照:空列表 / 运行正常');
const ac = new AlarmCenter({ hold: 1, simFirst: 999, simEvery: 50, simHold: 3, maxEvents: 20, listMax: 6 }, { seed: 12345 });
let s = ac.snapshot();
ok(s.total === 0 && s.active === 0 && s.acked === 0, `初始事件 0(实际 ${s.total}/${s.active}/${s.acked})`);
ok(s.latest === null, `初始无最新报警(实际 ${s.latest})`);
ok(s.simT === 0, `初始仿真时间 0(实际 ${s.simT})`);

console.log('② 暂停/非法 delta:整厂冻结(不产生/不推进)');
ac.update(0, { devRaw: { tempOver: 1 } }); // delta=0 不推进
ac.update(-1, { devRaw: { tempOver: 1 } }); // 负 delta 忽略
s = ac.snapshot();
ok(s.total === 0 && s.simT === 0, `delta≤0 冻结(事件 ${s.total}/simT ${s.simT})`);

console.log('③ 规则触发与自动恢复:炉温超限(与 T-049 采集同源)');
ac.update(1, { devRaw: { tempOver: 1 } }); // t=1 命中 → 产生
s = ac.snapshot();
ok(s.total === 1 && s.active === 1, `炉温超限 → 报警 1 条(实际 ${s.total}/${s.active})`);
ok(s.events[0].id === 'AL-001', `事件编号从 AL-001 起(实际 ${s.events[0].id})`);
ok(s.events[0].level === 'alarm' && s.events[0].device === 'furnace' && s.events[0].state === 'active',
  `级别 alarm / 设备 furnace / 状态 active(实际 ${s.events[0].level}/${s.events[0].device}/${s.events[0].state})`);
ac.update(1, { devRaw: { tempOver: 1 } }); // t=2 条件持续 → 不重复
s = ac.snapshot();
ok(s.total === 1, `条件持续不重复(实际 ${s.total})`);
ac.update(1, { devRaw: {} }); // t=3 条件消失,t-ev.time=2 > hold=1 → 自动恢复
s = ac.snapshot();
ok(s.total === 1 && s.active === 0 && s.events[0].state === 'resolved',
  `条件恢复 + hold → resolved(实际 ${s.events[0].state})`);

console.log('④ 规则防抖:minGap 内同源不重复触发');
{
  const a2 = new AlarmCenter({ hold: 1, simFirst: 999, simEvery: 50, simHold: 3, maxEvents: 20 }, { seed: 9 });
  const mist = ALARM_SOURCES.find((x) => x.id === 'mistLow'); // minGap 30
  ok(mist && mist.minGap === 30, `mistLow 配置 minGap=30(实际 ${mist && mist.minGap})`);
  a2.update(1, { devRaw: { workCount: 1, mistPct: 20 } }); // t=1 触发(记录 lastTrigger=1)
  a2.update(3, { devRaw: {} }); // t=4 条件消失,hold=1 → 4-1=3>1 → resolve
  a2.update(2, { devRaw: { workCount: 1, mistPct: 20 } }); // t=6 再触发:6-1=5<30 → 跳过
  let s2 = a2.snapshot();
  ok(s2.total === 1, `minGap 内再触发被跳过(实际 ${s2.total})`);
  for (let i = 0; i < 30; i++) a2.update(1, { devRaw: {} }); // t=36
  a2.update(1, { devRaw: { workCount: 1, mistPct: 20 } }); // t=37:37-1=36>=30 → 允许
  s2 = a2.snapshot();
  ok(s2.total === 2, `超过 minGap 后可再触发(实际 ${s2.total})`);
}

console.log('⑤ 模拟注入 + 自动恢复:演示报警"弹新条目"而不堆积');
{
  const a3 = new AlarmCenter({ hold: 1, simFirst: 10, simEvery: 50, simHold: 3, maxEvents: 20, listMax: 6 }, { seed: 7 });
  for (let i = 0; i < 10; i++) a3.update(1, { devRaw: {} }); // t=10 到点注入
  let s3 = a3.snapshot();
  const simEv = s3.events.find((e) => e.sim);
  ok(s3.total >= 1 && simEv, `首条模拟报警已注入(实际 ${s3.total} 条,sim=${!!simEv})`);
  ok(simEv && simEv.state === 'active', `模拟报警 active(实际 ${simEv && simEv.state})`);
  // 同源不重复(bySrc 表)
  a3.update(1, { devRaw: {} }); // t=11
  const dup = a3.snapshot().events.filter((e) => e.sourceId === simEv.sourceId && e.state !== 'resolved');
  ok(dup.length <= 1, `同一模拟源不重复活跃(实际 ${dup.length})`);
  // simHold=3:再过 3s(t=14)自动恢复
  for (let i = 0; i < 3; i++) a3.update(1, { devRaw: {} });
  const after = a3.snapshot().events.find((e) => e.id === simEv.id);
  ok(after && after.state === 'resolved', `模拟报警 simHold 后自动恢复(实际 ${after && after.state})`);
}

console.log('⑥ ack 确认:active → acked(面板"确认"按钮)');
{
  const a4 = new AlarmCenter({ hold: 10, simFirst: 999, simEvery: 50, simHold: 3, maxEvents: 20 }, { seed: 3 });
  a4.update(1, { devRaw: { tempOver: 1 } }); // t=1 触发
  const ev = a4.ack('AL-001');
  let s4 = a4.snapshot();
  ok(ev && ev.state === 'acked', `ack 返回已确认事件(实际 ${ev && ev.state})`);
  ok(s4.active === 0 && s4.acked === 1, `快照 active 0 / acked 1(实际 ${s4.active}/${s4.acked})`);
  ok(s4.events[0].ackAt !== null, `ackAt 时间已记录(实际 ${s4.events[0].ackAt})`);
  // ack 后条件持续:bySrc 仍占用,不重复产生
  a4.update(1, { devRaw: { tempOver: 1 } });
  ok(a4.snapshot().total === 1, `ack 后条件持续不重复(实际 ${a4.snapshot().total})`);
  // 不存在的 id 安全返回
  ok(a4.ack('AL-999') === undefined, `未知 id ack 安全(实际 ${a4.ack('AL-999')})`);
}

console.log('⑥b ackAll 批量确认(面板「全部确认」按钮,T-090):多条 active 一键全转 acked');
{
  const a5 = new AlarmCenter({ hold: 1, simFirst: 999, simEvery: 50, simHold: 3, maxEvents: 20 }, { seed: 11 });
  // 三条不同源报警同时 active:炉温超限(alarm)/AGV 避让(warn)/胶温异常(warn)
  a5.update(1, { devRaw: { tempOver: 1, waiting: 1, glueTemp: 45 } });
  let s5 = a5.snapshot();
  ok(s5.active === 3 && s5.acked === 0, `三条 active 待确认(实际 ${s5.active}/${s5.acked})`);
  const n = a5.ackAll();
  s5 = a5.snapshot();
  ok(n === 3, `ackAll 返回确认条数 3(实际 ${n})`);
  ok(s5.active === 0 && s5.acked === 3, `三条全部转 acked(实际 ${s5.active}/${s5.acked})`);
  ok(s5.events.every((e) => e.state === 'acked' && e.ackAt !== null), `全部事件 ackAt 已记录`);
  // 幂等:再调用返回 0,不重复计数
  ok(a5.ackAll() === 0 && a5.snapshot().acked === 3, `重复 ackAll 幂等(返回 0,acked 仍 3)`);
  // 混合状态:新增一条 active 只确认 active 部分
  a5.reset();
  a5.update(1, { devRaw: { tempOver: 1 } }); // AL-001 active
  a5.ack('AL-001'); // 已确认
  a5.update(1, { devRaw: { tempOver: 1, waiting: 1 } }); // 条件持续不重复 → 用另一源
  const s5b = a5.snapshot();
  ok(s5b.active >= 1, `混合态:至少一条新 active(实际 ${s5b.active})`);
  const n2 = a5.ackAll();
  ok(n2 === s5b.active, `ackAll 只确认 active 部分(实际 ${n2}/${s5b.active})`);
  ok(a5.snapshot().acked === s5b.active + 1, `acked = 新确认 + 原已确认(实际 ${a5.snapshot().acked})`);
  // 无 active 时安全返回 0
  a5.reset();
  ok(a5.ackAll() === 0, `空事件 ackAll 安全返回 0(实际 ${a5.ackAll()})`);
}

console.log('⑦ latestActive:alarm 级优先(3D 报警环挂载定位)');
{
  const a5 = new AlarmCenter({ hold: 1, simFirst: 999, simEvery: 50, simHold: 3, maxEvents: 20 }, { seed: 5 });
  a5.update(1, { devRaw: { waiting: 1 } }); // warn 级 agvWait
  a5.update(1, { devRaw: { waiting: 1, tempOver: 1 } }); // + alarm 级 furnaceOver(最新)
  const la = a5.latestActive();
  ok(la && la.level === 'alarm' && la.sourceId === 'furnaceOver',
    `latestActive 优先 alarm 级(实际 ${la && la.sourceId}/${la && la.level})`);
  a5.ack(la.id); // 确认后仍算未恢复(环继续指示位置直到 resolve)
  const la2 = a5.latestActive();
  ok(la2 && la2.state === 'acked', `ack 后 latestActive 仍返回(指示位置,实际 ${la2 && la2.state})`);
}

console.log('⑧ 长跑:无 NaN / 历史裁剪 / 时间倒序');
{
  const a6 = new AlarmCenter({ hold: 1, simFirst: 5, simEvery: 3, simHold: 2, maxEvents: 8, listMax: 6 }, { seed: 42 });
  for (let i = 0; i < 500; i++) a6.update(1, { devRaw: i % 37 === 0 ? { tempOver: 1 } : {} });
  const s6 = a6.snapshot();
  ok(s6.total > 0, `长跑产生事件(实际 ${s6.total})`);
  ok(s6.total <= 8, `历史裁剪 ≤ maxEvents=8(实际 ${s6.total})`);
  ok(s6.events.every((e) => Number.isFinite(e.time)) && Number.isFinite(s6.simT), `时间戳/快照无 NaN`);
  const times = s6.events.map((e) => e.time);
  ok(times.every((v, i) => i === 0 || v <= times[i - 1]), `事件时间倒序(最新在前)`);
}

console.log('⑨ reset:随时钟重置清空,重新可触发');
ac.reset();
s = ac.snapshot();
ok(s.total === 0 && s.active === 0 && s.simT === 0, `reset 后全部清空(实际 ${s.total}/${s.active}/${s.simT})`);
ac.update(1, { devRaw: { tempOver: 1 } });
s = ac.snapshot();
ok(s.total === 1 && s.events[0].id === 'AL-001', `reset 后序号重置重新触发(实际 ${s.events[0].id})`);

console.log('⑩ 报警源结构自洽');
{
  const ids = ALARM_SOURCES.map((x) => x.id);
  ok(new Set(ids).size === ids.length, `报警源 id 唯一(共 ${ids.length})`);
  ok(ALARM_SOURCES.every((x) => x.device && x.name && x.text && (x.level === 'alarm' || x.level === 'warn')),
    `报警源字段完整(设备/名称/内容/级别)`);
  const ruleN = ALARM_SOURCES.filter((x) => x.trigger).length;
  const simN = ALARM_SOURCES.filter((x) => !x.trigger).length;
  ok(ruleN >= 6 && simN >= 3, `规则源 ${ruleN} + 模拟源 ${simN}(演示双通道齐备)`);
}

console.log(`\n结果:${pass}/${pass + fail} 通过`);
process.exit(fail > 0 ? 1 : 0);
