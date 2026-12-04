// Asset Manifest 纯逻辑:创建、校验与 LOD 选级(DT-201)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 5/8 章
//           docs/digital-twin-leapfrog/05-接口契约与数据Schema.md 第 3 章
// 约束:
//   · 纯函数,不依赖 three,不触碰 DOM 和网络,可在 Node 内直接测试
//   · 只做数据层校验,不加载任何 GLB
//   · 消费者对未知字段 tolerant:多余字段不报错,缺失必需字段必须报错

export const ASSET_MANIFEST_SCHEMA_VERSION = 1;

// LOD 档位固定为 0/1/2(近/中/远),缺一不可
export const LOD_LEVELS = Object.freeze([0, 1, 2]);

// 单位、轴、锚点枚举:统一米制 + Y-up + 落地锚点
export const VALID_UNITS = Object.freeze(['m']);
export const VALID_UP_AXIS = Object.freeze(['Y']);
export const VALID_ANCHORS = Object.freeze([
  'ground_center',
  'ground_corner',
  'ground_edge',
  'origin',
]);

// 回退策略:程序化几何是永久兜底(原则 2)
export const VALID_FALLBACKS = Object.freeze(['procedural', 'pointcloud', 'none']);

// 校验错误码,与 05 文档错误码表对齐(ASSET_CHECKSUM_MISMATCH / ASSET_FALLBACK 在运行时使用)
export const MANIFEST_ERROR = Object.freeze({
  SCHEMA_VERSION_INVALID: 'SCHEMA_VERSION_INVALID',
  ASSET_ID_INVALID: 'ASSET_ID_INVALID',
  DEV_KEY_INVALID: 'DEV_KEY_INVALID',
  ASSET_ID_DUPLICATE: 'ASSET_ID_DUPLICATE',
  DEV_KEY_DUPLICATE: 'DEV_KEY_DUPLICATE',
  REVISION_INVALID: 'REVISION_INVALID',
  CHECKSUM_FORMAT: 'CHECKSUM_FORMAT',
  UNITS_INVALID: 'UNITS_INVALID',
  UP_AXIS_INVALID: 'UP_AXIS_INVALID',
  ANCHOR_INVALID: 'ANCHOR_INVALID',
  ROOT_TRANSFORM_INVALID: 'ROOT_TRANSFORM_INVALID',
  LOD_INVALID: 'LOD_INVALID',
  LOD_LEVEL_MISSING: 'LOD_LEVEL_MISSING',
  LOD_LEVEL_INVALID: 'LOD_LEVEL_INVALID',
  LOD_LEVEL_DUPLICATE: 'LOD_LEVEL_DUPLICATE',
  LOD_TRIANGLES_INVALID: 'LOD_TRIANGLES_INVALID',
  LOD_TRIANGLES_NOT_DECREASING: 'LOD_TRIANGLES_NOT_DECREASING',
  LOD_BYTES_INVALID: 'LOD_BYTES_INVALID',
  ASSET_URL_INVALID: 'ASSET_URL_INVALID',
  ASSET_URL_ABSOLUTE: 'ASSET_URL_ABSOLUTE',
  JOINT_INVALID: 'JOINT_INVALID',
  JOINT_NODE_MISSING: 'JOINT_NODE_MISSING',
  JOINT_SET_MISMATCH: 'JOINT_SET_MISMATCH',
  PICK_PROXY_INVALID: 'PICK_PROXY_INVALID',
  LAYERS_INVALID: 'LAYERS_INVALID',
  MATERIAL_SLOT_INVALID: 'MATERIAL_SLOT_INVALID',
  MATERIAL_SLOT_CONFLICT: 'MATERIAL_SLOT_CONFLICT',
  FALLBACK_INVALID: 'FALLBACK_INVALID',
});

// LOD 选级阈值(8.1/8.2):屏幕高度占比 + 近距盲区 + 15% 滞回 + 最小驻留 + 1.5 倍预取
export const DEFAULT_LOD_THRESHOLDS = Object.freeze({
  lod0Screen: 0.35, // 投影屏幕高度 >35% → LOD0
  lod1Screen: 0.12, // 12%~35% → LOD1,<12% → LOD2
  nearDistanceM: 10, // 距离 <10m 直接 LOD0
  hysteresis: 0.15, // 15% 滞回,防止边界抖动
  minDwellMs: 300, // 最少驻留 300ms(设计区间 250~500ms)
  prefetchFactor: 1.5, // 提前 1.5 倍阈值预取
});

// 资产 ID / devKey 命名:小写字母开头,只含小写字母、数字、下划线
const ID_PATTERN = /^[a-z][a-z0-9_]*$/;
// 版本号:语义化三段
const REVISION_PATTERN = /^\d+\.\d+\.\d+$/;
// 内容哈希:sha256: + 64 位十六进制
const CHECKSUM_PATTERN = /^sha256:[0-9a-f]{64}$/i;
// 带协议的绝对 URL(http:、https:、file:、data:、C: 等)
const ABSOLUTE_URL_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function _isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function _isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _isPositiveNumber(v) {
  return _isFiniteNumber(v) && v > 0;
}

function _isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function _push(list, code, path, message) {
  list.push({ code, path, message });
}

// 校验单个 LOD 的 URL:必须同源相对路径,不能是绝对 URL 或本地文件路径
function _checkLodUrl(url, path, errors) {
  if (!_isNonEmptyString(url)) {
    _push(errors, MANIFEST_ERROR.ASSET_URL_INVALID, path, 'LOD url 必须是非空字符串');
    return;
  }
  const u = url.trim();
  // 绝对 URL / 协议相对 / 盘符 / UNC / 反斜杠路径一律拒绝(防外部路径泄漏)
  if (
    ABSOLUTE_URL_PATTERN.test(u) ||
    u.startsWith('//') ||
    u.startsWith('\\\\') ||
    u.startsWith('/\\') ||
    u.includes('\\')
  ) {
    _push(errors, MANIFEST_ERROR.ASSET_URL_ABSOLUTE, path, `LOD url 不允许绝对路径:${u}`);
    return;
  }
  // 路径穿越拒绝
  if (u.split('/').includes('..')) {
    _push(errors, MANIFEST_ERROR.ASSET_URL_ABSOLUTE, path, `LOD url 不允许 .. 穿越:${u}`);
  }
}

function _checkRootTransform(rt, path, errors) {
  if (!_isPlainObject(rt)) {
    _push(errors, MANIFEST_ERROR.ROOT_TRANSFORM_INVALID, path, 'rootTransform 必须是对象');
    return;
  }
  const translations = rt.translation;
  const rotation = rt.rotation;
  const scale = rt.scale;
  if (!Array.isArray(translations) || translations.length !== 3 || !translations.every(_isFiniteNumber)) {
    _push(errors, MANIFEST_ERROR.ROOT_TRANSFORM_INVALID, `${path}.translation`, 'translation 必须是 3 个有限数');
  }
  if (!Array.isArray(rotation) || rotation.length !== 4 || !rotation.every(_isFiniteNumber)) {
    _push(errors, MANIFEST_ERROR.ROOT_TRANSFORM_INVALID, `${path}.rotation`, 'rotation 必须是 4 个有限数');
  } else {
    // 四元数必须归一化,否则 LOD 切换会出现模型姿态漂移
    const len = Math.hypot(rotation[0], rotation[1], rotation[2], rotation[3]);
    if (Math.abs(len - 1) > 1e-3) {
      _push(errors, MANIFEST_ERROR.ROOT_TRANSFORM_INVALID, `${path}.rotation`, `rotation 不是单位四元数(模长 ${len})`);
    }
  }
  if (!Array.isArray(scale) || scale.length !== 3 || !scale.every(_isPositiveNumber)) {
    _push(errors, MANIFEST_ERROR.ROOT_TRANSFORM_INVALID, `${path}.scale`, 'scale 必须是 3 个正数');
  }
}

function _checkJoints(joints, path, errors) {
  if (!_isPlainObject(joints)) {
    _push(errors, MANIFEST_ERROR.JOINT_INVALID, path, 'joints 必须是对象');
    return [];
  }
  const names = Object.keys(joints);
  for (const name of names) {
    const def = joints[name];
    if (!_isPlainObject(def)) {
      _push(errors, MANIFEST_ERROR.JOINT_INVALID, `${path}.${name}`, 'joint 定义必须是对象');
      continue;
    }
    // 节点主键使用 semanticId / nodeId,不依赖节点名称
    if (!_isNonEmptyString(def.nodeId)) {
      _push(errors, MANIFEST_ERROR.JOINT_NODE_MISSING, `${path}.${name}.nodeId`, 'joint 缺少 nodeId');
    }
  }
  return names;
}

function _checkMaterials(materials, path, errors) {
  if (materials === undefined) return;
  if (!_isPlainObject(materials)) {
    _push(errors, MANIFEST_ERROR.MATERIAL_SLOT_INVALID, path, 'materials 必须是对象');
    return;
  }
  const immutable = materials.immutable === undefined ? [] : materials.immutable;
  const mutable = materials.mutable === undefined ? [] : materials.mutable;
  for (const [field, value] of [['immutable', immutable], ['mutable', mutable]]) {
    if (!Array.isArray(value) || !value.every(_isNonEmptyString)) {
      _push(errors, MANIFEST_ERROR.MATERIAL_SLOT_INVALID, `${path}.${field}`, `${field} 必须是字符串数组`);
    }
  }
  if (Array.isArray(immutable) && Array.isArray(mutable)) {
    // 同一个槽不能既冻结又可变,否则 device-fault 的材质隔离会失效
    const dup = immutable.filter((name) => mutable.includes(name));
    if (dup.length > 0) {
      _push(errors, MANIFEST_ERROR.MATERIAL_SLOT_CONFLICT, path, `材质槽同时出现在 immutable 和 mutable:${dup.join(',')}`);
    }
  }
}

// 校验 manifest 列表内 assetId / devKey 唯一
function _checkUniqueness(manifests, errors) {
  const seenAssetId = new Map();
  const seenDevKey = new Map();
  manifests.forEach((m, i) => {
    if (!_isPlainObject(m)) return;
    const path = `[${i}]`;
    if (_isNonEmptyString(m.assetId)) {
      const prev = seenAssetId.get(m.assetId);
      if (prev !== undefined) {
        _push(errors, MANIFEST_ERROR.ASSET_ID_DUPLICATE, `${path}.assetId`, `assetId 重复:${m.assetId}(首现于 [${prev}])`);
      } else {
        seenAssetId.set(m.assetId, i);
      }
    }
    if (_isNonEmptyString(m.devKey)) {
      const prev = seenDevKey.get(m.devKey);
      if (prev !== undefined) {
        _push(errors, MANIFEST_ERROR.DEV_KEY_DUPLICATE, `${path}.devKey`, `devKey 重复:${m.devKey}(首现于 [${prev}])`);
      } else {
        seenDevKey.set(m.devKey, i);
      }
    }
  });
}

function _checkLodEntries(lod, path, errors) {
  if (!Array.isArray(lod) || lod.length === 0) {
    _push(errors, MANIFEST_ERROR.LOD_INVALID, path, 'lod 必须是非空数组');
    return;
  }
  const byLevel = new Map();
  lod.forEach((entry, i) => {
    const p = `${path}[${i}]`;
    if (!_isPlainObject(entry)) {
      _push(errors, MANIFEST_ERROR.LOD_INVALID, p, 'LOD 条目必须是对象');
      return;
    }
    if (!LOD_LEVELS.includes(entry.level)) {
      _push(errors, MANIFEST_ERROR.LOD_LEVEL_INVALID, `${p}.level`, `LOD level 必须是 0/1/2(实测 ${entry.level})`);
    } else if (byLevel.has(entry.level)) {
      _push(errors, MANIFEST_ERROR.LOD_LEVEL_DUPLICATE, `${p}.level`, `LOD level 重复:${entry.level}`);
    } else {
      byLevel.set(entry.level, entry);
    }
    if (!_isPositiveNumber(entry.maxTriangles)) {
      _push(errors, MANIFEST_ERROR.LOD_TRIANGLES_INVALID, `${p}.maxTriangles`, 'maxTriangles 必须是正数');
    }
    if (entry.maxBytes !== undefined && !_isPositiveNumber(entry.maxBytes)) {
      _push(errors, MANIFEST_ERROR.LOD_BYTES_INVALID, `${p}.maxBytes`, 'maxBytes 必须是正数');
    }
    _checkLodUrl(entry.url, `${p}.url`, errors);
  });

  // 0/1/2 必须齐全
  for (const level of LOD_LEVELS) {
    if (!byLevel.has(level)) {
      _push(errors, MANIFEST_ERROR.LOD_LEVEL_MISSING, path, `缺少 LOD${level}`);
    }
  }

  // 三角面逐级递减:LOD0 > LOD1 > LOD2
  for (let i = 0; i < LOD_LEVELS.length - 1; i++) {
    const fine = byLevel.get(LOD_LEVELS[i]);
    const coarse = byLevel.get(LOD_LEVELS[i + 1]);
    if (!fine || !coarse) continue;
    if (_isPositiveNumber(fine.maxTriangles) && _isPositiveNumber(coarse.maxTriangles) &&
        fine.maxTriangles <= coarse.maxTriangles) {
      _push(errors, MANIFEST_ERROR.LOD_TRIANGLES_NOT_DECREASING, path,
        `三角面未逐级递减:LOD${LOD_LEVELS[i]}=${fine.maxTriangles} 应大于 LOD${LOD_LEVELS[i + 1]}=${coarse.maxTriangles}`);
    }
  }
}

// 校验单条 LOD 声明的 joint 集合与 manifest 顶层一致(5.1:所有 LOD 必须包含相同 joint)
function _checkLodJointConsistency(lod, jointNames, path, errors) {
  if (!Array.isArray(lod)) return;
  const expected = [...jointNames].sort().join(',');
  let declaredAny = false;
  lod.forEach((entry, i) => {
    if (!_isPlainObject(entry) || entry.joints === undefined) return;
    declaredAny = true;
    const p = `${path}[${i}].joints`;
    if (!Array.isArray(entry.joints) || !entry.joints.every(_isNonEmptyString)) {
      _push(errors, MANIFEST_ERROR.JOINT_INVALID, p, 'LOD joints 必须是字符串数组');
      return;
    }
    const actual = [...entry.joints].sort().join(',');
    if (actual !== expected) {
      _push(errors, MANIFEST_ERROR.JOINT_SET_MISMATCH, p,
        `LOD${entry.level} joint 集合与 manifest 不一致(期望 [${expected}],实测 [${actual}])`);
    }
  });
  // 要么全部声明,要么全部不声明,不允许部分声明造成"看似一致"
  if (declaredAny) {
    lod.forEach((entry, i) => {
      if (_isPlainObject(entry) && entry.joints === undefined) {
        _push(errors, MANIFEST_ERROR.JOINT_SET_MISMATCH, `${path}[${i}].joints`,
          `LOD${entry.level} 未声明 joints,与其他 LOD 不一致`);
      }
    });
  }
}

/**
 * 校验 AssetManifest。可传单个 manifest,也可传数组做集合级唯一性校验。
 * @returns {{ ok: boolean, errors: Array<{code:string,path:string,message:string}>, manifests: Array }}
 */
export function validateAssetManifest(input) {
  const list = Array.isArray(input) ? input : [input];
  const errors = [];
  if (list.length === 0) {
    _push(errors, MANIFEST_ERROR.LOD_INVALID, '[]', 'manifest 集合为空');
    return { ok: false, errors, manifests: [] };
  }

  list.forEach((m, i) => {
    const path = `[${i}]`;
    if (!_isPlainObject(m)) {
      _push(errors, MANIFEST_ERROR.ASSET_ID_INVALID, path, 'manifest 必须是对象');
      return;
    }
    if (m.schemaVersion !== ASSET_MANIFEST_SCHEMA_VERSION) {
      _push(errors, MANIFEST_ERROR.SCHEMA_VERSION_INVALID, `${path}.schemaVersion`,
        `schemaVersion 必须是 ${ASSET_MANIFEST_SCHEMA_VERSION}(实测 ${m.schemaVersion})`);
    }
    if (!_isNonEmptyString(m.assetId) || !ID_PATTERN.test(m.assetId)) {
      _push(errors, MANIFEST_ERROR.ASSET_ID_INVALID, `${path}.assetId`, `assetId 非法:${m.assetId}`);
    }
    if (!_isNonEmptyString(m.devKey) || !ID_PATTERN.test(m.devKey)) {
      _push(errors, MANIFEST_ERROR.DEV_KEY_INVALID, `${path}.devKey`, `devKey 非法:${m.devKey}`);
    }
    if (!_isNonEmptyString(m.revision) || !REVISION_PATTERN.test(m.revision)) {
      _push(errors, MANIFEST_ERROR.REVISION_INVALID, `${path}.revision`, `revision 必须是 x.y.z:${m.revision}`);
    }
    if (!_isNonEmptyString(m.checksum) || !CHECKSUM_PATTERN.test(m.checksum)) {
      _push(errors, MANIFEST_ERROR.CHECKSUM_FORMAT, `${path}.checksum`, 'checksum 必须形如 sha256:<64 位十六进制>');
    }
    if (!VALID_UNITS.includes(m.units)) {
      _push(errors, MANIFEST_ERROR.UNITS_INVALID, `${path}.units`, `units 必须是 m(实测 ${m.units})`);
    }
    if (!VALID_UP_AXIS.includes(m.upAxis)) {
      _push(errors, MANIFEST_ERROR.UP_AXIS_INVALID, `${path}.upAxis`, `upAxis 必须是 Y(实测 ${m.upAxis})`);
    }
    if (!VALID_ANCHORS.includes(m.anchor)) {
      _push(errors, MANIFEST_ERROR.ANCHOR_INVALID, `${path}.anchor`, `anchor 非法:${m.anchor}`);
    }
    _checkRootTransform(m.rootTransform, `${path}.rootTransform`, errors);

    const jointNames = _checkJoints(m.joints === undefined ? {} : m.joints, `${path}.joints`, errors);
    _checkLodEntries(m.lod, `${path}.lod`, errors);
    _checkLodJointConsistency(m.lod, jointNames, `${path}.lod`, errors);

    if (m.pickProxy !== undefined && !_isNonEmptyString(m.pickProxy)) {
      _push(errors, MANIFEST_ERROR.PICK_PROXY_INVALID, `${path}.pickProxy`, 'pickProxy 必须是非空字符串');
    }
    if (m.layers !== undefined && (!Array.isArray(m.layers) || !m.layers.every(_isNonEmptyString))) {
      _push(errors, MANIFEST_ERROR.LAYERS_INVALID, `${path}.layers`, 'layers 必须是字符串数组');
    }
    _checkMaterials(m.materials, `${path}.materials`, errors);
    if (m.fallback !== undefined && !VALID_FALLBACKS.includes(m.fallback)) {
      _push(errors, MANIFEST_ERROR.FALLBACK_INVALID, `${path}.fallback`, `fallback 非法:${m.fallback}`);
    }
  });

  _checkUniqueness(list, errors);
  return { ok: errors.length === 0, errors, manifests: list };
}

/**
 * 规范化并创建 AssetManifest:补默认值 → 校验 → 失败抛错(错误挂 errors)。
 * @throws {Error} 校验不通过时抛出,error.code = 'ASSET_MANIFEST_INVALID'
 */
export function createAssetManifest(input = {}) {
  if (!_isPlainObject(input)) {
    throw new TypeError('createAssetManifest: 入参必须是对象');
  }
  const normalized = {
    schemaVersion: input.schemaVersion === undefined ? ASSET_MANIFEST_SCHEMA_VERSION : input.schemaVersion,
    assetId: input.assetId,
    devKey: input.devKey,
    revision: input.revision === undefined ? '1.0.0' : input.revision,
    checksum: input.checksum,
    units: input.units === undefined ? 'm' : input.units,
    upAxis: input.upAxis === undefined ? 'Y' : input.upAxis,
    anchor: input.anchor === undefined ? 'ground_center' : input.anchor,
    rootTransform: {
      translation: Array.isArray(input.rootTransform && input.rootTransform.translation)
        ? [...input.rootTransform.translation]
        : [0, 0, 0],
      rotation: Array.isArray(input.rootTransform && input.rootTransform.rotation)
        ? [...input.rootTransform.rotation]
        : [0, 0, 0, 1],
      scale: Array.isArray(input.rootTransform && input.rootTransform.scale)
        ? [...input.rootTransform.scale]
        : [1, 1, 1],
    },
    // LOD 按 0→2 排序,便于下游按序遍历
    lod: Array.isArray(input.lod)
      ? input.lod.map((e) => (_isPlainObject(e) ? { ...e } : e))
          .sort((a, b) => {
            const la = _isPlainObject(a) ? a.level : 99;
            const lb = _isPlainObject(b) ? b.level : 99;
            return la - lb;
          })
      : [],
    joints: {},
    pickProxy: input.pickProxy,
    layers: Array.isArray(input.layers) ? [...input.layers] : [],
    materials: {
      immutable: Array.isArray(input.materials && input.materials.immutable)
        ? [...input.materials.immutable]
        : [],
      mutable: Array.isArray(input.materials && input.materials.mutable)
        ? [...input.materials.mutable]
        : [],
    },
    fallback: input.fallback === undefined ? 'procedural' : input.fallback,
  };

  // joints 深拷贝,避免外部对象被后续修改污染缓存键
  if (_isPlainObject(input.joints)) {
    for (const [name, def] of Object.entries(input.joints)) {
      normalized.joints[name] = _isPlainObject(def) ? { ...def } : def;
    }
  }
  if (normalized.pickProxy === undefined) delete normalized.pickProxy;

  const result = validateAssetManifest(normalized);
  if (!result.ok) {
    const err = new Error(`AssetManifest 校验失败(${result.errors.length} 项):` +
      result.errors.map((e) => `${e.code}@${e.path}`).join(', '));
    err.code = 'ASSET_MANIFEST_INVALID';
    err.errors = result.errors;
    throw err;
  }
  return normalized;
}

// 取某档 LOD 条目,不存在返回 null
export function findLod(manifest, level) {
  if (!_isPlainObject(manifest) || !Array.isArray(manifest.lod)) return null;
  return manifest.lod.find((e) => _isPlainObject(e) && e.level === level) || null;
}

function _clampHysteresis(value) {
  if (!_isFiniteNumber(value)) return DEFAULT_LOD_THRESHOLDS.hysteresis;
  if (value < 0) return 0;
  if (value > 0.5) return 0.5;
  return value;
}

// 无状态原始选级:屏幕高度 >35% 或 近距 → LOD0;12%~35% → LOD1;<12% → LOD2
function _rawLevel(screenHeight, distanceM, t) {
  if (distanceM < t.nearDistanceM) return 0;
  if (screenHeight > t.lod0Screen) return 0;
  if (screenHeight >= t.lod1Screen) return 1;
  return 2;
}

// 升档(变精细)需要越过比阈值更严的边界,防止在阈值附近抖动
function _crossesFinerBoundary(screenHeight, distanceM, target, t, h) {
  if (target === 0) {
    return distanceM < t.nearDistanceM * (1 - h) || screenHeight > t.lod0Screen * (1 + h);
  }
  if (target === 1) return screenHeight > t.lod1Screen * (1 + h);
  return true;
}

// 降档(变粗糙)需要越过更宽松的边界
function _crossesCoarserBoundary(screenHeight, distanceM, target, t, h) {
  if (target === 1) {
    const awayFromNear = distanceM > t.nearDistanceM * (1 + h);
    return awayFromNear && screenHeight <= t.lod0Screen * (1 - h);
  }
  if (target === 2) return screenHeight <= t.lod1Screen * (1 - h);
  return true;
}

/**
 * 按屏幕投影高度 + 距离选 LOD,带滞回、最小驻留与预取提示(DT-207 的纯逻辑基础)。
 * @param {object} input
 * @param {number} input.screenHeight 投影屏幕高度占比,0~1
 * @param {number} [input.distanceM] 相机到设备距离(米)
 * @param {number|null} [input.currentLevel] 当前档位;传 null 表示初次选级
 * @param {number} [input.dwellMs] 当前档位已驻留毫秒
 * @param {object} [input.thresholds] 阈值覆盖
 * @returns {{ level:number, previousLevel:number|null, changed:boolean, reason:string,
 *            prefetchLevels:number[], screenHeight:number, distanceM:number }}
 */
export function selectLodByScreen(input = {}) {
  if (!_isPlainObject(input)) throw new TypeError('selectLodByScreen: 入参必须是对象');
  const screenHeight = input.screenHeight;
  if (!_isFiniteNumber(screenHeight) || screenHeight < 0) {
    throw new TypeError('selectLodByScreen: screenHeight 必须是 >=0 的有限数');
  }
  const t = { ...DEFAULT_LOD_THRESHOLDS, ...(input.thresholds || {}) };
  const h = _clampHysteresis(t.hysteresis);
  const distanceM = _isFiniteNumber(input.distanceM)
    ? Math.max(0, input.distanceM)
    : (_isFiniteNumber(input.distance) ? Math.max(0, input.distance) : Infinity);
  const currentLevel = LOD_LEVELS.includes(input.currentLevel) ? input.currentLevel : null;
  const dwellMs = _isFiniteNumber(input.dwellMs) ? Math.max(0, input.dwellMs) : Infinity;

  const raw = _rawLevel(screenHeight, distanceM, t);
  let level = raw;
  let reason = currentLevel === null ? 'initial' : (raw === currentLevel ? 'stable' : 'switch');

  if (currentLevel !== null && raw !== currentLevel) {
    if (dwellMs < t.minDwellMs) {
      // 最小驻留未到,不切档(避免快速往返反复加载)
      level = currentLevel;
      reason = 'dwell';
    } else if (raw < currentLevel) {
      level = _crossesFinerBoundary(screenHeight, distanceM, raw, t, h) ? raw : currentLevel;
      reason = level === currentLevel ? 'hysteresis' : 'switch';
    } else {
      // 逐级降档:先算最粗可接受档,再确认越过每一级边界
      let target = currentLevel + 1;
      while (target < raw && target <= 2) {
        if (!_crossesCoarserBoundary(screenHeight, distanceM, target, t, h)) break;
        target += 1;
      }
      level = _crossesCoarserBoundary(screenHeight, distanceM, target, t, h) ? target : currentLevel;
      reason = level === currentLevel ? 'hysteresis' : 'switch';
    }
  }

  // 预取:距离/屏幕高度到达阈值 /1.5 时提前加载更精细档
  const prefetchLevels = [];
  const pf = _isFiniteNumber(t.prefetchFactor) && t.prefetchFactor > 0 ? t.prefetchFactor : 1.5;
  if (level > 0 && (distanceM < t.nearDistanceM * pf || screenHeight >= t.lod0Screen / pf)) {
    prefetchLevels.push(0);
  }
  if (level > 1 && screenHeight >= t.lod1Screen / pf) {
    prefetchLevels.push(1);
  }

  return {
    level,
    previousLevel: currentLevel,
    changed: currentLevel !== null && level !== currentLevel,
    reason,
    prefetchLevels,
    screenHeight,
    distanceM,
  };
}
