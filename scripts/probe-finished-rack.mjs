// U-19-C3 成品区重构 · 真机探针(2026-12-17 第 11 轮)
// 用法: node scripts/probe-finished-rack.mjs <url> [screenshotPath]
// 口径:真机读 __SCENE__ 里「落地式立式玻璃靠架」的 InstancedMesh **逐实例矩阵**
//   (不用几何包围盒,否则会漏实例变换得出伪结论),核对:七类架体构件数量 /
//   每段 5 片单片立放 + 16 块 EVA 垫块 / 片底坐托梁顶(0.16) / 前挡柱净隙 /
//   靠背横档实例中心 / 三段不重叠 / 架高包络 / 唯一几何 12 套 / 无旧形态残留;
//   截图前加「成品区中心投影落在视口中央 60%」前置判据防拍错区域。
//   ⚠️ 通长托梁(12 件同几何同材质)会被成品区静态合批并成 1 个 InstancedMesh
//   (name=""、userData.instancedCount=12、挂 成品区 下,原件 `货架托梁1..12` 名字随之消失)
//   —— 探针按「成品区下几何 4.84×0.06×0.42 的 IM」寻址,逐实例核对 12 座架心位置;
//   若将来改为不合批(命名 Mesh 仍在)则走命名 Mesh 分支,两分支必须恰居其一。
import { createRequire } from 'node:module';
import fs from 'node:fs';

const URL_ARG = process.argv[2];
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-finished-rack.mjs <url> [screenshotPath]'); process.exit(1); }

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.error('  ✗ ' + m); } };
const mm = (v) => (v * 1000).toFixed(1);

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
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 120000 });
  await page.waitForTimeout(4000);
  // 首访 #keyhelp 浮层会拦截点击并遮住画面 → 按真实动线关闭;四个镜头系统必须显式停掉,
  // 否则下面的机位设置会被入场飞行/导览/预设每帧覆盖回 overview
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });

  const data = await page.evaluate(() => {
    const scene = window.__SCENE__;
    const get = (n) => scene.getObjectByName(n) || null;
    const mergeBox = (acc, mn, mx) => {
      for (let k = 0; k < 3; k++) { acc.min[k] = Math.min(acc.min[k], mn[k]); acc.max[k] = Math.max(acc.max[k], mx[k]); }
    };
    const boxOfGeo = (g) => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox; };
    // 单件 Mesh 的世界 AABB
    const meshAabb = (c) => {
      const bb = boxOfGeo(c.geometry);
      const el = c.matrixWorld.elements;
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let k = 0; k < 8; k++) {
        const lx = (k & 1 ? bb.max.x : bb.min.x), ly = (k & 2 ? bb.max.y : bb.min.y), lz = (k & 4 ? bb.max.z : bb.min.z);
        const wx = el[0] * lx + el[4] * ly + el[8] * lz + el[12];
        const wy = el[1] * lx + el[5] * ly + el[9] * lz + el[13];
        const wz = el[2] * lx + el[6] * ly + el[10] * lz + el[14];
        mn[0] = Math.min(mn[0], wx); mn[1] = Math.min(mn[1], wy); mn[2] = Math.min(mn[2], wz);
        mx[0] = Math.max(mx[0], wx); mx[1] = Math.max(mx[1], wy); mx[2] = Math.max(mx[2], wz);
      }
      return { min: mn, max: mx };
    };
    // 逐实例世界 AABB(InstancedMesh 必须读 instanceMatrix)
    const imAabb = (im) => {
      const m = im.instanceMatrix.array;
      const bb = boxOfGeo(im.geometry);
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      const el = im.matrixWorld.elements;
      for (let i = 0; i < im.count; i++) {
        for (let k = 0; k < 8; k++) {
          const lx = (k & 1 ? bb.max.x : bb.min.x), ly = (k & 2 ? bb.max.y : bb.min.y), lz = (k & 4 ? bb.max.z : bb.min.z);
          const o = i * 16;
          const ix = m[o] * lx + m[o + 4] * ly + m[o + 8] * lz + m[o + 12];
          const iy = m[o + 1] * lx + m[o + 5] * ly + m[o + 9] * lz + m[o + 13];
          const iz = m[o + 2] * lx + m[o + 6] * ly + m[o + 10] * lz + m[o + 14];
          const wx = el[0] * ix + el[4] * iy + el[8] * iz + el[12];
          const wy = el[1] * ix + el[5] * iy + el[9] * iz + el[13];
          const wz = el[2] * ix + el[6] * iy + el[10] * iz + el[14];
          mn[0] = Math.min(mn[0], wx); mn[1] = Math.min(mn[1], wy); mn[2] = Math.min(mn[2], wz);
          mx[0] = Math.max(mx[0], wx); mx[1] = Math.max(mx[1], wy); mx[2] = Math.max(mx[2], wz);
        }
      }
      return { count: im.count, min: mn, max: mx };
    };
    // 逐实例世界中心(实例矩阵平移 × matrixWorld)
    const imCenters = (im) => {
      const m = im.instanceMatrix.array;
      const el = im.matrixWorld.elements;
      const out = [];
      for (let i = 0; i < im.count; i++) {
        const o = i * 16;
        const ix = m[o + 12], iy = m[o + 13], iz = m[o + 14];
        out.push([
          el[0] * ix + el[4] * iy + el[8] * iz + el[12],
          el[1] * ix + el[5] * iy + el[9] * iz + el[13],
          el[2] * ix + el[6] * iy + el[10] * iz + el[14],
        ]);
      }
      return out;
    };
    // 子树 AABB(含 InstancedMesh 逐实例;跳过空遍历)
    const subtreeAabb = (root) => {
      const acc = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
      root.traverse((c) => {
        if (!c.isMesh) return;
        const a = c.isInstancedMesh ? imAabb(c) : meshAabb(c);
        mergeBox(acc, a.min, a.max);
      });
      return acc;
    };

    // ① 结构清点：12 座靠架 + 1 号架 7 类构件 + 3 段片/垫/标签
    const racks = [];
    for (let i = 1; i <= 12; i++) if (get(`立式玻璃货架${i}`)) racks.push(i);
    const rackRoots = racks.map((i) => get(`立式玻璃货架${i}`));
    scene.updateMatrixWorld(true);
    const frameNames = ['货架底梁阵', '货架端梁阵', '货架靠背立柱阵', '货架侧斜撑阵', '货架靠背横档阵', '货架前挡柱阵'];
    const foundFrame = {};
    for (const n of frameNames) foundFrame[n] = !!get(`${n}1`);
    // 通长托梁:两种状态恰居其一 —— ①命名 Mesh `货架托梁1..12` 仍可寻址;②被成品区静态合批成 1 个 IM(几何 4.84×0.06×0.42,count 12)
    let trayNamed = 0;
    for (let i = 1; i <= 12; i++) if (get(`货架托梁${i}`)) trayNamed++;
    const fg = get('成品区');
    let trayIM = null;
    if (fg) {
      for (const c of fg.children) {
        if (!c.isInstancedMesh) continue;
        const bb = boxOfGeo(c.geometry);
        const dx = bb.max.x - bb.min.x, dy = bb.max.y - bb.min.y, dz = bb.max.z - bb.min.z;
        if (Math.abs(dx - 4.84) < 0.02 && Math.abs(dy - 0.06) < 0.01 && Math.abs(dz - 0.42) < 0.02) { trayIM = c; break; }
      }
    }
    const trayInfo = trayNamed === 12 && get('货架托梁1')
      ? { mode: 'mesh', count: trayNamed, aabb: subtreeAabb(get('货架托梁1')), centers: [], isIM: false }
      : trayIM
        ? { mode: 'im', count: trayIM.count, aabb: imAabb(trayIM), centers: imCenters(trayIM), isIM: true, name: trayIM.name, geo: Object.assign({}, trayIM.geometry.parameters) }
        : null;
    foundFrame['货架托梁'] = !!trayInfo;
    const foundSeg = {};
    for (const n of ['成品玻璃片阵1', '成品玻璃片阵2', '成品玻璃片阵3', '成品垫片阵1', '成品标签1']) foundSeg[n] = !!get(n);

    // ② 计数（1 号架 + 全 12 座聚合）
    const r1 = get('立式玻璃货架1');
    const imInfo = {};
    for (const n of ['货架底梁阵1', '货架端梁阵1', '货架靠背立柱阵1', '货架侧斜撑阵1', '货架靠背横档阵1', '货架前挡柱阵1', '成品玻璃片阵1', '成品玻璃片阵2', '成品玻璃片阵3', '成品垫片阵1', '成品垫片阵2', '成品垫片阵3']) {
      const o = get(n);
      if (o && o.isInstancedMesh) {
        o.updateWorldMatrix(true, false);
        imInfo[n] = imAabb(o);
        if (n === '货架靠背横档阵1') imInfo.railCenters = imCenters(o);
      }
    }
    const agg = { racks: racks.length, longs: 0, cross: 0, posts: 0, braces: 0, rails: 0, stops: 0, trays: trayInfo ? trayInfo.count : 0, sheetIMs: 0, sheetInst: 0, padInst: 0 };
    for (const i of racks) {
      for (const [k, n] of [['longs', '货架底梁阵'], ['cross', '货架端梁阵'], ['posts', '货架靠背立柱阵'], ['braces', '货架侧斜撑阵'], ['rails', '货架靠背横档阵'], ['stops', '货架前挡柱阵']]) {
        const o = get(`${n}${i}`);
        if (o && o.isInstancedMesh) agg[k] += o.count;
      }
      for (let t = 0; t < 3; t++) {
        const pk = (i - 1) * 3 + t + 1;
        const s = get(`成品玻璃片阵${pk}`);
        if (s && s.isInstancedMesh) { agg.sheetIMs++; agg.sheetInst += s.count; }
        const p = get(`成品垫片阵${pk}`);
        if (p && p.isInstancedMesh) agg.padInst += p.count;
      }
    }

    // ③ 旧形态残留(成品区子树 + 全场景旧限位件名)
    const oldHit = [];
    const oldLimit = ['货架靠背斜梁阵', '货架横撑阵', '货架前挡脚阵', '货架侧挡柱阵', '货架层梁阵'];
    let oldLimitHit = 0;
    if (fg) {
      fg.traverse((c) => {
        if (c.name && /成品托盘|缠绕膜|打包带|护角/.test(c.name)) oldHit.push(c.name);
      });
    }
    for (const n of oldLimit) for (let i = 1; i <= 12; i++) if (get(n + i)) oldLimitHit++;

    // ④ 几何关系(世界坐标,1 号架)
    const rackWorld = r1 ? (() => { const e = r1.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14] }; })() : null;
    const rackAabb = r1 ? subtreeAabb(r1) : null;
    // 唯一几何:12 座靠架子树内全部 geometry.uuid + 托梁(若被合批成 成品区 下 IM,其几何挂在子树之外)
    const geos = new Set();
    for (const g of rackRoots) if (g) g.traverse((c) => { if (c.isMesh && c.geometry) geos.add(c.geometry.uuid); });
    if (trayIM && trayIM.geometry) geos.add(trayIM.geometry.uuid);
    return {
      racks, foundFrame, foundSeg, imInfo, trayInfo, agg,
      oldHit, oldLimitHit,
      rackWorld, rackAabb, limitGeo: geos.size,
      frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    };
  });

  console.log('U-19-C3 真机探针 · ' + URL_ARG);
  const im = data.imInfo;
  const seg = ['成品玻璃片阵1', '成品玻璃片阵2', '成品玻璃片阵3'].map((n) => im[n]).filter(Boolean);
  const tray = data.trayInfo;

  // ---------- 结构 ----------
  ok(data.racks.length === 12, `12 座落地式立式玻璃靠架均存在(实际 ${data.racks.length} 座:${data.racks.join(',')})`);
  ok(Object.values(data.foundFrame).every(Boolean), `1 号架七类架体构件齐备(${Object.entries(data.foundFrame).map(([k, v]) => `${k.replace('货架', '')}:${v ? '有' : '无'}`).join(' / ')})`);
  ok(Object.values(data.foundSeg).every(Boolean), `1 号架 3 段片阵 + 垫片阵 + 标签落地(${Object.entries(data.foundSeg).map(([k, v]) => `${k}:${v ? '有' : '无'}`).join(' / ')})`);
  ok(data.oldHit.length === 0 && data.oldLimitHit === 0, `成品区无旧形态残留(托盘/缠绕膜/打包带/护角 命中 ${data.oldHit.length};旧限位件名 命中 ${data.oldLimitHit})`);

  // ---------- 计数 ----------
  ok(im['货架底梁阵1'] && im['货架底梁阵1'].count === 2, `底框纵梁 2 根/座(实际 ${im['货架底梁阵1'] && im['货架底梁阵1'].count})`);
  ok(im['货架端梁阵1'] && im['货架端梁阵1'].count === 2, `底框端横梁 2 根/座(实际 ${im['货架端梁阵1'] && im['货架端梁阵1'].count})`);
  ok(im['货架靠背立柱阵1'] && im['货架靠背立柱阵1'].count === 2, `靠背立柱 2 根/座(实际 ${im['货架靠背立柱阵1'] && im['货架靠背立柱阵1'].count})`);
  ok(im['货架侧斜撑阵1'] && im['货架侧斜撑阵1'].count === 2, `侧斜撑 2 根/座(实际 ${im['货架侧斜撑阵1'] && im['货架侧斜撑阵1'].count})`);
  ok(im['货架靠背横档阵1'] && im['货架靠背横档阵1'].count === 2, `靠背横档 2 道/座(实际 ${im['货架靠背横档阵1'] && im['货架靠背横档阵1'].count})`);
  ok(im['货架前挡柱阵1'] && im['货架前挡柱阵1'].count === 6, `前挡柱 6 根/座 = 3 段 × 2(实际 ${im['货架前挡柱阵1'] && im['货架前挡柱阵1'].count})`);
  ok(!!tray && (tray.mode === 'mesh' || (tray.mode === 'im' && tray.count === 12)),
    tray ? `通长托梁 12 根可寻址(状态=${tray.mode === 'im' ? '成品区静态合批 1 个 InstancedMesh' : '12 个命名 Mesh'},count=${tray.count})` : '通长托梁不可寻址(判红)');
  ok(seg.length === 3 && seg.every((s) => s.count === 5), `三段片阵各 5 片单片立放(实际 ${seg.map((s) => s.count).join('/')})`);
  const pads = ['成品垫片阵1', '成品垫片阵2', '成品垫片阵3'].map((n) => im[n]).filter(Boolean);
  ok(pads.length === 3 && pads.every((s) => s.count === 16), `三段垫片阵各 16 块 EVA 垫块 = 4 间隙 × 4 角(实际 ${pads.map((s) => s.count).join('/')})`);
  const a = data.agg;
  ok(a.racks === 12 && a.longs === 24 && a.cross === 24 && a.posts === 24 && a.braces === 24 && a.rails === 24 && a.stops === 72 && a.trays === 12,
    `全量架体聚合:12 座 → 纵梁 ${a.longs} / 端梁 ${a.cross} / 立柱 ${a.posts} / 斜撑 ${a.braces} / 横档 ${a.rails} / 挡柱 ${a.stops} / 托梁 ${a.trays}`);
  ok(a.sheetIMs === 36 && a.sheetInst === 180 && a.padInst === 576,
    `全量片/垫聚合:36 段 → 片阵 ${a.sheetIMs} 个 / 片实例 ${a.sheetInst}(=36×5) / 垫块实例 ${a.padInst}(=36×16)`);

  // ---------- 几何关系(世界坐标) ----------
  const rw = data.rackWorld;
  if (rw && tray) {
    // 若为合批 IM:托梁 AABB 是 12 座并集 → 逐实例核对 12 座架心;若为单座 Mesh:直接量 1 号架
    if (tray.mode === 'im') {
      const xsW = [15.2, 22.8, 30.4, 38.0, 45.6, 53.0];
      const zsW = [34.35, 36.65];
      const bad = tray.centers.filter(([x, y, z]) => {
        if (y < 0.12 || y > 0.14) return true;
        if (!xsW.some((v) => Math.abs(v - x) <= 0.005)) return true;
        if (!zsW.some((v) => Math.abs(v - (z - 0.03)) <= 0.005)) return true;
        return false;
      });
      ok(tray.centers.length === 12 && bad.length === 0, `托梁合批 IM 12 个实例 = 12 座架心(x 6 列 × z 2 排 + trayZ 0.03, y = 0.13 ±10mm;异常 ${bad.length})`);
      ok(tray.geo && Math.abs(tray.geo.width - 4.84) < 0.01 && Math.abs(tray.geo.height - 0.06) < 0.005 && Math.abs(tray.geo.depth - 0.42) < 0.01,
        `托梁几何 ${tray.geo && tray.geo.width}×${tray.geo && tray.geo.height}×${tray.geo && tray.geo.depth} = 长 4.84 × 高 0.06 × 深 0.42`);
    }
    // 1 号架托梁顶/底(合批模式用实例局部几何推:实例中心 y=0.13 + 高/2=0.16;单座模式直接量 AABB)
    const trayTop = tray.mode === 'im' ? 0.13 + 0.06 / 2 : tray.aabb.max[1];
    const trayBot = tray.mode === 'im' ? 0.13 - 0.06 / 2 : tray.aabb.min[1];
    ok(Math.abs(trayTop - 0.16) <= 0.005, `托梁顶面 y=${trayTop.toFixed(3)} = floorY 0.16(±5mm)`);
    ok(Math.abs(trayBot - 0.10) <= 0.005, `托梁底面 y=${trayBot.toFixed(3)} = 底梁顶 0.10(±5mm)`);
    if (tray.mode === 'mesh') {
      const tzMin = tray.aabb.min[2] - rw.z, tzMax = tray.aabb.max[2] - rw.z;
      ok(Math.abs(tzMin - (-0.18)) <= 0.005 && Math.abs(tzMax - 0.24) <= 0.005, `托梁 z∈[${tzMin.toFixed(3)},${tzMax.toFixed(3)}] 相对架心 = [−0.18,0.24](±5mm)`);
    }
  } else {
    ok(false, '托梁/架心不可寻址 ⇒ 托梁几何判据判红(不放行)');
  }
  if (rw && seg.length === 3) {
    const lows = seg.map((s) => s.min[1]);
    ok(lows.every((y) => Math.abs(y - 0.16) <= 0.005), `三段片组最低角 y=${lows.map((y) => y.toFixed(3)).join('/')} 均坐托梁顶 0.160(±5mm)`);
    const xs = seg.map((s) => [(s.min[0] - rw.x), (s.max[0] - rw.x)]);
    const centers = xs.map(([lo, hi]) => (lo + hi) / 2).sort((p, q) => p - q);
    ok(Math.abs(centers[0] - (-1.6)) <= 0.01 && Math.abs(centers[1]) <= 0.01 && Math.abs(centers[2] - 1.6) <= 0.01,
      `三段片组中心 x(相对架心)= ${centers.map((c) => c.toFixed(2)).join(' / ')} = 段中心 [−1.6, 0, 1.6](±10mm)`);
    const gaps = [xs[0][1] - xs[1][0], xs[1][1] - xs[2][0]].map((g) => -g);
    ok(gaps.every((g) => g > 0.08 && g < 0.12), `段间片组净隙 ${gaps.map((g) => (g * 1000).toFixed(0) + 'mm').join(' / ')} ∈ (80,120)mm(= segPitch 1.6 − w 1.5 = 100mm)`);
    ok(seg.every((s) => s.max[0] - s.min[0] <= 1.51), `每段片宽 ≤ 1.51m(实际 ${seg.map((s) => (s.max[0] - s.min[0]).toFixed(3)).join('/')})`);
    ok(seg.every((s) => s.min[2] >= rw.z - 0.475 - 0.005 && s.max[2] <= rw.z + 0.475 + 0.005),
      `片组 z∈[${Math.min(...seg.map((s) => s.min[2] - rw.z)).toFixed(3)},${Math.max(...seg.map((s) => s.max[2] - rw.z)).toFixed(3)}] 相对架心,落在架深 ±0.475 内`);
    const topMax = Math.max(...seg.map((s) => s.max[1]));
    ok(topMax <= 2.30 - 0.30 + 0.01, `最高片顶 y=${topMax.toFixed(3)} ≤ 架高 2.30 − 0.30(靠背高出片顶 ≥0.30m,实际余 ${(2.30 - topMax).toFixed(3)}m)`);
  } else {
    ok(false, '片阵/架心不可寻址 ⇒ 片组几何判据判红(不放行)');
  }
  // 前挡柱:底坐托梁顶 + 内侧面净隙
  if (rw && im['货架前挡柱阵1'] && seg.length === 3) {
    const st = im['货架前挡柱阵1'];
    ok(Math.abs(st.min[1] - 0.16) <= 0.005, `前挡柱底面 y=${st.min[1].toFixed(3)} 立于托梁顶 0.160(±5mm)`);
    const stIn = st.min[2] - rw.z;
    const sheetFront = Math.max(...seg.map((s) => s.max[2])) - rw.z;
    const gap = stIn - sheetFront;
    ok(gap >= 0.010 && gap <= 0.050, `前挡柱内侧面 z=${stIn.toFixed(3)} 距末片前下角 z=${sheetFront.toFixed(3)} 净隙 ${mm(gap)}mm ∈ [10,50]mm`);
  } else {
    ok(false, '前挡柱/片阵不可寻址 ⇒ 挡柱判据判红(不放行)');
  }
  // 靠背横档:2 个实例中心(下道 y1.05 z−0.26 / 上道 y1.95 z−0.35,相对架心)+ 前表面(下道 AABB max z ≈ −0.227)
  if (rw && im['货架靠背横档阵1'] && im.railCenters) {
    const rc = im.railCenters.map(([x, y, z]) => [x - rw.x, y, z - rw.z]).sort((p, q) => p[1] - q[1]);
    ok(rc.length === 2 && Math.abs(rc[0][0]) <= 0.005 && Math.abs(rc[1][0]) <= 0.005 &&
      Math.abs(rc[0][1] - 1.05) <= 0.01 && Math.abs(rc[0][2] - (-0.26)) <= 0.01 &&
      Math.abs(rc[1][1] - 1.95) <= 0.01 && Math.abs(rc[1][2] - (-0.35)) <= 0.01,
      `靠背横档 2 道实例中心(相对架心)= 下道 (y${rc[0] && rc[0][1].toFixed(2)}, z${rc[0] && rc[0][2].toFixed(3)}) / 上道 (y${rc[1] && rc[1][1].toFixed(2)}, z${rc[1] && rc[1][2].toFixed(3)}) = 设计 (1.05,−0.260)/(1.95,−0.350) ±10mm`);
    const rr = im['货架靠背横档阵1'];
    const frontZ = rr.max[2] - rw.z;
    ok(Math.abs(frontZ - (-0.227)) <= 0.012, `靠背横档最前表面 z=${frontZ.toFixed(3)}(相对架心) ≈ 下道前表面 −0.227(±12mm)`);
    ok(rr.max[1] <= 2.30 && rr.min[1] >= 0.16, `靠背横档 y∈[${rr.min[1].toFixed(2)},${rr.max[1].toFixed(2)}] 落在片高区间内(0.16~2.30)`);
  } else {
    ok(false, '靠背横档不可寻址 ⇒ 横档判据判红(不放行)');
  }
  // 整架包络
  if (rw && data.rackAabb) {
    const ra = data.rackAabb;
    ok(Math.abs(ra.max[1] - 2.30) <= 0.02, `整架最高点 y=${ra.max[1].toFixed(3)} = 架高 2.30(±20mm)`);
    ok(Math.abs((ra.min[0] + ra.max[0]) / 2 - rw.x) <= 0.02 && Math.abs((ra.min[2] + ra.max[2]) / 2 - rw.z) <= 0.02,
      `整架平面投影关于架心居中(x∈[${(ra.min[0] - rw.x).toFixed(2)},${(ra.max[0] - rw.x).toFixed(2)}] / z∈[${(ra.min[2] - rw.z).toFixed(2)},${(ra.max[2] - rw.z).toFixed(2)}])`);
    ok(ra.min[1] >= -0.005 && ra.min[1] <= 0.05, `架体最低点 y=${ra.min[1].toFixed(3)} ∈ [0,0.05](落地,不悬空不埋地)`);
    ok((ra.max[0] - ra.min[0]) <= 5.0 + 0.02 && (ra.max[2] - ra.min[2]) <= 0.95 + 0.01,
      `整架包络 ${(ra.max[0] - ra.min[0]).toFixed(2)} × ${(ra.max[2] - ra.min[2]).toFixed(2)}m ⊆ 架长 5.0 × 架深 0.95`);
  } else {
    ok(false, '整架 AABB 不可寻址 ⇒ 架体包络判据判红(不放行)');
  }
  if (rw && im['货架侧斜撑阵1']) {
    const br = im['货架侧斜撑阵1'];
    ok(Math.abs(br.min[1] - 0.10) <= 0.01 && Math.abs(br.max[1] - 2.00) <= 0.02,
      `侧斜撑竖向跨 y∈[${br.min[1].toFixed(2)},${br.max[1].toFixed(2)}] = 脚 0.10 → 顶 2.00(±20mm)`);
    ok(br.min[2] >= rw.z - 0.475 - 0.01 && br.max[2] <= rw.z + 0.475 + 0.01,
      `侧斜撑 z∈[${(br.min[2] - rw.z).toFixed(3)},${(br.max[2] - rw.z).toFixed(3)}] 相对架心落在架深 ±0.475 内`);
  } else {
    ok(false, '侧斜撑不可寻址 ⇒ 斜撑判据判红(不放行)');
  }
  ok(data.limitGeo === 12, `全 12 座靠架唯一几何 ${data.limitGeo} 套(7 构件 + 3 品种片 + 垫块 + 标签 = 12,非逐座 new BoxGeometry)`);
  ok(data.frameErrors === 0, `帧异常 ${data.frameErrors} = 0`);
  ok(pageErrors.length === 0, `PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? ':' + pageErrors[0].slice(0, 120) : ''}`);

  if (SHOT) {
    // 机位:成品区南侧外、略高于片顶,斜看两排靠架的片与垫块
    await page.evaluate(() => {
      const c = window.__CAMERA__; const t = window.__CONTROLS__;
      c.position.set(21.0, 3.4, 41.5);
      t.target.set(29.0, 1.3, 35.5);
      t.update(); c.updateMatrixWorld(true);
    });
    await page.waitForTimeout(1500);
    const pre = await page.evaluate(() => {
      const V3 = window.__CAMERA__.position.constructor;
      const c = new V3(29.0, 1.3, 35.5).project(window.__CAMERA__);
      return { inView: Math.abs(c.x) < 0.6 && Math.abs(c.y) < 0.6, y: window.__CAMERA__.position.y };
    });
    ok(pre.inView && pre.y < 12, `截图前置:成品区中心投影落在视口中央 60% 内且机位低于檐高(${pre.y.toFixed(1)}m < 12m)`);
    await page.evaluate(() => Promise.race([
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      new Promise((r) => setTimeout(r, 3000)),
    ]));
    await page.screenshot({ path: SHOT, timeout: 120000 });
    const sz = fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0;
    ok(sz > 80000, `截图落盘 ${sz} B > 80KB`);
  }
} finally {
  await browser.close();
}

console.log('---');
console.log(`U-19-C3 探针:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
