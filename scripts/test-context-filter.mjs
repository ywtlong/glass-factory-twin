// 上下文过滤测试(U-11-03):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:buildPanelCss 含 ctx-dim/上下文条规则、setContext 状态机(设置/清除/keep)、
// snapshot.dimmedIds 与 context 字段、取消选中恢复。
import { buildPanelCss, createPanelManager } from '../src/ui/panel-manager.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM;createPanelManager 已 document 守卫) ----------
section('CSS 规则(buildPanelCss)');
{
  const css = buildPanelCss();
  assert(css.includes('.panel-card.ctx-dim{opacity:.14;pointer-events:none;'), '应含 ctx-dim 淡出规则(opacity + 禁交互)');
  assert(css.includes('#contextbar'), '应含上下文条样式');
  assert(css.includes('.ctx-tag') && css.includes('.ctx-clear'), '上下文条应含标签与清除按钮样式');
  assert(css.includes('.panel-card.panel-hidden{display:none !important;}'), '既有显隐规则不应破坏');
}

section('setContext 状态机(node 无 DOM)');
{
  const pm = createPanelManager();
  const s0 = pm.snapshot();
  assert(s0.context === null, '初始应无上下文');
  assert(s0.dimmedIds.length === 0, '初始应无淡出面板');

  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 玻璃切割机', keep: ['devicepanel'] });
  const s1 = pm.snapshot();
  assert(s1.context && s1.context.type === 'device', '应记录类型 device');
  assert(s1.context.id === 'cutting' && s1.context.name === 'CNC 玻璃切割机', '应记录设备 id/name');
  assert(s1.context.keep.join(',') === 'devicepanel', 'keep 应原样保留');
  assert(Array.isArray(s1.dimmedIds), 'dimmedIds 应为数组');

  pm.setContext({ type: 'device', id: 'furnace', name: '钢化炉', keep: ['devicepanel', 'alarmpanel'] });
  const s2 = pm.snapshot();
  assert(s2.context.id === 'furnace', '切换设备应更新上下文');
  assert(s2.context.keep.length === 2, '多 keep 应生效');

  pm.setContext(null);
  const s3 = pm.snapshot();
  assert(s3.context === null, '清除后应无上下文');
  assert(s3.dimmedIds.length === 0, '清除后应无淡出面板');

  pm.setContext({ type: 'device', id: '', name: '' });
  const s4 = pm.snapshot();
  assert(s4.context && s4.context.id === '' && s4.context.name === '', '空 name 应容错(不抛错)');
  pm.setContext(null);
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过,浏览器/自动化跑) ----------
section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const pm = createPanelManager();
  // 注册两个假面板根(模拟 kpipanel 与 devicepanel)
  const mk = (id) => {
    const el = document.createElement('div');
    el.id = id;
    document.body.appendChild(el);
    return el;
  };
  const kpi = mk('kpipanel');
  const dev = mk('devicepanel');
  pm.wrapPanel(kpi, { id: 'kpipanel', title: 'KPI 指标' });
  pm.wrapPanel(dev, { id: 'devicepanel', title: '设备参数' });

  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 玻璃切割机', keep: ['devicepanel'] });
  assert(kpi.classList.contains('ctx-dim'), '非 keep 面板应加 ctx-dim');
  assert(!dev.classList.contains('ctx-dim'), 'keep 面板不应加 ctx-dim');
  const bar = document.getElementById('contextbar');
  assert(!!bar && bar.style.display === 'flex', '上下文条应显示');
  if (bar) {
    const n = bar.querySelector('.ctx-name');
    assert(n && n.textContent === 'CNC 玻璃切割机', '上下文条应显示设备名');
    bar.querySelector('.ctx-clear').click();
  }
  assert(!kpi.classList.contains('ctx-dim') && !dev.classList.contains('ctx-dim'), '清除后应全部恢复');
  assert(pm.snapshot().context === null, '清除按钮应置空上下文');
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
