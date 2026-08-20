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

console.log('— ② 折线插值 lerpAlong —');
const insul = transferPaths(SIM).INSULATING;
const mid = lerpAlong(insul, 0, insul.length - 1, 0.5);
ok('中空转运路径含 4 点(L 形)', insul.length === 4, JSON.stringify(insul.map(p => `(${p.x},${p.z})`)));
ok('中点插值在路径端点之间', mid.x <= Math.max(insul[0].x, insul[3].x) + 1e-6 && mid.x >= Math.min(insul[0].x, insul[3].x) - 1e-6);
const route = buildRoute('LAMINATING', SIM);
ok('夹胶路线 6 点 + 4 工位标记', route.pts.length === 6 && route.marks.length === 4);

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
