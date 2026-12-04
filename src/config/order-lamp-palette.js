// 订单·追踪面板状态灯五态「单一事实源」
// (U-14 / 驾驶舱交互范式重构 P1 ⑤c 后续子项,2026-11-12)
// 定位:交期状态灯五态 done / over / tight / prod / plan 的键集合、中文标签、
//       主题令牌键、色值口径、闪烁规则、倒计时着色与汇总分档条件,只在本文件
//       定义一次;src/data/order-board.js(派生层)、src/ui/order-panel.js
//       (渲染层)与 src/main.js(遥测层 order.urgentCount)全部由此派生,
//       杜绝「同一五态词表散落多处各自硬编码」的静默漂移。
//
// 出处(权威依据,摘句):
//   · BACKLOG.md 09:56 完成记录 ⑨ 明载的「下一轮唯一任务」;M2 独立证伪复核
//     报告 4.5 节给出的 M5 可证伪判据与 ≤10 模块文件边界建议。
//   · docs/authenticity-params.md §16.5「产线灯三态词表、安灯塔六色、
//     订单/追踪面板状态灯 —— 各自独立词表,P1 ⑤c 子项处理」;§18 产线灯
//     三态单一事实源同构范式;§20 本轮五态参数对照表。
//   · 2026-11-12 12:07 M2 独立证伪复核报告 P2-1:main.js 遥测
//     order.urgentCount 是既定边界外的第三处消费点,本轮接线收口
//     (BACKLOG 12:07 完成记录 ⑨ 明载的「下一轮唯一任务」)。
//   · 改造前事实(逐位一致性取证,见 scripts/_attic/_bak-pdca-20261112-1114/):
//     src/ui/order-panel.js 的 LAMP_COLOR 五态色值表与两条三元式、
//     src/data/order-board.js 的五态判定链与 lampText、三处汇总过滤条件。
//
// 口径边界(防止「不同物理量硬对照」,本项目已多次踩坑):
//   · 本表是「订单交期状态灯」语义层,与 ISA-101 设备四态状态色
//     (status-palette.js)、告警等级色(alarm-palette.js)、产线灯三态
//     (line-lamp-palette.js)、KPI 指标识别色、安灯塔六色(andon-system.js)
//     各属不同语义层,不得把色值拿来硬对照或强行统一;若未来要跨层统一色相,
//     须单独立项做口径变更。
//   · 本轮**不改任何色值、不改 CSS 变量名、不改五态分档规则、不改 DOM 结构**:
//     只把散落映射收敛为单一事实源,零视觉变化、零仿真行为变化、mesh 增量 0。
//   · plan 态特意保留 CSS 变量形式(2026-11-09 可读性改造:栏内
//     RAIL_READABILITY 覆盖弱文字令牌至约 9.9:1 对比度),其余四态沿用改前
//     hex 字面量。该差异是真实的可读性口径,事实源显式声明,不得抹平。
//   · ui-theme.js 的五个令牌同时被其他语义层引用,本文件只作映射与数值来源,
//     不改其含义与数值。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言
//       (M5 可证伪判据见 scripts/test-order-lamp-palette.mjs 与
//        docs/authenticity-params.md §20)。
import { UI_THEME } from './ui-theme.js';

// ---------- 五态词表(唯一定义处;顺序 = 改造前判定优先级 完工>超期>紧张>生产中>计划) ----------
export const ORDER_LAMP_KEYS = Object.freeze(['done', 'over', 'tight', 'prod', 'plan']);

// 中文标签(与改造前 order-board.js 判定链内的 lampText 逐位一致)
export const ORDER_LAMP_LABELS = Object.freeze({
  done: '已完工',
  over: '超期',
  tight: '紧张',
  prod: '生产中',
  plan: '计划',
});

// 五态 → 主题令牌键(唯一映射处;色值本身不在此写死)
export const ORDER_LAMP_TOKENS = Object.freeze({
  done: 'greenBright',
  over: 'red',
  tight: 'yellow',
  prod: 'cyan',
  plan: 'textFaint',
});

// 走 CSS 变量而非 hex 的态(可读性覆盖层语义,见上文口径边界)
export const ORDER_LAMP_VAR_STATES = Object.freeze(['plan']);

// 非法态回退(与改造前 LAMP_COLOR[r.lamp] || 弱文字令牌 逐位一致)
export const ORDER_LAMP_FALLBACK = 'plan';

// 汇总分档条件(与改造前 snapshot 三处过滤逐位一致)
export const ORDER_LAMP_IN_PROD = Object.freeze(['prod', 'tight', 'over']);
export const ORDER_LAMP_PLANNED = 'plan';
export const ORDER_LAMP_DONE = 'done';

// 超期态(同一状态同时承担闪烁动画与 overdue 派生标记,与改造前逐位一致)
export const ORDER_LAMP_OVERDUE_STATE = 'over';
export const ORDER_LAMP_ETA_TINT = Object.freeze(['over', 'tight']);
// 遥测「紧张/超期订单数」紧急态集合(改造前 src/main.js 的 tight/over 双条件)。
// 口径边界:本集合与 ORDER_LAMP_ETA_TINT 当前取值相同但语义不同 ——
//   ETA_TINT 是「倒计时文字着色」展示规则,URGENT 是「order.urgentCount」统计口径;
//   按「不同语义层 / 不同物理量不得硬对照」纪律各自独立声明,防止未来一方
//   规则调整时另一方被静默带偏(同构于 A4「占比问分母」的教训)。
export const ORDER_LAMP_URGENT = Object.freeze(['tight', 'over']);
export const ORDER_LAMP_BLINK_CSS = 'obBlink .8s steps(2,start) infinite';
export const ORDER_LAMP_NO_BLINK = 'none';

// ---------- 纯函数 ----------

// 令牌键 → CSS 变量名,与 src/ui/theme.js 的 toVarName 同式(camelCase → kebab-case)。
// 守卫以独立字面量复算变量名,确保生成的 var() 与主题注入层严格匹配。
function varOf(tokenKey) {
  const name = String(tokenKey).replace(/([A-Z])/g, '-$1').toLowerCase();
  return `var(--scada-${name})`;
}

// 五态归一:非法/空一律回退 plan(与改造前色值表缺省分支逐位一致)
export function normalizeOrderLamp(lamp) {
  return ORDER_LAMP_KEYS.includes(lamp) ? lamp : ORDER_LAMP_FALLBACK;
}

// 五态 → 令牌键 / CSS 变量名 / 真实 hex(取自 ui-theme.js,不另写死)
export function orderLampToken(lamp) {
  return ORDER_LAMP_TOKENS[normalizeOrderLamp(lamp)];
}

export function orderLampVar(lamp) {
  return varOf(orderLampToken(lamp));
}

export function orderLampHex(lamp) {
  return UI_THEME[orderLampToken(lamp)];
}

// 五态 → 中文标签
export function orderLampLabel(lamp) {
  return ORDER_LAMP_LABELS[normalizeOrderLamp(lamp)];
}

// 五态 → 渲染色值:var 态返回 CSS 变量,其余四态返回改前 hex;
// 输出与改造前 LAMP_COLOR 五值逐位相等(零视觉变化)。
export function orderLampColor(lamp) {
  const k = normalizeOrderLamp(lamp);
  return ORDER_LAMP_VAR_STATES.includes(k)
    ? varOf(ORDER_LAMP_TOKENS[k])
    : UI_THEME[ORDER_LAMP_TOKENS[k]];
}

// 超期态闪烁动画(改造前 r.lamp === 'over' 三元式)
export function orderLampAnimation(lamp) {
  return normalizeOrderLamp(lamp) === ORDER_LAMP_OVERDUE_STATE
    ? ORDER_LAMP_BLINK_CSS
    : ORDER_LAMP_NO_BLINK;
}

// 倒计时文字色(改造前 over / tight 取灯色,其余取主题正文色)
export function orderLampEtaColor(lamp, lampColor) {
  return ORDER_LAMP_ETA_TINT.includes(normalizeOrderLamp(lamp))
    ? lampColor
    : varOf('text');
}

// 遥测紧急态判定(零 DOM 纯函数,由 src/main.js 的 order.urgentCount 真实消费)。
// 输出与改造前 `r.lamp === 'tight' || r.lamp === 'over'` 逐位一致;
// 直接 includes 原值而不归一,使非法态同样返回 false(不做行为放大)。
export function isUrgentOrderLamp(lamp) {
  return ORDER_LAMP_URGENT.includes(lamp);
}

// 订单行状态灯渲染属性(零 DOM 纯函数,由 src/ui/order-panel.js 的 refresh()
// 真实消费;供 node 回归直接行为级执行,不再只能对渲染源码做 includes 静态检查)。
// 输出与改造前逐位一致(零视觉变化、零仿真行为变化)。
export function orderLampRowAttrs(lamp) {
  const color = orderLampColor(lamp);
  return {
    color,
    animation: orderLampAnimation(lamp),
    label: orderLampLabel(lamp),
    etaColor: orderLampEtaColor(lamp, color),
  };
}

// 五态分档规则(与改造前 order-board.js 的 if/else 链逐位一致):
//   完工 > 超期 > 紧张(剩余 ≤ 剩余件数 × 瓶颈节拍)> 生产中 > 计划。
export function orderLampOf({ done, count, eta, now, status, inWip, takt }) {
  const remain = Math.max(0, eta - now);
  if (done >= count) return 'done';
  if (eta < now) return 'over';
  if (remain <= (count - done) * takt) return 'tight';
  if (status === '生产中' || inWip > 0 || done > 0) return 'prod';
  return 'plan';
}

// 供 M5 守卫核对的映射指纹:五态 CSS 变量名去重升序(应恰为 5 个)。
export function orderLampSignature() {
  return [...new Set(ORDER_LAMP_KEYS.map(orderLampVar))].sort();
}
