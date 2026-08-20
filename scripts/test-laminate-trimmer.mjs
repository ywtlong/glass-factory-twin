// 夹层玻璃修边机冒烟测试(T-155,纯配置契约 + 纯函数零 THREE):node scripts/test-laminate-trimmer.mjs
// 验证:① LAMTRIM 配置契约(落位/工作台/龙门架/刀架/旋转修边刀/台上夹层玻璃/
//          PVB 外伸/废料槽/电控柜/三色灯/颜色/节拍)
//      ② 落位合理性:夹胶线东段,高压釜(罐体 x≈41~49)以东线带末端空档,
//         界内 + 不占 AGV 车道/成品区 + 与高压釜零重叠
//      ③ trimCycle 修边节拍纯函数:两长边往复(edge 0→1 切换)/刀架 XZ 跟随/
//         旋转修边刀持续累计转角/零 NaN/非法配置防御
//      ④ LINES 站序一致性(GB/T 25000.51 信息呈现一致性):夹胶线含"修边"且
//         顺序为 高压釜 → 修边(贵玻/聚玻大课堂/宜城一致:高压釜后切除多余 PVB 膜边)
import { LAMTRIM } from '../src/config/equipment-config.js';
import { trimCycle } from '../src/factory/equipment/laminate-trimmer.js';
import { LINES } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① LAMTRIM 配置契约');
const { pos, table, gantry, head, blade, glass, scrap, cabinet, lamp, colors, idle } = LAMTRIM;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(table.len > 0 && table.wid > 0 && Number.isFinite(table.topY), `修边工作台 ${table.len}×${table.wid}m / 台面高 ${table.topY}(与辊道等高 0.92)`);
ok(gantry.h > 0 && gantry.beamY > 0 && gantry.postR > 0 && gantry.span > 0, `龙门架 立柱高 ${gantry.h} / 横梁标高 ${gantry.beamY} / 跨度 ${gantry.span}`);
ok(head.w > 0 && head.h > 0 && head.armH > 0, `修边刀架 箱体 ${head.w}×${head.h} / 刀臂下伸 ${head.armH}m(横梁 ${gantry.beamY} → 台面边 ${table.topY})`);
ok(blade.r > 0 && blade.t > 0 && blade.spin > 0, `旋转修边刀 盘径 ${blade.r * 2}m / 厚 ${blade.t} / 转速 ${blade.spin}rad/s(高速旋切 PVB)`);
ok(glass.len > 0 && glass.wid > 0 && glass.t > 0 && glass.pvbOver > 0, `台上夹层玻璃 ${glass.len}×${glass.wid}×${glass.t}m / PVB 外伸 ${glass.pvbOver}m(待修除)`);
ok(scrap.len > 0 && scrap.wid > 0 && scrap.h > 0, `废料收集槽 长 ${scrap.len}m(承接修下 PVB 膜条)`);
ok(cabinet.w > 0 && cabinet.h > 0, `线边电控柜 ${cabinet.w}×${cabinet.h}m(PLC 触摸屏 + 操作按钮)`);
ok(lamp.r > 0, `三色状态灯 r=${lamp.r}m(运行橙/待机绿/报警红)`);
ok(colors.glass === 0x6f9a68 && colors.pvb === 0xe9e3c8, `夹层玻璃绿 + PVB 米白半透(与 factory-layout product 一致)`);
ok(idle.cycleDur > 0 && idle.edgeF > 0 && idle.edgeF < 1, `修边节拍:周期 ${idle.cycleDur}s / 前 ${idle.edgeF} 修顶长边 + 后 ${1 - idle.edgeF} 修底长边`);

console.log('② 落位合理性(夹胶线东段,高压釜后修边工序)');
// 夹胶线带:x∈[12,56] z∈[20,32](LINES laminated x34 len44 w12);成品区 z∈[33,39]
ok(pos.x >= 12 && pos.x <= 56, `落位 x=${pos.x} 在夹胶线带 x∈[12,56] 内`);
ok(pos.z >= 20 && pos.z <= 32, `落位 z=${pos.z} 在夹胶线带 z∈[20,32] 内(成品区在其南 z33~39)`);
// 高压釜(AUTOCLAVE.pos x45,罐体 len8 → x41~49):修边机在其东,中心距 ≥7m
ok(pos.x - 45 >= 6.5, `修边机 x=${pos.x} 在高压釜 x=45 以东(中心距 ${(pos.x - 45).toFixed(0)}m,罐体东端 49,留 ≥1.5m 操作间隙)`);
// 不占 AGV 南主干道(z=33,净宽 ±2.6)
ok(Math.abs(pos.z - 33) > 2.6, `距南主干道 z=33 净空 ${(Math.abs(pos.z - 33)).toFixed(1)}m(不占 AGV 车道)`);
// 不越厂房净空(±60/±40)
ok(Math.abs(pos.x) <= 60 && Math.abs(pos.z) <= 40, `界内(x=${pos.x},z=${pos.z},厂房 ±60/±40)`);
// 设备西缘不侵入高压釜罐体东端
const trimWest = pos.x - table.len / 2 - gantry.postR;
ok(trimWest >= 49.0, `设备西缘 ${trimWest.toFixed(2)} ≥ 高压釜罐体东端 49(不穿模)`);

console.log('③ trimCycle 修边节拍纯函数');
let nanFree = true;
let edgeSeen = new Set();
let knifeXMin = Infinity, knifeXMax = -Infinity;
let bladePrev = 0, bladeMono = true;
let edgeSwitchSeen = false;
let prevEdge = -1;
const hx = glass.len / 2 - 0.15;
const hz = glass.wid / 2 - 0.15;
for (let i = 0; i < 900; i += 1) {
  const s = trimCycle(i * 0.01, LAMTRIM);
  if (!Number.isFinite(s.phase) || !Number.isFinite(s.knifeX) || !Number.isFinite(s.knifeZ) || !Number.isFinite(s.bladeAngle) || !Number.isFinite(s.edge)) nanFree = false;
  edgeSeen.add(s.edge);
  knifeXMin = Math.min(knifeXMin, s.knifeX);
  knifeXMax = Math.max(knifeXMax, s.knifeX);
  if (s.bladeAngle < bladePrev - 1e-6) bladeMono = false; // 持续正转累计
  bladePrev = s.bladeAngle;
  if (prevEdge !== -1 && s.edge !== prevEdge) edgeSwitchSeen = true;
  prevEdge = s.edge;
}
ok(nanFree, '900 样本零 NaN(相位/边/刀架XZ/刀转角全数值有限)');
ok(edgeSeen.size === 2 && edgeSeen.has(0) && edgeSeen.has(1), `两长边都修到(edge ∈ {0 顶长边,1 底长边},实际 ${[...edgeSeen].sort().join(',')})`);
ok(edgeSwitchSeen, '周期内顶/底长边往复切换(刀架沿两条长边往返)');
ok(Math.abs(knifeXMin + hx) < 1e-6 && Math.abs(knifeXMax - hx) < 1e-6, `刀架 X 覆盖整条长边 [${knifeXMin.toFixed(2)},${knifeXMax.toFixed(2)}] = ±${hx.toFixed(2)}(玻璃半长)`);
ok(bladeMono, '旋转修边刀累计转角持续递增(高速旋切,不回退)');
// 顶长边段(phase<edgeF):knifeZ = +hz,且 knifeX 自 -hx 增至 +hx
const topSamples = [];
for (let i = 0; i < 50; i += 1) {
  const ph = (i / 50) * idle.edgeF * 0.5; // 相位 0..edgeF/2(顶长边段内)
  const s = trimCycle(ph * idle.cycleDur, LAMTRIM); // t = 相位 × 周期(秒)
  topSamples.push(s);
}
ok(topSamples.every((s) => Math.abs(s.knifeZ - hz) < 1e-6), `顶长边段 knifeZ 恒 = +${hz.toFixed(2)}(贴玻璃 +Z 长边)`);
ok(topSamples[0].knifeX < topSamples[topSamples.length - 1].knifeX, '顶长边段刀架 X 由 -hx 向 +hx 行进(修此边)');
// 底长边段(phase>edgeF):knifeZ = -hz
const botSamples = [];
for (let i = 0; i < 50; i += 1) {
  const ph = idle.edgeF + (i / 50) * (1 - idle.edgeF) * 0.5; // 相位 edgeF..(edgeF+后段/2)(底长边段内)
  const s = trimCycle(ph * idle.cycleDur, LAMTRIM);
  botSamples.push(s);
}
ok(botSamples.every((s) => Math.abs(s.knifeZ + hz) < 1e-6), `底长边段 knifeZ 恒 = -${hz.toFixed(2)}(贴玻璃 -Z 长边)`);
// 非法配置防御
const bad = trimCycle(NaN, {});
ok(!Number.isNaN(bad.phase) && !Number.isNaN(bad.knifeX) && !Number.isNaN(bad.bladeAngle), `非法 t(NaN)→ 回退零 NaN(${JSON.stringify(bad)})`);
const badCfg = trimCycle(2.0, { idle: { cycleDur: 0, edgeF: 5 } });
ok(Number.isFinite(badCfg.phase) && badCfg.edge >= 0 && badCfg.knifeX !== undefined, `非法配置(cycleDur 0/edgeF 5)→ 回退默认零 NaN`);
const half = trimCycle(1.0, { idle: { cycleDur: 4, edgeF: 0.5 }, glass: { len: 2.6, wid: 1.9 } });
ok(Math.abs(half.phase - 0.25) < 1e-9 && half.edge === 0, `前 1/4 相位=${half.phase} 处于顶长边(edge=${half.edge})`);

console.log('④ LINES 站序一致性(GB/T 25000.51 信息呈现一致性:看板站序 ↔ 3D 场景工序链)');
const lamLine = LINES.find((l) => l.id === 'laminated');
ok(lamLine && lamLine.stations.includes('修边'), `夹胶线站序含"修边"(${lamLine && lamLine.stations.join('→')})(T-155 高压釜后修边后处理)`);
const st = lamLine && lamLine.stations;
if (st) {
  ok(st.indexOf('高压釜') < st.indexOf('修边'), '站序 = 高压釜 → 修边(贵玻/聚玻大课堂/宜城:高压釜后切除多余 PVB 膜边)');
  ok(st.indexOf('真空辊压') < st.indexOf('高压釜') && st.indexOf('高压釜') < st.indexOf('修边'), '站序 = 真空辊压 → 高压釜 → 修边(标准后处理链完整)');
  ok(st.length === 6, `夹胶线站序 6 站(清洗→合片铺膜→过渡→预压→高压釜→修边,实际 ${st.length})`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
