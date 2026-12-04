// U-20 链路末端贯通 · 厂商漂移监测真机探针（probe- 前缀，不纳入 test:all）
// ----------------------------------------------------------------------------
// 目的：守卫在 node 里自证"纯逻辑 + 接线文本"；本探针从**浏览器主世界**独立取证：
//   window.__DRIFT__ 在产品中真的起来了，#drift-panel 真的挂上了 DOM，
//   且在**没有实测数据**的真实状态下，面板说的是"尚未采集/不可用"而不是"正常"。
//
// 异源纪律：
//   · 判据自带独立字面量（不要从产品模块 import 常量当期望值 —— 那等于自己判自己）；
//   · 反证先行：同一判据必须先接受一个合法基准，再逐项拒绝变异体，
//     避免"期望值 undefined ⇒ 全绿"的恒真探针。
//
// 用法: node scripts/probe-drift-live.mjs <url> [screenshotPath]
// 退出码即权威；任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) {
  console.log('用法: node scripts/probe-drift-live.mjs <url> [screenshotPath]');
  process.exit(1);
}

// ---------- 独立判据（字面量手写，不 import 产品事实源）----------
// 「空数据面板必须诚实」：出现"尚未采集 + 不可用"，且不含任何通过性措辞。
const judgeHonestEmpty = (text) =>
  typeof text === 'string'
  && text.includes('尚未采集')
  && text.includes('不可用')
  && !/正常|健康|通过|合格|无异常/.test(text);

// 「官方实测为 0 时不得出现 pass 结论」
const judgeNoPass = (summary) =>
  !!summary && summary.verdict && summary.verdict.pass === false
  && summary.verdict.status !== 'pass';

// ⓪ 反证：判据本身有分辨力
ok(judgeHonestEmpty('现场实测数据尚未采集，漂移监测不可用'), '⓪ 合法基准文案被 judgeHonestEmpty 接受');
ok(!judgeHonestEmpty('一切正常，健康'), '⓪ 假绿文案（正常/健康）被拒');
ok(!judgeHonestEmpty('漂移监测不可用'), '⓪ 只说"不可用"、没说"尚未采集"也被拒（结论句必须完整）');
ok(!judgeHonestEmpty('尚未采集，但参数正常'), '⓪ "尚未采集 + 但正常"被拒（禁用词优先）');
ok(!judgeHonestEmpty(null), '⓪ null 被拒');
ok(judgeNoPass({ verdict: { pass: false, status: 'insufficient' } }), '⓪ pass=false 被接受');
ok(!judgeNoPass({ verdict: { pass: true, status: 'pass' } }), '⓪ pass=true 被拒');
ok(!judgeNoPass(null), '⓪ 无 summary 被拒');

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(
    () => !document.querySelector('#boot') && window.__DRIFT__ && window.__DRIFT__.ready === true
      && document.getElementById('drift-panel'),
    {},
    { timeout: 90000 },
  );

  const R = await page.evaluate(() => {
    const hook = window.__DRIFT__;
    const panel = document.getElementById('drift-panel');
    const text = panel ? panel.innerText : '';
    const html = panel ? panel.innerHTML : '';
    const before = { summary: hook.summary, text };
    // 反向自证：注入一条显式超带宽的样本，走真的 importSamples → driftOf/verdict
    let injected = null;
    let afterText = '';
    let cleared = null;
    try {
      // 取基线里第一个有 drifts 的条目；当前无样本 ⇒ 退回厂商快照第一条（产品自己算基线，
      // 这里不假设任何字段值，只给一个明显偏离的量：maxLengthMm 典型 2.4m 级，给 7310mm）
      const eq = (hook.report && hook.report.drifts.length && hook.report.drifts[0].equipmentId) || 'EQ-LG-A2436';
      injected = hook.importSamples([{ equipmentId: eq, field: 'maxLengthMm', value: 7310, sampleCount: 8 }]);
      afterText = panel ? panel.innerText : '';
      cleared = hook.clearSamples();
    } catch (e) {
      injected = { error: String(e && e.message ? e.message : e) };
    }
    return {
      ready: hook.ready,
      lastError: hook.lastError,
      dataState: hook.summary ? hook.summary.dataState : null,
      summary: before.summary,
      text,
      html,
      hasPassStatus: /data-status="pass"/.test(html),
      hasStatusAttr: /data-status="/.test(html),
      officialMeasuredCount: hook.report ? hook.report.officialMeasuredCount : null,
      baselineEntryCount: hook.report && hook.report.baseline ? hook.report.baseline.entryCount : null,
      baselineDefaultBandCount: hook.report && hook.report.baseline ? hook.report.baseline.defaultBandCount : null,
      // 纯判定函数钩子：空集必须仍判不通过（与 node 守卫同一条纪律，真机再取一次证）
      emptyVerdict: hook.verdictOf ? hook.verdictOf([]) : null,
      injected,
      afterText,
      cleared,
      // 面板不占既有区域
      panelId: panel ? panel.id : null,
      hitExisting: ['bottomdock', 'contextbar', 'keyhintbar', 'keyhelp']
        .filter((id) => html.includes(`#${id}`) || panel && panel.id === id),
      panelRect: panel ? panel.getBoundingClientRect().toJSON() : null,
      // 几何取证：面板不得压住底部 dock（dock 高度是运行时实测写入 --dock-h 的，不能写死像素）
      dockRect: (() => {
        const d = document.getElementById('bottomdock');
        return d ? d.getBoundingClientRect().toJSON() : null;
      })(),
      dockH: getComputedStyle(document.documentElement).getPropertyValue('--dock-h').trim(),
      neighborRects: ['dt-ops-panel', 'cap-panel', 'sel-panel', 'selection-panel']
        .map((id) => {
          const e = document.getElementById(id);
          if (!e) return null;
          const b = e.getBoundingClientRect();
          return { id, x: b.x, y: b.y, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
        })
        .filter(Boolean),
      bodyOverflow: document.body.style.overflow,
    };
  });

  // ① 接线存在
  ok(R.ready === true, '① window.__DRIFT__ 就绪');
  ok(R.lastError === null, `① 无内部错误（${R.lastError}）`);
  ok(R.panelId === 'drift-panel', `① #drift-panel 真的挂在 DOM 上（id=${R.panelId}）`);
  ok(R.baselineEntryCount > 0, `① 厂商基线字段真的算出来了（${R.baselineEntryCount} 条）`);
  ok(R.baselineDefaultBandCount > 0, `① 默认带宽计数如实报出（${R.baselineDefaultBandCount} 条用默认带宽）`);

  // ② 真实状态：按数据集实际内容分支（不写死"必须为空" —— 采集到位后本探针不该变红）
  const isEmpty = R.officialMeasuredCount === 0;
  if (isEmpty) {
    ok(R.dataState === 'NO_MEASURED', `② 数据集为空 → dataState = NO_MEASURED（实际 ${R.dataState}）`);

    // ③ 面板文案诚实（本探针的核心）
    ok(judgeHonestEmpty(R.text), '③ 面板文案含"尚未采集 + 不可用"，且无"正常/健康/通过"');
    ok(/现场实测数据尚未采集，漂移监测不可用/.test(R.text), '③ 出现完整结论句');
    ok(R.text.includes('不足以判定'), '③ 判定行显示"不足以判定"');

    // ④ 结论层同样不放过
    ok(judgeNoPass(R.summary), `④ summary.verdict 不通过（${JSON.stringify(R.summary && R.summary.verdict)}）`);
    ok(R.summary && R.summary.verdict.code === 'DRIFT_NO_DATA',
      `④ 机器码 = DRIFT_NO_DATA（实际 ${R.summary ? R.summary.verdict.code : null}）`);
    ok(R.hasStatusAttr === true && R.hasPassStatus === false, '④ 面板无 data-status="pass"（空数据不得绿灯）');
  } else {
    ok(R.dataState === 'READY', `② 数据集 ${R.officialMeasuredCount} 条 → dataState = READY（实际 ${R.dataState}）`);
    ok(/已载入/.test(R.text) && /基线已建立/.test(R.text), '③ 面板文案为"已载入…基线已建立"（数据到位后自动切换）');
    ok(!judgeHonestEmpty(R.text), '③ 有数据时不再出现"尚未采集/不可用"结论句');
  }
  // 与数据集状态无关的恒久约束：真机内 verdictOf([]) 永远不通过
  ok(judgeNoPass({ verdict: R.emptyVerdict }) === true && R.emptyVerdict.code === 'DRIFT_NO_DATA',
    `④ 真机内 verdictOf([]) 仍判不通过（实际 ${R.emptyVerdict && R.emptyVerdict.status}/${R.emptyVerdict && R.emptyVerdict.code}）`);
  ok(judgeNoPass({ verdict: R.emptyVerdict }) === true && R.emptyVerdict.code === 'DRIFT_NO_DATA',
    `④ 真机内 verdictOf([]) 仍判不通过（实际 ${R.emptyVerdict && R.emptyVerdict.status}/${R.emptyVerdict && R.emptyVerdict.code}）`);

  // ⑤ 反向自证：注入样本后面板真的变了（证明③不是硬编码）
  ok(R.injected && R.injected.accepted === 1, `⑤ 手工导入 1 条样本被接受（${JSON.stringify(R.injected && R.injected.accepted)}）`);
  ok(R.injected && R.injected.dataState === 'READY', `⑤ 导入后 dataState → READY（实际 ${R.injected && R.injected.dataState}）`);
  ok(/已载入/.test(R.afterText) && /基线已建立/.test(R.afterText), '⑤ 导入后面板文案切换为"已载入…基线已建立"');
  ok(!judgeHonestEmpty(R.afterText), '⑤ 导入后 judgeHonestEmpty 判红（两态互斥，③ 不是恒真）');
  ok(/不得作为对外结论依据/.test(R.afterText), '⑤ 手工样本被标注"未入档、不得作为对外结论依据"');

  // ⑥ 清除手工样本后回到"数据集的真实状态"
  const expectAfterClear = isEmpty ? 'NO_MEASURED' : 'READY';
  ok(R.cleared && R.cleared.dataState === expectAfterClear,
    `⑥ clearSamples() 回到数据集真实状态 ${expectAfterClear}（实际 ${R.cleared && R.cleared.dataState}）`);
  const finalText = await page.evaluate(() => (document.getElementById('drift-panel') || {}).innerText || '');
  if (isEmpty) {
    ok(judgeHonestEmpty(finalText), '⑥ 清除后面板恢复"尚未采集/不可用"');
  } else {
    ok(/已载入/.test(finalText), '⑥ 清除后回到"已载入…"（数据集本身非空）');
  }

  // ⑦ 不侵占既有区域 + 不与底部 dock / 邻接面板重叠
  ok(Array.isArray(R.hitExisting) && R.hitExisting.length === 0, '⑦ 面板未使用 #bottomdock/#contextbar/#keyhintbar/#keyhelp');
  ok(R.panelRect && R.panelRect.width > 100 && R.panelRect.height > 40, '⑦ 面板有实际尺寸（不是 display:none 的空壳）');

  // 压 dock 是真实踩过的坑：bottom:72px 写死时面板底边 738 > dock 顶边 634，盖住 104px。
  // 判据按几何算，不看源码里写的数字（写死像素会随视口/内容变化再次踩坑）。
  ok(R.dockRect !== null, `⑦ 底部 dock 存在（--dock-h=${R.dockH}）`);
  ok(R.panelRect && R.dockRect && R.panelRect.bottom <= R.dockRect.top + 0.5,
    `⑦ 面板底边 ${R.panelRect ? Math.round(R.panelRect.bottom) : '?'} ≤ dock 顶边 `
    + `${R.dockRect ? Math.round(R.dockRect.top) : '?'}（不压 dock 按钮）`);
  ok(/calc\(/.test(R.dockH) === false && /px$/.test(R.dockH), '⑦ dock 高度是运行时实测值（px）——面板必须按它算位，不能写死');

  const overlaps = (a, b) => !!a && !!b && a.x < b.right - 0.5 && b.x < a.right - 0.5
    && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5;
  const collisions = (R.neighborRects || []).filter((n) => overlaps(
    { x: R.panelRect.left, y: R.panelRect.top, right: R.panelRect.right, bottom: R.panelRect.bottom },
    n,
  ));
  ok(collisions.length === 0,
    `⑦ 与既有面板无重叠（${(R.neighborRects || []).map((n) => n.id).join('/') || '无邻居面板'}；冲突 ${collisions.map((c) => c.id).join(',') || '无'}）`);

  // ⑧ 无页面异常
  ok(pageErrors.length === 0, `⑧ 无 PAGEERROR（${pageErrors.slice(0, 3).join(' | ')}）`);

  if (SHOT) {
    await page.screenshot({ path: SHOT });
    console.log(`截图:${SHOT}`);
  }
  console.log(`\n=== 漂移探针:通过 ${pass} · 失败 ${fails.length} ===`);
  if (fails.length) {
    console.log('失败项:');
    for (const f of fails) console.log('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('厂商漂移监测已在真机接线，空数据状态如实显示"不可用" ✓');
  }
} finally {
  await browser.close();
}
