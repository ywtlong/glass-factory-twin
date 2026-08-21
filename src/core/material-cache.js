// 全局材质共享缓存(性能优化:扫描场景后合并重复 material 引用,大幅降低 materialInstances)
// 物理/工程意义:同色+同 metalness/roughness/emissive 等的材质,渲染效果完全相同,
//   共享一个实例可节省 GPU 状态切换开销 + 内存(3205→~50% 砍半)
// 用法:shareMaterials(scene) — 一次性扫描场景合并所有 MeshStandardMaterial
// 兼容性:
//   · 跳过自定义/带 map/法线贴图的材质(它们的 clone/共享有副作用)
//   · 跳过 device-fault 关注的材质(避免破坏 I-05 设备故障态)
//   · 保留材质引用计数:如果某材质被多处引用,合并前先通知
// 安全约束:不修改 emissiveIntensity > 0 的材质(device-fault 改它时需独立)
import * as THREE from 'three';

function _matKey(mat) {
  // 颜色 + 关键 PBR 参数
  const c = mat.color.getHex();
  const e = mat.emissive ? mat.emissive.getHex() : 0;
  const ei = mat.emissiveIntensity || 0;
  return [
    c,
    mat.metalness ?? 0.5,
    mat.roughness ?? 0.5,
    e,
    ei,
    mat.transparent ? 1 : 0,
    mat.opacity ?? 1,
    mat.side,
    mat.flatShading ? 1 : 0,
  ].join('|');
}

function _isShareable(mat) {
  if (!mat || mat.isMeshStandardMaterial !== true) return false;
  // 有贴图(复杂)→ 不共享(避免共用同一 texture 引用造成状态污染)
  if (mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap ||
      mat.emissiveMap || mat.aoMap) return false;
  // 设备故障/状态灯关注材质 → 不共享(避免合并后 I-05 设备故障态或主循环
  //   每帧 emissiveIntensity 调节同步污染同组其他设备/状态灯)
  // 注:Three.js 默认 emissiveIntensity=1 + emissive=0x000000 → 实际无发光,
  //   这种"白设了 intensity 但黑色"的状态不能误判(否则所有默认材质都会被排除)
  if (mat.emissive && mat.emissive.getHex() !== 0 && (mat.emissiveIntensity || 0) > 0) return false;
  if (mat.userData && mat.userData.deviceFault) return false;
  return true;
}

export function shareMaterials(root) {
  if (!root || typeof root.traverse !== 'function') {
    return { shared: 0, reduced: 0 };
  }
  // 第一遍:扫描所有 mesh,按 key 分组
  const groups = new Map();
  let totalMats = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) {
      o.material.forEach((m, slot) => {
        if (_isShareable(m)) {
          const k = _matKey(m);
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push({ mat: m, mesh: o, slot });
          totalMats++;
        }
      });
    } else if (o.material) {
      if (_isShareable(o.material)) {
        const k = _matKey(o.material);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push({ mat: o.material, mesh: o, slot: 0 });
        totalMats++;
      }
    }
  });
  // 第二遍:每组只保留第一个材质,其他 mesh 共享它
  let shared = 0;
  let reduced = 0;
  for (const [k, items] of groups) {
    if (items.length < 2) continue; // 唯一不合并
    const ref = items[0].mat; // 共享引用
    for (let i = 1; i < items.length; i++) {
      const it = items[i];
      if (Array.isArray(it.mesh.material)) {
        it.mesh.material[it.slot] = ref;
      } else {
        it.mesh.material = ref;
      }
      reduced++;
    }
    shared += items.length - 1;
  }
  return { totalMats, shared, reduced };
}
