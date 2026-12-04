// 分子筛灌装机 MP-14 冒烟测试(U-13 溯源 §3.2#14,纯逻辑零 THREE):
// node scripts/test-molsieve-provenance.mjs
import fs from 'fs';
import { MOLSIEVE } from '../src/config/equipment-config.js';
import { molCycle, chainLayout } from '../src/factory/equipment/molecular-filler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-14 自动封孔机构配置');
const s = MOLSIEVE.seal;
ok(s && s.dieW > 0 && s.dieH > 0, `热模压头有效(${s.dieW}×${s.dieH})`);
ok(s.bossR > 0 && s.bossH > 0, '热模凸台(压入灌装孔)');
ok(s.cylR > 0 && s.cylH > 0, '推压气缸有效');
ok(s.rodR > 0 && s.rodH > 0, '拉杆有效');
ok(s.coilN >= 2, `电阻丝加热圈 ${s.coilN} 道`);
ok(s.tcR > 0 && s.tcH > 0.05, '热电偶传感器有效');
ok(s.potR > 0 && s.potX > 0, '胶桶旁置有效');
ok(s.x > MOLSIEVE.gun.x, `堵孔位在灌装位东侧(x=${s.x} > gun.x=${MOLSIEVE.gun.x})`);
ok(s.hot === 0xd9602a, '电阻丝暖橙配色');

console.log('② MP-14 铝条输送链配置');
const ch = MOLSIEVE.chain;
ok(ch && ch.zs.length === 2, `双排链 Z 位置 ${JSON.stringify(ch.zs)}`);
ok(ch.pitch > 0 && ch.span > ch.pitch, `链路 ${ch.span}m / 节距 ${ch.pitch}m`);
ok(ch.carrierN >= 2, `随行托块 ${ch.carrierN} 个`);
ok(ch.sprocketR > 0 && ch.sprocketT > 0, '两端链轮有效');
ok(ch.y > MOLSIEVE.work.y - 0.2 && ch.y < MOLSIEVE.work.y, `链面高 ${ch.y} 在工作台面 ${MOLSIEVE.work.y} 之下`);

console.log('③ 节拍纯函数:封孔相位与链偏移');
const outs = [0, 0.5, 0.75, 0.9, 0.98, 1.5, 5.2, -1].map((t) => molCycle(t, MOLSIEVE.idle));
ok(outs.every((o) => Number.isFinite(o.sealPress) && o.sealPress >= 0 && o.sealPress <= 1), 'sealPress 恒在 0..1 且有限');
ok(outs.every((o) => Number.isFinite(o.chainOffset)), 'chainOffset 恒有限');
const atPress = molCycle(0.85 * MOLSIEVE.idle.cycleDur, MOLSIEVE.idle); // 相位 0.85 → 保压
ok(atPress.sealPress === 1, `相位 0.85 封孔压到位(${atPress.sealPress})`);
const atIdle = molCycle(0.1 * MOLSIEVE.idle.cycleDur, MOLSIEVE.idle);
ok(atIdle.sealPress === 0, '相位 0.10 压头抬起');
ok(molCycle(0.5 * MOLSIEVE.idle.cycleDur, MOLSIEVE.idle).sealPress === 0, '灌装期压头不动作(避免干涉枪头)');

console.log('④ 链节排布纯函数');
const xs = chainLayout(1.9, 0.12, 0);
ok(xs.length === Math.floor(1.9 / 0.12), `链节数 ${xs.length}(=span/pitch 取整)`);
ok(xs.every((x) => x >= -0.95 - 1e-9 && x < 0.95), '链节坐标恒在链路范围内(闭环回卷)');
// 回卷不变量:大偏移等价于 off % span(取模后同解)
const big = 1000;
ok(
  chainLayout(1.9, 0.12, big).every((x, i) => Math.abs(x - chainLayout(1.9, 0.12, big % 1.9)[i]) < 1e-9),
  '偏移取模后与同余基准一致',
);
ok(chainLayout(0, 0.12, 0).length === 0 && chainLayout(1.9, 0, 0).length === 0, '退化配置回空数组(不产生 NaN)');

console.log('⑤ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/molecular-filler.js', 'utf8');
ok(src.includes('addSealer'), 'molecular-filler.js 含封孔机构建模');
ok(src.includes('addChain'), 'molecular-filler.js 含输送链建模');
ok(src.includes('热模压头') && src.includes('电阻丝') && src.includes('热电偶'), '封孔件建模齐备(热模/电阻丝/热电偶)');
ok(src.includes('随行托块'), '随行托块建模');
ok(src.includes('sealDie: sealer.die'), '入口 joints 暴露 sealDie');
ok(src.includes('chainLinks: chain.links'), '入口 joints 暴露 chainLinks');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/main.js', 'utf8').includes('chainLayout(span, pitch, chainOffset)'), 'main.js 已驱动链节爬行');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('seal: {'), 'config 含 seal 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('chain: {'), 'config 含 chain 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
