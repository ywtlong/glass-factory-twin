// T-148 合片室环境温湿度状态机 - 纯函数冒烟测试(node 18+,零依赖)
// 验证项:
//   ① 配置契约(setT/setH/tolerance/warn/window 范围 + 防御回退)
//   ② judgeStatus 状态判定(OK/WARN/ALARM/OFFLINE 四态全覆盖)
//   ③ statusColor / statusLabel 显示辅助函数
//   ④ roomEnvState 纯函数(初始/连续推进/偏差/收敛/数值稳定)
//   ⑤ createRoomEnvMonitor 工厂(step 推进 / setOnline 离线 / setPaused 暂停 / reset)
//   ⑥ 防御:NaN t/缺 cfg/非法字段/超工艺窗口 → 不抛错
//   ⑦ 纯函数 1000 步长跑无 NaN
//   ⑧ 设定值修改 setT/setH 后判定随之更新
import assert from 'node:assert/strict';
import {
  roomEnvState, createRoomEnvMonitor, ENV_STATUS, statusColor, statusLabel,
} from '../src/simulation/room-env.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; }
  else { fail++; console.error('FAIL:', msg); }
}

console.log('=== T-148 合片室环境温湿度状态机冒烟测试 ===');

// ① 配置契约 / 防御回退
{
  const c = {};
  const s = roomEnvState(c, 0, null);
  ok(Number.isFinite(s.t) && Number.isFinite(s.h), '①空 cfg 默认值生效');
  ok(s.status === ENV_STATUS.OK || s.status === ENV_STATUS.WARN, '①初始状态在 OK/WARN 内');
  ok(s.setT === 23 && s.setH === 25, '①默认 setT=23 / setH=25');
  const c2 = { setT: 99, setH: -1, window: { tMin: 1000, tMax: -1000 } };
  const s2 = roomEnvState(c2, 5, null);
  ok(s2.status === ENV_STATUS.ALARM, '①超工艺窗口强制 ALARM');
  ok(!Number.isFinite(roomEnvState(null, NaN, null).t) === false, '①NaN t 防御回退');
  const sBad = roomEnvState({ setT: 'abc' }, 0, null);
  ok(sBad.setT === 23, '①非法 setT 字符串回退默认 23');
  const cDeep = { tolerance: { temp: 'x' }, warn: { hum: null } };
  const sDeep = roomEnvState(cDeep, 0, null);
  ok(sDeep.status === ENV_STATUS.OK || sDeep.status === ENV_STATUS.WARN, '①深层非法字段回退默认仍可工作');
}

// ② judgeStatus 四态覆盖
{
  const c = { setT: 23, setH: 25, tolerance: { temp: 1.5, hum: 3 }, warn: { temp: 3, hum: 6 }, window: { tMin: 18, tMax: 28, hMin: 18, hMax: 30 } };
  // 模拟确定值:prev 锁定 t/h
  const sOK = roomEnvState(c, 0, { t: 23, h: 25, rand: 0, driftT: 0, driftH: 0, online: true });
  ok(sOK.status === ENV_STATUS.OK, '②设定值=23/25 严格 OK');
  // prev 完全锁死值:curT=23.1(+0.1)curH=25.5(+0.5)仍在 OK 区间
  const sOKb = roomEnvState(c, 0, { t: 23.1, h: 25.5, rand: 0, driftT: 0.1, driftH: 0.5, online: true });
  ok(sOKb.status === ENV_STATUS.OK, '②小幅偏差 OK(+0.1℃ / +0.5%RH)');
  // WARN 区间(2℃ / 4%RH)
  const sWARN = roomEnvState(c, 0, { t: 24.8, h: 28, rand: 0, driftT: 1.8, driftH: 3, online: true });
  ok(sWARN.status === ENV_STATUS.WARN, '②中等偏差 WARN(1.8℃ / 3%RH)');
  // ALARM 区间(4℃ / 8%RH 超 warn 边界)
  const sALARM = roomEnvState(c, 0, { t: 27, h: 33, rand: 0, driftT: 4, driftH: 8, online: true });
  ok(sALARM.status === ENV_STATUS.ALARM, '②大偏差 ALARM(4℃ / 8%RH)');
  // ALARM 工艺窗口外
  const sOut = roomEnvState(c, 0, { t: 30, h: 25, rand: 0, driftT: 7, driftH: 0, online: true });
  ok(sOut.status === ENV_STATUS.ALARM, '②工艺窗口外 ALARM(t=30 > tMax 28)');
  const sOut2 = roomEnvState(c, 0, { t: 15, h: 25, rand: 0, driftT: -8, driftH: 0, online: true });
  ok(sOut2.status === ENV_STATUS.ALARM, '②工艺窗口外 ALARM(t=15 < tMin 18)');
  // OFFLINE(prev.online=false)
  const sOff = roomEnvState(c, 0, { t: 23, h: 25, rand: 0, driftT: 0, driftH: 0, online: false });
  ok(sOff.status === ENV_STATUS.OFFLINE, '②online=false 强制 OFFLINE');
}

// ③ statusColor / statusLabel
{
  ok(statusColor(ENV_STATUS.OK) === 0x2fae5e, '③OK 绿色 0x2fae5e');
  ok(statusColor(ENV_STATUS.WARN) === 0xe0b53a, '③WARN 琥珀色 0xe0b53a');
  ok(statusColor(ENV_STATUS.ALARM) === 0xd54b3a, '③ALARM 红色 0xd54b3a');
  ok(statusColor(ENV_STATUS.OFFLINE) === 0x6a7280, '③OFFLINE 灰色 0x6a7280');
  ok(statusColor('UNKNOWN') === 0x6a7280, '③未知状态默认灰');
  ok(statusLabel(ENV_STATUS.OK) === '正常', '③OK 中文 正常');
  ok(statusLabel(ENV_STATUS.WARN) === '预警', '③WARN 中文 预警');
  ok(statusLabel(ENV_STATUS.ALARM) === '超限', '③ALARM 中文 超限');
  ok(statusLabel(ENV_STATUS.OFFLINE) === '离线', '③OFFLINE 中文 离线');
}

// ④ roomEnvState 纯函数连续性
{
  const c = {};
  let prev = null;
  let s = roomEnvState(c, 0, prev);
  ok(Number.isFinite(s.t) && Number.isFinite(s.h), '④初始 t/h 有限');
  ok(s.tStr && /\d+\.\d/.test(s.tStr), '④tStr 1 位小数');
  ok(s.hStr && /\d+\.\d/.test(s.hStr), '④hStr 1 位小数');
  prev = s;
  s = roomEnvState(c, 1, prev);
  ok(Number.isFinite(s.t) && Number.isFinite(s.h), '④步进 1s t/h 仍有限');
  // 漂移有界(< 5℃ / 10%RH)
  ok(Math.abs(s.t - s.setT) < 5, '④温度漂移 < 5℃(1 步后)');
  ok(Math.abs(s.h - s.setH) < 10, '④湿度漂移 < 10%RH(1 步后)');
}

// ⑤ 工厂:step / setOnline / setPaused / reset
{
  const mon = createRoomEnvMonitor({ setT: 22, setH: 26 });
  const s0 = mon.snapshot();
  ok(s0.setT === 22 && s0.setH === 26, '⑤工厂默认 cfg 生效');
  const s1 = mon.step(1, 0.5);
  ok(s1.online === true, '⑤step 后默认 online');
  mon.setOnline(false);
  const s2 = mon.snapshot();
  ok(s2.status === ENV_STATUS.OFFLINE, '⑤setOnline(false) → OFFLINE');
  mon.setOnline(true);
  const s3 = mon.snapshot();
  ok(s3.status !== ENV_STATUS.OFFLINE, '⑤setOnline(true) 恢复非离线');
  mon.setPaused(true);
  const sBefore = mon.snapshot();
  const s4 = mon.step(10, 5); // 暂停下不应推进
  ok(s4.t === sBefore.t && s4.h === sBefore.h, '⑤setPaused(true) 冻结推进');
  mon.setPaused(false);
  const s5 = mon.step(20, 1);
  ok(s5 !== sBefore, '⑤setPaused(false) 恢复推进(快照引用变化)');
  const r = mon.reset();
  ok(r.driftT === 0 && r.driftH === 0, '⑤reset 重置漂移为 0');
}

// ⑥ 防御边界
{
  // 极值不抛错
  let safe = true;
  try {
    roomEnvState({ setT: -1e9, setH: 1e9 }, 0, null);
    roomEnvState(null, -1e9, null);
    roomEnvState(undefined, undefined, undefined);
  } catch (e) { safe = false; }
  ok(safe, '⑥极值输入不抛错');
  // 全窗口外
  // 强制生成超工艺窗口值:setT=99,setH=99 → curT ≈ 99 > tMax 28 → ALARM
  const sFar = roomEnvState({ setT: 99, setH: 99, window: { tMin: 18, tMax: 28, hMin: 18, hMax: 30 } }, 0, null);
  ok(sFar.status === ENV_STATUS.ALARM, '⑥极端 cfg(setT=99/setH=99)强制 ALARM(超工艺窗口)');
  // 负值
  const sLow = roomEnvState({ setT: -10, setH: -5, window: { tMin: 18, tMax: 28, hMin: 18, hMax: 30 } }, 0, null);
  ok(sLow.status === ENV_STATUS.ALARM, '⑥负值 cfg 强制 ALARM(< tMin/hMin)');
}

// ⑦ 1000 步长跑无 NaN(确定性收敛)
{
  const c = { setT: 24, setH: 27, noise: { temp: 0.5, hum: 1.5 } };
  const mon = createRoomEnvMonitor(c);
  let anyNaN = false;
  for (let i = 0; i < 1000; i++) {
    const s = mon.step(i, 0.5);
    if (!Number.isFinite(s.t) || !Number.isFinite(s.h)) { anyNaN = true; break; }
  }
  ok(!anyNaN, '⑦1000 步长跑无 NaN');
  // 收敛(平均漂移应<1℃,因每步 5% 收敛 + 噪声 0.5)
  const final = mon.snapshot();
  ok(Math.abs(final.t - final.setT) < 3, '⑦温度长期漂移 < 3℃');
  ok(Math.abs(final.h - final.setH) < 6, '⑦湿度长期漂移 < 6%RH');
}

// ⑧ 设定值修改后判定更新
{
  const c1 = { setT: 23, setH: 25, tolerance: { temp: 1.5, hum: 3 }, warn: { temp: 3, hum: 6 }, window: { tMin: 18, tMax: 28, hMin: 18, hMax: 30 } };
  // 用 prev 锁死 t/h 到 23.5/26
  const s23 = roomEnvState(c1, 0, { t: 23.5, h: 26, rand: 0, driftT: 0.5, driftH: 1, online: true });
  ok(s23.status === ENV_STATUS.OK, '⑧setT=23 / 偏差 0.5℃ OK');
  // 改 setT 到 25(偏差 1.5℃)→ 临界
  const c2 = { ...c1, setT: 25 };
  const s25 = roomEnvState(c2, 0, { t: 23.5, h: 26, rand: 0, driftT: -1.5, driftH: 1, online: true });
  ok(s25.status === ENV_STATUS.OK, '⑧setT=25 / 偏差 -1.5℃ 临界 OK');
  // 改 setT 到 27(偏差 -3.5℃ 超 warn 边界)→ ALARM
  const c3 = { ...c1, setT: 27 };
  const s27 = roomEnvState(c3, 0, { t: 23.5, h: 26, rand: 0, driftT: -3.5, driftH: 1, online: true });
  ok(s27.status === ENV_STATUS.ALARM, '⑧setT=27 / 偏差 -3.5℃ ALARM');
}

console.log(`\n=== T-148 测试结果: ${pass} passed, ${fail} failed ===`);
if (fail > 0) process.exit(1);
