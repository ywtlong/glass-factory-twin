// 拾取射线适配器与候选缓存（DT-206 运行时薄层，2026-12-07）
// ---------------------------------------------------------------------------
// 为什么需要这一层：`pick-bvh.js` 是纯逻辑（零 THREE），它只认「raycaster 有
//   intersectObjects」和「ray 有 origin/direction」。产品侧的 `THREE.Raycaster#ray`
//   是 `THREE.Ray`，字段名恰好一致，但 `intersectObjects` 会**改写** `this.ray` 之外
//   什么都不做 —— 真正的问题在别处：产品在点击/悬停里都用 `setFromCamera(ndc, camera)`，
//   而 `pick-bvh` 的粗筛需要**世界空间射线**。本来可以直接传 `raycaster.ray`，
//   但为了让"射线来源"成为可断言的事实（探针要能证明粗筛用的就是产品那根射线），
//   这里显式提供一个适配器：把 `intersectObjects` 转发到真实 Raycaster，
//   并把 `ray` 暴露为 getter（永远读**当次**的射线，不会读到一个过期快照）。
//
// 候选缓存：`collectPickCandidates(scene.children)` 要遍历 6,600+ 个对象，
//   每帧做一次反而亏（悬停最密 5.5 次/秒，每次遍历 6,600 节点 ≈ 0.6ms）。
//   所以按「N 帧内复用 + 显式失效」两重口径缓存：
//     · `PICK_CACHE_FRAMES`（默认 8 帧）内复用，跨帧后重收；
//     · `invalidatePickCandidates()` 供场景结构变化时立即失效。
//   已知取舍（如实写）：显隐变化若**不发生结构变化**，最坏要等 8 帧才反映到候选集 ——
//   这段期内拾取会多给几个"刚被隐藏"的对象进精确阶段，精确阶段的二次可见性判定
//   （`pickWithBvh` 里的 `isVisibleDeep`）会把它们剔掉 ⇒ 正确性不受影响，只多一点代价。

export const PICK_RUNTIME_SPEC = Object.freeze({
  cacheFrames: 8, // 候选集复用的最大帧龄（跨帧后重收）
});

/**
 * 把 THREE.Raycaster 包装成本模块需要的形状。
 * @param {object} raycaster 真实的 THREE.Raycaster
 * @returns {{intersectObjects:Function, ray:object}} 适配器
 */
export function createRaycasterAdapter(raycaster) {
  if (!raycaster || typeof raycaster.intersectObjects !== 'function') {
    throw new TypeError('createRaycasterAdapter: 需要 THREE.Raycaster 实例');
  }
  return {
    intersectObjects(targets, recursive) {
      return raycaster.intersectObjects(targets, recursive);
    },
    // 每次都读当次射线（不是创建时的快照）—— 否则粗筛会拿旧射线筛新帧
    get ray() { return raycaster.ray; },
  };
}

// 候选缓存（模块级单例：一个场景一份，够用且省一次闭包）
const _cache = {
  list: null,
  bornAt: 0,
  frame: 0,
  collections: 0,
  hits: 0,
};

/**
 * 取候选集（带帧龄缓存）。
 * @param {()=>Array} collect 真正收集候选的函数（产品里是 `() => collectPickCandidates(scene.children)`）
 * @param {object} [spec] 覆盖 PICK_RUNTIME_SPEC
 * @returns {Array}
 */
export function pickCandidatesCached(collect, spec) {
  if (typeof collect !== 'function') throw new TypeError('pickCandidatesCached: collect 必须是函数');
  const s = { ...PICK_RUNTIME_SPEC, ...(spec || {}) };
  _cache.frame += 1;
  if (_cache.list && _cache.frame - _cache.bornAt <= s.cacheFrames) {
    _cache.hits += 1;
    return _cache.list;
  }
  _cache.list = collect();
  _cache.bornAt = _cache.frame;
  _cache.collections += 1;
  return _cache.list;
}

/** 立刻失效候选缓存（场景结构变化后调用）。 */
export function invalidatePickCandidates() {
  _cache.list = null;
  _cache.bornAt = 0;
  return true;
}

/** 缓存统计（探针用：证明缓存真的在复用，不是每次都重收）。 */
export function pickCacheStats() {
  return { ..._cache, size: _cache.list ? _cache.list.length : 0 };
}
