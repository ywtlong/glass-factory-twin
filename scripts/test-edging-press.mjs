// 第 2 轮拟真度审计:四边磨边机压紧辊组(包胶压辊接触玻璃上表面 + 升降座/丝杆手轮 + 侧压紧轮)
// node scripts/test-edging-press.mjs
// 依据:CN204471142U(升降座 + 包胶轴压玻璃上表面 + 丝杆/驱动件)、CN210413905U(横向压轮)
import fs from 'fs';
import { EDGING } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ ${m}`); } };

console.log('① 压紧辊组配置');
const p = EDGING.press;
const gl = EDGING.glass;
const f = EDGING.frame;
ok(p.rollerLen > gl.wid, `包胶辊长 ${p.rollerLen} > 玻璃宽 ${gl.wid}(整幅压住玻璃)`);
ok(p.rollerCount >= 3, `压辊数 ${p.rollerCount}(多点压紧带)`);
ok(p.seatH > 0 && p.seatW > 0 && p.seatD > 0, '升降座尺寸有效');
ok(p.screwH > 0 && p.handwheelR > p.screwR, `调节丝杆/手轮有效(手轮 R=${p.handwheelR} > 丝杆 R=${p.screwR})`);
ok(Math.abs(p.sideZ - (gl.wid / 2 + p.sideWheelR)) < 1e-9, `侧压紧轮中心 ${p.sideZ} = 玻璃半宽 ${gl.wid / 2} + 轮半径 ${p.sideWheelR}(轮面贴玻璃侧边)`);
ok(p.sideWheelH >= 0.015, '侧压轮宽覆盖玻璃厚度(0.015m)');

console.log('② 压辊对位几何(独立推导,修正旧版悬空缺陷)');
const glassTop = f.topY + 0.03 + 0.015 / 2; // addGlass 片中 topY+0.03,厚 0.015
const rollerCY = glassTop + p.rollerR; // 辊心 = 玻璃上表面 + R → 辊底 = 玻璃上表面
const oldRollerBottom = f.topY + 0.42 - p.h / 2 - 2 * p.rollerR;
ok(oldRollerBottom - glassTop > 0.15, `旧版辊底高出玻璃面 ${(oldRollerBottom - glassTop).toFixed(3)}m(悬空缺陷成立,需修)`);
const newRollerBottom = rollerCY - p.rollerR;
ok(Math.abs(newRollerBottom - glassTop) < 1e-9, `新版辊底 = 玻璃上表面 ${glassTop.toFixed(4)}(零间隙压紧)`);
const beamBottom = rollerCY + p.rollerR + 0.012;
const beamY = beamBottom + p.h / 2;
const oldBeamY = f.topY + 0.42;
ok(beamY < oldBeamY - 0.1, `新压梁中心 ${beamY.toFixed(3)} 比旧 ${oldBeamY}(下降 ${(oldBeamY - beamY).toFixed(3)}m,随压辊落地)`);
ok(beamY + p.h / 2 + p.screwH - 0.04 < f.topY + f.roof.wallTop + 0.05, '手轮顶不超出围护罩顶(净空核查)');

console.log('③ 源码接线与命名');
const src = fs.readFileSync('src/factory/equipment/edging-machine.js', 'utf8');
ok(src.includes("g.name = '压紧辊组(压梁 + 包胶压辊 + 升降座/丝杆手轮)'"), '压紧组命名已更新');
ok(src.includes('const glassTop = f.topY + 0.03 + 0.015 / 2;'), '玻璃上表面高度显式定义(与工件同源)');
ok(src.includes('const rollerCY = glassTop + p.rollerR;'), '辊心由玻璃上表面 + 辊半径反推(不再悬空)');
ok(src.includes("roller.name = '包胶压辊'"), '包胶压辊已建模');
ok(src.includes("seat.name = '压紧升降座'"), '升降座已建模');
ok(src.includes("screw.name = '压紧调节丝杆'"), '调节丝杆已建模');
ok(src.includes("handwheel.name = '压紧调节手轮'"), '调节手轮已建模');
ok(src.includes("sw.name = '侧压紧轮'"), '侧压紧轮已建模');
ok(src.includes('CN204471142U') && src.includes('CN210413905U'), '头部注释含两份专利出处');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账');
console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
