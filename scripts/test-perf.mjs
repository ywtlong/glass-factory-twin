// 性能统计模块冒烟测试(T-065,node 直接跑):node scripts/test-perf.mjs
// 断言:
//   ① collectSceneStats:空场景全 0;独立 Mesh/共享材质/Points 计数正确;
//   ② InstancedMesh:meshes 计 1 / instanced 计 1 / instances 计 count,材质按引用去重;
//   ③ 嵌套递归:子组网格计入父统计;
//   ④ drawCallEstimate = 独立网格数(每网格 1 draw call 估算,实际以 renderer.info 为准);
//   ⑤ collectRendererStats:读 renderer.info.render 真实值(缺失字段兜底 0);
//   ⑥ topSubgroups:只统计 meshes>1 的分组、按网格数降序、limit 生效、递归定位;
//   ⑦ collectPerfSnapshot:合并场景普查 + 渲染统计 + 大分组。
import { collectSceneStats, collectRendererStats, topSubgroups, collectPerfSnapshot } from '../src/core/perf-stats.js';
import * as THREE from 'three';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— ① 空场景 / 基础计数 ——
const empty = new THREE.Group();
let s = collectSceneStats(empty);
ok(s.meshes === 0 && s.instanced === 0 && s.instances === 0 && s.materialInstances === 0, `空场景全 0 (meshes=${s.meshes}/instanced=${s.instanced}/instances=${s.instances}/mats=${s.materialInstances})`);

const matA = new THREE.MeshStandardMaterial();
const matB = new THREE.MeshStandardMaterial();
const g1 = new THREE.Group();
g1.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA));
g1.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA)); // 共享材质
g1.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB));
g1.add(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial())); // Points 计入
s = collectSceneStats(g1);
ok(s.meshes === 4, `4 个渲染对象计入 meshes=${s.meshes}`);
ok(s.materialInstances === 3, `材质按引用去重 materialInstances=${s.materialInstances}(2 个共享 1 个)`);
ok(s.drawCallEstimate === 4, `drawCallEstimate = 网格数 ${s.drawCallEstimate}`);
ok(s.instanced === 0 && s.instances === 0, `无实例网格 (instanced=${s.instanced}/instances=${s.instances})`);

// —— ② InstancedMesh ——
const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matB, 5);
const g2 = new THREE.Group();
g2.add(im);
g2.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA));
s = collectSceneStats(g2);
ok(s.meshes === 2, `InstancedMesh 计 1 个渲染单元 (meshes=${s.meshes})`);
ok(s.instanced === 1 && s.instances === 5, `实例化普查 instanced=${s.instanced}/instances=${s.instances}`);
ok(s.materialInstances === 2, `材质去重含共享 (mats=${s.materialInstances})`);
ok(s.drawCallEstimate === 2, `实例化后 drawCallEstimate 降为 ${s.drawCallEstimate}(同几何实例仅 1 次调用)`);

// —— ③ 嵌套递归 ——
const g3 = new THREE.Group();
const sub1 = new THREE.Group();
const sub2 = new THREE.Group();
sub2.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA));
sub1.add(sub2);
g3.add(sub1);
s = collectSceneStats(g3);
ok(s.meshes === 1, `嵌套子组递归计数 meshes=${s.meshes}`);

// —— ⑤ renderer 统计(假 renderer) ——
const fakeRenderer = { info: { render: { calls: 137, triangles: 452000, frame: 61 }, programs: [1, 2, 3] } };
let r = collectRendererStats(fakeRenderer);
ok(r.drawCalls === 137 && r.triangles === 452000 && r.frame === 61, `读 renderer.info.render 真实值 (${r.drawCalls} calls/${r.triangles} tri/${r.frame} frame)`);
ok(r.programs === 3, `programs 数 = ${r.programs}`);
r = collectRendererStats(null);
ok(r.drawCalls === 0 && r.triangles === 0 && r.programs === 0, `空 renderer 兜底全 0`);

// —— ⑥ topSubgroups ——
const scene = new THREE.Scene();
const big = new THREE.Group();
big.name = '大组A';
for (let i = 0; i < 20; i++) big.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA));
const mid = new THREE.Group();
mid.name = '中组B';
for (let i = 0; i < 5; i++) mid.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB));
mid.add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matB, 8)); // 实例化也计入大组定位
const solo = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA); // 单 mesh 不入表
scene.add(big, mid, solo);
const rows = topSubgroups(scene, 8);
ok(rows.length === 2, `仅 meshes>1 的分组入表 (rows=${rows.length})`);
ok(rows[0].name === '大组A' && rows[0].meshes === 20, `大组A 网格数降序首位 (${rows[0].name}/${rows[0].meshes})`);
const bRow = rows.find((x) => x.name === '中组B');
ok(bRow && bRow.meshes === 6 && bRow.instanced === 1 && bRow.instances === 8, `中组B 含实例化 (meshes=${bRow && bRow.meshes}/instanced=${bRow && bRow.instanced}/instances=${bRow && bRow.instances})`);
const rows1 = topSubgroups(scene, 1);
ok(rows1.length === 1 && rows1[0].name === '大组A', `limit=1 生效`);

// —— ⑦ collectPerfSnapshot 合并 ——
const snap = collectPerfSnapshot(scene, fakeRenderer);
ok(snap.scene.meshes === 27, `快照场景普查 meshes=${snap.scene.meshes}(20+6+1)`);
ok(snap.renderer.drawCalls === 137, `快照渲染统计 drawCalls=${snap.renderer.drawCalls}`);
ok(snap.topGroups.length === 2, `快照大分组定位 rows=${snap.topGroups.length}`);

console.log(`\n全部通过:${n} 项`);
