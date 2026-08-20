const { spawnSync } = require('child_process');
const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
function run(args, timeout = 60000) {
  const r = spawnSync(process.execPath, [AB, ...args], {
    timeout, encoding: 'utf8',
    env: { ...process.env, NO_PROXY: 'localhost,127.0.0.1,::1', HTTP_PROXY: '', HTTPS_PROXY: '' },
  });
  if (r.error) return { err: String(r.error) };
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
const q = "(()=>{const s=window.__SCENE__;if(!s)return 'NO_SCENE';const s1=s.getObjectByName('铝框装配工位');const s2=s.getObjectByName('合片压合机');if(!s1||!s2)return 'MISSING';const cnt=(o)=>{let n=0;o.traverse(x=>{if(x.isMesh)n++});return n};const p=s2.getObjectByName('上压板(液压下压)');const g=s2.getObjectByName('三层合片工件');s.updateMatrixWorld(true);let nan=0;s.traverse(x=>{if(x.isMesh){const m=x.matrixWorld.elements;if(m.some(v=>!isFinite(v)))nan++}});return JSON.stringify({mesh1:cnt(s1),mesh2:cnt(s2),plateY:+p.position.y.toFixed(4),stackY:g?+g.position.y.toFixed(3):-1,nan:nan,bootErr:document.body.dataset.bootErr||'none'})})()";
for (let i = 0; i < 2; i++) {
  const r = run(['eval', q]);
  console.log('[sample' + (i + 1) + ']', r.out || r.err);
  run(['wait', '1500']);
}
run(['close']);
