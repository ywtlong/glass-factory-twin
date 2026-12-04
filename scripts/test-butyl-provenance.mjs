// 丁基胶涂布机 MP-13 冒烟测试(U-13 溯源 §3.2#13,纯逻辑零 THREE):
// node scripts/test-butyl-provenance.mjs
import fs from 'fs';
import { BUTYLCOAT } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-13 涂布头双轮组配置');
const rd = BUTYLCOAT.gun.roll;
ok(rd && rd.pressR > rd.formR, `双轮直径差异(挤压轮 ${rd.pressR} > 成型轮 ${rd.formR})`);
ok(rd.gap >= 0.006 && rd.gap <= 0.02, `轮距 ${rd.gap * 1000}mm 落在官方可调区 6~20mm`);
ok(rd.len > 0.02, `轮长 ${rd.len}(沿 Z)`);
ok(rd.wheelR > rd.wheelHubR, `调节手轮有效(轮缘 ${rd.wheelR}/轮毂 ${rd.wheelHubR})`);
ok(rd.screwR > 0 && rd.screwH > 0, '调整螺钉有效(流量微调)');
ok(rd.roller !== rd.color, '双轮与头座异色(合金钢 vs 不锈钢)');

console.log('② MP-13 胶缸同轴挤胶/加热件配置');
const m = BUTYLCOAT.melter;
ok(m.cylR > 0 && m.cylH > 0, `液压缸有效(r=${m.cylR}, h=${m.cylH})`);
ok(m.pistonR > 0 && m.pistonR < m.cylR, '挤胶活塞杆细于缸体(同轴)');
ok(m.valveR > 0, '缸顶排气阀有效');
ok(m.rodR > 0 && m.rodH > 0.1, '加热棒 ×2 有效');
ok(m.bandR > m.drumR && m.bandH > 0, `加热盘环径 ${m.bandR} 包住胶缸 ${m.drumR}`);
ok(m.hot === 0xd9602a, '加热件暖橙配色(与产线电热件同族)');

console.log('③ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/butyl-coater.js', 'utf8');
ok(src.includes('挤压轮') && src.includes('成型轮'), '双涂布轮建模齐备');
ok(src.includes('轮距调节手轮'), '轮距调节手轮建模');
ok(src.includes('调整螺钉') || src.includes('流量'), '调整螺钉/流量微调建模');
ok(src.includes('同轴'), '注释登记液压缸同轴安装');
ok(src.includes('gunRollers: gun.rollers'), '入口 joints 暴露 gunRollers');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/main.js', 'utf8').includes('j.gunRollers'), 'main.js 已驱动双轮滚动');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('roll: {'), 'config 含 gun.roll 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
