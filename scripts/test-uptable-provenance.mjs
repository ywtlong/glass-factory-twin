// 钢化上片台 MP-11 冒烟测试(U-13 溯源 §3.2#11,纯逻辑零 THREE):
// node scripts/test-uptable-provenance.mjs
import fs from 'fs';
import { UPTABLE } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-11 真空吸盘阵列配置');
const v = UPTABLE.flip.vac;
ok(v && v.rows >= 2 && v.cols >= 3, `吸盘阵列 ${v.rows}行×${v.cols}列 = ${v.rows * v.cols} 只`);
ok(v.cupR > v.innerR, `双层吸附(外层碗 ${v.cupR} > 内层杯 ${v.innerR})`);
ok(v.stemR > 0 && v.stemH > 0, '吸盘杆有效');
ok(v.manR > 0, `真空分配管半径 ${v.manR}`);
ok(v.valveR > 0 && v.valveH > 0, '每行独立气阀有效');
ok(v.gaugeR > 0.03, `真空压力表半径 ${v.gaugeR}`);
ok(v.needle === 0xd9483b, '表针红色高辨识');

console.log('② 阵列落在玻璃覆盖面内(几何自洽)');
const fl = UPTABLE.flip;
const spanX = (v.cols - 1) * v.dx + v.cupR * 2;
const spanZ = (v.rows - 1) * v.dz + v.cupR * 2;
ok(spanX <= fl.glassLen + 0.02, `阵列跨 X ${spanX.toFixed(2)} ≤ 玻璃长 ${fl.glassLen}`);
ok(spanZ <= fl.glassWid + 0.02, `阵列跨 Z ${spanZ.toFixed(2)} ≤ 玻璃宽 ${fl.glassWid}`);
ok(v.rows * v.cols >= 3, '吸盘数满足官方"单臂 3~4 只"量级');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('vac: {'), 'config 含 flip.vac 段');

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/tempering-uptable.js', 'utf8');
ok(src.includes('addVacuumCups'), 'tempering-uptable.js 含吸盘阵列建模');
ok(src.includes('真空吸盘阵列'), '吸盘阵列组命名正确');
ok(src.includes('双层吸附'), '注释登记双层吸附结构');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(src.includes('vacuumCups: vacuum'), '入口 joints 暴露 vacuumCups');
ok(src.includes('const { pivot, sheet, vacuum } = addFlip'), '翻片机构已接线吸盘阵列');

// A1-2a(U-14 真实性参数对齐):翻转角必须落在官方 95~98°(参数对照断言,非仅存在性)
console.log('④ A1-2a 官方参数对照:翻转角 95~98°');
const spec = UPTABLE.flip.spec;
ok(spec && spec.angMinDeg === 95 && spec.angMaxDeg === 98, '官方区间登记为 95~98°(含出处)');
const flipDeg = (UPTABLE.idle.flipMax * 180) / Math.PI;
ok(flipDeg >= spec.angMinDeg && flipDeg <= spec.angMaxDeg,
  `模型 flipMax=${UPTABLE.idle.flipMax} rad = ${flipDeg.toFixed(2)}° ∈ [${spec.angMinDeg}, ${spec.angMaxDeg}]`);
ok(flipDeg > 90, `翻转角 ${flipDeg.toFixed(2)}° > 90°(略过竖直,确保玻璃可靠落位)`);
ok(/瑞龙|中玻网|阿仪网/.test(spec.source), '参数出处可追溯到厂商/行业资料');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
