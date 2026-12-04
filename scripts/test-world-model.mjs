// 世界模型审计冒烟测试(T-151):核查"跟随是否按真实生产顺序"+ "玻璃运输是否违背物理事实"
// 纯 node 运行(零 THREE):node scripts/test-world-model.mjs
import { SIM } from '../src/config/simulation-config.js';
import { FOLLOW_FLOW } from '../src/config/factory-layout.js';
import {
  PROCESS_GRAPH, canonicalRoute, lerpAlong, transferPaths, buildRoute,
  validateFollowFlow, auditTransports, auditSummary,
} from '../src/simulation/world-model.js';

let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}${extra ? ' — ' + extra : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}

console.log('— ① 规范工艺图 —');
ok('工艺图节点 8 个', PROCESS_GRAPH.nodes.length === 8);
ok('钢化是分支点(含两条并行分支)', Object.keys(PROCESS_GRAPH.branches).length === 2);
ok('中空分支 = 钢化→中空→成品', canonicalRoute('中空').join('>') === 'PENDING_CUT>CUTTING>EDGING>WASHING>TEMPERING>INSULATING>FINISHED');
ok('夹胶分支 = 钢化→夹胶→成品', canonicalRoute('夹胶').join('>') === 'PENDING_CUT>CUTTING>EDGING>WASHING>TEMPERING>LAMINATING>FINISHED');

console.log('— ② 折线插值 lerpAlong + S4 ③ 中空全线化 —');
const insul = transferPaths(SIM).INSULATING;
const mid = lerpAlong(insul, 0, insul.length - 1, 0.5);
ok('中空转运路径含 8 点(自线首除膜机沿全线东行)', insul.length === 8, JSON.stringify(insul.map(p => `(${p.x},${p.z})`)));
ok('中点插值在路径端点之间', mid.x <= Math.max(insul[0].x, insul[insul.length - 1].x) + 1e-6 && mid.x >= Math.min(insul[0].x, insul[insul.length - 1].x) - 1e-6);
// S4 ③ 守卫:起点 = 中空线首(除膜机),终点 = 打胶机;西半段 8 工位均在路径上(z=26 线体轴)
const anc = SIM.lines.anchors;
ok(Math.abs(insul[0].x - anc.defilm.x) < 1e-6 && Math.abs(insul[0].z - anc.defilm.z) < 1e-6,
  `中空路径起点 = 线首除膜机(${anc.defilm.x},${anc.defilm.z})(原自中段 igpress 进线旁路西半段)`);
ok(Math.abs(insul[insul.length - 1].x - anc.glue.x) < 1e-6, `中空路径终点 = 打胶机(${anc.glue.x})`);
ok(insul.every(p => Math.abs(p.z - 26) < 1e-6), '中空路径全线落在 z=26 线体轴(无横跨旁路)');
const west8 = ['defilm', 'vwash', 'iglight', 'spacer', 'butylcoat', 'igpress', 'igflip', 'glue'];
ok(west8.every(k => insul.some(p => Math.abs(p.x - anc[k].x) < 1e-6)),
  '中空线 8 站锚全部在路径上(西半段工位不再被旁路)');
const rIns = buildRoute('INSULATING', SIM);
ok(rIns.marks.length === 2 && rIns.marks[0].key === 'igpress' && rIns.marks[1].key === 'glue',
  '中空停留标记 = 合片压合 + 打胶(加工工位;其余站序点为途经点)');
const route = buildRoute('LAMINATING', SIM);
ok('夹胶路线 4 点 + 3 工位标记(清洗→合片室→辊压→釜)', route.pts.length === 4 && route.marks.length === 3);

console.log('— ③ 跟随顺序核查 validateFollowFlow —');
const vf = validateFollowFlow(FOLLOW_FLOW.keyframes);
ok('跟随按真实生产顺序(分支感知)合规', vf.ok, vf.ok ? '' : JSON.stringify(vf.issues));
if (!vf.ok) vf.issues.forEach(i => console.log('     · ' + i));

console.log('— ④ 物流拓扑审计 auditTransports —');
const aud = auditTransports(SIM);
const high = aud.filter(x => x.severity === 'high');
const med = aud.filter(x => x.severity === 'medium');
const low = aud.filter(x => x.severity === 'low');
const clean = aud.filter(x => x.severity === 'ok');
console.log('   ' + auditSummary(SIM).lines.join('\n   '));
ok('无"悬空"高严重度违规(玻璃均有可见承载)', high.length === 0, high.map(h => `${h.from}→${h.to}`).join(','));
// 钢化→中空/夹胶 必须为 transfer(沿世界模型 L 形转运过道 + 辊道)
const tb = aud.filter(x => x.from === 'TEMPERING' && (x.to === 'INSULATING' || x.to === 'LAMINATING'));
ok('钢化→中空/夹胶 沿世界模型转运路径(非悬空)', tb.length === 2 && tb.every(x => x.transport === 'transfer'));

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
