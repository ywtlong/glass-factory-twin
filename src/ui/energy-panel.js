// 能耗分析面板(T-052,M5 数据驾驶舱第七任务):右侧 KPI/订单看板正下方,canvas 自绘
// 布局:标题行(⚡ 能耗分析 · ENERGY ANALYSIS + 累计总耗电)/ 仪表行(电/气/水 3 卡,
//       每卡 = 色点 + 名称 + 当前值大数字 + 单位 + 累计小字)/ canvas 曲线区
//       (三通道归一化 0~100% 同框:电蓝 / 气橙 / 水青,各按满量程 range 归一,
//        左侧 0/50/100% 刻度,曲线随采样滚动,最新在右)。
// 绘制:纯 Canvas 2D 自绘(零图表库依赖)—— 归一化后三曲线可直接对比趋势
//       ("电功率跟随产线负荷、燃气随钢化炉、工艺水随磨边/清洗"的联动一眼可读);
//       曲线末端圆点白描边突出当前值。
// 刷新:refresh(snapshot) 由主循环 0.25s 节流调用(与 KPI/订单看板同节奏);
// 视觉:与右上 KPI / 订单看板同风(深色半透明 + 蓝灰描边 + 橙/红强调);样式走 T-054
//       统一主题变量(DOM 用 var(--scada-*);canvas 绘制用 UI_THEME 令牌 —— Canvas 2D 不支持 CSS 变量)。
import { UI_THEME, RAIL_READABILITY } from '../config/ui-theme.js';
import { attachCanvasFit } from './canvas-fit.js';
export function createEnergyPanel() {
  // 2026-11-25 溢出治理:W 由「画布固定 CSS 宽度」改为「**设计宽**(仅作上限)」——
  //   原实现 576px 画布塞进 258px 内容区,横向溢出 318px(比温度曲线更严重)。
  const W = 576; // 设计宽(px,上限);实际宽度见 cssRef.w
  const H = 88; // 画布 CSS 高度(px)
  const DPR = 2; // 高清渲染(内部分辨率 = CSS × 2)
  const root = document.createElement('div');
  root.id = 'energypanel';
  root.style.cssText =
    'position:fixed;right:12px;top:380px;z-index:2;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 12px 8px;color:var(--scada-text);font:11px var(--scada-font);' + /* 右 10→12:同温度面板,留呼吸位 */
    'letter-spacing:.4px;min-width:240px;max-width:min(620px,48vw);max-height:calc(100vh - 400px);overflow:hidden;';
  root.innerHTML =
    // 2026-11-25 溢出治理②:窄栏内标题行原会挤压折行,改 nowrap + 标题弹性省略,
    //   副标题(ENERGY ANALYSIS)与总耗电 flex:none 保持完整可读。
    '<div class="en-head">' +
    '<span style="width:7px;height:7px;border-radius:50%;flex:none;background:var(--scada-cyan);box-shadow:0 0 6px var(--scada-cyan);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;"></span>' +
    '<span class="en-title">⚡ 能耗分析</span>' +
    '<span class="en-sub">ENERGY ANALYSIS</span>' +
    '<span id="entotal" class="en-total">总耗电 -- kWh</span>' +
    '</div>' +
    '<div id="enmeters" style="display:flex;gap:8px;margin-bottom:6px;"></div>' +
    // A4 第 7 轮:单位电耗行(真实口径 + 行业区间 + 折算基准标注)
    '<div id="enintensity" style="color:var(--scada-text-faint);font:10px/1.4 var(--scada-mono);' +
    'letter-spacing:.5px;margin-bottom:5px;">单位电耗 -- kWh/㎡</div>' +
    // 宽度 100%:由容器决定,杜绝固定像素溢出;高度保持设计值
    '<canvas id="encanvas" width="0" height="0" style="width:100%;max-width:100%;height:' + H + 'px;' +
    'display:block;border-radius:4px;background:var(--scada-bg-plot);"></canvas>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#energypanel{box-sizing:border-box;}' +
    '#energypanel .en-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:nowrap;min-width:0;}' +
    '#energypanel .en-title{flex:0 1 auto;min-width:0;color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;' +
    'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#energypanel.en-narrow .en-sub{display:none;}' +
    '#energypanel .en-sub{flex:none;color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;' +
    'white-space:nowrap;}' +
    '#energypanel .en-total{flex:none;margin-left:auto;color:var(--scada-text-dim);font-size:10px;white-space:nowrap;padding-right:1px;}' +
    '#energypanel .en-meter{flex:1;background:var(--scada-bg-card);border:1px solid var(--scada-line-soft);' +
    'border-radius:5px;padding:4px 8px 5px;min-width:0;}' +
    '#energypanel .en-mh{display:flex;align-items:center;gap:5px;margin-bottom:2px;}' +
    '#energypanel .en-mh i{width:6px;height:6px;border-radius:50%;flex:none;}' +
    '#energypanel .en-mn{color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;}' +
    '#energypanel .en-mv{font:600 17px/1.2 var(--scada-mono);letter-spacing:.5px;}' +
    '#energypanel .en-mu{font-size:9px;color:var(--scada-text-faint);margin-left:2px;white-space:nowrap;}' +
    // 数值 + 单位同行放不下时允许折行(原 63px 窄卡内 m³/h 越界 3px)
    '#energypanel .en-mline{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 2px;min-width:0;}' +
    '#energypanel .en-mt{font:10px/1.4 var(--scada-mono);color:var(--scada-text-faint);letter-spacing:.5px;}' +
    '@media(max-width:900px){#energypanel .en-meter{padding:3px 5px 4px;}#energypanel .en-mv{font-size:14px;}}' +
    '@media(max-width:640px){#energypanel{right:6px;top:370px;padding:4px 8px 6px;}#energypanel .en-mv{font-size:12px;}#energypanel .en-mn{font-size:9px;}}';
  document.head.appendChild(cs);

  // 仪表卡骨架(3 卡:电/气/水;当前值/累计由 refresh 更新)
  const metersHost = root.querySelector('#enmeters');
  const METER_DEF = [
    { key: 'electric', name: '电', color: '#4da3ff', unit: 'kW', totalUnit: 'kWh' },
    { key: 'gas', name: '气', color: '#ff9a4a', unit: 'm³/h', totalUnit: 'm³' },
    { key: 'water', name: '水', color: '#3fd6c3', unit: 'm³/h', totalUnit: 'm³' },
  ];
  const meters = METER_DEF.map((m) => {
    const el = document.createElement('div');
    el.className = 'en-meter';
    el.innerHTML =
      '<div class="en-mh"><i style="background:#888;box-shadow:0 0 4px #888;"></i>' +
      `<span class="en-mn">${m.name}</span></div>` +
      `<div class="en-mline"><b class="en-mv" style="color:#888;">--</b><span class="en-mu">${m.unit}</span></div>` +
      `<div class="en-mt">累计 <b style="color:var(--scada-text-dim);">--</b> ${m.totalUnit}</div>`;
    metersHost.appendChild(el);
    return { key: m.key, el };
  });

  // canvas 上下文(内部分辨率 = 实际 CSS 宽 × DPR,绘制一律用 CSS 坐标)
  // 2026-11-25:宽度响应式,由 canvas-fit 统一维护背衬分辨率与变换矩阵。
  const canvas = root.querySelector('#encanvas');
  const ctx = canvas.getContext('2d');
  const cssRef = { w: W };
  let lastSnap = null;
  attachCanvasFit(canvas, {
    designWidth: W, designHeight: H, dpr: DPR,
    onResize: (m) => {
      cssRef.w = m.cssWidth;
      root.classList.toggle('en-narrow', m.cssWidth < 380); // 窄容器隐藏英文副标题
      if (lastSnap) draw(lastSnap);
    },
  });

  // 曲线区绘制(三通道归一化 0~100% 同框 + 网格 + 末端点)
  function draw(snap) {
    const CW = cssRef.w; // 实际绘制宽(≤ W)
    const padL = 26; // 左侧百分比刻度标签区
    const padR = 6;
    const padT = 6;
    const padB = 16; // 底部时间轴说明区(2026-11-25:13 → 16)
    const pw = CW - padL - padR;
    const ph = H - padT - padB;
    const xOf = (i, n) => padL + (n <= 1 ? 0 : (i / (n - 1)) * pw);
    const yOf = (v, max) => padT + (1 - Math.min(1, Math.max(0, v / max))) * ph; // 归一化 0~100%
    const n = snap.timeAxis.length;

    ctx.clearRect(0, 0, CW, H);
    // ① 网格:横 3 条百分比线(0/50/100%)+ 纵 6 条时间线
    // 可读性(2026-11-09):刻度字号/弱文字由栏可读性层同源提供(Canvas 2D 读不到 CSS 变量)
    ctx.font = `${RAIL_READABILITY.fsCanvas} Consolas,Menlo,monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= 2; k++) {
      const pct = k * 50;
      const y = padT + (1 - pct / 100) * ph;
      ctx.strokeStyle = UI_THEME.lineGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(CW - padR, y);
      ctx.stroke();
      ctx.fillStyle = RAIL_READABILITY.textFaint;
      ctx.fillText(`${pct}%`, padL - 4, y);
    }
    ctx.strokeStyle = UI_THEME.lineGrid2;
    for (let k = 0; k <= 5; k++) {
      const x = padL + (pw / 5) * k;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, H - padB);
      ctx.stroke();
    }
    // 底部时间轴说明(最新在右;窗口时长 = window × interval 秒)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = RAIL_READABILITY.textFaint;
    ctx.fillText(`最近 ${Math.round(snap.window * snap.interval)}s · 时间 →`, padL, H - 3);

    // ② 三通道实时曲线 + 末端圆点(白描边突出当前值;归一化后同框对比趋势)
    snap.series.forEach((s) => {
      if (!s.history.length) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      s.history.forEach((v, i) => {
        const x = xOf(i, n);
        const y = yOf(v, s.max);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      const lx = xOf(n - 1, n);
      // 夹在绘图区内:避免圆点压住时间轴说明
      const ly = Math.min(H - padB - 3, Math.max(padT + 3, yOf(s.history[n - 1], s.max)));
      ctx.beginPath();
      ctx.arc(lx, ly, 3, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  // 刷新(snap 来自 EnergySim.snapshot()):
  //   仪表卡当前值 + 累计 + 色点;标题累计总耗电;canvas 曲线重绘
  function refresh(snap) {
    if (!snap) return;
    snap.series.forEach((s, i) => {
      const m = meters[i];
      if (!m) return;
      m.el.querySelector('i').style.background = s.color;
      m.el.querySelector('i').style.boxShadow = `0 0 4px ${s.color}`;
      const v = m.el.querySelector('.en-mv');
      v.textContent = s.cur.toFixed(s.key === 'electric' ? 0 : 1); // 电整数 kW / 气水一位小数
      v.style.color = s.color;
      m.el.querySelector('.en-mt b').textContent =
        s.totalUnit === 'kWh' ? s.total.toFixed(1) : s.total.toFixed(2); // 电 kWh 一位 / 气水 m³ 两位
      m.el.title = `${s.name}:当前 ${s.cur.toFixed(2)} ${s.unit} · 累计 ${s.total.toFixed(2)} ${s.totalUnit} · 满量程 ${s.max}`;
    });
    root.querySelector('#entotal').textContent = `总耗电 ${snap.electric.kwh.toFixed(1)} kWh`;
    // A4 第 7 轮:单位电耗(kWh/㎡)—— 行业核心能效指标。
    //   显示**真实口径**(演示节奏压缩 ~18× 已折算还原),并显式标注基准与行业区间,
    //   避免观众把演示口径的 0.2 kWh/㎡ 当成真实能效(该值比行业低一个数量级)。
    const it = snap.intensity;
    const enInt = root.querySelector('#enintensity');
    if (it && enInt) {
      const [lo, hi] = it.industry;
      if (it.m2 > 0) {
        const inRange = it.kwhPerM2 >= lo && it.kwhPerM2 <= hi;
        enInt.textContent =
          `单位电耗 ${it.kwhPerM2.toFixed(2)} kWh/㎡` +
          ` · 行业 ${lo}~${hi}${inRange ? ' ✓' : ''}` +
          ` · 演示 1:${it.scale} 折算`;
        enInt.style.color = inRange ? 'var(--scada-cyan)' : 'var(--scada-warn, #ffb84a)';
      } else {
        enInt.textContent = '单位电耗 -- kWh/㎡(待首件完工)';
        enInt.style.color = 'var(--scada-text-faint)';
      }
    }
    lastSnap = snap; // resize 后立即重绘
    draw(snap);
  }

  return { root, refresh, canvasFit: () => canvas };
}
