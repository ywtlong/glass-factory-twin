// P1 ⑦ 后续观察项 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node 内做文本/行为级自证;本探针从**浏览器主世界**取计算样式,
//   证明四张 L1 卡的偏差文本真正不再被 text-overflow:ellipsis 截断:
//   ① 计算样式 textOverflow=clip / whiteSpace=normal / overflow=visible;
//   ② scrollWidth <= clientWidth(无横向溢出),dev 占整卡宽度;
//   ③ 旧形态同构对照节点确实溢出(缺陷可复现,非「本来就不截断」);
//   ④ 紧凑文案语义关键词完整、完整三元组写入 dev.title;
//   ⑤ 无帧异常 / PAGEERROR,截图落盘。
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫 / 上一轮探针。
// ⓪ 反证按纪律构造「合法基准被接受 + 单字段变异被拒」,防恒真反证。
// 用法:node scripts/probe-kpi-deviation-view.mjs <url> [screenshotPath]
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
if (!URL_ARG) { console.log('用法: node scripts/probe-kpi-deviation-view.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(三方不同源) ----------
const EXPECT = Object.freeze({
  mark: 'KPIDEV0950',
  keys: ['out', 'q', 'e', 'o'],
  view: 'stack',
  textOverflow: 'clip',
  whiteSpace: 'normal',
  overflow: 'visible',
  flexDirection: 'column',
  keywords: { out: '目标', q: '目标', e: '基准', o: '目标' },
  referenceKeyword: '负载增量',
  minClientWidth: 40,
  widthRatio: 0.85,
});

// 共用判据:真实计算样式 / 伪造结果注入同一函数,防「恒真」假通过
const devCheck = (d, exp) => !!d && d.exists === true &&
  typeof d.text === 'string' && d.text.length > 0 &&
  d.text.includes(exp.keywords[d.k]) &&
  (d.k !== 'e' || d.text.includes(exp.referenceKeyword)) &&
  !d.text.includes('…') && !d.text.includes('·') &&
  d.scrollWidth <= d.clientWidth + 1 &&
  d.clientWidth >= exp.minClientWidth &&
  d.widthRatio >= exp.widthRatio &&
  d.textOverflow === exp.textOverflow &&
  d.whiteSpace === exp.whiteSpace &&
  d.overflow === exp.overflow &&
  d.flexDirection === exp.flexDirection &&
  d.view === exp.view &&
  typeof d.title === 'string' && d.title.includes('当前') &&
  typeof d.tone === 'string' && d.tone.length > 0;

// ⓪ 合法基准先被接受(否则下面所有「被拒」都是恒真反证)
const BASE = {
  k: 'out', exists: true, text: '目标150 偏+12', title: '产量 当前 162件/h / 目标 150件/h / 偏差 +12件/h(above)',
  scrollWidth: 120, clientWidth: 120, widthRatio: 1,
  textOverflow: 'clip', whiteSpace: 'normal', overflow: 'visible', flexDirection: 'column',
  view: 'stack', tone: 'good',
};
ok(devCheck(BASE, EXPECT), '⓪ 合法基准被同一 devCheck 接受(反证不恒真)');
ok(!devCheck(null, EXPECT), '⓪ 恒空结果被拒');
ok(!devCheck({ ...BASE, exists: false }, EXPECT), '⓪ 单字段变异:节点不存在被拒');
ok(!devCheck({ ...BASE, text: '' }, EXPECT), '⓪ 单字段变异:文本清空被拒');
ok(!devCheck({ ...BASE, text: '目标 …' }, EXPECT), '⓪ 单字段变异:省略号截断被拒');
ok(!devCheck({ ...BASE, text: '目标 150 · 偏 +12' }, EXPECT), '⓪ 单字段变异:旧分隔符被拒');
ok(!devCheck({ ...BASE, scrollWidth: BASE.clientWidth + 30 }, EXPECT), '⓪ 单字段变异:横向溢出被拒');
ok(!devCheck({ ...BASE, textOverflow: 'ellipsis' }, EXPECT), '⓪ 单字段变异:恢复 ellipsis 被拒');
ok(!devCheck({ ...BASE, whiteSpace: 'nowrap' }, EXPECT), '⓪ 单字段变异:恢复 nowrap 被拒');
ok(!devCheck({ ...BASE, overflow: 'hidden' }, EXPECT), '⓪ 单字段变异:恢复 hidden 被拒');
ok(!devCheck({ ...BASE, flexDirection: 'row' }, EXPECT), '⓪ 单字段变异:恢复单行 flex 被拒');
ok(!devCheck({ ...BASE, view: 'inline' }, EXPECT), '⓪ 单字段变异:布局标识改写被拒');
ok(!devCheck({ ...BASE, title: '' }, EXPECT), '⓪ 单字段变异:完整三元组 title 丢失被拒');
ok(!devCheck({ ...BASE, widthRatio: 0.4 }, EXPECT), '⓪ 单字段变异:dev 未占整卡宽度被拒');
ok(!devCheck({ ...BASE, k: 'e', text: '基准88 增+232' }, EXPECT), '⓪ 单字段变异:基准卡丢「负载增量」被拒');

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

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // #boot 由 main.js 以 700 ms 延时移除;KPI 趋势行由 0.25s 节流写入
  await page.waitForFunction(() => !document.querySelector('#boot') &&
    window.__SCENE__ && typeof window.__SCENE__ === 'object' &&
    document.querySelector('#kpipanel [data-k="out"] .kpi-dev') &&
    document.querySelector('#kpipanel [data-k="out"] .kpi-dev').textContent.length > 0,
  { timeout: 90000 });
  // U-11 既有交互:右侧栏可能收边,先悬停展开再取计算样式
  await page.mouse.move(1350, 120);
  await page.waitForTimeout(600);

  const R = await page.evaluate((exp) => {
    const cards = exp.keys.map((k) => {
      const card = document.querySelector(`#kpipanel [data-k="${k}"]`);
      const dev = card && card.querySelector('.kpi-dev');
      const trend = card && card.querySelector('.kpi-trend');
      const spark = card && card.querySelector('.kpi-spark');
      const cs = dev ? getComputedStyle(dev) : null;
      return {
        k, exists: !!dev,
        text: dev ? dev.textContent : '',
        title: dev ? dev.title : '',
        view: dev ? (dev.dataset.view || '') : '',
        tone: dev ? (dev.dataset.tone || '') : '',
        scrollWidth: dev ? dev.scrollWidth : -1,
        clientWidth: dev ? dev.clientWidth : -1,
        widthRatio: (dev && card) ? dev.clientWidth / Math.max(1, card.clientWidth - 20) : 0,
        textOverflow: cs ? cs.textOverflow : '',
        whiteSpace: cs ? cs.whiteSpace : '',
        overflow: cs ? cs.overflow : '',
        flexDirection: trend ? getComputedStyle(trend).flexDirection : '',
        cardTitle: card ? card.title : '',
        sparkWidth: spark ? Math.round(spark.getBoundingClientRect().width) : -1,
      };
    });
    // 旧形态同构对照:单行 flex + 52px spark + nowrap/ellipsis,量真实溢出
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;left:-9999px;top:0;';
    wrap.innerHTML = '<div style="display:flex;align-items:center;gap:4px;width:120px;">' +
      '<span style="flex:0 0 52px;width:52px;height:14px;"></span>' +
      '<span id="__probe_old_dev__" style="font:9px/1.3 monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">目标 150 · 偏 +12</span></div>';
    document.body.appendChild(wrap);
    const old = document.getElementById('__probe_old_dev__');
    const oldStyle = {
      scrollWidth: old.scrollWidth, clientWidth: old.clientWidth,
      textOverflow: getComputedStyle(old).textOverflow,
    };
    wrap.remove();
    return {
      cards, oldStyle,
      frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
      bootGone: !document.querySelector('#boot'),
      canvasCount: document.querySelectorAll('canvas').length,
      hasTrendHook: !!window.__KPITREND__,
      styleText: (() => { const s = [...document.querySelectorAll('style')].map((n) => n.textContent || '').join('\n'); return s.includes('flex-direction:column') && s.includes('text-overflow:clip'); })(),
    };
  }, EXPECT);

  eq(R.bootGone, true, '① #boot 已移除(非平台错误页)');
  ok(R.canvasCount >= 1, '① WebGL canvas 存在');
  eq(R.cards.length, 4, '① 四张 L1 卡全部取到偏差节点');
  eq(R.frameErrors, 0, '① 帧异常计数为 0');
  eq(pageErrors.length, 0, `① 无 PAGEERROR(实得 ${pageErrors.slice(0, 2).join(' | ')})`);
  eq(R.hasTrendHook, true, '① __KPITREND__ 运行期钩子存在(趋势仍真实采样)');
  eq(R.styleText, true, '① 页面样式表含两行堆叠与 clip 覆盖规则');
  // ② 旧形态同构对照:缺陷必须可复现,否则「改进」无对象
  ok(R.oldStyle.scrollWidth > R.oldStyle.clientWidth + 5,
    `② 旧形态同构节点确实横向溢出(scroll ${R.oldStyle.scrollWidth} > client ${R.oldStyle.clientWidth})`);
  eq(R.oldStyle.textOverflow, 'ellipsis', '② 旧形态同构节点确为 ellipsis 截断');
  // ③ 四卡逐项经同一 devCheck 判定
  for (const d of R.cards) {
    ok(devCheck(d, EXPECT), `③ ${d.k} 卡偏差文本计算样式/宽度/文案完整(scroll ${d.scrollWidth} / client ${d.clientWidth} / ${d.text})`);
    ok(d.sparkWidth > 0, `③ ${d.k} 卡 sparkline 仍渲染(未被布局改动破坏)`);
    eq(d.cardTitle, d.title, `③ ${d.k} 卡 card.title 与 dev.title 同源`);
  }

  if (SHOT) {
    // U-11 既有收边态:#rightrail.collapsed 把 #kpipanel 移出视口右侧并隐藏子元素,
    // 默认机位裁剪拍不到 KPI 卡。取证只临时切到**产品自带的合法展开态 pinned**,
    // 不伪造 DOM、不改产品代码;截图后立即完整还原 className / cssText。
    // 09:50 轮实测归因:右栏有 .22s transform transition,headless 下该过渡动画
    // currentTime 恒 0 且不推进,其计算值会覆盖内联 !important 与 pinned 规则,
    // 使面板仍停在 x=1420;故取证期间须临时禁用 transition。
    // 该收边态属 U-11 既有交互,不在本轮改动范围,须在简报如实登记。
    // P2-4 加固:取证前先冻结右栏基态(className / cssText / 面板 cssText / 计算 transform / 动画数);
    // 旧版还原动作只剩「截图已落盘」一条断言,还原逻辑被改坏不会被 40/0 检出。
    const baseline = await page.evaluate(() => {
      const rail = document.querySelector('#rightrail');
      const el = document.querySelector('#kpipanel');
      return {
        cls: rail.className,
        css: rail.style.cssText,
        elCss: el.style.cssText,
        transform: getComputedStyle(rail).transform,
        anims: rail.getAnimations().length,
      };
    });
    await page.evaluate(() => {
      const rail = document.querySelector('#rightrail');
      const el = document.querySelector('#kpipanel');
      rail.dataset.probeRestore = JSON.stringify({ cls: rail.className, css: rail.style.cssText });
      el.dataset.probeRestore = el.style.cssText;
      rail.style.setProperty('transition', 'none', 'important');
      rail.classList.remove('collapsed');
      rail.classList.add('pinned');
      void rail.offsetWidth;
    });
    await page.waitForTimeout(500);
    const box = await page.evaluate(() => {
      const el = document.querySelector('#kpipanel');
      const rail = document.querySelector('#rightrail');
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        visible: getComputedStyle(el).visibility === 'visible',
        inView: r.x >= 0 && r.x + r.width <= window.innerWidth + 1,
        railAnims: rail.getAnimations().length,
        railTransform: getComputedStyle(rail).transform,
      };
    });
    ok(box.visible && box.inView, '④ 取证时 KPI 面板确实可见且位于视口内(临时展开态)');
    eq(box.railAnims, 0, '④ 取证时右栏无未推进过渡动画(transition 已禁用)');
    ok(box.railTransform === 'none' || box.railTransform === 'matrix(1, 0, 0, 1, 0, 0)',
      `④ 右栏 transform 已归零(实得 ${box.railTransform})`);
    const clip = {
      x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8),
      width: Math.min(1440 - Math.max(0, box.x - 8), box.w + 16),
      // 取整块面板高度,让四张 L1 卡的偏差文本(含基准卡「负载增量」)同框可仲裁
      height: Math.min(810 - Math.max(0, box.y - 8), Math.min(box.h + 16, 620)),
    };
    await page.screenshot({ path: SHOT, clip });
    await page.evaluate(() => {
      const rail = document.querySelector('#rightrail');
      const el = document.querySelector('#kpipanel');
      const saved = JSON.parse(rail.dataset.probeRestore || '{}');
      rail.className = saved.cls || '';
      rail.style.cssText = saved.css || '';
      el.style.cssText = el.dataset.probeRestore || '';
      delete rail.dataset.probeRestore;
      delete el.dataset.probeRestore;
    });
    // P2-5 加固:headless 下 .22s transform transition 的 currentTime 恒 0 不推进,
    // 还原瞬间计算值会短暂停在展开态(matrix 0)而非改前 matrix 280。先等过渡自然落定(最长 5s),
    // 仍不落定则「临时禁用过渡 → 强制重排 → 撤销内联」兜底,确保校验的是稳定终态。
    let forcedSettle = false;
    let settled = await page.waitForFunction((tf) => {
      const rail = document.querySelector('#rightrail');
      return rail.getAnimations().length === 0 && getComputedStyle(rail).transform === tf;
    }, baseline.transform, { timeout: 5000 }).then(() => true).catch(() => false);
    if (!settled) {
      await page.evaluate(() => {
        const rail = document.querySelector('#rightrail');
        rail.style.setProperty('transition', 'none', 'important');
        void rail.offsetWidth;
        rail.style.removeProperty('transition');
        void rail.offsetWidth;
      });
      await page.waitForTimeout(150);
      settled = await page.evaluate((tf) => {
        const rail = document.querySelector('#rightrail');
        return rail.getAnimations().length === 0 && getComputedStyle(rail).transform === tf;
      }, baseline.transform);
      forcedSettle = true;
    }
    const restored = await page.evaluate(() => {
      const rail = document.querySelector('#rightrail');
      const el = document.querySelector('#kpipanel');
      return {
        cls: rail.className,
        css: rail.style.cssText,
        elCss: el.style.cssText,
        transform: getComputedStyle(rail).transform,
        anims: rail.getAnimations().length,
        hasTemp: Object.prototype.hasOwnProperty.call(rail.dataset, 'probeRestore') ||
          Object.prototype.hasOwnProperty.call(el.dataset, 'probeRestore'),
      };
    });
    eq(restored.cls, baseline.cls, '④ 还原后右栏 className 与取证前逐字一致(还原自证)');
    eq(restored.css, baseline.css, '④ 还原后右栏 cssText 与取证前逐字一致(还原自证)');
    eq(restored.elCss, baseline.elCss, '④ 还原后 KPI 面板 cssText 与取证前逐字一致(还原自证)');
    eq(restored.hasTemp, false, '④ 临时取证标记 data 属性已全部清除');
    ok(settled, `④ 还原后过渡已落定(自然落定=${!forcedSettle} / 兜底强制=${forcedSettle})`);
    eq(restored.transform, baseline.transform,
      `④ 还原后右栏 computed transform 与取证前一致(实得 ${restored.transform})`);
    eq(restored.anims, 0, '④ 还原后右栏无残留过渡动画');
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 10000, '④ KPI 区域截图落盘且非空白');
  }
} finally {
  await browser.close();
}

console.log(`探针结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log('OK');
