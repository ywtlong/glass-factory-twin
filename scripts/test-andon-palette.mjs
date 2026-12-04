// P1 ⑤c 后续子项:安灯塔色板单一事实源守卫(2026-11-13 01:37 轮)
// ----------------------------------------------------------------------------
// 覆盖八段:
//   ① 事实源零 THREE/DOM + 冻结 + 键集合;
//   ② 独立字面量逐位基准 + 4 处散落值与备份原件对照 + 同值不同语义独立声明;
//   ③ andonColorDefaults 与改造前归一化在 9 组输入逐位一致 + 真实 normalizeAndon 等价;
//   ④ fx 代码区零语义色字面量 + 可复用 hardcodeFindings + 旧写法注入 + 恒空过滤器反证;
//   ⑤ 三类变异注入 data: URL 动态加载 → 同一 andonPaletteVerdict 重跑 + 归因排他
//      + 恒空判据注入同一主体须产 ≥4 条失败(反向自证);
//   ⑥ 文档防漂移四件套:标题切片 / 十行逐行锚点 / 长度下界 / 交付物落盘;
//   ⑦ 双版本(备份原件 vs 当前)createAndon 材质色与 instanceColor 逐位一致 + mesh 0
//      + 跨语义层双向符号隔离;
//   ⑧ 零 DOM 纯函数行为级真实执行 + 两处旧守卫换据不削弱。
// 纪律:文档回填前 ⑥ 段须失败(暴露守卫自身缺陷的窗口)、回填后须全绿;
//   变异只在内存字符串副本上做,不写盘、不篡改生产源码;
//   恒空判据注入同一主体断言集,不以 assert(!detects(fn)) 冒充反向自证。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as P from '../src/config/andon-palette.js';
import { normalizeAndon, createAndon } from '../src/fx/andon-system.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
let pass = 0, fail = 0;
const failLabels = [];
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; failLabels.push(msg); console.log('  ✗', msg); }
}
function eq(a, b, msg) { ok(Object.is(a, b), `${msg}(实际 ${String(a)} / 期望 ${String(b)})`); }
function section(t) { console.log(`— ${t} —`); }

// 去注释(仅按行去掉 // 与 /* */ 片段;本轮两份源码的字符串内无 '//' 字面量)
function stripComments(src) {
  return src.split(/\r?\n/).map((l) => l.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '')).join('\n');
}

const PAL_PATH = 'src/config/andon-palette.js';
const FX_PATH = 'src/fx/andon-system.js';
const BAK_FX = 'scripts/_attic/_bak-pdca-20261113-0137/andon-system.js';
const BRIEF = 'docs/2026-11-13-0137-PDCA-⑤c安灯塔色板单一事实源简报.md';

// 独立字面量基准(不 import 事实源的值,防止自证)
const HIST_18 = {
  body: 0x2c3542, pole: 0x4a5560, green: 0x4ade80, yellow: 0xfbbf24,
  red: 0xef4444, blue: 0x39c6e0, white: 0xe5e7eb,
  buzzerRed: 0xc81e1e, btnRed: 0xc81e1e, btnYellow: 0xfbbf24,
  ledScreen: 0x0c1828, ledAccent: 0x4ade80, ledRed: 0xef4444,
  ledBlue: 0x39c6e0, ledYellow: 0xfbbf24, frame: 0x1a1f25,
  wallTransparent: 0x4a5560, labelColor: 0x4ade80,
};
const NEW_4 = { floor: 0x2a2f3a, rack: 0x1a1f25, lcdScreen: 0x0c1828, labelBg: 0x0a0e14 };
const KEYS_15 = [
  'body', 'pole', 'green', 'yellow', 'red',
  'buzzerRed', 'btnRed', 'btnYellow',
  'ledScreen', 'ledAccent', 'ledRed', 'ledBlue', 'ledYellow',
  'frame', 'labelColor',
];

console.log('=== P1 ⑤c 安灯塔色板单一事实源 守卫 ===');

// ---------------- ① 事实源零 THREE/DOM 与结构 ----------------
section('① 事实源零 THREE/DOM + 冻结 + 键集合');
const palSrc = read(PAL_PATH);
ok(!/from\s+['"]three['"]/.test(palSrc) && !/\bTHREE\./.test(palSrc), '事实源零 THREE 依赖');
ok(!/\bdocument\b/.test(stripComments(palSrc)) && !/\bwindow\b/.test(stripComments(palSrc)), '事实源零 DOM 依赖');
ok(Object.isFrozen(P.ANDON_COLORS), 'ANDON_COLORS 已冻结');
ok(Object.isFrozen(P.ANDON_COLOR_KEYS), 'ANDON_COLOR_KEYS 已冻结');
eq(Object.keys(P.ANDON_COLORS).length, 22, '色板恰 22 键(18 历史 + 4 本轮登记)');
eq(P.ANDON_COLOR_KEYS.length, 15, '归一化颜色段恰 15 键');
eq(P.ANDON_COLOR_KEYS.join(','), KEYS_15.join(','), '15 键顺序与改造前返回对象一致');

// ---------------- ② 独立字面量 + 散落值 + 独立声明 ----------------
section('② 逐位基准与备份原件对照');
for (const k of Object.keys(HIST_18)) eq(P.ANDON_COLORS[k], HIST_18[k], `历史键 ${k} 逐位相等`);
for (const k of Object.keys(NEW_4)) eq(P.ANDON_COLORS[k], NEW_4[k], `新登记键 ${k} 逐位相等`);
const bakFx = read(BAK_FX);
ok(bakFx.includes('color: 0x2a2f3a') && bakFx.includes('color: 0x1a1f25')
  && bakFx.includes('color: 0x0c1828') && bakFx.includes("'#0a0e14'"),
  '备份原件确含 4 处散落字面量(取证,非自证)');
eq(P.ANDON_COLORS.rack, HIST_18.frame, 'rack 与 frame 当前同值');
eq(P.ANDON_COLORS.lcdScreen, HIST_18.ledScreen, 'lcdScreen 与 ledScreen 当前同值');
// 同值不同语义须独立声明:遍历事实源文本,四个键各自有独立赋值行且互不别名化
const palCode = stripComments(palSrc);
for (const k of ['rack', 'frame', 'lcdScreen', 'ledScreen']) {
  ok(new RegExp(`\\b${k}:\\s*0x[0-9a-fA-F]{6}\\s*,`).test(palCode), `${k} 在事实源中独立声明(不别名化)`);
}
ok(!/rack:\s*(ANDON_COLORS\.)?frame\b/.test(palCode) && !/lcdScreen:\s*(ANDON_COLORS\.)?ledScreen\b/.test(palCode),
  'rack/lcdScreen 未以 frame/ledScreen 别名赋值');
ok(palSrc.includes('blue') && palSrc.includes('white'), '历史遗留未消费键 blue/white 逐位保留(不擅自删除)');

// ---------------- ③ 归一化纯函数与改造前逐位等价 ----------------
section('③ andonColorDefaults 与改造前归一化等价');
function legacyColorDefaults(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const out = {};
  for (const k of KEYS_15) out[k] = col(o[k], HIST_18[k]);
  return out;
}
const CASES = [
  ['缺省', undefined], ['null', null], ['空对象', {}],
  ['合法全量', Object.fromEntries(KEYS_15.map((k, i) => [k, 0x101010 + i]))],
  ['越界上界', { green: 0xffffff + 1, red: -1 }],
  ['NaN/小数', { green: NaN, yellow: 0.5, red: Infinity }],
  ['字符串/布尔', { green: '0x4ade80', pole: true, body: [] }],
  ['边界 0 与 0xffffff', { body: 0, frame: 0xffffff }],
  ['部分合法混合', { green: 0x112233, btnRed: null, labelColor: 0xaabbcc }],
];
eq(CASES.length, 9, '九组输入(含 4 类非法态)');
for (const [name, input] of CASES) {
  const a = P.andonColorDefaults(input);
  const b = legacyColorDefaults(input);
  eq(Object.keys(a).join(','), KEYS_15.join(','), `${name}: 键集合与顺序一致`);
  eq(JSON.stringify(a), JSON.stringify(b), `${name}: 15 键取值逐位一致`);
  const live = normalizeAndon(input);
  eq(JSON.stringify(Object.fromEntries(KEYS_15.map((k) => [k, live[k]]))), JSON.stringify(b),
    `${name}: 真实 normalizeAndon 与改造前独立复算一致`);
}
// 备份原件与当前 normalizeAndon 的 15 键行为级对照(动态加载,不写盘)
const OLD = await import(`./_attic/_bak-pdca-20261113-0137/andon-system.js`);
for (const [name, input] of CASES) {
  const oldN = OLD.normalizeAndon(input);
  const curN = normalizeAndon(input);
  eq(JSON.stringify(KEYS_15.map((k) => curN[k])), JSON.stringify(KEYS_15.map((k) => oldN[k])),
    `${name}: 双版本 normalizeAndon 颜色段逐位一致`);
}

// ---------------- ④ fx 代码区零硬编码 + 注入与反证 ----------------
section('④ fx 代码区零语义色字面量 + 可复用过滤器');
const fxCode = stripComments(read(FX_PATH));
// 唯一保留的 0xffffff 是实例网格白色乘子(非语义色),受 test-andon-instanced 既有断言锁定
const WHITE_MULTIPLIER = 'MeshBasicMaterial({ color: 0xffffff, toneMapped: false })';
function hardcodeFindings(code) {
  const found = [];
  const hexes = [...code.matchAll(/\b0x[0-9a-fA-F]{6}\b/g)].map((m) => m[0]).filter((h) => h !== '0xffffff');
  if (hexes.length) found.push('散落 hex');
  if (/#\s?[0-9a-fA-F]{6}/.test(code)) found.push('CSS hex 字面量');
  if (/const\s+COLORS\s*=\s*\{/.test(code)) found.push('色板定义');
  if (/\bcol\(o\./.test(code)) found.push('旧归一化');
  if (/'#0a0e14'/.test(code)) found.push('画布底色');
  return found;
}
const INJECTED = [
  ['色板定义', '\nconst COLORS = { green: 0x4ade80 };'],
  ['旧归一化', '\n    body: col(o.body, COLORS.body),'],
  ['散落 hex', '\nnew THREE.MeshStandardMaterial({ color: 0x2a2f3a });'],
  ['CSS hex 字面量', "\nctx.fillStyle = '#0a0e14';"],
];
function section4Body(filter) {
  let p = 0, f = 0;
  const ck = (c) => c ? p++ : f++;
  ck(filter(fxCode).length === 0);
  for (const [label, extra] of INJECTED) {
    const found = filter(fxCode + extra);
    ck(found.length >= 1);
    ck(found.includes(label));
  }
  return { p, f };
}
const s4 = section4Body(hardcodeFindings);
eq(s4.f, 0, '正常态 ④ 段主体零失败');
ok(s4.p === 9, '正常态 ④ 段主体产 9 条通过(1 正常 + 4×2 注入)');
const emptyFilter = () => [];
const s4Empty = section4Body(emptyFilter);
ok(s4Empty.f >= 3, `恒空过滤器注入同一主体须产 ≥3 失败(实际 ${s4Empty.f})`);
ok(fxCode.includes(WHITE_MULTIPLIER), '实例网格白色乘子原行保留(非语义色、既有守卫锁定)');
ok((fxCode.match(/\b0x[0-9a-fA-F]{6}\b/g) || []).filter((h) => h !== '0xffffff').length === 0,
  '去注释后代码区零语义 hex 字面量');
ok(fxCode.includes("import { ANDON_COLORS, andonColorDefaults, andonCssHex } from '../config/andon-palette.js'"),
  'fx 层恰 1 处事实源 import(接线存在)');
ok((fxCode.match(/from '\.\.\/config\/andon-palette\.js'/g) || []).length === 1, '事实源 import 恰一处');
const EXPECTED_LABELS = ['色板定义', '旧归一化', '散落 hex', 'CSS hex 字面量'];
eq(new Set(EXPECTED_LABELS).size, EXPECTED_LABELS.length, '四类注入期望归因标签互异');

// ---------------- ⑤ 变异注入 data: URL + 恒空判据反证 ----------------
section('⑤ 三类变异注入同一 verdict + 归因排他 + 恒空反证');
function andonPaletteVerdict(mod) {
  const issues = [];
  if (!mod.ANDON_COLORS || typeof mod.ANDON_COLORS !== 'object') return ['结构缺失'];
  if (mod.ANDON_COLORS.green !== 0x4ade80) issues.push('green 色值篡改');
  if (!('rack' in mod.ANDON_COLORS)) issues.push('rack 键缺失');
  if (typeof mod.andonCssHex !== 'function' || mod.andonCssHex(0x0a0e14) !== '#0a0e14') issues.push('CSS hex 函数破坏');
  if (!Object.isFrozen(mod.ANDON_COLORS)) issues.push('未冻结');
  return issues;
}
eq(andonPaletteVerdict(P).length, 0, '当前事实源经同一 verdict 判为 0 违规');
const MUTATIONS = [
  ['M1 色值篡改', (s) => s.replace('green: 0x4ade80,', 'green: 0x4ade81,'), 'green 色值篡改'],
  ['M2 键删除', (s) => s.replace(/^\s*rack: 0x1a1f25,.*$/m, ''), 'rack 键缺失'],
  ['M3 CSS 函数破坏', (s) => s.replace("padStart(6, '0')", "padStart(5, '0')"), 'CSS hex 函数破坏'],
];
const MUT_EXPECTED = ['green 色值篡改', 'rack 键缺失', 'CSS hex 函数破坏'];
async function loadMutated(srcText) {
  const url = 'data:text/javascript;base64,' + Buffer.from(srcText, 'utf8').toString('base64');
  return import(url);
}
function section5Body(verdict, issueLists) {
  let p = 0, f = 0;
  const ck = (c) => c ? p++ : f++;
  for (let i = 0; i < MUT_EXPECTED.length; i++) {
    const issues = issueLists[i];
    ck(issues.length === 1);
    ck(issues[0] === MUT_EXPECTED[i]);
  }
  return { p, f };
}
const issueLists = [];
for (const [name, mutate, expected] of MUTATIONS) {
  const mutated = mutate(palSrc);
  ok(mutated !== palSrc, `${name} 内存副本确已变化(不写盘)`);
  const mod = await loadMutated(mutated);
  const issues = andonPaletteVerdict(mod);
  issueLists.push(issues);
  ok(issues.length === 1 && issues[0] === expected, `${name} 精确检出「${expected}」`);
}
eq(issueLists.map((l) => l[0]).join('|'), MUT_EXPECTED.join('|'), '三类变异归因标签集合逐位相等(排他)');
const s5 = section5Body(andonPaletteVerdict, issueLists);
eq(s5.f, 0, '正常 verdict 下 ⑤ 段主体零失败');
const s5Empty = section5Body(andonPaletteVerdict, [[], [], []]);
ok(s5Empty.f >= 4, `恒空判据注入同一主体须产 ≥4 失败(实际 ${s5Empty.f})`);

// ---------------- ⑥ 文档防漂移(回填前失败 / 回填后全绿) ----------------
section('⑥ 文档防漂移四件套');
const params = read('docs/authenticity-params.md');
const pStart = params.indexOf('### 21.');
const pEnd = pStart >= 0 ? params.indexOf('\n### 22.', pStart) : -1;
const slice21 = pStart >= 0 ? params.slice(pStart, pEnd >= 0 ? pEnd : params.length) : '';
ok(pStart >= 0 && slice21.length > 900, `§21 章节存在且长度下界 > 900(实际 ${slice21.length})`);
const ROW_ANCHORS = [
  '历史色板 18 键', '三态主色', '归一化颜色段', '非法色回退', '防静电地板色',
  '机柜外壳色', 'LCD 屏底色', '标识牌画布底色', '房体墙半透色', '实例白底乘子',
];
const rows = slice21.split(/\r?\n/).filter((l) => /^\|/.test(l))
  .filter((l) => !/^\|\s*---/.test(l) && !/^\|\s*参数\s*\|/.test(l));
eq(rows.length, 10, '§21 参数对照表恰 10 行');
for (let i = 0; i < 10; i++) {
  const r = rows[i];
  ok(!!r && r.includes(ROW_ANCHORS[i]), `§21 第 ${i + 1} 行锚点「${ROW_ANCHORS[i]}」`);
  ok(!!r && r.split('|').length === 7, `§21 第 ${i + 1} 行五列结构`);
  ok(!!r && /符合/.test(r.split('|')[5] || ''), `§21 第 ${i + 1} 行判定为「符合」`);
}
const backlog = read('BACKLOG.md');
const bSlice = backlog.slice(Math.max(0, backlog.indexOf('## 完成记录')));
ok(bSlice.includes('2026-11-13 01:37') && bSlice.includes('安灯塔色板单一事实源'),
  'BACKLOG 完成记录按标题检索存在');
const design = read('docs/cockpit-interaction-redesign.md');
ok(design.includes('| 5o |') && design.includes('andon-palette.js'), '设计文档 §5 5o 行按锚点检索存在');
ok(params.includes('2026-11-13') && params.includes('安灯塔色板'), '§16.5 状态演进补记存在');
ok(exists(BRIEF) && fs.statSync(path.join(ROOT, BRIEF)).size > 1500,
  '本轮简报已落盘且长度 > 1500 B(交付物落盘判据)');

// ---------------- ⑦ 双版本行为级零视觉变化 + 边界隔离 ----------------
section('⑦ 双版本 createAndon 逐位一致 + mesh 0');
function collectVisual(root) {
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    out.push({
      type: o.geometry && o.geometry.type,
      color: m && m.color ? m.color.getHex() : null,
      emissive: m && m.emissive ? m.emissive.getHex() : null,
      inst: o.instanceColor ? Array.from(o.instanceColor.array) : null,
    });
  });
  return out;
}
const fakeScene = { add: () => {} };
for (const [name, cfg] of [['默认配置', undefined], ['自定义绿', { green: 0x112233 }]]) {
  const oldSys = OLD.createAndon(fakeScene, cfg);
  const curSys = createAndon(fakeScene, cfg);
  const a = collectVisual(oldSys.root);
  const b = collectVisual(curSys.root);
  eq(b.length, a.length, `${name}: mesh 数量逐位一致(mesh 增量 0)`);
  eq(JSON.stringify(b), JSON.stringify(a), `${name}: 全部材质色 / emissive / instanceColor 逐位一致`);
  eq(curSys.stats.parts, oldSys.stats.parts, `${name}: stats.parts 一致`);
}
const CUR = await import('../src/fx/andon-system.js');
ok(typeof CUR.createAndon === 'function' && typeof CUR.normalizeAndon === 'function',
  '当前 fx 模块仍导出两个消费入口(接线未破坏)');
for (const sym of ['LINE_LAMP_', 'ORDER_LAMP_', 'alarmLevel', 'STATUS_PALETTE', 'STATE_COLOR']) {
  ok(!palSrc.includes(sym), `事实源不含跨语义层符号 ${sym}`);
}
// 判据按「旧断言形态」精确检测,不用全文 includes 判「不再含三色字面量」——
// 后者会误命中换据后新写的「事实源保留三色原值」合法断言(回填前实跑暴露的守卫缺陷)。
const LEGACY_LOCK = /assert\(andon\.includes\('green: 0x4ade80'\)/;
for (const f of ['scripts/test-line-lamp-palette.mjs', 'scripts/test-order-lamp-palette.mjs']) {
  const s = read(f);
  ok(!LEGACY_LOCK.test(s), `${path.basename(f)} 换据:旧「三色仍在原文件」锁定断言已移除`);
  ok(s.includes('andon-palette.js') && s.includes("andonPalette.includes('green: 0x4ade80')"),
    `${path.basename(f)} 换据:含独立事实源接线 + 三色原值逐位校验(检出力不削弱)`);
}

// ---------------- ⑧ 零 DOM 纯函数行为级真实执行 ----------------
section('⑧ 零 DOM 纯函数行为级复算');
eq(P.andonCssHex(0x0a0e14), '#0a0e14', '画布底色 CSS 串与改造前逐位相等');
eq(P.andonCssHex(0x000001), '#000001', '低位补零 6 位');
eq(P.andonCssHex(0xffffff), '#ffffff', '上界 6 位');
for (const bad of [NaN, -1, 0xffffff + 1, 0.5, '0x0a0e14', null]) {
  eq(P.andonCssHex(bad), '#0a0e14', `非法输入 ${String(bad)} 回退画布底色(防御)`);
}
eq(P.andonColorDefaults({ green: 0x112233 }).green, 0x112233, '合法覆盖生效');
eq(P.andonColorDefaults({ green: 'x' }).green, 0x4ade80, '非法覆盖回退事实源默认');
eq(Object.keys(P.andonColorDefaults({})).length, 15, '归一化输出恰 15 键(不多不少)');

console.log(`\n=== 结果: ${pass} 通过 / ${fail} 失败 ===`);
if (fail) console.log('失败项:', failLabels.join(' | '));
process.exit(fail ? 1 : 0);
