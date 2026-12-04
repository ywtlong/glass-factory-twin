// PickProxy 注册表与语义拾取(DT-206)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 9 章
// 关键设计:
//   · 高精度视觉网格不直接拾取(原则 5):每设备挂低模 proxy,raycast 只打 proxy + 语义网格。
//   · 三类命中(普通 Mesh / proxy / InstancedMesh)合并后按距离统一排序,取最近者,
//     避免"proxy 抢了更近的真实网格"或反之。
//   · 隐藏层不参与:对象自身或任一祖先 visible=false 时跳过;proxy 还可整层关闭。
//   · 纯逻辑:raycaster 通过鸭子类型注入(只要求 intersectObjects),不 import three。
import { isVisualRoot } from './semantic-root.js';

// 命中来源
export const PICK_SOURCE = Object.freeze({
  MESH: 'mesh', // 语义网格直接命中
  INSTANCED: 'instanced', // InstancedMesh 命中(带 instanceId)
  PROXY: 'proxy', // 拾取代理命中
});

// 未命中时的返回值(每次新建对象,避免共享可变状态)
export function createPickMiss(hitCount = 0) {
  return {
    devKey: null,
    partId: null,
    distance: Infinity,
    instanceId: null,
    object: null,
    source: null,
    ambientKey: null,
    hits: hitCount,
    candidates: [],
  };
}

function _isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function _isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function _readUserData(obj) {
  return _isPlainObject(obj) && _isPlainObject(obj.userData) ? obj.userData : null;
}

/**
 * 深度可见性:自身与所有祖先都 visible !== false 才算可见。
 * 显隐由语义根统一下发(03 文档 7.5),所以必须沿 parent 链判定,
 * 否则"中间子组被隐藏"会被资产层绕过。
 * @param {object} obj
 * @returns {boolean}
 */
export function isVisibleDeep(obj) {
  if (!_isPlainObject(obj)) return false;
  let cur = obj;
  let guard = 0;
  while (cur && guard < 1000) {
    if (cur.visible === false) return false;
    cur = cur.parent;
    guard += 1;
  }
  return true;
}

/**
 * 默认 devKey 解析:沿 parent 链找第一个带 userData.devKey 的对象。
 * 设备根上打的 devKey 因此对整棵子树生效,不必逐个网格标注。
 * @param {object} obj
 * @param {number|null} [instanceId]
 * @returns {string|null}
 */
export function resolveDevKeyByWalk(obj, instanceId) {
  if (!_isPlainObject(obj)) return null;
  // InstancedMesh:优先按实例下标取映射,失败再退回整对象 devKey
  if (instanceId !== null && instanceId !== undefined) {
    const ud = _readUserData(obj);
    const byInstance = ud && Array.isArray(ud.instanceDevKeys) ? ud.instanceDevKeys[instanceId] : undefined;
    if (_isNonEmptyString(byInstance)) return byInstance;
  }
  let cur = obj;
  let guard = 0;
  while (cur && guard < 1000) {
    const ud = _readUserData(cur);
    if (ud && _isNonEmptyString(ud.devKey)) return ud.devKey;
    cur = cur.parent;
    guard += 1;
  }
  return null;
}

function _resolveAmbientKeyByWalk(obj) {
  if (!_isPlainObject(obj)) return null;
  let cur = obj;
  let guard = 0;
  while (cur && guard < 1000) {
    const ud = _readUserData(cur);
    if (ud && _isNonEmptyString(ud.ambientKey)) return ud.ambientKey;
    cur = cur.parent;
    guard += 1;
  }
  return null;
}

/**
 * 创建拾取代理注册表。
 * 一台设备可以有多个 partId 代理(如炉门/上料段),因此内部按自增 id 存条目,
 * 移除时既支持句柄也支持 devKey(不传 partId 则移除该设备全部代理)。
 * @returns {object} 注册表
 */
export function createPickProxyRegistry() {
  let seq = 0;
  const entries = new Map(); // id -> entry
  const layerState = new Map(); // layerName -> boolean(默认 true)

  function normalizeLayers(layers) {
    if (layers === undefined || layers === null) return [];
    if (!Array.isArray(layers) || !layers.every(_isNonEmptyString)) {
      throw new TypeError('pickProxyRegistry.register: layers 必须是字符串数组');
    }
    return [...layers];
  }

  /**
   * 注册一个拾取代理。
   * @param {{devKey:string, partId?:string, object:object, layers?:string[], priority?:number, enabled?:boolean}} input
   * @returns {{id:number, devKey:string, partId:(string|null)}}
   */
  function register(input = {}) {
    if (!_isPlainObject(input)) throw new TypeError('pickProxyRegistry.register: 入参必须是对象');
    const { devKey, partId, object } = input;
    if (!_isNonEmptyString(devKey)) {
      throw new TypeError('pickProxyRegistry.register: devKey 必须是非空字符串');
    }
    if (partId !== undefined && partId !== null && !_isNonEmptyString(partId)) {
      throw new TypeError('pickProxyRegistry.register: partId 必须是非空字符串或省略');
    }
    if (!_isPlainObject(object)) {
      throw new TypeError('pickProxyRegistry.register: object 必须是 Object3D 样对象');
    }
    const priority = Number.isFinite(input.priority) ? input.priority : 0;
    seq += 1;
    const entry = {
      id: seq,
      devKey,
      partId: partId === undefined ? null : partId,
      object,
      layers: normalizeLayers(input.layers),
      priority,
      enabled: input.enabled !== false,
    };
    entries.set(entry.id, entry);
    return { id: entry.id, devKey: entry.devKey, partId: entry.partId };
  }

  function registerMany(list) {
    if (!Array.isArray(list)) throw new TypeError('pickProxyRegistry.registerMany: 入参必须是数组');
    return list.map((item) => register(item));
  }

  function findByHandle(handle) {
    if (Number.isInteger(handle)) return entries.get(handle) || null;
    if (_isPlainObject(handle) && Number.isInteger(handle.id)) return entries.get(handle.id) || null;
    return null;
  }

  /**
   * 移除代理。传 devKey 时:给了 partId 只删该部件,否则删该设备全部代理。
   * @returns {number} 实际移除条数
   */
  function unregister(handleOrDevKey, partId) {
    if (Number.isInteger(handleOrDevKey) || _isPlainObject(handleOrDevKey)) {
      const entry = findByHandle(handleOrDevKey);
      if (!entry) return 0;
      entries.delete(entry.id);
      return 1;
    }
    if (!_isNonEmptyString(handleOrDevKey)) return 0;
    let removed = 0;
    for (const [id, entry] of [...entries]) {
      if (entry.devKey !== handleOrDevKey) continue;
      if (partId !== undefined && entry.partId !== partId) continue;
      entries.delete(id);
      removed++;
    }
    return removed;
  }

  function setEnabled(handleOrDevKey, enabled) {
    const on = enabled !== false;
    if (Number.isInteger(handleOrDevKey) || _isPlainObject(handleOrDevKey)) {
      const entry = findByHandle(handleOrDevKey);
      if (!entry) return 0;
      entry.enabled = on;
      return 1;
    }
    let changed = 0;
    for (const entry of entries.values()) {
      if (entry.devKey === handleOrDevKey) {
        entry.enabled = on;
        changed++;
      }
    }
    return changed;
  }

  function setLayerVisible(layer, visible) {
    if (!_isNonEmptyString(layer)) throw new TypeError('pickProxyRegistry.setLayerVisible: layer 必须是非空字符串');
    layerState.set(layer, visible !== false);
  }

  function isLayerVisible(layer) {
    const v = layerState.get(layer);
    return v === undefined ? true : v;
  }

  function layerVisibleAll(layers) {
    return layers.every((name) => isLayerVisible(name));
  }

  // 条目是否参与拾取,口径与 list() 的 visible 一致:启用 + 可见链可见 + 所属层全部可见
  function list() {
    return [...entries.values()].map((e) => ({
      id: e.id, devKey: e.devKey, partId: e.partId, object: e.object,
      layers: [...e.layers], priority: e.priority, enabled: e.enabled,
    }));
  }

  // 可见(可参与拾取)的代理列表:按优先级降序,同优先级按注册顺序
  function visible() {
    return list()
      .filter((e) => e.enabled && isVisibleDeep(e.object) && layerVisibleAll(e.layers))
      .sort((a, b) => (b.priority - a.priority) || (a.id - b.id));
  }

  function get(handleOrDevKey, partId) {
    if (Number.isInteger(handleOrDevKey) || _isPlainObject(handleOrDevKey)) {
      const entry = findByHandle(handleOrDevKey);
      return entry ? { ...entry, layers: [...entry.layers] } : null;
    }
    for (const entry of entries.values()) {
      if (entry.devKey !== handleOrDevKey) continue;
      if (partId !== undefined && entry.partId !== partId) continue;
      return { ...entry, layers: [...entry.layers] };
    }
    return null;
  }

  function clear() {
    const n = entries.size;
    entries.clear();
    layerState.clear();
    return n;
  }

  function size() {
    return entries.size;
  }

  return {
    register,
    registerMany,
    unregister,
    setEnabled,
    setLayerVisible,
    isLayerVisible,
    list,
    visible,
    get,
    clear,
    size,
  };
}

// 从 proxies 参数取"可拾取代理列表":注册表、条目数组、或 null 都接受
function _collectProxyEntries(proxies) {
  if (!proxies) return [];
  if (Array.isArray(proxies)) {
    return proxies.filter((e) => _isPlainObject(e) && _isPlainObject(e.object) && _isNonEmptyString(e.devKey));
  }
  if (typeof proxies.visible === 'function') {
    return proxies.visible().filter((e) => _isPlainObject(e) && _isPlainObject(e.object));
  }
  return [];
}

// 沿 parent 链找命中的 proxy 条目(proxy 常是包住若干网格的 Group)
function _findProxyOwner(object, proxyByObject) {
  let cur = object;
  let guard = 0;
  while (cur && guard < 1000) {
    const hit = proxyByObject.get(cur);
    if (hit) return hit;
    cur = cur.parent;
    guard += 1;
  }
  return null;
}

/**
 * 语义拾取:合并 proxy / 普通网格 / InstancedMesh 命中,按距离排序取最近。
 * @param {object} input
 * @param {{intersectObjects: Function}} input.raycaster three 的 Raycaster(或同形状桩)
 * @param {object|Array} [input.proxies] 注册表或代理条目数组
 * @param {Array} [input.meshes] 允许直接拾取的语义网格
 * @param {(object, instanceId) => (string|null)} [input.findDevKey] devKey 解析器
 * @param {number} [input.limit] candidates 上限(默认全部)
 * @param {boolean} [input.requireDevKey] 丢弃无法归属设备的命中
 * @returns {{devKey:(string|null), partId:(string|null), distance:number, instanceId:(number|null),
 *            object:(object|null), source:(string|null), ambientKey:(string|null),
 *            hits:number, candidates:Array}}
 */
export function pickSemanticScene(input = {}) {
  if (!_isPlainObject(input)) throw new TypeError('pickSemanticScene: 入参必须是对象');
  const { raycaster, proxies, meshes, findDevKey, limit, requireDevKey } = input;
  if (!raycaster || typeof raycaster.intersectObjects !== 'function') {
    throw new TypeError('pickSemanticScene: raycaster 必须提供 intersectObjects 方法');
  }
  if (meshes !== undefined && meshes !== null && !Array.isArray(meshes)) {
    throw new TypeError('pickSemanticScene: meshes 必须是数组');
  }
  const resolveKey = typeof findDevKey === 'function' ? findDevKey : resolveDevKeyByWalk;

  const proxyEntries = _collectProxyEntries(proxies);
  const proxyByObject = new Map();
  const targets = [];
  const seenTargets = new Set();

  for (const entry of proxyEntries) {
    // 与注册表同口径:启用 + 可见链可见(层可见性已由 visible() 过滤)
    if (entry.enabled === false) continue;
    if (!isVisibleDeep(entry.object)) continue;
    if (!proxyByObject.has(entry.object)) proxyByObject.set(entry.object, entry);
    if (!seenTargets.has(entry.object)) {
      seenTargets.add(entry.object);
      targets.push(entry.object);
    }
  }

  for (const mesh of meshes || []) {
    if (!_isPlainObject(mesh)) continue;
    // 03 文档 9.1:高精度视觉网格不直接拾取,一律走 proxy
    if (isVisualRoot(mesh)) continue;
    if (Object.prototype.hasOwnProperty.call(mesh, 'isMesh') && mesh.isMesh === false) continue;
    if (!isVisibleDeep(mesh)) continue;
    if (!seenTargets.has(mesh)) {
      seenTargets.add(mesh);
      targets.push(mesh);
    }
  }

  if (targets.length === 0) return createPickMiss(0);

  const rawHits = raycaster.intersectObjects(targets, true);
  const hits = Array.isArray(rawHits) ? rawHits : [];
  if (hits.length === 0) return createPickMiss(0);

  const candidates = [];
  for (const hit of hits) {
    if (!_isPlainObject(hit) || !_isPlainObject(hit.object)) continue;
    const distance = Number.isFinite(hit.distance) ? hit.distance : Infinity;
    if (!Number.isFinite(distance) || distance < 0) continue;
    // 二次确认可见性:raycaster 桩/外部调用可能无视 visible
    if (!isVisibleDeep(hit.object)) continue;
    const instanceId = Number.isInteger(hit.instanceId) ? hit.instanceId : null;
    const owner = _findProxyOwner(hit.object, proxyByObject);
    let devKey;
    let partId;
    let source;
    if (owner) {
      devKey = owner.devKey;
      partId = owner.partId;
      source = PICK_SOURCE.PROXY;
    } else {
      devKey = resolveKey(hit.object, instanceId);
      const ud = _readUserData(hit.object);
      partId = ud && _isNonEmptyString(ud.partId) ? ud.partId : null;
      source = hit.object.isInstancedMesh === true || instanceId !== null
        ? PICK_SOURCE.INSTANCED
        : PICK_SOURCE.MESH;
    }
    if (requireDevKey === true && !_isNonEmptyString(devKey)) continue;
    candidates.push({
      devKey: _isNonEmptyString(devKey) ? devKey : null,
      partId: partId || null,
      distance,
      instanceId,
      object: hit.object,
      point: hit.point || null,
      source,
      ambientKey: _resolveAmbientKeyByWalk(hit.object),
    });
  }

  // hits 口径 = 可用候选数(全部被可见性/归属过滤掉时等价于未命中)
  if (candidates.length === 0) return createPickMiss(0);

  // 距离升序;同距离用 devKey + instanceId 保证确定性(避免同帧抖动)
  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    const ka = `${a.devKey || ''}|${a.instanceId === null ? -1 : a.instanceId}`;
    const kb = `${b.devKey || ''}|${b.instanceId === null ? -1 : b.instanceId}`;
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });

  const capped = Number.isInteger(limit) && limit > 0 ? candidates.slice(0, limit) : candidates;
  const best = capped[0];
  return {
    devKey: best.devKey,
    partId: best.partId,
    distance: best.distance,
    instanceId: best.instanceId,
    object: best.object,
    source: best.source,
    ambientKey: best.ambientKey,
    hits: candidates.length,
    candidates: capped,
  };
}
