// 节拍口径解析层(tempo):IMP-04 / IMP-05 / IMP-06(2026-12-04)
// 定位:把"厂商产能数字 + 产能单位里夹带的前提"换算成**结构化的秒/片**,
//      并把前提原样随结果返回 —— 数字与前提必须同时出现,不得只给裸数字。
//
// 为什么单独一层(三个口径坑,都是真坑):
//   ① 钢化炉:数据集里同一个"炉/h"在不同厂/不同型号下前提完全不同 ——
//      兰迪金钢Ⅱ 22~24 炉/h 是「5mm 白玻、65% 装载」;兰迪 LD-A 15 炉/h 是
//      「另一炉型、5mm 白玻、65% 装载」;北玻「炉次/h」是「6mm 白玻、全版、
//      单工位、单片 ≤2㎡」。三组数字不能直接比大小,更不能拿 22 当"秒"用。
//      换算成秒/片还须显式给出**每炉片数**(由装载尺寸派生或人工覆盖,不许猜)。
//   ② 中空线:节拍随规格变化。秒/站 = (板长 + 站间距) ÷ 线速,大板必然慢;
//      厂商 16 s/周期 是「双中空 900×600 + 热熔胶」小片条件,套到 1.8×2.4 m
//      大板就是口径错误。缺线速/规格时返回 null + reason,绝不回退某个固定秒数。
//   ③ 夹胶线:辊压段(连续,秒级)与高压釜(批次,4~5 h/釜)是两种物理过程,
//      返回两个字段(roller / autoclave),不许加成一个数。
//
// 纪律:纯逻辑 —— 零 THREE / 零 DOM / 零文件 IO / 零 Date.now() / 零外部依赖,
//      node 可直接 import(守卫:scripts/test-tempo.mjs)。
// 说明:本层不读配置文件也不改任何演示数值;上层(simulation-config.js 的
//      tempoBasis 段)只做口径标注,档位切换时按需调用本层取值。

/** 口径档位(与 IMP-03 param-basis 对齐:DEMO 演示压缩值 / VENDOR 厂商推算 / MEASURED 现场实测)
 *  说明:三个字符串与 src/config/param-basis.js 的 PARAM_BASIS_IDS **一字不差**
 *  (DEMO / VENDOR / MEASURED),上层可把它原样透传给 basisLabel() 等 UI 工具,
 *  不另立一套词表;但本层刻意**不 import** 该模块 —— 保持零依赖、node 直跑可测,
 *  档位文案(「厂商样本推算值」「现场实测数据尚未采集」)一律由 UI 侧按 param-basis 统一输出。 */
export const TEMPO_BASIS = Object.freeze({
  DEMO: 'DEMO', // 演示压缩值:保视觉节奏,不代表真实产能
  VENDOR: 'VENDOR', // 厂商公开参数推算:必须带前提
  MEASURED: 'MEASURED', // 现场实测:当前未采集,fail-closed 返回 null
});

/** MEASURED 空数据集的披露文案。
 *  **单一事实源在** src/config/param-basis.js(其 MEASURED_EMPTY.reason 与 resolveBasis 的三处
 *  兜底文案均为同一句);本层不 import 它(零依赖纪律),但保留同一句**逐字**文案,好让 tempo
 *  能独立给出可读披露而不依赖调用方拼串。改动必须两边同改:scripts/test-tempo.mjs 的 ⑥-c
 *  直接读 param-basis.js 源码比对这句字面量,任一侧漂了立刻判红(禁止"两套说法")。 */
export const MEASURED_DISCLOSURE = '现场实测数据尚未采集';

/** 产能单位家族(只认这四类;别的单位不猜) */
export const CAPACITY_FAMILY = Object.freeze({
  CYCLES_PER_HOUR: 'CYCLES_PER_HOUR', // 炉/小时、炉次/小时
  SECONDS_PER_CYCLE: 'SECONDS_PER_CYCLE', // 秒/炉
  SECONDS_PER_PERIOD: 'SECONDS_PER_PERIOD', // 秒/周期(中空线)
  AREA_PER_HOUR: 'AREA_PER_HOUR', // 平方米/小时(光伏连续炉)
});

// ------------------------------------------------------------
// 基础工具(纯函数)
// ------------------------------------------------------------

/** 四舍五入到 n 位小数(仅用于可读性,不用于隐藏精度) */
function round(v, n = 3) {
  if (!Number.isFinite(v)) return null;
  const p = 10 ** n;
  return Math.round(v * p) / p;
}

/**
 * 解析"区间"文本:"22-24" / "15" / "4-5" / "3~5"(含全角破折号)
 * 返回 { min, max, mid, single, raw };不可解析返回 null
 */
function parseRange(text) {
  const raw = String(text == null ? '' : text);
  const s = raw.replace(/\s+/g, '');
  if (!s) return null;
  const m = s.match(/(\d+(?:\.\d+)?)(?:[-~–—](\d+(?:\.\d+)?))?/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] === undefined ? a : Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  return { min, max, mid: (min + max) / 2, single: min === max, raw };
}

/** 解析产能单位属于哪个家族;不认识返回 null(不猜) */
function parseFamily(capacityUnit) {
  const u = String(capacityUnit == null ? '' : capacityUnit);
  if (!u) return null;
  if (/炉次?\s*\/\s*小时/.test(u)) return CAPACITY_FAMILY.CYCLES_PER_HOUR;
  if (/秒\s*\/\s*炉/.test(u)) return CAPACITY_FAMILY.SECONDS_PER_CYCLE;
  if (/秒\s*\/\s*周期/.test(u)) return CAPACITY_FAMILY.SECONDS_PER_PERIOD;
  if (/平方米\s*\/\s*小时|㎡\s*\/\s*h/i.test(u)) return CAPACITY_FAMILY.AREA_PER_HOUR;
  return null;
}

/**
 * 从产能单位里把"前提"拆成结构化字段(这是本层的核心:前提不许留在字符串里)。
 * 字段语义:
 *   thicknessMm      前提玻璃厚度(mm);缺失 = 厂商没写,不是 0
 *   loadFrac         装载率(0~1);"全版"按 1 记并标注来源
 *   maxSheetAreaM2   单片面积上限(㎡),北玻口径用
 *   mode             工位模式:单片单工位 / 双中空 / 三玻
 *   testPanelMm      厂商测算该产能时用的板规格(mm),中空线用
 *   glazingType      玻璃品种(白玻 / Low-E)
 *   sealing          封边方式(热熔胶)
 *   secondaryRanges  单位串里另写的第二套口径原文(只披露、不混算)
 */
function parsePremise(capacityUnit) {
  const raw = String(capacityUnit == null ? '' : capacityUnit);
  // 单位串可能同时写两套口径(如「炉/小时(白玻5mm,65%装载);15-20(Low-E5mm)」),
  // 只取**第一段**作为主口径,其余段落原样留给 disclosure,绝不把两套前提混成一套。
  const segments = raw.split(/[;；]/);
  const primary = (segments[0] || '').trim();
  const secondary = segments.slice(1).join(';').trim();
  const u = primary;
  const th = u.match(/(\d+(?:\.\d+)?)\s*mm/i);
  const load = u.match(/(\d+(?:\.\d+)?)\s*%\s*装载/);
  const fullPlate = /全版/.test(u);
  const area = u.match(/(?:≤|<=)\s*(\d+(?:\.\d+)?)\s*(?:㎡|m²|m2|平方米)/);
  const panel = u.match(/(\d{3,4})\s*[×xX*]\s*(\d{3,4})/);
  const loadFrac = load ? Number(load[1]) / 100 : (fullPlate ? 1 : null);
  const mode = /单片/.test(u)
    ? '单片单工位'
    : (/双中空/.test(u) ? '双中空' : (/三玻|三中空/.test(u) ? '三玻' : null));
  return {
    thicknessMm: th ? Number(th[1]) : null,
    loadFrac: Number.isFinite(loadFrac) ? loadFrac : null,
    loadFracSource: load
      ? `${load[1]}% 装载`
      : (fullPlate ? '全版(厂商写「全版」,装载率按 1 记)' : null),
    maxSheetAreaM2: area ? Number(area[1]) : null,
    mode,
    testPanelMm: panel ? { lengthMm: Number(panel[1]), widthMm: Number(panel[2]) } : null,
    glazingType: /Low-E/i.test(u) ? 'Low-E' : (/白玻/.test(u) ? '白玻' : null),
    sealing: /热熔胶/.test(u) ? '热熔胶' : null,
    secondaryRanges: secondary || null,
    raw,
  };
}

/** 炉型系列(用于判定"能否横比"):模型名首段,如「金钢Ⅱ A2436」→「金钢Ⅱ」 */
function furnaceSeries(model) {
  const m = String(model == null ? '' : model).trim();
  if (!m) return null;
  return m.split(/[\s(（]+/)[0] || null;
}

// ------------------------------------------------------------
// ① 钢化炉:炉/h → 秒/片(中间函数)
// ------------------------------------------------------------

/**
 * 把「炉/小时」或「秒/炉」口径换算成秒/片(中间函数,上层 resolveTemperTempo 调用)。
 *
 * @param {string} capacityValue 产能原值,如 "22-24"
 * @param {string} capacityUnit  产能原单位(前提就藏在这里),如 "炉/小时(白玻5mm,65%装载)"
 * @param {number} sheetsPerCycle 每炉片数(必须显式;由装载尺寸派生或人工覆盖)
 * @param {object} opts { basis }
 * @returns 成功:{ ok:true, secondsPerSheet, secondsPerCycle, secondsPerSheetRange,
 *                  secondsPerCycleRange, cyclesPerHour, sheetsPerCycle, premise, ... }
 *          失败:{ ok:false, secondsPerSheet:null, secondsPerCycle:null, reason, assumption, ... }
 *          失败一律 null + reason,不给 0、不给行业平均值。
 */
export function cyclesToSheets(capacityValue, capacityUnit, sheetsPerCycle, opts = {}) {
  const basis = opts.basis || TEMPO_BASIS.VENDOR;
  const family = parseFamily(capacityUnit);
  const premise = parsePremise(capacityUnit);

  const fail = (reason, assumption, extra = {}) => ({
    ok: false,
    secondsPerSheet: null,
    secondsPerCycle: null,
    secondsPerSheetRange: { fast: null, slow: null },
    secondsPerCycleRange: { fast: null, slow: null },
    cyclesPerHour: null,
    sheetsPerCycle: null,
    reason,
    basis,
    family,
    premise,
    assumption,
    disclosure: extra.disclosure || '',
  });

  if (!family) {
    return fail('UNIT_UNRECOGNIZED', `产能单位「${capacityUnit}」不在可换算家族内(炉/小时、秒/炉、秒/周期、平方米/小时),不做猜测换算。`);
  }
  if (family === CAPACITY_FAMILY.AREA_PER_HOUR) {
    return fail('UNIT_AREA_NOT_FURNACE_CYCLE', `产能单位是「${capacityUnit}」(平方米/小时),这是连续面积产能口径,不能折算成"秒/炉";须另按板面积换算。`);
  }
  if (family === CAPACITY_FAMILY.SECONDS_PER_PERIOD) {
    return fail('UNIT_IG_PERIOD_NOT_FURNACE_CYCLE', `产能单位是「${capacityUnit}」(秒/周期),那是中空线口径,与钢化炉炉/h 不可互换;中空请用 resolveIgTempo。`);
  }

  const sheets = Number(sheetsPerCycle);
  if (!Number.isFinite(sheets) || sheets <= 0) {
    return fail('SHEETS_PER_CYCLE_UNKNOWN', '每炉片数未知:炉/h 是"炉"的产能,换成"片"必须显式给出每炉片数(由装载尺寸派生或人工覆盖);本层不猜(猜 1 片还是 2 片会让秒/片差一倍)。');
  }
  if (premise.thicknessMm === null) {
    return fail('PREMISE_NO_THICKNESS', `产能单位「${capacityUnit}」未声明玻璃厚度前提;同一台炉 5mm 与 6mm 的炉/h 不同,缺前提不换算。`);
  }
  if (premise.loadFrac === null) {
    return fail('PREMISE_NO_LOAD', `产能单位「${capacityUnit}」未声明装载率前提(如 65% 装载 / 全版);装载率直接决定每炉片数,缺前提不换算。`);
  }
  const r = parseRange(capacityValue);
  if (!r) {
    return fail('NO_RANGE', `产能原值「${capacityValue}」不是可解析的数值/区间,不换算。`);
  }

  // 秒/炉 与 炉/h 互为倒数;两个方向都保留 fast(快端)/slow(慢端)
  let cyclesPerHour;
  let secondsPerCycleRange;
  let secondsPerCycle;
  if (family === CAPACITY_FAMILY.CYCLES_PER_HOUR) {
    cyclesPerHour = { min: r.min, max: r.max, mid: r.mid };
    secondsPerCycleRange = { fast: 3600 / r.max, slow: 3600 / r.min };
    secondsPerCycle = 3600 / r.mid; // 用炉/h 中值取倒数(与「3600 ÷ 23 炉/h」同口径)
  } else {
    secondsPerCycleRange = { fast: r.min, slow: r.max };
    secondsPerCycle = r.mid;
    cyclesPerHour = { min: 3600 / r.max, max: 3600 / r.min, mid: 3600 / r.mid };
  }

  const secondsPerSheet = secondsPerCycle / sheets;
  return {
    ok: true,
    family,
    basis,
    sheetsPerCycle: sheets,
    cyclesPerHour,
    secondsPerCycle: round(secondsPerCycle),
    secondsPerSheet: round(secondsPerSheet),
    secondsPerCycleRange: { fast: round(secondsPerCycleRange.fast), slow: round(secondsPerCycleRange.slow) },
    secondsPerSheetRange: { fast: round(secondsPerCycleRange.fast / sheets), slow: round(secondsPerCycleRange.slow / sheets) },
    sheetsPerHour: round(3600 / secondsPerSheet, 2),
    premise: {
      thicknessMm: premise.thicknessMm,
      loadFrac: premise.loadFrac,
      loadFracSource: premise.loadFracSource,
      sheetsPerCycle: sheets,
      mode: premise.mode,
      glazingType: premise.glazingType,
      maxSheetAreaM2: premise.maxSheetAreaM2,
      secondaryRanges: premise.secondaryRanges,
      family,
    },
    reason: null,
    assumption: `秒/片 = 3600 ÷ 炉/h ÷ 每炉片数 = 3600 ÷ ${r.mid} ÷ ${sheets} ≈ ${round(secondsPerSheet, 2)} s(前提:${premise.thicknessMm} mm ${premise.glazingType || '玻璃'},${premise.loadFracSource})。`,
    disclosure: r.single ? `厂商只给出单值 ${r.min}(无区间),按单点使用,不虚构上下限。` : '',
  };
}

/** 前提签名:口径完全相同才允许直接比较秒/片 */
function premiseKeyOf(res) {
  const p = res && res.premise;
  if (!p) return null;
  const parts = [p.family, p.series, p.thicknessMm, p.loadFrac, p.mode == null ? '未声明' : p.mode, p.maxSheetAreaM2 == null ? '-' : p.maxSheetAreaM2, p.sheetsPerCycle == null ? '-' : p.sheetsPerCycle];
  if (parts.some((v) => v === null || v === undefined)) return null;
  return parts.join('|');
}

/**
 * 两组换算结果能否直接横比(秒/片)。
 * 前提不同(炉型/厚度/装载率/工位模式/单片面积上限/每炉片数)→ false。
 * 这是"三家的炉/h 数字不能比大小"的代码化表达:比较前先比前提。
 */
export function comparable(a, b) {
  const ka = premiseKeyOf(a);
  const kb = premiseKeyOf(b);
  if (!ka || !kb) return false; // 前提缺失 = 无从比较
  if (!(a.secondsPerSheet > 0) || !(b.secondsPerSheet > 0)) return false;
  return ka === kb;
}

/**
 * 由装载尺寸派生每炉片数(两种排向取多),不猜:
 * 炉膛装载 L×W 与板 pl×pw → ⌊L/pl⌋×⌊W/pw⌋ 与 ⌊L/pw⌋×⌊W/pl⌋ 取较大者。
 * 缺任一尺寸返回 null(交给上层 fail-closed)。
 */
function deriveSheetsPerCycle(record, panel) {
  if (!record || !panel) return null;
  const L = Number(record.maxLengthMm);
  const W = Number(record.maxWidthMm);
  const pl = Number(panel.lengthM) * 1000;
  const pw = Number(panel.widthM) * 1000;
  if (![L, W, pl, pw].every(Number.isFinite) || pl <= 0 || pw <= 0) return null;
  const a = Math.floor(L / pl) * Math.floor(W / pw);
  const b = Math.floor(L / pw) * Math.floor(W / pl);
  const value = Math.max(a, b);
  if (value < 1) return null;
  return {
    value,
    derivation: value === a
      ? `按炉膛装载 ${L}×${W} mm 与板 ${pl}×${pw} mm 同向排布派生:⌊${L}/${pl}⌋×⌊${W}/${pw}⌋ = ${value} 片/炉`
      : `按炉膛装载 ${L}×${W} mm 与板 ${pl}×${pw} mm 旋转 90° 排布派生:⌊${L}/${pw}⌋×⌊${W}/${pl}⌋ = ${value} 片/炉`,
  };
}

/**
 * 钢化节拍(IMP-04):DEMO 返回现值 85s;VENDOR 按型号换算;两档都把
 * 「通过时间(passage)」与「炉节拍(cycle)」当两个概念处理(DEMO 档沿用既有
 * 实现的口径混用,故显式标注 passageAndCycleConflated)。
 *
 * @param {object} opts
 *   record               厂商记录(equipmentId/vendorId/model/capacityValue/capacityUnit/maxLengthMm/maxWidthMm…)
 *   basis                'DEMO' | 'VENDOR' | 'MEASURED'
 *   sheetsPerCycle       每炉片数(显式覆盖;不给则由 panel + 装载尺寸派生)
 *   panel                { lengthM, widthM } 当前在制板规格(用于派生每炉片数)
 *   demoSeconds          演示值(默认 85,与 simulation-config 一致)
 * @returns { secondsPerSheet, secondsPerCycle, secondsPerSheetRange, premise,
 *            sourceEquipmentId, basis, assumption, disclosure, passageSeconds? }
 */
export function resolveTemperTempo(opts = {}) {
  const basis = opts.basis || TEMPO_BASIS.VENDOR;
  const demoSeconds = Number.isFinite(opts.demoSeconds) ? opts.demoSeconds : 85;
  const record = opts.record || null;
  const sourceEquipmentId = record ? record.equipmentId : null;

  if (basis === TEMPO_BASIS.DEMO) {
    // DEMO 档位:沿用既有 85s(数值不动,行为不变)。但要诚实标注:
    //   这 85s 在既有代码里被当作"单片段节拍"使用,而它其实是**通过时间**。
    return {
      ok: true,
      basis: TEMPO_BASIS.DEMO,
      secondsPerSheet: demoSeconds,
      secondsPerCycle: demoSeconds,
      secondsPerSheetRange: { fast: demoSeconds, slow: demoSeconds },
      secondsPerCycleRange: { fast: demoSeconds, slow: demoSeconds },
      sheetsPerCycle: 1,
      cyclesPerHour: null,
      sheetsPerHour: round(3600 / demoSeconds, 2),
      passageSeconds: demoSeconds,
      passageAndCycleConflated: true,
      premise: {
        thicknessMm: null,
        loadFrac: null,
        loadFracSource: null,
        sheetsPerCycle: 1,
        mode: '演示压缩(通过时间被当作单片段节拍)',
        glazingType: null,
        maxSheetAreaM2: null,
        family: null,
        series: 'DEMO',
      },
      sourceEquipmentId: null,
      reason: null,
      assumption: `DEMO 档位沿用既有演示值 ${demoSeconds} s/片:它不是厂商产能换算结果,也不区分"通过时间"与"炉节拍";链长 37.55 m ÷ 0.35 m/s ≈ 107 s 才是物理通过时间,取 ${demoSeconds} s 是为演示节奏。`,
      disclosure: 'DEMO 与 VENDOR 的差异必须在数据来源标签处披露(见 IMP-03 param-basis);炉节拍(连续产能)另见 schedule.line 的 (typLen+gap)/speed ≈ 6.14 s/片,两口径不得合并。',
    };
  }

  if (basis === TEMPO_BASIS.MEASURED) {
    return {
      ok: false,
      basis: TEMPO_BASIS.MEASURED,
      secondsPerSheet: null,
      secondsPerCycle: null,
      secondsPerSheetRange: { fast: null, slow: null },
      secondsPerCycleRange: { fast: null, slow: null },
      sheetsPerCycle: null,
      cyclesPerHour: null,
      passageSeconds: null,
      premise: null,
      sourceEquipmentId,
      reason: 'MEASURED_NOT_COLLECTED',
      assumption: '现场实测数据尚未采集:钢化炉真实节拍分布须从 MES/PLC 导出或现场计时,公开资料没有;本档位 fail-closed 返回 null,不静默回落到 DEMO。',
      disclosure: `${MEASURED_DISCLOSURE}(UI 须原样显示该文案,不得静默降级成 DEMO 档位)。`,
    };
  }

  // VENDOR 档位
  if (!record) {
    return {
      ok: false,
      basis: TEMPO_BASIS.VENDOR,
      secondsPerSheet: null,
      secondsPerCycle: null,
      secondsPerSheetRange: { fast: null, slow: null },
      secondsPerCycleRange: { fast: null, slow: null },
      sheetsPerCycle: null,
      cyclesPerHour: null,
      passageSeconds: null,
      premise: null,
      sourceEquipmentId: null,
      reason: 'NO_RECORD',
      assumption: '未提供厂商记录,无法换算;VENDOR 档位必须给 record(见 src/config/vendor-params.generated.js)。',
      disclosure: '',
    };
  }

  // 每炉片数:显式覆盖优先,其次由装载尺寸派生,最后 fail-closed
  let sheetsInfo = null;
  if (Number.isFinite(Number(opts.sheetsPerCycle)) && Number(opts.sheetsPerCycle) > 0) {
    sheetsInfo = { value: Number(opts.sheetsPerCycle), derivation: `入参显式指定 ${opts.sheetsPerCycle} 片/炉` };
  } else {
    sheetsInfo = deriveSheetsPerCycle(record, opts.panel);
  }
  if (!sheetsInfo) {
    return {
      ok: false,
      basis: TEMPO_BASIS.VENDOR,
      secondsPerSheet: null,
      secondsPerCycle: null,
      secondsPerSheetRange: { fast: null, slow: null },
      secondsPerCycleRange: { fast: null, slow: null },
      sheetsPerCycle: null,
      cyclesPerHour: null,
      passageSeconds: null,
      premise: { thicknessMm: null, loadFrac: null, sheetsPerCycle: null, mode: null, series: furnaceSeries(record.model) },
      sourceEquipmentId,
      reason: 'SHEETS_PER_CYCLE_UNKNOWN',
      assumption: `厂商只给"炉/h",换"秒/片"必须知道每炉片数:${record.model} 装载 ${record.maxLengthMm}×${record.maxWidthMm} mm,但未给在制板规格、也未显式指定每炉片数 —— 按 2 片还是 1 片算,秒/片差一倍,所以不猜。`,
      disclosure: '请显式传 sheetsPerCycle,或传 panel 规格由装载尺寸派生。',
    };
  }

  const conv = cyclesToSheets(record.capacityValue, record.capacityUnit, sheetsInfo.value, { basis });
  const series = furnaceSeries(record.model);
  if (!conv.ok) {
    return {
      ...conv,
      sourceEquipmentId,
      basis: TEMPO_BASIS.VENDOR,
      passageSeconds: null,
      premise: {
        thicknessMm: conv.premise ? conv.premise.thicknessMm : null,
        loadFrac: conv.premise ? conv.premise.loadFrac : null,
        loadFracSource: conv.premise ? conv.premise.loadFracSource : null,
        sheetsPerCycle: sheetsInfo.value,
        mode: conv.premise ? conv.premise.mode : null,
        glazingType: conv.premise ? conv.premise.glazingType : null,
        maxSheetAreaM2: conv.premise ? conv.premise.maxSheetAreaM2 : null,
        secondaryRanges: conv.premise ? conv.premise.secondaryRanges : null,
        family: conv.family,
        series,
      },
      assumption: `${conv.assumption}(每炉片数:${sheetsInfo.derivation})`,
    };
  }

  const secondary = conv.premise ? conv.premise.secondaryRanges : null;
  return {
    ok: true,
    basis: TEMPO_BASIS.VENDOR,
    secondsPerSheet: conv.secondsPerSheet,
    secondsPerCycle: conv.secondsPerCycle,
    secondsPerSheetRange: conv.secondsPerSheetRange,
    secondsPerCycleRange: conv.secondsPerCycleRange,
    sheetsPerCycle: conv.sheetsPerCycle,
    cyclesPerHour: conv.cyclesPerHour,
    sheetsPerHour: conv.sheetsPerHour,
    passageSeconds: null, // 通过时间须炉长/链速另算,不由产能反推
    premise: {
      thicknessMm: conv.premise.thicknessMm,
      loadFrac: conv.premise.loadFrac,
      loadFracSource: conv.premise.loadFracSource,
      sheetsPerCycle: conv.sheetsPerCycle,
      mode: conv.premise.mode,
      glazingType: conv.premise.glazingType,
      maxSheetAreaM2: conv.premise.maxSheetAreaM2,
      secondaryRanges: conv.premise.secondaryRanges,
      maxLengthMm: Number.isFinite(Number(record.maxLengthMm)) ? Number(record.maxLengthMm) : null,
      maxWidthMm: Number.isFinite(Number(record.maxWidthMm)) ? Number(record.maxWidthMm) : null,
      family: conv.family,
      series,
    },
    sourceEquipmentId,
    reason: null,
    assumption: `${conv.assumption}每炉片数来源:${sheetsInfo.derivation}。该秒数只在本前提组合下成立,换厚度/装载率/炉型须重算。`,
    disclosure: `${conv.disclosure}${secondary ? `该单位串另写有第二套口径「${secondary}」,本结果只取第一口径(${conv.premise.glazingType || '白玻'} ${conv.premise.thicknessMm}mm、装载 ${conv.premise.loadFracSource}),要另一口径须显式另传前提。` : ''}本秒数是"炉节拍",不是通过时间;两口径不得相加或互相替代。`,
  };
}

// ------------------------------------------------------------
// ② 中空线:按规格推算(IMP-05)
// ------------------------------------------------------------

/**
 * 中空线节拍:秒/站 = (板长 + 站间距) × 60 ÷ 线速(m/min)。
 *
 * 硬约束:
 *   · 拒绝固定秒数:panelLengthM 未知时**不得**回退到 16s / 24s 等任一常数;
 *   · 缺线速或板长 → null + reason('缺少线速/规格，无法按规格推算');
 *   · 站间距缺省按 0 计(仅按板长推算),但要标注 stationGapAssumed,
 *     因为缺站间距只会让结果偏小(偏快),不会放大。
 *
 * @param {object} spec { panelLengthM, stationGapM, lineSpeedMMin }
 * @param {object} opts { basis, sourceEquipmentId, demoSeconds }
 */
export function resolveIgTempo(spec = {}, opts = {}) {
  const basis = opts.basis || TEMPO_BASIS.VENDOR;
  const reason = '缺少线速/规格，无法按规格推算';
  const pl = Number(spec.panelLengthM);
  const sp = Number(spec.lineSpeedMMin);
  const gapGiven = spec.stationGapM !== undefined && spec.stationGapM !== null;
  const gap = gapGiven ? Number(spec.stationGapM) : 0;
  const premise = {
    panelLengthM: Number.isFinite(pl) && pl > 0 ? pl : null,
    stationGapM: gapGiven && Number.isFinite(gap) && gap >= 0 ? gap : null,
    lineSpeedMMin: Number.isFinite(sp) && sp > 0 ? sp : null,
    formula: '秒/站 = (板长 + 站间距) × 60 ÷ 线速(m/min)',
  };

  if (!Number.isFinite(pl) || pl <= 0 || !Number.isFinite(sp) || sp <= 0 || (gapGiven && (!Number.isFinite(gap) || gap < 0))) {
    return {
      ok: false,
      basis,
      secondsPerStation: null,
      secondsPerSheet: null,
      reason,
      premise,
      stationGapAssumed: !gapGiven,
      sourceEquipmentId: opts.sourceEquipmentId || null,
      assumption: '中空线节拍随规格变化:大板必然慢。缺线速或板长时不回退到任何固定秒数(16 s 是 900×600 双中空热熔胶小片的条件,24 s 是演示压缩值),本层返回 null。',
      disclosure: '未推算:输入不足,不编。',
    };
  }

  const secondsPerStation = ((pl + gap) * 60) / sp;
  const demoSeconds = Number.isFinite(opts.demoSeconds) ? opts.demoSeconds : null;
  let disclosure = '';
  if (demoSeconds && demoSeconds > 0) {
    const ratio = secondsPerStation / demoSeconds;
    disclosure = `与演示值 ${demoSeconds} s 相比 ×${round(ratio, 2)}${ratio >= 2 || ratio <= 0.5 ? '(差异 ≥2 倍,须在 UI 披露口径差异)' : ''}。`;
  }
  return {
    ok: true,
    basis,
    secondsPerStation: round(secondsPerStation),
    secondsPerSheet: round(secondsPerStation),
    reason: null,
    premise,
    stationGapAssumed: !gapGiven,
    sourceEquipmentId: opts.sourceEquipmentId || null,
    assumption: `秒/站 = (${pl} + ${gap}) × 60 ÷ ${sp} ≈ ${round(secondsPerStation, 2)} s${gapGiven ? '' : ';站间距未给出,按 0 计(结果偏小/偏快,只作下限参考)'}。`,
    disclosure: `${disclosure}该值是"以线速通过一站"的时间,不含工艺停留(压板/充氩/封胶 dwell),要整线节拍须叠加各站 dwell。`,
  };
}

/**
 * 把厂商「秒/周期」记录落到具体板规格上:条件不匹配就**抛错**,不静默套用。
 * 例:LiSEC Velocity Plus 16 s/周期 是「双中空 900×600 + 热熔胶」条件,
 *     套到 1.8×2.4 m 板必须被拒绝(IMP-05 验收 ②)。
 */
export function adaptIgVendorCycle(record, spec = {}, opts = {}) {
  if (!record) throw new Error('条件不匹配:未提供厂商记录,无法判定 16 s 这类小规格节拍的适用条件。');
  const family = parseFamily(record.capacityUnit);
  const premise = parsePremise(record.capacityUnit);
  const r = parseRange(record.capacityValue);
  if (family !== CAPACITY_FAMILY.SECONDS_PER_PERIOD || !r) {
    throw new Error(`条件不匹配:记录「${record.model}」的产能口径不是「秒/周期」(capacityValue=${record.capacityValue}, capacityUnit=${record.capacityUnit}),不能当作中空线节拍使用。`);
  }
  const tp = premise.testPanelMm;
  const plMm = Number(spec.panelLengthM) * 1000;
  const pwMm = Number(spec.panelWidthM) * 1000;
  if (tp && Number.isFinite(plMm) && Number.isFinite(pwMm) && plMm > 0 && pwMm > 0) {
    const fits = (plMm <= tp.lengthMm && pwMm <= tp.widthMm) || (plMm <= tp.widthMm && pwMm <= tp.lengthMm);
    if (!fits) {
      throw new Error(`条件不匹配:${r.mid} s/周期 是 ${tp.lengthMm}×${tp.widthMm} mm ${premise.mode || ''}${premise.sealing ? '+' + premise.sealing : ''} 条件下的值,不能套用到 ${plMm}×${pwMm} mm 大板;请用 resolveIgTempo 按线速与板长推算。`);
    }
  }
  return {
    ok: true,
    basis: opts.basis || TEMPO_BASIS.VENDOR,
    secondsPerCycle: r.mid,
    sourceEquipmentId: record.equipmentId,
    premise: {
      panelLengthM: plMm / 1000,
      testPanelMm: tp,
      mode: premise.mode,
      sealing: premise.sealing,
      thicknessMm: premise.thicknessMm,
      glazingType: premise.glazingType,
      family,
    },
    assumption: tp
      ? `${r.mid} s/周期 仅在 ${tp.lengthMm}×${tp.widthMm} mm、${premise.mode || '未声明片型'}${premise.sealing ? '+' + premise.sealing : ''} 条件下成立;同板规格可直接用,换规格须重算。`
      : `${r.mid} s/周期 的测算板规格厂商未给出,无法判定适用性(不视为可套用)。`,
    disclosure: /三玻|三中空/.test(String(record.capacityUnit)) ? '同一记录另给三玻口径,选型时须按片型切换,不可混用。' : '',
  };
}

// ------------------------------------------------------------
// ③ 夹胶线:辊压段(秒级)与高压釜(批次)分离(IMP-06)
// ------------------------------------------------------------

/** 每釜片数:釜内有效尺寸 + 板规格 + 叠层数 派生;缺任一 → null(不猜) */
function deriveAutoclaveCapacity(record, panel, stackLevels) {
  if (!record || !panel) return null;
  const L = Number(record.maxLengthMm);
  const W = Number(record.maxWidthMm);
  const pl = Number(panel.lengthM) * 1000;
  const pw = Number(panel.widthM) * 1000;
  const lv = Number(stackLevels);
  if (![L, W, pl, pw, lv].every(Number.isFinite) || pl <= 0 || pw <= 0 || lv < 1) return null;
  // 釜内平铺一层:两种排向取多;再乘叠层数(层数由现场装釜工艺决定,必须显式给)
  const a = Math.floor(L / pl) * Math.floor(W / pw);
  const b = Math.floor(L / pw) * Math.floor(W / pl);
  const perLayer = Math.max(a, b);
  if (perLayer < 1) return null;
  return {
    value: perLayer * lv,
    perLayer,
    stackLevels: lv,
    derivation: `釜内 ${L}×${W} mm 平铺 ${perLayer} 片/层(两排向取多)× 叠 ${lv} 层 = ${perLayer * lv} 片/釜`,
  };
}

/**
 * 夹胶节拍(IMP-06):两段分离 ——
 *   roller   :辊压段(连续,秒级),演示值 14 s/片;
 *   autoclave:高压釜(批次,小时级),数据集 cycleTimeH 4~5 h/釜。
 * 返回两个独立字段;不存在"一个 14 s 既代表辊压又代表釜"的写法。
 *
 * @param {object} opts { record(高压釜), rollerSecondsPerSheet, rollerBasis,
 *                        panel:{lengthM,widthM}, stackLevels, capacityPerCycle, demoSeconds }
 */
export function resolveLamTempo(opts = {}) {
  const basis = opts.basis || TEMPO_BASIS.VENDOR;
  const record = opts.record || null;
  const rollerSeconds = Number.isFinite(opts.rollerSecondsPerSheet) ? opts.rollerSecondsPerSheet : 14;

  const roller = {
    stage: '辊压段(连续,秒级)',
    secondsPerSheet: rollerSeconds,
    basis: opts.rollerBasis || TEMPO_BASIS.DEMO,
    assumption: `辊压段取 ${rollerSeconds} s/片(沿用既有 stageDuration.LAMINATING 的演示值);厂商公开资料未给辊压线节拍,故本段不冒充厂商口径。`,
    disclosure: '辊压段只回答"过一片要多久";这一片是否合格要等高压釜批次,两段时间不可相加成一个秒数。',
  };

  if (!record) {
    return {
      roller,
      autoclave: {
        stage: '高压釜(批次,小时级)',
        cycleHours: null,
        cycleHoursRange: { fast: null, slow: null },
        capacityPerCycle: null,
        cyclesPerDay: null,
        sheetsPerDay: null,
        sourceEquipmentId: null,
        basis: TEMPO_BASIS.VENDOR,
        assumption: '未提供高压釜记录:批次周期与每釜容量均无从取值,返回 null(不填 0、不用行业平均)。',
        disclosure: '夹胶两段口径:辊压段已有演示值,高压釜段待厂商记录。',
      },
      separateStages: true,
      basis,
      assumption: '夹胶 = 辊压段(连续)+ 高压釜(批次)两级;本结果只分离口径,不含任何现场实测。',
      disclosure: '',
    };
  }

  const cyc = parseRange(record.cycleTimeH);
  const cap = Number.isFinite(Number(opts.capacityPerCycle)) && Number(opts.capacityPerCycle) > 0
    ? { value: Number(opts.capacityPerCycle), derivation: `入参显式指定 ${opts.capacityPerCycle} 片/釜`, perLayer: null, stackLevels: null }
    : deriveAutoclaveCapacity(record, opts.panel, opts.stackLevels);

  if (!cyc) {
    return {
      roller,
      autoclave: {
        stage: '高压釜(批次,小时级)',
        cycleHours: null,
        cycleHoursRange: { fast: null, slow: null },
        capacityPerCycle: cap ? cap.value : null,
        cyclesPerDay: null,
        sheetsPerDay: null,
        sourceEquipmentId: record.equipmentId,
        basis: TEMPO_BASIS.VENDOR,
        confidence: record.confidence || null,
        assumption: `记录「${record.model}」未给出釜时(cycleTimeH=${record.cycleTimeH}),批次周期无从取值,返回 null。`,
        disclosure: '缺釜时:日产能不可推算。',
      },
      separateStages: true,
      basis,
      assumption: '夹胶 = 辊压段 + 高压釜;此处高压釜釜时缺失,只保留辊压段。',
      disclosure: '',
    };
  }

  const cycleHours = cyc.mid;
  const cyclesPerDay = 24 / cycleHours;
  return {
    roller,
    autoclave: {
      stage: '高压釜(批次,小时级)',
      cycleHours: round(cycleHours, 2),
      cycleHoursRange: { fast: cyc.min, slow: cyc.max },
      capacityPerCycle: cap ? cap.value : null,
      capacityDerivation: cap ? cap.derivation : '釜内板规格或叠层数未给,每釜片数不推算',
      cyclesPerDay: round(cyclesPerDay, 2),
      sheetsPerDay: cap ? round(cyclesPerDay * cap.value, 1) : null,
      designPressureMpa: Number.isFinite(Number(record.designPressureMpa)) ? Number(record.designPressureMpa) : null,
      operatingPressureMpa: Number.isFinite(Number(record.operatingPressureMpa)) ? Number(record.operatingPressureMpa) : null,
      designTempC: Number.isFinite(Number(record.designTempC)) ? Number(record.designTempC) : null,
      operatingTempC: Number.isFinite(Number(record.operatingTempC)) ? Number(record.operatingTempC) : null,
      sourceEquipmentId: record.equipmentId,
      basis: TEMPO_BASIS.VENDOR,
      confidence: record.confidence || null,
      assumption: `釜时取厂商区间 ${cyc.min}~${cyc.max} h 的中值 ${round(cycleHours, 2)} h(数据集 cycleTimeH="${record.cycleTimeH}");每釜片数:${cap ? cap.derivation : '未推算'}。`,
      disclosure: `日产能 = ⌊24 ÷ ${round(cycleHours, 2)}⌋ ≈ ${round(cyclesPerDay, 2)} 釜/日 × 每釜片数,与辊压段的 ${rollerSeconds} s/片**无关**;两段各自成瓶颈时,整线产能取低者。`,
    },
    separateStages: true,
    basis,
    assumption: '夹胶 = 辊压段(连续,秒级)+ 高压釜(批次,小时级)两级模型;辊压段决定"过片"节奏,高压釜决定"成批"节奏。',
    disclosure: '不得把釜时混进秒级 stageDuration:4~5 h 与 14 s 是两个量级的物理过程。',
  };
}

// ------------------------------------------------------------
// ④ 人读格式化(供 UI/面板展示,不替代结构化 premise)
// ------------------------------------------------------------

/** 把结构化前提拼成一句中文(展示用;判定逻辑仍只认 premise 字段) */
export function formatPremise(res) {
  const p = res && res.premise;
  if (!p) return '前提未知';
  const bits = [];
  if (p.series) bits.push(`炉型 ${p.series}`);
  if (p.thicknessMm != null) bits.push(`${p.thicknessMm} mm`);
  if (p.loadFrac != null) bits.push(`装载 ${(p.loadFrac * 100).toFixed(0)}%`);
  if (p.sheetsPerCycle != null) bits.push(`每炉 ${p.sheetsPerCycle} 片`);
  if (p.mode) bits.push(p.mode);
  if (p.maxSheetAreaM2 != null) bits.push(`单片≤${p.maxSheetAreaM2} ㎡`);
  return bits.length ? bits.join(' / ') : '前提未知';
}
