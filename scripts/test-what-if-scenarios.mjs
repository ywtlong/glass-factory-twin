// DT-404 情景台账守卫：把「3 次点击完成 What-if」拆成可证伪的两半——
//   ① 点得完（情景目录存在且与面板按钮一致）；
//   ② 看得出（每个情景与基线**可区分**）。
// 本轮缺陷就是只验了 ① 没验 ②：三个情景在面板基线下全部给出 +0% / 等待 0。
//
// 判据来源：docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-404「3 次点击完成场景」、
// docs/digital-twin-leapfrog/04 §10.3「3 次点击内完成 What-if」。
// 纯 Node 运行：node scripts/test-what-if-scenarios.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runWhatIf } from '../src/twin/what-if.js';
import {
  classifyDelta,
  scenarioResolution,
  demandBound,
  auditScenarios,
  describeAudit,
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

// ---------------------------------------------------------------------------
// 0. 产品侧接线取证（纪律 E：有模块、无消费 = 缺陷）
// ---------------------------------------------------------------------------
console.log('\n[0] 产品侧接线');
const bootSrc = readFileSync(resolve(root, 'src/dt-boot.js'), 'utf8');
const panelSrc = readFileSync(resolve(root, 'src/ui/dt-ops-panel.js'), 'utf8');

ok(/from '\.\/twin\/what-if-scenarios\.js'/.test(bootSrc), 'dt-boot 真的 import 了 what-if-scenarios');
ok(/auditScenarios\(runWhatIf, WHATIF_BASELINE, WHATIF_SCENARIOS\)/.test(bootSrc), 'dt-boot 用产品同一份 runWhatIf + 同一份基线做审计');
ok(/panel\.updateScenarioAudit\(scenarioAudit\)/.test(bootSrc), 'boot 后把台账写进面板（0 引用即未完成）');
// 2026-12-07 DT-405 换据：导出表新增 updateSourceLabel 后，原锚点
// `updateScenarioAudit, showActionResult` 这种"相邻两名字"写法失效。
// 改为切出 return 语句再按名字逐项判 —— 再加任何一个导出都不会让它误红。
const exportLine = (panelSrc.match(/return \{[^}]*\};/) || [''])[0];
ok(/function updateScenarioAudit/.test(panelSrc) && /\bupdateScenarioAudit\b/.test(exportLine), '面板导出 updateScenarioAudit', exportLine.slice(0, 60));
// 单一事实源：面板按钮与审计必须读同一份目录，不能"按钮一套、判据一套"
ok(/const byId = new Map\(WHATIF_SCENARIOS\.map/.test(bootSrc), '情景分发由 WHATIF_SCENARIOS 派生而非另写一份字面量');
ok(!/'add-furnace': \[\{ op: 'addDevice'/.test(bootSrc), '旧的重复 changes 字面量已移除（防两套情景定义分叉）');

// 面板按钮 = 另一份字面量（按钮必须能被看见，所以不能在面板里 import dt-boot 的目录）。
// 两份定义必须逐项同名同标签，否则"按钮写着换型 -20%、跑的是 -30%"这种分叉无人发现。
const panelButtons = [...panelSrc.matchAll(/\{ id: '([a-z-]+)', label: '([^']+)' \}/g)]
  .map((m) => ({ id: m[1], label: m[2] }))
  .filter((b) => b.id !== 'reset');
// eslint-disable-next-line no-new-func
const PRODUCT_SCENARIOS_FOR_LABEL = /const WHATIF_SCENARIOS = (\[[\s\S]*?\n\]);/.exec(bootSrc)
  ? new Function(`return (${/const WHATIF_SCENARIOS = (\[[\s\S]*?\n\]);/.exec(bootSrc)[1]});`)()
  : [];
ok(panelButtons.length === PRODUCT_SCENARIOS_FOR_LABEL.length,
  `面板按钮数与情景目录条数一致（${panelButtons.length}/${PRODUCT_SCENARIOS_FOR_LABEL.length}）`);
const labelMismatch = panelButtons.filter((b) => {
  const s = PRODUCT_SCENARIOS_FOR_LABEL.find((x) => x.id === b.id);
  return !s || s.label !== b.label;
});
ok(labelMismatch.length === 0, '面板按钮 id 与标签逐项与情景目录一致（防"按钮 A、跑 B"分叉）',
  labelMismatch.map((b) => `${b.id}=${b.label}`).join(',') || '');

// ---------------------------------------------------------------------------
// 1. classifyDelta：三态必须分得清（变了 / 没变 / 基线为 0 无从比较）
// ---------------------------------------------------------------------------
console.log('\n[1] 差量三态');
ok(classifyDelta({ abs: 0, pct: null }).reason === 'BASELINE_ZERO', 'abs=0 且 pct=null ⇒ BASELINE_ZERO，不是"没变化"');
ok(classifyDelta({ abs: 0, pct: null }).direction === 'flat', 'BASELINE_ZERO 的方向记 flat（不冒充 up/down）');
ok(classifyDelta({ abs: 0, pct: 0 }).reason === 'FLAT', 'abs=0 且 pct=0 ⇒ FLAT（真没变）');
ok(classifyDelta({ abs: 17.6, pct: 41.67 }).direction === 'up', '正差量方向 up');
ok(classifyDelta({ abs: -750, pct: -15.15 }).direction === 'down', '负差量方向 down');
ok(classifyDelta({ abs: 1e-4, pct: 0.01 }).moved === false, '小于容差的差量判未动（容差 1e-3，不为放过小差异而放宽）');
ok(classifyDelta(null).available === false, '缺差量 ⇒ available=false，不默认"通过"');
ok(classifyDelta({ abs: 'x' }).reason === 'ABS_NOT_NUMERIC', '非数值 abs 显式报错而非静默 0');

// ---------------------------------------------------------------------------
// 2. demandBound：需求受限区间识别（本轮缺陷根因探针）
// ---------------------------------------------------------------------------
console.log('\n[2] 需求受限识别');
// M2 2026-12-07 R1 换据：判据从"需求占产能比例"换成"吞吐是否跑满产能"。
// 旧口径只覆盖"需求 ≤ 98% 产能"，把 98%~100% 这一段也归成 CAPACITY_BOUND ——
// 而那一档的物理含义与 ≤98% 完全相同（吞吐 = 需求，加设备/缩节拍都不提升吞吐）。
// 下面三组断言正是那个缺口的三点：98% / 99.2% / 100% 必须都判"需求受限"，
// 而 101% 必须判"产能受限"。**少了中间那条就退回旧口径**（反向自证见 §4c）。
const cap = 42.353;
const bound200 = demandBound({ demandPerHour: 20, lineCapacityPerHour: cap, throughputPerHour: 20 });
ok(bound200.available === true && bound200.bound === true, '需求 20 < 产能 42.35 ⇒ 判为需求受限');
ok(bound200.reason === 'DEMAND_BELOW_CAPACITY', '受限原因写明 DEMAND_BELOW_CAPACITY');
ok(bound200.throughputPerHour === 20, '受限时吞吐取实际值（20），供摘要点名根因');
const atCap = demandBound({ demandPerHour: cap, lineCapacityPerHour: cap, throughputPerHour: cap });
ok(atCap.bound === false, '需求恰好等于产能（吞吐跑满）⇒ **不**算受限（满负荷是最贴近真实瓶颈的工作点）');
// R1 的核心三条：98% / 99.2% / 50% 都必须受限
for (const [ratio, label] of [[0.98, '98%'], [0.992, '99.2%（M2 实证缺口点）'], [0.5, '50%']]) {
  const d = demandBound({ demandPerHour: cap * ratio, lineCapacityPerHour: cap, throughputPerHour: cap * ratio });
  ok(d.bound === true && d.reason === 'DEMAND_BELOW_CAPACITY',
    `需求 = 产能的 ${label} ⇒ 判需求受限（吞吐被需求封顶，产能类情景必然同值）`,
    `bound=${d.bound} reason=${d.reason} util=${d.utilization && d.utilization.toFixed(4)}`);
}
const over = demandBound({ demandPerHour: 200, lineCapacityPerHour: cap, throughputPerHour: cap });
ok(over.bound === false && over.reason === 'CAPACITY_BOUND', '需求超产能 ⇒ 产能受限（吞吐跑满产能）');
ok(demandBound(null).available === false, '缺基线 ⇒ available=false，不判"未受限"');
ok(demandBound({ demandPerHour: 10, lineCapacityPerHour: 0 }).available === false, '产能为 0 ⇒ 不判受限（除零显式降级）');
// 缺 throughputPerHour 时按 min(需求, 产能) 兜底（老调用方兼容），且兜底只此一处
ok(demandBound({ demandPerHour: cap * 0.99, lineCapacityPerHour: cap }).bound === true,
  '未给 throughputPerHour 时按 min(需求, 产能) 兜底，仍判需求受限');

// ---------------------------------------------------------------------------
// 3. 产品真实基线：三个情景必须个个可区分（本轮主体判据）
// ---------------------------------------------------------------------------
console.log('\n[3] 产品基线 × 三情景');
// 基线从产品源码解析，而不是在本文件里重抄一份 —— 手抄会掩盖"产品改了守卫没改"。
const baselineMatch = /const WHATIF_BASELINE = (\{[\s\S]*?\n\});/.exec(bootSrc);
ok(Boolean(baselineMatch), '能从 dt-boot.js 解析出 WHATIF_BASELINE');
if (!baselineMatch) {
  console.error('[test-what-if-scenarios] 无法解析基线，后续判据无法执行');
  process.exit(1);
}
// eslint-disable-next-line no-new-func
const PRODUCT_BASELINE = new Function(`return (${baselineMatch[1]});`)();
const scenMatch = /const WHATIF_SCENARIOS = (\[[\s\S]*?\n\]);/.exec(bootSrc);
ok(Boolean(scenMatch), '能从 dt-boot.js 解析出 WHATIF_SCENARIOS');
// eslint-disable-next-line no-new-func
const PRODUCT_SCENARIOS = scenMatch ? new Function(`return (${scenMatch[1]});`)() : [];

ok(PRODUCT_SCENARIOS.length >= 3, `情景目录至少 3 项（实得 ${PRODUCT_SCENARIOS.length}）`);
const audit = auditScenarios(runWhatIf, PRODUCT_BASELINE, PRODUCT_SCENARIOS);
// 判红口径：**产能/换型类**情景必须全部可区分；缓冲情景因模型缺陷（见 [6] 段）单独登记，
// 不并入本条 —— 但也**不得**被静默忽略，下面另有它的专门断言。
const CAPACITY_SCENARIO_IDS = ['add-furnace', 'changeover-fast'];
const capacityRows = audit.rows.filter((r) => CAPACITY_SCENARIO_IDS.includes(r.id));
ok(capacityRows.length === CAPACITY_SCENARIO_IDS.length, `产能/换型类情景齐备（${capacityRows.length}/${CAPACITY_SCENARIO_IDS.length}）`);
ok(capacityRows.every((r) => r.distinguishable === true), '产能/换型类情景全部与基线可区分', describeAudit(audit));
ok(audit.bound && audit.bound.bound === false, '产品基线落在产能受限区间（不再需求受限）',
  `需求 ${audit.bound && audit.bound.demandPerHour} / 产能 ${audit.bound && audit.bound.lineCapacityPerHour}`);

// 逐情景精确核对差量（数字来自产品同一份纯函数，不是本文件手算）
const rows = new Map(audit.rows.map((r) => [r.id, r]));
const furnace = rows.get('add-furnace');
ok(Boolean(furnace) && furnace.distinguishable === true, '钢化炉 +1 与基线可区分');
ok(Boolean(furnace) && Math.abs(furnace.throughputPct - 41.67) < 0.05, '钢化炉 +1 吞吐 +41.67%（钢化 85s→双炉 60 片/小时）',
  `pct=${furnace && furnace.throughputPct}`);
const chgScenario = runWhatIf({ baseline: PRODUCT_BASELINE, changes: PRODUCT_SCENARIOS.find((x) => x.id === 'changeover-fast').changes });
const chgExpectedWaitAbs = chgScenario.scenario.waitSec - runWhatIf({ baseline: PRODUCT_BASELINE, changes: [] }).scenario.waitSec;
const chg = rows.get('changeover-fast');
ok(Boolean(chg) && chg.distinguishable === true, '换型 -20% 与基线可区分');
// DT-408 换据：切割机入口缓冲 2 片已进产品基线，切割站等待口径由 180s 变 60s ⇒ 等待差量
// 从 −750s 变为 −438s（−690s 切割 + 252s 上游传递）。断言改为**与产品同一份纯函数反算**
// 得出的差值，而不是写死一个历史数字 —— 写死会让改了基线不知道，反算则永远同源。
ok(Boolean(chg) && Math.abs(chg.waitAbs - (chgExpectedWaitAbs)) < 0.5, `换型 -20% 等待 ${chgExpectedWaitAbs}s（切割提速后排队缩短，含缓冲口径）`,
  `waitAbs=${chg && chg.waitAbs}`);

// 参数对照：基线数字必须与工艺链真实节拍一致（M4：断言须含参数对照）
const tempo = PRODUCT_BASELINE.stations.find((s) => s.stationId === 'TEMPERING');
ok(Boolean(tempo) && tempo.cycleSec === 85, '钢化节拍 85s 与 process-params 的 5mm 基准一致（U-05 口径）');
const lineCap = 3600 / tempo.cycleSec;
// 容差 1e-6 不够：模块按 3 位小数取整（42.353 vs 42.352941…），差 5.9e-5 —— 属我自己的 oracle 错。
ok(Math.abs((audit.bound && audit.bound.lineCapacityPerHour) - lineCap) < 1e-3, `线产能 = 3600/85 ≈ ${lineCap.toFixed(2)} 片/小时（模块取 3 位小数）`,
  `实测 ${audit.bound && audit.bound.lineCapacityPerHour}`);

// ---------------------------------------------------------------------------
// 4. 反向自证：换回旧基线（需求 20）必须判红 —— 证明判据不是恒绿
// ---------------------------------------------------------------------------
console.log('\n[4] 反向自证');
const OLD_BASELINE = JSON.parse(JSON.stringify(PRODUCT_BASELINE));
OLD_BASELINE.orders = [{ orderId: 'DEMO', quantity: 20 }];
const oldAudit = auditScenarios(runWhatIf, OLD_BASELINE, PRODUCT_SCENARIOS);
ok(oldAudit.ok === false, '旧基线（需求 20）下台账必须判红');
ok(oldAudit.indistinguishable.length === 3, `旧基线三情景全部同值（实得 ${oldAudit.indistinguishable.length}/3）`);
ok(oldAudit.bound && oldAudit.bound.bound === true, '旧基线被识别为需求受限，原因可读');
ok(/需求受限/.test(describeAudit(oldAudit)), '旧基线的中文摘要点明"需求受限"而不是含糊说"有问题"');

// 空集合不得默认通过（纪律 D）
const emptyAudit = auditScenarios(runWhatIf, PRODUCT_BASELINE, []);
ok(emptyAudit.ok === false && emptyAudit.reason === 'NO_SCENARIOS', '空情景集合 ⇒ ok=false（不默认通过）');
ok(/无数据/.test(describeAudit(emptyAudit)), '空台账的中文摘要说"无数据"而不是"全部可区分"');

// 非法情景项不得静默跳过
const badAudit = auditScenarios(runWhatIf, PRODUCT_BASELINE, [{ id: 'bad', label: '坏情景' }]);
ok(badAudit.ok === false && badAudit.rows[0].reason === 'SCENARIO_INVALID', '缺 changes 的情景判 SCENARIO_INVALID 而非静默略过');
ok(auditScenarios(null, PRODUCT_BASELINE, PRODUCT_SCENARIOS).ok === false, '缺 runWhatIf 时显式判红');

// ---------------------------------------------------------------------------
// 5. scenarioResolution 自身
// ---------------------------------------------------------------------------
console.log('\n[5] 可分辨判定');
const same = runWhatIf({ baseline: PRODUCT_BASELINE, changes: [] });
const sameRes = scenarioResolution(same);
ok(sameRes.ok === true && sameRes.distinguishable === false, '与自身比较必须判"不可区分"');
ok(sameRes.readings.throughput.reason === 'FLAT', '自身比较的吞吐读数为 FLAT');
ok(scenarioResolution(null).ok === false, '缺结果 ⇒ ok=false');
const oneSide = scenarioResolution({ delta: { throughputPerHour: { abs: 0, pct: 0 }, waitSec: { abs: -12, pct: -3 } } });
ok(oneSide.distinguishable === true, '只有等待动了也算可区分（任一读数动即成立）');
const noneMoved = scenarioResolution({ delta: { throughputPerHour: { abs: 0, pct: 0 }, waitSec: { abs: 0, pct: 0 } } });
ok(noneMoved.distinguishable === false && noneMoved.reason === 'SAME_AS_BASELINE', '两读数都不动 ⇒ SAME_AS_BASELINE');

// ---------------------------------------------------------------------------
// 6. 已知遗留：setBuffer 对任何读数零影响（模型缺陷，本轮不改口径，必须登记且可复核）
// ---------------------------------------------------------------------------
console.log('\n[6] 已登记的模型遗留（不是本轮修好的东西）');
const nilBuf = runWhatIf({ baseline: PRODUCT_BASELINE, changes: [] });
const setBuf = runWhatIf({ baseline: PRODUCT_BASELINE, changes: [{ op: 'setBuffer', stationId: 'WASHING', buffer: 6 }] });
ok(setBuf.scenario.throughputPerHour === nilBuf.scenario.throughputPerHour
  && setBuf.scenario.waitSec === nilBuf.scenario.waitSec,
  '取证：setBuffer 对吞吐与等待均为零影响（脚本 test-what-if 的 51 条只验了它"被记录"，没验"有影响"）');
const bufRow = rows.get('buffer-plus');
ok(Boolean(bufRow) && bufRow.distinguishable === false, '缓冲情景在台账中如实标为"与基线同值"（不隐瞒）');
// 摘要必须**点名**那个同值的情景，而不是只报一个"2/3"让人去猜 —— 这才是"说清楚"。
ok(/buffer-plus|清洗缓冲/.test(describeAudit(audit)) === true, '中文摘要点名同值情景（不藏进统计数字里）',
  describeAudit(audit));
ok(audit.ok === false, `台账整体 ok=false（存在同值情景时不得报整体通过）`, describeAudit(audit));

// ---------------------------------------------------------------------------
// 7. 等待原因中文标签必须覆盖 DES 的全部原因码（真机截图抓到的界面缺陷）
// ---------------------------------------------------------------------------
// 2026-12-07 真机截图里「前三等待原因」显示出 `BRANCH_UNKNOWN_TYPE` 英文串 ——
// 因为 dt-boot 的兜底是 `REASON_LABELS[code] || code`，DT-111 新加的分支原因码没配中文。
// 判据：DES_REASONS ∪ BRANCH_REASONS 的每一个码，REASON_LABELS 里都必须有中文值，
// 且值里不得含 ASCII 字母（否则"中文标签"其实还是英文）。
console.log('\n[7] 等待原因中文标签');
const { DES_REASONS, BRANCH_REASONS } = await import('../src/factory-twin/des-runner.js');
const labelsMatch = /const REASON_LABELS = (\{[\s\S]*?\n\});/.exec(bootSrc);
ok(Boolean(labelsMatch), '能从 dt-boot.js 解析出 REASON_LABELS');
if (labelsMatch) {
  // eslint-disable-next-line no-new-func
  const RL = new Function(`return (${labelsMatch[1]});`)();
  const allCodes = new Set([
    ...Object.values(DES_REASONS || {}),
    ...Object.values(BRANCH_REASONS || {}),
    // 旧状态机口径（legacyReasonTop）也要覆盖
    'CAPACITY',
  ]);
  ok(allCodes.size >= 15, `DES 原因码全集非空（实得 ${allCodes.size} 个）`);
  const missing = [...allCodes].filter((code) => typeof RL[code] !== 'string' || RL[code].length === 0);
  ok(missing.length === 0, '每个 DES 原因码都有中文标签（漏一个面板就会显英文码）', missing.join(',') || '全覆盖');
  const asciiInLabel = Object.entries(RL).filter(([, v]) => /[A-Za-z]/.test(String(v)));
  ok(asciiInLabel.length === 0, '标签值不含 ASCII 字母（界面文本全中文）',
    asciiInLabel.map(([k]) => k).join(',') || '全部中文');
  ok(RL.BRANCH_UNKNOWN_TYPE && /未声明/.test(RL.BRANCH_UNKNOWN_TYPE), 'BRANCH_UNKNOWN_TYPE 已配中文（本轮真机截图缺陷）');
  // 反向自证：把某个码的标签删掉，必须被 missing 抓出来
  const probe = { ...RL };
  delete probe.BRANCH_UNKNOWN_TYPE;
  const probeMissing = [...allCodes].filter((c) => typeof probe[c] !== 'string');
  ok(probeMissing.includes('BRANCH_UNKNOWN_TYPE'), '反向自证：删掉一个标签即被判为缺失');
}

// ---------------------------------------------------------------------------
// 8. 台账过期检测（M2 2026-12-07 R3）
// 攻击面：WHATIF_BASELINE 是 const（只锁引用）且原样挂到 window.__DT_OPS__.whatIfBaseline，
// 任何拿到钩子的代码改 orders[0].quantity 都会让面板继续显示 boot 时的旧台账 —— 实测已复现。
// 这里不跑浏览器，直接对 dt-boot 源码取三件事：
//   ① boot 时确实算了基线指纹（否则无从发现变更）；
//   ② 指纹覆盖影响结论的字段（需求 + 各工位机台/节拍/缓冲），否则改了也发现不了；
//   ③ 指纹不一致时**返回 STALE_BASELINE 且 rows 为空**，而不是把旧结论当新结论。
// ---------------------------------------------------------------------------
console.log('\n[8] 台账过期检测');
// 从源码里按花括号配平取一个函数体（与 test-dt405-source-label 同实现）。
function sliceFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return null;
  let depth = 0;
  let begun = false;
  for (let i = start; i < src.length; i += 1) {
    if (src[i] === '{') { depth += 1; begun = true; }
    else if (src[i] === '}') {
      depth -= 1;
      if (begun && depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}
const auditFn = sliceFn(bootSrc, 'buildScenarioAudit');
ok(auditFn !== null, '能从 dt-boot.js 取到 buildScenarioAudit');
ok(/const BASELINE_FINGERPRINT = fingerprintOf\(WHATIF_BASELINE\)/.test(bootSrc),
  'boot 时对 WHATIF_BASELINE 记指纹（不记就无法发现变更）');
const fpFn = sliceFn(bootSrc, 'fingerprintOf');
ok(fpFn !== null, '存在 fingerprintOf');
const fpDecl = fpFn || '';
ok(/orders\.map/.test(fpDecl) && /quantity/.test(fpDecl),
  '指纹覆盖订单需求（quantity）—— 只覆盖 horizonSec 会漏掉最常见的改写点');
ok(/stations\.map/.test(fpDecl) && /cycleSec/.test(fpDecl) && /machines/.test(fpDecl),
  '指纹覆盖各工位机台数与节拍（改节拍同样让台账过期）');
ok(/buffer/.test(fpDecl), '指纹覆盖缓冲（setBuffer 类改写同样让台账过期）');
ok(/fingerprintOf\(WHATIF_BASELINE\)\s*!==\s*BASELINE_FINGERPRINT/.test(auditFn || ''),
  'buildScenarioAudit 每轮比对指纹（只在 boot 记、不比对等于没做）');
ok(/STALE_BASELINE/.test(auditFn || ''), '指纹不一致时显式报 STALE_BASELINE（不静默返回旧结论）');
// 关键：过期分支必须 rows: []，否则面板会拿旧行渲染成"可区分"。
const staleBranch = /STALE_BASELINE[\s\S]{0,400}?rows:\s*\[\]/.test(auditFn || '');
ok(staleBranch, '过期分支返回 rows: []（有行就会被面板当成有效台账）');
// 反向自证：把"过期就返回旧结论"写成变异体，上面的 staleBranch 必须抓不到 → 于是另判端口径：
const mutantFn = (auditFn || '').replace(/return\s*\{[\s\S]*?STALE_BASELINE[\s\S]*?rows:\s*\[\][\s\S]*?\};/, 'return auditScenarios(runWhatIf, WHATIF_BASELINE, WHATIF_SCENARIOS);');
ok(mutantFn !== auditFn && !/STALE_BASELINE[\s\S]{0,400}?rows:\s*\[\]/.test(mutantFn),
  '反向自证：改成"过期也返回旧台账"后本条判据必红（判据非恒真）');
// 面板侧：过期时文案必须说"基线已变更"，不能笼统"待求值"（后者会被读成"还没算"）。
ok(/STALE_BASELINE/.test(panelSrc) && /基线已变更/.test(panelSrc),
  '面板对 STALE_BASELINE 有专属中文文案（不得与"待求值"混为一谈）');
// 钩子暴露的引用必须仍是那个未冻结对象 —— 若将来改了结构（例如换结构克隆），
// 本条会红，提示同步改"过期检测"的口径（防止注释与实现漂移）。
ok(/__DT_OPS__\.whatIfBaseline = WHATIF_BASELINE/.test(bootSrc),
  '钩子仍挂同一引用 ⇒ 指纹检测是当前唯一防线（若改为克隆/冻结，须同步改口径）');

console.log(`\n[test-what-if-scenarios] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);