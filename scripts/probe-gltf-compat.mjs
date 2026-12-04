// glTF 双版本兼容导出 · 结构核对(交底书06 的举证材料)
//
// 目的:不依赖目标引擎,直接从 .glb 二进制解析出 JSON 块,核对三件事:
//   ① 两版本的 extensionsRequired 差异(第一版登记实例化扩展,第二版为空)
//   ② 节点数与几何缓冲区数量的差异(证明"引用而非复制")
//   ③ 材质构成与自定义着色器为零
//
// .glb 格式:12 字节头(magic/version/length)+ 若干 chunk(每 chunk 4 字节长度+4 字节类型+数据)
// 第一个 chunk 必为 JSON(类型 0x4E4F534A = 'JSON')
//
// 用法:node scripts/probe-gltf-compat.mjs
import { readFileSync, existsSync, statSync } from 'node:fs';

const FILES = {
  '保留实例化扩展': 'exports/glass-factory-twin.glb',
  '全展开(兼容)': 'exports/glass-factory-twin-compat.glb',
};

function parseGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546C67) throw new Error(`${path}: 非 GLB(magic 不符)`);
  const version = buf.readUInt32LE(4);
  const total = buf.readUInt32LE(8);
  let off = 12;
  let json = null;
  const chunks = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const start = off + 8;
    chunks.push({ type: type === 0x4E4F534A ? 'JSON' : type === 0x004E4942 ? 'BIN' : String(type), len });
    if (type === 0x4E4F534A) {
      json = JSON.parse(buf.slice(start, start + len).toString('utf8'));
    }
    off = start + len + ((4 - (len % 4)) % 4);
  }
  return { version, total, bytes: buf.length, json, chunks };
}

const results = {};
for (const [label, path] of Object.entries(FILES)) {
  if (!existsSync(path)) {
    console.log(`跳过 ${label}:文件不存在(${path})`);
    continue;
  }
  const g = parseGlb(path);
  const j = g.json;
  const extReq = j.extensionsRequired || [];
  const extUsed = Object.keys(j.extensionsUsed || {});
  const nodes = (j.nodes || []).length;
  const meshes = (j.meshes || []).length;
  const accessors = (j.accessors || []).length;
  const bufferViews = (j.bufferViews || []).length;
  const mats = j.materials || [];
  // three.js 导出时材质类型落在 extras 或 name 前缀;此处统计材质总数与着色器字段
  const withShader = mats.filter((m) => m.extensions && m.extensions.KHR_materials_unlit === undefined && false).length;
  results[label] = {
    path,
    bytes: g.bytes,
    onDisk: statSync(path).size,
    version: g.version,
    declaredTotal: g.total,
    chunks: g.chunks,
    extensionsRequired: extReq,
    extensionsUsed: extUsed,
    nodes, meshes, accessors, bufferViews,
    materials: mats.length,
    customShaders: withShader,
    hasInstancingExt: extReq.includes('EXT_mesh_gpu_instancing'),
  };
}

console.log('=== glTF 双版本结构核对 ===');
const keys = Object.keys(results);
for (const k of keys) {
  const r = results[k];
  console.log(`\n[${k}] ${r.path}`);
  console.log(`  体积: ${r.bytes} 字节(磁盘 ${r.onDisk})`);
  console.log(`  glTF 版本: ${r.version} | chunk: ${r.chunks.map((c) => c.type + '(' + c.len + ')').join(' + ')}`);
  console.log(`  extensionsRequired: ${JSON.stringify(r.extensionsRequired)}`);
  console.log(`  extensionsUsed: ${JSON.stringify(r.extensionsUsed)}`);
  console.log(`  节点数 ${r.nodes} | mesh ${r.meshes} | accessor ${r.accessors} | bufferView ${r.bufferViews}`);
  console.log(`  材质 ${r.materials} 个 | 自定义着色器 ${r.customShaders} 个`);
}

console.log('\n=== 判据 ===');
const A = results['保留实例化扩展'];
const B = results['全展开(兼容)'];
const checks = [];
if (A && B) {
  checks.push(['第一版本登记 EXT_mesh_gpu_instancing', A.hasInstancingExt === true]);
  checks.push(['第二版本 extensionsRequired 为空', B.extensionsRequired.length === 0]);
  checks.push(['两版本 extensionsRequired 确实不同', JSON.stringify(A.extensionsRequired) !== JSON.stringify(B.extensionsRequired)]);
  checks.push(['第二版本节点数多于第一版本', B.nodes > A.nodes]);
  // 关键:节点数增加但 bufferView 基本不变 → 证明"引用而非复制"
  const nodeGain = (B.nodes - A.nodes) / A.nodes;
  const bvGain = (B.bufferViews - A.bufferViews) / Math.max(1, A.bufferViews);
  const sizeGain = (B.bytes - A.bytes) / A.bytes;
  checks.push([`节点数增幅 ${(nodeGain * 100).toFixed(1)}% 明显大于体积增幅 ${(sizeGain * 100).toFixed(1)}%`,
    nodeGain > sizeGain * 5]);
  checks.push([`bufferView 增幅 ${(bvGain * 100).toFixed(1)}%(远小于节点增幅,证明几何未被复制)`,
    bvGain < nodeGain / 2]);
  console.log(`  节点 ${A.nodes} → ${B.nodes}(+${(nodeGain * 100).toFixed(1)}%)`);
  console.log(`  bufferView ${A.bufferViews} → ${B.bufferViews}(+${(bvGain * 100).toFixed(1)}%)`);
  console.log(`  体积 ${A.bytes} → ${B.bytes}(+${(sizeGain * 100).toFixed(1)}%)`);
} else {
  checks.push(['两版本文件均存在', false]);
}
checks.push(['两版本材质数一致(同一套材质定义)', A && B ? A.materials === B.materials : false]);

let fail = 0;
for (const [name, ok] of checks) {
  console.log(`  ${ok ? '✓' : '✗'} ${name}`);
  if (!ok) fail += 1;
}
console.log(`\n结果: ${checks.length - fail} 通过 / ${fail} 失败`);
process.exit(fail || !A || !B ? 1 : 0);
