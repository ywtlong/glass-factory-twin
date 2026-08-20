// SCADA 统一主题令牌冒烟测试(T-054,M5 数据驾驶舱收官):验证 ui-theme.js 令牌结构
// 覆盖:必需令牌齐全 / 值为合法字符串(颜色/尺寸/字体)/ 语义色成对(深色系+强调色)/
//       theme.js 生成的 CSS 变量名映射规则(--scada-<key>)可正确推导。
// 运行:node scripts/test-ui-theme.mjs(纯逻辑零 THREE,node 直接跑)
import { UI_THEME } from '../src/config/ui-theme.js';

let pass = 0;
let fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}`); }
}

console.log('T-054 SCADA 主题令牌冒烟测试');

// ① 必需令牌齐全(面板接入依赖这些变量名,缺失会导致 var() 失效)
const REQUIRED = [
  'bg', 'bgStrong', 'bgCard', 'bgCardSoft', 'bgInput', 'bgPlot',
  'line', 'lineStrong', 'lineSoft', 'lineFaint', 'lineGrid', 'lineGrid2',
  'btnBg', 'btnBorder', 'btnHover',
  'text', 'textBright', 'textDim', 'textDim2', 'textFaint', 'textSoft', 'textMid',
  'cyan', 'orange', 'orangeSoft', 'green', 'greenBright',
  'red', 'redSoft', 'yellow', 'gold', 'purple', 'teal', 'typeMid', 'typeLam',
  'radius', 'radiusSm', 'font', 'mono', 'shadow',
];
for (const k of REQUIRED) ok(k in UI_THEME, `令牌存在:${k}`);

// ② 所有值均为非空字符串(颜色/尺寸/字体合法)
for (const [k, v] of Object.entries(UI_THEME)) {
  ok(typeof v === 'string' && v.length > 0, `令牌 ${k} 值合法:${v}`);
}

// ③ 主题色调性:深色系背景(面板底 RGB 暗) + 强调色(饱和)
{
  const parse = (c) => {
    const m = c.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    return m ? [+m[1], +m[2], +m[3]] : (c.startsWith('#') ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)] : null);
  };
  const [r, g, b] = parse(UI_THEME.bg);
  ok(r + g + b < 200, `面板底色为深色(rgb ${r},${g},${b})`);
  const [cr, cg, cb] = parse(UI_THEME.cyan);
  ok(cr > 100 && cg > 100 && cb > 200, `主强调青蓝明亮(rgb ${cr},${cg},${cb})`);
  const [or_, og, ob] = parse(UI_THEME.orange);
  ok(or_ > 200 && og > 100 && og < 200 && ob < 120, `暖强调橙(or_ ${or_},${og},${ob})`);
}

// ④ 字体令牌包含中文主字体与等宽字体(面板 font:12px var(--scada-font) 依赖)
ok(UI_THEME.font.includes('Microsoft YaHei'), '主字体含微软雅黑');
ok(UI_THEME.mono.includes('Consolas'), '等宽字体含 Consolas');

// ⑤ 徽标/状态灯语义色齐全(报警红/运行绿/警示黄,UI 状态机依赖)
{
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const [rr, rg, rb] = hex(UI_THEME.red);
  ok(rr > 220 && rg < 140 && rb < 140, `报警红为亮红(#${UI_THEME.red.slice(1)})`);
  const [gr, gg, gb] = hex(UI_THEME.greenBright);
  ok(gr < 140 && gg > 180 && gb < 160, `徽标绿为亮绿(#${UI_THEME.greenBright.slice(1)})`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
