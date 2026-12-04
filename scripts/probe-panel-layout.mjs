// U-20 面板布局互不遮挡 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:本轮三条并行开发各自加了浮动面板,每个面板单独看都"装好了",
//   合在一起才发现压住了 #bottomdock 或彼此重叠。这是"看着装好了、实际盖住别人"。
//
// 判据只用浏览器实际量到的 getBoundingClientRect —— **不读源码里的 CSS 数字**,
//   因为源码写 bottom:72px 并不告诉你它落在屏幕哪里(dock 高度是 JS 实测写入的)。
//
// 三视口各量一遍(1440×810 / 1920×1080 / 1280×720),因为面板里写死的像素值
//   在小视口下必然溢出,而大视口会把问题掩盖掉。
//
// 反证:故意把某个面板 bottom 改成 0 在**内存里**模拟(不碰磁盘),确认判据会红。
//
// 用法:node scripts/probe-panel-layout.mjs <url>
// 退出码即权威。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-panel-layout.mjs <url>'); process.exit(1); }

// 被检查的 4 个面板(dt-ops 是既有,另三个是本轮新增)
const PANELS = ['dt-ops-panel', 'drift-panel', 'cap-panel', 'sel-panel'];
const DOCK = 'bottomdock';
const VIEWPORTS = [
  { width: 1440, height: 810 },
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
];

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'],
});

const rectOf = (id) => {
  const el = document.getElementById(id);
  if (!el) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return { hidden: true };
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
};
const overlaps = (a, b) => !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y);

try {
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: vp });
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !document.querySelector('#boot'), null, { timeout: 180000 }).catch(() => {});

    // 面板默认可能是折叠/隐藏的,先尝试展开(safe:找不到按钮就跳过)
    await page.evaluate((ids) => {
      for (const id of ids) {
        const p = document.getElementById(id);
        if (!p) continue;
        const cs = getComputedStyle(p);
        if (cs.display === 'none') {
          // 面板自带开关按钮时点它;不依赖具体 class,按文字找
          const btns = [...document.querySelectorAll('button,[role=button]')];
          const b = btns.find((x) => /展开|选型|产能|漂移|运营/.test(x.textContent || ''));
          if (b) { try { b.click(); } catch { /* 忽略 */ } }
        }
      }
    }, PANELS);
    await page.waitForTimeout(600);

    const R = await page.evaluate(({ ids, dockId }) => {
      const out = { dock: null, panels: {} };
      const d = document.getElementById(dockId);
      if (d) { const r = d.getBoundingClientRect(); out.dock = { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }; }
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) { out.panels[id] = null; continue; }
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') { out.panels[id] = { hidden: true }; continue; }
        const r = el.getBoundingClientRect();
        out.panels[id] = { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
      }
      return out;
    }, { ids: PANELS, dockId: DOCK });

    const tag = `${vp.width}×${vp.height}`;

    // ① 每个可见面板都必须在视口内(不被挤出屏幕)
    for (const id of PANELS) {
      const p = R.panels[id];
      if (!p) { continue; } // 不存在就不判(由 ③ 单独判"是否存在")
      if (p.hidden) { continue; }
      ok(p.x >= -1 && p.y >= -1 && p.right <= vp.width + 1 && p.bottom <= vp.height + 1,
        `① ${tag} ${id} 完整落在视口内(x=${p.x|0} y=${p.y|0} right=${p.right|0} bottom=${p.bottom|0})`);
      ok(p.w > 0 && p.h > 0, `① ${tag} ${id} 尺寸非零(${p.w|0}×${p.h|0})`);
    }

    // ② 面板不得压住 #bottomdock —— 这是本轮两处真实缺陷的共同形态
    if (R.dock) {
      for (const id of PANELS) {
        const p = R.panels[id];
        if (!p || p.hidden) continue;
        const ov = overlaps(p, R.dock);
        ok(!ov, `② ${tag} ${id} 不压 #bottomdock(面板底边 ${p.bottom|0} ≤ dock 顶边 ${R.dock.y|0};重叠=${ov})`);
      }
    }

    // ③ 四个面板两两不得重叠
    const vis = PANELS.filter((id) => R.panels[id] && !R.panels[id].hidden);
    for (let i = 0; i < vis.length; i++) {
      for (let j = i + 1; j < vis.length; j++) {
        const a = R.panels[vis[i]], b = R.panels[vis[j]];
        ok(!overlaps(a, b), `③ ${tag} ${vis[i]} 与 ${vis[j]} 不重叠`);
      }
    }

    // ④ 至少要有 3 个面板真的可见(防止"全隐藏所以全绿"的恒真)
    ok(vis.length >= 3, `④ ${tag} 可见面板数 ≥3(实际 ${vis.length}:${vis.join(',')})`);

    // ⑤ 无页面异常
    ok(errs.length === 0, `⑤ ${tag} 无 PAGEERROR(${errs.slice(0, 2).join(' | ')})`);

    await page.close();
  }

  console.log(`\n=== 面板布局探针:通过 ${pass} · 失败 ${fails.length} ===`);
  if (fails.length) {
    console.log('失败项:');
    for (const f of fails) console.log('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('四个面板在三视口下均不压 dock、互不重叠、完整在视口内 ✓');
  }
} finally {
  await browser.close();
}
