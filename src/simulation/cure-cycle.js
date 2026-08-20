// 中空玻璃固化库位状态机(T-146):6 库位 3 态轮转(空/固化/就绪)
// 真实工艺:胶体固化分三阶段 —— 初固化 2~4h 表干 / 基本固化 24h /
// 后固化 7~28d(初固化阶段玻璃不可搬运,基本固化后即"可出库")。
// 演示级时基:真实时长按小时计无法在 1 分钟演示中看出"一片玻璃从
// 进入到出库"完整流程,故缩放为 1 秒级(empty 2s → curing 5s → ready
// 4s → empty 循环,合计 11s 一轮);6 库位错相位(每库位依次轮转),
// 形成持续流动感,观众一眼可读"库位状态实时变化"。
//
// 节拍设计:每库位独立维护一个 tEnter(进入当前态的累计时间),
// 6 库位相差 phaseOffset=1.85s,使任意时刻 N 个库位处于不同状态(轮转)。
// 纯函数设计:入参 (t, cfg, prevSlots) → 新 slots 数组,无副作用,
// node 可直接测试,主循环每帧推进。
//
// 关键实现:初始化时**预计算**每个库位在 t 时刻的"已切态次数"
// 和"当前态进入时刻" —— 因为 phaseOffset=1.85s 远小于 dwellSum=11s,
// 初始 tEnter 很负(如 idx=5 的 tEnter=-9.25s),若只在每帧切 1 次,
// 需要很多帧才能追上,因此初始化要一次算清"切了多少次完整循环 +
// 当前态进入多久"。
import { IGOUT } from '../config/equipment-config.js';

// 状态枚举常量(便于外部 import 复用,避免魔术字符串)
export const SLOT_STATUS = Object.freeze({
  EMPTY: 0, // 空库位
  CURING: 1, // 固化中(初固化 2~4h 表干)
  READY: 2, // 可出库(基本固化 24h 完成)
});

// 给定 cfg + idx + t,计算该库位在 t 时刻的状态(状态 + 当前态已停留时间)
function computeStateAt(t, idx, cfg) {
  // 该库位"理论上首次切态时间"—— phaseOffset 错相位起点
  const t0 = -cfg.phaseOffset * idx;
  // 距离 t0 已过时间
  let elapsed = t - t0;
  // 切了多少次完整循环 + 当前段剩余
  const dwellSum = cfg.emptyToCuring + cfg.curingToReady + cfg.readyToEmpty;
  // 支持 t < t0(很负)的"过去" —— elapsed 为负
  if (elapsed < 0) {
    // 还在初始 empty 段(未开始)
    return { status: SLOT_STATUS.EMPTY, tEnter: t - elapsed };
  }
  // 计算完整循环数
  const cycles = Math.floor(elapsed / dwellSum);
  // 剩余时间(在当前完整循环内)
  let remaining = elapsed - cycles * dwellSum;
  // 推进状态直到剩余时间 < 当前态 dwell
  let status = SLOT_STATUS.EMPTY;
  const d0 = cfg.emptyToCuring;
  const d1 = cfg.curingToReady;
  const d2 = cfg.readyToEmpty;
  if (remaining >= d0) { remaining -= d0; status = SLOT_STATUS.CURING; }
  if (remaining >= d1 && status === SLOT_STATUS.CURING) { remaining -= d1; status = SLOT_STATUS.READY; }
  if (remaining >= d2 && status === SLOT_STATUS.READY) { remaining -= d2; status = SLOT_STATUS.EMPTY; }
  // 当前态进入时刻 = t - remaining
  return { status, tEnter: t - remaining };
}

// 主入口:slots 状态机推进纯函数
//   入参:t 累计仿真时间(s,与主时钟同源)/ cfg 来自 IGOUT.cure(可选,默认 IGOUT.cure)
//   prevSlots 上一次输出(可空;空时按 6 库位初值创建)
//   返回:新 slots 数组(共 6 元素,每元素 {status, tEnter, dwellT, statusName, color, progress})
//
// 防御性:① prevSlots 长度不是 6 → 创建新的 6 元素初值;② 任一字段
// 非法 → 该库位回退 EMPTY/0;③ cfg 缺字段 → 默认 IGOUT.cure。
export function cureCycle(t, cfg = IGOUT.cure, prevSlots = null) {
  // 配置兜底
  const safe = {
    emptyToCuring: Number.isFinite(cfg?.emptyToCuring) && cfg.emptyToCuring > 0 ? cfg.emptyToCuring : 2.0,
    curingToReady: Number.isFinite(cfg?.curingToReady) && cfg.curingToReady > 0 ? cfg.curingToReady : 5.0,
    readyToEmpty: Number.isFinite(cfg?.readyToEmpty) && cfg.readyToEmpty > 0 ? cfg.readyToEmpty : 4.0,
    phaseOffset: Number.isFinite(cfg?.phaseOffset) ? cfg.phaseOffset : 1.85,
  };
  const STATUS_NAMES = ['empty', 'curing', 'ready'];
  const STATUS_DWELL = [safe.emptyToCuring, safe.curingToReady, safe.readyToEmpty];

  // t 兜底(非有限 → 0)
  const safeT = Number.isFinite(t) ? t : 0;

  // 逐库位:从 prevSlots 继承 + 推进;prevSlots 缺则用 computeStateAt 计算
  const slots = [];
  for (let i = 0; i < 6; i++) {
    let status, tEnter;
    if (Array.isArray(prevSlots) && prevSlots.length === 6 && prevSlots[i]) {
      const ps = prevSlots[i];
      status = Number.isInteger(ps.status) && ps.status >= 0 && ps.status <= 2 ? ps.status : SLOT_STATUS.EMPTY;
      tEnter = Number.isFinite(ps.tEnter) ? ps.tEnter : 0;
      // 推进:判断是否需要切态
      const dwell = STATUS_DWELL[status];
      if (safeT - tEnter >= dwell) {
        status = (status + 1) % 3;
        tEnter = safeT;
      }
    } else {
      // 无 prevSlots:用 computeStateAt 预计算
      const s = computeStateAt(safeT, i, safe);
      status = s.status;
      tEnter = s.tEnter;
    }
    slots.push({
      idx: i,
      status,
      statusName: STATUS_NAMES[status],
      tEnter,
      dwellT: STATUS_DWELL[status],
      // 进度 0..1(在当前态已停留时间占比)
      progress: Math.min(1, Math.max(0, (safeT - tEnter) / STATUS_DWELL[status])),
      color: [0x4a5360, 0xe0b53a, 0x2fae5e][status], // empty/curing/ready
    });
  }

  return slots;
}

// 辅助:统计当前已固化 N(状态为 ready 的库位数)
export function countReady(slots) {
  if (!Array.isArray(slots)) return 0;
  let n = 0;
  for (const s of slots) if (s.status === SLOT_STATUS.READY) n += 1;
  return n;
}

// 辅助:统计当前固化中 N(状态为 curing 的库位数)
export function countCuring(slots) {
  if (!Array.isArray(slots)) return 0;
  let n = 0;
  for (const s of slots) if (s.status === SLOT_STATUS.CURING) n += 1;
  return n;
}
