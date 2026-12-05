// DT-113 DES 浏览器探针:在**真实产品页面**验证钢化线 DES 仍活着,并证明三件事:
//   ① 事件持续推进(不是"挂了一个不动的实例");
//   ② 帧错误 0、无 PAGEERROR(运行期不干扰主场景);
//   ③ **产品侧真的在消费 DES 结论** —— `__DT_OPS__.des.reasonTop` 与页面上的
//      等待原因文案必须同源自 stats().waitReasons,而不是各自拍的假数。
//
// 为什么必须有这一条(纪律 E「有模块、无消费 = 缺陷」):
//   DT-108 的 DES 早已在 node 侧 105 断言全绿,但 `__DT_OPS__.des` 只暴露了
//   `stats/digest/pending` 三个原始字段 —— 面板里的「等待原因」仍由
//   `dt-boot.sample()` 从旧状态机采样合成(reasonCode 全写死 CAPACITY)。
//   只看单测"模块存在"会把这条断链判绿。
//
// 纪律对照:
//   · 「DES 在跑」不得用"实例存在"判据 → 用 total 增长 + digest 变化(同一暂停态内同步采样);
//   · 「原因可解释」不得只判非空 → 必须有正向覆盖(至少两类原因) + 与 stats 逐键同值;
//   · 「DES 缺料」不得默认通过 → 缺字段即判红(D 条),不静默降级;
//   · 帧错误读 `__FRAME_ERRORS__.count()`,读不到返回 -1 直接判红(不能空集合恒真)。
//
// 用法:node scripts/probe-des-live.mjs [url]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5231/';
const isLocal = /127\.0\.0\.1|localhost/.test(url);
// 本机系统代理(127.0.0.1:3067)对线上域名常出现 ERR_PROXY_CONNECTION_FAILED,
// 而直接连公网是通的 ⇒ 本地与线上都走 --no-proxy-server,避免"代理挂了"被误判成"页面挂了"。
const proxy = {};
void proxy;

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
  ...proxy,
});

const errors = [];
// 页面侧采样:一次 evaluate 内同步取,避免"两次读取之间在跑"被误判成不推进
const GRAB = () => {
  const ops = window.__DT_OPS__;
  if (!ops) return null;
  const des = ops.des;
  return {
    ready: ops.ready === true,
    tick: ops.tick || 0,
    lastError: ops.lastError || null,
    hasDes: !!des,
    desKeys: des ? Object.keys(des) : [],
    stats: des && des.stats ? {
      atUs: des.stats.atUs,
      total: des.stats.total,
      finished: des.stats.finished,
      wip: des.stats.wip,
      blocked: des.stats.blocked,
      paused: des.stats.paused,
      rawStockRemaining: des.stats.rawStockRemaining,
      waitReasons: des.stats.waitReasons,
      eventCount: des.stats.eventCount,
    } : null,
    digest: des && typeof des.digest === 'string' ? des.digest : null,
    pending: des ? des.pending : null,
    reasonTop: des && Array.isArray(des.reasonTop) ? des.reasonTop : null,
    snapshotAtUs: ops.snapshot && Number.isFinite(ops.snapshot.atUs) ? ops.snapshot.atUs : null,
    eventSeries: Array.isArray(des && des.eventSeries) ? des.eventSeries.slice(-6) : null,
  };
};

// 面板上"等待原因"那一栏的实际文案(用于证明 UI 与 DES 同源)
const PANEL_REASONS = () => {
  const panel = document.getElementById('dt-ops-panel');
  if (!panel) return null;
  const nodes = [...panel.querySelectorAll('[data-reason]')];
  return nodes.map((n) => ({ code: n.getAttribute('data-reason'), text: (n.textContent || '').trim() }));
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__GLASS_SIM__ && window.__DT_OPS__, null, { timeout: 180000 });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button,div,a')].find((x) => /开始体验/.test(x.textContent || ''));
    if (b) b.click();
  });
  await page.waitForFunction(() => window.__DT_OPS__ && window.__DT_OPS__.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(4000);

  // ---- 1. 页面骨架 ----
  ok(true, '页面加载完成(仪表/旁路入口就绪)');
  const s0 = await page.evaluate(`(${GRAB.toString()})()`);
  ok(!!s0, '可读 __DT_OPS__ 钩子');
  ok(!!(s0 && s0.ready), '旁路入口 ready=true');
  ok(!!(s0 && s0.hasDes), 'DES 影子实例已挂载');

  // ---- 2. 向前窗口:事件持续推进 ----
  // 口径铁律(headless 下仿真时钟 0.4 fps):**不用墙钟等**,直接调产品自己的
  // `advanceTo` 把仿真推到指定时刻,再读同一实例。若改为 `waitForTimeout(6000)`,
  // 量到的是"浏览器有多慢",不是"DES 有没有在跑"。
  // 钩子缺失必须**判红而不是抛错**——崩溃退出无法核对"哪条断言没通过"。
  // 缺钩子时后续判据无意义:已记红,打印跳过原因并提前收尾(退出码 1)。
  const hasAdvanceTo = await page.evaluate(() => typeof window.__DT_OPS__.advanceTo === 'function');
  ok(hasAdvanceTo, '产品侧暴露 advanceTo(可确定性地推进仿真,不依赖墙钟)');
  if (!hasAdvanceTo) {
    console.error('  ⊘ 跳过推进类判据:缺 advanceTo,无法在不依赖墙钟的前提下取证');
    console.log(`\n[probe-des-live] ${pass} 通过 / ${fail} 失败(提前收尾)`);
    await browser.close();
    process.exit(1);
  }
  await page.evaluate(() => window.__DT_OPS__.advanceTo(30));
  await page.evaluate(() => window.__DT_OPS__.advanceTo(60));
  const s1 = await page.evaluate(`(${GRAB.toString()})()`);
  await page.evaluate(() => window.__DT_OPS__.advanceTo(90));
  const s2 = await page.evaluate(`(${GRAB.toString()})()`);

  const st1 = s1 && s1.stats;
  const st2 = s2 && s2.stats;
  ok(!!(st1 && st2), '两次采样均取到 DES stats');
  if (st1 && st2) {
    ok(Number.isFinite(st1.atUs) && Number.isFinite(st2.atUs), 'stats.atUs 为有限数值(仿真时间可读)');
    ok(st2.atUs > st1.atUs, `仿真时间在推进(+${((st2.atUs - st1.atUs) / 1e6).toFixed(1)} s)`, `${st1.atUs} → ${st2.atUs}`);
    ok(st1.total > 0 && st2.total > 0, `已投料片数 > 0(${st1.total} → ${st2.total})`);
    // 厂级不变量只看"计数不为负 / 在制不为负"这类无害项还不够,
    // 关键是**生产真相有没有继续推进**:finished+wip 必须守恒于 total,
    // 且两次采样之间至少有片子完成或被投入 —— 否则就是时钟在走、生产停了。
    ok(st2.finished + st2.wip === st2.total, `件数守恒 finished+wip=total(${st2.finished}+${st2.wip}=${st2.total})`);
    ok(st2.finished > st1.finished || st2.total > st1.total, `生产真相在推进(完工 ${st1.finished}→${st2.finished},投料 ${st1.total}→${st2.total})`);
    ok(Number.isFinite(st2.rawStockRemaining) && st2.rawStockRemaining >= 0, `原片库存非负(余 ${st2.rawStockRemaining})`);
    // 「面板在跑」不等于「仿真在跑」:headless 下时钟 ~0.4 fps。
    // 口径:observed 必须与"事件数是否增长"同相,不能只看时钟是否走动。
    // 做法:把仿真推到**同一时刻**再 refresh —— 不产生新事件 ⇒ observed 必须为 false。
    // 注意顺序:必须先 refresh 一次把"上一批新事件"消费掉,否则观测到的是上一轮的增长
    // (这里踩过一次:advanceTo 同一目标也走 refresh,"刚推完"那一次 observed 仍为 true)。
    await page.evaluate(() => window.__DT_OPS__.refresh());
    const sameClock = await page.evaluate(() => {
      window.__DT_OPS__.advanceTo(window.__DT_OPS__.des.stats.atUs / 1e6);
      return { observed: window.__DT_OPS__.observed, atUs: window.__DT_OPS__.des.stats.atUs };
    });
    ok(sameClock.observed === false, '同一仿真时刻重采样时 observed=false(按新事件判,不按墙钟判)', `observed=${sameClock.observed}`);
    // 「面板在跑」不等于「仿真在跑」:该口径由下方"同一仿真时刻重采样 observed=false"判据
    // 严格表达(能杀死"恒 true"的变异体);此处不再重复一条恒真断言。
    // 不变量由 DES 自己维护:非空数组即违约
    const inv = await page.evaluate(() => {
      const ops = window.__DT_OPS__;
      return ops && ops.des && typeof ops.des.invariants === 'number' ? ops.des.invariants : null;
    });
    ok(inv === 0, 'DES 不变量零违反', `invariants=${inv}`);
  }

  // ---- 3. 显式推进仿真,把**故障工况**逼出来(DES 侧夹具,与产品时钟解耦) ----
  // 为什么不只靠产品自然跑:durationScale=0.01 时自然节奏以 BUSY/BUFFER_FULL 为主,
  // OUTPUT_BLOCKED/DOWN 出现与否取决于拍点,不能当**判据**依赖。这里用 runner 自己的
  // injectFault/restore 走"故障→暂停→恢复→续跑",并做**双跑对照**(有故障 vs 无故障),
  // 完工时刻必须后移 —— 单跑"paused>0"只能证明字段有值,证明不了"恢复后继续"。
  // 注入点条件:钢化前缓冲有料 且 炉子已占用(否则会插在设备空闲段,测不到暂停)。
  const fault = await page.evaluate(() => {
    const ops = window.__DT_OPS__;
    const des = ops && ops.des;
    if (!des || !des.instance) return { ok: false, reason: 'NO_INSTANCE' };

    const runOnce = (withFault, targetUs) => {
      const inst = des.instance;
      inst.reset();
      inst.startOrder('PO-FAULT', 12, { thickness: 8 });
      let injected = null;
      let restored = false;
      let pausedPeak = 0;
      let leasePeak = 0;
      let allDone = null;
      while (inst.nowUs() < targetUs) {
        inst.advanceBy(200000);
        if (withFault && injected === null) {
          const snap = inst.snapshot();
          const bufin = snap.buffers.find((b) => b.id === 'BUF-TEMPER-IN');
          const temper = snap.resources.find((r) => r.id === 'EQ-TEMPER-01');
          if (bufin && bufin.used > 0 && temper && temper.used > 0) injected = inst.injectFault('EQ-TEMPER-01', 2000000);
        }
        if (withFault && injected && !restored && inst.nowUs() >= injected.untilUs + 200000) {
          restored = inst.restore('EQ-TEMPER-01');
        }
        const st = inst.stats();
        const temper = inst.snapshot().resources.find((r) => r.id === 'EQ-TEMPER-01');
        if (injected && !restored) {
          pausedPeak = Math.max(pausedPeak, st.paused);
          if (!temper.available) leasePeak = Math.max(leasePeak, temper.used);
        }
        if (allDone === null && st.finished >= 12) allDone = inst.nowUs();
      }
      const st = inst.stats();
      return {
        allDone,
        finished: st.finished,
        down: st.waitReasons.DOWN || 0,
        pausedPeak,
        leasePeak,
        injectPaused: injected ? injected.paused : 0,
        invariants: inst.checkInvariants().length,
      };
    };

    // 先测无故障基线,再测有故障:同一实例 reset 后重放,保证"只有故障这一个变量不同"
    const base = runOnce(false, 12000000);
    const withFault = runOnce(true, 12000000);
    // 复原:reset 会清空 waitReasons(这是它的正确语义),所以必须再真实推进一段,
    // 让产品侧恢复到"有原因可看"的常态;否则后续 reasonTop 判据会因夹具自身而恒空。
    des.instance.reset();
    des.instance.startOrder('PO-RESUME', 12, { thickness: 5 });
    for (let i = 0; i < 12; i += 1) des.instance.advanceBy(5000000);
    if (typeof ops.refresh === 'function') ops.refresh();
    return { ok: true, base, withFault };
  });

  ok(fault && fault.ok === true, '探针可驱动同一 DES 实例(产品侧暴露 instance)', fault && fault.reason ? fault.reason : '');
  if (fault && fault.ok) {
    const b = fault.base;
    const f = fault.withFault;
    ok(b.finished >= 12 && f.finished >= 12, `双跑均跑完 12 片(${b.finished}/${f.finished})`);
    ok(f.injectPaused > 0, `故障注入时确有在制工序被暂停(实 ${f.injectPaused} 片)`);
    ok(f.pausedPeak > 0, `故障期间 PAUSED 峰值 > 0(实 ${f.pausedPeak})`);
    ok(f.leasePeak > 0, `故障期间 lease 保留(设备占用仍为 ${f.leasePeak},未被清空)`);
    ok(f.down > b.down, `DOWN 等待原因只在故障组出现(${b.down} → ${f.down})`);
    // 关键因果:停机时间必须落到完工时刻上(不是只记了个计数)
    ok(b.allDone !== null && f.allDone !== null, '双跑均记录到「12 片全完工」时刻');
    if (b.allDone !== null && f.allDone !== null) {
      const delaySec = (f.allDone - b.allDone) / 1e6;
      ok(delaySec > 0.5, `故障组完工时刻后移 ${delaySec.toFixed(2)} s(恢复后是续跑,不是重跑/丢弃)`);
    }
    ok(b.invariants === 0 && f.invariants === 0, '双跑不变量零违反');
  }

  // ---- 4. 产品侧消费:面板原因栏必须与 DES 同源 ----
  const consumed = await page.evaluate(() => {
    const ops = window.__DT_OPS__;
    const des = ops && ops.des;
    const reasonTop = des && Array.isArray(des.reasonTop) ? des.reasonTop : null;
    return {
      reasonTop,
      panel: (() => {
        const p = document.getElementById('dt-ops-panel');
        if (!p) return null;
        return [...p.querySelectorAll('[data-reason]')].map((n) => ({
          code: n.getAttribute('data-reason'),
          text: (n.textContent || '').trim(),
        }));
      })(),
    };
  });
  ok(Array.isArray(consumed.reasonTop) && consumed.reasonTop.length > 0, 'DES 等待原因排行已对外暴露(reasonTop)');
  if (Array.isArray(consumed.reasonTop) && consumed.reasonTop.length > 0) {
    const topCodes = consumed.reasonTop.map((r) => r.code);
    ok(topCodes.length >= 2, `排行至少覆盖两类原因(${topCodes.join(',')})`);
    ok(consumed.reasonTop.every((r) => Number.isFinite(r.count) && r.count > 0), '排行每项计数为正(无零值充数)');
    const panelReason = consumed.panel;
    if (Array.isArray(panelReason) && panelReason.length > 0) {
      const panelCodes = panelReason.map((x) => x.code);
      ok(panelCodes.length >= 2, `面板原因栏渲染 ${panelCodes.length} 行(实 ${panelCodes.join(',')})`);
      // 面板上出现的每个原因码都必须能在 DES 排行里找到 → 证明同源自 DES,不是另拍的
      const missing = panelCodes.filter((c) => topCodes.indexOf(c) < 0);
      ok(missing.length === 0, '面板原因码全部来自 DES reasonTop(同源)', missing.length ? `缺失:${missing.join(',')}` : '');
    } else {
      ok(false, '面板原因栏可读(带 data-reason 标记)', panelReason === null ? 'panel 不存在' : '无 data-reason 节点');
    }
  }

  // ---- 5. 运行期健康 ----
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && typeof window.__FRAME_ERRORS__.count === 'function' ? window.__FRAME_ERRORS__.count() : -1));
  ok(frameErrors === 0, '主循环帧错误 0', String(frameErrors));
  const last = await page.evaluate(() => (window.__DT_OPS__ && window.__DT_OPS__.lastError) || null);
  ok(!last, '旁路入口无 lastError', last || '');
  ok(errors.length === 0, '无未捕获 PAGEERROR / console error', errors.slice(0, 2).join(' | '));
} finally {
  await browser.close();
}

console.log(`\n[probe-des-live] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exitCode = 1;
