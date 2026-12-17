// F-26 守卫:场景级实例化后的「残余单件」组内几何合并(2026-12-17)
// ----------------------------------------------------------------------------
// 背景:F-22 把实例桶按顶层组归属后,跨组复用件退回组内分桶,落单的 1 件既不够 minCount
//   实例化、也不再被合并 ⇒ 真机 drawCalls 比 P-28 时期高 ~359。F-26 在 instanceStaticScene
//   内对「未达 minCount 的桶」按 (owner, 材质, 阴影标志, 几何属性签名) 再合并几何:
//   真机实测 163 组 / 385 件 → 163 个 Mesh(省 222 draw),且总 drawCalls 仍低于改前。
// 本守卫锁六条不变量(每条独立可归因):
//   Ⅰ 世界几何等价:合并后 1 个 Mesh 的顶点世界位置集合 = 原件之和(AABB + 顶点数 + 采样点)
//   Ⅱ 归属与标记:合并 mesh 挂 owner、userData.sceneMerged/mergedCount/instanceOwner/Uid 正确、
//      阴影标志取桶值(不 some())、随 owner 显隐
//   Ⅲ 不误合:不同材质 / 不同阴影标志 / 不同几何属性签名 / 单件 → 不合并
//   Ⅳ 豁免边界:noMerge/noInstance 子树、关节 excluded 件、直挂 scene 散件 → 不入合并
//   Ⅴ 失败回滚:烘焙/合并抛错时原件一件不摘
//   Ⅵ 生产侧:源码存在 F-26 段、返回值含 mergedMeshes/mergedItems、main.js 仍经同一入口消费
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { instanceStaticScene } from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 世界几何快照:世界 AABB + 顶点总数 + 顶点世界位置集合(排序后按 1e-3 取整)
function worldSnap(meshes) {
  const box = new THREE.Box3();
  const pts = [];
  for (const m of meshes) {
    m.updateMatrixWorld(true);
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    g.computeBoundingBox();
    box.union(g.boundingBox);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pts.push([pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(3)).join(','));
    }
    g.dispose();
  }
  pts.sort();
  return { box, n: pts.length, pts };
}
const boxMaxDiff = (a, b) => Math.max(
  Math.abs(a.min.x - b.min.x), Math.abs(a.min.y - b.min.y), Math.abs(a.min.z - b.min.z),
  Math.abs(a.max.x - b.max.x), Math.abs(a.max.y - b.max.y), Math.abs(a.max.z - b.max.z),
);
function mkOwner(scene, name, tf) {
  const g = new THREE.Group(); g.name = name;
  if (tf) { g.position.set(...tf.p); g.rotation.set(...tf.r); }
  scene.add(g); return g;
}
const BOX = (a, b, c) => new THREE.BoxGeometry(a, b, c);

console.log('Ⅰ 世界几何等价:owner 带平移+旋转,2 个不同尺寸落单件 → 1 个合并 mesh,顶点世界位置逐位保持');
{
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '厂级系统A', { p: [100, 2, -30], r: [0, 0.37, 0] });
  owner.updateMatrixWorld(true);
  const mat = new THREE.MeshStandardMaterial({ color: 0x667788 }); mat.name = '测试钢构';
  const m1 = new THREE.Mesh(BOX(1.0, 0.5, 0.3), mat); m1.position.set(1, 0.2, 0);
  const m2 = new THREE.Mesh(BOX(2.0, 0.2, 0.4), mat); m2.position.set(-1.5, 0.6, 0.8); m2.rotation.y = 0.5;
  // 投影/受影一致(否则按 F-23 本来就不该合)
  for (const m of [m1, m2]) { m.castShadow = true; m.receiveShadow = false; m.userData.diagram = 'sysA'; }
  owner.add(m1, m2);
  scene.updateMatrixWorld(true);
  const before = worldSnap([m1, m2]);
  const r = instanceStaticScene(scene, { minCount: 2 });
  const meshes = owner.children.filter((c) => c.isMesh && !c.isInstancedMesh);
  ok(r.instanced === 0 && r.removed === 0, `两件各自成桶均 < minCount → 未实例化(instanced=${r.instanced}/removed=${r.removed})`);
  ok(r.mergedMeshes === 1 && r.mergedItems === 2, `F-26 合并 1 个 Mesh / 2 件(mergedMeshes=${r.mergedMeshes}/mergedItems=${r.mergedItems})`);
  ok(meshes.length === 1, `owner 下普通 mesh 从 2 → 1(实 ${meshes.length})`);
  const mm = meshes[0];
  const after = mm ? worldSnap([mm]) : { box: new THREE.Box3(), n: 0, pts: [] };
  ok(mm && boxMaxDiff(before.box, after.box) < 1e-4, `合并后世界 AABB 等价(偏差 ${mm ? boxMaxDiff(before.box, after.box).toExponential(2) : 'n/a'} m)`);
  ok(after.n === before.n, `顶点总数守恒(前 ${before.n} / 后 ${after.n})`);
  const samePts = before.n === after.n && before.pts.every((p, i) => p === after.pts[i]);
  ok(samePts, '顶点世界位置多重集逐点一致(不是只比包围盒 — 形状/绕转也未变)');
  // Ⅱ 归属与标记
  ok(mm && mm.parent === owner, '合并 mesh 挂回来源顶层组(不是 scene 根)');
  ok(mm && mm.userData.sceneMerged === true && mm.userData.mergedCount === 2, `userData.sceneMerged/mergedCount 正确(实 ${mm && JSON.stringify({ s: mm.userData.sceneMerged, c: mm.userData.mergedCount })})`);
  ok(mm && mm.userData.instanceOwner === '厂级系统A' && mm.userData.instanceOwnerUid === owner.uuid, 'userData.instanceOwner/Uid 指向来源顶层组');
  ok(mm && mm.userData.diagram === 'sysA', '沿用首件 userData(保留悬停辨识)');
  ok(mm && mm.castShadow === true && mm.receiveShadow === false, `阴影标志取桶值 cast=true/recv=false(实 ${mm && mm.castShadow}/${mm && mm.receiveShadow})`);
  ok(mm && /^场景合并:测试钢构×2$/.test(mm.name), `命名可辨识(实 ${mm && mm.name})`);
  ok(mm && mm.geometry.attributes.position.count === 48 && mm.geometry.index && mm.geometry.index.count === 72,
    `几何为两盒合并体(顶点 ${mm && mm.geometry.attributes.position.count} / 索引 ${mm && mm.geometry.index && mm.geometry.index.count})`);
  // 随 owner 显隐:关 owner → traverseVisible 不再数到该合并 mesh
  let vis = 0; owner.visible = false; scene.traverseVisible((o) => { if (o.isMesh) vis += 1; }); owner.visible = true;
  ok(vis === 0, `关 owner 后合并 mesh 不可见(visible 计数 ${vis})`);
}

console.log('Ⅲ 不误合:不同阴影标志 / 不同材质 / 不同属性签名 / 单件');
{
  // a) 阴影标志不同
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层X');
  const mat = new THREE.MeshStandardMaterial();
  const a = new THREE.Mesh(BOX(1, 1, 1), mat); a.castShadow = true;
  const b = new THREE.Mesh(BOX(2, 1, 1), mat); b.castShadow = false;
  owner.add(a, b);
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.mergedMeshes === 0 && owner.children.length === 2, `不同 castShadow 不合并(merged=${r.mergedMeshes})`);
  ok(a.parent === owner && b.parent === owner, '原件原地保留');
}
{
  // b) 材质不同
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层Y');
  const mA = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const mB = new THREE.MeshStandardMaterial({ color: 0x222222 });
  owner.add(new THREE.Mesh(BOX(1, 1, 1), mA), new THREE.Mesh(BOX(2, 1, 1), mB));
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.mergedMeshes === 0 && owner.children.length === 2, `不同材质不合并(merged=${r.mergedMeshes})`);
}
{
  // c) 属性签名不同(索引形态不同)
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层Z');
  const mat = new THREE.MeshStandardMaterial();
  owner.add(new THREE.Mesh(BOX(1, 1, 1), mat), new THREE.Mesh(BOX(2, 1, 1).toNonIndexed(), mat));
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.mergedMeshes === 0 && owner.children.length === 2, `索引/非索引签名不同不合并(merged=${r.mergedMeshes})`);
}
{
  // d) 单件(凑不齐 2 件)
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层S');
  const m = new THREE.Mesh(BOX(1, 1, 1), new THREE.MeshStandardMaterial());
  m.castShadow = true; owner.add(m);
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.mergedMeshes === 0 && r.mergedItems === 0 && owner.children[0] === m, `单件不合并、原件不动(merged=${r.mergedMeshes})`);
  ok(m.castShadow === true, '单件阴影标志未被改动');
}
{
  // e) 同桶 2 件(够实例化)走 IM,不再进 F-26:合并与实例化互不重复计数
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层I');
  const mat = new THREE.MeshStandardMaterial();
  const geo = BOX(1, 1, 1);
  owner.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat));
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.instanced === 1 && r.removed === 2 && r.mergedMeshes === 0, `够 minCount 走实例化、不再合并(inst=${r.instanced}/merged=${r.mergedMeshes})`);
}

console.log('Ⅳ 豁免边界:noMerge/noInstance 子树、excluded 关节件、直挂 scene 散件、中间隐藏');
{
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层E');
  const mat = new THREE.MeshStandardMaterial();
  // noMerge 子树 1 件 + 可合 2 件(不同尺寸)
  const nm = new THREE.Group(); nm.userData.noMerge = true; owner.add(nm);
  const nmMesh = new THREE.Mesh(BOX(3, 1, 1), mat); nm.add(nmMesh);
  const e1 = new THREE.Mesh(BOX(1, 1, 1), mat); const e2 = new THREE.Mesh(BOX(2, 1, 1), mat);
  owner.add(e1, e2);
  // excluded 关节件
  const joint = new THREE.Group(); owner.add(joint);
  const jm = new THREE.Mesh(BOX(4, 1, 1), mat); joint.add(jm);
  // 中间祖先隐藏
  const hid = new THREE.Group(); hid.visible = false; owner.add(hid);
  const hm = new THREE.Mesh(BOX(5, 1, 1), mat); hid.add(hm);
  // 直挂 scene 散件
  const loose = new THREE.Mesh(BOX(6, 1, 1), mat); scene.add(loose);
  scene.updateMatrixWorld(true);
  const r = instanceStaticScene(scene, { minCount: 2, excluded: new Set([joint]) });
  ok(r.mergedMeshes === 1 && r.mergedItems === 2, `仅 2 件豁免外的落单件被合并(${r.mergedMeshes}/${r.mergedItems})`);
  ok(nmMesh.parent === nm && jm.parent === joint && hm.parent === hid && loose.parent === scene,
    'noMerge / excluded 关节 / 中间隐藏 / 直挂散件 全部原地保留');
  ok(r.loose === 1 && r.hiddenSkip === 1, `loose=${r.loose} / hiddenSkip=${r.hiddenSkip}`);
}

console.log('Ⅴ 失败回滚:烘焙抛错时原件一件不摘');
{
  const scene = new THREE.Scene();
  const owner = mkOwner(scene, '层F');
  const mat = new THREE.MeshStandardMaterial();
  const g1 = BOX(1, 1, 1); const g2 = BOX(2, 1, 1);
  g2.clone = () => { throw new Error('模拟 clone 失败'); };
  const m1 = new THREE.Mesh(g1, mat); const m2 = new THREE.Mesh(g2, mat);
  owner.add(m1, m2);
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.mergedMeshes === 0 && r.mergedItems === 0, `合并失败不产出(merged=${r.mergedMeshes}/${r.mergedItems})`);
  ok(m1.parent === owner && m2.parent === owner && owner.children.length === 2, '两件原件仍在 owner 下(零损失)');
  ok(g1.attributes.position.count === 24 && g2.attributes.position.count === 24, '原几何未被破坏');
}

console.log('Ⅵ 生产侧消费断言');
{
  const src = read('../src/core/auto-instance.js');
  const body = src.slice(src.indexOf('export function instanceStaticScene'));
  ok(/sceneMerged: true/.test(body) && /const mergeGroups = new Map\(\)/.test(body), 'F-26 合并段存在于 instanceStaticScene');
  ok(/if \(b\.items\.length >= minCount\) continue;/.test(body) && /if \(b\.items\.length < minCount\) continue;/.test(body),
    '已实例化的桶被跳过(合并与实例化不重叠计数)');
  ok(/return \{ instanced, removed, buckets: instanced, loose, hiddenSkip, shadowSplitGroups, shadowSplitItems, mergedMeshes, mergedItems \}/.test(body),
    '返回值含 mergedMeshes/mergedItems 诊断字段');
  const bad = 'const key = `${owner}::${mat}::${sig}`;';
  ok(!/::\$\{g\.sb\}::\$\{sig\}/.test(bad) && /\$\{b\.owner\.uuid\}::\$\{b\.mat\.uuid\}::\$\{b\.sb\}::\$\{sig\}/.test(body),
    '合并分组 key 含 阴影标志位(不同投影语义不混合)');
  const main = read('../src/main.js');
  ok(/const _sceneInstStat = instanceStaticScene\(scene/.test(main) && /window\.__SCENEINST__ = _sceneInstStat/.test(main),
    'main.js 仍以同一入口消费并暴露统计(无旁路实现)');
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
