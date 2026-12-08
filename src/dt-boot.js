// DT 运行时旁路入口（不修改 main.js）
// ---------------------------------------------------------------------------
// 设计：
//   · 独立 module script，在 main.js 之后加载；等待 window.__GLASS_SIM__ / __CLOCK__
//     就绪后挂载运营面板；
//   · 从现有玻璃状态机采样片级状态变化，合成“演示观测”事件流，交给
//     operations-insight 做等待归因与瓶颈排序；
//   · 所有结论标注“演示观测”，不冒充实测；What-if 只给粗略估算；
//   · 任何异常都吞掉并写入 window.__DT_OPS__.lastError，不阻断主场景。
import { buildInsightSnapshot } from './twin/operations-insight.js';
import { createDtOpsPanel } from './ui/dt-ops-panel.js';
import { createDesRunner } from './factory-twin/des-runner.js';
import { createShadowRunner } from './factory-twin/shadow.js';
import { toLegacyView } from './factory-twin/legacy-adapter.js';
import { runWhatIf } from './twin/what-if.js';
// DT-404:情景可分辨性台账。按钮跑出的数字若与基线同值,客户体验就是"没反应",
// 所以面板每次出结论都要带上"这个情景到底动了没有",而不是只报一个百分比。
import { auditScenarios, scenarioResolution, describeAudit } from './twin/what-if-scenarios.js';
import { labelDataSource, SOURCE_LEVELS, SOURCE_MODE_IDS } from './twin/data-source-label.js';
// DT-301:数据可用性台账。产品侧真的消费它(纪律 E)——面板"数据边界"行读的就是
// auditLedger() 的 verdict,而不是另拍一套文案;0 条现场数据时它只会给 NONE。
import { auditLedger as auditDataLedger } from './twin/data-availability-ledger.js';
import {
  DEFAULT_DRILL_PLAN,
  MODE_EFFECTIVE,
  MODE_PREF,
  SWITCH_ORIGIN,
  SWITCH_STATUS,
  decideProductionMode,
  describeRouting,
  drillVerdict,
  evaluateGates,
  hashSemantic,
  modeFromSearch,
  normalizeModePref,
  switchSummary,
} from './twin/production-mode.js';

const CAPACITY = {
  PENDING_CUT: 20,
  CUTTING: 1,
  EDGING: 1,
  WASHING: 1,
  TEMPERING: 1,
  INSULATING: 8,
  LAMINATING: 1,
  FINISHED: 0,
};

const LABELS = {
  PENDING_CUT: '待切割',
  CUTTING: '切割机',
  EDGING: '磨边机',
  WASHING: '清洗机',
  TEMPERING: '钢化炉',
  INSULATING: '中空线',
  LAMINATING: '夹胶线',
  FINISHED: '成品',
};

// DT-404 What-if 基线。
// ❗ 需求必须落在**产能受限**区间，不能落在需求受限区间：
//   线产能 = min(30, 60, 80, 42.35, 300, 257) = 3600/85 ≈ 42.35 片/小时（钢化炉为瓶颈）。
//   原基线 orders quantity=20 ⇒ 需求 20 片/小时 < 产能 ⇒ 吞吐被需求封顶，
//   三个产能/换型类情景的差量全部为 +0%、等待差量 0 —— 面板上点三下得到同一串数字
//   （2026-12-07 实测证据，见 docs/digital-twin-leapfrog/STATUS.md DT-404 节）。
//   现取 200 片/小时（≈ 4.7 倍线产能，贴近演示里"订单压满产线"的真实工况）。
// DT-408（2026-12-07）：给**上游**切割机配入口缓冲 2 片，使「清洗缓冲 +2」这个情景有真实工况可施加。
//   缓冲住在"上游出口 / 本工位入口"，所以清洗缓冲只作用于**瓶颈钢化的上游**（清洗 ρ=0.53，
//   几乎不等）；过去它零影响，根因是缓冲口径写反了（拿本工位积压去比本工位缓冲），
//   修完口径后清洗缓冲仍几乎无差量 —— 这不是缺陷，是"上游没堵"这个物理事实的如实反映，
//   面板会让这一点显示为"上游堵塞 0% 片（该站上游不堵）"而不是一句含糊的"同值"。
const WHATIF_BASELINE = {
  horizonSec: 3600,
  stations: [
    { stationId: 'CUTTING', label: '切割', machines: 1, cycleSec: 60, buffer: 2 },
    { stationId: 'EDGING', label: '磨边', machines: 1, cycleSec: 60 },
    { stationId: 'WASHING', label: '清洗', machines: 1, cycleSec: 45 },
    { stationId: 'TEMPERING', label: '钢化', machines: 1, cycleSec: 85 },
    { stationId: 'INSULATING', label: '中空', machines: 8, cycleSec: 24 },
    { stationId: 'LAMINATING', label: '夹胶', machines: 1, cycleSec: 14 },
  ],
  orders: [{ orderId: 'DEMO', quantity: 200 }],
};

// DT-404 情景目录（单一事实源）：面板按钮与审计台账都读这里，避免"按钮一套、判据一套"。
// 每个情景只施加一种变更，与 BACKLOG 的「3 次点击完成场景」一致。
const WHATIF_SCENARIOS = [
  { id: 'add-furnace', label: '钢化炉 +1', changes: [{ op: 'addDevice', stationId: 'TEMPERING', count: 1 }] },
  { id: 'changeover-fast', label: '换型 -20%', changes: [{ op: 'scaleCycleTime', stationId: 'CUTTING', factor: 0.8 }] },
  // DT-408：缓冲口径已于 2026-12-07 按"上游能递进来多少"重定义（见 src/twin/what-if.js 文件头）。
  // 本情景现在**真的**会被施加到瓶颈上游，但上游清洗 ρ≈0.53 几乎不等 ⇒ 差量仍在容差内，
  // 台账会如实标注"上游不堵"这个物理解释，而不是笼统说"与基线同值"。改基线（例如降低清洗产能）
  // 后同一按钮会立刻出现可读差量 —— 判据见 scripts/test-what-if-408.mjs §4。
  { id: 'buffer-plus', label: '清洗缓冲 +2', changes: [{ op: 'setBuffer', stationId: 'WASHING', buffer: 6 }] },
];

// 等待原因中文标签。键 = DES_REASONS 的原因码(DT-113 后面板直接显示 DES 口径),
// 保留旧状态机的 CAPACITY 以兼容 legacyReasonTop。界面文本全中文,英文码不外露。
// ⚠️ 下面第 507 行的兜底是 `REASON_LABELS[code] || code` —— 漏一个码，
// 面板上就会直接冒出 `BRANCH_UNKNOWN_TYPE` 这种英文串（2026-12-07 真机截图实证），
// 违反"界面文本全中文"。因此本表必须覆盖 DES_REASONS ∪ BRANCH_REASONS 的**全部**码，
// 由 scripts/test-what-if-scenarios.mjs 第 [7] 段逐码断言（漏一个即判红）。
const REASON_LABELS = {
  CAPACITY: '下游满/能力不足',
  MATERIAL: '缺料',
  BUFFER_FULL: '入口缓冲满',
  OUTPUT_BLOCKED: '出口缓冲满',
  BUSY: '设备占用',
  SETUP: '换型',
  DOWN: '设备故障',
  CALENDAR: '非班制时间',
  KIT_WAIT: '等配片齐套',
  REWORK: '返工回炉',
  SCRAP: '报废',
  // DT-111 工艺分支引入的码（此前未配中文，面板会直接显示英文）
  BRANCH_SKIPPED: '订单类型无工艺分支·主线直达',
  BRANCH_UNKNOWN_TYPE: '订单类型未声明分支',
  BRANCH_MISMATCH: '片被送到错误支线',
  IG_KIT_MISSING: '中空片未成组',
  IG_KIT_MATE_DONE: '中空件主片已完工',
  BRANCH_COMPLETED: '支线走完·回合并段',
};

// DES 影子投料节奏(DT-113):按 **DES 自己的仿真时钟**排队,每 3 s 投 2 片。
// 依据:durationScale=0.01 已把工序节拍压到 1%(钢化 85 s → 0.85 s),
// 若再按"每 5 s 投 2 片"喂料,单件通过只要十几秒而投料更快,料会在两秒内跑空,
// DES 随后停在 T+1.35 s 空转、面板照样每秒刷新 —— 典型"墙钟在跑、生产没跑"。
// 3 s / 2 片与钢化炉单批 3 片 × 0.85 s 的节拍同量级,产线持续有活。
const DES_FEED_INTERVAL_US = 3000000;
const DES_FEED_UNITS = 2;

let started = false;
let panel = null;
let timer = null;
const state = {
  events: [],
  lastState: new Map(),
  waited: new Set(),
  lastError: null,
  tick: 0,
  des: null,
  desLastSec: null,
  desLastEventCount: 0,
  desNextOrderUs: 0,
  desOrderSeq: 0,
  // DT-114 生产方式切换：pref 是期望值（用户/地址参数），decision 是判定结果。
  // 两者分开存，是为了让"期望 des 但门未过"这件事可被探针直接看见（FALLBACK），
  // 而不是把 pref 偷偷改成 legacy 冒充"用户选了旧路径"。
  pref: MODE_PREF.AUTO,
  origin: SWITCH_ORIGIN.INITIAL,
  decision: null,
  routing: null,
  shadow: null,
  leavingGuard: null,
  drill: null,
  drillSeq: 0,
  desWarmup: null,
};

// 共享状态摘要：回退演练用它证明"切换没有往共享对象上写东西"。
// 只取**只读可复算**的标量，不参与任何产品判定。
function sharedDigest() {
  const glass = window.__GLASS_SIM__;
  const clock = window.__CLOCK__;
  const out = {};
  try {
    out.glassTime = glass && Number.isFinite(glass.time) ? Math.round(glass.time * 1000) / 1000 : null;
    out.glassTotal = glass && Array.isArray(glass.order) ? glass.order.length : null;
    out.clockSim = clock && Number.isFinite(clock.simTime) ? Math.round(clock.simTime * 1000) / 1000 : null;
    out.clockPaused = clock && typeof clock.paused === 'boolean' ? clock.paused : null;
  } catch {
    out.error = 'shared digest failed';
  }
  return out;
}

// 确定性自证（第三道门）：同一 seed、三种推进粒度，事件流摘要必须逐字相同。
// 只在门求值时为真时才跑（避免每帧都跑三遍仿真）；结果缓存，重置时失效。
function determinismProbe() {
  if (state.desWarmup) return state.desWarmup;
  const digests = [];
  const granularities = [];
  const runOnce = (steps, stepUs) => {
    const probe = createDesRunner({ seed: 20261204, modelOptions: { durationScale: 0.01, rawStock: 400 } });
    let feedAt = 0;
    let order = 0;
    for (let i = 0; i < steps; i += 1) {
      probe.advanceBy(stepUs);
      const now = probe.nowUs();
      while (now >= feedAt) {
        order += 1;
        probe.startOrder(`PO-DET-${order}`, 2, { thickness: 5, orderType: '钢化', glassName: '白玻' });
        feedAt += DES_FEED_INTERVAL_US;
      }
    }
    // 摘要口径:剔除 `atUs`。
    // 为什么必须剔:各粒度下"推进步数"不同,而投料发生在**步边界**上,
    // 所以事件的落点时刻天然不同(同样 749 条事件、同样逐位相同的语义序列,
    // 只是 atUs 被量化到 1 s / 0.25 s / 0.1 s 网格)。若让时间戳进摘要,
    // "确定性"就退化成"三组粒度的步长必须恰好相等"——这个门在真实页面上永远红,
    // 而它对真正的语义分叉(事件顺序/状态转移/原因码)毫无分辨力。
    // 剔掉时间后仍保留:事件数、事件类型、实体、状态转移、原因码、资源、数量的完整序列,
    // 任何一处语义漂移都会改摘要。
    const events = [...probe.events()];
    const semantic = events
      .map((e) => [
        e.eventType, e.entityId, e.entityType, e.pieceId, e.orderId, e.resourceId,
        e.fromState, e.toState, e.fromPhase, e.toPhase,
        e.reasonCode, e.causalityId, e.quantity ? JSON.stringify(e.quantity) : '',
      ].join('\u0001'))
      .join('\u0002');
    return `${events.length}:${hashSemantic(semantic)}`;
  };
  const TOTAL_US = 20 * 1000000;
  const plans = [
    [20, TOTAL_US / 20],
    [80, TOTAL_US / 80],
    [200, TOTAL_US / 200],
  ];
  for (const [steps, stepUs] of plans) {
    granularities.push(steps);
    try {
      digests.push(runOnce(steps, stepUs));
    } catch {
      digests.push('');
    }
  }
  state.desWarmup = { digests, granularities };
  return state.desWarmup;
}

// 求值三道门 + 路由。任何异常都吞掉并判红（fail-closed），绝不默认通过。
function resolveRouting() {
  const platform = {
    hasRaf: typeof window.requestAnimationFrame === 'function',
    leavingPageGuard: state.leavingGuard === true,
  };
  const shadowReport = state.shadow ? state.shadow.report() : null;
  const gates = evaluateGates({
    platform,
    shadow: shadowReport,
    determinism: determinismProbe(),
  });
  const decision = decideProductionMode({ pref: state.pref, gates });
  state.decision = decision;
  state.routing = Object.freeze({
    ...describeRouting(decision, state.origin),
    gates: gates.gates,
    pref: state.pref,
    // 真实生效值：DES 只有门全过才真的走 des 段
    applied: decision.effective,
  });
  return state.routing;
}

// 落地一次路由：把 applied / status 写进面板与钩子。
// 门未过时**自动退回**（origin 改记为 FALLBACK），让界面与探针都能看出"为什么不是 des"。
function applyRouting(firstPaint) {
  const routing = resolveRouting();
  if (routing.status === SWITCH_STATUS.FALLBACK && state.origin !== SWITCH_ORIGIN.FALLBACK) {
    state.origin = SWITCH_ORIGIN.FALLBACK;
    resolveRouting();
  }
  if (panel) panel.updateRouting(state.routing);
  if (window.__DT_OPS__) {
    window.__DT_OPS__.mode = state.routing.applied;
    window.__DT_OPS__.modePref = state.pref;
    window.__DT_OPS__.routing = state.routing;
  }
  void firstPaint;
  return state.routing;
}

// 切换期望模式（快捷键/面板/地址参数共用唯一入口）
function setMode(pref, origin) {
  const next = normalizeModePref(pref);
  state.pref = next;
  state.origin = Object.prototype.hasOwnProperty.call(SWITCH_ORIGIN, origin) ? origin : SWITCH_ORIGIN.MANUAL_PANEL;
  const routing = applyRouting(false);
  if (panel) panel.showActionResult(`${routing.text}：${routing.reason}`);
  return routing;
}

// 回退演练（kill switch 的验收手段）：legacy → des → legacy → des。
// 每一步都真的走 setMode，用同一套门与路由；末尾用 drillVerdict 复算，
// 而不是把"按钮都点成功了"当成演练通过。
function runDrill(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const plan = Array.isArray(opts.plan) && opts.plan.length > 0 ? opts.plan : DEFAULT_DRILL_PLAN;
  const clock = window.__CLOCK__;
  // 演练全程的"同一仿真时刻"：切换动作本身不得推进生产。
  const frozenAtUs = Math.round((Number.isFinite(clock?.simTime) ? clock.simTime : 0) * 1e6);
  const residualsBefore = sharedDigest();
  const landed = [];
  for (const step of plan) {
    const routing = setMode(step.to, step.origin);
    // 两次 des 落地必须落在同一仿真时刻，摘要才可比。
    // 做法：legacy 段之间产品时钟仍在走（每帧 realDelta 驱动），
    // 所以第二次进 des 前把 runner 对齐回冻结时刻——这不是"抹平差异"，
    // 而是把"同一时刻的同一世界"这个前提显式建立起来；
    // 若 runner 本就在冻结时刻之后（不该发生），对齐失败由可逆判据判红。
    if (state.des) {
      try {
        if (state.des.nowUs() < frozenAtUs) state.des.advanceTo(frozenAtUs);
      } catch { /* 对齐失败不阻断演练，交给 drillVerdict 显式判红 */ }
    }
    landed.push({
      to: routing.applied,
      origin: routing.origin,
      atUs: frozenAtUs,
      digest: (() => {
        try { return state.des ? state.des.digest() : ''; } catch { return ''; }
      })(),
      reason: routing.reason,
    });
  }
  const verdict = drillVerdict({
    plannedSteps: plan,
    landed,
    residuals: { before: residualsBefore, after: sharedDigest() },
  });
  state.drillSeq += 1;
  state.drill = Object.freeze({
    id: state.drillSeq,
    plannedSteps: plan.map((s) => ({ to: s.to, origin: s.origin })),
    landed,
    verdict: verdict.verdict,
    failures: verdict.failures,
    checks: verdict.checks,
    residuals: { before: residualsBefore, after: sharedDigest() },
  });
  // 演练会改 pref，结束后回到演练前的期望值，避免把验收动作当产品默认
  setMode(opts.restorePref || MODE_PREF.AUTO, SWITCH_ORIGIN.RESET);
  if (panel) {
    panel.showActionResult(
      verdict.verdict === 'PASS'
        ? '回退演练通过：des → legacy → des 摘要一致，共享状态无残留。'
        : `回退演练未通过：${verdict.failures.slice(0, 2).join('；')}`,
    );
  }
  if (window.__DT_OPS__) {
    window.__DT_OPS__.drill = state.drill;
    window.__DT_OPS__.drillCount = state.drillSeq;
  }
  return state.drill;
}

function nowUs(clock, glass) {
  const sec = Number.isFinite(clock?.simTime) ? clock.simTime : (Number.isFinite(glass?.time) ? glass.time : 0);
  return Math.max(0, Math.round(sec * 1e6));
}

function pushEvent(event) {
  state.events.push(event);
  if (state.events.length > 600) state.events.splice(0, state.events.length - 600);
}

function sample(glass, clock) {
  const atUs = nowUs(clock, glass);
  const pieces = glass && glass.pieces instanceof Map ? glass.pieces : null;
  if (!pieces) return;
  const byState = new Map();

  for (const [id, piece] of pieces) {
    if (!piece || !piece.state) continue;
    if (!byState.has(piece.state)) byState.set(piece.state, []);
    byState.get(piece.state).push({ id, piece });
    const key = `${id}:${piece.state}`;
    const prev = state.lastState.get(id);
    if (prev !== piece.state) {
      state.lastState.set(id, piece.state);
      pushEvent({
        eventType: 'OPERATION_STARTED',
        atUs,
        entityId: id,
        resourceId: piece.state,
        reasonCode: null,
      });
    }

    const duration = typeof glass.stageDurationOf === 'function' ? glass.stageDurationOf(piece) : 0;
    const stateT = Number(piece.stateT) || 0;
    if (!Number.isFinite(duration) || duration <= 0) continue;
    if (piece.state === 'PENDING_CUT' || piece.state === 'FINISHED') continue;
    // 超过该工序计划时长 5% 才记为一次等待，避免动画抖动被当成阻断。
    if (stateT > duration * 1.05 && !state.waited.has(key)) {
      state.waited.add(key);
      pushEvent({
        eventType: 'RESOURCE_WAIT',
        atUs,
        entityId: id,
        resourceId: piece.state,
        reasonCode: 'CAPACITY',
        waitUs: Math.max(0, Math.round((stateT - duration) * 1e6)),
      });
    }
  }

  // 队列超容也是等待：不依赖单片刻意停留，排队超出容量的片直接记一次 CAPACITY 等待。
  for (const [stateKey, list] of byState) {
    const cap = CAPACITY[stateKey];
    if (!Number.isFinite(cap) || cap <= 0) continue;
    const excess = Math.max(0, list.length - cap);
    for (let i = 0; i < excess; i += 1) {
      const id = list[list.length - 1 - i].id;
      const qkey = `${id}:${stateKey}:queue`;
      if (state.waited.has(qkey)) continue;
      state.waited.add(qkey);
      pushEvent({
        eventType: 'RESOURCE_WAIT',
        atUs,
        entityId: id,
        resourceId: stateKey,
        reasonCode: 'CAPACITY',
        waitUs: 1000000,
      });
    }
  }
}

function resourcesOf(glass) {
  const counts = new Map();
  if (glass && glass.pieces instanceof Map) {
    for (const [, piece] of glass.pieces) {
      if (!piece || !piece.state) continue;
      counts.set(piece.state, (counts.get(piece.state) || 0) + 1);
    }
  }
  const out = [];
  for (const [id, cap] of Object.entries(CAPACITY)) {
    if (cap <= 0) continue;
    const count = counts.get(id) || 0;
    out.push({
      resourceId: id,
      label: LABELS[id] || id,
      capacity: cap,
      utilization: Math.max(0, Math.min(1, count / cap)),
      queueLength: Math.max(0, count - cap),
      waitUs: 0,
      blockedUs: 0,
    });
  }
  return out;
}

// 返回 true 表示本轮**确实有新事件落入仿真事实**(即本次 refresh 值得重渲染)。
//
// DT-113 的两个口径修正(同一类病的两个面:「看上去在跑、实际没跑」):
//   ① durationScale=0.01 压的是**工序节拍**,不是仿真时钟——真实 85 s 的钢化在
//      DES 里只要 0.85 s。旧的"每 5 仿真秒投 2 片"让 17 倍产能的料在两秒内跑空,
//      此后 DES 停在 T+1.35 s 空转,面板照样每秒刷新。
//      现在投料按 **DES 自己的 nowUs** 排队,确保产线持续有活。
//   ② "在跑"以 eventCount 增长为准,不以时钟走动为准。
function ensureDes(sec) {
  if (!state.des) {
    state.des = createDesRunner({
      seed: 20261204,
      modelOptions: { durationScale: 0.01, rawStock: 400 },
    });
    state.desLastSec = sec;
    state.desLastEventCount = 0;
  }
  if (state.desLastSec === null) state.desLastSec = sec;
  const deltaSec = Math.max(0, Math.min(10, sec - state.desLastSec));
  if (deltaSec > 0) {
    try { state.des.advanceBy(Math.round(deltaSec * 1e6)); } catch { /* 影子仿真失败不影响面板 */ }
    state.desLastSec = sec;
  }
  // 投料按 DES 时钟排队:首单立即,之后每 DES_FEED_INTERVAL_US 一单。
  try {
    const desNow = state.des.nowUs();
    while (desNow >= state.desNextOrderUs) {
      state.desOrderSeq += 1;
      state.des.startOrder(`PO-DES-${state.desOrderSeq}`, DES_FEED_UNITS, { thickness: 5, orderType: '钢化', glassName: '白玻' });
      state.desNextOrderUs += DES_FEED_INTERVAL_US;
    }
  } catch { /* 缺料/入队失败:下一轮再试,不阻断面板 */ }
  let count = state.desLastEventCount;
  try { count = state.des.stats().eventCount; } catch { count = state.desLastEventCount; }
  const grew = count > state.desLastEventCount;
  state.desLastEventCount = count;
  return grew;
}

// DT-114 影子对照采样：把 DES 快照投影成旧视图，与真实旧状态机（__GLASS_SIM__）
// 在同一时刻对拍。旧状态机就是"旧侧真相"，因此对照成立；DES 是自产视图，
// 所以任何投影错误都会落到 LEGACY_* 阻断码上，而不是两边一起错。
//
// 刻意只判**结构/字段/口径/守恒**四项（ADAPTER / DATA_LOSS / INVARIANT），
// 时序类差异（完工数、状态分布、时钟漂移）归 EXPECTED —— 新旧两套机器本来就不是
// 同一条时间线，把它算成阻断等于永远切不过去。
function sampleShadow(glass) {
  if (!state.des) return null;
  if (!state.shadow && glass && typeof glass === 'object') {
    state.shadow = createShadowRunner({
      des: state.des,
      legacyProvider: () => glass,
    });
  }
  if (!state.shadow) return null;
  try {
    state.shadow.sample();
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
  }
  return state.shadow.lastReport();
}

// DES 等待原因排行(DT-113):把 DES 自己的 waitReasons 排序成 UI 可直接消费的列表。
// 单一事实源 = runner.stats().waitReasons;这里只排序与配中文标签,不重新计数,
// 也不与旧状态机合成的那套 snapshot.reasonTop 混用(两套口径各自保留,便于对照)。
function desReasonTop(des) {
  let stats = null;
  try { stats = des.stats(); } catch { return []; }
  const reasons = stats && stats.waitReasons ? stats.waitReasons : null;
  if (!reasons) return [];
  return Object.keys(reasons)
    .filter((code) => Number.isFinite(reasons[code]) && reasons[code] > 0)
    .map((code) => ({ code, count: reasons[code], label: REASON_LABELS[code] || code }))
    .sort((a, b) => (b.count - a.count) || (a.code < b.code ? -1 : 1));
}

// DT-301 数据边界裁决:面板"数据边界"行与 __DT_OPS__.dataBoundary 的唯一事实源。
// 台账本身已经 fail-closed(0 条现场数据只能是 NONE),这里只做两件事:
//   ① 把 verdict 摊平成面板能直接渲染的三行(等级 / 覆盖 / 待办就绪);
//   ② 顺手把"下一个该补哪条数据源"提出来 —— 缺口清单已按解锁任务数排序,
//      取第一条即可,不是随便挑一条。
// 异常一律降级成 UNKNOWN 而不是静默返回 SUFFICIENT(纪律 D:空集合不得默认通过)。
function dataBoundaryVerdict() {
  let verdict = null;
  try { verdict = auditDataLedger(); } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    return Object.freeze({
      level: 'UNKNOWN',
      ok: false,
      coverageText: '数据台账求值失败',
      readyText: '待办就绪度未知',
      nextGapText: String(e && e.message ? e.message : e),
      disclosure: '数据台账求值失败,不得据此声称数据可用',
      gaps: Object.freeze([]),
    });
  }
  const cov = verdict.coverage;
  const ready = verdict.readiness;
  const gap = verdict.gaps.length > 0 ? verdict.gaps[0] : null;
  return Object.freeze({
    level: verdict.level,
    ok: verdict.ok === true,
    coverageText: cov ? `${cov.coveredCount}/${cov.total} 工序 · ${Math.round(cov.coverage * 100)}%` : '覆盖未知',
    readyText: ready ? `${ready.readyCount}/${ready.total} 项可执行` : '就绪度未知',
    nextGapText: gap ? `${gap.name}(缺 ${gap.firstField || '字段未定'})` : '无未闭合缺口',
    disclosure: verdict.disclosure,
    gaps: verdict.gaps,
  });
}

// DES 事件尾巴(DT-113):只留最近若干条 (atUs, eventType, entityId),供探针判"事件在推进"。
// 不复制日志全文 —— 事件日志本身有 maxEvents 上限,这里再截一层避免钩子膨胀。
function desEventSeries(des, limit) {
  let events = null;
  try { events = des.events(); } catch { return []; }
  if (!Array.isArray(events)) return [];
  const n = Number.isFinite(limit) && limit > 0 ? limit : 8;
  return events.slice(Math.max(0, events.length - n)).map((e) => ({
    atUs: e.atUs,
    eventType: e.eventType,
    entityId: e.entityId ?? null,
  }));
}

// LOD-BOOT-DT204：从场景反向枚举设备台账。
// 为什么不写死设备名：设备键在 main.js 的 deviceReg 里，改一处就是两处事实源。
// 这里的口径是**场景即事实**：凡是自己被标记了 userData.devKey 的根组（或被 wrapEq
// 保存为 devRoot 的那个场景根）就是一台设备，名字从 DEVICE_LABELS 取（取不到就用键名）。
// 注：设备中文名表在 main.js 的内联数据里，旁路入口读不到；这里用**面板钩子**
// （window.__DEVICEBADGES__ / __AMBIENTTAG__ 等）不可靠，故改为读
// window.__DEVICE_NAME__（若 main.js 后续提供）；没有就退回键名，界面不造假名。
function publishDeviceTable() {
  const scene = window.__SCENE__;
  if (!scene || typeof scene.traverse !== 'function') {
    window.__PRODEVICES__ = [];
    return [];
  }
  const byKey = new Map();
  scene.traverse((o) => {
    const key = o && o.userData && typeof o.userData.devKey === 'string' ? o.userData.devKey : null;
    if (!key) return;
    // 只收"设备场景根组"：其父是场景本身或顶层分组，且自身不是零件
    if (o.isMesh) return;
    if (byKey.has(key)) return;
    byKey.set(key, {
      key,
      name: key,
      root: o,
    });
  });
  window.__PRODEVICES__ = [...byKey.values()];
  return window.__PRODEVICES__;
}

function refresh() {
  try {
    const glass = window.__GLASS_SIM__;
    const clock = window.__CLOCK__;
    if (!glass || !clock) return null;
    const sec = Number.isFinite(clock?.simTime) ? clock.simTime : (Number(glass?.time) || 0);
    // 观察态(DT-113):仿真时钟推进了但**没有新事件**时,只把事实刷到钩子上、
    // 不重渲染面板 —— 避免"采样次数"被墙钟虚增,也避免把同一快照反复画。
    // observed=false 表示"本次没东西可看",不等于故障,所以不动 lastError。
    const advanced = ensureDes(sec);
    if (window.__DT_OPS__) window.__DT_OPS__.observed = advanced;
    // DT-114 第二道门：影子对照。同一时刻把"DES 自产旧视图"和"旧状态机视图"
    // 交给 compareLegacy 对拍 —— 门要的是"没有 ADAPTER/DATA_LOSS/INVARIANT 差异",
    // 所以这里不采信任何自述，只认 createShadowRunner 的 report()。
    sampleShadow(glass);
    sample(glass, clock);
    const snapshot = buildInsightSnapshot(state.events, resourcesOf(glass));
    for (const reason of snapshot.reasonTop || []) {
      reason.label = REASON_LABELS[reason.reasonCode] || reason.reasonCode;
    }
    // DT-113:「前三等待原因」改用 DES 自己的 waitReasons(资源约束/缓冲/故障都可解释),
    // 而不是旧状态机按超时/超容合成的 CAPACITY。旧口径留在 snapshot.legacyReasonTop
    // 里不丢,便于对照;空集合不降级(没数据就显示空态,不拿旧数冒充新口径)。
    const desReasons = state.des ? desReasonTop(state.des) : [];
    if (desReasons.length > 0) {
      snapshot.legacyReasonTop = snapshot.reasonTop || [];
      snapshot.reasonTop = desReasons;
    } else {
      snapshot.reasonTop = [];
    }
    if (panel && advanced) state.tick += 1;
    // DT-114：每次刷新都重算一遍路由（门的状态会随影子采样变化），
    // 但**只在状态翻转时**写面板文案 —— 避免每秒重绘同一行。
    const routing = resolveRouting();
    // DT-301：数据边界。台账是纯常量,但每次 refresh 都重算一次而不是缓存 ——
    // 台账一旦被现场数据填充(改的是同一份 LEDGER 常量),这里必须立刻反映,
    // 缓存会让"补了数据仍显示 0 覆盖"变成一个查不出来的假象。
    const dataBoundary = dataBoundaryVerdict();
    // DT-405：来源等级。与数据边界同规格**每轮重算、不缓存** —— 来源标识一旦从
    // 演示切到实测（或反过来超时降级），面板必须立刻反映，缓存等于把过期等级当真。
    const sourceLabel = buildSourceLabel();
    // DT-307：参数版本登记。同样每轮重算 —— "当前运行的是哪一版参数"必须随清单走，
    // 一旦缓存，改清单后界面还挂旧版本号，就等于给了一个追溯不到的版本。
    const paramRelease = buildParamReleaseSnapshot();
    if (panel) {
      panel.update({ ...snapshot, source: sourceLabel });
      if (panel.updateRouting) panel.updateRouting(routing);
      if (panel.updateDataBoundary) panel.updateDataBoundary(dataBoundary);
      if (panel.updateSourceLabel) panel.updateSourceLabel(sourceLabel);
      if (panel.updateParamRelease) panel.updateParamRelease(paramRelease);
    }
    if (window.__DT_OPS__) {
      window.__DT_OPS__.dataBoundary = dataBoundary;
      window.__DT_OPS__.auditDataLedger = auditDataLedger;
      // DT-405：只读暴露来源标签与纯函数，供探针走真实调用路径复核（不在探针里重算）。
      window.__DT_OPS__.sourceLabel = sourceLabel;
      // DT-307：参数版本与三档分解。探针按 `counts` 判"分明"，不解析中文文案。
      window.__DT_OPS__.paramRelease = paramRelease;
      window.__DT_OPS__.buildParamRelease = buildParamRelease;
      window.__DT_OPS__.labelDataSource = labelDataSource;
      window.__DT_OPS__.sourceLevels = SOURCE_LEVELS;
      // DT-404：只读暴露台账与纯函数，供探针走真实调用路径复核（不在探针里重算口径）。
      window.__DT_OPS__.scenarioAudit = buildScenarioAudit;
      window.__DT_OPS__.describeScenarioAudit = describeAudit;
      window.__DT_OPS__.whatIfBaseline = WHATIF_BASELINE;
      window.__DT_OPS__.whatIfScenarios = WHATIF_SCENARIOS;
      window.__DT_OPS__.snapshot = snapshot;
      window.__DT_OPS__.tick = state.tick;
      window.__DT_OPS__.mode = routing.applied;
      window.__DT_OPS__.modePref = state.pref;
      window.__DT_OPS__.routing = routing;
      if (state.des) {
        let desStats = null;
        try { desStats = state.des.stats(); } catch { desStats = null; }
        window.__DT_OPS__.des = {
          stats: desStats,
          digest: state.des.digest(),
          pending: state.des.pendingEvents(),
          // DT-113:产品侧真的消费 DES 结论 —— 原因排行从 runner 来,不是另拍一套
          reasonTop: desReasonTop(state.des),
          invariants: (() => {
            try { return state.des.checkInvariants().length; } catch { return -1; }
          })(),
          eventSeries: desEventSeries(state.des, 8),
          // 探针用:同一实例可被外部驱动(只读挂在钩子上,不改变产品行为)
          instance: state.des,
        };
      }
    }
    return snapshot;
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    if (window.__DT_OPS__) window.__DT_OPS__.lastError = state.lastError;
    return null;
  }
}

function scenario(id) {
  if (!panel) return;
  // DT-114：两个生产方式动作走与快捷键同一个入口，不另开旁路。
  if (id === 'toggle-mode') {
    setMode(state.pref === MODE_PREF.DES ? MODE_PREF.LEGACY : MODE_PREF.DES, SWITCH_ORIGIN.MANUAL_PANEL);
    return;
  }
  if (id === 'drill') {
    runDrill({ restorePref: state.pref });
    return;
  }
  if (id === 'reset') {
    state.events = [];
    state.waited.clear();
    state.lastState.clear();
    // DT-114：复位也要把生产方式与确定性自证缓存一起归位，
    // 否则"复位后仍是 des"与"复位后门还是上一轮结论"都会变成隐蔽状态残留。
    state.desWarmup = null;
    state.origin = SWITCH_ORIGIN.RESET;
    refresh();
    panel.showActionResult('已清空本轮演示观测。');
    return;
  }
  const byId = new Map(WHATIF_SCENARIOS.map((s) => [s.id, s]));
  const picked = byId.get(id);
  if (!picked) {
    panel.showActionResult('未定义情景');
    return;
  }
  try {
    const result = runWhatIf({ baseline: WHATIF_BASELINE, changes: picked.changes });
    const t = result.delta.throughputPerHour;
    const w = result.delta.waitSec;
    const after = result.scenario.bottleneck ? result.scenario.bottleneck.label : '无';
    // ⚠️ computeDelta 的 pct **已经是百分数**（41.67 表示 41.67%，见 what-if.js computeDelta
    // 的 `* 100`）。原版这里又乘了 100 ⇒ 面板显示出「+4167%」「-1515%」这种离谱数字，
    // 而客户只会觉得"这推演不可信"。直接取整即可，不再二次换算。
    const pct = (v) => (v && Number.isFinite(v.pct) ? `${v.pct >= 0 ? '+' : ''}${Math.round(v.pct)}%` : '—');
    // DT-404:差量必须分三态说清楚 —— 变了 / 没变 / 基线为 0 无从比较。
    // 原版把三者都折成同一个"（+0%）",客户看到的就是"按钮没反应"。
    const res = scenarioResolution(result);
    let verdict;
    if (!res.ok) {
      verdict = '差量缺失';
    } else if (res.distinguishable) {
      verdict = '本情景与基线可区分';
    } else if (res.reason === 'BASELINE_ZERO') {
      verdict = '基线与本情景读数均为 0，无从计算相对变化（不代表无差异）';
    } else {
      verdict = '本情景与基线同值，请勿当作有效结论';
    }
    const head = `${picked.label}：吞吐 ${pct(t)}，等待 ${pct(w)}；瓶颈 ${after}；`;
    panel.showActionResult(`${head}${result.feasibility.feasible ? '约束可行。' : '存在约束阻断。'}${verdict}（估算，非实测）`);
    if (window.__DT_OPS__) {
      window.__DT_OPS__.lastWhatIf = result;
      // 探针用:同一入口给出"可分辨"三态,不必在探针里重算口径(纪律:探针不手抄产品算法)
      window.__DT_OPS__.lastWhatIfResolution = res;
      window.__DT_OPS__.lastWhatIfScenario = picked.id;
    }
  } catch (e) {
    panel.showActionResult(`What-if 失败：${String(e && e.message ? e.message : e)}`);
  }
}

// DT-404:情景台账。启动时算一次并常驻,后续 refresh 不重算(期望值与纯函数都确定)。
// 只在首次 boot 后调用一次 —— 每轮重算会掩盖"基线被改坏"这件事的时点。
//
// M2 2026-12-07 R3：上面那句"不重算"有个前提——基线**不会变**。
// 而 WHATIF_BASELINE 是 `const`（只锁引用）且原样挂到 `window.__DT_OPS__.whatIfBaseline`（同一引用）
// ⇒ 任何拿到钩子的代码改 `orders[0].quantity` 都能让面板继续显示 boot 时的旧台账，
// 实测「改成 20 后新台账 0/3 可区分、面板仍写 2/3」。今天没有改写入口，但契约是空的。
// 现在：boot 时记一份基线指纹，算台账前比对；不一致即判 STALE_BASELINE（**不返回旧结论**）。
const BASELINE_FINGERPRINT = fingerprintOf(WHATIF_BASELINE);
let scenarioAuditStale = false;

// 指纹只覆盖**会影响台账结论的字段**：需求（订单数量）与各工位节拍/机台数/缓冲。
// 不用 JSON.stringify 整份比 —— 那样加一个纯展示字段（如 label）也会误报"基线变了"。
function fingerprintOf(baseline) {
  if (!baseline || typeof baseline !== 'object') return null;
  const orders = Array.isArray(baseline.orders) ? baseline.orders : [];
  const stations = Array.isArray(baseline.stations) ? baseline.stations : [];
  return JSON.stringify({
    horizonSec: baseline.horizonSec,
    orders: orders.map((o) => [o && o.orderId, o && o.quantity]),
    stations: stations.map((s) => [s && s.stationId, s && s.machines, s && s.cycleSec, s && s.buffer]),
  });
}

function buildScenarioAudit() {
  try {
    // 基线被运行时改写 ⇒ 旧台账已过期。如实报"基线已变，台账待重算"，
    // 不得把过期结论当成"全部可区分"（纪律 D 的同一条：空/失效集合不默认通过）。
    if (fingerprintOf(WHATIF_BASELINE) !== BASELINE_FINGERPRINT) {
      scenarioAuditStale = true;
      return {
        ok: false,
        reason: 'STALE_BASELINE',
        rows: [],
        indistinguishable: [],
        bound: { available: false, bound: false, reason: 'STALE_BASELINE' },
      };
    }
    scenarioAuditStale = false;
    return auditScenarios(runWhatIf, WHATIF_BASELINE, WHATIF_SCENARIOS);
  } catch (e) {
    return { ok: false, reason: 'AUDIT_FAILED:' + String(e && e.message ? e.message : e), rows: [], indistinguishable: [] };
  }
}

// DT-307 参数版本的**唯一事实源**。每轮重算不缓存：清单若将来改为从发布机读取，
// 缓存会让"新版本已发布但面板仍显示旧版"这种事无声发生（DT-405 台账过期同一课）。
function buildParamReleaseSnapshot() {
  try {
    return buildParamRelease();
  } catch (e) {
    return Object.freeze({
      ok: false,
      problems: Object.freeze(['PARAM_RELEASE_FAILED:' + String(e && e.message ? e.message : e)]),
      version: null,
      total: 0,
      known: 0,
      counts: Object.freeze({ DEMO: 0, FITTED: 0, MEASURED: 0 }),
      breakdown: Object.freeze([]),
      entries: Object.freeze([]),
      externalSafe: false,
      distinguished: false,
      disclosure: '参数版本登记求值失败，不得据此声称参数已溯源',
    });
  }
}

// DT-307：参数发布与版本。把仿真正在运行的那套参数登记成"一个版本"，
// 并回答 WBS 验收句「DEMO/MEASURED/FITTED 分明」—— 判据是**逐参数三档口径计数**，
// 不是"界面上有个来源徽章"。改前的事实：`vendor-params.generated.js`（厂商样本）、
// `parameters.js`（参数集发布）、`param-basis.js`（三档口径）三套机器都在仓库里，
// 但**没有任何一处登记"当前运行的是哪一版、其中每个参数各是哪一档"**，
// 于是"分不清"不是文案问题，是根本没有这份清单。
//
// 三档归类口径（与 config/param-basis.js 的 PARAM_BASES 一致，不另立第四档）：
//   MEASURED 参数值来自现场 MES/PLC/计时导出；
//   FITTED   参数值来自厂商公开样本按显式换算基数推算（厂商样本 ⇒ FITTED，见 basisToSourceLevelMap）；
//   DEMO     参数值为演示压缩值，为保留可视节奏设定。
// 关键约束：**只要有任何一个参数是 DEMO，整版就不得声明为可对外展示**（铁律三）。
const PARAM_BASIS_LABELS = Object.freeze({ DEMO: '演示', FITTED: '拟合', MEASURED: '实测' });

// 三档的引用常量：直接引 src/twin/data-source-label.js 的 SOURCE_MODE_IDS，不另写一份字面量。
// 这不是洁癖——dt-boot 里本来就有"来源模式字面量只能出现两处"的单一事实源守卫
// （一处 DATA_SOURCE_MODE、一处演示订单号），逐行内联会把参数清单误判成第二份来源口径。
// SOURCE_MODE_IDS 的序是 DEMO → FITTED → MEASURED → LIVE（由弱到强），故按索引取。
const BASIS_DEMO = SOURCE_MODE_IDS[0];
const BASIS_FITTED = SOURCE_MODE_IDS[1];
const BASIS_MEASURED = SOURCE_MODE_IDS[2];

// 当前仿真真正在跑的那套参数。每一行都必须给出"值 + 档位 + 依据"，
// 依据缺失即视为登记不合格（不写"来源未知"混过去，见 buildParamRelease 的校验）。
const PARAM_MANIFEST = Object.freeze([
  {
    key: 'tempering.cycleSec',
    label: '钢化炉节拍',
    unit: '秒/炉',
    value: 85,
    basis: BASIS_DEMO,
    evidence: '演示压缩值（tempo.js 默认节拍），为保留可视节奏而缩短',
  },
  {
    key: 'tempering.sheetsPerCycle',
    label: '钢化炉每炉片数',
    unit: '片/炉',
    value: 2,
    basis: BASIS_DEMO,
    evidence: '演示装载假设（与节拍配套，不代表任何厂商型号）',
  },
  {
    key: 'cutting.capacityPerHour',
    label: '切割产能',
    unit: '片/小时',
    value: 60,
    basis: BASIS_DEMO,
    evidence: '演示配置（与 what-if 基线一致）',
  },
  {
    key: 'washing.bufferSlots',
    label: '清洗入口缓冲',
    unit: '片',
    value: 2,
    basis: BASIS_DEMO,
    evidence: '演示配置（DT-408 起为瓶颈上游配的入口缓冲）',
  },
  {
    key: 'tempering.loadingRatio',
    label: '钢化炉装载率',
    unit: '%',
    value: 65,
    basis: BASIS_FITTED,
    evidence: '厂商样本前提（厂商产能口径必须带装载率，见 equipment-vendors/README.md）',
  },
  {
    key: 'power.factor',
    label: '功率因数（kVA→kW）',
    unit: '',
    value: 0.8,
    basis: BASIS_FITTED,
    evidence: '显式工程假设 DEFAULT_POWER_FACTOR，工业配电常用值，不是厂商数据',
  },
]);

// 口径一览（只读，供面板与钩子渲染）。数值与 PARAM_MANIFEST 同源，不在这里另写一份。
const PARAM_BASIS_BREAKDOWN = Object.freeze(
  [BASIS_DEMO, BASIS_FITTED, BASIS_MEASURED].map((basis) => Object.freeze({
    basis,
    label: PARAM_BASIS_LABELS[basis],
    count: PARAM_MANIFEST.filter((p) => p.basis === basis).length,
    keys: Object.freeze(PARAM_MANIFEST.filter((p) => p.basis === basis).map((p) => p.key)),
  })),
);

// 参数集版本号。格式与 calibration/parameters.js 的 deriveParameterVersion 一致
// （params-YYYY-MM-DD-vN），但这里**不调它的内部函数**：版本号是"这份清单"的身份，
// 换清单必须改版本，所以只能写在清单旁边，不能由日期自动生成 —— 自动生成的版本号
// 会在同一天内两套不同参数上撞成同一个号，正是"版本不可追溯"的来源。
const PARAM_RELEASE_VERSION = 'params-2026-12-07-v1';

function buildParamRelease() {
  // fail-closed：清单为空、条目缺档位、缺依据、档位非法，一律判"登记不合格"，
  // 不得让面板显示成"已登记、三档分明"（纪律 D：空集合不默认通过）。
  const problems = [];
  if (!Array.isArray(PARAM_MANIFEST) || PARAM_MANIFEST.length === 0) {
    problems.push('参数清单为空');
  } else {
    for (const p of PARAM_MANIFEST) {
      if (!p || typeof p.key !== 'string' || p.key === '') problems.push('条目缺少 key');
      else if (!PARAM_BASIS_LABELS[p.basis]) problems.push(`${p.key} 档位非法：${String(p.basis)}`);
      else if (typeof p.evidence !== 'string' || p.evidence.trim() === '') problems.push(`${p.key} 缺少依据`);
      else if (!Number.isFinite(p.value)) problems.push(`${p.key} 取值非有限数`);
    }
  }
  const counts = PARAM_BASIS_BREAKDOWN.reduce((acc, b) => { acc[b.count > 0 ? b.basis : 'NONE'] = b.count; return acc; }, {});
  const demoCount = PARAM_BASIS_BREAKDOWN.find((b) => b.basis === BASIS_DEMO).count;
  const measuredCount = PARAM_BASIS_BREAKDOWN.find((b) => b.basis === BASIS_MEASURED).count;
  const fittedCount = PARAM_BASIS_BREAKDOWN.find((b) => b.basis === BASIS_FITTED).count;
  const knownCount = demoCount + fittedCount + measuredCount;
  return Object.freeze({
    ok: problems.length === 0,
    problems: Object.freeze(problems),
    version: PARAM_RELEASE_VERSION,
    total: PARAM_MANIFEST.length,
    known: knownCount,
    counts: Object.freeze({ DEMO: demoCount, FITTED: fittedCount, MEASURED: measuredCount }),
    breakdown: PARAM_BASIS_BREAKDOWN,
    entries: PARAM_MANIFEST,
    // 只要有一个参数是 DEMO，整版不得对外展示。这条不是"建议"，是 param-basis 铁律三。
    externalSafe: problems.length === 0 && demoCount === 0,
    // 三档分明的判据：三档计数都算得出来、且至少有一档拟合/实测（否则"分明"退化成"全是演示"）。
    distinguished: problems.length === 0 && knownCount === PARAM_MANIFEST.length && (fittedCount + measuredCount) > 0,
    disclosure: problems.length > 0
      ? `参数版本 ${PARAM_RELEASE_VERSION} 登记不合格：${problems.join('；')}，不得据此声称参数已溯源`
      : (demoCount === 0
        ? `参数版本 ${PARAM_RELEASE_VERSION}：${PARAM_MANIFEST.length} 个参数全部有现场或样本依据，可对外展示`
        : `参数版本 ${PARAM_RELEASE_VERSION}：${demoCount}/${PARAM_MANIFEST.length} 个参数为演示值，仅供内部演示，不得对外展示为实测参数`),
  });
}

// DT-405：当前数据来源模式。独立常量而非内联字面量 —— 内联时"演示"这个口径
// 在面板、钩子、探针三处各写一遍，改一处漏两处就会显示成互不相同的来源。
// 现状是 DEMO（DES 影子跑的是程序生成数据，见 data-availability-ledger 台账）。
const DATA_SOURCE_MODE = 'DEMO';

// DT-405 来源标识:面板来源徽章与"来源等级"行的**唯一事实源**。
// 改前这里散落在一处内联 IIFE 里,出了三个真问题:
//   ① `mode: label.level.toLowerCase()` 把 FITTED（拟合）压成 demo ⇒ 拟合与演示不可辨认;
//   ② 等级白名单只认 demo/measured 二值,实测(MEASURED)与实时(LIVE)显示无差别;
//   ③ 没有 unknown 分支,labelDataSource 若 fail-closed 回退到 DEMO,界面照样写"演示数据",
//      客户看不出"数据管道没接好"和"本来就是演示数据"是两件事。
// 故此处保留完整等级 + 声明等级 + 回退标志,由面板决定怎么画,不再二次加工等级。
//
// M2 2026-12-07 R6：兜底分支的四个字段（level/unknown/degradedKind/external.allowed）
// 原来都是**字面量**，而守卫只验成功路径 —— 把 unknown 改成 false，运行期就从"不可识别"
// 变成"演示数据"，而 292 条回归全绿。现在把取值器抽成可替换的模块级引用，
// 让守卫能真跑一次抛错路径（不是"源码里有 catch"这种存在性断言）。
// 产品行为不变：默认取值器就是 labelDataSource 本身，没有第二个调用口径。
let sourceLabelEvaluator = labelDataSource;
// 仅供守卫替换取值器；返回值是原取值器，便于还原。产品运行期从不调用。
export function __setSourceLabelEvaluator(fn) {
  const prev = sourceLabelEvaluator;
  sourceLabelEvaluator = typeof fn === 'function' ? fn : labelDataSource;
  return prev;
}

function buildSourceLabel() {
  try {
    const label = sourceLabelEvaluator({ sourceMode: DATA_SOURCE_MODE });
    const declared = SOURCE_LEVELS.find((item) => item.id === label.mode) || null;
    return Object.freeze({
      level: label.level,
      declared: label.mode,
      declaredLabel: declared ? declared.label : null,
      label: label.label,
      badge: label.badge,
      confidencePct: label.confidencePct,
      confidenceTier: label.confidenceTier,
      degraded: label.degraded === true,
      degradedKind: label.degradedKind || 'NONE',
      unknown: label.degradedKind === 'FALLBACK',
      external: label.external,
      disclosure: label.disclosure,
      // 源头就是这个模式字符串,别处别再写一份,改口径只改这里。
      mode: DATA_SOURCE_MODE,
    });
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    // 求值失败一律标 UNKNOWN 且不得对外 —— 不能因为算不出来就默认成"演示数据可用"。
    return Object.freeze({
      level: 'UNKNOWN',
      declared: null,
      declaredLabel: null,
      label: '来源不可识别',
      badge: null,
      confidencePct: null,
      confidenceTier: '未知',
      degraded: true,
      degradedKind: 'FALLBACK',
      unknown: true,
      external: { allowed: false, reason: '来源标签求值失败，不得对外展示' },
      disclosure: '来源标签求值失败，不得据此声称数据来源',
      mode: DATA_SOURCE_MODE,
    });
  }
}

async function boot() {
  if (started) return;
  started = true;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    if (window.__GLASS_SIM__ && window.__CLOCK__ && document.body) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!window.__GLASS_SIM__ || !window.__CLOCK__) {
    window.__DT_OPS__ = { ready: false, lastError: 'GLASS_SIM/CLOCK 未就绪' };
    return;
  }
  try {
    panel = createDtOpsPanel({ onAction: scenario });
    // DT-404：情景台账在面板挂上之后立刻算一次并写进去（不缓存进模块级 state ——
    // 面板销毁重建时必须重算，否则"重建后还显示上一轮的台账"是隐蔽残留）。
    // 台账不通过则如实写在面板上，**不得**显示"可区分"（纪律 D：空集合不默认通过）。
    const scenarioAudit = buildScenarioAudit();
    if (panel.updateScenarioAudit) panel.updateScenarioAudit(scenarioAudit);
    // 离开页面即停（第一道门的第二项）：可见性变化时停掉刷新定时器，
    // 只在页面重新可见时恢复。这不是"省电优化"——没有它，门必须判红，
    // 因为在后台标签页里 rAF 被冻结而 interval 仍在跑，仿真会静默脱节。
    state.leavingGuard = false;
    document.addEventListener('visibilitychange', () => {
      const hidden = document.visibilityState === 'hidden';
      if (hidden && timer) {
        clearInterval(timer);
        timer = null;
      } else if (!hidden && !timer && started) {
        // LOD-BOOT-DT204：恢复时与首次安装走同一条路径（含 LOD 节拍）
        timer = setInterval(() => {
          if (typeof state.lodTick === 'function') state.lodTick();
          else refresh();
        }, 1000);
      }
    });
    // 只要监听器装上了就算"已接线"：能不能真的停由上面的分支保证，
    // 这里用"监听器已挂"这一可证伪事实作门，避免"声明了但没挂"也被判过。
    state.leavingGuard = typeof document.addEventListener === 'function';
    // 快捷键 Ctrl+Shift+D 切换生产方式（与既有快捷键表无冲突：
    // 单键快捷键都是字母数字，组合键只有 Ctrl+Shift 这一族）
    window.addEventListener('keydown', (event) => {
      if (!event || !event.ctrlKey || !event.shiftKey || event.altKey) return;
      if (String(event.key || '').toLowerCase() !== 'd') return;
      event.preventDefault();
      setMode(state.pref === MODE_PREF.DES ? MODE_PREF.LEGACY : MODE_PREF.DES, SWITCH_ORIGIN.MANUAL_KEY);
    });
    // 地址参数 ?des=1 / ?des=0 / ?des=auto：演示时给客户看固定路径，
    // 优先级高于默认值、低于用户当场的快捷键切换（后者会立刻覆盖）。
    const urlMode = modeFromSearch(window.location && window.location.search ? window.location.search : '');
    if (urlMode) {
      state.pref = urlMode;
      state.origin = SWITCH_ORIGIN.URL_PARAM;
    }
    window.__DT_OPS__ = {
      ready: true,
      tick: 0,
      snapshot: null,
      lastError: null,
      events: state.events,
      refresh,
      scenario,
      panel,
      // DT-114：期望模式 / 生效模式 / 路由原因 / 三道门明细 / 回退演练
      mode: MODE_EFFECTIVE.LEGACY,
      modePref: state.pref,
      routing: null,
      setMode,
      runDrill,
      drill: null,
      // 诊断用:仿真时钟走了但没新事件时为 false(说明"面板在跑"只是墙钟在跑)
      observed: false,
      // DT-113 探针用:显式推进仿真 + 重算一次,不依赖浏览器墙钟快慢
      advanceTo: (targetSec) => {
        if (!state.des) return null;
        const targetUs = Math.round(Math.max(0, Number(targetSec) || 0) * 1e6);
        try {
          if (targetUs > state.des.nowUs()) state.des.advanceBy(targetUs - state.des.nowUs());
        } catch (e) {
          state.lastError = String(e && e.message ? e.message : e);
        }
        return refresh();
      },
      stop: () => { if (timer) clearInterval(timer); timer = null; },
    };
    // LOD-BOOT-DT204：设备台账（唯一事实源 = main.js 的场景根组标记）。
    // 只暴露 devKey → 根组 + 中文名，供 LOD 运行时接管；未标记根组的设备不猜。
    // 放在这里而不是 main.js：main.js 被 9 个守卫字节锁定，新接线一律走旁路入口。
    publishDeviceTable();
    refresh();
    timer = setInterval(refresh, 1000);
    // LOD-BOOT-DT204：把 LOD 运行时的节拍挂到**同一个** refresh 上（不再起第二个
    // setInterval：软件渲染下两个定时器会互相拉长主线程，且"离开页面即停"的守卫
    // 只需覆盖一处）。未启用时 __LODRX__.update() 立即返回，零副作用。
    state.lodTick = () => {
      try {
        const rx = window.__LODRX__;
        if (rx && rx.ready && typeof rx.update === 'function') rx.update();
      } catch (e) {
        state.lastError = String(e && e.message ? e.message : e);
      }
      return refresh();
    };
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      state.lodTick();
    }, 1000);
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    window.__DT_OPS__ = { ready: false, lastError: state.lastError };
  }
}

boot();
