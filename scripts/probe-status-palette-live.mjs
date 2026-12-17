// 真机探针(2026-11-08 09:49 轮,P1 ⑤ 首子项):验证「状态色单一事实源」在
// **浏览器主循环里真正运行**,而非仅 node 静态守卫(历史全黑事故的结构性盲区)。
// 用法: node scripts/probe-status-palette-live.mjs [url]
// 判据:__STATUSCOLOR__ 钩子存在、SOURCE 四态权威值、state.synced = 7 台设备徽章、
//       panelStatus 覆盖全部 7 台且状态词落四态、gray 判定与异常语义一致、
//       PALETTE 与 SOURCE 逐位同源、帧异常 0、无 PAGEERROR。
// 命名用 probe- 前缀:需浏览器/服务,不得进 test-*.mjs 回归 glob。
import { createRequire } from 'node:module';
import { LIVE_BASE } from './live-sharecode.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || LIVE_BASE;
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
// 等场景初始化 + 0.25s 节流块至少推进数次(headless swiftshader 帧率极低,
// 给足 15s 真实秒;判据不依赖具体仿真秒数,只要求接线已产生非空状态)
await page.waitForTimeout(15000);

const info = await page.evaluate(() => {
  const h = window.__STATUSCOLOR__;
  if (!h) return { missing: true };
  const s = h.state || {};
  return {
    missing: false,
    source: h.SOURCE || null,
    palette: h.PALETTE || null,
    synced: s.synced,
    panelStatus: s.panelStatus || {},
    gray: s.gray || {},
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    // M2 P2-E:全局 dim 的产品侧消费者(消除只写不读死字段),须在真机上被调用并语义自洽
    hasAllNormal: typeof h.allNormal === 'function',
    allNormal: typeof h.allNormal === 'function' ? h.allNormal() : null,
    stateDim: s.dim,
    // 顺带取一台设备的真实状态灯色,验证 2D 面板与单一源同源
    sceneObj: typeof window.__SCENE__,
  };
});
await browser.close();

const SPEC = { idle: '#8a95a3', run: '#8a95a3', warn: '#BA7517', alarm: '#E24B4A' };
const KEYS = ['loading', 'cutting', 'edging', 'furnace', 'iglight', 'lamination', 'asrs'];
let ok = 0, fail = 0;
const A = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };

console.log('状态色单一事实源 · 线上真机探针 · ' + URL_ARG);
A(info.missing === false, '__STATUSCOLOR__ 钩子存在');
if (!info.missing) {
  A(info.source && Object.keys(SPEC).every((k) => info.source[k] === SPEC[k]),
    `SOURCE 四态 = §3.3 权威值(${JSON.stringify(info.source)})`);
  A(info.palette && Object.keys(SPEC).every((k) => info.palette[k] === info.source[k]),
    'PALETTE 与 SOURCE 逐位同源(同一色板)');
  A(info.synced === KEYS.length, `主循环接线已运行:synced = ${info.synced}(期望 ${KEYS.length})`);
  A(KEYS.every((k) => Object.prototype.hasOwnProperty.call(info.panelStatus, k)),
    `panelStatus 覆盖 ${KEYS.length} 台设备徽章(实际 ${Object.keys(info.panelStatus).length})`);
  A(Object.values(info.panelStatus).every((v) => Object.keys(SPEC).includes(v)),
    '全部状态词落在四态内(归一生效)');
  A(KEYS.every((k) => info.gray[k] && typeof info.gray[k].dim === 'boolean'),
    'gray 高级灰判定覆盖每台设备');
  A(KEYS.every((k) => info.gray[k].accent === info.source[info.panelStatus[k]]),
    'gray.accent 逐台 = 单一事实源对应态色值(运行期同源)');
  A(KEYS.every((k) => info.gray[k].dim === (info.panelStatus[k] !== 'warn' && info.panelStatus[k] !== 'alarm')),
    '正常态 dim=true / 异常态 dim=false(ISA-101 语义)');
  A(info.hasAllNormal === true, '__STATUSCOLOR__.allNormal() 存在(全局 dim 有产品侧消费者)');
  A(info.allNormal === KEYS.every((k) => info.gray[k] && info.gray[k].dim === true),
    `allNormal() 与逐设备 gray 语义一致(${info.allNormal};state.dim=${info.stateDim})`);
  A(info.allNormal === info.stateDim, 'allNormal() 读取的正是全局 dim(真实读取,非另算一套)');
  A(info.frameErrors === 0, `主循环 0 帧异常(实际 ${info.frameErrors})`);
  A(info.sceneObj === 'object', '场景图已挂载(页面正常渲染)');
}
A(pageErrors.length === 0, `无未捕获 PAGEERROR(${pageErrors.length})`);

console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
