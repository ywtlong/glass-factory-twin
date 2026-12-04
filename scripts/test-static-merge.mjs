// 按材质合并静态几何守卫(2026-11-09 第二轮性能优化,node 纯逻辑)
// 覆盖:① 同材质不同尺寸几何合并为 1 mesh  ② 顶点世界包围盒等价(视觉不变的硬证据)
//      ③ 发光材质跳过  ④ userData.noMerge / noInstance 豁免  ⑤ 多材质组跳过
//      ⑥ minCount 阈值  ⑦ 几何属性签名不一致跳过  ⑧ InstancedMesh/SkinnedMesh 跳过
//      ⑨ 合并失败回滚(原 mesh 一个不少)  ⑩ 生产侧接线与白名单安全性
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import {
  mergeStaticByMaterial, mergeStaticGroups, geoAttrSignature, isEmissiveMaterial,
} from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
function ok(cond, name, detail = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
}
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 标准材质桩:非发光(可用真实 MeshStandardMaterial 更贴近,emissive 默认黑)
const mat = (opts = {}) => {
  const m = new THREE.MeshStandardMaterial({ color: 0x888888, ...opts });
  return m;
};
// 建一个带 N 个不同尺寸 Box 的组(模拟「同材质不同几何」的示意系统)
function makeGroup(specs, material) {
  const root = new THREE.Group(); root.name = 'test';
  const parent = new THREE.Group(); root.add(parent);
  const meshes = [];
  for (const s of specs) {
    const g = new THREE.BoxGeometry(s.w, s.h, s.d);
    const m = new THREE.Mesh(g, material);
    m.position.set(s.x || 0, s.y || 0, s.z || 0);
    m.castShadow = true;
    parent.add(m); meshes.push(m);
  }
  return { root, parent, meshes };
}
// 统计组内普通 mesh 与其顶点世界包围盒
function collect(root) {
  const list = []; const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    list.push(o);
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox(); box.union(g.boundingBox); g.dispose();
  });
  return { count: list.length, box };
}

console.log('① 同材质不同尺寸几何 → 合并为 1 个 mesh');
{
  const m = mat();
  const { root } = makeGroup([
    { w: 1, h: 1, d: 1, x: 0 }, { w: 2, h: 0.5, d: 1, x: 3 },
    { w: 0.4, h: 4, d: 0.4, x: -2 }, { w: 1.5, h: 0.2, d: 1.5, x: 6 },
    { w: 3, h: 0.1, d: 0.1, x: 0, y: 2 },
  ], m);
  ok(collect(root).count === 5, '合并前 5 个独立 mesh');
  const r = mergeStaticByMaterial(root, { minCount: 3 });
  ok(r.merged === 1 && r.removed === 5, '合并后 1 个 mesh / 移除 5 件', JSON.stringify(r));
  ok(collect(root).count === 1, '场景内普通 mesh 只剩 1 个(1 drawCall 画 5 件)');

  console.log('② 顶点世界包围盒等价(视觉不变)');
  const m2 = mat();
  const g2 = makeGroup([
    { w: 1, h: 1, d: 1, x: 0 }, { w: 2, h: 0.5, d: 1, x: 3 },
    { w: 0.4, h: 4, d: 0.4, x: -2 }, { w: 1.5, h: 0.2, d: 1.5, x: 6 },
  ], m2);
  const before = collect(g2.root).box;
  mergeStaticByMaterial(g2.root, { minCount: 3 });
  const after = collect(g2.root).box;
  const eq = (a, b) => Math.abs(a - b) < 1e-6;
  ok(eq(before.min.x, after.min.x) && eq(before.min.y, after.min.y) && eq(before.min.z, after.min.z) &&
     eq(before.max.x, after.max.x) && eq(before.max.y, after.max.y) && eq(before.max.z, after.max.z),
    '合并前后六向包围盒逐位等价', `min(${after.min.x.toFixed(3)},${after.min.y.toFixed(3)},${after.min.z.toFixed(3)})`);
}

console.log('③ 发光材质跳过(指示灯按材质做动画)');
{
  const em = mat({ emissive: new THREE.Color(0xff0000), emissiveIntensity: 1 });
  ok(isEmissiveMaterial(em) === true, 'emissive 非黑被识别为发光');
  const { root } = makeGroup([{ w: 1, h: 1, d: 1 }, { w: 1, h: 1, d: 1, x: 2 },
    { w: 1, h: 1, d: 1, x: 4 }, { w: 1, h: 1, d: 1, x: 6 }], em);
  const r = mergeStaticByMaterial(root, { minCount: 3 });
  ok(r.merged === 0 && r.removed === 0, '发光材质整桶跳过,零改动');
  ok(collect(root).count === 4, '4 件原样保留');
}

console.log('④ userData 显式豁免');
{
  const m = mat();
  const { root, meshes } = makeGroup([
    { w: 1, h: 1, d: 1 }, { w: 1, h: 1, d: 1, x: 2 },
    { w: 1, h: 1, d: 1, x: 4 }, { w: 1, h: 1, d: 1, x: 6 },
  ], m);
  meshes.forEach((x) => { x.userData.noMerge = true; });
  const r = mergeStaticByMaterial(root, { minCount: 3 });
  ok(r.merged === 0 && r.removed === 0, 'noMerge 标记的件不参与合并');

  const m2 = mat();
  const g2 = makeGroup([{ w: 1, h: 1, d: 1 }, { w: 1, h: 1, d: 1, x: 2 },
    { w: 1, h: 1, d: 1, x: 4 }], m2);
  g2.meshes.forEach((x) => { x.userData.noInstance = true; });
  const r2 = mergeStaticByMaterial(g2.root, { minCount: 3 });
  ok(r2.merged === 0, 'noInstance 标记同样豁免(与实例化共用豁免语义)');
}

console.log('⑤ 多材质组与非常规网格跳过');
{
  const { root } = makeGroup([{ w: 1, h: 1, d: 1 }, { w: 1, h: 1, d: 1, x: 2 },
    { w: 1, h: 1, d: 1, x: 4 }], mat());
  const target = root.children[0].children[0];
  target.material = [mat(), mat()]; // 变成多材质组
  const r = mergeStaticByMaterial(root, { minCount: 3 });
  ok(r.removed === 0, '数组材质(多材质组)被跳过');

  const m3 = mat();
  const g3 = new THREE.Group();
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m3, 3);
  g3.add(im);
  const r3 = mergeStaticByMaterial(g3, { minCount: 1 });
  ok(r3.merged === 0 && r3.removed === 0, 'InstancedMesh 不被二次处理');
}

console.log('⑥ minCount 阈值');
{
  const { root } = makeGroup([{ w: 1, h: 1, d: 1 }, { w: 1, h: 1, d: 1, x: 2 }], mat());
  const r = mergeStaticByMaterial(root, { minCount: 8 });
  ok(r.merged === 0 && collect(root).count === 2, '件数低于阈值不合并');
  const r2 = mergeStaticByMaterial(root, { minCount: 2 });
  ok(r2.merged === 1, '达到阈值即合并');
}

console.log('⑦ 几何属性签名不一致 → 整桶放弃');
{
  const m = mat();
  const g = new THREE.Group();
  const p = new THREE.Group(); g.add(p);
  // BoxGeometry:position/normal/uv + index
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); p.add(a);
  const b = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), m); b.position.x = 3; p.add(b);
  // 非索引几何(删掉 index):签名不同
  const cGeo = new THREE.BoxGeometry(1, 2, 1); cGeo.setIndex(null);
  const c = new THREE.Mesh(cGeo, m); c.position.x = -3; p.add(c);
  ok(geoAttrSignature(new THREE.BoxGeometry(1, 1, 1)) !== geoAttrSignature(cGeo),
    '索引/非索引签名可区分');
  const r = mergeStaticByMaterial(g, { minCount: 3 });
  ok(r.merged === 0 && p.children.length === 3, '属性集不一致时整桶跳过,原 3 件保留');
}

console.log('⑧ 合并失败回滚(零损失)');
{
  const m = mat();
  const g = new THREE.Group();
  const p = new THREE.Group(); g.add(p);
  // 构造「签名一致但无法烘焙」的几何:position 属性槽位存在但值为 null
  // → geoAttrSignature 仍认为属性集相同(键名在),但 clone/applyMatrix4 必抛错
  const bad = new THREE.BoxGeometry(1, 1, 1);
  const m1 = new THREE.Mesh(bad, m); p.add(m1);
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); m2.position.x = 2; p.add(m2);
  const m3 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); m3.position.x = 4; p.add(m3);
  m1.geometry.attributes.position = null; // 破坏：键名保留、值不可用
  const beforeCount = p.children.length;
  ok(geoAttrSignature(bad) === geoAttrSignature(new THREE.BoxGeometry(1, 1, 1)),
    '破坏后签名仍判定为同属性集(确保走的是烘焙失败路径而非签名跳过)');
  const r = mergeStaticByMaterial(g, { minCount: 3 });
  ok(p.children.length === beforeCount,
    '合并失败时原 mesh 全部保留(不出现"删了没换")', `children=${p.children.length}, r=${JSON.stringify(r)}`);
}

console.log('⑨ 跨父合并(crossParent):分散子组也能按材质收敛');
{
  // 模拟真实厂级示意系统:同材质小件分散在多个子 group,且子 group 自身带位移
  const m = mat();
  const root = new THREE.Group(); root.name = 'sys';
  const subs = [];
  for (let i = 0; i < 4; i++) {
    const sub = new THREE.Group();
    sub.position.set(i * 10, 0, 0); // 子组带位移 —— 世界矩阵烘焙必须带上
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
    a.position.set(0, 0.5, 0);
    const b = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 0.5), m);
    b.position.set(0, 1.5, 2);
    sub.add(a, b); root.add(sub); subs.push(sub);
  }
  root.updateMatrixWorld(true);
  const before = collect(root).box;
  const beforeCount = collect(root).count;
  ok(beforeCount === 8, '跨父合并前 8 个 mesh 分散在 4 个子组');
  // 按父分组(不跨父)时每组件数=2,阈值 8 → 一次也不合并
  const noCross = mergeStaticByMaterial(root, { minCount: 8, crossParent: false });
  ok(noCross.merged === 0, '不跨父时组件数不足阈值 → 零合并(第一次实现失效的根因)');
  // 跨父合并 → 1 个 mesh
  const r = mergeStaticByMaterial(root, { minCount: 8, crossParent: true });
  ok(r.merged === 1 && r.removed === 8, '跨父合并:1 个 mesh 覆盖 8 件', JSON.stringify(r));
  ok(collect(root).count === 1, '场景内普通 mesh 只剩 1 个');
  const after = collect(root).box;
  const eq = (a, b) => Math.abs(a - b) < 1e-6;
  ok(eq(before.min.x, after.min.x) && eq(before.max.x, after.max.x) &&
     eq(before.min.y, after.min.y) && eq(before.max.y, after.max.y) &&
     eq(before.min.z, after.min.z) && eq(before.max.z, after.max.z),
    '跨父合并后世界包围盒逐位等价(子组位移已正确烘焙)',
    `x[${after.min.x.toFixed(2)},${after.max.x.toFixed(2)}] y[${after.min.y.toFixed(2)},${after.max.y.toFixed(2)}]`);
  ok(subs[0].children.length === 0, '原子组内 mesh 已清空(不残留重复几何)');
}

console.log('⑩ 共享几何不得被误释放(会破坏桶外仍在用的 mesh)');
{
  const m = mat();
  const root = new THREE.Group();
  const pA = new THREE.Group(); root.add(pA);   // 桶内:3 件共享同一几何
  const pB = new THREE.Group(); root.add(pB);   // 桶外:2 件复用同一几何
  const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  let disposed = 0;
  const origDispose = sharedGeo.dispose.bind(sharedGeo);
  sharedGeo.dispose = () => { disposed += 1; origDispose(); };
  for (let i = 0; i < 3; i++) {
    const x = new THREE.Mesh(sharedGeo, m); x.position.x = i; pA.add(x);
  }
  for (let i = 0; i < 2; i++) {
    const x = new THREE.Mesh(sharedGeo, m); x.position.x = 10 + i; pB.add(x);
  }
  // P-28(2026-12-03):mergeStaticByMaterial 现在对「同几何 ≥instMin 件」优先走实例化。
  //   本段专测**合并路径**的几何共享/释放语义 ⇒ 显式 instMin=∞ 关掉实例化分支(判据强度不变)。
  const r = mergeStaticByMaterial(root, { minCount: 3, instMin: Number.MAX_SAFE_INTEGER }); // 只有 pA 的 3 件达阈值
  ok(r.merged === 1 && r.removed === 3, 'pA 的 3 件被合并');
  ok(disposed === 0, '共享几何未被 dispose(桶外 2 件仍在用)');
  ok(pB.children.length === 2, '桶外 2 件完好保留');

  // 独占几何则应释放
  const m2 = mat();
  const root2 = new THREE.Group();
  let disposed2 = 0;
  for (let i = 0; i < 3; i++) {
    const g = new THREE.BoxGeometry(1 + i, 1, 1); // 各自独立几何
    const orig = g.dispose.bind(g); g.dispose = () => { disposed2 += 1; orig(); };
    const x = new THREE.Mesh(g, m2); x.position.x = i; root2.add(x);
  }
  mergeStaticByMaterial(root2, { minCount: 3 });
  ok(disposed2 === 3, '独占几何在合并后被释放(不泄漏显存)', `disposed=${disposed2}`);
}

console.log('⑩b 实例化路径(同几何 ≥instMin 件 → 1 个 InstancedMesh,并写拾取台账)');
{
  const m = mat();
  const root = new THREE.Group();
  const pA = new THREE.Group(); root.add(pA);
  const pB = new THREE.Group(); root.add(pB);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  let disposed = 0;
  const orig = geo.dispose.bind(geo);
  geo.dispose = () => { disposed += 1; orig(); };
  // pA:同几何同材质 4 件(应实例化);pB:同几何 1 件(低于 instMin,保持原样)
  for (let i = 0; i < 4; i++) { const x = new THREE.Mesh(geo, m); x.position.x = i; pA.add(x); }
  const solo = new THREE.Mesh(geo, m); solo.position.x = 20; pB.add(solo);
  const r = mergeStaticByMaterial(root, { minCount: 3, instMin: 2 });
  ok(r.instanced === 1, `同几何 4 件 → 1 个 InstancedMesh(instanced=${r.instanced})`);
  ok(r.removed === 4, `原 4 件被摘除(removed=${r.removed})`);
  ok(disposed === 0, '实例化不 dispose 几何(仍被实例与 pB 的 singleton 共用)');
  const im = pA.children.find((c) => c.isInstancedMesh);
  ok(!!im && im.count === 4, 'InstancedMesh 挂在桶属组下,实例数 = 4');
  // 合并/实例化在**组内**进行时,IM 挂在桶属组下 ⇒ 拾取仍可沿父链取 devKey(无需台账);
  //   台账只在「场景级实例化」把 IM 挂到 scene 根时才必需(见 ⑩c)。
  ok(!!im && im.parent === pA, 'IM 挂在桶属组下(父链仍可解析归属)');
  ok(pB.children.length === 1, '低于 instMin 的单件原样保留');
}

console.log('⑩c 场景级实例化:按顶层组归属 + 实例台账(devKey/ambientKey 逐件记录)');
{
  const { instanceStaticScene } = await import('../src/core/auto-instance.js');
  const scene = new THREE.Scene();
  const devA = new THREE.Group(); devA.name = '设备A'; devA.userData.devKey = 'devA'; scene.add(devA);
  // F-22:顶层组带非单位变换 → 实例矩阵必须是「组内局部量」,换算是修复的正确性核心
  devA.position.set(100, 0, 0); devA.rotation.y = 0.37;
  const devB = new THREE.Group(); devB.name = '设备B'; devB.userData.devKey = 'devB'; scene.add(devB);
  const amb = new THREE.Group(); amb.name = '环境X'; amb.userData.ambientKey = 'ambX'; scene.add(amb);
  const geo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const m = mat();
  const origin = [];
  for (let i = 0; i < 3; i++) { const x = new THREE.Mesh(geo, m); x.position.x = i; devA.add(x); }
  for (let i = 0; i < 2; i++) { const x = new THREE.Mesh(geo, m); x.position.x = 10 + i; devB.add(x); }
  const ambMesh = new THREE.Mesh(geo, m); ambMesh.position.x = 30; amb.add(ambMesh);
  // 排除:关节件(传 excluded)与移动根组(skipRoots)必须原地保留
  const moving = new THREE.Group(); moving.name = 'AGV-01'; scene.add(moving);
  const mv = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat()); moving.add(mv);
  const joint = new THREE.Mesh(geo, m); joint.position.x = 40; devA.add(joint);

  scene.updateMatrixWorld(true);
  for (const g of [devA, devB, amb]) g.children.forEach((c) => origin.push(c.matrixWorld.clone()));

  const r = instanceStaticScene(scene, { excluded: new Set([joint]), minCount: 2, skipRoots: [/AGV/i] });
  const ims = [...devA.children, ...devB.children].filter((c) => c.isInstancedMesh);
  const imA = devA.children.find((c) => c.isInstancedMesh);
  const imB = devB.children.find((c) => c.isInstancedMesh);
  // 换据(F-22):旧版把 A×3 + B×2 + 环境×1 并成挂在 scene 根的 1 个 IM —— 那正是缺陷本身
  //   (跨层合并的 IM 不再受任何顶层组 visible 管辖)。现按顶层组各成一桶。
  ok(r.instanced === 2 && r.removed === 5,
    `按顶层组各成一桶:A×3 → 1 IM,B×2 → 1 IM,环境×1 低于阈值保留(instanced=${r.instanced}, removed=${r.removed})`);
  ok(ims.length === 2 && !!imA && imA.count === 3 && !!imB && imB.count === 2,
    `实例数按组内件数(IM 数 ${ims.length} / A ${imA && imA.count} / B ${imB && imB.count})`);
  ok(imA && imA.parent === devA && imB && imB.parent === devB, 'IM 挂在**来源顶层组**下(F-22 修复的结构不变量)');
  ok(scene.children.every((c) => !c.isInstancedMesh), 'scene 直挂 InstancedMesh = 0(旧实现的形态已消除)');
  // 归属标记:守卫/探针据此反查层名;缺失 ⇒ 无法判定归属
  ok(imA && imA.userData.instanceOwner === '设备A' && imB && imB.userData.instanceOwner === '设备B'
    && imA.userData.instanceOwnerUid === devA.uuid, '每条 IM 带 instanceOwner / instanceOwnerUid 归属标记');
  const keys = (imA && imA.userData.instDevKeys) || [];
  ok(keys.filter((k) => k === 'devA').length === 3, `台账 devKey 逐件正确(设备A×3):${JSON.stringify(keys)}`);
  const keysB = (imB && imB.userData.instDevKeys) || [];
  ok(keysB.length === 2 && keysB.every((k) => k === 'devB'), `设备B 台账逐件正确(2 件):${JSON.stringify(keysB)}`);
  const ambs = (imB && imB.userData.instAmbKeys) || [];
  ok(ambs.length === 2 && ambs.every((k) => k === null), '设备B 的实例不带 ambientKey(台账不串层)');
  // 矩阵等价:A 组带平移 + 旋转,实例世界位置必须与原件逐位一致(容差 1e-9)
  {
    const M4 = THREE.Matrix4;
    let maxErr = 0;
    if (imA) {
      imA.updateMatrixWorld(true);
      for (let i = 0; i < imA.count; i++) {
        const local = new M4().fromArray(imA.instanceMatrix.array, i * 16);
        const w = new M4().multiplyMatrices(imA.matrixWorld, local);
        const p = new THREE.Vector3().setFromMatrixPosition(w);
        const q = new THREE.Vector3().setFromMatrixPosition(origin[i]);
        maxErr = Math.max(maxErr, p.distanceTo(q));
      }
    }
    ok(maxErr < 1e-9, `实例世界位置与原件逐位等价(带旋转顶层组,最大偏差 ${maxErr.toExponential(2)} m)`);
  }
  // **显隐语义**:关掉设备A后,three 的可见遍历(traverseVisible = 渲染器同一语义)不得再数到 A 的实例
  {
    const countVisible = () => { let n = 0; scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) n += o.isInstancedMesh ? o.count : 1; }); return n; };
    const all = countVisible();
    devA.visible = false;
    const afterHideA = countVisible();
    devA.visible = true;
    // 全量 = IM A 3 实例 + IM B 2 实例 + 环境 1 + AGV 1 + 关节件 1 = 8
    // 关「设备A」后应消失 = IM A 3 + 关节件 1(关节件本来就在 A 组下)= 4
    ok(all === 8 && afterHideA === 4, `关「设备A」后其名下构件随之消失(全量 ${all} → ${afterHideA},差 ${all - afterHideA})`);
    // 反向自证:把 IM 挪回 scene 根(旧实现形态)后同一判据必红
    const keep = imA.parent; scene.add(imA);
    devA.visible = false;
    const afterMove = countVisible();
    devA.visible = true;
    keep.add(imA);
    ok(afterMove === 7, `反向自证:IM 挂回 scene 根后关层失效(可见 ${afterMove} = 只少关节件 1,证明判据非恒真)`);
  }
  ok(joint.parent === devA, '关节闭包件被排除,原地保留(excluded)');
  ok(!!mv.parent && mv.parent.name === 'AGV-01', '移动根组下的件被排除,原地保留(skipRoots)');
}

console.log('⑪ 批量入口与空输入防御');{
  const { root } = makeGroup([{ w: 1, h: 1, d: 1 }, { w: 1, h: 1, d: 1, x: 2 }, { w: 1, h: 1, d: 1, x: 4 }], mat());
  const r = mergeStaticGroups([root, null, undefined, {}], { minCount: 2 });
  ok(r.merged === 1 && r.removed === 3, '批量入口跳过非法项并累计统计');
  const empty = mergeStaticGroups([], {});
  ok(empty.merged === 0 && empty.removed === 0, '空输入返回零统计');
}

console.log("⑫ 生产侧接线与白名单安全性");
{
  const main = read('../src/main.js');
  ok(/import \{ autoInstanceGroups, mergeStaticGroups, mergeEquipmentStatic[^}]*\}/.test(main), 'main.js 已导入合并入口(含 #7 设备关节化合并)');
  ok(/import \{[^}]*instanceStaticScene[^}]*\}/.test(main), 'main.js 已导入场景级实例化入口(P-28)');
  ok(/const _sceneInstStat = instanceStaticScene\(scene/.test(main), 'main.js 已调用场景级实例化并留统计');
  ok(/const _mergeStaticStat = mergeStaticGroups\(_staticMergeGroups/.test(main), 'main.js 已调用合并并留统计');
  ok(/window\.__MERGESTATIC__ = _mergeStaticStat/.test(main), '已挂 __MERGESTATIC__ 调试钩子');
  // 白名单是一行多个变量(逗号分隔),不能按「整行一个标识符」解析 —— 否则
  // names 恒为空,下面的安全断言就变成恒真的摆设(本轮实测踩到)。
  const block = main.slice(main.indexOf('const _staticMergeGroups = ['),
    main.indexOf('const _mergeStaticStat'));
  const names = block
    .slice(block.indexOf('[') + 1, block.indexOf(']'))
    .replace(/\/\/[^\n]*/g, '') // 去行注释:否则「注释 + 换行 + 首项」整块被过滤掉
    .split(',')
    .map((s) => s.trim().replace(/^\.\.\./, ''))
    .filter((s) => /^[A-Za-z_$][\w$]*$/.test(s) && s !== 'bridges');
  ok(names.length >= 20, `白名单解析到 ${names.length} 个组`, names.join(','));

  // 判据升级(第二轮):白名单允许出现 update,但其 update 函数体内**不得写
  // mesh transform**,否则合并会破坏刚体动画。用与审计探针相同的提取逻辑复核。
  function extractUpdateBody(src) {
    const out = []; const re = /update\s*\([^)]*\)\s*\{/g; let m;
    while ((m = re.exec(src))) {
      let i = m.index + m[0].length; let depth = 1; const start = i;
      while (i < src.length && depth > 0) { const ch = src[i]; if (ch === '{') depth++; else if (ch === '}') depth--; i++; }
      out.push(src.slice(start, i - 1));
    }
    return out;
  }
  const TRANSFORM_PAT = /\.(rotation|position|scale|quaternion|matrix|matrixWorld)\s*(\.\s*[a-zA-Z]+\s*)?[-+*/]?=|\.lookAt\s*\(|\.setMatrixAt\s*\(|\.visible\s*=/;
  const FILES = {
    andonSystem: 'src/fx/andon-system.js', cctvSystem: 'src/fx/cctv-system.js',
    hvacSystem: 'src/fx/hvac-system.js', lightningSystem: 'src/fx/lightning-protection.js',
    lightingSystem: 'src/fx/lighting-system.js', paSystem: 'src/fx/pa-system.js',
    emsSystem: 'src/fx/ems-system.js', pvSystem: 'src/fx/pv-system.js',
    fasSystem: 'src/fx/fas-system.js', gdasSystem: 'src/fx/gdas-system.js',
    accessSystem: 'src/fx/access-control.js', emergencyPower: 'src/fx/emergency-power.js',
    roadTrafficSystem: 'src/fx/road-traffic.js', rwrsSystem: 'src/fx/rwrs-system.js',
    networkSystem: 'src/fx/network-system.js', powerNet: 'src/fx/power-net.js',
  };
  const offenders = [];
  const checked = [];
  for (const n of names) {
    const f = FILES[n];
    if (!f) continue;
    let src; try { src = read('../' + f); } catch { continue; }
    checked.push(n);
    const bodies = extractUpdateBody(src).join('\n');
    if (bodies && TRANSFORM_PAT.test(bodies)) offenders.push(n);
  }
  ok(checked.length >= 10, `对 ${checked.length} 个白名单系统做了 update 体核对`);
  ok(offenders.length === 0, '白名单内无「update 写 mesh transform」的系统',
    offenders.length ? offenders.join(',') : '全部仅写材质或无 update');
  // 反向自证:同一提取+检测逻辑对已知含刚体动画的系统必须检出,否则判据形同虚设
  for (const n of ['cctvSystem', 'roadTrafficSystem']) {
    const bodies = extractUpdateBody(read('../' + FILES[n])).join('\n');
    ok(TRANSFORM_PAT.test(bodies), `反向自证:${n} 的 update 含 transform 能被检出(判据非恒真)`);
  }
  for (const n of ['cctvSystem', 'roadTrafficSystem']) {
    ok(!names.includes(n), `有刚体动画的 ${n} 不在白名单`);
  }
  // 回归守卫:R2 曾把 ...bridges 写进白名单 —— 而过桥辊道 update 里直接写
  // gm.mesh.rotation.y(conveyor-bridge.js),合并会让辊子/在途玻璃静止。
  // 该文件注释本身记载过同类历史坑,属必须长期防复发的项。
  const bridgeSrc = read('../src/factory/equipment/conveyor-bridge.js');
  ok(TRANSFORM_PAT.test(extractUpdateBody(bridgeSrc).join('\n')),
    '过桥辊道 update 确实写 mesh transform(证实其不可合并)');
  ok(!/\.\.\.bridges/.test(block) && !/^\s*bridges,?\s*$/m.test(block),
    '白名单不得含 bridges(过桥辊道有刚体动画,曾在 R2 被误加入)');
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
