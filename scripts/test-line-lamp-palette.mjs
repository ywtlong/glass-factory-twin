// P1 ⑤c 首子项(2026-11-09):产线灯三态「单一事实源」守卫
// 溯源 BACKLOG.md「驾驶舱 P1 ⑤ 拆轮子项」登记(按标题检索;行号会漂移) /
//       docs/cockpit-interaction-redesign.md §3.3·§5 /
//       docs/authenticity-params.md §16.5(边界)·§18(本轮参数对照表)
//
// M5 可证伪判据(先定判据后落地,非存在性断言):
//   ① 词表:产线灯仅 run/idle/wait 三态,冻结;归一非法/空一律回退 wait;
//   ② 映射唯一:三态 → 主题令牌键 / CSS 变量名 / hex / 中文标签 / CSS 类名
//      与独立字面量期望逐位相等(不 import 业务常量求期望);事实源源码零
//      6 位 hex 字面量、零完整 var(--scada-*) 字面量,varOf 与 theme.js 同式;
//   ③ 分档规则:lineLampOf(inLine, load, runLoad) 与改造前三元表达式逐位一致
//      (含 >= 边界);真实 LineStatus.snapshot() 三态行为级复算;
//   ④ 消费点:line-status.js 派生行、line-panel.js 的 CSS 规则 / 初始 DOM /
//      refresh 三处零硬编码三态字面量,全部调用事实源;两文件均 import 事实源。
//      P2-2:硬编码检查抽成可复用过滤器 hardcodeFindings(seg),把旧写法注入
//      消费段切片(内存字符串副本)重跑同一过滤器须精确检出,恒空过滤器注入
//      同一主体断言集须失败(取代原 OLD_SNIPPET.includes 常量恒真自证)。
//      P2-3:refresh() 改由零 DOM 纯函数 lineLampRowAttrs() 真实消费,守卫对
//      渲染切片做结构化调用断言(非仅 includes),⑧ 段行为级逐态复算其输出。
//   ⑤ 证伪对照(M2 收口后的四层成熟度第 ③ 层):**读取生产源码文本 → 内存构造
//      变异字符串副本(不写盘、不篡改真源码)→ data: URL 动态加载 → 注入同一
//      可复用判据 lineLampVerdict(mod) 重跑**;原始 0 违规,三类预设变异各返回
//      精确违规项。⑤ 段主体断言集 section5(fn) 可注入判据,恒空判据送入同一
//      函数须产生 ≥4 条失败(取代恒真摆设式反向自证)。
//      P2-1:三类变异的违规标签集合须与**独立字面量预期**逐位相等(归因排他,
//      多一项/少一项/串扰均失败),不再只做 some() 部分抽检。
//      覆盖边界:⑤ 只覆盖 line-lamp-palette.js 的纯函数/词表;ui-theme.js 色值
//      篡改由 ②⑦ 承担,渲染层硬编码回归由 ④ 承担,refresh 属性纯函数由 ⑧
//      承担,三类变异非穷举。
//   ⑥ 文档-代码一致性:params §18 / BACKLOG 完成记录 / 设计文档回填前守卫须失败;
//      §18 表行「模型取值」列**结构化解析**对照代码侧事实源(非 includes 存在性);
//      P2-4:十行表**逐行**建立「独立字面量期望 ↔ 代码行为输出 ↔ 表内登记值」
//      三重异源锚点,抹掉任一行登记值须被精确检出(防登记值自证);
//      P2-3:⑥ 段基准改取独立字面量 VAR 集合,不以被测模块 lineLampVar() 为基准。
//   ⑦ 零视觉变化:ui-theme.js 三个令牌值与独立字面量逐位相等;
//      lineLampCssRules() / lineLampInitialHtml() 输出与改造前 CSS / DOM 逐位相等;
//      边界外语义层(安灯塔六色)源码未被本轮改动,不得硬对照;
//      ~~订单灯五态源码未被本轮改动~~ **订单灯五态已于 2026-11-12 由独立事实源
//      config/order-lamp-palette.js 收敛**,⑦ 段按「接线 + 双向符号隔离」换据。
//   ⑧ 行为级:零 DOM 纯函数真实执行 + 真实 LineStatus 三态快照,非仅静态存在性;
//      P2-3 追加 lineLampRowAttrs() 逐态类名/标签/键集合排他复算与非法态归一。
//
// 注意:期望值一律独立写死,避免「登记值自证」(M2 红队历史缺陷范式);
//       自指断言的正则一律分段拼接构造,避免断言文本自身命中造成假阳性。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LINE_LAMP_KEYS, LINE_LAMP_LABELS, LINE_LAMP_TOKENS, LINE_LAMP_INITIAL,
  normalizeLineLamp, lineLampOf, lineLampVar, lineLampHex, lineLampLabel,
  lineLampClass, lineLampInitialHtml, lineLampCssRules, lineLampSignature,
  lineLampRowAttrs,
} from '../src/config/line-lamp-palette.js';
import { UI_THEME } from '../src/config/ui-theme.js';
import { LineStatus } from '../src/data/line-status.js';
import { SIM } from '../src/config/simulation-config.js';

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
const KEYS = Object.freeze(['run', 'idle', 'wait']);
const LABEL = Object.freeze({ run: '运行中', idle: '轻载', wait: '待料' });
const VAR = Object.freeze({
  run: 'var(--scada-green)',
  idle: 'var(--scada-yellow)',
  wait: 'var(--scada-text-faint)',
});
const HEX = Object.freeze({
  run: '#7fbf7f',
  idle: '#ffb03c',
  wait: '#5f7085',
});
const CLASS = Object.freeze({
  run: 'lp-lamp run', idle: 'lp-lamp idle', wait: 'lp-lamp wait',
});
// 改造前 line-panel.js 的 CSS 三行规则(取自 scripts/_attic/_bak-pdca-20261109-0433/line-panel.js)
const CSS_BEFORE =
  '#linepanel .lp-lamp.run{background:var(--scada-green);box-shadow:0 0 6px var(--scada-green);animation:scadaPulse 1.6s ease-in-out infinite;}' +
  '#linepanel .lp-lamp.idle{background:var(--scada-yellow);box-shadow:0 0 5px var(--scada-yellow);}' +
  '#linepanel .lp-lamp.wait{background:var(--scada-text-faint);}';
// 改造前初始灯 DOM
const INITIAL_HTML_BEFORE = '<span class="lp-lamp wait" title="待料"></span>';
// 主题令牌名 → CSS 变量名的独立复算(与 src/ui/theme.js 的 toVarName 同式)
const varOf = (key) => `var(--scada-${key.replace(/([A-Z])/g, '-$1').toLowerCase()})`;

// ---------------- 消费点切片与硬编码过滤器(④ 静态守卫 / ⑥ 逐行锚点共用) ----------------
// 定义在文件顶层而非段内,使 ⑥ 段 §18 第 9 行异源锚点能复用同一判据(单一事实源)。
// 期望与规则一律独立字面量,不取自被测模块。
const ls = read('src/data/line-status.js');
const lp = read('src/ui/line-panel.js');
const lpInit = lp.slice(lp.indexOf('export function createLinePanel()'), lp.indexOf('function refresh(snap)'));
const lpRefresh = lp.slice(lp.indexOf('function refresh(snap)'), lp.indexOf('return { root, refresh }'));
const HARDCODE_RULES = Object.freeze([
  ['.lp-lamp.run{background:', '硬编码 run CSS 规则'],
  ['.lp-lamp.idle{background:', '硬编码 idle CSS 规则'],
  ['.lp-lamp.wait{background:', '硬编码 wait CSS 规则'],
  ['title="待料"', '硬编码初始灯 DOM'],
  ["{ run: '运行中'", '硬编码 title 映射表'],
  ["'lp-lamp ' + ln.lamp", '硬编码类名拼接'],
]);
function hardcodeFindings(seg) {
  return HARDCODE_RULES.filter(([needle]) => seg.includes(needle)).map(([, label]) => label);
}
// 旧写法注入靶标(独立字面量;仅用于内存字符串副本,不写盘、不篡改真源码)
const OLD_CSS_SNIPPET = '#linepanel .lp-lamp.run{background:var(--scada-green);';
const OLD_CLASS_SNIPPET = "'lp-lamp ' + ln.lamp";

// ---------------- ① 词表与归一 ----------------
section('① 产线灯三态词表与归一');
{
  eq(JSON.stringify(LINE_LAMP_KEYS), JSON.stringify(KEYS), '三态词表恰为 run/idle/wait');
  eq(Object.isFrozen(LINE_LAMP_KEYS), true, '词表冻结(防运行时篡改)');
  eq(Object.isFrozen(LINE_LAMP_LABELS), true, '中文标签表冻结');
  eq(Object.isFrozen(LINE_LAMP_TOKENS), true, '令牌映射表冻结');
  eq(Object.keys(LINE_LAMP_LABELS).sort().join(','), 'idle,run,wait', '标签表恰好覆盖三态');
  eq(Object.keys(LINE_LAMP_TOKENS).sort().join(','), 'idle,run,wait', '令牌表恰好覆盖三态');
  eq(LINE_LAMP_INITIAL, 'wait', '初始灯态 = wait(待料)');
  for (const k of KEYS) eq(normalizeLineLamp(k), k, `归一:${k} 保持`);
  eq(normalizeLineLamp('unknown'), 'wait', '归一:非法态回退 wait');
  eq(normalizeLineLamp(undefined), 'wait', '归一:空值回退 wait');
  eq(normalizeLineLamp(null), 'wait', '归一:null 回退 wait');
  eq(normalizeLineLamp('run '), 'wait', '归一:带空格的伪合法态回退 wait');
}

// ---------------- ② 映射唯一 + var/hex/标签/类名 独立对照 ----------------
section('② 三态映射唯一且与独立字面量逐位相等');
{
  for (const k of KEYS) {
    eq(lineLampVar(k), VAR[k], `${k} 的 CSS 变量名`);
    eq(lineLampHex(k), HEX[k], `${k} 的真实 hex`);
    eq(lineLampLabel(k), LABEL[k], `${k} 的中文标签`);
    eq(lineLampClass(k), CLASS[k], `${k} 的 CSS 类名`);
    eq(varOf(LINE_LAMP_TOKENS[k]), VAR[k], `${k} 令牌键按 toVarName 独立复算一致`);
  }
  eq(varOf('textFaint'), 'var(--scada-text-faint)', 'camelCase → kebab 规则:textFaint');
  eq(varOf('green'), 'var(--scada-green)', 'camelCase → kebab 规则:green');
  const themeJs = read('src/ui/theme.js');
  assert(themeJs.includes("key.replace(/([A-Z])/g, '-$1').toLowerCase()"),
    '主题注入层 toVarName 与本文件 varOf 同式(可复算)');
  // 色值不在事实源里写死:全文零 6 位 hex 字面量(注释里的 #8a95a3 之类亦不允许)
  const src = read('src/config/line-lamp-palette.js');
  assert(!/#[0-9a-fA-F]{6}\b/.test(src), '事实源零 6 位 hex 色值字面量(数值源仍是 ui-theme.js)');
  // 零完整 var(--scada-xxx) 字面量:只允许模板串 var(--scada-${name}) 这一形式
  const HARD_VAR = new RegExp(['var\\(', '--scada-', '[a-z-]+\\)'].join(''));
  assert(!HARD_VAR.test(src), '事实源零完整 var(--scada-*) 字面量(由 varOf 生成)');
  assert(src.includes("from './ui-theme.js'"), '事实源从 ui-theme.js 取色值');
  const sig = lineLampSignature();
  eq(sig.length, 3, '映射指纹基数为 3(绿 / 黄 / 弱灰)');
  eq([...sig].sort().join(','), [VAR.run, VAR.idle, VAR.wait].sort().join(','),
    '映射指纹三态变量名集合与独立字面量逐位相等');
}

// ---------------- ③ 分档规则(与改造前三元表达式逐位一致) ----------------
section('③ 分档规则与真实 LineStatus 行为级复算');
{
  // 独立复算旧表达式(不 import 业务模块求期望)
  const legacy = (inLine, load, runLoad) => inLine === 0 ? 'wait' : load >= runLoad ? 'run' : 'idle';
  const cases = [
    [0, 0, 0.6], [0, 1, 0.6], [1, 0.1, 0.6], [8, 0.5, 0.6],
    [2, 0.6, 0.6], [2, 0.5999, 0.6], [16, 1, 0.6], [100, 1, 0.6],
    [1, 0.5, 0], [1, 0.5, 1],
  ];
  for (const [a, b, c] of cases) {
    eq(lineLampOf(a, b, c), legacy(a, b, c), `分档(${a},${b},${c}) 与改造前逐位一致`);
  }
  eq(lineLampOf(2, 0.6, 0.6), 'run', '负载恰等于 runLoad → run(>= 边界)');
  eq(lineLampOf(0, 1, 0.6), 'wait', '无在制时即使负载为 1 仍 wait(旧表达式优先判 inLine)');
  const status = new LineStatus(SIM);
  const empty = status.snapshot({ perState: {} });
  eq(empty.lines.length, 5, '真实 LineStatus 快照 5 条产线');
  eq(empty.lines.every((l) => l.lamp === 'wait'), true, '空厂全待料(wait)');
  eq(empty.lines.every((l) => LINE_LAMP_KEYS.includes(l.lamp)), true, '空厂灯值均属唯一词表');
  const light = status.snapshot({ perState: { 钢化: 8 } });
  eq(light.lines.find((l) => l.key === 'tempering').lamp, 'idle', '钢化线 8/16 → 轻载(idle)');
  const full = status.snapshot({ perState: { 钢化: 16 } });
  eq(full.lines.find((l) => l.key === 'tempering').lamp, 'run', '钢化线 16/16 → 运行(run)');
  eq(full.lines.every((l) => LINE_LAMP_KEYS.includes(l.lamp)), true, '全线灯值均属唯一词表');
}

// ---------------- ④ 消费点静态守卫 + P2-2 旧写法注入过滤器重跑 ----------------
section('④ 派生层与渲染消费点零硬编码三态字面量 / 旧写法注入重跑');
{
  assert(lpInit.length > 500 && lpRefresh.length > 300, 'line-panel 初始段 / refresh 段切片有效(防切片失效致假通过)');
  const OLD_TERNARY = new RegExp(['inLine === 0', "\\? 'wait'", "\\? 'run'"].join('.*'));
  assert(!OLD_TERNARY.test(ls), 'line-status 不再各自写三态三元表达式');
  assert(ls.includes('lineLampOf(inLine, load, runLoad)'), 'line-status 派生调用事实源 lineLampOf()');
  assert(ls.includes("from '../config/line-lamp-palette.js'"), 'line-status import 事实源');
  assert(lp.includes("from '../config/line-lamp-palette.js'"), 'line-panel import 事实源');
  assert(lp.includes('lineLampRowAttrs,'), 'line-panel import 零 DOM 属性纯函数(P2-3)');
  // 真实切片:同一过滤器逐规则核对,12 条细分断言 + 2 条零违规排他
  for (const [seg, name] of [[lpInit, '初始/CSS 段'], [lpRefresh, 'refresh 段']]) {
    const findings = hardcodeFindings(seg);
    eq(findings.length, 0, `${name} 过滤器零违规(实得 ${findings.length} 项)`);
    for (const [, label] of HARDCODE_RULES) {
      assert(!findings.includes(label), `${name} 零硬编码:${label}`);
    }
  }
  assert(lpInit.includes('lineLampCssRules()'), 'CSS 段消费零 DOM 纯函数 lineLampCssRules()');
  assert(lpInit.includes('lineLampInitialHtml()'), '初始 DOM 消费零 DOM 纯函数 lineLampInitialHtml()');
  // P2-3:渲染分支由零 DOM 纯函数产出,且输出确实写入 DOM 属性(结构化,非仅存在性)
  assert(lpRefresh.includes('lineLampRowAttrs(ln.lamp)'), 'refresh 消费零 DOM 纯函数 lineLampRowAttrs()');
  assert(lpRefresh.includes('lamp.className = lampAttrs.className'), 'refresh 把纯函数类名写入 DOM');
  assert(lpRefresh.includes('lamp.title = lampAttrs.title'), 'refresh 把纯函数标签写入 DOM');
  assert(!lpRefresh.includes('lineLampClass(ln.lamp)'), 'refresh 不再直接拼接类名(旧写法已消除)');
  assert(!lpRefresh.includes('lineLampLabel(ln.lamp)'), 'refresh 不再直接取标签(旧写法已消除)');
  // P2-2:把旧写法注入消费段切片的内存字符串副本,重跑同一过滤器须精确检出(排他)
  const injectedInit = lpInit + '\n' + OLD_CSS_SNIPPET;
  const injectedRefresh = lpRefresh + '\n' + OLD_CLASS_SNIPPET;
  eq(hardcodeFindings(injectedInit).join(','), '硬编码 run CSS 规则',
    'P2-2 旧 CSS 写法注入初始段 → 同一过滤器精确检出 1 项(排他)');
  eq(hardcodeFindings(injectedRefresh).join(','), '硬编码类名拼接',
    'P2-2 旧类名拼接注入 refresh 段 → 同一过滤器精确检出 1 项(排他)');
  // P2-2 过滤器反向自证:恒空过滤器注入同一主体断言集须产 ≥2 条失败
  function section4(find) {
    const bad = [];
    const E = (cond, label) => { if (!cond) bad.push(label); };
    E(find(injectedInit).join(',') === '硬编码 run CSS 规则', '注入初始段可检出');
    E(find(injectedRefresh).join(',') === '硬编码类名拼接', '注入 refresh 段可检出');
    E(find(lpInit).length === 0, '真实初始段零违规');
    E(find(lpRefresh).length === 0, '真实 refresh 段零违规');
    return bad;
  }
  eq(section4(hardcodeFindings).length, 0, '④ 段主体断言集(过滤器可注入)全通过');
  const emptyBad4 = section4(() => []);
  assert(emptyBad4.length >= 2,
    `P2-2 过滤器反向自证:恒空过滤器注入同一主体须产 ≥2 失败(实得 ${emptyBad4.length})`);
  assert(emptyBad4.includes('注入初始段可检出'), '恒空过滤器下旧写法检出断言同步失效');
}

// ---------------- ⑤ 读取生产源码 → 内存变异副本 → 注入同一判据重跑 ----------------
section('⑤ 证伪对照:内存变异副本动态加载 + 可复用判据重跑');
{
  // 可复用判据函数:期望值全部为独立字面量;原始模块与变异模块送入同一函数
  function lineLampVerdict(mod) {
    const bad = [];
    const E = (got, want, label) => { if (got !== want) bad.push(`${label}:${String(got)}≠${want}`); };
    try {
      E(JSON.stringify(mod.LINE_LAMP_KEYS), JSON.stringify(KEYS), '三态词表');
      for (const k of KEYS) {
        E(mod.lineLampVar(k), VAR[k], `${k} 变量名`);
        E(mod.lineLampHex(k), HEX[k], `${k} hex`);
        E(mod.lineLampLabel(k), LABEL[k], `${k} 标签`);
        E(mod.lineLampClass(k), CLASS[k], `${k} 类名`);
      }
      E(mod.lineLampInitialHtml(), INITIAL_HTML_BEFORE, '初始灯 DOM');
      E(mod.lineLampCssRules(), CSS_BEFORE, '三态 CSS 规则');
      E(mod.lineLampOf(0, 1, 0.6), 'wait', '无在制优先 wait');
      E(mod.lineLampOf(2, 0.6, 0.6), 'run', '边界 run');
      E(JSON.stringify(mod.lineLampSignature()),
        JSON.stringify([VAR.run, VAR.idle, VAR.wait].sort()), '映射指纹');
    } catch (e) { bad.push(`异常:${e.message}`); }
    return bad;
  }

  // 把 import 行替换为独立字面量环境,使模块可由 data: URL 单独动态加载
  const STANDALONE_THEME = Object.freeze({
    green: '#7fbf7f', yellow: '#ffb03c', textFaint: '#5f7085',
  });
  const paletteSrc = read('src/config/line-lamp-palette.js');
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

  // 三类变异全部在**内存字符串副本**上构造,不写盘、不篡改真源码
  const mutA = paletteSrc.replace(
    "Object.freeze(['run', 'idle', 'wait'])",
    "Object.freeze(['run', 'idle', 'wait', 'fault'])",
  );
  const mutB = paletteSrc.replace("run: 'green'", "run: 'yellow'");
  const mutC = paletteSrc.replace("run: '运行中'", "run: '运行'");
  assert(mutA !== paletteSrc, '变异 A 注入前提:词表确实被扩写');
  assert(mutB !== paletteSrc, '变异 B 注入前提:run 令牌确实被错配');
  assert(mutC !== paletteSrc, '变异 C 注入前提:run 标签确实被篡改');
  const self = read('scripts/test-line-lamp-palette.mjs');
  assert(/内存变异副本|内存字符串副本|内存构造变异副本/.test(self) && self.includes('不写盘、不篡改真源码'),
    '⑤ 段措辞边界已文档化(内存字符串副本,非篡改生产源码)');
  // 正则由分段拼接构造,避免断言文本自身命中(自指假阳性的收口)
  const WRITE_RE = new RegExp(['fs', '\\.(write|rename|unlink|mkdir)'].join(''));
  assert(!WRITE_RE.test(self), '⑤ 段零写盘调用(实证「内存变异副本」措辞边界)');
  const [original, modA, modB, modC] = await Promise.all([
    loadVariant(paletteSrc), loadVariant(mutA), loadVariant(mutB), loadVariant(mutC),
  ]);

  // P2-1 归因排他:三类变异的违规标签集合由**独立字面量**给出(按变异语义独立推理),
  // 不从被测模块或实跑输出反推期望;多一项 / 少一项 / 跨变异串扰均须失败。
  const EXPECTED_A = Object.freeze(['三态词表', '异常']);
  const EXPECTED_B = Object.freeze(['run 变量名', 'run hex', '三态 CSS 规则', '映射指纹']);
  const EXPECTED_C = Object.freeze(['run 标签']);
  const labelsOf = (bad) => bad.map((x) => x.startsWith('异常:') ? '异常' : x.split(':')[0]);
  const sameSet = (got, want) =>
    got.length === want.length && [...got].sort().join('|') === [...want].sort().join('|');

  // ⑤ 段主体断言集:判据函数可注入,返回失败标签数组。
  // 恒空判据**真正送进主体断言集**,要求产生 ≥4 条失败才算反向自证成立。
  function section5(verdict) {
    const bad = [];
    const E = (cond, label) => { if (!cond) bad.push(label); };
    try {
      E(verdict(original).length === 0, '原始生产源码 0 违规');
      const a = verdict(modA), b = verdict(modB), c = verdict(modC);
      // 归因排他:恰 N 项,不多不少(取代原 some() 部分抽检)
      E(sameSet(labelsOf(a), EXPECTED_A), `变异 A 归因排他:恰 2 项(实得 ${labelsOf(a).join('/')})`);
      E(sameSet(labelsOf(b), EXPECTED_B), `变异 B 归因排他:恰 4 项(实得 ${labelsOf(b).join('/')})`);
      E(sameSet(labelsOf(c), EXPECTED_C), `变异 C 归因排他:恰 1 项(实得 ${labelsOf(c).join('/')})`);
      // 跨变异不串扰
      E(!a.some((x) => x.startsWith('run 标签')), '变异 A 不串扰 run 标签');
      E(!b.some((x) => x.startsWith('三态词表')), '变异 B 不串扰三态词表');
      E(!c.some((x) => x.startsWith('初始灯 DOM')), '变异 C 不影响初始灯 DOM(归因精确)');
      // 精确命中抽检(检出能力,与排他断言互补)
      E(a.some((x) => x.startsWith('三态词表')), '变异 A 精确命中三态词表');
      E(b.some((x) => x.startsWith('run 变量名')), '变异 B 精确命中 run 变量名');
      E(b.some((x) => x.startsWith('run hex')), '变异 B 同步命中 run hex');
      E(c.some((x) => x.startsWith('run 标签')), '变异 C 精确命中 run 标签');
    } catch (e) { bad.push(`异常:${e.message}`); }
    return bad;
  }
  eq(section5(lineLampVerdict).length, 0, '原始判据函数下 ⑤ 段 11 条主体断言全通过');
  const emptyBad = section5(() => []);
  assert(emptyBad.length >= 4,
    `反向自证守卫:恒空判据注入同一 ⑤ 段主体须产生 ≥4 条失败(实得 ${emptyBad.length})`);
  assert(emptyBad.includes('变异 C 精确命中 run 标签'), '恒空判据下变异 C 检出断言同步失效');
}

// ---------------- ⑥ 文档-代码一致性(表行结构化 + P2-4 逐行异源锚点,回填前须失败) ----------------
section('⑥ 文档-代码一致性(§18 逐行异源锚点 / 完成记录 / 设计文档)');
{
  const params = read('docs/authenticity-params.md');
  const s18 = params.indexOf('### 18.');
  assert(s18 > 0 && params.includes('line-lamp-palette.js'), 'params §18 已登记 ⑤c 参数对照表与单一事实源');
  assert(params.includes('⑤c 产线灯三态词表单一事实源落地'), 'params §18 已回填 ⑤c 落地结论');
  const tableLines = [];
  for (const l of params.slice(s18).split('\n')) {
    if (/^\|/.test(l)) tableLines.push(l);
    else if (tableLines.length) break;
  }
  const rows = tableLines.filter((l) => !/^\|\s*---/.test(l) && !/^\|\s*参数\s*\|/.test(l));
  eq(rows.length, 10, '§18 参数对照表恰 10 行(结构化解析,非 includes 存在性)');
  const varsInTable = new Set();
  for (const r of rows) {
    const cells = r.split('|').slice(1, -1).map((s) => s.trim());
    eq(cells.length, 5, `§18 表行五列:${cells[0].slice(0, 12)}`);
    assert(/符合|偏离|待补/.test(cells[4]), `§18 判定列三态之一:${cells[0].slice(0, 12)}`);
    assert(!cells[3].includes('待补'), `§18 偏差列无待补:${cells[0].slice(0, 12)}`);
    for (const m of cells[2].matchAll(/var\(--scada-[a-z-]+\)/g)) varsInTable.add(m[0]);
  }
  eq(rows.filter((r) => /\|\s*\*\*符合/.test(r)).length, 10, '§18 十行判定全「符合」');
  eq(varsInTable.size, 3, '§18「模型取值」列登记 3 个产线灯 CSS 变量(令牌列不遗漏)');
  eq([...varsInTable].sort().join(','), [VAR.run, VAR.idle, VAR.wait].sort().join(','),
    '§18 登记变量名集合与独立字面量期望逐位相等');
  // P2-3:基准改取独立字面量集合,不再以被测模块 lineLampVar() 为基准
  const codeVars = new Set(Object.values(VAR));
  eq(codeVars.size, 3, '独立字面量基准恰 3 个 CSS 变量(P2-3 不以被测函数为基准)');
  for (const v of varsInTable) assert(codeVars.has(v), `§18 登记的 ${v} 可由独立字面量基准复算得出`);

  // ---------- P2-4:十行逐行异源锚点(独立字面量 ↔ 代码行为输出 ↔ 表内登记值) ----------
  // expect 全为独立字面量或改前备份文本解析,不取自被测模块常量;probe 为该行
  // 「模型取值」列必须包含的登记值,使每行不再只是格式/判定列校验。
  const ROW_ANCHORS = Object.freeze([
    { param: '三态词表', expect: JSON.stringify(KEYS), actual: () => JSON.stringify(LINE_LAMP_KEYS),
      probe: "['run','idle','wait']" },
    { param: '三态中文标签', expect: JSON.stringify(LABEL),
      actual: () => JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, lineLampLabel(k)]))),
      probe: 'lineLampLabel()' },
    { param: 'run 令牌', expect: VAR.run, actual: () => lineLampVar('run'), probe: 'var(--scada-green)' },
    { param: 'idle 令牌', expect: VAR.idle, actual: () => lineLampVar('idle'), probe: 'var(--scada-yellow)' },
    { param: 'wait 令牌', expect: VAR.wait, actual: () => lineLampVar('wait'), probe: 'var(--scada-text-faint)' },
    { param: '初始灯态', expect: INITIAL_HTML_BEFORE, actual: () => lineLampInitialHtml(), probe: 'lineLampInitialHtml()' },
    { param: '三态分档规则', expect: 'wait,run,idle,wait,run',
      actual: () => [[0, 1, .6], [2, .6, .6], [1, .1, .6], [0, 0, .6], [16, 1, .6]]
        .map(([a, b, c]) => lineLampOf(a, b, c)).join(','), probe: 'lineLampOf(' },
    { param: '三态 CSS 规则', expect: CSS_BEFORE, actual: () => lineLampCssRules(), probe: 'lineLampCssRules()' },
    { param: '派生与渲染同源', expect: '0',
      actual: () => String(hardcodeFindings(lpInit).length + hardcodeFindings(lpRefresh).length),
      probe: 'line-lamp-palette.js' },
    { param: '色值数值来源', expect: JSON.stringify(HEX),
      actual: () => JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, lineLampHex(k)]))),
      probe: 'lineLampHex()' },
  ]);
  eq(ROW_ANCHORS.length, 10, 'P2-4 逐行锚点表恰 10 项(与 §18 十行一一对应)');
  // 可复用判据:对任意行数组返回违规标签,供「原始表 / 篡改表」共用同一函数
  function rowAnchorVerdict(rowsArr) {
    const bad = [];
    if (rowsArr.length !== ROW_ANCHORS.length) { bad.push('行数'); return bad; }
    for (let i = 0; i < ROW_ANCHORS.length; i++) {
      const cells = rowsArr[i].split('|').slice(1, -1).map((s) => s.trim());
      const a = ROW_ANCHORS[i];
      if (cells.length !== 5) bad.push(`第${i + 1}行:五列`);
      if (cells[0] !== a.param) bad.push(`第${i + 1}行:参数名`);
      if (!cells[2].includes(a.probe)) bad.push(`第${i + 1}行:登记值锚点`);
      if (a.actual() !== a.expect) bad.push(`第${i + 1}行:代码行为锚点`);
      if (!/符合|偏离|待补/.test(cells[4])) bad.push(`第${i + 1}行:判定列`);
    }
    return bad;
  }
  eq(rowAnchorVerdict(rows).length, 0, '§18 十行逐行异源锚点全通过(0 违规)');
  // 逐行断言直接计入(便于失败精确定位)
  for (let i = 0; i < ROW_ANCHORS.length; i++) {
    const cells = rows[i].split('|').slice(1, -1).map((s) => s.trim());
    const a = ROW_ANCHORS[i];
    eq(cells[0], a.param, `§18 第 ${i + 1} 行参数名与独立字面量一致(防行错位)`);
    eq(a.actual(), a.expect, `§18 第 ${i + 1} 行异源锚点:代码行为输出 ↔ 独立字面量`);
    assert(cells[2].includes(a.probe), `§18 第 ${i + 1} 行「模型取值」列登记值与该行锚点同源`);
    eq(cells.length, 5, `§18 第 ${i + 1} 行五列(逐行锚点段复核)`);
  }
  // 反向自证:抹掉单行 / 全部行的登记值,逐行锚点须精确检出(防登记值自证恒真)
  const tampered = rows.map((r, i) => {
    if (i !== 2) return r;
    const c = r.split('|');
    c[3] = c[3].replace('var(--scada-green)', '___'); // split 索引 3 = cells[2]「模型取值」列
    return c.join('|');
  });
  eq(rowAnchorVerdict(tampered).join(','), '第3行:登记值锚点',
    'P2-4 反向自证:抹掉单行登记值 → 逐行锚点精确检出该行(排他)');
  const allBlank = rows.map((r) => {
    const c = r.split('|');
    c[3] = ' ___ ';
    return c.join('|');
  });
  assert(rowAnchorVerdict(allBlank).length >= 10,
    'P2-4 反向自证:逐行抹掉登记值 → ≥10 项违规(逐行锚点非摆设)');

  const backlog = read('BACKLOG.md');
  // 结构化按完成记录标题检索(不写死行号、不依赖整串措辞完全一致):
  // 取「## 完成记录」之后的首条 2026-11-09 04:33 记录行,核对落地结论与执行态。
  const blDone = backlog.slice(backlog.indexOf('## 完成记录'));
  assert(blDone.length > 1000, 'BACKLOG 完成记录段切片有效');
  const doneLine = blDone.split('\n').find((l) => /^- \*\*2026-11-09 04:33/.test(l)) || '';
  assert(doneLine.includes('产线灯三态词表单一事实源落地'),
    'BACKLOG 已回填 04:33 轮 ⑤c 完成记录(按标题检索,非仅「未执行」登记)');
  assert(/✅/.test(doneLine) && !/未执行|待执行|⬜/.test(doneLine),
    'BACKLOG 完成记录标为已落地(非待办态)');
  const design = read('docs/cockpit-interaction-redesign.md');
  assert(design.includes('⑤c 首子项已落地'), '设计文档 §5 ⑤c 状态已回填');
  // 活跃文档锚点按标题检索,不得写死行号(行号随文档增长漂移)
  const activeDocs = [params, backlog, design].join('\n');
  const LINE_ANCHOR = new RegExp(['BACKLOG\\.md', '[^\\n]{0,24}:\\d{2,4}', '⑤c'].join(''));
  assert(!LINE_ANCHOR.test(activeDocs), '活跃文档 ⑤c 锚点已去行号化');
  // §16.5 边界段须显式登记本轮只覆盖产线灯三态、其余语义层未动
  const sec165 = params.slice(params.indexOf('### 16.5'), s18);
  assert(sec165.includes('⑤c 首子项') && sec165.includes('安灯塔'),
    '§16.5 口径边界已补记 ⑤c 首子项范围与边界外语义层');
  // 本轮 P2-1~P2-4 收口登记须已回填(回填前此三项失败 → 证明 ⑥ 段能抓文档漂移)
  const guardTag = 'P2-1~P2-4 守卫增强收口';
  assert(params.slice(s18).includes(guardTag), 'params §18 已回填本轮守卫增强收口登记(按 §18 切片检索)');
  const done0717 = blDone.split('\n').find((l) => /^- \*\*2026-11-09 07:17/.test(l)) || '';
  assert(done0717.includes(guardTag), 'BACKLOG 已回填 07:17 本轮完成记录(按标题检索,非整串措辞)');
  assert(design.includes(guardTag), '设计文档 §5 已回填本轮守卫增强收口');
}

// ---------------- ⑦ 零视觉变化(令牌数值 / CSS 规则 / 初始 DOM / 边界外语义层) ----------------
section('⑦ 零视觉变化:令牌数值、CSS 规则、初始 DOM 逐位未改');
{
  eq(UI_THEME.green, HEX.run, 'green 令牌数值未改');
  eq(UI_THEME.yellow, HEX.idle, 'yellow 令牌数值未改');
  eq(UI_THEME.textFaint, HEX.wait, 'textFaint 令牌数值未改');
  eq(lineLampCssRules(), CSS_BEFORE, '三态 CSS 规则与改造前逐位相等(零视觉变化)');
  eq(lineLampInitialHtml(), INITIAL_HTML_BEFORE, '初始灯 DOM 与改造前逐位相等');
  for (const k of KEYS) eq(lineLampClass(k), `lp-lamp ${k}`, `${k} 类名与改造前拼接结果一致`);
  // 边界外语义层:安灯塔色板已于 2026-11-13 收敛为**独立事实源**
  // src/config/andon-palette.js(结论不变、换据:不同语义层不硬对照,
  // 不并入产线灯事实源);订单灯五态已于 2026-11-12 收敛为独立事实源。
  // 换据不削弱:由「三色仍在原文件」改为「独立事实源承载 + fx 层硬编码清零 +
  // 双向符号隔离」,三色原值仍逐位校验且新增跨层符号隔离判据。
  const andon = read('src/fx/andon-system.js');
  const andonPalette = read('src/config/andon-palette.js');
  assert(andon.includes('andon-palette.js') && !andon.includes('green: 0x4ade80')
    && !andon.includes('yellow: 0xfbbf24') && !andon.includes('red: 0xef4444'),
    '安灯塔色板由独立事实源承载且 fx 层三色硬编码已清零(不同语义层,未被并入产线灯)');
  assert(andonPalette.includes('green: 0x4ade80') && andonPalette.includes('yellow: 0xfbbf24')
    && andonPalette.includes('red: 0xef4444') && !andonPalette.includes('LINE_LAMP_')
    && !andonPalette.includes('lp-lamp') && !andonPalette.includes('ORDER_LAMP_'),
    '安灯塔事实源保留三色原值且与产线灯/订单灯双向符号隔离');
  const order = read('src/ui/order-panel.js');
  const orderPalette = read('src/config/order-lamp-palette.js');
  assert(order.includes('order-lamp-palette.js') && order.includes('orderLampRowAttrs('),
    '订单灯五态由独立事实源承载且渲染点已接线(不同语义层,未被并进产线灯事实源)');
  assert(!orderPalette.includes('LINE_LAMP_') && !orderPalette.includes('lp-lamp')
    && !orderPalette.includes('0x4ade80') && !orderPalette.includes('alarmLevel'),
    '订单灯事实源不含产线灯/安灯塔/告警等级符号(跨语义层边界隔离)');
  const paletteSrc = read('src/config/line-lamp-palette.js');
  assert(!paletteSrc.includes('ORDER_LAMP_') && !paletteSrc.includes('orderLamp'),
    '产线灯事实源不含订单灯符号(双向边界隔离)');
  assert(!paletteSrc.includes('andon') || paletteSrc.includes('安灯塔六色'), '事实源提及安灯塔时须同时声明边界');
}

// ---------------- ⑧ 行为级:零 DOM 纯函数真实执行 ----------------
section('⑧ 零 DOM 纯函数行为级复算(非仅静态存在性)');
{
  const html = lineLampInitialHtml();
  assert(html.startsWith('<span class="lp-lamp '), '初始灯 HTML 由纯函数产出');
  assert(html.includes(`class="${CLASS.wait}"`), '初始灯类名取自事实源');
  assert(html.includes(`title="${LABEL.wait}"`), '初始灯中文标签取自事实源');
  assert(!html.includes('undefined'), '初始灯 HTML 无 undefined 文本');
  const css = lineLampCssRules();
  for (const k of KEYS) {
    assert(css.includes(`.lp-lamp.${k}{background:${VAR[k]};`), `${k}:CSS 规则背景取自事实源`);
  }
  eq((css.match(/#linepanel \.lp-lamp\./g) || []).length, 3, 'CSS 恰生成 3 条三态规则');
  assert(!/#[0-9a-fA-F]{6}\b/.test(css), 'CSS 规则零 hex 字面量(全走主题变量)');
  eq(lineLampClass('unknown'), CLASS.wait, '未知态类名归一回 wait(防御性)');
  eq(lineLampLabel('unknown'), LABEL.wait, '未知态标签归一回 wait(防御性)');
  eq(lineLampVar('unknown'), VAR.wait, '未知态变量名归一回 wait(防御性)');
  // P2-3:refresh() 渲染分支的零 DOM 纯函数行为级复算(逐态 + 非法态 + 键集合排他)
  for (const k of KEYS) {
    const attrs = lineLampRowAttrs(k);
    eq(attrs.className, CLASS[k], `P2-3 refresh 属性:${k} 类名与改造前逐位一致`);
    eq(attrs.title, LABEL[k], `P2-3 refresh 属性:${k} 标签与改造前逐位一致`);
    eq(Object.keys(attrs).sort().join(','), 'className,title', `P2-3 refresh 属性:${k} 恰两键(排他)`);
  }
  const unknownAttrs = lineLampRowAttrs('unknown');
  eq(unknownAttrs.className, CLASS.wait, 'P2-3 未知态 refresh 类名归一回 wait');
  eq(unknownAttrs.title, LABEL.wait, 'P2-3 未知态 refresh 标签归一回 wait');
  eq(Object.keys(unknownAttrs).sort().join(','), 'className,title', 'P2-3 未知态 refresh 属性恰两键');
  assert(!JSON.stringify(lineLampRowAttrs('run')).includes('undefined'), 'P2-3 refresh 属性无 undefined 文本');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
