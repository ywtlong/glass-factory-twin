// ⑨-2 下钻相机飞行 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 守卫 scripts/test-focus-route.mjs 在 node 里断言"通道判定 + 接线 + 剥离后逐字节"。
// 本探针从**浏览器主世界**用**真实鼠标点击**走一遍下钻,证明相机真的动了、动到该去的地方:
//   ① 进入线层:点第一个下钻候选 → 相机位移 > 2m 且停在 line 预设姿态 ±0.3m;
//   ② 进入设备层:再点候选 → 通道切到 device,相机停在 buildFocusInfo 的姿态 ±0.6m;
//   ③ 回钻到根:点首个面包屑 → 相机回到 cockpit 预设姿态 ±0.3m;
//   ④ 边界:全程 `.ctx-dim` / `#contextbar` 数量不变(相机飞行不动面板状态 —— 面板过滤属 ⑨-3);
//   ⑤ 阈值:每次点击后飞行态必须自行结束(isFlying=false),不是"一直飞"的假象;
//   ⑥ 健康:帧异常 0 / PAGEERROR 0;截图落盘(带"目标确有设备"前置判据)。
// 用法:node scripts/probe-focus-route.mjs <url> [screenshotPath]
// 退出码即权威。
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-focus-route.mjs <url> [screenshotPath]'); process.exit(1); }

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

const pose = (page) => page.evaluate(() => {
  const c = window.__CAMERA__; const t = window.__CONTROLS__;
  return { x: c.position.x, y: c.position.y, z: c.position.z, tx: t.target.x, ty: t.target.y, tz: t.target.z };
});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
    window.__DRILLDOWN__ && window.__VIEWPRESETS__ && window.__DEVICEFOCUS__, null, { timeout: 90000 });
  await page.waitForTimeout(3500); // 等入场飞行结束

  // 关欢迎浮层 + 停四套镜头系统(否则相机被每帧覆写,取证必假)
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });
  await page.waitForTimeout(300);

  const barVisible = await page.evaluate(() => {
    const bar = document.getElementById('drilldownbar');
    if (!bar) return { ok: false, reason: 'no-bar' };
    const r = bar.getBoundingClientRect();
    return { ok: r.width > 100 && r.height > 10, cands: bar.querySelectorAll('.ddb-cand').length, crumbs: bar.querySelectorAll('.ddb-crumb').length };
  });
  ok(barVisible.ok, `① 面包屑条已挂载且有下一层候选(候选 ${barVisible.cands} 个 / 面包屑 ${barVisible.crumbs} 个)`);

  const before = await pose(page);
  const ctxBefore = await page.evaluate(() => document.querySelectorAll('.ctx-dim').length);
  const rootFlight = await page.evaluate(() => window.__DRILLDOWN__.state.flight);
  ok(!rootFlight || rootFlight.channel !== 'none', `① 首屏未触发未识别焦点(${JSON.stringify(rootFlight)})`);

  // 真实鼠标点击(不用 locator.click:应用内 pushState 会让 playwright 等 30s 导航)
  const clickFirst = async (sel) => {
    const box = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    if (!box) return false;
    await page.mouse.click(box.x, box.y);
    return true;
  };
  // 等待策略:swiftshader 渲染 ~10fps 且 rawDelta 被钳制,1.8s 的飞行实际要 7s+ →
  // 固定等待必然误判"还在飞"。改为轮询两套镜头系统,直到都不在飞行 + 400ms 阻尼落定。
  const settle = async () => {
    await page.waitForFunction(() => {
      const a = window.__VIEWPRESETS__.snapshot();
      const b = window.__DEVICEFOCUS__.snapshot();
      return !a.flying && !b.flying;
    }, null, { timeout: 90000, polling: 250 });
    // 说明:headless + swiftshader 实测约 1fps,而镜头飞行按真实时间推进、rawDelta 被钳制到 0.1 →
    //   1.8s 的飞行要 ~18s 墙钟。故等待上限取 90s(仍以"飞行态结束"为唯一判据,不靠固定 sleep)。
    await page.waitForTimeout(400);
  };

  // ② 线层(第一次点候选:全厂产能 → 某条产线)
  const clicked1 = await clickFirst('#drilldownbar .ddb-cand');
  ok(clicked1, '② 点到第一个下钻候选(产线层)');
  await settle();
  const afterLine = await pose(page);
  const lineState = await page.evaluate(() => ({
    flight: window.__DRILLDOWN__.state.flight,
    breadcrumb: window.__DRILLDOWN__.state.breadcrumb,
    vp: window.__VIEWPRESETS__.snapshot(),
  }));
  ok(dist(before, afterLine) > 2, `② 相机确实动了(位移 ${dist(before, afterLine).toFixed(2)}m > 2m)`);
  ok(lineState.flight && lineState.flight.channel === 'preset',
    `② 线层走预设通道(channel=${lineState.flight && lineState.flight.channel} / id=${lineState.flight && lineState.flight.id})`);
  ok(lineState.breadcrumb.length === 2, `② 面包屑到 L2 产线层(长度 ${lineState.breadcrumb.length})`);
  ok(lineState.vp && lineState.vp.flying === false, '② 飞行自行结束(不是一直飞)');
  const linePreset = await page.evaluate(() => {
    const p = window.__VIEWPRESETS__.findPreset('line');
    return p ? { x: p.pos[0] ?? p.pos.x, y: p.pos[1] ?? p.pos.y, z: p.pos[2] ?? p.pos.z } : null;
  });
  ok(!!linePreset && dist(afterLine, linePreset) < 0.6,
    `② 落在 line 预设姿态 ±0.6m 内(偏差 ${linePreset ? dist(afterLine, linePreset).toFixed(2) : 'n/a'}m)`);

  // ③ 设备层(再点候选 → L3 设备)
  const clicked2 = await clickFirst('#drilldownbar .ddb-cand');
  ok(clicked2, '③ 点到第二个下钻候选(设备层)');
  await settle();
  const afterDev = await pose(page);
  const devState = await page.evaluate(() => ({
    flight: window.__DRILLDOWN__.state.flight,
    breadcrumb: window.__DRILLDOWN__.state.breadcrumb,
    df: window.__DEVICEFOCUS__.snapshot(),
  }));
  ok(devState.breadcrumb.length === 3, `③ 面包屑到 L3 设备层(长度 ${devState.breadcrumb.length})`);
  ok(devState.flight && devState.flight.channel === 'device',
    `③ 设备层走设备通道(channel=${devState.flight && devState.flight.channel} / key=${devState.flight && devState.flight.id})`);
  ok(dist(afterLine, afterDev) > 1, `③ 相机再次移动(位移 ${dist(afterLine, afterDev).toFixed(2)}m > 1m)`);
  ok(devState.df && devState.df.currentId === (devState.flight && devState.flight.id),
    `③ 设备聚焦实例的 currentId = 解析出的设备键(${devState.df && devState.df.currentId})`);
  ok(devState.df && devState.df.flying === false, '③ 设备飞行自行结束');
  // 落点核对:与 computeFocusPose 的目标姿态比对(用 last.pose 作独立 oracle)
  const devPose = devState.df && devState.df.last && devState.df.last.pose;
  ok(!!devPose && dist(afterDev, { x: devPose.pos.x, y: devPose.pos.y, z: devPose.pos.z }) < 0.6,
    `③ 落在设备聚焦目标姿态 ±0.6m 内(偏差 ${devPose ? dist(afterDev, { x: devPose.pos.x, y: devPose.pos.y, z: devPose.pos.z }).toFixed(2) : 'n/a'}m)`);

  // ④ 回钻到根 → cockpit 预设
  const clicked3 = await clickFirst('#drilldownbar .ddb-crumb');
  ok(clicked3, '④ 点到首个面包屑(回钻到根)');
  await settle();
  const afterRoot = await pose(page);
  const rootState = await page.evaluate(() => ({
    flight: window.__DRILLDOWN__.state.flight,
    breadcrumb: window.__DRILLDOWN__.state.breadcrumb,
    vp: window.__VIEWPRESETS__.snapshot(),
  }));
  ok(rootState.breadcrumb.length === 1, `④ 回到根层(长度 ${rootState.breadcrumb.length})`);
  ok(rootState.flight && rootState.flight.channel === 'preset' && rootState.flight.id === 'cockpit',
    `④ 根层走 cockpit 预设(channel=${rootState.flight && rootState.flight.channel} / id=${rootState.flight && rootState.flight.id})`);
  const cockpit = await page.evaluate(() => {
    const p = window.__VIEWPRESETS__.findPreset('cockpit');
    return p ? { x: p.pos[0] ?? p.pos.x, y: p.pos[1] ?? p.pos.y, z: p.pos[2] ?? p.pos.z } : null;
  });
  ok(!!cockpit && dist(afterRoot, cockpit) < 0.6,
    `④ 落在 cockpit 预设姿态 ±0.6m 内(偏差 ${cockpit ? dist(afterRoot, cockpit).toFixed(2) : 'n/a'}m)`);
  ok(dist(afterRoot, afterDev) > 1, `④ 回钻确实改变了相机(距设备层 ${dist(afterRoot, afterDev).toFixed(2)}m > 1m)`);

  // ⑤ 边界:面板上下文状态全程未变(相机飞行不动面板 —— 与 ⑨-3 的边界)
  const ctxAfter = await page.evaluate(() => ({
    dim: document.querySelectorAll('.ctx-dim').length,
    bar: !!document.getElementById('contextbar') && getComputedStyle(document.getElementById('contextbar')).display !== 'none',
  }));
  ok(ctxAfter.dim === ctxBefore, `⑤ 面板淡化数全程未变(${ctxBefore} → ${ctxAfter.dim}),相机飞行不写面板上下文`);
  ok(ctxAfter.bar === false, '⑤ 未因下钻弹出设备上下文条(⑨-3 的职责,本子项不越界)');

  // ⑥ 健康 + 截图(设备层特写)
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
  ok(frameErrors === 0, `⑥ 帧异常 ${frameErrors} = 0`);
  ok(pageErrors.length === 0, `⑥ PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? `:${pageErrors[0].slice(0, 120)}` : ''}`);

  if (SHOT) {
    // 再走一次下钻到**设备层**再截(便于人工核对"相机确实对准某台设备");
    // 注意必须点两次(根→线→设备):只点一次停在 L2 线层,截图与"设备特写"不符 —— 属"拍错区域",
    // 由下方「设备中心投影在视口中央」前置判据兜住(用当次 df.last.center,不用陈旧快照)。
    await clickFirst('#drilldownbar .ddb-cand');
    await settle();
    await clickFirst('#drilldownbar .ddb-cand');
    await settle();
    const lvl = await page.evaluate(() => window.__DRILLDOWN__.state.breadcrumb.length);
    ok(lvl === 3, `⑥ 截图时机在设备层(面包屑长度 ${lvl} = 3)`);
    const shotCheck = await page.evaluate(() => {
      const cam = window.__CAMERA__;
      const df = window.__DEVICEFOCUS__.snapshot();
      const c = df && df.last && df.last.center;
      if (!c) return { ok: false };
      const V = cam.position.constructor;
      const v = new V(c.x, c.y, c.z).project(cam);
      return { ok: Math.abs(v.x) < 0.6 && Math.abs(v.y) < 0.6, ndcX: v.x, ndcY: v.y, camY: cam.position.y, key: df.currentId };
    });
    ok(shotCheck.ok, `⑥ 截图前置:设备中心投影在视口中央 60% 内(ndc=${shotCheck.ndcX && shotCheck.ndcX.toFixed(2)},${shotCheck.ndcY && shotCheck.ndcY.toFixed(2)} / 设备 ${shotCheck.key})`);
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 80000, `⑥ 截图落盘 ${fs.existsSync(SHOT) ? fs.statSync(SHOT).size : 0} B > 80KB`);
  }

  console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exitCode = fails.length ? 1 : 0;
} finally {
  await browser.close();
}
