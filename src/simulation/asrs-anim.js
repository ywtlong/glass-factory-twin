// 堆垛机存取货动作(T-043,M4 物流层):AS/RS 巷道堆垛机"行走 + 升降 + 货叉伸缩 + 托起/放下"工艺仿真
// 定位:把 T-020/T-029 的堆垛机从"正弦演示循环动画"升级为"真实存取货动作状态机"——
//      堆垛机沿巷道行走至目标货位(列/层),载货台升降对准货位托盘底,货叉沿 ±Z 伸缩
//      伸入货位,微升托起货箱(取货)或微降放下(放货),再缩回;任务序列
//      retrieve(有货货位取货)→ store(空货位放货)交替循环,南(+Z)/北(-Z)排轮换,
//      逻辑占用表保证同一货位不重复取放;零 THREE 依赖,node 可冒烟测试
//      (与 cut-trace / line-anim / temper-anim / agv-nav 同构,三件套模式)。
// 设计:
//  ① 几何纯函数 —— colXOf(col, rack) 货位列中心 X、trayBottom(level, rack) 货位
//     托盘底高、binFilled(col, level, fillRatio) 有货判定(与 asrs-warehouse.js
//     binFilled 同公式同种子,逻辑占用与货位上的静态货箱视觉一一对应);
//  ② 动作编排 —— 每任务 = 关键帧序列 [起点 → 行走 → 升降 → 叉伸 → 微动(托起/放下)
//     → 叉缩 → 停顿],帧间线性插值,帧时长 = 位移 ÷ 速度(walk/lift/extend)或固定
//     时长(微动 raiseDur / 停顿 dwell);carry(搬运货箱显隐)在微动段完成时翻转
//     (取货托起后 true、放货放下后 false);
//  ③ 任务序列 —— retrieve/store 自动交替、南/北排轮换;逻辑占用表 filled 初始 =
//     binFilled 快照,取货置空、放货置满;轮转指针按列/层递增扫描,同货位不重复;
//  ④ 输出 —— update(delta) 返回快照 {mode, col, level, side, x, y, z, carry,
//     action, taskCount},main.js 直接映射到堆垛机关节(stacker.x / lift.y /
//     forkMid·forkTop.z / carry.visible)。

// ---------- ① 货位几何与占用(纯函数) ----------

// 货位列中心 X(相对巷道中心:列 0 西端 -27.5、列 11 东端 +27.5,堆垛机 ±28.5 行程可及)
export function colXOf(col, rack) {
  return -rack.len / 2 + col * rack.colW + rack.colW / 2;
}

// 货位托盘底高(层梁 0.3 + 层高 × level + 托盘底高于层梁 0.06;与 asrs-warehouse.js addBin 一致)
export function trayBottom(level, rack) {
  return 0.3 + level * rack.levelH + 0.06;
}

// 有货判定(确定性伪随机,与 asrs-warehouse.js binFilled 同公式同种子:
// 保证"逻辑占用"与货位静态货箱一一对应,避免调度到与视觉不符的货位)
export function binFilled(col, level, fillRatio) {
  const v = Math.sin((col * 7.31 + level * 13.17) * 12.9898) * 43758.5453;
  return v - Math.floor(v) < fillRatio;
}

// 载货台"伸入位"高:叉面(承载面)比货位托盘底低 gap(叉伸入托盘下,微升托起)
// 返回值在载货台可升降范围 [baseY, baseY+liftMax] 内(level≥1 保证,见测试)
export function liftExtendY(level, cfg) {
  return trayBottom(level, cfg.rack) - cfg.stacker.fork.faceH - cfg.sim.gap;
}

// ---------- ② 堆垛机存取货状态类 ----------

export class StackerOp {
  // cfg = { rack: ASRS.rack, stacker: ASRS.stacker, conveyor: ASRS.conveyor, sim: SIM.asrs }
  constructor(cfg) {
    this.cfg = cfg;
    this.reset(); // 初始状态(逻辑占用/指针/首任务)由 reset 统一构建
  }

  // 重置(T-045 时钟"重置"用):与构造等价 —— 逻辑占用表重建(binFilled 快照)、
  // 轮转指针归位、任务序列回到首任务 retrieve(从货架取货)。
  reset() {
    const r = this.cfg.rack;
    // 逻辑占用表(初始 = binFilled 快照;取货置空、放货置满,与视觉货箱同步)
    this.filled = [];
    for (let c = 0; c < r.cols; c++) {
      const row = [];
      for (let l = 0; l < r.levels; l++) row.push(binFilled(c, l, r.fillRatio));
      this.filled.push(row);
    }
    // 轮转指针(检索取/放货位;level 从 1 起:层 0 托盘底 0.36 低于叉面可达下限)
    this.ptr = { retrieve: { c: 0, l: 1 }, store: { c: 0, l: 1 } };
    this.side = 1; // 南(+Z)/北(-Z)排轮换
    this.task = null; // 当前任务 {mode, col, level, side}
    this.taskCount = 0; // 已完成任务数
    this.pose = { x: 0, y: this.cfg.stacker.baseY, z: 0, carry: false }; // 初始:巷道中心待命、空叉
    this.frames = null; // 关键帧序列(frames[0] = 起点,后续为目标帧)
    this.fi = 0; // 当前已完成段索引(0 = 起点帧)
    this.progress = 0; // 当前段内进度(秒)
    this.action = 'idle';
    this._beginTask(); // 首任务 = retrieve(从货架取货)
    return this;
  }

  // 轮转检索:找 filled == want 的货位(level≥1 可及层),找到即占用翻转并返回
  _find(mode) {
    const r = this.cfg.rack;
    const want = mode === 'retrieve'; // retrieve 要有货 / store 要空位
    const p = this.ptr[mode];
    for (let n = 0; n < r.cols * r.levels; n++) {
      if (p.l >= 1 && this.filled[p.c][p.l] === want) {
        const hit = { col: p.c, level: p.l };
        this._advancePtr(mode);
        return hit;
      }
      this._advancePtr(mode);
    }
    return { col: 0, level: 1 }; // 兜底(演示中不会全满/全空)
  }

  _advancePtr(mode) {
    const r = this.cfg.rack;
    const p = this.ptr[mode];
    p.l += 1;
    if (p.l >= r.levels) {
      p.l = 0;
      p.c = (p.c + 1) % r.cols;
    }
  }

  // 开始新任务(retrieve/store 交替、南/北排轮换;构建关键帧序列)
  _beginTask() {
    const mode = this.task ? (this.task.mode === 'retrieve' ? 'store' : 'retrieve') : 'retrieve';
    const tgt = this._find(mode);
    this.task = { mode, col: tgt.col, level: tgt.level, side: this.side };
    this.side = -this.side; // 下一任务换排
    this.filled[tgt.col][tgt.level] = mode === 'retrieve' ? false : true; // 占用翻转
    const s = this.cfg.stacker;
    const sim = this.cfg.sim;
    const yT = liftExtendY(tgt.level, this.cfg); // 伸入位载货台高
    const xT = colXOf(tgt.col, this.cfg.rack); // 目标列中心 X
    const reach = s.fork.reach; // 上叉全行程
    const side = this.task.side; // 货架方向(±Z,任务内已定南/北排)
    const endY = mode === 'retrieve' ? yT + sim.raise : yT - sim.raise; // 托起位 / 放下位
    const add = (x, y, z, carry, dur) => this.frames.push({ x, y, z, carry, dur });
    this.frames = [];
    // 起点帧(当前位姿,不移动;carry 沿用当前)
    add(this.pose.x, this.pose.y, this.pose.z, this.pose.carry, 0);
    // ① 行走至目标列(保持当前载货台高,速度 walkSpeed)
    add(xT, this.pose.y, 0, this.pose.carry, Math.abs(xT - this.pose.x) / sim.walkSpeed);
    // ② 升降至伸入位(叉面比托盘底低 gap,可伸入托盘下)
    add(xT, yT, 0, this.pose.carry, Math.abs(yT - this.pose.y) / sim.liftSpeed);
    // ③ 货叉伸向货架(side × reach;中叉半行程、上叉全行程由 main.js 联动)
    add(xT, yT, side * reach, this.pose.carry, reach / sim.extendSpeed);
    // ④ 微动:取货微升托起(carry → true)/ 放货微降放下(carry → false)
    add(xT, endY, side * reach, mode === 'retrieve', sim.raiseDur);
    // ⑤ 货叉缩回(货箱随叉回到叉座 / 空叉回位)
    add(xT, endY, 0, mode === 'retrieve', reach / sim.extendSpeed);
    // ⑥ 停顿(动作间隙,保持姿态让观众看清完成状态)
    add(xT, endY, 0, mode === 'retrieve', sim.dwell);
    this.fi = 0;
    this.progress = 0;
    this.action = 'walk';
  }

  // 每帧推进;返回快照(供 main.js 映射关节 + 调试钩子)
  update(delta) {
    if (delta <= 0) return this._snapshot();
    while (delta > 0) {
      // 任务完成:计数 + 自动开始下一任务(新任务起点帧 = 当前位姿)
      if (this.fi >= this.frames.length - 1) {
        this.taskCount += 1;
        this._beginTask();
        this.action = 'walk';
        continue;
      }
      const from = this.frames[this.fi];
      const to = this.frames[this.fi + 1];
      const remain = Math.max(0, to.dur - this.progress); // 本段还需时间
      const step = Math.min(delta, remain);
      const k = this.progress + step;
      const f = to.dur > 0 ? Math.min(1, k / to.dur) : 1; // 段内进度(线性插值)
      this.pose.x = from.x + (to.x - from.x) * f;
      this.pose.y = from.y + (to.y - from.y) * f;
      this.pose.z = from.z + (to.z - from.z) * f;
      if (k >= to.dur - 1e-9) {
        // 段完成:应用目标位姿与 carry(托起/放下在此刻翻转),进入下一段
        this.pose.x = to.x;
        this.pose.y = to.y;
        this.pose.z = to.z;
        this.pose.carry = to.carry;
        this.fi += 1;
        this.progress = 0;
        this.action = ['walk', 'lift', 'extend', 'raise', 'retract', 'dwell'][Math.min(this.fi, 5)] || 'dwell';
      } else {
        this.progress = k;
      }
      delta -= step;
    }
    return this._snapshot();
  }

  // 输出快照(任务/位姿/货叉/载货显隐,供 main.js 与无头验证)
  _snapshot() {
    const t = this.task;
    return {
      mode: t ? t.mode : null,
      col: t ? t.col : null,
      level: t ? t.level : null,
      side: t ? t.side : 0,
      taskCount: this.taskCount,
      x: +this.pose.x.toFixed(3),
      y: +this.pose.y.toFixed(3),
      z: +this.pose.z.toFixed(3),
      carry: this.pose.carry,
      action: this.action,
    };
  }
}
