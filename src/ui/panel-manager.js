// 统一面板框架(T-138 浮窗交互/布局/显隐重调):
//   · 中央注册表 register({id,title,group,defaultVisible,collapsible}) —— 全部数据面板集中登记;
//   · wrapPanel(root,opts) —— 为每个面板注入可折叠标题栏(标题 + 收起箭头 + 隐藏按钮),
//     点击标题折叠/展开 body,隐藏按钮触发 setVisible;折叠态与显隐态持久化 localStorage;
//   · 顶部品牌栏齿轮按钮 → openSettings() 弹出面板清单(逐项勾选显隐),选择持久化;
//   · 与既有布局外壳(layout-shell)协同:面板仍在左/右栏 flex 流内,折叠只收 body,
//     隐藏则从栏内移除显示(display:none),展示区最大化不受影响。
// 架构:纯逻辑(loadState/saveState/normalizePanel/collectVisible)与 DOM 装配分离,node 可测。
// ⑨-3(2026-11-27):上下文过滤改**分层**(来源标记 + 只看本来源清除),分层规则本身是零 DOM
//   纯函数,放在 src/sim/panel-context.js —— 本模块只消费,不另立第二份优先级规则。

import {
  pushContext, topContext, clearTopContext, clearSource, contextRows,
} from '../sim/panel-context.js';

const STORE_KEY = 'glass-factory-twin.panels';

// ---------- U-11-07 角色模式预设(8 角色感知,品牌栏选择器 + panelManager.setRole 消费) ----------
// 设计约束(与 v2.3 角色原型一致):角色只影响「呈现与优先级」,不耦合命令解析/业务逻辑 ——
// 每个角色 = 一组默认可见面板(show 列表),切角色只做显示过滤,不动数据/状态。
// id 'all' = 演示模式(全部显示,show:null);角色列表在品牌栏「角色」徽标下拉渲染。
export const ROLE_PRESETS = [
  { id: 'all', name: '演示模式', desc: '全部面板显示(新员工/通用演示)', show: null },
  { id: 'director', name: '厂长', desc: '全局概览:KPI / 订单 / 能耗 / 报警', show: ['kpipanel', 'orderpanel', 'energypanel', 'alarmpanel', 'linepanel'] },
  { id: 'production', name: '生产主管', desc: '产线状态 / 温度 / 设备 / 订单 / 追踪', show: ['linepanel', 'temppanel', 'devicepanel', 'alarmpanel', 'orderpanel', 'tracepanel'] },
  { id: 'engineer', name: '设备工程师', desc: '设备参数 / 温度曲线 / 产线 / 报警', show: ['devicepanel', 'temppanel', 'linepanel', 'alarmpanel'] },
  { id: 'quality', name: '质检员', desc: '报警 / 温度曲线 / 产线状态', show: ['alarmpanel', 'temppanel', 'linepanel'] },
  { id: 'logistics', name: '仓库物流', desc: '订单 / 片级追踪 / 产线状态', show: ['orderpanel', 'tracepanel', 'linepanel'] },
];

// 面板框架全部样式(唯一数据源;抽成纯函数供 node 断言,浏览器注入 <style>)
export function buildPanelCss() {
  return (
    // 2026-11-25 溢出治理:面板卡一律 border-box —— 原 content-box 下 width:280px + 
    //   padding 12px*2 + border 1px*2 = 306px,在 290px 栏内容区里越界 16px(#simpanel 实测)。
    //   同时加 max-width:100% 兜底,任何固定宽面板都不会再撑破栏。
    '.panel-card{display:flex;flex-direction:column;box-sizing:border-box;max-width:100%;}' +
    '.panel-body{box-sizing:border-box;min-width:0;max-width:100%;}' +
    '.panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;' +
    'padding:4px 7px 4px 9px;cursor:pointer;user-select:none;' +
    'border-bottom:1px solid var(--scada-line-soft);margin-bottom:6px;' +
    'background:linear-gradient(180deg,rgba(143,208,255,.06),rgba(143,208,255,0));}' +
    '.panel-title{color:var(--scada-text-soft);font:600 12px/1.3 var(--scada-font);' +
    'letter-spacing:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.panel-actions{display:flex;align-items:center;gap:2px;flex:none;}' +
    '.panel-caret,.panel-hide{background:transparent;border:1px solid transparent;color:var(--scada-text-faint);' +
    'font:11px/1 var(--scada-font);width:18px;height:18px;border-radius:4px;cursor:pointer;padding:0;}' +
    '.panel-caret:hover,.panel-hide:hover{color:var(--scada-text-bright);background:rgba(143,208,255,.1);}' +
    '.panel-caret{transition:transform .18s ease;}' +
    '.panel-card.collapsed .panel-caret{transform:rotate(-90deg);}' +
    '.panel-card.collapsed .panel-body{display:none;}' +
    '.panel-card.panel-hidden{display:none !important;}' +
    // U-11-07 角色模式过滤:角色激活时隐藏非角色面板(纯显示层,不写持久化,
    // 切回"演示模式/全部"即恢复用户自己的显隐配置 —— 与 panel-hidden 同优先级,
    // 定义在其后保证同时存在时角色过滤生效)
    '.panel-card.role-hide{display:none !important;}' +
    // U-11-03 上下文过滤:选中设备后非相关面板淡出聚焦(保持 DOM 与状态,退出即恢复)
    '.panel-card.ctx-dim{opacity:.14;pointer-events:none;transition:opacity .25s ease;}' +
    // V2-04 上下文过滤让位:非相关面板在淡出基础上再"收起 body"真正让出空间
    // (由 applyContext 加 .ctx-collapse;与 .collapsed 区分 —— 这是上下文态,退出即恢复,
    //  不写持久化;.ctx-dim 在前保证同时存在时淡化 + 收起叠加生效)
    '.panel-card.ctx-collapse .panel-body{display:none!important;}' +
    '.panel-card.ctx-collapse .panel-head{border-bottom:none;margin-bottom:0;}' +
    // U-11-03 上下文条:顶部居中显示当前选中上下文(设备名 + 清除按钮)
    '#contextbar{position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:7;' +
    'display:none;align-items:center;gap:10px;max-width:70vw;padding:6px 14px;' +
    'background:var(--scada-bg-strong);border:1px solid var(--scada-orange);' +
    'border-radius:var(--scada-radius);box-shadow:var(--scada-shadow);' +
    'font:12px/1.5 var(--scada-font);color:var(--scada-text-bright);letter-spacing:1px;white-space:nowrap;' +
    'overflow:hidden;text-overflow:ellipsis;}' +
    '#contextbar .ctx-tag{flex:none;color:var(--scada-orange);font-size:10px;letter-spacing:2px;' +
    'border:1px solid var(--scada-orange);border-radius:3px;padding:1px 6px;}' +
    '#contextbar .ctx-name{flex:1;overflow:hidden;text-overflow:ellipsis;font-weight:600;}' +
    '#contextbar .ctx-clear{flex:none;background:transparent;border:none;color:var(--scada-text-dim);' +
    'font:11px/1 var(--scada-font);cursor:pointer;padding:2px 4px;}' +
    '#contextbar .ctx-clear:hover{color:var(--scada-orange);}' +
    // V2-04 上下文条收边/恢复切换按钮(非相关面板让位 3D 场景的开关)
    '#contextbar .ctx-collapse-btn{flex:none;background:transparent;border:1px solid var(--scada-line);' +
    'color:var(--scada-text-dim);font:11px/1 var(--scada-font);cursor:pointer;padding:2px 8px;' +
    'border-radius:var(--scada-radius-sm);letter-spacing:1px;}' +
    '#contextbar .ctx-collapse-btn:hover{border-color:var(--scada-cyan);color:var(--scada-cyan);}' +
    // ⑨-4(2026-12-04)顶部条所有权:`#keyhintbar` 的显隐有**两个所有者** —— 上下文让位(本模块)
    //   与纯净帧隐藏(screen-mark)。旧实现两者都写内联 display 并各自缓存"原值",交叉时序下会把
    //   对方的隐藏态当原值 ⇒ 提示条永久消失 / 纯净帧内顶栏重叠。现让位改用**类**,与内联 display
    //   天然可叠加(inline 只管纯净帧、class 只管上下文),谁也不必缓存对方状态。
    '#keyhintbar.ctx-hide{display:none;}' +
    // 设置弹层
    '#panelsettings{position:fixed;top:52px;right:12px;z-index:6;width:248px;max-height:70vh;overflow:auto;' +
    'background:var(--scada-bg-strong);border:1px solid var(--scada-line-strong);border-radius:var(--scada-radius);' +
    'box-shadow:var(--scada-shadow);padding:10px 12px 12px;font:12px/1.4 var(--scada-font);color:var(--scada-text);}' +
    // V2-02 设置弹层下拉态:从齿轮按钮正下方弹出(left/top 由 openSettings 动态定位),
    // 优先级高于右栏面板(z-index 6 → 8),不与右栏重叠;down 类用于区分下拉锚定态。
    // 注意:不可用 top:auto!important 覆盖定位 —— openSettings 动态写入 style.top/left,
    // 若声明 !important 会压过内联定位,导致下拉框锚定失效(top 回退默认 52px)。改用 z-index 提升。
    '#panelsettings.ps-dropdown{z-index:8;}' +
    '#panelsettings h4{margin:0 0 8px;color:var(--scada-cyan);font-size:12px;letter-spacing:2px;' +
    'display:flex;align-items:center;justify-content:space-between;}' +
    '#panelsettings .ps-grp{color:var(--scada-text-dim);font-size:10px;letter-spacing:2px;margin:9px 0 3px;}' +
    '#panelsettings label{display:flex;align-items:center;gap:8px;padding:3px 4px;border-radius:4px;cursor:pointer;}' +
    '#panelsettings label:hover{background:rgba(143,208,255,.08);}' +
    '#panelsettings input{accent-color:var(--scada-cyan);width:14px;height:14px;}' +
    '#panelsettings .ps-foot{margin-top:10px;border-top:1px solid var(--scada-line-soft);padding-top:8px;' +
    'display:flex;gap:6px;justify-content:flex-end;}' +
    '#panelsettings button{background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);' +
    'color:var(--scada-text);font:11px var(--scada-font);padding:3px 10px;border-radius:var(--scada-radius-sm);cursor:pointer;}' +
    '#panelsettings button:hover{background:var(--scada-btn-hover);}' +
    // 品牌栏齿轮按钮
    '#brandbar .brand-gear{margin-left:8px;flex:none;width:22px;height:22px;border-radius:5px;cursor:pointer;' +
    'pointer-events:auto;background:rgba(143,208,255,.08);border:1px solid var(--scada-line);color:var(--scada-text-soft);' +
    'font:13px/1 var(--scada-font);display:flex;align-items:center;justify-content:center;}' +
    '#brandbar .brand-gear:hover{color:var(--scada-cyan);border-color:var(--scada-cyan);}'
  );
}

export function loadPanelState() {
  try {
    const raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(STORE_KEY) : null;
    if (!raw) return { visible: {}, collapsed: {} };
    const o = JSON.parse(raw);
    return { visible: o.visible && typeof o.visible === 'object' ? o.visible : {}, collapsed: o.collapsed && typeof o.collapsed === 'object' ? o.collapsed : {} };
  } catch { return { visible: {}, collapsed: {} }; }
}
export function savePanelState(state) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch { /* 隐私模式静默 */ }
}

export function normalizePanel(p) {
  return {
    id: String(p.id),
    title: String(p.title || p.id),
    group: String(p.group || 'other'),
    defaultVisible: p.defaultVisible !== false,
    collapsible: p.collapsible !== false,
  };
}

export function createPanelManager() {
  const panels = new Map(); // id -> normalized
  const roots = new Map(); // id -> root element
  const state = loadPanelState();
  let settingsEl = null;

  // ---------- 样式(唯一数据源;buildPanelCss 纯函数,node 可断言) ----------
  if (typeof document !== 'undefined') {
    const cs = document.createElement('style');
    cs.id = 'panel-manager-css';
    cs.textContent = buildPanelCss();
    document.head.appendChild(cs);
  }

  // ---------- 注册 + 包裹 ----------
  function register(p) {
    const np = normalizePanel(p);
    panels.set(np.id, np);
    return np;
  }

  function wrapPanel(root, { id, title, collapsible = true } = {}) {
    const np = register({ id, title, collapsible });
    roots.set(id, root);
    root.dataset.panelId = id;
    root.classList.add('panel-card');

    const head = document.createElement('div');
    head.className = 'panel-head';
    const titleEl = document.createElement('span');
    titleEl.className = 'panel-title';
    titleEl.textContent = np.title;
    head.appendChild(titleEl);

    const actions = document.createElement('span');
    actions.className = 'panel-actions';
    if (np.collapsible) {
      const caret = document.createElement('button');
      caret.className = 'panel-caret';
      caret.textContent = '▾';
      caret.title = '展开 / 收起';
      caret.addEventListener('click', (e) => { e.stopPropagation(); toggleCollapse(id); });
      actions.appendChild(caret);
    }
    const hide = document.createElement('button');
    hide.className = 'panel-hide';
    hide.textContent = '✕';
    hide.title = '隐藏此面板(可在品牌栏齿轮重新显示)';
    hide.addEventListener('click', (e) => { e.stopPropagation(); setVisible(id, false); });
    actions.appendChild(hide);
    head.appendChild(actions);

    // 标题点击 = 折叠/展开(整条 head 可点,按钮已 stopPropagation)
    head.addEventListener('click', () => { if (np.collapsible) toggleCollapse(id); });

    const body = document.createElement('div');
    body.className = 'panel-body';
    while (root.firstChild) body.appendChild(root.firstChild);
    root.appendChild(head);
    root.appendChild(body);

    // 恢复持久化状态
    if (state.collapsed[id]) root.classList.add('collapsed');
    const vis = (id in state.visible) ? !!state.visible[id] : np.defaultVisible;
    if (!vis) root.classList.add('panel-hidden');
    return root;
  }

  function persist() {
    const visible = {};
    const collapsed = {};
    panels.forEach((p, id) => {
      const root = roots.get(id);
      if (!root) return;
      const hidden = root.classList.contains('panel-hidden');
      // 仅在偏离默认值时记录,减少存储体积
      if (hidden !== !p.defaultVisible) visible[id] = !hidden;
      collapsed[id] = root.classList.contains('collapsed');
    });
    savePanelState({ visible, collapsed });
  }

  function toggleCollapse(id) {
    const root = roots.get(id);
    if (!root) return;
    root.classList.toggle('collapsed');
    persist();
  }
  function setVisible(id, vis) {
    const root = roots.get(id);
    if (!root) return;
    root.classList.toggle('panel-hidden', !vis);
    persist();
    if (settingsEl) renderSettings();
  }
  function isVisible(id) {
    const root = roots.get(id);
    return root ? !root.classList.contains('panel-hidden') : false;
  }
  function toggle(id) {
    const root = roots.get(id);
    if (root) setVisible(id, root.classList.contains('panel-hidden'));
  }

  // ---------- U-11-03 上下文过滤(选中设备 → 非相关面板淡出聚焦) ----------
  // ctx = null 清除;或 { type:'device', id, name, keep:[保持不淡出的面板 id], collapse?:bool }。
  // 实现:全部已注册面板(含后续注册)实时遍历加/移 ctx-dim 类 —— 只改视觉
  // (opacity + pointer-events),不动显隐/折叠持久化状态,退出上下文即完整恢复,
  // 与用户手动折叠/隐藏互不干扰。
  // V2-04:collapse=true 时另加 .ctx-collapse,非相关面板"收起 body"真正让出空间
  // (上下文让位,把 3D 场景最大化;退出即恢复,不写持久化)。
  //
  // ⑨-3(2026-11-27)分层:单槽 → 来源标记栈(drilldown < device,规则在 sim/panel-context.js)。
  //   · setContext(ctx)   = 压入该来源's 一层(同源覆盖);ctx.source 缺省按 type 推断(device)。
  //   · setContext(null)  = 只弹**最高优先级**来源(与"清除"按钮同语义)。
  //   · clearContext(src) = 只清本来源(谁写谁清),清完自动回退下一层。
  //   `context` 是栈顶派生值,不单独写入 —— 避免"栈说留 2 个、context 说留 1 个"的双事实源。
  let context = null;      // 生效上下文(= 栈顶派生;只读)
  let contextStack = [];   // 分层上下文栈(空 = 全局面板)
  let contextBar = null;

  function applyContext() {
    const wantsCollapse = !!(context && context.collapse);
    panels.forEach((p, id) => {
      const root = roots.get(id);
      if (!root) return;
      const dim = !!context && !context.keep.includes(id);
      root.classList.toggle('ctx-dim', dim);
      // V2-04:上下文让位 —— 非相关面板(且上下文开启 collapse)收起 body
      root.classList.toggle('ctx-collapse', wantsCollapse && dim);
    });
    if (contextBar) {
      contextBar.style.display = context ? 'flex' : 'none';
      if (context) {
        const n = contextBar.querySelector('.ctx-name');
        if (n) n.textContent = context.name;
      }
      // 上下文条:开启让位时显示"仅本设备"切换按钮(collapse 开/关)
      const collapseBtn = contextBar.querySelector('.ctx-collapse-btn');
      if (collapseBtn) {
        collapseBtn.textContent = wantsCollapse ? '🡒 恢复全局' : '🡒 收边让位';
        collapseBtn.title = wantsCollapse ? '退出收边,恢复全局面板' : '收起非相关面板,让位 3D 场景';
        collapseBtn.style.color = wantsCollapse ? 'var(--scada-green-bright)' : 'var(--scada-text-dim)';
      }
    }
    // P1-1 顶部条互斥:contextbar(top:52 z7)与 keyhintbar(top:54 z2)同位叠加,
    // 上下文条激活时提示条让位隐藏,退出上下文自动恢复显示。
    // 纯视觉让位:不触碰 help-system 内部 interacted/faded 状态,H 键帮助浮层不受影响。
    // ⑨-4(2026-12-04):让位改**只加/去 class `ctx-hide`**(CSS 见 buildPanelCss),
    //   不再写内联 display、不再缓存 data-prevDisplay —— 内联 display 的所有者是
    //   screen-mark(纯净帧),两者叠加时谁也不需要知道对方写过什么,交叉时序不会互相污染。
    if (typeof document !== 'undefined') {
      const hint = document.getElementById('keyhintbar');
      if (hint) hint.classList.toggle('ctx-hide', !!context);
    }
  }

  // 上下文条装配:首次需要时创建一次(不随清除销毁,便于再次入栈复用)
  function ensureContextBar() {
    if (contextBar || typeof document === 'undefined') return;
    contextBar = document.createElement('div');
    contextBar.id = 'contextbar';
    contextBar.innerHTML =
      '<span class="ctx-tag">上下文</span>' +
      '<span class="ctx-name"></span>' +
      '<span class="ctx-collapse-btn" role="button" tabindex="0" title="收起非相关面板,让位 3D 场景"></span>' +
      '<button class="ctx-clear" title="清除当前上下文(只清最上一层来源,回退其余层)">✕ 清除</button>';
    contextBar.querySelector('.ctx-clear').addEventListener('click', () => setContext(null));
    contextBar.querySelector('.ctx-collapse-btn').addEventListener('click', () => {
      if (!context) return;
      // 收边开关只改**当前生效来源**那一层,不触碰其他来源(分层后不得写派生值)
      contextStack = contextStack.map((e) =>
        (e && e.source === context.source ? { ...e, collapse: !e.collapse } : e));
      syncContext();
    });
    document.body.appendChild(contextBar);
  }

  // 栈 → 生效上下文 → DOM(单一入口;任何来源变更后都必须经此同步)
  function syncContext() {
    const top = topContext(contextStack);
    context = top
      ? {
        type: top.type, id: top.id, name: top.name,
        keep: top.keep, collapse: !!top.collapse, source: top.source,
      }
      : null;
    if (context) ensureContextBar();
    applyContext();
  }

  function setContext(ctx) {
    // ctx = null:清除**最高优先级**来源(不误伤其他来源;空栈时即等于"恢复全局")
    if (!ctx) { contextStack = clearTopContext(contextStack); syncContext(); return; }
    const source = String(ctx.source || ctx.type || 'device');
    // ⑨-3:同源覆盖、异源并存(优先级 drilldown < device),规则在 sim/panel-context.js
    contextStack = pushContext(contextStack, { ...ctx, source });
    syncContext();
  }

  // 只清指定来源(谁写谁清):设备取消选中只清 device,导航上下文自动回退为生效层
  function clearContext(source) {
    contextStack = clearSource(contextStack, source);
    syncContext();
  }

  function list() {
    const out = [];
    panels.forEach((p, id) => {
      const root = roots.get(id);
      out.push({
        id, title: p.title, group: p.group,
        visible: root ? !root.classList.contains('panel-hidden') : p.defaultVisible,
        collapsed: root ? root.classList.contains('collapsed') : false,
      });
    });
    return out;
  }

  // ---------- U-11-07 角色模式(品牌栏选择器调用;纯显示层,不写持久化) ----------
  // setRole(roleId):roleId 匹配 ROLE_PRESETS 且 show 列表 → 非角色面板加 role-hide;
  // 'all'/未知/null → 移除全部 role-hide(恢复用户自己的显隐配置)。
  // 与 setContext(淡化聚焦)叠加互不干扰:ctx-dim 淡化保留,role-hide 隐藏过滤。
  let role = null; // 当前角色预设对象(或 null = 演示模式/全部)

  function setRole(roleId) {
    const preset = (roleId && ROLE_PRESETS.find((r) => r.id === roleId)) || null;
    role = preset && preset.show ? preset : null;
    panels.forEach((p, id) => {
      const root = roots.get(id);
      if (!root) return;
      if (role) root.classList.toggle('role-hide', !role.show.includes(id));
      else root.classList.remove('role-hide');
    });
    return !!preset;
  }


  // ---------- 设置弹层(齿轮) ----------
  function closeSettings() {
    if (settingsEl) { settingsEl.remove(); settingsEl = null; }
  }
  function renderSettings() {
    if (!settingsEl) return;
    const groups = {};
    list().forEach((p) => { (groups[p.group] = groups[p.group] || []).push(p); });
    const grpName = { info: '信息面板', monitor: '监控面板', alarm: '报警' };
    const html =
      '<h4>面板显示设置 <button data-act="close" title="关闭">✕</button></h4>' +
      Object.keys(groups).map((g) =>
        '<div class="ps-grp">' + (grpName[g] || g) + '</div>' +
        groups[g].map((p) =>
          '<label><input type="checkbox" data-panel="' + p.id + '"' + (p.visible ? ' checked' : '') + '/>' +
          '<span>' + p.title + '</span></label>'
        ).join('')
      ).join('') +
      '<div class="ps-foot"><button data-act="showall">全部显示</button>' +
      '<button data-act="hideall">全部隐藏</button></div>';
    settingsEl.innerHTML = html;
    settingsEl.querySelector('[data-act="close"]').addEventListener('click', closeSettings);
    settingsEl.querySelectorAll('input[data-panel]').forEach((cb) => {
      cb.addEventListener('change', () => setVisible(cb.dataset.panel, cb.checked));
    });
    settingsEl.querySelector('[data-act="showall"]').addEventListener('click', () => {
      list().forEach((p) => setVisible(p.id, true));
    });
    settingsEl.querySelector('[data-act="hideall"]').addEventListener('click', () => {
      list().forEach((p) => setVisible(p.id, false));
    });
  }
  function openSettings() {
    if (settingsEl) { closeSettings(); return; }
    settingsEl = document.createElement('div');
    settingsEl.id = 'panelsettings';
    // V2-02 设置弹层改下拉:从齿轮按钮正下方弹出(锚定按钮 right 边缘 + bottom 边缘),
    // 不再 fixed 右上盖住右栏面板;超出视口底部则上移回弹。
    const gear = document.querySelector('.brand-gear');
    if (gear && typeof document !== 'undefined') {
      const gr = gear.getBoundingClientRect();
      settingsEl.classList.add('ps-dropdown');
      let left = gr.right - 248; // 右缘对齐齿轮右缘(默认宽 248)
      left = Math.max(8, Math.min(innerWidth - 248 - 8, left));
      let top = gr.bottom + 6;
      const estH = 70 * 8; // 估算最大高度(70vh),超视口回弹
      if (top + estH > innerHeight) top = Math.max(8, gr.top - estH);
      settingsEl.style.left = `${Math.round(left)}px`;
      settingsEl.style.top = `${Math.round(top)}px`;
    }
    document.body.appendChild(settingsEl);
    renderSettings();
  }
  // 点击空白处关闭
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      if (settingsEl && !settingsEl.contains(e.target) && !(e.target.closest && e.target.closest('.brand-gear'))) closeSettings();
    }, true);
  }

  // 品牌栏齿轮按钮
  function mountGear(brandEl) {
    if (!brandEl) return;
    const gear = document.createElement('button');
    gear.className = 'brand-gear';
    gear.textContent = '⚙';
    gear.title = '面板显示设置(勾选显示/隐藏各数据面板)';
    gear.addEventListener('click', (e) => { e.stopPropagation(); openSettings(); });
    brandEl.appendChild(gear);
  }

  function snapshot() {
    const ctxRows = contextRows(contextStack);
    return {
      panelCount: panels.size,
      list: list(),
      settingsOpen: !!settingsEl,
      settingsDropdown: !!settingsEl && settingsEl.classList.contains('ps-dropdown'),
      context: context ? { type: context.type, id: context.id, name: context.name, keep: context.keep.slice(), collapse: !!context.collapse, source: context.source } : null,
      // ⑨-3:分层台账(谁在栈里 / 谁生效),供调试钩子与真机探针核对分层语义
      contextStack: ctxRows,
      contextSources: ctxRows.map((r) => r.source),
      activeContextSource: context ? context.source : null,
      dimmedIds: context ? list().filter((p) => !context.keep.includes(p.id) && p.visible).map((p) => p.id) : [],
      collapsedIds: context ? list().filter((p) => !context.keep.includes(p.id) && p.visible).map((p) => p.id) : [],
      role: role ? { id: role.id, name: role.name, show: role.show.slice() } : null,
      roleHiddenIds: role ? list().filter((p) => !role.show.includes(p.id) && p.visible).map((p) => p.id) : [],
    };
  }

  return {
    register, wrapPanel, toggleCollapse, setVisible, isVisible, toggle, list,
    openSettings, closeSettings, mountGear, setContext, clearContext, setRole, snapshot,
  };
}
