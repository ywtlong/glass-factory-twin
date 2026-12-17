// 自动静态几何实例化(T-102 性能优化):把"同一父节点 + 相同几何参数 + 相同材质"的
// 静态 Mesh 合并成 InstancedMesh,显著降低 draw calls。
// 适用:厂级系统/环境设施里大量重复小件(接闪带支架、引下线卡、探头、灯罩等),它们
//   几何完全相同、纯静态、无 per-mesh 动画 —— InstancedMesh 1 次 draw call 画 N 个。
// 安全边界(只处理明确安全的):
//   ① 仅基础几何(Box/Cylinder/Sphere/Cone/Plane),复杂/自定义几何跳过;
//   ② 仅同一父节点下的重复(局部矩阵可直接复用,跨父节点坐标体系不同不合并);
//   ③ 仅相同材质引用(同一 material 实例,避免"参数相同但需独立控制"误合并);
//   ④ 跳过发光材质(emissive 非黑)→ 指示灯/状态灯有 per-instance 呼吸动画,实例化会失效;
//   ⑤ 阈值 minCount(默认 4):低于阈值的重复不合并(实例化收益小于改造风险);
//   ⑥ 继承首 mesh 的 userData(保留 diagram 悬停辨识),几何 dispose 释放显存;
//   ⑦ 排除 InstancedMesh/Points/Line/Sprite(只处理普通 Mesh)。
// 纯函数 + 可测:node 下可用假对象冒烟(不依赖真实 WebGL)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 几何参数签名(仅基础几何;返回 null = 不适合实例化)
export function geoInstanceKey(geo) {
  if (!geo || !geo.type) return null;
  if (!/Box|Cylinder|Sphere|Cone|Plane/.test(geo.type)) return null;
  const p = geo.parameters || {};
  try {
    return geo.type + ':' + JSON.stringify(p);
  } catch {
    return null;
  }
}

// 材质是否发光(emissive 非黑):发光材质通常有 per-instance 动画(指示灯呼吸/状态显示),
// 实例化后无法单独控制每个实例 → 保守跳过
export function isEmissiveMaterial(mat) {
  if (!mat || !mat.emissive) return false;
  return mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0;
}

// 对单个 Group 做自动实例化;返回 { instanced, removed }(分别 = 新建 InstancedMesh 数 / 移除原 Mesh 数)
export function autoInstanceGroup(group, opts = {}) {
  const minCount = opts.minCount ?? 4;
  if (!group || typeof group.traverse !== 'function') return { instanced: 0, removed: 0 };

  // 桶:key = parent.uuid + 几何签名 + 材质 uuid → { parent, mat, template, items[] }
  const buckets = new Map();
  group.traverse((o) => {
    if (!o || !o.isMesh || o.isInstancedMesh) return;
    if (isEmissiveMaterial(o.material)) return; // 发光材质跳过(per-instance 动画)
    // T-195: 合批会把原 Mesh 从场景摘除,任何"逐 mesh 自转/位姿动画"都会随之失效
    //   (表现为设备静止不动)。需要逐件动画的 mesh 标记 userData.noInstance = true 豁免。
    if (o.userData && o.userData.noInstance) return;
    const gk = geoInstanceKey(o.geometry);
    if (!gk || !o.material) return;
    const parent = o.parent;
    if (!parent) return;
    // F-23(2026-12-17):桶 key 追加**阴影标志两位** + 产出 IM 逐桶继承。
    //   旧实现键不含标志、输出也不设 castShadow/receiveShadow ⇒ 被实例化的投影件
    //   (真机实测 619 件 castShadow / 56 件 receiveShadow)换皮成 IM 后**阴影凭空消失**;
    //   若把同父+同几何+同材质里投影/非投影件混桶,更会整体丢或整体投影。
    //   现按 (base, 阴影标志) 分桶,IM 两标志与桶内原件一致(既有 test-auto-instance 不受影响)。
    const base = `${parent.uuid}::${gk}::${o.material.uuid}`;
    const sb = `${o.castShadow ? 'c' : '-'}${o.receiveShadow ? 'r' : '-'}`;
    const key = `${base}::${sb}`;
    let b = buckets.get(key);
    if (!b) {
      b = { parent, mat: o.material, template: o.geometry, items: [], base, sb, cast: !!o.castShadow, receive: !!o.receiveShadow };
      buckets.set(key, b);
    }
    b.items.push(o);
  });

  let instanced = 0, removed = 0, castSrc = 0, recvSrc = 0, shadowSplitGroups = 0, shadowSplitItems = 0;
  const baseCombos = new Map();
  for (const b of buckets.values()) {
    if (b.items.length < minCount) continue;
    let rec = baseCombos.get(b.base);
    if (!rec) { rec = { combos: new Set(), total: 0 }; baseCombos.set(b.base, rec); }
    rec.combos.add(b.sb); rec.total += b.items.length;
    const im = new THREE.InstancedMesh(b.template, b.mat, b.items.length);
    // 复制每个 mesh 的局部矩阵(同一 parent 下坐标体系一致,可直接复用)
    b.items.forEach((m, i) => {
      m.updateMatrix();
      im.setMatrixAt(i, m.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = b.cast;       // F-23:桶内一致 → 取桶值(不再"实例化即丢阴影")
    im.receiveShadow = b.receive;
    // 继承首 mesh 的 userData(保留 diagram 悬停辨识)
    im.userData = { ...(b.items[0].userData || {}) };
    b.parent.add(im);
    for (const m of b.items) {
      if (m.castShadow) castSrc += 1;
      if (m.receiveShadow) recvSrc += 1;
      b.parent.remove(m);
      if (m.geometry && m.geometry.dispose && m.geometry !== b.template) m.geometry.dispose();
    }
    removed += b.items.length;
    instanced += 1;
  }
  for (const rec of baseCombos.values()) {
    if (rec.combos.size > 1) { shadowSplitGroups += 1; shadowSplitItems += rec.total; }
  }
  return { instanced, removed, castSrc, recvSrc, shadowSplitGroups, shadowSplitItems };
}

// 对多个组批量实例化(供 main.js 一处调用);返回累计 { instanced, removed }
export function autoInstanceGroups(groups, opts = {}) {
  let instanced = 0, removed = 0, castSrc = 0, recvSrc = 0, shadowSplitGroups = 0, shadowSplitItems = 0;
  for (const g of groups) {
    const r = autoInstanceGroup(g, opts);
    instanced += r.instanced;
    removed += r.removed;
    castSrc += r.castSrc || 0;
    recvSrc += r.recvSrc || 0;
    shadowSplitGroups += r.shadowSplitGroups || 0;
    shadowSplitItems += r.shadowSplitItems || 0;
  }
  return { instanced, removed, castSrc, recvSrc, shadowSplitGroups, shadowSplitItems };
}

// ---------------------------------------------------------------------------
// 按材质合并静态几何(2026-11-09 第二轮性能优化)
// 为什么需要它:实例化的硬条件是「几何参数完全相同」,而厂级示意系统里每个小件
//   尺寸各异(真机剖析:ANDON 395 mesh 却有 389 个不同几何体、通风排烟 303/291、
//   四边磨边机 316/316),实例化在这些组里根本命中不了,drawCalls 仍等于 mesh 数。
//   同材质不同几何的唯一合批手段是把顶点烘焙进同一个几何 → 1 个 mesh 画 N 件。
// 与实例化的分工:几何相同 → autoInstanceGroups(1 drawCall 画 N 个实例);
//   几何不同但材质相同 → 本函数(1 drawCall 画合并后的整体)。
// 安全边界(与实例化同源,只处理明确安全的):
//   ① 仅普通 Mesh(排除 InstancedMesh/SkinnedMesh/Points/Line/Sprite);
//   ② 仅单材质(多材质组几何需要 groups 映射,合并语义易错);
//   ③ 跳过发光材质(指示灯/状态灯按材质动画,合并后无法独立控制);
//   ④ 跳过 userData.noInstance / noMerge 显式豁免;
//   ⑤ 同 bucket 内几何属性签名必须完全一致(属性键集 + 索引形态),否则跳过;
//   ⑥ mergeGeometries 失败即回滚(不删任何原 mesh),保证"合并不成也零损失";
//   ⑦ minCount 阈值(默认 8):件数太少时合并收益不抵一次额外几何拷贝。
//   ⑧ 阴影标志入桶(F-23,2026-12-17):同桶内 castShadow/receiveShadow 必须逐位一致,
//      产出 mesh/IM 直接取桶值,不再 `some()` 混并(否则非投影件会随桶一起投影/受影)。
// 视觉不变性:合并前把每个 mesh 的局部矩阵烘焙进几何副本(applyMatrix4 同时正确
//   变换法线),顶点世界位置与原来逐位等价;材质引用原样复用。
// 前置条件:**只能用于无逐件动画的组** —— 合并后原 mesh 对象消失,任何对具体
//   mesh 的位置/旋转动画都会失效。调用方以白名单方式传入(main.js 已按
//   「是否存在 update()」核对)。
// ---------------------------------------------------------------------------

// 几何属性签名(属性键集 + 索引形态);不同签名无法安全合并
export function geoAttrSignature(geo) {
  if (!geo || !geo.attributes) return null;
  const keys = Object.keys(geo.attributes).sort().join(',');
  return `${keys}|${geo.index ? 'idx' : 'raw'}`;
}

export function mergeStaticByMaterial(group, opts = {}) {
  const minCount = opts.minCount ?? 8;
  // crossParent=true:同材质件可跨子 group 合并到 group 根部(用世界矩阵烘焙)。
  //   必需的场景:厂级示意系统的同类小件分散在几十个子 group 里(实测通风排烟
  //   303 mesh 分散后按父分组每组件数不足阈值 → 一次都没合并成功,-63 drawCalls)。
  //   仅可用于「整组无逐帧动画」的组:合并后原 mesh 从原子 group 抽走,
  //   若上层 group 参与旋转/位移动画会被破坏。
  const crossParent = opts.crossParent === true;
  // excluded(2026-11-10 第四轮 #7 关节化合批):Object3D 排除集 —— 集内对象及其
  //   整棵子树不参与合并。设备组的 update 会写 joints 引用对象的 transform,这些
  //   "关节闭包"必须原样保留;其余静态兄弟件(机架/护罩/电柜…)安全合并。
  const excluded = opts.excluded instanceof Set ? opts.excluded : null;
  if (!group || typeof group.traverse !== 'function') return { merged: 0, removed: 0, buckets: 0 };

  // 排除判定:对象自身或任一祖先在排除集内 → 该子树整体跳过。
  // 用「沿 parent 链上溯」而非预先展开子树:排除关节组(1 个 Group)即可覆盖其全部子孙。
  // 2026-11-30(U-19-D 阶段二):额外支持**子树级** `userData.noMerge` —— 行车这类
  //   「整个装配每帧都在动」的组挂在静态合批白名单组(原片堆场)之下,只靠 excluded 集
  //   需要把每个关节都登记一遍;给根组一个 noMerge 更稳(否则合批会把桥架/吊具/周转架
  //   静默烘焙进静态桶 —— 真机表现是"吊具不动了但 snapshot 说在动")。
  const isExcluded = (o) => {
    for (let p = o; p; p = p.parent) {
      if (p.userData && p.userData.noMerge) return true;
      if (excluded && excluded.has(p)) return true;
    }
    return false;
  };

  // 跨父合并需要世界矩阵最新(合并发生在装配完成、首帧渲染之前)
  let invGroupWorld = null;
  if (crossParent) {
    if (typeof group.updateWorldMatrix === 'function') group.updateWorldMatrix(true, true);
    invGroupWorld = new THREE.Matrix4().copy(group.matrixWorld).invert();
  }

  // 桶:owner + material.uuid + **几何属性签名** → { parent, mat, sig, items[] }
  // 2026-12-03 P-28:旧实现把「同材质下属性集不同」(如 Box 带 uv、自定义几何不带)判为
  //   **整桶放弃**(b.sig=null)—— 结果是同一材质里混进一种异构几何,其余几十件同质件全被连坐。
  //   真机剖析(probe-mesh-anatomy):5,254 个非 IM 网格里 3,547 件静态件仍未被合批,
  //   其中 1,201 件落在「同几何同材质 ≥8 件」的大桶里 ⇒ 说明整桶放弃在真实场景里代价极大。
  //   现改为**签名进 key**:不同属性集的件进不同桶,各自合并/实例化,互不连坐。
  const buckets = new Map();
  group.traverse((o) => {
    if (!o || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (isExcluded(o)) return; // 关节闭包子树不合并(update 会写其 transform)
    if (!o.geometry || !o.material || Array.isArray(o.material)) return;
    if (isEmissiveMaterial(o.material)) return; // 发光件按材质做动画,禁止合并
    if (o.userData && (o.userData.noInstance || o.userData.noMerge)) return;
    const sig = geoAttrSignature(o.geometry);
    if (!sig) return;
    const parent = o.parent;
    if (!parent) return;
    const owner = crossParent ? 'ROOT' : parent.uuid;
    // F-23(2026-12-17):桶 key 追加阴影标志两位 —— 旧实现同材质桶里投影件与非投影件混并,
    // 合并后 `some()` 使整桶投影 / 整桶受影(真机实测厂级白名单 1 桶 14 件、设备关节化
    // 合并 13 桶 270 件受影响)。现按 (owner, 材质, 属性签名, 阴影标志) 分桶,产出逐桶取一致值。
    const base = `${owner}::${o.material.uuid}::${sig}`;
    const sb = `${o.castShadow ? 'c' : '-'}${o.receiveShadow ? 'r' : '-'}`;
    const key = `${base}::${sb}`;
    let b = buckets.get(key);
    if (!b) {
      b = { parent: crossParent ? group : parent, mat: o.material, sig, items: [], base, sb, cast: !!o.castShadow, receive: !!o.receiveShadow };
      buckets.set(key, b);
    }
    b.items.push(o);
  });

  // 几何引用计数:同一几何常被多个 mesh 共享(实测 8538 个唯一几何 / 15653 次引用)。
  // 合并时若无条件 dispose,会把「同几何但不在本桶内」的其他 mesh 的缓冲一并释放,
  // 表现为其表面丢失/异常。故只在该几何的**全部引用都在本桶内**时才释放。
  // 注意:引用计数必须数「全组」(含被排除的关节件)—— 关节件与静态件共享几何时,
  //   关节件仍在用,静态桶不得 dispose(2026-11-10 #7 新增,防关节件表面丢失)。
  const geoRefs = new Map();
  group.traverse((o) => {
    if (o && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry) {
      geoRefs.set(o.geometry, (geoRefs.get(o.geometry) || 0) + 1);
    }
  });

  // 实例化阈值:同几何 + 同材质 + 同属性集 ⇒ 1 个 InstancedMesh(1 drawCall)画 N 件。
  //   与合并的分工:几何完全相同 → 实例化(省显存、省 draw);几何不同 → 顶点合并。
  //   两者都只作用于**静态**件(关节闭包/发光/透明/豁免件在上面已排除)。
  const instMin = opts.instMin ?? 2;
  let instanced = 0;
  let merged = 0, removed = 0, bucketCount = 0;
  let shadowSplitGroups = 0, shadowSplitItems = 0; // 诊断:F-23 拆桶影响面(base 合并口径)
  {
    const baseCombos = new Map();
    for (const b of buckets.values()) {
      let rec = baseCombos.get(b.base);
      if (!rec) { rec = { combos: new Set(), total: 0 }; baseCombos.set(b.base, rec); }
      rec.combos.add(b.sb); rec.total += b.items.length;
    }
    for (const rec of baseCombos.values()) {
      if (rec.combos.size > 1 && rec.total >= minCount) { shadowSplitGroups += 1; shadowSplitItems += rec.total; }
    }
  }
  for (const b of buckets.values()) {
    if (b.sig === null) continue;
    // ① 先按 geometry.uuid 切子组:≥instMin 件且是可实例化图元 → InstancedMesh
    const byGeo = new Map();
    for (const m of b.items) {
      const k = m.geometry.uuid;
      const arr = byGeo.get(k) || [];
      arr.push(m);
      byGeo.set(k, arr);
    }
    const leftovers = [];
    for (const arr of byGeo.values()) {
      if (arr.length < instMin || !geoInstanceKey(arr[0].geometry)) { for (const m of arr) leftovers.push(m); continue; }
      const im = new THREE.InstancedMesh(arr[0].geometry, b.mat, arr.length);
      const local = new THREE.Matrix4();
      arr.forEach((m, i) => {
        m.updateMatrixWorld(true);
        if (crossParent) local.multiplyMatrices(invGroupWorld, m.matrixWorld);
        else { m.updateMatrix(); local.copy(m.matrix); }
        im.setMatrixAt(i, local);
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = b.cast;
      im.receiveShadow = b.receive;
      im.userData = { ...(arr[0].userData || {}), instancedCount: arr.length };
      b.parent.add(im);
      for (const m of arr) {
        if (m.parent) m.parent.remove(m);
        removed += 1;
      }
      instanced += 1;
      bucketCount += 1;
    }
    if (leftovers.length < minCount) continue;
    b.items = leftovers;
    // ① 先烘焙出几何副本(失败则整桶跳过,不动原 mesh)
    const clones = [];
    let bakeOk = true;
    for (const m of b.items) {
      try {
        m.updateMatrix();
        const g = m.geometry.clone();
        if (crossParent) {
          // 世界矩阵 → group 局部空间(等价变换,顶点世界位置逐位不变)
          m.updateMatrixWorld(true);
          const local = new THREE.Matrix4().multiplyMatrices(invGroupWorld, m.matrixWorld);
          g.applyMatrix4(local);
        } else {
          g.applyMatrix4(m.matrix);
        }
        clones.push(g);
      } catch (_) { bakeOk = false; break; }
    }
    if (!bakeOk) { for (const g of clones) g.dispose && g.dispose(); continue; }
    // ② 合并(失败回滚)
    let mergedGeo = null;
    try { mergedGeo = mergeGeometries(clones, false); } catch (_) { mergedGeo = null; }
    for (const g of clones) g.dispose && g.dispose();
    if (!mergedGeo) continue;
    // ③ 用首件的 userData 建新 mesh(几何已烘焙,自身变换为单位阵)
    const mesh = new THREE.Mesh(mergedGeo, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    mesh.userData = { ...(b.items[0].userData || {}), mergedCount: b.items.length };
    b.parent.add(mesh);
    // ④ 摘除并释放原件(注意:跨父合并时原件分散在各自原 parent 下)
    // 释放条件:该几何的全部引用都来自本桶 —— 否则保留(仍被其他 mesh 使用)
    const inBucket = new Map();
    for (const m of b.items) {
      if (m.geometry) inBucket.set(m.geometry, (inBucket.get(m.geometry) || 0) + 1);
    }
    for (const m of b.items) {
      if (m.parent) m.parent.remove(m);
      const geo = m.geometry;
      if (geo && geo !== mergedGeo && geo.dispose && inBucket.get(geo) === geoRefs.get(geo)) {
        geo.dispose();
      }
    }
    removed += b.items.length;
    merged += 1;
    bucketCount += 1;
  }
  return { merged, removed, buckets: bucketCount, instanced, shadowSplitGroups, shadowSplitItems };
}

// 批量合并(供 main.js 一处调用)
export function mergeStaticGroups(groups, opts = {}) {
  let merged = 0, removed = 0, buckets = 0, instanced = 0;
  let shadowSplitGroups = 0, shadowSplitItems = 0;
  for (const g of groups) {
    if (!g || typeof g.traverse !== 'function') continue;
    const r = mergeStaticByMaterial(g, opts);
    merged += r.merged;
    removed += r.removed;
    buckets += r.buckets;
    instanced += r.instanced || 0;
    shadowSplitGroups += r.shadowSplitGroups || 0;
    shadowSplitItems += r.shadowSplitItems || 0;
  }
  return { merged, removed, buckets, instanced, shadowSplitGroups, shadowSplitItems };
}

// ---------------------------------------------------------------------------
// 关节闭包收集(2026-11-10 第四轮 #7 设备关节化合批)
// 设备的 joints 表是"会被 update 写 transform 的对象"唯一权威清单(基类约定
//   eq.reg(name,obj)/joints 直接赋值;setIdle 与主循环动画都通过它引用)。把表里
//   所有 Object3D(含其整棵子树)排除出合并,其余静态兄弟件即可安全合批。
// 结构自适应:joints 值可能是 Object3D / 数组 / 嵌套对象({rig,liftH,speed})/
//   数值/材质/函数 —— 递归只认 isObject3D,深度限 4,其他值跳过。
// 返回:Set<Object3D>(只含"关节根"对象,不含其子孙 —— 合并判定沿 parent 链
//   上溯命中即可,集合小、判定 O(深度))。
// ---------------------------------------------------------------------------
export function collectJointClosure(eqs) {
  const out = new Set();
  const visit = (v, depth) => {
    if (v == null || depth > 4) return;
    if (v.isObject3D) { out.add(v); return; }
    if (Array.isArray(v)) { for (const x of v) visit(x, depth + 1); return; }
    if (typeof v === 'object') { for (const k of Object.keys(v)) visit(v[k], depth + 1); }
    // 数值/字符串/函数:跳过
  };
  for (const eq of eqs) {
    const j = eq && (eq.joints || (eq.dev && eq.dev.joints));
    if (j) visit(j, 0);
  }
  return out;
}

// 设备组关节化合批(白名单组 + 各自关节闭包 → 排除式合并)
// eqs:设备实例数组(有 .joints);返回累计统计 + 各组结果(守卫/探针用)。
export function mergeEquipmentStatic(eqs, opts = {}) {
  const minCount = opts.minCount ?? 8;
  let merged = 0, removed = 0, buckets = 0, instanced = 0;
  let shadowSplitGroups = 0, shadowSplitItems = 0;
  const perEq = [];
  for (const eq of eqs) {
    const g = eq && (eq.devRoot || eq.root);
    if (!g || typeof g.traverse !== 'function') continue;
    const closure = collectJointClosure([eq]);
    // 保险:闭包绝不能包含设备根自身(否则整组被排除,合并 0 收益)
    closure.delete(g);
    const r = mergeStaticByMaterial(g, { minCount, crossParent: true, excluded: closure });
    merged += r.merged; removed += r.removed; buckets += r.buckets; instanced += r.instanced || 0;
    shadowSplitGroups += r.shadowSplitGroups || 0; shadowSplitItems += r.shadowSplitItems || 0;
    perEq.push({ name: g.name || eq.name, ...r });
  }
  return { merged, removed, buckets, instanced, shadowSplitGroups, shadowSplitItems, perEq };
}

// ---------------------------------------------------------------------------
// 场景级静态实例化(2026-12-03 P-28 性能轮;2026-12-04 F-22 改为"按顶层组归属")
// 为什么需要它:前三轮合批都是**组内**进行(mergeStaticByMaterial 的 owner=group,实例化按 parent 分桶),
//   而真机剖析(probe-mesh-anatomy)显示:5,254 个非 IM 网格里 3,547 件静态件中,同一「几何参数+材质」
//   的零件**跨设备复用**(实测一个桶最多横跨 23 个顶层组)—— 组内永远分不到一起,draw call 就下不来。
// **跨顶层组合并随后被 F-22 撤除**:那种做法把件搬到 scene 根,顶层组 `visible` 失管(见边界 ⑧),
//   代价是 drawCalls 收益缩水 —— 如实记在 docs/authenticity-params.md §52 与 PROGRESS。
//
// 安全边界(与既有合批同源,缺一不可):
//   ① 排除**关节闭包**(collectJointClosure(全部设备))—— 任何会被 update 写 transform 的对象;
//   ② 排除 userData.noMerge / noInstance 及其子树;
//   ③ 排除**移动根组**(skipRoots:巡检员/AGV/叉车/行车/承运车/CCTV 云台)——
//      实例矩阵按世界坐标烘焙,根组一旦移动,实例不会跟随,会撕开动画;
//   ④ 排除发光材质(按材质做呼吸/状态动画)、透明材质(排序敏感)、多材质网格;
//   ⑤ 只收可参数化图元(geoInstanceKey),同桶内几何参数**逐位相同**;
//   ⑥ 不 dispose 任何几何(可能仍被关节件或其它桶引用);
//   ⑦ 每个实例记录「实例号 → 设备/环境 key」,拾取按 hit.instanceId 反查(父链上已无 devKey)。
//   ⑧ **桶必须归属到来源顶层组**(F-22,2026-12-04):桶 key 里带 `owner.uuid`,IM 挂到
//      **该顶层组**而不是 scene 根,实例矩阵乘 `owner.matrixWorld⁻¹` 换算成组内局部量。
//      根因:旧实现把件搬到 scene 根,顶层组 `visible=false`(可切层)再也管不到它们 —— 改前真机
//      实测:消防系统层根内只剩 27 件(基线 126)、关层 drawCalls 只掉 26(M2 按基线推算的
//      "约 102 件漏渲染"是上界,旧版无归属标记无法逐件归因)。
//      代价(如实):跨顶层组的复用件退回组内分桶,IM 数上升、drawCalls 收益缩水;
//      换来的是**显隐语义按构造正确**(不依赖"哪个层会开关"的白名单,新增层自动生效)。
//   ⑨ 直挂 scene 的散 mesh(自身即顶层节点)没有可继承的显隐祖先 → 不参与实例化。
//   ⑩ 件与 owner 之间的**中间子组**已隐藏 → 不搬运(否则搬进 owner 级 IM 后会「越搬越可见」,开关失效)。
//   ⑪ **阴影标志入桶**(F-23,2026-12-17):桶 key 含 castShadow/receiveShadow 两位,IM 的两个
//      标志与桶内原件逐件一致 —— 旧实现键不含这两位、输出用 `some()` 合并,混桶里只要有一件
//      投影整桶实例都投影(非投影件凭空投影、阴影 pass 多画整桶);受影同理被放大。
// ---------------------------------------------------------------------------
export function instanceStaticScene(scene, opts = {}) {
  if (!scene || typeof scene.traverse !== 'function') return { instanced: 0, removed: 0, buckets: 0 };
  const excluded = opts.excluded instanceof Set ? opts.excluded : new Set();
  const skipRoots = opts.skipRoots || [];
  const minCount = opts.minCount ?? 2;

  const topOf = (o) => { let t = o; while (t.parent && t.parent !== scene) t = t.parent; return t; };
  const isSkipTop = (o) => {
    const t = topOf(o);
    const n = t.name || '';
    return skipRoots.some((re) => re.test(n));
  };
  const excludedByChain = (o) => {
    for (let p = o; p; p = p.parent) {
      if (p.userData && (p.userData.noMerge || p.userData.noInstance)) return true;
      if (excluded.has(p)) return true;
    }
    return false;
  };
  // F-22 补丁(2026-12-04,M2 R2 复现):件与 owner 之间的**中间子组**若已 `visible=false`,
  //   这些件本就不可见;一旦被搬进 owner 级 IM,它们会跟着 IM 一起**重新可见**(实测隐藏子组
  //   的 3 件从"不可见"变成"恒可见",且开关失效)。故:任一中间祖先隐藏 → 不搬运、原地保留
  //   (它现在不可见,将来开关恢复时也照旧生效)。注意 owner 自身隐藏不在判定内 —— 实例挂回
  //   owner 后仍随 owner 显隐,搬走是安全的。
  const hiddenWithinOwner = (o, owner) => {
    for (let p = o; p && p !== owner; p = p.parent) {
      if (!p.parent) return false;
      if (p.visible === false) return true;
    }
    return false;
  };
  const keyUp = (o, field) => {
    for (let p = o; p; p = p.parent) if (p.userData && p.userData[field]) return p.userData[field];
    return null;
  };

  const buckets = new Map();
  let loose = 0; // 直挂 scene 的散 mesh:无显隐祖先可继承 → 不实例化(见边界 ⑨)
  let hiddenSkip = 0; // 中间祖先已隐藏 → 不搬运(见边界 ⑩,否则会"越搬越可见")
  scene.traverse((o) => {
    if (!o || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (!o.geometry || !o.material || Array.isArray(o.material)) return;
    if (o.visible === false) return;
    if (isEmissiveMaterial(o.material)) return;
    if (o.material.transparent) return;
    if (excludedByChain(o)) return;
    if (isSkipTop(o)) return;
    const owner = topOf(o);
    if (!owner || owner === o) { loose += 1; return; }
    if (hiddenWithinOwner(o, owner)) { hiddenSkip += 1; return; }
    const gk = geoInstanceKey(o.geometry);
    if (!gk) return;
    // F-22:桶 key 必须含来源顶层组 —— 否则跨层合并出的 IM 无处安放(挂 scene 会丢显隐)
    // F-23(2026-12-17):桶 key 追加**阴影标志两位** —— 旧实现把 castShadow/receiveShadow
    //   不同的件塞进同一桶,再用 `some()` 合并 ⇒ 桶里只要有一件投影,整桶实例全投影
    //   (非投影件凭空长影子,阴影 pass 多画整桶几何);受影同理被放大。现改为按标志拆桶,
    //   IM 的两个标志与桶内原件**逐件一致**(由构造保证,不再 some())。
    const base = `${owner.uuid}::${gk}::${o.material.uuid}`;
    const sb = `${o.castShadow ? 'c' : '-'}${o.receiveShadow ? 'r' : '-'}`;
    const key = `${base}::${sb}`;
    let b = buckets.get(key);
    if (!b) {
      b = { owner, mat: o.material, geo: o.geometry, items: [], base, sb, cast: !!o.castShadow, receive: !!o.receiveShadow };
      buckets.set(key, b);
    }
    b.items.push(o);
  });

  // 诊断统计(探针/守卫量化 F-23 影响面):同一 base(owner+几何+材质)因阴影标志不同被拆成多桶的组数/件数
  const baseCombos = new Map();
  for (const b of buckets.values()) {
    let rec = baseCombos.get(b.base);
    if (!rec) { rec = { combos: new Set(), total: 0, casters: 0 }; baseCombos.set(b.base, rec); }
    rec.total += b.items.length;
    rec.combos.add(b.sb);
    if (b.cast) rec.casters += b.items.length;
  }
  let shadowSplitGroups = 0; let shadowSplitItems = 0;
  for (const rec of baseCombos.values()) {
    if (rec.combos.size > 1) { shadowSplitGroups += 1; shadowSplitItems += rec.total; }
  }

  let instanced = 0, removed = 0;
  let mergedMeshes = 0, mergedItems = 0; // F-26:残余单件组内几何合并(1 个 Mesh 画整组)
  scene.updateMatrixWorld(true);
  const _inv = new THREE.Matrix4();
  const _local = new THREE.Matrix4();
  for (const b of buckets.values()) {
    if (b.items.length < minCount) continue;
    const im = new THREE.InstancedMesh(b.geo, b.mat, b.items.length);
    const devKeys = new Array(b.items.length).fill(null);
    const ambKeys = new Array(b.items.length).fill(null);
    // 实例矩阵是**相对所属顶层组**的局部量:世界矩阵 → 组内局部(乘 owner.matrixWorld⁻¹)。
    //   这样顶层组平移/旋转时实例跟随(与合批烘焙的等价变换一致),组 visible=false 时
    //   实例随组一起被渲染器剔除(F-22 的修复点)。
    b.owner.updateWorldMatrix(true, false);
    _inv.copy(b.owner.matrixWorld).invert();
    b.items.forEach((m, i) => {
      m.updateMatrixWorld(true);
      _local.multiplyMatrices(_inv, m.matrixWorld);
      im.setMatrixAt(i, _local);
      devKeys[i] = keyUp(m, 'devKey');
      ambKeys[i] = keyUp(m, 'ambientKey');
    });
    im.instanceMatrix.needsUpdate = true;
    // F-23:桶 key 已含阴影标志两位 ⇒ 桶内逐件一致,直接取桶值(不再 some() 合并)
    im.castShadow = b.cast;
    im.receiveShadow = b.receive;
    im.userData = {
      ...(b.items[0].userData || {}),
      sceneInstanced: b.items.length,
      instDevKeys: devKeys,
      instAmbKeys: ambKeys,
      // 归属标记:守卫/探针据此判定"这条 IM 属于哪个可显隐的顶层组"(缺失即判红)
      instanceOwner: b.owner.name || `(未命名:${b.owner.uuid.slice(0, 8)})`,
      instanceOwnerUid: b.owner.uuid,
    };
    im.name = `场景实例化:${b.geo.type}×${b.items.length}`;
    b.owner.add(im);
    for (const m of b.items) { if (m.parent) m.parent.remove(m); removed += 1; }
    instanced += 1;
  }

  // ---------- F-26(2026-12-17):残余单件回收 —— 组内按 (owner, 材质, 阴影位, 属性签名) 合并几何 ----------
  // 背景:F-22 把桶按顶层组归属后,cross-group 复用件退回组内分桶,落单的 1 件既不够 minCount=2
  //   实例化、也不再被跨组合并 ⇒ 真机 drawCalls 比 P-28 时期高 ~359。实测残余里按上面的
  //   (owner,材质,阴影位,属性签名) 仍能凑出 163 组 / 385 件 ⇒ 合并后 385 → 163 个 Mesh(省 222 draw)。
  // 安全边界与实例化**完全同源**:进入 buckets 的件已经过 关节闭包排除 / noMerge·noInstance /
  //   移动根组 skipRoots / 发光·透明·多材质 / 中间祖先隐藏 / 参数化图元 全部筛选,且实例化本就
  //   在装配期把矩阵烘焙死(同样的静态假设) —— 这里只是把「同几何实例化」换成「异几何顶点合并」。
  //   归属仍挂 owner(显隐语义不变);合并失败(属性不兼容等)整组回滚、原件一件不摘;不 dispose 任何几何。
  const mergeGroups = new Map();
  for (const b of buckets.values()) {
    if (b.items.length >= minCount) continue;
    for (const m of b.items) {
      const sig = geoAttrSignature(m.geometry);
      if (!sig) continue;
      const k = `${b.owner.uuid}::${b.mat.uuid}::${b.sb}::${sig}`;
      let g = mergeGroups.get(k);
      if (!g) { g = { owner: b.owner, mat: b.mat, cast: b.cast, receive: b.receive, items: [] }; mergeGroups.set(k, g); }
      g.items.push(m);
    }
  }
  for (const g of mergeGroups.values()) {
    if (g.items.length < 2) continue;
    g.owner.updateWorldMatrix(true, false);
    _inv.copy(g.owner.matrixWorld).invert();
    const clones = [];
    let bakeOk = true;
    for (const m of g.items) {
      try {
        m.updateMatrixWorld(true);
        _local.multiplyMatrices(_inv, m.matrixWorld);
        const c = m.geometry.clone();
        c.applyMatrix4(_local);
        clones.push(c);
      } catch (_) { bakeOk = false; break; }
    }
    let mergedGeo = null;
    if (bakeOk) { try { mergedGeo = mergeGeometries(clones, false); } catch (_) { mergedGeo = null; } }
    for (const c of clones) { if (c !== mergedGeo && c.dispose) c.dispose(); }
    if (!mergedGeo) continue; // 合并失败:原件留在场景里,零损失
    const mesh = new THREE.Mesh(mergedGeo, g.mat);
    mesh.castShadow = g.cast;
    mesh.receiveShadow = g.receive;
    mesh.userData = {
      ...(g.items[0].userData || {}),
      mergedCount: g.items.length,
      sceneMerged: true,
      instanceOwner: g.owner.name || `(未命名:${g.owner.uuid.slice(0, 8)})`,
      instanceOwnerUid: g.owner.uuid,
    };
    mesh.name = `场景合并:${g.mat.name || g.mat.uuid.slice(0, 6)}×${g.items.length}`;
    g.owner.add(mesh);
    for (const m of g.items) { if (m.parent) m.parent.remove(m); mergedItems += 1; }
    mergedMeshes += 1;
  }
  return { instanced, removed, buckets: instanced, loose, hiddenSkip, shadowSplitGroups, shadowSplitItems, mergedMeshes, mergedItems };
}
