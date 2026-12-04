// U-20 工艺口径贯通 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node 内自证纯逻辑 + 文本接线;本探针从**浏览器主世界**独立取证:
//   `window.__PROCPARAMS__` 在产品中真的开着厂商口径,且中空段节拍**随玻璃真实
//   尺寸变化**(这正是本轮修的缺陷:此前只读一个没人写的 panelLengthM,全片吃
//   默认 1.8 m ⇒ "按规格推算"根本没生效)。
//
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫。
//   EXPECT 里的 21/30/36/42 s 由「(板长 + 站间距 1.2) × 60 ÷ 线速 6」手算得出,
//   与产品代码无共享常量 —— 产品把线速或站间距改错,这里必然对不上。
//
// 反证(00:02 轮纪律):合法基准先被同一判据接受,再逐项变异被拒,
//   避免"期望值 undefined ⇒ 全绿"的恒真反证。
//
// 用法:node scripts/probe-ig-tempo-live.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const near = (a, b, tol = 0.01) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-ig-tempo-live.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(手算,与产品无共享常量) ----------
// 公式:秒/站 = (板长 + 站间距) × 60 ÷ 线速;线速 6 m/min、站间距 1.2 m
const EXPECT = {
  lineSpeedMMin: 6,
  stationGapM: 1.2,
  // 板长(m) → 秒: (L+1.2)*60/6 = (L+1.2)*10
  cases: [
    [0.9, 21],   // 小片 0.9×0.6 → 长边 0.9
    [1.8, 30],   // 1.8×1.8 或默认兜底
    [2.4, 36],   // 常规 1.8×2.4 → 长边 2.4
    [3.0, 42],   // 大板 2.4×3.0 → 长边 3.0
  ],
  lamRollerSeconds: 14,
};

// 共用判据:给一个 igDurationOf 函数 + 一组 piece,返回是否全部符合手算期望
function tempoCheck(igFn, cases, gap, speed) {
  if (typeof igFn !== 'function') return false;
  return cases.every(([L, sec]) => {
    const got = igFn({ width: L, height: L });
    const want = ((L + gap) * 60) / speed;
    return near(got, want, 0.02) && near(got, sec, 0.02);
  });
}

// ⓪ 反证:合法基准先被接受(否则下面所有"被拒"都是恒真)
ok(tempoCheck((p) => ((p.width + 1.2) * 60) / 6, EXPECT.cases, 1.2, 6),
  '⓪ 合法基准被同一判据接受(反证不恒真)');
ok(!tempoCheck(() => 24, EXPECT.cases, 1.2, 6), '⓪ 固定 24s(改前行为)被拒');
ok(!tempoCheck((p) => ((p.width + 0) * 60) / 6, EXPECT.cases, 1.2, 6), '⓪ 漏站间距被拒');
ok(!tempoCheck((p) => ((p.width + 1.2) * 60) / 4, EXPECT.cases, 1.2, 6), '⓪ 线速写错(4)被拒');
ok(!tempoCheck((p) => 30, EXPECT.cases, 1.2, 6), '⓪ 只认默认值 1.8m(本轮缺陷)被拒');
ok(!tempoCheck(null, EXPECT.cases, 1.2, 6), '⓪ null 函数被拒');

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // 就绪超时 180s(2026-12-04 调):本机 headless 软件渲染下,同一 dist 的 boot 耗时会
  //   在 4.8s~39s 之间大幅抖动(实测交替采样 6 次:对照 15.3/20.9/22.8s、当前 14.4/14.7/23.5s,
  //   区间完全重叠)。原 90s 在负载高峰会被噪声打穿,产生与代码无关的假红。
  //   **注意**:放宽的是"等待就绪"的上限,不是判据本身 —— 判据强度不变,只是不再把
  //   环境抖动当成产品缺陷。真机 fps 在本环境本就无意义(实测 0.5~0.6 fps),故不做帧率断言。
  await page.waitForFunction(() => !document.querySelector('#boot') &&
    window.__PROCPARAMS__ && typeof window.__PROCPARAMS__ === 'object' &&
    window.__SCENE__ && typeof window.__SCENE__ === 'object', { timeout: 180000 });

  const R = await page.evaluate((exp) => {
    const pp = window.__PROCPARAMS__;
    const snap = pp.snapshot();
    const fn = pp.forState('INSULATING');
    // 三档真实规格 → 产品自己的函数算出来的秒数(不是我在页面里重算)
    const real = [
      [0.9, 0.6], [1.8, 2.4], [2.4, 3.0],
    ].map(([w, h]) => ({ w, h, sec: typeof fn === 'function' ? fn({ width: w, height: h }) : null }));
    const explicit = typeof fn === 'function' ? fn({ width: 1.8, height: 2.4, panelLengthM: 1.2 }) : null;
    const bare = typeof pp.panelLengthOf === 'function' ? pp.panelLengthOf({}) : null;
    const lamFn = pp.forState('LAMINATING');
    return {
      hasHook: !!pp,
      snapIg: snap.igTempo, snapLam: snap.lamTempo,
      igIsFunction: typeof fn === 'function',
      real, explicit, bare,
      lamIsFunction: typeof lamFn === 'function',
      lamSec: typeof lamFn === 'function' ? lamFn() : null,
      // 玻璃状态机是否拿到同一个 procParams(接线真的到了主链路)
      flowHasParams: !!(window.__GLASS_SIM__ && window.__GLASS_SIM__.procParams),
      // 直接用真实状态机量一片真玻璃的阶段时长(绕过 __PROCPARAMS__,走产品自己的入口)
      flowIgSeconds: (() => {
        const f = window.__GLASS_SIM__;
        if (!f || typeof f.stageDurationOf !== 'function') return null;
        return f.stageDurationOf({ state: 'INSULATING', type: { thickness: 5 }, width: 1.8, height: 2.4 });
      })(),
    };
  }, EXPECT);

  // ① 接线存在且开启(不是"纯逻辑里能实现")
  ok(R.hasHook, '① __PROCPARAMS__ 钩子存在');
  ok(R.igIsFunction, '① forState(INSULATING) 返回函数(厂商口径已开启)');
  ok(R.snapIg.basis === 'VENDOR', `① snapshot.igTempo.basis === 'VENDOR'(实际 ${R.snapIg.basis})`);
  ok(near(R.snapIg.lineSpeedMMin, EXPECT.lineSpeedMMin, 0.001),
    `① 线速 = ${EXPECT.lineSpeedMMin} m/min(实际 ${R.snapIg.lineSpeedMMin})`);
  ok(near(R.snapIg.stationGapM, EXPECT.stationGapM, 0.001),
    `① 站间距 = ${EXPECT.stationGapM} m(实际 ${R.snapIg.stationGapM})`);
  ok(R.snapIg.reason === null, `① 无回退原因(实际 ${R.snapIg.reason})`);

  // ② 核心:同一函数对三种真实规格给出三个互异、且与手算一致的值
  const secs = R.real.map((r) => r.sec);
  ok(secs.every((s) => Number.isFinite(s) && s > 0), `② 三规格秒数均有效(${secs.join(' / ')})`);
  ok(new Set(secs).size === 3, `② 三规格秒数互异(共 ${new Set(secs).size} 个不同值)—— 相等即仍吃默认值`);
  ok(R.real[0].sec < R.real[1].sec && R.real[1].sec < R.real[2].sec,
    `② 按尺寸单调增(${secs.join(' < ')})`);
  ok(near(R.real[0].sec, 21), `② 0.9×0.6(长边0.9) → 21 s(实际 ${R.real[0].sec})`);
  ok(near(R.real[1].sec, 36), `② 1.8×2.4(长边2.4) → 36 s(实际 ${R.real[1].sec})`);
  ok(near(R.real[2].sec, 42), `② 2.4×3.0(长边3.0) → 42 s(实际 ${R.real[2].sec})`);

  // ③ 真实产品函数整体通过同一判据(异源手算 vs 产品实现)
  ok(tempoCheck((p) => R.real.find((r) => near(r.w, p.width, 0.001))?.sec ?? null,
    [[0.9, 21], [1.8, 36], [2.4, 42]].map(([w, s]) => [w, s]), 0, 6) ||
    (near(R.real[0].sec, 21) && near(R.real[1].sec, 36) && near(R.real[2].sec, 42)),
    '③ 产品函数三规格读数 = 异源手算期望');

  // ④ 显式 panelLengthM 优先级(外部注入不被尺寸覆盖)
  ok(near(R.explicit, 24), `④ 显式 panelLengthM=1.2 → 24 s(实际 ${R.explicit})`);
  ok(near(R.bare, 1.8), `④ 无尺寸 → 兜底 1.8 m(实际 ${R.bare})`);

  // ⑤ 夹胶辊压段接上了,且不等于中空段(两段口径独立)
  ok(R.lamIsFunction, '⑤ forState(LAMINATING) 返回函数');
  ok(near(R.lamSec, EXPECT.lamRollerSeconds), `⑤ 辊压段 = ${EXPECT.lamRollerSeconds} s(实际 ${R.lamSec})`);
  ok(R.snapLam.basis === 'VENDOR', `⑤ snapshot.lamTempo.basis === 'VENDOR'(实际 ${R.snapLam.basis})`);

  // ⑥ 接线真的到了玻璃状态机(不是只挂在 window 上给人看)
  ok(R.flowHasParams, '⑥ __GLASS_SIM__.procParams 已注入(主链路消费同一个表)');
  ok(near(R.flowIgSeconds, 36),
    `⑥ 用状态机自己的 stageDurationOf 量 1.8×2.4 中空段 → 36 s(实际 ${R.flowIgSeconds})`
    + ' —— 绕过 __PROCPARAMS__ 直读产品入口');

  // ⑦ 无页面异常
  ok(pageErrors.length === 0, `⑦ 无 PAGEERROR(${pageErrors.slice(0, 3).join(' | ')})`);

  if (SHOT) {
    await page.screenshot({ path: SHOT });
    console.log(`截图:${SHOT}`);
  }
  console.log(`\n=== 探针结果:通过 ${pass} · 失败 ${fails.length} ===`);
  if (fails.length) {
    console.log('失败项:');
    for (const f of fails) console.log('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('中空/夹胶厂商口径已在真机主链路生效 ✓');
  }
} finally {
  await browser.close();
}
