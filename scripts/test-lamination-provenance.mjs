// 合片室 MP-08 冒烟测试(U-13 溯源 §3.1#8,纯逻辑零 THREE):
// node scripts/test-lamination-provenance.mjs
import fs from 'fs';
import { CLEANROOM } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-08 台面定位刻线配置');
const ml = CLEANROOM.table.markLines;
ok(ml && typeof ml.offset === 'number' && Math.abs(ml.offset) < CLEANROOM.table.len / 2, `主定位线偏移 ${ml.offset}(台面内)`);
ok(ml.crossHalf > 0.1 && ml.crossHalf < 0.3, `十字中线臂长 ${ml.crossHalf}`);
ok(ml.color === 0xf2f5f8, `白色贴花色值 0xf2f5f8`);

console.log('② MP-08 PVB 静电消除棒配置');
const sb = CLEANROOM.staticBar;
ok(sb && sb.barLen >= CLEANROOM.table.wid - 0.3, `棒长 ${sb.barLen} 跨台面宽 ${CLEANROOM.table.wid}`);
ok(sb.y > CLEANROOM.table.topY && sb.y < CLEANROOM.spreader.rollY, `棒位高 ${sb.y}(台面 ${CLEANROOM.table.topY} 与膜卷 ${CLEANROOM.spreader.rollY} 之间)`);
ok(sb.x < -1.0, `落位西侧铺膜区(x=${sb.x},铺膜机 x=${CLEANROOM.spreader.x})`);
ok(sb.insulator === 0xe8eef2, `白瓷绝缘子色值`);
ok(sb.hangerH > 0.2 && sb.hangerH < 0.5, `悬吊支杆高 ${sb.hangerH}`);

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/lamination-room.js', 'utf8');
ok(src.includes('addMarkLines'), 'lamination-room.js 含台面刻线建模');
ok(src.includes('addStaticBar'), 'lamination-room.js 含静电棒建模');
ok(src.includes('离子发射针尖'), '含离子发射针尖建模(电离放电示意)');
ok(src.includes('addStaticBar(root, mats)'), '入口已接线静电棒');
ok(src.includes('addMarkLines(group, mats, t)'), 'addTable 已接线台面刻线');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('markLines: {'), 'config 含 markLines 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('staticBar: {'), 'config 含 staticBar 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
