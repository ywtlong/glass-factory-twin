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
console.log('[url]', run(['eval', 'location.href']).out);
console.log('[mainjs-resources]', run(['eval', "performance.getEntriesByType('resource').filter(r=>r.name.includes('main.js')).map(r=>r.name.slice(0,80)+'|'+Math.round(r.duration)+'ms|'+r.transferSize+'B').join(' ; ')"]).out);
console.log('[scripts]', run(['eval', 'document.scripts.length + " scripts, readyState=" + document.readyState']).out);
console.log('[console]', run(['console']).out.slice(0, 600) || '(empty)');
run(['close']);
