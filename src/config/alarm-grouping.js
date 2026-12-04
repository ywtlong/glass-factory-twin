// 告警「按优先级分组重排 + 同组折叠」单一事实源
// (U-14 / 驾驶舱交互范式重构 P2 ⑧ 第三子项,2026-11-15 20:49 轮)
//
// 定位:把「高优先级告警置顶、同一优先级刷屏时折叠为一条可展开摘要」这一
//       信息架构语义只在本文件定义一次。改造前 src/ui/alarm-panel.js 的
//       refresh() 按 debounceAlarmRows() 的输出顺序(= 事件时间倒序)逐行渲染,
//       22:20 首子项已算出每行 P1/P2/P3 分组,但**排序与折叠没有任何消费点**:
//       一条较早产生的 P1「立即处置」会被后续 P3「关注观察」挤到列表下方。
//
// 出处(权威依据,摘句):
//   · docs/cockpit-interaction-redesign.md §1 C1「信息不是越多越好,而是重构」、
//     §1 C6「报警泛滥」→「报警面板需按优先级分组、去抖、给处置建议」;
//     §4 P2 ⑧「告警优先级分组 + 处置建议 + 去抖」;§2.3 根因归类违反 ISA-101。
//   · ISA-101 / High Performance HMI 告警管理惯例:高优先级置顶、同组聚合、
//     折叠摘要须可展开且不得丢失信息;GB/T 25000.51 信息可操作性。
//   · 折叠阈值取**项目内既有量级**:AlarmCenter.snapshot() 的
//     cfg.listMax || 6(面板最近 6 条),同组最多占一半 = floor(6/2) = 3 行,
//     其余折叠,给其它优先级留出可见位。不引入厂商未公开数值。
//   · 设计文档 §5 5t 行与 5u 行「验收边界」均明载「按分组重排列表 / 折叠」
//     属后续子项;18:13 完成记录 ⑨ 登记在池。
//
// 口径边界(防止「不同语义层硬对照」,本项目已多次踩坑):
//   · 本层是「列表信息架构」语义层,与 alarm-palette.js(告警等级色)、
//     alarm-advice.js(处置语义)、alarm-debounce.js(抖振聚合)各自独立,
//     **不 import 任何其它语义层或色板**;分组键 P1/P2/P3 由调用方
//     (alarm-panel.js 从 alarmAdviceRowAttrs() 取得)注入,本层只做归一与排序。
//     排序权重 ALARM_GROUP_RANK 与 ALARM_PRIORITY_GROUPS 同形但独立声明、
//     不别名化(守卫 ④ 段以「改一方而另一方不变」的变异验证)。
//   · **不改告警产生 / 确认 / 恢复状态机**(src/data/alarm.js 逐字节不动),
//     不改徽标活跃计数、报警声音(T-097)、ANDON、3D 报警环口径;折叠只减少
//     列表显示行数,状态机事件数不变,摘要行 title 明载「状态机仍保留 N 条事件」。
//   · 折叠摘要可点击展开(面板闭包维护展开态),确认动作覆盖整组 ids 不丢事件。
//   · ⑧ 产生侧 on/off-delay 计时器、⑨ L2→L3 下钻、⑩ 角色视图、
//     按实时告警动态改写建议、常驻中文分组列仍属后续子项,不冒充完成。
//   · ⑨ 契约边界销账(2026-11-16 06:12 轮):20:49 M2 红队 P2-9 登记
//     「opts.collapseAfter 自定义阈值真实生效,但 alarmGroupSummaryAttrs() 的
//     title 阈值文案仍固定取规格常量 3」为已登记未修复边界。本轮把「本次
//     实际生效阈值」收敛到 alarmCollapseThresholdOf() 唯一纯函数,摘要项携带
//     该值、title 由该值派生、摘要属性同源暴露,杜绝阈值与文案漂移。
//     产品路径 alarm-panel.js 不传 opts.collapseAfter → 阈值恒为 3,
//     默认 title 与改前 oracle 逐字节一致(零视觉 / 零仿真行为变化)。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言
//       (M5 可证伪判据见 scripts/test-alarm-grouping.mjs 与
//        docs/authenticity-params.md §28)。

// ---------- 信息架构规格(唯一定义处,冻结) ----------
// order        = 优先级显示次序(处置紧迫度降序);
// maxRows      = 面板可见行数(取自 AlarmCenter.snapshot() 的 cfg.listMax || 6);
// collapseAfter= 同组保留行数 = floor(maxRows/2),其余折叠成一条可展开摘要;
// enabled      = 关闭态换据开关(保 5t / 5u 两轮历史结论,见守卫 ② 段)。
export const ALARM_GROUPING_SPEC = Object.freeze({
  order: Object.freeze(['P1', 'P2', 'P3']),
  maxRows: 6,
  collapseAfter: 3,
  enabled: true,
  summaryPrefix: '其余',
});

// 排序权重(独立声明,不 import 处置语义层):P1 最急、P3 最缓。
export const ALARM_GROUP_RANK = Object.freeze({ P1: 1, P2: 2, P3: 3 });

// ---------- 纯函数 ----------

// 分组键归一:仅 P1/P2/P3 三档,未知 / 非法值一律回退 P3(信息类只观察),
// 避免 undefined 与非法字符串互相碰撞造成排序错乱。
export function normalizeGroupKey(group) {
  return group === 'P1' || group === 'P2' || group === 'P3' ? group : 'P3';
}

// 分组 → 排序权重(1 最急)。
export function alarmGroupRankOf(group) {
  return ALARM_GROUP_RANK[normalizeGroupKey(group)];
}

// ⑨ 契约边界销账(2026-11-16 06:12 轮):本次实际生效的折叠阈值,唯一解析处。
// 仅接受有限数(负数亦按调用方显式意图透传,与改造前判据逐位等价);非法值
// (undefined / NaN / Infinity / 字符串 / 对象)一律回退冻结规格常量 3。
// groupAlarmRows() 与 alarmGroupSummaryAttrs() 共用,使「折叠行为」与「title
// 阈值文案」不再可能漂移(20:49 M2 红队 P2-9 登记的已登记未修复边界)。
export function alarmCollapseThresholdOf(opts) {
  const v = opts && opts.collapseAfter;
  return Number.isFinite(v) ? v : ALARM_GROUPING_SPEC.collapseAfter;
}

// 展开态追加(纯函数,返回新 Set,不污染入参):供面板点击摘要行真实消费。
export function expandAlarmGroup(expanded, group) {
  const next = new Set(expanded instanceof Set ? expanded : []);
  next.add(normalizeGroupKey(group));
  return next;
}

// 核心:把「去抖后的显示行」重排为按优先级分组的显示序列。
// 入参 groups 每项须含 event / ids / repeat(去抖组结构)与调用方注入的 group;
// 输出每项冻结:
//   · kind='row'     → row 为原组对象(面板既有渲染代码逐字复用);
//   · kind='summary' → 折叠摘要,含 hiddenRows / ackIds / label / title。
// opts.enabled=false → 不排序、不折叠(换据不削弱);
// opts.expanded      → Set,含已点击展开的分组键。
export function groupAlarmRows(groups, opts = {}) {
  const src = Array.isArray(groups) ? groups : [];
  const enabled = opts.enabled === false ? false : ALARM_GROUPING_SPEC.enabled;
  // ⑨ 契约边界:阈值改由唯一解析函数产出(与改造前判据逐位等价),并随摘要项下发。
  const collapseAfter = alarmCollapseThresholdOf(opts);
  const expanded = opts.expanded instanceof Set ? opts.expanded : new Set();
  const tagged = src.map((g, i) => ({
    g, i,
    group: normalizeGroupKey(g && g.group),
    rank: alarmGroupRankOf(g && g.group),
  }));
  if (!enabled) {
    return Object.freeze(tagged.map((x) => Object.freeze({
      kind: 'row', row: x.g, group: x.group, rank: x.rank,
    })));
  }
  // 稳定排序:rank 升序(P1→P2→P3),同 rank 保持输入序(= 去抖后的时间倒序)。
  const ordered = tagged.slice().sort((a, b) => a.rank - b.rank || a.i - b.i);
  const out = [];
  let current = null;
  let seen = 0;
  let hidden = [];
  const flush = () => {
    if (!hidden.length) return;
    const g = current;
    const rank = alarmGroupRankOf(g);
    const ids = Object.freeze(hidden.reduce((acc, x) => acc.concat(
      Array.isArray(x.g && x.g.ids) ? x.g.ids.slice() : [],
    ), []));
    out.push(Object.freeze({
      kind: 'summary', row: null, group: g, rank,
      hiddenCount: hidden.length,
      hiddenRows: Object.freeze(hidden.map((x) => x.g)),
      ackIds: ids,
      repeatSum: hidden.reduce((s, x) => s + (Number(x.g && x.g.repeat) || 1), 0),
      // ⑨ 本轮唯一新增字段:把本次实际生效的折叠阈值随摘要项下发给 title 派生,
      // 使「折叠行为」与「阈值文案」在同一对象上闭环,杜绝 P2-9 的口径漂移。
      collapseAfter,
    }));
    hidden = [];
  };
  for (const x of ordered) {
    if (x.group !== current) { flush(); current = x.group; seen = 0; }
    const collapsible = !expanded.has(x.group);
    if (collapsible && seen >= collapseAfter) {
      hidden.push(x);
    } else {
      out.push(Object.freeze({ kind: 'row', row: x.g, group: x.group, rank: x.rank }));
      seen += 1;
    }
  }
  flush();
  return Object.freeze(out);
}

// 折叠摘要零 DOM 行属性:中文标签 / title / data 属性全由本层派生。
// title 明载状态机口径,不伪装告警总量下降。
export function alarmGroupSummaryAttrs(item) {
  const n = Number(item && item.hiddenCount) || 0;
  const group = normalizeGroupKey(item && item.group);
  const rank = alarmGroupRankOf(group);
  const label = `${ALARM_GROUPING_SPEC.summaryPrefix} ${n} 条`;
  // ⑨ 契约边界销账:阈值文案改由「本次实际生效阈值」派生。摘要项由
  // groupAlarmRows() 下发 collapseAfter;旧调用点(手工构造 { hiddenCount, group })
  // 无该字段时经同一解析函数回退冻结规格常量 3,默认路径 title 逐字节不变。
  const collapseAfter = alarmCollapseThresholdOf(item);
  return Object.freeze({
    label,
    group,
    rank,
    dataGroup: group,
    dataCollapsed: String(n),
    title: `${group} 分组折叠 ${n} 条(同组超过 ${collapseAfter} 行);状态机仍保留这些事件,点击展开`,
    hiddenCount: n,
    collapseAfter,
  });
}

// 一组显示行的分组统计(面板 root 属性 / 异源探针取证用,防悬空登记值):
// total = 入参行数,displayed = 输出行数(含摘要行),collapsed = 被折叠行数,
// byGroup = 三档分组的行数分布(按入参 group 计)。
export function alarmGroupingStats(groups, opts = {}) {
  const rows = groupAlarmRows(groups, opts);
  const byGroup = { P1: 0, P2: 0, P3: 0 };
  for (const g of Array.isArray(groups) ? groups : []) {
    byGroup[normalizeGroupKey(g && g.group)] += 1;
  }
  let collapsed = 0;
  for (const r of rows) if (r.kind === 'summary') collapsed += r.hiddenCount;
  return Object.freeze({
    total: Array.isArray(groups) ? groups.length : 0,
    displayed: rows.length,
    collapsed,
    groupCount: Object.values(byGroup).filter((n) => n > 0).length,
    byGroup: Object.freeze(byGroup),
    maxRows: ALARM_GROUPING_SPEC.maxRows,
    enabled: ALARM_GROUPING_SPEC.enabled,
  });
}

// 规格快照:守卫 / 探针读取,避免测试侧自造字面量。
export function alarmGroupingSpec() {
  return Object.freeze({
    order: Object.freeze(ALARM_GROUPING_SPEC.order.slice()),
    maxRows: ALARM_GROUPING_SPEC.maxRows,
    collapseAfter: ALARM_GROUPING_SPEC.collapseAfter,
    derivedCollapseAfter: Math.floor(ALARM_GROUPING_SPEC.maxRows / 2),
    enabled: ALARM_GROUPING_SPEC.enabled,
    summaryPrefix: ALARM_GROUPING_SPEC.summaryPrefix,
    rankKeys: Object.freeze(Object.keys(ALARM_GROUP_RANK)),
  });
}
