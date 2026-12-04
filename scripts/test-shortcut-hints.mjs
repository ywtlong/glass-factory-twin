// T-071 快捷键与鼠标提示冒烟测试:纯逻辑部分(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:normalizeKey 按键规范化 / resolveShortcut 键位解析 / normalizeKeyhintSettings
//       部分覆盖合并 / buildHelpSections 帮助内容归集 / KEYHINTS 配置自洽(键位唯一、
//       动作名齐备、view 与 VIEWPRESETS 对齐)/ 模块 node 导入安全(工厂顶层不触碰 DOM)。
import { KEYHINTS, VIEWPRESETS } from '../src/config/factory-layout.js';
import {
  normalizeKey, resolveShortcut, normalizeKeyhintSettings,
  buildHelpSections, createShortcutHints,
} from '../src/ui/shortcut-hints.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; }
  else { fail++; console.error(`  ✗ ${name}`); }
};

console.log('① normalizeKey:按键规范名(空格/Esc/单字符大写/其余原样)');
{
  ok(normalizeKey(' ') === 'Space', `' ' → Space(实际 ${normalizeKey(' ')})`);
  ok(normalizeKey('Space') === 'Space', 'Space → Space');
  ok(normalizeKey('spacebar') === 'Space', `spacebar → Space(实际 ${normalizeKey('spacebar')})`);
  ok(normalizeKey('Escape') === 'Esc', `Escape → Esc(实际 ${normalizeKey('Escape')})`);
  ok(normalizeKey('escape') === 'Esc', `escape → Esc(实际 ${normalizeKey('escape')})`);
  ok(normalizeKey('Esc') === 'Esc', 'Esc → Esc');
  ok(normalizeKey('r') === 'R', `r → R(实际 ${normalizeKey('r')})`);
  ok(normalizeKey('1') === '1', '1 → 1');
  ok(normalizeKey('ArrowLeft') === 'ArrowLeft', 'ArrowLeft 原样');
  ok(normalizeKey('') === '' && normalizeKey(null) === '', '空值 → 空串');
}

console.log('② resolveShortcut:键位 → 快捷键条目(KEYHINTS 真实配置)');
{
  ok(resolveShortcut(KEYHINTS, ' ').act === 'toggle', `空格 → toggle(实际 ${resolveShortcut(KEYHINTS, ' ').act})`);
  ok(resolveShortcut(KEYHINTS, 'r').act === 'reset', 'R → reset');
  ok(resolveShortcut(KEYHINTS, 'e').act === 'tour', 'E → tour');
  ok(resolveShortcut(KEYHINTS, 'q').act === 'script', 'Q → script');
  ok(resolveShortcut(KEYHINTS, '1').view === 'overview', `1 → view=overview(实际 ${resolveShortcut(KEYHINTS, '1').view})`);
  ok(resolveShortcut(KEYHINTS, '2').view === 'line' && resolveShortcut(KEYHINTS, '3').view === 'detail' && resolveShortcut(KEYHINTS, '4').view === 'cockpit', '2/3/4 → line/detail/cockpit');
  ok(resolveShortcut(KEYHINTS, 'h').act === 'help', 'H → help');
  ok(resolveShortcut(KEYHINTS, 'Escape').act === 'help', `Esc → help(实际 ${resolveShortcut(KEYHINTS, 'Escape').act})`);
  ok(resolveShortcut(KEYHINTS, 'n').builtin === true, 'N → builtin(既有快捷键,仅帮助归集)');
  ok(resolveShortcut(KEYHINTS, 'p').builtin === true && resolveShortcut(KEYHINTS, 'f').builtin === true, 'P/F → builtin');
  ok(resolveShortcut(KEYHINTS, 'x').act === 'showroom', 'X → showroom');
  ok(resolveShortcut(KEYHINTS, 'g').act === 'follow', 'G → follow');
  ok(resolveShortcut(KEYHINTS, 'k').act === 'furnaceLift', 'K → furnaceLift');
  ok(resolveShortcut(KEYHINTS, 'u').act === 'screenmark', 'U → screenmark');
  ok(resolveShortcut(KEYHINTS, '') === null, '空键 → null');
  ok(resolveShortcut(KEYHINTS, 'ArrowLeft') === null, '方向键不注册 → null');
}

console.log('③ normalizeKeyhintSettings:部分覆盖合并(默认值兜底)');
{
  const s = normalizeKeyhintSettings({ bar: { text: '测试提示' } });
  ok(s.enabled === true, '未传 enabled → 默认 true');
  ok(s.bar.text === '测试提示', 'bar.text 覆盖生效');
  ok(s.help.title === '操作指南', `help.title 默认兜底(实际 ${s.help.title})`);
  ok(Array.isArray(s.help.mouse) && s.help.mouse.length === 0, 'help.mouse 默认空数组');
  ok(Array.isArray(s.shortcuts) && s.shortcuts.length === 0, 'shortcuts 默认空数组');
  const s2 = normalizeKeyhintSettings({ enabled: false, help: { title: '帮助' }, shortcuts: [{ key: 'R', act: 'reset', desc: '重置' }] });
  ok(s2.enabled === false && s2.help.title === '帮助', '多字段覆盖生效');
  ok(s2.shortcuts.length === 1 && s2.shortcuts[0].desc === '重置', 'shortcuts 覆盖生效');
  ok(!Array.isArray(s2.bar) && s2.bar.enabled === true, 'bar 结构完整(bar.enabled 默认 true)');
  ok(s.shortcuts !== s2.shortcuts, '两次调用返回独立数组(无共享引用)');
}

console.log('④ buildHelpSections:帮助浮层内容归集(先操作后效果,标题/鼠标/键位)');
{
  const h = buildHelpSections(KEYHINTS);
  ok(h.title === '操作指南', `标题(实际 ${h.title})`);
  ok(Array.isArray(h.mouse) && h.mouse.length === 10, `鼠标操作 10 条(实际 ${h.mouse.length})`); // T-104 补 3 条(◀▶/全屏/音效) + T-126 补 1 条(悬停环境设备名称牌) + T-147 补 1 条(3D ID 标签) + T-148 补 1 条(温湿度屏)
  ok(h.mouse[0].includes('旋转') && h.mouse[2].includes('缩放'), '鼠标操作含旋转/缩放说明');
  ok(h.shortcuts.length === KEYHINTS.shortcuts.length, `全部快捷键归集(${h.shortcuts.length})`);
  const builtinStart = h.shortcuts.findIndex((e) => e.builtin);
  ok(h.shortcuts.slice(0, builtinStart).every((e) => !e.builtin), '基础操作/多视角/演示辅助项均为非 builtin');
  ok(h.shortcuts[0].act === 'toggle' && h.shortcuts[0].label === '空格', '首项=空格 播放/暂停');
  ok(h.shortcuts.slice(builtinStart).every((e) => e.builtin), `后 ${h.shortcuts.length - builtinStart} 项为既有效果键(builtin)`);
  ok(h.shortcuts.every((e) => e.desc && e.desc.length > 0), '每项均有中文说明');
}

console.log('⑤ KEYHINTS 配置自洽:键位唯一 / 动作名齐备 / view 与 VIEWPRESETS 对齐');
{
  const keys = KEYHINTS.shortcuts.map((e) => normalizeKey(e.key));
  ok(new Set(keys).size === keys.length, `快捷键无重复(${keys.length} 项)`);
  const acts = KEYHINTS.shortcuts.filter((e) => !e.builtin && !e.view).map((e) => e.act);
  const known = ['toggle', 'reset', 'tour', 'follow', 'script', 'screenmark', 'showroom', 'furnaceLift', 'edgeLineLift', 'autoclaveDoor', 'help'];
  ok(acts.every((a) => known.includes(a)), `动作名均在约定集合内(${acts.join(',')})`);
  const views = KEYHINTS.shortcuts.filter((e) => e.view).map((e) => e.view);
  const presetIds = VIEWPRESETS.presets.map((p) => p.id);
  ok(views.length === 7 && views.every((v) => presetIds.includes(v)), `view 与 VIEWPRESETS 对齐(${views.join(',')} vs ${presetIds.join(',')})`);
  ok(KEYHINTS.shortcuts.filter((e) => e.view).length === VIEWPRESETS.presets.length, '数字键数 = 预设数(1-7 ↔ 七个机位)');
  ok(KEYHINTS.bar.text.includes('H'), `提示条含 H 入口(实际 ${KEYHINTS.bar.text.slice(0, 24)}…)`);
  ok(typeof KEYHINTS.bar.fadedOpacity === 'number' && KEYHINTS.bar.fadedOpacity >= 0 && KEYHINTS.bar.fadedOpacity <= 1, '淡隐透明度在 [0,1]');
}

console.log('⑥ 模块 node 导入安全:工厂顶层不触碰 DOM(import 不抛错即证)');
{
  ok(typeof createShortcutHints === 'function', 'createShortcutHints 导出为函数(浏览器装配,node 不调用)');
  ok(typeof normalizeKey === 'function' && typeof resolveShortcut === 'function' && typeof buildHelpSections === 'function', '纯函数导出齐备');
}

console.log(`\nT-071 shortcut-hints 冒烟:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
