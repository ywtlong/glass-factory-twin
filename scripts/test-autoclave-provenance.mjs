// 高压釜 MP-07 冒烟测试(U-13 溯源 §3.1#7,纯逻辑零 THREE):
// node scripts/test-autoclave-provenance.mjs
import fs from 'fs';
import { AUTOCLAVE } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-07 釜尾双安全阀配置');
const sv = AUTOCLAVE.safetyValve;
ok(sv && Array.isArray(sv.zs) && sv.zs.length === 2, `双安全阀(实际 ${sv ? sv.zs.length : 0})`);
ok(sv.bodyR > 0 && sv.bodyH > 0, `阀体几何有效(r=${sv.bodyR}, h=${sv.bodyH})`);
ok(sv.hoodLen > 0.3, `消音管长 ${sv.hoodLen}(侧向排压降噪)`);
ok(sv.x > 0 && Math.abs(sv.x) < AUTOCLAVE.vessel.len / 2 + 0.5, `阀位在罐尾段(x=${sv.x})`);

console.log('② MP-07 圆盘温度记录仪配置');
const cr = AUTOCLAVE.chartRecorder;
ok(cr && cr.diskR > 0.1, `记录纸圆盘半径 ${cr.diskR}`);
ok(cr.postH > 0.8 && cr.postH < 1.6, `立柱高 ${cr.postH}(立视可读)`);
ok(cr.pen === 0xd54b3a, `记录笔臂红色(与压力表针同族)`);
ok(cr.z > AUTOCLAVE.vessel.r * 0.5, `落位罐体南侧外(z=${cr.z},不穿罐)`);

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/autoclave.js', 'utf8');
ok(src.includes('addSafetyValves'), 'autoclave.js 含安全阀组建模');
ok(src.includes('addChartRecorder'), 'autoclave.js 含记录仪建模');
ok(src.includes('chartPen'), '入口 joints 暴露 chartPen');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('safetyValve: {'), 'config 含 safetyValve 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('chartRecorder: {'), 'config 含 chartRecorder 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
