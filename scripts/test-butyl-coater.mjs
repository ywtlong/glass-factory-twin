// 丁基胶涂布机冒烟测试(T-103,纯配置契约 + 节拍纯函数零 THREE):node scripts/test-butyl-coater.mjs
// 验证:① BUTYLCOAT 配置契约(落位/台高等高/待涂铝框+丁基胶条/涂布龙门/热熔胶箱 130℃/
//         排烟罩/电控柜/涂布节拍)
//      ② 站序连续性:铝框装配台东端(-38.2)→ 涂布机西端(-37.4)留 0.8m 转运间距、
//         涂布机东端(-35.0)→ 合片压合机西端(-34)留 1.0m 间距(均不侵入相邻设备)——
//         中空线站序补全 = 除膜→清洗→灯检→铝框装配→丁基胶涂布→合片压合→翻转→打胶→输出固化
//      ③ butylCycle 纯函数:矩形四边轨迹端点/路径界内/枪头切线朝向/非法配置防御零 NaN
import { BUTYLCOAT, SPACER, IGPRESS } from '../src/config/equipment-config.js';
import { butylCycle } from '../src/factory/equipment/butyl-coater.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① BUTYLCOAT 配置契约');
const { pos, frame, work, gantry, melter, hood, cabinet, idle } = BUTYLCOAT;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -36.2 && pos.z === 26, `落位中空线西段转运空档 x=-36.2 z=26(实际 ${pos.x},${pos.z})`);
ok(frame.topY === 0.92, `台面高 0.92m 与全线等高流转(实际 ${frame.topY})`);
ok(frame.len > 0 && frame.len < 3.2, `台长 ${frame.len}m(紧凑机身,不侵占合片压合机)`);
ok(frame.wid === 1.8, `台宽 1.8m 与全线同宽(实际 ${frame.wid})`);
ok(work.len > 0 && work.wid > 0 && work.len < frame.len, `待涂铝框 ${work.len}×${work.wid}m 小于台面(不越台)`);
ok(work.bar > 0 && work.h > 0 && typeof work.color === 'number' && typeof work.corner === 'number', `铝框条宽 ${work.bar}m/高 ${work.h}m/铝合金+角码材质配置正`);
ok(typeof work.butyl === 'number' && work.butylW > 0, `丁基胶条(黑色带状胶条,宽 ${work.butylW}m)配置正(第一道密封)`);
ok(gantry.postH > 1 && gantry.postH < 2.5 && gantry.gunY > frame.topY, `涂布龙门高 ${gantry.postH}m,枪头中心高 ${gantry.gunY}m 高于台面(龙门跨台涂布)`);
ok(melter.w > 0 && melter.h > 0 && melter.d > 0, `热熔胶箱 ${melter.w}×${melter.h}×${melter.d}m 配置正`);
ok(typeof melter.lamp === 'number', `加热指示灯(琥珀色 ${'0x' + melter.lamp.toString(16)})配置正(130℃ 熔融加热)`);
ok(hood.len > work.len && hood.wid > work.wid, `排烟罩 ${hood.len}×${hood.wid}m 覆盖涂布区(废气收集不遗漏)`);
ok(hood.y > gantry.gunY, `排烟罩下沿 ${hood.y}m 高于枪头中心 ${gantry.gunY}m(不遮挡涂布视线)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `电控柜三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(idle.cycleDur > 0 && idle.cycleDur < 20 && idle.gunOffset > 0, `涂布节拍:一圈 ${idle.cycleDur}s 匀速(与合片/打胶同量级)+ 枪嘴贴框偏置 ${idle.gunOffset}m`);

console.log('② 站序连续性(铝框装配 → 丁基胶涂布 → 合片压合)');
const spacerEast = SPACER.pos.x + SPACER.table.len / 2; // 装配台东端 = -39.5 + 1.3 = -38.2
const pressWest = IGPRESS.pos.x - IGPRESS.frame.len / 2; // 合片机西端 = -32.5 - 1.6 = -34.1
const west = pos.x - frame.len / 2; // 涂布机西端
const east = pos.x + frame.len / 2; // 涂布机东端
ok(near(west - spacerEast, 0.8, 0.05), `涂布机西端 ${west.toFixed(2)} 距装配台东端 ${spacerEast} 留 ${(west - spacerEast).toFixed(2)}m 转运衔接(铝框转运操作位)`);
ok(west >= spacerEast + 0.3 && east <= pressWest - 0.3, `涂布机 [${west.toFixed(2)}, ${east.toFixed(2)}] 落于装配台东端 ${spacerEast} 与合片机西端 ${pressWest} 之间(两侧各留 ≥0.3m 转运间距,不侵入相邻设备)`);
ok(pressWest - east >= 0.5, `涂布机东端 ${east.toFixed(2)} → 合片机西端 ${pressWest} 留 ${(pressWest - east).toFixed(2)}m(涂布完成送合片的转运间距)`);
ok(pos.z === SPACER.pos.z && pos.z === IGPRESS.pos.z, `与装配台/合片机同 Z 线 z=${pos.z}(全线等高流转,工艺流向沿 X 向东)`);

console.log('③ butylCycle 纯函数(胶枪头绕框四边矩形轨迹匀速涂布)');
const halfX = work.len / 2 + idle.gunOffset;
const halfZ = work.wid / 2 + idle.gunOffset;
const cfg = { cycleDur: idle.cycleDur, halfX, halfZ };
const r0 = butylCycle(0, cfg);
ok(near(r0.phase, 0), `t=0 相位 0(实际 ${r0.phase})`);
ok(near(r0.px, -halfX) && near(r0.pz, -halfZ), `起点底边西端 (${r0.px}, ${r0.pz}) = 轨迹 (-${halfX}, -${halfZ})`);
const r1 = butylCycle(idle.cycleDur / 4, cfg);
ok(near(r1.px, halfX) && near(r1.pz, -halfZ), `t=cycleDur/4 底边东端 (${r1.px}, ${r1.pz})(实际半长 ${halfX})`);
ok(near(r1.ry, Math.PI / 2), `底边沿 +X 行进,枪头朝向 ry=π/2(实际 ${r1.ry.toFixed(4)})`);
const r2 = butylCycle(idle.cycleDur / 2, cfg);
ok(near(r2.px, halfX) && near(r2.pz, halfZ), `t=cycleDur/2 右上角 (${r2.px}, ${r2.pz})`);
ok(near(r2.ry, -Math.PI / 2), `进入顶边沿 -X 行进,枪头朝向 ry=-π/2(实际 ${r2.ry.toFixed(4)})`);
const r3 = butylCycle(idle.cycleDur * 3 / 4, cfg);
ok(near(r3.px, -halfX) && near(r3.pz, halfZ), `t=3/4cycleDur 左上角 (${r3.px}, ${r3.pz})`);
ok(near(r3.ry, Math.PI), `进入左边沿 -Z 行进,枪头朝向 ry=π(实际 ${r3.ry.toFixed(4)})`);
// 全周期路径界内 + 无 NaN(100 步网格采样)
let inBound = true;
let nanFree = true;
let sawLeft = false;
for (let i = 0; i <= 100; i++) {
  const t = (idle.cycleDur * i) / 100;
  const r = butylCycle(t, cfg);
  if (!(Number.isFinite(r.px) && Number.isFinite(r.pz) && Number.isFinite(r.ry) && Number.isFinite(r.phase))) nanFree = false;
  if (Math.abs(r.px) > halfX + 1e-6 || Math.abs(r.pz) > halfZ + 1e-6) inBound = false;
  if (near(r.ry, Math.PI) && near(r.px, -halfX)) sawLeft = true;
}
ok(inBound, `100 步采样枪头全程 |px|≤${halfX} 且 |pz|≤${halfZ}(不越铝框外沿)`);
ok(nanFree, '100 步采样无 NaN(相位/坐标/朝向均有限)');
ok(sawLeft, `左边沿沿 -Z 行进,枪头朝向 ry=π(四边切线朝向齐全)`);
// 非法配置防御(退化回退默认,零 NaN)
const bad = butylCycle(3, { cycleDur: 0, halfX: -1, halfZ: NaN });
ok(Number.isFinite(bad.px) && Number.isFinite(bad.pz) && Number.isFinite(bad.ry), `非法配置(cycleDur=0/halfX=-1/halfZ=NaN)回退默认且零 NaN(实际 px=${bad.px},pz=${bad.pz})`);
const neg = butylCycle(-2, cfg);
ok(neg.phase >= 0 && neg.phase < 1 && Number.isFinite(neg.px), `负时间 t=-2 相位归一 0..1(实际 ${neg.phase})`);
const noCfg = butylCycle(5, null);
ok(Number.isFinite(noCfg.px) && Number.isFinite(noCfg.pz), `缺省配置(null)回退默认且零 NaN`);
// 相位单调性(匀速涂布:0.25→0.5 之间相位递增)
const pA = butylCycle(idle.cycleDur * 0.3, cfg).phase;
const pB = butylCycle(idle.cycleDur * 0.45, cfg).phase;
ok(pB > pA, `匀速涂布:相位 0.3→0.45 递增(${pA} → ${pB})`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
