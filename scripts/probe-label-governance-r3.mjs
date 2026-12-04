// ⑥-3 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在产品模块内自证 + 文本接线;本探针从**浏览器主世界**独立取证
//   §3.4 样式维度「高级灰底 + 异常色描边」在真机 bundle 上确已生效。
//   取证分两层:① 调试钩子规格快照 / 台账统计(取自事实源,非探针自造);
//   ② 直接读回 Sprite 的 CanvasTexture 源画布像素(异源、独立于任何 JS 变量),
//   验证底色与四态描边确被绘制,且 normal / alarm 描边在像素层可区分。
// 用法:node scripts/probe-label-governance-r3.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-label-governance-r3.mjs <url> [screenshotPath]'); process.exit(1); }

// 独立字面量(探针不 import 产品事实源,避免同源自证)
const EXPECT = {
  bg: [28, 34, 42],
  normal: [138, 149, 163],
  info: [55, 138, 221],
  warn: [186, 117, 23],
  alarm: [226, 75, 74],
};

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
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(15000); // 等 boot 完成 + 0.25s 治理节流生效

  console.log('① 规格快照:四态色值 / 默认态 / 描边宽 / 开关由事实源真实暴露');
  const spec = await page.evaluate(() => (window.__LABELGOV__ ? window.__LABELGOV__.toneSpec : null));
  ok(!!spec, '① __LABELGOV__.toneSpec 钩子存在(线上新包特征)');
  if (spec) {
    eq(spec.enabled, true, '① 样式治理启用');
    eq(spec.defaultTone, 'normal', '① 默认态 = normal');
    eq(spec.strokeWidthPx, 2, '① 统一描边宽 = 2px');
    ok(!!spec.tones && Object.keys(spec.tones).length === 4, '① 四态词表键数 = 4');
    eq(spec.tones.normal.bg, 'rgba(28,34,42,0.92)', '① 高级灰底逐字一致');
    eq(spec.tones.normal.stroke, '#8a95a3', '① normal 描边逐字一致');
    eq(spec.tones.info.stroke, '#378ADD', '① info 描边逐字一致');
    eq(spec.tones.warn.stroke, '#BA7517', '① warn 描边逐字一致');
    eq(spec.tones.alarm.stroke, '#E24B4A', '① alarm 描边逐字一致');
    eq(spec.tones.normal.text, '#f2f5f8', '① 高对比文字逐字一致');
    ok(new Set(Object.values(spec.tones).map((r) => r.bg)).size === 1, '① 四态底色统一');
    ok(new Set(Object.values(spec.tones).map((r) => r.stroke)).size === 4, '① 四态描边互异');
  }

  console.log('② 台账统计:四态均有真实牌,消防/燃气消费点非悬空登记');
  const stats = await page.evaluate(() => (window.__LABELGOV__ && window.__LABELGOV__.toneStats
    ? window.__LABELGOV__.toneStats() : null));
  ok(!!stats, '② __LABELGOV__.toneStats 钩子存在');
  if (stats) {
    eq(stats.enabled, true, '② 台账统计启用态');
    ok(stats.total > 0, `② 台账非空(实际 ${stats.total})`);
    ok(stats.normal >= 1, `② normal 有真实牌(实际 ${stats.normal})`);
    ok(stats.warn >= 1, `② warn 有真实牌:燃气消费点(实际 ${stats.warn})`);
    ok(stats.alarm >= 1, `② alarm 有真实牌:消防消费点(实际 ${stats.alarm})`);
    eq(stats.normal + stats.info + stats.warn + stats.alarm, stats.total, '② 四态计数闭合等于台账总数');
  }

  console.log('③ 场景内治理面 Sprite 元数据:逐牌携带 tone');
  const meta = await page.evaluate(() => {
    const scene = window.__SCENE__;
    if (!scene || typeof scene.traverse !== 'function') return null;
    const out = [];
    scene.traverse((o) => {
      if (o && o.__labelGov) out.push({ tone: o.__labelGov.tone, h: o.material?.map?.image?.height || 0 });
    });
    return out;
  });
  ok(Array.isArray(meta) && meta.length > 0, '③ 场景内可检出 __labelGov 治理面 Sprite');
  if (Array.isArray(meta) && meta.length) {
    const tones = new Set(meta.map((m) => m.tone));
    ok(tones.has('normal') && tones.has('warn') && tones.has('alarm'),
      `③ 场景内 tone 分布含 normal/warn/alarm(实际 ${[...tones].join(',')})`);
    ok(meta.every((m) => m.h === 24), '③ 治理面 Sprite 画布高仍为 24px(⑥-2 窄条未被破坏)');
  }

  console.log('④ 异源像素取证:直接读回 CanvasTexture 源画布,验证底/描边确被绘制');
  const px = await page.evaluate(() => {
    const scene = window.__SCENE__;
    if (!scene || typeof scene.traverse !== 'function') return null;
    const out = {};
    scene.traverse((o) => {
      if (!o || !o.__labelGov) return;
      const tone = o.__labelGov.tone;
      if (out[tone]) return; // 每态取一牌即可
      const cv = o.material?.map?.image;
      if (!cv || !cv.getContext || !cv.width) return;
      const ctx = cv.getContext('2d');
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const at = (x, y) => {
        const i = (y * cv.width + x) * 4;
        return [d[i], d[i + 1], d[i + 2], d[i + 3]];
      };
      const mid = Math.floor(cv.width / 2), hgt = cv.height;
      out[tone] = {
        w: cv.width, h: hgt,
        stroke: at(mid, 3),            // 顶边中点:圆角矩形描边
        bg: at(8, Math.floor(hgt / 2)), // 左内点:圆角矩形填充底
      };
    });
    return out;
  });
  ok(!!px && Object.keys(px).length >= 3, `④ 至少三类 tone 的源画布可像素读取(实际 ${px ? Object.keys(px).join(',') : 'null'})`);
  if (px) {
    const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
    for (const [tone, row] of Object.entries(px)) {
      if (!EXPECT[tone]) continue;
      ok(dist(row.stroke, EXPECT[tone]) < 70,
        `④ ${tone} 顶边描边像素接近 ${EXPECT[tone].join(',')}(实际 ${row.stroke.join(',')},容差 70)`);
      ok(dist(row.bg, EXPECT.bg) < 70,
        `④ ${tone} 内部底色像素接近高级灰(实际 ${row.bg.join(',')},容差 70)`);
      ok(row.bg[3] > 180, `④ ${tone} 底色非透明(alpha 实际 ${row.bg[3]})`);
      ok(row.h === 24, `④ ${tone} 源画布高 = 24px(实际 ${row.h})`);
    }
    if (px.normal && px.alarm) {
      ok(dist(px.normal.stroke, px.alarm.stroke) > 60,
        `④ normal 与 alarm 描边在像素层可区分(实际距离 ${dist(px.normal.stroke, px.alarm.stroke).toFixed(1)})`);
      ok(dist(px.normal.bg, px.alarm.bg) < 20,
        `④ normal 与 alarm 底色在像素层统一(实际距离 ${dist(px.normal.bg, px.alarm.bg).toFixed(1)})`);
    }
  }

  console.log('⑤ 运行时健康:帧异常 0 / 无 PAGEERROR / 治理与全隐链路未回退');
  const errs = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
  eq(errs, 0, '⑤ 主循环帧异常 0');
  eq(pageErrors.length, 0, `⑤ 无 PAGEERROR(实际 ${pageErrors.length}: ${pageErrors.slice(0, 2).join(' | ')})`);
  const gov = await page.evaluate(() => (window.__LABELGOV__ ? window.__LABELGOV__.stats() : null));
  ok(!!gov && gov.applied === true && gov.visible <= 6,
    `⑤ ⑥-2 数量治理仍生效(applied / 可见 ${gov ? gov.visible : 'n/a'})`);
  const before = await page.evaluate(() => window.__LABELGOV__.snapshot());
  eq(before.hidden, 0, '⑤ 初始非隐藏态');
  await page.keyboard.press('u');
  await page.waitForTimeout(400);
  eq((await page.evaluate(() => window.__LABELGOV__.snapshot())).hidden, 1, '⑤ 按 U 全隐链路未回退');
  await page.keyboard.press('u');
  await page.waitForTimeout(400);
  eq((await page.evaluate(() => window.__LABELGOV__.snapshot())).hidden, 0, '⑤ 再按 U 恢复链路未回退');

  if (SHOT) {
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
      console.log(`⑥ 引导层处理:点击 ${closed.hits} 处 / 隐藏 ${closed.hidden} 个浮层`);
    } catch (e) { console.log(`⑥ 引导层处理跳过(${e.message.slice(0, 60)})`); }
    await page.screenshot({ path: SHOT });
    console.log(`⑥ 截图已保存: ${SHOT}`);
  }
} finally { await browser.close(); }

console.log(`\n探针结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
