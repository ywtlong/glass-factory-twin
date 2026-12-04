// DT-006 通用 gate runner 纯逻辑：配置校验、计划执行（runner 依赖注入）、结果汇总、Markdown 渲染。
// 零外部依赖；除注入的 runner 外无 IO。CLI 见 scripts/dt-gate-runner.mjs。
import { checkFileBoundary } from './dt-task-contract.mjs';

export const GATE_SCHEMA_VERSION = '1.0';

// gate 结果状态。pass 之外一律计入 requiredFailed（仅当 required=true 时阻塞）。
export const GATE_STATUSES = ['pass', 'fail', 'timeout', 'error', 'skipped'];

// gate ID 形如 G0 / G3-unit / G6-performance（见 01-工程基线与并行治理.md 7.2）。
export const GATE_ID_RE = /^G\d{1,2}(-[a-z0-9]+)*$/;

// 默认超时 10 分钟；默认输出保留 4000 字符（保留尾部，报错通常在末尾）。
export const DEFAULT_TIMEOUT_MS = 600000;
export const DEFAULT_MAX_OUTPUT_CHARS = 4000;

// 已知字段。未知字段容忍（契约原则：消费者对未知字段 tolerant）。
export const GATE_FIELDS = [
  'id',
  'command',
  'args',
  'cwd',
  'timeoutMs',
  'required',
  'skip',
  'skipReason',
  'artifactGlobs',
  'notes',
];

export const CODES = {
  NOT_OBJECT: 'GATE_NOT_OBJECT',
  CONFIG_NOT_OBJECT: 'GATE_CONFIG_NOT_OBJECT',
  PLAN_ID_MISSING: 'GATE_PLAN_ID_MISSING',
  GATES_NOT_ARRAY: 'GATE_GATES_NOT_ARRAY',
  GATES_EMPTY: 'GATE_GATES_EMPTY',
  GATE_NOT_OBJECT: 'GATE_NOT_OBJECT',
  ID_MISSING: 'GATE_ID_MISSING',
  ID_FORMAT: 'GATE_ID_FORMAT',
  ID_DUPLICATE: 'GATE_ID_DUPLICATE',
  COMMAND_MISSING: 'GATE_COMMAND_MISSING',
  COMMAND_TYPE: 'GATE_COMMAND_TYPE',
  ARGS_NOT_ARRAY: 'GATE_ARGS_NOT_ARRAY',
  TIMEOUT_INVALID: 'GATE_TIMEOUT_INVALID',
  REQUIRED_INVALID: 'GATE_REQUIRED_INVALID',
  GLOBS_INVALID: 'GATE_GLOBS_INVALID',
  CWD_INVALID: 'GATE_CWD_INVALID',
  RUNNER_MISSING: 'GATE_RUNNER_MISSING',
  EXIT_NONZERO: 'GATE_EXIT_NONZERO',
  TIMED_OUT: 'GATE_TIMED_OUT',
  RUNNER_ERROR: 'GATE_RUNNER_ERROR',
  SKIPPED: 'GATE_SKIPPED',
};

function err(code, field, message) {
  return { code, field, message };
}

export function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// 输出截断：保留尾部并对丢弃字符数显式记账，禁止静默截断。
export function truncateOutput(text, limit = DEFAULT_MAX_OUTPUT_CHARS) {
  const s = text === null || text === undefined ? '' : String(text);
  const max = Number.isFinite(limit) && limit >= 0 ? Math.floor(limit) : DEFAULT_MAX_OUTPUT_CHARS;
  if (s.length <= max) return { text: s, truncated: false, bytes: s.length, dropped: 0 };
  const dropped = s.length - max;
  return { text: `[…已截断 ${dropped} 字符…]\n${s.slice(s.length - max)}`, truncated: true, bytes: s.length, dropped };
}

// 校验 gate 配置。返回 { ok, planId, gates, errors }，errors 为 [{ code, field, message }]。
export function validateGateConfig(config) {
  const errors = [];
  const empty = { ok: false, planId: null, gates: [], errors };

  if (!isPlainObject(config)) {
    errors.push(err(CODES.CONFIG_NOT_OBJECT, '', `gate 配置必须是 JSON 对象，实际是 ${Array.isArray(config) ? 'array' : typeof config}`));
    return empty;
  }

  if (typeof config.planId !== 'string' || config.planId.trim() === '') {
    errors.push(err(CODES.PLAN_ID_MISSING, 'planId', 'planId 必须是非空字符串'));
  }

  if (!Array.isArray(config.gates)) {
    errors.push(err(CODES.GATES_NOT_ARRAY, 'gates', `gates 必须是数组，实际是 ${typeof config.gates}`));
    return { ok: false, planId: config.planId || null, gates: [], errors };
  }
  if (config.gates.length === 0) {
    errors.push(err(CODES.GATES_EMPTY, 'gates', 'gates 至少要有 1 个闸门'));
  }

  const seen = new Map();
  const gates = [];

  config.gates.forEach((raw, index) => {
    const where = `gates[${index}]`;
    if (!isPlainObject(raw)) {
      errors.push(err(CODES.GATE_NOT_OBJECT, where, `${where} 必须是对象`));
      return;
    }

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (id === '') {
      errors.push(err(CODES.ID_MISSING, `${where}.id`, `${where} 缺少 id`));
    } else if (!GATE_ID_RE.test(id)) {
      errors.push(err(CODES.ID_FORMAT, `${where}.id`, `gate id 必须形如 G3-unit，实际为 ${JSON.stringify(raw.id)}`));
    } else if (seen.has(id)) {
      errors.push(err(CODES.ID_DUPLICATE, `${where}.id`, `gate id ${id} 重复（已出现在 ${seen.get(id)}）`));
    } else {
      seen.set(id, where);
    }

    if (!Object.prototype.hasOwnProperty.call(raw, 'command')) {
      errors.push(err(CODES.COMMAND_MISSING, `${where}.command`, `${where} 缺少 command`));
    } else if (typeof raw.command !== 'string' || raw.command.trim() === '') {
      errors.push(err(CODES.COMMAND_TYPE, `${where}.command`, `command 必须是非空字符串，实际为 ${JSON.stringify(raw.command)}`));
    }

    if (Object.prototype.hasOwnProperty.call(raw, 'args')) {
      if (!Array.isArray(raw.args) || raw.args.some((a) => typeof a !== 'string')) {
        errors.push(err(CODES.ARGS_NOT_ARRAY, `${where}.args`, 'args 必须是字符串数组'));
      }
    }

    if (Object.prototype.hasOwnProperty.call(raw, 'timeoutMs')) {
      const t = raw.timeoutMs;
      if (!Number.isInteger(t) || t <= 0) {
        errors.push(err(CODES.TIMEOUT_INVALID, `${where}.timeoutMs`, `timeoutMs 必须是正整数，实际为 ${JSON.stringify(t)}`));
      }
    }

    if (Object.prototype.hasOwnProperty.call(raw, 'required') && typeof raw.required !== 'boolean') {
      errors.push(err(CODES.REQUIRED_INVALID, `${where}.required`, `required 必须是布尔值，实际为 ${JSON.stringify(raw.required)}`));
    }

    if (Object.prototype.hasOwnProperty.call(raw, 'artifactGlobs')) {
      if (!Array.isArray(raw.artifactGlobs)) {
        errors.push(err(CODES.GLOBS_INVALID, `${where}.artifactGlobs`, 'artifactGlobs 必须是字符串数组'));
      } else {
        raw.artifactGlobs.forEach((g, i) => {
          if (typeof g !== 'string' || g.trim() === '') {
            errors.push(err(CODES.GLOBS_INVALID, `${where}.artifactGlobs[${i}]`, 'artifactGlobs 项必须是非空字符串'));
            return;
          }
          const bad = checkFileBoundary(g);
          if (bad) {
            errors.push(err(CODES.GLOBS_INVALID, `${where}.artifactGlobs[${i}]`, `artifactGlobs 必须是仓库相对路径，实际为 ${JSON.stringify(g)}`));
          }
        });
      }
    }

    if (Object.prototype.hasOwnProperty.call(raw, 'cwd')) {
      if (typeof raw.cwd !== 'string' || checkFileBoundary(raw.cwd)) {
        errors.push(err(CODES.CWD_INVALID, `${where}.cwd`, `cwd 必须是仓库相对路径，实际为 ${JSON.stringify(raw.cwd)}`));
      }
    }

    const normalized = {
      id: id || `#${index}`,
      command: typeof raw.command === 'string' ? raw.command : '',
      args: Array.isArray(raw.args) ? raw.args.slice() : [],
      timeoutMs: Number.isInteger(raw.timeoutMs) && raw.timeoutMs > 0 ? raw.timeoutMs : DEFAULT_TIMEOUT_MS,
      required: typeof raw.required === 'boolean' ? raw.required : true,
      skip: raw.skip === true,
      skipReason: typeof raw.skipReason === 'string' ? raw.skipReason : '',
      artifactGlobs: Array.isArray(raw.artifactGlobs) ? raw.artifactGlobs.slice() : [],
      notes: typeof raw.notes === 'string' ? raw.notes : '',
    };
    // cwd 缺省时不写入该键：归一化结果必须能再次通过本函数校验（幂等）。
    if (typeof raw.cwd === 'string') normalized.cwd = raw.cwd;
    gates.push(normalized);
  });

  return { ok: errors.length === 0, planId: typeof config.planId === 'string' ? config.planId : null, gates, errors };
}

// 时间归一化：now 可以是函数、Date、毫秒数或 ISO 字符串。
export function readNow(now) {
  let v = now;
  if (typeof v === 'function') v = v();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString();
  if (typeof v === 'string' && v.trim() !== '') return v;
  return new Date().toISOString();
}

function elapsedMs(startIso, endIso, fallback) {
  const a = Date.parse(startIso);
  const b = Date.parse(endIso);
  if (Number.isFinite(a) && Number.isFinite(b) && b >= a) return b - a;
  return Number.isFinite(fallback) ? fallback : 0;
}

// 由 runner 返回决定状态。判据顺序：超时 > 异常 > 退出码。
export function statusOfRun(run) {
  const r = run || {};
  if (r.timedOut === true) return 'timeout';
  if (r.error) return 'error';
  if (r.exitCode === 0) return 'pass';
  if (typeof r.exitCode === 'number') return 'fail';
  return 'error';
}

// 执行单个闸门。runner 依赖注入：(descriptor) => { exitCode, stdout, stderr, signal, timedOut, error }。
async function runOneGate(gate, { runner, now, meta, maxOutputChars }) {
  const startedAt = readNow(now);

  if (gate.skip) {
    const finishedAt = readNow(now);
    return {
      gate: gate.id,
      status: 'skipped',
      required: gate.required,
      blocking: false,
      command: gate.command,
      args: gate.args,
      cwd: gate.cwd || null,
      commit: meta.commit || '',
      runId: meta.runId || '',
      startedAt,
      finishedAt,
      durationMs: elapsedMs(startedAt, finishedAt, 0),
      timeoutMs: gate.timeoutMs,
      exitCode: null,
      signal: null,
      timedOut: false,
      stdout: '',
      stderr: '',
      outputBytes: 0,
      outputTruncated: false,
      failures: [],
      skipped: [err(CODES.SKIPPED, 'skip', gate.skipReason || '配置 skip=true')],
      artifactGlobs: gate.artifactGlobs,
    };
  }

  let run;
  try {
    run = await runner({
      id: gate.id,
      command: gate.command,
      args: gate.args,
      cwd: gate.cwd,
      timeoutMs: gate.timeoutMs,
    });
  } catch (e) {
    run = { error: e && e.message ? e.message : String(e), exitCode: null };
  }

  const finishedAt = readNow(now);
  const status = statusOfRun(run);
  const out = truncateOutput(run && run.stdout, maxOutputChars);
  const errOut = truncateOutput(run && run.stderr, maxOutputChars);

  const failures = [];
  if (status === 'timeout') {
    failures.push(err(CODES.TIMED_OUT, 'timeoutMs', `闸门超过 ${gate.timeoutMs}ms 未结束`));
  } else if (status === 'error') {
    failures.push(err(CODES.RUNNER_ERROR, 'command', `执行失败：${(run && run.error) || '未拿到退出码'}`));
  } else if (status === 'fail') {
    failures.push(err(CODES.EXIT_NONZERO, 'exitCode', `退出码 ${run.exitCode}`));
  }

  return {
    gate: gate.id,
    status,
    required: gate.required,
    // blocking 只在 required=true 且未通过时为真，汇总时据此判定整体成败。
    blocking: gate.required === true && status !== 'pass',
    command: gate.command,
    args: gate.args,
    cwd: gate.cwd || null,
    commit: meta.commit || '',
    runId: meta.runId || '',
    startedAt,
    finishedAt,
    durationMs: elapsedMs(startedAt, finishedAt, typeof (run && run.durationMs) === 'number' ? run.durationMs : 0),
    timeoutMs: gate.timeoutMs,
    exitCode: typeof (run && run.exitCode) === 'number' ? run.exitCode : null,
    signal: (run && run.signal) || null,
    timedOut: Boolean(run && run.timedOut),
    stdout: out.text,
    stderr: errOut.text,
    outputBytes: out.bytes + errOut.bytes,
    outputTruncated: out.truncated || errOut.truncated,
    failures,
    skipped: [],
    artifactGlobs: gate.artifactGlobs,
  };
}

// 按配置顺序串行执行整个计划。串行是刻意的：闸门之间共享端口、dist 与浏览器。
export async function runGatePlan({ plan, runner, now = () => new Date(), meta = {}, maxOutputChars = DEFAULT_MAX_OUTPUT_CHARS } = {}) {
  if (typeof runner !== 'function') {
    return {
      ok: false,
      planId: plan && plan.planId ? plan.planId : null,
      startedAt: readNow(now),
      finishedAt: readNow(now),
      results: [],
      summary: null,
      errors: [err(CODES.RUNNER_MISSING, 'runner', '必须注入 runner 函数')],
    };
  }

  const validated = validateGateConfig(plan);
  if (!validated.ok) {
    return {
      ok: false,
      planId: validated.planId,
      startedAt: readNow(now),
      finishedAt: readNow(now),
      results: [],
      summary: null,
      errors: validated.errors,
    };
  }

  const startedAt = readNow(now);
  const results = [];
  for (const gate of validated.gates) {
    results.push(await runOneGate(gate, { runner, now, meta, maxOutputChars }));
  }
  const finishedAt = readNow(now);

  const summary = summarizeGateResults(results, { planId: validated.planId, runId: meta.runId || '', startedAt, finishedAt });
  return { ok: summary.ok, planId: validated.planId, startedAt, finishedAt, results, summary, errors: [] };
}

// 汇总：整体成败只由 required=true 的闸门决定；required=false 的失败如实记录但不阻塞。
export function summarizeGateResults(results, { planId = '', runId = '', startedAt = '', finishedAt = '' } = {}) {
  const list = Array.isArray(results) ? results : [];
  const counts = { pass: 0, fail: 0, timeout: 0, error: 0, skipped: 0 };
  let requiredTotal = 0;
  const failedGates = [];
  const skippedGates = [];
  const blockingFailed = [];

  for (const r of list) {
    const status = GATE_STATUSES.includes(r.status) ? r.status : 'error';
    counts[status] = (counts[status] || 0) + 1;
    if (r.required === true) requiredTotal += 1;
    if (status !== 'pass' && status !== 'skipped') failedGates.push(r.gate);
    if (status === 'skipped') skippedGates.push(r.gate);
    if (r.blocking === true) blockingFailed.push(r.gate);
  }

  return {
    planId,
    runId,
    ok: blockingFailed.length === 0,
    status: blockingFailed.length === 0 ? 'pass' : 'fail',
    total: list.length,
    pass: counts.pass,
    fail: counts.fail,
    timeout: counts.timeout,
    error: counts.error,
    skipped: counts.skipped,
    requiredTotal,
    blockingFailed,
    failedGates,
    skippedGates,
    durationMs: list.reduce((s, r) => s + (Number(r.durationMs) || 0), 0),
    startedAt,
    finishedAt,
  };
}

// 渲染 summary.md。低分辨力或未执行的闸门必须显式标出，不能留空。
export function renderSummaryMarkdown(summary, results = []) {
  const s = summary || {};
  const lines = [
    `# Gate Summary ${s.runId || ''}`.trim(),
    '',
    `| 项目 | 值 |`,
    `|---|---|`,
    `| planId | ${s.planId || ''} |`,
    `| runId | ${s.runId || ''} |`,
    `| 结果 | ${s.ok ? 'pass' : 'fail'} |`,
    `| 闸门数 | ${s.total || 0} |`,
    `| required 数 | ${s.requiredTotal || 0} |`,
    `| pass / fail / timeout / error / skipped | ${s.pass || 0} / ${s.fail || 0} / ${s.timeout || 0} / ${s.error || 0} / ${s.skipped || 0} |`,
    `| 阻塞失败 | ${(s.blockingFailed || []).join(', ') || '无'} |`,
    `| 开始 / 结束 | ${s.startedAt || ''} / ${s.finishedAt || ''} |`,
    '',
    '## 逐闸门结果',
    '',
    '| gate | status | required | 退出码 | 耗时 ms | 说明 |',
    '|---|---|---|---|---|---|',
  ];
  for (const r of Array.isArray(results) ? results : []) {
    const note = (r.failures || []).concat(r.skipped || []).map((f) => f.message).join('；');
    lines.push(`| ${r.gate} | ${r.status} | ${r.required ? 'yes' : 'no'} | ${r.exitCode === null || r.exitCode === undefined ? '-' : r.exitCode} | ${r.durationMs || 0} | ${note} |`);
  }
  lines.push('');
  if (s.ok === false) {
    lines.push('> 存在阻塞失败：不得用人工审批覆盖硬 gate（见 01 文档 7.4）。');
    lines.push('');
  }
  return lines.join('\n');
}
