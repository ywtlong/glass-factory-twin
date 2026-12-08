// 油污贴面视觉取证（像素级最终仲裁，逐实例）
// ---------------------------------------------------------------------------
// 为什么不用「机位搜索 + 包围盒遮挡」：
//   试过搜索 5 高度 × 3 半径 × 8 方位 = 120 个机位，全部被判"遮挡"，且遮挡点
//   (9.1,19.3,30.2) 根本不在目标附近 —— 说明包围盒法把屋顶/墙体也算成遮挡物，
//   判据本身不可用（比"没判据"更糟：它会稳定地误报）。
//   项目也没有把 THREE/Raycaster 暴露到 window，外部拿不到真射线
//   （真射线判据放在 verify-floor-stains.mjs 里，通过页面 three chunk 动态发现）。
//
// 改用**像素比对**，并**逐实例**做（不能只测一个点）：
//   相机垂直俯视该实例锚点（相机在锚点正上方、屋顶之下），
//   有贴面 / 无贴面各截一张 120×120 邻域，两张必须不同。
//   · 像素是渲染结果，不受遮挡判断错误影响；
//   · 逐实例覆盖全部 5 张贴面 —— 首版只测 1 个点，而那个点正好被高压釜盖住，
//     全屏有差异（别的实例在画面里）却判不出目标处不可见。
import { createRequire } from 'node:module';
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
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 120000 });
  await page.waitForFunction(() => !!window.__FLOOR_STAINS__, null, { timeout: 15000 });
  await page.waitForTimeout(800);

  // 关引导 + 停镜头系统 + 藏浮层（否则面板会挡住画面中心）
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none !important;animation:none !important}' });
  const btn = await page.$('text=开始体验');
  if (btn) {
    const b = await btn.boundingBox();
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  }
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    if (window.__AUTOTOUR__ && window.__AUTOTOUR__.stop) window.__AUTOTOUR__.stop();
    if (window.__FOLLOW__ && window.__FOLLOW__.stop) window.__FOLLOW__.stop();
    // 隐藏所有浮层：只留 canvas
    for (const n of document.body.querySelectorAll('div,aside,header,section')) {
      if (n.querySelector && n.querySelector('canvas')) continue;
      if (n.tagName === 'CANVAS') continue;
      const cs = getComputedStyle(n);
      if (cs.position === 'fixed' || cs.position === 'absolute') n.style.visibility = 'hidden';
    }
  });
  await page.waitForTimeout(300);

  const hook = await page.evaluate(() => window.__FLOOR_STAINS__);
  ok(hook && hook.ok === true && Array.isArray(hook.anchors) && hook.anchors.length === 5,
    '钩子给出 5 个锚点（逐实例取证的对象来自产品自己）',
    hook && hook.anchors ? `${hook.anchors.length} 个` : (hook && hook.error) || '');
  const anchors = (hook && hook.anchors) || [];

  const frames = (n) => page.evaluate((k) => new Promise((res) => {
    let i = 0;
    const tick = () => { i += 1; if (i >= k) res(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), n);

  const setCam = (a) => page.evaluate((t) => {
    const camera = window.__CAMERA__;
    const ctl = window.__CONTROLS__ || null;
    if (!camera) return { ok: false };
    camera.position.set(t.x, 3.0, t.z + 0.01); // +0.01 避免 lookAt 与 up 共线
    if (ctl && ctl.target) { ctl.target.set(t.x, 0, t.z); ctl.update(); }
    else camera.lookAt(t.x, 0, t.z);
    camera.updateMatrixWorld(true);
    const v = camera.position.clone().set(t.x, 0.004, t.z).project(camera);
    return {
      ok: true, y: camera.position.y,
      sx: Math.round((v.x * 0.5 + 0.5) * window.innerWidth),
      sy: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight),
      w: window.innerWidth, h: window.innerHeight,
    };
  }, a);

  const showStains = (v) => page.evaluate((vis) => {
    window.__SCENE__.traverse((o) => { if (o && o.name === '油污/积水贴面(IM)') o.visible = vis; });
  }, v);

  const results = [];
  for (let i = 0; i < anchors.length; i += 1) {
    const a = anchors[i];
    const cam = await setCam({ x: a.x, z: a.z });
    ok(cam.ok === true, `#${i} 相机就位（锚点正上方俯视）`, cam.ok ? `y=${cam.y} · (${a.x.toFixed(2)}, ${a.z.toFixed(2)})` : '');
    ok(cam.ok && Math.abs(cam.sx - cam.w / 2) < 40 && Math.abs(cam.sy - cam.h / 2) < 40,
      `#${i} 锚点投影在画面正中（垂直俯视必然成立）`, cam.ok ? `${cam.sx},${cam.sy} / ${cam.w},${cam.h}` : '');
    await frames(25);
    const clip = { x: Math.max(0, cam.sx - 60), y: Math.max(0, cam.sy - 60), width: 120, height: 120 };
    const regionA = await page.screenshot({ clip });
    if (i === 0) await page.screenshot({ path: 'docs/screenshots/floor-stains-topdown.png' });
    await showStains(false);
    await frames(15);
    const regionB = await page.screenshot({ clip });
    if (i === 0) await page.screenshot({ path: 'docs/screenshots/floor-stains-topdown-hidden.png' });
    await showStains(true);
    const differs = Buffer.compare(regionA, regionB) !== 0;
    ok(differs, `#${i} ${a.station}/${a.kind} 锚点 120×120 邻域 有/无贴面像素不同`,
      `有 ${regionA.length} B / 无 ${regionB.length} B`);
    results.push({ i, station: a.station, kind: a.kind, differs });
  }

  ok(results.length === 5 && results.every((r) => r.differs),
    '5 张贴面逐个都在画面里可见（首版 5/5 被设备盖住）',
    results.map((r) => `#${r.i}${r.differs ? '✓' : '✗'}`).join(' '));
  console.log('截图: docs/screenshots/floor-stains-topdown.png / -hidden.png（#0 实例）');
} finally {
  await browser.close();
}
console.log(failed === 0 ? '\n视觉取证：全部通过' : `\n视觉取证：${failed} 项失败`);
process.exit(failed === 0 ? 0 : 1);
