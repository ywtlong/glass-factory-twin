// 性能归因探针(2026-12-03 用户点名"浏览器加载太卡")—— 只测量,不改场景
// ---------------------------------------------------------------------------
// 输出三组证据:
//   ① 加载:导航时序 + boot 分段(`__BOOTTIMES__`,main.js 内新增的只读计时) + 全部长任务
//   ② 结构:mesh / InstancedMesh / 实例 / 唯一几何 / 唯一材质 / 纹理 / program
//   ③ 每帧:整帧 drawCalls & triangles,并用"关一路"逐项归因(主光阴影 pass / 玻璃透射 pass)
// 用法:node scripts/probe-perf-attrib.mjs <url> [tag]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5231/';
const TAG = process.argv[3] || 'now';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
mkdirSync('docs/screenshots', { recursive: true });

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  // 长任务从"导航前"开始记录(否则漏掉脚本解析与首屏装配)
  await page.addInitScript(() => {
    window.__LONGTASKS__ = [];
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.__LONGTASKS__.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
      }).observe({ entryTypes: ['longtask'] });
    } catch (_) { /* 不支持则忽略 */ }
  });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__RENDERER__, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
  // 先冻结长任务快照(下面的逐路归因会手动整帧渲染 4 次,软件渲染下每次 ~2.5s,会污染统计)
  await page.evaluate(() => { window.__LONG_SNAP__ = (window.__LONGTASKS__ || []).slice(); });

  const data = await page.evaluate(() => {
    const r = window.__RENDERER__;
    const scene = window.__SCENE__;
    const cam = window.__CAMERA__;
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const paints = performance.getEntriesByType('paint').map((p) => ({ name: p.name, t: Math.round(p.startTime) }));

    let mesh = 0; let inst = 0; let instances = 0; let shadows = 0; let transparent = 0; let transmission = 0;
    const geoSet = new Set(); const matSet = new Set(); const matUsed = new Set();
    const byTop = new Map();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      mesh += 1;
      if (o.isInstancedMesh) { inst += 1; instances += o.count; }
      if (o.castShadow) shadows += 1;
      geoSet.add(o.geometry.uuid);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        matSet.add(m.uuid); matUsed.add(m);
        if (m.transparent) transparent += 1;
        if (m.transmission && m.transmission > 0) transmission += 1;
      }
      // 顶层组归属(用于"哪一层最重")
      let top = o;
      while (top.parent && top.parent !== scene) top = top.parent;
      const k = top.name || '(未命名)';
      const e = byTop.get(k) || { mesh: 0, inst: 0, instances: 0 };
      e.mesh += 1;
      if (o.isInstancedMesh) { e.inst += 1; e.instances += o.count; }
      byTop.set(k, e);
    });

    // 每帧归因:同一相机同一帧内容,依次"关一路"再量
    const measure = (mut) => {
      const undo = mut ? mut() : () => {};
      r.info.reset();
      r.render(scene, cam);
      const snap = { calls: r.info.render.calls, tris: r.info.render.triangles, lines: r.info.render.lines, points: r.info.render.points };
      undo();
      return snap;
    };
    const full = measure();
    // ① 关主光阴影(阴影 pass 不再渲染所有 castShadow 对象)
    const noShadow = measure(() => {
      const old = r.shadowMap.enabled; r.shadowMap.enabled = false;
      return () => { r.shadowMap.enabled = old; };
    });
    // ② 关玻璃透射(three 会为此额外渲染一遍场景到 transmissionRenderTarget)
    const glassMats = [];
    scene.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m && m.transmission > 0) glassMats.push(m);
    });
    const uniqGlass = [...new Set(glassMats)];
    const noTrans = measure(() => {
      const old = uniqGlass.map((m) => m.transmission);
      for (const m of uniqGlass) { m.transmission = 0; m.needsUpdate = true; }
      return () => { uniqGlass.forEach((m, i) => { m.transmission = old[i]; m.needsUpdate = true; }); };
    });
    const none = measure(() => {
      const s0 = r.shadowMap.enabled;
      const old = uniqGlass.map((m) => m.transmission);
      r.shadowMap.enabled = false;
      for (const m of uniqGlass) { m.transmission = 0; m.needsUpdate = true; }
      return () => { r.shadowMap.enabled = s0; uniqGlass.forEach((m, i) => { m.transmission = old[i]; m.needsUpdate = true; }); };
    });

    // 帧间隔(20 帧,rAF)
    return new Promise((resolve) => {
      const gaps = [];
      let last = performance.now();
      let n = 0;
      const tick = () => {
        const now = performance.now();
        gaps.push(+(now - last).toFixed(1));
        last = now;
        n += 1;
        if (n >= 20) {
          gaps.sort((a, b) => a - b);
          resolve({
            nav: { dcl: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0), transferKB: Math.round((nav.transferSize || 0) / 1024), encodedKB: Math.round((nav.encodedBodySize || 0) / 1024) },
            paints,
            longtasks: (window.__LONG_SNAP__ || window.__LONGTASKS__ || []),
            boot: window.__BOOTTIMES__ || [],
            bootEnd: typeof window.__BOOTEND__ === 'number' ? window.__BOOTEND__ : null,
            scene: { mesh, inst, instances, shadows, transparent, transmission, uniqueGeo: geoSet.size, uniqueMat: matSet.size, glassMats: uniqGlass.length, topGroups: [...byTop.entries()].sort((a, b) => b[1].mesh - a[1].mesh).slice(0, 8) },
            render: { calls: full.calls, tris: full.tris, noShadow, noTrans, none, programs: r.info.programs ? r.info.programs.length : -1, textures: r.info.memory.textures, geometries: r.info.memory.geometries },
            frameGap: { min: gaps[0], p50: gaps[Math.floor(gaps.length / 2)], max: gaps[gaps.length - 1] },
            heapMB: +(performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0).toFixed(1),
            pixelRatio: r.getPixelRatio(),
            dpr: devicePixelRatio,
          });
        } else setTimeout(tick, 0);
      };
      setTimeout(tick, 0);
    });
  });

  const out = { tag: TAG, url: URL_ARG, at: new Date().toISOString(), ...data };
  writeFileSync(`docs/screenshots/perf-attrib-${TAG}.json`, JSON.stringify(out, null, 1), 'utf8');

  const lt = data.longtasks;
  const total = lt.reduce((s, x) => s + x.dur, 0);
  console.log(`=== 性能归因 ${TAG} · ${URL_ARG} ===`);
  console.log(`导航: DCL ${data.nav.dcl}ms · load ${data.nav.load}ms · 传输 ${data.nav.transferKB}KB · paint ${data.paints.map((p) => `${p.name}@${p.t}`).join(' / ')}`);
  console.log(`长任务 ${lt.length} 个,合计 ${total}ms,最长 ${Math.max(0, ...lt.map((x) => x.dur))}ms`);
  console.log('  前 8 长:', lt.slice().sort((a, b) => b.dur - a.dur).slice(0, 8).map((x) => `${x.dur}ms@${x.start}`).join(' · '));
  console.log('boot 分段(ms,按耗时降序前 12):');
  const segs = data.boot.slice().sort((a, b) => b.ms - a.ms).slice(0, 12);
  for (const s of segs) console.log(`  ${String(s.ms).padStart(7)}  ${s.label}`);
  // 装配结束的唯一锚点(2026-12-03 轮新增):改前有两套口径 —— sum(分段) 与首帧时间,两者差一段尾装配。
  const sumMarks = +data.boot.reduce((s, x) => s + x.ms, 0).toFixed(1);
  console.log(`装配结束(锚点 __BOOTEND__) ${data.bootEnd == null ? 'n/a(旧构建无此钩子)' : `${data.bootEnd}ms`} · sum(分段) ${sumMarks}ms${data.bootEnd == null ? '' : ` · 尾段差 ${(data.bootEnd - sumMarks).toFixed(1)}ms`}`);
  console.log(`场景: mesh ${data.scene.mesh} / IM ${data.scene.inst} / 实例 ${data.scene.instances} / 唯一几何 ${data.scene.uniqueGeo} / 唯一材质 ${data.scene.uniqueMat} / castShadow ${data.scene.shadows} / 透射材质 ${data.scene.transmission}`);
  console.log(`整帧: drawCalls ${data.render.calls} / tris ${data.render.tris} / programs ${data.render.programs} / textures ${data.render.textures} / geometries ${data.render.geometries}`);
  const d = (a, b) => a - b;
  console.log(`归因: 全量 ${data.render.calls} → 关阴影 ${data.render.noShadow.calls}(−${d(data.render.calls, data.render.noShadow.calls)}) → 关透射 ${data.render.noTrans.calls}(−${d(data.render.calls, data.render.noTrans.calls)}) → 两者都关 ${data.render.none.calls}`);
  console.log(`帧间隔: min ${data.frameGap.min} / p50 ${data.frameGap.p50} / max ${data.frameGap.max} ms · pixelRatio ${data.pixelRatio} (dpr ${data.dpr}) · heap ${data.heapMB}MB`);
  console.log('重层(前 5):', data.scene.topGroups.slice(0, 5).map(([k, v]) => `${k} mesh${v.mesh}/IM${v.inst}/inst${v.instances}`).join(' · '));
  console.log(`输出: docs/screenshots/perf-attrib-${TAG}.json`);
} finally {
  await browser.close();
}
