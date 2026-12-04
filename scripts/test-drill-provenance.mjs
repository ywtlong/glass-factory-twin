// 玻璃钻孔机 MP-16 冒烟测试(U-13 溯源 §3.2#16,纯逻辑零 THREE):
// node scripts/test-drill-provenance.mjs
import fs from 'fs';
import { DRILL } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-16 扩口吸气锥罩配置');
const h = DRILL.dust.hood;
ok(h && h.coneRBot > h.coneRTop, `扩口锥罩上小下大(${h.coneRTop} → ${h.coneRBot})`);
ok(h.coneH > 0.1 && h.coneH < 0.4, `锥罩高 ${h.coneH}(罩口可容钻头与碎屑)`);
ok(h.sealR > DRILL.spindle.holderR, `密封连接罩包裹主轴壳体(${h.sealR} > holderR ${DRILL.spindle.holderR})`);
ok(h.sealH > 0.03 && h.sealH < 0.12, `密封连接罩高 ${h.sealH}`);
ok(h.hoseR > 0 && h.hoseLen > 0.2, `输尘软管有效(r=${h.hoseR}, l=${h.hoseLen})`);
ok(h.lipR > 0, '罩口唇边有效');
ok(h.opacity > 0.15 && h.opacity < 0.6, `半透明罩体 opacity=${h.opacity}(可视内部钻头)`);

console.log('② 几何自洽(罩口不越出钻头行程)');
const s = DRILL.spindle;
// 罩口底 = 密封罩中心 - sealH/2 - coneH(密封罩位于壳体 0.55 高处)
const coneBottom = -(s.holder * 0.55) - h.sealH / 2 - h.coneH;
const bitBottom = -(s.holder + s.bitLen);
ok(coneBottom > bitBottom, `罩口底 ${coneBottom.toFixed(3)} 高于钻头尖端 ${bitBottom.toFixed(3)}(钻头穿出罩口)`);
ok(h.coneRBot > s.bitR * 3, `罩口半径 ${h.coneRBot} 远大于钻头半径 ${s.bitR}(不干涉)`);

console.log('③ MP-16 抽气风机 + 密封门(滤尘网)');
const fn = DRILL.dust.fan;
ok(fn && fn.w > 0 && fn.impR > 0, `抽气风机有效(叶轮 r=${fn.impR})`);
const dr = DRILL.dust.door;
ok(dr && dr.w > 0.1 && dr.h > 0.1 && dr.t > 0, '密封门有效');
ok(dr.w < DRILL.dust.collector.h && dr.h <= DRILL.dust.collector.h, '密封门尺寸不超箱体');

console.log('④ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/glass-drill.js', 'utf8');
ok(src.includes('addSuctionHood'), 'glass-drill.js 含扩口吸气锥罩建模');
ok(src.includes('扩口吸气锥罩'), '锥罩组命名正确');
ok(src.includes('密封连接罩') && src.includes('输尘软管'), '罩体三件建模齐备(密封罩/锥罩/软管)');
ok(src.includes('addSuctionHood(upper, mats, s)'), '锥罩已挂入上钻头组(随进给升降)');
ok(src.includes('抽气风机') && src.includes('密封门'), '除尘器补抽气风机与密封门');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('hood: {'), 'config 含 dust.hood 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('fan: {'), 'config 含 dust.fan 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
