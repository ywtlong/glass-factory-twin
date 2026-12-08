// 帧率统计核(core 层,fps-meter 的配套纯函数)。
// 用途:把"实测 fps 数字怎么算出来的"从探针脚本里抽出来,成为**唯一事实源** ——
//   scripts/measure-fps-cdp.mjs 只负责采原始时间戳与调这三个函数;
//   scripts/test-performance-baseline.mjs 用同一组函数喂假帧序列做守卫。
// 为什么必须抽出来:性能轮的典型失败不是"没有探针",而是"探针打印的数字自己编的"
//   (2026-12-06 复核旧 measure-fps.mjs:drawCalls 从错层级读、10s 采样首轮秒退)。
//   算法只要有两份实现,守卫就只会验证另一份代码,被测对象反而没被验证。
// 依赖:零 THREE 零 DOM 零 I/O,node 可直接 import。

// 帧间隔分位数(ms)。stamps = 页面内 rAF 逐帧 performance.now() 时间戳(升序);
// 空集合/单帧返回 NaN(调用方须先断言非空,不得默认通过 —— 纪律 D)。
export function gapQuantile(stamps, p) {
  if (!Array.isArray(stamps) || stamps.length < 2) return NaN;
  const gaps = [];
  for (let i = 1; i < stamps.length; i += 1) gaps.push(stamps[i] - stamps[i - 1]);
  gaps.sort((a, b) => a - b);
  // 最近秩法(nearest-rank)必须按**实数秩**取整:ceil(p × n)。
  // 坑:JS 浮点里 0.95 × 21 = 19.950000000000003,ceil → 20,再 −1 = 19,
  // 恰好漏掉唯一那一次 200ms 卡顿(下标 20)。故先减一个极小 epsilon 再 ceil ——
  // 数学上 p × n 为整数时不应跳到上一档(p=0.5,n=4 期望秩 2,而非 3)。
  //
  // 2026-12-06 复核结论(重要,防下次又改错):曾怀疑此处 −ε 把非整数秩也压档、
  // 导致 p95 吞掉长卡顿,**实测证伪** —— 对 2~31 个帧间隔的取值范围逐一比对,
  // 该写法与「仅对整点退一档」的写法输出**逐值相同**。真正让守卫 Ⅰ 判红的是
  // 测试夹具的期望值写错(21 个间隔里只有 1 个 200ms,p95 秩 20 本来就取不到它),
  // 不是实现缺陷。故此处保持原样,不动实现、只改夹具。
  const k = Math.min(gaps.length - 1, Math.max(0, Math.ceil(p * gaps.length - 1e-9) - 1));
  return gaps[k];
}

// 均值 fps = (帧数 − 1) / 跨度 × 1000。跨度 ≤0 → NaN(不得返回 0 冒充"测到了很低"）
export function avgFpsFromStamps(stamps) {
  if (!Array.isArray(stamps) || stamps.length < 2) return NaN;
  const span = stamps[stamps.length - 1] - stamps[0];
  if (!(span > 0)) return NaN;
  return ((stamps.length - 1) / span) * 1000;
}

// 用累计帧增量与采样帧数互校:tick 每帧一次 ⇒ 增量应 ≈ 帧数−1(允许首尾边界 ±3)
export function meterConsistency(deltaFrames, sampledFrames) {
  if (!Number.isFinite(deltaFrames) || !Number.isFinite(sampledFrames)) return false;
  return Math.abs(deltaFrames - (sampledFrames - 1)) <= 3;
}
