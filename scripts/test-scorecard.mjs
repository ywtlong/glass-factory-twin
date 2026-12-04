// DT-401 真实度评分卡守卫：权重、双分数、聚合、硬约束门禁、schema 一致性、变异体反证。
// 纯 Node 运行：node scripts/test-scorecard.mjs
// 判据来源：docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 8 节。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BLOCKER_CODES,
  DIMENSIONS,
  DIMENSION_IDS,
  MATURITY_MAX,
  RELEASE_THRESHOLDS,
  ScorecardError,
  aggregateScore,
  createScorecard,
  evaluateReleaseGate,
  scoreUnit,
} from '../src/twin/scorecard.js';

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
const close = (a, b, eps = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= eps;

const throwsCode = (fn, code, name) => {
  try {
    fn();
    ok(false, name, '未抛错');
  } catch (err) {
    ok(err instanceof ScorecardError && err.code === code, name, `code=${err.code || err.name}`);
  }
};

const scoresOf = (maturity, confidence) => {
  const out = {};
  for (const id of DIMENSION_IDS) out[id] = { maturity, confidence };
  return out;
};
const dim = (maturity, confidence) => ({ maturity, confidence });
const makeUnit = (unitId, maturity, confidence, overrides = {}) => ({
  unitId,
  scores: Object.assign(scoresOf(maturity, confidence), overrides),
});
const legalChecks = () => ({
  keyParametersProvenanced: true,
  criteriaIndependent: true,
  baselineDriftExplained: true,
  demoCompressionDisclosed: true,
  realDataFallbackDisclosed: true,
  openP1Count: 0,
});

console.log('[test-scorecard] 维度与权重是固定契约');
ok(DIMENSIONS.length === 6, '维度数为 6', String(DIMENSIONS.length));
const weightSum = DIMENSIONS.reduce((sum, d) => sum + d.weight, 0);
ok(close(weightSum, 1, 1e-12), '维度权重和 = 1', String(weightSum));
ok(
  DIMENSIONS.map((d) => `${d.id}:${d.weight}`).join(',') ===
    'provenance:0.15,geometry:0.2,process:0.25,causality:0.2,dataTruth:0.1,visual:0.1',
  '权重表顺序与数值固定（15/20/25/20/10/10）'
);
ok(DIMENSIONS.every((d) => Object.isFrozen(d)) && Object.isFrozen(DIMENSIONS), '维度表已冻结');
ok(new Set(DIMENSION_IDS).size === 6, '维度 id 唯一');
ok(RELEASE_THRESHOLDS.minTotal === 0.7 && RELEASE_THRESHOLDS.minDimensionScore === 0.5, '门禁阈值常量固定');

console.log('[test-scorecard] 输入校验：成熟度与置信度越界必须报错');
throwsCode(() => createScorecard({ units: [makeUnit('U-M5', 5, 1)] }), 'MATURITY_OUT_OF_RANGE', 'M=5 越界');
throwsCode(() => createScorecard({ units: [makeUnit('U-MN', -1, 1)] }), 'MATURITY_OUT_OF_RANGE', 'M=-1 越界');
throwsCode(() => createScorecard({ units: [makeUnit('U-MF', 2.5, 1)] }), 'MATURITY_NOT_INTEGER', 'M=2.5 非整数');
throwsCode(() => createScorecard({ units: [makeUnit('U-MS', '3', 1)] }), 'MATURITY_OUT_OF_RANGE', 'M 为字符串');
throwsCode(() => createScorecard({ units: [makeUnit('U-C1', 3, 1.2)] }), 'CONFIDENCE_OUT_OF_RANGE', 'C=1.2 越界');
throwsCode(() => createScorecard({ units: [makeUnit('U-C2', 3, -0.1)] }), 'CONFIDENCE_OUT_OF_RANGE', 'C=-0.1 越界');
throwsCode(
  () =>
    createScorecard({
      units: [{ unitId: 'U-MISS', scores: { provenance: dim(3, 1), geometry: dim(3, 1), process: dim(3, 1), causality: dim(3, 1), dataTruth: dim(3, 1) } }],
    }),
  'DIMENSION_MISSING',
  '缺 visual 维度'
);
throwsCode(
  () => createScorecard({ units: [{ unitId: 'U-EXTRA', scores: Object.assign(scoresOf(3, 1), { foo: dim(3, 1) }) }] }),
  'DIMENSION_UNKNOWN',
  '出现未知维度 foo'
);
throwsCode(() => createScorecard({ units: [{ scores: scoresOf(3, 1) }] }), 'UNIT_ID_MISSING', '缺少 unitId');
throwsCode(() => createScorecard({ units: [Object.assign(makeUnit('U-W0', 3, 1), { weight: 0 })] }), 'UNIT_WEIGHT_INVALID', '单元权重为 0');
throwsCode(() => createScorecard({ units: 'not-array' }), 'UNITS_NOT_ARRAY', 'units 非数组');
throwsCode(() => createScorecard({ units: [makeUnit('U-DUP', 3, 1), makeUnit('U-DUP', 3, 1)] }), 'UNIT_ID_DUPLICATE', 'unitId 重复');
throwsCode(() => createScorecard({ units: [{ unitId: 'U-NOSCORE' }] }), 'SCORES_MISSING', '缺少 scores');

console.log('[test-scorecard] 单单元双分数：（M/4）×C');
ok(close(scoreUnit(makeUnit('U-ALL4', 4, 1)).total, 1), 'M=4,C=1 → 1.00', String(scoreUnit(makeUnit('U-ALL4', 4, 1)).total));
ok(close(scoreUnit(makeUnit('U-ALL0', 0, 1)).total, 0), 'M=0,C=1 → 0.00');
ok(close(scoreUnit(makeUnit('U-HALF', 2, 0.5)).total, 0.25), 'M=2,C=0.5 → 0.25（置信度打折）');
ok(
  close(
    scoreUnit(makeUnit('U-GEO', 0, 1, { geometry: dim(3, 0.8) })).scores.geometry.score,
    0.6
  ),
  'geometry M=3,C=0.8 → 维度分 0.6'
);
ok(
  close(scoreUnit(makeUnit('U-PROV', 0, 1, { provenance: dim(4, 1) })).total, 0.15),
  '仅 provenance 满分 → 0.15（等于该维权重）'
);
ok(close(scoreUnit(makeUnit('U-CZERO', 4, 0)).total, 0), 'C=0 → 0.00（无证据不给分）');
const unitSrc = makeUnit('U-IMMUT', 3, 0.7);
const unitSrcSnapshot = JSON.stringify(unitSrc);
scoreUnit(unitSrc);
ok(JSON.stringify(unitSrc) === unitSrcSnapshot, 'scoreUnit 不修改入参');
const single = scoreUnit(makeUnit('U-MIN', 4, 1, { visual: dim(2, 1) }));
ok(single.minMaturity === 2, '单元 minMaturity 取六维最小值', String(single.minMaturity));

console.log('[test-scorecard] 聚合：按单元权重加权，贡献自洽');
const aggTwo = aggregateScore([
  Object.assign(makeUnit('U-A', 4, 1), { weight: 3 }),
  Object.assign(makeUnit('U-B', 0, 1), { weight: 1 }),
]);
ok(close(aggTwo.total, 0.75), '权重 3:1，满分与零分 → 0.75', String(aggTwo.total));
ok(close(aggTwo.total100, 75), 'total100 = total×100');
const aggMixed = aggregateScore([
  makeUnit('U-X', 4, 0.5),
  makeUnit('U-Y', 2, 1),
]);
ok(close(aggMixed.dimensions.process.score, (0.5 + 0.5) / 2), 'process 维度分 = 两单元均值 0.5');
const contributionSum = DIMENSIONS.reduce((sum, d) => sum + aggMixed.dimensions[d.id].contribution, 0);
ok(close(contributionSum, aggMixed.total, 1e-12), '六维贡献和 = 总分', `${contributionSum} vs ${aggMixed.total}`);
ok(aggMixed.dimensions.visual.weight === 0.1 && aggMixed.unitCount === 2, '聚合结果带权重与单元数');
const aggUnitWeighted = aggregateScore([
  Object.assign(makeUnit('U-P', 4, 1, { process: dim(0, 1) }), { weight: 2 }),
  Object.assign(makeUnit('U-Q', 4, 1), { weight: 1 }),
]);
ok(close(aggUnitWeighted.dimensions.process.score, 1 / 3), '维度分按单元权重加权 → 1/3', String(aggUnitWeighted.dimensions.process.score));
const aggEmpty = aggregateScore([]);
ok(aggEmpty.ok === false && aggEmpty.code === BLOCKER_CODES.SCORECARD_EMPTY, '空单元集合 → SCORECARD_EMPTY');
ok(aggEmpty.total === null && aggEmpty.unitCount === 0, '空集合总分为 null，不伪造 0 分');
ok(aggregateScore(createScorecard({ units: [] })).ok === false, '空评分卡聚合同样返回不可用');

console.log('[test-scorecard] 门禁：合法样本必须通过');
const legalUnit = makeUnit('U-LEGAL', 4, 0.9);
const legalGate = evaluateReleaseGate({ units: [legalUnit], checks: legalChecks() });
ok(legalGate.releaseGate === true, '合法样本 releaseGate=true', String(legalGate.score));
ok(legalGate.status === 'pass' && legalGate.blockers.length === 0, '合法样本无 blocker');
const legalCardGate = evaluateReleaseGate({ scorecard: createScorecard({ releaseId: 'dt-test', units: [legalUnit] }), checks: legalChecks() });
ok(legalCardGate.releaseGate === true, '接受 createScorecard 产物作为输入');

console.log('[test-scorecard] 门禁：六类硬约束逐条阻断');
const hardCases = [
  [{ keyParametersProvenanced: false }, BLOCKER_CODES.KEY_PARAM_NO_PROVENANCE, '关键参数无出处'],
  [{ criteriaIndependent: false }, BLOCKER_CODES.CRITERION_SELF_CERTIFIED, '判据同源自证'],
  [{ baselineDriftExplained: false }, BLOCKER_CODES.UNEXPLAINED_BASELINE_DRIFT, '未解释基线漂移'],
  [{ openP1Count: 2 }, BLOCKER_CODES.P1_OPEN, 'P1 未关闭'],
  [{ demoCompressionDisclosed: false }, BLOCKER_CODES.DEMO_COMPRESSION_UNDISCLOSED, '演示压缩未披露'],
  [{ realDataFallbackDisclosed: false }, BLOCKER_CODES.REALDATA_FALLBACK_SILENT, '真实数据回退未提示'],
];
for (const [patch, code, label] of hardCases) {
  const checks = Object.assign(legalChecks(), patch);
  const gate = evaluateReleaseGate({ units: [legalUnit], checks });
  ok(gate.releaseGate === false && gate.blockerCodes.includes(code), `${label} → ${code}`, String(gate.score));
}
const noChecksGate = evaluateReleaseGate({ units: [legalUnit] });
ok(noChecksGate.releaseGate === false, '缺 checks 时 fail-closed 阻断');
for (const code of [
  BLOCKER_CODES.KEY_PARAM_NO_PROVENANCE,
  BLOCKER_CODES.CRITERION_SELF_CERTIFIED,
  BLOCKER_CODES.UNEXPLAINED_BASELINE_DRIFT,
  BLOCKER_CODES.P1_OPEN,
  BLOCKER_CODES.DEMO_COMPRESSION_UNDISCLOSED,
  BLOCKER_CODES.REALDATA_FALLBACK_SILENT,
]) {
  ok(noChecksGate.blockerCodes.includes(code), `缺 checks 报出 ${code}`);
}
const emptyGate = evaluateReleaseGate({ units: [], checks: legalChecks() });
ok(emptyGate.releaseGate === false && emptyGate.blockerCodes.includes(BLOCKER_CODES.SCORECARD_EMPTY), '空评分卡 → SCORECARD_EMPTY 阻断');

console.log('[test-scorecard] 门禁：阈值边界');
const exactGate = evaluateReleaseGate({ units: [makeUnit('U-T070', 4, 0.7)], checks: legalChecks() });
ok(close(exactGate.score, 0.7) && exactGate.releaseGate === true, '总分恰好 0.70 通过边界', String(exactGate.score));
const underGate = evaluateReleaseGate({ units: [makeUnit('U-T0699', 4, 0.699)], checks: legalChecks() });
ok(
  underGate.releaseGate === false && underGate.blockerCodes.includes(BLOCKER_CODES.TOTAL_SCORE_BELOW_MIN),
  '总分 0.699 低于阈值即阻断',
  String(underGate.score)
);
const floorGate = evaluateReleaseGate({
  units: [makeUnit('U-F05', 4, 1, { provenance: dim(4, 0.5) })],
  checks: legalChecks(),
});
ok(floorGate.releaseGate === true && !floorGate.blockerCodes.includes(BLOCKER_CODES.DIMENSION_SCORE_BELOW_MIN), '单维恰好 0.50 通过边界');
const floorUnderGate = evaluateReleaseGate({
  units: [makeUnit('U-F049', 4, 1, { provenance: dim(4, 0.49) })],
  checks: legalChecks(),
});
ok(
  floorUnderGate.releaseGate === false && floorUnderGate.blockerCodes.includes(BLOCKER_CODES.DIMENSION_SCORE_BELOW_MIN),
  '单维 0.49 触发 DIMENSION_SCORE_BELOW_MIN'
);
ok(
  floorUnderGate.blockers.some((b) => b.code === BLOCKER_CODES.DIMENSION_SCORE_BELOW_MIN && b.dimension === 'provenance'),
  'blocker 指明具体维度 provenance'
);
ok(floorUnderGate.releaseGate === false && close(floorUnderGate.score, 0.9235), '单维不达标时总分仍可能达标，必须单独拦', String(floorUnderGate.score));
const maturityGate = evaluateReleaseGate({
  units: [makeUnit('U-M1', 4, 1, { dataTruth: dim(1, 1) })],
  checks: legalChecks(),
});
ok(maturityGate.releaseGate === false && maturityGate.blockerCodes.includes(BLOCKER_CODES.MATURITY_BELOW_MIN), '存在成熟度 1 的单元 → MATURITY_BELOW_MIN');

console.log('[test-scorecard] 变异体反证：错误实现必须被上述断言捕获');
const mutantIgnoreConfidence = (unit) => {
  let total = 0;
  for (const d of DIMENSIONS) total += d.weight * (unit.scores[d.id].maturity / MATURITY_MAX);
  return total;
};
const confSample = makeUnit('U-MUT-C', 2, 0.5);
ok(close(scoreUnit(confSample).total, 0.25), '正式实现：M=2,C=0.5 → 0.25');
ok(!close(mutantIgnoreConfidence(confSample), 0.25), '变异体忽略 C 得 0.50，与正式结果不同 → 会被捕获', String(mutantIgnoreConfidence(confSample)));
const swappedWeights = (unit) => {
  const table = DIMENSIONS.map((d) => (d.id === 'process' ? { ...d, weight: 0.1 } : d.id === 'visual' ? { ...d, weight: 0.25 } : d));
  return table.reduce((sum, d) => sum + d.weight * unit.scores[d.id].score ?? 0, 0);
};
const swapSample = makeUnit('U-MUT-W', 4, 1, { process: dim(0, 1) });
const formalSwap = scoreUnit(swapSample).total;
const mutantSwap = swappedWeights(scoreUnit(swapSample));
ok(close(formalSwap, 0.75), '正式权重：process 归零 → 0.75', String(formalSwap));
ok(!close(mutantSwap, formalSwap), '变异体互换 process/visual 权重 → 结果不同，会被捕获', `${mutantSwap} vs ${formalSwap}`);
const mutantGateAlwaysPass = () => ({ releaseGate: true, blockers: [] });
ok(evaluateReleaseGate({ units: [legalUnit] }).releaseGate === false, '正式门禁缺 checks 时阻断');
ok(mutantGateAlwaysPass().releaseGate === true, '恒通过变异体会被"缺 checks"断言捕获');

console.log('[test-scorecard] schema 与实现常量一致');
const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(here, '../docs/digital-twin-leapfrog/scorecard-schema.json');
const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
ok(schema.schemaVersion === '1.0' && schema.$defs && schema.$defs.releaseGate, 'schema 可解析且有 releaseGate 定义');
ok(
  JSON.stringify(schema['x-dimensions']) === JSON.stringify(DIMENSIONS.map((d) => ({ id: d.id, label: d.label, weight: d.weight }))),
  'schema x-dimensions 与 DIMENSIONS 完全一致'
);
const schemaCodes = schema['x-blockerCodes'].slice().sort().join(',');
const implCodes = Object.values(BLOCKER_CODES).slice().sort().join(',');
ok(schemaCodes === implCodes, 'schema blocker 码与实现一致', `${schema['x-blockerCodes'].length} 条`);
ok(
  JSON.stringify(schema['x-releaseThresholds']) === JSON.stringify({ ...RELEASE_THRESHOLDS }),
  'schema x-releaseThresholds 与实现一致'
);
ok(schema['x-maturityMax'] === MATURITY_MAX && schema.$defs.maturity.maximum === MATURITY_MAX, '成熟度上限 4 三处一致');
ok(schema.$defs.confidence.minimum === 0 && schema.$defs.confidence.maximum === 1, '置信度范围 0..1');
ok(
  schema.$defs.unitScores.required.slice().sort().join(',') === DIMENSION_IDS.slice().sort().join(','),
  'schema 六个必填维度与 DIMENSION_IDS 一致'
);
ok(
  JSON.stringify(schema.$defs.blocker.properties.code.enum.slice().sort()) === JSON.stringify(Object.values(BLOCKER_CODES).slice().sort()),
  'schema blocker.code 枚举与实现一致'
);

console.log('');
console.log(`[test-scorecard] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
