// 性能定向诊断(2026-11-09):定位 16343 drawCalls/帧 的来源,为改进提供可复算证据。
// 用法: node scripts/probe-perf-diag.mjs [url]
// 说明:probe- 前缀,不进 test-*.mjs 回归 glob;只在浏览器内存里临时改可见性/材质,
//       不改任何源码、不写回页面,退出即失效。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const URL_ARG = process.argv[2] || LIVE_BASE;
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
const OUT = path.join('docs', 'screenshots', 'perf-diag.json');
mkdirSync(path.dirname(OUT), { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(9000);

// 一帧后读 __PERF__(renderer.info 为上一帧累计值);headless 帧极慢,故每次等 8 s。
async function sample(label) {
  await page.waitForTimeout(8000);
  return page.evaluate((lbl) => {
    const p = typeof window.__PERF__ === 'function' ? window.__PERF__() : null;
    return { label: lbl, drawCalls: p?.renderer?.drawCalls ?? null,
      triangles: p?.renderer?.triangles ?? null, frame: p?.renderer?.frame ?? null,
      meshes: p?.scene?.meshes ?? null };
  }, label);
}

const baseline = await sample('基线');

// ① 统计透射材质数量,并临时把 transmission 置 0(three 不再触发 transmissionRenderTarget 二次渲染)
const transInfo = await page.evaluate(() => {
  const mats = new Set();
  let count = 0;
  window.__SCENE__.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of ms) {
      if (m && typeof m.transmission === 'number' && m.transmission > 0) {
        mats.add(m); count++;
      }
    }
  });
  for (const m of mats) { m.transmission = 0; m.needsUpdate = true; }
  return { meshRefs: count, uniqueMaterials: mats.size };
});
const noTransmission = await sample('透射材质 transmission=0');

// ② 顶层大组可见性贡献(仅统计,不改回 —— 浏览器退出即失效)
const groups = await page.evaluate(() => {
  const out = [];
  for (const c of window.__SCENE__.children) {
    if (!c.name) continue;
    let n = 0;
    c.traverse((o) => { if (o.isMesh) n++; });
    if (n >= 80) out.push({ name: c.name, meshes: n });
  }
  return out.sort((a, b) => b.meshes - a.meshes).slice(0, 12);
});

await browser.close();
const out = { at: new Date().toISOString(), url: URL_ARG, errors, baseline, transInfo, noTransmission, groups,
  savedTransmissionDrawCalls: (baseline.drawCalls != null && noTransmission.drawCalls != null)
    ? baseline.drawCalls - noTransmission.drawCalls : null };
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
