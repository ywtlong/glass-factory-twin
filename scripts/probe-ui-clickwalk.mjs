// 操作区域可用性走查 · 阶段二:真实鼠标点击逐项取证
// node scripts/probe-ui-clickwalk.mjs [url]
// 判据:每次真实点击后,DOM 可见变化 / 全局状态钩子变化 / 控制台错误 三路取证;
//       「DOM 零变化 + 钩子零变化」= 点击无有效展示(疑似缺陷)。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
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
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 240)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 240)); });
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(12000);

// ① 精确关闭首访引导(真实点击按钮本身)
const guideClose = await page.evaluate(() => {
  const b = document.querySelector('#guidedone');
  if (!b) return { found: false };
  const r = b.getBoundingClientRect();
  const s = getComputedStyle(document.querySelector('#keyhelp'));
  return { found: true, before: s.display, cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
});
if (guideClose.found) {
  // 用真实鼠标坐标点击(headless swiftshader 下 locator.click 的 stable 判定会超时)
  await page.mouse.click(guideClose.cx, guideClose.cy);
  await page.waitForTimeout(1200);
}
const guideAfter = await page.evaluate(() => ({
  display: getComputedStyle(document.querySelector('#keyhelp')).display,
  seen: window.__HELP__ ? JSON.stringify(window.__HELP__.snapshot()).slice(0, 200) : 'no-hook',
}));

// ② 页面内快照函数(在浏览器主世界执行)
const SNAP = () => {
  const vis = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.01 && r.width > 0 && r.height > 0;
  };
  const tops = {};
  for (const el of document.body.children) {
    const id = el.id || el.className || el.tagName;
    const r = el.getBoundingClientRect();
    tops[id] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), getComputedStyle(el).display, el.classList ? [...el.classList].join('.') : ''].join('|');
  }
  const btnState = [...document.querySelectorAll('#controlbar button,#brandbar button,[data-act]')]
    .slice(0, 120)
    .map((b) => `${b.getAttribute('data-act') || b.id || b.textContent.trim().slice(0, 6)}:${b.className}:${b.textContent.trim().slice(0, 8)}`)
    .join(',');
  // 只取轻量白名单钩子:遍历全部 __X__ 会命中场景图对象,序列化足以卡死页面
  const HOOKS = ['__HELP__', '__PANELS__', '__DEMOCONSOLE__', '__CLOCK__', '__MODE__',
    '__DAYNIGHT__', '__POSTFX__', '__QUALITY__', '__CAMERAFX__', '__VIEWPRESET__',
    '__ALARM__', '__DEVICE_SELECT__', '__DEVICE_MONITOR__', '__DRILLDOWN__', '__BRAND__'];
  const hooks = {};
  for (const k of HOOKS) {
    const v = window[k];
    try {
      if (v && typeof v.snapshot === 'function') {
        const s = JSON.stringify(v.snapshot());
        hooks[k] = s && s.length < 3000 ? s : String(s).slice(0, 3000);
      }
    } catch (e) { hooks[k] = 'ERR:' + String(e).slice(0, 40); }
  }
  return {
    tops,
    text: (document.body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 12000),
    btnState,
    hooks,
    visibleCount: [...document.querySelectorAll('body > *')].filter(vis).length,
  };
};

function diff(a, b) {
  const changes = [];
  for (const k of new Set([...Object.keys(a.tops), ...Object.keys(b.tops)])) {
    if (a.tops[k] !== b.tops[k]) changes.push(`容器 ${k}: ${a.tops[k]} → ${b.tops[k]}`);
  }
  for (const k of new Set([...Object.keys(a.hooks), ...Object.keys(b.hooks)])) {
    if (a.hooks[k] !== b.hooks[k]) changes.push(`钩子 ${k}: ${String(a.hooks[k]).slice(0, 90)} → ${String(b.hooks[k]).slice(0, 90)}`);
  }
  if (a.text !== b.text) changes.push(`文本长度 ${a.text.length} → ${b.text.length}`);
  if (a.btnState !== b.btnState) changes.push('按钮态/文本变化');
  if (a.visibleCount !== b.visibleCount) changes.push(`可见顶层容器 ${a.visibleCount} → ${b.visibleCount}`);
  return changes;
}

// ③ 目标清单:按 data-act / 选择器 / 文本定位,避免坐标漂移
const TARGETS = [
  ['品牌栏·面板显示设置', '.brand-gear'],
  ['品牌栏·角色模式', '#brandrole'],
  ['品牌栏·模式切换', '#modebtn'],
  ['报警面板·展开收起', '#alarmpanel button[data-tip^="展开"]'],
  ['控制栏·折叠头', '#controlbar .cb-head'],
  ['演示·播放暂停', '#controlbar button[data-act="toggle"]'],
  ['演示·1x', '#controlbar button[data-act="1x"]'],
  ['演示·5x', '#controlbar button[data-act="5x"]'],
  ['演示·30x', '#controlbar button[data-act="30x"]'],
  ['演示·重置', '#controlbar button[data-act="reset"]'],
  ['演示·剧本', '#controlbar button[data-act="script"]'],
  ['演示·音效', '#controlbar button[data-act="sound"]'],
  ['视角·相机复位', '#controlbar button[data-act="home"]'],
  ['视角·自动导览', '#controlbar button[data-act="tour"]'],
  ['视角·全流程跟随', '#controlbar button[data-act="follow"]'],
  ['视角·鸟瞰', '#controlbar button[data-act="overview"]'],
  ['视角·产线跟随', '#controlbar button[data-act="line"]'],
  ['视角·设备特写', '#controlbar button[data-act="detail"]'],
  ['视角·驾驶舱', '#controlbar button[data-act="cockpit"]'],
  ['画面·后期总开关', '#controlbar button[data-act="master"]'],
  ['画面·辉光', '#controlbar button[data-act="bloom"]'],
  ['画面·日景夜景', '#dntoggle'],
  ['左栏·钉住把手', '#leftrail .rail-handle'],
  ['右栏·钉住把手', '#rightrail .rail-handle'],
];

// 分批:WALK_FROM / WALK_LIMIT 控制目标区间;WALK_TAIL=1 时只跑 3D 拾取 + 边带悬停
const FROM = Number(process.env.WALK_FROM || 0);
const LIMIT = Number(process.env.WALK_LIMIT || TARGETS.length);
const TAIL = process.env.WALK_TAIL === '1';
const BATCH = TAIL ? [] : TARGETS.slice(FROM, FROM + LIMIT);
const results = [];
for (const [name, sel] of BATCH) {
  const t0 = Date.now();
  process.stdout.write(`· ${name} `);
  const before = await page.evaluate(SNAP);
  const info = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { found: false };
    const r = el.getBoundingClientRect();
    const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2);
    const hit = document.elementFromPoint(cx, cy);
    const covered = !!hit && !(hit === el || el.contains(hit) || hit.contains(el));
    return {
      found: true, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      cx, cy, covered, hitTag: hit ? `${hit.tagName.toLowerCase()}#${hit.id || ''}` : 'null',
      text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30),
    };
  }, sel);
  if (!info.found) { results.push({ name, sel, found: false }); console.log('未找到'); continue; }
  await page.mouse.click(info.cx, info.cy);
  await page.waitForTimeout(420);
  const after = await page.evaluate(SNAP);
  const changes = diff(before, after);
  results.push({ name, sel, ...info, clicked: true, changeCount: changes.length, changes: changes.slice(0, 8) });
  console.log(`${info.covered ? '遮挡→' + info.hitTag : '可达'} 变化 ${changes.length} · ${Date.now() - t0}ms`);
  // 复位:按 Esc + 鼠标移到画面中央(清除 hover peek / 弹层)
  await page.keyboard.press('Escape');
  await page.mouse.move(720, 400);
  await page.waitForTimeout(100);
}

// ④ 3D 场景设备点击(真实点击画布,检查设备面板是否出现并有内容)
const RUN_TAIL = TAIL || LIMIT >= TARGETS.length;
const pickResults = [];
if (RUN_TAIL) for (const [name, x, y] of [['画面中央', 720, 400], ['左下厂房', 420, 560], ['右上设备', 1000, 300]]) {
  const before = await page.evaluate(SNAP);
  await page.mouse.click(x, y);
  await page.waitForTimeout(700);
  const after = await page.evaluate(SNAP);
  const dp = await page.evaluate(() => {
    const d = document.getElementById('devicepanel');
    if (!d) return null;
    const r = d.getBoundingClientRect();
    return { display: getComputedStyle(d).display, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], text: (d.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160) };
  });
  pickResults.push({ name, x, y, changes: diff(before, after).slice(0, 8), devicePanel: dp });
}

// ⑤ 边带 hover(临时展开)
const hoverResults = [];
if (RUN_TAIL) for (const [name, x, y, rail] of [['左边缘带', 3, 400, 'leftrail'], ['右边缘带', 1437, 400, 'rightrail']]) {
  await page.mouse.move(x, y);
  await page.waitForTimeout(600);
  const r = await page.evaluate((id) => {
    const el = document.getElementById(id);
    const b = el.getBoundingClientRect();
    return { rect: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], cls: el.className, text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
  }, rail);
  hoverResults.push({ name, ...r });
  await page.mouse.move(720, 400);
  await page.waitForTimeout(200);
}

const report = {
  url: URL_ARG,
  guide: { before: guideClose.before, after: guideAfter.display, hookSeen: guideAfter.seen },
  results, pickResults, hoverResults,
  pageErrors, consoleErrors,
  frameErrors: await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1)),
};
const reportFile = `${OUT}/clickwalk-${TAIL ? 'tail' : `${FROM}-${FROM + LIMIT}`}.json`;
writeFileSync(reportFile, JSON.stringify(report, null, 2));

console.log(`引导卡关闭: ${guideClose.before} → ${guideAfter.display} (钩子 ${guideAfter.seen.slice(0, 60)})`);
console.log('\n=== 逐项点击(真实鼠标) ===');
for (const r of results) {
  if (!r.found) { console.log(`  ? ${r.name}: 选择器未找到`); continue; }
  const flag = r.changeCount === 0 ? '✗ 无任何变化' : `✓ ${r.changeCount} 项变化`;
  console.log(`  ${r.covered ? '[遮挡]' : '[可达]'} ${r.name} ${JSON.stringify(r.rect)} → ${flag}`);
  for (const c of (r.changes || []).slice(0, 3)) console.log(`       ${c.slice(0, 190)}`);
}
console.log('\n=== 3D 场景拾取 ===');
for (const p of pickResults) console.log(`  ${p.name} (${p.x},${p.y}) → 设备面板 ${JSON.stringify(p.devicePanel)} 变化 ${p.changes.length}`);
console.log('\n=== 边带悬停 ===');
for (const h of hoverResults) console.log(`  ${h.name} → ${JSON.stringify(h)}`.slice(0, 260));
console.log(`\nPAGEERROR ${pageErrors.length} · CONSOLE_ERROR ${consoleErrors.length} · 帧异常 ${report.frameErrors}`);
if (pageErrors.length) console.log('  ' + pageErrors.join(' | '));
if (consoleErrors.length) console.log('  ' + consoleErrors.slice(0, 6).join(' | '));
console.log('报告: ' + reportFile);
await browser.close();
