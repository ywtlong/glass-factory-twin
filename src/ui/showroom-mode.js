// 展厅模式净屏辅助(U-11-01):一键隐藏四向 chrome + 全部数据面板,保留屏角微缩把手
// 与光标隐藏,场景可视区 ≥99%。解决 O-08(无"展厅/演示模式",无法一键净屏)。
//
// 与 T-073 screenmark(U 键,录屏/截图用)的差异:
//  - screenmark:JS 逐元素记录显隐还原 + 右上角演示帧标记条,面向"录屏/截图";
//  - showroom:body.showroom 类 + CSS display:none!important 隐藏(退出移除类即整体
//    还原,零状态记录、可与 screenmark 叠加互不干扰),保留右下角微缩把手 + 光标
//    隐藏,面向"展厅/大屏演示"—— 演示者不碰键盘时点一下把手即恢复。
//  - 键位:X 切换进入/退出;Esc 退出(输入框聚焦时全部不响应,避免打字冲突)。
//  - 隐藏列表与 SCREENMARK.roots 同口径(全部 UI 根元素 id;未挂载的 id 自动跳过)。
//
// 纯函数 buildShowroomCss() 供 node 断言;createShowroomMode() 工厂受 document 守卫,
// node 冒烟零 DOM 零报错。

// 默认配置(仅兜底;真实配置由 main.js 注入 SCREENMARK.roots 同口径列表)
const DEFAULT_ROOTS = [
  'brandbar', 'leftrail', 'rightrail', 'controlbar', 'bottomdock',
  'kpipanel', 'linepanel', 'temppanel', 'devicepanel', 'alarmpanel',
  'orderpanel', 'energypanel', 'tracepanel', 'simpanel', 'pickinfo',
];

const HANDLE_CSS =
  // 屏角微缩把手:右下角 28px 半透明圆点,悬浮一切之上;进入时可见,退出时隐藏
  '#showroom-handle{position:fixed;right:12px;bottom:12px;width:28px;height:28px;z-index:9999;' +
  'border-radius:50%;border:1px solid rgba(120,200,255,.35);background:rgba(10,14,20,.55);' +
  'color:rgba(160,215,255,.9);font:600 12px/26px var(--scada-mono,monospace);text-align:center;' +
  'cursor:pointer;opacity:.45;transition:opacity .18s;user-select:none;display:none;}' +
  '#showroom-handle:hover{opacity:1;}' +
  'body.showroom #showroom-handle{display:block;}' +
  // 光标隐藏:净屏演示时指针不干扰画面(容器 #app 下的 WebGL canvas)
  'body.showroom #app canvas{cursor:none;}';

// 纯函数:生成净屏隐藏规则(供 node 断言;roots 为空时仅返回把手/光标规则)
export function buildShowroomCss(roots = []) {
  const ids = (Array.isArray(roots) ? roots : [])
    .filter((id) => typeof id === 'string' && id.trim())
    .map((id) => id.trim());
  let hideRule = '';
  if (ids.length) {
    // body.showroom #a, body.showroom #b, ... {display:none!important;}
    hideRule = 'body.showroom #' + ids.join(', body.showroom #') + '{display:none!important;}';
  }
  return hideRule + HANDLE_CSS;
}

// 部分覆盖合并:调用方只传要改的字段,未提供项用默认值(与 KEYHINTS/ONBOARD 同模式)
export function normalizeShowroomSettings(overrides) {
  const src = overrides && typeof overrides === 'object' ? overrides : {};
  const key = String((src.key !== undefined ? src.key : 'X') || 'X');
  return {
    enabled: src.enabled !== undefined ? !!src.enabled : true,
    key: key.length === 1 ? key.toUpperCase() : 'X', // 规范单字符键(防多字符误配)
    roots: Array.isArray(src.roots)
      ? src.roots.filter((id) => typeof id === 'string' && id.trim())
      : DEFAULT_ROOTS.slice(),
    handleLabel: String(src.handleLabel !== undefined ? src.handleLabel : '✕'),
  };
}

// 工厂:受 document 守卫 —— node 冒烟不创建任何 DOM,仅记录状态
export function createShowroomMode({ settings } = {}) {
  const s = normalizeShowroomSettings(settings);
  const state = { enabled: s.enabled, visible: false };
  let handleEl = null;
  let styleEl = null;

  function inInput() {
    if (typeof document === 'undefined') return false;
    const ae = document.activeElement;
    return !!ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable);
  }

  function ensureDom() {
    if (typeof document === 'undefined') return false;
    if (styleEl) return true; // 已装配
    styleEl = document.createElement('style');
    styleEl.id = 'showroom-mode-css';
    styleEl.textContent = buildShowroomCss(s.roots);
    document.head.appendChild(styleEl);
    handleEl = document.createElement('div');
    handleEl.id = 'showroom-handle';
    handleEl.title = '退出展厅模式(Esc / X)';
    handleEl.textContent = s.handleLabel;
    handleEl.addEventListener('click', () => exit());
    document.body.appendChild(handleEl);
    addEventListener('keydown', onKey);
    return true;
  }

  function onKey(e) {
    if (inInput()) return; // 输入框聚焦不响应(打字冲突)
    const k = e.key && e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (state.visible && (k === 'Escape' || k === s.key)) {
      exit();
    } else if (!state.visible && k === s.key) {
      toggle();
    }
  }

  function enter() {
    if (!s.enabled) return false;
    state.visible = true;
    if (!ensureDom()) return true; // 无 DOM 环境仅记录状态(测试友好)
    document.body.classList.add('showroom');
    handleEl.style.display = 'block';
    return true;
  }

  function exit() {
    if (!state.visible) return false;
    state.visible = false;
    if (typeof document !== 'undefined') {
      document.body.classList.remove('showroom');
      if (handleEl) handleEl.style.display = 'none';
    }
    return true;
  }

  function toggle() { return state.visible ? exit() : enter(); }

  function snapshot() {
    return {
      enabled: s.enabled,
      visible: state.visible,
      key: s.key,
      roots: s.roots.slice(),
      hiddenIds: state.visible ? s.roots.slice() : [],
      handleVisible: state.visible,
      cursorHidden: state.visible,
    };
  }

  return { enter, exit, toggle, snapshot };
}
