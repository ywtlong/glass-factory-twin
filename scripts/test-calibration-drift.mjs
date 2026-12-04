// DT-310 参数漂移监控:数值相对漂移、适用范围变化、版本/来源变化、阈值阻断。
// 覆盖:无变化、小幅/超阈值漂移、多叶子取最大、范围收窄/放宽/新增、版本未升阻断、
//      来源降级、新增/删除参数、状态变化、整集平均漂移、非法输入、边界值、变异体。
import {
  DRIFT_CODES,
  DRIFT_KINDS,
  DEFAULT_DRIFT_THRESHOLDS,
  blockedParameters,
  compareParameterSets,
} from '../src/calibration/drift.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const near = (a, b, eps = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= eps;
const blockCodes = (r) => (r.parameters || []).flatMap((p) => (p.blocks || []).map((b) => b.code));

// 工序时长参数条目。values 默认按补丁合并(只改某些叶子即可),
// replaceValues:true 时才整体替换(用于构造"新版本缺叶子"的场景)。
const BASE_VALUES = { seconds: 60, std: 5, interval: { lower: 55, upper: 65, level: 0.95 } };
const mergeValues = (patch) => {
  const out = { ...BASE_VALUES, ...patch };
  if (patch.interval) out.interval = { ...BASE_VALUES.interval, ...patch.interval };
  return out;
};
const od = (o = {}) => {
  const { replaceValues, values, ...rest } = o;
  return {
    parameterId: 'OD:EQ-A:OP-TEMPER',
    kind: 'operationDuration',
    source: 'FITTED',
    modelType: 'mean',
    values: replaceValues === true ? values : mergeValues(values || {}),
    applicability: {
      equipmentId: 'EQ-A',
      operationId: 'OP-TEMPER',
      thicknessMm: { min: 4, max: 12 },
      shiftIds: ['DAY'],
      orderTypes: ['TEMPERED'],
      groupBy: ['equipmentId', 'operationId'],
    },
    evidence: { sampleCount: 40, fitVersion: 'fit-v1' },
    ...rest,
  };
};

// 参数集
const set = (o = {}) => ({
  schemaVersion: '1.0',
  parameterVersion: 'params-2026-12-01-v1',
  modelVersion: 'model-1.0',
  datasetId: 'CAL-001',
  createdAt: '2026-12-01T08:00:00+08:00',
  status: 'DRAFT',
  parameters: [od()],
  ...o,
});

// 只有数值漂移时,避免整集平均阈值干扰:aggregate 放到 1(100%)
const ONLY_VALUE = { thresholds: { aggregate: 1 } };

// ---------- 1. 无变化 ----------
const same = compareParameterSets(set(), set(), ONLY_VALUE);
ok(same.blocked === false && same.ok === true, '相同参数集不阻断');
ok(same.verdict === 'PASS', '相同参数集判 PASS');
ok(same.summary.changedCount === 0 && same.summary.unchangedCount === 1, '零变化计数正确');
ok(same.parameters[0].changeKinds.includes(DRIFT_KINDS.UNCHANGED), '单参数标记 UNCHANGED');
ok(near(same.summary.maxDrift, 0) && near(same.summary.aggregateDrift, 0), '漂移量为 0');
ok(same.summary.versionBumped === false, '版本未变');

// ---------- 2. 小幅漂移不阻断 ----------
// 60 -> 66 相对漂移 10%(阈值 20%)
const mild = compareParameterSets(set(), set({ parameters: [od({ values: { seconds: 66, std: 5 } })] }), ONLY_VALUE);
ok(mild.blocked === false, '10% 漂移不阻断');
ok(near(mild.summary.maxDrift, 0.1), '最大相对漂移 0.1', String(mild.summary.maxDrift));
ok(mild.parameters[0].changeKinds.includes(DRIFT_KINDS.VALUE), '变化类型标记 VALUE');
const secondsDrift = mild.parameters[0].valueDrifts.find((d) => d.path === 'seconds');
ok(near(secondsDrift.relativeDrift, 0.1) && near(secondsDrift.absoluteDrift, 6), 'seconds 叶子记录绝对与相对漂移');
// std 在 next 中缺失:取值不完整必须阻断,不能当成"没变"
ok(mild.blocked === false && !blockCodes(mild).includes(DRIFT_CODES.VALUE_MISSING), '两版叶子结构一致时不报缺失');

// ---------- 3. 超阈值阻断 ----------
// 60 -> 75 相对漂移 25%
const big = compareParameterSets(set(), set({ parameters: [od({ values: { seconds: 75, std: 5 } })] }), ONLY_VALUE);
ok(big.blocked === true, '25% 漂移阻断');
ok(big.verdict === 'BLOCKED', '判 BLOCKED');
ok(blockCodes(big).includes(DRIFT_CODES.VALUE_THRESHOLD_EXCEEDED), '阻断码为 VALUE_THRESHOLD_EXCEEDED');
const bigBlock = big.parameters[0].blocks.find((b) => b.code === DRIFT_CODES.VALUE_THRESHOLD_EXCEEDED);
ok(near(bigBlock.measured, 0.25) && near(bigBlock.limit, 0.2), '阻断项记录实测值与阈值');
ok(big.parameters[0].blocked === true, '参数条目被标 blocked');
ok(blockedParameters(big).length === 1, 'blockedParameters 只列被阻断条目');

// 阈值放宽到 30% 后不阻断(证明阈值真的在起作用)
const relaxed = compareParameterSets(set(), set({ parameters: [od({ values: { seconds: 75, std: 5 } })] }), {
  thresholds: { value: 0.3, aggregate: 1 },
});
ok(relaxed.blocked === false, '阈值放宽到 30% 后不阻断');

// 多个叶子取最大漂移:std 5 -> 15(200%) 盖过 seconds 25%
const multiLeaf = compareParameterSets(
  set(),
  set({ parameters: [od({ values: { seconds: 75, std: 15 } })] }),
  ONLY_VALUE,
);
const stdDrift = multiLeaf.parameters[0].valueDrifts.find((d) => d.path === 'std');
ok(near(stdDrift.relativeDrift, 2), 'std 相对漂移 5 -> 15 = 200%', String(stdDrift.relativeDrift));
ok(near(multiLeaf.parameters[0].maxDrift, 2), 'maxDrift 取叶子最大值 2', String(multiLeaf.parameters[0].maxDrift));

// 恰好等于阈值不算越界(边界)
const boundary = compareParameterSets(set(), set({ parameters: [od({ values: { seconds: 72, std: 5 } })] }), ONLY_VALUE);
ok(near(boundary.summary.maxDrift, 0.2) && boundary.blocked === false, '恰好 20% 不阻断(<= 阈值)');

// ---------- 4. 适用范围变化 ----------
// 收窄 4~12 -> 5~11,但版本没升
const narrowed = compareParameterSets(
  set(),
  set({
    parameters: [
      od({
        applicability: {
          equipmentId: 'EQ-A',
          operationId: 'OP-TEMPER',
          thicknessMm: { min: 5, max: 11 },
          shiftIds: ['DAY'],
          orderTypes: ['TEMPERED'],
          groupBy: ['equipmentId', 'operationId'],
        },
      }),
    ],
  }),
);
ok(narrowed.blocked === true, '范围变化但版本未升 -> 阻断');
ok(
  blockCodes(narrowed).includes(DRIFT_CODES.SCOPE_CHANGED_WITHOUT_VERSION_BUMP),
  '阻断码为 SCOPE_CHANGED_WITHOUT_VERSION_BUMP',
);
const scopeChange = narrowed.parameters[0].scopeChanges.find((c) => c.field === 'thicknessMm');
ok(scopeChange && scopeChange.reason === 'SCOPE_NARROWED', '厚度收窄标记 SCOPE_NARROWED', scopeChange && scopeChange.reason);
ok(narrowed.parameters[0].changeKinds.includes(DRIFT_KINDS.SCOPE), '变化类型标记 SCOPE');

// 升版本后同样的范围变化不再阻断
const bumped = compareParameterSets(
  set(),
  set({
    parameterVersion: 'params-2026-12-02-v2',
    parameters: [
      od({
        applicability: {
          equipmentId: 'EQ-A',
          operationId: 'OP-TEMPER',
          thicknessMm: { min: 5, max: 11 },
          shiftIds: ['DAY'],
          orderTypes: ['TEMPERED'],
          groupBy: ['equipmentId', 'operationId'],
        },
      }),
    ],
  }),
);
ok(bumped.blocked === false, '升版后范围变化不阻断');
ok(bumped.summary.versionBumped === true, 'summary 记录版本已升');

// 放宽 4~12 -> 3~14
const widened = compareParameterSets(
  set(),
  set({
    parameters: [
      od({
        applicability: {
          equipmentId: 'EQ-A',
          operationId: 'OP-TEMPER',
          thicknessMm: { min: 3, max: 14 },
          shiftIds: ['DAY'],
          orderTypes: ['TEMPERED'],
          groupBy: ['equipmentId', 'operationId'],
        },
      }),
    ],
  }),
);
const widenChange = widened.parameters[0].scopeChanges.find((c) => c.field === 'thicknessMm');
ok(widenChange && widenChange.reason === 'SCOPE_WIDENED', '厚度放宽标记 SCOPE_WIDENED(引入外推风险)');
ok(widened.blocked === true, '放宽适用面同样阻断');

// 班次集合变化与设备变化
const shiftChange = compareParameterSets(
  set(),
  set({
    parameterVersion: 'params-2026-12-02-v2',
    parameters: [
      od({
        applicability: {
          equipmentId: 'EQ-A',
          operationId: 'OP-TEMPER',
          thicknessMm: { min: 4, max: 12 },
          shiftIds: ['DAY', 'NIGHT'],
          orderTypes: ['TEMPERED'],
          groupBy: ['equipmentId', 'operationId'],
        },
      }),
    ],
  }),
);
ok(
  shiftChange.parameters[0].scopeChanges.some((c) => c.field === 'shiftIds'),
  '班次集合变化被记录',
);
const equipChange = compareParameterSets(
  set(),
  set({
    parameterVersion: 'params-2026-12-02-v2',
    parameters: [
      od({
        applicability: {
          equipmentId: 'EQ-B',
          operationId: 'OP-TEMPER',
          thicknessMm: { min: 4, max: 12 },
          shiftIds: ['DAY'],
          orderTypes: ['TEMPERED'],
          groupBy: ['equipmentId', 'operationId'],
        },
      }),
    ],
  }),
);
ok(
  equipChange.parameters[0].scopeChanges.some((c) => c.field === 'equipmentId' && c.next === 'EQ-B'),
  '设备适用范围变化被记录',
);

// 厚度从无到有
const scopeAdded = compareParameterSets(set(), set({
  parameterVersion: 'params-2026-12-02-v2',
  parameters: [od({ applicability: { equipmentId: 'EQ-A', operationId: 'OP-TEMPER', thicknessMm: null, shiftIds: [], orderTypes: [] } })],
}), ONLY_VALUE);
ok(
  scopeAdded.parameters[0].scopeChanges.some((c) => c.field === 'thicknessMm' && c.reason === 'SCOPE_REMOVED'),
  '厚度范围被移除标记 SCOPE_REMOVED',
);

// ---------- 5. 来源降级 ----------
const downgrade = compareParameterSets(set(), set({ parameters: [od({ source: 'DEMO', evidence: { sampleCount: 40, demo: true } })] }));
ok(downgrade.blocked === true, 'FITTED -> DEMO 阻断');
ok(blockCodes(downgrade).includes(DRIFT_CODES.SOURCE_DOWNGRADE), '阻断码为 SOURCE_DOWNGRADE');
ok(downgrade.parameters[0].sourceChange.downgrade === true, 'sourceChange 标记降级');

const upgrade = compareParameterSets(
  set({ parameters: [od({ source: 'DEMO', evidence: { sampleCount: 40, demo: true } })] }),
  set(),
);
ok(upgrade.blocked === false, 'DEMO -> FITTED 属于升级,不阻断');
ok(upgrade.parameters[0].sourceChange.downgrade === false, 'sourceChange 标记非降级');
ok(upgrade.parameters[0].changeKinds.includes(DRIFT_KINDS.SOURCE), '变化类型标记 SOURCE');

// ---------- 6. 新增 / 删除参数 ----------
const added = compareParameterSets(set(), set({ parameters: [od(), od({ parameterId: 'OD:EQ-B:OP-TEMPER' })] }), ONLY_VALUE);
ok(added.summary.addedCount === 1, '新增参数计数 1');
ok(added.parameters.every((p) => p.blocks.length === 0), '新增参数本身不阻断(只是覆盖变化)');
ok(
  added.parameters.some((p) => p.changeKinds.includes(DRIFT_KINDS.ADDED) && p.parameterId === 'OD:EQ-B:OP-TEMPER'),
  '新增参数标记 ADDED',
);
const removed = compareParameterSets(set({ parameters: [od(), od({ parameterId: 'OD:EQ-B:OP-TEMPER' })] }), set(), ONLY_VALUE);
ok(removed.summary.removedCount === 1, '删除参数计数 1');
const removedEntry = removed.parameters.find((p) => p.parameterId === 'OD:EQ-B:OP-TEMPER');
ok(removedEntry.changeKinds.includes(DRIFT_KINDS.REMOVED), '删除参数标记 REMOVED');
ok(
  removedEntry.notes.some((n) => n.code === DRIFT_CODES.PARAMETER_REMOVED),
  '删除参数留痕(原覆盖失去参数)',
);

// ---------- 7. 版本与状态变化 ----------
const versionOnly = compareParameterSets(set(), set({ parameterVersion: 'params-2026-12-02-v2' }), ONLY_VALUE);
ok(versionOnly.summary.setLevelChanges.some((c) => c.field === 'parameterVersion'), '集合级版本变化被记录');
ok(versionOnly.blocked === false, '仅升版不阻断');

const statusChange = compareParameterSets(set(), set({ status: 'PUBLISHED' }), ONLY_VALUE);
ok(statusChange.errors.some((e) => e.code === DRIFT_CODES.STATUS_CHANGED), '状态变化留痕');
ok(statusChange.blocked === false && statusChange.ok === true, '状态变化不阻断运行(但需人工确认)');

const modelChange = compareParameterSets(set(), set({ modelVersion: 'model-2.0' }), ONLY_VALUE);
ok(modelChange.summary.setLevelChanges.some((c) => c.field === 'modelVersion'), '模型版本变化被记录');

// 参数内 modelType 变化
const modelTypeChange = compareParameterSets(set(), set({ parameters: [od({ modelType: 'lognormal' })] }), ONLY_VALUE);
ok(
  modelTypeChange.parameters[0].versionChanges.some((c) => c.field === 'modelType'),
  '参数 modelType 变化进 versionChanges',
);

// ---------- 8. 整集平均漂移(逐参数都不超阈值,但系统性偏移) ----------
const manyMild = (shift) =>
  set({
    parameters: ['A', 'B', 'C', 'D'].map((x) =>
      od({ parameterId: `OD:EQ-${x}`, values: { seconds: 60 * shift, std: 5 } }),
    ),
  });
// 每个参数 60 -> 69,相对漂移 15%,单参数不越 20%,但平均 15% > 10%
const systematic = compareParameterSets(manyMild(1), manyMild(1.15));
ok(systematic.summary.blockedCount === 0, '无单参数越阈值');
ok(near(systematic.summary.aggregateDrift, 0.15), '整集平均漂移 0.15', String(systematic.summary.aggregateDrift));
ok(systematic.blocked === true, '整集平均漂移超阈值 -> 阻断');
ok(
  systematic.errors.some((e) => e.code === DRIFT_CODES.AGGREGATE_THRESHOLD_EXCEEDED),
  '整集漂移错误码正确',
);

// ---------- 9. 取值结构变化 ----------
const leafAdded = compareParameterSets(
  set(),
  set({ parameters: [od({ values: { seconds: 60, std: 5, interval: { lower: 55, upper: 65, level: 0.95 }, p95: 90 } })] }),
  ONLY_VALUE,
);
const p95 = leafAdded.parameters[0].valueDrifts.find((d) => d.path === 'p95');
ok(p95 && p95.missing === 'PREV_MISSING' && near(p95.relativeDrift, 1), '新增叶子按 100% 漂移保守计入');

const leafMissing = compareParameterSets(
  set(),
  set({ parameters: [od({ values: { seconds: 60 }, replaceValues: true })] }),
  ONLY_VALUE,
);
ok(leafMissing.blocked === true, '新版本缺数值叶子 -> 阻断');
ok(blockCodes(leafMissing).includes(DRIFT_CODES.VALUE_MISSING), '阻断码为 VALUE_MISSING');

// 分母保护:prev 为 0 时不允许除零得到 NaN
const zeroBase = compareParameterSets(
  set({ parameters: [od({ values: { seconds: 0 } })] }),
  set({ parameters: [od({ values: { seconds: 1 } })] }),
  ONLY_VALUE,
);
const zeroDrift = zeroBase.parameters[0].valueDrifts.find((d) => d.path === 'seconds');
ok(Number.isFinite(zeroDrift.relativeDrift), 'prev 为 0 时相对漂移仍是有限数(absoluteFloor 保护)');
ok(zeroBase.blocked === true, 'prev 为 0 而 next 非 0 视为重大漂移');

// NaN / Infinity 不参与数值比较(避免脏值让漂移恒为 0)
const dirty = compareParameterSets(
  set({ parameters: [od({ values: { seconds: NaN } })] }),
  set({ parameters: [od({ values: { seconds: 100 } })] }),
  ONLY_VALUE,
);
const dirtySeconds = dirty.parameters[0].valueDrifts.find((d) => d.path === 'seconds');
ok(
  dirtySeconds && dirtySeconds.missing === 'PREV_MISSING' && dirty.parameters[0].maxDrift === 1,
  'NaN 叶子不算 0,而是按缺失保守计入 100%',
  JSON.stringify(dirtySeconds),
);

// ---------- 10. 输入形态与不可变性 ----------
const prevRaw = set();
const nextRaw = set({ parameters: [od({ values: { seconds: 75, std: 5 } })] });
const beforePrev = JSON.stringify(prevRaw);
const beforeNext = JSON.stringify(nextRaw);
compareParameterSets(prevRaw, nextRaw, ONLY_VALUE);
ok(JSON.stringify(prevRaw) === beforePrev && JSON.stringify(nextRaw) === beforeNext, '比较不改写入参');

const fromArrays = compareParameterSets([od()], [od({ values: { seconds: 75, std: 5 } })], ONLY_VALUE);
ok(fromArrays.blocked === true && fromArrays.summary.comparedCount === 1, '直接传参数数组也可比较');

const invalid = compareParameterSets('nope', set());
ok(invalid.ok === false && invalid.blocked === true && invalid.verdict === 'INVALID_INPUT', '非法输入判 INVALID_INPUT');
ok(invalid.errors.some((e) => e.code === DRIFT_CODES.INPUT_INVALID), '非法输入错误码正确');

// 重复 parameterId 取第一条(不允许同集内静默覆盖)
const duplicated = compareParameterSets(
  set({ parameters: [od({ values: { seconds: 60, std: 5 } }), od({ values: { seconds: 200, std: 5 } })] }),
  set(),
  ONLY_VALUE,
);
ok(duplicated.summary.comparedCount === 1, '重复参数 ID 只比较第一条');

// ---------- 11. 默认阈值常量与变异体 ----------
ok(DEFAULT_DRIFT_THRESHOLDS.value === 0.2 && DEFAULT_DRIFT_THRESHOLDS.aggregate === 0.1, '默认阈值 20% / 10%');
const mutated = compareParameterSets(
  set({ parameters: [od({ values: { seconds: 60, std: 5 } })] }),
  set({ parameters: [od({ values: { seconds: 45, std: 5 } })] }),
  ONLY_VALUE,
);
ok(near(mutated.summary.maxDrift, 0.25), '反向变异(60 -> 45)漂移仍为 25%(取绝对值)');
ok(mutated.parameters[0].valueDrifts[0].absoluteDrift < 0, '绝对漂移保留方向');
ok(mutated.verdict === 'BLOCKED', '反向漂移同样阻断');

console.log(`\n[test-calibration-drift] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
