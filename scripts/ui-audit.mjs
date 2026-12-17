// 驾驶舱交互审计(2026-10-08 固化):量化浮窗遮挡率 / 面板几何 / 点击目标 / 信息密度
// 对照 ISA-101 + High-Performance-HMI 原则取证,输出 JSON + 截图
// 用法:node scripts/ui-audit.mjs [url]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { LIVE_BASE } from './live-sharecode.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || LIVE_BASE;
const isLocal = /127\.0\.0\.1|localhost/.test(url);
const proxy = isLocal ? {} : { proxy: { server: process.env.HTTP_PROXY || 'http://127.0.0.1:3067', bypass: 'localhost,127.0.0.1,::1' } };

mkdirSync('docs/screenshots/ux-audit', { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...proxy,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(16000);
// 关闭引导卡(点开始体验)以得到"裸"布局
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button,div,a')];
  const b = btns.find((x) => /开始体验/.test(x.textContent || ''));
  if (b) b.click();
});
await page.waitForTimeout(2500);
await page.screenshot({ path: 'docs/screenshots/ux-audit/01-default.png' });

const audit = await page.evaluate(() => {
  const VW = innerWidth, VH = innerHeight;
  const vis = (el) => {
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.01;
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  // 顶层 UI 容器(排除 3D canvas 与内部细粒度节点)
  const roots = [...document.body.children].filter(vis);
  const panels = roots.map((el) => ({
    id: el.id || el.className || el.tagName,
    ...rectOf(el),
    z: getComputedStyle(el).zIndex,
    area: Math.round(el.getBoundingClientRect().width * el.getBoundingClientRect().height),
  }));

  // 遮挡率:所有常驻面板(不含全屏容器)面积占视口比
  const viewport = VW * VH;
  const chrome = panels.filter((p) => p.id !== 'app' && p.w < VW * 0.98 && p.h < VH * 0.98);
  const chromeArea = chrome.reduce((s, p) => s + p.area, 0);

  // 互斥两两重叠(常驻浮层)
  const overlapped = [];
  for (let i = 0; i < chrome.length; i += 1) {
    for (let j = i + 1; j < chrome.length; j += 1) {
      const a = chrome[i], b = chrome[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 2 && oy > 2) overlapped.push({ a: a.id, b: b.id, overlapPx: ox * oy });
    }
  }

  // 点击目标尺寸(交互元素,检查 ≥44px 的触控友好度)
  const clickable = [...document.querySelectorAll('button,[role=button],.btn,[data-click],input,select')]
    .filter(vis).map(rectOf);
  const small = clickable.filter((r) => r.w < 44 || r.h < 44);

  // 3D 场景中的标签/牌子(Sprite 或 HTML 叠加)
  const sprites = [...document.querySelectorAll('canvas')].length;

  // 文本密度:可见文本节点数
  const textNodes = [...document.querySelectorAll('*')].filter(
    (el) => vis(el) && el.children.length === 0 && (el.textContent || '').trim().length > 1
  ).length;

  return {
    viewport: { w: VW, h: VH },
    panelCount: panels.length,
    panels,
    chromeAreaRatio: +(chromeArea / viewport).toFixed(3),
    overlappedPairs: overlapped.length,
    overlappedTop: overlapped.sort((a, b) => b.overlapPx - a.overlapPx).slice(0, 6),
    clickableCount: clickable.length,
    smallTargetCount: small.length,
    smallTargetRatio: clickable.length ? +(small.length / clickable.length).toFixed(2) : 0,
    canvasCount: sprites,
    leafTextNodes: textNodes,
  };
});

// 展开左右侧栏再截一张(对比"收边"与"展开"的可读性)
await page.evaluate(() => {
  document.querySelectorAll('.rail-trigger, [class*=rail-trigger]').forEach((el) => el.click());
});
await page.waitForTimeout(1800);
await page.screenshot({ path: 'docs/screenshots/ux-audit/02-rails-expanded.png' });

const audit2 = await page.evaluate(() => {
  const VW = innerWidth, VH = innerHeight;
  const vis = (el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.01; };
  const roots = [...document.body.children].filter(vis);
  const chrome = roots
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width < VW * 0.98 && r.height < VH * 0.98; })
    .map((el) => { const r = el.getBoundingClientRect(); return { id: el.id || el.className, area: Math.round(r.width * r.height) }; });
  return { expandedChromeAreaRatio: +(chrome.reduce((s, p) => s + p.area, 0) / (VW * VH)).toFixed(3) };
});

writeFileSync('docs/screenshots/ux-audit/audit.json', JSON.stringify({ url, ...audit, ...audit2 }, null, 2));
console.log('=== 交互审计 ===');
console.log('视口:', JSON.stringify(audit.viewport));
console.log('常驻浮层数:', audit.panelCount, '| 遮挡面积比:', (audit.chromeAreaRatio * 100).toFixed(1) + '%');
console.log('展开后遮挡面积比:', (audit2.expandedChromeAreaRatio * 100).toFixed(1) + '%');
console.log('浮层两两重叠对数:', audit.overlappedPairs);
audit.overlappedTop.forEach((o) => console.log(`   ${o.a} × ${o.b} = ${o.overlapPx}px²`));
console.log('可点击元素:', audit.clickableCount, '| 小于 44px 的:', audit.smallTargetCount, `(${(audit.smallTargetRatio * 100).toFixed(0)}%)`);
console.log('叶文本节点:', audit.leafTextNodes);
console.log('\n各浮层几何:');
audit.panels.forEach((p) => console.log(`   ${String(p.id).slice(0, 22).padEnd(24)} ${String(p.w).padStart(4)}×${String(p.h).padStart(4)} @ (${p.x},${p.y}) z=${p.z}`));
await browser.close();
