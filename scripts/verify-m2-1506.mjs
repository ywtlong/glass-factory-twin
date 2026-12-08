// M2 2026-12-07 轮真机核验：新口径在真机 DOM 上是否成立（不看源码，看客户看到的字）。
// 三件事：
//   ① 来源节文案不得出现"降级"（回退态）—— 修复前真机实测是「来源不可识别（由 DEMO 降级）」；
//   ② 情景台账行必须给出可读结论，且若为需求受限必须点名"需求受限"；
//   ③ 面板不越视口（上一轮 DT-405 修过的 91px 上溢不得回归）。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5288/';
const shot = process.argv[3] || null;
let pass = 0; let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const browser = await chromium.launch({ args: ['--no-proxy-server', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)));
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
try { await page.mouse.click(720, 400); } catch { /* 首访提示层 */ }
await page.waitForTimeout(600);

const ready = await page.waitForFunction(() => {
  const el = document.querySelector('.dtops-source');
  const ops = window.__DT_OPS__;
  return (el && ops && ops.ready && ops.sourceLabel) ? 1 : null;
}, { timeout: 60000 }).then(() => true).catch(() => false);
ok(ready, '面板与钩子就绪');

if (ready) {
  const r = await page.evaluate(() => {
    const src = document.querySelector('.dtops-source');
    const scen = document.querySelector('.dtops-scenario');
    const panel = document.getElementById('dt-ops-panel');
    const rect = panel ? panel.getBoundingClientRect() : null;
    const s = window.__DT_OPS__.sourceLabel;
    const a = window.__DT_OPS__.scenarioAudit && window.__DT_OPS__.scenarioAudit();
    const desc = window.__DT_OPS__.describeScenarioAudit && a ? window.__DT_OPS__.describeScenarioAudit(a) : null;
    return {
      sourceText: src ? src.innerText.trim().replace(/\s+/g, ' ') : null,
      sourceLevel: src ? src.dataset.level : null,
      level: s && s.level,
      unknown: s && s.unknown,
      degradedKind: s && s.degradedKind,
      externalAllowed: s && s.external ? s.external.allowed : null,
      scenText: scen ? scen.innerText.trim().replace(/\s+/g, ' ') : null,
      auditOk: a ? a.ok : null,
      auditReason: a ? a.reason : null,
      auditBound: a && a.bound ? { bound: a.bound.bound, reason: a.bound.reason, thr: a.bound.throughputPerHour, cap: a.bound.lineCapacityPerHour } : null,
      auditDesc: desc,
      panelFound: Boolean(panel),
      panelTop: rect ? Math.round(rect.top) : null,
      panelBottom: rect ? Math.round(rect.bottom) : null,
      panelLeft: rect ? Math.round(rect.left) : null,
      panelRight: rect ? Math.round(rect.right) : null,
      vh: window.innerHeight,
      vw: window.innerWidth,
      asciiInScen: scen ? (scen.innerText.match(/[A-Za-z_]{3,}/g) || []) : [],
    };
  });
  console.log('  [取证]', JSON.stringify(r, null, 1));

  // ① 来源节：回退态不得说"降级"（这是本轮 R5 的真机形态）
  ok(r.sourceLevel === 'DEMO', '正常路径来源等级为 DEMO（演示数据，如实披露）');
  ok(/演示数据/.test(r.sourceText || ''), '来源文案写"演示数据"', (r.sourceText || '').slice(0, 40));
  ok(!/降级/.test(r.sourceText || ''), '回退/正常态来源文案不出现"降级"（面板层不得再拼回来）', (r.sourceText || '').slice(0, 60));
  ok(!/（由\s*\S+\s*降级）/.test(r.sourceText || ''), '来源文案不出现"（由 X 降级）"子句');

  // ② 情景台账：必须给结论，不能是"待求值"；且需求受限时必须点名根因
  ok(/情景台账/.test(r.scenText || ''), '情景台账行存在', (r.scenText || '').slice(0, 60));
  ok(!/待求值/.test(r.scenText || ''), '台账已算出（不是待求值）');
  ok(r.auditReason !== 'STALE_BASELINE', '基线未被改写（不报 STALE_BASELINE）');
  if (r.auditBound && r.auditBound.bound === true) {
    ok(/需求受限/.test(r.scenText || '') || /需求受限/.test(r.auditDesc || ''),
      '需求受限时台账点名"需求受限"（R1 核心）', (r.auditDesc || '').slice(0, 80));
  } else {
    ok(true, `基线为产能受限（吞吐 ${r.auditBound && r.auditBound.thr} = 产能 ${r.auditBound && r.auditBound.cap}），不适用"需求受限"判词`, '');
  }
  ok((r.asciiInScen || []).length === 0, '台账行无英文码上屏（界面文本全中文）', (r.asciiInScen || []).join(','));

  // ③ 布局：面板不得越出差（DT-405 修过的 91px 上溢不得回归）
  // ⚠️ 首版选择器 `[id^="dt-ops"], .dtops` 抓不到根节点 ⇒ 三条布局判据量到全 0、恒真（假绿）。
  // 现在先断言"确实找到了面板"，再断言几何；找不到即判红，不再静默通过。
  ok(r.panelFound === true, '确实定位到面板根节点（找不到时下面三条几何判据无意义）');
  ok(r.panelTop !== null && r.panelTop >= 0, '面板顶边不越出视口', `top=${r.panelTop}`);
  ok(r.panelTop !== null && r.panelBottom <= r.vh, '面板底边不越出视口', `bottom=${r.panelBottom}/${r.vh}`);
  ok(r.panelLeft !== null && r.panelRight <= r.vw, '面板右边不越出视口', `right=${r.panelRight}/${r.vw}`);

  ok(pageErrors.length === 0, '无 PAGEERROR', pageErrors.slice(0, 2).join(' | '));

  if (shot) { await page.screenshot({ path: shot }); console.log('  截图:', shot); }
}

await browser.close();
console.log(`\n[verify-m2-1506] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
