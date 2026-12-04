// P2 ⑧ 首子项 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫 `test-alarm-advice.mjs` 在 node / DOM 垫片内自证 + 文本接线;
//   本探针从**浏览器主世界**独立取证:告警面板每行真的写出优先级分组与完整
//   处置建议、分组与告警等级一致、徽标未引入任何新等级色、且无帧异常。
// 异源性:本文件自带一套独立 EXPECT 字面量(不 import `src/config/alarm-advice.js`,
//   也不 import 守卫),因此产品事实源或守卫被同时改写时仍能给出独立仲裁。
// M2 P2-3 收口(2026-11-14 22:20 当轮):ⓐ EXPECT 由 5/15 抽样扩为 **15/15 登记源
//   + 2 档可注入兜底**,分批注入逐批取证;ⓑ 中性色判据抽 `neutralCheck()` 并补
//   3 条反向自证(伪造告警红 / 警示黄 / 空色均须被拒),消除「同 var 恒真」;
//   ⓒ 删 `ok(true)` 陪跑计数改 `fs.existsSync` 落盘断言;ⓓ 兜底行弱判据
//   `!some` 改为「至少 1 行且分组全为 P2」;ⓔ `return true` 静默跳过改为显式
//   covered 覆盖计数断言。**info 档兜底**:`AlarmCenter.inject()` 会把 `info`
//   归一为 `warn`,真机不可达,由守卫 ② 段三档兜底覆盖,如实披露不粉饰。
// 用法:node scripts/probe-alarm-advice.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import { createRequire } from 'node:module';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-alarm-advice.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(与守卫 LIT_ADVICE、产品 ALARM_ADVICE 三方不同源) ----------
// 15 条登记源全覆盖;level 为「经 AlarmCenter.inject() 后事件的等级」(info 会被归一为 warn)。
const EXPECT = {
  furnaceOver: { level: 'alarm', group: 'P1', label: '立即处置', advice: '核对加热区热电偶读数与功率输出,按工艺曲线降温;持续超限则停机检查加热元件' },
  simPower: { level: 'alarm', group: 'P1', label: '立即处置', advice: '核查厂区配电与大功率设备启停时序,必要时切除非关键负荷' },
  autoclavePress: { level: 'warn', group: 'P2', label: '当班处置', advice: '确认釜内压力与泄压阀状态,按高压釜规程分级泄压,禁止带压开釜' },
  glueTemp: { level: 'warn', group: 'P2', label: '当班处置', advice: '核对胶桶加热与温控设定,检查胶料批次黏度,必要时换桶' },
  agvWait: { level: 'warn', group: 'P3', label: '关注观察', advice: '确认交叉口避让雷达与调度占用,通行后自动恢复,无需人工干预' },
  mistLow: { level: 'warn', group: 'P2', label: '当班处置', advice: '检查磨削冷却喷嘴与水雾压力,补液后复核崩边率' },
  vacpressLow: { level: 'warn', group: 'P2', label: '当班处置', advice: '检查真空泵与密封条,复核真空表读数达标后再合片' },
  simDust: { level: 'warn', group: 'P3', label: '关注观察', advice: '检查库区除尘与通风,确认玻璃表面清洁度' },
  simCoolant: { level: 'warn', group: 'P2', label: '当班处置', advice: '补加冷却水塔液位,检查循环泵与管路泄漏' },
  edge_chipping: { level: 'warn', group: 'P2', label: '当班处置', advice: '离线料箱已收次品,核对磨轮磨损与进给速度' },
  roller_jam: { level: 'alarm', group: 'P1', label: '立即处置', advice: '现场确认堵片位置,清除叠片后按规程复位辊道,禁止伸手进入运行区' },
  estop: { level: 'alarm', group: 'P1', label: '立即处置', advice: '确认急停触发原因,排除后按 GB/T 16754-2021 复位并逐级恢复产线' },
  rework: { level: 'warn', group: 'P2', label: '当班处置', advice: '返工件已回流重磨,核对露点/气泡复检记录' },
  estop_reset: { level: 'warn', group: 'P3', label: '关注观察', advice: '产线已恢复,观察首件工艺参数与设备状态' },
  changeover: { level: 'warn', group: 'P3', label: '关注观察', advice: '换型参数已下发,核对首件规格与刀路后恢复满速' },
  fallbackAlarm: { level: 'alarm', group: 'P1', label: '立即处置', advice: '立即确认报警设备状态,按现场规程停机排查后再恢复' },
  fallbackWarn: { level: 'warn', group: 'P2', label: '当班处置', advice: '当班核对设备参数与工艺设定,记录偏差并跟踪复测' },
};
// 注入计划:id 为真实告警源键 / 归一前形式;device 为 AlarmCenter.inject() 必填字段。
// 每批 3 条,确保面板 listMax=6 内本批全部可见(留 3 行余量给自然告警)。
const INJECT = [
  { id: 'furnaceOver', device: 'furnace', level: 'alarm', name: '钢化炉加热段', text: '加热区温度超限' },
  { id: 'simPower', device: 'power', level: 'alarm', name: '厂区配电', text: '供电波动' },
  { id: 'autoclavePress', device: 'autoclave', level: 'warn', name: '高压釜', text: '釜压偏高' },
  { id: 'glueTemp', device: 'glue', level: 'warn', name: '中空自动打胶机', text: '胶料温度异常' },
  { id: 'agvWait', device: 'agv', level: 'warn', name: 'AGV 交叉口', text: '避让等待' },
  { id: 'mistLow', device: 'edging', level: 'warn', name: '磨边机', text: '水雾压力偏低' },
  { id: 'vacpressLow', device: 'igpress', level: 'warn', name: '合片压合机', text: '真空度不足' },
  { id: 'simDust', device: 'warehouse', level: 'warn', name: '库区除尘', text: '粉尘偏高' },
  { id: 'simCoolant', device: 'cooling', level: 'warn', name: '冷却水塔', text: '液位偏低' },
  { id: 'edge_chipping', device: 'edging', level: 'warn', name: '磨边崩边', text: '崩边剔次' },
  { id: 'roller_jam', device: 'furnace', level: 'alarm', name: '辊道堵片', text: '全线堵片' },
  { id: 'estop', device: 'furnace', level: 'alarm', name: '急停按钮', text: '全线急停' },
  { id: 'rework', device: 'iglight', level: 'warn', name: '返工回流', text: '返工件回磨' },
  { id: 'estop_reset', device: 'furnace', level: 'info', name: '急停复位', text: '产线恢复' },
  { id: 'co-sheet', device: 'cutting', level: 'warn', name: '产线换型', text: '产线换型' },
  { id: 'never-registered-alarm', device: 'misc', level: 'alarm', name: '未登记设备', text: '未知告警' },
  { id: 'never-registered-warn', device: 'misc', level: 'warn', name: '未登记设备', text: '未知告警' },
];
// 归一前 / 兜底源键 → EXPECT 键(显式映射,替代旧版 `return true` 静默跳过)
const SOURCE_TO_EXPECT = {
  'co-sheet': 'changeover',
  'never-registered-alarm': 'fallbackAlarm',
  'never-registered-warn': 'fallbackWarn',
};
const BATCHES = [];
for (let i = 0; i < INJECT.length; i += 3) BATCHES.push(INJECT.slice(i, i + 3));

// 共用行判据:真实 DOM 行 / 恒空反证行注入同一函数,防「恒真」假通过
const rowCheck = (r, e) => !!r && r.group === e.group && r.advice === e.advice &&
  typeof r.title === 'string' && r.title.includes('处置建议') && r.title.includes(e.advice) &&
  r.title.includes(e.label) && r.advice.length >= 12 && ['P1', 'P2', 'P3'].includes(r.group);
// 共用中性色判据:颜色非空 / 等于主题中性弱色 / 且不等于告警红与警示黄
const neutralCheck = (color, neutral, red, yellow) => !!color && color === neutral && color !== red && color !== yellow;

// ⓪ 反向自证:同一 rowCheck / neutralCheck 对伪造输入必须拒绝
ok(!rowCheck(null, EXPECT.furnaceOver), '⓪ 恒空行注入同一 rowCheck 被拒');
ok(!rowCheck({ group: '', advice: '', title: '' }, EXPECT.furnaceOver), '⓪ 空属性行注入同一 rowCheck 被拒');
ok(!rowCheck({ group: 'P1', advice: 'x', title: '处置建议' }, EXPECT.furnaceOver), '⓪ 建议文本被改写的行被拒');
ok(!neutralCheck('', 'rgb(1, 2, 3)', 'rgb(9, 9, 9)', 'rgb(8, 8, 8)'), '⓪ 空色注入 neutralCheck 被拒');
ok(!neutralCheck('rgb(9, 9, 9)', 'rgb(1, 2, 3)', 'rgb(9, 9, 9)', 'rgb(8, 8, 8)'), '⓪ 告警红色注入 neutralCheck 被拒');
ok(!neutralCheck('rgb(8, 8, 8)', 'rgb(1, 2, 3)', 'rgb(9, 9, 9)', 'rgb(8, 8, 8)'), '⓪ 警示黄色注入 neutralCheck 被拒');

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
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(15000); // 等 boot 完成 + 0.25s 面板节流刷新

  console.log('① 运行时基线:boot 消失 / 告警钩子可读 / 帧异常 0');
  const boot = await page.evaluate(() => ({
    bootGone: !document.getElementById('boot'),
    canvas: !!document.querySelector('canvas'),
    hasHook: !!(window.__ALARM__ && window.__ALARM__.instance),
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
  }));
  ok(boot.bootGone && boot.canvas, '① boot 已移除且 canvas 存在(排除错误页假通过)');
  ok(boot.hasHook, '① __ALARM__ 钩子存在');
  eq(boot.frameErrors, 0, '① __FRAME_ERRORS__ 计数 = 0');
  eq(pageErrors.length, 0, `① PAGEERROR 数 = 0(实际 ${pageErrors.join(' | ')})`);

  const readDom = () => page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('#alarmpanel .al-row'));
    const badges = Array.from(document.querySelectorAll('#alarmpanel .al-pri'));
    const first = badges[0] || null;
    const neutral = document.querySelector('#alarmpanel .al-n');
    const cs = (el) => (el ? getComputedStyle(el) : null);
    // 用临时元素读取主题内真实的色值,避免拿某一行 .al-x 做比较时
    // 因该行恰好 resolved 而出现「弱色恰好相等」的假阴性
    const probeColor = (v) => {
      const s = document.createElement('span');
      s.style.color = `var(${v})`;
      document.body.appendChild(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    };
    const c = window.__ALARM__ && window.__ALARM__.instance;
    const events = c && Array.isArray(c.events) ? c.events : (c ? c.snapshot().events : []);
    return {
      rowCount: rows.length,
      badgeCount: badges.length,
      items: badges.map((b) => ({
        group: b.getAttribute('data-priority'),
        advice: b.getAttribute('data-advice'),
        title: b.getAttribute('title'),
        text: b.textContent,
      })),
      computed: {
        cursor: cs(first) ? cs(first).cursor : '',
        color: cs(first) ? cs(first).color : '',
        neutralColor: cs(neutral) ? cs(neutral).color : '',
        neutralToken: probeColor('--scada-text-dim'),
        alarmRed: probeColor('--scada-red'),
        warnYellow: probeColor('--scada-yellow'),
      },
      snapshot: events.map((e) => ({ sourceId: e.sourceId, level: e.level })),
    };
  });

  console.log(`② 分 ${BATCHES.length} 批注入 ${INJECT.length} 条源(15 登记源 + 2 可注入兜底)`);
  const allItems = [];
  let cssDom = null;
  let lastDom = null;
  for (let bi = 0; bi < BATCHES.length; bi += 1) {
    const batch = BATCHES[bi];
    const wanted = batch.map((p) => EXPECT[SOURCE_TO_EXPECT[p.id] || p.id].advice);
    const srcIds = await page.evaluate((plan) => {
      const c = window.__ALARM__ && window.__ALARM__.instance;
      if (!c || typeof c.inject !== 'function') return null;
      for (const p of plan) c.inject(p);
      const list = Array.isArray(c.events) ? c.events : c.snapshot().events;
      return list.map((e) => e.sourceId);
    }, batch);
    ok(Array.isArray(srcIds), `② 第 ${bi + 1} 批 inject() 可调用`);
    for (const p of batch) ok(!!srcIds && srcIds.includes(p.id), `② ${p.id} 已出现在告警数据源`);
    // swiftshader 下主循环 0.25s 节流按**仿真秒**推进(墙钟 1s ≈ 仿真 0.1s),
    // 固定墙钟等待会读到「事件已入数据源但面板尚未刷新」的假失败。
    // 改为等待本批三条建议真实渲染进 DOM 后再取证(行为级,非定时碰运气)。
    let rendered = false;
    try {
      await page.waitForFunction((advices) => {
        const got = new Set(Array.from(document.querySelectorAll('#alarmpanel .al-pri'))
          .map((b) => b.getAttribute('data-advice')));
        return advices.every((a) => got.has(a));
      }, wanted, { timeout: 30000 });
      rendered = true;
    } catch { rendered = false; }
    ok(rendered, `② 第 ${bi + 1} 批三条建议已真实渲染进告警面板`);
    const d = await readDom();
    if (!cssDom && d.badgeCount > 0) cssDom = d;
    lastDom = d;
    allItems.push(...d.items);
    for (const p of batch) {
      const key = SOURCE_TO_EXPECT[p.id] || p.id;
      const e = EXPECT[key];
      const r = d.items.find((x) => x.advice === e.advice);
      ok(rowCheck(r, e), `④ 第 ${bi + 1} 批 ${key} 行属性与独立期望逐位相等(分组 ${e.group})`);
      if (r) {
        eq(r.text, e.group, `④ ${key} 徽标短码 = ${e.group}`);
        ok(r.title.includes(e.label), `④ ${key} title 含中文分组标签「${e.label}」`);
      }
    }
  }
  eq(Object.keys(EXPECT).length, 17, '④ 独立期望字面量覆盖 15 登记源 + 2 兜底');

  console.log('③ 每行都挂徽标,且徽标不带任何新等级色(共用 neutralCheck + 反向自证)');
  const cp = (cssDom || lastDom).computed;
  ok((cssDom || lastDom).rowCount > 0, `③ 面板渲染 ≥1 行(实际 ${(cssDom || lastDom).rowCount})`);
  eq((cssDom || lastDom).badgeCount, (cssDom || lastDom).rowCount, '③ 每行恰 1 个 .al-pri 徽标');
  ok(!!cssDom, '③ 已取得含徽标的 DOM 样本(CSS 判据非在空面板上取样)');
  ok(cp.cursor === 'help', `③ 徽标 cursor=help(悬停可读性,实际 ${cp.cursor})`);
  ok(neutralCheck(cp.color, cp.neutralColor, cp.alarmRed, cp.warnYellow),
    `③ 徽标计算色通过共用中性色判据(实际 ${cp.color})`);
  // 反向自证:同一 neutralCheck 对「伪造为告警红 / 警示黄 / 空色」的真实主题色必须失败
  ok(!neutralCheck(cp.alarmRed, cp.neutralColor, cp.alarmRed, cp.warnYellow),
    '③ 同一 neutralCheck 拒绝伪造为告警红的徽标(消除恒真)');
  ok(!neutralCheck(cp.warnYellow, cp.neutralColor, cp.alarmRed, cp.warnYellow),
    '③ 同一 neutralCheck 拒绝伪造为警示黄的徽标');
  ok(!neutralCheck('', cp.neutralColor, cp.alarmRed, cp.warnYellow),
    '③ 同一 neutralCheck 拒绝空色(非占位绕过)');
  ok(cp.color === cp.neutralToken,
    `③ 徽标计算色 = 主题 --scada-text-dim 独立取值(${cp.color} vs ${cp.neutralToken})`);

  console.log('④ 全量聚合:兜底行 / 归一键 / 等级→分组 rank / 覆盖计数');
  const byAdvice = new Map(allItems.map((r) => [r.advice, r]));
  const fallbackRows = allItems.filter((r) => r.advice === EXPECT.fallbackWarn.advice);
  ok(fallbackRows.length >= 1 && fallbackRows.every((r) => r.group === 'P2'),
    '④ warn 兜底行至少 1 行且分组全为 P2(替代旧版 !some 弱判据)');
  ok(allItems.some((r) => r.advice === EXPECT.changeover.advice),
    '④ co-sheet 归一后以 changeover 建议出现(未被兜底吞掉)');
  const rankOf = { P1: 1, P2: 2, P3: 3 };
  let covered = 0;
  const rankViolations = [];
  for (const ev of lastDom.snapshot) {
    const key = SOURCE_TO_EXPECT[ev.sourceId] || ev.sourceId;
    const e = EXPECT[key];
    if (!e) continue; // 自然产生的未登记源,显式跳过并计入 covered 统计之外
    covered += 1;
    const r = byAdvice.get(e.advice);
    const rank = r ? rankOf[r.group] : -1;
    const good = (ev.level === 'alarm' && rank === 1) ||
      (ev.level === 'warn' && rank >= 2) || (ev.level === 'info' && rank === 3);
    if (!good) rankViolations.push(`${key}/${ev.level}/${r ? r.group : '缺失'}`);
  }
  ok(covered >= INJECT.length,
    `④ 快照中可对照源覆盖数 ≥ ${INJECT.length}(实际 ${covered},替代旧版静默 return true)`);
  eq(rankViolations.length, 0, `④ 等级→分组 rank 约束零违反(实际 ${rankViolations.join(',')})`);

  console.log('⑤ 帧异常复检 + 截图落盘取证');
  const frameErrors2 = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
  eq(frameErrors2, 0, '⑤ 注入后帧异常仍为 0');
  eq(pageErrors.length, 0, '⑤ 注入后 PAGEERROR 仍为 0');
  if (SHOT) {
    await page.screenshot({ path: SHOT });
    ok(fs.existsSync(SHOT) && fs.statSync(SHOT).size > 5000, '⑤ 截图已落盘且非零(替代 ok(true) 陪跑)');
  }

  console.log(`\n通过 ${pass} / 失败 ${fails.length}`);
  if (fails.length) {
    for (const f of fails) console.log(`  ✗ ${f}`);
    process.exitCode = 1;
  } else {
    console.log('退出码 0:P2 ⑧ 告警处置建议真机探针全绿');
  }
} finally {
  await browser.close();
}
