// V2-05 模式指示器测试(纯逻辑,node 零 DOM):零 THREE / 零 DOM 依赖即运行。
// 覆盖:MODE 三态完整性、MODE_META 语义(中文文本/色调/描述)、normalizeMode 归一+非法回退、
//       buildModeHtml 含模式文本(监控/仿真/巡检)、buildModeCss 含关键类、
//       createModeIndicator 状态机(setMode/getMode/snapshot)、
//       二次确认(requestMode 未 confirm 不生效 / confirm 后生效 / cancelMode 丢弃 / 冗余确认无效)、
//       setMode 直接落地不经确认、默认模式 simulation。
import {
  MODE,
  DEFAULT_MODE,
  MODE_META,
  normalizeMode,
  modeMeta,
  modeLabel,
  buildModeCss,
  buildModeHtml,
  createModeIndicator,
} from '../src/ui/mode-indicator.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

section('MODE 常量三态 + 默认');
{
  assert(Object.keys(MODE).length === 3, `MODE 应恰有 3 个键,实际 ${Object.keys(MODE).length}`);
  assert(MODE.SURVEILLANCE === 'monitor', 'SURVEILLANCE=monitor');
  assert(MODE.SIMULATION === 'simulation', 'SIMULATION=simulation');
  assert(MODE.INSPECTION === 'inspection', 'INSPECTION=inspection');
  assert(DEFAULT_MODE === 'simulation', '默认模式 simulation(3D 演示默认仿真)');
  assert(Object.isFrozen(MODE), 'MODE 应冻结(防误改)');
  assert(Object.isFrozen(MODE_META), 'MODE_META 应冻结');
}

section('MODE_META 语义(仅数据层)');
{
  assert(modeLabel('monitor') === '监控', 'monitor 中文应为 监控');
  assert(modeLabel('simulation') === '仿真', 'simulation 中文应为 仿真');
  assert(modeLabel('inspection') === '巡检', 'inspection 中文应为 巡检');
  assert(MODE_META.monitor.desc === '实时数据' && MODE_META.monitor.tone === '高级灰', 'monitor=实时数据/高级灰');
  assert(MODE_META.simulation.desc === '演示数据' && MODE_META.simulation.tone === '高亮', 'simulation=演示数据/高亮');
  assert(MODE_META.inspection.desc === '巡视动画', 'inspection=巡视动画');
  // 三模式元数据完备(id/label/tag/desc/tone/color)
  ['monitor', 'simulation', 'inspection'].forEach((id) => {
    const m = MODE_META[id];
    assert(m && m.id === id && m.label && m.tag && m.desc && m.tone && m.color,
      `MODE_META[${id}] 字段齐备(id/label/tag/desc/tone/color)`);
  });
}

section('normalizeMode 归一 + 非法回退');
{
  assert(normalizeMode('monitor') === 'monitor', 'monitor 原样归一');
  assert(normalizeMode('simulation') === 'simulation', 'simulation 原样归一');
  assert(normalizeMode('inspection') === 'inspection', 'inspection 原样归一');
  assert(normalizeMode('bogus') === 'simulation', '非法串 → 回退 simulation');
  assert(normalizeMode('') === 'simulation', '空串 → 回退 simulation');
  assert(normalizeMode(null) === 'simulation', 'null → 回退 simulation');
  assert(normalizeMode(undefined) === 'simulation', 'undefined → 回退 simulation');
  assert(normalizeMode(123) === 'simulation', '数字 → 回退 simulation');
  assert(normalizeMode('MONITOR') === 'simulation', '大小写敏感(大写非法)。MONITOR → simulation');
  assert(modeMeta('xxx').label === '仿真', 'modeMeta 非法 → 默认模式语义');
}

section('buildModeHtml:含模式文本(监控/仿真/巡检)');
{
  let html = buildModeHtml('simulation');
  assert(html.includes('id="modeindicator"'), '包含根 #modeindicator');
  assert(html.includes('data-mode="simulation"'), '默认 data-mode=simulation');
  assert(html.includes('仿真'), '仿真模式含文本「仿真」');
  // 下拉完整包含三种模式文本
  html = buildModeHtml('monitor');
  assert(html.includes('监控') && html.includes('仿真') && html.includes('巡检'),
    '下拉含全部三模式文本(监控/仿真/巡检)');
  assert(html.includes('data-mode="monitor"'), 'monitor 模式 data-mode 正确');
  assert(html.includes('mode-item on') && html.includes('data-mode="monitor"'),
    '当前模式高亮(mode-item on)');
  assert(html.includes('modebtn') && html.includes('modepicker'), '徽标按钮 + 下拉容器齐备');
  assert(html.includes('需二次确认'), '按钮 title 声明需二次确认');
  // 非法 mode → html 归一为 simulation
  const hDefault = buildModeHtml('bogus');
  assert(hDefault.includes('data-mode="simulation"') && hDefault.includes('仿真'),
    'buildModeHtml 非法 mode → 归一为 simulation');
  assert(hDefault.includes('id="modepicker"'), '下拉容器在位');
}

section('buildModeCss:关键类');
{
  const css = buildModeCss();
  assert(typeof css === 'string' && css.length > 100, 'CSS 为非空文本');
  assert(css.includes('#modeindicator'), '含 #modeindicator 根样式');
  assert(css.includes('#modebtn'), '含 #modebtn 徽标样式');
  assert(css.includes('#modepicker.open{display:block;}'), '含下拉展开类');
  assert(css.includes('.mode-item.on'), '含当前模式高亮类');
  assert(css.includes('mode-pending-flash'), '含待确认闪烁动画');
  assert(css.includes('data-mode="monitor"') || css.includes('monitor'), '含 monitor 色调规则');
  assert(css.includes('simulation') && css.includes('inspection'), '含三模式色调规则');
}

section('createModeIndicator 状态机(node 无 DOM)');
{
  const ind = createModeIndicator();
  assert(ind.root === null, 'node 无 document → root 为 null');
  assert(typeof ind.setMode === 'function' && typeof ind.confirmMode === 'function' &&
    typeof ind.requestMode === 'function' && typeof ind.cancelMode === 'function' &&
    typeof ind.getMode === 'function' && typeof ind.snapshot === 'function',
    '工厂方法齐备(setMode/requestMode/confirmMode/cancelMode/getMode/snapshot)');

  // 初始状态
  let s = ind.snapshot();
  assert(s.currentMode === 'simulation', '初始模式 = simulation(默认)');
  assert(s.modeLabel === '仿真', '初始中文文本 = 仿真');
  assert(s.pendingMode === null && s.confirmed === true && s.awaitingConfirm === false,
    '初始无待确认(pending=null / confirmed)');

  // setMode 直接落地(不经确认)
  ind.setMode('monitor');
  assert(ind.getMode() === 'monitor', 'setMode 直接落地 monitor');
  s = ind.snapshot();
  assert(s.modeLabel === '监控' && s.meta.tone === '高级灰', 'setMode 后文本/色调语义更新');

  // setMode 非法值 → 归一
  ind.setMode('bogus');
  assert(ind.getMode() === 'simulation', 'setMode 非法 → 归一 simulation');

  // getMode 与 snapshot.currentMode 一致
  ind.setMode('inspection');
  assert(ind.getMode() === ind.snapshot().currentMode, 'getMode 与 snapshot.currentMode 一致');
}

section('二次确认:未 confirm 不生效 / confirm 后生效 / cancel 丢弃 / 冗余确认无效');
{
  const ind = createModeIndicator({ mode: 'simulation' });

  // requestMode 请求但不 confirm → 不生效
  const requested = ind.requestMode('monitor');
  assert(requested === true, 'requestMode 应返回 true(已请求)');
  let s = ind.snapshot();
  assert(s.currentMode === 'simulation', 'requestMode 后当前模式仍 simulation(未确认不生效)');
  assert(s.pendingMode === 'monitor', 'pending 记录 monitor');
  assert(s.awaitingConfirm === true && s.confirmed === false, '处于待确认状态');

  // confirmMode 提交 → 生效
  const applied = ind.confirmMode();
  assert(applied === true, 'confirmMode 返回 true(已生效)');
  s = ind.snapshot();
  assert(s.currentMode === 'monitor', 'confirm 后当前模式变 monitor');
  assert(s.modeLabel === '监控', 'confirm 后中文文本 = 监控');
  assert(s.pendingMode === null && s.awaitingConfirm === false && s.confirmed === true,
    'confirm 后无待确认');

  // 请求又取消 → 丢弃
  ind.requestMode('inspection');
  assert(ind.snapshot().awaitingConfirm === true, '再次请求 → 待确认');
  const cancelled = ind.cancelMode();
  assert(cancelled === true, 'cancelMode 返回 true(有可丢弃的 pending)');
  s = ind.snapshot();
  assert(s.currentMode === 'monitor' && s.pendingMode === null, 'cancel 后保持当前 + 无待确认');

  // 冗余确认(pending 为空)无效
  assert(ind.confirmMode() === false, '无 pending 时 confirmMode 无效(返回 false)');
  assert(ind.getMode() === 'monitor', '冗余确认不改变当前模式');

  // 请求当前模式 → 视为无效,清 pending
  const reqCur = ind.requestMode('monitor');
  assert(reqCur === false, '请求当前模式返回 false');
  assert(ind.snapshot().awaitingConfirm === false, '请求当前模式不进入待确认');

  // cancel 无 pending → false
  assert(ind.cancelMode() === false, '无 pending 时 cancelMode 返回 false');
}

section('onSelect 回调(请求切换时触发,confirm 由上层调用)');
{
  let selected = null;
  const ind = createModeIndicator({ mode: 'simulation', onSelect: (m) => { selected = m; } });
  ind.requestMode('inspection');
  assert(selected === 'inspection', 'requestMode 触发 onSelect(inspection)');
  assert(ind.snapshot().currentMode === 'simulation', 'onSelect 仅告知,当前未变');
  ind.confirmMode();
  assert(ind.getMode() === 'inspection', '上层 confirmMode 后生效');
  assert(selected === 'inspection', 'confirm 不重复触发 onSelect');
}

section('buildModeCss 幂等 + 组合子(品牌栏同风格)');
{
  const a = buildModeCss();
  const b = buildModeCss();
  assert(a === b, 'buildModeCss 幂等(纯函数)');
  assert(buildModeHtml('simulation') === buildModeHtml('simulation'), 'buildModeHtml 幂等');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
