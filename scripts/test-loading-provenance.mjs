// 原片上片系统 MP-19 冒烟测试(U-13 溯源 §3.2#19,纯逻辑零 THREE):
// node scripts/test-loading-provenance.mjs
import fs from 'fs';
import { LOADING } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-19 真空罐(真空缓冲罐)配置');
const v = LOADING.manipulator.vacTank;
ok(v && v.r > 0.1 && v.h > 0.5, `罐体有效(r=${v.r}, 直筒高=${v.h})`);
ok(v.capH > 0 && v.capH < v.r, `封头高 ${v.capH}(小于罐半径,比例正常)`);
ok(v.legN === 3 && v.legH > 0, `支腿 ×${v.legN}`);
ok(v.inletR > 0 && v.outletR > 0 && v.drainR > 0, '切向进气口/顶部抽气口/排污口齐备');
ok(v.drainR < v.inletR, '排污口径小于进气管径');
ok(v.gaugeR > 0.03, `罐顶真空压力表半径 ${v.gaugeR}`);
ok(v.band === 0xe0b53a, '罐体警示环(琥珀目视化)');
// 落位几何:罐体相对立柱中心偏移须留净距(立柱截面 0.28 → 半宽 0.14)
const colHalf = 0.14;
const gap = Math.abs(v.x) - colHalf - v.r;
ok(gap > 0.15, `罐体与立柱净距 ${gap.toFixed(2)}m(不穿插立柱)`);

console.log('② MP-19 吸盘臂配重块配置');
const c = LOADING.manipulator.cwt;
ok(c && c.plates >= 3, `配重板 ${c.plates} 片(可叠调)`);
ok(c.plateW > 0 && c.plateD > 0 && c.plateH > 0, '配重板尺寸有效');
ok(c.rodR > 0 && c.rodLen > c.plateD, `贯穿螺杆长 ${c.rodLen} > 板深 ${c.plateD}(可贯穿整叠)`);
ok(c.armLen > 0.3, `配重臂长 ${c.armLen}(尾端反向伸出以配平)`);
ok(c.rodOffset < c.plateW / 2, '螺杆偏心量在板宽内');

console.log('③ 几何自洽(配重与吸盘不干涉)');
const m = LOADING.manipulator;
// 悬臂沿 -Z 伸出 armLen,配重沿 +Z 伸出 cwt.armLen + 板叠;两侧应在支点两侧
ok(c.armLen < m.armLen, `配重臂 ${c.armLen} 短于悬臂 ${m.armLen}(配重不超主臂)`);
const cwtTail = c.armLen * 0.55 + (c.plates - 1) * (c.plateH + c.gap) + c.plateD / 2;
ok(cwtTail < c.armLen + 0.2, `配重总伸距 ${cwtTail.toFixed(2)} 在配重臂范围内`);

console.log('④ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/loading-system.js', 'utf8');
ok(src.includes('addVacTank'), 'loading-system.js 含真空罐建模');
ok(src.includes('真空罐(缓冲罐)'), '真空罐组命名正确');
ok(src.includes('addCounterweight'), '含配重块建模');
ok(src.includes('吸盘臂配重块'), '配重组命名正确');
ok(src.includes('addVacTank(g, mats, m)') && src.includes('addCounterweight(armPivot, mats, m)'), '两组已接入(addManipulator)');
ok(src.includes('vacTank, cwt') || src.includes('vacTank') && src.includes('cwt,'), '入口 joints 暴露 vacTank/cwt');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(src.includes('神威气动') && src.includes('真空缓冲罐'), '注释含真空罐依据出处');
// 配重块依据边界如实标注(注释跨行,故分片段校验;核心是"承认无专门标准、不硬套标准号")
ok(src.includes('未检索到') && src.includes('配重块的专门条文') && src.includes('不引用标准号'), '配重块依据边界如实标注(无标准号不硬套)');
const cfg = fs.readFileSync('src/config/equipment-config.js', 'utf8');
ok(cfg.includes('vacTank: {'), 'config 含 vacTank 段');
ok(cfg.includes('cwt: {'), 'config 含 cwt 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
