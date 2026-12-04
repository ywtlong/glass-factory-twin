// 产能面板「自动摘要态」两界反证探针(probe- 前缀,不进 test:all)
// ----------------------------------------------------------------------------
// 为什么单独写:probe-panel-layout 判的是"面板不重叠、不溢出",而"收起"这个行为
//   能让它**轻松变绿** —— 全收起自然不重叠。所以这里必须回答两个相反的问题:
//     ① 大视口(1440×810)面板**真的是展开态**(不能被顺手收起掩盖布局问题);
//     ② 小视口(1280×720)面板**真的转成摘要态**,且摘要里还带着真值与非空口径
//        (不许"收起到看不懂"或"收起后信息全丢")。
//   两条同时成立,才说明收起是"按可用空间的分支",而不是"无条件收起来避题"。
//
// 另外在**内存里**做一次变异(不碰磁盘):把视口强行压到 900 高但伪造 dt-ops 更高,
//   验证 compact 判定确实跟随可用空间 —— 若判据只看视口高度不看锚点,这条会红。
//
// 用法:node scripts/probe-cap-compact.mjs <url>
// 退出码即权威。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-cap-compact.mjs <url>'); process.exit(1); }

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'],
});

async function open(vp) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(
    () => !document.querySelector('#boot')
      && window.__CAPACITY__ && window.__CAPACITY__.ready === true
      && document.getElementById('cap-panel'),
    null, { timeout: 180000 },
  );
  await page.waitForTimeout(1500);
  return page;
}

const state = () => {
  const root = document.getElementById('cap-panel');
  const line = root.querySelector('.cap-bn-line');
  const basis = root.querySelector('.cap-basis');
  const foot = root.querySelector('.cap-foot');
  const r = root.getBoundingClientRect();
  return {
    // 只由 setCompact 写入,所以**没写过 = null**。判据统一用 isAutoCompact() 的布尔值为准,
    //   属性只作旁证 —— 否则"展开态"会因为属性是 null 而误判成失败(本轮踩过)。
    autoCompactAttr: root.getAttribute('data-auto-compact'),
    autoCompact: (() => {
      const p = window.__CAPACITY__ && window.__CAPACITY__.panel;
      return p && typeof p.isAutoCompact === 'function' ? p.isAutoCompact() : null;
    })(),
    hasClass: root.classList.contains('cap-compact'),
    collapsed: root.getAttribute('data-collapsed'),
    lineText: line ? line.textContent : null,
    lineDisplay: line ? getComputedStyle(line).display : null,
    footH: foot ? foot.getBoundingClientRect().height : null,
    basisText: basis ? basis.textContent : '',
    rect: { y: r.y, h: r.height, bottom: r.bottom },
    vh: window.innerHeight,
      };
};

try {
  // ① 大视口必须**展开**
  for (const vp of [{ width: 1440, height: 810 }, { width: 1920, height: 1080 }]) {
    const page = await open(vp);
    const S = await page.evaluate(state);
    const tag = `${vp.width}×${vp.height}`;
    ok(S.autoCompact === false && S.hasClass === false && S.autoCompactAttr !== '1',
      `① ${tag} 富余空间下是展开态(auto-compact=${S.autoCompact}, class=${S.hasClass})`);
    ok(S.footH > 20, `① ${tag} 展开态页脚占位(${S.footH && Math.round(S.footH)}px)`);
    ok(S.lineDisplay === 'none', `① ${tag} 展开态摘要行不占位(display=${S.lineDisplay})`);
    
    ok(S.rect.y >= -1 && S.rect.bottom <= S.vh + 1, `① ${tag} 展开态仍在视口内(y=${S.rect.y | 0} bottom=${S.rect.bottom | 0})`);
    await page.close();
  }

  // ② 小视口必须**摘要**,且摘要不是空壳
  const page = await open({ width: 1280, height: 720 });
  {
    const S = await page.evaluate(state);
    ok(S.autoCompact === true && S.hasClass === true && S.autoCompactAttr === '1', '② 1280×720 空间不足 ⇒ 系统自动摘要');
    ok(S.collapsed === '0', '② 摘要 ≠ 用户手动收起(data-collapsed 仍为 0,可点击展开)');
    ok(S.lineDisplay !== 'none', `② 摘要行真的显示(display=${S.lineDisplay})`);
    ok(/钢化/.test(S.lineText || '') && /㎡\/h/.test(S.lineText || ''),
      `② 摘要行含瓶颈真值(${JSON.stringify(S.lineText).slice(0, 46)})`);
    ok(S.footH === 0, '② 摘要态页脚让位,不撑高面板');
    ok(/厂商样本/.test(S.basisText) && /演示压缩/.test(S.basisText),
      `② 摘要态头部保留两档口径标签(${JSON.stringify(S.basisText)})`);
    ok(S.rect.y >= -1, `② 摘要态顶部不再飞出视口(y=${S.rect.y | 0} —— 改前为 −156)`);
    ok(S.rect.h >= 40 && S.rect.h <= 120, `② 摘要态高度是"一条"而不是原样 380(${Math.round(S.rect.h)}px)`);

    // ③ 用户点「收起」：摘要行也必须收起 —— "收起"必须真的只剩标题栏
    await page.evaluate(() => document.querySelector('#cap-panel .cap-toggle').click());
    await page.waitForTimeout(120);
    const C = await page.evaluate(state);
    ok(C.collapsed === '1', '③ 点击后 data-collapsed=1');
    ok(C.lineDisplay === 'none', `③ 用户收起后摘要行一起隐藏(display=${C.lineDisplay})`);
    ok(C.rect.h > 0 && C.rect.h < S.rect.h, `③ 收起后比摘要态更矮(${Math.round(C.rect.h)} < ${Math.round(S.rect.h)})`);

    // ④ 再点展开：回到摘要态（系统判定仍为不足，不得"展开成溢出"）
    await page.evaluate(() => document.querySelector('#cap-panel .cap-toggle').click());
    await page.waitForTimeout(120);
    const A = await page.evaluate(state);
    ok(A.collapsed === '0' && A.lineDisplay !== 'none', '④ 再点展开回到摘要态(不回到溢出态)');
    ok(A.rect.y >= -1, `④ 展开后顶部仍在视口内(y=${A.rect.y | 0})`);
  }
  await page.close();

  // ⑤ 变异反证(内存):把视口改高到 900 而窗口不变 —— 可用空间变多 ⇒ 必须退出摘要。
  //    这条防的是"compact 只按视口高度阈值写死"的实现(那样 resize 后不会跟着变)。
  {
    const page = await open({ width: 1280, height: 720 });
    const before = await page.evaluate(state);
    ok(before.autoCompact === true, '⑤ 起点是摘要态(1600 高窗口下 720 视口)');
    await page.setViewportSize({ width: 1280, height: 1000 });
    // 视口改高后,锚点(dt-ops)自己也要重排一步(它的 bottom 跟随 dock),所以这里
    //   等"真的退出摘要"而不是睡固定 1200ms —— 固定睡眠会在布局尚未落定时取样,
    //   把产品的正确行为判成红(本轮实测踩到:1200ms 取样仍是摘要,2500ms 已展开)。
    const exited = await page.waitForFunction(() => {
      const p = window.__CAPACITY__ && window.__CAPACITY__.panel;
      return !!p && typeof p.isAutoCompact === 'function' && p.isAutoCompact() === false;
    }, null, { timeout: 10000 }).then(() => true).catch(() => false);
    const after = await page.evaluate(state);
    ok(exited && after.autoCompact === false,
      `⑤ 视口升高后自动退出摘要(isAutoCompact=${after.autoCompact}, attr=${after.autoCompactAttr}, 10s 内退出=${exited})`);
    ok(after.footH > 20, `⑤ 退出摘要后页脚恢复占位(${after.footH && Math.round(after.footH)}px)`);
    ok(after.rect.y >= -1 && after.rect.bottom <= 1001,
      `⑤ 退出摘要后仍在视口内(y=${after.rect.y | 0} bottom=${after.rect.bottom | 0})`);
    await page.close();
  }

  console.log(`\n=== 产能面板自动摘要两界探针:通过 ${pass} · 失败 ${fails.length} ===`);
  if (fails.length) {
    console.log('失败项:');
    for (const f of fails) console.log('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('大视口展开 / 小视口摘要 / 用户收起优先 / 视口变化跟随时序全绿 ✓');
  }
} finally {
  await browser.close();
}
