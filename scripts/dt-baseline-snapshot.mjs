#!/usr/bin/env node
// DT-001 基线快照 CLI：采集 git 状态、分类 A/B/C/D、逐文件哈希、输出证据包。
// 用法：
//   node scripts/dt-baseline-snapshot.mjs
//   node scripts/dt-baseline-snapshot.mjs --out docs/digital-twin-leapfrog/evidence/baseline-2026-12-04
//   node scripts/dt-baseline-snapshot.mjs --force
// 退出码：0 通过；1 执行错误；2 存在未分类/哈希失败。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CATEGORY_LABELS,
  assertManifestClosure,
  classifyPath,
  normalizePath,
  parsePorcelainZ,
  stableJson,
  statusKind,
  summarizeChanges,
} from './_lib/dt-baseline.mjs';

const __filename = fileURLToPath(import.meta.url);
const projectRoot = path.resolve(path.dirname(__filename), '..');

function parseArgs(argv) {
  const out = {
    out: 'docs/digital-twin-leapfrog/evidence/baseline-2026-12-04',
    force: false,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out' && argv[i + 1]) {
      out.out = argv[i + 1];
      i += 1;
    } else if (a === '--force') {
      out.force = true;
    } else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/dt-baseline-snapshot.mjs [--out <dir>] [--force]');
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${a}`);
    }
  }
  return out;
}

function git(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: projectRoot,
    maxBuffer: 256 * 1024 * 1024,
    encoding: opts.encoding === 'buffer' ? 'buffer' : 'utf8',
  });
}

async function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => h.update(chunk));
    stream.on('end', () => resolve(h.digest('hex')));
  });
}

function walkFiles(root, dir = '', out = [], limit = 5000) {
  if (out.length >= limit) return out;
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return out;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    if (out.length >= limit) break;
    const rel = dir ? `${dir}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      walkFiles(root, rel, out, limit);
    } else if (ent.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

async function distInventory() {
  const dist = path.join(projectRoot, 'dist');
  if (!fs.existsSync(dist)) {
    return { exists: false, fileCount: 0, totalBytes: 0, files: [] };
  }
  const files = walkFiles(dist);
  const items = [];
  for (const rel of files.sort()) {
    const abs = path.join(dist, rel);
    const st = fs.statSync(abs);
    let sha256 = null;
    let error = null;
    try {
      sha256 = await sha256File(abs);
    } catch (e) {
      error = String(e && e.message ? e.message : e);
    }
    items.push({
      path: `dist/${normalizePath(rel)}`,
      size: st.size,
      sha256,
      error,
    });
  }
  return {
    exists: true,
    fileCount: items.length,
    totalBytes: items.reduce((s, x) => s + x.size, 0),
    files: items,
  };
}

function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toMarkdown({ summary, dist, outRel, branch, head, headDate }) {
  const lines = [];
  lines.push('# DT-001 基线快照报告');
  lines.push('');
  lines.push('## 基本信息');
  lines.push('');
  lines.push('| 项目 | 值 |');
  lines.push('|---|---|');
  lines.push(`| 生成时间 | ${summary.generatedAt} |`);
  lines.push(`| 分支 | \`${branch}\` |`);
  lines.push(`| HEAD | \`${head}\` |`);
  lines.push(`| HEAD 时间 | ${headDate} |`);
  lines.push(`| 变更条目 | ${summary.total} |`);
  lines.push(`| 未分类 | ${summary.unclassified} |`);
  lines.push(`| 哈希失败 | ${summary.hashFailures} |`);
  lines.push(`| 缺失文件 | ${summary.missing} |`);
  lines.push(`| 证据目录 | \`${outRel}\` |`);
  lines.push('');
  lines.push('## 分类统计');
  lines.push('');
  lines.push('| 类别 | 含义 | 条目数 | 字节数 |');
  lines.push('|---|---|---:|---:|');
  for (const [cat, label] of Object.entries(CATEGORY_LABELS)) {
    const v = summary.byCategory[cat] || { count: 0, bytes: 0 };
    lines.push(`| ${cat} | ${label} | ${v.count} | ${v.bytes} |`);
  }
  lines.push('');
  lines.push('## 变更类型');
  lines.push('');
  lines.push('| 类型 | 条目数 |');
  lines.push('|---|---:|');
  for (const [k, v] of Object.entries(summary.byStatus).sort((a, b) => b[1] - a[1])) {
    lines.push(`| ${k} | ${v} |`);
  }
  lines.push('');
  lines.push('## 顶层目录分布');
  lines.push('');
  lines.push('| 目录 | 条目数 |');
  lines.push('|---|---:|');
  for (const x of summary.topDirs) {
    lines.push(`| \`${x.dir}\` | ${x.count} |`);
  }
  lines.push('');
  lines.push('## 构建产物');
  lines.push('');
  lines.push('| 项目 | 值 |');
  lines.push('|---|---|');
  lines.push(`| dist 存在 | ${dist.exists ? '是' : '否'} |`);
  lines.push(`| dist 文件数 | ${dist.fileCount} |`);
  lines.push(`| dist 总字节 | ${dist.totalBytes} |`);
  lines.push('');
  lines.push('## 结论');
  lines.push('');
  if (summary.unclassified > 0) {
    lines.push(`存在 ${summary.unclassified} 个未分类条目，DT-001 不通过，必须人工复核。`);
  } else if (summary.hashFailures > 0) {
    lines.push(`存在 ${summary.hashFailures} 个哈希失败，DT-001 不通过。`);
  } else {
    lines.push('所有变更已分类，文件哈希可复算，DT-001 通过。');
  }
  lines.push('');
  lines.push('本报告只做基线取证，不提交、不删除、不移动任何变更文件。');
  return lines.join('\n');
}

async function main() {
  const opts = parseArgs(process.argv);
  const outDir = path.resolve(projectRoot, opts.out);
  const outRel = normalizePath(path.relative(projectRoot, outDir));
  if (fs.existsSync(outDir) && !opts.force) {
    throw new Error(`证据目录已存在：${outRel}。如需覆盖请加 --force。`);
  }

  const branch = String(git(['branch', '--show-current'])).trim() || '(detached)';
  const head = String(git(['rev-parse', 'HEAD'])).trim();
  let headDate = '';
  try {
    headDate = String(git(['log', '-1', '--format=%cI'])).trim();
  } catch {
    headDate = '(unknown)';
  }

  const statusText = String(git(['status', '--porcelain=v1', '--untracked-files=all']));
  const statusZ = git(['status', '--porcelain=v1', '-z', '--untracked-files=all'], { encoding: 'buffer' });
  const parsed = parsePorcelainZ(statusZ.toString('utf8'));

  const items = [];
  for (const rec of parsed) {
    const cls = classifyPath(rec.path, { outRel });
    const abs = path.join(projectRoot, rec.path);
    let size = 0;
    let sha256 = null;
    let missing = false;
    let hashError = null;
    try {
      const st = fs.statSync(abs);
      if (st.isFile()) {
        size = st.size;
        sha256 = await sha256File(abs);
      } else {
        missing = true;
      }
    } catch {
      missing = true;
    }
    if (missing && !/[D]/.test(rec.xy)) {
      hashError = 'missing-file';
    }
    items.push({
      xy: rec.xy,
      kind: statusKind(rec.xy),
      path: rec.path,
      origPath: rec.origPath,
      category: cls.category,
      reason: cls.reason,
      size,
      sha256,
      missing,
      hashError,
    });
  }

  items.sort((a, b) => a.path.localeCompare(b.path) || a.xy.localeCompare(b.xy));
  const summary = summarizeChanges(items);
  summary.generatedAt = new Date().toISOString();
  summary.branch = branch;
  summary.head = head;
  summary.headDate = headDate;
  summary.outRel = outRel;
  const closureErrors = assertManifestClosure(items, summary);

  const dist = await distInventory();
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  writeText(path.join(outDir, 'git-status.txt'), statusText);
  writeText(path.join(outDir, 'changes.json'), stableJson(items));
  writeText(path.join(outDir, 'summary.json'), stableJson({ ...summary, closureErrors, dist }));
  writeText(path.join(outDir, 'dist-inventory.json'), stableJson(dist));

  const csv = [
    'xy,kind,category,reason,path,origPath,size,sha256,missing,hashError',
    ...items.map((x) => [
      x.xy, x.kind, x.category, x.reason, x.path, x.origPath, x.size, x.sha256, x.missing, x.hashError,
    ].map(csvEscape).join(',')),
  ].join('\n') + '\n';
  writeText(path.join(outDir, 'changes.csv'), csv);

  for (const [name, args] of [
    ['git-diff-stat.txt', ['diff', '--stat', 'HEAD']],
    ['git-diff-name-status.txt', ['diff', '--name-status', 'HEAD']],
  ]) {
    try {
      writeText(path.join(outDir, name), String(git(args)));
    } catch (e) {
      writeText(path.join(outDir, name), `# 命令失败: git ${args.join(' ')}\n${String(e && e.message ? e.message : e)}\n`);
    }
  }

  writeText(
    path.join(outDir, 'change-summary.md'),
    toMarkdown({ summary, dist, outRel, branch, head, headDate })
  );

  console.log(`[dt-baseline] 证据目录: ${outRel}`);
  console.log(`[dt-baseline] HEAD: ${head} (${branch})`);
  console.log(`[dt-baseline] 变更: ${summary.total} 条`);
  for (const [cat, label] of Object.entries(CATEGORY_LABELS)) {
    const v = summary.byCategory[cat] || { count: 0, bytes: 0 };
    console.log(`[dt-baseline]   ${cat} ${label}: ${v.count} 条 / ${v.bytes} B`);
  }
  console.log(`[dt-baseline] dist: ${dist.fileCount} 个文件 / ${dist.totalBytes} B`);
  if (closureErrors.length) {
    console.error('[dt-baseline] 闭合断言失败:');
    for (const e of closureErrors) console.error(`  - ${e}`);
  }

  if (summary.unclassified > 0 || summary.hashFailures > 0 || closureErrors.length) {
    process.exitCode = 2;
  }
}

main().catch((e) => {
  console.error('[dt-baseline] 失败:', e && e.stack ? e.stack : e);
  process.exit(1);
});
