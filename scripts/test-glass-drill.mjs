// 玻璃数控钻孔机冒烟测试(T-127,纯配置契约 + 节拍纯函数零 THREE):node scripts/test-glass-drill.mjs
// 验证:① DRILL 配置契约(落位/机身/龙门/上下对钻电主轴/待钻玻璃/定位夹紧/冷却水/电控柜/修钻/节拍)
//      ② 站序合理性:落位切割区东端(掰片台东侧)—— 掰片台玻璃 → 钻孔(开缺打孔)→ 经
//         切割→磨边过桥送磨边机;西端避让掰片台/东端避让磨边→钢化过桥/南缘避让理片笼
//      ③ drillCycle 纯函数:夹紧→下钻→上钻→松开换位五段/进给界内/冷却水联动/灯色轮换/
//         非法配置防御零 NaN
import { DRILL, BREAKTABLE, EDGEDOWN } from '../src/config/equipment-config.js';
import { drillCycle } from '../src/factory/equipment/glass-drill.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① DRILL 配置契约');
const { pos, frame, gantry, spindle, sheet, clamp, coolant, cabinet, dresser, idle } = DRILL;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -22 && pos.z === -14, `落位切割区东端 x=-22 z=-14(实际 ${pos.x},${pos.z})`);
ok(frame.len > 1.5 && frame.len < 3.5 && frame.wid > 1 && frame.wid < 3, `机身 ${frame.len}×${frame.wid}m(水平工作台式,紧凑不侵占)`);
ok(near(frame.topY, 0.92, 1e-9), `工作台面高 ${frame.topY}m(与全线等高,玻璃水平流转)`);
ok(typeof frame.body === 'number' && typeof frame.leg === 'number', `机身侧板(工业蓝灰)+ 骨架(深钢灰)材质配置正`);
ok(gantry.colH > 1 && gantry.beamY > 1.5, `钻孔龙门:立柱高 ${gantry.colH}m/顶梁高 ${gantry.beamY}m(上电主轴立式安装)`);
ok(spindle.upH > 1.4 && spindle.upH < 2.2 && spindle.downY > 0.3 && spindle.downY < 0.8, `上下对钻电主轴基准高:上 ${spindle.upH}m/下 ${spindle.downY}m(同轴对钻)`);
ok(spindle.holder > 0.1 && spindle.bitLen > 0.1, `电主轴壳体 ${spindle.holder}m + 金刚石钻头 ${spindle.bitLen}m(空心套料钻)`);
ok(spindle.spin > 10 && spindle.spin < 60, `钻头高速自转 ${spindle.spin}rad/s(电主轴 8000r/min 缩比)`);
ok(sheet.w > 1 && sheet.h > 0.005 && sheet.d > 0.5, `待钻玻璃 ${sheet.w}×${sheet.h}×${sheet.d}m(门窗玻璃,带五金安装孔位)`);
ok(typeof sheet.hole === 'number', `孔位标记圈材质(深色)配置正`);
ok(clamp.w > 0 && clamp.h > 0 && clamp.gap > 0.03, `定位夹紧:挡块 ${clamp.w}m + 压脚间隙 ${clamp.gap}m(钻孔时玻璃固定)`);
ok(coolant.w > 0 && coolant.h > 0, `冷却水系统:冷水机 ${coolant.w}×${coolant.h}m(电主轴水冷 + 钻头喷水 + 回水盘)`);
ok(cabinet.w > 0 && cabinet.h > 0 && cabinet.d > 0, `电控柜 ${cabinet.w}×${cabinet.h}×${cabinet.d}m(PLC 触摸屏)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(dresser.postH > 0.5, `自动修钻装置:磨石立柱高 ${dresser.postH}m(钻孔达到数量后刃磨钻头)`);
ok(idle.cycleDur > 0 && idle.cycleDur < 20, `钻孔节拍:一动作循环 ${idle.cycleDur}s(夹紧+双面钻孔+换位)`);
ok(idle.feed > 0.1 && idle.feed < 0.6, `钻头进给行程 ${idle.feed}m(上下各向玻璃面进给)`);

console.log('② 站序合理性(切割 → 钻孔 → 磨边:打孔区切磨连线)');
const breakEast = BREAKTABLE.pos.x + BREAKTABLE.frame.len / 2; // 掰片台东端(台面 3.4 半宽 1.7)
const drillXmin = pos.x - frame.len / 2; // 钻孔机西端
const drillXmax = pos.x + frame.len / 2; // 钻孔机东端
const drillZmin = pos.z - frame.wid / 2; // 钻孔机南缘
ok(drillXmin >= breakEast + 2.5, `钻孔机西端 ${drillXmin.toFixed(2)} ≥ 掰片台东端 ${breakEast.toFixed(2)}+2.5m(转运空档,承接掰片台玻璃)`);
ok(drillXmax <= -18.9 - 1.0, `钻孔机东端 ${drillXmax.toFixed(2)} ≤ 磨边→钢化过桥南行段 x=-18.9 -1.0m(不穿桥)`);
ok(drillZmin >= -16.3 + 0.9, `钻孔机南缘 ${drillZmin.toFixed(2)} ≥ 切割后理片笼北缘 -16.3+0.9m(不侵理片缓存区)`);
ok(near(pos.z, BREAKTABLE.pos.z, 1e-9), `钻孔机与掰片台同 z=${pos.z}(切割线同轴,玻璃水平接续)`);
ok(frame.h + frame.baseH < 2.4, `机顶高 ${(frame.h + frame.baseH).toFixed(2)}m(不超高遮挡参观视线)`);
ok(pos.z < EDGEDOWN.pos.z, `钻孔机 z=${pos.z} 与下片台 z=${EDGEDOWN.pos.z} 不同行(切割区 vs 磨边区,打孔区位于切磨连线)`);

console.log('③ drillCycle 纯函数(夹紧→下钻→上钻→松开换位循环)');
const cfg = { cycleDur: idle.cycleDur, feed: idle.feed };
const r0 = drillCycle(0, cfg);
ok(near(r0.phase, 0), `t=0 相位 0(实际 ${r0.phase})`);
ok(near(r0.clamp, 0), `t=0 夹紧 0(实际 ${r0.clamp})`);
ok(near(r0.lower, 0) && near(r0.upper, 0), `t=0 上下钻头回位(实际 lower=${r0.lower} upper=${r0.upper})`);
ok(near(r0.coolant, 0), `t=0 冷却水停(实际 ${r0.coolant})`);
// 五段:夹紧(0~0.15)→ 下钻进给(0.15~0.4)→ 上钻进给(0.5~0.75)→ 上钻退回(0.75~0.85)→ 松开换位(0.85~1)
const cMid = drillCycle(cfg.cycleDur * 0.1, cfg).clamp; // 夹紧中段 ≈0.667
ok(near(drillCycle(0, cfg).clamp, 0) && cMid > 0.3 && cMid < 0.95 && near(drillCycle(cfg.cycleDur * 0.4, cfg).clamp, 1, 1e-3), `夹紧段(0~0.15)单调升至 1(定位夹紧,0.1 相位实测 ${cMid})`);
let clampHeld = true;
for (let i = 40; i <= 170; i++) {
  const r = drillCycle(cfg.cycleDur * (i / 200), cfg);
  if (Math.abs(r.clamp - 1) > 1e-3) clampHeld = false; // 钻孔期恒夹紧
}
ok(clampHeld, '钻孔期(0.2~0.85)压脚恒夹紧 1(玻璃固定)');
ok(drillCycle(cfg.cycleDur * 0.99, cfg).clamp < 0.1, `松开换位段(0.85~1)夹紧回落接近 0(换位,0.99 相位实测 ${drillCycle(cfg.cycleDur * 0.99, cfg).clamp})`);
let lowerSeq = true;
let upperSeq = true;
let coolantOn = false;
let prevLower = 0;
let prevUpper = 0;
for (let i = 0; i <= 200; i++) {
  const ph = i / 200;
  const r = drillCycle(cfg.cycleDur * ph, cfg);
  if (ph >= 0.15 && ph <= 0.4) { if (r.lower < prevLower - 1e-3) lowerSeq = false; } // 下钻段单调升
  else if (ph > 0.4 && ph <= 0.5) { if (r.lower > prevLower + 1e-3) lowerSeq = false; } // 退回段单调降
  if (ph >= 0.5 && ph <= 0.75) { if (r.upper < prevUpper - 1e-3) upperSeq = false; } // 上钻段单调升
  else if (ph > 0.75 && ph <= 0.85) { if (r.upper > prevUpper + 1e-3) upperSeq = false; } // 退回段单调降
  if (ph >= 0.15 && ph <= 0.85 && r.coolant > 0.5) coolantOn = true;
  prevLower = r.lower;
  prevUpper = r.upper;
}
ok(lowerSeq, '下钻头:进给段(0.15~0.4)单调升、退回段(0.4~0.5)单调降(先钻下平面)');
ok(upperSeq, '上钻头:进给段(0.5~0.75)单调升、退回段(0.75~0.85)单调降(后钻上平面)');
ok(coolantOn, '冷却水:钻孔期(0.15~0.85)喷淋联动');
// 上/下钻头不同时进给(交替对钻,自动补偿):任一分段上/下不同时 >0
let overlap = true;
for (let i = 0; i <= 200; i++) {
  const ph = i / 200;
  const r = drillCycle(cfg.cycleDur * ph, cfg);
  if (r.lower > 0.5 && r.upper > 0.5) overlap = false;
}
ok(overlap, '上下钻头交替进给不重叠(下钻退后再上钻,对钻自动补偿)');
// 进给界内 + 松开段玻璃换位微动(钻孔期玻璃固定)
let feedIn = true;
let sheetMoved = false;
let sheetFixedDuringDrill = true;
for (let i = 0; i <= 200; i++) {
  const ph = i / 200;
  const r = drillCycle(cfg.cycleDur * ph, cfg);
  if (!(r.lower >= 0 && r.lower <= 1) || !(r.upper >= 0 && r.upper <= 1)) feedIn = false;
  if (r.sheetX !== 0) sheetMoved = true;
  if (ph >= 0.2 && ph <= 0.8 && r.sheetX !== 0) sheetFixedDuringDrill = false; // 钻孔期玻璃固定(定位夹紧)
}
ok(feedIn, '全程上下钻头进给界内 [0,1]');
ok(sheetMoved, '待钻玻璃换位微动:松开换位段(0.85~1)横向移位示下一孔位');
ok(sheetFixedDuringDrill, '钻孔期(0.2~0.8)玻璃固定不动(定位夹紧,无换位)');
// 灯色轮换(钻孔期绿 / 夹紧换位黄)
let lampSwitch = false;
for (let i = 0; i <= 200; i++) {
  const ph = i / 200;
  const r = drillCycle(cfg.cycleDur * ph, cfg);
  if (r.lampIdx === 1 && ph >= 0.15 && ph <= 0.85) lampSwitch = true; // 钻孔段应恒绿(0)
  if (r.lampIdx === 0 && ph >= 0.85) lampSwitch = true; // 换位段应转黄(1)
}
ok(lampSwitch, '灯色轮换:钻孔期绿(0)/夹紧换位黄(1)');
// 非法配置防御(零 NaN 回退默认)
const bad = drillCycle(NaN, null);
ok(Number.isFinite(bad.phase) && Number.isFinite(bad.clamp) && Number.isFinite(bad.lower) && Number.isFinite(bad.upper) && Number.isFinite(bad.coolant) && Number.isFinite(bad.sheetX), 'drillCycle(NaN, null) 零 NaN(回退默认值)');
const badCfg = drillCycle(1, { cycleDur: -3, feed: NaN });
ok(Number.isFinite(badCfg.phase) && badCfg.lower >= 0 && badCfg.lower <= 1 && badCfg.upper >= 0 && badCfg.upper <= 1, '非法配置(cycleDur<0/feed NaN)回退默认,进给界内');
const negT = drillCycle(-1, cfg);
ok(negT.phase >= 0 && negT.phase < 1, `负时间相位归一 [0,1)(实际 ${negT.phase})`);
// 确定性:同输入同输出
const a1 = drillCycle(2.345, cfg);
const a2 = drillCycle(2.345, cfg);
ok(a1.phase === a2.phase && a1.clamp === a2.clamp && a1.lower === a2.lower && a1.upper === a2.upper, '确定性:同 t 同输出(自动化可复现)');

console.log(`\n${pass} 项通过, ${fail} 项失败`);
if (fail > 0) process.exit(1);
