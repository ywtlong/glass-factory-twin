// 基础几何去重(2026-11-10 第三轮性能优化 · 减少无效几何)
// ----------------------------------------------------------------------------
// 背景(真机审计 docs/screenshots/geometry-audit-audit3-before.json):
//   场景 7507 个可见 mesh / 7166 个唯一几何,其中 **5075 个是重复的基础几何**,
//   涉及 978 种参数组合 —— 同参数 CylinderGeometry(0.06,0.06,1.6,10) 就有 406 份
//   独立 BufferGeometry 对象。它们每个都要独立上传 GPU、独立占 JS 堆,
//   是本项目"加载慢 + 内存高"的直接来源之一(几何对象数 ≈ 场景 mesh 数的 95%)。
// 做法:装配完成后按「几何类型 + 顶点/索引数 + 参数签名 + 顶点数据哈希」判等价,
//   把重复对象的引用改指向同一份(等价于全局几何池)。
// **为什么必须哈希顶点数据(而非只比参数)**:项目存在构建期对几何做原地变形的
//   写法 —— frame-bender.js / glass-drill.js 的 `geometry.rotateZ(π/2)`。
//   这类几何的 `parameters` 仍是构造参数,顶点却已被旋转;只比参数会把它与
//   未旋转的同参数几何合并 → 该零件朝向被悄悄改掉(不报错、回归全绿)。
//   故最终等价判据必须包含 position/normal/uv 的数值哈希。
// T-197 分帧(2026-11-10 第四轮 #8):新增 dedupePrimitiveGeometriesAsync ——
//   把「廉价分桶(单次全场景遍历)→ 桶间数值哈希」的第二步**按桶 yield**:
//   每处理 N 个桶让出一次宏任务,消除 ~6s 单一长任务。分桶结果与哈希判据
//   与同步版**逐位一致**(同一 cheapKey 分桶、同一 geometryDataHash 判等),
//   仅执行切片不同;同步版保留(node 直测零改动,守卫 25 断言不动)。
// 安全边界:
//   ① 只处理**基础几何**(有 parameters 的 primitive);mergeGeometries 产出的
//      自定义 BufferGeometry 无 parameters,直接跳过(它们本就唯一);
//   ② 跳过带 morphAttributes 的几何(顶点动画数据不可共享判定);
//   ③ 不改任何 mesh 的 transform / 材质 / 可见性,只换 geometry 引用 → 画面零变化;
//   ④ 被替换的旧几何在装配期尚未上传 GPU,放弃引用即可被 GC(不需要 dispose)。
//   ⑤ 异步版遍历/哈希期间主循环尚未启动(bootDone 之前),无并发写场景风险。
// 纯逻辑 + 可注入根节点,node 直测(不依赖 WebGL/DOM)。

// 参与去重的基础几何类型(其余类型一律跳过,保守优先)
const PRIMITIVE_TYPES = new Set([
  'BoxGeometry', 'CylinderGeometry', 'SphereGeometry', 'PlaneGeometry',
  'CircleGeometry', 'TorusGeometry', 'RingGeometry', 'ConeGeometry',
  'CapsuleGeometry', 'ShapeGeometry', 'ExtrudeGeometry', 'LatheGeometry',
  'TubeGeometry', 'IcosahedronGeometry', 'OctahedronGeometry', 'TetrahedronGeometry',
]);

// FNV-1a:顶点数值 → 32 位哈希(量化到 1e5,规避浮点表示噪声)
function hashFloatArray(arr, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < arr.length; i++) {
    const q = Math.round(arr[i] * 1e5) | 0;
    h ^= q & 0xffff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (q >>> 16) & 0xffff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// 几何数值指纹(位置 + 法线 + uv + 索引;缺属性也参与,避免"有/无 uv"被误判等价)
export function geometryDataHash(geo) {
  let h = 2166136261 >>> 0;
  for (const name of ['position', 'normal', 'uv']) {
    const a = geo && geo.attributes ? geo.attributes[name] : null;
    if (!a) { h ^= 0x9e3779b9; h = Math.imul(h, 16777619) >>> 0; continue; }
    h = hashFloatArray(a.array, h);
  }
  if (geo && geo.index && geo.index.array) h = hashFloatArray(geo.index.array, h);
  return h >>> 0;
}

// 廉价初筛键(不做数值哈希):类型 + 顶点数 + 索引数 + 参数签名
function cheapKey(geo) {
  const pos = geo.attributes && geo.attributes.position;
  const vc = pos ? pos.count : 0;
  const ic = geo.index ? geo.index.count : 0;
  let sig = '';
  try {
    sig = JSON.stringify(geo.parameters || {});
  } catch (_) {
    sig = '?';
  }
  if (sig.length > 200) sig = sig.slice(0, 200);
  return `${geo.type}|${vc}|${ic}|${sig}`;
}

/**
 * 场景级基础几何去重。
 * @param {object} root 具备 traverse 的场景/组(测试可注入桩)
 * @param {object} [opts] { minRefs=2 } 同一等价组被 ≥minRefs 个 mesh 引用才合并
 * @returns {{refs:number, primitives:number, candidates:number, groups:number, saved:number, hashed:number}}
 */
export function dedupePrimitiveGeometries(root, opts = {}) {
  const minRefs = Number.isFinite(opts.minRefs) ? Math.max(2, opts.minRefs) : 2;
  const stat = { refs: 0, primitives: 0, candidates: 0, groups: 0, saved: 0, hashed: 0 };
  if (!root || typeof root.traverse !== 'function') return stat;

  // ① 廉价分桶:只把「可能重复」的几何挑出来
  const buckets = new Map(); // cheapKey -> Map<geometry, mesh[]>
  root.traverse((o) => {
    if (!o || !o.isMesh || !o.geometry) return;
    stat.refs += 1;
    const g = o.geometry;
    if (!PRIMITIVE_TYPES.has(g.type)) return;
    if (!g.parameters) return;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (g.userData && g.userData.noDedupe) return;
    stat.primitives += 1;
    const k = cheapKey(g);
    let b = buckets.get(k);
    if (!b) { b = new Map(); buckets.set(k, b); }
    let list = b.get(g);
    if (!list) { list = []; b.set(g, list); }
    list.push(o);
  });

  // ② 仅对「同廉价键下有 ≥2 个不同几何对象」的桶做数值哈希(控成本)
  for (const geos of buckets.values()) {
    if (geos.size < 2) continue;
    stat.candidates += geos.size;
    // 先对桶内每个几何求一次哈希(缓存,避免重复计算)
    const entries = [];
    for (const [geo, meshes] of geos) {
      const h = geometryDataHash(geo);
      stat.hashed += 1;
      entries.push({ geo, meshes, h });
    }
    // 按哈希聚合:首个为基准,其余 mesh 改指基准(基准自身引用数也计入)
    const byHash = new Map(); // h -> { canonical, meshCount, dupList:[{geo,meshes}] }
    for (const e of entries) {
      const cur = byHash.get(e.h);
      if (!cur) {
        byHash.set(e.h, { canonical: e.geo, meshCount: e.meshes.length, dupList: [] });
      } else {
        cur.meshCount += e.meshes.length;
        cur.dupList.push(e);
      }
    }
    for (const { canonical, meshCount, dupList } of byHash.values()) {
      if (!dupList.length || meshCount < minRefs) continue;
      let moved = 0;
      for (const { meshes } of dupList) {
        for (const m of meshes) { m.geometry = canonical; moved += 1; }
      }
      stat.groups += 1;
      stat.saved += moved;
    }
  }
  return stat;
}

/**
 * 场景级基础几何去重(异步分桶版,T-197 分帧)。
 * 与同步版同一判据/同一分桶/同一聚合,唯一差异:② 的桶循环按**耗时预算**让出
 * (默认单段 ≤80ms 即 await yield;同时保留 bucketBatch 桶数上限作双保险)。
 * 2026-11-26 P-26 性能轮:旧版「每 40 桶一让」在桶内几何数悬殊时单段仍可达
 *   12.2s 长任务(真机 perf-anatomy-fresh-u18.json:longTask 12,241ms)——
 *   桶数小但每桶含数千几何时 40 桶的哈希耗时失控。按耗时预算切段后单段恒 ≤
 *   预算 + 单桶最坏耗时,boot 期间主线程不再被去重独占。
 * @param {object} root 具备 traverse 的场景/组
 * @param {object} [opts] { minRefs=2, bucketBatch=40, sliceMs=80, yieldFn=()=>Promise }
 *   yieldFn 注入点:测试可传 (d)=>Promise.resolve(d) 立即兑现(逐位对齐同步版);
 *   生产传 ()=>new Promise(r=>setTimeout(r,0))。sliceMs 仅在 yieldFn 为默认
 *   setTimeout 版本时生效(测试注入立即兑现时跳过计时,保证与同步版逐位对齐)。
 * @returns {Promise<stat>} 与同步版字段完全一致的统计
 */
export async function dedupePrimitiveGeometriesAsync(root, opts = {}) {
  const minRefs = Number.isFinite(opts.minRefs) ? Math.max(2, opts.minRefs) : 2;
  const bucketBatch = Number.isFinite(opts.bucketBatch) ? Math.max(1, opts.bucketBatch) : 40;
  const yieldFn = typeof opts.yieldFn === 'function' ? opts.yieldFn : (() => new Promise((r) => setTimeout(r, 0)));
  // 耗时预算:仅默认 setTimeout 让出路径启用(自定义 yieldFn = 测试/立即兑现,不计时段)
  const timed = opts.yieldFn === undefined;
  const sliceMs = Number.isFinite(opts.sliceMs) ? Math.max(10, opts.sliceMs) : 80;
  const stat = { refs: 0, primitives: 0, candidates: 0, groups: 0, saved: 0, hashed: 0 };
  if (!root || typeof root.traverse !== 'function') return stat;

  // ① 廉价分桶:与同步版逐位一致(单次全场景遍历,同步完成)
  const buckets = new Map();
  root.traverse((o) => {
    if (!o || !o.isMesh || !o.geometry) return;
    stat.refs += 1;
    const g = o.geometry;
    if (!PRIMITIVE_TYPES.has(g.type)) return;
    if (!g.parameters) return;
    if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (g.userData && g.userData.noDedupe) return;
    stat.primitives += 1;
    const k = cheapKey(g);
    let b = buckets.get(k);
    if (!b) { b = new Map(); buckets.set(k, b); }
    let list = b.get(g);
    if (!list) { list = []; b.set(g, list); }
    list.push(o);
  });

  // ② 桶间数值哈希:按耗时预算 + 桶数上限双条件让出(判据与聚合不变)
  let since = 0;
  let sliceStart = timed ? Date.now() : 0;
  for (const geos of buckets.values()) {
    if (geos.size < 2) continue;
    stat.candidates += geos.size;
    const entries = [];
    for (const [geo, meshes] of geos) {
      const h = geometryDataHash(geo);
      stat.hashed += 1;
      entries.push({ geo, meshes, h });
    }
    const byHash = new Map();
    for (const e of entries) {
      const cur = byHash.get(e.h);
      if (!cur) {
        byHash.set(e.h, { canonical: e.geo, meshCount: e.meshes.length, dupList: [] });
      } else {
        cur.meshCount += e.meshes.length;
        cur.dupList.push(e);
      }
    }
    for (const { canonical, meshCount, dupList } of byHash.values()) {
      if (!dupList.length || meshCount < minRefs) continue;
      let moved = 0;
      for (const { meshes } of dupList) {
        for (const m of meshes) { m.geometry = canonical; moved += 1; }
      }
      stat.groups += 1;
      stat.saved += moved;
    }
    since += 1;
    if (since >= bucketBatch || (timed && Date.now() - sliceStart >= sliceMs)) {
      since = 0;
      await yieldFn();
      sliceStart = Date.now();
    }
  }
  return stat;
}

export default dedupePrimitiveGeometries;
