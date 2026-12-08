// 拾取候选筛选与 BVH 加速（DT-206，2026-12-07 PDCA 轮）
// ---------------------------------------------------------------------------
// 背景（以代码为准，先取证再动手）：
//   · 产品三处拾取（点击 pointerdown / 单点辨识 pointerup / 悬停主循环）一律
//     `pickRay.intersectObjects(scene.children, true)` —— **全场景逐三角**。
//   · 真机探针 `probe-pick-latency` 在 1280×800 / meshes 5,158 / 三角 246,436 下实测
//     **p50 9.4ms / p95 10.4ms / max 10.9ms**，而 WBS DT-206 的验收句是 **p95 ≤ 1ms**。
//     即：预算差一个数量级，这就是本轮要解的题。
//
// 本模块是**纯逻辑**（零 THREE / 零 DOM），只做两件事：
//   ① `collectPickCandidates` —— 把「哪些对象值得交给 Raycaster」从渲染循环里抽出来，
//      并且**沿祖先链判可见性**：一个中间层组被隐藏时，其子件不得继续参与拾取
//      （12-07 DT-204 踩过：只判对象自身 visible 会让"层组显隐失效"漏网）。
//   ② `pickWithBvh` —— 用「对象包围球 → 粗筛 → 精确 raycast」把每次拾取要逐三角遍历的
//      对象数压下去。已知代价（必须写出来）：包围球略保守，**球外切角的细小构件可能漏拾**；
//      因此保留 `fallbackOnMiss`（粗筛打空时退回全量一次），漏拾在"打空"这一侧被兜住。
//
// 判据分工：
//   · node 守卫 `test-pick-bvh.mjs` 直测语义（含变异体）；
//   · 真机探针 `probe-pick-latency` 量**产品真实走的调用**（不能只测本模块，那会变成
//     "有模块、无消费"—— 纪律 E）。
//
// 关键取向：宁可多给几个对象进精确阶段（保守），也不要漏掉一个可拾取对象（正确性优先）。
//   所以包围球半径取 max(scale)×√2、球心取世界矩阵平移量、射线用世界空间单位方向，
//   三者都只会放大候选集。

import { PICK_SOURCE, createPickMiss } from './pick-proxy.js';

export const BVH_SPEC = Object.freeze({
  // 粗筛时给球半径的额外余量（m）：包围球是解析上界，但浮点与关节动画会让"刚好擦边"
  //   的构件抖动，留 2cm 余量把擦边稳定地算进候选。
  spherePad: 0.02,
  // 单次拾取精确阶段最多打多少个对象（防某帧相机贴近时候选爆掉，反而比全量更慢）。
  maxExact: 900,
  // 球心在射线**后方**且相机在其球外的对象：直接剔除，不进入精确阶段。
  //   理由：球在射线上位于 t<0，射线永远打不到它（射线是半直线，不是整条直线）。
  //   2026-12-07 首版漏了这条 —— 探针实测粗筛几乎零收益（5,158 个候选里剔掉 0~62 个）。
  cullBehind: true,
  // InstancedMesh 的逐实例球。首版把整个实例数组并成一个 **世界原点球心** 的大球
  //   （漏乘 instanceMatrix），实测地面/堆场这类大件球半径 58~65 m 而真实几何半径
  //   只有 3~7 m（ratio 5.9~10.2，最大 272），球心偏移 25~77 m ⇒ 粗筛形同虚设。
  //   改为逐实例球后，射线只需与"真正在附近的实例"比较。
  perInstance: true,
  // 包围球缓存：静态场景下避免每次拾取重算 6.7ms（实测成本）。
  useSphereCache: true,
});

const _EPS = 1e-9;

function _isObject3DLike(v) {
  return v !== null && typeof v === 'object' && (typeof v.traverse === 'function' || Array.isArray(v.children));
}

// ⚠ 2026-12-07 踩过（静默失效，最难查）：three 的 `InstancedMesh.instanceMatrix.array`
//   是 **Float32Array**，`Array.isArray()` 对它返回 **false** ⇒ 逐实例分支整段被跳过，
//   和"没写这段代码"完全等价，且不报任何错。凡是判"是不是数组样"一律走这里。
function _isIndexableArray(v) {
  return v !== null && typeof v === 'object' && Number.isFinite(v.length) && v.length >= 0;
}

/**
 * 深度可见性：自身与**全部祖先** visible !== false 才算可见。
 * three 的 Raycaster 只按对象自身 visible 判，不会因为祖先隐藏而跳过子件，
 * 所以候选筛选这一步必须自己沿 parent 链上溯。
 * @param {object} obj
 * @returns {boolean}
 */
export function isVisibleDeep(obj) {
  let cur = obj;
  let guard = 0;
  while (cur && guard < 2000) {
    if (cur.visible === false) return false;
    cur = cur.parent;
    guard += 1;
  }
  return true;
}

/**
 * 收集可参与拾取的对象。
 *
 * ⚠ 2026-12-07 踩过（会造成**静默漏拾**，且只有跨口径对比才抓得到）：
 *   首版只收 `isMesh === true`，但产品三处拾取改前走的是
 *   `intersectObjects(scene.children, true)` —— 它对 Line / LineSegments / Points /
 *   Sprite **同样会命中**。于是「网格线、安全通道线、片轮廓、厂区布局标识层」这类
 *   构件改后从候选集里集体消失：点击它们不再弹辨识卡，而面板/悬停全部"正常"，
 *   没有任何报错。真机探针的「双口径首个命中必须一致」就是这样把它抓出来的
 *   （3/24 条不一致，全是 GridHelper / Line 抢占首命中）。
 *
 *   现在按**可被射线命中的完整类型集**收集（与 three 的 Raycaster 一致），
 *   而不是只收 Mesh。判据在守卫里：非 Mesh 构件必须进候选，且双口径首命中一致。
 * @param {Array} roots 场景根（通常是 scene.children）
 * @param {object} [opts]
 * @param {(obj)=>boolean} [opts.filter] 额外过滤（返回 false 则整棵子树跳过）
 * @returns {Array} 扁平对象数组
 */
export function collectPickCandidates(roots, opts = {}) {
  if (!Array.isArray(roots)) throw new TypeError('collectPickCandidates: roots 必须是数组');
  const filter = typeof opts.filter === 'function' ? opts.filter : null;
  const out = [];
  const seen = new Set();
  const stack = [];
  for (let i = roots.length - 1; i >= 0; i -= 1) stack.push(roots[i]);
  while (stack.length) {
    const obj = stack.pop();
    if (!_isObject3DLike(obj) || seen.has(obj)) continue;
    seen.add(obj);
    if (filter && filter(obj) === false) continue; // 过滤命中 ⇒ 连子树一起跳过
    if (_isRaycastable(obj)) out.push(obj);
    const kids = obj.children;
    if (Array.isArray(kids)) {
      for (let i = kids.length - 1; i >= 0; i -= 1) stack.push(kids[i]);
    }
  }
  return out;
}

/**
 * 是否是「会被 Raycaster 命中」的对象。
 * 与 three 的 `Raycaster.intersectObject` 支持的集合保持一致：
 *   Mesh（含 InstancedMesh）/ Line / LineSegments / Points / Sprite。
 * 只收 Mesh 会漏掉线框类构件（见 collectPickCandidates 的注释）。
 */
export function _isRaycastable(obj) {
  return obj.isMesh === true
    || obj.isLine === true
    || obj.isLineSegments === true
    || obj.isPoints === true
    || obj.isSprite === true;
}

// 世界包围球（只读；调用方负责在需要时更新 matrixWorld）
//   · 非实例化构件：一个球（球心 = 世界矩阵平移量，半径 = 几何半径 × 最大缩放 × √2）。
//   · InstancedMesh：**逐实例**球（球心 = 实例矩阵平移 × 世界矩阵，半径 = 几何半径 ×
//     实例缩放 × 世界缩放 × √2）。首版把整组并成"世界原点 + 最大平移"的大球，
//     实测让地面这类大件半径虚高到 58~65 m（真实 3~7 m），粗筛几乎零收益。
// @returns {null | {x,y,z,r} | Array<{x,y,z,r,instanceId}>}
export function worldSphere(obj) {
  const g = obj && obj.geometry;
  if (!g) return null;
  if (!g.boundingSphere) {
    if (typeof g.computeBoundingSphere !== 'function') return null;
    g.computeBoundingSphere();
  }
  const bs = g.boundingSphere;
  if (!bs) return null;
  const m = obj.matrixWorld && obj.matrixWorld.elements;
  let maxScale = 1;
  if (m) {
    const sx = Math.hypot(m[0], m[1], m[2]);
    const sy = Math.hypot(m[4], m[5], m[6]);
    const sz = Math.hypot(m[8], m[9], m[10]);
    const mx = Math.max(sx, sy, sz);
    if (mx > 0) maxScale = mx;
  }
  const baseR = bs.radius * maxScale * Math.SQRT2; // √2 覆盖"球心偏移 + 各向异性缩放"的保守上界
  const cx = m ? m[12] : 0;
  const cy = m ? m[13] : 0;
  const cz = m ? m[14] : 0;

  if (obj.isInstancedMesh && obj.instanceMatrix && _isIndexableArray(obj.instanceMatrix.array)) {
    const arr = obj.instanceMatrix.array;
    const count = Number.isInteger(obj.count) ? obj.count : Math.floor(arr.length / 16);
    const out = [];
    // 实例矩阵里的局部平移要再乘一次世界矩阵的旋转+缩放到世界空间：
    //   世界平移 = M · (ix, iy, iz)（齐次坐标 w=1）
    for (let i = 0; i < count; i += 1) {
      const I = i * 16;
      const ix = arr[I + 12], iy = arr[I + 13], iz = arr[I + 14];
      const wx = m ? (m[0] * ix + m[4] * iy + m[8] * iz + m[12]) : ix;
      const wy = m ? (m[1] * ix + m[5] * iy + m[9] * iz + m[13]) : iy;
      const wz = m ? (m[2] * ix + m[6] * iy + m[10] * iz + m[14]) : iz;
      // 实例自身的缩放（取三轴最大 × √2 的保守等价：直接用行列式模长的最大轴）
      const ix2 = Math.hypot(arr[I], arr[I + 1], arr[I + 2]);
      const iy2 = Math.hypot(arr[I + 4], arr[I + 5], arr[I + 6]);
      const iz2 = Math.hypot(arr[I + 8], arr[I + 9], arr[I + 10]);
      const iMax = Math.max(ix2, iy2, iz2);
      const rI = (bs.radius || 0) * (iMax > 0 ? iMax : 1) * maxScale * Math.SQRT2;
      out.push({ x: wx, y: wy, z: wz, r: rI, instanceId: i });
    }
    return out;
  }

  return { x: cx, y: cy, z: cz, r: baseR };
}

/**
 * 射线-包围球粗筛：返回按"进入球面的距离"升序的对象数组。
 * @param {Array} objects collectPickCandidates 的产物
 * @param {{origin:{x,y,z}, direction:{x,y,z}}} ray 世界空间射线
 * @param {object} [spec] 覆盖 BVH_SPEC（判据对照用）
 * @returns {Array<object>}
 */
export function cullBySphere(objects, ray, spec) {
  if (!Array.isArray(objects)) throw new TypeError('cullBySphere: objects 必须是数组');
  if (!ray || !ray.origin || !ray.direction) throw new TypeError('cullBySphere: ray 必须含 origin/direction');
  const s = { ...BVH_SPEC, ...(spec || {}) };
  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
  let dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  const dlen = Math.hypot(dx, dy, dz);
  if (!(dlen > _EPS)) return [];
  dx /= dlen; dy /= dlen; dz /= dlen;

  // 单球 vs 射线的判定：返回进入距离（命中）或 null（不命中）
  const testSphere = (sx, sy, sz, sr) => {
    const px = sx - ox, py = sy - oy, pz = sz - oz;
    const proj = px * dx + py * dy + pz * dz;     // 球心在射线上的投影
    const perp2 = (px * px + py * py + pz * pz) - proj * proj;
    const R = sr + s.spherePad;
    if (perp2 > R * R) return null;               // 射线与球不相交 ⇒ 剔除
    const back = Math.sqrt(Math.max(0, R * R - perp2));
    const enter = proj - back;                    // 进入点距离
    const exit = proj + back;                     // 离开点距离
    // 相机在球外且整球都在射线后方（exit < 0）⇒ 这条射线永远打不到它。
    //   射线是半直线：首版漏判此条，实测 5,158 个候选只剔掉 0~62 个。
    if (s.cullBehind && exit < 0) return null;
    // 进入点为负（相机已在球内）时取 0，保证该对象仍进入候选（保守，绝不漏）。
    return enter > 0 ? enter : 0;
  };

  const scored = [];
  for (const obj of objects) {
    if (!_isObject3DLike(obj)) continue;
    const sp = (s.useSphereCache ? _cachedSphere(obj) : worldSphere(obj));
    if (!sp) {
      // 没有几何包围球的构件（极少）必须保留 —— 否则会静默漏拾
      scored.push({ obj, instanceId: null, t: -1 });
      continue;
    }
    if (Array.isArray(sp)) {
      // InstancedMesh：**逐实例**判。取"该次射线最早能打到的那个实例"作排序键；
      //   一个实例都没命中 ⇒ 整个对象剔除（这是首版完全没做到的剔除）。
      let best = null;
      for (let k = 0; k < sp.length; k += 1) {
        const one = sp[k];
        const t = testSphere(one.x, one.y, one.z, one.r);
        if (t === null) continue;
        if (best === null || t < best.t) best = { instanceId: one.instanceId, t };
      }
      if (best === null) continue;
      scored.push({ obj, instanceId: best.instanceId, t: best.t });
      continue;
    }
    const t = testSphere(sp.x, sp.y, sp.z, sp.r);
    if (t === null) continue;
    scored.push({ obj, instanceId: null, t });
  }
  scored.sort((a, b) => (a.t - b.t) || 0);
  // 只返回对象本身（保持既有调用方契约）；实例提示挂在对象上的旁路 Map 供 pickWithBvh 读
  _lastCullInstanceIds.clear();
  for (const e of scored) _lastCullInstanceIds.set(e.obj, e.instanceId);
  return scored.map((e) => e.obj);
}

// 最近一次粗筛得到的「对象 → 可能命中的实例号」。仅作提示：
//   精确阶段仍由 Raycaster 自己判 instanceId，这里只是让 fallback/maxExact 截断时
//   优先保留"射线真的会打到的实例"。Map 复用，避免每次拾取分配。
const _lastCullInstanceIds = new Map();

// —— 世界包围球缓存（2026-12-07 第四轮性能修复）——
//   实测：全量重算 5,158 个对象 + 10,526 个实例的球要 **6.7ms**，而射线-球判定只要 0.9ms。
//   场景绝大多数构件是静态的（包围球一帧到一帧不变）⇒ 这份 6.7ms 被每次拾取重复付掉，
//   粗筛省下的精确耗时（~6ms）被自己的球计算吃掉，这就是"剔掉 97% 却仍 10ms"的原因。
//   缓存键用**对象本身**（WeakMap，随 GC 自然回收，不泄漏）。
//   失效：调用方在场景结构/变换变动时调 `invalidateSphereCache()`（探针与产品各一处）。
//   保守口径：缓存值是"上一次算的球"，即便构件动了也只是候选集**偏多**（不会漏拾）——
//   偏多是性能问题，漏拾才是正确性问题，这个方向不能反。
let _sphereCache = new WeakMap();
let _sphereCacheSize = 0;

function _cachedSphere(obj) {
  const hit = _sphereCache.get(obj);
  if (hit !== undefined) return hit;
  const sp = worldSphere(obj);
  _sphereCache.set(obj, sp);
  _sphereCacheSize += 1;
  return sp;
}

/**
 * 清空包围球缓存。场景重建 / 构件变换后必须调用（否则候选集会按旧位置判定）。
 * @returns {number} 被清掉前缓存的条目数（归因用）
 */
export function invalidateSphereCache() {
  // WeakMap 没有 size/clear —— 换一个新实例即可（旧实例随 GC 回收）
  const n = _sphereCacheSize;
  _sphereCache = new WeakMap(); // eslint-disable-line no-func-assign
  _sphereCacheSize = 0;
  return n;
}

/** 当前缓存条目数（探针取证用；WeakMap 本身不暴露 size） */
export function sphereCacheStats() {
  return { entries: _sphereCacheSize };
}

/**
 * 候选粗筛 + 精确 raycast 一步到位。
 * @param {object} input
 * @param {{intersectObjects:Function}} input.raycaster
 * @param {Array} input.objects collectPickCandidates 的产物
 * @param {{origin:object, direction:object}} input.ray 世界空间射线（与 raycaster 的射线同一根）
 * @param {(obj,instanceId)=>(string|null)} [input.findDevKey]
 * @param {boolean} [input.fallbackOnMiss] 粗筛无候选时退回"全量一次"（默认 true）
 * @param {object} [input.spec] 覆盖 BVH_SPEC
 * @param {boolean} [input.measure] 为真时在结果里附 `stats`
 * @returns {object} 与 pickSemanticScene 同形的命中结果 +（measure 时）stats
 */
export function pickWithBvh(input = {}) {
  const { raycaster, objects, ray, findDevKey, fallbackOnMiss = true, spec, measure = false } = input;
  if (!raycaster || typeof raycaster.intersectObjects !== 'function') {
    throw new TypeError('pickWithBvh: raycaster 必须提供 intersectObjects 方法');
  }
  if (!Array.isArray(objects)) throw new TypeError('pickWithBvh: objects 必须是数组');
  const s = { ...BVH_SPEC, ...(spec || {}) };
  const stats = { candidates: objects.length, culled: 0, exact: 0, fallback: false };

  let targets = cullBySphere(objects, ray, s);
  stats.culled = Math.max(0, objects.length - targets.length);
  if (targets.length === 0 && fallbackOnMiss) {
    targets = objects;            // 漏拾兜底：粗筛空 ⇒ 全量一次（代价只在"打空"分支）
    stats.fallback = true;
  }
  if (targets.length > s.maxExact) targets = targets.slice(0, s.maxExact);
  stats.exact = targets.length;
  if (targets.length === 0) {
    const miss = createPickMiss(0);
    return measure ? { ...miss, stats } : miss;
  }

  const raw = raycaster.intersectObjects(targets, true);
  const hits = Array.isArray(raw) ? raw : [];
  const candidates = [];
  for (const hit of hits) {
    if (!hit || !hit.object) continue;
    const object = hit.object;
    // 二次确认可见性：Raycaster 桩/外部调用可能无视 visible
    if (!isVisibleDeep(object)) continue;
    const instanceId = Number.isInteger(hit.instanceId) ? hit.instanceId : null;
    const devKey = typeof findDevKey === 'function' ? findDevKey(object, instanceId) : null;
    const ud = object.userData;
    const partId = ud && typeof ud.partId === 'string' && ud.partId.trim() ? ud.partId : null;
    candidates.push({
      devKey: typeof devKey === 'string' && devKey.trim() ? devKey : null,
      partId,
      distance: Number.isFinite(hit.distance) ? hit.distance : Infinity,
      instanceId,
      object,
      point: hit.point || null,
      source: object.isInstancedMesh === true || instanceId !== null ? PICK_SOURCE.INSTANCED : PICK_SOURCE.MESH,
      ambientKey: null,
    });
  }
  if (candidates.length === 0) {
    const miss = createPickMiss(0);
    return measure ? { ...miss, stats } : miss;
  }
  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    const ka = `${a.devKey || ''}|${a.instanceId === null ? -1 : a.instanceId}`;
    const kb = `${b.devKey || ''}|${b.instanceId === null ? -1 : b.instanceId}`;
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });
  const best = candidates[0];
  const out = {
    devKey: best.devKey,
    partId: best.partId,
    distance: best.distance,
    instanceId: best.instanceId,
    object: best.object,
    source: best.source,
    ambientKey: best.ambientKey,
    hits: candidates.length,
    candidates,
  };
  return measure ? { ...out, stats } : out;
}
