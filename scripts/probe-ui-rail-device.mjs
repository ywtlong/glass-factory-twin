// 操作区域可用性 · 定点复验:边栏展开态 + 设备点击弹面板
// node scripts/probe-ui-rail-device.mjs [url]
// 真实鼠标事件;只在关键节点读 DOM(避免 headless swiftshader 下频繁 reflow 拖死)
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const URL_ARG = process.argv[2] || LIVE_BASE;
const proxyServer = process.env.HTTP_PROXY || process.env.http_proxy || '';
const OUT = 'docs/screenshots/ux-audit';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [], consoleErrors = [], responses404 = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
page.on('response', (r) => { if (r.status() === 404) responses404.push(r.url()); });
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(12000);

// 关闭首访引导(真实鼠标点击按钮中心)
const done = await page.evaluate(() => {
  const b = document.querySelector('#guidedone');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
if (done) { await page.mouse.click(done[0], done[1]); await page.waitForTimeout(900); }

// 页面内轻量状态读取(只读 rail 与 devicepanel,不读整页文本)
const READ = () => {
  const rail = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const kids = [...el.children].map((k) => ({
      tag: k.tagName.toLowerCase(),
      id: k.id || (typeof k.className === 'string' ? k.className.slice(0, 30) : ''),
      vis: getComputedStyle(k).visibility,
      pe: getComputedStyle(k).pointerEvents,
      text: (k.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 26),
    }));
    return {
      cls: el.className,
      inlineTransform: el.style.transform || '(none)',
      computedTransform: cs.transform,
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      kids,
    };
  };
  const dp = document.getElementById('devicepanel');
  const dpr = dp ? dp.getBoundingClientRect() : null;
  return {
    left: rail('leftrail'), right: rail('rightrail'),
    devicePanel: dp ? {
      display: getComputedStyle(dp).display,
      inlineDisplay: dp.style.display,
      rect: [Math.round(dpr.x), Math.round(dpr.y), Math.round(dpr.width), Math.round(dpr.height)],
      text: (dp.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 110),
    } : null,
    activeDev: window.__DEVICE_MONITOR__ ? window.__DEVICE_MONITOR__.activeDev : '(no-hook)',
    railState: window.__LAYOUT_SHELL__ ? window.__LAYOUT_SHELL__._railState?.() : '(no-hook)',
  };
};

const log = [];
const mark = async (name) => {
  const s = await page.evaluate(READ);
  log.push({ name, ...s });
  const brief = (r) => r ? `${r.cls} transform=${r.computedTransform} rect=${r.rect.join(',')} 子面板可见=${r.kids.filter((k) => k.vis === 'visible').length}/${r.kids.length}` : 'null';
  console.log(`【${name}】`);
  console.log(`  左栏 ${brief(s.left)}`);
  console.log(`  右栏 ${brief(s.right)}`);
  console.log(`  设备面板 ${JSON.stringify(s.devicePanel)} activeDev=${s.activeDev}`);
  return s;
};

await mark('初始(引导已关闭)');

// ① 左边缘带 hover → 期望 left 栏滑入 x=0 且子面板可见
await page.mouse.move(3, 400);
await page.waitForTimeout(900);
const hoverL = await mark('悬停左边缘带(peek)');

// ② 真实点击左把手 → 期望 pinned 展开且子面板可见
const handle = await page.evaluate(() => {
  const h = document.querySelector('#leftrail .rail-handle');
  if (!h) return null;
  const r = h.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
if (handle) { await page.mouse.click(handle[0], handle[1]); await page.waitForTimeout(900); }
const pinnedL = await mark('点击左把手(pinned)');

// ③ 右边缘带 hover
await page.mouse.move(1437, 400);
await page.waitForTimeout(900);
await mark('悬停右边缘带(peek)');
await page.mouse.move(720, 400);
await page.waitForTimeout(300);

// ④ 设备投影坐标 → 真实点击 → 设备面板应出现且 activeDev 非空
const proj = await page.evaluate(() => {
  const keys = ['cutting', 'edging', 'furnace', 'washing', 'agv', 'uptable', 'breaktable', 'quench', 'igpress', 'asrs'];
  const out = [];
  for (const k of keys) {
    try {
      const p = window.__DEVICE_PROJECT__ ? window.__DEVICE_PROJECT__(k) : null;
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const x = Math.round(p[0]), y = Math.round(p[1]);
      if (x < 60 || x > 1380 || y < 60 || y > 630) continue;
      const hit = document.elementFromPoint(x, y);
      out.push({ key: k, x, y, ndcZ: p[2], hit: hit ? `${hit.tagName.toLowerCase()}#${hit.id || ''}` : 'null' });
    } catch (e) { /* 忽略单键失败 */ }
  }
  return out;
});
console.log('设备投影候选: ' + JSON.stringify(proj.slice(0, 8)));
const target = proj.find((p) => /canvas/.test(p.hit)) || proj[0];
if (target) {
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(1100);
  await mark(`点击设备 ${target.key} (${target.x},${target.y}) 命中 ${target.hit}`);
  // 再点一次看 toggle(取消选中)
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(700);
  await mark(`再次点击设备 ${target.key}(toggle)`);
}

const report = {
  url: URL_ARG, guideClosed: !!done, target, log,
  hoverLeft: hoverL.left, pinnedLeft: pinnedL.left,
  pageErrors, consoleErrors, responses404,
  frameErrors: await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1)),
};
writeFileSync(`${OUT}/rail-device-report.json`, JSON.stringify(report, null, 2));
console.log(`\n404 资源: ${JSON.stringify(responses404)}`);
console.log(`PAGEERROR ${pageErrors.length} · CONSOLE_ERROR ${consoleErrors.length} · 帧异常 ${report.frameErrors}`);
console.log('报告: ' + `${OUT}/rail-device-report.json`);
await browser.close();
