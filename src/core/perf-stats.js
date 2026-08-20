// 性能统计(T-065):场景普查 / 渲染统计 / 大分组定位 —— 纯函数零副作用,node 可测。
// 用途:
//   ① 性能基线监控:每次自动化巡检读取 __PERF__ 钩子,对比 draw calls/网格数是否回退;
//   ② 定位优化点:topSubgroups 找出"网格数最多的子组",优先实例化/合批它们;
//   ③ 60fps 基线的数值依据(M6 收官 → M7 T-075 性能档位、T-077 性能达标复用)。
// 依赖:仅 THREE 对象结构探测(isMesh/isInstancedMesh/isGroup),不 import 任何 three 模块。

// ---------- 场景普查 ----------
// 递归遍历场景,统计网格数与实例化情况。
// 返回:
//   meshes        独立网格数(含 InstancedMesh,每个算 1 个"渲染单元")
//   instanced     InstancedMesh 数量
//   instances     全部 InstancedMesh 的实例总数(count 之和)
//   materialInstances 唯一材质实例数(按对象引用去重)
//   drawCallEstimate 估算 draw calls = 独立网格数(每网格每帧 1 次 draw call;
//                  同材质不自动合批(非 BufferGeometryUtils.mergeBufferGeometries),
//                  实际以 renderer.info.render.calls 为准)
export function collectSceneStats(root) {
  const stats = { meshes: 0, instanced: 0, instances: 0, materialInstances: 0, drawCallEstimate: 0 };
  const mats = new Set();
  const walk = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (obj.isInstancedMesh) {
      stats.meshes += 1;
      stats.instanced += 1;
      stats.instances += obj.count;
      if (obj.material) mats.add(obj.material);
    } else if (obj.isMesh || obj.isPoints || obj.isLine) {
      stats.meshes += 1;
      if (obj.material) mats.add(obj.material);
    }
    if (obj.children) for (const c of obj.children) walk(c);
  };
  walk(root);
  stats.materialInstances = mats.size;
  stats.drawCallEstimate = stats.meshes;
  return stats;
}

// ---------- 渲染统计 ----------
// 读取 renderer.info.render(渲染一帧后被 three 更新)的真实 draw calls 与三角形数。
// 返回 { drawCalls, triangles, frame, programs }(frame 累计渲染帧数)。
export function collectRendererStats(renderer) {
  const info = renderer && renderer.info && renderer.info.render ? renderer.info.render : {};
  return {
    drawCalls: info.calls || 0,
    triangles: info.triangles || 0,
    frame: info.frame || 0,
    programs: renderer && renderer.info && renderer.info.programs ? renderer.info.programs.length : 0,
  };
}

// ---------- 大分组定位 ----------
// 递归遍历,返回网格数最多的子组清单(默认 top 8):
//   [{ name, depth, meshes, instanced, instances }]
// 用于性能巡检:网格数大的分组即下一步实例化/合批候选。
export function topSubgroups(root, limit = 8) {
  const rows = [];
  const walk = (obj, depth) => {
    if (!obj || typeof obj !== 'object') return;
    // 统计分组自身网格数(根节点不入表,避免把整棵场景树当成"大组")
    if (obj !== root && (obj.isGroup || obj.isScene)) {
      let meshes = 0;
      let instanced = 0;
      let instances = 0;
      const count = (o) => {
        if (!o || typeof o !== 'object') return;
        if (o.isInstancedMesh) {
          meshes += 1; instanced += 1; instances += o.count;
        } else if (o.isMesh || o.isPoints || o.isLine) {
          meshes += 1;
        }
        if (o.children) for (const c of o.children) count(c);
      };
      count(obj);
      if (meshes > 1) {
        rows.push({
          name: obj.name || obj.type || '(未命名)',
          depth,
          meshes,
          instanced,
          instances,
        });
      }
    }
    if (obj.children) for (const c of obj.children) walk(c, depth + 1);
  };
  walk(root, 0);
  rows.sort((a, b) => b.meshes - a.meshes);
  return rows.slice(0, limit);
}

// ---------- 全量性能快照(浏览器侧 __PERF__ 钩子用) ----------
// 合并场景普查 + 渲染统计 + 大分组定位,一次返回完整性能基线。
export function collectPerfSnapshot(scene, renderer) {
  return {
    scene: collectSceneStats(scene),
    renderer: collectRendererStats(renderer),
    topGroups: topSubgroups(scene, 8),
  };
}
