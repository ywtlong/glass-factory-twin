// 全局仿真时钟(T-045,M4 收官):1x / 5x / 30x 快进、暂停/播放、重置
// 定位:全厂仿真(玻璃状态机 / 设备动画 / 辊道输送 / 生产调度 / AGV / 堆垛机)
//      的"统一时间源" —— 主循环把"真实帧间隔 × 倍率"的有效仿真 delta 派发给
//      所有仿真模块;暂停时 delta = 0(全仿真冻结,渲染与相机仍实时可观察);
//      重置时全局回到初始状态(设备动画相位 / 在制玻璃 / 订单队列 / 物流位姿)。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— node 可冒烟测试(与 cut-trace / line-anim /
//     temper-anim / agv-nav / asrs-anim / scheduler 同构,三件套模式);
//  ② 倍率 —— setSpeed(v) 支持 1x / 5x / 30x 演示档位,也接受任意 >0 数值
//     (演示控制条/自动化可随时切换;30x 时 1 秒真实时间 = 30 秒仿真时间,
//     玻璃状态机以 30 倍速流转,钢化炉 85s 通过时间 3 秒内走完,演示冲击力强);
//  ③ 暂停 —— togglePause() / setPaused(bool):暂停时 tick 返回 0,各仿真
//     模块以 delta=0 自然冻结(设备动画 t 不变、玻璃不流转、粒子不动),
//     渲染循环继续跑(相机仍可旋转观察,画面定格在"暂停瞬间");
//  ④ 重置 —— reset():simTime 归零 + 恢复 1x 播放 + 触发 onReset 回调
//     (main.js 注册:设备/状态机/调度器/输送/AGV/堆垛机/磨削包络全部回初始);
//  ⑤ 时间语义 —— simTime 为累计仿真时间(秒,1x 基准),与 glassFlow.time
//     同源同步增长(调度器 drip 用 glassFlow.time 作时钟,倍速天然联动)。

export class SimClock {
  constructor() {
    this.speed = 1;      // 时间倍率(1x / 5x / 30x;任意 >0 数值也接受)
    this.paused = false; // 暂停开关(暂停 = 仿真冻结,渲染与相机仍实时)
    this.simTime = 0;    // 累计仿真时间(秒,1x 基准;看板显示用)
    this._resets = [];   // 重置回调列表(全局"回到初始状态"的注册点)
  }

  // 每帧调用:rawDelta 为真实帧间隔(秒,main.js 已钳制大时间步)。
  // 返回本帧"有效仿真 delta":暂停返回 0;否则 rawDelta × speed。
  // simTime 同步累积(暂停不累积)。
  tick(rawDelta) {
    const d = Number.isFinite(rawDelta) && rawDelta > 0 ? rawDelta : 0; // 非法/负值钳 0
    const eff = this.paused ? 0 : d * this.speed;
    this.simTime += eff;
    return eff;
  }

  // 设置倍率(1x / 5x / 30x 演示档位;任意 >0 数值也接受,非法值忽略)
  setSpeed(v) {
    if (Number.isFinite(v) && v > 0) this.speed = v;
    return this;
  }

  // 切换暂停 / 播放
  togglePause() {
    this.paused = !this.paused;
    return this;
  }

  // 显式设置暂停状态(演示控制条/自动化用)
  setPaused(v) {
    this.paused = !!v;
    return this;
  }

  // 注册重置回调(main.js 注册:设备/状态机/调度器/输送/AGV/堆垛机/包络)
  onReset(fn) {
    if (typeof fn === 'function') this._resets.push(fn);
    return this;
  }

  // 重置:仿真时间归零 + 恢复 1x 播放 + 按注册顺序执行全局回调。
  // 注意:重置不改变 speed/paused 之外的状态的语义 —— 即"回到开场状态"。
  reset() {
    this.simTime = 0;
    this.speed = 1;
    this.paused = false;
    this._resets.forEach((fn) => fn());
    return this;
  }
}
