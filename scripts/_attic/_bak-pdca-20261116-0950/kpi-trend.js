// 实时 KPI 卡迷你趋势(sparkline)+ 目标偏差 · 单一事实源(U-14 / 驾驶舱 P1 ⑦-1)
// ----------------------------------------------------------------------------
// 背景:docs/cockpit-interaction-redesign.md §1 C4「突出偏差,而非堆数据 —— 显示
//   『当前值 / 目标值 / 偏差值』」、C5「趋势比数值更重要 —— 需在 KPI 卡内嵌迷你趋势」,
//   §3.1 L1 总览「顶部 KPI 驾驶舱条:产量 / 良率 / OEE / 能耗,每卡含 sparkline + 目标偏差」,
//   §4 P1 行 ⑦「KPI 卡补 sparkline + 目标偏差」可证伪判据「探针:KPI 卡含趋势元素」。
//   改造前 src/ui/kpi-panel.js 四张 L1 卡只有当前值与副值,既无历史序列也无目标口径。
// 本模块:零 THREE / 零 DOM 的纯函数事实源(可 node 直测)。所有规格与目标值集中在此,
//   渲染层 src/ui/kpi-panel.js 只消费纯函数的返回值,不自行硬编码任何规格数字。
// 口径边界:
//   · 覆盖面 = §3.1 的 **L1 四卡**(产量 out / 良率 q / 能耗 e / OEE o);
//     T-117 第二行三张过程型卡(WIP / 钢化装载率 / 缓存占用率)属另一语义层,
//     本轮不纳入、不硬对照(§16.5 边界),如实登记不冒充全量完成。
//   · 目标值全部取自项目既有且已登记出处的演示级/行业量级,不新编无依据常数;
//     出处逐行见 docs/authenticity-params.md §24 十行参数对照表。
//   · 能耗卡的偏差是「当前功率相对 88kW 基础负载的设备负载增量」,属信息量而非超标告警,
//     故 alert=false、tone 恒 info;其余三卡按「越高越好」在低于目标超容差时给琥珀提示。
//   · 偏差状态为相对容差带(±10%)的三态 above/within/below,不是「达标/不达标」好坏判定;
//     ISA-101 高级灰口径下默认中性,仅明显偏离才上色。
// 参数对照证据表见 docs/authenticity-params.md §24(⑦-1 十行)。
// ----------------------------------------------------------------------------

// ---------- 趋势规格(冻结,禁止运行时改写) ----------
export const KPI_TREND = Object.freeze({
  samples: 24,        // 环形缓冲采样点数(24 × 0.25s = 6s 迷你趋势窗口)
  width: 72,          // sparkline SVG 视口宽(px)
  height: 20,         // sparkline SVG 视口高(px)
  pad: 2,             // 视口内边距(px),防折线贴边被裁
  tolerance: 0.10,    // 相对容差 ±10%,落带内判 within(不上异常色)
  refreshSec: 0.25,   // 与 T-036 玻璃看板 / T-046 KPI 面板同节流节奏
  decimals: 2,        // points 坐标小数位(确定性,便于参数对照断言)
});

// ---------- L1 四指标词表(冻结,逐项独立声明;同值不同语义不别名化) ----------
export const KPI_TREND_METRICS = Object.freeze({
  out: Object.freeze({
    key: 'out', label: '产量', unit: '件/h', target: 150, higher: true, alert: true,
    // M2 D-2 收口:150 件/h 的既有出处在 §6.5(数据层),非 §11;章节指针逐项核准。
    source: '§6.5 A2 第 5 轮:中空线 24s 全线节拍派生的 KPI 理论速率 150 件/h',
  }),
  q: Object.freeze({
    key: 'q', label: '良率', unit: '%', target: 94, higher: true, alert: true,
    // M2 D-2 收口:94% 的既有出处在 §8.5(钢化炉温度与一次合格率),非 §11。
    source: '§8.5 钢化炉温度与一次合格率:质检链一次交检合格率 94%(SIM.kpi.quality.defectRate = 0.06 同源)',
  }),
  e: Object.freeze({
    key: 'e', label: '能耗', unit: 'kW', target: 88, higher: false, alert: false,
    source: '§11 SIM.kpi.energy 基础负载 base 80 + agv 3 + asrs 5 = 88 kW',
  }),
  o: Object.freeze({
    key: 'o', label: 'OEE', unit: '%', target: 85, higher: true, alert: true,
    source: '§11 A4 第 5 轮 OEE 世界级 85%(Tolk/OneNess 制造业通用分级标尺)',
  }),
});

// 稳定序:渲染、历史台账、探针、守卫共用同一顺序
export const KPI_TREND_KEYS = Object.freeze(['out', 'q', 'e', 'o']);

// ---------- 快照取值(纯函数;非法输入返回 NaN,由调用方决定是否采样) ----------
// 口径与 kpi-panel.js 主值严格同源:产量用件/h 速率(非累计件数,累计值画趋势是单调直线
// 无信息量)、良率/OEE 用百分数(与卡片主值显示一致)、能耗用当前 kW。
export function kpiTrendValueOf(kind, snap) {
  const s = snap && typeof snap === 'object' ? snap : {};
  const num = (v) => (Number.isFinite(v) ? Number(v) : NaN);
  switch (kind) {
    case 'out': return num(s.rateUnits);
    case 'q': return Number.isFinite(s.quality) ? s.quality * 100 : NaN;
    case 'e': return num(s.powerKw);
    case 'o': return Number.isFinite(s.oee) ? s.oee * 100 : NaN;
    default: return NaN;
  }
}

// ---------- 环形缓冲(纯函数,不可变:返回新数组,不改入参) ----------
// 非有限值一律丢弃(暂停/复位瞬间的 NaN 不污染趋势窗口);超长只保留最近 samples 个。
export function appendTrendSample(history, value, spec = KPI_TREND) {
  const cap = Math.max(1, Number(spec && spec.samples) || 1);
  const arr = Array.isArray(history) ? history.filter(Number.isFinite) : [];
  if (!Number.isFinite(value)) return arr.slice(-cap);
  return arr.concat(Number(value)).slice(-cap);
}

// ---------- sparkline 折线点串(零 DOM,纯字符串,供 SVG polyline 直接消费) ----------
// 规则:空序列 → 空串(面板显示占位);单值 / 全相等 → 视口中线水平线(防除零);
// 其余按 min..max 线性归一化到 [pad, height-pad],x 等距铺满 [pad, width-pad]。
// 坐标统一 toFixed(decimals),保证同输入恒同输出(可参数对照、可证伪)。
export function sparklinePoints(values, spec = KPI_TREND) {
  const w = Number(spec.width), h = Number(spec.height), p = Number(spec.pad);
  const d = Number(spec.decimals);
  const f = (n) => Number(n).toFixed(d);
  const vs = Array.isArray(values) ? values.filter(Number.isFinite).map(Number) : [];
  if (vs.length === 0) return '';
  const mid = h / 2;
  const flat = `${f(p)},${f(mid)} ${f(w - p)},${f(mid)}`;
  if (vs.length === 1) return flat;
  let min = Infinity, max = -Infinity;
  for (const v of vs) { if (v < min) min = v; if (v > max) max = v; }
  if (max - min < 1e-9) return flat;
  const spanX = w - 2 * p, spanY = h - 2 * p;
  return vs.map((v, i) => {
    const x = p + spanX * i / (vs.length - 1);
    const y = h - p - spanY * (v - min) / (max - min);
    return `${f(x)},${f(y)}`;
  }).join(' ');
}

// ---------- 目标偏差(零 DOM;三态 + 色调决策,供渲染与探针共用) ----------
// status 是相对容差带的三态,不含好坏判断;tone 才落到 UI 呈现(默认中性 info/ok)。
export function deviationOf(kind, value, spec = KPI_TREND) {
  const m = KPI_TREND_METRICS[kind];
  if (!m) return { key: String(kind), target: NaN, value: NaN, delta: 0, pct: 0, status: 'invalid', tone: 'info' };
  if (!Number.isFinite(value)) {
    return { key: m.key, target: m.target, value: NaN, delta: 0, pct: 0, status: 'invalid', tone: 'info' };
  }
  const tol = Number(spec.tolerance);
  const delta = value - m.target;
  const pct = m.target === 0 ? 0 : delta / m.target;
  const status = Math.abs(pct) <= tol ? 'within' : (delta > 0 ? 'above' : 'below');
  let tone = 'ok';
  if (!m.alert) tone = 'info';
  else if (status === 'within') tone = 'ok';
  else if (status === (m.higher ? 'below' : 'above')) tone = 'warn';
  else tone = 'good';
  return { key: m.key, target: m.target, value, delta, pct, status, tone };
}

// ---------- 卡片渲染属性(零 DOM 纯函数,由 kpi-panel.js 的 refresh() 真实消费) ----------
// 一次派生全部需要写进 DOM 的值,避免渲染层重复计算或散落硬编码。
const fmt = (n) => (Number.isFinite(n) ? String(Number(Number(n).toFixed(1))) : '--');
const signed = (n) => (n > 0 ? `+${fmt(n)}` : fmt(n));

export function kpiTrendCardAttrs(kind, snap, history, spec = KPI_TREND) {
  const m = KPI_TREND_METRICS[kind] || null;
  const value = kpiTrendValueOf(kind, snap);
  const nextHistory = appendTrendSample(history, value, spec);
  const dev = deviationOf(kind, value, spec);
  const unit = m ? m.unit : '';
  const label = m ? m.label : String(kind);
  // M2 D-3 收口:基准量指标(alert=false,如 88 kW 基础负载)不用「目标 / 偏差」措辞,
  //   避免「偏 +312」被误读为超标告警;改以「基准 / 负载增量」陈述,与 tone 恒 info 一致。
  //   其余三卡仍按 §1 C4 的「当前 / 目标 / 偏差」三元组,口径不变。
  const isReference = !!m && !m.alert;
  const deviationText = !m ? '目标 -- · 偏 --'
    : (isReference
      ? `基准 ${fmt(dev.target)} · 负载增量 ${signed(dev.delta)}`
      : `目标 ${fmt(dev.target)} · 偏 ${signed(dev.delta)}`);
  const title = !m ? ''
    : (isReference
      ? `${label} 当前 ${fmt(value)}${unit} / 基准 ${fmt(dev.target)}${unit} / 负载增量 ${signed(dev.delta)}${unit}(${dev.status})`
      : `${label} 当前 ${fmt(value)}${unit} / 目标 ${fmt(dev.target)}${unit} / 偏差 ${signed(dev.delta)}${unit}(${dev.status})`);
  return Object.freeze({
    key: String(kind),
    value,
    target: dev.target,
    status: dev.status,
    tone: dev.tone,
    sampleCount: nextHistory.length,
    nextHistory,
    points: sparklinePoints(nextHistory, spec),
    deviationText,
    title,
  });
}

// ---------- 趋势行 HTML(零 DOM 纯字符串,由 kpi-panel.js insertAdjacentHTML 消费) ----------
// 视口尺寸由事实源规格派生,渲染层不写死 72/20。
export function kpiTrendMarkup(spec = KPI_TREND) {
  return '<div class="kpi-trend">' +
    `<svg class="kpi-spark" viewBox="0 0 ${spec.width} ${spec.height}" preserveAspectRatio="none" aria-hidden="true">` +
    '<polyline points=""/></svg>' +
    '<span class="kpi-dev" data-tone="info">目标 -- · 偏 --</span>' +
    '</div>';
}

// 规格快照(供 window.__KPITREND__ 调试钩子与真机探针读取,不重复定义常量)
export function kpiTrendSpecSnapshot() {
  return Object.freeze({
    spec: { ...KPI_TREND },
    keys: [...KPI_TREND_KEYS],
    metrics: Object.fromEntries(KPI_TREND_KEYS.map((k) => [k, { ...KPI_TREND_METRICS[k] }])),
  });
}
