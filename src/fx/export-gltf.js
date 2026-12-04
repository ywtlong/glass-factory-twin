// 场景导出(2026-10-09):把 Three.js 运行时场景导出为 glTF 2.0 / GLB
//
// 为什么需要本模块:
//   本项目全部几何为**代码程序化生成**(BoxGeometry/CylinderGeometry… 约 1,300+ 处调用),
//   且纹理为**运行时 CanvasTexture**(标签牌/看板/数显屏,约 60 处,由 2D canvas 绘制)。
//   这类场景无法用常规 DCC 工具导出 —— 必须**在浏览器里、场景装配完成后**导出,才能
//   拿到 CanvasTexture 的真实像素(canvas 是 HTMLCanvasElement,node 端无真实实现)。
//
// 导出边界(实测结论,详见 docs/gltf-unity-export.md):
//   ✅ 可带走:程序化几何 / PBR 材质参数(MeshStandardMaterial 一一映射 Unity URP Lit)/
//             CanvasTexture(内嵌为 PNG)/ 层级结构与命名 / 世界变换
//   ⚠️ 需适配:InstancedMesh(经 EXT_mesh_gpu_instancing 扩展)、Sprite(GLTF 无 Sprite 概念)
//   ❌ 带不走:程序化动画(setIdle 回调)/ 仿真状态机 / 后处理链 / 交互层 —— 均为 JS 逻辑,
//             目标引擎须用其原生语言重写(setIdle 回调数 36 处,simulation 层约 4,800 行)
//
// 用法(浏览器控制台或自动化):
//   await window.__EXPORT_GLB__()                       // 全场景 → 触发下载,返回统计
//   await window.__EXPORT_GLB__({ download: false })    // 只导出不下载(自动化取证用)
//   await window.__EXPORT_GLB__({ include: ['智能立体仓库(AS/RS)'] })  // 只导指定顶层组
//   await window.__EXPORT_GLB__({ exclude: ['网格辅助线'] })            // 排除
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as THREE from 'three';

// 默认排除:辅助对象(网格/坐标轴)、相机、外部环境(天空盒穹顶等由引擎自行提供)
const DEFAULT_EXCLUDE_PATTERNS = [
  /Helper$/i, /辅助/, /AxesHelper/, /GridHelper/, /ArrowHelper/, /BoxHelper/,
  /^相机$/, /^Camera/, /^Sky$/, /^天空/, /^环境贴图/,
];

function isExcluded(obj, patterns) {
  const name = obj.name || '';
  const type = obj.type || '';
  return patterns.some((re) => re.test(name) || re.test(type));
}

// 递归统计(用于导出前预估 + 导出后核对)
function collectStats(root) {
  let meshes = 0;
  let instanced = 0;
  let instances = 0;
  let sprites = 0;
  let lines = 0;
  let tris = 0;
  const materials = new Set();
  const textures = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) {
      instanced += 1;
      instances += o.count || 0;
      meshes += 1;
      const g = o.geometry;
      if (g && g.index) tris += (g.index.count / 3) * (o.count || 0);
      else if (g && g.attributes && g.attributes.position) tris += (g.attributes.position.count / 3) * (o.count || 0);
    } else if (o.isMesh) {
      meshes += 1;
      const g = o.geometry;
      if (g && g.index) tris += g.index.count / 3;
      else if (g && g.attributes && g.attributes.position) tris += g.attributes.position.count / 3;
    } else if (o.isSprite) sprites += 1;
    else if (o.isLine) lines += 1;
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      materials.add(m.uuid);
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap']) {
        if (m[key] && m[key].isTexture) textures.add(m[key].uuid);
      }
    }
  });
  return {
    meshes,
    instancedMeshes: instanced,
    instancedCount: instances,
    sprites,
    lines,
    triangles: Math.round(tris),
    materials: materials.size,
    textures: textures.size,
  };
}

// 导出 GLB 为 ArrayBuffer(binary:true)或 JSON 字符串;返回 { data, mime, stats }
async function parseToGlb(exporter, target, opts) {
  return new Promise((resolve, reject) => {
    exporter.parse(
      target,
      (result) => resolve(result),
      (err) => reject(err),
      opts
    );
  });
}

// 实例展开:把 InstancedMesh 还原为 N 个独立 Mesh(每个实例一个节点)
//
// 为什么需要:three r185 的 GLTFExporter **没有关闭 instancing 的选项** —— 它总会把
// InstancedMesh 写成 EXT_mesh_gpu_instancing 并列入 extensionsRequired(必需扩展)。
// 该扩展 Unity glTFast 6.2+ 支持 ✅,但 **Unreal Engine 5 不支持**、旧版导入器也不支持。
// 需要最大兼容性时用本函数展开(代价:节点数增加、文件略大)。
//
// ⚠️ 必须对 clone 后的副本操作,**绝不改写运行中的场景**(否则标签牌/玻璃等实例对象会炸)。
function expandInstancedMeshes(root) {
  const clones = [];
  root.traverse((o) => {
    if (o.isInstancedMesh) clones.push(o);
  });
  let expanded = 0;
  for (const im of clones) {
    const parent = im.parent;
    if (!parent) continue;
    const count = im.count || 0;
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < count; i += 1) {
      im.getMatrixAt(i, m4);
      const inst = new THREE.Mesh(im.geometry, im.material);
      inst.name = im.name ? `${im.name}_${i}` : `instance_${i}`;
      inst.castShadow = im.castShadow;
      inst.receiveShadow = im.receiveShadow;
      inst.matrixAutoUpdate = false;
      inst.matrix.copy(m4);
      inst.matrixWorldNeedsUpdate = true;
      parent.add(inst);
      expanded += 1;
    }
    parent.remove(im);
    if (im.dispose) im.geometry && im.geometry.dispose && im.dispose();
  }
  return expanded;
}

export function createSceneExporter({ scene }) {
  // 统计场景(导出前预估体量)
  function stats(root = scene) {
    return collectStats(root);
  }

  // 列出可导出的顶层组(供分模块导出选型;跳过默认排除对象)
  function topGroups() {
    return scene.children
      .filter((o) => !isExcluded(o, DEFAULT_EXCLUDE_PATTERNS))
      .map((o) => ({
        name: o.name || '(未命名)',
        type: o.type,
        stats: collectStats(o),
      }));
  }

  // 主导出函数
  //   opts.include  仅导出这些顶层组名(数组);缺省 = 全场景
  //   opts.exclude  额外排除(正则数组或字符串数组)
  //   opts.binary   默认 true(.glb 单文件);false → .gltf(JSON,纹理仍内嵌)
  //   opts.expandInstances 默认 false;true = 把 InstancedMesh 展开为独立 Mesh,
  //                 移除 extensionsRequired 里的 EXT_mesh_gpu_instancing(最大兼容,
  //                 适配 Unreal / 旧版导入器;代价:节点数增加、文件略大)
  //   opts.maxTextureSize 纹理上限(像素),默认 1024(控制体积)
  //   opts.download 默认 true(浏览器触发下载);自动化取证可设 false
  //   opts.filename 下载文件名
  async function exportGlb({
    include = null,
    exclude = [],
    binary = true,
    expandInstances = false,
    maxTextureSize = 1024,
    download = true,
    filename = null,
  } = {}) {
    const extra = exclude.map((e) => (e instanceof RegExp ? e : new RegExp(e)));
    const patterns = DEFAULT_EXCLUDE_PATTERNS.concat(extra);

    // 组装导出目标:优先 include(逐个顶层组),否则整场景
    // ⚠️ 展开实例时会 clone,避免改写运行中场景
    let target;
    let label;
    let expandedCount = 0;
    if (Array.isArray(include) && include.length) {
      target = new THREE.Group();
      target.name = '导出组';
      for (const nm of include) {
        const found = scene.children.find((o) => o.name === nm);
        if (found) target.add(found.clone(true));
      }
      label = include.join('_');
      if (expandInstances) expandedCount = expandInstancedMeshes(target);
    } else if (expandInstances) {
      target = scene.clone(true);
      label = '全厂-兼容版';
      expandedCount = expandInstancedMeshes(target);
    } else {
      target = scene;
      label = '全厂';
    }

    const before = collectStats(target);

    const exporter = new GLTFExporter();
    const gltfOpts = {
      binary,
      embedImages: true,
      maxTextureSize,
      trs: false,
      onlyVisible: true,
      includeCustomExtensions: false,
    };

    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const data = await parseToGlb(exporter, target, gltfOpts);
    const t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());

    const bytes = binary ? data.byteLength : new Blob([data]).size;
    const ext = binary ? 'glb' : 'gltf';
    const outName = filename || `glass-factory-${label}-${new Date().toISOString().slice(0, 10)}.${ext}`;

    // 下载(浏览器)
    if (download && typeof document !== 'undefined') {
      const blob = binary ? new Blob([data], { type: 'model/gltf-binary' }) : new Blob([data], { type: 'model/gltf+json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    return {
      filename: outName,
      bytes,
      mb: +(bytes / 1048576).toFixed(2),
      ms: Math.round(t1 - t0),
      stats: before,
      expandedInstances: expandedCount,
      excluded: patterns.length,
    };
  }

  // 分模块批量导出(大场景拆包:Unity 侧可按需加载/流式加载)
  //   groups: 顶层组名数组;每项单独导出为一个 GLB;download 控制是否逐个触发下载
  async function exportSplit(groups, { download = true, ...rest } = {}) {
    const out = [];
    for (const g of groups) {
      // eslint-disable-next-line no-await-in-loop
      const r = await exportGlb({ ...rest, include: [g], download, filename: null });
      out.push({ group: g, ...r });
    }
    return out;
  }

  return { exportGlb, exportSplit, stats, topGroups };
}
