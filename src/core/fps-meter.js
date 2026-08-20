// 帧率实测(T-077,M8 性能达标实测):rAF 计数 → 滑动窗口 fps + 累计统计 —— core 层第二模块。
// 用途:
//   ① 浏览器侧挂 __FPS__ 钩子,无头探针/巡检三档(高/中/低)各采样窗口 fps,验证
//      "性能档位机制生效"(低档渲染负担最小 → 帧率不应低于高档)并记录实测数值;
//   ② 交付文档性能实测报告(docs/performance-report.md)的数据来源;
//   ③ 性能回归监控:每次巡检对比 avgFps/窗口 fps 是否回退(与 __PERF__ 静态基线互补)。
// 依赖:零 THREE 零 DOM(node 冒烟喂假时钟全测;浏览器侧每帧 tick 一次)。
// 语义:
//   - tick(now) 每帧调用一次(浏览器侧在整帧渲染完成后),时间戳入环形缓冲;
//   - snapshot() 返回最近窗口 fps + 累计统计(totalFrames/elapsedMs/avgFps/min/max);
//   - 窗口 = 滑动时间窗(windowSec 默认 1s),旧样本自动滑出(窗口 < 2 帧时 fps=0,
//     不更新累计 min/max,避免冷启动假低值)。

// ---------- 归一化设置 ----------
// 接受部分覆盖;windowSec 非法(≤0)→ 1s;maxSamples 防御性上限(防缓冲无限膨胀)。
export function normalizeFpsSettings(settings = {}) {
  const s = settings || {};
  return {
    windowSec: s.windowSec > 0 ? s.windowSec : 1,
    maxSamples: s.maxSamples > 0 ? s.maxSamples : 240,
  };
}

// ---------- 纯函数:窗口 fps ----------
// 给定样本时间戳数组(升序)与当前时间 → 最近 windowSec 秒内的帧率。
// 帧率 = 窗口内"间隔数" / "时间跨度" × 1000(样本 n 个 → 间隔 n-1 个)。
// 边界:样本 < 2 → 0;窗口内样本 < 2 → 0;跨度 ≤ 0(同时间戳)→ 0(防除零)。
export function computeFps(times, now, windowSec = 1) {
  if (!Array.isArray(times) || times.length < 2) return 0;
  const winStart = now - windowSec * 1000;
  let first = -1;
  let last = -1;
  let n = 0;
  for (let i = times.length - 1; i >= 0; i -= 1) {
    const t = times[i];
    if (t < winStart) break; // 时间戳升序,倒序遍历到窗口外即止
    if (last < 0) last = t;
    first = t;
    n += 1;
  }
  if (n < 2) return 0;
  const span = last - first;
  if (span <= 0) return 0;
  return ((n - 1) / span) * 1000;
}

// 一位小数(显示口径统一;0.005 四舍五入)
function round1(v) {
  return Math.round(v * 10) / 10;
}

// ---------- 工厂:帧率计 ----------
// createFpsMeter({ settings: { windowSec, maxSamples } })
//   tick(now)    每帧调用;now 缺省自动取 performance.now()/Date.now() 兜底
//   snapshot()   { fps(窗口), frames(缓冲样本数), spanMs(窗口跨度),
//                  windowSec, totalFrames(累计帧数), elapsedMs(累计时长),
//                  avgFps(累计平均), minFps/maxFps(累计窗口极值) }
export function createFpsMeter({ settings } = {}) {
  const cfg = normalizeFpsSettings(settings);
  const times = []; // 升序时间戳(窗口裁剪)
  let totalFrames = 0;
  let firstTs = null;
  let minFps = Infinity;
  let maxFps = 0;
  let lastFps = 0;

  function now() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function tick(at = now()) {
    times.push(at);
    if (firstTs === null) firstTs = at;
    totalFrames += 1;
    // 窗口裁剪:移除窗口外旧样本(保留 ≥1 个,缓冲不空)
    const winStart = at - cfg.windowSec * 1000;
    while (times.length > 1 && times[0] < winStart) times.shift();
    // 上限防御(极端慢速/后台切回)
    while (times.length > cfg.maxSamples) times.shift();
    // 窗口 fps 累计极值(窗口 < 2 帧 → 0,不更新)
    const fps = computeFps(times, at, cfg.windowSec);
    if (fps > 0) {
      if (fps < minFps) minFps = fps;
      if (fps > maxFps) maxFps = fps;
    }
    lastFps = fps;
  }

  function snapshot() {
    const spanMs = times.length >= 2 ? times[times.length - 1] - times[0] : 0;
    const elapsedMs = firstTs === null ? 0 : times[times.length - 1] - firstTs;
    return {
      fps: round1(lastFps),
      frames: times.length,
      spanMs: Math.round(spanMs),
      windowSec: cfg.windowSec,
      totalFrames,
      elapsedMs: Math.round(elapsedMs),
      avgFps: round1(totalFrames > 0 && elapsedMs > 0 ? (totalFrames / elapsedMs) * 1000 : 0),
      minFps: minFps === Infinity ? 0 : round1(minFps),
      maxFps: round1(maxFps),
    };
  }

  return { tick, snapshot, get settings() { return cfg; } };
}
