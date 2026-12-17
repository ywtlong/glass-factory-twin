// 线上哨兵 · 免截图变体(node scripts/probe-live-criteria.mjs)
// 背景:2026-11-05 部署后 verify-live.mjs 连续在 page.screenshot 步超时
//   (headless swiftshader 渲染 1440×810 WebGL 过慢),但 **5 项判据的取值
//   (page.evaluate)发生在截图之前**。本探针复用同一判据、跳过截图,
//   用于哨兵卡截图时的降级取证(不改动权威哨兵脚本本身)。
import { createRequire } from 'node:module';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const URL_ARG = process.argv[2] || LIVE_BASE;
const proxyServer = process.env.HTTP_PROXY || process.env.http_proxy || '';

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(20000);
const info = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  return {
    title: document.title,
    bootGone: !document.getElementById('boot'),
    hasCanvas: !!canvas,
    canvasSize: canvas ? canvas.width + 'x' + canvas.height : '-',
    sceneObj: typeof window.__SCENE__,
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    frameErrorSample: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.list().slice(0, 3) : [],
  };
});
await browser.close();

const checks = [
  ['#boot 已移除(初始化完成)', info.bootGone === true],
  ['canvas 存在且非零尺寸', info.hasCanvas && info.canvasSize !== '0x0'],
  ['window.__SCENE__ 为 object(场景图已挂载)', info.sceneObj === 'object'],
  ['主循环 0 帧异常(__FRAME_ERRORS__)', info.frameErrors === 0],
  ['无未捕获 PAGEERROR', pageErrors.length === 0],
];
console.log('真机哨兵(免截图变体) · ' + URL_ARG);
console.log('  标题: ' + info.title + ' · canvas: ' + info.canvasSize + ' · __SCENE__: ' + info.sceneObj + ' · 帧异常: ' + info.frameErrors);
if (info.frameErrorSample.length) console.log('  帧异常样例: ' + JSON.stringify(info.frameErrorSample));
let fail = 0;
for (const [name, ok] of checks) {
  console.log(`  ${ok ? '✓' : '✗'} ${name}`);
  if (!ok) fail += 1;
}
if (pageErrors.length) console.log('  PAGEERROR: ' + pageErrors.join(' | '));
console.log(`\n哨兵 ${checks.length - fail}/${checks.length}`);
process.exit(fail === 0 ? 0 : 1);
