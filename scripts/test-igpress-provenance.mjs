// 板压机 MP-06 冒烟测试(U-13 溯源 §3.1#6,纯逻辑零 THREE):
// node scripts/test-igpress-provenance.mjs
// 验证:① 台面定位靠山配置 ② 前置合片胶辊组配置 ③ 源码建模接线 + 台账出处
import fs from 'fs';
import { IGPRESS } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 台面定位靠山(MP-06 新增)');
const bs = IGPRESS.platen.backstop;
ok(bs && bs.h > 0 && bs.t > 0, `靠山几何有效(h=${bs.h}, t=${bs.t})`);
ok(bs.h < 0.15, `靠山矮挡边 ${bs.h}(定位用,非护栏)`);

console.log('② 前置合片胶辊组(MP-06 新增)');
const sq = IGPRESS.platen.squeezeRolls;
ok(sq && sq.n === 2, `胶辊 2 组(实际 ${sq ? sq.n : 0})`);
ok(sq.r > 0 && sq.len > IGPRESS.glass.wid * 0.8, `辊长 ${sq.len} 覆盖玻璃幅宽 ${IGPRESS.glass.wid}`);
ok(Math.abs(sq.y + sq.r - IGPRESS.frame.topY) < 0.05, `辊顶 ≈ 台面高(玻璃通过即压贴,辊顶 ${sq.y + sq.r} ≈ 台面 ${IGPRESS.frame.topY})`);
ok(sq.x.every((x) => Math.abs(x) > IGPRESS.platen.len / 2 - 0.05), `辊位在台面前沿(进板侧)`);
ok(sq.rollColor === 0xe8e2d6, `聚氨酯胶辊米白(与磨边抛光轮同族)`);

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/ig-press.js', 'utf8');
ok(src.includes('台面定位靠山(MP-06)'), 'ig-press.js 含靠山建模');
ok(src.includes('合片胶辊(MP-06)'), 'ig-press.js 含胶辊建模');
ok(src.includes('squeezeRolls'), '入口 joints 暴露 squeezeRolls');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
const main = fs.readFileSync('src/main.js', 'utf8');
ok(main.includes('igpress.joints.squeezeRolls'), 'main.js 主循环桥接胶辊滚动');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('squeezeRolls'), 'config 含 squeezeRolls 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
