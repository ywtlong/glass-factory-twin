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

const REASON_LABELS = {
  CAPACITY: '下游满/能力不足',
  MATERIAL: '缺料',
  BUSY: '设备占用',
  SETUP: '换型',
  DOWN: '设备故障',
};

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
  desNextOrderSec: 0,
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

function ensureDes(sec) {
  if (!state.des) {
    state.des = createDesRunner({
      seed: 20261204,
      modelOptions: { durationScale: 0.01, rawStock: 400 },
    });
    state.desLastSec = sec;
  }
  if (state.desLastSec === null) state.desLastSec = sec;
  const deltaSec = Math.max(0, Math.min(10, sec - state.desLastSec));
  if (deltaSec > 0) {
    try { state.des.advanceBy(Math.round(deltaSec * 1e6)); } catch { /* 影子仿真失败不影响面板 */ }
    state.desLastSec = sec;
  }
  if (sec >= state.desNextOrderSec) {
    state.desOrderSeq += 1;
    try { state.des.startOrder(`PO-DES-${state.desOrderSeq}`, 2, { thickness: 5, orderType: '钢化', glassName: '白玻' }); } catch { /* 缺料时下一轮再试 */ }
    state.desNextOrderSec = sec + 5;
  }
}

function refresh() {
  try {
    const glass = window.__GLASS_SIM__;
    const clock = window.__CLOCK__;
    if (!glass || !clock) return null;
    state.tick += 1;
    const sec = Number.isFinite(clock?.simTime) ? clock.simTime : (Number(glass?.time) || 0);
    ensureDes(sec);
    sample(glass, clock);
    const snapshot = buildInsightSnapshot(state.events, resourcesOf(glass));
    for (const reason of snapshot.reasonTop || []) {
      reason.label = REASON_LABELS[reason.reasonCode] || reason.reasonCode;
    }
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
        window.__DT_OPS__.des = { stats: state.des.stats(), digest: state.des.digest(), pending: state.des.pendingEvents() };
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
