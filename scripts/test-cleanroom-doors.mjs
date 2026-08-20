// 合片室双道门节拍纯函数冒烟测试(T-139,零 THREE 依赖):node scripts/test-cleanroom-doors.mjs
// 验证:① CLEANROOM.doors 配置契约(门扇规格/导轨/拉手/防撞条/节拍/颜色)
//      ② CLEANROOM.room.doorEW/doorEH 新增配置存在
//      ③ doorCycle 纯函数:三段(slow 开门/保持/慢闭)/smoothstep/slide 0..slideFrac/
//        lampOn 0/1 切换/非法配置防御零 NaN
//      ④ 站序合理性:南墙入口/东墙出口双道门与 TRANSFER 西端/AGV 南主干道无穿模
import { CLEANROOM } from '../src/config/equipment-config.js';
import { doorCycle } from '../src/factory/equipment/lamination-room.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① CLEANROOM.doors 配置契约');
const d = CLEANROOM.doors;
ok(typeof d === 'object', 'doors 段存在');
ok(d.panelW > 0 && d.panelH > 0 && d.panelT > 0, `单扇门规格 panelW×H×T = ${d.panelW}×${d.panelH}×${d.panelT}m`);
ok(d.panelW * 2 <= CLEANROOM.room.doorW + 0.01, `两扇门总宽 ${(d.panelW * 2).toFixed(2)}m ≤ 门洞 doorW=${CLEANROOM.room.doorW}m(对开空间充足)`);
ok(d.frameW > 0 && d.frameW < 0.1, `门框宽 ${d.frameW}m(不锈钢 U 形)`);
ok(d.handleLen > 0.1 && d.handleR > 0, `拉手(竖管):长 ${d.handleLen}m/径 ${d.handleR}m`);
ok(d.stripW > 0 && d.stripH > 0, `防撞条规格 ${d.stripW}×${d.stripH}m(警示黄 GB 2893)`);
ok(d.railW > 0 && d.railH > 0, `上导轨 ${d.railW}×${d.railH}m(深灰)`);
ok(d.guideFloor > 0 && d.guideFloor < 0.05, `地面导向槽深 ${d.guideFloor}m(不锈钢 U 槽)`);
ok(d.cycleDur > 0 && d.cycleDur < 20, `开门周期 ${d.cycleDur}s(慢速体现工人进出)`);
ok(d.openF > 0 && d.holdF > 0 && d.closeF > 0, `三段比例 openF=${d.openF}/holdF=${d.holdF}/closeF=${d.closeF}`);
ok(near(d.openF + d.holdF + d.closeF, 1, 1e-6), `三段比例之和 = 1(实际 ${(d.openF + d.holdF + d.closeF).toFixed(4)})`);
ok(d.slideFrac > 0 && d.slideFrac <= 1, `外推比例 slideFrac=${d.slideFrac}(≤1)`);
ok(typeof d.color === 'object' && typeof d.color.glass === 'number', '颜色段 color.glass 数值存在');
ok(d.color.frame && d.color.rail && d.color.handle && d.color.strip, '颜色段 frame/rail/handle/strip 存在');
ok(d.color.indicator && d.color.indicatorOpen, '指示灯颜色 indicator(待机绿)/indicatorOpen(开门青) 存在');

console.log('② CLEANROOM.room 东墙出口门洞配置(T-139 新增)');
const r = CLEANROOM.room;
ok(typeof r.doorEW === 'number' && r.doorEW > 0, `东墙门洞宽 doorEW=${r.doorEW}m`);
ok(typeof r.doorEH === 'number' && r.doorEH > 0, `东墙门洞高 doorEH=${r.doorEH}m`);
ok(r.doorEW === r.doorW && r.doorEH === r.doorH, '东墙门洞尺寸 = 南墙门洞尺寸(对称设计)');

console.log('③ doorCycle 纯函数(缓启→保持→缓闭三段)');
const cfg = { cycleDur: d.cycleDur, openF: d.openF, holdF: d.holdF, closeF: d.closeF, slideFrac: d.slideFrac };
const r0 = doorCycle(0, cfg);
ok(near(r0.phase, 0), `t=0 相位 0(实际 ${r0.phase})`);
ok(near(r0.open, 0, 1e-3), `t=0 开门度 0(全闭态)`);
ok(near(r0.slide, 0, 1e-3), `t=0 slide=0(门扇合拢)`);
ok(r0.lampOn === false, 't=0 指示灯 off(全闭)');
const rMidOpen = doorCycle(cfg.cycleDur * (d.openF / 2), cfg);
ok(rMidOpen.open > 0.3 && rMidOpen.open < 0.7, `t=openF/2 开门度 ~0.5(实际 ${rMidOpen.open},缓启中点)`);
ok(rMidOpen.lampOn === true, 't=openF/2 指示灯 on(开门中)');
const rFullOpen = doorCycle(cfg.cycleDur * (d.openF + d.holdF / 2), cfg);
ok(near(rFullOpen.open, 1, 1e-3), `t=openF+holdF/2 开门度=1(保持全开,实际 ${rFullOpen.open})`);
ok(near(rFullOpen.slide, cfg.slideFrac, 1e-3), `t=保持期 slide=slideFrac=${cfg.slideFrac}(最大外推)`);
ok(rFullOpen.lampOn === true, 't=保持期 指示灯 on(全开)');
const rMidClose = doorCycle(cfg.cycleDur * (d.openF + d.holdF + d.closeF / 2), cfg);
ok(rMidClose.open > 0.3 && rMidClose.open < 0.7, `t=openF+holdF+closeF/2 开门度 ~0.5(缓闭中点,实际 ${rMidClose.open})`);
ok(rMidClose.lampOn === true, 't=缓闭期 指示灯 on(关门中)');
const rEnd = doorCycle(cfg.cycleDur * 0.999, cfg);
ok(rEnd.open < 0.05, `t=0.999 开门度≈0(全闭,实际 ${rEnd.open})`);
ok(rEnd.lampOn === false, 't=0.999 指示灯 off(全闭)');

// 三段单调性:开门段单调升、保持段恒 1、关门段单调降
let monoUp = true;
let holdOk = true;
let monoDown = true;
let prev = 0;
for (let i = 0; i < 40; i++) {
  const p = i / 40;
  const r = doorCycle(cfg.cycleDur * p, cfg);
  if (p < d.openF) {
    if (r.open < prev - 1e-3) monoUp = false;
  } else if (p < d.openF + d.holdF) {
    if (Math.abs(r.open - 1) > 1e-3) holdOk = false;
  } else {
    if (r.open > prev + 1e-3) monoDown = false;
  }
  prev = r.open;
}
ok(monoUp, '开门段(0..openF)开门度单调升');
ok(holdOk, '保持段(openF..openF+holdF)开门度恒 1');
ok(monoDown, '关门段(openF+holdF..1)开门度单调降');

// slide 0..slideFrac 界内
let slideInRange = true;
for (let i = 0; i <= 100; i++) {
  const r = doorCycle(cfg.cycleDur * (i / 100), cfg);
  if (!(r.slide >= 0 && r.slide <= cfg.slideFrac + 1e-6)) slideInRange = false;
}
ok(slideInRange, `全程 slide ∈ [0, ${cfg.slideFrac}]`);

// 非法配置防御(零 NaN 回退默认)
const bad1 = doorCycle(NaN, null);
ok(Number.isFinite(bad1.phase) && Number.isFinite(bad1.open) && Number.isFinite(bad1.slide), 'doorCycle(NaN, null) 零 NaN');
ok(typeof bad1.lampOn === 'boolean', 'doorCycle(NaN, null) lampOn=boolean');

const bad2 = doorCycle(1, { cycleDur: -3, openF: NaN, holdF: -1, closeF: 0, slideFrac: NaN });
ok(Number.isFinite(bad2.phase) && bad2.open >= 0 && bad2.open <= 1, '非法配置(全 NaN/负)回退默认,开门度界内');

const negT = doorCycle(-5, cfg);
ok(negT.phase >= 0 && negT.phase < 1, `负时间相位归一 [0,1)(实际 ${negT.phase})`);

// 确定性:同输入同输出
const a1 = doorCycle(2.5, cfg);
const a2 = doorCycle(2.5, cfg);
ok(a1.phase === a2.phase && a1.open === a2.open && a1.slide === a2.slide, '确定性:同 t 同输出(自动化可复现)');

console.log('④ 站序合理性(双道门与相邻设施无穿模)');
// 南墙门洞中心 (0, +halfW=2.5),门洞宽 2.2;AGV 南主干道 z=33 远距,无穿模
ok(Math.abs(CLEANROOM.pos.z + r.wid / 2 - 33) > 3, `南墙门洞距 AGV 南主干道 z=33 净空 ${(33 - (CLEANROOM.pos.z + r.wid / 2)).toFixed(1)}m(>3m,不侵入 AGV 车道)`);
// 东墙门洞中心 (+halfL=3.5, 0);TRANSFER 西端 x=24.5-2.5=22,合片室东墙 x=18+3.5=21.5,距 0.5m
ok(CLEANROOM.pos.x + r.len / 2 < 22, `东墙门洞 x=${(CLEANROOM.pos.x + r.len / 2).toFixed(2)} < TRANSFER 西端 22(留 0.5m 转运空档)`);

console.log(`\n${pass} 项通过, ${fail} 项失败`);
if (fail > 0) process.exit(1);
