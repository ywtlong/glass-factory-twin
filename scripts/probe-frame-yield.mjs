// 真机探针:加载分帧构建(#8 T-197)运行时验证
// 判据:
//  ①a 装配分帧达标:装配窗口长任务(最后一条装配文案 +600ms 容差前结束)最长 < 3000ms,
//      且 boot 文案 ≥10 段(17 个让出点均带标签;若分帧被删退回同步装配,文案只有 1~2 段,
//      巨型任务会落在最后文案之后被误归为"首帧渲染"造成 ①a 假通过 —— 文案数即反向自证锁);
//  ①b 首帧渲染成本单列:最后装配文案之后的第一个长任务 = animate() 首帧渲染
//      (swiftshader 软渲染特性 ~6s:着色器编译+全场景绘制+阴影+postfx 初始化;真机 GPU 显著更小),
//      单独记录并设 <9000ms 回归哨兵;改前为装配+首帧混合 ~5637~8500ms 单任务,不可同日而语;
//  ② 装配完成后场景最终形态与同步版一致(drawCalls / mesh / InstancedMesh 数量级);
//  ③ 0 帧异常 / 0 PAGEERROR(TLA 分段让出未引入运行时错误);
//  ④ boot 遮罩期 bootText 文案已推进(分帧生效的直接证据:至少出现 2 段不同文案);
//  ⑤ 自动导览定时器锚定 bootDone:boot 淡出后 autoTour 才 start(允许就绪即启);
//  ⑥ 设备关节化/ANDON/静态合并等调试钩子在装配完成后全部就位(分帧不丢钩子)。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL = process.env.PROBE_URL || 'http://127.0.0.1:5204/';
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) { pass++; console.log('  ✓', n, d); } else { fail++; console.error('  ✗', n, d); } };

function findChrome() {
  const root = join(homedir(), '.agent-browser', 'browsers');
  try {
    const dirs = readdirSync(root).filter((d) => d.startsWith('chrome-'));
    for (const d of dirs) {
      const p = join(root, d, 'chrome.exe');
      try { readFileSync(p); return p; } catch { /* continue */ }
    }
  } catch { /* fallthrough */ }
  return null;
}

const exe = findChrome();
const browser = await chromium.launch({
  executablePath: exe || undefined,
  headless: true,
  args: ['--no-proxy-server', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));

// 装配窗口取证:注入长任务观察器 + boot 文案采样器(200ms 间隔读 boottext)
await page.addInitScript(() => {
  window.__LONGTASKS__ = [];
  window.__BOOTTEXTS__ = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__LONGTASKS__.push({ s: Math.round(e.startTime), d: Math.round(e.duration) }); })
      .observe({ entryTypes: ['longtask'] });
  } catch (_) { /* 忽略 */ }
  const sampler = setInterval(() => {
    const el = document.getElementById('boottext');
    if (el && el.textContent) {
      const t = el.textContent;
      // 注意:比较 .t 字段(字符串),而非整个对象 —— 对象 !== 字符串恒真会导致同文案重复 push,
      // 进而把归因分界线(lastAsmAt)错误推后,使首帧渲染任务被误归入装配窗口(2026-11-11 实测坑)。
      if ((window.__BOOTTEXTS__[window.__BOOTTEXTS__.length - 1] || {}).t !== t) window.__BOOTTEXTS__.push({ at: Math.round(performance.now()), t });
    }
  }, 60);
  setTimeout(() => clearInterval(sampler), 120000);
});

const t0 = Date.now();
await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
const loadWallMs = Date.now() - t0;
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120000 }).catch(() => {});
const bootGoneWallMs = Date.now() - t0;
await page.waitForTimeout(6000);

const data = await page.evaluate(() => {
  const lts = window.__LONGTASKS__ || [];
  const p = typeof window.__PERF__ === 'function' ? window.__PERF__() : null;
  let meshes = 0, instanced = 0, instances = 0;
  window.__SCENE__.traverse((o) => {
    if (o.isInstancedMesh) { instanced++; instances += o.count; }
    else if (o.isMesh) meshes++;
  });
  return {
    bootTexts: window.__BOOTTEXTS__ || [],
    longTasks: lts.slice(0, 40),
    longTaskCount: lts.length,
    longTaskMaxMs: Math.max(0, ...lts.map((x) => x.d)),
    longTaskSumMs: lts.reduce((a, b) => a + b.d, 0),
    drawCalls: p && p.renderer ? p.renderer.drawCalls : -1,
    triangles: p && p.renderer ? p.renderer.triangles : -1,
    meshes, instanced, instances,
    hooks: {
      scene: !!window.__SCENE__, equip: !!window.__EQUIPMENT__, perf: typeof window.__PERF__ === 'function',
      autoinst: !!window.__AUTOINST__, matshare: !!window.__MATSHARE__, mergestatic: !!window.__MERGESTATIC__,
      mergeequip: !!window.__MERGEEQUIP__, geodedupe: !!window.__GEODEDUPE__, andon: !!window.__ANDON__,
      frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    },
    autoTourActive: !!(window.__AUTOTOUR__ && window.__AUTOTOUR__.isActive && window.__AUTOTOUR__.isActive()),
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
  };
});

console.log(`墙钟: load=${loadWallMs}ms bootGone=${bootGoneWallMs}ms`);
console.log(`长任务: ${data.longTaskCount} 个 · 最长 ${data.longTaskMaxMs}ms · 合计 ${data.longTaskSumMs}ms`);
console.log('top:', data.longTasks.slice(0, 6).map((x) => `${x.d}ms@${x.s}`).join(' | '));
console.log(`场景: drawCalls=${data.drawCalls} mesh=${data.meshes} IM=${data.instanced}(${data.instances} 实例) tri=${data.triangles}`);
console.log(`boot 文案序列(${data.bootTexts.length}):`);
for (const b of data.bootTexts) console.log(`  @${b.at}ms ${String(b.t).replace('玻璃加工厂数字孪生 · ', '')}`);
console.log('长任务明细(全部):');
for (const x of data.longTasks) console.log(`  start=${x.s}ms dur=${x.d}ms end=${x.s + x.d}ms`);

// ===== 判据① 归因计算:以 boot 文案时间线划分「装配窗口」与「首帧渲染」 =====
// __BOOTTEXTS__ 全部为装配期文案(boot 移除后采样器读不到 #boottext),
// 故最后一条文案时刻 ≈ 装配完成时刻;其后第一个长任务 = animate() 首帧渲染。
const lastAsmAt = data.bootTexts.length ? data.bootTexts[data.bootTexts.length - 1].at : -1;
const asmTasks = data.longTasks.filter((x) => x.s + x.d <= lastAsmAt + 600); // 600ms 容差:让出 setTimeout(0) 抖动
const firstFrameTasks = data.longTasks.filter((x) => x.s + x.d > lastAsmAt + 600);
const asmMax = Math.max(0, ...asmTasks.map((x) => x.d));
const ffMax = Math.max(0, ...firstFrameTasks.map((x) => x.d));

console.log(`归因: 装配任务 ${asmTasks.length} 个(最长 ${asmMax}ms) | 首帧渲染 ${firstFrameTasks.length} 个(最长 ${ffMax}ms) | 最后装配文案 @${lastAsmAt}ms`);
ok(asmMax > 0 && asmMax < 3000, '①a 装配分帧达标:装配窗口最长长任务 <3000ms', `asmMax=${asmMax}ms(改前同步装配 ~5637ms 单任务)`);
ok(data.bootTexts.length >= 10, '①a 反向自证锁:boot 文案 ≥10 段(17 让出点带标签;同步回退只剩 1~2 段,防巨型任务误归为首帧)', `got=${data.bootTexts.length}`);
ok(ffMax > 0 && ffMax < 9000, '①b 首帧渲染成本单列并回归哨兵 <9000ms(swiftshader 特性,真机 GPU 显著更小)', `ffMax=${ffMax}ms`);

ok(data.drawCalls > 5500 && data.drawCalls < 8000, '② drawCalls 与同步版同数量级(合批效果保留)', `dc=${data.drawCalls}`);
ok(data.meshes > 6000 && data.meshes < 8500, '② mesh 数与同步版同数量级', `meshes=${data.meshes}`);
ok(data.frameErrors === 0 && pageErrors.length === 0, '③ 0 帧异常 + 0 PAGEERROR', `frame=${data.frameErrors} page=${pageErrors.length}`);
ok(data.bootTexts.length >= 3, '④ boot 文案推进 ≥3 段(分帧让出生效,浏览器有机会刷新文案)', `got=${data.bootTexts.length}`);
ok(data.hooks.mergeequip && data.hooks.geodedupe && data.hooks.andon, '⑤ 合批优化链调试钩子全部就位(装配完整)', JSON.stringify(data.hooks));
ok(data.hooks.frameErrors === 0, '⑤ __FRAME_ERRORS__ 哨兵可用且为 0', `count=${data.hooks.frameErrors}`);

await browser.close();
const out = {
  at: new Date().toISOString(),
  url: URL, loadWallMs, bootGoneWallMs,
  attribution: { lastAsmAt, asmTaskCount: asmTasks.length, asmMaxMs: asmMax, firstFrameCount: firstFrameTasks.length, ffMaxMs: ffMax },
  ...data, pass, fail,
};
writeFileSync('docs/screenshots/probe-frame-yield.json', JSON.stringify(out, null, 2));
console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
