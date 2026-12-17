// M2 独立只读红队 · C 组补证：取证态还原后 computed transform 时间序列（只读）
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const LOCAL = 'http://127.0.0.1:5228/';
const browser = await chromium.launch({ headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  await page.goto(LOCAL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
    document.querySelector('#kpipanel [data-k="out"] .kpi-dev') &&
    document.querySelector('#kpipanel [data-k="out"] .kpi-dev').textContent.length > 0, { timeout: 90000 });
  await page.mouse.move(1350, 120);
  await page.waitForTimeout(600);
  const snap = () => page.evaluate(() => {
    const r = document.querySelector('#rightrail'), e = document.querySelector('#kpipanel');
    const anims = r.getAnimations().map((a) => ({ ct: a.currentTime, state: a.playState }));
    return { cls: r.className, css: r.style.cssText, elCssSame: e.style.cssText,
      transform: getComputedStyle(r).transform, anims };
  });
  const before = await snap();
  console.log('改前    : ' + JSON.stringify(before));
  await page.evaluate(() => {
    const rail = document.querySelector('#rightrail');
    const el = document.querySelector('#kpipanel');
    rail.dataset.probeRestore = JSON.stringify({ cls: rail.className, css: rail.style.cssText });
    el.dataset.probeRestore = el.style.cssText;
    rail.style.setProperty('transition', 'none', 'important');
    rail.classList.remove('collapsed');
    rail.classList.add('pinned');
    void rail.offsetWidth;
  });
  await page.waitForTimeout(500);
  console.log('展开态  : ' + JSON.stringify(await snap()));
  await page.evaluate(() => {
    const rail = document.querySelector('#rightrail');
    const el = document.querySelector('#kpipanel');
    const saved = JSON.parse(rail.dataset.probeRestore || '{}');
    rail.className = saved.cls || '';
    rail.style.cssText = saved.css || '';
    el.style.cssText = el.dataset.probeRestore || '';
    delete rail.dataset.probeRestore;
    delete el.dataset.probeRestore;
  });
  for (const t of [0, 300, 1000, 2000]) {
    if (t) await page.waitForTimeout(t === 300 ? 300 : t === 1000 ? 700 : 1000);
    const s = await snap();
    console.log('还原+' + t + 'ms: cls=' + JSON.stringify(s.cls) + ' css=' + JSON.stringify(s.css) +
      ' transform=' + s.transform + ' anims=' + JSON.stringify(s.anims));
  }
  console.log('改前 transform = ' + before.transform);
} finally {
  await browser.close();
}
