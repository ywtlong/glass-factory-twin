// 玻璃片级状态机(T-036,M4 开局):玻璃 ID / 尺寸 / 颜色 / 状态全生命周期管理
// 定位:M4"玻璃流转仿真"的逻辑心脏 —— 每片玻璃 = 一个 GlassPiece,经状态机
//      自动流转全厂工艺路线(待切割→切割→磨边→清洗→钢化→[中空|夹胶]→成品);
//      后续 T-037~T-043 把玻璃绑定到各设备关节做视觉动画,T-044 生产调度接入
//      订单排程,T-053 片级追踪按 ID 查询高亮。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— 状态机可脱离渲染独立测试(build/无头验证友好);
//  ② 配置驱动 —— 状态表/迁移表/阶段时长/品种/订单类型全部来自 simulation-config.js;
//  ③ 自动推进 —— update(delta) 按阶段时长推进每片玻璃,到点自动迁移(分支按订单类型);
//  ④ 迁移留痕 —— 每次迁移写入 history(状态 + 时刻),供 M5 看板/片级追踪回溯;
//  ⑤ 校验兜底 —— 非法迁移(advanceTo 不满足迁移表)返回 {ok:false,reason},不抛错。
import { SIM } from '../config/simulation-config.js';

// 状态常量导出(键 → 中文名;代码内用键,展示/记录用名)
export const GLASS_STATE = SIM.states;

// ------------------------------------------------------------
// 单片玻璃(片级追踪的最小单元)
// ------------------------------------------------------------
export class GlassPiece {
  constructor(sim, { id, width, height, type, orderType, orderId, sheet, onSheet }) {
    this.sim = sim;             // 所属状态机(取时间/配置引用)
    this.id = id;               // 玻璃编号,如 GL-0001(唯一,片级追踪主键)
    this.width = width;         // 宽(米)
    this.height = height;       // 高(米)
    this.type = type;           // 品种快照 {name, tint, thickness}(引用配置品种)
    this.orderType = orderType; // 订单类型:'中空'|'夹胶'(决定钢化后分支)
    this.orderId = orderId;     // 所属订单号(如 PO-001;T-044 调度下发,普通补片为 undefined)
    this.sheet = sheet;         // 切割任务:第几张原片(T-044 套料;普通补片为 undefined)
    this.onSheet = onSheet;     // 切割任务:原片上第几片(T-044 套料)
    this.state = 'PENDING_CUT'; // 当前状态键(初始:待切割)
    this.stateT = 0;            // 当前阶段已耗时(秒,达 stageDuration 自动迁移)
    this.history = [];          // 迁移留痕 [{state, at}](含初始状态)
    this.createdAt = sim.time;  // 入厂时刻(仿真时间)
  }

  // 当前状态中文名(展示用)
  get stateName() {
    return SIM.states[this.state];
  }

  // 片级标签(调试/看板/追踪用,如 "GL-0001 白玻5mm 1.80×2.40m")
  label() {
    return `${this.id} ${this.type.name}${this.type.thickness}mm ${this.width.toFixed(2)}×${this.height.toFixed(2)}m`;
  }
}

// ------------------------------------------------------------
// 玻璃流转状态机(全厂在制玻璃的管理者)
// ------------------------------------------------------------
export class GlassFlow {
  constructor(cfg = SIM) {
    this.cfg = cfg;
    this.time = 0;            // 仿真时间(秒,1x 时钟;T-045 时钟系统可倍速/暂停/重置)
    this.pieces = new Map();  // id → GlassPiece
    this.order = [];          // 创建顺序索引(统计/遍历稳定)
    this._seq = 0;            // ID 序号
    this._spawnT = 0;         // 补片计时
    this.lastFinished = null; // 最近完工玻璃 ID(看板/演示用)
    this.procParams = null;   // U-05 工艺参数表(createProcessParams 注入;null = 固定时长)
  }

  // U-05 工艺参数驱动:阶段时长按玻璃工艺参数动态计算(厚度/品种)。
  // procParams.forState(state) → fn(piece) → 秒;无注入/返回非正数 → 回退固定时长。
  stageDurationOf(p) {
    const base = this.cfg.stageDuration[p.state] || 0;
    if (!this.procParams || typeof this.procParams.forState !== 'function') return base;
    const fn = this.procParams.forState(p.state);
    if (typeof fn !== 'function') return base;
    const v = fn(p);
    return Number.isFinite(v) && v > 0 ? v : base;
  }

  // ---------- 创建 ----------

  _nextId() {
    this._seq += 1;
    return `GL-${String(this._seq).padStart(4, '0')}`;
  }

  _rand(a, b) {
    return a + Math.random() * (b - a);
  }

  _randSize() {
    const r = this.cfg.sizeRange;
    return {
      width: +this._rand(r.wMin, r.wMax).toFixed(2),
      height: +this._rand(r.hMin, r.hMax).toFixed(2),
    };
  }

  _randType() {
    const ts = this.cfg.glassTypes;
    return ts[(Math.random() * ts.length) | 0];
  }

  _randOrderType() {
    const os = this.cfg.orderTypes;
    return os[(Math.random() * os.length) | 0];
  }

  // 创建一片指定规格的玻璃(T-044 调度按订单切割任务下发;spec 支持
  // {width, height, type, orderType, orderId, sheet, onSheet}),返回 GlassPiece
  createPiece(spec = {}) {
    const id = this._nextId();
    const piece = new GlassPiece(this, {
      id,
      width: spec.width ?? this._randSize().width,
      height: spec.height ?? this._randSize().height,
      type: spec.type || this._randType(),
      orderType: spec.orderType || this._randOrderType(),
      orderId: spec.orderId,
      sheet: spec.sheet,
      onSheet: spec.onSheet,
    });
    piece.history.push({ state: piece.state, at: this.time });
    this.pieces.set(id, piece);
    this.order.push(id);
    return piece;
  }

  // 创建一个订单批次(count 片),返回玻璃 ID 列表
  // orderType 可指定('中空'|'夹胶' 字符串 或 {id,branch} 配置对象),缺省随机(演示分流)
  createOrder(count, { orderType } = {}) {
    const ids = [];
    for (let i = 0; i < count; i++) {
      const ot = orderType || this._randOrderType();
      const orderId = typeof ot === 'string' ? ot : ot.id; // 兼容字符串/配置对象两种入参
      ids.push(this.createPiece({ orderType: orderId }).id);
    }
    return ids;
  }

  // ---------- 查询 ----------

  getById(id) {
    return this.pieces.get(id) || null;
  }

  // 某状态下的全部玻璃(按创建顺序)
  byState(key) {
    const out = [];
    for (const id of this.order) {
      const p = this.pieces.get(id);
      if (p.state === key) out.push(p);
    }
    return out;
  }

  // 状态分布统计:{total, wip, finished, perState{中文状态名: 片数}}
  stats() {
    const perState = {};
    for (const name of Object.values(this.cfg.states)) perState[name] = 0;
    let finished = 0;
    for (const id of this.order) {
      const p = this.pieces.get(id);
      perState[p.stateName] += 1;
      if (p.state === 'FINISHED') finished += 1;
    }
    return { total: this.order.length, wip: this.order.length - finished, finished, perState };
  }

  // ---------- 状态迁移 ----------

  // 合法性校验:to 必须在迁移表中;返回 {ok} 或 {ok:false, reason}
  canAdvance(id, to) {
    const p = this.getById(id);
    if (!p) return { ok: false, reason: '无此玻璃' };
    const tos = this.cfg.transitions[p.state] || [];
    if (!tos.includes(to)) {
      return { ok: false, reason: `${p.stateName} 不可直接到 ${this.cfg.states[to] || to}` };
    }
    return { ok: true };
  }

  // 显式迁移(外部事件驱动:如"切割完成"):合法则推进并留痕
  advanceTo(id, to) {
    const chk = this.canAdvance(id, to);
    if (!chk.ok) return chk;
    const p = this.getById(id);
    p.state = to;
    p.stateT = 0;
    p.history.push({ state: to, at: this.time });
    if (to === 'FINISHED') this.lastFinished = id; // 记录最近完工(看板用)
    return { ok: true };
  }

  // 钢化后分支目标(按订单类型)
  _branchOf(p) {
    const ot = this.cfg.orderTypes.find((o) => o.id === p.orderType);
    return ot ? ot.branch : null;
  }

  // 自动推进的下一状态:终态返回 null;唯一后续返回该后续;分支(钢化)按订单类型
  _nextOf(p) {
    if (p.state === 'TEMPERING') return this._branchOf(p);
    const tos = this.cfg.transitions[p.state] || [];
    return tos.length === 1 ? tos[0] : null;
  }

  // 演示/调试辅助:把玻璃沿合法迁移路径快速推进到指定状态(留痕完整)
  // 供 _spreadDemo 铺开初始分布、T-044 调度预置工位使用;非法目标返回 {ok:false}
  place(id, target) {
    const p = this.getById(id);
    if (!p) return { ok: false, reason: '无此玻璃' };
    if (p.state === target) return { ok: true };
    let guard = 0;
    while (p.state !== target && guard++ < 12) {
      const next = p.state === 'TEMPERING' ? this._branchOf(p) : (this.cfg.transitions[p.state] || [])[0];
      if (!next || !this.advanceTo(id, next).ok) return { ok: false, reason: `无法到达 ${target}` };
    }
    return { ok: p.state === target };
  }

  // ---------- 自动推进(主循环每帧调用) ----------

  update(delta) {
    this.time += delta;
    // ① 在制补片:未达上限时按节奏持续下发新订单(演示"活工厂"持续流转)
    const sp = this.cfg.spawn;
    const wip = this.stats().wip;
    if (wip < sp.cap) {
      this._spawnT += delta;
      if (this._spawnT >= sp.interval) {
        this._spawnT = 0;
        this.createOrder(1);
      }
    }
    // ② 自动推进每片玻璃的阶段计时,到点迁移
    for (const id of this.order) {
      const p = this.pieces.get(id);
      if (p.state === 'FINISHED') continue;
      p.stateT += delta;
      // U-05 工艺参数驱动:时长按玻璃厚度/品种动态计算(钢化段),回退固定时长
      const dur = this.stageDurationOf(p);
      if (dur > 0 && p.stateT >= dur) {
        const next = this._nextOf(p);
        if (next) this.advanceTo(id, next);
      }
    }
  }

  // 演示分布铺开:把初始批次快速推进到各工位,使状态分布看板启动即"满屏有货"
  // (纯演示辅助;真实生产节奏仍由 update() 自动推进,不影响状态机正确性)
  // 注意:分支冲突 —— 中空订单不可达夹胶工位(反之亦然),故按订单类型裁剪工位序列,
  //       避免推进到对方分支后卡在 FINISHED 终态(启动即误计完工)。
  _spreadDemo(ids) {
    const base = ['PENDING_CUT', 'CUTTING', 'EDGING', 'WASHING', 'TEMPERING'];
    ids.forEach((id, i) => {
      const p = this.getById(id);
      const branch = p.orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
      const stages = [...base, branch]; // 6 个可达工位,按订单类型裁剪
      this.place(id, stages[i % stages.length]);
      // 错开阶段计时,避免整批同步迁移(视觉同步跳动)
      const dur = this.cfg.stageDuration[p.state] || 1;
      p.stateT = Math.random() * dur * 0.7;
    });
  }

  // 重置(T-045 时钟系统"重置"用):清空全部在制玻璃,恢复初始批次
  reset() {
    this.pieces.clear();
    this.order.length = 0;
    this._seq = 0;
    this.time = 0;
    this._spawnT = 0;
    this.lastFinished = null;
    const ids = this.createOrder(this.cfg.spawn.seedCount);
    this._spreadDemo(ids);
    return ids;
  }
}
