// 铝框折弯机 MP-15 冒烟测试(U-13 溯源 §3.2#15,纯逻辑零 THREE):
// node scripts/test-bender-provenance.mjs
import fs from 'fs';
import { BENDER } from '../src/config/equipment-config.js';
import { bendCycle } from '../src/factory/equipment/frame-bender.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-15 定尺挡料机构配置');
const q = BENDER.gauge;
ok(q && q.plateW > 0 && q.plateH > 0, `挡板有效(${q.plateW}×${q.plateH})`);
ok(q.screwR > 0 && q.screwLen > 0.5, `双丝杆有效(l=${q.screwLen})`);
ok(q.sprocketR > 0 && q.sprocketT > 0, '链轮有效');
ok(q.chainN >= 6 && q.chainPitch > 0, `链节 ${q.chainN} 节(节距 ${q.chainPitch})`);
ok(q.motorW > 0, '驱动电机有效');
ok(q.travel > 0.05 && q.travel < 0.3, `定尺行程 ${q.travel}(可调)`);
ok(q.rulerLen > 0.5, `台面标尺长 ${q.rulerLen}`);
ok(q.x < BENDER.strip.x, `挡料在进料端西侧(x=${q.x} < strip.x=${BENDER.strip.x})`);
ok(q.z === BENDER.strip.z, '挡料与进料铝条同 Z(顶靠定尺)');
ok(q.hot === 0xd9602a, '行程开关触点暖橙');

console.log('② MP-15 成品框下料托架配置');
const o = BENDER.outrig;
ok(o && o.rollN === 5, `顶部圆钢滚轮 ${o.rollN} 只(官方 4~5 只)`);
ok(o.rollR > 0 && o.rollLen > 0.2, `滚轮有效(r=${o.rollR}, l=${o.rollLen})`);
ok(o.tube > 0.02, `矩形管架截面 ${o.tube}`);
ok(o.casterR > 0 && o.casterT > 0, '行走轮 ×4 有效');
ok(o.x > 0.8, `托架在出料端东侧(x=${o.x})`);
ok(Math.abs(o.z - BENDER.scrap.z) > 0.5, `避开边角料桶(z=${o.z} vs 桶 z=${BENDER.scrap.z})`);

console.log('③ 节拍纯函数:定尺位置');
const outs = [0, 3, 9, 13.5, 18, 27, 100].map((t) => bendCycle(t, BENDER.idle));
ok(outs.every((r) => Number.isFinite(r.gaugeX) && r.gaugeX >= 0 && r.gaugeX <= BENDER.idle.gaugeTravel + 1e-9), 'gaugeX 恒在 0..travel 且有限');
ok(outs.every((r) => Number.isFinite(r.bend) && Number.isFinite(r.stripX)), '既有 bend/stripX 输出未破坏');
const half = bendCycle(BENDER.idle.gaugeDur / 2, BENDER.idle);
ok(Math.abs(half.gaugeX - BENDER.idle.gaugeTravel) < 1e-3, `半周期到最大行程(${half.gaugeX})`);
const zero = bendCycle(0, BENDER.idle);
ok(zero.gaugeX === 0, '起点行程 0');
ok(bendCycle(-5, BENDER.idle).gaugeX >= 0, '负时间输入不产生负行程');
const degen = bendCycle(7, { cycleDur: NaN, bendMax: -1, gaugeDur: 0, gaugeTravel: -3 });
ok(Number.isFinite(degen.gaugeX) && degen.gaugeX >= 0, '退化配置回退默认值(无 NaN)');

console.log('④ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/frame-bender.js', 'utf8');
ok(src.includes('addGauge'), 'frame-bender.js 含定尺挡料建模');
ok(src.includes('addOutrig'), 'frame-bender.js 含下料托架建模');
ok(src.includes('挡料架') && src.includes('双丝杆') && src.includes('行程开关'), '挡料件建模齐备(挡料架/丝杆/行程开关)');
ok(src.includes('矩形管架') && src.includes('圆钢滚轮') && src.includes('行走轮'), '托架件建模齐备(管架/滚轮/行走轮)');
ok(src.includes('gaugeSlide: gauge.slide'), '入口 joints 暴露 gaugeSlide');
ok(src.includes('outrigRolls: outrig.rolls'), '入口 joints 暴露 outrigRolls');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/main.js', 'utf8').includes('j.gaugeSlide.position.x'), 'main.js 已驱动挡料架定尺');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('gauge: {'), 'config 含 gauge 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('outrig: {'), 'config 含 outrig 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
