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
  // A2 第 5 轮:中空全线 8 站时序化 —— linePose 时间轴 = arrive 0.6 + Σ(dwell+slide)
  // 站时刻:除膜 0.6~1.8 → 立洗 2.4~3.8 → 灯检 4.4~5.4 → 装配 6.0~7.4 → 丁基胶 8.0~9.2
  //         → 合片压合 9.8~14.6 → 翻转 15.2~16.2 → 打胶 16.8~24.0
  const a0 = linePose('INSULATING', 0, SIM);        // 上料滑移起点
  const a1 = linePose('INSULATING', L.slide, SIM);  // 到达线首除膜机
  const ig = linePose('INSULATING', 12, SIM);       // igpress 加工中(9.8~14.6)
  const tr = linePose('INSULATING', 14.9, SIM);     // 站间滑移(igpress→igflip,途中)
  const gl = linePose('INSULATING', 20, SIM);       // glue 加工中(16.8~24.0)
  const hd = linePose('INSULATING', 30, SIM);       // 末站之后保持(停在 glue,progress=1)

  ok(a0.phase === 'arrive', 't=0 应为 arrive(上料滑移)');
  ok(a1.phase === 'dwell' && a1.station === 'defilm', 't=slide 应到达线首除膜机(dwell)');
  ok(ig.station === 'igpress' && ig.phase === 'dwell', 't=12 在 igpress 加工');
  ok(tr.phase === 'travel', 't=14.9 处于站间滑移(travel,无瞬移)');
  // 站间滑移中途:坐标严格介于 igpress 与 igflip 锚之间(连续过渡,无跳变)
  ok(tr.x > L.anchors.igpress.x && tr.x < L.anchors.igflip.x, 't=14.9 坐标介于 igpress↔igflip(滑移途中)');
  ok(gl.station === 'glue' && gl.phase === 'dwell', 't=20 在 glue 加工(已到达)');
  ok(hd.station === 'glue' && hd.progress === 1, 't=30 末站停在 glue(progress=1,等待 FINISHED)');

  // 连续性:无 NaN、坐标有限、上料起点在 temperExit、终点在 glue
  for (const p of [a0, a1, ig, tr, gl, hd]) {
    ok(finite(p.x) && finite(p.z) && finite(p.y), `linePose 坐标有限 (${p.phase})`);
  }
  // S4 ③:中空线体路径自线首(除膜机)起,上料滑移起点 = 线首站锚(钢化→线首转运由过桥承载)
  ok(Math.abs(a0.x - L.anchors.defilm.x) < 1e-6 && Math.abs(a0.z - L.anchors.defilm.z) < 1e-6,
    `上料起点 = 中空线首除膜机(${L.anchors.defilm.x},${L.anchors.defilm.z})`);
  ok(Math.abs(hd.x - L.anchors.glue.x) < 1e-6 && Math.abs(hd.z - L.anchors.glue.z) < 1e-6, '保持点 = glue 锚');

  // 采样密集时间序列,断言全程坐标连续(相邻帧位移有限、无跳变;全程 24s)
  let prev = null, maxJump = 0;
  for (let t = 0; t <= 24; t += 0.05) {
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
  pIns.state = 'INSULATING'; pIns.stateT = 12; // 强制置于 igpress(9.8~14.6,A2 第 5 轮全线时序)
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

// ---------- 4. A3 第 2 轮:报废片位姿退出产线(报废区锚) ----------
console.log('[4] 报废片 getWorldPose = 报废区(SCRAP 锚,不随链/线滑移)');
{
  const flow = new GlassFlow();
  const conveyor = new ConveyorSim({ scene: { add() {}, remove() {} }, cfg: SIM.conveyor, flow, sim: SIM });
  const SR = SIM.lines.poseRegions.SCRAP;
  ok(SR && Number.isFinite(SR.x) && Number.isFinite(SR.z), `poseRegions.SCRAP 存在且坐标有限(${SR && SR.x},${SR && SR.z})`);

  // 链上报废(TEMPERING 中报废):若无本分支会随链走 → 矛盾
  const a = flow.createPiece({ orderType: '夹胶' });
  a.state = 'TEMPERING'; a.stateT = 30;
  a.scrapped = true; a.scrapReason = '崩边(已钢化,不可返工)';
  const pa = conveyor.getWorldPose(a.id);
  ok(pa && pa.phase === 'scrap', `报废片 phase = 'scrap'(实际 ${pa && pa.phase})`);
  ok(pa.x === SR.x && pa.z === SR.z, `报废片落报废区锚(${pa.x},${pa.z})`);
  ok(pa.progress === 1 && pa.continuous === true, '报废片 progress=1 且连续(终态语义)');
  ok(pa.station === null, '报废片 station = null(不落任何工位)');

  // 链上同步拦截:报废片 update 后**出链**(mesh 隐藏回池,不再随链滑移)——
  // 红队自查抓出的缺口:仅改位姿接口而 mesh 层仍入链 = 双重矛盾
  conveyor.update(0.016);
  ok(!conveyor.entries.has(a.id), '链上报废片 update 后出链(entries 不再登记)');
  const ma = conveyor.meshes.get(a.id);
  ok(!ma || ma.visible === false, '链上报废片 mesh 隐藏或不存在');

  // 线体上报废(INSULATING 中报废):同规则
  const b = flow.createPiece({ orderType: '中空' });
  const bMate = flow.mateOf(b);
  b.state = 'INSULATING'; b.stateT = 10;
  b.scrapped = true;
  if (bMate) { bMate.scrapped = true; }
  const pb = conveyor.getWorldPose(b.id);
  ok(pb && pb.phase === 'scrap' && pb.x === SR.x && pb.z === SR.z, '线体上报废同样落报废区锚');

  // 正常在制片不受影响(回归锚):链上/线体位姿逻辑保持
  const c = flow.createPiece({ orderType: '夹胶' });
  c.state = 'TEMPERING'; c.stateT = 5;
  const pc = conveyor.getWorldPose(c.id);
  ok(pc && pc.phase !== 'scrap', `非报废片 phase 不为 scrap(实际 ${pc && pc.phase})`);
}

console.log(`\nT-135 冒烟结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
