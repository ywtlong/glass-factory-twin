// 资源、缓冲与日历管理器(DT-103):把设备/工位/缓冲/班制/故障/换型统一表达为"可占用容量"。
// 契约见 02 文档 7.1 / 7.2:
//   tryAcquire / release / setAvailable / beginSetup / availableCapacity / snapshot
// 失败原因固定六种(顺序即判定优先级,便于 UI 归类与日志归因):
//   MATERIAL > DOWN > SETUP > CALENDAR > BUSY / CAPACITY
// 硬约束:
//   · 占用不得超过容量(used <= capacity 恒成立);
//   · 同一 leaseId 不得重复释放(第二次抛 DOUBLE_RELEASE);
//   · 故障期间已持有的 lease 保留(不抢占、不静默回收),只阻断新的 acquire;
//   · 纯逻辑:零 THREE、零 DOM、零随机,leaseId 由单调计数器派生,可复现。

import { assertUsTime } from './event-queue.js';

// 获取失败原因(顺序敏感:数组顺序 == 判定优先级)
export const FAILURE_REASONS = Object.freeze(['MATERIAL', 'DOWN', 'SETUP', 'CALENDAR', 'BUSY', 'CAPACITY']);

export const ACQUIRE_MODES = Object.freeze(['EXCLUSIVE', 'SHARED', 'BATCH']);

export const RESOURCE_ERRORS = Object.freeze({
  INVALID_RESOURCE: 'INVALID_RESOURCE',
  UNKNOWN_RESOURCE: 'UNKNOWN_RESOURCE',
  INVALID_AMOUNT: 'INVALID_AMOUNT',
  INVALID_SETUP: 'INVALID_SETUP',
  SETUP_ACTIVE: 'SETUP_ACTIVE',
  UNKNOWN_LEASE: 'UNKNOWN_LEASE',
  DOUBLE_RELEASE: 'DOUBLE_RELEASE',
});

function resourceError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

// 资源/日历入参兼容:数组、{ id: {...} } 映射、Map 三种形态都收
function toList(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input.filter((item) => item && typeof item === 'object');
  if (input instanceof Map) return [...input.values()].filter((item) => item && typeof item === 'object');
  if (typeof input === 'object') {
    return Object.keys(input).map((key) => {
      const item = input[key];
      return item && typeof item === 'object' ? { id: key, ...item } : { id: key };
    });
  }
  return [];
}

function toIdList(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (let i = 0; i < value.length; i += 1) {
    if (typeof value[i] === 'string' && value[i].trim() !== '') out.push(value[i].trim());
  }
  return out;
}

function toWindow(value) {
  const startUs = typeof value?.startUs === 'number' && Number.isFinite(value.startUs) ? value.startUs : null;
  const endUs = typeof value?.endUs === 'number' && Number.isFinite(value.endUs) ? value.endUs : null;
  return { startUs, endUs };
}

// 日历可用性:未配置班制的日历视为 24 小时可用;班制区间左闭右开;停机窗优先级最高
export function isCalendarAvailable(calendar, atUs) {
  if (!calendar) return true;
  const shifts = calendar.shifts || [];
  const downtime = calendar.downtime || [];
  let inShift = shifts.length === 0;
  for (let i = 0; i < shifts.length; i += 1) {
    const s = shifts[i];
    if (s.startUs === null || s.endUs === null) continue;
    if (atUs >= s.startUs && atUs < s.endUs) {
      inShift = true;
      break;
    }
  }
  if (!inShift) return false;
  for (let i = 0; i < downtime.length; i += 1) {
    const d = downtime[i];
    if (d.startUs === null || d.endUs === null) continue;
    if (atUs >= d.startUs && atUs < d.endUs) return false;
  }
  return true;
}

// createResourceManager({ resources, calendars })
export function createResourceManager(options) {
  const opts = options && typeof options === 'object' ? options : {};

  // ---------- 日历表 ----------
  const calendars = new Map();
  const rawCalendars = toList(opts.calendars);
  for (let i = 0; i < rawCalendars.length; i += 1) {
    const raw = rawCalendars[i];
    const id = typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim() : null;
    if (id === null) throw resourceError(RESOURCE_ERRORS.INVALID_RESOURCE, '日历缺少合法 id');
    calendars.set(id, {
      id,
      shifts: (Array.isArray(raw.shifts) ? raw.shifts : []).map(toWindow),
      downtime: (Array.isArray(raw.downtime) ? raw.downtime : []).map(toWindow),
    });
  }

  // ---------- 资源表 ----------
  const resources = new Map();
  const rawResources = toList(opts.resources);
  for (let i = 0; i < rawResources.length; i += 1) {
    const raw = rawResources[i];
    const id = typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim() : null;
    if (id === null) throw resourceError(RESOURCE_ERRORS.INVALID_RESOURCE, `第 ${i + 1} 个资源缺少合法 id`);
    if (resources.has(id)) throw resourceError(RESOURCE_ERRORS.INVALID_RESOURCE, `资源 id ${id} 重复注册`);
    const capacity = typeof raw.capacity === 'number' && Number.isFinite(raw.capacity) ? raw.capacity : 1;
    if (capacity <= 0) throw resourceError(RESOURCE_ERRORS.INVALID_RESOURCE, `资源 ${id} 的 capacity 必须为正数`);
    const calendarId = typeof raw.calendarId === 'string' && raw.calendarId.trim() !== '' ? raw.calendarId.trim() : null;
    resources.set(id, {
      id,
      kind: typeof raw.kind === 'string' && raw.kind.trim() !== '' ? raw.kind.trim() : 'EQUIPMENT',
      capacity,
      calendarId,
      calendar: calendarId === null ? null : calendars.get(calendarId) || null,
      used: 0,
      available: raw.available === undefined ? true : Boolean(raw.available),
      setup: null, // { startedUs, untilUs, name }
      downSinceUs: null,
      leaseIds: new Set(),
    });
  }

  // leaseId -> lease(含已释放记录,用于区分 UNKNOWN_LEASE 与 DOUBLE_RELEASE)
  const leases = new Map();
  let leaseSeq = 0;

  function requireResource(resourceId) {
    const resource = resources.get(resourceId);
    if (!resource) {
      throw resourceError(RESOURCE_ERRORS.UNKNOWN_RESOURCE, `未注册的资源 ${String(resourceId)}`);
    }
    return resource;
  }

  function nextLeaseId() {
    leaseSeq += 1;
    return `L-${String(leaseSeq).padStart(6, '0')}`;
  }

  // 时间推进后的惰性清理:换型到期即失效,不留下"永远在换型"的状态
  function refresh(resource, atUs) {
    if (resource.setup && atUs >= resource.setup.untilUs) {
      resource.setup = null;
    }
  }

  function blockedReason(resource, atUs) {
    if (!resource.available) return 'DOWN';
    if (resource.setup) return 'SETUP';
    if (!isCalendarAvailable(resource.calendar, atUs)) return 'CALENDAR';
    return null;
  }

  function failure(reason, resource, amount, atUs) {
    return Object.freeze({
      ok: false,
      reason,
      resourceId: resource.id,
      amount,
      atUs,
      capacity: resource.capacity,
      used: resource.used,
      availableCapacity: Math.max(0, resource.capacity - resource.used),
    });
  }

  // ---------- 占用 ----------
  // request: { resourceId, atUs, amount?, ownerId?, leaseId?, mode?, materialAvailable? }
  function tryAcquire(request) {
    const req = request && typeof request === 'object' ? request : {};
    const atUs = assertUsTime(req.atUs, 'request.atUs');
    const amount = req.amount === undefined ? 1 : req.amount;
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) {
      throw resourceError(RESOURCE_ERRORS.INVALID_AMOUNT, `占用数量必须是正整数,收到 ${String(req.amount)}`);
    }
    const resource = requireResource(req.resourceId);
    refresh(resource, atUs);

    // 判定顺序即 FAILURE_REASONS 顺序:物料 -> 故障 -> 换型 -> 日历 -> 容量
    if (req.materialAvailable === false) return failure('MATERIAL', resource, amount, atUs);
    const blocked = blockedReason(resource, atUs);
    if (blocked !== null) return failure(blocked, resource, amount, atUs);

    const free = resource.capacity - resource.used;
    if (amount > resource.capacity) return failure('CAPACITY', resource, amount, atUs);
    if (free <= 0) return failure('BUSY', resource, amount, atUs);
    if (free < amount) return failure('CAPACITY', resource, amount, atUs);

    const leaseId = typeof req.leaseId === 'string' && req.leaseId.trim() !== '' ? req.leaseId.trim() : nextLeaseId();
    if (leases.has(leaseId)) {
      throw resourceError(RESOURCE_ERRORS.UNKNOWN_LEASE, `leaseId ${leaseId} 已存在,禁止重复占用`);
    }
    const lease = {
      leaseId,
      resourceId: resource.id,
      amount,
      atUs,
      ownerId: req.ownerId === undefined || req.ownerId === null ? null : String(req.ownerId),
      mode: ACQUIRE_MODES.indexOf(req.mode) >= 0 ? req.mode : 'EXCLUSIVE',
      released: false,
      releasedAtUs: null,
    };
    leases.set(leaseId, lease);
    resource.leaseIds.add(leaseId);
    resource.used += amount;
    return Object.freeze({
      ok: true,
      leaseId,
      lease: Object.freeze({ ...lease }),
      resourceId: resource.id,
      amount,
      atUs,
    });
  }

  // ---------- 释放 ----------
  // 重复释放与未知 lease 都是硬错误(对应重放不变量"lease 不重复释放")
  function release(leaseId, atUs) {
    const lease = leases.get(leaseId);
    if (!lease) throw resourceError(RESOURCE_ERRORS.UNKNOWN_LEASE, `未知 leaseId ${String(leaseId)}`);
    if (lease.released) {
      throw resourceError(
        RESOURCE_ERRORS.DOUBLE_RELEASE,
        `leaseId ${leaseId} 已于 ${lease.releasedAtUs} 释放,不得重复释放`,
      );
    }
    const time = atUs === undefined ? lease.atUs : assertUsTime(atUs, 'release.atUs');
    const resource = requireResource(lease.resourceId);
    refresh(resource, time);
    lease.released = true;
    lease.releasedAtUs = time;
    resource.leaseIds.delete(leaseId);
    resource.used = Math.max(0, resource.used - lease.amount);
    return Object.freeze({ leaseId, resourceId: lease.resourceId, amount: lease.amount, atUs: time });
  }

  // ---------- 故障/恢复 ----------
  // 置为不可用即"故障":新 acquire 失败 DOWN,已持有 lease 保留;恢复后立即可再占用
  function setAvailable(resourceId, available, atUs) {
    const time = assertUsTime(atUs, 'setAvailable.atUs');
    const resource = requireResource(resourceId);
    refresh(resource, time);
    const next = Boolean(available);
    if (!next && resource.available) resource.downSinceUs = time;
    if (next && !resource.available) resource.downSinceUs = null;
    resource.available = next;
    return Object.freeze({
      resourceId: resource.id,
      available: resource.available,
      atUs: time,
      used: resource.used,
      capacity: resource.capacity,
    });
  }

  // ---------- 换型 ----------
  // setup 可以是数字(时长)或 { durationUs, name }
  function beginSetup(resourceId, setup, atUs) {
    const time = assertUsTime(atUs, 'beginSetup.atUs');
    const resource = requireResource(resourceId);
    refresh(resource, time);
    const spec = typeof setup === 'number' ? { durationUs: setup } : setup && typeof setup === 'object' ? setup : {};
    const durationUs = spec.durationUs;
    if (typeof durationUs !== 'number' || !Number.isFinite(durationUs) || durationUs <= 0) {
      throw resourceError(RESOURCE_ERRORS.INVALID_SETUP, `换型时长必须是正数,收到 ${String(durationUs)}`);
    }
    if (resource.setup) {
      throw resourceError(RESOURCE_ERRORS.SETUP_ACTIVE, `资源 ${resource.id} 正在换型,不得叠加`);
    }
    resource.setup = {
      startedUs: time,
      untilUs: time + durationUs,
      name: typeof spec.name === 'string' ? spec.name : null,
    };
    return Object.freeze({ ...resource.setup, resourceId: resource.id });
  }

  // ---------- 可用容量 ----------
  // 故障 / 换型 / 非班制时间一律返回 0(不可用即无容量),其余为 capacity - used
  function availableCapacity(resourceId, atUs) {
    const time = assertUsTime(atUs, 'availableCapacity.atUs');
    const resource = requireResource(resourceId);
    refresh(resource, time);
    if (blockedReason(resource, time) !== null) return 0;
    return Math.max(0, resource.capacity - resource.used);
  }

  function usedCapacity(resourceId, atUs) {
    const time = atUs === undefined ? 0 : assertUsTime(atUs, 'usedCapacity.atUs');
    const resource = requireResource(resourceId);
    refresh(resource, time);
    return resource.used;
  }

  function getLease(leaseId) {
    const lease = leases.get(leaseId);
    return lease ? Object.freeze({ ...lease }) : null;
  }

  // lease 列表:按 leaseId 排序,保证同输入同输出
  function listLeases() {
    return Object.freeze(
      [...leases.keys()]
        .sort()
        .map((id) => Object.freeze({ ...leases.get(id) })),
    );
  }

  // ---------- 快照 ----------
  // 资源按 id 升序,lease 按 leaseId 升序:同输入必然同字节序,可直接做 digest
  function snapshot(atUs) {
    const time = assertUsTime(atUs, 'snapshot.atUs');
    const ids = [...resources.keys()].sort();
    const items = [];
    for (let i = 0; i < ids.length; i += 1) {
      const resource = resources.get(ids[i]);
      refresh(resource, time);
      items.push(
        Object.freeze({
          id: resource.id,
          kind: resource.kind,
          capacity: resource.capacity,
          used: resource.used,
          free: Math.max(0, resource.capacity - resource.used),
          available: resource.available,
          calendarId: resource.calendarId,
          calendarAvailable: isCalendarAvailable(resource.calendar, time),
          setup: resource.setup
            ? Object.freeze({ startedUs: resource.setup.startedUs, untilUs: resource.setup.untilUs, name: resource.setup.name })
            : null,
          downSinceUs: resource.downSinceUs,
          leaseIds: Object.freeze([...resource.leaseIds].sort()),
        }),
      );
    }
    return Object.freeze({ atUs: time, resources: Object.freeze(items) });
  }

  // 不变量自检:任何时刻 used 不得超过 capacity,也不得为负
  function checkInvariants() {
    const violations = [];
    const ids = [...resources.keys()].sort();
    for (let i = 0; i < ids.length; i += 1) {
      const resource = resources.get(ids[i]);
      if (resource.used < 0) violations.push({ resourceId: resource.id, code: 'NEGATIVE_USAGE', used: resource.used });
      if (resource.used > resource.capacity) {
        violations.push({
          resourceId: resource.id,
          code: 'OVER_CAPACITY',
          used: resource.used,
          capacity: resource.capacity,
        });
      }
      let sum = 0;
      for (const leaseId of resource.leaseIds) sum += leases.get(leaseId).amount;
      if (sum !== resource.used) {
        violations.push({ resourceId: resource.id, code: 'LEASE_SUM_MISMATCH', used: resource.used, leaseSum: sum });
      }
    }
    return Object.freeze(violations.map((item) => Object.freeze(item)));
  }

  return Object.freeze({
    tryAcquire,
    release,
    setAvailable,
    beginSetup,
    availableCapacity,
    snapshot,
    usedCapacity,
    getLease,
    listLeases,
    checkInvariants,
    // 只读查询:资源 id 列表(升序,确定性)
    resourceIds: () => Object.freeze([...resources.keys()].sort()),
    calendarIds: () => Object.freeze([...calendars.keys()].sort()),
  });
}

// 判定原因是否属于契约内的六种之一(测试与日志共用的守卫)
export function isFailureReason(reason) {
  return FAILURE_REASONS.indexOf(reason) >= 0;
}

// 便捷:把入参 ids 转成资源规格(给只有 id 列表的调用方)
export function resourcesFromIds(ids, defaults) {
  const list = toIdList(ids);
  const base = defaults && typeof defaults === 'object' ? defaults : {};
  return list.map((id) => ({ ...base, id }));
}
