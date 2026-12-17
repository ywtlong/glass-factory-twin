// 订单看板(T-051,M5 数据驾驶舱第六任务):右上 KPI 下方"订单执行"卡片列
// 布局:工业深色风(与 KPI/产线看板/报警面板同系列),右上 KPI 面板正下方:
//       标题行 = 📦 订单看板 · ORDER + 右侧汇总(共 N 笔 · 生产中 M · 完工 K);
//       列表区 = 全部订单卡片(演示 3 笔),每卡:
//         [订单号 PO-001] [客户 · 类型 · 片数]        [状态灯] [交期状态]
//         [▓▓▓▓▓░░░░░ 进度条] [完工 x/y]    [交期 02:15]
//         [当前工序:钢化 3 片 · 另 1 片在途]
// 交期状态视觉(lamp 来自 OrderBoard):
//   done 已完工(绿) / over 超期(红,闪烁)/ tight 紧张(橙)/ prod 生产中(蓝)/
//   plan 计划(灰);倒计时数字按状态着色(超期红/紧张橙/其余蓝白)。
// 刷新:refresh(snap) 由主循环 0.25s 节流调用(与 KPI/产线看板同节奏);
// 样式走 T-054 统一主题变量(var(--scada-*),唯一数据源 config/ui-theme.js)。
export function createOrderPanel() {
  const root = document.createElement('div');
  root.id = 'orderpanel';
  root.style.cssText =
    'position:fixed;right:12px;top:118px;z-index:2;user-select:none;pointer-events:none;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 10px 6px;color:var(--scada-text);font:11px var(--scada-font);' +
    'letter-spacing:.4px;min-width:240px;max-width:min(620px,48vw);max-height:calc(100vh - 140px);overflow-y:auto;';
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
    '<span style="color:var(--scada-orange);font-weight:600;letter-spacing:1px;font-size:12px;">📦 订单看板</span>' +
    '<span style="color:var(--scada-text-faint);font-size:10px;letter-spacing:2px;">ORDER</span>' +
    '<span id="obsum" style="margin-left:auto;color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;">--</span>' +
    '</div>' +
    '<div id="obrows" style="display:flex;flex-direction:column;gap:5px;"></div>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#orderpanel .ob-card{background:var(--scada-bg-card);border:1px solid var(--scada-line-soft);' +
    'border-radius:5px;padding:5px 9px 6px;}' +
    '#orderpanel .ob-head{display:flex;align-items:center;gap:7px;}' +
    '#orderpanel .ob-id{color:var(--scada-cyan);font:600 11px/1 var(--scada-mono);letter-spacing:.5px;}' +
    '#orderpanel .ob-cust{color:var(--scada-text-dim2);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#orderpanel .ob-type{font-size:9px;padding:1px 6px;border-radius:3px;letter-spacing:1px;flex:none;}' +
    '#orderpanel .ob-type.中空{background:rgba(158,111,208,.18);color:#c39ae8;border:1px solid rgba(158,111,208,.4);}' +
    '#orderpanel .ob-type.夹胶{background:rgba(230,110,110,.16);color:#ef9a9a;border:1px solid rgba(230,110,110,.4);}' +
    '#orderpanel .ob-lamp{display:flex;align-items:center;gap:5px;margin-left:auto;flex:none;font-size:10px;letter-spacing:1px;}' +
    '#orderpanel .ob-lamp i{width:7px;height:7px;border-radius:50%;display:inline-block;}' +
    '#orderpanel .ob-bar{flex:1;height:6px;background:var(--scada-line-soft);border-radius:3px;overflow:hidden;}' +
    '#orderpanel .ob-fill{height:100%;width:0%;border-radius:3px;transition:width .25s linear;}' +
    '#orderpanel .ob-prog{display:flex;align-items:center;gap:7px;margin-top:4px;}' +
    '#orderpanel .ob-done{color:var(--scada-orange);font:10px/1 var(--scada-mono);flex:none;}' +
    '#orderpanel .ob-eta{flex:none;font:600 11px/1 var(--scada-mono);letter-spacing:.5px;}' +
    '#orderpanel .ob-stage{color:var(--scada-text-dim);font-size:10px;margin-top:3px;}' +
    '@keyframes obBlink{0%,100%{opacity:1}50%{opacity:.25}}' +
    '@media(max-width:900px){#orderpanel .ob-card{padding:3px 6px 4px;}}' +
    '@media(max-width:640px){#orderpanel{right:6px;top:108px;padding:4px 8px 5px;}#orderpanel .ob-id{font-size:10px;}#orderpanel .ob-cust{font-size:10px;}}';
  document.head.appendChild(cs);

  const sumEl = root.querySelector('#obsum');
  const rowsHost = root.querySelector('#obrows');
  // 类型徽标色(与 T-004 产线主题色同族:中空紫 / 夹胶红)
  const TYPE_COLOR = { 中空: '#9e6fd0', 夹胶: '#e66e6e' };
  // 交期状态灯色:done 绿 / over 红(闪烁)/ tight 橙 / prod 蓝 / plan 灰
  const LAMP_COLOR = {
    done: '#5ad06a',
    over: '#ff5a5a',
    tight: '#ffb03c',
    prod: '#8fd0ff',
    // 可读性(2026-11-09):计划态原硬编码 #5f7085 在深色底仅 3.81:1,低于 AA 4.5:1。
    // 改读 SCADA 弱文字令牌 —— 栏内由 RAIL_READABILITY 提到 ≈9.9:1,栏外仍为原值;
    // 五态词表结构与其余四态色值不变(不同语义层不强行归一,见 params §16.5/§18)。
    plan: 'var(--scada-text-faint)',
  };

  // 渲染(snap 来自 OrderBoard.snapshot()):汇总 + 订单卡片(每次全量重建,
  // 行数 = 订单数(演示 3),开销可忽略)
  function refresh(snap) {
    if (!snap) return;
    sumEl.textContent = `共 ${snap.total} 笔 · 生产中 ${snap.inProd} · 完工 ${snap.doneOrders}`;
    rowsHost.innerHTML = '';
    if (!snap.rows.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'color:var(--scada-text-faint);font-size:11px;text-align:center;padding:4px 0;';
      empty.textContent = '暂无订单';
      rowsHost.appendChild(empty);
      return;
    }
    for (const r of snap.rows) {
      const card = document.createElement('div');
      card.className = 'ob-card';
      const typeColor = TYPE_COLOR[r.type] || '#8fd0ff'; // 保持 hex(进度条渐变做 alpha 拼接,不能用 var())
      const lampColor = LAMP_COLOR[r.lamp] || 'var(--scada-text-faint)';
      const blink = r.lamp === 'over' ? 'obBlink .8s steps(2,start) infinite' : 'none';
      const pct = Math.round(r.progress * 100);
      card.innerHTML =
        '<div class="ob-head">' +
        `<span class="ob-id">${r.id}</span>` +
        `<span class="ob-cust">${r.customer}</span>` +
        `<span class="ob-type ${r.type}">${r.type}</span>` +
        `<span class="ob-lamp" style="color:${lampColor}"><i style="background:${lampColor};box-shadow:0 0 5px ${lampColor};animation:${blink}"></i>${r.lampText}</span>` +
        '</div>' +
        '<div class="ob-prog">' +
        `<span class="ob-bar"><span class="ob-fill" style="width:${pct}%;background:linear-gradient(90deg,${typeColor}66,${typeColor});"></span></span>` +
        `<span class="ob-done">${r.done}/${r.count}</span>` +
        `<span class="ob-eta" style="color:${r.lamp === 'over' || r.lamp === 'tight' ? lampColor : 'var(--scada-text)'}">交期 ${r.remainText}</span>` +
        '</div>' +
        `<div class="ob-stage">当前工序 · ${r.stageText}</div>`;
      rowsHost.appendChild(card);
    }
  }

  // 初始占位(空看板)
  refresh({ total: 0, inProd: 0, doneOrders: 0, rows: [] });
  return { root, refresh };
}
