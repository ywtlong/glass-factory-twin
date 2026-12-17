// 第 3 轮拟真度审计:切割机浮动刀杆(真实螺旋压簧 + 导杆 + 滚花调压螺母 + 直线轴承套 + 导向轮/拉簧)
// node scripts/test-cutter-float.mjs
// 依据:CN104129913A(超薄玻璃横切机刀头:导杆+螺母圆盘+螺旋压缩弹簧+挺杆+滚花螺母+导向轮拉簧)
//       CN202201817(刀杆套 + 直线轴承 + 压缩弹簧 + 进油口)
import fs from 'fs';
import { CUTTING } from '../src/config/equipment-config.js';
import { makeCoilGeo } from '../src/factory/equipment/cutting-machine.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ ${m}`); } };

console.log('① 浮动刀杆配置(CUTTING.head.float)');
const fh = CUTTING.head.float;
ok(!!fh, '存在 float 参数段');
ok(fh.coilWire < fh.coilR, `弹簧线径 ${fh.coilWire} < 簧圈半径 ${fh.coilR}(真实螺旋圈)`);
ok(fh.coilTurns >= 4, `弹簧圈数 ${fh.coilTurns} ≥ 4(压缩弹簧)`);
ok(fh.knurlR > fh.rodR, `滚花调压螺母 R=${fh.knurlR} > 导杆 R=${fh.rodR}(可旋拧)`);
ok(fh.bushingR > fh.rodR, `直线轴承套 R=${fh.bushingR} > 导杆 R=${fh.rodR}(刀杆穿套滑动)`);
const wm = CUTTING.head.wheelMount;
ok(fh.guideZ > wm.gap / 2 + wm.armD / 2, `导向轮 z=${fh.guideZ} 在 U 形刀轮座外侧(>${wm.gap / 2 + wm.armD / 2},不干涉)`);
ok(fh.guideWheelR < 0.05, `导向轮 R=${fh.guideWheelR} < 刀轮 R=0.05(先触玻璃的从动小轮)`);

console.log('② 螺旋弹簧几何(真实 TubeGeometry 线圈)');
const g = makeCoilGeo(fh.coilR, fh.coilWire, fh.coilTurns, fh.coilH);
g.computeBoundingBox();
const bb = g.boundingBox;
const hActual = bb.max.y - bb.min.y;
const rActual = Math.max(bb.max.x, bb.max.z);
ok(g.attributes.position.count > 600, `顶点数 ${g.attributes.position.count} > 600(螺旋管,非低边圆柱)`);
ok(hActual > fh.coilH * 0.9 && hActual < fh.coilH * 1.25, `弹簧高 ${hActual.toFixed(3)} ≈ 配置 ${fh.coilH}(端部半圈修正)`);
ok(Math.abs(rActual - (fh.coilR + fh.coilWire)) < 0.003, `弹簧外径 ${rActual.toFixed(4)} ≈ 簧圈半径+线径 ${(fh.coilR + fh.coilWire).toFixed(4)}`);
ok(Math.abs((bb.max.y + bb.min.y) / 2) < 0.002, `弹簧关于原点居中(中心偏差 ${Math.abs((bb.max.y + bb.min.y) / 2).toFixed(4)}m < 2mm)`);
const g1 = makeCoilGeo(fh.coilR, fh.coilWire, 1, fh.coilH);
const g6 = makeCoilGeo(fh.coilR, fh.coilWire, 6, fh.coilH);
ok(g1.attributes.position.count < g6.attributes.position.count, '圈数 1 顶点数 < 圈数 6(参数响应:非固定常量)');

console.log('③ 源码接线与命名');
const src = fs.readFileSync('src/factory/equipment/cutting-machine.js', 'utf8');
ok(src.includes("coil.name = '螺旋压缩弹簧(浮动刀杆)'"), '螺旋压缩弹簧已建模');
ok(src.includes("rod.name = '刀杆导杆'"), '导杆已建模');
ok(src.includes("knurl.name = '滚花调压螺母'"), '滚花调压螺母已建模');
ok(src.includes("bush.name = '直线轴承套'"), '直线轴承套已建模');
ok(src.includes("gw.name = '导向轮(先触玻璃)'"), '导向轮已建模');
ok(src.includes("gwArm.name = '导向轮摆臂'"), '导向轮摆臂已建模');
ok(src.includes("gwSpring.name = '导向轮拉簧'"), '导向轮拉簧已建模');
ok(src.includes('const gwy = wheelY - 0.05 + fh.guideWheelR;'), '导向轮底沿与刀轮同压玻璃面(同一基准派生)');
ok((src.match(/makeCoilGeo\(/g) || []).length >= 3, 'makeCoilGeo 被两处弹簧消费(压簧+拉簧)');
ok(!src.includes('new THREE.CylinderGeometry(spr.r, spr.r, spr.h, 8)'), '旧的实心圆柱"假弹簧"已移除');
ok(src.includes('CN104129913A') && src.includes('CN202201817'), '注释含两份专利出处');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账');
console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
