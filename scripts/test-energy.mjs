// T-052 能耗分析模拟器冒烟测试(node scripts/test-energy.mjs)
// 覆盖:配置健全性 / 初始状态 / 电功率与 T-046 KPI 同源(逐位一致) /
//      满厂量级 / 燃气随钢化负荷 / 工艺水随工位在制 / 累计积分 /
//      采样节奏 / 窗口滚动(环形缓冲)/ 暂停冻结 / 确定性 / 快照结构
import { EnergySim } from '../src/data/energy.js';
import { SIM } from '../src/config/simulation-config.js';
import { KpiSim } from '../src/data/kpi.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const cfg = SIM.energy;

console.log('① 配置健全性');
ok(cfg.gas.base > 0 && cfg.gas.burner > 0 && cfg.gas.capacity === SIM.linesPanel.capacity.tempering, `燃气值班/峰值正数,满炉容量 16 与 T-047 linesPanel.capacity.tempering 同源(${cfg.gas.capacity})`);
ok(cfg.gas.capacity === SIM.tempCurve.loadCapacity, `满炉容量与 T-048 tempCurve.loadCapacity 同源(${cfg.gas.capacity})`);
ok(cfg.water.base > 0 && Object.keys(cfg.water.equip).length >= 3, `工艺水基础/工位流量齐备(磨边/清洗/中空/钢化)`);
ok(cfg.water.equip['磨边'] > cfg.water.equip['钢化'], `磨边冷却喷淋流量大于风栅水冷(8 vs 2,量级合理)`);
ok(cfg.curve.interval > 0 && cfg.curve.window > 0 && cfg.curve.window === SIM.tempCurve.window, `采样间隔/窗口正数,窗口 120 与 T-048 同构`);
ok(cfg.range.electric > cfg.range.gas && cfg.range.gas > cfg.range.water, `归一化满量程量级:电 800 > 气 40 > 水 25(量程自洽)`);
ok(['#4da3ff', '#ff9a4a', '#3fd6c3'].every((c, i) => c === Object.values(cfg.colors)[i]), `三表主题色齐备(蓝/橙/青)`);

console.log('② 初始状态(reset 语义)');
let s = new EnergySim(cfg);
ok(s.simT === 0 && s.history.length === 0, `simT=0 / 历史空`);
ok(s.kw === 0 && s.kwh === 0 && s.gasFlow === 0 && s.gasM3 === 0 && s.waterFlow === 0 && s.waterM3 === 0, `全部累计与流量归零`);

console.log('③ 电功率基础值(无在制 = base+AGV+ASRS)');
s = new EnergySim(cfg);
s.update(1);
const enBase = SIM.kpi.energy;
ok(s.kw === enBase.base + enBase.agv + enBase.asrs, `无在制 → 电功率 = 基础 ${enBase.base}+AGV ${enBase.agv}+堆垛机 ${enBase.asrs} = ${s.kw}kW(实际 ${s.kw})`);

console.log('④ 电功率与 T-046 KPI 严格同源(同 perState 逐位一致)');
const perStateA = { 待切割: 1, 切割: 1, 磨边: 2, 清洗: 1, 钢化: 13, 中空: 1, 夹胶: 1, 成品: 0 };
const es = new EnergySim(cfg);
const kpi = new KpiSim(SIM.kpi);
es.update(5, { perState: perStateA });
kpi.update(5, { perState: perStateA });
ok(es.kw === kpi.powerKw, `同 perState 同帧 → EnergySim.kw(${es.kw}) === KpiSim.powerKw(${kpi.powerKw}) 逐位一致`);
ok(es.snapshot().electric.kw === kpi.snapshot().powerKw, `快照层电功率与 KPI 快照 powerKw 一致`);

console.log('⑤ 满厂量级(全工位有在制 → 电功率按**负载率**派生)');
const perStateFull = { 待切割: 2, 切割: 1, 磨边: 1, 清洗: 1, 钢化: 15, 中空: 1, 夹胶: 1, 成品: 1 };
s = new EnergySim(cfg);
s.update(1, { perState: perStateFull });
// A4/真实性改进(2026-09-29):功率由"二元开关"改为**负载率加载**,期望值同步按
// load = min(1, n/fullSheets)、功耗 = 额定 × (idleFrac + (1−idleFrac) × load) 派生。
// 本场景:钢化 15 片 ≥ fullSheets(8) → 满载 320kW;其余工位 1~2 片 → 部分负载。
const idleFrac = enBase.idleFrac;
const fullSheets = enBase.fullSheets;
const pwOf = (name) => {
  const n = perStateFull[name] || 0;
  if (n <= 0) return 0;
  return enBase.equip[name] * (idleFrac + (1 - idleFrac) * Math.min(1, n / fullSheets));
};
const fullKw =
  enBase.base + enBase.agv + enBase.asrs +
  ['待切割', '切割', '磨边', '清洗', '钢化', '中空', '夹胶'].reduce((sum, k) => sum + pwOf(k), 0);
ok(near(s.kw, fullKw, 0.01) && s.kw > 450, `满负荷 → 电功率 ${s.kw}kW(负载率模型;钢化 15 片已满载 320kW)`);
ok(enBase.equip['钢化'] === 320, `钢化炉单台功率 320kW(全厂能耗大户)`);

console.log('⑥ 燃气随钢化负荷(空线值班 → 满炉峰值)');
const g1 = new EnergySim(cfg); // 无钢化
const g2 = new EnergySim(cfg); // 满炉 16 片
g1.update(300);
g2.update(300, { perState: { 钢化: 16 } });
ok(near(g1.gasFlow, cfg.gas.base, 0.05), `无钢化 → 燃气回值班流量 ${cfg.gas.base}m³/h(实际 ${g1.gasFlow.toFixed(3)})`);
ok(near(g2.gasFlow, cfg.gas.base + cfg.gas.burner, 0.05), `满炉 16 片 → 燃气趋近峰值 ${cfg.gas.base + cfg.gas.burner}m³/h(实际 ${g2.gasFlow.toFixed(3)})`);
const g3 = new EnergySim(cfg);
g3.update(300, { perState: { 钢化: 8 } });
ok(near(g3.gasFlow, cfg.gas.base + cfg.gas.burner * 0.5, 1.0), `半炉 8 片 → 燃气趋近 base+峰值×0.5(实际 ${g3.gasFlow.toFixed(3)})`);

console.log('⑦ 工艺水随工位在制(基础 → 叠加流量)');
const w1 = new EnergySim(cfg);
w1.update(200);
ok(near(w1.waterFlow, cfg.water.base, 0.05), `无在制 → 水回基础流量 ${cfg.water.base}m³/h(实际 ${w1.waterFlow.toFixed(3)})`);
const w2 = new EnergySim(cfg);
w2.update(200, { perState: { 磨边: 2, 清洗: 1 } });
const wTgt = cfg.water.base + cfg.water.equip['磨边'] + cfg.water.equip['清洗'];
ok(near(w2.waterFlow, wTgt, 0.5), `磨边+清洗有在制 → 水趋近 ${wTgt}m³/h(实际 ${w2.waterFlow.toFixed(3)})`);
ok(cfg.water.equip['磨边'] === 8, `磨边冷却喷淋 8m³/h(最大用水户)`);

console.log('⑧ 累计积分(电 kWh / 气 m³ / 水 m³ = 流量 × Δt ÷ 3600)');
s = new EnergySim(cfg);
s.update(100, { perState: { 磨边: 1, 清洗: 1 } });
ok(
  s.kwh > 0 && near(s.kwh, (s.kw / 3600) * 100, 0.05),
  // 真实性改进(2026-09-29,P0-0):电通道量纲修正后与气/水一致 = 流量 × Δt ÷ 3600
  // (原断言用 ÷1000,与本行上方标题及气/水断言不一致 —— 属与代码同源的历史错误)
  `累计耗电 kWh = 功率×100s÷3600(实际 ${s.kwh.toFixed(2)}kWh,功率 ${s.kw}kW)`
);
ok(s.gasM3 > 0 && s.waterM3 > 0 && Number.isFinite(s.gasM3) && Number.isFinite(s.waterM3), `累计气/水 m³ 均为有限正数`);
ok(s.gasM3 < (cfg.gas.base + cfg.gas.burner) * 100 / 3600 * 1.1, `累计气 m³ 量级合理(≈流量×时长/3600)`);

console.log('⑨ 采样节奏(interval 1s,到点追加)');
s = new EnergySim(cfg);
s.update(0.5, { perState: { 钢化: 10 } });
ok(s.history.length === 1, `update(0.5) → 1 个采样点(重置后首帧即采样)`);
ok(s.history[0].v.length === 3 && s.history[0].v.every((v) => Number.isFinite(v)), `采样点 {t, v[3] 电/气/水} 全为有限数`);
s.update(0.5, { perState: { 钢化: 10 } });
ok(s.history.length === 1, `累计 1.0 < 1.5 → 无新采样`);
s.update(0.6, { perState: { 钢化: 10 } });
ok(s.history.length === 2 && near(s.history[1].t, 1.6, 1e-3), `累计 1.6 ≥ 1.5 → 第 2 个采样点 t=1.6`);
ok(near(s.history[1].v[0], s.kw, 0.01), `电曲线值 = 当前电功率(无噪声,与 KPI 同源)`);
ok(Math.abs(s.history[1].v[1] - s.gasFlow) <= cfg.curve.noise.gas / 2 + 0.01, `气曲线值 = 平滑流量 ± 微噪声(抖动但受控)`);
ok(Math.abs(s.history[1].v[2] - s.waterFlow) <= cfg.curve.noise.water / 2 + 0.01, `水曲线值 = 平滑流量 ± 微噪声`);

console.log('⑩ 窗口滚动(环形缓冲,保留最近 120 点)');
s = new EnergySim(cfg);
for (let i = 0; i < 300; i++) s.update(1, { perState: { 钢化: 12 } });
ok(s.history.length === cfg.curve.window, `300s 采样 300 点 → 窗口保持 ${cfg.curve.window}(实际 ${s.history.length})`);
ok(s.history.every((h, i) => i === 0 || h.t > s.history[i - 1].t), `历史时间戳单调递增`);
ok(near(s.history[s.history.length - 1].t - s.history[0].t, cfg.curve.window - 1, 1), `时间窗跨度 ≈ 119s(最老 ${s.history[0].t} → 最新 ${s.history[s.history.length - 1].t})`);

console.log('⑪ 暂停冻结(delta=0 → 全字段不变)');
s = new EnergySim(cfg);
s.update(5, { perState: { 钢化: 12, 磨边: 1 } });
const snapA = { simT: s.simT, kw: s.kw, kwh: s.kwh, gasFlow: s.gasFlow, waterFlow: s.waterFlow, histLen: s.history.length, hist: JSON.stringify(s.history) };
s.update(0, { perState: { 钢化: 12, 磨边: 1 } }); // 暂停
s.update(0, { perState: {} }); // 暂停态传入任何 ctx 均无效
ok(s.simT === snapA.simT && s.kwh === snapA.kwh && s.gasFlow === snapA.gasFlow && s.waterFlow === snapA.waterFlow, `暂停 → simT/累计/流量不变`);
ok(s.kw === snapA.kw && s.history.length === snapA.histLen && JSON.stringify(s.history) === snapA.hist, `暂停 → 电功率/历史逐位相等(整厂冻结)`);

console.log('⑫ 确定性(同 seed 同输入序列 → 历史完全一致)');
const d1 = new EnergySim(cfg, { seed: 12345 });
const d2 = new EnergySim(cfg, { seed: 12345 });
const d3 = new EnergySim(cfg, { seed: 99999 }); // 不同 seed(应不一致)
for (let i = 0; i < 50; i++) {
  const ps = i % 3 === 0 ? { 钢化: 16 } : i % 3 === 1 ? { 钢化: 8, 磨边: 1 } : {};
  d1.update(0.4, { perState: ps });
  d2.update(0.4, { perState: ps });
  d3.update(0.4, { perState: ps });
}
ok(JSON.stringify(d1.history) === JSON.stringify(d2.history), `同 seed 两次运行历史完全一致(可复现)`);
ok(JSON.stringify(d1.history) !== JSON.stringify(d3.history), `不同 seed 历史不一致(确定性伪随机有效)`);

console.log('⑬ 快照结构(面板绘制 / 调试钩子共用)');
s = new EnergySim(cfg);
s.update(3, { perState: { 钢化: 12, 磨边: 2 } });
const snap = s.snapshot();
ok(snap.series.length === 3, `快照 3 通道(电/气/水)`);
ok(snap.series.every((ser) => ser.history.length === snap.timeAxis.length), `每通道历史长度 = 时间轴长度(共享采样)`);
ok(snap.series.every((ser) => ser.max > 0 && ser.color.startsWith('#') && Number.isFinite(ser.cur) && Number.isFinite(ser.total)), `每通道 max/color/cur/total 字段完整`);
ok(near(snap.electric.kw, snap.series[0].cur, 0.01), `electric.kw 与 series[0].cur 一致`);
ok(snap.series.every((ser) => ser.history.every((v) => v >= 0 && v <= ser.max)), `全部曲线值落在 [0, 满量程] 内(归一化合法)`);
ok(snap.window === cfg.curve.window && snap.interval === cfg.curve.interval, `快照携带 window/interval(canvas 底部"最近 120s"标注)`);

console.log(`\n结果:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
