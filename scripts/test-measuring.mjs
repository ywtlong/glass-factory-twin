// 自动测量台冒烟测试(T-123,纯配置契约 + 站序合理性 + 测量节拍纯函数,零 THREE):node scripts/test-measuring.mjs
// 验证:① MEASURING 配置契约(落位/机身/输送辊道/靠边导向轮/测量门架/到位阻挡/控制台/待测玻璃/节拍)
//      ② 站序合理性:落位磨边机机身西端以西、参观通道东侧,台/废料箱/磨边机互不侵入
//         辊道覆盖台面主要区段 —— 磨边线站序 = 自动测量→磨边→清洗→自动下片台
//      ③ measureCycle 纯函数(四段相位/测量头扫描界内/厚度下探界内/灯色/非法防御零 NaN)
import { MEASURING, EDGING } from '../src/config/equipment-config.js';
import { measureCycle } from '../src/factory/equipment/measuring-table.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① MEASURING 配置契约');
const { pos, frame, conveyor, align, gantry, head, stopper, cabinet, sheet, idle } = MEASURING;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -41.5 && pos.z === 4, `落位磨边线西端 x=-41.5 z=4(实际 ${pos.x},${pos.z})`);
ok(frame.len > 1.5 && frame.len < 3 && frame.wid > 1.5 && frame.wid < 2.5, `测量台 ${frame.len}×${frame.wid}m(紧凑卧式检测台)`);
ok(near(frame.topY, 0.92, 1e-9), `台面高 ${frame.topY}m(与全线等高,玻璃平放流转)`);
ok(typeof frame.body === 'number' && typeof frame.leg === 'number', `机身侧板(工业蓝灰)+ 支腿(深钢灰)材质配置正`);
ok(conveyor.rollerCount > 0 && conveyor.rollerCount <= 8, `短输送辊道 ×${conveyor.rollerCount}(承接切割来料送测量位)`);
ok(conveyor.rollerR > 0 && conveyor.rollerR < 0.12 && conveyor.rollerLen > 0 && conveyor.rollerLen < frame.wid, `橡胶辊半径 ${conveyor.rollerR}m/辊长 ${conveyor.rollerLen}m(轴沿 Z,顶面 = topY)`);
ok(align.count > 0 && align.count <= 8 && align.gap > 0, `靠边找正导向轮 ×${align.count}(玻璃靠边找正 = 测量基准,CN109341619A)`);
ok(align.z > sheet.wid / 2 && align.z < frame.wid / 2, `导向轮 z=${align.z}(玻璃北边 ${sheet.wid / 2}m 外侧贴边,台面内)`);
ok(gantry.colH > 1 && gantry.beamLen > frame.wid * 0.7, `测量门架:立柱高 ${gantry.colH}m/顶梁长 ${gantry.beamLen}m(跨台)`);
ok(head.scanAmp > 0 && head.scanAmp < gantry.beamLen / 2, `测量头扫描幅度 ${head.scanAmp}m(顶梁 Z 行程内)`);
ok(head.thick.travel > 0 && head.thick.travel < gantry.colH * 0.3, `厚度测头下探行程 ${head.thick.travel}m(顶梁下探)`);
ok(stopper.w > 0 && stopper.d > 0 && stopper.x > 0 && stopper.x < frame.len / 2, `到位阻挡装置(东端挡块 ${stopper.w}×${stopper.d}m @x=${stopper.x},玻璃测量时定位靠齐)`);
ok(typeof stopper.color === 'number' && typeof stopper.body === 'number', `挡块体(蓝灰)+ 顶沿警示黄配置正`);
ok(cabinet.w > 0 && cabinet.h > 0 && cabinet.d > 0, `测量控制台 ${cabinet.w}×${cabinet.h}×${cabinet.d}m(机架北侧操作位)`);
ok(typeof cabinet.screen === 'number' && typeof cabinet.read === 'number', `触控屏 + 测量读数条配置正(CN109341619A"结果在控制台实时显示")`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(sheet.len > 0 && sheet.wid > 0 && sheet.len < frame.len && sheet.wid < frame.wid, `台上待测玻璃 ${sheet.len}×${sheet.wid}m(台面内,尺寸标注角标线)`);
ok(typeof sheet.color === 'number' && typeof sheet.mark === 'number', `玻璃(浅蓝透)+ 尺寸标注线(浅灰)材质配置正`);
ok(idle.cycleDur > 2 && idle.cycleDur < 8, `测量节拍周期 ${idle.cycleDur}s(靠边找正→Y 向扫描→厚度下探→出料)`);
ok(idle.locateF + idle.scanF + idle.thickF <= 1, `节拍段占比 locate ${idle.locateF}+scan ${idle.scanF}+thick ${idle.thickF} ≤ 1(四段循环)`);
ok(idle.glassAmp > 0 && idle.glassAmp < frame.len / 2 && idle.glassSpeed > 0 && idle.glassSpeed < 1, `玻璃定位微动幅度 ${idle.glassAmp}m/频率 ${idle.glassSpeed}(平缓)`);

console.log('② 站序合理性(参观通道 → 自动测量台 → 磨边废料箱 → 四边磨边机)');
const machineWest = EDGING.pos.x - EDGING.frame.len / 2; // 磨边机机身西端 = -36 - 3.6 = -39.6
const tWest = pos.x - frame.len / 2; // 测量台西端
const tEast = pos.x + frame.len / 2; // 测量台东端
ok(near(machineWest, -39.6, 1e-6), `磨边机机身西端 ${machineWest}m(皮带西端 -39.3,机身外延 0.3m)`);
ok(tWest > -43.35 + 0.5, `测量台西端 ${tWest.toFixed(2)}m > 参观通道东缘 -43.35 + 0.5m(不占参观通道 x=-44)`);
ok(machineWest - tEast > 0.5, `磨边机机身西端 ${machineWest}m - 测量台东端 ${tEast.toFixed(2)}m = ${(machineWest - tEast).toFixed(2)}m ≥ 0.5m(留转运间距,不侵入磨边机)`);
ok(tEast < machineWest, `测量台整体在参观通道与磨边机之间(${tWest.toFixed(2)}m ~ ${tEast.toFixed(2)}m)`);
ok(Math.abs(pos.z - EDGING.pos.z) < 1e-6, `z=4 与磨边机同轴线(磨边线工艺流向沿 X 向东)`);

console.log('③ 测量节拍参数自洽 + measureCycle 纯函数');
// 辊道覆盖台面:首辊 x 与末辊 x 落在台面半长内,玻璃往复端点不越辊道覆盖区段
const rollerFirst = conveyor.rollerStart;
const rollerLast = conveyor.rollerStart + (conveyor.rollerCount - 1) * conveyor.rollerGap;
ok(rollerFirst > -frame.len / 2 && rollerLast < frame.len / 2, `辊道覆盖 [${rollerFirst.toFixed(2)},${rollerLast.toFixed(2)}] 在台面 ±${frame.len / 2} 内(首末辊内缩)`);
ok(Math.abs(rollerLast - rollerFirst) >= sheet.len * 0.7, `辊道覆盖长度 ${(rollerLast - rollerFirst).toFixed(2)}m ≥ 玻璃长 ${sheet.len}m × 0.7(玻璃主要区段有辊承托)`);
ok(idle.glassAmp + Math.abs(sheet.baseX) + sheet.len / 2 <= frame.len / 2, `玻璃定位微动端点 |x| ≤ 台面半长(不越台沿)`);
// measureCycle:默认配置四段相位
const id = idle;
const mc = measureCycle(0, { cycleDur: id.cycleDur, locateF: id.locateF, scanF: id.scanF, thickF: id.thickF, scanAmp: head.scanAmp });
ok(mc.phase === 0 && mc.locate === 1 && mc.scan === 0 && mc.thick === 0 && mc.lampIdx === 0, `t=0 靠边找正段(locate=1,绿灯)`);
const scanT = (id.locateF + id.scanF / 2) * id.cycleDur;
const mcS = measureCycle(scanT, { cycleDur: id.cycleDur, locateF: id.locateF, scanF: id.scanF, thickF: id.thickF, scanAmp: head.scanAmp });
ok(mcS.scan === 1 && mcS.locate === 0 && mcS.thick === 0, `扫描段中相 scan=1(测量头沿顶梁 Z 扫描)`);
ok(Math.abs(mcS.headZ) <= head.scanAmp + 1e-9, `扫描位置 |headZ|=${Math.abs(mcS.headZ).toFixed(3)} ≤ 幅度 ${head.scanAmp}m(界内)`);
ok(mcS.lampIdx === 1, `测量中黄灯(lampIdx=1)`);
const thickT = (id.locateF + id.scanF + id.thickF / 2) * id.cycleDur;
const mcT = measureCycle(thickT, { cycleDur: id.cycleDur, locateF: id.locateF, scanF: id.scanF, thickF: id.thickF, scanAmp: head.scanAmp });
ok(mcT.thick === 1 && mcT.scan === 0, `厚度段中相 thick=1(厚度测头下探)`);
ok(mcT.thickTravel > 0 && mcT.thickTravel <= 1, `厚度下探 ${mcT.thickTravel.toFixed(3)} ∈ (0,1](smoothstep 下探)`);
ok(mcT.lampIdx === 1, `厚度测量中黄灯(lampIdx=1)`);
// 非法/退化配置防御:零 NaN、回退默认
const mcBad = measureCycle(NaN, { cycleDur: 0, locateF: -1, scanF: 3, thickF: 'x', scanAmp: -5 });
ok(Number.isFinite(mcBad.phase) && Number.isFinite(mcBad.headZ) && Number.isFinite(mcBad.thickTravel), `非法配置(cycleDur 0/负占比/NaN 相位)→ 回退默认零 NaN(${mcBad.phase.toFixed(3)})`);
ok(mcBad.locate === 0 || mcBad.locate === 1 && mcBad.scan === 0 && mcBad.thick === 0 && (mcBad.lampIdx === 0 || mcBad.lampIdx === 1), `非法配置输出状态字段仍为 0/1 布尔语义`);
// 相位循环:完整周期后回到原点;负 t 取模安全
const mcFull = measureCycle(id.cycleDur, { cycleDur: id.cycleDur, locateF: id.locateF, scanF: id.scanF, thickF: id.thickF, scanAmp: head.scanAmp });
ok(near(mcFull.phase, 0, 1e-9), `完整周期 phase 回到 0`);
const mcNeg = measureCycle(-1, { cycleDur: id.cycleDur, locateF: id.locateF, scanF: id.scanF, thickF: id.thickF, scanAmp: head.scanAmp });
ok(Number.isFinite(mcNeg.phase) && mcNeg.phase >= 0 && mcNeg.phase < 1, `负 t 取模安全(phase=${mcNeg.phase.toFixed(3)} ∈ [0,1))`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
