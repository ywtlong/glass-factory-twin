// 丁基胶涂布机冒烟测试(T-103,纯配置契约 + 节拍纯函数零 THREE):node scripts/test-butyl-coater.mjs
// 验证:① BUTYLCOAT 配置契约(落位/台高等高/待涂铝框+丁基胶条/涂布龙门/热熔胶箱 130℃/
//         排烟罩/电控柜/涂布节拍)
//      ② 站序连续性:铝框装配台东端(-38.2)→ 涂布机西端(-37.4)留 0.8m 转运间距、
//         涂布机东端(-35.0)→ 合片压合机西端(-34)留 1.0m 间距(均不侵入相邻设备)——
//         中空线站序补全 = 除膜→清洗→灯检→铝框装配→丁基胶涂布→合片压合→翻转→打胶→输出固化
//      ③ butylCycle 纯函数:矩形四边轨迹端点/路径界内/枪头切线朝向/非法配置防御零 NaN
//      ④ A1 残余(2026-11-07):涂胶速度参数对照 + **弧长参数化真匀速**判据(M5 可证伪)
//         官方 0~22 m/min 可调(五源互证);旧四段等时长实现长边 52.1/短边 37.1 m/min
//         与"匀速"矛盾 → 改为按弧长分配相位,四段线速度恒等。
import fs from 'node:fs';
import { BUTYLCOAT, SPACER, IGPRESS } from '../src/config/equipment-config.js';
import { butylCycle, butylTrack } from '../src/factory/equipment/butyl-coater.js';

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

console.log('③ butylCycle 纯函数(胶枪头绕框四边矩形轨迹·弧长参数化匀速涂布)');
const halfX = work.len / 2 + idle.gunOffset;
const halfZ = work.wid / 2 + idle.gunOffset;
const cfg = { cycleDur: idle.cycleDur, halfX, halfZ };
const tr = butylTrack(cfg);
const T = tr.cycleDur;
const dlt = T * 1e-6; // 拐角两侧取样偏移(避开边界浮点歧义)
const nearPos = (r, x, z) => near(r.px, x, 1e-4) && near(r.pz, z, 1e-4);
const r0 = butylCycle(0, cfg);
ok(near(r0.phase, 0), `t=0 相位 0(实际 ${r0.phase})`);
ok(nearPos(r0, -halfX, -halfZ), `起点底边西端 (${r0.px.toFixed(4)}, ${r0.pz.toFixed(4)})`);
// 拐角时刻由**累计弧长/周长**派生(单一事实源),不再用等时段 1/4、1/2、3/4
ok(near(tr.cornerPh[0], 2 * halfX / tr.perimeter) && near(tr.cornerPh[1], 0.5)
  && near(tr.cornerPh[2], (4 * halfX + 2 * halfZ) / tr.perimeter),
  `拐角相位由弧长派生 [${tr.cornerPh.slice(0, 3).map((v) => v.toFixed(4)).join(', ')}](旧等时段为 0.25/0.5/0.75)`);
const c1 = tr.cornerPh[0] * T;
const c2 = tr.cornerPh[1] * T;
const c3 = tr.cornerPh[2] * T;
// 每个拐角**两侧**都验:位置连续 + 朝向按新段切换(强度高于旧版单侧断言)
const before1 = butylCycle(c1 - dlt, cfg);
const after1 = butylCycle(c1 + dlt, cfg);
ok(nearPos(before1, halfX, -halfZ) && near(before1.ry, Math.PI / 2), `底边东端前:底边沿 +X,ry=π/2`);
ok(nearPos(after1, halfX, -halfZ) && near(after1.ry, 0), `底边东端后:转入右边沿 +Z,ry=0`);
const before2 = butylCycle(c2 - dlt, cfg);
const after2 = butylCycle(c2 + dlt, cfg);
ok(nearPos(before2, halfX, halfZ) && near(before2.ry, 0), `右上角前:右边沿 +Z,ry=0`);
ok(nearPos(after2, halfX, halfZ) && near(after2.ry, -Math.PI / 2), `右上角后:转入顶边沿 -X,ry=-π/2`);
const before3 = butylCycle(c3 - dlt, cfg);
const after3 = butylCycle(c3 + dlt, cfg);
ok(nearPos(before3, -halfX, halfZ) && near(before3.ry, -Math.PI / 2), `左上角前:顶边沿 -X,ry=-π/2`);
ok(nearPos(after3, -halfX, halfZ) && near(after3.ry, Math.PI), `左上角后:转入左边沿 -Z,ry=π`);
const rEnd = butylCycle(T - dlt, cfg);
ok(nearPos(rEnd, -halfX, -halfZ), `一圈末端回到起点 (${rEnd.px.toFixed(4)}, ${rEnd.pz.toFixed(4)})(轨迹闭合)`);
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
const pA = butylCycle(idle.cycleDur * 0.3, cfg).phase;
const pB = butylCycle(idle.cycleDur * 0.45, cfg).phase;
ok(pB > pA, `匀速涂布:相位 0.3→0.45 递增(${pA} → ${pB})`);

console.log('④ A1 残余:涂胶速度参数对照 + 弧长匀速可证伪判据(M5/M2)');
// M1 参数对照断言(非仅存在性):官方区间 + 五源出处 + 有意偏离声明
const sp = BUTYLCOAT.spec;
ok(sp.coatSpeedMinMPerMin === 0 && sp.coatSpeedMaxMPerMin === 22,
  `官方涂胶速度区间登记 ${sp.coatSpeedMinMPerMin}~${sp.coatSpeedMaxMPerMin} m/min(五源互证,订正原 10~22 无出处下界)`);
const srcCount = ['贝佳', '麦克玛', '天翔', '明达', '昌盛'].filter((v) => sp.coatSpeedSource.includes(v)).length;
ok(srcCount === 5, `出处可追溯:5 家独立厂商参数页(实际 ${srcCount})`);
ok(/演示压缩/.test(sp.coatSpeedDemoNote) && /不上面板|不作为真值/.test(sp.coatSpeedDemoNote),
  '有意偏离已如实声明:演示压缩 + 不得把演示口径挂面板当真值(A4 第 7 轮纪律)');
// M5 可证伪判据:四段各自内部线速度恒等 = 周长/T(误差 < 1e-9)
const segSpeeds = [];
for (let k = 0; k < 4; k++) {
  const t0 = (k === 0 ? 0 : tr.cornerPh[k - 1]) * T;
  const t1 = tr.cornerPh[k] * T;
  const p0 = butylCycle(t0 + (t1 - t0) * 0.25, cfg);
  const p1 = butylCycle(t0 + (t1 - t0) * 0.75, cfg);
  segSpeeds.push(Math.hypot(p1.px - p0.px, p1.pz - p0.pz) / ((t1 - t0) * 0.5));
}
const uniform = segSpeeds.every((v) => Math.abs(v - tr.speedMs) < 1e-9)
  && Math.max(...segSpeeds) - Math.min(...segSpeeds) < 1e-9;
ok(uniform, `四段线速度恒等 ${segSpeeds.map((v) => v.toFixed(6)).join('/')} m/s = 周长/T ${tr.speedMs.toFixed(6)}(差 ${(Math.max(...segSpeeds) - Math.min(...segSpeeds)).toExponential(2)})`);
ok(near(tr.perimeter, 4 * (halfX + halfZ)) && near(tr.speedMs, tr.perimeter / T),
  `周长 ${tr.perimeter.toFixed(3)}m / ${T}s → ${tr.speedMPerMin.toFixed(2)} m/min(单一事实源派生)`);
// M2 证伪对照:复刻旧"四段等时长"实现 → 长边/短边速度必然不等,证明本节判据能抓出旧缺陷
const oldLong = (2 * halfX / (T / 4)) * 60;
const oldShort = (2 * halfZ / (T / 4)) * 60;
ok(Math.abs(oldLong - oldShort) > 10,
  `证伪对照:旧等时长实现长边 ${oldLong.toFixed(1)} ≠ 短边 ${oldShort.toFixed(1)} m/min(差 ${(oldLong - oldShort).toFixed(1)},判据可抓出缺陷)`);
ok(Math.abs(segSpeeds[0] * 60 - segSpeeds[1] * 60) < 1e-9,
  '新实现长边/短边线速度之差 = 0(旧缺陷已消除)');
// 演示工作点属有意偏离:高于官方上限但不得冒充符合,也不得面板化
ok(tr.speedMPerMin > sp.coatSpeedMaxMPerMin && tr.speedMPerMin > 40 && tr.speedMPerMin < 50,
  `演示线速 ${tr.speedMPerMin.toFixed(2)} m/min > 官方上限 ${sp.coatSpeedMaxMPerMin}(有意偏离,约 ${(tr.speedMPerMin / sp.coatSpeedMaxMPerMin).toFixed(2)}×)`);
const mainSrc = fs.readFileSync('src/main.js', 'utf8');
const butylBlock = mainSrc.slice(mainSrc.indexOf('butylcoat: { active: true'), mainSrc.indexOf('molsieve: { active: true'));
ok(!/coatSpeed|涂胶速度/.test(butylBlock), '采集器未把演示线速挂上监控面板(防把演示口径当真值)');
const monSrc = fs.readFileSync('src/data/device-monitor.js', 'utf8');
const monButyl = monSrc.slice(monSrc.indexOf('butylcoat: {'), monSrc.indexOf('molsieve: {'));
ok(!/coatSpeed|涂胶速度/.test(monButyl), '面板 butylcoat 段未新增涂胶速度行(零面板改动)');

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
