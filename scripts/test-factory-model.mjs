// DT-101 工厂语义模型与校验器测试(node 纯逻辑,零 THREE 零 DOM 零网络)
// 断言分三组:① 结构与查询 API;② 校验器正例/反例(变异体);③ 只读性与零依赖硬约束。
// 变异体策略:每次只改坏一处,断言校验器必须报出对应 code —— 防止"校验器永远通过"的假绿。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createFactoryModel, validateFactoryModel, formatIssues, MACRO_STATES } from '../src/factory-twin/index.js';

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

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, '..', 'src', 'factory-twin');

// 合法基准规格:钢化线垂直切片(与 05 文档示例同构)
function baseSpec() {
  return {
    schemaVersion: '1.0',
    modelVersion: 'factory-glass-v1',
    metadata: { name: '测试钢化线', units: 'm', upAxis: 'Y', coordinateSystem: 'factory-local' },
    durationProviders: [
      'upDurationV1',
      'cutDurationV1',
      'edgeDurationV1',
      'washDurationV1',
      'temperDurationV1',
      'quenchDurationV1',
    ],
    calendars: [{ id: 'CAL-DAY', shifts: [{ startUs: 0, endUs: 86400000000 }], downtime: [] }],
    lines: [
      {
        id: 'TEMPERING',
        name: '钢化线',
        stationIds: ['ST-UP', 'ST-CUT', 'ST-EDGE', 'ST-FURNACE', 'ST-QUENCH', 'ST-DOWN'],
        routeIds: ['R-TEMPER'],
      },
    ],
    equipment: [
      { id: 'EQ-UP-01', devKey: 'loader', kind: 'MACHINE', capacity: 1, calendarId: 'CAL-DAY', setupPolicy: 'NONE' },
      { id: 'EQ-CUT-01', devKey: 'cutting', kind: 'MACHINE', capacity: 1, calendarId: 'CAL-DAY', setupPolicy: 'EXPLICIT' },
      { id: 'EQ-EDGE-01', devKey: 'edging', kind: 'MACHINE', capacity: 2, calendarId: 'CAL-DAY', setupPolicy: 'EXPLICIT' },
      { id: 'EQ-WASH-01', devKey: 'washing', kind: 'MACHINE', capacity: 1, calendarId: 'CAL-DAY', setupPolicy: 'NONE' },
      { id: 'EQ-FURNACE-01', devKey: 'furnace', kind: 'BATCH', capacity: 2, calendarId: 'CAL-DAY', setupPolicy: 'EXPLICIT' },
      { id: 'EQ-QUENCH-01', devKey: 'quench', kind: 'MACHINE', capacity: 1, calendarId: 'CAL-DAY', setupPolicy: 'NONE' },
    ],
    buffers: [
      { id: 'BUF-RAW', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
      { id: 'BUF-CUT-IN', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
      { id: 'BUF-EDGE-IN', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
      { id: 'BUF-WASH-IN', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
      { id: 'BUF-WASH-OUT', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
      { id: 'BUF-QUENCH-IN', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
      { id: 'BUF-DOWN-OUT', kind: 'BUFFER', capacity: 4, policy: 'FIFO' },
    ],
    operations: [
      {
        id: 'OP-UP',
        macroState: 'PENDING_CUT',
        routeId: 'R-TEMPER',
        resourceIds: ['EQ-UP-01'],
        inputBufferId: 'BUF-RAW',
        outputBufferId: 'BUF-CUT-IN',
        durationProvider: 'upDurationV1',
      },
      {
        id: 'OP-CUT',
        macroState: 'CUTTING',
        routeId: 'R-TEMPER',
        resourceIds: ['EQ-CUT-01'],
        inputBufferId: 'BUF-CUT-IN',
        outputBufferId: 'BUF-EDGE-IN',
        durationProvider: 'cutDurationV1',
      },
      {
        id: 'OP-EDGE',
        macroState: 'EDGING',
        routeId: 'R-TEMPER',
        resourceIds: ['EQ-EDGE-01', 'BUF-EDGE-IN'],
        inputBufferId: 'BUF-EDGE-IN',
        outputBufferId: 'BUF-WASH-IN',
        durationProvider: 'edgeDurationV1',
      },
      {
        id: 'OP-WASH',
        macroState: 'WASHING',
        routeId: 'R-TEMPER',
        resourceIds: ['EQ-WASH-01'],
        inputBufferId: 'BUF-WASH-IN',
        outputBufferId: 'BUF-WASH-OUT',
        durationProvider: 'washDurationV1',
      },
      {
        id: 'OP-TEMPER',
        macroState: 'TEMPERING',
        routeId: 'R-TEMPER',
        resourceIds: ['EQ-FURNACE-01', 'BUF-WASH-OUT'],
        inputBufferId: 'BUF-WASH-OUT',
        outputBufferId: 'BUF-QUENCH-IN',
        durationProvider: 'temperDurationV1',
      },
      {
        id: 'OP-QUENCH',
        macroState: 'TEMPERING',
        routeId: 'R-TEMPER',
        resourceIds: ['EQ-QUENCH-01'],
        inputBufferId: 'BUF-QUENCH-IN',
        outputBufferId: 'BUF-DOWN-OUT',
        durationProvider: 'quenchDurationV1',
      },
    ],
    routes: [{ id: 'R-TEMPER', operationIds: ['OP-UP', 'OP-CUT', 'OP-EDGE', 'OP-WASH', 'OP-TEMPER', 'OP-QUENCH'] }],
    stations: [
      { id: 'ST-UP', equipmentId: 'EQ-UP-01', operationIds: ['OP-UP'], inputBufferId: 'BUF-RAW', outputBufferId: 'BUF-CUT-IN' },
      { id: 'ST-CUT', equipmentId: 'EQ-CUT-01', operationIds: ['OP-CUT'], inputBufferId: 'BUF-CUT-IN', outputBufferId: 'BUF-EDGE-IN' },
      { id: 'ST-EDGE', equipmentId: 'EQ-EDGE-01', operationIds: ['OP-EDGE'], inputBufferId: 'BUF-EDGE-IN', outputBufferId: 'BUF-WASH-IN' },
      { id: 'ST-FURNACE', equipmentId: 'EQ-FURNACE-01', operationIds: ['OP-TEMPER'], inputBufferId: 'BUF-WASH-OUT', outputBufferId: 'BUF-QUENCH-IN' },
      { id: 'ST-QUENCH', equipmentId: 'EQ-QUENCH-01', operationIds: ['OP-QUENCH'], inputBufferId: 'BUF-QUENCH-IN', outputBufferId: 'BUF-DOWN-OUT' },
      { id: 'ST-DOWN', equipmentId: 'EQ-QUENCH-01', operationIds: ['OP-QUENCH'], inputBufferId: 'BUF-DOWN-OUT', outputBufferId: 'BUF-DOWN-OUT' },
    ],
  };
}

// 深拷贝后局部改坏(变异体),保证每个反例只差一处
function mutated(mutator) {
  const spec = JSON.parse(JSON.stringify(baseSpec()));
  mutator(spec);
  return createFactoryModel(spec);
}

function hasCode(result, code) {
  return result.errors.some((issue) => issue.code === code);
}

console.log('1) 建模与查询 API');
{
  const model = createFactoryModel(baseSpec());
  const result = validateFactoryModel(model);
  ok(result.ok === true, `合法规格校验通过(${formatIssues(result)})`);
  ok(result.errors.length === 0 && result.warnings.length === 0, '合法规格零错误零告警');

  const counts = model.counts();
  ok(
    counts.line === 1 && counts.equipment === 6 && counts.buffer === 7 && counts.operation === 6 && counts.route === 1 && counts.station === 6,
    `实体计数正确 ${JSON.stringify(counts)}`,
  );

  ok(model.getLine('TEMPERING')?.name === '钢化线', 'getLine 命中并返回名称');
  ok(model.getEquipment('EQ-FURNACE-01')?.devKey === 'furnace', 'getEquipment 命中 devKey');
  ok(model.get('equipment', 'EQ-FURNACE-01')?.capacity === 2, '通用 get 取出容量 2(批次设备)');
  ok(model.get('equipment', 'EQ-NOT-EXIST') === null && model.has('buffer', 'BUF-NOT-EXIST') === false, '未知 ID 返回 null / false');
  ok(model.get('equipment', null) === null && model.get('bogus-kind', 'X') === null, '空 ID 与未知种类安全返回 null');

  const ops = model.operationsOfRoute('R-TEMPER');
  ok(ops.length === 6 && ops[0].id === 'OP-UP' && ops[5].id === 'OP-QUENCH', '按路线顺序返回工序,不排序');

  ok(model.nextOperation('OP-CUT')?.id === 'OP-EDGE', 'nextOperation 沿路线取后继');
  ok(model.nextOperation('OP-QUENCH') === null, '末道工序后继为 null(边界)');
  ok(model.previousOperation('OP-UP') === null && model.previousOperation('OP-WASH')?.id === 'OP-EDGE', 'previousOperation 首道为 null、中间正确');

  ok(model.routeOfOperation('OP-TEMPER')?.id === 'R-TEMPER', 'routeOfOperation 通过 routeId 反查路线');
  const res = model.resourcesOfOperation('OP-TEMPER');
  ok(res.length === 2 && res[0].id === 'EQ-FURNACE-01' && res[1].id === 'BUF-WASH-OUT', 'resourcesOfOperation 同时解析设备与缓冲');

  ok(model.duplicateIds().length === 0, '合法模型无重复 ID');
  ok(model.modelVersion === 'factory-glass-v1' && model.schemaVersion === '1.0', '版本号来自规格');
  ok(MACRO_STATES.length === 8 && MACRO_STATES[7] === 'FINISHED', '旧八态常量完整(8 项)');
}

console.log('2) 只读性与事实隔离(反证:改模型必须失败)');
{
  const model = createFactoryModel(baseSpec());
  ok(Object.isFrozen(model) && Object.isFrozen(model.getLine('TEMPERING')), '模型与实体均已冻结');
  let threw = false;
  try {
    'use strict';
    model.getEquipment('EQ-FURNACE-01').capacity = 99;
  } catch (err) {
    threw = true;
  }
  ok(threw, '直接改设备容量抛错(冻结生效)');
  ok(model.getEquipment('EQ-FURNACE-01').capacity === 2, '改坏尝试后容量仍为 2');

  const json = model.toJSON();
  json.equipment[0].capacity = 123;
  ok(model.getEquipment('EQ-UP-01').capacity === 1, 'toJSON 是深拷贝,改它不影响模型事实');

  const model2 = createFactoryModel(baseSpec());
  ok(
    JSON.stringify(model.toJSON()) === JSON.stringify(model2.toJSON()),
    '同规格两次建模结果字节一致(无随机 ID/时间戳)',
  );
}

console.log('3) 校验器反例:重复 ID / 缺 ID');
{
  const dupEq = mutated((s) => {
    s.equipment.push({ id: 'EQ-CUT-01', devKey: 'cutting-2', kind: 'MACHINE', capacity: 1, setupPolicy: 'NONE' });
  });
  const r1 = validateFactoryModel(dupEq);
  ok(hasCode(r1, 'DUPLICATE_ID') && r1.ok === false, '同种类重复 ID 报 DUPLICATE_ID');

  const dupCross = mutated((s) => {
    s.buffers.push({ id: 'EQ-WASH-01', kind: 'BUFFER', capacity: 2, policy: 'FIFO' });
  });
  const r2 = validateFactoryModel(dupCross);
  ok(hasCode(r2, 'DUPLICATE_ID'), '跨种类重复 ID 同样报 DUPLICATE_ID');

  const missingId = mutated((s) => {
    s.equipment[0].id = '   ';
  });
  const r3 = validateFactoryModel(missingId);
  ok(hasCode(r3, 'MISSING_ID'), '空/空白 ID 报 MISSING_ID(不臆造 ID)');
}

console.log('4) 校验器反例:引用缺失');
{
  const badResource = mutated((s) => {
    s.operations[1].resourceIds = ['EQ-GHOST-01'];
  });
  const r1 = validateFactoryModel(badResource);
  ok(hasCode(r1, 'MISSING_REF') && r1.errors.some((i) => i.refId === 'EQ-GHOST-01'), '工序引用不存在的设备报 MISSING_REF');

  const badRoute = mutated((s) => {
    s.lines[0].routeIds = ['R-GHOST'];
  });
  ok(hasCode(validateFactoryModel(badRoute), 'MISSING_REF'), '产线引用不存在的路线报 MISSING_REF');

  const badBuffer = mutated((s) => {
    s.operations[2].outputBufferId = 'BUF-GHOST';
  });
  ok(hasCode(validateFactoryModel(badBuffer), 'MISSING_REF'), '工序引用不存在的缓冲报 MISSING_REF');

  const badCalendar = mutated((s) => {
    s.equipment[0].calendarId = 'CAL-GHOST';
  });
  ok(hasCode(validateFactoryModel(badCalendar), 'MISSING_REF'), '设备引用不存在的日历报 MISSING_REF');
}

console.log('5) 校验器反例:路线成环');
{
  // 让 OP-CUT 既在 R-TEMPER 中间,又在 R-LOOP 里被排在 OP-UP 之前 -> 图出现 A->B 与 B->A
  const cyclic = mutated((s) => {
    s.routes.push({ id: 'R-LOOP', operationIds: ['OP-CUT', 'OP-UP'] });
  });
  const result = validateFactoryModel(cyclic);
  ok(hasCode(result, 'ROUTE_CYCLE'), '跨路线环报 ROUTE_CYCLE');
  const cycleIssue = result.errors.find((i) => i.code === 'ROUTE_CYCLE');
  ok(
    cycleIssue && Array.isArray(cycleIssue.path) && cycleIssue.path.length >= 3 && cycleIssue.path[0] === cycleIssue.path[cycleIssue.path.length - 1],
    `环路径首尾闭合 ${cycleIssue ? cycleIssue.path.join(' -> ') : 'N/A'}`,
  );

  const selfRepeat = mutated((s) => {
    s.routes[0].operationIds = ['OP-UP', 'OP-CUT', 'OP-UP'];
  });
  ok(hasCode(validateFactoryModel(selfRepeat), 'ROUTE_CYCLE'), '同路线内工序重复亦判定为环');
}

console.log('6) 校验器反例:容量 / durationProvider / devKey / macroState');
{
  const zeroCap = mutated((s) => {
    s.equipment[0].capacity = 0;
    s.buffers[0].capacity = 0;
  });
  const r1 = validateFactoryModel(zeroCap);
  ok(hasCode(r1, 'INVALID_CAPACITY') && r1.errors.filter((i) => i.code === 'INVALID_CAPACITY').length === 2, 'capacity=0 的设备与缓冲各报一条 INVALID_CAPACITY');

  const negCap = mutated((s) => {
    s.equipment[1].capacity = -3;
  });
  ok(hasCode(validateFactoryModel(negCap), 'INVALID_CAPACITY'), 'capacity 为负报 INVALID_CAPACITY');

  const noCap = mutated((s) => {
    delete s.buffers[0].capacity;
  });
  ok(hasCode(validateFactoryModel(noCap), 'INVALID_CAPACITY'), 'capacity 缺失(非数字)同样报 INVALID_CAPACITY');

  const noProvider = mutated((s) => {
    s.operations[0].durationProvider = null;
  });
  ok(hasCode(validateFactoryModel(noProvider), 'MISSING_DURATION_PROVIDER'), '缺 durationProvider 报 MISSING_DURATION_PROVIDER');

  const ghostProvider = mutated((s) => {
    s.operations[2].durationProvider = 'edgeDurationV9';
  });
  ok(hasCode(validateFactoryModel(ghostProvider), 'UNKNOWN_DURATION_PROVIDER'), '未注册 durationProvider 报 UNKNOWN_DURATION_PROVIDER');

  const dupDev = mutated((s) => {
    s.equipment[3].devKey = 'cutting';
  });
  ok(hasCode(validateFactoryModel(dupDev), 'DUPLICATE_DEV_KEY'), 'devKey 重复报 DUPLICATE_DEV_KEY');

  const noDev = mutated((s) => {
    delete s.equipment[0].devKey;
  });
  ok(hasCode(validateFactoryModel(noDev), 'MISSING_DEV_KEY'), '缺 devKey 报 MISSING_DEV_KEY');

  const badState = mutated((s) => {
    s.operations[0].macroState = 'POLISHING';
  });
  ok(hasCode(validateFactoryModel(badState), 'UNKNOWN_MACRO_STATE'), 'macroState 不属于旧八态报 UNKNOWN_MACRO_STATE');

  const noState = mutated((s) => {
    s.operations[0].macroState = null;
  });
  ok(hasCode(validateFactoryModel(noState), 'MISSING_MACRO_STATE'), '缺 macroState 报 MISSING_MACRO_STATE');
}

console.log('7) 校验器反例:工序/路线互不一致与非法入参');
{
  const mismatch = mutated((s) => {
    s.routes[0].operationIds = ['OP-UP', 'OP-CUT', 'OP-EDGE', 'OP-WASH', 'OP-TEMPER'];
  });
  const r1 = validateFactoryModel(mismatch);
  ok(hasCode(r1, 'ROUTE_OPERATION_MISMATCH'), '工序声明属于某路线但路线未列出 -> ROUTE_OPERATION_MISMATCH');

  const invalid = validateFactoryModel(null);
  ok(invalid.ok === false && hasCode(invalid, 'INVALID_MODEL') && invalid.errors.length === 1, '非模型入参报 INVALID_MODEL 且只报一条');

  ok(formatIssues(invalid).startsWith('FAIL'), 'formatIssues 对失败结果以 FAIL 开头');
  ok(formatIssues(validateFactoryModel(createFactoryModel(baseSpec()))).startsWith('PASS'), 'formatIssues 对通过结果以 PASS 开头');
}

console.log('8) 硬约束:零 THREE / 零 DOM / 零随机');
{
  const files = ['model.js', 'model-validation.js', 'event-queue.js', 'resources.js', 'index.js'];
  let pure = true;
  const offenders = [];
  for (const name of files) {
    const text = readFileSync(join(SRC, name), 'utf8');
    if (/from\s+['"]three['"]/.test(text)) {
      pure = false;
      offenders.push(`${name}:import three`);
    }
    if (/THREE\./.test(text)) {
      pure = false;
      offenders.push(`${name}:THREE.`);
    }
    if (/\b(document|window|requestAnimationFrame)\b/.test(text)) {
      pure = false;
      offenders.push(`${name}:DOM`);
    }
    if (/Math\.random/.test(text)) {
      pure = false;
      offenders.push(`${name}:Math.random`);
    }
  }
  ok(pure, `五个模块零 THREE/零 DOM/零随机 ${offenders.join(',')}`);
}

console.log(`\nDT-101 结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
