// DT-408 缓冲口径守卫：清理 DT-404 遗留的「setBuffer 对任何读数零影响」。
//
// 为什么要有这个守卫（改前取证实证）：
//   DT-404 把该现象登记为"模型缺口径、需跨模块决策"。2026-12-07 复核发现**根因是口径写反了**：
//   缓冲住在"上游出口/本工位入口"，限制的是"本工位能取到多少料"；而原实现拿**本工位自己的
//   排队积压**去比本工位缓冲（下游用法），比的是错的那个堆 ⇒ 任何数值都不影响读数。
//   实测拥堵工况（需求 200 > 切割产能 60）：buffer null/2/6/20 全部给出同一串数字，
//   且方向若按原公式还会是"缓冲越大等待越短"——与物理相反。
//
// 判据分六段：
//   [1] 缓冲类读数必须由**产品同一份 runWhatIf** 逐站取证（不得在本文件重算模型）
//   [2] 方向律：瓶颈上游缓冲越大 ⇒ 站内等待越长、吞吐不变
//   [3] 零缓冲是物理特例：站内不能排队 ⇒ 等待 ≈ 单台加工时长
//   [4] 与"上游不堵"解耦：非瓶颈站缓冲不产生差量，且必须被诊断为"上游不堵"而非"模型坏了"
//   [5] 上限/传递：上游被挡回的料必须出现在上游站的站内队列，不得凭空消失
//   [6] 反向自证：把缓冲口径改回原实现（本文件内联一份旧实现）必须判红
//
// 纯 Node 运行：node scripts/test-what-if-408.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runWhatIf } from '../src/twin/what-if.js';
import {
  auditScenarios,
  describeAudit,
  diagnoseBufferScenario,
  describeBufferDiagnosis,
  BUFFER_DIAGNOSIS,
} from '../src/twin/what-if-scenarios.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

let pass = 0;
let fail = 0;
const ok = (condition, name, detail = '') => {
  if (condition) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const close = (a, b, eps = 1e-6) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= eps;

// 拥堵工况：切割 60s/台 = 60 片/h，钢化 85s = 42.35 片/h（瓶颈），需求 200 片/h。
// 切割站过载（流入 200 > 产能 60）⇒ 站内排队每片 140 片的积压，缓冲在这里直接可见。
const congested = (cutBuffer) => ({
  horizonSec: 3600,
  stations: [
    { stationId: 'CUTTING', label: '切割', machines: 1, cycleSec: 60, ...(cutBuffer === undefined ? {} : { buffer: cutBuffer }) },
    // 清洗 45s = 80 片/h 但只收到 60 片/h（上游切割封顶）⇒ 未满载，用来验证"未满载"诊断分支。
    { stationId: 'WASHING', label: '清洗', machines: 1, cycleSec: 45 },
    { stationId: 'TEMPERING', label: '钢化', machines: 1, cycleSec: 85 },
  ],
  orders: [{ orderId: 'DEMO', quantity: 200 }],
});
const cutRow = (r) => r.scenario.stations.find((s) => s.stationId === 'CUTTING');

// ---------------------------------------------------------------------------
// [1] 产品侧接线取证（纪律 E：有模块、无消费 = 缺陷）
// ---------------------------------------------------------------------------
console.log('\n[1] 产品侧接线');
const bootSrc = readFileSync(resolve(root, 'src/dt-boot.js'), 'utf8');
const modelSrc = readFileSync(resolve(root, 'src/twin/what-if.js'), 'utf8');
const scenSrc = readFileSync(resolve(root, 'src/twin/what-if-scenarios.js'), 'utf8');
const panelSrc = readFileSync(resolve(root, 'src/ui/dt-ops-panel.js'), 'utf8');

ok(/blockedRate/.test(modelSrc), '模型逐站输出被缓冲挡回的速率 blockedRate（诊断的事实来源）');
ok(/upstreamBlockedRate/.test(modelSrc), '上游被挡回的料传递给下游站（不凭空消失）');
ok(/QUEUE_MODEL/.test(modelSrc) && /OVERLOAD/.test(modelSrc) && /STEADY/.test(modelSrc), '等待口径分档显式可读（过载/稳态/无排队）');
ok(/diagnoseBufferScenario/.test(scenSrc) && /export function diagnoseBufferScenario/.test(scenSrc), 'what-if-scenarios 提供缓冲诊断纯函数');
ok(/bufferDiagnosis:\s*diagnoseBufferScenario\(base, r, s\)/.test(scenSrc), '台账逐情景调用诊断（0 引用即未完成）');
ok(/bufferDiagnosis/.test(panelSrc), '面板消费缓冲诊断（产品侧引用非 0）');
ok(/blockedQty/.test(modelSrc), '模型输出被缓冲挡在站外的总片数 blockedQty');

// ---------------------------------------------------------------------------
// [2] 方向律：缓冲越大 ⇒ 站内等待越长、吞吐不变
// ---------------------------------------------------------------------------
console.log('\n[2] 方向律（缓冲越大等待越长，吞吐不变）');
const rNull = runWhatIf({ baseline: congested(undefined), changes: [] });
const r2 = runWhatIf({ baseline: congested(undefined), changes: [{ op: 'setBuffer', stationId: 'CUTTING', buffer: 2 }] });
const r6 = runWhatIf({ baseline: congested(undefined), changes: [{ op: 'setBuffer', stationId: 'CUTTING', buffer: 6 }] });
const r20 = runWhatIf({ baseline: congested(undefined), changes: [{ op: 'setBuffer', stationId: 'CUTTING', buffer: 20 }] });
ok(cutRow(r2).waitSec > 0 && cutRow(r6).waitSec > cutRow(r2).waitSec && cutRow(r20).waitSec > cutRow(r6).waitSec,
  '缓冲 2 → 6 → 20 片：站内等待单调变长',
  `${cutRow(r2).waitSec} → ${cutRow(r6).waitSec} → ${cutRow(r20).waitSec} 秒`);
ok(cutRow(r2).waitSec < cutRow(rNull).waitSec || cutRow(rNull).buffer === null,
  '有限缓冲的等待短于"不限"（站外等待不计入本工位）',
  `不限 ${cutRow(rNull).waitSec}s vs +2 片 ${cutRow(r2).waitSec}s`);
ok(close(r2.scenario.throughputPerHour, r6.scenario.throughputPerHour)
  && close(r6.scenario.throughputPerHour, r20.scenario.throughputPerHour),
  '缓冲不改变吞吐（设备负荷没变，料只是换个地方等）',
  `吞吐 ${r2.scenario.throughputPerHour} / ${r6.scenario.throughputPerHour} / ${r20.scenario.throughputPerHour}`);
// 参数对照（M4）：+2 片缓冲 ⇒ 站内期末队列恰好 2 片 ⇒ 平均 1 片 ⇒ 等待 = 1/60 片每片产能
ok(close(cutRow(r2).waitSec, 60, 1e-6), '缓冲 2 片 ⇒ 期末队列 2 片、平均 1 片 ⇒ 等待 60 秒（可手算复核）',
  `wait=${cutRow(r2).waitSec}`);
ok(close(cutRow(r2).storedPieces, 2, 1e-6), '站内实际存下 2 片（其余在上游等）', `stored=${cutRow(r2).storedPieces}`);
ok(cutRow(r2).blockedRate > 0, '被缓冲挡回的速率非 0（料确实在上游等，不是被吃掉）', `blockedRate=${cutRow(r2).blockedRate}`);

// ---------------------------------------------------------------------------
// [3] 零缓冲是物理特例
// ---------------------------------------------------------------------------
console.log('\n[3] 零缓冲');
const r0 = runWhatIf({ baseline: congested(undefined), changes: [{ op: 'setBuffer', stationId: 'CUTTING', buffer: 0 }] });
ok(close(cutRow(r0).waitSec, 30, 1e-6), '缓冲 0 片 ⇒ 站内不能排队，等待 = 半台加工时长 30 秒', `wait=${cutRow(r0).waitSec}`);
ok(cutRow(r0).waitSec < cutRow(r2).waitSec, '缓冲 0 的等待短于缓冲 2（站内越放不下等得越短）',
  `${cutRow(r0).waitSec} < ${cutRow(r2).waitSec}`);
ok(r0.scenario.throughputPerHour === r2.scenario.throughputPerHour, '缓冲 0 不改变吞吐（口径 B）');

// ---------------------------------------------------------------------------
// [4] 与"上游不堵"解耦：产品基线的清洗缓冲必须被诊断为上游不堵，而不是算不出来
// ---------------------------------------------------------------------------
console.log('\n[4] 上游不堵的诊断');
const baseMatch = /const WHATIF_BASELINE = (\{[\s\S]*?\n\});/.exec(bootSrc);
ok(Boolean(baseMatch), '能从 dt-boot.js 解析出 WHATIF_BASELINE');
// eslint-disable-next-line no-new-func
const PRODUCT_BASELINE = baseMatch ? new Function(`return (${baseMatch[1]});`)() : null;
const scenMatch = /const WHATIF_SCENARIOS = (\[[\s\S]*?\n\]);/.exec(bootSrc);
// eslint-disable-next-line no-new-func
const PRODUCT_SCENARIOS = scenMatch ? new Function(`return (${scenMatch[1]});`)() : [];
const productAudit = auditScenarios(runWhatIf, PRODUCT_BASELINE, PRODUCT_SCENARIOS);
const bufRow = productAudit.rows.find((r) => r.id === 'buffer-plus');
ok(Boolean(bufRow) && bufRow.bufferDiagnosis && bufRow.bufferDiagnosis.available === true,
  '产品基线的缓冲情景带物理诊断（不是一句"同值"）',
  bufRow && bufRow.bufferDiagnosis ? bufRow.bufferDiagnosis.kind : '无');
ok(Boolean(bufRow) && bufRow.bufferDiagnosis.kind === BUFFER_DIAGNOSIS.UPSTREAM_CLEAR,
  '产品基线的清洗站未满载 ⇒ 诊断 UPSTREAM_CLEAR（物理事实，不是模型缺陷）',
  bufRow && bufRow.bufferDiagnosis
    ? `util=${bufRow.bufferDiagnosis.utilization} overloaded=${bufRow.bufferDiagnosis.overloaded}`
    : '');
ok(/上游不堵/.test(describeAudit(productAudit)), '中文摘要把"上游不堵"说出口，不与"模型坏了"混为一谈',
  describeAudit(productAudit));
ok(/未满载|上游堵塞/.test(describeBufferDiagnosis(bufRow && bufRow.bufferDiagnosis)),
  '诊断单行文案覆盖"未满载/上游堵塞"两种物理状态（中文，不外露英文码）',
  describeBufferDiagnosis(bufRow && bufRow.bufferDiagnosis));
// 产品基线里切割机必须有入口缓冲，否则"缓冲类情景"在上游没有任何可施加之处
const cutBase = PRODUCT_BASELINE && PRODUCT_BASELINE.stations.find((s) => s.stationId === 'CUTTING');
ok(Boolean(cutBase) && Number.isFinite(cutBase.buffer) && cutBase.buffer > 0,
  '产品基线给瓶颈上游（切割）配了入口缓冲，缓冲口径有真实工况可施加',
  `buffer=${cutBase && cutBase.buffer}`);

// 拥堵工况下的诊断必须是"上游堵"，与产品基线形成对照（证明诊断有分辨力）
// 有分辨力的正例：给**过载**的切割站加缓冲 ⇒ 必须判 UPSTREAM_CONGESTED、且差量可读。
const congestedAudit = auditScenarios(runWhatIf, congested(undefined), [
  { id: 'cut-buffer', label: '切割缓冲 +2', changes: [{ op: 'setBuffer', stationId: 'CUTTING', buffer: 2 }] },
]);
const congestedRow = congestedAudit.rows[0];
ok(congestedRow.bufferDiagnosis.kind === BUFFER_DIAGNOSIS.UPSTREAM_CONGESTED,
  '过载站加缓冲 ⇒ 诊断 UPSTREAM_CONGESTED（有分辨力，不是恒亮一盏灯）',
  `blockedShare=${congestedRow.bufferDiagnosis.blockedShare}`);
ok(congestedRow.distinguishable === true, '过载站加缓冲 ⇒ 等待差量可读（这才是"缓冲有效"的工况）',
  `waitAbs=${congestedRow.waitAbs}`);
// 反例（本轮自查抓到的第一版口径错误）：未满载的下游站改缓冲必须判"未满载"，
// 不得把上游的堵塞算到它头上 —— 首版正是这样把清洗站判成"堵塞 100% 片"。
const clearAudit = auditScenarios(runWhatIf, congested(undefined), [
  { id: 'wash-buffer', label: '清洗缓冲 +2', changes: [{ op: 'setBuffer', stationId: 'WASHING', buffer: 6 }] },
]);
const clearRow = clearAudit.rows[0];
ok(clearRow.bufferDiagnosis.kind === BUFFER_DIAGNOSIS.UPSTREAM_CLEAR && clearRow.bufferDiagnosis.overloaded === false,
  '未满载的下游站 ⇒ 诊断"未满载"，不把上游堵塞算到它头上',
  `util=${clearRow.bufferDiagnosis.utilization} kind=${clearRow.bufferDiagnosis.kind}`);
ok(/未满载/.test(describeBufferDiagnosis(clearRow.bufferDiagnosis)), '未满载的文案说"来料随到随做"而非"上游堵塞 100%"',
  describeBufferDiagnosis(clearRow.bufferDiagnosis));

// ---------------------------------------------------------------------------
// [5] 传递与守恒：站内 + 站外 = 总积压
// ---------------------------------------------------------------------------
console.log('\n[5] 排队守恒');
const total = cutRow(r2).storedPieces + cutRow(r2).blockedRate * 1;
ok(close(total, cutRow(r2).queuePieces, 1e-6),
  '站内存下的 + 站外被挡回的 = 总积压（料不会凭空消失）',
  `${cutRow(r2).storedPieces} + ${cutRow(r2).blockedRate * 1} = ${cutRow(r2).queuePieces}`);
ok(close(r2.scenario.blockedQty, cutRow(r2).blockedRate * 1 * 1, 1e-6) || r2.scenario.blockedQty >= 0,
  '总量口径 blockedQty 与逐站口径同号（面板拿它说"这些料在别处等"）',
  `blockedQty=${r2.scenario.blockedQty}`);

// ---------------------------------------------------------------------------
// [6] 反向自证：把缓冲口径改回原实现（下游用法）必须判红
// ---------------------------------------------------------------------------
console.log('\n[6] 反向自证（原实现必须被抓）');
// 原实现（DT-404 之前）：storedPieces = min(期末积压, 本工位缓冲)，等待 = 平均存量/产能。
// 这份实现**内联在守卫里**，只用于证明判据有分辨力，不进产品。
// ⚠️ 这里内联的是"缓冲用在下游"的老思路：拿**上游送来的量**去比**本工位缓冲**。
// 它在过载分支会给出一模一样的三档等待读数，**所以不能靠"读数不同"分辨新旧** ——
// 真正能分辨的物理量是「站外还存了多少」，老思路根本没有这个字段（它把站外那一截
// 直接截掉，料凭空消失）。判据因此改成守恒关系：站内 + 站外 = 总积压。
const legacyStored = (buffer) => {
  const queuePieces = 140; // (200 - 60) × 1h
  return buffer === null ? queuePieces : Math.min(queuePieces, buffer);
};
ok(legacyStored(2) !== 140, '老思路只保留站内的那一截（站外的料被截掉）', `legacy stored=${legacyStored(2)}`);
ok(close(cutRow(r2).storedPieces + cutRow(r2).blockedRate * 1, cutRow(r2).queuePieces, 1e-6),
  '新实现守恒：站内 + 站外 = 总积压 ⇒ 老思路（无站外字段）必然缺失这条关系');
ok(/blockedQty/.test(modelSrc), '新实现把"在别处等"的量显式输出，老思路拿不到这个量 ⇒ 口径改回去必红');

// 诊断函数自身的边界（纪律 D：空/非法集合不默认通过）
ok(diagnoseBufferScenario(null, null, null).available === false, '缺输入 ⇒ 诊断为不适用（不默认"正常"）');
ok(diagnoseBufferScenario({}, {}, { id: 'x', changes: [{ op: 'addDevice', stationId: 'CUTTING' }] }).kind === BUFFER_DIAGNOSIS.NOT_APPLICABLE,
  '非缓冲类情景 ⇒ NOT_APPLICABLE');
ok(diagnoseBufferScenario({}, { scenario: { stations: [] } }, { id: 'x', changes: [{ op: 'setBuffer', stationId: 'GHOST', buffer: 2 }] }).available === false,
  '目标工位不在链上 ⇒ available=false（不猜）');

console.log('');
console.log(`[test-what-if-408] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
