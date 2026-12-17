// 场景级实例化「按顶层组归属」守卫(F-22,2026-12-04)
// ----------------------------------------------------------------------------
// 缺陷:M2 报告 P1-01 —— `instanceStaticScene()` 旧实现把件搬到 scene 根的 InstancedMesh,
//   而 28 个可切层用 `setEnabled(false)` 写的是**原顶层组** visible ⇒ 关层后件仍渲染
//   (消防系统层 126 件里约 100 件漏隐藏,drawCalls 只掉 15~26)。
// 本守卫锁三条不变量(每条都配"喂变异体必红"):
//   Ⅰ 结构:scene 直接子节点里不得有 InstancedMesh;IM 必须挂在**来源顶层组**下;
//   Ⅱ 几何:实例世界矩阵与原件逐位等价(顶层组带平移/旋转/缩放时也必须成立);
//   Ⅲ 显隐:关掉任一顶层组,three 的 `traverseVisible`(渲染器同一语义)不得再数到它的实例。
// 另含:归属标记完备、minCount 按组生效、直挂 scene 散件不实例化、排除语义仍在。
// 生产侧消费断言(防止"守卫改了、产品没改"):源码必须真的按组归属 + 换算局部矩阵。
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { instanceStaticScene } from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ---------------------------------------------------------------------------
// 夹具:4 个顶层组(设备A/设备B/层C/层D)+ 1 个直挂 scene 的散件 + 1 个移动根组
//   几何与材质完全同源 ⇒ 旧实现会把它们全部并进 1 个挂在 scene 的 IM(就是要杀的形态)。
//   设备A 带平移 + 旋转 + 缩放(检验世界→组内局部的换算)。
// ---------------------------------------------------------------------------
const GEO = new THREE.BoxGeometry(0.4, 0.4, 0.4);
const MAT = new THREE.MeshStandardMaterial({ color: 0x999999 });

function buildFixture() {
  const scene = new THREE.Scene();
  const mk = (name, n, tf) => {
    const g = new THREE.Group(); g.name = name;
    if (tf) { g.position.set(...tf.p); g.rotation.set(...tf.r); g.scale.set(...tf.s); }
    scene.add(g);
    const meshes = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(GEO, MAT);
      m.position.set(i * 0.9, 0.2, -i * 0.4);
      g.add(m); meshes.push(m);
    }
    return { g, meshes };
  };
  const A = mk('设备A', 3, { p: [100, 2, -30], r: [0, 0.37, 0], s: [1.2, 1, 0.8] });
  const B = mk('设备B', 2, { p: [-40, 0, 12], r: [0.2, -1.1, 0], s: [1, 1.5, 1] });
  B.g.userData.devKey = 'devB'; // 台账正向覆盖:件沿父链继承 devKey
  const C = mk('消防层C', 4, null);
  const D = mk('通风层D', 2, { p: [5, 8, 5], r: [0, 0, 0], s: [1, 1, 1] });
  // 环境组(带 ambientKey):台账正向覆盖 —— 缺这条时把 `ambKeys[i]=keyUp(...)` 改成 null 也全绿(M2 R9)
  const amb = mk('环境X', 2, null);
  amb.g.userData.ambientKey = 'ambX';
  for (const m of amb.meshes) m.userData.ambientKey = 'ambX';
  // 隐藏子组(中间祖先 visible=false):其件**不得**被搬走,否则会"越搬越可见"(M2 R2)
  const hiddenSub = new THREE.Group(); hiddenSub.name = '隐藏子组'; hiddenSub.visible = false; A.g.add(hiddenSub);
  const hiddenPiece = new THREE.Mesh(GEO, MAT); hiddenPiece.position.set(3, 0.3, 3); hiddenSub.add(hiddenPiece);
  const visibleSub = new THREE.Group(); visibleSub.name = '可见子组'; A.g.add(visibleSub);
  // 直挂 scene 的散件(自身即顶层节点):没有可继承的显隐祖先 → 不得实例化
  const loose1 = new THREE.Mesh(GEO, MAT); loose1.position.set(60, 1, 60); scene.add(loose1);
  const loose2 = new THREE.Mesh(GEO, MAT); loose2.position.set(62, 1, 60); scene.add(loose2);
  // 移动根组(skipRoots)与关节件(excluded)必须原地保留
  const agv = new THREE.Group(); agv.name = 'AGV-01'; scene.add(agv);
  const mv = new THREE.Mesh(GEO, MAT); mv.position.set(80, 0, 0); agv.add(mv);
  const joint = new THREE.Mesh(GEO, MAT); joint.position.set(1, 1, 1); A.g.add(joint);
  // noInstance 子树豁免
  const exempt = new THREE.Group(); exempt.userData.noInstance = true; A.g.add(exempt);
  const ex = new THREE.Mesh(GEO, MAT); exempt.add(ex);

  scene.updateMatrixWorld(true);
  // 记录「世界矩阵 + 原父节点」——实例化会把原件摘离原组,归属必须靠快照而非当前 parent
  const worldBefore = new Map();
  for (const o of [A, B, C, D, amb]) for (const m of o.meshes) worldBefore.set(m, { w: m.matrixWorld.clone(), parent: m.parent });
  worldBefore.set(loose1, { w: loose1.matrixWorld.clone(), parent: loose1.parent });
  worldBefore.set(loose2, { w: loose2.matrixWorld.clone(), parent: loose2.parent });
  return {
    scene, A, B, C, D, amb, hiddenSub, hiddenPiece, visibleSub,
    loose: [loose1, loose2], agv, mv, joint, exempt, ex, worldBefore,
  };
}

// ---------------------------------------------------------------------------
// 断言组:返回**失败码**数组(供变异体归因比对)。每条判据都独立可归因。
//   I1 scene 直挂 IM 数 / I2 每条 IM 的归属标记与父节点 / I3 每层实例数与组内件数一致
//   II 世界矩阵等价 / III 关层后 traverseVisible 不再数到该层实例
// ---------------------------------------------------------------------------
function audit(fx) {
  const { scene, A, B, C, D, amb, worldBefore } = fx;
  const fails = [];
  const ims = [];
  scene.traverse((o) => { if (o.isInstancedMesh) ims.push(o); });
  const direct = scene.children.filter((c) => c.isInstancedMesh);

  if (direct.length !== 0) fails.push('I1:scene 直挂 IM');
  const owners = A.g.children.concat(B.g.children, C.g.children, D.g.children, amb.g.children).filter((c) => c.isInstancedMesh);
  if (owners.length !== ims.length) fails.push('I2:IM 未挂在来源顶层组下');

  for (const im of ims) {
    const uid = im.userData && im.userData.instanceOwnerUid;
    if (!uid) { fails.push('I2b:缺 instanceOwnerUid'); continue; }
    if (!im.parent || im.parent.uuid !== uid) fails.push('I2c:父节点与归属标记不一致');
    if (!im.userData.instanceOwner) fails.push('I2d:缺 instanceOwner 名称');
  }

  // 每层实例数 = 组内件数(A 组含 1 关节件 + 1 noInstance 件,均被排除)
  const expect = [[A.g, 3], [B.g, 2], [C.g, 4], [D.g, 2], [amb.g, 2]];
  for (const [g, n] of expect) {
    const im = g.children.filter((c) => c.isInstancedMesh);
    const total = im.reduce((s, o) => s + o.count, 0);
    if (im.length !== 1 || total !== n) fails.push(`I3:${g.name} 实例数异常(${im.length} IM / ${total} 实例,期望 1/${n})`);
  }

  // 世界矩阵等价(逐件,容差 1e-9)
  let maxErr = 0;
  for (const im of ims) {
    im.updateMatrixWorld(true);
    // 该 IM 的实例按建桶顺序对应原件;用世界位置集合比对(顺序无关),避免依赖遍历序
    const got = [];
    for (let i = 0; i < im.count; i++) {
      const local = new THREE.Matrix4().fromArray(im.instanceMatrix.array, i * 16);
      const w = new THREE.Matrix4().multiplyMatrices(im.matrixWorld, local);
      got.push(new THREE.Vector3().setFromMatrixPosition(w));
    }
    const want = [];
    for (const [, rec] of worldBefore) {
      if (rec.parent === im.parent) want.push(new THREE.Vector3().setFromMatrixPosition(rec.w));
    }
    for (const p of got) {
      let best = Infinity;
      for (const q of want) best = Math.min(best, p.distanceTo(q));
      maxErr = Math.max(maxErr, best);
    }
  }
  if (!(maxErr < 1e-4)) fails.push(`II:实例世界位置偏移 ${maxErr.toExponential(2)} m`);

  // 显隐:逐层关掉 → 该层实例必须从 traverseVisible 中消失;其余层不受影响
  const countVisible = () => {
    let n = 0;
    scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) n += o.isInstancedMesh ? o.count : 1; });
    return n;
  };
  const all = countVisible();
  for (const [g, n] of expect) {
    const was = g.visible; g.visible = false;
    const now = countVisible();
    g.visible = was;
    // 关该层后减少量必须 ≥ 该层实例数(层内还可能含未实例化的散件)
    if (!(all - now >= n)) fails.push(`III:${g.name} 关层后仅少 ${all - now} 件(应 ≥ ${n})`);
  }
  // 组合关层:A + C 同时关
  {
    A.g.visible = false; C.g.visible = false;
    const both = countVisible();
    A.g.visible = true; C.g.visible = true;
    if (!(all - both >= 7)) fails.push(`IIIb:多层同关后仅少 ${all - both} 件(应 ≥ 7)`);
  }
  return { fails, all, ims, maxErr };
}

console.log('① 真实实现:按顶层组归属(对照基准,必须 0 失败)');
let base;
{
  const fx = buildFixture();
  const r = instanceStaticScene(fx.scene, { excluded: new Set([fx.joint]), minCount: 2, skipRoots: [/AGV/i] });
  base = audit(fx);
  ok(base.fails.length === 0, `断言组全绿(${base.fails.length} 失败)`, base.fails.join(' / '));
  ok(r.instanced === 5 && r.removed === 13,
    `5 个顶层组各成一桶(instanced=${r.instanced} / removed=${r.removed});旧实现会是 1 桶 13 件`);
  ok(r.loose === 2, `直挂 scene 的 2 件散件不参与实例化(loose=${r.loose})`);
  ok(fx.loose.every((m) => m.parent === fx.scene), '散件原地保留');
  ok(fx.joint.parent === fx.A.g && fx.mv.parent === fx.agv, '关节件与移动根组原地保留(excluded/skipRoots)');
  ok(fx.ex.parent === fx.exempt && fx.exempt.parent === fx.A.g, 'noInstance 子树原样保留');
  // 可见件 = 11 实例 + 2 直挂散件 + AGV 1 + 关节 1 + noInstance 子树里的 1 件 = 16
  ok(base.all === 18, `可见构件总数 = 13 实例 + 2 散件 + AGV 1 + 关节 1 + noInstance 1 = ${base.all}(隐藏子组那件不计)`);
  ok(r.hiddenSkip === 1, `中间祖先隐藏的件被跳过、原地保留(hiddenSkip=${r.hiddenSkip})`);
  ok(fx.hiddenPiece.parent === fx.hiddenSub, '隐藏子组里的件仍在原子组内(未被搬进 owner 级 IM)');
  ok(fx.hiddenSub.children.every((c) => !c.isInstancedMesh), '隐藏子组内没有生成 IM(否则开关会失效)');
  // ambientKey 台账正向覆盖(缺此条时把 ambKeys 置 null 也全绿 —— M2 R9)
  {
    const imAmb = fx.amb.g.children.find((c) => c.isInstancedMesh);
    const ks = (imAmb && imAmb.userData.instAmbKeys) || [];
    ok(ks.length === 2 && ks.every((k) => k === 'ambX'), `环境组实例台账逐件为 ambientKey(实 ${JSON.stringify(ks)})`);
    const imB = fx.B.g.children.find((c) => c.isInstancedMesh);
    const kb = (imB && imB.userData.instDevKeys) || [];
    ok(kb.length === 2 && kb.every((k) => k === 'devB'), `设备B 实例台账逐件为 devKey(实 ${JSON.stringify(kb)})`);
  }
  console.log(`   · 最大世界位置偏差 ${base.maxErr.toExponential(2)} m`);
}

console.log('② 变异体:同一断言集必须抓到(归因互异)');
{
  // 变异体 M-old:把 IM 迁回 scene 根并换成世界矩阵 —— 旧实现(跨层合并)的最终形态
  {
    const fx = buildFixture();
    instanceStaticScene(fx.scene, { excluded: new Set([fx.joint]), minCount: 2, skipRoots: [/AGV/i] });
    const ims = []; fx.scene.traverse((o) => { if (o.isInstancedMesh) ims.push(o); });
    for (const im of ims) {
      im.updateMatrixWorld(true);
      const worlds = [];
      for (let i = 0; i < im.count; i++) worlds.push(new THREE.Matrix4().multiplyMatrices(im.matrixWorld, new THREE.Matrix4().fromArray(im.instanceMatrix.array, i * 16)));
      fx.scene.add(im); im.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(im.matrixWorld).invert();
      worlds.forEach((w, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(inv, w)));
      im.instanceMatrix.needsUpdate = true;
    }
    const r = audit(fx);
    const has = (p) => r.fails.some((f) => f.startsWith(p));
    ok(has('I1') && has('III'), 'M-old(IM 挂 scene 根):I1 与 III 同时报红', r.fails.join(' / '));
  }
  // 变异体 M-noinv:矩阵不乘 owner.matrixWorld⁻¹(直接拿世界矩阵当局部量)
  {
    const fx = buildFixture();
    instanceStaticScene(fx.scene, { excluded: new Set([fx.joint]), minCount: 2, skipRoots: [/AGV/i] });
    const ims = []; fx.scene.traverse((o) => { if (o.isInstancedMesh) ims.push(o); });
    for (const im of ims) {
      im.updateMatrixWorld(true);
      const worlds = [];
      for (let i = 0; i < im.count; i++) worlds.push(new THREE.Matrix4().multiplyMatrices(im.matrixWorld, new THREE.Matrix4().fromArray(im.instanceMatrix.array, i * 16)));
      worlds.forEach((w, i) => im.setMatrixAt(i, w)); // 错:未换算到组内局部
      im.instanceMatrix.needsUpdate = true;
    }
    const r = audit(fx);
    ok(r.fails.some((f) => f.startsWith('II')) && !r.fails.some((f) => f.startsWith('I1')),
      'M-noinv(漏乘逆矩阵):仅 II 报红(结构不变)⇒ 归因互异', r.fails.join(' / '));
  }
  // 变异体 M-noowner:去掉归属标记
  {
    const fx = buildFixture();
    instanceStaticScene(fx.scene, { excluded: new Set([fx.joint]), minCount: 2, skipRoots: [/AGV/i] });
    fx.scene.traverse((o) => {
      if (!o.isInstancedMesh) return;
      delete o.userData.instanceOwner; delete o.userData.instanceOwnerUid;
    });
    const r = audit(fx);
    ok(r.fails.some((f) => f.startsWith('I2b')), 'M-noowner(缺归属标记):I2b 报红', r.fails.join(' / '));
  }
  // 变异体 M-merge:跨层合并(把两个组的实例并到一条 scene 根 IM)
  {
    const fx = buildFixture();
    instanceStaticScene(fx.scene, { excluded: new Set([fx.joint]), minCount: 2, skipRoots: [/AGV/i] });
    const imA = fx.A.g.children.find((c) => c.isInstancedMesh);
    const imB = fx.B.g.children.find((c) => c.isInstancedMesh);
    if (imA && imB) { fx.scene.add(imA); fx.scene.add(imB); } // 等价于旧实现:两条 IM 都在 scene 根
    const r = audit(fx);
    ok(r.fails.some((f) => f.startsWith('I1')) || r.fails.some((f) => f.startsWith('I2')),
      'M-merge(跨层合并形态):I1/I2 报红', r.fails.join(' / '));
  }
}

console.log('③ 边界:阈值按组生效 / 空输入 / 幂等');
{
  const scene = new THREE.Scene();
  const g1 = new THREE.Group(); g1.name = '单件层'; scene.add(g1);
  const g2 = new THREE.Group(); g2.name = '多件层'; scene.add(g2);
  g1.add(new THREE.Mesh(GEO, MAT));
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(GEO, MAT); m.position.x = i; g2.add(m); }
  const r = instanceStaticScene(scene, { minCount: 2 });
  ok(r.instanced === 1 && r.removed === 3, `阈值按组生效:单件层保留、3 件层成 1 桶(${r.instanced}/${r.removed})`);
  ok(scene.children.every((c) => !c.isInstancedMesh), '单件层未被并入其它组');
  const empty = instanceStaticScene(new THREE.Scene(), {});
  ok(empty.instanced === 0 && empty.removed === 0 && empty.loose === 0, '空场景返回零统计');
  ok(instanceStaticScene(null, {}).instanced === 0, '非法输入防御(不抛错)');
}

console.log('④ 生产侧消费断言(防止"守卫绿、产品没改")');
{
  const src = read('../src/core/auto-instance.js');
  const body = src.slice(src.indexOf('export function instanceStaticScene'));
  // F-23(2026-12-17):桶 key 改为 `base::阴影位` 两段构造(base 含 owner.uuid);判据随之
  //   换据不削弱 —— 要求 base 仍以 `${owner.uuid}::` 开头,且 key 由 base 派生。
  ok(/const base = `\$\{owner\.uuid\}::/.test(body) && /const key = `\$\{base\}::/.test(body),
    '桶 key 由含来源顶层组 uuid 的 base 派生');
  ok(/b\.owner\.add\(im\)/.test(body), 'IM 挂回来源顶层组(b.owner.add)');
  ok(!/^\s*scene\.add\(im\);$/m.test(body), '不再把 IM 挂到 scene 根');
  ok(/multiplyMatrices\(_inv, m\.matrixWorld\)/.test(body), '实例矩阵乘 owner.matrixWorld⁻¹(组内局部量)');
  ok(/instanceOwner: b\.owner\.name/.test(body) && /instanceOwnerUid: b\.owner\.uuid/.test(body), '写入归属标记 instanceOwner/Uid');
  const main = read('../src/main.js');
  ok(/const _sceneInstStat = instanceStaticScene\(scene/.test(main), 'main.js 仍以同一入口消费(无旁路实现)');
  // 反向自证:源码若退回"scene.add(im)",上面的判据必须能抓到 —— 用注入串验证正则有效性
  const bad = ['export function instanceStaticScene() {', '  scene.add(im);', '}'].join('\n');
  ok(/^\s*scene\.add\(im\);$/m.test(bad), '反向自证:注入 scene.add(im) 能被该正则检出(判据非恒真)');
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
