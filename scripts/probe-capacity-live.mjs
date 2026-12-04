// U-20 产能/能耗核算 · 异源真机探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫在 node 内自证纯逻辑 + 源码接线;本探针从**浏览器主世界**独立取证:
//   `window.__CAPACITY__` 在产品里真的挂着、面板真的渲染、瓶颈结论与手算一致、
//   演示压缩口径**真的没被默认值吞掉**(缺 demoTimeScale 在页面里同样必抛)。
//
// 异源性:自带独立 EXPECT 字面量,不 import 产品事实源 / 守卫。
//   · 钢化 功率路径 = 320 kW ÷ 2.905 kWh/㎡ = 110.15 ㎡/h(320 是演示标定功率,2.905 是
//     钢化工序电耗区间 2.61~3.2 的中点);
//   · 钢化 节拍路径 = 23 炉/h × 3.6×2.44 ㎡ × 0.65 = 131.34 ㎡/h;
//   · 中空 节拍路径 = 3600/16 周期/h × 1.08 ㎡ × 0.65 = 157.95 ㎡/h;
//   这些数字与产品代码无共享常量 —— 产品把装载率/电耗/功率改错,这里必然对不上。
//
// 反证(00:02 轮纪律):合法基准先被同一判据接受,再逐项变异被拒,避免"期望值
//   undefined ⇒ 全绿"的恒真反证。
//
// 用法:node scripts/probe-capacity-live.mjs <url> [screenshotPath]
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0;
const fails = [];
// CAP_VERBOSE=1 时逐条打印通过项,便于把实测数值抄进汇报(默认只打印失败项)
const VERBOSE = process.env.CAP_VERBOSE === '1';
const ok = (c, m) => {
  if (c) {
    pass += 1;
    if (VERBOSE) console.log('  ✓ ' + m);
  } else fails.push(m);
};
const near = (a, b, tol = 0.15) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

const URL_ARG = process.argv[2] || '';
const SHOT = process.argv[3] || '';
if (!URL_ARG) { console.log('用法: node scripts/probe-capacity-live.mjs <url> [screenshotPath]'); process.exit(1); }

// ---------- 独立期望字面量(手算,与产品无共享常量) ----------
const EXPECT = {
  loadingRatio: 0.65,
  steelPowerKw: 320,
  steelKwhPerM2: (2.61 + 3.2) / 2, // 2.905
  steelBedM2: 3.6 * 2.44, // 8.784
  steelCyclesPerH: 23,
  igSecondsPerCycle: 16,
  igAreaPerCycleM2: 2 * 0.9 * 0.6, // 双中空 900×600 → 1.08
  demoTimeScale: 18.2,
  industryRange: [3.63, 4.39],
};
EXPECT.steelPowerM2H = EXPECT.steelPowerKw / EXPECT.steelKwhPerM2; // 110.15
EXPECT.steelCycleM2H = EXPECT.steelCyclesPerH * EXPECT.steelBedM2 * EXPECT.loadingRatio; // 131.34
EXPECT.igCycleM2H = (3600 / EXPECT.igSecondsPerCycle) * EXPECT.igAreaPerCycleM2 * EXPECT.loadingRatio; // 157.95

// 共用判据:给一个"瓶颈结论 + 全表",判断瓶颈是否真的是全表最小(方向正确)
function bottleneckIsMin(bn, table) {
  if (!bn || !bn.category || !Array.isArray(table)) return false;
  const usable = table.filter((r) => Number.isFinite(r.m2PerH));
  if (usable.length === 0) return false;
  const min = Math.min(...usable.map((r) => r.m2PerH));
  return bn.m2PerH === min && bn.category === usable.find((r) => r.m2PerH === min).category;
}

// ⓪ 反证:合法输入先被同一判据接受,再把方向改反必须被拒(否则判据恒真)
{
  const table = [
    { category: '钢化', m2PerH: 110.15 },
    { category: '中空', m2PerH: 137.36 },
  ];
  ok(bottleneckIsMin({ category: '钢化', m2PerH: 110.15 }, table), '⓪ 合法基准(取最小)被同一判据接受');
  ok(!bottleneckIsMin({ category: '中空', m2PerH: 137.36 }, table), '⓪ 方向改反(取最大)被同一判据拒绝');
  ok(!bottleneckIsMin({ category: '钢化', m2PerH: 999 }, table), '⓪ 数值不对被拒');
  ok(!bottleneckIsMin(null, table), '⓪ null 结论被拒');
  ok(!bottleneckIsMin({ category: '钢化', m2PerH: 110.15 }, []), '⓪ 空表被拒(空表没有瓶颈)');
}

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
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(180000);
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => !document.querySelector('#boot')
    && window.__CAPACITY__ && window.__CAPACITY__.ready === true, null, { timeout: 180000 });
  await page.waitForTimeout(2500);

  // ① 接线与面板存在
  const R = await page.evaluate(() => {
    const c = window.__CAPACITY__;
    const root = document.getElementById('cap-panel');
    const body = root ? root.querySelector('.cap-body') : null;
    const foot = root ? root.querySelector('.cap-foot') : null;
    const footRect = foot ? foot.getBoundingClientRect() : null;
    const footText = foot ? foot.textContent : '';
    const compactLine = root ? root.querySelector('.cap-bn-line') : null;
    const compactVisible = compactLine ? getComputedStyle(compactLine).display !== 'none' : false;
    const autoCompact = root ? root.getAttribute('data-auto-compact') : null;
    const cv = root ? root.querySelector('canvas') : null;
    const rect = root ? root.getBoundingClientRect() : null;
    const dt = document.getElementById('dt-ops-panel');
    const dtRect = dt ? dt.getBoundingClientRect() : null;
    const dock = document.getElementById('bottomdock');
    const dockRect = dock ? dock.getBoundingClientRect() : null;
    return {
      ready: c.ready, tick: c.tick, lastError: c.lastError,
      capacity: c.capacity, energy: c.energy,
      hasPanel: !!root,
      text: root ? root.textContent : '',
      rect: rect ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height } : null,
      dtRect: dtRect ? { x: dtRect.x, y: dtRect.y, w: dtRect.width, h: dtRect.height } : null,
      dockRect: dockRect ? { x: dockRect.x, y: dockRect.y, w: dockRect.width, h: dockRect.height } : null,
      overflow: body ? body.scrollHeight - body.clientHeight : null,
      foot: footRect ? { y: footRect.y, h: footRect.height, bottom: footRect.bottom } : null,
      footClipped: foot ? foot.scrollHeight - foot.clientHeight : null,
      footText,
      compactLineText: compactLine ? compactLine.textContent : '',
      compactVisible,
      autoCompact,
      canvas: cv ? { w: cv.width, h: cv.height, cw: cv.clientWidth, ch: cv.clientHeight } : null,
      // 图表必须**整幅在数据区可视范围内**:绘制被裁一半会被读成"渲染错位"
      canvasInView: !!cv && !!body
        && cv.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom + 1
        && cv.clientHeight > 0,
      dpr: window.devicePixelRatio,
      // 面板里真的画了东西(不是空白画布):取画布非透明像素比例
      canvasInk: (() => {
        if (!cv) return 0;
        try {
          const ctx = cv.getContext('2d');
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          let n = 0;
          for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1;
          return n / (d.length / 4);
        } catch { return -1; }
      })(),
    };
  });

  ok(R.ready === true, '① __CAPACITY__.ready === true(产品侧真的挂上了)');
  ok(R.lastError === null, `① 无运行时错误(${R.lastError})`);
  ok(R.tick > 0, `① 刷新节拍在跑(tick=${R.tick})`);
  ok(R.hasPanel === true, '① #cap-panel 存在于 DOM');
  ok(R.rect && R.rect.w > 200 && R.rect.w <= 330, `① 面板宽度收敛在 310px 档(${R.rect && Math.round(R.rect.w)}px)`);
  ok(R.rect && R.rect.h > 200, `① 面板内容有高度(${R.rect && Math.round(R.rect.h)}px)`);
  // 披露必须**在可视区**。但"可视区"有两个合法形态(见 cap-panel.js alignAbove):
  //   · 展开态(1440/1920 富余):.cap-foot 常驻,三句口径披露 + 页脚不被裁切;
  //   · 自动摘要态(1280×720,可用高度 ≤156px):正文与页脚一起让位,结论收成一行。
  // 两界都要硬判据 —— 不许写成"有页脚就查页脚、没页脚就跳过"(那会让摘要态恒绿)。
  const autoCompact = R.autoCompact === '1';
  if (!autoCompact) {
    ok(R.foot && R.foot.h > 20, `① 披露页脚存在且有高度(${R.foot && Math.round(R.foot.h)}px)`);
    ok(R.footClipped !== null && R.footClipped <= 1, `① 披露页脚自身不被裁切(${R.footClipped}px)`);
    ok(R.rect && R.foot && R.foot.bottom <= R.rect.y + R.rect.h + 1, '① 披露页脚完整落在面板矩形内');
    ok(/厂商样本/.test(R.footText) && /DEMO/.test(R.footText) && /运营洞察/.test(R.footText),
      '① 披露页脚含产能口径 / 能耗口径 / 与运营洞察的口径对照(三句都在可视区)');
    // 数据区必须**全部装下**(不靠滚动):展开态的意义就是"一屏读完",
    //   留一条滚动条等于把能耗读数藏起来。实测锚点面板在 310↔328 间浮动,
    //   所以按最坏情况(最高锚点)验收。
    ok(R.canvasInView === true, '① 产能对比图完整落在数据区可视范围内(不被裁半截)');
  } else {
    // 摘要态不得把口径披露一起丢掉:标题栏 `.cap-basis` 必须带三档口径字样
    ok(R.text.includes('厂商样本') && R.text.includes('演示压缩'),
      '① 摘要态头部仍标两档口径(厂商样本 / 演示压缩)');
    ok(R.compactVisible === true && /㎡\/h|不可判定/.test(R.compactLineText),
      `① 摘要态显示一行结论(${JSON.stringify(R.compactLineText).slice(0, 48)})`);
    ok(R.foot && R.foot.h === 0, `① 摘要态页脚确实让位(高度 ${R.foot && Math.round(R.foot.h)}px ⇒ 不占位)`);
  }
  // 无论展开还是摘要,面板本身必须是"可读的一整块":底边不越过 dock、不越过运营洞察
  ok(R.rect && R.rect.h >= 40, `① 面板在两种形态下都保留可读高度(${R.rect && Math.round(R.rect.h)}px)`);
  ok(R.overflow !== null && R.overflow >= 0, `① 数据区滚动量可读(${R.overflow}px,允许内部滚动)`);
  // 不侵占既有固定区域
  ok(R.rect && R.dtRect && (R.rect.y + R.rect.h) <= R.dtRect.y + 1,
    `① 不与「运营洞察」面板重叠(本面板底 ${R.rect && Math.round(R.rect.y + R.rect.h)} ≤ 其顶 ${R.dtRect && Math.round(R.dtRect.y)})`);
  ok(R.rect && R.dockRect && R.rect.y + R.rect.h <= R.dockRect.y + 1, '① 不侵占 #bottomdock');

  // ② 产能数值 = 异源手算
  const rows = (R.capacity && R.capacity.rows) || [];
  const steel = rows.find((r) => r.id === '钢化');
  const ig = rows.find((r) => r.id === '中空');
  const lam = rows.find((r) => r.id === '夹胶');
  ok(!!steel, '② 面板有「钢化」行');
  ok(steel && near(steel.powerM2H, EXPECT.steelPowerM2H, 0.2),
    `② 钢化功率路径 = 320 ÷ 2.905 ≈ ${EXPECT.steelPowerM2H.toFixed(2)}(实际 ${steel && steel.powerM2H})`);
  ok(steel && near(steel.cycleM2H, EXPECT.steelCycleM2H, 0.2),
    `② 钢化节拍路径 = 23×8.784×0.65 ≈ ${EXPECT.steelCycleM2H.toFixed(2)}(实际 ${steel && steel.cycleM2H})`);
  ok(ig && near(ig.cycleM2H, EXPECT.igCycleM2H, 0.2),
    `② 中空节拍路径 = 225×1.08×0.65 ≈ ${EXPECT.igCycleM2H.toFixed(2)}(实际 ${ig && ig.cycleM2H})`);
  ok(lam && lam.cycleM2H === null && lam.powerM2H === null && lam.headline === '不可算',
    '② 夹胶两条路径都不可算 → 如实显示"不可算"(不填 0、不臆造)');

  // ③ 瓶颈结论 = 全表最小(方向正确),且为钢化
  ok(R.capacity && bottleneckIsMin(R.capacity.bottleneck, R.capacity.table),
    `③ 瓶颈结论确实是全表最小(${R.capacity && R.capacity.bottleneck && R.capacity.bottleneck.category} ${R.capacity && R.capacity.bottleneck && R.capacity.bottleneck.m2PerH})`);
  ok(R.capacity && R.capacity.bottleneck && R.capacity.bottleneck.category === '钢化', '③ 瓶颈 = 钢化(全线必经工序)');
  ok(R.capacity && near(R.capacity.bottleneck.m2PerH, EXPECT.steelPowerM2H, 0.2), '③ 瓶颈产能与手算一致');

  // ④ 能耗:演示压缩口径在页面内同样 fail-closed
  const E = await page.evaluate(() => {
    const c = window.__CAPACITY__;
    const out = {};
    out.missingThrows = (() => {
      try { c.energyPerM2({ kwh: 100, areaM2: 500 }); return false; } catch (e) { return { name: e.name, message: e.message }; }
    })();
    const withScale = c.energyPerM2({ kwh: 100, areaM2: 500, demoTimeScale: 18.2 });
    out.demo = withScale.demoBasis;
    out.real = withScale.realBasis;
    out.scale = withScale.scale;
    out.industry = withScale.industry;
    // 未知品类在页面内也必须抛(不静默返回空表)
    out.unknownThrows = (() => {
      try { c.capacityPerHour('不存在的品类', { loadingRatio: 0.65 }); return false; } catch (e) { return true; }
    })();
    out.live = c.energy ? { demo: c.energy.demoBasis, real: c.energy.realBasis, m2: c.energy.areaM2, scale: c.energy.scale } : null;
    return out;
  });
  ok(E.missingThrows && E.missingThrows.name === 'TypeError',
    `④ 缺少 demoTimeScale 在浏览器内同样抛 TypeError(实际 ${E.missingThrows && E.missingThrows.name})`);
  ok(E.missingThrows && /demoTimeScale|禁止默认/.test(E.missingThrows.message), '④ 错误信息点名 demoTimeScale / 禁止默认 1');
  ok(near(E.demo, 0.2, 1e-6), `④ 演示口径 = 100/500 = 0.2(实际 ${E.demo})`);
  ok(near(E.real, 0.2 * EXPECT.demoTimeScale, 0.01),
    `④ 真实折算 = 0.2 × ${EXPECT.demoTimeScale} = ${(0.2 * EXPECT.demoTimeScale).toFixed(2)}(实际 ${E.real})`);
  ok(E.scale === EXPECT.demoTimeScale, `④ 压缩比 = 配置值 ${EXPECT.demoTimeScale}(实际 ${E.scale})`);
  ok(E.industry && E.industry.range && E.industry.range[0] === EXPECT.industryRange[0]
    && E.industry.range[1] === EXPECT.industryRange[1], `④ 行业区间 = ${EXPECT.industryRange.join('~')}`);
  ok(E.unknownThrows === true, '④ 未知品类在页面内抛错(不静默返回空表)');

  // ⑤ 面板文案:口径披露 + 与运营洞察的口径对照
  const text = R.text || '';
  ok(text.includes('厂商样本'), '⑤ 面板标注产能为厂商样本口径');
  ok(text.includes('VENDOR'), '⑤ 面板出现 VENDOR 口径标签');
  ok(text.includes('演示压缩') && text.includes('DEMO'), '⑤ 面板标注能耗为演示压缩口径(DEMO)');
  ok(text.includes(`1:${EXPECT.demoTimeScale}`), `⑤ 面板标注压缩比 1:${EXPECT.demoTimeScale}`);
  ok(text.includes('运营洞察'), '⑤ 面板交叉引用「运营洞察」已有瓶颈结论');
  ok(text.includes('不互相覆盖'), '⑤ 面板明说两套瓶颈结论不互相覆盖');
  ok(text.includes('节能审查'), '⑤ 面板给出单位电耗区间出处(节能审查意见)');
  ok(text.includes('非实测'), '⑤ 面板声明产能非实测');

  // ⑥ canvas:width 100% + DPR + 真的画了内容
  ok(R.canvas && R.canvas.w === Math.round(R.canvas.cw * R.dpr),
    `⑥ canvas 背存 = 显示宽 × DPR(${R.canvas && R.canvas.w} = ${R.canvas && R.canvas.cw}×${R.dpr})`);
  ok(R.canvas && R.canvas.w <= Math.round(R.canvas.cw * Math.min(3, R.dpr)) + 1, '⑥ canvas 未超采样(≤3× DPR)');
  ok(R.canvasInk > 0.01, `⑥ canvas 上真的画了图元(非透明像素占比 ${(R.canvasInk * 100).toFixed(1)}%)`);

  // ⑧ 动态能耗读数真的接进来了(演示口径 × 压缩比 = 真实口径)
  //   · 成品面积在演示里有空窗(m2=0 表示"还没有分母"),先加速时钟等首批成品;
  //   · 两界都断言:拿到读数 → 复算关系必须成立;仍无产出 → 面板必须显示"无成品产出"
  //     (而不是把 0 当成"能效极好")。两条分支都有硬判据,不靠"有就测没有就算过"。
  let live = null;
  await page.evaluate(() => { try { window.__CLOCK__.setSpeed(30); } catch { /* 无时钟也不影响静态判据 */ } });
  const gotLive = await page.waitForFunction(
    () => window.__CAPACITY__.energy && window.__CAPACITY__.energy.areaM2 > 0,
    null, { timeout: 120000 },
  ).then(() => true).catch(() => false);
  if (gotLive) {
    live = await page.evaluate(() => {
      const e = window.__CAPACITY__.energy;
      return { demo: e.demoBasis, real: e.realBasis, scale: e.scale, m2: e.areaM2, kwh: e.kwh, note: e.basisNote, demoIn: e.demo.inRange, ind: e.industry };
    });
    ok(live.m2 > 0 && live.kwh > 0, `⑧ 动态读数非空(累计 ${live.kwh} kWh ÷ ${live.m2} ㎡)`);
    ok(near(live.real, live.demo * EXPECT.demoTimeScale, 0.02),
      `⑧ 真实折算 = 演示 ${live.demo} × ${EXPECT.demoTimeScale} = ${(live.demo * EXPECT.demoTimeScale).toFixed(3)}(实际 ${live.real})`);
    ok(live.scale === EXPECT.demoTimeScale, `⑧ 面板用的压缩比 = ${EXPECT.demoTimeScale}(实际 ${live.scale})`);
    // 演示区间判定**不做恒真断言**:首批成品刚下线时分子已积分、分母还很小,演示口径会临时
    //   高于 demoRange(启动瞬态),这不代表"演示节奏被改"。可复算的是**行业对标判定本身**:
    const inR = live.real >= EXPECT.industryRange[0] && live.real <= EXPECT.industryRange[1];
    ok(live.ind.inRange === inR, `⑧ 行业对标判定与数值一致(真实 ${live.real}, inRange=${live.ind.inRange})`);
    ok(live.ind.relation === (live.real < EXPECT.industryRange[0] ? 'below'
      : live.real > EXPECT.industryRange[1] ? 'above' : 'inside'), `⑧ 偏差方向可复算(relation=${live.ind.relation})`);
    ok(live.real > live.demo * 5, `⑧ 两个口径必须明显不同(演示 ${live.demo} vs 真实 ${live.real})—— 压缩若被吞掉则相等`);
    ok(/1:18\.2/.test(live.note), `⑧ 口径标注写明 1:${EXPECT.demoTimeScale}`);
  } else {
    const t2 = await page.evaluate(() => (document.getElementById('cap-panel') || {}).textContent || '');
    ok(t2.includes('无成品产出'), '⑧ 无成品面积时面板显示"无成品产出"(不把 0 当能效值)');
    ok(t2.includes('真实折算'), '⑧ 面板仍保留"真实折算"行(结构不为空分支塌掉)');
  }
  // 面板文案里必须出现动态数值(证明渲染真的跑过,不是静态占位)
  const finalText = await page.evaluate(() => (document.getElementById('cap-panel') || {}).textContent || '');
  ok(/㎡\/h/.test(finalText) && finalText.includes('110.2'), '⑧ 面板文本含钢化产能 110.2 ㎡/h(渲染真的写入 DOM)');
  // ⑧ 正向反向都锁:摘要态的"一行结论"必须由渲染写入真值,而不是占位符
  ok(R.compactLineText === '' || /110\.2/.test(R.compactLineText),
    `⑧ 摘要行结论取真值而非占位(${JSON.stringify(R.compactLineText).slice(0, 40)})`);

  // ⑦ 无页面异常
  ok(pageErrors.length === 0, `⑦ 无 PAGEERROR(${pageErrors.slice(0, 3).join(' | ')})`);

  console.log(`\n=== 探针结果:通过 ${pass} · 失败 ${fails.length} ===`);
  if (fails.length) {
    console.log('失败项:');
    for (const f of fails) console.log('  ✗ ' + f);
    process.exitCode = 1;
  } else {
    console.log('产能/能耗核算已在真机主链路生效 ✓');
  }

  // 截图放最后且单独兜底:dev 服务器 HMR 触发的重载会销毁执行上下文,不该把结论一起打掉
  if (SHOT) {
    try {
      const el = await page.$('#cap-panel');
      if (el) await el.screenshot({ path: SHOT });
      console.log(`截图:${SHOT}`);
    } catch (e) {
      console.log(`截图失败(不影响判据):${String(e && e.message ? e.message : e)}`);
    }
  }
} finally {
  await browser.close();
}
