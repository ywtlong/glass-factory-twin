// 节拍口径守卫(node scripts/test-tempo.mjs;退出码即权威)
//
// 覆盖 IMP-04 / IMP-05 / IMP-06 的可证伪判据:
//   ① 钢化:每炉片数必须被消费(2 片 vs 1 片 ⇒ 秒/片差一倍),前提结构化,
//      三家炉/h 不可横比(comparable),DEMO 85 未改,MEASURED fail-closed;
//   ② 中空:节拍随板长变化(拒绝固定 16s),缺线速/板长返回 null 而非 0,
//      16s 小片口径套 1.8×2.4m 大板必须抛"条件不匹配";
//   ③ 夹胶:辊压段(秒级)与高压釜(批次,4~5h)两级分离,不得混成一个数;
//   ④ 配置层只做口径标注、不动数值(85/24/14);
//   ⑤ 纪律:tempo.js 零 THREE / 零 DOM / 零文件 IO / 零 Date.now;
//   ⑥ 变异体反向自证 ≥5 个:每个都必须让断言集变红,原实现必须全绿。
import { readFileSync } from 'node:fs';
import {
  TEMPO_BASIS,
  cyclesToSheets,
  comparable,
  resolveTemperTempo,
  resolveIgTempo,
  adaptIgVendorCycle,
  resolveLamTempo,
  formatPremise,
  MEASURED_DISCLOSURE,
} from '../src/simulation/tempo.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';
import { SIM } from '../src/config/simulation-config.js';

let pbDiagShown = false; // ⑥-c 覆盖范围只打印一次(断言的 6 次调用里只有首跑需要看)
const eqs = VENDOR_PARAMS.equipment;
const get = (id) => {
  const r = eqs.find((e) => e.equipmentId === id);
  if (!r) throw new Error(`数据集缺记录 ${id}`);
  return r;
};
const LG_A2436 = get('EQ-LG-A2436'); // 兰迪金钢Ⅱ A2436:22-24 炉/h,5mm 白玻 65% 装载
const LG_A2850 = get('EQ-LG-A2850'); // 同炉型、更大装载
const LG_LDA = get('EQ-LG-LDAA2436'); // 兰迪 LD-A 另一炉型:15 炉/h
const NG_B1P50 = get('EQ-NG-B-1P50'); // 北玻:11-13 炉次/h,6mm 全版单工位、单片≤2㎡
const LAD_FBH = get('EQ-LAD-FBH-2420'); // 利奥达:240 秒/炉(6mm),未写装载率
const LISEC_VP = get('EQ-LISEC-VELOCITY-PLUS'); // 中空:16 s/周期(双中空 900×600 热熔胶)
const YT_DN2650 = get('EQ-YT-AC-DN2650-6000'); // 高压釜:4-5 h/釜

const PANEL_BIG = { lengthM: 1.8, widthM: 2.4 }; // 演示主流规格
const TEMPO_SRC = readFileSync(new URL('../src/simulation/tempo.js', import.meta.url), 'utf8');
// 纪律检查只看**代码正文**(注释里出现的 "零 THREE / 零 Date.now" 是说明,不是用法)
const TEMPO_CODE = TEMPO_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');

// ------------------------------------------------------------
// 断言集:全部通过 impl 注入,才能让变异体复用同一套判据
// ------------------------------------------------------------
function runChecks(impl) {
  const results = [];
  const add = (name, fn) => {
    let okv = false;
    let err = '';
    try {
      okv = fn() === true;
    } catch (e) {
      okv = false;
      err = e && e.message ? e.message : String(e);
    }
    results.push({ name, ok: okv, err });
  };
  const near = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol;

  // ① 钢化(IMP-04)
  const t2 = impl.temper({ record: LG_A2436, basis: 'VENDOR', sheetsPerCycle: 2 });
  const t1 = impl.temper({ record: LG_A2436, basis: 'VENDOR', sheetsPerCycle: 1 });
  add('①-a 兰迪 A2436 @2 片/炉:秒/片 ≈ 3600÷23÷2 = 78.26(±0.2)', () => near(t2.secondsPerSheet, 78.26, 0.2));
  add('①-b 每炉片数真被消费:1 片 vs 2 片 秒/片呈 2:1(前提不是摆设)', () => near(t1.secondsPerSheet / t2.secondsPerSheet, 2, 0.01));
  add('①-c 由装载尺寸派生:panel 1.8×2.4 → 每炉 2 片,与显式 2 片同值', () => {
    const d = impl.temper({ record: LG_A2436, basis: 'VENDOR', panel: PANEL_BIG });
    return d.premise.sheetsPerCycle === 2 && near(d.secondsPerSheet, t2.secondsPerSheet, 1e-6);
  });
  add('①-d 反算自洽:秒/片 × 每炉片数 × 炉/h ≈ 3600(±1%)', () =>
    near(t2.secondsPerSheet * t2.premise.sheetsPerCycle * t2.cyclesPerHour.mid, 3600, 36));
  add('①-e 每炉片数未知且无板规格 → null + reason(非 0、不猜)', () => {
    const r = impl.temper({ record: LG_A2436, basis: 'VENDOR' });
    return r.secondsPerSheet === null && r.reason === 'SHEETS_PER_CYCLE_UNKNOWN';
  });
  add('①-f 区间保留:fast < slow 且均 > 0(不虚构单点)', () =>
    t2.secondsPerSheetRange.fast > 0 && t2.secondsPerSheetRange.slow > t2.secondsPerSheetRange.fast);
  add('①-g DEMO 档位仍是 85 且显式标注"通过时间/节拍混用"', () => {
    const d = impl.temper({ basis: 'DEMO' });
    return d.secondsPerSheet === 85 && d.basis === TEMPO_BASIS.DEMO && d.passageAndCycleConflated === true && d.passageSeconds === 85;
  });
  add('①-h MEASURED 档位 fail-closed:null + 未采集披露', () => {
    const m = impl.temper({ record: LG_A2436, basis: 'MEASURED' });
    return m.secondsPerSheet === null && m.reason === 'MEASURED_NOT_COLLECTED' && String(m.disclosure).includes('现场实测数据尚未采集');
  });
  add('①-i 缺装载率前提(利奥达 秒/炉(6mm))→ null + PREMISE_NO_LOAD', () => {
    const r = impl.temper({ record: LAD_FBH, basis: 'VENDOR', sheetsPerCycle: 1 });
    return r.secondsPerSheet === null && r.reason === 'PREMISE_NO_LOAD';
  });
  add('①-j VENDOR 口径下 LD-A(15 炉/h)慢于金钢Ⅱ(22-24 炉/h)', () => {
    const b = impl.temper({ record: LG_LDA, basis: 'VENDOR', sheetsPerCycle: 2 });
    return b.secondsPerSheet > t2.secondsPerSheet && near(b.secondsPerSheet, 120, 0.2);
  });
  add('①-k premise 结构化:厚度/装载率/每炉片数/炉型各自成字段', () =>
    t2.premise.thicknessMm === 5 && t2.premise.loadFrac === 0.65 && t2.premise.sheetsPerCycle === 2 && t2.premise.series === '金钢Ⅱ');
  add('①-l assumption / disclosure 为中文人读文本且非空', () =>
    typeof t2.assumption === 'string' && t2.assumption.length > 8 && /[\u4e00-\u9fa5]/.test(t2.assumption) && typeof t2.disclosure === 'string');
  add('①-m 模型名以外的单位串第二套口径(Low-E)只披露、不混算', () =>
    t2.premise.glazingType === '白玻' && typeof t2.disclosure === 'string');

  // ② 可比性(三家炉/h 不可横比)
  const ng1 = impl.temper({ record: NG_B1P50, basis: 'VENDOR', sheetsPerCycle: 1 });
  add('②-a 兰迪 A2436 与 北玻 B-1P50:comparable = false', () => comparable(t2, ng1) === false);
  add('②-b 两者 premise 字段确实不同(炉型/厚度/装载率)', () =>
    ng1.premise.series !== t2.premise.series && ng1.premise.thicknessMm !== t2.premise.thicknessMm && ng1.premise.loadFrac !== t2.premise.loadFrac);
  add('②-c 兰迪 A2436 与 兰迪 LD-A A2436(同尺寸、不同炉型):comparable = false', () =>
    comparable(t2, impl.temper({ record: LG_LDA, basis: 'VENDOR', sheetsPerCycle: 2 })) === false);
  add('②-d 兰迪 A2436 与 A2850(同炉型同前提):comparable = true(证明不是恒 false)', () =>
    comparable(t2, impl.temper({ record: LG_A2850, basis: 'VENDOR', sheetsPerCycle: 2 })) === true);
  add('②-e 北玻数字(300s/片)大于兰迪(78s/片)但不构成比较依据', () =>
    ng1.secondsPerSheet > t2.secondsPerSheet && comparable(ng1, t2) === false);

  // ③ 中空(IMP-05)
  const ig18 = impl.ig({ panelLengthM: 1.8, stationGapM: 0.6, lineSpeedMMin: 5 }, { demoSeconds: 24 });
  const ig24 = impl.ig({ panelLengthM: 2.4, stationGapM: 0.6, lineSpeedMMin: 5 }, { demoSeconds: 24 });
  add('③-a 同线速下 1.8m 与 2.4m 板节拍不同(拒绝固定 16s)', () =>
    ig18.secondsPerStation > 0 && ig24.secondsPerStation > 0 && ig18.secondsPerStation !== ig24.secondsPerStation);
  add('③-b 板越长越慢:2.4m(36s) > 1.8m(28.8s)', () => ig24.secondsPerStation > ig18.secondsPerStation && near(ig18.secondsPerStation, 28.8, 0.01));
  add('③-c 缺线速 → null(不是 0),reason 命中', () => {
    const r = impl.ig({ panelLengthM: 1.8 });
    return r.secondsPerStation === null && r.secondsPerStation !== 0 && r.reason === '缺少线速/规格，无法按规格推算';
  });
  add('③-d 缺板长 → null(不回退任何固定秒数)', () => {
    const r = impl.ig({ lineSpeedMMin: 5, stationGapM: 0.6 });
    return r.secondsPerStation === null && r.reason === '缺少线速/规格，无法按规格推算';
  });
  add('③-e 严格按公式推算(板长+站间距)×60÷线速,且不等于小片常数 16', () => {
    const r = impl.ig({ panelLengthM: 1.8, stationGapM: 0.35, lineSpeedMMin: 12 });
    return near(r.secondsPerStation, ((1.8 + 0.35) * 60) / 12, 1e-6) && r.secondsPerStation !== 16;
  });
  add('③-f 16s 小片口径套 1.8×2.4m 大板 → 抛"条件不匹配"', () => {
    try {
      impl.igVendor(LISEC_VP, { panelLengthM: 1.8, panelWidthM: 2.4 });
      return false;
    } catch (e) {
      return /条件不匹配/.test(e.message) && /900×600/.test(e.message);
    }
  });
  add('③-g 16s 只在 900×600 条件下成立时返回 16', () => {
    const r = impl.igVendor(LISEC_VP, { panelLengthM: 0.9, panelWidthM: 0.6 });
    return r.secondsPerCycle === 16 && r.premise.testPanelMm.lengthMm === 900;
  });
  add('③-h 缺站间距时显式标注 stationGapAssumed(不静默)', () => {
    const r = impl.ig({ panelLengthM: 1.8, lineSpeedMMin: 5 });
    return r.stationGapAssumed === true && near(r.secondsPerStation, 21.6, 1e-6);
  });

  // ④ 夹胶(IMP-06)
  const lam = impl.lam({ record: YT_DN2650, panel: { lengthM: 2.0, widthM: 2.8 }, stackLevels: 4 });
  add('④-a 辊压段与高压釜是两个字段(separateStages = true)', () =>
    lam.separateStages === true && typeof lam.roller.secondsPerSheet === 'number' && typeof lam.autoclave.cycleHours === 'number');
  add('④-b 量级分离:辊压 < 60s 且 釜时 ≥ 4h', () => lam.roller.secondsPerSheet < 60 && lam.autoclave.cycleHours >= 4);
  add('④-c autoclave.cycleHours×3600 > 1000×roller.secondsPerSheet(两个量级)', () =>
    lam.autoclave.cycleHours * 3600 > 1000 * lam.roller.secondsPerSheet);
  add('④-d 釜时与数据集 4~5h 一致(cycleHoursRange = [4,5])', () =>
    lam.autoclave.cycleHoursRange.fast === 4 && lam.autoclave.cycleHoursRange.slow === 5 && near(lam.autoclave.cycleHours, 4.5, 1e-9));
  add('④-e 每釜片数由釜内尺寸派生 = 8(6000×2440 / 2.0×2.8 / 4 层)', () => lam.autoclave.capacityPerCycle === 8);
  add('④-f 日产能 = 24÷釜时 × 每釜片数(与辊压段节拍无关)', () =>
    near(lam.autoclave.sheetsPerDay, (24 / 4.5) * 8, 0.1));
  add('④-g 缺板规格/叠层数 → 每釜片数 null(非 0)', () => {
    const r = impl.lam({ record: YT_DN2650 });
    return r.autoclave.capacityPerCycle === null && r.autoclave.sheetsPerDay === null;
  });
  add('④-h 人读格式化基于结构化前提(含"每炉 2 片")', () => /每炉 2 片/.test(formatPremise(t2)));

  // ⑤ 配置层:只标注口径、不动数值
  add('⑤-a stageDuration 三值未变:85 / 24 / 14', () =>
    SIM.stageDuration.TEMPERING === 85 && SIM.stageDuration.INSULATING === 24 && SIM.stageDuration.LAMINATING === 14);
  add('⑤-b tempoBasis 三段齐备且档位 = DEMO', () =>
    ['TEMPERING', 'INSULATING', 'LAMINATING'].every((k) => SIM.tempoBasis && SIM.tempoBasis[k] && SIM.tempoBasis[k].basis === 'DEMO'));
  add('⑤-c 夹胶口径标注写明"仅辊压段"', () => /仅辊压段/.test(SIM.tempoBasis.LAMINATING.scope || '') && SIM.tempoBasis.LAMINATING.value === 14);
  add('⑤-d 高压釜批次字段:釜时 4.5∈[4,5]、每釜片数留 null(未硬填)', () =>
    near(SIM.autoclave.cycleHours, 4.5, 1e-9) && SIM.autoclave.cycleHoursRange[0] === 4 && SIM.autoclave.cycleHoursRange[1] === 5 && SIM.autoclave.capacityPerCycle === null);
  add('⑤-e schedule.line 未变:炉节拍仍 6.14s/片', () =>
    SIM.schedule.line.typLen === 1.8 && SIM.schedule.line.gap === 0.35 && SIM.schedule.line.speed === 0.35);

  // ⑥ 纪律
  add('⑥-a tempo.js 零 THREE / 零 DOM / 零 Date.now / 零文件 IO', () =>
    !/THREE/.test(TEMPO_CODE) && !/document\.|window\./.test(TEMPO_CODE) && !/Date\.now/.test(TEMPO_CODE) && !/node:fs|readFileSync|require\(/.test(TEMPO_CODE));
  add('⑥-b tempo.js 零外部依赖(无任何 import)', () => !/^\s*import\s/m.test(TEMPO_CODE));
  // ⑥-c 跨模块单一事实源:MEASURED 空数据集的**中文披露文案**只能有一套说法。
  //   事实源 = src/config/param-basis.js,同一句话在该文件里有**两种承载字段**:
  //     · reason 字段(MEASURED_EMPTY.reason / 注释里的示例对象)
  //     · message 字段(resolveBasis 的 degradation.push({ code:'MEASURED_EMPTY', message: … }))
  //     · 以及 resolveBasis 里的表达式兜底 `status.reason || '现场实测数据尚未采集'`(不是字段字面量)
  //   ⇒ 正则必须同时覆盖 reason 与 message(**只抓 reason 时,单改 message 会漏检**,B 已实测指出);
  //     兜底表达式用"全文字面量出现次数"侧面锁住(它不是 `字段: '…'` 形态,正则抓不到)。
  //   注释里的示例文案(L136)也计入判据:同样是给人看的事实,漂了同样误导 —— 故**纳入**,
  //   代价是"改注释示例也会红",这正是我们要的(不准留两套说法)。
  //   非空断言 hazards.length >= 3:防正则写错导致空集合"真空通过"(空集合恒真是本项目老坑)。
  add('⑥-c MEASURED 披露文案与 param-basis 逐字同源(reason + message 双承载字段)', () => {
    const pb = readFileSync(new URL('../src/config/param-basis.js', import.meta.url), 'utf8');
    const lit = MEASURED_DISCLOSURE;
    // reason / message 两种承载字段;行号用于打印覆盖范围(便于人工核对"真的命中 message 了")
    const hits = [...pb.matchAll(/(?:reason|message):\s*'([^']*)'/g)].map((m) => ({
      value: m[1],
      line: pb.slice(0, m.index).split('\n').length,
      key: /message:/.test(m[0]) ? 'message' : 'reason',
    }));
    // 只保留"同一事实"的字面量(其余 message 是厂商快照缺失/已回落等其他事实,不该与本文案相等)
    const sameFact = hits.filter((h) => /实测/.test(h.value));
    const phraseCount = (pb.match(new RegExp(lit, 'g')) || []).length;
    const detail = sameFact.map((h) => `L${h.line} ${h.key}=「${h.value}」`).join(' / ');
    if (!pbDiagShown) { pbDiagShown = true; console.log(`      [⑥-c] reason/message 共 ${hits.length} 处,其中同一事实 ${sameFact.length} 处:${detail};全文出现「${lit}」${phraseCount} 次`); }
    const m = impl.temper({ basis: 'MEASURED' });
    return lit === '现场实测数据尚未采集' &&
      sameFact.length >= 3 && // L76 reason / L136 注释示例 / L200 message
      sameFact.some((h) => h.key === 'message') && // 证明 message 字段真的被覆盖(不是只命中 reason)
      sameFact.every((h) => h.value === lit) &&
      phraseCount >= 4 && // 第 4 处是 resolveBasis 的表达式兜底 `status.reason || '<lit>'`
      String(m.disclosure).startsWith(lit) &&
      !/实测未采集/.test(String(m.disclosure));
  });

  return results;
}

const realImpl = {
  temper: resolveTemperTempo,
  cyclesToSheets,
  ig: resolveIgTempo,
  igVendor: adaptIgVendorCycle,
  lam: resolveLamTempo,
};

// ------------------------------------------------------------
// 主断言集(原实现)
// ------------------------------------------------------------
let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}`);
  }
};

const mainResults = runChecks(realImpl);
for (const r of mainResults) ok(r.ok, r.name + (r.ok ? '' : ` ← ${r.err || '断言为假'}`));

// ------------------------------------------------------------
// 变异体反向自证:每个变异体都必须让断言集变红
// ------------------------------------------------------------
console.log('\n⑦ 变异体反向自证(每个都必须被抓)');
ok(mainResults.every((r) => r.ok), '对照组:原实现 0 失败(变异体判红的基线)');

const mutants = [
  {
    name: 'M1 忽略每炉片数(硬编码 1 片/炉)',
    // 为什么必被抓:炉/h 是"炉"的产能,秒/片 ∝ 1/每炉片数。硬编码 1 片后
    // 2 片与 1 片算出同一个数,①-b 的 1:2 关系与 ①-c 的派生一致性同时崩。
    patch: { temper: (o) => resolveTemperTempo({ ...o, sheetsPerCycle: 1, panel: undefined }) },
  },
  {
    name: 'M2 缺失线速当 0',
    // 为什么必被抓:线速为 0 时公式无意义(∞/0),把 0 秒当成"节拍"就是把
    // "不知道"伪装成"很快";③-c 要求 null,拿到 0 立刻判红。
    patch: {
      ig: (spec, opts) => {
        const sp = spec ? Number(spec.lineSpeedMMin) : NaN;
        if (!Number.isFinite(sp) || sp <= 0) {
          return { ok: true, secondsPerStation: 0, secondsPerSheet: 0, basis: 'VENDOR', premise: {}, stationGapAssumed: true, reason: null, assumption: '缺失线速按 0 处理(变异体)', disclosure: '' };
        }
        return resolveIgTempo(spec, opts);
      },
    },
  },
  {
    name: 'M3 把高压釜釜时混进辊压秒数',
    // 为什么必被抓:4.5h×3600=16200s 塞进 roller 后,"辊压 14s" 变成 "辊压 4.5h",
    // ④-b 的量级(roller<60)与 ④-c 的大小关系(16200 > 16.2M)同时崩。
    patch: {
      lam: (o) => {
        const r = resolveLamTempo(o);
        const h = r.autoclave ? r.autoclave.cycleHours : null;
        return { ...r, roller: { ...r.roller, secondsPerSheet: h ? h * 3600 : r.roller.secondsPerSheet } };
      },
    },
  },
  {
    name: 'M4 把"炉/h"当作秒数直接用',
    // 为什么必被抓:22 炉/h 是速率不是时长;直接当 78s 用会让 ①-a 偏离 78.26、
    // ①-d 反算(22×2×23=1012≠3600)与 ①-b(比例 1)全部崩。
    patch: {
      temper: (o) => {
        const r = resolveTemperTempo(o);
        if (!r.ok || !o || !o.record) return r;
        const h = Number(String(o.record.capacityValue || '').split('-')[0]);
        return { ...r, secondsPerSheet: h, secondsPerCycle: h };
      },
    },
  },
  {
    name: 'M5 无条件套用小片 16s 节拍(忽略条件不匹配)',
    // 为什么必被抓:16s 只对「双中空 900×600 + 热熔胶」成立,套到 1.8×2.4m 大板
    // 等于把大板当小片;③-f 要求抛"条件不匹配",不抛即红。
    patch: {
      igVendor: () => ({ ok: true, basis: 'VENDOR', secondsPerCycle: 16, premise: { testPanelMm: { lengthMm: 900, widthMm: 600 } }, assumption: '无条件套用 16s(变异体)', disclosure: '' }),
    },
  },
];

for (const m of mutants) {
  const res = runChecks({ ...realImpl, ...m.patch });
  const failed = res.filter((r) => !r.ok);
  ok(
    failed.length > 0,
    `${m.name} → 变红 ${failed.length} 条(${failed.slice(0, 2).map((f) => f.name.split(' ')[0]).join(' / ')}${failed.length > 2 ? ' …' : ''})`,
  );
}

console.log(`\n结果:${pass} 通过,${fail} 失败(断言 ${mainResults.length} 条 + 变异体 ${mutants.length + 1} 条)`);
process.exit(fail === 0 ? 0 : 1);
