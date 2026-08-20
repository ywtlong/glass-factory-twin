// T-005 截图脚本:打开页面 → 等待渲染 → 无头验证(canvas + 控制台) → 截图 → 关闭
import { spawnSync } from 'node:child_process';

const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
const URL = 'http://localhost:5199/';
const SHOT = 'C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin/docs/screenshots/T-005-渲染质量基线.png';
const ENV = { ...process.env, NO_PROXY: 'localhost,127.0.0.1,::1', HTTP_PROXY: '', HTTPS_PROXY: '' };

function run(args, timeout = 30000) {
  const r = spawnSync(process.execPath, [AB, ...args], { env: ENV, encoding: 'utf8', timeout });
  const out = (r.stdout || '').trim();
  const err = (r.stderr || '').trim();
  return { status: r.status, out, err, signal: r.signal };
}

const steps = [
  ['open', URL],
  ['wait', '2500'],
  ['eval', 'JSON.stringify({canvas: !!document.querySelector("canvas"), w: innerWidth, h: innerHeight})'],
  ['console'],
  ['screenshot', SHOT],
  ['close'],
];
for (const [cmd, ...rest] of steps) {
  const r = run([cmd, ...rest]);
  console.log(`>>> ${cmd}: status=${r.status} signal=${r.signal || '-'}`);
  if (r.out) console.log(r.out.slice(0, 800));
  if (r.err) console.log('STDERR:', r.err.slice(0, 800));
  if (r.status !== 0 && r.signal) { console.log('   (挂起/超时,终止继续)'); break; }
}
