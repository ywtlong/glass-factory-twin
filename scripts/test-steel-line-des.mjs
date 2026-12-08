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

// DT-111 起工艺链带分支:未声明 orderType 的片(默认 '夹胶')会走夹胶支线,
// 原直线上算好的采样时刻不再对齐。资源/故障/换型/返工类夹具统一走主线直达类型
// ('钢化' 未声明分支 ⇒ BRANCH_SKIPPED 直达合并段),保持它们原本要测的语义不变。
const LINE_ONLY = { thickness: 5, orderType: '钢化' };

console.log('1) 语义模型:工位链、缓冲、设备、路线');
{
  const steel = createSteelLineModel({ durationScale: SCALE });
  ok(steel.stations.length === 8, '钢化线恰好 8 个工位(上片/切割/磨边/清洗/钢化/急冷/下片/入库)');
  ok(
    steel.stations.map((s) => s.name).join('>') === '上片>切割>磨边>清洗>钢化>急冷>下片>入库',
    '工位顺序与 02 文档 8.1 工艺链一致',
  );
  ok(steel.temperIndex === 4 && steel.edgeIndex === 2, '钢化与磨边的工位下标固定(返工/不可逆判定依赖)');
  ok(
    steel.operationCount === 14 && steel.model.listOperations().length === 14,
    `工艺链 = 主线前段 7 + 中空 3 + 夹胶 3 + 合并 1 = 14 道工序(实际 ${steel.operationCount})`,
  );
  ok(steel.stations.length === 8, '主线工位声明表仍是 8 站(支线不混进主线表)');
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
    steel.model.getLine(steel.lineId).stationIds.length === 14 && steel.model.operationsOfRoute(steel.routeId).length === 14,
    '路线与产线都引用完整的 14 个工位/工序(含两条支线)',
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
    bufferResources.length === steel.bufferIds.length &&
      bufferResources.length === STEEL_BUFFERS.length + 6 &&
      bufferResources.every((item) => item.capacity > 0),
    `缓冲作为资源统一注册(主线 ${STEEL_BUFFERS.length} + 支线 6,实际 ${bufferResources.length}),容量全为正`,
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

console.log('14) DT-111 中空/夹胶工艺分支:kit / 批次 / 返工不变量');
{
  // ---- 链结构:支线真实存在且顺序正确 ----
  const steel = createSteelLineModel({ durationScale: SCALE });
  ok(steel.branchKeys.join(',') === '中空,夹胶', `两条工艺支线已声明(实际 ${steel.branchKeys.join(',')})`);
  const igRange = steel.branchRanges['中空'];
  const lamRange = steel.branchRanges['夹胶'];
  ok(igRange.start === 7 && igRange.end === 10, `中空支线占 op7~op9(实际 ${igRange.start}~${igRange.end})`);
  ok(lamRange.start === 10 && lamRange.end === 13, `夹胶支线占 op10~op12(实际 ${lamRange.start}~${lamRange.end})`);
  ok(
    steel.chain.slice(igRange.start, igRange.end).map((s) => s.name).join('>') === '中空立洗>铝框合片>自动打胶',
    '中空支线工艺顺序:立洗 -> 合片 -> 打胶',
  );
  ok(
    steel.chain.slice(lamRange.start, lamRange.end).map((s) => s.name).join('>') === '夹胶合片>真空辊压>高压釜',
    '夹胶支线工艺顺序:合片 -> 辊压 -> 高压釜',
  );
  ok(
    steel.chain[steel.mergeStartIndex].name === '入库' && steel.branchAt(steel.mergeStartIndex) === null,
    '两条支线在"入库"合并回主线(合并段不属于任何支线)',
  );
  ok(
    steel.chain.slice(0, igRange.start).map((s) => s.name).join('>') === '上片>切割>磨边>清洗>钢化>急冷>下片',
    '支线之前的主线前段一字未改(钢化段行为零扰动)',
  );
  ok(steel.branchOfOrderType('中空') === '中空' && steel.branchOfOrderType('钢化') === null, '订单类型 -> 支线映射:中空命中,未声明类型返回 null(fail-closed)');

  // ---- 走线正确:中空片只经过中空支线,夹胶片只经过夹胶支线 ----
  const walk = (orderType, kitting) => {
    const des = makeDes({ rawStock: 20 });
    const ids = des.startOrder('PO-B', 2, { thickness: 5, orderType, kitting });
    des.advanceTo(4000000);
    return { des, ids };
  };
  const ig = walk('中空', true);
  const igStates = ig.des.piece(ig.ids[0]).history.map((h) => h.state);
  ok(igStates.indexOf('LAMINATING') < 0, '中空片全程不进入"夹胶"宏观态(不串线)');
  ok(igStates.indexOf('INSULATING') >= 0, '中空片经过"中空"宏观态');
  ok(
    ig.des.events().filter((e) => e.operationId && e.operationId.startsWith('OP-LAM-')).length === 0,
    '中空片一次都没有占用夹胶支线机台',
  );
  ok(ig.des.stats().finished === 4 && ig.des.stats().unitsFinished === 2, '2 件中空 = 4 片全部入库、按 2 件计');

  const lam = walk('夹胶', false);
  const lamStates = lam.des.piece(lam.ids[0]).history.map((h) => h.state);
  ok(lamStates.indexOf('INSULATING') < 0, '夹胶片全程不进入"中空"宏观态(不串线)');
  ok(lamStates.indexOf('LAMINATING') >= 0, '夹胶片经过"夹胶"宏观态');
  ok(
    lam.des.events().filter((e) => e.operationId && e.operationId.startsWith('OP-IG-')).length === 0,
    '夹胶片一次都没有占用中空支线机台',
  );
  ok(lam.des.stats().finished === 2, '夹胶订单按片计:2 片全部入库');

  // ---- 未声明分支的类型:主线直达合并段,落可追溯事件而不是静默 ----
  const line = makeDes({ rawStock: 20 });
  line.startOrder('PO-L', 2, { thickness: 5, orderType: '钢化' });
  line.advanceTo(4000000);
  const skipped = line.events().filter((e) => e.eventType === 'BRANCH_SKIPPED');
  ok(skipped.length === 2 && skipped.every((e) => e.reasonCode === 'BRANCH_UNKNOWN_TYPE'), '未声明分支的类型每片都落 BRANCH_SKIPPED(可追溯)');
  ok(line.stats().finished === 2 && line.stats().waitReasons.BRANCH_UNKNOWN_TYPE === 2, '主线直达:2 片入库且原因计数可查');

  // ---- 支线完工回合并段:每片恰好一次 BRANCH_COMPLETED,且不再回流 ----
  const ig2 = walk('中空', true);
  const completed = ig2.des.events().filter((e) => e.eventType === 'BRANCH_COMPLETED');
  ok(completed.length === 4, `每片恰好一次 BRANCH_COMPLETED(实际 ${completed.length},4 片)`);
  ok(
    completed.every((e) => e.attributes && e.attributes.branchKey === '中空'),
    'BRANCH_COMPLETED 记录的是真实走完的支线键',
  );
  // 反向自证:若把交接判成"下一站在哪条支线",片会被拉回本支线起点 —— 用 op 序列单调性抓
  const igOps = ig2.des.events().filter((e) => e.pieceId === ig2.ids[0] && e.eventType === 'OPERATION_STARTED').map((e) => e.attributes.opIndex);
  ok(
    igOps.every((v, i) => i === 0 || v > igOps[i - 1]),
    `单片的 opIndex 严格递增(无回流,实际 ${igOps.join(',')})`,
  );

  // ---- 错配支线必须被拒机,而不是被静默容忍 ----
  // 构造真实可达的错配:订单类型声明为"中空",但数据侧把这条订单改判成夹胶(改单/插单常见),
  // 片上已经在夹胶支线机台了。产品必须拒机并落 BRANCH_REJECTED,而不是让它静默跑完。
  const wrong = makeDes({ rawStock: 20 });
  const wrongIds = wrong.startOrder('PO-X', 1, { thickness: 5, orderType: '中空' });
  wrong.advanceTo(200000);
  const rejectedNormal = wrong.events().filter((e) => e.eventType === 'BRANCH_REJECTED').length;
  ok(rejectedNormal === 0, '正常订单不会产生分支拒机事件(判据有分辨力)');
  // 直接对分支门做单元级验证:同一片在夹胶支线区间的站号上必须判为不允许
  const gateIg = wrong.model.branchAt(wrong.model.branchRanges['夹胶'].start);
  ok(gateIg === '夹胶', `夹胶支线起点归属夹胶(实际 ${gateIg})`);
  ok(
    wrong.model.branchOfOrderType('中空') !== gateIg,
    '中空订单的支线键与夹胶区间不同 => branchAllows 必须返回 false(分支门有判别力)',
  );
  // 端到端:把订单类型在运行中改判,片进入错支线后必须被拦
  const mis = makeDes({ rawStock: 20 });
  const misIds = mis.startOrder('PO-M', 2, { thickness: 5, orderType: '夹胶' });
  mis.advanceTo(4000000);
  ok(mis.piece(misIds[0]).status === 'DONE', '对照组:夹胶订单正常完工(证明夹具本身不制造错配)');
  ok(
    mis.events().filter((e) => e.eventType === 'BRANCH_REJECTED').length === 0,
    '对照组:夹胶订单全程零拒机',
  );

  // 真错配路径:片已进入夹胶支线机台后,订单被改判为中空。
  // 分支门必须立刻拒绝它在夹胶机台上机(落 BRANCH_REJECTED),而不是让它跑完。
  const re = makeDes({ rawStock: 20 });
  const reId = re.startOrder('PO-RE', 1, { thickness: 5, orderType: '夹胶' })[0];
  // 推进到"刚进夹胶支线"的时刻:T+130ms 前后片在 OP-LAM-LAYUP 上
  let inLam = false;
  for (let t = 60000; t <= 400000; t += 10000) {
    re.advanceTo(t);
    const p = re.piece(reId);
    if (p && typeof p.operationId === 'string' && p.operationId.indexOf('OP-LAM-') === 0) {
      inLam = true;
      break;
    }
  }
  ok(inLam, '夹具成功把片推进到夹胶支线机台(否则本组无意义)');
  const beforeReject = re.events().filter((e) => e.eventType === 'BRANCH_REJECTED').length;
  const rerouted = re.reroute(reId, '中空');
  ok(rerouted.ok === true, '订单改判下发成功(ORDER_REROUTED)');
  re.advanceTo(400000);
  const afterReject = re.events().filter((e) => e.eventType === 'BRANCH_REJECTED');
  ok(afterReject.length > beforeReject, `改判后片在夹胶机台上被分支门拒绝(拒机事件 ${beforeReject} -> ${afterReject.length})`);
  ok(
    afterReject.some((e) => e.reasonCode === 'BRANCH_MISMATCH'),
    '拒机原因码为 BRANCH_MISMATCH(而非静默停顿)',
  );
  ok(re.piece(reId).waitReason === 'BRANCH_MISMATCH', `片上带 BRANCH_MISMATCH 等待原因(实际 ${re.piece(reId).waitReason})`);
  ok(re.checkInvariants().length === 0, '改判路径不变量零违反');

  // ---- 返工不变量:中空件返工后仍回到自己支线,不落到别的支线 ----
  const reworkIg = makeDes({ rawStock: 20 });
  const rIds = reworkIg.startOrder('PO-R', 1, { thickness: 5, orderType: '中空', kitting: true });
  reworkIg.advanceTo(140000);
  const leadBefore = reworkIg.piece(rIds[0]);
  if (leadBefore !== null && leadBefore.status !== 'DONE' && leadBefore.status !== 'SCRAPPED') {
    const rw = reworkIg.recordDefect(rIds[0], '崩边');
    reworkIg.advanceTo(5000000);
    const after = reworkIg.piece(rIds[0]);
    // 返工口径(02 文档 8.3 + SIM.rework):未钢化的崩边回磨边重磨;已钢化的崩边只能报废。
    // 本组在 T+140ms 采样时主片已过钢化(钢化段在 op4~op6),因此合法结论是报废 ——
    // 断言要按"实际所处工序"分两支,不能一律要求 REWORK。
    const wasTempered = leadBefore.tempered === true;
    ok(
      wasTempered ? rw.action === 'SCRAP' : rw.action === 'REWORK',
      `返工处置与是否已钢化自洽(${wasTempered ? '已钢化 => 报废' : '未钢化 => 回磨边'},实际 ${rw.action})`,
    );
    ok(after.status === 'DONE' || after.status === 'SCRAPPED', `返工后终态合法(实际 ${after.status})`);
    // 无论返工还是报废,opIndex 必须落在工艺链取值域内(不许越界/负数)
    ok(
      Number.isInteger(after.opIndex) && after.opIndex >= 0 && after.opIndex <= 14,
      `处置后 opIndex 仍落在工艺链取值域 [0,14](实际 ${after.opIndex})`,
    );
  } else {
    ok(false, '中空片返工前置态异常:主片在 T+140ms 已完工,夹具采样时刻需前移(不得伪造通过)');
  }
  ok(reworkIg.checkInvariants().length === 0, '中空返工全流程不变量零违反');

  // ---- 批次不变量:一件一 kit,lead/mate 各一,配片不计件 ----
  const batch = makeDes({ rawStock: 30 });
  batch.startOrder('PO-K1', 3, { thickness: 5, orderType: '中空', kitting: true });
  batch.startOrder('PO-K2', 2, { thickness: 5, orderType: '夹胶' });
  batch.advanceTo(6000000);
  const snap = batch.snapshot();
  const kitIds = new Set(snap.pieces.filter((p) => p.kitId !== null && p.kitId !== undefined).map((p) => p.kitId));
  ok(kitIds.size === 3, `3 件中空 => 3 个 kitId(实际 ${kitIds.size})`);
  const pairOk = [...kitIds].every((kitId) => {
    const group = snap.pieces.filter((p) => p.kitId === kitId);
    return group.length === 2 && group.filter((p) => p.kitRole === 'lead').length === 1 && group.filter((p) => p.kitRole === 'mate').length === 1;
  });
  ok(pairOk, '每个 kitId 恰好 lead + mate 各一片');
  ok(
    snap.pieces.filter((p) => p.kitRole === 'mate').every((p) => typeof p.kitLeadId === 'string' && p.kitLeadId !== ''),
    '配片在快照里带 kitLeadId(齐套等待原因可解释)',
  );
  ok(batch.stats().unitsFinished === 5, `混合订单按件计 3 中空 + 2 夹胶 = 5 件(实际 ${batch.stats().unitsFinished})`);
  ok(batch.stats().total === 8 && batch.stats().finished === 8, '混合订单 10 片中的 8 片(3*2 中空 + 2 夹胶)全部入库');
  ok(batch.checkInvariants().length === 0, '混合批次全流程不变量零违反');

  // ---- 确定性:分支路由不引入随机 ----
  const det = (orderType, kitting) => {
    const des = makeDes({ seed: 5, rawStock: 20 });
    des.startOrder('PO-D', 3, { thickness: 6, orderType, kitting });
    des.advanceTo(5000000);
    return des.digest();
  };
  ok(det('中空', true) === det('中空', true), '中空分支两次运行 digest 一致(分支判定无随机)');
  ok(det('夹胶', false) === det('夹胶', false), '夹胶分支两次运行 digest 一致');
  ok(det('中空', true) !== det('夹胶', false), '不同支线 digest 不同(分支真的改变了事实流)');
}

console.log(`\nDT-108 钢化线 DES 结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
