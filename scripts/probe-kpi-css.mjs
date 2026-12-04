// 临时诊断:KPI 卡片两列规则为何未生效(读浏览器计算样式与样式表顺序)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const browser = await chromium.launch({ headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.goto('http://127.0.0.1:5203/', { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(6000);
const r = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('#kpipanel .kpi-card')];
  const row = cards[0]?.parentElement;
  const cs = cards[0] ? getComputedStyle(cards[0]) : null;
  const rs = row ? getComputedStyle(row) : null;
  const matched = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (rule.selectorText && /kpi-card/.test(rule.selectorText)) {
        matched.push({ owner: sheet.ownerNode?.id || sheet.ownerNode?.tagName, sel: rule.selectorText,
          css: rule.style.cssText.slice(0, 160) });
      }
    }
  }
  return {
    cardCount: cards.length,
    card: cs ? { flex: cs.flex, minWidth: cs.minWidth, width: cs.width, boxSizing: cs.boxSizing } : null,
    row: rs ? { display: rs.display, flexWrap: rs.flexWrap, width: rs.width } : null,
    rects: cards.slice(0, 5).map((c) => ({ x: Math.round(c.getBoundingClientRect().x), w: Math.round(c.getBoundingClientRect().width) })),
    matched,
  };
});
console.log(JSON.stringify(r, null, 2));
await browser.close();
