// AGV 路径规划(T-042,M4 物流层):激光导航路径 + 避让 + 取放玻璃动作
// 定位:把 T-019/T-028 的 AGV 从"正弦巡线待机动画"升级为"真实路径导航"——
//      AGV 沿厂区南主干道折返巡航,途经装卸事件点自动执行"取货/放货"
//      动作(货叉下降→低位保持→举升),交叉口遇"行人/会车"停车让行;
//      零 THREE 依赖,node 可冒烟测试(与 cut-trace / line-anim / temper-anim 同构)。
// 设计:
//  ① 折返路径 —— route 为世界坐标折线;AGV 沿折线单向行驶,里程 s 到端点
//     折返(方向取反),循环往复。agvPose(dist, route) 为纯函数,把"任意
//     累计里程"映射为 {x, z, ry}(ry = 沿行进方向角,反向时 +π),便于
//     单元测试与无头验证(与 T-037 玻璃沿链位移同构)。
//  ② 装卸事件 —— events = [{x, type, label?, task?}] 绑定南主干道 x 坐标;AGV 经过事件点
//     半径(actRadius)内且"与上次动作类型交替"时触发:取货(load)举升
//     载货、放货(unload)卸货回空,动作期间停车 actDur 秒(货叉按节拍
//     高位→低位→高位),杜绝同点重复触发(交替规则)。
//     P4-3 任务类型扩展:事件可带 label(停靠点中文标签,任务语义精确到点)
//     与 task(任务类型,如"废料箱转运"/"成品转运"/"原片上料"/"空架回库"),
//     触发时写入 action.task,随快照 actionTask 输出 —— 车队/面板据此
//     展示"当前任务类型",而非笼统的取/放动作。
//  ③ 交叉口避让 —— avoid = {x, z, radius, period, window}:周期模拟
//     "行人/会车"占用交叉口(每 period 秒占用 window 秒);AGV 距避让点
//     < radius 且占用期 → 停车等待(waiting),占用结束恢复巡航。
//  ④ 输出 —— update(delta) 返回 {pose{x,z,ry}, forkH, speed, waiting,
//     action, dist, loadVisible},main.js 直接映射到 AGV 关节
//     (位置/朝向/货叉高/驱动轮滚动/负载显隐)。

// ---------- ① 路径几何(纯函数) ----------

// 折线总长(米)
export function routeLength(route) {
  let L = 0;
  for (let i = 1; i < route.length; i++) {
    L += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
  }
  return L;
}

// 沿折线求单程里程 s(0..total)处的位姿(线性插值;ry = 段方向角)
function poseAt(route, s) {
  let acc = 0;
  for (let i = 1; i < route.length; i++) {
    const dx = route[i].x - route[i - 1].x;
    const dz = route[i].z - route[i - 1].z;
    const len = Math.hypot(dx, dz);
    if (s <= acc + len || i === route.length - 1) {
      const f = len === 0 ? 0 : Math.min(1, Math.max(0, (s - acc) / len));
      return { x: route[i - 1].x + dx * f, z: route[i - 1].z + dz * f, ry: Math.atan2(dz, dx) };
    }
    acc += len;
  }
  const last = route[route.length - 1];
  return { x: last.x, z: last.z, ry: 0 };
}

// 任意累计里程 → 位姿(折返取模:里程在 [0, 2×total] 间往返,超端点折返反向)
// 返回 {x, z, ry, dir(1 正向 / -1 反向), s(单程里程)}
export function agvPose(dist, route) {
  const total = routeLength(route);
  if (total <= 0) return { x: 0, z: 0, ry: 0, dir: 1, s: 0 };
  const m = dist % (2 * total);
  let s = m;
  let dir = 1;
  if (m > total) {
    s = 2 * total - m; // 反向段:折回
    dir = -1;
  }
  const p = poseAt(route, s);
  if (dir < 0) p.ry += Math.PI; // 反向行驶车头朝反方向
  return { x: p.x, z: p.z, ry: p.ry, dir, s };
}

// ---------- ② 导航状态类(巡航 / 装卸 / 避让) ----------

export class AgvNav {
  // cfg = SIM.agv(route / events / avoid / speed / actRadius / actDur / fork / initialDist?)
  constructor(cfg) {
    this.cfg = cfg;
    this.total = routeLength(cfg.route); // 单程总长(折返基准)
    this.dist = cfg.initialDist || 0; // 累计里程(米,折返取模内部化;initialDist 供车队错峰起步)
    this.t = 0; // 内部时钟(秒,避让周期相位用)
    this.action = null; // 当前装卸动作 {type, t, dur} | null
    this.actionLabel = null; // 当前动作的停靠点中文标签(T-089:任务语义精确到停靠点)
    this.lastType = 'unload'; // 上次动作类型(交替规则防重复:启动语义 = 刚卸完、先去取货)
    this.armed = (cfg.events || []).map(() => true); // 独立布防位(T-089:alt:false 事件用)
    this.forkH = cfg.fork.high; // 货叉当前高(初始高位 = 运输位)
    this.speed = cfg.speed; // 当前速度(m/s)
    this.waiting = false; // 避让等待中
    this.loadVisible = true; // 货叉负载显隐(取货后载货 / 放货后空载)
  }

  // 交叉口是否被"行人/会车"占用(周期窗口)
  _occupied() {
    const a = this.cfg.avoid;
    return (this.t % a.period) < a.window;
  }

  // 查找可触发事件(T-089 扩展;AGV-01 旧事件零变化):
  //   · ev.z 可选:2D 距离匹配(缺省 z=undefined → dz=0 → 与原"沿 x 一维匹配"等价);
  //   · ev.alt === false → 独立布防模式:靠近触发一次、远离(release=2×actRadius)
  //     重新布防,支持连续同类型事件(如"一车多停靠点");原交替规则仍为缺省;
  //   · ev.oneWay === true → 仅正向(dir=1)触发(单向送料:正向逐停靠点作业、
  //     反向空载回程不重复触发);
  //   · ev.label 可选:停靠点中文标签(任务语义精确化,如"钢化线上片台供料")。
  _findEvent(pose, dir) {
    const r = this.cfg.actRadius;
    for (let i = 0; i < this.cfg.events.length; i++) {
      const ev = this.cfg.events[i];
      if (ev.oneWay && dir < 0) continue; // 单向事件:仅正向触发
      const dz = ev.z === undefined ? 0 : pose.z - ev.z;
      if (Math.abs(pose.x - ev.x) >= r || Math.abs(dz) >= r) continue;
      if (ev.alt === false) {
        if (this.armed[i]) return { ev, i }; // 独立布防:已布防才触发
      } else if (ev.type !== this.lastType) {
        return { ev, i }; // 原交替规则(AGV-01 保持)
      }
    }
    return null;
  }

  // T-089:独立布防事件"远离触发点 → 重新布防"(下次靠近可再次触发)
  _rearm(pose) {
    const release = this.cfg.actRadius * 2;
    for (let i = 0; i < this.cfg.events.length; i++) {
      if (this.armed[i]) continue;
      const ev = this.cfg.events[i];
      if (ev.alt !== false) continue; // 仅独立布防模式事件需布防管理
      const dz = ev.z === undefined ? 0 : pose.z - ev.z;
      if (Math.hypot(pose.x - ev.x, dz) > release) this.armed[i] = true;
    }
  }

  // 货叉取放节拍:高位 → 低位(放下/铲入)→ 低位保持 → 举升(取起/空载回位)
  _forkStroke(p) {
    const f = this.cfg.fork;
    if (p < 0.35) return f.high - (f.high - f.low) * (p / 0.35);
    if (p < 0.65) return f.low;
    return f.low + (f.high - f.low) * ((p - 0.65) / 0.35);
  }

  // 每帧推进;返回快照(供 main.js 映射关节 + 调试钩子)
  update(delta) {
    if (delta <= 0) return this._snapshot();
    this.t += delta;
    const cfg = this.cfg;
    let pose = agvPose(this.dist, cfg.route);

    // ① 装卸动作进行中:停车执行货叉节拍,结束后更新负载显隐与上次动作类型
    if (this.action) {
      this.action.t += delta;
      this.forkH = this._forkStroke(Math.min(1, this.action.t / this.action.dur));
      this.speed = 0;
      if (this.action.t >= this.action.dur) {
        this.lastType = this.action.type;
        this.loadVisible = this.action.type === 'load'; // 取货后载货 / 放货后空载
        this.action = null;
        this.actionLabel = null;
      }
    } else {
      // ② 避让检测:占用期且接近交叉口 → 停车等待(黄灯示意),占用结束恢复
      const av = cfg.avoid;
      const dA = Math.hypot(pose.x - av.x, pose.z - av.z);
      this.waiting = dA < av.radius && this._occupied();
      if (this.waiting) {
        this.speed = 0;
      } else {
        // ③ 巡航推进(折返取模)
        this.speed = cfg.speed;
        this.dist += this.speed * delta;
        pose = agvPose(this.dist, cfg.route);
        // ④ 独立布防事件远离触发点 → 重新布防(T-089)
        this._rearm(pose);
        // ⑤ 装卸事件触发(触发当帧即停车;独立布防触发即撤防)
        const hit = this._findEvent(pose, pose.dir);
        if (hit) {
          const ev = hit.ev;
          this.action = { type: ev.type, task: ev.task || null, t: 0, dur: cfg.actDur }; // P4-3:事件任务类型随动作携带
          this.actionLabel = ev.label || null;
          if (ev.alt === false) this.armed[hit.i] = false; // 独立布防:触发即撤防
          this.waiting = false;
          this.speed = 0;
        }
      }
    }
    return this._snapshot();
  }

  // 输出快照(含位姿/货叉/速度/状态,供 main.js 与无头验证)
  _snapshot() {
    const pose = agvPose(this.dist, this.cfg.route);
    return {
      pose, // {x, z, ry, dir, s}
      forkH: this.forkH,
      speed: this.speed,
      waiting: this.waiting,
      action: this.action ? this.action.type : null,
      actionTask: this.action ? this.action.task : null, // P4-3:当前动作任务类型(原片上料/空架回库/成品转运/废料箱转运)
      actionLabel: this.actionLabel, // T-089:当前动作停靠点标签(任务语义精确化)
      dist: this.dist,
      loadVisible: this.loadVisible,
    };
  }

  // 重置(T-045 时钟"重置"用):导航状态回到初始 —— 起点巡航、货叉高位、
  // 空载(loadVisible=true 为"启动即载货运输位"语义,与构造一致);
  // 有 initialDist 时回到错峰起始里程(T-086 车队编队不因重置而同步)。
  reset() {
    this.dist = this.cfg.initialDist || 0;
    this.t = 0;
    this.action = null;
    this.actionLabel = null;
    this.lastType = 'unload'; // 上次动作类型(交替规则:启动 = 刚卸完、先去取货)
    this.armed = (this.cfg.events || []).map(() => true); // 全部事件重新布防
    this.forkH = this.cfg.fork.high;
    this.speed = this.cfg.speed;
    this.waiting = false;
    this.loadVisible = true;
    return this;
  }

  // U-09 班制 AGV 速度联动:班次引擎每帧传入 agvMul(白班 1.0 / 夜班 0.7),
  // 直接乘入当前 speed(巡航/装卸均生效),停车态(speed=0)不受影响
  setSpeedMul(mul) {
    const k = Math.max(0.01, Math.min(2, mul ?? 1));
    this.speed = (this.cfg.speed || 1) * k;
  }
}
