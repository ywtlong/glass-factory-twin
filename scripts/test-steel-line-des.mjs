// DT-106 / DT-107 / DT-108 / DT-112 钢化线离散事件仿真测试(node 纯逻辑,零 THREE 零 DOM 零网络)。
// 覆盖:
//   ① 语义模型:8 工位链、宏观态投影白名单、设备/缓冲容量、时长 provider、资源规格;
//   ② 运行闭环:数量守恒、资源不超容量、快照字段合法、不变量零违反;
//   ③ 资源约束:缓冲满阻塞(且上游不释放设备)、设备忙等待原因、断料 MATERIAL;
//   ④ 故障:工序暂停 + lease 保留 + 恢复续跑;换型:SETUP 阻断 + 到期恢复;
//   ⑤ 返工与报废:未钢化回磨边、钢化后报废、返工次数上限;
//   ⑥ 齐套:2 片 = 1 件,mate 不计件;
//   ⑦ 确定性:同输入 digest 一致、30x 等效推进、分帧不变性;
//   ⑧ Reset:回到初始态、库存复原、RUN_RESET 落日志。
import {
  createSteelLineModel,
  createDesRunner,
  STEEL_STATIONS,
  STEEL_BUFFERS,
  MACRO_STATES,
  DES_PHASES,
  DES_STATUS,
  DES_REASONS,
} from '../src/factory-twin/index.js';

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

// 统一节拍缩放:真实 85 秒钢化压到 85 毫秒,让测试在毫秒级仿真时长内跑完整条线
const SCALE = 0.001;

function makeDes(extra) {
  const opts = extra && typeof extra === 'object' ? extra : {};
  return createDesRunner({
    seed: opts.seed === undefined ? 42 : opts.seed,
    modelOptions: {
      durationScale: SCALE,
      rawStock: opts.rawStock === undefined ? 40 : opts.rawStock,
      capacities: opts.capacities || {},
    },
  });
}

console.log('1) 语义模型:工位链、缓冲、设备、路线');
{
  const steel = createSteelLineModel({ durationScale: SCALE });
  ok(steel.stations.length === 8, '钢化线恰好 8 个工位(上片/切割/磨边/清洗/钢化/急冷/下片/入库)');
  ok(
    steel.stations.map((s) => s.name).join('>') === '上片>切割>磨边>清洗>钢化>急冷>下片>入库',
    '工位顺序与 02 文档 8.1 工艺链一致',
  );
  ok(steel.temperIndex === 4 && steel.edgeIndex === 2, '钢化与磨边的工位下标固定(返工/不可逆判定依赖)');
  ok(steel.operationCount === 8 && steel.model.listOperations().length === 8, '模型内工序数与工位一致');
  ok(
    steel.model.listOperations().every((op) => op.durationProvider !== null),
    '每条工序都声明了时长 provider(模型校验必备项)',
  );
  ok(steel.checkMacroStates().length === 0, '工位与缓冲的宏观态全部落在旧八态白名单内');
  ok(
    STEEL_STATIONS.every((station) => MACRO_STATES.indexOf(station.macroState) >= 0),
    '工位宏观态取自 MACRO_STATES,没有新增状态',
  );
  ok(
    steel.model.getLine(steel.lineId).stationIds.length === 8 && steel.model.operationsOfRoute(steel.routeId).length === 8,
    '路线与产线都引用完整的 8 个工位/工序',
  );
  ok(
    steel.model.nextOperation('OP-CUT') !== null && steel.model.nextOperation('OP-CUT').id === 'OP-EDGE',
    '模型后继工序查询正确(切割 -> 磨边)',
  );
  ok(steel.model.previousOperation('OP-QUENCH').id === 'OP-TEMPER', '模型前驱工序查询正确(急冷 <- 钢化)');
}

console.log('2) 设备产能、缓冲容量与资源规格');
{
  const steel = createSteelLineModel({ durationScale: SCALE });
  const capacities = new Map(STEEL_BUFFERS.map((b) => [b.id, b.capacity]));
  ok(capacities.get('BUF-FINISHED') === 20, '成品库缓冲容量 20');
  ok(capacities.get('BUF-WASH-IN') === 3, '清洗前缓冲容量 3');
  const temper = steel.model.getEquipment('EQ-TEMPER-01');
  ok(temper.kind === 'BATCH' && temper.capacity === 3, '钢化炉是 BATCH 设备,容量 3(满炉装载)');
  ok(temper.setupPolicy === 'EXPLICIT', '钢化炉换型必须显式下发(不允许隐式插入)');
  const bufferResources = steel.resourceSpecs.filter((item) => item.kind === 'BUFFER');
  ok(
    bufferResources.length === STEEL_BUFFERS.length && bufferResources.every((item) => item.capacity > 0),
    '缓冲作为资源统一注册,且容量全为正',
  );
  ok(
    steel.resourceSpecs.every((item) => item.id && item.capacity > 0),
    '设备与缓冲全部有稳定 ID 与正容量',
  );
  const scaled = createSteelLineModel({ durationScale: SCALE, capacities: { 'BUF-QUENCH-IN': 1, 'EQ-QUENCH-01': 1 } });
  ok(
    scaled.resourceSpecs.find((item) => item.id === 'BUF-QUENCH-IN').capacity === 1 &&
      scaled.resourceSpecs.find((item) => item.id === 'EQ-QUENCH-01').capacity === 1,
    '容量可被 what-if 覆盖(急冷段收窄为 1)',
  );
}

console.log('3) 工序时长 provider:整数微秒 + 厚度敏感');
{
  const steel = createSteelLineModel({ durationScale: SCALE });
  const thin = steel.durationUsOf('OP-TEMPER', { thickness: 5 });
  const thick = steel.durationUsOf('OP-TEMPER', { thickness: 10 });
  ok(Number.isInteger(thin) && thin > 0, `钢化时长是正整数微秒(${thin})`);
  ok(Number.isInteger(thick) && thick > thin, `厚板钢化时长更长(${thick} > ${thin})`);
  ok(steel.durationUsOf('OP-CUT', { thickness: 5 }) === Math.round(steel.durationUsOf('OP-CUT', { thickness: 5 })), '同参数时长可复现');
  ok(steel.durationUsOf('OP-LOAD', {}) === steel.durationUsOf('OP-LOAD', {}), '缺省参数不抛出且结果稳定');
  const setup = steel.setupDurationFor('EQ-TEMPER-01', 5, 8);
  ok(Number.isInteger(setup) && setup >= 60000000, `换型时长是整数微秒且不小于 1 分钟(${setup})`);
  ok(steel.setupDurationFor('EQ-LOADER-01', 5, 8) === 0, '未声明换型策略的设备换型时长为 0');
}

console.log('4) 基本运行闭环:数量守恒 + 不变量零违反 + 快照字段合法');
{
  const des = makeDes({ rawStock: 20 });
  des.startOrder('PO-1', 4, { thickness: 6, orderType: '夹胶', glassName: '超白' });
  const result = des.advanceTo(2000000);
  const stats = des.stats();
  ok(stats.total === 4, '订单 4 片全部建立');
  ok(stats.finished === 4 && stats.wip === 0, `4 片全部入库(实际 finished=${stats.finished})`);
  ok(stats.finished + stats.scrapped + stats.wip === stats.total, '数量守恒:完工 + 报废 + 在制 = 总数');
  ok(des.checkInvariants().length === 0, '整轮运行不变量零违反');
  ok(result.processedEvents > 0 && result.pendingEvents === 0, '推进结束后队列已排空');
  const snapshot = des.snapshot();
  ok(
    snapshot.pieces.every((p) => MACRO_STATES.indexOf(p.state) >= 0),
    '每片宏观态都在旧八态白名单内',
  );
  ok(
    snapshot.pieces.every((p) => DES_PHASES.indexOf(p.phase) >= 0),
    '每片运行相位都在契约枚举内',
  );
  ok(snapshot.pieces.every((p) => Number.isFinite(p.stateT) && p.stateT >= 0), 'stateT 为非负有限数(秒)');
  ok(snapshot.pieces.every((p) => p.thickness === 6), '厚度由订单下发进入片级任务(DT-106)');
  ok(snapshot.lastFinishedId !== null && snapshot.stats.perState.FINISHED === 4, '末片记录与成品分布一致');
  ok(snapshot.rawStock.remaining === 16, `原片库存按片扣减(剩 ${snapshot.rawStock.remaining})`);
}

console.log('5) 资源容量:设备与缓冲的使用量全程不超容量');
{
  const des = makeDes({ rawStock: 20, capacities: { 'BUF-TEMPER-IN': 2, 'EQ-TEMPER-01': 2 } });
  des.startOrder('PO-1', 5, { thickness: 5 });
  let overflow = 0;
  let maxUsed = 0;
  for (let t = 10000; t <= 1500000; t += 10000) {
    des.advanceTo(t);
    const resources = des.snapshot().resources;
    for (let i = 0; i < resources.length; i += 1) {
      const row = resources[i];
      if (row.used > row.capacity) overflow += 1;
      if (row.id === 'EQ-TEMPER-01') maxUsed = Math.max(maxUsed, row.used);
    }
  }
  ok(overflow === 0, '任意采样时刻都没有资源超容量');
  ok(maxUsed <= 2 && maxUsed > 0, `钢化炉同时占用不超过容量 2(峰值 ${maxUsed})`);
  ok(des.checkInvariants().length === 0, '高频采样下不变量依然成立');
  const temperStats = des.resourceStats().find((row) => row.id === 'EQ-TEMPER-01');
  ok(temperStats.utilization >= 0 && temperStats.utilization <= 1, '利用率落在 [0,1]');
  ok(temperStats.busyUs + temperStats.idleUs === temperStats.capacity * des.nowUs(), '占用 + 空闲 = 容量 × 时长(时间账本闭合)');
}

console.log('6) 阻塞:出口缓冲满时上游保留设备 lease');
{
  const des = makeDes({ rawStock: 20, capacities: { 'BUF-QUENCH-IN': 1, 'EQ-QUENCH-01': 1, 'EQ-TEMPER-01': 1 } });
  des.startOrder('PO-1', 8, { thickness: 5 });
  let blockedSample = null;
  for (let t = 20000; t <= 2000000; t += 20000) {
    des.advanceTo(t);
    const pieces = des.snapshot().pieces;
    const blocked = pieces.filter((p) => p.status === DES_STATUS.BLOCKED);
    if (blocked.length > 0) {
      blockedSample = { atUs: t, piece: blocked[0] };
      break;
    }
  }
  ok(blockedSample !== null, '收窄急冷段后出现阻塞态');
  ok(blockedSample !== null && blockedSample.piece.resourceId !== null, '阻塞的片仍持有设备 lease(未提前释放)');
  ok(blockedSample !== null && blockedSample.piece.waitReason === DES_REASONS.OUTPUT_BLOCKED, '阻塞原因码为 OUTPUT_BLOCKED');
  const stats = des.stats();
  ok(stats.waitReasons[DES_REASONS.OUTPUT_BLOCKED] > 0, '阻塞次数进入等待原因计数');
  ok(stats.waitReasons[DES_REASONS.BUFFER_FULL] > 0, '缓冲满导致的排队也进入原因计数');
  ok(des.checkInvariants().length === 0, '阻塞场景不变量零违反');
}

console.log('7) 断料:缺原片阻塞 + 补货恢复 + 库存不为负');
{
  const des = makeDes({ rawStock: 1 });
  des.startOrder('PO-1', 3, { thickness: 5 });
  des.advanceTo(500000);
  let stats = des.stats();
  ok(stats.waitingMaterial === 2, `库存 1 张时 2 片等待原片(实际 ${stats.waitingMaterial})`);
  ok(stats.waitReasons[DES_REASONS.MATERIAL] > 0, '缺料原因进入等待原因计数(断料可解释)');
  ok(stats.rawStockRemaining === 0, '库存不会被扣成负数');
  const shortage = des.events().filter((e) => e.eventType === 'RESOURCE_REQUESTED' && e.reasonCode === DES_REASONS.MATERIAL);
  ok(shortage.length > 0 && shortage[0].resourceId === 'RAW-STOCK', '缺料以物料请求失败的形式落日志');
  const restocked = des.restock(5);
  ok(restocked.ok === true && restocked.remaining === 3, '补货 5 张后立刻被等待的 2 片领走,余 3 张');
  des.advanceTo(3000000);
  stats = des.stats();
  ok(stats.finished === 3, '补货后 3 片全部完工(缺料解除)');
  ok(stats.rawStockRemaining === 3, '库存按实际投料扣减(1 + 5 - 3 = 3)');
  ok(des.checkInvariants().length === 0, '断料 + 补货全流程不变量零违反');
}

console.log('8) 故障:工序暂停、lease 保留、恢复续跑');
{
  const des = makeDes({ rawStock: 20 });
  des.startOrder('PO-1', 2, { thickness: 8 });
  des.advanceTo(60000);
  const before = des.snapshot().pieces.filter((p) => p.status === DES_STATUS.PROCESS && p.resourceId === 'EQ-TEMPER-01');
  ok(before.length === 2, '两片正在钢化炉内加工');
  const fault = des.injectFault('EQ-TEMPER-01', 400000);
  ok(fault.ok === true && fault.paused === 2, '注入故障后两片被暂停');
  const pausedSnapshot = des.snapshot();
  ok(pausedSnapshot.pieces.filter((p) => p.status === DES_STATUS.PAUSED).length === 2, '暂停态在快照里可见');
  const temperRow = pausedSnapshot.resources.find((r) => r.id === 'EQ-TEMPER-01');
  ok(temperRow.available === false && temperRow.used === 2, '故障期间 lease 保留(占用仍为 2)');
  ok(temperRow.downSinceUs === 60000, '快照记录故障起始时刻');
  const downEvent = des.events().filter((e) => e.eventType === 'RESOURCE_FAILED');
  ok(downEvent.length === 1 && downEvent[0].reasonCode === DES_REASONS.DOWN, '故障以 RESOURCE_FAILED + DOWN 原因落日志');
  des.advanceTo(2000000);
  const after = des.stats();
  ok(after.finished === 2, '恢复后暂停的两片续跑并完工');
  ok(after.waitReasons[DES_REASONS.DOWN] > 0, '故障等待原因进入统计');
  const restored = des.events().filter((e) => e.eventType === 'RESOURCE_RESTORED');
  ok(restored.length === 1 && restored[0].attributes.resumedCount === 2, '恢复事件记录续跑片数');
  ok(des.checkInvariants().length === 0, '故障 + 恢复不变量零违反');
}

console.log('9) 换型:SETUP 阻断新占用,到期自动恢复');
{
  const des = makeDes({ rawStock: 20 });
  des.startOrder('PO-1', 3, { thickness: 5 });
  des.advanceTo(6000);
  const setup = des.startSetup('EQ-EDGE-01', 100000, 'SWITCH_8MM');
  ok(setup.ok === true && setup.untilUs === 106000, '换型区间 [6000,106000) 正确下发');
  const busyReject = des.startSetup('EQ-EDGE-01', 50000, 'DUP');
  ok(busyReject.ok === false && busyReject.reason === 'SETUP_ACTIVE', '换型未结束不得叠加(资源管理器拒绝)');
  des.advanceTo(20000);
  const row = des.snapshot().resources.find((r) => r.id === 'EQ-EDGE-01');
  ok(row.setup !== null && row.setup.untilUs === 106000, '换型期间快照暴露截止时刻');
  ok(row.free === row.capacity - row.used && des.stats().waitReasons[DES_REASONS.SETUP] > 0, '换型期间设备不可占用并计入原因统计');
  const setupWaiting = des.snapshot().pieces.filter((p) => p.waitReason === DES_REASONS.SETUP);
  ok(setupWaiting.length > 0, '等换型的片在快照里带 SETUP 原因(等待可解释)');
  des.advanceTo(120000);
  const afterSetup = des.snapshot().resources.find((r) => r.id === 'EQ-EDGE-01');
  ok(afterSetup.setup === null, '换型到期后快照自动清理换型态');
  const setupEvents = des.events().filter((e) => e.eventType === 'SETUP_STARTED' || e.eventType === 'SETUP_FINISHED');
  ok(setupEvents.length >= 2, '换型开始与结束都落日志');
}

console.log('10) 返工与报废');
{
  const des = makeDes({ rawStock: 20 });
  const ids = des.startOrder('PO-1', 1, { thickness: 5 });
  des.advanceTo(10000);
  const mid = des.piece(ids[0]);
  ok(mid !== null && mid.tempered === false, '前段工序上尚未钢化');
  const rework = des.recordDefect(ids[0], '崩边');
  ok(rework.ok === true && rework.action === 'REWORK', '未钢化缺陷走返工处置');
  ok(rework.opIndex === 2 && des.piece(ids[0]).opIndex === 2, '返工退回磨边工位(opIndex=2)');
  ok(des.stats().reworked === 1 && des.stats().waitReasons[DES_REASONS.REWORK] > 0, '返工次数与原因都进入统计');
  const reworkEvent = des.events().filter((e) => e.eventType === 'REWORK_REQUESTED');
  ok(reworkEvent.length === 1 && reworkEvent[0].reasonCode === '崩边', '返工带缺陷原因落日志');
  des.advanceTo(5000000);
  ok(des.piece(ids[0]).status === DES_STATUS.DONE, '返工后仍能走完全线完工');

  const des2 = makeDes({ rawStock: 20 });
  const ids2 = des2.startOrder('PO-2', 1, { thickness: 5 });
  des2.advanceTo(30000);
  const tempered = des2.piece(ids2[0]);
  ok(tempered.tempered === true, '此时已过钢化(不可逆工序)');
  const scrap = des2.recordDefect(ids2[0], '崩边');
  ok(scrap.ok === true && scrap.action === 'SCRAP', '钢化后崩边只能报废');
  ok(des2.stats().scrapped === 1 && des2.stats().wip === 0, '报废片退出在制统计');
  ok(des2.checkInvariants().length === 0, '报废路径不变量零违反');
  ok(des2.events().some((e) => e.eventType === 'PIECE_SCRAPPED'), '报废落 PIECE_SCRAPPED 日志');
}

console.log('11) 齐套:2 片 = 1 件,mate 不计件');
{
  const des = makeDes({ rawStock: 20 });
  const ids = des.startOrder('PO-KIT', 3, { thickness: 5, orderType: '中空', kitting: true });
  ok(ids.length === 6, '3 件中空 = 6 片(成组投料)');
  const snapshot = des.snapshot();
  ok(
    snapshot.pieces.filter((p) => p.kitRole === 'lead').length === 3 &&
      snapshot.pieces.filter((p) => p.kitRole === 'mate').length === 3,
    'lead 与 mate 各 3 片,角色齐全',
  );
  ok(des.checkInvariants().length === 0, '齐套不变量(lead/mate 各一)成立');
  des.advanceTo(3000000);
  const stats = des.stats();
  ok(stats.total === 6 && stats.finished === 6, '6 片全部入库');
  ok(stats.unitsFinished === 3, `件口径 3 件(配片不计件,实际 ${stats.unitsFinished})`);
  ok(stats.wipUnits === 0, '在制投料单位按件计,mate 不计');
  ok(des.events().some((e) => e.eventType === 'KIT_CREATED'), '齐套组建立落 KIT_CREATED 日志');
}

console.log('12) 确定性:同输入 digest 一致 + 30x 等效推进 + 分帧不变性');
{
  const runOnce = (steps) => {
    const des = makeDes({ seed: 7, rawStock: 20 });
    des.startOrder('PO-1', 5, { thickness: 6, orderType: '夹胶' });
    for (let i = 0; i < steps.length; i += 1) des.advanceTo(steps[i]);
    return des;
  };
  const a = runOnce([2000000]);
  const b = runOnce([2000000]);
  ok(a.digest() === b.digest(), '同输入两次运行 digest 一致');
  ok(JSON.stringify(a.stats()) === JSON.stringify(b.stats()), '同输入两次运行统计一致');
  const c = runOnce([50000, 100000, 200000, 400000, 800000, 1600000, 2000000]);
  ok(a.digest() === c.digest(), '分帧推进(7 帧)与单帧推进 digest 一致(帧分割不变性)');
  const d = runOnce([20000, 40000, 80000, 120000]);
  ok(d.digest() !== a.digest(), '推进到不同仿真时刻 digest 不同(说明 digest 真的覆盖了事实)');
  ok(d.stats().finished < a.stats().finished, '较早时刻确实还有在制品(digest 差异不是巧合)');
  // 30x:同一仿真时域,每帧步长放大 30 倍,事件序列必须一致
  const at30x = (target) => {
    const des = makeDes({ seed: 7, rawStock: 20 });
    des.startOrder('PO-1', 5, { thickness: 6, orderType: '夹胶' });
    for (let t = 0; t < target; t += 300000) des.advanceTo(Math.min(t + 300000, target));
    return des;
  };
  const e = at30x(2000000);
  ok(e.digest() === a.digest(), '30x 步长推进与 1x 推进在同一仿真时域内事件一致');
  ok(desEventsSorted(a), '事件日志顺序按 (atUs, seq) 单调(乱序即确定性失效)');
  const seqs = a.events().map((ev) => ev.seq);
  ok(seqs.every((seq, i) => i === 0 || seq > seqs[i - 1]), '事件 seq 严格递增');
  ok(a.events().every((ev) => Number.isInteger(ev.atUs) && ev.atUs >= 0), '所有事件时间是整数微秒');
}

function desEventsSorted(des) {
  const events = des.events();
  for (let i = 1; i < events.length; i += 1) {
    if (events[i].atUs < events[i - 1].atUs) return false;
  }
  return true;
}

console.log('13) Reset 事务');
{
  const des = makeDes({ rawStock: 12 });
  des.startOrder('PO-1', 3, { thickness: 5 });
  des.advanceTo(800000);
  const digestBefore = des.digest();
  const reset = des.reset();
  ok(reset.ok === true && reset.resetCount === 1, 'reset 返回成功并记录次数');
  ok(des.nowUs() === 0, 'reset 后仿真时间回到 0');
  ok(des.stats().total === 0 && des.pendingEvents() === 0, 'reset 后无在制片、无挂起事件');
  ok(des.snapshot().rawStock.remaining === 12, 'reset 后原片库存复原');
  ok(des.checkInvariants().length === 0, 'reset 后不变量成立');
  ok(des.digest() !== digestBefore, 'reset 追加 RUN_RESET,digest 变化(历史不可篡改)');
  ok(des.events().some((e) => e.eventType === 'RUN_RESET'), 'RUN_RESET 落事件日志');
  // reset 之后重新投料,行为与首轮等价(除了日志起点)
  des.startOrder('PO-1', 3, { thickness: 5 });
  des.advanceTo(800000);
  ok(des.stats().finished + des.stats().wip === 3, 'reset 后可重新投料并正常推进');
}

console.log(`\nDT-108 钢化线 DES 结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
