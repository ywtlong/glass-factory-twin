// 悬停拾取节流 · 真机探针（2026-12-03 轮）
// ---------------------------------------------------------------------------
// 目的：把 P-27 声称的「悬停触发 ≤5.5 次/秒、拖动期 0、拖动后 150ms 冷却」变成**可复核**的事实。
//   改前只有 `__HOVER_MS__`（单次耗时、无时刻、且 200 条后停记）⇒ 频率根本无法验证（M2 P2）。
//   本轮新增 `__HOVER_AT__`（每次真正 raycast 的时刻）后：
//     ① 拖动期计数不增；② 拖动结束后 150ms 内不增；③ 相邻两次间隔 ≥180ms（节流下限）；
//     ④ 触发时刻与耗时数组长度恒等（两条取证同源，不是各记一套）。
// 局限（如实写进输出）：无头软渲染约 0.4 fps，帧间隔远大于 180ms ⇒ 本探针**无法**把节流压到
//   180ms 区间去"撞"边界；边界语义由 `scripts/test-hover-gate.mjs`（node 直测 37 例 + 4 变异体）覆盖。
//   本探针负责的是：**接线真的在跑**（触发数 > 0）+ 真机间隔不违反下限 + 拖动/冷却两态为 0。
// 用法：node scripts/probe-hover-throttle.mjs [url]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5231/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);

let passed = 0;
let failed = 0;
function ok(cond, name, extra) {
  if (cond) { passed += 1; console.log(`  ✓ ${name}`); }
  else { failed += 1; console.error(`  ✗ ${name}${extra !== undefined ? `  (got: ${JSON.stringify(extra)})` : ''}`); }
}

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__CLOCK__, null, { timeout: 120000 });
  // 关首访浮层（会拦截指针事件）+ 停镜头系统（避免相机自己飞导致鼠标落点漂移）
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__', '__DEMOSCRIPT__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });
  await page.waitForTimeout(2500);

  // F-24（2026-12-17 第 3 轮）：冷却窗的参照钟必须取「OrbitControls 真实派发 end 的事件时刻」。
  //   改前把 `await page.mouse.up()` 之后 evaluate 读到的 performance.now() 当"抬起时刻"：
  //   无头软渲染一帧约 1.1s，end 早已派发、主线程又被下一帧占住，evaluate 读数比真实 end 晚 ~1.17s，
  //   于是「end 之后 1,174.7ms 的合法触发」被算成「抬起后 3.7ms」—— 是量具的错，不是冷却窗失效。
  //   window.__CONTROLS__ 是产品运行时既有只读钩子（main.js:4168），本探针不改产品代码。
  await page.evaluate(() => {
    window.__DRAG_END_AT__ = [];
    try {
      window.__CONTROLS__?.addEventListener?.('end', () => window.__DRAG_END_AT__.push(performance.now()));
    } catch (_) { /* 忽略 */ }
  });

  const read = () => page.evaluate(() => ({
    at: (window.__HOVER_AT__ || []).slice(),
    ms: (window.__HOVER_MS__ || []).slice(),
    dev: window.__HOVER__ ? window.__HOVER__.dev : null,
  }));
  const cx = 512;
  const cy = 330;
  const wiggle = async (n, gap, dx = 26) => {
    for (let i = 0; i < n; i += 1) {
      await page.mouse.move(cx + (i % 2 ? dx : -dx), cy + (i % 3) * 7);
      await page.waitForTimeout(gap);
    }
  };

  console.log('悬停拾取节流 · 真机探针');
  console.log(`  环境：${URL_ARG}（无头软渲染；帧间隔 ≫ 180ms，边界语义由 test-hover-gate 覆盖）`);

  // ---------- ① 静止期：不移动不得新增 ----------
  const a0 = await read();
  await page.waitForTimeout(1600);
  const a1 = await read();
  ok(a1.at.length === a0.at.length, '① 静止 1.6s：无新增触发（脏标志机制生效）', [a0.at.length, a1.at.length]);

  // ---------- ② 连续移动：必须真的触发（反「从不触发」的假绿） ----------
  await wiggle(18, 70);
  await page.waitForTimeout(900);
  const b = await read();
  ok(b.at.length > a1.at.length, `② 连续移动后确有触发（${a1.at.length} → ${b.at.length}）`, b.at.length);
  ok(b.ms.length === b.at.length, '② 触发时刻与耗时数组长度恒等（同源取证）', [b.at.length, b.ms.length]);
  const mono = b.at.every((v, i) => i === 0 || v >= b.at[i - 1]);
  ok(mono, '② 触发时刻单调不减');
  const gaps = b.at.slice(1).map((v, i) => +(v - b.at[i]).toFixed(1));
  ok(gaps.every((g) => g >= 179), `② 相邻两次间隔 ≥180ms（下限不违反；实测 ${gaps.length ? Math.min(...gaps) : 'n/a'}ms 起）`, gaps);
  ok(!Number.isFinite(Math.min(...b.ms)) || Math.min(...b.ms) >= 0, '② 单次耗时记录有效（≥0ms）', b.ms.slice(0, 3));

  // ---------- ③ 拖动期：计数不得增长 ----------
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const c0 = await read();
  await wiggle(14, 70, 40);
  await page.waitForTimeout(700);
  const c1 = await read();
  ok(c1.at.length === c0.at.length, '③ 轨道拖动期间 0 次触发（拖动时悬停无意义）', [c0.at.length, c1.at.length]);

  // ---------- ④ 拖动结束后 150ms 冷却（F-24 修复：参照钟 = controls 'end' 事件时刻） ----------
  // 语义边界（149/150/151）仍由 test-hover-gate.mjs 的 node 直测覆盖；本探针验证真机方向性：
  //   拖动结束后首个新触发的 `_hoverNow` 距**真实 end 事件** ≥ 150ms。
  await page.mouse.up();
  const upAt = await page.evaluate(() => performance.now());
  await wiggle(4, 25, 30);
  const d0 = await read();
  const endAt = await page.evaluate(() => (window.__DRAG_END_AT__ || []).slice(-1)[0] ?? null);
  ok(typeof endAt === 'number' && Number.isFinite(endAt), '④ 采到 OrbitControls 真实 end 事件时刻（冷却窗参照钟）', endAt);
  const afterEnd = endAt == null ? [] : d0.at.filter((t) => t >= endAt - 1);
  const firstGap = afterEnd.length ? +(Math.min(...afterEnd) - endAt).toFixed(1) : null;
  const upLag = typeof endAt === 'number' ? +(upAt - endAt).toFixed(1) : null;
  // 监听顺序：产品先注册（main.js）→ 本探针后注册 ⇒ endAt ≥ 产品内部 cameraDragEndAt（微秒级差），
  //   故本探针量到的间隔 ≤ 门控实际使用的间隔；留 1ms 余量避免注册顺序的亚毫秒抖动假红。
  ok(firstGap === null || firstGap >= 150 - 1,
    `④ 拖动结束后首个触发距真实 end ${firstGap === null ? '（冷却窗内无触发）' : `${firstGap}ms`} ≥ 150ms（end→upAt 读数延迟 ${upLag}ms）`, firstGap);
  // 反向自证（机理）：同一份采样若仍以 upAt 为参照钟，间隔会被少算 upLag 毫秒；
  //   当 upLag 超过冷却窗余量时就会复现改前的「<150ms」假象。
  if (afterEnd.length > 0 && upLag !== null) {
    const wrongGap = +(Math.min(...afterEnd) - upAt).toFixed(1);
    ok(wrongGap <= firstGap,
      `④ 反向自证：以 upAt（晚于 end ${upLag}ms）为钟只会把间隔算小（${wrongGap}ms ≤ ${firstGap}ms）`, wrongGap);
  }

  // ---------- ⑤ 冷却结束后恢复触发 ----------
  await page.waitForTimeout(500);
  await wiggle(8, 90, 30);
  await page.waitForTimeout(2600); // 软渲染下等至少 1 帧
  const e = await read();
  ok(e.at.length > d0.at.length, `⑤ 冷却结束后恢复触发（${d0.at.length} → ${e.at.length}）`, e.at.length);

  console.log(`\n结果：${passed} 通过，${failed} 失败`);
  console.log('说明：触发时刻样本 ' + JSON.stringify((e.at || []).slice(0, 8)) + ' …');
} finally {
  await browser.close();
}
if (failed > 0) {
  console.error('存在失败用例，退出码 1');
  process.exit(1);
}
console.log('悬停拾取节流 · 真机探针全部通过 ✓');
