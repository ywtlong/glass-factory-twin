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
// 2026-11-09 可读性覆盖层:栏内底色/弱文字/字号由 config/ui-theme.js 的
// RAIL_READABILITY 提供,作用域仅 #leftrail/#rightrail,不改全局主题令牌。
import { RAIL_READABILITY as RR } from '../config/ui-theme.js';

// O-03:展开宽度 330 → 310(原 content-box 下每侧实占 350 px,两侧合计 700 px = 48.6% 视口),
//   配合 box-sizing:border-box 后每侧实占 310 px,两侧 620 px = 43.1%,3D 展示区回增 80 px。
const RAIL_W = 310; // 边缘栏展开宽度(border-box 实宽)
const HANDLE_W = 30; // 收起态可见把手宽度

// 栏内可读性层(2026-11-09 用户点名「监控栏/信息栏看不清数据」):
// ① 栏作用域重定义 --scada-* 底色/文字变量 → 面板更不透明、弱文字达 AA 对比度;
//    不改全局令牌,告警等级色/产线灯/安灯塔等独立语义层不受影响。
// ② 栏内文本字号统一抬到 13px(标题 15px),KPI 主值 22px / 能耗仪表 18px 保留层级;
//    面板 CSS 里散落的 9~11px 字面量由本层以高特异性覆盖,避免逐个面板改 10+ 模块。
// ③ 面板不再被 flex 压缩(flex:0 0 auto),由栏自身 overflow-y:auto 接管滚动,
//    配合 mountSide() 清除面板内联 max-height/overflow,根除「下半数据被裁掉」。
// 数值唯一源 = RAIL_READABILITY;本函数只做变量名映射,不复制色值/字号字面量。
function railReadabilityCss() {
  const toVar = (k) => `--${k.startsWith('fs') ? 'rail' : 'scada'}-${k.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
  const vars = Object.entries(RR).map(([k, v]) => `${toVar(k)}:${v};`).join('');
  return `
  /* 可读性覆盖层(作用域仅两栏;晚于全局 SCADA 变量注入) */
  #leftrail,#rightrail{${vars}}
  #leftrail *,#rightrail *{font-size:var(--rail-fs-body) !important;line-height:1.45;}
  #leftrail [style*="font-weight:600"],#rightrail [style*="font-weight:600"],
  #leftrail .scada-title b,#rightrail .scada-title b{font-size:var(--rail-fs-title) !important;}
  #rightrail .kpi-main,#rightrail .kpi-main b{font-size:var(--rail-fs-num) !important;}
  #rightrail .kpi-main span{font-size:var(--rail-fs-unit) !important;}
  #rightrail .en-mv{font-size:var(--rail-fs-meter) !important;}
  /* 字号抬到 13px 后三列 KPI 卡(约 81px/卡)会把「0 件/h · 折 0 片/h」折成 4 行;
     改为两列(min-width 阻止 flex 再挤回三列) → 副值一行读完,且卡片变矮、面板更短 */
  #rightrail .kpi-card{box-sizing:border-box;flex:1 1 45%;min-width:45%;}
  #rightrail .kpi-sub{line-height:1.3;letter-spacing:0;}
  #leftrail>.rail-handle,#rightrail>.rail-handle{font-size:var(--rail-fs-body) !important;}
  /* 面板保持固有高度,超高内容由栏滚动区接管,不再裁切数据 */
  `;
}

// 布局样式(唯一数据源,纯函数 node 可测):边缘栏收起/钉住/peek、把手、底部 dock。
// U-11-04 变更:移除「收起态 :hover 整栏展开」(原 O-10 误触 3D 场景),改为屏边 8px 透明
// 触发带 .rail-trigger + .peek 临时展开态;把手仅 click 钉住。
export function buildRailCss() {
  return `
  /* O-03 布局变量:栏宽与底部 dock 实测高度统一由 :root 提供,JS 动态写 --dock-h */
  :root{--rail-w:${RAIL_W}px;--dock-h:160px;}
  #leftrail,#rightrail{position:fixed;top:0;bottom:calc(var(--dock-h,160px) + 16px);width:var(--rail-w,${RAIL_W}px);box-sizing:border-box;z-index:4;
    display:flex;flex-direction:column;gap:10px;padding:48px 10px 12px;
    pointer-events:none;transition:transform .22s ease;
    /* P0-1 视口约束 + O-03 避让:栏底止于底部控制栏上沿 16 px 处,
       栏内面板超高时由本滚动区接管,不再与控制栏争区(实测原展开态重叠 5.1 万 px²/侧) */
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
  /* 可读性:面板不再被 flex 压缩(flex:0 0 auto),超高内容由栏滚动区接管,数据不裁切 */
  /* 2026-11-25 溢出治理:栏内子项一律 border-box + 不超栏宽(把手原 30px+border 2px 溢出 11px) */
  #leftrail>*,#rightrail>*{pointer-events:auto;flex:0 0 auto;max-width:100%;min-height:0;box-sizing:border-box;}
  .rail-handle{box-sizing:border-box;}
  /* 收起态:面板区移出视口,仅留把手可见;
     P0-4:面板本体随 transform 移出屏幕但仍可命中/进 Tab 序 —— 收起时隐藏面板
     (visibility 不触发重排,比 display 更稳,过渡动画不被打断);把手自身不在子面板选择器内,不受影响 */
  #leftrail.collapsed,#rightrail.collapsed{visibility:visible;}
  #leftrail.collapsed>*,#rightrail.collapsed>*{visibility:hidden;}
  #leftrail.collapsed>.rail-handle,#rightrail.collapsed>.rail-handle{visibility:visible;}
  /* 展开态(peek/pinned)面板必须显式恢复可见:U-11-04 起 collapsed 类常驻
     (JS 只 add peek / toggle pinned,从不移除 collapsed),若不加本规则,
     整栏虽已滑入视口,栏内数据面板仍被上面的 .collapsed>* 隐藏 ——
     表现为「悬停/点击边栏后只有空栏,无任何有效展示」。
     特异性同为 (1,1,0),置于收起态规则之后即覆盖生效。 */
  #leftrail.peek>*,#rightrail.peek>*,#leftrail.pinned>*,#rightrail.pinned>*{visibility:visible;}
  /* 位移:收起态移出视口仅留把手;peek/pinned 展开态平移归零(特异性相同,后写生效) */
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
  /* 说明:把手 right:-1px 属**有意外挂**(贴栏外缘),其 11px/5px 越界在栏外、不产生横向滚动条,
     由 scripts/probe-panel-overflow.mjs 白名单登记,不计为内容溢出。 */
  #bottomdock{position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:4;
    display:flex;flex-wrap:wrap;justify-content:center;gap:8px;row-gap:6px;align-items:flex-end;
    width:max-content;max-width:calc(100vw - 16px);pointer-events:none;
    /* P0-2 视口约束:换行后容器仍以视口为硬上限,内部子条限宽自适应(见 control-bar) */
    max-height:calc(100vh - 120px);overflow-y:auto;}
  #bottomdock>*{pointer-events:auto;}
  #bottomdock .dock-sep{width:1px;align-self:stretch;min-height:30px;
    background:var(--scada-line);opacity:.5;margin:3px 2px;}
  ${railReadabilityCss()}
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

  // O-03:把底部 dock 的**实测高度**写进 :root 变量,供两栏 bottom 避让。
  //   不能写死:O-01 把按钮提升到 44 px 后 dock 会变高,固定值会立刻再次重叠。
  //   ResizeObserver 覆盖面板挂载/按钮换行/窗口缩放;node 冒烟无该 API 时静默跳过,
  //   CSS 的 --dock-h:160px 兜底值仍能保证浏览器首帧不重叠。
  function syncDockHeight() {
    const rootEl = typeof document !== 'undefined' ? document.documentElement : null;
    if (!rootEl || !rootEl.style || typeof rootEl.style.setProperty !== 'function') return;
    let h = 0;
    if (typeof bottomDock.getBoundingClientRect === 'function') h = bottomDock.getBoundingClientRect().height;
    if (!h && typeof bottomDock.offsetHeight === 'number') h = bottomDock.offsetHeight;
    if (h > 0) rootEl.style.setProperty('--dock-h', `${Math.round(h)}px`);
  }
  if (typeof ResizeObserver !== 'undefined') {
    try { new ResizeObserver(syncDockHeight).observe(bottomDock); } catch (_) { /* 极简 DOM 桩:忽略 */ }
  }
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(syncDockHeight);

  // O-05:初始收起态标记(报警面板此时可能尚未挂载,稍后经 syncRailAria 同步 right)
  syncRightRailFlag();

  // ---------- 把手(点击=钉住/取消钉住;悬停临时展开由 CSS 处理) ----------
  // P0-4:aria-hidden 随收起/展开同步(收起态面板视觉隐藏,辅助技术同步跳过)。
  //      collapsed 类常驻,故须以 pinned/peek 判定"视觉上是否真的展开"——
  //      否则展开后面板仍带 aria-hidden=true,读屏用户同样拿不到数据。
  function syncRailAria(rail) {
    const expanded = rail.classList.contains('pinned') || rail.classList.contains('peek');
    const collapsed = rail.classList.contains('collapsed') && !expanded;
    rail.querySelectorAll(':scope > *:not(.rail-handle)').forEach((p) => {
      p.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
    });
    syncRightRailFlag();
  }
  // O-05:右栏展开时顶右报警面板(z-index 5)会盖住 KPI 面板(右栏 z-index 4),
  //   真机截图确认遮挡约 298px 宽。此处按同一展开态把报警面板右移一个栏宽避让;
  //   直接写内联 right(不加 !important),收起时恢复 12px。所有状态变化都经 syncRailAria,
  //   故无需额外接线。报警面板可能晚于本模块创建,彼时不存在的分支静默跳过即可。
  function syncRightRailFlag() {
    if (typeof document === 'undefined' || !document.body) return;
    const exp = rightRail.classList.contains('pinned') || rightRail.classList.contains('peek');
    document.body.dataset.rightRail = exp ? '1' : '0';
    const alarm = document.getElementById('alarmpanel');
    if (alarm && alarm.style) alarm.style.right = exp ? `calc(var(--rail-w,${RAIL_W}px) + 24px)` : '12px';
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
    t.title = '鼠标移到此边缘带临时展开面板栏;点击可钉住/取消钉住';
    document.body.appendChild(t);
    t.addEventListener('mouseenter', () => {
      if (!rail.classList.contains('pinned')) rail.classList.add('peek');
      syncRailAria(rail);
    });
    // O-03 附带修复(真机守卫抓出):收起态左把手中心实测 x≈5,恰落在 8px 触发带内,
    //   且触发带后于栏创建、同 z-index 在上层 → 点击把手中心只触发 mouseenter(peek),
    //   鼠标一离开就收起,「点击钉住」对左栏永远无效(右把手 x=1425 不重叠故正常)。
    //   处置:触发带与把手统一 click 语义(点击边缘带同样切换钉住),不靠调整坐标取巧。
    t.addEventListener('click', () => {
      rail.classList.toggle('pinned');
      if (rail.classList.contains('pinned')) rail.classList.remove('peek');
      syncRailAria(rail);
    });
    // 离开栏(含其面板)→ 收起 peek(钉住态不受影响)
    rail.addEventListener('mouseleave', () => {
      rail.classList.remove('peek');
      syncRailAria(rail);
    });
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
    // 可读性(2026-11-09):面板原本为浮窗设计,内联自带 max-height / overflow:hidden,
    // 进入栏后被 flex 压缩时下半数据被直接裁掉(真机取证:KPI clientH 228 / scrollH 405)。
    // 栏自身已有 overflow-y:auto,故此处清除浮窗期的裁剪约束,让面板按内容自然高度展开。
    panelRoot.style.maxHeight = '';
    panelRoot.style.height = '';
    panelRoot.style.minWidth = '';
    panelRoot.style.maxWidth = '';
    panelRoot.style.overflow = 'visible';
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
  // collapsed 类常驻,故展开判定必须显式纳入 pinned / peek(悬停右栏同样需要避让)
  function isRightExpanded() {
    return !rightRail.classList.contains('collapsed') ||
      rightRail.classList.contains('pinned') || rightRail.classList.contains('peek');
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
