// 操作区域可用性走查 · 阶段一:真机界面清单 + 截图 + 遮挡检测
// node scripts/probe-ui-inventory.mjs [url]
// 只做观测与真实点击前的静态取证,不注入任何业务状态。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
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
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 240)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 240)); });
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(20000);

// 关闭首访引导卡(真实点击,不是 JS 直接调业务函数)
const startBtn = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button,div,a')].find(
    (x) => /开始体验/.test(x.textContent || '') && x.getBoundingClientRect().width > 0
  );
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), text: (b.textContent || '').trim().slice(0, 40) };
});
if (startBtn) {
  await page.mouse.click(startBtn.x, startBtn.y);
  await page.waitForTimeout(1800);
}

const inv = await page.evaluate(() => {
  const vis = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity <= 0.01) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  // 顶层 UI 容器
  const roots = [...document.body.children].map((el) => ({
    tag: el.tagName.toLowerCase(),
    id: el.id || '',
    cls: (typeof el.className === 'string' ? el.className : '').slice(0, 60),
    rect: rect(el),
    visible: vis(el),
    z: getComputedStyle(el).zIndex,
    pe: getComputedStyle(el).pointerEvents,
    text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90),
  }));

  // 所有可见可点击元素(按钮 + 带 data-* 动作 + 显式 cursor:pointer 的元素)
  const cand = [...document.querySelectorAll('button,[role="button"],[data-act],[data-fx],[data-key],[data-view],a,[data-tip]')];
  const clickables = cand.filter(vis).map((el) => {
    const [x, y, w, h] = rect(el);
    const cx = Math.round(x + w / 2), cy = Math.round(y + h / 2);
    const hit = document.elementFromPoint(cx, cy);
    const hitTag = hit ? `${hit.tagName.toLowerCase()}#${hit.id || ''}.${(typeof hit.className === 'string' ? hit.className : '').split(' ')[0]}` : 'null';
    const covered = !!hit && !(hit === el || el.contains(hit) || hit.contains(el));
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      act: el.getAttribute('data-act') || el.getAttribute('data-fx') || el.getAttribute('data-key') || el.getAttribute('data-view') || '',
      tip: el.getAttribute('data-tip') || el.getAttribute('title') || el.getAttribute('aria-label') || '',
      text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
      rect: [x, y, w, h],
      cx, cy, covered, hitTag,
      parent: el.parentElement ? (el.parentElement.id || (typeof el.parentElement.className === 'string' ? el.parentElement.className.slice(0, 40) : '')) : '',
    };
  });
  return {
    title: document.title,
    bootGone: !document.getElementById('boot'),
    canvas: (() => { const c = document.querySelector('canvas'); return c ? `${c.width}x${c.height}` : '-'; })(),
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    viewport: [innerWidth, innerHeight],
    bodyTextLen: (document.body.innerText || '').length,
    roots,
    clickableCount: clickables.length,
    clickables,
  };
});

writeFileSync(`${OUT}/inventory.json`, JSON.stringify(inv, null, 2));
console.log(`界面清单 · ${URL_ARG}`);
console.log(`标题 ${inv.title} · boot移除 ${inv.bootGone} · canvas ${inv.canvas} · 帧异常 ${inv.frameErrors} · 可见可点击 ${inv.clickableCount}`);
console.log('顶层容器:');
for (const r of inv.roots) console.log(`  ${r.visible ? 'V' : '·'} ${r.tag}#${r.id || r.cls} ${JSON.stringify(r.rect)} z=${r.z} pe=${r.pe} | ${r.text.slice(0, 60)}`);
console.log('可点击元素(前 80):');
for (const c of inv.clickables.slice(0, 80)) {
  console.log(`  [${c.covered ? '遮挡' : '可点'}] ${c.tag}#${c.id} act=${c.act} "${c.text}" ${JSON.stringify(c.rect)} tip=${c.tip.slice(0, 30)} 命中=${c.hitTag}`);
}
console.log(`\n遮挡数 ${inv.clickables.filter((c) => c.covered).length} / ${inv.clickableCount}`);
console.log(`PAGEERROR ${pageErrors.length} · CONSOLE_ERROR ${consoleErrors.length}`);
if (pageErrors.length) console.log('  ' + pageErrors.join(' | '));
if (consoleErrors.length) console.log('  ' + consoleErrors.slice(0, 5).join(' | '));

// 截图(独立超时保护:headless swiftshader 截图可能很慢,失败不阻断清单)
try {
  await Promise.race([
    page.screenshot({ path: `${OUT}/inventory-1440x810.png`, timeout: 90000 }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('截图超时(90s)')), 95000)),
  ]);
  console.log('截图 ✓ ' + `${OUT}/inventory-1440x810.png`);
} catch (e) {
  console.log('截图 ✗ ' + e.message);
}
await browser.close();
