// 窗口自由化引擎(V2-01,U-11 第二期 P0-1):
// 把面板从"边缘栏 flex 排版块"升级为"工程级自由窗口" —— 可拖动 / 可停靠 / 可缩放 / 可吸附。
// 设计(与既有面板框架协同,零回归):
//   · 双态:停靠态(dock,留在边缘栏 flex 流,现状)= 折叠/显隐/角色/上下文逻辑完全不变;
//     悬浮态(free,脱离栏挂 body)= 可拖动/缩放/吸附;
//   · 互不破坏:.panel-free 只改定位(absolute/fixed)+ 挂拖拽/缩放手柄;
//     原有 .collapsed/.panel-hidden/.role-hide/.ctx-dim 类依旧生效(display/opacity 优先级高于定位);
//   · 拖拽:pointerdown + setPointerCapture + 阈值区分(>4px 才算拖,否则走标题点击折叠);
//     悬浮态下拖标题移动,P0-3 全程视口钳制(拖不出屏,至少 EDGE_REVEAL=48px 留屏可再抓取),
//     释放时吸附屏幕边 + 磁吸对齐其它悬浮面板(对齐后仍钳制);
//   · 缩放:右下角 .panel-rz 手柄(仅悬浮态显示),最小宽高钳制;
//   · 吸附:拖至视口左/右边缘 → 自动贴合;拖至其它悬浮面板边缘 6px 内 → 磁吸对齐;
//   · 返回停靠:悬浮态点"停靠"按钮 → 重新挂回原边缘栏(记录 _dockRail),清除内联定位;
//   · 持久化:由 panel-manager 统一写 layout 字段;本模块只做 DOM 行为,不做存储。
// 架构:纯行为层(createPanelWindowEngine),与 panel-manager 解耦,node 可测方法层。

// ---------- 窗口样式(唯一数据源,纯函数 node 可断言) ----------
export function buildWindowCss() {
  return (
    // 悬浮态面板:脱离边缘栏,绝对定位可拖;z-index 高于栏(4)/设备面板(3),低于模态(20)
    '.panel-card.panel-free{position:fixed;z-index:10;margin:0!important;' +
    'background:var(--scada-bg-strong);border:1px solid var(--scada-line-strong);' +
    'border-radius:var(--scada-radius);box-shadow:var(--scada-shadow);' +
    'max-width:96vw;will-change:transform;}' +
    // 悬浮态下移动用 transform(拖拽时 GPU 合成,不触发 reflow)
    // (释放时写 left/top;拖拽中以 transform 偏移 —— 见引擎实现)
    '.panel-card.panel-free.dragging{user-select:none;cursor:grabbing;' +
    'transition:none;box-shadow:0 10px 30px rgba(0,0,0,.45);}' +
    '.panel-card.panel-free .panel-head{cursor:grab;}' +
    '.panel-card.panel-free.dragging .panel-head{cursor:grabbing;}' +
    // 悬浮态标题栏拖动区域的把手提示
    '.panel-card.panel-free .panel-head .panel-title{pointer-events:none;}' +
    // 缩放手柄(仅悬浮态右下角显示)
    '.panel-card.panel-free .panel-rz{position:absolute;right:2px;bottom:2px;width:14px;height:14px;' +
    'cursor:nwse-resize;display:block;}' +
    '.panel-card.panel-free .panel-rz::before{content:"";position:absolute;right:3px;bottom:3px;' +
    'width:8px;height:8px;border-right:2px solid var(--scada-text-faint);border-bottom:2px solid var(--scada-text-faint);' +
    'border-radius:2px;opacity:.7;}' +
    '.panel-card.panel-free .panel-rz:hover::before{border-color:var(--scada-cyan);}' +
    // 悬浮/停靠切换按钮
    '.panel-card .panel-float{background:transparent;border:1px solid transparent;color:var(--scada-text-faint);' +
    'font:11px/1 var(--scada-font);width:18px;height:18px;border-radius:4px;cursor:pointer;padding:0;}' +
    '.panel-card .panel-float:hover{color:var(--scada-cyan);background:rgba(143,208,255,.1);}' +
    // 吸附瞬间的高亮(吸边时头部描边提示)
    '.panel-card.panel-free.snap-left{border-left:2px solid var(--scada-cyan);}' +
    '.panel-card.panel-free.snap-right{border-right:2px solid var(--scada-cyan);}' +
    '.panel-card.panel-free.snap-top{border-top:2px solid var(--scada-cyan);}' +
    '.panel-card.panel-free.snap-bottom{border-bottom:2px solid var(--scada-cyan);}'
  );
}

// ---------- 归一(纯函数):拖拽/缩放/吸附阈值(防御非法配置,node 可断言) ----------
export function normalizeWindowOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    dragThreshold: Number.isFinite(o.dragThreshold) && o.dragThreshold > 0 ? o.dragThreshold : 4, // px,超此算拖拽
    snapMargin: Number.isFinite(o.snapMargin) && o.snapMargin >= 0 ? o.snapMargin : 10, // 屏幕边吸附内缩
    alignDist: Number.isFinite(o.alignDist) && o.alignDist >= 0 ? o.alignDist : 6, // 面板间磁吸对齐距离
    minW: Number.isFinite(o.minW) && o.minW > 0 ? o.minW : 180,
    minH: Number.isFinite(o.minH) && o.minH > 0 ? o.minH : 72,
  };
}

// ---------- 视口钳制(P0-3,纯函数 node 可断言):把 left/top 钳回视口内 ----------
// 面板任何时刻不得整体移出视口:至少保留 EDGE_REVEAL 像素在屏内可再抓取。
// w/h 缺省按视口自身兜底(面板比视口还窄的场景极端罕见);纯函数便于断言边界。
const EDGE_REVEAL = 48; // 拖出屏幕时至少留在视口内的可见宽度/高度(px)
export function clampToViewport(left, top, w, h) {
  const vw = (typeof innerWidth === 'number' && innerWidth > 0) ? innerWidth : 1280;
  const vh = (typeof innerHeight === 'number' && innerHeight > 0) ? innerHeight : 720;
  const bw = Number.isFinite(w) && w > 0 ? w : Math.min(320, vw);
  const bh = Number.isFinite(h) && h > 0 ? h : Math.min(240, vh);
  // 面板宽/高不超过视口 - EDGE_REVEAL 时,钳制上界=视口-面板尺寸(全可见);
  // 面板更大时,钳制上界=视口 - EDGE_REVEAL(至少露出 EDGE_REVEAL 可再抓取)。
  const maxL = bw <= vw - EDGE_REVEAL ? Math.max(0, vw - bw) : Math.max(0, vw - EDGE_REVEAL);
  const maxT = bh <= vh - EDGE_REVEAL ? Math.max(0, vh - bh) : Math.max(0, vh - EDGE_REVEAL);
  return {
    left: Math.max(0, Math.min(Math.round(left), maxL)),
    top: Math.max(0, Math.min(Math.round(top), maxT)),
  };
}

// ---------- 位置持久化(P2-2,纯函数 node 可断言) ----------
// 布局 = { panelId: { floating, x, y, w, h } };只序列化"悬浮态"窗口的位姿,
// 停靠态窗口位置由边缘栏决定、不入存储(避免恢复时与栏 flex 流冲突)。
export const WINDOW_LAYOUT_KEY = 'glass-factory-twin.windowLayout';

export function serializeLayout(layout) {
  const entries = {};
  for (const [id, r] of Object.entries(layout || {})) {
    if (!r || r.floating !== true) continue; // 仅悬浮态持久化
    entries[id] = {
      x: Math.round(Number(r.x) || 0),
      y: Math.round(Number(r.y) || 0),
      w: Math.round(Number(r.w) || 0),
      h: Math.round(Number(r.h) || 0),
    };
  }
  return JSON.stringify(entries);
}

export function parseLayout(str) {
  if (!str) return {};
  try {
    const raw = JSON.parse(str);
    const out = {};
    if (raw && typeof raw === 'object') {
      for (const [id, r] of Object.entries(raw)) {
        if (!r || typeof r !== 'object') continue;
        out[id] = {
          floating: true,
          x: Number.isFinite(r.x) ? r.x : 0,
          y: Number.isFinite(r.y) ? r.y : 0,
          w: Number.isFinite(r.w) && r.w > 0 ? r.w : 0,
          h: Number.isFinite(r.h) && r.h > 0 ? r.h : 0,
        };
      }
    }
    return out;
  } catch {
    return {}; // 非法 JSON / 隐私模式异常 → 空布局,防整站崩溃
  }
}

export function createPanelWindowEngine(opts = {}) {
  const panels = new Map(); // root -> state { dockRail, floating, freeRect, sLeft, sTop, sW, sH }
  const defaults = normalizeWindowOpts(opts);
  const onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
  let cssEl = null;

  function notify() {
    if (onChange) onChange();
  }


  function ensureCss() {
    if (cssEl || typeof document === 'undefined') return;
    cssEl = document.createElement('style');
    cssEl.id = 'panel-window-css';
    cssEl.textContent = buildWindowCss();
    document.head.appendChild(cssEl);
  }

  // ---------- 停靠态 ↔ 悬浮态 ----------
  function float(root) {
    const st = panels.get(root);
    if (!st || st.floating) return;
    ensureCss();
    // 记录当前在栏内 rect(作为悬浮初始位置)
    const r = root.getBoundingClientRect();
    root.classList.add('panel-free');
    root.style.position = 'fixed';
    // 确保悬浮态 z-index 内联生效(类规则可能被其它更高特异度规则覆盖,内联最稳妥)
    root.style.zIndex = '10';
    // P0-3:初始位置视口钳制(栏收起时 rect 可能在屏外,直接悬浮会出屏)
    const cl = clampToViewport(r.left, r.top, r.width, root.offsetHeight || 0);
    root.style.left = `${cl.left}px`;
    root.style.top = `${cl.top}px`;
    root.style.width = `${Math.round(r.width)}px`;
    root.style.height = 'auto';
    document.body.appendChild(root); // 脱离边缘栏,挂到 body
    st.floating = true;
    st.sLeft = cl.left;
    st.sTop = cl.top;
    st.sW = Math.round(r.width);
    st.sH = 0;
    const btn = root.querySelector('.panel-float');
    if (btn) { btn.textContent = '▣'; btn.title = '停靠回边缘栏'; }
    notify();
  }

  function dock(root) {
    const st = panels.get(root);
    if (!st || !st.floating) return;
    root.classList.remove('panel-free', 'dragging', 'snap-left', 'snap-right', 'snap-top', 'snap-bottom');
    root.style.position = '';
    root.style.left = root.style.top = root.style.width = root.style.height = '';
    root.style.zIndex = '';
    if (st.dockRail) st.dockRail.appendChild(root); // 挂回原边缘栏
    st.floating = false;
    st.sLeft = st.sTop = st.sW = st.sH = 0;
    const btn = root.querySelector('.panel-float');
    if (btn) { btn.textContent = '⧉'; btn.title = '悬浮为自由窗口'; }
    notify();
  }

  // ---------- 拖拽(仅悬浮态;头拖动由 pointerdown 触发,阈值区分点击折叠) ----------
  function attachDrag(root, opts) {
    const head = root.querySelector('.panel-head');
    if (!head) return;
    let dragging = null; // { sx0, sy0, startLeft, startTop }
    let moved = false; // 是否已越过阈值(真拖拽;未越阈值为纯点击 → 走标题折叠)
    head.addEventListener('pointerdown', (e) => {
      if (!root.classList.contains('panel-free')) return; // 停靠态不拖动(走折叠)
      // 点在操作按钮上(收起/隐藏/悬浮)→ 不启动拖动(按钮自带 click)
      if (e.target.closest('.panel-actions') || e.target.closest('.panel-rz')) return;
      dragging = { sx0: e.clientX, sy0: e.clientY, startLeft: parseInt(root.style.left, 10) || 0, startTop: parseInt(root.style.top, 10) || 0 };
      moved = false;
      root.classList.add('dragging');
      head.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragging.sx0;
      const dy = e.clientY - dragging.sy0;
      if (Math.hypot(dx, dy) < opts.dragThreshold) return; // 未超阈值 → 视为点击折叠
      moved = true;
      // P0-3:拖拽过程实时视口钳制(至少 EDGE_REVEAL px 留在屏内,面板永远可再抓取)
      const cl = clampToViewport(
        dragging.startLeft + dx,
        dragging.startTop + dy,
        root.offsetWidth,
        root.offsetHeight,
      );
      root.style.left = `${cl.left}px`;
      root.style.top = `${cl.top}px`;
      updateSnapHint(root, cl.left, cl.top, opts);
    });
    const finish = (e) => {
      if (!dragging) return;
      // 真拖拽释放后仍会派发一次 head 的 click(panel-manager 在 head 上绑了"点击折叠"),
      // 若不拦截会把"拖动"误判成"点击标题折叠"。捕获阶段拦截一次,仅当确实越阈时。
      if (moved) {
        const block = (ev) => {
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          head.removeEventListener('click', block, true);
        };
        head.addEventListener('click', block, true);
      }
      moved = false;
      // 释放 → 吸附屏幕边 + 面板间磁吸对齐
      const st = panels.get(root);
      let nl = parseInt(root.style.left, 10) || 0;
      let nt = parseInt(root.style.top, 10) || 0;
      const rw = root.offsetWidth;
      const rh = root.offsetHeight;
      const M = opts.snapMargin;
      // 屏幕边吸附
      if (nl <= M) { nl = 0; root.classList.add('snap-left'); }
      if (nt <= M) { nt = 0; root.classList.add('snap-top'); }
      if (nl + rw >= innerWidth - M) { nl = innerWidth - rw; root.classList.add('snap-right'); }
      if (nt + rh >= innerHeight - M) { nt = innerHeight - rh; root.classList.add('snap-bottom'); }
      // 面板间磁吸对齐(对齐到其它悬浮面板的左/上边缘)
      for (const [other, os] of panels) {
        if (other === root || !os.floating) continue;
        const oL = parseInt(other.style.left, 10) || 0;
        const oT = parseInt(other.style.top, 10) || 0;
        const oW = other.offsetWidth;
        const oH = other.offsetHeight;
        if (Math.abs(nl - oL) < opts.alignDist) nl = oL;
        else if (Math.abs((nl + rw) - (oL + oW)) < opts.alignDist) nl = oL + oW - rw;
        if (Math.abs(nt - oT) < opts.alignDist) nt = oT;
        else if (Math.abs((nt + rh) - (oT + oH)) < opts.alignDist) nt = oT + oH - rh;
      }
      root.style.left = `${Math.round(nl)}px`;
      root.style.top = `${Math.round(nt)}px`;
      // P0-3:吸附/磁吸后的最终位置仍须钳回视口(磁吸可能对齐到屏外面板边缘)
      const fc = clampToViewport(nl, nt, rw, rh);
      root.style.left = `${fc.left}px`;
      root.style.top = `${fc.top}px`;
      st.sLeft = fc.left;
      st.sTop = fc.top;
      root.classList.remove('dragging');
      // 清除吸附提示(短暂保留后移除)
      setTimeout(() => root.classList.remove('snap-left', 'snap-right', 'snap-top', 'snap-bottom'), 220);
      dragging = null;
      notify();
    };
    head.addEventListener('pointerup', finish);
    head.addEventListener('pointercancel', finish);
  }

  function updateSnapHint(root, nl, nt, opts) {
    const rw = root.offsetWidth;
    const rh = root.offsetHeight;
    root.classList.toggle('snap-left', nl <= opts.snapMargin);
    root.classList.toggle('snap-right', nl + rw >= innerWidth - opts.snapMargin);
    root.classList.toggle('snap-top', nt <= opts.snapMargin);
    root.classList.toggle('snap-bottom', nt + rh >= innerHeight - opts.snapMargin);
  }

  // ---------- 缩放(右下角手柄,仅悬浮态) ----------
  function attachResize(root, opts) {
    let rz = root.querySelector('.panel-rz');
    if (!rz) return;
    let resizing = null;
    rz.addEventListener('pointerdown', (e) => {
      if (!root.classList.contains('panel-free')) return;
      resizing = { sx0: e.clientX, sy0: e.clientY, sw0: root.offsetWidth, sh0: root.offsetHeight };
      rz.setPointerCapture(e.pointerId);
      e.stopPropagation();
      e.preventDefault();
    });
    rz.addEventListener('pointermove', (e) => {
      if (!resizing) return;
      let nw = Math.max(opts.minW, resizing.sw0 + (e.clientX - resizing.sx0));
      let nh = Math.max(opts.minH, resizing.sh0 + (e.clientY - resizing.sy0));
      root.style.width = `${Math.round(nw)}px`;
      root.style.height = `${Math.round(nh)}px`;
    });
    const finish = () => {
      if (resizing) {
        const st = panels.get(root);
        if (st) st.sW = root.offsetWidth;
        resizing = null;
        notify();
      }
    };
    rz.addEventListener('pointerup', finish);
    rz.addEventListener('pointercancel', finish);
  }

  // ---------- 装配入口(main.js 在 shell.mountSide 后对每个面板调用) ----------
  function attach(root, dockRail) {
    if (!root || typeof document === 'undefined') return;
    ensureCss();
    const st = { dockRail, floating: false, sLeft: 0, sTop: 0, sW: 0, sH: 0 };
    panels.set(root, st);
    // 悬浮/停靠切换按钮(追加到标题栏操作区)
    const actions = root.querySelector('.panel-actions');
    if (actions && !root.querySelector('.panel-float')) {
      const btn = document.createElement('button');
      btn.className = 'panel-float';
      btn.textContent = '⧉';
      btn.title = '悬浮为自由窗口(可拖动/缩放/吸附)';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.floating ? dock(root) : float(root);
      });
      actions.appendChild(btn);
    }
    // 缩放手柄(右下角,仅悬浮态显示)
    if (!root.querySelector('.panel-rz')) {
      const h = document.createElement('div');
      h.className = 'panel-rz';
      h.title = '拖拽调整大小';
      root.appendChild(h);
    }
    const opts = normalizeWindowOpts(defaults);
    attachDrag(root, opts);
    attachResize(root, opts);
  }

  function snapshot() {
    const out = [];
    panels.forEach((st, root) => {
      out.push({
        id: root.dataset.panelId || root.id,
        floating: st.floating,
        x: parseInt(root.style.left, 10) || 0,
        y: parseInt(root.style.top, 10) || 0,
        w: st.floating ? root.offsetWidth : 0,
        h: st.floating ? root.offsetHeight : 0,
        dockSide: st.dockRail ? st.dockRail.id : '',
      });
    });
    return out;
  }

  // ---------- 位置持久化(P2-2):读当前布局 / 恢复保存的布局 ----------
  function getLayout() {
    const out = {};
    panels.forEach((st, root) => {
      const id = root.dataset.panelId || root.id;
      if (!id) return;
      out[id] = {
        floating: st.floating,
        x: parseInt(root.style.left, 10) || 0,
        y: parseInt(root.style.top, 10) || 0,
        w: st.floating ? root.offsetWidth : 0,
        h: st.floating ? root.offsetHeight : 0,
      };
    });
    return out;
  }

  // 应用保存的布局:命中悬浮态记录的面板 → 悬浮并定位(视口钳制);返回恢复数量。
  function applyLayout(layout) {
    if (!layout || typeof layout !== 'object') return 0;
    let applied = 0;
    panels.forEach((st, root) => {
      const id = root.dataset.panelId || root.id;
      const r = layout[id];
      if (!r || r.floating !== true) return;
      if (!st.floating) float(root);
      if (r.x !== undefined && r.y !== undefined) {
        const cl = clampToViewport(r.x, r.y, r.w || root.offsetWidth, r.h || root.offsetHeight);
        root.style.left = `${cl.left}px`;
        root.style.top = `${cl.top}px`;
        st.sLeft = cl.left;
        st.sTop = cl.top;
      }
      if (r.w && r.w > 0) {
        root.style.width = `${Math.round(r.w)}px`;
        st.sW = Math.round(r.w);
      }
      applied++;
    });
    return applied;
  }

  return { attach, float, dock, snapshot, getLayout, applyLayout };
}
