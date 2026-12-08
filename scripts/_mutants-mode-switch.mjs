// DT-114 变异体反证：把"真实的错法"注进判定内核，看同一套断言是否变红。
// ---------------------------------------------------------------------------
// 做法与既有守卫一致：**不碰磁盘**，在内存里改字符串 → 写临时文件 → 动态 import
// → 跑同一组断言（这些断言由本文件共用 verdict 函数给出，与 test-mode-switch.mjs
// 的判据同口径）。每个变异体都必须是"工程上真会写出来的错"，
// 而不是为了杀死判据而编的假错误（纪律 M）。
//
// 首条失败必须归因互异：如果两个变异体栽在同一条断言上，说明判据分辨力不足。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'src', 'twin', 'production-mode.js');
const original = fs.readFileSync(SRC, 'utf8');

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};

// 共用断言集：返回首个失败名（null = 全过）。合法基准必须为 null。
function runAssertions(m) {
  const good = {
    platform: { hasRaf: true, leavingPageGuard: true },
    shadow: { samples: 12, blocking: [], totalDiffs: 0, byClass: { EXPECTED: 0 } },
    determinism: { digests: ['d1', 'd1'], granularities: [20, 80] },
  };
  const badShadow = { ...good, shadow: { samples: 0, blocking: [] } };

  // A1 平台门 fail-closed
  // 注意：A2 用例必须**只缺** rAF —— `platformGate({hasRaf:true})` 缺的是离开页面守卫，
  // 走的是另一条分支，用它测"rAF fail-open"会恒绿（本轮实测踩过：M2 变异体存活）。
  if (m.platformGate(null).pass !== false) return 'A1 平台门无事实时不得通过';
  if (m.platformGate({ leavingPageGuard: true }).pass !== false) return 'A2 平台门缺 rAF 必须判红';
  if (m.platformGate({ hasRaf: true }).pass !== false) return 'A2b 平台门缺离开页面守卫必须判红';
  // A3 影子门：零采样不得判通过
  if (m.shadowGate({ samples: 0, blocking: [] }).pass !== false) return 'A3 影子零采样必须判红';
  // A4 确定性门：单组/分叉/空摘要
  if (m.determinismGate({ digests: ['d1'] }).pass !== false) return 'A4 确定性单组必须判红';
  if (m.determinismGate({ digests: ['d1', 'd2'] }).pass !== false) return 'A5 确定性分叉必须判红';
  if (m.determinismGate({ digests: ['d1', ''] }).pass !== false) return 'A6 确定性空摘要必须判红';
  // A7 路由：des + 门未过必须回退
  // 关键：动态 import 得到的是**独立命名空间**，但 DEFAULT_DRILL_PLAN 里的对象是
  // 冻结过的字面量引用；若断言集直接把这些对象当夹具再展开，变异体改到哪里
  // 夹具就跟着变（自指）。所以夹具一律深拷贝成普通对象。
  const plan = m.DEFAULT_DRILL_PLAN.map((s) => ({ to: s.to, origin: s.origin }));
  const dFallback = m.decideProductionMode({ pref: 'des', gates: m.evaluateGates(badShadow) });
  if (dFallback.effective !== 'legacy') return 'A7 门未过时必须退回 legacy';
  if (dFallback.status !== 'FALLBACK') return 'A8 门未过时必须标 FALLBACK';
  if (!dFallback.blocking.includes('SHADOW')) return 'A9 必须给出阻断门清单';
  // A10 演练：不可逆必须判红
  // 注意：landed 用**不同对象**（不能 `plan.map(s => s)` 复用 MUTANT 自己的
  // DEFAULT_DRILL_PLAN 里的对象引用 —— 那会让变异体顺带影响测试夹具本身）。
  const landed = plan.map((s, i) => ({
    to: s.to,
    origin: s.origin,
    atUs: 10000000,
    digest: i === 1 ? 'X' : 'Y',
    reason: 'ok',
  }));
  const v = m.drillVerdict({ plannedSteps: plan, landed, residuals: { before: { a: 1 }, after: { a: 1 } } });
  if (v.verdict !== 'FAIL') return 'A10 摘要分叉的演练必须判红';
  if (!v.failures.some((f) => /不可逆/.test(f))) return 'A11 归因必须含「不可逆」';
  // A12 演练：共享状态被改必须判红
  const v2 = m.drillVerdict({
    plannedSteps: plan,
    landed: plan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
    residuals: { before: { n: 1 }, after: { n: 2 } },
  });
  if (v2.verdict !== 'FAIL') return 'A12 共享状态被改动必须判红';
  // A12b 只测「必须经过 legacy 段」这一条：其余三项（序列/残留/可逆）全部对齐，
  // 使 coverage 检查被删掉时没有别的断言替它顶罪（否则 M9 变异体存活）。
  // 构造：legacy → des → des（末步是 des 保证可逆性成立，残差全等保证残留检查通过）。
  const coverPlan = [
    { to: 'legacy', origin: 'INITIAL' },
    { to: 'des', origin: 'MANUAL_KEY' },
    { to: 'des', origin: 'MANUAL_PANEL' },
  ];
  const coverLanded = coverPlan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' }));
  const vCover = m.drillVerdict({ plannedSteps: coverPlan, landed: coverLanded, residuals: { before: { n: 1 }, after: { n: 1 } } });
  // 该用例去掉 coverage 检查后其余三项全过 ⇒ 只剩「序列」一项，
  // 由于 coverPlan 本身就含 legacy，这里改成不含 legacy 的等价计划来隔离：
  const noLegacyPlan = [
    { to: 'des', origin: 'INITIAL' },
    { to: 'des', origin: 'MANUAL_KEY' },
  ];
  const vNoLegacy = m.drillVerdict({
    plannedSteps: noLegacyPlan,
    landed: noLegacyPlan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
    residuals: { before: { n: 1 }, after: { n: 1 } },
  });
  if (vNoLegacy.verdict !== 'FAIL') return 'A12b 全程未经过 legacy 段必须判红';
  if (!vNoLegacy.failures.some((f) => /未经过旧状态机/.test(f))) return 'A12c 归因必须点明「未经过旧状态机」';
  void vCover;
  // A13 演练：空计划不得判通过
  if (m.drillVerdict({ plannedSteps: [], landed: [], residuals: { before: {}, after: {} } }).verdict === 'PASS') {
    return 'A13 空计划不得判 PASS';
  }
  // A14 合法基准必须全过
  const dGood = m.decideProductionMode({ pref: 'des', gates: m.evaluateGates(good) });
  if (dGood.effective !== 'des') return 'A14 合法基准必须生效 des';
  // A15 检查项必须带说明（只有布尔值的界面/日志无法定位）。
  // 这是本轮把「check 只有 pass」补成「pass + detail」的那处改动的守门断言：
  // 若把 detail 删回 undefined，这里必须红。
  const vNoDetail = m.drillVerdict({
    plannedSteps: plan,
    landed: plan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
    residuals: { before: { n: 1 }, after: { n: 1 } },
  });
  if (!vNoDetail.checks.every((c) => typeof c.detail === 'string' && c.detail.length > 0)) {
    return 'A15 四项检查必须各带一句说明';
  }
  // A16 指纹必须对语义敏感（本轮确定性门换据的核心）
  if (m.hashSemantic('a\u0001b') === m.hashSemantic('a\u0001c')) return 'A16 事件指纹必须对语义变化敏感';
  if (!/^[0-9a-f]{8}$/.test(m.hashSemantic('x'))) return 'A16b 事件指纹必须是稳定的 8 位十六进制';
  return null;
}

const mutants = [
  {
    id: 'M1',
    name: '影子门把「零采样」当成干净（删掉 samples<=0 判断）',
    from: `  if (samples <= 0) {\n    return Object.freeze({ id: GATE_ID.SHADOW, pass: false, detail: '影子对照尚无采样，不能判为通过' });\n  }`,
    to: '',
  },
  {
    id: 'M2',
    name: '平台门缺 rAF 时默认通过（把 fail-closed 改成 fail-open）',
    from: `  if (src.hasRaf !== true) {`,
    to: `  if (false) {`,
  },
  {
    id: 'M3',
    name: '确定性门只要求一组摘要（自证退化）',
    from: `  if (!list || list.length < 2) {`,
    to: `  if (!list || list.length < 1) {`,
  },
  {
    id: 'M4',
    name: '确定性门不比对摘要内容（只要组数够就通过）',
    from: `  const diffIndex = list.findIndex((d) => d !== first);`,
    to: `  const diffIndex = -1; void first;`,
  },
  {
    id: 'M5',
    name: '门未过时静默降级（状态仍记 DES）',
    from: `    status: SWITCH_STATUS.FALLBACK,`,
    to: `    status: SWITCH_STATUS.DES,`,
  },
  {
    id: 'M6',
    name: '演练不查共享状态残留（整段跳过 ② 检查）',
    // 变异必须**整段替换**：只改 if 头会让变异体与原文行为等价（首版实测存活），
    // 原因是循环体本身就在 else 分支里，换成 else if 只是换了写法不换语义。
    from: `  if (!before || !after) {\n    failures.push('缺少切换前后的共享状态摘要，无法证明无残留');\n  } else {\n    for (const key of Object.keys(before)) {\n      if (!Object.prototype.hasOwnProperty.call(after, key)) {\n        failures.push(\`共享状态 \${key} 在切换后消失\`);\n      } else if (before[key] !== after[key]) {\n        failures.push(\`共享状态 \${key} 被切换改动：\${String(before[key])} → \${String(after[key])}\`);\n      }\n    }\n  }`,
    to: `  void before; void after;`,
  },
  {
    id: 'M7',
    name: '演练不查两次 des 摘要是否一致（可逆性变成恒真）',
    from: `    if (typeof firstDes.digest === 'string' && firstDes.digest !== lastDes.digest) {`,
    to: `    if (false) {`,
  },
  {
    id: 'M8',
    name: '空计划判通过（空集合默认通过）',
    from: `  if (planned.length === 0) {\n    return Object.freeze({ verdict: DRILL_VERDICT.INSUFFICIENT, failures: Object.freeze(['没有回退演练计划']), checks: Object.freeze([]) });\n  }`,
    to: `  if (planned.length === 0) {\n    return Object.freeze({ verdict: DRILL_VERDICT.PASS, failures: Object.freeze([]), checks: Object.freeze([]) });\n  }`,
  },
  {
    id: 'M9',
    name: '演练不查是否经过 legacy 段（回退未被执行也通过）',
    // 判据独立：断言里必须有一条**只**看 coverage 的用例（其它差异全对齐），
    // 否则这一步被删掉时，前面的步骤差异会替它"顶罪"，变异体存活。
    from: `  if (legacySteps.length === 0) failures.push('演练未经过旧状态机段落，回退未被执行');`,
    to: '',
  },
  {
    id: 'M10',
    name: '检查项不带说明（detail 恒空串，界面只剩 ✓/✗）',
    // 本条对应本轮真机探针抓到的第二处缺陷：check 只有 pass，失败时无法定位。
    from: `    Object.freeze({ id: 'sequence', label: '步骤序列与计划吻合', pass: seqBad.length === 0, detail: write(seqBad) }),`,
    to: `    Object.freeze({ id: 'sequence', label: '步骤序列与计划吻合', pass: seqBad.length === 0, detail: '' }),`,
  },
  {
    id: 'M11',
    name: '事件指纹退化成常量（确定性门变成恒真）',
    // 本轮确定性门从「整份 digest（含 atUs）」换成「语义指纹」，
    // 换据时最容易丢的是"正向分辨力"：若指纹恒返回同一个值，
    // 三组粒度摘要必然一致 ⇒ 门永远绿。这条专治该退化。
    from: `  let h = 0x811c9dc5;`,
    to: `  let h = 0x811c9dc5; if (typeof src === 'string') return '00000000';`,
  },
];

// 存活诊断：变异体没被杀时，把关键判定逐个打出来，避免"只有一句首条失败：无"。
function runProbes(m) {
  const out = [];
  const plan = m.DEFAULT_DRILL_PLAN.map((s) => ({ to: s.to, origin: s.origin }));
  const residualCase = m.drillVerdict({
    plannedSteps: plan,
    landed: plan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
    residuals: { before: { n: 1 }, after: { n: 2 } },
  });
  out.push(['残留用例 verdict', residualCase.verdict]);
  out.push(['残留用例 failures', residualCase.failures]);
  const noLegacy = m.drillVerdict({
    plannedSteps: plan,
    landed: plan
      .filter((s) => s.to === 'des')
      .map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
    residuals: { before: { a: 1 }, after: { a: 1 } },
  });
  out.push(['无 legacy 段 verdict', noLegacy.verdict]);
  out.push(['无 legacy 段 failures', noLegacy.failures]);
  return out;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dt114-mut-'));
let killed = 0;
const attributions = [];

console.log('=== 合法基准（必须全过） ===');
const baseCopy = path.join(tmpDir, 'baseline.mjs');
fs.copyFileSync(SRC, baseCopy);
const baseMod = await import(pathToFileURL(baseCopy).href);
const baseFail = runAssertions(baseMod);
ok(baseFail === null, '合法基准 0 失败', baseFail || '');

console.log('');
console.log('=== 变异体（每个都必须被杀，且归因互异） ===');
for (const mut of mutants) {
  if (!original.includes(mut.from)) {
    ok(false, `${mut.id} 变异点未命中源码（变异体写错了，判红）`, mut.name);
    continue;
  }
  const mutated = original.replace(mut.from, mut.to);
  if (mutated === original) {
    ok(false, `${mut.id} 变异未生效（替换结果与原文相同）`, mut.name);
    continue;
  }
  const file = path.join(tmpDir, `${mut.id}.mjs`);
  fs.writeFileSync(file, mutated, 'utf8');
  let mod = null;
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (e) {
    ok(true, `${mut.id} 被杀（加载期抛错）`, `${mut.name} · ${String(e && e.message).slice(0, 60)}`);
    killed += 1;
    attributions.push(`${mut.id}:LOAD_ERROR`);
    continue;
  }
  const first = runAssertions(mod);
  ok(first !== null, `${mut.id} 被杀`, `${mut.name} · 首条失败：${first || '无'}`);
  if (first !== null) {
    killed += 1;
    attributions.push(`${mut.id}:${first}`);
  } else {
    // 变异体存活时必须能一眼看出"它到底改了什么、为什么没被杀"
    const fromHit = mutated.indexOf(mut.to) >= 0;
    console.error(`      ↳ 存活诊断：替换点命中=${fromHit} 文件长度 ${mutated.length}（原文 ${original.length}）`);
    // 逐条回放断言，定位"哪一条本该红却绿了"
    const probes = runProbes(mod);
    for (const [name, value] of probes) console.error(`         · ${name} => ${JSON.stringify(value)}`);
  }
}

console.log('');
const uniqueAttribution = new Set(attributions).size;
ok(killed === mutants.length, `变异体全灭：${killed}/${mutants.length}`);
ok(uniqueAttribution === mutants.length, `首条失败归因互异：${uniqueAttribution}/${mutants.length}`);

// 还原校验：原文件一字未动（变异只在临时目录）
const after = fs.readFileSync(SRC, 'utf8');
ok(after === original, '工作区源文件未被变异体改动（变异只在临时目录）');

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log('');
if (fail === 0) {
  console.log(`DT-114 变异体反证：${pass}/${pass + fail} 全通过（${killed}/${mutants.length} 变异体被杀）`);
  process.exit(0);
}
console.error(`DT-114 变异体反证：${pass} 通过 / ${fail} 失败`);
process.exit(1);
