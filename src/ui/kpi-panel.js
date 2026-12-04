// 实时 KPI 面板(T-046,M5 数据驾驶舱开局):右上角工业深色 KPI 卡片
// 布局:一行 4 卡(产量 / 良率 / 能耗 / OEE),顶部小标题"实时生产 KPI · 数据驾驶舱";
// 刷新:refresh(snapshot) 由主循环 0.25s 节流调用(与 T-036 玻璃流转看板同节奏);
// 数值"实时跳动":产量递增、良率/OEE 波动、能耗累计 —— 客户演示"数据在眼前变化"
// (PLAN 第 7 节三大卖点之"OEE / KPI 实时跳动")。
// 视觉:与左下玻璃流转看板/右下时钟控制条同风(深色半透明 + 蓝灰描边 + 橙强调),
//       数值用等宽字体,主值 20px / 副值 11px,四卡各配主题色;
//       样式走 T-054 统一主题变量(var(--scada-*),唯一数据源 config/ui-theme.js)。
// ⑦-1(2026-11-13 21:20 轮):L1 四卡新增 sparkline + 目标偏差。规格与目标值全部来自
//   src/config/kpi-trend.js 零 THREE/DOM 事实源;本文件只消费纯函数返回值,不硬编码规格数字。
import { KPI_TREND_KEYS, kpiTrendCardAttrs, kpiTrendMarkup, kpiTrendSpecSnapshot } from '../config/kpi-trend.js';
// ⑦ 后续观察项(2026-11-16 09:50 轮):偏差文本可读性治理的展示层事实源。
//   与 kpi-trend.js 的取值/口径层互不 import、不别名化;本文件只消费纯函数返回值。
import { kpiDeviationViewAttrs, kpiDeviationTrendCss } from '../config/kpi-deviation-view.js';

export function createKpiPanel() {
  const root = document.createElement('div');
  root.id = 'kpipanel';
  root.style.cssText =
    'position:fixed;right:12px;top:12px;z-index:2;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 10px 8px;color:var(--scada-text);font:11px var(--scada-font);' +
    'letter-spacing:.4px;min-width:260px;max-width:min(620px,48vw);max-height:calc(100vh - 24px);overflow:hidden;';
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
    '<span style="width:7px;height:7px;border-radius:50%;background:var(--scada-green);box-shadow:0 0 6px var(--scada-green);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;"></span>' +
    '<span style="color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;">实时生产 KPI</span>' +
    '<span style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;">数据驾驶舱</span>' +
    '<span id="kpidate" style="margin-left:auto;color:var(--scada-text-dim);font:10px/1.6 var(--scada-mono);' +
    'letter-spacing:1px;"></span>' +
    '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
    '<div class="kpi-card" data-k="out" style="--ac:var(--scada-orange);">' +
    '<div class="kpi-title">产量</div><div class="kpi-main"><b>0</b><span>件</span></div>' +
    '<div class="kpi-sub">-- 件/h · 折 -- 片/h</div></div>' +
    '<div class="kpi-card" data-k="q" style="--ac:var(--scada-green);">' +
    '<div class="kpi-title">良率</div><div class="kpi-main"><b>--</b><span>%</span></div>' +
    '<div class="kpi-sub">合格 --/--</div></div>' +
    '<div class="kpi-card" data-k="e" style="--ac:var(--scada-cyan);">' +
    '<div class="kpi-title">能耗</div><div class="kpi-main"><b>--</b><span>kW</span></div>' +
    '<div class="kpi-sub">累计 -- kWh</div></div>' +
    '<div class="kpi-card" data-k="o" style="--ac:var(--scada-purple);">' +
    '<div class="kpi-title">OEE</div><div class="kpi-main"><b>--</b><span>%</span></div>' +
    '<div class="kpi-sub">A -- · P -- · Q --</div></div>' +
    '</div>' +
    // T-117 第二行过程型指标(真实 MES 产线看板标配"工序实时在制品 / 装载率 /
    // 缓存占用"):在制品 WIP / 钢化装载率 / 缓存占用率 —— 观众一眼看到
    // "厂里现在有多少片在生产、炉子装得多满、理片笼还剩多少槽"
    '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">' +
    '<div class="kpi-card" data-k="wip" style="--ac:var(--scada-cyan);">' +
    '<div class="kpi-title">在制品 WIP</div><div class="kpi-main"><b>0</b><span>件</span></div>' +
    '<div class="kpi-sub">全厂工序流转在制</div></div>' +
    '<div class="kpi-card" data-k="load" style="--ac:var(--scada-orange);">' +
    '<div class="kpi-title">钢化装载率</div><div class="kpi-main"><b>--</b><span>%</span></div>' +
    '<div class="kpi-sub">炉内 --/-- 片</div></div>' +
    '<div class="kpi-card" data-k="buf" style="--ac:var(--scada-green);">' +
    '<div class="kpi-title">缓存占用率</div><div class="kpi-main"><b>--</b><span>%</span></div>' +
    '<div class="kpi-sub">理片笼/汇流 --/-- 槽</div></div>' +
    '</div>';
  document.body.appendChild(root);

  // ⑦-1 迷你趋势台账 + 趋势行:覆盖面仅 §3.1 L1 四卡(产量/良率/能耗/OEE),
  //   T-117 第二行三张过程型卡属另一语义层,按 §16.5 边界不纳入、不硬对照。
  // 历史序列留在渲染层闭包、由事实源的纯函数做环形缓冲,零 THREE/DOM 可 node 直测。
  const trendHistory = Object.fromEntries(KPI_TREND_KEYS.map((k) => [k, []]));
  for (const k of KPI_TREND_KEYS) {
    const card = root.querySelector(`[data-k="${k}"]`);
    if (card) card.insertAdjacentHTML('beforeend', kpiTrendMarkup());
  }

  // 卡片样式(主值用强调色 + 轻微发光,副值灰蓝)
  const cs = document.createElement('style');
  cs.textContent =
    '#kpipanel .kpi-card{flex:1;background:var(--scada-bg-card);border:1px solid var(--scada-line-soft);' +
    'border-radius:5px;padding:6px 10px 7px;text-align:left;}' +
    '#kpipanel .kpi-title{color:var(--scada-text-dim);font-size:10px;letter-spacing:2px;margin-bottom:2px;}' +
    '#kpipanel .kpi-main{color:var(--ac);font-size:21px;line-height:1.25;font-weight:700;' +
    'font-family:var(--scada-mono);text-shadow:0 0 8px color-mix(in srgb,var(--ac) 45%,transparent);}' +
    '#kpipanel .kpi-main span{font-size:11px;color:var(--scada-text-dim);font-weight:400;margin-left:2px;' +
    'font-family:var(--scada-font);}' +
    '#kpipanel .kpi-sub{color:var(--scada-text-dim2);font-size:11px;line-height:1.5;margin-top:1px;}' +
    '@media(max-width:900px){#kpipanel .kpi-card{min-width:80px;padding:3px 6px 4px;}#kpipanel .kpi-main{font-size:16px;}#kpipanel .kpi-title{font-size:9px;}}' +
    '@media(max-width:640px){#kpipanel{right:6px;top:6px;padding:4px 8px 6px;}#kpipanel .kpi-card{min-width:70px;padding:2px 4px 3px;}#kpipanel .kpi-main{font-size:14px;}#kpipanel .kpi-title{font-size:8px;}#kpipanel .kpi-sub{font-size:9px;}}' +
    // ⑦-1 sparkline + 目标偏差行(高 15px;折线取卡片既有强调色 var(--ac),偏差色取 UI 主题令牌)
    '#kpipanel .kpi-trend{display:flex;align-items:center;gap:4px;margin-top:2px;height:15px;}' +
    '#kpipanel .kpi-spark{flex:0 0 52px;width:52px;height:14px;opacity:.85;overflow:visible;}' +
    '#kpipanel .kpi-spark polyline{fill:none;stroke:var(--ac);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke;}' +
    '#kpipanel .kpi-dev{font:9px/1.3 var(--scada-mono);color:var(--scada-text-dim2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#kpipanel .kpi-dev[data-tone="warn"]{color:var(--scada-orange);}' +
    '#kpipanel .kpi-dev[data-tone="good"]{color:var(--scada-green);}' +
    '#kpipanel .kpi-dev[data-tone="info"]{color:var(--scada-cyan);}' +
    // ⑦ 后续观察项(2026-11-16 09:50 轮):偏差文本不再被 ellipsis 截断。
    //   既有三条声明逐字保留,覆盖规则由事实源派生,规格数字不在渲染层硬编码。
    kpiDeviationTrendCss();
  document.head.appendChild(cs);

  // 刷新(snapshot 来自 KpiSim.snapshot()):
  //   产量 = **件数**(成品单元,A2 第 3 轮)+ 件/h(副值折片/h);良率 = 百分比 +
  //   合格/产出(片口径,工序检);能耗 = 当前 kW + 累计 kWh;
  //   OEE = 百分比 + A/P/Q 三要素(演示讲解"OEE 构成"的抓手)
  //   T-117 第二行:在制品 WIP = 全厂在制;钢化装载率 = 炉内在制/满炉容量;
  //   缓存占用率 = 理片笼/汇流占用槽数/总槽数(过程型指标,MES 看板标配)
  // M2 F-4 收口(2026-11-14):构造期占位刷新传 { sample: false },只写主值/副值,
  //   不把有限占位值(0 / 100 / 88)当作合法样本写进趋势窗口 —— 否则启动首帧会
  //   产生产量/OEE 两张琥珀误告警,且占位污染 24 点窗口需 ≈6 s 才滚出。
  function refresh(snap, opts) {
    if (!snap) return;
    const sampleTrend = !(opts && opts.sample === false);
    const q = root.querySelector('[data-k="q"]');
    const e = root.querySelector('[data-k="e"]');
    const o = root.querySelector('[data-k="o"]');
    // A2 第 3 轮件/片双口径:产量主值 = **件**(成品单元,中空 2 片 = 1 件),
    // 副值同时给件/h 与折合片/h;良率仍为**片**口径(工序逐片检,与件口径分母不同,
    // 故文案显式标注"片(工序)"避免误读)。
    const outUnits = Number.isFinite(snap.outUnits) ? snap.outUnits : snap.good;
    const rateUnits = Number.isFinite(snap.rateUnits) ? snap.rateUnits : snap.rate;
    root.querySelector('[data-k="out"] .kpi-main b').textContent = String(outUnits);
    root.querySelector('[data-k="out"] .kpi-sub').textContent =
      `${rateUnits} 件/h · 折 ${snap.rate} 片/h`;
    q.querySelector('.kpi-main b').textContent = (snap.quality * 100).toFixed(1);
    q.querySelector('.kpi-sub').textContent = `合格 ${snap.good}/${snap.output} 片(工序)`;
    e.querySelector('.kpi-main b').textContent = snap.powerKw.toFixed(0);
    e.querySelector('.kpi-sub').textContent = `累计 ${snap.energyKwh.toFixed(1)} kWh`;
    o.querySelector('.kpi-main b').textContent = (snap.oee * 100).toFixed(1);
    o.querySelector('.kpi-sub').textContent =
      `A ${(snap.avail * 100).toFixed(0)} · P ${(snap.perf * 100).toFixed(0)} · Q ${(snap.quality * 100).toFixed(0)}`;
    // T-117 第二行三卡
    // A2 第 3 轮:WIP 主值 = **投料单位数**(件口径),副值给在制片数 —— 中空 12 片
    // 实为 6 个投料单位,只显示片数会让观感"虚高"
    const wipUnits = Number.isFinite(snap.wipUnits) ? snap.wipUnits : (snap.wip || 0);
    root.querySelector('[data-k="wip"] .kpi-main b').textContent = String(wipUnits);
    root.querySelector('[data-k="wip"] .kpi-sub').textContent =
      `投料单位 · 在制 ${snap.wip || 0} 片`;
    root.querySelector('[data-k="load"] .kpi-main b').textContent = ((snap.loadRate || 0) * 100).toFixed(0);
    root.querySelector('[data-k="load"] .kpi-sub').textContent =
      `炉内 ${snap.loadOcc ?? '--'}/${snap.loadCap ?? '--'} 片`;
    root.querySelector('[data-k="buf"] .kpi-main b').textContent = ((snap.bufferRate || 0) * 100).toFixed(0);
    root.querySelector('[data-k="buf"] .kpi-sub').textContent =
      `理片笼/汇流 ${snap.bufferOcc ?? '--'}/${snap.bufferCap ?? '--'} 槽`;
    // ⑦-1 L1 四卡:迷你趋势折线 + 当前/目标/偏差三元组。派生值全部来自零 DOM 纯函数
    //   kpiTrendCardAttrs(),本段只做 DOM 写入(不重复计算、不硬编码规格或目标值)。
    for (const k of KPI_TREND_KEYS) {
      const card = root.querySelector(`[data-k="${k}"]`);
      if (!card || !sampleTrend) continue;
      const a = kpiTrendCardAttrs(k, snap, trendHistory[k]);
      trendHistory[k] = a.nextHistory;
      const line = card.querySelector('.kpi-spark polyline');
      if (line) line.setAttribute('points', a.points);
      const dev = card.querySelector('.kpi-dev');
      if (dev) {
        // ⑦ 后续观察项:紧凑文案由展示层事实源派生(语义关键词与带符号数值不减),
        //   完整「当前 / 目标 / 偏差」三元组写进 title 供悬停取证,card.title 不变。
        const v = kpiDeviationViewAttrs(a);
        dev.textContent = v.compactText;
        dev.title = v.fullText;
        dev.dataset.view = v.view;
        dev.dataset.tone = a.tone;
      }
      card.dataset.target = String(a.target);
      card.dataset.status = a.status;
      card.dataset.trendSamples = String(a.sampleCount);
      card.title = a.title;
    }
  }

  // ⑦-1 调试钩子数据源(window.__KPITREND__ 由 main.js 挂载):规格 / 键序 / 各卡样本数与末值,
  //   供真机探针判断「运行时真的在采集历史」而非只有静态 DOM。
  function trendStats() {
    return {
      spec: kpiTrendSpecSnapshot(),
      counts: Object.fromEntries(KPI_TREND_KEYS.map((k) => [k, trendHistory[k].length])),
      last: Object.fromEntries(KPI_TREND_KEYS.map((k) => [k, trendHistory[k].length ? trendHistory[k][trendHistory[k].length - 1] : null])),
    };
  }

  // 初始刷新(占位符 → 真实数值):M2 F-4 收口 —— 占位不是实测数据,禁止入趋势窗口。
  //   趋势行保持 kpiTrendMarkup() 的中性初始态(目标 -- · 偏 -- / data-tone=info),
  //   首次真实快照由主循环 0.25s 节流写入,故启动期不再出现琥珀误告警。
  refresh({
    good: 0, rate: 0, quality: 1, output: 0, powerKw: 88, energyKwh: 0, oee: 0, avail: 0.95, perf: 0.88,
    wip: 0, loadRate: 0, loadOcc: 0, loadCap: 16, bufferRate: 0, bufferOcc: 0, bufferCap: 34,
    outUnits: 0, rateUnits: 0, wipUnits: 0, // A2 第 3 轮件口径占位
  }, { sample: false });

  // T-092 易用性改进(GB/T 25000.51 可理解性):SCADA 驾驶舱"当前日期时间"显示
  //   —— 实时监控界面须有时刻参照,观众才能判断"数据是现在的还是历史的";
  //   真实 SCADA/驾驶舱看板标配日期时间(工业组态如 WinCC/InTouch 顶栏恒有);
  //   真实时钟每秒刷新,不随仿真暂停冻结(演示"现在时刻"参照与 KPI 同屏)
  const dateEl = root.querySelector('#kpidate');
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtNow = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ` +
      `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  };
  dateEl.textContent = fmtNow();
  const nowTimer = setInterval(() => { dateEl.textContent = fmtNow(); }, 1000);

  return { root, refresh, trendStats };
}
