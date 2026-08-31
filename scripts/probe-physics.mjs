// 物理合规审计探针:全场景穿地元素普查(精确包围盒估算)。
// ---------------------------------------------------------------------------
// 用途:对场景中所有 mesh/InstancedMesh 求世界最低点,识别"穿地"元素。
//   常规 mesh:世界平移 y + 几何包围盒 min.y;InstancedMesh:对每个实例
//   合并 matrixWorld × instanceMatrix 后求 8 角点最低 y。
// 说明:本探针为"普查"性质,用于定位疑似穿地候选;旋转几何(如水平放置的
//   辊道圆柱)会把几何长轴误判为垂直导致夸大,需结合 Box3.setFromObject 复核。
// 仅依赖页面 __SCENE__ 调试钩子,须先构建并 serve dist(或启动 dev server)。
// 用法:node scripts/probe-physics.mjs [baseUrl]
// ---------------------------------------------------------------------------
const { spawnSync } = require('node:child_process');
const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
const BASE = process.argv[2] || 'http://127.0.0.1:5199/';
function ab(args, timeout = 60000) {
  const r = spawnSync('node', [AB, ...args], {
    env: { ...process.env, AGENT_BROWSER_PROXY_BYPASS: 'localhost,127.0.0.1,::1', HTTP_PROXY: '', HTTPS_PROXY: '', NO_PROXY: '*' },
    encoding: 'utf8', timeout,
  });
  return { stdout: (r.stdout || '').toString().trim(), stderr: (r.stderr || '').toString().trim(), status: r.status };
}
function parseEval(raw) { try { const j = JSON.parse(raw); return typeof j === 'string' ? JSON.parse(j) : j; } catch (e) { return null; } }

ab(['open', BASE]);
ab(['wait', '2600']);
ab(['eval', `(function(){ var g=document.getElementById('guidedone'); if(g)g.click(); return g?'closed':'noguide'; })()`]);
ab(['wait', '700']);

const code = `(function(){
  var s=window.__SCENE__; if(!s) return JSON.stringify({err:'no scene'});
  function tp(el,x,y,z){ var w=1/(el[3]*x+el[7]*y+el[11]*z+el[15]); return {y:(el[1]*x+el[5]*y+el[9]*z+el[13])*w}; }
  function mul(a,b){ var c=new Array(16); for(var col=0;col<4;col++)for(var row=0;row<4;row++){var sum=0;for(var k=0;k<4;k++)sum+=a[k*4+row]*b[col*4+k];c[col*4+row]=sum;} return c; }
  function lowOfBox(el,bb){ var mn=bb.min,mx=bb.max,low=Infinity; for(var i=0;i<2;i++)for(var j=0;j<2;j++)for(var k=0;k<2;k++){var p=tp(el,i?mx.x:mn.x,j?mx.y:mn.y,k?mx.z:mn.z);if(p.y<low)low=p.y;} return low; }
  function geoDesc(o){ var g=o.geometry; if(!g)return'?'; var t=g.type,p=g.parameters||{};
    if(t==='BoxGeometry')return'Box('+(p.width||0)+','+(p.height||0)+','+(p.depth||0)+')';
    if(t==='CylinderGeometry')return'Cyl(r'+(p.radiusTop||0)+'/R'+(p.radiusBottom||0)+',h'+(p.height||0)+')';
    if(t==='SphereGeometry')return'Sph(r'+(p.radius||0)+')'; if(t==='ConeGeometry')return'Cone(r'+(p.radius||0)+',h'+(p.height||0)+')'; return t; }
  function topName(o){ var p=o; while(p.parent&&p.parent!==s){p=p.parent;} return p.name||'(root)'; }
  function path(o){ var a=[]; var p=o; while(p&&p!==s){ if(p.name)a.push(p.name); p=p.parent;} return a.reverse().join(' > '); }
  var rows={};
  function walk(o){ if(o.isMesh&&o.geometry){ try{ o.updateWorldMatrix(true,false); o.geometry.computeBoundingBox(); var bb=o.geometry.boundingBox;
    var low; if(o.isInstancedMesh&&o.instanceMatrix){ var arr=o.instanceMatrix.array; var worst=Infinity; for(var ii=0;ii<o.count;ii++){var base=ii*16; var inst=arr.slice(base,base+16); var M=mul(o.matrixWorld.elements,inst); var l=lowOfBox(M,bb); if(l<worst)worst=l;} low=worst; } else low=lowOfBox(o.matrixWorld.elements,bb);
    if(low<-0.02){ var tn=topName(o); if(!rows[tn])rows[tn]=[]; rows[tn].push({anc:path(o), geo:geoDesc(o), y:+low.toFixed(3), inst:o.isInstancedMesh?1:0}); }
  }catch(e){} } if(o.children)for(var i2=0;i2<o.children.length;i2++)walk(o.children[i2]); }
  walk(s);
  var out={}; Object.keys(rows).forEach(function(k){ rows[k].sort(function(a,b){return a.y-b.y;}); out[k]=rows[k].slice(0,4); });
  return JSON.stringify(out);
})()`;

const r = ab(['eval', code]);
const data = parseEval(r.stdout);
if (!data || data.err) { console.log('fail', r.stdout.slice(0, 200), r.stderr); process.exit(2); }
console.log('=== 物理合规审计(各穿地组 · 最深的 4 个 mesh) ===');
console.log('说明:旋转圆柱(辊道)会夸大;需结合 Box3 复核区分「真穿地」与「合法地下元素」。');
Object.keys(data).forEach(function(k) {
  console.log('\n■ ' + k);
  data[k].forEach(function(m) { console.log('   [' + m.geo + ']  min.y=' + m.y + (m.inst ? ' [实例]' : '') + '   ' + m.anc); });
});
ab(['close']);
process.exit(0);
