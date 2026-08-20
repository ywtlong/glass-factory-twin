// T-149 打胶机 A/B 桶液位状态机
// 真实依据(Web 搜索 5 源全部印证):
//   · 济南立达 SGT03 / 麦克玛 GT03 / 德旺 SD05 / 朝阳 BZD02 / 胜豪 等
//     所有双组份打胶机均配 A 桶 200L(55加仑) + B 桶 20L(5加仑)
//   · 配比 6:1~14:1 典型 10:1(基料 : 固化剂 体积比)
//   · 容量比 200:20 = 10:1 恰等于配比 → A、B 桶 演示级 同步耗尽
//   · 液位计:视窗式 sight glass(玻管/亚克力视镜)+ 标尺刻度 0%/50%/100%
// 演示级语义:
//   · 跟踪 A 桶液位(满 = 200L → 0L)与 B 桶液位(满 = 20L → 0L)
//   · A:B = 10:1 严格同步消耗(levelA/levelB 同步下降, 同时为 0)
//   · 可选 regenSecs>0 时按周期自动回加满(默认 0 不回加; 真实生产中
//     操作员根据液位计提前加胶, 演示级只跑自然消耗)
//   · 输出快照供 UI/探针/主循环统一读取, 纯函数零副作用 node 可测
// 防御: NaN t / 缺 cfg / 非法字段 → 默认值(同 T-148/T-105 等纯函数家族)

const DEFAULTS = {
  capacityA: 200, // A 桶容量 L
  capacityB: 20, // B 桶容量 L
  ratio: 10, // A:B 体积比
  initialA: 1.0, // 初始液位比例 1.0=满
  initialB: 1.0,
  consumePerSec: 0.05, // 演示级每秒 A 桶消耗 L(1x 倍速)
  regenSecs: 0, // 自动回加周期秒; 0 = 永不回加
};

function num(v, fallback) {
  return Number.isFinite(v) ? v : fallback;
}

export function normalizeGlueLevelCfg(cfg) {
  const c = cfg || {};
  return {
    capacityA: num(c.capacityA, DEFAULTS.capacityA),
    capacityB: num(c.capacityB, DEFAULTS.capacityB),
    ratio: num(c.ratio, DEFAULTS.ratio),
    initialA: num(c.initialA, DEFAULTS.initialA),
    initialB: num(c.initialB, DEFAULTS.initialB),
    consumePerSec: num(c.consumePerSec, DEFAULTS.consumePerSec),
    regenSecs: num(c.regenSecs, DEFAULTS.regenSecs),
  };
}

/**
 * 纯函数: 输入 cfg + t(秒) + prev(上一帧快照), 输出新快照
 * 快照字段:
 *   levelA / levelB  当前液位比例 0..1
 *   volumeA / volumeB  当前剩余体积 L
 *   capacityA / capacityB  桶容量 L
 *   ratio  A:B 体积比
 *   refill  bool, true 表示本帧触发回加(0 → 1 跳变)
 *   tLast  上一帧 t(供主循环连续推进)
 */
export function glueLevelState(cfg, t, prev) {
  const c = normalizeGlueLevelCfg(cfg);
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  const safePrevT = (prev && Number.isFinite(prev.tLast)) ? prev.tLast : 0;
  const dt = Math.max(0, safeT - safePrevT);
  // 当前液位(从 prev 续传, 缺省回退初始)
  let levelA = (prev && Number.isFinite(prev.levelA)) ? prev.levelA : c.initialA;
  let levelB = (prev && Number.isFinite(prev.levelB)) ? prev.levelB : c.initialB;
  let refill = false;
  // 演示级回加: regenSecs > 0 时, 液位为 0 后按周期回加满
  if (c.regenSecs > 0 && levelA <= 0 && levelB <= 0) {
    const cycle = c.regenSecs;
    const inCycle = safeT % cycle;
    if (inCycle < dt && dt > 0) {
      // 本帧进入新周期 → 回加满
      levelA = 1.0;
      levelB = 1.0;
      refill = true;
    }
  }
  // 自然消耗: A 桶消耗率 = consumePerSec / capacityA, B 桶 = 同 / capacityB / ratio
  if (dt > 0 && c.capacityA > 0 && c.capacityB > 0 && c.ratio > 0) {
    const consumeAFrac = (c.consumePerSec * dt) / c.capacityA;
    const consumeBFrac = (c.consumePerSec * dt) / c.capacityB / c.ratio;
    levelA = Math.max(0, levelA - consumeAFrac);
    levelB = Math.max(0, levelB - consumeBFrac);
  }
  // 钳制到 [0, 1]
  levelA = Math.max(0, Math.min(1, levelA));
  levelB = Math.max(0, Math.min(1, levelB));
  return {
    levelA,
    levelB,
    volumeA: levelA * c.capacityA,
    volumeB: levelB * c.capacityB,
    capacityA: c.capacityA,
    capacityB: c.capacityB,
    ratio: c.ratio,
    refill,
    tLast: safeT,
  };
}

// 工厂: 封装内部 tLast 状态, 主循环每帧调用 step(t, delta, multiplier)
export function createGlueLevelMonitor(cfg) {
  const c = normalizeGlueLevelCfg(cfg);
  let snap = glueLevelState(c, 0, null);
  let paused = false;
  return {
    // 推进一步(t 为墙钟秒, delta 为时间增量, multiplier 为倍速 1x/5x/30x)
    step(t, delta, multiplier) {
      if (paused) return snap;
      const safeDelta = Number.isFinite(delta) ? Math.max(0, Math.min(delta, 10)) : 0;
      const mul = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
      if (safeDelta <= 0) return snap;
      const tNow = (Number.isFinite(t) ? t : snap.tLast) + safeDelta * mul;
      snap = glueLevelState(c, tNow, snap);
      return snap;
    },
    setPaused(p) { paused = !!p; return snap; },
    snapshot() { return { ...snap }; },
    config() { return { ...c }; },
    reset() {
      snap = glueLevelState(c, 0, null);
      return snap;
    },
    // 手动加胶(真实操作员行为, 演示控制台预留)
    refill() {
      snap = { ...snap, levelA: 1.0, levelB: 1.0, volumeA: c.capacityA, volumeB: c.capacityB, refill: true };
      return snap;
    },
  };
}

export default { glueLevelState, createGlueLevelMonitor, normalizeGlueLevelCfg };
