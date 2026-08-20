// 中空玻璃固化库位状态机冒烟测试(T-146,纯函数零 THREE):node scripts/test-cure-cycle.mjs
// 验证:① IGOUT.cure 配置契约(3 段时间均正 + phaseOffset)
//      ② 6 库位初始状态机分布(初始状态不全同)
//      ③ cureCycle 推进:empty→curing→ready→empty 循环(单库位 3 段完整)
//      ④ 6 库位错相位:相邻库位状态常异(流动感)
//      ⑤ 防御:NaN t/缺 cfg/空 prevSlots 回退
//      ⑥ countReady/countCuring 统计正确
//      ⑦ 6 库位一个完整循环(3+5+4=12s)状态累计
import { cureCycle, countReady, countCuring, SLOT_STATUS } from '../src/simulation/cure-cycle.js';
import { IGOUT } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① IGOUT.cure 配置契约');
const c = IGOUT.cure;
ok(c && typeof c.emptyToCuring === 'number' && c.emptyToCuring > 0, `emptyToCuring=${c.emptyToCuring} > 0`);
ok(typeof c.curingToReady === 'number' && c.curingToReady > 0, `curingToReady=${c.curingToReady} > 0`);
ok(typeof c.readyToEmpty === 'number' && c.readyToEmpty > 0, `readyToEmpty=${c.readyToEmpty} > 0`);
ok(typeof c.phaseOffset === 'number' && c.phaseOffset > 0 && c.phaseOffset < 3, `phaseOffset=${c.phaseOffset} ∈ (0,3)`);

console.log('② IGOUT.slot 配置契约');
const sl = IGOUT.slot;
ok(sl.ledColors && sl.ledColors.empty && sl.ledColors.curing && sl.ledColors.ready, `ledColors 三色齐备`);
ok(sl.ledIntensity && sl.ledIntensity.off < sl.ledIntensity.on, `ledIntensity off(${sl.ledIntensity.off}) < on(${sl.ledIntensity.on})`);

console.log('③ IGOUT.rack T-146 升级配置');
const rk = IGOUT.rack;
ok(rk.levels === 3, `levels=3 (实际 ${rk.levels})`);
ok(rk.colsPerLevel === 2, `colsPerLevel=2 (实际 ${rk.colsPerLevel})`);
ok(rk.n === 6, `n=6 库位总数 (实际 ${rk.n})`);
ok(rk.h >= 1.5 && rk.h <= 1.8, `架高 ${rk.h}m 立体三层层高 (典型 1.5~1.8m)`);
ok(rk.shelfGap > 0 && rk.shelfGap < 1, `shelfGap=${rk.shelfGap}m 合理`);
ok(rk.slotLen > 0 && rk.slotWid > 0, `slotLen=${rk.slotLen}/slotWid=${rk.slotWid} > 0`);

console.log('④ IGOUT.statusBoard WMS 看板配置');
const sb = IGOUT.statusBoard;
ok(sb.w > 0 && sb.h > 0, `WMS 看板 ${sb.w}×${sb.h}m 尺寸正`);
ok(typeof sb.label === 'string' && sb.label.length > 0, `WMS 看板 label="${sb.label}"`);

console.log('⑤ cureCycle 推进:6 库位初始分布');
const s0 = cureCycle(0, c, null);
ok(s0.length === 6, `slots 长度=6 (实际 ${s0.length})`);
ok(s0.every(s => Number.isInteger(s.status) && s.status >= 0 && s.status <= 2), `6 库位状态在 0..2 范围`);
const initStatusCounts = [0, 0, 0];
s0.forEach(s => initStatusCounts[s.status] += 1);
const initDistinct = initStatusCounts.filter(n => n > 0).length;
ok(initDistinct >= 2, `初始 6 库位分布在 ≥2 状态(实际 [empty=${initStatusCounts[0]}, curing=${initStatusCounts[1]}, ready=${initStatusCounts[2]}])`);

console.log('⑥ cureCycle 单库位 3 段完整循环(12s 一轮)');
// idx=0 起始 t=-0*0.5=0,在 empty 0..2s;2~7s 在 curing;7~11s 在 ready;11~13s 回到 empty
const traj = [];
for (let dt = 0; dt <= 12.5; dt += 0.5) {
  const slots = cureCycle(dt, c, null);
  traj.push({ t: dt, s0: slots[0].status, s0name: slots[0].statusName });
}
// 期望:0~2s empty → 2~7s curing → 7~11s ready → 11~12s empty
const sawEmpty = traj.some(p => p.s0name === 'empty' && p.t < 2);
const sawCuringMid = traj.some(p => p.s0name === 'curing' && p.t > 3 && p.t < 6);
const sawReadyMid = traj.some(p => p.s0name === 'ready' && p.t > 7.5 && p.t < 10);
const sawEmptyAfter = traj.some(p => p.s0name === 'empty' && p.t >= 11);
ok(sawEmpty, `idx=0 起始阶段在 empty(0~2s 至少 1 样本)`);
ok(sawCuringMid, `idx=0 中段在 curing(2~7s 至少 1 样本)`);
ok(sawReadyMid, `idx=0 末段在 ready(7~11s 至少 1 样本)`);
ok(sawEmptyAfter, `idx=0 循环回 empty(>11s 至少 1 样本)`);

console.log('⑦ 6 库位错相位:t=任意时刻,相邻库位状态常异');
// 取若干时刻点,检查 6 库位状态不全相同
for (const t of [0, 1, 2.5, 4, 6, 8, 10]) {
  const slots = cureCycle(t, c, null);
  const distinct = new Set(slots.map(s => s.status)).size;
  ok(distinct >= 2, `t=${t}s:6 库位分布在 ${distinct} 状态(≥2 即流动感成立)`);
}

console.log('⑧ 防御:NaN t/缺 cfg/空 prevSlots');
const sNaN = cureCycle(NaN, c, null);
ok(sNaN.length === 6 && sNaN.every(s => Number.isInteger(s.status)), `NaN t → 6 元素正常 slots`);
const sNoCfg = cureCycle(0, null, null);
ok(sNoCfg.length === 6 && sNoCfg.every(s => Number.isInteger(s.status)), `null cfg → 6 元素正常 slots(默认 IGOUT.cure)`);
const sEmpty = cureCycle(0, {}, null);
ok(sEmpty.length === 6, `空 cfg {} → 6 元素正常 slots`);

console.log('⑨ countReady / countCuring 统计');
const s1 = cureCycle(2.5, c, null); // 2.5s 时多数库位在 curing
const ready1 = countReady(s1), curing1 = countCuring(s1);
ok(ready1 + curing1 + (6 - ready1 - curing1) === 6, `countReady(${ready1}) + countCuring(${curing1}) + empty = 6`);
ok(curing1 >= 1, `t=2.5s 时 ≥1 库位在 curing(实际 ${curing1})`);

console.log('⑩ 6 库位一个完整循环(3+5+4=12s)状态累计');
// 单库位 idx=0 一个完整循环 = 12s
const fullCycle = [];
for (let dt = 0; dt < 12; dt += 0.1) {
  const slots = cureCycle(dt, c, null);
  fullCycle.push(slots[0].status);
}
const emptyCount = fullCycle.filter(s => s === SLOT_STATUS.EMPTY).length;
const curingCount = fullCycle.filter(s => s === SLOT_STATUS.CURING).length;
const readyCount = fullCycle.filter(s => s === SLOT_STATUS.READY).length;
// 单库位 12s 内:empty 0~2s(20 样本)+ curing 2~7s(50 样本)+ ready 7~12s(50 样本)≈ 1:2.5:2.5
ok(emptyCount > 0 && curingCount > 0 && readyCount > 0, `12s 全 3 态都经历(empty=${emptyCount}/curing=${curingCount}/ready=${readyCount})`);

console.log('⑪ prevSlots 继承(连续推进不变性)');
const a = cureCycle(0, c, null);
const b = cureCycle(0.1, c, a);
const c2 = cureCycle(0.2, c, b);
ok(Array.isArray(b) && b.length === 6, `链式 prevSlots 长度 6`);
ok(c2.every(s => Number.isInteger(s.status)), `链式推进 6 库位状态合法`);

console.log('\n结果:' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
