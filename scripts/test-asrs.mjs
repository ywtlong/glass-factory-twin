// 堆垛机存取货动作冒烟测试(T-043):纯逻辑模块 asrs-anim.js 的单元验证
// 用法:node scripts/test-asrs.mjs(node 直接跑,零 THREE 依赖)
// 覆盖:① 货位几何(列中心 X/托盘底高/有货判定确定性)
//      ② 伸入位载货台高(level 1..4 在可升降范围内)
//      ③ 初始状态(巷道中心待命、空叉、首任务 retrieve)
//      ④ 任务推进(update 后位姿变化/任务交替/carry 托起放下翻转)
//      ⑤ 任务序列(货位不重复、占用翻转、南/北排轮换)
//      ⑥ 数值稳健(长跑无 NaN、位姿范围、时长合理性)
import { StackerOp, binFilled, colXOf, trayBottom, liftExtendY } from '../src/simulation/asrs-anim.js';
import { ASRS } from '../src/config/equipment-config.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const cfg = { rack: ASRS.rack, stacker: ASRS.stacker, conveyor: ASRS.conveyor, sim: SIM.asrs };
const r = cfg.rack;
const st = cfg.stacker;

console.log('① 货位几何(与 asrs-warehouse.js 静态建模一致)');
// T-136 西迁 + 截短:ASRS rack.len 60→20, cols 12→4 → colXOf 中心 X 范围 -7.5..7.5
ok(near(colXOf(0, r), -7.5), `列 0 中心 X = -7.5(T-136 截短后,实 ${colXOf(0, r)})`);
ok(near(colXOf(3, r), 7.5), `列 3 中心 X = +7.5(T-136 截短后,实 ${colXOf(3, r)})`);
ok(near(trayBottom(0, r), 0.36), `层 0 托盘底 = 0.36(实 ${trayBottom(0, r)})`);
ok(near(trayBottom(1, r), 1.66), `层 1 托盘底 = 1.66(实 ${trayBottom(1, r)})`);
ok(near(trayBottom(4, r), 5.56), `层 4 托盘底 = 5.56(实 ${trayBottom(4, r)})`);
{
  const filled = [];
  for (let c = 0; c < r.cols; c++) for (let l = 0; l < r.levels; l++) filled.push(binFilled(c, l, r.fillRatio));
  ok(filled.filter(Boolean).length >= 8 && filled.filter(Boolean).length <= 18, `有货货位数 ${filled.filter(Boolean).length}/20 合理(T-136 4 列 × 5 层,填充率 0.7 高密度)`);
  ok(binFilled(3, 2, r.fillRatio) === binFilled(3, 2, r.fillRatio), '有货判定确定性(同参同结果)');
}
ok(st.fork.faceH > 0.2 && st.fork.faceH < 0.3, `faceH = ${st.fork.faceH} 合理(叉面局部高 + 间隙)`);

console.log('② 伸入位载货台高(level 1..4 在可升降范围 [baseY, baseY+liftMax])');
for (let l = 1; l <= 4; l++) {
  const y = liftExtendY(l, cfg);
  ok(y >= st.baseY && y <= st.baseY + st.liftMax, `层 ${l} 伸入位 y=${y.toFixed(3)} 在 [${st.baseY}, ${st.baseY + st.liftMax}] 内`);
}

console.log('③ 初始状态(巷道中心待命、空叉、首任务 retrieve)');
{
  const op = new StackerOp(cfg);
  const s0 = op.update(0);
  ok(s0.mode === 'retrieve', `首任务 = retrieve(实 ${s0.mode})`);
  ok(near(s0.x, 0) && near(s0.y, st.baseY) && near(s0.z, 0), `初始位姿 (0, ${st.baseY}, 0)(实 ${s0.x},${s0.y},${s0.z})`);
  ok(s0.carry === false, '初始空叉 carry=false');
  ok(s0.action === 'walk', `初始动作 = walk(实 ${s0.action})`);
  ok(s0.side === 1, `首任务南排 side=+1(实 ${s0.side})`);
}

console.log('④ 任务推进(update 推进/任务交替/carry 翻转)');
{
  const op = new StackerOp(cfg);
  const s1 = op.update(0.1);
  ok(Math.abs(s1.x) > 0.001 || s1.action !== 'walk', 'update(0.1) 后行走推进(x 变化或动作变化)');
  // 推进至第 1 个 retrieve 任务完成(按 taskCount 驱动,不依赖首任务列号硬编码假设,
  // 适配填充率变化导致的首任务列/层变化;落点 = retrieve 收尾 dwell,叉已缩回 z=0、carry=true)
  let snap = null;
  let guard = 0;
  while (op.taskCount < 1 && guard < 20000) { snap = op.update(0.05); guard += 1; }
  ok(snap.taskCount === 1, `第 1 任务完成 taskCount=1(实 ${snap.taskCount})`);
  ok(snap.mode === 'store', `第 2 任务 = store(实 ${snap.mode})`);
  ok(snap.carry === true, 'retrieve 取货后 carry=true(货箱在叉上)');
  ok(Math.abs(snap.z) < 0.05, '取货后叉缩回 z=0(叉已回位,未伸向货架)');
  // 推进完成 store 任务(同样按 taskCount 驱动,摆脱硬编码时长假设)
  guard = 0;
  while (op.taskCount < 2 && guard < 20000) { snap = op.update(0.5); guard += 1; }
  ok(snap.taskCount === 2, `第 2 任务完成 taskCount=2(实 ${snap.taskCount})`);
  ok(snap.mode === 'retrieve', `第 3 任务回到 retrieve(实 ${snap.mode})`);
  ok(snap.carry === false, 'store 放货后 carry=false(空叉)');
}

console.log('⑤ 任务序列(交替、取必满放必空、与静态货箱视觉一致)');
{
  const op = new StackerOp(cfg);
  const tasks = [];
  let cur = op.update(0); // 当前任务(首任务 = retrieve)
  for (let i = 0; i < 40; i++) {
    tasks.push({ mode: cur.mode, col: cur.col, level: cur.level }); // 记录当前任务
    const target = op.taskCount + 1; // 推进到该任务完成
    let guard = 0;
    while (op.taskCount < target && guard < 20000) {
      cur = op.update(2);
      guard += 1;
    }
    // 任务已完成,cur 已是下一任务快照
  }
  // 交替性:retrieve / store 严格交替
  let alt = true;
  for (let i = 1; i < tasks.length; i++) if (tasks[i].mode === tasks[i - 1].mode) alt = false;
  ok(alt, '任务 retrieve/store 严格交替(40 任务)');
  // 状态自洽:重放逻辑占用表(初始 = binFilled 快照),每个 retrieve 的货位必须"满"
  // (与 asrs-warehouse.js 静态货箱视觉一致,取货动作"有货可取")、每个 store 的货位
  // 必须"空"(放货不叠影);操作后翻转 —— 验证取/放位语义与视觉占位严格对应
  const simFilled = [];
  for (let c = 0; c < r.cols; c++) {
    const row = [];
    for (let l = 0; l < r.levels; l++) row.push(binFilled(c, l, r.fillRatio));
    simFilled.push(row);
  }
  let selfConsistent = true;
  for (const t of tasks) {
    if (t.mode === 'retrieve') {
      if (!simFilled[t.col][t.level]) selfConsistent = false; // 取货源必须满
      simFilled[t.col][t.level] = false;
    } else {
      if (simFilled[t.col][t.level]) selfConsistent = false; // 放货目标必须空
      simFilled[t.col][t.level] = true;
    }
  }
  ok(selfConsistent, '取/放货位与逻辑占用自洽(取必满、放必空,40 任务)');
  ok(tasks[0].mode === 'retrieve' && binFilled(tasks[0].col, tasks[0].level, r.fillRatio),
    `首任务 retrieve 源货位 ${tasks[0].col}-${tasks[0].level} 静态有货(与视觉货箱一致)`);
}

console.log('⑥ 数值稳健(长跑无 NaN、位姿范围)');
{
  const op = new StackerOp(cfg);
  let bad = false;
  let minX = 1e9; let maxX = -1e9; let minY = 1e9; let maxY = -1e9; let minZ = 1e9; let maxZ = -1e9;
  for (let i = 0; i < 4000; i++) {
    const s = op.update(0.5);
    if (![s.x, s.y, s.z, s.col, s.level].every(Number.isFinite)) bad = true;
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
  }
  ok(!bad, '2000s 仿真(4000 帧)无 NaN');
  ok(minX >= -st.travel - 1e-6 && maxX <= st.travel + 1e-6, `行走范围 [${minX.toFixed(1)}, ${maxX.toFixed(1)}] ⊆ ±${st.travel}`);
  ok(minY >= st.baseY - 1e-6 && maxY <= st.baseY + st.liftMax + 1e-6, `升降范围 [${minY.toFixed(2)}, ${maxY.toFixed(2)}] ⊆ [${st.baseY}, ${st.baseY + st.liftMax}]`);
  ok(minZ >= -st.fork.reach - 1e-6 && maxZ <= st.fork.reach + 1e-6, `货叉伸缩 [${minZ.toFixed(2)}, ${maxZ.toFixed(2)}] ⊆ ±${st.fork.reach}`);
  ok(op.taskCount > 40, `长跑完成 ${op.taskCount} 个存取任务(>40)`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
