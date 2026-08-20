// SCADA 主题注入层(T-054,M5 数据驾驶舱收官):把 UI_THEME 令牌注入为 :root CSS 变量
// 职责:
//   1. 由 src/config/ui-theme.js 令牌表生成 :root { --scada-*: ... }(DOM 面板统一引用);
//   2. 提供"统一组件"基类:面板壳 .scada-panel / 标题 .scada-title / 状态灯 .scada-lamp /
//      按钮 .scada-btn / 输入 .scada-input / 卡片 .scada-card / 通用脉冲动画 scadaPulse ——
//      新面板按基类组合即可与既有面板同风;旧面板(T-046~T-053)已逐个接入 var(--scada-*)。
// 调用:main.js 启动即 installUiTheme();幂等(重复调用不重复注入)。
// 设计约定:视觉数值唯一数据源 = config/ui-theme.js,本文件只做"注入 + 组件基类"。
import { UI_THEME } from '../config/ui-theme.js';

let installed = false;

// 令牌名 → CSS 变量名:--scada-<kebab-case>(btnBg → --scada-btn-bg,与面板 var() 引用一致)
function toVarName(key) {
  return `--scada-${key.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
}

// 生成 :root 变量 + 组件基类样式文本(installUiTheme 首次注入 / applyBrandOverrides 重建共用)
function buildThemeStyle() {
  const vars = Object.entries(UI_THEME)
    .map(([k, v]) => `${toVarName(k)}:${v};`)
    .join('');
  return (
    `:root{${vars}}` +
    // ---- 统一组件基类(新面板按此组合;旧面板保留各自 #id 规则,值已改 var 引用)----
    // 面板壳:深色半透明底 + 蓝灰描边 + 圆角 + 正文灰蓝(旧面板内联同款,此处供新面板复用)
    '.scada-panel{background:var(--scada-bg);border:1px solid var(--scada-line);' +
    'border-radius:var(--scada-radius);color:var(--scada-text);' +
    'font:12px var(--scada-font);letter-spacing:.5px;}' +
    // 标题行:flex 排布(色点 + 主标题 + 副标题),主标题亮白加粗
    '.scada-title{display:flex;align-items:center;gap:6px;margin-bottom:5px;}' +
    '.scada-title b{color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;}' +
    '.scada-title i{color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;font-style:normal;}' +
    // 状态灯:8px 圆点,run 绿呼吸 / idle 黄 / wait 灰(产线看板同款语义)
    '.scada-lamp{width:8px;height:8px;border-radius:50%;flex:none;}' +
    '.scada-lamp.run{background:var(--scada-green);box-shadow:0 0 6px var(--scada-green);' +
    'animation:scadaPulse 1.6s ease-in-out infinite;}' +
    '.scada-lamp.idle{background:var(--scada-yellow);box-shadow:0 0 5px var(--scada-yellow);}' +
    '.scada-lamp.wait{background:var(--scada-text-faint);}' +
    // 按钮:蓝灰底 + 描边 + 圆角(追踪/报警/时钟条同款);.on 高亮橙底深字
    '.scada-btn{background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);' +
    'color:var(--scada-text);font:11px var(--scada-font);padding:2px 8px;border-radius:var(--scada-radius-sm);' +
    'cursor:pointer;letter-spacing:.5px;line-height:1.7;}' +
    '.scada-btn:hover{background:var(--scada-btn-hover);}' +
    '.scada-btn.on{background:var(--scada-gold);border-color:var(--scada-gold);' +
    'color:#141a22;font-weight:600;}' +
    // 悬停 tooltip(T-083 易用性):带 data-tip 的元素悬停短暂延迟后上浮显示提示
    // 文案(SCADA 深色小卡,替代原生 title —— 延迟 0.38s 防误触、淡入 0.18s 不突兀;
    // pointer-events:none 不拦截鼠标;white-space:nowrap 单行不折行)
    '[data-tip]{position:relative;}' +
    '[data-tip]::after{content:attr(data-tip);position:absolute;left:50%;bottom:calc(100% + 9px);' +
    'transform:translateX(-50%) translateY(4px);background:#1b2632;border:1px solid var(--scada-line);' +
    'color:var(--scada-text-bright);font:11px var(--scada-font);letter-spacing:.5px;line-height:1.6;' +
    'padding:5px 9px;border-radius:4px;white-space:nowrap;max-width:340px;overflow:hidden;' +
    'text-overflow:ellipsis;box-shadow:0 4px 14px rgba(0,0,0,.45);opacity:0;pointer-events:none;' +
    'transition:opacity .18s ease .38s,transform .18s ease .38s;z-index:999;}' +
    '[data-tip]:hover::after{opacity:1;transform:translateX(-50%) translateY(0);}' +
    // 键盘焦点可见(T-084 易用性):Tab 键导航时交互控件显示青色焦点环,
    // 鼠标点击不显示(focus-visible 原生区分键盘/指针输入)—— 满足
    // GB/T 25000.51 可操作性/可访问性"键盘操作焦点自明";input 自带
    // outline:none 由本规则覆盖,其余控件默认无 outline 不受影响
    'button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--scada-cyan);outline-offset:2px;border-radius:4px;}' +
    // 输入框:深底 + 描边 + 等宽字体(追踪编号输入同款)
    '.scada-input{flex:1;min-width:0;background:var(--scada-bg-input);border:1px solid var(--scada-line-strong);' +
    'border-radius:var(--scada-radius-sm);color:var(--scada-text);font:11px var(--scada-mono);' +
    'padding:3px 7px;outline:none;letter-spacing:.5px;}' +
    // 卡片:半透明深底 + 细分隔(订单卡/仪表卡/芯片同款)
    '.scada-card{background:var(--scada-bg-card);border:1px solid var(--scada-line-soft);' +
    'border-radius:5px;}' +
    // 通用脉冲(呼吸)动画:各面板旧 keyframes(lp/kpi/tp/en/tr/dp pulse)统一收敛到此处
    '@keyframes scadaPulse{0%,100%{opacity:1}50%{opacity:.35}}' +
    // SCADA 主题滚动条(T-095 易用性):帮助浮层/设备面板/报警列表等 overflow 区域
    // 出现浏览器原生亮色滚动条,与深色工业主题形成"页面元素参差差异"
    // (GB/T 25000.51 界面美观性/视觉一致性)—— 统一为细窄暗色滚动条:
    // 轨道深色、滑块蓝灰描边、悬停青亮,滚动条本身不喧宾夺主。
    '::-webkit-scrollbar{width:8px;height:8px;}' +
    '::-webkit-scrollbar-track{background:rgba(10,16,22,.55);border-radius:4px;}' +
    '::-webkit-scrollbar-thumb{background:#33414f;border:1px solid #1f2a33;border-radius:4px;}' +
    '::-webkit-scrollbar-thumb:hover{background:var(--scada-cyan);}' +
    '*{scrollbar-width:thin;scrollbar-color:#33414f rgba(10,16,22,.55);}'
  );
}

export function installUiTheme() {
  if (installed) return;
  installed = true;
  injectThemeStyle();
}

// 注入/重建 <style id="scada-theme">(installUiTheme 首次;applyBrandOverrides 重建覆盖)
function injectThemeStyle() {
  const prev = document.getElementById('scada-theme');
  if (prev) prev.remove();
  const cs = document.createElement('style');
  cs.id = 'scada-theme';
  cs.textContent = buildThemeStyle();
  document.head.appendChild(cs);
}

// 客户定制配色覆盖(T-074):BRAND.accent / accentAlt → SCADA 主题强调色令牌(cyan/orange)。
// 语义:默认值与现值相同 → 零变化;客户改配后"改一处 → 全厂看板强调色同步变"。
// 实现:①更新 UI_THEME 对象(canvas 自绘面板直接读对象,实时跟随);
//      ②重建 :root CSS 变量(DOM 面板 var(--scada-cyan/orange) 全厂生效)。
export function applyBrandOverrides({ accent, accentAlt } = {}) {
  if (accent && accent !== UI_THEME.cyan) UI_THEME.cyan = accent;
  if (accentAlt && accentAlt !== UI_THEME.orange) UI_THEME.orange = accentAlt;
  if (installed) injectThemeStyle(); // 已注入过才需要重建(未注入则由 installUiTheme 统一建)
  return { cyan: UI_THEME.cyan, orange: UI_THEME.orange };
}
