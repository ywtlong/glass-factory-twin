// 中空自动打胶机 双组份供胶系统 + 胶枪抹刀 冒烟测试(T-133,纯配置契约 + 落位)
// 验证:① GLUE.supply 双组份供胶系统配置契约(A/B 双泵 + 比例调节 + 静态混合)
//      ② GLUE.wiper 胶枪抹刀配置契约
//      ③ 落位合理性:供胶系统置于北侧原单桶东侧,与胶桶/电控柜无穿模、
//         不占 AGV 车道(依据成林/华远/新玻网/glacn.cn"双组份打胶机由双组份
//         打胶机和双组份多泵供胶机组成;A/B 组份提胶泵…比例调节…静态混合器")
import { GLUE } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① GLUE.supply 双组份供胶系统配置契约');
const s = GLUE.supply;
ok(!!s && typeof s.x === 'number' && typeof s.z === 'number', `落位数值(x=${s.x}, z=${s.z})`);
ok(s.pumpA.r > 0 && s.pumpA.h > 0 && s.pumpA.motorR > 0 && s.pumpA.motorH > 0, `A 组分提胶泵(电齿轮泵:r=${s.pumpA.r} h=${s.pumpA.h} 顶置电机)`);
ok(s.pumpB.r > 0 && s.pumpB.h > 0 && s.pumpB.cylR > 0 && s.pumpB.cylH > 0, `B 组分提胶泵(气动往复泵:r=${s.pumpB.r} h=${s.pumpB.h} 顶部气缸)`);
ok(s.prop.w > 0 && s.prop.h > 0 && s.prop.d > 0 && s.prop.knobR > 0 && s.prop.screenW > 0 && s.prop.screenH > 0, `双组分比例调节机构(配比块 + 双旋钮 + 数显 ${s.prop.w}×${s.prop.h}×${s.prop.d}m)`);
ok(s.ratio > 0 && s.ratio <= 20, `A:B 体积比 ${s.ratio}:1(典型 10:1)`);
ok(s.mixer.r > 0 && s.mixer.h > 0 && s.mixer.elements >= 4, `静态混合器(螺旋单元 ×${s.mixer.elements},真实 36+ 节混合装置示意)`);
ok(s.pipe !== undefined && s.hoseR > 0, `供胶硬管/软管管径(hoseR=${s.hoseR})`);

console.log('② GLUE.wiper 胶枪抹刀配置契约');
const w = GLUE.wiper;
ok(w.w > 0 && w.h > 0 && w.t > 0, `胶枪抹刀刮板 ${w.w}×${w.h}×${w.t}m(华远"胶枪抹刀系统自动修角")`);

console.log('③ 落位合理性(北侧原单桶东侧,无穿模/不占 AGV 车道)');
// T-149 重构: A 桶 barrelA(基料 x=1.0,z=-1.95,r=0.32) + B 桶 barrelB(固化剂 x=1.55)
//   供胶系统 x=2.05 落位与 B 桶东侧(+1.71) 净空 0.1m+
const barrelAEast = GLUE.barrelA.x + GLUE.barrelA.r;
const barrelBEast = GLUE.barrelB.x + GLUE.barrelB.r;
const pumpAWest = s.x - 0.28 - s.pumpA.r * 1.25; // A 泵基座西缘
ok(pumpAWest - barrelBEast >= 0.05, `供胶系统 A 泵西缘 ${pumpAWest.toFixed(2)} 与 B 桶东缘 ${barrelBEast.toFixed(2)} 留 ${(pumpAWest - barrelBEast).toFixed(2)}m(不穿模)`);
ok(barrelBEast - barrelAEast >= GLUE.barrelA.r - GLUE.barrelB.r, `B 桶(小)与 A 桶(大)并置 东缘 ${barrelBEast.toFixed(2)}/东缘 ${barrelAEast.toFixed(2)}(B 桶半径 ${GLUE.barrelB.r} 紧贴 A 桶, 配比 10:1 = 200:20 真实比例)`);
// 电控柜 x=-1.6(北侧偏西),供胶系统 x∈[1.77,2.33] 远距,无交叠
ok(Math.abs(s.x - GLUE.cabinet.x) > 2, `距电控柜 x=${GLUE.cabinet.x} 远(${s.x}),不交叠`);
// 不占 AGV 车道(北主干道 z=-25 / 南主干道 z=33 / 中央纵道 x=0)
ok(Math.abs(s.z - (-25)) > 3, `距北主干道 z=-25 净空 ${(Math.abs(s.z + 25)).toFixed(1)}m(不占 AGV 车道)`);
ok(Math.abs(s.x) > 2, `距中央纵道 x=0 远(${s.x}),不占 AGV 纵向通道`);
// 置于设备辅件区(台面之外、与胶桶/电控柜同侧,local |z|≥台宽半;真实
// 供胶机为独立辅机,落于打胶机台身北侧辅件带,与单桶/电控柜并置)
ok(Math.abs(s.z) >= GLUE.table.wid / 2 - 0.2, `供胶系统 local z=${s.z} 在台身辅件带(与胶桶/电控柜同侧,台宽半=${GLUE.table.wid / 2})`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
