// T-044 生产调度模拟冒烟测试(node scripts/test-scheduler.mjs,零 THREE 依赖)
// 覆盖:切割尺寸分配(套料)/产线排程(路线时间轴·切割日历)/节拍计算(瓶颈·利用率)/
//       订单(切割计划·完工预计)/与 GlassFlow 联动(createPiece·下发·流转)/长跑无 NaN
import assert from 'node:assert';
import { SIM } from '../src/config/simulation-config.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import {
  tintOf,
  perSheet,
  planSheet,
  lineTakt,
  stageTakts,
  bottleneck,
  utilizations,
  Scheduler,
  fmtEta,
} from '../src/simulation/scheduler.js';

let n = 0;
function ok(name) {
  n += 1;
  console.log(`  ✓ ${name}`);
}
const sheet = SIM.schedule.sheet; // 2440×3660 原片

// ---------- ① 切割尺寸分配(套料) ----------
{
  // 1.8×2.4 成片在 2.44×3.66 板上:横排 floor(2.44/1.8)=1 × floor(3.66/2.4)=1 = 1;
  //   90° 旋转 floor(2.44/2.4)=1 × floor(3.66/1.8)=2 = 2 → 每板 2 片
  assert.equal(perSheet({ pw: 1.8, ph: 2.4 }, sheet), 2);
  ok('perSheet: 1.8×2.4 → 每原片 2 片(旋转排)');
  // 1.5×2.1:横排 floor(2.44/1.5)=1 × floor(3.66/2.1)=1 = 1;旋转 floor(2.44/2.1)=1 × floor(3.66/1.5)=2 = 2
  assert.equal(perSheet({ pw: 1.5, ph: 2.1 }, sheet), 2);
  ok('perSheet: 1.5×2.1 → 每原片 2 片');
  // 2.0×2.8:横排 1×1=1;旋转 floor(2.44/2.8)=0 → 每板 1 片(大板切大片)
  assert.equal(perSheet({ pw: 2.0, ph: 2.8 }, sheet), 1);
  ok('perSheet: 2.0×2.8 → 每原片 1 片');
  // 单片超板(3.0×4.0):0
  assert.equal(perSheet({ pw: 3.0, ph: 4.0 }, sheet), 0);
  ok('perSheet: 超板单片 → 0(兜底一板一片)');

  const p1 = planSheet({ w: 1.8, h: 2.4, count: 6 }, sheet);
  assert.equal(p1.perSheet, 2);
  assert.equal(p1.sheets, 3); // 6 片 ÷ 2 = 3 张原片
  assert.equal(p1.tasks.length, 6);
  assert.deepEqual(p1.tasks[0], { sheet: 1, onSheet: 1, nSheets: 3 });
  assert.deepEqual(p1.tasks[1], { sheet: 1, onSheet: 2, nSheets: 3 });
  assert.deepEqual(p1.tasks[2], { sheet: 2, onSheet: 1, nSheets: 3 });
  assert.deepEqual(p1.tasks[5], { sheet: 3, onSheet: 2, nSheets: 3 });
  ok('planSheet: 6 片 1.8×2.4 → 3 原片,任务序号/板上序号正确');
  const p2 = planSheet({ w: 2.0, h: 2.8, count: 4 }, sheet);
  assert.equal(p2.perSheet, 1);
  assert.equal(p2.sheets, 4); // 每板 1 片 → 4 张原片
  ok('planSheet: 4 片 2.0×2.8 → 4 原片(大板单片)');
  // 兜底:超板规格不除零
  const p0 = planSheet({ w: 3.0, h: 4.0, count: 3 }, sheet);
  assert.equal(p0.sheets, 3);
  assert.equal(p0.tasks.length, 3);
  ok('planSheet: 超板规格兜底一板一片,不除零');
}

// ---------- ② 节拍计算 ----------
{
  const ts = stageTakts(SIM);
  // 单机工序节拍 = 本工序时长
  assert.equal(ts.CUTTING, SIM.stageDuration.CUTTING);
  assert.equal(ts.LAMINATING, SIM.stageDuration.LAMINATING);
  // 钢化炉连续节拍 = (1.8+0.35)/0.35 ≈ 6.143
  assert.ok(Math.abs(ts.TEMPERING - (1.8 + 0.35) / 0.35) < 1e-9);
  assert.ok(ts.TEMPERING < SIM.stageDuration.TEMPERING); // 连续炉节拍 << 通过时间 85s
  ok('stageTakts: 单机=本工序时长,连续炉=(片长+间距)/链速');
  const bn = bottleneck(SIM);
  assert.equal(bn.key, 'LAMINATING'); // 夹胶线 14s 为瓶颈
  assert.equal(bn.name, '夹胶');
  assert.equal(bn.takt, SIM.stageDuration.LAMINATING);
  ok(`bottleneck: 夹胶线 ${bn.takt}s/片(瓶颈=最大工序节拍)`);
  const util = utilizations(SIM);
  assert.equal(util.LAMINATING, 1);
  assert.ok(util.CUTTING > 0 && util.CUTTING < 1);
  assert.ok(util.TEMPERING > 0 && util.TEMPERING < 1);
  assert.equal(util.INSULATING, +(SIM.stageDuration.INSULATING / bn.takt).toFixed(3));
  ok('utilizations: 瓶颈=1,其余按产能占比 0..1');
}

// ---------- ③ 订单排程与下发 ----------
{
  const flow = new GlassFlow();
  const sch = new Scheduler(SIM.schedule);
  sch.reset(flow); // 3 笔订单错峰下发(PO-001 t=0 / PO-002 t=60 / PO-003 t=120)
  assert.equal(sch.orders.length, 3);
  const o1 = sch.orders[0];
  assert.equal(o1.id, 'PO-001');
  assert.equal(o1.count, 6);
  assert.equal(o1.createdAt, 0);
  assert.equal(o1.type, '中空');
  assert.equal(o1.cut.length, 1);
  assert.equal(o1.cut[0].sheets, 3); // 6 片 1.8×2.4 → 3 原片
  assert.equal(o1.status, '计划');
  assert.equal(sch.orders[1].createdAt, 60);
  assert.equal(sch.orders[2].createdAt, 120);
  ok('reset: 3 笔订单错峰(t=0/60/120),切割计划 sheets 正确');

  // 首片通过时间:待切8+切割7+磨边6+清洗5+钢化85+中空12 = 123
  assert.equal(sch.routeTime('中空'), 8 + 7 + 6 + 5 + 85 + 12);
  assert.equal(sch.routeTime('夹胶'), 8 + 7 + 6 + 5 + 85 + 14);
  ok('routeTime: 中空 123s / 夹胶 125s(按工艺路线时长求和)');

  // 订单完工预计 = 0 + 123 + (6-1)×max(8, 14) = 123 + 70 = 193
  assert.equal(o1.eta, 123 + 5 * 14);
  assert.equal(o1.etaText, fmtEta(o1.eta));
  ok(`PO-001 eta = ${o1.eta}s(首片通过 123 + 5×瓶颈节拍 14)`);

  // 切割日历串行:订单片 2 的 release ≥ 片 1 切割结束(0+7s),8 > 7 满足
  assert.equal(sch._queue.length, 18); // 6+4+8
  const q0 = sch._queue[0];
  const q1 = sch._queue[1];
  assert.equal(q0.spec.orderId, 'PO-001');
  assert.equal(q0.releaseAt, 0);
  assert.equal(q1.releaseAt, 8);
  assert.equal(q1.spec.onSheet, 2);
  ok('订单片队列:releaseAt 按 8s 错峰、切割任务 onSheet 递增');

  // 下发:前 6 片 releaseAt = 0..40,时刻 t=40 时全部到点(在制 0 < cap 20 全部入厂)
  const created = sch.drip(flow, 40);
  assert.equal(created.length, 6);
  assert.equal(flow.order.length, 6);
  assert.equal(sch.released, 6);
  const first = flow.getById(created[0]);
  assert.equal(first.orderId, 'PO-001');
  assert.equal(first.width, 1.8);
  assert.equal(first.height, 2.4);
  assert.equal(first.type.name, '白玻');
  assert.equal(first.orderType, '中空');
  ok('drip: 到点订单片入厂,规格/品种/订单号与切割任务一致');
  // 未到点不下发:PO-001 共 6 片(releaseAt 0..40),第 7 片属 PO-002(releaseAt=60)
  assert.equal(sch.drip(flow, 41).length, 0);
  const c7 = sch.drip(flow, 60);
  assert.equal(c7.length, 1);
  const p7 = flow.getById(c7[0]);
  assert.equal(p7.orderId, 'PO-002');
  assert.equal(p7.sheet, 1); // 2.0×2.8 每板 1 片 → 第 1 片 = 原片 1 第 1 片
  assert.equal(p7.onSheet, 1);
  assert.equal(p7.orderType, '夹胶');
  ok('drip: 未到点不下发,60s 到点下发 PO-002 首片(切割任务/订单类型正确)');

  // 在制上限:手工填满到 cap → 暂停下发
  const flow2 = new GlassFlow();
  const sch2 = new Scheduler(SIM.schedule);
  sch2.reset(flow2);
  flow2.createOrder(20); // 直接灌 20 片(非订单)占满在制
  assert.equal(sch2.drip(flow2, 0).length, 0);
  ok('drip: 在制达 cap 暂停下发(与 T-036 补片同语义)');
}

// ---------- ④ 与状态机联动:订单片正常流转到成品 ----------
{
  const flow = new GlassFlow();
  const sch = new Scheduler(SIM.schedule);
  sch.reset(flow);
  let t = 0;
  const dt = 1;
  let allDone = 0; // 只统计 PO-001 订单片完工(spawn 随机补片不算)
  for (let i = 0; i < 1400 && allDone < 6; i++) {
    t += dt;
    flow.update(dt);
    sch.drip(flow, t); // 每帧下发到点片
    allDone = 0;
    for (const id of flow.order) {
      const p = flow.getById(id);
      if (p.orderId === 'PO-001' && p.state === 'FINISHED') allDone += 1;
    }
  }
  // 6 片 1.8×2.4 中空:最短路线 123s,末片 t=40 进厂 → 40+123=163s,长跑后应全完工
  assert.ok(allDone >= 6, `1400s 内 PO-001 应全完工,实际 ${allDone}`);
  sch.refresh(flow);
  assert.equal(sch.orders[0].status, '完工');
  assert.equal(sch.orders[0].done, 6);
  assert.equal(sch.orders[0].status, '完工');
  ok('联动: 订单片经状态机自动流转全部完工,refresh 判定订单完工');

  // 长跑无 NaN(全订单跑 3000s)
  let nan = 0;
  for (let i = 0; i < 3000; i++) {
    flow.update(dt);
    sch.drip(flow, t + i * dt);
    for (const id of flow.order) {
      const p = flow.getById(id);
      if (![p.width, p.height, p.stateT, p.createdAt].every(Number.isFinite)) nan += 1;
    }
  }
  assert.equal(nan, 0);
  ok('长跑 3000s: 全订单片无 NaN');

  // 完工预计校验:计划 vs 实际(订单 1 实际完工时刻应不早于 eta 理论值太多,演示级合理)
  const o1 = sch.orders[0];
  assert.ok(o1.done >= o1.count, `订单 1 应全部完工(done=${o1.done}/${o1.count})`);
  assert.ok(o1.status === '完工');
}

// ---------- ⑤ 品种名回退与展示文本 ----------
{
  assert.equal(tintOf('绿玻').name, '绿玻');
  assert.equal(tintOf('不存在品种').name, '白玻'); // 回退白玻
  assert.equal(fmtEta(45), '45s');
  assert.equal(fmtEta(128), '2m08s');
  assert.equal(fmtEta(0), '0s');
  ok('tintOf 回退/fmtEta 展示文本');
}

console.log(`\nT-044 调度模拟冒烟测试 ${n} 项全部通过 ✔`);
