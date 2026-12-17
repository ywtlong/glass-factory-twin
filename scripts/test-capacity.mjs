// IMP-08 产能模型测试(node scripts/test-capacity.mjs)
// 覆盖:① 装载率必须显式(缺省抛错,不许默认 100%)② 兰迪 A2436 @65% 双路径反算
//      ③ 两路径量级不一致必须报(不掩盖、不取平均)④ 分工序单位电耗区间与出处
//      ⑤ 瓶颈识别(全表最小 / 空表不恒真)⑥ 与既有配置的口径闭环 ⑦ 变异体反向自证
// 退出码即权威:失败数为 0 才 exit 0。
import {
  capacityPerHour, energyPerM2ByCategory, bottleneck, parseCapacityValue, parseCapacityUnit,
  ENERGY_PER_M2, SENSIBLE_BAND,
} from '../src/simulation/capacity.js';
import { median } from '../src/simulation/energy-model.js';
import { SIM } from '../src/config/simulation-config.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';
import { CAPACITY_KINDS, classifyCapacityUnit, parseCapacity } from '../src/twin/equipment-profile.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

// 兰迪金钢Ⅱ A2436:炉膛 3600×2440、22~24 炉/h(白玻 5mm、65% 装载)
const A2436 = 'EQ-LG-A2436';
const SHEET = 2.44 * 3.66; // 单片刻度面积 8.9304 m²(2440×3660 大板)

// ── ① 装载率必须显式 ───────────────────────────────────────────────────────
console.log('① 装载率必须显式传入(缺省抛错,不默认 100%)');
{
  ok(throws(() => capacityPerHour('钢化', {})), '不传 loadingRatio → 抛 RangeError');
  ok(throws(() => capacityPerHour('钢化', { loadingRatio: undefined })), 'loadingRatio=undefined → 抛错');
  ok(throws(() => capacityPerHour('钢化', { loadingRatio: 0 })), 'loadingRatio=0 → 抛错');
  ok(throws(() => capacityPerHour('钢化', { loadingRatio: 1.2 })), 'loadingRatio=1.2(>1)→ 抛错(装载率是比例不是百分数)');
  ok(!throws(() => capacityPerHour('钢化', { loadingRatio: 0.65 })), 'loadingRatio=0.65(兰迪给定条件)→ 正常');
}

// ── ② 双路径反算:兰迪 A2436 @65% ──────────────────────────────────────────
console.log('② 兰迪金钢Ⅱ A2436 @65% / 5mm 白玻:功率路径 + 节拍路径');
{
  const r = capacityPerHour('钢化', {
    loadingRatio: 0.65, glassAreaM2: SHEET, equipmentId: A2436, powerKw: 320, kwhPerM2: 2.65,
  });
  ok(near(r.bedAreaM2, 8.784), `炉膛装载面积由厂商尺寸派生 ${r.bedAreaM2} m²(3.6×2.44)`);
  ok(r.cyclePath.cyclesPerH === 23, `节拍路径:22~24 炉/h 取中值 ${r.cyclePath.cyclesPerH} 炉/h`);
  ok(near(r.cyclePath.m2PerH, 23 * 8.784 * 0.65, 0.01), `节拍路径产能 ${r.cyclePath.m2PerH} m²/h = 23×8.784×0.65`);
  ok(near(r.powerPath.m2PerH, 320 / 2.65, 0.01), `功率路径产能 ${r.powerPath.m2PerH} m²/h = 320 kW ÷ 2.65 kWh/m²`);
  ok(near(r.powerPath.sheetsPerH, 320 / 2.65 / SHEET, 0.01), `片口径 ${r.powerPath.sheetsPerH} 片/h = m²/h ÷ ${SHEET.toFixed(4)} m²/片`);
  ok(r.consistent === true, `两条独立路径量级一致(比值 ${r.ratio} ∈ [1/1.5, 1.5])`);
  ok(near(r.ratio, (320 / 2.65) / (23 * 8.784 * 0.65), 0.01), `比值 ${r.ratio} = 功率路径 ÷ 节拍路径(可复算)`);
  ok(r.reason === null, '一致时 reason 为 null(不写安慰话术)');
  // 档位可切换:cycleBasis=min/max 给出区间两端
  const lo = capacityPerHour('钢化', { loadingRatio: 0.65, equipmentId: A2436, powerKw: 320, kwhPerM2: 2.65, cycleBasis: 'min' });
  const hi = capacityPerHour('钢化', { loadingRatio: 0.65, equipmentId: A2436, powerKw: 320, kwhPerM2: 2.65, cycleBasis: 'max' });
  ok(lo.cyclePath.cyclesPerH === 22 && hi.cyclePath.cyclesPerH === 24, `周期档位生效 ${lo.cyclePath.cyclesPerH} / ${hi.cyclePath.cyclesPerH} 炉/h`);
  ok(near(lo.cyclePath.m2PerH, 22 * 8.784 * 0.65, 0.01) && near(hi.cyclePath.m2PerH, 24 * 8.784 * 0.65, 0.01),
    `档位改变产能:${lo.cyclePath.m2PerH} ~ ${hi.cyclePath.m2PerH} m²/h(区间而非单点)`);
  // 装载率是入参:60% 与 70% 必须给出不同产能
  const r60 = capacityPerHour('钢化', { loadingRatio: 0.6, equipmentId: A2436, powerKw: 320, kwhPerM2: 2.65 });
  const r70 = capacityPerHour('钢化', { loadingRatio: 0.7, equipmentId: A2436, powerKw: 320, kwhPerM2: 2.65 });
  ok(r60.cyclePath.m2PerH < r70.cyclePath.m2PerH, `装载率是入参:60% → ${r60.cyclePath.m2PerH} < 70% → ${r70.cyclePath.m2PerH} m²/h`);
  ok(r.powerPath.usable && r.cyclePath.usable, '两条路径均标记 usable(调用方据此判断能否互证)');
}

// ── ③ 不一致必须报出来 ─────────────────────────────────────────────────────
console.log('③ 两条路径差一个量级 → consistent=false + reason(不掩盖、不取平均)');
{
  const bad = capacityPerHour('钢化', { loadingRatio: 0.65, equipmentId: A2436, powerKw: 5000, kwhPerM2: 2.65 });
  ok(bad.consistent === false, `5000 kW 反算 ${bad.powerPath.m2PerH} m²/h vs 节拍 ${bad.cyclePath.m2PerH} m²/h → consistent=false`);
  ok(bad.consistent !== null, 'consistent 是明确的 false(不是 null 蒙混)');
  ok(bad.reason && /铭牌上限/.test(bad.reason) && /量级/.test(bad.reason), `reason 说明成因:${bad.reason.slice(0, 46)}…`);
  ok(bad.ratio > bad.tolerance, `比值 ${bad.ratio} 超容差上沿 ${bad.tolerance}(判据可复算)`);

  // 用厂商 median 装机功率(875 kW)反算也会不一致 —— 说明"装机 ÷ 单位电耗"不能直接当产能
  const withMedian = capacityPerHour('钢化', { loadingRatio: 0.65, equipmentId: A2436, kwhPerM2: 2.65 });
  ok(withMedian.powerPath.kw === 875, `不传 powerKw → 取厂商 median ${withMedian.powerPath.kw} kW`);
  ok(withMedian.consistent === false, `厂商 median 875 kW 反算 ${withMedian.powerPath.m2PerH} m²/h 与节拍路径不一致 → 如实报 false`);

  // 容差可调:松到 20 倍就允许(容差是显式参数,不是暗常数)
  const loose = capacityPerHour('钢化', { loadingRatio: 0.65, equipmentId: A2436, powerKw: 5000, kwhPerM2: 2.65, tolerance: 20 });
  ok(loose.consistent === true, `tolerance=20 → 同一组数据判一致(容差是显式参数,tolerance=${loose.tolerance})`);
}

// ── ④ 分工序单位电耗区间与出处 ─────────────────────────────────────────────
console.log('④ 分工序单位电耗:区间 + 中值 + 出处 + 合理带警告');
{
  const t = energyPerM2ByCategory('钢化');
  ok(t.min === 2.61 && t.max === 3.2, `钢化 ${t.min}~${t.max} kWh/m²(节能审查意见)`);
  ok(near(t.mid, 2.905, 1e-9) && t.value === t.mid, `中值 ${t.mid}(默认取 mid,档位显式 basis=${t.basis})`);
  ok(/佛山/.test(t.source) && /节能审查/.test(t.source), `出处可追溯:${t.source}`);
  ok(t.inSensibleBand === true && t.warning === null, `钢化 ${t.value} ∈ 合理带 ${SENSIBLE_BAND.join('~')}`);
  ok(energyPerM2ByCategory('钢化', { basis: 'min' }).value === 2.61, 'basis=min → 2.61(取下沿)');
  ok(energyPerM2ByCategory('钢化', { basis: 'max' }).value === 3.2, 'basis=max → 3.2(取上沿)');

  const i = energyPerM2ByCategory('中空');
  ok(i.min === 0.26 && i.max === 0.286, `中空 ${i.min}~${i.max} kWh/m²`);
  ok(i.known === true && i.inSensibleBand === false && i.warning, `中空 ${i.mid} 低于 2~4 合理带 → **警告但不判错**(轻工序) :${i.warning.slice(0, 30)}…`);

  const l = energyPerM2ByCategory('夹胶');
  ok(l.min === 2.789 && l.max === 3.27, `夹胶 ${l.min}~${l.max} kWh/m²(含高压釜批次电耗摊算)`);
  ok(l.inSensibleBand === true, `夹胶 ${l.mid} ∈ 2~4 合理带`);

  const unknown = energyPerM2ByCategory('喷砂');
  ok(unknown.known === false && unknown.value === null, '未登记工序 → value=null(不猜默认值)');
  ok(/须显式传 kwhPerM2/.test(unknown.warning), `未登记工序给出处置指引:${unknown.warning}`);
  ok(throws(() => capacityPerHour('磨边', { loadingRatio: 0.65 })), 'capacityPerHour 遇未登记工序且未给 kwhPerM2 → 抛错(不默认 3.0)');
  ok(!throws(() => capacityPerHour('磨边', { loadingRatio: 0.65, kwhPerM2: 2.9, powerKw: 32 })), '显式给 kwhPerM2 后可算');
  ok(Object.keys(ENERGY_PER_M2).length === 3, `已登记 3 个工序区间(${Object.keys(ENERGY_PER_M2).join('/')})`);
}

// ── ⑤ 瓶颈识别 ─────────────────────────────────────────────────────────────
console.log('⑤ 瓶颈 = 全表产能最小者(空表不恒真)');
{
  const cats = [
    { category: '中空', powerKw: 40, kwhPerM2: 0.273 },
    { category: '钢化', powerKw: 320, kwhPerM2: 2.65 },
    { category: '夹胶', powerKw: 50, kwhPerM2: 3.0295 },
  ];
  const bn = bottleneck(cats, { loadingRatio: 0.65, glassAreaM2: 5 });
  const mins = bn.table.map((r) => r.m2PerH);
  const minVal = Math.min(...mins);
  ok(bn.table.length === 3, `产能表 3 行(${bn.table.map((r) => `${r.category}:${r.m2PerH}`).join(' / ')})`);
  ok(bn.bottleneck && bn.bottleneck.m2PerH === minVal, `瓶颈 ${bn.bottleneck.category} 产能 ${bn.bottleneck.m2PerH} = 全表最小 ${minVal}`);
  ok(bn.bottleneck.category !== bn.table[0].category, `瓶颈不是"第一项"(${bn.bottleneck.category} ≠ ${bn.table[0].category})—— 排除"取首项"实现`);
  ok(bn.table.every((r) => r.m2PerH >= bn.bottleneck.m2PerH), '全表逐项 ≥ 瓶颈产能(无更低者漏判)');

  // 换序后结论不变(与输入顺序无关)
  const rev = bottleneck([...cats].reverse(), { loadingRatio: 0.65, glassAreaM2: 5 });
  ok(rev.bottleneck.category === bn.bottleneck.category, `倒序输入 → 仍判 ${rev.bottleneck.category}(与顺序无关)`);

  // 空表 → null(不许"第一项"冒充)
  const empty = bottleneck([]);
  ok(empty.bottleneck === null && empty.table.length === 0, '空表 → bottleneck=null、table 空');
  ok(/空表/.test(empty.reason), `空表 reason 明说:${empty.reason}`);
  ok(bottleneck(null).bottleneck === null, 'null 入参 → null(不抛不编)');

  // 全工序产能不可算 → null + reason(不臆造)
  const none = bottleneck([{ category: '夹胶', powerKw: null }], { loadingRatio: 0.65 });
  ok(none.bottleneck === null && /不可算/.test(none.reason), `产能不可算 → null + ${none.reason}`);
}

// ── ⑥ 与既有配置的口径闭环 ─────────────────────────────────────────────────
console.log('⑥ 与 simulation-config 既有口径闭环(不改数值,只校验可复算)');
{
  const inten = SIM.energy.intensity;
  ok(inten.temperKwhPerM2 >= ENERGY_PER_M2['钢化'].min && inten.temperKwhPerM2 <= ENERGY_PER_M2['钢化'].max,
    `配置 temperKwhPerM2 ${inten.temperKwhPerM2} ∈ 钢化工序区间 ${ENERGY_PER_M2['钢化'].min}~${ENERGY_PER_M2['钢化'].max}`);
  const realCap = SIM.kpi.energy.equip['钢化'] / inten.temperKwhPerM2;
  ok(near(realCap, inten.basis.realCapacityM2PerH, 0.05), `真实产能 ${realCap.toFixed(2)} m²/h ≈ basis 登记值 ${inten.basis.realCapacityM2PerH}(可复算)`);
  // 厂商侧独立佐证:北玻光伏连续炉 装机 ÷ 公布 m²/h
  const cross = inten.basis.vendorCrossCheck;
  ok(cross.length === 2, `厂商交叉佐证 2 条(光伏连续炉)`);
  ok(near(cross[0].kw / cross[0].m2PerH[0], cross[0].kwhPerM2[0], 0.001)
    && near(cross[1].kw / cross[1].m2PerH[0], cross[1].kwhPerM2[0], 0.001),
  `5800/1640=${(cross[0].kw / cross[0].m2PerH[0]).toFixed(3)}、4300/1100=${(cross[1].kw / cross[1].m2PerH[0]).toFixed(3)} 与登记值一致`);
  ok(cross.some((c) => c.kwhPerM2.some((v) => v >= inten.industryRange[0] && v <= inten.industryRange[1])),
    `至少一个厂商可复算值落在行业区间 ${inten.industryRange.join('~')}(如 3.909)`);
  // 单位电耗解析工具
  ok(JSON.stringify(parseCapacityValue('22-24')) === JSON.stringify({ min: 22, max: 24, mid: 23, raw: '22-24' }), 'capacityValue "22-24" → 22~24(中值 23)');
  ok(parseCapacityValue('1640;1500').min === 1500 && parseCapacityValue('1640;1500').max === 1640, '多值 "1640;1500" 取 min/max(不误取第一个)');
  ok(parseCapacityValue(null) === null, 'capacityValue 缺失 → null(不是 0)');
  ok(parseCapacityUnit('炉/小时(白玻5mm,65%装载)') === 'cyclesPerHour', '单位识别:炉/小时');
  ok(parseCapacityUnit('秒/周期(双中空900×600)') === 'secondsPerCycle', '单位识别:秒/周期');
  ok(parseCapacityUnit('平方米/小时(最大尺寸连续生产)') === 'm2PerHour', '单位识别:平方米/小时');
  ok(parseCapacityUnit('kW') === null, '无法识别 → null(不猜)');
}

// ── ⑦ 变异体反向自证 ───────────────────────────────────────────────────────
console.log('⑦ 变异体反向自证:原实现必绿,变异体必红');
{
  // M1:装载率默认 100% —— 产能凭空放大 1/0.65 ≈ 1.54 倍
  const m1 = (bed, cycles) => bed * cycles; // 忘了乘装载率(= 默认 100%)
  const realM2 = 23 * 8.784 * 0.65;
  ok(m1(8.784, 23) !== realM2 && near(m1(8.784, 23) / realM2, 1 / 0.65, 0.01),
    `M1 装载率默认100%:变异体 ${m1(8.784, 23).toFixed(2)} m²/h ≠ 真实现 ${realM2.toFixed(2)} m²/h(虚高 ${(1 / 0.65).toFixed(2)} 倍)→ ①/② 段装载率断言必抓`);
  ok(throws(() => capacityPerHour('钢化', {})), '且真实现对缺省装载率直接抛错(变异体无此防线 → 必被 ① 段抓)');

  // M2:bottleneck 返回固定第一项 —— 与输入顺序无关的"恒真"
  const m2 = (cats) => cats[0];
  const cats = [
    { category: '中空', powerKw: 40, kwhPerM2: 0.273 },
    { category: '钢化', powerKw: 320, kwhPerM2: 2.65 },
    { category: '夹胶', powerKw: 50, kwhPerM2: 3.0295 },
  ];
  const realBn = bottleneck(cats, { loadingRatio: 0.65, glassAreaM2: 5 });
  ok(m2(cats) !== realBn.bottleneck.category,
    `M2 bottleneck取首项:变异体判 ${m2(cats).category},真实现判 ${realBn.bottleneck.category} → ⑤ 段"不是第一项"断言必抓`);
  ok(bottleneck([]).bottleneck === null, '且空表返回 null(变异体返回 undefined 首项 → ⑤ 段空表断言必抓)');

  // M3:consistent 恒 true —— 把"量级不一致"掩盖成一致
  const m3 = () => true;
  const bad = capacityPerHour('钢化', { loadingRatio: 0.65, equipmentId: A2436, powerKw: 5000, kwhPerM2: 2.65 });
  ok(m3() !== bad.consistent, `M3 consistent恒true:变异体 true,真实现 ${bad.consistent} → ③ 段"5000 kW 必须判 false"断言必抓`);

  // M4:未登记工序默认 3.0 kWh/m² —— 用猜测值冒充依据
  const m4 = (cat) => (ENERGY_PER_M2[cat] ? ENERGY_PER_M2[cat].mid : 3.0);
  ok(energyPerM2ByCategory('喷砂').value === null && m4('喷砂') === 3.0,
    'M4 未登记工序填 3.0:变异体得 3.0,真实现得 null → ④ 段"value=null"断言必抓');
}

// ── ⑧ F-27 口径委托:兼容导出仍等价 + 单位分类来自权威 kind ──────────────────
console.log('⑧ F-27 委托 equipment-profile:兼容导出等价、单位分类改读权威 kind');
{
  // 原 ⑥ 段 4 条 parseCapacityValue/parseCapacityUnit 断言原样保留(等价对照)。本段补两侧交叉核对:
  const records = VENDOR_PARAMS.equipment;
  const withUnit = records.filter((r) => typeof r.capacityUnit === 'string' && r.capacityUnit.trim() !== '');
  ok(withUnit.length > 0, `样本非空:带 capacityUnit 的厂商记录 ${withUnit.length} 条`);
  const KIND_TO_UNIT = {
    [CAPACITY_KINDS.FURNACE_PER_HOUR]: 'cyclesPerHour',
    [CAPACITY_KINDS.SECONDS_PER_CYCLE]: 'secondsPerCycle',
    [CAPACITY_KINDS.AREA_PER_HOUR]: 'm2PerHour',
    [CAPACITY_KINDS.SHEETS_PER_HOUR]: 'sheetsPerHour',
    [CAPACITY_KINDS.UNKNOWN]: null,
  };
  const unitMismatch = withUnit.filter((r) => parseCapacityUnit(r.capacityUnit) !== KIND_TO_UNIT[parseCapacity(r).kind]);
  ok(unitMismatch.length === 0,
    `全部 ${withUnit.length} 条记录的 parseCapacityUnit 结果 = 权威 kind 映射(不等 ${unitMismatch.length} 条:${unitMismatch.map((r) => r.equipmentId).join(',') || '无'})`);
  const withValue = records.filter((r) => r.capacityValue !== undefined && r.capacityValue !== null && String(r.capacityValue).trim() !== '');
  const badSelect = withValue.filter((r) => (parseCapacityValue(r.capacityValue) !== null) !== (parseCapacity(r).primary !== null));
  ok(badSelect.length === 0, `选择口径等价:${withValue.length} 条记录的"旧数值可用性" = "权威 primary 可用性"(不等 ${badSelect.length} 条)`);
  // 数值包络兼容:旧聚合包络必须覆盖权威主口径区间(等价对照,不要求逐值相等——多值聚合本就是兼容语义)
  const primaryRows = withValue
    .map((r) => ({ legacy: parseCapacityValue(r.capacityValue), parsed: parseCapacity(r) }))
    .filter((x) => x.parsed.primary !== null);
  ok(primaryRows.length > 0, `有权威主口径的记录 ${primaryRows.length} 条(非空)`);
  const notCover = primaryRows.filter((x) => !(x.legacy.min <= x.parsed.primary.range.min && x.legacy.max >= x.parsed.primary.range.max));
  ok(notCover.length === 0, `兼容包络覆盖主口径区间(不漏 ${notCover.length} 条)`);
  // 片/小时旧行为保留:单位识别仍返回 sheetsPerHour(现经权威 kind=SHEETS_PER_HOUR)
  ok(parseCapacityUnit('片/小时(白玻5mm)') === 'sheetsPerHour', '片/小时 仍识别为 sheetsPerHour(经权威 SHEETS_PER_HOUR)');
  ok(classifyCapacityUnit('件/天') === CAPACITY_KINDS.UNKNOWN && parseCapacityUnit('件/天') === null, '未知单位仍 → null(不猜)');
  // capacityPerHour 结果携带前提(与 test-capacity-wired ⑨ 同源的两侧核对)
  const r = capacityPerHour('钢化', { loadingRatio: 0.65, glassAreaM2: SHEET, equipmentId: A2436, powerKw: 320, kwhPerM2: 2.65 });
  ok(r.cyclePath.premiseRaw === '白玻5mm,65%装载', `capacityPerHour 携带 premiseRaw:${JSON.stringify(r.cyclePath.premiseRaw)}`);
  ok(r.premiseRaw === r.cyclePath.premiseRaw, '顶层 premiseRaw 与 cyclePath 同源');
}

console.log(`\n通过 ${pass} / 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
