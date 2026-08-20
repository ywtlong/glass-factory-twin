// 能耗分析模拟器(T-052,M5 数据驾驶舱第七任务):电 / 气 / 水三表仪表与曲线
// 定位:M5"数据驾驶舱"第七块 —— 数据孪生层(PLAN 第 2 节"数据孪生 |
//     演示级仿真(telemetry 模拟器)")。纯逻辑、零 THREE/DOM 依赖,node 可直接测试;
//     与 T-046 KpiSim / T-048 TempSim 同"纯逻辑模块 + UI 组件 + main.js 驱动"
//     三件套,本模块为有状态(需积累历史曲线)。
// 数据来源(main.js 每帧传入 ctx):
//   perState —— 状态机各状态在制分布(stats().perState,键 = 中文状态名);
// 三通道模型(演示级,确定性可复现):
//   ① 电(kW):与 T-046 KPI 能耗模型严格同源 —— 内部直接复用 SIM.kpi.energy
//      (基础 80 + AGV 3 + 堆垛机 5 + 各工位"有无在制>0" × 单台设备功率),
//      面板电功率与 KPI 卡"能耗 kW"逐位一致(测试断言);累计 kWh = 功率 × Δt 积分;
//   ② 气(m³/h):天然气 —— 全厂唯一燃气用户为连续钢化炉:值班燃气(待机小火/
//      保温)+ 燃烧峰值 × 钢化负荷(在制数 ÷ 满炉容量 16,与 T-047/T-048 同源),
//      一阶平滑(rc)防跳变 —— 钢化线满载时燃气爬升,空线时回值班流量;
//   ③ 水(m³/h):工艺用水 —— 公辅基础 + 相关工位"有无在制" × 单台流量
//      (磨边冷却喷淋 / 卧式清洗 / 中空立洗 / 风栅水冷),一阶平滑;
//   累计 m³ = 流量 × Δt 积分(÷3600,h 单位)。
// 曲线:三通道共用采样(每 interval 秒一个点,保留最近 window 点,窗口滚动),
//   采样值按各自 range 满量程归一化到 0~100% 同框绘制;曲线采样加确定性微噪声
//   (曲线细微抖动,"活"而不呆板;仪表卡当前值显示平滑值 = 滤波后读数)。
// 语义:
//   · update(delta, { perState }) 由主循环每帧调用;delta=0(暂停)冻结
//     (不推进/不采样/不累计)—— 与 T-045 时钟系统天然一致;
//   · reset() 随时钟重置:累计全部归零、历史清空、气/水流量回基础值
//     (电功率由 perState 派生,重置后随状态机重新分布);
//   · snapshot() 输出展示快照(面板绘制 / __ENERGY__ 调试钩子共用)。
import { SIM } from '../config/simulation-config.js';
import { mulberry32 } from './kpi.js'; // 复用 T-046 确定性伪随机(曲线微噪声)

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class EnergySim {
  constructor(cfg = SIM.energy, { seed = 20260806 } = {}) {
    this.cfg = cfg;
    this._rng = mulberry32(seed); // 确定性伪随机(曲线采样微噪声)
    this.reset();
  }

  reset() {
    this.simT = 0; // 累计仿真时间(秒,与状态机 time 同源)
    this.kw = 0; // 当前电功率(kW,由 perState 派生)
    this.kwh = 0; // 累计耗电(kWh)
    this.gasFlow = 0; // 当前燃气流量(m³/h,一阶平滑)
    this.gasM3 = 0; // 累计燃气(m³)
    this.waterFlow = 0; // 当前水流量(m³/h,一阶平滑)
    this.waterM3 = 0; // 累计用水(m³)
    this._nextSampleT = 0; // 下次采样时刻(重置后首帧立即采样)
    this.history = []; // 采样历史:[{ t, v[3] }] 电/气/水,队首最老(窗口滚动)
    this._energyBaseMul = 1; // U-09 班制能耗基线乘数(白班 1.0 / 夜班 0.7)
  }

  // 电功率计算:与 T-046 KPI 能耗模型逐字节同源(同一配置 SIM.kpi.energy,
  // 同一"有无在制>0 叠加一次"语义)—— 测试断言本函数结果 === kpiSim.powerKw
  electricKw(perState) {
    const en = SIM.kpi.energy;
    let kw = en.base + en.agv + en.asrs;
    if (perState) {
      for (const [stateName, pw] of Object.entries(en.equip)) {
        if (perState[stateName] > 0) kw += pw; // 该工位有在制玻璃 → 设备运行中
      }
    }
    return kw * (this._energyBaseMul || 1);
  }

  // 每帧推进(ctx = { perState }):在制分布 → 电/气/水三通道
  update(delta, { perState = {} } = {}) {
    if (!(delta > 0)) return this; // 暂停/非法 delta:整厂冻结,能耗同步冻结
    const cfg = this.cfg;
    this.simT += delta;

    // ① 电:功率 = KPI 同源模型(与 T-046 逐位一致),累计积分 kWh
    this.kw = this.electricKw(perState);
    this.kwh += (this.kw / 1000) * delta;

    // ② 气:值班 + 燃烧峰值 × 钢化负荷(在制 ÷ 满炉容量 16,与 T-047/T-048 同源),
    //    一阶平滑;累计 m³ = 流量 × Δt ÷ 3600
    const g = cfg.gas;
    const gasLoad = clamp01((perState['钢化'] || 0) / g.capacity);
    const tgtGas = g.base + g.burner * gasLoad;
    this.gasFlow += (tgtGas - this.gasFlow) * Math.min(1, delta / g.rc);
    this.gasM3 += (this.gasFlow / 3600) * delta;

    // ③ 水:公辅基础 + 相关工位"有无在制" × 单台流量,一阶平滑;累计同上
    const w = cfg.water;
    let tgtWater = w.base;
    for (const [stateName, fl] of Object.entries(w.equip)) {
      if (perState[stateName] > 0) tgtWater += fl;
    }
    this.waterFlow += (tgtWater - this.waterFlow) * Math.min(1, delta / w.rc);
    this.waterM3 += (this.waterFlow / 3600) * delta;

    // ④ 采样:到点追加(环形缓冲,窗口滚动);曲线值 = 平滑值 + 确定性微噪声
    //    (曲线抖动,仪表卡当前值仍显示平滑值 = 滤波后读数)
    if (this.simT >= this._nextSampleT) {
      this._nextSampleT = this.simT + cfg.curve.interval;
      const nz = cfg.curve.noise;
      this.history.push({
        t: +this.simT.toFixed(2),
        v: [
          +this.kw.toFixed(2), // 电(kW,无噪声 —— 与 KPI 严格同源)
          +Math.max(0, this.gasFlow + (this._rng() - 0.5) * nz.gas).toFixed(3),
          +Math.max(0, this.waterFlow + (this._rng() - 0.5) * nz.water).toFixed(3),
        ],
      });
      if (this.history.length > cfg.curve.window) this.history.shift();
    }
    return this;
  }

  // 展示快照(面板绘制 / 调试钩子共用)
  snapshot() {
    const cfg = this.cfg;
    const mk = (key, name, unit, max, color, cur, total, totalUnit, idx) => ({
      key,
      name,
      unit,
      max, // 归一化满量程(canvas 0~100% 刻度)
      color, // 曲线/仪表主题色
      cur, // 当前值(仪表卡,平滑后读数)
      total, // 累计值
      totalUnit, // 累计单位
      history: this.history.map((h) => h.v[idx]), // 该通道曲线序列(时间轴共享)
    });
    return {
      simT: +this.simT.toFixed(1),
      electric: { kw: +this.kw.toFixed(1), kwh: +this.kwh.toFixed(1) },
      gas: { flow: +this.gasFlow.toFixed(1), m3: +this.gasM3.toFixed(1) },
      water: { flow: +this.waterFlow.toFixed(1), m3: +this.waterM3.toFixed(1) },
      series: [
        mk('electric', '电', 'kW', cfg.range.electric, cfg.colors.electric, this.kw, this.kwh, 'kWh', 0),
        mk('gas', '气', 'm³/h', cfg.range.gas, cfg.colors.gas, this.gasFlow, this.gasM3, 'm³', 1),
        mk('water', '水', 'm³/h', cfg.range.water, cfg.colors.water, this.waterFlow, this.waterM3, 'm³', 2),
      ],
      timeAxis: this.history.map((h) => h.t), // 时间轴(与三通道曲线一一对应,秒)
      window: cfg.curve.window,
      interval: cfg.curve.interval,
    };
  }
}

// U-09 班制能耗基线联动(测试接口):班次引擎每帧传入 energyBaseMul(白班 1.0 / 夜班 0.7),
// 直接乘入电功率计算(electricKw),燃气/水基础值同步缩放。
EnergySim.prototype.setEnergyBaseMul = function(mul) {
  this._energyBaseMul = Math.max(0.01, Math.min(2, mul ?? 1));
};

// ---------- 导出测试用常量 ----------
export const _clamp01 = clamp01;
