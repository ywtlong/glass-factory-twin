// 布局外壳(T-102 全面梳理重构:操作与展示区域重构)
// 解决两大痛点:① 11+ 个常驻浮窗环绕 3D 视口四边、永久遮挡数字孪生显示区;
//   ② 像素硬编码定位脆弱、窄窗口下浮窗互相重叠(历史补丁 T-093/094/095/097/098)。
// 设计(遵循 GB/T 25000.51 易用性 + 展示区最大化):
//   · 左/右边缘栏:分别收纳信息类面板(产线/温度/追踪)与监控类面板(KPI/订单/能耗),
//     默认收起为 30px 细边条,悬停临时展开、点击把手钉住展开 —— 展示区默认最大化,
//     需要看数据时再唤出,遮挡≈0;
//   · 底部控制台:把原先分散在右下角的 6 条操作条(后期效果/相机效果/多视角/模式/
//     性能/演示控制台)合并为单一水平控制条,消除右侧浮窗堆叠;
//   · 栏/台容器透明且无底色(面板自带卡片底色),栏间隙 pointer-events:none,
//     保证 3D 显示区与交互不被容器拦截;
//   · 设备参数面板仍按需从右侧滑入,右栏展开时自动右移避让。
// 视觉唯一数据源:本模块注入的 #layout-shell-css(SCADA 主题变量 --scada-*)。

const RAIL_W = 330; // 边缘栏展开宽度
const HANDLE_W = 30; // 收起态可见把手宽度

// 布局样式(唯一数据源,纯函数 node 可测):边缘栏收起/钉住/peek、把手、底部 dock。
// U-11-04 变更:移除「收起态 :hover 整栏展开」(原 O-10 误触 3D 场景),改为屏边 8px 透明
// 触发带 .rail-trigger + .peek 临时展开态;把手仅 click 钉住。
export function buildRailCss() {
  return `
  #leftrail,#rightrail{position:fixed;top:0;bottom:0;width:${RAIL_W}px;z-index:4;
    display:flex;flex-direction:column;gap:10px;padding:48px 10px 12px;
    pointer-events:none;transition:transform .22s ease;
    /* P0-1 视口约束:小视口(高≤700)下展开态面板总高超出 → 栏内滚动代替溢出屏幕;
       scrollbar-gutter 预留滚动槽防出现/消失时内容跳动;窄高视口才启用,宽屏不受影响 */
    overflow-y:auto;scrollbar-gutter:stable;overflow-x:hidden;}
  #leftrail,#rightrail{scrollbar-width:thin;scrollbar-color:var(--scada-line) transparent;}
  /* 小屏(高≤700)下栏内面板允许收缩到内容最小高度,让滚动条接管:面板 flex-shrink 默认 0
     (保持固有高度)不变;这里仅收窄 gap 与 padding 争取可视空间 */
  @media (max-height:700px){
    #leftrail,#rightrail{gap:6px;padding:44px 8px 8px;}
  }
  #leftrail{left:0;}
  #rightrail{right:0;}
  /* 栏内面板(卡片自带底色)作为可交互表面;栏容器与间隙透传 3D 交互;
     P0-1:flex 收缩允许(max-height 约束),面板 body 自身有 max-height/overflow 的不受影响 */
  #leftrail>*,#rightrail>*{pointer-events:auto;flex:0 1 auto;max-width:100%;min-height:0;}
  /* 收起态:面板区移出视口,仅留把手可见;
     P0-4:面板本体随 transform 移出屏幕但仍可命中/进 Tab 序 —— 收起时隐藏面板
     (visibility 不触发重排,比 display 更稳,过渡动画不被打断);把手自身不在子面板选择器内,不受影响 */
  #leftrail.collapsed,#rightrail.collapsed{visibility:visible;}
  #leftrail.collapsed>*,#rightrail.collapsed>*{visibility:hidden;}
  #leftrail.collapsed>.rail-handle,#rightrail.collapsed>.rail-handle{visibility:visible;}
  /* 钉住/peek 展开态(无 collapsed 类)面板自然可见,无需额外规则 */
  #leftrail.collapsed{transform:translateX(-${RAIL_W - HANDLE_W}px);}
  #rightrail.collapsed{transform:translateX(${RAIL_W - HANDLE_W}px);}
  /* 钉住态强制展开;U-11-04:移除原「collapsed:hover 整栏展开」,改由屏边 .rail-trigger 触发 */
  #leftrail.pinned,#rightrail.pinned{transform:translateX(0);}
  /* U-11-04:屏边 8px 透明触发带(rail-trigger)—— 仅鼠标移到视口最左/右 8px 才临时展开,
     避让 3D 场景操作区;把手仅 click 钉住;peek 态(鼠标在边带/栏内)临时展开 */
  .rail-trigger{position:fixed;top:0;bottom:0;width:8px;z-index:4;pointer-events:auto;}
  #leftrail-trigger{left:0;}
  #rightrail-trigger{right:0;}
  #leftrail.peek,#rightrail.peek{transform:translateX(0);}
  .rail-handle{position:absolute;top:50%;transform:translateY(-50%);
    width:${HANDLE_W}px;height:104px;display:flex;align-items:center;justify-content:center;
    writing-mode:vertical-rl;letter-spacing:4px;font-size:12px;cursor:pointer;
    color:var(--scada-text-dim);background:var(--scada-bg);border:1px solid var(--scada-line);
    pointer-events:auto;user-select:none;transition:color .15s,border-color .15s;}
  #leftrail .rail-handle{right:-1px;border-radius:0 8px 8px 0;}
  #rightrail .rail-handle{left:-1px;border-radius:8px 0 0 8px;}
  .rail-handle:hover{color:var(--scada-orange);border-color:var(--scada-orange);}
  .rail-handle b{font-weight:600;color:var(--scada-text-soft);}
  #bottomdock{position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:4;
    display:flex;flex-wrap:wrap;justify-content:center;gap:8px;row-gap:6px;align-items:flex-end;
    width:max-content;max-width:calc(100vw - 16px);pointer-events:none;
    /* P0-2 视口约束:换行后容器仍以视口为硬上限,内部子条限宽自适应(见 control-bar) */
    max-height:calc(100vh - 120px);overflow-y:auto;}
  #bottomdock>*{pointer-events:auto;}
  #bottomdock .dock-sep{width:1px;align-self:stretch;min-height:30px;
    background:var(--scada-line);opacity:.5;margin:3px 2px;}
  `;
}

export function createLayoutShell() {
  // ---------- 布局样式(唯一数据源) ----------
  const cs = document.createElement('style');
  cs.id = 'layout-shell-css';
  cs.textContent = buildRailCss();
  document.head.appendChild(cs);

  // ---------- 容器 ----------
  const leftRail = document.createElement('div'); leftRail.id = 'leftrail'; leftRail.className = 'collapsed';
  const rightRail = document.createElement('div'); rightRail.id = 'rightrail'; rightRail.className = 'collapsed';
  const bottomDock = document.createElement('div'); bottomDock.id = 'bottomdock';
  document.body.append(leftRail, rightRail, bottomDock);

  // ---------- 把手(点击=钉住/取消钉住;悬停临时展开由 CSS 处理) ----------
  // P0-4:aria-hidden 随收起/展开同步(收起态面板视觉隐藏,辅助技术同步跳过)
  function syncRailAria(rail) {
    const collapsed = rail.classList.contains('collapsed');
    rail.querySelectorAll(':scope > *:not(.rail-handle)').forEach((p) => {
      p.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
    });
  }
  const mkHandle = (rail, label) => {
    const h = document.createElement('div');
    h.className = 'rail-handle';
    h.innerHTML = `<b>${label}</b>`;
    h.title = `点击钉住/取消钉住${label};悬停临时展开`;
    h.addEventListener('click', () => {
      rail.classList.toggle('pinned');
      syncRailAria(rail);
    });
    rail.appendChild(h);
    return h;
  };
  mkHandle(leftRail, '信息栏');
  mkHandle(rightRail, '监控栏');

  // ---------- 屏边 8px 悬停触发带(U-11-04:触发区外移,避让 3D 场景操作区) ----------
  // 鼠标移到视口最左/右 8px 透明带 → 临时展开(peek);把手仍仅 click 钉住。
  function mkTrigger(rail, id) {
    const t = document.createElement('div');
    t.className = 'rail-trigger';
    t.id = id;
    t.title = '鼠标移到此边缘带临时展开面板栏';
    document.body.appendChild(t);
    t.addEventListener('mouseenter', () => { if (!rail.classList.contains('pinned')) rail.classList.add('peek'); });
    // 离开栏(含其面板)→ 收起 peek(钉住态不受影响)
    rail.addEventListener('mouseleave', () => rail.classList.remove('peek'));
    return t;
  }
  const leftTrigger = mkTrigger(leftRail, 'leftrail-trigger');
  const rightTrigger = mkTrigger(rightRail, 'rightrail-trigger');

  // ---------- 挂载 API(剥离固定定位,改为栏/台内 flex 流) ----------
  function stripFixed(el) {
    el.style.position = 'static';
    el.style.left = el.style.top = el.style.right = el.style.bottom = 'auto';
    el.style.zIndex = 'auto';
    el.style.margin = '0';
    // P0-2:同步清除居中定位残留的 transform(如 translateX(-50%)),
    // 否则子元素进入栏/台后仍按自身宽度一半左移,导致越界(controlbar L=-361 案例)
    el.style.transform = '';
  }
  function mountSide(panelRoot, side) {
    stripFixed(panelRoot);
    panelRoot.style.width = '100%';
    panelRoot.style.pointerEvents = 'auto';
    (side === 'left' ? leftRail : rightRail).appendChild(panelRoot);
    // P0-4:挂载时即按当前收起态同步 aria(默认收起 → 面板 aria-hidden=true)
    syncRailAria(side === 'left' ? leftRail : rightRail);
  }
  function mountBottom(barRoot) {
    stripFixed(barRoot);
    bottomDock.appendChild(barRoot);
  }
  function sep() {
    const s = document.createElement('div');
    s.className = 'dock-sep';
    return s;
  }

  // ---------- 右栏展开态查询(供设备面板避让) ----------
  function isRightExpanded() {
    return !rightRail.classList.contains('collapsed') || rightRail.classList.contains('pinned');
  }
  // 设备面板滑入时若右栏展开,右移避让(不强制收起用户钉住的栏)
  function devicePanelRight() {
    return isRightExpanded() ? `${RAIL_W + 14}px` : '12px';
  }

  return {
    leftRail, rightRail, bottomDock,
    mountSide, mountBottom, sep,
    isRightExpanded, devicePanelRight,
    // 调试钩子(自动化验证:栏收起态/钉住态/设备避让位)
    _railState() {
      return {
        leftCollapsed: leftRail.classList.contains('collapsed'),
        leftPinned: leftRail.classList.contains('pinned'),
        leftPeek: leftRail.classList.contains('peek'),
        rightCollapsed: rightRail.classList.contains('collapsed'),
        rightPinned: rightRail.classList.contains('pinned'),
        rightPeek: rightRail.classList.contains('peek'),
        deviceRight: devicePanelRight(),
      };
    },
  };
}
