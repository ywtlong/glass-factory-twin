// 展厅模式测试(U-11-01):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:配置归一、CSS 净屏规则(隐藏列表/把手/光标)、enter/exit/toggle 状态机、snapshot。
import {
  buildShowroomCss, normalizeShowroomSettings, createShowroomMode,
} from '../src/ui/showroom-mode.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('配置归一');
{
  const s0 = normalizeShowroomSettings({});
  assert(s0.enabled === true, '默认应启用');
  assert(s0.key === 'X', `默认键应为 X,实际 ${s0.key}`);
  assert(s0.roots.length >= 15, `默认隐藏列表应 ≥15 个 id,实际 ${s0.roots.length}`);
  const s1 = normalizeShowroomSettings({ key: 'x', enabled: false, roots: ['a', 'b', '', null, 3] });
  assert(s1.key === 'X', '小写 x 应规范为大写 X');
  assert(s1.enabled === false, 'enabled:false 应生效');
  assert(s1.roots.join(',') === 'a,b', 'roots 应过滤空值/非字符串');
  const s2 = normalizeShowroomSettings({ key: 'Enter' });
  assert(s2.key === 'X', '多字符键应回退默认 X');
}

section('CSS 净屏规则');
{
  const css = buildShowroomCss(['brandbar', 'leftrail', 'rightrail']);
  assert(css.includes('body.showroom #brandbar, body.showroom #leftrail, body.showroom #rightrail{display:none!important;}'),
    '应生成逐 id 隐藏规则(display:none!important)');
  assert(css.includes('#showroom-handle'), '应含屏角把手样式');
  assert(css.includes('body.showroom #showroom-handle{display:block;}'), '净屏时把手应可见');
  assert(css.includes('body.showroom #app canvas{cursor:none;}'), '净屏时应隐藏光标');
  const empty = buildShowroomCss([]);
  assert(!empty.includes('display:none!important'), '空列表不应生成隐藏规则');
  assert(empty.includes('#showroom-handle'), '空列表仍应含把手/光标规则');
}

section('工厂状态机(node 无 DOM)');
{
  const sm = createShowroomMode({ settings: { enabled: true, key: 'X' } });
  assert(sm.snapshot().visible === false, '初始应非净屏');
  assert(sm.enter() === true, 'enter 应返回 true');
  assert(sm.snapshot().visible === true, 'enter 后应净屏');
  assert(sm.snapshot().hiddenIds.length > 0, '净屏时应列出全部隐藏 id');
  assert(sm.snapshot().handleVisible === true && sm.snapshot().cursorHidden === true, '净屏时应显示把手并隐藏光标');
  assert(sm.exit() === true, 'exit 应返回 true');
  assert(sm.snapshot().visible === false, 'exit 后应恢复');
  assert(sm.snapshot().hiddenIds.length === 0, '恢复后应无隐藏 id');
  assert(sm.exit() === false, '重复 exit 应返回 false(幂等)');
  assert(sm.toggle() === true && sm.snapshot().visible === true, 'toggle 应进入净屏');
  assert(sm.toggle() === true && sm.snapshot().visible === false, '再次 toggle 应退出');
  const off = createShowroomMode({ settings: { enabled: false } });
  assert(off.enter() === false, '总开关关时 enter 应拒绝');
  assert(off.snapshot().visible === false, '总开关关时不应净屏');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过,浏览器/自动化跑) ----------
section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const sm = createShowroomMode({ settings: { enabled: true, key: 'X', roots: ['brandbar', 'leftrail'] } });
  assert(!!document.getElementById('showroom-mode-css'), '样式应注入');
  sm.enter();
  assert(document.body.classList.contains('showroom'), 'enter 应加 body.showroom 类');
  assert(document.getElementById('showroom-handle').style.display === 'block', '把手应可见');
  const handle = document.getElementById('showroom-handle');
  if (handle) { handle.click(); }
  assert(!document.body.classList.contains('showroom'), '点击把手应退出净屏');
  assert(sm.snapshot().visible === false, '点击把手后状态应恢复');
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
