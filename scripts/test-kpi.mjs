// T-046 实时 KPI 模拟器冒烟测试(node scripts/test-kpi.mjs)
// 覆盖:初始快照 / 暂停冻结 / 完工判定 / 废品与良率 / 能耗基础累计 /
//      能耗设备叠加 / 产量速率 / OEE 组成 / 长跑无 NaN / reset 清零 / 防御性输入
import { KpiSim } from '../src/data/kpi.js';
import { bufferStats } from '../src/data/device-monitor.js';
import { HARP_RACKS, MERGE_TABLES } from '../src/config/factory-layout.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const finite = (v) => Number.isFinite(v);

// 构造一个确定性实例(固定 seed,序列可复现)
const sim = new KpiSim(SIM.kpi, { seed: 12345 });

console.log('① 初始快照:全部归零/占位');
let s = sim.snapshot();
ok(s.output === 0 && s.good === 0 && s.rejects === 0, `初始产出 0(输出 ${s.output}/${s.good}/${s.rejects})`);
ok(s.quality === 1, `无产出时良率 = 1(实际 ${s.quality})`);
ok(s.energyKwh === 0 && s.powerKw === 0, `初始能耗 0(实际 ${s.energyKwh} kWh / ${s.powerKw} kW)`);
ok(s.rate === 0 && s.oee === 0, `初始速率/OEE 0(实际 ${s.rate} / ${s.oee})`);

console.log('② 暂停/非法 delta:整厂冻结');
const before = sim.snapshot();
sim.update(0, { finished: 5, perState: { 钢化: 3 } }); // delta=0 不推进
sim.update(-1, { finished: 5, perState: { 钢化: 3 } }); // 负 delta 忽略
const after = sim.snapshot();
ok(after.output === before.output && after.energyKwh === before.energyKwh, `delta≤0 冻结(产出 ${before.output}→${after.output} / 能耗 ${before.energyKwh}→${after.energyKwh})`);

console.log('③ 完工判定:状态机完工数增量 → 产出递增');
sim.update(1, { finished: 10, perState: {} });
s = sim.snapshot();
ok(s.output === 10, `完工 10 片 → 产出 10(实际 ${s.output})`);
ok(s.good <= 10 && s.good >= 8, `合格 8~10 片(2.5% 废品率,实际 ${s.good})`);
ok(s.good + s.rejects === 10, `合格+废品 = 总产出(${s.good}+${s.rejects}=${s.output})`);
ok(s.quality === s.good / s.output, `良率 = 合格/产出(${s.quality})`);

console.log('④ 废品与良率:长跑统计稳定在 97%+');
{
  const s2 = new KpiSim(SIM.kpi, { seed: 777 });
  let fin = 0;
  for (let i = 0; i < 1000; i++) {
    fin += 3; // 每步完工 3 片
    s2.update(1, { finished: fin, perState: {} });
  }
  const sn = s2.snapshot();
  ok(sn.output === 3000, `长跑产出累计 3000(实际 ${sn.output})`);
  ok(sn.rejects > 0, `存在废品(实际 ${sn.rejects})`);
  ok(sn.quality > 0.9 && sn.quality <= 1, `良率 ∈ (0.9,1](实际 ${sn.quality})`);
  ok(sn.good + sn.rejects === sn.output, `守恒:合格+废品=产出(${sn.good}+${sn.rejects})`);
}

console.log('⑤ 能耗:基础负载累计(基础 80 + AGV 3 + ASRS 5 = 88 kW)');
{
  const s3 = new KpiSim(SIM.kpi, { seed: 1 });
  s3.update(10, { finished: 0, perState: {} }); // 无在制,仅基础
  let sn = s3.snapshot();
  ok(near(sn.powerKw, 88, 0.01), `无在制功率 = 88 kW(实际 ${sn.powerKw})`);
  ok(near(sn.energyKwh, 0.9, 0.05), `10s 累计 = 88×10/1000 = 0.88 kWh(快照 1 位小数 → ${sn.energyKwh})`);
  // 在制钢化:叠加 320 kW
  s3.update(1, { finished: 0, perState: { 钢化: 5, 切割: 2 } });
  sn = s3.snapshot();
  ok(near(sn.powerKw, 88 + 320 + 25, 0.01), `钢化+切割在制功率 = 433 kW(实际 ${sn.powerKw})`);
  ok(near(sn.energyKwh, 1.3, 0.05), `累计能耗含设备段(${sn.energyKwh})`);
  // 多个钢化片只算一次(一台炉子)
  s3.update(1, { finished: 0, perState: { 钢化: 8 } });
  sn = s3.snapshot();
  ok(near(sn.powerKw, 88 + 320, 0.01), `钢化 8 片仍只计 1 台炉(实际 ${sn.powerKw})`);
}

console.log('⑥ 产量速率:滑动窗口 + 一阶平滑');
{
  const s4 = new KpiSim(SIM.kpi, { seed: 2 });
  let fin = 0;
  for (let i = 0; i < 60; i++) {
    if (i % 8 === 0) fin += 1; // 每 8s 完工 1 片 → 稳态速率 ≈ 3600/8 = 450 片/h
    s4.update(1, { finished: fin, perState: {} });
  }
  const sn = s4.snapshot();
  ok(sn.rate > 300 && sn.rate < 550, `稳态速率 ≈ 450 片/h(实际 ${sn.rate})`);
  // 停止完工后,窗口过期 → 速率衰减趋 0
  for (let i = 0; i < 120; i++) s4.update(1, { finished: fin, perState: {} });
  const sn2 = s4.snapshot();
  ok(sn2.rate < 100, `无新完工后速率衰减(实际 ${sn2.rate})`);
}

console.log('⑦ OEE 组成与范围');
{
  const s5 = new KpiSim(SIM.kpi, { seed: 3 });
  let fin = 0;
  for (let i = 0; i < 300; i++) {
    if (i % 10 === 0) fin += 1;
    s5.update(1, { finished: fin, perState: {} });
  }
  const sn = s5.snapshot();
  ok(sn.avail >= 0.8 && sn.avail <= 1, `可用性 ∈ [0.8,1](实际 ${sn.avail})`);
  ok(sn.perf >= 0.6 && sn.perf <= 1, `性能 ∈ [0.6,1](实际 ${sn.perf})`);
  ok(sn.quality >= 0.9 && sn.quality <= 1, `质量 ∈ (0.9,1](实际 ${sn.quality})`);
  ok(near(sn.oee, sn.avail * sn.perf * sn.quality, 1e-4), `OEE = A×P×Q(${sn.oee} ≈ ${(sn.avail * sn.perf * sn.quality).toFixed(4)})`);
  ok(sn.oee > 0.5 && sn.oee < 1, `OEE 量级合理 ∈ (0.5,1)(实际 ${sn.oee})`);
}

console.log('⑧ 长跑无 NaN:5000s 持续推进');
{
  const s6 = new KpiSim(SIM.kpi, { seed: 4 });
  let fin = 0;
  for (let i = 0; i < 5000; i++) {
    if (i % 9 === 0) fin += 1;
    s6.update(1, { finished: fin, perState: { 待切割: 2, 切割: 1, 磨边: 1, 清洗: 1, 钢化: 6, 中空: 2, 夹胶: 2 } });
  }
  const sn = s6.snapshot();
  ok(finite(sn.output) && finite(sn.good) && finite(sn.rejects) && finite(sn.rate), `产出字段无 NaN`);
  ok(finite(sn.powerKw) && finite(sn.energyKwh), `能耗字段无 NaN(${sn.powerKw} kW / ${sn.energyKwh} kWh)`);
  ok(finite(sn.avail) && finite(sn.perf) && finite(sn.quality) && finite(sn.oee), `OEE 字段无 NaN(${sn.oee})`);
  ok(sn.energyKwh > 300, `5000s 能耗累计合理(基础 88kW×5000s/1000=440,实际 ${sn.energyKwh.toFixed(0)})`);
}

console.log('⑨ 完工回退防御:finished 减小不产生负事件');
{
  const s7 = new KpiSim(SIM.kpi, { seed: 5 });
  s7.update(1, { finished: 5, perState: {} });
  s7.update(1, { finished: 3, perState: {} }); // 回退(异常数据)
  const sn = s7.snapshot();
  ok(sn.output === 5, `回退不重复计数(实际 ${sn.output})`);
}

console.log('⑩ reset 清零');
sim.update(5, { finished: 20, perState: { 钢化: 3 } });
sim.reset();
s = sim.snapshot();
ok(s.output === 0 && s.good === 0 && s.rejects === 0, `reset 产出归零(${s.output})`);
ok(s.energyKwh === 0 && s.powerKw === 0, `reset 能耗归零(${s.energyKwh}/${s.powerKw})`);
ok(s.rate === 0 && s.oee === 0 && s.quality === 1, `reset 速率/OEE/良率归位(${s.rate}/${s.oee}/${s.quality})`);

console.log('⑪ 配置健全性:参数范围合理');
const cfg = SIM.kpi;
ok(cfg.quality.defectRate > 0 && cfg.quality.defectRate < 0.1, `废品率演示级 2.5%(实际 ${cfg.quality.defectRate})`);
ok(cfg.energy.equip['钢化'] >= 300, `钢化炉为能耗大户 ≥300kW(实际 ${cfg.energy.equip['钢化']})`);
ok(cfg.energy.equip['切割'] < cfg.energy.equip['磨边'], `单机功率排序合理(切割 ${cfg.energy.equip['切割']} < 磨边 ${cfg.energy.equip['磨边']})`);
ok(cfg.avail.base > 0.9 && cfg.perf.base > 0.8, `可用性/性能基准合理(${cfg.avail.base}/${cfg.perf.base})`);
ok(cfg.loadRate.capacity === 16, `装载率容量 = 16(与 linesPanel.capacity.tempering 同源,实际 ${cfg.loadRate.capacity})`);
ok(cfg.buffer.min >= 0 && cfg.buffer.max <= 1 && cfg.buffer.min < cfg.buffer.max, `缓存波动钳制范围合理(${cfg.buffer.min}~${cfg.buffer.max})`);

console.log('⑫ T-117 在制品 WIP / 钢化装载率 / 缓存占用率');
{
  const s8 = new KpiSim(SIM.kpi, { seed: 6 });
  // 初始:无在制 → WIP 0 / 装载率 0 / 缓存 0(无 ctx.buffer 时占用自洽 0)
  let sn = s8.snapshot();
  ok(sn.wip === 0 && sn.loadRate === 0, `初始 WIP/装载率 0(实际 ${sn.wip}/${sn.loadRate})`);
  // 在制分布:待切割 2 + 切割 1 + 磨边 1 + 清洗 1 + 钢化 8 + 中空 2 + 夹胶 2 + 成品 3
  // → WIP = 17(不含成品 3);装载率 = 8/16 = 0.5
  const perState = { 待切割: 2, 切割: 1, 磨边: 1, 清洗: 1, 钢化: 8, 中空: 2, 夹胶: 2, 成品: 3 };
  s8.update(1, { finished: 0, perState });
  sn = s8.snapshot();
  ok(sn.wip === 17, `WIP = 各工序在制和(不含成品)17(实际 ${sn.wip})`);
  ok(near(sn.loadRate, 0.5, 1e-4) && sn.loadOcc === 8 && sn.loadCap === 16, `钢化装载率 = 8/16 = 0.5(实际 ${sn.loadRate}/${sn.loadOcc}/${sn.loadCap})`);
  // 超容量钳制:钢化 20 片 → 装载率封顶 1.0
  s8.update(1, { finished: 0, perState: { 钢化: 20 } });
  sn = s8.snapshot();
  ok(sn.loadRate === 1 && sn.loadOcc === 16, `超容量装载率封顶 1.0(实际 ${sn.loadRate}/${sn.loadOcc})`);
}
{
  // 缓存占用率:ctx.buffer {occupied:23, capacity:34} → 基数 0.676,波动钳 [0.3,0.95]
  const s9 = new KpiSim(SIM.kpi, { seed: 7 });
  s9.update(1, { finished: 0, perState: {}, buffer: { occupied: 23, capacity: 34 } });
  let sn = s9.snapshot();
  ok(sn.bufferCap === 34, `缓存总槽数 = 34(理片笼 28 + 汇流 6,实际 ${sn.bufferCap})`);
  ok(sn.bufferRate >= 0.3 && sn.bufferRate <= 0.95, `缓存占用率在钳制范围(实际 ${sn.bufferRate})`);
  ok(sn.bufferOcc >= Math.floor(34 * 0.3) && sn.bufferOcc <= Math.ceil(34 * 0.95), `占用槽数与率自洽(${sn.bufferOcc} 槽)`);
  // 波动推进:占用率随仿真时间变化(非恒定,模拟理片进出)
  const r1 = sn.bufferRate;
  s9.update(50, { finished: 0, perState: {}, buffer: { occupied: 23, capacity: 34 } });
  const r2 = s9.snapshot().bufferRate;
  ok(r1 !== r2, `缓存占用率随仿真推进波动(${r1} → ${r2})`);
  // 无 ctx.buffer(防御):不抛错、占用自洽 0
  const s10 = new KpiSim(SIM.kpi, { seed: 8 });
  s10.update(1, { finished: 0, perState: {} });
  sn = s10.snapshot();
  ok(finite(sn.bufferRate) && sn.bufferOcc === 0 && sn.bufferCap === 0, `无 ctx.buffer 防御:率有限/槽位 0(实际 ${sn.bufferRate}/${sn.bufferOcc}/${sn.bufferCap})`);
}
{
  // 长跑无 NaN(含 WIP/装载率/缓存字段)
  const s11 = new KpiSim(SIM.kpi, { seed: 9 });
  let fin = 0;
  for (let i = 0; i < 2000; i++) {
    if (i % 9 === 0) fin += 1;
    s11.update(1, {
      finished: fin,
      perState: { 待切割: 2, 切割: 1, 磨边: 1, 清洗: 1, 钢化: 6, 中空: 2, 夹胶: 2, 成品: 3 },
      buffer: { occupied: 23, capacity: 34 },
    });
  }
  const sn = s11.snapshot();
  ok(finite(sn.wip) && finite(sn.loadRate) && finite(sn.loadOcc) && finite(sn.bufferRate) && finite(sn.bufferOcc), `T-117 字段长跑无 NaN(${sn.wip}/${sn.loadRate}/${sn.bufferRate})`);
  ok(sn.wip > 0 && sn.loadRate > 0 && sn.bufferRate > 0, `T-117 字段量级合理(${sn.wip} 片 / ${(sn.loadRate * 100).toFixed(0)}% / ${(sn.bufferRate * 100).toFixed(0)}%)`);
}
{
  // reset 归零:WIP/装载率/缓存回初始
  const s12 = new KpiSim(SIM.kpi, { seed: 10 });
  s12.update(5, { finished: 0, perState: { 钢化: 8 }, buffer: { occupied: 23, capacity: 34 } });
  s12.reset();
  const sn = s12.snapshot();
  ok(sn.wip === 0 && sn.loadRate === 0 && sn.bufferRate === 0, `reset 后 T-117 字段归零(${sn.wip}/${sn.loadRate}/${sn.bufferRate})`);
}

console.log('⑬ T-117 bufferStats 缓存设施占用统计(理片笼/汇流台占用槽数)');
{
  // 真实配置派生:理片笼 5 座(cols 6+6+6+6+4=28,glassCount 4+3+5+5+2=19)
  // + 汇流排片台 1 座(rows 6,glassCount 4)→ 容量 34 / 占用 23 —— 与 3D 场景一致
  const b = bufferStats([...HARP_RACKS, ...MERGE_TABLES]);
  ok(b.capacity === 34, `缓存总容量 = 34(理片笼 28 + 汇流 6,实际 ${b.capacity})`);
  ok(b.occupied === 23, `缓存占用槽数 = 23(实际 ${b.occupied})`);
  // 占用不超过容量(配置健壮性:glassCount ≤ 槽位)
  for (const d of [...HARP_RACKS, ...MERGE_TABLES]) {
    const cap = Number.isFinite(d.cols) ? d.cols : Number.isFinite(d.rows) ? d.rows : 0;
    ok(!(cap > 0) || d.glassCount <= cap, `${d.id} 占用 ${d.glassCount} ≤ 容量 ${cap}`);
  }
  // 防御:空数组 / 非法项 → 0
  ok(bufferStats([]).capacity === 0 && bufferStats([null, { cols: 3 }]).capacity === 3, `防御输入(空/非法项)${JSON.stringify(bufferStats([null, { cols: 3, glassCount: 2 }]))}`);
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
