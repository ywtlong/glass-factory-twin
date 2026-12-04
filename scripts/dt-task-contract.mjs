#!/usr/bin/env node
// DT-004 任务契约 CLI：读取一个或多个 JSON 契约，输出校验结果。
// 用法：
//   node scripts/dt-task-contract.mjs                      # 校验 docs/digital-twin-leapfrog/tasks/ 下全部契约
//   node scripts/dt-task-contract.mjs <file|dir> [...]     # 校验指定契约或目录
//   node scripts/dt-task-contract.mjs --json <file> [...]  # 机器可读输出（供 gate 消费）
// 退出码：0 全部通过；1 契约校验失败；2 参数、读取或 JSON 解析失败。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateTaskSet, CONTRACT_VERSION } from './_lib/dt-task-contract.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultDir = path.join(projectRoot, 'docs/digital-twin-leapfrog/tasks');
// schema.json 是元 schema，不是任务契约，默认跳过。
const NON_CONTRACT = new Set(['schema.json']);

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const targets = argv.filter((a) => !a.startsWith('-'));

function fail(message) {
  if (asJson) {
    process.stdout.write(JSON.stringify({ ok: false, contractVersion: CONTRACT_VERSION, error: message }, null, 2) + '\n');
  } else {
    console.error(`错误：${message}`);
  }
  process.exit(2);
}

// 收集入口：目录展开为其中的 *.json，排除 schema.json。
function collect(input) {
  const abs = path.isAbsolute(input) ? input : path.join(projectRoot, input);
  if (!fs.existsSync(abs)) fail(`路径不存在：${input}`);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    return fs
      .readdirSync(abs)
      .filter((f) => f.toLowerCase().endsWith('.json') && !NON_CONTRACT.has(f))
      .sort()
      .map((f) => path.join(abs, f));
  }
  if (!NON_CONTRACT.has(path.basename(abs))) return [abs];
  return [];
}

const files = [];
for (const t of targets.length > 0 ? targets : [defaultDir]) {
  for (const f of collect(t)) if (!files.includes(f)) files.push(f);
}

if (files.length === 0) fail('没有找到任何任务契约文件（*.json，排除 schema.json）');

const entries = [];
for (const abs of files) {
  const rel = path.relative(projectRoot, abs).replace(/\\/g, '/');
  let data;
  try {
    data = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    fail(`${rel} 解析失败：${e.message}`);
  }
  entries.push({ path: rel, data });
}

const result = validateTaskSet(entries);

if (asJson) {
  const payload = {
    ok: result.ok,
    contractVersion: CONTRACT_VERSION,
    count: result.count,
    digest: result.digest,
    files: entries.map((e) => e.path),
    tasks: result.tasks.map((t) => ({ taskId: t.taskId, origin: t.origin, ok: t.ok, errors: t.errors })),
    errors: result.errors,
  };
  process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
} else {
  console.log(`任务契约校验 v${CONTRACT_VERSION}`);
  for (const t of result.tasks) {
    const label = t.taskId || '(无 taskId)';
    console.log(`  ${t.ok ? '✓' : '✗'} ${label}  ${t.origin}`);
    for (const e of t.errors) {
      console.log(`      ${e.code}  ${e.field ? e.field + ': ' : ''}${e.message}`);
    }
  }
  console.log(`契约数 ${result.count}，错误 ${result.errors.length} 条`);
  console.log(`集合摘要 ${result.digest}`);
  console.log(result.ok ? '结果：通过' : '结果：失败');
}

process.exit(result.ok ? 0 : 1);
