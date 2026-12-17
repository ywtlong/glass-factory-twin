// P1 ⑤b(2026-11-09):告警等级色「单一事实源」守卫
// 溯源 BACKLOG.md「驾驶舱 P1 ⑤ 拆轮子项」登记(按标题检索;行号会漂移,M2 P2-5 已去行号化) /
//       docs/cockpit-interaction-redesign.md §3.3·§5 /
//       docs/authenticity-params.md §16.5(边界)·§17(本轮参数对照表)
//
// M5 可证伪判据(先定判据后落地,非存在性断言):
//   ① 词表:等级仅 alarm/warn、生命周期仅 active/acked/resolved,归一规则与 alarm.js:188 同源;
//   ② 映射唯一:色值全部取自 ui-theme.js,alarm-palette.js 可执行代码中零 hex 字面量;
//      等级 → CSS 变量名与真实 hex 逐位等于独立字面量期望(不 import 业务常量求期望);
//   ③ 生命周期语义:resolved 转弱灰;acked 与 active 均沿用等级本色
//      (改造前 alarm-panel.js 只判 resolved,头注释「acked 黄灯」系失实描述,本轮保持行为逐位一致);
//   ④ 消费点:两处 refresh() 渲染体 + alarm-panel 初始 DOM 注入段均零硬编码等级色,
//      全部调用事实源函数;两文件均 import 事实源;
//   ⑤ 证伪对照(M2 P2-2 订正措辞,不夸大覆盖面):**读取生产源码文本 → 内存构造变异副本
//      (不写盘、不篡改真源码)→ data: URL 动态加载为 ES module → 注入同一判据函数
//      alarmVerdict(mod) 重跑**;原始文本 0 违规,三类人工预设变异各返回精确违规项。
//      覆盖边界:⑤ 只覆盖 alarm-palette.js 映射逻辑;ui-theme.js 色值篡改由 ②⑦ 承担,
//      两处 refresh() 硬编码回归由 ④ 承担,三类变异非穷举。
//      ⑤ 段主体断言集 section5(fn) 可注入判据,恒空判据送入同一函数须产生 ≥4 条失败
//      (M2 P2-1 收口:取代此前恒真同义反复的摆设式反向自证);
//   ⑥ 文档-代码一致性:params §17 / BACKLOG 完成记录 / 设计文档回填前守卫须失败;
//      §17 表行「模型取值」列**结构化解析**对照代码侧事实源(M2 P2-5),
//      并检查历史段落销账与令牌列完整性(M2 P2-6);
//   ⑦ 零视觉变化:ui-theme.js 五个告警等级相关令牌值与独立字面量逐位相等(本轮未改色值);
//   ⑧ 行为级:零 DOM 纯函数 alertRowHtml 真实执行(M2 P2-7),覆盖 snap.alerts 新增渲染分支。
//
// 注意:期望值一律独立写死,避免「登记值自证」(M2 红队历史缺陷范式)。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALARM_LEVEL_KEYS, ALARM_STATE_KEYS, ALARM_LEVEL_TOKENS,
  normalizeAlarmLevel, normalizeAlarmState,
  alarmLevelVar, alarmLevelHex, alarmStateVar, alarmStateHex,
  alarmNormalVar, alarmNormalHex, alarmPaletteSignature,
} from '../src/config/alarm-palette.js';
import { UI_THEME } from '../src/config/ui-theme.js';
import { alertRowHtml } from '../src/ui/device-panel.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}
const eq = (got, want, msg) => assert(got === want, `${msg}(实得 ${String(got)},期望 ${String(want)})`);

// ---------------- 独立字面量期望(唯一权威来源,不取自业务模块) ----------------
const LEVELS = Object.freeze(['alarm', 'warn']);
const STATES = Object.freeze(['active', 'acked', 'resolved']);
const VAR = Object.freeze({
  'alarm.dot': 'var(--scada-red)',
  'alarm.text': 'var(--scada-red-soft)',
  'warn.dot': 'var(--scada-yellow)',
  'warn.text': 'var(--scada-yellow)',
  resolved: 'var(--scada-text-faint)',
  normal: 'var(--scada-green-bright)',
});
const HEX = Object.freeze({
  'alarm.dot': '#ff5a5a',
  'alarm.text': '#ff8a8a',
  'warn.dot': '#ffb03c',
  'warn.text': '#ffb03c',
  resolved: '#5f7085',
  normal: '#5ad06a',
});
// 令牌名 → CSS 变量名的独立复算(与 src/ui/theme.js 的 toVarName 同式)
const varOf = (key) => `var(--scada-${key.replace(/([A-Z])/g, '-$1').toLowerCase()})`;

// ---------------- ① 词表与归一 ----------------
section('① 告警等级 / 生命周期词表与归一');
{
  eq(JSON.stringify(ALARM_LEVEL_KEYS), JSON.stringify(LEVELS), '等级词表恰为 alarm/warn 两档');
  eq(JSON.stringify(ALARM_STATE_KEYS), JSON.stringify(STATES), '生命周期词表恰为 active/acked/resolved');
  eq(Object.isFrozen(ALARM_LEVEL_KEYS), true, '等级词表冻结(防运行时篡改)');
  eq(Object.isFrozen(ALARM_STATE_KEYS), true, '生命周期词表冻结');
  eq(Object.keys(ALARM_LEVEL_TOKENS).sort().join(','), 'alarm,warn', '令牌映射恰好覆盖两档等级');
  eq(normalizeAlarmLevel('alarm'), 'alarm', '归一:alarm 保持');
  eq(normalizeAlarmLevel('warn'), 'warn', '归一:warn 保持');
  eq(normalizeAlarmLevel('info'), 'warn', '归一:非法等级回退 warn(与 alarm.js:188 同口径)');
  eq(normalizeAlarmLevel(undefined), 'warn', '归一:空值回退 warn');
  eq(normalizeAlarmState('active'), 'active', '归一:active 保持');
  eq(normalizeAlarmState('acked'), 'acked', '归一:acked 保持');
  eq(normalizeAlarmState('resolved'), 'resolved', '归一:resolved 保持');
  eq(normalizeAlarmState('unknown'), 'active', '归一:非法态回退 active');
  const alarmJs = read('src/data/alarm.js');
  assert(/level:\s*src\.level === 'alarm' \|\| src\.level === 'warn' \? src\.level : 'warn'/.test(alarmJs),
    '词表与 alarm.js:188 的 level 归一规则同源');
}

// ---------------- ② 映射唯一 + var/hex 独立对照 ----------------
section('② 等级 → 主题令牌映射唯一且与独立字面量逐位相等');
{
  for (const level of LEVELS) {
    for (const role of ['dot', 'text']) {
      eq(alarmLevelVar(level, role), VAR[`${level}.${role}`], `${level}.${role} 的 CSS 变量名`);
      eq(alarmLevelHex(level, role), HEX[`${level}.${role}`], `${level}.${role} 的真实 hex`);
    }
  }
  // 变量名生成规则与主题注入层同式(独立复算,防 var() 写错导致浏览器解析不到)
  eq(varOf('redSoft'), 'var(--scada-red-soft)', 'camelCase → kebab 规则:redSoft');
  eq(varOf('greenBright'), 'var(--scada-green-bright)', 'camelCase → kebab 规则:greenBright');
  eq(varOf('textFaint'), 'var(--scada-text-faint)', 'camelCase → kebab 规则:textFaint');
  const themeJs = read('src/ui/theme.js');
  assert(themeJs.includes('key.replace(/([A-Z])/g, \'-$1\').toLowerCase()'),
    '主题注入层 toVarName 与本文件 varOf 同式(可复算)');
  // 色值不在事实源里写死:全文零 6 位 hex 字面量
  const paletteSrc = read('src/config/alarm-palette.js');
  assert(!/#[0-9a-fA-F]{6}\b/.test(paletteSrc),
    'alarm-palette.js 零 hex 色值字面量(数值唯一源仍是 ui-theme.js)');
  assert(paletteSrc.includes("from './ui-theme.js'"), 'alarm-palette.js 从 ui-theme.js 取色值');
  // 映射指纹:两档等级 × 两角色去重后恰 3 种,不含正常态绿 / 恢复灰
  const sig = alarmPaletteSignature();
  eq(JSON.stringify(sig), JSON.stringify([VAR['alarm.dot'], VAR['alarm.text'], VAR['warn.dot']].sort()),
    '映射指纹基数为 3(红 / 报警文字 / 警示黄)');
  eq(sig.includes(VAR.normal), false, '映射指纹不含正常态绿');
  eq(sig.includes(VAR.resolved), false, '映射指纹不含恢复灰');
}

// ---------------- ③ 生命周期与正常态 ----------------
section('③ 生命周期合成色 / 无报警态(与改造前渲染层逐位一致)');
{
  eq(alarmStateVar('active', 'alarm', 'dot'), VAR['alarm.dot'], 'active·alarm 灯 = 报警红');
  eq(alarmStateVar('active', 'alarm', 'text'), VAR['alarm.text'], 'active·alarm 字 = 更亮报警红');
  eq(alarmStateVar('active', 'warn', 'dot'), VAR['warn.dot'], 'active·warn 灯 = 警示黄');
  eq(alarmStateVar('acked', 'alarm', 'dot'), VAR['alarm.dot'], 'acked·alarm 仍沿用报警红(订正头注释,不改行为)');
  eq(alarmStateVar('acked', 'alarm', 'text'), VAR['alarm.text'], 'acked·alarm 文字仍沿用等级本色');
  eq(alarmStateVar('acked', 'warn', 'dot'), VAR['warn.dot'], 'acked·warn 沿用警示黄');
  eq(alarmStateVar('resolved', 'alarm', 'dot'), VAR.resolved, 'resolved 灯转弱灰');
  eq(alarmStateVar('resolved', 'alarm', 'text'), VAR.resolved, 'resolved 文字转弱灰');
  eq(alarmStateVar('resolved', 'warn', 'text'), VAR.resolved, 'resolved 覆盖等级本色');
  eq(alarmStateHex('resolved', 'alarm', 'dot'), HEX.resolved, 'resolved hex = 弱灰');
  eq(alarmStateHex('active', 'alarm', 'text'), HEX['alarm.text'], 'active hex = 报警文字色');
  eq(alarmNormalVar(), VAR.normal, '无报警徽标 = 运行正常绿');
  eq(alarmNormalHex(), HEX.normal, '无报警徽标 hex = 运行正常绿');
  // M2 P2-4 收口:改造前注释失实,初版只订正头注释、放过列表行注释,且守卫正则只匹配
  // 旧头注释的一种写法(逃逸)。改为**全文件行级扫描**:凡「已确认态 + 黄色」共现且
  // 非「订正/收口/失实/不符」说明行,一律判失实残留。
  const ap = read('src/ui/alarm-panel.js');
  const isStale = (l) => /acked|已确认/.test(l) && /黄/.test(l) &&
    !/订正|收口|失实|不符|原注释|旧注释|已同步|沿用等级色/.test(l);
  const stale = ap.split('\n').filter(isStale);
  eq(stale.length, 0, 'alarm-panel.js 全文零「已确认态→黄」失实注释(非仅头注释一处)');
  // 过滤器反向自证:旧的失实写法必须能被抓出(防止过滤器恒空造成假通过)
  eq(['// acked(已确认)→ 黄灯 + 黄字', '// 列表:acked 黄'].filter(isStale).length, 2,
    '失实注释过滤器反向自证:两种旧写法均能被抓出(非恒空摆设)');
  assert(ap.includes('已确认态仍沿用等级色') && ap.includes('已确认态沿用等级色'),
    '头注释与列表注释均已写明「已确认态沿用等级色」(两处订正痕迹齐全)');
}

// ---------------- ④ 消费点静态守卫(refresh 切片 + 初始 DOM + 零 DOM 纯函数) ----------------
section('④ 渲染消费点零硬编码等级色(refresh 切片 / 初始 DOM / 零 DOM 纯函数)');
{
  const ap = read('src/ui/alarm-panel.js');
  const dp = read('src/ui/device-panel.js');
  const apRefresh = ap.slice(ap.indexOf('function refresh(snap)'), ap.indexOf('function setAckHandler'));
  const dpRefresh = dp.slice(dp.indexOf('function refresh(snap)'), dp.indexOf('function show(snap)'));
  const apInit = ap.slice(ap.indexOf('export function createAlarmPanel()'), ap.indexOf('function refresh(snap)'));
  const dpHtml = dp.slice(dp.indexOf('export function alertRowHtml(a)'), dp.indexOf('// ---------- U-11-05'));
  assert(apRefresh.length > 500 && dpRefresh.length > 500 && apInit.length > 500 && dpHtml.length > 100,
    '两处 refresh / 初始 DOM / 纯函数四处切片有效(防切片失效致假通过)');
  const HARD = /var\(--scada-(?:red|red-soft|yellow|text-faint|green-bright)\)/;
  assert(!HARD.test(apRefresh), 'alarm-panel refresh 内零硬编码 var(--scada-*) 等级色');
  assert(!HARD.test(dpRefresh), 'device-panel refresh 内零硬编码 var(--scada-*) 等级色');
  assert(!HARD.test(dpHtml), 'alertRowHtml 纯函数内零硬编码 var(--scada-*) 等级色');
  // M2 P2-3:refresh() 切片放过 createAlarmPanel() 的初始 DOM 注入段,其中 #albadge
  // 曾残留硬编码绿色。现要求初始徽标同样从事实源派生。
  const badgeAt = apInit.indexOf('id="albadge"');
  const badgeInit = apInit.slice(badgeAt, badgeAt + 260);
  assert(badgeAt > 0 && badgeInit.includes('alarmNormalVar()'), '初始徽标内联色调用事实源 alarmNormalVar()');
  assert(!HARD.test(badgeInit), '初始徽标内联色零硬编码 var(--scada-green-bright)');
  assert(ap.includes("from '../config/alarm-palette.js'"), 'alarm-panel import 告警等级色事实源');
  assert(dp.includes("from '../config/alarm-palette.js'"), 'device-panel import 告警等级色事实源');
  assert(apRefresh.includes('alarmStateVar(') && apRefresh.includes('alarmLevelVar(') && apRefresh.includes('alarmNormalVar('),
    'alarm-panel 列表/徽标/正常态三处均调用事实源');
  // M2 P2-7:报警区单行 HTML 抽为零 DOM 纯函数,由 refresh 真实消费(非只写不读的死代码)
  assert(dpRefresh.includes('alertRowHtml(a)'), 'device-panel refresh 消费零 DOM 纯函数 alertRowHtml');
  assert(dpHtml.includes('alarmLevelVar('), 'alertRowHtml 内部由事实源派生等级色');
  assert(/^export function alertRowHtml\(a\)/m.test(dp), 'alertRowHtml 已导出供 node 回归直接调用');
  for (const level of LEVELS) {
    eq(alarmLevelVar(level), alarmStateVar('active', level), `${level}:active 与等级本色同源`);
  }
  assert(!/e\.level === 'alarm' \?/.test(apRefresh + dpRefresh + dpHtml), '两处均不再各自写 level 三元色映射');
}

// ---------------- ⑤ 读取生产源码 → 内存变异副本 → 注入同一判据重跑 ----------------
section('⑤ 证伪对照:内存变异副本动态加载 + 可复用判据重跑');
{
  // 可复用判据函数:期望值全部为独立字面量;原始模块与变异模块送入同一函数
  function alarmVerdict(mod) {
    const bad = [];
    const E = (got, want, label) => { if (got !== want) bad.push(`${label}:${String(got)}≠${want}`); };
    try {
      E(JSON.stringify(mod.ALARM_LEVEL_KEYS), JSON.stringify(LEVELS), '等级词表');
      E(JSON.stringify(mod.ALARM_STATE_KEYS), JSON.stringify(STATES), '生命周期词表');
      for (const level of LEVELS) {
        for (const role of ['dot', 'text']) {
          E(mod.alarmLevelVar(level, role), VAR[`${level}.${role}`], `${level}.${role} 变量`);
          E(mod.alarmLevelHex(level, role), HEX[`${level}.${role}`], `${level}.${role} hex`);
        }
      }
      E(mod.alarmStateVar('acked', 'alarm', 'dot'), VAR['alarm.dot'], 'acked 沿用等级本色');
      E(mod.alarmStateVar('resolved', 'alarm', 'dot'), VAR.resolved, 'resolved 弱灰');
      E(mod.alarmNormalVar(), VAR.normal, '正常态徽标');
      E(JSON.stringify(mod.alarmPaletteSignature()),
        JSON.stringify([VAR['alarm.dot'], VAR['alarm.text'], VAR['warn.dot']].sort()), '映射指纹');
    } catch (e) { bad.push(`异常:${e.message}`); }
    return bad;
  }

  // 把 import 行替换为独立字面量环境,使模块可由 data: URL 单独动态加载
  const STANDALONE_THEME = Object.freeze({
    red: '#ff5a5a', redSoft: '#ff8a8a', yellow: '#ffb03c',
    greenBright: '#5ad06a', textFaint: '#5f7085',
  });
  const paletteSrc = read('src/config/alarm-palette.js');
  const standalone = (text) => text.replace(
    /^import\s*\{[^}]*\}\s*from\s*'[^']*';\s*$/m,
    `const UI_THEME = ${JSON.stringify(STANDALONE_THEME)};`,
  );
  const loadVariant = async (text) => {
    const code = standalone(text);
    assert(!code.includes("from './ui-theme.js'"), '变异模块已去除相对 import(可由 data: URL 加载)');
    const url = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
    return import(url);
  };

  // 三类变异全部在**内存字符串副本**上构造,不写盘、不篡改真源码(M2 P2-2 措辞边界)
  const mutA = paletteSrc.replace(
    "warn: Object.freeze({ dot: 'yellow', text: 'yellow' })",
    "warn: Object.freeze({ dot: 'red', text: 'red' })",
  );
  const mutB = paletteSrc.replace("resolved: 'textFaint'", "resolved: 'greenBright'");
  const mutC = paletteSrc.replace("Object.freeze(['alarm', 'warn'])", "Object.freeze(['alarm', 'warn', 'info'])");
  assert(mutA !== paletteSrc, '变异 A 注入前提:warn 令牌确实被改写');
  assert(mutB !== paletteSrc, '变异 B 注入前提:resolved 令牌确实被改写');
  assert(mutC !== paletteSrc, '变异 C 注入前提:等级词表确实被扩写');
  const self = read('scripts/test-alarm-palette.mjs');
  assert(/内存变异副本|内存字符串副本|内存构造变异副本/.test(self) && self.includes('不写盘、不篡改真源码'),
    '⑤ 段措辞边界已文档化(内存字符串副本,非篡改生产源码)');
  // 正则由分段拼接构造,避免断言文本自身命中(自指假阳性的收口)
  const WRITE_RE = new RegExp(['fs', '\\.(write|rename|unlink|mkdir)'].join(''));
  assert(!WRITE_RE.test(self), '⑤ 段零写盘调用(实证「内存变异副本」措辞边界)');
  const [original, modA, modB, modC] = await Promise.all([
    loadVariant(paletteSrc), loadVariant(mutA), loadVariant(mutB), loadVariant(mutC),
  ]);

  // ⑤ 段主体断言集:判据函数可注入,返回失败标签数组。
  // M2 P2-1 收口:旧版 assert(!detectsReal(() => [])) 是恒真同义反复(名实不符),
  // 此处把恒空判据**真正送进主体断言集**,要求产生 ≥4 条失败才算反向自证成立。
  function section5(verdict) {
    const bad = [];
    const E = (cond, label) => { if (!cond) bad.push(label); };
    try {
      E(verdict(original).length === 0, '原始生产源码 0 违规');
      const a = verdict(modA), b = verdict(modB), c = verdict(modC);
      E(a.length >= 2, '变异 A 多项违规');
      E(a.some((x) => x.startsWith('warn.dot 变量')), '变异 A 精确命中 warn.dot');
      E(b.some((x) => x.startsWith('resolved 弱灰')), '变异 B 精确命中 resolved');
      E(c.some((x) => x.startsWith('等级词表')), '变异 C 精确命中等级词表');
    } catch (e) { bad.push(`异常:${e.message}`); }
    return bad;
  }
  eq(section5(alarmVerdict).length, 0, '原始判据函数下 ⑤ 段 6 条主体断言全通过');
  const emptyBad = section5(() => []);
  assert(emptyBad.length >= 4,
    `反向自证守卫:恒空判据注入同一 ⑤ 段主体须产生 ≥4 条失败(实得 ${emptyBad.length})`);
  assert(emptyBad.includes('变异 C 精确命中等级词表'), '恒空判据下变异 C 检出断言同步失效');
}

// ---------------- ⑥ 文档-代码一致性(表行结构化解析,回填前须失败) ----------------
section('⑥ 文档-代码一致性(§17 表行结构化对照 / 完成记录 / 设计文档)');
{
  const params = read('docs/authenticity-params.md');
  const s17 = params.indexOf('### 17.');
  assert(s17 > 0 && params.includes('alarm-palette.js'), 'params §17 已登记 ⑤b 参数对照表与单一事实源');
  assert(params.includes('⑤b 报警等级色同源落地'), 'params §17 已回填 ⑤b 落地结论');
  // M2 P2-5:旧版纯 includes 不校验表行与行号;改为**结构化解析 §17 首个表格块**
  const tableLines = [];
  for (const l of params.slice(s17).split('\n')) {
    if (/^\|/.test(l)) tableLines.push(l);
    else if (tableLines.length) break;
  }
  const rows = tableLines.filter((l) => !/^\|\s*---/.test(l) && !/^\|\s*参数\s*\|/.test(l));
  eq(rows.length, 10, '§17 参数对照表恰 10 行(结构化解析,非 includes 存在性)');
  const varsInTable = new Set();
  for (const r of rows) {
    const cells = r.split('|').slice(1, -1).map((s) => s.trim());
    eq(cells.length, 5, `§17 表行五列:${cells[0].slice(0, 12)}`);
    assert(/符合|偏离|待补/.test(cells[4]), `§17 判定列三态之一:${cells[0].slice(0, 12)}`);
    assert(!cells[3].includes('待补'), `§17 偏差列无待补:${cells[0].slice(0, 12)}`);
    for (const m of cells[2].matchAll(/var\(--scada-[a-z-]+\)/g)) varsInTable.add(m[0]);
  }
  eq(rows.filter((r) => /\|\s*\*\*符合/.test(r)).length, 10, '§17 十行判定全「符合」');
  eq(varsInTable.size, 5, '§17「模型取值」列登记 5 个告警等级色 CSS 变量(令牌列不遗漏)');
  eq([...varsInTable].sort().join(','),
    ['var(--scada-red)', 'var(--scada-red-soft)', 'var(--scada-yellow)',
      'var(--scada-green-bright)', 'var(--scada-text-faint)'].sort().join(','),
    '§17 登记变量名集合与独立字面量期望逐位相等');
  const codeVars = new Set([
    ...LEVELS.flatMap((l) => ['dot', 'text'].map((r) => alarmLevelVar(l, r))),
    alarmStateVar('resolved', 'alarm'), alarmNormalVar(),
  ]);
  for (const v of varsInTable) assert(codeVars.has(v), `§17 登记的 ${v} 可由代码侧事实源复算得出`);

  const backlog = read('BACKLOG.md');
  assert(backlog.includes('2026-11-09') && backlog.includes('⑤b 报警等级色同源落地'),
    'BACKLOG 已回填 ⑤b 完成记录(非仅「未执行」登记)');
  const design = read('docs/cockpit-interaction-redesign.md');
  assert(design.includes('⑤b 已落地(2026-11-09)'), '设计文档 §5 ⑤b 状态已回填');
  // M2 P2-5:行号锚点随文档增长持续漂移(所称 :231 实为 glTF 闸门行)→ 活跃文档去行号化
  const brief = read('docs/2026-11-09-0149-PDCA-⑤b告警等级色同源简报.md');
  const activeDocs = [params, backlog, design, brief].join('\n');
  assert(!/BACKLOG\.md[^\n]{0,24}:231|拆轮登记\s*:231|:231\s*⑤b/.test(activeDocs),
    '活跃文档锚点已去行号化(原 :231 漂移为 glTF 闸门行,改按标题检索)');
  // M2 P2-6:历史段落销账 + §16.5 令牌列完整
  assert(design.includes('⑤b 已于 2026-11-09 落地销账'), '§3.3 历史段落已追加销账补记');
  const sec165 = params.slice(params.indexOf('### 16.5'), s17);
  for (const t of ['--scada-red', '--scada-red-soft', '--scada-yellow', '--scada-green-bright', '--scada-text-faint']) {
    assert(sec165.includes(t), `§16.5 告警等级色令牌列完整:${t}`);
  }
}

// ---------------- ⑦ 零视觉变化(令牌数值未改) ----------------
section('⑦ 零视觉变化:主题令牌数值逐位未改');
{
  eq(UI_THEME.red, HEX['alarm.dot'], 'alarm 红令牌数值未改');
  eq(UI_THEME.redSoft, HEX['alarm.text'], 'alarm 文字令牌数值未改');
  eq(UI_THEME.yellow, HEX['warn.dot'], 'warn 黄令牌数值未改');
  eq(UI_THEME.greenBright, HEX.normal, '正常态绿令牌数值未改');
  eq(UI_THEME.textFaint, HEX.resolved, '恢复弱灰令牌数值未改');
  const theme = read('src/config/ui-theme.js');
  assert(theme.includes('告警等级色「数值唯一源」'), 'ui-theme.js 已登记告警等级色数值源边界');
}

// ---------------- ⑧ 行为级:零 DOM 渲染分支真实执行(M2 P2-7) ----------------
section('⑧ 零 DOM 纯函数 alertRowHtml 行为级复算(覆盖 snap.alerts 新增渲染分支)');
{
  // 动因:test-device-anchor.mjs 在 node 下跳过 DOM 冒烟,本轮唯一新增渲染路径
  // (device-panel.js 的 snap.alerts 分支)在 node 回归里从未被执行。此处直接调用
  // 抽出的零 DOM 纯函数,逐分支核对输出 HTML 的颜色来源与文本。
  for (const level of LEVELS) {
    const html = alertRowHtml({ level, text: '测试报警文本' });
    const want = alarmLevelVar(level, 'dot');
    eq(want, VAR[`${level}.dot`], `${level}:派生色与独立字面量一致`);
    assert(html.includes(`background:${want};`), `${level}:灯底色取自事实源`);
    assert(html.includes(`box-shadow:0 0 5px ${want};`), `${level}:灯光晕取自事实源`);
    assert(html.includes(`color:${want};`), `${level}:文字色取自事实源`);
    assert(html.includes('测试报警文本'), `${level}:报警文本原样渲染`);
    eq((html.match(/var\(--scada-[a-z-]+\)/g) || []).length, 3, `${level}:单行恰 3 处颜色引用`);
    assert(!/#[0-9a-fA-F]{6}\b/.test(html), `${level}:渲染 HTML 零 hex 字面量`);
  }
  assert(alertRowHtml({ level: 'info', text: '' }).includes(VAR['warn.dot']),
    '非法等级回退 warn 色(与 alarm.js:188 归一一致)');
  assert(!alertRowHtml(null).includes('undefined'), '空告警输入不产生 undefined 文本');
  assert(!alertRowHtml({ level: 'alarm' }).includes('undefined'), '缺 text 字段不产生 undefined 文本');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
