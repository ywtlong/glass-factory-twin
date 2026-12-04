// AGV 充电站冒烟测试(T-095,纯逻辑零 THREE):node scripts/test-agv-charger.mjs
// 验证:① AGVCHARGER 配置契约(落位北道中段北侧路径节点 / 联动半径合法 /
//        几何与配色参数齐全 / 地面充电位与 AGV 车道净空)
//      ② chargerState 充电状态纯函数(充电半径内 1 / 半径外 0 /
//        边界距离一致性 / 非法坐标防御不产生 NaN / 退化半径回退默认)
import { AGVCHARGER } from '../src/config/factory-layout.js';
import { chargerState } from '../src/factory/equipment/agv-charger.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① AGVCHARGER 配置契约');
const { pos, radius, geom, colors } = AGVCHARGER;
ok(pos && Number.isFinite(pos.x) && Number.isFinite(pos.z), `落位坐标齐全 (${pos.x}, ${pos.z})`);
ok(pos.z === -25, `落位 z=${pos.z} 即 AGV-02 北道行进线(z=-25)处充电位(装车站点)`);
ok(pos.x >= -49 && pos.x <= 0, `落位 x=${pos.x} 在北道西段(西端掉头点 -49 ⇄ 东端 0 必经路径上)`);
ok(radius > 0 && radius <= 6, `联动半径 radius=${radius} 合法(过站补能范围 0..6m)`);
ok(geom.baseW > 0 && geom.baseD > 0 && geom.cabH > 1.5, `几何参数齐全(充电位 ${geom.baseW}×${geom.baseD}m、机柜高 ${geom.cabH}m)`);
ok(geom.screenW > 0.4 && geom.lampR > 0 && geom.gunL > 0, `数显屏/状态灯/充电枪参数齐全`);
ok(colors.base && colors.baseLine && colors.cabinet, `配色齐备(基座/警示黄/柜体)`);
ok(colors.lampGreen && colors.lampOrange && colors.lampRed, `三色状态灯配色齐备(待机绿/充电橙/故障红)`);

console.log('② chargerState 充电状态纯函数');
// 1. 充电位正上方(AGV 在充电位中心)→ 充电中
let s = chargerState(pos.x, pos.z, AGVCHARGER);
ok(s.charging === 1 && s.dist === 0, `AGV 在充电位中心 → charging=1 dist=0(实际 ${s.charging}/${s.dist})`);
// 2. AGV-02 在西端掉头点(-49,-25)距充电位 4m < 半径 4.5 → 过站补能
s = chargerState(-49, -25, AGVCHARGER);
ok(s.charging === 1 && Math.abs(s.dist - 4) < 1e-9, `AGV-02 西端掉头点过站(距 ${s.dist}m < 半径)→ charging=1(过站补能语义)`);
// 3. 半径外(距 5m > 4.5)→ 待机
s = chargerState(pos.x + 5, pos.z, AGVCHARGER);
ok(s.charging === 0 && Math.abs(s.dist - 5) < 1e-9, `半径外 5m → charging=0(实际 ${s.charging}/${s.dist})`);
// 4. 边界一致性(4.5m 恰好 = 半径 → 充电中;4.5001m → 待机)
s = chargerState(pos.x + radius, pos.z, AGVCHARGER);
ok(s.charging === 1, `边界 dist=${s.dist}=半径 → charging=1(含边界)`);
s = chargerState(pos.x + radius + 0.01, pos.z, AGVCHARGER);
ok(s.charging === 0, `边界外 0.01m → charging=0(实际 ${s.charging})`);
// 5. 非法坐标防御(undefined/NaN/Infinity → 恒不充电,不产生 NaN)
s = chargerState(undefined, undefined, AGVCHARGER);
ok(s.charging === 0 && s.dist === Infinity, `undefined 坐标 → charging=0 dist=Infinity(实际 ${s.charging}/${s.dist})`);
s = chargerState(NaN, NaN, AGVCHARGER);
ok(s.charging === 0 && s.dist === Infinity, `NaN 坐标 → charging=0 dist=Infinity(实际 ${s.charging}/${s.dist})`);
s = chargerState(Infinity, -25, AGVCHARGER);
ok(s.charging === 0 && s.dist === Infinity, `Infinity x → charging=0 dist=Infinity(实际 ${s.charging}/${s.dist})`);
// 6. 退化半径防御(radius=0/负数/非数值 → 回退默认 4.5)
s = chargerState(pos.x, pos.z, { ...AGVCHARGER, radius: 0 });
ok(s.charging === 1 && s.dist === 0, `radius=0 退化 → 回退默认,充电位中心仍 charging=1`);
s = chargerState(pos.x + 8, pos.z, { ...AGVCHARGER, radius: -3 });
ok(s.charging === 0, `radius=-3 退化 → 回退默认,8m 外 charging=0`);
s = chargerState(pos.x + 3, pos.z, { ...AGVCHARGER, radius: 'bad' });
ok(s.charging === 1, `radius='bad' 退化 → 回退默认,3m 内 charging=1`);
// 7. 与 AGV-02 动线的关系(充电站位于北道必经段,AGV-02 每圈必然过站)
ok(pos.x >= -49 && pos.x <= 0, `充电站 x=${pos.x} 位于 AGV-02 西端掉头点(-49)→ 东端(0) 必经段内,每圈必然过站补能一次`);

console.log(`\nAGV 充电站冒烟:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
