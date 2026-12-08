// DT-404 情景台账真机探针：在**真实产品页面**验证"三次点击能不能看出差别"。
//
// 为什么必须有这一条：node 守卫（test-what-if-scenarios.mjs 51 条）证明的是**模块逻辑**，
// 它证明不了三件事：
//   ① dt-boot 在真机页面里真的把台账写进了面板（声明 import ≠ 运行时执行）；
//   ② 面板按钮点下去，`lastWhatIfResolution` 真的变成"可区分"——
//      而不是按钮换了 id、走的还是老路径（本轮缺陷：三个按钮点出同一串 +0%）；
//   ③ 台账那两行文字真的**在可视区**（纪律 J：固定高度容器会静默截断）。
//
// 判据铁律：
//   · 「面板显示的 2/3」必须与钩子 `describeScenarioAudit()` 的重新求值同源，不得各拍一套；
//   · 三个按钮**逐个真点**（鼠标坐标点击，不用 JS 注入 onclick），每个都要能读出**不同**数字；
//   · 缓冲情景当前与基线同值（模型缺陷，已登记）⇒ 判据要求它**被如实标红**，
//     不得因为"不好看"而隐藏或改写（纪律 I：未做项诚实记账）；
//   · 空集合不得默认通过（纪律 D）：台账行数必须 ≥3。
//
// 用法:node scripts/probe-whatif-scenarios.mjs [url] [screenshotPath]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5241/';
const shotPath = process.argv[3] || '';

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

await page.goto(url, { waitUntil: 'domcontentloaded' });

// 等钩子就绪（不 throw：缺口先判红再收尾，崩溃看不出哪条没过）
let ready = false;
for (let i = 0; i < 90; i += 1) {
  // eslint-disable-next-line no-await-in-loop
  const st = await page.evaluate(() => {
    const o = window.__DT_OPS__;
    return { has: Boolean(o), ready: Boolean(o && o.ready === true), err: o ? o.lastError : 'NO_HOOK' };
  });
  if (st.ready) { ready = true; break; }
  if (st.has && st.err && st.err !== 'NO_HOOK' && !/未就绪/.test(String(st.err))) {
    ok(false, '__DT_OPS__ 就绪', `lastError=${st.err}`);
    break;
  }
  // eslint-disable-next-line no-await-in-loop
  await page.waitForTimeout(500);
}
ok(ready, '__DT_OPS__ 就绪');

if (ready) {
  // ---- ① 台账真的被产品侧消费 ----
  const grab = await page.evaluate(() => {
    const o = window.__DT_OPS__;
    const audit = typeof o.scenarioAudit === 'function' ? o.scenarioAudit() : null;
    const desc = typeof o.describeScenarioAudit === 'function' ? o.describeScenarioAudit(audit) : '';
    const box = document.querySelector('#dtopspanel .dtops-scenario') || document.querySelector('.dtops-scenario');
    const lineEl = box ? box.querySelector('.dtops-boundary-level') : null;
    const detailEl = box ? box.querySelector('.dtops-boundary-line') : null;
    const r = box ? box.getBoundingClientRect() : null;
    return {
      hasAudit: Boolean(audit),
      auditOk: audit ? audit.ok === true : null,
      rowCount: audit && Array.isArray(audit.rows) ? audit.rows.length : 0,
      distinguishable: audit && Array.isArray(audit.rows)
        ? audit.rows.filter((x) => x.distinguishable === true).map((x) => x.id)
        : [],
      sameAsBaseline: audit && Array.isArray(audit.rows)
        ? audit.rows.filter((x) => x.distinguishable !== true).map((x) => x.id)
        : [],
      bound: audit && audit.bound ? { available: audit.bound.available === true, bound: audit.bound.bound === true } : null,
      desc,
      boxText: lineEl ? lineEl.textContent : '',
      detailText: detailEl ? detailEl.textContent : '',
      state: box ? box.dataset.state : null,
      visible: r ? (r.width > 0 && r.height > 0) : false,
      inViewport: r ? (r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth) : false,
      // 纪律 J：内容被 overflow:hidden 截断也要判红
      truncated: box ? (box.scrollHeight - box.clientHeight) > 1 : null,
      scenarioCount: Array.isArray(o.whatIfScenarios) ? o.whatIfScenarios.length : 0,
    };
  });

  ok(grab.hasAudit, '产品侧暴露台账（scenarioAudit 可调用）');
  ok(grab.rowCount >= 3, `台账行数 ≥3（实得 ${grab.rowCount}）`);
  ok(grab.scenarioCount >= 3, `情景目录 ≥3 项（实得 ${grab.scenarioCount}）`);
  ok(grab.distinguishable.length === 2 && grab.distinguishable.includes('add-furnace')
    && grab.distinguishable.includes('changeover-fast'),
    '产能/换型两情景在真机台账中判定可区分', grab.distinguishable.join(','));
  ok(grab.sameAsBaseline.length === 1 && grab.sameAsBaseline[0] === 'buffer-plus',
    '缓冲情景如实标为与基线同值（未粉饰）', grab.sameAsBaseline.join(','));
  ok(grab.bound && grab.bound.available === true && grab.bound.bound === false,
    '真机基线判定为产能受限（不是需求受限）');
  ok(/2\/3\s*可区分/.test(grab.desc), '中文摘要给出 2/3 可区分', grab.desc);
  ok(grab.boxText.includes('2/3'), '面板台账行与摘要同源（都写 2/3）', grab.boxText);
  ok(grab.state === 'NARROW', `面板状态为 NARROW（存在同值情景不得报 OK），实得 ${grab.state}`);
  ok(grab.visible && grab.inViewport, '台账行真的在可视区内');
  ok(grab.truncated === false, '台账行未被容器截断（scrollHeight−clientHeight ≤1px）');
  ok(grab.detailText.includes('钢化炉') && grab.detailText.includes('缓冲'),
    '逐情景明细含中文名称', grab.detailText.slice(0, 80));

  // ---- ② 三次真点击，逐个读数字 ----
  // 用 page.mouse.click 点真实坐标（locator.click() 会等导航；JS 注入 onclick 不算真人操作）。
  const clicks = [];
  for (const id of ['add-furnace', 'changeover-fast', 'buffer-plus']) {
    // eslint-disable-next-line no-await-in-loop
    const box = await page.evaluate((sid) => {
      const b = document.querySelector(`#dtopspanel [data-scenario="${sid}"]`)
        || document.querySelector(`[data-scenario="${sid}"]`);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: b.textContent };
    }, id);
    if (!box) { ok(false, `按钮 ${id} 存在且可点`); continue; }
    // eslint-disable-next-line no-await-in-loop
    await page.mouse.click(box.x, box.y);
    // eslint-disable-next-line no-await-in-loop
    await page.waitForTimeout(120);
    // eslint-disable-next-line no-await-in-loop
    const res = await page.evaluate(() => {
      const o = window.__DT_OPS__;
      const r = o.lastWhatIfResolution;
      const el = document.querySelector('.dtops-action-result');
      return {
        scenario: o.lastWhatIfScenario,
        text: el ? el.textContent : '',
        distinguishable: r ? r.distinguishable === true : null,
        reason: r ? r.reason : null,
        thrPct: r && r.readings ? r.readings.throughput.pct : null,
        waitAbs: r && r.readings ? r.readings.wait.abs : null,
      };
    });
    clicks.push({ id, label: box.label, ...res });
  }

  ok(clicks.length === 3, `三个按钮各点一次（实得 ${clicks.length}）`);
  // 面板文案里的百分比必须落在"人能信"的量级内。
  // 缺陷实证：computeDelta 的 pct 已是百分数，文案又乘 100 ⇒ 显示「+4167%」「-1515%」。
  // 判据口径：|pct| ≤ 1000（三个情景的真实差量都在 50% 以内，1000 是宽松上界，
  // 只为抓"多了两位数量级"这种换算错误，不是为了给真实小差异设门槛）。
  const shownPcts = [];
  for (const c of clicks) {
    const m = [...String(c.text || '').matchAll(/([+-]?\d+(?:\.\d+)?)%/g)].map((x) => Number(x[1]));
    shownPcts.push(...m);
  }
  ok(shownPcts.length > 0, '面板文案里能读出百分比数字', shownPcts.join(','));
  ok(shownPcts.every((v) => Math.abs(v) <= 1000),
    '面板百分比落在可信量级（|pct| ≤ 1000，抓"重复乘 100"这类换算错误）', shownPcts.join(','));
  ok(!shownPcts.some((v) => Math.abs(v) >= 1000), '未出现 +4167% 这类两位数量级放大的读数');
  const byId = new Map(clicks.map((c) => [c.id, c]));
  for (const c of clicks) {
    ok(c.scenario === c.id, `点击「${c.label}」后 lastWhatIfScenario = ${c.id}（实得 ${c.scenario}）`);
    ok(typeof c.text === 'string' && c.text.length > 10, `「${c.label}」面板结果文案非空`, (c.text || '').slice(0, 60));
    ok(/估算|非实测/.test(c.text || ''), `「${c.label}」文案标注"估算/非实测"（不冒充实测）`);
  }
  const furnaceC = byId.get('add-furnace');
  ok(furnaceC && furnaceC.distinguishable === true, '钢化炉+1 点击后判为可区分');
  ok(furnaceC && Math.abs(furnaceC.thrPct - 41.67) < 0.5, `钢化炉+1 面板读数 +41.67%（实得 ${furnaceC && furnaceC.thrPct}）`);
  const chgC = byId.get('changeover-fast');
  ok(chgC && chgC.distinguishable === true, '换型 -20% 点击后判为可区分');
  ok(chgC && Math.abs(chgC.waitAbs + 750) < 1, `换型 -20% 面板读数等待 −750s（实得 ${chgC && chgC.waitAbs}）`);
  const bufC = byId.get('buffer-plus');
  ok(bufC && bufC.distinguishable === false, '缓冲情景点击后如实判为"与基线同值"');
  ok(bufC && /同值|无差异|无从/.test(bufC.text || ''), '缓冲场景面板文案明确告知"同值"，不让客户误读', (bufC.text || '').slice(0, 70));

  // 三次点击的结果必须**互不相同**（本轮缺陷的核心判据）
  const signatures = clicks.map((c) => `${c.thrPct}|${c.waitAbs}`);
  ok(new Set(signatures).size >= 2,
    '三次点击至少给出两种不同读数（本轮缺陷：三个按钮同一串 +0%）', signatures.join(' / '));
  ok(signatures[0] !== signatures[1],
    '钢化炉+1 与换型-20% 读数不同（以前两者都是 0/0）', `${signatures[0]} vs ${signatures[1]}`);

  // ---- ③ 截图（前置判据：台账行可见才算拍到） ----
  if (shotPath) {
    const before = grab.visible && grab.inViewport;
    ok(before, '截图前置判据：台账行可见且在视口内');
    await page.screenshot({ path: shotPath, fullPage: false });
  }
}

ok(errors.length === 0, '无 PAGEERROR / console error', errors.slice(0, 2).join(' | '));

await browser.close();
console.log(`\n[probe-whatif-scenarios] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
