// T-195 auto-instance noInstance 豁免测试
// 验证:① 标了 noInstance 的 mesh 不会被合批,原 mesh 仍留在场景;② 没标的同类 mesh 仍正常合批。
import * as THREE from 'three';
import { autoInstanceGroup } from '../src/core/auto-instance.js';

const tests = [];
function t(name, ok, info) { tests.push({ name, ok, info }); }

const mat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa });
// 6 个同几何同材质同父的 mesh,默认会被合批
const parent1 = new THREE.Group();
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  m.position.x = i;
  parent1.add(m);
}
// 6 个标了 noInstance 的 mesh,应被豁免
const parent2 = new THREE.Group();
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1, 8), mat);
  m.position.x = i;
  m.userData.noInstance = true; // T-195:豁免标记
  parent2.add(m);
}

const r1 = autoInstanceGroup(parent1, { minCount: 4 });
const r2 = autoInstanceGroup(parent2, { minCount: 4 });

// r185: InstancedMesh.isMesh === true,需用 isInstancedMesh 区分
const plainMeshes = (g) => g.children.filter((c) => c.isMesh && !c.isInstancedMesh).length;
const instancedCount = (g) => g.children.filter((c) => c.isInstancedMesh).length;

t('parent1: 6 个无豁免 → 1 个 InstancedMesh + 6 个原 mesh 全摘除', r1.instanced === 1 && r1.removed === 6);
t('parent1: 没有原 BoxGeometry mesh 留在场景', plainMeshes(parent1) === 0);
t('parent1: 留下 1 个 InstancedMesh', instancedCount(parent1) === 1);

t('parent2: 6 个豁免 → 0 个 InstancedMesh + 0 个被摘除', r2.instanced === 0 && r2.removed === 0);
t('parent2: 6 个原 CylinderGeometry mesh 全部留在场景', plainMeshes(parent2) === 6);
// 关键:逐根自转的前提是原 mesh 仍在场景、可被 animation loop 访问到
const rotatingMesh = parent2.children[2];
t('parent2: 原 mesh 仍可被 rotation 动画', rotatingMesh.isMesh && rotatingMesh.rotation !== undefined);

// 进一步:有 1 个标了 noInstance、5 个没标 → 5 个合批,1 个保留
const parent3 = new THREE.Group();
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat);
  m.position.x = i;
  parent3.add(m);
}
const exempt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat);
exempt.userData.noInstance = true;
parent3.add(exempt);
const r3 = autoInstanceGroup(parent3, { minCount: 4 });
t('parent3: 5 个无豁免 + 1 个豁免 → 1 个 InstancedMesh + 5 个被摘除 + 1 个豁免保留',
  r3.instanced === 1 && r3.removed === 5 && plainMeshes(parent3) === 1 && instancedCount(parent3) === 1);

let pass = 0, fail = 0;
for (const x of tests) {
  console.log((x.ok ? '  ✓ ' : '  ✗ ') + x.name + (x.info ? '  ' + x.info : ''));
  if (x.ok) pass++; else fail++;
}
console.log('\nauto-instance noInstance 豁免测试:' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail === 0 ? 0 : 1);
