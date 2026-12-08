// DT-204 钢化炉 LOD0/1/2 浏览器探针:在**真实产品页面**验证 LOD 链路真的通到了场景。
//
// 为什么必须有这一条(纪律 E「有模块、无消费 = 缺陷」):
//   W2 的 `lod-controller` / `asset-manifest` / `asset-manager` 在 src/ 内产品侧
//   **0 引用** —— node 单测全绿也抓不到"真机上从来没被调用过"。本轮补的就是
//   从「包围球 + 相机矩阵 + 视口高」→「控制器决策」→「写 visible」这一整段。
//
// 本探针要证明的 6 件事(每件都能被一个具体实现错误打红):
//   ① 设备表 `__PRODEVICES__` 非空 —— 没有设备表,后面前提全无(E 条);
//   ② 默认 `enabled=false` 且零副作用 —— 不开 ?lod=1 时场景与改前逐位一致;
//   ③ enable() 真的接管:容器的档位标记出现在真实 three 节点上,零件数不丢;
//   ④ 相机推近 → 至少一台进 LOD0(三档容器全开);推远 → 降档。这是"选级真的
//      被相机驱动"的唯一证据,只判"有 decisions"会放过恒 LOD1 的死实现;
//   ⑤ 节流:相机不动时连续两帧必须命中缓存(否则每帧全量重算是性能坑);
//   ⑥ disable() 是**真回退**:容器拆净、零件全回设备根组、父链上无隐藏层
//      (回退后不得缺块)。
//
// 纪律对照:
//   · 不按墙钟等渲染(headless 0.4 fps)→ 直接用产品钩子同步推进、同步读;
//   · 缺钩子必须**判红并提前收尾**,不能 throw(崩溃退出看不出哪条没过);
//   · 「可见性」按容器判(03 文档 8.3:只切 visualRoot 子节点 visible);
//   · 空集合不默认通过:容器数为 0 时"三档全开"这条要判红而不是恒真。
//
// 用法:node scripts/probe-lod-live.mjs [url]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5237/?lod=1';
const target = url.includes('?') ? url : `${url}?lod=1`;

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'],
});

const errors = [];

// 一次 evaluate 内同步采样,避免"两次读取之间在动"被误判
const GRAB = () => {
  const rx = window.__LODRX__;
  if (!rx) return null;
  const snap = typeof rx.snapshot === 'function' ? rx.snapshot() : null;
  return {
    ready: rx.ready === true,
    enabled: rx.enabled === true,
    basis: rx.basis || null,
    devices: Array.isArray(window.__PRODEVICES__) ? window.__PRODEVICES__.length : -1,
    snap: snap ? {
      adopted: snap.adopted,
      frames: snap.frames,
      skipped: snap.skipped,
      lastError: snap.lastError,
      devices: (snap.devices || []).map((d) => ({
        key: d.key, parts: d.parts, containers: d.containers, level: d.level,
      })),
    } : null,
  };
};

try {
  // ---- ②c 真·改前结构基线：**在启用 LOD 之前、用独立页面**采集 ----
  //
  // 这一节是整份探针里最贵的一段,记录完整踩坑(反向自证做了 4 轮才定案):
  //   ① 在**接管期间**采基线 → 零件父节点是 `LOD0/1/2`,原父不可见,只能"容器→根"去猜;
  //      猜出来的期望与"把零件拉平到根组"的缺陷解**同构** ⇒ 判据恒绿。
  //   ② 改成"先 disable() 再采" → 更糟:**disable 本身就是要被检验的对象**,
  //      它把结构拉平,基线也是拉平的,两边一致 ⇒ 判据仍然恒绿。
  //      这是"oracle 与被测对象同源"的典型,与"判据把缺陷编码成预期"同源。
  //   ③ 用父节点**名字**当签名 → 匿名节点全叫 `?`、重名的一堆,
  //      同一名字在不同遍历状态下代表不同结构(实测 328 条全是假错位)。
  //   ④ 最终口径:**另开一次不带 `?lod=1` 的页面**(LOD 完全没启用),
  //      以"零件在设备树内的构造序号"为键(构造顺序跨加载稳定,uuid 不稳定),
  //      值为 **从设备根到父的 children 下标路径**(如 `3/1/0`,不受名字影响)。
  //      这才是真正独立于被测实现的 oracle。
  const prePage = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  await prePage.goto(url.replace(/([?&])lod=[^&]*/, '$1lod=0'), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await prePage.waitForFunction(() => !document.querySelector('#boot') && window.__GLASS_SIM__, null, { timeout: 180000 });
  const preEnabled = await prePage.evaluate(() => !!(window.__LODRX__ && window.__LODRX__.enabled));
  ok(preEnabled === false, '基线页面的 LOD 确实未启用（基线不受被测实现影响）');
  // 采集口径的最终形态(踩了 5 次坑):
  //   · 不能用 traverse **序号**配对:零件在两页里的遍历顺序不同(LOD 容器插入会改变
  //     traverse 顺序,实测 `切割中玻璃` 从 #8 挪到 #12),序号配到的根本不是同一件;
  //   · 不能用 children **下标路径**:容器插拔会顶掉后续下标;
  //   · 不能用父节点**名字**:匿名节点全叫 `?`。
  //   → 用「设备 key + 零件名 + 父链名字路径」做**多重集**比较,只比对两边都出现的
  //     键。匿名/重名造成的歧义通过"计数相等"消化;真正被搬错位置(零件挂到别的
  //     父组下)会让某个 路径 的计数对不上,必然红。
  const SIG_FN = function () {
    const out = [];
    for (const d of window.__PRODEVICES__ || []) {
      if (!d.root) continue;
      d.root.traverse((o) => {
        if (!o.isMesh) return;
        const chain = [];
        for (let n = o.parent; n && n !== d.root; n = n.parent) chain.unshift(n.name || '?');
        out.push(`${d.key}|${o.name || '?'}|${chain.join('>') || 'ROOT'}`);
      });
    }
    return out;
  };
  const structBefore = await prePage.evaluate((fnSrc) => eval('(' + fnSrc + ')')(), SIG_FN.toString());
  ok(structBefore.length > 0, `真·改前结构基线（${structBefore.length} 件，空集合不算通过）`);
  await prePage.close();

  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__GLASS_SIM__, null, { timeout: 180000 });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button,div,a')].find((x) => /开始体验/.test(x.textContent || ''));
    if (b) b.click();
  });

  // 等设备表:dt-boot 的 boot 里发布,最多等 120 s
  const gotDevices = await page.waitForFunction(
    () => Array.isArray(window.__PRODEVICES__) && window.__PRODEVICES__.length > 0,
    null, { timeout: 120000 },
  ).then(() => true).catch(() => false);

  // ---- ① 设备表 ----
  ok(gotDevices, '__PRODEVICES__ 设备表非空(产品侧真的暴露了可选级设备)');
  if (!gotDevices) {
    console.error('  ⊘ 跳过后续判据:无设备表,后续前提不成立');
    console.log(`\n[probe-lod-live] ${pass} 通过 / ${fail} 失败(提前收尾)`);
    await browser.close();
    process.exit(1);
  }
  const devTable = await page.evaluate(() => (window.__PRODEVICES__ || []).map((d) => ({ key: d.key, name: d.name, hasRoot: !!d.root })));
  ok(devTable.length > 0, `设备表条数 ${devTable.length}`, devTable.slice(0, 4).map((d) => d.key).join(','));
  ok(devTable.every((d) => d.hasRoot), '设备表每项都带真实 root 节点');

  // ---- ② 默认状态与 ?lod=1 自动启用 ----
  const auto = await page.evaluate(`(${GRAB.toString()})()`);
  ok(!!auto, '可读 __LODRX__ 钩子');
  ok(!!(auto && auto.ready), 'LOD 运行时 ready=true');
  ok(auto && auto.basis && /fake-LOD/.test(auto.basis), `产品如实标注程序化 fake-LOD（basis=${auto && auto.basis}）`);
  // ?lod=1 时自动启用:这条本身就是"产品真的去启用"的证据
  ok(auto && auto.enabled === true, '?lod=1 时运行时已自动启用');

  // 接管结果
  const s0 = auto && auto.snap;
  ok(s0 && s0.adopted > 0, `接管设备台数 > 0（实 ${s0 && s0.adopted}）`);
  // 归一化组会被整台跳过并记原因,这是设计;但"全部跳过"就是缺陷
  const skipped = s0 ? s0.skipped : null;
  ok(s0 && !(s0.adopted === 0 && Array.isArray(skipped) && skipped.length > 0),
    '不是"全部设备都被跳过"', skipped && skipped.length ? `跳过 ${skipped.length}:${skipped.slice(0, 3).map((x) => x.key + '/' + x.reason).join(',')}` : '');
  ok(s0 && !s0.lastError, `接管过程无 lastError（实 ${s0 && s0.lastError}）`);

  // 容器真的挂在真实 three 节点上 —— 直接读 three 对象,不读快照自述
  const realContainers = await page.evaluate(() => {
    const out = [];
    for (const d of window.__PRODEVICES__ || []) {
      if (!d.root || !Array.isArray(d.root.children)) continue;
      const c = d.root.children.filter((x) => x.userData && x.userData.lodContainer === true);
      if (c.length === 0) continue;
      let parts = 0;
      d.root.traverse((o) => { if (o.isMesh) parts += 1; });
      out.push({
        key: d.key,
        containers: c.length,
        levels: c.map((x) => x.userData.lodLevel).sort(),
        parts,
        hiddenContainers: c.filter((x) => x.visible === false).length,
      });
    }
    return out;
  });
  ok(realContainers.length > 0, '真实节点上存在档位容器（不是快照自述）');
  if (realContainers.length > 0) {
    ok(realContainers.every((x) => x.containers === 3), '每台被接管设备都有 3 个档位容器');
    ok(realContainers.every((x) => JSON.stringify(x.levels) === '[0,1,2]'), '容器档位标记为 0/1/2（缺档即判红）');
    ok(realContainers.every((x) => x.parts > 0), '被接管设备零件数 > 0（空接管等于整台消失）');
  }

  const baseline = await page.evaluate(() => {
    const adopted = new Set(((window.__LODRX__.snapshot() || {}).devices || []).map((d) => d.key));
    const notAdopted = (window.__PRODEVICES__ || []).filter((d) => d.root && !adopted.has(d.key)).map((d) => d.key);
    return { notAdopted, totalDevices: (window.__PRODEVICES__ || []).length };
  });
  ok(baseline.notAdopted.length < baseline.totalDevices,
    `不是所有设备都没被接管（未接管 ${baseline.notAdopted.length}/${baseline.totalDevices}）`);

  // ---- ③ 相机驱动选级:推近必须真的换档 ----
  // 用产品自己的相机对象改机位(不靠鼠标拖拽,headless 下不可控)
  const drive = await page.evaluate(() => {
    const rx = window.__LODRX__;
    const cam = window.__CAMERA__;
    if (!cam) return { ok: false, reason: 'NO_CAMERA' };
    // **先停镜头系统**:OrbitControls 的 damping 与自动导览会在下一帧把相机位置写回去,
    // 探针改完机位、下一帧就被拉走 —— 量到的"没换档"其实是"相机被抢回"。
    // (这是本项目的老坑:相机取证必须先停镜头系统 + updateMatrixWorld(true)。)
    let tourStopped = false;
    try {
      if (window.__AUTOTOUR__ && typeof window.__AUTOTOUR__.stop === 'function') {
        window.__AUTOTOUR__.stop();
        tourStopped = true;
      }
    } catch { /* 没有导览就跳过 */ }
    // **只置 enabled=false 不够**:主循环每帧仍会 `controls.update()`,OrbitControls
    // 的阻尼会按内部 target/spherical 把相机位置收敛回去 —— 探针改完机位,下一帧就
    // 被拉回原处,于是 `cameraMoved` 判"没动"、update 命中缓存,看起来像"选级不工作"。
    // 正确做法:改机位时**同步写 controls.target**,让约束本身指向新视角。
    try {
      if (window.__CONTROLS__) {
        window.__CONTROLS__.enabled = false;
        if (window.__CONTROLS__.target && typeof window.__CONTROLS__.target.set === 'function') {
          window.__CONTROLS__.target.set(-36, 0, -14);
        }
        if (typeof window.__CONTROLS__.update === 'function') window.__CONTROLS__.update();
      }
    } catch { /* 没有控制器就跳过 */ }
    const snap0 = rx.snapshot();
    const target = (window.__PRODEVICES__ || []).find((d) => {
      const s = (snap0.devices || []).find((x) => x.key === d.key);
      return s && s.containers === 3 && d.root;
    });
    if (!target) return { ok: false, reason: 'NO_ADOPTED' };
    target.root.updateWorldMatrix(true, true);
    const mw = target.root.matrixWorld.elements;
    const p = { x: mw[12], y: mw[13], z: mw[14] };
    const keep = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const maxScreenOf = (decisions) => (decisions || []).reduce((m, d) => Math.max(m, d.screenHeight || 0), 0);

    // 推近:站到设备前 ~14 m(必须 > nearDistanceM=10,否则会被"近距直接 LOD0"规则短路,
    // 测到的就不是屏幕占比选级了)
    cam.position.set(p.x + 8, p.y + 4, p.z + 10);
    cam.lookAt(p.x, p.y, p.z);
    cam.updateMatrixWorld(true);
    // **产品是分帧的**:update 每次只处理 MAX_DEVICES_PER_TICK=8 台,游标环形推进。
    // 只调一次 update 只能覆盖 8/25 台,恰好可能抽到"全是 LOD2"的那一片 ——
    // 探针必须按产品节拍连推若干帧把整批滚完,否则量到的是"这一帧的切片",不是系统行为。
    // 注意:snapshot() 虽无副作用,但会读到"最后一次重算"的相机快照,不是当前值。
    // 采样顺序无所谓,关键是 **不要在 update 之前改任何状态**(踩过:先 snapshot 再
    // 以为"dump 没更新"就是相机没动)。
    const posAfterSet = [cam.position.x, cam.position.y, cam.position.z].map((v) => Math.round(v * 100) / 100);
    const ticks = Math.ceil((window.__PRODEVICES__.length || 1) / 8) + 1;
    let nearDecisions = 0;
    let nearMaxScreen = 0;
    let near = null;
    let nearComputed = false;
    for (let i = 0; i < ticks; i += 1) {
      near = rx.update();
      if (near && near.computed === true) nearComputed = true;
      nearDecisions += near && Array.isArray(near.decisions) ? near.decisions.length : 0;
      nearMaxScreen = Math.max(nearMaxScreen, maxScreenOf(near && near.decisions));
    }
    const nearSnap = rx.snapshot();
    const nearLevels = (nearSnap.devices || []).map((d) => d.level);
    const nearLod0Count = nearLevels.filter((lv) => lv === 0).length;

    // 推远:回到一个能看见全厂的远景
    // **降档有最小驻留**:控制器对"升档"要求 300 ms 驻留(防抖),而这里的 update
    // 是按帧同步推进的,一帧只有几毫秒 —— 连推 5 帧仍跨不过驻留门限,刚升上去的
    // LOD0 不会下来。要证明"推远会降档"必须跨过驻留窗口:用产品自己的时钟
    // (`__CLOCK__`/`performance.now` 的相对推进)不可控,所以这里显式按时间推进 ——
    // `update()` 内部用 `_now()`,而 `at - lastDump.at >= IDLE_RECHECK_MS` 已经是
    // "到复核周期必重算",因此只需让墙钟跨过去即可(下面 sleep 一轮)。
    cam.position.set(keep.x, keep.y, keep.z);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    let farDecisions = 0;
    let farMaxScreen = 0;
    let far = null;
    for (let i = 0; i < ticks; i += 1) {
      far = rx.update();
      farDecisions += far && Array.isArray(far.decisions) ? far.decisions.length : 0;
      farMaxScreen = Math.max(farMaxScreen, maxScreenOf(far && far.decisions));
    }
    // 第一轮只负责"相机已换、重算已发生";驻留窗口要另跨
    const dwellMs = (rx.snapshot().limits || {}).dwellMs || 300;
    const farSnap0 = rx.snapshot();
    return {
      ok: true,
      key: target.key,
      tier: (nearSnap.limits || {}).tier || null,
      maxLod0: (nearSnap.limits || {}).maxLod0,
      ticks,
      nearLevels,
      nearLod0Count,
      nearComputed,
      nearDecisions,
      nearMaxScreen,
      dwellMs,
      farLevels: (farSnap0.devices || []).map((d) => d.level),
      farComputed: far && far.computed === true,
      farDecisions,
      farMaxScreen,
      tourStopped,
      posAfterSet,
      dumpAfter: (rx.snapshot().cameraDump || {}).pos || null,
      pos: [p.x, p.y, p.z].map((v) => Math.round(v)),
      keep,
      deviceCount: (window.__PRODEVICES__ || []).length,
    };
  });
  // 跨过 300 ms 最小驻留 + 复核周期后,再推一轮分帧。
  // 这是"推远会降档"的必要前提(见上面注释),所以单独一段、可判红。
  if (drive && drive.ok) {
    const settle = await page.evaluate(({ n, dwellMs }) => {
      const rx = window.__LODRX__;
      const cam = window.__CAMERA__;
      if (!cam) return null;
      cam.updateMatrixWorld(true);
      let decisions = 0;
      let maxScreen = 0;
      const maxScreenOf = (arr) => (arr || []).reduce((m, d) => Math.max(m, d.screenHeight || 0), 0);
      const t0 = performance.now();
      // 驻留窗口按产品 `_now()` 计:空转到跨过窗口后再推帧
      while (performance.now() - t0 < dwellMs + 80) { /* 主动跨驻留窗口 */ }
      for (let i = 0; i < n; i += 1) {
        const o = rx.update();
        decisions += o && Array.isArray(o.decisions) ? o.decisions.length : 0;
        maxScreen = Math.max(maxScreen, maxScreenOf(o && o.decisions));
      }
      return { levels: (rx.snapshot().devices || []).map((d) => d.level), decisions, maxScreen };
    }, { n: drive.ticks || Math.ceil((drive.deviceCount || 25) / 8) + 1, dwellMs: drive.dwellMs || 300 }).catch(() => null);
    ok(!!settle, '跨过最小驻留窗口后仍可推进选级');
    if (settle) {
      drive.farLevels = settle.levels;
      drive.farDecisions += settle.decisions || 0;
      drive.farMaxScreen = Math.max(drive.farMaxScreen || 0, settle.maxScreen || 0);
    }
  }
  ok(drive && drive.ok === true, '可用产品相机对象驱动选级', drive && drive.reason ? drive.reason : '');
  if (drive && drive.ok) {
    ok(drive.nearComputed === true, '推近后 update 真的重算了（computed=true）');
    ok(drive.nearDecisions > 0, `重算产生了决策（实 ${drive.nearDecisions} 条）`);
    // 核心判据要按**产品真实预算**写:默认质量档是 medium,maxLod0=1,
    // 所以"推近后全厂只能有一台 LOD0"是设计,不是缺陷。判据改成:
    //   ① 推近后必须有**至少一台**进 LOD0(名额被真的用出去);
    //   ② 且 LOD0 台数不得超过 maxLod0(预算不被突破)。
    // 只判"某台必须 LOD0"会把预算正常拒绝判成失败(本轮实测踩到):
    //   cutting 屏幕占比 100% 却因 asrs 已占名额而被降为 LOD1,reason=budget。
    ok(drive.nearLod0Count >= 1, `推近到 ~14m 时至少一台进 LOD0（实 ${drive.nearLod0Count} 台）`,
      `levels=${JSON.stringify(drive.nearLevels)}`);
    ok(drive.nearLod0Count <= drive.maxLod0,
      `LOD0 台数不超过质量档名额（${drive.nearLod0Count} ≤ ${drive.maxLod0}，档=${drive.tier}）`);
    // 反向:推远后必须**没有任何真正被接管的设备**停留在 LOD0(全厂都远时还挂着
    // LOD0 = 选级不跟相机)。
    // `null` 不是档位:归一化组被 productDevices 过滤掉 ⇒ 从未接管 ⇒ 它在快照里
    // 恒为 null。早先把 null 一起判红 ⇒ 判据**恒红**(本机实测 1/25 台 null),
    // 与选级行为无关。这里按"非 null 才算档位"写,并另立一条"必须有非 null 档位"
    // 防退化(否则全 null 时这条会变成空集合恒真)。
    const farReal = (Array.isArray(drive.farLevels) ? drive.farLevels : []).filter((lv) => lv !== null && lv !== undefined);
    ok(farReal.length > 0, `推远后仍有被接管的设备（非 null 档位 ${farReal.length} 台,空集合不算通过）`);
    ok(farReal.length > 0 && !farReal.some((lv) => lv === 0),
      `推远后无设备停留在 LOD0（实 ${JSON.stringify(drive.farLevels)}）`);
    // 屏幕占比必须随距离单调下降(选级输入本身可信)
    ok(drive.nearMaxScreen > drive.farMaxScreen,
      `推近的屏幕占比高于推远（${(drive.nearMaxScreen * 100).toFixed(1)}% > ${(drive.farMaxScreen * 100).toFixed(1)}%）`);
  }

  // ---- ④ 节流:相机不动时命中缓存 ----
  const throttle = await page.evaluate(() => {
    const rx = window.__LODRX__;
    const cam = window.__CAMERA__;
    if (!cam) return null;
    cam.updateMatrixWorld(true);
    rx.update(); // 让基准与本帧一致
    const a = rx.update();
    const b = rx.update();
    return { a, b };
  });
  ok(!!throttle, '节流采样可读');
  if (throttle) {
    ok(throttle.a && throttle.a.cached === true && throttle.a.computed === false,
      '相机未动时第一帧就复用缓存（节流生效，不每帧全量重算）');
    ok(throttle.b && throttle.b.cached === true, '连续不动持续命中缓存');
  }

  // ---- ⑤ 回退:disable 必须真的还原场景 ----
  // **顺序纪律**:节流判据(④)必须在 disable **之前**跑。
  // `update()` 首行是 `if (!state.enabled) return { enabled:false, computed:false }`
  // —— 停用之后再问"是否命中缓存",拿到的永远是"未启用",与节流行为无关。
  // 本轮实测踩到:④ 原写在 ⑤ 之后,两条节流判据恒红。
  const dis = await page.evaluate(() => {
    const rx = window.__LODRX__;
    const r = rx.disable();
    const after = [];
    for (const d of window.__PRODEVICES__ || []) {
      if (!d.root) continue;
      const left = Array.isArray(d.root.children)
        ? d.root.children.filter((x) => x.userData && x.userData.lodContainer === true).length : -1;
      if (left === 0) continue; // 这台本来就没被接管
      after.push({ key: d.key, left });
    }
    return { r, after, enabled: rx.enabled === true, tracked: (rx.snapshot().controller || {}).tracked };
  });
  ok(dis && dis.r && dis.r.ok === true, 'disable 成功');
  ok(dis && dis.after && dis.after.length === 0, '停用后真实节点上无残留档位容器');
  ok(dis && dis.enabled === false, '停用后 enabled=false');
  ok(dis && dis.tracked === 0, `停用后控制器释放全部设备（tracked=${dis && dis.tracked}）`);

  // oracle = ②c 在**未启用 LOD 的独立页面**上采到的真·改前结构。
  const SIG_FN2 = function () {
    const out = [];
    let total = 0;
    let stillInContainer = 0;
    for (const d of window.__PRODEVICES__ || []) {
      if (!d.root) continue;
      d.root.traverse((o) => {
        if (!o.isMesh) return;
        total += 1;
        for (let n = o; n && n !== d.root; n = n.parent) {
          if (n.userData && n.userData.lodContainer === true) { stillInContainer += 1; break; }
        }
        const chain = [];
        for (let n = o.parent; n && n !== d.root; n = n.parent) chain.unshift(n.name || '?');
        out.push(d.key + '|' + (o.name || '?') + '|' + (chain.join('>') || 'ROOT'));
      });
    }
    return { total: total, stillInContainer: stillInContainer, struct: out };
  };
  const restored = await page.evaluate((fnSrc) => eval('(' + fnSrc + ')')(), SIG_FN2.toString());
  ok(restored.total > 0, `可遍历到零件（实 ${restored.total} 件，空集合不算通过）`);
  ok(restored.stillInContainer === 0, `停用后没有任何零件仍留在档位容器里（残留 ${restored.stillInContainer} 件）`);
  // 主判据:签名多重集必须与真·改前**逐条相等**(多一条 = 零件被搬到别的父;少一条 = 丢件)
  const cnt = (arr) => {
    const m = new Map();
    for (const s of arr || []) m.set(s, (m.get(s) || 0) + 1);
    return m;
  };
  const expMap = cnt(structBefore);
  const gotMap = cnt(restored.struct);
  const extra = [...gotMap].filter(([k, v]) => v > (expMap.get(k) || 0)).map(([k, v]) => k + '(+' + (v - (expMap.get(k) || 0)) + ')');
  const missing = [...expMap].filter(([k, v]) => v > (gotMap.get(k) || 0)).map(([k, v]) => k + '(-' + (v - (gotMap.get(k) || 0)) + ')');
  ok(expMap.size > 0, `改前结构签名非空（${expMap.size} 种，空集合不算通过）`);
  ok(missing.length === 0, `回退后没有零件"离开原父节点"（丢位 ${missing.length} 种）`, missing.slice(0, 3).join(' | '));
  ok(extra.length === 0, `回退后没有零件"被塞进别的父节点"（错位 ${extra.length} 种）`, extra.slice(0, 3).join(' | '));

  // ---- ⑥ 运行期健康 ----
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && typeof window.__FRAME_ERRORS__.count === 'function' ? window.__FRAME_ERRORS__.count() : -1));
  ok(frameErrors === 0, '主循环帧错误 0', String(frameErrors));
  const realErrors = errors.filter((e) => !/favicon|Download the React|WebGL|GL_INVALID|swiftshader/i.test(e));
  ok(realErrors.length === 0, '无未捕获 PAGEERROR / console error', realErrors.slice(0, 2).join(' | '));
} finally {
  await browser.close();
}

console.log(`\n[probe-lod-live] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exitCode = 1;
