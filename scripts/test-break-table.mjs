// 气浮掰片台冒烟测试(T-093,纯逻辑零 THREE):node scripts/test-break-table.mjs
// 验证:① BREAKTABLE 配置契约(落位/尺寸/顶杆 1横2纵/升程/节拍比例和=1/等高)
//      ② breakCycle 掰片节拍纯函数(顶起 smoothstep 端点/保持=1/回落归零/
//        周期循环/相位推进/非法周期防御)
import { BREAKTABLE } from '../src/config/equipment-config.js';
import { breakCycle } from '../src/factory/equipment/break-table.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① BREAKTABLE 配置契约');
const { pos, frame, rods, idle, sheet } = BREAKTABLE;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -28.5 && pos.z === -14, `落位切割机正东 x=-28.5 z=-14(实际 ${pos.x},${pos.z})`);
ok(frame.topY === 0.92, `台面高 0.92m 与其他产线等高(实际 ${frame.topY})`);
ok(frame.len > frame.wid && frame.len > 2, `台长 3.4m > 台宽 2.2m(沿 X 工艺流向,实际 len=${frame.len})`);
ok(rods.cross && Array.isArray(rods.verticals) && rods.verticals.length === 2,
  `顶杆 1 横 2 纵(横杆 + 纵杆×2,实际 ${rods.verticals.length})`);
ok(rods.lift === 0.1, `顶杆升程 0.1m(台面下 0.06 → 台上 0.04,实际 ${rods.lift})`);
const sum = idle.riseF + idle.holdF + idle.fallF;
ok(Math.abs(sum - 1) < 1e-9, `节拍三段比例和 = 1(顶起 ${idle.riseF} + 保持 ${idle.holdF} + 回落 ${idle.fallF} = ${sum})`);
ok(idle.cycleDur > 0 && idle.riseF > 0 && idle.holdF > 0 && idle.fallF > 0, `节拍时长/比例全为正(cycleDur=${idle.cycleDur})`);
ok(sheet.lift > 0 && sheet.lift < rods.lift, `玻璃微抬量 ${sheet.lift} < 顶杆升程 ${rods.lift}(示意分离幅度更小)`);
ok(sheet.len < frame.len && sheet.wid < frame.wid, `待掰玻璃尺寸小于台面(玻璃落于台上)`);
ok(BREAKTABLE.fan && BREAKTABLE.fan.w > 0 && BREAKTABLE.cabinet && BREAKTABLE.cabinet.h > 1,
  `供风系统(离心风机)与电控柜配置齐备`);

console.log('② breakCycle 掰片节拍纯函数');
const { cycleDur, riseF, holdF, fallF } = idle;
// 1. t=0 起始:回落位
let c = breakCycle(0, idle);
ok(c.lift === 0 && c.phase === 0, `t=0 顶杆回落位 lift=0 phase=0(实际 ${c.lift}/${c.phase})`);
// 2. 顶起段:smoothstep 中点 = 0.5、段末 = 1
const riseMid = (cycleDur * riseF) / 2;
c = breakCycle(riseMid, idle);
ok(Math.abs(c.lift - 0.5) < 1e-9, `顶起段中点 lift=0.5(smoothstep 对称,t=${riseMid.toFixed(3)},实际 ${c.lift})`);
c = breakCycle(cycleDur * riseF - 1e-6, idle);
ok(Math.abs(c.lift - 1) < 1e-6, `顶起段末 lift≈1(实际 ${c.lift})`);
// 3. 保持段恒 = 1(沿刀痕掰开)
c = breakCycle(cycleDur * (riseF + holdF / 2), idle);
ok(c.lift === 1, `保持段恒 lift=1(实际 ${c.lift})`);
// 4. 回落段:过半后 < 0.5、段末 = 0
c = breakCycle(cycleDur * (riseF + holdF + fallF * 0.75), idle);
ok(c.lift < 0.5 && c.lift > 0, `回落段 3/4 处 lift=${c.lift.toFixed(3)} ∈ (0, 0.5)(正在下降)`);
c = breakCycle(cycleDur * (riseF + holdF + fallF) + 1e-6, idle);
ok(Math.abs(c.lift) < 1e-9, `回落段末 lift≈0(实际 ${c.lift})`);
// 5. 周期循环:一个完整周期后回到同相位同升程(浮点容差 1e-9)
const a = breakCycle(1.234, idle);
const b = breakCycle(1.234 + cycleDur, idle);
ok(Math.abs(a.lift - b.lift) < 1e-9 && Math.abs(a.phase - b.phase) < 1e-9,
  `周期循环相位一致(lift ${a.lift}→${b.lift}, phase ${a.phase}→${b.phase})`);
// 6. 相位单调推进 0..1(非整周期段内)
ok(a.phase >= 0 && a.phase < 1, `相位 ∈ [0,1)(实际 ${a.phase})`);
ok(breakCycle(cycleDur * 2.5, idle).phase > 0.4, `跨多周期相位仍推进(2.5 周期 phase=${breakCycle(cycleDur * 2.5, idle).phase.toFixed(3)})`);
// 7. 非法周期防御(cycleDur ≤ 0 回退默认,不抛错)
const safe = breakCycle(3, { cycleDur: 0, riseF: 0.25, holdF: 0.3, fallF: 0.45 });
ok(Number.isFinite(safe.lift) && safe.lift >= 0 && safe.lift <= 1, `cycleDur=0 防御回退不抛错(lift=${safe.lift})`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
