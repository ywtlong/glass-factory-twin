// 巡检动线(U-14/A5 第 2 轮,2026-10-20):安全巡检员**固定巡检路线 + 定点检查**。
//
// 背景(A5 第 1 轮遗留,见 docs/authenticity-params.md §13.5):
//   A5 第 1 轮已建 AGV × 人员三区防护,但"人员"全部静止于工位 —— 「人因动线」维度为零,
//   巡检员站在中央通道一动不动,与真实工厂"安全员按路线不间断巡视"不符。
//
// 依据(逐条见 docs/authenticity-params.md §14):
//   · **巡检必须按固定路线、覆盖重点设备与关键部位** —— 《危险化学品企业安全风险隐患
//     排查治理导则》3.2.1 及各地应急管理局转述的巡检要求原文:"要根据公司实际情况制定
//     合理的巡检路线,巡检路线应覆盖重点设备、关键部位的重点仪表";芜湖市应急管理局
//     《关于推行企业安全生产巡查制度的通知》要求"全时段、全厂区、全过程"。
//   · **巡检间隔不得大于 2 小时** —— 同上 3.2.1(1);同一条款给出"有条件的应采用
//     不间断巡检方式进行现场巡检" → 本模型采用**不间断巡检**:沿路线循环行走,
//     轮次周期 T(≈270 s)远小于 2 h,满足且严于该要求(无需另设"待命间隔")。
//   · **步行速度 1.3 m/s** —— 健康成人常速 **1.31 m/s**(95%CI 1.27~1.35,大样本
//     系统综述 meta 分析);工业预定动作时间法(MTM)1.60 m/s 为**快节奏**上限,
//     巡检属常速巡视(需边走边看),取常速。
//   · **单步长 0.75 m** —— 成人常速单步 0.7~0.8 m;步频 = v ÷ 步长 = 1.3/0.75
//     ≈ 1.73 步/s ≈ **104 步/min**,落成人常速步频 100~120 步/min 区间
//     (步态与速度物理自洽:步态按**行走里程**推进,而非按时间,快走必然腿摆更快)。
//   · **单点检查停留 30 s** —— 巡检内容须逐项确认(设备卫生/铭牌位号/跑冒滴漏/
//     显示异常/密封接地/供气压力与铅封 等 8 类)并填写巡检记录,企业点检单点
//     **30~60 s**,取区间下缘(保守:不停留过久,走动比例更高便于演示观察)。
//   · **去程检查、回程直接返** —— 完成一轮检查后沿通道返回起点,不重复检查
//     (与"按巡检计划完成一轮"语义一致;回程不停留使走动占比更高)。
//
// 设计:纯逻辑模块(**零 THREE / 零 DOM**),node 可直接断言;时间基准与 AGV 同为
//   **仿真秒**(人员 × AGV 联锁两端必须同一时间基准,否则防护区判据失真)。

// 逐段长度(m):相邻节点欧氏距离
export function nodeLengths(nodes = []) {
  const out = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1];
    out.push(Math.hypot(b.x - a.x, b.z - a.z));
  }
  return out;
}

// 单程里程(m)
export function routeLengthOf(nodes = []) {
  return nodeLengths(nodes).reduce((s, v) => s + v, 0);
}

// 巡检轮次周期(s)= 往返走行 + 去程各点检查停留
//   T = 2 × L / v + dwellCount × dwell
//   dwellCount = nodes.length - 1(起点不算巡检点,去程逐点检查一次)
export function patrolCycle(nodes = [], walkSpeed = 1.3, dwell = 30) {
  const v = Number.isFinite(walkSpeed) && walkSpeed > 0 ? walkSpeed : 1.3;
  const L = routeLengthOf(nodes);
  const n = Math.max(0, nodes.length - 1);
  const d = Math.max(0, Number.isFinite(dwell) ? dwell : 30);
  return (2 * L) / v + n * d;
}

// 步频(步/min)= 步行速度 ÷ 单步长 × 60
export function cadencePerMin(walkSpeed = 1.3, stepLen = 0.75) {
  const v = Number.isFinite(walkSpeed) ? walkSpeed : 1.3;
  const s = Number.isFinite(stepLen) && stepLen > 0 ? stepLen : 0.75;
  return (v / s) * 60;
}

// 构建巡检器。cfg: { enabled, walkSpeed, dwell, faceRy, nodes:[{x,z,name,dwell?}] }
//   nodes[0] = 巡检起点(巡检室/休息点),nodes[1..] = 逐巡检点(去程检查)。
//   返回 { enabled, nodes, length, cycle, sample(t), stats() }
//   sample(t) → { x, z, ry, phase:'walk'|'check', idx, name, dist, dir } | null
//     dist = 累计行走里程(m,单调递增),供步态按里程推进;dir = +1 去程 / -1 回程 / 0 停留。
//   零回归:enabled=false 或节点 < 2 → sample() 恒返回 null,调用方保持原静止行为。
export function createPatrol(cfg = {}) {
  const nodes = (cfg.nodes || []).map((n, i) => ({
    x: n.x, z: n.z,
    name: n.name || `巡检点-${i}`,
    dwell: Number.isFinite(n.dwell) ? n.dwell : null,
  }));
  const walkSpeed = Number.isFinite(cfg.walkSpeed) && cfg.walkSpeed > 0 ? cfg.walkSpeed : 1.3;
  const dwell = Number.isFinite(cfg.dwell) ? cfg.dwell : 30;
  const faceRy = Number.isFinite(cfg.faceRy) ? cfg.faceRy : Math.PI; // 默认面向 -Z(北侧设备)
  const enabled = cfg.enabled !== false && nodes.length >= 2;

  if (!enabled) {
    return {
      enabled: false, nodes, length: 0, cycle: 0, walkSpeed, dwell,
      sample() { return null; },
      stats() { return { enabled: false, nodes: nodes.length, length: 0, cycle: 0 }; },
    };
  }

  // 腿(leg)序列:去程 走→查→走→查…,回程 走→走…(不停留)
  const legs = [];
  let m = 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    legs.push({ type: 'walk', ax: a.x, az: a.z, bx: b.x, bz: b.z,
      dur: L / walkSpeed, m0: m, m1: m + L, dir: 1, to: i + 1 });
    m += L;
    const d = Number.isFinite(b.dwell) ? b.dwell : dwell;
    if (d > 0) legs.push({ type: 'check', idx: i + 1, dur: d, m, x: b.x, z: b.z });
  }
  for (let i = nodes.length - 1; i >= 1; i--) {
    const a = nodes[i], b = nodes[i - 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    legs.push({ type: 'walk', ax: a.x, az: a.z, bx: b.x, bz: b.z,
      dur: L / walkSpeed, m0: m, m1: m + L, dir: -1, to: i - 1 });
    m += L;
  }
  const cycle = legs.reduce((s, l) => s + l.dur, 0);
  const length = routeLengthOf(nodes);
  const last = legs[legs.length - 1];

  function sample(t) {
    let tt = Number.isFinite(t) ? t : 0;
    tt = tt % cycle;
    if (tt < 0) tt += cycle;
    let acc = 0;
    for (let k = 0; k < legs.length; k++) {
      const leg = legs[k];
      if (tt < acc + leg.dur) {
        const u = leg.dur > 0 ? (tt - acc) / leg.dur : 0;
        if (leg.type === 'walk') {
          return {
            x: leg.ax + (leg.bx - leg.ax) * u,
            z: leg.az + (leg.bz - leg.az) * u,
            ry: Math.atan2(leg.bx - leg.ax, leg.bz - leg.az), // 面朝行进方向
            phase: 'walk', idx: leg.to, name: nodes[leg.to].name,
            dist: leg.m0 + (leg.m1 - leg.m0) * u, dir: leg.dir,
          };
        }
        return {
          x: leg.x, z: leg.z, ry: faceRy, // 停留检查:面朝设备侧
          phase: 'check', idx: leg.idx, name: nodes[leg.idx].name,
          dist: leg.m, dir: 0,
        };
      }
      acc += leg.dur;
    }
    // 浮点兜底:落在末腿终点
    return {
      x: last.bx ?? last.x, z: last.bz ?? last.z, ry: faceRy,
      phase: 'walk', idx: last.to ?? 0, name: nodes[last.to ?? 0].name,
      dist: m, dir: last.dir ?? 0,
    };
  }

  return {
    enabled: true, nodes, length, cycle, walkSpeed, dwell,
    sample,
    stats() {
      return {
        enabled: true, nodes: nodes.length, length, cycle,
        walkSpeed, dwell,
        cadence: cadencePerMin(walkSpeed, cfg.stepLen ?? 0.75),
      };
    },
  };
}
