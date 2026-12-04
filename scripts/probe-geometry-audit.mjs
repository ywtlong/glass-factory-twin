// 几何真实性/无效面数专项审计(只读取证,不进入 test-* 全量回归)
// 用法: node scripts/probe-geometry-audit.mjs [url] [tag]
// 输出: docs/screenshots/geometry-audit-<tag>.json
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(PROJECT, 'docs/screenshots');
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const URL_ARG = process.argv[2] || 'http://127.0.0.1:5203/';
const TAG = process.argv[3] || 'now';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(6000);
const data = await page.evaluate(() => {
  const S = window.__SCENE__;
  if (!S) return { error: '无 __SCENE__' };
  const tri = (g) => g ? ((g.index ? g.index.count : (g.attributes.position?.count || 0)) / 3) : 0;
  const dim = (g) => {
    if (!g) return [0, 0, 0];
    if (!g.boundingBox) { try { g.computeBoundingBox(); } catch (_) { /* 忽略 */ } }
    const b = g.boundingBox;
    return b ? [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z] : [0, 0, 0];
  };
  const primitiveKey = (g) => {
    if (!g || !/Box|Cylinder|Sphere|Cone|Plane|Torus|Circle|Ring/.test(g.type || '')) return null;
    try { return `${g.type}:${JSON.stringify(g.parameters || {})}`; } catch (_) { return null; }
  };
  const topOf = (o) => {
    let p = o;
    while (p.parent && p.parent !== S) p = p.parent;
    return p.name || '(未命名顶层组)';
  };
  const pathOf = (o) => {
    const a = [];
    for (let p = o; p && p !== S; p = p.parent) if (p.name) a.unshift(p.name);
    return a.join('/');
  };
  const typeStats = new Map(), groups = new Map(), primitive = new Map();
  const invalid = [], hidden = [], tinyDense = [], topGeometries = [];
  const seenGeo = new Set();
  let visibleMesh = 0, hiddenMesh = 0, castShadow = 0, receiveShadow = 0;
  let logicalTriangles = 0, renderedTriangles = 0;
  S.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const count = o.isInstancedMesh ? o.count : 1;
    const t = tri(g);
    logicalTriangles += t;
    renderedTriangles += t * count;
    if (o.visible) visibleMesh++; else hiddenMesh++;
    if (o.castShadow) castShadow++;
    if (o.receiveShadow) receiveShadow++;
    const tn = g.type || 'BufferGeometry';
    const ts = typeStats.get(tn) || { geometries: 0, refs: 0, instances: 0, triangles: 0 };
    ts.refs += 1; ts.instances += count; ts.triangles += t * count;
    typeStats.set(tn, ts);
    const gn = topOf(o);
    const gs = groups.get(gn) || { meshes: 0, instances: 0, triangles: 0, uniqueGeometries: new Set() };
    gs.meshes += o.isInstancedMesh ? 0 : 1;
    gs.instances += count;
    gs.triangles += t * count;
    gs.uniqueGeometries.add(g.uuid);
    groups.set(gn, gs);
    const pk = primitiveKey(g);
    if (pk) {
      const ps = primitive.get(pk) || { type: g.type, parameters: g.parameters, geometries: new Set(), refs: 0, instances: 0, trianglesEach: t };
      ps.geometries.add(g.uuid); ps.refs += 1; ps.instances += count;
      primitive.set(pk, ps);
    }
    if (!seenGeo.has(g.uuid)) {
      seenGeo.add(g.uuid);
      const d = dim(g);
      const pos = g.attributes.position;
      let nan = 0;
      if (pos) {
        const a = pos.array;
        const stride = Math.max(1, Math.floor(a.length / 3000));
        for (let i = 0; i < a.length; i += stride) if (!Number.isFinite(a[i])) nan++;
      }
      if (!pos || pos.count < 3 || t <= 0 || nan > 0) invalid.push({ name: pathOf(o), type: g.type, vertices: pos?.count || 0, indexCount: g.index?.count ?? null, triangles: t, nan });
      const maxD = Math.max(...d);
      if (t >= 100 && maxD <= 0.35) tinyDense.push({ name: pathOf(o), type: g.type, triangles: t, size: d.map((v) => +v.toFixed(3)) });
      topGeometries.push({ name: pathOf(o), type: g.type, triangles: t, size: d.map((v) => +v.toFixed(2)), parameters: g.parameters || null });
    }
    let visible = true;
    for (let p = o; p && p !== S; p = p.parent) if (!p.visible) { visible = false; break; }
    if (!visible) hidden.push({ name: pathOf(o), type: g.type, triangles: t * count });
  });
  const prims = [...primitive.values()].map((p) => ({
    type: p.type, parameters: p.parameters, uniqueGeometries: p.geometries.size,
    refs: p.refs, instances: p.instances, trianglesEach: p.trianglesEach,
    redundantGeometries: p.geometries.size - 1,
  })).filter((p) => p.redundantGeometries > 0).sort((a, b) => b.redundantGeometries - a.redundantGeometries);
  const groupRows = [...groups.entries()].map(([name, g]) => ({
    name, meshes: g.meshes, instances: g.instances, triangles: g.triangles, uniqueGeometries: g.uniqueGeometries.size,
  })).sort((a, b) => b.triangles - a.triangles);
  return {
    totals: {
      visibleMesh, hiddenMesh, effectiveHidden: hidden.length, castShadow, receiveShadow,
      uniqueGeometries: seenGeo.size, logicalTriangles, renderedTriangles,
      primitiveDuplicateGeometries: prims.reduce((a, p) => a + p.redundantGeometries, 0),
      primitiveDuplicateTypes: prims.length,
    },
    invalid, hidden: hidden.slice(0, 80),
    groupTriangles: groupRows.slice(0, 25),
    typeStats: [...typeStats.entries()].map(([type, s]) => ({ type, ...s })).sort((a, b) => b.triangles - a.triangles),
    duplicatePrimitives: prims.slice(0, 50),
    tinyDense: tinyDense.sort((a, b) => b.triangles - a.triangles).slice(0, 50),
    topGeometries: topGeometries.sort((a, b) => b.triangles - a.triangles).slice(0, 35),
    frameErrors: window.__FRAME_ERRORS__?.count?.() ?? -1,
  };
});
await browser.close();
const out = { tag: TAG, at: new Date().toISOString(), url: URL_ARG, pageErrors, ...data };
const file = path.join(OUT_DIR, `geometry-audit-${TAG}.json`);
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(`=== 几何审计 ${TAG} ===`);
console.log(JSON.stringify(data.totals, null, 2));
console.log(`无效几何 ${data.invalid?.length ?? '-'} · 有效隐藏 ${data.totals?.effectiveHidden ?? '-'} · 帧异常 ${data.frameErrors}`);
console.log('组级三角形热点:');
for (const g of (data.groupTriangles || []).slice(0, 12)) console.log(`  ${g.triangles} tri / ${g.instances} 实例 / ${g.uniqueGeometries} 几何 · ${g.name}`);
console.log(`可去重基础几何 ${data.totals?.primitiveDuplicateGeometries ?? '-'} 个（${data.totals?.primitiveDuplicateTypes ?? '-'} 类）`);
console.log(`输出: ${file}`);
