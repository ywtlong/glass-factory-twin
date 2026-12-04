// U-20 链路末端贯通 · 异源真机探针（probe- 前缀，不纳入 test:all）
// ----------------------------------------------------------------------------
// 目的：守卫在 node 内自证"文本接线 + 纯逻辑"；本探针从**浏览器主世界**独立取证：
//   `window.__SELECTION__` 在产品里真的开着，面板真的能打开、真的显示了 77 条真实记录里的
//   数据，且表里出现"厂商样本（VENDOR 口径）· 非现场实测"的来源披露。
//   （此前 selection.js / selection-panel.js 在产品侧引用 0 次 —— 面板再漂亮也没人看见。）
//
// 异源性：自带独立 EXPECT 字面量，不 import 产品事实源、不 import 守卫。
//   唯一与产品共享的是"页面自己算出来的 rankedCount"——那正是被验对象。
//
// 反证（00:02 轮纪律）：同一判据先接受合法基准，再逐项变异被拒；
//   并在页面内注入一个 2000px 宽的子元素，验证溢出判据不是恒真。
//
// 用法：node scripts/probe-selection-live.mjs <url> [screenshotPath]
// 退出码即权威；任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) {
  console.log('用法: node scripts/probe-selection-live.mjs <url> [screenshotPath]');
  process.exit(1);
}

// ---------- 独立期望字面量（手写，与产品无共享常量） ----------
const EXPECT = {
  panelId: 'selectionpanel',
  barId: 'sel-bar',
  disclosure: '厂商样本（VENDOR 口径）',
  disclosure2: '非现场实测',
  datasetFile: 'vendor-params.generated.js',
  defaultCategory: '钢化炉',
  altCategory: '中空线',
};

// 披露判据（页面文本 → 是否披露了来源口径）
const hasDisclosure = (text) =>
  typeof text === 'string' && text.includes(EXPECT.disclosure) && text.includes(EXPECT.disclosure2);

// 横向溢出判据（容器宽度不得小于内容宽度）
const noOverflow = (scrollWidth, clientWidth) =>
  Number.isFinite(scrollWidth) && Number.isFinite(clientWidth) && clientWidth > 0 && scrollWidth <= clientWidth + 1;

// ⓪ 反证：判据本身先接受合法基准、再拒掉变异体（否则页面上的"全绿"可能只是恒真）
ok(hasDisclosure('数据来源：厂商样本（VENDOR 口径）· 非现场实测'), '⓪ 合法披露文本被接受');
ok(!hasDisclosure('数据来源：现场实测'), '⓪ 只写"现场实测"被拒');
ok(!hasDisclosure(''), '⓪ 空文本被拒');
ok(!hasDisclosure(undefined), '⓪ undefined 被拒（不靠异常吞掉）');
ok(noOverflow(300, 300) && noOverflow(299, 300), '⓪ 不溢出的容器被接受');
ok(!noOverflow(2000, 300), '⓪ 内容 2000px / 容器 300px 被拒');
ok(!noOverflow(300, 0), '⓪ 容器宽度为 0（未挂载/被隐藏）被拒');

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // 等我们自己的钩子就绪（不依赖 __GLASS_SIM__：选型面板读的是静态厂商快照）
  await page.waitForFunction(
    () => window.__SELECTION__ && window.__SELECTION__.ready === true,
    { timeout: 60000 }
  );

  // 注：一律用 page.mouse.click（真实指针）而非 locator.click —— 后者会等待「点击引发的导航」，
  //     本应用有 pushState 类调用，会一直等到 30s 超时（本项目实测过的假失败，见 probe-drilldown-bar.mjs）。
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

  // ① 钩子形状（先按真实动线关掉首访欢迎浮层：它 z-index 20 且全屏，会拦掉一切点击）
  const overlay = await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    return { openAtBoot: !!(o && getComputedStyle(o).display !== 'none') };
  });
  if (overlay.openAtBoot) {
    await clickReal('#guidedone');
    await page.waitForTimeout(300);
  }
  const overlayAfter = await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    return !!(o && getComputedStyle(o).display !== 'none');
  });
  ok(overlayAfter === false, `首访欢迎浮层已关闭（加载时 open=${overlay.openAtBoot}）—— 否则点击会被它拦掉`);
  const hook = await page.evaluate(() => {
    const h = window.__SELECTION__;
    return {
      ready: h.ready === true,
      lastError: h.lastError,
      schemaVersion: h.schemaVersion || null,
      hasSnapshot: typeof h.snapshot === 'function',
      hasToggle: typeof h.toggle === 'function',
      dataset: h.dataset || null,
      disclosure: h.disclosure || null,
      snapshot: typeof h.snapshot === 'function' ? h.snapshot() : null,
      categories: typeof h.listCategories === 'function' ? h.listCategories() : [],
    };
  });
  ok(hook.ready, '① __SELECTION__.ready === true');
  ok(hook.lastError === null, `① lastError === null（实际 ${JSON.stringify(hook.lastError)}）`);
  ok(typeof hook.schemaVersion === 'string' && hook.schemaVersion.length > 0, `① schemaVersion 存在（${hook.schemaVersion}）`);
  ok(hook.hasSnapshot && hook.hasToggle, '① 钩子暴露 snapshot / toggle');
  ok(hook.disclosure && hook.disclosure.basis === 'VENDOR', `① 披露口径 = VENDOR（实际 ${hook.disclosure && hook.disclosure.basis}）`);
  ok(hook.disclosure && hook.disclosure.detail.includes(EXPECT.datasetFile),
    `① 披露里点名数据源文件（${EXPECT.datasetFile}）`);
  ok(hook.dataset && hook.dataset.records > 0, `① 数据集条数已取到（${hook.dataset && hook.dataset.records} 条）`);
  ok(hook.categories.includes(EXPECT.defaultCategory), `① 品类下拉候选含「${EXPECT.defaultCategory}」`);

  // ② 入口存在且可点（不是"挂在 window 上给人看"）
  const bar = await page.evaluate((ids) => {
    const el = document.getElementById(ids.barId);
    if (!el) return { found: false };
    const btn = el.querySelector('.sel-open');
    const sel = el.querySelector('.sel-cat');
    const r = el.getBoundingClientRect();
    return {
      found: true,
      visible: r.width > 0 && r.height > 0,
      hasButton: !!btn,
      buttonText: btn ? btn.textContent.trim() : null,
      hasSelect: !!sel,
      optionCount: sel ? sel.options.length : 0,
      expanded: btn ? btn.getAttribute('aria-expanded') : null,
    };
  }, EXPECT);
  ok(bar.found && bar.visible, '② 入口工具条 #sel-bar 存在且可见');
  ok(bar.hasButton && bar.buttonText && bar.buttonText.length > 0, `② 入口按钮文案：${bar.buttonText}`);
  ok(bar.hasSelect && bar.optionCount >= 2, `② 品类下拉有选项（${bar.optionCount} 个，含「全品类」）`);
  ok(bar.expanded === 'false', `② 初始 aria-expanded=false（实际 ${bar.expanded}）`);

  // ③ 面板初始隐藏（可开可关，不是一直糊在场景上）
  const before = await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return { found: false };
    return { found: true, display: getComputedStyle(el).display, h: el.getBoundingClientRect().height };
  }, EXPECT.panelId);
  ok(before.found, '③ 面板节点已挂载（#selectionpanel 存在）');
  ok(before.display === 'none', `③ 打开前面板隐藏（display=${before.display}）`);

  // ④ 点按钮 → 面板打开，且行数 = 页面自己算出的 rankedCount
  await clickReal('#' + EXPECT.barId + ' .sel-open');
  await page.waitForFunction(
    (id) => { const el = document.getElementById(id); return el && getComputedStyle(el).display !== 'none'; },
    EXPECT.panelId,
    { timeout: 10000 }
  );
  const opened = await page.evaluate((id) => {
    const el = document.getElementById(id);
    const rows = el ? el.querySelectorAll('tbody tr.sp-row:not(.sp-row-out)') : [];
    const firstRow = rows[0];
    const txt = el ? el.textContent : '';
    const wraps = el ? Array.from(el.querySelectorAll('.sp-tablewrap')) : [];
    const wrapsOverflow = wraps.filter((w) => w.scrollWidth > w.clientWidth + 1).length;
    const r = el ? el.getBoundingClientRect() : null;
    return {
      display: el ? getComputedStyle(el).display : null,
      width: r ? r.width : 0,
      height: r ? r.height : 0,
      rowCount: rows.length,
      firstRowText: firstRow ? firstRow.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : null,
      firstRowHeight: firstRow ? firstRow.getBoundingClientRect().height : 0,
      text: txt,
      tableWraps: wraps.length,
      wrapsOverflow,
      panelOverflow: el ? el.scrollWidth > el.clientWidth + 1 : true,
      snapshot: window.__SELECTION__.snapshot(),
    };
  }, EXPECT.panelId);

  ok(opened.display !== 'none' && opened.width > 0, `④ 点击后面板可见（${Math.round(opened.width)}×${Math.round(opened.height)}）`);
  ok(opened.rowCount > 0, `④ 面板渲染了候选行（${opened.rowCount} 行）`);
  ok(opened.rowCount === opened.snapshot.rankedCount,
    `④ 行数 = 钩子里的 rankedCount（${opened.rowCount} vs ${opened.snapshot.rankedCount}）—— 面板与模型同源`);
  ok(opened.firstRowHeight > 0, '④ 首行有真实高度（不是被折叠成 0）');
  ok(opened.snapshot.rankedCount > 0, `④ 真实数据显示（${opened.snapshot.rankedCount} 条，来自厂商快照）`);

  // ⑤ 首行内容 = 钩子 top[0] 的机型与厂商（数据真的到了 DOM，不是空壳）
  const top0 = opened.snapshot.top && opened.snapshot.top[0];
  ok(!!top0, '⑤ 钩子 top[0] 存在');
  if (top0) {
    ok(opened.firstRowText.includes(String(top0.model)),
      `⑤ 首行含机型「${top0.model}」（实际：${opened.firstRowText}）`);
    ok(opened.firstRowText.includes(String(top0.vendorName)),
      `⑤ 首行含厂商「${top0.vendorName}」`);
  }

  // ⑥ 来源披露必须在面板文本里（读表人不能把它当成实测）
  ok(hasDisclosure(opened.text), `⑥ 面板文本含「${EXPECT.disclosure}」+「${EXPECT.disclosure2}」`);
  const recs = String(opened.snapshot && opened.snapshot.dataset ? opened.snapshot.dataset.records : '');
  ok(recs.length > 0 && opened.text.includes(recs + ' 条机型记录'),
    `⑥ 披露里的条数 = 数据集现算（找到「${recs} 条机型记录」）`);

  // ⑦ 横向不溢出（本项目踩过 310px 栏 + overflow-x:hidden 的坑）
  ok(opened.tableWraps > 0, `⑦ 表容器存在（${opened.tableWraps} 个）`);
  ok(opened.wrapsOverflow === 0, `⑦ 所有表容器 scrollWidth ≤ clientWidth（溢出 ${opened.wrapsOverflow} 个）`);
  ok(opened.panelOverflow === false, '⑦ 面板自身不横向溢出');

  // ⑧ 页面内反证：同一溢出判据能抓出一个故意撑宽的元素（否则 ⑦ 可能是恒真）
  const overflowProof = await page.evaluate((id) => {
    const host = document.getElementById(id);
    if (!host) return { ok: false };
    const probe = document.createElement('div');
    probe.style.cssText = 'width:2000px;height:4px;position:absolute;left:0;top:0;';
    host.appendChild(probe);
    const flagged = host.scrollWidth > host.clientWidth + 1;
    host.removeChild(probe);
    const cleared = host.scrollWidth > host.clientWidth + 1;
    return { ok: true, flagged, cleared };
  }, EXPECT.panelId);
  ok(overflowProof.ok && overflowProof.flagged === true, '⑧ 注入 2000px 子元素后溢出判据变红（判据有效）');
  ok(overflowProof.ok && overflowProof.cleared === false, '⑧ 移除后恢复（判据不残留误报）');

  // ⑨ 切品类 → 面板真的换数据（不是只换标题）
  const switched = await page.evaluate(async (exp) => {
    const sel = document.querySelector('#' + exp.barId + ' .sel-cat');
    if (!sel) return { ok: false, reason: '无下拉' };
    const beforeRows = document.querySelectorAll('#' + exp.panelId + ' tbody tr.sp-row:not(.sp-row-out)').length;
    sel.value = exp.altCategory;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 120));
    const afterRows = document.querySelectorAll('#' + exp.panelId + ' tbody tr.sp-row:not(.sp-row-out)').length;
    const snap = window.__SELECTION__.snapshot();
    const text = document.getElementById(exp.panelId).textContent;
    // 还原
    sel.value = exp.defaultCategory;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 120));
    const backRows = document.querySelectorAll('#' + exp.panelId + ' tbody tr.sp-row:not(.sp-row-out)').length;
    return { ok: true, beforeRows, afterRows, backRows, snapCategory: snap.category, text, altRows: snap.rankedCount };
  }, EXPECT);
  ok(switched.ok, '⑨ 品类下拉可交互');
  if (switched.ok) {
    ok(switched.afterRows > 0, `⑨ 切到「${EXPECT.altCategory}」后有候选行（${switched.afterRows} 行）`);
    ok(switched.afterRows === switched.altRows, `⑨ 切换后的行数 = 钩子 rankedCount（${switched.afterRows} vs ${switched.altRows}）`);
    ok(switched.afterRows !== switched.beforeRows, `⑨ 换品类后行数确实变了（${switched.beforeRows} → ${switched.afterRows}）`);
    ok(switched.text.includes(EXPECT.altCategory), `⑨ 面板副标题反映了当前品类「${EXPECT.altCategory}」`);
    ok(switched.backRows === switched.beforeRows, `⑨ 切回「${EXPECT.defaultCategory}」后行数复原（${switched.backRows}）`);
  }

  // ⑩ 再点一次 → 收起（可开可关）
  await clickReal('#' + EXPECT.barId + ' .sel-open');
  const closed = await page.evaluate((ids) => {
    const el = document.getElementById(ids.panelId);
    const btn = document.querySelector('#' + ids.barId + ' .sel-open');
    return {
      display: el ? getComputedStyle(el).display : null,
      open: window.__SELECTION__.isOpen ? window.__SELECTION__.isOpen() : null,
      expanded: btn ? btn.getAttribute('aria-expanded') : null,
    };
  }, EXPECT);
  ok(closed.display === 'none', `⑩ 再次点击后收起（display=${closed.display}）`);
  ok(closed.open === false, `⑩ 钩子 open 状态同步为 false（实际 ${closed.open}）`);
  ok(closed.expanded === 'false', `⑩ aria-expanded 回到 false（实际 ${closed.expanded}）`);

  // ⑪ 无页面异常
  ok(pageErrors.length === 0, `⑪ 无 PAGEERROR（${pageErrors.slice(0, 3).join(' | ')}）`);

  if (SHOT) {
    // 截图时把面板打开，便于人眼复核
    await page.evaluate(() => window.__SELECTION__.openPanel());
    await page.waitForTimeout(300);
    await page.screenshot({ path: SHOT });
    console.log(`截图:${SHOT}`);
  }

  console.log(`\n=== 探针结果:通过 ${pass} · 失败 ${fails.length} ===`);
  if (fails.length) {
    console.log('失败项:');
    for (const f of fails) console.log('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('选型对比已在真机产品里接通:面板可开可关、显示真实厂商数据、来源口径已披露 ✓');
  }
} finally {
  await browser.close();
}
