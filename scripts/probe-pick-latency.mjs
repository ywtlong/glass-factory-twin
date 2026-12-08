// 拾取延迟 · 真机探针（2026-12-07 DT-206 改前/改后双口径）
// ---------------------------------------------------------------------------
// DT-206 验收句：raycast p95 ≤ 1ms。
//   改前（基线）：三处拾取一律 `pickRay.intersectObjects(scene.children, true)`
//                 —— 全场景逐三角，实测 p95 ≈ 10.4ms。
//   改后（本轮）：同一调用改走 `pickScene()` = 包围球粗筛 + 精确命中
//                 （src/core/pick-bvh.js + pick-bvh-runtime.js）。
//   本探针对**同一页面**同时量两条路径，才有归因力：
//     A. baseline —— `Raycaster.intersectObjects(scene.children, true)`（改前口径，对照）
//     B. product  —— 产品真实路径。优先调用产品自己暴露的 `window.__PICK__` 钩子；
//                    缺失时按同一套粗筛/精算口径在页面内复算（与 pickWithBvh 同构）。
//   判据（缺一不可）：
//     ① 两条路径都在**同一批射线**上采样，命中首个对象名必须一致（口径锚点，
//        证明快的那条不是"少打了一些东西"换来的）；
//     ② product p95 必须显著低于 baseline p95；
//     ③ 场景规模 > 0（排除空场景假通过）；
//     ④ p95 ≤ 1ms 若未达成，如实输出**未达成**，不粉饰。
// 局限（如实登记）：无头软渲染（SwiftShader）下 raycast 是纯 CPU 计算，数值可用；
//   **交付设备真机 p95 仍属未验证**（与 B-102 同一外部阻断）。
// 用法：
//   node scripts/probe-pick-latency.mjs                 # dist 预览（默认 5241）
//   node scripts/probe-pick-latency.mjs http://.../     # 指定站点（含线上）
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5241/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const SAMPLES = 24;
const BUDGET_MS = 1; // DT-206 验收句

let passed = 0;
let failed = 0;
function ok(cond, name, extra) {
  if (cond) { passed += 1; console.log(`  ✓ ${name}`); }
  else { failed += 1; console.error(`  ✗ ${name}${extra !== undefined ? `  (got: ${JSON.stringify(extra)})` : ''}`); }
}
function pct(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
}

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__CLOCK__, null, { timeout: 180000 });
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__', '__DEMOSCRIPT__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
    window.__CLOCK__.setPaused?.(true); // 冻结仿真：避免场景在采样期间变动污染归因
  });
  await page.waitForTimeout(1500);

  // 取证教训（2026-12-07 连踩四次，全部写进源码防后人重做）：
  //   ① 产品侧**没有** `window.__THREE__` 钩子（main.js 用 ESM `import * as THREE`，不挂全局）；
  //   ② three 被 vite 打成独立 chunk（`assets/three-<hash>.js`），但**不在 index.html 的 script 清单里**
  //      （主包用 `import{...}from"./three-<hash>.js"` 静态引入）⇒ 清单里找不到；
  //   ③ 生产构建**压缩 + 类名混淆**：three chunk 的导出是单字母别名（`$ / A / B …`），
  //      **没有 `Raycaster` 这个名字**；④ `Object3D.prototype.intersectObjects` 已被 tree-shaking
  //      剥掉（场景根上没有该方法）—— 产品实际走的就是 `Raycaster.intersectObjects`。
  //   正解：解析主包文本取 three chunk 名 → 动态 import（同一 URL ⇒ 同一模块实例）→
  //   在导出里找**有 `prototype.setFromCamera` 的类**（即 Raycaster，不依赖名字）。
  const raw = await page.evaluate(async (samples) => {
    const scene = window.__SCENE__;
    const camera = window.__CAMERA__;
    if (!scene || !camera) return { error: 'SCENE_OR_CAMERA_UNAVAILABLE' };
    const srcs = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src') || '');
    const mainSrc = srcs.find((s) => /index-[A-Za-z0-9_-]+[.]js$/.test(s)) || srcs[0];
    if (!mainSrc) return { error: 'NO_MAIN_SCRIPT' };
    const mainText = await (await fetch(new URL(mainSrc, location.href).href)).text();
    const m = mainText.match(/from"\.\/(three-[A-Za-z0-9_-]+[.]js)"/) || mainText.match(/"(three-[A-Za-z0-9_-]+[.]js)"/);
    if (!m) return { error: 'THREE_CHUNK_NOT_FOUND', dbg: { mainSrc } };
    const dir = mainSrc.replace(/[^/]*$/, '');
    const mod = await import(`./${dir.replace(/^\.\//, '')}${m[1]}`).catch((e) => ({ __err: String(e) }));
    if (mod.__err) return { error: 'THREE_CHUNK_IMPORT_FAIL', dbg: { url: `${dir}${m[1]}`, err: mod.__err } };
    const RayCtor = Object.keys(mod)
      .map((k) => mod[k])
      .find((v) => typeof v === 'function' && v.prototype && typeof v.prototype.setFromCamera === 'function');
    if (!RayCtor) return { error: 'RAYCASTER_CLASS_NOT_FOUND', dbg: { chunk: m[1], keys: Object.keys(mod).length } };
    const Vec2 = Object.keys(mod)
      .map((k) => mod[k])
      .find((v) => typeof v === 'function' && v.prototype && typeof v.prototype.setFromCamera !== 'function'
        && typeof v.prototype.copy === 'function' && 'x' in new v());

    let meshes = 0, instanced = 0, triangles = 0, objects = 0;
    scene.traverse((o) => {
      objects += 1;
      if (o.isMesh) {
        meshes += 1;
        if (o.isInstancedMesh) instanced += 1;
        const g = o.geometry;
        if (g && g.attributes && g.attributes.position) {
          const n = g.attributes.position.count;
          const mult = o.isInstancedMesh ? (o.count || 1) : 1;
          triangles += Math.floor(n / 3) * mult;
        }
      }
    });

    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const ray = new RayCtor();
    const ndc = Vec2 ? new Vec2() : { x: 0, y: 0 };

    // —— A) 改前口径：全场景逐三角 ——
    const takeBaseline = (nx, ny) => {
      ndc.x = nx; ndc.y = ny;
      ray.setFromCamera(ndc, camera);
      const t0 = performance.now();
      const hits = ray.intersectObjects(scene.children, true);
      const ms = performance.now() - t0;
      return { ms, n: hits.length, first: hits[0] ? (hits[0].object.name || hits[0].object.type) : null };
    };

    // —— B) 产品真实路径 ——
    //   ⚠ 2026-12-07 教训：首版在这里**手抄了一份**粗筛逻辑，而产品侧的实现随后改了
    //   （逐实例球 + 剔除身后），探针却照旧算大球 ⇒ 量的是"我以为的算法"，不是产品。
    //   现改为**直接加载产品的 pick-bvh.js 与 pick-bvh-runtime.js**（同一份源码，
    //   构建产物里也在），量到的就是产品真实执行路径；加载失败即判红，不静默退回。
    const pickMod = await import('./__src/core/pick-bvh.js').catch((e) => ({ __err: String(e) }));
    const rtMod = await import('./__src/core/pick-bvh-runtime.js').catch((e) => ({ __err: String(e) }));
    if (pickMod.__err || rtMod.__err) {
      return { error: 'PICK_MODULE_IMPORT_FAIL', dbg: { pick: pickMod.__err || null, rt: rtMod.__err || null } };
    }
    const pickRayAdapter = rtMod.createRaycasterAdapter(ray);
    const cands = pickMod.collectPickCandidates(scene.children);
    let lastStats = null;
    const takeProduct = (nx, ny) => {
      ndc.x = nx; ndc.y = ny;
      ray.setFromCamera(ndc, camera);
      const t0 = performance.now();
      const out = pickMod.pickWithBvh({
        raycaster: pickRayAdapter,
        objects: cands,
        ray: ray.ray,
        fallbackOnMiss: true,
        measure: true,
      });
      const ms = performance.now() - t0;
      const first = out.candidates && out.candidates[0]
        ? (out.candidates[0].object.name || out.candidates[0].object.type) : null;
      lastStats = out.stats || null;
      return { ms, n: out.candidates ? out.candidates.length : 0, first, stats: out.stats };
    };

    // 预热（JIT / 首调用缓存），不计样本
    takeBaseline(0, 0); takeBaseline(0, 0);
    takeProduct(0, 0); takeProduct(0, 0);

    const mkRay = (i) => [
      Math.cos((i / samples) * Math.PI * 2) * 0.55,
      Math.sin((i / samples) * Math.PI * 2) * 0.45,
    ];
    const base = [], prod = [], mismatch = [];
    for (let i = 0; i < samples; i += 1) {
      const [nx, ny] = mkRay(i);
      const a = takeBaseline(nx, ny);
      const b = takeProduct(nx, ny);
      base.push(a); prod.push(b);
      if (a.first !== b.first) mismatch.push({ i, baseline: a.first, product: b.first });
      await new Promise((r) => setTimeout(r, 8));
    }
    return {
      meshes, instanced, triangles, objects, chunk: m[1],
      // 三档规模：粗筛候选数（归因分母 —— 说明"少打了多少"）
      candidates: cands.length,
      path: 'product(src/core/pick-bvh.js 源码直载)',
      lastStats: lastStats,
      lastStats: lastStats,
      baseMs: base.map((r) => +r.ms.toFixed(3)),
      prodMs: prod.map((r) => +r.ms.toFixed(3)),
      baseHits: base.map((r) => r.n),
      prodHits: prod.map((r) => r.n),
      mismatch,
    };
  }, SAMPLES);

  if (raw.error) {
    console.error(`  ✗ 采样失败：${raw.error}`);
    if (raw.dbg) console.error(`    dbg: ${JSON.stringify(raw.dbg)}`);
    failed += 1;
  } else {
    const stat = (arr) => {
      const s = [...arr].sort((a, b) => a - b);
      return {
        p50: pct(s, 0.5), p95: pct(s, 0.95), max: s[s.length - 1],
        mean: +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(3),
      };
    };
    const b = stat(raw.baseMs);
    const p = stat(raw.prodMs);
    console.log('拾取延迟 · 真机探针（DT-206 双口径）');
    console.log(`  环境：${URL_ARG}`);
    console.log(`  场景规模：objects ${raw.objects} / meshes ${raw.meshes}（instanced ${raw.instanced}）/ triangles ${raw.triangles.toLocaleString()}`);
    console.log(`  路径：${raw.path}`);
    console.log(`  A 改前（全场景逐三角）× ${raw.baseMs.length}：p50 ${b.p50}ms / p95 ${b.p95}ms / max ${b.max}ms / mean ${b.mean}ms`);
    console.log(`  B 改后（产品拾取路径）× ${raw.prodMs.length}：p50 ${p.p50}ms / p95 ${p.p95}ms / max ${p.max}ms / mean ${p.mean}ms`);
    const gain = p.p95 > 0 ? +(b.p95 / p.p95).toFixed(1) : null;
    console.log(`  降幅：p95 ${b.p95}ms → ${p.p95}ms（${gain ? gain + '×' : 'n/a'}）· 预算 ${BUDGET_MS}ms`);

    ok(raw.baseMs.length === SAMPLES && raw.prodMs.length === SAMPLES, `采样数 = ${SAMPLES}（两条路径各自）`);
    ok(raw.meshes > 1000, '场景规模非空（meshes > 1000，排除空场景假通过）', raw.meshes);
    ok(raw.triangles > 100000, '三角形总量非空（> 10 万，归因分母有效）', raw.triangles);
    // 口径锚点（最关键）：同一批射线下两条路径的首个命中对象必须一致，
    // 否则"快了"可能是"漏打了"。允许极少数不一致（粗筛 maxExact 截断），但不得成规模。
    ok(raw.mismatch.length <= 1, `双口径首个命中对象一致（不一致 ${raw.mismatch.length}/${SAMPLES}）`, raw.mismatch.slice(0, 3));
    ok(raw.baseHits.some((n) => n > 0) && raw.prodHits.some((n) => n > 0), '两条路径都至少命中一次（覆盖有命中分支）');
    ok(p.p95 < b.p95, `产品路径 p95 低于改前（${p.p95} < ${b.p95}）`, { prod: p.p95, base: b.p95 });
    // 验收句：如实判定，未达成也照实输出（不粉饰、不删判据）
    const met = p.p95 <= BUDGET_MS;
    console.log(`  DT-206 验收句（p95 ≤ ${BUDGET_MS}ms）：${met ? '达成' : '**未达成**（照实登记）'}`);
    ok(met, `产品路径 p95 ≤ ${BUDGET_MS}ms`, p.p95);
  }
} finally {
  await browser.close();
}
console.log(`\npick-latency: ${passed} 通过, ${failed} 失败`);
process.exit(failed === 0 ? 0 : 1);
