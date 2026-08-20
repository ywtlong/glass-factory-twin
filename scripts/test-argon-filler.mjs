// 中空线氩气充气机冒烟测试(T-130,纯配置契约 + 纯函数零 THREE):node scripts/test-argon-filler.mjs
// 验证:① ARGONFILL 配置契约(落位/柜机尺寸/数显/三色灯/软管/气瓶/万向轮底座/节拍)
//      ② 落位合理性:充气机位于合片压合机(IGPRESS)东端线边北侧 —— 板压出口
//         "充气工位"(西缘距 IGPRESS 东端留操作间隙/南缘距中空线北缘净空/北带
//         与铝框准备区 x 范围不重叠/不占 AGV 车道)
//      ③ argonCycle 节拍:浓度 0→target 爬升/充满段保持 target/充气段占比/
//         充满段占比/零 NaN/非法配置防御
//      ④ LINES 站序一致性(GB/T 25000.51 信息呈现一致性):切割线含"钻孔"、
//         中空线含"丁基胶涂布"+"氩气充气",与 3D 场景实际工序链对齐
import { ARGONFILL } from '../src/config/equipment-config.js';
import { argonCycle } from '../src/factory/equipment/argon-filler.js';
import { LINES } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① ARGONFILL 配置契约');
const { pos, cabinet, hoses, cylinders, base, idle } = ARGONFILL;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -30.8 && pos.z === 24.5, `落位合片压合机东端线边北侧 x=-30.8 z=24.5(实际 ${pos.x},${pos.z})`);
ok(cabinet.w === 1.1 && cabinet.d === 0.5 && Math.abs(cabinet.h - 1.26) < 1e-6, `立式充气柜 ${cabinet.w}×${cabinet.d}×${cabinet.h}m(沈飞 ZCQYK-Z 1100×500×1260 同款量级)`);
ok(cabinet.screenW > 0 && cabinet.screenH > 0, `数显浓度屏 ${cabinet.screenW}×${cabinet.screenH}m(氩气含量 % 实时显示)`);
ok(cabinet.lampR > 0 && cabinet.btnR > 0, `状态灯半径 ${cabinet.lampR}m + 操作按钮(充气橙/充满绿/报警红 + 设定/启动/停止)`);
ok(hoses.n >= 2 && hoses.r > 0 && hoses.len > 0, `多路充气软管 ×${hoses.n}(六通道机型演示 ${hoses.n} 路,自柜体南侧引向中空线)`);
ok(cylinders.n === 2 && cylinders.r > 0 && cylinders.h > 0, `氩气气瓶组 ×${cylinders.n}(40L 钢瓶量级 r=${cylinders.r} h=${cylinders.h})`);
ok(base.w > 0 && base.d > 0 && base.wheelR > 0, `万向轮底座 ${base.w}×${base.d}m(ZCJ02"四只万向轮,移动灵活")`);
ok(idle.cycleDur > 0 && idle.target === 0.92 && idle.fillF > 0 && idle.fillF < 1, `充气节拍:周期 ${idle.cycleDur}s / 设定浓度 ${idle.target}(92%,沈飞可设定 90%+)`);
ok(idle.doneF > 0 && idle.fillF + idle.doneF < 1, `充满保持段 ${idle.doneF}(浓度达标自动停止 + 绿灯提示)`);

console.log('② 落位合理性(合片板压出口线边充气工位)');
// 中空线西段 z=26 行北缘 ≈25.0(IGPRESS frame.wid 2.0 / IGFLIP 2.0 / GLUE 1.8)
const lineNorth = 26 - 2.0 / 2; // 中空线设备北缘(取最宽 2.0)
const afSouth = pos.z + cabinet.d / 2; // 充气机南缘
ok(afSouth <= lineNorth - 0.2, `南缘 ${afSouth} ≤ 中空线北缘 ${lineNorth} - 0.2m(净空 ${(lineNorth - afSouth).toFixed(2)}m 不穿模)`);
// Z 轴错层:充气机 z 范围(24.25..24.75)与中空线 z 范围(25..27)完全不相交
ok(pos.z + cabinet.d / 2 <= lineNorth, `Z 轴错层:充气机南缘 ${afSouth} ≤ 中空线北缘 ${lineNorth}(不侵入产线 Z 带)`);
// X 轴定位于"合片板压出口"接缝(IGPRESS 东端 -30.9 / 翻转台西端 -30.6)
ok(pos.x >= -31.0 && pos.x <= -30.5, `X 轴对位板压出口接缝 x=${pos.x}(-31.0..-30.5,IGPRESS 东端 -30.9 ↔ 翻转台西端 -30.6)`);
// 西缘距合片压合机东端留操作间隙
const afWest = pos.x - cabinet.w / 2;
ok(-30.9 - afWest >= 0.4, `西缘 ${afWest} 距 IGPRESS 东端 -30.9 留 ${(-30.9 - afWest).toFixed(2)}m 操作间隙(≥0.4m 不压板压出口)`);
// 北带 z=24.5 与铝框准备区(z=24.3,x=-43..-39)X 范围不重叠
ok(pos.x > -39, `北带 x=${pos.x} 不在铝框准备区 x∈[-43,-39] 内(与其 z 同带但 x 错开)`);
// 不占 AGV 车道(北主干道 z=-25 / 南主干道 z=33 / 中央纵道 x=0)
ok(Math.abs(pos.z - (-25)) > 3, `距北主干道 z=-25 净空 ${(Math.abs(pos.z + 25)).toFixed(1)}m(不占 AGV 车道)`);
ok(Math.abs(pos.x) > 2, `距中央纵道 x=0 远(${pos.x}),不占 AGV 纵向通道`);

console.log('③ argonCycle 充气节拍纯函数');
const samples = [];
let maxPct = 0;
let fillSamples = 0;
let doneSamples = 0;
let nanFree = true;
for (let i = 0; i < 600; i += 1) {
  const s = argonCycle(i * 0.01, idle);
  samples.push(s);
  maxPct = Math.max(maxPct, s.pct);
  fillSamples += s.filling;
  doneSamples += s.done;
  if (!Number.isFinite(s.pct) || !Number.isFinite(s.phase)) nanFree = false;
}
ok(nanFree, '600 样本零 NaN(浓度/相位全数值有限)');
ok(maxPct === idle.target, `浓度峰值 ${maxPct} = 设定 ${idle.target}(92%)`);
ok(fillSamples / 600 >= 0.68 && fillSamples / 600 <= 0.72, `充气段占比 ${(fillSamples / 600).toFixed(3)}(≈fillF ${idle.fillF})`);
ok(doneSamples / 600 >= 0.13 && doneSamples / 600 <= 0.17, `充满段占比 ${(doneSamples / 600).toFixed(3)}(≈doneF ${idle.doneF})`);
const doneSample = samples.find((s) => s.done === 1);
ok(doneSample && doneSample.pct === idle.target, `充满段保持浓度 ${doneSample && doneSample.pct}(自动停止语义)`);
// 充气期浓度单调不减(0→target 爬升,不回退)
let monotonic = true;
let prev = -1;
for (const s of samples) {
  if (s.filling === 1) {
    if (s.pct < prev - 1e-9) { monotonic = false; break; }
    prev = s.pct;
  }
}
ok(monotonic, '充气期浓度单调爬升(慢启动→快速→渐稳)');
// 非法配置防御(零 NaN 回退默认)
const bad = argonCycle(NaN, {});
ok(!Number.isNaN(bad.pct) && !Number.isNaN(bad.phase), `非法 t(NaN)→ 回退零 NaN(${JSON.stringify(bad)})`);
const badCfg = argonCycle(1.5, { cycleDur: 0, target: -1, fillF: 5, doneF: -2 });
ok(Number.isFinite(badCfg.pct) && badCfg.pct >= 0 && badCfg.pct <= 0.92, `非法配置(cycleDur 0/target -1/fillF 5)→ 回退默认零 NaN(pct=${badCfg.pct})`);
const cyc = argonCycle(1.5, { cycleDur: 4, target: 0.9, fillF: 0.5, doneF: 0.2 });
ok(Math.abs(cyc.phase - 0.375) < 1e-9 && cyc.filling === 1 && cyc.pct > 0.5 && cyc.pct < 0.9, `充气段中段相位 ${cyc.phase} 浓度爬升中(${cyc.pct})`);

console.log('④ LINES 站序一致性(GB/T 25000.51 信息呈现一致性:看板站序 ↔ 3D 场景工序链)');
const cuttingLine = LINES.find((l) => l.id === 'cutting');
const insulLine = LINES.find((l) => l.id === 'insulating');
ok(cuttingLine && cuttingLine.stations.includes('钻孔'), `切割线站序含"钻孔"(${cuttingLine && cuttingLine.stations.join('→')})(T-127 打孔区工位)`);
ok(insulLine && insulLine.stations.includes('丁基胶涂布'), '中空线站序含"丁基胶涂布"(T-103 第一道密封)');
ok(insulLine && insulLine.stations.includes('氩气充气'), '中空线站序含"氩气充气"(T-130 板压出口充气工位)');
const insulIdx = insulLine && insulLine.stations;
if (insulIdx) {
  ok(insulIdx.indexOf('合片压合') < insulIdx.indexOf('氩气充气') && insulIdx.indexOf('氩气充气') < insulIdx.indexOf('翻转'), '站序 = 合片压合 → 氩气充气 → 翻转(板压出口充气后转平打胶,天宝"充气结束后进入打胶生产线")');
  ok(insulIdx.indexOf('铝框装配') < insulIdx.indexOf('丁基胶涂布') && insulIdx.indexOf('丁基胶涂布') < insulIdx.indexOf('合片压合'), '站序 = 铝框装配 → 丁基胶涂布 → 合片压合(第一道密封在合片前)');
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
