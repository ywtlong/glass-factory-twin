// 基础几何去重守卫(2026-11-10 第三轮性能优化)
// 判据(M5 可证伪):同参数 + 同顶点数据的重复几何必须共用一份;顶点数据不同
//   (如构建期 geometry.rotateZ 之后)绝不可合并。后者是反向自证的核心 ——
//   若实现只比 parameters,本用例会失败,证明判据有区分能力。
import * as THREE from 'three';
import {
  dedupePrimitiveGeometries, dedupePrimitiveGeometriesAsync, geometryDataHash,
} from '../src/core/geometry-dedupe.js';

let pass = 0; let fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass += 1; console.log(`  ✓ ${msg}`); }
  else { fail += 1; console.log(`  ✗ ${msg}${extra ? ` [${extra}]` : ''}`); }
}
function section(t) { console.log(`\n${t}`); }
function mesh(geo, mat) { return new THREE.Mesh(geo, mat); }

section('① 同参数同数据 → 合并为同一几何引用');
{
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const meshes = [];
  for (let i = 0; i < 8; i++) {
    const m = mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), mat);
    m.position.x = i * 2;
    root.add(m);
    meshes.push(m);
  }
  const before = new Set(meshes.map((m) => m.geometry)).size;
  const st = dedupePrimitiveGeometries(root);
  const after = new Set(meshes.map((m) => m.geometry)).size;
  ok(before === 8, `去重前 8 个独立几何,实际 ${before}`);
  ok(after === 1, `去重后共用 1 份几何,实际 ${after}`);
  ok(st.saved === 7, `saved = 7(被改指向的 mesh 数),实际 ${st.saved}`);
  ok(st.groups === 1, `groups = 1(1 个等价组),实际 ${st.groups}`);
  ok(meshes.every((m) => m.geometry === meshes[0].geometry), '全部指向首件几何');
  ok(meshes[7].position.x === 14, 'mesh transform 未被改动(位置保持 14)');
}

section('② 反向自证:顶点被原地旋转(rotateZ)后,参数相同但数据不同 → 不得合并');
{
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const a = mesh(new THREE.BoxGeometry(0.4, 0.4, 1.2), mat);
  const b = mesh(new THREE.BoxGeometry(0.4, 0.4, 1.2), mat);
  b.geometry.rotateZ(Math.PI / 2); // 模拟 frame-bender.js / glass-drill.js 的构建期变形
  root.add(a, b);
  ok(a.geometry.parameters.width === b.geometry.parameters.width,
    '两者 parameters 完全相同(若只比参数就会误合并)');
  ok(geometryDataHash(a.geometry) !== geometryDataHash(b.geometry),
    '顶点哈希不同(判据能区分旋转变形)');
  const st = dedupePrimitiveGeometries(root);
  ok(st.saved === 0, `saved = 0(未误合并),实际 ${st.saved}`);
  ok(a.geometry !== b.geometry, '两个几何仍相互独立(零件朝向不会被悄悄改掉)');
}

section('③ 参数不同 → 不合并(不越界合并)');
{
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const m1 = mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 10), mat);
  const m2 = mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 12), mat); // 分段不同
  root.add(m1, m2);
  const st = dedupePrimitiveGeometries(root);
  ok(st.saved === 0 && m1.geometry !== m2.geometry, '不同分段数不合并(形状差异必须保留)');
}

section('④ 自定义合并几何(无 parameters)与 morph 几何 → 跳过');
{
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const custom1 = new THREE.BufferGeometry();
  custom1.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  const custom2 = new THREE.BufferGeometry();
  custom2.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  root.add(mesh(custom1, mat), mesh(custom2, mat));
  const morphA = new THREE.BoxGeometry(1, 1, 1);
  morphA.morphAttributes = { position: [new THREE.Float32BufferAttribute([0, 0, 0], 3)] };
  const morphB = new THREE.BoxGeometry(1, 1, 1);
  morphB.morphAttributes = { position: [new THREE.Float32BufferAttribute([0, 0, 0], 3)] };
  root.add(mesh(morphA, mat), mesh(morphB, mat));
  const st = dedupePrimitiveGeometries(root);
  ok(st.saved === 0, `saved = 0(自定义/morph 几何不参与),实际 ${st.saved}`);
  ok(st.primitives === 0, `自定义几何(无 parameters)与 morph 几何均不计入 primitives,实际 ${st.primitives}`);
  ok(custom1 !== custom2 && morphA !== morphB, '自定义几何与 morph 几何均保持独立');
}

section('⑤ 孤立几何(仅 1 个引用)不处理;minRefs 生效');
{
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const lone = mesh(new THREE.SphereGeometry(0.1, 8, 6), mat);
  root.add(lone);
  ok(dedupePrimitiveGeometries(root).saved === 0, '单件不产生任何改指向');
  const root2 = new THREE.Group();
  const m1 = mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  const m2 = mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  root2.add(m1, m2);
  ok(dedupePrimitiveGeometries(root2, { minRefs: 3 }).saved === 0,
    'minRefs=3 时 2 个引用不合并(阈值可配)');
  ok(dedupePrimitiveGeometries(root2).saved === 1, '默认 minRefs=2 时合并 1 个');
}

section('⑥ 防御:非法根节点/空场景不抛错');
{
  ok(dedupePrimitiveGeometries(null).saved === 0, 'null 根节点安全返回');
  ok(dedupePrimitiveGeometries({}).saved === 0, '无 traverse 的对象安全返回');
  ok(dedupePrimitiveGeometries(new THREE.Group()).saved === 0, '空场景 saved=0');
}

section('⑦ 生产侧接线:main.js 在装配完成后调用并留调试钩子(T-197 分帧后改异步版)');
{
  const fs = await import('node:fs');
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok(/import \{ dedupePrimitiveGeometriesAsync \} from '\.\/core\/geometry-dedupe\.js'/.test(main),
    'main.js 已导入去重入口(T-197 异步版)');
  ok(/const _geoDedupeStat = await dedupePrimitiveGeometriesAsync\(scene\)/.test(main),
    'main.js 以 scene 为根调用去重(异步分桶版)');
  ok(/window\.__GEODEDUPE__ = _geoDedupeStat/.test(main), '已挂 __GEODEDUPE__ 调试钩子');
  // 时序:必须在合并之后(bootDone 之前),否则哈希量最大化且与合并顺序耦合
  const iMerge = main.indexOf('const _mergeStaticStat = mergeStaticGroups');
  const iDedupe = main.indexOf('const _geoDedupeStat = await dedupePrimitiveGeometriesAsync');
  const iBoot = main.indexOf('bootDone(); // T-099');
  ok(iMerge > 0 && iDedupe > iMerge && iBoot > iDedupe,
    '调用顺序:合并静态几何 → 几何去重 → bootDone', `merge=${iMerge} dedupe=${iDedupe} boot=${iBoot}`);
  // 反向自证:若把「去重」插到合并之前,上面的时序判据必须失败(证明判据有区分能力)
  const wrong = main.replace('const _mergeStaticStat', 'const _geoDedupeStat = await dedupePrimitiveGeometriesAsync(scene);\nconst _mergeStaticStat');
  const wDedupe = wrong.indexOf('const _geoDedupeStat = await dedupePrimitiveGeometriesAsync');
  const wMerge = wrong.indexOf('const _mergeStaticStat');
  ok(!(wDedupe > wMerge), '反向自证:把去重移到合并前,时序判据会失败(判据非恒真)');
}

section('⑧ T-197 分帧:异步版与同步版逐位一致(同判据/同结果,仅执行切片不同)');
{
  // 同一场景分别跑同步/异步(立即兑现 yield),统计必须完全一致
  const buildScene = () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();
    for (let i = 0; i < 10; i++) root.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 10), mat));
    for (let i = 0; i < 5; i++) {
      const m = mesh(new THREE.BoxGeometry(0.4, 0.4, 1.2), mat);
      if (i % 2) m.geometry.rotateZ(Math.PI / 2); // 混入变形几何(防只比参数的回归)
      root.add(m);
    }
    root.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), mat)); // 单件
    return root;
  };
  const s1 = dedupePrimitiveGeometries(buildScene());
  const s2 = await dedupePrimitiveGeometriesAsync(buildScene(), { yieldFn: () => Promise.resolve() });
  ok(s1.refs === s2.refs && s1.primitives === s2.primitives && s1.candidates === s2.candidates,
    `分桶计数逐位一致 refs=${s1.refs}/${s2.refs} prim=${s1.primitives}/${s2.primitives} cand=${s1.candidates}/${s2.candidates}`);
  ok(s1.hashed === s2.hashed && s1.groups === s2.groups && s1.saved === s2.saved,
    `哈希/合并结果逐位一致 hashed=${s1.hashed}/${s2.hashed} groups=${s1.groups}/${s2.groups} saved=${s1.saved}/${s2.saved}`);
  // batchBatch=1(每桶一让出)结果仍一致(切片粒度不影响判据)
  const s3 = await dedupePrimitiveGeometriesAsync(buildScene(), { yieldFn: () => Promise.resolve(), bucketBatch: 1 });
  ok(s3.saved === s1.saved && s3.hashed === s1.hashed, 'bucketBatch=1 极端切片结果一致');
  // null 根安全
  ok((await dedupePrimitiveGeometriesAsync(null)).saved === 0, '异步版 null 根安全返回');
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
