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
    const key = `${parent.uuid}::${gk}::${o.material.uuid}`;
    let b = buckets.get(key);
    if (!b) {
      b = { parent, mat: o.material, template: o.geometry, items: [] };
      buckets.set(key, b);
    }
    b.items.push(o);
  });

  let instanced = 0, removed = 0;
  for (const b of buckets.values()) {
    if (b.items.length < minCount) continue;
    const im = new THREE.InstancedMesh(b.template, b.mat, b.items.length);
    // 复制每个 mesh 的局部矩阵(同一 parent 下坐标体系一致,可直接复用)
    b.items.forEach((m, i) => {
      m.updateMatrix();
      im.setMatrixAt(i, m.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    // 继承首 mesh 的 userData(保留 diagram 悬停辨识)
    im.userData = { ...(b.items[0].userData || {}) };
    b.parent.add(im);
    for (const m of b.items) {
      b.parent.remove(m);
      if (m.geometry && m.geometry.dispose && m.geometry !== b.template) m.geometry.dispose();
    }
    removed += b.items.length;
    instanced += 1;
  }
  return { instanced, removed };
}

// 对多个组批量实例化(供 main.js 一处调用);返回累计 { instanced, removed }
export function autoInstanceGroups(groups, opts = {}) {
  let instanced = 0, removed = 0;
  for (const g of groups) {
    const r = autoInstanceGroup(g, opts);
    instanced += r.instanced;
    removed += r.removed;
  }
  return { instanced, removed };
}
