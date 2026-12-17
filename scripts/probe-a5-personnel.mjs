// A5 人员安全联锁 · 线上真机探针(node scripts/probe-a5-personnel.mjs)
// 目的:验证"AGV × 人员三区防护"在**真实浏览器主循环**里确实参与每帧运算 ——
//   node 单测只能证明纯逻辑,不能证明"接线到主循环后仍在跑"(2026-10-08 全黑事故教训)。
// 做法:打开线上站点 → 用 __CLOCK__ 提速(30x)让 AGV 在数十秒内跑完全程 →
//   连续采样 __AGV_NAV1__ / __AGV_NAV2__ 的 personnelBrake/personnelDist/personnelStop。
// 判据(任一为否即失败,退出码 1):
//   ① 两车钩子均暴露 personnel* 字段且类型合法
//   ② 采样窗口内**至少 1 帧**出现人员减速(brake<1)—— 联锁真实生效
//   ③ 采样窗口内**无**非法值(NaN / 负数 / >1)
//   ④ 主循环帧异常为 0(与 verify-live 同判据)
import { createRequire } from 'node:module';
import { LIVE_BASE } from './live-sharecode.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || LIVE_BASE;
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

let pass = 0;
let fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log(`  ✓ ${n}`); } else { fail++; console.log(`  ✗ ${n}`); } };

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(12000); // 等待场景初始化

// 提速:让 AGV 在采样窗口内跑完多个单程(默认 1x 时需要 ~100s 才经过工位人员)
await page.evaluate(() => {
  // 时钟接口为 setSpeed(1 / 5 / 30 或任意 >0)
  if (window.__CLOCK__ && typeof window.__CLOCK__.setSpeed === 'function') window.__CLOCK__.setSpeed(30);
  return (window.__CLOCK__ && window.__CLOCK__.speed) || null;
});

const samples = [];
for (let i = 0; i < 24; i++) { // 24 × 1s ≈ 24s 实时 ≈ 12 分钟仿真
  await page.waitForTimeout(1000);
  const s = await page.evaluate(() => {
    const rd = (n) => (n ? {
      brake: n.personnelBrake, dist: n.personnelDist, stop: !!n.personnelStop,
      speed: n.speed, brakeMul: n.brakeMul,
    } : null);
    return { a1: rd(window.__AGV_NAV1__), a2: rd(window.__AGV_NAV2__), workers: window.__WORKERS__ ? window.__WORKERS__.stats.count : -1 };
  });
  samples.push(s);
}
const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
await browser.close();

console.log(`真机探针 · ${URL_ARG}`);
const all = [...samples.map((s) => s.a1), ...samples.map((s) => s.a2)].filter(Boolean);
ok(all.length === samples.length * 2, `两车钩子均暴露人员联锁字段(${all.length}/${samples.length * 2} 次采样有效)`);
const slow = all.filter((s) => s.brake < 1);
ok(slow.length > 0, `采样窗口内出现人员减速帧 ${slow.length} 帧(联锁在主循环真实生效)`);
const bad = all.filter((s) => !Number.isFinite(s.brake) || s.brake < 0 || s.brake > 1
  || (s.dist !== null && (!Number.isFinite(s.dist) || s.dist < 0)));
ok(bad.length === 0, `无非法值(NaN/负数/越界):${bad.length}`);
const minB = Math.min(...all.map((s) => s.brake));
const minD = Math.min(...all.map((s) => (s.dist === null ? Infinity : s.dist)));
console.log(`  · 最小制动系数 ${minB.toFixed(3)} · 最小人员净距 ${Number.isFinite(minD) ? minD.toFixed(2) + ' m' : '无(全程警示区外)'} · 在岗人员 ${samples[0].workers} 人`);
ok(samples[0].workers > 0, `在场人员数可读(${samples[0].workers} 人,班制可见性同源)`);
ok(frameErrors === 0, `主循环帧异常 0(实际 ${frameErrors})`);
ok(pageErrors.length === 0, `无 PAGEERROR(实际 ${pageErrors.length})`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
