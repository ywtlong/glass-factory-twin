// 边栏展开态真机守卫(node scripts/probe-ui-rail-visible.mjs [url])
// 背景:test-rail-trigger.mjs 只断言 CSS 文本,属"自证断言";本探针用真实浏览器
//   计算样式验证 —— hover(peek)/点击把手(pinned)后,栏内数据面板是否真的可见。
// headless swiftshader 帧率极低,CSS transition 推进缓慢 → 注入 transition:none
//   消除动画等待(不改业务状态),使判据稳定。退出码即权威。
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const URL_ARG = process.argv[2] || LIVE_BASE;
const proxyServer = process.env.HTTP_PROXY || process.env.http_proxy || '';
const OUT = 'docs/screenshots/ux-audit';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(12000);

// 关闭首访引导(真实鼠标)
const done = await page.evaluate(() => {
  const b = document.querySelector('#guidedone');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
if (done) { await page.mouse.click(done[0], done[1]); await page.waitForTimeout(700); }

// 消除 transition 等待(仅动画,不改业务状态)
await page.addStyleTag({ content: '#leftrail,#rightrail{transition:none !important;}' });

const READ = () => {
  const one = (id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    const kids = [...el.children]
      .filter((k) => !k.classList.contains('rail-handle'))
      .map((k) => ({ id: k.id || k.className, vis: getComputedStyle(k).visibility, aria: k.getAttribute('aria-hidden') }));
    return {
      cls: el.className,
      x: Math.round(r.x),
      transform: getComputedStyle(el).transform,
      kids,
      visibleKids: kids.filter((k) => k.vis === 'visible').length,
      ariaOpen: kids.filter((k) => k.aria === 'false').length,
    };
  };
  const dp = document.getElementById('devicepanel');
  return {
    left: one('leftrail'), right: one('rightrail'),
    deviceRight: dp ? dp.style.right : '(no-panel)',
  };
};

// 展开宽度由页面 CSS 变量派生,避免栏宽调整后守卫硬编码失效
const railW = await page.evaluate(() => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-w'));
  return Number.isFinite(v) && v > 0 ? v : 310;
});

const checks = [];
const ok = (name, cond, detail) => { checks.push({ name, pass: !!cond, detail }); };
const steps = [];

let s = await page.evaluate(READ);
steps.push({ step: '初始收起', ...s });
ok('初始:左栏在视口外', s.left.x < 0, `x=${s.left.x}`);
ok('初始:左栏数据面板隐藏', s.left.visibleKids === 0, `可见 ${s.left.visibleKids}/${s.left.kids.length}`);
ok('初始:左栏 aria-hidden=true', s.left.ariaOpen === 0, `aria=false ${s.left.ariaOpen}`);

// ① 悬停左边缘带(peek)
await page.mouse.move(720, 400);
await page.mouse.move(3, 400);
await page.waitForTimeout(500);
s = await page.evaluate(READ);
steps.push({ step: 'hover 左边缘带(peek)', ...s });
ok('peek:左栏滑入视口', s.left.x === 0, `x=${s.left.x} transform=${s.left.transform}`);
ok('peek:左栏数据面板全部可见', s.left.visibleKids === s.left.kids.length && s.left.kids.length > 0,
  `可见 ${s.left.visibleKids}/${s.left.kids.length}`);
ok('peek:左栏 aria-hidden=false', s.left.ariaOpen === s.left.kids.length, `aria=false ${s.left.ariaOpen}/${s.left.kids.length}`);

// ② 点击左把手(pinned)
const h = await page.evaluate(() => {
  const el = document.querySelector('#leftrail .rail-handle');
  const r = el.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
});
await page.mouse.click(h[0], h[1]);
await page.waitForTimeout(500);
s = await page.evaluate(READ);
steps.push({ step: '点击左把手(pinned)', ...s });
ok('pinned:左栏保持展开', s.left.x === 0, `x=${s.left.x}`);
ok('pinned:左栏数据面板全部可见', s.left.visibleKids === s.left.kids.length && s.left.kids.length > 0,
  `可见 ${s.left.visibleKids}/${s.left.kids.length}`);

// ③ 悬停右边缘带(peek) + 设备面板避让
await page.mouse.move(720, 400);
await page.mouse.move(1437, 400);
await page.waitForTimeout(500);
s = await page.evaluate(READ);
steps.push({ step: 'hover 右边缘带(peek)', ...s });
ok('peek:右栏滑入视口', s.right.x === 1440 - railW, `x=${s.right.x} 期望 ${1440 - railW} transform=${s.right.transform}`);
ok('peek:右栏数据面板全部可见', s.right.visibleKids === s.right.kids.length && s.right.kids.length > 0,
  `可见 ${s.right.visibleKids}/${s.right.kids.length}`);
ok('peek:右栏 aria-hidden=false', s.right.ariaOpen === s.right.kids.length, `aria=false ${s.right.ariaOpen}/${s.right.kids.length}`);

// ④ 真实点击设备 → 设备面板应右移避让展开的右栏
const proj = await page.evaluate(() => {
  const p = window.__DEVICE_PROJECT__ ? window.__DEVICE_PROJECT__('cutting') : null;
  return p && Number.isFinite(p[0]) ? [Math.round(p[0]), Math.round(p[1])] : null;
});
if (proj) {
  await page.mouse.click(proj[0], proj[1]);
  await page.waitForTimeout(700);
  s = await page.evaluate(READ);
  steps.push({ step: '点击设备 cutting', ...s });
  ok('右栏展开时设备面板右移避让', s.deviceRight === `${railW + 14}px`, `right=${s.deviceRight} 期望 ${railW + 14}px`);
} else {
  ok('设备投影钩子可用', false, '未取到 cutting 投影坐标');
}

const report = { url: URL_ARG, checks, steps, pageErrors };
writeFileSync(`${OUT}/rail-visible-report.json`, JSON.stringify(report, null, 2));
let fail = 0;
console.log('边栏展开态 · 真机计算样式守卫');
for (const c of checks) {
  console.log(`  ${c.pass ? '✓' : '✗'} ${c.name} — ${c.detail}`);
  if (!c.pass) fail += 1;
}
console.log(`  PAGEERROR ${pageErrors.length}`);
console.log(`\n守卫 ${checks.length - fail}/${checks.length}`);
console.log('报告: ' + `${OUT}/rail-visible-report.json`);
await browser.close();
process.exit(fail === 0 && pageErrors.length === 0 ? 0 : 1);
