// 拾取候选筛选与包围球粗筛（DT-206）· node 直测守卫
// 运行：node scripts/test-pick-bvh.mjs
// ---------------------------------------------------------------------------
// ⚠ 变异体执行方式的教训（本轮真踩，代价 = 进程爆到 548 个）：
//   首版实现是「把变异体写进 src/core/pick-bvh.js → 起子进程跑本守卫 → 再写回原文」。
//   但子进程跑的还是**同一个脚本**，它又去写变异体、又起子进程……递归爆炸，
//   而且每个子进程都可能把变异体留在源文件里（实测源文件被灌进 107 行残留）。
//   正确形态 = **不碰源文件**：把变异后的源码写到临时目录，以参数传给一个"只看该文件"的子进程
//   （`--mutant-file`），子进程只跑只读断言、绝不写文件、也绝不再派生进程。
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src/core/pick-bvh.js');
// 变异体模式：从 --mutant-file 指定的副本导入被测模块（只读，不写任何文件）
const mutantArgIdx = process.argv.indexOf('--mutant-file');
const MUTANT_FILE = mutantArgIdx > 0 ? process.argv[mutantArgIdx + 1] : null;
// 变异体副本里的 `import './pick-proxy.js'` 必须同样能解析 ⇒ 副本必须落在 src/core/ 同级目录，
//   不能放系统 temp（Windows 下 node 还会把 /tmp 解析成 C:\tmp，直接 ENOENT —— 本轮踩过）。
//   合并的方式是「同一目录 + 不同文件名」，用完即删，全程不碰工作区源码。
const MOD = MUTANT_FILE
  ? await import(pathToFileURL(MUTANT_FILE).href)
  : await import(pathToFileURL(SRC).href);
const { BVH_SPEC, collectPickCandidates, cullBySphere, pickWithBvh, isVisibleDeep, worldSphere, invalidateSphereCache, sphereCacheStats } = MOD;

let pass = 0;
let fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.error(`  ✗ ${name}${extra !== undefined ? `  (got: ${JSON.stringify(extra)})` : ''}`); }
}
function eq(a, b, name) { ok(a === b, name, { got: a, want: b }); }

// ---------- 最小 Object3D 桩（不引 three；只实现被测代码真实读到的字段） ----------
function identityMatrix() {
  return { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
}

function mkMesh(name, sphere, extra = {}) {
  const geo = {
    boundingSphere: sphere ? { center: { x: 0, y: 0, z: 0 }, radius: sphere.r } : null,
    computeBoundingSphere() { /* 桩：调用后仍无球（模拟无几何球的构件） */ },
  };
  return {
    name, isMesh: true, visible: true, children: [], parent: null,
    geometry: geo, userData: {},
    matrixWorld: {
      elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0,
        sphere ? sphere.x : 0, sphere ? sphere.y : 0, sphere ? sphere.z : 0, 1],
    },
    ...extra,
  };
}
function mkGroup(name, extra = {}) {
  return { name, isGroup: true, visible: true, children: [], parent: null, userData: {}, ...extra };
}
function attach(parent, kid) { kid.parent = parent; parent.children.push(kid); return kid; }
function traverse(root, fn) {
  fn(root);
  for (const c of root.children || []) traverse(c, fn);
}
function mkRay(ox, oy, oz, dx, dy, dz) {
  const len = Math.hypot(dx, dy, dz) || 1;
  return { origin: { x: ox, y: oy, z: oz }, direction: { x: dx / len, y: dy / len, z: dz / len } };
}
// Raycaster 桩：对每个目标对象做「球是否被射线穿过」判定，命中距离 = 进入点
function mkRaycaster(ray) {
  const calls = [];
  return {
    calls,
    intersectObjects(objs, recursive) {
      calls.push({ n: objs.length, recursive: !!recursive });
      const hits = [];
      for (const o of objs) {
        traverse(o, (m) => {
          if (m.isMesh !== true || m.visible === false) return;
          const bs = m.geometry && m.geometry.boundingSphere;
          if (!bs) return;
          const e = m.matrixWorld.elements;
          const px = e[12] - ray.origin.x, py = e[13] - ray.origin.y, pz = e[14] - ray.origin.z;
          const proj = px * ray.direction.x + py * ray.direction.y + pz * ray.direction.z;
          const perp2 = (px * px + py * py + pz * pz) - proj * proj;
          if (perp2 > bs.radius * bs.radius) return;
          const d = proj - Math.sqrt(Math.max(0, bs.radius * bs.radius - perp2));
          if (d < 0) return;
          hits.push({ object: m, distance: d, point: { x: 0, y: 0, z: 0 } });
        });
      }
      hits.sort((a, b) => a.distance - b.distance);
      return hits;
    },
  };
}

console.log(`拾取候选筛选与包围球粗筛 · node 直测（DT-206）${MUTANT_FILE ? '【变异体】' : ''}`);

// ---------- Ⅰ 候选收集 ----------
{
  const scene = { children: [] };
  const devA = mkGroup('devA'); devA.userData.devKey = 'cutting';
  const m1 = attach(devA, mkMesh('m1', { x: 0, y: 0, z: 0, r: 1 }));
  const lyr = attach(devA, mkGroup('LOD1'));
  const m2 = attach(lyr, mkMesh('m2', { x: 2, y: 0, z: 0, r: 1 }));
  scene.children.push(devA);
  const cands = collectPickCandidates(scene.children);
  eq(cands.length, 2, 'Ⅰ 候选数 = 2（组不算、Mesh 算）');
  ok(cands.includes(m1) && cands.includes(m2), 'Ⅰ 深层 Mesh 也被收到（递归遍历）');

  lyr.visible = false;
  const vis = cands.filter(isVisibleDeep);
  eq(vis.length, 1, 'Ⅰ 中间层组隐藏 ⇒ 子件被判不可见（只判自身 visible 会漏）');
  ok(vis[0] === m1, 'Ⅰ 留下的正是未被隐藏那个');
  lyr.visible = true;

  const skipAll = collectPickCandidates(scene.children, { filter: (o) => o.name !== 'devA' });
  eq(skipAll.length, 0, 'Ⅰ filter 命中根 ⇒ 整棵子树跳过（不是只跳过根自身）');

  const dup = collectPickCandidates([devA, devA]);
  eq(dup.length, 2, 'Ⅰ 重复根去重（不重复计数）');

  eq(collectPickCandidates([]).length, 0, 'Ⅰ 空 roots ⇒ 空候选（不抛错、不返回 null）');
}

// ---------- Ⅰ-b 可拾取类型集必须与 Raycaster 一致（2026-12-07 静默漏拾修复） ----------
//   产品改前三处拾取走 `intersectObjects(scene.children, true)`，它对 Line / LineSegments /
//   Points / Sprite 同样命中。首版只收 isMesh ⇒ 线框类构件（片轮廓 / 绿色安全通道 /
//   厂区布局标识层）从候选集里集体消失：点击不弹辨识卡，其余全"正常"，无任何报错。
{
  const mk = (name, flags) => ({
    name, visible: true, children: [], parent: null, userData: {}, ...flags,
    geometry: { boundingSphere: { center: { x: 0, y: 0, z: 0 }, radius: 1 }, computeBoundingSphere() {} },
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  });
  const mesh = mk('m', { isMesh: true });
  const line = mk('l', { isLine: true });
  const segs = mk('ls', { isLineSegments: true });
  const pts = mk('p', { isPoints: true });
  const sprite = mk('s', { isSprite: true });
  const plain = mk('plain', {});
  const got = collectPickCandidates([mesh, line, segs, pts, sprite, plain]);
  eq(got.length, 5, 'Ⅰ-b Mesh/Line/LineSegments/Points/Sprite 都进候选（与 Raycaster 命中集一致）');
  ok(got.includes(line) && got.includes(segs), 'Ⅰ-b 线框类构件不再被漏收');
  ok(got.includes(sprite), 'Ⅰ-b Sprite（标签/名牌）不再被漏收');
  ok(!got.includes(plain), 'Ⅰ-b 非可拾取对象（无 isXxx 标记的容器）不误收');
  ok(got.filter((o) => o.isMesh !== true).length === 4,
    'Ⅰ-b 非 Mesh 可拾取对象 4 个（判据不是又退回只收 Mesh）',
    got.filter((o) => o.isMesh !== true).map((o) => o.name));
}

// ---------- Ⅱ 包围球粗筛 ----------
{
  const a = mkMesh('near', { x: 5, y: 0, z: 0, r: 1 });
  const b = mkMesh('far', { x: 20, y: 0, z: 0, r: 1 });
  const off = mkMesh('off', { x: 20, y: 10, z: 0, r: 1 });
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  const culled = cullBySphere([a, b, off], ray);
  eq(culled.length, 2, 'Ⅱ 正向射线穿过 a/b、避开 off ⇒ 候选 2 个');
  ok(!culled.includes(off), 'Ⅱ 偏离射线的对象被剔除');
  ok(culled[0] === a, 'Ⅱ 按进入距离升序：近者在前');

  // pad 余量对照：取"球面与射线距离"两端之间的偏移 d ——
  //   d=1.01（球外 0.01）⇒ 默认 pad 0.02 判相交、pad=0 判剔除；
  //   d=0.99（球内 0.01）⇒ 两者都判相交。两档必须给出不同结论，余量才算真参数。
  // ⚠ 设计侧是 `r = 几何半径 × √2`（保守上界），所以 worldSphere 报出的 r ≈ 1.414。
  //   要让"球外 1cm"成立，偏移必须按**有效半径**算，不能按几何半径 1 算 —— 首版写 1.01
  //   实际落在球内 0.40，判据恒真（这条自己抓到一次）。
  const edgeOut = mkMesh('edgeOut', { x: 20, y: 1.41421 + 0.01, z: 0, r: 1 });
  const edgeIn = mkMesh('edgeIn', { x: 20, y: 1.41421 - 0.01, z: 0, r: 1 });
  eq(cullBySphere([edgeOut], ray).length, 1, 'Ⅱ pad 余量生效：球外 1cm 的擦边对象进入候选');
  eq(cullBySphere([edgeOut], ray, { spherePad: 0 }).length, 0, 'Ⅱ 参数对照：spherePad=0 时同一对象被剔除（余量不是死参数）');
  eq(cullBySphere([edgeIn], ray, { spherePad: 0 }).length, 1, 'Ⅱ 对照另一侧：球内 1cm 的对象即使 pad=0 也判相交（判据不是恒 0）');

  const noSphere = mkMesh('nosphere', null);
  eq(cullBySphere([noSphere], ray).length, 1, 'Ⅱ 无包围球的构件保留（宁可多给，不可漏拾）');

  eq(cullBySphere([a], mkRay(0, 0, 0, 0, 0, 0)).length, 0, 'Ⅱ 零方向射线 ⇒ 空候选（不抛错）');
}

// ---------- Ⅱ-b 球在射线后方必须剔除（2026-12-07 第二轮修复的反向自证） ----------
//   首版漏了这条：球心投影 proj<0 但 |perp|<=R 时仍被判相交 —— 射线是半直线，
//   打不到身后的东西。真机实测这一条让粗筛几乎零收益（剔掉 0~62/5158）。
{
  const behind = mkMesh('behind', { x: -20, y: 0, z: 0, r: 1 });   // 在相机身后、正对射线的反向
  const ahead = mkMesh('ahead', { x: 20, y: 0, z: 0, r: 1 });
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  eq(cullBySphere([behind], ray).length, 0, 'Ⅱ-b 球在射线后方 ⇒ 剔除（射线是半直线）');
  eq(cullBySphere([behind], ray, { cullBehind: false }).length, 1, 'Ⅱ-b 参数对照：cullBehind=false 时同一对象进入候选（剔除不是恒真）');
  eq(cullBySphere([behind, ahead], ray).length, 1, 'Ⅱ-b 前后各一个 ⇒ 只留前方那个');
  // 相机在球内：进入点为负，必须保留（否则站在大构件里会拾不到它）
  const around = mkMesh('around', { x: 0, y: 0, z: 0, r: 5 });
  eq(cullBySphere([around], ray).length, 1, 'Ⅱ-b 相机在球内 ⇒ 保留（不因 exit>0 但 enter<0 被误剔）');
}

// ---------- Ⅱ-c InstancedMesh 必须逐实例判（2026-12-07 第二轮修复） ----------
//   首版把整个实例数组并成「世界原点球心 + 最大平移」的大球，漏乘 instanceMatrix ⇒
//   地面/堆场这类大件球半径 58~65m（真实 3~7m），球心偏移 25~77m，粗筛形同虚设。
{
  // 两组实例：一组在射线正前方近处，一组在远处偏开 40m
  const mkInst = (name, instances, r) => {
    const geo = {
      attributes: { position: { count: 3 } },
      boundingSphere: { center: { x: 0, y: 0, z: 0 }, radius: r },
      computeBoundingSphere() { /* 桩：已有值 */ },
    };
    const arr = new Float32Array(instances.length * 16);
    instances.forEach((p, i) => {
      arr[i * 16 + 0] = 1; arr[i * 16 + 5] = 1; arr[i * 16 + 10] = 1; arr[i * 16 + 15] = 1;
      arr[i * 16 + 12] = p.x; arr[i * 16 + 13] = p.y; arr[i * 16 + 14] = p.z;
    });
    return {
      name, isMesh: true, isInstancedMesh: true, geometry: geo, visible: true, children: [],
      parent: null, count: instances.length, matrixWorld: identityMatrix(),
      instanceMatrix: { array: arr },
    };
  };
  const near = mkInst('instNear', [{ x: 10, y: 0, z: 0 }, { x: 10, y: 40, z: 0 }], 0.5);
  const far = mkInst('instFar', [{ x: 10, y: 40, z: 0 }, { x: 10, y: 80, z: 0 }], 0.5);
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  eq(cullBySphere([near], ray).length, 1, 'Ⅱ-c 一个实例在射线附近 ⇒ 整组进入候选');
  eq(cullBySphere([far], ray).length, 0, 'Ⅱ-c 全部实例都偏离射线 40m 以上 ⇒ 整组剔除（首版做不到）');
  // 球心必须经过实例矩阵：若漏乘，near 组的球心会落在世界原点（射线正好穿过）⇒ 剔除失效；
  //   这里用"实例在 x=10,y=40"来反证：球心必须真在 (10,40,0) 而不是 (0,0,0)。
  const sp = worldSphere(near);
  ok(Array.isArray(sp) && sp.length === 2, 'Ⅱ-c worldSphere 对 InstancedMesh 返回逐实例球');
  ok(Array.isArray(sp) && Math.abs(sp[1].x - 10) < 1e-6 && Math.abs(sp[1].y - 40) < 1e-6,
    'Ⅱ-c 实例球心经过 instanceMatrix（(10,40) 不是原点）', sp && sp[1]);
  // ⚠ 2026-12-07 踩过：首版本段桩用 **普通 Array** 存 instanceMatrix，
  //   而 three 里它是 **Float32Array**（`Array.isArray` 返回 false）⇒ 逐实例分支
  //   在产品里被整段跳过、测试却全绿（桩比产品宽松 = 假绿）。这里补一条
  //   「实例矩阵是 Float32Array 时也必须逐实例」的断言，把桩对齐真实类型。
  {
    const arr32 = new Float32Array(2 * 16);
    arr32[0] = 1; arr32[5] = 1; arr32[10] = 1; arr32[15] = 1; arr32[12] = 10; arr32[14] = 0;
    arr32[16] = 1; arr32[21] = 1; arr32[26] = 1; arr32[31] = 1;
    arr32[28] = 10; arr32[29] = 40; arr32[30] = 0;
    const real = mkInst('instFloat32', [], 0.5);
    real.instanceMatrix = { array: arr32 };
    real.count = 2;
    const spReal = worldSphere(real);
    ok(Array.isArray(spReal) && spReal.length === 2,
      'Ⅱ-c instanceMatrix 为 Float32Array 时同样逐实例（Array.isArray 判型是坑）', spReal && spReal.length);
    eq(cullBySphere([real], ray).length, 1, 'Ⅱ-c Float32Array 实例组：一个在射线上 ⇒ 保留');
  }
}

// ---------- Ⅱ-d 包围球缓存（2026-12-07 第四轮性能修复） ----------
//   实测：全量重算 5,158 对象 + 10,526 实例的球要 6.7ms，射线-球判定只要 0.9ms。
//   缓存必须：① 真的缓住（第二次不重算）；② 缓存后结果与不缓存**完全一致**；
//   ③ 失效后能看到新位置（不能永久锁死）。
{
  const a = mkMesh('cacheA', { x: 5, y: 0, z: 0, r: 1 });
  const b2 = mkMesh('cacheB', { x: 20, y: 10, z: 0, r: 1 });
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  invalidateSphereCache();
  const before = sphereCacheStats().entries;
  const r1 = cullBySphere([a, b2], ray);
  const afterFirst = sphereCacheStats().entries;
  const r2 = cullBySphere([a, b2], ray);
  const afterSecond = sphereCacheStats().entries;
  ok(afterFirst === before + 2, 'Ⅱ-d 首次粗筛建立缓存（+2 条）', { before, afterFirst });
  ok(afterSecond === afterFirst, 'Ⅱ-d 第二次不重复计入（命中缓存）', { afterFirst, afterSecond });
  eq(r1.length, r2.length, 'Ⅱ-d 缓存与非缓存候选数一致');
  eq(r1[0] && r1[0].name, r2[0] && r2[0].name, 'Ⅱ-d 缓存与非缓存排序一致');
  // 参数对照：关掉缓存路径 ⇒ 计数不增（证明计数不是恒增）
  const nBeforeNoCache = sphereCacheStats().entries;
  cullBySphere([a, b2], ray, { useSphereCache: false });
  eq(sphereCacheStats().entries, nBeforeNoCache, 'Ⅱ-d useSphereCache=false 时不写缓存（参数不是死参数）');
  // 失效：把 a 挪走后必须能看到新位置（否则永久锁死在旧球）
  a.matrixWorld.elements[13] = 50;
  eq(cullBySphere([a], ray).length, 1, 'Ⅱ-d 缓存未失效时仍按旧球判（偏多不漏拾，方向正确）');
  const cleared = invalidateSphereCache();
  ok(cleared >= 2, 'Ⅱ-d invalidateSphereCache 返回被清条数（归因用）', cleared);
  eq(sphereCacheStats().entries, 0, 'Ⅱ-d 失效后计数归零');
  eq(cullBySphere([a], ray).length, 0, 'Ⅱ-d 失效后按新位置剔除（缓存可清）');
}

// ---------- Ⅲ 口径一致性：BVH 精确阶段与全量 raycast 命中同一对象 ----------
{
  const scene = { children: [] };
  const mkDev = (key) => { const g = mkGroup(key); g.userData.devKey = key; scene.children.push(g); return g; };
  const d1 = mkDev('cutting');
  const d2 = mkDev('furnace');
  const target = attach(d1, mkMesh('glass', { x: 12, y: 0.2, z: 0, r: 0.8 }));
  const behind = attach(d1, mkMesh('behind', { x: 30, y: 0, z: 0, r: 2 }));
  attach(d2, mkMesh('faraway', { x: 80, y: 40, z: 0, r: 3 }));
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  const findDevKey = (o) => { let c = o; while (c) { if (c.userData && c.userData.devKey) return c.userData.devKey; c = c.parent; } return null; };

  const objs = collectPickCandidates(scene.children);
  const fullHits = mkRaycaster(ray).intersectObjects(scene.children, true);
  const oracleBest = fullHits[0];
  const got = pickWithBvh({ raycaster: mkRaycaster(ray), objects: objs, ray, findDevKey, measure: true });
  ok(got.object === oracleBest.object, 'Ⅲ BVH 命中对象 === 全量 raycast 命中对象（口径一致）',
    { got: got.object && got.object.name, want: oracleBest && oracleBest.object.name });
  eq(got.devKey, 'cutting', 'Ⅲ 归属设备解析正确');
  ok(got.stats.exact < got.stats.candidates, 'Ⅲ 精确阶段对象数少于候选总数（粗筛确实在起作用）', got.stats);
  ok(got.stats.culled > 0, 'Ⅲ 剔除数 > 0（不是恒等于 0 的摆设）', got.stats);
  ok(behind !== got.object, 'Ⅲ 更近的目标胜出（按距离排序，不被远处大件抢走）');
  ok(target === got.object, 'Ⅲ 命中的正是几何上真被射线穿过的那个件');
}

// ---------- Ⅳ fallback：粗筛打空时确实能兜住 ----------
{
  const tricky = mkMesh('tricky', { x: 10, y: 1.5, z: 0, r: 0.3 });
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  eq(cullBySphere([tricky], ray).length, 0, 'Ⅳ 前提：该对象被粗筛剔除（打空）');
  let calls = 0;
  const rayStub = {
    intersectObjects(targets) {
      calls += 1;
      return targets.includes(tricky) ? [{ object: tricky, distance: 3, point: { x: 0, y: 0, z: 0 } }] : [];
    },
  };
  const withFb = pickWithBvh({ raycaster: rayStub, objects: [tricky], ray, fallbackOnMiss: true, measure: true });
  eq(calls, 1, 'Ⅳ fallback=true ⇒ 确实调了一次精确 raycast');
  ok(withFb.object === tricky, 'Ⅳ fallback 兜住了漏拾（真的命中）');
  eq(withFb.stats.fallback, true, 'Ⅳ stats.fallback = true（可归因）');
  calls = 0;
  const noFb = pickWithBvh({ raycaster: rayStub, objects: [tricky], ray, fallbackOnMiss: false, measure: true });
  eq(calls, 0, 'Ⅳ fallback=false ⇒ 不调精确 raycast');
  eq(noFb.object, null, 'Ⅳ fallback=false 时如实返回未命中（不伪造命中）');
  eq(noFb.hits, 0, 'Ⅳ 未命中时 hits = 0（空集合不报"有命中"）');
}

// ---------- Ⅴ 空集合不得默认通过 ----------
{
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  const stub = { intersectObjects: () => [] };
  const r1 = pickWithBvh({ raycaster: stub, objects: [], ray });
  eq(r1.object, null, 'Ⅴ 空候选集 ⇒ 未命中（不是默认命中）');
  eq(r1.hits, 0, 'Ⅴ 空候选集 ⇒ hits = 0');
  const invisible = { isMesh: true, visible: false, userData: {}, geometry: { boundingSphere: { radius: 1 } }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1] }, children: [] };
  const r2 = pickWithBvh({
    raycaster: { intersectObjects: () => [{ object: invisible, distance: 1 }] },
    objects: [invisible], ray,
  });
  eq(r2.object, null, 'Ⅴ 精确阶段返回的不可见对象被二次剔除（不靠 Raycaster 自觉）');
}

// ---------- Ⅶ 参数对照（M4） ----------
{
  const objs = [];
  for (let i = 0; i < 10; i += 1) objs.push(mkMesh(`m${i}`, { x: 10 + i * 0.01, y: 0, z: 0, r: 0.5 }));
  const ray = mkRay(0, 0, 0, 1, 0, 0);
  let lastN = -1;
  const rc = { intersectObjects(t) { lastN = t.length; return []; } };
  pickWithBvh({ raycaster: rc, objects: objs, ray, spec: { maxExact: 4 } });
  eq(lastN, 4, 'Ⅶ maxExact=4 ⇒ 精确阶段恰好 4 个对象（上限真的生效）');
  pickWithBvh({ raycaster: rc, objects: objs, ray });
  ok(lastN > 4, 'Ⅶ 默认 maxExact 下 > 4（不是把参数写死）', lastN);
  eq(BVH_SPEC.spherePad, 0.02, 'Ⅶ 规格常量 spherePad = 0.02（文档与代码同源）');
  eq(BVH_SPEC.maxExact, 900, 'Ⅶ 规格常量 maxExact = 900');
}

// ---------- Ⅵ 变异体（只在主跑执行；子进程只读，绝不写文件、绝不再派生） ----------
if (!MUTANT_FILE) {
  console.log('\n变异体（每条都必须被判红）');
  const original = fs.readFileSync(SRC, 'utf8');
  const baseHash = crypto.createHash('sha256').update(original).digest('hex');
  // ⚠ 临时目录必须放在**被测模块同级**：pick-bvh.js 里 `import './pick-proxy.js'` 是相对导入，
  //   放到系统 temp 目录会让子进程 ERR_MODULE_NOT_FOUND（本轮第二次踩：第一版还试过 /tmp，
  //   Windows 下 node 把 /tmp 解析成 C:\tmp 直接 ENOENT）。
  // 每个变异体写到 src/core/ 同级的临时文件名（保证相对 import 可解析），跑完删除
  const mutFiles = [];

  const MUTANTS = [
    ['M1 粗筛恒不过滤（全量交给精确阶段）', (s) => s.replace('  const scored = [];', '  if (objects.length >= 0) return objects.slice();\n  const scored = [];')],
    ['M2 不判祖先可见（只判根节点自身）', (s) => s.replace('    if (cur.visible === false) return false;\n    cur = cur.parent;', '    if (cur.visible === false && cur.parent === null) return false;\n    cur = cur.parent;')],
    ['M3 fallback 失效（恒不兜底）', (s) => s.replace('  if (targets.length === 0 && fallbackOnMiss) {', '  if (false && targets.length === 0 && fallbackOnMiss) {')],
    ['M4 filter 只跳自身不跳子树', (s) => s.replace('    if (filter && filter(obj) === false) continue; // 过滤命中 ⇒ 连子树一起跳过', '    const _skipSelf = filter && filter(obj) === false;')],
    ['M5 精确阶段不二次剔不可见', (s) => s.replace('    if (!isVisibleDeep(object)) continue;', '    if (!isVisibleDeep(object) && false) continue;')],
    ['M6 距离排序反了（远者胜）', (s) => s.replace('    if (a.distance !== b.distance) return a.distance - b.distance;', '    if (a.distance !== b.distance) return b.distance - a.distance;')],
    ['M7 无包围球的构件直接丢弃（漏拾）', (s) => s.replace('      scored.push({ obj, instanceId: null, t: -1 });\n      continue;', '      continue;')],
    ['M8 spherePad 恒取 0（余量成摆设）', (s) => s.replace('  const s = { ...BVH_SPEC, ...(spec || {}) };', '  const s = { ...BVH_SPEC, ...(spec || {}) }; s.spherePad = 0;')],
    // M9/M10 针对 2026-12-07 第二轮修复：首版实测粗筛零收益（剔掉 0~62/5158），
    //   真因是 ① 不剔"球在射线后方"、② InstancedMesh 整组并成世界原点大球（漏乘实例矩阵）。
    //   这两条必须被判红，否则修复本身没有证据。
    ['M9 不剔球心在射线后方的对象（粗筛退化为半球判）', (s) => s.replace('    if (s.cullBehind && exit < 0) return null;', '    if (false && exit < 0) return null;')],
    ['M10 InstancedMesh 退化为整组大球（不乘实例矩阵）', (s) => s.replace('    if (Array.isArray(sp)) {', '    if (false) {')],
  ];

  let killed = 0;
  for (const [name, apply] of MUTANTS) {
    const mutated = apply(original);
    if (mutated === original) {
      ok(false, `${name} · 变异未命中源码（该条变异体无效，不能算"杀死"）`);
      continue;
    }
    const file = path.join(ROOT, 'src/core', `_mut-${process.pid}-${mutFiles.length}.mjs`);
    mutFiles.push(file);
    fs.writeFileSync(file, mutated, 'utf8');
    let out = '';
    try {
      out = execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--mutant-file', file],
        { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
    } catch (e) {
      out = String((e && e.stdout) || '') + String((e && e.stderr) || '');
    }
    const reds = (out.match(/✗/g) || []).length;
    if (reds > 0) killed += 1;
    ok(reds > 0, `${name} ⇒ 判红 ${reds} 条`, reds);
  }
  ok(killed === MUTANTS.length, `Ⅵ 变异体 ${killed}/${MUTANTS.length} 全杀（无一存活）`, killed);

  // 还原自证：源文件从头到尾没被写过 ⇒ 两份 sha 必须相等
  const backHash = crypto.createHash('sha256').update(fs.readFileSync(SRC, 'utf8')).digest('hex');
  ok(backHash === baseHash, 'Ⅵ 源文件 sha 全程未变（变异体不碰工作区源码）', { backHash, baseHash });
  for (const f of mutFiles) { try { fs.rmSync(f, { force: true }); } catch (_) { /* 忽略 */ } }
}

console.log(`\npick-bvh: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
