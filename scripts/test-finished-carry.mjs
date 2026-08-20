// T-152 成品区 AGV 单玻璃绑定 —— 纯函数冒烟(node,零 THREE)
// 验证:① 成品转运路径形状(线尾→南主干道→成品区)② finishedCarryPose 连续无瞬移
//       ③ 审计 FINISHED 迁移由 teleport(medium) 改判 agv(ok),medium=0 / high=0
import { finishedCarryPaths, finishedCarryPose, auditSummary, auditTransports } from '../src/simulation/world-model.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

console.log('T-152 成品转运 纯函数冒烟');
console.log('---');

// ① 路径形状
const fp = finishedCarryPaths(SIM);
ok(fp.INSULATING.length === 4, 'INSULATING 成品转运路径 4 折点');
ok(fp.LAMINATING.length === 4, 'LAMINATING 成品转运路径 4 折点');
ok(Math.abs(fp.INSULATING[0].x - SIM.lines.anchors.glue.x) < 1e-6, 'IG 起点 = 打胶机 x');
ok(Math.abs(fp.LAMINATING[0].x - SIM.lines.anchors.autoclave.x) < 1e-6, 'LAM 起点 = 高压釜 x');
const fin = SIM.lines.poseRegions.FINISHED;
ok(Math.abs(fp.INSULATING[3].x - fin.x) < 1e-6 && Math.abs(fp.INSULATING[3].z - fin.z) < 1e-6, 'IG 终点 = 成品区(x,z)');
const aisleZ = SIM.agv.route[0].z;
ok(Math.abs(fp.INSULATING[2].z - aisleZ) < 1e-6, 'IG 中段沿南主干道 z(AGV-01 巡航道)');
ok(Math.abs(fp.LAMINATING[2].z - aisleZ) < 1e-6, 'LAM 中段沿南主干道 z');

// ② 位姿连续(无瞬移)
const pose0 = finishedCarryPose('INSULATING', 0, SIM);
ok(pose0 && pose0.phase === 'agv-carry', 't=0 phase=agv-carry');
ok(Math.abs(pose0.x - fp.INSULATING[0].x) < 1e-6 && Math.abs(pose0.z - fp.INSULATING[0].z) < 1e-6, 't=0 位姿=线尾下料点(与线体末站衔接,无瞬移)');
let total = 0;
for (let i = 0; i < fp.INSULATING.length - 1; i++) total += Math.hypot(fp.INSULATING[i + 1].x - fp.INSULATING[i].x, fp.INSULATING[i + 1].z - fp.INSULATING[i].z);
const dur = total / SIM.agv.speed;
const poseMid = finishedCarryPose('INSULATING', dur / 2, SIM);
ok(poseMid.phase === 'agv-carry' && poseMid.progress > 0.4 && poseMid.progress < 0.6, '中段 agv-carry 且进度≈0.5');
const poseEnd = finishedCarryPose('INSULATING', dur + 5, SIM);
ok(poseEnd.phase === 'finished-park', 't>dur phase=finished-park(已入库)');
ok(Math.abs(poseEnd.x - fp.INSULATING[3].x) < 1e-6 && Math.abs(poseEnd.z - fp.INSULATING[3].z) < 1e-6, 'park 位姿=成品区(不跳变)');
ok(Math.abs(pose0.y - poseEnd.y) < 1e-6, 'y 全程恒定(玻璃贴承载面)');

// 密集采样相邻间距有界(无瞬移)
let maxStep = 0, prev = null;
for (let t = 0; t <= dur; t += dur / 50) {
  const p = finishedCarryPose('LAMINATING', t, SIM);
  if (prev) maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.z - prev.z));
  prev = p;
}
ok(maxStep < (total / 50) * 1.5 + 1e-6, `LAM 密集采样相邻间距有界(无瞬移, maxStep=${maxStep.toFixed(2)}m)`);

// ③ 审计:FINISHED 迁移已非 teleport
const aud = auditTransports(SIM);
const finAud = aud.filter((a) => a.to === 'FINISHED');
ok(finAud.length === 2, `存在 2 条 FINISHED 迁移(IG/LAM),实际 ${finAud.length}`);
ok(finAud.every((a) => a.transport === 'agv' && a.severity === 'ok'), 'FINISHED 迁移全部 agv(ok),不再是 teleport(medium)');
const sum = auditSummary(SIM);
ok(sum.high === 0, `审计 high(悬空)=0,实际 ${sum.high}`);
ok(sum.medium === 0, `审计 medium(瞬移)=0,实际 ${sum.medium}`);
console.log('  审计:', sum.lines[0]);

console.log('---');
console.log(`T-152 冒烟:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
