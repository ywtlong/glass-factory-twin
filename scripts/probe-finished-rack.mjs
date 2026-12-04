// U-19-C 成品库立放限位 · 真机探针(2026-11-27 15:34)
// 用法: node scripts/probe-finished-rack.mjs <url> [screenshotPath]
// 口径:真机读 __SCENE__ 里四类限位件的 InstancedMesh **逐实例矩阵**(不用几何包围盒,
//   否则会漏实例变换得出伪结论),核对「斜梁贴垛背 / 挡脚落托盘面 / 挡柱不压片 /
//   顶层不穿上层梁」;截图前加「成品区中心投影落在视口中央 60%」前置判据防拍错区域。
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
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 90000 });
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
    const V3 = window.__CAMERA__.position.constructor;
    const pick = (name) => scene.children.find((o) => o.name === name) || scene.getObjectByName(name);
    const names = ['货架靠背斜梁阵1', '货架横撑阵1', '货架前挡脚阵1', '货架侧挡柱阵1', '立式玻璃货架1'];
    const found = {};
    for (const n of names) found[n] = !!pick(n);
    // 逐实例世界 AABB(InstancedMesh 必须读 instanceMatrix)
    const imAabb = (im) => {
      im.updateWorldMatrix(true, false);
      const m = im.instanceMatrix.array;
      const g = im.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      const el = im.matrixWorld.elements;
      for (let i = 0; i < im.count; i++) {
        for (let k = 0; k < 8; k++) {
          const lx = (k & 1 ? bb.max.x : bb.min.x), ly = (k & 2 ? bb.max.y : bb.min.y), lz = (k & 4 ? bb.max.z : bb.min.z);
          // 实例矩阵(列主序 16)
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
    const out = { found, frameErrors: window.__FRAME_ERRORS__.count(), ims: {} };
    for (const n of names.slice(0, 4)) {
      const o = pick(n);
      if (o && o.isInstancedMesh) out.ims[n] = imAabb(o);
    }
    // 玻璃片阵(库位 1 的三层): 取第 1 号架的三层片阵,量片顶/片底
    const packs = [];
    for (const n of ['成品玻璃片阵1', '成品玻璃片阵2', '成品玻璃片阵3']) {
      const o = scene.getObjectByName(n);
      if (o && o.isInstancedMesh) packs.push({ name: n, ...imAabb(o) });
    }
    out.packs = packs;
    // 托盘实体(面板 + 垫块)最高面 与 垛/挡脚/挡柱底面的 Y 接触关系(M2 P1-1)
    // 托盘实体(面板 + 垫块,已命名)最高面 —— 与垛/挡脚/挡柱底面的 Y 接触关系(M2 P1-1)
    out.palletGeo = (() => {
      const r = pick('立式玻璃货架1');
      if (!r) return null;
      r.updateWorldMatrix(true, true);
      let topY = -1e9;
      let n = 0;
      r.traverse((c) => {
        if (!c.isMesh || !/成品托盘(面板|垫块)/.test(c.name || '')) return;
        n++;
        const g = c.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const el = c.matrixWorld.elements;
        for (let k = 0; k < 8; k++) {
          const lx = (k & 1 ? g.boundingBox.max.x : g.boundingBox.min.x);
          const ly2 = (k & 2 ? g.boundingBox.max.y : g.boundingBox.min.y);
          const lz = (k & 4 ? g.boundingBox.max.z : g.boundingBox.min.z);
          const wy = el[1] * lx + el[5] * ly2 + el[9] * lz + el[13];
          if (wy < 3.0) topY = Math.max(topY, wy);
        }
      });
      return { topY, count: n };
    })();
    out.limitGeo = (() => {
      const set = new Set();
      for (const n of ['货架靠背斜梁阵', '货架横撑阵', '货架前挡脚阵', '货架侧挡柱阵']) {
        for (let i = 1; i <= 12; i++) {
          const o = scene.getObjectByName(n + i);
          if (o && o.isInstancedMesh) set.add(o.geometry.uuid);
        }
      }
      return set.size;
    })();
    out.rack = (() => {
      const o = pick('立式玻璃货架1');
      if (!o) return null;
      o.updateWorldMatrix(true, false);
      // 世界 z(货架组挂在成品区组下,局部 z=-1.9 不能直接与层梁世界坐标比对)
      return { y: o.position.y, z: o.position.z, wz: o.matrixWorld.elements[14] };
    })();
    out.rackAabb = (() => {
      const o = pick('立式玻璃货架1');
      if (!o) return null;
      o.updateWorldMatrix(true, true);
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      o.traverse((c) => {
        if (!c.isMesh) return;
        const g = c.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const bb = g.boundingBox;
        const el = c.matrixWorld.elements;
        for (let k = 0; k < 8; k++) {
          const lx = (k & 1 ? bb.max.x : bb.min.x), ly = (k & 2 ? bb.max.y : bb.min.y), lz = (k & 4 ? bb.max.z : bb.min.z);
          const wx = el[0] * lx + el[4] * ly + el[8] * lz + el[12];
          const wy = el[1] * lx + el[5] * ly + el[9] * lz + el[13];
          const wz = el[2] * lx + el[6] * ly + el[10] * lz + el[14];
          mn[0] = Math.min(mn[0], wx); mn[1] = Math.min(mn[1], wy); mn[2] = Math.min(mn[2], wz);
          mx[0] = Math.max(mx[0], wx); mx[1] = Math.max(mx[1], wy); mx[2] = Math.max(mx[2], wz);
        }
      });
      return { min: mn, max: mx };
    })();
    // U-19-C2 双梁承托真机取证:层梁实例的世界 z 中心 + 托盘面板/垫块的世界 z 区间。
    //   两者都是**产品侧几何**,不复用 packFootprint(避免与建模同源)。
    out.beams = (() => {
      const o = pick('货架层梁阵1');
      if (!o || !o.isInstancedMesh) return null;
      o.updateWorldMatrix(true, false);
      const m = o.instanceMatrix.array;
      const el = o.matrixWorld.elements;
      const zs = [];
      for (let i = 0; i < o.count; i++) {
        const o16 = i * 16;
        // 层梁实例只有平移(z 半距 × 层高),取实例原点乘父矩阵即可得世界 z 中心
        zs.push(el[2] * m[o16 + 12] + el[6] * m[o16 + 13] + el[10] * m[o16 + 14] + el[14]);
      }
      return { count: o.count, z: zs };
    })();
    return out;
  });

  console.log('U-19-C 真机探针 · ' + URL_ARG);
  ok(Object.values(data.found).every(Boolean), `四类限位件 + 货架组均存在于场景(${Object.entries(data.found).map(([k, v]) => `${k}:${v ? '有' : '无'}`).join(' / ')})`);
  const rail = data.ims['货架靠背斜梁阵1'];
  const bar = data.ims['货架横撑阵1'];
  const stop = data.ims['货架前挡脚阵1'];
  const div = data.ims['货架侧挡柱阵1'];
  ok(rail && rail.count === 6, `靠背斜梁 6 根/架(3 层 × 2 根,实际 ${rail && rail.count})`);
  ok(bar && bar.count === 6, `横撑 6 根/架(实际 ${bar && bar.count})`);
  ok(stop && stop.count === 3, `前挡脚 3 个/架(每层 1 个,实际 ${stop && stop.count})`);
  ok(div && div.count === 6, `侧挡柱 6 根/架(实际 ${div && div.count})`);
  // 斜梁竖向覆盖三层垛(不含第一层托盘底)
  ok(rail && rail.max[1] - rail.min[1] > 5.2, `靠背斜梁竖向覆盖 ${rail ? (rail.max[1] - rail.min[1]).toFixed(2) : '-'}m > 5.2m(三层连续)`);
  // 前挡脚贴在垛前缘:挡脚最大 z > 斜梁最大 z(前方),且两者 z 距 < 1m
  ok(stop && rail && stop.max[2] > rail.max[2] && stop.max[2] - rail.min[2] < 1.0,
    `前挡脚位于垛前缘(挡脚 z 最大 ${stop && stop.max[2].toFixed(2)} > 斜梁 ${rail && rail.max[2].toFixed(2)},间距 < 1m)`);
  // 侧挡柱在片宽之外:与片阵 X 区间不重叠
  const p0 = data.packs[0];
  ok(div && p0 && div.min[0] < p0.min[0] && div.max[0] > p0.max[0],
    `侧挡柱跨在片宽之外(${div && div.min[0].toFixed(2)}~${div && div.max[0].toFixed(2)} ⊇ 片 ${p0 && p0.min[0].toFixed(2)}~${p0 && p0.max[0].toFixed(2)})`);
  // 顶层(第 3 层)斜梁不得穿出架体高度 0.6m 以上
  ok(data.rackAabb && rail && rail.max[1] <= data.rackAabb.max[1] + 0.6,
    `顶层斜梁顶 ${rail && rail.max[1].toFixed(2)} ≤ 架体顶 ${data.rackAabb && data.rackAabb.max[1].toFixed(2)} + 0.6m(顶层无上层梁,允许顶伸)`);
  ok(data.limitGeo === 8, `限位件唯一几何 ${data.limitGeo} 套(斜梁/挡柱各 3 垛高 + 横撑/挡脚各 1,而非「3 套」)`);
  // U-19-C2 双梁承托(真机可寻址几何):层梁 6 根(3 层 × 前/后)、跨距 = 架体净深、
  //   两梁关于架体中心对称、垛体(片阵)落在两梁之间。
  //   如实登记:**托盘网格在静态合批后不可寻址**(P-26 起 `成品托盘面板/垫块` 被并入材质桶,
  //   名字丢失),故「托盘 ⊇ 两梁支承面」由 node 侧真构造 Box3 断言(test-finished-carry 7.3b),
  //   本探针不重复量取、也绝不用空集合做「恒真」通过(取不到即判红)。
  const beams = data.beams;
  ok(beams && beams.count === 6 && p0,
    `可寻址几何:层梁实例 ${beams && beams.count} 根(应为 6 = 3 层 × 前后)、片阵 ${p0 ? '有' : '无'}`);
  if (beams && beams.count === 6 && p0 && data.rack) {
    const zmin = Math.min(...beams.z), zmax = Math.max(...beams.z);
    const span = zmax - zmin;
    ok(span >= 0.60 && span <= 1.20, `前后梁跨距 ${span.toFixed(2)}m ∈ [0.60,1.20](架体净深)`);
    const beamMid = (zmin + zmax) / 2;
    ok(Math.abs(beamMid - data.rack.wz) <= 0.01,
      `两梁关于架体中心对称(梁中 ${beamMid.toFixed(3)} ↔ 架心世界 z ${data.rack.wz.toFixed(3)},偏差 ${((beamMid - data.rack.wz) * 1000).toFixed(1)}mm ≤ 10mm)`);
    ok(p0.min[2] >= zmin - 0.06 - 1e-6 && p0.max[2] <= zmax + 0.06 + 1e-6,
      `垛体(片阵)z∈[${p0.min[2].toFixed(3)},${p0.max[2].toFixed(3)}] 落在两梁 z∈[${zmin.toFixed(3)},${zmax.toFixed(3)}] 之间(含梁截面 0.06)`);
  } else {
    ok(false, '层梁/片阵几何不可寻址 ⇒ 双梁承托无法真机取证(判红,不放行)');
  }
  ok(data.frameErrors === 0, `帧异常 ${data.frameErrors} = 0`);
  ok(pageErrors.length === 0, `PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? ':' + pageErrors[0].slice(0, 120) : ''}`);

  if (SHOT) {
    // 机位:成品区正面(南侧)外,略高于第三层,看两排货架正面
    await page.evaluate(() => {
      const c = window.__CAMERA__; const t = window.__CONTROLS__;
      c.position.set(21.0, 4.4, 46.8);
      t.target.set(29.0, 3.0, 35.2);
      t.update(); c.updateMatrixWorld(true);
    });
    await page.waitForTimeout(1500);
    const pre = await page.evaluate(() => {
      const V3 = window.__CAMERA__.position.constructor;
      const c = new V3(29.0, 3.0, 35.2).project(window.__CAMERA__);
      return { inView: Math.abs(c.x) < 0.6 && Math.abs(c.y) < 0.6, y: window.__CAMERA__.position.y };
    });
    ok(pre.inView && pre.y < 12, `截图前置:成品区中心投影落在视口中央 60% 内且机位低于檐高(${pre.y.toFixed(1)}m < 12m)`);
    await page.evaluate(() => Promise.race([
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      new Promise((r) => setTimeout(r, 3000)),
    ]));
    await page.screenshot({ path: SHOT, timeout: 90000, animations: 'disabled' });
    const sz = fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0;
    ok(sz > 80000, `截图落盘 ${sz} B > 80KB`);
  }
} finally {
  await browser.close();
}

console.log('---');
console.log(`U-19-C 探针:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
