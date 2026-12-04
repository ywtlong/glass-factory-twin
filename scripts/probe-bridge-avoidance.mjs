// 过桥桥面 × 设备构件 干涉 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 守卫 scripts/test-bridge-avoidance.mjs 用**静态构件表**(scripts/_lib/bridge-obstacles.json,
//   2026-11-26 从真机量取)做判据;本探针从**浏览器主世界**重新量取同一批构件,做四件事:
//   ① 判据同一:用同一套 scripts/_lib/bridge-avoid.mjs 判定真机实测包围盒;
//   ② 夹具不过期:逐件同名比对 + 行程包络/组包络判据(不再有「整组并集包含」兜底);
//   ③ **相位无关**:同一会话采两次样(间隔 5s),逐件用「静止 0.15m / 运动 1.5m 或实测位移」容差,
//      ② 只判**静止构件**(运动构件单相位快照无法判定,单独按「不爆量」上界登记);
//   ④ 视觉仲裁:截图转角特写,人工可核"接驳盘不再套在机械手立柱上"。
//
// ⚠ 2026-11-28 F-07 收口 + 红队 P1-1 复算(第二版):第一版只采一次样(等 3.5s 相位)就宣称
//   "相位稳定" —— 被红队证伪:同一构建等 16s 时 ③ 有 2 条假红、等 30s 时 ② 的桥①② 出现
//   0.1/0.037 ㎡。根因是**运动构件**(炉门/装载车/打胶龙门/翻转架/机械手/在制玻璃)在不同相位
//   位置不同。本版因此改为**双采样 + 位移实测容差 + ② 只判静止构件**,并把"运动件扫掠面积"
//   单列为登记上界(不是 0 判据)。
// 用法:node scripts/probe-bridge-avoidance.mjs <url> [screenshotPath]
// 退出码即权威。
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { BRIDGES } from '../src/config/factory-layout.js';
import { verdict, selectBoxes, ANIMATED_PART } from './_lib/bridge-avoid.mjs';

let pass = 0;
const fails = [];
const passes = [];
const ok = (c, m) => { if (c) { pass += 1; passes.push(m); } else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-bridge-avoidance.mjs <url> [screenshotPath]'); process.exit(1); }

const FIX = JSON.parse(fs.readFileSync(new URL('./_lib/bridge-obstacles.json', import.meta.url), 'utf8'));
const GROUPS = [...new Set(FIX.boxes.map((b) => b.g))];

/** 逐件容差基线:静态 0.15m;运动件 1.5m(名称白名单) 与「实测 5s 位移 + 0.15」取大 */
const STATIC_TOL = 0.15;
const MOVING_TOL = 1.5;
/** 包络判据余量:登记包络之外再放宽 1.2m(包络按 45s 六相位并集量取,仍可能漏掉更长周期) */
const ENV_MARGIN = 1.2;
/** 运动构件扫掠面积上界(单相位实测,登记值;超出即报红) */
const SWEEP_MAX = 3.4;   // 实测四相位峰值 3.095(炉门/装载车/翻片/机械手),留 10% 余量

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

const MEASURE = (groups) => {
  const scene = window.__SCENE__;
  const worldBox = (obj) => {
    const g = obj.geometry; if (!g) return null;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox; obj.updateWorldMatrix(true, false);
    const e = obj.matrixWorld.elements; const pts = [];
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      pts.push([e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]);
    }
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const q of pts) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], q[i]); mx[i] = Math.max(mx[i], q[i]); }
    return { mn, mx };
  };
  const out = [];
  const found = {};
  for (const name of groups) {
    let root = null;
    scene.traverse((o) => { if (!root && o.isGroup && o.name === name) root = o; });
    found[name] = !!root;
    if (!root) continue;
    root.updateWorldMatrix(true, true);
    root.children.forEach((c) => {
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], n = 0;
      c.traverse((m) => {
        if (!m.isMesh || !m.geometry) return;
        const wb = worldBox(m); if (!wb) return;
        for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], wb.mn[k]); mx[k] = Math.max(mx[k], wb.mx[k]); }
        n += 1;
      });
      if (!n) return;
      out.push({ g: name, p: (c.name || c.type).slice(0, 18), unnamed: !c.name, x1: +mn[0].toFixed(2), x2: +mx[0].toFixed(2), z1: +mn[2].toFixed(2), z2: +mx[2].toFixed(2), y1: +mn[1].toFixed(2), y2: +mx[1].toFixed(2) });
    });
  }
  // 场景里的「未登记设备量级组」—— 只走**顶层**（遇到已登记设备即剪枝，不再下钻它的子件），
  //   并滤掉全厂级图层/结构（面积 >120 ㎡ 或纵向跨 >6m：钢结构厂房、管网层、CCTV 层…）。
  //   目的：新增一台设备而忘了登记时，探针必须报红（红队 P2-4）。
  const sceneGroups = [];
  const walk = (node) => {
    if (node.isGroup && node.name) {
      if (groups.includes(node.name)) return;
      let u = { x1: Infinity, x2: -Infinity, z1: Infinity, z2: -Infinity, y1: Infinity, y2: -Infinity }, n = 0;
      node.traverse((m) => {
        if (!m.isMesh || !m.geometry) return;
        const wb = worldBox(m); if (!wb) return;
        u.x1 = Math.min(u.x1, wb.mn[0]); u.x2 = Math.max(u.x2, wb.mx[0]);
        u.z1 = Math.min(u.z1, wb.mn[2]); u.z2 = Math.max(u.z2, wb.mx[2]);
        u.y1 = Math.min(u.y1, wb.mn[1]); u.y2 = Math.max(u.y2, wb.mx[1]);
        n += 1;
      });
      if (n) {
        const area = (u.x2 - u.x1) * (u.z2 - u.z1);
        if (area <= 120 && (u.y2 - u.y1) <= 6) {
          sceneGroups.push({ g: node.name, p: 'group', x1: +u.x1.toFixed(2), x2: +u.x2.toFixed(2), z1: +u.z1.toFixed(2), z2: +u.z2.toFixed(2), y1: +u.y1.toFixed(2), y2: +u.y2.toFixed(2) });
        }
      }
      return;
    }
    node.children.forEach(walk);
  };
  scene.children.forEach(walk);
  return { boxes: out, found, sceneGroups };
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
    Array.isArray(window.__BRIDGES__) && window.__BRIDGES__.length === 4, null, { timeout: 90000 });
  await page.waitForTimeout(3500); // 等入场飞行结束,避免相机被镜头系统覆盖

  // 关欢迎浮层 + 停四个镜头系统(否则截图永远是全景)
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });
  await page.waitForTimeout(300);

  // 双采样:间隔 5s,用于实测每个构件的位移(相位无关的容差来源)
  const s1 = await page.evaluate(MEASURE, GROUPS);
  await page.waitForTimeout(5000);
  const s2 = await page.evaluate(MEASURE, GROUPS);
  const live = s2;

  // ① 夹具构件组在真机全部存在
  const missing = Object.entries(live.found).filter(([, v]) => !v).map(([k]) => k);
  ok(missing.length === 0, `① 静态表登记的 ${GROUPS.length} 个构件组在真机全部存在${missing.length ? `(缺 ${missing.join('、')})` : ''}`);

  // 逐件位移(两次采样差):相位容差的事实来源
  const keyOf = (b) => `${b.g}|${b.p}`;
  const motionOf = new Map();
  {
    const m1 = new Map(s1.boxes.map((b) => [keyOf(b), b]));
    for (const b of s2.boxes) {
      const a = m1.get(keyOf(b));
      if (!a) continue;
      const d = Math.max(Math.abs(a.x1 - b.x1), Math.abs(a.x2 - b.x2), Math.abs(a.z1 - b.z1), Math.abs(a.z2 - b.z2));
      motionOf.set(keyOf(b), +d.toFixed(2));
    }
  }
  const isMoving = (b) => (motionOf.get(keyOf(b)) || 0) > 0.05;
  const tolOf = (b) => {
    const mo = motionOf.get(keyOf(b)) || 0;
    return ANIMATED_PART.test(b.p) ? Math.max(MOVING_TOL, mo + STATIC_TOL) : mo + STATIC_TOL;
  };

  // ② 判据同一:真机实测包围盒 → verdict
  //   口径声明(P-26 合批后绝对精度不可恢复):② 只作两件事,都不是第二 oracle ——
  //   ② a **静止构件口径**(唯一可判定的口径;运动件单相位快照不可判定)= 0 / 26.03 上界;
  //   ② b 可寻址子件口径(剔除无名合批桶)= 稳定性判据,独立于桶膨胀;
  //   精确责任值仍由 `test-bridge-avoidance` §5 以逐件静态盒锁定 20.0±0.6(唯一 oracle)。
  // 静止集合必须**确定性**：用名称白名单（ANIMATED_PART）而不是"本次实测有没有动" ——
  //   后者会让同一构建在不同相位得到不同集合、面积随之跳变（红队 P1-1 的第二个来源）。
  const movingKeys = new Set(s2.boxes.filter((b) => ANIMATED_PART.test(b.p)).map((b) => keyOf(b)));
  const staticBoxes = s2.boxes.filter((b) => !ANIMATED_PART.test(b.p));
  const liveBoxes = selectBoxes(staticBoxes);
  ok(liveBoxes.length >= 100, `② 静止构件 ${liveBoxes.length} 条(运动件 ${movingKeys.size} 条按名称白名单剔除,selectBoxes 归一口径)`);
  const expect = {
    'bridge-cut-edge': { area: 0, tol: 0.02 },
    'bridge-edge-temp': { area: 0, tol: 0.02 },
    'bridge-temp-ig': { area: 0, tol: 0.02 },
    // 2026-12-02 U-18a：均质炉北迁 13.5m（10.5,30.5 → 10.5,17.0）⇒ 桥④ 东行段不再穿炉，
    //   静止构件重叠 25.326 → **9.604**（−15.72 ≈ 炉体 13.3 + 折点 1.7 + 门/车余量）、
    //   可寻址子件 11.613 → **6.596**。
    // 2026-12-03 U-18b：桥④ 改道（起点 z 29.3→29.73 令桥面北沿贴下片台端面；南腿改 x=5.6
    //   北折后东进清洗机西端入料面 8.75）⇒ **9.604 → 0.246**、可寻址子件 **6.596 → 0.246**。
    // 2026-12-03 F-19：质检灯门架北移 0.52m（`inspectLight.z 2.62 → 2.10`）⇒ **0.246 → 0**——
    //   盒级与构件级同时归零（+X 立柱原整根穿过桥面北侧槽钢侧梁 0.010㎡）；反向自证由静态
    //   守卫 §5 以「退回改前位置」锁定。四桥真机实测与守卫逐位一致（同刻同口径）。
    'bridge-temp-lam': { area: 0, tol: 0.02, named: 0, namedTol: 0.02 },
  };
  const staticNamed = selectBoxes(staticBoxes.filter((b) => !b.unnamed));
  for (const def of BRIDGES) {
    const v = verdict(def, liveBoxes);
    const e = expect[def.id];
    ok(Math.abs(v.area - e.area) <= e.tol,
      `② ${def.id} 静止构件重叠 ${v.area}㎡ 落在期望 ${e.area}±${e.tol}${v.worst ? `(最大命中 ${v.worst.g}/${v.worst.p} ${v.worst.area}㎡)` : ''}`);
    if (e.named !== undefined) {
      const vn = verdict(def, staticNamed);
      ok(Math.abs(vn.area - e.named) <= e.namedTol,
        `② ${def.id} 剔除合批桶后的可寻址子件重叠 ${vn.area}㎡ ∈ ${e.named}±${e.namedTol}(稳定性口径，独立于桶膨胀)`);
      const known = new Set(GROUPS);
      const unknown = v.hits.filter((h) => !known.has(h.g));
      ok(unknown.length === 0, `② ${def.id} 命中全部归属夹具登记组${unknown.length ? `(未登记:${unknown.slice(0, 3).map((h) => h.g).join('、')})` : `(共 ${v.hits.length} 条)`}`);
    }
  }
  // ② 运动构件扫掠:不是 0 判据(单相位快照无法判定),只作「不爆量」登记上界
  {
    const mv = (sample) => selectBoxes(sample.boxes.filter((b) => movingKeys.has(keyOf(b))));
    let peak = 0, who = null;
    for (const [tag, sample] of [['t1', s1], ['t2', s2]]) {
      for (const def of BRIDGES) {
        const v = verdict(def, mv(sample));
        if (v.area > peak) { peak = v.area; who = `${tag}/${def.id}/${v.worst ? `${v.worst.g}·${v.worst.p}` : '-'}`; }
      }
    }
    ok(peak <= SWEEP_MAX, `② 运动构件扫掠峰值 ${peak.toFixed(3)}㎡ ≤ 登记上界 ${SWEEP_MAX}㎡(${who || '无'};逐相位快照,不作 0 判据)`);
  }
  // ② 可证伪性:把一条真实构件盒平移到桥① 走廊正中,①②③ 的"0 ㎡"必须被打破
  {
    const def = BRIDGES.find((b) => b.id === 'bridge-cut-edge');
    const a = def.points[0], b = def.points[1];
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    const probeBox = { g: '注入探针', p: '注入探针', x1: cx - 0.5, x2: cx + 0.5, z1: cz - 0.5, z2: cz + 0.5, y1: 0.8, y2: 1.2 };
    const injected = verdict(def, selectBoxes([...staticNamed, probeBox]));
    ok(injected.area > 0.8, `② 可证伪性:向桥① 首段中点注入 1×1m 构件盒 → 重叠 ${injected.area}㎡ > 0.8(证明"0 ㎡"不是恒真)`);
  }
  // ② 未登记构件组自检:场景里设备量级的具名组若与桥面重叠,必须在夹具里登记过
  {
    // 桥本体的组不算障碍（它就是桥面自己）
    const bridgeIds = new Set(BRIDGES.map((b) => b.id));
    const candidates = live.sceneGroups.filter((g) => !bridgeIds.has(g.g));
    const unknownHits = [];
    for (const def of BRIDGES) {
      const v = verdict(def, selectBoxes(candidates));
      for (const h of v.hits) unknownHits.push(`${h.g} ${h.area}㎡@${def.id}`);
    }
    ok(unknownHits.length === 0,
      `② 场景内 ${candidates.length} 个未登记设备量级具名组(桥本体已排除)与桥面重叠 ${unknownHits.length} 条(应为 0${unknownHits.length ? `:${unknownHits.slice(0, 4).join('、')}` : ''})`);
  }

  // ③ 夹具不过期:静态表 ↔ 实测表
  //   2026-11-28 F-07:删除「静态件盒 ⊆ 整组并集盒」兜底(P-26 合批后组并集跨整台设备 → 恒真)。
  //   现为三级:逐件四边(容差随实测位移) / 行程包络(登记盒 = 行程包络) / 组包络(合批拆散件)。
  const liveByKey = new Map();
  for (const b of s2.boxes) {
    const k = keyOf(b);
    if (!liveByKey.has(k)) liveByKey.set(k, []);
    liveByKey.get(k).push(b);
  }
  const unionOf = (list) => {
    const u = { x1: Infinity, x2: -Infinity, z1: Infinity, z2: -Infinity };
    for (const b of list) { u.x1 = Math.min(u.x1, b.x1); u.x2 = Math.max(u.x2, b.x2); u.z1 = Math.min(u.z1, b.z1); u.z2 = Math.max(u.z2, b.z2); }
    return Number.isFinite(u.x1) ? u : null;
  };
  const liveUnion = new Map();
  for (const g of GROUPS) liveUnion.set(g, unionOf(s2.boxes.filter((b) => b.g === g)));

  const resolveFix = (boxes, envs, unionMap, motionMap) => {
    const out = { matched: [], envelope: [], covered: [], drift: [], missing: [] };
    for (const s of boxes) {
      const mo = (motionMap && motionMap.get(keyOf(s))) || 0;
      const tol = ANIMATED_PART.test(s.p) ? Math.max(MOVING_TOL, mo + STATIC_TOL) : mo + STATIC_TOL;
      const judge = s.judge || 'box';
      const cands = liveByKey.get(keyOf(s)) || [];
      if (judge === 'box') {
        const hit = cands.find((l) => ['x1', 'x2', 'z1', 'z2'].every((f) => Math.abs(l[f] - s[f]) <= tol));
        if (hit) out.matched.push(s); else out.drift.push(`${s.g}/${s.p}`);
        continue;
      }
      if (judge === 'envelope') {
        const hit = cands.find((l) => l.x1 >= s.x1 - tol && l.x2 <= s.x2 + tol && l.z1 >= s.z1 - tol && l.z2 <= s.z2 + tol);
        if (hit) out.envelope.push(s); else out.drift.push(`${s.g}/${s.p}`);
        continue;
      }
      const reg = envs[s.g];
      const lu = unionMap.get(s.g);
      if (!reg || !lu) { out.missing.push(s.g); continue; }
      const mg = ENV_MARGIN;
      const inside = lu.x1 >= reg.x1 - mg && lu.x2 <= reg.x2 + mg && lu.z1 >= reg.z1 - mg && lu.z2 <= reg.z2 + mg;
      if (inside) out.covered.push(s); else out.drift.push(`${s.g}/${s.p}`);
    }
    return out;
  };

  const ENV = (FIX.groupEnvelopes && FIX.groupEnvelopes.unions) || {};
  const base = resolveFix(FIX.boxes, ENV, liveUnion, motionOf);
  ok(base.missing.length === 0,
    `③ 组包络判据所属组必须已登记${base.missing.length ? `(缺 ${[...new Set(base.missing)].join('、')})` : '(0 个未登记)'}`);
  ok(base.matched.length + base.envelope.length + base.covered.length === FIX.boxes.length,
    `③ 静态表 ${FIX.boxes.length} 条与真机吻合:逐件四边 ${base.matched.length} + 行程包络 ${base.envelope.length} + 组包络 ${base.covered.length}${base.drift.length ? `;漂移 ${base.drift.slice(0, 6).join('、')}` : ''}`);

  // 反向自证 1:一条 judge='box' 的静止件盒外移 2.5m → 必须判漂移(不得被组包络"吸收")
  const mutPart = FIX.boxes.map((b2, i) => (i === 0 ? { ...b2, x1: b2.x1 + 2.5, x2: b2.x2 + 2.5 } : b2));
  const rPart = resolveFix(mutPart, ENV, liveUnion, motionOf);
  ok(rPart.drift.length === 1, `③ 反向自证 1:静止件盒外移 2.5m → 判据抓到 ${rPart.drift.length} 条漂移(应为 1,证明组包络不吸收逐件漂移)`);

  // 反向自证 2:把均质炉的登记组包络整体挪 2.5m → 该组 judge='group' 的件必须全部报漂移
  {
    const G = '钢化玻璃均质炉';
    const nGroup = FIX.boxes.filter((b2) => b2.g === G && b2.judge === 'group').length;
    const mutEnv = { ...ENV, [G]: { ...ENV[G], x1: ENV[G].x1 + 2.5, x2: ENV[G].x2 + 2.5, z1: ENV[G].z1 + 2.5, z2: ENV[G].z2 + 2.5 } };
    const rEnv = resolveFix(FIX.boxes, mutEnv, liveUnion, motionOf);
    ok(rEnv.drift.length === nGroup && rEnv.drift.every((d) => d.startsWith(G)),
      `③ 反向自证 2:${G} 登记组包络整体挪 2.5m → 判据抓到 ${rEnv.drift.length} 条漂移(应为该组 group 判据件 ${nGroup} 条)`);
  }

  // ④ 运行期健康
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && window.__FRAME_ERRORS__.count ? window.__FRAME_ERRORS__.count() : 0));
  ok(frameErrors === 0, `④ 帧异常 ${frameErrors} = 0`);
  ok(pageErrors.length === 0, `④ PAGEERROR ${pageErrors.length} = 0${pageErrors.length ? `:${pageErrors[0].slice(0, 120)}` : ''}`);

  // ⑤ 视觉仲裁截图:桥① 走廊(原「接驳盘套在机械手立柱上」处)+ 桥② 起点,机位压在檐高以下
  if (SHOT) {
    const target = { x: -31, y: 0.9, z: -3.2 }; // 桥① 西行走廊中点
    await page.evaluate((t) => {
      const cam = window.__CAMERA__; const ctl = window.__CONTROLS__;
      if (!cam || !ctl) return;
      cam.position.set(t.x + 5.5, 9.5, t.z + 10.5);
      ctl.target.set(t.x, t.y, t.z);
      ctl.update();
    }, target);
    await page.waitForTimeout(450);
    const frame = await page.evaluate((t) => {
      const cam = window.__CAMERA__;
      const V = cam.position.constructor;
      const v = new V(t.x, t.y, t.z).project(cam);
      return { ndcX: v.x, ndcY: v.y, inside: Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.8, camY: cam.position.y };
    }, target);
    ok(frame.inside, `⑤ 取证机位有效:目标点投影 ndc=(${frame.ndcX.toFixed(2)},${frame.ndcY.toFixed(2)}) 在视口中央 80% 内`);
    ok(frame.camY < 12, `⑤ 机位在厂房檐高以下(${frame.camY.toFixed(1)}m < 12m,不被屋面遮挡)`);
    await page.screenshot({ path: SHOT });
    const sz = fs.statSync(SHOT).size;
    ok(sz > 80000, `⑤ 截图落盘 ${sz} B > 80KB(非空白,${SHOT})`);
  }

  console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
  if (process.env.PROBE_VERBOSE) for (const p of passes) console.log(`  ✓ ${p}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exitCode = fails.length ? 1 : 0;
} finally {
  await browser.close();
}
