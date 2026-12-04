// 夹胶卧式清洗机 MP-10 冒烟测试(U-13 溯源 §3.2#10,纯逻辑零 THREE):
// node scripts/test-lamiwasher-provenance.mjs
import fs from 'fs';
import { LAMWASH } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-10 挤水辊压紧调节机构配置');
const a = LAMWASH.squeeze.adj;
ok(a && a.blockW > 0 && a.blockH > 0, `辊端轴承座有效(${a.blockW}×${a.blockH})`);
ok(a.springRings >= 2 && a.springGap > 0, `压缩弹簧 ${a.springRings} 环(间距 ${a.springGap})`);
ok(a.rodH > 0.1, `螺纹丝杠高 ${a.rodH}(可调行程)`);
ok(a.nutR > 0 && a.nutH > 0, '锁紧螺母有效');
ok(a.wheelR > a.hubR && a.spokes >= 3, `手轮轮缘 ${a.wheelR} + ${a.spokes} 轮辐`);
ok(a.color === 0x9aa7b3 && a.wheel === 0x2f3a44, '机构不锈钢 / 手轮深钢灰配色');

console.log('② 与既有挤水辊段的几何自洽');
ok(LAMWASH.squeeze.xs.length >= 2, `挤水辊对 ${LAMWASH.squeeze.xs.length} 组`);
ok(LAMWASH.squeeze.gapYTop > LAMWASH.squeeze.gapYBot - 0.05, '上/下辊偏置合理(对滚挤压)');
ok(LAMWASH.frame.topY + LAMWASH.squeeze.adj.rodH < 1.35, `机构顶端高 ${(LAMWASH.frame.topY + LAMWASH.squeeze.adj.rodH).toFixed(2)}(不超高罩铰链 1.32 量级)`);
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('adj: {'), 'config 含 squeeze.adj 段');

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/lami-washer.js', 'utf8');
ok(src.includes('addSqueezeAdjust'), 'lami-washer.js 含压紧调节机构建模');
ok(src.includes('挤水辊压紧调节机构'), '机构组命名正确');
ok(src.includes('addSqueezeAdjust(g, mats, f, s, x)'), '挤水辊段已接线(仅上辊两端)');
ok(src.includes('dir > 0'), '仅上辊设调节机构(下辊为固定辊)');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
