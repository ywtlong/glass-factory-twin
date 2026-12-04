// 实时 KPI 模拟器(T-046,M5 数据驾驶舱开局):产量 / 良率 / 能耗 / OEE 实时跳动
// 定位:M5"数据驾驶舱"的第一块基石 —— 数据孪生层(PLAN 第 2 节"数据孪生 |
//     演示级仿真(telemetry 模拟器)")。纯逻辑、零 THREE/DOM 依赖,node 可直接测试。
// 数据来源(main.js 每帧传入 ctx):
//   ① 产量(**双口径**):【片口径】状态机完工数(finished)逐片判定合格/废品
//     (工序产出,片/h);【件口径】完工件数(unitsFinished)累计 + 件/h —— 中空单元
//     = 2 片玻璃 + 1 根铝框 = 1 件(A2 第 3 轮补,交付/产量口径以件为准)。
//     二者并列输出,不互相替代;ctx.unitsFinished 缺省时件口径退化为按片(向后兼容)。
//   ①a 产量(累计合格片数 + 速率 片/h):状态机完工数(finished)逐片判定合格/废品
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
    this.avail = 0; // 可用性 OEE-A(由生产连续性驱动)
    this.perf = 0; // 性能 OEE-P(实际速率 ÷ 理论速率)
    this._active = 0; // A4/真实性改进:生产活跃度(0~1,一阶平滑;停机时驱动 A 下降)
    this.quality = 1; // 质量 OEE-Q(合格率,无产出时为 1)
    this.oee = 0; // OEE = A × P × Q
    this.wip = 0; // T-117 在制品 WIP(全厂各工序在制片数总和,不含成品)
    this.loadRate = 0; // T-117 钢化炉装载率(钢化在制 ÷ 满炉容量 16)
    this.loadOcc = 0; // T-117 钢化炉内在制(片)
    this.loadCap = 0; // T-117 钢化炉满炉容量(片,与 linesPanel.capacity.tempering 同源)
    this.bufferRate = 0; // T-117 缓存占用率(理片笼/汇流缓存台占用槽数占比)
    this.bufferOcc = 0; // T-117 缓存占用槽数(≈ 3D 场景理片笼/汇流台玻璃数)
    this.bufferCap = 0; // T-117 缓存总槽数(与 HARP_RACKS/MERGE_TABLES 配置一致)
    // A2 第 3 轮(件/片双口径,2026-09-21):中空单元 = 2 片玻璃 + 1 根铝框 = 1 件,
    // 故"产量"存在两个真实口径 —— **片**(工序产出,逐片检)与 **件**(成品单元,交付口径)。
    // 状态机 stats() 已给出 unitsFinished(件,mate 不计件)与 wipUnits(投料单位)。
    this.units = 0; // 累计完工**件数**(成品单元口径,中空 2 片计 1 件)
    this.rateUnits = 0; // 产量速率(件/h,一阶平滑;与片/h 同窗异口径)
    this.wipUnits = 0; // 在制**投料单位**数(件口径,与 wip 片数并列)
    this._evtsUnits = []; // 完工**件**事件时间戳队列(件速率滑动窗口)
    this._prevUnits = 0; // 上次检测到的完工件数(增量判定)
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

    // ①' A2 第 3 轮:完工**件**检测(成品单元口径)。
    //   ctx.unitsFinished 缺省时**退化为按片**(1 片 = 1 件)—— 向后兼容旧调用方,
    //   亦符合"无齐套品类(夹胶/单件订单)片即件"的真实语义。
    const unitsDone = Number.isFinite(ctx.unitsFinished) ? ctx.unitsFinished : (ctx.finished || 0);
    const newUnits = Math.max(0, unitsDone - this._prevUnits);
    for (let i = 0; i < newUnits; i++) this._evtsUnits.push(this.simT);
    this.units += newUnits;
    this._prevUnits = unitsDone;

    // ② 产量速率:窗口内完工事件数 ÷ 窗口 × 3600(片/h),一阶平滑
    const win = cfg.rate.window;
    while (this._evts.length && this._evts[0] <= this.simT - win) this._evts.shift();
    const inst = (this._evts.length / win) * 3600;
    this.rate += (inst - this.rate) * Math.min(1, delta / cfg.rate.sm);

    // ②' A2 第 3 轮:件速率(同窗同平滑)。真实关系:件/h ≈ 片/h ÷ 每件片数
    //   (中空 2 片/件 → 件速率约为片速率一半),两个口径并列展示而非互相替代。
    while (this._evtsUnits.length && this._evtsUnits[0] <= this.simT - win) this._evtsUnits.shift();
    const instU = (this._evtsUnits.length / win) * 3600;
    this.rateUnits += (instU - this.rateUnits) * Math.min(1, delta / cfg.rate.sm);

    // ③ 能耗:基础 + AGV/堆垛机持续 + 各工位"**负载率 × 单台功率**"
    //    A4/真实性改进(2026-09-29):由二元开关(有/无在制)改为**按在制数比例加载** ——
    //    原实现 1 片与满炉 16 片同功耗,不真实。现 load = min(1, n / fullSheets) 线性加载,
    //    并保留待机功耗占比 idleFrac(设备空转亦有基础功耗:电机空载/控制/润滑)。
    const en = cfg.energy;
    let kw = en.base + en.agv + en.asrs;
    const idleFrac = Number.isFinite(en.idleFrac) ? en.idleFrac : 0.3;
    const fullSheets = Number.isFinite(en.fullSheets) && en.fullSheets > 0 ? en.fullSheets : 8;
    if (ctx.perState) {
      for (const [stateName, pw] of Object.entries(en.equip)) {
        const n = ctx.perState[stateName] || 0;
        if (n <= 0) continue; // 无在制 → 设备停机,不计功率
        const load = Math.min(1, n / fullSheets);
        kw += pw * (idleFrac + (1 - idleFrac) * load); // 待机段 + 负载段
      }
    }
    this.powerKw = kw;
    // 真实性改进(2026-09-29,P0-0 bug 修复):累计电能 = 功率 × 时间,秒须换算为**小时**。
    // 原式 `(kw / 1000) * delta` 把"kW·秒"当成 kWh(仅 ÷1000),**量纲错误 → 累计值虚高 3.6 倍**;
    // 正确:kW × (delta / 3600) = kWh。与 gas/water 通道的 ÷3600 换算保持一致(见 energy.js:76 注释)。
    this.energyKwh += kw * (delta / 3600); // kWh

    // ④ 可用性(A):**由实际生产连续性驱动**(A4/真实性改进 2026-09-29,替代原 sin 波 ——
    //    那与真实停机无关)。活跃度 = "有在制在流转 或 本帧有新完工" → 1,否则 0;
    //    一阶平滑后 A = base × (stopFloor + (1 − stopFloor) × 活跃度):
    //    满产取 base,全停(急停/换型清线/无单)取 base × stopFloor —— **停机时 A 真实下降**。
    const av = cfg.avail;
    const activeNow =
      newDone > 0 || (ctx.perState && Object.values(ctx.perState).some((n) => n > 0)) ? 1 : 0;
    const smA = Number.isFinite(av.sm) && av.sm > 0 ? av.sm : 20;
    this._active = (this._active || 0) + (activeNow - (this._active || 0)) * Math.min(1, delta / smA);
    const stopFloor = Number.isFinite(av.stopFloor) ? av.stopFloor : 0.6;
    this.avail = clamp(av.base * (stopFloor + (1 - stopFloor) * this._active), 0.5, 1);

    // ⑤ 性能(P):**由实际完工速率 ÷ 理论速率驱动**(替代 sin 波)。理论速率由连续钢化炉
    //    节拍**派生**(不硬编码):(typLen + gap) / speed = 秒/片 → 3600 / 秒 = 片/h
    //    (与 SIM.schedule.line 同源;缺配置时回退 6.14 s/片 ≈ 586 片/h)。
    //    真实因果:产线越慢(瓶颈/换型/待料/断料),P 越低。
    //    A4 第 6 轮(2026-10-04)量级标定:min 由 0.5 → 0.05 —— 0.5 会把半负荷
    //    (P≈0.45)/低负荷(P≈0.10)场景钳平成"恒 0.5",OEE 失去负荷敏感性;
    //    P 是速率比,理论下界 0,min 仅防御速率窗口切换瞬间的毛刺(见 simulation-config 注释)。
    const pf = cfg.perf;
    const ln = SIM.schedule && SIM.schedule.line;
    const secPerSheet = ln && ln.speed > 0 ? (ln.typLen + ln.gap) / ln.speed : 6.14;
    const theoryRate = 3600 / secPerSheet;
    const pMin = Number.isFinite(pf.min) ? pf.min : 0.05;
    this.perf = clamp(this.rate / theoryRate, pMin, 1);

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
    // ⑧' A2 第 3 轮:在制**投料单位**数(件口径)。ctx.wipUnits 缺省时退化为 = 在制片数。
    //   片数与投料单位数在有齐套品类时天然不等(中空 12 片 = 6 个单位),故二者并列输出。
    this.wipUnits = Number.isFinite(ctx.wipUnits) ? ctx.wipUnits : wip;

    // ⑨ T-117 钢化炉装载率:钢化在制 ÷ 满炉容量(与 linesPanel.capacity.tempering
    //    / tempCurve.loadCapacity 同源 16)钳 [0,1] —— 真实玻璃厂核心过程指标
    // A4 第 1 批(2026-09-22):回退值改为**直接取配置**(SIM.linesPanel.capacity.tempering),
    // 不再硬编码 16 —— 满炉容量只应有一个事实来源;魔数回退会在配置变更时静默漂移。
    const lr = cfg.loadRate || {};
    const cfgCap = SIM.linesPanel && SIM.linesPanel.capacity && SIM.linesPanel.capacity.tempering;
    let capLoad = lr.capacity;
    if (!(Number.isFinite(capLoad) && capLoad > 0)) capLoad = cfgCap; // 回退到配置(单一事实来源)
    if (!(Number.isFinite(capLoad) && capLoad > 0)) capLoad = 16; // 极端兜底(配置缺失时才走到)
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
      // A2 第 3 轮:件口径(成品单元)—— 与片口径并列输出,UI 双口径展示
      outUnits: this.units, // 累计完工件数(中空 2 片计 1 件)
      rateUnits: +this.rateUnits.toFixed(0), // 件/h
      wipUnits: this.wipUnits, // 在制投料单位数(件口径)
      loadRate: +this.loadRate.toFixed(4), // T-117 钢化炉装载率 0..1
      loadOcc: this.loadOcc, // T-117 钢化炉内在制(片)
      loadCap: this.loadCap, // T-117 钢化炉满炉容量(片)
      bufferRate: +this.bufferRate.toFixed(4), // T-117 缓存占用率 0..1
      bufferOcc: this.bufferOcc, // T-117 缓存占用槽数(片)
      bufferCap: this.bufferCap, // T-117 缓存总槽数(片)
    };
  }
}
