// DT-402/403/404/405 运行时运营面板
// ---------------------------------------------------------------------------
// 设计约束：
//   · 不修改 main.js，由独立 src/dt-boot.js 在 bootDone 后挂载；
//   · 只用 --scada-* 主题变量，不写 !important，不占用 #bottomdock/#contextbar/
//     #keyhintbar/#keyhelp 等既有固定区域；
//   · 文本全中文；数据来源必须显式标注（演示观测 / 实测回放），不把仿真值伪装成实测；
//   · 所有交互走回调，面板本身不直接读全局对象，便于 node DOM 垫片测试。
// ---------------------------------------------------------------------------

const PANEL_ID = 'dt-ops-panel';
const STYLE_ID = 'dt-ops-panel-style';

const CSS = `
/* 2026-12-04 修:bottom 原写死 72px,而 #bottomdock 顶边在 1440×810 实测为 634,
   本面板底边 738 ⇒ 重叠 104px,把 dock 按钮盖住(z-index 24 > dock 4)。三视口同病。
   改为与 #leftrail/#rightrail 同一套算法:--dock-h 由 layout-shell.js 按内容实测写入
   :root,dock 自身 bottom:8px ⇒ bottom = dock 高度 + 16px,bottom 边恒在 dock 顶边上方。
   **CSS 里不得写 // 注释**(会被当作规则的一部分吞掉整条声明,本轮 drift-panel 已踩)。 */
#${PANEL_ID}{position:fixed;left:16px;bottom:calc(var(--dock-h,160px) + 16px);width:318px;max-width:calc(100vw - 32px);z-index:24;
  background:color-mix(in srgb,var(--scada-panel,#111820) 94%,transparent);
  border:1px solid var(--scada-line,#2a3a48);border-radius:10px;color:var(--scada-text,#dce7f2);
  font:12px/1.5 "Microsoft YaHei","PingFang SC",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);overflow:hidden}
#${PANEL_ID} .dtops-head{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--scada-line,#2a3a48);background:var(--scada-panel-2,#16212b)}
#${PANEL_ID} .dtops-title{font-size:13px;font-weight:500;flex:1}
#${PANEL_ID} .dtops-src{font-size:11px;color:var(--scada-muted,#8fa4b8);border:1px solid var(--scada-line,#2a3a48);border-radius:999px;padding:1px 7px}
#${PANEL_ID} .dtops-src[data-mode="measured"]{color:var(--scada-cyan,#67ddd8);border-color:currentColor}
#${PANEL_ID} .dtops-src[data-mode="demo"]{color:var(--scada-amber,#e0a84e);border-color:currentColor}
#${PANEL_ID} .dtops-toggle{border:0;background:transparent;color:var(--scada-muted,#8fa4b8);cursor:pointer;font-size:12px;padding:2px 4px}
#${PANEL_ID} .dtops-body{padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px}
#${PANEL_ID}[data-collapsed="1"] .dtops-body{display:none}
#${PANEL_ID} .dtops-section{font-size:11px;color:var(--scada-muted,#8fa4b8);letter-spacing:.4px}
#${PANEL_ID} .dtops-row{display:flex;align-items:baseline;gap:6px}
#${PANEL_ID} .dtops-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${PANEL_ID} .dtops-val{color:var(--scada-cyan,#67ddd8);font-variant-numeric:tabular-nums}
#${PANEL_ID} .dtops-reason{color:var(--scada-text,#dce7f2)}
#${PANEL_ID} .dtops-muted{color:var(--scada-muted,#8fa4b8)}
#${PANEL_ID} .dtops-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:2px}
#${PANEL_ID} .dtops-action{border:1px solid var(--scada-line,#2a3a48);background:transparent;color:var(--scada-text,#dce7f2);
  border-radius:6px;padding:4px 7px;font-size:11px;cursor:pointer}
#${PANEL_ID} .dtops-action:hover{border-color:var(--scada-cyan,#67ddd8);color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-result{margin-top:2px;padding:6px 8px;border-left:2px solid var(--scada-cyan,#67ddd8);background:var(--scada-panel-2,#16212b);color:var(--scada-text,#dce7f2);display:none}
#${PANEL_ID} .dtops-result[data-show="1"]{display:block}
#${PANEL_ID} .dtops-empty{color:var(--scada-muted,#8fa4b8);font-size:11px}
@media (max-width:760px){#${PANEL_ID}{display:none}}
`;

function ensureStyle(doc) {
  if (!doc || !doc.getElementById) return;
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(style);
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}

export function createDtOpsPanel({ doc = globalThis.document, onAction = () => {} } = {}) {
  if (!doc || !doc.body) return null;
  ensureStyle(doc);
  const old = doc.getElementById(PANEL_ID);
  if (old) old.remove();

  const root = el(doc, 'section');
  root.id = PANEL_ID;
  root.setAttribute('data-collapsed', '0');
  root.setAttribute('aria-label', '运营洞察');

  const head = el(doc, 'div', 'dtops-head');
  const title = el(doc, 'div', 'dtops-title', '运营洞察');
  const src = el(doc, 'span', 'dtops-src', '演示观测');
  src.dataset.mode = 'demo';
  const toggle = el(doc, 'button', 'dtops-toggle', '收起');
  toggle.type = 'button';
  toggle.addEventListener('click', () => {
    const collapsed = root.getAttribute('data-collapsed') === '1';
    root.setAttribute('data-collapsed', collapsed ? '0' : '1');
    toggle.textContent = collapsed ? '收起' : '展开';
  });
  head.appendChild(title);
  head.appendChild(src);
  head.appendChild(toggle);

  const body = el(doc, 'div', 'dtops-body');
  const bottleneckSection = el(doc, 'div', 'dtops-section', '当前瓶颈');
  const bottleneckList = el(doc, 'div');
  const reasonSection = el(doc, 'div', 'dtops-section', '前三等待原因');
  const reasonList = el(doc, 'div');
  const actionSection = el(doc, 'div', 'dtops-section', '快速情景');
  const actions = el(doc, 'div', 'dtops-actions');
  const result = el(doc, 'div', 'dtops-result');
  result.dataset.show = '0';
  const actionResult = el(doc, 'div', 'dtops-result dtops-action-result');
  actionResult.dataset.show = '0';

  const SCENARIOS = [
    { id: 'add-furnace', label: '钢化炉 +1' },
    { id: 'changeover-fast', label: '换型 -20%' },
    { id: 'buffer-plus', label: '清洗缓冲 +2' },
    { id: 'reset', label: '复位' },
  ];
  for (const s of SCENARIOS) {
    const b = el(doc, 'button', 'dtops-action', s.label);
    b.type = 'button';
    b.dataset.scenario = s.id;
    b.addEventListener('click', () => onAction(s.id));
    actions.appendChild(b);
  }

  body.appendChild(bottleneckSection);
  body.appendChild(bottleneckList);
  body.appendChild(reasonSection);
  body.appendChild(reasonList);
  body.appendChild(actionSection);
  body.appendChild(actions);
  body.appendChild(result);
  body.appendChild(actionResult);
  root.appendChild(head);
  root.appendChild(body);
  doc.body.appendChild(root);

  function renderRows(container, rows, emptyText, tagKey) {
    container.textContent = '';
    if (!rows || rows.length === 0) {
      container.appendChild(el(doc, 'div', 'dtops-empty', emptyText));
      return;
    }
    for (const r of rows) {
      const row = el(doc, 'div', 'dtops-row');
      // DT-113：把原因码/资源 ID 标记在 DOM 上，使「面板显示的原因」可被探针
      // 与 DES 的 waitReasons 逐码比对（否则只能比中文文案，无法证明同源）。
      if (tagKey && r[tagKey] !== undefined && r[tagKey] !== null) row.setAttribute(`data-${tagKey}`, String(r[tagKey]));
      row.appendChild(el(doc, 'span', 'dtops-name', r.name));
      row.appendChild(el(doc, 'span', 'dtops-val', r.value));
      container.appendChild(row);
    }
  }

  function update(snapshot) {
    if (!snapshot) return;
    const source = snapshot.source || { mode: 'demo', label: '演示观测' };
    src.textContent = source.label || '演示观测';
    src.dataset.mode = source.mode === 'measured' || source.mode === 'live' ? 'measured' : 'demo';
    const bottlenecks = (snapshot.bottleneckTop || []).slice(0, 3).map((b) => ({
      name: b.label || b.resourceId,
      value: `${Math.round((b.utilization || 0) * 100)}% · 等 ${Math.round((b.waitSec || 0) / 60)}m`,
      resourceId: b.resourceId,
    }));
    renderRows(bottleneckList, bottlenecks, snapshot.empty ? '当前窗口无等待事件' : '暂无瓶颈数据', 'resource');
    const reasons = (snapshot.reasonTop || []).slice(0, 3).map((r) => ({
      name: r.label || r.reasonCode,
      value: `${r.count} 次`,
      reason: r.reasonCode || r.code,
    }));
    renderRows(reasonList, reasons, '暂无等待原因', 'reason');
    if (snapshot.suggestions && snapshot.suggestions.length) {
      result.textContent = snapshot.suggestions[0];
      result.dataset.show = '1';
    }
  }

  function showActionResult(text) {
    actionResult.textContent = String(text || '');
    actionResult.dataset.show = text ? '1' : '0';
  }

  return { root, update, showActionResult, destroy: () => root.remove() };
}

export const DT_OPS_PANEL_ID = PANEL_ID;
