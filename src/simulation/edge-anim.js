// 磨边工艺动画核心逻辑(T-039):磨削负荷包络 + 水雾粒子步进
// 定位:M4"玻璃流转仿真"第四层 —— T-038 切割动画管"切割工位",
//      本模块管"磨边工位"的工艺动画逻辑:① 磨削负荷包络(GrindEnvelope):
//      EDGING 状态玻璃在带上时磨头高速磨削 + 水雾满喷,无玻璃时空转
//      (磨轮怠速 + 水雾停喷),包络一阶平滑过渡防转速/雾量突变(仿真
//      磨轮加减速惯性、喷淋阀开关特性);② 水雾粒子步进(mistStep):
//      T-025 内联粒子积分提取为纯函数,新增"重生概率门控" —— 粒子
//      寿命耗尽后按负荷(emit)概率决定是否重生,负荷归零即水雾自然
//      散去,负荷满则持续喷溅。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— 包络求值/粒子积分均可用 node 直接冒烟测试,
//     视觉 mesh 由 edging-machine.js 挂载、main.js 驱动;
//  ② 包络参数化 —— 时间常数(engage/disengage)来自 config/SIM.edging.envelope,
//     调整参数即改变磨削响应快慢;
//  ③ 粒子状态机 —— 每粒子 {位置, 速度, 寿命};寿命耗尽 → 按 emit 概率回
//     磨轮接触点重生(沿磨轮旋转方向甩出 + 上抛 + 重力回落),emit=0 时
//     粒子只衰减不重生,水雾在 1~2 秒内自然散尽。

// ---------- ① 磨削负荷包络(有状态:磨削启动/停止的平滑过渡) ----------
// 一阶指数平滑:level += (target - level) × (1 - exp(-delta/rc)),
// rc = 时间常数(秒),active=true 时 target=1(满负荷)、false 时 target=0(空转)。
// 磨轮转速(spin)与喷淋量(mist)各用独立包络:启磨快(engage 小)、停转慢
// (disengage 大,模拟飞轮惯性);喷淋开得快、关后残雾较快散尽。
export class GrindEnvelope {
  constructor(cfg) {
    this.cfg = cfg; // SIM.edging.envelope { spin:{engage,disengage}, mist:{engage,disengage} }
    this.spin = 0; // 磨轮负荷水平 0(空转)~1(满负荷磨削)
    this.mist = 0; // 水雾负荷水平 0(停喷)~1(满喷)
  }

  // 每帧调用:delta 帧间隔(秒),active 是否有 EDGING 玻璃在带(磨削进行中)
  // 返回 { active, spinLevel, mistLevel }(0~1,已收敛钳制)
  update(delta, active) {
    const t = active ? 1 : 0;
    this.spin = this._step(this.spin, t, delta, active ? this.cfg.spin.engage : this.cfg.spin.disengage);
    this.mist = this._step(this.mist, t, delta, active ? this.cfg.mist.engage : this.cfg.mist.disengage);
    return { active, spinLevel: this.spin, mistLevel: this.mist };
  }

  // 重置(T-045 时钟"重置"用):磨削/水雾负荷归零(空转状态;下帧起按
  // 是否有 EDGING 玻璃自然重新爬升)
  reset() {
    this.spin = 0;
    this.mist = 0;
    return this;
  }

  // 一阶平滑单步(rc 为时间常数;delta<=0 保持原值)
  _step(v, target, delta, rc) {
    if (!(delta > 0)) return v;
    const nv = v + (target - v) * (1 - Math.exp(-delta / rc));
    return Math.abs(nv - target) < 1e-4 ? target : nv; // 收敛钳制(消除浮点尾差)
  }
}

// ---------- ② 包络输出派生(负荷水平 → 设备驱动值) ----------
// lv: GrindEnvelope.update 返回的 { spinLevel, mistLevel };
// p: SIM.edging 配置段;
// 返回 { spinScale(磨轮速度插值系数 0~1), emit(水雾粒子重生概率 0~1) }
export function grindOutput(lv, p) {
  return {
    spinScale: lv.spinLevel, // 转速 = idle + (grind - idle) × spinScale
    emit: p.mist.emitIdle + (p.mist.emitGrind - p.mist.emitIdle) * lv.mistLevel,
  };
}

// S-06 锥形分布水雾初速(纯函数,便于单元测试):
//   真实磨边机冷却喷嘴沿磨轮法向 + 扩散角 30° 锥形喷洒(玻璃磨削冷却水雾行业惯例),
//   速度向量集中在主轴(沿磨轮切向 = ±Z)附近 ±30° 范围内,而非各向同性喷射;
//   主轴 = (0, 0, dir);扩散半角 = coneHalf;初速大小 = speed[0] + rand × (speed[1] - speed[0]);
//   极坐标 (θ, φ) 球冠均匀采样:θ ∈ [0, coneHalf],φ ∈ [0, 2π);
//   重力(g)自动产生"水珠抛物线回落"视觉,无需额外上扬偏置。
// 入参:dir = ±1(磨轮旋转方向),opts = { coneHalf, speed:[min,max] }
// 返回 {vx, vy, vz}
export function mistConeVelocity(dir, opts) {
  const coneHalf = Math.max(0, opts?.coneHalf ?? Math.PI / 6); // 默认 30° 锥
  const speedMin = opts?.speed?.[0] ?? 0.35;
  const speedMax = opts?.speed?.[1] ?? 0.95;
  // 球冠均匀采样(面积与 (1-cosθ) 线性,故 cosθ 均匀采样;不修正会偏向赤道 θ 大区)
  const cosTheta = 1 - Math.random() * (1 - Math.cos(coneHalf));
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const phi = Math.random() * Math.PI * 2;
  const speed = speedMin + Math.random() * (speedMax - speedMin);
  return {
    vx: sinTheta * Math.cos(phi) * speed,   // 横向飞散(锥侧)
    vy: sinTheta * Math.sin(phi) * speed,   // 上下(锥侧,正负随机)
    vz: cosTheta * speed * dir,             // 主轴(磨轮切向,dir 决定方向)
  };
}

// ---------- ③ 水雾粒子步进(纯函数,每帧调用一次;T-025 内联积分提取) ----------
// state: { count, positions, velocities, life, origin:[x,y,z] 喷射点(局部坐标),
//          dir:±1 磨轮甩水主方向 }
// delta: 帧间隔(秒);cfg: EDGING.spray 参数段({life:[min,max], g, coneHalf?});
// emit: 重生概率门控 0~1(磨削满喷=1,空转≈0.05 残雾,0=停喷水雾散去)
// 返回:本帧重生粒子数(测试可断言守恒/归零)
export function mistStep(state, delta, cfg, emit) {
  const { positions: pos, velocities: vel, life } = state;
  let reborn = 0;
  for (let i = 0; i < state.count; i++) {
    life[i] -= delta;
    if (life[i] <= 0) {
      // 寿命耗尽 → 按 emit 概率重生;负荷不足(emit 小)时保持死亡,水雾自然散去
      if (Math.random() >= emit) { life[i] = 0; continue; }
      pos[i * 3] = state.origin[0] + (Math.random() - 0.5) * 0.03;
      pos[i * 3 + 1] = state.origin[1] + (Math.random() - 0.5) * 0.03;
      pos[i * 3 + 2] = state.origin[2] + (Math.random() - 0.5) * 0.03;
      // S-06 锥形分布初速(沿磨轮法向 + 扩散半角 30°),替代原各向同性喷射
      const v = mistConeVelocity(state.dir, cfg);
      vel[i * 3] = v.vx;
      vel[i * 3 + 1] = v.vy;
      vel[i * 3 + 2] = v.vz;
      life[i] = cfg.life[0] + Math.random() * (cfg.life[1] - cfg.life[0]);
      reborn += 1;
      continue;
    }
    // 存活:按速度积分,重力令水雾回落(抛物线)
    pos[i * 3] += vel[i * 3] * delta;
    pos[i * 3 + 1] += vel[i * 3 + 1] * delta;
    pos[i * 3 + 2] += vel[i * 3 + 2] * delta;
    vel[i * 3 + 1] -= cfg.g * delta;
  }
  return reborn;
}
