// 原片堆场「包」单位几何探针（U-19-A，2026-11-27 用户点名）
// ----------------------------------------------------------------------------
// 守卫 `scripts/test-glass-stack.mjs` §1b 在 node 里断言**配置层面**的规格单源、架长/架数与包结构
// （真机不可替代的东西它测不到：包到底有没有沉地、有没有穿透货架、架间有没有打架）。
// 本探针从浏览器主世界取**真实世界包围盒**逐包核对（含 InstancedMesh 的实例矩阵 —— 直接拿
// geometry.boundingBox × matrixWorld 会漏实例矩阵，是本项目踩过的坑）：
//   ① 8 个包（2 架 × 2 侧 × 2 包），名称全局唯一；
//   ② 每包底边 ≥ 0.03（不沉地）、顶边 ≤ 架高 2.62（不穿顶梁、不悬出）；
//   ③ 每包 x 跨度 = 板长 3.66 ±1%（不是旧 2.4×3.0 的尺寸）；
//   ④ 两架 x 区间不重叠（架间距兜住）；
//   ⑤ 架长 3.8 ≥ 板长 3.66（板不悬出架端）；
//   ⑥ 帧异常 0 / PAGEERROR 0；截图落盘（定点机位，先停四套镜头系统）。
// 用法：node scripts/probe-rawyard.mjs <url> [screenshotPath]
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-rawyard.mjs <url> [screenshotPath]'); process.exit(1); }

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
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 90000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });

  const data = await page.evaluate(() => {
    const V3 = window.__CAMERA__.position.constructor;
    const M4 = window.__CAMERA__.matrixWorld.constructor;
    const yard = window.__SCENE__.children.find((o) => o.name === '原片堆场');
    if (!yard) return { err: 'no-yard' };
    yard.updateWorldMatrix(true, true);
    const aabb = (obj) => {
      const mn = [1e9, 1e9, 1e9]; const mx = [-1e9, -1e9, -1e9];
      const add = (geo, m4) => {
        if (!geo.boundingBox) geo.computeBoundingBox();
        const bb = geo.boundingBox;
        for (let i = 0; i < 8; i++) {
          const v = new V3((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).applyMatrix4(m4);
          mn[0] = Math.min(mn[0], v.x); mn[1] = Math.min(mn[1], v.y); mn[2] = Math.min(mn[2], v.z);
          mx[0] = Math.max(mx[0], v.x); mx[1] = Math.max(mx[1], v.y); mx[2] = Math.max(mx[2], v.z);
        }
      };
      obj.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        if (o.isInstancedMesh) {
          const im = new M4();
          for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); add(o.geometry, new M4().multiplyMatrices(o.matrixWorld, im)); }
        } else add(o.geometry, o.matrixWorld);
      });
      return { min: mn, max: mx };
    };
    const packs = []; const racks = [];
    const seen = new Set();
    yard.traverse((o) => {
      if (seen.has(o)) return;
      if (/包$/.test(o.name) && !/组$/.test(o.name)) { seen.add(o); packs.push({ name: o.name, ...aabb(o) }); }
    });
    const seen2 = new Set();
    yard.traverse((o) => {
      if (seen2.has(o)) return;
      if (/^A型原片架\d+$/.test(o.name)) { seen2.add(o); racks.push({ name: o.name, ...aabb(o) }); }
    });
    // U-19-D:作业分区(待检/破损)与包级入库序号牌 —— 同样走真实世界包围盒
    const zones = []; const plates = [];
    for (const nm of ['待检区', '破损区']) {
      const z = yard.children.find((o) => o.name === nm);
      if (!z) continue;
      const line = z.children.find((o) => o.name === '区域线');
      let lineBox = null;
      if (line) { z.updateWorldMatrix(true, true); lineBox = aabb(line); }
      zones.push({ name: nm, ...aabb(z), lineBox });
    }
    // 序号牌:改挂**包顶面**后,判据改为「法向朝上 + 牌心在包顶之上 + 俯视投影落在包内」。
    // 世界 AABB 会被 13° 倾斜放大,故俯视投影用**牌心**而不是盒;法向取矩阵第三列(local +Z)。
    const plateNormalY = (m) => {
      const nx = m.elements[8], ny = m.elements[9], nz = m.elements[10];
      const L = Math.hypot(nx, ny, nz) || 1;
      return Math.abs(ny / L);
    };
    const seen3 = new Set();
    const byName = new Map();
    yard.traverse((o) => { if (o.name) byName.set(o.name, o); });
    yard.traverse((o) => {
      if (seen3.has(o)) return;
      if (!/入库序号牌$/.test(o.name)) return;
      seen3.add(o);
      const ownerName = o.name.replace(/-入库序号牌$/, '');
      const owner = byName.get(ownerName);
      const st = o.parent;
      const wp = new V3();
      o.getWorldPosition(wp);
      plates.push({
        name: o.name, ...aabb(o),
        hasOwner: !!owner,
        ny: +plateNormalY(o.matrixWorld).toFixed(4), // 牌面法向的 |y|(1 = 朝上)
        wx: +wp.x.toFixed(4), wz: +wp.z.toFixed(4), wy: +wp.y.toFixed(4),
        ownerName,
        packTop: owner ? +aabb(owner).max[1].toFixed(4) : null,
        packBox: owner ? aabb(owner) : null,
        parentName: st ? st.name : '',
      });
    });
    const snap = window.__STOCKYARD__ && window.__STOCKYARD__.snapshot ? window.__STOCKYARD__.snapshot() : null;
    // U-19-D 阶段一补漏:取片车 / 上料台 ↔ 待检·破损区的**真机**净距(改前上料台整块
    //   站进待检区 2.75㎡、车体扫破损区 2.87㎡,而本探针当时只量包垛与分区)。
    //   取片车是运动构件 → 这里只取**当帧**盒,行程包络由第二采样(半周期后)并集得到。
    const cartRoot = window.__SCENE__.getObjectByName('cart-rawyard');
    const cart = cartRoot ? {
      table: aabb(cartRoot.getObjectByName('原片上料台')),
      body: aabb(cartRoot.getObjectByName('取片车')),
      // U-19-F:吸盘面(唇口)单独取证 —— 改前吸盘挂在滑座后方、面朝 -Z,方向都是反的
      cup: cartRoot.getObjectByName('吸盘唇口组') ? aabb(cartRoot.getObjectByName('吸盘唇口组')) : null,
      hasHook: Array.isArray(window.__LOADINGCART__) && window.__LOADINGCART__.length > 0,
    } : null;
    const yardBox = aabb(yard);
    const frameErrors = window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0;
    return { packs, racks, zones, plates, snap, yardBox, frameErrors, cart };
  });
  ok(!data.err, `① 场景中存在「原片堆场」节点(${data.err || 'ok'})`);

  // ② 包数与唯一命名
  ok(data.packs.length === 8, `① 包数 = 8(2 架 × 2 侧 × 2 包,实际 ${data.packs.length})`);
  const names = data.packs.map((p) => p.name);
  ok(new Set(names).size === names.length, `① 包名全局唯一(实际 ${new Set(names).size}/${names.length})`);

  // ③ 逐包几何:不沉地 / 不穿顶 / 板长正确
  const rackH = 2.62;
  for (const p of data.packs) {
    ok(p.min[1] >= 0.03, `② ${p.name} 底边 ${p.min[1].toFixed(3)}m ≥ 0.03(不沉地)`);
    ok(p.max[1] <= rackH, `② ${p.name} 顶边 ${p.max[1].toFixed(3)}m ≤ 架高 ${rackH}(不穿顶梁)`);
    const spanX = p.max[0] - p.min[0];
    ok(Math.abs(spanX - 3.66) <= 0.037, `③ ${p.name} 板长跨度 ${spanX.toFixed(3)}m = 3660mm±1%(旧实现为 2400mm)`);
  }

  // ④ 两架不打架 + 架长容得下大板
  ok(data.racks.length === 2, `④ 架数 = 2(实际 ${data.racks.length})`);
  if (data.racks.length === 2) {
    const [a, b] = data.racks.slice().sort((m, n) => m.min[0] - n.min[0]);
    ok(b.min[0] >= a.max[0] - 1e-6, `④ 两架 x 区间不重叠(${a.max[0].toFixed(2)} ≤ ${b.min[0].toFixed(2)})`);
    const lenA = a.max[0] - a.min[0];
    ok(Math.abs(lenA - 3.8) <= 0.01, `⑤ 架长 ${lenA.toFixed(3)}m = 3.8(≥ 板长 3.66 + 每侧 70mm 余量)`);
  }

  // ⑤ 作业分区(待检区 / 破损区):存在、低矮(地面区域)、落在堆场内、不压包垛
  ok(data.zones.length === 2, `⑤ 作业分区 2 个(待检/破损,实际 ${data.zones.length}:${data.zones.map((z) => z.name).join('/')})`);
  const cfgs = (data.snap && data.snap.zones) || {};
  ok(!!cfgs.det && !!cfgs.dmg && cfgs.det.label === '待检区' && cfgs.dmg.label === '破损区',
    `⑤ snapshot().zones 区名 ${cfgs.det ? cfgs.det.label : '?'}/${cfgs.dmg ? cfgs.dmg.label : '?'}`);
  for (const z of data.zones) {
    // 分区组含区内实物(待检板 2.3m),整体高度上限取 2.6m;地面涂装单独判"贴地"
    ok(z.max[1] <= 2.6 && z.min[1] >= -0.02, `⑤ ${z.name} 竖向范围 ${z.min[1].toFixed(2)}..${z.max[1].toFixed(2)}m(分区含实物 ≤2.6m)`);
    ok(!!z.lineBox && z.lineBox.max[1] <= 0.06 && z.lineBox.min[1] >= -0.02,
      `⑤ ${z.name} 地面涂装贴地(${z.lineBox ? z.lineBox.min[1].toFixed(3) + '..' + z.lineBox.max[1].toFixed(3) : '缺'}m)`);
    ok(z.min[0] > data.yardBox.min[0] - 0.05 && z.max[0] < data.yardBox.max[0] + 0.05
      && z.min[2] > data.yardBox.min[2] - 0.05 && z.max[2] < data.yardBox.max[2] + 0.05,
      `⑤ ${z.name} 落在堆场范围内`);
    let hit = 0;
    for (const p of data.packs) {
      const ox = Math.min(z.max[0], p.max[0]) - Math.max(z.min[0], p.min[0]);
      const oz = Math.min(z.max[2], p.max[2]) - Math.max(z.min[2], p.min[2]);
      const oy = Math.min(z.max[1], p.max[1]) - Math.max(z.min[1], p.min[1]);
      if (ox > 0.02 && oz > 0.02 && oy > 0.02) hit += 1;
    }
    ok(hit === 0, `⑤ ${z.name} 与 ${data.packs.length} 个原片包零重叠(实际 ${hit} 个相交)`);
  }

  // ⑥ 包级入库序号牌:一包一牌、牌在包外表面、序号为 1..N 的排列
  ok(data.plates.length === data.packs.length,
    `⑥ 入库序号牌数 ${data.plates.length} = 包数 ${data.packs.length}`);
  const packByName = Object.fromEntries(data.packs.map((p) => [p.name, p]));
  let upFacing = 0; let aboveTop = 0; let insideXY = 0; let orphan = 0;
  for (const pl of data.plates) {
    if (!pl.hasOwner) { orphan += 1; continue; }
    if (pl.ny >= 0.85) upFacing += 1;
    const dy = pl.wy - pl.packTop;
    if (dy >= -0.002 && dy <= 0.20) aboveTop += 1;
    const bx = pl.packBox;
    if (pl.wx >= bx.min[0] - 0.02 && pl.wx <= bx.max[0] + 0.02 && pl.wz >= bx.min[2] - 0.02 && pl.wz <= bx.max[2] + 0.02) insideXY += 1;
  }
  ok(upFacing === data.plates.length, `⑥ 全部序号牌法向朝上(|ny| ≥0.85,实际 ${upFacing}/${data.plates.length}；改前挂侧面时 4/8 被邻包遮挡)`);
  ok(aboveTop === data.plates.length, `⑥ 全部牌心在所属包顶之上 0.00~0.20m(实际 ${aboveTop}/${data.plates.length})`);
  ok(insideXY === data.plates.length, `⑥ 全部牌心俯视投影落在所属包 x/z 范围内(实际 ${insideXY}/${data.plates.length})`);
  ok(orphan === 0, `⑥ 每块牌都能对应到具体包(孤立 ${orphan})`);
  // 俯视互不遮挡:任意两块牌的 world AABB 不得相交(牌已平放,相交即互相压住)
  let overlap = 0;
  for (let i = 0; i < data.plates.length; i += 1) {
    for (let j = i + 1; j < data.plates.length; j += 1) {
      const a = data.plates[i]; const b = data.plates[j];
      const ox = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
      const oz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
      const oy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
      if (ox > 0.01 && oz > 0.01 && oy > 0.01) overlap += 1;
    }
  }
  ok(overlap === 0, `⑥ 8 块顶牌两两不相交(俯视互不遮挡,实际相交 ${overlap} 对)`);
  const fifo = (data.snap && data.snap.fifo) || null;
  ok(!!fifo && fifo.total === data.packs.length, `⑥ snapshot().fifo.total ${fifo ? fifo.total : '?'} = 包数`);
  if (fifo && fifo.total) {
    const seqs = Object.values(fifo.seqOf).sort((a, b) => a - b);
    ok(seqs.join(',') === Array.from({ length: fifo.total }, (_, i) => i + 1).join(','),
      `⑥ 序号为 1..${fifo.total} 的排列(${seqs.join(',')})`);
    ok(fifo.duplicateIds.length === 0, `⑥ 无重名包(重复 ${fifo.duplicateIds.length})`);
    ok(fifo.order.length === fifo.total && new Set(fifo.order).size === fifo.total, '⑥ 先出顺序覆盖全部包且不重复');
    const notPhysical = Object.entries(fifo.seqOf).some(([id, n]) => {
      const idx = data.packs.findIndex((p) => p.name === id);
      return idx >= 0 && idx + 1 !== n;
    });
    ok(notPhysical, '⑥ FIFO 序号 ≠ 物理创建顺序(证伪「按遍历顺序编号」)');
  }

  // ===== ⑦ 取片车 / 上料台 ↔ 作业分区:真机净距(U-19-D 阶段一补漏) =====
  // 判据与节点侧守卫 `scripts/test-cart-zone-clearance.mjs` 同口径(零重叠 + X 净距 ≥0.2),
  // 但这里量的是**浏览器主世界的真实矩阵**,不读配置——节点侧若只改配置不改几何,两边会分叉。
  ok(!!data.cart, `⑦ 场景中存在取片车 cart-rawyard 与上料台(${data.cart ? 'ok' : '缺'})`);
  if (data.cart) {
    ok(data.cart.hasHook, '⑦ __LOADINGCART__ 调试钩子在位(取片车受统一时钟驱动)');
    const ov = (a, b) => {
      const dx = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
      const dz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
      const dy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
      return dx > 0 && dz > 0 && dy > 0 ? dx * dz : 0;
    };
    const gx = (a, b) => Math.max(b.min[0] - a.max[0], a.min[0] - b.max[0]);
    for (const z of data.zones) {
      ok(ov(data.cart.table, z) === 0, `⑦ 上料台 × ${z.name} 真机零重叠(${ov(data.cart.table, z).toFixed(3)}㎡;改前 2.750㎡)`);
      ok(ov(data.cart.body, z) === 0, `⑦ 取片车 × ${z.name} 真机零重叠(${ov(data.cart.body, z).toFixed(3)}㎡;改前扫掠最大 2.197/2.865㎡)`);
      ok(gx(data.cart.table, z) >= 0.20, `⑦ 上料台 与 ${z.name} X 净距 ${gx(data.cart.table, z).toFixed(3)}m ≥ 0.20`);
      ok(gx(data.cart.body, z) >= 0.20, `⑦ 取片车 与 ${z.name} X 净距 ${gx(data.cart.body, z).toFixed(3)}m ≥ 0.20`);
    }
    // 运动构件采样:**显式推进仿真时钟**而不是等墙钟。
    //   本机 headless 软件渲染约 0.4fps,而 main.js 把 rawDelta 钳到 0.1s/帧 ⇒ 等 13.5s
    //   墙钟只推进约 0.5s 仿真,运动判据会误判"没在动"(本轮首版实测位移 0.04m)。
    //   这里直接调调试钩子的 update(dt) 推进 20s 仿真(> 一个往返周期 17.95s),
    //   每 0.5s 取一次真实盒:既能得到行程包络,又能给出"确实在动"的实测位移。
    const sweep = await page.evaluate(() => {
      const V3 = window.__CAMERA__.position.constructor;
      const M4 = window.__CAMERA__.matrixWorld.constructor;
      const root = window.__SCENE__.getObjectByName('cart-rawyard');
      const body = root && root.getObjectByName('取片车');
      const shuttle = root && root.getObjectByName('穿梭取片机构');
      const lip = root && root.getObjectByName('吸盘唇口组');
      const hook = (window.__LOADINGCART__ || [])[0];
      if (!body || !hook || typeof hook.update !== 'function') return null;
      // 逐件累加盒（**吃实例矩阵**：吸盘/唇口是 InstancedMesh，只乘 matrixWorld 会漏实例偏移）
      const boxOf = (excludeShuttle) => {
        root.updateWorldMatrix(true, true);
        const mn = [1e9, 1e9, 1e9]; const mx = [-1e9, -1e9, -1e9];
        const add = (geo, m4) => {
          if (!geo.boundingBox) geo.computeBoundingBox();
          const bb = geo.boundingBox;
          for (let i = 0; i < 8; i++) {
            const v = new V3((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).applyMatrix4(m4);
            mn[0] = Math.min(mn[0], v.x); mn[1] = Math.min(mn[1], v.y); mn[2] = Math.min(mn[2], v.z);
            mx[0] = Math.max(mx[0], v.x); mx[1] = Math.max(mx[1], v.y); mx[2] = Math.max(mx[2], v.z);
          }
        };
        body.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (excludeShuttle) { let p = o; while (p && p !== body) { if (p === shuttle) return; p = p.parent; } }
          if (o.isInstancedMesh) {
            const im = new M4();
            for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); add(o.geometry, new M4().multiplyMatrices(o.matrixWorld, im)); }
          } else add(o.geometry, o.matrixWorld);
        });
        return { min: mn, max: mx };
      };
      const boxes = [];
      const chassisZ = []; // 车体（扣除前伸吸盘臂）的 z 区间
      let cupMaxZ = -1e9;  // 吸盘唇口面的最大 z（= 最近包垛的那一帧）
      let maxStep = 0;
      let prev = boxOf(false);
      boxes.push(prev);
      for (let k = 0; k <= 40; k += 1) {
        if (k > 0) {
          hook.update(0.5); // 0.5s 仿真步长 × 40 = 20s 仿真（> 一个周期 17.95s）
          root.updateWorldMatrix(true, true);
          const b = boxOf(false);
          maxStep = Math.max(maxStep, Math.abs(b.min[2] - prev.min[2]), Math.abs(b.max[2] - prev.max[2]));
          boxes.push(b);
          prev = b;
        }
        const c = boxOf(true);
        chassisZ.push([c.min[2], c.max[2]]);
        if (lip) {
          const mn = [1e9, 1e9, 1e9]; const mx = [-1e9, -1e9, -1e9];
          const M = new M4();
          lip.updateWorldMatrix(true, true);
          if (!lip.geometry.boundingBox) lip.geometry.computeBoundingBox();
          const bb = lip.geometry.boundingBox;
          for (let i = 0; i < lip.count; i++) {
            lip.getMatrixAt(i, M);
            const w = new M4().multiplyMatrices(lip.matrixWorld, M);
            for (let j = 0; j < 8; j++) {
              const v = new V3((j & 1) ? bb.max.x : bb.min.x, (j & 2) ? bb.max.y : bb.min.y, (j & 4) ? bb.max.z : bb.min.z).applyMatrix4(w);
              mx[2] = Math.max(mx[2], v.z);
            }
          }
          cupMaxZ = Math.max(cupMaxZ, mx[2]);
        }
      }
      return { boxes, maxStep, chassisZ, cupMaxZ: cupMaxZ > -1e8 ? cupMaxZ : null, hasLip: !!lip };
    });
    ok(!!sweep, '⑦ 手动推进仿真时钟采样成功(__LOADINGCART__[0].update)');
    if (sweep) {
      ok(sweep.boxes.length === 41, `⑦ 采样 41 帧覆盖 20s 仿真 > 一个往返周期(${sweep.boxes.length})`);
      const envMinZ = Math.min(...sweep.boxes.map((b) => b.min[2]));
      const envMaxZ = Math.max(...sweep.boxes.map((b) => b.max[2]));
      // 运动证据用**包络宽度**(行程 3.0m ⇒ 盒扫掠 ≥2.5m)而不是单步位移:
      //   单步位移受采样步长与正弦缓动峰值约束(实测峰值 0.52m/s × 0.5s = 0.26m),
      //   用 0.3m 门槛会假红;包络宽度对"到底动没动"更稳健。
      ok(sweep.maxStep > 0.10, `⑦ 取片车确实在动:相邻 0.5s 采样 z 位移最大 ${sweep.maxStep.toFixed(2)}m > 0.10m`);
      ok(envMaxZ - envMinZ >= 2.5, `⑦ 行程包络宽度 ${(envMaxZ - envMinZ).toFixed(2)}m ≥ 2.5m(往返行程 3.0m,证伪"原地不动")`);
      // 注:参照取**场景内堆场构件并集的最南缘**(探针不读配置),绝对区界由节点侧
      //     `test-cart-zone-clearance.mjs` 用 STOCKYARD 兜底,两者都不得红。
      ok(envMinZ >= data.yardBox.min[2] + 0.10,
        `⑦ 行程包络 z[${envMinZ.toFixed(2)},${envMaxZ.toFixed(2)}] 最南 ${envMinZ.toFixed(2)} ≥ 堆场构件最南缘 ${data.yardBox.min[2].toFixed(2)}+0.10(改前 -37.85m,出 STOCKYARD 区界 0.85m)`);
      // ===== U-19-F:取片位贴面 + 上料台脱离行程(真机矩阵,不读配置) =====
      ok(sweep.hasLip && sweep.cupMaxZ !== null, '⑦ 前伸吸盘唇口组在位(改前吸盘挂在滑座后方、面朝 -Z)');
      if (sweep.cupMaxZ !== null) {
        const packFaceZ = Math.min(...data.packs.map((p) => p.min[2]));
        const cupGap = packFaceZ - sweep.cupMaxZ;
        ok(cupGap >= 0.05 && cupGap <= 0.12,
          `⑦ 吸盘面 ${sweep.cupMaxZ.toFixed(3)} 与包垛面 ${packFaceZ.toFixed(3)} 净距 ${cupGap.toFixed(3)}m ∈ [0.05,0.12](真机;改前 >2.3m 且方向相反)`);
      }
      if (data.cart && Array.isArray(sweep.chassisZ) && sweep.chassisZ.length) {
        const chMax = Math.max(...sweep.chassisZ.map((r) => r[1]));
        const chMin = Math.min(...sweep.chassisZ.map((r) => r[0]));
        const tMin = data.cart.table.min[2]; const tMax = data.cart.table.max[2];
        const sep = Math.max(tMin - chMax, chMin - tMax);
        ok(sep >= 0.05,
          `⑦ 上料台 z[${tMin.toFixed(2)},${tMax.toFixed(2)}] 在车体扫掠 z[${chMin.toFixed(2)},${chMax.toFixed(2)}] 之外(间隙 ${sep.toFixed(3)}m ≥ 0.05;改前同位重叠 1.65m)`);
      }
    }
  }

  // ================= ⑧ 原片包吊运行车(U-19-D 阶段二) =================
  // 判据纪律:左列数字一律从**真机世界几何**取(不读配置);相位用 seek(t) 显式定位,
  //   不等墙钟(headless 软渲染下等墙钟只会读到"没在动")。
  {
    const hasCrane = await page.evaluate(() => !!(window.__RAWCrane__ && window.__RAWCrane__.enabled));
    ok(hasCrane, '⑧ 行车模块已装配(__RAWCrane__.enabled)');
    const cr = await page.evaluate(() => {
      const crane = window.__RAWCrane__;
      const sc = window.__SCENE__;
      const V3 = window.__CAMERA__.position.constructor;
      const M4 = window.__CAMERA__.matrixWorld.constructor;
      const aabb = (obj) => {
        const mn = [1e9, 1e9, 1e9]; const mx = [-1e9, -1e9, -1e9];
        const add = (geo, m4) => {
          if (!geo.boundingBox) geo.computeBoundingBox();
          const bb = geo.boundingBox;
          for (let i = 0; i < 8; i++) {
            const v = new V3((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z).applyMatrix4(m4);
            mn[0] = Math.min(mn[0], v.x); mn[1] = Math.min(mn[1], v.y); mn[2] = Math.min(mn[2], v.z);
            mx[0] = Math.max(mx[0], v.x); mx[1] = Math.max(mx[1], v.y); mx[2] = Math.max(mx[2], v.z);
          }
        };
        obj.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (o.isInstancedMesh) {
            const im = new M4();
            for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); add(o.geometry, new M4().multiplyMatrices(o.matrixWorld, im)); }
          } else add(o.geometry, o.matrixWorld);
        });
        return { min: mn, max: mx };
      };
      const yard = sc.getObjectByName('原片堆场');
      const root = sc.getObjectByName('原片吊运行车');
      if (!yard || !root) return { err: 'no-crane' };
      const P = crane.snapshot().period;
      const snap0 = crane.snapshot();
      const unit = sc.getObjectByName(snap0.packName);

      // ① 结构清点(具名构件 + 实例化组)
      const names = {};
      const instanced = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        if (o.isInstancedMesh) { instanced.push({ name: o.name, count: o.count }); return; }
        names[o.name] = (names[o.name] || 0) + 1;
      });

      // ② 逐相位采样:高部件最低点 / 吊具最低点 / 包随动 / 走行净空
      const highParts = ['行车运行轨道梁', '行车主梁', '行车端车', '小车车体'];
      const rigParts = ['吸盘横担', '吊具吊索', '吸盘组', '吸盘座组'];
      const phases = [];
      let highMin = 1e9; let rigMin = 1e9;
      const packSamples = [];
      const carry = [];
      const restY = []; // 松钩相位:包交回哪个组 + 底边标高(顺序推进才有意义,不能跳相位)
      for (let i = 0; i <= 24; i += 1) {
        const f = i / 24;
        crane.seek(P * f);
        const s = crane.snapshot();
        // 坑(M2 P3-8b):seek 只写 joints 的 transform,世界矩阵要**显式更新**;
        //   吊具件是单元的**兄弟**,unit.updateWorldMatrix 刷不到它们 → 那 25 次采样会退化成
        //   同一张滞后快照(横担/吸盘其实随吊钩升降,读到的是上一渲染帧)。
        for (const n of highParts) {
          const o = sc.getObjectByName(n);
          if (!o) continue;
          o.updateWorldMatrix(true, false);
          const b = aabb(o);
          highMin = Math.min(highMin, b.min[1]);
        }
        for (const n of rigParts) {
          const o = sc.getObjectByName(n);
          if (!o) continue;
          o.updateWorldMatrix(true, false);
          const b = aabb(o);
          rigMin = Math.min(rigMin, b.min[1]);
        }
        if (s.loaded) {
          unit.updateWorldMatrix(true, false);
          const p = unit.getWorldPosition(new V3());
          packSamples.push({
            f, kind: s.kind, dx: +(p.x - (yard.position.x + s.pack.x)).toFixed(5),
            dy: +(p.y - s.pack.yBottom).toFixed(5), dz: +(p.z - (yard.position.z + s.pack.z)).toFixed(5),
          });
        }
        // 注意:seek 只写 joints/pack 的变换,世界矩阵要**显式更新**再量盒(否则读到上一相位)
        unit.updateWorldMatrix(true, true);
        if (s.kind === 'traverse') carry.push({ f, ...aabb(unit) });
        if (!s.loaded && s.kind === 'release') {
          const p = unit.getWorldPosition(new V3());
          restY.push({ f, leg: s.leg, y: +p.y.toFixed(4), parent: s.packAttachedTo });
        }
        phases.push({ f, kind: s.kind, leg: s.leg, loaded: s.loaded, parent: s.packAttachedTo });
      }
      // ④ 构件运动性(证伪"被静态合批烘死")
      const wpos = (n) => {
        const o = sc.getObjectByName(n);
        if (!o) return null;
        o.updateWorldMatrix(true, false);
        const p = o.getWorldPosition(new V3());
        return [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)];
      };
      crane.seek(P * 0.02); const m0 = { bar: wpos('吸盘横担'), trolley: wpos('小车车体'), rail: wpos('行车运行轨道梁'), stand: wpos('周转架顶梁') };
      crane.seek(P * 0.60); const m1 = { bar: wpos('吸盘横担'), trolley: wpos('小车车体'), rail: wpos('行车运行轨道梁'), stand: wpos('周转架顶梁') };
      // ⑤ 走行净空参照:规格标签牌顶(真机 AABB)+ 既存包垛顶
      const labels = [];
      yard.traverse((o) => { if (/^规格标签\d+$/.test(o.name)) labels.push(aabb(o).max[1]); });
      const packTops = [];
      yard.traverse((o) => { if (/包$/.test(o.name) && !/组$/.test(o.name)) packTops.push(aabb(o).max[1]); });
      // ⑥ 周转架垫木顶面(落包支承面)
      const sleepers = [];
      root.traverse((o) => { if (o.isMesh && o.name === '周转架垫木') sleepers.push(aabb(o).max[1]); });
      return {
        names, instanced, highMin: +highMin.toFixed(3), rigMin: +rigMin.toFixed(3),
        packSamples, carry, restY, m0, m1,
        labelTop: Math.max(...labels), packTop: Math.max(...packTops),
        sleeperTop: Math.max(...sleepers), period: P, snap0,
      };
    });
    ok(!cr.err, `⑧ 行车与堆场节点存在(${cr.err || 'ok'})`);
    if (!cr.err) {
      // 结构清点:改前是"没有吊运设施",判据锁死到件名与件数(缺失/改名都会红)
      ok(cr.names['行车运行轨道梁'] === 2, `⑧ 运行轨道梁 2 条(实际 ${cr.names['行车运行轨道梁'] || 0})`);
      ok(cr.names['行车主梁'] === 1 && cr.names['行车端车'] === 2, `⑧ 单主梁 + 端车 ×2(实际 ${cr.names['行车主梁'] || 0}/${cr.names['行车端车'] || 0})`);
      ok(cr.names['小车车体'] === 1 && cr.names['吸盘横担'] === 1, '⑧ 小车与吸盘横担各 1');
      const cupIM = cr.instanced.find((x) => x.name === '吸盘组');
      ok(!!cupIM && cupIM.count === 8, `⑧ 吸盘组 8 只(实际 ${cupIM ? cupIM.count : 0})`);
      ok(cr.names['周转架垫木'] === 2 && cr.names['周转架靠背柱'] === 2 && cr.names['周转架顶梁'] === 1 && cr.names['周转架前挡脚'] === 1,
        '⑧ 周转架 = 垫木 ×2 + 靠背柱 ×2 + 顶梁 + 前挡脚');
      // 悬挂性:轨道/主梁/端车/小车全程不落地(悬挂式,改门式会带来落地立柱)
      ok(cr.highMin >= 8.5, `⑧ 承轨/桥架/小车最低点 ${cr.highMin.toFixed(2)} ≥ 8.5(悬挂式:不落地、不压设备)`);
      ok(cr.rigMin >= 2.0, `⑧ 吊具(横担/吊索/吸盘)最低点 ${cr.rigMin.toFixed(2)} ≥ 2.0(不触地)`);
      // 包随动:带载相位真机世界位姿 = sim 位姿(≤6mm;证伪"包挂在吊具上但在另一个坐标")
      const maxD = Math.max(...cr.packSamples.map((s) => Math.max(Math.abs(s.dx), Math.abs(s.dy), Math.abs(s.dz))));
      ok(cr.packSamples.length >= 8, `⑧ 带载采样 ${cr.packSamples.length} 帧 ≥ 8`);
      ok(maxD <= 0.006, `⑧ 带载时包体与 sim 位姿逐帧一致(最大偏差 ${maxD.toFixed(4)}m ≤ 0.006)`);
      // 走行净空:包底 ≥ 规格标签牌顶 + 0.10
      const carryMin = Math.min(...cr.carry.map((c) => c.min[1]));
      ok(cr.carry.length >= 2, `⑧ 走行采样 ${cr.carry.length} 帧 ≥ 2`);
      ok(carryMin >= cr.labelTop + 0.10, `⑧ 带载走行包底 ${carryMin.toFixed(2)} ≥ 规格标签牌顶 ${cr.labelTop.toFixed(2)} + 0.10`);
      // 落包:腿 0 松钩后停在周转架(父组 = 堆场组,底边 = 垫木顶 ±0.01);
      //       腿 1 松钩后逐位复原回原架槽(父组 = 北侧玻璃包组,底边 = 实测 0.156)
      const onStand = cr.restY.find((r) => r.leg === 0 && /原片堆场/.test(r.parent));
      const backHome = cr.restY.find((r) => r.leg === 1 && /包组/.test(r.parent));
      ok(!!onStand, `⑧ 腿0 落包后吊运单元交回堆场组(实际 ${cr.restY.map((r) => `L${r.leg}:${r.parent}`).join(' , ')} )`);
      if (onStand) ok(Math.abs(onStand.y - cr.sleeperTop) <= 0.01, `⑧ 落包底边 ${onStand.y.toFixed(3)} = 周转架垫木顶 ${cr.sleeperTop.toFixed(3)}(±0.01)`);
      ok(!!backHome, '⑧ 腿1 松钩后包逐位复原回原架槽');
      if (backHome) ok(Math.abs(backHome.y - 0.156) <= 0.01, `⑧ 回架底边 ${backHome.y.toFixed(3)} = 改前实测 0.156(±0.01)`);
      // 运动性:主梁/小车在动,轨道梁/周转架静止(防"合批烘死"与"整台车一起漂")
      const dBarX = Math.abs(cr.m1.bar[0] - cr.m0.bar[0]);
      const dTrZ = Math.abs(cr.m1.trolley[2] - cr.m0.trolley[2]);
      const dRail = Math.abs(cr.m1.rail[0] - cr.m0.rail[0]) + Math.abs(cr.m1.rail[2] - cr.m0.rail[2]);
      const dStand = Math.abs(cr.m1.stand[0] - cr.m0.stand[0]) + Math.abs(cr.m1.stand[2] - cr.m0.stand[2]);
      ok(dBarX >= 2.0, `⑧ 吸盘横担随大车走行 ${dBarX.toFixed(2)}m ≥ 2.0(证伪"吊具被合批烘死")`);
      ok(dTrZ >= 0.8, `⑧ 小车沿主梁走行 ${dTrZ.toFixed(2)}m ≥ 0.8`);
      ok(dRail <= 0.001 && dStand <= 0.001, `⑧ 轨道梁/周转架静止(${dRail.toFixed(3)}/${dStand.toFixed(3)} ≤ 0.001)`);
      // 吊运目标 = 先进先出首包(与牌面序号同源;不是"随手挑一包")
      const firstPack = data.snap && data.snap.fifo && data.snap.fifo.order ? data.snap.fifo.order[0] : '';
      ok(!!firstPack && cr.snap0.packName === `${firstPack}-吊运单元`,
        `⑧ 吊运目标 = FIFO 首包(${firstPack || '?'} → ${cr.snap0.packName})`);
    }
  }

  ok(data.frameErrors === 0, `⑥ 帧异常 ${data.frameErrors} = 0`);
  ok(pageErrors.length === 0, `⑥ PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? `:${pageErrors[0].slice(0, 120)}` : ''}`);

  if (SHOT) {
    // 机位:堆场中心南侧外 8.5m、高 7.2m,俯看两架;截图前先确认画面里有包(防拍错区域)
    await page.evaluate(() => {
      const c = window.__CAMERA__; const t = window.__CONTROLS__;
      c.position.set(-45.5, 7.2, -21.5);
      t.target.set(-49.2, 1.1, -30.2);
      t.update(); c.updateMatrixWorld(true);
    });
    await page.waitForTimeout(1200);
    const pre = await page.evaluate(() => {
      const yard = window.__SCENE__.children.find((o) => o.name === '原片堆场');
      const V3 = window.__CAMERA__.position.constructor;
      const c = new V3(-49.2, 1.2, -30.2).project(window.__CAMERA__);
      return { inView: Math.abs(c.x) < 0.6 && Math.abs(c.y) < 0.6, hasYard: !!yard };
    });
    ok(pre.hasYard && pre.inView, `⑥ 截图前置:堆场中心投影落在视口中央 60% 内`);
    await page.evaluate(() => Promise.race([
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      new Promise((r) => setTimeout(r, 3000)),
    ]));
    await page.screenshot({ path: SHOT, timeout: 90000, animations: 'disabled' });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 80000, `⑥ 截图落盘 ${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} B > 80KB`);
  }

  console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
  if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); process.exitCode = 1; }
} catch (e) {
  console.log(`\n探针异常：${e && e.message ? e.message : e}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
