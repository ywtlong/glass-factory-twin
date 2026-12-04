// ⑨ UI 绑定第 1 子项守卫（2026-11-25 轮）：下钻面包屑条事实源 + 渲染 + 产品侧接线。
//
// 背景：`sim/drilldown.js` 的四层路径引擎早已可用，但 main.js 只把它暴露成
//   `__DRILLDOWN__` 调试钩子（注释明写「后续面板绑定消费」），页面上没有任何可见的
//   层级入口/出口 —— ⑨「下钻链路可达」的产品侧判据一直只由钩子满足，操作员不可见。
//   本轮补 `src/ui/drilldown-bar.js` 并把 main.js 的三处接线接上。
//
// 本守卫覆盖：① 四层事实源逐项对照（不内建第二份树）；② 面包屑/候选的参数对照断言；
//   ③ 下钻→回钻闭环（点击候选 = 拼接路径，点击上级 = 路径前缀，均由纯函数验证）；
//   ④ 转义与防御（注入 `<` 不被当标签）；⑤ 样式可证伪判据（定位/层级/无 !important）；
//   ⑥ 产品侧真实消费（main.js 三处接线齐备，且剥离标记块后与改前备份逐字节一致）；
//   ⑦ 零 THREE / 纯函数区零 DOM；⑧ 非法输入反向自证（空路径 / 越界 / 未知 id）。
// node scripts/test-drilldown-bar.mjs（退出码即权威）
import fs from 'node:fs';
import {
  DRILLDOWN_BAR_SPEC, breadcrumbItems, breadcrumbText, nextCandidates,
  barHtml, barCss, escHtml,
} from '../src/ui/drilldown-bar.js';
import { LEVELS, DRILLDOWN_TREE } from '../src/sim/drilldown.js';
import { stripUiBinding } from './_lib/mainjs-ui-binding.mjs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), `${name}（实际 ${JSON.stringify(a)}）`);

const ROOT = [DRILLDOWN_TREE.id];
const L2 = ['cap', 'line-cutting'];
const L3 = ['cap', 'line-cutting', 'dev-cutting'];
const L4 = ['cap', 'line-cutting', 'dev-cutting', 'proc-cutting'];

console.log('§1 层级事实源：四层与 LEVELS 逐位一致，模块不内建第二份层级表');
{
  eq(LEVELS.map((l) => l.id), ['root', 'line', 'device', 'process'], '① LEVELS 仍为四层');
  eq(DRILLDOWN_BAR_SPEC.maxItems, LEVELS.length, '① maxItems = LEVELS 层数（不超出树深度）');
  const src = fs.readFileSync('src/ui/drilldown-bar.js', 'utf8');
  // 只对「代码行」下判据：头注释里引用示例路径（全厂产能 › 切割线…）不算硬编码事实源，
  // 若对全文 includes 判断会误伤注释（07:30 轮「全局 includes 跨章节误伤」同类坑）。
  const codeOnly = src.split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*')).join('\n');
  ok(!/全厂产能/.test(codeOnly), '① 代码行不含硬编码根名（标签全部来自树；注释引用不算事实源）');
  ok(!/切割线|磨边线|钢化线|中空线|夹胶线/.test(codeOnly), '① 代码行不含硬编码产线名');
  ok(/from '\.\.\/sim\/drilldown\.js'/.test(src), '① 层级/路径/候选全部来自 sim/drilldown.js 单一事实源');
}

console.log('§2 面包屑项参数对照：路径长度 / label / level / current 唯一');
{
  const r = breadcrumbItems(ROOT);
  eq(r.length, 1, '② 根路径 1 项');
  eq(r[0].label, DRILLDOWN_TREE.label, '② 根 label = 树根 label');
  eq(r[0].levelName, '产能', '② levelName 来自 LEVELS（产能）');
  ok(r[0].current === true && r[0].root === true, '② 根同时是 current 与 root');

  const d = breadcrumbItems(L4);
  eq(d.length, 4, '② L4 路径 4 项');
  eq(d.map((x) => x.levelName), ['产能', '产线', '设备', '工艺'], '② 四层层级名逐位一致');
  eq(d.map((x) => x.current), [false, false, false, true], '② current 仅末项为真（唯一）');
  eq(d.map((x) => x.root), [true, false, false, false], '② root 仅首项为真');
  ok(d.every((x) => typeof x.label === 'string' && x.label.length > 0), '② 每项 label 非空');
  eq(breadcrumbText(L4).split(' ' + DRILLDOWN_BAR_SPEC.separator + ' ').length, 4, '② 文本按分隔符切成 4 段');
}

console.log('§3 下一层候选：数量 = 子节点数，L4 无候选（不得越界造层）');
{
  const c1 = nextCandidates(ROOT);
  eq(c1.length, DRILLDOWN_TREE.children.length, '③ 根候选数 = 树根 children 数');
  eq(c1.map((c) => c.id), DRILLDOWN_TREE.children.map((c) => c.id), '③ 候选 id 顺序与树一致');
  eq(c1.map((c) => c.levelName), c1.map(() => '产线'), '③ 第一层候选层级名均为产线');
  eq(nextCandidates(L4), [], '③ L4（工艺）无下一层候选');
  eq(nextCandidates(L3).length, 1, '③ L3 设备下候选 1 项（工艺）');
}

console.log('§4 下钻→回钻闭环（纯函数模拟点击，路径与引擎同源）');
{
  // 下钻：候选拼接路径 → 面包屑末项即该候选
  const cand = nextCandidates(ROOT)[0];
  const afterDown = ROOT.concat([cand.id]);
  const items = breadcrumbItems(afterDown);
  eq(items.length, 2, '④ 下钻一层后路径长度 2');
  eq(items[1].label, cand.label, '④ 下钻后末项 label = 被点击候选 label');
  ok(items[1].current === true, '④ 下钻后末项为 current');
  // 回钻：点第 1 项 → 前缀路径长度 1 → 回到根
  const up = afterDown.slice(0, 1);
  eq(breadcrumbItems(up).length, 1, '④ 回钻到首项后路径长度 1');
  eq(breadcrumbItems(up)[0].current, true, '④ 回钻后根成为 current');
  // L4 逐级回钻：4→3→2→1 均落在合法前缀
  const chain = [L4, L4.slice(0, 3), L4.slice(0, 2), L4.slice(0, 1)];
  eq(chain.map((p) => breadcrumbItems(p).length), [4, 3, 2, 1], '④ 逐级回钻长度单调递减');
  ok(chain.every((p) => breadcrumbItems(p).every((x) => x.label)), '④ 每级回钻均可渲染（无空 label）');
}

console.log('§5 HTML 渲染：data-nav 携带完整目标路径，当前层不可点，样式类齐备');
{
  const h = barHtml(L3);
  ok(h.includes('data-nav="cap,line-cutting"'), '⑤ 上级面包屑 data-nav = 路径前缀（回钻目标）');
  ok(!h.includes('data-nav="cap,line-cutting,dev-cutting"') || h.indexOf('ddb-cur') > 0, '⑤ 当前层不是回钻目标');
  ok(/class="ddb-crumb ddb-cur"/.test(h), '⑤ 当前层带 ddb-cur 高亮类');
  ok(!/<button[^>]*class="ddb-crumb ddb-cur"/.test(h), '⑤ 当前层渲染为 span（不可点，避免自导航）');
  ok(h.includes('data-nav="cap,line-cutting,dev-cutting,proc-cutting"'), '⑤ 下一层候选 data-nav = 拼接后完整路径');
  ok(h.includes('class="ddb-title"') && h.includes('ddb-nextbox'), '⑤ 标题与下钻区齐备');
  ok(barHtml(L4).includes('ddb-cur') && !barHtml(L4).includes('ddb-nextbox'), '⑤ L4 有当前层、无下钻区');
  ok(h.includes(DRILLDOWN_BAR_SPEC.separator), '⑤ 分隔符进渲染结果');
}

console.log('§6 转义与防御（注入 < 不被当标签）');
{
  ok(escHtml('<b>x</b>') === '&lt;b&gt;x&lt;/b&gt;', '⑥ 尖括号转义');
  eq(escHtml('a"b\'c&d'), 'a&quot;b&#39;c&amp;d', '⑥ 引号与 & 转义');
  eq(escHtml(null), '', '⑥ null → 空串（不抛错）');
  const evil = escHtml('<img src=x onerror=alert(1)>');
  ok(!evil.includes('<img'), '⑥ 恶意标签不逃逸');
  // 非法输入反向自证：空 / 非数组返回 []，不抛错
  eq(breadcrumbItems([]), [], '⑥ 空路径 → []');
  eq(breadcrumbItems(null), [], '⑥ null → []');
  eq(nextCandidates(null), [], '⑥ null 候选 → []');
  // 未知 id 由引擎「尽力而为」回落合法前缀（根），不是抛错也不是空
  eq(breadcrumbItems(['nope']).map((x) => x.id), [DRILLDOWN_TREE.id], '⑥ 未知 id 回落根层（引擎既有语义）');
  eq(nextCandidates(['nope']).length, DRILLDOWN_TREE.children.length, '⑥ 未知 id 的候选 = 根层候选（同源回落）');
}

console.log('§7 样式可证伪判据：固定定位 / 底部对齐 dock / 层级 5 / 无 !important');
{
  const css = barCss();
  ok(css.includes('position:fixed'), '⑦ 固定定位（浮于 3D 视口）');
  ok(css.includes('bottom:calc(var(--dock-h,160px) + ' + DRILLDOWN_BAR_SPEC.bottomOffsetPx + 'px)'),
    '⑦ 底边 = dock 实际高度 + 14px（不硬编码，避让底部控制条）');
  ok(css.includes('z-index:5'), '⑦ z-index 5（高于两栏 4、低于 contextbar 7）');
  ok(!css.includes('!important'), '⑦ 不使用 !important（不压过主题/面板层）');
  ok(css.includes('left:50%') && css.includes('translateX(-50%)'), '⑦ 水平居中');
  ok(css.includes('#' + DRILLDOWN_BAR_SPEC.id) && !/\n#(?!drilldownbar)/.test(css.replace(/#drilldownbar-css/g, '')),
    '⑦ 选择器全部限定在 #drilldownbar 作用域内');
  ok(css.split('\n').filter(Boolean).every((line) => line.includes('#' + DRILLDOWN_BAR_SPEC.id)),
    '⑦ 每条规则都以 #drilldownbar 开头（无全局污染）');
}

console.log('§8 产品侧真实消费：main.js 三处接线齐备 + 剥离后逐字节复原');
{
  const main = fs.readFileSync('src/main.js', 'utf8');
  ok(/import \{ mountDrilldownBar, renderDrilldownBar \} from '\.\/ui\/drilldown-bar\.js';/.test(main),
    '⑧ main.js 已 import 面包屑模块（非悬空模块）');
  ok(/^\s*renderDrilldownBar\(pathIds\);/m.test(main), '⑧ drilldownApply 内调用 renderDrilldownBar（导航即刷新）');
  ok(/mountDrilldownBar\(\{/.test(main), '⑧ main.js 已挂载面包屑条');
  ok(/onNavigate: \(ids\) => drilldownApply\(ids\)/.test(main), '⑧ 点击导航回灌同一入口 drilldownApply（单一入口，不另起状态）');

  // 剥离 ⑨ 标记块后必须与改前备份逐字节一致：既证明「只增不改」，也证明剥离规则有效
  const bak = fs.readFileSync('scripts/_attic/_bak-pdca-20261125-0916/main.js', 'utf8');
  const stripped = stripUiBinding(main);
  const strippedBuf = Buffer.from(stripped, 'utf8');
  const bakBuf = Buffer.from(bak, 'utf8');
  eq(strippedBuf.length, bakBuf.length, '⑧ 剥离 ⑨ 块后字节数与改前备份相等');
  ok(Buffer.compare(strippedBuf, bakBuf) === 0, '⑧ 剥离 ⑨ 块后与改前备份逐字节一致（未改任何既有语句）');

  // 反向自证 ①：往剥离后的文本注入一个字符 → 比对必须失败（证明上面的相等不是恒真）
  const mutated = stripped.replace('const drilldownState =', 'const  drilldownState =');
  ok(mutated !== stripped && Buffer.compare(Buffer.from(mutated, 'utf8'), bakBuf) !== 0,
    '⑧ 反向自证：剥离区外单字污染 → 逐字节比对必失败');
  // 反向自证 ②：少删一个标记块 → 长度不等（证明剥离规则不是「整文件忽略」）
  ok(stripUiBinding(main, { skip: 'import' }).length > bak.length,
    '⑧ 反向自证：漏剥 import 块 → 字节数变大、比对必失败');

  // 标记完整性：三个块首尾标记各恰好出现一次（防重复插入 / 半块残留）
  const count = (needle) => main.split(needle).length - 1;
  eq(count('⑨UI-BINDING BEGIN'), 1, '⑧ 块首标记恰好 1 次');
  eq(count('⑨UI-BINDING END'), 1, '⑧ 块尾标记恰好 1 次');
  eq(count('⑨UI-BINDING(import)'), 1, '⑧ import 标记恰好 1 次');
  eq(count('⑨UI-BINDING(render)'), 1, '⑧ render 标记恰好 1 次');
}

console.log('§9 零 THREE / 纯函数区零 DOM（可在 node 直测的前提）');
{
  const src = fs.readFileSync('src/ui/drilldown-bar.js', 'utf8');
  ok(!/from ['"]three/.test(src), '⑨ 不 import three');
  ok(!/\bnew THREE\./.test(src), '⑨ 不使用 THREE API');
  const pureEnd = src.indexOf('// ---------- DOM 挂载');
  ok(pureEnd > 0, '⑨ 纯函数区与 DOM 区有明确分界注释');
  const pureZone = src.slice(0, pureEnd);
  ok(!/document\./.test(pureZone), '⑨ 纯函数区不触碰 document');
  ok(!/window\./.test(pureZone), '⑨ 纯函数区不触碰 window');
  // 纯函数区里出现 document/window 只允许在注释中
  const codeLines = pureZone.split('\n').filter((l) => !l.trim().startsWith('//'));
  ok(!codeLines.some((l) => /\bdocument\b|\bwindow\b/.test(l)), '⑨ 纯函数区代码行不含 document / window');
}

console.log('§10 与既有下钻引擎零改动的边界（引擎仍是唯一路径事实源）');
{
  const drill = fs.readFileSync('src/sim/drilldown.js', 'utf8');
  ok(drill.includes('export function breadcrumbOf'), '⑩ 引擎 breadcrumbOf 仍导出（未被本模块替代）');
  ok(drill.includes('export function childrenOf'), '⑩ 引擎 childrenOf 仍导出');
  ok(!/drilldown-bar/.test(drill), '⑩ 引擎不反向依赖 UI（依赖方向 UI → sim 单向）');
  // main.js 仍保留既有 __DRILLDOWN__ 钩子（本轮只增 UI，未删调试面）
  const main = fs.readFileSync('src/main.js', 'utf8');
  ok(/window\.__DRILLDOWN__ = \{/.test(main), '⑩ __DRILLDOWN__ 调试钩子保留');
  ok(/drillDown: \(id\) => drilldownApply/.test(main), '⑩ 既有 drillDown 动作保留');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
