// U-18a 均质炉落位真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 背景:2026-12-02 U-18a 把均质炉由 (10.5,30.5) 北迁至 (10.5,17.0),让开「钢化→夹胶过桥④」
//   东行段桥面。静态守卫(test-coord-consistency ③)只按**配置几何**判方位/脱开量,判不到
//   ① 厂房结构柱(钢结构厂房 InstancedMesh,不在设备构件基线里)② 炉门是否真的贴在炉门口
//   ③ 与真机实测构件的实际干涉。本探针从浏览器主世界量取,补这三类盲区。
// 用法: node scripts/probe-furnace-siting.mjs <url> [shot.png]
// 退出码即权威。
import fs from 'node:fs';
import { createRequire } from 'node:module';
// U-18b:桥④ 改道后东行段桥面北沿不再是写死的 28.5 —— 由配置点列 + 桥面半宽派生(同一事实源)。
import { BRIDGES } from '../src/config/factory-layout.js';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2];
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-furnace-siting.mjs <url> [shot.png]'); process.exit(1); }
const FIX = JSON.parse(fs.readFileSync(new URL('./_lib/bridge-obstacles.json', import.meta.url), 'utf8'));

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__HST__, null, { timeout: 90000 });
  await page.waitForTimeout(3500);
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });

  const lamBridge = BRIDGES.find((b) => b.id === 'bridge-temp-lam');
  const DECK_N = +(lamBridge.points[0].z - (lamBridge.width / 2 + 0.13)).toFixed(2);   // 28.80
  const data = await page.evaluate((args) => {
    const fixBoxes = args.fixBoxes;   // playwright 只允许 1 个序列化参数 → 打包传
    const DECK_N = args.deckN;
    const V3 = window.__CAMERA__.position.constructor;
    const M4 = window.__CAMERA__.matrixWorld.constructor;
    const scene = window.__SCENE__;
    scene.updateMatrixWorld(true);
    const meshBox = (o, m4) => {
      const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < 8; i++) {
        const v = new V3((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).applyMatrix4(m4);
        mn[0] = Math.min(mn[0], v.x); mn[1] = Math.min(mn[1], v.y); mn[2] = Math.min(mn[2], v.z);
        mx[0] = Math.max(mx[0], v.x); mx[1] = Math.max(mx[1], v.y); mx[2] = Math.max(mx[2], v.z);
      }
      return { x1: +mn[0].toFixed(2), x2: +mx[0].toFixed(2), y1: +mn[1].toFixed(2), y2: +mx[1].toFixed(2), z1: +mn[2].toFixed(2), z2: +mx[2].toFixed(2) };
    };
    const union = (list) => list.reduce((u, b) => ({ x1: Math.min(u.x1, b.x1), x2: Math.max(u.x2, b.x2), y1: Math.min(u.y1, b.y1), y2: Math.max(u.y2, b.y2), z1: Math.min(u.z1, b.z1), z2: Math.max(u.z2, b.z2) }), { x1: 1e9, x2: -1e9, y1: 1e9, y2: -1e9, z1: 1e9, z2: -1e9 });
    // ① 炉体各组
    let root = null;
    scene.traverse((x) => { if (!root && x.isGroup && x.name === '钢化玻璃均质炉') root = x; });
    const groups = {};
    root.traverse((x) => { if (x.isGroup && x.parent === root) groups[x.name] = x; });
    const boxOfGroup = (g) => { const l = []; g.traverse((m) => { if (m.isMesh && m.geometry && !m.isInstancedMesh) l.push(meshBox(m, m.matrixWorld)); }); return union(l); };
    const env = boxOfGroup(root);
    const body = boxOfGroup(groups['均质炉炉体(集装箱式)']);
    const door = boxOfGroup(groups['电动平移炉门(端头)']);
    // ② 结构柱(钢结构厂房内 0.5×0.5×全高 构件)
    const cols = [];
    let shell = null;
    scene.traverse((o) => { if (!shell && o.name === '钢结构厂房') shell = o; });
    shell.updateMatrixWorld(true);
    shell.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const im = new M4();
      const push = (m4) => {
        const b = meshBox(o, m4);
        if (b.x2 - b.x1 < 1.2 && b.z2 - b.z1 < 1.2 && b.y2 - b.y1 > 8) cols.push(b);
      };
      if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); push(new M4().multiplyMatrices(o.matrixWorld, im)); } } else push(o.matrixWorld);
    });
    // ③ 基线构件(剔除均质炉自身)中与炉包络 x/z 重叠的(逐件真机盒不在本探针重测范围)
    const outside = fixBoxes.filter((b) => b.g !== '钢化玻璃均质炉');
    const hit = (a, b) => Math.min(a.x2, b.x2) > Math.max(a.x1, b.x1) && Math.min(a.z2, b.z2) > Math.max(a.z1, b.z1);
    const baseHits = outside.filter((b) => hit(env, b)).map((b) => `${b.g}/${b.p || '-'}`);
    const westParts = outside.filter((b) => b.z2 > env.z1 && b.z1 < env.z2 && b.x2 <= env.x1);
    const west = westParts.length ? Math.min(...westParts.map((b) => env.x1 - b.x2)) : Infinity;
    const westWho = westParts.sort((a, b) => (env.x1 - b.x2) - (env.x1 - a.x2))[0];
    const southParts = outside.filter((b) => b.x2 > env.x1 && b.x1 < env.x2 && b.z1 >= env.z2);
    const south = southParts.length ? Math.min(...southParts.map((b) => b.z1 - env.z2)) : Infinity;
    // ④ 桥④ 东行段桥面北沿(DECK_N,由配置派生:起点 z − 桥面半宽 0.93)与炉包络脱开
    const deckGap = DECK_N - env.z2;
    // ⑤ 炉门:门板必须在炉体西端面处(开门时沿 +X 滑入),不得西偏
    const doorGapToBody = +(door.x1 - (body.x1 - 0.6)).toFixed(2);
    const cam = window.__CAMERA__, ctl = window.__CONTROLS__;
    cam.position.set(-1.0, 10.5, 4.0);
    ctl.target.set(10.5, 1.4, 17.0);
    ctl.update(); cam.updateMatrixWorld(true);
    const proj = new V3(10.5, 1.4, 17.0).project(cam);
    return { env, body, door, cols, baseHits, west: +west.toFixed(2), westWho: westWho && `${westWho.g}/${westWho.p}`, south: +south.toFixed(2), deckGap: +deckGap.toFixed(2), doorGapToBody, ndc: [+proj.x.toFixed(2), +proj.y.toFixed(2)], camY: cam.position.y };
  }, { fixBoxes: FIX.boxes, deckN: DECK_N });

  const r = (v) => +v.toFixed(2);
  console.log(`炉包络 x[${r(data.env.x1)},${r(data.env.x2)}] y[${r(data.env.y1)},${r(data.env.y2)}] z[${r(data.env.z1)},${r(data.env.z2)}]`);
  console.log(`炉体 x[${r(data.body.x1)},${r(data.body.x2)}] z[${r(data.body.z1)},${r(data.body.z2)}] / 门板 x[${r(data.door.x1)},${r(data.door.x2)}]`);

  // ① 结构柱零重叠 + 净距
  const colHits = data.cols.filter((c) => Math.min(data.env.x2, c.x2) > Math.max(data.env.x1, c.x1) && Math.min(data.env.z2, c.z2) > Math.max(data.env.z1, c.z1));
  ok(colHits.length === 0, `① 炉包络内含结构柱 ${colHits.length} 根(应为 0;柱 ${data.cols.length} 根已枚举)`);
  const colGap = Math.min(...data.cols.map((c) => Math.hypot(Math.max(0, Math.max(data.env.x1 - c.x2, c.x1 - data.env.x2)), Math.max(0, Math.max(data.env.z1 - c.z2, c.z1 - data.env.z2)))).filter((v) => v > 0.01));
  ok(colGap >= 1.0, `① 炉包络到最近结构柱 ${r(colGap)}m ≥ 1.0m(检修/避让)`);

  // ② 与设备构件基线零重叠
  ok(data.baseHits.length === 0, `② 炉包络与设备构件基线零重叠(命中 ${data.baseHits.length}${data.baseHits.length ? `:${data.baseHits.slice(0, 4).join('、')}` : ''})`);

  // ③ 西/南通道
  ok(data.west >= 1.0 && data.west < 4.0, `③ 西侧取放通道 ${data.west}m ∈ [1.0,4.0](${data.westWho})`);
  ok(data.south >= 2.0 && data.south < 6.0, `③ 南侧检修通道 ${data.south}m ∈ [2.0,6.0]`);

  // ④ 桥④ 桥面脱开
  ok(data.deckGap >= 8.0, `④ 炉包络南缘到桥④ 桥面北沿 ${data.deckGap}m ≥ 8.0m(桥面不再穿炉)`);

  // ⑤ 炉门贴合(不西偏):门板西缘与炉体西立面之差 ∈ [-0.1, 0.8]
  ok(data.doorGapToBody >= -0.1 && data.doorGapToBody <= 0.8, `⑤ 门板相对炉体西立面偏移 ${data.doorGapToBody}m ∈ [-0.1,0.8](门贴在炉门口,不再悬在炉西 3.6m 外)`);

  // ⑥ 运行期健康 + 截图
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
  ok(frameErrors === 0, `⑥ 帧异常 ${frameErrors} = 0`);
  ok(pageErrors.length === 0, `⑥ PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? `:${pageErrors[0].slice(0, 100)}` : ''}`);
  ok(Math.abs(data.ndc[0]) < 0.6 && Math.abs(data.ndc[1]) < 0.6, `⑥ 取证机位有效:目标投影 ndc=(${data.ndc[0]},${data.ndc[1]}) 在视口中央`);
  ok(data.camY < 12, `⑥ 机位在檐高以下(${r(data.camY)}m < 12m)`);
  if (SHOT) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: SHOT });
    ok(fs.statSync(SHOT).size > 80000, `⑥ 截图落盘 ${fs.statSync(SHOT).size} B > 80KB(${SHOT})`);
  }
  console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exitCode = fails.length ? 1 : 0;
} finally { await browser.close(); }
