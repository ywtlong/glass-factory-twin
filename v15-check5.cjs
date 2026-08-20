const { spawnSync } = require('child_process');
const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
function run(args, timeout = 45000) {
  const r = spawnSync(process.execPath, [AB, ...args], {
    timeout, encoding: 'utf8',
    env: {
      ...process.env,
      NO_PROXY: 'localhost,127.0.0.1,::1',
      HTTP_PROXY: '', HTTPS_PROXY: '',
      AGENT_BROWSER_PROXY_BYPASS: 'localhost,127.0.0.1,::1', // 关键:让 Chromium 绕过系统代理访问本机
    },
  });
  if (r.error) return { err: String(r.error) };
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
run(['close']);
run(['wait', '300']);
const o = run(['open', 'http://127.0.0.1:5199/']);
console.log('[open]', o.err || o.out || 'ok');
run(['wait', '4000']);
const q = "(()=>{const s=window.__SCENE__;if(!s)return 'NO_SCENE|boot:'+(document.getElementById('boot')?'yes':'no')+'|canvas:'+(document.querySelector('canvas')?'yes':'no')+'|bootErr:'+(document.body.dataset.bootErr||'none');const s1=s.getObjectByName('铝框装配工位');const s2=s.getObjectByName('合片压合机');if(!s1||!s2)return 'MISSING|bootErr:'+(document.body.dataset.bootErr||'none');const cnt=(o)=>{let n=0;o.traverse(x=>{if(x.isMesh)n++});return n};const p=s2.getObjectByName('上压板(液压下压)');s.updateMatrixWorld(true);let nan=0;s.traverse(x=>{if(x.isMesh){const m=x.matrixWorld.elements;if(m.some(v=>!isFinite(v)))nan++}});return JSON.stringify({mesh1:cnt(s1),mesh2:cnt(s2),plateY:+p.position.y.toFixed(4),nan:nan,bootErr:document.body.dataset.bootErr||'none'})})()";
let res = null;
for (let i = 0; i < 4; i++) {
  const r = run(['eval', q]);
  if (r.err) { console.log('[eval#' + (i + 1) + '] ERR ' + r.err); }
  else { res = r.out; console.log('[eval#' + (i + 1) + ']', r.out); }
  if (res && !res.startsWith('NO_SCENE') && !res.startsWith('MISSING')) break;
  run(['wait', '2000']);
}
const r2 = run(['eval', "(()=>{const s=window.__SCENE__;const p=s? s.getObjectByName('上压板(液压下压)'):null;return p? (+p.position.y.toFixed(4)).toString():'NA'})()"]);
console.log('[sample2]', r2.err ? 'ERR ' + r2.err : r2.out);
const shot = run(['screenshot', 'C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin/docs/screenshots/T-015-铝框装配与合片压合机.png']);
console.log('[screenshot]', shot.err ? 'ERR:' + shot.err : 'ok ' + shot.out);
run(['close']);
