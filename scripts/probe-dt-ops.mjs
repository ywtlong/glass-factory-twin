// DT-402/403/405 真机探针：运营面板存在、数据来源标注、瓶颈/原因渲染、情景按钮、无帧错误。
// 用法：node scripts/probe-dt-ops.mjs [url]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5299/';
const isLocal = /127\.0\.0\.1|localhost/.test(url);
const proxy = isLocal ? {} : {
  proxy: { server: process.env.HTTP_PROXY || 'http://127.0.0.1:3067', bypass: 'localhost,127.0.0.1,::1' },
};
const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...proxy,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => !document.querySelector('#boot') && window.__GLASS_SIM__ && window.__DT_OPS__, null, { timeout: 120000 });
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button,div,a')].find((x) => /开始体验/.test(x.textContent || ''));
  if (b) b.click();
});
await page.waitForFunction(() => window.__DT_OPS__ && window.__DT_OPS__.ready === true, null, { timeout: 30000 });
await page.waitForTimeout(3000);
// 无头软渲染下仿真时钟推进很慢；显式推进 20s 仿真并刷新一次，验证等待归因链路。
await page.evaluate(() => {
  if (window.__GLASS_SIM__ && typeof window.__GLASS_SIM__.update === 'function') window.__GLASS_SIM__.update(120);
  window.__DT_OPS__?.refresh?.();
});
await page.waitForTimeout(800);

const info = await page.evaluate(() => {
  const panel = document.getElementById('dt-ops-panel');
  const ops = window.__DT_OPS__;
  return {
    panel: !!panel,
    src: panel ? panel.querySelector('.dtops-src')?.textContent || '' : '',
    srcMode: panel ? panel.querySelector('.dtops-src')?.dataset.mode || '' : '',
    text: panel ? panel.textContent : '',
    tick: ops?.tick || 0,
    hasSnapshot: !!(ops && ops.snapshot),
    bottleneckCount: ops?.snapshot?.bottleneckTop?.length || 0,
    reasonCount: ops?.snapshot?.reasonTop?.length || 0,
    lastError: ops?.lastError || null,
    hasDes: !!(ops && ops.des),
    desTotal: ops?.des?.stats?.total || 0,
    desPending: ops?.des?.pending ?? null,
  };
});

ok(info.panel, '运营面板已挂载');
ok(info.src.includes('演示数据'), '数据来源标注为演示数据', info.src);
ok(info.srcMode === 'demo', '数据来源 mode=demo');
ok(info.tick > 0, '采样循环在推进', `tick=${info.tick}`);
ok(info.hasSnapshot, '洞察快照可读');
ok(info.bottleneckCount > 0, '至少一个瓶颈资源', `count=${info.bottleneckCount}`);
ok(info.reasonCount > 0, '至少一条等待原因', `count=${info.reasonCount}`);
ok(info.hasDes && info.desTotal > 0, 'DES 影子在运行', `total=${info.desTotal}`);
ok(!info.lastError, '旁路入口无异常', info.lastError || '');

const action = page.locator('#dt-ops-panel .dtops-action').first();
await action.click();
await page.waitForTimeout(300);
const result = await page.evaluate(() => document.querySelector('#dt-ops-panel .dtops-action-result')?.textContent || '');
ok(result.includes('What-if 估算'), '情景按钮返回 What-if 估算', result.slice(0, 50));

const frameErrors = await page.evaluate(() => window.__FRAME_ERRORS__?.count?.() ?? -1);
ok(frameErrors === 0, '主循环帧异常 0', String(frameErrors));
ok(errors.length === 0, '无未捕获 PAGEERROR', errors[0] || '');

await page.screenshot({ path: `${OUT}/dt-ops-panel.png`, fullPage: false });
console.log(`\n[probe-dt-ops] ${pass} 通过 / ${fail} 失败`);
await browser.close();
if (fail > 0) process.exit(1);
