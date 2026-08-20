// 分子筛灌装机冒烟测试(T-120,纯配置契约 + 节拍纯函数零 THREE):node scripts/test-molecular-filler.mjs
// 验证:① MOLSIEVE 配置契约(落位/立式柜体/料箱/真空泵/灌装枪头/待灌铝框/电控柜/节拍)
//      ② 站序合理性:落位中空线装配台北侧"铝框准备区",与装配台同 x 段、z 偏移避让产线,
//         与 BUTYLCOAT 热熔胶箱不同 x 段无干涉 —— 中空线站序补全 = 除膜→清洗→灯检→
//         铝框装配→分子筛灌装→丁基胶涂布→合片压合→翻转→打胶→输出固化
//      ③ molCycle 纯函数:下探→灌装保持→抬起三段/枪头升降界内/料箱颗粒微动/三色灯轮换/
//         非法配置防御零 NaN
import { MOLSIEVE, SPACER, BUTYLCOAT } from '../src/config/equipment-config.js';
import { molCycle } from '../src/factory/equipment/molecular-filler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① MOLSIEVE 配置契约');
const { pos, frame, hopper, vacuum, gun, work, cabinet, idle } = MOLSIEVE;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -40.1 && pos.z === 24.3, `落位中空线装配台北侧铝框准备区 x=-40.1 z=24.3(实际 ${pos.x},${pos.z})`);
ok(frame.len > 0 && frame.len < 3 && frame.wid > 0 && frame.wid < 2.2, `立式柜体 ${frame.len}×${frame.wid}m(紧凑柜体,不侵占产线)`);
ok(frame.h > 1.8 && frame.h < 3.2, `柜高 ${frame.h}m(真实分子筛灌装机约 2.8m 的演示缩比)`);
ok(typeof frame.body === 'number' && typeof frame.leg === 'number', `柜体面板(工业蓝灰)+ 骨架(深钢灰)材质配置正`);
ok(hopper.w > 0 && hopper.h > 0 && hopper.d > 0, `顶部料箱 ${hopper.w}×${hopper.h}×${hopper.d}m(分子筛储存/上料)`);
ok(typeof hopper.glass === 'number' && typeof hopper.lid === 'number', `料箱透明视窗 + 不锈钢上料盖配置正`);
ok(typeof hopper.beads === 'number', `分子筛颗粒(3A 干燥剂,淡蓝 0x${hopper.beads.toString(16)})配置正`);
ok(vacuum.w > 0 && vacuum.h > 0 && vacuum.d > 0, `真空泵上料装置 ${vacuum.w}×${vacuum.h}×${vacuum.d}m(自动上料补料)`);
ok(gun.baseY > 0 && gun.travel > 0 && gun.travel < 1, `灌装枪头待命高 ${gun.baseY}m/下探行程 ${gun.travel}m(下探灌入铝框空腔)`);
ok(work.len > 0 && work.wid > 0 && work.len < frame.len, `待灌铝框 ${work.len}×${work.wid}m(与 SPACER.frame 同款样式)`);
ok(work.y > 0.5 && work.y < 2, `灌装工作台面高 ${work.y}m(柜体中段工作位)`);
ok(cabinet.w > 0 && cabinet.h > 0 && cabinet.d > 0, `电控柜 ${cabinet.w}×${cabinet.h}×${cabinet.d}m(PLC 控制 + 触摸屏)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(idle.cycleDur > 0 && idle.cycleDur < 20 && idle.gunTravel > 0 && idle.gunTravel <= gun.travel, `灌装节拍:一动作循环 ${idle.cycleDur}s/枪头行程 ${idle.gunTravel}m(与下探行程一致)`);
ok(idle.beadFreq > 0 && idle.beadAmp >= 0 && idle.beadAmp < 0.1, `料箱颗粒微动:频率 ${idle.beadFreq}rad/s/幅度 ${idle.beadAmp}m(真空上料吸附感)`);

console.log('② 站序合理性(铝框装配 → 分子筛灌装 → 丁基胶涂布)');
const spacerN = SPACER.pos.z - SPACER.table.wid / 2; // 装配台北缘 = 26 - 0.9 = 25.1
const molsZmin = pos.z - frame.wid / 2; // 灌装机南缘
const molsZmax = pos.z + frame.wid / 2; // 灌装机北缘
const molsXmin = pos.x - frame.len / 2;
const molsXmax = pos.x + frame.len / 2;
ok(molsZmin <= spacerN - 0.2, `灌装机南缘 ${molsZmin.toFixed(2)} ≤ 装配台北缘 ${spacerN} 留净空 ≥0.2m(落位台北侧,不侵入产线动线)`);
const melterX = BUTYLCOAT.pos.x; // 丁基胶涂布机热熔胶箱 x 段
const melterZ = BUTYLCOAT.pos.z + BUTYLCOAT.melter.z; // 热熔胶箱 z = 26 - 1.45 = 24.55
ok(Math.abs(molsXmin - melterX) > 1.5 || Math.abs(molsZmax - melterZ) > 1.0, `灌装机 x 段 [${molsXmin.toFixed(2)},${molsXmax.toFixed(2)}] 与涂布机热熔胶箱(x=${melterX},z=${melterZ})不同区段无干涉`);
ok(near(Math.abs(pos.z - SPACER.pos.z), 1.7, 1e-9), `z 偏移 ${(Math.abs(pos.z - SPACER.pos.z)).toFixed(2)}m(北侧操作位,工人取框→灌装→放上装配台)`);
ok(frame.h + frame.baseH < 3.2, `柜顶高 ${(frame.h + frame.baseH).toFixed(2)}m(不超高遮挡参观视线)`);

console.log('③ molCycle 纯函数(灌装枪头下探→灌装保持→抬起循环)');
const cfg = { cycleDur: idle.cycleDur, beadFreq: idle.beadFreq, beadAmp: idle.beadAmp };
const r0 = molCycle(0, cfg);
ok(near(r0.phase, 0), `t=0 相位 0(实际 ${r0.phase})`);
ok(near(r0.gunLift, 0, 1e-3), `t=0 枪头待命位 gunLift=0(实际 ${r0.gunLift})`);
const rMid = molCycle(cfg.cycleDur * 0.5, cfg);
ok(near(rMid.gunLift, 1, 1e-3), `t=0.5 周期枪头全下探 gunLift=1(实际 ${rMid.gunLift})`);
// 三段:下探(ph<0.3 单调升)、保持(0.3~0.7 恒 1)、抬起(>0.7 单调降)
let monoDown = true;
let holdOk = true;
let monoUp = true;
for (let i = 0; i <= 100; i++) {
  const ph = i / 100;
  const r = molCycle(ph * cfg.cycleDur, cfg);
  if (ph < 0.3) { if (i > 0 && r.gunLift < molCycle((ph - 0.01) * cfg.cycleDur, cfg).gunLift - 1e-4) monoDown = false; }
  else if (ph < 0.7) { if (Math.abs(r.gunLift - 1) > 1e-3) holdOk = false; }
  else { if (i > 70 && r.gunLift > molCycle((ph - 0.01) * cfg.cycleDur, cfg).gunLift + 1e-4) monoUp = false; }
}
ok(monoDown, '下探段(ph 0~0.3)枪头单调下探');
ok(holdOk, '灌装保持段(ph 0.3~0.7)枪头恒定全下探(微脉动灌装)');
ok(monoUp, '抬起段(ph 0.7~1)枪头单调抬起');
ok(r0.gunLift >= 0 && r0.gunLift <= 1, `枪头升降界内 0..1(实际 ${r0.gunLift})`);
ok(Number.isFinite(r0.beadPulse) && Math.abs(r0.beadPulse) <= cfg.beadAmp + 1e-9, `料箱颗粒微动 |${r0.beadPulse.toFixed(4)}| ≤ 幅度 ${cfg.beadAmp}(真空上料吸附感)`);
ok(rMid.lampIdx === 0, `灌装期三色灯绿灯(idx=0)(实际 ${rMid.lampIdx})`);
ok(r0.lampIdx === 1, `待命/抬起期三色灯黄灯(idx=1)(实际 ${r0.lampIdx})`);
ok(Number.isFinite(molCycle(Number.NaN, cfg).gunLift) && Number.isFinite(molCycle(-1, cfg).gunLift), `NaN/负时间输入零 NaN`);
ok(Number.isFinite(molCycle(1e9, cfg).gunLift) && Number.isFinite(molCycle(0, { cycleDur: -1, beadFreq: 0, beadAmp: NaN }).gunLift), `超长时间/非法配置防御零 NaN(回退默认)`);
ok(Number.isFinite(molCycle(0, {}).gunLift) && Number.isFinite(molCycle(0, null).gunLift), `缺省/空配置防御零 NaN`);
// 相位单调(循环推进)
let phaseAsc = true;
for (let i = 0; i < 50; i++) {
  const a = molCycle(i * 0.1, cfg).phase;
  const b = molCycle((i + 1) * 0.1, cfg).phase;
  if (b < a - 1e-6 && i < 49) phaseAsc = false;
}
ok(phaseAsc, '相位随 t 单调推进(0→1 循环)');
ok(molCycle(cfg.cycleDur, cfg).phase < 1e-6, `t=周期时长 相位回绕 0(循环闭合)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
