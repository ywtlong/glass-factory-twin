// 告警等级色「单一事实源」(U-14 / 驾驶舱交互范式重构 P1 ⑤b,2026-11-09)
// 定位:报警等级 alarm / warn、事件生命周期 active / acked / resolved、以及「无报警」态
//       所对应的色值只在本文件映射一次;数值本身仍由 config/ui-theme.js 统一定义,
//       alarm-panel.js 与 device-panel.js 两处渲染消费点全部由此派生,
//       杜绝「同一告警等级两处各写一遍 var(--scada-*)」的静默漂移。
//
// 出处(权威依据,摘句):
//   · BACKLOG.md :231 拆轮登记「⑤b 报警等级色同源(ui-theme.js / alarm-panel.js /
//     device-panel.js)」;docs/authenticity-params.md §16.5「报警面板 level 二级色
//     与 device-panel.js 报警区 —— 是『告警等级色』,P1 ⑤b 子项处理」。
//   · src/data/alarm.js:188 —— level 归一为 alarm / warn 两档(其余一律回退 warn);
//     同文件 ack/ackAll/resolve 定义生命周期 active / acked / resolved。
//   · docs/cockpit-interaction-redesign.md §3.3 末行:告警等级色属「不同语义层」,
//     登记为 ⑤b 后续子项,本轮未动。
//
// 口径边界(防止「不同物理量硬对照」,本项目已多次踩坑):
//   · 本表是「告警等级色」语义层,与 P1 ⑤a 的 ISA-101 设备四态状态色
//     (status-palette.js)是不同语义层,**不得**把二者色值拿来硬对照或强行统一;
//     若未来要统一色相,须单独立项做跨语义层口径变更。
//   · 本轮**不改任何色值、不改 CSS 变量名**:映射收敛为零视觉变化的结构改造,
//     KPI / 产线 / 订单 / 追踪面板及安灯塔色板均不触及。
//   · ui-theme.js 的这些令牌同时被其他语义层引用,故只作数值来源、不改其含义。
//
// 设计:零 THREE / 零 DOM / 零副作用,node 可直接 import 断言
//       (M5 可证伪判据见 scripts/test-alarm-palette.mjs 与 docs/authenticity-params.md §17)。
import { UI_THEME } from './ui-theme.js';

// ---------- 词表(唯一定义处;与 src/data/alarm.js 同源语义) ----------

// 告警等级:仅两档,与 alarm.js:188 的归一规则一致
export const ALARM_LEVEL_KEYS = Object.freeze(['alarm', 'warn']);

// 事件生命周期:与 alarm.js 的 active → ack → resolved 状态机一致
export const ALARM_STATE_KEYS = Object.freeze(['active', 'acked', 'resolved']);

// ---------- 等级 → 主题令牌键(唯一映射处;色值本身不在此写死) ----------
// dot = 级别灯/圆点;text = 报警文字。alarm 级文字用更亮的 soft 令牌以提升可读性,
// warn 级点/字同色 —— 与改造前两处渲染层的既有视觉逐位一致。
export const ALARM_LEVEL_TOKENS = Object.freeze({
  alarm: Object.freeze({ dot: 'red', text: 'redSoft' }),
  warn: Object.freeze({ dot: 'yellow', text: 'yellow' }),
});

// 生命周期覆盖令牌:null = 沿用等级本色;仅 resolved 转灰(进历史)。
// ⚠️ acked 与 active 同为 null —— 改造前 alarm-panel.js 的 dotColor / txtColor
// 分支只判 resolved,acked 仍按 level 取红/黄(见本文件「文档漂移」留痕),
// 本轮为保持**行为逐位一致**不擅自转黄;头注释的「acked 黄灯」描述已订正。
export const ALARM_STATE_TOKENS = Object.freeze({
  active: null,
  acked: null,
  resolved: 'textFaint',
});

// 「无报警 / 运行正常」徽标令牌
export const ALARM_NORMAL_TOKEN = 'greenBright';

// ---------- 纯函数 ----------

// 令牌键 → CSS 变量名,与 src/ui/theme.js 的 toVarName 同式(camelCase → kebab-case)。
// 守卫以独立字面量复算变量名,确保本文件生成的 var() 与主题注入层严格匹配。
function varOf(tokenKey) {
  const name = String(tokenKey).replace(/([A-Z])/g, '-$1').toLowerCase();
  return `var(--scada-${name})`;
}

// 等级归一:非法/空一律回退 warn(与 alarm.js:188 同口径)
export function normalizeAlarmLevel(level) {
  return level === 'alarm' || level === 'warn' ? level : 'warn';
}

// 生命周期归一:非法/空一律回退 active
export function normalizeAlarmState(state) {
  return state === 'acked' || state === 'resolved' ? state : 'active';
}

// 等级本色(CSS 变量形式)。role: 'dot'(级别灯) | 'text'(文字),默认 dot
export function alarmLevelVar(level, role = 'dot') {
  const pair = ALARM_LEVEL_TOKENS[normalizeAlarmLevel(level)];
  return varOf(role === 'text' ? pair.text : pair.dot);
}

// 等级本色(真实 hex,供 canvas / 真机探针核对;取自 ui-theme.js,不另写死)
export function alarmLevelHex(level, role = 'dot') {
  const pair = ALARM_LEVEL_TOKENS[normalizeAlarmLevel(level)];
  return UI_THEME[role === 'text' ? pair.text : pair.dot];
}

// 生命周期 + 等级合成色:resolved 灰优先于等级本色;active / acked 均用等级本色
export function alarmStateVar(state, level, role = 'dot') {
  const override = ALARM_STATE_TOKENS[normalizeAlarmState(state)];
  return override ? varOf(override) : alarmLevelVar(level, role);
}

export function alarmStateHex(state, level, role = 'dot') {
  const override = ALARM_STATE_TOKENS[normalizeAlarmState(state)];
  return override ? UI_THEME[override] : alarmLevelHex(level, role);
}

// 无报警态徽标(运行正常)
export function alarmNormalVar() {
  return varOf(ALARM_NORMAL_TOKEN);
}

export function alarmNormalHex() {
  return UI_THEME[ALARM_NORMAL_TOKEN];
}

// 供 M5 守卫核对的映射指纹:两档等级 × 两种角色的 CSS 变量名(升序去重)。
// 该集合基数应为 3(红 / 更亮的报警文字 / 警示黄),不含正常态绿与恢复灰。
export function alarmPaletteSignature() {
  const set = new Set();
  for (const level of ALARM_LEVEL_KEYS) {
    set.add(alarmLevelVar(level, 'dot'));
    set.add(alarmLevelVar(level, 'text'));
  }
  return [...set].sort();
}
