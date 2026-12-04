// 生产调度模拟(T-044,M4 收官前):订单 → 切割尺寸分配 → 产线排程 → 节拍计算
// 定位:M4"玻璃流转仿真"的调度计划层 —— 玻璃状态机(T-036)管"单片怎么流转",
//      本模块管"订单怎么拆成切割任务、整厂产能怎么排、订单多久完工"。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— 与 T-036~T-043 各仿真模块一致,node 冒烟可测;
//  ② 时钟同步 —— 调度器用状态机仿真时间(glassFlow.time)驱动下发,与 T-045
//     时钟系统(倍速/暂停/重置)天然同步,不另设时钟;
//  ③ 切割尺寸分配(套料估算):原片 2440×3660 大板(与 T-033 原片堆场规格一致),
//     订单成片按"横排/90° 旋转排两种排向取最多"估算每原片可切片数,再算需几张
//     原片;每片标 sheet(第几张原片)/onSheet(板上第几片),供看板/演示展示;
//  ④ 产线排程:每片按工艺路线(待切割→切割→磨边→清洗→钢化→[中空|夹胶]→成品)
//     生成各工位计划时间轴;切割机为单机产能(串行日历:下一片不得早于前片切完);
//     订单完工预计 = 下单时刻 + 首片通过时间 + (片数-1)×订单下发节拍
//     (演示级:下发节拍取 max(进厂间隔, 瓶颈节拍),反映瓶颈产能约束);
//  ⑤ 节拍计算:单机工序节拍 = 本工序时长(stageDuration);连续钢化炉节拍 =
//     片距(玻璃行进长+安全间距)÷ 链速(连续输送,非"通过时间 85s");
//     产线节拍(瓶颈)= 各工序节拍最大值;工位利用率 = 工序节拍 ÷ 瓶颈节拍。
import { SIM } from '../config/simulation-config.js';

// 品种名 → 品种配置(白玻/超白/绿玻/灰玻;找不到回退白玻,避免订单规格引用失效)
export function tintOf(name, cfg = SIM) {
  return cfg.glassTypes.find((t) => t.name === name) || cfg.glassTypes[0];
}

// ------------------------------------------------------------
// 切割尺寸分配(套料估算,纯函数)
// ------------------------------------------------------------

// 一张原片(w×h)内排成片(pw×ph)可切的最大片数:横排(宽对宽)+ 90° 旋转排取最大。
// 单片任一边超过原片对应边 → 0(演示级不支持拼板,按"一板一片"兜底)。
export function perSheet({ pw, ph }, { w, h }) {
  if (pw <= 0 || ph <= 0 || pw > w || ph > h) return 0;
  const a = Math.floor(w / pw) * Math.floor(h / ph); // 成片宽对原片宽
  const b = Math.floor(w / ph) * Math.floor(h / pw); // 成片旋转 90° 排
  return Math.max(a, b);
}

// 订单规格行(item:{w,h,count})→ 切割计划:
//   { perSheet 每原片可切片数, sheets 需几张原片, tasks 切割任务列表
//     [{sheet 原片序号, onSheet 板上序号, nSheets}] }
// perSheet=0(单片超板)时按"一板一片"兜底,不除零。
export function planSheet(item, sheet) {
  const ps = perSheet({ pw: item.w, ph: item.h }, sheet);
  const per = ps > 0 ? ps : 1;
  const sheets = Math.ceil(item.count / per);
  const tasks = [];
  for (let i = 0; i < item.count; i++) {
    tasks.push({ sheet: Math.floor(i / per) + 1, onSheet: (i % per) + 1, nSheets: sheets });
  }
  return { perSheet: ps, sheets, tasks };
}

// ------------------------------------------------------------
// 节拍计算(纯函数)
// ------------------------------------------------------------

// 钢化炉节拍(秒/片):连续输送炉,相邻片中心距 = 玻璃行进长 + 安全间距,除以链速。
// 注意与"通过时间"(stageDuration.TEMPERING 85s,单片炉内总时长)区分:
//   通过时间决定"一片何时出炉",炉节拍决定"相邻两片何时出炉"(连续产能)。
export function lineTakt(cfg = SIM) {
  const ln = cfg.schedule.line;
  return (ln.typLen + ln.gap) / ln.speed;
}

// 全工序节拍表:单机工序 = 本工序时长;钢化炉 = 连续炉片距节拍。
export function stageTakts(cfg = SIM) {
  const out = {
    PENDING_CUT: cfg.stageDuration.PENDING_CUT || 8, // 上片/待切(人工/供料节拍)
    CUTTING: cfg.stageDuration.CUTTING, // 切割机单机
    EDGING: cfg.stageDuration.EDGING, // 磨边机单机
    WASHING: cfg.stageDuration.WASHING, // 清洗机单机
    TEMPERING: lineTakt(cfg), // 连续钢化炉(片距 ÷ 链速)
    INSULATING: cfg.stageDuration.INSULATING, // 中空线单机链(合片+打胶)
    LAMINATING: cfg.stageDuration.LAMINATING, // 夹胶线单机链(合片+辊压+釜)
  };
  return out;
}

// 瓶颈工序(节拍最大者):返回 {key 状态键, name 中文名, takt 节拍秒}
export function bottleneck(cfg = SIM) {
  const ts = stageTakts(cfg);
  let key = 'CUTTING';
  for (const k of Object.keys(ts)) if (ts[k] > ts[key]) key = k;
  return { key, name: SIM.states[key], takt: ts[key] };
}

// 各工位利用率(0..1):工序节拍 ÷ 瓶颈节拍(瓶颈=1,其余按产能占比)
export function utilizations(cfg = SIM) {
  const ts = stageTakts(cfg);
  const bn = Math.max(...Object.values(ts));
  const out = {};
  for (const k of Object.keys(ts)) out[k] = +(ts[k] / bn).toFixed(3);
  return out;
}

// ------------------------------------------------------------
// 订单调度器(状态类:订单池 + 下发节奏 + 排程)
// ------------------------------------------------------------
export class Scheduler {
  constructor(sch = SIM.schedule) {
    this.cfg = sch;
    this.orders = []; // 已下发订单(含切割计划/排程/进度)
    this._seq = 0; // 订单序号
    this._queue = []; // 待下发订单片 [{releaseAt, orderId, spec}]
    this._cutCal = 0; // 切割机日历:下一片可开始切割的仿真时刻(单机串行)
    this.released = 0; // 已下发到状态机的片数
    this.holdUntil = 0; // U-04 换型锁:换型期间(now < holdUntil)不下发订单片(排程损失)
  }

  _nextOrderId() {
    this._seq += 1;
    return `PO-${String(this._seq).padStart(3, '0')}`;
  }

  // 订单类型 → 工艺路线状态键序列(钢化后按类型分支;成品为终态)
  routeOf(type) {
    const ot = SIM.orderTypes.find((o) => o.id === type);
    const branch = ot ? ot.branch : 'INSULATING';
    return ['PENDING_CUT', 'CUTTING', 'EDGING', 'WASHING', 'TEMPERING', branch, 'FINISHED'];
  }

  // 单片通过时间(秒):工艺路线各工位时长之和(含待切与成品 0)
  routeTime(type) {
    const dur = SIM.stageDuration;
    return this.routeOf(type).reduce((s, k) => s + (dur[k] || 0), 0);
  }

  // 当前产线节拍 = 瓶颈工序节拍(订单完工预计的分母)
  takt() {
    return bottleneck(SIM).takt;
  }

  // A2 第 2 轮:每**件**消耗的玻璃片数(中空 = 2 片/件,依 SIM.kitting;其它品类 1)
  // 注意:构造函数注入的是 **SIM.schedule 子配置**(只含排程参数),故齐套规则与订单类型
  //   需从**模块级 SIM** 读取,不能用 this.cfg(否则恒取不到 → 件/片口径失效)。
  _panesPerUnit(type) {
    const ot = (SIM.orderTypes || []).find((o) => o.id === type);
    const branch = ot ? ot.branch : null;
    const rule = branch && SIM.kitting ? SIM.kitting[branch] : null;
    return rule && Number.isFinite(rule.panes) && rule.panes > 0 ? rule.panes : 1;
  }

  // 下发一笔订单:规格 → 切割计划 → 订单片队列(按进厂间隔拉开)
  // spec:{id?, customer, type:'中空'|'夹胶', items:[{w,h,count,tint}]}
  // **口径(A2 第 2 轮)**:`item.count` = **件数**(客户订购单位);
  //   · **切割计划按"片"**:panes = count × panesPerUnit(中空 2)→ perSheet/sheets 反映真实需切玻璃;
  //   · **下发队列按"件"**:每件一条任务(状态机内成组投料为 2 片),避免与状态机重复×2;
  //   · order.count = 件数,order.panes = 片数。
  // 返回订单对象(orders 尾部追加)。
  placeOrder(spec, { at = 0 } = {}) {
    const id = spec.id || this._nextOrderId();
    const order = {
      id,
      customer: spec.customer || '客户',
      type: spec.type,
      createdAt: at,
      status: '计划', // 计划 → 生产中 → 完工(由外部按状态机进度更新)
      count: 0, // 件数(客户订购单位)
      panes: 0, // 片数(= 件数 × 每件片数;中空 2:1)
      count_inner: 0, // 订单内件序号(下发节奏用,内部字段)
      done: 0,
      cut: [], // 切割计划(每规格行):{item, perSheet, sheets, panes}
    };
    const ppu = this._panesPerUnit(spec.type);
    for (const item of spec.items) {
      const panes = item.count * ppu; // 件 → 片
      const plan = planSheet({ ...item, count: panes }, this.cfg.sheet);
      order.cut.push({ item, perSheet: plan.perSheet, sheets: plan.sheets, panes });
      order.count += item.count;
      order.panes += panes;
      // 队列按件下发(每件在状态机内成组投料为中空 2 片)
      for (let i = 0; i < item.count; i++) {
        this._queue.push({
          releaseAt: at + order.count_inner * this.cfg.releaseInterval,
          orderId: id,
          spec: {
            width: item.w,
            height: item.h,
            type: tintOf(item.tint),
            orderType: spec.type,
            orderId: id,
            sheet: Math.floor(i / (plan.perSheet > 0 ? plan.perSheet : 1)) + 1,
            onSheet: (i % (plan.perSheet > 0 ? plan.perSheet : 1)) + 1,
          },
        });
        order.count_inner += 1;
      }
    }
    // 订单完工预计 = 下单 + 首片通过时间 + (片数-1)×下发节拍(瓶颈产能拉开片距)
    const pace = Math.max(this.cfg.releaseInterval, this.takt());
    order.eta = at + this.routeTime(spec.type) + (order.count - 1) * pace;
    order.etaText = fmtEta(order.eta);
    this.orders.push(order);
    return order;
  }

  // 主循环驱动:到点订单片 → 状态机创建(受在制上限约束,与 spawn 同判据)
  // 返回本帧新下发的玻璃 ID 列表。
  drip(flow, now) {
    if (now < this.holdUntil) return []; // U-04 换型锁:换型期间暂停订单片下发(排程损失)
    const created = [];
    const cap = SIM.spawn.cap;
    for (let i = 0; i < this._queue.length && created.length < cap; i++) {
      const q = this._queue[i];
      if (q.releaseAt > now) break; // 队列按 releaseAt 递增(placeOrder 顺序),未到点即停
      // A2 第 3 轮:在制上限须按**投料单位**判(wipUnits),与 SIM.spawn.cap 的判据同口径。
      // 若用 wip(片数),中空成组投料会使片数虚高近 2 倍 → 远未达上限就提前停发。
      const wip = flow.stats().wipUnits;
      if (wip >= cap) break; // 在制达上限:暂停下发(与 T-036 补片同语义)
      const p = flow.createPiece(q.spec);
      created.push(p.id);
      this.released += 1;
      this._queue.splice(i, 1); // 已下发,出队
      i -= 1;
    }
    return created;
  }

  // 订单进度刷新:按状态机统计每订单完工**件数** → status/done(每帧调用,廉价遍历)
  // A2 第 3 轮:本字段与 o.count **必须同口径(件)** —— 中空订单 1 件 = lead + mate 两片,
  // 若逐片计数则 6 件单会数到 12,导致进度条提前满格 / 提前判"完工" / 看板显示 "12/6"。
  // 故只数 **lead 片**(mate 随主片完工,不单独计件)。
  refresh(flow) {
    for (const o of this.orders) {
      let done = 0;
      for (const id of flow.order) {
        const p = flow.pieces.get(id);
        if (p.orderId !== o.id || p.state !== 'FINISHED') continue;
        if (p.kitRole === 'mate') continue; // 配片不计件
        done += 1;
      }
      o.done = done;
      o.status = done === 0 ? '计划' : done >= o.count ? '完工' : '生产中';
    }
    return this.orders;
  }

  // 重置(T-045 时钟"重置"用):清空订单与队列,重新下发初始订单模板(订单错峰)
  reset(flow, { at = 0 } = {}) {
    this.orders.length = 0;
    this._queue.length = 0;
    this._seq = 0;
    this._cutCal = 0;
    this.released = 0;
    this.holdUntil = 0; // U-04 换型锁随重置清空(新开工无换型)
    this.cfg.orders.forEach((spec, i) => this.placeOrder(spec, { at: at + i * this.cfg.orderOffset }));
  }

  // 首片工艺路线时间轴(演示排程):返回 [{state, name, start, end, dur}]
  routeTimeline(order) {
    const route = this.routeOf(order.type);
    const dur = SIM.stageDuration;
    let t = order.createdAt;
    return route.map((k) => {
      const seg = { state: k, name: SIM.states[k], start: t, end: t + (dur[k] || 0), dur: dur[k] || 0 };
      t = seg.end;
      return seg;
    });
  }
}

// 预计完工时刻 → "2m08s" 展示文本(演示看板用)
export function fmtEta(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m${String(r).padStart(2, '0')}s` : `${r}s`;
}
