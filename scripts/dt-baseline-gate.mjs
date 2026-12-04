#!/usr/bin/env node
// DT-002 基线闸门：dev-stop → build → test:all → test:live，并把结果绑定到同一 HEAD。
// 用法：node scripts/dt-baseline-gate.mjs
// 退出码：0 全部通过；1 任一闸门失败；2 证据写入失败。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(projectRoot, 'docs/digital-twin-leapfrog/evidence/baseline-2026-12-04/gates');

function gitText(args) {
  return String(execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })).trim();
}

function sha256File(file) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

function run(command, args, timeout = 600000) {
  const t0 = Date.now();
  const r = spawnSync(command, args, {
    cwd: projectRoot,
    encoding: 'utf8',
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32',
  });
  const stdout = r.stdout || '';
  const stderr = r.stderr || '';
  return {
    command: [command, ...args].join(' '),
    status: typeof r.status === 'number' ? r.status : 1,
    signal: r.signal || null,
    ms: Date.now() - t0,
    stdout,
    stderr,
    output: [stdout, stderr].filter(Boolean).join('\n'),
  };
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

function parseBuild(output) {
  const m = output.match(/✓\s+(\d+)\s+modules transformed/);
  const idx = output.match(/dist\/assets\/index-([A-Za-z0-9_-]+)\.js\s+([\d,]+(?:\.\d+)?)\s+kB/);
  return {
    modules: m ? Number(m[1]) : null,
    indexHash: idx ? idx[1] : null,
    indexKB: idx ? Number(idx[2].replace(/,/g, '')) : null,
  };
}

function parseTests(output) {
  const m = output.match(/通过\s+(\d+)\s*\/\s*失败\s+(\d+)\s*\/\s*共\s+(\d+)/);
  return m ? { pass: Number(m[1]), fail: Number(m[2]), total: Number(m[3]) } : null;
}

function parseLive(output) {
  const m = output.match(/结果:\s*(\d+)\s*通过\s*\/\s*(\d+)\s*失败/);
  return m ? { pass: Number(m[1]), fail: Number(m[2]) } : null;
}

function distInventory() {
  const assetsDir = path.join(projectRoot, 'dist/assets');
  if (!fs.existsSync(assetsDir)) return [];
  return fs.readdirSync(assetsDir)
    .filter((f) => /^(index|three)-.*\.js$/.test(f))
    .sort()
    .map((f) => {
      const abs = path.join(assetsDir, f);
      return { file: f, bytes: fs.statSync(abs).size, sha256: sha256File(abs) };
    });
}

function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const head = gitText(['rev-parse', 'HEAD']);
  const branch = gitText(['branch', '--show-current']) || '(detached)';
  const dirtyCount = Number(gitText(['status', '--porcelain=v1', '--untracked-files=all']).split('\n').filter(Boolean).length);

  const steps = [];
  const devStop = run('node', ['scripts/dev-stop.mjs'], 120000);
  steps.push({ id: 'DTS-0', name: 'dev-stop', ...devStop });
  write(path.join(outDir, 'DT-002-dev-stop.log'), devStop.output);

  const build = run('npm', ['run', 'build'], 600000);
  steps.push({ id: 'DTS-1', name: 'build', ...build });
  write(path.join(outDir, 'DT-002-build.log'), build.output);

  const tests = run('bash', ['scripts/run-all-tests.sh'], 900000);
  steps.push({ id: 'DTS-2', name: 'test:all', ...tests });
  write(path.join(outDir, 'DT-002-test-all.log'), tests.output);

  const live = run('node', ['scripts/verify-live.mjs'], 300000);
  steps.push({ id: 'DTS-3', name: 'test:live', ...live });
  write(path.join(outDir, 'DT-002-live.log'), live.output);

  const buildInfo = parseBuild(build.output);
  const testInfo = parseTests(tests.output);
  const liveInfo = parseLive(live.output);
  const dist = distInventory();

  const checks = [
    { name: 'dev-stop 退出码 0', pass: devStop.status === 0 },
    { name: 'build 退出码 0', pass: build.status === 0 },
    { name: 'build 模块数 > 0', pass: Number(buildInfo.modules) > 0 },
    { name: 'test:all 退出码 0', pass: tests.status === 0 },
    { name: 'test:all 失败数 0', pass: testInfo && testInfo.fail === 0 },
    { name: 'test:live 退出码 0', pass: live.status === 0 },
    { name: 'test:live 失败数 0', pass: liveInfo && liveInfo.fail === 0 },
    { name: 'dist 主包存在', pass: dist.some((x) => x.file.startsWith('index-')) },
  ];
  const failed = checks.filter((x) => !x.pass);
  const result = failed.length === 0 ? 'pass' : 'fail';

  const record = {
    gate: 'DT-002-baseline',
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    head,
    branch,
    dirtyCount,
    result,
    checks,
    build: buildInfo,
    tests: testInfo,
    live: liveInfo,
    dist,
    steps: steps.map((s) => ({
      id: s.id,
      name: s.name,
      command: s.command,
      status: s.status,
      ms: s.ms,
      signal: s.signal,
    })),
  };
  write(path.join(outDir, 'DT-002-baseline.json'), JSON.stringify(record, null, 2) + '\n');

  const lines = [
    '# DT-002 基线闸门报告',
    '',
    '| 项目 | 值 |',
    '|---|---|',
    `| HEAD | \`${head}\` |`,
    `| 分支 | \`${branch}\` |`,
    `| 脏文件数 | ${dirtyCount} |`,
    `| 结果 | **${result}** |`,
    `| build 模块数 | ${buildInfo.modules ?? '(未解析)'} |`,
    `| build 主包 | \`index-${buildInfo.indexHash || '?'}.js\` / ${buildInfo.indexKB ?? '?'} kB |`,
    `| test:all | ${testInfo ? `${testInfo.pass}/${testInfo.total} 通过，${testInfo.fail} 失败` : '(未解析)'} |`,
    `| test:live | ${liveInfo ? `${liveInfo.pass} 通过，${liveInfo.fail} 失败` : '(未解析)'} |`,
    '',
    '## 闸门检查',
    '',
    '| 检查 | 结果 |',
    '|---|---|',
    ...checks.map((c) => `| ${c.name} | ${c.pass ? '通过' : '失败'} |`),
    '',
    '## 命令耗时',
    '',
    '| 步骤 | 退出码 | 耗时 ms |',
    '|---|---:|---:|',
    ...steps.map((s) => `| ${s.name} | ${s.status} | ${s.ms} |`),
    '',
    '## 制品哈希',
    '',
    '| 文件 | 字节 | SHA-256 |',
    '|---|---:|---|',
    ...dist.map((d) => `| \`${d.file}\` | ${d.bytes} | \`${d.sha256}\` |`),
    '',
    '本报告由 `scripts/dt-baseline-gate.mjs` 生成；所有步骤绑定同一 HEAD。',
  ];
  write(path.join(outDir, 'DT-002-baseline.md'), lines.join('\n') + '\n');

  console.log(`[dt-gate] 结果: ${result}`);
  for (const c of checks) console.log(`[dt-gate]   ${c.pass ? '✓' : '✗'} ${c.name}`);
  console.log(`[dt-gate] 证据: ${path.relative(projectRoot, path.join(outDir, 'DT-002-baseline.json'))}`);
  if (failed.length) process.exitCode = 1;
}

try {
  main();
} catch (e) {
  console.error('[dt-gate] 失败:', e && e.stack ? e.stack : e);
  process.exit(2);
}
