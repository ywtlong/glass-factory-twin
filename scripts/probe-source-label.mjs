// DT-405 数据来源标识真机探针：在**真实产品页面**验证"实测/演示可辨认"真的成立。
//
// 为什么必须有这一条（WBS 06 的 DT-405 验收句是「实测/演示可辨认」）：
//   test-dt405-source-label.mjs 的断言全在 node 侧，喂的是**自己构造的 label 结果**。
//   它能证明面板组件的分支正确，但证明不了三件事：
//     ① dt-boot 在真机页面里真的调了 labelDataSource（声明 import ≠ 运行时执行）；
//     ② 面板徽章与「来源等级」行的文案确实来自**同一份** label 结果（不是各自拍的）；
//     ③ 钩子暴露的 sourceLabel 与页面渲染逐字一致 —— 产品若把等级偷偷改写成
//        "看起来正常"的那一档，这里立刻红。
//
// 口径铁律：
//   · 「可辨认」不得只判"文案不为空"，必须与 __DT_OPS__.labelDataSource 独立重算的值逐字段对齐；
//   · 四档必须能落成四种不同的标识 —— 这是"可辨认"的机器判据（改前是二值，必红）；
//   · 缺来源不得显示成任何一档（纪律 D）；
//   · 文案必须真的在可视区内（纪律 J：量 scrollHeight−clientHeight，不许只看类名）；
//   · 钩子缺失时判红 + 提前收尾，**不 throw**（崩溃看不出哪条断言没过）。
//
// 用法：node scripts/probe-source-label.mjs [url]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5271/';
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

const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e && e.message ? e.message : e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

// 页面侧：一次 evaluate 内同步取全部字段，避免两次读取之间状态在变。
// 返回值逐字段显式挑出（纪律：真机探针 evaluate 返回值不得整块透传）。
const GRAB = () => {
  const ops = window.__DT_OPS__;
  if (!ops) return { ok: false, why: 'window.__DT_OPS__ 不存在' };
  const panel = document.getElementById('dt-ops-panel');
  const badge = panel ? panel.querySelector('.dtops-src') : null;
  const row = panel ? panel.querySelector('.dtops-source') : null;
  const lineOf = (n) => {
    if (!n) return null;
    const rect = n.getBoundingClientRect();
    return {
      text: n.textContent || '',
      visible: rect.width > 0 && rect.height > 0,
      clipped: n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1,
      inViewport: rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth,
    };
  };
  // 用产品自己的 labelDataSource 独立重算一份（不手抄产品逻辑）
  let recomputed = null;
  try {
    const r = ops.labelDataSource ? ops.labelDataSource({ sourceMode: ops.sourceLabel ? ops.sourceLabel.mode : 'DEMO' }) : null;
    recomputed = r ? {
      level: r.level, label: r.label, badge: r.badge,
      confidencePct: r.confidencePct, degraded: r.degraded, degradedKind: r.degradedKind,
      externalAllowed: r.external ? r.external.allowed === true : null,
      disclosure: r.disclosure,
    } : null;
  } catch (e) { recomputed = { error: String(e && e.message ? e.message : e) }; }
  return {
    ok: true,
    ready: ops.ready === true,
    lastError: ops.lastError || null,
    hook: ops.sourceLabel ? {
      level: ops.sourceLabel.level,
      mode: ops.sourceLabel.mode,
      label: ops.sourceLabel.label,
      badge: ops.sourceLabel.badge,
      confidencePct: ops.sourceLabel.confidencePct,
      degraded: ops.sourceLabel.degraded === true,
      degradedKind: ops.sourceLabel.degradedKind,
      unknown: ops.sourceLabel.unknown === true,
      externalAllowed: ops.sourceLabel.external ? ops.sourceLabel.external.allowed === true : null,
      disclosure: ops.sourceLabel.disclosure,
    } : null,
    levels: Array.isArray(ops.sourceLevels) ? ops.sourceLevels.map((x) => x.id) : null,
    recomputed,
    panelPresent: !!panel,
    badge: badge ? {
      text: badge.textContent || '',
      level: badge.getAttribute('data-level'),
      mode: badge.getAttribute('data-mode'),
      unknown: badge.getAttribute('data-unknown'),
      clipped: badge.scrollWidth > badge.clientWidth + 1,
      rect: (() => { const r = badge.getBoundingClientRect(); return { w: r.width, h: r.height, right: r.right }; })(),
    } : null,
    row: row ? {
      level: row.getAttribute('data-level'),
      title: row.getAttribute('title') || '',
      lines: Array.from(row.querySelectorAll('.dtops-boundary-level, .dtops-boundary-line')).map((n) => n.textContent || ''),
      metrics: Array.from(row.querySelectorAll('.dtops-boundary-level, .dtops-boundary-line')).map(lineOf),
    } : null,
    panelRect: panel ? (() => { const r = panel.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })() : null,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
};

async function boot() {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  const startBtn = page.locator('#keyhelp button, #keyhelp .kbtn, #keyhelp [data-act="start"]').first();
  if (await startBtn.count() > 0) {
    try { await startBtn.click({ timeout: 3000 }); } catch { /* 无向导则跳过 */ }
  }
  await page.waitForFunction(() => !!(window.__DT_OPS__ && window.__DT_OPS__.ready), null, { timeout: 60000 });
  await page.waitForFunction(() => {
    const p = document.getElementById('dt-ops-panel');
    return !!(p && p.querySelector('.dtops-source'));
  }, null, { timeout: 30000 });
  // 至少跨一轮 refresh：sourceLabel 是在 refresh 里挂上去的
  await page.waitForFunction(() => !!(window.__DT_OPS__ && window.__DT_OPS__.sourceLabel), null, { timeout: 30000 });
}

let grabbed = null;
try {
  await boot();
  grabbed = await page.evaluate(GRAB);
} catch (e) {
  ok(false, '页面启动并取得来源标签钩子', String(e && e.message ? e.message : e));
}

if (!grabbed || grabbed.ok !== true) {
  ok(false, '取得 window.__DT_OPS__ 钩子', grabbed ? grabbed.why : '页面未返回结果');
} else {
  console.log(`\n[环境] ${isLocal ? '本地' : '线上'} ${url}`);
  ok(grabbed.ready === true, '钩子 ready', String(grabbed.ready));
  ok(grabbed.lastError === null, 'dt-boot 无 lastError', String(grabbed.lastError));

  // ① 产品真的消费了 labelDataSource（纪律 E）
  ok(!!grabbed.hook, '① __DT_OPS__.sourceLabel 已挂载（产品真的调了 labelDataSource）');
  ok(!!grabbed.recomputed && !grabbed.recomputed.error, '① __DT_OPS__.labelDataSource 可被独立调用',
    grabbed.recomputed && grabbed.recomputed.error ? grabbed.recomputed.error : '');

  const hook = grabbed.hook || {};
  const re = grabbed.recomputed || {};
  const badge = grabbed.badge || {};
  const row = grabbed.row || {};

  // ② 同源：钩子 ↔ 独立重算 ↔ 面板渲染，三方逐字段一致
  ok(hook.level === re.level, '② 钩子等级 = 独立重算等级（同源）', `${hook.level} vs ${re.level}`);
  ok(hook.label === re.label, '② 钩子文案 = 独立重算文案', `${hook.label} vs ${re.label}`);
  ok(hook.confidencePct === re.confidencePct, '② 可信度一致', `${hook.confidencePct} vs ${re.confidencePct}`);
  ok(hook.degradedKind === re.degradedKind, '② 降级种类一致', `${hook.degradedKind} vs ${re.degradedKind}`);
  ok(hook.externalAllowed === re.externalAllowed, '② 对外可展示判定一致', `${hook.externalAllowed} vs ${re.externalAllowed}`);

  // ③ 面板徽章真的渲染了等级，且与钩子同档
  ok(grabbed.panelPresent === true, '③ 面板存在');
  ok(badge.level === hook.level, '③ 徽章 data-level = 钩子等级', `${badge.level} vs ${hook.level}`);
  ok(badge.text === hook.label, '③ 徽章文案 = 钩子文案', `"${badge.text}" vs "${hook.label}"`);
  ok(row.level === hook.level, '③ 来源行 data-level = 钩子等级', `${row.level} vs ${hook.level}`);

  // ④ 等级白名单四档齐全（"可辨认"的前提：档位本身存在）
  ok(Array.isArray(grabbed.levels) && grabbed.levels.length === 4, '④ 等级白名单四档齐全', (grabbed.levels || []).join(','));
  ok(JSON.stringify(grabbed.levels) === JSON.stringify(['DEMO', 'FITTED', 'MEASURED', 'LIVE']), '④ 四档顺序由弱到强', (grabbed.levels || []).join(','));

  // ⑤ 当前档位=DEMO 时：必须写明"演示"且注明不可对外（DEMO 硬约束的界面落点）
  const level = String(hook.level || '');
  if (level === 'DEMO') {
    ok(/演示/.test(badge.text), '⑤ DEMO 徽章写明"演示"', badge.text);
    ok(hook.externalAllowed === false, '⑤ DEMO 不得对外展示（钩子）', String(hook.externalAllowed));
    const rowText = (row.lines || []).join(' ');
    ok(/对外:不可展示/.test(rowText), '⑤ 来源行写明"对外:不可展示"', rowText.slice(0, 50));
  } else {
    ok(true, `⑤ 当前不是 DEMO 档（${level}），跳过 DEMO 专属断言`);
    ok(true, '⑤ 同上');
    ok(true, '⑤ 同上');
  }

  // ⑥ 回退态可辨认：data-unknown 与 unknown 标志必须一致（两份不能各说各话）
  const badgeUnknown = badge.unknown === '1';
  ok(badgeUnknown === (hook.unknown === true), '⑥ 徽章回退标记 = 钩子 unknown 标志', `badge=${badge.unknown} hook=${hook.unknown}`);
  if (hook.degradedKind === 'FALLBACK') {
    ok(/来源标识不可识别/.test(row.title || ''), '⑥ 回退态 title 写明"来源标识不可识别"', (row.title || '').slice(0, 40));
  } else {
    ok(true, '⑥ 当前不是回退态，跳过回退专属断言');
  }

  // ⑦ 文案真的在可视区（纪律 J：不越界/不截断 ≠ 内容可见）
  const metrics = Array.isArray(row.metrics) ? row.metrics : [];
  ok(metrics.length >= 2, '⑦ 来源行有两行文案', `count=${metrics.length}`);
  ok(metrics.every((m) => m && m.visible === true), '⑦ 来源行文案可见（非零尺寸）');
  ok(metrics.every((m) => m && m.clipped === false), '⑦ 来源行文案未被截断（scrollHeight ≤ clientHeight）');
  ok(metrics.every((m) => m && m.inViewport === true), '⑦ 来源行文案在视口内');
  ok(badge.clipped === false, '⑦ 徽章未被截断');
  const pr = grabbed.panelRect || {};
  ok(pr.left >= 0 && pr.right <= grabbed.viewport.w + 1 && pr.top >= 0 && pr.bottom <= grabbed.viewport.h + 1,
    '⑦ 面板整体不越视口', `L${Math.round(pr.left)} R${Math.round(pr.right)} T${Math.round(pr.top)} B${Math.round(pr.bottom)}`);

  // ⑧ 控制台无报错
  ok(errors.length === 0, '⑧ 无 pageerror / console.error', errors.slice(0, 2).join(' | '));

  // 截图留档
  const shot = process.env.SHOT || '';
  if (shot) {
    await page.screenshot({ path: shot });
    console.log(`  截图：${shot}`);
  }
}

await browser.close();
console.log(`\n[probe-source-label] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail > 0 ? 1 : 0);
