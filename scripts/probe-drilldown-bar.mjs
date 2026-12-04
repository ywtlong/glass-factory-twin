// ⑨ UI 绑定 · 异源真机探针（probe- 前缀，不纳入 test:all）
// ----------------------------------------------------------------------------
// 目的：守卫在 node 内证明纯函数与接线齐备；本探针从**浏览器主世界**证明面包屑条
//   真的出现在页面上、能被点击、点完路径真的变了（真机证据，非文本自证）：
//   ① #drilldownbar 存在、可见、位于视口内、居中、在底部控制条上方（不遮挡）；
//   ② 初始 = 根层 1 项面包屑 + 5 条产线候选（数量与树一致）；
//   ③ 点候选 → 面包屑变 2 项、末项 = 被点候选、__DRILLDOWN__.state.breadcrumb 同步变长；
//   ④ 点上级面包屑 → 回到根层 1 项（回钻闭环）；
//   ⑤ 逐级下钻到 L4 → 无「下钻」候选区（不得越界造层）；
//   ⑥ 无帧异常 / PAGEERROR，截图落盘。
// 异源性：自带独立 EXPECT 字面量，不 import 产品事实源 / 守卫。
// ⓪ 反证按纪律构造「合法基准被接受 + 单字段变异被拒」，防恒真反证。
// 用法：node scripts/probe-drilldown-bar.mjs <url> [screenshotPath]
// 退出码即权威。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}（实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)}）`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-drilldown-bar.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量（三方不同源） ----------
const EXPECT = Object.freeze({
  id: 'drilldownbar',
  rootLabel: '全厂产能',
  lineCount: 5,
  separator: '›',
  minWidth: 260,
  maxWidthRatio: 0.6,
  zIndexFloor: 4,
});

// 关键判据抽成纯函数，供「合法基准被接受 + 单字段变异被拒」的反证共用。
const barCheck = (b, exp) => !!b && b.exists === true && b.visible === true &&
  b.inViewport === true && b.width >= exp.minWidth &&
  b.width <= 1440 * exp.maxWidthRatio &&
  b.itemsCount >= 1 && b.curCount === 1 &&
  typeof b.text === 'string' && b.text.length > 0 &&
  b.curText === b.lastLabel &&
  b.zIndex >= exp.zIndexFloor &&
  b.aboveDock === true &&
  b.dotNavCount >= 0;

const BASE = {
  exists: true, visible: true, inViewport: true, width: 420,
  itemsCount: 1, curCount: 1, text: '全厂产能', curText: '全厂产能',
  lastLabel: '全厂产能', zIndex: 5, aboveDock: true, dotNavCount: 5,
};
ok(barCheck(BASE, EXPECT), '⓪ 合法基准被接受（否则下列「被拒」全是恒真反证）');
ok(!barCheck({ ...BASE, exists: false }, EXPECT), '⓪ 单字段变异：面板不存在被拒');
ok(!barCheck({ ...BASE, visible: false }, EXPECT), '⓪ 单字段变异：不可见被拒');
ok(!barCheck({ ...BASE, inViewport: false }, EXPECT), '⓪ 单字段变异：移出视口被拒');
ok(!barCheck({ ...BASE, width: 120 }, EXPECT), '⓪ 单字段变异：宽度塌陷被拒');
ok(!barCheck({ ...BASE, curCount: 0 }, EXPECT), '⓪ 单字段变异：无当前层高亮被拒');
ok(!barCheck({ ...BASE, curCount: 2 }, EXPECT), '⓪ 单字段变异：多个当前层被拒');
ok(!barCheck({ ...BASE, curText: '切割线' }, EXPECT), '⓪ 单字段变异：当前层文案与末项不一致被拒');
ok(!barCheck({ ...BASE, zIndex: 2 }, EXPECT), '⓪ 单字段变异：层级过低（被面板盖住）被拒');
ok(!barCheck({ ...BASE, aboveDock: false }, EXPECT), '⓪ 单字段变异：与底部控制条重叠被拒');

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
  await page.waitForFunction(() => !document.querySelector('#boot') &&
    window.__SCENE__ && typeof window.__SCENE__ === 'object' &&
    document.querySelector('#drilldownbar'), null, { timeout: 60000 });
  await page.waitForTimeout(800);

  // 首访会弹 #keyhelp 欢迎浮层（z-index 20，本身就会盖住 z-index 5 的面包屑条）——
  // 这是产品既有引导态，不是本轮缺陷。按真实操作员动线先点「开始体验」关掉再取证，
  // 并断言关闭后浮层确实不再拦截指针（否则下面的点击会一直是假失败）。
  // 注：用 page.mouse.click（真实指针）而非 locator.click —— 后者会等待「点击引发的导航」，
  //     本应用有 pushState 类调用，会一直等到超时（实测 30s 假失败）。
  const clickReal = async (sel) => {
    const box = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
    if (!box) throw new Error('未找到可点击元素: ' + sel);
    await page.mouse.click(box.x, box.y);
  };

  const helpShown = await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    return !!o && getComputedStyle(o).display !== 'none';
  });
  if (helpShown) {
    await clickReal('#guidedone');
    await page.waitForTimeout(400);
  }
  const helpClosed = await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    return !o || getComputedStyle(o).display === 'none';
  });
  ok(helpClosed, '① 首访引导浮层已关闭（不再拦截面包屑点击）');

  // 取面包屑条的真实几何 + 文本（读计算值，不读 CSS 文本）
  const readBar = () => page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return { exists: false };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const dock = document.getElementById('bottomdock');
    const dockTop = dock ? dock.getBoundingClientRect().top : window.innerHeight;
    const crumbs = [...el.querySelectorAll('.ddb-crumb')];
    const cur = [...el.querySelectorAll('.ddb-cur')];
    const cands = [...el.querySelectorAll('.ddb-cand')];
    return {
      exists: true,
      visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0,
      inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
      width: Math.round(r.width),
      left: Math.round(r.left),
      bottom: Math.round(r.bottom),
      centerOffset: Math.abs((r.left + r.right) / 2 - window.innerWidth / 2),
      zIndex: Number(cs.zIndex),
      text: el.textContent || '',
      items: crumbs.map((c) => c.textContent.trim()),
      itemsCount: crumbs.length,
      curCount: cur.length,
      curText: cur.length ? cur[0].textContent.trim() : '',
      lastLabel: crumbs.length ? crumbs[crumbs.length - 1].textContent.trim() : '',
      cands: cands.map((c) => c.textContent.trim()),
      dotNavCount: el.querySelectorAll('[data-nav]').length,
      aboveDock: r.bottom <= dockTop,
      hasNextBox: !!el.querySelector('.ddb-nextbox'),
    };
  }, EXPECT.id);

  // ---------- ① 存在 / 可见 / 居中 / 在 dock 上方 ----------
  const b0 = await readBar();
  ok(barCheck(b0, EXPECT), `① 面包屑条可见且在视口内（${JSON.stringify({ w: b0.width, z: b0.zIndex })}）`);
  ok(b0.centerOffset <= 2, `① 水平居中（偏差 ${b0.centerOffset}px）`);
  ok(b0.text.includes('下钻路径'), '① 中文标题「下钻路径」在位（界面文本全中文）');
  ok(b0.itemsCount === 1 && b0.curText === EXPECT.rootLabel, `① 初始为根层「${EXPECT.rootLabel}」且只有 1 项`);

  // ---------- ② 初始候选 5 条产线 ----------
  eq(b0.cands.length, EXPECT.lineCount, '② 根层下钻候选 = 5 条产线');
  ok(b0.cands.every((c) => c.length > 0), '② 候选文案非空');

  // ---------- ③ 点候选 → 下钻生效 ----------
  const firstCand = b0.cands[0];
  await clickReal(`#${EXPECT.id} .ddb-cand`);
  await page.waitForTimeout(400);
  const b1 = await readBar();
  ok(barCheck(b1, EXPECT), '③ 下钻后仍可见（状态未坏）');
  eq(b1.itemsCount, 2, '③ 下钻一层后面包屑 2 项');
  eq(b1.curText, firstCand, '③ 末项 = 被点击的候选（下钻目标正确）');
  const stateLen1 = await page.evaluate(() => (window.__DRILLDOWN__ && window.__DRILLDOWN__.state.breadcrumb || []).length);
  eq(stateLen1, 2, '③ __DRILLDOWN__.state.breadcrumb 同步变长（单一入口，无影子状态）');
  ok(b1.text.includes(EXPECT.separator), '③ 分隔符「›」在渲染结果中');

  // ---------- ④ 点上级 → 回钻生效 ----------
  await clickReal(`#${EXPECT.id} .ddb-crumb[data-nav]`);
  await page.waitForTimeout(400);
  const b2 = await readBar();
  eq(b2.itemsCount, 1, '④ 回钻后面包屑回到 1 项');
  eq(b2.curText, EXPECT.rootLabel, '④ 回钻到根层（当前层 = 全厂产能）');
  const stateLen0 = await page.evaluate(() => (window.__DRILLDOWN__ && window.__DRILLDOWN__.state.breadcrumb || []).length);
  eq(stateLen0, 1, '④ 引擎状态同步回退（回钻不是只改 DOM）');

  // ---------- ⑤ 逐级下钻到 L4 → 无候选区 ----------
  for (let i = 0; i < 3; i += 1) {
    const cur = await readBar();
    if (!cur.cands.length) break;
    await clickReal(`#${EXPECT.id} .ddb-cand`);
    await page.waitForTimeout(300);
  }
  const b4 = await readBar();
  eq(b4.itemsCount, 4, '⑤ 逐级下钻可达 L4（四层面包屑齐全）');
  eq(b4.cands.length, 0, '⑤ L4 无候选（不得越界造第五层）');
  ok(!b4.hasNextBox, '⑤ L4 不渲染「下钻」候选区');

  // ---------- ⑥ 运行时健康 + 截图 ----------
  const frameErr = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
  eq(frameErr, 0, '⑥ 帧异常 0');
  eq(pageErrors.length, 0, `⑥ PAGEERROR 0（实际 ${pageErrors.slice(0, 2).join(' | ')}）`);

  if (SHOT) {
    // 落到 L3（设备层）再截：该层同时具备「可点上级 + 有下钻候选」，最能体现交互。
    // L4 上最后一个 [data-nav] 面包屑即设备层（前两个是 全厂产能 / 产线）。
    const navs = await page.evaluate((id) => document.querySelectorAll(`#${id} .ddb-crumb[data-nav]`).length, EXPECT.id);
    ok(navs === 3, `⑥ L4 上有 3 个可回钻节点（实际 ${navs}）`);
    await page.evaluate((id) => {
      const list = document.querySelectorAll(`#${id} .ddb-crumb[data-nav]`);
      const el = list[list.length - 1];
      const r = el.getBoundingClientRect();
      window.__probeTarget = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, EXPECT.id);
    const t = await page.evaluate(() => window.__probeTarget);
    await page.mouse.click(t.x, t.y);
    await page.waitForTimeout(350);
    const b3 = await readBar();
    eq(b3.itemsCount, 3, '⑥ 截图前已落到 L3（3 层面包屑）');
    ok(b3.cands.length >= 1, '⑥ L3 仍可继续下钻（候选非空）');
    const box = await page.evaluate((id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      const pad = 18;
      return {
        x: Math.max(0, Math.round(r.left - pad)),
        y: Math.max(0, Math.round(r.top - pad)),
        width: Math.min(1440, Math.round(r.width + pad * 2)),
        height: Math.min(810, Math.round(r.height + pad * 2)),
      };
    }, EXPECT.id);
    await page.screenshot({ path: SHOT, clip: box });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 2000, `⑥ 截图落盘且非空白（${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} B）`);
  }
} finally {
  await browser.close();
}

console.log('');
if (fails.length) {
  for (const f of fails) console.log('  ✗ ' + f);
  console.log(`\n探针失败：${pass} 通过 / ${fails.length} 失败`);
  process.exit(1);
}
console.log(`探针通过：${pass} 通过 / 0 失败`);
process.exit(0);
