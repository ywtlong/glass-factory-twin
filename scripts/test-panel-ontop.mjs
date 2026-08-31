// 临时置顶锁定测试(V2-07):纯逻辑(node 零 DOM,零 THREE)。
// 覆盖:状态机 toggleOntop 锁定/重复取消/切换面板、z 递增、clearOntop 解锁、
// isLocked 判断、shouldToggleOntop 双击判定(单击 false/双击 true/跨面板/超时重置)、
// ontopSnapshot 归一字段、ontopClass 类名、buildOntopCss 关键类。
import {
  PANEL_ONTOP_LOCK_ESC,
  normalizeOntopState,
  toggleOntop,
  clearOntop,
  isLocked,
  ontopSnapshot,
  shouldToggleOntop,
  ontopClass,
  buildOntopCss,
} from '../src/ui/panel-ontop.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

section('常量(export)');
{
  assert(PANEL_ONTOP_LOCK_ESC === 'Escape', 'PANEL_ONTOP_LOCK_ESC 应为 Escape');
}

section('状态机:toggleOntop 锁定 / 取消 / 切换');
{
  const s0 = normalizeOntopState();
  assert(!s0.locked && s0.panelId === null && s0.z === 100, '初始态应为未锁定,z=100');

  // 锁定第一个面板
  const s1 = toggleOntop(s0, 'kpipanel');
  assert(s1.locked === true && s1.panelId === 'kpipanel' && s1.z === 101,
    '锁定 kpipanel → locked=true, z=101, panelId=kpipanel');

  // 重复点同一面板 → 取消锁定(点谁锁谁,再点取消)
  const s2 = toggleOntop(s1, 'kpipanel');
  assert(s2.locked === false && s2.panelId === null && s2.z === 101,
    '重复点同一面板 → 取消锁定,panelId=null, z 保留 101');

  // 从空态再锁定
  const s3 = toggleOntop(s2, 'alarmpanel');
  assert(s3.locked === true && s3.panelId === 'alarmpanel' && s3.z === 102,
    '锁定 alarmpanel → z=102(在 101 基数上继续递增)');

  // 切换锁定到另一面板(旧面板解锁,z 继续递增)
  const s4 = toggleOntop(s3, 'devicepanel');
  assert(s4.locked === true && s4.panelId === 'devicepanel' && s4.z === 103,
    '切换锁定到 devicepanel → z 继续递增到 103');
}

section('状态机:z 递增单调');
{
  let st = normalizeOntopState();
  let lastZ = st.z;
  let monotonic = true;
  const ids = ['a', 'b', 'c', 'd'];
  for (const id of ids) {
    st = toggleOntop(st, id);
    if (st.z <= lastZ) monotonic = false;
    lastZ = st.z;
  }
  assert(monotonic, '连续锁定不同面板,z 应单调递增');
  assert(st.z === 104, `循环后 z 应为 104,实际 ${st.z}`);
}

section('clearOntop 解锁清空');
{
  const locked = toggleOntop(normalizeOntopState(), 'kpipanel');
  assert(isLocked(locked, 'kpipanel'), '锁定后 isLocked 应为 true');
  const cleared = clearOntop(locked);
  assert(cleared.locked === false && cleared.panelId === null, 'clearOntop 应解锁清空 panelId');
  assert(cleared.z === locked.z, 'clearOntop 应保留当前 z(作下次递增基数)');
  assert(isLocked(cleared, 'kpipanel') === false, 'clearOntop 后 isLocked 应 false');
}

section('isLocked 判断');
{
  const st = toggleOntop(normalizeOntopState(), 'energy-panel');
  assert(isLocked(st, 'energy-panel') === true, '锁定面板 isLocked true');
  assert(isLocked(st, 'other') === false, '非锁定面板 isLocked false');
  assert(isLocked(st, null) === false, 'null 面板 isLocked false');
  assert(isLocked(clearOntop(st), 'energy-panel') === false, '解锁后 isLocked false');
}

section('shouldToggleOntop 双击判定(防误操作)');
{
  const t0 = 1000;
  // 单击(首个点击,无上次)→ false
  assert(shouldToggleOntop({ panelId: 'p', at: t0 }) === false, '单击(无上次点击)→ false');
  assert(shouldToggleOntop(null) === false, 'null 输入 → false');
  // 双击:同面板 300ms 内 → true
  assert(shouldToggleOntop({ panelId: 'p', at: t0, prevPanelId: 'p', prevAt: t0 - 120 }) === true,
    '同面板 120ms 内二次点击 → true(双击)');
  // 恰好在边界 300ms → true
  assert(shouldToggleOntop({ panelId: 'p', at: t0, prevPanelId: 'p', prevAt: t0 - 300 }) === true,
    '间隔恰为 300ms → true(边界含)');
  // 超时重置:超过 300ms → false(两次独立单击)
  assert(shouldToggleOntop({ panelId: 'p', at: t0, prevPanelId: 'p', prevAt: t0 - 301 }) === false,
    '间隔 301ms → false(超时重置,算两次单击)');
  // 跨面板 → false
  assert(shouldToggleOntop({ panelId: 'p', at: t0, prevPanelId: 'q', prevAt: t0 - 100 }) === false,
    '跨面板 → false');
  // 自定义窗口时间
  assert(shouldToggleOntop({ panelId: 'p', at: t0, prevPanelId: 'p', prevAt: t0 - 500 }, 600) === true,
    '自定义 dblMs=600 → 500ms 内仍算双击');
  assert(shouldToggleOntop({ panelId: 'p', at: t0, prevPanelId: 'p', prevAt: 0, at: t0 }) === false,
    '点按时间乱序(非法)→ false');
}

section('ontopSnapshot 归一字段');
{
  const snap = ontopSnapshot(normalizeOntopState());
  assert(snap.locked === false && snap.panelId === null, '初始快照应未锁定');
  const locked = toggleOntop(normalizeOntopState(), 'linepanel');
  const snap2 = ontopSnapshot(locked);
  assert(snap2.locked === true && snap2.panelId === 'linepanel' && snap2.z === locked.z,
    '锁定后快照字段正确(locked/panelId/z)');
  const clearSnap = ontopSnapshot(clearOntop(locked));
  assert(clearSnap.locked === false && clearSnap.panelId === null, '解锁后快照应清空 panelId');
}

section('ontopClass 类名 + buildOntopCss 样式');
{
  assert(ontopClass(true) === 'panel-ontop', '锁定 → panel-ontop 类');
  assert(ontopClass(false) === '', '未锁定 → 空类名');
  const css = buildOntopCss();
  assert(css.includes('.panel-card.panel-ontop'), '应含置顶锁定核心类 .panel-card.panel-ontop');
  assert(css.includes('outline') || css.includes('border'), '应含高亮描边/边框');
  assert(css.includes('var(--scada-cyan)'), '应含 SCADA 青色高亮');
  assert(css.includes('.panel-ontop .panel-title'), '应含标题高亮选择器');
  assert(css.includes('.panel-head'), '应含头部高亮选择器');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
