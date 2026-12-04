// 工厂语义模型校验器(DT-101):对 model.js 产出的模型做静态判定,不修改模型。
// 校验项(见 02 文档 5.5 / 05 文档 2.1):
//   ① ID 唯一(同种类内与跨种类都算重复);② 引用完整;③ 路线无环;
//   ④ capacity > 0;⑤ 每个工序有 durationProvider(注册过的);⑥ devKey 唯一;
//   ⑦ macroState 属于旧八态;⑧ 站位声明了输入/输出缓冲(告警级)。
// 返回值固定形状:{ ok, errors, warnings, issueCount };每条 issue 都有稳定 code,
// 便于测试断言与 UI 归类,禁止只返回一句人类可读摘要。

import { MACRO_STATES, BUFFER_POLICIES, SETUP_POLICIES, ENTITY_KINDS } from './model.js';

export const ISSUE_CODES = Object.freeze([
  'INVALID_MODEL', // 传入的不是可用模型
  'MISSING_ID', // 实体缺少合法 ID
  'DUPLICATE_ID', // ID 重复
  'MISSING_REF', // 引用不存在
  'INVALID_CAPACITY', // capacity 非正数
  'MISSING_DURATION_PROVIDER', // 工序缺 durationProvider
  'UNKNOWN_DURATION_PROVIDER', // durationProvider 未注册
  'MISSING_MACRO_STATE', // 工序缺 macroState
  'UNKNOWN_MACRO_STATE', // macroState 不属于旧八态
  'MISSING_DEV_KEY', // 设备缺 devKey
  'DUPLICATE_DEV_KEY', // devKey 重复
  'ROUTE_CYCLE', // 工序图成环
  'ROUTE_OPERATION_MISMATCH', // 工序与路线互相不一致
  'ROUTE_EMPTY', // 路线无工序(告警)
  'UNKNOWN_BUFFER_POLICY', // 缓冲策略未知(告警)
  'UNKNOWN_SETUP_POLICY', // 换型策略未知(告警)
  'MISSING_STATION_IO', // 站位缺输入/输出缓冲(告警)
]);

const MACRO_STATE_SET = new Set(MACRO_STATES);
const BUFFER_POLICY_SET = new Set(BUFFER_POLICIES);
const SETUP_POLICY_SET = new Set(SETUP_POLICIES);

// 内部收集器:保证 issue 顺序完全由遍历顺序决定,不受 Map/Set 遍历偶然性影响
function createCollector() {
  const errors = [];
  const warnings = [];
  function push(level, code, entityType, entityId, message, extra) {
    const issue = {
      level,
      code,
      entityType,
      entityId: entityId === undefined ? null : entityId,
      message,
      ...(extra || {}),
    };
    if (level === 'error') errors.push(issue);
    else warnings.push(issue);
  }
  return {
    errors,
    warnings,
    error: (code, entityType, entityId, message, extra) => push('error', code, entityType, entityId, message, extra),
    warn: (code, entityType, entityId, message, extra) => push('warning', code, entityType, entityId, message, extra),
  };
}

// 工序图:route 内相邻工序连边;跨 route 由同一工序的 routeId 决定其所属顺序。
// 成环即报 ROUTE_CYCLE —— 返回所有检测到的环(而不是只报第一个),便于一次修完。
function findOperationCycles(model) {
  const edges = new Map(); // opId -> [nextOpId]
  const routes = model.listRoutes();
  for (let i = 0; i < routes.length; i += 1) {
    const ids = routes[i].operationIds;
    for (let j = 0; j < ids.length - 1; j += 1) {
      const from = ids[j];
      const to = ids[j + 1];
      const list = edges.get(from) || [];
      list.push(to);
      edges.set(from, list);
    }
  }

  const cycles = [];
  const color = new Map(); // 0 未访问 / 1 在栈上 / 2 已完成
  const stack = [];

  // 迭代式 DFS:避免深路线导致调用栈溢出
  const nodes = [...edges.keys()].sort();
  for (let n = 0; n < nodes.length; n += 1) {
    const root = nodes[n];
    if (color.get(root) === 2) continue;
    const frames = [{ node: root, next: 0 }];
    color.set(root, 1);
    stack.push(root);
    while (frames.length > 0) {
      const frame = frames[frames.length - 1];
      const outgoing = edges.get(frame.node) || [];
      if (frame.next >= outgoing.length) {
        color.set(frame.node, 2);
        stack.pop();
        frames.pop();
        continue;
      }
      const child = outgoing[frame.next];
      frame.next += 1;
      const state = color.get(child) || 0;
      if (state === 1) {
        // 命中在栈节点:截取环路径(child 在栈中的位置之后的部分)
        const start = stack.indexOf(child);
        const path = start >= 0 ? [...stack.slice(start), child] : [frame.node, child];
        cycles.push(path);
      } else if (state === 0) {
        color.set(child, 1);
        stack.push(child);
        frames.push({ node: child, next: 0 });
      }
    }
    stack.length = 0;
  }
  return cycles;
}

// validateFactoryModel(model) -> { ok, errors, warnings, issueCount }
export function validateFactoryModel(model) {
  const c = createCollector();

  if (!model || typeof model.get !== 'function' || typeof model.list !== 'function') {
    c.error('INVALID_MODEL', 'MODEL', null, 'validateFactoryModel 需要一个 createFactoryModel 产出的模型');
    return { ok: false, errors: c.errors, warnings: c.warnings, issueCount: c.errors.length + c.warnings.length };
  }

  // ---------- ① ID 唯一 + 缺 ID ----------
  const idCount = new Map(); // id -> 出现次数
  const idKinds = new Map(); // id -> 种类集合
  for (let k = 0; k < ENTITY_KINDS.length; k += 1) {
    const kind = ENTITY_KINDS[k];
    const list = model.list(kind);
    for (let i = 0; i < list.length; i += 1) {
      const entity = list[i];
      if (entity.id === null) {
        c.error('MISSING_ID', kind, null, `${kind} 第 ${i + 1} 项缺少合法 id`);
        continue;
      }
      idCount.set(entity.id, (idCount.get(entity.id) || 0) + 1);
      const kinds = idKinds.get(entity.id) || new Set();
      kinds.add(kind);
      idKinds.set(entity.id, kinds);
    }
  }
  // 排序后输出,保证同样的模型永远得到同样的 issue 顺序
  const duplicated = [...idCount.keys()].filter((id) => idCount.get(id) > 1).sort();
  for (let i = 0; i < duplicated.length; i += 1) {
    const id = duplicated[i];
    const kinds = [...idKinds.get(id)].sort().join('/');
    c.error('DUPLICATE_ID', 'ID', id, `ID ${id} 重复 ${idCount.get(id)} 次(种类:${kinds})`);
  }

  // ---------- ② line:站位 / 路线引用 ----------
  const lines = model.listLines();
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (let j = 0; j < line.stationIds.length; j += 1) {
      const stationId = line.stationIds[j];
      if (!model.has('station', stationId)) {
        c.error('MISSING_REF', 'line', line.id, `line.${line.id} 引用不存在的站位 ${stationId}`, {
          field: 'stationIds',
          refId: stationId,
        });
      }
    }
    for (let j = 0; j < line.routeIds.length; j += 1) {
      const routeId = line.routeIds[j];
      if (!model.has('route', routeId)) {
        c.error('MISSING_REF', 'line', line.id, `line.${line.id} 引用不存在的路线 ${routeId}`, {
          field: 'routeIds',
          refId: routeId,
        });
      }
    }
  }

  // ---------- ③ equipment:容量 / devKey / 日历引用 ----------
  const devKeyCount = new Map();
  const equipmentList = model.listEquipment();
  for (let i = 0; i < equipmentList.length; i += 1) {
    const eq = equipmentList[i];
    if (eq.capacity === null || eq.capacity <= 0) {
      c.error('INVALID_CAPACITY', 'equipment', eq.id, `equipment.${eq.id} capacity 必须为正数(实际 ${eq.capacity})`, {
        field: 'capacity',
      });
    }
    if (eq.devKey === null) {
      c.error('MISSING_DEV_KEY', 'equipment', eq.id, `equipment.${eq.id} 缺少 devKey`, { field: 'devKey' });
    } else {
      devKeyCount.set(eq.devKey, (devKeyCount.get(eq.devKey) || 0) + 1);
    }
    if (eq.calendarId !== null && !model.has('calendar', eq.calendarId)) {
      c.error('MISSING_REF', 'equipment', eq.id, `equipment.${eq.id} 引用不存在的日历 ${eq.calendarId}`, {
        field: 'calendarId',
        refId: eq.calendarId,
      });
    }
    if (!SETUP_POLICY_SET.has(eq.setupPolicy)) {
      c.warn('UNKNOWN_SETUP_POLICY', 'equipment', eq.id, `equipment.${eq.id} 使用了未知换型策略 ${eq.setupPolicy}`);
    }
  }
  const duplicatedDevKeys = [...devKeyCount.keys()].filter((key) => devKeyCount.get(key) > 1).sort();
  for (let i = 0; i < duplicatedDevKeys.length; i += 1) {
    const key = duplicatedDevKeys[i];
    c.error('DUPLICATE_DEV_KEY', 'equipment', key, `devKey ${key} 被 ${devKeyCount.get(key)} 台设备复用`, {
      field: 'devKey',
      refId: key,
    });
  }

  // ---------- ④ buffer:容量 / 策略 ----------
  const buffers = model.listBuffers();
  for (let i = 0; i < buffers.length; i += 1) {
    const buf = buffers[i];
    if (buf.capacity === null || buf.capacity <= 0) {
      c.error('INVALID_CAPACITY', 'buffer', buf.id, `buffer.${buf.id} capacity 必须为正数(实际 ${buf.capacity})`, {
        field: 'capacity',
      });
    }
    if (!BUFFER_POLICY_SET.has(buf.policy)) {
      c.warn('UNKNOWN_BUFFER_POLICY', 'buffer', buf.id, `buffer.${buf.id} 使用了未知策略 ${buf.policy}`);
    }
  }

  // ---------- ⑤ operation:macroState / durationProvider / 引用 ----------
  const registeredProviders = new Set(model.durationProviders);
  const operations = model.listOperations();
  for (let i = 0; i < operations.length; i += 1) {
    const op = operations[i];
    if (op.macroState === null) {
      c.error('MISSING_MACRO_STATE', 'operation', op.id, `operation.${op.id} 缺少 macroState`, { field: 'macroState' });
    } else if (!MACRO_STATE_SET.has(op.macroState)) {
      c.error(
        'UNKNOWN_MACRO_STATE',
        'operation',
        op.id,
        `operation.${op.id} macroState ${op.macroState} 不属于旧八态`,
        { field: 'macroState' },
      );
    }
    if (op.durationProvider === null) {
      c.error('MISSING_DURATION_PROVIDER', 'operation', op.id, `operation.${op.id} 缺少 durationProvider`, {
        field: 'durationProvider',
      });
    } else if (registeredProviders.size > 0 && !registeredProviders.has(op.durationProvider)) {
      c.error(
        'UNKNOWN_DURATION_PROVIDER',
        'operation',
        op.id,
        `operation.${op.id} 的 durationProvider ${op.durationProvider} 未注册`,
        { field: 'durationProvider', refId: op.durationProvider },
      );
    }

    // routeId:必须声明且路线里真的包含该工序,否则 DES 找不到后继
    if (op.routeId === null) {
      c.error('MISSING_REF', 'operation', op.id, `operation.${op.id} 缺少 routeId`, { field: 'routeId' });
    } else {
      const route = model.getRoute(op.routeId);
      if (!route) {
        c.error('MISSING_REF', 'operation', op.id, `operation.${op.id} 引用不存在的路线 ${op.routeId}`, {
          field: 'routeId',
          refId: op.routeId,
        });
      } else if (route.operationIds.indexOf(op.id) < 0) {
        c.error(
          'ROUTE_OPERATION_MISMATCH',
          'operation',
          op.id,
          `operation.${op.id} 声明属于 route ${op.routeId},但该路线未列出它`,
          { field: 'routeId', refId: op.routeId },
        );
      }
    }

    // 资源引用:设备或缓冲二者之一
    for (let j = 0; j < op.resourceIds.length; j += 1) {
      const refId = op.resourceIds[j];
      if (!model.has('equipment', refId) && !model.has('buffer', refId)) {
        c.error('MISSING_REF', 'operation', op.id, `operation.${op.id} 引用不存在的资源 ${refId}`, {
          field: 'resourceIds',
          refId,
        });
      }
    }
    // 输入/输出缓冲:允许为空(null 表示无缓冲工序),给了就必须存在
    const bufferRefs = [
      ['inputBufferId', op.inputBufferId],
      ['outputBufferId', op.outputBufferId],
    ];
    for (let j = 0; j < bufferRefs.length; j += 1) {
      const field = bufferRefs[j][0];
      const refId = bufferRefs[j][1];
      if (refId !== null && !model.has('buffer', refId)) {
        c.error('MISSING_REF', 'operation', op.id, `operation.${op.id} 引用不存在的缓冲 ${refId}`, {
          field,
          refId,
        });
      }
    }
  }

  // ---------- ⑥ route:工序引用 / 空路线 / 成环 ----------
  const routes = model.listRoutes();
  for (let i = 0; i < routes.length; i += 1) {
    const route = routes[i];
    if (route.operationIds.length === 0) {
      c.warn('ROUTE_EMPTY', 'route', route.id, `route.${route.id} 没有任何工序`);
    }
    for (let j = 0; j < route.operationIds.length; j += 1) {
      const opId = route.operationIds[j];
      if (!model.has('operation', opId)) {
        c.error('MISSING_REF', 'route', route.id, `route.${route.id} 引用不存在的工序 ${opId}`, {
          field: 'operationIds',
          refId: opId,
        });
      }
    }
  }
  const cycles = findOperationCycles(model);
  for (let i = 0; i < cycles.length; i += 1) {
    const path = cycles[i];
    c.error('ROUTE_CYCLE', 'route', null, `工艺路线成环:${path.join(' -> ')}`, { path });
  }

  // ---------- ⑦ station:设备/工序/缓冲引用 + 输入输出 ----------
  const stations = model.list('station');
  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    if (st.equipmentId !== null && !model.has('equipment', st.equipmentId)) {
      c.error('MISSING_REF', 'station', st.id, `station.${st.id} 引用不存在的设备 ${st.equipmentId}`, {
        field: 'equipmentId',
        refId: st.equipmentId,
      });
    }
    for (let j = 0; j < st.operationIds.length; j += 1) {
      if (!model.has('operation', st.operationIds[j])) {
        c.error('MISSING_REF', 'station', st.id, `station.${st.id} 引用不存在的工序 ${st.operationIds[j]}`, {
          field: 'operationIds',
          refId: st.operationIds[j],
        });
      }
    }
    if (st.inputBufferId !== null && !model.has('buffer', st.inputBufferId)) {
      c.error('MISSING_REF', 'station', st.id, `station.${st.id} 引用不存在的输入缓冲 ${st.inputBufferId}`, {
        field: 'inputBufferId',
        refId: st.inputBufferId,
      });
    }
    if (st.outputBufferId !== null && !model.has('buffer', st.outputBufferId)) {
      c.error('MISSING_REF', 'station', st.id, `station.${st.id} 引用不存在的输出缓冲 ${st.outputBufferId}`, {
        field: 'outputBufferId',
        refId: st.outputBufferId,
      });
    }
    if (st.inputBufferId === null && st.outputBufferId === null) {
      c.warn('MISSING_STATION_IO', 'station', st.id, `station.${st.id} 既无输入也无输出缓冲`);
    }
  }

  return {
    ok: c.errors.length === 0,
    errors: c.errors,
    warnings: c.warnings,
    issueCount: c.errors.length + c.warnings.length,
  };
}

// 便捷函数:把校验结果压成一行人类可读摘要(日志/UI 用)
export function formatIssues(result) {
  if (!result || typeof result !== 'object') return 'INVALID_RESULT';
  const first = result.errors && result.errors.length > 0 ? `; 首个错误 ${result.errors[0].code}: ${result.errors[0].message}` : '';
  return `${result.ok ? 'PASS' : 'FAIL'} errors=${(result.errors || []).length} warnings=${(result.warnings || []).length}${first}`;
}
