// ⑨-4 顶部条所有权 · 真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 守卫 `scripts/test-keyhintbar-ownership.mjs` 在 node 里用最小 DOM 垫片断言四条交叉时序;
// 本探针在**浏览器主世界**用**产品同一入口**(__SCREENMARK__.hide/restore + __PANELMANAGER__
// .setContext/clearContext,不合成 DOM 写操作)重放同样四条时序,判据取 **computed style**
// (CSS 生效后的真实显示态),而不是内联值 —— 这正是缺陷当年藏身之处。
//
// M5 判据:
//   ① 序 A 纯帧→设备→退纯帧→清设备:第 ③ 步仍隐藏(旧实现会露出)、第 ④ 步恢复(旧实现永久消失);
//   ② 序 B 设备→纯帧→清设备→退纯帧:第 ③ 步纯净帧内仍隐藏(旧实现《顶栏重叠》)、第 ④ 步恢复;
//   ③ 序 C 纯帧内下钻、序 D 先清后进纯帧:同样逐步正确;
//   ④ 全程"上下文条与提示条不同时可见";且上下文让位**从不写内联 display**
//      (内联 display 的唯一所有者 = 纯净帧,基线快照在收尾时逐字复原);
//   ⑤ 健康:控制台 PAGEERROR = 0。
// 用法:node scripts/probe-keyhintbar-ownership.mjs <url> [screenshotPath]
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-keyhintbar-ownership.mjs <url> [screenshotPath]'); process.exit(1); }

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
const pageErrors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message)));

  const snap = () => page.evaluate(() => {
    const hint = document.getElementById('keyhintbar');
    const bar = document.getElementById('contextbar');
    const cs = hint ? getComputedStyle(hint) : null;
    return {
      hasHint: !!hint,
      hintDisplay: cs ? cs.display : '(no-hint)',
      hintVisible: cs ? cs.display !== 'none' && cs.visibility !== 'hidden' : false,
      hintInline: hint ? hint.style.display : '(no-hint)',
      hintCls: hint ? hint.classList.contains('ctx-hide') : null,
      hintLegacyDataset: hint ? (hint.dataset.ctxHidden || '') : '',
      barDisplay: bar ? getComputedStyle(bar).display : '(no-bar)',
      barVisible: !!bar && getComputedStyle(bar).display !== 'none',
      ctxSource: (window.__PANELMANAGER__ && window.__PANELMANAGER__.snapshot().activeContextSource) || null,
    };
  });
  const pure = (on) => page.evaluate((v) => (v ? window.__SCREENMARK__.hide() : window.__SCREENMARK__.restore()), on);
  const ctxOn = () => page.evaluate(() => window.__PANELMANAGER__.setContext({ type: 'device', id: 'dev-probe', name: '探针设备', keep: ['kpipanel'], source: 'device' }));
  const ctxOff = () => page.evaluate(() => window.__PANELMANAGER__.clearContext('device'));
  const settle = () => page.waitForTimeout(260); // 让 transition/animation 落定后再量计算样式

  // 每条时序独立加载:交叉时序若共用一个会话,前一序的残留态会给后一序"打掩护"
  //   (实测:旧构建上 B3 因 A4 已把内联 display 留成 none 而假通过)。判据强度优先于省时。
  const fresh = async () => {
    await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !document.querySelector('#boot') && window.__PANELMANAGER__ && window.__SCREENMARK__,
      null, { timeout: 120000 });
    // 首访引导浮层会拦截点击,但它不影响本探针(纯 API 驱动);仍点掉以取到干净截图
    await page.evaluate(() => { const g = document.getElementById('guidedone'); if (g) g.click(); });
    await settle();
    return snap();
  };

  const s0 = await fresh();
  ok(s0.hasHint, '#keyhintbar 已装配');
  ok(s0.hintVisible === true && s0.hintCls === false, `① 基线提示条可见且无让位类(display=${s0.hintDisplay} / ctx-hide=${s0.hintCls})`);
  ok(s0.hintInline === '', `① 基线内联 display 为空(唯一所有者是纯净帧,实 "${s0.hintInline}")`);
  const inlineBase = s0.hintInline;

  // 序 A:纯帧 → 设备 → 退纯帧 → 清设备
  await pure(true); await settle();
  const a1 = await snap();
  ok(a1.hintVisible === false, `A1 纯净帧内提示条隐藏(display=${a1.hintDisplay})`);
  await ctxOn(); await settle();
  const a2 = await snap();
  ok(a2.hintVisible === false && a2.hintCls === true, `A2 纯净帧内选设备:仍隐藏且带让位类(${a2.hintDisplay} / ctx-hide=${a2.hintCls})`);
  ok(a2.hintInline === 'none', `A2b 纯净帧的内联 display 仍由 screen-mark 持有(实 "${a2.hintInline}")`);
  ok(!(a2.barVisible && a2.hintVisible), 'A2c 上下文条与提示条不同时可见');
  await pure(false); await settle();
  const a3 = await snap();
  ok(a3.hintVisible === false, `A3 退纯净帧(仍在设备上下文)提示条仍隐藏 —— 旧实现此处会露出(display=${a3.hintDisplay})`);
  await ctxOff(); await settle();
  const a4 = await snap();
  ok(a4.hintVisible === true && a4.hintCls === false, `A4 清设备后提示条恢复 —— 旧实现此处永久消失(display=${a4.hintDisplay})`);
  ok(a4.barVisible === false, 'A4b 清设备后上下文条隐藏');

  // 序 B:设备 → 纯帧 → 清设备 → 退纯帧(独立新会话)
  const sb0 = await fresh();
  ok(sb0.hintVisible === true && sb0.hintInline === inlineBase, 'B0 新会话基线复位(提示条可见、内联 display 空)');
  await ctxOn(); await settle();
  const b1 = await snap();
  ok(b1.hintVisible === false && b1.hintCls === true, `B1 选设备后按类让位(display=${b1.hintDisplay})`);
  ok(b1.hintInline === inlineBase, `B1b 让位不写内联 display(实 "${b1.hintInline}")`);
  await pure(true); await settle();
  const b2 = await snap();
  ok(b2.hintVisible === false, 'B2 纯净帧内仍隐藏');
  await ctxOff(); await settle();
  const b3 = await snap();
  ok(b3.hintVisible === false, `B3 纯净帧内清设备仍隐藏 —— 旧实现此处会露出(顶栏重叠,display=${b3.hintDisplay})`);
  await pure(false); await settle();
  const b4 = await snap();
  ok(b4.hintVisible === true, `B4 退纯净帧后提示条恢复(display=${b4.hintDisplay})`);

  // 序 C:纯帧内下钻(经真实下钻入口设 drilldown 来源)→ 退纯帧 → 清来源(独立新会话)
  await fresh();
  await pure(true); await settle();
  await page.evaluate(() => window.__PANELMANAGER__.setContext({ type: 'line', id: 'line-probe', name: '探针产线', keep: ['kpipanel'], source: 'drilldown' }));
  await settle();
  const c1 = await snap();
  ok(c1.hintVisible === false, 'C1 纯帧内下钻仍隐藏');
  await pure(false); await settle();
  const c2 = await snap();
  ok(c2.hintVisible === false, `C2 退纯帧后仍隐藏(仍有 drilldown 上下文,display=${c2.hintDisplay})`);
  await page.evaluate(() => window.__PANELMANAGER__.clearContext('drilldown')); await settle();
  const c3 = await snap();
  ok(c3.hintVisible === true && c3.barVisible === false, 'C3 清来源后恢复可见且上下文条隐藏');

  // 序 D:先清后进纯帧 —— 收尾一致性(内联 display 与基线逐字相同;独立新会话)
  await fresh();
  await ctxOn(); await settle();
  await ctxOff(); await settle();
  await pure(true); await settle();
  await pure(false); await settle();
  const d1 = await snap();
  ok(d1.hintInline === inlineBase, `D1 内联 display 与基线逐字相同("${inlineBase}" → "${d1.hintInline}")`);
  ok(d1.hintCls === false && d1.hintVisible === true, `D2 无残留让位类且提示条可见(ctx-hide=${d1.hintCls} / display=${d1.hintDisplay})`);
  ok(d1.hintLegacyDataset === '', `D3 不再出现 data-ctxHidden 遗留标记("${d1.hintLegacyDataset}")`);
  ok(d1.ctxSource === null, 'D4 上下文栈已归零');

  if (SHOT) {
    await page.screenshot({ path: SHOT });
    ok(true, `截图落盘 ${SHOT}`);
  }
  ok(pageErrors.length === 0, `控制台 PAGEERROR = 0(${pageErrors.slice(0, 2).join(' | ') || '无'})`);
} finally {
  await browser.close();
}

console.log(`\n结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { console.log('失败项:'); for (const f of fails) console.log('  ✗ ' + f); }
process.exit(fails.length ? 1 : 0);
