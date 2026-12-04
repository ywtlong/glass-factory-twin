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
//  ⑤ 需求驱动装卸(新增,对齐建模真实性报告 §2.6 失真点 D-7)——
//     update(delta, ctx) 新增可选第二参 ctx;ctx.demand 表示"当前是否有
//     真实取/送需求",AGV 只在有需求时才在停靠点做装卸动作,无需求则
//     继续巡航(空跑/待命,不再"到点就假装装卸")。
//
//     【接口约定 —— 主线程在 main.js 接线时按此传参】
//       nav.update(delta, { demand })          // ctx 为普通对象
//       demand 支持三种等价形式(任一即可):
//         a) 布尔对象(推荐):{ load: boolean, unload: boolean }
//              load=true  → 允许触发 type==='load' 的事件(有货要取)
//              unload=true→ 允许触发 type==='unload' 的事件(有地儿卸货)
//              缺键视为 false(显式"无该需求");两者皆 false → 只巡航
//         b) 字符串数组:['load'] / ['unload'] / ['load','unload'] / []
//         c) Set/Map 等带 .has() 的集合:new Set(['load','unload'])
//       语义要点:
//         · ctx.demand == null(即 ctx 未传或 demand 未传)→ **非需求驱动**,
//           完全保持原 T-042/T-089 的"交替规则 + 独立布防"行为(零回归,
//           全部旧测试与旧调用方不受影响);
//         · ctx.demand 一经传入(含 {} / [])→ 进入需求驱动模式,仅在
//           该事件类型有需求时才触发;无需求的事件被跳过(继续巡航)。
//       可观测性:快照新增 demandDriven(是否需求驱动)与 demand
//         ({load,unload} 当前有效需求;非需求驱动时为 null),便于真机核对。
//  ⑥ 人员安全联锁(A5,2026-10-19;对齐 ISO 3691-4 三区模型)——
//     真实 AGV 对"人"与对"物"是**两套独立的安全机制**:前者由安全激光扫描仪
//     (IEC 61496-3 Type 3)按 警示区/防护区 两段响应(减速 → 停车),后者由
//     导航避障雷达按距离线性减速。本模块此前只有后者(lidar 层接 peer/static),
//     **人员完全不参与** → 出现"AGV 贴着工位工人全速通过"的失真。
//
//     【接口约定 —— main.js 接线】
//       nav.setPersonnel(() => [{ x, z, r? }, ...])   // 每帧回调取在场人员位姿
//     行为(与 lidar 层、avoid 让行**取小**生效):
//       · 净距 d ≥ range(警示区外)     → 全速(1.0)
//       · hardStop ≤ d < range(警示区) → 线性降至 slowSpeed(不停车,减速通过)
//       · d < hardStop(防护区)        → 完全停车(0),人员离开后自然恢复
//     班制联动:人员被班制隐藏(夜班 60%)视同"人不在场",不参与联锁
//       —— 该过滤在人员层(worker.positions())完成,本模块只认传入的数组。
//     零回归:未配置 cfg.personnel 或未注入 getter → 该层恒 1.0,行为同旧版。
//     可观测性:快照新增 personnelDist / personnelBrake / personnelStop。
//     双扫描仪(A5 第 4 轮,2026-11-05):真机安全扫描仪(IEC 61496-3 Type 3)
//       单台孔径 **270°**,整车**前后各装一台**、孔径相互搭接 → 全向覆盖;
//       旧版仅前向锥(coneHalf ±60°),车尾/侧后方人员完全不参与联锁 =
//       "倒车碾压盲区"。配置 personnel.dual:true 时改用 dualScanDist ——
//       前扇区(心 = ry)+ 后扇区(心 = ry+π)各 ±apHalf(默认 135°=270° 孔径),
//       前扇区盲区(后方 ±45°)恰被后扇区覆盖 → **全向无死角**;
//       不传 dual → 行为与旧版逐位一致(零回归)。
//       快照新增 personnelSide('front'|'rear'|null)标注触发侧。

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

// ---------- S-05 真实障碍物检测(纯函数) ----------
// 真实 AGV 用激光雷达扫描前方障碍物并按距离平滑减速/停车 —— 与 T-042 周期
// 虚拟"行人占用"并存(交叉口让行保留),本函数实现 LiDAR 风格实时避障:
//   1. 障碍物 = 任意 {x, z, r=感知半径} 集合(其他 AGV / 静态物体);
//   2. 仅检测 AGV 前方锥形区(正前方 ±coneHalf, 距离 ≤ range);
//   3. 前方最近障碍物距离 d:
//
//      d ≥ range         → mul = 1.0(全速)
//      hardStop ≤ d < range → mul = (d - hardStop) / (range - hardStop) 线性减速
//      d < hardStop     → mul = 0(完全停车,与"等距 1.5m"安全余量吻合)
//
//   4. 返回 mul ∈ [0, 1],AGV 主循环乘入巡航速度(可与 avoid 让行叠加,二取小);
//
// 防御:障碍物数组非法(非数组 / 缺 x / NaN)→ 视为无障碍(mul=1,零崩溃)。

// AGV 前方扇区最近障碍物距离(纯函数,便于单元测试):
//   self = {x, z, ry}, obstacles = [{x, z, r?}], opts = {range, hardStop, coneHalf}
//   返回最近前方障碍物的欧氏距离;无障碍返回 Infinity(主循环按 mul=1 全速处理)
export function forwardObstacleDist(self, obstacles, opts) {
  const range = opts?.range ?? 5;
  const hardStop = opts?.hardStop ?? 1.5;
  const coneHalf = opts?.coneHalf ?? Math.PI / 3; // 默认前方 60° 锥(±30°)
  if (!Array.isArray(obstacles)) return Infinity;
  let best = Infinity;
  for (const o of obstacles) {
    if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
    const dx = o.x - self.x;
    const dz = o.z - self.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) continue; // 自身位置,忽略
    if (d > range) continue; // 超出雷达范围
    // 前方锥形判定:障碍向量与车头朝向(ry)夹角 < coneHalf
    const ang = Math.atan2(dz, dx);
    let diff = ang - self.ry;
    // 归一化到 [-π, π]
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    if (Math.abs(diff) > coneHalf) continue; // 后方或侧面,不影响前进
    // 障碍物半径(若有,扣减):o.r 表示障碍物感知半径,扣除后即"净距"
    const clearance = Math.max(0, d - (Number.isFinite(o.r) ? o.r : 0));
    if (clearance < best) best = clearance;
  }
  return best;
}

// 速度衰减因子(纯函数,基于最近前方障碍物距离):
//   行为:
//     d ≥ range         → 1.0
//     hardStop ≤ d < range → 线性 0..1(smoothstep 可选,默认线性直观)
//     d < hardStop      → 0.0
//   返回 mul ∈ [0, 1]
export function obstacleBrakeMul(d, opts) {
  const range = opts?.range ?? 5;
  const hardStop = opts?.hardStop ?? 1.5;
  if (!Number.isFinite(d) || d >= range) return 1;
  if (d <= hardStop) return 0;
  return (d - hardStop) / (range - hardStop);
}

// ---------- A5 第 4 轮:前后双扫描仪(纯函数) ----------
// 真机布置(ISO 3691-4 / IEC 61496-3 Type 3):安全激光扫描仪单台孔径 270°,
//   车头 / 车尾各一台,孔径相互搭接 → 全向覆盖。本函数把"人员净距"的判定
//   从前向单锥推广为**前 + 后双扇区**:
//     · 前扇区:中心 = 车头朝向 ry,半角 apHalf(默认 135° = 270° 孔径);
//     · 后扇区:中心 = ry + π,半角同 apHalf;
//     · 两扇区取最近净距 → 前扇区盲区(正后方 ±45°)恰被后扇区覆盖,
//       **全向无死角**(apHalf ≥ 45° 即达全向;270° 孔径为真机典型值)。
// 实现 = 复用 forwardObstacleDist(把"虚拟车头"转 π 即后扇区),逻辑单一来源。
// 零回归:opts.dual 不为真时调用方不会走本函数;本函数自身无状态。
// 返回 { dist, side } —— side = 'front' | 'rear'(更近一侧的扫描仪),
//   无人员时 dist = Infinity、side = null(主循环按 mul=1 全速处理)。
export function dualScanDist(self, obstacles, opts) {
  const apHalf = opts?.apHalf ?? (3 * Math.PI) / 4; // 默认半角 135°(孔径 270°)
  const rear = { x: self.x, z: self.z, ry: self.ry + Math.PI };
  const o = { ...opts, coneHalf: apHalf };
  const dF = forwardObstacleDist(self, obstacles, o);
  const dR = forwardObstacleDist(rear, obstacles, o);
  if (!Number.isFinite(dF) && !Number.isFinite(dR)) return { dist: Infinity, side: null };
  if (dF <= dR) return { dist: dF, side: 'front' };
  return { dist: dR, side: 'rear' };
}

// ---------- A5 人员安全联锁(纯函数,ISO 3691-4 三区模型) ----------
// 与 obstacleBrakeMul 的区别(**对人不与对物共用一个曲线**):
//   · 对物(避障雷达):侵入即线性减速到 0 —— 目标是"不撞上";
//   · 对人(安全扫描仪):分**警示区**与**防护区**两段 ——
//       警示区侵入只减速到慢速带 slowSpeed(允许低速通过,避免工位段频繁急停),
//       防护区侵入才完全停车(ISO 3691-4:保护区内必须"在接触前停车")。
// 行为:
//     d ≥ range                 → 1.0(全速)
//     hardStop ≤ d < range      → 由 1.0 线性降至 floor = slowSpeed / cruise
//     d < hardStop              → 0.0(完全停车)
//   其中 cruise 为本车巡航速度(m/s),用于把"慢速带速度"折算成速度系数;
//   cruise ≤ 0 或非法 → floor 取 0(退化为硬停,安全侧)。
// 防御:d 非有限值(无障碍 → Infinity)→ 1.0(全速,零崩溃)。
export function personnelBrakeMul(d, opts) {
  const range = opts?.range ?? 4;
  const hardStop = opts?.hardStop ?? 1.3;
  const slowSpeed = opts?.slowSpeed ?? 0.5;
  const cruise = opts?.cruise ?? 1.5;
  if (!Number.isFinite(d) || d >= range) return 1;
  if (d <= hardStop) return 0;
  const floor = Number.isFinite(cruise) && cruise > 0
    ? Math.min(1, Math.max(0, slowSpeed / cruise))
    : 0;
  return floor + (1 - floor) * ((d - hardStop) / (range - hardStop));
}

// ---------- S-06 需求驱动门控(纯函数,对齐 §2.6 失真点 D-7) ----------

// 归一化"装卸需求"输入(纯函数,便于单元测试):
//   demand 三种等价形式 → 统一为 { load: boolean, unload: boolean } | null
//     · null / undefined        → null(非需求驱动:调用方未提供需求,门控生效于"全部允许")
//     · { load, unload }        → 逐键 !!取真(缺键 = false,显式"无该需求")
//     · ['load', ...] 字符串数组 → includes 判定
//     · Set / Map / 任意带 has() 的集合 → .has('load'/'unload') 判定
//   返回 null 表示"未进入需求驱动模式"(保持原交替/布防行为零回归)。
export function normalizeDemand(demand) {
  if (demand == null) return null;
  if (Array.isArray(demand)) {
    return { load: demand.includes('load'), unload: demand.includes('unload') };
  }
  if (typeof demand === 'string') {
    return { load: demand === 'load', unload: demand === 'unload' };
  }
  if (typeof demand === 'object' && typeof demand.has === 'function') {
    return { load: demand.has('load'), unload: demand.has('unload') }; // Set/Map 形式
  }
  if (typeof demand === 'object') {
    return { load: !!demand.load, unload: !!demand.unload };
  }
  return null; // 非法类型(数字/布尔等)→ 防御性降级为非需求驱动(零崩溃)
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
    // S-05 真实障碍物检测:外部通过 setObstacles() 注入;无注入时 _obstacles() 返回 [],
    // 行为完全等同于 T-042 原版(零视觉/行为回归)。cfg.lidar 可选:{range, hardStop, coneHalf}。
    this._peerGetter = null; // () => [{x, z, r?}]  返回本车之外的其他 AGV 位姿
    this._staticGetter = null; // () => [{x, z, r?}]  返回固定障碍(堆场/墙/隔离栏等)
    this._brakeMul = 1; // 当前 LiDAR 制动系数(0..1,1=无障碍全速),每帧重算
    // A5 人员安全联锁:cfg.personnel 存在时启用人员防护层(三区模型)。
    //   这里一次算好"含本车巡航速度的求值参数",避免每帧构造临时对象。
    this._pOpts = cfg.personnel ? { ...cfg.personnel, cruise: cfg.speed } : null;
    this._personnelGetter = null; // () => [{x, z, r?}] 在场人员位姿
    this._pMul = 1; // 当前人员制动系数(0..1),每帧重算
    this._pDist = Infinity; // 当前前方人员净距(m),每帧重算
    // 公开镜像(与 speed/waiting 同风格,供 main.js 面板与无头探针直读)
    this.personnelBrake = 1;
    this.personnelStop = false;
    this.personnelDist = null; // 前方人员净距(m;null = 警示区外无人)
    this.personnelSide = null; // A5 第 4 轮:触发侧 'front'|'rear'|null(dual 关闭恒 null)
    // S-06 需求驱动门控:null = 未传 ctx.demand(非需求驱动,原交替逻辑零回归);
    // 非 null = { load, unload } 当前有效需求,由 update(delta, ctx) 每帧刷新。
    this._demand = null;
  }

  // 交叉口是否被"行人/会车"占用(周期窗口)
  _occupied() {
    const a = this.cfg.avoid;
    return (this.t % a.period) < a.window;
  }

  // S-05 注入障碍物源(纯 setter,运行时可多次重设):
  //   peerGetter   = () => [{x, z, r?}]:其他 AGV 当前位姿(每帧调用,保证实时)
  //   staticGetter = () => [{x, z, r?}]:静态障碍(每帧调用,通常返回固定数组)
  //   任意参数缺省/null → 该来源视为空(零障碍),原版 T-042 行为完全保留
  setObstacles(peerGetter, staticGetter) {
    this._peerGetter = typeof peerGetter === 'function' ? peerGetter : null;
    this._staticGetter = typeof staticGetter === 'function' ? staticGetter : null;
    return this;
  }

  // A5 注入人员源(纯 setter):personnelGetter = () => [{x, z, r?}]
  //   在场人员世界位姿(每帧调用,保证实时;隐藏人员由人员层过滤,不入数组)。
  //   未配置 cfg.personnel 或 getter 非法 → 该层恒 1.0(零回归)。
  setPersonnel(personnelGetter) {
    this._personnelGetter = typeof personnelGetter === 'function' ? personnelGetter : null;
    return this;
  }

  // 收集在场人员(无注入/异常 → 空数组,等效于"现场无人")
  _collectPersonnel() {
    if (!this._pOpts || !this._personnelGetter) return null;
    try {
      const arr = this._personnelGetter();
      return Array.isArray(arr) ? arr : null;
    } catch (_) {
      return null; // 防御:getter 异常 → 当帧按"无人"处理(不停车,避免误锁死)
    }
  }

  // 收集所有前方障碍物(合并 peer + static,无注入时返回 [])
  _collectObstacles() {
    const out = [];
    if (this._peerGetter) {
      try {
        const arr = this._peerGetter();
        if (Array.isArray(arr)) out.push(...arr);
      } catch (_) { /* 防御:getter 异常 → 当帧无 peer 障碍 */ }
    }
    if (this._staticGetter) {
      try {
        const arr = this._staticGetter();
        if (Array.isArray(arr)) out.push(...arr);
      } catch (_) { /* 同上 */ }
    }
    return out;
  }

  // S-06 该事件类型当前是否有需求(需求驱动模式下门控装卸事件):
  //   · 非需求驱动(_demand === null)→ 恒 true(原行为);
  //   · 仅 'load' / 'unload' 受门控;其他自定义类型不受影响(恒 true)。
  _demandAllows(type) {
    if (!this._demand) return true;
    if (type === 'load') return this._demand.load === true;
    if (type === 'unload') return this._demand.unload === true;
    return true;
  }

  // 查找可触发事件(T-089 扩展;AGV-01 旧事件零变化):
  //   · ev.z 可选:2D 距离匹配(缺省 z=undefined → dz=0 → 与原"沿 x 一维匹配"等价);
  //   · ev.alt === false → 独立布防模式:靠近触发一次、远离(release=2×actRadius)
  //     重新布防,支持连续同类型事件(如"一车多停靠点");原交替规则仍为缺省;
  //   · ev.oneWay === true → 仅正向(dir=1)触发(单向送料:正向逐停靠点作业、
  //     反向空载回程不重复触发);
  //   · ev.label 可选:停靠点中文标签(任务语义精确化,如"钢化线上片台供料")。
  //   · S-06 需求门控:进入需求驱动模式后,该类型当前无需求 → 跳过该事件
  //     (不撤防、不触发、不更新 lastType,AGV 继续巡航;有需求才装卸)。
  _findEvent(pose, dir) {
    const r = this.cfg.actRadius;
    for (let i = 0; i < this.cfg.events.length; i++) {
      const ev = this.cfg.events[i];
      if (ev.oneWay && dir < 0) continue; // 单向事件:仅正向触发
      const dz = ev.z === undefined ? 0 : pose.z - ev.z;
      if (Math.abs(pose.x - ev.x) >= r || Math.abs(dz) >= r) continue;
      if (!this._demandAllows(ev.type)) continue; // S-06:无需求 → 跳过(继续巡航)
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
  // ctx 可选:{ demand } —— S-06 需求驱动门控输入(形状见文件头 ⑤;缺省 →
  //   非需求驱动,行为与 T-042/T-089 原版完全一致)。
  update(delta, ctx) {
    this._demand = normalizeDemand(ctx && ctx.demand); // S-06:每帧刷新需求(缺省 null)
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
      // ③ S-05 真实障碍物 LiDAR 检测:前方锥形区按距离线性减速,极近硬停;
      //    与交叉口让行并存(取小),二者都是"安全优先"语义
      const obstacles = this._collectObstacles();
      const dFwd = forwardObstacleDist(pose, obstacles, cfg.lidar);
      // A5 人员层:与障碍物层**取小**(安全优先);无人员源时恒 1.0,行为同旧版
      const people = this._collectPersonnel();
      if (people && this._pOpts.dual) {
        // A5 第 4 轮:前后双扫描仪(前扇区 + 后扇区取最近,全向覆盖);
        // 不传 dual → 走下方旧单锥路径,行为与旧版逐位一致(零回归)
        const hit = dualScanDist(pose, people, this._pOpts);
        this._pDist = hit.dist;
        this.personnelSide = hit.side;
      } else if (people) {
        this._pDist = forwardObstacleDist(pose, people, this._pOpts);
        this.personnelSide = null;
      } else {
        this._pDist = Infinity;
        this.personnelSide = null;
      }
      this._pMul = people ? personnelBrakeMul(this._pDist, this._pOpts) : 1;
      this.personnelBrake = this._pMul;
      this.personnelStop = this._pMul <= 0;
      this.personnelDist = Number.isFinite(this._pDist) ? this._pDist : null;
      this._brakeMul = Math.min(obstacleBrakeMul(dFwd, cfg.lidar), this._pMul);
      if (this.waiting) {
        this.speed = 0;
      } else {
        // ④ 巡航推进(折返取模),速度 = 基础速度 × 班制倍率 × LiDAR 制动系数
        //    制动系数 = 1 时等价于原版(无障碍全速),零回归
        const mul = (typeof this._userSpeedMul === 'number' ? this._userSpeedMul : 1) * this._brakeMul;
        this.speed = cfg.speed * mul;
        this.dist += this.speed * delta;
        pose = agvPose(this.dist, cfg.route);
        // ⑤ 独立布防事件远离触发点 → 重新布防(T-089)
        this._rearm(pose);
        // ⑥ 装卸事件触发(触发当帧即停车;独立布防触发即撤防)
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
      brakeMul: this._brakeMul, // S-05:LiDAR 制动系数(0..1,1=无障碍,0=前方硬停)
      // A5 人员安全联锁可观测性(便于真机核对与面板展示)
      personnelDist: this.personnelDist, // 前方人员净距(m,null=警示区外无人)
      personnelBrake: this._pMul, // 人员制动系数(1=无人/全速,0=防护区停车)
      personnelStop: this._pMul <= 0, // 是否因人员进入防护区而停车
      personnelSide: this.personnelSide, // A5 第 4 轮:触发扫描仪侧('front'|'rear'|null)
      demandDriven: this._demand !== null, // S-06:是否处于需求驱动模式(ctx.demand 已传)
      demand: this._demand ? { load: this._demand.load, unload: this._demand.unload } : null, // S-06:当前有效需求(缺省 null = 未门控)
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
    this._brakeMul = 1; // S-05:重置后无障碍检测(下帧自然重算)
    this._pMul = 1; // A5:重置后人员防护层恢复全速(下帧自然重算)
    this._pDist = Infinity;
    this.personnelBrake = 1;
    this.personnelStop = false;
    this.personnelDist = null;
    this.personnelSide = null; // A5 第 4 轮:重置清触发侧
    this._demand = null; // S-06:清需求输入(回到非需求驱动,下帧按 ctx 重设)
    return this;
  }

  // U-09 班制 AGV 速度联动:班次引擎每帧传入 agvMul(白班 1.0 / 夜班 0.7),
  // 在 update() 中与 LiDAR 制动系数相乘,停车态(speed=0)不受影响;
  // 旧版直接覆写 this.speed 的实现已弃用 —— 改为缓存"用户倍率"避免与 LiDAR 冲突。
  setSpeedMul(mul) {
    const k = Math.max(0.01, Math.min(2, Number.isFinite(mul) ? mul : 1));
    this._userSpeedMul = k;
  }
}
