// DT-006 gate runner 验收测试：配置判据、执行语义、汇总、截断、证据字段与 CLI 退出码。
// node scripts/test-dt-gate-runner.mjs
// 反证方式：对真实 default.json 做单点变异，每个变异体都必须被 validateGateConfig 拒绝。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CODES,
  DEFAULT_MAX_OUTPUT_CHARS,
  GATE_ID_RE,
  GATE_STATUSES,
  renderSummaryMarkdown,
  runGatePlan,
  statusOfRun,
  summarizeGateResults,
  truncateOutput,
  validateGateConfig,
} from './_lib/dt-gate-runner.mjs';
import { checkFileBoundary } from './_lib/dt-task-contract.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const planPath = path.join(projectRoot, 'docs/digital-twin-leapfrog/gates/default.json');
const cliPath = path.join(projectRoot, 'scripts/dt-gate-runner.mjs');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}`);
  }
};

const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const codesOf = (r) => new Set(r.errors.map((e) => e.code));
const hasCode = (r, code) => codesOf(r).has(code);

// 最小合法计划，供执行语义测试使用。
function miniPlan(overrides = {}) {
  return {
    schemaVersion: '1.0',
    planId: 'test-plan',
    gates: [{ id: 'G3-unit', command: 'node', args: ['-e', '0'], timeoutMs: 1000, required: true, artifactGlobs: [] }],
    ...overrides,
  };
}

// 固定时钟，保证 startedAt/finishedAt 可断言。
function fixedClock() {
  let tick = 0;
  return () => new Date(Date.UTC(2026, 11, 4, 10, 0, tick++)).toISOString();
}

console.log('① 默认 gate 计划必须合法（正向判据）');
const base = validateGateConfig(plan);
ok(base.ok === true, `gates/default.json 校验通过（错误 ${base.errors.length} 条）`);
ok(base.planId === 'dt-gate-plan-v1', `planId 解析正确：${base.planId}`);
ok(base.gates.length === 7, `闸门数 7（实际 ${base.gates.length}）`);
const ids = base.gates.map((g) => g.id);
ok(ids.join(',') === 'G0-baseline,G2-static,G3-unit,G4-browser,G6-performance,G8-artifact,G9-live', `闸门 ID 与 WBS 对齐：${ids.join(',')}`);
ok(ids.every((id) => GATE_ID_RE.test(id)), '全部 gate id 符合 G\\d+-name 格式');
ok(
  base.gates.every((g) => typeof g.command === 'string' && g.command !== '' && Array.isArray(g.args) && Number.isInteger(g.timeoutMs) && g.timeoutMs > 0 && typeof g.required === 'boolean' && Array.isArray(g.artifactGlobs)),
  '每个闸门都带 command/args/timeoutMs/required/artifactGlobs',
);
ok(base.gates.filter((g) => g.required).length >= 3, `required=true 的闸门 ≥3（实际 ${base.gates.filter((g) => g.required).length}）`);
ok(base.gates.some((g) => !g.required && g.skip), '存在 required=false 且 skip=true 的闸门（浏览器/线上哨兵）');
ok(
  base.gates.every((g) => g.artifactGlobs.every((x) => checkFileBoundary(x) === null)),
  '全部 artifactGlobs 都是仓库相对路径',
);

console.log('② 配置判据：每类缺陷都必须被抓出（非法配置一律拒绝执行）');
const bad = (mutate) => {
  const p = clone(plan);
  mutate(p);
  return validateGateConfig(p);
};
const missId = bad((p) => {
  delete p.gates[0].id;
});
ok(!missId.ok && hasCode(missId, CODES.ID_MISSING), '缺 id → GATE_ID_MISSING');

const dupId = bad((p) => {
  p.gates[1].id = p.gates[0].id;
});
ok(!dupId.ok && hasCode(dupId, CODES.ID_DUPLICATE), '重复 id → GATE_ID_DUPLICATE');

const emptyCmd = bad((p) => {
  p.gates[0].command = '   ';
});
ok(!emptyCmd.ok && hasCode(emptyCmd, CODES.COMMAND_TYPE), '空白 command → GATE_COMMAND_TYPE');

const missCmd = bad((p) => {
  delete p.gates[0].command;
});
ok(!missCmd.ok && hasCode(missCmd, CODES.COMMAND_MISSING), '缺 command → GATE_COMMAND_MISSING');

const badId = bad((p) => {
  p.gates[0].id = 'gate0';
});
ok(!badId.ok && hasCode(badId, CODES.ID_FORMAT), 'id 格式错 gate0 → GATE_ID_FORMAT');

const zeroTimeout = bad((p) => {
  p.gates[0].timeoutMs = 0;
});
ok(!zeroTimeout.ok && hasCode(zeroTimeout, CODES.TIMEOUT_INVALID), 'timeoutMs=0 → GATE_TIMEOUT_INVALID');

const strRequired = bad((p) => {
  p.gates[0].required = 'yes';
});
ok(!strRequired.ok && hasCode(strRequired, CODES.REQUIRED_INVALID), 'required 写字符串 → GATE_REQUIRED_INVALID');

const badArgs = bad((p) => {
  p.gates[0].args = '--json';
});
ok(!badArgs.ok && hasCode(badArgs, CODES.ARGS_NOT_ARRAY), 'args 写成字符串 → GATE_ARGS_NOT_ARRAY');

const emptyGates = bad((p) => {
  p.gates = [];
});
ok(!emptyGates.ok && hasCode(emptyGates, CODES.GATES_EMPTY), 'gates 为空数组 → GATE_GATES_EMPTY');

const missPlanId = bad((p) => {
  delete p.planId;
});
ok(!missPlanId.ok && hasCode(missPlanId, CODES.PLAN_ID_MISSING), '缺 planId → GATE_PLAN_ID_MISSING');

ok(!validateGateConfig(null).ok && hasCode(validateGateConfig(null), CODES.CONFIG_NOT_OBJECT), 'null 配置 → GATE_CONFIG_NOT_OBJECT');
ok(!validateGateConfig([]).ok, '数组配置 → 失败（不抛异常）');

const absGlob = bad((p) => {
  p.gates[0].artifactGlobs = ['C:/tmp/x.json'];
});
ok(!absGlob.ok && hasCode(absGlob, CODES.GLOBS_INVALID), 'artifactGlobs 绝对路径 → GATE_GLOBS_INVALID');

console.log('③ 变异体批量反证：24 个单点缺陷全部被拒（判据非恒真）');
const mutants = [
  ['删第 1 个 gate 的 id', (p) => delete p.gates[0].id],
  ['删第 3 个 gate 的 command', (p) => delete p.gates[2].command],
  ['gates 换成对象', (p) => { p.gates = {}; }],
  ['gates 置空', (p) => { p.gates = []; }],
  ['planId 置空串', (p) => { p.planId = ''; }],
  ['planId 置 null', (p) => { p.planId = null; }],
  ['id 置空串', (p) => { p.gates[0].id = ''; }],
  ['id 置数字', (p) => { p.gates[0].id = 0; }],
  ['id 小写 g', (p) => { p.gates[0].id = 'g0'; }],
  ['两闸门同 id', (p) => { p.gates[6].id = p.gates[0].id; }],
  ['command 置 null', (p) => { p.gates[0].command = null; }],
  ['command 置空串', (p) => { p.gates[0].command = ''; }],
  ['args 置 null', (p) => { p.gates[0].args = null; }],
  ['args 含数字', (p) => { p.gates[0].args = [1, 2]; }],
  ['timeoutMs 置负', (p) => { p.gates[0].timeoutMs = -1; }],
  ['timeoutMs 置小数', (p) => { p.gates[0].timeoutMs = 1.5; }],
  ['required 置 null', (p) => { p.gates[0].required = null; }],
  ['required 置 1', (p) => { p.gates[0].required = 1; }],
  ['artifactGlobs 置字符串', (p) => { p.gates[0].artifactGlobs = 'x'; }],
  ['artifactGlobs 含 ..', (p) => { p.gates[0].artifactGlobs = ['../x']; }],
  ['artifactGlobs 含空串', (p) => { p.gates[0].artifactGlobs = ['']; }],
  ['cwd 置绝对路径', (p) => { p.gates[0].cwd = '/tmp'; }],
  ['gate 置 null', (p) => { p.gates[1] = null; }],
  ['gate 置字符串', (p) => { p.gates[2] = 'G3-unit'; }],
];
const survivors = mutants.filter(([, mutate]) => {
  const p = clone(plan);
  mutate(p);
  return validateGateConfig(p).ok;
});
ok(survivors.length === 0, `全部 ${mutants.length} 个变异体被拒绝（存活：${survivors.map((s) => s[0]).join('、') || '无'}）`);
ok(mutants.length >= 20 && survivors.length === 0, `变异体数 ${mutants.length} ≥20 且零存活`);

console.log('④ 执行语义：通过、失败、超时、异常、跳过');
const calls = [];
const passRunner = (d) => {
  calls.push(d);
  return { exitCode: 0, stdout: 'ok', stderr: '', signal: null, timedOut: false };
};
const planA = await runGatePlan({ plan: miniPlan(), runner: passRunner, now: fixedClock(), meta: { runId: 'RUN-T1', commit: 'abc123' } });
ok(planA.ok === true, '全 0 退出码 → 整体通过');
ok(planA.results.length === 1 && planA.results[0].status === 'pass', '单闸门状态 pass');
ok(planA.results[0].commit === 'abc123' && planA.results[0].runId === 'RUN-T1', '结果绑定 commit 与 runId');
ok(planA.results[0].startedAt === '2026-12-04T10:00:01.000Z', `注入时钟生效 startedAt=${planA.results[0].startedAt}`);
ok(planA.results[0].finishedAt === '2026-12-04T10:00:02.000Z', `注入时钟生效 finishedAt=${planA.results[0].finishedAt}`);
ok(planA.results[0].durationMs === 1000, `durationMs 由注入时钟派生=${planA.results[0].durationMs}`);
ok(calls.length === 1 && calls[0].id === 'G3-unit' && calls[0].timeoutMs === 1000, 'runner 收到 id/args/timeoutMs 描述符');

const failPlan = await runGatePlan({
  plan: miniPlan({ gates: [{ id: 'G3-unit', command: 'node', args: [], required: true }] }),
  runner: () => ({ exitCode: 3, stdout: '', stderr: 'boom' }),
  now: fixedClock(),
});
ok(failPlan.ok === false, '退出码 3 且 required → 整体失败');
ok(failPlan.results[0].status === 'fail' && failPlan.results[0].blocking === true, '状态 fail 且 blocking=true');
ok(failPlan.results[0].failures[0].code === CODES.EXIT_NONZERO, '失败登记 GATE_EXIT_NONZERO');

const softPlan = await runGatePlan({
  plan: miniPlan({ gates: [{ id: 'G4-browser', command: 'node', args: [], required: false }] }),
  runner: () => ({ exitCode: 1, stdout: '', stderr: '' }),
  now: fixedClock(),
});
ok(softPlan.ok === true, 'required=false 失败不阻塞整体（ok=true）');
ok(softPlan.results[0].status === 'fail' && softPlan.results[0].blocking === false, 'required=false 失败如实记 fail 且 blocking=false');
ok(softPlan.summary.failedGates.includes('G4-browser'), 'required=false 失败仍进入 failedGates');
ok(softPlan.summary.blockingFailed.length === 0, 'blockingFailed 为空');

const timeoutPlan = await runGatePlan({
  plan: miniPlan(),
  runner: () => ({ exitCode: null, signal: 'SIGTERM', timedOut: true }),
  now: fixedClock(),
});
ok(timeoutPlan.results[0].status === 'timeout', 'timedOut → 状态 timeout');
ok(timeoutPlan.results[0].failures[0].code === CODES.TIMED_OUT, '超时登记 GATE_TIMED_OUT');
ok(timeoutPlan.ok === false, '超时且 required → 整体失败');

const throwPlan = await runGatePlan({
  plan: miniPlan(),
  runner: () => {
    throw new Error('spawn failed');
  },
  now: fixedClock(),
});
ok(throwPlan.results[0].status === 'error', 'runner 抛异常 → 状态 error');
ok(/spawn failed/.test(throwPlan.results[0].failures[0].message), '异常信息进入 failures');
ok(statusOfRun({ exitCode: null }) === 'error', '无退出码且无异常 → 按 error 处理（不当默认通过）');

const skipCalls = [];
const skipPlan = await runGatePlan({
  plan: miniPlan({ gates: [{ id: 'G9-live', command: 'node', args: [], required: false, skip: true, skipReason: '需要公网' }] }),
  runner: (d) => {
    skipCalls.push(d);
    return { exitCode: 0 };
  },
  now: fixedClock(),
});
ok(skipPlan.results[0].status === 'skipped', 'skip=true → 状态 skipped');
ok(skipPlan.results[0].skipped[0].message === '需要公网', 'skipReason 进入 skipped 说明');
ok(skipCalls.length === 0, 'skipped 闸门不调用 runner（零副作用）');
ok(skipPlan.ok === true && skipPlan.summary.skipped === 1, 'skipped 计入 summary.skipped 且不阻塞');

console.log('⑤ 输出截断与证据字段');
const long = 'x'.repeat(10000);
const truncPlan = await runGatePlan({
  plan: miniPlan(),
  runner: () => ({ exitCode: 0, stdout: long, stderr: '' }),
  now: fixedClock(),
  maxOutputChars: 100,
});
const tr = truncPlan.results[0];
ok(tr.outputTruncated === true, '超长输出标记 outputTruncated=true');
ok(tr.stdout.includes('已截断') && tr.stdout.length < 200, `截断后长度受控（${tr.stdout.length} 字符）`);
ok(tr.stdout.endsWith('x'.repeat(20)), '截断保留尾部（报错通常在末尾）');
ok(tr.outputBytes === 10000, `原始字节数单独记账 outputBytes=${tr.outputBytes}`);

const shortPlan = await runGatePlan({ plan: miniPlan(), runner: () => ({ exitCode: 0, stdout: 'short' }), now: fixedClock() });
ok(shortPlan.results[0].outputTruncated === false, '短输出不标记截断');
ok(truncateOutput('abc', 10).truncated === false && truncateOutput('abcdef', 3).truncated === true, 'truncateOutput 边界行为正确');
ok(truncateOutput('abc', 0).truncated === true, 'limit=0 也走截断分支（不静默返回全量）');

const evidenceFields = [
  'gate',
  'status',
  'required',
  'blocking',
  'command',
  'args',
  'startedAt',
  'finishedAt',
  'durationMs',
  'timeoutMs',
  'exitCode',
  'failures',
  'skipped',
  'artifactGlobs',
  'outputTruncated',
  'commit',
  'runId',
];
const missing = evidenceFields.filter((f) => !Object.prototype.hasOwnProperty.call(tr, f));
ok(missing.length === 0, `证据结果含全部必填字段（缺：${missing.join(',') || '无'}）`);
ok(GATE_STATUSES.includes(tr.status), '状态取值在 GATE_STATUSES 枚举内');

console.log('⑥ 汇总与 Markdown');
const s1 = summarizeGateResults(
  [
    { gate: 'G0', status: 'pass', required: true, durationMs: 10, blocking: false },
    { gate: 'G2', status: 'fail', required: true, durationMs: 20, blocking: true },
    { gate: 'G4', status: 'skipped', required: false, durationMs: 0, blocking: false },
    { gate: 'G6', status: 'timeout', required: false, durationMs: 30, blocking: false },
  ],
  { planId: 'p', runId: 'r' },
);
ok(s1.total === 4 && s1.pass === 1 && s1.fail === 1 && s1.timeout === 1 && s1.skipped === 1, '汇总分类计数正确');
ok(s1.requiredTotal === 2, 'requiredTotal 只数 required=true');
ok(s1.blockingFailed.join(',') === 'G2' && s1.ok === false, '阻塞失败只含 required 且未通过的闸门');
ok(s1.durationMs === 60, `总耗时累加正确=${s1.durationMs}`);
ok(s1.status === 'fail', '整体 status 与 ok 同步');

const s2 = summarizeGateResults([], { planId: 'empty' });
ok(s2.ok === true && s2.total === 0 && s2.status === 'pass', '空结果集合视为通过（无闸门即无阻塞失败）');

const md = renderSummaryMarkdown(s1, [
  { gate: 'G2', status: 'fail', required: true, exitCode: 1, durationMs: 20, failures: [{ message: '退出码 1' }], skipped: [] },
]);
ok(md.includes('| gate | status |') && md.includes('| G2 | fail |'), 'Markdown 含结果表头与失败行');
ok(/不得用人工审批覆盖硬 gate/.test(md), '失败时输出「不得人工覆盖」提示');
ok(renderSummaryMarkdown(summarizeGateResults([], {}), []).includes('result') === false, 'Markdown 不残留未替换占位');

console.log('⑦ 计划校验先于执行（配置有错时零命令被执行）');
const untouched = [];
const invalidRun = await runGatePlan({
  plan: miniPlan({ gates: [{ id: 'bad-id', command: 'node', args: [], required: true }] }),
  runner: (d) => {
    untouched.push(d);
    return { exitCode: 0 };
  },
  now: fixedClock(),
});
ok(invalidRun.ok === false && invalidRun.results.length === 0, '非法计划不产出任何结果');
ok(untouched.length === 0, '非法计划不调用 runner');
ok(invalidRun.errors.some((e) => e.code === CODES.ID_FORMAT), '非法计划返回具体错误码');

const noRunner = await runGatePlan({ plan: miniPlan(), now: fixedClock() });
ok(noRunner.ok === false && noRunner.errors[0].code === CODES.RUNNER_MISSING, '未注入 runner → GATE_RUNNER_MISSING（不静默通过）');

const orderPlan = await runGatePlan({
  plan: miniPlan({
    gates: [
      { id: 'G0', command: 'node', args: [], required: true },
      { id: 'G2', command: 'node', args: [], required: true },
      { id: 'G3', command: 'node', args: [], required: true },
    ],
  }),
  runner: passRunner,
  now: fixedClock(),
});
ok(orderPlan.results.map((r) => r.gate).join(',') === 'G0,G2,G3', '闸门按配置顺序串行执行');

console.log('⑧ CLI 端到端：证据落盘与退出码');
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-gates-'));
const outDir = path.join(tmpRoot, 'evidence');
const okCmd = ['-e', "console.log('gate-ok')"];
const failCmd = ['-e', 'process.exit(3)'];

const writePlan = (name, gates) => {
  const p = path.join(tmpRoot, name);
  fs.writeFileSync(p, JSON.stringify({ schemaVersion: '1.0', planId: `plan-${name}`, gates }, null, 2), 'utf8');
  return p;
};
const runCli = (args) => spawnSync(process.execPath, [cliPath, ...args], { cwd: projectRoot, encoding: 'utf8' });

const okPlanPath = writePlan('ok.json', [
  { id: 'G0-baseline', command: process.execPath, args: okCmd, required: true, timeoutMs: 20000, artifactGlobs: [] },
  { id: 'G2-static', command: process.execPath, args: okCmd, required: true, timeoutMs: 20000, artifactGlobs: [] },
  { id: 'G4-browser', command: process.execPath, args: failCmd, required: false, timeoutMs: 20000, artifactGlobs: [] },
]);
const cliOk = runCli([okPlanPath, '--out', outDir, '--run-id', 'RUN-TEST-1']);
ok(cliOk.status === 0, `required 全通过时 CLI 退出码 0（实际 ${cliOk.status}）`);
const runDir = path.join(outDir, 'RUN-TEST-1');
ok(fs.existsSync(path.join(runDir, 'summary.json')) && fs.existsSync(path.join(runDir, 'summary.md')), '写出 summary.json 与 summary.md');
ok(
  ['G0-baseline.json', 'G2-static.json', 'G4-browser.json'].every((f) => fs.existsSync(path.join(runDir, 'gates', f))),
  '逐闸门证据 JSON 全部落盘',
);
const g4 = JSON.parse(fs.readFileSync(path.join(runDir, 'gates', 'G4-browser.json'), 'utf8'));
ok(g4.status === 'fail' && g4.required === false && g4.blocking === false, 'required=false 的失败证据如实记录且不阻塞');
ok(g4.exitCode === 3 && typeof g4.startedAt === 'string' && typeof g4.durationMs === 'number', '证据含退出码与时间字段');
const sum = JSON.parse(fs.readFileSync(path.join(runDir, 'summary.json'), 'utf8'));
ok(sum.ok === true && sum.total === 3 && sum.pass === 2 && sum.fail === 1, 'summary.json 计数与整体结论一致');
ok(typeof sum.commit === 'string', 'summary.json 带 commit 字段（取不到时为空串而不是 undefined）');

const failPath = writePlan('fail.json', [
  { id: 'G3-unit', command: process.execPath, args: failCmd, required: true, timeoutMs: 20000, artifactGlobs: [] },
]);
const cliFail = runCli([failPath, '--out', outDir, '--run-id', 'RUN-TEST-2']);
ok(cliFail.status === 1, `required 失败时 CLI 退出码 1（实际 ${cliFail.status}）`);

const badConfigPath = writePlan('bad.json', [{ id: 'oops', command: process.execPath, args: okCmd, required: true }]);
const cliBadCfg = runCli([badConfigPath, '--out', outDir, '--run-id', 'RUN-TEST-3']);
ok(cliBadCfg.status === 2, `配置非法时 CLI 退出码 2（实际 ${cliBadCfg.status}）`);
ok(!fs.existsSync(path.join(outDir, 'RUN-TEST-3', 'summary.json')), '配置非法时不落任何证据');

const brokenPath = path.join(tmpRoot, 'broken.json');
fs.writeFileSync(brokenPath, '{ not json', 'utf8');
ok(runCli([brokenPath, '--out', outDir]).status === 2, 'JSON 解析失败退出码 2');

const cliOnly = runCli([okPlanPath, '--out', outDir, '--run-id', 'RUN-TEST-4', '--only', 'G0-baseline']);
ok(cliOnly.status === 0, '--only 执行通过退出码 0');
const onlySum = JSON.parse(fs.readFileSync(path.join(outDir, 'RUN-TEST-4', 'summary.json'), 'utf8'));
ok(onlySum.total === 1 && onlySum.pass === 1, `--only 只执行指定闸门（total=${onlySum.total}）`);

const cliList = runCli([okPlanPath, '--list']);
ok(cliList.status === 0 && /G0-baseline/.test(cliList.stdout) && !fs.existsSync(path.join(outDir, 'RUN-TEST-5')), '--list 只列出闸门不执行');

const cliJson = runCli([okPlanPath, '--out', outDir, '--run-id', 'RUN-TEST-6', '--json']);
let cliJsonParsed = null;
try {
  cliJsonParsed = JSON.parse(cliJson.stdout || '');
} catch {
  cliJsonParsed = null;
}
ok(cliJson.status === 0 && cliJsonParsed && cliJsonParsed.ok === true && Array.isArray(cliJsonParsed.gates), '--json 输出可解析且含 gates 明细');

ok(fs.existsSync(path.join(outDir, 'RUN-TEST-6', 'summary.md')), '每次运行独立目录，不覆盖历史证据');
ok(DEFAULT_MAX_OUTPUT_CHARS === 4000, '默认输出上限 4000 字符（可被 maxOutputChars 覆盖）');

fs.rmSync(tmpRoot, { recursive: true, force: true });

console.log(`\n结果：${pass} 通过，${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
