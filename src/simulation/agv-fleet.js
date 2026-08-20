// AGV 车队调度(T-086,M8 真实性):多车任务调度 + 任务语义派生 + 车队快照
// 定位:真实玻璃厂常多台 AGV 按区域分工协同(南道产线转运 + 北道仓储上料
//      并行),T-042 的 AgvNav 只负责"单台车的路径/装卸/避让";本模块把
//      多台 AgvNav 编排为"车队",按各车导航状态实时派生任务语义
//      (取料/载料转运/卸料/空载巡航)与任务类型(原片上料/空架回库/
//      成品转运/废料箱转运,P4-3),输出统一调度快照供 main.js
//      调试钩子与无头验证读取。零 THREE 依赖,node 可冒烟测试。
// 设计:
//  ① 任务语义 —— 每台车配 { id, name, task:{loadDesc, unloadDesc,
//     carryDesc, emptyDesc} };deriveTask(task, nav) 纯函数按导航快照
//     派生当前任务:装卸动作中(取/放)→ 取料/卸料文案;载货巡航 →
//     载料转运文案;空载巡航 → 待命/巡航文案。
//  ② 任务类型(P4-3) —— task 另配 {loadType, unloadType, carryType,
//     emptyType};classifyTaskType(task, nav) 按导航快照派生任务类型:
//     动作任务类型(actionTask,停靠点自带 task 字段,优先)→ 动作回退
//     (load/unload 类型)→ 载货/空载巡航回退。AGV-01 全部"成品转运",
//     AGV-02 原片上料/空架回库/废料箱转运多类型混跑。
//  ③ 车队快照 —— snapshot() 只读汇总各车(推进由各车 idle 回调负责,
//     避免双推进),含位姿/速度/动作/货叉/负载/任务语义/任务类型,
//     可直接 JSON 序列化。
//  ④ 编队复位 —— reset() 依次复位各车(含 initialDist 错峰复原)。

import { agvPose } from './agv-nav.js';

// 任务语义派生(纯函数):按导航快照返回当前任务中文文案
// nav 字段:actionLabel(停靠点标签,优先)/ action(null|'load'|'unload')
//   / loadVisible(载货标志)
export function deriveTask(task, nav) {
  if (nav.actionLabel) return nav.actionLabel; // 精确到停靠点(如"钢化线上片台供料")
  if (nav.action === 'load') return task.loadDesc;
  if (nav.action === 'unload') return task.unloadDesc;
  if (nav.loadVisible) return task.carryDesc;
  return task.emptyDesc;
}

// 任务类型派生(纯函数,P4-3):按导航快照返回当前任务类型
// 优先级:动作任务类型(actionTask,停靠点事件自带 task 字段,精确到任务)
//   → 动作回退(load/unloadType)→ 载货/空载巡航回退(carry/emptyType);
// 未配置回退时给语义化兜底(取料/卸料/载料转运/待命巡航)。
// nav 字段:actionTask(当前动作任务类型)/ action(null|'load'|'unload')/ loadVisible
export function classifyTaskType(task, nav) {
  if (nav.actionTask) return nav.actionTask; // 精确到任务(如"废料箱转运")
  if (nav.action === 'load') return task.loadType || '取料';
  if (nav.action === 'unload') return task.unloadType || '卸料';
  if (nav.loadVisible) return task.carryType || '载料转运';
  return task.emptyType || '待命巡航';
}

export class AgvFleet {
  // units = [{ id, name, task:{loadDesc,unloadDesc,carryDesc,emptyDesc}, nav:AgvNav }]
  constructor(units) {
    this.units = units;
  }

  // 只读车队快照:各车导航状态 + 派生任务语义(推进在各车 idle 回调内完成)
  snapshot() {
    return this.units.map((u) => {
      const nav = u.nav;
      return {
        id: u.id,
        name: u.name,
        pose: agvPose(nav.dist, nav.cfg.route), // {x, z, ry, dir, s}
        speed: nav.speed,
        waiting: nav.waiting,
        action: nav.action ? nav.action.type : null,
        actionTask: nav.actionTask, // P4-3:当前动作任务类型(原片上料/空架回库/成品转运/废料箱转运)
        actionLabel: nav.actionLabel, // T-089:停靠点标签(任务语义精确化)
        forkH: nav.forkH,
        loadVisible: nav.loadVisible,
        dist: nav.dist,
        task: deriveTask(u.task, nav),
        taskType: classifyTaskType(u.task, nav), // P4-3:任务类型(任务语义分类化)
      };
    });
  }

  // 编队复位(T-045 全局重置回调):依次复位各车导航状态
  reset() {
    this.units.forEach((u) => u.nav.reset());
    return this;
  }
}
