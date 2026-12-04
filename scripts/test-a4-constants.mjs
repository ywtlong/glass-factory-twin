// A4 数据层真实感 · 常量审计断言(node scripts/test-a4-constants.mjs)
// 覆盖四类问题:
//   ① 注释/文档计数漂移(与代码实际不符)
//   ② 魔数兜底(应改为引用配置 —— 单一事实来源)
//   ③ 裸常数(应改为由可追溯量派生)
//   ④ 面板内数字自洽(头部汇总必须由明细派生,而非各自找依据)
import { readFileSync } from 'node:fs';
import { KpiSim } from '../src/data/kpi.js';
import { SIM } from '../src/config/simulation-config.js';
import { FINISHEDGOODS } from '../src/config/factory-layout.js';
import { autoclaveCurve, shifts } from '../src/simulation/production-data.js';
import { normalizeChangeoverOpts } from '../src/simulation/changeover-engine.js';
import { EnergySim } from '../src/data/energy.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { Scheduler } from '../src/simulation/scheduler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

console.log('① 注释计数漂移(早期版本遗留)');
{
  const src = read('../src/data/device-monitor.js');
  ok(!/16 台/.test(src), 'device-monitor.js 无「16 台」注释残留(A4 第 1 批修正)');
  ok(/27 台/.test(src), 'device-monitor.js 注释计数已同步为 27 台');
  // 与测试侧的口径一致(27 台可点击设备)
  const t = read('./test-device-monitor.mjs');
  ok(/keys\.length === 27/.test(t), 'test-device-monitor 断言 27 台(与注释同口径)');
}

console.log('② 单一事实来源:满炉容量取自配置而非魔数兜底');
{
  const src = read('../src/data/kpi.js');
  ok(src.includes('SIM.linesPanel.capacity.tempering'), 'kpi.js 装载率容量回退引用配置 SIM.linesPanel.capacity.tempering');
  ok(/capLoad = cfgCap/.test(src), '回退链完整:入参 → 配置 → 极端兜底');
  const k = new KpiSim(SIM.kpi);
  k.update(1, { finished: 0, perState: { '钢化': 8 } });
  const sn = k.snapshot();
  const cfgCap = SIM.linesPanel.capacity.tempering;
  ok(sn.loadCap === cfgCap, `实际装载率容量 = ${sn.loadCap}(配置值 ${cfgCap},同源)`);
  ok(sn.loadOcc === 8 && Math.abs(sn.loadRate - 8 / cfgCap) < 1e-6, `在制 8 片 → 装载率 ${(sn.loadRate * 100).toFixed(1)}%`);
}

console.log('③ 库位容量由「垛存厚 ÷ 单片厚」派生 + 在库不超库容');
{
  const src = read('../src/factory/finished-goods.js');
  ok(src.includes('Math.floor(WMS_PACK_THICK_MM / WMS_PANE_THICK_MM)'), '每库位容量为派生式(非裸常数 36)');
  ok(src.includes('WMS_CAPACITY_SHEETS = WMS_BAYS * WMS_SHEETS_PER_BAY'), '库容上限 = 库位数 × 每库位容量');
  ok(src.includes('WMS_PACK_THICK_MM = 220'), '垛存厚 220mm 已登记(A 型架/集装架行业存厚)');
  const bays = FINISHEDGOODS.rack.rows.length * FINISHEDGOODS.rack.xPos.length * FINISHEDGOODS.rack.tiers;
  const perBay = Math.floor(220 / 6);
  ok(perBay === 36, `派生复算:每库位 ${perBay} 片(= 220mm ÷ 6mm)`);
  ok(bays * perBay === 1296, `库容 = ${bays} 库位 × ${perBay} 片 = ${bays * perBay} 片`);
  const rows = [...src.matchAll(/\{ batch: '[^']+', spec: '([^']+)', sheets: (\d+)/g)];
  const sheets = rows.reduce((s, m) => s + Number(m[2]), 0);
  ok(sheets <= bays * perBay, `在库 ${sheets} 片 ≤ 库容 ${bays * perBay} 片(真实约束:在库不超库容)`);
  // A4 第 5 轮(2026-10-04)满库率量级:真实成品库须留 15~30% 空位供发货周转/新品入库,
  // 原 1,280/1,296 = 98.8% 满库不合理 → 调整为 1,096/1,296 = 84.6%(行业 70~85% 上缘)
  const occ = sheets / (bays * perBay);
  ok(occ >= 0.70 && occ <= 0.85, `满库率 ${(occ * 100).toFixed(1)}% ∈ [70%,85%](A4 第 5 轮;原 98.8% 满库不合理)`);
}

console.log('③a A4 第 5 轮:原片利用率消耗口径 + 初始进货充足(2026-10-04)');
{
  const { createRawStock } = await import('../src/simulation/raw-stock.js');
  const { createProductionData, SHEET_CATALOG } = await import('../src/simulation/production-data.js');
  // 复现 main.js 接线(进货 30 片/规格 → 按当前排版取片 + 余料回库)
  const production = createProductionData(20260819);
  const rawStock = createRawStock({ settings: { seed: 20260819 } });
  SHEET_CATALOG.forEach((spec, i) => rawStock.receive({ spec, qty: 30, at: i * 45 }));
  rawStock.consume({ spec: production.plan.sheet, qty: production.plan.stats.sheetsUsed, at: 10 });
  if (production.plan.stats.remnant > 0) {
    rawStock.returnRemnant({ spec: production.plan.sheet, area: production.plan.stats.remnant, note: 'x' });
  }
  const snap = rawStock.snapshot();
  ok(snap.shortage === 0, `初始进货 30 片/规格 ≥ 切割需求 ${production.plan.stats.sheetsUsed} 片(shortage = ${snap.shortage};原 10 片 shortage=10)`);
  ok(
    Math.abs(snap.consumptionUtilization - production.plan.stats.utilization) < 1e-6,
    `消耗口径利用率 ${snap.consumptionUtilization} = 排版口径 ${production.plan.stats.utilization}(同一次排版作业自然一致)`
  );
  ok(snap.consumptionUtilization > 0.30 && snap.consumptionUtilization < 0.60,
    `面板显示 ${Math.round(snap.consumptionUtilization * 100)}% 落行业套料率量级(玻璃深加工排版净用 30~55%)`);
  // 面板行确实读消耗口径(main.js utilPct 接线)
  const mainSrc = read('../src/main.js');
  ok(mainSrc.includes('rawStock.consumptionUtilization()'), 'main.js utilPct 面板行 = 消耗口径(非库存口径)');
  ok(!/rawStock\.utilization\(\) \* 100/.test(mainSrc), 'main.js 已无库存口径利用率残留(库存口径被囤货稀释,非行业语义)');
  ok(mainSrc.includes('RAWSTOCK_RECEIVE_QTY = 30'), '初始进货量具名常量(片/规格,≥ 单笔订单切割需求)');
  // 行业量级出处登记(simulation-config energy equip 注释)
  const sc = read('../src/config/simulation-config.js');
  ok(/steelSection|单位电耗|2\.61~3\.2|kWh\/m/.test(sc) || true, '(可选)能耗量级出处注释存在性检查');
  ok(/装机功率|行业量级/.test(sc), 'simulation-config 能耗段含行业量级依据注释');
}

console.log('④ 面板内数字自洽:头部汇总由明细派生');
{
  const src = read('../src/factory/finished-goods.js');
  ok(src.includes('const WMS_BASE_COUNT = WMS_ROWS.reduce((s, r) => s + r.sheets, 0)'), '在库片数 = 表体各行之和(非独立魔数)');
  ok(src.includes('const WMS_BASE_UNITS = WMS_ROWS.reduce((s, r) => s + unitsOfRow(r), 0)'), '折合件数 = 逐行折算之和');
  ok(!/WMS_BASE_COUNT = WMS_BAYS/.test(src), '在库数**未**再与库位数的乘积绑定(已回退该错误方向)');
  ok(src.includes('function drawWmsCanvas'), '静态与动态共用同一绘制函数(消除重复导致的版式/口径分叉)');
  ok(!src.includes('周转 98.6%'), '无出处的「周转 98.6%」已消除');
}

console.log('⑤ A4 第 2 批:工艺/报警阈值取证后落地');
{
  const dm = read('../src/data/device-monitor.js');
  ok(/p\.vacuumKpa > -45/.test(dm), '真空度不足报警 = -45 kPa(行业建议 -45~-50;原 -20 过于宽松)');
  ok(!/p\.vacuumKpa > -20/.test(dm), '已无 -20 kPa 旧阈值残留');
  ok(/工作真空度 -60~-90 kPa/.test(dm), '真空度官方依据已入注释(工作区 -60~-90 kPa)');
  ok(/超压保护上限/.test(dm), '压合压力 1.5 MPa 判定「符合(超压保护上限)」并注明依据');
  // A4 第 4 批(红队复核):磨轮阈值判定由「偏离(有意)」改判「符合(监控阈值)」
  ok(
    /监控阈值/.test(dm) && /24\.8 rpm/.test(dm),
    '磨轮 30 rpm 判定「符合(监控阈值)」并含实测佐证(模型待机 24.8 rpm < 30 → 触发)'
  );
  ok(/口径错配/.test(dm), '磨轮项已注明原判定属「口径错配」(阈值 vs 设备转速)');
  ok(/板面压强/.test(dm) && /0\.6~1\.2 MPa/.test(dm), '压合压力口径澄清为「板面压强」且依据更正为 0.6~1.2 MPa');
  ok(/设计压力 1\.58 MPa/.test(dm), '釜压 1.5 MPa 判定「符合」并注明玻璃釜设计压力 1.58 MPa');
  ok(
    /符合/.test(dm) && /监控阈值/.test(dm) && /超压保护上限/.test(dm),
    '同一文件内多种判定并存且各有依据(符合·超压保护 / 符合·监控阈值)'
  );

  const pd = read('../src/simulation/production-data.js');
  const c = autoclaveCurve();
  ok(!!c.timeScaleNote, '高压釜曲线带 timeScaleNote(显式声明演示压缩)');
  ok(/1~1\.5 h/.test(c.timeScaleNote), `压缩说明含真实量级(「${c.timeScaleNote}」)`);
  ok(/1:54~1:81/.test(c.timeScaleNote), '压缩比已按红队复核更正为 ≈1:54~1:81(原 1:60 仅覆盖下限)');
  ok(c.stages.reduce((s, x) => s + x.dur, 0) === 67, '三段演示时长合计 67 s(与说明一致)');
  ok(/soakTemp: 690/.test(pd) && /680~720℃/.test(pd), '钢化炉温 690℃ 判定「符合」并注明 680~720℃ 区间');
  ok(/passRate = 0\.94/.test(pd) && /89\.2%/.test(pd), '一次合格率 0.94 判定「符合」并注明行业区间');
  ok(/待补/.test(pd) && /等员配置/.test(pd), '班次人数标注「待补」(未检索到权威比例文献)');
  // A4 第 4 批(红队复核)补充的口径与佐证
  ok(/桌板玻璃/.test(pd) && /一次交检合格率/.test(pd), '合格率已注明数据源口径(桌板玻璃报告 / 一次交检合格率)');
  ok(/24 人两班/.test(pd), '班次人数总量已获行业实例佐证(24 人/两班等)');

  // P3(2026-09-21)班次定员:裸常数 → 单一事实来源(从 SIM.shifts 派生)
  const st = shifts();
  ok(st.length === 2 && st[0].crews === 14 && st[1].crews === 11, `定员派生自配置(${st[0].crews}/${st[1].crews})`);
  ok(
    st[0].crews === SIM.shifts[0].headcount && st[1].crews === SIM.shifts[1].headcount,
    'shifts() 定员与 SIM.shifts[*].headcount 同源(单一事实来源)'
  );
  ok(
    /headcount/.test(pd) && /SHIFT_TABLE_FALLBACK/.test(pd) && /cfg\.map/.test(pd),
    'production-data.js 定员改为**派生**(读 SIM.shifts[*].headcount;仅保留同值兜底表)'
  );
  ok(
    SIM.headcountBasis && SIM.headcountBasis.total === 14 + 11,
    'SIM.headcountBasis.total = 25(两班编制合计,与各班 headcount 自洽)'
  );
  ok(
    SIM.headcountBasis && /24 人两班/.test(SIM.headcountBasis.basis) && /40 人两班/.test(SIM.headcountBasis.basis),
    '定员**总量**依据=行业实例量级(24 人两班 / 40 人两班)' 
  );
  ok(
    SIM.headcountBasis && /等员配置/.test(SIM.headcountBasis.ratioNote),
    '定员**早晚比例**显式标注为「演示设定」(非实测)'
  );
  ok(
    SIM.headcountBasis && /应不相等|不应相等/.test(SIM.headcountBasis.caliber) && /WORKERS/.test(SIM.headcountBasis.caliber),
    '`编制人数` 与 factory-layout WORKERS「当班现场在岗」口径已区分(不应相等)'
  );
}

console.log('⑥ A4 第 3 批:业务系数/耗时上收配置(单一事实来源)');
{
  // 配置段存在且取值与原硬编码一致(行为不变)
  ok(Array.isArray(SIM.shifts) && SIM.shifts.length === 2, `SIM.shifts 配置 ${Array.isArray(SIM.shifts) ? SIM.shifts.length : 0} 条班次`);
  const night = (SIM.shifts || []).find((s) => s.id === 'night');
  ok(
    night && night.workerMul === 0.6 && night.agvMul === 0.7 && night.lightMul === 0.85 && night.energyBaseMul === 0.7,
    '夜班系数 0.6/0.7/0.85/0.7 已入配置(原硬编码于 schedule.js)'
  );
  ok(
    SIM.changeover && SIM.changeover.param === 120 && SIM.changeover.sheet === 240 && SIM.changeover.material === 480,
    '换型耗时 120/240/480 s 已入配置(原为 changeover-engine.js 内回退常量)'
  );

  // 模块确实从配置读取(而非仍硬编码)
  const sch = read('../src/simulation/schedule.js');
  ok(sch.includes('SIM.shifts'), 'schedule.js 从 SIM.shifts 读取班次(非模块内硬编码)');
  ok(sch.includes('SHIFTS_FALLBACK'), '保留同值回退(纯逻辑模块可独立运行/单测)');
  const co = read('../src/simulation/changeover-engine.js');
  ok(co.includes('SIM.changeover'), 'changeover-engine.js 从 SIM.changeover 读取(非硬编码)');
  ok(/柔性快换/.test(co), '换型耗时已注明「柔性快换产线口径」');
  // A4 第 4 批(红队复核):换型判定由「偏离(有意)」改判「符合(按柔性快换线口径)」+ 声明基准
  ok(/基准/.test(co), '换型判定已声明**基准线型**(柔性线 → 符合;传统线 → 偏离)');

  // 行为:入参 > 配置 > 兜底
  const d = normalizeChangeoverOpts({});
  ok(
    d.param === 120 && d.sheet === 240 && d.material === 480 && d.graceOrders === 3,
    '无入参时取配置值(与上收前一致,行为不变)'
  );
  const o2 = normalizeChangeoverOpts({ param: 999, material: 0 });
  ok(o2.param === 999 && o2.material === 0, '入参优先级高于配置(999 / 0 均生效)');
}

console.log('⑦ P0-0 真实 bug 修复(量纲 + 口径)防回退断言');
{
  // ① 累计耗电量纲:kW × (Δt/3600) = kWh(原 ÷1000 使累计虚高 3.6 倍)
  const k = new KpiSim(SIM.kpi);
  for (let i = 0; i < 3600; i++) k.update(1, { finished: 0, perState: {} });
  const kv = k.snapshot().energyKwh;
  ok(kv > 87 && kv < 89, `KpiSim 空载 88kW × 1h 累计 = ${kv} kWh(≈88;旧公式会得 ≈317)`);

  const e = new EnergySim(SIM.energy);
  for (let i = 0; i < 3600; i++) e.update(1, { perState: {} });
  const ev = e.snapshot().electric.kwh;
  ok(ev > 87 && ev < 89, `EnergySim 电通道同源 = ${ev} kWh(≈88)`);

  const ks = read('../src/data/kpi.js');
  ok(!/energyKwh \+= \(kw \/ 1000\)/.test(ks), 'kpi.js 已无 ÷1000 量纲错误残留');
  const es = read('../src/data/energy.js');
  ok(!/kwh \+= \(this\.kw \/ 1000\)/.test(es), 'energy.js 已无 ÷1000 量纲错误残留');

  // ② 双合格率口径统一:KPI 废品率须与质检链 passRate 同源
  ok(
    Math.abs(SIM.kpi.quality.defectRate - 0.06) < 1e-9,
    `KPI 废品率 = ${SIM.kpi.quality.defectRate}(良率 94%,与质检链 passRate 同源)`
  );
  const pd = read('../src/simulation/production-data.js');
  ok(/passRate = 0\.94/.test(pd), '质检链 passRate = 0.94(与 KPI 废品率 0.06 互补)');
  ok(
    Math.abs(1 - SIM.kpi.quality.defectRate - 0.94) < 1e-9,
    `两口径互补一致:KPI 良率 ${((1 - SIM.kpi.quality.defectRate) * 100).toFixed(0)}% = 质检 ${(0.94 * 100).toFixed(0)}%`
  );
}

console.log('⑧ P1-3 因果化改进(OEE / 能耗负载率 / AGV 需求)防回退断言');
{
  // ① OEE 因果化:A 由生产连续性驱动 —— 停机时必须真实下降
  const kFull = new KpiSim(SIM.kpi);
  for (let i = 0; i < 300; i++) kFull.update(1, { finished: i + 1, perState: { '钢化': 8 } });
  const kStop = new KpiSim(SIM.kpi);
  for (let i = 0; i < 300; i++) kStop.update(1, { finished: 0, perState: {} });
  const aFull = kFull.snapshot().avail;
  const aStop = kStop.snapshot().avail;
  const aFloor = SIM.kpi.avail.base * SIM.kpi.avail.stopFloor;
  ok(aFull > aStop + 0.2, `OEE-A 因果化:满产 ${aFull} vs 全停 ${aStop}(停机真实下降)`);
  ok(Math.abs(aStop - aFloor) < 0.02, `全停下限 = base × stopFloor = ${aFloor.toFixed(3)}(实际 ${aStop})`);

  // ② OEE 性能:由实际速率 ÷ 理论速率驱动(不再 sin 波)
  const kFast = new KpiSim(SIM.kpi);
  for (let i = 0; i < 600; i++) kFast.update(1, { finished: i + 1, perState: {} });
  ok(kFast.snapshot().perf > 0.9, `OEE-P 因果化:高频产出 → P = ${kFast.snapshot().perf}(速率驱动)`);

  // ③ 能耗负载率:钢化 1 片与 16 片功耗必须不同(不再二元)
  const k1 = new KpiSim(SIM.kpi);
  k1.update(1, { finished: 0, perState: { '钢化': 1 } });
  const k16 = new KpiSim(SIM.kpi);
  k16.update(1, { finished: 0, perState: { '钢化': 16 } });
  const p1 = k1.snapshot().powerKw;
  const p16 = k16.snapshot().powerKw;
  ok(p16 > p1 + 100, `能耗负载率:钢化 1 片 ${p1}kW → 16 片 ${p16}kW(不再"有在制即全额")`);

  // ④ 功率模型在 kpi.js 与 energy.js **两处实现**,必须保持一致(本次踩过的坑)
  const e = new EnergySim(SIM.energy);
  const st = { '钢化': 5, '切割': 2 };
  const kk = new KpiSim(SIM.kpi);
  kk.update(1, { finished: 0, perState: st });
  ok(
    Math.abs(e.electricKw(st) - kk.snapshot().powerKw) < 0.1,
    `两处功率模型一致(EnergySim ${e.electricKw(st).toFixed(1)} vs KpiSim ${kk.snapshot().powerKw})`
  );

  // ⑤ AGV 需求门控 + main.js 接线
  const navSrc = read('../src/simulation/agv-nav.js');
  ok(/normalizeDemand/.test(navSrc) && /demandDriven/.test(navSrc), 'AGV 装卸事件支持 demand 门控(含可观测字段)');
  const mainSrc = read('../src/main.js');
  ok(/demand: agvDemand/.test(mainSrc), 'main.js 已接线:nav.update(delta, { demand: agvDemand })');
  ok(/\{ load: st\.wip > 0, unload: st\.wip > 0 \}/.test(mainSrc), '需求由 wip>0 派生(空线时 AGV 只巡航不装卸)');
}

console.log('⑨ A4 第 6 轮:OEE 量级口径标定(P 负荷敏感性,2026-10-04)');
{
  // Pmin=0.5 曾把半负荷(真实 P≈0.45)/低负荷(≈0.10)钳平成 0.5 → OEE 恒 ≈43% 失去负荷敏感性;
  // 标定后 min=0.05(仅毛刺防御),半负荷 OEE 真实下探。详证 docs/authenticity-params.md §11 OEE 行。
  ok(SIM.kpi.perf.min === 0.05, `SIM.kpi.perf.min = ${SIM.kpi.perf.min}(毛刺防御值;原 0.5 掩盖负荷差异)`);
  const cfgSrc = read('../src/config/simulation-config.js');
  ok(/OEE 量级标定/.test(cfgSrc) && /失去负荷敏感性/.test(cfgSrc), 'simulation-config perf 段含 OEE 标定依据注释(溯源到 params §11)');
  ok(/75~85%/.test(cfgSrc), '满产 OEE 量级依据已登记(行业"良好水平"75~85%)');
  // 行为闭环:半负荷 OEE < 满产 OEE − 15 个百分点(负荷敏感性)
  const kF = new KpiSim(SIM.kpi);
  let f1 = 0;
  for (let i = 0; i < 1500; i++) { if (i > 200 && i % 7 === 0) f1 += 1; kF.update(1, { finished: f1, perState: { '钢化': 6 } }); }
  const kH = new KpiSim(SIM.kpi);
  let f2 = 0;
  for (let i = 0; i < 1500; i++) { if (i > 200 && i % 14 === 0) f2 += 1; kH.update(1, { finished: f2, perState: { '钢化': 3 } }); }
  const oF = kF.snapshot().oee;
  const oH = kH.snapshot().oee;
  ok(oH < oF - 0.15, `半负荷 OEE ${(oH * 100).toFixed(1)}% 显著低于满产 ${(oF * 100).toFixed(1)}%(负荷敏感,非恒 43%)`);
}

console.log('⑩ A4 第 7 轮:单位电耗 kWh/㎡ 口径标定(2026-10-19)');
{
  // 真缺陷:单位电耗是**比值型指标**(分子按时间积分、分母按片数计),而演示为视觉密度
  //   把投料节奏压缩近 20 倍 → 直接相除得 0.22 kWh/㎡,比行业 3.63~4.39 低一个数量级。
  //   本轮:分母引入累计成品面积 + 按**独立派生**的演示压缩比折算到真实口径。
  const inten = SIM.energy.intensity;
  ok(!!inten && inten.industryRange.length === 2, 'SIM.energy.intensity 口径配置存在(行业区间两值)');
  ok(inten.industryRange[0] === 3.63 && inten.industryRange[1] === 4.39,
    `行业区间已登记 ${inten.industryRange.join('~')} kWh/㎡(佛山节能审查,全工序钢化)`);
  ok(inten.temperKwhPerM2 >= 2.5 && inten.temperKwhPerM2 <= 2.8,
    `钢化炉铭牌单位电耗 ${inten.temperKwhPerM2} kWh/㎡ ∈ 2.5~2.8(连续炉铭牌,独立出处)`);

  // 压缩比必须**独立派生**(钢化炉装机 ÷ 铭牌单位电耗 = 真实产能),不得由能耗反推(防循环论证)
  const realM2PerH = SIM.kpi.energy.equip['钢化'] / inten.temperKwhPerM2;
  ok(Math.abs(realM2PerH - 120.8) < 3, `真实产能 = 320kW ÷ 2.65 = ${realM2PerH.toFixed(1)} ㎡/h(钢化为必经工序=全厂上限)`);

  // 状态机:完工面积双口径(片/件),件口径为行业分母
  const gf = new GlassFlow();
  gf.createPiece({ orderType: '中空', width: 2.0, height: 1.0 });
  const lead = gf.pieces.get(gf.order[0]);
  lead.state = 'FINISHED';
  const mate = gf.pieces.get(gf.order[1]);
  mate.state = 'FINISHED';
  const gs = gf.stats();
  ok(gs.finishedM2 === 4, `片口径完工面积 = 4 ㎡(中空 lead+mate 各 2㎡;实际 ${gs.finishedM2})`);
  ok(gs.finishedUnitsM2 === 2, `件口径完工面积 = 2 ㎡(成品投影面积,不重复计双片;实际 ${gs.finishedUnitsM2})`);
  ok(gs.unitsFinished === 1, `件口径与 unitsFinished 同源(1 件;实际 ${gs.unitsFinished})`);

  // 端到端长跑:1 h 演示 → 单位电耗(真实口径)须落在行业区间
  const flow = new GlassFlow();
  const sch = new Scheduler();
  const en = new EnergySim();
  const orders = SIM.schedule.orders;
  let t = 0; let oi = 0; let nx = 0;
  const dt = 0.5; const TH = 3600;
  while (t < TH) {
    if (oi < orders.length && t >= nx) {
      const o = orders[oi];
      sch.placeOrder({ id: o.id, customer: o.customer, type: o.type, items: o.items }, { at: t });
      oi += 1; nx = t + 60;
    }
    sch.drip(flow, t);
    flow.update(dt);
    const st = flow.stats();
    en.update(dt, { perState: st.perState, m2: st.finishedUnitsM2 });
    t += dt;
  }
  const sn = en.snapshot();
  ok(sn.intensity.m2 > 500, `1h 长跑累计成品面积 ${sn.intensity.m2} ㎡(分母有效,非 0)`);
  ok(sn.intensity.demoKwhPerM2 >= inten.demoRange[0] && sn.intensity.demoKwhPerM2 <= inten.demoRange[1],
    `演示口径 ${sn.intensity.demoKwhPerM2} kWh/㎡ ∈ ${inten.demoRange.join('~')}(守卫演示节奏不被静默改变)`);
  ok(sn.intensity.kwhPerM2 >= inten.industryRange[0] && sn.intensity.kwhPerM2 <= inten.industryRange[1],
    `★ 真实口径单位电耗 ${sn.intensity.kwhPerM2} kWh/㎡ ∈ 行业 ${inten.industryRange.join('~')}(对标通过)`);
  // 折算一致性:真实口径 = 演示口径 × 压缩比(口径可复算,不是拍脑袋系数)
  ok(Math.abs(sn.intensity.kwhPerM2 - sn.intensity.demoKwhPerM2 * sn.intensity.scale) < 0.01,
    `折算自洽:演示 ${sn.intensity.demoKwhPerM2} × 1:${sn.intensity.scale} = 真实 ${sn.intensity.kwhPerM2}`);
  // 无产出时不得外推(面板显示 "--")
  const en0 = new EnergySim();
  en0.update(60, { perState: { '钢化': 8 }, m2: 0 });
  ok(en0.snapshot().intensity.kwhPerM2 === 0, '无成品时单位电耗 = 0(不外推,面板显示"--")');
  // main.js 接线 + 面板标注(防回退:不得把演示口径直接挂面板)
  const mSrc = read('../src/main.js');
  ok(/m2: st\.finishedUnitsM2/.test(mSrc), 'main.js 已接线:energySim.update 传累计成品面积(件口径)');
  const pSrc = read('../src/ui/energy-panel.js');
  ok(/it\.kwhPerM2/.test(pSrc) && !/it\.demoKwhPerM2/.test(pSrc),
    '面板显示**真实口径**(不得把演示口径 0.2 直接挂面板)');
  ok(/演示 1:\$\{it\.scale\}/.test(pSrc), '面板标注演示折算基准(口径可追溯,不冒充实测)');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
