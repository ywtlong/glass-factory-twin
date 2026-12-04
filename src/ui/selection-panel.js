// IMP-09 设备选型对比面板（UI 层）
//
// 定位：把 src/twin/selection.js 的纯逻辑结果渲染成一张可折叠的"选型对比表"。
// 纪律（违反即返工）：
//  · 模块顶层零副作用：不在 import 时碰 document / window，纯 node `import()` 不得抛错；
//    DOM 一律在 createSelectionPanel() 内部才出现。
//  · 全中文文案；只追加 #selectionpanel 作用域样式，只用 --scada-* CSS 变量，不写 !important。
//  · 不引用 #bottomdock / #contextbar / #keyhintbar / #keyhelp 的 id，也不去改它们的样式。
//  · 横向溢出防线：table-layout:fixed + 每列 <col> 百分比宽度（合计 100%）+ 单元格
//    overflow:hidden/text-overflow:ellipsis + 容器 overflow-x:hidden。
//    判据是 scrollWidth ≤ clientWidth（见 docs/IMP-09 验收与 scripts/test-selection.mjs 的静态审计）。
//  · 口径诚实：产能列一律显示"原文数值 + 原文口径"，不做二次换算；不可比时同组标"不可比"并给原因。

// 列规格（唯一事实源：表头、colgroup、单元格三者都由它派生，宽度合计必须 100%）。
export const SELECTION_PANEL_SPEC = Object.freeze({
  id: 'selectionpanel',
  cssId: 'selectionpanel-css',
  title: '设备选型对比',
  subtitle: '装载包络与产能口径仅供选型参考',
  collapsedByDefault: true,
  columns: Object.freeze([
    { key: 'model', label: '机型', widthPct: 20 },
    { key: 'vendor', label: '厂商', widthPct: 11 },
    { key: 'envelope', label: '装载尺寸', widthPct: 13 },
    { key: 'thickness', label: '单片厚度', widthPct: 9 },
    { key: 'capacity', label: '产能（原文口径）', widthPct: 13 },
    { key: 'power', label: '功率', widthPct: 7 },
    { key: 'confidence', label: '置信度', widthPct: 9 },
    { key: 'source', label: '来源类型', widthPct: 8 },
    { key: 'evidence', label: '证据', widthPct: 5 },
    { key: 'score', label: '得分', widthPct: 5 },
  ]),
  excludedColumns: Object.freeze([
    { key: 'model', label: '机型', widthPct: 24 },
    { key: 'vendor', label: '厂商', widthPct: 18 },
    { key: 'reason', label: '未进候选的原因', widthPct: 48 },
    { key: 'source', label: '来源类型', widthPct: 10 },
  ]),
  // 待确认区沿用同宽四列，只换第三列表头，避免把"未公布"说成"不符"
  pendingColumns: Object.freeze([
    { key: 'model', label: '机型', widthPct: 24 },
    { key: 'vendor', label: '厂商', widthPct: 18 },
    { key: 'reason', label: '待确认的原因（字段未公布）', widthPct: 48 },
    { key: 'source', label: '来源类型', widthPct: 10 },
  ]),
  warnLines: Object.freeze([
    '产能口径不可跨厂商横比：兰迪 5 mm 白玻 65% 装载、北玻 6 mm 全版单工位单片≤2 ㎡，前提不同',
    '装载尺寸 ≠ 设备外形：表内尺寸是"能加工的最大玻璃"，机器占地厂商未给即记为未知',
    '缺字段一律显示「未公布」，既不当 0 也不静默排除；北玻型号宽度码、利奥达最大弧度都不是装载长度',
  ]),
  unknownText: '未公布',
  emptyText: '当前品类没有满足条件的机型',
});

// 来源披露：面板**必须**标清数据来源口径（厂商样本 ≠ 现场实测）。
// 调用方（src/sel-boot.js）会传入现算的 sourceDisclosure；这里保留一份兜底，
// 使"忘了传"也仍然显示披露，而不是悄悄渲染成一张没有出处的表（fail-closed）。
export const SOURCE_DISCLOSURE_FALLBACK = Object.freeze({
  badge: '厂商样本',
  label: '数据来源：厂商样本（VENDOR 口径）· 非现场实测',
  detail:
    '机型参数取自厂商公开样本快照（vendor-params.generated.js）；现场实测数据集尚未采集，'
    + '表中数字不得当作现场实测值，也不得作为对外实测结论。',
});

// HTML 转义：机型/来源等文案最终来自外部数据集，一律转义。
export function escHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CONFIDENCE_BADGE = { high: '高', medium: '中置信度', low: '低置信度' };

function cell(key, content, extraClass, title) {
  const cls = 'sp-cell sp-c-' + key + (extraClass ? ' ' + extraClass : '');
  const t = title ? ' title="' + escHtml(title) + '"' : '';
  return '<td class="' + cls + '"' + t + '>' + (content === null || content === undefined ? '' : content) + '</td>';
}

function textCell(key, text, extraClass, title) {
  return cell(key, escHtml(text), extraClass, title || text);
}

// 装载尺寸：缺哪一边就写哪一边"未公布"，绝不把缺的一边写成 0。
function envelopeText(entry) {
  const spec = SELECTION_PANEL_SPEC;
  const len = entry.raw && entry.raw.maxLengthMm !== null && entry.raw.maxLengthMm !== undefined
    ? String(entry.raw.maxLengthMm)
    : spec.unknownText;
  const wid = entry.raw && entry.raw.maxWidthMm !== null && entry.raw.maxWidthMm !== undefined
    ? String(entry.raw.maxWidthMm)
    : spec.unknownText;
  return len + '×' + wid + ' mm';
}

function thicknessText(entry) {
  const spec = SELECTION_PANEL_SPEC;
  const min = entry.raw ? entry.raw.thicknessMinMm : null;
  const max = entry.raw ? entry.raw.thicknessMaxMm : null;
  if (min === null && max === null) return spec.unknownText;
  if (min !== null && max !== null) return min + '~' + max + ' mm';
  return (min !== null ? '≥' + min : '≤' + max) + ' mm';
}

function capacityText(entry) {
  const spec = SELECTION_PANEL_SPEC;
  const value = entry.raw ? entry.raw.capacityValue : null;
  const unit = entry.raw ? entry.raw.capacityUnit : null;
  if (value === null || value === undefined) return spec.unknownText;
  return String(value) + ' ' + String(unit || '');
}

function powerText(entry) {
  const spec = SELECTION_PANEL_SPEC;
  if (!entry.power || entry.power.value === null) return spec.unknownText;
  return entry.power.value + ' ' + entry.power.unit;
}

function scoreText(entry) {
  if (entry.score100 === null || entry.score100 === undefined) return '—';
  return String(Math.round(entry.score100));
}

// 单行渲染。置信度列必须能看出"中置信度"，medium 文案直接写在单元格里（不只是 title）。
function rowHtml(entry) {
  const spec = SELECTION_PANEL_SPEC;
  const conf = entry.confidence || null;
  const badgeText = CONFIDENCE_BADGE[conf] || spec.unknownText;
  const badgeClass = conf === 'medium' ? 'sp-badge sp-mid' : conf === 'low' ? 'sp-badge sp-low' : 'sp-badge sp-high';
  const badgeTitle = entry.provenance && entry.provenance.confidenceWarning ? entry.provenance.confidenceWarning : badgeText;
  return (
    '<tr class="sp-row" data-equipment="' + escHtml(entry.equipmentId) + '" data-group="' + escHtml(entry.groupKey || '') + '">' +
    textCell('model', entry.model) +
    textCell('vendor', entry.vendorName) +
    textCell('envelope', envelopeText(entry)) +
    textCell('thickness', thicknessText(entry)) +
    // 产能原文保留（含括号前提），title 里给出折算方式，避免"数字被换过口径"看不出
    cell('capacity', escHtml(capacityText(entry)), null, entry.capacity && entry.capacity.formula ? entry.capacity.formula : capacityText(entry)) +
    textCell('power', powerText(entry)) +
    cell('confidence', '<span class="' + badgeClass + '">' + escHtml(badgeText) + '</span>', null, badgeTitle) +
    textCell('source', entry.sourceType || spec.unknownText) +
    textCell('evidence', Math.round((entry.coverage || 0) * 100) + '%') +
    textCell('score', scoreText(entry)) +
    '</tr>'
  );
}

function colgroupHtml(columns) {
  return '<colgroup>' + columns.map((c) => '<col style="width:' + c.widthPct + '%">').join('') + '</colgroup>';
}

function theadHtml(columns) {
  return '<thead><tr>' + columns.map((c) => '<th class="sp-th sp-c-' + c.key + '">' + escHtml(c.label) + '</th>').join('') + '</tr></thead>';
}

function groupHtml(group) {
  const spec = SELECTION_PANEL_SPEC;
  const basis = group.basisText || (group.kindLabel || '产能未公布');
  const meta = group.capacityComparable
    ? group.size + ' 台 · 同口径，组内可横比' + (group.sameValue ? '（组内同值，名次由其他维度决定）' : '')
    : group.size + ' 台 · 产能不可横比：' + (group.capacityReason || '口径不同');
  return (
    '<section class="sp-group" data-group="' + escHtml(group.key) + '">' +
    '<div class="sp-ghead"><span class="sp-gname" title="' + escHtml(basis) + '">口径：' + escHtml(basis) + '</span>' +
    '<span class="sp-gmeta' + (group.capacityComparable ? '' : ' sp-gmeta-warn') + '">' + escHtml(meta) + '</span></div>' +
    '<div class="sp-tablewrap"><table class="sp-table">' + colgroupHtml(spec.columns) + theadHtml(spec.columns) +
    '<tbody>' + group.members.map(rowHtml).join('') + '</tbody></table></div>' +
    '</section>'
  );
}

function excludedRowHtml(item) {
  return (
    '<tr class="sp-row sp-row-out" data-equipment="' + escHtml(item.equipmentId) + '">' +
    textCell('model', item.model) +
    textCell('vendor', item.vendorName) +
    textCell('reason', item.reason) +
    textCell('source', item.sourceType || SELECTION_PANEL_SPEC.unknownText) +
    '</tr>'
  );
}

// 来源披露块：无论有没有实时数据都先写清"这批数字从哪来"。
export function sourceDisclosureHtml(disclosure) {
  const fallback = SOURCE_DISCLOSURE_FALLBACK;
  const item = disclosure && typeof disclosure === 'object' ? disclosure : null;
  const badge = item && item.badge ? item.badge : fallback.badge;
  const label = item && item.label ? item.label : fallback.label;
  const detail = item && item.detail ? item.detail : fallback.detail;
  return (
    '<div class="sp-source"><span class="sp-source-badge">' + escHtml(badge) + '</span>' +
    '<span class="sp-source-label">' + escHtml(label) + '</span></div>' +
    '<div class="sp-source-detail">' + escHtml(detail) + '</div>'
  );
}

// 纯字符串渲染：给定 compareEquipment() 的结果，输出面板内层 HTML。
// 无 DOM、无副作用，便于在 node 里做结构审计（列数、宽度和、禁用 id 等）。
export function panelHtml(model) {
  const spec = SELECTION_PANEL_SPEC;
  const data = model || {};
  const groups = Array.isArray(data.groups) ? data.groups : [];
  const excluded = Array.isArray(data.excluded) ? data.excluded : [];
  const unverified = Array.isArray(data.unverified) ? data.unverified : [];
  const summary = data.summary || {};
  const head =
    '<div class="sp-head">' +
    '<button type="button" class="sp-toggle" aria-expanded="false" aria-label="展开或收起设备选型对比面板">▸</button>' +
    '<span class="sp-title">' + escHtml(spec.title) + '</span>' +
    '<span class="sp-sub">' + escHtml(data.category || '全品类') +
    ' · 候选 ' + escHtml(String(summary.ranked === undefined ? 0 : summary.ranked)) +
    ' · 待确认 ' + escHtml(String(summary.unverified === undefined ? 0 : summary.unverified)) +
    ' · 未进候选 ' + escHtml(String(summary.excluded === undefined ? 0 : summary.excluded)) +
    ' · 口径组 ' + escHtml(String(summary.groups === undefined ? 0 : summary.groups)) +
    '</span></div>';

  const warnText =
    '<div class="sp-warn">' + spec.warnLines.map((line) => '<div class="sp-warnline">· ' + escHtml(line) + '</div>').join('') + '</div>';

  // 品类信号必须显式可见：不认识品类时面板不能只是"空表"，要直接告诉操作员是名字没对上
  let categoryNotice = '';
  if (data.categoryKnown === false) {
    categoryNotice =
      '<div class="sp-warn sp-warn-unknown"><div class="sp-warnline">⚠ 品类名未识别：' +
      escHtml(data.categoryMessage || data.category || '未提供品类') +
      '</div></div>';
  } else if (data.categoryKnown === true && data.categoryAlias && data.categoryAlias.lossy) {
    categoryNotice =
      '<div class="sp-warn sp-warn-alias"><div class="sp-warnline">映射提示（有损）：' +
      escHtml(data.categoryMessage || '') +
      '</div></div>';
  }

  const bodyParts = [];
  if (groups.length === 0) {
    bodyParts.push('<div class="sp-empty">' + escHtml(spec.emptyText) + '</div>');
  } else {
    bodyParts.push(groups.map(groupHtml).join(''));
  }

  // 待确认（尺寸需求命中"缺字段"）：单列成区，既不放行也不排除
  if (unverified.length > 0) {
    bodyParts.push(
      '<section class="sp-group sp-unverified"><div class="sp-ghead">' +
        '<span class="sp-gname">待确认：需求尺寸与已公布字段无法完全判定</span>' +
        '<span class="sp-gmeta sp-gmeta-warn">' + unverified.length + ' 台 · 未公布 ≠ 装得下</span></div>' +
        '<div class="sp-tablewrap"><table class="sp-table">' + colgroupHtml(spec.pendingColumns) + theadHtml(spec.pendingColumns) +
        '<tbody>' + unverified.map(excludedRowHtml).join('') + '</tbody></table></div></section>'
    );
  }

  // 未进候选（低置信 / 尺寸确定不符）
  if (excluded.length > 0) {
    bodyParts.push(
      '<section class="sp-group sp-excluded"><div class="sp-ghead">' +
        '<span class="sp-gname">未进候选（默认不进候选的机型与其原因）</span>' +
        '<span class="sp-gmeta sp-gmeta-warn">' + excluded.length + ' 台</span></div>' +
        '<div class="sp-tablewrap"><table class="sp-table">' + colgroupHtml(spec.excludedColumns) + theadHtml(spec.excludedColumns) +
        '<tbody>' + excluded.map(excludedRowHtml).join('') + '</tbody></table></div></section>'
    );
  }

  return head + '<div class="sp-body">' + sourceDisclosureHtml(data.sourceDisclosure) + categoryNotice + warnText + bodyParts.join('') + '</div>';
}

// 样式：只作用于 #selectionpanel；无 !important；宽度全部百分比，靠 table-layout:fixed 收口。
export function panelCss() {
  const spec = SELECTION_PANEL_SPEC;
  const id = '#' + spec.id;
  return (
    id + '{position:fixed;right:16px;top:96px;z-index:6;display:flex;flex-direction:column;' +
    'width:min(760px,calc(100vw - 32px));max-height:calc(100vh - 260px);box-sizing:border-box;' +
    'background:var(--scada-bg,rgba(10,14,20,.94));border:1px solid var(--scada-line,#2a3441);' +
    'border-radius:var(--scada-radius,8px);box-shadow:var(--scada-shadow,0 6px 24px rgba(0,0,0,.35));' +
    'color:var(--scada-text,#d7e0ea);font-family:var(--scada-font,system-ui,sans-serif);font-size:12px;' +
    'overflow:hidden;}\n' +
    id + '.sp-collapsed{max-height:none;}\n' +
    id + '.sp-collapsed .sp-body{display:none;}\n' +
    id + ' .sp-head{display:flex;align-items:center;gap:8px;padding:6px 10px;min-width:0;' +
    'border-bottom:1px solid var(--scada-line-soft,#1f2833);}\n' +
    id + ' .sp-toggle{font:inherit;color:var(--scada-cyan,#67ddd8);background:none;border:0;padding:0 2px;cursor:pointer;}\n' +
    id + ' .sp-title{color:var(--scada-text-bright,#eef4fa);font-weight:600;white-space:nowrap;}\n' +
    id + ' .sp-sub{color:var(--scada-text-dim,#8b98a8);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}\n' +
    id + ' .sp-body{padding:8px 10px 10px;overflow-y:auto;overflow-x:hidden;min-width:0;}\n' +
    // 来源披露块：徽标 + 一句话口径 + 明细；明细允许换行（不横向撑宽容器）
    id + ' .sp-source{display:flex;align-items:center;gap:6px;min-width:0;margin-bottom:4px;}\n' +
    id + ' .sp-source-badge{flex:none;padding:0 4px;font-size:10px;line-height:15px;' +
    'border-radius:var(--scada-radius-sm,3px);color:var(--scada-gold,#d8b45a);border:1px solid var(--scada-gold,#d8b45a);}\n' +
    id + ' .sp-source-label{color:var(--scada-gold,#d8b45a);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}\n' +
    id + ' .sp-source-detail{color:var(--scada-text-faint,#6d7a8a);line-height:1.5;margin-bottom:8px;overflow-wrap:anywhere;}\n' +
    id + ' .sp-warn{color:var(--scada-text-dim,#8b98a8);line-height:1.5;margin-bottom:8px;}\n' +
    id + ' .sp-warnline{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}\n' +
    id + ' .sp-warn-unknown{color:var(--scada-red,#e06a6a);margin-bottom:8px;}\n' +
    id + ' .sp-warn-alias{color:var(--scada-gold,#d8b45a);margin-bottom:8px;}\n' +
    id + ' .sp-group{margin-bottom:10px;min-width:0;}\n' +
    id + ' .sp-ghead{display:flex;align-items:baseline;gap:8px;padding:3px 0;min-width:0;}\n' +
    id + ' .sp-gname{color:var(--scada-orange,#f0a04b);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}\n' +
    id + ' .sp-gmeta{color:var(--scada-text-faint,#6d7a8a);margin-left:auto;white-space:nowrap;}\n' +
    id + ' .sp-gmeta-warn{color:var(--scada-gold,#d8b45a);}\n' +
    id + ' .sp-tablewrap{width:100%;min-width:0;overflow-x:hidden;}\n' +
    // 关掉"自动放大列宽"：table-layout:fixed 下每列严格等于 <col> 的百分比，总宽恒 = 容器宽
    id + ' .sp-table{width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse;font-size:11px;}\n' +
    id + ' .sp-th{color:var(--scada-text-dim,#8b98a8);font-weight:500;text-align:left;padding:3px 5px;' +
    'border-bottom:1px solid var(--scada-line,#2a3441);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}\n' +
    // 单元格三重收口：不换行 + 溢出隐藏 + 省略号，任何一列都撑不宽表格
    id + ' .sp-cell{padding:3px 5px;border-bottom:1px solid var(--scada-line-soft,#1b232d);' +
    'color:var(--scada-text,#d7e0ea);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}\n' +
    id + ' .sp-row:hover .sp-cell{background:var(--scada-bg-strong,#16202b);}\n' +
    id + ' .sp-row-out .sp-cell{color:var(--scada-text-faint,#6d7a8a);}\n' +
    id + ' .sp-badge{display:inline-block;padding:0 4px;border-radius:var(--scada-radius-sm,3px);font-size:10px;line-height:15px;}\n' +
    id + ' .sp-high{color:var(--scada-green,#5fd18d);border:1px solid var(--scada-green,#5fd18d);}\n' +
    id + ' .sp-mid{color:var(--scada-gold,#d8b45a);border:1px solid var(--scada-gold,#d8b45a);}\n' +
    id + ' .sp-low{color:var(--scada-red,#e06a6a);border:1px solid var(--scada-red,#e06a6a);}\n' +
    id + ' .sp-empty{color:var(--scada-text-dim,#8b98a8);padding:8px 0;}\n'
  );
}

// ---------- DOM 挂载（以下才允许出现 document） ----------

function ensureStyle(doc) {
  const spec = SELECTION_PANEL_SPEC;
  if (doc.getElementById(spec.cssId)) return;
  const style = doc.createElement('style');
  style.id = spec.cssId;
  style.textContent = panelCss();
  (doc.head || doc.documentElement).appendChild(style);
}

// 工厂：把面板挂到 root（缺省 body）。返回 { el, render, setCollapsed, destroy }。
// 无 DOM 环境（node / SSR）调用返回 null，不抛错。
export function createSelectionPanel(options = {}) {
  const doc = options.doc || (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;
  const root = options.root || doc.body || doc.documentElement;
  if (!root) return null;
  ensureStyle(doc);

  const spec = SELECTION_PANEL_SPEC;
  const el = doc.createElement('section');
  el.id = spec.id;
  el.className = spec.collapsedByDefault && options.collapsed !== false ? 'sp-collapsed' : '';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', spec.title);
  el.innerHTML = panelHtml(options.model || {});

  let collapsed = el.className.indexOf('sp-collapsed') >= 0;
  const toggle = el.querySelector('.sp-toggle');
  const syncToggle = () => {
    if (!toggle) return;
    toggle.textContent = collapsed ? '▸' : '▾';
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  };
  syncToggle();

  const onClick = (event) => {
    const btn = event.target && event.target.closest ? event.target.closest('.sp-toggle') : null;
    if (!btn || !el.contains(btn)) return;
    event.preventDefault();
    event.stopPropagation(); // 不穿透到 3D 场景拾取
    collapsed = !collapsed;
    el.className = collapsed ? 'sp-collapsed' : '';
    syncToggle();
  };
  el.addEventListener('click', onClick);
  root.appendChild(el);

  const render = (model) => {
    el.innerHTML = panelHtml(model || {});
    const nextToggle = el.querySelector('.sp-toggle');
    if (nextToggle) {
      nextToggle.textContent = collapsed ? '▸' : '▾';
      nextToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
  };
  const setCollapsed = (value) => {
    collapsed = value === true;
    el.className = collapsed ? 'sp-collapsed' : '';
    syncToggle();
  };
  const destroy = () => {
    el.removeEventListener('click', onClick);
    if (el.parentNode) el.parentNode.removeChild(el);
  };
  return { el, render, setCollapsed, destroy, isCollapsed: () => collapsed };
}

// 兼容式别名：调用方既可以直接 createSelectionPanel()，也可以用 mountSelectionPanel() 挂载。
export function mountSelectionPanel(options = {}) {
  return createSelectionPanel(options);
}
