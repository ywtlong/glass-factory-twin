// T-048 钢化炉温度曲线模拟器冒烟测试(node scripts/test-temp-curve.mjs)
// 覆盖:配置健全性(与 T-023 数显屏同源)/ 初始热态欠温 / 采样节奏 /
//      温度趋近设定(无玻璃)/ 负荷联动(玻璃吸热降温)/ 波动范围长跑 /
//      窗口滚动(环形缓冲)/ 暂停冻结 / 确定性(同 seed 同序列) / 快照结构 /
//      T-085 发热丝亮度温度因子(欠温暗红 → 满亮)
import { TempSim, heaterGlowFactor } from '../src/data/temp-curve.js';
import { SIM } from '../src/config/simulation-config.js';
import { FURNACE } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const cfg = SIM.tempCurve;

console.log('① 配置健全性');
ok(cfg.names.length === 4 && cfg.temps.length === 4 && cfg.colors.length === 4, `4 区定义齐备(名/温度/颜色)`);
ok(cfg.temps.every((v, i) => v === FURNACE.thermo.temps[i]), `设定温度与 T-023 热电偶数显屏 FURNACE.thermo.temps 严格一致(620/700/720/680)`);
ok(cfg.loadCapacity === SIM.linesPanel.capacity.tempering, `满炉容量 16 与 T-047 linesPanel.capacity.tempering 同源(${cfg.loadCapacity})`);
ok(cfg.window > 0 && cfg.interval > 0 && cfg.thermal.rc > 0 && cfg.load.rc > 0, `窗口/采样间隔/热惯性/负荷时间常数均为正`);
ok(cfg.temps.every((v) => v > cfg.range.min && v < cfg.range.max), `设定温度全部落在曲线 y 轴范围 [${cfg.range.min}, ${cfg.range.max}] 内`);
ok(cfg.range.max - cfg.range.min === 240 && ((cfg.range.max - cfg.range.min) / 4) % 60 === 0, `y 轴 240℃ 均分 4 格 = 60℃/格(整数刻度 540/600/660/720/780)`);

console.log('② 初始状态(reset 语义):热态欠温开场');
let s = new TempSim(cfg);
ok(s.simT === 0 && s.history.length === 0 && s.load === 0, `simT=0 / 历史空 / 负荷 0`);
ok(s.cur.every((v, i) => near(v, cfg.temps[i] - cfg.warmup, 1e-3)), `当前温度 = 设定 − warmup(${cfg.warmup}℃)热态欠温起点(620→${s.cur[0]})`);

console.log('③ 推进与采样节奏(interval 1s,到点追加)');
s = new TempSim(cfg);
s.update(0.5); // 重置后首帧立即采样
ok(s.simT === 0.5 && s.history.length === 1, `update(0.5) → simT 0.5 + 1 个采样点(重置后首帧即采样)`);
ok(near(s.history[0].t, 0.5, 1e-3) && s.history[0].vals.length === 4, `采样点 {t=0.5, vals[4]}`); 
s.update(0.5); // simT=1.0 < nextSampleT 1.5 → 不采样
ok(s.history.length === 1, `update(0.5) 累计 1.0 < 1.5 → 无新采样`);
s.update(0.6); // simT=1.6 ≥ 1.5 → 采样
ok(s.history.length === 2 && near(s.history[1].t, 1.6, 1e-3), `update(0.6) 累计 1.6 ≥ 1.5 → 第 2 个采样点 t=1.6`);
ok(s.history[1].vals.every((v) => Number.isFinite(v)), `采样温度均为有限数`);

console.log('④ 温度趋近设定(无玻璃,长跑后偏离 < 8℃)');
s = new TempSim(cfg);
s.update(300); // 无玻璃:target = set + 慢漂移(≤6) + 噪声(≤0.75)
ok(s.cur.every((v, i) => Math.abs(v - cfg.temps[i]) < 8), `300s 后各区温度趋近设定 ±8(实际 ${s.cur.map((v) => v.toFixed(0)).join('/')})`);
ok(s.load === 0, `无玻璃 → 吸热负荷保持 0`);

console.log('⑤ 负荷联动(玻璃吸热 → 炉温下探 ≈ dip 9℃)');
const a = new TempSim(cfg); // 无玻璃参考
const b = new TempSim(cfg); // 满炉 16 片
a.update(300);
b.update(300, { temperingCount: 16 });
ok(b.load > 0.99, `满炉 16 片 → 负荷趋近 1(实际 ${b.load.toFixed(4)})`);
ok(b.cur.every((v, i) => v < a.cur[i] - 6), `满炉温度比空炉低 ≥6℃(吸热 dip ${cfg.load.dip}℃:${b.cur.map((v, i) => (a.cur[i] - v).toFixed(1)).join('/')})`);
const c = new TempSim(cfg);
c.update(300, { temperingCount: 8 });
ok(near(c.load, 0.5, 0.02), `半炉 8 片 → 负荷趋近 0.5(实际 ${c.load.toFixed(3)})`);
ok(c.cur[0] > b.cur[0] && c.cur[0] < a.cur[0], `半炉温度介于空炉与满炉之间(部分负荷部分降温)`);

console.log('⑥ 波动范围长跑(2000s 混合负荷:无 NaN / 不越界 / 变化平缓)');
s = new TempSim(cfg);
let maxStep = 0;
for (let i = 0; i < 200; i++) {
  const before = s.cur.slice();
  s.update(10, { temperingCount: i % 2 === 0 ? 16 : 0 }); // 每 10s 切换满炉/空炉
  s.cur.forEach((v, k) => { maxStep = Math.max(maxStep, Math.abs(v - before[k])); });
}
ok(s.cur.every((v) => Number.isFinite(v)) && s.history.every((h) => h.vals.every((v) => Number.isFinite(v))), `2000s 长跑无 NaN`);
ok(s.cur.every((v, i) => v > cfg.temps[i] - 25 && v < cfg.temps[i] + 25), `温度始终在设定 ±25℃ 内(吸热 9 + 漂移 6 + 噪声,实际偏离最大 ${Math.max(...s.cur.map((v, i) => Math.abs(v - cfg.temps[i]))).toFixed(1)})`);
ok(maxStep < 30, `单步(10s)温度变化 < 30℃(热惯性平滑,变化慢而稳,实际最大 ${maxStep.toFixed(1)})`);

console.log('⑦ 窗口滚动(环形缓冲,保留最近 120 点)');
s = new TempSim(cfg);
for (let i = 0; i < 300; i++) s.update(1, { temperingCount: 16 });
ok(s.history.length === cfg.window, `300s 采样 300 点 → 窗口保持 120(实际 ${s.history.length})`);
ok(s.history.every((h, i) => i === 0 || h.t > s.history[i - 1].t), `历史时间戳单调递增`);
ok(near(s.history[s.history.length - 1].t - s.history[0].t, cfg.window - 1, 1), `时间窗跨度 ≈ 119s(最老 ${s.history[0].t} → 最新 ${s.history[s.history.length - 1].t})`);

console.log('⑧ 暂停冻结(delta=0 → 全字段不变)');
s = new TempSim(cfg);
s.update(5, { temperingCount: 16 });
const snapA = { simT: s.simT, load: s.load, cur: s.cur.slice(), histLen: s.history.length, hist: JSON.stringify(s.history) };
s.update(0); // 暂停
s.update(0, { temperingCount: 16 }); // 暂停态传入任何 ctx 均无效
ok(s.simT === snapA.simT && s.load === snapA.load && s.history.length === snapA.histLen, `暂停 → simT/load/历史长度不变`);
ok(s.cur.every((v, i) => v === snapA.cur[i]) && JSON.stringify(s.history) === snapA.hist, `暂停 → 温度与历史逐位相等(整厂冻结)`);

console.log('⑨ 确定性(同 seed 同输入序列 → 历史完全一致)');
const d1 = new TempSim(cfg, { seed: 12345 });
const d2 = new TempSim(cfg, { seed: 12345 });
const d3 = new TempSim(cfg, { seed: 99999 }); // 不同 seed(应不一致)
for (let i = 0; i < 50; i++) {
  const cnt = i % 3 === 0 ? 16 : i % 3 === 1 ? 8 : 0;
  d1.update(0.4, { temperingCount: cnt });
  d2.update(0.4, { temperingCount: cnt });
  d3.update(0.4, { temperingCount: cnt });
}
ok(JSON.stringify(d1.history) === JSON.stringify(d2.history), `同 seed 两次运行历史完全一致(可复现)`);
ok(JSON.stringify(d1.history) !== JSON.stringify(d3.history), `不同 seed 历史不一致(确定性伪随机有效)`);

console.log('⑩ 快照结构(面板绘制 / 数显屏联动 / 调试钩子共用)');
s = new TempSim(cfg);
s.update(3, { temperingCount: 12 });
const snap = s.snapshot();
ok(snap.zones.length === 4, `快照 4 区`);
ok(snap.zones.every((z) => z.history.length === snap.timeAxis.length), `每区历史长度 = 时间轴长度(共享采样)`);
ok(near(snap.loadPct, snap.load * 100, 1), `loadPct = round(load×100)(${snap.loadPct}% vs ${snap.load.toFixed(3)})`);
ok(snap.zones.every((z) => Number.isFinite(z.cur) && z.set > 0 && z.color.startsWith('#')), `各区 cur/set/color 字段完整`);
ok(snap.window === cfg.window && snap.interval === cfg.interval, `快照携带 window/interval(canvas 底部"最近 120s"标注)`);

console.log('⑪ T-085 发热丝亮度温度因子(heaterGlowFactor:欠温暗红 → 满亮,单调且 clamp)');
const wt = FURNACE.wire.tempFactor;
ok(wt && wt.minT === 450 && wt.refT === 700 && wt.dim === 0.35, `配置段 FURNACE.wire.tempFactor 齐备(450/700/0.35)`);
ok(near(heaterGlowFactor(wt.refT, wt.minT, wt.refT, wt.dim), 1, 1e-9), `温度 ≥ refT → 1.0 满亮(700℃ 与稳态视觉零回归)`);
ok(near(heaterGlowFactor(wt.minT, wt.minT, wt.refT, wt.dim), wt.dim, 1e-9), `温度 ≤ minT → dim 暗红下限(450℃ 保持不熄灭)`);
ok(near(heaterGlowFactor(500, wt.minT, wt.refT, wt.dim), 0.35 + 0.65 * 0.2, 1e-9), `500℃ 线性插值 = 0.48(回热中段暗橙)`);
const f620 = heaterGlowFactor(620, wt.minT, wt.refT, wt.dim);
ok(f620 > wt.dim && f620 < 1 && f620 > heaterGlowFactor(500, wt.minT, wt.refT, wt.dim), `620℃(预热区设定)介于暗红与满亮之间且单调(${f620.toFixed(3)})`);
ok(heaterGlowFactor(0, wt.minT, wt.refT, wt.dim) === wt.dim && heaterGlowFactor(2000, wt.minT, wt.refT, wt.dim) === 1, `越界 clamp(0℃ → dim / 2000℃ → 1)`);
ok(heaterGlowFactor(NaN, wt.minT, wt.refT, wt.dim) === wt.dim && heaterGlowFactor(700, 700, 700, 0.35) === 0.35, `非法输入/退化区间防御(回退 dim)`);
ok(heaterGlowFactor(682, wt.minT, wt.refT, wt.dim) > heaterGlowFactor(602, wt.minT, wt.refT, wt.dim), `开场回热 602→682℃ 亮度递增(T-048 热态欠温起点可视化)`);

console.log(`\n结果:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
