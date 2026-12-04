// ISA-101 设备状态色「单一事实源」(U-14 / 驾驶舱交互范式重构 P1 ⑤ 首子项,2026-11-08)
// 定位:全厂「设备状态词 idle / run / warn / alarm」的色值只在本文件定义一次,
//       device-monitor 快照、3D 设备徽章、2D 设备面板状态灯、面板级纯函数层全部由此派生,
//       杜绝「同一状态词三套色值」的静默漂移。
//
// 出处(权威依据,摘句):
//   · docs/cockpit-interaction-redesign.md §3.3「状态色规范(ISA-101 高级灰)」:
//     「正常 / 运行 中性灰 #8a95a3 —— 默认,一切正常态用灰」、
//     「预警 / 注意 琥珀 #BA7517」、「报警 / 危险 红 #E24B4A」、
//     「通行 / 就绪 绿 #639922 —— 仅用于可安全通行/已就绪,不用于运行中」;
//     同节末行「当前 violation:设备状态徽章、标签牌、按钮均用彩色表达『运行中』
//     —— 改为灰底 + 异常才上色」。
//   · 同文档 §1.1 C3「High Performance HMI:默认灰,仅异常上色 —— 正常态一律灰,
//     颜色只留给异常(红=危险/黄=警告/橙=趋势异常)」。
//
// 口径边界(防止「不同物理量硬对照」,本项目已多次踩坑):
//   · 本表**只覆盖设备四态**;KPI 卡主题强调色(产量橙/良率绿/能耗青/OEE 紫)、
//     报警面板 level 二级色、产线灯 run/idle/wait 三态词表、安灯塔六色、
//     订单/追踪面板状态色**属不同语义层**,不在本表内,登记为 P1 ⑤ 后续子项。
//   · idle 与 run **刻意同值**:ISA-101 规定正常态一律灰、颜色只承载异常信号;
//     「运行中 / 待机」的区别由 status.text 与徽章描边表达,不靠色相区分。
//   · 规格只作统一登记,不把色值当成工艺真值挂面板。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言(M5 可证伪判据见
//       scripts/test-status-palette.mjs 与 docs/authenticity-params.md §16)。

// ---------- 四态色板(唯一定义处) ----------
export const STATUS_PALETTE = Object.freeze({
  idle:  '#8a95a3', // 正常/待机 — 中性灰
  run:   '#8a95a3', // 正常/运行 — 中性灰(与待机同色,正常态不上彩色)
  warn:  '#BA7517', // 预警/注意 — 琥珀
  alarm: '#E24B4A', // 报警/危险 — 红
});

// 四态状态词(顺序即判定优先级无关的展示序;纯常量,导出供断言)
export const STATUS_KEYS = Object.freeze(['idle', 'run', 'warn', 'alarm']);

// ---------- 纯函数(与 V2-09 同名同签名,向后兼容) ----------

// 4 态归一:仅接受 idle/run/warn/alarm,非法/空一律回退 idle
export function normalizeStatusCls(cls) {
  if (cls === 'run' || cls === 'idle' || cls === 'warn' || cls === 'alarm') return cls;
  return 'idle';
}

// 是否异常态(warn/alarm 为异常;idle/run 为正常)。非法回退 idle → 非异常
export function isException(statusCls) {
  const n = normalizeStatusCls(statusCls);
  return n === 'warn' || n === 'alarm';
}

// 面板/徽章/状态灯统一取色(非法输入回退 idle 的中性灰)
export function hexOfStatus(cls) {
  return STATUS_PALETTE[normalizeStatusCls(cls)];
}

// 3D CanvasTexture 需要的 0xRRGGBB 整数形式(与 hexOfStatus 同源派生,不另写死)
export function hexNumOfStatus(cls) {
  return parseInt(hexOfStatus(cls).slice(1), 16);
}

// 4 态色码表副本(导出供断言;返回副本避免外部污染源表)
export function statusColorMap() {
  return { ...STATUS_PALETTE };
}

// 3D 徽章键 ← 状态词(同源映射,取代 fx 层各自的字面量表)
export function badgeKeyOf(cls) {
  const n = normalizeStatusCls(cls);
  if (n === 'run') return 'RUNNING';
  if (n === 'alarm') return 'ALARM';
  if (n === 'warn') return 'WARN';
  return 'STANDBY';
}

// 面板级色码(同源:同一状态词、同一色板;非法回退 idle)
export function mapBadgeToPanel(cls) {
  const n = normalizeStatusCls(cls);
  return { cls: n, color: STATUS_PALETTE[n] };
}

// 高级灰判定(纯函数)。输入 {panelId: statusCls},输出 {cls, dim, accent}:
//   正常态 → dim=true(进入高级灰,不抢视觉);异常态 → dim=false(保留彩色高亮)
export function applyAdvancedGray(panelStatusMap) {
  const out = {};
  const src = panelStatusMap && typeof panelStatusMap === 'object' ? panelStatusMap : {};
  for (const key of Object.keys(src)) {
    const n = normalizeStatusCls(src[key]);
    out[key] = {
      cls: n,
      dim: !isException(n),
      accent: STATUS_PALETTE[n],
    };
  }
  return out;
}

// 供 M5 守卫核对的色板指纹:去重后的色值集合(升序)。
// ISA-101 判据要求「无第 4 种状态色」→ 正常态灰 + 琥珀 + 红 = 恰好 3 种。
export function statusPaletteSignature() {
  return [...new Set(STATUS_KEYS.map((k) => STATUS_PALETTE[k]))].sort();
}

// 面板级色表(与 V2-09 同名导出,保持既有 import 零破坏)
export const PANEL_STATUS_COLORS = Object.freeze({ ...STATUS_PALETTE });

// ---------- 运行时状态同步(纯逻辑,零 THREE/DOM,供 main.js 0.25s 节流块接线) ----------
// V2-09 原 `statusColorState = { dim:true, panelStatus:{} }` 是「未接线的死代码孤岛」:
// 只挂在 __STATUSCOLOR__ 调试钩子上,没有任何面板消费 applyAdvancedGray。
// 本函数把「设备监控快照 → 归一状态词 → 高级灰判定」串成可测的纯链路:
//   · snapshotOf(key) 返回 {cls,...} 或 null(取不到一律回退 idle,不抛错);
//   · 输出 panelStatus(逐设备归一状态词)与 gray(逐面板高级灰判定);
//   · synced = 实际取得快照的设备数,供 M5 守卫核对「statusCls 覆盖所有设备徽章」。
export function syncPanelStatus(snapshotOf, keys) {
  const panelStatus = {};
  const list = Array.isArray(keys) ? keys : [];
  let synced = 0;
  for (const key of list) {
    let st = null;
    try { st = typeof snapshotOf === 'function' ? snapshotOf(key) : null; } catch { st = null; }
    panelStatus[String(key)] = normalizeStatusCls(st && st.cls);
    synced++;
  }
  return { panelStatus, gray: applyAdvancedGray(panelStatus), synced };
}
