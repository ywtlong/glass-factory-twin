// ⑨-3 面板上下文分层过滤 — 守卫（2026-11-27 06:53 轮）
//
// 覆盖目标（M5，全部可证伪）：
//   ① contextFor 语义：根层 → null；line/device/process → 来源 drilldown、keep 与
//      focusOf().panels **同一数组引用**（单一事实源，不是复制）；
//   ② 全树每一节点：contextFor(focusOf(path)) 的 keep 与 panels 逐项相等 + 引用同一；
//   ③ 12 格矩阵（4 层 × 3 前置态）：入栈后栈顶 = 期望来源（同源覆盖 / 异源并存）；
//   ④ 优先级：drilldown < device（同时存在时设备层生效）；
//   ⑤ 分层清除：清 device 回退 drilldown、清 drilldown 保留 device、「清除」= 只弹栈顶；
//   ⑥ panel-manager 集成：单槽旧行为向后兼容（只有 device 层时 setContext(null) 仍归零）；
//   ⑦ 接线与换据：main.js 四处标记各一次、剥离后与 11-16 基线逐字节一致、反向自证；
//   ⑧ 判据不是恒真：同一 suite 喂 5 个变异体，每个都必须至少一条失败。
//
// 纪律：判据抽成 runSuite(api)，真实现必须 0 失败、变异体必须 ≥1 失败（反向自证）。

import { readFileSync } from 'node:fs';
import {
  CONTEXT_SOURCES, CONTEXT_PRIORITY, priorityOf, contextFor, pushContext,
  topContext, clearTopContext, clearSource, contextRows, contextSummary,
} from '../src/sim/panel-context.js';
import { DRILLDOWN_TREE, LEVELS, focusOf, drilldownPath } from '../src/sim/drilldown.js';
import { createPanelManager } from '../src/ui/panel-manager.js';
import { stripUiBinding, uiBindingMarkerCounts } from './_lib/mainjs-ui-binding.mjs';

let ok = 0; const fails = [];
const t = (c, m) => { if (c) ok += 1; else fails.push(m); };
const section = (s) => console.log(`\n# ${s}`);

// ---------- 树枚举（不写死条数，按树真实结构推导） ----------
function allPaths() {
  const out = [];
  const walk = (node, acc) => {
    const path = [...acc, node.id];
    out.push({ node, path, breadcrumb: acc.length ? path : [node.id] });
    for (const c of node.children || []) walk(c, path);
  };
  walk(DRILLDOWN_TREE, []);
  return out;
}
const NODES = allPaths();
const byLevel = (lv) => NODES.filter((n) => n.node.level === lv);

// ---------- 共享判据集（真实现 / 变异体共用同一套断言） ----------
function runSuite(api) {
  const out = [];
  const eq = (c, m) => { if (!c) out.push(m); };

  // ① 语义
  const rootFocus = focusOf([DRILLDOWN_TREE.id]);
  eq(api.contextFor(rootFocus) === null, '根层必须返回 null（根 = 全局面板，不构成上下文）');
  eq(api.contextFor(null) === null, 'null 输入必须返回 null');
  eq(api.contextFor({}) === null, '无 context 字段必须返回 null');

  for (const lv of ['line', 'device', 'process']) {
    const n = byLevel(lv)[0];
    const f = focusOf(n.path);
    const c = api.contextFor(f, { label: n.node.label, levelName: '层级' });
    eq(!!c, `${lv} 层必须产出上下文`);
    if (!c) continue;
    eq(c.source === 'drilldown', `${lv} 层来源必须是 drilldown（实际 ${c && c.source}）`);
    eq(c.type === lv, `${lv} 层 type 必须是层级 id`);
    eq(c.id === n.node.id, `${lv} 层 id 必须是节点 id`);
    eq(c.keep === f.panels, `${lv} 层 keep 必须与 focus.panels 是同一数组引用（禁止复制第二份清单）`);
    eq(c.collapse === false, `${lv} 层默认不收起面板`);
    eq(c.name.includes(n.node.label) && c.name.includes('层级'), `${lv} 层名称须含层级名与节点名（实际 ${c.name}）`);
  }

  // ② 全树：keep 与 panels 逐项相等 + 零漂移
  for (const n of NODES) {
    const f = focusOf(n.path);
    const c = api.contextFor(f);
    if (n.node.level === 'root') {
      eq(c === null, `节点 ${n.node.id}（root）必须无上下文`);
      continue;
    }
    eq(!!c, `节点 ${n.node.id} 必须可解析出上下文`);
    if (!c) continue;
    eq(c.keep.join(',') === f.panels.join(','), `节点 ${n.node.id} 的 keep 与 panels 必须逐项相等`);
    eq(c.id === n.node.id, `节点 ${n.node.id} 的 id 不得漂移`);
  }

  // ③ 12 格矩阵：4 层 × 3 前置态
  const drill = (lv) => {
    const n = byLevel(lv)[0];
    return api.contextFor(focusOf(n.path), { label: n.node.label, levelName: '层级' });
  };
  const dev = () => ({ source: 'device', type: 'device', id: 'cutting', name: 'CNC 切割机', keep: ['devicepanel'] });
  for (const lv of ['line', 'device', 'process']) {
    for (const pre of ['none', 'device', 'drilldown']) {
      let st = [];
      if (pre === 'device') st = api.pushContext(st, dev());
      if (pre === 'drilldown') st = api.pushContext(st, drill('line'));
      const after = api.pushContext(st, drill(lv));
      const top = api.topContext(after);
      const tag = `[${lv} × ${pre}]`;
      eq(!!top, `${tag} 入栈后必须有栈顶`);
      if (top) {
        // 前置 device 时设备优先级更高 → 栈顶仍是 device；否则栈顶 = 本次 drilldown
        const expect = pre === 'device' ? 'device' : 'drilldown';
        eq(top.source === expect, `${tag} 栈顶来源应为 ${expect}（实际 ${top.source}）`);
      }
      // 同源必须覆盖而非叠加（前置 drilldown 时被本次覆盖 → 深度仍 1）
      const drillEntries = after.filter((e) => e.source === 'drilldown');
      eq(drillEntries.length === 1, `${tag} drilldown 层必须唯一（实际 ${drillEntries.length} 条，说明同源被叠加而非覆盖）`);
      eq(after.length === (pre === 'device' ? 2 : 1), `${tag} 栈深度应为 ${pre === 'device' ? 2 : 1}（异源并存 / 同源覆盖）`);
      eq(!!drillEntries[0] && drillEntries[0].type === lv,
        `${tag} 同源覆盖后层内容必须换成新层级 ${lv}（实际 ${drillEntries[0] && drillEntries[0].type}）`);
    }
  }

  // ④ 优先级固定 drilldown < device
  eq(api.priorityOf('drilldown') < api.priorityOf('device'), '优先级必须 drilldown < device');
  const both = api.pushContext(api.pushContext([], dev()), drill('line'));
  eq(api.contextSummary(both).activeSource === 'device', '两层并存时生效层必须是 device');
  eq(api.contextSummary(both).depth === 2, '两层并存时栈深应为 2');
  eq(api.priorityOf('nope') === -1, '未知来源必须返回 -1（调用方据此拒绝写入）');
  const rejected = api.pushContext([], { source: 'nope', keep: [] });
  eq(rejected.length === 0, '未知来源不得入栈（拒绝脏来源标记）');

  // ⑤ 分层清除
  const two = api.pushContext(api.pushContext([], drill('line')), dev());
  eq(api.clearSource(two, 'device').length === 1, '清 device 后应剩 drilldown 层');
  const afterClearDev = api.topContext(api.clearSource(two, 'device'));
  eq(!!afterClearDev && afterClearDev.source === 'drilldown', '清 device 后生效层应回退 drilldown');
  eq(api.clearSource(two, 'drilldown').length === 1, '清 drilldown 后应剩 device 层');
  const afterClearDrill = api.topContext(api.clearSource(two, 'drilldown'));
  eq(!!afterClearDrill && afterClearDrill.source === 'device', '清 drilldown 不得误伤 device');
  eq(api.clearSource(two, 'unknown').length === 2, '清未知来源不得改变栈');
  eq(api.clearTopContext(two).length === 1, '「清除」只弹最上一层（栈深 2 → 1）');
  eq(!api.clearTopContext(two).some((e) => e && e.source === 'device'), '「清除」必须弹掉优先级最高的 device 层');
  eq(api.clearTopContext([]).length === 0, '空栈清除必须安全（不抛错）');

  return out;
}

// ---------- §1 真实现：判据集必须 0 失败 ----------
section('§1 纯函数语义 / 全树 / 12 格矩阵 / 优先级 / 分层清除');
{
  const real = {
    contextFor, pushContext, topContext, clearTopContext, clearSource,
    priorityOf, contextSummary,
  };
  const out = runSuite(real);
  t(out.length === 0, `真实现必须 0 失败（实际 ${out.length} 条：${out.slice(0, 3).join(' / ')}）`);
  t(Object.isFrozen(CONTEXT_SOURCES) && Object.isFrozen(CONTEXT_PRIORITY), '来源表 / 优先级表必须冻结（防运行时改写）');
  t(CONTEXT_PRIORITY.length === 2 && CONTEXT_PRIORITY[0] === 'drilldown' && CONTEXT_PRIORITY[1] === 'device',
    '优先级表内容必须恰为 [drilldown, device]（低 → 高）');
  t(NODES.filter((n) => n.node.level !== 'root').length >= 20, `树节点覆盖 ≥20 个非根节点（实际 ${NODES.length - 1}）`);
}

// ---------- §2 反向自证：同一 suite 喂变异体，每个都必须被抓 ----------
section('§2 反向自证（判据不是恒真：5 个变异体各须 ≥1 失败）');
{
  const base = { contextFor, pushContext, topContext, clearTopContext, clearSource, priorityOf, contextSummary };
  const mutants = {
    'keep 复制成新数组（双事实源）': { ...base, contextFor: (f, o) => { const c = contextFor(f, o); return c ? { ...c, keep: c.keep.slice() } : c; } },
    'clearSource 退化为全清': { ...base, clearSource: (st, s) => (String(s) ? [] : (Array.isArray(st) ? st.slice() : [])) },
    '优先级反转（device < drilldown）': { ...base, priorityOf: (s) => { const i = ['device', 'drilldown'].indexOf(String(s == null ? '' : s)); return i; } },
    '来源硬编码为 device': { ...base, contextFor: (f, o) => { const c = contextFor(f, o); return c ? { ...c, source: 'device' } : c; } },
    'pushContext 同源叠加（不覆盖）': { ...base, pushContext: (st, c) => { const arr = Array.isArray(st) ? st.slice() : []; if (!c) return arr; arr.push({ ...c }); return arr; } },
  };
  for (const [name, api] of Object.entries(mutants)) {
    const out = runSuite(api);
    t(out.length >= 1, `变异体「${name}」必须被抓（实际 0 条失败 = 判据恒真）`);
    console.log(`  · 变异体「${name}」→ ${out.length} 条失败，首条：${out[0] || '（无）'}`);
  }
  // 合法基准必须被接受（避免"变异体与真实现一起失败"的伪自证）
  t(runSuite(base).length === 0, '对照组：未变异 API 必须仍 0 失败');
}

// ---------- §3 panel-manager 分层集成（node 无 DOM 亦可断言状态机） ----------
section('§3 panel-manager 分层集成');
{
  const pm = createPanelManager();
  const line = byLevel('line')[0];
  const lineCtx = contextFor(focusOf(line.path), { label: line.node.label, levelName: '产线' });

  // 单层向后兼容（U-11-03 既有断言面不变）
  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 玻璃切割机', keep: ['devicepanel'] });
  let s = pm.snapshot();
  t(s.activeContextSource === 'device', 'U-11-03 设备点击默认来源必须是 device（缺省 source 推断）');
  t(s.contextSources.join(',') === 'device', '只有设备层时栈内应仅 device');
  pm.setContext(null);
  s = pm.snapshot();
  t(s.context === null && s.contextSources.length === 0, '单层时 setContext(null) 必须归零（旧行为向后兼容）');

  // 双层：下钻 + 设备点击
  pm.setContext(lineCtx);
  pm.setContext({ type: 'device', id: 'cutting', name: 'CNC 玻璃切割机', keep: ['devicepanel'] });
  s = pm.snapshot();
  t(s.contextSources.join(',') === 'drilldown,device', `双层栈顺序必须低→高（实际 ${s.contextSources.join(',')}）`);
  t(s.activeContextSource === 'device', '双击并存时生效层必须是 device');
  t(s.context.keep.join(',') === 'devicepanel', '生效 keep 必须取 device 层');

  // 设备取消选中 → 只弹 device，回退 drilldown（核心缺口修复）
  pm.setContext(null);
  s = pm.snapshot();
  t(s.contextSources.join(',') === 'drilldown', `设备取消选中后必须回退到 drilldown 层（实际 ${s.contextSources.join(',')}）`);
  t(!!s.context && s.context.type === 'line', '回退后生效层级必须是下钻层级 line');
  t(s.context.keep.join(',') === lineCtx.keep.join(','), '回退后 keep 必须还原为下钻层 keep');

  // 按来源清除：只清本来源
  pm.setContext({ type: 'device', id: 'furnace', name: '钢化炉', keep: ['devicepanel'] });
  pm.clearContext('drilldown');
  s = pm.snapshot();
  t(s.contextSources.join(',') === 'device', '清 drilldown 不得误伤 device 层');
  pm.clearContext('device');
  s = pm.snapshot();
  t(s.context === null && s.contextSources.length === 0, '两层各自清完后必须归零');
  t(Array.isArray(s.contextStack) && s.contextStack.length === 0, '台账 contextStack 必须同步归零');
}

// ---------- §4 接线：main.js 增量 + 换据不削弱 ----------
section('§4 接线与换据');
{
  const now = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const bak = readFileSync(new URL('../scripts/_attic/_bak-pdca-20261116-0002/main.js', import.meta.url), 'utf8');
  const mk = uiBindingMarkerCounts(now);
  t(mk.ctxApply === 1 && mk.ctxImp === 1 && mk.ctxLevels === 1 && mk.ctxDeviceClear === 1,
    `⑨-3 四处标记各恰好一次（${JSON.stringify(mk)}）`);
  t(mk.imp === 1 && mk.render === 1 && mk.begin === 1 && mk.end === 1 && mk.fimp === 1 && mk.focus === 1,
    '既有 ⑨ / ⑨-2 六处标记未被破坏');

  const stripped = stripUiBinding(now);
  t(Buffer.byteLength(stripped) === Buffer.byteLength(bak)
    && Buffer.compare(Buffer.from(stripped, 'utf8'), Buffer.from(bak, 'utf8')) === 0,
  `剥离后 ${Buffer.byteLength(stripped)} B 与 11-16 基线 ${Buffer.byteLength(bak)} B 逐字节一致`);
  t(stripUiBinding(now, { skip: 'ctx' }).length > stripped.length,
    '反向自证：漏剥 ⑨-3 层 → 字节数必变大、比对必失败');

  // 「取消选中」必须改成按来源清除，且旧的全清语句已不存在
  t(now.includes("panelManager.clearContext('device')"), 'selectDevice 的取消选中必须走按来源清除');
  t(!/panelManager\.setContext\(null\)/.test(now), 'main.js 内不得残留 setContext(null) 全清语义（否则分层失效）');

  // 边界：⑨-3 不得顺手做选中/相机（越界即失败）
  const blk = now.slice(now.indexOf('⑨UI-BINDING BEGIN'), now.indexOf('⑨UI-BINDING END'));
  t(blk.includes('applyDrilldownContext') && blk.includes('CONTEXT_SOURCES'), '⑨ 块内必须自带分层接线函数');
  t(!/selectDevice\s*\(/.test(blk), '⑨ 块内不得调用 selectDevice（相机/选中属 ⑨-2，越界）');
  t(!/\.flyTo\s*\(/.test(blk) || blk.includes('applyFocusFlight'), '⑨ 块内不得另开机位通道');

  // 事实源不复制：main.js 不得自带面板清单表
  t(!/drilldown.*keep:\s*\[/.test(blk), '⑨ 块内不得硬编码 keep 面板清单（必须来自 focusOf().panels）');
}

// ---------- §5 台账与摘要（调试钩子可断言面） ----------
section('§5 台账 / 摘要');
{
  const line = byLevel('line')[0];
  const st = pushContext(pushContext([], contextFor(focusOf(line.path), { label: '切割线', levelName: '产线' })), { source: 'device', type: 'device', id: 'cutting', name: 'CNC', keep: ['devicepanel'] });
  const rows = contextRows(st);
  t(rows.length === 2, '台账应为 2 行');
  t(rows[0].source === 'drilldown' && rows[0].sourceName === '导航', '台账第一行应为导航来源（含中文名）');
  t(rows[1].active === true && rows[0].active === false, '台账必须标记唯一生效层');
  t(rows[1].priority > rows[0].priority, '台账优先级必须递增（低 → 高）');
  const sum = contextSummary(st);
  t(sum.depth === 2 && sum.activeSource === 'device', '摘要 depth/activeSource 必须正确');
  t(sum.sources.join(',') === 'drilldown,device', '摘要 sources 顺序必须低 → 高');
  t(sum.activeKeep.join(',') === 'devicepanel', '摘要 activeKeep 必须取生效层');
}

console.log(`\n结果: ${ok} 通过 / ${fails.length} 失败`);
if (fails.length) {
  for (const f of fails) console.log('  ✗ ' + f);
  console.error('FAIL');
  process.exit(1);
}
console.log('OK');
