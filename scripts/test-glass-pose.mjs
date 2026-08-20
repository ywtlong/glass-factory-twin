// T-135 冒烟测试:连续世界位姿接口(getWorldPose / linePose)
// 验证:① linePose 站间连续(无瞬移、无 NaN);② getWorldPose 覆盖全状态且
//   连续;③ 每片玻璃按 ID 可查连续坐标(真实 MES 接入基础)。
// 运行:node scripts/test-glass-pose.mjs  (零依赖,node 直接跑)
import { SIM } from '../src/config/simulation-config.js';
import { linePose } from '../src/simulation/line-anim.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { ConveyorSim } from '../src/simulation/conveyor.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.error('  ✗ FAIL:', m); } };

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// ---------- 1. linePose:中空线连续性与时序 ----------
console.log('[1] linePose INSULATING 连续性与时序');
{
  const L = SIM.lines;
  const a0 = linePose('INSULATING', 0, SIM);        // 上料滑移起点
  const a1 = linePose('INSULATING', L.slide, SIM);  // 到达 igpress
  const ig = linePose('INSULATING', 2, SIM);        // igpress 加工中
  const tr = linePose('INSULATING', 5.7, SIM);      // 站间滑移(igpress→glue,途中)
  const gl = linePose('INSULATING', 8, SIM);        // glue 加工中
  const hd = linePose('INSULATING', 30, SIM);       // 末站之后保持(停在 glue,progress=1)

  ok(a0.phase === 'arrive', 't=0 应为 arrive(上料滑移)');
  ok(a1.phase === 'dwell' && a1.station === 'igpress', 't=slide 应到达 igpress(dwell)');
  ok(ig.station === 'igpress' && ig.phase === 'dwell', 't=2 在 igpress 加工');
  ok(tr.phase === 'travel', 't=5.7 处于站间滑移(travel,无瞬移)');
  // 站间滑移中途:坐标严格介于 igpress 与 glue 锚之间(连续过渡,无跳变)
  ok(tr.x > L.anchors.igpress.x && tr.x < L.anchors.glue.x, 't=5.7 坐标介于 igpress↔glue(滑移途中)');
  ok(gl.station === 'glue' && gl.phase === 'dwell', 't=8 在 glue 加工(已到达)');
  ok(hd.station === 'glue' && hd.progress === 1, 't=30 末站停在 glue(progress=1,等待 FINISHED)');

  // 连续性:无 NaN、坐标有限、上料起点在 temperExit、终点在 glue
  for (const p of [a0, a1, ig, tr, gl, hd]) {
    ok(finite(p.x) && finite(p.z) && finite(p.y), `linePose 坐标有限 (${p.phase})`);
  }
  ok(Math.abs(a0.x - L.temperExit.x) < 1e-6 && Math.abs(a0.z - L.temperExit.z) < 1e-6, '上料起点 = temperExit');
  ok(Math.abs(hd.x - L.anchors.glue.x) < 1e-6 && Math.abs(hd.z - L.anchors.glue.z) < 1e-6, '保持点 = glue 锚');

  // 采样密集时间序列,断言全程坐标连续(相邻帧位移有限、无跳变)
  let prev = null, maxJump = 0;
  for (let t = 0; t <= 12; t += 0.05) {
    const p = linePose('INSULATING', t, SIM);
    if (prev) maxJump = Math.max(maxJump, Math.hypot(p.x - prev.x, p.z - prev.z));
    prev = p;
  }
  ok(maxJump < 3.0, `INSULATING 全程最大单帧跳变 ${maxJump.toFixed(3)}m < 3m(无瞬移)`);
}

// ---------- 2. linePose:夹胶线连续性与途经站(lamwash/autoclave) ----------
console.log('[2] linePose LAMINATING 连续性与途经站');
{
  const L = SIM.lines;
  const arr = linePose('LAMINATING', 0, SIM);
  const wash = linePose('LAMINATING', 1.0, SIM);    // 过 lamwash 后接近 lamroom
  const room = linePose('LAMINATING', 3, SIM);      // lamroom 加工
  const vac = linePose('LAMINATING', 10, SIM);      // vacpress 加工
  ok(arr.phase === 'arrive', 'LAM t=0 arrive');
  ok(wash.station === 'lamroom' || wash.phase === 'travel', 'LAM t=1 已进入/接近 lamroom(过 lamwash)');
  ok(room.station === 'lamroom', 'LAM t=3 在 lamroom');
  ok(vac.station === 'vacpress', 'LAM t=10 在 vacpress');
  for (const p of [arr, wash, room, vac]) ok(finite(p.x) && finite(p.z), 'LAM 坐标有限');

  let prev = null, maxJump = 0;
  for (let t = 0; t <= 14; t += 0.05) {
    const p = linePose('LAMINATING', t, SIM);
    if (prev) maxJump = Math.max(maxJump, Math.hypot(p.x - prev.x, p.z - prev.z));
    prev = p;
  }
  ok(maxJump < 3.0, `LAMINATING 全程最大单帧跳变 ${maxJump.toFixed(3)}m < 3m(无瞬移)`);
}

// ---------- 3. getWorldPose:每片玻璃按 ID 连续可追溯(全状态覆盖) ----------
console.log('[3] getWorldPose 全状态覆盖 + 连续');
{
  const flow = new GlassFlow();
  const conveyor = new ConveyorSim({ scene: { add() {}, remove() {} }, cfg: SIM.conveyor, flow, sim: SIM });

  const pIns = flow.createPiece({ orderType: '中空' });
  pIns.state = 'INSULATING'; pIns.stateT = 2; // 强制置于 igpress
  const pLam = flow.createPiece({ orderType: '夹胶' });
  pLam.state = 'LAMINATING'; pLam.stateT = 3; // 置于 lamroom
  const pFin = flow.createPiece({ orderType: '中空' });
  pFin.state = 'FINISHED'; pFin.stateT = 0;
  const pPend = flow.createPiece({ orderType: '夹胶' });
  pPend.state = 'PENDING_CUT'; pPend.stateT = 1;

  const pi = conveyor.getWorldPose(pIns.id);
  const pl = conveyor.getWorldPose(pLam.id);
  const pf = conveyor.getWorldPose(pFin.id);
  const pp = conveyor.getWorldPose(pPend.id);

  ok(pi && pi.state === 'INSULATING' && pi.station === 'igpress', 'IGU 玻璃 pose 落在 igpress');
  ok(pi.continuous === true && finite(pi.x) && finite(pi.z), 'IGU pose 连续且坐标有限');
  ok(pl && pl.state === 'LAMINATING' && pl.station === 'lamroom', 'LAM 玻璃 pose 落在 lamroom');
  ok(pf && pf.state === 'FINISHED' && pf.continuous === true && (pf.phase === 'agv-carry' || pf.phase === 'finished-park'), 'FINISHED pose 为 AGV 连续承运(消除瞬移,T-152)');
  ok(pp && pp.state === 'PENDING_CUT' && pp.phase === 'region', 'PENDING_CUT pose 为区域锚');

  // allPoses 全量 + byId 一致性
  const all = conveyor.allPoses();
  ok(all.length === flow.order.length, `allPoses 数量 = 在制数(${flow.order.length})`);
  ok(all.every((q) => q.continuous === true && finite(q.x) && finite(q.z)), 'allPoses 全部连续且有限');

  // byId 查找接口
  const byId = conveyor.getWorldPose(pIns.id);
  ok(byId && byId.id === pIns.id, '按 ID 查询返回该玻璃');

  // 真实数据接入语义:同 ID 不同 stateT → 不同连续坐标(可连续追踪)
  pIns.stateT = 6;
  const pi2 = conveyor.getWorldPose(pIns.id);
  ok(Math.abs(pi2.x - pi.x) > 0.01 || Math.abs(pi2.z - pi.z) > 0.01, '同 ID 推进 stateT 坐标变化(可连续追踪)');
}

console.log(`\nT-135 冒烟结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
