// 过渡输送机冒烟测试(T-121,纯配置契约 + 站序合理性零 THREE):node scripts/test-transition-conveyor.mjs
// 验证:① TRANSFER 配置契约(落位/机身/输送辊道/护栏/过渡玻璃/变频电控箱/节拍)
//      ② 站序合理性:落位合片室东墙与辊压机西端之间,两侧留转运间距不侵入相邻设备
//         辊道覆盖台面主要区段 —— 夹胶线站序 = 清洗干燥→合片室→**过渡输送**→真空辊压→高压釜
//      ③ 输送节拍参数自洽(玻璃振幅 ≤ 辊道覆盖区段、辊道数/间距与台面匹配)
import { TRANSFER, CLEANROOM, VACPRESS } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① TRANSFER 配置契约');
const { pos, frame, conveyor, glass, cabinet, idle } = TRANSFER;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === 24.5 && pos.z === 26, `落位合片室与辊压机之间 x=24.5 z=26(实际 ${pos.x},${pos.z})`);
ok(frame.len > 3 && frame.len < 7 && frame.wid > 1.5 && frame.wid < 2.5, `卧式机身 ${frame.len}×${frame.wid}m(紧凑输送台,不侵占相邻设备)`);
ok(near(frame.topY, 0.92, 1e-9), `台面高 ${frame.topY}m(与全线等高,玻璃平放流转)`);
ok(typeof frame.body === 'number' && typeof frame.leg === 'number', `机身侧板(工业蓝灰)+ 支腿(深钢灰)材质配置正`);
ok(conveyor.rollerCount > 0 && conveyor.rollerCount <= 12, `输送辊道 ×${conveyor.rollerCount}(承接合片完成夹层单元)`);
ok(conveyor.rollerR > 0 && conveyor.rollerR < 0.15 && conveyor.rollerLen > 0 && conveyor.rollerLen < frame.wid, `橡胶辊半径 ${conveyor.rollerR}m/辊长 ${conveyor.rollerLen}m(轴沿 Z,顶面 = topY)`);
ok(typeof conveyor.rail === 'number' && conveyor.railH > 0 && conveyor.railH < 0.3, `两侧护栏(安全警示黄 0x${conveyor.rail.toString(16)})高 ${conveyor.railH}m(防玻璃滑落,不遮视线)`);
ok(glass.len > 0 && glass.wid > 0 && glass.len < frame.len && glass.wid < frame.wid, `台上过渡夹层单元 ${glass.len}×${glass.wid}m(与合片室/辊压机同款,在台面内)`);
ok(typeof glass.color === 'number' && typeof glass.pvbColor === 'number' && glass.pvbOpacity > 0 && glass.pvbOpacity < 1, `玻璃/PVB 材质配置正(半透明夹层单元)`);
ok(cabinet.w > 0 && cabinet.h > 0 && cabinet.d > 0, `变频电控箱 ${cabinet.w}×${cabinet.h}×${cabinet.d}m(机架南侧操作位)`);
ok(typeof cabinet.screen === 'number' && typeof cabinet.speed === 'number', `触控屏 + 变频调速数显配置正(GD2500"传送速度为变频调速数字显示")`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(idle.rollerSpeed > 0 && idle.glassAmp > 0 && idle.glassAmp < frame.len / 2, `输送节拍:辊道转速 ${idle.rollerSpeed}rad/s/玻璃往复幅度 ${idle.glassAmp}m(演示级输送微动)`);
ok(idle.glassSpeed > 0 && idle.glassSpeed < 1, `玻璃往复频率 ${idle.glassSpeed}(平缓输送节奏)`);

console.log('② 站序合理性(合片室 → 过渡输送机 → 真空辊压机)');
const roomEast = CLEANROOM.pos.x + CLEANROOM.room.len / 2; // 合片室东墙 = 18 + 3.5 = 21.5
const pressWest = VACPRESS.pos.x - VACPRESS.frame.len / 2; // 辊压机西端 = 33 - 3 = 30
const tWest = pos.x - frame.len / 2; // 过渡输送机西端
const tEast = pos.x + frame.len / 2; // 过渡输送机东端
ok(near(roomEast, 21.5, 1e-6) && near(pressWest, 30, 1e-6), `合片室东墙 ${roomEast}m / 辊压机西端 ${pressWest}m(8.5m 空档,原为输送断头)`);
ok(tWest > roomEast + 0.3, `过渡输送机西端 ${tWest.toFixed(2)}m > 合片室东墙 ${roomEast}m + 0.3m(留转运间距,不侵入合片室)`);
ok(pressWest - tEast > 0.8, `辊压机西端 ${pressWest}m - 过渡输送机东端 ${tEast.toFixed(2)}m = ${(pressWest - tEast).toFixed(2)}m ≥ 0.8m(留转运间距,不侵入辊压机)`);
ok(tEast < pressWest, `过渡输送机整体在合片室与辊压机之间(${tWest.toFixed(2)}m ~ ${tEast.toFixed(2)}m)`);
ok(Math.abs(pos.z - CLEANROOM.pos.z) < 1e-6 && Math.abs(pos.z - VACPRESS.pos.z) < 1e-6, `z=26 与合片室/辊压机同轴线(夹胶线工艺流向沿 X 向东)`);

console.log('③ 输送节拍参数自洽');
// 辊道覆盖台面:首辊 x 与末辊 x 落在台面半长内,玻璃振幅不越辊道覆盖区段
const rollerFirst = conveyor.rollerStart;
const rollerLast = conveyor.rollerStart + (conveyor.rollerCount - 1) * conveyor.rollerGap;
ok(rollerFirst > -frame.len / 2 && rollerLast < frame.len / 2, `辊道覆盖 [${rollerFirst.toFixed(2)},${rollerLast.toFixed(2)}] 在台面 ±${frame.len / 2} 内(首末辊内缩)`);
ok(Math.abs(rollerLast - rollerFirst) >= glass.len, `辊道覆盖长度 ${(rollerLast - rollerFirst).toFixed(2)}m ≥ 玻璃长 ${glass.len}m(玻璃全程有辊承托)`);
ok(idle.glassAmp + glass.len / 2 <= (rollerLast + rollerFirst) / 2 + (rollerLast - rollerFirst) / 2 + 1e-9, `玻璃往复端点 |x| ≤ ${(idle.glassAmp).toFixed(2)}m 不越辊道覆盖区段(不悬空)`);
ok(idle.rollerSpeed * 0.05 < Math.PI * 2, `辊道转速 ${idle.rollerSpeed}rad/s(0.05s 采样转角 < 360° 防视觉闪跳)`);
ok(Number.isFinite(Math.sin(idle.glassSpeed * Math.PI * 2) * idle.glassAmp), `玻璃位移计算数值有限(确定性零 NaN)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
