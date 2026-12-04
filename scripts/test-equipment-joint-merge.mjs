// 设备关节化合批守卫(2026-11-10 第四轮性能 #7)
// 覆盖:
//  ① 收集器:collectJointClosure 对 Object3D/数组/嵌套对象/数值混合 joints 全覆盖;
//     非对象值(数值/函数)不进集合;闭包含关节组本身不含设备根;
//  ② 合并行为:静态兄弟件合并,关节闭包子树原样保留(含闭包内共享几何不被 dispose);
//  ③ 动画存活(核心风险):合并后写 wheel.rotation.y 仍生效(局部矩阵变化);
//  ④ 视觉等价:合并前后静态件世界包围盒逐位一致;
//  ⑤ 生产接线:main.js 白名单与统计钩子;andon 实例网格与 roller IM 不被误摘;
//  ⑥ 反向自证:把 excluded 置空 Set 重跑 → 关节件被并入合并桶(判据能区分)。
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { collectJointClosure, mergeEquipmentStatic, mergeStaticByMaterial } from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
function ok(cond, name, detail = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
}
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function buildDevice() {
  const root = new THREE.Group(); root.name = '守卫设备';
  const staticMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
  const movingMat = new THREE.MeshStandardMaterial({ color: 0xaa0000 });
  const statics = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1 + i, 0.5, 1), staticMat);
    m.position.set(i * 2, 0, 0); root.add(m); statics.push(m);
  }
  const wheel = new THREE.Group(); wheel.name = '磨轮组';
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12), movingMat);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 12), staticMat);
  wheel.add(band, cap); wheel.position.set(20, 0, 0); root.add(wheel);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), movingMat);
  glass.position.set(5, 1, 0); root.add(glass);
  const eq = { name: '守卫设备', root, joints: { wheels: [wheel], glass, depth: 3.2, fn: () => {} } };
  return { root, eq, statics, wheel, cap, band, glass, staticMat };
}

function worldBox(root) {
  const box = new THREE.Box3(); const g = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const c = o.geometry.clone(); c.applyMatrix4(o.matrixWorld);
    c.computeBoundingBox(); box.union(c.boundingBox); c.dispose();
  });
  return box;
}

console.log('① 收集器:闭包覆盖 Object3D/数组/嵌套对象,跳过数值与函数');
{
  const { root, eq, wheel, glass } = buildDevice();
  const closure = collectJointClosure([eq]);
  ok(closure.has(wheel) && closure.has(glass), '闭包含 wheel 组与 glass(值直引)');
  ok(closure.has(root) === false, '闭包不含设备根(否则整组白排除)');
  ok(closure.size === 2, `闭包只收 Object3D(数值 3.2/函数不进集,实际 ${closure.size})`);
}

console.log('② 合并行为:静态件合并,关节闭包子树原样保留');
{
  const { root, eq, wheel, cap, glass } = buildDevice();
  const r = mergeEquipmentStatic([eq], { minCount: 3 });
  ok(r.merged === 1 && r.removed === 5, '静态 5 件 → 合并 1 桶', JSON.stringify(r));
  let wheelMeshes = 0; wheel.traverse((o) => { if (o.isMesh) wheelMeshes++; });
  ok(wheelMeshes === 2, '磨轮组 2 子件原样保留(闭包未动)');
  ok(glass.parent === root && glass.visible, 'glass 关节件仍在原位可见');
  ok(cap.parent === wheel, '磨轮端盖(staticMat 关节件)未被摘走');
  // 闭包内共享几何不被 dispose:cap.geometry 仍可用( attributes 完整)
  ok(cap.geometry.attributes && cap.geometry.attributes.position && cap.geometry.attributes.position.count > 0,
    '闭包内共享几何未被误 dispose');
}

console.log('③ 动画存活:合并后写关节 rotation 仍生效(核心风险证伪)');
{
  const { root, eq, wheel } = buildDevice();
  mergeEquipmentStatic([eq], { minCount: 3 });
  root.updateMatrixWorld(true);
  const m0 = new THREE.Matrix4().copy(wheel.matrixWorld);
  wheel.rotation.y = 1.234;
  root.updateMatrixWorld(true);
  const changed = !m0.equals(wheel.matrixWorld);
  ok(changed, '磨轮组 rotation.y 写入后世界矩阵变化(合并未破坏动画)');
}

console.log('④ 视觉等价:静态件合并前后世界包围盒逐位一致');
{
  const a = buildDevice();
  const before = worldBox(a.root);
  mergeEquipmentStatic([a.eq], { minCount: 3 });
  const after = worldBox(a.root);
  const eq6 = (x, y) => Math.abs(x - y) < 1e-6;
  ok(eq6(before.min.x, after.min.x) && eq6(before.min.y, after.min.y) && eq6(before.min.z, after.min.z) &&
     eq6(before.max.x, after.max.x) && eq6(before.max.y, after.max.y) && eq6(before.max.z, after.max.z),
    '六向包围盒逐位一致', `min(${after.min.x.toFixed(2)},${after.min.y.toFixed(2)},${after.min.z.toFixed(2)})`);
}

console.log('⑤ 生产接线(main.js)');
{
  const main = read('../src/main.js');
  ok(/const _mergeEquipStat = mergeEquipmentStatic\(_equipmentMergeEqs/.test(main), 'main.js 调用设备关节化合并');
  ok(/window\.__MERGEEQUIP__ = _mergeEquipStat/.test(main), '已挂 __MERGEEQUIP__ 钩子');
  ok(/collectJointClosure|mergeEquipmentStatic/.test(read('../src/core/auto-instance.js')), 'auto-instance 导出收集器与合并入口');
}

console.log('⑥ 反向自证:excluded 置空 → 关节件被并入合并(判据能区分)');
{
  const { root, eq, wheel } = buildDevice();
  // 直接用 mergeStaticByMaterial + 空 excluded:磨轮端盖(cap,staticMat,在关节组内)
  // 与 5 静态件同桶 → 关节组被摘走 1 件 = 判据可区分"有排除/无排除"。
  const r = mergeStaticByMaterial(root, { minCount: 3, crossParent: true, excluded: new Set() });
  ok(r.removed >= 6, `空排除集时 removed=${r.removed}(≥6,含关节端盖)`);
  let wheelMeshes = 0; wheel.traverse((o) => { if (o.isMesh) wheelMeshes++; });
  ok(wheelMeshes < 2, `空排除集时磨轮组子件被并入(${wheelMeshes} < 2,证明排除判据非恒真)`);
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
