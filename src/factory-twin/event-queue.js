// 确定性事件队列(DT-102):离散事件仿真的唯一时间入口。
// 排序键固定为 (atUs, priority, eventType, entityId, eventId),见 02 文档 6.1 / 05 文档 4.2:
//   · atUs      整数微秒,必须 >= 0,拒绝 NaN / 负数 / 小数;
//   · priority  数值小者先处理(0 最高),默认 DEFAULT_PRIORITY;
//   · eventType / entityId / eventId 依次按字符串字典序(码点序)比较。
// 五个键完全相同的两个事件再按入队序号 FIFO 出队 —— 仍然可复现,绝不依赖 Map/Set 遍历顺序。
// 纯逻辑模块:零 THREE、零 DOM、零随机、零计时器。

// 默认优先级:普通业务事件
export const DEFAULT_PRIORITY = 100;

// 错误码:调用方按 code 分类处理,不靠字符串匹配 message
export const QUEUE_ERRORS = Object.freeze({
  INVALID_TIME: 'INVALID_TIME',
  INVALID_PRIORITY: 'INVALID_PRIORITY',
  INVALID_EVENT: 'INVALID_EVENT',
});

function queueError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

// 时间断言:整数微秒且非负。所有入队与资源操作都必须先过这道闸门。
export function assertUsTime(value, label) {
  const name = typeof label === 'string' && label !== '' ? label : 'atUs';
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw queueError(QUEUE_ERRORS.INVALID_TIME, `${name} 必须是有限数字,收到 ${String(value)}`);
  }
  if (Number.isNaN(value)) {
    throw queueError(QUEUE_ERRORS.INVALID_TIME, `${name} 不能是 NaN`);
  }
  if (value < 0) {
    throw queueError(QUEUE_ERRORS.INVALID_TIME, `${name} 不能为负,收到 ${value}`);
  }
  if (!Number.isInteger(value)) {
    throw queueError(QUEUE_ERRORS.INVALID_TIME, `${name} 必须是整数微秒,收到 ${value}`);
  }
  return value;
}

// 字符串码点序比较:避免 localeCompare 带来的语言环境差异
function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// 记录级比较:事件 + 入队序号(仅作最终平手裁决)
function compareRecord(a, b) {
  const ea = a.event;
  const eb = b.event;
  if (ea.atUs !== eb.atUs) return ea.atUs - eb.atUs;
  if (ea.priority !== eb.priority) return ea.priority - eb.priority;
  const byType = compareText(ea.eventType, eb.eventType);
  if (byType !== 0) return byType;
  const byEntity = compareText(ea.entityId, eb.entityId);
  if (byEntity !== 0) return byEntity;
  const byId = compareText(ea.eventId, eb.eventId);
  if (byId !== 0) return byId;
  return a.seq - b.seq;
}

// createEventQueue() -> 确定性优先队列
// 方法:push(event) / pop() / peek() / peekAtUs() / size() / isEmpty() / clear() / toArray()
export function createEventQueue() {
  // 二叉最小堆:数组下标即堆位置,不暴露给外部
  const heap = [];
  let insertSeq = 0;

  function swap(i, j) {
    const tmp = heap[i];
    heap[i] = heap[j];
    heap[j] = tmp;
  }

  function siftUp(index) {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (compareRecord(heap[i], heap[parent]) < 0) {
        swap(i, parent);
        i = parent;
      } else break;
    }
  }

  function siftDown(index) {
    let i = index;
    const n = heap.length;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && compareRecord(heap[left], heap[smallest]) < 0) smallest = left;
      if (right < n && compareRecord(heap[right], heap[smallest]) < 0) smallest = right;
      if (smallest === i) return;
      swap(i, smallest);
      i = smallest;
    }
  }

  // 归一事件:字段缺失按契约补默认值,但不修改调用方对象(拷贝后冻结)
  function normalizeEvent(raw) {
    if (!raw || typeof raw !== 'object') {
      throw queueError(QUEUE_ERRORS.INVALID_EVENT, '事件必须是对象');
    }
    const atUs = assertUsTime(raw.atUs, 'event.atUs');
    const priority = raw.priority === undefined ? DEFAULT_PRIORITY : raw.priority;
    if (typeof priority !== 'number' || !Number.isFinite(priority)) {
      throw queueError(QUEUE_ERRORS.INVALID_PRIORITY, `事件 ${String(raw.eventId)} 的 priority 必须是有限数字`);
    }
    if (typeof raw.eventType !== 'string' || raw.eventType.trim() === '') {
      throw queueError(QUEUE_ERRORS.INVALID_EVENT, '事件缺少 eventType');
    }
    const eventType = raw.eventType.trim();
    const entityId = typeof raw.entityId === 'string' ? raw.entityId : '';
    const seq = insertSeq + 1;
    const eventId =
      typeof raw.eventId === 'string' && raw.eventId.trim() !== ''
        ? raw.eventId.trim()
        : `${eventType}#${String(seq).padStart(6, '0')}`;
    return Object.freeze({ ...raw, atUs, priority, eventType, entityId, eventId });
  }

  function push(raw) {
    const event = normalizeEvent(raw);
    insertSeq += 1;
    heap.push({ seq: insertSeq, event });
    siftUp(heap.length - 1);
    return event;
  }

  function pop() {
    if (heap.length === 0) return null;
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      siftDown(0);
    }
    return top.event;
  }

  function peek() {
    return heap.length === 0 ? null : heap[0].event;
  }

  // 下一个事件的仿真时间;空队列返回 null(推进循环据此判断"无事可做")
  function peekAtUs() {
    return heap.length === 0 ? null : heap[0].event.atUs;
  }

  function size() {
    return heap.length;
  }

  function isEmpty() {
    return heap.length === 0;
  }

  // 清空:入队序号继续递增,保证跨 reset 也不会因序号复用产生歧义
  function clear() {
    heap.length = 0;
    return 0;
  }

  // 只读快照:按出队顺序排列,供测试与调试断言确定性
  function toArray() {
    const copy = heap.slice().sort(compareRecord);
    return copy.map((record) => record.event);
  }

  return Object.freeze({ push, pop, peek, peekAtUs, size, isEmpty, clear, toArray });
}
