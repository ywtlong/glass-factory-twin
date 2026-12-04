// IMP-12 厂商参数漂移监测 · 运行时旁路入口（不修改 main.js）
// ---------------------------------------------------------------------------
// 存在理由：src/calibration/vendor-drift.js 此前在产品侧被引用 0 次 —— 模块、守卫都有，
//   但运行时一行都不走，属于"封闭孤岛"。本文件把它接到一个用户真的能看见的面上。
//
// 本文件刻意做得很薄：
//   · 判定/文案全部在 src/calibration/drift-report.js（纯逻辑，node 守卫逐字断言）；
//   · 本文件只负责：等 body 就绪 → 读厂商快照与实测数据集 → 建报告 → 挂面板 → 暴露钩子；
//   · 任何异常都吞进 window.__DRIFT__.lastError，绝不阻断主场景。
//
// 关于"当前没有实测数据"这件事：
//   MEASURED_DATASET 为空是事实，不是缺陷。所以产品面必须显示
//   「现场实测数据尚未采集，漂移监测不可用」，而不是因为没有超限样本就显示正常。
//   本入口**不提供任何预置样本**，只有 __DRIFT__.importSamples() 这个手工入口 ——
//   导入的样本会被立刻送进 driftOf/verdict 真实计算（不是存起来看看），
//   但会一直标注"用户手工导入（未入档）"，防止被当成实测结论引用。
import { MEASURED_DATASET } from './config/param-basis.js';
import { VENDOR_PARAMS } from './config/vendor-params.generated.js';
import { DRIFT_VERDICT_STATUS, verdict } from './calibration/vendor-drift.js';
import {
  DRIFT_SAMPLE_ORIGIN,
  buildDriftReport,
  emptySampleTemplate,
  normalizeSamples,
  panelSummaryOf,
} from './calibration/drift-report.js';
import { createDriftPanel } from './ui/drift-panel.js';

const REFRESH_MS = 3000;

const state = {
  started: false,
  panel: null,
  timer: null,
  report: null,
  manualSamples: [],
  sampleOrigin: DRIFT_SAMPLE_ORIGIN.NONE,
  tick: 0,
  lastError: null,
};

function currentSamples() {
  if (state.manualSamples.length > 0) {
    return { samples: state.manualSamples, origin: DRIFT_SAMPLE_ORIGIN.MANUAL_IMPORT };
  }
  const official = Array.isArray(MEASURED_DATASET) ? MEASURED_DATASET : [];
  return {
    samples: official,
    origin: official.length > 0 ? DRIFT_SAMPLE_ORIGIN.OFFICIAL_DATASET : DRIFT_SAMPLE_ORIGIN.NONE,
  };
}

function rebuild() {
  const { samples, origin } = currentSamples();
  state.sampleOrigin = origin;
  state.report = buildDriftReport({
    vendorParams: VENDOR_PARAMS,
    measuredSamples: samples,
    sampleOrigin: origin,
  });
  state.tick += 1;
  if (state.panel) state.panel.update(state.report);
  if (window.__DRIFT__) {
    window.__DRIFT__.report = state.report;
    window.__DRIFT__.summary = panelSummaryOf(state.report);
    window.__DRIFT__.tick = state.tick;
    window.__DRIFT__.sampleOrigin = origin;
  }
  return state.report;
}

// 手工导入实测样本：接受 {equipmentId, field, value, ...} 数组。
// 返回值如实给出"收了几条、拒了几条、拒的原因"，不做静默丢弃。
function importSamples(samples) {
  const { accepted, rejected } = normalizeSamples(samples);
  if (accepted.length > 0) {
    state.manualSamples = accepted.slice();
  }
  const report = rebuild();
  const summary = panelSummaryOf(report);
  if (window.__DRIFT__) {
    window.__DRIFT__.lastImport = {
      accepted: accepted.length,
      rejected: rejected.length,
      rejectedDetail: rejected,
      dataState: summary.dataState,
      verdict: summary.verdict,
    };
  }
  return { ...summary, accepted: accepted.length, rejected: rejected.length, rejectedDetail: rejected };
}

function clearSamples() {
  state.manualSamples = [];
  const report = rebuild();
  return panelSummaryOf(report);
}

function templateText() {
  const rows = emptySampleTemplate(VENDOR_PARAMS, 2);
  return `// 填入实测值后调用：window.__DRIFT__.importSamples([...])\n${JSON.stringify(rows, null, 2)}`;
}

async function boot() {
  if (state.started) return;
  state.started = true;
  const t0 = Date.now();
  // 只等 body（不需要 3D 场景就绪）：漂移面板是纯 DOM，早挂上比晚挂上好。
  while (Date.now() - t0 < 60000) {
    if (document.body) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!document.body) {
    window.__DRIFT__ = { ready: false, lastError: 'document.body 未就绪' };
    return;
  }
  try {
    state.panel = createDriftPanel({ onShowTemplate: templateText });
    window.__DRIFT__ = {
      ready: true,
      tick: 0,
      report: null,
      summary: null,
      sampleOrigin: DRIFT_SAMPLE_ORIGIN.NONE,
      lastError: null,
      lastImport: null,
      refresh: rebuild,
      importSamples,
      clearSamples,
      template: templateText,
      // 直接把纯判定函数暴露出来，便于真机探针绕过面板自行取证（同一实现，不另写一套）。
      verdictOf: (drifts) => verdict(drifts),
      verdictStatus: DRIFT_VERDICT_STATUS,
      panel: state.panel,
      stop: () => { if (state.timer) clearInterval(state.timer); state.timer = null; },
    };
    rebuild();
    // 定时重读数据集：将来 MEASURED_DATASET 采集到位，无需改代码即可生效。
    state.timer = setInterval(() => {
      try { rebuild(); } catch (e) { state.lastError = String(e && e.message ? e.message : e); }
    }, REFRESH_MS);
  } catch (e) {
    state.lastError = String(e && e.message ? e.message : e);
    window.__DRIFT__ = { ready: false, lastError: state.lastError };
  }
}

boot();
