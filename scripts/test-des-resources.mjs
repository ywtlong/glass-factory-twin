// DT-103 资源/缓冲/日历管理器测试(node 纯逻辑,零 THREE 零 DOM 零网络)
// 覆盖:① 正常占用与释放;② 六种失败原因(含判定优先级);③ 容量铁律(不超容量、不出负数);
//      ④ 重复释放/未知 lease 必须抛错(反证:不能静默吞掉);⑤ 故障恢复、换型到期后可再占用;
//      ⑥ 快照确定性(同操作序列 -> 同字节,重放稳定)。
import { createResourceManager, FAILURE_REASONS, RESOURCE_ERRORS, isCalendarAvailable } from '../src/factory-twin/index.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log(`  OK ${name}`);
  } else {
    fail += 1;
    console.log(`  NG ${name}`);
  }
};

function catchCode(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    return err.code || `NO_CODE:${err.message}`;
  }
}

// 资源集合:单容量机台、双容量机台、批次设备、缓冲、受班制约束的设备
function makeManager() {
  return createResourceManager({
    resources: [
      { id: 'EQ-CUT-01', kind: 'MACHINE', capacity: 1, calendarId: 'CAL-DAY' },
      { id: 'EQ-EDGE-01', kind: 'MACHINE', capacity: 2, calendarId: 'CAL-DAY' },
      { id: 'EQ-FURNACE-01', kind: 'BATCH', capacity: 2, calendarId: 'CAL-DAY' },
      { id: 'BUF-WASH-OUT', kind: 'BUFFER', capacity: 4, calendarId: 'CAL-DAY' },
      { id: 'EQ-SHIFT-01', kind: 'MACHINE', capacity: 1, calendarId: 'CAL-SHIFT' },
      { id: 'EQ-247-01', kind: 'MACHINE', capacity: 1 },
    ],
    calendars: [
      { id: 'CAL-DAY', shifts: [{ startUs: 0, endUs: 86400000000 }], downtime: [] },
      { id: 'CAL-SHIFT', shifts: [{ startUs: 0, endUs: 1000 }], downtime: [{ startUs: 400, endUs: 500 }] },
    ],
  });
}

console.log('1) 正常占用与释放');
{
  const rm = makeManager();
  ok(rm.resourceIds().join(',') === ['BUF-WASH-OUT', 'EQ-247-01', 'EQ-CUT-01', 'EQ-EDGE-01', 'EQ-FURNACE-01', 'EQ-SHIFT-01'].join(','), '资源 id 列表按升序且完整');
  ok(rm.availableCapacity('EQ-CUT-01', 0) === 1, '初始可用容量 = capacity');

  const first = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0, ownerId: 'GL-0001' });
  ok(first.ok === true && typeof first.leaseId === 'string' && /^L-\d{6}$/.test(first.leaseId), `占用成功并下发确定性 leaseId ${first.ok ? first.leaseId : 'N/A'}`);
  ok(rm.usedCapacity('EQ-CUT-01', 0) === 1 && rm.availableCapacity('EQ-CUT-01', 0) === 0, '占用后已用 1、可用 0');
  ok(first.lease.ownerId === 'GL-0001' && first.lease.mode === 'EXCLUSIVE', 'lease 记录 ownerId 与默认 EXCLUSIVE 模式');

  const released = rm.release(first.leaseId, 10);
  ok(released.amount === 1 && rm.usedCapacity('EQ-CUT-01', 10) === 0, '释放后已用归零');
  ok(rm.availableCapacity('EQ-CUT-01', 10) === 1, '释放后容量恢复');
  ok(rm.checkInvariants().length === 0, '正常流程零不变量违反');
}

console.log('2) 失败原因 BUSY / CAPACITY');
{
  const rm = makeManager();
  rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0 });
  const busy = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0 });
  ok(busy.ok === false && busy.reason === 'BUSY', '容量占满后再占用报 BUSY');
  ok(busy.availableCapacity === 0 && busy.capacity === 1, 'BUSY 结果带上容量上下文');

  const rm2 = makeManager();
  rm2.tryAcquire({ resourceId: 'EQ-EDGE-01', atUs: 0, amount: 1 });
  const partial = rm2.tryAcquire({ resourceId: 'EQ-EDGE-01', atUs: 0, amount: 2 });
  ok(partial.ok === false && partial.reason === 'CAPACITY', '剩余容量不足(1 剩、要 2)报 CAPACITY 而非 BUSY');

  const over = rm2.tryAcquire({ resourceId: 'EQ-EDGE-01', atUs: 0, amount: 5 });
  ok(over.reason === 'CAPACITY', '超过总容量的请求报 CAPACITY');

  const batch = rm2.tryAcquire({ resourceId: 'EQ-FURNACE-01', atUs: 0, amount: 2, mode: 'BATCH' });
  ok(batch.ok === true && batch.lease.mode === 'BATCH' && rm2.usedCapacity('EQ-FURNACE-01', 0) === 2, '批次设备一次装 2 片(BATCH 模式)');
  ok(rm2.tryAcquire({ resourceId: 'EQ-FURNACE-01', atUs: 0, amount: 1 }).reason === 'BUSY', '批次装满后报 BUSY');
  rm2.release(batch.leaseId, 5);
  ok(rm2.usedCapacity('EQ-FURNACE-01', 5) === 0, '批次整批释放后归零');
  ok(rm2.checkInvariants().length === 0, '部分失败请求没有留下脏占用');
}

console.log('3) 非法数量与非法时间必须抛错(反证)');
{
  const rm = makeManager();
  ok(catchCode(() => rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0, amount: 0 })) === RESOURCE_ERRORS.INVALID_AMOUNT, 'amount=0 抛 INVALID_AMOUNT');
  ok(catchCode(() => rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0, amount: -2 })) === RESOURCE_ERRORS.INVALID_AMOUNT, 'amount 为负抛 INVALID_AMOUNT');
  ok(catchCode(() => rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0, amount: 1.5 })) === RESOURCE_ERRORS.INVALID_AMOUNT, 'amount 非整数抛 INVALID_AMOUNT');
  ok(catchCode(() => rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: -1 })) === 'INVALID_TIME', '负时间抛 INVALID_TIME');
  ok(catchCode(() => rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: Number.NaN })) === 'INVALID_TIME', 'NaN 时间抛 INVALID_TIME');
  ok(catchCode(() => rm.tryAcquire({ resourceId: 'EQ-GHOST', atUs: 0 })) === RESOURCE_ERRORS.UNKNOWN_RESOURCE, '未注册资源抛 UNKNOWN_RESOURCE');
  ok(rm.usedCapacity('EQ-CUT-01', 0) === 0, '全部非法请求均未产生占用');
}

console.log('4) 重复释放与未知 lease(反证:不能静默通过)');
{
  const rm = makeManager();
  const lease = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0 });
  rm.release(lease.leaseId, 1);
  ok(catchCode(() => rm.release(lease.leaseId, 2)) === RESOURCE_ERRORS.DOUBLE_RELEASE, '第二次释放抛 DOUBLE_RELEASE');
  ok(catchCode(() => rm.release('L-999999', 2)) === RESOURCE_ERRORS.UNKNOWN_LEASE, '未知 leaseId 抛 UNKNOWN_LEASE');
  ok(rm.usedCapacity('EQ-CUT-01', 2) === 0, '重复释放未把已用打成负数');
  ok(rm.checkInvariants().length === 0, '重复释放失败后不变量仍成立');

  const lease2 = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 3 });
  ok(rm.getLease(lease2.leaseId).released === false && rm.getLease(lease.leaseId).released === true, '已释放 lease 保留可追溯记录');
}

console.log('5) 故障 DOWN 与恢复');
{
  const rm = makeManager();
  const held = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0, ownerId: 'GL-0002' });
  const down = rm.setAvailable('EQ-CUT-01', false, 10);
  ok(down.available === false && down.used === 1, '置故障时已持有占用被保留(不抢占)');
  const blocked = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 11 });
  ok(blocked.ok === false && blocked.reason === 'DOWN', '故障期间 acquire 报 DOWN');
  ok(rm.availableCapacity('EQ-CUT-01', 11) === 0, '故障期间可用容量为 0');
  ok(rm.snapshot(11).resources.find((r) => r.id === 'EQ-CUT-01').downSinceUs === 10, '快照记录故障起始时间');

  rm.setAvailable('EQ-CUT-01', true, 20);
  ok(rm.getLease(held.leaseId).released === false, '恢复后原 lease 仍然有效');
  ok(rm.availableCapacity('EQ-CUT-01', 20) === 0, '恢复后仍被原 lease 占满(可用 0)');
  rm.release(held.leaseId, 21);
  const again = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 22 });
  ok(again.ok === true, '恢复并释放后可再次 acquire');
}

console.log('6) 换型 SETUP 与到期恢复');
{
  const rm = makeManager();
  const setup = rm.beginSetup('EQ-EDGE-01', { durationUs: 100, name: 'SWITCH_6MM' }, 0);
  ok(setup.untilUs === 100 && setup.name === 'SWITCH_6MM', '换型区间 [0,100) 正确');
  ok(rm.tryAcquire({ resourceId: 'EQ-EDGE-01', atUs: 50 }).reason === 'SETUP', '换型期间 acquire 报 SETUP');
  ok(rm.tryAcquire({ resourceId: 'EQ-EDGE-01', atUs: 100 }).ok === true, '换型到期(边界 100)即可占用');
  ok(catchCode(() => rm.beginSetup('EQ-CUT-01', 0, 10)) === RESOURCE_ERRORS.INVALID_SETUP, '换型时长 0 抛 INVALID_SETUP');
  ok(catchCode(() => rm.beginSetup('EQ-CUT-01', { durationUs: -5 }, 10)) === RESOURCE_ERRORS.INVALID_SETUP, '换型时长为负抛 INVALID_SETUP');

  const rm2 = makeManager();
  rm2.beginSetup('EQ-CUT-01', 30, 0);
  ok(catchCode(() => rm2.beginSetup('EQ-CUT-01', 30, 10)) === RESOURCE_ERRORS.SETUP_ACTIVE, '换型未结束时叠加抛 SETUP_ACTIVE');
  ok(rm2.snapshot(20).resources.find((r) => r.id === 'EQ-CUT-01').setup.untilUs === 30, '快照暴露换型截止时间');
  ok(rm2.snapshot(30).resources.find((r) => r.id === 'EQ-CUT-01').setup === null, '到期后快照自动清理换型状态');
}

console.log('7) 日历 CALENDAR 阻断');
{
  const rm = makeManager();
  const lease = rm.tryAcquire({ resourceId: 'EQ-SHIFT-01', atUs: 200 });
  ok(lease.ok === true, '班制内(200)可占用');
  rm.release(lease.leaseId, 210);
  const offShift = rm.tryAcquire({ resourceId: 'EQ-SHIFT-01', atUs: 2000 });
  ok(offShift.ok === false && offShift.reason === 'CALENDAR', '班制外(2000)acquire 报 CALENDAR');
  const downtime = rm.tryAcquire({ resourceId: 'EQ-SHIFT-01', atUs: 450 });
  ok(downtime.reason === 'CALENDAR', '计划停机窗内(450)acquire 报 CALENDAR');
  const inShift = rm.tryAcquire({ resourceId: 'EQ-SHIFT-01', atUs: 500 });
  ok(inShift.ok === true, '停机窗结束边界(500)恢复可占用(左闭右开)');

  const allDay = rm.tryAcquire({ resourceId: 'EQ-247-01', atUs: 999999999 });
  ok(allDay.ok === true, '未配置班制的资源视为 24 小时可用');

  ok(isCalendarAvailable(null, 0) === true, '无日历入参视为可用');
  ok(
    isCalendarAvailable({ shifts: [{ startUs: 0, endUs: 10 }], downtime: [] }, 10) === false,
    '班制窗口右端开区间(10 不算在班)',
  );

  // 判定优先级:CALENDAR 先于 BUSY(此刻 1/1 已满,且 2000 不在班制内)
  const calendarFirst = rm.tryAcquire({ resourceId: 'EQ-SHIFT-01', atUs: 2000 });
  ok(calendarFirst.reason === 'CALENDAR', '同刻既满负荷又不在班制时优先报 CALENDAR(原因优先级契约)');
  ok(rm.usedCapacity('EQ-SHIFT-01', 2000) === 1, '班制外时间点上占用仍被保留(日历只阻断新占用)');
  rm.release(inShift.leaseId, 600);
  ok(rm.usedCapacity('EQ-SHIFT-01', 600) === 0, '班制设备释放后归零');
}

console.log('8) 物料 MATERIAL 与原因优先级');
{
  const rm = makeManager();
  const noMaterial = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 0, materialAvailable: false });
  ok(noMaterial.ok === false && noMaterial.reason === 'MATERIAL', '物料未备齐报 MATERIAL');
  ok(FAILURE_REASONS.indexOf('MATERIAL') === 0, 'MATERIAL 是六种原因中的最高优先判定');

  rm.setAvailable('EQ-CUT-01', false, 1);
  const both = rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 2, materialAvailable: false });
  ok(both.reason === 'MATERIAL', '同时缺料且设备故障时报 MATERIAL(不掩盖缺料)');
  rm.setAvailable('EQ-CUT-01', true, 3);
  ok(rm.tryAcquire({ resourceId: 'EQ-CUT-01', atUs: 4 }).ok === true, '恢复正常后 acquire 通过');
  ok(FAILURE_REASONS.length === 6, '失败原因集合恰好六种(契约闭合)');
}

console.log('9) 快照确定性与重放一致');
{
  function run() {
    const rm = makeManager();
    const a = rm.tryAcquire({ resourceId: 'EQ-EDGE-01', atUs: 100, ownerId: 'GL-0003' });
    const b = rm.tryAcquire({ resourceId: 'BUF-WASH-OUT', atUs: 100, ownerId: 'GL-0004' });
    rm.beginSetup('EQ-FURNACE-01', 200, 150);
    rm.setAvailable('EQ-CUT-01', false, 150);
    rm.release(a.leaseId, 300);
    return { a: a.leaseId, b: b.leaseId, snap: JSON.stringify(rm.snapshot(300)) };
  }
  const first = run();
  const second = run();
  ok(first.a === second.a && first.b === second.b, '同操作序列产生同一 leaseId 序列');
  ok(first.snap === second.snap, '同操作序列产生字节一致的快照');

  const snap = JSON.parse(first.snap);
  ok(
    snap.resources.map((r) => r.id).join(',') === 'BUF-WASH-OUT,EQ-247-01,EQ-CUT-01,EQ-EDGE-01,EQ-FURNACE-01,EQ-SHIFT-01',
    '快照资源按 id 升序(可直接做 digest)',
  );
  const edge = snap.resources.find((r) => r.id === 'EQ-EDGE-01');
  ok(edge.used === 0 && edge.free === 2 && edge.leaseIds.length === 0, '释放后快照 used=0、free=capacity');
  const cut = snap.resources.find((r) => r.id === 'EQ-CUT-01');
  ok(cut.available === false && cut.downSinceUs === 150, '快照如实记录故障态');
}

console.log('10) 容量铁律:大量占用后不超容量且不变量成立');
{
  const rm = makeManager();
  const leases = [];
  for (let i = 0; i < 10; i += 1) {
    const result = rm.tryAcquire({ resourceId: 'BUF-WASH-OUT', atUs: i, ownerId: `GL-${i}` });
    if (result.ok) leases.push(result.leaseId);
  }
  ok(leases.length === 4, `容量 4 的缓冲只接纳 4 次占用(实际 ${leases.length})`);
  ok(rm.usedCapacity('BUF-WASH-OUT', 20) === 4, '已用恰好等于容量,未超限');
  ok(rm.checkInvariants().length === 0, '灌满后零不变量违反');
  for (const id of leases) rm.release(id, 30);
  ok(rm.usedCapacity('BUF-WASH-OUT', 30) === 0 && rm.checkInvariants().length === 0, '全部释放后归零且无违反');
  ok(rm.listLeases().filter((l) => l.released).length === 4, 'listLeases 可追溯四条已释放记录');
}

console.log(`\nDT-103 结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
