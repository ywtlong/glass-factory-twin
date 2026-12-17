// IMP-02 设备档案层（EquipmentProfile）纯逻辑测试。
// 覆盖：快照接入与档案字段、三种产能口径（炉/h、秒/炉、㎡/h）换算、每炉片数由装载尺寸派生、
//      kVA→kW 功率因数假设、装载包络 ≠ 设备外形、单片厚度口径、低/中置信闸门，
//      以及 6 个变异体反向自证（3600→360、kVA 当 kW、缺字段当 0、装载当外形、低置信出数、口径混用）。
// 运行：node scripts/test-equipment-profile.mjs（退出码即权威：0 通过 / 非 0 失败）
import { VENDOR_PARAMS, SOURCE_SHA256 } from '../src/config/vendor-params.generated.js';
import {
  CAPACITY_KINDS,
  DEFAULT_POWER_FACTOR,
  DEFAULT_TYPICAL_SHEET_LENGTH_MM,
  DEFAULT_TYPICAL_SHEET_WIDTH_MM,
  PROFILE_REASONS,
  createProfile,
  listProfiles,
  parseCapacity,
  parseCapacityRanges,
  classifyCapacityUnit,
  parseCondition,
  cycleSeconds,
  powerKw,
  envelopeM,
  thicknessRangeMm,
} from '../src/twin/equipment-profile.js';
import { basisLabel } from '../src/config/param-basis.js';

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
  ok(JSON.stringify(actual) === JSON.stringify(expected), name, `实际=${JSON.stringify(actual)} 期望=${JSON.stringify(expected)}`);
};
const near = (actual, expected, eps, name) => {
  ok(typeof actual === 'number' && Math.abs(actual - expected) <= eps, name, `实际=${actual} 期望≈${expected}（容差 ${eps}）`);
};

// ---------- 1. 快照接入：数据非空且可溯源 ----------
ok(Array.isArray(VENDOR_PARAMS.equipment) && VENDOR_PARAMS.equipment.length > 0, '厂商快照设备记录非空', String(VENDOR_PARAMS.equipment.length));
ok(/^[0-9a-f]{64}$/.test(SOURCE_SHA256), 'SOURCE_SHA256 是 64 位十六进制', SOURCE_SHA256.slice(0, 12) + '…');
eq(VENDOR_PARAMS.sourceSha256, SOURCE_SHA256, '快照内 sha256 与导出常量一致');
eq(listProfiles().length, VENDOR_PARAMS.equipment.length, '每条快照记录都能建出档案（无遗漏无重复）');
const p2436 = createProfile('EQ-LG-A2436');
ok(p2436 !== null, 'createProfile 命中兰迪金钢Ⅱ A2436');
eq(p2436.model, '金钢Ⅱ A2436', '档案带型号');
eq(p2436.category, '钢化炉', '档案带品类');
eq(p2436.confidence, 'high', '档案带置信度');
eq(p2436.vendorName, '洛阳兰迪玻璃机器股份有限公司', '档案带厂商中文名');
eq(p2436.provenance.sourceSha256, SOURCE_SHA256, '档案 provenance 带源数据 sha256');
eq(p2436.provenance.basisSourceLevel, 'FITTED', '档案 provenance 标注对应来源等级 FITTED');
ok(typeof p2436.sourceUrl === 'string' && p2436.sourceUrl.startsWith('https://'), '档案带可回溯来源 URL');
eq(createProfile('EQ-NOT-EXIST'), null, '找不到的设备返回 null（不抛异常、不造假档案）');
eq(createProfile(''), null, '空 id 返回 null');
eq(createProfile(null), null, '非字符串 id 返回 null');
ok(typeof p2436.derived.cycleSeconds === 'function' && typeof p2436.derived.powerKw === 'function', '档案自带派生方法（cycleSeconds / powerKw）');
near(p2436.derived.cycleSeconds().value, 156.5, 0.05, '档案派生方法算出的节拍与函数式调用一致');

// ---------- 2. 产能口径解析：把前提解析成结构化条件，而不是裸数字 ----------
const capLG = p2436.capacity;
eq(capLG.kind, CAPACITY_KINDS.FURNACE_PER_HOUR, '金钢Ⅱ 产能口径为炉/小时');
eq(capLG.primary.perHour, { min: 22, max: 24, nominal: 23, raw: '22-24' }, '主口径数值 22–24 炉/h');
eq(capLG.primary.condition.glassType, '白玻', '主口径前提：白玻');
eq(capLG.primary.condition.thicknessMm, 5, '主口径前提：5 mm');
eq(capLG.primary.condition.loadingRatio, 0.65, '主口径前提：65% 装载');
ok(capLG.alternatives.length === 1, '金钢Ⅱ 记录一个备选口径', String(capLG.alternatives.length));
eq([capLG.alternatives[0].perHour.min, capLG.alternatives[0].perHour.max], [15, 20], '备选口径 15–20 炉/h（Low-E）');
ok(capLG.alternatives[0].perHour.raw.includes('Low-E'), '备选口径原值保留 Low-E 前提');
eq(capLG.alternatives[0].condition.glassType, 'Low-E', '备选口径前提：Low-E');
ok(capLG.primary.condition.glassType !== capLG.alternatives[0].condition.glassType, '主/备口径的玻璃品种没有被混成一个');

const capLD = createProfile('EQ-LG-LDAA2436').capacity;
eq(capLD.primary.perHour.min, 15, '兰迪 LD-A 主口径 15 炉/h');
eq(capLD.alternatives.length, 0, 'LD-A 没有备选口径');
ok(capLD.primary.perHour.min !== capLG.primary.perHour.min, 'LD-A 与金钢Ⅱ 的产能数值不同（不同口径）');

const capNG = createProfile('EQ-NG-TG-1S60').capacity;
eq(capNG.kind, CAPACITY_KINDS.FURNACE_PER_HOUR, '北玻产能口径为炉次/小时');
eq(capNG.primary.condition.thicknessMm, 6, '北玻前提：6 mm（不是 5 mm）');
eq(capNG.primary.condition.maxSheetAreaM2, 2, '北玻前提：单片≤2 ㎡');
eq(capNG.primary.condition.singleStation, true, '北玻前提：单工位');

const capLAD = createProfile('EQ-LAD-FBH-2420').capacity;
eq(capLAD.kind, CAPACITY_KINDS.SECONDS_PER_CYCLE, '利奥达产能口径为秒/炉');
eq(capLAD.primary.seconds.min, 240, '利奥达 240 秒/炉');

const capLiSEC = createProfile('EQ-LISEC-VELOCITY-PLUS').capacity;
eq(capLiSEC.kind, CAPACITY_KINDS.SECONDS_PER_CYCLE, 'LiSEC 中空线口径为秒/周期');
eq(capLiSEC.primary.seconds.min, 16, 'LiSEC 16 秒/双中空');
eq(capLiSEC.primary.condition.pieceSizeMm.lengthMm, 900, 'LiSEC 前提写入单片 900×600（长边 900）');
eq(capLiSEC.primary.condition.sheetType, '双中空', 'LiSEC 前提写入片型双中空');
eq(capLiSEC.primary.condition.sealing, '热熔胶', 'LiSEC 前提写入封边方式热熔胶');

const capPV = createProfile('EQ-NG-GX1G26-60').capacity;
eq(capPV.kind, CAPACITY_KINDS.AREA_PER_HOUR, '光伏连续炉口径为平方米/小时');
ok(capPV.warnings.some((w) => w.code === 'PREMISE_AMBIGUOUS'), '多值缺前提时给出 PREMISE_AMBIGUOUS 警告');
eq(parseCondition('白玻5mm,65%装载').loadingRatio, 0.65, 'parseCondition 解析装载率');
eq(parseCapacity({ capacityValue: '1', capacityUnit: '件/天' }).kind, CAPACITY_KINDS.UNKNOWN, '未知单位不瞎套换算');

// SHEETS_PER_HOUR（片/小时，数据集口径表列明的单位）+ 委托给 capacity.js 的原语（F-27）
const capSheets = parseCapacity({ capacityValue: '120', capacityUnit: '片/小时(白玻5mm)' });
eq(capSheets.kind, CAPACITY_KINDS.SHEETS_PER_HOUR, '片/小时 归为 SHEETS_PER_HOUR（不再落 UNKNOWN）');
eq(capSheets.primary.sheetsPerHour.min, 120, '片/小时 主口径数值 120');
eq(capSheets.premiseRaw, '白玻5mm', '片/小时 记录保留前提原文');
eq(classifyCapacityUnit('炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)'), CAPACITY_KINDS.FURNACE_PER_HOUR, 'classifyCapacityUnit 只判单位头（分号备选段不干扰）');
eq(classifyCapacityUnit('片/小时'), CAPACITY_KINDS.SHEETS_PER_HOUR, 'classifyCapacityUnit 识别片/小时');
eq(classifyCapacityUnit(''), CAPACITY_KINDS.UNKNOWN, '空单位 → UNKNOWN（不猜）');
const ranges = parseCapacityRanges('1640;1500');
eq(ranges.length, 2, 'parseCapacityRanges 切出两个顶层数值段');
eq([ranges[0].range.min, ranges[1].range.min], [1640, 1500], 'parseCapacityRanges 逐段区间不改写原值');
eq(parseCapacityRanges(null).length + parseCapacityRanges('').length, 0, '空值 → 空数组（不抛错）');

// ---------- 3. 换算基数常量必须具名且可覆盖 ----------
eq(DEFAULT_POWER_FACTOR, 0.8, '功率因数默认 0.8 写成具名常量');
eq([DEFAULT_TYPICAL_SHEET_LENGTH_MM, DEFAULT_TYPICAL_SHEET_WIDTH_MM], [3660, 2440], '典型原片尺寸 3660×2440 具名常量');

// ---------- 4. 炉节拍：3600 / 炉每小时 / 每炉片数 ----------
const c2436 = cycleSeconds('EQ-LG-A2436');
eq(c2436.available, true, 'A2436 可换算节拍');
near(c2436.value, 156.5, 0.05, 'A2436 名义节拍 156.5 s/片（23 炉/h，每炉 1 片）');
near(c2436.perCycleS.max, 163.6, 0.05, 'A2436 单炉周期上限 163.6 s/炉（22 炉/h）');
near(c2436.perCycleS.min, 150, 0.05, 'A2436 单炉周期下限 150 s/炉（24 炉/h）');
eq(c2436.unit, 's/片', 'A2436 单位 s/片');
eq(c2436.sheetsPerCycle, 1, 'A2436 每炉 1 片（装载放不下整张原片，钳到 1 并披露）');
ok(c2436.warnings.some((w) => w.code === 'SHEETS_CLAMPED_TO_ONE'), '钳到 1 片时必须出警告');
ok(c2436.assumption.includes('65% 装载') && c2436.assumption.includes('白玻'), 'assumption 写明厂商前提（白玻 5mm 65% 装载）');
ok(c2436.assumption.includes('3600'), 'assumption 写明 3600 换算基数');
eq(c2436.basis, 'VENDOR', '节拍标注 basis=VENDOR');
eq(c2436.basisLabel, basisLabel('VENDOR'), '节拍带中文口径标签');

const c3080 = cycleSeconds('EQ-LG-A3080');
eq(c3080.sheetsPerCycle, 2, 'A3080 装载 8000×3000 可铺 2 张典型原片');
near(c3080.value, 78.3, 0.05, 'A3080 每炉 2 片 → 78.3 s/片');
ok(c3080.value < c2436.value, '大炉摊薄后单片节拍更短');

// 典型原片尺寸是显式入参：换基数必须换结果（证明没有硬编码）
const c3080Custom = cycleSeconds('EQ-LG-A3080', { typicalSheetLengthMm: 2440, typicalSheetWidthMm: 1830 });
eq(c3080Custom.sheetsPerCycle, 3, '换典型原片 2440×1830 后 A3080 每炉 3 片');
near(c3080Custom.value, 52.2, 0.05, '换基数后单片节拍 52.2 s/片（基数生效）');
eq(cycleSeconds('EQ-LG-A2436', { sheetsPerCycle: 2 }).sheetsPerCycle, 2, 'sheetsPerCycle 可显式覆盖');

const cLD = cycleSeconds('EQ-LG-LDAA2436');
near(cLD.value, 240, 0.05, 'LD-A A2436 节拍 240 s/片（15 炉/h）');
ok(cLD.value > c2436.value + 80, '口径对照：LD-A(240) 明显慢于金钢Ⅱ(156.5)，未混用两个口径');

const cNG = cycleSeconds('EQ-NG-TG-1S60');
near(cNG.value, 189.5, 0.05, '北玻 TG-1S60 节拍 189.5 s/片（19 炉/h，每炉 1 片）');
eq(cNG.sheetsPerCycle, 1, '北玻单片≤2㎡ 单工位 → 每炉 1 片');
ok(cNG.condition.thicknessMm !== c2436.condition.thicknessMm, '兰迪 5mm 与北玻 6mm 前提不同，未混用');
ok(cNG.assumption.includes('单片≤2 ㎡'), '北玻 assumption 写明单片≤2 ㎡');

const cLAD = cycleSeconds('EQ-LAD-FBH-2420');
near(cLAD.value, 240, 0.05, '利奥达 240 s/炉');
eq(cLAD.unit, 's/炉', '利奥达缺装载尺寸 → 只给秒/炉，不硬折单片');
eq(cLAD.sheetsPerCycle, null, '利奥达每炉片数未知（null，不是 0）');

const cLiSEC = cycleSeconds('EQ-LISEC-VELOCITY-PLUS');
near(cLiSEC.value, 16, 0.05, 'LiSEC 16 s/件');
eq(cLiSEC.unit, 's/件', 'LiSEC 单位 s/件');
ok(cLiSEC.assumption.includes('900×600') && cLiSEC.assumption.includes('双中空'), 'LiSEC assumption 带 900×600 双中空前提');

const cPV = cycleSeconds('EQ-NG-GX1G26-60');
ok(Number.isFinite(cPV.value) && cPV.value > 0, '㎡/h 口径也能换算成秒/片', String(cPV.value));
ok(cPV.assumption.includes('8.93'), '㎡/h 换算写明单片面积 8.93 ㎡');

const cRC350 = cycleSeconds('EQ-GLASTON-RC350');
eq(cRC350.available, false, 'RC350 未给产能 → 不可换算');
eq(cRC350.value, null, 'RC350 节拍为 null（不填默认值）');
eq(cRC350.reason, PROFILE_REASONS.NO_VENDOR_CAPACITY, 'RC350 原因是 NO_VENDOR_CAPACITY');
eq(cycleSeconds('NOPE').reason, PROFILE_REASONS.PROFILE_NOT_FOUND, '未知设备节拍返回 PROFILE_NOT_FOUND');

// 片/小时（SHEETS_PER_HOUR，F-27 收编）：120 片/h → 30 s/片，前提随 assumption 走
const sheetsProfile = { id: 'SYN-SHEETS', provenance: p2436.provenance, confidence: 'high', capacity: capSheets, size: { maxLengthMm: 2440, maxWidthMm: 1830 } };
const cSheets = cycleSeconds(sheetsProfile);
eq(cSheets.available, true, '片/小时 记录可换算节拍');
near(cSheets.value, 30, 0.05, '片/小时 120 片/h → 节拍 30 s/片');
eq(cSheets.unit, 's/片', '片/小时 节拍单位 s/片');
ok(cSheets.assumption.includes('白玻') && cSheets.assumption.includes('5 mm 厚'), '片/小时 节拍 assumption 写明前提（白玻、5 mm 厚）');

// 口径不一致只警告不外推
const cMismatch = cycleSeconds('EQ-LG-A2436', { loadingRatio: 1, thicknessMm: 6 });
ok(cMismatch.warnings.some((w) => w.code === 'LOADING_RATIO_MISMATCH'), '装载率与厂商前提不符 → 警告');
ok(cMismatch.warnings.some((w) => w.code === 'THICKNESS_MISMATCH'), '厚度与厂商前提不符 → 警告');
near(cMismatch.value, c2436.value, 1e-9, '口径不符时不偷偷线性外推（数值不变）');

// ---------- 5. 置信度闸门 ----------
const cLow = cycleSeconds('EQ-GLASTON-RC200');
eq(cLow.available, false, 'low 置信记录不得参与推算');
eq(cLow.value, null, 'low 置信节拍为 null');
eq(cLow.reason, PROFILE_REASONS.LOW_CONFIDENCE, 'low 置信原因 LOW_CONFIDENCE');
eq(cycleSeconds('EQ-GLASTON-RC200', { allowConfidence: ['high', 'medium', 'low'] }).reason, PROFILE_REASONS.LOW_CONFIDENCE, 'low 即使显式列白名单也拒绝');
eq(powerKw('EQ-GLASTON-RC200').reason, PROFILE_REASONS.LOW_CONFIDENCE, 'low 置信功率也被拒绝');
const cMediumDefault = powerKw('EQ-YT-AC-DN2650-6000');
eq(cMediumDefault.reason, PROFILE_REASONS.MEDIUM_CONFIDENCE_OPT_IN, 'medium 置信默认需 opt-in');
near(powerKw('EQ-YT-AC-DN2650-6000', { allowConfidence: ['high', 'medium'] }).value, 120, 0.05, 'opt-in 后 medium 记录可用（120 kW）');

// ---------- 6. 装机功率：kVA ≠ kW ----------
const pw2436 = powerKw('EQ-LG-A2436');
eq(pw2436.available, true, 'A2436 可换算功率');
near(pw2436.value, 640, 0.05, '800 kVA × 0.8 功率因数 = 640 kW');
eq(pw2436.assumed, true, 'kVA 换算是假设（assumed=true）');
eq(pw2436.kva, 800, '返回值保留原始 kVA');
ok(pw2436.assumption.includes('功率因数') && pw2436.assumption.includes('kVA≠kW'), 'assumption 写明 kVA≠kW 与功率因数假设');
near(powerKw('EQ-LG-A2436', { powerFactor: 0.9 }).value, 720, 0.05, '功率因数可覆盖：0.9 → 720 kW');
eq(powerKw('EQ-LG-A2436', { powerFactor: 0 }).reason, PROFILE_REASONS.INVALID_POWER_FACTOR, '功率因数 0 拒绝');
eq(powerKw('EQ-LG-A2436', { powerFactor: 1.5 }).reason, PROFILE_REASONS.INVALID_POWER_FACTOR, '功率因数 >1 拒绝');

const pwNG = powerKw('EQ-NG-TG-1S60');
near(pwNG.value, 2000, 0.05, '北玻 TG-1S60 直接用 2000 kW');
eq(pwNG.assumed, false, '厂商直接给 kW 时不是假设值');
const pwBOT = powerKw('EQ-BOT-363EVO');
near(pwBOT.value, 19.2, 0.05, 'Bottero 24 kVA → 19.2 kW');
const pwNone = powerKw('EQ-HEGLA-RCKT4526');
eq(pwNone.available, false, '无功率字段的记录不可换算');
eq(pwNone.value, null, '无功率字段返回 null（不填 0）');
eq(pwNone.reason, PROFILE_REASONS.NO_VENDOR_POWER, '原因是 NO_VENDOR_POWER');

// ---------- 7. 装载包络 ≠ 设备外形 ----------
const env2436 = envelopeM('EQ-LG-A2436');
eq(env2436.available, true, 'A2436 有装载包络');
eq(env2436.loadingEnvelope.lengthM, 3.6, '装载包络长边 3.6 m');
eq(env2436.loadingEnvelope.widthM, 2.44, '装载包络短边 2.44 m');
near(env2436.loadingEnvelope.areaM2, 8.784, 0.001, '装载包络面积 8.784 ㎡');
eq(env2436.machineFootprint, null, '设备外形恒为 null（厂商未给外形尺寸）');
eq(env2436.footprintReason, PROFILE_REASONS.NO_VENDOR_FOOTPRINT, '外形缺失有明确原因码');
ok(env2436.disclaimer.includes('不是'), '返回值明确写出装载尺寸不是机器尺寸');
eq(envelopeM('EQ-NG-TG-1S60').loadingEnvelope, null, '北玻未给装载尺寸 → 包络 null');
eq(envelopeM('EQ-NG-TG-1S60').reason, PROFILE_REASONS.NO_VENDOR_LOADING_SIZE, '包络缺失原因 NO_VENDOR_LOADING_SIZE');
eq(envelopeM('EQ-GLASTON-RC200').reason, PROFILE_REASONS.LOW_CONFIDENCE, 'low 置信尺寸不用于包络');

// ---------- 8. 单片厚度 ≠ 中空/夹胶总厚度 ----------
const th2436 = thicknessRangeMm('EQ-LG-A2436');
eq([th2436.minMm, th2436.maxMm], [4, 19], 'A2436 厚度区间 4–19 mm');
eq(th2436.singleGlazingOnly, true, '厚度区间标记为单片口径');
ok(th2436.note.includes('中空') && th2436.note.includes('夹胶'), 'note 说明中空/夹胶总厚度另计');
eq(thicknessRangeMm('EQ-NG-TG-1S60').reason, PROFILE_REASONS.NO_VENDOR_THICKNESS, '北玻未给厚度 → NO_VENDOR_THICKNESS');
eq([thicknessRangeMm('EQ-LG-LDAA3080').minMm, thicknessRangeMm('EQ-LG-LDAA3080').maxMm], [5, 22], 'LD-A A3080 厚度 5–22 mm');

// ---------- 9. 变异体：故意写错的本地实现，必须被同一断言抓住 ----------
// 变异体 1：把 3600 写成 360
const mutantSeconds = (perHour, sheets) => 360 / perHour / sheets;
ok(!(Math.abs(mutantSeconds(23, 1) - c2436.value) <= 0.05), '变异体1（3600→360）算得 15.65，与 156.5 断言不符 → 必红');

// 变异体 2：kVA 当 kW 直接用
const mutantKvaAsKw = (kva) => kva;
ok(mutantKvaAsKw(800) !== 640, '变异体2（kVA 当 kW）得 800 ≠ 640 → 必红');

// 变异体 3：缺失字段当 0
const mutantMissingAsZero = () => 0;
ok(mutantMissingAsZero() !== null && powerKw('EQ-HEGLA-RCKT4526').value === null, '变异体3（缺失当 0）不满足 null 断言 → 必红');

// 变异体 4：把装载尺寸当设备外形
const mutantFootprint = (profile) => profile.size.maxLengthMm / 1000;
ok(mutantFootprint(p2436) !== null, '变异体4 给出外形 3.6 m（非 null），违反「外形无依据必须 null」 → 必红');

// 变异体 5：low 置信直接出数（把 RC200 的 810 kW 当可用）
const mutantIgnoresConfidence = (profile) => profile.power.installedPowerKw;
eq(mutantIgnoresConfidence(createProfile('EQ-GLASTON-RC200')), 810, '变异体5 直出 810 kW');
eq(powerKw('EQ-GLASTON-RC200').value, null, '变异体5 违反真实实现的 null + LOW_CONFIDENCE 断言 → 必红');

// 变异体 6：口径混用（拿 LD-A 的 15 炉/h 当金钢Ⅱ 的口径）
const mutantCrossBasis = 3600 / 15 / 1;
ok(!(Math.abs(mutantCrossBasis - c2436.value) <= 0.05), '变异体6（口径混用）得 240 ≠ 156.5 → 必红');
near(mutantCrossBasis, cLD.value, 1e-9, '口径混用值恰好等于 LD-A 的真实节拍，说明两个口径确实不同');

console.log(`\n[test-equipment-profile] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
