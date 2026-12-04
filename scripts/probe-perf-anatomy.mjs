// 全面性能剖析(2026-11-09 第二轮,用户要求「全面核对」)
// 用法: node scripts/probe-perf-anatomy.mjs [url] [tag]
// 输出: docs/screenshots/perf-anatomy-<tag>.json + 控制台摘要
// 剖析维度:
//   ① 渲染:drawCalls / triangles / programs / geometries / textures / pixelRatio / 后处理链
//   ② 场景:mesh 与 InstancedMesh 覆盖率、几何体唯一性(能否合批的根本约束)、材质复用率
//   ③ 组级热点:按顶层组统计 mesh 数 / 唯一几何数 / 唯一材质数(定位合批失效原因)
//   ④ CPU:主循环单帧耗时(包裹 animate 体外的 rAF 间隔与 JS 自计)
//   ⑤ 加载:导航时序 / 长任务 / 堆占用 / 传输体积
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5203/';
const TAG = process.argv[3] || 'now';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const DIR = 'docs/screenshots';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.addInitScript(() => {
  window.__LONGTASKS__ = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__LONGTASKS__.push({ s: Math.round(e.startTime), d: Math.round(e.duration) }); })
      .observe({ entryTypes: ['longtask'] });
  } catch (_) { /* 忽略 */ }
});

const t0 = Date.now();
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 120000 });
const loadWallMs = Date.now() - t0;
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(9000);

const data = await page.evaluate(() => {
  const S = window.__SCENE__;
  const R = window.__RENDERER__;
  const safe = (fn) => { try { return fn(); } catch (e) { return { error: String(e).slice(0, 160) }; } };

  // ---- ② 场景几何/材质唯一性 ----
  const geoUse = new Map();   // geometry.uuid → 引用次数
  const matUse = new Map();   // material.uuid → 引用次数
  let meshes = 0, instanced = 0, instances = 0, lights = 0, skinned = 0;
  let multiMat = 0;
  S.traverse((o) => {
    if (o.isInstancedMesh) { instanced++; instances += o.count; if (o.geometry) geoUse.set(o.geometry.uuid, (geoUse.get(o.geometry.uuid) || 0) + o.count); }
    else if (o.isMesh) {
      meshes++;
      if (o.isSkinnedMesh) skinned++;
      if (o.geometry) geoUse.set(o.geometry.uuid, (geoUse.get(o.geometry.uuid) || 0) + 1);
    }
    if (o.isLight) lights++;
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    if (ms.length > 1) multiMat++;
    for (const m of ms) if (m) matUse.set(m.uuid, (matUse.get(m.uuid) || 0) + 1);
  });
  const geoRefs = [...geoUse.values()];
  const matRefs = [...matUse.values()];
  const reuse = (arr) => arr.filter((v) => v > 1).reduce((a, v) => a + v, 0);

  // ---- ③ 组级热点:每个顶层组内 mesh 数与唯一几何数 ----
  const groups = [];
  for (const c of S.children) {
    if (!c.name) continue;
    const g = new Set(); const m = new Set(); let n = 0, inst = 0;
    c.traverse((o) => {
      if (o.isInstancedMesh) inst++;
      else if (o.isMesh) { n++; if (o.geometry) g.add(o.geometry.uuid); }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const x of ms) if (x) m.add(x.uuid);
    });
    if (n + inst >= 50) groups.push({ name: c.name, meshes: n, instanced: inst, uniqGeo: g.size, uniqMat: m.size });
  }
  groups.sort((a, b) => (b.meshes + b.instanced) - (a.meshes + a.instanced));

  const nav = performance.getEntriesByType('navigation')[0] || {};
  const paints = {};
  for (const e of performance.getEntriesByType('paint')) paints[e.name] = Math.round(e.startTime);
  const res = performance.getEntriesByType('resource').filter((r) => r.initiatorType === 'script' || /\.js$/.test(r.name));
  const transfer = res.reduce((a, r) => a + (r.transferSize || 0), 0);

  return {
    render: safe(() => {
      // __RENDERER__ 未挂载(项目只暴露 __PERF__),统一改从 __PERF__ 取 renderer 段;
      // 像素比/画布尺寸另从 DOM canvas 读,保证"独立核对点"不依赖自描述。
      const p = typeof window.__PERF__ === 'function' ? window.__PERF__() : null;
      const cv = document.querySelector('canvas');
      return {
        drawCalls: p?.renderer?.drawCalls, triangles: p?.renderer?.triangles,
        programs: p?.renderer?.programs, frame: p?.renderer?.frame,
        geometries: p?.scene?.meshes, instancedMeshes: p?.scene?.instanced,
        instances: p?.scene?.instances, materials: p?.scene?.materialInstances,
        canvas: cv ? `${cv.width}x${cv.height}` : '-',
      };
    }),
    scene: {
      meshes, instanced, instances, lights, skinned, multiMat,
      uniqueGeo: geoUse.size, uniqueMat: matUse.size,
      geoRefsTotal: geoRefs.reduce((a, b) => a + b, 0),
      geoReuseRefs: reuse(geoRefs), matReuseRefs: reuse(matRefs),
    },
    groups: groups.slice(0, 16),
    quality: safe(() => window.__QUALITY__?.snapshot?.()),
    postfx: safe(() => window.__POSTFX__?.snapshot?.()),
    autoInst: { pass1: window.__AUTOINST__ || null, pass2: window.__AUTOINST2__ || null, pass2eq: window.__AUTOINST2_EQ__ || null },
    matShare: window.__MATSHARE__ || null,
    refraction: safe(() => window.__GLASS_REFRACTION__?.stats?.()),
    timing: { domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0), paints },
    scriptTransferKB: +(transfer / 1024).toFixed(1),
    longTasks: (window.__LONGTASKS__ || []).slice(0, 12),
    longTaskMaxMs: Math.max(0, ...(window.__LONGTASKS__ || []).map((x) => x.d)),
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
  };
});

// ---- ④ CPU:主循环帧间隔采样(headless 相对值) ----
const raf = await page.evaluate(() => new Promise((resolve) => {
  const ts = []; const t0 = performance.now();
  function step(t) {
    ts.push(t);
    if (t - t0 < 4000) requestAnimationFrame(step);
    else {
      const gaps = ts.slice(1).map((v, i) => v - ts[i]);
      resolve({ frames: ts.length, spanMs: Math.round(t - t0),
        avgGapMs: +(gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1)).toFixed(1),
        maxGapMs: +Math.max(0, ...gaps).toFixed(1),
        fps: +((ts.length - 1) / ((t - t0) / 1000)).toFixed(2) });
    }
  }
  requestAnimationFrame(step);
}));

await browser.close();
const out = { tag: TAG, at: new Date().toISOString(), url: URL_ARG, loadWallMs, raf, pageErrors, ...data };
writeFileSync(path.join(DIR, `perf-anatomy-${TAG}.json`), JSON.stringify(out, null, 2));

console.log(`=== 性能剖析 ${TAG} · ${URL_ARG} ===`);
console.log(`加载: 墙钟 ${loadWallMs}ms · load ${data.timing.load}ms · 脚本传输 ${data.scriptTransferKB}KB · 堆 ${data.heapMB}MB · 最长长任务 ${data.longTaskMaxMs}ms`);
console.log(`rAF: ${JSON.stringify(raf)}`);
console.log(`渲染: ${JSON.stringify(data.render)}`);
console.log(`场景: ${JSON.stringify(data.scene)}`);
console.log(`实例化: 第一遍 ${JSON.stringify(data.autoInst.pass1)} · 第二遍 ${JSON.stringify(data.autoInst.pass2)} · 设备 ${JSON.stringify(data.autoInst.pass2eq)}`);
console.log(`材质共享: ${JSON.stringify(data.matShare)}`);
console.log(`后处理: enabled=${data.postfx?.enabled} passes=${JSON.stringify(data.postfx?.passes)} msaa=${data.postfx?.msaa}`);
console.log('组级热点(按 mesh 数降序):');
for (const g of data.groups) {
  console.log(`  ${String(g.meshes).padStart(4)} mesh / ${String(g.instanced).padStart(3)} inst / 唯一几何 ${String(g.uniqGeo).padStart(4)} / 唯一材质 ${String(g.uniqMat).padStart(3)} · ${g.name}`);
}
console.log(`输出: ${path.join(DIR, `perf-anatomy-${TAG}.json`)}`);
