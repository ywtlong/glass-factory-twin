const { spawnSync } = require('child_process');
const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
function run(args, timeout = 45000) {
  const r = spawnSync(process.execPath, [AB, ...args], {
    timeout, encoding: 'utf8',
    env: { ...process.env, NO_PROXY: 'localhost,127.0.0.1,::1', HTTP_PROXY: '', HTTPS_PROXY: '' },
  });
  if (r.error) return { err: String(r.error) };
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
run(['close']);
run(['wait', '300']);
console.log('[open-127]', run(['open', 'http://127.0.0.1:5199/']).err || 'ok');
run(['wait', '3500']);
console.log('[title]', run(['eval', 'document.title']).out);
console.log('[body]', run(['eval', 'document.body ? document.body.innerHTML.slice(0,120) : "NO_BODY"']).out);
console.log('[scripts]', run(['eval', 'document.scripts.length']).out);
console.log('[scene]', run(['eval', 'typeof window.__SCENE__']).out);
const shot = run(['screenshot', 'C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin/docs/screenshots/T-015-铝框装配与合片压合机.png']);
console.log('[screenshot]', shot.err ? 'ERR:' + shot.err : 'ok ' + shot.out);
run(['close']);
