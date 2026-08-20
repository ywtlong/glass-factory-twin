// 实时 KPI 模拟器(T-046,M5 数据驾驶舱开局):产量 / 良率 / 能耗 / OEE 实时跳动
// 定位:M5"数据驾驶舱"的第一块基石 —— 数据孪生层(PLAN 第 2 节"数据孪生 |
//     演示级仿真(telemetry 模拟器)")。纯逻辑、零 THREE/DOM 依赖,node 可直接测试。
// 数据来源(main.js 每帧传入 ctx):
//   ① 产量(累计合格片数 + 速率 片/h):状态机完工数(finished)逐片判定合格/废品
//     (演示级废品率 defectRate,确定性伪随机可复现);速率 = 最近窗口秒内完工
//     事件数 ÷ 窗口 × 3600,一阶平滑防抖动;
//   ② 良率:合格 ÷ 总产出(质量指标,≈ 97%+ 轻微跳动);
//   ③ 能耗:当前功率 kW = 基础负载 + AGV/堆垛机持续运行 + 各工位"有无在制玻璃"
//     × 单台设备功率(钢化炉 320kW 全厂能耗大户);累计 kWh = 功率 × 仿真 Δt 积分
//     (为 T-052 能耗分析分项仪表铺路);
//   ④ OEE = 可用性 × 性能 × 质量:可用性慢漂移 sin 波(模拟计划维护/换型停机),
//     性能为演示级波动(真实接入后由"实际速率 ÷ 理论速率"驱动,参数位已留)。
// 语义:
//   · update(delta, ctx) 由主循环每帧调用;delta=0(暂停)时整厂冻结,KPI 同步冻结
//     (产量/能耗不累计、速率不变化)—— 与 T-045 时钟系统天然一致;
//   · reset() 随时钟重置全部归零(可用性回到基准、事件队列清空);
//   · snapshot() 输出展示快照(UI 面板 / 调试钩子共用)。
import { SIM } from '../config/simulation-config.js';

// 确定性伪随机(mulberry32):同 seed 序列可复现,冒烟测试/无头验证数值稳定
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class KpiSim {
  constructor(cfg = SIM.kpi, { seed = 20260804 } = {}) {
    this.cfg = cfg;
    this._rng = mulberry32(seed); // 确定性伪随机(合格/废品判定 + 波动噪声)
    this.reset();
  }

  reset() {
    this.simT = 0; // KPI 累计仿真时间(秒,与状态机 time 同源)
    this.output = 0; // 总产出(合格 + 废品)
    this.good = 0; // 合格品(展示产量主值)
    this.rejects = 0; // 废品(仅内部统计,良率 = good/output)
    this.energyKwh = 0; // 累计能耗(kWh)
    this.powerKw = 0; // 当前功率(kW)
    this.rate = 0; // 产量速率(片/h,一阶平滑)
    this.avail = 0; // 可用性 OEE-A(计划运行占比,慢漂移)
    this.perf = 0; // 性能 OEE-P(演示级波动)
    this.quality = 1; // 质量 OEE-Q(合格率,无产出时为 1)
    this.oee = 0; // OEE = A × P × Q
    this.wip = 0; // T-117 在制品 WIP(全厂各工序在制片数总和,不含成品)
    this.loadRate = 0; // T-117 钢化炉装载率(钢化在制 ÷ 满炉容量 16)
    this.loadOcc = 0; // T-117 钢化炉内在制(片)
    this.loadCap = 0; // T-117 钢化炉满炉容量(片,与 linesPanel.capacity.tempering 同源)
    this.bufferRate = 0; // T-117 缓存占用率(理片笼/汇流缓存台占用槽数占比)
    this.bufferOcc = 0; // T-117 缓存占用槽数(≈ 3D 场景理片笼/汇流台玻璃数)
    this.bufferCap = 0; // T-117 缓存总槽数(与 HARP_RACKS/MERGE_TABLES 配置一致)
    this._evts = []; // 完工事件时间戳队列(速率滑动窗口)
    this._prevFinished = 0; // 上次检测到的状态机完工数(增量判定)
  }

  // T-117 缓存占用静态基数(理片笼/汇流台占用槽数):main.js 由场景设施配置
  // (HARP_RACKS glassCount 之和 + MERGE_TABLES glassCount)计算传入 ctx.buffer;
  // 内部叠加演示级波动(模拟理片进出)后输出 —— 与 3D 场景占用一致又"实时跳动"
  _bufferCtx(ctx = {}) {
    const b = ctx.buffer || {};
    const cap = Number.isFinite(b.capacity) && b.capacity > 0 ? b.capacity : 0;
    const occ = Number.isFinite(b.occupied) ? Math.max(0, Math.min(b.occupied, cap)) : 0;
    return { cap, occ };
  }

  // 每帧推进(ctx = { finished, perState }):
  //   finished   —— 状态机累计完工数(stats().finished,单调不减)
  //   perState   —— 各状态在制分布(stats().perState,键 = 中文状态名)
  update(delta, ctx = {}) {
    if (!(delta > 0)) return this; // 暂停/非法 delta:整厂冻结,KPI 同步冻结
    const cfg = this.cfg;
    this.simT += delta;

    // ① 完工检测:状态机完工数增量 → 逐片判定合格/废品 + 登记完工事件
    const newDone = Math.max(0, (ctx.finished || 0) - this._prevFinished);
    for (let i = 0; i < newDone; i++) {
      this._evts.push(this.simT);
      this.output += 1;
      // U-03 真实缺陷优先:异常引擎(磨边崩边/返工不合格)登记的缺陷配额先消耗,
      // 配额用尽才回退随机 defectRate —— 良率/一次合格率由真实生产异常驱动
      // (ctx 无 defectQuota 时行为与旧版完全一致,向后兼容)
      if ((ctx.defectQuota || 0) > 0) {
        ctx.defectQuota -= 1;
        this.rejects += 1;
      } else if (this._rng() >= cfg.quality.defectRate) this.good += 1;
      else this.rejects += 1;
    }
    this._prevFinished = ctx.finished || 0;

    // ② 产量速率:窗口内完工事件数 ÷ 窗口 × 3600(片/h),一阶平滑
    const win = cfg.rate.window;
    while (this._evts.length && this._evts[0] <= this.simT - win) this._evts.shift();
    const inst = (this._evts.length / win) * 3600;
    this.rate += (inst - this.rate) * Math.min(1, delta / cfg.rate.sm);

    // ③ 能耗:基础 + AGV/堆垛机持续 + 各工位"有无在制" × 单台设备功率
    const en = cfg.energy;
    let kw = en.base + en.agv + en.asrs;
    if (ctx.perState) {
      for (const [stateName, pw] of Object.entries(en.equip)) {
        if (ctx.perState[stateName] > 0) kw += pw; // 该工位有在制玻璃 → 设备运行中
      }
    }
    this.powerKw = kw;
    this.energyKwh += (kw / 1000) * delta; // kW × h

    // ④ 可用性:base + 慢漂移 sin 波 + 微噪声(计划维护/换型停机模拟),钳 [0.8,1]
    const av = cfg.avail;
    this.avail = clamp(
      av.base + av.amp * Math.sin((this.simT * 2 * Math.PI) / av.period) + (this._rng() - 0.5) * av.noise,
      0.8,
      1
    );

    // ⑤ 性能:base + 慢漂移 + 微噪声,钳 [0.6,1](演示级;真实接入由速率/理论驱动)
    const pf = cfg.perf;
    this.perf = clamp(
      pf.base + pf.amp * Math.sin((this.simT * 2 * Math.PI) / pf.period) + (this._rng() - 0.5) * pf.noise,
      0.6,
      1
    );

    // ⑥ 质量:合格 ÷ 总产出(无产出保持 1 = 未生产无废品)
    this.quality = this.output > 0 ? this.good / this.output : 1;

    // ⑦ OEE = 可用性 × 性能 × 质量
    this.oee = this.avail * this.perf * this.quality;

    // ⑧ T-117 在制品 WIP:全厂各工序在制片数总和(不含成品)
    //    —— 真实 MES 产线看板标配"工序实时在制品"(银锐智能/甘肃中元)
    let wip = 0;
    if (ctx.perState) {
      for (const [stateName, n] of Object.entries(ctx.perState)) {
        if (stateName !== '成品' && n > 0) wip += n;
      }
    }
    this.wip = wip;

    // ⑨ T-117 钢化炉装载率:钢化在制 ÷ 满炉容量(与 linesPanel.capacity.tempering
    //    / tempCurve.loadCapacity 同源 16)钳 [0,1] —— 真实玻璃厂核心过程指标
    const lr = cfg.loadRate || {};
    const capLoad = Number.isFinite(lr.capacity) && lr.capacity > 0 ? lr.capacity : 16;
    this.loadCap = capLoad;
    this.loadOcc = Math.min((ctx.perState && ctx.perState['钢化']) || 0, capLoad);
    this.loadRate = this.loadOcc / capLoad;

    // ⑩ T-117 缓存占用率:场景设施静态占用基数 + 演示级波动(理片进出动态调度)
    const buf = this._bufferCtx(ctx);
    this.bufferCap = buf.cap;
    const bf = cfg.buffer || {};
    if (buf.cap > 0) {
      const base = clamp(buf.occ / buf.cap, 0, 1);
      const wave = (bf.amp || 0) * Math.sin((this.simT * 2 * Math.PI) / (bf.period || 260)) +
        (this._rng() - 0.5) * (bf.noise || 0.02);
      const hi = bf.max ?? 0.95;
      const lo = bf.min ?? 0.3;
      this.bufferRate = clamp(base + wave, lo, hi);
      this.bufferOcc = Math.round(this.bufferRate * buf.cap);
    } else {
      // 无 ctx.buffer(防御):回退纯波动模型,占用 = 容量 × 率(自洽)
      const hi = bf.max ?? 0.95;
      const lo = bf.min ?? 0.3;
      this.bufferRate = clamp(
        (bf.base ?? 0.68) + (bf.amp || 0) * Math.sin((this.simT * 2 * Math.PI) / (bf.period || 260)) +
          (this._rng() - 0.5) * (bf.noise || 0.02),
        lo,
        hi
      );
      this.bufferCap = 0;
      this.bufferOcc = 0;
    }
    return this;
  }

  // 展示快照(UI 面板 / __KPI__ 调试钩子共用)
  snapshot() {
    return {
      simT: +this.simT.toFixed(1),
      output: this.output, // 总产出(含废品)
      good: this.good, // 合格品(产量主值)
      rejects: this.rejects,
      rate: +this.rate.toFixed(0), // 片/h
      quality: +this.quality.toFixed(4), // 0..1
      powerKw: +this.powerKw.toFixed(1), // kW
      energyKwh: +this.energyKwh.toFixed(1), // kWh
      avail: +this.avail.toFixed(4),
      perf: +this.perf.toFixed(4),
      oee: +this.oee.toFixed(4),
      wip: this.wip, // T-117 在制品 WIP(片)
      loadRate: +this.loadRate.toFixed(4), // T-117 钢化炉装载率 0..1
      loadOcc: this.loadOcc, // T-117 钢化炉内在制(片)
      loadCap: this.loadCap, // T-117 钢化炉满炉容量(片)
      bufferRate: +this.bufferRate.toFixed(4), // T-117 缓存占用率 0..1
      bufferOcc: this.bufferOcc, // T-117 缓存占用槽数(片)
      bufferCap: this.bufferCap, // T-117 缓存总槽数(片)
    };
  }
}
