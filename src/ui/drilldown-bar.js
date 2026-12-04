// ⑨ UI 绑定（2026-11-25 轮）：下钻面包屑条 —— L1 产能 › L2 产线 › L3 设备 › L4 工艺。
//
// 背景：`src/sim/drilldown.js` 的路径引擎（V2-06）早已具备四层树 + 上下钻纯函数，
//   但 `src/main.js:285` 明写「完整交互在 __DRILLDOWN__ 钩子暴露，后续面板绑定消费」——
//   即链路可达却无任何可见入口/出口，操作员看不到自己现在落在哪一层，也无法下钻。
//   本轮补的正是这条缺失的 UI 出口（⑨ UI 绑定第 1 子项）。
//
// 设计纪律：
//  · 事实源不复制：层级名来自 LEVELS、路径来自 breadcrumbOf、候选来自 childrenOf，
//    本模块不内建第二份树、不硬编码任何层级中文名；
//  · 纯函数区（items / text / candidates / barHtml / barCss / escHtml）零 THREE、零 DOM，
//    可直接在 node 断言；DOM 只在 mountDrilldownBar() 之后出现；
//  · 回钻 = 点上级面包屑（导航到该前缀），下钻 = 点下一层候选（导航到拼接后的路径），
//    两者都只调用注入的 onNavigate(pathIds)，不直接改引擎状态（单一入口）；
//  · 不接管相机飞行、不调用 panelManager.setContext()：这两项与 DEVICEFOCUS /
//    U-11-03 设备上下文互斥（contextbar 与 keyhintbar 同位），须单独定义优先级，
//    登记为 ⑨ 后续子项，本模块刻意不越界。
import { LEVELS, DRILLDOWN_TREE, breadcrumbOf, childrenOf } from '../sim/drilldown.js';

// 渲染规格（唯一事实源，测试按本表逐项对照）。数值均取自现有版式约束：
// maxItems 4 = LEVELS 四层；bottomOffsetPx 14 = 与底部控制条（#bottomdock，bottom:8）留白。
export const DRILLDOWN_BAR_SPEC = Object.freeze({
  id: 'drilldownbar',
  cssId: 'drilldownbar-css',
  navLabel: '下钻层级导航',
  titleText: '下钻路径',
  nextText: '下钻',
  separator: '›',
  maxItems: 4,
  bottomOffsetPx: 14,
  emptyText: '当前层级无可下钻项',
  navAttr: 'data-nav',
});

const LEVEL_NAME = new Map(LEVELS.map((l) => [l.id, l.name]));

// HTML 转义（标签名来自树数据，属受控常量，仍统一转义防未来引入外部文案）。
export function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 路径 id 链 → 面包屑项数组。空 / 非数组返回 []（不抛错）；非法 id 交由 drilldown.js
// 的「尽力而为」语义回落成合法前缀（实测 ['nope'] → 根层「全厂产能」），本模块不另立判据。
// current 标记唯一（末项），root 标记首项；levelName 由 LEVELS 派生，未知层级回落 id。
export function breadcrumbItems(pathIds) {
  if (!Array.isArray(pathIds) || pathIds.length === 0) return [];
  const path = breadcrumbOf(pathIds.slice(0, DRILLDOWN_BAR_SPEC.maxItems));
  if (!Array.isArray(path) || path.length === 0) return [];
  return path.map((n, i) => ({
    id: n.id,
    label: n.label,
    level: n.level,
    levelName: LEVEL_NAME.get(n.level) || n.level,
    current: i === path.length - 1,
    root: i === 0,
  }));
}

// 路径 → 「全厂产能 › 切割线 › CNC 切割机」（供 title / aria-label 取证）。
export function breadcrumbText(pathIds) {
  const items = breadcrumbItems(pathIds);
  return items.map((it) => it.label).join(' ' + DRILLDOWN_BAR_SPEC.separator + ' ');
}

// 当前叶子的下一层候选（点即下钻）。叶子无子节点 → []。
export function nextCandidates(pathIds) {
  if (!Array.isArray(pathIds) || pathIds.length === 0) return [];
  if (pathIds.length >= DRILLDOWN_BAR_SPEC.maxItems) return []; // 已到 L4，无更深层
  const kids = childrenOf(pathIds);
  if (!Array.isArray(kids)) return [];
  return kids.map((k) => ({ id: k.id, label: k.label, level: k.level, levelName: LEVEL_NAME.get(k.level) || k.level }));
}

// 目标路径编码进 data-nav（逗号分隔），点击时直接还原成完整路径，不依赖外部状态。
function encodeNav(ids) {
  return ids.join(',');
}

// 纯字符串渲染：面包屑（可点回钻）+ 下一层候选（可点下钻）。
export function barHtml(pathIds) {
  const items = breadcrumbItems(pathIds);
  const cands = nextCandidates(pathIds);
  const spec = DRILLDOWN_BAR_SPEC;
  if (items.length === 0) {
    return '<div class="ddb-empty">' + escHtml(spec.emptyText) + '</div>';
  }
  const crumbs = items
    .map((it, i) => {
      const cls = 'ddb-crumb' + (it.current ? ' ddb-cur' : '');
      if (it.current) {
        // 当前层不可点：既是"你现在在哪"的锚，也避免无意义的自导航
        return '<span class="' + cls + '" title="' + escHtml(it.levelName) + '">' + escHtml(it.label) + '</span>';
      }
      return (
        '<button type="button" class="' + cls + '" ' + spec.navAttr + '="' + escHtml(encodeNav(pathIds.slice(0, i + 1))) +
        '" title="回钻到' + escHtml(it.levelName) + '·' + escHtml(it.label) + '">' + escHtml(it.label) + '</button>'
      );
    })
    .join('<span class="ddb-sep">' + escHtml(spec.separator) + '</span>');

  const next = cands.length
    ? '<span class="ddb-nextbox"><span class="ddb-nextlab">' + escHtml(spec.nextText) + '</span>' +
      cands
        .map((c) =>
          '<button type="button" class="ddb-cand" ' + spec.navAttr + '="' + escHtml(encodeNav(pathIds.concat([c.id]))) +
          '" title="下钻到' + escHtml(c.levelName) + '·' + escHtml(c.label) + '">' + escHtml(c.label) + '</button>')
        .join('') + '</span>'
    : '';

  return (
    '<span class="ddb-title">' + escHtml(spec.titleText) + '</span>' +
    '<span class="ddb-trail" title="' + escHtml(breadcrumbText(pathIds)) + '">' + crumbs + '</span>' +
    next
  );
}

// 样式：仅作用于 #drilldownbar，不写 !important（避免与面板/主题层的既有覆盖冲突）。
// 定位 = 底部控制条上方居中：--dock-h 由 layout-shell 动态写入，故不硬编码 dock 高度。
export function barCss() {
  const spec = DRILLDOWN_BAR_SPEC;
  return (
    '#' + spec.id + '{position:fixed;left:50%;transform:translateX(-50%);' +
    'bottom:calc(var(--dock-h,160px) + ' + spec.bottomOffsetPx + 'px);z-index:5;' +
    'display:flex;align-items:center;gap:10px;max-width:calc(100vw - 660px);min-width:0;' +
    'padding:5px 12px;box-sizing:border-box;' +
    'background:rgba(10,14,20,.92);border:1px solid var(--scada-line,#2a3441);border-radius:8px;' +
    'font-size:12px;line-height:1.4;color:var(--scada-text-soft,#c6d1de);' +
    'user-select:none;white-space:nowrap;overflow:hidden;}\n' +
    '#' + spec.id + ' .ddb-title{color:var(--scada-text-dim,#8b98a8);letter-spacing:1px;flex:0 0 auto;}\n' +
    '#' + spec.id + ' .ddb-trail{display:flex;align-items:center;gap:4px;min-width:0;overflow:hidden;}\n' +
    '#' + spec.id + ' button{font:inherit;color:var(--scada-cyan,#67ddd8);background:none;border:0;padding:0 2px;' +
    'cursor:pointer;border-radius:3px;}\n' +
    '#' + spec.id + ' button:hover{color:var(--scada-cyan-bright,#9ff3ef);text-decoration:underline;}\n' +
    '#' + spec.id + ' .ddb-cur{color:var(--scada-orange,#f0a04b);font-weight:600;overflow:hidden;text-overflow:ellipsis;}\n' +
    '#' + spec.id + ' .ddb-sep{color:var(--scada-text-dim,#8b98a8);opacity:.75;}\n' +
    '#' + spec.id + ' .ddb-nextbox{display:flex;align-items:center;gap:4px;flex:0 0 auto;' +
    'padding-left:8px;border-left:1px solid var(--scada-line,#2a3441);}\n' +
    '#' + spec.id + ' .ddb-nextlab{color:var(--scada-text-dim,#8b98a8);}\n' +
    '#' + spec.id + ' .ddb-cand{color:var(--scada-purple,#b49cf0);}\n' +
    '#' + spec.id + ' .ddb-empty{color:var(--scada-text-dim,#8b98a8);}\n'
  );
}

// ---------- DOM 挂载（纯函数区以上，以下才有 document） ----------
let mounted = null;

function ensureStyle(doc) {
  if (doc.getElementById(DRILLDOWN_BAR_SPEC.cssId)) return;
  const st = doc.createElement('style');
  st.id = DRILLDOWN_BAR_SPEC.cssId;
  st.textContent = barCss();
  (doc.head || doc.documentElement).appendChild(st);
}

// 挂载面包屑条：opts = { initialPath, onNavigate(ids), doc }。
// 返回 { render, destroy, el }；重复挂载先销毁旧实例（防 HMR / 重复启动双条）。
export function mountDrilldownBar(opts = {}) {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;
  if (mounted) mounted.destroy();
  ensureStyle(doc);
  const el = doc.createElement('div');
  el.id = DRILLDOWN_BAR_SPEC.id;
  el.setAttribute('role', 'navigation');
  el.setAttribute('aria-label', DRILLDOWN_BAR_SPEC.navLabel);
  el.innerHTML = barHtml(opts.initialPath || [DRILLDOWN_TREE.id]);

  const onClick = (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[' + DRILLDOWN_BAR_SPEC.navAttr + ']') : null;
    if (!btn || !el.contains(btn)) return;
    const raw = btn.getAttribute(DRILLDOWN_BAR_SPEC.navAttr) || '';
    const ids = raw.split(',').filter(Boolean);
    if (ids.length === 0) return;
    e.preventDefault();
    e.stopPropagation(); // 面包屑点击不得穿透到 3D 场景拾取
    if (typeof opts.onNavigate === 'function') opts.onNavigate(ids);
  };
  el.addEventListener('click', onClick);
  (doc.body || doc.documentElement).appendChild(el);

  const render = (pathIds) => {
    const ids = Array.isArray(pathIds) && pathIds.length ? pathIds : [DRILLDOWN_TREE.id];
    el.innerHTML = barHtml(ids);
  };

  const destroy = () => {
    el.removeEventListener('click', onClick);
    if (el.parentNode) el.parentNode.removeChild(el);
    mounted = null;
  };

  mounted = { el, render, destroy };
  return mounted;
}

// main.js 的 drilldownApply() 每次导航后调用；未挂载时为无害空操作。
export function renderDrilldownBar(pathIds) {
  if (mounted) mounted.render(pathIds);
}

export function isDrilldownBarMounted() {
  return !!mounted;
}
