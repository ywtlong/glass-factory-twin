// 钢化下片台 MP-12 冒烟测试(U-13 溯源 §3.2#12,纯逻辑零 THREE):
// node scripts/test-downtable-provenance.mjs
import fs from 'fs';
import { DOWNTABLE } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-12 A 架聚氨酯滚棒配置');
const rl = DOWNTABLE.rack.roller;
ok(rl && rl.backN >= 2, `靠放面滚棒 ${rl.backN} 根`);
ok(rl.baseN >= 3, `底承滚棒 ${rl.baseN} 根`);
ok(rl.backR > rl.baseR, `靠放面滚棒更粗(${rl.backR} > ${rl.baseR},承重面)`) ;
ok(rl.backLen > 0.8, `靠放面滚棒长 ${rl.backLen}(跨架宽)`);
ok(rl.color === 0xd9a441, '聚氨酯琥珀黄配色');
ok(rl.shaft === 0x9aa7b3, '轴端不锈钢配色');

console.log('② 几何自洽(滚棒不超架体/覆盖玻璃)');
const r = DOWNTABLE.rack;
const baseSpan = (rl.baseN - 1) * rl.baseGap;
ok(baseSpan <= r.w * 0.9, `底承滚棒跨度 ${baseSpan.toFixed(2)} ≤ 架宽 ${r.w}`);
ok(rl.backLen <= r.w, `靠放面滚棒长 ${rl.backLen} ≤ 架宽 ${r.w}`);
ok(r.h - 0.09 > 1.5, `靠放面滚棒位高 ${(r.h - 0.09).toFixed(2)}(玻璃靠放区)`);
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('roller: {'), 'config 含 rack.roller 段');

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/down-table.js', 'utf8');
ok(src.includes('addRackRollers'), 'down-table.js 含滚棒建模');
ok(src.includes('A架聚氨酯滚棒'), '滚棒组命名正确');
ok(src.includes('addRackRollers(g, mats, r)'), 'A 架已接线滚棒组');
ok(src.includes('靠放面滚棒组') && src.includes('底承滚棒组'), '两组滚棒齐备');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(!src.includes('橡胶托垫(顶梁下方'), '旧平板托垫已移除');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
