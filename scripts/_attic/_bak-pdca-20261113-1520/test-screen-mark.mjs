// T-073 截图/演示帧标记辅助冒烟测试:纯逻辑部分(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:normalizeScreenmarkSettings 部分覆盖合并 / collectUiRoots 按 id 收集(假 doc,
//       未挂载跳过)/ applyUiVisible 隐藏缓存 + 恢复写回语义(幂等/数量一致)/
//       buildMarkText 标记文本(showClock 开关/无效时间兜底)/
//       SCREENMARK 配置自洽(roots 覆盖全 UI id、key 与 KEYHINTS 不冲突、文案中文)/
//       KEYHINTS 键位表含 U 条目(帮助浮层归集,快捷键体系闭环)。
import { SCREENMARK, KEYHINTS } from '../src/config/factory-layout.js';
import {
  normalizeScreenmarkSettings, collectUiRoots, applyUiVisible, buildMarkText,
  createScreenMark,
} from '../src/ui/screen-mark.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; }
  else { fail++; console.error(`  ✗ ${name}`); }
};

console.log('① normalizeScreenmarkSettings:部分覆盖合并(默认值兜底)');
{
  const s = normalizeScreenmarkSettings({});
  ok(s.enabled === true, '未传 enabled → 默认 true');
  ok(s.key === 'U', `key 默认兜底(实际 ${s.key})`);
  ok(Array.isArray(s.roots) && s.roots.length === 0, 'roots 默认空数组');
  ok(s.mark.enabled === true && s.mark.showClock === true, 'mark 默认开 + 显示时钟');
  ok(s.cleanParam === 'clean', `cleanParam 默认兜底(实际 ${s.cleanParam})`);
  const s2 = normalizeScreenmarkSettings({ enabled: false, key: 'C', roots: ['kpipanel', 'clockbar'], mark: { enabled: false, text: '录制中', showClock: false } });
  ok(s2.enabled === false && s2.key === 'C', 'enabled/key 覆盖生效');
  ok(s2.roots.length === 2 && s2.roots[1] === 'clockbar', 'roots 覆盖生效(字符串化)');
  ok(s2.mark.enabled === false && s2.mark.text === '录制中' && s2.mark.showClock === false, 'mark 多字段覆盖生效');
  ok(s.roots !== s2.roots, '两次调用返回独立数组(无共享引用)');
  const s3 = normalizeScreenmarkSettings(null);
  ok(s3.enabled === true && s3.key === 'U', '空参数 → 全默认(不抛错)');
}

console.log('② collectUiRoots:按 id 收集(假 doc,未挂载跳过)');
{
  // 假 doc:只有白名单内的 id 有元素(模拟"引导层未创建"等未挂载场景)
  const existing = new Set(['kpipanel', 'clockbar']);
  const doc = { getElementById: (id) => (existing.has(id) ? { __id: id, style: {} } : null) };
  const roots = collectUiRoots(doc, ['kpipanel', 'clockbar', 'nope']);
  ok(roots.length === 2, `只收集挂载的 id(实际 ${roots.length})`);
  ok(roots[0].id === 'kpipanel' && roots[1].id === 'clockbar', '顺序与 id 表一致');
  ok(collectUiRoots(null, ['a']).length === 0, 'doc=null → 空(不抛错)');
  ok(collectUiRoots({}, ['a']).length === 0, '无 getElementById → 空(不抛错)');
  ok(collectUiRoots(doc, []).length === 0, '空 id 表 → 空');
}

console.log('③ applyUiVisible:隐藏缓存 + 恢复写回(幂等/数量一致)');
{
  const els = {
    a: { style: { display: '' } },
    b: { style: { display: 'block' } },
  };
  const doc = { getElementById: (id) => els[id] || null };
  const roots = collectUiRoots(doc, ['a', 'b']);
  const cache = new Map();
  ok(applyUiVisible(roots, true, cache) === 2, '隐藏 2 个元素');
  ok(els.a.style.display === 'none' && els.b.style.display === 'none', '隐藏后均为 none');
  ok(cache.get('a') === '' && cache.get('b') === 'block', '缓存原 display(空串=a 未显式设置)');
  ok(applyUiVisible(roots, true, cache) === 2, '重复隐藏幂等(缓存不覆盖,数量一致)');
  ok(cache.size === 2, '重复隐藏不膨胀缓存');
  ok(applyUiVisible(roots, false, cache) === 2, '恢复 2 个元素');
  ok(els.a.style.display === '' && els.b.style.display === 'block', '恢复写回原 display(a 空串默认)');
  ok(cache.size === 0, '恢复后缓存清空');
  ok(applyUiVisible(roots, false, cache) === 0, '无缓存记录时恢复 → 0(不误动)');
  const noCache = new Map();
  ok(applyUiVisible(roots, true, noCache) === 2 && els.a.style.display === 'none', '重复隐藏场景仍工作(新缓存)');
  ok(applyUiVisible([], true, cache) === 0 && applyUiVisible(roots, true, null) === 0, '空表/null 缓存 → 0(防御)');
}

console.log('④ buildMarkText:标记文本(showClock 开关/无效时间兜底)');
{
  ok(buildMarkText('● 纯净演示帧', true, 3661) === '● 纯净演示帧 · 01:01:01', 'showClock + 秒 → 附 HH:MM:SS');
  ok(buildMarkText('● 纯净演示帧', true, 0) === '● 纯净演示帧 · 00:00:00', 'sec=0 → 00:00:00');
  ok(buildMarkText('● 纯净演示帧', false, 3661) === '● 纯净演示帧', 'showClock=false → 不附时间');
  ok(buildMarkText('● 纯净演示帧', true, -1) === '● 纯净演示帧', 'sec=-1(clock 未注入) → 仅固定文案');
  ok(buildMarkText('', true, 5) === '00:00:05', '空文案 + showClock → 仅时间');
  ok(buildMarkText('● 纯净演示帧', true, NaN) === '● 纯净演示帧', 'sec=NaN → 仅固定文案(防御)');
}

console.log('⑤ SCREENMARK 配置自洽:roots 覆盖全 UI / key 不冲突 / 文案中文');
{
  const s = normalizeScreenmarkSettings(SCREENMARK);
  ok(s.enabled === true, '总开关默认开(零开销辅助)');
  const needed = ['kpipanel', 'linepanel', 'temppanel', 'devicepanel', 'alarmpanel', 'orderpanel', 'energypanel', 'tracepanel', 'simpanel', 'controlbar', 'keyhintbar', 'brandbar', 'keyhelp', 'leftrail', 'rightrail', 'bottomdock', 'pickinfo'];
  ok(needed.every((id) => s.roots.includes(id)), `roots 覆盖全部 ${needed.length} 个 UI 根元素(缺 ${needed.filter((id) => !s.roots.includes(id)).join(',') || '无'})`);
  ok(s.roots.length === 17, `roots 恰 17 个(T-138 合并控制栏#controlbar + 统一帮助#keyhelp 入表 + T-149 拾取辨识卡#pickinfo 入表,实际 ${s.roots.length})`);
  ok(!s.roots.includes('screenmark'), '标记条自身不在隐藏表(纯净模式下唯一保留)');
  const ks = normalizeKeyhintSettingsForTest(KEYHINTS).filter((k) => k !== s.key); // 排除自身条目
  ok(!ks.includes(s.key), `U 键未与 KEYHINTS 其他既有键冲突(重复:${ks.includes(s.key) ? s.key : '无'})`);
  ok(KEYHINTS.shortcuts.some((e) => e.key === s.key && e.act === 'screenmark'), 'KEYHINTS 含 U→screenmark 条目(快捷键体系闭环)');
  ok(KEYHINTS.shortcuts.some((e) => e.key === s.key && e.desc.includes('纯净演示帧')), 'U 条目中文说明(帮助浮层展示)');
  ok(typeof s.mark.text === 'string' && s.mark.text.length > 0, '标记条文案非空(默认 ● 纯净演示帧)');
  ok(s.cleanParam === 'clean', 'cleanParam=clean(?clean=1)');
}

// 局部辅助:KEYHINTS 键位规范名集合(与 shortcut-hints normalizeKey 同口径,轻量内联)
function normalizeKeyhintSettingsForTest(cfg) {
  const norm = (k) => {
    const raw = String(k == null ? '' : k);
    if (raw === ' ') return 'Space';
    const s = raw.trim();
    if (!s) return '';
    const low = s.toLowerCase();
    if (low === 'escape') return 'Esc';
    if (low === 'spacebar') return 'Space';
    if (s.length === 1) return s.toUpperCase();
    return s;
  };
  return (cfg.shortcuts || []).map((e) => norm(e.key));
}

console.log('⑥ 模块 node 导入安全:工厂顶层不触碰 DOM(import 不抛错即证)');
{
  ok(typeof createScreenMark === 'function', 'createScreenMark 导出为函数(浏览器装配,node 不调用)');
  ok(typeof normalizeScreenmarkSettings === 'function' && typeof collectUiRoots === 'function', '纯函数导出齐备(归一化/收集)');
  ok(typeof applyUiVisible === 'function' && typeof buildMarkText === 'function', '纯函数导出齐备(显隐缓存/标记文本)');
}

console.log(`\nT-073 screen-mark 冒烟:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
