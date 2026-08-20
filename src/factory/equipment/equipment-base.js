// 设备骨骼封装(T-035,M3 收官):统一 Equipment 基类
// 目标:每个设备 = 一个 Equipment 实例,自带场景根组 root、关节注册表 joints、
//      独立运动控制 update(delta);设备动画从"main.js 主循环手写"收敛为"设备自管"。
//
// 设计要点:
//  ① 关节规范化 —— 设备创建时用 reg(name, obj) 登记关节(T-035),
//     M4 仿真任务(T-042 AGV 路径 / T-043 堆垛机动作等)可按名取关节做工艺动画;
//  ② 动画自管 —— 设备模块用 setIdle(fn) 注册自己的待机动画,
//     main.js 主循环只调 xxx.update(delta),不再关心设备内部运动;
//  ③ 时钟接入点 —— 基类内置 timeScale(倍率)/ paused(暂停)/ reset(重置),
//     T-045 全局时钟系统(1x/5x/30x、暂停/播放/重置)统一驱动所有 Equipment;
//  ④ 时间语义 —— 设备内动画统一用"设备本地时间"(每帧 += delta × timeScale),
//     与全局 elapsed 解耦,单设备可独立调速,时钟系统可全局统调。
import * as THREE from 'three';

// 分段线性插值:相位 v 在 [a,b] 段内输出 0→1,越界钳制(工艺节拍编排通用工具,
// 从 main.js 高压釜/堆垛机节拍动画用法提炼,供设备模块内部复用)
export function seg(v, a, b) {
  return Math.min(1, Math.max(0, (v - a) / (b - a)));
}

// smoothstep:段内平滑插值,消除分段切换处的跳变(打胶机枪座四角转向等)
export function smoothstep(x) {
  return x * x * (3 - 2 * x);
}

export class Equipment {
  constructor(name) {
    this.name = name; // 设备中文名(演示/调试用)
    this.root = new THREE.Group(); // 设备根组(挂入场景,整体定位)
    this.joints = {}; // 关节表:name → Object3D(T-035 骨骼封装的核心产出)
    this._idle = null; // 待机动画函数(设备自管,setIdle 注册)
    this.timeScale = 1; // 时间倍率(T-045 时钟系统:1x/5x/30x 统一调速)
    this.paused = false; // 暂停开关(T-045 时钟系统:暂停/播放)
    this._animT = 0; // 设备本地时间(每帧 += delta × timeScale)
  }

  // 注册关节(名称 → 对象),返回对象便于链式续用
  reg(name, obj) {
    this.joints[name] = obj;
    return obj;
  }

  // 定位(世界坐标 + 朝向;旋转角默认 0)
  at(x, y, z, ry = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.y = ry;
    return this;
  }

  // 挂入场景
  addTo(scene) {
    scene.add(this.root);
    return this;
  }

  // 注册待机动画(设备自管):idle(t, delta) 每帧调用,t 为设备本地时间
  setIdle(fn) {
    this._idle = fn;
    return this;
  }

  // 重置设备本地时间(恢复初始相位;T-045 时钟系统"重置"用)
  reset() {
    this._animT = 0;
    return this;
  }

  // 统一运动驱动入口:所有 Equipment 设备每帧调一次(推荐在 main.js 主循环统一驱动)
  // delta 为帧间隔(秒);本地时间累积已含 timeScale 倍率,暂停时不推进
  update(delta) {
    if (this.paused) return;
    this._animT += delta * this.timeScale;
    if (this._idle) this._idle(this._animT, delta);
  }
}
