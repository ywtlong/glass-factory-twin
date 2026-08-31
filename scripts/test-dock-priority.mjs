// 底部 dock 单行化测试(U-11-10):纯逻辑(node 零 DOM)断言 buildControlBarCss() 含
// 窄视口(≤640px)单行化规则 —— 次要控件(#cb-auxwrap)默认收起、「更多 ▼」(#cb-more)出现。
import { buildControlBarCss } from '../src/ui/control-bar.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) { if (cond) ok++; else { fail++; log.push(`  ✗ ${msg}`); } }

section('buildControlBarCss 窄视口单行化断言');
const css = buildControlBarCss();
assert(typeof css === 'string' && css.length > 100, '应返回非空 CSS 字符串');
assert(/@media \(max-height:640px\)/.test(css), 'U-11-10:应含 @media (max-height:640px) 窄视口规则');
assert(/#controlbar #cb-auxwrap\{display:none;\}/.test(css), 'U-11-10:窄视口下 #cb-auxwrap 默认收起(不换行)');
assert(/#controlbar\.cb-aux-open #cb-auxwrap\{/.test(css), 'U-11-10:cb-aux-open 应弹层展开次要控件');
assert(/#controlbar \.cb-more\{display:none;\}/.test(css), 'U-11-10:宽屏下「更多」按钮默认隐藏');
assert(/#controlbar \.cb-more\{display:inline-flex;\}/.test(css), 'U-11-10:窄视口下「更多」按钮出现');

section('P0-2 控制条视口钳制断言');
assert(/#controlbar \.cb-body\{max-width:calc\(100vw - 24px\);min-width:0;\}/.test(css),
  'P0-2:cb-body 应限宽 ≤100vw-24(换行不撑破视口)');
assert(/#controlbar \.cb-body>\*\{min-width:0;\}/.test(css),
  'P0-2:cb-body 子组应允许收缩(min-width:0)');

section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined') {
  const { createControlBar } = await import('../src/ui/control-bar.js');
  // 极简依赖桩(仅验证 DOM 结构,不验证交互逻辑)
  const fake = { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, update() {} };
  const bar = createControlBar({ clock: { speed: 1, paused: false, simTime: 0, togglePause() {}, setSpeed() {}, reset() {} }, camera: fake, controls: fake, homeView: { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 } }, viewPresets: { snapshot: () => ({ presets: [] }), stop() {}, flyTo() {} }, postfx: { snapshot: () => ({ enabled: true, bloom: { enabled: true }, ssao: { enabled: true }, taa: { enabled: true } }), setEnabled() {}, setBloom() {}, setSSAO() {}, setTAA() {} }, cameraFX: { snapshot: () => ({ vignette: { enabled: true }, bokeh: { enabled: true } }), setVignette() {}, setBokeh() {} }, dayNight: { snapshot: () => ({ mode: 'day' }), toggle() {} }, quality: { snapshot: () => ({ current: 'high' }), apply() {} } });
  const aux = document.getElementById('cb-auxwrap');
  const more = document.getElementById('cb-more');
  assert(!!aux, '#cb-auxwrap 应已创建(包裹画面组)');
  assert(!!more, '#cb-more 按钮应已创建');
  if (more) {
    more.dispatchEvent(new Event('click', { bubbles: true }));
    assert(bar.root.classList.contains('cb-aux-open'), '点击「更多」应切换 cb-aux-open(弹层展开)');
  }
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
