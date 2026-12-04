// DT-409/410 验收判定守卫：G0~G11 硬门禁、blocker 码、条件通过、未验证项、fail-closed、变异体。
// 纯 Node 运行：node scripts/test-acceptance.mjs
// 判据来源：docs/digital-twin-leapfrog/README.md 第 7 节闸门表、04 文档第 9/10/11 节与第 16 节验收清单、
// 06 文档 DT-410（通过/条件通过/失败明确）。
import { evaluateAcceptance, ACCEPTANCE_CODES, ACCEPTANCE_TARGETS, GATE_IDS } from '../src/twin/acceptance.js';
import { createScorecard } from '../src/twin/scorecard.js';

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

// 全绿证据包：所有必过闸门通过、评分卡过门禁、性能可比、视觉达标且做了反向自证、用户任务达标。
const passGates = () => ({
  G0: 'pass', G1: 'pass', G2: 'pass', G3: 'pass', G4: 'pass', G5: 'pass',
  G6: 'pass', G7: 'pass', G8: 'pass', G9: 'pass', G10: 'pass', G11: 'pass',
});
const passScorecard = () => ({ releaseGate: true, blockerCodes: [] });
const passPerformance = () => ({ conclusive: true, lowResolution: false, budgetExceeded: false });
const passVisual = () => ({
  reviewerCount: 6,
  medianGain: 2.5,
  preferenceRate: 0.85,
  discriminating: true,
  semanticRegression: false,
});
const passUserTasks = () => ({
  bottleneckFindSec: 22,
  whatIfClicks: 3,
  sourceRecognitionRate: 1,
  successRate: 0.95,
});
const fullPass = () => ({
  gates: passGates(),
  scorecard: passScorecard(),
  performance: passPerformance(),
  visual: passVisual(),
  userTasks: passUserTasks(),
});
const withPatch = (patch) => Object.assign(fullPass(), patch);
const codesOf = (result) => result.blockerCodes;

console.log('[test-acceptance] 全绿与闸门表');
const all = evaluateAcceptance(fullPass());
ok(all.status === 'pass' && all.ok === true, '全部达标时结论为通过', `status=${all.status}`);
ok(all.releaseReady === true, '通过时 releaseReady 为 true');
ok(all.gates.length === 12, '输出 G0~G11 共 12 个闸门', `count=${all.gates.length}`);
ok(all.gates.map((row) => row.id).join(',') === GATE_IDS.join(','), '闸门顺序与 GATE_IDS 一致');
ok(all.blockers.length === 0 && all.unverifiedCount === 0, '通过时没有阻断与未验证项');
ok(all.summary.includes('通过'), '中文结论文案包含结论词', all.summary);

console.log('[test-acceptance] 必过闸门 fail-closed');
const missingGate = evaluateAcceptance(withPatch({ gates: { ...passGates(), G3: undefined } }));
ok(missingGate.status === 'fail', '必过闸门缺结果判失败');
ok(codesOf(missingGate).includes(ACCEPTANCE_CODES.GATE_REQUIRED_MISSING), '给出 GATE_REQUIRED_MISSING');
const skippedGate = evaluateAcceptance(withPatch({ gates: { ...passGates(), G4: 'skipped' } }));
ok(codesOf(skippedGate).includes(ACCEPTANCE_CODES.GATE_REQUIRED_SKIPPED), '必过闸门被跳过给 GATE_REQUIRED_SKIPPED');
ok(skippedGate.status === 'fail', '必过闸门跳过不允许算通过');
const failedGate = evaluateAcceptance(withPatch({ gates: { ...passGates(), G5: 'fail' } }));
ok(codesOf(failedGate).includes(ACCEPTANCE_CODES.GATE_FAILED), '闸门失败给 GATE_FAILED');
ok(failedGate.gateFailures.includes('G5'), 'gateFailures 列出失败闸门');
const inconclusiveGate = evaluateAcceptance(withPatch({ gates: { ...passGates(), G7: 'inconclusive' } }));
ok(codesOf(inconclusiveGate).includes(ACCEPTANCE_CODES.GATE_INCONCLUSIVE), '不确定闸门给 GATE_INCONCLUSIVE');
ok(inconclusiveGate.status === 'fail', '不确定不等于通过（fail-closed）');

console.log('[test-acceptance] 可选闸门与条件通过');
const optionalSkipped = evaluateAcceptance(withPatch({ gates: { ...passGates(), G6: 'skipped', G9: 'skipped' } }));
ok(optionalSkipped.status === 'conditional', '可选闸门跳过时降为条件通过', `status=${optionalSkipped.status}`);
ok(optionalSkipped.unverifiedCount === 2, '未验证项如实计数', `count=${optionalSkipped.unverifiedCount}`);
ok(optionalSkipped.conditions.some((text) => text.includes('G9')), '附加条件点名待补跑的闸门');
ok(optionalSkipped.blockers.every((item) => item.severity !== 'blocker'), '可选闸门跳过不产生硬阻断');
ok(optionalSkipped.summary.includes('条件通过'), '条件通过文案明确', optionalSkipped.summary.slice(0, 20));

console.log('[test-acceptance] 评分卡证据');
const noScorecard = evaluateAcceptance(withPatch({ scorecard: undefined }));
ok(codesOf(noScorecard).includes(ACCEPTANCE_CODES.SCORECARD_MISSING), '缺评分卡给 SCORECARD_MISSING');
ok(noScorecard.status === 'fail', '缺评分卡判失败');
const blockedScorecard = evaluateAcceptance(withPatch({
  scorecard: { releaseGate: false, blockerCodes: ['P1_OPEN', 'TOTAL_SCORE_BELOW_MIN'] },
}));
ok(codesOf(blockedScorecard).includes(ACCEPTANCE_CODES.SCORECARD_BLOCKED), '评分卡未过门禁给 SCORECARD_BLOCKED');
ok(
  blockedScorecard.blockers.find((item) => item.code === ACCEPTANCE_CODES.SCORECARD_BLOCKED).scorecardBlockerCodes.length === 2,
  '透传评分卡底层阻断码便于定位',
);
// 裸评分卡：走 scorecard.js 的真实门禁，验证不是"传了对象就算过"。
const rawUnits = [{
  unitId: 'temper-line',
  scores: {
    provenance: { maturity: 3, confidence: 1 },
    geometry: { maturity: 3, confidence: 1 },
    process: { maturity: 3, confidence: 1 },
    causality: { maturity: 3, confidence: 1 },
    dataTruth: { maturity: 3, confidence: 1 },
    visual: { maturity: 3, confidence: 1 },
  },
}];
const goodChecks = {
  keyParametersProvenanced: true,
  criteriaIndependent: true,
  baselineDriftExplained: true,
  demoCompressionDisclosed: true,
  realDataFallbackDisclosed: true,
  openP1Count: 0,
};
const rawPass = evaluateAcceptance(withPatch({
  scorecard: createScorecard({ units: rawUnits }),
  scorecardChecks: goodChecks,
}));
ok(rawPass.checks.scorecard.releaseGate === true, '裸评分卡按评分卡门禁自动判定（通过）');
const rawFail = evaluateAcceptance(withPatch({
  scorecard: createScorecard({ units: rawUnits }),
  scorecardChecks: { ...goodChecks, openP1Count: 2 },
}));
ok(rawFail.checks.scorecard.releaseGate === false && rawFail.status === 'fail', '裸评分卡 P1 未关闭时判失败');

console.log('[test-acceptance] 性能证据');
ok(codesOf(evaluateAcceptance(withPatch({ performance: undefined }))).includes(ACCEPTANCE_CODES.PERF_MISSING), '缺性能实验给 PERF_MISSING');
ok(
  codesOf(evaluateAcceptance(withPatch({ performance: { conclusive: true, budgetExceeded: true } }))).includes(ACCEPTANCE_CODES.PERF_BUDGET_EXCEEDED),
  '超预算给 PERF_BUDGET_EXCEEDED',
);
const perfFlaky = evaluateAcceptance(withPatch({ performance: { conclusive: false, budgetExceeded: false } }));
ok(codesOf(perfFlaky).includes(ACCEPTANCE_CODES.PERF_INCONCLUSIVE), '不可分辨给 PERF_INCONCLUSIVE');
ok(perfFlaky.status === 'conditional', '不可分辨只降为条件通过');
ok(perfFlaky.conditions.some((text) => text.includes('噪声')), '附加条件要求重跑压低噪声');
const perfLowRes = evaluateAcceptance(withPatch({ performance: { conclusive: true, lowResolution: true } }));
ok(codesOf(perfLowRes).includes(ACCEPTANCE_CODES.PERF_INCONCLUSIVE), '低分辨力同样计入不可判定');

console.log('[test-acceptance] 视觉盲评证据');
ok(codesOf(evaluateAcceptance(withPatch({ visual: undefined }))).includes(ACCEPTANCE_CODES.VISUAL_MISSING), '缺视觉盲评给 VISUAL_MISSING');
ok(
  codesOf(evaluateAcceptance(withPatch({ visual: { ...passVisual(), reviewerCount: 4 } }))).includes(ACCEPTANCE_CODES.VISUAL_SAMPLE_SMALL),
  '评审不足 5 人给 VISUAL_SAMPLE_SMALL',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ visual: { ...passVisual(), medianGain: 1.5 } }))).includes(ACCEPTANCE_CODES.VISUAL_MEDIAN_BELOW_TARGET),
  '中位数提升不足 2 分给 VISUAL_MEDIAN_BELOW_TARGET',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ visual: { ...passVisual(), preferenceRate: 0.7 } }))).includes(ACCEPTANCE_CODES.VISUAL_PREFERENCE_BELOW_TARGET),
  '偏好率不足 80% 给 VISUAL_PREFERENCE_BELOW_TARGET',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ visual: { ...passVisual(), discriminating: undefined } }))).includes(ACCEPTANCE_CODES.VISUAL_NO_DISCRIMINATION),
  '缺反向自证给 VISUAL_NO_DISCRIMINATION',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ visual: { ...passVisual(), discriminating: false } }))).includes(ACCEPTANCE_CODES.VISUAL_NO_DISCRIMINATION),
  '反向自证失败同样阻断',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ visual: { ...passVisual(), semanticRegression: true } }))).includes(ACCEPTANCE_CODES.VISUAL_SEMANTIC_REGRESSION),
  '语义回退给 VISUAL_SEMANTIC_REGRESSION',
);
ok(
  evaluateAcceptance(withPatch({ visual: { ...passVisual(), medianGain: 2 } })).status === 'pass',
  '中位数恰好等于 2 分算达标（边界）',
);

console.log('[test-acceptance] 用户任务证据');
ok(codesOf(evaluateAcceptance(withPatch({ userTasks: undefined }))).includes(ACCEPTANCE_CODES.USER_TASKS_MISSING), '缺用户任务给 USER_TASKS_MISSING');
ok(
  codesOf(evaluateAcceptance(withPatch({ userTasks: { ...passUserTasks(), bottleneckFindSec: 31 } }))).includes(ACCEPTANCE_CODES.USER_TASK_TIME_EXCEEDED),
  '找瓶颈超过 30 秒给 USER_TASK_TIME_EXCEEDED',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ userTasks: { ...passUserTasks(), whatIfClicks: 4 } }))).includes(ACCEPTANCE_CODES.USER_TASK_CLICKS_EXCEEDED),
  'What-if 超过 3 次点击给 USER_TASK_CLICKS_EXCEEDED',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ userTasks: { ...passUserTasks(), sourceRecognitionRate: 0.9 } }))).includes(ACCEPTANCE_CODES.USER_TASK_SOURCE_UNRECOGNIZED),
  '来源辨认率不足 100% 给 USER_TASK_SOURCE_UNRECOGNIZED',
);
ok(
  codesOf(evaluateAcceptance(withPatch({ userTasks: { ...passUserTasks(), successRate: 0.8 } }))).includes(ACCEPTANCE_CODES.USER_TASK_SUCCESS_RATE_LOW),
  '成功率低于 90% 给 USER_TASK_SUCCESS_RATE_LOW',
);
ok(
  evaluateAcceptance(withPatch({ userTasks: { ...passUserTasks(), bottleneckFindSec: 30, whatIfClicks: 3 } })).status === 'pass',
  '30 秒 / 3 次点击恰好达标算通过（边界）',
);

console.log('[test-acceptance] 空输入与去重');
const blank = evaluateAcceptance({});
ok(blank.status === 'fail', '空输入判失败（fail-closed）');
ok(blank.blockerCodes.length >= 5, '空输入暴露全部缺失类型', blank.blockerCodes.join(','));
ok(new Set(blank.blockerCodes).size === blank.blockerCodes.length, 'blockerCodes 无重复');
ok(blank.gates.every((row) => row.status === 'missing'), '未提供的闸门标 missing 而不是 pass');
ok(blank.summary.includes('失败'), '失败文案明确', blank.summary.slice(0, 16));

const duplicated = evaluateAcceptance(withPatch({
  gates: [{ id: 'G3', status: 'fail' }, { id: 'G3', status: 'pass' }],
}));
ok(codesOf(duplicated).includes(ACCEPTANCE_CODES.GATE_FAILED), '同一闸门重复声明时保留第一条（失败不被打扮成通过）');

const customTargets = evaluateAcceptance(withPatch({
  targets: { whatIfClicks: 5 },
  userTasks: { ...passUserTasks(), whatIfClicks: 5 },
}));
ok(customTargets.status === 'pass', '目标值可覆盖且生效', `targets=${customTargets.targets.whatIfClicks}`);
ok(ACCEPTANCE_TARGETS.whatIfClicks === 3, '默认目标仍是 3 次点击（未被就地改写）');

// 变异体反证：如果谁把"缺省算通过"写进实现，下面的不变量会立刻失效。
const failClosedInvariant = (result) => result.gates.every((row) => row.status !== 'missing' || row.ok === false);
ok(failClosedInvariant(blank) === true, '不变量：missing 闸门绝不 ok（真实结果）');
ok(
  failClosedInvariant({ gates: [{ id: 'G0', status: 'missing', ok: true }] }) === false,
  '变异体：伪造 missing 闸门为 ok 会被不变量抓住',
);

console.log('');
console.log(`[test-acceptance] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
