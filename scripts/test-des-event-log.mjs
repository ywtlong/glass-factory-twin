// DT-104 确定性事件日志测试(node 纯逻辑,零 THREE 零 DOM 零网络)
// 覆盖:① 必填字段与类型校验(反证:必须抛错而不是静默纠正);
//      ② atUs 整数微秒闸门(负数 / 小数 / NaN / Infinity 全部拒收);
//      ③ seq 单调、显式 seq 越权拒收;
//      ④ 时间窗 / 事件类型 / 实体 / 订单 过滤与升降序;
//      ⑤ 环形覆盖:容量上限、丢弃计数、seq 不回退;
//      ⑥ digest:键序无关、同输入同指纹、变异体必变、剔除易变字段;
//      ⑦ 重放顺序与 iterator 一致;
//      ⑧ toJSON / fromJSON 往返(digest、容量、游标、丢弃计数全保真);
//      ⑨ clear 后 seq 不回退(复用旧序号会造重复 eventId)。
import {
  createEventLog,
  eventLogFromJSON,
  canonicalEvent,
  canonicalJson,
  eventDigest,
  validateEvent,
  EVENT_SCHEMA_VERSION,
  EVENT_LOG_ERRORS,
  EVENT_QUANTITY_UNITS,
} from '../src/factory-twin/event-log.js';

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

// 捕获异常并取 code,用于断言"必须拒收";顺带保留 issues 供细节检查
function catchError(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    return { code: err.code || `NO_CODE:${err.message}`, message: err.message, issues: err.issues || [] };
  }
}

const RUN_ID = 'RUN-0001';
const MODEL_VERSION = 'factory-glass-v1';
const PARAM_VERSION = 'params-2026-12-04-v1';
const SEED = 20261204;

function newLog(options = {}) {
  return createEventLog({
    maxEvents: 100,
    runId: RUN_ID,
    modelVersion: MODEL_VERSION,
    parameterVersion: PARAM_VERSION,
    seed: SEED,
    ...options,
  });
}

// 基准事件:只给必填项,其余交给日志补 null / 默认值
function makeEvent(overrides = {}) {
  return {
    atUs: 1000,
    stepId: 'STEP-000001',
    eventType: 'RESOURCE_ACQUIRED',
    entityType: 'PIECE',
    entityId: 'GL-0001',
    quantity: { value: 1, unit: 'PANE' },
    ...overrides,
  };
}

console.log('1) 空日志边界');
{
  const log = newLog();
  ok(log.size() === 0 && log.nextSeq() === 0 && log.lastAtUs() === null, '新建日志为空,游标为 0');
  ok(log.capacity() === 100 && log.droppedCount() === 0, '容量与丢弃计数初值正确');
  ok(log.events().length === 0 && [...log].length === 0, 'events 与 iterator 均为空');
  ok(log.query().length === 0 && log.query({ eventType: 'ANYTHING' }).length === 0, '空日志查询返回空数组');
  ok(typeof log.digest() === 'string' && log.digest().length === 32, '空日志 digest 是 32 位十六进制指纹');
}

console.log('2) 信封补齐与 seq 分配');
{
  const log = newLog();
  const first = log.append(makeEvent());
  ok(first.schemaVersion === EVENT_SCHEMA_VERSION, '补 schemaVersion=1.0');
  ok(first.runId === RUN_ID && first.seq === 0, '补 runId 并分配 seq=0');
  ok(first.eventId === `${RUN_ID}:000000:RESOURCE_ACQUIRED:GL-0001`, 'eventId 按 runId:seq:类型:实体 生成');
  ok(first.modelVersion === MODEL_VERSION && first.parameterVersion === PARAM_VERSION && first.seed === SEED, '补模型/参数版本与种子');
  ok(first.orderId === null && first.leaseId === null && first.attributes !== null, '可空字段补 null,attributes 补空对象');
  ok(log.size() === 1 && log.nextSeq() === 1 && log.lastAtUs() === 1000, '写入后 size/nextSeq/lastAtUs 同步推进');

  const second = log.append(makeEvent({ atUs: 1000, entityId: 'GL-0002' }));
  ok(second.seq === 1 && second.eventId.includes(':000001:'), 'seq 严格单调递增');
  const third = log.append(makeEvent({ atUs: 900, entityId: 'GL-0003' }));
  ok(third.seq === 2, 'atUs 回退也继续发新 seq(seq 只增不减)');
}

console.log('3) 必填字段缺失拒收(反证)');
{
  const log = newLog();
  const cases = [
    ['atUs', makeEvent({ atUs: undefined })],
    ['stepId', makeEvent({ stepId: undefined })],
    ['eventType', makeEvent({ eventType: undefined })],
    ['entityType', makeEvent({ entityType: undefined })],
    ['entityId', makeEvent({ entityId: undefined })],
    ['quantity', makeEvent({ quantity: undefined })],
  ];
  let allRejected = true;
  for (const [, event] of cases) {
    const err = catchError(() => log.append(event));
    if (!err || err.code !== EVENT_LOG_ERRORS.INVALID_EVENT) allRejected = false;
  }
  ok(allRejected, '六类必填字段缺失全部抛 INVALID_EVENT');
  ok(log.size() === 0, '被拒事件不写入日志');

  const check = validateEvent(makeEvent({ entityId: '' }), { partial: true });
  ok(check.ok === false && check.issues.some((issue) => issue.field === 'entityId'), 'validateEvent 报空字符串 entityId');
  const full = validateEvent({ ...makeEvent(), schemaVersion: '1.0' });
  ok(full.ok === false && full.issues.some((issue) => issue.field === 'runId'), '非 partial 模式要求完整信封');
}

console.log('4) atUs 整数微秒闸门');
{
  const log = newLog();
  const badTimes = [-1, -1000000, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 'abc', null];
  let allRejected = true;
  for (const atUs of badTimes) {
    const err = catchError(() => log.append(makeEvent({ atUs })));
    if (!err || err.code !== EVENT_LOG_ERRORS.INVALID_EVENT) allRejected = false;
  }
  ok(allRejected, '负数/小数/NaN/Infinity/字符串/null 时间全部拒收');
  ok(log.append(makeEvent({ atUs: 0 })).atUs === 0, 'atUs=0 合法(零时刻)');
  const negativeIssue = validateEvent(makeEvent({ atUs: -5 }), { partial: true });
  ok(negativeIssue.ok === false && negativeIssue.issues.some((issue) => issue.field === 'atUs'), '校验明细定位到 atUs 字段');
}

console.log('5) 非法事件与越权字段');
{
  const log = newLog();
  ok(catchError(() => log.append(makeEvent({ runId: 'RUN-9999' }))).code === EVENT_LOG_ERRORS.RUN_MISMATCH, 'runId 不匹配拒收');
  ok(catchError(() => log.append(makeEvent({ modelVersion: 'other' }))).code === EVENT_LOG_ERRORS.VERSION_MISMATCH, 'modelVersion 不匹配拒收');
  ok(catchError(() => log.append(makeEvent({ parameterVersion: 'other' }))).code === EVENT_LOG_ERRORS.VERSION_MISMATCH, 'parameterVersion 不匹配拒收');
  ok(catchError(() => log.append(makeEvent({ seed: 1 }))).code === EVENT_LOG_ERRORS.VERSION_MISMATCH, 'seed 不匹配拒收');
  ok(catchError(() => log.append(makeEvent({ seq: 5 }))).code === EVENT_LOG_ERRORS.SEQ_MISMATCH, '显式 seq 越权拒收');
  ok(catchError(() => log.append(makeEvent({ schemaVersion: '2.0' }))).code === EVENT_LOG_ERRORS.INVALID_EVENT, 'schemaVersion 非 1.0 拒收');
  ok(catchError(() => log.append(makeEvent({ quantity: { value: 1, unit: 'KG' } }))).code === EVENT_LOG_ERRORS.INVALID_EVENT, '数量单位不在白名单拒收');
  ok(catchError(() => log.append(makeEvent({ quantity: { value: -1, unit: 'PANE' } }))).code === EVENT_LOG_ERRORS.INVALID_EVENT, '负数量拒收');
  ok(catchError(() => log.append(makeEvent({ attributes: [] }))).code === EVENT_LOG_ERRORS.INVALID_EVENT, 'attributes 非对象拒收');
  ok(catchError(() => log.append(makeEvent({ hacker: true }))).code === EVENT_LOG_ERRORS.INVALID_EVENT, '未知字段拒收(信封不可扩展)');
  ok(catchError(() => log.append(null)).code === EVENT_LOG_ERRORS.INVALID_EVENT, 'null 事件拒收');
  ok(log.size() === 0 && log.nextSeq() === 0, '所有非法事件均不消耗 seq');
  ok(EVENT_QUANTITY_UNITS.includes('M2') && EVENT_QUANTITY_UNITS.length === 5, '数量单位白名单为 5 项');
}

console.log('6) 查询过滤与排序');
{
  const log = newLog({ maxEvents: 50 });
  log.append(makeEvent({ atUs: 300, eventType: 'PIECE_CREATED', entityId: 'GL-1', orderId: 'PO-001' }));
  log.append(makeEvent({ atUs: 100, eventType: 'RESOURCE_REQUESTED', entityId: 'GL-2', orderId: 'PO-002' }));
  log.append(makeEvent({ atUs: 200, eventType: 'RESOURCE_ACQUIRED', entityId: 'GL-1', orderId: 'PO-001' }));
  log.append(makeEvent({ atUs: 400, eventType: 'RESOURCE_RELEASED', entityId: 'GL-1', orderId: 'PO-001', entityType: 'RESOURCE' }));
  log.append(makeEvent({ atUs: 500, eventType: 'RESOURCE_ACQUIRED', entityId: 'GL-3', orderId: 'PO-003' }));

  ok(log.query().map((event) => event.atUs).join(',') === '100,200,300,400,500', '默认按 atUs 升序');
  ok(log.query({ order: 'desc' }).map((event) => event.atUs).join(',') === '500,400,300,200,100', 'order=desc 反序');
  ok(log.query({ fromUs: 200, toUs: 400 }).map((event) => event.atUs).join(',') === '200,300,400', '时间窗为闭区间');
  ok(log.query({ fromUs: 201, toUs: 399 }).length === 1, '时间窗端点外事件被排除');
  ok(log.query({ eventType: 'RESOURCE_ACQUIRED' }).length === 2, '按 eventType 过滤');
  ok(log.query({ eventType: ['PIECE_CREATED', 'RESOURCE_RELEASED'] }).length === 2, 'eventType 支持数组多选');
  ok(log.query({ entityId: 'GL-1' }).length === 3, '按 entityId 过滤');
  ok(log.query({ entityType: 'RESOURCE' }).length === 1, '按 entityType 过滤');
  ok(log.query({ orderId: 'PO-001' }).length === 3, '按 orderId 过滤');
  ok(
    log.query({ eventType: 'RESOURCE_ACQUIRED', entityId: 'GL-1' }).map((event) => event.entityId).join(',') === 'GL-1',
    '多条件为与关系',
  );
  ok(catchError(() => log.query({ fromUs: 500, toUs: 100 })).code === EVENT_LOG_ERRORS.INVALID_CONFIG, '时间窗倒置拒收');
  ok(catchError(() => log.query({ fromUs: -1 })).code === 'INVALID_TIME', '查询时间为负拒收(复用队列时间闸门)');
}

console.log('7) 环形缓冲覆盖');
{
  const log = newLog({ maxEvents: 3 });
  for (let i = 0; i < 7; i += 1) log.append(makeEvent({ atUs: i * 100, entityId: `GL-${i}` }));
  ok(log.size() === 3 && log.capacity() === 3, '超出容量后条数被钉在容量上限');
  ok(log.droppedCount() === 4, '丢弃计数累计 4 条');
  ok(log.events().map((event) => event.seq).join(',') === '4,5,6', '保留最新 3 条且顺序为插入序');
  ok(log.events().map((event) => event.entityId).join(',') === 'GL-4,GL-5,GL-6', '最旧事件被优先覆盖');
  ok(log.nextSeq() === 7, '覆盖后 seq 不回退');
  ok(log.query({ fromUs: 0, toUs: 10000 }).length === 3, '查询只覆盖存活事件');
  ok(log.append(makeEvent({ atUs: 900, entityId: 'GL-7' })).seq === 7, '覆盖后继续正常追加');
}

console.log('8) digest 稳定性');
{
  const logA = newLog();
  const logB = newLog();
  const specA = [
    makeEvent({ atUs: 100, entityId: 'GL-1', attributes: { note: 'a', level: 2 } }),
    makeEvent({ atUs: 200, entityId: 'GL-2', eventType: 'PIECE_FINISHED' }),
  ];
  // logB 用不同的键书写顺序构造同一份内容(值必须与 specA 完全一致)
  const specB = [
    {
      attributes: { level: 2, note: 'a' },
      quantity: { unit: 'PANE', value: 1 },
      entityId: 'GL-1',
      entityType: 'PIECE',
      eventType: 'RESOURCE_ACQUIRED',
      stepId: 'STEP-000001',
      atUs: 100,
    },
    {
      entityType: 'PIECE',
      eventType: 'PIECE_FINISHED',
      entityId: 'GL-2',
      atUs: 200,
      stepId: 'STEP-000001',
      quantity: { value: 1, unit: 'PANE' },
    },
  ];
  for (const event of specA) logA.append(event);
  for (const event of specB) logB.append(event);

  ok(logA.digest() === logB.digest(), '同内容不同键序得到同一 digest');
  ok(logA.digest() === logA.digest(), '重复调用 digest 结果稳定');
  const firstDigest = logA.digest();

  logA.append(makeEvent({ atUs: 100, entityId: 'GL-1', attributes: { note: 'a', level: 2 } }));
  ok(logA.digest() !== firstDigest, '新增事件后 digest 必变');

  const logC = newLog();
  logC.append(makeEvent({ atUs: 100, entityId: 'GL-1', attributes: { note: 'a', level: 3 } }));
  logC.append(makeEvent({ atUs: 200, entityId: 'GL-2', eventType: 'PIECE_FINISHED' }));
  ok(logC.digest() !== firstDigest, '单字段变异(level 2->3)digest 必变');

  const logD = newLog();
  logD.append(makeEvent({ atUs: 100, entityId: 'GL-1', attributes: { note: 'a', level: 2 } }));
  logD.append(makeEvent({ atUs: 201, entityId: 'GL-2', eventType: 'PIECE_FINISHED' }));
  ok(logD.digest() !== firstDigest, '时间变异(200->201)digest 必变');

  // 剔除易变字段:seq / eventId 不同但语义相同 -> 同一 digest
  const evA = { ...makeEvent(), schemaVersion: '1.0', runId: RUN_ID, seq: 0, eventId: 'X', modelVersion: MODEL_VERSION, parameterVersion: PARAM_VERSION, seed: SEED };
  const evB = { ...evA, seq: 42, eventId: 'Y' };
  ok(eventDigest(evA) === eventDigest(evB), 'eventDigest 忽略 seq / eventId 易变字段');
  ok(eventDigest(evA) !== eventDigest(evA, { volatileFields: [] }), '显式保留易变字段时 digest 改变');
  ok(eventDigest(evA).length === 32 && /^[0-9a-f]{32}$/.test(eventDigest(evA)), 'eventDigest 为 32 位小写十六进制');
  ok(canonicalEvent(evA).seq === undefined && canonicalEvent(evA, { volatileFields: [] }).seq === 0, 'canonicalEvent 按选项剔除字段');
  ok(
    canonicalJson({ b: 1, a: { d: 2, c: 3 } }) === '{"a":{"c":3,"d":2},"b":1}',
    'canonicalJson 递归按键码点序输出',
  );
  ok(catchError(() => canonicalJson({ x: Number.NaN })).code === EVENT_LOG_ERRORS.INVALID_DIGEST_VALUE, 'canonicalJson 拒绝 NaN');
  const circular = { a: 1 };
  circular.self = circular;
  ok(catchError(() => canonicalJson(circular)).code === EVENT_LOG_ERRORS.INVALID_DIGEST_VALUE, 'canonicalJson 拒绝循环引用');
}

console.log('9) 重放与 iterator');
{
  const log = newLog();
  const inputs = [
    makeEvent({ atUs: 300, entityId: 'GL-3' }),
    makeEvent({ atUs: 100, entityId: 'GL-1' }),
    makeEvent({ atUs: 200, entityId: 'GL-2' }),
  ];
  for (const event of inputs) log.append(event);

  const replayed = [];
  const visited = log.replay((event, index) => {
    if (event.seq !== index) throw new Error('index 与 seq 不一致');
    replayed.push(event.eventId);
  });
  ok(visited === 3 && replayed.length === 3, 'replay 逐条回调并返回条数');
  ok(replayed.join(',') === log.events().map((event) => event.eventId).join(','), '重放顺序等于插入序');
  ok([...log].map((event) => event.seq).join(',') === '0,1,2', 'iterator 与重放同为插入序,不受 atUs 乱序影响');
  ok([...log][0].atUs === 300, 'iterator 首条确实是先写入的 300');

  const windowed = [];
  log.replay((event) => windowed.push(event.seq), { fromUs: 200 });
  ok(windowed.join(',') === '0,2', 'replay 支持 fromUs 时间过滤(跨过 atUs=100 的那条)');
  ok(catchError(() => log.replay(null)).code === EVENT_LOG_ERRORS.INVALID_CONFIG, 'replay 缺 visitor 拒收');
}

console.log('10) toJSON / fromJSON 往返');
{
  const log = newLog({ maxEvents: 4 });
  for (let i = 0; i < 6; i += 1) log.append(makeEvent({ atUs: i * 10, entityId: `GL-${i}` }));
  const snapshot = JSON.parse(JSON.stringify(log.toJSON()));
  const restored = eventLogFromJSON(snapshot);

  ok(restored.size() === log.size() && restored.droppedCount() === log.droppedCount(), '往返保住条数与丢弃计数');
  ok(restored.nextSeq() === log.nextSeq() && restored.capacity() === log.capacity(), '往返保住游标与容量');
  ok(restored.digest() === log.digest(), '往返后 digest 完全一致');
  ok(
    restored.events().map((event) => event.eventId).join(',') === log.events().map((event) => event.eventId).join(','),
    '往返后事件序列逐条一致',
  );
  const continued = restored.append(makeEvent({ atUs: 999, entityId: 'GL-9' }));
  ok(continued.seq === 6, '还原后继续追加 seq 衔接正确');
  ok(catchError(() => eventLogFromJSON({})).code === EVENT_LOG_ERRORS.INVALID_JSON, '缺 events 的快照拒收');
  ok(catchError(() => eventLogFromJSON(snapshot, { maxEvents: 1 })).code === EVENT_LOG_ERRORS.INVALID_JSON, '容量小于快照条数拒收');
}

console.log('11) clear 与只读不变量');
{
  const log = newLog();
  log.append(makeEvent());
  log.append(makeEvent({ atUs: 2000 }));
  const frozen = log.events()[0];
  ok(Object.isFrozen(frozen) && Object.isFrozen(frozen.quantity), '写入的事件与 quantity 被深冻结');
  log.clear();
  ok(log.size() === 0 && log.droppedCount() === 0 && log.lastAtUs() === null, 'clear 清空事件与丢弃计数');
  ok(log.nextSeq() === 2, 'clear 不回退 seq(避免重复 eventId)');
  ok(log.append(makeEvent({ atUs: 3000 })).seq === 2, 'clear 后继续追加,seq 接着往下发');
  ok(catchError(() => createEventLog({ maxEvents: 0 })).code === EVENT_LOG_ERRORS.INVALID_CONFIG, 'maxEvents=0 拒收');
  ok(catchError(() => createEventLog({ maxEvents: 1.5 })).code === EVENT_LOG_ERRORS.INVALID_CONFIG, 'maxEvents 小数拒收');
  ok(catchError(() => createEventLog({ runId: '' })).code === EVENT_LOG_ERRORS.INVALID_CONFIG, '空 runId 拒收');
  ok(catchError(() => createEventLog({ seed: 1.2 })).code === EVENT_LOG_ERRORS.INVALID_CONFIG, '非整数 seed 拒收');
  ok(createEventLog().capacity() === 10000, '默认容量 1 万条');
}

console.log(`\nDT-104 结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
