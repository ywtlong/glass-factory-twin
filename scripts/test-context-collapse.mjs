// 上下文过滤让位测试(V2-04):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:buildPanelCss 含 ctx-collapse 规则、setContext collapse 状态机、DOM 冒烟验证
// (collapse=true 时非相关面板加 ctx-collapse,keep 面板不加,回退/清除恢复)。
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
  assert(css.includes('.panel-card.ctx-collapse .panel-body{display:none!important;}'),
    '应含 ctx-collapse 收起 body 规则(真正让出空间)');
  assert(css.includes('.panel-card.ctx-dim'), '既有 ctx-dim 淡出规则不应破坏');
  assert(css.includes('.ctx-collapse-btn'), '上下文条应含"收边/恢复"切换按钮');
}

section('setContext collapse 状态机(node 无 DOM)');
{
  const pm = createPanelManager();
  const s0 = pm.snapshot();
  assert(s0.context === null, '初始应无上下文');

  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 切割机', keep: ['devicepanel'], collapse: true });
  const s1 = pm.snapshot();
  assert(s1.context && s1.context.collapse === true, 'collapse=true 应记录');
  assert(s1.context.keep.join(',') === 'devicepanel', 'keep 应保留');
  // 让位开启时,collapsedIds 应含非 keep 面板(收边让位)
  assert(Array.isArray(s1.collapsedIds), 'collapsedIds 应为数组');

  pm.setContext({ type: 'device', id: 'furnace', name: '钢化炉', keep: ['devicepanel', 'alarmpanel'] });
  const s2 = pm.snapshot();
  assert(s2.context.collapse === false, '默认 collapse=false');
  assert(s2.context.keep.length === 2, '多 keep 生效');

  pm.setContext({ type: 'device', id: 'furnace', name: '钢化炉', keep: [], collapse: true });
  const s3 = pm.snapshot();
  assert(s3.context.collapse === true, '单独 collapse 仍生效');

  pm.setContext(null);
  const s4 = pm.snapshot();
  assert(s4.context === null, '清除后应无上下文');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过) ----------
section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const pm = createPanelManager();
  const kpi = document.createElement('div'); kpi.id = 'kpipanel'; document.body.appendChild(kpi);
  const dev = document.createElement('div'); dev.id = 'devicepanel'; document.body.appendChild(dev);
  pm.wrapPanel(kpi, { id: 'kpipanel', title: 'KPI 指标' });
  pm.wrapPanel(dev, { id: 'devicepanel', title: '设备参数' });

  // collapse=true → 非相关面板加 ctx-collapse,keep 面板不加
  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 切割机', keep: ['devicepanel'], collapse: true });
  assert(kpi.classList.contains('ctx-collapse'), '非 keep 面板(开启让位)应加 ctx-collapse');
  assert(kpi.classList.contains('ctx-dim'), '非 keep 面板应同时加 ctx-dim');
  assert(!dev.classList.contains('ctx-collapse'), 'keep 面板不应加 ctx-collapse');
  const bar = document.getElementById('contextbar');
  assert(!!bar && bar.style.display === 'flex', '上下文条应显示');
  if (bar) {
    assert(!!bar.querySelector('.ctx-collapse-btn'), '上下文条应含收边按钮');
  }

  // 点击收边按钮 → 关闭让位
  if (bar) bar.querySelector('.ctx-collapse-btn').click();
  assert(!kpi.classList.contains('ctx-collapse'), '点击收边按钮后应移除 ctx-collapse');
  assert(kpi.classList.contains('ctx-dim'), 'ctx-dim 仍保留(淡出,不取消上下文)');

  // 清除 → 全部恢复
  if (bar) bar.querySelector('.ctx-clear').click();
  assert(!kpi.classList.contains('ctx-dim') && !kpi.classList.contains('ctx-collapse'),
    '清除后应全部恢复');
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
