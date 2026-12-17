// 代码梳理轮（2026-12-17）：公共纯函数「单一事实源」守卫
// ----------------------------------------------------------------------------
// 背景：全库梳理发现两处真正重复的通用实现 ——
//   · HTML 转义 4 份（calibration/drift-report.js、fx/pick-identify.js、
//     ui/drilldown-bar.js[escHtml]、ui/selection-panel.js[escHtml]）；
//   · mulberry32 5 份（data/kpi.js、simulation/production-data.js、
//     simulation/anomaly-engine.js、simulation/glass-sim.js、simulation/qc-chain.js）。
// 已收敛到 src/core/util.js，原路径保留同名导出。
// 本守卫锁住三件事：实现行为不变（含序列字面量锚点）/ 原导出路径同一对象 /
// 全库不再出现第二份定义（并反向自证检测器不是恒真）。
// node scripts/test-util-single-source.mjs（退出码即权威）
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml, mulberry32 } from '../src/core/util.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
let pass = 0;
const fails = [];
const ok = (cond, msg) => { if (cond) { pass += 1; } else { fails.push(msg); } };
const eq = (a, b, msg) => ok(Object.is(a, b), `${msg}（实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)}）`);
const section = (s) => console.log(s);

// 去注释：只剥 // 与 /* */，保留字符串字面量（避免把注释里的示例当定义）
function stripComments(src) {
  let out = '';
  let i = 0;
  let state = 'code';
  let quote = '';
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (state === 'code' && (c === '"' || c === "'" || c === '`')) {
      state = 'quote'; quote = c; out += c; i += 1; continue;
    }
    if (state === 'quote') {
      if (c === '\\' && i + 1 < src.length) { out += c + n; i += 2; continue; }
      if (c === quote) { state = 'code'; quote = ''; }
      out += c; i += 1; continue;
    }
    if (c === '/' && n === '/') { out += '  '; i += 2; state = 'line'; continue; }
    if (c === '/' && n === '*') { out += '  '; i += 2; state = 'block'; continue; }
    if (state === 'line') { if (c === '\n') { out += c; state = 'code'; } else out += ' '; i += 1; continue; }
    if (state === 'block') {
      if (c === '*' && n === '/') { out += '  '; i += 2; state = 'code'; continue; }
      out += c === '\n' ? '\n' : ' '; i += 1; continue;
    }
    out += c; i += 1;
  }
  return out;
}

// 函数定义检测器：函数声明，或右值为函数表达式/箭头函数的 const 赋值。
// 纯别名（如 `export const escHtml = escapeHtml;`）不算「第二份实现」。
const DEF_RE = /(?:function\s+(escapeHtml|escHtml|mulberry32)\s*\(|(?:const|let|var)\s+(escapeHtml|escHtml|mulberry32)\s*=\s*(?:function\b|async\s+function\b|\())/g;
function findDefinitions(sourceText) {
  const code = stripComments(sourceText);
  const hits = [];
  let m;
  DEF_RE.lastIndex = 0;
  while ((m = DEF_RE.exec(code)) !== null) {
    hits.push(m[1] || m[2]);
  }
  return hits;
}

function walkJs(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkJs(p, acc);
    else if (e.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}

// ----------------------------------------------------------------------------
section('① escapeHtml 行为级：空值 / 五个特殊字符 / 不二次转义 / 非字符串入参');
// ----------------------------------------------------------------------------
{
  eq(escapeHtml(null), '', 'null → 空串');
  eq(escapeHtml(undefined), '', 'undefined → 空串');
  eq(escapeHtml(''), '', '空串 → 空串');
  eq(escapeHtml(0), '0', '数字 0 不被当成空值');
  eq(escapeHtml(false), 'false', '布尔 false 正常转字符串');
  eq(escapeHtml('<b>x</b>'), '&lt;b&gt;x&lt;/b&gt;', '尖括号转义');
  eq(escapeHtml('a"b\'c&d'), 'a&quot;b&#39;c&amp;d', '引号与 & 转义');
  eq(escapeHtml('&lt;'), '&amp;lt;', '已转义文本再转义仍是字面量（不驻留实体）');
  eq(escapeHtml('正常文本 123'), '正常文本 123', '普通文本不变');
  ok(!escapeHtml('<img src=x onerror=alert(1)>').includes('<'), '注入标签不再含未转义 <');
  eq(escapeHtml({ toString: () => '<x>' }), '&lt;x&gt;', '对象走 String() 后再转义');
}

// ----------------------------------------------------------------------------
section('② mulberry32 序列字面量锚点（改前实现生成，逐位锁定）+ 可复现 + 分叉');
// ----------------------------------------------------------------------------
{
  // 以下期望值由改前两种实现（|0 变体 / >>>0 变体）实测输出，二者逐位一致
  const ANCHORS = [
    [0, [0.26642920868471265, 0.0003297457005828619, 0.2232720274478197]],
    [1, [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]],
    [42, [0.6011037519201636, 0.44829055899754167, 0.8524657934904099]],
    [20260819, [0.27264824602752924, 0.39473715308122337, 0.958696351153776]],
    [4294967295, [0.8964226141106337, 0.189478256739676, 0.7156526781618595]],
  ];
  for (const [seed, want] of ANCHORS) {
    const r = mulberry32(seed);
    const got = [r(), r(), r()];
    eq(JSON.stringify(got), JSON.stringify(want), `seed=${seed} 前 3 个抽样逐位等于改前输出`);
  }
  const a = mulberry32(7); const b = mulberry32(7);
  const sa = Array.from({ length: 20 }, () => a());
  const sb = Array.from({ length: 20 }, () => b());
  ok(sa.length === 20 && sa.every((v, i) => v === sb[i]), '同 seed 两个独立实例序列逐位一致');
  ok(sa.every((v) => v >= 0 && v < 1), '抽样值域 [0, 1)');
  const c = mulberry32(8);
  const sc = Array.from({ length: 20 }, () => c());
  ok(sa.some((v, i) => v !== sc[i]), '异 seed 序列分叉（非常数实现）');
}

// ----------------------------------------------------------------------------
section('③ 单一事实源：src/ 全目录除 src/core/util.js 外无第二份定义');
// ----------------------------------------------------------------------------
{
  const files = walkJs(path.join(ROOT, 'src'));
  const utilFile = path.normalize(path.join('src', 'core', 'util.js'));
  const offenders = [];
  let utilDefs = [];
  for (const abs of files) {
    const rel = path.normalize(path.relative(ROOT, abs));
    const defs = findDefinitions(fs.readFileSync(abs, 'utf8'));
    if (defs.length === 0) continue;
    if (rel === utilFile) { utilDefs = defs; continue; }
    offenders.push(`${rel}: ${defs.join(',')}`);
  }
  ok(files.length > 200, `扫描到 src JS 文件 ${files.length} 个（>200，范围未失效）`);
  eq(utilDefs.sort().join(','), 'escapeHtml,mulberry32', 'util.js 内定义恰为 escapeHtml + mulberry32 两处');
  eq(offenders.length, 0, `util.js 之外零重复定义（实际 ${offenders.length} 处：${offenders.join(' | ')}）`);
}

// ----------------------------------------------------------------------------
section('④ 既有导出路径仍可用且与 util 同一函数对象（导入路径不破坏）');
// ----------------------------------------------------------------------------
{
  const mods = [
    ['../src/calibration/drift-report.js', 'escapeHtml', escapeHtml],
    ['../src/fx/pick-identify.js', 'escapeHtml', escapeHtml],
    ['../src/ui/drilldown-bar.js', 'escHtml', escapeHtml],
    ['../src/ui/selection-panel.js', 'escHtml', escapeHtml],
    ['../src/data/kpi.js', 'mulberry32', mulberry32],
    ['../src/simulation/production-data.js', 'mulberry32', mulberry32],
  ];
  for (const [rel, name, canonical] of mods) {
    const m = await import(rel);
    ok(typeof m[name] === 'function', `${rel} 仍导出 ${name}`);
    ok(m[name] === canonical, `${rel}.${name} 与 src/core/util.js 为同一函数对象（非第二份实现）`);
  }
  // 局部消费模块不导出但必须能用：以行为验证（构造不抛错且可调用）
  const ae = await import('../src/simulation/anomaly-engine.js');
  ok(typeof ae.normalizeAnomalyOpts === 'function' && typeof ae.defaultSources === 'function',
    'anomaly-engine.js 重构后可正常加载');
  const qc = await import('../src/simulation/qc-chain.js');
  ok(typeof qc.normalizeQcOpts === 'function', 'qc-chain.js 重构后可正常加载');
  const gs = await import('../src/simulation/glass-sim.js');
  const flow = new gs.GlassFlow();
  flow.reset();
  ok(typeof flow._random === 'function' && Number.isFinite(flow._random()), 'glass-sim.js 随机源重构后可用');
}

// ----------------------------------------------------------------------------
section('⑤ 反向自证：检测器对植入的重复定义必报红，对纯别名不误报');
// ----------------------------------------------------------------------------
{
  const planted = "export function escapeHtml(s) { return String(s); }\nconst mulberry32 = (seed) => () => 0;\nexport const escHtml = escapeHtml;";
  const hits = findDefinitions(planted);
  eq(hits.sort().join(','), 'escapeHtml,mulberry32', '植入的重复定义被检出（escapeHtml + mulberry32，别名 escHtml 不误报）');
  const commentOnly = '// export function escapeHtml(s) {}\n/* function mulberry32(){} */\nconst x = 1;';
  eq(findDefinitions(commentOnly).length, 0, '注释里的伪定义不被误判');
  const aliasOnly = "import { escapeHtml } from './core/util.js';\nexport { escapeHtml };\nexport const escHtml = escapeHtml;";
  eq(findDefinitions(aliasOnly).length, 0, '纯别名 / 再导出不被误判为第二份实现');
}

console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
if (fails.length) {
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exitCode = 1;
}
