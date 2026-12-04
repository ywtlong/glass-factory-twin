// IMP-12 厂商参数漂移判定守卫：零漂移、超带宽升级、空集合不判通过、带宽参数化、分组守恒。
// 纯 Node 运行：node scripts/test-vendor-drift.mjs
// 判据来源：docs/2026-12-04-设备参数溯源驱动的孪生迭代改进计划.md IMP-12；
// docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 6.5（外推保护）。
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASIS_CONFIDENCE,
  DRIFT_SEVERITY,
  DRIFT_VERDICT_STATUS,
  VendorDriftError,
  aggregateDrift,
  createBaseline,
  defaultBand,
  diffSnapshots,
  driftOf,
  resolveBand,
  verdict,
} from '../src/calibration/vendor-drift.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MODULE_PATH = join(HERE, '..', 'src', 'calibration', 'vendor-drift.js');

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
// 判据（写成独立谓词，变异体走同一套谓词判定，才能证明断言真有分辨力）
// ---------------------------------------------------------------------------

// ① 零漂移必须判 ok 且在带内
const judgeOk = (drift) => drift.withinBand === true && drift.severity === DRIFT_SEVERITY.OK;

// ② 超带宽必须升级严重度，且 reason 必须含具体数值（"超出带宽"这句空话不算证据）
const judgeEscalated = (drift, expectSeverity) =>
  drift.withinBand === false
  && drift.severity === expectSeverity
  && typeof drift.reason === 'string'
  && drift.reason.includes(String(drift.measuredValue))
  && drift.reason.includes(String(drift.vendorValue))
  && /%/.test(drift.reason);

// ③ 空集合/全不可比必须判不足以定论，不许 pass
const judgeEmptyNotPass = (result) =>
  result.pass === false
  && result.status === DRIFT_VERDICT_STATUS.INSUFFICIENT
  && typeof result.reason === 'string'
  && result.reason.length > 0;

// ④ 带宽必须参数化：同一实测值配不同带宽，严重度必须不同
const judgeBandParametric = (tight, loose) =>
  tight.severity !== loose.severity && tight.severity !== DRIFT_SEVERITY.OK && loose.severity === DRIFT_SEVERITY.OK;

// ⑤ 分组计数守恒
const judgeConserved = (agg) =>
  agg.categorySum === agg.total
  && agg.total === agg.ok + agg.warn + agg.critical + agg.insufficient;

console.log('[test-vendor-drift] 带宽有依据（由基准可信度反推，等级越高越窄）');
ok(
  BASIS_CONFIDENCE.LIVE > BASIS_CONFIDENCE.MEASURED
    && BASIS_CONFIDENCE.MEASURED > BASIS_CONFIDENCE.FITTED
    && BASIS_CONFIDENCE.FITTED > BASIS_CONFIDENCE.DEMO,
  '基准可信度严格递增',
  `DEMO=${BASIS_CONFIDENCE.DEMO} FITTED=${BASIS_CONFIDENCE.FITTED} MEASURED=${BASIS_CONFIDENCE.MEASURED} LIVE=${BASIS_CONFIDENCE.LIVE}`,
);
const bandsByBasis = ['DEMO', 'FITTED', 'MEASURED', 'LIVE'].map((basis) => defaultBand(basis, 'high'));
ok(
  bandsByBasis.every((b, i) => i === 0 || b.relBand < bandsByBasis[i - 1].relBand),
  '带宽与基准可信度反向（可信度越高带宽越窄）',
  bandsByBasis.map((b) => `${b.basis}:${b.relBand}`).join(' '),
);
ok(
  bandsByBasis.every((b) => b.relBand > 0 && b.relBand <= 0.5),
  '带宽落在 (0, 0.5] 区间（不会全放行也不会归零）',
);
ok(defaultBand('FITTED', 'low').relBand > defaultBand('FITTED', 'high').relBand, '低置信度记录带宽更宽（变异体：系数写反则本条失败）');
ok(defaultBand('FITTED', 'high').note.includes('初值'), '默认带宽注明"仅作初值，需现场标定后收紧"');

console.log('[test-vendor-drift] 建基线');
const baseline = createBaseline({ vendorParams: VENDOR_PARAMS, measuredSamples: [] });
ok(Array.isArray(baseline.entries) && baseline.entries.length > 0, '基线行数非空', `entries=${baseline.entries.length}`);
ok(baseline.entries.every((e) => typeof e.equipmentId === 'string' && typeof e.field === 'string'), '每行都带设备与字段标识');
ok(baseline.entries.every((e) => Number.isFinite(e.vendorValue) && e.band && e.band.relBand > 0), '每行都有厂商值与正带宽');
ok(baseline.measuredSampleCount === 0, '实测样本数如实为 0（不假装有实测）');
ok(baseline.defaultBandCount === baseline.entries.length, '未给覆盖时全部走默认带宽（如实计数）', `defaultBandCount=${baseline.defaultBandCount}`);

let baselineEmptyThrow = '';
try {
  createBaseline({ vendorParams: { equipment: [] } });
} catch (err) {
  baselineEmptyThrow = err instanceof VendorDriftError ? err.code : 'NOT_VENDOR_DRIFT_ERROR';
}
ok(baselineEmptyThrow === 'DRIFT_BASELINE_EMPTY', '空快照建基线必须抛错（变异体：返回空基线会让后续恒定 pass）', baselineEmptyThrow);

// 取一条真实的厂商记录作为被测样本：兰迪 金钢Ⅱ A2436 的最大加工长度。
const target = baseline.entries.find((e) => e.equipmentId === 'EQ-LG-A2436' && e.field === 'maxLengthMm');
ok(!!target, '基线中能找到 EQ-LG-A2436.maxLengthMm（测试样本存在）', target ? `vendorValue=${target.vendorValue}` : '未找到');
const V = target ? target.vendorValue : 3600;
const mkV = (value) => ({ equipmentId: 'EQ-LG-A2436', field: 'maxLengthMm', value });

console.log('[test-vendor-drift] ① 零漂移');
const noDrift = driftOf(baseline, mkV(V));
ok(judgeOk(noDrift), '实测=厂商值 → withinBand true / severity ok', noDrift.reason);
ok(noDrift.absDelta === 0 && noDrift.relDelta === 0, '零漂移的绝对/相对偏差都是 0', `abs=${noDrift.absDelta} rel=${noDrift.relDelta}`);
ok(typeof noDrift.reason === 'string' && noDrift.reason.includes(String(V)), '零漂移 reason 也写明数值（可复核，不是一句"正常"）');

console.log('[test-vendor-drift] ② 超带宽升级');
const warnDrift = driftOf(baseline, mkV(Math.round(V * 1.3)));
ok(judgeEscalated(warnDrift, DRIFT_SEVERITY.WARN), '超出带宽但未到 2 倍 → warn，且 reason 含实测/推算/百分比', warnDrift.reason);
const criticalDrift = driftOf(baseline, mkV(Math.round(V * 1.6)));
ok(judgeEscalated(criticalDrift, DRIFT_SEVERITY.CRITICAL), '超出 2 倍带宽 → critical', criticalDrift.reason);
ok(
  warnDrift.severity !== DRIFT_SEVERITY.OK && criticalDrift.severity !== DRIFT_SEVERITY.OK,
  'severity 永不升级的实现在这两条上必红',
);

console.log('[test-vendor-drift] ③ 空集合与不可比样本');
ok(judgeEmptyNotPass(verdict([])), '空漂移集 → pass=false 且 status=insufficient', verdict([]).reason);
ok(judgeEmptyNotPass(verdict([driftOf(baseline, { equipmentId: 'EQ-NOT-EXIST', field: 'maxLengthMm', value: 1 })])), '全部不可比 → 仍判 insufficient');
const missingValue = driftOf(baseline, mkV(Number.NaN));
ok(missingValue.severity === DRIFT_SEVERITY.INSUFFICIENT && missingValue.withinBand === null, '实测值非法 → insufficient（不折成 0 偏差）', missingValue.reason);
const unknownField = driftOf(baseline, { equipmentId: 'EQ-LG-A2436', field: '不存在的字段', value: 1 });
ok(unknownField.severity === DRIFT_SEVERITY.INSUFFICIENT, '基线无该字段 → insufficient');
ok(aggregateDrift([]).total === 0 && aggregateDrift([]).categorySumConserved === true, '空集合汇总：total=0 且守恒成立（0=0）');

console.log('[test-vendor-drift] ④ 带宽参数化');
const midValue = Math.round(V * 1.08); // 8% 偏离：默认带宽下 ok，收紧到 5% 后应升级
const looseBaseline = createBaseline({ vendorParams: VENDOR_PARAMS, bandOverrides: { 'EQ-LG-A2436.maxLengthMm': { relBand: 0.2 } } });
const tightBaseline = createBaseline({ vendorParams: VENDOR_PARAMS, bandOverrides: { 'EQ-LG-A2436.maxLengthMm': { relBand: 0.05 } } });
const looseDrift = driftOf(looseBaseline, mkV(midValue));
const tightDrift = driftOf(tightBaseline, mkV(midValue));
ok(judgeBandParametric(tightDrift, looseDrift), '同一实测值：带宽 5% 判 warn，带宽 20% 判 ok', `tight=${tightDrift.severity} loose=${looseDrift.severity}`);
ok(
  looseBaseline.entries.find((e) => e.equipmentId === 'EQ-LG-A2436' && e.field === 'maxLengthMm').band.source === 'override',
  '覆盖带宽的 source 标为 override（可追溯用了谁的带宽）',
);
let bandThrow = '';
try {
  resolveBand('FITTED', 'high', { relBand: -0.1 });
} catch (err) {
  bandThrow = err instanceof VendorDriftError ? err.code : 'NOT_VENDOR_DRIFT_ERROR';
}
ok(bandThrow === 'DRIFT_BAND_INVALID', '负带宽必须抛错（变异体：宽到负数等于永不判超限）', bandThrow);

console.log('[test-vendor-drift] ⑤ 汇总分组守恒');
const mixed = [noDrift, warnDrift, criticalDrift, missingValue, unknownField];
const agg = aggregateDrift(mixed);
ok(judgeConserved(agg), '各组之和 = 总数', `total=${agg.total} sum=${agg.categorySum}`);
ok(agg.ok === 1 && agg.warn === 1 && agg.critical === 1 && agg.insufficient === 2, '各严重度计数与输入一致', JSON.stringify({ ok: agg.ok, warn: agg.warn, critical: agg.critical, insufficient: agg.insufficient }));
ok(agg.byCategory['钢化炉'] && agg.byCategory['钢化炉'].total >= 3, '按品类分组落到钢化炉', JSON.stringify(agg.byCategory['钢化炉'] || {}));
ok(agg.maxRelDelta && agg.maxRelDelta.relDelta >= criticalDrift.relDelta, '最大偏离取到 critical 那条', `max=${agg.maxRelDelta && agg.maxRelDelta.relDelta}`);
const vFail = verdict(mixed);
ok(vFail.pass === false && vFail.status === DRIFT_VERDICT_STATUS.FAIL && vFail.reason.includes('严重'), '有 critical → fail 且理由点名条数', vFail.reason);
ok(verdict([noDrift]).pass === true && verdict([noDrift]).status === DRIFT_VERDICT_STATUS.PASS, '全 ok → pass');

console.log('[test-vendor-drift] 附：两版快照差异（IMP-12 原文条款）');
const nextSnapshot = JSON.parse(JSON.stringify(VENDOR_PARAMS));
const edited = nextSnapshot.equipment.find((e) => e.equipmentId === 'EQ-LG-A2436');
edited.maxLengthMm = V + 100;
nextSnapshot.equipment = nextSnapshot.equipment.filter((e) => e.equipmentId !== 'EQ-LISEC-VELOCITY-PLUS');
nextSnapshot.equipment.push({ equipmentId: 'EQ-NEW-TEST', vendorId: 'V-LANDGLASS', category: '钢化炉' });
const diff = diffSnapshots(VENDOR_PARAMS, nextSnapshot);
ok(diff.modified.length === 1 && diff.modified[0].equipmentId === 'EQ-LG-A2436', '改一条 → 恰检出 1 条修改', JSON.stringify(diff.modified[0] || {}));
ok(diff.modified[0].prevValue === V && diff.modified[0].nextValue === V + 100, '修改项同时带旧值与新值（缺旧值无法复核）');
ok(diff.modifiedHavePrevValue === true, '不变量：修改项必有 prevValue');
ok(diff.added.includes('EQ-NEW-TEST') && diff.removed.includes('EQ-LISEC-VELOCITY-PLUS'), '新增/删除各自检出', `added=${diff.added} removed=${diff.removed}`);
ok(diffSnapshots(VENDOR_PARAMS, VENDOR_PARAMS).modified.length === 0, '同一版对比 → 0 修改（变异体：恒定报差异则本条失败）');

console.log('[test-vendor-drift] 纯逻辑约束');
const source = readFileSync(MODULE_PATH, 'utf8');
// 判据只看代码区：注释里写"零 Date.now()"这句说明本身不该被判成违规。
const sourceCode = (() => {
  let out = '';
  for (let i = 0; i < source.length; i += 1) {
    if (source.startsWith('//', i)) {
      while (i < source.length && source[i] !== '\n') i += 1;
      out += '\n';
    } else if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 1;
      out += '\n';
    } else {
      out += source[i];
    }
  }
  return out;
})();
const importLines = sourceCode.split('\n').filter((line) => /^\s*import\s/.test(line));
ok(importLines.length === 0, '模块零 import（不依赖 THREE/DOM/上层模块）', importLines.join(' | ') || '无');
ok(!/from\s+['"]three/.test(sourceCode) && !/document\.|window\./.test(sourceCode), '不引用 THREE 与 DOM');
ok(!/Date\.now|performance\.now|Math\.random/.test(sourceCode), '不读时钟、不用随机数（同一输入同一输出）');
ok(!/node:fs|readFileSync\(|writeFile|fetch\(/.test(sourceCode), '不做文件 IO 与网络请求');

// ---------------------------------------------------------------------------
// 变异体：把被测逻辑复制成故意写错的版本，用同一套谓词判定，必须各被抓
// ---------------------------------------------------------------------------
console.log('[test-vendor-drift] 变异体反向自证');
// 变异体 1：空集合恒 pass
const mutantEmptyPass = () => ({ status: DRIFT_VERDICT_STATUS.PASS, pass: true, reason: '全部正常' });
ok(judgeEmptyNotPass(mutantEmptyPass()) === false, '变异体①「空集合恒 pass」被 judgeEmptyNotPass 抓住');
// 变异体 2：带宽硬编码，忽略传入参数（永远 50%）
const mutantFixedBand = (measured) => {
  const real = driftOf(baseline, measured);
  return { ...real, severity: DRIFT_SEVERITY.OK, withinBand: true, band: { relBand: 0.5, absBand: 0, source: 'default' } };
};
const mutantTight = mutantFixedBand(mkV(midValue));
ok(judgeBandParametric(mutantTight, mutantFixedBand(mkV(midValue))) === false, '变异体②「带宽硬编码忽略参数」被 judgeBandParametric 抓住');
// 变异体 3：severity 永不升级
const mutantNoEscalate = (measured) => ({ ...driftOf(baseline, measured), severity: DRIFT_SEVERITY.OK });
ok(judgeEscalated(mutantNoEscalate(mkV(Math.round(V * 1.6))), DRIFT_SEVERITY.CRITICAL) === false, '变异体③「severity 永不升级」被 judgeEscalated 抓住');
// 变异体 4：把"没测到"折成零偏差
const mutantMissingAsZero = () => ({ ...driftOf(baseline, mkV(Number.NaN)), absDelta: 0, relDelta: 0, withinBand: true, severity: DRIFT_SEVERITY.OK });
ok(judgeEmptyNotPass(verdict([mutantMissingAsZero()])) === false && mutantMissingAsZero().severity === DRIFT_SEVERITY.OK, '变异体④「缺失实测当零偏差」会被判成 pass，因此 judgeEmptyNotPass/严重度断言必须红');

console.log('');
console.log(`[test-vendor-drift] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
