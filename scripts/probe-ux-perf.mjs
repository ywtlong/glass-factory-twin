// 可读性与性能真机取证探针(2026-11-09,用户点名「监控栏/信息栏看不清 + 加载慢/操作延迟」)
// 用法: node scripts/probe-ux-perf.mjs <tag> [url]
//   tag = before | after(输出 docs/screenshots/ux-perf-<tag>.{png,json})
// 说明:probe- 前缀,不进 scripts/test-*.mjs 回归 glob。
// headless swiftshader 帧率绝对值不代表真机,仅作同环境改前/改后相对对比;
// 硬指标以 renderer.info(drawCalls/triangles)、导航时序、长任务、堆占用为准。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const TAG = process.argv[2] || 'before';
const URL_ARG = process.argv[3] || LIVE_BASE;
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const DIR = 'docs/screenshots';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  // 本地 dist 预览必须绕开系统代理(Chromium 走代理访问 127.0.0.1 会拿到 200 空内容)
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });

// 长任务与 paint 需在页面加载前注入
await page.addInitScript(() => {
  window.__LONGTASKS__ = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__LONGTASKS__.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
    }).observe({ entryTypes: ['longtask'] });
  } catch (_) { /* 不支持则忽略 */ }
});

const t0 = Date.now();
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 90000 });
const loadWallMs = Date.now() - t0;
// 等 boot 移除(场景初始化完成),再让主循环推进若干帧
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(9000);

// 禁用 CSS 过渡,保证展开态截图稳定(headless swiftshader 下过渡极慢)
await page.addStyleTag({ content: '*{transition:none !important;animation-duration:0s !important;}' });

// 展开左右栏:必须走产品自身的把手 click 处理器 —— 它同时做 aria 同步与
// O-05「右栏展开时报警面板右移避让」。headless swiftshader 下 playwright 真实
// 鼠标点击常超时,若只强加 .pinned 类会漏掉避让,截图出现「顶右报警盖住 KPI」的假象。
async function pin(railSel) {
  return page.evaluate((s) => {
    const r = document.querySelector(s);
    if (!r) return false;
    r.querySelector('.rail-handle')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    if (!r.classList.contains('pinned')) {
      r.classList.add('pinned'); r.classList.remove('peek');
      const alarm = document.getElementById('alarmpanel');
      if (alarm) alarm.style.right = 'calc(var(--rail-w,310px) + 24px)';
      r.querySelectorAll(':scope > *:not(.rail-handle)').forEach((p) => p.setAttribute('aria-hidden', 'false'));
    }
    return r.classList.contains('pinned');
  }, railSel);
}
const leftPinned = await pin('#leftrail');
const rightPinned = await pin('#rightrail');
await page.waitForTimeout(1200);

// 数据先落盘:截图在 headless swiftshader + 连续 WebGL 渲染下可能挂起,
// 不能让一次截图超时吞掉整轮量化基线(先写 JSON,截图失败亦保留证据)。
const shotPath = path.join(DIR, `ux-perf-${TAG}.png`);

const data = await page.evaluate(() => {
  const parseRgb = (s) => {
    const m = String(s || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); return +((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2); };
  // 面板背景为半透明,合成到场景暗底(#0e1420)上求实际观感背景
  const composite = (fg, bg = { r: 14, g: 20, b: 32, a: 1 }) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1,
  });
  // 元素自身有效底色:沿祖先链叠加半透明层,遇不透明层即止。
  // 必须用它而非统一面板底色,否则「金色按钮上的深色字」会被误判成低对比度。
  function effectiveBg(el, stopAt) {
    const layers = [];
    let cur = el;
    while (cur) {
      const c = parseRgb(getComputedStyle(cur).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a >= 0.999) break;
      if (cur === stopAt) break;
      cur = cur.parentElement;
    }
    let bg = { r: 14, g: 20, b: 32, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) bg = composite(layers[i], bg);
    return bg;
  }

  function railInfo(sel) {
    const rail = document.querySelector(sel);
    if (!rail) return { error: 'missing ' + sel };
    const panels = [];
    const fontHist = {};
    const lowContrast = [];
    const tinyText = [];
    let textNodes = 0;
    for (const panel of rail.querySelectorAll(':scope > *:not(.rail-handle)')) {
      const pcs = getComputedStyle(panel);
      const bgRaw = parseRgb(pcs.backgroundColor);
      const bg = bgRaw ? composite(bgRaw) : { r: 14, g: 20, b: 32, a: 1 };
      const r = panel.getBoundingClientRect();
      const info = {
        id: panel.id || panel.className || '(anon)',
        w: Math.round(r.width), h: Math.round(r.height),
        bg: pcs.backgroundColor, opacity: pcs.opacity,
        scrollH: panel.scrollHeight, clientH: panel.clientHeight,
        texts: [],
      };
      const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const txt = (n.nodeValue || '').trim();
        if (!txt) continue;
        const el = n.parentElement;
        if (!el) continue;
        const cs = getComputedStyle(el);
        const size = parseFloat(cs.fontSize);
        const col = parseRgb(cs.color);
        textNodes++;
        fontHist[size] = (fontHist[size] || 0) + 1;
        const cr = col ? contrast(col, effectiveBg(el, panel)) : null;
        const rec = { t: txt.slice(0, 22), size, color: cs.color, weight: cs.fontWeight, contrast: cr };
        if (info.texts.length < 6) info.texts.push(rec);
        if (cr !== null && cr < 4.5) lowContrast.push({ ...rec, panel: info.id });
        if (size < 12) tinyText.push({ ...rec, panel: info.id });
      }
      panels.push(info);
    }
    return { panels, fontHist, textNodes, lowContrastCount: lowContrast.length, tinyCount: tinyText.length,
      lowContrastSample: lowContrast.slice(0, 12), tinySample: tinyText.slice(0, 12) };
  }

  const nav = performance.getEntriesByType('navigation')[0] || {};
  const paints = {};
  for (const e of performance.getEntriesByType('paint')) paints[e.name] = Math.round(e.startTime);
  const safe = (fn) => { try { return fn(); } catch (e) { return { error: String(e).slice(0, 160) }; } };
  const perf = safe(() => (typeof window.__PERF__ === 'function' ? window.__PERF__() : null));
  const fps = safe(() => (typeof window.__FPS__?.snapshot === 'function' ? window.__FPS__.snapshot() : null));
  const quality = safe(() => (typeof window.__QUALITY__?.snapshot === 'function' ? window.__QUALITY__.snapshot() : null));
  const glassRefraction = safe(() => (typeof window.__GLASS_REFRACTION__?.stats === 'function'
    ? window.__GLASS_REFRACTION__.stats() : null));
  const rendererInfo = safe(() => {
    const r = window.__RENDERER__;
    if (!r || !r.info) return null;
    return { drawCalls: r.info.render.calls, triangles: r.info.render.triangles,
      geometries: r.info.memory.geometries, textures: r.info.memory.textures,
      programs: r.info.programs ? r.info.programs.length : -1,
      pixelRatio: r.getPixelRatio ? r.getPixelRatio() : -1,
      shadow: !!r.shadowMap.enabled, transmission: r.transmissionResolutionScale };
  });
  const sceneStats = safe(() => {
    const s = window.__SCENE__;
    if (!s || !s.traverse) return null;
    let meshes = 0, instanced = 0, lights = 0;
    s.traverse((o) => { if (o.isInstancedMesh) instanced++; else if (o.isMesh) meshes++; if (o.isLight) lights++; });
    return { meshes, instanced, lights };
  });
  return {
    url: location.href,
    title: document.title,
    bootGone: !document.getElementById('boot'),
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    timing: {
      domInteractive: Math.round(nav.domInteractive || 0),
      domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
      load: Math.round(nav.loadEventEnd || 0),
      responseEnd: Math.round(nav.responseEnd || 0),
      paints,
    },
    longTasks: (window.__LONGTASKS__ || []).slice(0, 20),
    longTaskTotal: (window.__LONGTASKS__ || []).length,
    longTaskMaxMs: Math.max(0, ...(window.__LONGTASKS__ || []).map((x) => x.dur)),
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    perf, fps, quality, glassRefraction, rendererInfo, sceneStats,
    left: railInfo('#leftrail'),
    right: railInfo('#rightrail'),
  };
});

// FPS 实测:采样 3 秒 rAF 间隔(headless 相对值)
const raf = await page.evaluate(() => new Promise((resolve) => {
  const ts = [];
  const t0 = performance.now();
  function step(t) {
    ts.push(t);
    if (t - t0 < 3000) requestAnimationFrame(step);
    else {
      const gaps = ts.slice(1).map((v, i) => v - ts[i]);
      resolve({ frames: ts.length, spanMs: Math.round(t - t0),
        avgGapMs: +(gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1)).toFixed(1),
        maxGapMs: +Math.max(0, ...gaps).toFixed(1),
        fps: +((ts.length - 1) / ((t - t0) / 1000)).toFixed(1) });
    }
  }
  requestAnimationFrame(step);
}));

const jsonPath = path.join(DIR, `ux-perf-${TAG}.json`);
const out = { tag: TAG, at: new Date().toISOString(), loadWallMs, leftPinned, rightPinned,
  shot: shotPath, shots: {}, pageErrors, consoleErrors: consoleErrors.slice(0, 10), raf, ...data };
writeFileSync(jsonPath, JSON.stringify(out, null, 2)); // ① 先保住量化基线

// ② 截图尽力而为:整页 + 两栏局部,逐张独立超时;任一失败不影响其余证据。
//    CDP Page.captureScreenshot 作为兜底(不等待 fonts/动画稳定,直接取合成帧)。
const cdp = await page.context().newCDPSession(page).catch(() => null);
async function capture(label, targetPath, locator) {
  try {
    if (locator) await locator.screenshot({ path: targetPath, timeout: 45000 });
    else await page.screenshot({ path: targetPath, timeout: 45000, caret: 'hide' });
    out.shots[label] = 'ok';
  } catch (e) {
    out.shots[label] = 'playwright 超时: ' + String(e.message || e).split('\n')[0].slice(0, 120);
    if (!cdp || locator) return;
    try {
      const { data: b64 } = await cdp.send('Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: false,
      });
      writeFileSync(targetPath, Buffer.from(b64, 'base64'));
      out.shots[label] = 'ok(CDP 兜底)';
    } catch (e2) {
      out.shots[label] += ' | CDP 亦失败: ' + String(e2.message || e2).slice(0, 100);
    }
  }
}
await capture('page', shotPath, null);
await capture('left', path.join(DIR, `ux-perf-${TAG}-left.png`), page.locator('#leftrail'));
await capture('right', path.join(DIR, `ux-perf-${TAG}-right.png`), page.locator('#rightrail'));

await browser.close();
writeFileSync(jsonPath, JSON.stringify(out, null, 2)); // ③ 回填截图状态

console.log('=== 真机取证 ' + TAG + ' · ' + URL_ARG + ' ===');
console.log('整页加载墙钟: ' + loadWallMs + ' ms  ·  load 事件: ' + data.timing.load + ' ms  ·  FCP: ' + (data.timing.paints['first-contentful-paint'] ?? '-') + ' ms');
console.log('展开: 信息栏 ' + leftPinned + ' / 监控栏 ' + rightPinned + '  ·  帧异常 ' + data.frameErrors + '  ·  PAGEERROR ' + pageErrors.length);
console.log('rAF: ' + JSON.stringify(raf));
console.log('长任务: ' + data.longTaskTotal + ' 个, 最长 ' + data.longTaskMaxMs + ' ms  ·  堆 ' + data.heapMB + ' MB');
console.log('renderer: ' + JSON.stringify(data.rendererInfo));
console.log('scene: ' + JSON.stringify(data.sceneStats) + '  ·  quality: ' + JSON.stringify(data.quality?.current ?? data.quality));
console.log('drawCalls: ' + (data.perf?.renderer?.drawCalls ?? '-') + '  ·  折射开关: ' + JSON.stringify(data.glassRefraction));
for (const side of ['left', 'right']) {
  const r = data[side];
  console.log(side + ': 面板 ' + (r.panels?.length ?? '-') + ' / 文本节点 ' + r.textNodes +
    ' / 字号分布 ' + JSON.stringify(r.fontHist) +
    ' / <12px ' + r.tinyCount + ' / 对比度<4.5:1 ' + r.lowContrastCount);
}
console.log('输出: ' + jsonPath + '  ·  截图: ' + JSON.stringify(out.shots));
