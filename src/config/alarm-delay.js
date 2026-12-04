// P2 ⑧ 第四子项「产生侧 on/off-delay 抖振抑制计时器」事实源(2026-11-16)
// ----------------------------------------------------------------------------
// 语义:ISA-18.2 / IEC 62682 报警条件化(alarm conditioning)的两段延时。
//   · on-delay  : 规则条件必须**连续命中** onSec 仿真秒才产生报警事件;
//                 短于该窗口的瞬时尖峰(如进料瞬间水雾包络未爬满)不产生事件。
//   · off-delay : 规则条件消失后必须**连续稳定** offSec 仿真秒才允许恢复;
//                 期间条件回弹则计时清零,报警不消失、也不产生第二条。
// 与 §27 显示层去抖的区别:本层作用于**事件产生侧**,被抑制的尖峰根本没有
// 事件对象,徽标活跃计数 / 报警声音(T-097)/ 3D 报警环 / 遥测 alarm.activeCount
// 随真实状态机同步变化,不是列表层伪装下降。
//
// 取值出处(M1,不引入厂商未公开数值,全部取项目内既有量级):
//   · onSec  = 2 仿真秒 = SIM.alarm.hold(6 s)的 1/3,且 > 主循环单帧 delta 上限
//             0.1 s × 演示倍速,故单帧尖峰无法触发;又远小于 ALARM_SOURCES 最小
//             minGap 30 / 40 s 与异常引擎 40~120 s,不会吞并两次独立报警。
//   · offSec = 3 仿真秒 = SIM.alarm.hold(6 s)的 1/2;既有 cfg.hold 从产生时刻算的
//             最短保持口径在 AlarmCenter 内并联保留,故本延时只可能推迟恢复,
//             不可能让报警比历史口径更早消失。
//   · maxTracked = 24 键:ALARM_SOURCES 共 9 源(其中 6 源为规则触发),留余量;
//             防御伪造 key 令计时台账无限增长。
//   · enabled = true:总开关。关闭态由 AlarmCenter 走历史路径逐字复现。
//
// 架构边界:零 import / 零 THREE / 零 DOM / 零色板与其它语义层,node 可直测。
// 计时台账是纯数据对象(普通对象 + 数值),不持有事件引用,reset 时整体重建。
// ----------------------------------------------------------------------------

// 冻结规格(四键,逐键均有产品侧真实消费点,无悬空登记值)
export const ALARM_DELAY_SPEC = Object.freeze({
  onSec: 2,
  offSec: 3,
  enabled: true,
  maxTracked: 24,
});

// 决策词表(独立声明,不别名化其它语义层的词表)
export const ALARM_DELAY_DECISIONS = Object.freeze([
  'idle', 'hold', 'raise', 'clear',
]);

// 规格快照:允许测试以 overrides 钉死边界,非法值一律回退冻结规格(不引入 NaN)
export function alarmDelaySpec(overrides) {
  const o = overrides && typeof overrides === 'object' ? overrides : {};
  return Object.freeze({
    onSec: Number.isFinite(o.onSec) && o.onSec > 0 ? o.onSec : ALARM_DELAY_SPEC.onSec,
    offSec: Number.isFinite(o.offSec) && o.offSec > 0 ? o.offSec : ALARM_DELAY_SPEC.offSec,
    enabled: o.enabled === undefined ? ALARM_DELAY_SPEC.enabled : !!o.enabled,
    maxTracked: Number.isInteger(o.maxTracked) && o.maxTracked > 0
      ? o.maxTracked : ALARM_DELAY_SPEC.maxTracked,
  });
}

// 新计时台账(每键 = { on 连续命中秒, off 连续消失秒 })
export function createAlarmDelayState() {
  return {};
}

// 源键归一:只接受非空字符串,去首尾空白;非法键不参与计时(防御伪造输入)
export function alarmDelayKeyOf(id) {
  return typeof id === 'string' ? id.trim() : '';
}

// 单源一步推进(纯函数:返回新台账,不修改入参)
//   condition —— 本帧规则条件是否命中; active —— 该源是否已有未恢复事件;
//   delta     —— 本帧有效仿真秒(δ≤0 视为 0)。
// 返回 { state, decision, onHeld, offHeld };decision ∈ ALARM_DELAY_DECISIONS。
export function stepAlarmDelay(state, key, condition, active, delta, overrides) {
  const spec = alarmDelaySpec(overrides);
  const k = alarmDelayKeyOf(key);
  if (!k) return { state, decision: 'idle', onHeld: 0, offHeld: 0 };
  // 关闭态:即时决策、台账保持为空,逐位复现历史「命中即产生 / 消失即待恢复」口径
  if (!spec.enabled) {
    const decision = condition ? (active ? 'hold' : 'raise') : (active ? 'clear' : 'idle');
    return { state, decision, onHeld: 0, offHeld: 0 };
  }
  const dt = Number.isFinite(delta) && delta > 0 ? delta : 0;
  const base = state && typeof state === 'object' ? state : {};
  const prev = base[k] || { on: 0, off: 0 };
  let on = prev.on;
  let off = prev.off;
  let decision = 'idle';
  if (condition && !active) {
    on += dt; off = 0;
    if (on >= spec.onSec) { decision = 'raise'; on = 0; off = 0; }
  } else if (condition && active) {
    on = 0; off = 0; // 已有事件:条件持续只保持,不重复产生
  } else if (!condition && active) {
    off += dt; on = 0;
    if (off >= spec.offSec) { decision = 'clear'; on = 0; off = 0; }
  } else {
    on = 0; off = 0; // 无事件且条件未命中:清零(抖振尖峰在此被抑制)
  }
  const next = { ...base };
  if (on === 0 && off === 0) delete next[k];
  else next[k] = { on, off };
  // 容量上限:超出时按登记顺序淘汰最早的键(本键保留,避免刚写入即被淘汰)
  const keys = Object.keys(next);
  if (keys.length > spec.maxTracked) {
    let drop = keys.length - spec.maxTracked;
    for (const old of keys) {
      if (drop <= 0) break;
      if (old !== k) { delete next[old]; drop -= 1; }
    }
  }
  return { state: next, decision, onHeld: on, offHeld: off };
}

// 当前阶段(供台账统计与探针取证):'on' 计时中 / 'off' 计时中 / 'idle' 无计时
export function alarmDelayPhaseOf(state, key) {
  const k = alarmDelayKeyOf(key);
  const s = state && typeof state === 'object' && k ? state[k] : null;
  if (!s) return 'idle';
  if (s.on > 0) return 'on';
  if (s.off > 0) return 'off';
  return 'idle';
}

// 台账统计(产品侧真实消费点:AlarmCenter.delayStats();防悬空登记值)
export function alarmDelayStats(state, overrides) {
  const spec = alarmDelaySpec(overrides);
  const keys = state && typeof state === 'object' ? Object.keys(state) : [];
  const phases = keys.map((k) => [k, alarmDelayPhaseOf(state, k)]);
  return {
    tracked: keys.length,
    onPending: phases.filter(([, p]) => p === 'on').length,
    offPending: phases.filter(([, p]) => p === 'off').length,
    onSec: spec.onSec,
    offSec: spec.offSec,
    enabled: spec.enabled,
    phases,
  };
}
