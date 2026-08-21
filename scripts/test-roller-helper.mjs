// 性能优化:createRollerInstanced 共享 helper 单元测试
import * as THREE from 'three';
import { createRollerInstanced } from '../src/factory/equipment/roller-helper.js';

let pass = 0, fail = 0;
function assert(cond, label) {
  if (cond) { pass++; }
  else { fail++; console.error('  ✗', label); }
}
function near(a, b, e = 1e-6) { return Math.abs(a - b) <= e; }

const mat = new THREE.MeshStandardMaterial({ color: 0x333333 });

// 场景 1:基础参数(axis='x',正方向)
const im1 = createRollerInstanced({
  r: 0.03, len: 3.2, count: 5, gap: 0.4, start: 0,
  topY: 0.92, axis: 'x', mat, segments: 10,
});
assert(im1 && im1.isInstancedMesh, '返回 InstancedMesh');
assert(im1.count === 5, `count=5(实测 ${im1.count})`);
assert(im1.castShadow === false, 'castShadow=false(性能)');
assert(im1.receiveShadow === false, 'receiveShadow=false(性能)');

// 场景 2:首末 instance 位置(轴 X,方向沿 Z 正向)
const m = new THREE.Matrix4();
im1.getMatrixAt(0, m);
const p0 = new THREE.Vector3().setFromMatrixPosition(m);
assert(near(p0.x, 0), `i=0 x=0(实测 ${p0.x})`);
assert(near(p0.y, 0.89), `i=0 y=0.89(实测 ${p0.y},topY-r=0.92-0.03)`);
assert(near(p0.z, 0), `i=0 z=0(实测 ${p0.z},start=0)`);
im1.getMatrixAt(4, m);
const p4 = new THREE.Vector3().setFromMatrixPosition(m);
assert(near(p4.z, 1.6), `i=4 z=1.6(实测 ${p4.z},start + 4*gap=0+1.6)`);

// 场景 3:axis='z'(圆柱轴沿 Z,沿 X 排列,用于磨边/清洗机)
const im2 = createRollerInstanced({
  r: 0.045, len: 1.05, count: 13, gap: 0.5, start: 0.35,
  topY: 0.85, axis: 'z', mat, segments: 8,
});
assert(im2 && im2.count === 13, `axis=z count=13(实测 ${im2.count})`);
im2.getMatrixAt(0, m);
const q0 = new THREE.Vector3().setFromMatrixPosition(m);
assert(near(q0.x, 0.35), `axis=z i=0 x=0.35(实测 ${q0.x})`);
assert(near(q0.y, 0.805), `axis=z i=0 y=0.805(实测 ${q0.y})`);

// 场景 4:direction=-1(玻璃沿 -Z 行进,排布反向)
const im3 = createRollerInstanced({
  r: 0.04, len: 2.0, count: 4, gap: 0.5, start: 0,
  topY: 1.0, axis: 'x', mat, direction: -1,
});
im3.getMatrixAt(0, m);
const r0 = new THREE.Vector3().setFromMatrixPosition(m);
assert(near(r0.z, 0), `direction=-1 i=0 z=0(实测 ${r0.z})`);
im3.getMatrixAt(1, m);
const r1 = new THREE.Vector3().setFromMatrixPosition(m);
assert(near(r1.z, -0.5), `direction=-1 i=1 z=-0.5(实测 ${r1.z})`);

// 场景 5:防御性 — 无效参数
const im4 = createRollerInstanced({ r: 0.03, len: 1, count: 0, gap: 0.4, start: 0, topY: 0.5, mat });
assert(im4 === null, 'count<=0 → null');
const im5 = createRollerInstanced({ r: 0.03, len: 1, count: 3, gap: 0.4, start: 0, topY: 0.5, mat: null });
assert(im5 === null, 'mat=null → null');

// 场景 6:InstancedMesh.rotation.x 单赋值可旋转(主循环用法)
const eulerBefore = im1.rotation.x;
im1.rotation.x = 0.5;
assert(im1.rotation.x === 0.5, 'rotation.x 单赋值生效(主循环用法)');
im1.rotation.x = eulerBefore;

// 场景 7:instanceMatrix 数组长度正确(16 * count,含 count 个 4x4 矩阵)
assert(im1.instanceMatrix.array.length === 16 * im1.count, `array length=${16 * im1.count}(实测 ${im1.instanceMatrix.array.length})`);

// 场景 8:第 2 个 instance 矩阵非零(已 setMatrixAt 写入)
const arr2 = im1.instanceMatrix.array.slice(16, 32);
const hasNonZero = arr2.some((v) => v !== 0);
assert(hasNonZero, '第 2 个 instance 矩阵已写入数据(非全 0)');

console.log(`\nroller-helper: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
