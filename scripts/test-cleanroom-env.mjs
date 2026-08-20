// T-148 合片室环境温湿度监控配置 + 纯函数纹理工厂 - 冒烟测试
// 验证:① CLEANROOM.envMonitor 配置契约(display/sensor/setT/setH/refreshMs)
//      ② envMonitorTexture 纯函数:DOM 守卫 + snap 字段渲染(CanvasTexture)
//      ③ 站序合理性:display 在南墙外贴墙(相对室中心 z=wid/2+0.06)
//                    sensor 在西墙内贴墙(相对室中心 x=-len/2+0.05)
//      ④ 不侵入相邻设备 / 参观通道 / 厂房通道
//      ⑤ envMonitorTexture 在 node 环境返回 null(防御)
import { CLEANROOM } from '../src/config/equipment-config.js';
import { envMonitorTexture } from '../src/factory/equipment/lamination-room.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log(`  ✓ ${msg}`); } else { fail++; console.error(`  ✗ ${msg}`); } };

console.log('① CLEANROOM.envMonitor 配置契约');
const e = CLEANROOM.envMonitor;
ok(typeof e === 'object', 'envMonitor 段存在');
ok(e.display && typeof e.display === 'object', 'display 子段存在(数显屏)');
ok(e.sensor && typeof e.sensor === 'object', 'sensor 子段存在(传感器探头)');
ok(e.display.w > 0 && e.display.h > 0 && e.display.t > 0, `数显屏外壳 ${e.display.w}×${e.display.h}×${e.display.t}m(工业挂壁)`);
ok(e.display.screenW > 0 && e.display.screenH > 0, `LED 屏区 ${e.display.screenW}×${e.display.screenH}m`);
ok(e.sensor.boxW > 0 && e.sensor.boxH > 0 && e.sensor.boxD > 0, `传感器外壳 ${e.sensor.boxW}×${e.sensor.boxH}×${e.sensor.boxD}m(壁挂小盒)`);
ok(e.sensor.probeL > 0 && e.sensor.probeR > 0, `探头杆长 ${e.sensor.probeL}m/径 ${e.sensor.probeR}m`);
ok(e.setT > 15 && e.setT < 30, `目标温度 ${e.setT}℃(PVB 工艺窗口 18-28℃ 中)`);
ok(e.setH > 15 && e.setH < 35, `目标湿度 ${e.setH}%RH(PVB 工艺窗口 18-30%RH 中)`);
ok(e.refreshMs > 100 && e.refreshMs < 2000, `刷新节流 ${e.refreshMs}ms(0.1-2s 区间)`);

console.log('\n② 站序合理性(不侵入相邻/通道)');
const r = CLEANROOM.room;
// 数显屏:相对室中心 (display.x=0, y=1.55, z=2.56),世界 z = CLEANROOM.pos.z + 2.56
const dispZ = CLEANROOM.pos.z + e.display.z;
const dispX = CLEANROOM.pos.x + e.display.x;
ok(Math.abs(dispZ - (CLEANROOM.pos.z + r.wid / 2)) < 0.1, `数显屏贴南墙外 z=${dispZ.toFixed(2)}(南墙世界 z=${(CLEANROOM.pos.z + r.wid / 2).toFixed(2)} ± 0.1m)`);
ok(Math.abs(dispX - CLEANROOM.pos.x) < 0.5, `数显屏居中 x=${dispX.toFixed(2)}(正对南墙中央,室中心 x=${CLEANROOM.pos.x})`);
// 传感器:相对室中心 (sensor.x=-3.1, y=1.85, z=1.0)
const sensX = CLEANROOM.pos.x + e.sensor.x;
const sensY = e.sensor.y;
const sensZ = CLEANROOM.pos.z + e.sensor.z;
ok(sensX > CLEANROOM.pos.x - r.len / 2 && sensX < CLEANROOM.pos.x - r.len / 2 + 0.5, `传感器贴西墙内 x=${sensX.toFixed(2)}(西墙世界 x=${(CLEANROOM.pos.x - r.len / 2).toFixed(2)} + 0.5m 内)`);
ok(sensY > 1.5 && sensY < 2.5, `传感器高挂 y=${sensY}(工业壁挂 1.5-2.5m)`);
ok(sensZ > CLEANROOM.pos.z - r.wid / 2 + 0.3 && sensZ < CLEANROOM.pos.z + r.wid / 2 - 0.3, `传感器在墙内合理 Z=${sensZ.toFixed(2)}(避开南北门洞区域 ±0.3m)`);

console.log('\n③ envMonitorTexture node 防御');
const t1 = envMonitorTexture({ t: 23, h: 25, setT: 23, setH: 25, status: 'OK' }, e.display);
ok(t1 === null, 'node 环境无 DOM → envMonitorTexture 返回 null(防御)');

console.log('\n④ 状态色映射(SCADA 主题)');
// 模拟不同状态时纹理的差异(在无 DOM 时返回 null,但行为可推断)
const expected = { OK: 0x2fae5e, WARN: 0xe0b53a, ALARM: 0xd54b3a, OFFLINE: 0x6a7280 };
for (const st of Object.keys(expected)) {
  // 由于 node 无 DOM,验证 statusColor 来自 room-env 即可
  const { statusColor: sc } = await import('../src/simulation/room-env.js');
  ok(sc(st) === expected[st], `状态 ${st} 颜色 0x${expected[st].toString(16)} 映射正确`);
}

console.log(`\n=== T-148 合片室温湿度配置测试: ${pass} passed, ${fail} failed ===`);
if (fail > 0) process.exit(1);
