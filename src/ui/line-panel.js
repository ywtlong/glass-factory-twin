// 产线状态看板(T-047,M5 数据驾驶舱第二任务):左上角"产线状态 · 监控中心"面板
// 布局:5 条产线(切割/磨边/钢化/中空/夹胶)竖排,每行 =
//   [状态灯] 线名 | 节拍 | 在制数 | 设备利用率(进度条 + 百分比)
//   · 状态灯:运行(绿,呼吸)/ 轻载(黄)/ 待料(灰)—— 整厂哪条线在生产一眼可读;
//     P1 ⑤c 起三态 CSS 规则 / 初始 DOM / 类名 / 中文标签全部由
//     config/line-lamp-palette.js 单一事实源派生(零视觉变化,见 §18)。
//   · 线名:产线主题色(与 T-004 布局层一致:切割蓝/磨边绿/钢化橙/中空紫/夹胶红);
//   · 节拍:该线主工序设计节拍(秒/片,来自 T-044 调度器,静态展示产线产能);
//   · 在制数:该线当前在制玻璃片数(实时,橙高亮);
//   · 设备利用率:实时利用率 = 设计利用率 × 实时负载,进度条 + 百分比(蓝,实时跳动)。
// 刷新:refresh(snap) 由主循环 0.25s 节流调用(与 T-046 KPI 面板同节奏);
// 视觉:与右上 KPI 面板 / 右下时钟条 / 左下玻璃看板同风(深色半透明 + 蓝灰描边),
//       样式走 T-054 统一主题变量(var(--scada-*),唯一数据源 config/ui-theme.js)。
// P1 ⑤c:产线灯三态词表 / 标签 / CSS 规则 / 类名由 config/line-lamp-palette.js
//       单一事实源派生;本文件只负责 DOM 装配,不再各自硬编码三态色与中文标签。
import {
  lineLampCssRules, lineLampInitialHtml, lineLampRowAttrs,
} from '../config/line-lamp-palette.js';

export function createLinePanel() {
  const root = document.createElement('div');
  root.id = 'linepanel';
  root.style.cssText =
    'position:fixed;left:12px;top:12px;z-index:2;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 10px 6px;color:var(--scada-text);font:11px var(--scada-font);' +
    'letter-spacing:.4px;min-width:200px;max-width:min(320px,30vw);';
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;">' +
    '<span style="width:7px;height:7px;border-radius:50%;background:var(--scada-cyan);box-shadow:0 0 6px var(--scada-cyan);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;"></span>' +
    '<span style="color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;">产线状态</span>' +
    '<span style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;">监控中心</span>' +
    '</div>' +
    '<div id="lprows"></div>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#linepanel .lp-row{display:flex;align-items:center;gap:7px;padding:3.5px 0;border-bottom:1px dashed var(--scada-line-faint);}' +
    '#linepanel .lp-row:last-child{border-bottom:none;}' +
    '#linepanel .lp-lamp{width:8px;height:8px;border-radius:50%;flex:none;}' +
    lineLampCssRules() + // P1 ⑤c:三态规则遍历唯一词表生成,与原 CSS 逐位一致
    '#linepanel .lp-name{color:var(--scada-text-bright);font-weight:600;width:50px;flex:none;font-size:12px;letter-spacing:1px;}' +
    '#linepanel .lp-takt{color:var(--scada-text-dim2);font-size:10px;width:54px;flex:none;}' +
    '#linepanel .lp-wip{color:var(--scada-text-dim);width:58px;flex:none;font-size:11px;font-family:var(--scada-mono);}' +
    '#linepanel .lp-wip b{color:var(--scada-orange);font-weight:700;}' +
    '#linepanel .lp-util{flex:1;display:flex;align-items:center;gap:5px;min-width:0;}' +
    '#linepanel .lp-bar{flex:1;height:5px;background:var(--scada-line-soft);border-radius:3px;overflow:hidden;}' +
    '#linepanel .lp-fill{height:100%;width:0%;border-radius:3px;transition:width .25s linear;}' +
    '#linepanel .lp-pct{color:var(--scada-cyan);font:10px/1 var(--scada-mono);width:34px;text-align:right;flex:none;}' +
    '@media(max-width:900px){#linepanel .lp-row{gap:4px;padding:2.5px 0;}#linepanel .lp-name{width:42px;font-size:11px;}#linepanel .lp-takt{width:46px;font-size:9px;}#linepanel .lp-wip{width:48px;font-size:10px;}}' +
    '@media(max-width:640px){#linepanel{left:6px;top:6px;padding:4px 8px 5px;}#linepanel .lp-name{width:36px;font-size:10px;}#linepanel .lp-takt{width:40px;font-size:9px;}#linepanel .lp-wip{width:42px;font-size:9px;}#linepanel .lp-pct{width:28px;font-size:9px;}}';
  document.head.appendChild(cs);

  // 5 行产线骨架(静态生成;数值由 refresh 填充,初始 = 待料占位)
  const rowsHost = root.querySelector('#lprows');
  for (const name of ['切割线', '磨边线', '钢化线', '中空线', '夹胶线']) {
    const row = document.createElement('div');
    row.className = 'lp-row';
    row.innerHTML =
      lineLampInitialHtml() + // P1 ⑤c:初始灯(待料)由零 DOM 纯函数派生
      `<span class="lp-name" style="color:var(--scada-text-dim)">${name}</span>` +
      '<span class="lp-takt">--s/片</span>' +
      '<span class="lp-wip">在制 <b>0</b></span>' +
      '<span class="lp-util"><span class="lp-bar"><span class="lp-fill"></span></span>' +
      '<span class="lp-pct">--%</span></span>';
    rowsHost.appendChild(row);
  }
  const rows = [...rowsHost.querySelectorAll('.lp-row')];

  // 刷新(snap 来自 LineStatus.snapshot()):灯 = 运行/轻载/待料;线名 = 主题色;
  //   节拍 = xx s/片;在制 = 实时片数(橙);利用率 = 进度条宽度 + 百分比(蓝)
  function refresh(snap) {
    if (!snap) return;
    snap.lines.forEach((ln, i) => {
      const row = rows[i];
      if (!row) return;
      const lamp = row.querySelector('.lp-lamp');
      // P1 ⑤c:类名与中文标签均由事实源派生,与改造前逐位一致(零视觉变化)
      // 2026-11-09 07:17 P2-3:改由零 DOM 纯函数一次派生,供 node 回归行为级执行
      const lampAttrs = lineLampRowAttrs(ln.lamp);
      lamp.className = lampAttrs.className;
      lamp.title = lampAttrs.title;
      const nm = row.querySelector('.lp-name');
      nm.textContent = ln.name;
      nm.style.color = ln.color; // 产线主题色(与 T-004 布局层一致)
      row.querySelector('.lp-takt').textContent = `${ln.takt}s/片`;
      row.querySelector('.lp-wip b').textContent = String(ln.inLine);
      const fill = row.querySelector('.lp-fill');
      fill.style.width = (ln.utilReal * 100).toFixed(1) + '%'; // 实时利用率进度条
      fill.style.background = `linear-gradient(90deg, ${ln.color}88, ${ln.color})`;
      row.querySelector('.lp-pct').textContent = (ln.utilReal * 100).toFixed(0) + '%';
    });
  }

  return { root, refresh };
}
