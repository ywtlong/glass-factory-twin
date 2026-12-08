// DT-404 What-if 情景目录与可分辨性判定
// 作用：把 DT-404 的验收句「3 次点击完成场景」拆成**可证伪**的两件事——
//   1. 情景目录（纯数据）：每个情景只施加一种变更，label 是给演示员看的按钮文字；
//   2. 可分辨性判定（纯函数）：在给定基线下，每个情景的读数必须与基线**可区分**，
//      否则"点了三下、三次数字一样"就是假演示——验收句形同废纸。
//
// 为什么需要这个模块（真实缺陷，2026-12-07 取数发现）：
//   WHATIF_BASELINE 的订单需求是 20 片/小时，而线产能 = 3600/85 ≈ 42.35 片/小时。
//   需求低于产能 ⇒ 吞吐被封顶在需求 20，三个情景（钢化炉+1 / 换型-20% / 清洗缓冲+2）
//   全部落在"需求受限"区间 → 吞吐差量 **+0%**、等待差量 **0**，
//   面板上三次点击给出**同一串数字**。客户看到的就是"按钮没反应"。
//   what-if 模型本身没错（它甚至专门有断言「需求受限时加设备不提升吞吐（避免给出虚假收益）」），
//   错的是**基线选了需求受限点**且没有任何判据检查"情景之间能否分辨"。
//
// 约束：纯逻辑，零 THREE、零 DOM、零时钟、零随机；同一输入同一输出。
// 不在这里做 UI 决策（按钮怎么排版属 dt-ops-panel），也不改 runWhatIf 的模型口径。

// 差量在什么精度上算"可分辨"。
// 取 3 位有效数字：what-if 输出本身是确定性算术，容差只是为了绕开浮点尾差，
// 不是为了"放过小差异"——阈值一旦放宽到这里就成了"把缺陷编码成预期"。
const THROUGHPUT_TOL = 1e-3;
const WAIT_TOL = 1e-6;

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * 判定一条差量是否真的"动了"。
 * tol 缺省 = 吞吐口径容差；等待口径请显式传 WAIT_TOL。
 * 口径三条，缺一不可：
 *   ① 绝对量 abs 非 0（按容差）；
 *   ② 百分比 pct 必须存在 —— pct 为 null 表示**基线值为 0、无从计算相对变化**，
 *      这种"看起来没变"与"真的没变"是两件事，必须分开报告（纪律 C：跨口径不共表）；
 *   ③ 方向可读：up / down / flat。
 */
// tol 缺省时由调用方决定是否显式传；这里**不再**在签名里写默认值 ——
// 首版同时写了签名默认值与体内回落，结果是"签名默认值"这一分支永远不可达，
// 变异体打它也就永远存活（假存活）。真正的兜底只有下面一处，变异体只打这一处。
export function classifyDelta(delta, tol) {
  if (!delta || typeof delta !== 'object') {
    return { available: false, moved: false, direction: 'unknown', reason: 'DELTA_MISSING' };
  }
  // tol 缺省时必须回落到模块常量：漏了兜底时 `Math.abs(abs) > undefined` 恒为 false，
  // 于是**所有**差量都被判 flat（"钢化炉+1" 吞吐 +41.67% 也显示"没变化"）——
  // 这正是本轮要消灭的那种假绿，由守卫 [1] 段当场抓住。
  const eps = typeof tol === 'number' && Number.isFinite(tol) && tol >= 0 ? tol : THROUGHPUT_TOL;
  const abs = isFiniteNumber(delta.abs) ? delta.abs : null;
  const pct = isFiniteNumber(delta.pct) ? delta.pct : null;
  if (abs === null) {
    return { available: false, moved: false, direction: 'unknown', reason: 'ABS_NOT_NUMERIC' };
  }
  const moved = Math.abs(abs) > eps;
  let direction = 'flat';
  if (moved) direction = abs > 0 ? 'up' : 'down';
  return {
    available: true,
    moved,
    direction,
    // pct 为 null 且 abs 为 0：基线值为 0，属于"无从比较"，不是"没变化"
    reason: pct === null && abs === 0 ? 'BASELINE_ZERO' : moved ? 'MOVED' : 'FLAT',
    abs,
    pct,
  };
}

/**
 * 情景与基线之间是否有可分辨差异。
 * 判定只看**吞吐**与**等待**两个演示时必须读出声的读数（DT-402/403 的口径），
 * 不看瓶颈是否换了名字——瓶颈换名但吞吐没动，客户体验仍是"按钮没反应"。
 */
export function scenarioResolution(result) {
  if (!result || typeof result !== 'object' || !result.delta) {
    return { ok: false, distinguishable: false, reason: 'RESULT_INVALID', readings: null };
  }
  const thr = classifyDelta(result.delta.throughputPerHour, THROUGHPUT_TOL);
  const wait = classifyDelta(result.delta.waitSec, WAIT_TOL);
  const distinguishable = thr.moved || wait.moved;
  return {
    ok: true,
    distinguishable,
    // 两个读数分开报告：便于面板与探针指出"哪个读数没动"
    readings: {
      throughput: thr,
      wait,
    },
    // 瓶颈是否换位（仅作补充信息，不参与可分辨判定）
    bottleneckChanged: Boolean(result.delta.bottleneck && result.delta.bottleneck.changed),
    reason: distinguishable ? 'DISTINGUISHABLE' : (thr.reason === 'BASELINE_ZERO' && wait.reason === 'BASELINE_ZERO' ? 'BASELINE_ZERO' : 'SAME_AS_BASELINE'),
  };
}

/**
 * 基线是否处在"需求受限"区间（吞吐被需求封顶，产能再改也看不出效果）。
 * 这是本轮缺陷的**根因探针**：需求受限点上任何产能类情景都必然同值，
 * 与情景设计无关。面板据此在文案里如实标注，而不是让客户猜。
 *
 * 判据（M2 2026-12-07 R1 换据）：**吞吐是否跑满线产能**，而不是需求占产能的比例。
 * 原口径 `utilization <= 1 - slack` 只覆盖"需求 ≤ 98% 产能"这一段，把 98%~100%
 * 也归成 CAPACITY_BOUND —— 而那一段的物理含义与 ≤98% 完全相同：吞吐 = 需求，
 * 加设备/缩节拍都不提升吞吐（实测需求 42 片/h、产能 42.35 时三个情景全 0%）。
 * 客户于是看到"存在与基线同值的情景"却说不出根因，验收句「看得出」落空。
 * 新口径用吞吐做判据没有这个问题：需求 99% 产能时 throughput = demand < capacity ⇒ 受限；
 * 需求超产能时 throughput = capacity ⇒ 产能受限。两条分支互斥且都有物理意义。
 *
 * slack 保留但换了用途：只用于吸收浮点尾差（需求取整后可能恰好等于产能），
 * 不再用作"需求占比"的判决门限。
 *
 * ⚠️ 兜底只写一处：签名**不带**默认值，缺省在函数体内回落。
 * 若两处都写，签名那一处就是不可达分支，变异体打它必然假存活（DT-404 已踩）。
 * 尾差容差取 1e-3 而非 2%：吞吐与产能都是"片/小时"的量级，取整误差远小于千分之一，
 * 而百分点级的容差会把"需求 = 产能 99%"这种真实受限工况放过（M2 R1 正是这个病）。
 */
const DEFAULT_DEMAND_SLACK = 1e-3;

export function demandBound(baseline, slack) {
  if (!baseline || typeof baseline !== 'object') return { available: false, bound: false, reason: 'BASELINE_MISSING' };
  const demand = isFiniteNumber(baseline.demandPerHour) ? baseline.demandPerHour : null;
  const line = isFiniteNumber(baseline.lineCapacityPerHour) ? baseline.lineCapacityPerHour : null;
  if (demand === null || line === null || line <= 0) {
    return { available: false, bound: false, reason: 'NOT_NUMERIC' };
  }
  const eps = typeof slack === 'number' && Number.isFinite(slack) && slack >= 0 ? slack : DEFAULT_DEMAND_SLACK;
  const throughput = isFiniteNumber(baseline.throughputPerHour)
    ? baseline.throughputPerHour
    : Math.min(demand, line);
  const utilization = demand / line;
  // 吞吐没跑满产能 ⇒ 被需求封顶。eps 只吸收浮点/取整尾差。
  const bound = throughput < line * (1 - eps);
  return {
    available: true,
    bound,
    utilization,
    demandPerHour: demand,
    lineCapacityPerHour: line,
    throughputPerHour: throughput,
    reason: bound ? 'DEMAND_BELOW_CAPACITY' : 'CAPACITY_BOUND',
  };
}

/**
 * DT-408：判断"缓冲类情景"为什么动不了或动了多少 —— 把物理原因说清楚，而不是一句"与基线同值"。
 *
 * 背景：DT-404 登记过「setBuffer 对任何读数零影响」，当时的诊断是"模型缺口径"。
 * 2026-12-07 复核发现**根因是口径写反了**：缓冲住在"上游出口/本工位入口"，
 * 它限制的是"本工位能取到多少料"，而原实现拿**本工位的排队积压**去比本工位的缓冲——
 * 比的是错的那个堆，于是任何数值都不影响读数（实证：拥堵工况下 buffer 2/6/20 全给同一结果）。
 *
 * 口径修正后（见 src/twin/what-if.js 文件头 A~E），缓冲类情景的结论分三种，必须分开报：
 *   ① 上游确实堵（上游被挡住的比例 > 0）⇒ 缓冲在这一档有作用，读数应当随缓冲变化；
 *   ② 上游不堵（比例 = 0）⇒ 缓冲改不改都不影响读数，**这是物理事实不是缺陷**，
 *      客户需要知道的正是"这台机器的上游没有堆积，所以加缓冲没用"；
 *   ③ 施加目标本身不在链上 / 无流入 ⇒ 无从判断，显式标红。
 *
 * 判据（可证伪）：`blockedShare` 必须由**产品同一份 runWhatIf** 的逐站 `blockedRate`
 * 反算（分母取该站流入），不得由本函数自己算一遍 —— 否则判据与模型同源，变成恒真。
 */
export const BUFFER_DIAGNOSIS = Object.freeze({
  UPSTREAM_CONGESTED: 'UPSTREAM_CONGESTED',
  UPSTREAM_CLEAR: 'UPSTREAM_CLEAR',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
});

export function diagnoseBufferScenario(baselineResult, scenarioResult, scenario) {
  const changes = scenario && Array.isArray(scenario.changes) ? scenario.changes : [];
  const bufChange = changes.find((c) => c && c.op === 'setBuffer');
  if (!bufChange || typeof bufChange.stationId !== 'string') {
    return { available: false, kind: BUFFER_DIAGNOSIS.NOT_APPLICABLE, stationId: null, blockedShare: null, bufferBefore: null, bufferAfter: null };
  }
  const stationId = bufChange.stationId;
  const findRow = (result) => {
    const list = result && result.scenario && Array.isArray(result.scenario.stations) ? result.scenario.stations : [];
    return list.find((s) => s && s.stationId === stationId) || null;
  };
  const after = findRow(scenarioResult);
  const before = findRow(baselineResult);
  if (!after) {
    return { available: false, kind: BUFFER_DIAGNOSIS.NOT_APPLICABLE, stationId, blockedShare: null, bufferBefore: null, bufferAfter: null };
  }
  const inflow = isFiniteNumber(after.inflowPerHour) ? after.inflowPerHour : 0;
  const blocked = isFiniteNumber(after.blockedRate) ? after.blockedRate : 0;
  // 上游堵塞比例 = 被挡住的流入 ÷ 总流入。分母为 0（该站无流入）时无从判断，显式给 null。
  //
  // ❗ 口径（2026-12-07 自查纠错）：只有**本工位自己过载**时"堵"才发生在它身上。
  //   本工位不过载（利用率 < 1）时它来一片做一片，积压留在上游 —— 此时
  //   「缓冲改了没差量」的正确解释是"这台机器没有堆积"，而不是"它上游堵了"。
  //   首版只看 blockedRate/inflow，把上游站的堵塞算到未过载的下游头上（实证清洗站被判"堵"）。
  const overloaded = isFiniteNumber(after.utilization) && after.utilization >= 1 - 1e-9;
  const blockedShare = inflow > 1e-9 ? Math.min(1, blocked / inflow) : null;
  return {
    available: true,
    kind: blockedShare === null || !overloaded
      ? BUFFER_DIAGNOSIS.UPSTREAM_CLEAR
      : blockedShare > 1e-4 ? BUFFER_DIAGNOSIS.UPSTREAM_CONGESTED : BUFFER_DIAGNOSIS.UPSTREAM_CLEAR,
    stationId,
    label: after.label || stationId,
    blockedShare,
    overloaded,
    bufferBefore: before ? before.buffer : null,
    bufferAfter: after.buffer,
    utilization: isFiniteNumber(after.utilization) ? after.utilization : null,
    queueModel: after.queueModel || null,
    waitSec: isFiniteNumber(after.waitSec) ? after.waitSec : null,
  };
}

/** 缓冲诊断的一句话中文说明（面板/探针共用，不外露英文码）。 */
export function describeBufferDiagnosis(diag) {
  if (!diag || diag.available !== true) return '缓冲诊断：不适用（该情景不是缓冲类或目标工位不在链上）';
  const name = diag.label || diag.stationId;
  const pctText = diag.blockedShare === null ? '—' : `${Math.round(diag.blockedShare * 100)}%`;
  if (diag.kind === BUFFER_DIAGNOSIS.UPSTREAM_CONGESTED) {
    return `缓冲诊断：${name} 上游堵塞 ${pctText} 片，缓冲 ${diag.bufferBefore} → ${diag.bufferAfter} 片对等待有效`;
  }
  if (diag.overloaded === false) {
    return `缓冲诊断：${name} 未满载（利用率 ${Math.round((diag.utilization || 0) * 100)}%），来料随到随做，缓冲改不出差量`;
  }
  return `缓冲诊断：${name} 上游堵塞 0% 片（该站上游不堵），缓冲 ${diag.bufferBefore} → ${diag.bufferAfter} 片改不出差量`;
}

/**
 * 把一组情景逐个跑一遍，输出"每个情景能否与基线区分"的台账。
 * 演示前调用一次即可知道"这次点三下会不会三下都一样"。
 */
export function auditScenarios(runWhatIf, baseline, scenarios) {
  if (typeof runWhatIf !== 'function') {
    return { ok: false, reason: 'RUNNER_MISSING', rows: [], indistinguishable: [] };
  }
  if (!Array.isArray(scenarios) || scenarios.length === 0) {
    // 纪律 D：空集合不得默认通过
    return { ok: false, reason: 'NO_SCENARIOS', rows: [], indistinguishable: [] };
  }
  let base = null;
  try {
    base = runWhatIf({ baseline, changes: [] });
  } catch (e) {
    return { ok: false, reason: 'BASELINE_FAILED:' + String(e && e.message ? e.message : e), rows: [], indistinguishable: [] };
  }
  const bound = demandBound(base.scenario);
  const rows = [];
  for (const s of scenarios) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.changes)) {
      rows.push({ id: s && s.id ? String(s.id) : '(未命名)', ok: false, distinguishable: false, reason: 'SCENARIO_INVALID' });
      continue;
    }
    try {
      const r = runWhatIf({ baseline, changes: s.changes });
      const res = scenarioResolution(r);
      rows.push({
        id: s.id,
        label: s.label || s.id,
        ok: res.ok,
        distinguishable: res.distinguishable,
        reason: res.reason,
        throughputPct: res.readings && res.readings.throughput.pct,
        waitAbs: res.readings && res.readings.wait.abs,
        bottleneckChanged: res.bottleneckChanged,
        feasible: Boolean(r.feasibility && r.feasibility.feasible),
        // DT-408：缓冲类情景附物理诊断，避免把"上游不堵所以加了没用"读成"模型坏了"。
        bufferDiagnosis: diagnoseBufferScenario(base, r, s),
      });
    } catch (e) {
      rows.push({ id: s.id, label: s.label || s.id, ok: false, distinguishable: false, reason: 'RUN_FAILED:' + String(e && e.message ? e.message : e) });
    }
  }
  const indistinguishable = rows.filter((r) => !r.distinguishable).map((r) => r.id);
  return {
    ok: indistinguishable.length === 0,
    bound,
    rows,
    indistinguishable,
    reason: indistinguishable.length === 0 ? 'ALL_DISTINGUISHABLE' : (bound.available && bound.bound ? 'DEMAND_BOUND' : 'SOME_INDISTINGUISHABLE'),
  };
}

/** 审计结果的一句话中文摘要（给面板/探针用，不外露英文码）。 */
export function describeAudit(audit) {
  if (!audit || !Array.isArray(audit.rows) || audit.rows.length === 0) {
    return '情景台账：无数据（不得视为正常）';
  }
  const total = audit.rows.length;
  const good = audit.rows.filter((r) => r.distinguishable).length;
  if (audit.ok) return `情景台账：${good}/${total} 个情景与基线可区分`;
  // 点名到**中文标签**而不是 id：面板与客户都读中文，只列英文 id 等于没说。
  const bad = audit.rows
    .filter((r) => !r.distinguishable)
    .map((r) => r.label || r.id)
    .join('、');
  if (audit.bound && audit.bound.available && audit.bound.bound) {
    // 摘要必须点名根因，且**给出吞吐与产能两个数**：只写"需求受限"客户仍然不知道差多少。
    // M2 2026-12-07 R1：改前只有 bound=true 才走这条分支，而 bound 的口径漏掉了
    // "需求 98%~100% 产能"这一档 ⇒ 同一句"存在同值情景"掩盖了根因。
    const thr = fmt(audit.bound.throughputPerHour);
    return `情景台账：${good}/${total} 可区分，${bad} 与基线同值（吞吐 ${thr} < 线产能 ${fmt(audit.bound.lineCapacityPerHour)}，需求受限）`;
  }
  // DT-408：若同值情景**全部**是缓冲类且诊断出"上游不堵"，必须说清这是物理原因，
  // 不能与"模型坏了"共用一句「与基线同值」——后者会让客户以为演示系统算不出来。
  const badRows = audit.rows.filter((r) => !r.distinguishable);
  const allBufferClear = badRows.length > 0 && badRows.every((r) => r.bufferDiagnosis
    && r.bufferDiagnosis.available === true
    && r.bufferDiagnosis.kind === BUFFER_DIAGNOSIS.UPSTREAM_CLEAR);
  if (allBufferClear) {
    const diag = badRows[0].bufferDiagnosis;
    return `情景台账：${good}/${total} 可区分，${bad} 与基线同值（${diag.label || diag.stationId} 上游不堵，加缓冲不影响等待）`;
  }
  return `情景台账：${good}/${total} 可区分，${bad} 与基线同值`;
}

function fmt(v) {
  if (!isFiniteNumber(v)) return '—';
  return Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1);
}
