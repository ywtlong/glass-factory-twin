// 切割机 MP-04 冒烟测试(U-13 溯源 §3.1#4,纯逻辑零 THREE):
// node scripts/test-cutting-provenance.mjs
// 验证:① 台下气浮风机箱组配置(3 箱沿 X 均布)② 电控压力缸配置
//      ③ 沿桥油管配置 ④ 源码建模函数齐备 + 台账出处登记
import fs from 'fs';
import { CUTTING } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 台下气浮风机箱组(MP-04 新增)');
const fb = CUTTING.airtable.fanBoxes;
ok(fb && fb.n === 3, `风机箱 3 组沿台下排布(实际 ${fb ? fb.n : 0})`);
ok(fb.w > 0 && fb.h > 0 && fb.d > 0, `单箱尺寸有效(${fb.w}×${fb.h}×${fb.d})`);
ok(fb.y > 0.1 && fb.y + fb.h / 2 < CUTTING.table.topY - 0.1, `箱体位于台面下沿与地面之间(y=${fb.y})`);
ok(fb.z === 0, `箱体贴台面正下(z=${fb.z},直连气室)`);
ok(CUTTING.airtable.fan.x !== undefined, `主风机(南侧落地)保留,双路供风`);

console.log('② 电控压力缸(MP-04 新增)');
const pc = CUTTING.head.pressCyl;
ok(pc && pc.r > 0 && pc.h > 0, `压力缸体几何有效(r=${pc.r}, h=${pc.h})`);
ok(pc.rodR > 0 && pc.rodR < pc.r, `活塞杆半径 ${pc.rodR} < 缸体半径 ${pc.r}`);
ok(pc.color !== undefined, `缸体材质已配置(深钢灰)`);

console.log('③ 沿桥油管(MP-04 新增)');
const ol = CUTTING.head.oilLine;
ok(ol && ol.r > 0 && ol.r < 0.02, `油管细管半径有效(r=${ol.r})`);
ok(CUTTING.head.oilNozzle !== undefined, `刀头滴注嘴保留(油管终点)`);

console.log('④ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/cutting-machine.js', 'utf8');
ok(src.includes('台下气浮风机箱组'), 'cutting-machine.js 含风机箱组建模');
ok(src.includes('MP-04 电控压力缸'), 'cutting-machine.js 含压力缸建模');
ok(src.includes('沿桥切割油管'), 'cutting-machine.js 含沿桥油管建模');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('fanBoxes'), 'config 含 fanBoxes 段(参数集中)');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
