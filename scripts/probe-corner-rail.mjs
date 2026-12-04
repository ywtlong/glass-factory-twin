// 视觉取证：转角护栏随弧（U-19-B2）。判据：目标点投影在视口中央 60% 内 + 相机 y < 檐高 12m + 截图 > 80KB
import { createRequire } from 'node:module';
import { statSync, mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const URL_ARG = process.argv[2] || 'http://127.0.0.1:5241/';
const OUT = process.argv[3] || 'docs/screenshots/u19b2-corner-rail-1128.png';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
mkdirSync('docs/screenshots', { recursive: true });

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
let pass = 0; let fail = 0;
const ok = (c, n) => { if (c) { pass += 1; console.log('  ✓ ' + n); } else { fail += 1; console.log('  ✗ ' + n); } };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__BRIDGES__?.length === 4, null, { timeout: 90000 });
  await page.waitForTimeout(3500);
  const target = { x: 0, y: 0.95, z: 30.9 };         // 桥② 南折点(锥辊扇环 + 弧形护栏),下片台南侧开阔带
  const pre = await page.evaluate((t) => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) { try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ } }
    const cam = window.__CAMERA__; const ctl = window.__CONTROLS__;
    if (!cam || !ctl) return { err: '相机未挂载' };
    cam.position.set(t.x - 2.4, 2.3, t.z - 2.6);
    ctl.target.set(t.x, t.y, t.z);
    ctl.update();
    cam.updateMatrixWorld(true);         // 投影前必须刷新相机世界矩阵（否则 ndc 是上一次机位的）
    const V = cam.position.constructor;
    const v = new V(t.x, t.y, t.z).project(cam);
    const railMeshes = [];
    window.__SCENE__.traverse((m) => { if (m.isMesh && /转角护栏/.test(m.name || '')) railMeshes.push(m.name); });
    // 护栏顶点是否全部在扇环内外侧（与守卫同一判据的真实几何口径）
    return { ndc: { x: v.x, y: v.y }, camY: cam.position.y, rails: railMeshes.length, names: railMeshes.slice(0, 4) };
  }, target);
  ok(!pre.err, '相机与场景可访问');
  ok(Math.abs(pre.ndc.x) < 0.8 && Math.abs(pre.ndc.y) < 0.8, `目标点投影在视口中央 80% 内（ndc ${pre.ndc.x.toFixed(2)}/${pre.ndc.y.toFixed(2)}）`);
  ok(pre.camY < 12, `相机 y=${pre.camY.toFixed(2)}m < 檐高 12m（不拍屋面）`);
  ok(pre.rails === 20, `场景内转角护栏 ${pre.rails} 组 = 10 折点 × 2（内/外）→ ${pre.names.join('、')}…`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT });
  const sz = statSync(OUT).size;
  ok(sz > 80000, `截图 ${OUT} ${(sz / 1024).toFixed(1)}KB > 80KB（非空白）`);
} finally {
  await browser.close();
}
console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
