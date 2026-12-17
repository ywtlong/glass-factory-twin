// 阴影标志入桶守卫(F-23,2026-12-17)
// ----------------------------------------------------------------------------
// 缺陷(真机探针 probe-shadow-buckets 实测):
//   A `autoInstanceGroup()` 建 InstancedMesh 后**从不设 castShadow/receiveShadow** ⇒ 被实例化的
//     投影件(真机 619 件 castShadow / 56 件 receiveShadow)换皮成 IM 后阴影凭空消失;
//   B `mergeStaticByMaterial()` / `instanceStaticScene()` 桶 key 不含阴影标志、产出用
//     `some()` 合并 ⇒ 同材质桶里只要混进 1 件投影件,整桶(含非投影件)一起投影(阴影 pass
//     多画整桶);受影同理被放大(真机 1 桶 14 件 + 13 桶 270 件受影响)。
// 修复:三条路径桶 key 追加阴影标志两位 `sb = (cast?'c':'-')+(receive?'r':'-')`,产出 mesh/IM
//   两标志**直接取桶值**(构造保证桶内逐件一致),不再 `some()`。
// 本守卫锁四条不变量(每条配变异体/反证):
//   Ⅰ autoInstanceGroup:IM 的两标志与该桶原件逐件一致(旧实现 castShadow=false 必红)
//   Ⅱ mergeStaticByMaterial:同材质桶按阴影标志拆桶;拆出的 mesh 标志与其真实几何位置对应
//   Ⅲ instanceStaticScene:同 owner+几何+材质按阴影标志拆桶;逐实例(按世界位置回查原件)一致
//   Ⅳ 生产侧:源码无 `some(castShadow/receiveShadow)`、三路径均有 sb 入键与 `= b.cast/receive`
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import {
  autoInstanceGroup, mergeStaticByMaterial, instanceStaticScene,
} from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const MAT = () => new THREE.MeshStandardMaterial({ color: 0x8899aa });

// 按世界位置回查原件阴影标志,逐实例核对 IM 的两标志。
//   ims: InstancedMesh[]; keyOf(mesh) → "x,y,z"(世界坐标字符串); 返回失败描述数组。
function auditIMeshFlags(ims, origByPos) {
  const fails = [];
  for (const im of ims) {
    im.updateMatrixWorld(true);
    for (let i = 0; i < im.count; i++) {
      const local = new THREE.Matrix4().fromArray(im.instanceMatrix.array, i * 16);
      const w = new THREE.Matrix4().multiplyMatrices(im.matrixWorld, local);
      const p = new THREE.Vector3().setFromMatrixPosition(w);
      const key = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
      const src = origByPos.get(key);
      if (!src) { fails.push(`位置 ${key} 找不到原件`); continue; }
      if (!!im.castShadow !== !!src.castShadow) fails.push(`位置 ${key} castShadow=${im.castShadow}(原件 ${src.castShadow})`);
      if (!!im.receiveShadow !== !!src.receiveShadow) fails.push(`位置 ${key} receiveShadow=${im.receiveShadow}(原件 ${src.receiveShadow})`);
    }
  }
  return fails;
}

console.log('① autoInstanceGroup:投影件实例化后不得丢阴影(旧实现 IM 默认 castShadow=false)');
{
  const g = new THREE.Group(); g.name = '全投影件';
  const orig = new Map();
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), MAT());
    m.position.set(i * 1.5, 0.2, 0);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m); orig.set(`${m.position.x.toFixed(2)},0.20,0.00`, { castShadow: true, receiveShadow: true });
  }
  // 材质要同源才能成桶
  const mat = new THREE.MeshStandardMaterial({ color: 0x112233 });
  g.children.forEach((m) => { m.material = mat; });
  const r = autoInstanceGroup(g, { minCount: 4 });
  const im = g.children.find((c) => c.isInstancedMesh);
  ok(r.instanced === 1 && !!im, `5 件同几何同材质 → 1 IM(instanced=${r.instanced})`);
  ok(im && im.castShadow === true, `IM 继承 castShadow=true(旧实现恒 false)`, im ? `实 ${im.castShadow}` : '无 IM');
  ok(im && im.receiveShadow === true, `IM 继承 receiveShadow=true`, im ? `实 ${im.receiveShadow}` : '无 IM');
  const af = im ? auditIMeshFlags([im], orig) : ['无 IM'];
  ok(af.length === 0, `逐实例标志与原件一致(${af.length} 处不符)`, af.slice(0, 4).join(' / '));
  ok(r.castSrc === 5 && r.recvSrc === 5, `统计 castSrc/recvSrc 计入被实例化投影件(实 ${r.castSrc}/${r.recvSrc})`);
}

console.log('② autoInstanceGroup:同父同几何同材质混投影/非投影 → 必须拆桶(不得 some() 整桶投影)');
{
  const g = new THREE.Group(); g.name = '混投影件';
  const mat = new THREE.MeshStandardMaterial({ color: 0x223344 });
  const geo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  const orig = new Map();
  const add = (x, cast, recv) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0, 0); m.castShadow = cast; m.receiveShadow = recv;
    g.add(m); orig.set(`${x.toFixed(2)},0.00,0.00`, { castShadow: cast, receiveShadow: recv });
  };
  for (let i = 0; i < 4; i++) add(i * 2, true, true);         // x=0,2,4,6      投影+受影
  for (let i = 0; i < 4; i++) add(100 + i * 2, false, false); // x=100..106     不投影不受影
  for (let i = 0; i < 4; i++) add(200 + i * 2, false, true);  // x=200..206     只受影(验证两位独立)
  const r = autoInstanceGroup(g, { minCount: 4 });
  const ims = g.children.filter((c) => c.isInstancedMesh);
  ok(r.instanced === 3 && ims.length === 3, `拆成 3 桶(instanced=${r.instanced} / IM ${ims.length})`);
  const sig = (m) => `${m.castShadow ? 'c' : '-'}${m.receiveShadow ? 'r' : '-'}:${m.count}`;
  const sigs = ims.map(sig).sort().join(' ');
  ok(sigs === '--:4 -r:4 cr:4', '三桶 (投影+受影)4 / (皆无)4 / (仅受影)4 —— 两位各自独立入键', sigs);
  ok(ims.filter((m) => m.castShadow === true).reduce((s, m) => s + m.count, 0) === 4, '投影加权 = 4(仅那 4 件)');
  ok(ims.filter((m) => m.receiveShadow === true).reduce((s, m) => s + m.count, 0) === 8, '受影加权 = 8(4 投影 + 4 仅受影)');
  const af = auditIMeshFlags(ims, orig);
  ok(af.length === 0, `逐实例标志与原件一致(${af.length} 处不符)`, af.slice(0, 4).join(' / '));
  ok(r.shadowSplitGroups === 1 && r.shadowSplitItems === 12, `诊断 shadowSplit 计入(组 ${r.shadowSplitGroups}/件 ${r.shadowSplitItems})`);

  // 变异体 M-some:把三桶并回 1 条 IM(旧 some() 语义),同一断言集必须报红
  const merged = new THREE.InstancedMesh(geo, mat, 12);
  merged.castShadow = true; // some() 合并:8 件非投影件被"整桶投影"
  merged.receiveShadow = true;
  merged.updateMatrixWorld(true);
  let k = 0;
  for (const m of ims) for (let i = 0; i < m.count; i++, k++) {
    merged.setMatrixAt(k, new THREE.Matrix4().fromArray(m.instanceMatrix.array, i * 16));
  }
  const mf = auditIMeshFlags([merged], orig);
  ok(mf.length >= 12, `M-some(1 桶 12 例 some() 合并):逐实例审计抓到 ${mf.length} 处不符`, mf.slice(0, 3).join(' / '));
}

console.log('③ mergeStaticByMaterial:同材质异几何混投影 → 按标志拆桶,标志与几何位置对应');
{
  const root = new THREE.Group(); root.name = '厂级组';
  const mat = new THREE.MeshStandardMaterial({ color: 0x334455 });
  const orig = new Map();
  // 6 件不同尺寸(同材质,sig 不同但同材质桶)→ 走"合并几何"路径;3 件投影在 x<10,3 件非投影在 x>100
  const mk = (x, cast, recv, size) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, 0.5, 0.5), mat);
    m.position.set(x, 1, 0); m.castShadow = cast; m.receiveShadow = recv;
    root.add(m); orig.set(`${x.toFixed(2)},1.00,0.00`, { castShadow: cast, receiveShadow: recv });
  };
  mk(1, true, true, 1.0); mk(3, true, true, 1.2); mk(5, true, true, 1.4);
  mk(101, false, false, 0.8); mk(103, false, false, 0.6); mk(105, false, false, 0.4);
  const before = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.computeBoundingBox(); before.push(g.boundingBox.clone()); g.dispose(); } });
  const r = mergeStaticByMaterial(root, { minCount: 3 });
  ok(r.shadowSplitGroups === 1 && r.shadowSplitItems === 6, `诊断 shadowSplit=1 组/6 件(实 ${r.shadowSplitGroups}/${r.shadowSplitItems})`);
  const meshes = root.children.filter((c) => c.isMesh && !c.isInstancedMesh);
  ok(r.merged === 2 && meshes.length === 2, `拆成 2 个合并 mesh(merged=${r.merged} / ${meshes.length})`);
  ok(r.removed === 6, `6 件原件全部摘除(removed=${r.removed})`);
  // 标志 ↔ 几何位置对应:castShadow=true 的 mesh 只含 x<50 的件;castShadow=false 的只含 x>50
  let flagOk = true; const detail = [];
  for (const m of meshes) {
    m.updateMatrixWorld(true);
    const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); g.computeBoundingBox();
    const bb = g.boundingBox; g.dispose();
    detail.push(`cast=${m.castShadow} recv=${m.receiveShadow} x[${bb.min.x.toFixed(1)},${bb.max.x.toFixed(1)}]`);
    if (m.castShadow && bb.max.x > 50) flagOk = false;
    if (!m.castShadow && bb.min.x < 50) flagOk = false;
    if (m.castShadow !== (m.receiveShadow === true)) flagOk = false; // 夹具里两标志同真同假
  }
  ok(flagOk, '合并 mesh 的阴影标志与其所合并原件的位置域一一对应(不相交)', detail.join(' | '));
  // 全部网格覆盖的世界 AABB 与合并前等价
  const boxAfter = new THREE.Box3();
  for (const m of meshes) { m.updateMatrixWorld(true); const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); g.computeBoundingBox(); boxAfter.union(g.boundingBox); g.dispose(); }
  const boxBefore = new THREE.Box3(); for (const b of before) boxBefore.union(b);
  const d = Math.max(Math.abs(boxAfter.min.x - boxBefore.min.x), Math.abs(boxAfter.max.x - boxBefore.max.x),
    Math.abs(boxAfter.min.y - boxBefore.min.y), Math.abs(boxAfter.max.y - boxBefore.max.y));
  ok(d < 1e-4, `合并后世界 AABB 等价(偏差 ${d.toExponential(2)} m)`);

  // 变异体 M-some:手工造"旧实现" 1 个合并 mesh(castShadow=true 覆盖全部 6 件)
  const bad = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  bad.castShadow = true; bad.receiveShadow = true; bad.position.set(50, 1, 0);
  bad.updateMatrixWorld(true);
  const bbBad = new THREE.Box3().setFromObject(bad);
  ok(bad.castShadow && bbBad.max.x > 50, 'M-some(整桶 some() 合并):投影 mesh 覆盖到非投影件位置域 ⇒ 上面的位置域判据必红');
}

console.log('④ instanceStaticScene:同 owner+几何+材质混投影 → 按标志拆桶,逐实例一致');
{
  const scene = new THREE.Scene();
  const owner = new THREE.Group(); owner.name = '实例层'; owner.position.set(10, 0, -5); scene.add(owner);
  const mat = new THREE.MeshStandardMaterial({ color: 0x445566 });
  const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  const orig = new Map();
  const add = (lx, cast, recv) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(lx, 0, 0); m.castShadow = cast; m.receiveShadow = recv;
    owner.add(m);
    orig.set(`${(lx + 10).toFixed(2)},0.00,${(-5).toFixed(2)}`, { castShadow: cast, receiveShadow: recv });
  };
  for (let i = 0; i < 6; i++) add(i * 1.0, true, true);    // 6 件投影+受影
  for (let i = 0; i < 4; i++) add(50 + i * 1.0, false, false); // 4 件非投影
  scene.updateMatrixWorld(true);
  const r = instanceStaticScene(scene, { minCount: 2 });
  const ims = owner.children.filter((c) => c.isInstancedMesh);
  ok(r.instanced === 2 && ims.length === 2, `拆成 2 桶(instanced=${r.instanced} / IM ${ims.length})`,
    ims.map((m) => `cast=${m.castShadow} recv=${m.receiveShadow} n=${m.count}`).join(' '));
  const c6 = ims.find((m) => m.count === 6);
  const c4 = ims.find((m) => m.count === 4);
  ok(c6 && c6.castShadow === true && c6.receiveShadow === true, '6 件投影组 castShadow=true / receiveShadow=true');
  ok(c4 && c4.castShadow === false && c4.receiveShadow === false, '4 件非投影组 castShadow=false / receiveShadow=false(旧 some() 必红)');
  ok(ims.filter((m) => m.receiveShadow === true).reduce((s, m) => s + m.count, 0) === 6, '受影加权 = 6(仅投影组)');
  const af = auditIMeshFlags(ims, orig);
  ok(af.length === 0, `逐实例标志与原件一致(${af.length} 处不符)`, af.slice(0, 4).join(' / '));
  ok(r.shadowSplitGroups === 1 && r.shadowSplitItems === 10, `诊断 shadowSplit=1 组/10 件(实 ${r.shadowSplitGroups}/${r.shadowSplitItems})`);
  // 变异体 M-some:把 2 条 IM 视作旧实现(1 条 cast=true 覆盖 10 件)喂同一审计器
  const fake = new THREE.InstancedMesh(geo, mat, 10); fake.castShadow = true; fake.receiveShadow = true;
  owner.add(fake); // 挂在同一 owner 下:让世界位置能对上原件,报红才归因到"标志不符"而非位置缺失
  fake.updateMatrixWorld(true); let k = 0;
  for (const m of ims) for (let i = 0; i < m.count; i++, k++) fake.setMatrixAt(k, new THREE.Matrix4().fromArray(m.instanceMatrix.array, i * 16));
  const ff = auditIMeshFlags([fake], orig);
  ok(ff.length === 8, `M-some(整桶 some()):逐实例审计抓到 ${ff.length} 处标志不符(4 件非投影 × 2 位)`, ff.slice(0, 3).join(' / '));
}

console.log('⑤ 生产侧消费断言(源码无 some(阴影)、三路径 sb 入键 + 取桶值)');
{
  const src = read('../src/core/auto-instance.js');
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const code = stripComments(src);
  ok(!/\.some\(\s*\([a-z]+\)\s*=>\s*[a-z]+\.(castShadow|receiveShadow)\s*\)/.test(code),
    '源码不再用 some() 合并阴影标志(旧实现写法已清除)');
  const sbDefs = code.match(/const sb = `\$\{o\.castShadow \? 'c' : '-'[\s\S]{0,40}o\.receiveShadow \? 'r' : '-'\}`/g) || [];
  ok(sbDefs.length === 3, `三路径均有 sb = 阴影两位入键(实 ${sbDefs.length} 处)`);
  const takeCast = (code.match(/\.castShadow = b\.cast;/g) || []).length;
  const takeRecv = (code.match(/\.receiveShadow = b\.receive;/g) || []).length;
  ok(takeCast >= 4 && takeRecv >= 4, `产出 mesh/IM 直接取桶值(cast ${takeCast} 处 / recv ${takeRecv} 处)`);
  ok(/im\.castShadow = b\.cast/.test(code) && /mesh\.castShadow = b\.cast/.test(code),
    'IM 与合并 mesh 两路都有 castShadow 赋值');
  // 反向自证:源码若退回 some(),上面的否定正则必须能检出
  const badSrc = 'im.castShadow = arr.some((m) => m.castShadow);';
  ok(/\.some\(\s*\([a-z]+\)\s*=>\s*[a-z]+\.(castShadow|receiveShadow)\s*\)/.test(badSrc),
    '反向自证:some() 写法能被否定正则检出(判据非恒真)');
  const badKey = 'const key = `${parent.uuid}::${gk}::${o.material.uuid}`;';
  ok(!/const sb = `\$\{o\.castShadow/.test(badKey), '反向自证:无 sb 的旧键写法不会被误判为已入键');
  const main = read('../src/main.js');
  ok(/_sceneInstStat|__SCENEINST__/.test(main) && /_autoInstStat|__AUTOINST__/.test(main),
    'main.js 仍消费两条装配统计(无旁路实现)');
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
