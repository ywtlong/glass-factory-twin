// T-096 激光打码台冒烟测试(node 直跑):配置契约 + markCycle 打码节拍纯函数
// 用法:node scripts/test-laser-marker.mjs(纯逻辑零 THREE,无需构建)
import { LASERMARK } from '../src/config/equipment-config.js';
import { markCycle } from '../src/factory/equipment/laser-marker.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① LASERMARK 配置契约(落位/等高/节拍参数齐备)');
ok(LASERMARK && LASERMARK.pos, 'LASERMARK 配置段存在');
ok(LASERMARK.pos.x === -31.5 && LASERMARK.pos.z === -14, `落位切割机东侧、掰片台前 x=-31.5,z=-14(实际 ${LASERMARK.pos.x},${LASERMARK.pos.z})`);
ok(Math.abs(LASERMARK.frame.topY - 0.92) < 1e-9, `工作高度 topY=0.92 与切割线等高(实际 ${LASERMARK.frame.topY})`);
ok(LASERMARK.gantry && LASERMARK.gantry.colH > 1, `龙门架参数齐备(colH=${LASERMARK.gantry.colH})`);
ok(LASERMARK.head && LASERMARK.head.beam && LASERMARK.head.beam.color === 0x46e08a, `激光打标头 + 绿色光束参数齐备`);
ok(LASERMARK.cabinet && LASERMARK.sheet && LASERMARK.sheet.code, `发生器柜 + 待打码玻璃(带 2D 点阵)参数齐备`);
ok(Number.isFinite(LASERMARK.idle.cycleDur) && LASERMARK.idle.cycleDur > 0, `节拍周期 cycleDur>0(实际 ${LASERMARK.idle.cycleDur})`);

console.log('② markCycle 打码节拍纯函数(扫描往返 + 光束点亮)');
// 扫描位在 [0,1] 界内,相位推进
const c0 = markCycle(0);
ok(c0.scan >= 0 && c0.scan <= 1, `扫描位 0..1 界内(t=0 → ${c0.scan})`);
const c1 = markCycle(1.5);
ok(c1.scan >= 0 && c1.scan <= 1, `扫描位 0..1 界内(t=1.5 → ${c1.scan})`);
const c2 = markCycle(2.9);
ok(c2.phase > 0.95 || c2.phase < 0.05, `相位循环推进(t=2.9 → ${c2.phase})`);
// 扫描覆盖全幅:一个周期内 scan 应有接近 0 与接近 1 的采样点(往返全行程)
let minS = 1, maxS = 0;
for (let i = 0; i <= 60; i++) {
  const s = markCycle(i * 3 / 60).scan;
  if (s < minS) minS = s;
  if (s > maxS) maxS = s;
}
ok(maxS - minS > 0.8, `扫描覆盖全幅(min=${minS.toFixed(3)}, max=${maxS.toFixed(3)})`);
// 光束点亮:扫描段(ph<=beamF)点亮,间隙熄灭;至少出现 0 与 1 两种状态
let has0 = false, has1 = false;
for (let i = 0; i <= 60; i++) {
  const b = markCycle(i * 3 / 60).beam;
  if (b === 0) has0 = true;
  if (b === 1) has1 = true;
}
ok(has0 && has1, `光束有点亮与熄灭两种状态(刻码/间隙交替)`);
// 非法配置防御:cycleDur 非有限 → 回退默认周期,不产生 NaN
const bad = markCycle(1, { cycleDur: 0 });
ok(Number.isFinite(bad.scan) && Number.isFinite(bad.phase), `cycleDur=0 回退默认周期零 NaN(scan=${bad.scan})`);
const bad2 = markCycle(1, { cycleDur: Number.NaN });
ok(Number.isFinite(bad2.scan) && Number.isFinite(bad2.phase), `cycleDur=NaN 回退默认周期零 NaN(scan=${bad2.scan})`);
const bad3 = markCycle(Number.NaN);
ok(Number.isFinite(bad3.scan) && Number.isFinite(bad3.phase), `t=NaN 零 NaN(scan=${bad3.scan})`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
