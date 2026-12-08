// 真机取证：地面油污贴面真的建出来，而且**没被设备压住**。
// ---------------------------------------------------------------------------
// 判据分三层（数据 → 接线 → 物理）：
//   数据层：钩子 ok=true / count=5 / 材质槽=oil_stain / 场景里真能找到那个 InstancedMesh
//          / 实例矩阵非退化 / 贴面世界 y 在地坪之上且贴地；
//   接线层：场景里每个实例的位置 === 产品自己的 resolveStainAnchor() 算出的锚点
//          （探针 import 产品同一份源码，不手抄算法）；
//   物理层：**真射线**自上而下打每个贴面椭圆上的 9 个采样点，第一个命中必须是地坪
//          （y ≤ 0.06）。命中到设备/辊道就说明贴面被压住 —— 首版 5 张贴面全部压在
//          设备占地内，就是这条判据要拦的缺陷。
//          Raycaster 从页面实际加载的 three chunk 里动态发现（导出名被压缩，不能写死）。
import { createRequire } from 'node:module';
import { resolveStainAnchor, STAIN_SITES } from '../src/factory/floor-stains.js';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';

const URL = process.argv[2] || 'http://127.0.0.1:5231/';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL);

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
let failed = 0;
const ok = (c, n, d = '') => { console.log(`  ${c ? '✓' : '✗'} ${n}${d ? ' · ' + d : ''}`); if (!c) failed += 1; };

try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 120000 });
  // 贴面入口是 200ms 轮询挂载，给它一点时间
  await page.waitForFunction(() => !!window.__FLOOR_STAINS__, null, { timeout: 15000 });
  await page.waitForTimeout(1500);

  const hook = await page.evaluate(() => window.__FLOOR_STAINS__);
  console.log('钩子 __FLOOR_STAINS__:', JSON.stringify({ ...hook, signature: hook && hook.signature ? '(略)' : null }));
  ok(hook && hook.ok === true, '贴面建场成功', hook && hook.error ? hook.error : '');
  ok(hook && hook.count === 5, '实例数 5（= STAIN_SITES 长度）', hook ? String(hook.count) : '');
  ok(hook && hook.slot === 'oil_stain', '材质来自 oil_stain 槽', hook ? String(hook.slot) : '');
  ok(hook && hook.stations && hook.stations.length === 4, '4 个工位占地都从场景读到',
    hook && hook.stations ? hook.stations.join(' / ') : '');
  ok(hook && Array.isArray(hook.anchors) && hook.anchors.length === 5, '钩子带出 5 个锚点（供接线层比对）',
    hook && hook.anchors ? String(hook.anchors.length) : '');

  const geo = await page.evaluate(async () => {
    const scene = window.__SCENE__;
    scene.updateMatrixWorld(true);
    let hit = null;
    scene.traverse((o) => { if (o && o.name === '油污/积水贴面(IM)') hit = o; });
    if (!hit) return { found: false };

    const M = new (hit.matrixWorld.constructor)();
    const W = new (hit.matrixWorld.constructor)();
    const mats = [];
    for (let i = 0; i < hit.count; i += 1) {
      hit.getMatrixAt(i, M);
      W.multiplyMatrices(hit.matrixWorld, M);
      const e = W.elements;
      mats.push({ x: +e[12].toFixed(3), y: +e[13].toFixed(4), z: +e[14].toFixed(3), sx: +Math.hypot(e[0], e[1], e[2]).toFixed(2) });
    }
    const base = {
      found: true,
      isInstanced: hit.isInstancedMesh === true,
      count: hit.count,
      noPick: hit.userData.noPick === true,
      castShadow: hit.castShadow,
      receiveShadow: hit.receiveShadow,
      matSlot: hit.material.userData.pbrSlot,
      depthWrite: hit.material.depthWrite,
      transparent: hit.material.transparent,
      opacity: hit.material.opacity,
      mats,
    };

    // 从页面实际加载的 chunk 里动态发现 Raycaster / Vector3
    // （入口脚本用相对路径 ./assets/xxx.js 引用，必须按 location 解析成绝对 URL）
    const html = await (await fetch(location.href)).text();
    const entries = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => new URL(m[1], location.href).href);
    let chunk = null;
    for (const e of entries) {
      const txt = await (await fetch(e)).text();
      const m = txt.match(/three-[A-Za-z0-9_-]+\.js/);
      if (m) { chunk = new URL(`./${m[0]}`, e).href; break; }
    }
    if (!chunk) return { ...base, rayErr: '未在入口 chunk 里找到 three chunk', entries };
    const mod = await import(chunk);
    let Raycaster = null; let Vector3 = null;
    for (const k of Object.keys(mod)) {
      const v = mod[k];
      if (typeof v !== 'function' || !v.prototype) continue;
      if (!Raycaster && typeof v.prototype.intersectObjects === 'function') Raycaster = v;
      if (!Vector3 && typeof v.prototype.set === 'function' && typeof v.prototype.project === 'function'
        && typeof v.prototype.crossVectors === 'function') Vector3 = v;
    }
    if (!Raycaster || !Vector3) return { ...base, rayErr: 'chunk 里没有 Raycaster/Vector3' };

    // 每个实例 9 个采样点（用**实例真实矩阵**变换单位圆，不手抄旋转公式）
    const unit = [[0, 0]];
    for (let a = 0; a < 8; a += 1) unit.push([Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4)]);
    const samples = [];
    const v = new Vector3();
    for (let i = 0; i < hit.count; i += 1) {
      hit.getMatrixAt(i, M);
      W.multiplyMatrices(hit.matrixWorld, M);
      samples.push(unit.map(([ux, uy]) => {
        v.set(ux, uy, 0).applyMatrix4(W);
        return [v.x, v.z];
      }));
    }

    // 真射线：自 y=3 垂直向下，取第一个命中（排除贴面自身）
    const targets = [];
    scene.traverse((o) => { if (o && o.isMesh && o !== hit) targets.push(o); });
    const rc = new Raycaster();
    const origin = new Vector3();
    const dir = new Vector3(0, -1, 0);
    const TOP = 3.0;
    const rays = samples.map((pts) => pts.map(([x, z]) => {
      origin.set(x, TOP, z);
      rc.set(origin, dir);
      const hs = rc.intersectObjects(targets, false);
      if (hs.length === 0) return { y: null, name: 'NO-HIT' };
      return { y: +hs[0].point.y.toFixed(3), name: (hs[0].object && hs[0].object.name) || hs[0].object.type };
    }));

    return { ...base, rays, targetCount: targets.length, chunk };
  });

  console.log('场景内实测:', JSON.stringify({ ...geo, rays: geo.rays ? '(见下)' : undefined }));
  ok(geo.found === true, '场景里真的找到贴面 InstancedMesh');
  if (geo.found) {
    ok(geo.isInstanced === true, '是 InstancedMesh（1 个 mesh，不是 5 张网格）');
    ok(geo.count === 5, '实例数 5');
    ok(geo.noPick === true, 'noPick=true（点地面不选中油污）');
    ok(geo.castShadow === false && geo.receiveShadow === false, '不投不接阴影');
    ok(geo.matSlot === 'oil_stain', '材质 userData.pbrSlot = oil_stain');
    ok(geo.depthWrite === false, 'depthWrite=false（与地坪共面不打架）');
    ok(geo.transparent === true, '材质半透明（油污是贴面不是实心块）');
    ok(geo.mats.length === 5 && geo.mats.every((p) => p.sx > 0.1),
      '5 个实例缩放都非退化（没有零尺寸实例）');
    ok(geo.mats.every((p) => p.y > 0 && p.y < 0.05),
      '贴面 y 在 0~5cm 之间（贴地且不埋进地坪）',
      geo.mats.map((p) => p.y).join(','));

    // ---------- 接线层：实例位置 === 产品 resolveStainAnchor() 的结果 ----------
    const fp = (hook && hook.footprints) || {};
    const expect = STAIN_SITES.map((s) => resolveStainAnchor(s, fp[s.station]));
    const wired = expect.every((e, i) => e && geo.mats[i]
      && Math.abs(e.x - geo.mats[i].x) < 0.01 && Math.abs(e.z - geo.mats[i].z) < 0.01);
    ok(wired, '实例位置 === 产品 resolveStainAnchor() 算出的锚点（接线没走偏）',
      expect.map((e, i) => `${e ? e.x.toFixed(2) : '?'},${e ? e.z.toFixed(2) : '?'} vs ${geo.mats[i].x},${geo.mats[i].z}`).join(' | '));

    // ---------- 布局意图：锚点必须落在设备占地之外 ----------
    const outside = STAIN_SITES.map((s, i) => {
      const b = fp[s.station];
      const p = geo.mats[i];
      if (!b) return false;
      return p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ;
    });
    ok(outside.every(Boolean), '5 个锚点都在对应设备占地包围盒之外（不钻到设备底下）',
      STAIN_SITES.map((s, i) => `${s.station}/${s.side}${outside[i] ? '✓' : '✗'}`).join(' '));

    // ---------- 物理层：真射线露天判据 ----------
    ok(!geo.rayErr, 'Raycaster 从页面 three chunk 动态发现成功', geo.rayErr || `候选对象 ${geo.targetCount} 个`);
    if (geo.rays) {
      const per = geo.rays.map((pts, i) => {
        const blocked = pts.filter((r) => !(r.y !== null && r.y <= 0.06));
        return { i, clear: pts.length - blocked.length, total: pts.length, blocker: blocked[0] };
      });
      for (const p of per) {
        const s = STAIN_SITES[p.i];
        ok(p.clear === p.total,
          `#${p.i} ${s.station}/${s.kind} 椭圆 9 点正上方都是地坪（没被设备压住）`,
          p.blocker ? `通 ${p.clear}/${p.total} · 挡: ${p.blocker.name}@y=${p.blocker.y}` : `通 ${p.clear}/${p.total}`);
      }
      ok(per.every((p) => p.clear === p.total), '5 张贴面全部露天可见（首版 5/5 被设备盖住）',
        per.map((p) => `${p.clear}/${p.total}`).join(' '));
    }
  }

  ok(errors.length === 0, '无未捕获 PAGEERROR', errors.slice(0, 3).join(' | '));
  await page.screenshot({ path: 'docs/screenshots/floor-stains-live.png' });
  console.log('截图: docs/screenshots/floor-stains-live.png');
} finally {
  await browser.close();
}
console.log(failed === 0 ? '\n真机取证：全部通过' : `\n真机取证：${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
