// P2 ⑧ 第二子项 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node / DOM 垫片内自证 + 文本接线;本探针从**浏览器主世界**独立取证:
//   同源抖振三条真的被合并成一行 ×3、整组确认 ids 可枚举、去抖徽标为中性弱色、
//   ⑧ 首子项优先级分组与处置建议未退化、跨窗口后行数恢复、且无帧异常。
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫 / 上一轮探针,
//   因此产品与守卫被同时改写时仍能给出独立仲裁。
// 用法:node scripts/probe-alarm-debounce.mjs <url> [screenshotPath]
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
if (!URL_ARG) { console.log('用法: node scripts/probe-alarm-debounce.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(三方不同源) ----------
const EXPECT = {
  source: 'roller_jam',
  windowSec: 60,
  label: '×3',
  titleKey: '同源抖振合并 3 次',
  titleKeep: '状态机仍保留 3 条事件',
  group: 'P1',
  advice: '现场确认堵片位置,清除叠片后按规程复位辊道,禁止伸手进入运行区',
  name: '辊道堵片',
  text: '全线堵片',
};

// 共用行判据:真实 DOM 行 / 恒空反证行注入同一函数,防「恒真」假通过
const rowCheck = (r) => !!r && r.repeat === '3' && r.label === EXPECT.label &&
  typeof r.title === 'string' && r.title.includes(EXPECT.titleKey) &&
  r.title.includes(EXPECT.titleKeep) && r.priGroup === EXPECT.group &&
  r.priAdvice === EXPECT.advice && r.repColor !== '' && r.repColor === r.neutralToken &&
  r.repColor !== r.alarmRed && r.repColor !== r.warnYellow;

// ⓪ 反向自证:同一 rowCheck 对伪造 / 恒空输入必须拒绝
ok(!rowCheck(null), '⓪ 恒空行注入同一 rowCheck 被拒');
ok(!rowCheck({ repeat: '1', label: '×3' }), '⓪ data-repeat 被改写为 1 的行被拒');
ok(!rowCheck({ repeat: '3', label: '×2', title: EXPECT.titleKey, priGroup: 'P1', priAdvice: EXPECT.advice }),
  '⓪ 计数徽标被改写为 ×2 的行被拒');
ok(!rowCheck({ repeat: '3', label: '×3', title: '无说明', priGroup: 'P1', priAdvice: EXPECT.advice }),
  '⓪ 合并说明被删的行被拒');
ok(!rowCheck({ repeat: '3', label: '×3', title: EXPECT.titleKey, priGroup: 'P3', priAdvice: EXPECT.advice }),
  '⓪ 分组被降级为 P3 的行被拒');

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

const INJECT = { id: EXPECT.source, device: 'furnace', level: 'alarm', name: EXPECT.name, text: EXPECT.text };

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

  console.log('② 注入同源抖振三条(inject + ack,绕开同源活跃去重)');
  const injected = await page.evaluate((plan) => {
    const c = window.__ALARM__ && window.__ALARM__.instance;
    if (!c || typeof c.inject !== 'function' || typeof c.ack !== 'function') return null;
    for (let i = 0; i < 3; i += 1) {
      const made = c.inject(plan);
      if (made && typeof c.ack === 'function') c.ack(made.id);
    }
    const xs = (Array.isArray(c.events) ? c.events : c.snapshot().events)
      .filter((e) => e.sourceId === plan.id);
    return { count: xs.length, ids: xs.map((e) => e.id), states: xs.map((e) => e.state), times: xs.map((e) => e.time) };
  }, INJECT);
  ok(!!injected, '② inject() / ack() 可调用');
  eq(injected && injected.count, 3, '② 数据源内同源事件恰 3 条');
  ok(!!injected && injected.states.every((s) => s === 'acked'), '② 三条同生命周期态 acked(满足聚合前提)');
  ok(!!injected && new Set(injected.ids).size === 3, '② 三条 id 互异(非同一对象重复计数)');

  // 共用 DOM 读取:行属性 / 徽标 / 计算色 / root 台账 / 徽标计数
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
      const rep = r.querySelector('.al-rep');
      const pri = r.querySelector('.al-pri');
      const x = r.querySelector('.al-x');
      return {
        repeat: r.getAttribute('data-repeat'),
        label: rep ? rep.textContent : '',
        title: rep ? (rep.getAttribute('title') || '') : '',
        repColor: rep ? getComputedStyle(rep).color : '',
        repCursor: rep ? getComputedStyle(rep).cursor : '',
        priGroup: pri ? pri.getAttribute('data-priority') : '',
        priAdvice: pri ? pri.getAttribute('data-advice') : '',
        text: x ? x.textContent : '',
        neutralToken: probeColor('--scada-text-dim'),
        alarmRed: probeColor('--scada-red'),
        warnYellow: probeColor('--scada-yellow'),
      };
    });
    const c = window.__ALARM__ && window.__ALARM__.instance;
    const src = c && Array.isArray(c.events) ? c.events.filter((e) => e.sourceId === exp.source) : [];
    return {
      rows,
      displayed: root ? root.getAttribute('data-displayed') : null,
      debounced: root ? root.getAttribute('data-debounced') : null,
      badge: document.getElementById('albadge') ? document.getElementById('albadge').textContent.trim() : '',
      sourceCount: src.length,
    };
  }, EXPECT);

  // swiftshader 下主循环 0.25s 节流按仿真秒推进,固定墙钟等待会读到「事件已入
  // 数据源但面板尚未刷新」的假失败 —— 等待本批合并行真实渲染进 DOM 后再取证。
  console.log('③ 等待同源抖振合并行真实渲染(行为级,非定时碰运气)');
  let rendered = false;
  try {
    await page.waitForFunction(() => {
      const rows = Array.from(document.querySelectorAll('#alarmpanel .al-row'));
      return rows.some((r) => r.getAttribute('data-repeat') === '3' &&
        !!r.querySelector('.al-rep') && r.querySelector('.al-rep').textContent === '×3');
    }, null, { timeout: 40000 });
    rendered = true;
  } catch { rendered = false; }
  ok(rendered, '③ 合并行 data-repeat=3 与 ×3 徽标已真实渲染进告警面板');

  const d = await readDom();
  const chatterRows = d.rows.filter((r) => r.text.includes(EXPECT.text));
  eq(chatterRows.length, 1, '③ 同源三条在面板中恰渲染 1 行');
  ok(rowCheck(chatterRows[0]), '③ 合并行通过共用 rowCheck(分组/建议/徽标/中性色逐位相等)');
  eq(chatterRows[0] && chatterRows[0].repCursor, 'help', '③ 去抖徽标 cursor=help(悬停可读性)');
  ok(!!d.debounced && Number(d.debounced) >= 2, `③ root data-debounced ≥2(实际 ${d.debounced})`);
  eq(d.displayed, String(d.rows.length), '③ root data-displayed 与真实行数逐位相等(统计非悬空登记值)');
  ok(d.badge.length > 0 && !d.badge.includes('同源抖振'),
    '③ 标题徽标仍为状态机口径,未被合并显示改写');

  console.log('④ 跨窗口反证:把一条事件时间推到 300 仿真秒,合并组须拆开');
  const spread = await page.evaluate((exp) => {
    const c = window.__ALARM__ && window.__ALARM__.instance;
    const xs = c && Array.isArray(c.events) ? c.events.filter((e) => e.sourceId === exp.source) : [];
    if (xs.length >= 1) xs[0].time = 300;
    return xs.map((e) => e.time);
  }, EXPECT);
  ok(spread.includes(300), '④ 一条同源事件时间改为 300(与其余间隔 > 窗口 60)');
  let split = false;
  try {
    await page.waitForFunction(() => {
      const rows = Array.from(document.querySelectorAll('#alarmpanel .al-row'));
      return rows.some((r) => r.getAttribute('data-repeat') === '2') &&
        !rows.some((r) => r.getAttribute('data-repeat') === '3');
    }, null, { timeout: 40000 });
    split = true;
  } catch { split = false; }
  ok(split, '④ 跨窗口后出现 data-repeat=2 且不再有 3(窗口判据真实生效)');
  const d2 = await readDom();
  const chatter2 = d2.rows.filter((r) => r.text.includes(EXPECT.text));
  eq(chatter2.length, 2, '④ 同源三条拆为 2 个显示行');
  eq(JSON.stringify(chatter2.map((r) => r.repeat).sort()), JSON.stringify(['1', '2']),
    '④ 两行 data-repeat 分布 [1,2]');

  console.log('⑤ 帧异常复检 + 截图落盘取证');
  const frameErrors2 = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
  eq(frameErrors2, 0, '⑤ 注入与改时后帧异常仍为 0');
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
    console.log('退出码 0:P2 ⑧ 告警去抖真机探针全绿');
  }
} finally {
  await browser.close();
}
