// 性能预算闸门守卫包装(2026-12-18 工作流基线):让 run-all-tests.sh 的 test-*.mjs 通配自动执行 twin-perf-gate。
// 通过标准: twin-perf-gate 硬错误为 0(--record 写入 docs/twin-workflow/perf-history.jsonl 并更新 baseline)。
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'twin-perf-gate.mjs'), '--record'], { encoding: 'utf8', timeout: 120000 });
process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
console.log('test-twin-perf-gate:', r.status === 0 ? '通过' : `失败(exit ${r.status})`);
process.exit(r.status === 0 ? 0 : 1);
