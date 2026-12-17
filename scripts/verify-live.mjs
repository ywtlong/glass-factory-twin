// 真机哨兵(2026-10-08 固化 —— 应对"回归全绿但线上全黑"的系统性盲区)
// 由来:main.js 曾在设备 setIdle 回调里引用作用域外标识符 → 每帧 ReferenceError →
//   主循环中断、render 永不执行 = 整屏黑;而 192/192 回归全绿(测试均为 node 直测,
//   零浏览器 animate 循环)。此后每轮部署后必须跑本哨兵。
//
// 用法:
//   node scripts/verify-live.mjs                          # 默认公网地址(GitHub Pages,无分享码)
//   node scripts/verify-live.mjs http://127.0.0.1:8080/   # 本地 dist
//   LIVE_URL='https://…/?sharecode=XXX' node scripts/verify-live.mjs   # 旧沙箱平台等需分享码的地址
//   LIVE_SHARECODE=XXX node scripts/verify-live.mjs
//
// 2026-11-12:平台启用分享码校验,裸域名全路径返回 403「链接不完整」。当时默认链接改由
//   scripts/live-sharecode.mjs 解析(命令行 > LIVE_URL > LIVE_SHARECODE > 分享码文件 > 基址)。
// 2026-12-17:项目公开到 GitHub 后主预览地址改为 GitHub Pages(无分享码);哨兵默认改打
//   Pages,分享码只在"基址是旧沙箱平台(.workbuddy.host)"时才拼接 —— 否则 test:live
//   验的是旧沙箱域名,证明不了公开仓库当前可打开(验证盲区)。
//   判据 ① 同时校验标题不含「链接不完整」——403 错误页上 bootGone 恒为真,会假通过。
//
// 判据(任一为否即失败,退出码 1):
//   ① #boot 已移除且标题不是平台错误页(初始化完成 + 链接有效)
//   ② canvas 存在且尺寸为视口尺寸(渲染器已建立)
//   ③ window.__SCENE__ 为 object(场景图已挂载)
//   ④ window.__FRAME_ERRORS__.count() === 0(主循环无帧异常)
//   ⑤ 无 PAGEERROR(未捕获异常)
// 并输出截图路径作为视觉证据(注意:WebGL preserveDrawingBuffer=false 时
//   readPixels 恒返回黑,不能作为判据 —— 截图才是权威)。
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveLiveUrl, isLocalUrl, normalizeSharecode, SHARECODE_REL } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

/** 读取外部分享码文件;缺文件/坏内容一律返回空串,不让闸门崩溃 */
function sharecodeFromFile() {
  try {
    return normalizeSharecode(readFileSync(new URL(SHARECODE_REL, import.meta.url), 'utf8'));
  } catch {
    return '';
  }
}

const URL_ARG = resolveLiveUrl({
  argvUrl: process.argv[2] || '',
  envUrl: process.env.LIVE_URL || '',
  sharecode: process.env.LIVE_SHARECODE || sharecodeFromFile(),
});
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const SHOT_DIR = 'docs/screenshots';
const SENTINEL = 'verify-live';

const isLocal = isLocalUrl(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

async function measure() {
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
  await page.waitForTimeout(15000); // 等 3D 场景完整初始化 + 若干帧推进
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
  mkdirSync(SHOT_DIR, { recursive: true });
  const shot = path.join(SHOT_DIR, `${SENTINEL}-${isLocal ? 'local' : 'live'}.png`);
  await page.screenshot({ path: shot });
  await browser.close();
  return { info, pageErrors, shot };
}

const { info, pageErrors, shot } = await measure();

const checks = [
  ['#boot 已移除且链接有效(非平台错误页)', info.bootGone === true && !/链接不完整|链接缺少必要信息/.test(info.title)],
  ['canvas 存在且非零尺寸', info.hasCanvas && info.canvasSize !== '0x0'],
  ['window.__SCENE__ 为 object(场景图已挂载)', info.sceneObj === 'object'],
  ['主循环 0 帧异常(__FRAME_ERRORS__)', info.frameErrors === 0],
  ['无未捕获 PAGEERROR', pageErrors.length === 0],
];

console.log('真机哨兵 · ' + URL_ARG);
console.log('  标题: ' + info.title);
console.log('  canvas: ' + info.canvasSize + ' · __SCENE__: ' + info.sceneObj + ' · 帧异常: ' + info.frameErrors);
console.log('  截图: ' + shot);
if (info.frameErrorSample.length) {
  console.log('  帧异常样本:');
  info.frameErrorSample.forEach((e) => console.log('    t=' + e.at + 's ' + e.msg));
}
if (pageErrors.length) {
  console.log('  未捕获异常:');
  pageErrors.slice(0, 5).forEach((e) => console.log('    ' + e));
}

let fail = 0;
for (const [name, ok] of checks) {
  console.log('  ' + (ok ? '✓' : '✗') + ' ' + name);
  if (!ok) fail += 1;
}
console.log('\n结果: ' + (checks.length - fail) + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
