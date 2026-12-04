// 面板上下文分层（⑨-3，2026-11-27）：纯逻辑模块，零 THREE 零 DOM，node 可直测。
//
// 为什么需要它（代码事实，非推测）：
//   `panel-manager` 的上下文原是**单槽**：`setContext(ctx)` 后写覆盖、`setContext(null)` 全清，
//   且上下文对象没有来源标记。而写入方有两个 —— U-11-03 设备点击（selectDevice）与
//   ⑨ 导航下钻（drilldownApply）。单槽下两者互踩：
//     · 「点设备后再下钻」→ 设备上下文被覆盖；
//     · 「下钻后点空白」→ selectDevice(null) 调 setContext(null)，把导航上下文一起清掉，
//       面包屑仍停在 L3 而面板已回到全局，状态发散。
//
// 本模块定义**分层语义**（其余模块只消费，不另立第二份规则）：
//   · 每条上下文带 `source` 来源标记（'drilldown' 导航 / 'device' 设备点击）；
//   · 优先级固定 `drilldown < device`（导航是「层级浏览」，设备点击是「即时聚焦」，后者更具体）；
//   · 同源写入 = 覆盖该来源（不叠加）；异源写入 = 入栈并存（不覆盖别人）；
//   · 清除 = **只清指定来源**（谁写谁清），清完自动回退到下一层；
//   · 栈顶决定实际生效的 keep（面板淡化/收边集合）。
//
// 唯一事实源纪律：`contextFor()` 返回的 `keep` 与 `focusOf().panels` 是**同一数组引用**
//   （不是复制），防止「层级说留 2 个、上下文说留 1 个」的双事实源（守卫按 `===` 断言）。

export const CONTEXT_SOURCES = Object.freeze({
  DRILLDOWN: 'drilldown', // ⑨ 导航下钻（层级浏览）
  DEVICE: 'device',       // U-11-03 设备点击（即时聚焦）
});

// 优先级：数组下标越大越优先（栈顶 = 允许"实际生效"的那一层）
export const CONTEXT_PRIORITY = Object.freeze([
  CONTEXT_SOURCES.DRILLDOWN,
  CONTEXT_SOURCES.DEVICE,
]);

export const CONTEXT_SOURCE_NAMES = Object.freeze({
  [CONTEXT_SOURCES.DRILLDOWN]: '导航',
  [CONTEXT_SOURCES.DEVICE]: '设备',
});

// 来源优先级下标；未知来源返回 -1（调用方据此拒绝写入，而不是静默当成最低优先级）
export function priorityOf(source) {
  return CONTEXT_PRIORITY.indexOf(String(source == null ? '' : source));
}

// 层级焦点（focusOf() 的返回值）→ 一条分层上下文；根层 / 非法输入 → null（= 无上下文）。
// opts.levelName 供上下文条显示中文层级名（如「产线」），opts.label 为节点名（如「切割线」）。
export function contextFor(focus, opts = {}) {
  if (!focus || typeof focus !== 'object') return null;
  const c = focus.context;
  if (!c || typeof c !== 'object') return null;
  const level = String(c.type == null ? '' : c.type);
  if (!level || level === 'root') return null; // 根层不构成上下文（全局面板）
  const id = String(c.id == null ? '' : c.id);
  if (!id) return null;
  const keep = Array.isArray(focus.panels) ? focus.panels : null; // 同一引用，不复制
  if (!keep) return null;
  const levelName = String((opts && opts.levelName) || '');
  const label = String((opts && opts.label) || id);
  return {
    source: CONTEXT_SOURCES.DRILLDOWN,
    type: level,
    id,
    name: levelName ? `${levelName} · ${label}` : label,
    keep,
    collapse: false, // 下钻默认不收起面板（收边由用户在上下文条上手动切换）
  };
}

// 入栈（不可变）：同源覆盖、异源并存，并按优先级稳定排序（低 → 高，栈顶在末尾）。
// 未知来源 / 非法上下文 → 原样返回副本（拒绝写入，避免来源标记被脏数据污染）。
export function pushContext(stack, ctx) {
  const base = Array.isArray(stack) ? stack.filter((e) => e && typeof e === 'object') : [];
  if (!ctx || typeof ctx !== 'object') return base.slice();
  const source = String(ctx.source == null ? '' : ctx.source);
  if (priorityOf(source) < 0) return base.slice();
  const entry = {
    source,
    type: String(ctx.type == null ? source : ctx.type),
    id: String(ctx.id == null ? '' : ctx.id),
    name: String(ctx.name == null ? (ctx.id == null ? '' : ctx.id) : ctx.name),
    keep: Array.isArray(ctx.keep) ? ctx.keep : [],
    collapse: !!ctx.collapse,
  };
  const out = base.filter((e) => String(e.source) !== source);
  out.push(entry);
  out.sort((a, b) => priorityOf(a.source) - priorityOf(b.source));
  return out;
}

// 栈顶（实际生效的那一层）；空栈 → null。
export function topContext(stack) {
  const arr = Array.isArray(stack) ? stack : [];
  let top = null;
  for (const e of arr) {
    if (!e || typeof e !== 'object') continue;
    if (!top || priorityOf(e.source) > priorityOf(top.source)) top = e;
  }
  return top;
}

// 清最高优先级来源（= 「清除当前上下文」按钮语义）；空栈原样返回。
export function clearTopContext(stack) {
  const arr = Array.isArray(stack) ? stack.slice() : [];
  const top = topContext(arr);
  return top ? arr.filter((e) => e !== top) : arr;
}

// 只清指定来源（谁写谁清）；其他来源原样保留 → 自动回退到下一层。
export function clearSource(stack, source) {
  const arr = Array.isArray(stack) ? stack : [];
  const s = String(source == null ? '' : source);
  return s ? arr.filter((e) => e && String(e.source) !== s) : arr.slice();
}

// 台账（供调试钩子 / 探针 / 守卫核对「谁在栈里、谁生效」）
export function contextRows(stack) {
  const arr = Array.isArray(stack) ? stack : [];
  const top = topContext(arr);
  return arr.map((e) => ({
    source: String(e.source),
    sourceName: CONTEXT_SOURCE_NAMES[String(e.source)] || String(e.source),
    priority: priorityOf(e.source),
    type: String(e.type),
    id: String(e.id),
    name: String(e.name),
    keep: Array.isArray(e.keep) ? e.keep.slice() : [],
    keepCount: Array.isArray(e.keep) ? e.keep.length : 0,
    collapse: !!e.collapse,
    active: !!top && e === top,
  }));
}

// 摘要（调试钩子 __PANELCONTEXT__ 的最小可断言面）
export function contextSummary(stack) {
  const arr = Array.isArray(stack) ? stack : [];
  const top = topContext(arr);
  return {
    depth: arr.length,
    sources: arr.map((e) => String(e.source)),
    activeSource: top ? String(top.source) : null,
    activeName: top ? String(top.name) : null,
    activeKeep: top && Array.isArray(top.keep) ? top.keep.slice() : [],
  };
}
