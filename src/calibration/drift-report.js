// IMP-12 漂移监测的「产品视图模型」：把 vendor-drift 的纯判定结果 + 口径披露，
// 组织成可直接渲染、可直接被 node 断言的一份报告。
// ---------------------------------------------------------------------------
// 为什么要把这一层单独拎出来（而不是写在 drift-boot.js 里）：
//   本项目反复出现的缺陷是「模块写好了、产品运行时一行都不走」。若要守住"接线真的通了"，
//   就必须让**面板看到的那段文字**可以在 node 里被断言 —— 于是：
//     · 本文件只做"状态 → 报告 → HTML 字符串"，零 DOM、零 THREE、零时钟、零随机数；
//     · drift-boot.js 只负责把它塞进页面（appendChild）与导出 window.__DRIFT__ 钩子。
//   HTML 由本文件产出字符串，守卫可以直接对新旧两种数据状态断言文案差异，
//   而不是"读源码里有没有出现某个词"（那种写法对硬编码恒真毫无分辨力）。
//
// 当前真实状态（2026-12-04）：MEASURED_DATASET 为空。所以本模块最常走的路径是
//   dataState='NO_MEASURED' —— 结论必须是「现场实测数据尚未采集，漂移监测不可用」，
//   绝不允许因为"没有超限样本"就显示正常/健康。空集不是好数据，空集是没数据。

import {
  DRIFT_SEVERITY,
  DRIFT_VERDICT_CODES,
  DRIFT_VERDICT_STATUS,
  VENDOR_DRIFT_SCHEMA_VERSION,
  aggregateDrift,
  createBaseline,
  driftOf,
  verdict,
} from './vendor-drift.js';
import {
  MEASURED_DATASET,
  MEASURED_DATASET_STATUS,
  resolveBasis,
} from '../config/param-basis.js';

export const DRIFT_REPORT_SCHEMA_VERSION = '1.0';

// 报告数据状态。与 vendor-drift 的 baseline.dataState 对齐，另加两种"建不起来"的态。
export const DRIFT_DATA_STATE = Object.freeze({
  NO_MEASURED: 'NO_MEASURED', // 有厂商基线，但一条实测样本都没有
  READY: 'READY', // 有实测样本且基线可比
  NO_FIELDS: 'NO_FIELDS', // 厂商快照里没有可漂移数值字段
  BASELINE_FAILED: 'BASELINE_FAILED', // 厂商快照本身缺失/非法，基线建不起来
});

// 样本来源。产品当前只可能有两种：空数据集，或用户手工导入（未入档）。
export const DRIFT_SAMPLE_ORIGIN = Object.freeze({
  NONE: 'NONE',
  OFFICIAL_DATASET: 'OFFICIAL_DATASET',
  MANUAL_IMPORT: 'MANUAL_IMPORT',
});

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// HTML 转义：报告里会出现厂商设备号等外部数据，直接拼进 innerHTML 前必须转义。
export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 样本校验：不合格的样本必须被**显式拒绝并说明原因**，不许静默丢弃
// （静默丢弃会让"导入 10 条、实际比了 3 条"变成看不见的假象）。
export function normalizeSamples(samples) {
  const accepted = [];
  const rejected = [];
  if (samples === undefined || samples === null) return { accepted, rejected };
  if (!Array.isArray(samples)) {
    return { accepted, rejected: [{ index: -1, sample: null, reason: '样本集合必须是数组' }] };
  }
  samples.forEach((sample, index) => {
    if (!sample || typeof sample !== 'object' || Array.isArray(sample)) {
      rejected.push({ index, sample: null, reason: '样本不是对象' });
      return;
    }
    if (typeof sample.equipmentId !== 'string' || sample.equipmentId === '') {
      rejected.push({ index, sample, reason: '缺少 equipmentId' });
      return;
    }
    if (typeof sample.field !== 'string' || sample.field === '') {
      rejected.push({ index, sample, reason: '缺少 field' });
      return;
    }
    if (!isNum(sample.value)) {
      rejected.push({ index, sample, reason: `实测值 ${JSON.stringify(sample.value ?? null)} 不是有限数` });
      return;
    }
    accepted.push(sample);
  });
  return { accepted, rejected };
}

// 主入口：厂商快照 + 实测样本 → 报告。
// 任何异常都必须变成数据状态（BASELINE_FAILED），不许把异常吞成"看起来还好"的空报告。
export function buildDriftReport({
  vendorParams,
  measuredSamples,
  bandOverrides,
  sampleOrigin = DRIFT_SAMPLE_ORIGIN.NONE,
} = {}) {
  const { accepted, rejected } = normalizeSamples(measuredSamples);

  let baseline = null;
  let baselineError = null;
  try {
    baseline = createBaseline({ vendorParams, measuredSamples: accepted, bandOverrides });
  } catch (error) {
    baselineError = {
      code: (error && error.code) || 'DRIFT_BASELINE_INVALID',
      message: String(error && error.message ? error.message : error),
    };
  }

  const drifts = [];
  if (baseline && Array.isArray(baseline.entries) && baseline.entries.length > 0) {
    for (const sample of accepted) drifts.push(driftOf(baseline, sample));
  }

  const aggregate = aggregateDrift(drifts);
  // 基线建不起来时 verdict 仍然要走真实实现（空集合），保证"结论只有一个来源"。
  const decision = baseline ? verdict(drifts) : verdict([]);

  // 口径披露：这里真的调用 param-basis 的 resolveBasis，让"请求实测但没数据"
  // 这件事由统一事实源给出降级结论与中文文案，而不是本模块自己另说一套。
  // 注意：可用的判定只看**官方数据集**，用户手工导入的样本不计入"实测已采集"。
  const officialCount = Array.isArray(MEASURED_DATASET) ? MEASURED_DATASET.length : 0;
  const basis = resolveBasis('MEASURED', {
    measured: officialCount > 0
      ? { collected: true, sampleCount: officialCount }
      : MEASURED_DATASET_STATUS,
  });

  let dataState;
  if (!baseline) dataState = DRIFT_DATA_STATE.BASELINE_FAILED;
  else if (!Array.isArray(baseline.entries) || baseline.entries.length === 0) dataState = DRIFT_DATA_STATE.NO_FIELDS;
  else dataState = accepted.length > 0 ? DRIFT_DATA_STATE.READY : DRIFT_DATA_STATE.NO_MEASURED;

  const warnings = [];
  if (baselineError) warnings.push(`厂商基线建立失败：${baselineError.message}`);
  if (baseline && Array.isArray(baseline.warnings)) warnings.push(...baseline.warnings);
  if (rejected.length > 0) warnings.push(`${rejected.length} 条样本被拒绝（格式非法），未参与比对`);

  return {
    schemaVersion: DRIFT_REPORT_SCHEMA_VERSION,
    vendorDriftSchemaVersion: VENDOR_DRIFT_SCHEMA_VERSION,
    dataState,
    // 结论永远是"pass=false"除了一种情况：有实测、全部在带内。空集永远不是那一种。
    usableForVerdict: dataState === DRIFT_DATA_STATE.READY,
    sampleCount: accepted.length,
    rejectedCount: rejected.length,
    rejected,
    sampleOrigin,
    // 手工导入的样本没有入档，对外结论不得引用 —— 单独一个布尔位，避免界面靠文案判断。
    samplesArchived: sampleOrigin === DRIFT_SAMPLE_ORIGIN.OFFICIAL_DATASET,
    baseline: baseline
      ? {
        entryCount: baseline.entries.length,
        defaultBandCount: baseline.defaultBandCount,
        measuredSampleCount: baseline.measuredSampleCount,
        dataState: baseline.dataState,
        sourceSha256: baseline.sourceSha256,
        retrievedAt: baseline.retrievedAt,
        warnings: baseline.warnings,
      }
      : null,
    baselineError,
    drifts,
    aggregate,
    verdict: decision,
    basis,
    officialMeasuredCount: officialCount,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// 渲染：纯字符串。data-state / data-status 属性供 CSS 上色，也供探针取证。
// ---------------------------------------------------------------------------

const STATE_BADGE = Object.freeze({
  [DRIFT_DATA_STATE.NO_MEASURED]: { text: '无实测样本', tone: 'warn' },
  [DRIFT_DATA_STATE.READY]: { text: '可判定', tone: 'ok' },
  [DRIFT_DATA_STATE.NO_FIELDS]: { text: '基线无字段', tone: 'risk' },
  [DRIFT_DATA_STATE.BASELINE_FAILED]: { text: '基线不可用', tone: 'risk' },
});

const STATUS_TEXT = Object.freeze({
  [DRIFT_VERDICT_STATUS.PASS]: '在带宽内',
  [DRIFT_VERDICT_STATUS.FAIL]: '超带宽',
  [DRIFT_VERDICT_STATUS.INSUFFICIENT]: '不足以判定',
});

// 一屏结论行。这里刻意**不出现**「正常/健康/通过/合格」这类通过性措辞：
// 空数据与全不可比都只能说"不足以判定"，有数据在带内也只会说"均在允许带宽内"。
export function headlineOf(report) {
  const state = report && report.dataState;
  if (!report) return '漂移监测报告缺失，无法给出结论';
  if (state === DRIFT_DATA_STATE.BASELINE_FAILED) {
    return `厂商参数基线不可用：${report.baselineError ? report.baselineError.message : '未知原因'}，漂移监测不可用`;
  }
  if (state === DRIFT_DATA_STATE.NO_FIELDS) {
    return '厂商快照里没有可漂移的数值字段，漂移监测不可用';
  }
  if (state === DRIFT_DATA_STATE.NO_MEASURED) {
    return '现场实测数据尚未采集，漂移监测不可用';
  }
  return `已载入 ${report.sampleCount} 条实测样本，基线已建立，可判定漂移`;
}

export function renderDriftPanelHtml(report) {
  if (!report) return '<div class="drift-empty">漂移监测尚无报告</div>';
  const badge = STATE_BADGE[report.dataState] || { text: '未知状态', tone: 'risk' };
  const state = report.dataState;
  const b = report.baseline;
  const decision = report.verdict || { status: DRIFT_VERDICT_STATUS.INSUFFICIENT, code: DRIFT_VERDICT_CODES.NO_DATA, reason: '无结论' };

  const parts = [];
  parts.push(`<div class="drift-badge" data-state="${escapeHtml(state)}" data-tone="${badge.tone}">${escapeHtml(badge.text)}</div>`);
  parts.push(`<div class="drift-headline" data-state="${escapeHtml(state)}">${escapeHtml(headlineOf(report))}</div>`);

  // 基线事实：无论有没有实测，这些数都要如实摆出来（它们是"能不能判"的依据）。
  const rows = [
    ['厂商基线字段', b ? `${b.entryCount} 条` : '—'],
    ['其中用默认带宽', b ? `${b.defaultBandCount} 条` : '—'],
    ['实测样本（已参与比对）', `${report.sampleCount} 条`],
    ['实测样本（被拒绝）', `${report.rejectedCount} 条`],
  ];
  parts.push(`<div class="drift-kv">${rows.map(([k, v]) => (
    `<div class="drift-row"><span class="drift-k">${escapeHtml(k)}</span><b class="drift-v">${escapeHtml(v)}</b></div>`
  )).join('')}</div>`);

  if (state === DRIFT_DATA_STATE.NO_MEASURED) {
    parts.push(
      '<div class="drift-note" data-tone="warn">'
      + '当前只有厂商样本推算值（拟合级证据），没有一条现场实测值可比对。'
      + '在拿到实测样本之前，本面板不给出任何参数是否漂移的结论。'
      + '</div>',
    );
  } else if (state === DRIFT_DATA_STATE.READY) {
    const c = decision.counts || {};
    parts.push(
      `<div class="drift-note" data-tone="ok">`
      + `比对 ${report.sampleCount} 条：带内 ${c.ok || 0} · 超带 ${(c.warn || 0) + (c.critical || 0)} · 不可比 ${c.insufficient || 0}`
      + '</div>',
    );
  } else {
    parts.push(`<div class="drift-note" data-tone="risk">${escapeHtml(headlineOf(report))}</div>`);
  }

  // 判定行：状态 + 机器码 + 中文原因（原因来自 vendor-drift 的 verdict，不是这里编的）。
  parts.push(
    `<div class="drift-verdict" data-status="${escapeHtml(decision.status || '')}" data-code="${escapeHtml(decision.code || '')}">`
    + `判定：${escapeHtml(STATUS_TEXT[decision.status] || decision.status || '未知')}`
    + `（${escapeHtml(decision.status || '')} / ${escapeHtml(decision.code || '')}）`
    + ` · ${escapeHtml(decision.reason || '')}`
    + '</div>',
  );

  // 口径披露：直接引用 param-basis 的 disclosure，保证与全厂口径说法一致。
  const basis = report.basis || {};
  if (basis.disclosure) {
    parts.push(`<div class="drift-basis">口径披露：${escapeHtml(basis.disclosure)}</div>`);
  }
  if (report.sampleOrigin === DRIFT_SAMPLE_ORIGIN.MANUAL_IMPORT && report.sampleCount > 0) {
    parts.push(
      '<div class="drift-basis" data-tone="warn">'
      + '样本来源：用户手工导入（未入档）。可用于自检接线，不得作为对外结论依据。'
      + '</div>',
    );
  }

  if (report.warnings && report.warnings.length > 0) {
    parts.push(
      `<ul class="drift-warn">${report.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`,
    );
  }

  // 明细：只列前 5 条，避免面板把整张表铺满；超过部分给条数。
  const drifts = Array.isArray(report.drifts) ? report.drifts : [];
  if (drifts.length > 0) {
    const head = drifts.slice(0, 5).map((d) => (
      `<li data-severity="${escapeHtml(d.severity || '')}">${escapeHtml(`${d.equipmentId || '(无设备)'} · ${d.field || '(无字段)'}：${d.reason || ''}`)}</li>`
    ));
    const more = drifts.length > 5 ? `<li>其余 ${drifts.length - 5} 条略</li>` : '';
    parts.push(`<ul class="drift-list">${head.join('')}${more}</ul>`);
  }

  return parts.join('');
}

// 供 console / 探针取证的纯文本摘要（不含 HTML 标签，便于正则断言）。
export function panelSummaryOf(report) {
  if (!report) return { dataState: 'MISSING', headline: '漂移监测尚无报告', verdict: null, sampleCount: 0 };
  return {
    dataState: report.dataState,
    headline: headlineOf(report),
    verdict: {
      status: report.verdict ? report.verdict.status : null,
      code: report.verdict ? report.verdict.code : null,
      pass: report.verdict ? report.verdict.pass === true : false,
    },
    sampleCount: report.sampleCount,
    baselineEntryCount: report.baseline ? report.baseline.entryCount : 0,
    officialMeasuredCount: report.officialMeasuredCount,
  };
}

// 严重度排序（面板要把最严重的排前面时用；只做排序，不参与判定）。
export const DRIFT_SEVERITY_ORDER = Object.freeze([DRIFT_SEVERITY.OK, DRIFT_SEVERITY.WARN, DRIFT_SEVERITY.CRITICAL]);

// 一个"待采集"的样本模板（只有字段名，没有数值）——给采集人员照着填，绝不预填任何数值。
export function emptySampleTemplate(vendorParams, limit = 3) {
  const out = [];
  const equipment = vendorParams && Array.isArray(vendorParams.equipment) ? vendorParams.equipment : [];
  for (const record of equipment) {
    if (!record || typeof record.equipmentId !== 'string') continue;
    out.push({
      equipmentId: record.equipmentId,
      field: 'maxLengthMm',
      value: null, // 必须由采集人填写，本模块不提供任何默认数值
      collectedAt: null,
      source: 'MES/PLC 导出或现场计时',
    });
    if (out.length >= limit) break;
  }
  return out;
}
