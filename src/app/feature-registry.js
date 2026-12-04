// src/app/feature-registry.js
// DT-005 模块注册表：main.js 只负责「注册 + 安装」，业务逻辑进 feature 模块。
// 纯逻辑、零外部依赖，可在浏览器与 Node 里直接使用。
//
// 契约形状（对应 01-工程基线与并行治理.md 第 5.3 节）：
//   const feature = {
//     id: 'simulation.des.v1',
//     dependencies: ['simulation.clock.v1'],
//     defaultEnabled: false,
//     owner: 'simulation',
//     killSwitch: true,
//     install(ctx) {},
//     update(ctx, dt) {},
//     snapshot(ctx) {},
//     dispose(ctx) {},
//   };
//
// 四条铁律：
//   1. 未启用或已 kill 的 feature 不调用 install，因此关闭时零副作用；
//   2. update 按注册顺序遍历，每个已安装 feature 每次只调用一次；
//   3. 依赖必须存在且无环，否则注册或安装阶段直接报错；
//   4. dispose 反序执行，执行后注册表仍可重新 install。

export const FEATURE_REGISTRY_VERSION = '1.0.0';

export const REGISTRY_CODES = Object.freeze({
  FEATURE_SHAPE_INVALID: 'FEATURE_SHAPE_INVALID',
  FEATURE_ID_MISSING: 'FEATURE_ID_MISSING',
  FEATURE_ID_FORMAT: 'FEATURE_ID_FORMAT',
  FEATURE_ID_DUPLICATE: 'FEATURE_ID_DUPLICATE',
  FEATURE_OWNER_MISSING: 'FEATURE_OWNER_MISSING',
  FEATURE_KILLSWITCH_INVALID: 'FEATURE_KILLSWITCH_INVALID',
  FEATURE_DEFAULT_ENABLED_INVALID: 'FEATURE_DEFAULT_ENABLED_INVALID',
  FEATURE_DEPS_INVALID: 'FEATURE_DEPS_INVALID',
  FEATURE_DEP_SELF: 'FEATURE_DEP_SELF',
  FEATURE_DEP_MISSING: 'FEATURE_DEP_MISSING',
  FEATURE_DEP_CYCLE: 'FEATURE_DEP_CYCLE',
  FEATURE_HOOK_INVALID: 'FEATURE_HOOK_INVALID',
  FEATURE_NOT_REGISTERED: 'FEATURE_NOT_REGISTERED',
  FEATURE_OPTIONS_INVALID: 'FEATURE_OPTIONS_INVALID',
});

// 注册表自己的错误类型，方便闸门按 code 断言，不依赖错误文案。
export class FeatureRegistryError extends Error {
  constructor(code, message, detail = {}) {
    super('[' + code + '] ' + message);
    this.name = 'FeatureRegistryError';
    this.code = code;
    this.detail = detail;
  }
}

// id 形如 simulation.des.v1：字母开头，用 . - _ 分段，禁止以分段符开头或结尾。
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9]*(?:[._-][A-Za-z0-9]+)*$/;
const HOOK_NAMES = ['install', 'update', 'snapshot', 'dispose'];

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

function fail(code, message, detail) {
  throw new FeatureRegistryError(code, message, detail);
}

function toIdArray(value, field) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(REGISTRY_CODES.FEATURE_OPTIONS_INVALID, field + ' 必须是数组');
  for (const item of value) {
    if (!isNonEmptyString(item)) fail(REGISTRY_CODES.FEATURE_OPTIONS_INVALID, field + ' 里的 id 必须是非空字符串');
  }
  return value.map((s) => s.trim());
}

// 归一化并冻结描述符：注册表只认自己产出的冻结对象，防止外部后续改动破坏契约。
function normalizeFeature(input) {
  if (!isPlainObject(input)) fail(REGISTRY_CODES.FEATURE_SHAPE_INVALID, 'feature 必须是普通对象');

  const id = isNonEmptyString(input.id) ? input.id.trim() : '';
  if (!id) fail(REGISTRY_CODES.FEATURE_ID_MISSING, 'feature.id 必填');
  if (!ID_PATTERN.test(id)) fail(REGISTRY_CODES.FEATURE_ID_FORMAT, 'feature.id 格式非法：' + id, { id });

  const owner = isNonEmptyString(input.owner) ? input.owner.trim() : '';
  if (!owner) fail(REGISTRY_CODES.FEATURE_OWNER_MISSING, 'feature.owner 必填（' + id + '）', { id });

  // 缺省按 true 处理：任何 feature 默认都可被 kill，属于安全默认值。
  const killSwitch = input.killSwitch === undefined ? true : input.killSwitch;
  if (typeof killSwitch !== 'boolean') {
    fail(REGISTRY_CODES.FEATURE_KILLSWITCH_INVALID, 'feature.killSwitch 必须是布尔值（' + id + '）', { id });
  }

  if (input.defaultEnabled !== undefined && typeof input.defaultEnabled !== 'boolean') {
    fail(REGISTRY_CODES.FEATURE_DEFAULT_ENABLED_INVALID, 'feature.defaultEnabled 必须是布尔值（' + id + '）', { id });
  }

  const rawDeps = input.dependencies === undefined ? [] : input.dependencies;
  if (!Array.isArray(rawDeps)) fail(REGISTRY_CODES.FEATURE_DEPS_INVALID, 'feature.dependencies 必须是数组（' + id + '）', { id });
  const dependencies = [];
  for (const dep of rawDeps) {
    if (!isNonEmptyString(dep)) {
      fail(REGISTRY_CODES.FEATURE_DEPS_INVALID, 'feature.dependencies 里的依赖必须是非空字符串（' + id + '）', { id });
    }
    const depId = dep.trim();
    if (depId === id) fail(REGISTRY_CODES.FEATURE_DEP_SELF, 'feature 不能依赖自己：' + id, { id });
    if (dependencies.includes(depId)) {
      fail(REGISTRY_CODES.FEATURE_DEPS_INVALID, 'feature 重复声明依赖：' + depId + '（' + id + '）', { id, dependency: depId });
    }
    dependencies.push(depId);
  }

  const hooks = {};
  for (const name of HOOK_NAMES) {
    const hook = input[name];
    if (hook === undefined || hook === null) {
      hooks[name] = null;
      continue;
    }
    if (typeof hook !== 'function') {
      fail(REGISTRY_CODES.FEATURE_HOOK_INVALID, name + ' 必须是函数（' + id + '）', { id, hook: name });
    }
    hooks[name] = hook;
  }

  return Object.freeze({
    id,
    owner,
    killSwitch,
    defaultEnabled: input.defaultEnabled === true,
    dependencies: Object.freeze(dependencies.slice()),
    install: hooks.install,
    update: hooks.update,
    snapshot: hooks.snapshot,
    dispose: hooks.dispose,
  });
}

// 稳定拓扑排序：依赖在前，同层按注册顺序，保证安装顺序可复现。
function sortByDependencies(entries, order, failOnMissing) {
  const state = new Map();
  const stack = [];
  const result = [];
  const visit = (id) => {
    const stage = state.get(id) || 0;
    if (stage === 2) return;
    if (stage === 1) {
      const cycle = stack.slice(stack.indexOf(id)).concat(id);
      fail(REGISTRY_CODES.FEATURE_DEP_CYCLE, 'feature 依赖成环：' + cycle.join(' -> '), { cycle });
    }
    const entry = entries.get(id);
    if (!entry) {
      if (failOnMissing) fail(REGISTRY_CODES.FEATURE_DEP_MISSING, '依赖未注册：' + id, { dependency: id });
      return;
    }
    state.set(id, 1);
    stack.push(id);
    for (const dep of entry.feature.dependencies) visit(dep);
    stack.pop();
    state.set(id, 2);
    result.push(id);
  };
  for (const id of order) visit(id);
  return result;
}

export function createFeatureRegistry(options = {}) {
  if (!isPlainObject(options)) fail(REGISTRY_CODES.FEATURE_OPTIONS_INVALID, 'createFeatureRegistry 的 options 必须是普通对象');

  // 允许依赖后置声明：默认关闭，保证「依赖必须已注册」这条判据显式生效。
  const allowDeferredDeps = options.allowDeferredDeps === true;
  const explicitEnabled = new Set(toIdArray(options.enabled, 'options.enabled'));
  const killedIds = new Set(toIdArray(options.killed, 'options.killed'));
  let globalKillSwitch = options.killSwitch === true;

  const entries = new Map(); // id -> { feature, index, installed, disabled }
  const order = []; // 注册顺序
  let installedOrder = []; // 安装顺序

  function requireEntry(id) {
    const entry = entries.get(id);
    if (!entry || typeof entry !== 'object') {
      fail(REGISTRY_CODES.FEATURE_NOT_REGISTERED, 'feature 未注册：' + String(id), { id });
    }
    return entry;
  }

  // 关闭原因：用于 install 报告，便于闸门解释「为什么没装上」。
  function inactiveReason(entry) {
    const id = entry.feature.id;
    if (entry.disabled) return 'DISABLED';
    if (killedIds.has(id)) return 'KILLED';
    if (globalKillSwitch && entry.feature.killSwitch) return 'GLOBAL_KILL_SWITCH';
    return 'NOT_ENABLED';
  }

  function resolveEnabled(entry) {
    if (entry.disabled) return false;
    const feature = entry.feature;
    if (!feature.defaultEnabled && !explicitEnabled.has(feature.id)) return false;
    if (killedIds.has(feature.id)) return false;
    if (globalKillSwitch && feature.killSwitch) return false;
    return true;
  }

  function register(feature) {
    const descriptor = normalizeFeature(feature);
    if (entries.has(descriptor.id)) {
      fail(REGISTRY_CODES.FEATURE_ID_DUPLICATE, 'feature.id 重复：' + descriptor.id, { id: descriptor.id });
    }
    if (!allowDeferredDeps) {
      for (const dep of descriptor.dependencies) {
        if (!entries.has(dep)) {
          fail(REGISTRY_CODES.FEATURE_DEP_MISSING, '依赖未注册：' + dep + '（被 ' + descriptor.id + ' 引用）', {
            id: descriptor.id,
            dependency: dep,
          });
        }
      }
    }
    entries.set(descriptor.id, { feature: descriptor, index: order.length, installed: false, disabled: false });
    order.push(descriptor.id);
    return api;
  }

  function install(ctx) {
    // 先整体排序，环或缺依赖在动手安装之前就失败，避免半装状态。
    const plan = sortByDependencies(entries, order, true);
    const report = { installed: [], skipped: [], blocked: [] };
    for (const id of plan) {
      const entry = entries.get(id);
      if (entry.installed) {
        report.skipped.push({ id, reason: 'ALREADY_INSTALLED' });
        continue;
      }
      if (!resolveEnabled(entry)) {
        // 关键：关闭态直接跳过，不调用 install，故无任何副作用。
        report.skipped.push({ id, reason: inactiveReason(entry) });
        continue;
      }
      const inactiveDeps = entry.feature.dependencies.filter((dep) => {
        const depEntry = entries.get(dep);
        return !depEntry || !depEntry.installed;
      });
      if (inactiveDeps.length > 0) {
        report.blocked.push({ id, reason: 'DEPENDENCY_INACTIVE', dependencies: inactiveDeps.slice() });
        continue;
      }
      if (entry.feature.install) entry.feature.install(ctx, entry.feature);
      entry.installed = true;
      installedOrder.push(id);
      report.installed.push(id);
    }
    return report;
  }

  function update(ctx, dt) {
    const invoked = [];
    // 注册顺序遍历，与安装顺序无关，保证每帧调用顺序稳定且各一次。
    for (const id of order) {
      const entry = entries.get(id);
      if (!entry || !entry.installed) continue;
      if (!entry.feature.update) continue;
      entry.feature.update(ctx, dt, entry.feature);
      invoked.push(id);
    }
    return { updated: invoked, count: invoked.length };
  }

  function snapshot(ctx) {
    const features = {};
    for (const id of order) {
      const entry = entries.get(id);
      if (!entry || !entry.installed || !entry.feature.snapshot) continue;
      features[id] = entry.feature.snapshot(ctx, entry.feature);
    }
    return { version: FEATURE_REGISTRY_VERSION, features };
  }

  function dispose(ctx) {
    const disposed = [];
    for (let i = installedOrder.length - 1; i >= 0; i -= 1) {
      const id = installedOrder[i];
      const entry = entries.get(id);
      if (!entry) continue;
      if (entry.feature.dispose) entry.feature.dispose(ctx, entry.feature);
      entry.installed = false;
      disposed.push(id);
    }
    installedOrder = [];
    return { disposed };
  }

  function list() {
    return order.map((id) => {
      const entry = entries.get(id);
      const feature = entry.feature;
      return Object.freeze({
        index: entry.index,
        id: feature.id,
        owner: feature.owner,
        dependencies: feature.dependencies.slice(),
        killSwitch: feature.killSwitch,
        defaultEnabled: feature.defaultEnabled,
        enabled: resolveEnabled(entry),
        status: entry.installed ? 'installed' : 'registered',
      });
    });
  }

  // 非抛版本的完整性检查，供 gate 汇总错误而不是中断流程。
  function validate() {
    const errors = [];
    for (const id of order) {
      const entry = entries.get(id);
      for (const dep of entry.feature.dependencies) {
        if (!entries.has(dep)) errors.push({ code: REGISTRY_CODES.FEATURE_DEP_MISSING, id, dependency: dep });
      }
    }
    const state = new Map();
    const stack = [];
    const reported = new Set();
    const walk = (id) => {
      const stage = state.get(id) || 0;
      if (stage === 2) return;
      if (stage === 1) {
        const cycle = stack.slice(stack.indexOf(id)).concat(id);
        const key = cycle.slice().sort().join('|');
        if (!reported.has(key)) {
          reported.add(key);
          errors.push({ code: REGISTRY_CODES.FEATURE_DEP_CYCLE, id, cycle });
        }
        return;
      }
      const entry = entries.get(id);
      if (!entry) return;
      state.set(id, 1);
      stack.push(id);
      for (const dep of entry.feature.dependencies) walk(dep);
      stack.pop();
      state.set(id, 2);
    };
    for (const id of order) walk(id);
    return { ok: errors.length === 0, errors, count: order.length, version: FEATURE_REGISTRY_VERSION };
  }

  function setEnabled(id, enabled) {
    const entry = requireEntry(id);
    entry.disabled = enabled !== true;
    return api;
  }

  function kill(id) {
    requireEntry(id);
    killedIds.add(id);
    return api;
  }

  function restore(id) {
    requireEntry(id);
    killedIds.delete(id);
    return api;
  }

  const api = Object.freeze({
    version: FEATURE_REGISTRY_VERSION,
    register,
    install,
    update,
    snapshot,
    dispose,
    list,
    validate,
    enable: (id) => setEnabled(id, true),
    disable: (id) => setEnabled(id, false),
    kill,
    restore,
    isEnabled: (id) => resolveEnabled(requireEntry(id)),
    has: (id) => entries.has(id),
    get: (id) => (entries.has(id) ? entries.get(id).feature : null),
    setGlobalKillSwitch: (on) => {
      globalKillSwitch = on === true;
      return api;
    },
    size: () => entries.size,
  });

  return api;
}
