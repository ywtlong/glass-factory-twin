// IMP-09 设备选型对比守卫（node scripts/test-selection.mjs，退出码即权威）
//
// 守的东西（对应用户点名的三条正确性红线）：
//  ① 跨厂商产能不可横比：兰迪金钢Ⅱ（5 mm 白玻 65% 装载）与北玻（6 mm 全版单工位、单片≤2 ㎡）
//     前提不同 → comparable 必须 false，且两者不得落在同一张排序表里；排序表在组边界必须重排名次。
//  ② 同厂商同口径可比且排序稳定：同一 capacityUnit 原文的机型才成组，组内排序可复现。
//  ③ 三值逻辑：缺字段判 'unknown'，既不塌陷成 false（当 0 排除）也不塌陷成 true（当装得下）。
// 另外守：利奥达"最大弧度 ≠ 装载长度"的排除理由、打分可复算、权重参数化、面板静态溢出防线。
//
// 反向自证：5 个变异体（丢前提排序 / 缺字段当 0 / unknown 塌陷 / 空集合恒真 / 缺失维度进分母）
// 每个都必须被抓；抓不到就说明判据是恒真的假守卫。

import { readFileSync } from 'node:fs';
import {
  DEFAULT_WEIGHTS,
  capacitiesComparable,
  categoryStatus,
  categorySummary,
  compareEquipment,
  equipmentById,
  explainExcluded,
  filterByRequirement,
  knownCategories,
  normalizeCapacity,
  parseCapacity,
  evaluateSizeRequirement,
} from '../src/twin/selection.js';
import { checkAgainstScene, checkAgainstSceneSet } from '../src/twin/envelope.js';
import {
  SELECTION_PANEL_SPEC,
  createSelectionPanel,
  mountSelectionPanel,
  panelCss,
  panelHtml,
} from '../src/ui/selection-panel.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';

let pass = 0;
let fail = 0;
const ok = (cond, name, detail = '') => {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const near = (a, b, eps = 1e-3) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) <= eps;

console.log('§1 数据集口径解析：单位种类 / 厚度 / 装载率 / 单片面积上限');
{
  const total = (VENDOR_PARAMS.equipment || []).length;
  ok(total === 77, '数据集共 77 条机型记录', `实际 ${total}`);
  ok((VENDOR_PARAMS.vendors || []).length === 18, '厂商 18 家');
  const sum = categorySummary().reduce((s, c) => s + c.count, 0);
  ok(sum === total, '品类分布合计等于记录数', `${sum}/${total}`);

  const lg = parseCapacity(equipmentById('EQ-LG-A2436'));
  ok(lg.kind === 'batchPerHour', '兰迪金钢Ⅱ 产能单位 = 炉/小时', lg.kind);
  ok(lg.thicknessMm === 5, '兰迪金钢Ⅱ 厚度前提 = 5 mm（单片）', String(lg.thicknessMm));
  ok(lg.loadRatio === 0.65, '兰迪金钢Ⅱ 装载率前提 = 65%', String(lg.loadRatio));

  const ng = parseCapacity(equipmentById('EQ-NG-B-1P50'));
  ok(ng.kind === 'batchPerHour', '北玻 B-1P50 产能单位 = 炉次/小时', ng.kind);
  ok(ng.thicknessMm === 6, '北玻 厚度前提 = 6 mm', String(ng.thicknessMm));
  ok(ng.loadAreaCapM2 === 2, '北玻 单片面积上限 = 2 ㎡', String(ng.loadAreaCapM2));
  ok(ng.loadRatio === null, '北玻没有"装载率"，只有单片面积上限（前提不同已解析出来）');

  const lad = parseCapacity(equipmentById('EQ-LAD-FBH-2420'));
  ok(lad.kind === 'secPerBatch', '利奥达 产能单位 = 秒/炉', lad.kind);

  const gx = parseCapacity(equipmentById('EQ-NG-GX1G26-60'));
  ok(gx.multiCase === true, '光伏连续炉多厚度档位产能被识别为 multiCase（不强行取一个数）');

  // 北玻型号宽度码：样本只给宽度码，不给装载长度 —— 记录里就没有 maxLengthMm
  ok(equipmentById('EQ-NG-B-1P50').maxLengthMm === undefined, '北玻 B-1P50 确实没有装载长度字段（只有宽度码）');
}

console.log('§2 归一化：能折成统一量纲才折，折不了就 null + 原因');
{
  const a = normalizeCapacity(equipmentById('EQ-LG-A2436'));
  ok(a.baseline === 'derived-area-per-hour', '兰迪可折算（名义炉次 × 装载面积 × 装载率）', a.baseline);
  ok(a.unit === '㎡/小时', '兰迪折算后量纲 = ㎡/小时', a.unit);
  ok(a.value !== null && a.value > 0, '兰迪折算值非空', String(a.value));
  ok(typeof a.formula === 'string' && a.formula.indexOf('装载率') >= 0, '折算公式随值一起返回（可手算复核）', a.formula);

  const b = normalizeCapacity(equipmentById('EQ-NG-B-1P50'));
  ok(b.baseline === 'group-raw', '北玻不能折算成 ㎡/小时，退回组内原文口径', b.baseline);
  ok(b.unit === '炉次/小时', '北玻量纲保持原文炉次/小时', b.unit);
  ok(typeof b.reason === 'string' && b.reason.length > 0, '北玻不可折算的原因非空', b.reason);

  const c = normalizeCapacity(equipmentById('EQ-LAD-FBH-2420'));
  ok(c.lowerIsBetter === true, '利奥达 秒/炉 是"越低越好"（方向被记录，不靠调用方猜）');

  const d = normalizeCapacity(equipmentById('EQ-NG-GX1G26-60'));
  ok(d.value === null, '多档位产能归一值为 null（不是 0）', String(d.value));
  ok(d.reason.indexOf('档位') >= 0, '多档位不可归一的原因含「档位」', d.reason);
}

console.log('§3 红线①：跨厂商产能不可横比（兰迪 vs 北玻）');
const real = compareEquipment({ category: '钢化炉' });
const pairLGNG = capacitiesComparable('EQ-LG-A2436', 'EQ-NG-B-1P50');
{
  ok(pairLGNG.comparable === false, '兰迪金钢Ⅱ A2436 与 北玻 B-1P50 判不可比');
  ok(pairLGNG.code === 'CAPACITY_BASIS_DIFFERENT', '不可比原因是「前提不同」', pairLGNG.code);
  ok(pairLGNG.reason.indexOf('前提不同') >= 0, '不可比理由写明「前提不同」');
  ok(pairLGNG.groupKeyA !== pairLGNG.groupKeyB, '两条记录的口径键不同');

  const gA = real.groups.filter((g) => g.members.some((m) => m.equipmentId === 'EQ-LG-A2436'));
  const gB = real.groups.filter((g) => g.members.some((m) => m.equipmentId === 'EQ-NG-B-1P50'));
  ok(gA.length === 1 && gB.length === 1, '两条记录各自只属一个口径组');
  ok(gA[0].key !== gB[0].key, '两者不在同一口径组（不共表）');
  ok(!real.groups.some((g) => g.members.some((m) => m.equipmentId === 'EQ-LG-A2436') && g.members.some((m) => m.equipmentId === 'EQ-NG-B-1P50')), '不存在任何一张同时容纳两者的排序表');

  // 排序表在组边界必须重排名次：跨组不得延续名次（否则就是隐式跨组比较）
  let prevKey = null;
  let prevRank = 0;
  let boundaryOk = true;
  for (const e of real.ranked) {
    if (e.groupKey !== prevKey) {
      if (e.groupRank !== 1) boundaryOk = false;
      prevKey = e.groupKey;
    } else if (e.groupRank !== prevRank + 1) {
      boundaryOk = false;
    }
    prevRank = e.groupRank;
  }
  ok(boundaryOk, 'ranked 在每组开头 groupRank 从 1 重数（跨组不延续名次）');
  ok(real.groups.length >= 3, '钢化炉至少 3 个口径组', `实际 ${real.groups.length}`);
}

console.log('§4 红线②：同厂商同口径可比且排序稳定');
{
  const ngGroup = real.groups.find((g) => g.basisText && g.basisText.indexOf('炉次/小时') === 0);
  ok(!!ngGroup, '找到北玻同口径组');
  ok(ngGroup.capacityComparable === true, '北玻组内产能量可横比', ngGroup.capacityReason || '');
  ok(ngGroup.size >= 2, '北玻组内至少 2 台', `实际 ${ngGroup.size}`);
  // 产能名次按"产能数值"排，不按综合分排（综合分里还有功率/尺寸，会把 18 排在 19 前面）
  const ngCapacity = real.capacityTable.find((t) => t.groupKey === ngGroup.key);
  ok(!!ngCapacity, '北玻组进入产能排序表（可组内横比）');
  const capValues = ngCapacity.items.map((i) => i.value);
  const capDescending = capValues.every((v, i) => i === 0 || capValues[i - 1] >= v);
  ok(capDescending, '产能排序表按产能值降序', capValues.slice(0, 4).join(' ≥ '));
  ok(ngCapacity.items[0].model.indexOf('AD1E80') >= 0, '产能第一名 = AD1E80-GGT（24-26 炉次/小时）', ngCapacity.items[0].model);
  ok(ngGroup.members.every((m) => m.capacity.groupRank >= 1 && m.capacity.groupRank <= ngGroup.size), '组内每台都有唯一的产能名次');

  const again = compareEquipment({ category: '钢化炉' });
  ok(
    JSON.stringify(real.ranked.map((e) => e.equipmentId)) === JSON.stringify(again.ranked.map((e) => e.equipmentId)),
    '两次调用排序完全一致（可复现，无随机/时间依赖）'
  );
  const lgGroup = real.groups.find((g) => g.basisText && g.basisText.indexOf('炉/小时(白玻5mm,65%装载)') === 0);
  ok(!!lgGroup && lgGroup.capacityComparable === true, '兰迪 LD-A 同口径组内可比', lgGroup && lgGroup.basisText);
  ok(lgGroup.members[0].capacity.unit === '㎡/小时', '兰迪组折算量纲 = ㎡/小时', lgGroup.members[0].capacity.unit);
}

console.log('§5 红线③：三值逻辑（缺字段 = unknown，不是 false 也不是 true）');
const req6000 = { lengthMm: 6000, widthMm: 2440, thicknessMm: 6 };
const filtered = filterByRequirement({ category: '钢化炉', requirement: req6000 });
{
  ok(filtered.counts.total === 41, '筛选覆盖全部 41 条钢化炉记录', String(filtered.counts.total));
  ok(
    filtered.counts.fits + filtered.counts.unknown + filtered.counts.rejected === filtered.counts.total,
    '三值分组守恒（fits + unknown + rejected = total）',
    JSON.stringify(filtered.counts)
  );
  const ngEntry = filtered.unknown.find((e) => e.equipmentId === 'EQ-NG-B-1P50');
  ok(!!ngEntry, '北玻（无装载长度字段）落入 unknown 而非 rejected');
  ok(ngEntry && ngEntry.verdict === 'unknown', '北玻判定为三值里的 unknown', ngEntry && ngEntry.verdict);
  ok(!filtered.rejected.some((e) => e.equipmentId === 'EQ-NG-B-1P50'), '北玻没有被静默排除');

  const lgEntry = filtered.rejected.find((e) => e.equipmentId === 'EQ-LG-A2436');
  ok(!!lgEntry && lgEntry.verdict === 'no-fit', '兰迪 A2436（装载 3600 mm）判 no-fit');
  ok(lgEntry.reasons.some((r) => r.indexOf('3600') >= 0), 'no-fit 理由给出具体上界 3600 mm');

  const ladEntry = filtered.rejected.find((e) => e.equipmentId === 'EQ-LAD-FBH-2420');
  ok(!!ladEntry && ladEntry.verdict === 'no-fit', '利奥达（宽 2400 mm < 需求 2440 mm）判 no-fit');
  ok(ladEntry.reasons.some((r) => r.indexOf('2400') >= 0), '利奥达 no-fit 理由给出宽度上界 2400 mm');

  const judgedLad = evaluateSizeRequirement(equipmentById('EQ-LAD-FBH-2420'), { lengthMm: 6000, widthMm: 2440 });
  ok(judgedLad.verdict === 'no-fit', 'evaluateSizeRequirement：确定不符优先于未知', judgedLad.verdict);
  ok(judgedLad.detail.length.verdict === 'unknown', '长轴仍是 unknown（缺字段不塌陷成 false）');
  ok(judgedLad.detail.width.verdict === 'no-fit', '宽轴是 no-fit（有数据才敢判不符）');

  const onlyLen = filterByRequirement({ category: '钢化炉', requirement: { lengthMm: 6000 } });
  ok(onlyLen.unknown.some((e) => e.equipmentId === 'EQ-LAD-FBH-2420'), '只给长度需求时利奥达为 unknown（不会因宽度略小被当成装得下）');
  ok(onlyLen.unknown.some((e) => e.equipmentId === 'EQ-NG-B-1P50'), '只给长度需求时北玻为 unknown');
}

console.log('§6 利奥达「最大弧度 ≠ 装载长度」必须说清楚');
{
  const explained = explainExcluded('EQ-LAD-FBH-2420');
  ok(explained.found === true, '利奥达记录可定位');
  ok(explained.reason.indexOf('弧度') >= 0, '排除理由含「弧度」', explained.reason);
  ok(explained.reason.indexOf('装载长度') >= 0, '排除理由点明这不是装载长度');
  ok(explained.codes.indexOf('SIZE_UNKNOWN') >= 0, '排除码 = SIZE_UNKNOWN（未公布，不是不符）');

  const withReq = compareEquipment({ category: '钢化炉', filter: { requirement: { lengthMm: 6000 } } });
  const ladUnverified = withReq.unverified.find((e) => e.equipmentId === 'EQ-LAD-FBH-2420');
  ok(!!ladUnverified, '带长度需求时利奥达进「待确认」区（未公布 ≠ 装得下）');
  ok(ladUnverified.reason.indexOf('弧度') >= 0, '待确认区理由同样含「弧度」', ladUnverified.reason);

  const ngExplained = explainExcluded('EQ-NG-B-1P50');
  ok(ngExplained.reason.indexOf('宽度码') >= 0, '北玻排除理由点明「型号宽度码」', ngExplained.reason);
}

console.log('§7 打分可审计：breakdown 逐项列来源，缺失维度不进分母');
{
  const entry = real.ranked[0];
  ok(Object.keys(entry.breakdown).length === 5, 'breakdown 覆盖 5 个维度', Object.keys(entry.breakdown).join(','));
  const weightSum = Object.keys(DEFAULT_WEIGHTS).reduce((s, k) => s + DEFAULT_WEIGHTS[k], 0);
  ok(near(weightSum, 1), '默认权重合计 = 1', String(weightSum));
  ok(Object.keys(entry.breakdown).every((k) => entry.breakdown[k].weight === DEFAULT_WEIGHTS[k]), '每项权重与 DEFAULT_WEIGHTS 一致');

  let sum = 0;
  let available = 0;
  for (const k of Object.keys(entry.breakdown)) {
    const item = entry.breakdown[k];
    if (item.available) {
      sum += item.weight * item.normalized;
      available += item.weight;
    }
  }
  const recomputed = available > 0 ? sum / available : null;
  ok(near(entry.score, recomputed, 1e-3), '得分 = 可用维度加权和 / 可用权重和（可复算）', `${entry.score} vs ${recomputed}`);
  ok(near(entry.coverage * entry.totalWeight, available, 1e-2), 'coverage = 可用权重 / 总权重');

  const lg = real.ranked.find((e) => e.equipmentId === 'EQ-LG-A2436');
  ok(lg.breakdown.accuracy.available === false, '兰迪未公布精度 → 该维度 available=false');
  ok(lg.breakdown.accuracy.normalized === null, '未公布维度的 normalized 是 null（不是 0）', String(lg.breakdown.accuracy.normalized));
  ok(lg.breakdown.accuracy.weighted === 0, '未公布维度不加分也不扣分（weighted=0）');
  ok(lg.envelope.lengthMm === 3600 && lg.envelope.widthMm === 2440, '装载包络 3600×2440 mm', `${lg.envelope.lengthMm}×${lg.envelope.widthMm}`);
  ok(lg.provenance.confidence === 'high' && lg.provenance.sourceUrl, '出处可回溯（置信度 + 原始 URL）');

  const lad = real.ranked.find((e) => e.equipmentId === 'EQ-LAD-FBH-2420');
  ok(lad.envelope.lengthMm === null, '利奥达装载长度 = null（缺失 ≠ 0）', String(lad.envelope.lengthMm));
  ok(lad.breakdown.envelope.available === false, '利奥达装载面积维度不可用（长边未知 → 面积未知，不是 0）');
}

console.log('§8 权重参数化：改权重必须改变排序依据且 breakdown 同步');
{
  const heavy = compareEquipment({ category: '钢化炉', weights: { capacity: 0.6, envelope: 0.1, power: 0.05, accuracy: 0.05, confidence: 0.2 } });
  ok(heavy.weights.capacity === 0.6, '传入权重被采纳（capacity=0.6）', String(heavy.weights.capacity));
  ok(heavy.ranked[0].breakdown.capacity.weight === 0.6, 'breakdown 记录实际使用的权重', String(heavy.ranked[0].breakdown.capacity.weight));
  ok(
    JSON.stringify(heavy.ranked.map((e) => [e.equipmentId, e.score])) !== JSON.stringify(real.ranked.map((e) => [e.equipmentId, e.score])),
    '权重变化导致分数变化（不是写死的常数）'
  );
  const bad = compareEquipment({ category: '钢化炉', weights: { capacity: -1 } });
  ok(bad.weights.capacity === DEFAULT_WEIGHTS.capacity, '非法权重（负数）被忽略，回落到默认值');
}

console.log('§9 面板：静态审计（无 DOM 也要可 import、列宽收口、禁用 id、全中文）');
{
  const model = compareEquipment({ category: '钢化炉' });
  const html = panelHtml(model);
  const css = panelCss();
  const source = readFileSync(new URL('../src/ui/selection-panel.js', import.meta.url), 'utf8');

  ok(typeof globalThis.document === 'undefined', '测试环境确实没有 DOM（下面几条才有意义）');
  ok(createSelectionPanel({}) === null, '无 DOM 时 createSelectionPanel 返回 null 而不抛错');
  ok(mountSelectionPanel({}) === null, '无 DOM 时 mountSelectionPanel 返回 null 而不抛错');
  ok(html.length > 0, '纯字符串渲染可产出完整面板 HTML', `${html.length} 字节`);

  const colSum = SELECTION_PANEL_SPEC.columns.reduce((s, c) => s + c.widthPct, 0);
  const outSum = SELECTION_PANEL_SPEC.excludedColumns.reduce((s, c) => s + c.widthPct, 0);
  const pendSum = SELECTION_PANEL_SPEC.pendingColumns.reduce((s, c) => s + c.widthPct, 0);
  ok(colSum === 100, '主表列宽合计 = 100%（table-layout:fixed 下不存在超宽列）', String(colSum));
  ok(outSum === 100, '排除表列宽合计 = 100%', String(outSum));
  ok(pendSum === 100, '待确认表列宽合计 = 100%', String(pendSum));
  ok(css.indexOf('table-layout:fixed') >= 0, 'CSS 声明 table-layout:fixed');
  ok(css.indexOf('overflow-x:hidden') >= 0, 'CSS 声明 overflow-x:hidden（横向不溢出）');
  ok(css.indexOf('text-overflow:ellipsis') >= 0, 'CSS 声明 text-overflow:ellipsis（超长列以省略号收口）');
  ok(css.indexOf('white-space:nowrap') >= 0, 'CSS 声明 white-space:nowrap（单元格不换行撑高）');
  ok(css.indexOf('!important') < 0, 'CSS 不含 !important');
  const idHits = (css.match(/#[a-zA-Z][\w-]*/g) || []).filter((id) => !/^#[0-9a-f]{3,8}$/i.test(id)); // 排除十六进制色值
  ok(idHits.every((id) => id === '#' + SELECTION_PANEL_SPEC.id), 'CSS 只作用于 #selectionpanel，不碰其他 id', Array.from(new Set(idHits)).join(','));
  ok(!/#bottomdock|#contextbar|#keyhintbar|#keyhelp/.test(css + html), '样式与结构不引用 #bottomdock / #contextbar / #keyhintbar / #keyhelp');
  ok(!/getElementById\(\s*['"](bottomdock|contextbar|keyhintbar|keyhelp)/.test(source), '面板脚本不按 id 抓取底部条 / 上下文条 / 提示条');
  ok(/var\(--scada-/.test(css), '样式使用 --scada-* 变量（跟主题走）');
  ok(html.indexOf('未公布') >= 0, '缺字段渲染为「未公布」而非 0');

  // 每行单元格数 = 列数（列数错位会把表格撑宽）
  const firstTbody = html.slice(html.indexOf('<tbody>') + 7, html.indexOf('</tbody>'));
  const rows = (firstTbody.match(/<tr /g) || []).length;
  const cells = (firstTbody.match(/<td /g) || []).length;
  ok(rows > 0 && cells === rows * SELECTION_PANEL_SPEC.columns.length, '每行单元格数 = 主表列数', `${cells}/${rows} 行 × ${SELECTION_PANEL_SPEC.columns.length} 列`);

  const mediumModel = compareEquipment({ category: '夹胶高压釜' });
  const mediumHtml = panelHtml(mediumModel);
  ok(mediumModel.ranked.some((e) => e.confidence === 'medium'), '高压釜品类存在 medium 置信度机型（前置条件）');
  ok(mediumHtml.indexOf('中置信度') >= 0, 'medium 置信度机型在面板上显示「中置信度」');
  ok(mediumModel.ranked.every((e) => e.provenance.confidenceWarning || e.confidence === 'high'), 'medium/low 机型都带置信度提示文案');

  ok(panelHtml({}).indexOf('设备选型对比') >= 0, '空 model 渲染不抛错且保留标题');
  ok(panelCss() === css, 'panelCss() 纯函数幂等');
}

console.log('§10 反向自证：5 个变异体必须被抓');
{
  // 判据 1：跨口径不共表 + 组边界重排名次 + 两两不可比
  const guardCrossBasis = (view) => {
    const keysOf = (id) => view.groups.filter((g) => g.members.some((m) => m.equipmentId === id)).map((g) => g.key);
    const a = keysOf('EQ-LG-A2436');
    const b = keysOf('EQ-NG-B-1P50');
    if (a.length !== 1 || b.length !== 1 || a[0] === b[0]) return false;
    if (view.pairComparable !== false) return false;
    let prevKey = null;
    let prevRank = 0;
    for (const e of view.ranked) {
      if (e.groupKey !== prevKey) {
        if (e.groupRank !== 1) return false;
        prevKey = e.groupKey;
      } else if (e.groupRank !== prevRank + 1) {
        return false;
      }
      prevRank = e.groupRank;
    }
    return true;
  };
  const realView = { groups: real.groups, ranked: real.ranked, pairComparable: pairLGNG.comparable };
  ok(guardCrossBasis(realView), '真实现通过「跨口径不共表」判据');

  // 变异体 M1：把 capacityValue 裸数字直接排序（丢掉口径前提）
  const naiveSorted = (VENDOR_PARAMS.equipment || [])
    .filter((e) => e.category === '钢化炉' && e.capacityValue)
    .map((e) => ({ equipmentId: e.equipmentId, raw: Number(String(e.capacityValue).split('-')[0]), groupKey: 'ALL', groupRank: 0 }))
    .sort((x, y) => y.raw - x.raw);
  naiveSorted.forEach((e, i) => {
    e.groupRank = i + 1;
  });
  const naiveView = {
    groups: [{ key: 'ALL', members: naiveSorted.map((e) => ({ equipmentId: e.equipmentId })) }],
    ranked: naiveSorted,
    pairComparable: true,
  };
  ok(!guardCrossBasis(naiveView), '变异体 M1（裸数字跨口径排序）被抓');

  // 变异体 M2：缺字段当 0（→ 6000 mm 需求"超过装载上限 0 mm"被判 no-fit）
  const filteredLen = filterByRequirement({ category: '钢化炉', requirement: { lengthMm: 6000 } });
  const guardUnknownNotZero = (res) => {
    const ng = res.unknown.find((e) => e.equipmentId === 'EQ-NG-B-1P50');
    if (!ng || ng.verdict !== 'unknown') return false;
    return !res.rejected.some((e) => e.equipmentId === 'EQ-NG-B-1P50' && e.reasons.some((r) => r.indexOf('上限 0 mm') >= 0));
  };
  ok(guardUnknownNotZero(filteredLen), '真实现通过「缺字段不当 0」判据');
  const zeroFillMutant = {
    fits: filteredLen.fits,
    unknown: filteredLen.unknown.filter((e) => e.equipmentId !== 'EQ-NG-B-1P50'),
    rejected: filteredLen.rejected.concat([
      { equipmentId: 'EQ-NG-B-1P50', verdict: 'no-fit', reasons: ['需求长度 6000 mm 超过装载上限 0 mm'] },
    ]),
  };
  ok(!guardUnknownNotZero(zeroFillMutant), '变异体 M2（缺字段当 0 判 no-fit）被抓');

  // 变异体 M3：unknown 塌陷成 false（把"未公布"当"装不下"排除）
  const guardUnknownKept = (res) =>
    res.unknown.some((e) => e.equipmentId === 'EQ-NG-B-1P50') &&
    res.unknown.some((e) => e.equipmentId === 'EQ-LAD-FBH-2420') &&
    !res.fits.some((e) => e.equipmentId === 'EQ-NG-B-1P50');
  ok(guardUnknownKept(filteredLen), '真实现通过「unknown 单列」判据');
  const collapseMutant = { ...filteredLen, unknown: [], rejected: filteredLen.rejected.concat(filteredLen.unknown) };
  ok(!guardUnknownKept(collapseMutant), '变异体 M3（unknown 塌陷成 false）被抓');

  // 变异体 M4：空集合恒真（没有样本 → 全部"通过"）
  const guardEmptySetRed = (runner) => {
    try {
      const r = runner();
      return r && r.ok === false;
    } catch (err) {
      return err && err.code === 'ENVELOPE_EMPTY_SET';
    }
  };
  const fakeProfile = { equipmentId: 'FAKE', maxLengthMm: 3600, maxWidthMm: 2440 };
  // 对照组：非空集合必须给出结论，说明判据不是"一律判红"
  const realSingle = checkAgainstScene(fakeProfile, { label: '切割台', lengthM: 6.5, widthM: 3.4 });
  ok(realSingle.fits === true, '非空集合的包含判定正常给出结论（对照组，防止判据恒红）');
  ok(!guardEmptySetRed(() => ({ ok: true, results: [], summary: { total: 0 } })), '变异体 M4（空集合恒真）被抓');
  ok(guardEmptySetRed(() => checkAgainstSceneSet([], { label: '切割台', lengthM: 6.5, widthM: 3.4 })), '真实现对空集合抛 ENVELOPE_EMPTY_SET（空集合不判通过）');

  // 变异体 M5：把缺失维度当 0 塞进分母（分数被压低，与"可用权重和"不再吻合）
  const guardScoreRenormalized = (entry) => {
    let sum = 0;
    let available = 0;
    for (const k of Object.keys(entry.breakdown)) {
      const item = entry.breakdown[k];
      if (item.available) {
        sum += item.weight * item.normalized;
        available += item.weight;
      }
    }
    if (available <= 0) return false;
    return near(entry.score, sum / available, 1e-3) && entry.coverage <= 1 && entry.coverage >= 0;
  };
  const lgEntry = real.ranked.find((e) => e.equipmentId === 'EQ-LG-A2436');
  ok(guardScoreRenormalized(lgEntry), '真实现通过「缺失维度不进分母」判据', `coverage=${lgEntry.coverage}`);
  const zeroDenominatorMutant = (() => {
    let sum = 0;
    for (const k of Object.keys(lgEntry.breakdown)) {
      const item = lgEntry.breakdown[k];
      sum += item.available ? item.weight * item.normalized : 0;
    }
    return { ...lgEntry, score: sum }; // 分母写成 1.0，等价于把缺失当 0 计分
  })();
  ok(!guardScoreRenormalized(zeroDenominatorMutant), '变异体 M5（缺失维度当 0 进分母）被抓');
}

console.log('§11 品类信号：不认识品类必须显式报错，不许返回"看起来正常的空表"');
{
  // ① 正向全量覆盖：品类清单从快照去重派生，不手写（数据集增删品类时这里自动跟着变）
  const cats = Array.from(new Set((VENDOR_PARAMS.equipment || []).map((e) => e.category))).sort();
  ok(cats.length >= 10, '快照里有 ≥10 个品类（前置条件）', `${cats.length} 个`);
  const badCats = [];
  for (const c of cats) {
    const r = compareEquipment({ category: c });
    if (!(r.categoryKnown === true && r.reason === null && r.summary.total > 0)) badCats.push(c);
  }
  ok(badCats.length === 0, `全部 ${cats.length} 个正式品类都能识别且有记录`, badCats.join(',') || '无异常');
  ok(knownCategories().join(',') === cats.join(','), 'knownCategories() 与快照去重结果逐项一致');

  // ② 未知品类可区分：不存在的名字 —— 不能是"看起来正常的空结果"
  const bogus = compareEquipment({ category: '根本不存在的品类xyz' });
  ok(bogus.categoryKnown === false, '未知品类 categoryKnown=false');
  ok(bogus.reason === 'UNKNOWN_CATEGORY', '未知品类 reason=UNKNOWN_CATEGORY', String(bogus.reason));
  ok(bogus.ranked.length === 0 && bogus.groups.length === 0 && bogus.excluded.length === 0, '未知品类不产出任何排序表/分组（空表不是结论）');
  ok(bogus.notes[0].indexOf('不在数据集里') >= 0, '首条 note 直接说明品类名不认识', bogus.notes[0]);
  ok(bogus.availableCategories.length === cats.length && bogus.availableCategories.join(',') === cats.join(','), '同时给出可选品类清单（调用方不用翻源码）');
  ok(bogus.categoryMessage.indexOf('根本不存在的品类xyz') >= 0, '提示里回显调用方传的名字，便于排错');

  // ③ 别名归一：内部简称与正式品类的排序结果逐项一致（不是只比长度）
  const viaAlias = compareEquipment({ category: '钢化' });
  const viaReal = compareEquipment({ category: '钢化炉' });
  const aliasIds = viaAlias.ranked.map((e) => e.equipmentId);
  const realIds = viaReal.ranked.map((e) => e.equipmentId);
  ok(viaAlias.categoryKnown === true && viaAlias.categoryResolved === '钢化炉', '「钢化」被解析为正式品类「钢化炉」', String(viaAlias.categoryResolved));
  ok(aliasIds.length === realIds.length && aliasIds.every((id, i) => id === realIds[i]), '「钢化」与「钢化炉」的 equipmentId 序列逐项一致', `${aliasIds.length} 条`);
  ok(viaAlias.categoryAlias && viaAlias.categoryAlias.lossy === false, '「钢化」映射无损（仅名字不同）');
  ok(compareEquipment({ category: '切割' }).categoryResolved === '切割机', '「切割」→「切割机」');
  ok(compareEquipment({ category: '磨边' }).categoryResolved === '磨边机', '「磨边」→「磨边机」');
  ok(compareEquipment({ category: '中空' }).categoryResolved === '中空线', '「中空」→「中空线」');
  ok(compareEquipment({ category: '清洗' }).categoryResolved === '清洗机', '「清洗」→「清洗机」');

  // ④ 有损映射必须披露：夹胶 → 夹胶高压釜（批次工艺），不悄悄并进夹胶切割机
  const lam = compareEquipment({ category: '夹胶' });
  ok(lam.categoryResolved === '夹胶高压釜', '「夹胶」→「夹胶高压釜」');
  ok(lam.categoryAlias.lossy === true, '「夹胶」映射被标记 lossy=true（有损）');
  ok(lam.categoryMessage.indexOf('夹胶切割机') >= 0, '有损说明点名另有「夹胶切割机」未被纳入', lam.categoryMessage);
  ok(lam.categoryMessage.indexOf('批次') >= 0, '有损说明写明高压釜是批次工艺、不可与连续设备横比');
  ok(!lam.ranked.some((e) => e.category === '夹胶切割机'), '有损映射不会把夹胶切割机偷偷并进来');

  // ⑤ 内部工序位置名（待切割）不硬凑：明确未知，而不是猜成切割机
  const waiting = compareEquipment({ category: '待切割' });
  ok(waiting.categoryKnown === false && waiting.reason === 'UNKNOWN_CATEGORY', '「待切割」是工序位置而非设备品类 → 明确 UNKNOWN_CATEGORY');

  // ⑥ 正式品类但该品类下没有记录 → 另一种 reason（用注入空记录验证，不改数据集）
  const emptyStatus = categoryStatus('钢化炉', []);
  ok(emptyStatus.known === true, '正式品类即使没有记录也仍是 known=true（品类本身认识）');
  ok(emptyStatus.reason === 'NO_EQUIPMENT_IN_CATEGORY', '正式品类无记录 → NO_EQUIPMENT_IN_CATEGORY（与拼错区分开）', String(emptyStatus.reason));
  ok(emptyStatus.message.indexOf('没有机型记录') >= 0, '无记录时给中文说明，而非只回空数组');

  // ⑦ filterByRequirement 用同一套品类信号
  ok(filterByRequirement({ category: '不存在xyz' }).categoryKnown === false, 'filterByRequirement 也报 categoryKnown=false');
  ok(filterByRequirement({ category: '钢化' }).counts.total === compareEquipment({ category: '钢化' }).summary.total, 'filterByRequirement 与 compareEquipment 对别名解析结果一致');

  // ⑧ 面板：不认识品类 / 有损映射都要在界面上看得见
  const bogusHtml = panelHtml(bogus);
  ok(bogusHtml.indexOf('品类名未识别') >= 0, '面板对未知品类显示「品类名未识别」红字提示');
  ok(panelHtml(lam).indexOf('映射提示（有损）') >= 0, '面板对有损映射显示「映射提示（有损）」');

  // ⑨ 变异体 ×2
  const guardKnownCategory = (view) => view.categoryKnown === true && view.reason === null && view.summary.total > 0 && view.ranked.length > 0;
  ok(guardKnownCategory(viaReal), '真实现通过「已知品类」判据');
  const alwaysKnownMutant = { ...bogus, categoryKnown: true, reason: null, categoryMessage: null, notes: viaReal.notes };
  ok(!guardKnownCategory(alwaysKnownMutant), '变异体 M6（categoryKnown 恒 true，把未知品类装成正常空表）被抓');
  ok(!guardKnownCategory({ categoryKnown: true, reason: null, summary: { total: 0 }, ranked: [] }), '变异体 M6b（categoryKnown 恒 true + 空 summary）被抓');

  const guardAliasCoverage = (view) => {
    const ids = view.ranked.map((e) => e.equipmentId);
    return view.categoryKnown === true && ids.length === realIds.length && ids.every((id, i) => id === realIds[i]);
  };
  ok(guardAliasCoverage(viaAlias), '真实现通过「别名逐项一致」判据');
  const noAliasMutant = { ...viaAlias, categoryKnown: false, reason: 'UNKNOWN_CATEGORY', ranked: [], groups: [] };
  ok(!guardAliasCoverage(noAliasMutant), '变异体 M7（删掉别名归一 → 「钢化」变未知品类，排序为空）被抓');
}

console.log('');
console.log(`[test-selection] 通过 ${pass} / 失败 ${fail}`);
if (fail > 0) process.exit(1);
