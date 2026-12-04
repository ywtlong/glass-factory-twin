// 班制与昼夜生产(U-09):班次定义/人员/AGV 速度倍率/照明基线联动
// 定位:U-09 用户项(数字孪生 1:1 还原真实工厂生产)。
// 现状:日/夜景切换(T-063 day-night.js)仅视觉,无生产节奏联动。
// 真实场景:玻璃深加工常采两班制(白班 08:00-20:00 / 夜班 20:00-08:00),
//   夜班 AGV 低速(照明不足)、人员减少(仅关键岗位)、能耗基线下调。
// 设计:
//   ① 班次引擎:class ScheduleEngine — 解析 SIM.shifts 配置,每帧计算当前班次、
//      人员倍率、AGV 速度倍率、能耗基线调整,输出 snapshot() 供 main.js 桥接;
//   ② 交接班:交班时刻(20:00/08:00)KPI 清零重计 + 交接班记录条目写入 alarmCenter;
//   ③ 联动:schedule.update 后暴露 shiftKwargs(s) 供 caller 读取(人员/AGV/能耗系数),
//      主循环按系数驱动相关系统(day-night/soundFX/alarmCenter)——纯逻辑模块零 THREE/DOM。
// 耦合:只读 SIM.shifts 配置;输出 snapshot() 纯对象;不写任何外部状态(调用方决定如何桥接)。

import { SIM } from '../config/simulation-config.js';

// 班次定义(24h 两班制):**从 SIM.shifts 配置读取** —— A4 第 3 批(2026-09-22)上收:
// 系数原为模块内硬编码,与本模块"只读配置"的定位不符;上收后**单一事实来源**,
// 调整班次/夜间系数无需改代码(与本项目"参数集中 src/config/"的约定一致)。
//   day  白班 08:00-20:00:100% 人员 / AGV 1.0× / 照明基线 1.0
//   night 夜班 20:00-08:00:60% 人员 / AGV 0.7× / 照明基线 0.85(仅工矿灯)
// 配置缺失时用下方**同值回退**(保证纯逻辑模块可独立运行与单测)。
const SHIFTS_FALLBACK = [
  { id: 'day', name: '白班', startH: 8, endH: 20, workerMul: 1.0, agvMul: 1.0, lightMul: 1.0, energyBaseMul: 1.0 },
  { id: 'night', name: '夜班', startH: 20, endH: 8, workerMul: 0.6, agvMul: 0.7, lightMul: 0.85, energyBaseMul: 0.7 },
];
const SHIFTS =
  SIM.shifts && Array.isArray(SIM.shifts) && SIM.shifts.length ? SIM.shifts : SHIFTS_FALLBACK;

// 默认配置
const DEFAULTS = {
  seed: 20260819,
  shiftChangeLogMax: 60, // 交接班记录环缓冲长度
};

function num(v, fallback) { return Number.isFinite(v) ? v : fallback; }
function str(v, fallback) { return typeof v === 'string' && v ? v : fallback; }
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

// ---------- 班次引擎 ----------
export class ScheduleEngine {
  constructor(cfg = {}) {
    const c = { ...DEFAULTS, ...(cfg || {}) };
    this.seed = num(c.seed, DEFAULTS.seed);
    this.shiftChangeLogMax = num(c.shiftChangeLogMax, DEFAULTS.shiftChangeLogMax);

    // 内部时钟(仿真秒,由 main.js 每帧 tick(simDelta) 驱动)
    this.simT = 0;
    // 当前班次
    this.currentShift = this._shiftAt(0);
    // 上一班次(用于交接班判定)
    this.lastShift = null;
    // 交接班记录(环形缓冲)
    this.shiftChanges = [];
    // KPI 清零标记:每次交班时置 true,主循环消费后置 false
    this.kpiResetPending = false;
    // 已记录的交接班事件 ID(去重)
    this._changeEventIds = new Set();
  }

  // 仿真秒 → 当前班次(考虑跨天)
  _shiftAt(simTSec) {
    const totalMin = (simTSec / 60) % 1440;
    for (const s of SHIFTS) {
      if (s.startH < s.endH) {
        // 常规班次(如 8-20)
        if (totalMin >= s.startH * 60 && totalMin < s.endH * 60) return s;
      } else {
        // 跨天班次(如 20-8)
        if (totalMin >= s.startH * 60 || totalMin < s.endH * 60) return s;
      }
    }
    return SHIFTS[0];
  }

  // 主循环 tick(simDelta 秒):推进仿真时间,检测交接班
  tick(simDelta) {
    if (simDelta <= 0) return this;
    this.simT += simDelta;

    const prevShift = this.currentShift;
    this.currentShift = this._shiftAt(this.simT);

    // 检测交接班(prevShift !== currentShift 且非同一班次循环)
    if (prevShift.id !== this.currentShift.id) {
      this._onShiftChange(prevShift, this.currentShift);
    }

    // KPI reset 消费:主循环读完后置 false
    if (this.kpiResetPending) {
      // 由 main.js 消费后调用 acknowledgeKpiReset() 清除
    }

    return this;
  }

  // 交接班处理
  _onShiftChange(from, to) {
    const ts = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const entry = {
      ts,
      from: from.name,
      to: to.name,
      workerMul: to.workerMul,
      agvMul: to.agvMul,
      lightMul: to.lightMul,
    };
    // 环形缓冲
    this.shiftChanges.push(entry);
    if (this.shiftChanges.length > this.shiftChangeLogMax) {
      this.shiftChanges.shift();
    }
    // 触发 KPI 清零
    this.kpiResetPending = true;
  }

  // 主循环消费 KPI 清零
  acknowledgeKpiReset() {
    this.kpiResetPending = false;
  }

  // 快照(供 main.js 读取并桥接到 day-night / AGV / 人员系统)
  snapshot() {
    return {
      shift: this.currentShift,
      workerMul: this.currentShift.workerMul,
      agvMul: this.currentShift.agvMul,
      lightMul: this.currentShift.lightMul,
      energyBaseMul: this.currentShift.energyBaseMul,
      kpiResetPending: this.kpiResetPending,
      shiftChanges: this.shiftChanges.slice(-5), // 最近 5 条交接班记录
      simTHours: ((this.simT / 3600) % 24).toFixed(1) + 'h',
    };
  }

  // 重置
  reset() {
    this.simT = 0;
    this.currentShift = SHIFTS[0];
    this.lastShift = null;
    this.shiftChanges = [];
    this.kpiResetPending = false;
    this._changeEventIds.clear();
  }

  // 是否 disabled
  get disabled() { return false; }
}

// ---------- 单元测试接口 ----------
export function createSchedule(cfg) {
  return new ScheduleEngine(cfg);
}

// ---------- 导出测试用常量 ----------
export const _SHIFTS = SHIFTS;
export const _DEFAULTS = DEFAULTS;
