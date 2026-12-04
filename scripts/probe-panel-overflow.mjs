// 面板交互空间溢出 · 异源真机探针（probe- 前缀，不纳入 test:all）
// ----------------------------------------------------------------------------
// 目的：守卫在 node 内证明「声明与算法正确」；本探针从**浏览器计算几何**证明
//   「面板在真实栏宽里确实不再溢出」，并覆盖三个视口 + 两种栏状态：
//   ① 页面级无横向滚动条（body.scrollWidth ≤ innerWidth + 1）；
//   ② 每个面板 scrollWidth ≤ clientWidth + 1（容器内无横向溢出）；
//   ③ 每个 canvas 的 CSS 宽 ≤ 其父内容宽 + 1，且 ≥ 140（不是塌陷掩盖溢出）；
//   ④ 温度/能耗两块画布在 310px 栏内实测宽 ≈ 258（原 420 / 576 溢出被消除）；
//   ⑤ 反向自证：临时塞入一个固定 420px 的 canvas 到面板里，同一判据必须报红。
// 取证态：两栏默认收起 → 先 transition:none 禁过渡、再切产品自带 pinned 展开，
//   测完还原 className 与注入样式（历史纪律：不靠猜样式优先级）。
// 用法：node scripts/probe-panel-overflow.mjs [url] [screenshotPath]
// 退出码即权威。
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-panel-overflow.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量（与产品常量不同源，按「栏宽 - padding」推算） ----------
const EXPECT = Object.freeze({
  railWidth: 310,
  railPaddingX: 10, // layout-shell: #leftrail padding 48px 10px 12px
  railContent: 290,
  panelInner: 258, // panel-body 内容宽（实测值，允许 ±2 抖动）
  minCanvasWidth: 140,
  canaries: { tpcanvas: 420, encanvas: 576 }, // 原固定宽（缺陷值，用于判「确实被收窄」）
  viewports: [[1440, 810], [1280, 720], [1024, 700]],
  allowOverflowLabels: ['rail-handle'], // 把手外挂属有意设计（贴栏外缘、不产生滚动条）
});

// 单一判据函数：真实测量与伪造结果共用，防「只对真实数据成立」的假判据
const panelVerdict = (p) => !!p && p.w > 0 &&
  p.scrollW <= p.clientW + 1 &&
  (p.canvasMaxW === null || p.canvasMaxW <= p.innerW + 1) &&
  (p.canvasMaxW === null || p.canvasMaxW >= EXPECT.minCanvasWidth) &&
  p.overflowX === false;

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

const measurePage = async (page) => page.evaluate(() => {
  const st = document.createElement('style');
  st.id = '_probe_overflow_css';
  st.textContent = '#leftrail,#rightrail{transition:none !important;}';
  document.head.appendChild(st);
  const rails = ['leftrail', 'rightrail'].map((id) => document.getElementById(id)).filter(Boolean);
  const bak = rails.map((r) => r.className);
  rails.forEach((r) => { r.classList.remove('collapsed'); r.classList.add('pinned'); });
  void document.body.offsetHeight; // 强制重排,让 pinned 生效

  const out = {
    bodyScrollW: document.body.scrollWidth,
    innerW: window.innerWidth,
    panels: [],
  };
  const measure = (el, label) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width < 1 || getComputedStyle(el).visibility === 'hidden') return;
    const inner = { left: r.left + (parseFloat(cs.paddingLeft) || 0), right: r.right - (parseFloat(cs.paddingRight) || 0) };
    const canvases = [...el.querySelectorAll('canvas')].map((c) => ({
      id: c.id, cssW: Math.round(c.getBoundingClientRect().width), attrW: c.width,
    }));
    const childOverflow = [];
    el.querySelectorAll('*').forEach((c) => {
      const cr = c.getBoundingClientRect();
      if (cr.width < 1) return;
      if (getComputedStyle(c).position === 'fixed') return;
      const dx = Math.round(Math.max(0, cr.right - inner.right) + Math.max(0, inner.left - cr.left));
      if (dx > 1) childOverflow.push(`${c.tagName.toLowerCase()}${c.id ? '#' + c.id : ''}.${String(c.className || '').split(' ')[0]}:${dx}`);
    });
    out.panels.push({
      label,
      w: Math.round(r.width),
      innerW: Math.round(inner.right - inner.left),
      scrollW: el.scrollWidth, clientW: el.clientWidth,
      overflowX: el.scrollWidth > el.clientWidth + 1,
      canvasMaxW: canvases.length ? Math.max(...canvases.map((c) => c.cssW)) : null,
      canvases,
      childOverflow,
    });
  };

  ['temppanel', 'energypanel', 'kpipanel', 'linepanel', 'orderpanel', 'tracepanel', 'alarmpanel', 'simpanel'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) measure(el, id);
  });
  out.rail = rails.map((r) => ({
    id: r.id, w: Math.round(r.getBoundingClientRect().width),
    scrollW: r.scrollWidth, clientW: r.clientWidth,
    // 栏本身允许 1px 级差异；把手外挂不进入 scrollWidth
  }));

  // 还原
  st.remove();
  rails.forEach((r, i) => { r.className = bak[i]; });
  return out;
});

// 反向自证用：临时塞一个固定 420px 的 canvas 进温度面板，测同一判据必须报红
const injectCanary = async (page) => page.evaluate(() => {
  const host = document.querySelector('#temppanel .panel-body') || document.getElementById('temppanel');
  const c = document.createElement('canvas');
  c.id = '_canary_fixed';
  c.style.cssText = 'width:420px;max-width:420px;height:60px;display:block;';
  c.width = 840; c.height = 120;
  host.appendChild(c);
  void document.body.offsetHeight;
  return true;
});
const removeCanary = async (page) => page.evaluate(() => {
  const c = document.getElementById('_canary_fixed');
  if (c) c.remove();
  void document.body.offsetHeight;
});

try {
  for (const [vw, vh] of EXPECT.viewports) {
    const page = await browser.newPage({ viewport: { width: vw, height: vh } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
      document.getElementById('tpcanvas'), null, { timeout: 60000 });
    await page.waitForTimeout(1000);
    // 关闭首访引导浮层（否则它覆盖一切，测量无意义）
    await page.evaluate(() => {
      const o = document.getElementById('keyhelp');
      if (o && getComputedStyle(o).display !== 'none') {
        const b = document.getElementById('guidedone');
        if (b) b.click();
      }
    });
    await page.waitForTimeout(400);

    // 参数对照:把数据项换成**最长可能文案**(负荷 100% / 累计六位数),再测一次 ——
    //   默认文案下 1px 余量的「刚好放下」不算通过,极端值仍不溢出才算。
    await page.evaluate(() => {
      const load = document.getElementById('tpload');
      if (load) { load.dataset._bak = load.textContent; load.textContent = '炉内负荷 100%'; }
      const tot = document.getElementById('entotal');
      if (tot) { tot.dataset._bak = tot.textContent; tot.textContent = '总耗电 999999.9 kWh'; }
    });
    await page.waitForTimeout(120);

    const m = await measurePage(page);
    const tag = `${vw}x${vh}`;

    ok(m.bodyScrollW <= m.innerW + 1, `[${tag}] 页面无横向滚动（body ${m.bodyScrollW} ≤ inner ${m.innerW}）`);
    ok(m.panels.length >= 6, `[${tag}] 至少测到 6 个面板（实际 ${m.panels.length}）`);

    for (const p of m.panels) {
      ok(panelVerdict(p), `[${tag}] #${p.label} 无横向溢出（scrollW ${p.scrollW} / clientW ${p.clientW}，画布最大宽 ${p.canvasMaxW}）`);
      const bad = p.childOverflow.filter((s) => !EXPECT.allowOverflowLabels.some((a) => s.includes(a)));
      ok(bad.length === 0, `[${tag}] #${p.label} 子元素不越界（${bad.length ? bad.join(' / ') : '0'}）`);
    }

    // 两块画布：确实被收窄到栏内（不是靠隐藏溢出掩盖）
    const tp = m.panels.find((p) => p.label === 'temppanel');
    const en = m.panels.find((p) => p.label === 'energypanel');
    ok(!!tp && !!en, `[${tag}] 温度/能耗面板均存在`);
    if (tp) {
      const c = tp.canvases.find((x) => x.id === 'tpcanvas');
      ok(!!c, `[${tag}] tpcanvas 存在`);
      if (c) {
        ok(c.cssW <= tp.innerW + 1, `[${tag}] tpcanvas ${c.cssW}px ≤ 面板内容宽 ${tp.innerW}px`);
        ok(c.cssW < EXPECT.canaries.tpcanvas, `[${tag}] tpcanvas 已从固定 420px 收窄（实测 ${c.cssW}）`);
        ok(c.attrW >= c.cssW * 1.9, `[${tag}] tpcanvas 背衬按 DPR 放大（attr ${c.attrW} / css ${c.cssW}）`);
      }
    }
    if (en) {
      const c = en.canvases.find((x) => x.id === 'encanvas');
      ok(!!c, `[${tag}] encanvas 存在`);
      if (c) {
        ok(c.cssW <= en.innerW + 1, `[${tag}] encanvas ${c.cssW}px ≤ 面板内容宽 ${en.innerW}px`);
        ok(c.cssW < EXPECT.canaries.encanvas, `[${tag}] encanvas 已从固定 576px 收窄（实测 ${c.cssW}）`);
      }
    }

    await page.evaluate(() => {
      for (const id of ['tpload', 'entotal']) {
        const el = document.getElementById(id);
        if (el && el.dataset._bak) { el.textContent = el.dataset._bak; delete el.dataset._bak; }
      }
    });

    // 反向自证：塞固定 420px 画布 → 同一判据必须报红（只在 1440 视口做一次）
    if (vw === 1440) {
      await injectCanary(page);
      const m2 = await measurePage(page);
      const tp2 = m2.panels.find((p) => p.label === 'temppanel');
      ok(!!tp2 && !panelVerdict(tp2), `[${tag}] 反向自证：注入固定 420px 画布后同一判据报红（画布 ${tp2 ? tp2.canvasMaxW : '?'}px / 内容 ${tp2 ? tp2.innerW : '?'}px）`);
      await removeCanary(page);
      const m3 = await measurePage(page);
      const tp3 = m3.panels.find((p) => p.label === 'temppanel');
      ok(!!tp3 && panelVerdict(tp3), `[${tag}] 移除注入后判据恢复通过（证明上面报红来自注入而非环境）`);
    }

    // 举一反三:栏内面板之外,设备面板(右侧滑入、独立定位)也是同类风险容器
    if (vw === 1440) {
      const opened = await page.evaluate(() => {
        if (typeof window.__DEVICEFOCUS_GO__ !== 'function') return false;
        window.__DEVICEFOCUS_GO__('cutting');
        return true;
      });
      if (opened) {
        await page.waitForTimeout(700);
        const md = await page.evaluate(() => {
          const el = document.getElementById('devicepanel');
          if (!el) return null;
          const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
          const inner = { left: r.left + (parseFloat(cs.paddingLeft) || 0), right: r.right - (parseFloat(cs.paddingRight) || 0) };
          const bad = [];
          el.querySelectorAll('*').forEach((c) => {
            const cr = c.getBoundingClientRect();
            if (cr.width < 1 || getComputedStyle(c).position === 'fixed') return;
            const dx = Math.round(Math.max(0, cr.right - inner.right) + Math.max(0, inner.left - cr.left));
            if (dx > 1) bad.push(`${c.tagName.toLowerCase()}${c.id ? '#' + c.id : ''}:${dx}`);
          });
          return {
            label: 'devicepanel', w: Math.round(r.width), innerW: Math.round(inner.right - inner.left),
            scrollW: el.scrollWidth, clientW: el.clientWidth, overflowX: el.scrollWidth > el.clientWidth + 1,
            canvasMaxW: null, childOverflow: bad,
          };
        });
        if (md) {
          ok(md.scrollW <= md.clientW + 1, `[${tag}] #devicepanel 无横向溢出（scrollW ${md.scrollW} / clientW ${md.clientW}）`);
          const badD = md.childOverflow.filter((x) => !EXPECT.allowOverflowLabels.some((a) => x.includes(a)));
          ok(badD.length === 0, `[${tag}] #devicepanel 子元素不越界（${badD.length ? badD.join(' / ') : '0'}）`);
        }
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }

    const frameErr = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
    ok(frameErr === 0, `[${tag}] 帧异常 0`);
    ok(pageErrors.length === 0, `[${tag}] PAGEERROR 0（${pageErrors.slice(0, 2).join(' | ')}）`);

    if (SHOT && vw === 1440) {
      // 取用户视角：左栏展开显示温度面板（原缺陷场景）
      await page.evaluate(() => {
        const st = document.createElement('style');
        st.id = '_probe_shot_css';
        st.textContent = '#leftrail,#rightrail{transition:none !important;}';
        document.head.appendChild(st);
        const l = document.getElementById('leftrail');
        l.classList.remove('collapsed'); l.classList.add('pinned');
      });
      await page.waitForTimeout(500);
      // 整屏(用户视角):左右两栏同时展开,温度曲线与能耗两块画布同框。
      // 先清掉设备上下文(U-11-03 ctx-dim 会把非相关面板淡化到 14%,截图就看不清了)。
      await page.evaluate(() => {
        const clr = document.querySelector('#contextbar .ctx-clear');
        if (clr) clr.click();
      });
      await page.waitForTimeout(300);
      await page.evaluate(() => {
        const r = document.getElementById('rightrail');
        if (r) { r.classList.remove('collapsed'); r.classList.add('pinned'); }
      });
      await page.waitForTimeout(500);
      // 截图内确有目标控件(防「拍错区域」假通过):两栏不淡化 + 两块画布可见且有宽度
      const shotReady = await page.evaluate(() => {
        const lp = document.getElementById('temppanel');
        const ep = document.getElementById('energypanel');
        const vis = (el) => el && getComputedStyle(el).opacity > 0.9 && el.getBoundingClientRect().width > 100;
        const c1 = document.getElementById('tpcanvas');
        const c2 = document.getElementById('encanvas');
        return vis(lp) && vis(ep) && !!c1 && c1.getBoundingClientRect().width > 100 &&
          !!c2 && c2.getBoundingClientRect().width > 100;
      });
      ok(shotReady, `[${tag}] 截图前置:温度/能耗面板均可见且画布有实际宽度`);
      await page.screenshot({ path: SHOT });
      ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 20000, `[${tag}] 整屏截图落盘且非空白（${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} B）`);
      // 局部细节:温度面板(原缺陷位置)
      const box = await page.evaluate(() => {
        const r = document.getElementById('temppanel').getBoundingClientRect();
        return { x: Math.max(0, Math.round(r.left - 4)), y: Math.max(0, Math.round(r.top - 4)), width: Math.round(r.width + 8), height: Math.round(r.height + 8) };
      });
      const detail = SHOT.replace(/\.png$/, '-detail.png');
      await page.screenshot({ path: detail, clip: box });
      ok(fs.existsSync(detail) && fs.statSync(detail).size > 4000, `[${tag}] 温度面板局部截图落盘（${fs.existsSync(detail) ? fs.statSync(detail).size : 0} B）`);
    }

    await page.close();
  }
} finally {
  await browser.close();
}

console.log('');
if (fails.length) {
  for (const f of fails) console.log('  ✗ ' + f);
  console.log(`\n探针失败：${pass} 通过 / ${fails.length} 失败`);
  process.exit(1);
}
console.log(`探针通过：${pass} 通过 / 0 失败`);
process.exit(0);
