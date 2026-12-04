// IMP-02/IMP-03 参数口径三档（DEMO / VENDOR / MEASURED）纯逻辑测试。
// 覆盖：三档元数据与标签、MEASURED 空集 fail-closed、降级链与披露文案、
//      与 data-source-label.js 的 SOURCE_LEVELS 正交互操作，以及 4 个变异体反向自证。
// 运行：node scripts/test-param-basis.mjs（退出码即权威：0 通过 / 非 0 失败）
import {
  SOURCE_LEVELS,
  SOURCE_MODE_IDS,
  labelDataSource,
  basisToSourceLevel,
  describeBasisAsSourceLevel,
  resolveBasisDisclosure,
} from '../src/twin/data-source-label.js';
import {
  PARAM_BASES,
  PARAM_BASIS_SCHEMA_VERSION,
  PARAM_BASIS_IDS,
  DEFAULT_PARAM_BASIS,
  MEASURED_DATASET,
  MEASURED_DATASET_STATUS,
  BASIS_DEGRADATION_CODES,
  basisToSourceLevelMap,
  basisAvailability,
  resolveBasis,
  basisLabel,
  basisBadge,
  describeBasis,
  normalizeBasisId,
} from '../src/config/param-basis.js';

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
const eq = (actual, expected, name) => {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  ok(same, name, `实际=${JSON.stringify(actual)} 期望=${JSON.stringify(expected)}`);
};
const codesOf = (r) => (r.degradationReasons || []).slice().sort();

// 断言谓词：这些谓词既用于正向断言，也用于"变异体必红"的反向自证。
const MEASURED_REASON = '现场实测数据尚未采集';
const disclosesMeasuredEmpty = (r) => typeof r.disclosure === 'string' && r.disclosure.includes(MEASURED_REASON);
const measuredFailClosed = (probe) => probe.available === false && probe.reason === MEASURED_REASON;
const unknownBasisFailsClosed = (r) => r.basis === 'DEMO' && (r.degradationReasons || []).includes(BASIS_DEGRADATION_CODES.BASIS_UNKNOWN);
const vendorMapsToFitted = (map) => map.VENDOR === 'FITTED';

// ---------- 1. 三档元数据是唯一定义源 ----------
eq(PARAM_BASIS_SCHEMA_VERSION, '1.0', 'schema 版本为 1.0');
ok(PARAM_BASES.length === 3, '口径共三档', String(PARAM_BASES.length));
eq(PARAM_BASIS_IDS, ['DEMO', 'VENDOR', 'MEASURED'], '口径顺序 DEMO→VENDOR→MEASURED');
ok(PARAM_BASES.every((item) => Object.isFrozen(item)), '三档定义全部冻结（不可运行时改写）');
eq(DEFAULT_PARAM_BASIS, 'DEMO', '默认口径为 DEMO（保护演示视觉节奏）');
eq(PARAM_BASES.map((item) => item.label), ['演示口径', '厂商样本口径', '现场实测口径'], '三档中文标签');
eq(PARAM_BASES.map((item) => item.badge), ['演示', '厂商样本', '实测'], '三档徽标文案');
eq(basisLabel('vendor'), '厂商样本口径', 'basisLabel 大小写不敏感');
eq(basisBadge('MEASURED'), '实测', 'basisBadge(MEASURED) 为「实测」');
eq(basisLabel('FOO'), null, '无法识别的口径不给假标签（返回 null）');
eq(basisLabel(undefined), null, '缺参数不给标签');
eq(normalizeBasisId('  vendor  '), 'VENDOR', 'normalizeBasisId 去空白');
ok((describeBasis('MEASURED') || '').includes('实测'), 'MEASURED 描述写明是实测');
ok((describeBasis('VENDOR') || '').includes('不是实测'), 'VENDOR 描述明确「不是实测」');

// ---------- 2. 现场实测数据集为空：必须 fail-closed ----------
eq(MEASURED_DATASET.length, 0, '现场实测数据集当前为空');
eq(MEASURED_DATASET_STATUS.collected, false, '实测数据状态为未采集');
eq(MEASURED_DATASET_STATUS.sampleCount, 0, '实测样本量为 0');
const meProbe = basisAvailability('MEASURED');
eq(meProbe.basis, 'MEASURED', '实测探针返回 basis=MEASURED');
ok(measuredFailClosed(meProbe), '实测探针 fail-closed：available=false + reason=尚未采集', JSON.stringify(meProbe));
eq(basisAvailability('DEMO').available, true, 'DEMO 档默认可用');
eq(basisAvailability('VENDOR').available, true, 'VENDOR 档默认可用');
eq(basisAvailability('VENDOR', { vendor: false }).available, false, '厂商快照缺失时 VENDOR 不可用');
eq(basisAvailability('DEMO', { demo: false }).available, false, '演示配置缺失时 DEMO 不可用');

// ---------- 3. resolveBasis：降级链与披露文案 ----------
const demo = resolveBasis();
eq(demo.basis, 'DEMO', '不传参时生效 DEMO');
eq(demo.degraded, false, '默认档不算降级');
ok(demo.disclosure.includes('演示'), 'DEMO 披露含「演示」', demo.disclosure);
eq(demo.external.allowed, false, 'DEMO 不得对外展示');
eq(demo.tone, 'risk', 'DEMO tone 为 risk');

const vendor = resolveBasis('VENDOR');
eq(vendor.basis, 'VENDOR', '请求 VENDOR 生效 VENDOR');
eq(vendor.degraded, false, 'VENDOR 可用时不算降级');
ok(vendor.disclosure.includes('厂商样本'), 'VENDOR 披露含「厂商样本」');
ok(vendor.disclosure.includes('换算基数'), 'VENDOR 披露要求给出换算基数');
eq(vendor.external.allowed, true, 'VENDOR 口径可对外（须标注口径）');
eq(vendor.sourceLevel, 'FITTED', 'VENDOR 映射到来源等级 FITTED');

const measured = resolveBasis('MEASURED');
ok(measured.basis !== 'MEASURED', '请求 MEASURED 但无数据时不得仍报实测', measured.basis);
eq(measured.basis, 'VENDOR', '实测缺失时回落到厂商样本口径');
eq(measured.degraded, true, '实测回落记为降级');
eq(measured.fallbackFrom, 'MEASURED', '记录降级来源为 MEASURED');
ok(codesOf(measured).includes(BASIS_DEGRADATION_CODES.MEASURED_EMPTY), '降级原因含 MEASURED_EMPTY');
ok(disclosesMeasuredEmpty(measured), '降级披露含「现场实测数据尚未采集」', measured.disclosure);
ok(measured.disclosure.includes('降级'), '披露明确写出「降级」');
eq(measured.external.allowed, true, '降级后的 VENDOR 口径可对外（但披露已说明非实测）');

const measuredToDemo = resolveBasis('MEASURED', { vendor: false });
eq(measuredToDemo.basis, 'DEMO', '实测缺失且厂商快照也缺失时落到 DEMO');
ok(codesOf(measuredToDemo).includes(BASIS_DEGRADATION_CODES.DEMO_FALLBACK), '回落 DEMO 有 DEMO_FALLBACK');
ok(codesOf(measuredToDemo).includes(BASIS_DEGRADATION_CODES.VENDOR_UNAVAILABLE), '回落 DEMO 同时说明厂商口径不可用');
eq(measuredToDemo.external.allowed, false, '回落 DEMO 后不得对外展示');

const withSamples = resolveBasis('MEASURED', { measured: { collected: true, sampleCount: 12 } });
eq(withSamples.basis, 'MEASURED', '有实测样本时 MEASURED 生效');
eq(withSamples.degraded, false, '有实测样本不算降级');
eq(withSamples.sourceLevel, 'MEASURED', 'MEASURED 映射到来源等级 MEASURED');

const unknown = resolveBasis('FOO');
ok(unknownBasisFailsClosed(unknown), '无法识别的口径 fail-closed 到 DEMO 并留痕', JSON.stringify(codesOf(unknown)));
ok(unknown.disclosure.includes('无法识别'), '未知口径披露写明无法识别');

// ---------- 4. 与 SOURCE_LEVELS 正交：只做显式映射，不塞 rank 序 ----------
eq(basisToSourceLevelMap, { DEMO: 'DEMO', VENDOR: 'FITTED', MEASURED: 'MEASURED' }, '口径→等级映射表');
ok(Object.values(basisToSourceLevelMap).every((id) => SOURCE_MODE_IDS.includes(id)), '映射目标都是既有来源等级');
ok(!SOURCE_MODE_IDS.includes('VENDOR'), 'SOURCE_LEVELS 里没有 VENDOR（未污染可信度 rank 序）');
ok(SOURCE_LEVELS.length === 4, '来源等级仍是 4 档', String(SOURCE_LEVELS.length));
ok(vendorMapsToFitted(basisToSourceLevelMap), 'VENDOR 映射到 FITTED');
const fittedLevel = basisToSourceLevel('VENDOR');
eq(fittedLevel.id, 'FITTED', 'data-source-label 侧 basisToSourceLevel(VENDOR)=FITTED');
eq(fittedLevel.rank, 1, 'FITTED 的 rank 仍为 1（既有语义未变）');
eq(basisToSourceLevel('NOPE'), null, '未知口径映射返回 null');
eq(describeBasisAsSourceLevel('MEASURED'), '实测数据', '口径翻译成等级中文名');

// 同一个来源等级（FITTED）配不同口径，结论必须不同 —— 证明两者正交
const fittedLabel = labelDataSource({ sourceMode: 'FITTED', quality: { sampleSize: 40, coverage: 0.9, wape: 0.05 } });
const asVendor = resolveBasisDisclosure(fittedLabel, 'VENDOR');
const asDemo = resolveBasisDisclosure(fittedLabel, 'DEMO');
eq(asVendor.allowed, true, '同一等级下 VENDOR 口径可对外');
eq(asDemo.allowed, false, '同一等级下 DEMO 口径不可对外（正交证明）');
ok(asVendor.disclosure.includes('厂商样本口径'), '组合披露用口径中文名', asVendor.disclosure);
ok(asVendor.disclosure.includes('拟合数据'), '组合披露同时保留等级中文名');
eq(resolveBasisDisclosure(labelDataSource({ sourceMode: 'DEMO' }), 'MEASURED').allowed, false, '实测口径但等级为演示时仍不可对外');

// ---------- 5. 变异体：故意写错的本地实现，必须被同一个断言抓住 ----------
// 变异体 1：MEASURED 空集时静默降级，不产生披露文案
const mutantSilentMeasured = (requested) => {
  const r = resolveBasis(requested);
  return { ...r, disclosure: `当前参数口径：${r.label}`, degradation: [], degradationReasons: [] };
};
ok(!disclosesMeasuredEmpty(mutantSilentMeasured('MEASURED')), '变异体1（降级不披露）不满足披露断言 → 必红');

// 变异体 2：把空实测集当成可用数据
const mutantMeasuredAvailable = (requested) => ({ ...resolveBasis(requested), basis: 'MEASURED', available: true, degraded: false });
ok(!measuredFailClosed({ basis: 'MEASURED', available: true, reason: null }), '变异体2（空集当可用）不满足 fail-closed 断言 → 必红');
ok(basisAvailability('MEASURED').available === false && mutantMeasuredAvailable('MEASURED').available === true,
  '变异体2 与真实探针结论相反');

// 变异体 3：未知口径直接透传，不 fail-closed
const mutantPassThrough = () => ({ ...resolveBasis('DEMO'), basis: 'FOO', degradation: [], degradationReasons: [] });
ok(!unknownBasisFailsClosed(mutantPassThrough()), '变异体3（未知口径透传）不满足 fail-closed 断言 → 必红');

// 变异体 4：把 VENDOR 硬塞进 SOURCE_LEVELS 的 rank 序（映射改成 MEASURED/自造等级）
const mutantMap = { ...basisToSourceLevelMap, VENDOR: 'MEASURED' };
ok(!vendorMapsToFitted(mutantMap), '变异体4（VENDOR 映射写成 MEASURED）不满足映射断言 → 必红');
ok(mutantMap.VENDOR === mutantMap.MEASURED && basisToSourceLevelMap.VENDOR !== basisToSourceLevelMap.MEASURED,
  '变异体4 把 VENDOR 与 MEASURED 映射成同一等级，正规映射必须区分（必红）');

console.log(`\n[test-param-basis] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
