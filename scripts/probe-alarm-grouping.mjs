// P2 ⑧ 第三子项 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node / DOM 垫片内自证 + 文本接线;本探针从**浏览器主世界**独立取证:
//   多条不同优先级告警真的按 P1→P2→P3 重排、同组超阈值真的折叠成可展开摘要、
//   折叠不减少状态机事件、既有去抖/处置建议/等级色未退化、无帧异常。
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫 / 上一轮探针,
//   因此产品与守卫被同时改写时仍能给出独立仲裁。
// 用法:node scripts/probe-alarm-grouping.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-alarm-grouping.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(三方不同源) ----------
const EXPECT = {
  mark: 'GRP2049',
  p1: 'roller_jam',
  p2s: ['edge_chipping', 'rework', 'glueTemp', 'mistLow', 'simCoolant'],
  order: ['P1', 'P2', 'P3'],
  collapseAfter: 3,
  collapsedCount: '2',
  summaryLabel: '其余 2 条',
  titleKeep: '状态机仍保留',
  expandHint: '点击展开',
};

// 共用摘要行判据:真实 DOM 行 / 伪造行注入同一函数,防「恒真」假通过
const summaryCheck = (r) => !!r && r.collapsed === EXPECT.collapsedCount &&
  r.group === 'P2' && typeof r.sumText === 'string' &&
  r.sumText.includes(EXPECT.summaryLabel) && r.sumText.includes(EXPECT.expandHint) &&
  typeof r.sumTitle === 'string' && r.sumTitle.includes(EXPECT.titleKeep) &&
  r.color !== '' && r.color === r.neutralToken &&
  r.color !== r.alarmRed && r.color !== r.warnYellow;

// ⓪ 反向自证:同一 summaryCheck 对伪造 / 恒空输入必须拒绝
ok(!summaryCheck(null), '⓪ 恒空行注入同一 summaryCheck 被拒');
ok(!summaryCheck({ collapsed: '1', group: 'P2' }), '⓪ 折叠数被改写为 1 的行被拒');
ok(!summaryCheck({ collapsed: '2', group: 'P1', sumText: EXPECT.summaryLabel }), '⓪ 分组被改写为 P1 的行被拒');
ok(!summaryCheck({ collapsed: '2', group: 'P2', sumText: '无标签', sumTitle: EXPECT.titleKeep }),
  '⓪ 中文摘要标签被删的行被拒');
ok(!summaryCheck({ collapsed: '2', group: 'P2', sumText: EXPECT.summaryLabel, sumTitle: '无说明',
  color: 'rgb(1, 2, 3)', neutralToken: 'rgb(1, 2, 3)', alarmRed: 'rgb(9, 9, 9)', warnYellow: 'rgb(8, 8, 8)' }),
  '⓪ 状态机口径说明被删的行被拒');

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

// 注入顺序 = P1 最先(最旧)、5 条 P2 随后;events 最新在前,改造前 P1 沉底。
const PLAN = [EXPECT.p1, ...EXPECT.p2s];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(15000); // 等 boot 完成 + 面板节流首次刷新

  console.log('① 运行时基线:boot 消失 / 告警钩子可读 / 帧异常 0');
  const boot = await page.evaluate(() => ({
    bootGone: !document.getElementById('boot'),
    canvas: !!document.querySelector('canvas'),
    hasHook: !!(window.__ALARM__ && window.__ALARM__.instance),
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
  }));
  ok(boot.bootGone && boot.canvas, '① boot 已移除且 canvas 存在(排除错误页假通过)');
  ok(boot.hasHook, '① __ALARM__ 钩子存在');
  eq(boot.frameErrors, 0, '① __FRAME_ERRORS__ 计数 = 0');
  eq(pageErrors.length, 0, `① PAGEERROR 数 = 0(实际 ${pageErrors.join(' | ')})`);

  console.log('② 注入 6 条不同源告警(P1 一条 + P2 五条),抑制模拟源避免挤占 6 行');
  const injected = await page.evaluate((plan) => {
    const c = window.__ALARM__ && window.__ALARM__.instance;
    if (!c || typeof c.inject !== 'function') return null;
    c.nextSimAt = c.simT + 1e6; // 仅抑制演示模拟源,不改产品代码
    for (const id of plan) {
      c.inject({ id, device: 'furnace', level: id === plan[0] ? 'alarm' : 'warn',
        name: '分组取证', text: `${'GRP2049'}:${id}` });
    }
    const xs = Array.isArray(c.events) ? c.events : c.snapshot().events;
    const marked = xs.filter((e) => String(e.text || '').startsWith('GRP2049:'));
    return { count: marked.length, ids: marked.map((e) => e.sourceId), states: marked.map((e) => e.state) };
  }, PLAN);
  ok(!!injected, '② inject() 可调用');
  eq(injected && injected.count, 6, '② 数据源内本批事件恰 6 条(状态机未因折叠减少)');
  ok(!!injected && new Set(injected.ids).size === 6, '② 六条 sourceId 互异(不同源,不被去抖合并)');
  ok(!!injected && injected.states.every((s) => s === 'active'), '② 六条生命周期态一致');

  // 共用 DOM 读取:行属性 / 摘要 / 计算色 / root 台账
  const readDom = () => page.evaluate((exp) => {
    const root = document.getElementById('alarmpanel');
    const probeColor = (v) => {
      const s = document.createElement('span');
      s.style.color = `var(${v})`;
      document.body.appendChild(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    };
    const rows = Array.from(document.querySelectorAll('#alarmpanel .al-row')).map((r) => {
      const pri = r.querySelector('.al-pri');
      const x = r.querySelector('.al-x');
      const sum = r.querySelector('.al-sum');
      return {
        group: r.getAttribute('data-group'),
        collapsed: r.getAttribute('data-collapsed'),
        repeat: r.getAttribute('data-repeat'),
        text: x ? x.textContent : '',
        sumText: sum ? sum.textContent : '',
        sumTitle: sum ? (sum.getAttribute('title') || '') : '',
        isSummary: r.classList.contains('al-more'),
        priGroup: pri ? pri.getAttribute('data-priority') : '',
        priAdvice: pri ? pri.getAttribute('data-advice') : '',
        color: r.classList.contains('al-more') ? getComputedStyle(r).color : '',
        neutralToken: probeColor('--scada-text-dim'),
        alarmRed: probeColor('--scada-red'),
        warnYellow: probeColor('--scada-yellow'),
      };
    });
    return {
      rows,
      displayed: root ? root.getAttribute('data-displayed') : null,
      debounced: root ? root.getAttribute('data-debounced') : null,
      grouped: root ? root.getAttribute('data-grouped') : null,
      collapsed: root ? root.getAttribute('data-collapsed') : null,
      badge: document.getElementById('albadge') ? document.getElementById('albadge').textContent.trim() : '',
    };
  }, EXPECT);

  // swiftshader 下主循环 0.25s 节流按仿真秒推进:等待本批真实渲染进 DOM 后再取证
  console.log('③ 等待本批折叠摘要真实渲染(行为级,非定时碰运气)');
  let rendered = false;
  try {
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#alarmpanel .al-more'))
      .some((r) => r.getAttribute('data-collapsed') === '2'), null, { timeout: 40000 });
    rendered = true;
  } catch { rendered = false; }
  ok(rendered, '③ 折叠摘要 data-collapsed=2 已真实渲染进告警面板');

  const d = await readDom();
  const marked = d.rows.filter((r) => r.text.startsWith(`${EXPECT.mark}:`));
  eq(marked.length, 4, '③ 本批 6 条 → 显示 4 行(3 行 P2 保留 + 1 行 P1),2 行折叠');
  eq(marked[0] && marked[0].group, 'P1', '③ P1 置顶:最旧注入的立即处置告警排在本批第一行');
  ok(marked.slice(1).every((r) => r.group === 'P2'), '③ 其余三行均为 P2 分组');
  const sum = d.rows.find((r) => r.isSummary);
  ok(!!sum, '③ 折叠摘要行存在');
  ok(summaryCheck(sum), '③ 摘要行通过共用 summaryCheck(折叠数/分组/中文/状态机口径/中性色)');
  eq(d.collapsed, '2', '③ root data-collapsed = 2');
  eq(d.grouped, String(d.rows.length), '③ root data-grouped 与真实行数逐位相等(统计非悬空登记值)');
  eq(d.displayed, '6', '③ root data-displayed = 6(去抖后行数,未被分组改写)');
  ok(d.badge.length > 0 && !d.badge.includes(EXPECT.summaryLabel),
    '③ 标题徽标仍为状态机口径,未被折叠显示改写');
  ok(marked.every((r) => r.priGroup === r.group && r.priAdvice.length > 0),
    '③ 每行既有处置建议分组 / 完整建议未退化(换据不削弱)');
  ok(marked.every((r) => r.repeat === '1'), '③ 不同源未被去抖误合并');

  console.log('④ 点击摘要展开:6 行全显、无摘要、状态机事件数不变');
  const expanded = await page.evaluate(() => {
    const more = Array.from(document.querySelectorAll('#alarmpanel .al-more'))[0];
    if (!more) return false;
    more.click();
    return true;
  });
  ok(expanded, '④ 摘要行可点击');
  let grew = false;
  try {
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#alarmpanel .al-row'))
      .filter((r) => (r.querySelector('.al-x') || {}).textContent &&
        String((r.querySelector('.al-x') || {}).textContent).startsWith('GRP2049:')).length === 6,
    null, { timeout: 40000 });
    grew = true;
  } catch { grew = false; }
  ok(grew, '④ 展开后本批 6 行全部显示');
  const d2 = await readDom();
  eq(d2.rows.filter((r) => r.isSummary).length, 0, '④ 展开后无折叠摘要行');
  eq(d2.collapsed, '0', '④ 展开后 root data-collapsed = 0');
  eq(d2.displayed, '6', '④ 展开后 data-displayed 仍为 6(状态机口径不变)');

  console.log('⑤ 帧异常复检 + 截图落盘取证');
  const frameErrors2 = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
  eq(frameErrors2, 0, '⑤ 注入与展开后帧异常仍为 0');
  eq(pageErrors.length, 0, `⑤ PAGEERROR 仍为 0(实际 ${pageErrors.join(' | ')})`);
  if (SHOT) {
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 5000, '⑤ 截图已落盘且非零(替代 ok(true) 陪跑)');
  }

  console.log(`\n通过 ${pass} / 失败 ${fails.length}`);
  if (fails.length) {
    for (const f of fails) console.log(`  ✗ ${f}`);
    process.exitCode = 1;
  } else {
    console.log('退出码 0:P2 ⑧ 告警分组重排与折叠真机探针全绿');
  }
} finally {
  await browser.close();
}
