// DT-405 / M2-2026-12-07-R6：来源标签**异常路径**的行为契约。
// 为什么单独一个文件：dt-boot.js 是浏览器模块（顶层摸 window），不能被 node 直接 import。
// 所以这里不 import 产品，而是把 buildSourceLabel 与取值器声明**从源码切片求值**，
// 用同一段源码在 node 里真跑一次抛错路径 —— 这样判据测的是产品代码本身，不是手抄的仿制品。
// （纪律：探针不许手抄产品算法。切片求值 = 跑同一份源码，不是重写。）
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

function stripComments(src) {
  let out = '';
  let i = 0;
  let quote = null;
  while (i < src.length) {
    const c = src[i];
    const c2 = src[i + 1];
    if (quote) {
      out += c;
      if (c === '\\') { out += src[i + 1] ?? ''; i += 2; continue; }
      if (c === quote) quote = null;
      i += 1;
      continue;
    }
    if (c === '/' && c2 === '/') { while (i < src.length && src[i] !== '\n') i += 1; continue; }
    if (c === '/' && c2 === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') quote = c;
    out += c;
    i += 1;
  }
  return out;
}

function sliceFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return null;
  let depth = 0;
  let begun = false;
  for (let i = start; i < src.length; i += 1) {
    if (src[i] === '{') { depth += 1; begun = true; }
    else if (src[i] === '}') {
      depth -= 1;
      if (begun && depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

const raw = readFileSync(new URL('../src/dt-boot.js', import.meta.url), 'utf8');
const bootSrc = stripComments(raw);
const buildFn = sliceFn(bootSrc, 'buildSourceLabel');
const stateDecl = /const state = \{[\s\S]*?\n\};/.exec(bootSrc);
const modeDecl = /const DATA_SOURCE_MODE = '([A-Z_]+)';/.exec(bootSrc);
const evalDecl = /let sourceLabelEvaluator = labelDataSource;/.exec(bootSrc);

console.log('[test-dt405-source-label] 异常路径行为契约（M2 R6）');
ok(buildFn !== null, '能切出 buildSourceLabel 函数体');
ok(Boolean(stateDecl), '能切出模块级 state（兜底分支会写 lastError）');
ok(Boolean(modeDecl), '能切出 DATA_SOURCE_MODE');
ok(Boolean(evalDecl), '取值器声明存在（可替换，异常路径才能在 node 里真跑）');
if (!buildFn || !stateDecl || !modeDecl || !evalDecl) {
  console.log(`\n[test-dt405-source-label] 异常路径契约 通过 ${pass} · 失败 ${fail}`);
  process.exit(1);
}

// 用产品源码切片 + 最小依赖构造一个可执行上下文：这里的 labelDataSource 是"被测件之外"的替身，
// 只在**成功路径**用例里被调用；抛错用例里它直接 throw，正是要验的入口。
function makeContext(labelDataSourceImpl) {
  // 允许的等级表：从产品同一份文件取 SOURCE_LEVELS 的 id/label（不手抄字面量）。
  const levelsSrc = readFileSync(new URL('../src/twin/data-source-label.js', import.meta.url), 'utf8');
  const ids = [...levelsSrc.matchAll(/id: '([A-Z]+)',\s*\n\s*rank:/g)].map((m) => m[1]);
  const labels = [...levelsSrc.matchAll(/id: '([A-Z]+)',\s*\n\s*rank: \d+,\s*\n\s*label: '([^']+)'/g)]
    .map((m) => ({ id: m[1], label: m[2] }));
  const SOURCE_LEVELS = labels.length > 0 ? labels : ids.map((id) => ({ id, label: id }));
  const body = `
    const DATA_SOURCE_MODE = ${JSON.stringify(modeDecl[1])};
    const state = { lastError: null };
    const SOURCE_LEVELS = ${JSON.stringify(SOURCE_LEVELS)};
    let sourceLabelEvaluator = labelDataSourceImpl;
    ${buildFn}
    return { buildSourceLabel, state };
  `;
  // eslint-disable-next-line no-new-func
  return new Function('labelDataSourceImpl', body)(labelDataSourceImpl);
}

// —— 用例 1：成功路径（对照组，证明这套切片确实能跑，不是恒抛）——
const goodCtx = makeContext(() => ({
  level: 'FITTED',
  mode: 'FITTED',
  label: '拟合数据',
  badge: '拟合',
  confidencePct: 55,
  confidenceTier: '中',
  degraded: false,
  degradedKind: 'NONE',
  external: { allowed: true, reason: '' },
  disclosure: '数据来源：拟合数据',
}));
const good = goodCtx.buildSourceLabel();
ok(good.level === 'FITTED' && good.unknown === false, '对照组：成功路径按取值器结果透传（切片可执行）', `level=${good.level}`);
ok(goodCtx.state.lastError === null, '对照组：成功路径不写 lastError');

// —— 用例 2：异常路径（本轮重点）——
const boom = () => { throw new Error('redteam-injected'); };
const badCtx = makeContext(boom);
const bad = badCtx.buildSourceLabel();
ok(bad.level === 'UNKNOWN', '抛错 ⇒ level = UNKNOWN（不得回落 DEMO）', `level=${bad.level}`);
ok(bad.unknown === true, '抛错 ⇒ unknown = true（面板据此上红档）', `unknown=${bad.unknown}`);
ok(bad.degradedKind === 'FALLBACK', '抛错 ⇒ degradedKind = FALLBACK', `kind=${bad.degradedKind}`);
ok(bad.external && bad.external.allowed === false, '抛错 ⇒ 禁止对外展示', JSON.stringify(bad.external));
ok(bad.confidencePct === null, '抛错 ⇒ 可信度不得给数（给数等于暗示"算出来了"）', String(bad.confidencePct));
ok(/不可识别|求值失败/.test(String(bad.label) + String(bad.disclosure)), '抛错 ⇒ 中文文案明说不可识别', String(bad.disclosure));
ok(/redteam-injected/.test(String(badCtx.state.lastError)), '抛错 ⇒ lastError 记录原因（可诊断）', String(badCtx.state.lastError));

// —— 用例 3：取值器返回垃圾（合法但不完整）——不得被当成正常档 ——
const partialCtx = makeContext(() => ({ level: 'LIVE' }));
const partial = partialCtx.buildSourceLabel();
ok(partial.level === 'LIVE' && partial.degradedKind === 'NONE',
  '取证：取值器返回不完整对象时**不抛错**就直接透传（degradedKind 回落 NONE）——'
  + '这是已知边界的如实记录，不是本轮修复项', `kind=${partial.degradedKind}`);

// —— 用例 4：变异体反证（判据非恒真）——
// 把兜底分支的 unknown 改成 false，用同一套断言集必须红。
const mutantFn = buildFn.replace(/unknown:\s*true/, 'unknown: false');
ok(mutantFn !== buildFn, '能构造变异体：兜底 unknown → false');
const mutCtxSrc = `
  const DATA_SOURCE_MODE = ${JSON.stringify(modeDecl[1])};
  const state = { lastError: null };
  const SOURCE_LEVELS = [];
  let sourceLabelEvaluator = labelDataSourceImpl;
  ${mutantFn}
  return { buildSourceLabel, state };
`;
// eslint-disable-next-line no-new-func
const mut = new Function('labelDataSourceImpl', mutCtxSrc)(boom).buildSourceLabel();
ok(mut.unknown !== true, '变异体 M1：unknown=false 时判据必红（原判据要求 === true）', `unknown=${mut.unknown}`);

const mutantFn2 = buildFn.replace(/degradedKind:\s*'FALLBACK'/, "degradedKind: 'NONE'");
const mut2Src = mutCtxSrc.replace(mutantFn, mutantFn2);
// eslint-disable-next-line no-new-func
const mut2 = new Function('labelDataSourceImpl', mut2Src)(boom).buildSourceLabel();
ok(mut2.degradedKind !== 'FALLBACK', '变异体 M2：degradedKind=NONE 时判据必红', `kind=${mut2.degradedKind}`);

const mutantFn3 = buildFn.replace(/allowed:\s*false/, 'allowed: true');
const mut3Src = mutCtxSrc.replace(mutantFn, mutantFn3);
// eslint-disable-next-line no-new-func
const mut3 = new Function('labelDataSourceImpl', mut3Src)(boom).buildSourceLabel();
ok(mut3.external.allowed !== false, '变异体 M3：兜底 allowed=true 时判据必红（会把不可展示的数据放出去）',
  `allowed=${mut3.external.allowed}`);

const mutantFn4 = buildFn.replace("level: 'UNKNOWN'", "level: 'DEMO'");
const mut4Src = mutCtxSrc.replace(mutantFn, mutantFn4);
// eslint-disable-next-line no-new-func
const mut4 = new Function('labelDataSourceImpl', mut4Src)(boom).buildSourceLabel();
ok(mut4.level !== 'UNKNOWN', '变异体 M4：兜底 level=DEMO 时判据必红（回落到 DEMO 正是最危险的一种）', `level=${mut4.level}`);

console.log(`\n[test-dt405-source-label] 异常路径契约 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
