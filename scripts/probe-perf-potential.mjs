// 一次性取证:统计「白名单组内同材质桶的件数分布」—— 定位 minCount=8 门槛下
// 被放弃的合并机会(材质碎片化 = 同材质桶 < 8 件但合计 mesh 很多)。
// 零源码改动:直接在浏览器 evaluate 里复算,不动产品代码。
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5205/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(9000);

const data = await page.evaluate(() => {
  const S = window.__SCENE__;
  if (!S) return { err: 'noSCENE' };
  const isEmissive = (mat) => !!(mat && mat.emissive && (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0));
  // 按顶层组统计:组内所有普通 mesh 按材质 uuid 分桶
  const topGroups = new Map();
  const scene = window.__SCENE_OBJ__ || null;
  // __PERF__ 只有计数;需要真实场景对象 —— 从 __RENDERER__ 拿不到 scene,用全局钩子
  // 项目把 scene 挂在 window.__SCENE__(对象),直接遍历
  const root = (typeof window.__SCENE__ === 'object' && window.__SCENE__ && window.__SCENE__.children) ? window.__SCENE__ : null;
  if (!root) return { err: 'sceneObjNotExposed' };
  const rows = [];
  const walk = (g) => {
    for (const child of g.children) {
      if (!child.name || typeof child.traverse !== 'function') continue;
      // 只统计「命名顶层组」(与 perf-anatomy groups 口径一致)
      let meshes = 0, inst = 0;
      const buckets = new Map();
      child.traverse((o) => {
        if (!o || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) { if (o && o.isInstancedMesh) inst += 1; return; }
        if (isEmissive(o.material)) { meshes += 1; return; } // 发光件计 mesh 但不进桶
        if (!o.geometry || !o.material || Array.isArray(o.material)) return;
        meshes += 1;
        const k = o.material.uuid;
        buckets.set(k, (buckets.get(k) || 0) + 1);
      });
      if (meshes >= 40) {
        const dist = [...buckets.values()].sort((a, b) => b - a);
        const big8 = dist.filter((n) => n >= 8).reduce((s, n) => s + n, 0);
        const small = dist.filter((n) => n < 8).reduce((s, n) => s + n, 0);
        rows.push({ name: child.name, meshes, inst, buckets: dist.length, big8, small, top: dist.slice(0, 6) });
      }
      walk(child);
    }
  };
  walk(root);
  rows.sort((a, b) => b.small - a.small);
  return { at: new Date().toISOString(), rows };
});

writeFileSync('docs/screenshots/perf-potential-buckets.json', JSON.stringify(data, null, 1));
console.log(JSON.stringify(data, null, 1).slice(0, 6000));
await browser.close();
