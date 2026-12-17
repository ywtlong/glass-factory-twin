// ⑦-1 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node / DOM 垫片内自证 + 文本接线;本探针从**浏览器主世界**独立取证
//   §3.1 L1 四卡「sparkline + 目标偏差」真的渲染出来、运行时真在采集历史、
//   且既有 7 卡主值与第二行过程型卡未被污染。
// 用法:node scripts/probe-kpi-trend.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-kpi-trend.mjs <url> [screenshotPath]'); process.exit(1); }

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
const KEYS = ['out', 'q', 'e', 'o'];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(15000); // 等 boot 完成 + 多次 0.25s 节流刷新

  console.log('① 运行时钩子:主循环真的在采集 KPI 历史');
  const stats = await page.evaluate(() => (typeof window.__KPITREND__ === 'function' ? window.__KPITREND__() : null));
  ok(!!stats, '① __KPITREND__ 钩子存在(线上新包特征)');
  if (stats) {
    eq(JSON.stringify(stats.spec.keys), JSON.stringify(KEYS), '① 规格键序 = out/q/e/o');
    eq(stats.spec.spec.samples, 24, '① 采样窗口 = 24');
    eq(stats.spec.spec.refreshSec, 0.25, '① 刷新节拍 = 0.25s');
    for (const k of KEYS) ok(stats.counts[k] >= 1, `① ${k} 已有历史样本(实际 ${stats.counts[k]})`);
    for (const k of KEYS) ok(stats.counts[k] <= 24, `① ${k} 未超 24 点窗口(实际 ${stats.counts[k]})`);
    // M2 C-3 补位:source 经 kpiTrendSpecSnapshot → 钩子 → 探针被真实消费,非只写不读
    ok(stats.spec.metrics.out.source.includes('§6.5') && stats.spec.metrics.q.source.includes('§8.5'),
      '① source 出处经规格快照被产品侧真实消费(D-2 订正后章节)');
  }
  const stats2 = await page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 1800));
    return typeof window.__KPITREND__ === 'function' ? window.__KPITREND__() : null;
  });
  ok(!!stats2, '① 二次采样钩子仍可读');
  if (stats && stats2) {
    for (const k of KEYS) ok(stats2.counts[k] >= stats.counts[k], `① ${k} 样本数随时间不减(${stats.counts[k]} → ${stats2.counts[k]})`);
    ok(stats2.spec.spec.samples === stats.spec.spec.samples, '① 规格在两次采样间未被运行时改写');
    // M2 §5 未复核项 12 补位:窗口饱和(counts 恒 24)后仍须证明采集未停止
    ok(KEYS.some((k) => !Object.is(stats.last[k], stats2.last[k]))
      || KEYS.some((k) => stats2.counts[k] > stats.counts[k]),
      '① 饱和后仍持续采集(last 或 counts 随时间变化,非只靠 counts 单调不减)');
  }

  console.log('② L1 四卡 DOM:趋势元素 / 三元组 / 三态属性均已写入');
  const dom = await page.evaluate((keys) => {
    const out = {};
    for (const k of keys) {
      const card = document.querySelector(`#kpipanel .kpi-card[data-k="${k}"]`)
        || document.querySelector(`[data-k="${k}"]`);
      if (!card) { out[k] = null; continue; }
      const line = card.querySelector('.kpi-spark polyline');
      const dev = card.querySelector('.kpi-dev');
      const spark = card.querySelector('.kpi-spark');
      const cs = spark ? getComputedStyle(spark) : null;
      out[k] = {
        points: line ? (line.getAttribute('points') || '') : '',
        devText: dev ? dev.textContent : '',
        tone: dev ? dev.dataset.tone : '',
        target: card.dataset.target || '',
        status: card.dataset.status || '',
        samples: card.dataset.trendSamples || '',
        title: card.title || '',
        main: (card.querySelector('.kpi-main b') || {}).textContent || '',
        sparkW: cs ? cs.width : '',
        sparkH: cs ? cs.height : '',
        sparkDisplay: cs ? cs.display : '',
      };
    }
    out._wip = !!document.querySelector('[data-k="wip"] .kpi-spark');
    out._load = !!document.querySelector('[data-k="load"] .kpi-spark');
    out._buf = !!document.querySelector('[data-k="buf"] .kpi-spark');
    return out;
  }, KEYS);
  const TARGETS = { out: '150', q: '94', e: '88', o: '85' };
  for (const k of KEYS) {
    const d = dom[k];
    ok(!!d, `② ${k} 卡可检出`);
    if (!d) continue;
    ok(d.points.length > 0 && d.points.includes(','), `② ${k} 折线 points 为坐标串(实际 ${d.points.slice(0, 40)})`);
    // M2 D-3 收口:能耗卡改「基准/负载增量」中性口径,其余三卡保留「目标/偏差」三元组
    if (k === 'e') {
      ok(d.devText.includes('基准') && d.devText.includes('负载增量') && !d.devText.includes('偏 '),
        `② ${k} 中文基准文本已写(实际 ${d.devText})`);
      ok(d.title.includes('当前') && d.title.includes('负载增量') && !d.title.includes('偏差'),
        `② ${k} title 用基准口径(实际 ${d.title})`);
    } else {
      ok(d.devText.includes('目标') && d.devText.includes('偏'), `② ${k} 中文偏差文本已写(实际 ${d.devText})`);
      ok(d.title.includes('当前') && d.title.includes('目标') && d.title.includes('偏差'), `② ${k} title 含当前/目标/偏差三元组`);
    }
    ok(['above', 'within', 'below'].includes(d.status), `② ${k} data-status 三态之一(实际 ${d.status})`);
    ok(['ok', 'warn', 'good', 'info'].includes(d.tone), `② ${k} data-tone 合法(实际 ${d.tone})`);
    if (k === 'e') ok(d.tone === 'info', `② ${k} 能耗恒中性不上告警(实际 ${d.tone})`);
    eq(d.target, TARGETS[k], `② ${k} 目标值写进 data-target`);
    ok(Number(d.samples) >= 1, `② ${k} 样本数写入 DOM(实际 ${d.samples})`);
    ok(d.main.length > 0, `② ${k} 既有主值仍在(实际 ${d.main})`);
    ok(parseFloat(d.sparkW) > 0 && parseFloat(d.sparkH) > 0, `② ${k} sparkline 计算样式尺寸 >0(${d.sparkW}×${d.sparkH})`);
    ok(d.sparkDisplay !== 'none', `② ${k} sparkline 未被隐藏`);
  }
  ok(dom._wip === false && dom._load === false && dom._buf === false, '② 第二行三张过程型卡无趋势行(§16.5 边界)');

  console.log('③ 运行时健康与画面');
  const health = await page.evaluate(() => ({
    frameErrors: Array.isArray(window.__FRAME_ERRORS__) ? window.__FRAME_ERRORS__.length : 0,
    bootGone: !document.getElementById('boot'),
    canvas: !!document.querySelector('canvas'),
    scene: typeof window.__SCENE__ === 'object',
  }));
  eq(health.frameErrors, 0, '③ 主循环帧异常计数 = 0');
  ok(health.bootGone, '③ boot 遮罩已移除');
  ok(health.canvas, '③ canvas 已渲染');
  ok(health.scene, '③ __SCENE__ 场景对象存在');
  eq(pageErrors.length, 0, `③ 无 PAGEERROR(实际 ${pageErrors.length}: ${pageErrors.slice(0, 2).join(' | ')})`);

  if (SHOT) {
    // 引导模态会遮住右上角 KPI 驾驶舱,截图前先关闭(判据均已在遮挡态下读取完毕)。
    // 复用 probe-label-governance-r2 同款写法:按文案点击 + 隐藏残留定位浮层,仅用于取证。
    try {
      const closed = await page.evaluate(() => {
        const hits = [...document.querySelectorAll('button, a, div, span')]
          .filter((e) => (e.textContent || '').trim() === '开始体验');
        hits.forEach((e) => e.click());
        let hidden = 0;
        for (const e of document.querySelectorAll('body > div')) {
          if ((e.textContent || '').includes('开始体验')
            && getComputedStyle(e).position !== 'static' && getComputedStyle(e).display !== 'none') {
            e.style.display = 'none'; hidden += 1;
          }
        }
        return { hits: hits.length, hidden };
      });
      await page.waitForTimeout(800);
      console.log(`④ 引导层处理:点击 ${closed.hits} 处 / 隐藏 ${closed.hidden} 个浮层`);
    } catch (e) { console.log(`④ 引导层处理跳过(${e.message.slice(0, 60)})`); }
    await page.screenshot({ path: SHOT, fullPage: false });
    console.log(`④ 截图留证 ${SHOT}`);
  }
  console.log(`=== 探针结果:通过 ${pass} / 失败 ${fails.length} ===`);
  if (fails.length) { for (const f of fails) console.log('  失败: ' + f); process.exitCode = 1; }
} finally {
  await browser.close();
}
