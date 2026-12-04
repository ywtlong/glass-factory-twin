#!/usr/bin/env node
// DT-006 通用 gate runner CLI：读取 gate 计划，串行执行命令，写出逐闸门证据与汇总。
// 用法：
//   node scripts/dt-gate-runner.mjs                          # 跑 gates/default.json
//   node scripts/dt-gate-runner.mjs <plan.json>              # 跑指定计划
//   node scripts/dt-gate-runner.mjs --only G3-unit,G2-static # 只跑指定闸门
//   node scripts/dt-gate-runner.mjs --run-id RUN-20261204 --out /tmp/evidence
//   node scripts/dt-gate-runner.mjs --json                   # 汇总以 JSON 输出到 stdout
//   node scripts/dt-gate-runner.mjs --list                   # 只列出闸门，不执行
// 退出码：0 全部 required 闸门通过；1 存在阻塞失败；2 配置或 IO 错误。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runGatePlan, renderSummaryMarkdown, validateGateConfig, GATE_SCHEMA_VERSION } from './_lib/dt-gate-runner.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultPlan = path.join(projectRoot, 'docs/digital-twin-leapfrog/gates/default.json');

const argv = process.argv.slice(2);
const flags = { json: false, list: false, runId: '', out: '', only: '' };
const positional = [];

for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === '--json') flags.json = true;
  else if (a === '--list') flags.list = true;
  else if (a === '--run-id') flags.runId = argv[++i] || '';
  else if (a.startsWith('--run-id=')) flags.runId = a.slice('--run-id='.length);
  else if (a === '--out') flags.out = argv[++i] || '';
  else if (a.startsWith('--out=')) flags.out = a.slice('--out='.length);
  else if (a === '--only') flags.only = argv[++i] || '';
  else if (a.startsWith('--only=')) flags.only = a.slice('--only='.length);
  else if (a.startsWith('-')) {
    console.error(`错误：未知参数 ${a}`);
    process.exit(2);
  } else positional.push(a);
}

function fail(message, code = 2) {
  if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: message }, null, 2) + '\n');
  else console.error(`错误：${message}`);
  process.exit(code);
}

// runId 会进文件名，只保留安全字符。
function safeName(s) {
  return String(s).replace(/[^A-Za-z0-9._-]/g, '-');
}

function defaultRunId() {
  return `RUN-${new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, 'Z').replace('T', 'T')}`;
}

function gitHead() {
  try {
    return String(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' })).trim();
  } catch {
    return '';
  }
}

const planPath = positional[0] ? path.resolve(projectRoot, positional[0]) : defaultPlan;
if (!fs.existsSync(planPath)) fail(`gate 计划不存在：${planPath}`);

let plan;
try {
  plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
} catch (e) {
  fail(`gate 计划解析失败：${e.message}`);
}

// 先整体校验配置，再决定是否执行：配置有错不得执行任何命令。
const checked = validateGateConfig(plan);
if (!checked.ok) {
  const detail = checked.errors.map((e) => `  ${e.code}  ${e.field ? e.field + ': ' : ''}${e.message}`).join('\n');
  if (flags.json) {
    process.stdout.write(JSON.stringify({ ok: false, planId: checked.planId, errors: checked.errors }, null, 2) + '\n');
  } else {
    console.error(`错误：gate 计划校验失败（${checked.errors.length} 条）\n${detail}`);
  }
  process.exit(2);
}

if (flags.list) {
  for (const g of checked.gates) {
    console.log(`${g.id.padEnd(18)} required=${g.required ? 'yes' : 'no '} skip=${g.skip ? 'yes' : 'no '} timeoutMs=${g.timeoutMs}  ${[g.command, ...g.args].join(' ')}`);
  }
  process.exit(0);
}

let gates = checked.gates;
if (flags.only) {
  const want = flags.only.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = want.filter((id) => !gates.some((g) => g.id === id));
  if (unknown.length > 0) fail(`--only 指定了不存在的闸门：${unknown.join(', ')}`);
  gates = gates.filter((g) => want.includes(g.id));
  if (gates.length === 0) fail('--only 过滤后没有闸门可执行');
}

const runId = safeName(flags.runId || defaultRunId());
const outRoot = path.resolve(projectRoot, flags.out || path.join('docs/digital-twin-leapfrog/evidence'));
const runDir = path.join(outRoot, runId);
const gatesDir = path.join(runDir, 'gates');

try {
  fs.mkdirSync(gatesDir, { recursive: true });
} catch (e) {
  fail(`证据目录创建失败：${e.message}`);
}

// 真实 runner：同步 spawn，超时由 spawnSync 的 timeout 生效，超出记 timeout。
function makeRunner(root) {
  return ({ command, args, cwd, timeoutMs }) => {
    const startedAt = Date.now();
    const r = spawnSync(command, args, {
      cwd: cwd ? path.join(root, cwd) : root,
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 32 * 1024 * 1024,
      windowsHide: true,
    });
    const code = String((r.error && r.error.code) || '');
    const timedOut = code === 'ETIMEDOUT' || (r.status === null && r.signal === 'SIGTERM' && Date.now() - startedAt >= timeoutMs);
    return {
      exitCode: typeof r.status === 'number' ? r.status : null,
      signal: r.signal || null,
      stdout: r.stdout || '',
      stderr: r.stderr || '',
      timedOut,
      error: r.error && !timedOut ? r.error.message : '',
      durationMs: Date.now() - startedAt,
    };
  };
}

const commit = gitHead();
const executed = await runGatePlan({
  plan: { ...plan, gates },
  runner: makeRunner(projectRoot),
  meta: { runId, commit },
  maxOutputChars: Number.isInteger(plan.maxOutputChars) && plan.maxOutputChars > 0 ? plan.maxOutputChars : undefined,
});

if (executed.errors.length > 0) {
  fail(`执行前校验失败：${executed.errors.map((e) => e.message).join('；')}`);
}

// 逐闸门证据：一条闸门一个 JSON，字段固定，供证据包与趋势分析消费。
try {
  for (const r of executed.results) {
    const payload = {
      schemaVersion: GATE_SCHEMA_VERSION,
      planId: executed.planId,
      runId,
      commit,
      gate: r.gate,
      status: r.status,
      required: r.required,
      blocking: r.blocking,
      command: r.command,
      args: r.args,
      cwd: r.cwd,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      durationMs: r.durationMs,
      timeoutMs: r.timeoutMs,
      exitCode: r.exitCode,
      signal: r.signal,
      timedOut: r.timedOut,
      outputBytes: r.outputBytes,
      outputTruncated: r.outputTruncated,
      failures: r.failures,
      skipped: r.skipped,
      artifactGlobs: r.artifactGlobs,
      stdout: r.stdout,
      stderr: r.stderr,
    };
    fs.writeFileSync(path.join(gatesDir, `${safeName(r.gate)}.json`), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }

  const summary = { schemaVersion: GATE_SCHEMA_VERSION, commit, ...executed.summary };
  fs.writeFileSync(path.join(runDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(runDir, 'summary.md'), renderSummaryMarkdown(executed.summary, executed.results) + '\n', 'utf8');

  if (flags.json) {
    process.stdout.write(
      JSON.stringify(
        {
          ok: executed.ok,
          planId: executed.planId,
          runId,
          commit,
          outDir: path.relative(projectRoot, runDir).replace(/\\/g, '/'),
          summary,
          gates: executed.results.map((r) => ({
            gate: r.gate,
            status: r.status,
            required: r.required,
            exitCode: r.exitCode,
            durationMs: r.durationMs,
            outputTruncated: r.outputTruncated,
          })),
        },
        null,
        2,
      ) + '\n',
    );
  } else {
    console.log(`gate 计划 ${executed.planId}  runId=${runId}`);
    for (const r of executed.results) {
      const mark = r.status === 'pass' ? '✓' : r.status === 'skipped' ? '-' : '✗';
      const note = (r.failures || []).concat(r.skipped || []).map((f) => f.message).join('；');
      console.log(`  ${mark} ${r.gate.padEnd(18)} ${r.status.padEnd(8)} ${String(r.durationMs).padStart(6)}ms  ${note}`);
    }
    console.log(`required ${executed.summary.requiredTotal} 个，阻塞失败 ${executed.summary.blockingFailed.length} 个`);
    console.log(`证据目录 ${path.relative(projectRoot, runDir).replace(/\\/g, '/')}`);
    console.log(executed.ok ? '结果：通过' : '结果：失败');
  }
} catch (e) {
  fail(`证据写入失败：${e.message}`);
}

process.exit(executed.ok ? 0 : 1);
