// 折射开关漏网材质审计(2026-11-09):定位「开关已关但透射通道仍在跑」的残余材质
// 用法: node scripts/probe-refraction-audit.mjs [url]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const URL_ARG = process.argv[2] || 'http://127.0.0.1:5203/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(9000);

const data = await page.evaluate(() => {
  const found = [];
  const seen = new Set();
  window.__SCENE__.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of ms) {
      if (m && typeof m.transmission === 'number' && m.transmission > 0 && !seen.has(m)) {
        seen.add(m);
        let parentName = '';
        let p = o.parent;
        while (p && !parentName) { if (p.name) parentName = p.name; p = p.parent; }
        found.push({ type: m.type, transmission: m.transmission, objName: o.name || '(anon)',
          parent: parentName || '(root)', visible: o.visible });
      }
    }
  });
  const perf = typeof window.__PERF__ === 'function' ? window.__PERF__() : null;
  return {
    transmissiveMaterials: found.length,
    items: found.slice(0, 25),
    drawCalls: perf?.renderer?.drawCalls ?? null,
    triangles: perf?.renderer?.triangles ?? null,
    toggle: typeof window.__GLASS_REFRACTION__?.stats === 'function'
      ? window.__GLASS_REFRACTION__.stats() : null,
    quality: typeof window.__QUALITY__?.snapshot === 'function'
      ? window.__QUALITY__.snapshot().knobs : null,
  };
});
await browser.close();
writeFileSync('docs/screenshots/refraction-audit.json', JSON.stringify({ at: new Date().toISOString(), url: URL_ARG, errors, ...data }, null, 2));
console.log(JSON.stringify(data, null, 2));
