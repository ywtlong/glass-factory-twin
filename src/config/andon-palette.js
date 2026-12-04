// 安灯塔(ANDON)色板单一事实源 —— P1 ⑤c 后续子项,2026-11-13
// ----------------------------------------------------------------------------
// 口径边界(先声明,防「不同物理量硬对照」):本层是「三维场景构件色板」语义层
//   (0xRRGGBB 整数,供 THREE 材质色 / instanceColor / CanvasTexture 画布底使用),
//   与 §16 ISA-101 设备四态状态色(status-palette.js)、§17 告警等级色
//   (alarm-palette.js)、§18 产线灯三态(line-lamp-palette.js)、§20 订单灯五态
//   (order-lamp-palette.js)、trace-panel.js 工序状态色各属**不同语义层**,
//   不得把色值拿来硬对照或强行统一(docs/authenticity-params.md §16.5 明载)。
// 本文件零 THREE / 零 DOM:纯数据与纯函数,可 node 直测;渲染层 src/fx/andon-system.js
//   由本文件派生全部色值,不在函数体内保留色值字面量。
// 迁移范围:ⓐ 原 andon-system.js 模块级 COLORS 18 键;ⓑ 该函数体内 4 处散落
//   色值字面量(防静电地板 / 19" 机柜 / LCD 屏 / 标识牌画布底)。
// **不新增颜色、不改任何色值、不改几何**:全部取值逐位取自改造前源码,取证备份
//   scripts/_attic/_bak-pdca-20261113-0137/andon-system.js。
// rack / lcdScreen 与 frame / ledScreen 当前取值相同但语义不同(机柜外壳 vs 屏外框、
//   LCD 屏底 vs LED 屏底),按「同值不同语义须独立声明、不别名化」纪律各自登记,
//   防止一方规则调整时另一方被静默带偏(2026-11-12 14:24 M2 纪律沉淀 ①)。
// blue / white 两键为历史遗留未消费键:本轮**逐位保留不删除**,避免改动公开面;
//   其消费状态由守卫 ② 段登记,不做行为变更。
// ----------------------------------------------------------------------------

// ---------- 色板(冻结;前 18 键为历史原值,后 4 键为本轮登记的散落值) ----------
export const ANDON_COLORS = Object.freeze({
  // —— 历史 18 键 ——
  body: 0x2c3542,           // 灯塔外壳/底座 深钢灰
  pole: 0x4a5560,           // 立柱
  green: 0x4ade80,          // 绿 正常
  yellow: 0xfbbf24,         // 黄 待机
  red: 0xef4444,            // 红 求助/异常
  blue: 0x39c6e0,           // 青 通讯/质量异常(历史遗留未消费键)
  white: 0xe5e7eb,          // 白 完成(历史遗留未消费键)
  buzzerRed: 0xc81e1e,      // 蜂鸣器 深红
  btnRed: 0xc81e1e,         // 按钮 红
  btnYellow: 0xfbbf24,      // 按钮底座 黄
  ledScreen: 0x0c1828,      // 屏深底
  ledAccent: 0x4ade80,      // 屏 绿
  ledRed: 0xef4444,         // 屏 红
  ledBlue: 0x39c6e0,        // 屏 青
  ledYellow: 0xfbbf24,      // 屏 黄
  frame: 0x1a1f25,          // 屏外框 深黑
  wallTransparent: 0x4a5560,// 房体墙 半透
  labelColor: 0x4ade80,     // 标识 绿
  // —— 本轮登记:原散落在 fx 函数体内的 4 处字面量 ——
  floor: 0x2a2f3a,          // 防静电地板(原 addControlRoom 内联)
  rack: 0x1a1f25,           // 19" 机柜外壳(原 addControlRoom 内联)
  lcdScreen: 0x0c1828,      // LCD 17" 屏底(原 addControlRoom 内联)
  labelBg: 0x0a0e14,        // 标识牌画布底(原 makeLabel 内联 CSS 串)
});

// normalizeAndon 对外暴露的 15 个颜色键,顺序与改造前返回对象逐位一致
export const ANDON_COLOR_KEYS = Object.freeze([
  'body', 'pole', 'green', 'yellow', 'red',
  'buzzerRed', 'btnRed', 'btnYellow',
  'ledScreen', 'ledAccent', 'ledRed', 'ledBlue', 'ledYellow',
  'frame', 'labelColor',
]);

// ---------- 纯函数:配置颜色段归一化(零 THREE / 零 DOM) ----------
// 与改造前 normalizeAndon 的 15 行 col(o.k, COLORS.k) 逐位等价:
//   仅接受 [0, 0xffffff] 内整数,其余(越界/NaN/小数/字符串/负数/缺省)回退事实源默认值。
export function andonColorDefaults(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const out = {};
  for (const k of ANDON_COLOR_KEYS) out[k] = col(o[k], ANDON_COLORS[k]);
  return out;
}

// ---------- 纯函数:色值 → CSS #rrggbb(零 DOM) ----------
// 标识牌 CanvasTexture 画布底用;与改造前字面量 '#0a0e14' 逐位相等。
// 标签文字色沿用渲染层自身的 '#' + color.toString(16) 同式,此处只收口画布底色。
export function andonCssHex(v) {
  const n = Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : ANDON_COLORS.labelBg;
  return '#' + n.toString(16).padStart(6, '0');
}
