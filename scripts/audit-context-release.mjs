// 上下文收体的空间释放量化审计(交底书03 独立权利要求 6 的实测举证)
//
// 目的:采集"收体生效前 / 收体生效后"两组指标,给出**可比较的数字**,
//       而不是"看起来变大了"。这是该件从"定性描述"转为"可验收"的关键一环。
//
// 采集项(与说明书模块 E 一致):
//   chromeAreaRatio  常驻浮层遮挡面积占比
//   overlappedPairs  浮层两两重叠对数
//   sceneFreeRatio   三维主场景净空比例(= 1 - 遮挡占比)
//   collapsedCount   处于收体态(仅有标题条高度)的面板数
//
// 用法:node scripts/audit-context-release.mjs [url]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || LIVE_BASE;
const isLocal = /127\.0\.0\.1|localhost/.test(url);
const proxy = isLocal ? {} : {
  proxy: { server: process.env.HTTP_PROXY || 'http://127.0.0.1:3067', bypass: 'localhost,127.0.0.1,::1' },
};
const OUT = 'docs/screenshots/ux-audit';
mkdirSync(OUT, { recursive: true });

// 统一采集函数(在页面上下文执行):只统计常驻浮层,排除全屏容器与 3D canvas
const PROBE = () => {
  const VW = innerWidth, VH = innerHeight;
  const vis = (el) => {
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.01;
  };
  const roots = [...document.body.children].filter(vis);
  const panels = roots.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      id: el.id || String(el.className || el.tagName).slice(0, 18),
      x: Math.round(r.x), y: Math.round(r.y),
      w: Math.round(r.width), h: Math.round(r.height),
      area: Math.round(r.width * r.height),
      collapsed: el.classList.contains('ctx-collapse'),
      dimmed: el.classList.contains('ctx-dim'),
    };
  });
  const chrome = panels.filter((p) => p.w < VW * 0.98 && p.h < VH * 0.98 && p.area > 0);
  const chromeArea = chrome.reduce((s, p) => s + p.area, 0);
  let pairs = 0;
  for (let i = 0; i < chrome.length; i += 1) {
    for (let j = i + 1; j < chrome.length; j += 1) {
      const a = chrome[i], b = chrome[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 2 && oy > 2) pairs += 1;
    }
  }
  return {
    viewport: { w: VW, h: VH },
    panelCount: panels.length,
    chromeAreaRatio: +(chromeArea / (VW * VH)).toFixed(4),
    sceneFreeRatio: +(1 - chromeArea / (VW * VH)).toFixed(4),
    overlappedPairs: pairs,
    collapsedCount: panels.filter((p) => p.collapsed).length,
    dimmedCount: panels.filter((p) => p.dimmed).length,
    heights: chrome.map((p) => ({ id: p.id, h: p.h })),
  };
};

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...proxy,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(15000);

// 关掉引导卡,得到"裸"布局
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button,div,a')].find((x) => /开始体验/.test(x.textContent || ''));
  if (b) b.click();
});
await page.waitForTimeout(2200);

// 基线:无设备选中、无收体
const base = await page.evaluate(PROBE);
await page.screenshot({ path: `${OUT}/10-context-before.png` });

// 选中一台设备(用调试钩子,绕过 3D 拾取的不确定性)
const picked = await page.evaluate(() => {
  const fn = window.__DEVICE_SELECT__;
  if (typeof fn !== 'function') return null;
  for (const k of ['furnace', 'edging', 'cutting', 'igpress', 'agv']) {
    try { fn(k); return k; } catch { /* 下一个 */ }
  }
  return null;
});
await page.waitForTimeout(1600);
const selected = await page.evaluate(PROBE);

// 开启收体让位(点上下文条的切换按钮),得到"收体生效"后的指标
const toggled = await page.evaluate(() => {
  const btn = document.querySelector('#contextbar .ctx-collapse-btn');
  if (!btn) return false;
  btn.click();
  return true;
});
await page.waitForTimeout(1600);
const released = await page.evaluate(PROBE);
await page.screenshot({ path: `${OUT}/11-context-after.png` });

// 退出上下文:必须走"取消设备选中"这一路径(selectDevice(null)),
// 因为上下文条的清除按钮只清 context、不隐藏设备详情面板,二者是两条不同的入口。
const restored = await page.evaluate(async () => {
  if (typeof window.__DEVICE_SELECT__ === 'function') {
    window.__DEVICE_SELECT__(null);
    await new Promise((r) => setTimeout(r, 1200));
    return 'device-select(null)';
  }
  const clear = document.querySelector('#contextbar .ctx-clear');
  if (clear) { clear.click(); return 'ctx-clear'; }
  return 'none';
});
await page.waitForTimeout(1600);
const afterClear = await page.evaluate(PROBE);

const d = {
  chromeAreaRatio: +(base.chromeAreaRatio - released.chromeAreaRatio).toFixed(4),
  sceneFreeRatio: +(released.sceneFreeRatio - base.sceneFreeRatio).toFixed(4),
  overlappedPairs: base.overlappedPairs - released.overlappedPairs,
};
const report = {
  url,
  selectedDevice: picked,
  exitPath: restored,
  collapseToggled: toggled,
  before: base,
  selected,
  released,
  afterClear,
  delta: d,
  checks: {
    '收体生效(存在 ctx-collapse 面板)': released.collapsedCount > 0,
    '遮挡占比下降': d.chromeAreaRatio > 0,
    '场景净空比例上升': d.sceneFreeRatio > 0,
    '退出上下文后收体全部撤销': afterClear.collapsedCount === 0,
    '退出后遮挡占比回到基线': Math.abs(afterClear.chromeAreaRatio - base.chromeAreaRatio) <= 0.002,
  },
};

writeFileSync(`${OUT}/context-release.json`, JSON.stringify(report, null, 2));

console.log('=== 上下文收体 · 空间释放量化审计 ===');
console.log('设备选中:', picked || '(钩子不可用)');
console.log('收体切换按钮:', toggled ? '已点击' : '未找到');
console.log('');
console.log('             遮挡占比   场景净空   重叠对数   收体面板数');
const row = (n, r) => console.log(
  `${n.padEnd(10)} ${(r.chromeAreaRatio * 100).toFixed(2).padStart(8)}% ${(r.sceneFreeRatio * 100).toFixed(2).padStart(9)}% `
  + `${String(r.overlappedPairs).padStart(9)} ${String(r.collapsedCount).padStart(11)}`,
);
row('收体前', base);
row('选中后', selected);
row('收体后', released);
row('退出后', afterClear);
console.log('');
console.log(`变化量: 遮挡占比 ${(d.chromeAreaRatio * 100).toFixed(2)} 个百分点 | `
  + `场景净空 ${(d.sceneFreeRatio * 100).toFixed(2)} 个百分点 | 重叠对数 ${d.overlappedPairs}`);
console.log('');
console.log('判据:');
let fail = 0;
for (const [k, v] of Object.entries(report.checks)) {
  console.log(`  ${v ? '✓' : '✗'} ${k}`);
  if (!v) fail += 1;
}
console.log(`\n结果: ${Object.keys(report.checks).length - fail} 通过 / ${fail} 失败`);
await browser.close();
process.exit(fail ? 1 : 0);
