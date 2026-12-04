// 片级追踪面板(T-053,M5 数据驾驶舱第八任务):左下交互面板,点选批次 / 输入编号
// 布局:工业深色风(与 KPI/产线看板/报警面板同系列),温度曲线面板正下方:
//       标题行 = 🎯 片级追踪 · TRACE + 右侧徽标(追踪 N 片 · 在制 M · 完工 K);
//       批次行 = 订单按钮(动态,来自调度器 PO-001/PO-002/PO-003)+ 全部在制 + 清除;
//       输入行 = 玻璃编号输入框(GL-0001)+ 追踪按钮(回车亦可);
//       列表区 = 追踪玻璃行(最多 listMax 行):[状态色点] 编号 · 状态 · 位置文本;
// 交互:pointer-events:auto(可点选/输入;与其余只读面板不同,本面板是追踪控制台);
// 刷新:refresh(snap) 由主循环 0.25s 节流调用;批次按钮 setOrders 在订单重置时重建;
// 回调:setHandlers({onOrder, onPiece, onAll, onClear}) —— onPiece 返回 {ok,reason},
//      失败时面板显示提示(如"未找到 GL-9999"),3s 自动消失。
// 样式走 T-054 统一主题变量(var(--scada-*),唯一数据源 config/ui-theme.js)。
export function createTracePanel() {
  const root = document.createElement('div');
  root.id = 'tracepanel';
  root.style.cssText =
    'position:fixed;left:12px;top:378px;z-index:2;user-select:none;pointer-events:auto;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:6px 10px 6px;color:var(--scada-text);font:11px var(--scada-font);' +
    'letter-spacing:.4px;width:min(352px,38vw);';
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
    '<span style="width:7px;height:7px;border-radius:50%;background:var(--scada-gold);box-shadow:0 0 6px var(--scada-gold);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;"></span>' +
    '<span style="color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;">片级追踪</span>' +
    '<span style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;">TRACE</span>' +
    '<span id="trsum" style="margin-left:auto;color:var(--scada-text-dim);font-size:10px;letter-spacing:1px;">未追踪</span>' +
    '</div>' +
    '<div id="trbtns" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;"></div>' +
    '<div style="display:flex;gap:4px;margin-bottom:4px;">' +
    '<input id="trinput" placeholder="输入玻璃编号,如 GL-0001" spellcheck="false" ' +
    'class="scada-input">' +
    '<button id="trgo" title="追踪该编号玻璃">追踪</button>' +
    '</div>' +
    '<div id="trmsg" style="display:none;color:var(--scada-red-soft);font-size:10px;margin-bottom:4px;"></div>' +
    '<div id="trrows" style="display:flex;flex-direction:column;gap:2px;max-height:112px;overflow-y:auto;"></div>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#tracepanel button{background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);' +
    'color:var(--scada-text);font:11px var(--scada-font);padding:2px 8px;' +
    'border-radius:var(--scada-radius-sm);cursor:pointer;letter-spacing:.5px;line-height:1.7;}' +
    '#tracepanel button:hover{background:var(--scada-btn-hover);}' +
    '#tracepanel button.on{background:var(--scada-gold);border-color:var(--scada-gold);color:#141a22;font-weight:600;}' +
    '#tracepanel .tr-row{display:flex;align-items:center;gap:6px;padding:2px 4px;border-radius:3px;' +
    'background:var(--scada-bg-card-soft);font-size:11px;}' +
    '#tracepanel .tr-row i{width:6px;height:6px;border-radius:50%;flex:none;}' +
    '#tracepanel .tr-id{color:var(--scada-cyan);font:600 10px/1 var(--scada-mono);flex:none;}' +
    '#tracepanel .tr-st{color:var(--scada-gold);font-size:10px;flex:none;}' +
    '#tracepanel .tr-loc{color:var(--scada-text-dim);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '@media(max-width:900px){#tracepanel button{font-size:10px;padding:1px 6px;}}' +
    '@media(max-width:640px){#tracepanel{left:6px;top:368px;padding:4px 8px 5px;}}';
  document.head.appendChild(cs);

  // 状态 → 色点(与产线主题色同族:待切灰/切割蓝/磨边绿/清洗青/钢化橙/中空紫/夹胶红/成品绿)
  const STATE_COLOR = {
    PENDING_CUT: '#5f7085',
    CUTTING: '#8fd0ff',
    EDGING: '#7fbf7f',
    WASHING: '#3fd6c3',
    TEMPERING: '#ff9a4a',
    INSULATING: '#c39ae8',
    LAMINATING: '#ef9a9a',
    FINISHED: '#5ad06a',
  };

  const sumEl = root.querySelector('#trsum');
  const btnsHost = root.querySelector('#trbtns');
  const input = root.querySelector('#trinput');
  const goBtn = root.querySelector('#trgo');
  const msgEl = root.querySelector('#trmsg');
  const rowsHost = root.querySelector('#trrows');
  let handlers = {}; // {onOrder, onPiece, onAll, onClear}
  let orderIds = []; // 当前订单批次按钮列表(来自调度器)
  let activeKey = null; // 当前激活按钮标识(订单号 / 'all' / null)
  let msgTimer = null;

  // 提示行(追踪失败等):显示 reason,3s 自动消失
  function showMsg(text) {
    msgEl.textContent = text;
    msgEl.style.display = 'block';
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { msgEl.style.display = 'none'; }, 3000);
  }

  // 批次按钮重建(订单重置/初始):[PO-001][PO-002][PO-003][全部在制][清除]
  function setOrders(ids) {
    orderIds = ids || [];
    btnsHost.innerHTML = '';
    for (const id of orderIds) {
      const b = document.createElement('button');
      b.textContent = id;
      b.dataset.key = id;
      b.title = `追踪批次 ${id} 全部玻璃在厂内位置`;
      b.addEventListener('click', () => {
        if (handlers.onOrder) handlers.onOrder(id);
      });
      btnsHost.appendChild(b);
    }
    const allB = document.createElement('button');
    allB.textContent = '全部在制';
    allB.dataset.key = 'all';
    allB.title = '追踪全厂在制玻璃(活工厂分布全景)';
    allB.addEventListener('click', () => { if (handlers.onAll) handlers.onAll(); });
    btnsHost.appendChild(allB);
    const clearB = document.createElement('button');
    clearB.textContent = '✕';
    clearB.dataset.key = '';
    clearB.title = '清除追踪';
    clearB.addEventListener('click', () => { if (handlers.onClear) handlers.onClear(); });
    btnsHost.appendChild(clearB);
  }

  // 激活态按钮高亮(activeKey = 订单号 / 'all' / null)
  function syncActive() {
    btnsHost.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.key === String(activeKey ?? ''));
    });
  }

  // 输入框:回车 = 追踪;按钮点击 = 追踪(读取输入值,onPiece 返回 {ok,reason})
  function doTrace() {
    const v = input.value.trim();
    if (!v) { showMsg('请输入玻璃编号(如 GL-0001)'); return; }
    if (!handlers.onPiece) return;
    const ret = handlers.onPiece(v);
    if (ret && ret.ok === false) showMsg(ret.reason || '追踪失败');
  }
  goBtn.addEventListener('click', doTrace);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doTrace(); });

  // 刷新(snap 来自 PieceTrace.snapshot()):徽标 + 追踪玻璃行(每次全量重建,
  // 行数 ≤ listMax + 折叠提示,开销可忽略);激活按钮高亮随追踪范围联动
  function refresh(snap, cfg) {
    if (!snap) return;
    activeKey = snap.active ? (snap.mode === 'all' ? 'all' : snap.key) : null;
    syncActive();
    if (!snap.active || !snap.rows.length) {
      sumEl.textContent = snap.active ? `追踪 0 片` : '未追踪';
      rowsHost.innerHTML = '';
      if (snap.active) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:var(--scada-text-faint);font-size:11px;text-align:center;padding:3px 0;';
        empty.textContent = '该范围暂无玻璃';
        rowsHost.appendChild(empty);
      }
      return;
    }
    sumEl.textContent = `追踪 ${snap.total} 片 · 在制 ${snap.wip} · 完工 ${snap.finished}`;
    const listMax = (cfg && cfg.listMax) || 6;
    rowsHost.innerHTML = '';
    snap.rows.slice(0, listMax).forEach((r) => {
      const row = document.createElement('div');
      row.className = 'tr-row';
      // A3 第 2 轮:报废片行红色区分(色点/状态名/位置三处统一)——
      //   stateName 已由 pieceRow 派生为"已报废",位置文本为"报废区(待清运)· 原因";
      //   此处只做视觉:红点 + 红状态名,与报警面板的异常红同族(不用新颜色)。
      const isScrap = !!r.scrap;
      const dotCol = isScrap ? '#e05a5a' : STATE_COLOR[r.state] || '#8fa2b8';
      row.innerHTML =
        `<i style="background:${dotCol};box-shadow:0 0 4px ${dotCol};"></i>` +
        `<span class="tr-id">${r.id}</span>` +
        (isScrap
          ? `<span class="tr-st" style="color:#e05a5a;">${r.stateName}</span>`
          : `<span class="tr-st">${r.stateName}</span>`) +
        `<span class="tr-loc">${r.loc}</span>`;
      rowsHost.appendChild(row);
    });
    const rest = snap.rows.length - listMax;
    if (rest > 0) {
      const more = document.createElement('div');
      more.style.cssText = 'color:var(--scada-text-faint);font-size:10px;text-align:center;padding:2px 0;';
      more.textContent = `… 等 ${rest} 片(场景中均已高亮)`;
      rowsHost.appendChild(more);
    }
  }

  // 初始占位(未追踪态)
  refresh({ active: false, label: '', total: 0, wip: 0, finished: 0, rows: [] });
  return { root, refresh, setOrders, setHandlers: (h) => { handlers = h || {}; } };
}
