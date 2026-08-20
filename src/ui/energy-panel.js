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
import { UI_THEME } from '../config/ui-theme.js';
export function createEnergyPanel() {
  const W = 576; // 画布 CSS 宽度(px)
  const H = 88; // 画布 CSS 高度(px)
  const DPR = 2; // 高清渲染(内部分辨率 = CSS × 2)
  const root = document.createElement('div');
  root.id = 'energypanel';
  root.style.cssText =
    'position:fixed;right:12px;top:380px;z-index:2;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 10px 8px;color:var(--scada-text);font:11px var(--scada-font);' +
    'letter-spacing:.4px;min-width:240px;max-width:min(620px,48vw);max-height:calc(100vh - 400px);overflow:hidden;';
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
    '<span style="width:7px;height:7px;border-radius:50%;background:var(--scada-cyan);box-shadow:0 0 6px var(--scada-cyan);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;"></span>' +
    '<span style="color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;">⚡ 能耗分析</span>' +
    '<span style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;">ENERGY ANALYSIS</span>' +
    '<span id="entotal" style="margin-left:auto;color:var(--scada-text-dim);font-size:10px;">总耗电 -- kWh</span>' +
    '</div>' +
    '<div id="enmeters" style="display:flex;gap:8px;margin-bottom:6px;"></div>' +
    '<canvas id="encanvas" width="0" height="0" style="width:' + W + 'px;height:' + H + 'px;' +
    'display:block;border-radius:4px;background:var(--scada-bg-plot);"></canvas>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#energypanel .en-meter{flex:1;background:var(--scada-bg-card);border:1px solid var(--scada-line-soft);' +
    'border-radius:5px;padding:4px 8px 5px;min-width:0;}' +
    '#energypanel .en-mh{display:flex;align-items:center;gap:5px;margin-bottom:2px;}' +
    '#energypanel .en-mh i{width:6px;height:6px;border-radius:50%;flex:none;}' +
    '#energypanel .en-mn{color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;}' +
    '#energypanel .en-mv{font:600 17px/1.2 var(--scada-mono);letter-spacing:.5px;}' +
    '#energypanel .en-mu{font-size:9px;color:var(--scada-text-faint);margin-left:2px;}' +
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
      `<div><b class="en-mv" style="color:#888;">--</b><span class="en-mu">${m.unit}</span></div>` +
      `<div class="en-mt">累计 <b style="color:var(--scada-text-dim);">--</b> ${m.totalUnit}</div>`;
    metersHost.appendChild(el);
    return { key: m.key, el };
  });

  // canvas 上下文(内部分辨率 = CSS × DPR,绘制一律用 CSS 坐标)
  const canvas = root.querySelector('#encanvas');
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  // 曲线区绘制(三通道归一化 0~100% 同框 + 网格 + 末端点)
  function draw(snap) {
    const padL = 26; // 左侧百分比刻度标签区
    const padR = 6;
    const padT = 6;
    const padB = 13; // 底部时间轴说明区
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const xOf = (i, n) => padL + (n <= 1 ? 0 : (i / (n - 1)) * pw);
    const yOf = (v, max) => padT + (1 - Math.min(1, Math.max(0, v / max))) * ph; // 归一化 0~100%
    const n = snap.timeAxis.length;

    ctx.clearRect(0, 0, W, H);
    // ① 网格:横 3 条百分比线(0/50/100%)+ 纵 6 条时间线
    ctx.font = '9px Consolas,Menlo,monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= 2; k++) {
      const pct = k * 50;
      const y = padT + (1 - pct / 100) * ph;
      ctx.strokeStyle = UI_THEME.lineGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillStyle = UI_THEME.textFaint;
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
    ctx.fillStyle = UI_THEME.textFaint;
    ctx.fillText(`最近 ${Math.round(snap.window * snap.interval)}s · 时间 →`, padL, H - 2);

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
      const ly = yOf(s.history[n - 1], s.max);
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
    draw(snap);
  }

  return { root, refresh };
}
