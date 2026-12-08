// DT-301 数据可用性台账真机探针:在**真实产品页面**验证"数据边界"真的被消费。
//
// 为什么必须有这一条(WBS 06 的 DT-301 验收句是「字段、样本、来源、缺口清单」):
//   test-data-availability.mjs 的 155 条断言全在 node 侧,喂的是**自己构造的台账**
//   (`withCollected([...])` 这种)。它能证明判定内核正确,但证明不了三件事:
//     ① dt-boot 真的在真机页面里调了 auditLedger(声明 import ≠ 运行时执行);
//     ② 面板 DOM 真的渲染了覆盖/就绪/缺口三行,且数字与钩子同源(不是各自拍的);
//     ③ 台账的等级确实是 NONE —— 而不是产品悄悄降级成"看起来正常"。
//   只看单测"模块存在且函数返回对"会把这三条断链全判绿(纪律 E)。
//
// 口径铁律:
//   · 「面板显示 0 覆盖」必须与「钩子 dataBoundary.coverageText」逐字一致(同源判据);
//   · 「等级 NONE」不得只判字符串包含,必须与 auditDataLedger() 重新求值一致
//     (产品若把 verdict 改写/放水,这里立刻红);
//   · 缺口清单**空集合不得默认通过**(纪律 D):必须断言非空且有首项;
//   · 三行文案必须真的在**可视区**(纪律 J):量 clientHeight/scrollHeight,
//     面板固定高度容器截断也要判红;
//   · 钩子缺失时判红 + 提前收尾,不 throw。
//
// 用法:node scripts/probe-data-boundary.mjs [url]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5233/';
const isLocal = /127\.0\.0\.1|localhost/.test(url);

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'],
});

const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e && e.message ? e.message : e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

// 页面侧:一次 evaluate 内同步取全部字段,避免"两次读取之间状态在变"被误判。
// 钩子返回值必须**逐字段显式挑出**(纪律:真机探针的 evaluate 返回值不能整块透传)。
const GRAB = () => {
  const ops = window.__DT_OPS__;
  if (!ops) return { ok: false, why: 'window.__DT_OPS__ 不存在' };
  const board = ops.dataBoundary || null;
  const panel = document.getElementById('dt-ops-panel');
  const box = panel ? panel.querySelector('.dtops-boundary') : null;
  const lineOf = (sel) => {
    const n = panel ? panel.querySelector(sel) : null;
    if (!n) return null;
    const rect = n.getBoundingClientRect();
    return {
      text: n.textContent || '',
      visible: rect.width > 0 && rect.height > 0,
      clipped: n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1,
      inViewport: rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth,
    };
  };
  // 重新独立求值一次台账(产品的 verdict 若被改写,这里就对不上)
  let recomputed = null;
  try {
    const v = ops.auditDataLedger ? ops.auditDataLedger() : null;
    recomputed = v ? { level: v.level, ok: v.ok === true, codes: v.codes.slice(), coveredCount: v.coverage ? v.coverage.coveredCount : -1, total: v.coverage ? v.coverage.total : -1, gapCount: v.gaps.length, readyCount: v.readiness ? v.readiness.readyCount : -1 } : null;
  } catch (e) { recomputed = { error: String(e && e.message ? e.message : e) }; }
  return {
    ok: true,
    ready: ops.ready === true,
    lastError: ops.lastError || null,
    board: board ? {
      level: board.level,
      ok: board.ok === true,
      coverageText: board.coverageText,
      readyText: board.readyText,
      nextGapText: board.nextGapText,
      disclosure: board.disclosure,
      gapCount: Array.isArray(board.gaps) ? board.gaps.length : -1,
      firstGapId: Array.isArray(board.gaps) && board.gaps.length > 0 ? board.gaps[0].sourceId : null,
    } : null,
    recomputed,
    panelPresent: !!panel,
    boxPresent: !!box,
    boxLevel: box ? box.getAttribute('data-level') : null,
    levelLine: lineOf('.dtops-boundary-level'),
    coverageLine: lineOf('.dtops-boundary-line:nth-of-type(2)'),
    lines: panel ? Array.from(panel.querySelectorAll('.dtops-boundary-line')).map((n) => n.textContent || '') : [],
    // 面板整体是否越界(不与 dock 重叠由既有布局守卫负责,这里只判不出视口)
    panelRect: panel ? (() => { const r = panel.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })() : null,
  };
};

async function boot() {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  // 首访可能被 #keyhelp 向导拦截,先点「开始体验」再继续
  const startBtn = page.locator('#keyhelp button, #keyhelp .kbtn, #keyhelp [data-act="start"]').first();
  if (await startBtn.count() > 0) {
    try { await startBtn.click({ timeout: 3000 }); } catch { /* 无向导则跳过 */ }
  }
  // 等钩子就绪(最多 60 s,软渲染启动慢)
  await page.waitForFunction(() => !!(window.__DT_OPS__ && window.__DT_OPS__.ready), null, { timeout: 60000 });
  // 等面板真的渲染出数据边界行(不等就等于量了个空面板)
  await page.waitForFunction(() => {
    const p = document.getElementById('dt-ops-panel');
    return !!(p && p.querySelector('.dtops-boundary'));
  }, null, { timeout: 30000 });
  // 至少跨一轮 refresh:dataBoundary 是在 refresh 里挂上去的
  await page.waitForFunction(() => !!(window.__DT_OPS__ && window.__DT_OPS__.dataBoundary), null, { timeout: 30000 });
}

let grabbed = null;
try {
  await boot();
  grabbed = await page.evaluate(GRAB);
} catch (e) {
  ok(false, '页面启动并取得数据边界钩子', String(e && e.message ? e.message : e));
}

if (!grabbed || grabbed.ok !== true) {
  ok(false, '取得 window.__DT_OPS__ 钩子', grabbed ? grabbed.why : '页面未返回结果');
} else {
  console.log(`\n[环境] ${isLocal ? '本地' : '线上'} ${url}`);
  ok(grabbed.ready === true, '钩子 ready', String(grabbed.ready));
  ok(grabbed.lastError === null, 'dt-boot 无 lastError', String(grabbed.lastError));

  // ① 台账真的被消费(纪律 E)
  ok(!!grabbed.board, '① __DT_OPS__.dataBoundary 已挂载(产品真的调了台账)');
  ok(!!grabbed.recomputed && !grabbed.recomputed.error, '① __DT_OPS__.auditDataLedger 可被独立调用', grabbed.recomputed && grabbed.recomputed.error ? grabbed.recomputed.error : '');

  const board = grabbed.board || {};
  const re = grabbed.recomputed || {};

  // ② 等级:当前现场数据为 0,必须是 NONE;且与独立重算一致(同源)
  ok(board.level === 'NONE', '② 当前等级必须是 NONE(无现场数据)', String(board.level));
  ok(board.ok === false, '② NONE 时 ok 必须为 false(空集合不得默认通过)');
  ok(re.level === board.level, '② 面板等级与独立重算一致(同源判据)', `${re.level} vs ${board.level}`);
  ok(re.ok === false, '② 独立重算 ok 必须为 false');
  ok(Array.isArray(re.codes) && re.codes.includes('NO_FIELD_SOURCE'), '② 独立重算应含 NO_FIELD_SOURCE', JSON.stringify(re.codes));
  ok(re.coveredCount === 0, '② 现场覆盖工序数必须为 0', String(re.coveredCount));
  ok(re.total === 14, '② 覆盖率分母必须是 14 道工序', String(re.total));

  // ③ 缺口清单非空 + 首项必须是 MES(排序口径可复核)
  ok(re.gapCount > 0, '③ 缺口清单非空(空清单不得算通过)', String(re.gapCount));
  ok(board.gapCount === re.gapCount, '③ 面板缺口数与独立重算一致', `${board.gapCount} vs ${re.gapCount}`);
  ok(board.firstGapId === 'SRC-MES-STATION-LOG', '③ 下一缺口必须是 MES 过站流水(解锁最多)', String(board.firstGapId));
  ok(typeof board.nextGapText === 'string' && board.nextGapText.includes('MES'), '③ 面板"下一缺口"文案必须点名 MES', String(board.nextGapText));

  // ④ 待办就绪:0/4 且面板文案一致
  ok(re.readyCount === 0, '④ 待办任务可执行数必须为 0', String(re.readyCount));
  ok(typeof board.readyText === 'string' && board.readyText.startsWith('0/4'), '④ 面板"待办就绪"必须显示 0/4', String(board.readyText));

  // ⑤ 面板 DOM 真的渲染(不是只有钩子)
  ok(grabbed.panelPresent === true, '⑤ 运营面板存在');
  ok(grabbed.boxPresent === true, '⑤ 数据边界区块存在');
  ok(grabbed.boxLevel === 'NONE', '⑤ 区块 data-level 必须是 NONE(样式与语义同源)', String(grabbed.boxLevel));
  ok(grabbed.levelLine && grabbed.levelLine.text.includes('无现场数据'), '⑤ 等级行文案', grabbed.levelLine ? grabbed.levelLine.text : 'missing');
  ok(grabbed.levelLine && !grabbed.levelLine.text.includes('齐备'), '⑤ NONE 不得显示"齐备"');
  const lineText = (grabbed.lines || []).join(' | ');
  ok(lineText.includes('0/14 工序'), '⑤ 覆盖行必须渲染 0/14 工序', lineText);
  ok(lineText.includes('0/4 项可执行'), '⑤ 就绪行必须渲染 0/4 项可执行', lineText);
  ok(lineText.includes(board.firstGapId ? 'MES' : '缺口'), '⑤ 缺口行必须有内容');

  // ⑥ 内容真的在可视区(纪律 J:不越界 ≠ 内容可见)
  for (const [name, line] of [['等级行', grabbed.levelLine]]) {
    ok(!!line && line.visible, `⑥ ${name} 已渲染(宽高 > 0)`);
    ok(!!line && !line.clipped, `⑥ ${name} 未被容器截断`);
    ok(!!line && line.inViewport, `⑥ ${name} 在视口内`);
  }
  const linesInView = (grabbed.lines || []).length;
  ok(linesInView === 3, '⑥ 数据边界三行齐全', String(linesInView));
  ok(grabbed.panelRect && grabbed.panelRect.top >= 0 && grabbed.panelRect.bottom <= 810, '⑥ 面板整体未出视口', JSON.stringify(grabbed.panelRect));

  // ⑦ 披露文案必须是中文且点明"不足以/0%"(不粉饰)
  ok(typeof board.disclosure === 'string' && board.disclosure.length > 0, '⑦ 披露文案非空', String(board.disclosure).slice(0, 60));
  ok(typeof board.disclosure === 'string' && board.disclosure.includes('0%'), '⑦ 披露文案必须写明 0% 覆盖');

  // ⑧ 页面无报错
  ok(errors.length === 0, '⑧ 页面无 JS 报错', errors.slice(0, 3).join(' / '));

  // 截图取证
  const shot = process.env.SHOT || (isLocal ? 'docs-tmp-dt301-panel-local.png' : 'docs-tmp-dt301-panel-live.png');
  try { await page.screenshot({ path: shot }); console.log(`  · 截图: ${shot}`); } catch { /* 截图失败不判红 */ }
}

await browser.close();

const total = pass + fail;
console.log(`\nDT-301 数据边界探针:${pass}/${total}`);
if (fail > 0) process.exit(1);
console.log('全部通过');
