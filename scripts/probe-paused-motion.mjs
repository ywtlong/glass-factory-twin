// 暂停语义 · 真机探针（2026-12-17 第 4 轮 · F-25）
// ---------------------------------------------------------------------------
// 目的：把「setPaused(true) ⇒ 几何静止」做成真机上可复核的事实，并给出三条互相牵制的判据：
//   ① 暂停（reset 归位后）跨 ≥2 个渲染帧：**几何变化对象 = 0**（position/quaternion/scale/matrixWorld/instanceMatrix/visible）；
//   ② 同时 **光色指示动效仍在动**（emissiveIntensity / opacity / light.intensity 变化 > 0）——
//      证明不是「把动画全关了」的假绿（12 个 24h 环境系统 + 灯芯呼吸 + 热浪不透明度保留真实时间 t）；
//   ③ 恢复播放（setPaused(false)）后几何变化对象 **> 0** —— 证明几何动效是真被暂停门控、不是被删掉。
// 归因（2026-12-17 实测，改前）：reset 后首帧归位伪影（reset 只改状态机、关节下一帧 idle 才归位）
//   会让「紧接 reset 取基线」的探针误报 ~1,100 个对象在动；真正暂停期几何运动 = workers 80 + CCTV 48。
//   ⇒ 本探针在 reset 后**先等 ≥2 帧归位**再取基线（这是 2026-12-03 M2 那组 1,122 数字被夸大的原因）。
// 用法：node scripts/probe-paused-motion.mjs [url]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5291/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);

let passed = 0;
let failed = 0;
function ok(cond, name, extra) {
  if (cond) { passed += 1; console.log(`  ✓ ${name}`); }
  else { failed += 1; console.error(`  ✗ ${name}${extra !== undefined ? `  (got: ${JSON.stringify(extra)})` : ''}`); }
}

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__CLOCK__, null, { timeout: 120000 });

  const frameNow = () => page.evaluate(() => (window.__RENDERER__ && window.__RENDERER__.info ? window.__RENDERER__.info.render.frame : -1));
  const waitFrames = async (k = 2) => {
    const f0 = await frameNow();
    await page.waitForFunction((need) => window.__RENDERER__ && window.__RENDERER__.info.render.frame >= need, f0 + k, { timeout: 180000 });
    return f0;
  };

  // 停镜头系统 + 演示剧本（剧本走墙钟，不属几何静止判据的范畴）
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__', '__DEMOSCRIPT__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });
  await page.waitForTimeout(1500);

  // 页面内快照/比对工具（对象引用留在页面内，避免大 JSON 往返）
  await page.evaluate(() => {
    window.__PMS__ = {
      snap() {
        const S = window.__SCENE__;
        S.updateMatrixWorld(true);
        const objs = [];
        S.traverse((o) => objs.push(o));
        const read = (o) => {
          const m = o.material && !Array.isArray(o.material) ? o.material : null;
          return {
            p: [o.position.x, o.position.y, o.position.z],
            q: [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w],
            s: [o.scale.x, o.scale.y, o.scale.z],
            mw: Array.from(o.matrixWorld.elements),
            im: o.isInstancedMesh ? Array.from(o.instanceMatrix.array.subarray(0, 64)) : null,
            ei: m && m.emissiveIntensity !== undefined ? m.emissiveIntensity : null,
            op: m && m.opacity !== undefined ? m.opacity : null,
            li: o.isLight ? o.intensity : null,
            vis: o.visible,
          };
        };
        this.objs = objs;
        this.pre = objs.map(read);
        this.frame = window.__RENDERER__.info.render.frame;
        this.topOf = (o) => { let t = o; while (t.parent && t.parent !== S) t = t.parent; return t; };
        return objs.length;
      },
      diff() {
        const S = window.__SCENE__;
        S.updateMatrixWorld(true);
        const { objs, pre, topOf } = this;
        const EPS = 1e-6;
        const dArr = (a, b) => {
          if (a === null || b === null) return false;
          if (a.length !== b.length) return true;
          for (let i = 0; i < a.length; i += 1) if (Math.abs(a[i] - b[i]) > EPS) return true;
          return false;
        };
        let geom = 0; let geomIM = 0; let ei = 0; let op = 0; let li = 0; let vis = 0;
        const byTop = {};
        for (let i = 0; i < objs.length; i += 1) {
          const o = objs[i]; const a = pre[i];
          const m = o.material && !Array.isArray(o.material) ? o.material : null;
          const dg = dArr(a.p, [o.position.x, o.position.y, o.position.z])
            || dArr(a.q, [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w])
            || dArr(a.s, [o.scale.x, o.scale.y, o.scale.z])
            || dArr(a.mw, Array.from(o.matrixWorld.elements))
            || (o.isInstancedMesh && dArr(a.im, Array.from(o.instanceMatrix.array.subarray(0, 64))));
          if (dg) {
            geom += 1;
            if (o.isInstancedMesh) geomIM += 1;
            const tn = topOf(o).name || '(unnamed)';
            byTop[tn] = (byTop[tn] || 0) + 1;
          }
          if (o.visible !== a.vis) vis += 1;
          if (m) {
            const cei = m.emissiveIntensity !== undefined ? m.emissiveIntensity : null;
            const cop = m.opacity !== undefined ? m.opacity : null;
            if (cei !== null && a.ei !== null && Math.abs(cei - a.ei) > EPS) ei += 1;
            else if (cop !== null && a.op !== null && Math.abs(cop - a.op) > EPS) op += 1;
          }
          if (o.isLight && a.li !== null && Math.abs(o.intensity - a.li) > EPS) li += 1;
        }
        return {
          objects: objs.length, geom, geomIM, ei, op, li, vis,
          byTop: Object.entries(byTop).sort((x, y) => y[1] - x[1]),
          frames: window.__RENDERER__.info.render.frame - this.frame,
          paused: window.__CLOCK__.paused, simTime: +window.__CLOCK__.simTime.toFixed(3),
        };
      },
    };
  });

  console.log('暂停语义 · 真机探针');
  console.log(`  环境：${URL_ARG}（无头软渲染；每帧约 1s，窗口按「渲染帧」计）`);

  // ---------- ① 暂停 + 归位后测：几何必须静止 ----------
  await page.evaluate(() => { window.__CLOCK__.reset(); window.__CLOCK__.setPaused(true); });
  await waitFrames(2); // reset 归位：reset() 只改状态机，关节下一帧 idle 才写回
  await page.waitForTimeout(300);
  const n = await page.evaluate(() => window.__PMS__.snap());
  await waitFrames(2);
  const d1 = await page.evaluate(() => window.__PMS__.diff());
  ok(d1.paused === true && d1.simTime === 0, '① 时钟确在暂停（paused=true / simTime 恒 0）', { paused: d1.paused, simTime: d1.simTime });
  ok(d1.frames >= 2, `① 采样窗口内确实渲染了 ≥2 帧（${d1.frames} 帧 / ${n} 对象）`, d1.frames);
  ok(d1.geom === 0 && d1.vis === 0,
    '① 暂停期几何静止：position/quaternion/scale/matrixWorld/instanceMatrix/visible 变化 = 0',
    { geom: d1.geom, geomIM: d1.geomIM, vis: d1.vis, byTop: d1.byTop.slice(0, 6) });
  ok(d1.ei + d1.op + d1.li > 0,
    `② 指示动效仍在动（光色语义保留真实时间）：emissive ${d1.ei} / opacity ${d1.op} / light ${d1.li}`,
    { ei: d1.ei, op: d1.op, li: d1.li });

  // ---------- ③ 恢复播放后：几何必须重新动起来（反证不是「把动画关掉」） ----------
  await page.evaluate(() => { window.__CLOCK__.setPaused(false); });
  await waitFrames(2);
  await page.evaluate(() => window.__PMS__.snap());
  await waitFrames(2);
  const d2 = await page.evaluate(() => window.__PMS__.diff());
  ok(d2.paused === false && d2.simTime > 0, '③ 已恢复播放（paused=false / simTime 前进）', { paused: d2.paused, simTime: d2.simTime });
  ok(d2.geom > 0, `③ 恢复播放后几何重新运动（${d2.geom} 对象在变，其中 IM ${d2.geomIM}）`, { geom: d2.geom });

  // ---------- ④ 再次暂停：又回到几何静止（幂等） ----------
  await page.evaluate(() => { window.__CLOCK__.setPaused(true); });
  await waitFrames(1);
  await page.evaluate(() => window.__PMS__.snap());
  await waitFrames(2);
  const d3 = await page.evaluate(() => window.__PMS__.diff());
  ok(d3.geom === 0 && d3.vis === 0, '④ 再次暂停 ⇒ 几何又静止（暂停/恢复可反复切换）',
    { geom: d3.geom, vis: d3.vis, byTop: d3.byTop.slice(0, 5) });

  ok(pageErrors.length === 0, '⑤ 全程 0 个 PAGEERROR', pageErrors.slice(0, 3));
} finally {
  await browser.close();
}

console.log(`\n结果：${passed} 通过，${failed} 失败`);
if (failed > 0) process.exit(1);
console.log('暂停语义真机探针全部通过 ✓');
