// U-09 班制昼夜生产 · 单元测试
// 断言:班次判定/交接班/KPI 清零/快照/重置/配置归一

import assert from 'node:assert/strict';
import { createSchedule, _SHIFTS, _DEFAULTS } from '../src/simulation/schedule.js';

function section(label) { console.log(`\n── ${label} ──`); }

// ---------- 配置归一 ----------
section('配置归一');
{
  const s1 = createSchedule({});
  assert(s1.seed === _DEFAULTS.seed, '默认种子');
  assert(s1.shiftChangeLogMax === _DEFAULTS.shiftChangeLogMax, '默认缓冲长度');

  const s2 = createSchedule({ seed: 7, shiftChangeLogMax: 30 });
  assert(s2.seed === 7, '自定义种子');
  assert(s2.shiftChangeLogMax === 30, '自定义缓冲长度');

  const s3 = createSchedule({ seed: 'abc' }); // 非法 → 回退默认
  assert(s3.seed === _DEFAULTS.seed, '非法 seed 回退默认');
}

// ---------- 班次判定 ----------
section('班次判定(仿真秒 → 班次)');
{
  // 仿真时间 0 秒 = 00:00 → 夜班(20-8)
  const s = createSchedule({});
  const snap0 = s.snapshot();
  assert(snap0.shift.id === 'night', `t=0s → night(实际 ${snap0.shift.id})`);
  assert(snap0.workerMul === 0.6, '夜班人员 0.6');
  assert(snap0.agvMul === 0.7, '夜班 AGV 0.7');
  assert(snap0.lightMul === 0.85, '夜班照明 0.85');
  assert(snap0.energyBaseMul === 0.7, '夜班能耗基线 0.7');

  // 仿真时间 8h = 28800s → 白班(tick 推进)
  s.tick(8 * 3600);
  const snap8h = s.snapshot();
  assert(snap8h.shift.id === 'day', `t=8h → day(实际 ${snap8h.shift.id})`);
  assert(snap8h.workerMul === 1.0, '白班人员 1.0');
  assert(snap8h.agvMul === 1.0, '白班 AGV 1.0');

  // 仿真时间再 12h(共 20h) → 夜班
  s.tick(12 * 3600);
  const snap20h = s.snapshot();
  assert(snap20h.shift.id === 'night', `t=20h → night(实际 ${snap20h.shift.id})`);

  // 仿真时间再 4h(共 24h = 0h 新循环) → 夜班(0h 属于 20-8 班次)
  s.tick(4 * 3600);
  const snap24h = s.snapshot();
  assert(snap24h.shift.id === 'night', `t=24h → night(循环起点,实际 ${snap24h.shift.id})`);
}

// ---------- 交接班检测 ----------
section('交接班检测');
{
  const s = createSchedule({});
  assert(s.shiftChanges.length === 0, '初始无交接班记录');
  assert(s.kpiResetPending === false, '初始无 KPI 清零请求');

  // 从夜班(0s)tick 到白班(8h)
  s.tick(8 * 3600);
  assert(s.shiftChanges.length >= 1, '夜班→白班应有交接班记录');
  assert(s.kpiResetPending === true, '交班触发 KPI 清零请求');

  // 消费 KPI 清零
  s.acknowledgeKpiReset();
  assert(s.kpiResetPending === false, '消费后 KPI 清零请求清除');

  // 从白班(8h)tick 到夜班(20h)
  s.tick(12 * 3600);
  assert(s.shiftChanges.length >= 2, '白班→夜班再有交接班记录');
  assert(s.kpiResetPending === true, '再次交班再次触发 KPI 清零');

  // 快照中 shiftChanges 最多 5 条
  const snap = s.snapshot();
  assert(snap.shiftChanges.length <= 5, '快照 shiftChanges ≤ 5 条');
}

// ---------- 快照格式 ----------
section('快照格式');
{
  const s = createSchedule({});
  const snap = s.snapshot();
  assert(typeof snap.shift === 'object', 'shift 对象');
  assert(typeof snap.workerMul === 'number', 'workerMul 数字');
  assert(typeof snap.agvMul === 'number', 'agvMul 数字');
  assert(typeof snap.lightMul === 'number', 'lightMul 数字');
  assert(typeof snap.energyBaseMul === 'number', 'energyBaseMul 数字');
  assert(typeof snap.kpiResetPending === 'boolean', 'kpiResetPending 布尔');
  assert(Array.isArray(snap.shiftChanges), 'shiftChanges 数组');
  assert(typeof snap.simTHours === 'string', 'simTHours 字符串');
}

// ---------- 增量 tick ----------
section('增量 tick(小步推进)');
{
  const s = createSchedule({});
  // 每 3600s(1h)tick 一次,验证逐步推进
  for (let i = 0; i < 24; i++) {
    const before = s.snapshot().shift.id;
    s.tick(3600);
    const after = s.snapshot().shift.id;
    // 8h 和 20h 时班次切换
    if (i === 7 || i === 19) {
      assert(before !== after, `i=${i}:班次应切换(${before}→${after})`);
    } else {
      assert(before === after, `i=${i}:班次不应切换`);
    }
  }
}

// ---------- 无效 tick ----------
section('无效 tick(delta ≤ 0)');
{
  const s = createSchedule({});
  const before = s.snapshot().shift.id;
  s.tick(0);
  assert(s.snapshot().shift.id === before, 'delta=0 不改变状态');
  s.tick(-1);
  assert(s.snapshot().shift.id === before, 'delta<0 不改变状态');
}

// ---------- 重置 ----------
section('reset()');
{
  const s = createSchedule({});
  s.tick(10 * 3600); // 推进到白班
  s.tick(10 * 3600); // 再推 10h，可能触发交班
  assert(s.shiftChanges.length > 0 || s.kpiResetPending, '重置前有状态变化');
  s.reset();
  assert(s.simT === 0, 'simT 归零');
  assert(s.shiftChanges.length === 0, '交接班记录清空');
  assert(s.kpiResetPending === false, 'KPI 清零请求清除');
}

// ---------- disabled 属性 ----------
section('disabled 属性');
{
  const s = createSchedule({});
  assert(s.disabled === false, '默认 enabled');
}

// ---------- 班次定义完整性 ----------
section('班次定义完整性');
{
  assert(_SHIFTS.length === 2, '2 个班次');
  assert(_SHIFTS[0].id === 'day', 'day 班次');
  assert(_SHIFTS[1].id === 'night', 'night 班次');
  assert(_SHIFTS[0].startH === 8 && _SHIFTS[0].endH === 20, '白班 8-20');
  assert(_SHIFTS[1].startH === 20 && _SHIFTS[1].endH === 8, '夜班 20-8');
  assert(_SHIFTS[0].workerMul === 1.0, '白班人员 1.0');
  assert(_SHIFTS[1].workerMul === 0.6, '夜班人员 0.6');
  assert(_SHIFTS[0].agvMul === 1.0, '白班 AGV 1.0');
  assert(_SHIFTS[1].agvMul === 0.7, '夜班 AGV 0.7');
}

console.log('\n✅ test-schedule 全部通过');
