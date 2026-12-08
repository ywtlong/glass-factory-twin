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
  font:12px/1.5 "Microsoft YaHei","PingFang SC",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);overflow:hidden;
  /* DT-405:高度必须封顶。面板是 bottom 锚定的浮动层,内容一旦超过「dock 顶边到视口顶边」
     的距离,CSS 会**向上溢出**,把标题栏顶出视口(实测面板 717px in 626px 可用区 ⇒ top=-91,
     标题和来源徽章整条看不见)。上限写成同一条 --dock-h 算式,与 bottom 同源,
     窗口缩放时两边一起动,不会一边改一边忘。 */
  display:flex;flex-direction:column;max-height:calc(100vh - var(--dock-h,160px) - 16px - 12px)}
#${PANEL_ID} .dtops-head{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--scada-line,#2a3a48);background:var(--scada-panel-2,#16212b);flex:0 0 auto}
#${PANEL_ID} .dtops-title{font-size:13px;font-weight:500;flex:1}
#${PANEL_ID} .dtops-src{font-size:11px;color:var(--scada-muted,#8fa4b8);border:1px solid var(--scada-line,#2a3a48);border-radius:999px;padding:1px 7px}
#${PANEL_ID} .dtops-src[data-mode="measured"]{color:var(--scada-cyan,#67ddd8);border-color:currentColor}
#${PANEL_ID} .dtops-src[data-mode="demo"]{color:var(--scada-amber,#e0a84e);border-color:currentColor}
/* DT-405：来源等级徽章。四档各给一个 data-level，避免"实测/实时/拟合/演示"被压成
   二值 demo/measured —— 那正是"实测与演示不可辨认"的原始缺陷。
   回退态（来源标识认不出来）必须比普通演示更刺眼：红框 + 文字写明"来源不可识别"，
   否则客户会把"数据管道没接好"当成"演示数据本来如此"。 */
#${PANEL_ID} .dtops-src[data-level="LIVE"]{color:var(--scada-cyan,#67ddd8);border-color:currentColor}
#${PANEL_ID} .dtops-src[data-level="MEASURED"]{color:var(--scada-cyan,#67ddd8);border-color:currentColor}
#${PANEL_ID} .dtops-src[data-level="FITTED"]{color:var(--scada-amber,#e0a84e);border-color:currentColor}
#${PANEL_ID} .dtops-src[data-level="DEMO"]{color:var(--scada-amber,#e0a84e);border-color:currentColor}
#${PANEL_ID} .dtops-src[data-unknown="1"]{color:var(--scada-red,#e06a6a);border-color:currentColor}
#${PANEL_ID} .dtops-toggle{border:0;background:transparent;color:var(--scada-muted,#8fa4b8);cursor:pointer;font-size:12px;padding:2px 4px}
#${PANEL_ID} .dtops-body{padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden}
/* 窄高度摘要条（纪律 N）：视口高度不够时本面板会盖住左侧设备面板，且自身被 max-height
   压成滚动条 —— 一屏里出现两个滚动区，演示时最难讲清。改为只留「数据边界 + 数据来源」
   两个识别行（这两条是**限定语**，藏起来等于把演示值当实测卖），其余折叠。
   判据见 test-dt405-source-label 的布局段与 probe-source-label 的 ⑦ 段。 */
@media (max-height:780px){
  #${PANEL_ID} .dtops-keep{display:block}
  #${PANEL_ID} .dtops-fold{display:none}
}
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
/* DT-114 生产方式行：状态用文字 + 左侧色条表达，不靠颜色单独承载信息
   （色盲可读性；与 alarm-advice 同口径）。 */
#${PANEL_ID} .dtops-mode{display:flex;flex-direction:column;gap:2px;padding:5px 8px;border-left:2px solid var(--scada-line,#2a3a48);
  background:var(--scada-panel-2,#16212b);border-radius:0 4px 4px 0}
#${PANEL_ID} .dtops-mode[data-status="DES"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-mode[data-status="FALLBACK"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-mode[data-status="LEGACY"]{border-left-color:var(--scada-muted,#8fa4b8)}
#${PANEL_ID} .dtops-mode-label{font-size:12px;color:var(--scada-text-bright,#f2f7fc)}
#${PANEL_ID} .dtops-mode-reason{font-size:11px;color:var(--scada-muted,#8fa4b8);line-height:1.5}
#${PANEL_ID} .dtops-mode-gates{font-size:11px;color:var(--scada-muted,#8fa4b8);line-height:1.5}
#${PANEL_ID} .dtops-drill{border:1px solid var(--scada-line,#2a3a48);background:transparent;color:var(--scada-text,#dce7f2);
  border-radius:6px;padding:4px 7px;font-size:11px;cursor:pointer}
#${PANEL_ID} .dtops-drill:hover{border-color:var(--scada-cyan,#67ddd8);color:var(--scada-cyan,#67ddd8)}
/* DT-301 数据边界行:与生产方式行同一套左侧色条语义(文字承载信息,颜色只做辅助)。
   等级 NONE 用警示色而不是"中性色"—— 没有现场数据是**需要被看见**的状态。 */
#${PANEL_ID} .dtops-boundary{display:flex;flex-direction:column;gap:1px;padding:5px 8px;border-left:2px solid var(--scada-line,#2a3a48);
  background:var(--scada-panel-2,#16212b);border-radius:0 4px 4px 0}
#${PANEL_ID} .dtops-boundary[data-level="NONE"]{border-left-color:var(--scada-red,#e06a6a)}
#${PANEL_ID} .dtops-boundary[data-level="INSUFFICIENT"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-boundary[data-level="PARTIAL"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-boundary[data-level="SUFFICIENT"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-boundary[data-level="UNKNOWN"]{border-left-color:var(--scada-muted,#8fa4b8)}
#${PANEL_ID} .dtops-boundary-level{font-size:12px;color:var(--scada-text-bright,#f2f7fc)}
#${PANEL_ID} .dtops-boundary-line{font-size:11px;color:var(--scada-muted,#8fa4b8);line-height:1.45;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* DT-404 情景台账：状态只用左边框颜色 + 文字承载，不单靠颜色表意（GB/T 25000.51 可辨识）。 */
#${PANEL_ID} .dtops-scenario[data-state="OK"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-scenario[data-state="NARROW"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-scenario[data-state="UNKNOWN"]{border-left-color:var(--scada-muted,#8fa4b8)}
#${PANEL_ID} .dtops-scenario .dtops-boundary-line{color:var(--scada-text,#c8d8e6)}
/* DT-405 来源等级行：四档各一个左边框色，UNKNOWN 用警示色（来源不明不该看起来"正常"）。 */
#${PANEL_ID} .dtops-source[data-level="LIVE"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-source[data-level="MEASURED"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-source[data-level="FITTED"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-source[data-level="DEMO"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-source[data-level="UNKNOWN"]{border-left-color:var(--scada-red,#e06a6a)}
#${PANEL_ID} .dtops-source .dtops-boundary-line{color:var(--scada-text,#c8d8e6)}
/* DT-307 参数版本行：OK=三档分明且可对外；PARTIAL=能分辨但含演示值（琥珀）；
   BROKEN=登记不合格（红）。三态语义不同，不能共用一个"正常"色。 */
#${PANEL_ID} .dtops-params[data-state="OK"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${PANEL_ID} .dtops-params[data-state="PARTIAL"]{border-left-color:var(--scada-amber,#e0a84e)}
#${PANEL_ID} .dtops-params[data-state="BROKEN"]{border-left-color:var(--scada-red,#e06a6a)}
#${PANEL_ID} .dtops-params[data-state="UNKNOWN"]{border-left-color:var(--scada-muted,#8fa4b8)}
#${PANEL_ID} .dtops-params .dtops-boundary-line{color:var(--scada-text,#c8d8e6)}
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
  const src = el(doc, 'span', 'dtops-src', '来源待求值');
  src.dataset.mode = 'demo';
  src.dataset.level = 'DEMO';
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
  const modeSection = el(doc, 'div', 'dtops-section', '生产方式');
  const modeBox = el(doc, 'div', 'dtops-mode');
  modeBox.dataset.status = 'LEGACY';
  const modeLabel = el(doc, 'div', 'dtops-mode-label', '旧状态机（legacy）');
  const modeGates = el(doc, 'div', 'dtops-mode-gates', '三道门：待求值');
  const modeReason = el(doc, 'div', 'dtops-mode-reason', '默认演示路径');
  modeBox.appendChild(modeLabel);
  modeBox.appendChild(modeGates);
  modeBox.appendChild(modeReason);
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

  // DT-301 数据边界行:回答"这些数字有多少是实测算出来的"。
  // 必须常驻、不能被折叠 —— 它是对面板其它所有数字的限定语,
  // 藏起来等于把"演示值"当"实测"卖(与 param-basis 铁律三同口径)。
  const boundarySection = el(doc, 'div', 'dtops-section', '数据边界');
  const boundaryBox = el(doc, 'div', 'dtops-boundary');
  boundaryBox.dataset.level = 'NONE';
  const boundaryLevel = el(doc, 'div', 'dtops-boundary-level', '数据边界待求值');
  const boundaryCoverage = el(doc, 'div', 'dtops-boundary-line', '覆盖:待求值');
  const boundaryReady = el(doc, 'div', 'dtops-boundary-line', '待办就绪:待求值');
  const boundaryNext = el(doc, 'div', 'dtops-boundary-line', '下一缺口:待求值');
  boundaryBox.appendChild(boundaryLevel);
  boundaryBox.appendChild(boundaryCoverage);
  boundaryBox.appendChild(boundaryReady);
  boundaryBox.appendChild(boundaryNext);

  // DT-404 情景台账:验证「3 次点击完成 What-if」里"看得出差别"这一半。
  // 与数据边界行同规格常驻 —— 三个情景若与基线同值,那一串 +0% 会误导客户,
  // 必须在数字旁边就说明白,不能只写在代码注释里。
  const scenarioBox = el(doc, 'div', 'dtops-boundary dtops-scenario');
  scenarioBox.dataset.state = 'UNKNOWN';
  const scenarioLine = el(doc, 'div', 'dtops-boundary-level', '情景台账:待求值');
  const scenarioDetail = el(doc, 'div', 'dtops-boundary-line', '逐情景:待求值');
  scenarioBox.appendChild(scenarioLine);
  scenarioBox.appendChild(scenarioDetail);

  // DT-405 来源等级行：回答"面板上这一堆数字是哪一档来源、能不能对外说"。
  // 与数据边界行同规格常驻 —— 它是"认知层"披露，不是可选装饰。
  const sourceSection = el(doc, 'div', 'dtops-section', '数据来源');
  const sourceBox = el(doc, 'div', 'dtops-boundary dtops-source');
  sourceBox.dataset.level = 'UNKNOWN';
  const sourceLine = el(doc, 'div', 'dtops-boundary-level', '来源等级:待求值');
  const sourceDetail = el(doc, 'div', 'dtops-boundary-line', '披露:待求值');
  sourceBox.appendChild(sourceLine);
  sourceBox.appendChild(sourceDetail);

  // DT-307 参数版本行：回答"当前跑的是哪一版参数、每个参数各是哪一档口径"。
  // 与来源等级行同规格常驻 —— 「DEMO/MEASURED/FITTED 分明」是 WBS 验收句，
  // 只写一个来源徽章回答不了"这份参数里有几个是编的"。
  const paramBox = el(doc, 'div', 'dtops-boundary dtops-params');
  paramBox.dataset.state = 'UNKNOWN';
  const paramLine = el(doc, 'div', 'dtops-boundary-level', '参数版本:待求值');
  const paramDetail = el(doc, 'div', 'dtops-boundary-line', '三档口径:待求值');
  paramBox.appendChild(paramLine);
  paramBox.appendChild(paramDetail);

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
  // DT-114 kill switch 的两个显式入口：切换生产方式 / 回退演练。
  // 面板按钮是"给人按的"，快捷键 Ctrl+Shift+D 是"给演示用的"，两者同一个 setMode。
  const modeActions = el(doc, 'div', 'dtops-actions');
  const toggleBtn = el(doc, 'button', 'dtops-drill', '切换生产方式');
  toggleBtn.type = 'button';
  toggleBtn.dataset.scenario = 'toggle-mode';
  toggleBtn.addEventListener('click', () => onAction('toggle-mode'));
  const drillBtn = el(doc, 'button', 'dtops-drill', '回退演练');
  drillBtn.type = 'button';
  drillBtn.dataset.scenario = 'drill';
  drillBtn.addEventListener('click', () => onAction('drill'));
  modeActions.appendChild(toggleBtn);
  modeActions.appendChild(drillBtn);

  // 装配分两档（纪律 N）：`dtops-keep` = 常驻的识别行，`dtops-fold` = 视口矮时折叠。
  // 显式打标记而不是靠 nth-child 数序号 —— 以后插一节就会错位，且错位后很难看出。
  // 用 className 字符串而不是 classList：本面板的 node DOM 垫片没有 classList，
  // 靠 classList 会让"垫片比产品更宽松"反过来（此处垫片更窄），一旦上线才发现。
  const addClass = (node, cls) => {
    const cur = String(node.className || '');
    node.className = cur ? `${cur} ${cls}` : cls;
    return node;
  };
  const keep = (node) => addClass(node, 'dtops-keep dtops-fold');
  const fold = (node) => addClass(node, 'dtops-fold');
  keep(boundarySection); keep(boundaryBox); keep(sourceSection); keep(sourceBox); keep(paramBox);
  fold(modeSection); fold(modeBox); fold(scenarioBox); fold(modeActions);
  fold(bottleneckSection); fold(bottleneckList); fold(reasonSection); fold(reasonList);
  fold(actionSection); fold(actions); fold(result); fold(actionResult);
  body.appendChild(modeSection);
  body.appendChild(modeBox);
  body.appendChild(boundarySection);
  body.appendChild(boundaryBox);
  body.appendChild(sourceSection);
  body.appendChild(sourceBox);
  body.appendChild(paramBox);
  body.appendChild(scenarioBox);
  body.appendChild(modeActions);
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
    // DT-405：来源徽章的单一事实源是传入的 label 结果（由 dt-boot 从 labelDataSource 现算）。
    // 之前这里把 4 档压成 demo/measured 二值、文案写死"演示观测"，于是：
    //   ① FITTED（拟合）被显示成"演示"，实测与拟合不可辨认；
    //   ② 来源标识认不出来时也照样显示"演示观测"，看不出是回退；
    //   ③ 缺失 source 时默认"演示观测"会让空数据看起来有来源（纪律 D）。
    const source = snapshot.source && typeof snapshot.source === 'object' ? snapshot.source : null;
    if (!source) {
      src.textContent = '来源待求值';
      src.dataset.mode = 'unknown';
      src.dataset.level = 'UNKNOWN';
      src.dataset.unknown = '1';
      src.title = '本轮没有传入来源标识，不得当作任何等级';
    } else {
      const level = String(source.level || '').toUpperCase();
      const known = level === 'DEMO' || level === 'FITTED' || level === 'MEASURED' || level === 'LIVE';
      // 等级白名单：未知等级不猜测、不落到 demo，直接标"来源不可识别"。
      src.dataset.level = known ? level : 'UNKNOWN';
      src.dataset.mode = level === 'MEASURED' || level === 'LIVE' ? 'measured' : 'demo';
      src.dataset.unknown = source.unknown === true || !known ? '1' : '0';
      src.textContent = source.label || (known ? level : '来源不可识别');
      src.title = source.disclosure || '';
    }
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

  // DT-114：生产方式行。状态机名 + 三道门逐项 + 原因，三者缺一都不算"说清楚了"。
  // 约定：routing 缺失时显示"待求值"，**不得**显示"正常"（纪律 D：空集合不得默认通过）。
  function updateRouting(routing) {
    if (!routing || typeof routing !== 'object') {
      modeBox.dataset.status = 'LEGACY';
      modeLabel.textContent = '生产方式待求值';
      modeGates.textContent = '三道门：待求值';
      modeReason.textContent = '尚未取得判定';
      return;
    }
    const status = routing.status === 'DES' ? 'DES' : routing.status === 'FALLBACK' ? 'FALLBACK' : 'LEGACY';
    modeBox.dataset.status = status;
    modeLabel.textContent = routing.text || routing.label || '生产方式未知';
    const gates = Array.isArray(routing.gates) ? routing.gates : [];
    if (gates.length === 0) {
      modeGates.textContent = '三道门：待求值';
    } else {
      const parts = gates.map((g) => `${g.id === 'PLATFORM' ? '平台' : g.id === 'SHADOW' ? '影子' : '确定性'}${g.pass ? '✓' : '✗'}`);
      modeGates.textContent = `三道门：${parts.join(' / ')}`;
    }
    modeReason.textContent = routing.reason || '未能给出路由原因';
  }

  // DT-301：数据边界行。等级用文字承载(不靠颜色单独表意),disclosure 走 title
  // 属性以便悬停看全 —— 面板宽度 318px 放不下一整句披露文案,截断但**不丢**。
  // 传 null / 非法对象时显示"待求值",不得显示"充足"(纪律 D)。
  function updateDataBoundary(boundary) {
    const valid = boundary && typeof boundary === 'object' && typeof boundary.level === 'string';
    if (!valid) {
      boundaryBox.dataset.level = 'UNKNOWN';
      boundaryLevel.textContent = '数据边界待求值';
      boundaryCoverage.textContent = '覆盖:待求值';
      boundaryReady.textContent = '待办就绪:待求值';
      boundaryNext.textContent = '下一缺口:待求值';
      return;
    }
    const LEVEL_TEXT = {
      NONE: '数据边界：无现场数据',
      INSUFFICIENT: '数据边界：样本不足',
      PARTIAL: '数据边界：部分可用',
      SUFFICIENT: '数据边界：现场数据齐备',
      UNKNOWN: '数据边界：求值失败',
    };
    boundaryBox.dataset.level = boundary.level;
    boundaryLevel.textContent = LEVEL_TEXT[boundary.level] || `数据边界：${boundary.level}`;
    boundaryCoverage.textContent = `覆盖:${boundary.coverageText || '未知'}`;
    boundaryReady.textContent = `待办就绪:${boundary.readyText || '未知'}`;
    boundaryNext.textContent = `下一缺口:${boundary.nextGapText || '未知'}`;
    if (boundary.disclosure) boundaryBox.title = String(boundary.disclosure);
  }

  // DT-404：情景台账行。验收句是「3 次点击完成 What-if」，但"点得完"不等于"看得出"——
  // 若三个情景跑出来都是 +0%、等待 0，客户体验就是按钮没反应，这一行专门把这件事说出来。
  // 传 null / 非法对象时显示"待求值"，**不得**显示"全部可区分"（纪律 D：空集合不默认通过）。
  function updateScenarioAudit(audit) {
    const rows = audit && Array.isArray(audit.rows) ? audit.rows : null;
    if (!rows || rows.length === 0) {
      scenarioBox.dataset.state = 'UNKNOWN';
      // M2 2026-12-07 R3：基线被运行时改写时台账已过期，必须说"基线已变"，
      // 不能笼统写"待求值"——那会让演示员以为只是还没算，而实际是结论已不可信。
      scenarioLine.textContent = audit && audit.reason === 'STALE_BASELINE'
        ? '情景台账:基线已变更，旧台账作废'
        : '情景台账:待求值';
      scenarioBox.title = audit && audit.reason ? String(audit.reason) : '';
      return;
    }
    const total = rows.length;
    const good = rows.filter((r) => r && r.distinguishable === true).length;
    scenarioBox.dataset.state = audit.ok === true ? 'OK' : 'NARROW';
    // 逐情景一行：名称 + 可区分/同值。演示员一眼能看出"哪一下是白点的"。
    const parts = rows.map((r) => {
      const name = r && r.label ? String(r.label) : String((r && r.id) || '未命名');
      return `${name}${r && r.distinguishable === true ? '✓' : '✗同值'}`;
    });
    scenarioLine.textContent = `情景台账:${good}/${total} 可与基线区分`;
    scenarioDetail.textContent = parts.join(' · ');
    const bound = audit.bound && audit.bound.available === true && audit.bound.bound === true;
    // DT-408：缓冲类情景若与基线同值，必须给出**物理原因**（未满载 / 上游不堵），
    // 不能只说"与基线同值"——那句话会让客户以为演示系统算不出来。
    // 诊断结果由 dt-boot 从产品同一份 runWhatIf 反算后随台账传入，面板只渲染不推导。
    const bufferDiag = rows
      .filter((r) => r && r.distinguishable !== true && r.bufferDiagnosis && r.bufferDiagnosis.available === true)
      .map((r) => r.bufferDiagnosis)[0] || null;
    if (bufferDiag) {
      const name = bufferDiag.label || bufferDiag.stationId;
      let reason;
      if (bufferDiag.kind === 'UPSTREAM_CONGESTED') {
        reason = `${name} 上游堵塞 ${Math.round((bufferDiag.blockedShare || 0) * 100)}% 片，缓冲对本情景有效`;
      } else if (bufferDiag.overloaded === false) {
        reason = `${name} 未满载（利用率 ${Math.round((bufferDiag.utilization || 0) * 100)}%），来料随到随做，缓冲改不出差量`;
      } else {
        reason = `${name} 上游不堵，缓冲改不出差量`;
      }
      scenarioDetail.textContent = `${parts.join(' · ')}（${reason}）`;
    }
    if (audit.ok !== true) {
      scenarioBox.title = bound
        ? `需求受限：需求 ${Math.round(audit.bound.demandPerHour)} 片/小时 ≤ 线产能 ${audit.bound.lineCapacityPerHour.toFixed(1)} 片/小时，产能类情景看不出差别`
        : (bufferDiag
          ? `缓冲类情景与基线同值的原因：${bufferDiag.kind === 'UPSTREAM_CONGESTED' ? '上游堵塞' : (bufferDiag.overloaded === false ? '目标工位未满载' : '上游不堵')}，这不是模型失效`
          : '存在与基线同值的情景，其结果不得当作有效结论');
    } else {
      scenarioBox.title = '';
    }
  }

  // DT-405：来源等级披露行。徽章只放得下三四个字，而"演示数据不得对外展示"这类
  // 硬约束必须有落点。徽章回答"哪一档"，本行回答"能不能对外说 + 为什么降级"。
  // 约定：缺等级时不写"可信"也不写"正常"，只写"待求值"（纪律 D）。
  function updateSourceLabel(label) {
    if (!label || typeof label !== 'object' || !label.level) {
      sourceBox.dataset.level = 'UNKNOWN';
      sourceLine.textContent = '来源等级:待求值';
      sourceDetail.textContent = '披露:待求值';
      sourceBox.title = '本轮未取得来源标签结果，不得按任何等级解读';
      return;
    }
    const level = String(label.level).toUpperCase();
    sourceBox.dataset.level = level;
    // M2 2026-12-07 R5（面板层）：来源标签层已经把"回退"和"降级"拆成互斥文案，
    // 但这里又按 degraded 拼了一句"（由 X 降级）"，于是回退态下并排出现
    // 「来源不可识别（由 DEMO 降级）」—— 客户把"认不出来"读成"降过级"。
    // 判据：回退态（unknown 或 degradedKind=FALLBACK）只写"不可识别"，不拼降级后缀；
    // 真降级（DEMOTE）仍要拼，且必须写清是谁降到谁。
    const isFallbackLevel = label.unknown === true || label.degradedKind === 'FALLBACK';
    const demoteNote = !isFallbackLevel && label.degraded === true
      ? `（由 ${label.declaredLabel || label.mode} 降级）`
      : '';
    sourceLine.textContent = `来源等级:${label.label || level}${demoteNote}`;
    const externalOk = label.external && label.external.allowed === true;
    const conf = Number.isFinite(label.confidencePct) ? `${label.confidencePct}%` : '未计算';
    sourceDetail.textContent = `可信度:${conf} · 对外:${externalOk ? '可展示' : '不可展示'}`;
    sourceBox.title = label.disclosure ? String(label.disclosure) : '';
  }

  // DT-307：参数版本披露行。「分明」= 三档计数各自算得出来且互不吞并，
  // 所以这一行必须把「几档演示 / 几档拟合 / 几档实测」三个数并排写出来 ——
  // 只写"已登记"是"文案非空"型判据，客户照样分不清哪些数是编的。
  // 约定同 DT-405：缺数据不写"正常"，只写"待求值"（纪律 D）。
  function updateParamRelease(release) {
    if (!release || typeof release !== 'object' || typeof release.version !== 'string' || release.version === '') {
      paramBox.dataset.state = 'UNKNOWN';
      paramLine.textContent = '参数版本:待求值';
      paramDetail.textContent = '三档口径:待求值';
      paramBox.title = '本轮未取得参数版本登记结果，不得按任何口径解读';
      return;
    }
    const counts = release.counts || {};
    const demo = Number.isFinite(counts.DEMO) ? counts.DEMO : 0;
    const fitted = Number.isFinite(counts.FITTED) ? counts.FITTED : 0;
    const measured = Number.isFinite(counts.MEASURED) ? counts.MEASURED : 0;
    const total = Number.isFinite(release.total) ? release.total : 0;
    const ok = release.ok === true && total > 0;
    paramBox.dataset.state = ok ? (release.distinguished === true ? 'OK' : 'PARTIAL') : 'BROKEN';
    paramLine.textContent = `参数版本:${release.version}${ok ? '' : '（登记不合格）'}`;
    paramDetail.textContent = `三档口径:演示 ${demo} · 拟合 ${fitted} · 实测 ${measured} / 共 ${total}`
      + ` · 对外:${release.externalSafe === true ? '可展示' : '不可展示'}`;
    paramBox.title = release.disclosure ? String(release.disclosure) : '';
  }

  return { root, update, updateRouting, updateDataBoundary, updateScenarioAudit, updateSourceLabel, updateParamRelease, showActionResult, destroy: () => root.remove() };
}

export const DT_OPS_PANEL_ID = PANEL_ID;
