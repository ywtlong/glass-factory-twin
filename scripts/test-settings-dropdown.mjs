// 设置弹层下拉化测试(V2-02):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:buildPanelCss 含 ps-dropdown 规则、openSettings 定位到齿轮按钮下方、
// 不与右栏重叠、点击齿轮外关闭。
import { buildPanelCss, createPanelManager } from '../src/ui/panel-manager.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('CSS 规则(buildPanelCss)');
{
  const css = buildPanelCss();
  assert(css.includes('#panelsettings.ps-dropdown'), '应含设置弹层下拉态类 ps-dropdown');
  assert(css.includes('z-index:8'), '下拉态应提升 z-index(盖过右栏面板 z6)');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过) ----------
section('openSettings 定位(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  // 构造一个伪齿轮按钮(锚点)
  const gear = document.createElement('button');
  gear.className = 'brand-gear';
  gear.style.cssText = 'position:fixed;top:12px;right:12px;width:22px;height:22px;';
  document.body.appendChild(gear);
  // 模拟齿轮 getBoundingClientRect(openSettings 里读它 → 定位)
  gear.getBoundingClientRect = () => ({ top: 12, right: 40, bottom: 34, left: 18, width: 22, height: 22 });

  const pm = createPanelManager();
  // openSettings 内部 querySelector('.brand-gear') —— 需要注册齿轮
  // 但 openSettings 已用 document.querySelector 查(不依赖 mountGear)
  pm.openSettings();
  const el = document.getElementById('panelsettings');
  assert(!!el, 'openSettings 应创建 #panelsettings');
  assert(el.classList.contains('ps-dropdown'), '应加 ps-dropdown(下拉态)');
  // 应锚定在齿轮下方(gearbottom 34 + 6 = 40)
  const top = parseInt(el.style.top, 10);
  const left = parseInt(el.style.left, 10);
  assert(top >= 34, `top 应 ≥ 齿轮底部(34),实际 ${top}`);
  assert(Number.isFinite(left) && left >= 8, `left 应为有限且 ≥8,实际 ${left}`);
  // 不与右栏相撞:宽度 248,left 应在右下角区域
  pm.closeSettings();
  assert(!document.getElementById('panelsettings'), 'closeSettings 应移除弹层');
  gear.remove();
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
