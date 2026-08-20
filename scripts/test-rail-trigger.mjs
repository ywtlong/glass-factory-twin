// 边缘栏触发区外移测试(U-11-04):纯逻辑(node 零 DOM)断言 buildRailCss() 已
// ① 移除「收起态 :hover 整栏展开」(原 O-10 误触 3D 场景);
// ② 新增屏边 8px 透明触发带 .rail-trigger(.peek 临时展开态)。
import { buildRailCss } from '../src/ui/layout-shell.js';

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
