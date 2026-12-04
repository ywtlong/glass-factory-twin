// 卧式清洗机 MP-09 冒烟测试(U-13 溯源 §3.2#9,纯逻辑零 THREE):
// node scripts/test-washer-provenance.mjs
import fs from 'fs';
import { WASHING } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-09 喷嘴锥形造型 + 可调朝向配置');
const nz = WASHING.rinse.noz;
ok(nz && nz.seatR > 0 && nz.seatH > 0, `六角喷嘴座几何有效(r=${nz.seatR}, h=${nz.seatH})`);
ok(nz.bodyR > nz.tipR, `锥形喷嘴体收口(${nz.bodyR} → ${nz.tipR})`);
ok(nz.mouthR > 0 && nz.mouthH > 0, `扇形喷口有效(r=${nz.mouthR}, h=${nz.mouthH})`);
ok(nz.tilt > 0.05 && nz.tilt < 0.4, `安装角可调 tilt=${nz.tilt}(≈${(nz.tilt * 57.3).toFixed(0)}°)`);
ok(WASHING.rinse.nozzle === 0x9aa7b3, '喷嘴不锈钢色保持');

console.log('② MP-09 水箱观察液位管配置');
const lv = WASHING.tank.level;
ok(lv && lv.tubeR > 0 && lv.tubeH > 0.2, `观察管有效(r=${lv.tubeR}, h=${lv.tubeH})`);
ok(lv.waterFrac > 0.3 && lv.waterFrac < 0.95, `水位占比 ${lv.waterFrac}(演示水位)`);
ok(lv.out > 0 && lv.out < 0.1, `管外偏 ${lv.out}(不穿箱壁)`);
ok(lv.float === 0xd9483b, '浮子红色高辨识');
ok(lv.fitR > 0 && lv.fitH > 0, '上下管接头有效');
ok(lv.scaleH > 0.1 && lv.scaleW > 0.03, '刻度牌有效');

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/washing-machine.js', 'utf8');
ok(src.includes('addLevelGauge'), 'washing-machine.js 含液位管建模');
ok(src.includes('水箱观察液位管'), '液位管组命名正确');
ok(src.includes('锥形喷淋喷嘴'), '锥形喷嘴组命名正确');
ok(src.includes('addLevelGauge(g, mats, t)'), '喷淋段已接线液位管');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(src.includes('panelScreen: new THREE.MeshStandardMaterial'), 'HMI 屏材质键已消歧(panelScreen)');
ok(!src.includes("screen: new THREE.MeshStandardMaterial({ color: w.cabinet.screen"), '旧重复键 screen 已移除');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('noz: {'), 'config 含 rinse.noz 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('level: {'), 'config 含 tank.level 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
