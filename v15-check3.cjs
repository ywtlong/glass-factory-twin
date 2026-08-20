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
// 1) 关闭旧会话
run(['close']);
run(['wait', '500']);
// 2) 重新打开
let open = run(['open', 'http://localhost:5199/']);
console.log('[open]', open.err || 'ok');
run(['wait', '4000']);
// 3) 轮询场景就绪(最多 5 次)
const q = "(()=>{const s=window.__SCENE__;const boot=document.getElementById('boot');const cv=document.querySelector('canvas');if(!s)return 'NO_SCENE|boot:'+(boot?'yes':'no')+'|canvas:'+(cv?'yes':'no')+'|bootErr:'+(document.body.dataset.bootErr||'none');const s1=s.getObjectByName('铝框装配工位');const s2=s.getObjectByName('合片压合机');if(!s1||!s2)return 'MISSING|bootErr:'+(document.body.dataset.bootErr||'none');const cnt=(o)=>{let n=0;o.traverse(x=>{if(x.isMesh)n++});return n};const p=s2.getObjectByName('上压板(液压下压)');s.updateMatrixWorld(true);let nan=0;s.traverse(x=>{if(x.isMesh){const m=x.matrixWorld.elements;if(m.some(v=>!isFinite(v)))nan++}});return JSON.stringify({mesh1:cnt(s1),mesh2:cnt(s2),plateY:+p.position.y.toFixed(4),nan:nan,bootErr:document.body.dataset.bootErr||'none'})})()";
let res = null;
for (let i = 0; i < 5; i++) {
  const r = run(['eval', q]);
  if (r.err) { console.log('[eval#' + (i + 1) + '] ERR ' + r.err); }
  else { res = r.out; console.log('[eval#' + (i + 1) + ']', r.out); }
  if (res && !res.startsWith('NO_SCENE') && !res.startsWith('MISSING')) break;
  run(['wait', '2000']);
}
// 4) 采样动画位移
const r2 = run(['eval', "(()=>{const s=window.__SCENE__;const p=s? s.getObjectByName('上压板(液压下压)'):null;return p? (+p.position.y.toFixed(4)).toString():'NA'})()"]);
console.log('[sample2]', r2.err ? 'ERR ' + r2.err : r2.out);
// 5) 截图
const shot = run(['screenshot', 'C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin/docs/screenshots/T-015-铝框装配与合片压合机.png']);
console.log('[screenshot]', shot.err ? 'ERR:' + shot.err : 'ok ' + shot.out);
run(['close']);
