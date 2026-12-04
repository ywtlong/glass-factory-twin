// ⑨-3 面板上下文分层过滤 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 守卫 scripts/test-panel-context.mjs 在 node 里断言纯函数语义 + 接线 + 剥离后逐字节;
// 本探针从**浏览器主世界**用**真实鼠标**走一遍「下钻 → 回退 → 回钻」,证明面板上下文真的分层:
//   ① 基线:无上下文(.ctx-dim=0 / #contextbar 隐藏 / #keyhintbar 计算样式与让位类快照);
//   ② 下钻 L2:来源 drilldown、keep 与 focusOf().panels 逐项相等、.ctx-dim 数 = 可见面板数 − keep
//      (DOM 独立口径,不用 snapshot 自证)、#contextbar 文案含层级名、#keyhintbar 让位隐藏;
//   ③ 下钻 L3:keep 换成设备层面板集合、淡化数按新 keep 重算、文案切到设备名;
//   ④ **点空白(真实鼠标)不得误清导航上下文** —— 这是单槽时代的核心缺陷(selectDevice(null)
//      会调 setContext(null) 全清,面包屑停在 L3 而面板回全局);
//   ⑤ 设备上下文叠加:走产品同一入口 selectDevice(鼠标拾取的最终落点,不新造路径) → 栈深 2、
//      生效层 device;再点空白 → 只弹 device、回退 drilldown(谁写谁清);
//   ⑥ 回钻根层:上下文归零、#keyhintbar 计算样式可见 + 让位类已摘 + 内联 display 与①逐字相同;
//   ⑦ 反向自证:clearContext('drilldown') 必须真的清掉导航来源(判据不是恒真);
//   ⑧ 健康:帧异常 0 / PAGEERROR 0 / 截图落盘(带"截图确有上下文条"前置判据)。
// 用法:node scripts/probe-panel-context.mjs <url> [screenshotPath]
// 退出码即权威。
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-panel-context.mjs <url> [screenshotPath]'); process.exit(1); }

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

// 一次性取全上下文快照(DOM 口径与引擎口径并列,便于"独立 oracle"比对)
const ctxState = (page) => page.evaluate(() => {
  const pm = window.__PANELMANAGER__.snapshot();
  const cards = [...document.querySelectorAll('.panel-card')];
  const visible = cards.filter((el) => !el.classList.contains('panel-hidden')
    && !el.classList.contains('role-hide')
    && getComputedStyle(el).display !== 'none');
  const dim = cards.filter((el) => el.classList.contains('ctx-dim'));
  const keep = (pm.context && pm.context.keep) || [];
  const keepVisible = visible.filter((el) => keep.includes(el.dataset.panelId)).length;
  const bar = document.getElementById('contextbar');
  const hint = document.getElementById('keyhintbar');
  return {
    sources: pm.contextSources,
    depth: pm.contextSources.length,
    activeSource: pm.activeContextSource,
    type: pm.context ? pm.context.type : null,
    id: pm.context ? pm.context.id : null,
    name: pm.context ? pm.context.name : null,
    keep,
    // 独立 oracle:可见面板数 − keep 中确实可见的面板数 = 期望淡化数
    domVisible: visible.length,
    domDim: dim.length,
    expectDim: visible.length - keepVisible,
    keepVisible,
    barShown: !!bar && getComputedStyle(bar).display !== 'none',
    barName: bar ? ((bar.querySelector('.ctx-name') || {}).textContent || '') : '',
    // ⑨-4(2026-12-04)换据:让位不再写内联 display ⇒ 判据改**计算样式 + 所有权类**,
    //   内联 display 只作为「纯净帧恢复后逐字复原」的对照量(它现在的唯一所有者是 screen-mark)。
    hintInline: hint ? hint.style.display : '(no-hint)',
    hintHiddenByCss: hint ? getComputedStyle(hint).display === 'none' : null,
    hintCtxClass: hint ? hint.classList.contains('ctx-hide') : null,
    hintCtxHidden: hint ? hint.dataset.ctxHidden || '' : '',
    breadcrumb: window.__DRILLDOWN__.state.breadcrumb,
    focusPanels: (window.__DRILLDOWN__.state.focus && window.__DRILLDOWN__.state.focus.panels) || [],
  };
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
    window.__DRILLDOWN__ && window.__PANELMANAGER__ && window.__VIEWPRESETS__, null, { timeout: 90000 });
  await page.waitForTimeout(3500);

  // 关首访欢迎浮层(inset:0 会拦截点击) + 停镜头系统(否则相机每帧覆写,截图必假)
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });
  await page.waitForTimeout(300);

  const clickSel = async (sel) => {
    const box = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await page.mouse.click(box.x, box.y);
    await page.waitForTimeout(500);
    return true;
  };

  // ① 基线
  const s0 = await ctxState(page);
  ok(s0.depth === 0 && s0.domDim === 0, `① 基线无上下文(栈深 ${s0.depth} / .ctx-dim ${s0.domDim})`);
  ok(s0.barShown === false, '① 基线上下文条隐藏');
  ok(s0.hintHiddenByCss === false && s0.hintCtxClass === false && s0.hintCtxHidden === '',
    `① 基线下提示条可见且无让位类(computed hidden=${s0.hintHiddenByCss} / ctx-hide=${s0.hintCtxClass} / 遗留内联标记="${s0.hintCtxHidden}")`);

  // ② L2 产线层
  const c1 = await clickSel('#drilldownbar .ddb-cand');
  ok(c1, '② 真实鼠标点到第一个下钻候选(L2 产线)');
  const s1 = await ctxState(page);
  ok(s1.breadcrumb.length === 2, `② 面包屑到 L2(长度 ${s1.breadcrumb.length})`);
  ok(s1.sources.join(',') === 'drilldown' && s1.activeSource === 'drilldown',
    `② 来源必须为 drilldown(实际 ${s1.sources.join(',') || '空'} / 生效 ${s1.activeSource})`);
  ok(s1.type === 'line', `② 上下文层级必须为 line(实际 ${s1.type})`);
  ok(s1.keep.join(',') === s1.focusPanels.join(','),
    `② keep 与 focusOf().panels 逐项相等(keep=${s1.keep.join(',')} / focus=${s1.focusPanels.join(',')})`);
  ok(s1.domDim === s1.expectDim && s1.domDim > 0,
    `② 淡化数 = 可见面板数 − keep(${s1.domVisible} − ${s1.keepVisible} = ${s1.expectDim} / 实测 ${s1.domDim})`);
  ok(s1.barShown && s1.barName.includes('产线'), `② 上下文条显示且含层级名(实际「${s1.barName}」)`);
  ok(s1.hintHiddenByCss === true && s1.hintCtxClass === true && s1.hintInline === (s0.hintInline || ''),
    `② 提示条按类让位隐藏且**不写内联**(computed hidden=${s1.hintHiddenByCss} / ctx-hide=${s1.hintCtxClass} / inline="${s1.hintInline}")`);

  // ③ L3 设备层
  const c2 = await clickSel('#drilldownbar .ddb-cand');
  ok(c2, '③ 真实鼠标点到第二个下钻候选(L3 设备)');
  const s2 = await ctxState(page);
  ok(s2.breadcrumb.length === 3, `③ 面包屑到 L3(长度 ${s2.breadcrumb.length})`);
  ok(s2.type === 'device', `③ 上下文层级必须切到 device(实际 ${s2.type})`);
  ok(s2.keep.join(',') !== s1.keep.join(',') || s2.id !== s1.id,
    `③ keep 必须随层级更新(L2=${s1.keep.join(',')} → L3=${s2.keep.join(',')})`);
  ok(s2.domDim === s2.expectDim, `③ 淡化数随新 keep 重算(${s2.expectDim} / 实测 ${s2.domDim})`);
  ok(s2.barShown && s2.barName.includes('设备'), `③ 上下文条文案切到设备层(实际「${s2.barName}」)`);
  ok(s2.depth === 1, `③ 连续下钻必须是同源覆盖而非叠加(栈深 ${s2.depth})`);

  // ④ 点空白:不得误清导航上下文(单槽时代的核心缺陷)
  const blank = await page.evaluate(() => {
    // 选一个确定不属于任何面板/面包屑/上下文条的视口点(场景中下部)
    const pts = [[720, 470], [760, 500], [680, 440]];
    for (const [x, y] of pts) {
      const el = document.elementFromPoint(x, y);
      if (el && (el.tagName === 'CANVAS' || el.id === 'scene' || el.classList.contains('scene'))) return { x, y };
    }
    return null;
  });
  ok(!!blank, `④ 找到场景空白点(${blank ? `${blank.x},${blank.y}` : '未找到'})`);
  if (blank) {
    await page.mouse.click(blank.x, blank.y);
    await page.waitForTimeout(600);
  }
  const s3 = await ctxState(page);
  ok(s3.depth === 1 && s3.activeSource === 'drilldown',
    `④ 点空白后导航上下文必须保留(栈深 ${s3.depth} / 生效 ${s3.activeSource})`);
  ok(s3.type === 'device' && s3.id === s2.id, `④ 点空白后层级与节点不得漂移(${s3.type}/${s3.id})`);
  ok(s3.domDim === s2.domDim, `④ 点空白后淡化集合不得变化(${s2.domDim} → ${s3.domDim})`);

  // ⑤ 设备上下文叠加(同一产品入口 selectDevice = 鼠标拾取的最终落点)
  //    设备键取上一步下钻的飞行解析结果(⑨-2 已证它确实是 DEVICEFOCUS.devices 的键),
  //    避免在探针里另造第二份设备清单。
  const devKey = await page.evaluate(() => {
    const fl = window.__DRILLDOWN__.state.flight;
    return (fl && fl.channel === 'device' && fl.id) || 'cutting';
  });
  const sel = await page.evaluate((k) => {
    try { window.__DEVICE_SELECT__(k); return true; } catch (_) { return false; }
  }, devKey);
  ok(sel === true, `⑤ 设备选中入口可调用(设备键 ${devKey})`);
  await page.waitForTimeout(500);
  const s4 = await ctxState(page);
  ok(s4.depth === 2 && s4.sources.join(',') === 'drilldown,device',
    `⑤ 设备上下文叠加为第二层且顺序低→高(实际 ${s4.sources.join(',') || '空'})`);
  ok(s4.activeSource === 'device' && s4.keep.join(',') === 'devicepanel',
    `⑤ 生效层必须是 device(keep=${s4.keep.join(',')})`);
  ok(s4.domDim === s4.expectDim, `⑤ 叠加后淡化数按设备 keep 重算(${s4.expectDim} / 实测 ${s4.domDim})`);

  // ⑤' 再点空白 → 只弹 device,回退 drilldown(谁写谁清)
  const blank2 = await page.evaluate(() => {
    const pts = [[720, 470], [760, 500], [680, 440]];
    for (const [x, y] of pts) {
      const el = document.elementFromPoint(x, y);
      if (el && (el.tagName === 'CANVAS' || el.id === 'scene' || el.classList.contains('scene'))) return { x, y };
    }
    return null;
  });
  if (blank2) { await page.mouse.click(blank2.x, blank2.y); await page.waitForTimeout(600); }
  const s5 = await ctxState(page);
  ok(s5.depth === 1 && s5.activeSource === 'drilldown',
    `⑤ 取消选中只清 device 层,回退 drilldown(栈深 ${s5.depth} / 生效 ${s5.activeSource})`);
  ok(s5.type === s3.type && s5.id === s3.id, `⑤ 回退后仍是原下钻节点(${s5.type}/${s5.id})`);

  // ⑦ 反向自证:按来源清除必须真的清掉导航来源
  await page.evaluate(() => window.__PANELMANAGER__.clearContext('drilldown'));
  await page.waitForTimeout(300);
  const s6 = await ctxState(page);
  ok(s6.depth === 0 && s6.domDim === 0, `⑦ 反向自证:清 drilldown 来源后必须归零(栈深 ${s6.depth} / .ctx-dim ${s6.domDim})`);
  ok(s6.barShown === false, '⑦ 反向自证:清来源后上下文条必须隐藏');
  ok(s6.hintHiddenByCss === false && s6.hintCtxClass === false && s6.hintInline === s0.hintInline,
    `⑦ 清来源后提示条恢复可见、类已摘除、内联 display 逐字不变("${s0.hintInline}" → "${s6.hintInline}")`);

  // ⑥ 回钻根层:上下文归零 + 提示条逐字复原
  await clickSel('#drilldownbar .ddb-cand'); // 重新下钻一层,验证回根时自动归零
  const c3 = await clickSel('#drilldownbar .ddb-crumb');
  ok(c3, '⑥ 真实鼠标点首个面包屑(回钻根层)');
  const s7 = await ctxState(page);
  ok(s7.breadcrumb.length === 1, `⑥ 回到根层(长度 ${s7.breadcrumb.length})`);
  ok(s7.depth === 0 && s7.domDim === 0, `⑥ 根层必须无上下文(栈深 ${s7.depth} / .ctx-dim ${s7.domDim})`);
  ok(s7.barShown === false, '⑥ 根层上下文条隐藏');
  ok(s7.hintInline === s0.hintInline && s7.hintCtxClass === false && s7.hintHiddenByCss === false && s7.hintCtxHidden === '',
    `⑥ 提示条计算样式/类/内联三口径均回基线("${s0.hintInline}" → "${s7.hintInline}",ctx-hide=${s7.hintCtxClass},可见=${!s7.hintHiddenByCss})`);

  // ⑧ 健康 + 截图(停在 L2,画面里必须真的有上下文条)
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
  ok(frameErrors === 0, `⑧ 帧异常 ${frameErrors} = 0`);
  ok(pageErrors.length === 0, `⑧ PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? `:${pageErrors[0].slice(0, 120)}` : ''}`);

  if (SHOT) {
    await clickSel('#drilldownbar .ddb-cand'); // 下钻到 L2 让上下文条可见
    const shotPre = await page.evaluate(() => {
      const bar = document.getElementById('contextbar');
      if (!bar) return { ok: false };
      const r = bar.getBoundingClientRect();
      return {
        ok: getComputedStyle(bar).display !== 'none' && r.width > 80 && r.height > 10 && r.top >= 0 && r.bottom <= innerHeight,
        dim: document.querySelectorAll('.ctx-dim').length,
        text: (bar.querySelector('.ctx-name') || {}).textContent || '',
      };
    });
    ok(shotPre.ok && shotPre.dim > 0, `⑧ 截图前置:上下文条可见且在视口内(淡化 ${shotPre.dim} 个 / 文案「${shotPre.text}」)`);
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 80000, `⑧ 截图落盘 ${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} B > 80KB`);
  }

  console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
  if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); process.exitCode = 1; }
} catch (e) {
  console.log(`\n探针异常：${e && e.message ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
