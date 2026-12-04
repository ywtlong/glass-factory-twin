// AGV MP-17 冒烟测试(U-13 溯源 §3.2#17,纯逻辑零 THREE):
// node scripts/test-agv-provenance.mjs
import fs from 'fs';
import { AGV } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-17 货叉间距调节丝杠配置');
const sp = AGV.spacing;
ok(sp && sp.screwR > 0, `丝杠半径 ${sp.screwR}`);
ok(sp.guideR > 0 && sp.guideR < sp.screwR, '双导杆细于丝杠(导向件)');
ok(sp.span > AGV.fork.tineZ * 2, `丝杠跨距 ${sp.span} > 双叉跨距 ${(AGV.fork.tineZ * 2).toFixed(2)}(覆盖两叉根部)`);
ok(sp.motorW > 0 && sp.motorH > 0, '驱动电机有效');
ok(sp.nutW > 0 && sp.nutH > 0, '螺母滑块有效');
ok(sp.nut === 0x2c3542, '螺母滑块深钢灰');
const sid = AGV.spacingIdle;
ok(sid && sid.adjustDur > 5 && sid.adjustAmp > 0.02 && sid.adjustAmp < 0.12, `间距微调周期 ${sid.adjustDur}s / 幅度 ${sid.adjustAmp}(官方 570→680mm 量级)`);
ok(sid.adjustAmp / 2 < AGV.fork.tineZ, '微调幅度不使双叉重叠');

console.log('② MP-17 车载警示灯条配置');
const b = AGV.beacon;
ok(b && b.barLen > 0.3, `灯条长 ${b.barLen}(顶置横置)`);
ok(b.lensN >= 4, `灯段 ${b.lensN} 只(琥珀/蓝交替)`);
ok(b.amber === 0xe0b53a && b.blue === 0x3f7fd6, '琥珀/蓝灯色(前向蓝点同族)');
ok(b.rear === 0xd54b3a, '车尾红色倒车灯');
ok(b.rearX < 0, `倒车灯位于车尾(x=${b.rearX} < 0)`);
ok(b.x > 0 && b.x < AGV.body.len / 2, `灯条位于车体范围内(x=${b.x})`);

// A1-2b(U-14 真实性参数对齐):货叉外距须覆盖官方 570/680 mm 两档
console.log('③ A1-2b 官方参数对照:货叉外距 570/680mm');
const fk = AGV.fork;
const fspec = fk.spec;
ok(fspec && fspec.outsideMinMm === 570 && fspec.outsideMaxMm === 680, '官方外距规格登记为 570/680mm(含出处 Global AGV L12)');
const amp = AGV.spacingIdle.adjustAmp;
const outMin = 2 * (fk.tineZ - amp / 2) + (fspec ? fspec.tineW : 0.1);
const outMax = 2 * (fk.tineZ + amp / 2) + (fspec ? fspec.tineW : 0.1);
ok(outMin * 1000 <= fspec.outsideMinMm + 1 && outMax * 1000 >= fspec.outsideMaxMm - 1,
  `模型可调外距 ${(outMin * 1000).toFixed(0)}~${(outMax * 1000).toFixed(0)}mm 覆盖官方 ${fspec.outsideMinMm}/${fspec.outsideMaxMm}mm`);
ok(fk.tineZ > 0.25, `叉距中位 tineZ=${fk.tineZ}(原 0.22 → 外距仅 440mm,已对齐)`);

console.log('④ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/agv.js', 'utf8');

ok(src.includes('addForkSpacing'), 'agv.js 含货叉间距丝杠建模');
ok(src.includes('货叉间距调节丝杠'), '丝杠组命名正确');
ok(src.includes('addBeacon'), 'agv.js 含车载警示灯条建模');
ok(src.includes('车载警示灯条'), '灯条组命名正确');
ok(src.includes('const spacing = addForkSpacing(carriage, mats, f, tines)'), '丝杠组挂入叉架(随升降)');
ok(src.includes('return { carriage, loadGroup, spacing }'), 'addFork 导出 spacing');
ok(src.includes("eq.reg('forkSpacing', spacing)"), '关节登记 forkSpacing');
ok(src.includes("eq.reg('beacon', beacon)"), '关节登记 beacon');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('spacing: {'), 'config 含 spacing 段');
ok(fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('beacon: {'), 'config 含 beacon 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
