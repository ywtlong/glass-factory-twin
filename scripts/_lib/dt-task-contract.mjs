// DT-004 任务契约纯逻辑：结构校验、集合校验（唯一/依赖/无环）、契约摘要。
// 零文件系统副作用、零外部依赖，供 CLI（scripts/dt-task-contract.mjs）与测试共用。
import crypto from 'node:crypto';

// 契约版本，schema.json 的 version 必须与之一致。
export const CONTRACT_VERSION = '1.0';

// 优先级：USER > P0 > P1 > P2（见 06-WBS与验收矩阵.md 第 1 节使用规则 5）。
export const PRIORITIES = ['USER', 'P0', 'P1', 'P2'];

// 契约生命周期状态。
export const STATUSES = ['planned', 'in_progress', 'blocked', 'done'];

// 责任人枚举。只有 integration 可以改 src/main.js。
export const OWNERS = ['integration', 'qa', 'simulation', 'assets', 'calibration', 'experience', 'product'];

// main.js 治理：新业务不得直接在 main.js 增加函数（见 01-工程基线与并行治理.md 第 5 节）。
export const MAIN_JS_PATH = 'src/main.js';

// 契约全部字段。用于拒绝拼写错误的未知字段。
export const KNOWN_FIELDS = [
  'taskId',
  'title',
  'owner',
  'source',
  'priority',
  'status',
  'files',
  'dependencies',
  'flags',
  'acceptance',
  'rollback',
  'evidence',
  'notes',
];

export const REQUIRED_FIELDS = KNOWN_FIELDS.slice();

// 必须非空的数组字段。dependencies 与 flags 允许空，但不允许缺失或写 null。
export const NON_EMPTY_LIST_FIELDS = ['files', 'acceptance', 'rollback', 'evidence'];

// 允许为空的数组字段。
export const OPTIONAL_LIST_FIELDS = ['dependencies', 'flags'];

// 错误码。前缀 TASK_ 便于 gate 统计。
export const CODES = {
  NOT_OBJECT: 'TASK_NOT_OBJECT',
  SET_NOT_ARRAY: 'TASK_SET_NOT_ARRAY',
  FIELD_MISSING: 'TASK_FIELD_MISSING',
  FIELD_TYPE: 'TASK_FIELD_TYPE',
  FIELD_EMPTY: 'TASK_FIELD_EMPTY',
  FIELD_UNKNOWN: 'TASK_FIELD_UNKNOWN',
  ID_FORMAT: 'TASK_ID_FORMAT',
  ID_DUPLICATE: 'TASK_ID_DUPLICATE',
  OWNER_INVALID: 'TASK_OWNER_INVALID',
  PRIORITY_INVALID: 'TASK_PRIORITY_INVALID',
  STATUS_INVALID: 'TASK_STATUS_INVALID',
  FILES_EMPTY: 'TASK_FILES_EMPTY',
  PATH_ABSOLUTE: 'TASK_PATH_ABSOLUTE',
  PATH_TRAVERSAL: 'TASK_PATH_TRAVERSAL',
  PATH_BACKSLASH: 'TASK_PATH_BACKSLASH',
  DEP_FORMAT: 'TASK_DEP_FORMAT',
  DEP_SELF: 'TASK_DEP_SELF',
  DEP_MISSING: 'TASK_DEP_MISSING',
  DEP_CYCLE: 'TASK_DEP_CYCLE',
  FLAG_FORMAT: 'TASK_FLAG_FORMAT',
  ACCEPTANCE_EMPTY: 'TASK_ACCEPTANCE_EMPTY',
  ROLLBACK_EMPTY: 'TASK_ROLLBACK_EMPTY',
  EVIDENCE_EMPTY: 'TASK_EVIDENCE_EMPTY',
  ITEM_EMPTY: 'TASK_ITEM_EMPTY',
  MAINJS_OWNER: 'TASK_MAINJS_OWNER',
};

const TASK_ID_RE = /^DT-\d{3}$/;
const FLAG_RE = /^[a-z][a-z0-9]*(\.[a-z0-9]+)*$/;

export function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function err(code, field, message) {
  return { code, field, message };
}

// 统一成仓库相对路径：反斜杠会被单独判错，这里只做去首部 ./ 与去尾部 / 之外的最小处理。
export function normalizeRepoPath(raw) {
  return String(raw).replace(/^\.\//, '').replace(/\/+$/, '');
}

// 单条文件边界路径校验。返回错误码或 null。
// 规则：必须相对、正斜杠、不含 .. 段、不含盘符或 UNC 前缀。
export function checkFileBoundary(raw) {
  if (typeof raw !== 'string') return CODES.FIELD_TYPE;
  if (raw.trim() === '') return CODES.FIELD_EMPTY;
  // Windows 盘符、UNC 前缀、POSIX 绝对路径。
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith('\\\\') || raw.startsWith('/')) return CODES.PATH_ABSOLUTE;
  if (raw.includes('\\')) return CODES.PATH_BACKSLASH;
  const p = normalizeRepoPath(raw);
  if (p === '' || p === '.' || p === '..') return CODES.PATH_TRAVERSAL;
  const segments = p.split('/');
  if (segments.some((s) => s === '..')) return CODES.PATH_TRAVERSAL;
  if (segments.some((s) => s === '' || s === '.')) return CODES.FIELD_EMPTY;
  return null;
}

// 判断一条文件边界是否覆盖 main.js。
export function coversMainJs(raw) {
  if (typeof raw !== 'string') return false;
  const p = normalizeRepoPath(raw);
  if (p === MAIN_JS_PATH) return true;
  // 目录树写法 src/** 或 src/ 同样会覆盖 main.js。
  if (p.endsWith('/**')) {
    const dir = p.slice(0, -3);
    return dir === '' || MAIN_JS_PATH.startsWith(dir + '/');
  }
  return false;
}

function validateStringField(obj, field, errors, { allowEmpty = false } = {}) {
  const v = obj[field];
  if (typeof v !== 'string') {
    errors.push(err(CODES.FIELD_TYPE, field, `${field} 必须是字符串，实际是 ${Array.isArray(v) ? 'array' : typeof v}`));
    return;
  }
  if (!allowEmpty && v.trim() === '') {
    errors.push(err(CODES.FIELD_EMPTY, field, `${field} 不能为空白字符串`));
  }
}

function validateListField(obj, field, errors, { minItems = 0 } = {}) {
  const v = obj[field];
  if (!Array.isArray(v)) {
    errors.push(err(CODES.FIELD_TYPE, field, `${field} 必须是数组，实际是 ${v === null ? 'null' : typeof v}`));
    return false;
  }
  if (v.length < minItems) {
    if (field === 'files') errors.push(err(CODES.FILES_EMPTY, field, 'files 至少要有 1 条文件边界'));
    else if (field === 'acceptance') errors.push(err(CODES.ACCEPTANCE_EMPTY, field, 'acceptance 至少要有 1 条可复核判据'));
    else if (field === 'rollback') errors.push(err(CODES.ROLLBACK_EMPTY, field, 'rollback 至少要有 1 条回退步骤'));
    else if (field === 'evidence') errors.push(err(CODES.EVIDENCE_EMPTY, field, 'evidence 至少要有 1 条证据项'));
    else errors.push(err(CODES.FIELD_EMPTY, field, `${field} 至少要有 ${minItems} 项`));
  }
  return true;
}

// 校验单个契约。返回 { ok, taskId, errors }，errors 为 [{ code, field, message }]。
// 不做跨契约检查（唯一性、依赖存在、无环）——那是 validateTaskSet 的职责。
export function validateTaskContract(obj) {
  const errors = [];
  if (!isPlainObject(obj)) {
    return {
      ok: false,
      taskId: null,
      errors: [err(CODES.NOT_OBJECT, '', `契约必须是 JSON 对象，实际是 ${Array.isArray(obj) ? 'array' : typeof obj}`)],
    };
  }

  // 未知字段：拼写错误必须暴露，不能静默忽略。
  for (const key of Object.keys(obj)) {
    if (!KNOWN_FIELDS.includes(key)) {
      errors.push(err(CODES.FIELD_UNKNOWN, key, `未知字段 ${key}，合法字段见 schema.json`));
    }
  }

  // 缺失字段。
  for (const field of REQUIRED_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(obj, field)) {
      errors.push(err(CODES.FIELD_MISSING, field, `缺少必填字段 ${field}`));
    }
  }

  const has = (f) => Object.prototype.hasOwnProperty.call(obj, f);

  // taskId
  if (has('taskId') && typeof obj.taskId === 'string' && !TASK_ID_RE.test(obj.taskId)) {
    errors.push(err(CODES.ID_FORMAT, 'taskId', `taskId 必须形如 DT-004，实际为 ${obj.taskId}`));
  } else if (has('taskId')) {
    validateStringField(obj, 'taskId', errors);
  }

  if (has('title')) validateStringField(obj, 'title', errors);
  if (has('source')) validateStringField(obj, 'source', errors);

  // owner
  if (has('owner')) {
    if (typeof obj.owner !== 'string' || !OWNERS.includes(obj.owner)) {
      errors.push(err(CODES.OWNER_INVALID, 'owner', `owner 必须是 ${OWNERS.join('/')} 之一，实际为 ${JSON.stringify(obj.owner)}`));
    }
  }

  // priority
  if (has('priority')) {
    if (typeof obj.priority !== 'string' || !PRIORITIES.includes(obj.priority)) {
      errors.push(err(CODES.PRIORITY_INVALID, 'priority', `priority 必须是 ${PRIORITIES.join('/')} 之一，实际为 ${JSON.stringify(obj.priority)}`));
    }
  }

  // status
  if (has('status')) {
    if (typeof obj.status !== 'string' || !STATUSES.includes(obj.status)) {
      errors.push(err(CODES.STATUS_INVALID, 'status', `status 必须是 ${STATUSES.join('/')} 之一，实际为 ${JSON.stringify(obj.status)}`));
    }
  }

  // files
  if (has('files') && validateListField(obj, 'files', errors, { minItems: 1 })) {
    obj.files.forEach((item, i) => {
      const code = checkFileBoundary(item);
      if (code === CODES.PATH_ABSOLUTE) {
        errors.push(err(code, `files[${i}]`, `文件边界不允许绝对路径：${JSON.stringify(item)}`));
      } else if (code === CODES.PATH_TRAVERSAL) {
        errors.push(err(code, `files[${i}]`, `文件边界不允许 .. 或退化路径：${JSON.stringify(item)}`));
      } else if (code === CODES.PATH_BACKSLASH) {
        errors.push(err(code, `files[${i}]`, `文件边界必须用正斜杠：${JSON.stringify(item)}`));
      } else if (code) {
        errors.push(err(code, `files[${i}]`, `文件边界非法：${JSON.stringify(item)}`));
      }
    });
  }

  // dependencies
  if (has('dependencies') && validateListField(obj, 'dependencies', errors)) {
    obj.dependencies.forEach((dep, i) => {
      if (typeof dep !== 'string' || !TASK_ID_RE.test(dep)) {
        errors.push(err(CODES.DEP_FORMAT, `dependencies[${i}]`, `依赖必须形如 DT-004，实际为 ${JSON.stringify(dep)}`));
        return;
      }
      if (obj.taskId === dep) {
        errors.push(err(CODES.DEP_SELF, `dependencies[${i}]`, `任务不能依赖自己：${dep}`));
      }
    });
  }

  // flags
  if (has('flags') && validateListField(obj, 'flags', errors)) {
    obj.flags.forEach((flag, i) => {
      if (typeof flag !== 'string' || !FLAG_RE.test(flag)) {
        errors.push(err(CODES.FLAG_FORMAT, `flags[${i}]`, `flag 必须形如 simulation.des.v1，实际为 ${JSON.stringify(flag)}`));
      }
    });
  }

  // acceptance / rollback / evidence
  for (const field of ['acceptance', 'rollback', 'evidence']) {
    if (!has(field)) continue;
    if (!validateListField(obj, field, errors, { minItems: 1 })) continue;
    obj[field].forEach((item, i) => {
      if (typeof item !== 'string') {
        errors.push(err(CODES.FIELD_TYPE, `${field}[${i}]`, `${field}[${i}] 必须是字符串`));
      } else if (item.trim() === '') {
        errors.push(err(CODES.ITEM_EMPTY, `${field}[${i}]`, `${field}[${i}] 不能是空白项`));
      }
    });
  }

  // notes：允许空字符串，但不允许 null 或省略。
  if (has('notes')) validateStringField(obj, 'notes', errors, { allowEmpty: true });

  // main.js 只能由 integration owner 修改。
  if (has('files') && Array.isArray(obj.files)) {
    const touching = obj.files.filter((f) => coversMainJs(f));
    if (touching.length > 0 && obj.owner !== 'integration') {
      errors.push(
        err(
          CODES.MAINJS_OWNER,
          'files',
          `${touching.join(', ')} 命中 main.js 治理边界，owner 必须是 integration，实际为 ${JSON.stringify(obj.owner)}`,
        ),
      );
    }
  }

  return {
    ok: errors.length === 0,
    taskId: typeof obj.taskId === 'string' ? obj.taskId : null,
    errors,
  };
}

// 依赖环检测。edges: Map<id, id[]>。返回环路径数组（空数组表示无环）。
export function findDependencyCycle(edges) {
  const WHITE = 0;
  const GREY = 1;
  const BLACK = 2;
  const color = new Map();
  const stack = [];

  const visit = (node) => {
    color.set(node, GREY);
    stack.push(node);
    for (const next of edges.get(node) || []) {
      const c = color.get(next) || WHITE;
      if (c === GREY) {
        const at = stack.indexOf(next);
        return stack.slice(at).concat([next]);
      }
      if (c === WHITE) {
        const found = visit(next);
        if (found.length > 0) return found;
      }
    }
    stack.pop();
    color.set(node, BLACK);
    return [];
  };

  // 按 ID 排序遍历，保证同一输入环路径稳定可复现。
  const nodes = [...edges.keys()].sort();
  for (const node of nodes) {
    if ((color.get(node) || WHITE) === WHITE) {
      const found = visit(node);
      if (found.length > 0) return found;
    }
  }
  return [];
}

// 校验任务集合：逐条结构校验 + ID 唯一 + 依赖存在 + 依赖无环 + 优先级/owner 合法。
// list 允许是已解析的数组，也允许是 [{ path, data }] 形式的带来源列表。
export function validateTaskSet(list) {
  if (!Array.isArray(list)) {
    return {
      ok: false,
      count: 0,
      digest: null,
      tasks: [],
      errors: [err(CODES.SET_NOT_ARRAY, '', `任务集合必须是数组，实际是 ${typeof list}`)],
    };
  }

  const errors = [];
  const tasks = [];
  const byId = new Map();
  const origins = [];

  list.forEach((entry, index) => {
    const hasOrigin = isPlainObject(entry) && Object.prototype.hasOwnProperty.call(entry, 'data') && Object.prototype.hasOwnProperty.call(entry, 'path');
    const contract = hasOrigin ? entry.data : entry;
    const origin = hasOrigin ? entry.path : `#${index}`;
    const r = validateTaskContract(contract);
    const item = { taskId: r.taskId, origin, ok: r.ok, errors: r.errors };
    tasks.push(item);
    for (const e of r.errors) {
      errors.push({ ...e, taskId: r.taskId, origin });
    }
    if (r.taskId) {
      if (byId.has(r.taskId)) {
        const first = byId.get(r.taskId);
        const msg = `任务 ID ${r.taskId} 重复：${first.origin} 与 ${origin}`;
        errors.push({ code: CODES.ID_DUPLICATE, field: 'taskId', message: msg, taskId: r.taskId, origin });
        const firstItem = tasks.find((t) => t.taskId === r.taskId);
        firstItem.ok = false;
        firstItem.errors = firstItem.errors.concat([err(CODES.ID_DUPLICATE, 'taskId', msg)]);
        item.ok = false;
        item.errors = item.errors.concat([err(CODES.ID_DUPLICATE, 'taskId', msg)]);
      } else {
        byId.set(r.taskId, { origin, contract });
      }
    }
    origins.push({ taskId: r.taskId, origin });
  });

  // 依赖存在性。只允许引用集合内部的 ID，避免契约引用幽灵任务。
  const edges = new Map();
  for (const [id, { contract, origin }] of byId.entries()) {
    const deps = Array.isArray(contract.dependencies) ? contract.dependencies : [];
    const valid = [];
    for (const dep of deps) {
      if (typeof dep !== 'string' || !TASK_ID_RE.test(dep)) continue;
      if (!byId.has(dep)) {
        const msg = `${id} 依赖的 ${dep} 不在本次契约集合内`;
        errors.push({ code: CODES.DEP_MISSING, field: 'dependencies', message: msg, taskId: id, origin });
        const t = tasks.find((x) => x.taskId === id);
        t.ok = false;
        t.errors = t.errors.concat([err(CODES.DEP_MISSING, 'dependencies', msg)]);
        continue;
      }
      if (dep !== id) valid.push(dep);
    }
    edges.set(id, [...new Set(valid)].sort());
  }

  // 依赖无环。
  const cycle = findDependencyCycle(edges);
  if (cycle.length > 0) {
    const msg = `依赖成环：${cycle.join(' -> ')}`;
    errors.push({ code: CODES.DEP_CYCLE, field: 'dependencies', message: msg, taskId: cycle[0], origin: byId.get(cycle[0])?.origin || '' });
    for (const id of new Set(cycle)) {
      const t = tasks.find((x) => x.taskId === id);
      if (t) {
        t.ok = false;
        t.errors = t.errors.concat([err(CODES.DEP_CYCLE, 'dependencies', msg)]);
      }
    }
  }

  return {
    ok: errors.length === 0,
    count: tasks.length,
    digest: contractDigest(list.map((e) => (isPlainObject(e) && Object.prototype.hasOwnProperty.call(e, 'data') ? e.data : e))),
    tasks,
    errors,
  };
}

// 键序稳定的 JSON 序列化：保证同一语义对象摘要一致，不受字段书写顺序影响。
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

// 契约摘要：sha256:<hex>。数组按内容排序后取摘要，避免同一集合文件顺序影响结果。
export function contractDigest(obj) {
  const normalize = (v) => {
    if (Array.isArray(v)) return v.map(normalize);
    if (isPlainObject(v)) {
      const out = {};
      for (const k of Object.keys(v).sort()) out[k] = normalize(v[k]);
      return out;
    }
    return v;
  };
  const payload = Array.isArray(obj)
    ? obj
        .map(normalize)
        .map((c) => ({ key: isPlainObject(c) && typeof c.taskId === 'string' ? c.taskId : '', body: canonicalJson(c) }))
        .sort((a, b) => a.key.localeCompare(b.key) || a.body.localeCompare(b.body))
        .map((x) => x.body)
    : [canonicalJson(normalize(obj))];
  const h = crypto.createHash('sha256');
  h.update(payload.join('\n'));
  return `sha256:${h.digest('hex')}`;
}
