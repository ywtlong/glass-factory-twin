// 地面油污贴面「边缘柔化」真机探针（2026-12-17 第 9 轮）
// ---------------------------------------------------------------------------
// 判据（渲染像素为最终仲裁；逐实例 5/5）：
//   ① 结构：场景里找到「油污/积水贴面(IM)」= InstancedMesh / count=5 / 材质槽 oil_stain /
//      transparent=true / depthWrite=false / alphaMap 存在且 128×128；
//   ② 径向剖面：以实例锚点为中心，沿椭圆几何边界（由实例矩阵变换单位圆得到，不手抄旋转）
//      12 个角度、f∈{0,0.05,…,1.0,1.05,1.10}（f=1.0 即几何边界）采样
//      「有贴面 vs 无贴面」逐像素 RGB 平均绝对差（3×3 邻域；另采无贴面两帧估噪声基线）；
//      peak = 全剖面最大值（**以峰归一**，不用 interior 归一：玻璃清洗机/高压釜两处底面存在
//      径向明暗带，固定半径的「与内部比」会被底面亮度而不是 alpha 主导 ⇒ #2/#4 假红）；
//      **绝对判据**（不受底面明暗/高光对比度影响）：
//        · 贴面信号可见：peak ≥ 1.5/255；
//        · 中段仍可见：f=0.45 ≥ 1.0/255（挡住"只剩边环/被推离中心"的退化）；
//        · 边界环归零：f=0.95 ≤ 0.6、f=1.0 ≤ 0.4、f=1.05 ≤ 0.3（硬边椭圆此处仍 7~72）；
//      **相对判据**（以 peak 归一）：
//        · 外沿已衰减：f=0.85 ≤ 0.25×peak（新构建实测 ≤0.036；旧构建 0.53~0.89）；
//        · 更外沿接近归零：f=0.90 ≤ 0.20×peak（新构建 ≤0.002；旧构建 0.60~0.91）；
//        · 过渡带：f50 = 最后一个 ≥50%×peak 的 f（f≤0.95），f05 = f50 之后首个 ≤5%×peak 的 f，
//          f05−f50 ≥ 0.12（新构建 0.15~0.55；旧构建硬边全为 0.10）；
//   ③ 反向自证：旧构建（无 alphaMap 的硬边椭圆）在同一判据下必须判红（实测 0/5 通过）；
//   ④ PAGEERROR 0。
import { createRequire } from 'node:module';
import { LIVE_BASE } from './live-sharecode.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';

const URL = process.argv[2] || LIVE_BASE;
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL);
const FR = Array.from({ length: 23 }, (_, k) => Number((k * 0.05).toFixed(2))); // 0 .. 1.10

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
let pass = 0;
let failed = 0;
const ok = (c, n, d = '') => { console.log(`  ${c ? '✓' : '✗'} ${n}${d ? ' · ' + d : ''}`); if (c) pass += 1; else failed += 1; };

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 120000 });
  await page.waitForFunction(() => !!window.__FLOOR_STAINS__, null, { timeout: 15000 });
  await page.waitForTimeout(800);

  // 关引导 + 停镜头系统 + 藏浮层（与 verify-floor-stains-visual 同一套做法）
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none !important;animation:none !important}' });
  const btn = await page.$('text=开始体验');
  if (btn) {
    const b = await btn.boundingBox();
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  }
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    if (window.__AUTOTOUR__ && window.__AUTOTOUR__.stop) window.__AUTOTOUR__.stop();
    if (window.__FOLLOW__ && window.__FOLLOW__.stop) window.__FOLLOW__.stop();
    try { if (window.__CLOCK__ && window.__CLOCK__.setPaused) window.__CLOCK__.setPaused(true); } catch (e) { /* 无此钩子则不暂停 */ }
    for (const n of document.body.querySelectorAll('div,aside,header,section')) {
      if (n.querySelector && n.querySelector('canvas')) continue;
      if (n.tagName === 'CANVAS') continue;
      const cs = getComputedStyle(n);
      if (cs.position === 'fixed' || cs.position === 'absolute') n.style.visibility = 'hidden';
    }
  });
  await page.waitForTimeout(300);

  const frames = (n) => page.evaluate((k) => new Promise((res) => {
    let i = 0;
    const tick = () => { i += 1; if (i >= k) res(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), n);

  // ① 结构
  const struct = await page.evaluate(() => {
    let mesh = null;
    window.__SCENE__.traverse((o) => { if (o && o.name === '油污/积水贴面(IM)') mesh = o; });
    if (!mesh) return { found: false };
    const m = mesh.material || {};
    const am = m.alphaMap;
    return {
      found: true, isIM: !!mesh.isInstancedMesh, count: mesh.count,
      slot: m.userData ? m.userData.pbrSlot : null,
      transparent: !!m.transparent, opacity: m.opacity, depthWrite: m.depthWrite,
      alphaMap: am ? { w: am.image ? am.image.width : null, h: am.image ? am.image.height : null } : null,
    };
  });
  ok(struct.found && struct.isIM, '场景里找到「油污/积水贴面(IM)」InstancedMesh');
  ok(struct.count === 5, '实例数 = 5', String(struct.count));
  ok(struct.slot === 'oil_stain', '材质槽仍为 oil_stain', String(struct.slot));
  ok(struct.transparent === true && struct.opacity > 0 && struct.depthWrite === false,
    'transparent=true / opacity>0 / depthWrite=false 保持', `opacity=${struct.opacity}`);
  ok(!!struct.alphaMap && struct.alphaMap.w === 128 && struct.alphaMap.h === 128,
    'alphaMap 已挂载且为 128×128 程序化贴图', JSON.stringify(struct.alphaMap));

  const hook = await page.evaluate(() => window.__FLOOR_STAINS__);
  const anchors = (hook && hook.anchors) || [];
  ok(hook && hook.ok === true && anchors.length === 5, '钩子给出 5 个锚点', String(anchors.length));

  // 相机就位 + 计算椭圆几何边界在屏幕上的 12 个方向采样点（用实例矩阵变换单位圆）
  const layout = (i) => page.evaluate(({ idx, FRV }) => {
    let mesh = null;
    window.__SCENE__.traverse((o) => { if (o && o.name === '油污/积水贴面(IM)') mesh = o; });
    if (!mesh) return { ok: false };
    const camera = window.__CAMERA__;
    const ctl = window.__CONTROLS__ || null;
    const a = window.__FLOOR_STAINS__.anchors[idx];
    window.__SCENE__.updateMatrixWorld(true);
    camera.position.set(a.x, 3.0, a.z + 0.01);
    if (ctl && ctl.target) { ctl.target.set(a.x, 0, a.z); ctl.update(); } else camera.lookAt(a.x, 0, a.z);
    camera.updateMatrixWorld(true);
    const P = camera.position.constructor;
    const M = mesh.matrixWorld.constructor;
    const m = new M();
    mesh.getMatrixAt(idx, m);
    m.premultiply(mesh.matrixWorld);
    const proj = (x, y, z) => {
      const v = new P(x, y, z);
      v.project(camera);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
    };
    const center = proj(a.x, 0.004, a.z);
    const NDIR = 12;
    const dirs = [];
    let maxDist = 0;
    for (let k = 0; k < NDIR; k += 1) {
      const th = (k / NDIR) * Math.PI * 2;
      const p = new P(Math.cos(th), Math.sin(th), 0).applyMatrix4(m);
      const s = proj(p.x, p.y, p.z);
      const dx = s.x - center.x;
      const dy = s.y - center.y;
      const dist = Math.hypot(dx, dy);
      maxDist = Math.max(maxDist, dist);
      dirs.push({ dx, dy, dist });
    }
    const half = Math.ceil(maxDist * FRV[FRV.length - 1] + 8);
    const x0 = Math.max(0, Math.round(center.x - half));
    const y0 = Math.max(0, Math.round(center.y - half));
    const clip = {
      x: x0, y: y0,
      width: Math.min(window.innerWidth - x0, half * 2),
      height: Math.min(window.innerHeight - y0, half * 2),
    };
    const cx = center.x - clip.x;
    const cy = center.y - clip.y;
    const pts = dirs.map((d) => FRV.map((f) => ({ x: cx + d.dx * f, y: cy + d.dy * f })));
    return { ok: true, clip, FR: FRV, pts, distPx: Math.round(maxDist) };
  }, { idx: i, FRV: FR });

  const showStains = (v) => page.evaluate((vis) => {
    window.__SCENE__.traverse((o) => { if (o && o.name === '油污/积水贴面(IM)') o.visible = vis; });
  }, v);

  // 浏览器内解码 PNG 并计算各采样点「有贴面 vs 无贴面」平均绝对色差 + 无贴面自噪声
  async function analyze(payload) {
    return page.evaluate(async (p) => {
      const load = async (b64) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = img.width;
        cv.height = img.height;
        const ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, img.width, img.height);
      };
      const A = await load(p.a);
      const B = await load(p.b);
      const C = await load(p.c);
      const W = A.width;
      const H = A.height;
      const px = (img, x, y) => {
        const ix = Math.max(0, Math.min(W - 1, Math.round(x)));
        const iy = Math.max(0, Math.min(H - 1, Math.round(y)));
        const o = (iy * W + ix) * 4;
        return [img.data[o], img.data[o + 1], img.data[o + 2]];
      };
      const diff3 = (i1, i2, x, y) => {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const c1 = px(i1, x + dx, y + dy);
            const c2 = px(i2, x + dx, y + dy);
            sum += (Math.abs(c1[0] - c2[0]) + Math.abs(c1[1] - c2[1]) + Math.abs(c1[2] - c2[2])) / 3;
          }
        }
        return sum / 9;
      };
      const prof = p.FR.map(() => 0);
      let noise = 0;
      let nNoise = 0;
      for (const dirPts of p.pts) {
        dirPts.forEach((pt, fi) => {
          prof[fi] += diff3(A, B, pt.x, pt.y) / p.pts.length;
          noise += diff3(B, C, pt.x, pt.y);
          nNoise += 1;
        });
      }
      noise = nNoise > 0 ? noise / nNoise : 0;
      return { prof, noise };
    }, payload);
  }

  const allOk = [];
  for (let i = 0; i < anchors.length; i += 1) {
    const a = anchors[i];
    const lay = await layout(i);
    ok(lay.ok === true, `#${i} ${a.station}/${a.kind} 相机就位并算出采样点`, lay.ok ? `边界 ${lay.distPx}px · clip ${lay.clip.width}×${lay.clip.height}` : '');
    if (!lay.ok) continue;
    await frames(6);
    const shotA = (await page.screenshot({ clip: lay.clip })).toString('base64');
    await showStains(false);
    await frames(6);
    const shotB = (await page.screenshot({ clip: lay.clip })).toString('base64');
    await frames(3);
    const shotC = (await page.screenshot({ clip: lay.clip })).toString('base64');
    await showStains(true);
    const res = await analyze({ a: shotA, b: shotB, c: shotC, FR, pts: lay.pts });
    const prof = res.prof.map((v) => Math.max(0, v - res.noise * 0.5));
    const idx = (f) => FR.indexOf(f);
    const peak = Math.max(...prof);
    const ratio = (f) => (peak > 0 ? prof[idx(f)] / peak : 0);
    // f50 = 最后一个 ≥50%×peak 的 f（限 f≤0.95）；f05 = 其后首个 ≤5%×peak 的 f（找不到取末端）
    let k50 = -1;
    for (let k = 0; k < FR.length && FR[k] <= 0.95 + 1e-9; k += 1) if (prof[k] >= 0.5 * peak) k50 = k;
    let k05 = FR.length - 1;
    if (k50 >= 0) {
      for (let k = k50 + 1; k < FR.length; k += 1) if (prof[k] <= 0.05 * peak) { k05 = k; break; }
    }
    const f50 = k50 >= 0 ? FR[k50] : NaN;
    const f05 = FR[k05];
    const band = k50 >= 0 ? f05 - f50 : 0;
    console.log(`    #${i} 剖面: ${FR.map((f, k) => `${f}:${prof[k].toFixed(1)}`).join(' ')} · noise=${res.noise.toFixed(2)} · peak=${peak.toFixed(1)}`);
    const c1 = peak >= 1.5;
    const c2 = prof[idx(0.45)] >= 1.0;
    const c3 = ratio(0.85) <= 0.25;
    const c4 = ratio(0.90) <= 0.20;
    const c5 = prof[idx(0.95)] <= 0.6 && prof[idx(1.0)] <= 0.4 && prof[idx(1.05)] <= 0.3;
    const c6 = k50 >= 0 && band >= 0.12 - 1e-9;
    ok(c1, `#${i} 贴面信号可见（峰 ≥ 1.5/255）`, peak.toFixed(2));
    ok(c2, `#${i} f=0.45 中段仍可见（绝对差 ≥ 1.0/255）`, prof[idx(0.45)].toFixed(2));
    ok(c3, `#${i} f=0.85 外沿已衰减（≤0.25×峰）`, ratio(0.85).toFixed(3));
    ok(c4, `#${i} f=0.90 更外沿接近归零（≤0.20×峰）`, ratio(0.90).toFixed(3));
    ok(c5, `#${i} 边界环归零（f=0.95/1.0/1.05 绝对差 ≤0.6/0.4/0.3）`,
      `${prof[idx(0.95)].toFixed(2)} / ${prof[idx(1.0)].toFixed(2)} / ${prof[idx(1.05)].toFixed(2)}`);
    ok(c6, `#${i} 过渡带 f05−f50 ≥ 0.12（50%→5% 峰值的径向跨度）`, `${band.toFixed(2)} (f50=${f50}, f05=${f05}, peak=${peak.toFixed(1)})`);
    allOk.push(c1 && c2 && c3 && c4 && c5 && c6);
  }
  ok(allOk.length === 5 && allOk.every(Boolean), '5 个实例逐个通过柔边剖面判据', `${allOk.filter(Boolean).length}/5`);
  ok(errors.length === 0, '全程 0 个 PAGEERROR', errors.slice(0, 2).join(' | '));
} finally {
  await browser.close();
}

console.log(`\n[probe-floor-stain-soft-edge] 通过 ${pass} / 失败 ${failed}`);
if (failed > 0) process.exit(1);
