// DT-102 确定性事件队列测试(node 纯逻辑,零 THREE 零 DOM 零网络)
// 覆盖:① 五元组排序键逐级生效;② 同刻完全同键时 FIFO 可复现;
//      ③ 非法时间/优先级/事件拒收(反证:必须抛错而不是静默纠正);
//      ④ 堆实现正确性(乱序灌入后出队单调、与独立排序结果一致);
//      ⑤ 帧分割无关性:不同插入顺序得到同一序列。
import { createEventQueue, assertUsTime, DEFAULT_PRIORITY, QUEUE_ERRORS } from '../src/factory-twin/index.js';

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

// 捕获异常并取 code,用于断言"必须拒收"
function catchCode(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    return err.code || `NO_CODE:${err.message}`;
  }
}

// 独立实现的参考排序(不复用被测代码的比较函数,避免自证)
function referenceCompare(a, b) {
  if (a.atUs !== b.atUs) return a.atUs - b.atUs;
  const pa = a.priority === undefined ? DEFAULT_PRIORITY : a.priority;
  const pb = b.priority === undefined ? DEFAULT_PRIORITY : b.priority;
  if (pa !== pb) return pa - pb;
  if (a.eventType !== b.eventType) return a.eventType < b.eventType ? -1 : 1;
  const ea = a.entityId === undefined ? '' : a.entityId;
  const eb = b.entityId === undefined ? '' : b.entityId;
  if (ea !== eb) return ea < eb ? -1 : 1;
  if (a.eventId !== b.eventId) return a.eventId < b.eventId ? -1 : 1;
  return 0;
}

// 固定种子伪随机(仅测试用,保证乱序灌入本身可复现)
function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

console.log('1) 空队列边界');
{
  const queue = createEventQueue();
  ok(queue.size() === 0 && queue.isEmpty() === true, '新建队列为空');
  ok(queue.pop() === null && queue.peek() === null, '空队列 pop/peek 返回 null,不抛错');
  ok(queue.peekAtUs() === null, '空队列 peekAtUs 为 null');
  ok(queue.toArray().length === 0, '空队列 toArray 为空数组');
}

console.log('2) 基本入队出队与 peek 语义');
{
  const queue = createEventQueue();
  const pushed = queue.push({ atUs: 100, eventType: 'PIECE_CREATED', entityId: 'GL-0001', eventId: 'E1' });
  ok(queue.size() === 1 && queue.isEmpty() === false, 'push 后 size=1');
  ok(pushed.eventId === 'E1' && pushed.atUs === 100, 'push 返回归一后事件');
  const peeked = queue.peek();
  ok(peeked && peeked.eventId === 'E1' && queue.size() === 1, 'peek 不消费');
  ok(queue.peekAtUs() === 100, 'peekAtUs 暴露最早仿真时间');
  const popped = queue.pop();
  ok(popped.eventId === 'E1' && queue.size() === 0 && queue.pop() === null, 'pop 消费一次后队列空');
}

console.log('3) 排序键:atUs 优先');
{
  const queue = createEventQueue();
  queue.push({ atUs: 300, eventType: 'OPERATION_FINISHED', entityId: 'A', eventId: 'C' });
  queue.push({ atUs: 100, eventType: 'OPERATION_STARTED', entityId: 'Z', eventId: 'A' });
  queue.push({ atUs: 200, eventType: 'OPERATION_STARTED', entityId: 'M', eventId: 'B' });
  const order = [queue.pop().eventId, queue.pop().eventId, queue.pop().eventId];
  ok(order.join(',') === 'A,B,C', `按 atUs 升序出队 ${order.join(',')}`);
}

console.log('4) 排序键:同刻先比 priority(数值小者先)');
{
  const queue = createEventQueue();
  queue.push({ atUs: 500, priority: 30, eventType: 'SHIFT_CHANGED', entityId: 'X', eventId: 'LOW' });
  queue.push({ atUs: 500, priority: 10, eventType: 'RESOURCE_FAILED', entityId: 'X', eventId: 'HIGH' });
  queue.push({ atUs: 500, priority: 20, eventType: 'SETUP_STARTED', entityId: 'X', eventId: 'MID' });
  const order = [queue.pop().eventId, queue.pop().eventId, queue.pop().eventId];
  ok(order.join(',') === 'HIGH,MID,LOW', `同刻按 priority 升序 ${order.join(',')}`);

  const dflt = createEventQueue();
  const ev = dflt.push({ atUs: 0, eventType: 'RUN_RESET', eventId: 'D' });
  ok(ev.priority === DEFAULT_PRIORITY, `未指定 priority 时取默认值 ${DEFAULT_PRIORITY}`);
}

console.log('5) 排序键:同刻同优先级比 eventType / entityId / eventId');
{
  const queue = createEventQueue();
  queue.push({ atUs: 10, priority: 1, eventType: 'RESOURCE_RESTORED', entityId: 'EQ-1', eventId: 'a' });
  queue.push({ atUs: 10, priority: 1, eventType: 'BUFFER_ENTERED', entityId: 'EQ-9', eventId: 'b' });
  ok(queue.pop().eventId === 'b', 'eventType 字典序小者先(BUFFER_ENTERED < RESOURCE_RESTORED)');

  const queue2 = createEventQueue();
  queue2.push({ atUs: 10, priority: 1, eventType: 'BUFFER_ENTERED', entityId: 'EQ-2', eventId: 'x' });
  queue2.push({ atUs: 10, priority: 1, eventType: 'BUFFER_ENTERED', entityId: 'EQ-1', eventId: 'y' });
  ok(queue2.pop().eventId === 'y', '前两键相同则比 entityId(EQ-1 < EQ-2)');

  const queue3 = createEventQueue();
  queue3.push({ atUs: 10, priority: 1, eventType: 'QC_RECORDED', entityId: 'GL-1', eventId: 'RUN-1:000002' });
  queue3.push({ atUs: 10, priority: 1, eventType: 'QC_RECORDED', entityId: 'GL-1', eventId: 'RUN-1:000001' });
  ok(queue3.pop().eventId === 'RUN-1:000001', '四键相同则比 eventId 字典序');
}

console.log('6) 五键全同:FIFO 兜底,顺序仍可复现');
{
  const queue = createEventQueue();
  for (let i = 1; i <= 5; i += 1) {
    queue.push({ atUs: 7, priority: 2, eventType: 'BUFFER_EXITED', entityId: 'BUF-1', eventId: 'SAME', attributes: { n: i } });
  }
  const seen = [];
  for (let i = 0; i < 5; i += 1) seen.push(queue.pop().attributes.n);
  ok(seen.join(',') === '1,2,3,4,5', `完全同键按入队顺序出队 ${seen.join(',')}`);
}

console.log('7) 非法入参必须拒收(反证:不能静默纠正)');
{
  const queue = createEventQueue();
  ok(
    catchCode(() => queue.push({ atUs: Number.NaN, eventType: 'X', eventId: 'E' })) === QUEUE_ERRORS.INVALID_TIME,
    'NaN 时间抛 INVALID_TIME',
  );
  ok(
    catchCode(() => queue.push({ atUs: -1, eventType: 'X', eventId: 'E' })) === QUEUE_ERRORS.INVALID_TIME,
    '负时间抛 INVALID_TIME',
  );
  ok(
    catchCode(() => queue.push({ atUs: 1.5, eventType: 'X', eventId: 'E' })) === QUEUE_ERRORS.INVALID_TIME,
    '非整数微秒抛 INVALID_TIME',
  );
  ok(
    catchCode(() => queue.push({ eventType: 'X', eventId: 'E' })) === QUEUE_ERRORS.INVALID_TIME,
    '缺 atUs 抛 INVALID_TIME',
  );
  ok(
    catchCode(() => queue.push({ atUs: 0, eventType: 'X', eventId: 'E', priority: Number.NaN })) ===
      QUEUE_ERRORS.INVALID_PRIORITY,
    'priority 为 NaN 抛 INVALID_PRIORITY',
  );
  ok(
    catchCode(() => queue.push({ atUs: 0, eventType: '   ' })) === QUEUE_ERRORS.INVALID_EVENT,
    '空 eventType 抛 INVALID_EVENT',
  );
  ok(catchCode(() => queue.push(null)) === QUEUE_ERRORS.INVALID_EVENT, '非对象事件抛 INVALID_EVENT');
  ok(queue.size() === 0, '所有被拒事件都没有入队(无脏写入)');
  ok(catchCode(() => assertUsTime(-5, 'x')) === QUEUE_ERRORS.INVALID_TIME, 'assertUsTime 可直接复用做时间闸门');
  ok(assertUsTime(0, 'x') === 0, 'assertUsTime 放行 0(边界合法)');
}

console.log('8) 入队不污染调用方对象,事件冻结');
{
  const queue = createEventQueue();
  const raw = { atUs: 42, eventType: 'PIECE_FINISHED', entityId: 'GL-9' };
  const stored = queue.push(raw);
  ok(raw.eventId === undefined && raw.priority === undefined, '调用方对象未被补字段');
  ok(Object.isFrozen(stored), '队内事件已冻结');
  let threw = false;
  try {
    stored.atUs = 1;
  } catch (err) {
    threw = true;
  }
  ok(threw, '改队内事件抛错');
  ok(/^PIECE_FINISHED#000001$/.test(stored.eventId), `缺 eventId 时按 eventType#序号 确定性派生 ${stored.eventId}`);
}

console.log('9) 堆正确性:乱序灌入 300 条,出队与独立参考排序一致');
{
  const rand = makeRandom(20261204);
  const events = [];
  for (let i = 0; i < 300; i += 1) {
    events.push({
      atUs: Math.floor(rand() * 50) * 1000,
      priority: 1 + Math.floor(rand() * 3),
      eventType: ['OPERATION_STARTED', 'OPERATION_FINISHED', 'BUFFER_ENTERED'][Math.floor(rand() * 3)],
      entityId: `GL-${String(1 + Math.floor(rand() * 20)).padStart(4, '0')}`,
      eventId: `E-${String(i).padStart(4, '0')}`,
    });
  }
  const queue = createEventQueue();
  for (const event of events) queue.push(event);
  ok(queue.size() === 300, '300 条全部入队');

  const popped = [];
  let previous = null;
  let monotonic = true;
  while (queue.size() > 0) {
    const event = queue.pop();
    if (previous !== null && referenceCompare(previous, event) > 0) monotonic = false;
    previous = event;
    popped.push(event.eventId);
  }
  ok(monotonic, '出队序列对五元组单调不减');
  ok(popped.length === 300 && queue.isEmpty(), '出队条数与入队相等,队列清空');

  const expected = events
    .slice()
    .sort((a, b) => referenceCompare(a, b))
    .map((event) => event.eventId);
  ok(popped.join(',') === expected.join(','), '出队序列与独立参考排序逐项一致');

  const viaArray = createEventQueue();
  for (const event of events.slice().reverse()) viaArray.push(event);
  ok(viaArray.toArray().map((event) => event.eventId).join(',') === expected.join(','), '逆序灌入得到同一序列(插入顺序无关)');
}

console.log('10) clear 与复用');
{
  const queue = createEventQueue();
  queue.push({ atUs: 1, eventType: 'ORDER_ACCEPTED', entityId: 'PO-1', eventId: 'A' });
  queue.push({ atUs: 2, eventType: 'ORDER_ACCEPTED', entityId: 'PO-2', eventId: 'B' });
  queue.clear();
  ok(queue.size() === 0 && queue.peek() === null, 'clear 后队列为空');
  queue.push({ atUs: 5, eventType: 'ORDER_ACCEPTED', entityId: 'PO-3', eventId: 'C' });
  ok(queue.size() === 1 && queue.pop().eventId === 'C', 'clear 后可继续入队出队(可复用)');
}

console.log(`\nDT-102 结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
