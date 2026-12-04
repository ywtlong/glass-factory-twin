// AssetManager:glTF 资产加载/缓存/取消/释放/回退的纯逻辑核心(DT-202)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 6/13/14 章
// 关键设计:
//   · 依赖注入 loader,本模块不 import GLTFLoader / three,可在 Node 内用 fake loader 测试
//   · 同 key 并发请求去重:返回同一个 Promise,loader 只被调用一次
//   · 加载失败静默回退(回退语义 = 程序化 fallback),Promise 永不 reject
//   · LRU 释放:按最近使用顺序淘汰,淘汰时调用 dispose,防止显存泄漏
//   · 取消过期请求:AbortController + 迟到结果丢弃,避免竞态覆盖新数据
import { findLod } from './asset-manifest.js';

// 默认资产驻留预算:对齐性能预算"资产驻留 ≤120MB(高)/≤80MB(中)"
export const DEFAULT_MAX_BYTES = 80 * 1024 * 1024;

// 运行时错误码,与 05 文档错误码表对齐
export const ASSET_ERROR = Object.freeze({
  ASSET_UNKNOWN: 'ASSET_UNKNOWN',
  ASSET_LOD_MISSING: 'ASSET_LOD_MISSING',
  ASSET_LOAD_FAILED: 'ASSET_LOAD_FAILED',
  ASSET_CHECKSUM_MISMATCH: 'ASSET_CHECKSUM_MISMATCH',
  ASSET_CANCELLED: 'ASSET_CANCELLED',
  ASSET_FALLBACK: 'ASSET_FALLBACK',
});

// 缓存键:assetId + LOD 档位,同一资产不同档位独立缓存
export function assetCacheKey(assetId, level) {
  return `${assetId}:lod${level}`;
}

function _isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// manifest 入参宽容化:支持数组、{ assets: [...] }、Map、以 assetId 为键的普通对象
function _normalizeRegistry(manifest) {
  const out = new Map();
  const put = (m) => {
    if (_isPlainObject(m) && typeof m.assetId === 'string') out.set(m.assetId, m);
  };
  if (Array.isArray(manifest)) {
    manifest.forEach(put);
  } else if (manifest instanceof Map) {
    manifest.forEach((v, k) => {
      if (_isPlainObject(v)) {
        if (typeof v.assetId !== 'string') out.set(k, { ...v, assetId: k });
        else put(v);
      }
    });
  } else if (_isPlainObject(manifest)) {
    if (Array.isArray(manifest.assets)) manifest.assets.forEach(put);
    else if (typeof manifest.assetId === 'string') put(manifest);
    else Object.entries(manifest).forEach(([k, v]) => {
      if (_isPlainObject(v)) out.set(k, typeof v.assetId === 'string' ? v : { ...v, assetId: k });
    });
  }
  return out;
}

// 兼容两种 loader 返回:显式包装 { value, byteLength, dispose, checksum } 或裸对象
function _unwrap(raw) {
  if (_isPlainObject(raw) && Object.prototype.hasOwnProperty.call(raw, 'value')) {
    return {
      value: raw.value,
      byteLength: Number.isFinite(raw.byteLength) ? raw.byteLength : 0,
      checksum: typeof raw.checksum === 'string' ? raw.checksum : null,
      dispose: typeof raw.dispose === 'function' ? raw.dispose.bind(raw) : null,
    };
  }
  return {
    value: raw,
    byteLength: _isPlainObject(raw) && Number.isFinite(raw.byteLength) ? raw.byteLength : 0,
    checksum: _isPlainObject(raw) && typeof raw.checksum === 'string' ? raw.checksum : null,
    dispose: _isPlainObject(raw) && typeof raw.dispose === 'function' ? raw.dispose.bind(raw) : null,
  };
}

function _safeDispose(entry) {
  try {
    if (entry && typeof entry.dispose === 'function') entry.dispose();
    else if (entry && entry.value && typeof entry.value.dispose === 'function') entry.value.dispose();
  } catch {
    // 释放失败不阻断后续流程(资产已判定失效)
  }
}

/**
 * 创建资产管理器。
 * @param {object} options
 * @param {{ load: Function }} options.loader 加载器,签名 load(url, ctx) => Promise
 * @param {object|Array|Map} options.manifest manifest 或 manifest 集合
 * @param {number} [options.maxBytes] 驻留预算,超预算按 LRU 淘汰
 * @param {() => number} [options.now] 时钟注入(默认 Date.now)
 * @param {(event: object) => void} [options.onEvent] 事件回调(load/fallback/evict/cancel/release)
 */
export function createAssetManager({ loader, manifest, maxBytes = DEFAULT_MAX_BYTES, now = () => Date.now(), onEvent } = {}) {
  if (!loader || typeof loader.load !== 'function') {
    throw new TypeError('createAssetManager: loader 必须提供 load(url, ctx) 方法');
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw new TypeError('createAssetManager: maxBytes 必须是正数');
  }
  if (typeof now !== 'function') {
    throw new TypeError('createAssetManager: now 必须是函数');
  }
  const registry = _normalizeRegistry(manifest);
  if (registry.size === 0) {
    throw new TypeError('createAssetManager: manifest 不能为空');
  }

  // cache: key -> { key, assetId, level, url, value, byteLength, dispose, checksum, loadedAt }
  // Map 插入顺序即 LRU 顺序(命中时 delete + set 移到尾部)
  const cache = new Map();
  // pending: key -> { promise, controller, request }
  const pending = new Map();
  let cachedBytes = 0;
  const counters = {
    hits: 0,
    misses: 0,
    dedupes: 0,
    fallbacks: 0,
    cancels: 0,
    releases: 0,
    evictions: 0,
  };

  function emit(type, payload) {
    if (typeof onEvent !== 'function') return;
    try {
      onEvent({ type, at: now(), ...payload });
    } catch {
      // 事件回调异常不能影响资产主流程
    }
  }

  function touch(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    cache.delete(key);
    cache.set(key, entry);
    return entry;
  }

  function evictIfNeeded(protectedKey) {
    while (cachedBytes > maxBytes) {
      let victimKey = null;
      for (const key of cache.keys()) {
        if (key !== protectedKey) {
          victimKey = key;
          break;
        }
      }
      if (victimKey === null) break; // 只剩当前条目,无法再淘汰
      const victim = cache.get(victimKey);
      cache.delete(victimKey);
      cachedBytes -= victim.byteLength || 0;
      counters.evictions++;
      _safeDispose(victim);
      emit('evict', { key: victimKey, assetId: victim.assetId, level: victim.level, cachedBytes });
    }
  }

  function okResult(entry, fromCache) {
    return {
      key: entry.key,
      assetId: entry.assetId,
      level: entry.level,
      url: entry.url,
      value: entry.value,
      byteLength: entry.byteLength,
      fromCache,
      fallback: false,
    };
  }

  function fallbackResult(assetId, level, url, code, error, extra) {
    return {
      key: assetCacheKey(assetId, level),
      assetId,
      level,
      url: url || null,
      value: null,
      byteLength: 0,
      fromCache: false,
      fallback: true,
      code,
      error: error || null,
      ...(extra || {}),
    };
  }

  function findByAsset(assetId) {
    const out = [];
    for (const [key, entry] of cache) {
      if (entry.assetId === assetId) out.push(key);
    }
    return out;
  }

  // 实际发起一次加载请求(内部)
  function startRequest(assetId, level, manifestEntry, lodEntry) {
    const key = assetCacheKey(assetId, level);
    const url = lodEntry.url;
    const expectedChecksum = typeof lodEntry.checksum === 'string' ? lodEntry.checksum : null;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const request = { key, assetId, level, cancelled: false };

    counters.misses++;

    const promise = (async () => {
      try {
        const raw = await Promise.resolve(loader.load(url, {
          assetId,
          level,
          url,
          manifest: manifestEntry,
          lod: lodEntry,
          signal: controller ? controller.signal : undefined,
        }));
        // 迟到结果:请求已被取消,丢弃并释放
        if (request.cancelled) {
          const late = _unwrap(raw);
          _safeDispose(late);
          return fallbackResult(assetId, level, url, ASSET_ERROR.ASSET_CANCELLED, null, { cancelled: true });
        }
        const loaded = _unwrap(raw);
        // 内容哈希校验:manifest 声明了 checksum 且 loader 回报了 checksum 时必须一致
        if (expectedChecksum && loaded.checksum && loaded.checksum !== expectedChecksum) {
          const err = new Error(`资产内容哈希不匹配:${url}`);
          err.code = ASSET_ERROR.ASSET_CHECKSUM_MISMATCH;
          err.expected = expectedChecksum;
          err.actual = loaded.checksum;
          _safeDispose(loaded);
          throw err;
        }
        const entry = {
          key,
          assetId,
          level,
          url,
          value: loaded.value,
          byteLength: loaded.byteLength,
          dispose: loaded.dispose,
          checksum: loaded.checksum,
          loadedAt: now(),
        };
        // 入库(可能覆盖同 key 的旧条目:先释放旧的)
        const previous = cache.get(key);
        if (previous) {
          cache.delete(key);
          cachedBytes -= previous.byteLength || 0;
          _safeDispose(previous);
        }
        cache.set(key, entry);
        cachedBytes += entry.byteLength || 0;
        evictIfNeeded(key);
        emit('load', { key, assetId, level, byteLength: entry.byteLength, cachedBytes });
        return okResult(entry, false);
      } catch (err) {
        // 静默回退:不抛出,由调用方继续用程序化 fallback 渲染
        const code = (err && err.code) || ASSET_ERROR.ASSET_LOAD_FAILED;
        counters.fallbacks++;
        emit('fallback', { key, assetId, level, code, message: err && err.message });
        return fallbackResult(assetId, level, url, code, err);
      } finally {
        // 只清理自己这一条,避免误删同 key 的新请求
        const current = pending.get(key);
        if (current && current.request === request) pending.delete(key);
      }
    })();

    pending.set(key, { promise, controller, request });
    return promise;
  }

  /**
   * 加载某资产某档 LOD。失败时 resolve 回退结果,永不 reject。
   * 同 key 并发调用返回同一个 Promise(去重)。
   */
  function load(assetId, level) {
    if (!Number.isInteger(level) || level < 0 || level > 2) {
      return Promise.resolve(fallbackResult(assetId, level, null, ASSET_ERROR.ASSET_LOD_MISSING, null));
    }
    const manifestEntry = registry.get(assetId);
    if (!manifestEntry) {
      return Promise.resolve(fallbackResult(assetId, level, null, ASSET_ERROR.ASSET_UNKNOWN, null));
    }
    const lodEntry = findLod(manifestEntry, level);
    if (!lodEntry) {
      return Promise.resolve(fallbackResult(assetId, level, null, ASSET_ERROR.ASSET_LOD_MISSING, null));
    }

    const key = assetCacheKey(assetId, level);
    const cached = touch(key);
    if (cached) {
      counters.hits++;
      return Promise.resolve(okResult(cached, true));
    }
    const inflight = pending.get(key);
    if (inflight && !inflight.request.cancelled) {
      counters.dedupes++;
      return inflight.promise; // 同一 Promise 对象,天然去重
    }
    return startRequest(assetId, level, manifestEntry, lodEntry);
  }

  // 预取:语义等同 load,但语义上不等待结果(调用方可忽略返回值)
  function prefetch(assetId, level) {
    return load(assetId, level);
  }

  /**
   * 取消请求。level 省略时取消该资产所有档位。
   * 已完成的缓存条目不会被取消影响(用 release 释放)。
   */
  function cancel(assetId, level) {
    const keys = Number.isInteger(level)
      ? [assetCacheKey(assetId, level)]
      : [...pending.keys()].filter((k) => k.startsWith(`${assetId}:lod`));
    let cancelled = 0;
    for (const key of keys) {
      const inflight = pending.get(key);
      if (!inflight) continue;
      inflight.request.cancelled = true;
      inflight.controller && inflight.controller.abort();
      pending.delete(key);
      cancelled++;
      counters.cancels++;
      emit('cancel', { key, assetId, level: inflight.request.level });
    }
    return cancelled;
  }

  /**
   * 释放缓存。level 省略时释放该资产所有档位。
   * @returns {number} 实际释放的条目数
   */
  function release(assetId, level) {
    const keys = Number.isInteger(level)
      ? [assetCacheKey(assetId, level)]
      : findByAsset(assetId);
    let released = 0;
    for (const key of keys) {
      const entry = cache.get(key);
      if (!entry) continue;
      cache.delete(key);
      cachedBytes -= entry.byteLength || 0;
      _safeDispose(entry);
      released++;
      counters.releases++;
      emit('release', { key, assetId: entry.assetId, level: entry.level, cachedBytes });
    }
    if (cachedBytes < 0) cachedBytes = 0;
    return released;
  }

  function getCachedBytes() {
    return cachedBytes;
  }

  function has(assetId, level) {
    return cache.has(assetCacheKey(assetId, level));
  }

  // 同步取已缓存条目(供 LOD 控制器切档时判断是否已就绪)
  function peek(assetId, level) {
    const entry = touch(assetCacheKey(assetId, level));
    return entry ? okResult(entry, true) : null;
  }

  function stats() {
    return {
      entries: cache.size,
      pending: pending.size,
      cachedBytes,
      maxBytes,
      hits: counters.hits,
      misses: counters.misses,
      dedupes: counters.dedupes,
      fallbacks: counters.fallbacks,
      cancels: counters.cancels,
      releases: counters.releases,
      evictions: counters.evictions,
      keys: [...cache.keys()],
    };
  }

  function getManifest(assetId) {
    return registry.get(assetId) || null;
  }

  return {
    load,
    prefetch,
    cancel,
    release,
    getCachedBytes,
    stats,
    has,
    peek,
    getManifest,
  };
}
