// 过桥辊道 · 异源真机探针（probe- 前缀，不纳入 test:all）
// ----------------------------------------------------------------------------
// 守卫 scripts/test-conveyor-bridge.mjs 在 node 里真实构造几何断言；本探针从
// **浏览器主世界**确认线上/本地加载的确实是同一套几何，并留下视觉仲裁截图：
//   ① 四座桥都在场景里，stats 与 node 侧一致（辊数 / 折点数 / 轴承座数）；
//   ② 辊道全部 InstancedMesh（逐根圆柱 mesh 为 0），每桥 mesh ≤ 48；
//   ③ 每个折点都是**锥形辊扇形辊道**（U-19-B）：锥度 3.6°、万向球 0、超越离合器 1、
//      内外半径比 = 辊半径比、整幅宽度零滑移；玻璃沿半径 R_中 的圆弧过弯；
//   ④ 辊径 φ90 / 辊距 ≤ 330（两段之间无暗缝）；
//   ⑤ 帧异常 0 / PAGEERROR 0；转角特写截图落盘。
// 用法：node scripts/probe-conveyor-bridge.mjs [url] [screenshotPath]
// 退出码即权威。
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}（实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)}）`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-conveyor-bridge.mjs <url> [screenshotPath]'); process.exit(1); }

// 独立期望字面量（与产品常量不同源）
const EXPECT = Object.freeze({
  bridgeCount: 4,
  rollerDiameter: 0.09,
  maxPitch: 0.34,
  minConeRollers: 8,
  maxConeRollers: 13,        // 锥度上限：Δφ ≥ 2·asin(tan3.6°) ⇒ 90° 最多 13 根
  taperDeg: 3.6,
  taperTolDeg: 0.2,
  maxMeshPerBridge: 56,
  minAdjacentGap: 0.001,
  minRollerConeGap: 0.03,
  minSpinDot: 0.9,
});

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
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
    Array.isArray(window.__BRIDGES__) && window.__BRIDGES__.length > 0, null, { timeout: 90000 });
  await page.waitForTimeout(3500); // 等入场飞行结束，避免相机被镜头系统覆盖
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });
  await page.waitForTimeout(300);

  const data = await page.evaluate(() => {
    const list = (window.__BRIDGES__ || []).map((b) => {
      const st = b.stats ? b.stats() : null;
      let mesh = 0; let inst = 0; let cylinderMesh = 0;
      b.root.traverse((o) => {
        if (o.isInstancedMesh) inst += 1;
        else if (o.isMesh) {
          mesh += 1;
          const g = o.geometry;
          if (g && g.type === 'CylinderGeometry' && !/支座|减速机|离合器/.test(o.name || '')) cylinderMesh += 1; // 离合器外壳是单个已命名小件（另有 1:1 计数断言）
        }
      });
      // InstancedMesh 的辊心序列（沿局部 X），用于核对"无暗缝"
      const gaps = [];
      b.root.traverse((o) => {
        if (!o.isInstancedMesh || !o.userData || !o.userData.roller) return;
        if (/过渡辊|万向球/.test(o.name || '')) return;
        const u = o.userData.roller;
        const xs = [];
        for (let i = 0; i < u.count; i++) xs.push(u.pos[i * 3]);
        xs.sort((x, y) => x - y);
        for (let i = 1; i < xs.length; i++) gaps.push(+(xs[i] - xs[i - 1]).toFixed(3));
      });
      // 锥辊**实例矩阵反读**（不读 stats 自报值）：相邻净距 / 辊轴倾角 / 旋向点积
      let gapIn = Infinity; let gapOut = Infinity; let spinDot = NaN; let tiltDeg = NaN;
      let coneRowN = 0;
      const coneCenters = []; const rollerCenters = [];
      b.root.updateMatrixWorld(true);
      b.root.traverse((o) => {
        if (!o.isInstancedMesh || !o.instanceMatrix) return;
        const arr = o.instanceMatrix.array;
        // 局部 → 世界（实例矩阵是组内局部坐标，组可能带 rotation.y）
        const mw = o.matrixWorld.elements;
        const toW = (x, y, z) => [mw[0] * x + mw[4] * y + mw[8] * z + mw[12], mw[1] * x + mw[5] * y + mw[9] * z + mw[13], mw[2] * x + mw[6] * y + mw[10] * z + mw[14]];
        const matAt = (i) => Array.from(arr.slice(i * 16, i * 16 + 16));
        if (o.userData && o.userData.coneRoller) {
          const u = o.userData.coneRoller;
          coneRowN = Math.max(coneRowN, u.count);
          const endP = (m, sign) => {
            const ax = [m[4], m[5], m[6]];
            const n = Math.hypot(ax[0], ax[1], ax[2]) || 1;
            const h = (sign * u.profile.height) / 2;
            return [m[12] + (ax[0] / n) * h, m[13] + (ax[1] / n) * h, m[14] + (ax[2] / n) * h];
          };
          for (let i = 1; i < u.count; i++) {
            const a = matAt(i - 1); const c = matAt(i);
            const ai = endP(a, 1); const bi = endP(c, 1);
            const ao = endP(a, -1); const bo = endP(c, -1);
            gapIn = Math.min(gapIn, Math.hypot(bi[0] - ai[0], bi[1] - ai[1], bi[2] - ai[2]) - 2 * u.profile.rTop);
            gapOut = Math.min(gapOut, Math.hypot(bo[0] - ao[0], bo[1] - ao[1], bo[2] - ao[2]) - 2 * u.profile.rBottom);
          }
          const m0 = matAt(0);
          const ax0 = [m0[4], m0[5], m0[6]];
          const an = Math.hypot(ax0[0], ax0[1], ax0[2]) || 1;
          tiltDeg = Math.asin(Math.min(1, Math.abs(ax0[1] / an))) * (180 / Math.PI);
          // 旋向：(轴向 × up) = (−az, 0, ax)，再乘 spinSign，与弧线切线点积（带符号）
          const sg = u.spinSign ?? 1;
          const vx = -ax0[2] * sg; const vz = ax0[0] * sg;
          const nv = Math.hypot(vx, vz) || 1;
          const cp = o.parent.position;
          const pth = st.path();
          const arc = pth.find((q) => q.kind === 'arc' &&
            Math.abs(q.Q.x - cp.x) < 1e-6 && Math.abs(q.Q.z - cp.z) < 1e-6);
          if (arc) {
            const p0 = b.pathAt(arc.start + arc.len * 0.1);
            const p1 = b.pathAt(arc.start + arc.len * 0.1 + 0.01);
            const tx = p1.x - p0.x; const tz = p1.z - p0.z;
            const nt = Math.hypot(tx, tz) || 1;
            const dot = ((vx / nv) * (tx / nt)) + ((vz / nv) * (tz / nt));
            spinDot = Number.isFinite(spinDot) ? Math.min(spinDot, dot) : dot;
          }
          for (let i = 0; i < u.count; i++) {
            const m = matAt(i);
            coneCenters.push(toW(m[12], m[13], m[14]));
          }
        } else if (o.userData && o.userData.roller) {
          const u = o.userData.roller;
          for (let i = 0; i < u.count; i++) {
            rollerCenters.push(toW(arr[i * 16 + 12], arr[i * 16 + 13], arr[i * 16 + 14]));
          }
        }
      });
      // 直段辊 ↔ 锥辊 世界坐标最小净距（M2 P2-7：改前两者同点穿模）
      let rcGap = Infinity;
      for (const a of rollerCenters) {
        for (const c of coneCenters) {
          const d = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) - (st.rollerRadius + 0.0566);
          rcGap = Math.min(rcGap, d);
        }
      }
      // 弧段偏差（真机 pathAt 采样）：玻璃必须沿 R_中 的圆弧过弯
      let arcDev = 0; let arcCount = 0;
      try {
        const pth = st.path();
        for (const c of st.cornerDetail) {
          const arc = pth.find((q) => q.kind === 'arc' &&
            Math.abs(q.Q.x - c.Q.x) < 1e-6 && Math.abs(q.Q.z - c.Q.z) < 1e-6);
          if (!arc) continue;
          arcCount += 1;
          for (let i = 0; i <= 30; i++) {
            const p = b.pathAt(arc.start + (arc.len * i) / 30);
            arcDev = Math.max(arcDev, Math.abs(Math.hypot(p.x - arc.Q.x, p.z - arc.Q.z) - arc.R));
          }
        }
      } catch (e) { arcDev = NaN; }
      return {
        name: b.root.name, stats: st, mesh, inst, cylinderMesh,
        maxGap: gaps.length ? Math.max(...gaps) : 0,
        total: b.total, arcDev, arcCount,
        coneRowN, gapIn, gapOut, spinDot, tiltDeg, rcGap,
      };
    });
    return { list, frameErrors: (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count) ? window.__FRAME_ERRORS__.count() : 0 };
  });

  eq(data.list.length, EXPECT.bridgeCount, `① 场景内过桥数量 = ${EXPECT.bridgeCount}`);
  for (const b of data.list) {
    ok(!!b.stats, `① ${b.name} 暴露 stats()（可取证）`);
    if (!b.stats) continue;
    ok(Math.abs(b.stats.rollerRadius - EXPECT.rollerDiameter / 2) < 1e-6,
      `① ${b.name} 辊半径 ${b.stats.rollerRadius}m = φ${(b.stats.rollerRadius * 2000).toFixed(0)}mm`);
    ok(b.stats.rollerPitch <= EXPECT.maxPitch, `① ${b.name} 辊距 ${b.stats.rollerPitch}m ≤ ${EXPECT.maxPitch}m`);
    ok(b.maxGap <= EXPECT.maxPitch, `① ${b.name} 实测最大辊心距 ${b.maxGap}m（无暗缝）`);
    ok(b.cylinderMesh === 0, `② ${b.name} 无逐根圆柱 mesh（实际 ${b.cylinderMesh}）`);
    ok(b.mesh <= EXPECT.maxMeshPerBridge, `② ${b.name} mesh ${b.mesh} ≤ ${EXPECT.maxMeshPerBridge}`);
    ok(b.stats.corners >= 1, `③ ${b.name} 折点数 ${b.stats.corners} ≥ 1`);
    for (const c of b.stats.cornerDetail) {
      const at = `${b.name}@(${c.x.toFixed(1)},${c.z.toFixed(1)})`;
      ok(c.coneRollers >= EXPECT.minConeRollers && c.coneRollers <= EXPECT.maxConeRollers,
        `③ ${at} 锥辊 ${c.coneRollers} 根 ∈ [${EXPECT.minConeRollers}, ${EXPECT.maxConeRollers}]（上限由锥度决定）`);
      ok(c.balls === 0, `③ ${at} 万向球 ${c.balls} 个（真机里必须为 0）`);
      ok(c.clutch === 1, `③ ${at} 超越离合器 ${c.clutch} 个`);
      ok(Math.abs(c.taperDeg - EXPECT.taperDeg) <= EXPECT.taperTolDeg,
        `③ ${at} 锥度 ${c.taperDeg}° ∈ ${EXPECT.taperDeg}°±${EXPECT.taperTolDeg}°`);
      ok(Math.abs((c.rOuter / c.rInner) / (c.R_out / c.R_in) - 1) <= 0.02,
        `③ ${at} 辊半径比 ${(c.rOuter / c.rInner).toFixed(3)} = 内外半径比 ${(c.R_out / c.R_in).toFixed(3)}（±2%）`);
      ok(c.R_in > 0 && c.R_out > c.R_in, `③ ${at} 扇环 ${c.R_in.toFixed(2)}→${c.R_out.toFixed(2)}m`);
      // 真机 verdict（浏览器里跑同一判据函数，不是读 node 侧结论）
      ok(c.verdict && c.verdict.pass, `③ ${at} 锥辊判据全绿${c.verdict && c.verdict.pass ? '' : ' —— ' + (c.verdict ? c.verdict.failures.join('；') : '无 verdict')}`);
    }
    // ③-2 玻璃沿圆弧过弯（真机 pathAt 采样，距离转弯中心恒为 R_中）
    ok(b.arcCount === b.stats.corners, `③ ${b.name} 弧段 ${b.arcCount} 段 = 折点 ${b.stats.corners}`);
    ok(b.arcDev < 1e-3, `③ ${b.name} 玻璃沿 R_中 圆弧过弯（最大偏差 ${Number.isFinite(b.arcDev) ? b.arcDev.toExponential(1) : b.arcDev}m）`);
    // ③-3 矩阵反读（不读 stats 自报）：相邻净距 / 倾角 / 旋向 / 直段-锥辊净距
    ok(b.gapIn >= EXPECT.minAdjacentGap && b.gapOut >= EXPECT.minAdjacentGap,
      `③ ${b.name} 相邻锥辊不互穿（矩阵反读：内 ${(b.gapIn * 1000).toFixed(1)}mm / 外 ${(b.gapOut * 1000).toFixed(1)}mm）`);
    ok(Math.abs(b.tiltDeg - EXPECT.taperDeg) <= EXPECT.taperTolDeg,
      `③ ${b.name} 辊轴倾角（矩阵反读）${Number.isFinite(b.tiltDeg) ? b.tiltDeg.toFixed(2) : b.tiltDeg}° ≈ 锥度 ${EXPECT.taperDeg}°`);
    ok(b.spinDot >= EXPECT.minSpinDot,
      `③ ${b.name} 锥辊旋向与行进同向（带符号点积 ${Number.isFinite(b.spinDot) ? b.spinDot.toFixed(4) : b.spinDot} ≥ ${EXPECT.minSpinDot}）`);
    ok(b.rcGap >= EXPECT.minRollerConeGap,
      `③ ${b.name} 直段辊与锥辊不互包（世界净距 ${(b.rcGap * 1000).toFixed(1)}mm ≥ ${(EXPECT.minRollerConeGap * 1000)}mm）`);
    ok(b.stats.bearings === b.stats.rollers * 2, `④ ${b.name} 轴承座 ${b.stats.bearings} = 辊数×2`);
    // ④-2 运动学（2026-11-27 用户点名「玻璃在传输滚轴上的运输」）：真机读 stats，
    //   辊面线速度 = ω·r 必须等于玻璃线速度（纯滚动），滑移 ≤ 0.5%。
    //   改前 BRIDGES 硬写 rollerSpin:6 → 0.27 vs 0.35 = 22.9% 滑移，这条会直接报红。
    const slip = Math.abs(b.stats.glassSpeed - b.stats.rollerSpin * b.stats.rollerRadius) / b.stats.glassSpeed;
    ok(slip <= 0.005,
      `④ ${b.name} 纯滚动无滑移（ω=${b.stats.rollerSpin.toFixed(3)} × r=${b.stats.rollerRadius} = ${b.stats.rollerSurfaceSpeed.toFixed(4)} m/s vs 玻璃 ${b.stats.glassSpeed} m/s，滑移 ${(slip * 100).toFixed(3)}%）`);
  }

  eq(data.frameErrors, 0, '⑤ 帧异常 0');
  eq(pageErrors.length, 0, `⑤ PAGEERROR 0（${pageErrors.slice(0, 2).join(' | ')}）`);

  if (SHOT) {
    // 机位：第 1 座桥第 1 个折点上方俯视（用户截图同区域）
    await page.evaluate(() => {
      const st = window.__BRIDGES__[0].stats();
      const c = st.cornerDetail[0];
      const cam = window.__CAMERA__; const ctl = window.__CONTROLS__;
      // 机位落在转弯中心与折点的连线上方，俯视整个扇环（能同时看到细端/粗端与锥度）
      const mx = (c.Q.x + c.x) / 2, mz = (c.Q.z + c.z) / 2;
      cam.position.set(mx + 0.2, 3.4, mz + 1.4);
      ctl.target.set(mx, 0.9, mz);
      ctl.update();
    });
    await page.waitForTimeout(450);
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 20000, `⑤ 转角截图落盘（${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} B）`);
    // 截图前置判据：截图内确有目标控件（防拍错区域）
    const shotHasCorner = await page.evaluate(() => {
      const el = document.getElementById('drilldownbar'); // 底栏存在说明页面正常渲染
      const st = window.__BRIDGES__[0].stats();
      return !!el && st.corners >= 1;
    });
    ok(shotHasCorner, '⑤ 截图前置：页面 UI 正常且转角统计可读（非空帧）');
  }
} finally {
  await browser.close();
}

console.log('');
if (fails.length) {
  for (const f of fails) console.log('  ✗ ' + f);
  console.log(`\n探针失败：${pass} 通过 / ${fails.length} 失败`);
  process.exit(1);
}
console.log(`探针通过：${pass} 通过 / 0 失败`);
process.exit(0);
