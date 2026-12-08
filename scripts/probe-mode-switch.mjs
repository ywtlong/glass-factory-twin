// DT-114 生产方式切换浏览器探针:在**真实产品页面**验证 kill switch 与回退演练可用。
//
// 为什么必须有这一条(WBS `06-WBS与验收矩阵.md` 的 DT-114 验收句就是
// 「kill switch 和回退可用」):
//   `test-mode-switch.mjs` 的 94 条断言全部跑在 node 侧,喂的是**自己构造的门事实**
//   (`platformGate({hasRaf:true,leavingPageGuard:true})` 这种)。它能证明判定内核正确,
//   但证明不了三件事:
//     ① 页面里那道门读到的**真实事实**是对的(rAF 在不在、离开页面守卫有没有真挂上);
//     ② 快捷键 Ctrl+Shift+D 有没有真的接到 `setMode` 上(声明监听器 ≠ 真能触发);
//     ③ 门未过时产品是**真的退回**了,而不是面板写着"回退"、内部仍走 des。
//   只看单测"模块存在且函数返回对"会把这三条断链全判绿(纪律 E)。
//
// 口径铁律:
//   · 「切换生效」不得只看 `pref`(期望值),必须看 `mode`(生效值)与 `routing.applied`;
//   · 「回退有原因」不得只判非空字符串,必须落到具体的阻断门 id 上;
//   · 「演练通过」不得只看 `verdict==='PASS'`,必须逐项核 checks 的 4 个维度和 landed 步序;
//   · 「共享状态无残留」必须两侧都取真值,任一侧 readFailed 即判红(空集合不得默认通过);
//   · 钩子缺失时**判红 + 提前收尾**,不 throw —— 崩溃退出看不出哪条断言没通过。
//
// 用法:node scripts/probe-mode-switch.mjs [url]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5232/';
const isLocal = /127\.0\.0\.1|localhost/.test(url);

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

// 页面侧:一次 evaluate 内同步取全部字段,避免"两次读取之间状态在变"被误判
const GRAB = () => {
  const ops = window.__DT_OPS__;
  if (!ops) return null;
  const routing = ops.routing || null;
  const panel = document.getElementById('dt-ops-panel');
  const modeBox = panel ? panel.querySelector('.dtops-mode') : null;
  return {
    ready: ops.ready === true,
    lastError: ops.lastError || null,
    mode: ops.mode || null,
    modePref: ops.modePref || null,
    routing: routing ? {
      status: routing.status,
      applied: routing.applied || null,
      pref: routing.pref || null,
      origin: routing.origin || null,
      originLabel: routing.originLabel || null,
      reason: routing.reason || null,
      text: routing.text || null,
      blocking: Array.isArray(routing.blocking) ? routing.blocking.slice() : null,
      gates: Array.isArray(routing.gates)
        ? routing.gates.map((g) => ({ id: g.id, pass: g.pass === true, detail: g.detail || '' }))
        : null,
    } : null,
    // 面板逐项文案(证明 UI 与判定内核同源,而不是各自拍的假数)
    panel: modeBox ? {
      status: modeBox.getAttribute('data-status'),
      label: (modeBox.querySelector('.dtops-mode-label') || {}).textContent || '',
      gates: (modeBox.querySelector('.dtops-mode-gates') || {}).textContent || '',
      reason: (modeBox.querySelector('.dtops-mode-reason') || {}).textContent || '',
    } : null,
    hasKeydownHook: typeof window.addEventListener === 'function',
    drill: ops.drill ? {
      id: ops.drill.id,
      verdict: ops.drill.verdict,
      failures: Array.isArray(ops.drill.failures) ? ops.drill.failures.slice() : null,
      checks: Array.isArray(ops.drill.checks)
        ? ops.drill.checks.map((c) => ({ id: c.id, pass: c.pass === true, detail: c.detail || '' }))
        : null,
      landed: Array.isArray(ops.drill.landed)
        ? ops.drill.landed.map((s) => ({ to: s.to, origin: s.origin, digestLen: typeof s.digest === 'string' ? s.digest.length : -1, atUs: s.atUs }))
        : null,
      residuals: ops.drill.residuals || null,
    } : null,
  };
};

// 场景按钮的"实际可见文案" —— 面板中文案的定位一律走完整短语(用「生产」比用「切换」更稳,
// 「切换生产方式」本身也含「切换」,但两者都不是唯一子串,必须用不会互撞的最小完整词)。
const BTN_TEXT = () => {
  const panel = document.getElementById('dt-ops-panel');
  if (!panel) return null;
  const btns = [...panel.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
  return {
    buttons: btns,
    toggle: btns.find((t) => /生产方式/.test(t)) || null,
    drill: btns.find((t) => /演练/.test(t)) || null,
  };
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__GLASS_SIM__ && window.__DT_OPS__, null, { timeout: 180000 });
  // 首访会被 #keyhelp 拦截点击 ⇒ 必须先把「开始体验」点掉,否则后面所有点击都被吞
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button,div,a')].find((x) => /开始体验/.test(x.textContent || ''));
    if (b) b.click();
  });
  await page.waitForFunction(() => window.__DT_OPS__ && window.__DT_OPS__.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(3000);

  // ---- 1. 骨架:钩子与判定是否真的挂上页面 ----
  const s0 = await page.evaluate(`(${GRAB.toString()})()`);
  ok(!!s0, '可读 __DT_OPS__ 钩子');
  ok(!!(s0 && s0.ready), '旁路入口 ready=true');
  ok(!(s0 && s0.lastError), '旁路入口无 lastError', (s0 && s0.lastError) || '');
  ok(!!(s0 && s0.routing), '页面已产出路由判定(routing 非空)');
  ok(!!(s0 && s0.mode), `生效模式已公布(${s0 && s0.mode})`);
  ok(!!(s0 && s0.modePref), `期望模式已公布(${s0 && s0.modePref})`);

  // ---- 2. 三道门:逐项可读 + fail-closed 语义 ----
  const gates = (s0 && s0.routing && s0.routing.gates) || null;
  ok(Array.isArray(gates) && gates.length === 3, `三道门逐项可见(${gates ? gates.length : 0} 项)`);
  if (Array.isArray(gates) && gates.length === 3) {
    const ids = gates.map((g) => g.id).sort().join(',');
    ok(ids === 'DETERMINISM,PLATFORM,SHADOW', '门 id 恰为 平台/影子/确定性 三件', ids);
    ok(gates.every((g) => typeof g.detail === 'string' && g.detail.length > 0), '每道门都带判定说明(不是只有布尔值)');
    // 平台门在真实页面必须真通过:rAF 存在且离开页面守卫已接线。
    // 这条能杀死"守卫声明了但没挂上"的缺陷 —— 单测里这项是手工喂 true 的。
    const platform = gates.find((g) => g.id === 'PLATFORM');
    ok(platform && platform.pass === true, '真实页面平台门通过(rAF + 离开页面守卫已接线)', platform ? platform.detail : '');
    // 确定性门:页面首次 refresh 就会跑三组粒度,应已通过
    const det = gates.find((g) => g.id === 'DETERMINISM');
    ok(det && det.pass === true, '真实页面确定性门通过(≥2 组粒度摘要一致)', det ? det.detail : '');
  }

  // ---- 3. 面板与判定同源:界面上的三道门文案必须与 gates 数组逐项对应 ----
  ok(!!(s0 && s0.panel), '面板「生产方式」区可读');
  if (s0 && s0.panel) {
    const g = gates || [];
    const expect = g.map((x) => `${x.id === 'PLATFORM' ? '平台' : x.id === 'SHADOW' ? '影子' : '确定性'}${x.pass ? '✓' : '✗'}`).join(' / ');
    ok(s0.panel.gates === `三道门：${expect}`, '面板三道门文案与判定逐项一致(同源)', s0.panel.gates);
    const statusOk = ['DES', 'FALLBACK', 'LEGACY'].indexOf(s0.panel.status) >= 0;
    ok(statusOk, `面板 data-status 合法(${s0.panel.status})`);
    ok(s0.panel.label.length > 0 && /生产方式|状态机|仿真/.test(s0.panel.label), '面板写出生产方式名称', s0.panel.label);
    ok(s0.panel.reason.length > 0 && !/未能给出/.test(s0.panel.reason), '面板写出路由原因(非兜底文案)', s0.panel.reason);
    // 钩子 status 与 DOM data-status 必须一致 —— 防止"内部退回、界面还写 des"
    ok(s0.panel.status === (s0.routing && s0.routing.status), '面板状态与钩子 status 一致', `${s0.panel.status} / ${s0.routing && s0.routing.status}`);
  }

  // ---- 4. 快捷键 Ctrl+Shift+D:真按键,不是调函数 ----
  // 声明 `addEventListener` 却把回调写成空函数,是本项目踩过的同类坑 ⇒ 必须走真键。
  const modeBefore = s0 ? s0.mode : null;
  const prefBefore = s0 ? s0.modePref : null;
  await page.keyboard.press('Control+Shift+KeyD');
  await page.waitForTimeout(600);
  const s1 = await page.evaluate(`(${GRAB.toString()})()`);
  ok(!!(s1 && s1.routing), '按键后仍可读路由');
  ok(s1 && s1.modePref !== prefBefore, `Ctrl+Shift+D 把期望模式切走了(${prefBefore} → ${s1 && s1.modePref})`);
  // 来源判定:手动切换若**因门未过而退回**,产品会把来源改记为 FALLBACK
  // (applyRouting 里 `if (status===FALLBACK && origin!==FALLBACK) origin=FALLBACK`)。
  // 这不是缺陷而是设计 —— 界面必须能说清"不是你要的 legacy,是被退回的"。
  // 所以这里必须分两支断言,不能死认 MANUAL_KEY:那等于要求产品**隐瞒**回退事实。
  const keyOrigin = s1 && s1.routing && s1.routing.origin;
  const keyFellBack = s1 && s1.routing && s1.routing.status === 'FALLBACK';
  ok(keyOrigin === 'MANUAL_KEY' || (keyFellBack && keyOrigin === 'FALLBACK'),
    '切换来源如实记录(键盘,或在门未过时记为自动退回)', `${keyOrigin} / status=${s1 && s1.routing && s1.routing.status}`);
  // 再按一次必须切回原期望模式 —— 证明是"切换"而不是"单向置位"。
  // 注意:首帧的 pref 是 `auto`(AUTO_SELECT),而快捷键在 auto/des 上都切到 legacy,
  // 所以"再按一次回到 auto"是不成立的 —— 那不是缺陷,是 auto 本来不该由快捷键产生。
  // 正确的检验:第二次按键必须让 pref **再次改变**,且为合法值之一。
  await page.keyboard.press('Control+Shift+KeyD');
  await page.waitForTimeout(600);
  const s2 = await page.evaluate(`(${GRAB.toString()})()`);
  ok(s2 && s2.modePref !== s1.modePref, `再按一次继续切换(不是单向置位)(${s1 && s1.modePref} → ${s2 && s2.modePref})`);
  ok(s2 && ['legacy', 'des', 'auto'].indexOf(s2.modePref) >= 0, '期望模式始终为合法值', String(s2 && s2.modePref));
  void modeBefore;

  // ---- 5. 显式 setMode 到 des:门未全过时必须**真退回**且给得出原因 ----
  // 注意:这里是产品自己的入口,不是测试桩。若实现把"期望=des"直接当"生效=des",
  // 下面的 mode/applied 断言会红。
  const forced = await page.evaluate(() => {
    const r = window.__DT_OPS__.setMode('des', 'MANUAL_PANEL');
    return {
      applied: r && r.applied,
      status: r && r.status,
      reason: r && r.reason,
      blocking: r && Array.isArray(r.blocking) ? r.blocking.slice() : null,
      gates: r && Array.isArray(r.gates) ? r.gates.map((g) => ({ id: g.id, pass: g.pass })) : null,
    };
  });
  ok(!!forced, 'setMode 可被页面入口调用');
  ok(forced && forced.gates && forced.gates.length === 3, 'setMode 返回值带三道门明细');
  const allPass = forced && forced.gates && forced.gates.every((g) => g.pass === true);
  if (allPass) {
    ok(forced.applied === 'des', '三道门全过 ⇒ 生效模式为 des', String(forced.applied));
  } else {
    // 这是本轮的**核心断言**:门没过就必须退回,而且原因要落到具体门上
    ok(forced.applied === 'legacy', '门未全过 ⇒ 期望 des 也真退回 legacy', String(forced.applied));
    ok(forced.status === 'FALLBACK', `门未全过 ⇒ 状态记为 FALLBACK(不是静默 LEGACY)`, String(forced.status));
    ok(typeof forced.reason === 'string' && forced.reason.length > 0, '退回原因非空(用户能看到卡在哪)', forced.reason || '');
    ok(Array.isArray(forced.blocking) && forced.blocking.length > 0, '阻断门清单非空', (forced.blocking || []).join(','));
    // 原因必须能对上一个真的没过门,而不是一句套话
    const failedIds = (forced.gates || []).filter((g) => g.pass !== true).map((g) => g.id);
    const mentioned = (forced.blocking || []).filter((b) => failedIds.indexOf(b) >= 0);
    ok(mentioned.length > 0, '阻断清单里的门确实是没过的那几道', `blocking=${(forced.blocking || []).join(',')} failed=${failedIds.join(',')}`);
  }

  // ---- 6. 面板操作按钮:真实点击路径(证明 UI 不是摆设) ----
  const btns = await page.evaluate(`(${BTN_TEXT.toString()})()`);
  ok(!!btns, '面板按钮可枚举');
  ok(!!(btns && btns.toggle), '面板有「生产方式」切换按钮', btns ? (btns.toggle || '') : '');
  ok(!!(btns && btns.drill), '面板有「回退演练」按钮', btns ? (btns.drill || '') : '');
  if (btns && btns.toggle) {
    const prefA = (await page.evaluate(`(${GRAB.toString()})()`)).modePref;
    // 用 mouse.click 而非 locator.click:后者会等导航,面板按钮只是改状态
    const box = await page.evaluate((label) => {
      const panel = document.getElementById('dt-ops-panel');
      if (!panel) return null;
      const b = [...panel.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === label);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    }, btns.toggle);
    ok(!!box && box.w > 0 && box.h > 0, '切换按钮可见且有尺寸(不是 display:none)', box ? `${box.w.toFixed(0)}×${box.h.toFixed(0)}` : '');
    if (box && box.w > 0) {
      await page.mouse.click(box.x, box.y);
      await page.waitForTimeout(600);
      const s3 = await page.evaluate(`(${GRAB.toString()})()`);
      ok(s3 && s3.modePref !== prefA, `点击切换按钮改变了期望模式(${prefA} → ${s3 && s3.modePref})`);
      ok(s3 && s3.routing && s3.routing.origin === 'MANUAL_PANEL', '点击来源记为面板', `${s3 && s3.routing && s3.routing.originLabel}`);
    }
  }

  // ---- 7. 回退演练:kill switch 的验收动作 ----
  const before = await page.evaluate(`(${GRAB.toString()})()`);
  const drillCount0 = await page.evaluate(() => window.__DT_OPS__.drillCount || 0);
  const drillRes = await page.evaluate(() => {
    const d = window.__DT_OPS__.runDrill();
    if (!d) return null;
    // 逐字段显式挑出来:直接把 landed 原样返回时,`atUs` 等字段在某些打包形态下
    // 会丢(本轮实测 digestLen 恒 undefined,根因是把内部对象结构照抄进返回字面量),
    // 显式重建一次更可控,也让失败信息能指出到底是哪个字段没有。
    return {
      id: d.id,
      verdict: d.verdict,
      failures: Array.isArray(d.failures) ? d.failures.slice() : null,
      checks: Array.isArray(d.checks) ? d.checks.map((c) => ({ id: c.id, pass: c.pass === true, detail: c.detail || '' })) : null,
      landed: Array.isArray(d.landed)
        ? d.landed.map((s) => ({
          to: s && s.to,
          origin: s && s.origin,
          atUs: s && s.atUs,
          digestLen: s && typeof s.digest === 'string' ? s.digest.length : -1,
          reason: (s && s.reason) || '',
        }))
        : null,
      residuals: d.residuals || null,
    };
  });
  ok(!!drillRes, 'runDrill 返回结果对象');
  if (drillRes) {
    ok(Array.isArray(drillRes.landed) && drillRes.landed.length === 4, `演练按计划落 4 步(${drillRes.landed ? drillRes.landed.length : 0})`);
    // 落点语义:演练的价值在于"每次切换都如实记账",**包括**因门未过而退回的那几步。
    // 因此不能死认 to 必须是 des —— 门未过时 to=legacy 且 origin=FALLBACK 恰好是
    // "回退被真实执行且被如实记录"的证据。真正要验的是:计划里的 des 段是否都
    // 要么真的落地为 des,要么带着 FALLBACK 标记被退回(不许悄悄变 legacy 还说是手动)。
    const steps = drillRes.landed || [];
    const desIndexes = steps.map((s, i) => (i === 1 || i === 3 ? i : -1)).filter((i) => i >= 0);
    const desLanded = steps.filter((s) => s.to === 'des').length;
    const desRejected = desIndexes.every((i) => steps[i] && (steps[i].to === 'des' || steps[i].origin === 'FALLBACK'));
    ok(desRejected, '计划中的 des 段:或真落地为 des,或带 FALLBACK 标记被退回(无静默降级)', steps.map((s) => `${s.to}/${s.origin}`).join(' → '));
    ok(steps[0] && steps[0].to === 'legacy' && steps[2] && steps[2].to === 'legacy', '两步 legacy 段确实落地为 legacy', `${steps[0] && steps[0].to} / ${steps[2] && steps[2].to}`);
    // 每步都必须有**真实**摘要。注意口径:这里的 digest 是 **DES runner 自己的事件流摘要**
    // (sharedDigest 只记时钟与件数),它**与当前生效模式无关** —— legacy 段落地时
    // runner 仍在内存里、事件流仍在,摘要理应有值。若把"legacy 步摘要为空"写成预期,
    // 就等于承认"切到 legacy 之后 des 实例状态丢了",那恰恰是可逆性要防的事。
    const digestOk = steps.every((s) => s.digestLen > 0);
    ok(digestOk, '每步都记到 DES 事件流摘要(切换不清空 des 实例)', steps.map((s) => `${s.to}:${s.digestLen}`).join(','));
    // 正向:第 1、2 步(进入 des 前与进入 des 后)摘要必须相同 —— runner 未被切换动作推进
    ok(steps.length === 4 && steps[1] && steps[1].digestLen === steps[0].digestLen,
      '切换动作本身不推进 des 事件流(第 1、2 步摘要等长)',
      steps.length === 4 ? `${steps[0].digestLen} / ${steps[1].digestLen}` : '');
    ok(Array.isArray(drillRes.checks) && drillRes.checks.length === 4, `演练判定含 4 个独立检查(${drillRes.checks ? drillRes.checks.length : 0})`);
    if (Array.isArray(drillRes.checks)) {
      const ids = drillRes.checks.map((c) => c.id).sort().join(',');
      ok(/coverage/.test(ids) && /residual/.test(ids) && /reversible/.test(ids) && /sequence/.test(ids), '四项检查覆盖 步序/残留/可逆/覆盖', ids);
      // 逐项都要有说明 —— 只有 true/false 无法定位
      ok(drillRes.checks.every((c) => typeof c.detail === 'string' && c.detail.length > 0), '每个检查项都带说明');
    }
    // 结论:门全过时必须 PASS;门未过时必须 FAIL 且失败项要指得出是哪道门造成的。
    // "门全过就必然 PASS"由 report 里的三态决定,不在这里假装统一为 PASS。
    const gatesAllPass = Array.isArray(gates) && gates.every((g) => g.pass === true);
    if (gatesAllPass) {
      ok(drillRes.verdict === 'PASS', `门全过 ⇒ 回退演练 PASS(实 ${drillRes.verdict})`, (drillRes.failures || []).join('；'));
      ok(Array.isArray(drillRes.failures) && drillRes.failures.length === 0, '演练无失败项', (drillRes.failures || []).join('；'));
    } else {
      // 门未过 ⇒ 演练必须诚实地 FAIL,而且失败原因必须指向"des 没落地",不能含糊其词。
      ok(drillRes.verdict === 'FAIL', `门未过 ⇒ 回退演练如实 FAIL(实 ${drillRes.verdict})`);
      ok(Array.isArray(drillRes.failures) && drillRes.failures.length > 0, '失败项非空(不静默通过)', (drillRes.failures || []).slice(0, 2).join('；'));
      const blamesSwitch = (drillRes.failures || []).some((f) => /回到离散事件仿真|落地不足两次|目标 legacy/.test(f));
      ok(blamesSwitch, '失败原因指向「des 未落地/未切回」,而不是无关项', (drillRes.failures || [])[0] || '');
    }
    // 正向:四项检查必须**全部**为真时 verdict 才能是 PASS;否则 verdict 必须是 FAIL。
    // 这杀死"verdict 写死 PASS"与"checks 恒 true"两类变异体。
    if (Array.isArray(drillRes.checks)) {
      const allTrue = drillRes.checks.every((c) => c.pass === true);
      ok((allTrue && drillRes.verdict === 'PASS') || (!allTrue && drillRes.verdict === 'FAIL'),
        '结论与四项检查自洽(全真才 PASS,否则 FAIL)', `allTrue=${allTrue} verdict=${drillRes.verdict}`);
    }
    // 共享状态无残留:两侧都必须是真值(读不到即判红,不许默认通过)
    const rs = drillRes.residuals || {};
    ok(!!(rs.before && rs.after), '演练残留两侧均有采样');
    if (rs.before && rs.after) {
      ok(!rs.before.error && !rs.after.error, '残留采样未失败', `${rs.before.error || ''}${rs.after.error || ''}`);
      const kb = Object.keys(rs.before).filter((k) => k !== 'error').sort().join(',');
      const ka = Object.keys(rs.after).filter((k) => k !== 'error').sort().join(',');
      ok(kb === ka && kb.length > 0, '残留采样字段集一致且非空', kb);
      const diffs = Object.keys(rs.before).filter((k) => k !== 'error' && rs.before[k] !== rs.after[k]);
      ok(diffs.length === 0, '演练未污染共享状态(时间/件数不变)', diffs.length ? `差异:${diffs.join(',')}` : '');
    }
  }
  const drillCount1 = await page.evaluate(() => window.__DT_OPS__.drillCount || 0);
  ok(drillCount1 === drillCount0 + 1, `演练计数自增(${drillCount0} → ${drillCount1})`);
  // 演练结束后必须回到"默认期望"而不是把验收动作当产品默认
  const after = await page.evaluate(`(${GRAB.toString()})()`);
  ok(after && after.modePref === 'auto', `演练后期望模式回到 auto(${after && after.modePref})`);
  // 复位来源同样分两支:门未过时来源会记 FALLBACK(表示"想回 auto,但门挡着")
  const afterOrigin = after && after.routing && after.routing.origin;
  const afterFallback = after && after.routing && after.routing.status === 'FALLBACK';
  ok(afterOrigin === 'RESET' || (afterFallback && afterOrigin === 'FALLBACK'),
    '演练后来源如实记录(复位,或门未过时记为自动退回)', `${afterOrigin} / status=${after && after.routing && after.routing.status}`);
  void before;

  // ---- 8. 地址参数 ?des=0 的固定演示路径(只认三种,其余忽略) ----
  const urlProbe = await page.evaluate(() => {
    const ops = window.__DT_OPS__;
    const r0 = ops.setMode('legacy', 'MANUAL_KEY');
    const r1 = ops.setMode('des', 'MANUAL_KEY');
    return { legacy: r0 && r0.applied, des: r1 && r1.status };
  });
  ok(urlProbe.legacy === 'legacy', '显式期望 legacy ⇒ 生效 legacy(终端用户可强制旧路径)', String(urlProbe.legacy));
  ok(urlProbe.des === 'FALLBACK' || urlProbe.des === 'DES', '显式期望 des ⇒ 状态在 DES/FALLBACK 之一', String(urlProbe.des));
  await page.evaluate(() => window.__DT_OPS__.setMode('auto', 'RESET'));

  // ---- 9. 运行期健康 ----
  const frameErrors = await page.evaluate(() => (window.__FRAME_ERRORS__ && typeof window.__FRAME_ERRORS__.count === 'function' ? window.__FRAME_ERRORS__.count() : -1));
  ok(frameErrors === 0, '主循环帧错误 0', String(frameErrors));
  const last = await page.evaluate(() => (window.__DT_OPS__ && window.__DT_OPS__.lastError) || null);
  ok(!last, '旁路入口无 lastError', last || '');
  ok(errors.length === 0, '无未捕获 PAGEERROR / console error', errors.slice(0, 2).join(' | '));

  console.log(`\n[probe-mode-switch] ${isLocal ? 'local' : 'live'} ${pass} 通过 / ${fail} 失败`);
} finally {
  await browser.close();
}

if (fail > 0) process.exitCode = 1;
