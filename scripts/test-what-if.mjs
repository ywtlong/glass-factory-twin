// DT-404 What-if 守卫：产能/吞吐/瓶颈/差量/可行性/纯函数性/可复现性，含边界与变异体。
// 纯 Node 运行：node scripts/test-what-if.mjs
// 判据来源：docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-404（3 次点击完成场景）、
// docs/digital-twin-leapfrog/README.md 8.2（瓶颈吞吐预测相对误差 ≤10%）。
import { runWhatIf, WhatIfError, CHANGE_OPS, FEASIBILITY_CODES } from '../src/twin/what-if.js';

let pass = 0;
let fail = 0;
const ok = (condition, name, detail = '') => {
  if (condition) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const close = (a, b, eps = 1e-6) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= eps;

const throwsCode = (fn, code, name) => {
  try {
    fn();
    ok(false, name, '未抛错');
  } catch (err) {
    ok(err instanceof WhatIfError && err.code === code, name, `code=${err.code || err.name}`);
  }
};

// 基础产线：切割 60s/台（60 片/小时）、钢化 45s/台（80 片/小时）、包装 30s×2 台（240 片/小时）。
// 一小时 50 片需求，因此线产能受切割限制为 60，吞吐被需求限制为 50，不产生排队。
const baseline = () => ({
  horizonSec: 3600,
  stations: [
    { stationId: 'cut', label: '切割', cycleSec: 60, machines: 1, buffer: 30 },
    { stationId: 'temper', label: '钢化', cycleSec: 45, machines: 1, buffer: 20 },
    { stationId: 'pack', label: '包装', cycleSec: 30, machines: 2 },
  ],
  orders: [{ orderId: 'SO-1', quantity: 50 }],
});

console.log('[test-what-if] 基线计算');
const base = runWhatIf({ baseline: baseline(), changes: [] });
ok(close(base.baseline.throughputPerHour, 50), '需求受限时吞吐等于需求速率', `throughput=${base.baseline.throughputPerHour}`);
ok(close(base.baseline.demandPerHour, 50), '需求速率按订单量/时域换算', `demand=${base.baseline.demandPerHour}`);
ok(close(base.baseline.lineCapacityPerHour, 60), '线产能取各工位产能最小值', `line=${base.baseline.lineCapacityPerHour}`);
ok(close(base.baseline.waitSec, 0), '无积压时平均等待为 0', `wait=${base.baseline.waitSec}`);
ok(close(base.baseline.leadTimeSec, 120), '提前期 = 各工位加工时间之和（60+45+15）', `lead=${base.baseline.leadTimeSec}`);
ok(
  close(base.baseline.wip, base.baseline.throughputPerHour * base.baseline.leadTimeSec / 3600, 1e-3),
  'WIP 满足 Little 定律 WIP = 吞吐 × 提前期',
  `wip=${base.baseline.wip}`,
);
ok(base.baseline.bottleneck.stationId === 'cut', '瓶颈识别为利用率最高的切割工位', `bottleneck=${base.baseline.bottleneck.stationId}`);
ok(close(base.baseline.bottleneck.utilization, 0.8333, 1e-3), '切割利用率 50/60', `util=${base.baseline.bottleneck.utilization}`);
ok(base.feasibility.feasible === true && base.feasibility.blockerCount === 0, '需求低于产能时方案可行');
ok(base.delta.throughputPerHour.pct === 0, '空变更的吞吐差量为 0%', `pct=${base.delta.throughputPerHour.pct}`);
ok(base.changes.length === 0 && base.appliedCount === 0, '空变更不产生变更记录');

console.log('[test-what-if] 加设备 / 改节拍 / 改故障率');
const moreDevice = runWhatIf({ baseline: baseline(), changes: [{ op: 'addDevice', stationId: 'cut', count: 1 }] });
ok(close(moreDevice.scenario.stations[0].machines, 2), '加设备后并联机台数 +1');
ok(close(moreDevice.scenario.lineCapacityPerHour, 80), '加设备后线产能抬到第二慢工位', `line=${moreDevice.scenario.lineCapacityPerHour}`);
ok(close(moreDevice.scenario.throughputPerHour, 50), '需求受限时加设备不提升吞吐（避免给出虚假收益）');
ok(moreDevice.delta.bottleneck.changed === true, '瓶颈随加设备转移到钢化', `after=${moreDevice.delta.bottleneck.after}`);
ok(moreDevice.scenario.bottleneck.stationId === 'temper', '瓶颈工位更新为钢化');

const slower = runWhatIf({ baseline: baseline(), changes: [{ op: 'setCycleTime', stationId: 'cut', cycleSec: 90 }] });
ok(close(slower.scenario.lineCapacityPerHour, 40), '改慢节拍后线产能降到 40 片/小时', `line=${slower.scenario.lineCapacityPerHour}`);
ok(close(slower.scenario.throughputPerHour, 40), '产能不足时吞吐被产能封顶', `throughput=${slower.scenario.throughputPerHour}`);
ok(slower.feasibility.feasible === false, '需求超出产能判为不可行');
ok(
  slower.feasibility.violations.some((item) => item.code === FEASIBILITY_CODES.DEMAND_EXCEEDS_CAPACITY),
  '给出 DEMAND_EXCEEDS_CAPACITY 可行性问题',
);
ok(close(slower.scenario.shortfallQty, 10), '缺口数量 = 需求 - 实际产出', `shortfall=${slower.scenario.shortfallQty}`);
ok(close(slower.delta.throughputPerHour.pct, -20, 1e-6), '吞吐差量百分比按基线换算（50→40 为 -20%）', `pct=${slower.delta.throughputPerHour.pct}`);

const faulty = runWhatIf({ baseline: baseline(), changes: [{ op: 'setFailureRate', stationId: 'cut', failureRate: 0.25 }] });
ok(close(faulty.scenario.stations[0].capacityPerHour, 45), '故障率按占机时间折减产能（60×0.75=45）', `cap=${faulty.scenario.stations[0].capacityPerHour}`);
ok(close(faulty.scenario.throughputPerHour, 45), '故障率上升直接压低吞吐', `throughput=${faulty.scenario.throughputPerHour}`);

console.log('[test-what-if] 缓冲与订单');
// 订单翻倍后切割成为瓶颈：需求 100 > 产能 60，积压堆在切割前，缓冲 5 片装不下。
const overrun = runWhatIf({
  baseline: baseline(),
  changes: [{ op: 'scaleOrders', factor: 2 }, { op: 'setBuffer', stationId: 'cut', buffer: 5 }],
});
ok(close(overrun.scenario.demandPerHour, 100), '订单翻倍后需求 100 片/小时', `demand=${overrun.scenario.demandPerHour}`);
ok(close(overrun.scenario.stations[0].queuePieces, 40), '积压量 = (需求-产能)×时域 = 40 片', `queue=${overrun.scenario.stations[0].queuePieces}`);
ok(
  overrun.feasibility.violations.some((item) => item.code === FEASIBILITY_CODES.BUFFER_OVERRUN),
  '积压超过缓冲时报 BUFFER_OVERRUN',
);
const overrunEntry = overrun.feasibility.violations.find((item) => item.code === FEASIBILITY_CODES.BUFFER_OVERRUN);
ok(overrunEntry.severity === 'warning', '缓冲不足是警告而非阻断（吞吐不受影响）');
ok(overrun.scenario.stations[0].blockedUpstream === true, '缓冲被占满的工位标记 blockedUpstream');
ok(overrun.scenario.waitSec > 0, '产生积压后平均等待大于 0', `wait=${overrun.scenario.waitSec}`);

const unlimited = runWhatIf({
  baseline: baseline(),
  changes: [{ op: 'scaleOrders', factor: 2 }, { op: 'setBuffer', stationId: 'cut', buffer: null }],
});
ok(unlimited.scenario.stations[0].buffer === null, 'setBuffer null 表示不限缓冲');
ok(!unlimited.feasibility.violations.some((item) => item.code === FEASIBILITY_CODES.BUFFER_OVERRUN), '不限缓冲时不再报缓冲不足');

console.log('[test-what-if] 被拒变更与非法输入');
const staleChange = runWhatIf({
  baseline: baseline(),
  changes: [{ op: 'addDevice', stationId: 'ghost' }, { op: 'setCycleTime', stationId: 'cut', cycleSec: 30 }],
});
ok(staleChange.rejectedCount === 1 && staleChange.appliedCount === 1, '过期工位变更被拒但后续变更照常生效');
ok(
  staleChange.feasibility.violations.some((item) => item.code === FEASIBILITY_CODES.CHANGE_STATION_UNKNOWN),
  '未知工位报 CHANGE_STATION_UNKNOWN',
);
ok(close(staleChange.scenario.lineCapacityPerHour, 80), '被拒变更不污染其余计算结果（切割提速后瓶颈变钢化）', `line=${staleChange.scenario.lineCapacityPerHour}`);

const zeroMachines = runWhatIf({ baseline: baseline(), changes: [{ op: 'removeDevice', stationId: 'cut', count: 1 }] });
ok(zeroMachines.changes[0].applied === false, '把机台减到 0 视为非法变更并拒绝');
ok(close(zeroMachines.scenario.stations[0].machines, 1), '被拒变更不改变原机台数');

const addedStation = runWhatIf({
  baseline: baseline(),
  changes: [{ op: 'addStation', station: { stationId: 'inspect', cycleSec: 20, machines: 2 } }],
});
ok(addedStation.scenario.stations.length === 4, 'addStation 追加新工位');
ok(close(addedStation.scenario.lineCapacityPerHour, 60), '新工位产能不改变原瓶颈');
ok(
  runWhatIf({ baseline: baseline(), changes: [{ op: 'addStation', station: { stationId: 'cut', cycleSec: 20 } }] }).changes[0].applied === false,
  '重复工位 ID 的新增被拒',
);

console.log('[test-what-if] 边界与 fail-closed');
const emptyDemand = runWhatIf({ baseline: { ...baseline(), orders: [] }, changes: [] });
ok(emptyDemand.scenario.fulfilmentRate === null, '零需求时达成率返回 null 而不是 1', `rate=${emptyDemand.scenario.fulfilmentRate}`);
ok(close(emptyDemand.scenario.throughputPerHour, 0), '零需求时吞吐为 0');
const noStation = runWhatIf({ baseline: { horizonSec: 3600, stations: [], orders: [{ orderId: 'X', quantity: 10 }] } });
ok(noStation.feasibility.feasible === false, '无工位但有需求判为不可行');
ok(
  noStation.feasibility.violations.some((item) => item.code === FEASIBILITY_CODES.NO_STATIONS),
  '无工位报 NO_STATIONS',
);
throwsCode(() => runWhatIf({ baseline: baseline(), changes: [{ op: 'nope' }] }), 'WHATIF_OP_UNKNOWN', '未知算子抛 WHATIF_OP_UNKNOWN');
throwsCode(() => runWhatIf({ baseline: { stations: [{ stationId: 'a', cycleSec: 0 }] } }), 'WHATIF_INPUT_INVALID', '节拍为 0 抛 WHATIF_INPUT_INVALID');
throwsCode(() => runWhatIf({ baseline: { stations: [{ stationId: 'a', cycleSec: 10 }, { stationId: 'a', cycleSec: 10 }] } }), 'WHATIF_INPUT_INVALID', '工位 ID 重复抛错');
throwsCode(() => runWhatIf({ baseline: { stations: [{ stationId: 'a', cycleSec: 10, failureRate: 1 }] } }), 'WHATIF_INPUT_INVALID', '故障率 1 抛错');
throwsCode(() => runWhatIf({ baseline: baseline(), changes: 'oops' }), 'WHATIF_INPUT_INVALID', 'changes 非数组抛错');

console.log('[test-what-if] 纯函数与可复现');
const mutableBaseline = baseline();
const snapshot = JSON.stringify(mutableBaseline);
runWhatIf({ baseline: mutableBaseline, changes: [{ op: 'setCycleTime', stationId: 'cut', cycleSec: 5 }, { op: 'scaleOrders', factor: 3 }] });
ok(JSON.stringify(mutableBaseline) === snapshot, '推演不回写调用方传入的基线对象');
const first = JSON.stringify(runWhatIf({ baseline: baseline(), changes: [{ op: 'addDevice', stationId: 'pack' }] }));
const second = JSON.stringify(runWhatIf({ baseline: baseline(), changes: [{ op: 'addDevice', stationId: 'pack' }] }));
ok(first === second, '同一输入两次运行结果完全一致（无随机、无时钟）');
ok(CHANGE_OPS.includes('addDevice') && CHANGE_OPS.includes('setBuffer'), '导出算子清单覆盖五类变更');
ok(typeof base.summary === 'string' && base.summary.includes('瓶颈工位'), '给出中文结论文案', base.summary.slice(0, 24));

// 变异体反证：把"吞吐不得超过线产能"这条不变量写成断言，再喂一个伪造结果，确认断言真的能抓错。
const throughputInvariant = (result) => result.scenario.throughputPerHour <= result.scenario.lineCapacityPerHour + 1e-9;
ok(throughputInvariant(base) === true, '不变量：吞吐不超过线产能（真实结果）');
const forged = JSON.parse(JSON.stringify(base));
forged.scenario.throughputPerHour = forged.scenario.lineCapacityPerHour + 1;
ok(throughputInvariant(forged) === false, '变异体：伪造超产能吞吐会被不变量抓住');

console.log('');
console.log(`[test-what-if] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
