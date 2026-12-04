// 钢化炉温度曲线面板(T-048,M5 数据驾驶舱第三任务):左中工业深色面板,canvas 自绘
// 布局:标题行("钢化炉温度曲线 · 加热工艺"+ 炉内负荷%)/
//       图例行(4 区 chip:色点 + 区名 + 当前值 + /设定值℃,2×2 换行)/
//       canvas 曲线区(温度网格 + 4 条设定虚线 + 4 条实时曲线 + 末端圆点)
// 绘制:纯 Canvas 2D 自绘(零图表库依赖)——横轴时间(最新在右)、纵轴温度(℃,
//       整数刻度 540..780),4 区曲线按 SIM.tempCurve.colors 分色;设定温度水平
//       虚线(同色半透明),"实线绕虚线波动"直观呈现"温度在设定附近调节";
//       曲线末端圆点白描边突出,"当前炉温"在图例行实时跳动。
// 刷新:refresh(snapshot) 由主循环 0.25s 节流调用(与 KPI/产线看板同节奏);
// 视觉:与左上产线看板 / 右上 KPI / 左下玻璃看板 / 右下时钟条同风
//       (深色半透明 + 蓝灰描边 + 橙/红强调);样式走 T-054 统一主题变量
//       (DOM 用 var(--scada-*);canvas 绘制用 UI_THEME 令牌 —— Canvas 2D 不支持 CSS 变量)。
import { UI_THEME, RAIL_READABILITY } from '../config/ui-theme.js';
import { attachCanvasFit } from './canvas-fit.js';
export function createTempPanel() {
  // 2026-11-25 溢出治理:W 由「画布固定 CSS 宽度」改为「**设计宽**(仅作上限)」——
  //   实际渲染宽 = min(W, 面板内容宽),由 canvas-fit 适配器跟随容器重算。
  //   原实现在 310px 边缘栏里溢出 162px(用户截图:图表画到面板外、X 轴说明压边)。
  const W = 420; // 设计宽(px,上限);实际宽度见 cssRef.w
  const H = 164; // 画布 CSS 高度(px)
  const DPR = 2; // 高清渲染(内部分辨率 = CSS × 2)
  const root = document.createElement('div');
  root.id = 'temppanel';
  root.style.cssText =
    'position:fixed;left:12px;top:150px;z-index:2;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 12px 8px;color:var(--scada-text);font:11px var(--scada-font);' + /* 右 10→12:数据项贴边 1px 会被边框压住 */
    'letter-spacing:.4px;min-width:240px;max-width:min(520px,48vw);';
  root.innerHTML =
    // 2026-11-25 溢出治理②:窄栏(258px)内标题行原会折成两行(「钢化炉温度曲/线」),
    //   改为 nowrap + 标题弹性省略,副标题与负荷 flex:none 保持完整。
    '<div class="tp-head">' +
    '<span style="width:7px;height:7px;border-radius:50%;flex:none;background:var(--scada-orange-soft);box-shadow:0 0 6px var(--scada-orange-soft);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;"></span>' +
    '<span class="tp-title">钢化炉温度曲线</span>' +
    '<span class="tp-sub">加热工艺</span>' +
    '<span id="tpload" class="tp-load">炉内负荷 --%</span>' +
    '</div>' +
    '<div id="tpzones" style="display:flex;flex-wrap:wrap;gap:4px 6px;margin-bottom:4px;font-size:10px;"></div>' +
    // 宽度 100%:由容器(panel-body)决定,杜绝固定像素溢出;高度保持设计值
    '<canvas id="tpcanvas" width="0" height="0" style="width:100%;max-width:100%;height:' + H + 'px;' +
    'display:block;border-radius:4px;background:var(--scada-bg-plot);"></canvas>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#temppanel{overflow:hidden;box-sizing:border-box;}' +
    '#temppanel .tp-head{display:flex;align-items:center;gap:6px;margin-bottom:4px;flex-wrap:nowrap;min-width:0;}' +
    '#temppanel .tp-title{flex:1 1 auto;min-width:0;color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;' +
    'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    // 副标题是可牺牲项(装饰性说明):数据项(tp-load)保持 flex:none 不被压缩,
    // 极限文案下先省略副标题,防「炉内负荷 100%」这类最长值把行撑破。
    '#temppanel.tp-narrow .tp-sub{display:none;}' +
    '#temppanel .tp-sub{flex:none;color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;' +
    'white-space:nowrap;}' +
    '#temppanel .tp-load{flex:none;margin-left:auto;color:var(--scada-text-dim);font-size:10px;white-space:nowrap;padding-right:1px;}' +
    '#temppanel .tp-chip{display:flex;align-items:center;gap:3px;background:var(--scada-bg-card);' +
    'border:1px solid var(--scada-line-soft);border-radius:4px;padding:2px 6px;font-size:10px;}' +
    '#temppanel .tp-chip i{width:6px;height:6px;border-radius:50%;flex:none;}' +
    '#temppanel .tp-chip b{font-family:var(--scada-mono);font-weight:600;}' +
    '#temppanel .tp-chip span{color:var(--scada-text-faint);}' +
    '@media(max-width:900px){#temppanel .tp-chip{padding:1px 4px;font-size:9px;}}' +
    '@media(max-width:640px){#temppanel{left:6px;top:140px;padding:4px 8px 6px;}}';
  document.head.appendChild(cs);

  // 4 区图例 chip(静态骨架;当前值由 refresh 更新,设定值初始即固定)
  const zonesHost = root.querySelector('#tpzones');
  const chips = ['预热区', '高温区', '均热区', '保温区'].map((name) => {
    const c = document.createElement('div');
    c.className = 'tp-chip';
    c.innerHTML =
      '<i style="background:#888;box-shadow:0 0 4px #888;"></i>' +
      `<b style="color:var(--scada-text-soft);">${name}</b>` +
      '<b class="tp-val" style="color:#888;">---</b><span class="tp-set">/--℃</span>';
    zonesHost.appendChild(c);
    return c;
  });

  // canvas 上下文(内部分辨率 = 实际 CSS 宽 × DPR,绘制一律用 CSS 坐标)
  // 2026-11-25:宽度改为响应式 —— 背衬分辨率与变换矩阵由 canvas-fit 统一维护,
  //   容器(边缘栏 / 窄窗口 / 侧栏展开)变化时自动重设并触发重绘。
  const canvas = root.querySelector('#tpcanvas');
  const ctx = canvas.getContext('2d');
  const cssRef = { w: W }; // 当前实际 CSS 宽(绘制坐标基准)
  let lastSnap = null; // 缓存最后一帧,供 resize 后立即重绘(避免出现空白图)
  attachCanvasFit(canvas, {
    designWidth: W, designHeight: H, dpr: DPR,
    // 窄容器(栏内)时隐藏装饰性副标题「加热工艺」,把宽度让给标题与负荷数据 ——
    //   否则 258px 下三项互相挤压,连「炉内负荷 100%」都会被省略号截断。
    onResize: (m) => {
      cssRef.w = m.cssWidth;
      root.classList.toggle('tp-narrow', m.cssWidth < 380);
      if (lastSnap) draw(lastSnap);
    },
  });

  // 曲线区绘制(网格 + 设定虚线 + 实时曲线 + 末端点)
  function draw(snap) {
    const CW = cssRef.w; // 实际绘制宽(≤ W),不再用固定设计宽
    const r = snap.range;
    const padL = 30; // 左侧温度刻度标签区
    const padR = 6;
    const padT = 6;
    const padB = 17; // 底部时间轴说明区(2026-11-25:14 → 17,与曲线/末端圆点分离)
    const pw = CW - padL - padR;
    const ph = H - padT - padB;
    const xOf = (i, n) => padL + (n <= 1 ? 0 : (i / (n - 1)) * pw);
    const yOf = (v) => padT + (1 - (v - r.min) / (r.max - r.min)) * ph;
    const n = snap.timeAxis.length;

    ctx.clearRect(0, 0, CW, H);
    // ① 网格:横 5 条温度线(540/600/660/720/780 整数刻度)+ 纵 6 条时间线
    // 可读性(2026-11-09):刻度字号/弱文字由栏可读性层同源提供(Canvas 2D 读不到 CSS 变量)
    ctx.font = `${RAIL_READABILITY.fsCanvas} Consolas,Menlo,monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) {
      const v = r.min + ((r.max - r.min) / 4) * k;
      const y = yOf(v);
      ctx.strokeStyle = UI_THEME.lineGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(CW - padR, y);
      ctx.stroke();
      ctx.fillStyle = RAIL_READABILITY.textFaint;
      ctx.fillText(String(Math.round(v)), padL - 4, y);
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

    // ② 设定温度虚线(每区同色,半透明虚线;720 恰为网格线,叠加呈现"调节目标")
    snap.zones.forEach((z) => {
      const y = yOf(z.set);
      ctx.strokeStyle = z.color;
      ctx.globalAlpha = 0.28;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(CW - padR, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    });

    // ③ 实时曲线 + 末端圆点(白描边突出当前值)
    snap.zones.forEach((z) => {
      if (!z.history.length) return;
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      z.history.forEach((v, i) => {
        const x = xOf(i, n);
        const y = yOf(v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      const lx = xOf(n - 1, n);
      // 夹在绘图区内:避免圆点落到时间轴说明行上把它压住
      const ly = Math.min(H - padB - 3, Math.max(padT + 3, yOf(z.history[n - 1])));
      ctx.beginPath();
      ctx.arc(lx, ly, 3, 0, Math.PI * 2);
      ctx.fillStyle = z.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  // 刷新(snap 来自 TempSim.snapshot()):
  //   图例 chip 当前值 + 设定值 + 色点;炉内负荷%;canvas 曲线重绘
  function refresh(snap) {
    if (!snap) return;
    snap.zones.forEach((z, i) => {
      const chip = chips[i];
      if (!chip) return;
      chip.querySelector('i').style.background = z.color;
      chip.querySelector('i').style.boxShadow = `0 0 4px ${z.color}`;
      const val = chip.querySelector('.tp-val');
      val.textContent = String(Math.round(z.cur)); // 当前温度(整数,跳动感)
      val.style.color = z.color;
      chip.querySelector('.tp-set').textContent = `/${z.set}℃`; // 设定温度
      chip.title = `${z.name} 当前 ${z.cur.toFixed(1)}℃ / 设定 ${z.set}℃`;
    });
    root.querySelector('#tpload').textContent = `炉内负荷 ${snap.loadPct}%`;
    lastSnap = snap; // resize 后用它立即重绘,不留空白
    draw(snap);
  }

  return { root, refresh };
}
