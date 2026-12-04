// P2 ⑨ 首子项「L2→L3 下钻工艺变量层」M5 守卫(八段)
// ----------------------------------------------------------------------------
// ① 独立字面量规格 / 冻结 / 导出 / 零 import ② 台账 ↔ DEVICE_DEFS / DRILLDOWN_TREE
//   逐位一致 ③ 行为级纯函数 ④ 恒空反证(共用 processVerdict) ⑤ 五类 data: URL
//   变异归因互异 + 不别名化 ⑥ 产品侧真实消费 + 关闭态 oracle 逐位一致
// ⑦ 文档防漂移四件套(§30 十行按列取值 + 三行变异 + 交付物,**回填前失败**)
// ⑧ 零回归边界(历史语义核 / main.js / device-monitor.js 逐字节)
// 退出码即权威;断言数由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import * as MOD from '../src/config/drilldown-process.js';
import { DRILLDOWN_TREE, LEVELS, focusOf, drilldownPath, drillDown, childrenOf, canDrillDown } from '../src/sim/drilldown.js';
import { DEVICE_DEFS } from '../src/data/device-monitor.js';
import { stripUiBinding, uiBindingMarkerCounts } from './_lib/mainjs-ui-binding.mjs';

const read = (p) => fs.readFileSync(p, 'utf8');
let pass = 0;
const fails = [];
const TAGS = {};
const ok = (c, m, tag) => { if (c) pass += 1; else { fails.push(m); TAGS[tag || 'OTHER'] = (TAGS[tag || 'OTHER'] || 0) + 1; } };
const eq = (a, b, m, tag) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`, tag);
const section = (s) => { /* 段位仅用于可读性,断言自带归属标签 */ void s; };
const toUrl = (src) => 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');

// 带字符串状态的去注释器(防 '://' 与字符串伪装),返回代码区文本
function stripComments(src) {
  let out = '', i = 0, quote = '', state = 'code';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; i += 2; continue; }
      if (c === '"' || c === "'" || c === '`') { quote = c; state = 'str'; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (state === 'line') { if (c === '\n') { state = 'code'; out += '\n'; } i += 1; continue; }
    if (state === 'block') { if (c === '*' && n === '/') { state = 'code'; i += 2; } else i += 1; continue; }
    if (state === 'str') {
      out += c;
      if (c === '\\') { out += n || ''; i += 2; continue; }
      if (c === quote) state = 'code';
      i += 1; continue;
    }
  }
  return out;
}

const FACT_SRC = read('src/config/drilldown-process.js');
const DRILL_SRC = read('src/sim/drilldown.js');
const BEFORE_DRILL = read('scripts/_attic/_bak-pdca-20261116-0252/drilldown.js');
const BACKUP_MANIFEST = 'scripts/_attic/_bak-pdca-20261116-0252/MANIFEST.md';
const BRIEF = 'docs/2026-11-16-0252-PDCA-P2-9工艺变量层简报.md';

// ---------- 独立字面量(守卫内硬编码,不读产品模块求值后自比) ----------
const LIT_SPEC = Object.freeze({
  levels: ['root', 'line', 'device', 'process'],
  l3Level: 'process',
  minVariables: 2,
  maxVariables: 6,
  enabled: true,
  summaryPrefix: '工艺变量',
});
const LIT_NODES = Object.freeze({
  'proc-cutting': ['cutting', ['cutSpeed', 'workCount']],
  'proc-lasermark': ['lasermark', ['markRate', 'beamOn', 'workCount']],
  'proc-edging': ['edging', ['wheelRpm', 'mistPct', 'workCount']],
  'proc-tempering': ['furnace', ['t1', 't2', 't3', 't4', 'loadPct', 'workCount']],
  'proc-quench': ['quench', ['fanRpm', 'workCount']],
  'proc-hst': ['hstfurnace', ['hstTemp', 'heatPct', 'doorOpen']],
  'proc-ig': ['igpress', ['pressMpa', 'gasState', 'argonPct', 'workCount']],
  'proc-lam': ['autoclave', ['pressure', 'temp', 'doorOpen', 'autoclaveStage']],
});
const LIT_EXPORTS = [
  'DRILLDOWN_PROCESS_SPEC', 'PROCESS_VARIABLES', 'drilldownProcessSpec',
  'normalizeProcessKey', 'processVariablesOf', 'processVariableKeysOf',
  'processVariableRowAttrs', 'l3VariablesFor', 'drilldownProcessStats',
  'processVariableCoverage',
];
const LIT_S30_MODEL = [
  'root → line → device → process',
  'process',
  '8 个节点',
  '逐位镜像 27 行',
  'minVariables 2',
  'maxVariables 6',
  '仅 process 层且启用时返回',
  '不附加字段、与改前逐位一致',
  'src/main.js 逐字节未改',
  '零 import / 独立声明不别名化',
];
const LIT_S30_SOURCE = [
  'C2', 'L3', 'DRILLDOWN_TREE', 'DEVICE_DEFS', 'cutting', 'furnace',
  '上下文触发', '换据不削弱', 'main.js', '§16.5',
];

// ---------- ① 规格 / 冻结 / 导出 / 零依赖 ----------
section('① 独立字面量规格与零依赖');
{
  const s = MOD.DRILLDOWN_PROCESS_SPEC;
  ok(Object.isFrozen(s), '① 规格顶层冻结', 'SPEC');
  ok(Object.isFrozen(s.levels), '① 规格 levels 数组冻结', 'SPEC');
  ok(Object.isFrozen(MOD.PROCESS_VARIABLES), '① 台账顶层冻结', 'SPEC');
  ok(Object.values(MOD.PROCESS_VARIABLES).every((n) => Object.isFrozen(n) && Object.isFrozen(n.variables) && n.variables.every(Object.isFrozen)),
    '① 台账节点 / 变量数组 / 变量行三层冻结', 'SPEC');
  eq(JSON.stringify([...s.levels]), JSON.stringify(LIT_SPEC.levels), '① levels 与独立字面量逐位相等', 'SPEC');
  for (const k of ['l3Level', 'minVariables', 'maxVariables', 'enabled', 'summaryPrefix']) {
    eq(s[k], LIT_SPEC[k], `① 规格键 ${k} 与独立字面量相等`, 'SPEC');
  }
  eq(Object.keys(MOD).sort().join(','), [...LIT_EXPORTS].sort().join(','), '① 恰十个导出且名称逐位相等', 'SPEC');
  const code = stripComments(FACT_SRC);
  ok(!/\bimport\s|\brequire\s*\(|\bexport\s+\*\s+from|\bfrom\s+['"]/.test(code), '① 代码区零静态 import / require / re-export', 'SPEC');
  ok(!/\bTHREE\b|\bdocument\b|\bwindow\b|\bcanvas\b/.test(code), '① 代码区零 THREE / DOM', 'SPEC');
  ok(!/alarm-palette|status-palette|label-governance|alarm-advice/.test(code), '① 代码区零跨语义层符号', 'SPEC');
}

// ---------- ② 台账 ↔ DEVICE_DEFS ↔ DRILLDOWN_TREE 逐位一致 ----------
section('② 台账与真实代码逐位一致');
{
  const ids = Object.keys(MOD.PROCESS_VARIABLES);
  eq(ids.length, 8, '② 台账恰 8 个工艺节点', 'TABLE');
  eq(ids.sort().join(','), Object.keys(LIT_NODES).sort().join(','), '② 节点 id 集合与独立字面量一致', 'TABLE');

  // 链路完整性:DRILLDOWN_TREE 的 process 叶子集合恰等于台账键集合
  const leaves = [];
  const walk = (n) => { if (n.level === 'process') leaves.push(n.id); (n.children || []).forEach(walk); };
  walk(DRILLDOWN_TREE);
  eq(leaves.sort().join(','), [...ids].sort().join(','), '② 树的 process 叶子集合 = 台账键集合(链路无遗漏)', 'TABLE');
  eq(leaves.length, 8, '② 树恰 8 个工艺叶子', 'TABLE');

  for (const id of Object.keys(LIT_NODES)) {
    const node = MOD.PROCESS_VARIABLES[id];
    const [devId, keys] = LIT_NODES[id];
    eq(node.deviceId, devId, `② ${id} 的 deviceId 与独立字面量一致`, 'TABLE');
    eq(node.variables.map((v) => v.key).join(','), keys.join(','), `② ${id} 变量键序列与独立字面量一致`, 'TABLE');
    const real = DEVICE_DEFS[devId];
    ok(!!real && Array.isArray(real.params), `② ${id} 的 deviceId 在 DEVICE_DEFS 中存在`, 'TABLE');
    if (real && Array.isArray(real.params)) {
      eq(real.params.length, node.variables.length, `② ${id} 变量行数与 DEVICE_DEFS 相同`, 'TABLE');
      for (let i = 0; i < node.variables.length; i++) {
        const a = node.variables[i], b = real.params[i];
        eq(`${a.key}|${a.name}|${a.unit}`, `${b.key}|${b.name}|${b.unit}`,
          `② ${id} 第 ${i + 1} 行 key/name/unit 与 DEVICE_DEFS 逐位一致`, 'TABLE');
      }
    }
    const n = node.variables.length;
    ok(n >= LIT_SPEC.minVariables && n <= LIT_SPEC.maxVariables, `② ${id} 变量数 ∈ [2,6]`, 'TABLE');
  }
  const st = MOD.drilldownProcessStats();
  eq(st.nodeCount, 8, '② 统计节点数 = 8', 'TABLE');
  eq(st.variableTotal, 27, '② 统计变量总数 = 27', 'TABLE');
  eq(st.minRows, 2, '② 统计最小行数 = 2', 'TABLE');
  eq(st.maxRows, 6, '② 统计最大行数 = 6', 'TABLE');
  eq(st.specConsistent, true, '② 规格上下限由台账派生且自洽', 'TABLE');
  eq(new Set(st.deviceIds).size, 8, '② 8 个设备键互不重复', 'TABLE');
}

// ---------- ③ 行为级纯函数 ----------
section('③ 行为级纯函数');
{
  eq(MOD.normalizeProcessKey('proc-ig'), 'proc-ig', '③ 合法工艺 id 归一', 'BEHAV');
  eq(MOD.normalizeProcessKey('ghost'), null, '③ 未知工艺 id 返回 null', 'BEHAV');
  eq(MOD.normalizeProcessKey(null), null, '③ null 返回 null', 'BEHAV');
  eq(MOD.processVariablesOf('ghost').length, 0, '③ 未知节点返回空数组', 'BEHAV');
  const v1 = MOD.processVariablesOf('proc-tempering');
  eq(v1.length, 6, '③ 钢化工艺返回 6 行', 'BEHAV');
  ok(!Object.isFrozen(v1) && !Object.isFrozen(v1[0]), '③ 返回新副本而非冻结台账引用', 'BEHAV');
  v1[0].key = 'POLLUTED'; v1.push({ key: 'x' });
  eq(MOD.processVariablesOf('proc-tempering')[0].key, 't1', '③ 外部污染不回写台账', 'BEHAV');
  eq(MOD.processVariablesOf('proc-tempering').length, 6, '③ 外部追加不回写台账', 'BEHAV');
  eq(MOD.processVariableKeysOf('proc-cutting').join(','), 'cutSpeed,workCount', '③ 键列表正确', 'BEHAV');
  const attrs = MOD.processVariableRowAttrs({ key: 'argonPct', name: '充氩浓度', unit: '%' });
  eq(attrs['data-key'], 'argonPct', '③ 行属性 data-key', 'BEHAV');
  eq(attrs['data-unit'], '%', '③ 行属性 data-unit', 'BEHAV');
  ok(attrs.title.includes('充氩浓度') && attrs.title.includes('设备监控参数行'), '③ 中文 title 含名称与出处', 'BEHAV');
  eq(MOD.processVariableRowAttrs({ key: 'beamOn', name: '激光工况', unit: '' }).title.includes('无量纲'), true,
    '③ 无量纲变量 title 用「无量纲」', 'BEHAV');
  eq(MOD.processVariableRowAttrs(null), null, '③ 空行返回 null', 'BEHAV');
  eq(MOD.l3VariablesFor('process', 'proc-lam').length, 4, '③ process 层启用时返回变量', 'BEHAV');
  eq(MOD.l3VariablesFor('device', 'proc-lam').length, 0, '③ device 层不返回变量', 'BEHAV');
  eq(MOD.l3VariablesFor('root', 'proc-lam').length, 0, '③ root 层不返回变量', 'BEHAV');
  eq(MOD.l3VariablesFor('process', 'ghost').length, 0, '③ process 层未知节点不返回变量', 'BEHAV');
  eq(MOD.drilldownProcessSpec({ enabled: false }).enabled, false, '③ 规格 override 仅允许 enabled', 'BEHAV');
  eq(MOD.drilldownProcessSpec({ minVariables: 999 }).minVariables, 2, '③ 规格 override 不得改数值键', 'BEHAV');
  eq(MOD.drilldownProcessSpec(null).enabled, true, '③ 非法 override 回退冻结规格', 'BEHAV');
  eq(MOD.processVariableCoverage(['proc-ig', 'ghost', 'proc-lam']).covered, 2, '③ 覆盖率命中数', 'BEHAV');
  eq(MOD.processVariableCoverage(['proc-ig', 'ghost', 'proc-lam']).ratio, 0.67, '③ 覆盖率比率两位小数', 'BEHAV');
  eq(MOD.processVariableCoverage([]).ratio, 0, '③ 空集合比率 0 而非 NaN', 'BEHAV');

  // 链路可达:每条产线 → 设备 → 工艺叶子,focusOf 均带 L3 变量
  for (const line of DRILLDOWN_TREE.children) {
    for (const dev of line.children) {
      for (const proc of dev.children) {
        const chain = drillDown(drillDown([DRILLDOWN_TREE.id, line.id], dev.id), proc.id);
        const f = focusOf(chain);
        ok(!!f && Array.isArray(f.variables) && f.variables.length >= 2,
          `③ 链路 ${line.id}/${dev.id}/${proc.id} 可达且带 ≥2 个 L3 变量`, 'BEHAV');
        eq(f.variableCount, f.variables.length, `③ 链路 ${proc.id} variableCount 与变量数一致`, 'BEHAV');
        eq(canDrillDown(chain), false, `③ 工艺叶子 ${proc.id} 不可再下钻`, 'BEHAV');
        eq(childrenOf(chain).length, 0, `③ 工艺叶子 ${proc.id} 无子节点`, 'BEHAV');
      }
    }
  }
  eq(focusOf([DRILLDOWN_TREE.id]).variables, undefined, '③ root 层 focusOf 不附加变量字段', 'BEHAV');
  eq(focusOf(['line-tempering', 'dev-furnace']).variables, undefined, '③ device 层 focusOf 不附加变量字段', 'BEHAV');
  eq(drilldownPath(['line-tempering', 'dev-furnace', 'proc-tempering']).length, 4, '③ 四层路径长度 = 4', 'BEHAV');
}

// ---------- ④ 恒空反证(共用 processVerdict) ----------
section('④ 恒空实现注入同一判据产 ≥8 项专属失败');
// 共用判据:对任意「事实源模块」求标签集合,恒空实现必须产 ≥8 项失败
function processVerdict(m) {
  const bad = [];
  // 安全调用:变异体可能在任一纯函数内部抛错(例如归一失效后访问未知台账键),
  // 异常必须归因为「该判据失败」,不能被外层误记成 LOAD_FAIL 而丢失归因。
  const call = (name, ...args) => {
    try { return typeof m[name] === 'function' ? m[name](...args) : undefined; }
    catch { return undefined; }
  };
  const s = m.DRILLDOWN_PROCESS_SPEC || {};
  if (!Object.isFrozen(s)) bad.push('NO_FREEZE');
  if (JSON.stringify(s.levels || []) !== JSON.stringify(LIT_SPEC.levels)) bad.push('BAD_LEVELS');
  if (s.l3Level !== 'process') bad.push('BAD_L3');
  if (s.minVariables !== 2 || s.maxVariables !== 6) bad.push('BAD_BOUNDS');
  if (s.enabled !== true) bad.push('DISABLED');
  if (call('normalizeProcessKey', 'ghost') !== null) bad.push('BAD_NORMALIZE');
  const table = m.PROCESS_VARIABLES || {};
  if (Object.keys(table).length !== 8) bad.push('BAD_NODES');
  const varsT = call('processVariablesOf', 'proc-tempering');
  if (!Array.isArray(varsT) || varsT.length !== 6) bad.push('BAD_TEMPERING');
  const keysIg = call('processVariableKeysOf', 'proc-ig');
  if (!Array.isArray(keysIg) || keysIg.join(',') !== 'pressMpa,gasState,argonPct,workCount') bad.push('BAD_IG_KEYS');
  const gateOn = call('l3VariablesFor', 'process', 'proc-lam');
  if (!Array.isArray(gateOn) || gateOn.length !== 4) bad.push('BAD_GATE');
  const gateOff = call('l3VariablesFor', 'device', 'proc-lam');
  if (!Array.isArray(gateOff) || gateOff.length !== 0) bad.push('BAD_LEVEL_GATE');
  const st = call('drilldownProcessStats') || {};
  if (st.variableTotal !== 27 || st.nodeCount !== 8) bad.push('BAD_STATS');
  const row = call('processVariableRowAttrs', { key: 't1', name: '预热区温度', unit: '℃' });
  if (!row || row['data-key'] !== 't1' || !String(row.title).includes('设备监控参数行')) bad.push('BAD_ROWATTRS');
  const cov = call('processVariableCoverage', ['proc-ig', 'ghost']) || {};
  if (cov.covered !== 1 || cov.ratio !== 0.5) bad.push('BAD_COVERAGE');
  return bad;
}
{
  const realBad = processVerdict(MOD);
  eq(realBad.length, 0, `④ 真实事实源经共用判据零失败(实得 ${realBad.join(',')})`, 'EMPTY');
  const EMPTY = {
    DRILLDOWN_PROCESS_SPEC: {}, PROCESS_VARIABLES: {},
    normalizeProcessKey: () => null, processVariablesOf: () => [],
    processVariableKeysOf: () => [], processVariableRowAttrs: () => null,
    l3VariablesFor: () => [], drilldownProcessSpec: () => ({}),
    drilldownProcessStats: () => ({}), processVariableCoverage: () => ({}),
  };
  const bad = processVerdict(EMPTY);
  ok(bad.length >= 8, `④ 恒空实现注入同一 processVerdict 产 ≥8 失败(实得 ${bad.length}:${bad.join(',')})`, 'EMPTY');
  ok(['NO_FREEZE', 'BAD_LEVELS', 'BAD_L3', 'BAD_BOUNDS', 'DISABLED', 'BAD_NODES', 'BAD_TEMPERING', 'BAD_GATE', 'BAD_STATS', 'BAD_ROWATTRS', 'BAD_COVERAGE']
    .every((t) => bad.includes(t)), '④ 恒空反证覆盖全部主体标签', 'EMPTY');
}

// ---------- ⑤ 五类 data: URL 变异归因互异 + 不别名化 ----------
section('⑤ 变异归因');
{
  const VARIANTS = [
    ['BAD_BOUNDS', 'minVariables: 2,', 'minVariables: 99,'],
    ['BAD_IG_KEYS', "key: 'argonPct'", "key: 'argonPctX'"],
    ['DISABLED', 'enabled: true,', 'enabled: false,'],
    ['BAD_L3', "l3Level: 'process',", "l3Level: 'device',"],
    ['BAD_NORMALIZE', 'return Object.prototype.hasOwnProperty.call(PROCESS_VARIABLES, id) ? id : null;', 'return id || null;'],
  ];
  const results = [];
  for (const [label, from, to] of VARIANTS) {
    ok(FACT_SRC.includes(from), `⑤ 变异 ${label} 的锚点存在`, 'MUT');
    const mutated = FACT_SRC.replace(from, to);
    let bad = ['LOAD_FAIL'];
    try {
      const m = await import(toUrl(mutated));
      bad = processVerdict(m);
    } catch (e) { bad = ['LOAD_FAIL']; }
    ok(bad.includes(label), `⑤ 变异 ${label} 被共用判据以专属标签检出(实得 ${bad.join(',')})`, 'MUT');
    results.push([label, bad.join(',')]);
  }
  const sigs = results.map((r) => r[1]);
  eq(new Set(sigs).size, VARIANTS.length, '⑤ 五类变异归因集合两两互异', 'MUT');
  // 不别名化:改本层 levels 而 src/sim/drilldown.js 的 LEVELS 不变
  const aliasMut = FACT_SRC.replace("'root', 'line', 'device', 'process'", "'root', 'line', 'device', 'unit'");
  const aliasMod = await import(toUrl(aliasMut));
  eq(aliasMod.DRILLDOWN_PROCESS_SPEC.levels[3], 'unit', '⑤ 不别名化变异:本层 levels 已改', 'MUT');
  eq(LEVELS.map((l) => l.id).join(','), 'root,line,device,process', '⑤ 不别名化变异:LEVELS 保持四层不变', 'MUT');
  ok(DRILL_SRC.includes("id: 'process', name: '工艺'"), '⑤ 不别名化变异:drilldown.js 层级定义文本未变', 'MUT');
}

// ---------- ⑥ 产品侧真实消费 + 关闭态 oracle ----------
section('⑥ 消费点与关闭态逐位等价');
{
  const code = stripComments(DRILL_SRC);
  ok(/from\s+['"]\.\.\/config\/drilldown-process\.js['"]/.test(code), '⑥ drilldown.js 代码区真实 import 事实源', 'CONSUME');
  ok(/l3VariablesFor\s*\(/.test(code), '⑥ drilldown.js 代码区真实调用 l3VariablesFor', 'CONSUME');
  ok(/variables\.length\s*>\s*0\s*\?/.test(code), '⑥ 消费分支以变量非空为门(关闭态不附加字段)', 'CONSUME');
  // 注释伪装反证:把调用所在**整行**改成注释行(而非只替换函数名,那会留下
  // `const variables = // l3VariablesFor(...)` 的半注释行,去注释器删不掉,
  // 形成恒假的「伪装反证」),去注释后消费判据必须失效。
  const faked = code.replace(/^.*l3VariablesFor\s*\(.*$/gm, '  // 伪装注释:此行不再是真实调用');
  ok(!/l3VariablesFor\s*\(/.test(stripComments(faked)), '⑥ 注释伪装注入后消费判据失效', 'CONSUME');
  // 恒空切片反证
  ok(!/l3VariablesFor\s*\(/.test(''), '⑥ 恒空切片消费判据失效', 'CONSUME');

  // 关闭态 oracle:把事实源 enabled 改 false,注入当前 drilldown.js 的 import;
  // 与改前备份 drilldown.js(无新 import)的 focusOf 返回值逐位比较
  const disabledFact = FACT_SRC.replace('enabled: true,', 'enabled: false,');
  const disabledUrl = toUrl(disabledFact);
  const importRe = /import \{ l3VariablesFor \} from '\.\.\/config\/drilldown-process\.js';/;
  ok(importRe.test(DRILL_SRC), '⑥ 关闭态注入锚点存在', 'ORACLE');
  const closedSrc = DRILL_SRC.replace(importRe, `import { l3VariablesFor } from '${disabledUrl}';`);
  const closedMod = await import(toUrl(closedSrc));
  const beforeMod = await import(toUrl(BEFORE_DRILL));
  const PATHS = [
    [], ['cap'], ['line-cutting'], ['line-tempering', 'dev-furnace'],
    ['line-tempering', 'dev-furnace', 'proc-tempering'],
    ['line-insulating', 'dev-igpress', 'proc-ig'],
    ['line-laminated', 'dev-autoclave', 'proc-lam'],
    ['line-cutting', 'dev-lasermark', 'proc-lasermark'],
    ['ghost'],
  ];
  for (const p of PATHS) {
    const a = beforeMod.focusOf(p);
    const b = closedMod.focusOf(p);
    eq(JSON.stringify(b), JSON.stringify(a), `⑥ 关闭态 focusOf 与改前 oracle 逐位一致:${JSON.stringify(p)}`, 'ORACLE');
  }
  eq(closedMod.focusOf(['line-tempering', 'dev-furnace', 'proc-tempering']).variables, undefined,
    '⑥ 关闭态 process 叶子不附加变量字段', 'ORACLE');
  eq(MOD.l3VariablesFor('process', 'proc-tempering').length, 6, '⑥ 启用态 process 叶子返回 6 行', 'ORACLE');
}

// ---------- ⑦ 文档防漂移四件套(回填前失败) ----------
section('⑦ 文档四件套');
{
  const params = read('docs/authenticity-params.md');
  const s30 = params.indexOf('### 30.');
  const s30End = s30 >= 0 ? params.indexOf('\n### ', s30 + 1) : -1;
  ok(s30 > 0 && (s30End === -1 || s30End > s30), '⑦ params §30 章节标题存在且切片有效', 'DOC_S30');
  const body = s30 > 0 ? params.slice(s30, s30End > 0 ? s30End : params.length) : '';
  const rows = body.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*-+/.test(l) && !/^\|\s*参数/.test(l));
  eq(rows.length, 10, '⑦ §30 参数对照表恰 10 行', 'DOC_S30');
  const cells = (l) => l.split('|').slice(1, -1).map((c) => c.trim());
  const rowVerdict = (line, i) => {
    if (!line || !/^\|/.test(line)) return false;
    const c = cells(line);
    return c.length === 5 && c[0].length > 0 && c[1].includes(LIT_S30_SOURCE[i]) &&
      c[2] === LIT_S30_MODEL[i] && c[3] === '0' && c[4] === '符合';
  };
  ok(rows.length === 10 && rows.every((r) => cells(r).length === 5), '⑦ §30 每行恰五列', 'DOC_S30');
  if (rows.length === 10) {
    for (let i = 0; i < 10; i++) {
      ok(rowVerdict(rows[i], i), `⑦ §30 第 ${i + 1} 行按列精确取值`, 'DOC_S30');
    }
    ok(!rowVerdict(rows[0].replace(LIT_S30_MODEL[0], '99 层'), 0), '⑦ 行变异 A(模型取值改写)被拒', 'DOC_S30');
    ok(!rowVerdict(rows[1].replace('| 0 |', '| 9 |'), 1), '⑦ 行变异 B(偏差列改写)被拒', 'DOC_S30');
    ok(!rowVerdict(rows[2].replace('| 符合 |', '| 偏离 |'), 2), '⑦ 行变异 C(判定列改写)被拒', 'DOC_S30');
  }
  ok(body.length > 1200, '⑦ §30 章节长度下界 >1200 B', 'DOC_S30');

  const design = read('docs/cockpit-interaction-redesign.md');
  ok(design.includes('| 5x |') && design.includes('工艺变量层') && design.includes('2026-11-16 02:52'),
    '⑦ 设计文档 5x 行已回填', 'DOC_DESIGN');
  ok(/\|\s*6\s*\|.*⑨ 首子项/.test(design), '⑦ 设计文档第 6 行按真实进度追加', 'DOC_DESIGN');
  ok(/\|\s*6\s*\|.*产生侧 on\/off-delay 计时器已落地/.test(design),
    '⑦ 设计文档第 6 行历史原文未被改写', 'DOC_DESIGN');
  const backlog = read('BACKLOG.md');
  ok(backlog.includes('2026-11-16 02:52 U-14 PDCA') && backlog.includes('工艺变量层'),
    '⑦ BACKLOG 完成记录已回填', 'DOC_BACKLOG');
  // 2026-11-28 换据（不削弱）：PROGRESS 受 64KB 上限约束，本轮把 02:52 的指针行迁入
  //   docs/progress-archive.md（逐字保留）。取证源扩为「主文件 ∪ 归档」——
  //   判据语义不变（该轮指针与记录必须逐字存在于两处之一），不因归档而失效。
  const progress = read('PROGRESS.md') + read('docs/progress-archive.md');
  ok(progress.includes('2026-11-16 02:52') && progress.includes('工艺变量层'),
    '⑦ PROGRESS 当前指针与记录已回填（主文件 ∪ 归档）', 'DOC_PROGRESS');
  ok(fs.existsSync(BRIEF) && fs.statSync(BRIEF).size > 4000, '⑦ 本轮简报落盘且 >4000 B', 'DOC_BRIEF');
  ok(fs.existsSync(BACKUP_MANIFEST) && fs.statSync(BACKUP_MANIFEST).size > 200,
    '⑦ 改前备份 MANIFEST 落盘', 'DOC_MANIFEST');
}

// ---------- ⑧ 零回归边界 ----------
section('⑧ 零回归边界');
{
  // 2026-11-25 轮换据（⑨ UI 绑定，不削弱）：main.js 新增三处标记接线条目后，
  // 「整文件逐字节」边界不再成立。判据形态不变（oracle 仍是改前备份），换为
  // 「剥离 ⑨ 标记块后逐字节相等」；配三条反向自证证明剥离规则不是恒真。
  const MAIN_NOW = read('src/main.js');
  const MAIN_BAK = read('scripts/_attic/_bak-pdca-20261116-0252/main.js');
  eq(stripUiBinding(MAIN_NOW), MAIN_BAK,
    '⑧ src/main.js 剥离 ⑨ UI 绑定块后与改前备份逐字节一致', 'BOUND');
  {
    const mk = uiBindingMarkerCounts(MAIN_NOW);
    ok(mk.imp === 1 && mk.render === 1 && mk.begin === 1 && mk.end === 1 && mk.fimp === 1 && mk.focus === 1,
      '⑧ main.js ⑨ 标记各恰好一次（无重复插入 / 半块残留）', 'BOUND');
    ok(stripUiBinding(MAIN_NOW, { skip: 'block' }).length > MAIN_BAK.length,
      '⑧ 换据反向自证：漏剥挂载块 → 字节数必变大、比对必失败', 'BOUND');
    ok(stripUiBinding(MAIN_NOW, { skip: 'import' }).length > MAIN_BAK.length,
      '⑧ 换据反向自证：漏剥 import 行 → 字节数必变大、比对必失败', 'BOUND');
    ok(Buffer.compare(Buffer.from(stripUiBinding(MAIN_NOW).replace('function drilldownApply(', 'function  drilldownApply('), 'utf8'),
      Buffer.from(MAIN_BAK, 'utf8')) !== 0,
      '⑧ 换据反向自证：剥离区外单字污染 → 逐字节比对必失败', 'BOUND');
  }
  eq(read('src/data/device-monitor.js'), read('scripts/_attic/_bak-pdca-20261116-0252/device-monitor.js'),
    '⑧ device-monitor.js 与改前备份逐字节一致', 'BOUND');
  eq(read('scripts/test-drilldown.mjs'), read('scripts/_attic/_bak-pdca-20261116-0252/test-drilldown.mjs'),
    '⑧ 既有 test-drilldown.mjs 与改前备份逐字节一致', 'BOUND');
  // 历史语义核:剥掉本轮新增 import 与 focusOf 改动后,当前 drilldown.js 应逐字节等于改前备份
  const restored = DRILL_SRC
    .replace(/\/\/ ⑨ 首子项[\s\S]*?import \{ l3VariablesFor \} from '\.\.\/config\/drilldown-process\.js';\n\n/, '')
    .replace(/  const base = \{ cameraId: focus, focus, panels, context \};\n  \/\/ L3 单元层[\s\S]*?  return variables\.length > 0 \? \{ \.\.\.base, variables, variableCount: variables\.length \} : base;/,
      '  return { cameraId: focus, focus, panels, context };');
  eq(restored, BEFORE_DRILL, '⑧ drilldown.js 历史语义核逐字节保留(仅 import + focusOf 两处增量)', 'BOUND');
  eq(LEVELS.map((l) => l.id).join(','), 'root,line,device,process', '⑧ LEVELS 四层结构未改', 'BOUND');
  eq(DRILLDOWN_TREE.children.length, 5, '⑧ DRILLDOWN_TREE 五条产线未改', 'BOUND');
  eq(read('scripts/test-shortcut-hints.mjs'), read('scripts/_attic/_bak-pdca-20261116-0252/test-shortcut-hints.mjs'),
    '⑧ 快捷键白名单守卫未改(零新增快捷键)', 'BOUND');
}

console.log(`结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) {
  console.log('失败归属:', JSON.stringify(TAGS));
  console.log(fails.slice(0, 40).join('\n'));
  if (fails.length > 40) console.log(`... 另有 ${fails.length - 40} 项`);
  process.exit(1);
}
console.log('OK');
