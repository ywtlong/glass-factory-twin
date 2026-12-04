#!/usr/bin/env node
// DT-009 证据包 CLI:采集 commit/分支/脏标记、制品 manifest digest、gate 汇总、flag 与参数版本,
// 写出 evidence/<releaseId>/{manifest.json, summary.md}。
// 用法:
//   node scripts/dt-evidence-bundle.mjs --release-id REL-20261204-1
//   node scripts/dt-evidence-bundle.mjs --release-id REL-1 --gates docs/digital-twin-leapfrog/evidence/REL-1/gates
//   node scripts/dt-evidence-bundle.mjs --release-id REL-1 --params src/config/simulation-config.js --params-version v3
// 退出码:0 证据已写出(即使 result=fail,失败证据同样必须保存);1 采集或校验失败;2 参数错误。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildEvidenceManifest,
  digestJson,
  renderEvidenceSummary,
  validateEvidenceManifest,
} from './_lib/dt-evidence-bundle.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceRoot = path.join(projectRoot, 'docs/digital-twin-leapfrog/evidence');

const argv = process.argv.slice(2);
const flags = {
  releaseId: '',
  out: '',
  distManifest: path.join(projectRoot, 'dist-manifest.json'),
  baseline: '',
  gates: '',
  params: [],
  paramsVersion: '',
  flagsFile: '',
  exceptions: '',
  json: false,
  allowMissingArtifact: false,
};
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === '--json') flags.json = true;
  else if (a === '--allow-missing-artifact') flags.allowMissingArtifact = true;
  else if (a === '--release-id') flags.releaseId = argv[++i] || '';
  else if (a.startsWith('--release-id=')) flags.releaseId = a.slice('--release-id='.length);
  else if (a === '--out') flags.out = argv[++i] || '';
  else if (a.startsWith('--out=')) flags.out = a.slice('--out='.length);
  else if (a === '--dist-manifest') flags.distManifest = argv[++i] || '';
  else if (a.startsWith('--dist-manifest=')) flags.distManifest = a.slice('--dist-manifest='.length);
  else if (a === '--baseline') flags.baseline = argv[++i] || '';
  else if (a.startsWith('--baseline=')) flags.baseline = a.slice('--baseline='.length);
  else if (a === '--gates') flags.gates = argv[++i] || '';
  else if (a.startsWith('--gates=')) flags.gates = a.slice('--gates='.length);
  else if (a === '--params') flags.params.push(argv[++i] || '');
  else if (a.startsWith('--params=')) flags.params.push(...a.slice('--params='.length).split(',').filter(Boolean));
  else if (a === '--params-version') flags.paramsVersion = argv[++i] || '';
  else if (a.startsWith('--params-version=')) flags.paramsVersion = a.slice('--params-version='.length);
  else if (a === '--flags') flags.flagsFile = argv[++i] || '';
  else if (a.startsWith('--flags=')) flags.flagsFile = a.slice('--flags='.length);
  else if (a === '--exceptions') flags.exceptions = argv[++i] || '';
  else if (a.startsWith('--exceptions=')) flags.exceptions = a.slice('--exceptions='.length);
  else {
    console.error(`错误:未知参数 ${a}`);
    process.exit(2);
  }
}

function die(message, code = 1) {
  if (flags.json) process.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
  else console.error(`[evidence] ✗ ${message}`);
  process.exit(code);
}

if (!flags.releaseId) die('缺少 --release-id', 2);

function git(args) {
  try {
    return String(execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' })).trim();
  } catch {
    return '';
  }
}

// 制品绑定:没有 dist 清单就没有制品哈希,默认拒绝生成"空绑定"的证据。
let artifact = { path: '', digest: '', fileCount: 0, totalBytes: 0 };
const distManifestPath = path.resolve(flags.distManifest);
if (fs.existsSync(distManifestPath)) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(distManifestPath, 'utf8'));
  } catch (e) {
    die(`dist manifest 解析失败:${e.message}`, 1);
  }
  artifact = {
    path: path.relative(projectRoot, distManifestPath).split(path.sep).join('/'),
    digest: typeof parsed.digest === 'string' ? parsed.digest : '',
    fileCount: Number.isInteger(parsed.fileCount) ? parsed.fileCount : (parsed.files || []).length,
    totalBytes: Number.isInteger(parsed.totalBytes) ? parsed.totalBytes : 0,
  };
} else if (!flags.allowMissingArtifact) {
  die(`未找到制品清单 ${distManifestPath},先跑 node scripts/dt-artifact-manifest.mjs(或加 --allow-missing-artifact)`, 1);
}

// 参数版本:对给定文件列表求 sha256,再对列表求整体 digest。
const paramsFiles = flags.params.filter(Boolean).map((p) => path.resolve(p));
const paramsEntries = paramsFiles.map((abs) => {
  if (!fs.existsSync(abs)) die(`参数文件不存在:${abs}`, 1);
  const buf = fs.readFileSync(abs);
  return {
    path: path.relative(projectRoot, abs).split(path.sep).join('/'),
    bytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
});
const paramsDigest = digestJson(paramsEntries);
const paramsVersion = flags.paramsVersion || (paramsEntries.length ? `sha256:${paramsDigest.slice(0, 12)}` : '');

// flags:调用方给 JSON 文件则读取,否则空对象(仍要记 digest,证明"没有开 flag")。
let flagValues = {};
if (flags.flagsFile) {
  const p = path.resolve(flags.flagsFile);
  if (!fs.existsSync(p)) die(`flag 文件不存在:${p}`, 1);
  try {
    flagValues = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    die(`flag 文件解析失败:${e.message}`, 1);
  }
}

// gate 汇总:目录内每个 *.json 视为一个 gate 结果(字段兼容 7.3 schema)。
let gates = [];
if (flags.gates) {
  const dir = path.resolve(flags.gates);
  if (!fs.existsSync(dir)) die(`gate 目录不存在:${dir}`, 1);
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort();
  gates = files.map((f) => {
    const raw = fs.readFileSync(path.join(dir, f));
    let parsed = {};
    try {
      parsed = JSON.parse(raw.toString('utf8'));
    } catch {
      parsed = {};
    }
    return {
      id: typeof parsed.gate === 'string' && parsed.gate ? parsed.gate : f.replace(/\.json$/i, ''),
      status: typeof parsed.status === 'string' ? parsed.status : 'inconclusive',
      required: parsed.required === true,
      digest: crypto.createHash('sha256').update(raw).digest('hex'),
    };
  });
}

let exceptions = [];
if (flags.exceptions) {
  const p = path.resolve(flags.exceptions);
  if (!fs.existsSync(p)) die(`例外文件不存在:${p}`, 1);
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    exceptions = Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    die(`例外文件解析失败:${e.message}`, 1);
  }
}

// 基线 digest:给了基线 manifest 就用它的 digest,否则用基线 commit 生成确定值。
const baselineCommit = flags.baseline || git(['rev-parse', 'HEAD~1']) || '';
const baselineDigest = baselineCommit ? digestJson({ baseline: baselineCommit }) : digestJson({});

const built = buildEvidenceManifest({
  releaseId: flags.releaseId,
  source: {
    commit: git(['rev-parse', 'HEAD']),
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'HEAD',
    dirty: git(['status', '--porcelain=v1']) !== '',
  },
  artifact,
  flags: flagValues,
  params: { version: paramsVersion, digest: paramsDigest, files: paramsEntries },
  baselineDigest,
  toolchain: { node: process.version, platform: process.platform, arch: process.arch },
  gates,
  exceptions,
});

if (!built.ok) {
  if (flags.json) process.stdout.write(`${JSON.stringify({ ok: false, errors: built.errors }, null, 2)}\n`);
  else for (const e of built.errors) console.error(`[evidence] ✗ ${e.field}:${e.message}`);
  process.exit(1);
}

const check = validateEvidenceManifest(built.manifest);
if (!check.ok) {
  if (flags.json) process.stdout.write(`${JSON.stringify({ ok: false, errors: check.errors }, null, 2)}\n`);
  else for (const e of check.errors) console.error(`[evidence] ✗ ${e.field}:${e.message}`);
  process.exit(1);
}

const outDir = flags.out ? path.resolve(flags.out) : path.join(evidenceRoot, flags.releaseId.replace(/[^A-Za-z0-9._-]/g, '-'));
fs.mkdirSync(outDir, { recursive: true });
const manifestPath = path.join(outDir, 'manifest.json');
const summaryPath = path.join(outDir, 'summary.md');
fs.writeFileSync(manifestPath, `${JSON.stringify(built.manifest, null, 2)}\n`, 'utf8');
fs.writeFileSync(summaryPath, renderEvidenceSummary(built.manifest), 'utf8');

if (flags.json) {
  process.stdout.write(`${JSON.stringify({ ok: true, manifestPath, summaryPath, manifest: built.manifest }, null, 2)}\n`);
} else {
  console.log(`[evidence] ✓ 证据包已生成 → ${path.relative(projectRoot, outDir).split(path.sep).join('/')}`);
  console.log(`[evidence]   result=${built.manifest.result} commit=${built.manifest.commit.slice(0, 12)} dirty=${built.manifest.dirty}`);
  console.log(`[evidence]   制品 digest=${built.manifest.artifactDigest || '(未绑定)'}`);
  console.log(`[evidence]   参数版本=${built.manifest.params.version || '(未标注)'} gate 数=${built.manifest.gates.length}`);
}
process.exit(0);
