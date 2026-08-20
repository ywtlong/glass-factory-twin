// auto-instance 自动实例化工具测试(纯逻辑,node 可跑)
import * as THREE from 'three';
import { geoInstanceKey, autoInstanceGroup, isEmissiveMaterial } from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
function assert(cond, name, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name} ${extra}`); }
}

console.log('== geoInstanceKey 几何签名 ==');

const box = new THREE.BoxGeometry(0.04, 0.10, 0.04);
const box2 = new THREE.BoxGeometry(0.06, 0.04, 0.06);
const cyl = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6);
const custom = { type: 'BufferGeometry', parameters: {} };

assert(geoInstanceKey(box) === geoInstanceKey(new THREE.BoxGeometry(0.04, 0.10, 0.04)), '相同 BoxGeometry 参数签名一致');
assert(geoInstanceKey(box) !== geoInstanceKey(box2), '不同 BoxGeometry 参数签名不同');
assert(geoInstanceKey(box) !== geoInstanceKey(cyl), 'Box vs Cylinder 签名不同');
assert(geoInstanceKey(custom) === null, '自定义 BufferGeometry 返回 null(跳过)');

console.log('\n== autoInstanceGroup 合并 ==');

// 场景 1:同一父节点下 10 个相同几何+相同材质的 mesh → 合并成 1 InstancedMesh
const g1 = new THREE.Group();
const mat1 = new THREE.MeshStandardMaterial({ color: 0x6a5028 });
const mat2 = new THREE.MeshStandardMaterial({ color: 0x4a5360 });
for (let i = 0; i < 10; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat1);
  m.position.set(i, 0, 0);
  m.userData.diagram = true;
  g1.add(m);
}
// 混入 3 个不同材质(不应被合并进 mat1 桶,但会各自成桶,低于 minCount=4 不合并)
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat2);
  g1.add(m);
}
const r1 = autoInstanceGroup(g1, { minCount: 4 });
assert(r1.instanced === 1, `10 个相同 mesh → 1 InstancedMesh(实测 instanced=${r1.instanced})`);
assert(r1.removed === 10, `移除 10 个原 mesh(实测 removed=${r1.removed})`);
assert(g1.children.length === 4, `合并后子节点 = 1 InstancedMesh + 3 未合并(实测 ${g1.children.length})`);
// 确认 InstancedMesh 继承了 userData.diagram
const im1 = g1.children.find((c) => c.isInstancedMesh);
assert(im1 && im1.userData.diagram === true, 'InstancedMesh 继承 userData.diagram');

console.log('\n== 阈值 / 跨父 / 排除 ==');

// 场景 2:低于 minCount 不合并
const g2 = new THREE.Group();
for (let i = 0; i < 3; i++) g2.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat1));
const r2 = autoInstanceGroup(g2, { minCount: 4 });
assert(r2.instanced === 0, `低于 minCount(3<4) 不合并(实测 ${r2.instanced})`);

// 场景 3:跨父节点不合并(两个子组各 5 个,父不同)
const g3 = new THREE.Group();
const sub1 = new THREE.Group(), sub2 = new THREE.Group();
for (let i = 0; i < 5; i++) sub1.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat1));
for (let i = 0; i < 5; i++) sub2.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat1));
g3.add(sub1); g3.add(sub2);
const r3 = autoInstanceGroup(g3, { minCount: 4 });
assert(r3.instanced === 2, `跨父节点各自合并(2 个子组 → 2 InstancedMesh,实测 ${r3.instanced})`);
assert(r3.removed === 10, `移除 10 个(实测 ${r3.removed})`);

// 场景 4:排除 InstancedMesh(不重复处理)
const g4 = new THREE.Group();
const existing = new THREE.InstancedMesh(box, mat1, 3);
g4.add(existing);
for (let i = 0; i < 5; i++) g4.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat1));
const r4 = autoInstanceGroup(g4, { minCount: 4 });
assert(r4.instanced === 1, `已有 InstancedMesh 不被重复处理(实测 ${r4.instanced})`);

// 场景 5:坐标保留(合并后 InstancedMesh 的 instance matrix 正确)
const g5 = new THREE.Group();
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat1);
  m.position.set(i * 2, 1, 0);
  g5.add(m);
}
autoInstanceGroup(g5, { minCount: 4 });
const im5 = g5.children.find((c) => c.isInstancedMesh);
assert(im5 && im5.count === 5, `InstancedMesh count=5(实测 ${im5 ? im5.count : 'null'})`);
// 检查 instance matrix 位置
const mm = new THREE.Matrix4();
im5.getMatrixAt(2, mm);
const pos = new THREE.Vector3().setFromMatrixPosition(mm);
assert(Math.abs(pos.x - 4) < 1e-6 && Math.abs(pos.y - 1) < 1e-6, `instance[2] 位置保留 (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);

console.log('\n== 发光材质跳过 ==');

// 场景 6:发光材质(emissive 非黑)不合并(指示灯有 per-instance 动画)
assert(isEmissiveMaterial(new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80 })) === true, 'emissive 非黑 → 判定发光');
assert(isEmissiveMaterial(mat1) === false, '无 emissive → 判定不发光');
const g6 = new THREE.Group();
const ledMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.4 });
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), ledMat);
  m.position.set(i, 0, 0);
  g6.add(m);
}
const r6 = autoInstanceGroup(g6, { minCount: 4 });
assert(r6.instanced === 0, `6 个发光 mesh 不合并(实测 instanced=${r6.instanced})`);
assert(g6.children.length === 6, `发光 mesh 全部保留(实测 ${g6.children.length})`);

console.log(`\nauto-instance 结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
