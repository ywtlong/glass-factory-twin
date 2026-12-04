// 设备面板 3D 锚定测试(U-11-05):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:锚定样式纯函数、锚定参数归一、anchorScreen 状态机(跟随/迷你/太近隐藏/边缘钳制)。
import { buildDevicePanelAnchorCss, normalizeAnchorOpts, createDevicePanel } from '../src/ui/device-panel.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('锚定样式(buildDevicePanelAnchorCss)');
{
  const css = buildDevicePanelAnchorCss();
  assert(css.includes('#devicepanel.dp-anchored{position:fixed;left:auto;right:auto;top:auto;transform:none;'),
    '锚定态应改为 left/top 定位并去除 transform');
  assert(css.includes('#devicepanel.dp-mini{width:150px;}'), '迷你态应收窄至 150px');
  assert(css.includes('#devicepanel.dp-mini #dpdesc') && css.includes('#devicepanel.dp-mini #dpparams'),
    '迷你态应隐藏参数/报警/运行时间等详情区');
  assert(css.includes('#devicepanel.dp-mini #dpname{max-width:108px;'), '迷你态设备名应截断防溢出');
}

section('锚定参数归一');
{
  const o0 = normalizeAnchorOpts({});
  assert(o0.maxDist === 10 && o0.minDist === 1.2 && o0.margin === 12, '默认参数(10/1.2/12)');
  const o1 = normalizeAnchorOpts({ maxDist: 'x', minDist: -1, margin: 4 });
  assert(o1.maxDist === 10 && o1.minDist === 1.2 && o1.margin === 4, '非法 maxDist/minDist 回退,合法 margin 保留');
  const o2 = normalizeAnchorOpts({ maxDist: 6, minDist: 0.5, margin: 0 });
  assert(o2.maxDist === 6 && o2.minDist === 0.5 && o2.margin === 0, '合法覆盖生效');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过,浏览器/自动化跑) ----------
section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const dp = createDevicePanel();
  // M2 P2-6:夹具色值取 §3.3 权威值(本组只验锚定/mini/钳制,不验灯色)。
  dp.show({ name: 'CNC 玻璃切割机', status: { text: '运行中', cls: 'run', color: '#8a95a3' } });
  assert(dp.anchorSnapshot().anchored === true, 'show 后应进入锚定');
  // 中距离 → 全展开跟随
  dp.anchorScreen({ x: 800, y: 300, dist: 5 });
  const root = dp.root;
  assert(root.classList.contains('dp-anchored'), '锚定调用应加 dp-anchored 类');
  assert(!root.classList.contains('dp-mini'), '中距离不应迷你');
  assert(root.style.left === '800px' && root.style.top === '300px', '应定位到投影屏幕坐标');
  // 远距离 → 迷你条
  dp.anchorScreen({ x: 800, y: 300, dist: 20 });
  assert(root.classList.contains('dp-mini'), '远距离应折叠迷你条');
  // 贴太近 → 隐藏
  dp.anchorScreen({ x: 800, y: 300, dist: 0.5 });
  assert(root.style.display === 'none', '过近应隐藏');
  dp.anchorScreen({ x: 800, y: 300, dist: 5 });
  assert(root.style.display === 'block', '恢复距离应重新显示');
  // 视口外钳制:负坐标 → 贴边 margin
  dp.anchorScreen({ x: -500, y: -500, dist: 5 });
  const M = 12;
  assert(root.style.left === M + 'px' && root.style.top === M + 'px', '屏幕外应钳制贴边(margin)');
  // hide → 退出锚定
  dp.hide();
  assert(dp.anchorSnapshot().anchored === false, 'hide 后应退出锚定');
  assert(!root.classList.contains('dp-anchored') && !root.classList.contains('dp-mini'), 'hide 应移除锚定/迷你类');
  root.remove();
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
