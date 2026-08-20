const { spawnSync } = require('child_process');
const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
function run(args, timeout = 60000) {
  const r = spawnSync(process.execPath, [AB, ...args], { timeout, encoding: 'utf8', env: { ...process.env, NO_PROXY: 'localhost,127.0.0.1,::1', HTTP_PROXY: '', HTTPS_PROXY: '' } });
  if (r.error) return { err: String(r.error) };
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
const steps = [
  ['open', 'http://localhost:5199/'],
  ['wait', '2500'],
  ['eval', `(()=>{const s=window.__SCENE__;if(!s)return 'NO_SCENE';const s1=s.getObjectByName('铝框装配工位');const s2=s.getObjectByName('合片压合机');if(!s1||!s2)return 'MISSING:'+(s1?'p':'sp')+':'+(s2?'i':'ig');const cnt=(o)=>{let n=0;o.traverse(x=>{if(x.isMesh)n++});return n};const p=s2.getObjectByName('上压板(液压下压)');s.updateMatrixWorld(true);return JSON.stringify({mesh1:cnt(s1),mesh2:cnt(s2),plateY:+p.position.y.toFixed(4),bootErr:document.body.dataset.bootErr||'none'})})()`],
];
for (const [cmd, arg] of steps) {
  const r = run([cmd, arg]);
  console.log(`[${cmd}]`, r.err ? 'ERR:' + r.err : (r.out || r.err || '(empty)'));
}
const r2 = run(['eval', `(()=>{const s=window.__SCENE__;const p=s.getObjectByName('上压板(液压下压)');return +p.position.y.toFixed(4)})()`]);
console.log('[sample2]', r2.out);
const shot = run(['screenshot', 'C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin/docs/screenshots/T-015-铝框装配与合片压合机.png']);
console.log('[screenshot]', shot.err ? 'ERR:' + shot.err : 'ok ' + (shot.out || ''));
const close = run(['close']);
console.log('[close]', close.err ? 'ERR:' + close.err : 'ok');
