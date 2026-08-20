// 合片室环境温湿度状态机(T-148,设备真实性第 11 项)
// 真实依据(Web 搜索 5+ 厂商资料交叉印证):
//   · 温度:18~28℃(华夏玻璃)/22~25℃(T/QGCML 团标)/25±2℃(中玻网)/20~25℃(英菲尼PVB)
//   · 湿度:18~28%RH(华夏玻璃)/23~28%RH(英菲尼PVB)/25% 左右(中玻网)/25~30%RH(SGE 国际)
//   · 洁净度:十万级(中玻网/SGE);微正压 5~10 Pa(德信致远);PVB 含水率 0.4~0.6%
//   · 监控显示:工业级 T/H LED 数显屏(常见壁挂式,实时温度℃ + 湿度%RH)
// 演示级语义:
//   · setT(目标温度℃)/setH(目标湿度%RH) + 当前值(对设定值漂移)→ 状态机
//   · 状态四档:OK(温度 ±1.5℃ / 湿度 ±3%RH 内)/WARN(±3℃ / ±6%RH 内)/
//     ALARM(±5℃ / ±10%RH 内 或超工艺窗口)/OFFLINE(传感器掉线)
//   · 输出快照供 UI/探针/主循环统一读取,纯函数零副作用 node 可测。
// 防御:NaN t / 缺 cfg / 非法字段 → 默认值(同 T-105 等纯函数家族)。

const DEFAULTS = {
  setT: 23, // 目标温度℃(取 22-25℃ 区间中位,T/QGCML 团标口径)
  setH: 25, // 目标湿度%RH(取 23-28% 区间下沿,英菲尼/SGE 口径)
  tolerance: {
    // OK = 设定值 ±此值 内
    temp: 1.5, // ±1.5℃ OK
    hum: 3.0, // ±3%RH OK
  },
  warn: {
    // WARN = OK 边界外,警告区间内
    temp: 3.0, // ±3℃ WARN
    hum: 6.0, // ±6%RH WARN
  },
  // 工艺窗口(超此即 ALARM 不可生产):温度 18-28℃, 湿度 18-30%RH
  window: { tMin: 18, tMax: 28, hMin: 18, hMax: 30 },
  // 当前值漂移(每秒 0.05℃ / 0.1%RH 缓慢漂移,体现"实时变化")
  drift: { temp: 0.05, hum: 0.1 },
  // 随机扰动(±0.4℃ / ±1.2%RH 模拟空调/除湿机运行抖动)
  noise: { temp: 0.4, hum: 1.2 },
  // 种子(确定性伪随机,node 冒烟可复现)
  seed: 0x4e48,
};

function num(v, fallback) {
  return Number.isFinite(v) ? v : fallback;
}

function normalizeCfg(cfg) {
  const c = cfg || {};
  return {
    setT: num(c.setT, DEFAULTS.setT),
    setH: num(c.setH, DEFAULTS.setH),
    tolerance: {
      temp: num(c.tolerance && c.tolerance.temp, DEFAULTS.tolerance.temp),
      hum: num(c.tolerance && c.tolerance.hum, DEFAULTS.tolerance.hum),
    },
    warn: {
      temp: num(c.warn && c.warn.temp, DEFAULTS.warn.temp),
      hum: num(c.warn && c.warn.hum, DEFAULTS.warn.hum),
    },
    window: {
      tMin: num(c.window && c.window.tMin, DEFAULTS.window.tMin),
      tMax: num(c.window && c.window.tMax, DEFAULTS.window.tMax),
      hMin: num(c.window && c.window.hMin, DEFAULTS.window.hMin),
      hMax: num(c.window && c.window.hMax, DEFAULTS.window.hMax),
    },
    drift: {
      temp: num(c.drift && c.drift.temp, DEFAULTS.drift.temp),
      hum: num(c.drift && c.drift.hum, DEFAULTS.drift.hum),
    },
    noise: {
      temp: num(c.noise && c.noise.temp, DEFAULTS.noise.temp),
      hum: num(c.noise && c.noise.hum, DEFAULTS.noise.hum),
    },
    seed: num(c.seed, DEFAULTS.seed),
  };
}

// 简单 LCG 确定性伪随机(同 seed 出同一序列,node 冒烟可复现)
function lcg(seed) {
  let s = (seed | 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000 - 0.5; // [-0.5, 0.5)
  };
}

// 状态判定(基于温度/湿度与设定值的偏差 + 工艺窗口)
function judgeStatus(curT, curH, c) {
  const dt = Math.abs(curT - c.setT);
  const dh = Math.abs(curH - c.setH);
  // 工艺窗口外(超温/超湿/欠温/欠湿)→ ALARM
  if (curT < c.window.tMin || curT > c.window.tMax) return 'ALARM';
  if (curH < c.window.hMin || curH > c.window.hMax) return 'ALARM';
  // OK 区间
  if (dt <= c.tolerance.temp && dh <= c.tolerance.hum) return 'OK';
  // WARN 区间
  if (dt <= c.warn.temp && dh <= c.warn.hum) return 'WARN';
  return 'ALARM';
}

// 状态枚举(供主循环/UI/探针统一引用)
export const ENV_STATUS = Object.freeze({
  OK: 'OK',
  WARN: 'WARN',
  ALARM: 'ALARM',
  OFFLINE: 'OFFLINE',
});

// 状态→显示色(SCADA 主题:OK 绿/WARN 橙/ALARM 红/OFFLINE 灰)
export function statusColor(status) {
  switch (status) {
    case ENV_STATUS.OK: return 0x2fae5e;
    case ENV_STATUS.WARN: return 0xe0b53a;
    case ENV_STATUS.ALARM: return 0xd54b3a;
    case ENV_STATUS.OFFLINE: return 0x6a7280;
    default: return 0x6a7280;
  }
}

// 状态→中文标签(供 UI 显示)
export function statusLabel(status) {
  switch (status) {
    case ENV_STATUS.OK: return '正常';
    case ENV_STATUS.WARN: return '预警';
    case ENV_STATUS.ALARM: return '超限';
    case ENV_STATUS.OFFLINE: return '离线';
    default: return '未知';
  }
}

/**
 * 纯函数:输入 cfg + t(秒) + 可选 prev(上一帧快照),输出新快照
 * 快照字段:
 *   t/h  当前温湿度(浮点)
 *   setT/setH  设定温湿度
 *   status  OK|WARN|ALARM|OFFLINE
 *   dt/dh  偏差绝对值
 *   online  bool,离线切换由主循环驱动
 *   rand  当前伪随机状态(供下一次调用继续)
 */
export function roomEnvState(cfg, t, prev) {
  const c = normalizeCfg(cfg);
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  // 上一帧随机状态延续(确保连续)—— 用 prev.randSeed 作为种子续传
  const randSeed = (prev && Number.isFinite(prev.randSeed)) ? prev.randSeed : c.seed;
  // 推进 lcg:每步由 seed 派生 next;不持有内部函数,改用 LCG 内联公式
  const nextSeed = ((randSeed * 1664525 + 1013904223) | 0);
  // 漂移:基于上一帧累计偏移 + 噪声(数值化,无函数依赖)
  const dt0 = (prev && Number.isFinite(prev.driftT)) ? prev.driftT : 0;
  const dh0 = (prev && Number.isFinite(prev.driftH)) ? prev.driftH : 0;
  // 噪声归一化到 [-0.5, 0.5) 区间
  const noiseT = ((nextSeed >>> 0) % 100000) / 100000 - 0.5;
  const nextSeed2 = ((nextSeed * 1664525 + 1013904223) | 0);
  const noiseH = ((nextSeed2 >>> 0) % 100000) / 100000 - 0.5;
  // 漂移受空调/除湿机调节(向设定值反方向收敛),简化 = 累积漂移 + 噪声
  const nT = noiseT * c.noise.temp * 2; // 噪声 [-noise, +noise]
  const nH = noiseH * c.noise.hum * 2;
  // 简单收敛:漂移每秒向 0 衰减 5%(模拟空调调节)
  const dT = (dt0 * 0.95) + nT * 0.1;
  const dH = (dh0 * 0.95) + nH * 0.1;
  const curT = c.setT + dT;
  const curH = c.setH + dH;
  // 离线状态由主循环驱动(prev.online=false → 输出 OFFLINE)
  const online = !(prev && prev.online === false);
  const status = online ? judgeStatus(curT, curH, c) : ENV_STATUS.OFFLINE;
  return {
    t: curT,
    h: curH,
    setT: c.setT,
    setH: c.setH,
    status,
    dt: Math.abs(curT - c.setT),
    dh: Math.abs(curH - c.setH),
    online,
    driftT: dT,
    driftH: dH,
    randSeed: nextSeed2,
    // 元信息(供 UI/探针)
    tStr: curT.toFixed(1), // 1 位小数(℃)
    hStr: curH.toFixed(1), // 1 位小数(%RH)
  };
}

// 工厂:封装内部 rand 状态,主循环每帧调用 step(t, delta)
export function createRoomEnvMonitor(cfg) {
  const c = normalizeCfg(cfg);
  let snap = roomEnvState(c, 0, null);
  let lastT = 0;
  let paused = false;
  return {
    // 推进一步(t 为墙钟秒,delta 为时间增量;pause 时不推进)
    step(t, delta) {
      if (paused) return snap;
      const safeDelta = Number.isFinite(delta) ? Math.max(0, Math.min(delta, 1)) : 0;
      if (safeDelta <= 0) return snap;
      lastT = (Number.isFinite(t) ? t : lastT) + safeDelta;
      snap = roomEnvState(c, lastT, snap);
      return snap;
    },
    setOnline(online) {
      snap = { ...snap, online: !!online };
      snap.status = snap.online ? judgeStatus(snap.t, snap.h, c) : ENV_STATUS.OFFLINE;
      return snap;
    },
    setPaused(p) {
      paused = !!p;
      return snap;
    },
    snapshot() { return { ...snap }; },
    config() { return { ...c }; },
    reset() {
      // 硬重置:driftT/driftH 强制为 0,randSeed 回到初始 seed
      snap = { ...roomEnvState(c, 0, null), driftT: 0, driftH: 0, randSeed: c.seed };
      lastT = 0;
      return snap;
    },
  };
}

export default { roomEnvState, createRoomEnvMonitor, ENV_STATUS, statusColor, statusLabel };
