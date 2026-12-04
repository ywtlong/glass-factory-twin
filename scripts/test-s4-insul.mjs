// S4 · L2 结构修正 ③ 中空线西半段 world-model 旁路修复 —— 纯逻辑冒烟(node 可跑,零 THREE)
// 校验:insulPath 起点改除膜机(8 站全线);站锚 = 设备 pos 单一事实源;transferPaths
//   自线首沿全线东行(不旁路西半段);buildRoute 停留标记 = 加工工位 + 末站;物理过桥③
//   与智能连线④ 进线点同步至线首;linePose 连续且落点正确。
import { SIM } from '../src/config/simulation-config.js';
import { DEEDGE, VWASH, IGLIGHT, SPACER, BUTYLCOAT, IGPRESS, IGFLIP, GLUE } from '../src/config/equipment-config.js';
import { BRIDGES, SMARTLINE } from '../src/config/factory-layout.js';
import { transferPaths, buildRoute } from '../src/simulation/world-model.js';
import { linePose } from '../src/simulation/line-anim.js';

let pass = 0, fail = 0;
const ok = (c, m) => {
  if (c) { pass++; console.log(`  ✓ ${m}`); }
  else { fail++; console.error(`  ✗ ${m}`); }
};
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

console.log('— S4 ③ insulPath 起点改除膜机(全线 8 站)—');
const seq = SIM.lines.insulPath;
ok(Array.isArray(seq) && seq.length === 8, `中空线站序 = 8 站(实际 ${Array.isArray(seq) ? seq.length : 'n/a'})`);
ok(seq[0] === 'defilm', `站序起点 = 除膜机 defilm(实际 ${seq[0]})`);
ok(seq[seq.length - 1] === 'glue', `站序终点 = 打胶机 glue(实际 ${seq[seq.length - 1]})`);
ok(seq.includes('vwash') && seq.includes('iglight') && seq.includes('spacer') && seq.includes('butylcoat') && seq.includes('igflip'),
  '西半段工位(立洗/灯检/铝框装配/丁基胶/翻转)全部在站序中');

console.log('— S4 ③ 站锚 = 设备 pos(单一事实源)—');
const a = SIM.lines.anchors;
const pairs = [
  ['defilm', DEEDGE], ['vwash', VWASH], ['iglight', IGLIGHT], ['spacer', SPACER],
  ['butylcoat', BUTYLCOAT], ['igpress', IGPRESS], ['igflip', IGFLIP], ['glue', GLUE],
];
for (const [k, eq] of pairs) {
  ok(a[k] && near(a[k].x, eq.pos.x, 1e-6) && near(a[k].z, eq.pos.z, 1e-6),
    `锚 ${k} = ${eq.pos.x},${eq.pos.z}(与设备 pos 一致)`);
}

console.log('— S4 ③ transferPaths 自线首沿全线东行(不旁路)—');
const insul = transferPaths(SIM).INSULATING;
ok(insul.length === 8, `中空转运路径 8 点(实际 ${insul.length})`);
ok(near(insul[0].x, a.defilm.x) && near(insul[0].z, a.defilm.z), `路径起点 = 线首除膜机(${insul[0].x},${insul[0].z})`);
ok(near(insul[insul.length - 1].x, a.glue.x), `路径终点 = 打胶机(${insul[insul.length - 1].x})`);
ok(insul.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)), '路径坐标全有限(无 NaN)');
ok(insul.every((p) => near(p.z, 26)), '路径全线落在 z=26 线体轴(无横跨旁路)');
for (const [k] of pairs) {
  ok(insul.some((p) => near(p.x, a[k].x)), `站锚 ${k} 在路径上(西半段工位不被旁路)`);
}
// 关键:路径不再自钢化下片台出口(temperExit)直接拐入中段
ok(!insul.some((p) => near(p.z, SIM.lines.temperExit.z, 1e-6)),
  '路径不含 temperExit 走廊(z=28.8)横跨点(原旁路形态已消除)');

console.log('— A2 第 5 轮 buildRoute 停留标记 = 全线 8 站(时序化后每站均 dwell)—');
const rIns = buildRoute('INSULATING', SIM);
ok(rIns.pts.length === 8, `中空路径 8 点(实际 ${rIns.pts.length})`);
ok(rIns.marks.length === 8 && rIns.marks[0].key === 'defilm' && rIns.marks[7].key === 'glue',
  `中空停留标记 = 全线 8 站(实际 ${rIns.marks.map((m) => m.key).join('+')})`);
ok(rIns.marks.every((m, i) => m.idx === i), `标记下标与路径对齐(0..7;实际 ${rIns.marks.map((m) => m.idx).join(',')})`);
const rLam = buildRoute('LAMINATING', SIM);
ok(rLam.marks.length >= 2 && rLam.marks[rLam.marks.length - 1].key === 'autoclave',
  '夹胶停留标记恒含末站(高压釜,确保玻璃抵达线尾)');

console.log('— S4 ③ 物理过桥③ / 智能连线④ 进线点同步线首 —');
const ig = BRIDGES.find((b) => b.id === 'bridge-temp-ig');
const igEnd = ig.points[ig.points.length - 1];
ok(near(igEnd.x, a.defilm.x - DEEDGE.frame.len / 2, 0.01) && near(igEnd.z, a.defilm.z, 0.01),
  `钢化→中空桥终点 = 线首除膜机西端入料面(${igEnd.x},${igEnd.z})(U-17:端面接驳,机身中心 ${a.defilm.x})`);
const legIg = SMARTLINE.legs[3];
const legEnd = legIg[legIg.length - 1];
ok(near(legEnd.x, a.defilm.x - DEEDGE.frame.len / 2, 0.01) && near(legEnd.z, a.defilm.z, 0.01),
  `智能连线④ 终点 = 线首除膜机西端入料面(${legEnd.x},${legEnd.z})(随桥③改道)`);

console.log('— S4 ③ linePose 连续性与落点 —');
const p0 = linePose('INSULATING', 0, SIM);
ok(p0 && p0.phase === 'arrive' && near(p0.x, a.defilm.x) && near(p0.z, a.defilm.z),
  `t=0 上料滑移起点 = 线首除膜机(${p0 && p0.x},${p0 && p0.z})`);
const pd = linePose('INSULATING', 12, SIM); // A2 第 5 轮:igpress dwell 9.8~14.6s
ok(pd && pd.station === 'igpress' && pd.phase === 'dwell', `t=12 在合片压合(dwell,实际 ${pd && pd.station})`);
const pe = linePose('INSULATING', 999, SIM);
ok(pe && pe.station === 'glue' && near(pe.x, a.glue.x), `末段停在打胶机(${pe && pe.x})`);
let prev = null, maxJump = 0;
for (let t = 0; t <= 24; t += 0.05) {
  const q = linePose('INSULATING', t, SIM);
  if (prev) maxJump = Math.max(maxJump, Math.hypot(q.x - prev.x, q.z - prev.z));
  prev = q;
}
ok(maxJump < 3.0, `中空全程最大单帧跳变 ${maxJump.toFixed(3)}m < 3m(无瞬移)`);

console.log('---');
console.log(`test-s4-insul: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
