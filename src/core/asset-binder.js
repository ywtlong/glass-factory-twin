// EquipmentAssetBinder:把 glTF 外观根绑到**既有语义根**上,并守护身份不变(DT-205)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 5/7/10 章
// 硬约束(03 文档 1.2 原则 1/2,验收清单"语义根和 joints 不变"):
//   · eq.root / eq.devRoot / eq.joints / userData 的**引用与内容**绑定前后必须一致;
//   · 外观根只作为子节点挂入,永远不反过来接管语义根;
//   · 任何一步失败都走程序化 fallback(原则 2),并且不留下半挂状态;
//   · 纯逻辑:loader / Object3D 全部鸭子类型注入,不 import three,node 可直接测。
//
// 本文件还包含 DT-214 的纯逻辑部分:共享 geometry 的**所有权登记**。
//   项目里 geometry 会被 geometry-dedupe 与场景级实例化共享,导出器/资产卸载若
//   直接 dispose 会连带销毁仍在运行场景中的同一份几何(03 文档 17 章风险表)。
//   所以释放必须走引用计数:只有最后一个持有者释放时才真正 dispose。
import { validateAssetManifest } from './asset-manifest.js';
import { resolveSemanticRoot, bindVisualRoot, isObject3DLike } from './semantic-root.js';

// 绑定结果码(测试与面板按码断言)
export const BIND_CODE = Object.freeze({
  OK: 'OK', // 绑定成功
  INVALID_EQUIPMENT: 'INVALID_EQUIPMENT', // 没传设备实例
  SEMANTIC_ROOT_MISSING: 'SEMANTIC_ROOT_MISSING', // 既无 eq.root 也无 eq.devRoot
  MANIFEST_INVALID: 'MANIFEST_INVALID', // manifest 校验不通过
  MANIFEST_DEVKEY_MISMATCH: 'MANIFEST_DEVKEY_MISMATCH', // manifest.devKey 与设备不符
  VISUAL_ROOT_MISSING: 'VISUAL_ROOT_MISSING', // 既无 loader 结果也无 visualRoot
  LOAD_FAILED: 'LOAD_FAILED', // loader 回退/抛错/返回非 Object3D
  LOD_JOINT_MISMATCH: 'LOD_JOINT_MISMATCH', // 各 LOD 声明的 joint 集合不一致
  JOINT_MAPPING_FAILED: 'JOINT_MAPPING_FAILED', // manifest 声明的 joint 在视觉根部找不到
  BIND_FAILED: 'BIND_FAILED', // bindVisualRoot 拒绝(自挂自/成环/不可 add)
});

// 失败后是否可回退程序化(全部失败都应回退,此表只用于说明语义)
export const FALLBACK_PROCEDURAL = 'procedural';

export const DEFAULT_BIND_OPTIONS = Object.freeze({
  startLevel: 1, // 默认先上中景 LOD1(首屏不拉 LOD0,03 文档 6.4)
  requireJoints: true, // manifest 声明了 joint 就必须能映射到视觉根节点
});

function _isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function _isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

// 采集视觉根内的节点索引:semanticId / nodeId / name 三个键都可命中
function _indexVisualNodes(visualRoot) {
  const bySemanticId = new Map();
  const byName = new Map();
  if (!isObject3DLike(visualRoot) || typeof visualRoot.traverse !== 'function') {
    return { bySemanticId, byName };
  }
  visualRoot.traverse((node) => {
    if (!node) return;
    const ud = _isPlainObject(node.userData) ? node.userData : null;
    if (ud) {
      for (const key of ['semanticId', 'nodeId']) {
        const v = ud[key];
        if (_isNonEmptyString(v) && !bySemanticId.has(v)) bySemanticId.set(v, node);
      }
    }
    if (_isNonEmptyString(node.name) && !byName.has(node.name)) byName.set(node.name, node);
  });
  return { bySemanticId, byName };
}

/**
 * 把 manifest.joints 映射到视觉根内的真实节点(03 文档 7.4:绑定前检查节点存在)。
 * @param {object} manifest
 * @param {object} visualRoot
 * @returns {{ok:boolean, joints:Record<string, object>, missing:string[]}}
 */
export function mapManifestJoints(manifest, visualRoot) {
  const joints = {};
  const missing = [];
  const declared = _isPlainObject(manifest) && _isPlainObject(manifest.joints) ? manifest.joints : {};
  const { bySemanticId, byName } = _indexVisualNodes(visualRoot);
  for (const [name, def] of Object.entries(declared)) {
    const nodeId = _isPlainObject(def) ? def.nodeId : null;
    if (!_isNonEmptyString(nodeId)) {
      missing.push(name);
      continue;
    }
    const node = bySemanticId.get(nodeId) || byName.get(nodeId) || byName.get(name) || null;
    if (node) joints[name] = node;
    else missing.push(name);
  }
  return { ok: missing.length === 0, joints, missing };
}

/**
 * 校验各 LOD 声明的 joint 集合是否一致(03 文档 5.1:LOD 必须包含相同 joint)。
 * 采集时忽略 undefined 条目,只有"部分声明"才算不一致。
 * @param {object} manifest
 * @returns {{ok:boolean, expected:string[], offenders:Array<{level:number, joints:string[]}>}}
 */
export function checkLodJointConsistency(manifest) {
  const declared = _isPlainObject(manifest) && _isPlainObject(manifest.joints)
    ? Object.keys(manifest.joints).sort()
    : [];
  const lod = _isPlainObject(manifest) && Array.isArray(manifest.lod) ? manifest.lod : [];
  const offenders = [];
  let anyDeclared = false;
  for (const entry of lod) {
    if (!_isPlainObject(entry) || entry.joints === undefined) continue;
    anyDeclared = true;
    const list = Array.isArray(entry.joints) ? [...entry.joints].sort() : null;
    const same = list !== null && list.length === declared.length && list.every((v, i) => v === declared[i]);
    if (!same) offenders.push({ level: entry.level, joints: list || [] });
  }
  // 部分 LOD 声明、部分不声明 -> 视为不一致(不允许"看似一致")
  if (anyDeclared) {
    for (const entry of lod) {
      if (_isPlainObject(entry) && entry.joints === undefined) {
        offenders.push({ level: entry.level, joints: [] });
      }
    }
  }
  return { ok: offenders.length === 0, expected: declared, offenders };
}

// 身份快照:绑定前后对比用,只存引用,不拷贝内容
function _snapshotIdentity(equipment) {
  return {
    root: equipment.root,
    devRoot: equipment.devRoot,
    joints: equipment.joints,
    userData: equipment.userData,
    sceneParent: isObject3DLike(equipment.root) ? equipment.root.parent || null : null,
  };
}

// 语义根上已登记的 devKey(设备可能写在 eq 上或 root.userData 上)
function _readEquipmentDevKey(equipment, semanticRoot) {
  if (_isNonEmptyString(equipment.devKey)) return equipment.devKey;
  const eqUd = _isPlainObject(equipment.userData) ? equipment.userData : null;
  if (eqUd && _isNonEmptyString(eqUd.devKey)) return eqUd.devKey;
  const rootUd = isObject3DLike(semanticRoot) && _isPlainObject(semanticRoot.userData) ? semanticRoot.userData : null;
  if (rootUd && _isNonEmptyString(rootUd.devKey)) return rootUd.devKey;
  return null;
}

function _fallback(code, message, extra) {
  return {
    ok: false,
    code,
    fallback: FALLBACK_PROCEDURAL,
    fallbackApplied: true,
    level: null,
    assetId: null,
    devKey: null,
    semanticRoot: null,
    visualRoot: null,
    joints: null,
    missingJoints: [],
    identity: null,
    message,
    ...(extra || {}),
  };
}

/**
 * 绑定设备资产。
 * @param {object} input
 * @param {object} input.equipment 设备实例(需有 root/devRoot/joints/userData)
 * @param {object} input.manifest AssetManifest
 * @param {{load: Function}} [input.loader] 资产加载器,签名 load(assetId, level) => Promise
 * @param {object} [input.visualRoot] 已就绪的外观根(无 loader 时直接用)
 * @param {object} [input.options] { startLevel, requireJoints }
 * @returns {Promise<object>} 结果对象(永不 reject)
 */
export async function bindEquipmentAsset(input = {}) {
  if (!_isPlainObject(input)) throw new TypeError('bindEquipmentAsset: 入参必须是对象');
  const { equipment, manifest, loader, visualRoot } = input;
  const options = { ...DEFAULT_BIND_OPTIONS, ...(input.options || {}) };

  if (!_isPlainObject(equipment)) return _fallback(BIND_CODE.INVALID_EQUIPMENT, '未提供设备实例');

  // ① 语义根解析:必须走 semantic-root 的唯一口径(7.1)
  const semanticRoot = resolveSemanticRoot(equipment);
  if (!semanticRoot) return _fallback(BIND_CODE.SEMANTIC_ROOT_MISSING, '设备没有可用的语义根(root/devRoot)');

  // ② manifest 校验:数据层问题一律回退,不允许带着坏 manifest 绑外观
  const check = validateAssetManifest(manifest);
  if (!check.ok) {
    return _fallback(BIND_CODE.MANIFEST_INVALID, `manifest 校验失败(${check.errors.length} 项)`, {
      errors: check.errors,
      semanticRoot,
    });
  }

  // ③ devKey 一致性:装错资产比不装更危险
  const actualDevKey = _readEquipmentDevKey(equipment, semanticRoot);
  if (actualDevKey && actualDevKey !== manifest.devKey) {
    return _fallback(BIND_CODE.MANIFEST_DEVKEY_MISMATCH,
      `manifest.devKey=${manifest.devKey} 与设备 ${actualDevKey} 不一致`, { semanticRoot, devKey: actualDevKey });
  }

  // ④ LOD joint 集合一致性(数据层先拦,避免"某档切过去关节丢了")
  const jointConsistency = checkLodJointConsistency(manifest);
  if (!jointConsistency.ok) {
    return _fallback(BIND_CODE.LOD_JOINT_MISMATCH,
      `LOD joint 集合不一致(期望 [${jointConsistency.expected.join(',')}])`,
      { semanticRoot, offenders: jointConsistency.offenders });
  }

  // ⑤ 取外观根:优先 loader 真加载,其次调用方给的就绪对象
  let root = isObject3DLike(visualRoot) ? visualRoot : null;
  let level = Number.isInteger(options.startLevel) ? options.startLevel : DEFAULT_BIND_OPTIONS.startLevel;
  let loadedFromAsset = false;

  if (loader && typeof loader.load === 'function') {
    let result;
    try {
      result = await loader.load(manifest.assetId, level);
    } catch (err) {
      return _fallback(BIND_CODE.LOAD_FAILED, `资产加载异常:${err && err.message}`, { semanticRoot, error: err });
    }
    if (!result || result.fallback === true || !isObject3DLike(result.value)) {
      // 加载失败/回退:静默走程序化 fallback,不抛错、不阻塞启动
      return _fallback(BIND_CODE.LOAD_FAILED,
        (result && result.code) ? `资产加载回退:${result.code}` : '资产加载未返回可用 Object3D',
        { semanticRoot, loadResult: result || null });
    }
    root = result.value;
    if (Number.isInteger(result.level)) level = result.level;
    loadedFromAsset = true;
  }

  if (!root) return _fallback(BIND_CODE.VISUAL_ROOT_MISSING, '既没有加载到外观根,也没有传入 visualRoot', { semanticRoot });

  // ⑥ joint 映射:manifest 声称的关节必须在视觉根里真实存在
  const jointMap = mapManifestJoints(manifest, root);
  if (!jointMap.ok && options.requireJoints !== false) {
    return _fallback(BIND_CODE.JOINT_MAPPING_FAILED,
      `视觉根缺少 joint 节点:${jointMap.missing.join(',')}`,
      { semanticRoot, visualRoot: root, missingJoints: jointMap.missing });
  }

  // ⑦ 外观根打标(03 文档 7.3):不参与合批/实例化,并带上资产身份
  if (!_isPlainObject(root.userData)) root.userData = {};
  root.userData.assetId = manifest.assetId;
  root.userData.assetRevision = manifest.revision;
  if (!_isNonEmptyString(root.userData.devKey)) root.userData.devKey = manifest.devKey;
  for (const entry of root.children || []) {
    if (_isPlainObject(entry)) {
      if (!_isPlainObject(entry.userData)) entry.userData = {};
      entry.userData.assetLodLevel = level;
    }
  }

  // ⑧ 真正挂接:只允许"外观根挂到语义根下"
  const before = _snapshotIdentity(equipment);
  const bindResult = bindVisualRoot({ semanticRoot, visualRoot: root });
  if (!bindResult.ok) {
    return _fallback(BIND_CODE.BIND_FAILED, `外观根挂接被拒绝:${bindResult.reason}`,
      { semanticRoot, visualRoot: root });
  }

  // ⑨ 身份核验:任何一项变化都说明语义骨架被动过,必须报出来(不静默)
  const identity = {
    rootPreserved: before.root === equipment.root,
    devRootPreserved: before.devRoot === equipment.devRoot,
    jointsPreserved: before.joints === equipment.joints,
    userDataPreserved: before.userData === equipment.userData,
    rootParentPreserved: before.sceneParent === (isObject3DLike(equipment.root) ? equipment.root.parent || null : null),
  };
  const identityOk = Object.keys(identity).every((k) => identity[k] === true);

  return {
    ok: true,
    code: BIND_CODE.OK,
    fallback: null,
    fallbackApplied: false,
    assetId: manifest.assetId,
    devKey: actualDevKey || manifest.devKey,
    level,
    loadedFromAsset,
    semanticRoot,
    visualRoot: root,
    semanticRootParent: bindResult.semanticRootParent || null,
    added: bindResult.added,
    joints: jointMap.joints,
    missingJoints: jointMap.missing,
    identity,
    identityOk,
    message: identityOk ? '绑定完成,语义根与 joints 未变' : '绑定完成但身份核验异常',
  };
}

// ---------------------------------------------------------------------------
// DT-214:共享 geometry 所有权登记(导出器 dispose 共享几何的修复逻辑)
// ---------------------------------------------------------------------------

/**
 * 创建 geometry 所有权登记表。
 * 用法:装配期为每个持有者登记几何;卸载/导出结束时只 release,由引用计数决定是否 dispose。
 * 场景里仍有引用(refCount > 0)的几何不会被销毁 —— 这正是导出器问题的修复点。
 * @returns {object}
 */
export function createGeometryOwnership() {
  const refCounts = new Map(); // geometry -> 引用计数
  const owners = new Map(); // ownerKey -> Set<geometry>
  const counters = { owned: 0, released: 0, disposed: 0, keptShared: 0 };

  function releaseGeo(geo) {
    const n = refCounts.get(geo);
    if (n === undefined) return 'unknown';
    if (n > 1) {
      refCounts.set(geo, n - 1);
      counters.keptShared++;
      return 'shared';
    }
    refCounts.delete(geo);
    counters.disposed++;
    try {
      if (geo && typeof geo.dispose === 'function') geo.dispose();
    } catch {
      // dispose 失败不影响其余释放
    }
    return 'disposed';
  }

  /**
   * 登记所有权。同一 ownerKey 重复登记会先释放旧集合(幂等覆盖)。
   * @param {string} ownerKey
   * @param {Array} geometries
   * @returns {{ownerKey:string, added:number, shared:number}}
   */
  function own(ownerKey, geometries) {
    if (!_isNonEmptyString(ownerKey)) throw new TypeError('geometryOwnership.own: ownerKey 必须是非空字符串');
    if (!Array.isArray(geometries)) throw new TypeError('geometryOwnership.own: geometries 必须是数组');
    if (owners.has(ownerKey)) release(ownerKey);
    const set = new Set();
    let shared = 0;
    for (const geo of geometries) {
      if (!geo || typeof geo !== 'object') continue;
      set.add(geo);
      const n = refCounts.get(geo) || 0;
      if (n > 0) shared++;
      refCounts.set(geo, n + 1);
      counters.owned++;
    }
    owners.set(ownerKey, set);
    return { ownerKey, added: set.size, shared };
  }

  /**
   * 释放某个持有者的全部几何。
   * @param {string} ownerKey
   * @returns {{ownerKey:string, dispose:Array, keep:Array}} dispose=可安全销毁,keep=仍被他人引用
   */
  function release(ownerKey) {
    const set = owners.get(ownerKey);
    if (!set) return { ownerKey, dispose: [], keep: [] };
    owners.delete(ownerKey);
    const dispose = [];
    const keep = [];
    for (const geo of set) {
      const verdict = releaseGeo(geo);
      if (verdict === 'disposed') dispose.push(geo);
      else if (verdict === 'shared') keep.push(geo);
    }
    counters.released++;
    return { ownerKey, dispose, keep };
  }

  function refCount(geo) {
    return refCounts.get(geo) || 0;
  }

  function isShared(geo) {
    return refCount(geo) > 1;
  }

  function ownersOf(geo) {
    const out = [];
    for (const [key, set] of owners) {
      if (set.has(geo)) out.push(key);
    }
    return out;
  }

  function stats() {
    return {
      geometries: refCounts.size,
      owners: owners.size,
      ...counters,
    };
  }

  return { own, release, refCount, isShared, ownersOf, stats };
}
