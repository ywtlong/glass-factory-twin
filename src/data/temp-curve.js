// 钢化炉温度曲线模拟器(T-048,M5 数据驾驶舱第三任务):钢化炉各区温度实时曲线
// 定位:M5"数据驾驶舱"第三块 —— 数据孪生层(PLAN 第 2 节"数据孪生 |
//     演示级仿真(telemetry 模拟器)")。纯逻辑、零 THREE/DOM 依赖,node 可直接测试;
//     与 T-046 KpiSim(有状态)/ T-047 LineStatus(纯派生)同"纯逻辑模块 +
//     UI 组件 + main.js 驱动"三件套,本模块为有状态(需积累历史曲线)。
// 数据来源(main.js 每帧传入 ctx):
//   ① temperingCount —— 钢化状态在制玻璃数(stats().perState['钢化'],玻璃吸热负荷);
// 温度模型(演示级,确定性可复现):
//   ① 每区设定温度 set[i](预热 620 / 高温 700 / 均热 720 / 保温 680,与 T-023
//      热电偶数显屏 FURNACE.thermo.temps 严格一致,测试断言);
//   ② 实际温度 = 设定 − 玻璃吸热(dip × load)+ 慢漂移 sin 波(错相位)+ 微噪声,
//      热惯性一阶平滑(thermal.rc)模拟炉温变化"慢而稳";
//   ③ 吸热负荷 load = 钢化在制数 ÷ 满炉容量(loadCapacity 16,与 T-047
//      linesPanel.capacity.tempering 同源),一阶平滑 —— 玻璃进炉 → 炉温小幅
//      下探,出料 → 回升,曲线随玻璃流转实时跳动(演示"数据在眼前变化");
//   ④ 采样:每 interval 秒向环形缓冲追加一个采样点(每区一值),保留最近
//      window 点(时间窗滚动)—— canvas 曲线随采样滚动。
// 语义:
//   · update(delta, {temperingCount}) 由主循环每帧调用;delta=0(暂停)冻结
//     (不推进/不采样)—— 与 T-045 时钟系统天然一致;
//   · reset() 随时钟重置:历史清空、负荷归零、温度回到"热态欠温"(set − warmup,
//     设备运行中的开场状态,随后平滑趋近设定 —— 非冷启动,与玻璃 85s 后才到炉
//     不冲突);
//   · snapshot() 输出展示快照(面板绘制 / 数显屏联动 / __TEMP_CURVE__ 调试钩子共用)。
import { SIM } from '../config/simulation-config.js';
import { mulberry32 } from './kpi.js'; // 复用 T-046 确定性伪随机(同 seed 序列可复现)

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class TempSim {
  constructor(cfg = SIM.tempCurve, { seed = 20260805 } = {}) {
    this.cfg = cfg;
    this._rng = mulberry32(seed);
    this.reset();
  }

  reset() {
    this.simT = 0; // 累计仿真时间(秒,与状态机 time 同源)
    this.load = 0; // 炉内吸热负荷(0..1,一阶平滑)
    this._nextSampleT = 0; // 下次采样时刻(重置后首帧立即采样)
    this.history = []; // 采样历史:[{ t, vals[4] }],队首最老(窗口滚动)
    this.cur = this.cfg.temps.map((s) => +(s - this.cfg.warmup).toFixed(3)); // 当前温度(热态欠温起点)
  }

  // 每帧推进(ctx = { temperingCount, temperLoad }):钢化在制数 → 吸热负荷 → 各区实时温度
  update(delta, ctx = {}) {
    if (!(delta > 0)) return this; // 暂停/非法 delta:整厂冻结,温度同步冻结
    const cfg = this.cfg;
    this.simT += delta;

    // ① 吸热负荷:钢化在制数 ÷ 满炉容量(16,与 T-047 同源),一阶平滑;
    //    U-05 工艺参数联动:ctx.temperLoad(厚度加权在制数,厚玻璃吸热多 → 炉温微降)
    //    优先,缺省回退纯计数(向后兼容)
    const n = Math.max(0, ctx.temperLoad !== undefined ? ctx.temperLoad : (ctx.temperingCount || 0));
    const tgt = clamp01(n / cfg.loadCapacity);
    this.load += (tgt - this.load) * Math.min(1, delta / cfg.load.rc);

    // ② 各区温度:设定 − 吸热 + 慢漂移(错相位)+ 微噪声,热惯性平滑
    for (let i = 0; i < cfg.temps.length; i++) {
      const wave = cfg.wave.amp * Math.sin((this.simT * 2 * Math.PI) / cfg.wave.period + cfg.wave.phase[i]);
      const noise = (this._rng() - 0.5) * cfg.noise.amp;
      const tgtT = cfg.temps[i] - cfg.load.dip * this.load + wave + noise;
      this.cur[i] += (tgtT - this.cur[i]) * Math.min(1, delta / cfg.thermal.rc);
    }

    // ③ 采样:到点追加(环形缓冲,窗口滚动)
    if (this.simT >= this._nextSampleT) {
      this._nextSampleT = this.simT + cfg.interval;
      this.history.push({ t: +this.simT.toFixed(2), vals: this.cur.map((v) => +v.toFixed(2)) });
      if (this.history.length > cfg.window) this.history.shift();
    }
    return this;
  }

  // 展示快照(面板绘制 / 数显屏联动 / 调试钩子共用)
  snapshot() {
    const cfg = this.cfg;
    return {
      simT: +this.simT.toFixed(1),
      load: +this.load.toFixed(3), // 0..1(内部精度,测试用)
      loadPct: +(this.load * 100).toFixed(0), // 炉内负荷百分比(面板展示)
      zones: cfg.temps.map((s, i) => ({
        name: cfg.names[i],
        set: s, // 设定温度(℃)
        cur: +this.cur[i].toFixed(1), // 当前温度(℃)
        color: cfg.colors[i], // 曲线/图例色
        history: this.history.map((h) => h.vals[i]), // 该区温度序列(时间轴共享)
      })),
      timeAxis: this.history.map((h) => h.t), // 时间轴(与各区曲线一一对应,秒)
      range: { min: cfg.range.min, max: cfg.range.max }, // 曲线 y 轴范围(℃)
      window: cfg.window,
      interval: cfg.interval,
    };
  }
}

// T-085 发热丝亮度温度因子(真实设备对比改进 · 附录 B 待办第 2 条落地):
// 真实钢化炉 PID 控温 —— 冷炉/欠温时发热丝满功率、辐射最强;温度趋近设定后
// 功率回落,发热丝"亮橙→暗红"随炉温变化(热辐射可视化的物理直觉:炉温越高
// 越亮越白,炉温低时暗红)。映射为"炉温 → 亮度比例"纯函数(node 可测):
//   · temp < minT    → dim(暗红下限,如 450℃ 以下保持暗红不熄灭);
//   · temp ≥ refT    → 1.0(满亮,与稳态设定一致,视觉零回归);
//   · 中间线性插值(clamp)。
// 参数集中 config/equipment-config.js FURNACE.wire.tempFactor,main.js 的
// furnace.setIdle 用各区实时温度(tempSim.cur[zi],与 T-048 温度曲线/数显屏同源)
// 调制分区发热丝 emissiveIntensity —— 开场"热态欠温"炉膛略暗、随回热逐渐亮起。
export function heaterGlowFactor(temp, minT = 450, refT = 700, dim = 0.35) {
  const mn = Number(minT);
  const rf = Number(refT);
  const dm = Number(dim);
  if (!Number.isFinite(temp) || !Number.isFinite(mn) || !Number.isFinite(rf) || !Number.isFinite(dm)) return dm;
  const span = rf - mn;
  if (!(span > 0)) return dm;
  const v = (temp - mn) / span;
  return dm + (1 - dm) * clamp01(v);
}
