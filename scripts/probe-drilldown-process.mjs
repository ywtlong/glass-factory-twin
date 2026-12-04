// P2 ⑨ 首子项 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node 内自证 + 文本接线;本探针从**浏览器主世界**独立取证:
//   __DRILLDOWN__.focusOf() 下钻到 8 个工艺叶子时真的带出 L3 工艺变量行,
//   四层链路可达、非 process 层不附加变量、无帧异常 / PAGEERROR。
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫 / 上一轮探针。
// ⓪ 反证按 00:02 轮纪律构造「合法基准被接受 + 单字段变异被拒」,
//   避免新增字段令所有伪造结果因 undefined 被拒、形成恒真反证。
// 用法:node scripts/probe-drilldown-process.mjs <url> [screenshotPath]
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
if (!URL_ARG) { console.log('用法: node scripts/probe-drilldown-process.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(三方不同源) ----------
const EXPECT = {
  mark: 'DRILL0252',
  levels: ['root', 'line', 'device', 'process'],
  chains: [
    ['cap', 'line-cutting', 'dev-cutting', 'proc-cutting', 'cutSpeed,workCount'],
    ['cap', 'line-cutting', 'dev-lasermark', 'proc-lasermark', 'markRate,beamOn,workCount'],
    ['cap', 'line-edging', 'dev-edging', 'proc-edging', 'wheelRpm,mistPct,workCount'],
    ['cap', 'line-tempering', 'dev-furnace', 'proc-tempering', 't1,t2,t3,t4,loadPct,workCount'],
    ['cap', 'line-tempering', 'dev-quench', 'proc-quench', 'fanRpm,workCount'],
    ['cap', 'line-tempering', 'dev-hstfurnace', 'proc-hst', 'hstTemp,heatPct,doorOpen'],
    ['cap', 'line-insulating', 'dev-igpress', 'proc-ig', 'pressMpa,gasState,argonPct,workCount'],
    ['cap', 'line-laminated', 'dev-autoclave', 'proc-lam', 'pressure,temp,doorOpen,autoclaveStage'],
  ],
  total: 27,
};

// 共用判据:真实 focusOf 结果 / 伪造结果注入同一函数,防「恒真」假通过
const chainCheck = (row, keys) => !!row && Array.isArray(row.variables) &&
  row.variables.length === keys.split(',').length &&
  row.variables.map((v) => v.key).join(',') === keys &&
  row.variables.every((v) => typeof v.key === 'string' && typeof v.name === 'string' &&
    v.name.length > 0 && typeof v.unit === 'string') &&
  row.variableCount === row.variables.length &&
  row.context && row.context.type === 'process' &&
  typeof row.focus === 'string' && row.focus.length > 0 && Array.isArray(row.panels);

// ⓪ 合法基准先被接受(否则下面所有「被拒」都是恒真反证)
const BASE = {
  variables: [
    { key: 'pressMpa', name: '压板压力', unit: 'MPa' },
    { key: 'gasState', name: '氩气充气', unit: '' },
    { key: 'argonPct', name: '充氩浓度', unit: '%' },
    { key: 'workCount', name: '在制玻璃', unit: '片' },
  ],
  variableCount: 4, context: { type: 'process' }, focus: 'detail', panels: ['temppanel', 'devicepanel'],
};
const KEYS_IG = 'pressMpa,gasState,argonPct,workCount';
ok(chainCheck(BASE, KEYS_IG), '⓪ 合法基准被同一 chainCheck 接受(反证不恒真)');
ok(!chainCheck(null, KEYS_IG), '⓪ 恒空结果被拒');
ok(!chainCheck({ ...BASE, variables: [] }, KEYS_IG), '⓪ 变量数组清空被拒');
ok(!chainCheck({ ...BASE, variables: BASE.variables.slice(1) }, KEYS_IG), '⓪ 少 1 行变量被拒');
ok(!chainCheck({ ...BASE, variables: BASE.variables.map((v, i) => i === 0 ? { ...v, key: 'pressMpaX' } : v) }, KEYS_IG),
  '⓪ 单字段变异:首行 key 被改写');
ok(!chainCheck({ ...BASE, variables: BASE.variables.map((v, i) => i === 1 ? { ...v, name: '' } : v) }, KEYS_IG),
  '⓪ 单字段变异:中文名清空被拒');
ok(!chainCheck({ ...BASE, variables: BASE.variables.map((v, i) => i === 2 ? { ...v, unit: null } : v) }, KEYS_IG),
  '⓪ 单字段变异:单位非字符串被拒');
ok(!chainCheck({ ...BASE, variableCount: 99 }, KEYS_IG), '⓪ 单字段变异:variableCount 改写被拒');
ok(!chainCheck({ ...BASE, context: { type: 'device' } }, KEYS_IG), '⓪ 单字段变异:层级改写被拒');
ok(!chainCheck({ ...BASE, panels: null }, KEYS_IG), '⓪ 单字段变异:面板列表清空被拒');
ok(!chainCheck({ ...BASE, focus: '' }, KEYS_IG), '⓪ 单字段变异:焦点清空被拒');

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
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // #boot 由 main.js 以 700 ms 延时移除(00:02 轮纪律:探针必须等待)
  await page.waitForFunction(() => !document.querySelector('#boot') &&
    window.__DRILLDOWN__ && typeof window.__DRILLDOWN__.focusOf === 'function' &&
    window.__SCENE__ && typeof window.__SCENE__ === 'object', { timeout: 90000 });

  const R = await page.evaluate((exp) => {
    const d = window.__DRILLDOWN__;
    const rows = exp.chains.map((c) => {
      const chain = c.slice(0, 4);
      const f = d.focusOf(chain);
      return { id: c[3], keys: c[4], f, leafChildren: d.childrenOf(chain).length, canMore: d.canDrillDown(chain) };
    });
    return {
      hasHook: !!d, treeId: d.tree.id,
      lineCount: d.tree.children.length,
      rootFocus: d.focusOf(['cap']),
      devFocus: d.focusOf(['cap', 'line-tempering', 'dev-furnace']),
      rows: rows.map((r) => ({
        id: r.id, keys: r.keys,
        variables: r.f ? r.f.variables : null,
        variableCount: r.f ? r.f.variableCount : null,
        context: r.f ? r.f.context : null,
        focus: r.f ? r.f.focus : null,
        panels: r.f ? r.f.panels : null,
        leafChildren: r.leafChildren, canMore: r.canMore,
      })),
      frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
      bootGone: !document.querySelector('#boot'),
      canvasCount: document.querySelectorAll('canvas').length,
    };
  }, EXPECT);

  ok(R.hasHook && R.treeId === 'cap', '① __DRILLDOWN__ 钩子与根节点存在');
  eq(R.lineCount, 5, '① 下钻树五条产线未改(零回归边界)');
  eq(R.bootGone, true, '① #boot 已移除(非平台错误页)');
  ok(R.canvasCount >= 1, '① WebGL canvas 存在');
  eq(R.rootFocus.variables, undefined, '② root 层不附加变量字段(换据不削弱)');
  eq(R.devFocus.variables, undefined, '② device 层不附加变量字段');
  eq(R.rows.length, 8, '② 8 条工艺链路全部取到结果');
  let total = 0;
  for (const r of R.rows) {
    ok(chainCheck(r, r.keys), `② 链路 ${r.id} 的 L3 变量行经同一 chainCheck 判定成立`);
    total += Array.isArray(r.variables) ? r.variables.length : 0;
    eq(r.leafChildren, 0, `② 工艺叶子 ${r.id} 无子节点`);
    eq(r.canMore, false, `② 工艺叶子 ${r.id} 不可再下钻`);
    ok(r.context && r.context.type === 'process', `② 链路 ${r.id} 的 context.type = process`);
  }
  eq(total, EXPECT.total, '② 8 个工艺节点累计 27 行变量');
  eq(R.frameErrors, 0, '③ 帧异常计数为 0');
  eq(pageErrors.length, 0, `③ 无 PAGEERROR(实得 ${pageErrors.slice(0, 2).join(' | ')})`);

  if (SHOT) {
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 10000, '④ 截图落盘且非空白');
  }
} finally {
  await browser.close();
}

console.log(`探针结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log('OK');
