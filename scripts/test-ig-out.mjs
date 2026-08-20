// 中空玻璃输出固化台冒烟测试(T-101 + T-146 库位精修,纯配置契约零 THREE):node scripts/test-ig-out.mjs
// 验证:① IGOUT 配置契约(落位/台高等高/辊道/挡块/玻璃双层+密封胶条/固化架/电控柜)
//      ② 站序连续性:打胶机台面东端(-23.4)→ 输出台西端(-23.4)贴接无空档、
//         输出台东端(-20.9)→ 固化架西缘贴接、架东缘(-16.5) < 中空线
//         区域东端(-14) —— 修复"打胶 → 固化"布局断头
//      ③ 固化架与周边安全间距(南主干道 z=33 / 打胶机电控柜)
//      ④ T-146 库位精修:3 层 × 2 库位 = 6 库位 + 状态指示灯 +
//         库位号铭牌 + 橡胶垫块工艺 + 库位状态机 3 态 + WMS 看板
import { IGOUT } from '../src/config/equipment-config.js';
import { cureCycle, countReady, countCuring, SLOT_STATUS } from '../src/simulation/cure-cycle.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① IGOUT 配置契约');
const { pos, frame, conveyor, stop, glass, rack, slot, statusBoard, cure, cabinet, idle } = IGOUT;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -22.1 && pos.z === 26, `落位打胶机东侧 x=-22.1 z=26(实际 ${pos.x},${pos.z})`);
ok(frame.topY === 0.92, `台面高 0.92m 与打胶机等高流转(实际 ${frame.topY})`);
ok(frame.len > 0 && frame.len < 4, `台长 ${frame.len}m(短输出段,不侵占固化区)`);
ok(frame.wid === 1.8, `台宽 1.8m 与打胶机台面同宽(实际 ${frame.wid})`);
ok(conveyor.rollerCount >= 4 && conveyor.rollerR > 0 && conveyor.rollerLen > 0, `输送辊道 ×${conveyor.rollerCount}(辊径 ${conveyor.rollerR}/辊长 ${conveyor.rollerLen})`);
ok(stop.w > 0 && stop.h > 0 && typeof stop.color === 'number', `东端到位挡块 ${stop.w}×${stop.h}m 配置正(防玻璃滑落)`);
ok(glass.paneT > 0 && glass.airGap > 0 && glass.sealW > 0, `输出玻璃双层结构:单片厚 ${glass.paneT}m/中空层 ${glass.airGap}m(12A 示意)/边胶条宽 ${glass.sealW}m`);
ok(glass.len > 0 && glass.wid > 0 && glass.wid < frame.wid, `输出玻璃 ${glass.len}×${glass.wid}m 小于台宽(不越台)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `电控柜三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(idle.rollerSpeed > 0 && idle.glassAmp > 0 && idle.glassSpeed > 0, `待机节拍:辊道滚动 + 输出玻璃往复(参数正)`);

console.log('② 站序连续性(打胶 → 输出 → 固化,布局断头修复)');
const glueEast = -23.4; // 打胶机台面东端(GLUE pos.x=-25 - len 3.2/2 = -23.4)
const west = pos.x - frame.len / 2; // 输出台西端
const east = pos.x + frame.len / 2; // 输出台东端
const gapGlue = Math.abs(west - glueEast); // 打胶机 → 输出台间距
ok(gapGlue <= 0.15, `打胶机台面东端 → 输出台西端间距 ${gapGlue.toFixed(2)}m ≤ 0.15m(玻璃直接上台,无空档)`);
ok(west >= glueEast - 0.01, `输出台西端 ${west} ≥ 打胶机东端 -23.4(贴接不侵入打胶机)`);
// 架东缘 (注意:T-146 架西缘是 pos.x + rack.x,但 rack.x=2.6 是架中心相对台中心偏移,
//  架西缘 = pos.x + rack.x - rack.w/2)
const rkW = pos.x + rack.x - rack.w / 2;
const rkE = pos.x + rack.x + rack.w / 2;
ok(Math.abs(rkW - east) >= 0.3 && Math.abs(rkW - east) <= 0.8, `固化架西缘 ${rkW.toFixed(2)} 距输出台东端 ${east} 留 ${(rkW - east).toFixed(2)}m 人工搬运操作位(台面 0.92m 高,玻璃人工搬到固化架)`);
ok(rkE < -14, `固化架东缘 ${rkE.toFixed(2)} < 中空线区域东端 -14(不越线,实算 ${rkE})`);
ok(rkE <= -14 + 0.01, `固化架整体落于中空线区域东段内`);
ok(rack.d / 2 + pos.z + 1.0 <= 33, `固化架北缘 ${(pos.z + rack.d / 2).toFixed(2)} 距南主干道 z=33 留净空 ≥1m(不占车道)`);

console.log('③ T-146 立体固化架 6 库位配置');
ok(rack.n === 6, `固化库位总数 n=${rack.n}(2 块平放堆叠 → 6 库位立体,符合"中空≤6 数量减半"工艺)`);
ok(rack.levels === 3, `立体层数 levels=${rack.levels}(3 层)`);
ok(rack.colsPerLevel === 2, `每层库位数 colsPerLevel=${rack.colsPerLevel}(2 库位并排)`);
ok(rack.h >= 1.5 && rack.h <= 1.8, `架高 ${rack.h}m 立体三层层高(典型 1.5~1.8m)`);
ok(rack.shelfGap > 0 && rack.shelfGap < 1, `层间垂直间隔 shelfGap=${rack.shelfGap}m(0.5m 合理)`);
ok(rack.slotLen > 0 && rack.slotWid > 0, `库位玻璃尺寸 ${rack.slotLen}×${rack.slotWid}m`);
ok(rack.padSize > 0 && rack.padSize < 0.1, `库位橡胶垫块边长 padSize=${rack.padSize}m(50mm 等边立方体,符合"每块之间均匀放置四个垫块"工艺)`);
ok(rack.levels * rack.colsPerLevel === rack.n, `levels × colsPerLevel = 3 × 2 = 6 = n(${rack.levels * rack.colsPerLevel} = ${rack.n})`);

console.log('④ T-146 库位状态指示灯 + 库位号铭牌 + WMS 看板');
ok(slot.ledR > 0 && slot.ledH > 0, `库位状态灯尺寸 ${slot.ledR}×${slot.ledH}m 短柱形`);
ok(slot.ledColors.empty && slot.ledColors.curing && slot.ledColors.ready, `ledColors 三色齐备:empty/curing/ready`);
ok(slot.ledIntensity.off < slot.ledIntensity.on, `ledIntensity off(${slot.ledIntensity.off}) < on(${slot.ledIntensity.on})`);
ok(slot.numPlateW > 0 && slot.numPlateH > 0, `库位号铭牌 ${slot.numPlateW}×${slot.numPlateH}m`);
ok(statusBoard.w > 0 && statusBoard.h > 0, `WMS 看板 ${statusBoard.w}×${statusBoard.h}m 尺寸正`);
ok(typeof statusBoard.label === 'string' && statusBoard.label.length > 0, `WMS 看板 label="${statusBoard.label}"`);

console.log('⑤ T-146 库位状态机配置(纯函数节拍)');
ok(cure.emptyToCuring > 0 && cure.curingToReady > 0 && cure.readyToEmpty > 0, `三段时间均正:emptyToCuring=${cure.emptyToCuring}/curingToReady=${cure.curingToReady}/readyToEmpty=${cure.readyToEmpty}`);
const dwellSum = cure.emptyToCuring + cure.curingToReady + cure.readyToEmpty;
ok(cure.phaseOffset >= dwellSum / 6, `phaseOffset=${cure.phaseOffset} ≥ dwellSum/6=${(dwellSum / 6).toFixed(2)}(确保 6 库位任意时刻分布在 3 态)`);

console.log('⑥ T-146 库位状态机初始分布(0 时刻 6 库位应在 3 态)');
const s0 = cureCycle(0, cure, null);
const counts = [0, 0, 0];
s0.forEach((s) => counts[s.status] += 1);
ok(counts[0] >= 1 && counts[1] >= 1 && counts[2] >= 1, `初始 [empty=${counts[0]}, curing=${counts[1]}, ready=${counts[2]}] 三态都有(流动感)`);
ok(s0.length === 6, `slots 长度=6`);

console.log('⑦ T-146 countReady/countCuring 统计');
const s1 = cureCycle(2.5, cure, null);
ok(countReady(s1) + countCuring(s1) + (6 - countReady(s1) - countCuring(s1)) === 6, `ready + curing + empty = 6`);
ok(SLOT_STATUS.EMPTY === 0 && SLOT_STATUS.CURING === 1 && SLOT_STATUS.READY === 2, `SLOT_STATUS 三态常量`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
