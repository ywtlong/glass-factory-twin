// 玻璃状态机冒烟测试(T-036,纯逻辑,零 THREE 依赖):node scripts/test-glass-sim.mjs
// 验证:初始批次/迁移校验/分支/自动推进/补片/重置 —— 供后续 M4 任务(T-037~T-045)回归复用
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { console.error(`  ✗ ${name}`); process.exitCode = 1; }
};

const sim = new GlassFlow();

// ① 初始批次:reset 铺开演示分布 —— A2 起 seedCount 计**投料单位**(wipUnits),
//   中空为成组投料(2 片/件),故总片数 ≥ seedCount(= 投料单位 + 中空配片数)
sim.reset();
ok(sim.stats().wipUnits === SIM.spawn.seedCount, `初始批次投料单位 ${sim.stats().wipUnits} 个(=seedCount ${SIM.spawn.seedCount})`);
ok(sim.order.length >= SIM.spawn.seedCount, `初始批次总片数 ${sim.order.length} ≥ seedCount(中空每件 2 片)`);
let s = sim.stats();
ok(s.total === sim.order.length && s.wip === s.total, `统计一致 total=${s.total} wip=${s.wip}`);

// ② 玻璃字段:ID / 尺寸 / 品种(颜色+厚度)/ 订单类型
const p0 = sim.getById(sim.order[0]);
ok(/^GL-\d{4}$/.test(p0.id), `ID 格式 ${p0.id}`);
ok(p0.width >= SIM.sizeRange.wMin && p0.width <= SIM.sizeRange.wMax, `尺寸宽 ${p0.width}m 在范围内`);
ok(SIM.glassTypes.some((t) => t.name === p0.type.name && t.tint === p0.type.tint), `品种 ${p0.type.name} 色 0x${p0.type.tint.toString(16)}`);
ok(['中空', '夹胶'].includes(p0.orderType), `订单类型 ${p0.orderType}`);

// ③ 迁移校验:合法通过 / 非法拒绝且不抛错
ok(sim.advanceTo(p0.id, 'CUTTING').ok, `${p0.id} 待切割→切割 合法`);
ok(!sim.advanceTo(p0.id, 'FINISHED').ok, `${p0.id} 切割→成品 非法被拒(须经钢化分支)`);
ok(sim.getById(p0.id).history.length === 2, `迁移留痕 ${p0.id} 共 ${p0.history.length} 条(初始+切割)`);
ok(!sim.advanceTo('GL-9999', 'CUTTING').ok, '不存在玻璃返回失败');

// ④ 分支:钢化后按订单类型 中空/夹胶
const ig = sim.createOrder(1, { orderType: '中空' })[0];
const lam = sim.createOrder(1, { orderType: '夹胶' })[0];
ok(sim.place(ig, 'INSULATING').ok, `${ig} 钢化→中空 分支可达`);
ok(sim.place(lam, 'LAMINATING').ok, `${lam} 钢化→夹胶 分支可达`);
ok(sim.getById(ig).history.some((h) => h.state === 'TEMPERING'), `${ig} 历史含钢化环节`);

// ⑤ 自动推进:模拟 200s,应有玻璃完工(钢化线整条 8+7+6+5+14+12≈52s)
for (let t = 0; t < 2000; t++) sim.update(0.1);
s = sim.stats();
ok(s.finished >= 2, `200s 后完工 ${s.finished} 片(≥2)`);
ok(s.wipUnits <= SIM.spawn.cap, `在制投料单位 ${s.wipUnits} ≤ cap ${SIM.spawn.cap}(A2:上限按投料单位计,配片不计入;总片数 ${s.wip} 可为其 2 倍内)`);
ok(sim.lastFinished && /^GL-\d{4}$/.test(sim.lastFinished), `最近完工 ${sim.lastFinished} 已记录`);
const sum = Object.values(s.perState).reduce((a, b) => a + b, 0);
ok(sum === s.total, `perState 之和 ${sum} = total ${s.total}`);

// ⑥ 重置:清空并恢复初始批次
sim.reset();
s = sim.stats();
ok(sim.stats().wipUnits === SIM.spawn.seedCount && sim.stats().finished === 0, `重置后恢复投料单位 ${sim.stats().wipUnits} 个(总片数 ${sim.order.length})、完工 0`);

console.log(`\n玻璃状态机冒烟测试:${pass} 项通过${process.exitCode ? '(有失败)' : ''}`);
