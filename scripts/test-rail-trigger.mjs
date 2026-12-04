// 边缘栏触发区外移测试(U-11-04):纯逻辑(node 零 DOM)断言 buildRailCss() 已
// ① 移除「收起态 :hover 整栏展开」(原 O-10 误触 3D 场景);
// ② 新增屏边 8px 透明触发带 .rail-trigger(.peek 临时展开态)。
import { buildRailCss } from '../src/ui/layout-shell.js';
import { readFileSync } from 'node:fs';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) { if (cond) ok++; else { fail++; log.push(`  ✗ ${msg}`); } }

section('buildRailCss 内容断言');
const css = buildRailCss();
assert(typeof css === 'string' && css.length > 200, '应返回非空 CSS 字符串');
assert(!/#leftrail\.collapsed:hover/.test(css) && !/#rightrail\.collapsed:hover/.test(css),
  'U-11-04:不得再含「collapsed:hover 整栏展开」(原误触 3D 场景的根因)');
assert(/\.rail-trigger\{/.test(css), 'U-11-04:应含 .rail-trigger 触发带');
assert(/#leftrail-trigger\{left:0;/.test(css), 'U-11-04:左触发带应贴视口最左(left:0)');
assert(/#rightrail-trigger\{right:0;/.test(css), 'U-11-04:右触发带应贴视口最右(right:0)');
assert(/width:8px/.test(css), 'U-11-04:触发带宽度应仅 8px(避让场景操作区)');
assert(/#leftrail\.peek,#rightrail\.peek\{transform:translateX\(0\);/.test(css),
  'U-11-04:应含 .peek 临时展开态');
assert(/#leftrail\.pinned,#rightrail\.pinned\{transform:translateX\(0\);/.test(css),
  '钉住态强制展开应保留');

section('P0-1/P0-4 栏视口约束断言');
assert(/overflow-y:auto;scrollbar-gutter:stable/.test(css),
  'P0-1:栏应含 overflow-y:auto + scrollbar-gutter(小视口栏内滚动代替溢出)');
// 2026-11-09 可读性修复:原 flex:0 1 auto 允许面板被压缩,配合面板内联
// overflow:hidden 会直接裁掉下半数据(真机取证 KPI clientH 228 / scrollH 405)。
// 改为 flex:0 0 auto + 栏自身 overflow-y:auto 接管滚动。
// 2026-11-25 换据(不削弱):该规则新增 box-sizing:border-box(溢出治理),原「尾随 }」字面
//   判据必然失配 —— 改为按**三项语义**分别断言(flex:0 0 auto 不被压缩 / max-width:100% /
//   min-height:0),并新增反向自证:把 flex 改回 0 1 auto(可压缩)必须让判据失败。
const railChildRule = (css2) => (css2.match(/#leftrail>[^}]*\}/) || [''])[0];
const railOk = (rule) => /pointer-events:auto/.test(rule) && /flex:0 0 auto/.test(rule) &&
  /max-width:100%/.test(rule) && /min-height:0/.test(rule);
assert(railOk(railChildRule(css)), '可读性:栏内面板不得被 flex 压缩(flex:0 0 auto + max-width:100% + min-height:0)');
assert(/box-sizing:border-box/.test(railChildRule(css)), '溢出治理:栏内子项 border-box(padding/border 不撑破栏宽)');
assert(!railOk(railChildRule(css).replace('flex:0 0 auto', 'flex:0 1 auto')),
  '反向自证:flex 改回可压缩(0 1 auto)→ 判据必须失败');
assert(/#leftrail\.collapsed>\*,#rightrail\.collapsed>\*\{visibility:hidden;\}/.test(css),
  'P0-4:栏收起态子面板应 visibility:hidden(防移出屏后仍可命中)');
assert(/#leftrail\.collapsed>\.rail-handle,#rightrail\.collapsed>\.rail-handle\{visibility:visible;\}/.test(css),
  'P0-4:收起态把手应保持可见(visibility:visible 豁免)');

section('展开态面板可见性回归守卫(2026-11-05 真机走查修复)');
// 根因:JS 只 add peek / toggle pinned,从不移除 collapsed;若仅靠 .collapsed>* 的
// visibility:hidden 且无覆盖规则,栏虽滑入视口,栏内所有数据面板仍隐藏 →「点击无有效展示」。
assert(/#leftrail\.peek>\*,#rightrail\.peek>\*,#leftrail\.pinned>\*,#rightrail\.pinned>\*\{visibility:visible;\}/.test(css),
  'peek/pinned 展开态必须显式覆盖 visibility:hidden(展开后数据面板可见)');
const peekRule = css.indexOf('#leftrail.peek>*,#rightrail.peek>*');
const collapsedHideRule = css.indexOf('#leftrail.collapsed>*,#rightrail.collapsed>*');
assert(peekRule > collapsedHideRule && collapsedHideRule >= 0,
  '展开态覆盖规则必须位于收起态隐藏规则之后(同特异性靠书写顺序生效)');

section('O-03 栏宽收窄与底部 dock 避让(2026-11-06)');
assert(/:root\{--rail-w:310px;--dock-h:160px;\}/.test(css),
  'O-03:应声明栏宽与 dock 高度变量(JS 动态写 --dock-h)');
assert(/width:var\(--rail-w,310px\);box-sizing:border-box/.test(css),
  'O-03:栏宽改由变量驱动并启用 border-box(原 content-box 每侧实占 350px)');
assert(/bottom:calc\(var\(--dock-h,160px\) \+ 16px\)/.test(css),
  'O-03:栏底应止于 dock 上沿 16px 处(原 bottom:0 与控制栏大幅重叠)');
assert(/translateX\(-280px\)/.test(css) && /translateX\(280px\)/.test(css),
  'O-03:收起位移须随栏宽同步为 ±280px(310-30),否则露出的把手宽度错位');
// 真机实测:收起态左把手中心 x≈5,落在 8px 触发带内且触发带层级在上 →
// 点击只得到 peek,鼠标一离开就收起。触发带须与把手统一 click 钉住语义。
const shellSrc = readFileSync(new URL('../src/ui/layout-shell.js', import.meta.url), 'utf8');
assert(/t\.addEventListener\('click'/.test(shellSrc),
  'O-03:边缘触发带须支持点击钉住(否则左栏把手中心点击永远无效)');
assert(/classList\.toggle\('pinned'\)/.test(shellSrc),
  'O-03:触发带点击应切换 pinned,与把手行为一致');
assert(/function syncRightRailFlag/.test(shellSrc) && /getElementById\('alarmpanel'\)/.test(shellSrc),
  'O-05:右栏展开须让顶右报警面板避让(真机截图确认原会盖住 KPI)');
assert(/syncRightRailFlag\(\);/.test(shellSrc.replace('function syncRightRailFlag()', '')),
  'O-05:避让函数须被状态变化实际调用,不能只定义');

section('信息栏/监控栏可读性覆盖层(2026-11-09 用户点名)');
{
  const { RAIL_READABILITY, UI_THEME } = await import('../src/config/ui-theme.js');
  const toVar = (k) => `--${k.startsWith('fs') ? 'rail' : 'scada'}-${k.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
  for (const [k, v] of Object.entries(RAIL_READABILITY)) {
    assert(css.includes(`${toVar(k)}:${v};`), `可读层 ${k} 由令牌表注入栏作用域:${v}`);
  }
  assert(/#leftrail,#rightrail\{--scada-/.test(css), '可读层仅作用于两栏(栏作用域变量重定义)');
  assert(/#leftrail \*,#rightrail \*\{font-size:var\(--rail-fs-body\) !important;/.test(css),
    '栏内小字统一抬到正文档(高特异性覆盖面板散落的 9~11px)');
  assert(/#rightrail \.kpi-main,#rightrail \.kpi-main b\{font-size:var\(--rail-fs-num\) !important;/.test(css),
    'KPI 大数值层级保留,不被正文档抹平');
  assert(/#rightrail \.kpi-card\{box-sizing:border-box;flex:1 1 45%;min-width:45%;\}/.test(css),
    'KPI 卡两列:border-box 防内边距把 45% 基准挤回单列,min-width 阻止挤回三列');
  // 语义层隔离:告警等级色/产线灯等待机灰不得被本次可读性改动牵动
  assert(UI_THEME.textFaint === '#5f7085', '全局 textFaint 令牌数值未改(告警/状态灯语义层隔离)');
  assert(/panelRoot\.style\.maxHeight = ''/.test(shellSrc) && /panelRoot\.style\.overflow = 'visible'/.test(shellSrc),
    'mountSide 清除浮窗期 max-height/overflow 裁剪约束');
}

section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined') {
  const { createLayoutShell } = await import('../src/ui/layout-shell.js');
  const shell = createLayoutShell();
  const lt = document.getElementById('leftrail-trigger');
  const rt = document.getElementById('rightrail-trigger');
  assert(!!lt && !!rt, '屏边左右触发带应已创建');
  if (lt) {
    lt.dispatchEvent(new Event('mouseenter'));
    assert(shell._railState().leftPeek === true, '左触发带 mouseenter 应进入 peek 临时展开');
  }
  const st = shell._railState();
  assert(st.leftCollapsed && st.rightCollapsed, '默认两侧应收起');
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
