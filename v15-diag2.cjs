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
console.log('[title]', run(['eval', 'document.title']).out);
console.log('[html-head]', run(['eval', 'document.body ? document.body.innerHTML.slice(0,200) : "NO_BODY"']).out);
console.log('[ready]', run(['eval', 'document.readyState']).out);
run(['close']);
