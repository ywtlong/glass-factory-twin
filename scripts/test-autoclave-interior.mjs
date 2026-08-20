// 高压釜釜内热风循环 + 釜外压力系统冒烟测试(T-128,纯配置契约零 THREE):
//   node scripts/test-autoclave-interior.mjs
// 验证:① AUTOCLAVE.interior 配置契约(电热管阵列/高温循环风机/环形导风板)
//      ② 釜内结构位置合理性:全部位于罐体内(内径 r=1.12 圆内)、电热管高于风机叶轮、
//         风机东端不与轨道小车行程干涉、导风板贴东端内壁
//      ③ AUTOCLAVE.press 配置契约(落位罐体正北、避让南主干道/警示线/过桥/成品区)
//      ④ 压力系统几何自洽:底座承压缩机+储气罐、储气罐顶压力表/安全阀、管路接罐体
import { AUTOCLAVE } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① interior 配置契约(釜内热风循环结构)');
const it = AUTOCLAVE.interior;
ok(it && typeof it === 'object', 'interior 段存在(釜内热风循环结构)');
ok(it.heat && Array.isArray(it.heat.y) && it.heat.y.length === it.heat.n, `电热管阵列 ${it.heat && it.heat.n} 根(y/z 数组齐全)`);
ok(it.heat && it.heat.n >= 2 && it.heat.n <= 6, `电热管数 ${it.heat && it.heat.n}(2~6 根,沿罐顶内壁通长)`);
ok(it.heat && it.heat.r > 0.02 && it.heat.r < 0.08, `电热管半径 ${it.heat && it.heat.r}m(不锈钢管,保温期炽热)`);
ok(it.heat && it.heat.len > 4 && it.heat.len < 8, `电热管长 ${it.heat && it.heat.len}m(沿 X 贯穿加热区)`);
ok(it.heat && typeof it.heat.hotColor === 'number' && it.heat.hotIntensity > 0.1 && it.heat.hotIntensity < 2, `炽热发光配置(色 ${it.heat && it.heat.hotColor} / 强度 ${it.heat && it.heat.hotIntensity})`);
ok(it.fan && it.fan.bladeN >= 4 && it.fan.bladeN <= 10, `高温循环风机叶轮 ×${it.fan && it.fan.bladeN}(轴流强制热风循环)`);
ok(it.fan && it.fan.spin > 1 && it.fan.spin < 15, `叶轮转速 ${it.fan && it.fan.spin}rad/s(保温期循环风机运行)`);
ok(it.fan && it.fan.shroudR > 0.3 && it.fan.shroudR < 0.7, `环形风罩半径 ${it.fan && it.fan.shroudR}m(导流环)`);
ok(it.baffle && it.baffle.r > 0.8 && it.baffle.r < 1.1, `环形导风板半径 ${it.baffle && it.baffle.r}m(贴内壁导流)`);

console.log('② 釜内结构位置合理性(罐体内径 r=1.12,圆心 y=1.6)');
const v = AUTOCLAVE.vessel;
const innerR = v.r - v.wall; // 1.12
ok(innerR > 1.05, `罐体内径 ${innerR.toFixed(2)}m(内壁判定基准)`);
// 电热管:各管 (y,z) 均在罐内圆内(圆心 1.6)
let heatInside = true;
for (let i = 0; i < it.heat.n; i++) {
  const dy = it.heat.y[i] - v.y;
  const rr = Math.hypot(dy, it.heat.z[i]);
  if (rr > innerR - 0.05) heatInside = false; // 留 0.05 内壁间隙
}
ok(heatInside, `电热管 ${it.heat.n} 根全部位于罐内(距内壁 ≥0.05m)`);
// 电热管高于风机叶轮顶(不干涉)
const fanTop = it.fan.y + it.fan.hubR + it.fan.bladeL;
let heatAbove = true;
for (let i = 0; i < it.heat.n; i++) {
  if (it.heat.y[i] - it.heat.r < fanTop + 0.03) heatAbove = false;
}
ok(heatAbove, `电热管全部高于风机叶轮顶 ${fanTop.toFixed(2)}m(顶弧布置不干涉)`);
// 风机叶轮位于罐内圆内
const fanR = Math.hypot(it.fan.y - v.y, it.fan.z);
ok(fanR + it.fan.shroudR <= innerR - 0.02, `风机风罩在罐内(中心偏距 ${fanR.toFixed(2)} + 罩径 ${it.fan.shroudR} ≤ 内径 ${innerR.toFixed(2)})`);
// 风机东端与轨道小车行程不干涉(车台面 x 行程 -1.4..1.4,风机 x=3.2)
const cartXmax = AUTOCLAVE.cart.plat.len / 2; // 1.4
ok(it.fan.x - it.fan.shroudR >= cartXmax + 0.4, `风机 x=${it.fan.x} 与小车行程东端 ${cartXmax} 留 ${(it.fan.x - it.fan.shroudR - cartXmax).toFixed(2)}m 间隙(不干涉装料)`);
// 导风板贴东端内壁(罐长 8,东端 x=4)
const eastEnd = v.len / 2; // 4.0
ok(it.baffle.x < eastEnd - 0.1 && it.baffle.x > eastEnd - 0.7, `环形导风板 x=${it.baffle.x}(东端内壁前 ${(eastEnd - it.baffle.x).toFixed(2)}m)`);
// 电热管东端止于风机前(不穿叶轮)
ok(it.heat.cx + it.heat.len / 2 <= it.fan.x - it.fan.shroudR - 0.05, `电热管东端 ${(it.heat.cx + it.heat.len / 2).toFixed(2)} ≤ 风机西缘 ${(it.fan.x - it.fan.shroudR).toFixed(2)}(不干涉叶轮)`);

console.log('③ press 配置契约(釜外压力系统)');
const p = AUTOCLAVE.press;
ok(p && typeof p === 'object', 'press 段存在(压缩机+储气罐+供气管路)');
ok(typeof p.pos.x === 'number' && typeof p.pos.z === 'number', `落位坐标数值(x=${p.pos.x}, z=${p.pos.z})`);
ok(p.base.w >= p.compressor.w + p.tank.r * 2 + 0.2, `底座 ${p.base.w}m 同时承载压缩机 ${p.compressor.w}m 与储气罐 φ${(p.tank.r * 2).toFixed(2)}m`);
ok(p.compressor.w > 0.3 && p.compressor.w < 1, `空气压缩机 ${p.compressor.w}×${p.compressor.h}×${p.compressor.d}m(深钢灰箱体)`);
ok(p.tank.r > 0.15 && p.tank.r < 0.4 && p.tank.h > 0.6 && p.tank.h < 1.5, `立式储气罐 φ${(p.tank.r * 2).toFixed(2)}×${p.tank.h}m(压力容器)`);
ok(p.gauge.r > 0.03 && p.gauge.y > p.tank.h, `储气罐顶压力表(半径 ${p.gauge.r}m / 高 ${p.gauge.y}m,压力监测)`);
ok(p.pipe.r > 0.008 && p.pipe.r < 0.04, `供气管路半径 ${p.pipe.r}m(压缩机→储气罐→罐体)`);
ok(p.flange.y > 0.5 && p.flange.y < v.y + v.r, `罐体法兰接口高 ${p.flange.y}m(在罐体截面范围内,近罐轴线)`);

console.log('④ 压力系统落位合理性(罐体正北,不占道/不越警示线/不压过桥)');
const padN = AUTOCLAVE.warning.pad; // 设备基础:z -2.1..2.1
ok(p.pos.z - p.base.d / 2 >= padN.d / 2 + 0.3, `底座南缘 ${(p.pos.z - p.base.d / 2).toFixed(2)} ≥ 设备基础北缘 ${(padN.d / 2).toFixed(2)}+0.3m(坐于基础外)`);
// 南主干道世界 z=33 → 局部 z=33-26=7
const laneLocal = 33 - AUTOCLAVE.pos.z;
ok(p.pos.z + p.base.d / 2 <= laneLocal - 1.0, `底座北缘 ${(p.pos.z + p.base.d / 2).toFixed(2)} ≤ 南主干道 z=${laneLocal} -1.0m(不占道)`);
// 高压釜警示线区(局部 z -3.6..3.6)之外
const hazardHalf = 3.6; // xHalf 5.0 / zHalf 3.6(equipment-config 高压釜警示线)
ok(p.pos.z - p.base.d / 2 >= hazardHalf + 0.5, `压力系统在警示线区北缘 ${hazardHalf} 之外(净空 ${(p.pos.z - p.base.d / 2 - hazardHalf).toFixed(2)}m)`);
// 不与钢化→夹胶过桥(z=29.3 世界,东行段 x 0..36)相撞:压力系统局部 x=0 世界 45 > 36
ok(AUTOCLAVE.pos.x + p.pos.x > 36 + 2, `世界 x=${AUTOCLAVE.pos.x + p.pos.x} > 过桥东行段东端 36+2m(不压桥)`);
// 不与成品区(世界 z 33..39)相撞:底座北缘局部 5.85 → 世界 31.85 < 33
ok(AUTOCLAVE.pos.z + p.pos.z + p.base.d / 2 < 33 - 0.8, `世界北缘 ${(AUTOCLAVE.pos.z + p.pos.z + p.base.d / 2).toFixed(2)} < 成品区南缘 33-0.8m(不侵成品区)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
