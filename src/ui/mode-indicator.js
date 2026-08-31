// V2-05 模式指示器(监控 / 仿真 / 巡检) —— 独立组件,零 THREE,node 可测。
// 职责:
//   1. MODE 常量:三种模式 id(monitor 监控 / simulation 仿真 / inspection 巡检),默认 simulation;
//   2. MODE_META 表:每模式的数据层语义(label 中文 / tag 英文 / desc 语义 / tone 色调),
//      供 main.js 等上层接线消费(仅数据,不涉渲染);
//   3. normalizeMode(mode):合法模式归一,非法/缺失回退 'simulation'(错误预防);
//   4. buildModeCss():模式徽标 + 下拉的 CSS 文本(纯函数,node 可断言);
//   5. buildModeHtml(mode):徽标 + 下拉的 HTML 字符串,声明当前模式文本(监控/仿真/巡检);
//   6. createModeIndicator({ mode, onSelect }):工厂。返回
//      { root, setMode, requestMode, confirmMode, cancelMode, getMode, snapshot }。
//      · setMode(mode):直接落地当前模式(更新徽标 data-mode/文本),不经确认;
//      · requestMode(mode):模式切换入口 —— 先记录 pending,经 confirmMode 提交才生效;
//      · confirmMode():提交 pending(二次确认,未确认不生效);cancelMode():丢弃 pending;
//      · onSelect(mode):请求切换时回调(上层可弹确认框 / 记录审计),confirm 由上层调用 confirmMode。
//  模式语义(仅数据层):monitor=实时数据/高级灰、simulation=演示数据/高亮、inspection=巡视动画。
//  零 THREE / 零 DOM 依赖:node 下 createModeIndicator 仍返回完整状态机(root=null,状态机可测)。

// ---------- MODE 常量 + 语义表 ----------
export const MODE = Object.freeze({
  SURVEILLANCE: 'monitor', // 监控(实时数据 / 高级灰)
  SIMULATION: 'simulation', // 仿真(演示数据 / 高亮)
  INSPECTION: 'inspection', // 巡检(巡视动画)
});

export const DEFAULT_MODE = MODE.SIMULATION;

// 模式语义(仅数据层,供上层消费):label 中文 / tag 英文 / desc 语义 / tone 色调 / color 强调色
export const MODE_META = Object.freeze({
  [MODE.SURVEILLANCE]: {
    id: MODE.SURVEILLANCE,
    label: '监控',
    tag: 'MONITOR',
    desc: '实时数据',
    tone: '高级灰',
    color: '#8fa2b8',
  },
  [MODE.SIMULATION]: {
    id: MODE.SIMULATION,
    label: '仿真',
    tag: 'SIMULATION',
    desc: '演示数据',
    tone: '高亮',
    color: '#8fd0ff',
  },
  [MODE.INSPECTION]: {
    id: MODE.INSPECTION,
    label: '巡检',
    tag: 'INSPECTION',
    desc: '巡视动画',
    tone: '高亮',
    color: '#7fbf7f',
  },
});

const MODE_IDS = Object.freeze([MODE.SURVEILLANCE, MODE.SIMULATION, MODE.INSPECTION]);

// 合法模式归一:合法返回该模式,非法/缺失回退默认仿真(错误预防)
export function normalizeMode(mode) {
  if (mode && MODE_IDS.includes(mode)) return mode;
  return DEFAULT_MODE;
}

// 取模式语义元数据(非法回退默认模式语义)
export function modeMeta(mode) {
  return MODE_META[normalizeMode(mode)];
}

// 取模式中文文本(监控/仿真/巡检)
export function modeLabel(mode) {
  return modeMeta(mode).label;
}

// ---------- CSS(纯函数) ----------
// 模式徽标 + 下拉:品牌栏右侧「模式」徽标,点击展开模式列表(当前模式高亮)。
// 复用 SCADA 主题令牌(--scada-*),与角色选择器(brand-bar)同风格。
export function buildModeCss() {
  return (
    // 徽标根(作为 brandbar 子元素,flex 自适应)
    '#modeindicator{position:relative;margin-left:6px;flex:none;user-select:none;' +
    'display:flex;align-items:center;}' +
    // 模式徽标按钮
    '#modebtn{display:flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:5px;' +
    'cursor:pointer;pointer-events:auto;background:rgba(143,208,255,.08);border:1px solid var(--scada-line);' +
    'color:var(--scada-text-soft);font:12px/1 var(--scada-font);letter-spacing:1px;white-space:nowrap;}' +
    '#modebtn:hover{border-color:var(--scada-cyan);color:var(--scada-cyan);}' +
    '#modebtn .mode-ico{font-size:11px;line-height:1;}' +
    // 模式强调色(经 data-mode 变换,体现语义色调)
    '#modeindicator[data-mode="monitor"] #modebtn{border-color:rgba(143,162,184,.5);color:#aebccd;}' +
    '#modeindicator[data-mode="simulation"] #modebtn{border-color:var(--scada-cyan);color:var(--scada-cyan);}' +
    '#modeindicator[data-mode="inspection"] #modebtn{border-color:rgba(127,191,127,.55);color:#9ed09e;}' +
    // 下拉容器
    '#modepicker{position:absolute;top:calc(100% + 6px);right:0;z-index:9;display:none;' +
    'min-width:172px;background:var(--scada-bg-strong);border:1px solid var(--scada-line-strong);' +
    'border-radius:var(--scada-radius);box-shadow:var(--scada-shadow);padding:6px;' +
    'font:12px/1.5 var(--scada-font);color:var(--scada-text);}' +
    '#modepicker.open{display:block;}' +
    '#modepicker .mode-item{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:5px;' +
    'cursor:pointer;}' +
    '#modepicker .mode-item:hover{background:rgba(143,208,255,.1);}' +
    '#modepicker .mode-item.on{background:rgba(90,190,255,.16);outline:1px solid var(--scada-cyan);}' +
    '#modepicker .mode-item b{color:var(--scada-text-bright);font-weight:600;letter-spacing:2px;}' +
    '#modepicker .mode-item.on b{color:var(--scada-cyan);}' +
    '#modepicker .mode-item span{color:var(--scada-text-faint);font-size:10px;letter-spacing:.5px;}' +
    // 待确认提示(选中但未 commit 时闪烁,示意"需二次确认")
    '@keyframes mode-pending-flash{0%,100%{border-color:var(--scada-orange);color:var(--scada-orange);}' +
    '50%{border-color:rgba(255,154,60,.35);}}' +
    '#modepicker.pending .mode-item.on{animation:mode-pending-flash .9s ease infinite;}'
  );
}

// ---------- HTML(纯函数) ----------
// 徽标 + 下拉 HTML,声明当前模式文本(监控/仿真/巡检)。mode 归一;下拉含全部三模式(当前高亮)。
export function buildModeHtml(mode) {
  const cur = normalizeMode(mode);
  const curMeta = modeMeta(cur);
  const items = MODE_IDS.map((id) => {
    const m = MODE_META[id];
    const on = id === cur ? ' on' : '';
    return '<div class="mode-item' + on + '" data-mode="' + id + '">' +
      '<b>' + m.label + '</b><span>' + m.tag + ' · ' + m.desc + '</span></div>';
  }).join('');
  return (
    '<div id="modeindicator" data-mode="' + cur + '" style="pointer-events:auto;">' +
    '<button id="modebtn" type="button" title="模式切换(需二次确认)" ' +
    'aria-label="当前模式: ' + curMeta.label + '">' +
    '<span class="mode-ico">◈</span><span id="modelabel">' + curMeta.label + '</span></button>' +
    '<div id="modepicker">' + items + '</div>' +
    '</div>'
  );
}

// ---------- 工厂 ----------
// createModeIndicator({mode, onSelect}):
//   · mode:初始模式(归一,默认 simulation);
//   · onSelect(mode):requestMode 请求切换时回调(上层确认/审计),confirm 由上层调 confirmMode。
// 返回 { root, setMode, requestMode, confirmMode, cancelMode, getMode, snapshot }。
// node(无 document)下 root=null,状态机仍完整可测。
export function createModeIndicator({ mode = DEFAULT_MODE, onSelect } = {}) {
  let current = normalizeMode(mode); // 当前已生效模式
  let pending = null; // 待确认模式(null = 无),二次确认未 commit 不生效
  const cb = typeof onSelect === 'function' ? onSelect : null;

  let root = null;
  let badge = null; // #modebtn
  let label = null; // #modelabel
  let picker = null; // #modepicker
  const isDom = typeof document !== 'undefined' && typeof document.createElement === 'function';

  // 是否有效提交(供 confirmMode 使用):pending 存在且 ≠ 当前
  const hasCommit = () => pending !== null && pending !== current;

  // 刷新徽标文本 / data-mode
  function syncBadge() {
    const meta = modeMeta(current);
    if (root) root.setAttribute('data-mode', current);
    if (label) label.textContent = meta.label;
    if (badge) badge.setAttribute('aria-label', '当前模式: ' + meta.label);
  }

  // 渲染下拉当前高亮
  function syncPicker() {
    if (!picker) return;
    picker.querySelectorAll('.mode-item').forEach((el) => {
      el.classList.toggle('on', el.dataset.mode === current);
    });
    picker.classList.toggle('pending', hasCommit());
  }

  // 直接落地当前模式(不经确认;用于初始化/程序化设值)
  function setMode(mode) {
    const m = normalizeMode(mode);
    current = m;
    if (m === pending) pending = null; // 已落地 → 无待确认
    syncBadge();
    syncPicker();
    return m;
  }

  // 请求切换(二次确认入口):记录 pending,回调 onSelect;未 confirm 不生效
  function requestMode(mode) {
    const m = normalizeMode(mode);
    if (m === current) {
      pending = null; // 切回当前 → 清待确认
      syncPicker();
      return false;
    }
    pending = m; // 记录待确认
    syncPicker();
    if (cb) cb(m);
    return true;
  }

  // 提交 pending(二次确认):未确认不生效,confirm 后生效;返回是否已生效
  function confirmMode() {
    if (!hasCommit()) {
      // 无待确认 → 冗余确认视为无效(但不抹掉当前)
      return false;
    }
    current = pending;
    pending = null;
    syncBadge();
    syncPicker();
    return true;
  }

  // 丢弃 pending(取消确认)
  function cancelMode() {
    const had = hasCommit();
    pending = null;
    if (picker) picker.classList.remove('pending');
    return had;
  }

  function getMode() {
    return current;
  }

  // 下拉选择实际模式项 → requestMode
  function onItemClick(m) {
    requestMode(m);
  }

  if (isDom) {
    // 注入 CSS
    const css = document.createElement('style');
    css.id = 'mode-indicator-css';
    css.textContent = buildModeCss();
    document.head.appendChild(css);

    // 构建 DOM
    const wrap = document.createElement('div');
    wrap.innerHTML = buildModeHtml(current);
    root = wrap.firstElementChild;
    badge = root.querySelector('#modebtn');
    label = root.querySelector('#modelabel');
    picker = root.querySelector('#modepicker');

    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      picker.classList.toggle('open');
    });
    picker.querySelectorAll('.mode-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onItemClick(el.dataset.mode);
        picker.classList.remove('open');
      });
    });
    // 点击徽标外收起下拉
    document.addEventListener('pointerdown', (e) => {
      if (picker && picker.classList.contains('open') &&
        !picker.contains(e.target) && e.target.id !== 'modebtn' &&
        !(root && root.contains(e.target))) {
        picker.classList.remove('open');
      }
    });
  }

  function snapshot() {
    return {
      currentMode: current,
      normalized: normalizeMode(current),
      pendingMode: pending,
      confirmed: pending === null,
      awaitingConfirm: hasCommit(),
      modeLabel: modeLabel(current),
      meta: modeMeta(current),
      hasDom: !!root,
      rootId: root ? root.id : null,
      badgeText: root && label ? label.textContent : modeLabel(current),
      css: typeof buildModeCss === 'function' ? true : false,
    };
  }

  return {
    root,
    setMode,
    requestMode,
    confirmMode,
    cancelMode,
    getMode,
    snapshot,
  };
}
