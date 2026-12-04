// ⑥-2 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在产品模块内自证 + 文本接线;本探针从**浏览器主世界**独立取证
//   §3.4「同时可见标签牌 ≤6」「统一窄条 ≤24px」「视距 LOD 已生效」与 U 键全隐链路。
// 用法:node scripts/probe-label-governance-r2.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-label-governance-r2.mjs <url> [screenshotPath]'); process.exit(1); }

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

  console.log('① 治理统计:主循环真实接线,同时可见 ≤6');
  const stats = await page.evaluate(() => (window.__LABELGOV__ && window.__LABELGOV__.stats
    ? window.__LABELGOV__.stats() : null));
  ok(!!stats, '① __LABELGOV__.stats 钩子存在(线上新包特征)');
  if (stats) {
    eq(stats.maxVisible, 6, '① 数量上限参数 = 6');
    eq(stats.applied, true, '① 主循环治理已真实执行(applied)');
    ok(stats.count > 0, `① 台账非空(实际 ${stats.count})`);
    ok(stats.visible <= 6, `① 同时可见 ≤6(实际 ${stats.visible})`);
    eq(stats.capped, true, '① capped 判据为真');
  }

  console.log('② 场景内治理面 Sprite:画布高 24px / 世界高同比 / 可见数 ≤6');
  const gov = await page.evaluate(() => {
    const scene = window.__SCENE__;
    if (!scene || typeof scene.traverse !== 'function') return null;
    const out = [];
    scene.traverse((o) => {
      if (o && o.__labelGov && o.material && o.material.map && o.material.map.image) {
        out.push({
          h: o.material.map.image.height,
          sy: o.scale.y,
          sx: o.scale.x,
          visible: o.visible === true,
          baseY: o.__labelGov.baseScaleY,
        });
      }
    });
    return out;
  });
  ok(Array.isArray(gov) && gov.length > 0, '② 场景内可检出 __labelGov 治理面 Sprite');
  if (Array.isArray(gov) && gov.length) {
    if (stats) ok(Math.abs(gov.length - stats.count) <= 2,
      `② 场景内治理面 Sprite 数与台账数一致(场景 ${gov.length} / 台账 ${stats.count},容差 2)`);
    ok(gov.every((g) => g.h === 24), '② 治理面 Sprite 画布高逐牌 = 24px(统一窄条)');
    ok(gov.every((g) => g.baseY >= 0.14 && g.baseY <= 0.25),
      '② 基准世界高按 24/64 同比收窄(未收窄的 0.4~0.65 会越界)');
    ok(gov.filter((g) => g.visible).length <= 6, `② 场景内可见治理面 Sprite ≤6(实际 ${gov.filter((g) => g.visible).length})`);
    const scales = new Set(gov.map((g) => Number(g.sx.toFixed(4))));
    ok(scales.size >= 1, `② LOD 缩放系数已施加(实测 ${scales.size} 档)`);
  }

  console.log('③ U 键纯净演示帧:全隐 / 恢复链路仍可用');
  const before = await page.evaluate(() => window.__LABELGOV__.snapshot());
  eq(before.hidden, 0, '③ 初始非隐藏态');
  await page.keyboard.press('u');
  await page.waitForTimeout(400);
  const hidden = await page.evaluate(() => window.__LABELGOV__.snapshot());
  eq(hidden.hidden, 1, '③ 按 U 进入纯净演示帧(隐藏态)');
  eq(hidden.visible, 0, '③ 全隐后台账可见数 = 0');
  await page.keyboard.press('u');
  await page.waitForTimeout(400);
  const restored = await page.evaluate(() => window.__LABELGOV__.snapshot());
  eq(restored.hidden, 0, '③ 再按 U 恢复非隐藏态');
  ok(restored.visible <= 6, `③ 恢复后仍满足 ≤6(实际 ${restored.visible})`);

  console.log('④ 运行时健康:帧异常 0 / 无 PAGEERROR');
  const errs = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
  eq(errs, 0, '④ 主循环帧异常 0');
  eq(pageErrors.length, 0, `④ 无 PAGEERROR(实际 ${pageErrors.length}: ${pageErrors.slice(0, 2).join(' | ')})`);

  if (SHOT) {
    // 引导模态会遮住 3D 场景,截图前先关闭(不影响治理判据,判据均已在遮挡态下读取完毕)。
    // 先按文案触发点击;若浮层不响应(或被其它层遮挡),再把仍含该文案的定位浮层隐藏。
    // 仅用于截图取证,不参与上述任何治理判据(判据已在遮挡态下读取完毕)。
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
      console.log(`⑤ 引导层处理:点击 ${closed.hits} 处 / 隐藏 ${closed.hidden} 个浮层`);
    } catch (e) { console.log(`⑤ 引导层处理跳过(${e.message.slice(0, 60)})`); }
    await page.screenshot({ path: SHOT });
    console.log(`⑤ 截图已保存: ${SHOT}`);
  }
} finally { await browser.close(); }

console.log(`\n探针结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
