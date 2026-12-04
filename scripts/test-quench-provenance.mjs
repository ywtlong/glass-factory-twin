// 急冷段 MP-05 冒烟测试(U-13 溯源 §3.1#5,纯逻辑零 THREE):
// node scripts/test-quench-provenance.mjs
// 验证:① 蝶阀配置契约 ② 分风栅分段保持(subCount)③ 源码建模接线 + 台账出处
import fs from 'fs';
import { QUENCH } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 分风栅分段(既有确认)');
ok(QUENCH.lower.subCount === 3 && QUENCH.upper.subCount === 3, `上下栅各 3 段分风栅(实际 ${QUENCH.lower.subCount}/${QUENCH.upper.subCount})`);
ok(QUENCH.lower.subGap > 0, `栅间缝隙 ${QUENCH.lower.subGap}(碎玻璃滑道)`);

console.log('② MP-05 蝶阀配置');
const v = QUENCH.duct.valve;
ok(v && v.bodyR > QUENCH.duct.r, `阀体外径 ${v.bodyR} > 管径 ${QUENCH.duct.r}(阀体凸出可辨)`);
ok(v.bodyW > 0 && v.bodyW < v.bodyR * 1.5, `阀体宽 ${v.bodyW} 合理(短圆柱阀体)`);
ok(v.wheelR > 0.05, `手轮半径 ${v.wheelR} 可辨识`);
ok(v.wheel === 0xc23b2e, `手轮红色(工业阀门标准色 GB 2893)`);

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/quench-section.js', 'utf8');
ok(src.includes('addValve'), 'quench-section.js 含 addValve 建模函数');
ok(src.includes("addValve(lowCX, lowY, fw.z1, 'x')"), '下路蝶阀已接线(x 轴向)');
ok(src.includes("addValve(fw.x, (fanTop + elbowY) / 2, fw.z2, 'y')"), '上路竖管蝶阀已接线(y 轴向)');
ok(src.includes("进风蝶阀(MP-05)"), '阀组命名含 MP-05 批次标识');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('valve: {'), 'config 含 valve 段(参数集中)');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
