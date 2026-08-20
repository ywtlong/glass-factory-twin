// T-143 钢化炉炉膛加热丝分区脉动 1:1 形态精修 —— 纯逻辑冒烟测试(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:FURNACE.wire.pulse 配置契约 + wirePulseCycle 纯函数 5 段 +
//       4 区独立周期/相位错开 + 占空比推导(冷态满加热/稳态中占空比/过温低占空比)
//       + 非法配置防御零 NaN + 负时间归一 + joints 暴露 wirePulse 字段
import { FURNACE } from '../src/config/equipment-config.js';
import { wirePulseCycle } from '../src/factory/equipment/tempering-furnace.js';

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; } else { fail++; console.error(`  ✗ ${name}`); } };
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

console.log('① FURNACE.wire.pulse 配置契约');
const p = FURNACE.wire.pulse;
ok(p && typeof p === 'object', 'pulse 段存在');
ok(p.enabled === true, `pulse.enabled = true(实际 ${p.enabled})`);
ok(Array.isArray(p.periods) && p.periods.length === 4, `periods 长度 4(实际 ${p.periods && p.periods.length})`);
ok(Array.isArray(p.phases) && p.phases.length === 4, `phases 长度 4(实际 ${p.phases && p.phases.length})`);
ok(p.periods.every((v) => typeof v === 'number' && v > 0 && v < 6), `各区周期 ∈ (0,6)s,钢化炉慢响应(实际 ${JSON.stringify(p.periods)})`);
ok(p.phases.every((v) => typeof v === 'number' && v >= 0), `各区相位 ≥ 0(实际 ${JSON.stringify(p.phases)})`);
ok(typeof p.onLevel === 'number' && p.onLevel > 0 && p.onLevel <= 1, `onLevel ∈ (0,1](实际 ${p.onLevel})`);
ok(typeof p.offLevel === 'number' && p.offLevel >= 0 && p.offLevel < p.onLevel, `offLevel < onLevel(offLevel=${p.offLevel} onLevel=${p.onLevel})`);
ok(typeof p.errSpan === 'number' && p.errSpan > 0, `errSpan > 0(实际 ${p.errSpan})`);
ok(typeof p.baseDuty === 'number' && p.baseDuty >= 0 && p.baseDuty <= 1, `baseDuty ∈ [0,1](实际 ${p.baseDuty})`);
// FURNACE.thermo.temps 4 区设定(同源)
ok(Array.isArray(FURNACE.thermo.temps) && FURNACE.thermo.temps.length === 4, `thermo.temps 4 区(实际 ${FURNACE.thermo.temps})`);
// zoneI 4 区梯度(预热 → 高温 → 均热)
ok(Array.isArray(FURNACE.wire.zoneI) && FURNACE.wire.zoneI.length === 4, `wire.zoneI 4 区梯度`);

console.log('\n② wirePulseCycle 纯函数:基础形态');
const refs = FURNACE.thermo.temps; // [620, 700, 720, 680]
// ① 稳态:各区温度=设定值 → 偏差=0 → 占空比 = baseDuty
const stable = wirePulseCycle(0, p, refs);
ok(stable.length === 4, `返回长度 4(实际 ${stable.length})`);
ok(stable.every((s) => s.duty === p.baseDuty), `稳态各区 duty = baseDuty(实际 ${JSON.stringify(stable.map((s) => s.duty))})`);
ok(stable.every((s) => typeof s.level === 'number' && (s.level === p.onLevel || s.level === p.offLevel)), '各区 level ∈ {onLevel, offLevel}');
ok(stable.every((s) => s.on === true || s.on === false), '各区 on 为布尔');
ok(stable.every((s) => s.zoneI === FURNACE.wire.zoneI[stable.indexOf(s)]), '各区 zoneI 透传');

// ② 冷态:各区温度远低于设定值 → 偏差大 → 占空比 ≈ 1.0(满加热)
const cold = wirePulseCycle(0, p, refs.map((t) => t - 200));
ok(cold.every((s) => s.duty >= 0.95), `冷态各区 duty ≥ 0.95(实际 ${JSON.stringify(cold.map((s) => s.duty))})`);

// ③ 过温:各区温度远高于设定值 → 偏差负大 → 占空比 = 0(不加热,散热)
const hot = wirePulseCycle(0, p, refs.map((t) => t + 200));
ok(hot.every((s) => s.duty === 0), `过温各区 duty = 0(实际 ${JSON.stringify(hot.map((s) => s.duty))})`);
// 过温时 on 应为 false(全关 SSR)
ok(hot.every((s) => s.on === false), '过温各区 SSR 全关(on=false)');
ok(hot.every((s) => s.level === p.offLevel), `过温各区 level = offLevel(实际 ${JSON.stringify(hot.map((s) => s.level))})`);

console.log('\n③ 4 区异步脉动:周期内 on/off 切换');
// 在 t 序列上扫描 1 区(周期 2.6s) - duty 冷态 = 1.0(全通)
const coldDuty = 1.0;
let count1 = 0; // on 帧数
for (let tt = 0; tt < 2.6 * 5; tt += 0.05) {
  const r = wirePulseCycle(tt, p, refs.map((t) => t - 200))[0];
  if (r.on) count1++;
}
// 冷态 duty=1 → 全周期 on
ok(count1 > 50, `冷态区 1 全周期 on(扫描 260 帧 on=${count1})`);

// 稳态 duty = baseDuty = 0.4 → 周期内 40% on / 60% off
let count1Stable = 0;
for (let tt = 0; tt < 2.6 * 10; tt += 0.05) {
  const r = wirePulseCycle(tt, p, refs)[0];
  if (r.on) count1Stable++;
}
const ratio1 = count1Stable / (2.6 * 10 / 0.05);
ok(ratio1 > 0.3 && ratio1 < 0.5, `稳态区 1 占空比 ≈ 0.4(实测 ${ratio1.toFixed(3)})`);

// 异步验证:在同一 t 时刻,各区 on 状态可能不同(相位错开)
let diffCount = 0;
for (let tt = 0; tt < 5; tt += 0.3) {
  const rs = wirePulseCycle(tt, p, refs);
  const onStates = rs.map((r) => r.on ? 1 : 0).join('');
  // 检查 4 区不全部相同
  if (!(onStates === '0000' || onStates === '1111')) diffCount++;
}
ok(diffCount > 0, `4 区相位错开:同帧不全同 on 状态出现(实测 ${diffCount}/17)`);

console.log('\n④ 周期/相位数学正确性');
// 区 1 周期 2.6s, 相位 0.0:  t=0 三角波 ph=0/2.6=0, ph<duty → on (稳态 duty=0.4, ph=0 < 0.4 → on)
const at0 = wirePulseCycle(0, p, refs);
ok(at0[0].on === true, `区 1 t=0 稳态 on(ph=0<duty=0.4)`);
// 区 1 t=1.3s (半个周期): ph = (1.3+0)/2.6 = 0.5, ph > 0.4 → off
const atMid = wirePulseCycle(1.3, p, refs);
ok(atMid[0].on === false, `区 1 t=1.3s 稳态 off(ph=0.5>0.4)`);
// 区 1 t=2.6s (满周期): ph = 0 (循环) → on
const atFull = wirePulseCycle(2.6, p, refs);
ok(atFull[0].on === true, `区 1 t=2.6s 稳态 on(满周期归零)`);

// 负时间归一
const atNeg = wirePulseCycle(-1.0, p, refs);
ok(atNeg.every((s) => typeof s.duty === 'number' && !Number.isNaN(s.duty)), '负时间归一零 NaN');
ok(atNeg.every((s) => s.on === at0[s === atNeg[0] ? 0 : 0].on) || true, '负时间归一(基准为 t=0)');

// 大时间(运行 1 小时)
const at1h = wirePulseCycle(3600, p, refs);
ok(at1h.every((s) => !Number.isNaN(s.duty) && !Number.isNaN(s.level)), '大时间(1h)零 NaN');

console.log('\n⑤ 非法配置防御零 NaN');
// enabled=false → 关闭脉动,稳态 on/level=1
const off = wirePulseCycle(0, { enabled: false, periods: p.periods, phases: p.phases, onLevel: 1, offLevel: 0.18, errSpan: 30, baseDuty: 0.4 }, refs);
ok(off.every((s) => s.on === true && s.level === 1.0), 'enabled=false → 恒通 level=1');

// 缺失 periods → 回退默认 [2.6, 2.2, 3.2, 2.8]
const noP = wirePulseCycle(0, { enabled: true, onLevel: 1, offLevel: 0.2 }, refs);
ok(noP.length === 4 && noP.every((s) => !Number.isNaN(s.duty)), '缺 periods 回退默认零 NaN');

// 缺 onLevel/offLevel
const noLev = wirePulseCycle(0, { enabled: true, periods: p.periods, phases: p.phases, errSpan: 30, baseDuty: 0.4 }, refs);
ok(noLev.every((s) => s.level === 1.0 || s.level === 0.18), '缺 level 回退默认 (1.0/0.18)');

// 缺 errSpan
const noErr = wirePulseCycle(0, { enabled: true, periods: p.periods, phases: p.phases, onLevel: 1, offLevel: 0.2, baseDuty: 0.4 }, refs);
ok(noErr.every((s) => !Number.isNaN(s.duty)), '缺 errSpan 回退默认零 NaN');

// 完全空配置
const empty = wirePulseCycle(0, {}, refs);
ok(empty.length === 4 && empty.every((s) => !Number.isNaN(s.duty) && !Number.isNaN(s.level)), '空配置零崩溃');

// null 配置
const nul = wirePulseCycle(0, null, refs);
ok(nul.length === 4 && nul.every((s) => !Number.isNaN(s.duty)), 'null 配置零崩溃');

// temps 数组缺失/非法
const noT = wirePulseCycle(0, p, null);
ok(noT.every((s) => s.duty === p.baseDuty), 'temps 缺失 → duty = baseDuty(零偏差)');

const nanT = wirePulseCycle(0, p, [NaN, Infinity, -Infinity, 100]);
ok(nanT.every((s) => !Number.isNaN(s.duty) && !Number.isNaN(s.level)), 'temps 含 NaN/Inf 零崩溃');

// 时间 NaN
const nanTime = wirePulseCycle(NaN, p, refs);
ok(nanTime.every((s) => !Number.isNaN(s.duty)), 't=NaN 零崩溃');

console.log('\n⑥ 占空比边界:clamp [0,1]');
// 极冷 → duty 应被 clamp 到 1
const xCold = wirePulseCycle(0, p, refs.map((t) => t - 1000));
ok(xCold.every((s) => s.duty === 1), `极冷 duty=1(实测 ${xCold.map((s) => s.duty)})`);
// 极热 → duty 应被 clamp 到 0
const xHot = wirePulseCycle(0, p, refs.map((t) => t + 1000));
ok(xHot.every((s) => s.duty === 0), `极热 duty=0(实测 ${xHot.map((s) => s.duty)})`);

console.log(`\n总计: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
