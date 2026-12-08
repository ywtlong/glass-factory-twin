// DT-405 数据来源标识守卫：四级分层、中文标签、置信度折扣、LIVE 超时降级、对外展示判定、边界与变异体。
// 纯 Node 运行：node scripts/test-data-source-label.mjs
// 判据来源：docs/digital-twin-leapfrog/04-离线校准与效果验证详细设计.md 第 3 节与 8.4 节、
// docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-405（实测/演示可辨认）。
import {
  DEGRADATION_CODES,
  MIN_EXTERNAL_CONFIDENCE,
  SOURCE_LEVELS,
  SOURCE_MODE_IDS,
  SourceLabelError,
  describeSourceLevel,
  isExternalDisplayAllowed,
  labelDataSource,
} from '../src/twin/data-source-label.js';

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
const throwsCode = (fn, code, name) => {
  try {
    fn();
    ok(false, name, '未抛错');
  } catch (err) {
    ok(err instanceof SourceLabelError && err.code === code, name, `code=${err.code || err.name}`);
  }
};

console.log('[test-data-source-label] 四级分层元数据');
ok(SOURCE_MODE_IDS.join(',') === 'DEMO,FITTED,MEASURED,LIVE', '等级顺序由弱到强', SOURCE_MODE_IDS.join(','));
ok(
  SOURCE_LEVELS.every((item, index) => index === 0 || item.rank > SOURCE_LEVELS[index - 1].rank),
  'rank 严格递增',
);
ok(
  SOURCE_LEVELS.every((item, index) => index === 0 || item.baseConfidence > SOURCE_LEVELS[index - 1].baseConfidence),
  '基础可信度与等级同向递增（变异体：倒置任意一档则本条失败）',
);
ok(SOURCE_LEVELS[0].id === 'DEMO' && SOURCE_LEVELS[0].baseConfidence <= 0.1, 'DEMO 基础可信度不超过 0.1');
ok(SOURCE_LEVELS.every((item) => typeof item.label === 'string' && item.label.length > 0), '每一档都有中文标签');

console.log('[test-data-source-label] 中文标签与对外展示');
const demo = labelDataSource({ sourceMode: 'DEMO' });
ok(demo.label === '演示数据' && demo.badge === '演示', 'DEMO 输出中文标签', `${demo.label}/${demo.badge}`);
ok(demo.external.allowed === false, 'DEMO 不允许对外展示');
ok(demo.requiresDisclosure === true, 'DEMO 必须披露');
ok(demo.rank === 0 && demo.level === 'DEMO', 'DEMO 等级与 rank 正确');

const measured = labelDataSource({
  sourceMode: 'MEASURED',
  quality: { sampleSize: 60, coverage: 0.95, wape: 0.08 },
});
ok(measured.label === '实测数据' && measured.badge === '实测', 'MEASURED 输出中文标签', measured.label);
ok(measured.external.allowed === true, '实测数据允许对外展示');
ok(measured.confidence > 0.5 && measured.confidence <= 1, '实测数据置信度落在合理区间', `c=${measured.confidence}`);
ok(measured.confidenceTier === '中' || measured.confidenceTier === '高', '置信度分档与数值一致', measured.confidenceTier);
ok(measured.degraded === false && measured.degradationReasons.length === 0, '正常实测数据无降级');

const live = labelDataSource({ sourceMode: 'LIVE', stale: false, quality: { sampleSize: 60, coverage: 1, wape: 0.05 } });
ok(live.level === 'LIVE' && live.rank === 3, 'LIVE 是最强等级');
ok(live.confidence > measured.confidence, '同为良好质量时实时数据置信度高于实测', `${live.confidence} > ${measured.confidence}`);
ok(live.external.allowed === true, '新鲜实时数据允许对外展示');

console.log('[test-data-source-label] LIVE 超时降级');
const liveStale = labelDataSource({ sourceMode: 'LIVE', stale: { ageSec: 600, ttlSec: 300 } });
ok(liveStale.degraded === true, 'LIVE 超时标记降级');
ok(liveStale.level === 'FITTED', 'LIVE 超时降级到拟合口径', `level=${liveStale.level}`);
ok(liveStale.mode === 'LIVE', '保留原始来源模式便于审计', `mode=${liveStale.mode}`);
ok(liveStale.degradationReasons.includes(DEGRADATION_CODES.LIVE_STALE), '降级原因含 LIVE_STALE');
ok(liveStale.external.allowed === false, '降级后不得以实时口径对外展示');
ok(liveStale.disclosure.includes('降级'), '披露文案包含降级说明', liveStale.disclosure.slice(0, 30));
ok(liveStale.confidence < live.confidence, '降级后置信度低于新鲜实时数据');

const fresh = labelDataSource({ sourceMode: 'LIVE', stale: { ageSec: 100, ttlSec: 300 } });
ok(fresh.stale === false && fresh.degraded === false, '未超过有效期不算超时', `age=100/ttl=300`);
const boundary = labelDataSource({ sourceMode: 'LIVE', stale: { ageSec: 300, ttlSec: 300 } });
ok(boundary.stale === false, '年龄等于有效期视为未超时（边界）');

console.log('[test-data-source-label] fail-closed 与容错');
const unknown = labelDataSource({ sourceMode: 'REALTIME' });
ok(unknown.level === 'DEMO', '无法识别的来源按 DEMO 处理');
ok(unknown.degradationReasons.includes(DEGRADATION_CODES.MODE_UNKNOWN), '记 MODE_UNKNOWN 原因');
ok(unknown.external.allowed === false, '未知来源不得对外展示');
const emptyMode = labelDataSource({ sourceMode: '   ' });
ok(
  emptyMode.level === 'DEMO' && emptyMode.degradationReasons.includes(DEGRADATION_CODES.MODE_UNKNOWN),
  '空白来源标识同样按演示数据兜底并记原因',
);
const missingMode = labelDataSource({});
ok(missingMode.mode === 'DEMO', '完全缺省的 sourceMode 也走 DEMO');
const messy = labelDataSource({ sourceMode: '  live  ' });
ok(messy.level === 'LIVE', '大小写与空白不敏感', `mode=${messy.mode}`);

const measuredStale = labelDataSource({ sourceMode: 'MEASURED', stale: true, quality: { sampleSize: 60 } });
ok(measuredStale.level === 'MEASURED' && measuredStale.degraded === false, '历史实测超时不降级等级');
ok(measuredStale.degradationReasons.includes(DEGRADATION_CODES.MEASURED_STALE), '但记 MEASURED_STALE 提示');
ok(measuredStale.confidence < labelDataSource({ sourceMode: 'MEASURED', quality: { sampleSize: 60 } }).confidence, '超时实测打折 15%');

console.log('[test-data-source-label] 质量因子');
const poorSample = labelDataSource({ sourceMode: 'MEASURED', quality: { sampleSize: 3 } });
const richSample = labelDataSource({ sourceMode: 'MEASURED', quality: { sampleSize: 90 } });
ok(poorSample.confidence < richSample.confidence, '样本量越少置信度越低', `${poorSample.confidence} < ${richSample.confidence}`);
const noQuality = labelDataSource({ sourceMode: 'MEASURED' });
ok(noQuality.degradationReasons.includes(DEGRADATION_CODES.QUALITY_MISSING), '缺质量报告时显式提示');
const worstWape = labelDataSource({ sourceMode: 'FITTED', quality: { wape: 0.3 } });
ok(worstWape.qualityComponents.accuracy === 0, 'WAPE 0.3 时精度分量为 0', `acc=${worstWape.qualityComponents.accuracy}`);
const lowConfidence = labelDataSource({ sourceMode: 'FITTED', quality: { sampleSize: 1, coverage: 0, wape: 0.5 } });
ok(lowConfidence.confidence < MIN_EXTERNAL_CONFIDENCE, '低质量数据置信度低于对外下限', `c=${lowConfidence.confidence}`);
ok(lowConfidence.external.allowed === false, '低质量数据不允许对外展示');
ok(lowConfidence.degradationReasons.includes(DEGRADATION_CODES.QUALITY_POOR), '记 QUALITY_POOR 原因');

console.log('[test-data-source-label] 非法输入与纯函数');
throwsCode(() => labelDataSource({ sourceMode: 'LIVE', stale: { ageSec: 10, ttlSec: 0 } }), 'SOURCE_LABEL_INPUT_INVALID', 'ttlSec 为 0 抛错');
throwsCode(() => labelDataSource({ sourceMode: 'LIVE', stale: { ageSec: -1 } }), 'SOURCE_LABEL_INPUT_INVALID', '负年龄抛错');
throwsCode(() => labelDataSource({ sourceMode: 'MEASURED', quality: { coverage: 1.5 } }), 'SOURCE_LABEL_INPUT_INVALID', '覆盖度越界抛错');
throwsCode(() => labelDataSource({ sourceMode: 'MEASURED', quality: { sampleSize: -5 } }), 'SOURCE_LABEL_INPUT_INVALID', '负样本量抛错');
throwsCode(() => labelDataSource({ sourceMode: 'DEMO', demoCompressionFactor: 0 }), 'SOURCE_LABEL_INPUT_INVALID', '压缩系数 0 抛错');
throwsCode(() => labelDataSource('LIVE'), 'SOURCE_LABEL_INPUT_INVALID', '非对象入参抛错');

const input = { sourceMode: 'LIVE', stale: { ageSec: 900, ttlSec: 300 }, quality: { sampleSize: 10 } };
const inputSnapshot = JSON.stringify(input);
const first = labelDataSource(input);
ok(JSON.stringify(input) === inputSnapshot, '不修改调用方入参');
ok(JSON.stringify(first) === JSON.stringify(labelDataSource(input)), '同输入两次结果一致');

const compressed = labelDataSource({ sourceMode: 'DEMO', demoCompressionFactor: 30 });
ok(compressed.disclosure.includes('压缩'), '演示压缩必须写进披露文案', compressed.disclosure);

console.log('[test-data-source-label] 便捷函数与文案');
ok(isExternalDisplayAllowed({ sourceMode: 'MEASURED', quality: { sampleSize: 60 } }) === true, 'isExternalDisplayAllowed 与主函数一致（允许）');
ok(isExternalDisplayAllowed({ sourceMode: 'DEMO' }) === false, 'isExternalDisplayAllowed 与主函数一致（禁止）');
ok(describeSourceLevel('measured') === '实测数据', 'describeSourceLevel 大小写不敏感');
ok(describeSourceLevel('nope') === null, 'describeSourceLevel 未知等级返回 null');
ok(demo.tone === 'risk' && measured.tone === 'ok', 'tone 令牌随等级变化（不涉及 DOM）');

// 变异体反证：若把"DEMO 可对外"改坏，下面的断言必须失败；这里先验证断言本身成立。
const externalInvariant = (result) => result.level !== 'DEMO' || result.external.allowed === false;
ok(externalInvariant(demo) === true, '不变量：DEMO 绝不对外（真实结果）');
ok(externalInvariant({ level: 'DEMO', external: { allowed: true } }) === false, '变异体：伪造 DEMO 对外会被不变量抓住');

// ---------------------------------------------------------------------------
// DT-405 追加：回退（认不出来）与降级（过期）必须可区分。
// 改前两者共用一句"（由 X 降级）"，界面上分不清"数据管道没接好"和"数据过期了"。
// ---------------------------------------------------------------------------
console.log('[test-data-source-label] DT-405 回退 / 降级 可区分');
ok(demo.degradedKind === 'NONE', '正常 DEMO 不标降级', demo.degradedKind);

const unknownSource = labelDataSource({ sourceMode: 'ERP_MES_V9' });
// 口径说明：degraded 仍按"最终等级 ≠ 声明等级"判定，回退到 DEMO 时两者都是 DEMO
// ⇒ degraded=false 是**正确的**；回退这件事必须由 degradedKind=FALLBACK 表达。
// 不再断言 degraded=true —— 那会逼实现把两件事塞进一个布尔（第一次改就是这样写错的）。
ok(unknownSource.level === 'DEMO' && unknownSource.degraded === false, '未知来源回退到 DEMO（等级被改写为 DEMO）');
ok(unknownSource.degradedKind === 'FALLBACK', '未知来源的 degradedKind=FALLBACK', unknownSource.degradedKind);
ok(unknownSource.disclosure.includes('来源标识不可识别'), '回退披露写明"来源标识不可识别"', unknownSource.disclosure);
// 反向：回退文案不得同时出现"演示数据降级"——那句话会让人以为演示档自己降了级。
ok(!/由演示数据降级/.test(unknownSource.disclosure), '回退披露不写成"由演示数据降级"');

const staleLive = labelDataSource({ sourceMode: 'LIVE', stale: { ageSec: 900, ttlSec: 300 } });
ok(staleLive.degradedKind === 'DEMOTE', '超时降级的 degradedKind=DEMOTE', staleLive.degradedKind);
ok(/由\s*实时数据\s*降级/.test(staleLive.disclosure), '超时降级披露写明"由实时数据降级"', staleLive.disclosure);
// M2 2026-12-07 R5：回退与降级**在文案上**也必须互斥，不能只有机器码不同。
// 改前「（由 X 降级）」与「来源标识不可识别」两段各自 push，异常兜底时两句并排出现
// （真机实测面板文本「来源不可识别（由 DEMO 降级）」），客户会把"认不出来"读成"降过级"。
//
// 判据口径（首版写错并自纠）：不能只断言"unknownSource.disclosure 里没有（由 X 降级）" ——
// 未知来源时 effectiveId 与 mode 均为 DEMO，`effectiveId !== mode` 本就不成立，
// 那句断言**恒真**（变异体 M4 存活即此因）。正确的物理口径是：
// **同一份披露里不得同时出现"回退"语义与"降级"语义** —— 两条互斥事实并列出现即为缺陷，
// 与它们在源码里由哪个分支产生无关。
const saysRollback = (s) => /回退|不可识别/.test(String(s));
const saysDemote = (s) => /降级/.test(String(s));
ok(saysRollback(unknownSource.disclosure), '回退披露确实说了"回退/不可识别"（判据非空集合前提）',
  unknownSource.disclosure);
ok(saysRollback(unknownSource.disclosure) && !saysDemote(unknownSource.disclosure),
  '回退披露**不得**同时出现"降级"字样（两句语义互斥，不得并排）', unknownSource.disclosure);
ok(saysDemote(staleLive.disclosure) && !saysRollback(staleLive.disclosure),
  '降级披露说"降级"且不说"回退"（互斥是双向的，改造不得把降级文案一起删掉）', staleLive.disclosure);

// R5 的**真实形态**：回退与降级同时发生（来源认不出来 + 声明等级是 LIVE 且已超时）。
// 这才是改前会在同一句披露里并排输出「（由实时数据降级）」与「来源标识不可识别」的路径；
// 只测纯回退（mode=DEMO）永远打不到那句降级，判据会恒绿（变异体 M4 首版即此因）。
const bothBad = labelDataSource({ sourceMode: 'ERP_MES_V9', stale: { ageSec: 900, ttlSec: 300 } });
ok(bothBad.degradedKind === 'FALLBACK', '回退优先：同时超时时 degradedKind 仍取 FALLBACK（回退比过期严重）',
  bothBad.degradedKind);
ok(saysRollback(bothBad.disclosure) && !saysDemote(bothBad.disclosure),
  '回退+降级同发时，披露只说"回退"、不说"降级"（两句互斥不得并排）', bothBad.disclosure);
ok(
  staleLive.degradedKind !== unknownSource.degradedKind,
  '两类降级的机器码互不相同（界面据此换色/换措辞）',
  `${staleLive.degradedKind} vs ${unknownSource.degradedKind}`,
);
// 空来源也要走回退分支，不得静默当成"正常演示数据"。
const emptySource = labelDataSource({});
ok(emptySource.degradedKind === 'FALLBACK', '空来源同样走 FALLBACK', emptySource.degradedKind);
ok(!/降级/.test(emptySource.disclosure), '空来源回退不出现"降级"字样（与上一句同一互斥口径）', emptySource.disclosure);
// 不过期的新鲜 LIVE 必须 NONE —— 防止"凡 LIVE 都算降级"。
ok(fresh.degradedKind === 'NONE', '新鲜实时数据不是降级态', fresh.degradedKind);

console.log('');
console.log(`[test-data-source-label] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
