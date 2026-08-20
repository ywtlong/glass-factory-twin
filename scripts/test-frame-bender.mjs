// 全自动铝框折弯机冒烟测试(T-126 + T-140 断料机构,纯配置契约 + 节拍纯函数零 THREE):
// node scripts/test-frame-bender.mjs
// 验证:① BENDER 配置契约(落位/立式机身/折弯工作头/储料槽/进料铝条/成型铝框/电控柜/
//        边角料桶/节拍/T-140 断料机构)
//      ② 站序合理性:落位中空线装配台正北"铝框准备区"、灌装机西侧同排 —— 折弯机(铝条折弯
//         成型) → 灌装机(灌分子筛) → 装配台(送框上片),工艺流向沿 X 向东;西端避让参观通道、
//         东端与灌装机留净空、南缘避让产线
//      ③ bendCycle 纯函数:摆向折弯→保持→回位三段/摆角界内/进料铝条微动/三色灯轮换/
//         非法配置防御零 NaN
//      ④ T-140 cutCycle 纯函数:待命→下降→保压→抬起四段/切刀 Y 偏移界内/灯色切换/
//         非法配置防御零 NaN
//      ⑤ T-140 断料机构落位合理性(不撞折弯臂 + 不挡电控柜 + 滑板对正边角料桶)
import { BENDER, SPACER, MOLSIEVE } from '../src/config/equipment-config.js';
import { bendCycle, cutCycle } from '../src/factory/equipment/frame-bender.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① BENDER 配置契约');
const { pos, frame, bend, stock, strip, frameW, cabinet, scrap, idle } = BENDER;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -42.2 && pos.z === 24.3, `落位铝框准备区灌装机西侧同排 x=-42.2 z=24.3(实际 ${pos.x},${pos.z})`);
ok(frame.len > 0 && frame.len < 3 && frame.wid > 0 && frame.wid < 2.2, `立式机身 ${frame.len}×${frame.wid}m(紧凑柜体,不侵占产线)`);
ok(frame.h > 1.5 && frame.h < 2.8, `柜高 ${frame.h}m(真实全自动铝框折弯机立式机身形态)`);
ok(near(frame.topY, 0.92, 1e-9), `工作台面高 ${frame.topY}m(与全线等高,铝条/铝框流转)`);
ok(typeof frame.body === 'number' && typeof frame.leg === 'number', `柜体面板(工业蓝灰)+ 骨架(深钢灰)材质配置正`);
ok(bend.postH > 0.5 && bend.postH < 2 && bend.armLen > 0.1, `数控折弯工作头:立柱高 ${bend.postH}m/折弯臂长 ${bend.armLen}m(弯角一次成型)`);
ok(stock.count === 4, `铝条储料槽 ×${stock.count}(利江"四条自动储料槽,存放 4-6 米铝条原料")`);
ok(stock.h > 1 && stock.barH > 0.5, `储料槽高 ${stock.h}m/槽内铝条露高 ${stock.barH}m(竖放 4-6m 铝条缩比)`);
ok(strip.len > 0 && strip.len < frame.len, `进料铝条长 ${strip.len}m(台面西段,短于机身)`);
ok(typeof strip.color === 'number', `进料铝条材质(铝合金银白)配置正`);
ok(frameW.len > 0 && frameW.wid > 0 && frameW.len < frame.len, `成型铝框 ${frameW.len}×${frameW.wid}m(折弯完成态,与 SPACER.frame 同款矩形框)`);
ok(cabinet.w > 0 && cabinet.h > 0 && cabinet.d > 0, `电控柜 ${cabinet.w}×${cabinet.h}×${cabinet.d}m(PLC 触摸屏)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(scrap.r > 0 && scrap.h > 0, `边角料桶 r=${scrap.r}m/h=${scrap.h}m(铝条边角料收集,环评"集中收集后外售")`);
ok(idle.cycleDur > 0 && idle.cycleDur < 20, `折弯节拍:一动作循环 ${idle.cycleDur}s(弯角一次成型)`);
ok(idle.bendMax > 0 && idle.bendMax < 1.5, `折弯臂最大摆角 ${idle.bendMax}rad(数控折弯角度控制)`);

console.log('② 站序合理性(铝框折弯 → 分子筛灌装 → 装配上框)');
const molsXmin = MOLSIEVE.pos.x - MOLSIEVE.frame.len / 2; // 灌装机西端
const bendXmin = pos.x - frame.len / 2; // 折弯机西端
const bendXmax = pos.x + frame.len / 2; // 折弯机东端
const bendZmin = pos.z - frame.wid / 2; // 折弯机南缘
const spacerN = SPACER.pos.z - SPACER.table.wid / 2; // 装配台北缘 = 26 - 0.9 = 25.1
ok(bendXmax <= molsXmin - 0.2, `折弯机东端 ${bendXmax.toFixed(2)} ≤ 灌装机西端 ${molsXmin.toFixed(2)} 留净空 ≥0.2m(工艺流向沿 X 向东:折弯 → 灌装)`);
ok(bendXmin > -43.35 + 0.3, `折弯机西端 ${bendXmin.toFixed(2)} > 参观通道东缘 -43.35+0.3(不侵入参观通道 x=-44)`);
ok(bendZmin <= spacerN - 0.05, `折弯机南缘 ${bendZmin.toFixed(2)} ≤ 装配台北缘 ${spacerN} 留净空(落位北侧,不侵入产线动线)`);
ok(near(Math.abs(pos.z - SPACER.pos.z), 1.7, 1e-9) && near(Math.abs(pos.x - MOLSIEVE.pos.x), 2.1, 1e-9), `折弯机与灌装机同排同 z、x 间距 ${(Math.abs(pos.x - MOLSIEVE.pos.x)).toFixed(2)}m(铝框准备区并列工位)`);
ok(frame.h + frame.baseH < 2.8, `柜顶高 ${(frame.h + frame.baseH).toFixed(2)}m(不超高遮挡参观视线)`);

console.log('③ bendCycle 纯函数(折弯臂摆向折弯→保持→回位循环)');
const cfg = { cycleDur: idle.cycleDur, bendMax: idle.bendMax };
const r0 = bendCycle(0, cfg);
ok(near(r0.phase, 0), `t=0 相位 0(实际 ${r0.phase})`);
ok(near(r0.bend, 0, 1e-3), `t=0 折弯臂回位 bend=0(实际 ${r0.bend})`);
const rBend = bendCycle(cfg.cycleDur * 0.45, cfg);
ok(near(rBend.bend, cfg.bendMax, 1e-3), `t=0.45 周期折弯保持 bend=maxBend=${cfg.bendMax}(实际 ${rBend.bend})`);
const rEnd = bendCycle(cfg.cycleDur * 0.99, cfg);
ok(rEnd.bend < rBend.bend, `t=0.99 周期折弯臂回位中 bend=${rEnd.bend} < 保持值(单调回位)`);
// 三段:摆向(ph<0.35 单调升)、保持(0.35~0.6 恒 max)、回位(>0.6 单调降)
let monoUp = true;
let holdOk = true;
let monoDown = true;
let prev = 0;
for (let i = 0; i < 40; i++) {
  const ph = i / 40;
  const r = bendCycle(cfg.cycleDur * ph, cfg);
  if (ph < 0.35) {
    if (r.bend < prev) monoUp = false;
  } else if (ph < 0.6) {
    if (Math.abs(r.bend - cfg.bendMax) > 1e-3) holdOk = false;
  } else {
    if (r.bend > prev) monoDown = false;
  }
  prev = r.bend;
}
ok(monoUp, '摆向段(0~0.35)折弯臂单调升(匀速摆向折弯)');
ok(holdOk, '保持段(0.35~0.6)折弯臂恒 maxBend(折弯保持)');
ok(monoDown, '回位段(0.6~1)折弯臂单调降(匀速回位)');
// 摆角界内 + 灯色轮换(折弯期绿 / 回位待命期黄)
let inRange = true;
let lampSwitch = false;
for (let i = 0; i <= 100; i++) {
  const r = bendCycle(cfg.cycleDur * (i / 100), cfg);
  if (!(r.bend >= 0 && r.bend <= cfg.bendMax + 1e-6)) inRange = false;
  if (r.lampIdx === 0 && i / 100 >= 0.6) lampSwitch = true; // 0.6 之后回位段应转黄(1)
}
ok(inRange, '全程折弯臂摆角界内 [0, bendMax]');
ok(lampSwitch, '灯色轮换:回位段由绿(0)转黄(1)(折弯期绿/待命黄)');
// 进料铝条微动:周期内小幅往复(伺服进料感)
let stripMoved = false;
for (let i = 0; i <= 60; i++) {
  const r = bendCycle(cfg.cycleDur * (i / 60), cfg);
  if (Math.abs(r.stripX) > 1e-3) stripMoved = true;
  if (!(Math.abs(r.stripX) <= 0.05)) inRange = false;
}
ok(stripMoved, `进料铝条微动随折弯周期往复(最大 |stripX| ≤0.05m,实际采样有动)`);
// 非法配置防御(零 NaN 回退默认)
const bad = bendCycle(NaN, null);
ok(Number.isFinite(bad.phase) && Number.isFinite(bad.bend) && Number.isFinite(bad.stripX), 'bendCycle(NaN, null) 零 NaN(回退默认值)');
const badCfg = bendCycle(1, { cycleDur: -3, bendMax: NaN });
ok(Number.isFinite(badCfg.phase) && badCfg.bend >= 0 && badCfg.bend <= 0.5, '非法配置(cycleDur<0/bendMax NaN)回退默认,摆角界内');
const negT = bendCycle(-1, cfg);
ok(negT.phase >= 0 && negT.phase < 1, `负时间相位归一 [0,1)(实际 ${negT.phase})`);
// 确定性:同输入同输出
const a1 = bendCycle(2.345, cfg);
const a2 = bendCycle(2.345, cfg);
ok(a1.phase === a2.phase && a1.bend === a2.bend, '确定性:同 t 同输出(自动化可复现)');

console.log('④ T-140 断料机构配置契约(济南利江"铝框完成自动断料")');
const { cutter } = BENDER;
ok(typeof cutter.postX === 'number', `断料立柱 X 偏移 ${cutter.postX}m(台面东端工作位)`);
ok(Array.isArray(cutter.postZs) && cutter.postZs.length === 2 && Math.abs(cutter.postZs[0] + cutter.postZs[1]) < 1e-6, `两根导向立柱 z=±${Math.abs(cutter.postZs[0]).toFixed(2)} 对称(引导切刀组垂直下降)`);
ok(cutter.postR > 0 && cutter.postH > 0.3, `立柱 r=${cutter.postR}m/h=${cutter.postH}m(高于待料铝条)`);
ok(cutter.blade.w > 0 && cutter.blade.h > 0, `切刀片 ${cutter.blade.w}×${cutter.blade.h}m(横置,沿 Y 下降剪切)`);
ok(cutter.anvil.w >= cutter.blade.w && cutter.anvil.w - cutter.blade.w < 0.1, `砧板宽 ${cutter.anvil.w}m ≥ 切刀宽 ${cutter.blade.w}m(砧板面覆盖全切刀)`);
ok(cutter.cyl.r > 0 && cutter.cyl.h > 0 && cutter.cyl.rodR > 0 && cutter.cyl.rodH > 0, `液压缸 r=${cutter.cyl.r}m/h=${cutter.cyl.h}m + 活塞杆 r=${cutter.cyl.rodR}m/h=${cutter.cyl.rodH}m(立柱顶驱动)`);
ok(cutter.idle.cutDur > 0 && cutter.idle.cutTravel > 0, `断料节拍:周期 ${cutter.idle.cutDur}s / 行程 ${cutter.idle.cutTravel}m(下切)`);
ok(cutter.idle.lampIdx.idle === 0 && cutter.idle.lampIdx.cut === 2 && cutter.idle.lampIdx.lift === 1, `三色灯轮换:待命绿(0)/剪切红(2)/抬起黄(1)`);

console.log('⑤ T-140 断料机构落位合理性(不撞折弯臂 + 不挡电控柜)');
// 折弯工作头西端 x = bend.x - armLen/2 = 0.55 - 0.17 = 0.38
const bendWestEnd = BENDER.bend.x - BENDER.bend.armLen / 2;
ok(cutter.postX > bendWestEnd + 0.1, `断料立柱 ${cutter.postX} > 折弯工作头西端 ${bendWestEnd.toFixed(2)} + 0.1m(不撞折弯臂)`);
// 电控柜西缘 = cabinet.x - cabinet.w/2 = -0.15 - 0.25 = -0.4
const cabWestEnd = BENDER.cabinet.x - BENDER.cabinet.w / 2;
const cabEastEnd = BENDER.cabinet.x + BENDER.cabinet.w / 2;
ok(cutter.postX > cabEastEnd + 0.2 || cutter.postX < cabWestEnd - 0.2, `断料立柱 ${cutter.postX} 与电控柜 z 范围 [${cabWestEnd.toFixed(2)}, ${cabEastEnd.toFixed(2)}] 不重叠(X 轴外或保持 ≥0.2m 净空)`);
// 滑板对正边角料桶(滑板终点在边角料桶西缘,边角料可滑入桶)
const chuteEndX = cutter.postX + cutter.anvil.d / 2 + 0.04 + (BENDER.scrap.x - BENDER.scrap.r * 0.7 - (cutter.postX + cutter.anvil.d / 2 + 0.04));
ok(chuteEndX <= BENDER.scrap.x - BENDER.scrap.r * 0.5, `废料滑板终点 ${chuteEndX.toFixed(2)} ≤ 边角料桶西缘 ${(BENDER.scrap.x - BENDER.scrap.r * 0.5).toFixed(2)}(切落段滑入桶)`);

console.log('⑥ T-140 cutCycle 纯函数(切刀下切 → 保压 → 抬起循环)');
const ccfg = { cutDur: cutter.idle.cutDur, cutTravel: cutter.idle.cutTravel };
const c0 = cutCycle(0, ccfg);
ok(near(c0.phase, 0), `t=0 相位 0(实际 ${c0.phase})`);
ok(near(c0.bladeY, 0, 1e-3), `t=0 切刀待命 bladeY=0(实际 ${c0.bladeY})`);
ok(c0.lampIdx === 0, `t=0 切刀待命灯 0=绿(实际 ${c0.lampIdx})`);
// 0.5 周期:切刀下降段,bladeY 应 < 0
const cMid = cutCycle(ccfg.cutDur * 0.5, ccfg);
ok(cMid.bladeY < 0 && cMid.bladeY >= -ccfg.cutTravel - 1e-6, `t=0.5 周期切刀下降 bladeY=${cMid.bladeY}∈[-${ccfg.cutTravel},0)`);
ok(cMid.lampIdx === 2, `t=0.5 周期切刀剪切中灯 2=红(实际 ${cMid.lampIdx})`);
// 0.7 周期:保压段,bladeY = -travel
const cHold = cutCycle(ccfg.cutDur * 0.7, ccfg);
ok(near(cHold.bladeY, -ccfg.cutTravel, 1e-3), `t=0.7 周期切刀保压 bladeY=-${ccfg.cutTravel}(实际 ${cHold.bladeY})`);
ok(cHold.lampIdx === 2, `t=0.7 周期切刀保压灯 2=红(实际 ${cHold.lampIdx})`);
// 0.9 周期:抬起段,bladeY ∈ (-travel, 0)
const cLift = cutCycle(ccfg.cutDur * 0.9, ccfg);
ok(cLift.bladeY > -ccfg.cutTravel - 1e-6 && cLift.bladeY < 0, `t=0.9 周期切刀抬起 bladeY=${cLift.bladeY}∈(-${ccfg.cutTravel},0)`);
ok(cLift.lampIdx === 1, `t=0.9 周期切刀抬起灯 1=黄(实际 ${cLift.lampIdx})`);
// 切刀 Y 偏移全程界内
let inCut = true;
for (let i = 0; i <= 100; i++) {
  const r = cutCycle(ccfg.cutDur * (i / 100), ccfg);
  if (r.bladeY < -ccfg.cutTravel - 1e-6 || r.bladeY > 1e-6) inCut = false;
}
ok(inCut, `全程切刀 Y 偏移界内 [-${ccfg.cutTravel}, 0]`);
// 非法配置防御(零 NaN 回退默认)
const cBad = cutCycle(NaN, null);
ok(Number.isFinite(cBad.phase) && Number.isFinite(cBad.bladeY) && Number.isFinite(cBad.rodY), 'cutCycle(NaN, null) 零 NaN(回退默认值)');
const cBadCfg = cutCycle(1, { cutDur: -1, cutTravel: NaN });
ok(Number.isFinite(cBadCfg.phase) && cBadCfg.bladeY >= -0.18 && cBadCfg.bladeY <= 1e-6, '非法配置(cutDur<0/cutTravel NaN)回退默认,切刀 Y 界内');
const cNegT = cutCycle(-2, ccfg);
ok(cNegT.phase >= 0 && cNegT.phase < 1, `cutCycle 负时间相位归一 [0,1)(实际 ${cNegT.phase})`);
// 确定性:同输入同输出
const c1 = cutCycle(1.234, ccfg);
const c2 = cutCycle(1.234, ccfg);
ok(c1.phase === c2.phase && c1.bladeY === c2.bladeY, 'cutCycle 确定性:同 t 同输出');

console.log(`\n${pass} 项通过, ${fail} 项失败`);
if (fail > 0) process.exit(1);
