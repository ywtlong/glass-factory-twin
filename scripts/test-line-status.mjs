// T-047 产线状态看板模拟器冒烟测试(node scripts/test-line-status.mjs)
// 覆盖:空厂待料 / 单线在制与轻载 / 满负荷实时利用率 = 设计利用率 /
//      设计利用率与瓶颈一致 / 节拍缺省现算与调度器一致 / 状态键中文映射 /
//      全满快照自洽 / 防御性输入(perState 缺省 / 未知键)
import { LineStatus, LINE_DEFS } from '../src/data/line-status.js';
import { SIM } from '../src/config/simulation-config.js';
import { stageTakts, utilizations, bottleneck } from '../src/simulation/scheduler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const sim = new LineStatus(SIM);
const byKey = (snap, key) => snap.lines.find((l) => l.key === key);

console.log('① 空厂快照:全待料 + 全部归零');
let s = sim.snapshot({ perState: {} });
ok(s.lines.length === 5, `5 条产线(实际 ${s.lines.length})`);
ok(s.lines.every((l) => l.inLine === 0 && l.lamp === 'wait'), `无在制 → 全部待料(灰灯)`);
ok(s.lines.every((l) => l.utilReal === 0 && l.load === 0), `无在制 → 实时利用率 0`);
ok(s.wip === 0, `全厂在制合计 0(实际 ${s.wip})`);
// 每线节拍 = 主工序设计节拍(与调度器同源)
const takts = stageTakts(SIM);
ok(byKey(s, 'cutting').takt === takts.CUTTING, `切割线节拍 ${byKey(s, 'cutting').takt}s = 调度器 CUTTING ${takts.CUTTING}s`);
ok(byKey(s, 'tempering').takt === +takts.TEMPERING.toFixed(1), `钢化线节拍 ${byKey(s, 'tempering').takt}s = 连续炉节拍 ${takts.TEMPERING.toFixed(1)}s`);

console.log('② 单线在制:钢化线 8 片 → 轻载(黄)');
s = sim.snapshot({ perState: { 钢化: 8 } });
const tp = byKey(s, 'tempering');
ok(tp.inLine === 8, `钢化线在制 8(实际 ${tp.inLine})`);
ok(near(tp.load, 0.5, 1e-3), `负载 = 8/16 = 0.5(实际 ${tp.load})`);
ok(tp.lamp === 'idle', `负载 0.5 < runLoad 0.6 → 轻载黄(实际 ${tp.lamp})`);
ok(near(tp.utilReal, tp.designUtil * 0.5, 1e-3), `实时利用率 = 设计 × 负载(${tp.utilReal} = ${tp.designUtil}×0.5)`);
ok(tp.designUtil > 0.2 && tp.designUtil < 0.3, `钢化线设计利用率 ≈ 0.256(连续炉节拍 6.14 ÷ 中空瓶颈 24;A2 第 5 轮后,实际 ${tp.designUtil})`);
ok(s.lines.filter((l) => l.key !== 'tempering').every((l) => l.inLine === 0 && l.lamp === 'wait'), `其余线仍待料`);
ok(s.wip === 8, `全厂在制合计 8(实际 ${s.wip})`);

console.log('③ 满负荷:钢化线 16 片 → 运行(绿)+ 实时利用率 = 设计利用率');
s = sim.snapshot({ perState: { 钢化: 16 } });
const tp2 = byKey(s, 'tempering');
ok(tp2.load === 1, `满载负载 = 1(实际 ${tp2.load})`);
ok(tp2.lamp === 'run', `满载 → 运行绿(实际 ${tp2.lamp})`);
ok(near(tp2.utilReal, tp2.designUtil, 1e-3), `实时利用率 = 设计利用率(${tp2.utilReal} = ${tp2.designUtil})`);

console.log('④ 轻载边界:切割线 1 片(容量 2)→ 负载 0.5 < 0.6 → 轻载;2 片 → 运行');
s = sim.snapshot({ perState: { 切割: 1 } });
ok(byKey(s, 'cutting').lamp === 'idle', `1/2 片 → 轻载黄(实际 ${byKey(s, 'cutting').lamp})`);
ok(byKey(s, 'cutting').utilReal < byKey(s, 'cutting').designUtil, `未满负荷 → 利用率低于设计值`);
s = sim.snapshot({ perState: { 待切割: 1, 切割: 1 } });
ok(byKey(s, 'cutting').inLine === 2 && byKey(s, 'cutting').lamp === 'run', `2/2 片 → 运行绿(实际 ${byKey(s, 'cutting').inLine}/${byKey(s, 'cutting').lamp})`);

console.log('⑤ 磨边线 = 磨边 + 清洗两状态求和');
s = sim.snapshot({ perState: { 磨边: 1, 清洗: 1 } });
const eg = byKey(s, 'edging');
ok(eg.inLine === 2, `磨边线在制 = 磨边+清洗 = 2(实际 ${eg.inLine})`);
ok(eg.lamp === 'run' && near(eg.utilReal, eg.designUtil, 1e-3), `满 2/2 → 运行 + 利用率 = 设计值(${eg.utilReal})`);

console.log('⑥ 设计利用率与瓶颈:中空线 = 1(瓶颈,A2 第 5 轮全线 8 站 24s 接棒),其余按节拍占比');
const util = utilizations(SIM);
const bn = bottleneck(SIM);
ok(bn.key === 'INSULATING', `瓶颈 = 中空线(A2 第 5 轮:全线 8 站时序化 24s 为最大)(实际 ${bn.key}/${bn.name})`);
ok(util.INSULATING === 1, `中空线设计利用率 = 1(实际 ${util.INSULATING})`);
s = sim.snapshot({ perState: { 中空: 8 } });
ok(byKey(s, 'insulating').designUtil === 1, `中空线设计利用率 1(实际 ${byKey(s, 'insulating').designUtil})`);
ok(byKey(s, 'insulating').lamp === 'run' && byKey(s, 'insulating').utilReal === 1, `中空满载(8/8)→ 100%(实际 ${byKey(s, 'insulating').utilReal})`);

console.log('⑦ 全厂快照:各线同时有在制 → 自洽');
s = sim.snapshot({ perState: { 待切割: 2, 切割: 2, 磨边: 2, 清洗: 2, 钢化: 16, 中空: 8, 夹胶: 2 } });
ok(s.wip === 34, `全厂在制合计 34(实际 ${s.wip})`);
ok(s.lines.every((l) => l.lamp === 'run'), `全部满载 → 全部运行绿`);
ok(s.lines.every((l) => l.utilReal > 0 && l.utilReal <= 1), `全部实时利用率 ∈ (0,1]`);
ok(byKey(s, 'laminating').utilReal > 0.5, `夹胶线利用率 = 14/24 ≈ 0.583(实际 ${byKey(s, 'laminating').utilReal})`);
ok(byKey(s, 'edging').utilReal < byKey(s, 'laminating').utilReal, `磨边线利用率 < 夹胶线(单机节拍短)(实际 ${byKey(s, 'edging').utilReal} < ${byKey(s, 'laminating').utilReal})`);

console.log('⑧ 防御性输入:perState 缺省 / 未知状态键');
s = sim.snapshot(); // perState 缺省 = 空
ok(s.wip === 0 && s.lines.every((l) => l.lamp === 'wait'), `perState 缺省 → 全待料`);
s = sim.snapshot({ perState: { 不存在的状态: 9, 钢化: 4 } });
ok(s.wip === 4 && byKey(s, 'tempering').inLine === 4, `未知键忽略(实际 wip=${s.wip})`);

console.log('⑨ 配置健全性:容量与阈值合理');
ok(SIM.linesPanel.capacity.tempering >= 14, `钢化线容量 16 与满负荷实测一致(实际 ${SIM.linesPanel.capacity.tempering})`);
ok(SIM.linesPanel.lamp.runLoad > 0.5 && SIM.linesPanel.lamp.runLoad < 1, `runLoad 分档阈值合理(${SIM.linesPanel.lamp.runLoad})`);
ok(LINE_DEFS.length === 5 && new Set(LINE_DEFS.map((d) => d.key)).size === 5, `产线定义 5 条且键唯一`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
