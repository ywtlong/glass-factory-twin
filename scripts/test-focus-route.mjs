// ⑨-2 下钻相机飞行 · 通道判定与接线守卫(2026-11-26)
// ----------------------------------------------------------------------------
// 缺口(以代码为准):`drilldownApply()` 里 `focusOf()` 算出的 `focus` 从来没有消费者 ——
//   点面包屑只刷新层级条,相机不动。根因是树里的 `focus` 字段**被两套机位系统共用**:
//   预设 id(overview/line/detail/cockpit)属多视角预设,设备键(cutting/furnace/…)属
//   设备聚焦;谁消费没有定义,于是谁都没消费。
//
// 本守卫的判据(M5 可证伪,不是"点一下感觉飞了"):
//   ① 解析器语义:只在预设集合 → preset;只在设备集合 → device;两边都有 → device 且
//      collision=true(集合重叠必须显式暴露,不许静默选一边);空/非字符串/两边都没有 → none;
//   ② 全树可解析:下钻树每个节点的 focus 都必须落到 preset 或 device 之一(不允许"点到某层
//      相机不动"),且**集合重叠数 = 0**(一旦新增同名 id 立刻报红);
//   ③ 接线真实:`drilldownApply()` 内有一条带 ⑨UI-BINDING(focus) 标记的飞行调用,
//      且 ⑨ 块内定义了 applyFocusFlight(),两条通道各自调用真实 API(flyTo / focus);
//   ④ 边界不越界:⑨ 块内不得出现 selectDevice / setContext(相机飞行不动面板状态 —— 面板
//      上下文属 ⑨-3),不得引入默认机位兜底(未识别 focus 必须"不飞");
//   ⑤ 换据不削弱:剥离 ⑨ 六处标记后 main.js 与改前备份**逐字节一致**(oracle 仍是备份),
//      配 3 条反向自证(漏剥 import / 漏剥调用行 / 漏剥整块 → 字节数必变大);
//   ⑥ 反向自证:把某个节点的 focus 改成不存在的 id → 全树可解析判据必须失败;
//      把预设集合塞进一个设备键 → collision 判据必须失败(证明判据不是恒真)。
//
// node scripts/test-focus-route.mjs(退出码即权威)
import { readFileSync } from 'node:fs';
import { DRILLDOWN_TREE } from '../src/sim/drilldown.js';
import { VIEWPRESETS, DEVICEFOCUS } from '../src/config/factory-layout.js';
import { resolveFocusTarget, focusRouteRows, focusRouteSummary, FOCUS_CHANNELS } from '../src/sim/focus-route.js';
import { stripUiBinding, uiBindingMarkerCounts } from './_lib/mainjs-ui-binding.mjs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const PRESETS = (VIEWPRESETS.presets || []).map((p) => p.id);
const DEVICES = Object.keys(DEVICEFOCUS.devices || {});

console.log('§1 解析器语义(预设 / 设备 / 重叠 / 未知)');
{
  ok(resolveFocusTarget('cockpit', { presetIds: PRESETS, deviceKeys: DEVICES }).channel === 'preset',
    '① 只在预设集合(cockpit) → preset');
  ok(resolveFocusTarget('hstfurnace', { presetIds: PRESETS, deviceKeys: DEVICES }).channel === 'device',
    '① 只在设备集合(hstfurnace) → device');
  const both = resolveFocusTarget('line', { presetIds: [...PRESETS, 'line'], deviceKeys: [...DEVICES, 'line'] });
  ok(both.channel === 'device' && both.collision === true,
    `① 两边都有(line) → device + collision=true(实际 ${both.channel}/${both.collision})`);
  ok(resolveFocusTarget('nope', { presetIds: PRESETS, deviceKeys: DEVICES }).channel === 'none',
    '① 两边都没有(nope) → none');
  ok(resolveFocusTarget('', { presetIds: PRESETS, deviceKeys: DEVICES }).reason === 'empty-focus',
    '① 空字符串 → none + reason=empty-focus');
  ok(resolveFocusTarget(null, { presetIds: PRESETS, deviceKeys: DEVICES }).channel === 'none',
    '① null → none(不抛错)');
  ok(resolveFocusTarget(123, { presetIds: PRESETS, deviceKeys: DEVICES }).channel === 'none',
    '① 非字符串(123) → none');
  ok(resolveFocusTarget(' cockpit ', { presetIds: PRESETS, deviceKeys: DEVICES }).id === 'cockpit',
    '① 前后空格被裁剪(cockpit 仍可解析)');
  ok(resolveFocusTarget('cockpit', {}).channel === 'none',
    '① 空集合 → none(不默认预设,避免"任何 id 都能飞")');
}

console.log('§2 全树可解析 + 集合重叠 = 0(不允许"点到某层相机不动")');
{
  const sum = focusRouteSummary(DRILLDOWN_TREE, { presetIds: PRESETS, deviceKeys: DEVICES });
  ok(sum.total >= 20, `② 下钻树节点 ${sum.total} 个(≥20,四层树)`);
  ok(sum.unresolved.length === 0,
    `② 全树 ${sum.total} 个节点 focus 均可解析(${JSON.stringify(sum.byChannel)})${sum.unresolved.length ? `;未解析:${sum.unresolved.map((r) => `${r.id}:${r.focus}`).join(',')}` : ''}`);
  ok(sum.collisions.length === 0,
    `② 预设/设备 id 集合无重叠(重叠 ${sum.collisions.length};重叠会造成通道歧义)`);
  ok(sum.byChannel.preset >= 1 && sum.byChannel.device >= 1,
    `② 两条通道都被真实使用(preset ${sum.byChannel.preset} / device ${sum.byChannel.device})`);
  const root = focusRouteRows(DRILLDOWN_TREE, { presetIds: PRESETS, deviceKeys: DEVICES })[0];
  ok(root.level === 'root' && root.channel === 'preset' && root.id === 'cap',
    `② 根节点走预设通道(${root.focus} → ${root.channel})`);
  ok(focusRouteRows(DRILLDOWN_TREE, { presetIds: PRESETS, deviceKeys: DEVICES })
    .every((r) => r.path[0] === DRILLDOWN_TREE.id),
  '② 每行 path 都以根 id 开头(路径可回溯)');
}

console.log('§3 接线真实:drilldownApply 内调用飞行、⑨ 块内定义双通道副作用');
{
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const lines = src.split('\n');
  const callLines = lines.filter((l) => l.includes('applyFocusFlight(') && l.includes('⑨UI-BINDING(focus)'));
  ok(callLines.length === 1, `③ 飞行调用行恰好 1 条(实际 ${callLines.length})`);
  ok(callLines[0].trim().startsWith('applyFocusFlight(f);'), `③ 调用传的是 focusOf 的结果(${callLines[0].trim()})`);
  // 调用必须在 drilldownApply 函数体内
  const start = src.indexOf('function drilldownApply(');
  const end = src.indexOf('window.__DRILLDOWN__');
  ok(start >= 0 && end > start && src.slice(start, end).includes('applyFocusFlight(f);'),
    '③ 调用位于 drilldownApply() 体内(单入口:面包屑/上下钻/__DRILLDOWN__.apply 都覆盖)');
  // ⑨ 块内定义 + 双通道真实 API
  const blkStart = src.indexOf('⑨UI-BINDING BEGIN');
  const blkEnd = src.indexOf('⑨UI-BINDING END');
  const blk = src.slice(blkStart, blkEnd);
  ok(/function applyFocusFlight\(f\)/.test(blk), '③ ⑨ 块内定义 applyFocusFlight(f)(与调用同块迭代)');
  ok(blk.includes('resolveFocusTarget('), '③ 通道判定走纯函数 resolveFocusTarget(不在接线里重写规则)');
  ok(blk.includes('.flyTo(') && blk.includes('focus(info)'),
    '③ 两条通道各自调用真实 API(preset → flyTo / device → focus)');
  ok(blk.includes('DEVICEFOCUS.enabled'), '③ 设备通道尊重 DEVICEFOCUS.enabled 开关(关闭则不抢相机)');
  // ⑨-3(2026-11-27)换据:**判据收窄到 applyFocusFlight() 函数体**,语义不变 ——
  //   原判据按「整块」扫 selectDevice/setContext,本意是"相机飞行不动面板状态";
  //   而 ⑨-3 的面板上下文接线按"同块迭代"纪律**必须**落在同一 ⑨ 块内(避免第二个事实源),
  //   整块扫描会把合法的 ⑨-3 接线误判成 ⑨-2 越界。故把扫描面收回到 ⑨-2 自己的交付物
  //   (applyFocusFlight 体),并补一条"把上下文写入塞进飞行体必须被抓"的反向自证 —— 不削弱。
  const flightBodyOf = (text) => {
    const s = text.indexOf('function applyFocusFlight(f)');
    if (s < 0) return '';
    const e = text.indexOf('\n}', s); // 该函数是本块最后一个函数,体以行首 } 结束
    return e > s ? text.slice(s, e) : text.slice(s);
  };
  const flightPurityOk = (text) => {
    const body = flightBodyOf(text);
    return body.length > 0
      && !/selectDevice\s*\(/.test(body)
      && !/setContext\s*\(/.test(body)
      && !/clearContext\s*\(/.test(body);
  };
  ok(flightPurityOk(blk),
    '④ applyFocusFlight 函数体内不触碰 selectDevice / setContext / clearContext(相机飞行不动面板状态 —— 面板上下文属 ⑨-3)');
  ok(!flightPurityOk(blk.replace('function applyFocusFlight(f) {', 'function applyFocusFlight(f) {\n  panelManager.setContext(null);')),
    '④ 反向自证:把上下文写入塞进飞行函数体 → 必须被抓(判据不是恒真)');
  // 兜底 = 未识别时仍飞某个固定机位;判据看"是否有字面量机位被传给 flyTo/作为默认值",
  // 而不是看注释里有没有出现机位名(注释里列 id 属说明,不是兜底)。
  ok(!/flyTo\(\s*'/.test(blk) && !/\|\|\s*'(cockpit|overview|line|detail)'/.test(blk) && !/\?\?\s*'(cockpit|overview|line|detail)'/.test(blk),
    '④ ⑨ 块内无硬编码机位兜底(flyTo 只接受解析出的 id,未识别 focus 不飞)');
}

console.log('§4 换据不削弱:剥离 ⑨ 六处标记后与改前备份逐字节一致');
{
  const now = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const bak = readFileSync(new URL('../scripts/_attic/_bak-pdca-20261116-0002/main.js', import.meta.url), 'utf8');
  const mk = uiBindingMarkerCounts(now);
  ok(mk.imp === 1 && mk.render === 1 && mk.begin === 1 && mk.end === 1 && mk.fimp === 1 && mk.focus === 1,
    `⑤ 六处标记各恰好一次(${JSON.stringify(mk)})`);
  const stripped = stripUiBinding(now);
  ok(Buffer.compare(Buffer.from(stripped, 'utf8'), Buffer.from(bak, 'utf8')) === 0,
    `⑤ 剥离后 ${Buffer.byteLength(stripped)} B 与备份 ${Buffer.byteLength(bak)} B 逐字节一致`);
  ok(stripUiBinding(now, { skip: 'fimp' }).length > stripped.length,
    '⑤ 反向自证:漏剥焦点解析器 import → 字节数必变大');
  ok(stripUiBinding(now, { skip: 'focus' }).length > stripped.length,
    '⑤ 反向自证:漏剥飞行调用行 → 字节数必变大');
  ok(stripUiBinding(now, { skip: 'block' }).length > stripped.length,
    '⑤ 反向自证:漏剥 ⑨ 整块 → 字节数必变大');
}

console.log('§5 反向自证:判据不是恒真(伪树 / 伪集合必须被抓)');
{
  const fake = JSON.parse(JSON.stringify(DRILLDOWN_TREE));
  fake.children[0].focus = 'no-such-focus';
  const sum = focusRouteSummary(fake, { presetIds: PRESETS, deviceKeys: DEVICES });
  ok(sum.unresolved.length === 1 && sum.unresolved[0].focus === 'no-such-focus',
    '⑥ 伪实现:某节点 focus 不存在 → 未解析 1 条,判据报红');
  const collide = focusRouteSummary(DRILLDOWN_TREE, { presetIds: [...PRESETS, 'cutting'], deviceKeys: DEVICES });
  ok(collide.collisions.length >= 1, '⑥ 伪实现:预设集合塞入设备键(cutting) → collision 判据报红');
  const empty = focusRouteSummary(DRILLDOWN_TREE, {});
  ok(empty.unresolved.length === empty.total, '⑥ 伪实现:空集合 → 全树未解析(证明 §2 依赖真实集合)');
  ok(FOCUS_CHANNELS.PRESET === 'preset' && FOCUS_CHANNELS.DEVICE === 'device' && FOCUS_CHANNELS.NONE === 'none',
    '⑥ 通道常量未被改名(下游按字面量判定)');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
