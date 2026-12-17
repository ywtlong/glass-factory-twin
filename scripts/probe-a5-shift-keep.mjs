// 真机探针(非回归,故用 probe- 前缀):**线上**夜班巡检员是否在场(A5 第 3 轮)。
// 用途:node 单测( test-a5-shift-keep.mjs )只能证明纯逻辑正确;本探针在真实浏览器主循环里
//   对 `window.__WORKERS__` 施加夜班系数,验证"接线 + 运行时"确实把巡检岗保留下来,
//   且主循环无帧异常(补 node 测试的盲区)。
// 用法:node scripts/probe-a5-shift-keep.mjs [url]
import { createRequire } from 'node:module';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || LIVE_BASE;
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass += 1; console.log(`  ✓ ${n}`); } else { fail += 1; console.log(`  ✗ ${n}`); } };

// 施加夜班系数后读回:巡检员可见性 + 在场人数 + 保留名单
const readJs = `(() => {
  const W = window.__WORKERS__;
  if (!W) return null;
  W.setShiftVisibility(0.6); // 夜班
  const vis = W.workers.filter((w) => w.group.visible).map((w) => w.job);
  const ins = W.workers.find((w) => w.job === 'inspector');
  const night = { n: vis.length, insVisible: !!(ins && ins.group.visible), jobs: vis };
  W.setShiftVisibility(1.0); // 还原白班(避免影响后续演示)
  return {
    night,
    day: W.workers.filter((w) => w.group.visible).length,
    keep: W.stats && W.stats.keepJobs ? W.stats.keepJobs.slice() : null,
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
  };
})()`;

async function main() {
  const browser = await chromium.launch({
    headless: true, executablePath: CHROME,
    args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
    ...(process.env.HTTP_PROXY ? { proxy: { server: process.env.HTTP_PROXY, bypass: 'localhost,127.0.0.1,::1' } } : {}),
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(16000); // 等场景初始化 + 若干帧推进

  console.log(`真机探针 · ${URL_ARG}`);
  const r = await page.evaluate(readJs);
  ok(!!r, '__WORKERS__ 已挂载(人员系统在线)');
  if (r) {
    ok(Array.isArray(r.keep) && r.keep.includes('inspector'),
      `线上 stats.keepJobs 含巡检岗([${(r.keep || []).join(',')}])`);
    ok(r.night.insVisible, `线上夜班(0.6)巡检员**在场**(在场 ${r.night.n} 人:[${r.night.jobs.join(',')}])`);
    ok(r.night.n === 5, `线上夜班在场 ${r.night.n} 人 = round(8×0.6)(保留岗未额外增员)`);
    ok(r.day === 8, `还原白班后 ${r.day} 人全在场`);
    ok(r.frameErrors === 0, `主循环帧异常 ${r.frameErrors} = 0`);
  }
  ok(errs.length === 0, `无未捕获 PAGEERROR(${errs.length})`);

  await browser.close();
  console.log(`\n真机探针结果:${pass} 通过 / ${fail} 失败`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => { console.error('探针异常:', e && e.message); process.exit(1); });
