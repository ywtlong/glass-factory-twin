// 实时 KPI 卡「偏差文本可读性」展示层单一事实源
// (U-14 / 驾驶舱交互范式重构 P1 ⑦ 后续观察项,2026-11-16 09:50 轮)
// ----------------------------------------------------------------------------
// 背景:16:14 轮与 18:57 轮真机截图两度登记同一观察项 —— L1 四卡的偏差文本
//   「目标 150 · 偏 +12」/「基准 88 · 负载增量 +232」被
//   `#kpipanel .kpi-dev{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}`
//   在窄卡内截断,实际只见「目标 …」「基准 …」;§1 C4「突出偏差,而非堆数据」与
//   GB/T 25000.51 可理解性均要求偏差数值可读。07:30 指针把「KPI 偏差 ellipsis」
//   明确列入剩余池,本轮按 BACKLOG 既定项落地,不发明新维度。
// 根因:趋势行 `.kpi-trend` 为单行 flex,sparkline 固定占 52px,余给 `.kpi-dev`
//   的宽度不足一行中文;而 `text-overflow:ellipsis` 只把溢出藏起来,信息仍在
//   `card.title` 里却无法直接看见。故本轮同时做两件事:
//     (1) 布局改两行堆叠:spark 独占首行,偏差文本独占次行并取得整卡宽度;
//     (2) 偏差文本用紧凑文案(去分隔符 / 去字段内空格,语义关键词一个不减),
//         完整「当前 / 目标 / 偏差」三元组写入 `.kpi-dev` 的 title 供悬停取证。
// 本模块:零 import / 零 THREE / 零 DOM 的纯函数事实源(可 node 直测)。
//   所有规格数字与布局指令集中在此,渲染层 src/ui/kpi-panel.js 只消费返回值。
// 口径边界(防止「不同语义层硬对照」,本项目已多次踩坑):
//   · 本层是「展示形态」语义层,与 kpi-trend.js 的取值 / 容差 / 目标值口径
//     互不 import、不别名化;KPI_DEVIATION_VIEW_KEYS 与 KPI_TREND_KEYS 同形但
//     独立声明(守卫以「改一方而另一方不变」的变异验证)。
//   · **不改 kpiTrendCardAttrs() 既有九键的任何取值**:紧凑文案只是对既有
//     deviationText 的展示派生,§24 十行参数对照表与目标值口径逐位不变。
//   · 不改 src/main.js / KEYHINTS / 既有 7 卡主值渲染语句;零新增几何 / mesh 0 /
//     零新增快捷键 / 零仿真行为变化。
//   · 紧凑文案保留「目标」「基准」「负载增量」等中文语义关键词,不把数值与中文
//     糊成一串;完整信息由 fullText 承载,不因紧凑化而丢失。
// 出处(权威依据,项目内既有登记):
//   · BACKLOG.md 2026-11-14 16:14 / 18:57 完成记录「真机视觉观察」两项;
//   · docs/cockpit-interaction-redesign.md §1 C4、§3.1 L1、§4 P1 ⑦、5r 行;
//   · docs/authenticity-params.md §24(⑦-1 十行)与 §32(本轮十行)。
// 设计:M5 可证伪判据见 scripts/test-kpi-deviation-view.mjs。
// ----------------------------------------------------------------------------

// ---------- 展示规格(唯一定义处,冻结,禁止运行时改写) ----------
// layout          = 趋势行两行堆叠(spark 首行 / 偏差次行);
// sparkHeightPx   = sparkline 首行高度,取自改造前 .kpi-spark 的 height:14px;
// devFontPx       = 偏差文本字号,取自改造前 .kpi-dev 的 font:9px;
// devLineHeight   = 偏差文本行高,取自改造前 .kpi-dev 的 9px/1.3;
// separator       = 紧凑文案字段分隔(单空格,替代改造前的「 · 」);
// overflowPolicy  = 溢出策略:visible = 换行完整显示,不再省略号截断;
// titlePolicy     = full = 完整三元组写入 title,不丢失信息。
export const KPI_DEVIATION_VIEW_SPEC = Object.freeze({
  layout: 'stack',
  sparkHeightPx: 14,
  devFontPx: 9,
  devLineHeight: 1.3,
  separator: ' ',
  overflowPolicy: 'visible',
  titlePolicy: 'full',
});

// ---------- 独立决策词表(逐项独立声明,同值不同语义不别名化) ----------
export const KPI_DEVIATION_VIEW_DECISIONS = Object.freeze({
  layout: Object.freeze({ stack: '两行堆叠', inline: '单行并排' }),
  overflow: Object.freeze({ visible: '完整显示', ellipsis: '省略号截断' }),
  title: Object.freeze({ full: '完整三元组', compact: '仅紧凑文案' }),
});

// L1 四卡键序(与 KPI_TREND_KEYS 同形但独立声明,不别名化)
export const KPI_DEVIATION_VIEW_KEYS = Object.freeze(['out', 'q', 'e', 'o']);

// ---------- 紧凑文案(零 DOM 纯函数,由 kpi-panel.js 的 refresh() 真实消费) ----------
// 规则:以改造前 deviationText 的「 · 」切字段,字段内空白折叠为零、字段间用
//   spec.separator 连接。中文语义关键词与带符号数值一个不减,因此 ⑥ 段既有守卫
//   的「目标」/「基准」/「负载增量」锚点依旧成立;结果恒为不超过原文长度的字符串。
export function kpiDeviationCompactText(attrs, spec = KPI_DEVIATION_VIEW_SPEC) {
  const a = attrs && typeof attrs === 'object' ? attrs : {};
  const raw = typeof a.deviationText === 'string' ? a.deviationText : '';
  const sep = String(spec.separator);
  return raw.split('·').map((s) => s.trim().replace(/\s+/g, '')).filter(Boolean).join(sep);
}

// ---------- 展示属性(零 DOM 纯函数,一次派生全部需要写进 DOM 的值) ----------
// fullText 取既有 card.title(已含「当前 / 目标 / 偏差」三元组),不重复格式化数值,
//   避免与 §24 目标口径漂移;title 缺省时回退 deviationText,保证信息不为空。
export function kpiDeviationViewAttrs(attrs, spec = KPI_DEVIATION_VIEW_SPEC) {
  const a = attrs && typeof attrs === 'object' ? attrs : {};
  const raw = typeof a.deviationText === 'string' ? a.deviationText : '';
  const compactText = kpiDeviationCompactText(attrs, spec);
  const fullText = (typeof a.title === 'string' && a.title) ? a.title : raw;
  return Object.freeze({
    compactText,
    fullText,
    view: spec.layout,
    overflow: spec.overflowPolicy,
    titlePolicy: spec.titlePolicy,
    tone: a.tone || 'info',
    chars: compactText.length,
    sourceChars: raw.length,
  });
}

// ---------- 趋势行覆盖 CSS(零 DOM 纯字符串,由 kpi-panel.js 追加到样式表末尾) ----------
// 只覆盖三个既有选择器,既有 .kpi-trend / .kpi-spark / .kpi-dev 的原始声明逐字保留
//   (换据不削弱:历史结论仍由 test-kpi-trend.mjs ⑤/⑥/⑧ 段守住)。
export function kpiDeviationTrendCss(spec = KPI_DEVIATION_VIEW_SPEC) {
  const h = Number(spec.sparkHeightPx);
  const f = Number(spec.devFontPx);
  const lh = Number(spec.devLineHeight);
  const clip = spec.overflowPolicy === 'visible' ? 'clip' : 'ellipsis';
  return '#kpipanel .kpi-trend{flex-direction:column;align-items:stretch;height:auto;gap:0;}' +
    `#kpipanel .kpi-spark{flex:0 0 auto;width:100%;height:${h}px;}` +
    `#kpipanel .kpi-dev{display:block;width:100%;font:${f}px/${lh} var(--scada-mono);` +
    'white-space:normal;overflow:visible;text-overflow:' + clip + ';}';
}

// 规格快照(供调试与守卫读取,不重复定义常量)
export function kpiDeviationViewSpec() {
  return Object.freeze({
    spec: Object.freeze({ ...KPI_DEVIATION_VIEW_SPEC }),
    keys: Object.freeze([...KPI_DEVIATION_VIEW_KEYS]),
    decisions: Object.freeze({
      layout: Object.freeze({ ...KPI_DEVIATION_VIEW_DECISIONS.layout }),
      overflow: Object.freeze({ ...KPI_DEVIATION_VIEW_DECISIONS.overflow }),
      title: Object.freeze({ ...KPI_DEVIATION_VIEW_DECISIONS.title }),
    }),
  });
}
