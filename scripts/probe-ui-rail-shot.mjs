// 展开态视觉证据:左右信息栏同时展开后的真机截图
// node scripts/probe-ui-rail-shot.mjs http://127.0.0.1:5199/
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const URL_ARG = process.argv[2] || 'http://127.0.0.1:5199/';
const OUT = 'docs/screenshots/ux-audit';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(12000);
const done = await page.evaluate(() => {
  const b = document.querySelector('#guidedone');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
if (done) { await page.mouse.click(done[0], done[1]); await page.waitForTimeout(700); }
await page.addStyleTag({ content: '#leftrail,#rightrail{transition:none !important;}' });

// 左栏钉住 → 右栏悬停,两侧同时展开
await page.mouse.move(3, 400);
await page.waitForTimeout(350);
const h = await page.evaluate(() => {
  const el = document.querySelector('#leftrail .rail-handle');
  const r = el.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
await page.mouse.click(h[0], h[1]);
await page.waitForTimeout(350);
await page.mouse.move(1437, 400);
await page.waitForTimeout(600);

const state = await page.evaluate(() => {
  const one = (id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    const kids = [...el.children].filter((k) => !k.classList.contains('rail-handle'));
    return { x: Math.round(r.x), visible: kids.filter((k) => getComputedStyle(k).visibility === 'visible').length, total: kids.length,
      text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 100) };
  };
  return { left: one('leftrail'), right: one('rightrail') };
});
console.log('展开态: ' + JSON.stringify(state));
try {
  await Promise.race([
    page.screenshot({ path: `${OUT}/rail-expanded-fixed.png`, timeout: 90000 }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('截图超时 90s')), 95000)),
  ]);
  console.log('截图 ✓ ' + `${OUT}/rail-expanded-fixed.png`);
} catch (e) { console.log('截图 ✗ ' + e.message); }
await browser.close();
