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
import { runWhatIf } from './twin/what-if.js';
import { labelDataSource } from './twin/data-source-label.js';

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

const WHATIF_BASELINE = {
  horizonSec: 3600,
  stations: [
    { stationId: 'CUTTING', label: '切割', machines: 1, cycleSec: 60 },
    { stationId: 'EDGING', label: '磨边', machines: 1, cycleSec: 60 },
    { stationId: 'WASHING', label: '清洗', machines: 1, cycleSec: 45 },
    { stationId: 'TEMPERING', label: '钢化', machines: 1, cycleSec: 85 },
    { stationId: 'INSULATING', label: '中空', machines: 8, cycleSec: 24 },
    { stationId: 'LAMINATING', label: '夹胶', machines: 1, cycleSec: 14 },
  ],
  orders: [{ orderId: 'DEMO', quantity: 20 }],
};

// 等待原因中文标签。键 = DES_REASONS 的原因码(DT-113 后面板直接显示 DES 口径),
// 保留旧状态机的 CAPACITY 以兼容 legacyReasonTop。界面文本全中文,英文码不外露。
const REASON_LABELS = {
  CAPACITY: '下游满/能力不足',
  MATERIAL: '缺料',
  BUFFER_FULL: '入口缓冲满',
  OUTPUT_BLOCKED: '出口阻塞',
  BUSY: '设备占用',
  SETUP: '换型',
  DOWN: '设备故障',
  CALENDAR: '非班制时间',
  KIT_WAIT: '等配片齐套',
  REWORK: '返工回炉',
  SCRAP: '报废',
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
};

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
    if (panel) {
      panel.update({
        ...snapshot,
        source: (() => {
          const label = labelDataSource({ sourceMode: 'DEMO' });
          return { mode: label.level.toLowerCase(), label: `${label.label} / DES 影子`, disclosure: label.disclosure };
        })(),
      });
    }
    if (window.__DT_OPS__) {
      window.__DT_OPS__.snapshot = snapshot;
      window.__DT_OPS__.tick = state.tick;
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
  if (id === 'reset') {
    state.events = [];
    state.waited.clear();
    state.lastState.clear();
    refresh();
    panel.showActionResult('已清空本轮演示观测。');
    return;
  }
  const changes = {
    'add-furnace': [{ op: 'addDevice', stationId: 'TEMPERING', count: 1 }],
    'changeover-fast': [{ op: 'scaleCycleTime', stationId: 'CUTTING', factor: 0.8 }],
    'buffer-plus': [{ op: 'setBuffer', stationId: 'WASHING', buffer: 6 }],
  };
  if (!changes[id]) {
    panel.showActionResult('未定义情景');
    return;
  }
  try {
    const result = runWhatIf({ baseline: WHATIF_BASELINE, changes: changes[id] });
    const t = result.delta.throughputPerHour;
    const w = result.delta.waitSec;
    const after = result.scenario.bottleneck ? result.scenario.bottleneck.label : '无';
    const pct = (v) => (v && Number.isFinite(v.pct) ? `${v.pct >= 0 ? '+' : ''}${Math.round(v.pct * 100)}%` : '—');
    panel.showActionResult(`What-if 估算（非实测）：吞吐 ${pct(t)}，等待 ${pct(w)}；瓶颈 ${after}；${result.feasibility.feasible ? '可行' : '存在阻断'}。`);
    if (window.__DT_OPS__) window.__DT_OPS__.lastWhatIf = result;
  } catch (e) {
    panel.showActionResult(`What-if 失败：${String(e && e.message ? e.message : e)}`);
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
    window.__DT_OPS__ = {
      ready: true,
      tick: 0,
      snapshot: null,
      lastError: null,
      events: state.events,
      refresh,
      scenario,
      panel,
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
    refresh();
    timer = setInterval(refresh, 1000);
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    window.__DT_OPS__ = { ready: false, lastError: state.lastError };
  }
}

boot();
