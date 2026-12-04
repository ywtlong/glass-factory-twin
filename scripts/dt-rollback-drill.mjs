#!/usr/bin/env node
// DT-010 回退演练:校验上一版与当前版 release 目录完整性,并在临时目录里模拟 active.json 切换与回切。
// 只在临时目录写指针文件,绝不触碰真实线上目录、不调用任何发布接口。
// 用法:
//   node scripts/dt-rollback-drill.mjs --current REL-2 --previous REL-1
//   node scripts/dt-rollback-drill.mjs --releases ../releases --current REL-2 --previous REL-1 --out drill.json
//   node scripts/dt-rollback-drill.mjs --current-dir /tmp/r2 --previous-dir /tmp/r1 --json
// 退出码:0 演练通过(切换与回切都指向完整制品);1 制品缺失/哈希不符/切换后目标不完整;2 参数错误。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyManifestFiles } from './_lib/dt-artifact-manifest.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const flags = {
  releases: path.resolve(projectRoot, '..', 'glass-twin-site-releases'),
  current: '',
  previous: '',
  currentDir: '',
  previousDir: '',
  work: '',
  out: '',
  json: false,
  keep: false,
};
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === '--json') flags.json = true;
  else if (a === '--keep') flags.keep = true;
  else if (a === '--releases') flags.releases = path.resolve(argv[++i] || flags.releases);
  else if (a.startsWith('--releases=')) flags.releases = path.resolve(a.slice('--releases='.length));
  else if (a === '--current') flags.current = argv[++i] || '';
  else if (a.startsWith('--current=')) flags.current = a.slice('--current='.length);
  else if (a === '--previous') flags.previous = argv[++i] || '';
  else if (a.startsWith('--previous=')) flags.previous = a.slice('--previous='.length);
  else if (a === '--current-dir') flags.currentDir = path.resolve(argv[++i] || '');
  else if (a.startsWith('--current-dir=')) flags.currentDir = path.resolve(a.slice('--current-dir='.length));
  else if (a === '--previous-dir') flags.previousDir = path.resolve(argv[++i] || '');
  else if (a.startsWith('--previous-dir=')) flags.previousDir = path.resolve(a.slice('--previous-dir='.length));
  else if (a === '--work') flags.work = path.resolve(argv[++i] || '');
  else if (a.startsWith('--work=')) flags.work = path.resolve(a.slice('--work='.length));
  else if (a === '--out') flags.out = path.resolve(argv[++i] || '');
  else if (a.startsWith('--out=')) flags.out = path.resolve(a.slice('--out='.length));
  else {
    console.error(`错误:未知参数 ${a}`);
    process.exit(2);
  }
}

function die(message, code = 2) {
  if (flags.json) process.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
  else console.error(`[rollback] ✗ ${message}`);
  process.exit(code);
}

// 指向 URL 的"目录"不是本地 release,直接拒绝,防止误操作线上。
function assertLocal(raw, label) {
  if (!raw) die(`缺少 ${label}`);
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) die(`${label} 不能是远端地址:${raw}`);
  return raw;
}

const currentRaw = assertLocal(flags.currentDir || flags.current, '--current/--current-dir');
const previousRaw = assertLocal(flags.previousDir || flags.previous, '--previous/--previous-dir');
// 给目录就用目录,给 id 就在 --releases 下解析;绝对路径不能被错误拼接。
const currentDir = flags.currentDir
  ? currentRaw
  : path.resolve(flags.releases, currentRaw);
const previousDir = flags.previousDir
  ? previousRaw
  : path.resolve(flags.releases, previousRaw);

// 单个 release 目录校验:索引、清单、每个文件的字节与哈希。
function inspectRelease(dir) {
  const report = {
    dir,
    releaseId: path.basename(dir),
    indexExists: fs.existsSync(path.join(dir, 'index.html')),
    manifestExists: fs.existsSync(path.join(dir, 'manifest.json')),
    manifestDigest: '',
    fileCount: 0,
    missing: [],
    mismatched: [],
    ok: false,
  };
  if (!report.manifestExists) {
    report.missing.push({ path: 'manifest.json', code: 'ARTIFACT_FILE_MISSING', expected: '', actual: '' });
    return report;
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  } catch (e) {
    report.missing.push({ path: 'manifest.json', code: 'ARTIFACT_MANIFEST_INVALID', expected: '', actual: e.message });
    return report;
  }
  report.manifestDigest = typeof manifest.digest === 'string' ? manifest.digest : '';
  report.fileCount = Array.isArray(manifest.files) ? manifest.files.length : 0;
  const verified = verifyManifestFiles(manifest, dir);
  report.missing.push(...verified.missing);
  report.mismatched.push(...verified.mismatched);
  report.ok = report.indexExists && verified.ok && report.fileCount > 0;
  return report;
}

// 读取指针文件,解析出目标 release。切换后必须重新解析,证明"指针能落到完整制品"。
function readActive(file) {
  if (!fs.existsSync(file)) return { exists: false, releaseId: '', dir: '' };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { exists: true, releaseId: parsed.releaseId || '', dir: parsed.dir || parsed.path || '' };
  } catch {
    return { exists: true, releaseId: '', dir: '' };
  }
}

const workDir = flags.work || fs.mkdtempSync(path.join(os.tmpdir(), 'dt-rollback-'));
fs.mkdirSync(workDir, { recursive: true });
const activePath = path.join(workDir, 'active.json');

const current = inspectRelease(currentDir);
const previous = inspectRelease(previousDir);

const switches = [];
// 模拟切换:只改临时目录里的 active.json,并回读校验指向。
function writeActive(releaseId, dir, label) {
  const payload = { releaseId, dir, switchedAt: new Date().toISOString() };
  fs.writeFileSync(activePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  const back = readActive(activePath);
  const targetExists = back.dir ? fs.existsSync(path.join(back.dir, 'index.html')) : false;
  const step = {
    label,
    releaseId: back.releaseId,
    dir: back.dir,
    pointerExists: back.exists,
    targetIndexExists: targetExists,
    ok: back.exists && back.releaseId === releaseId && targetExists,
  };
  switches.push(step);
  return step;
}

let ok = current.ok && previous.ok;
let reason = '';
let recheck = null;
if (!current.ok) reason = '当前版制品不完整';
else if (!previous.ok) reason = '上一版制品不完整,回退不可用';

if (ok) {
  // 1) 初始状态指向当前版;2) 切到上一版;3) 回切到当前版。
  const s1 = writeActive(current.releaseId, currentDir, 'active=current');
  const s2 = writeActive(previous.releaseId, previousDir, 'switch-to-previous');
  const s3 = writeActive(current.releaseId, currentDir, 'rollback-to-current');
  // 回退后必须重新校验上一版文件仍在(而不是只看指针)。
  recheck = inspectRelease(previousDir);
  ok = s1.ok && s2.ok && s3.ok && recheck.ok;
  if (!ok) reason = '切换/回切过程中目标制品不完整';
}

const evidence = {
  schemaVersion: '1.0',
  kind: 'rollback-drill',
  generatedAt: new Date().toISOString(),
  workDir,
  activePath,
  ok,
  reason,
  releases: {
    current: { releaseId: current.releaseId, dir: currentDir, digest: current.manifestDigest, fileCount: current.fileCount, ok: current.ok },
    previous: { releaseId: previous.releaseId, dir: previousDir, digest: previous.manifestDigest, fileCount: previous.fileCount, ok: previous.ok },
  },
  verification: {
    currentMissing: current.missing,
    currentMismatched: current.mismatched,
    previousMissing: previous.missing,
    previousMismatched: previous.mismatched,
    previousRecheckOk: recheck ? recheck.ok : false,
  },
  switches,
  notes: [
    '本演练只在临时目录写 active.json 指针,未操作真实线上目录。',
    '回退后必须重跑 G4/G9,本脚本不替代浏览器与线上哨兵。',
  ],
};

const outFile = flags.out || path.join(workDir, 'rollback-drill.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');

if (flags.json) {
  process.stdout.write(`${JSON.stringify({ ok, out: outFile, evidence }, null, 2)}\n`);
} else {
  console.log(`[rollback] ${ok ? '✓ 演练通过' : '✗ 演练失败'}:current=${current.releaseId} previous=${previous.releaseId}`);
  console.log('[rollback]   当前版:%s 文件/%s', current.fileCount, current.manifestDigest || '(无 digest)');
  console.log('[rollback]   上一版:%s 文件/%s', previous.fileCount, previous.manifestDigest || '(无 digest)');
  for (const s of switches) console.log('[rollback]   切换步骤 %s → %s(%s)', s.label, s.releaseId || '(空)', s.ok ? 'ok' : 'fail');
  if (!ok) {
    for (const m of current.missing) console.error('[rollback]   ✗ 当前版缺 %s(%s)', m.path, m.code);
    for (const m of previous.missing) console.error('[rollback]   ✗ 上一版缺 %s(%s)', m.path, m.code);
    for (const m of current.mismatched) console.error('[rollback]   ✗ 当前版哈希不符 %s', m.path);
    for (const m of previous.mismatched) console.error('[rollback]   ✗ 上一版哈希不符 %s', m.path);
    if (reason) console.error('[rollback]   原因:%s', reason);
  }
  console.log('[rollback]   证据:%s', outFile);
}

// 演练默认清理临时目录;--keep 保留以便人工复核。
// 证据默认写在临时目录里,此时不能连带删掉 —— 只有显式 --out 到别处才清理。
const outInsideWork = path.resolve(outFile).startsWith(path.resolve(workDir) + path.sep);
if (!flags.keep && !flags.work && !outInsideWork) {
  fs.rmSync(workDir, { recursive: true, force: true });
}
process.exit(ok ? 0 : 1);
