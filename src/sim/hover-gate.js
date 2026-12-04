// 悬停拾取节流判定（纯函数事实源，2026-12-03 PDCA 轮）
// ---------------------------------------------------------------------------
// 背景（以代码为准）：P-27（2026-12-03 09:00）把悬停 raycast 从「每帧一次」改成
//   180ms 节流 + 轨道拖动期跳过 + 拖动结束后 150ms 冷却，但判定条件内联在 main.js
//   的渲染循环里 —— 只能靠「耗时数组 + 肉眼看」旁证。M2 独立复核（12-03 13:44）指出：
//   `__HOVER_MS__` 只存单次耗时、且 length ≥ 200 后不再记录，**没有任何触发时刻**，
//   于是「≤5.5 次/秒、拖动期 0」这两条对外声称的结论**不可证伪**（P2）。
//
// 本模块把判定抽为零 THREE / 零 DOM 的纯函数：
//   · node 侧用边界值 + 变异体直接测语义（test-hover-gate.mjs）；
//   · 产品侧必须**真实消费**本函数（守卫断言 main.js 的门控走 hoverGate()，不是另写一套）；
//   · 真机探针再用 `__HOVER_AT__` 的触发时刻验证「相邻两次间隔 ≥ 下限」。
//
// 语义与改前的内联条件逐字等价：
//   hoverDirty && !cameraDragging && now - hoverRayAt >= 180 && now - cameraDragEndAt >= 150
// 参数含义：
//   now       本帧时间（performance.now，ms）
//   lastAt    上一次真正执行 raycast 的时刻（0 = 从未执行）
//   dragging  轨道控制是否正在拖动
//   dragEndAt 上一次拖动结束时刻（0 = 从未拖动）
export const HOVER_GATE_SPEC = Object.freeze({
  minIntervalMs: 180, // 相邻两次 raycast 的最小间隔（180ms ≈ 5.56 次/秒上限）
  dragCooldownMs: 150, // 拖动结束后冷却：拖动时视线在变，悬停本身无意义
});

/**
 * 悬停拾取门控判定。
 * 返回 { run, reason }：run=true 才允许执行 raycast；
 * reason ∈ 'ok' | 'dragging' | 'throttled' | 'cooldown' | 'invalid'（供探针/日志归因）。
 */
export function hoverGate(now, lastAt, dragging, dragEndAt, spec = HOVER_GATE_SPEC) {
  const t = Number(now);
  const last = Number(lastAt);
  const end = Number(dragEndAt);
  // 非法输入一律不执行：与改前内联条件（NaN 比较恒 false）逐字等价，不用「钳 0」掩盖问题
  if (!Number.isFinite(t) || !Number.isFinite(last) || !Number.isFinite(end)) {
    return { run: false, reason: 'invalid' };
  }
  if (dragging) return { run: false, reason: 'dragging' };
  if (t - last < spec.minIntervalMs) return { run: false, reason: 'throttled' };
  if (t - end < spec.dragCooldownMs) return { run: false, reason: 'cooldown' };
  return { run: true, reason: 'ok' };
}
