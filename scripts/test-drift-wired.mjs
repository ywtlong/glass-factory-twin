// U-20 链路末端贯通 · 厂商参数漂移监测接线守卫（第 2 批）——纯 node，零 DOM 零 THREE。
// ---------------------------------------------------------------------------
// 为什么需要这个守卫（一句话）：`src/calibration/vendor-drift.js` 的判定逻辑与 IMP-12 守卫
//   都齐了，但**产品侧引用 0 次** —— 模块能跑、测试能过、运行时一行都不走，是个封闭孤岛。
//   本守卫锁住"真的接上了"，并且锁住这条链最危险的一件事：
//
//   ★ 空数据不得被判通过。★
//     MEASURED_DATASET 当前为空是**事实**。此时面板若显示"正常/健康"，就是本项目最怕的
//     假绿（绿在"没测"上，比红更坏）。所以判据不写"有没有出现某个词"，而写：
//       · 空集 → verdict 的 pass 必须为 false 且机器码必须是 NO_DATA；
//       · 空集渲染出的面板 HTML 必须出现"尚未采集/不可用"，且**不得**出现"正常/健康/通过"；
//       · 反向自证：注入一组样本后，同一段渲染必须变成"基线已建立"（证明上一条不是硬编码恒真）；
//       · 变异体：把空集改回返回"健康"，上面两条必须同时变红。
//
// 判据一律写成独立谓词，变异体走同一套谓词判定 —— 否则"断言能抓到错误"只是信念。
//
// 运行：node scripts/test-drift-wired.mjs（退出码即权威：0 通过 / 非 0 失败）
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DRIFT_VERDICT_CODES,
  DRIFT_VERDICT_STATUS,
  createBaseline,
  driftOf,
  verdict,
} from '../src/calibration/vendor-drift.js';
import {
  DRIFT_DATA_STATE,
  DRIFT_SAMPLE_ORIGIN,
  buildDriftReport,
  headlineOf,
  normalizeSamples,
  renderDriftPanelHtml,
} from '../src/calibration/drift-report.js';
import { MEASURED_DATASET, MEASURED_DATASET_STATUS, resolveBasis } from '../src/config/param-basis.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const log = [];
const ok = (cond, name, detail = '') => {
  if (cond) {
    pass += 1;
    log.push(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    log.push(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const section = (name) => log.push(`\n# ${name}`);

// ---------------------------------------------------------------------------
// 判据（独立谓词；变异体也必须用它判定，否则证明不了分辨力）
// ---------------------------------------------------------------------------

// 「空集不许通过」——这是本任务最重要的一条。
const judgeEmptyNotPass = (v) =>
  !!v
  && v.pass === false
  && v.status === DRIFT_VERDICT_STATUS.INSUFFICIENT
  && v.status !== DRIFT_VERDICT_STATUS.PASS
  && v.code === DRIFT_VERDICT_CODES.NO_DATA
  && typeof v.reason === 'string'
  && v.reason.length > 0
  && !/正常|健康|通过|合格/.test(v.reason);

// 「空数据面板文案」——必须有"没采到"的明确结论，且不得有任何通过性措辞。
const judgeNoDataPanel = (html) =>
  typeof html === 'string'
  && /尚未采集/.test(html)
  && /不可用/.test(html)
  && !/正常|健康|通过|合格|无异常/.test(html);

// 「有数据面板文案」——与上一条互斥，用来证明上一条不是恒真。
// 只看"口径披露"之前的正文：披露行会如实保留"官方实测尚未采集"这一事实，
// 那是诚实披露，不是自相矛盾的绿。
const judgeHasDataPanel = (html) => {
  if (typeof html !== 'string') return false;
  const bodyOnly = html.split('口径披露')[0];
  return /已载入/.test(bodyOnly)
    && /基线已建立/.test(bodyOnly)
    && !/尚未采集/.test(bodyOnly);
};

// 「建基线必须有显式无基线状态」，不许靠调用方自己去看计数。
const judgeBaselineExplicit = (baseline) =>
  !!baseline
  && baseline.hasMeasuredSamples === false
  && baseline.comparable === false
  && baseline.dataState === 'NO_MEASURED'
  && Array.isArray(baseline.warnings)
  && baseline.warnings.some((w) => /现场实测样本/.test(w));

// ---------------------------------------------------------------------------
section('① createBaseline 无实测样本：不崩，且给出显式"无基线"状态');
{
  let baseline = null;
  let threw = null;
  try {
    baseline = createBaseline({ vendorParams: VENDOR_PARAMS, measuredSamples: [] });
  } catch (e) {
    threw = e;
  }
  ok(!threw, '不抛异常', threw ? String(threw.message) : '');
  ok(!!baseline && baseline.entries.length > 0,
    `厂商侧基线仍建起来（${baseline ? baseline.entries.length : 0} 条可漂移字段）`);
  ok(judgeBaselineExplicit(baseline),
    '显式状态 hasMeasuredSamples=false / comparable=false / dataState=NO_MEASURED + 警示语',
    baseline ? `dataState=${baseline.dataState} warnings=${baseline.warnings.length}` : '');
  ok(baseline.measuredSampleCount === 0, '实测样本计数如实为 0');
  // 完全不给 measuredSamples 这个参数也不能崩（旧调用形态）
  const bare = createBaseline({ vendorParams: VENDOR_PARAMS });
  ok(bare.comparable === false && bare.hasMeasuredSamples === false,
    '不传 measuredSamples 时同样显式标记无基线（不是静默成功）');

  // ---- 变异体 1：只返回计数、不返回状态位（改前行为）→ ① 组必红 ----
  const mutantSilent = { entries: baseline.entries, measuredSampleCount: 0 };
  ok(judgeBaselineExplicit(mutantSilent) === false,
    '变异体①「只给计数不给状态位」被 judgeBaselineExplicit 抓住');
}

// ---------------------------------------------------------------------------
section('② verdict([]) 不得给出通过性结论（空集不是好数据，是没数据）');
{
  const empty = verdict([]);
  ok(judgeEmptyNotPass(empty), 'verdict([]) → pass=false / insufficient / code=DRIFT_NO_DATA', JSON.stringify(empty));
  ok(empty.counts.ok === 0 && empty.counts.warn === 0 && empty.counts.critical === 0,
    '空集的分档计数全 0（不是"0 条超限"这种误导性表述）');

  // 非数组 / 全是垃圾，同样不许通过
  for (const weird of [null, undefined, 'x', [], [null, 1, 'a']]) {
    ok(judgeEmptyNotPass(verdict(weird)), `verdict(${JSON.stringify(weird) ?? String(weird)}) 仍判不通过`);
  }

  // 「采了但一条都比不了」必须与"还没采"分开（处置动作不同）
  const allInsuff = verdict([{ severity: 'insufficient', category: '未分类' }]);
  ok(allInsuff.pass === false && allInsuff.code === DRIFT_VERDICT_CODES.ALL_INSUFFICIENT,
    '全不可比 → code=DRIFT_ALL_INSUFFICIENT（与 NO_DATA 区分开）', allInsuff.reason);

  // ---- 变异体 2：空集恒"健康"（最典型的假绿）→ ② 组必红 ----
  const mutantHealthyEmpty = () => ({ status: DRIFT_VERDICT_STATUS.PASS, code: DRIFT_VERDICT_CODES.PASS, pass: true, reason: '全部正常，无超限' });
  ok(judgeEmptyNotPass(mutantHealthyEmpty()) === false,
    '变异体②「空集恒健康」被 judgeEmptyNotPass 抓住');
  const mutantNoCode = () => ({ status: DRIFT_VERDICT_STATUS.INSUFFICIENT, pass: false, reason: '没有样本' });
  ok(judgeEmptyNotPass(mutantNoCode()) === false,
    '变异体②b「状态对但缺机器码」也被抓住（界面无法区分没采/不可比）');
}

// ---------------------------------------------------------------------------
section('③ index.html 真的引用了 drift-boot.js');
{
  const html = read('index.html');
  ok(/<script[^>]+src="\/src\/drift-boot\.js"/.test(html), 'index.html 含 <script type="module" src="/src/drift-boot.js">');
  const order = [...html.matchAll(/<script[^>]+src="\/src\/([^"]+)"/g)].map((m) => m[1]);
  ok(order.indexOf('main.js') >= 0 && order.indexOf('drift-boot.js') > order.indexOf('main.js'),
    'drift-boot.js 在 main.js 之后加载', order.join(' → '));
  // 反向自证：把这一行删掉后，本段断言必须失败
  const mutantHtml = html.replace(/<script[^>]+src="\/src\/drift-boot\.js"[^>]*><\/script>/, '');
  ok(!/<script[^>]+src="\/src\/drift-boot\.js"/.test(mutantHtml),
    '变异体③「删掉 script 行」后同一条正则会失配（断言不是恒真）');
  // 入口唯一性(2026-12-04):三条并行开发时 index.html 曾出现重复引入(cap-boot :26/:34)。
  //   同 URL module 被浏览器去重,但"哪一行是生效入口"不可判定 —— 判在 src 出现次数上。
  for (const entry of ['sel-boot', 'drift-boot', 'cap-boot']) {
    const n = (html.match(new RegExp(`src="/src/${entry}\\.js"`, 'g')) || []).length;
    ok(n === 1, `${entry}.js 在 index.html 中恰出现 1 次（实际 ${n} 次）`);
  }
}

// ---------------------------------------------------------------------------
section('④ drift-boot.js 真的 import 了 vendor-drift.js（孤岛已接入）');
{
  const boot = read('src/drift-boot.js');
  const specifiers = [...boot.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  ok(specifiers.includes('./calibration/vendor-drift.js'),
    "drift-boot.js 直接 import './calibration/vendor-drift.js'", specifiers.join(' | '));
  ok(specifiers.includes('./calibration/drift-report.js'), 'drift-boot.js import drift-report（判定视图模型）');
  ok(specifiers.includes('./ui/drift-panel.js'), 'drift-boot.js import 面板壳');
  ok(specifiers.includes('./config/param-basis.js'), 'drift-boot.js 读 param-basis（实测数据集/披露文案的唯一事实源）');
  ok(!specifiers.some((s) => /main\.js$/.test(s)), 'drift-boot.js 不得 import main.js（旁路纪律）');
  ok(/window\.__DRIFT__/.test(boot), '暴露 window.__DRIFT__ 真机钩子');

  // 二级链路：drift-report 也必须真的用到 vendor-drift 的四个函数
  const report = read('src/calibration/drift-report.js');
  for (const fn of ['createBaseline', 'driftOf', 'aggregateDrift', 'verdict']) {
    ok(new RegExp(`\\b${fn}\\b`).test(report), `drift-report.js 使用 ${fn}()`);
  }
  ok(/[^.]\bverdict\(drifts\)/.test(report) && /verdict\(\[\]\)/.test(report),
    '报告里的结论来自 verdict()（空集时也走真实实现，不另写一套）');
  ok(/resolveBasis\(/.test(report), 'drift-report.js 调用 param-basis.resolveBasis() 取降级披露');

  // 变异体 4：把 import 行删掉（回到孤岛状态）→ ④ 组必红
  const mutantBoot = boot.replace(/^import .*vendor-drift\.js';$/m, '');
  const mutantSpecifiers = [...mutantBoot.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  ok(mutantSpecifiers.includes('./calibration/vendor-drift.js') === false,
    '变异体④「删掉 vendor-drift 的 import」后同一判据失配（孤岛会被抓到）');
}

// ---------------------------------------------------------------------------
section('⑤ 空数据面板：必须说"尚未采集 / 不可用"，且不得出现"正常/健康/通过"');
{
  // 空数据的文案契约用**显式空样本**来测（measuredSamples: []），而不是拿当前数据集当输入。
  // 这样契约本身与"此刻数据集恰好为空"解耦：将来实测采集到位、数据集非空，
  // 这一段仍然在测"空的时候必须怎么说"，不会变成一条自己骗自己的过期断言。
  ok(Array.isArray(MEASURED_DATASET),
    '实测数据集是可读数组（本模块只读不写；不要求它此刻为空，也不要求它被冻结）',
    `length=${MEASURED_DATASET.length}`);

  const report = buildDriftReport({
    vendorParams: VENDOR_PARAMS,
    measuredSamples: [],
    sampleOrigin: DRIFT_SAMPLE_ORIGIN.NONE,
  });
  ok(report.dataState === DRIFT_DATA_STATE.NO_MEASURED,
    `报告数据状态 = NO_MEASURED（实际 ${report.dataState}）`);
  ok(report.usableForVerdict === false, '不可用于下结论（usableForVerdict=false）');
  ok(report.verdict.pass === false && report.verdict.code === DRIFT_VERDICT_CODES.NO_DATA,
    '报告结论继承 verdict([]) 的 NO_DATA（未另说一套）');
  ok(report.baseline && report.baseline.entryCount > 0,
    `基线字段仍在（${report.baseline ? report.baseline.entryCount : 0} 条）—— 不是"什么都没算"`);

  const html = renderDriftPanelHtml(report);
  ok(judgeNoDataPanel(html), '面板 HTML 含"尚未采集 + 不可用"，且无"正常/健康/通过/合格"',
    (html.match(/尚未采集[^<]*/) || [''])[0]);
  ok(/现场实测数据尚未采集，漂移监测不可用/.test(html), '出现完整结论句「现场实测数据尚未采集，漂移监测不可用」');
  ok(/不足以判定/.test(html), '判定行显示"不足以判定"（而不是留空或写成"通过"）');
  ok(/不得据此判定参数可信|无从比对漂移/.test(html), '面板转述了基线的警示语（无实测则不可据此判可信）');

  // 口径披露必须来自 param-basis：请求 MEASURED 时确实降级为 VENDOR
  const basis = resolveBasis('MEASURED');
  ok(basis.basis === 'VENDOR' && basis.degraded === true
    && basis.degradationReasons.includes('MEASURED_EMPTY'),
    `口径降级 MEASURED → VENDOR（实际 ${basis.basis}/${basis.degradationReasons.join(',')}）`);
  ok(/现场实测数据尚未采集/.test(html), '面板引用了 param-basis 的统一披露文案（不自己另说一套）');

  // ---- 变异体 5：把 report 的结论换成"健康" → ⑤ 组必红（渲染忠实反映 verdict）----
  const mutantReport = { ...report, verdict: { status: DRIFT_VERDICT_STATUS.PASS, code: DRIFT_VERDICT_CODES.PASS, pass: true, reason: '一切正常', counts: { ok: 1, warn: 0, critical: 0, insufficient: 0 } }, sampleCount: 1, dataState: DRIFT_DATA_STATE.READY };
  const mutantHtml = renderDriftPanelHtml(mutantReport);
  ok(judgeNoDataPanel(mutantHtml.replace(/已载入/g, '尚未采集')) === false,
    '变异体⑤「把结论换成健康」会被禁用词正则抓住（说明⑤的断言有分辨力）');
}

// ---------------------------------------------------------------------------
section('⑤-bis 与真实数据集的联动：数据集空→不可用；非空→自动可判定（不靠改代码）');
{
  // 这条不写死"数据集必须为空"：measured-intake 一旦把实测采到位，本守卫不该变红，
  // 而应该自动改测"非空时产品面是否真的跟着变"。写死空集就是把守卫变成绊脚石。
  const live = buildDriftReport({
    vendorParams: VENDOR_PARAMS,
    measuredSamples: MEASURED_DATASET,
    sampleOrigin: DRIFT_SAMPLE_ORIGIN.OFFICIAL_DATASET,
  });
  const liveHtml = renderDriftPanelHtml(live);
  if (MEASURED_DATASET.length === 0) {
    ok(live.dataState === DRIFT_DATA_STATE.NO_MEASURED && judgeNoDataPanel(liveHtml),
      '当前数据集为空 → 产品面如实显示"尚未采集/不可用"');
  } else {
    ok(live.dataState === DRIFT_DATA_STATE.READY,
      `数据集已有 ${MEASURED_DATASET.length} 条 → 自动 READY（实际 ${live.dataState}）`);
    ok(live.drifts.length === MEASURED_DATASET.length,
      `逐条比对（${live.drifts.length}/${MEASURED_DATASET.length} 条都进了 driftOf）`);
    ok(judgeHasDataPanel(liveHtml), '非空时面板文案自动切到"已载入…基线已建立"（无需改代码）');
  }
  // 与分支无关的恒久约束：没有样本就绝不允许 pass。
  ok(!(MEASURED_DATASET.length === 0 && live.verdict.pass === true),
    '空集绝不允许 pass（不随数据集状态变化）');
}

// ---------------------------------------------------------------------------
section('⑥ 反向自证：注入一组假样本后，同一段渲染必须变成"有基线/可判定"');
{
  const record = (VENDOR_PARAMS.equipment || []).find((r) => typeof r.maxLengthMm === 'number');
  ok(!!record, '厂商快照里能取到一条带 maxLengthMm 的记录', record ? record.equipmentId : '');
  const samples = [
    // 与厂商推算值完全一致 → 带内
    { equipmentId: record.equipmentId, field: 'maxLengthMm', value: record.maxLengthMm, sampleCount: 12 },
  ];
  const report = buildDriftReport({
    vendorParams: VENDOR_PARAMS,
    measuredSamples: samples,
    sampleOrigin: DRIFT_SAMPLE_ORIGIN.MANUAL_IMPORT,
  });
  const html = renderDriftPanelHtml(report);

  ok(report.dataState === DRIFT_DATA_STATE.READY, `dataState 变为 READY（实际 ${report.dataState}）`);
  ok(report.sampleCount === 1, '样本计数 1 条');
  ok(judgeHasDataPanel(html), '面板文案切换为"已载入 N 条…基线已建立"（证明⑤不是硬编码）');
  ok(!judgeNoDataPanel(html), '同一判据 judgeNoDataPanel 对"有数据"面板返回 false（两条判据互斥）');
  ok(/尚未采集/.test(html) === false || /样本来源：用户手工导入/.test(html),
    '有数据时不再出现"尚未采集"，除非仅为口径降级披露并同时标注手工导入');
  ok(report.verdict.counts.ok === 1, `1 条在带内（verdict ok=${report.verdict.counts.ok}）`);
  ok(report.samplesArchived === false && /不得作为对外结论依据/.test(html),
    '手工导入样本被标注"未入档、不得作为对外结论依据"');
  ok(report.basis.basis === 'VENDOR' && report.officialMeasuredCount === 0,
    '手工样本不改变"官方实测未采集"这一事实（口径仍降级为 VENDOR）');

  // 偏离到 3 倍 → 必须由 driftOf 真实算出 CRITICAL，再被 verdict 判 FAIL（链路端到端）
  const far = buildDriftReport({
    vendorParams: VENDOR_PARAMS,
    measuredSamples: [{ equipmentId: record.equipmentId, field: 'maxLengthMm', value: record.maxLengthMm * 3 }],
    sampleOrigin: DRIFT_SAMPLE_ORIGIN.MANUAL_IMPORT,
  });
  ok(far.drifts.length === 1 && far.drifts[0].relDelta > 0.5,
    `3 倍偏离 → relDelta=${far.drifts.length ? far.drifts[0].relDelta : 'n/a'}（真的调了 driftOf）`);
  ok(far.verdict.pass === false && far.verdict.status === DRIFT_VERDICT_STATUS.FAIL,
    `严重偏离 → FAIL（实际 ${far.verdict.status}/${far.verdict.code}）`);
  ok(far.drifts[0].reason.includes(String(record.maxLengthMm * 3)),
    '偏离原因里带具体实测值（不是一句空话）');

  // 混入不可比样本 → 必须如实计入 insufficient，不许被静默吞掉
  const mixed = buildDriftReport({
    vendorParams: VENDOR_PARAMS,
    measuredSamples: [
      { equipmentId: record.equipmentId, field: 'maxLengthMm', value: record.maxLengthMm },
      { equipmentId: 'EQ-NOT-EXIST', field: 'maxLengthMm', value: 1 },
      { equipmentId: record.equipmentId, field: 'notAField', value: 1 },
    ],
    sampleOrigin: DRIFT_SAMPLE_ORIGIN.MANUAL_IMPORT,
  });
  ok(mixed.drifts.length === 3 && mixed.verdict.counts.insufficient === 2,
    `3 条样本中 2 条不可比如实计数（实际 insufficient=${mixed.verdict.counts.insufficient}）`);
  ok(mixed.aggregate.categorySumConserved === true, '分组计数守恒（没有样本被品类吞掉）');

  // 非法样本必须被拒绝并说明原因，不许静默丢弃
  const norm = normalizeSamples([
    { equipmentId: 'EQ-X', field: 'maxLengthMm', value: 100 },
    { equipmentId: 'EQ-X', field: 'maxLengthMm', value: 'NaN' },
    null,
    { field: 'maxLengthMm', value: 1 },
  ]);
  ok(norm.accepted.length === 1 && norm.rejected.length === 3,
    `4 条里收 1 拒 3（实际 ${norm.accepted.length}/${norm.rejected.length}）`);
  ok(norm.rejected.every((r) => typeof r.reason === 'string' && r.reason.length > 0),
    '每条被拒样本都带中文原因', norm.rejected.map((r) => r.reason).join('；'));

  // ---- 变异体 6：把样本值全部当 0 偏差（"没测"折成"完全一致"）→ ⑥ 组必红 ----
  const baseline = createBaseline({ vendorParams: VENDOR_PARAMS, measuredSamples: samples });
  const real = driftOf(baseline, { equipmentId: record.equipmentId, field: 'maxLengthMm', value: record.maxLengthMm * 3 });
  const mutantZero = { ...real, relDelta: 0, withinBand: true, severity: 'ok' };
  ok(Math.abs(real.relDelta - mutantZero.relDelta) > 0.5,
    `变异体⑥「3 倍偏离折成 0 偏差」与真实 relDelta=${real.relDelta} 相差悬殊 → 必被抓`);
}

// ---------------------------------------------------------------------------
section('⑦ 变异体：把 verdict 对空集改回"健康"，② 与 ⑤ 必须同时变红');
{
  // 直接在本地复刻一份"改前/改坏"的 verdict：空集返回 pass。
  const mutantVerdict = (drifts) => {
    const list = Array.isArray(drifts) ? drifts.filter((d) => !!d && typeof d === 'object' && !Array.isArray(d)) : [];
    if (list.length === 0) {
      return {
        status: DRIFT_VERDICT_STATUS.PASS,
        code: DRIFT_VERDICT_CODES.PASS,
        pass: true,
        reason: '无超限样本，参数正常',
        counts: { ok: 0, warn: 0, critical: 0, insufficient: 0 },
      };
    }
    return verdict(list);
  };

  const mutantEmpty = mutantVerdict([]);
  ok(judgeEmptyNotPass(mutantEmpty) === false, '② 的判据 judgeEmptyNotPass 对变异体返回 false → ② 组必红');
  ok(/正常/.test(mutantEmpty.reason), '变异体理由里确实出现了"正常"（这就是假绿的原话）');

  // 把变异体的结论灌进报告，看各层判据谁能兜住：
  //   · 纯文案层看不出来（变异体同时把 dataState/sampleCount 也改成了"有数据"的样子）；
  //   · 所以必须靠 ② 的判定层判据 + 下面这条"官方实测为 0 时不许 data-status=pass"的
  //     联合判据兜住 —— 这正是本守卫存在的理由：文案正则单独用是可以被绕过的。
  const report = buildDriftReport({ vendorParams: VENDOR_PARAMS, measuredSamples: [] });
  const poisoned = { ...report, verdict: mutantVerdict([]), dataState: DRIFT_DATA_STATE.READY, sampleCount: 1 };
  const html = renderDriftPanelHtml(poisoned);
  ok(/正常/.test(html), '被污染的判定让面板真的显示了"正常"（说明渲染没有偷偷过滤，判据必须兜住）');
  ok(judgeHasDataPanel(html) === true,
    '记录在案：只靠文案层判据会被"连 dataState 一起改坏"的变异体骗过（因此不能只写文案断言）');

  // 联合判据（探针也用这一条）：官方实测为 0 时，面板不得出现 data-status="pass"
  const judgeNoPassWithoutOfficialData = (rep, h) =>
    !(rep.officialMeasuredCount === 0 && /data-status="pass"/.test(h));
  ok(judgeNoPassWithoutOfficialData(report, renderDriftPanelHtml(report)) === true,
    '正规面板：官方实测 0 → 无 data-status="pass"（联合判据接受真实现，不恒真）');
  ok(judgeNoPassWithoutOfficialData(poisoned, html) === false,
    '污染面板：官方实测 0 却 data-status="pass" → 联合判据判红（⑦ 的变异体被抓）');
}

// ---------------------------------------------------------------------------
section('⑧ 纪律自查：不塞数据、不碰 main.js、不改旧签名、样式合规');
{
  // 数据集的状态位必须与数据集本身一致（不要求它此刻为空 —— 采集到位后这里自动改判）。
  ok(MEASURED_DATASET.length === 0
    ? MEASURED_DATASET_STATUS.collected === false && MEASURED_DATASET_STATUS.sampleCount === 0
    : MEASURED_DATASET_STATUS.sampleCount === MEASURED_DATASET.length,
  'MEASURED_DATASET_STATUS 与数据集长度一致（不自相矛盾）',
  `length=${MEASURED_DATASET.length} status=${JSON.stringify(MEASURED_DATASET_STATUS)}`);

  const boot = read('src/drift-boot.js');
  const report = read('src/calibration/drift-report.js');
  const panel = read('src/ui/drift-panel.js');
  const drift = read('src/calibration/vendor-drift.js');

  for (const [name, code] of [['drift-boot.js', boot], ['drift-report.js', report], ['drift-panel.js', panel]]) {
    ok(!/MEASURED_DATASET\s*\.\s*push|MEASURED_DATASET\s*\[/.test(code), `${name} 未向 MEASURED_DATASET 写入`);
    ok(!/main\.js/.test(code.replace(/\/\/.*$/gm, '').replace(/^\s*\*.*$/gm, '')),
      `${name} 未 import / 引用 main.js`);
  }
  // 面板不许占既有固定区域，不许 !important。
  // 断言对象是**CSS 模板字面量本体**（不是整份源码）：注释里提到这些 id 是为了说明纪律，
  // 拿整份源码 grep 会自己撞自己。反过来也守住一个真实踩过的坑：把 JS 式 `//` 注释写进
  // CSS 模板里，CSS 解析器会连带丢掉整条规则 → 面板错位到视口外（bottom 实测 1108）。
  const cssLiteral = (panel.match(/const CSS = `([\s\S]*?)`;/s) || [])[1] || '';
  ok(cssLiteral.length > 0, '能取出面板 CSS 字面量', `${cssLiteral.length} 字符`);
  ok(!/^\s*\/\//m.test(cssLiteral), 'CSS 字面量内没有 JS 式 // 注释（否则整条规则被丢弃 → 面板错位）');
  const panelCss = cssLiteral;
  for (const id of ['bottomdock', 'contextbar', 'keyhintbar', 'keyhelp']) {
    ok(!new RegExp(`#${id}\\b`).test(panelCss), `面板样式代码未占用 #${id}`);
  }
  ok(!/!important/.test(panelCss), '面板样式代码无 !important');
  // 底边必须跟随运行时实测的 --dock-h：写死 72px 时面板底边(738)压在 #bottomdock 顶边(634)之下，
  // 会盖住 dock 按钮（2026-12-04 真机几何取证实测值）。这条锁死"不许再写死像素"。
  // 注意：面板 CSS 用模板字符串拼 id（#${DRIFT_PANEL_ID}），所以不能按字面 #drift-panel 匹配。
  const bottomDecl = (panelCss.match(/bottom:([^;]+);/) || [])[1] || '';
  ok(/var\(--dock-h/.test(bottomDecl),
    `面板 bottom 由 --dock-h 推算（实际「${bottomDecl.trim()}」）`);
  ok(!/bottom:\s*\d+px/.test(bottomDecl), '面板 bottom 不是写死的像素值');
  ok(/var\(--scada-/.test(panel), '面板 CSS 使用 --scada-* 主题变量');
  ok(/尚未采集/.test(report) && /不可用/.test(report), '空数据文案固化在视图模型里（不是靠运行时拼字）');
  ok(!/正常|健康/.test(report.replace(/\/\/.*$/gm, '')), '视图模型源码里没有"正常/健康"这类通过性别名');

  // 旧导出签名保持不变（可以加新导出，不能改旧的）
  for (const fn of ['createBaseline', 'driftOf', 'aggregateDrift', 'verdict', 'diffSnapshots', 'resolveBand', 'defaultBand']) {
    ok(new RegExp(`export function ${fn}\\(`).test(drift), `vendor-drift.js 仍导出 ${fn}(（签名未改）`);
  }
  ok(/export const DRIFT_VERDICT_CODES/.test(drift), '新增 DRIFT_VERDICT_CODES（只加不改）');

  // 纯逻辑纪律：视图模型不读时钟/随机数，保证同一输入同一输出
  ok(!/Date\.now|Math\.random|performance\.now/.test(report), 'drift-report.js 不读时钟、不用随机数');
  ok(renderDriftPanelHtml(buildDriftReport({ vendorParams: VENDOR_PARAMS, measuredSamples: [] }))
    === renderDriftPanelHtml(buildDriftReport({ vendorParams: VENDOR_PARAMS, measuredSamples: [] })),
  '同一输入两次渲染逐字相同（可复现）');
  // HTML 转义：外部设备号不得原样拼进 DOM
  const xss = buildDriftReport({
    vendorParams: { schemaVersion: 2, equipment: [{ equipmentId: '<img src=x onerror=1>', maxLengthMm: 1000 }] },
    measuredSamples: [{ equipmentId: '<img src=x onerror=1>', field: 'maxLengthMm', value: 3000 }],
    sampleOrigin: DRIFT_SAMPLE_ORIGIN.MANUAL_IMPORT,
  });
  const xssHtml = renderDriftPanelHtml(xss);
  ok(!/<img src=x/.test(xssHtml) && /&lt;img/.test(xssHtml), '设备号里的 HTML 被转义（不裸拼 innerHTML）');

  // 空白/非法厂商快照：必须给出"基线不可用"，不是静默空报告
  const broken = buildDriftReport({ vendorParams: null, measuredSamples: [] });
  ok(broken.dataState === DRIFT_DATA_STATE.BASELINE_FAILED && /基线不可用/.test(headlineOf(broken)),
    `厂商快照缺失 → BASELINE_FAILED（实际 ${broken.dataState}）`, headlineOf(broken));
  ok(broken.verdict.pass === false, '基线失败的结论同样不通过');
}

// ---------------------------------------------------------------------------
log.unshift('[test-drift-wired] U-20 链路末端贯通：厂商漂移监测接线守卫');
console.log(log.join('\n'));
console.log(`\n通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exitCode = 1;
