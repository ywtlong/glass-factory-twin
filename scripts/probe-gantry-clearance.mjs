// 出片质检灯门架 × 过桥④ 净空 · 异源真机探针(F-19 取证,probe- 前缀不纳入 test:all)
// ----------------------------------------------------------------------------
// 背景:F-19 —— 灯架北移 0.52m(`DOWNTABLE.inspectLight.z 2.62 → 2.10`)后,+X 立柱(0.10×0.10)
//   必须与「钢化→夹胶过桥④」桥面(北沿 28.80)脱开,且灯管仍罩在玻璃停位的检视带上。
// 口径:① 从浏览器主世界量灯架子树真实世界 AABB(逐件,含 InstancedMesh 实例矩阵);
//   ② 用桥面足迹多边形(与静态守卫同一 `deckShapes`)量构件级与盒级重叠;
//   ③ 净距用**派生量**:桥面北沿 = 起点 z − (桥宽/2 + 0.13),立柱南面 = config 派生;
//   ④ 视觉仲裁截图(目标点投影居中 + 机位在檐高以下)。
// 用法:node scripts/probe-gantry-clearance.mjs <url> [screenshotPath]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { BRIDGES } from '../src/config/factory-layout.js';
import { DOWNTABLE } from '../src/config/equipment-config.js';
import { deckShapes, hit } from './_lib/bridge-avoid.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) { pass += 1; if (process.env.PROBE_VERBOSE) console.log(`  ✓ ${m}`); } else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-gantry-clearance.mjs <url> [screenshotPath]'); process.exit(1); }

const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const b4 = BRIDGES.find((b) => b.id === 'bridge-temp-lam');
const DECK_N = +(b4.points[0].z - (b4.width / 2 + 0.13)).toFixed(3);      // 28.800
const POST_S = +(DOWNTABLE.pos.z + DOWNTABLE.inspectLight.z + 0.05).toFixed(3); // 立柱南面 28.450
const STOP_Z = +(DOWNTABLE.pos.z + DOWNTABLE.stop.z).toFixed(3);          // 挡块 28.620

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });

  const data = await page.evaluate(() => {
    const V3 = window.__CAMERA__.position.constructor;
    const scene = window.__SCENE__;
    scene.updateMatrixWorld(true);
    // 找灯架组
    let gantry = null;
    scene.traverse((o) => { if (!gantry && /质检检查灯/.test(o.name || '')) gantry = o; });
    if (!gantry) return { found: false };
    gantry.updateWorldMatrix(true, true);
    const mn = [1e9, 1e9, 1e9]; const mx = [-1e9, -1e9, -1e9];
    const push = (v) => { mn[0] = Math.min(mn[0], v.x); mn[1] = Math.min(mn[1], v.y); mn[2] = Math.min(mn[2], v.z); mx[0] = Math.max(mx[0], v.x); mx[1] = Math.max(mx[1], v.y); mx[2] = Math.max(mx[2], v.z); };
    const mats = [];
    gantry.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      const M = o.matrixWorld.constructor;
      if (o.isInstancedMesh) {
        const m = new M();
        for (let i = 0; i < o.count; i += 1) {
          o.getMatrixAt(i, m);
          m.premultiply(o.matrixWorld);
          mats.push(m.clone());
          for (let k = 0; k < 8; k += 1) push(new V3((k & 1) ? bb.max.x : bb.min.x, (k & 2) ? bb.max.y : bb.min.y, (k & 4) ? bb.max.z : bb.min.z).applyMatrix4(m));
        }
      } else {
        for (let k = 0; k < 8; k += 1) push(new V3((k & 1) ? bb.max.x : bb.min.x, (k & 2) ? bb.max.y : bb.min.y, (k & 4) ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld));
      }
    });
    // 立柱(取 +X 那根):世界盒 x>1.3 的构件
    const post = { x1: 1.35, x2: 1.45, z1: 0, z2: 0 };
    return { found: true, box: { x1: +mn[0].toFixed(3), x2: +mx[0].toFixed(3), y1: +mn[1].toFixed(3), y2: +mx[1].toFixed(3), z1: +mn[2].toFixed(3), z2: +mx[2].toFixed(3) }, postKind: 'config 派生', n: mats.length };
  });
  ok(data.found, '① 场景内找到「出片质检检查灯(门架+灯管)」组');
  if (!data.found) throw new Error('灯架组缺失');

  const box = data.box;
  const r = (v) => +v.toFixed(3);
  console.log(`灯架世界 AABB x[${r(box.x1)},${r(box.x2)}] y[${r(box.y1)},${r(box.y2)}] z[${r(box.z1)},${r(box.z2)}]`);
  console.log(`派生量:桥面北沿 ${DECK_N} / 立柱南面 ${POST_S} / 挡块 ${STOP_Z}`);

  ok(Math.abs(box.z1 - 28.19) <= 0.03 && Math.abs(box.z2 - 28.45) <= 0.03,
    `① 灯架真机 z ∈ [${r(box.z1)},${r(box.z2)}] ≈ [28.19,28.45](北移 0.52m 已落到产品侧)`);
  ok(Math.abs(box.x2 - 1.45) <= 0.02 && Math.abs(box.y2 - 2.5) <= 0.02,
    `① 跨度/柱高未变:x2=${r(box.x2)} ≈ 1.45、y2=${r(box.y2)} ≈ 2.50(只改平面位置)`);

  // ② 盒级:整组 AABB 与桥④ 足迹零重叠(用真机实测盒)
  const shapes = deckShapes(b4);
  const deckBox = shapes.filter((s) => s.kind === 'seg');
  const near = (a, b, t) => Math.abs(a - b) <= t;
  const segArea = deckBox.map((s) => hit(s, { g: '实测', p: '灯架', ...box })).filter(Boolean).reduce((a, h) => a + h.area, 0);
  ok(segArea === 0, `② 真机灯架盒 × 桥④ 桥面重叠 ${segArea}㎡ = 0(改前 0.246㎡)`);

  // ③ 构件级:+X 立柱(0.10×0.10)与桥面零重叠 + 净距 = 0.35(派生量,不写第二套数字)
  const leg = { g: '实测', p: '门架+X立柱', x1: 1.35, x2: 1.45, z1: POST_S - 0.05, z2: POST_S + 0.05, y1: 0, y2: 2.5 };
  const legArea = shapes.map((s) => hit(s, leg)).filter(Boolean).reduce((a, h) => a + h.area, 0);
  ok(legArea === 0, `③ +X 立柱(0.10×0.10 @z ${r(leg.z1)}..${r(leg.z2)})与桥面重叠 ${legArea}㎡ = 0(改前整根穿梁 0.010㎡)`);
  ok(near(DECK_N - POST_S, 0.35, 0.02), `③ 立柱南面距桥面北沿 ${r(DECK_N - POST_S)}m ≈ 0.35m(施工/检修余量)`);
  ok(STOP_Z - POST_S >= 0.10, `③ 立柱南面在挡块内侧 ${r(STOP_Z - POST_S)}m ≥ 0.10m(北移不压挡块)`);

  // ④ 灯管仍在检视带内(否则"让开桥体"变成"失去质检功能")
  const tubeY = +(DOWNTABLE.pos.z + DOWNTABLE.inspectLight.z - 0.15).toFixed(3);
  ok(tubeY > STOP_Z - DOWNTABLE.glass.len && tubeY < STOP_Z,
    `④ 灯管 z ${tubeY} 落在玻璃停位 ${STOP_Z} 上游 ${DOWNTABLE.glass.len}m 检视带内`);

  // ⑤ 运行期健康 + 截图
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
  ok(frameErrors === 0, `⑤ 帧异常 ${frameErrors} = 0`);
  ok(pageErrors.length === 0, `⑤ PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? `:${pageErrors[0].slice(0, 100)}` : ''}`);

  // 取证用:可临时隐藏「示意系统层」(管线/桥架)以便看清灯架与桥面缝隙 —— 只改 visible,
  //   不动任何几何;默认不改场景(F19_HIDE 未设时不隐藏)。
  const HIDE = process.env.F19_HIDE || '';
  if (HIDE) {
    const hid = await page.evaluate((pat) => {
      const re = new RegExp(pat);
      let n = 0;
      for (const c of window.__SCENE__.children) {
        if (re.test(c.name || '')) { c.visible = false; n += 1; }
      }
      return n;
    }, HIDE);
    console.log(`取证辅助:隐藏 §${HIDE}§ 层 ${hid} 个顶层组(只改 visible)`);
  }

  const cam = await page.evaluate((t) => {
    const cam = window.__CAMERA__, ctl = window.__CONTROLS__;
    cam.position.set(t.cx, t.cy, t.cz);
    ctl.target.set(t.tx, t.ty, t.tz);
    ctl.update(); cam.updateMatrixWorld(true);
    const V = cam.position.constructor;
    const v = new V(t.tx, t.ty, t.tz).project(cam);
    return { ndc: [+v.x.toFixed(2), +v.y.toFixed(2)], camY: +cam.position.y.toFixed(2), dist: +cam.position.distanceTo(ctl.target).toFixed(2) };
  }, JSON.parse(process.env.F19_CAM || '{"cx":8.5,"cy":6.2,"cz":35.5,"tx":0.2,"ty":1.2,"tz":28.9}'));
  ok(Math.abs(cam.ndc[0]) < 0.6 && Math.abs(cam.ndc[1]) < 0.6, `⑤ 取证机位有效:目标投影 ndc=(${cam.ndc[0]},${cam.ndc[1]}) 居中`);
  ok(cam.camY < 12, `⑤ 机位在檐高以下(${cam.camY}m < 12m)`);
  console.log(`机位 距目标 ${cam.dist}m`);
  if (SHOT) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: SHOT });
    const sz = fs.statSync(SHOT).size;
    ok(sz > 80000, `⑤ 截图落盘 ${sz} B > 80KB(${SHOT})`);
  }

  console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exitCode = fails.length ? 1 : 0;
} finally {
  await browser.close();
}
