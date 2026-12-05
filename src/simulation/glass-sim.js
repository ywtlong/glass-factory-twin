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
// DT-105 生产确定性治理:状态机随机源改为**种子化独立子流**
// ------------------------------------------------------------
// 依据(docs/digital-twin-leapfrog/02-语义内核与资源约束仿真详细设计.md §13.1):
//   · 所有生产随机性使用独立 seed 流;
//   · 禁止 Math.random() 进入生产事实。
// 为什么必须做:改造前 `_randSize/_randType/_randOrderType/_spreadDemo` 全走
//   `Math.random()` ⇒ 同一次启动的两个会话会得到不同的玻璃规格/品种/订单分支/
//   初始阶段相位,"同种子 digest 一致"这条验收(06-WBS 验收矩阵「确定性」行)
//   在产品路径上根本无法成立;而 legacy 视图正是 DES 影子对照的基线,
//   基线自己不复现,任何 A/B 差异都无法归因。
// 实现约束:
//   ① 用一个 mulberry32 实例串行消费 —— 与既有 anomaly-engine / qc-chain /
//      production-data 的写法同构,不引入新依赖;
//   ② 随机调用顺序**逐处保持原样**(尺寸 → 品种 → 订单类型 → 铺开相位),
//      使本次改动只改变"随机源",不改变数据分布;
//   ③ reseed() 供 reset() 调用 ⇒ 全局重置后序列**从同一起点重放**,
//      这是"同输入同输出"的可复现前提;
//   ④ 动效层(fx/particles、edge-anim 等)的随机性**有意保留** ——
//      按 §13.1「UI 动效随机性可以保留」,它们不进事件日志、不参与对拍。
const DEFAULT_SEED = (() => {
  const v = SIM && SIM.spawn ? SIM.spawn.seed : undefined;
  return Number.isInteger(v) ? v : 20260819;
})();

// 种子化 PRNG(mulberry32):32 位状态、周期 2^32、无外部依赖
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
    // A2 中空齐套:中空片成组投料(2 片一组 → 1 件中空单元)
    this.kitId = null;          // 齐套组号(同一中空单元的两片共用)
    this.kitRole = null;        // 'lead'(主片,计件) | 'mate'(配片,随主片消耗,不计件)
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
    // DT-105:确定性随机源 —— 每次构造都从同一 seed 起点开始,
    // 使「新建 GlassFlow().reset()」在两个会话里产出逐位一致的数据集。
    this.seed = Number.isInteger(cfg && cfg.spawn && cfg.spawn.seed) ? cfg.spawn.seed : DEFAULT_SEED;
    this._rng = mulberry32(this.seed);
  }

  // 重播种:把随机序列拨回起点(DT-105)。reset() 调用它 ⇒ 重置后可复现。
  reseed(seed) {
    if (Number.isInteger(seed)) this.seed = seed;
    this._rng = mulberry32(this.seed);
    return this.seed;
  }

  // 随机源唯一出口:全部生产随机性都从这里取(禁止再直接 Math.random)
  _random() {
    return this._rng();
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
    return a + this._random() * (b - a);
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
    return ts[(this._random() * ts.length) | 0];
  }

  _randOrderType() {
    const os = this.cfg.orderTypes;
    return os[(this._random() * os.length) | 0];
  }

  // 创建一片指定规格的玻璃(T-044 调度按订单切割任务下发;spec 支持
  // {width, height, type, orderType, orderId, sheet, onSheet}),返回 GlassPiece
  // A2 齐套:中空片**成组投料** —— 建片时若为中空且非"配片补建"(spec.noMate),
  //   自动补建配片并共用 kitId(lead/mate)。如此**无论调用方投 1 片还是 N 片**,
  //   齐套门都不会把片卡死(demo 单投也不会悬空)。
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
    if (!spec.noMate && this._branchOf(piece) === 'INSULATING') {
      this._kitSeq = (this._kitSeq || 0) + 1;
      piece.kitId = `K${this._kitSeq}`;
      piece.kitRole = 'lead';
      const mate = this.createPiece({
        width: piece.width, height: piece.height, type: piece.type,
        orderType: piece.orderType, orderId: piece.orderId, noMate: true,
      });
      mate.kitId = piece.kitId;
      mate.kitRole = 'mate';
      mate.state = piece.state;      // 与主片同步起跑(同进同出)
      mate.stateT = piece.stateT;
    }
    return piece;
  }

  // A2 齐套:同一齐套组的另一片(无则 null)
  mateOf(p) {
    if (!p || !p.kitId) return null;
    for (const id of this.order) {
      const q = this.pieces.get(id);
      if (q !== p && q.kitId === p.kitId) return q;
    }
    return null;
  }

  // A2 齐套:该片是否受齐套约束(按订单类型分支查 cfg.kitting)
  _kittingRuleOf(p) {
    const ot = this.cfg.orderTypes.find((o) => o.id === p.orderType);
    const branch = ot ? ot.branch : null;
    return branch && this.cfg.kitting ? this.cfg.kitting[branch] || null : null;
  }

  // A2 齐套:配对是否就绪(中空片须与配片处于**同一状态**;无规则/无配片则放行,
  //   后者兜底防历史数据或外部注入把片卡死)
  kitReady(p) {
    if (!this._kittingRuleOf(p)) return true;
    const m = this.mateOf(p);
    if (!m) return true;
    return m.state === p.state;
  }

  // 创建一个订单批次,返回玻璃 ID 列表
  // orderType 可指定('中空'|'夹胶' 字符串 或 {id,branch} 配置对象),缺省随机(演示分流)
  // A2 口径:**中空订单的 count = 件数**(N 件 = 2N 片,成组投料);其它品类 count = 片数。
  createOrder(count, { orderType } = {}) {
    const ids = [];
    for (let i = 0; i < count; i++) {
      const ot = orderType || this._randOrderType();
      const orderId = typeof ot === 'string' ? ot : ot.id; // 兼容字符串/配置对象两种入参
      const lead = this.createPiece({ orderType: orderId }); // 中空在此处自动补建配片
      ids.push(lead.id);
      const m = this.mateOf(lead);
      if (m) ids.push(m.id); // 一并返回配片 id,便于调用方按"片"记账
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

  // 状态分布统计:{total, wip, finished, unitsFinished, wipUnits, perState{中文状态名: 片数}}
  // A2 双口径:**finished = 玻璃片数**;**unitsFinished = 件数**(中空单元 2 片→1 件:
  //   仅主片 lead 计件,配片 mate 随主片消耗不计件;夹胶等无 kitRole 的片照常计件);
  //   **wipUnits = 在制投料单位数**(mate 不计入,供 spawn.cap 使用)。
  stats() {
    const perState = {};
    for (const name of Object.values(this.cfg.states)) perState[name] = 0;
    let finished = 0;
    let unitsFinished = 0;
    let wipUnits = 0;
    let scrapped = 0; // P1-④ 新增:报废片数(不计在制/完工/投料单位)
    let reworked = 0; // P1-④ 新增:发生过返工的片数
    let degraded = 0; // P1-④ 新增:降级为次品的片数(仍流转完工,但不属合格品)
    // A4 第 7 轮(2026-10-19):完工**成品面积**双口径(㎡)—— 单位电耗 kWh/㎡ 的分母。
    //   · finishedM2  = 片口径:所有完工片面积之和(中空 lead+mate 各计一片 → 2 片面积);
    //   · finishedUnitsM2 = 件口径:只数 lead 片(中空成品投影面积 = 单片面积)。
    //   行业「单位电耗」分母是**成品投影面积**,故能耗面板取件口径(与 unitsFinished 同源)。
    let finishedM2 = 0;
    let finishedUnitsM2 = 0;
    for (const id of this.order) {
      const p = this.pieces.get(id);
      // P1-④ A3:报废品**退出流转** —— 不计 perState(不占工位在制)、不计完工/投料单位,
      // 单独计数供报废率统计。放在最前,使下方所有累加都被跳过。
      if (p.scrapped) {
        scrapped += 1;
        continue;
      }
      if (p.reworkCount > 0) reworked += 1;
      if (p.degraded) degraded += 1; // P1-④:降级为次品(仍完工,但非合格品)
      perState[p.stateName] += 1;
      const isMate = p.kitRole === 'mate';
      if (p.state === 'FINISHED') {
        finished += 1;
        const m2 = (p.width || 0) * (p.height || 0);
        finishedM2 += m2;
        if (!isMate) {
          unitsFinished += 1;
          finishedUnitsM2 += m2; // 件口径:成品投影面积(中空不计双片)
        }
      } else if (!isMate) {
        wipUnits += 1;
      }
    }
    return {
      total: this.order.length,
      wip: this.order.length - finished - scrapped, // 在制 = 总片 − 完工 − 报废
      finished,
      unitsFinished,
      wipUnits,
      finishedM2, // A4 第 7 轮:完工面积 片口径(㎡)
      finishedUnitsM2, // A4 第 7 轮:完工面积 件口径(㎡,成品投影面积;单位电耗分母)
      scrapped, // P1-④:报废统计
      reworked, // P1-④:返工统计
      degraded, // P1-④:降级统计(次品 —— 仍完工,但不计入合格品)
      perState,
    };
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
  // A2 齐套:**配片同进同出** —— 主片迁移时,若配片与其同处原状态,则一并迁移
  //   (递归一次即止;配片已在目标态或不同态则跳过,防重复迁移与误拖带)。
  advanceTo(id, to) {
    const chk = this.canAdvance(id, to);
    if (!chk.ok) return chk;
    const p = this.getById(id);
    const from = p.state;
    p.state = to;
    p.stateT = 0;
    p.history.push({ state: to, at: this.time });
    if (to === 'FINISHED') this.lastFinished = id; // 记录最近完工(看板用)
    const m = this.mateOf(p);
    if (m && m.state === from && m.state !== to) {
      m.state = to;
      m.stateT = 0;
      m.history.push({ state: to, at: this.time });
      if (to === 'FINISHED') this.lastFinished = m.id;
    }
    return { ok: true };
  }

  // 钢化后分支目标(按订单类型)
  _branchOf(p) {
    const ot = this.cfg.orderTypes.find((o) => o.id === p.orderType);
    return ot ? ot.branch : null;
  }

  // 自动推进的下一状态:终态返回 null;唯一后续返回该后续;分支(钢化)按订单类型
  // A2 齐套门:中空分支须**配对就绪**才放行(未就绪返回 null = 留在 TEMPERING 等待),
  //   杜绝"单片进中空 → 单片计一件成品"的口径错误。因 createPiece 已**成组投料**
  //   且 advanceTo 会**拖带配片**,正常情况下两片始终同态,此门为安全网。
  _nextOf(p) {
    if (p.state === 'TEMPERING') {
      const branch = this._branchOf(p);
      if (branch === 'INSULATING' && !this.kitReady(p)) return null;
      return branch;
    }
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

  // ---------- 返工与报废(P1-④ A3:让 NG 品走真实处置路径) ----------
  // 真实工艺依据(联网检索,见 docs/modeling-authenticity-analysis.md §5 P1-④):
  //   · **崩边**在**未钢化**时可回**磨边**重磨;钢化后不可切割/磨削(会破坏均匀压应力、
  //     碎成颗粒)→ 只能**报废**。**钢化是不可逆工序**是这条规则的根本原因。
  //   · 返工有成本(中空返修人工 + 玻璃报废 + 再制作 ≈65 元/㎡,中玻网),同类缺陷反复
  //     返工不合理 → 设**返工次数上限**,超出即报废。
  // 实现要点:**不走 `transitions` 表** —— 若把回边写进表里,会让 `_nextOf` 出现多个后续
  //   而返回 null,导致玻璃卡死在工位(与 A2 齐套门同类陷阱)。故此处**直接置状态**并留痕。

  // 是否已过钢化(不可逆工序):history 中是否出现过钢化及其之后的状态
  _hasBeenTempered(p) {
    return p.history.some(
      (h) => h.state === 'TEMPERING' || h.state === 'INSULATING' || h.state === 'LAMINATING'
    );
  }

  // 报废:标记 + 退出流转(stats 计入 scrapped;perState/完工/投料单位均不再计)
  _scrap(p, reason) {
    if (p.scrapped) return { ok: false, reason: '已报废' };
    p.scrapped = true;
    p.scrapReason = reason;
    p.scrapAt = this.time;
    p.history.push({ state: p.state, at: this.time, scrap: reason });
    return { ok: true, action: 'scrap', reason };
  }

  // 返工(id, reason):按**缺陷**决定返回哪道工序;未超次数则返工,否则**降级或报废**。
  // 返回 { ok, action: 'rework'|'degrade'|'scrap', ... }
  //
  // P1-④ 第 2 轮扩展(三类缺陷的返工目标):
  //   · 崩边      → 回 **磨边** 重磨(受"钢化不可逆"约束:钢化后无法磨 → 报废)
  //   · 露点不合格 → 回 **中空线** 重新合片(拆开→清洗→二次打胶;不受钢化约束)
  //   · 夹胶气泡   → 回 **夹胶线** 返高压釜二次蒸压(不受钢化约束)
  // 降级:返工次数用尽后,**外观类**缺陷降为次品继续流转(不退出);**功能性失效**(露点)
  //   降级无意义 → 只能报废。规则全部在 `SIM.rework` 配置里,此处只执行。
  rework(id, reason = '崩边') {
    const p = this.getById(id);
    if (!p) return { ok: false, reason: '无此玻璃' };
    if (p.scrapped) return { ok: false, reason: '已报废' };
    if (p.state === 'FINISHED') return { ok: false, reason: '已完工' };
    const rw = this.cfg.rework || {};
    const maxRework = rw.maxCount || 2;
    // 目标工序:按**缺陷**决定
    const target = (rw.targetOf && rw.targetOf[reason]) || 'EDGING';
    // ① 工艺铁律:仅"磨边/抛光类"缺陷受**钢化不可逆**约束(钢化后实施会破坏压应力 → 报废);
    //    露点/气泡属合片/蒸压问题,钢化后仍可拆开重做/返釜,**不受此约束**。
    const blocked = (rw.temperedBlocked || ['崩边']).includes(reason);
    if (blocked && this._hasBeenTempered(p)) return this._scrap(p, `${reason}(已钢化,不可返工)`);
    // ② 返工次数用尽:可降级缺陷 → 降为次品继续流转;功能性失效 → 报废
    if ((p.reworkCount || 0) >= maxRework) {
      if ((rw.degradable || []).includes(reason)) {
        p.degraded = true;
        p.degradeReason = `${reason}(返工 ${p.reworkCount} 次后降级)`;
        p.history.push({ state: p.state, at: this.time, degrade: p.degradeReason });
        return { ok: true, action: 'degrade', reason: p.degradeReason, count: p.reworkCount };
      }
      return this._scrap(p, `${reason}(返工 ${p.reworkCount} 次仍未合格)`);
    }
    // ③ 回**目标工序**返工(拖带配片,保持中空成组同态)
    const from = p.state;
    p.reworkCount = (p.reworkCount || 0) + 1;
    p.state = target;
    p.stateT = 0;
    p.history.push({ state: target, at: this.time, rework: reason, count: p.reworkCount });
    const m = this.mateOf(p);
    if (m && m !== p && !m.scrapped) {
      m.state = target;
      m.stateT = 0;
      m.history.push({ state: target, at: this.time, rework: reason, count: p.reworkCount, follow: true });
    }
    return { ok: true, action: 'rework', from, to: target, count: p.reworkCount, reason };
  }

  // ---------- 自动推进(主循环每帧调用) ----------

  update(delta) {
    this.time += delta;
    // ① 在制补片:未达上限时按节奏持续下发新订单(演示"活工厂"持续流转)
    const sp = this.cfg.spawn;
    // A2:在制上限按**投料单位**计(wipUnits,mate 配片不计入) —— 否则中空成组投料
    //   会把上限顶爆(cap 20 时实际片数可达 cap×2)
    const wip = this.stats().wipUnits;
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
      if (p.scrapped) continue; // P1-④:报废品**退出流转**,停在原地等清运(不推进状态计时)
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
    // A2 齐套:铺开时**跳过配片**(mate)—— 配片随主片同进同出(advanceTo 拖带),
    //   若单独铺开会破坏"成组同态",导致齐套门与投料单位统计失真。
    const leads = ids.filter((id) => {
      const q = this.getById(id);
      return q && q.kitRole !== 'mate';
    });
    leads.forEach((id, i) => {
      const p = this.getById(id);
      const branch = p.orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
      const stages = [...base, branch]; // 6 个可达工位,按订单类型裁剪
      this.place(id, stages[i % stages.length]);
      // 错开阶段计时,避免整批同步迁移(视觉同步跳动)
      // DT-105:新片初态本就是 PENDING_CUT,`place()` 走 `p.state === target` 提前返回、
      //   **不重置 stateT**;若某片带着上一轮的残留相位(热重置时 update() 已推进过它),
      //   第 0 号的相位就会跨轮泄漏(真机两次重置实测 1 片 stateT 不同)。
      //   这里显式归零,使铺开的起点只取决于 seed,而不取决于"重置前跑了多久"。
      p.stateT = 0;
      const dur = this.cfg.stageDuration[p.state] || 1;
      p.stateT = this._random() * dur * 0.7;
    });
  }

  // 重置(T-045 时钟系统"重置"用):清空全部在制玻璃,恢复初始批次
  // DT-105:先 reseed ⇒ 重置后同 seed 重放同一序列(同输入 → 同输出)。
  //   同轮由守卫 test-dt105-deterministic ④ 抓到:**kitId 计数器原未随重置归零**,
  //   重置一次就整体后移(K1x → K8/K9...),于是"重置后再跑"与"冷启动"
  //   齐套组号不一致 —— 片规格/状态/相位全一致而 kitId 漂移,
  //   属"看起来可复现、对拍时却通不过"的隐性不确定源,本轮一并归零。
  reset() {
    this.pieces.clear();
    this.order.length = 0;
    this._seq = 0;
    this.time = 0;
    this._spawnT = 0;
    this.lastFinished = null;
    this._kitSeq = 0;
    this.reseed();
    const ids = this.createOrder(this.cfg.spawn.seedCount);
    this._spreadDemo(ids);
    return ids;
  }
}
