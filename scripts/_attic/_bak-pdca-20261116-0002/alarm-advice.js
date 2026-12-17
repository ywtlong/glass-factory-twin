// 告警优先级分组 + 处置建议「单一事实源」
// (U-14 / 驾驶舱交互范式重构 P2 ⑧ 首子项,2026-11-14 22:20 轮)
//
// 定位:把「每条告警该由谁、在什么时限内、做什么」这一处置语义只在本文件定义一次。
//       改造前 src/ui/alarm-panel.js 只按 level 显示红/黄等级灯,操作员看到报警却
//       拿不到任何处置指引;设计文档 §4 P2 期判据明载「告警含建议字段」,§5 交付物
//       表第 6 行登记「P2 告警分组 + 下钻 ⬜ 待执行」。本轮落地前两维。
//
// 出处(权威依据,摘句):
//   · docs/cockpit-interaction-redesign.md §4「P2 交互深化:⑧ 告警优先级分组 +
//     处置建议 + 去抖」,判据「告警含建议字段」;§1 C1「信息不是越多越好,而是重构」;
//     §2.3 根因归类「报警泛滥 / 无处置指引」违反 ISA-101 告警管理惯例。
//   · docs/authenticity-params.md §16.5 口径边界:告警等级色语义层(alarm-palette.js)
//     与本层是不同物理量,不硬对照、不别名化。
//   · 三档时限取 ISA-101 / High Performance HMI 告警优先级分层:
//     P1 立即处置(安全/停机/质量重大) / P2 当班处置(工艺偏差) / P3 关注观察
//     (自动恢复/信息类),不引入厂商未公开的具体分钟数。
//   · 急停处置措辞依据 GB/T 16754-2021《机械安全 急停设计原则》;高压釜「分级泄压、
//     禁止带压开釜」为压力容器通用安全规程。
//
// 口径边界(防止「不同语义层硬对照」,本项目已多次踩坑):
//   · 本层是「告警处置语义」层,与 alarm-palette.js(告警等级色)、status-palette.js
//     (设备四态色)、andon-palette.js(安灯塔色板)各自独立,**不 import 任何色板**;
//   · 分组标签统一用中性弱色 + 中文文字区分,不新增任何等级色值,避免与 §3.3
//     「一切正常态用灰、异常才上色」冲突;
//   · 本轮**不改告警产生/确认/恢复状态机**(src/data/alarm.js 逐字节不动),
//     只在渲染层补充处置指引;去抖(debounce)与 L2→L3 下钻(⑨)留后续子项。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言
//       (M5 可证伪判据见 scripts/test-alarm-advice.mjs 与 docs/authenticity-params.md §26)。

// ---------- 优先级分组词表(唯一定义处,三档) ----------
// rank = 处置紧迫度序数(1 最急),守卫以独立字面量逐位对照。
export const ALARM_PRIORITY_GROUPS = Object.freeze({
  P1: Object.freeze({ key: 'P1', label: '立即处置', rank: 1 }),
  P2: Object.freeze({ key: 'P2', label: '当班处置', rank: 2 }),
  P3: Object.freeze({ key: 'P3', label: '关注观察', rank: 3 }),
});

// ---------- 告警源 → 处置语义词表(唯一定义处) ----------
// 键 = AlarmCenter 事件的 sourceId(规则源 / 模拟源 / 异常引擎注入源 / 换型源);
// level 为登记时的告警等级(仅用于守卫参数对照,运行时以事件实际 level 判回退);
// group 必须满足:alarm ⇒ P1、warn ⇒ P2 或 P3、info ⇒ P3(可证伪判据,见守卫 ⑦)。
// advice 为可执行中文处置指引,不含未公开厂商数值。
export const ALARM_ADVICE = Object.freeze({
  furnaceOver: Object.freeze({
    level: 'alarm', group: 'P1',
    advice: '核对加热区热电偶读数与功率输出,按工艺曲线降温;持续超限则停机检查加热元件',
  }),
  simPower: Object.freeze({
    level: 'alarm', group: 'P1',
    advice: '核查厂区配电与大功率设备启停时序,必要时切除非关键负荷',
  }),
  autoclavePress: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '确认釜内压力与泄压阀状态,按高压釜规程分级泄压,禁止带压开釜',
  }),
  glueTemp: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '核对胶桶加热与温控设定,检查胶料批次黏度,必要时换桶',
  }),
  agvWait: Object.freeze({
    level: 'warn', group: 'P3',
    advice: '确认交叉口避让雷达与调度占用,通行后自动恢复,无需人工干预',
  }),
  mistLow: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '检查磨削冷却喷嘴与水雾压力,补液后复核崩边率',
  }),
  vacpressLow: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '检查真空泵与密封条,复核真空表读数达标后再合片',
  }),
  simDust: Object.freeze({
    level: 'warn', group: 'P3',
    advice: '检查库区除尘与通风,确认玻璃表面清洁度',
  }),
  simCoolant: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '补加冷却水塔液位,检查循环泵与管路泄漏',
  }),
  edge_chipping: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '离线料箱已收次品,核对磨轮磨损与进给速度',
  }),
  roller_jam: Object.freeze({
    level: 'alarm', group: 'P1',
    advice: '现场确认堵片位置,清除叠片后按规程复位辊道,禁止伸手进入运行区',
  }),
  estop: Object.freeze({
    level: 'alarm', group: 'P1',
    advice: '确认急停触发原因,排除后按 GB/T 16754-2021 复位并逐级恢复产线',
  }),
  rework: Object.freeze({
    level: 'warn', group: 'P2',
    advice: '返工件已回流重磨,核对露点/气泡复检记录',
  }),
  estop_reset: Object.freeze({
    level: 'info', group: 'P3',
    advice: '产线已恢复,观察首件工艺参数与设备状态',
  }),
  changeover: Object.freeze({
    level: 'warn', group: 'P3',
    advice: '换型参数已下发,核对首件规格与刀路后恢复满速',
  }),
});

// 未登记源的兜底处置指引(按事件实际 level 归一,不臆测具体设备)
export const ALARM_ADVICE_FALLBACK = Object.freeze({
  alarm: Object.freeze({
    group: 'P1', advice: '立即确认报警设备状态,按现场规程停机排查后再恢复',
  }),
  warn: Object.freeze({
    group: 'P2', advice: '当班核对设备参数与工艺设定,记录偏差并跟踪复测',
  }),
  info: Object.freeze({
    group: 'P3', advice: '记录事件并观察后续运行,无需人工干预',
  }),
});

// ---------- 纯函数 ----------

// 事件归一键:sourceId 优先(AlarmCenter._spawn 写入),其次 id / type;
// 换型源 id 形如 co-param|co-sheet|co-material → 归一为 changeover;
// 急停复位 id 形如 estop-reset-<时刻> → 归一为 estop_reset。
export function alarmAdviceKeyOf(ev) {
  const raw = ev && (ev.sourceId || ev.id || ev.type);
  const key = raw == null ? '' : String(raw);
  if (key.startsWith('co-')) return 'changeover';
  if (key.startsWith('estop-reset')) return 'estop_reset';
  return key;
}

// 等级归一:仅 alarm / warn / info 三档,其余(含非法值)一律回退 warn。
export function normalizeAdviceLevel(level) {
  return level === 'alarm' || level === 'warn' || level === 'info' ? level : 'warn';
}

// 单条告警的处置语义。未登记源按事件等级走兜底;返回值冻结,调用方不可污染词表。
export function alarmAdviceOf(ev) {
  const key = alarmAdviceKeyOf(ev);
  const entry = Object.prototype.hasOwnProperty.call(ALARM_ADVICE, key)
    ? ALARM_ADVICE[key]
    : null;
  const level = normalizeAdviceLevel(ev && ev.level);
  const fallback = ALARM_ADVICE_FALLBACK[level];
  const group = entry ? entry.group : fallback.group;
  const advice = entry ? entry.advice : fallback.advice;
  const meta = ALARM_PRIORITY_GROUPS[group];
  return Object.freeze({
    key, matched: !!entry, level,
    group, groupLabel: meta.label, rank: meta.rank,
    advice,
  });
}

// 零 DOM 行属性:供 src/ui/alarm-panel.js 的 refresh() 真实消费。
// title 承载完整处置建议(GB/T 25000.51 可操作性:告警不只提示,直接给出下一步动作)。
export function alarmAdviceRowAttrs(ev) {
  const a = alarmAdviceOf(ev);
  return Object.freeze({
    group: a.group,
    groupLabel: a.groupLabel,
    advice: a.advice,
    title: `${a.groupLabel} · 处置建议:${a.advice}`,
    dataPriority: a.group,
  });
}

// 一组事件的覆盖统计(台账/探针取证用):matched 命中登记词表的条数,
// fallback 走兜底的条数,byGroup 三档分布。
export function alarmAdviceStats(events) {
  const list = Array.isArray(events) ? events : [];
  const byGroup = { P1: 0, P2: 0, P3: 0 };
  let matched = 0;
  for (const ev of list) {
    const a = alarmAdviceOf(ev);
    if (a.matched) matched += 1;
    byGroup[a.group] += 1;
  }
  return Object.freeze({
    total: list.length,
    matched,
    fallback: list.length - matched,
    byGroup: Object.freeze(byGroup),
  });
}

// 规格快照:调试钩子 / 异源探针读取,避免探针自造字面量。
export function alarmAdviceSpec() {
  return Object.freeze({
    sourceKeys: Object.freeze(Object.keys(ALARM_ADVICE)),
    sourceCount: Object.keys(ALARM_ADVICE).length,
    groupKeys: Object.freeze(Object.keys(ALARM_PRIORITY_GROUPS)),
    groupCount: Object.keys(ALARM_PRIORITY_GROUPS).length,
    fallbackKeys: Object.freeze(Object.keys(ALARM_ADVICE_FALLBACK)),
    minAdviceChars: 12,
  });
}
