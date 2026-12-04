// DT-009 证据包纯逻辑:字段装配、摘要计算、结果判定、Markdown 渲染、清单校验。
// 除注入的取值函数外无 IO;CLI 见 scripts/dt-evidence-bundle.mjs。
// 依据:01-工程基线与并行治理.md 9.2/9.3(必填字段与证据规则)。
import crypto from 'node:crypto';

export const EVIDENCE_SCHEMA_VERSION = '1.0';

// 9.2 必填字段。缺一即视为证据不完整,不得据此宣称通过。
export const REQUIRED_FIELDS = [
  'releaseId',
  'commit',
  'branch',
  'dirty',
  'artifactDigest',
  'flagsDigest',
  'baselineDigest',
  'toolchain',
  'gates',
  'exceptions',
  'result',
];

export const RESULTS = ['pass', 'fail', 'inconclusive'];

// gate 状态到整体结果的映射:fail 优先,inconclusive 次之。
export const BLOCKING_STATUSES = ['fail', 'error', 'timeout'];

export const CODES = {
  NOT_OBJECT: 'EVIDENCE_NOT_OBJECT',
  RELEASE_ID_MISSING: 'EVIDENCE_RELEASE_ID_MISSING',
  COMMIT_MISSING: 'EVIDENCE_COMMIT_MISSING',
  BRANCH_MISSING: 'EVIDENCE_BRANCH_MISSING',
  DIRTY_INVALID: 'EVIDENCE_DIRTY_INVALID',
  GATES_INVALID: 'EVIDENCE_GATES_INVALID',
  EXCEPTIONS_INVALID: 'EVIDENCE_EXCEPTIONS_INVALID',
  RESULT_INVALID: 'EVIDENCE_RESULT_INVALID',
  DIGEST_INVALID: 'EVIDENCE_DIGEST_INVALID',
  FIELD_MISSING: 'EVIDENCE_FIELD_MISSING',
};

export function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// 键名排序的稳定序列化:同一对象不同键入顺序必须得到同一摘要。
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

export function digestJson(value) {
  return crypto.createHash('sha256').update(stableStringify(value), 'utf8').digest('hex');
}

// sha256 十六进制校验,用于排查把占位串当哈希写入的假证据。
export function isSha256(v) {
  return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
}

// 整体结果:任一阻塞状态失败即 fail;全部通过即 pass;其余(无闸门/结果低分辨力)记 inconclusive。
export function deriveResult(gates) {
  const list = Array.isArray(gates) ? gates : [];
  if (list.some((g) => BLOCKING_STATUSES.includes(g && g.status))) return 'fail';
  if (list.length === 0) return 'inconclusive';
  if (list.some((g) => !g || g.status !== 'pass')) return 'inconclusive';
  return 'pass';
}

// 装配证据清单。输入全部由调用方采集,本函数不做 IO,便于测试固定时钟与夹具。
export function buildEvidenceManifest(input = {}) {
  const errors = [];
  const source = isPlainObject(input.source) ? input.source : {};
  const artifact = isPlainObject(input.artifact) ? input.artifact : {};
  const params = isPlainObject(input.params) ? input.params : { version: '', digest: '', files: [] };
  const flags = isPlainObject(input.flags) ? input.flags : {};
  const gates = Array.isArray(input.gates) ? input.gates : [];
  const exceptions = Array.isArray(input.exceptions) ? input.exceptions : [];
  const toolchain = isPlainObject(input.toolchain) ? input.toolchain : {};

  const releaseId = typeof input.releaseId === 'string' ? input.releaseId.trim() : '';
  if (!releaseId) errors.push({ code: CODES.RELEASE_ID_MISSING, field: 'releaseId', message: 'releaseId 必填' });
  const commit = typeof source.commit === 'string' ? source.commit.trim() : '';
  if (!commit) errors.push({ code: CODES.COMMIT_MISSING, field: 'commit', message: 'commit 必填' });
  const branch = typeof source.branch === 'string' ? source.branch.trim() : '';
  if (!branch) errors.push({ code: CODES.BRANCH_MISSING, field: 'branch', message: 'branch 必填(游离头请写 HEAD)' });
  const dirty = source.dirty;
  if (typeof dirty !== 'boolean') errors.push({ code: CODES.DIRTY_INVALID, field: 'dirty', message: 'dirty 必须是布尔值' });

  const now = typeof input.now === 'function' ? input.now() : new Date().toISOString();
  const manifest = {
    schemaVersion: EVIDENCE_SCHEMA_VERSION,
    releaseId,
    generatedAt: now,
    commit,
    branch,
    dirty: dirty === true,
    // 制品绑定:digest 来自 dist-manifest.json,缺失时如实留空而不是编造。
    artifactDigest: typeof artifact.digest === 'string' ? artifact.digest : '',
    artifact: {
      path: typeof artifact.path === 'string' ? artifact.path : '',
      fileCount: Number.isInteger(artifact.fileCount) ? artifact.fileCount : 0,
      totalBytes: Number.isInteger(artifact.totalBytes) ? artifact.totalBytes : 0,
    },
    flags: flags,
    flagsDigest: digestJson(flags),
    params: {
      version: typeof params.version === 'string' ? params.version : '',
      digest: typeof params.digest === 'string' ? params.digest : digestJson(params.files || []),
      files: Array.isArray(params.files) ? params.files : [],
    },
    baselineDigest: typeof input.baselineDigest === 'string' ? input.baselineDigest : digestJson({}),
    toolchain,
    gates: gates.map((g) => ({
      id: typeof g.id === 'string' ? g.id : '',
      status: typeof g.status === 'string' ? g.status : 'inconclusive',
      required: g.required === true,
      digest: typeof g.digest === 'string' ? g.digest : '',
    })),
    exceptions: exceptions.map((e) => (isPlainObject(e) ? { ...e } : { reason: String(e) })),
    result: RESULTS.includes(input.result) ? input.result : deriveResult(gates),
  };
  manifest.paramsDigest = manifest.params.digest;
  return { ok: errors.length === 0, manifest, errors };
}

// 校验清单完整性:必填字段齐全、类型合法、result 在枚举内。
export function validateEvidenceManifest(manifest) {
  const errors = [];
  if (!isPlainObject(manifest)) {
    return { ok: false, errors: [{ code: CODES.NOT_OBJECT, field: '', message: '证据清单必须是 JSON 对象' }] };
  }
  for (const field of REQUIRED_FIELDS) {
    if (!(field in manifest)) errors.push({ code: CODES.FIELD_MISSING, field, message: `缺少必填字段 ${field}` });
  }
  if (typeof manifest.releaseId === 'string' && !manifest.releaseId) {
    errors.push({ code: CODES.RELEASE_ID_MISSING, field: 'releaseId', message: 'releaseId 不能为空' });
  }
  if (typeof manifest.commit === 'string' && manifest.commit && !/^[0-9a-f]{7,40}$/.test(manifest.commit)) {
    errors.push({ code: CODES.COMMIT_MISSING, field: 'commit', message: `commit 格式可疑:${manifest.commit}` });
  }
  if (typeof manifest.dirty !== 'boolean') {
    errors.push({ code: CODES.DIRTY_INVALID, field: 'dirty', message: 'dirty 必须是布尔值' });
  }
  if (!Array.isArray(manifest.gates)) {
    errors.push({ code: CODES.GATES_INVALID, field: 'gates', message: 'gates 必须是数组' });
  }
  if (!Array.isArray(manifest.exceptions)) {
    errors.push({ code: CODES.EXCEPTIONS_INVALID, field: 'exceptions', message: 'exceptions 必须是数组' });
  }
  if (!RESULTS.includes(manifest.result)) {
    errors.push({ code: CODES.RESULT_INVALID, field: 'result', message: `result 必须是 ${RESULTS.join('/')}` });
  }
  for (const field of ['artifactDigest', 'flagsDigest', 'baselineDigest']) {
    if (manifest[field] !== '' && !isSha256(manifest[field])) {
      errors.push({ code: CODES.DIGEST_INVALID, field, message: `${field} 必须是 sha256 十六进制串或空串` });
    }
  }
  return { ok: errors.length === 0, errors };
}

// 渲染人读摘要。失败项与例外必须显式列出,不做美化。
export function renderEvidenceSummary(manifest) {
  const m = isPlainObject(manifest) ? manifest : {};
  const gates = Array.isArray(m.gates) ? m.gates : [];
  const exceptions = Array.isArray(m.exceptions) ? m.exceptions : [];
  const params = isPlainObject(m.params) ? m.params : {};
  const artifact = isPlainObject(m.artifact) ? m.artifact : {};
  const lines = [];
  lines.push(`# 发布证据 ${m.releaseId || '(未命名)'}`);
  lines.push('');
  lines.push(`- 结果：**${m.result || 'inconclusive'}**`);
  lines.push(`- commit：\`${m.commit || ''}\``);
  lines.push(`- 分支：\`${m.branch || ''}\``);
  lines.push(`- 工作树脏：${m.dirty === true ? '是' : '否'}`);
  lines.push(`- 制品：\`${artifact.path || ''}\`（${artifact.fileCount || 0} 文件 / ${artifact.totalBytes || 0} 字节）`);
  lines.push(`- 制品 digest：\`${m.artifactDigest || '(未绑定)'}\``);
  lines.push(`- flag digest：\`${m.flagsDigest || ''}\``);
  lines.push(`- 基线 digest：\`${m.baselineDigest || ''}\``);
  lines.push(`- 参数版本：\`${params.version || '(未标注)'}\` / digest \`${params.digest || ''}\``);
  lines.push(`- 生成时间：${m.generatedAt || ''}`);
  lines.push('');
  lines.push('## 闸门');
  lines.push('');
  if (gates.length === 0) {
    lines.push('(无闸门记录:结果按 inconclusive 处理)');
  } else {
    lines.push('| 闸门 | 状态 | 必需 | digest |');
    lines.push('|---|---|---|---|');
    for (const g of gates) {
      lines.push(`| ${g.id || ''} | ${g.status || ''} | ${g.required ? '是' : '否'} | ${g.digest || ''} |`);
    }
    const bad = gates.filter((g) => BLOCKING_STATUSES.includes(g.status) || g.status === 'skipped');
    if (bad.length) {
      lines.push('');
      lines.push(`未通过或跳过：${bad.map((g) => `${g.id}=${g.status}`).join(', ')}`);
    }
  }
  lines.push('');
  lines.push('## 例外');
  lines.push('');
  if (exceptions.length === 0) lines.push('(无)');
  else {
    lines.push('| 原因 | 影响 | 补偿 | 到期 |');
    lines.push('|---|---|---|---|');
    for (const e of exceptions) {
      lines.push(`| ${e.reason || ''} | ${e.impact || ''} | ${e.compensation || ''} | ${e.expiresAt || ''} |`);
    }
  }
  lines.push('');
  return `${lines.join('\n')}`;
}
