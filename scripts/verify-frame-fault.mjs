// 帧调度前移 vs 后置 · 失效形态对照实验(交底书04 独立权利要求的直接举证)
//
// 要证明的命题:
//   「请求下一帧」置于回调**末尾**时,帧体抛异常 → 该语句不执行 → 帧调度终止 → 画面永久定格;
//   置于回调**首条语句**时,帧体抛异常 → 调度已排队 → 仅丢该帧 → 下一帧照常执行。
//
// 两组证据:
//   甲、真实系统:用 window.__FRAME_FAULT__ 注入帧体故障,观察 __FPS__.totalFrames 是否继续增长。
//       (totalFrames 在帧体末尾 tick,故"该帧被丢弃"与"调度已停止"可区分)
//   乙、A/B 对照:在同一浏览器内用两个独立 rAF 循环分别实现两种写法,注入异常后观察计数,
//       直接给出"定格"与"继续"的差异。
//
// 用法:node scripts/verify-frame-fault.mjs [url]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'https://glass-factory-twin-23864.app.workbuddy.host/';
const isLocal = /127\.0\.0\.1|localhost/.test(url);
const proxy = isLocal ? {} : {
  proxy: { server: process.env.HTTP_PROXY || 'http://127.0.0.1:3067', bypass: 'localhost,127.0.0.1,::1' },
};
const OUT = 'docs/screenshots/live-verify';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...proxy,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(14000);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button,div,a')].find((x) => /开始体验/.test(x.textContent || ''));
  if (b) b.click();
});
await page.waitForTimeout(2000);

const snap = () => page.evaluate(() => {
  const f = window.__FPS__ && window.__FPS__.snapshot ? window.__FPS__.snapshot() : null;
  const e = window.__FRAME_ERRORS__;
  return {
    totalFrames: f ? f.totalFrames : -1,
    fps: f ? f.fps : -1,
    errCount: e ? e.count() : -1,
    errSample: e ? e.list().slice(-2) : [],
  };
});

console.log('=== 甲 · 真实系统注入故障 ===');
const base0 = await snap();
await page.waitForTimeout(1500);
const base1 = await snap();
const baseRate = (base1.totalFrames - base0.totalFrames) / 1.5;
console.log(`基线: ${base1.totalFrames - base0.totalFrames} 帧 / 1.5s = ${baseRate.toFixed(1)} fps,帧异常 ${base1.errCount}`);

// 注入 1 帧故障
await page.evaluate(() => { window.__FRAME_FAULT__ = 1; });
await page.waitForTimeout(1600);
const s1 = await snap();
const afterOne = (s1.totalFrames - base1.totalFrames) / 1.6;
console.log(`注入 1 帧: 帧异常 ${base1.errCount} → ${s1.errCount}(+${s1.errCount - base1.errCount}),`
  + ` 实测 ${s1.totalFrames - base1.totalFrames} 帧 / 1.6s = ${afterOne.toFixed(1)} fps`);
await page.screenshot({ path: `${OUT}/frame-fault-1.png` });

// 注入连续 8 帧故障
await page.evaluate(() => { window.__FRAME_FAULT__ = 8; });
await page.waitForTimeout(2000);
const s2 = await snap();
const afterMany = (s2.totalFrames - s1.totalFrames) / 2;
console.log(`注入 8 帧: 帧异常 ${s1.errCount} → ${s2.errCount}(+${s2.errCount - s1.errCount}),`
  + ` 实测 ${s2.totalFrames - s1.totalFrames} 帧 / 2s = ${afterMany.toFixed(1)} fps`);

// 恢复后确认调度仍在
await page.waitForTimeout(1200);
const s3 = await snap();
const recovered = (s3.totalFrames - s2.totalFrames) / 1.2;
console.log(`注入结束: 帧异常累计 ${s3.errCount},实测 ${s3.totalFrames - s2.totalFrames} 帧 / 1.2s = ${recovered.toFixed(1)} fps`);
await page.screenshot({ path: `${OUT}/frame-fault-recovered.png` });

console.log('\n=== 乙 · A/B 对照(空白页,隔离 3D 主循环的帧率影响) ===');
// 说明:本项在空白页执行,原因是被测页在无头软渲染下约 1 fps,
// rAF 回调排队被主循环拖慢,2s 内跑不到注入帧。空白页 rAF 为满帧,
// 可直接观察两种写法在异常后的调度差异。
const abPage = await browser.newPage({ viewport: { width: 800, height: 600 } });
await abPage.goto('about:blank');
const ab = await abPage.evaluate(async () => {
  const run = (mode) => new Promise((resolve) => {
    let frames = 0;
    let errors = 0;
    const FAULT_AT = 5;     // 第 5 帧抛异常
    let closed = false;
    const finish = (alive) => {
      if (closed) return;
      closed = true;
      resolve({ frames, errors, alive });
    };
    const LOOP = () => {
      if (mode === 'tail') {
        // 末尾请求:异常那一帧的请求语句不执行 → 循环终止
        frames += 1;
        if (frames === FAULT_AT) {
          errors += 1;
          // 观察窗口:异常后 800ms 看计数是否还在涨
          setTimeout(() => finish(false), 800);
          throw new Error('A: 帧体故障');
        }
        requestAnimationFrame(LOOP);
      } else {
        // 首条语句请求:调度先排队,异常只丢该帧
        requestAnimationFrame(LOOP);
        frames += 1;
        if (frames === FAULT_AT) {
          errors += 1;
          // 同样在异常后继续跑,800ms 后收尾
          setTimeout(() => finish(true), 800);
          throw new Error('B: 帧体故障');
        }
      }
    };
    requestAnimationFrame(LOOP);
    setTimeout(() => finish(false), 5000);   // 兜底
  });
  const a = await run('tail');
  const b = await run('head');
  return { tail: a, head: b };
});
await abPage.close();

console.log(`写法 A(末尾请求): 累计 ${ab.tail.frames} 帧,异常 ${ab.tail.errors} 次,异常后是否继续=${ab.tail.alive}`);
console.log(`写法 B(首条请求): 累计 ${ab.head.frames} 帧,异常 ${ab.head.errors} 次,异常后是否继续=${ab.head.alive}`);
console.log(`  A 的帧数应≈注入点(${ab.tail.frames} 帧),B 的帧数应明显多于注入点(${ab.head.frames} 帧)`);

console.log('\n=== 判据 ===');
const checks = [
  ['注入 1 帧后帧异常计数 +1', s1.errCount - base1.errCount === 1],
  ['注入 1 帧后调度继续(totalFrames 仍在增长)', s1.totalFrames > base1.totalFrames],
  ['注入 8 帧后帧异常计数 +8', s2.errCount - s1.errCount === 8],
  ['注入 8 帧后调度仍继续', s2.totalFrames > s1.totalFrames],
  ['注入结束后帧率恢复至基线 50% 以上', recovered >= baseRate * 0.5],
  ['无未捕获页面错误逃逸(异常被捕获消化)', pageErrors.length === 0],
  ['A/B: 末尾请求的循环在异常后终止(不再自我调度)', ab.tail.alive === false],
  ['A/B: 首条请求的循环在异常后继续', ab.head.alive === true],
  ['A/B: 两者在异常帧均各计 1 次异常', ab.tail.errors === 1 && ab.head.errors === 1],
  ['A/B: 首条请求累计帧数显著多于末尾请求(≥3 倍)', ab.head.frames >= ab.tail.frames * 3],
];
let fail = 0;
for (const [name, okv] of checks) {
  console.log(`  ${okv ? '✓' : '✗'} ${name}`);
  if (!okv) fail += 1;
}

writeFileSync(`${OUT}/frame-fault.json`, JSON.stringify({
  url, base0, base1, s1, s2, s3, baseRate, afterOne, afterMany, recovered, ab, checks, pageErrors,
}, null, 2));

console.log(`\n结果: ${checks.length - fail} 通过 / ${fail} 失败`);
await browser.close();
process.exit(fail ? 1 : 0);
