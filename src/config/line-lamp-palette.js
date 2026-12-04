// 产线灯三态「单一事实源」(U-14 / 驾驶舱交互范式重构 P1 ⑤c 首子项,2026-11-09)
// 定位:产线状态灯词表 run / idle / wait、中文标签、CSS 类名、主题令牌键与分档规则
//       只在本文件定义一次;src/data/line-status.js(派生层)与 src/ui/line-panel.js
//       (CSS 规则 / 初始 DOM / refresh 渲染层)全部由此派生,杜绝「同一三态词表
//       四处各写一遍」的静默漂移。
//
// 出处(权威依据,摘句):
//   · BACKLOG.md「驾驶舱 P1 ⑤ 拆轮子项」登记:「⑤c 产线灯 run/idle/wait 与安灯塔
//     词表归一」;docs/authenticity-params.md §16.5「产线灯 run/idle/wait 三态词表、
//     安灯塔六色、订单/追踪面板状态灯 —— 各自独立词表,P1 ⑤c 子项处理」。
//   · docs/cockpit-interaction-redesign.md §3.3 末行:产线灯/安灯塔词表属「不同语义层」,
//     登记为 P1 ⑤c 后续子项;§5 交付物清单第 5 行 ⑤c 状态。
//   · 改造前事实(见 scripts/_attic/_bak-pdca-20261109-0433/ 备份):
//     line-status.js 派生表达式、line-panel.js CSS 三行规则 / 初始 DOM / title 映射,
//     构成四处硬编码;本轮保持其视觉与行为**逐位一致**。
//
// 口径边界(防止「不同物理量硬对照」,本项目已多次踩坑):
//   · 本表是「产线灯三态」语义层,与 ⑤a 的 ISA-101 设备四态状态色
//     (status-palette.js)、⑤b 的告警等级色(alarm-palette.js)、KPI 卡指标识别色、
//     安灯塔六色、订单/追踪面板状态灯**各属不同语义层**,不得把色值拿来硬对照
//     或强行统一;若未来要跨层统一色相,须单独立项做口径变更。
//   · 本轮**不改任何色值、不改 CSS 变量名、不改三态分档规则**:只把散落映射
//     收敛为单一事实源,零视觉变化、零仿真行为变化、mesh 增量 0。
//   · 安灯塔六色(src/fx/andon-system.js 的 COLORS)本轮**未动**;订单灯五态
//     (原 src/ui/order-panel.js 的 LAMP_COLOR)~~本轮未动、仍为 ⑤c 后续子项~~
//     **已于 2026-11-12 由独立事实源 config/order-lamp-palette.js 收敛**:
//     仍属不同语义层,未与产线灯词表合并、未硬对照色值(安灯塔六色仍未归一,
//     ⑤c 全量完成仍不成立)。2026-11-12 遗留复核订正描述,不夹带任何行为变更。
//   · ui-theme.js 的 green / yellow / textFaint 令牌同时被其他语义层引用,
//     本文件只作映射与数值来源,不改其含义与数值。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言
//       (M5 可证伪判据见 scripts/test-line-lamp-palette.mjs 与
//        docs/authenticity-params.md §18)。
import { UI_THEME } from './ui-theme.js';

// ---------- 三态词表(唯一定义处;与改造前 line-panel.js CSS 类名同源) ----------
export const LINE_LAMP_KEYS = Object.freeze(['run', 'idle', 'wait']);

// 中文标签(与改造前 line-panel.js:75 的 title 映射逐位一致)
export const LINE_LAMP_LABELS = Object.freeze({
  run: '运行中',
  idle: '轻载',
  wait: '待料',
});

// 三态 → 主题令牌键(唯一映射处;色值本身不在此写死)
// run 绿 / idle 黄 / wait 弱灰 —— 与改造前 CSS 三行规则逐位一致。
export const LINE_LAMP_TOKENS = Object.freeze({
  run: 'green',
  idle: 'yellow',
  wait: 'textFaint',
});

// 初始灯态(改造前初始 DOM 为 wait / 待料)
export const LINE_LAMP_INITIAL = 'wait';

// 三态额外装饰(与改造前 CSS 逐位一致):${V} 由 lineLampVar() 运行时替换,
// 故本文件源码中不出现 var(--scada-*) 字面量。
export const LINE_LAMP_DECOR = Object.freeze({
  run: 'box-shadow:0 0 6px ${V};animation:scadaPulse 1.6s ease-in-out infinite;',
  idle: 'box-shadow:0 0 5px ${V};',
  wait: '',
});

// ---------- 纯函数 ----------

// 令牌键 → CSS 变量名,与 src/ui/theme.js 的 toVarName 同式(camelCase → kebab-case)。
// 守卫以独立字面量复算变量名,确保生成的 var() 与主题注入层严格匹配。
function varOf(tokenKey) {
  const name = String(tokenKey).replace(/([A-Z])/g, '-$1').toLowerCase();
  return `var(--scada-${name})`;
}

// 三态归一:非法/空一律回退 wait(与初始灯态一致,避免未知类名落到 DOM)
export function normalizeLineLamp(lamp) {
  return lamp === 'run' || lamp === 'idle' || lamp === 'wait' ? lamp : LINE_LAMP_INITIAL;
}

// 分档规则(与改造前 line-status.js:66 三元表达式逐位一致):
//   无在制 → 待料;负载达到运行阈值 → 运行;其余 → 轻载。
export function lineLampOf(inLine, load, runLoad) {
  return inLine === 0 ? 'wait' : load >= runLoad ? 'run' : 'idle';
}

// 三态 → CSS 变量名 / 真实 hex(取自 ui-theme.js,不另写死)
export function lineLampVar(lamp) {
  return varOf(LINE_LAMP_TOKENS[normalizeLineLamp(lamp)]);
}

export function lineLampHex(lamp) {
  return UI_THEME[LINE_LAMP_TOKENS[normalizeLineLamp(lamp)]];
}

// 三态 → 中文标签
export function lineLampLabel(lamp) {
  return LINE_LAMP_LABELS[normalizeLineLamp(lamp)];
}

// 三态 → CSS 类名(refresh 消费,取代 'lp-lamp ' + ln.lamp 的字符串拼接)
export function lineLampClass(lamp) {
  return `lp-lamp ${normalizeLineLamp(lamp)}`;
}

// 初始灯 DOM(零 DOM 纯函数,由 createLinePanel() 真实消费;供 node 回归直接执行)
export function lineLampInitialHtml() {
  const cls = lineLampClass(LINE_LAMP_INITIAL);
  const label = lineLampLabel(LINE_LAMP_INITIAL);
  return `<span class="${cls}" title="${label}"></span>`;
}

// 三态 CSS 规则(零 DOM 纯函数,由 line-panel.js 的 cs.textContent 真实消费)。
// 遍历唯一词表生成,保证三行规则与词表同源,不再各自硬编码色值。
export function lineLampCssRules() {
  return LINE_LAMP_KEYS.map((k) => {
    const v = lineLampVar(k);
    const decor = LINE_LAMP_DECOR[k].replaceAll('${V}', v);
    return `#linepanel .lp-lamp.${k}{background:${v};${decor}}`;
  }).join('');
}

// 供 M5 守卫核对的映射指纹:三态 CSS 变量名去重升序(应恰为 3 个)。
export function lineLampSignature() {
  return [...new Set(LINE_LAMP_KEYS.map(lineLampVar))].sort();
}

// 状态灯 DOM 属性(零 DOM 纯函数,由 src/ui/line-panel.js 的 refresh() 真实消费)。
// 2026-11-09 07:17 P2-3 收口:把「类名 + 中文标签」这对渲染属性一次派生,
// 使 refresh() 的渲染分支可在 node 回归里被行为级执行,不再只能对渲染源码做
// includes 存在性静态检查;输出与改造前逐位一致(零视觉变化、零仿真行为变化)。
export function lineLampRowAttrs(lamp) {
  return {
    className: lineLampClass(lamp),
    title: lineLampLabel(lamp),
  };
}
