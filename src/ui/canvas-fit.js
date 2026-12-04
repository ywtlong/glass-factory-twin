// 响应式 Canvas 适配器(2026-11-25 用户点名「交互空间溢出」根因治理)
//
// 背景(实测):`#temppanel` 的 canvas 固定 CSS 宽 420px、`#energypanel` 固定 576px,
//   而两者都被 `panelManager.wrapPanel()` 收进 310px 宽边缘栏 —— 栏内 panel-body
//   内容宽仅 258px → canvas 横向溢出 162px / 318px,被栏的 overflow-x:hidden 裁掉,
//   表现为「图表画到面板外、右端被切、X 轴说明压边」。这是**布局约束与固定像素尺寸
//   不匹配**的根因缺陷,不是单点样式问题。
//
// 本模块是唯一事实源,做两件事:
//   ① 纯函数 `fitCanvasMetrics()` —— 把「容器可用宽 / 设计宽 / 设计高 / DPR」算成
//      实际 CSS 尺寸与背衬像素尺寸(零 DOM,可在 node 用参数对照断言);
//   ② DOM 适配器 `attachCanvasFit()` —— 用 ResizeObserver 跟随容器宽度变化重设
//      背衬分辨率,并在尺寸变化时回调重绘(面板收起态/窗口缩放/栏展开都要跟上)。
//
// 尺寸策略(widthPolicy):
//   · 宽度 = min(设计宽, 容器可用宽) —— 宽容器不放大(保持原设计密度),窄容器必须收缩;
//   · 高度 = 设计高(曲线区纵横比可变,压扁高度会挤掉刻度与时间轴说明);
//   · 背衬 = CSS × DPR(上限 dprMax,防 3x 屏下过度分配)。
// 保底:容器宽度极端小(< minCssWidth)时仍按实测宽渲染并标记 tooNarrow,
//   以便探针把「面板确实太窄」暴露成可见告警,而不是靠隐藏溢出掩盖。
export const CANVAS_FIT_SPEC = Object.freeze({
  minCssWidth: 140, // 低于此宽视为容器异常(告警而非放大)
  dprMax: 3, // DPR 上限
  widthPolicy: 'min-design-and-avail', // 宽度 = min(设计宽, 可用宽)
  heightPolicy: 'fixed-design', // 高度 = 设计高
});

// 纯函数:计算 canvas 的实际渲染尺寸(全部返回整数像素,CSS 坐标)。
// availWidth ≤ 0(元素不可测 / display:none)时回落到设计宽 —— 由调用方在可见后重算。
export function fitCanvasMetrics(availWidth, designWidth, designHeight, dpr = 2, spec = CANVAS_FIT_SPEC) {
  const avail = Number.isFinite(availWidth) ? Math.floor(availWidth) : 0;
  const dw = Math.max(1, Math.floor(designWidth));
  const dh = Math.max(1, Math.floor(designHeight));
  const cssWidth = avail > 0 ? Math.min(dw, avail) : dw;
  const cssHeight = dh;
  const effDpr = Math.min(spec.dprMax, Math.max(1, Number(dpr) || 1));
  return {
    cssWidth,
    cssHeight,
    pixelWidth: Math.round(cssWidth * effDpr),
    pixelHeight: Math.round(cssHeight * effDpr),
    dpr: effDpr,
    // 是否真的被容器压窄(用于区分「设计宽本就合适」与「被迫收缩」)
    shrunk: cssWidth < dw,
    // 容器异常窄:不放大、不隐藏,交由探针告警
    tooNarrow: avail > 0 && avail < spec.minCssWidth,
    widthPolicy: spec.widthPolicy,
    heightPolicy: spec.heightPolicy,
  };
}

// 取元素内容宽(扣除左右 padding,不扣 border —— clientWidth 已含 padding):
// 优先用父级 panel-body 的 content 宽;取不到则回落到自身 clientWidth。
export function contentWidthOf(el, doc) {
  if (!el) return 0;
  const view = doc && doc.defaultView ? doc.defaultView : (typeof window !== 'undefined' ? window : null);
  const parent = el.parentElement;
  if (parent && view) {
    const cs = view.getComputedStyle(parent);
    const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const w = parent.clientWidth - pad;
    if (w > 0) return w;
  }
  return el.clientWidth || 0;
}

// DOM 适配器:跟随容器宽度重设背衬;返回 { resize, destroy, metrics }。
// onResize(metrics) 由面板用来重绘最后一帧(缓存 snapshot)。
export function attachCanvasFit(canvas, opts = {}) {
  const { designWidth, designHeight, dpr = 2, onResize = null, spec = CANVAS_FIT_SPEC } = opts;
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  // CSS 宽高由样式表控制(width:100%);这里只写背衬 + 变换矩阵。
  let metrics = null;

  const resize = () => {
    const avail = contentWidthOf(canvas);
    const next = fitCanvasMetrics(avail, designWidth, designHeight, dpr, spec);
    if (metrics && next.pixelWidth === metrics.pixelWidth && next.pixelHeight === metrics.pixelHeight &&
      next.cssWidth === metrics.cssWidth) {
      return metrics; // 未变化:避免每次 ResizeObserver 抖动都清空画布
    }
    metrics = next;
    canvas.width = next.pixelWidth;
    canvas.height = next.pixelHeight;
    if (ctx) ctx.setTransform(next.dpr, 0, 0, next.dpr, 0, 0);
    if (typeof onResize === 'function') onResize(next);
    return next;
  };

  resize();

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => resize());
    // 观察父容器(panel-body)—— canvas 自身宽度由 CSS 100% 决定,父宽变化才是根因
    if (canvas.parentElement) ro.observe(canvas.parentElement);
  }
  return {
    resize,
    destroy() { if (ro) { ro.disconnect(); ro = null; } },
    get metrics() { return metrics; },
  };
}
