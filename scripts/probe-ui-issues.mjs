// 操作区域待处理项 · 真机基线/守卫(node scripts/probe-ui-issues.mjs [url] [out.json] [--verify])
// 用途:一次性测量 O-01~O-05 的浏览器实际计算值,并做请求级 404 定位。
// 判据全部来自真实 DOM rect / computed style / network response / 真实鼠标点击,不读源码文本。
// --verify 模式下按修复后判据断言,退出码即权威(0=全过);无 --verify 只输出基线,恒 0。
// probe- 前缀,不纳入 npm run test:all 回归集。
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const URL_ARG = process.argv[2] || 'http://127.0.0.1:5199/';
const OUT = process.argv[3] || 'docs/screenshots/ux-audit/issues-baseline.json';
const VERIFY = process.argv.includes('--verify');
mkdirSync('docs/screenshots/ux-audit', { recursive: true });
const proxyServer = process.env.HTTP_PROXY || process.env.http_proxy || '';

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
const consoleErrors = [];
const httpErrors = [];
const failedRequests = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push({ text: m.text().slice(0, 240), loc: m.location() });
});
page.on('response', (r) => { if (r.status() >= 400) httpErrors.push({ url: r.url(), status: r.status() }); });
page.on('requestfailed', (r) => failedRequests.push({ url: r.url(), err: String(r.failure()?.errorText || '') }));

await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(12000);
// 消除 transition 等待(headless swiftshader 下 CSS 动画推进极慢)
await page.addStyleTag({ content: '#leftrail,#rightrail{transition:none !important;}' });

// ① 首访引导浮层仍在时:量控制栏按钮、引导按钮、帮助卡片溢出与滚动提示
const collapsed = await page.evaluate(() => {
  const R = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), right: Math.round(r.right) };
  };
  const O = (a, b) => {
    if (!a || !b) return 0;
    const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
    return ox > 0 && oy > 0 ? ox * oy : 0;
  };
  const byId = (id) => document.getElementById(id);
  const card = document.querySelector('#keyhelp > div');
  const hint = document.querySelector('#helpscrollhint');
  const buttons = [...document.querySelectorAll('#controlbar button')].map((b) => {
    const r = b.getBoundingClientRect();
    return { label: (b.textContent || '').trim().slice(0, 8), h: Math.round(r.height), w: Math.round(r.width) };
  }).filter((b) => b.h > 0);
  const left = byId('leftrail'), dock = byId('bottomdock');
  return {
    viewport: { w: innerWidth, h: innerHeight },
    buttons: {
      count: buttons.length,
      minH: buttons.length ? Math.min(...buttons.map((b) => b.h)) : -1,
      maxH: buttons.length ? Math.max(...buttons.map((b) => b.h)) : -1,
      below44: buttons.filter((b) => b.h < 44).length,
      sample: buttons.slice(0, 5),
    },
    doneBtn: R(byId('guidedone')),
    help: card ? {
      scrollH: card.scrollHeight, clientH: card.clientHeight, scrollTop: card.scrollTop,
      overflow: getComputedStyle(card).overflowY,
      hasScrollHint: !!hint,
      hintText: hint ? hint.textContent : '',
      hintDisplay: hint ? getComputedStyle(hint).display : '(none)',
    } : null,
    rails: {
      leftCollapsed: R(left), rightCollapsed: R(byId('rightrail')),
      railW: left ? Math.round(left.getBoundingClientRect().width) : -1,
      dock: R(dock),
      railVar: getComputedStyle(document.documentElement).getPropertyValue('--rail-w').trim(),
      dockVar: getComputedStyle(document.documentElement).getPropertyValue('--dock-h').trim(),
    },
    alarm: {
      rect: R(byId('alarmpanel')), hintRect: R(byId('keyhintbar')),
      overlapPx: O(R(byId('alarmpanel')), R(byId('keyhintbar'))),
    },
    frameErrors: typeof window.__FRAME_ERRORS__?.count === 'function' ? window.__FRAME_ERRORS__.count() : -1,
  };
});

// ② 帮助卡片真实滚动:顶部应显示提示、滚到底应隐藏(派发真实 scroll 事件)
const hintAtBottom = await page.evaluate(() => {
  const card = document.querySelector('#keyhelp > div');
  const hint = document.querySelector('#helpscrollhint');
  if (!card || !hint) return { found: false };
  card.scrollTop = card.scrollHeight;
  card.dispatchEvent(new Event('scroll'));
  return { found: true, display: getComputedStyle(hint).display, scrollTop: Math.round(card.scrollTop) };
});
const hintAtTop = await page.evaluate(() => {
  const card = document.querySelector('#keyhelp > div');
  const hint = document.querySelector('#helpscrollhint');
  if (!card || !hint) return { found: false };
  card.scrollTop = 0;
  card.dispatchEvent(new Event('scroll'));
  return { found: true, display: getComputedStyle(hint).display, scrollTop: Math.round(card.scrollTop) };
});

// ③ 真实鼠标关闭首访引导,再用真实点击钉住两侧栏(不用 hover:mouseleave 会撤销 peek)
const done = await page.evaluate(() => {
  const b = document.querySelector('#guidedone');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
if (done) { await page.mouse.click(done[0], done[1]); await page.waitForTimeout(500); }
const clicks = [];
for (const side of ['leftrail', 'rightrail']) {
  const p = await page.evaluate((s) => {
    const el = document.querySelector(`#${s} .rail-handle`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
  }, side);
  if (p) {
    await page.mouse.click(p[0], p[1]);
    await page.waitForTimeout(400);
    clicks.push({ side, at: p, cls: await page.evaluate((s) => document.getElementById(s).className, side) });
  }
}

// ④ 展开态几何:两栏与 dock 的重叠、3D 可视宽度、报警×提示条重叠
const expanded = await page.evaluate(() => {
  const R = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), right: Math.round(r.right) };
  };
  const O = (a, b) => {
    if (!a || !b) return 0;
    const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
    return ox > 0 && oy > 0 ? ox * oy : 0;
  };
  const byId = (id) => document.getElementById(id);
  const L = R(byId('leftrail')), Rr = R(byId('rightrail')), D = R(byId('bottomdock'));
  const A = R(byId('alarmpanel')), H = R(byId('keyhintbar'));
  return {
    left: L, right: Rr, dock: D,
    railW: L ? L.w : -1,
    dockOverlapLeft: O(L, D), dockOverlapRight: O(Rr, D),
    railBottom: L ? L.bottom : -1, dockTop: D ? D.y : -1,
    threeDVisiblePx: innerWidth - (L && L.x >= 0 ? L.w : 0) - (Rr && Rr.x >= 0 && Rr.x < innerWidth ? Rr.w : 0),
    alarmOverlap: O(A, H), alarmRect: A, hintRect: H,
    alarmRailOverlap: O(A, Rr),
    leftPinned: byId('leftrail')?.classList.contains('pinned') || false,
    rightPinned: byId('rightrail')?.classList.contains('pinned') || false,
    dockVar: getComputedStyle(document.documentElement).getPropertyValue('--dock-h').trim(),
  };
});

const report = { url: URL_ARG, collapsed, hintAtTop, hintAtBottom, clicks, expanded, pageErrors, consoleErrors, httpErrors, failedRequests };
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log('=== 待处理项真机实测 ===');
console.log('控制栏按钮:', JSON.stringify(collapsed.buttons));
console.log('引导按钮:', JSON.stringify(collapsed.doneBtn));
console.log('帮助卡片:', JSON.stringify(collapsed.help), '顶/底提示:', hintAtTop.display, '/', hintAtBottom.display);
console.log('栏/台(收起):', JSON.stringify(collapsed.rails));
console.log('把手点击后 class:', JSON.stringify(clicks));
console.log('展开态:', JSON.stringify(expanded));
console.log('报警×快捷键条重叠:', collapsed.alarm.overlapPx, 'px² / 展开态', expanded.alarmOverlap,
  'px² · 报警×右栏', expanded.alarmRailOverlap, 'px²');
console.log('HTTP >=400:', JSON.stringify(httpErrors));
console.log('请求失败:', JSON.stringify(failedRequests));
console.log('console error:', JSON.stringify(consoleErrors));
console.log('PAGEERROR / 帧异常:', JSON.stringify(pageErrors), collapsed.frameErrors);
console.log('报告: ' + OUT);

if (VERIFY) {
  const checks = [];
  const ok = (name, cond, detail) => checks.push({ name, pass: !!cond, detail });
  const b = collapsed.buttons;
  ok('O-01 控制栏按钮全部 ≥44px', b.count > 0 && b.below44 === 0 && b.minH >= 44, `minH=${b.minH} below44=${b.below44}/${b.count}`);
  ok('O-01 「开始体验」≥44px', !!collapsed.doneBtn && collapsed.doneBtn.h >= 44, `h=${collapsed.doneBtn?.h}`);
  ok('O-02 帮助卡片有滚动提示', !!collapsed.help?.hasScrollHint, JSON.stringify(collapsed.help));
  ok('O-02 内容确有溢出(提示非无中生有)', !!collapsed.help && collapsed.help.scrollH > collapsed.help.clientH + 8,
    `${collapsed.help?.scrollH}/${collapsed.help?.clientH}`);
  ok('O-02 顶部显示提示', hintAtTop.found && hintAtTop.display !== 'none', hintAtTop.display);
  ok('O-02 滚到底自动隐藏', hintAtBottom.found && hintAtBottom.display === 'none', hintAtBottom.display);
  ok('O-03 点击把手即时钉住生效', clicks.length === 2 && clicks.every((c) => c.cls.includes('pinned')),
    JSON.stringify(clicks.map((c) => `${c.side}:${c.cls}`)));
  ok('O-03 两侧栏最终处于展开位置', expanded.left?.x === 0 && expanded.right?.x === 1440 - expanded.railW,
    `L=${expanded.left?.x} R=${expanded.right?.x}`);
  ok('O-03 栏实宽 ≤310px', expanded.railW > 0 && expanded.railW <= 310, `w=${expanded.railW}`);
  ok('O-03 栏底避开 dock 上沿', expanded.railBottom > 0 && expanded.dockTop > 0 && expanded.railBottom <= expanded.dockTop - 8,
    `railBottom=${expanded.railBottom} dockTop=${expanded.dockTop}`);
  ok('O-03 两栏与 dock 零重叠', expanded.dockOverlapLeft === 0 && expanded.dockOverlapRight === 0,
    `L=${expanded.dockOverlapLeft} R=${expanded.dockOverlapRight}`);
  ok('O-03 展开态 3D 可视 ≥800px', expanded.threeDVisiblePx >= 800, `${expanded.threeDVisiblePx}px`);
  ok('O-03 底部 dock ≤176px(ISA-101 四条带)', !!expanded.dock && expanded.dock.h <= 176,
    `dock=${expanded.dock?.h}px(基线 153px)`);
  ok('O-04 无 HTTP 4xx/5xx', httpErrors.length === 0, JSON.stringify(httpErrors));
  ok('O-04 无请求失败', failedRequests.length === 0, JSON.stringify(failedRequests));
  ok('O-04 无 console error(favicon 404 已消)', consoleErrors.length === 0, JSON.stringify(consoleErrors));
  ok('O-05 报警面板×快捷键条零重叠', collapsed.alarm.overlapPx === 0 && expanded.alarmOverlap === 0,
    `${collapsed.alarm.overlapPx}/${expanded.alarmOverlap}px²`);
  ok('O-05 右栏展开时报警面板不让 KPI 被遮挡', expanded.alarmRailOverlap === 0,
    `${expanded.alarmRailOverlap}px² · 报警 x=${expanded.alarmRect?.x}`);
  ok('无 PAGEERROR', pageErrors.length === 0, JSON.stringify(pageErrors));
  ok('主循环帧异常为 0', collapsed.frameErrors === 0, String(collapsed.frameErrors));
  let fail = 0;
  console.log('\n=== 修复后守卫 ===');
  for (const c of checks) { console.log(`  ${c.pass ? '✓' : '✗'} ${c.name} — ${c.detail}`); if (!c.pass) fail++; }
  console.log(`守卫 ${checks.length - fail}/${checks.length}`);
  report.checks = checks;
  writeFileSync(OUT, JSON.stringify(report, null, 2));
  await browser.close();
  process.exit(fail === 0 ? 0 : 1);
}
await browser.close();
process.exit(0);
