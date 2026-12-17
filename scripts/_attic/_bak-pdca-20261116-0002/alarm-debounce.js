// 告警去抖(同源抖振聚合显示)「单一事实源」
// (U-14 / 驾驶舱交互范式重构 P2 ⑧ 第二子项,2026-11-15 18:13 轮)
//
// 定位:把「同一告警源在短窗口内反复产生事件(chattering)时,列表如何合并显示、
//       合并后如何确认」这一去抖语义只在本文件定义一次。改造前 src/ui/alarm-panel.js
//       对 snap.events 逐条渲染,同一源每隔数十仿真秒抖一次就占一行,6 行列表被
//       同源重复条目刷满 —— 设计文档 §1 C6「报警泛滥」与 §4 P2 ⑧「去抖」正指此。
//
// 出处(权威依据,摘句):
//   · docs/cockpit-interaction-redesign.md §1 C6 「报警泛滥是最严重且最被忽视的问题」
//     → 「报警面板需按优先级分组、去抖、给处置建议」;§4 P2 期 ⑧「告警优先级分组 +
//     处置建议 + 去抖」;§2.3 根因归类「报警泛滥 / 无处置指引」违反 ISA-101。
//   · 窗口取值的**项目内既有量级出处**:src/data/alarm.js 的 ALARM_SOURCES 已为
//     同源规则触发设 minGap(agvWait 40 仿真秒 / mistLow 30 仿真秒),
//     src/simulation/anomaly-engine.js 四类异常 minGap 为 40/70/120/60 仿真秒。
//     取 windowSec=60:覆盖规则源最大 40 的 1.5 倍(短周期抖振),又小于急停 120
//     的间隔,不会把两次独立急停误并成一条。不引入厂商未公开的分钟数。
//   · 合并后「计数徽标 + 一次确认覆盖整组」参照 ISA-101 / High Performance HMI
//     告警管理惯例:同源抖振聚合计数而非逐条刷屏,确认动作须作用于整组事件。
//
// 口径边界(防止「不同语义层硬对照」,本项目已多次踩坑):
//   · 本层是「抖振聚合」语义层,与 alarm-advice.js(处置语义)、alarm-palette.js
//     (告警等级色)、status-palette.js / andon-palette.js 各自独立,
//     **不 import 任何其它语义层或色板**;归一键虽与 alarmAdviceKeyOf 同形,
//     但属不同物理量(聚合主体 vs 处置查表键),独立声明、不别名化。
//   · **不改告警产生/确认/恢复状态机**(src/data/alarm.js 逐字节不动),不改徽标
//     活跃计数、声音触发(T-097)、ANDON、3D 报警环口径;本层只决定列表显示行数。
//   · 聚合仅限「同源 + 同等级 + 同生命周期态」且相邻事件间隔 ≤ 窗口:
//     不同等级 / active 与 resolved 混排不得合并,避免确认语义被混淆。
//   · ⑨ L2→L3 下钻、⑩ 角色视图、按分组重排列表 / 折叠、按实时告警动态改写建议
//     仍属后续子项,本轮不冒充完成。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言
//       (M5 可证伪判据见 scripts/test-alarm-debounce.mjs 与
//        docs/authenticity-params.md §27)。

// ---------- 去抖规格(唯一定义处,冻结) ----------
// windowSec = 同源抖振聚合窗口(仿真秒);keyFields = 聚合主体三字段;
// maxRepeat = 计数徽标上限(防溢出);enabled = 关闭态换据开关(保历史结论)。
export const ALARM_DEBOUNCE_SPEC = Object.freeze({
  windowSec: 60,
  keyFields: Object.freeze(['sourceId', 'level', 'state']),
  maxRepeat: 99,
  enabled: true,
});

// ---------- 纯函数 ----------

// 事件归一键(独立声明,不 import 处置语义层):
// sourceId 优先(AlarmCenter._spawn 写入),其次 id / type;
// 换型源 co-* → changeover、急停复位 estop-reset* → estop_reset。
export function alarmDebounceKeyOf(ev) {
  const raw = ev && (ev.sourceId || ev.id || ev.type);
  const key = raw == null ? '' : String(raw);
  if (key.startsWith('co-')) return 'changeover';
  if (key.startsWith('estop-reset')) return 'estop_reset';
  return key;
}

// 等级 / 生命周期态归一:非法值一律回退到可比较的合法档,避免 undefined 相互碰撞
// 造成「不同事件被误并」(守卫 ② 段以独立字面量逐位对照)。
export function normalizeDebounceLevel(level) {
  return level === 'alarm' || level === 'warn' || level === 'info' ? level : 'warn';
}

export function normalizeDebounceState(state) {
  return state === 'active' || state === 'acked' || state === 'resolved' ? state : 'active';
}

// 分组键 = 归一键 | 等级 | 生命周期态(三字段同时相等才可能合并)。
export function alarmDebounceGroupKeyOf(ev) {
  return `${alarmDebounceKeyOf(ev)}|${normalizeDebounceLevel(ev && ev.level)}|${normalizeDebounceState(ev && ev.state)}`;
}

// 核心:把事件序列聚合为「显示行」。
// 输入按 time 倒序稳定排序(与 AlarmCenter.events 一致,但守卫可用乱序输入验证);
// 相邻两条若分组键相同且时间差 ∈ [0, windowSec] → 并入同一组(链式窗口);
// 代表事件取组内**最新**一条,ids 为组内全部 id(时间倒序),供确认动作覆盖整组。
// opts.enabled=false → 逐条独立成组,用于「换据不削弱」的关闭态取证。
export function debounceAlarmRows(events, opts = {}) {
  const ordered = (Array.isArray(events) ? events : [])
    .map((ev, i) => ({ ev: ev || {}, i, time: Number.isFinite(ev && ev.time) ? ev.time : 0 }))
    .sort((a, b) => b.time - a.time || a.i - b.i);
  const enabled = opts.enabled === false ? false : ALARM_DEBOUNCE_SPEC.enabled;
  const windowSec = Number.isFinite(opts.windowSec) ? opts.windowSec : ALARM_DEBOUNCE_SPEC.windowSec;
  const groups = [];
  for (const it of ordered) {
    const key = alarmDebounceGroupKeyOf(it.ev);
    const last = groups.length ? groups[groups.length - 1] : null;
    const gap = last ? last.prevTime - it.time : Infinity;
    if (enabled && last && last.key === key && gap >= 0 && gap <= windowSec) {
      last.repeat += 1;
      last.ids.push(it.ev.id);
      last.oldestTime = it.time;
      last.prevTime = it.time;
    } else {
      groups.push({
        key, event: it.ev, repeat: 1, ids: [it.ev.id],
        newestTime: it.time, oldestTime: it.time, prevTime: it.time,
      });
    }
  }
  return Object.freeze(groups.map((g) => Object.freeze({
    key: g.key,
    event: g.event,
    repeat: Math.min(g.repeat, ALARM_DEBOUNCE_SPEC.maxRepeat),
    ids: Object.freeze(g.ids.slice()),
    newestTime: g.newestTime,
    oldestTime: g.oldestTime,
  })));
}

// 零 DOM 行属性:供 src/ui/alarm-panel.js 的 refresh() 真实消费。
// repeat=1 不显示徽标(label 为空),避免每条都挂无意义标记;
// ackIds 为整组 id 快照,面板「确认」按钮逐条回调,保证合并后确认语义不丢事件。
export function alarmDebounceRowAttrs(group) {
  const raw = Number(group && group.repeat);
  const n = Math.min(Math.max(1, Number.isFinite(raw) ? raw : 1), ALARM_DEBOUNCE_SPEC.maxRepeat);
  const ids = group && Array.isArray(group.ids) ? group.ids : [];
  return Object.freeze({
    repeat: n,
    dataRepeat: String(n),
    label: n > 1 ? `×${n}` : '',
    title: n > 1
      ? `同源抖振合并 ${n} 次(窗口 ${ALARM_DEBOUNCE_SPEC.windowSec} 仿真秒);状态机仍保留 ${n} 条事件`
      : '',
    ackIds: Object.freeze(ids.slice()),
  });
}

// 一组事件的去抖统计(台账 / 面板 root 属性 / 异源探针取证用):
// displayed = 合并后显示行数,suppressed = 被合并掉的条数,maxRepeat = 最大重复数。
// 面板真实消费,防止规格词表变成「悬空登记值」。
export function alarmDebounceStats(events) {
  const groups = debounceAlarmRows(events);
  const total = Array.isArray(events) ? events.length : 0;
  return Object.freeze({
    total,
    displayed: groups.length,
    suppressed: total - groups.length,
    maxRepeat: groups.reduce((m, g) => Math.max(m, g.repeat), 0),
    enabled: ALARM_DEBOUNCE_SPEC.enabled,
  });
}

// 规格快照:守卫 / 探针读取,避免测试侧自造字面量。
export function alarmDebounceSpec() {
  return Object.freeze({
    windowSec: ALARM_DEBOUNCE_SPEC.windowSec,
    keyFields: Object.freeze(ALARM_DEBOUNCE_SPEC.keyFields.slice()),
    maxRepeat: ALARM_DEBOUNCE_SPEC.maxRepeat,
    enabled: ALARM_DEBOUNCE_SPEC.enabled,
  });
}
