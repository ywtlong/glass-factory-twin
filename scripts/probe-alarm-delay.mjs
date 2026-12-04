// P2 ⑧ 第四子项 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node / 文本切片内自证;本探针从**浏览器主世界**独立取证:
//   产生侧 on/off-delay 计时器在真实运行的 AlarmCenter 实例上确实滤除瞬时尖峰、
//   抑制条件回弹、并在连续稳定后产生 / 恢复;关闭态仍即时触发;离散异常事件与
//   演示模拟源不延时;页面无帧异常 / 无 PAGEERROR。
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫 / 上一轮探针,
//   因此产品与守卫被同时改写时仍能给出独立仲裁。
// 用法:node scripts/probe-alarm-delay.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-alarm-delay.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(不读产品模块) ----------
// holdSec 6 取自项目既有最短保持量级,作为独立字面量声明(不 import 产品配置)。
// 事件产生后须先「老化」越过 hold,才能在真机上精确验证 offSec−ε / offSec 边界;
// 否则 clear 决策虽到点,仍会被 cfg.hold 并联门限挡住(首跑 30/3 已暴露)。
const EXPECT = {
  onSec: 2, offSec: 3, enabled: true, maxTracked: 24, holdSec: 6,
  spikeFrames: 1, sustainFrames: 20, agingFrames: 45, reboundFrames: 10,
  clearAlmostFrames: 29, clearLastFrames: 1,
  delta: 0.1, mark: 'DELAY0002',
};

// 共用判据:真实结果 / 伪造结果注入同一函数,防恒真陪跑
function delayCheck(r) {
  return !!r && r.enabled === EXPECT.enabled && r.onSec === EXPECT.onSec && r.offSec === EXPECT.offSec &&
    r.spikeTotal === 0 && r.spikeTracked === 0 &&
    r.sustainTotal === 1 && r.sustainActive === 1 &&
    r.agingTotal === 1 && r.agingState === 'active' &&
    r.afterShortClear === 'active' && r.offPending === 1 &&
    r.afterReboundTotal === 1 && r.afterReboundState === 'active' && r.offPendingAfterRebound === 0 &&
    r.afterAlmostClear === 'active' && r.offPendingAlmost === 1 &&
    r.afterLongClear === 'resolved' && r.finalTracked === 0 &&
    r.holdGuardState === 'active' && r.holdGuardElapsed < EXPECT.holdSec &&
    r.closedTotal === 1 && r.closedStatsEnabled === false &&
    r.injectImmediate === true && r.simInjected === true && r.frameErrors === 0;
}

// ⓪ 反向自证:先证实合法基准被接受(防恒真陪跑),再逐一变异单字段必须被拒
const BASE = {
  enabled: true, onSec: 2, offSec: 3, maxTracked: 24,
  spikeTotal: 0, spikeTracked: 0, sustainTotal: 1, sustainActive: 1,
  agingTotal: 1, agingState: 'active',
  afterShortClear: 'active', offPending: 1,
  afterReboundTotal: 1, afterReboundState: 'active', offPendingAfterRebound: 0,
  afterAlmostClear: 'active', offPendingAlmost: 1,
  afterLongClear: 'resolved', finalTracked: 0,
  holdGuardState: 'active', holdGuardElapsed: 3,
  closedTotal: 1, closedStatsEnabled: false,
  injectImmediate: true, simInjected: true, frameErrors: 0,
};
const mutate = (patch) => ({ ...BASE, ...patch });
ok(delayCheck(BASE), '⓪ 合法基准结果被接受(判据非恒假)');
ok(!delayCheck(null), '⓪ 恒空结果被拒');
ok(!delayCheck(mutate({ spikeTotal: 1 })), '⓪ 尖峰未被抑制的结果被拒');
ok(!delayCheck(mutate({ afterShortClear: 'resolved' })), '⓪ off-delay 失效的结果被拒');
ok(!delayCheck(mutate({ offPending: 0 })), '⓪ 台账不可见的结果被拒');
ok(!delayCheck(mutate({ onSec: 9 })), '⓪ onSec 被改写的结果被拒');
ok(!delayCheck(mutate({ afterReboundTotal: 2 })), '⓪ 回弹产生第二条的结果被拒');
ok(!delayCheck(mutate({ agingTotal: 2 })), '⓪ 老化期重复产生的结果被拒');
ok(!delayCheck(mutate({ afterAlmostClear: 'resolved' })), '⓪ offSec−ε 提前恢复的结果被拒');
ok(!delayCheck(mutate({ offPendingAlmost: 0 })), '⓪ 边界处台账不可见的结果被拒');
ok(!delayCheck(mutate({ holdGuardState: 'resolved' })), '⓪ 最短保持并联门限被删的结果被拒');
ok(!delayCheck(mutate({ closedTotal: 0 })), '⓪ 关闭态不再即时触发的结果被拒');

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
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => !!window.__ALARM__ && !!window.__ALARM__.instance &&
    typeof window.__ALARM__.instance.delayStats === 'function' && !!window.__SCENE__,
  null, { timeout: 90000 });
  await page.waitForFunction(() => !document.getElementById('boot'),
    null, { timeout: 90000 });
  const bootGone = await page.evaluate(() => !document.querySelector('#boot'));
  ok(bootGone, '① #boot 已移除(初始化完成;按 main.js 700ms 延迟等待后再判)');
  const title = await page.title();
  ok(!title.includes('链接不完整'), `① 非平台错误页(标题 ${title})`);
  eq(await page.evaluate(() => !!document.querySelector('canvas')), true, '① canvas 已渲染');

  // 单次同步 evaluate:浏览器主线程被占住,主循环 rAF 不会插入,保证确定性时序。
  // 期间把主循环对 update / inject 的调用临时置为 no-op,结束后按原值还原。
  const R = await page.evaluate((E) => {
    const ac = window.__ALARM__.instance;
    const proto = Object.getPrototypeOf(ac);
    const origUpdate = proto.update;
    const origInject = proto.inject;
    const savedDelay = ac.cfg.delay;
    const out = {};
    try {
      ac.update = function () { return this; };
      ac.inject = function () { return null; };
      const step = (raw, n = 1, dt = E.delta) => {
        for (let i = 0; i < n; i++) origUpdate.call(ac, dt, { devRaw: raw });
      };
      ac.reset();
      const s0 = ac.delayStats();
      out.enabled = s0.enabled; out.onSec = s0.onSec; out.offSec = s0.offSec;
      out.maxTracked = s0.maxTracked;
      // 瞬时尖峰:命中 1 帧后消失 → 不产生事件、台账清零
      step({ tempOver: 1 }, 1); step({}, 1);
      out.spikeTotal = ac.snapshot().total;
      out.spikeTracked = ac.delayStats().tracked;
      // 连续命中 20 × 0.1 = 2 仿真秒 → 产生 1 条
      step({ tempOver: 1 }, E.sustainFrames);
      out.sustainTotal = ac.snapshot().total;
      out.sustainActive = ac.activeCount();
      // 老化:条件持续命中 45 × 0.1 = 4.5 仿真秒,让事件越过 cfg.hold=6 的最短保持,
      //   使后续 offSec 边界判据不被并联门限遮蔽;已有事件时条件持续只保持、不重复产生
      step({ tempOver: 1 }, E.agingFrames);
      out.agingTotal = ac.snapshot().total;
      out.agingState = ac.snapshot().events[0].state;
      // 消失 1 秒 + 回弹 1 秒 → 不恢复、不产生第二条,off 计时清零
      step({}, E.reboundFrames);
      out.afterShortClear = ac.snapshot().events[0].state;
      out.offPending = ac.delayStats().offPending;
      step({ tempOver: 1 }, E.reboundFrames);
      out.afterReboundTotal = ac.snapshot().total;
      out.afterReboundState = ac.snapshot().events[0].state;
      out.offPendingAfterRebound = ac.delayStats().offPending;
      // offSec−ε:连续消失 29 × 0.1 = 2.9 仿真秒 → 仍 active
      step({}, E.clearAlmostFrames);
      out.afterAlmostClear = ac.snapshot().events[0].state;
      out.offPendingAlmost = ac.delayStats().offPending;
      // offSec:再 1 帧达 3 仿真秒 → clear 且 hold 已满足 → 恢复
      step({}, E.clearLastFrames);
      out.afterLongClear = ac.snapshot().events[0].state;
      out.finalTracked = ac.delayStats().tracked;
      // 并联保持口径独立取证:另起一段未老化的场景,off-delay 到点但 hold 未满足 → 不恢复
      ac.reset();
      step({ tempOver: 1 }, E.sustainFrames);
      step({}, E.clearAlmostFrames + E.clearLastFrames);
      out.holdGuardState = ac.snapshot().events[0].state;
      out.holdGuardElapsed = +(ac.simT - ac.snapshot().events[0].time).toFixed(1);
      // 关闭态:enabled=false 走历史路径,命中 1 帧即产生
      ac.cfg.delay = { enabled: false };
      ac.reset();
      step({ tempOver: 1 }, 1);
      out.closedTotal = ac.snapshot().total;
      out.closedStatsEnabled = ac.delayStats().enabled;
      // 离散异常事件 inject() 不延时
      ac.cfg.delay = { enabled: true };
      ac.reset();
      const inj = origInject.call(ac, { id: 'probe_delay_estop', device: 'furnace', name: '探针急停', level: 'alarm', text: E.mark });
      out.injectImmediate = !!inj && inj.state === 'active';
      // 演示模拟源仍按 simFirst=12 节拍注入(不受 on/off-delay 影响)
      step({}, 12, 1);
      out.simInjected = ac.snapshot().events.some((e) => e.sim);
      out.frameErrors = window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1;
    } finally {
      ac.cfg.delay = savedDelay;
      delete ac.update;
      delete ac.inject;
      ac.reset();
    }
    return out;
  }, EXPECT);

  console.log('② 真机主世界取证结果', JSON.stringify(R));
  ok(delayCheck(R), '② 共用 delayCheck 全项通过(产生侧真实抑制生效)');
  eq(R.enabled, EXPECT.enabled, '② 线上 / 本地 SIM.alarm.delay 已启用');
  eq(R.onSec, EXPECT.onSec, '② onSec = 2 仿真秒');
  eq(R.offSec, EXPECT.offSec, '② offSec = 3 仿真秒');
  eq(R.spikeTotal, 0, '② 瞬时尖峰不产生事件');
  eq(R.spikeTracked, 0, '② 尖峰后计时台账清零');
  eq(R.sustainTotal, 1, '② 连续 2 仿真秒产生 1 条');
  eq(R.sustainActive, 1, '② 活跃计数随真实状态机变化(不伪装下降)');
  eq(R.agingTotal, 1, '② 老化期条件持续命中不重复产生');
  eq(R.agingState, 'active', '② 老化期事件仍活跃');
  eq(R.afterShortClear, 'active', '② 消失 1 秒不恢复(off-delay 生效)');
  eq(R.offPending, 1, '② off 计时在台账可见');
  eq(R.afterReboundTotal, 1, '② 条件回弹不产生第二条');
  eq(R.afterReboundState, 'active', '② 回弹后仍为 active');
  eq(R.offPendingAfterRebound, 0, '② 回弹使 off 计时清零');
  eq(R.afterAlmostClear, 'active', '② offSec−ε(2.9 仿真秒)不恢复');
  eq(R.offPendingAlmost, 1, '② offSec−ε 时 off 计时仍在台账');
  eq(R.afterLongClear, 'resolved', '② offSec(3 仿真秒)且 hold 已满足后恢复');
  eq(R.finalTracked, 0, '② 恢复后台账清零');
  eq(R.holdGuardState, 'active', '② hold 未满足时即便 off-delay 到点也不恢复(并联保留)');
  ok(R.holdGuardElapsed < EXPECT.holdSec,
    `② hold 取证场景确未越过最短保持(实际 ${R.holdGuardElapsed} / 门限 ${EXPECT.holdSec})`);
  eq(R.closedTotal, 1, '② 关闭态命中 1 帧即产生(历史口径逐位保留)');
  eq(R.closedStatsEnabled, false, '② 关闭态台账如实上报 enabled=false');
  eq(R.injectImmediate, true, '② 离散异常 inject 即时产生(不延时)');
  eq(R.simInjected, true, '② 演示模拟源仍按原节拍注入');
  eq(R.frameErrors, 0, '② 全程帧异常 0');

  console.log('③ 还原后复检 + 截图');
  const after = await page.evaluate(() => {
    const ac = window.__ALARM__.instance;
    return { restored: Object.getPrototypeOf(ac).update === ac.update, enabled: ac.delayStats().enabled,
      frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1 };
  });
  eq(after.restored, true, '③ 探针结束后 update 已还原为原型方法');
  eq(after.enabled, true, '③ 探针结束后 delay 配置已还原为启用');
  eq(after.frameErrors, 0, '③ 还原后帧异常仍为 0');
  eq(pageErrors.length, 0, `③ PAGEERROR 为 0(实际 ${pageErrors.join(' | ')})`);
  if (SHOT) {
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 5000, '③ 截图已落盘且非零');
  }

  console.log(`\n通过 ${pass} / 失败 ${fails.length}`);
  if (fails.length) {
    for (const f of fails) console.log(`  ✗ ${f}`);
    process.exitCode = 1;
  } else {
    console.log('退出码 0:P2 ⑧ 产生侧 on/off-delay 计时器真机探针全绿');
  }
} finally {
  await browser.close();
}
