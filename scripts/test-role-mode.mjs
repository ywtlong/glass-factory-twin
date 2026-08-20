// 角色模式测试(U-11-07):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:ROLE_PRESETS 完整性(含 8 角色语义)、buildRolePickerCss、setRole 状态机
// (过滤/恢复/叠加上下文)、snapshot.role。
import { ROLE_PRESETS, buildPanelCss, createPanelManager } from '../src/ui/panel-manager.js';
import { buildRolePickerCss } from '../src/ui/brand-bar.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('角色预设完整性');
{
  assert(ROLE_PRESETS.length >= 6, `应 ≥6 个角色预设,实际 ${ROLE_PRESETS.length}`);
  const ids = ROLE_PRESETS.map((r) => r.id);
  assert(new Set(ids).size === ids.length, '角色 id 应唯一');
  assert(ids.includes('all') && ids.includes('director') && ids.includes('production') &&
    ids.includes('engineer') && ids.includes('quality') && ids.includes('logistics'),
    '应含演示/厂长/生产主管/设备工程师/质检/仓库物流');
  const director = ROLE_PRESETS.find((r) => r.id === 'director');
  assert(director.show.includes('kpipanel') && director.show.includes('alarmpanel'), '厂长应看 KPI/报警');
  const engineer = ROLE_PRESETS.find((r) => r.id === 'engineer');
  assert(engineer.show.includes('devicepanel') && engineer.show.includes('temppanel'), '设备工程师应看设备/温度');
  const all = ROLE_PRESETS.find((r) => r.id === 'all');
  assert(all.show === null, '演示模式 show 应为 null(全部显示)');
}

section('CSS 规则');
{
  const css = buildPanelCss();
  assert(css.includes('.panel-card.role-hide{display:none !important;}'), '面板 CSS 应含 role-hide 隐藏规则');
  const rcss = buildRolePickerCss();
  assert(rcss.includes('#brandrole'), '角色徽标样式');
  assert(rcss.includes('#rolepicker.open{display:block;}'), '下拉展开样式');
  assert(rcss.includes('.role-item.on b{color:var(--scada-cyan);}'), '当前角色高亮样式');
}

section('setRole 状态机(node 无 DOM)');
{
  const pm = createPanelManager();
  const s0 = pm.snapshot();
  assert(s0.role === null, '初始无角色');
  assert(pm.setRole('all') === true, '演示模式应返回 true');
  assert(pm.snapshot().role === null, '演示模式(show:null)应视为无过滤');
  assert(pm.setRole('engineer') === true, '设备工程师应返回 true');
  const s1 = pm.snapshot();
  assert(s1.role && s1.role.id === 'engineer', '应记录角色 id');
  assert(s1.role.show.length >= 3, '角色应含 show 列表');
  assert(Array.isArray(s1.roleHiddenIds), 'roleHiddenIds 应为数组');
  assert(pm.setRole('nonexistent') === false, '未知角色应返回 false');
  assert(pm.snapshot().role === null, '未知角色应视为无过滤');
  assert(pm.setRole(null) === false && pm.snapshot().role === null, 'null 应无过滤');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过,浏览器/自动化跑) ----------
section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const pm = createPanelManager();
  const mk = (id) => {
    const el = document.createElement('div');
    el.id = id;
    document.body.appendChild(el);
    return el;
  };
  const kpi = mk('kpipanel');
  const dev = mk('devicepanel');
  const en = mk('energypanel');
  pm.wrapPanel(kpi, { id: 'kpipanel', title: 'KPI 指标' });
  pm.wrapPanel(dev, { id: 'devicepanel', title: '设备参数' });
  pm.wrapPanel(en, { id: 'energypanel', title: '能耗分析' });

  pm.setRole('engineer'); // 设备工程师:devicepanel 可见,kpi/energy 隐藏
  assert(!dev.classList.contains('role-hide'), '角色 show 面板不应隐藏');
  assert(kpi.classList.contains('role-hide') && en.classList.contains('role-hide'), '非角色面板应隐藏');
  assert(pm.snapshot().role.id === 'engineer', 'DOM 下角色已记录');

  // 与上下文过滤叠加:setContext 淡化 + setRole 隐藏互不干扰
  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 切割机', keep: ['devicepanel'] });
  pm.setRole('quality'); // 质检:kpipanel 隐藏 + 淡化叠加
  assert(kpi.classList.contains('role-hide') && kpi.classList.contains('ctx-dim'), '隐藏与淡化应叠加');
  pm.setContext(null);
  pm.setRole(null);
  assert(!kpi.classList.contains('role-hide') && !kpi.classList.contains('ctx-dim'), '清除后全部恢复');
  [kpi, dev, en].forEach((el) => el.remove());
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
