// T-051 订单看板冒烟测试(node scripts/test-order-board.mjs)
// 覆盖:空看板 / 计划订单倒计时 / 生产中按期 / 紧张(剩余不足按瓶颈节拍完工)/
//      超期(交期已过未完工)/ 完工 / 当前工序派生(主工序 + 在途合并)/
//      fmtCountdown 边界 / 与真实 Scheduler+GlassFlow 联测 / 防御性输入
import { OrderBoard, fmtCountdown } from '../src/data/order-board.js';
import { SIM } from '../src/config/simulation-config.js';
import { Scheduler, bottleneck } from '../src/simulation/scheduler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const sim = new OrderBoard(SIM);
const TAKT = bottleneck(SIM).takt; // 瓶颈节拍(紧张判定分母,≈14s)

// 构造假状态机(与 GlassFlow 同构:pieces Map / order 数组 / time)
// pieces: { 玻璃ID: { orderId, state } }
function fakeFlow(pieces = {}, time = 0) {
  const map = new Map();
  for (const [id, p] of Object.entries(pieces)) map.set(id, { orderId: p.orderId, state: p.state });
  return { pieces: map, order: Object.keys(pieces), time };
}
// 构造假订单(与 Scheduler.placeOrder 返回同构)
function mkOrder(over = {}) {
  return Object.assign(
    { id: 'PO-001', customer: '测试客户', type: '中空', count: 6, done: 0, status: '计划', eta: 320, etaText: '5m20s' },
    over
  );
}

console.log('① 空看板:无订单 → 汇总归零');
let s = sim.snapshot({ orders: [], flow: fakeFlow(), now: 0 });
ok(s.total === 0 && s.rows.length === 0, `total 0(实际 ${s.total})`);
ok(s.planned === 0 && s.inProd === 0 && s.doneOrders === 0, `汇总字段全 0`);

console.log('② 计划订单:交期倒计时 = eta − now,状态灯 = 计划(灰)');
s = sim.snapshot({ orders: [mkOrder()], flow: fakeFlow(), now: 0 });
const r0 = s.rows[0];
ok(near(r0.remain, 320, 1e-6), `倒计时 = 320s(实际 ${r0.remain})`);
ok(r0.remainText === '05:20', `倒计时文本 "05:20"(实际 ${r0.remainText})`);
ok(r0.lamp === 'plan' && r0.lampText === '计划', `未下发 → 计划灰(实际 ${r0.lamp})`);
ok(r0.stageText === '待进厂', `无在制 → 待进厂(实际 ${r0.stageText})`);
ok(near(r0.progress, 0, 1e-3), `进度 0(实际 ${r0.progress})`);

console.log('③ 生产中按期:有在制/已完工 → 蓝,倒计时递减');
s = sim.snapshot({ orders: [mkOrder({ status: '生产中', done: 1 })], flow: fakeFlow({ g1: { orderId: 'PO-001', state: 'TEMPERING' } }), now: 120 });
const r1 = s.rows[0];
ok(r1.lamp === 'prod' && r1.lampText === '生产中', `有在制 → 生产中蓝(实际 ${r1.lamp})`);
ok(near(r1.remain, 200, 1e-6), `倒计时 = 320−120 = 200s(实际 ${r1.remain})`);
ok(near(r1.progress, 1 / 6, 1e-3), `进度 = 1/6(实际 ${r1.progress})`);
ok(r1.stageText === '钢化 1 片', `当前工序 = 钢化(实际 "${r1.stageText}")`);
ok(r1.inWip === 1, `在制片数 1(实际 ${r1.inWip})`);

console.log('④ 多工序在途:主工序 + 其余合并');
s = sim.snapshot({
  orders: [mkOrder({ status: '生产中', done: 0 })],
  flow: fakeFlow({ g1: { orderId: 'PO-001', state: 'TEMPERING' }, g2: { orderId: 'PO-001', state: 'TEMPERING' }, g3: { orderId: 'PO-001', state: 'CUTTING' } }),
  now: 0,
});
const r2 = s.rows[0];
ok(r2.stageText === '钢化 2 片 · 另 1 片在途', `主工序钢化 2 + 在途合并(实际 "${r2.stageText}")`);

console.log('⑤ 紧张:剩余时间不足按瓶颈节拍完工 → 橙');
const tightOrder = mkOrder({ eta: 50, status: '生产中', done: 0 }); // 剩 6×14=84s 产能,只剩 50s
s = sim.snapshot({ orders: [tightOrder], flow: fakeFlow({ g1: { orderId: 'PO-001', state: 'EDGING' } }), now: 0, takt: TAKT });
const r3 = s.rows[0];
ok(r3.lamp === 'tight' && r3.lampText === '紧张', `remain 50 < 84 → 紧张橙(实际 ${r3.lamp})`);
ok(r3.overdue === false, `紧张 ≠ 超期`);
// 边界:剩余刚好 = 剩余产能 → 仍紧张(≤)
s = sim.snapshot({ orders: [mkOrder({ eta: 84, status: '生产中', done: 0 })], flow: fakeFlow(), now: 0, takt: TAKT });
ok(s.rows[0].lamp === 'tight', `remain 84 = 6×14 边界 → 紧张(实际 ${s.rows[0].lamp})`);

console.log('⑥ 超期:eta 已过未完工 → 红 + 倒计时封底 0');
s = sim.snapshot({ orders: [mkOrder({ eta: 10, status: '生产中', done: 2 })], flow: fakeFlow(), now: 20 });
const r4 = s.rows[0];
ok(r4.lamp === 'over' && r4.lampText === '超期', `eta 10 < now 20 → 超期红(实际 ${r4.lamp})`);
ok(r4.remain === 0 && r4.remainText === '00:00', `倒计时封底 0(实际 ${r4.remainText})`);
ok(r4.overdue === true, `overdue 标记`);

console.log('⑦ 完工:done = count → 绿 + 已完工');
s = sim.snapshot({ orders: [mkOrder({ status: '完工', done: 6 })], flow: fakeFlow(), now: 999 });
const r5 = s.rows[0];
ok(r5.lamp === 'done' && r5.lampText === '已完工', `完工 → 绿(实际 ${r5.lamp})`);
ok(r5.progress === 1 && r5.remain === 0, `进度 100% + 倒计时 0(实际 ${r5.progress}/${r5.remain})`);
ok(r5.stageText === '已完工', `当前工序 = 已完工(实际 "${r5.stageText}")`);

console.log('⑧ fmtCountdown 边界');
ok(fmtCountdown(0) === '00:00', `0 → "00:00"`);
ok(fmtCountdown(-5) === '00:00', `负数封底 "00:00"`);
ok(fmtCountdown(90) === '01:30', `90 → "01:30"`);
ok(fmtCountdown(3700) === '1:01:40', `3700 → "1:01:40"`);
ok(fmtCountdown(59.6) === '00:59', `小数向下取整`);

console.log('⑨ 与真实 Scheduler 联测:3 笔演示订单模板');
const sched = new Scheduler(SIM.schedule);
sched.reset(); // 3 笔订单错峰排队(PO-001 t=0 / PO-002 t=60 / PO-003 t=120)
const flow = fakeFlow({}, 0);
s = sim.snapshot({ orders: sched.orders, flow, now: 0 });
ok(s.total === 3, `3 笔订单(实际 ${s.total})`);
ok(s.rows[0].id === 'PO-001' && s.rows[1].id === 'PO-002' && s.rows[2].id === 'PO-003', `订单号顺序`);
ok(s.rows.every((r) => r.lamp === 'plan'), `开场全部计划(灰)`);
// PO-001 eta = 下单 0 + 中空通过时间 + 5×max(8,瓶颈14) → 倒计时与 eta 一致
ok(near(s.rows[0].remain, sched.orders[0].eta, 1e-6), `PO-001 倒计时 = eta(${sched.orders[0].eta})`);
ok(s.rows[0].remainText === fmtCountdown(sched.orders[0].eta), `倒计时文本一致`);
// 订单规格透传
ok(s.rows[0].customer === '华东幕墙工程' && s.rows[0].type === '中空' && s.rows[0].count === 6, `规格透传`);
// 时间推进 → 倒计时递减(now 前进 100s)
s = sim.snapshot({ orders: sched.orders, flow, now: 100 });
ok(near(s.rows[0].remain, sched.orders[0].eta - 100, 1e-6), `now 前进 → 倒计时递减(${s.rows[0].remain})`);
// 生产中订单:PO-001 有 3 片在制(钢化 2 + 切割 1)→ 生产蓝 + 当前工序
const flow2 = fakeFlow({ a: { orderId: 'PO-001', state: 'TEMPERING' }, b: { orderId: 'PO-001', state: 'TEMPERING' }, c: { orderId: 'PO-001', state: 'CUTTING' } }, 100);
s = sim.snapshot({ orders: sched.orders, flow: flow2, now: 100 });
ok(s.rows[0].lamp === 'prod', `PO-001 有在制 → 生产蓝(实际 ${s.rows[0].lamp})`);
ok(s.rows[0].stageText === '钢化 2 片 · 另 1 片在途', `PO-001 当前工序(实际 "${s.rows[0].stageText}")`);
ok(s.inProd === 1 && s.planned === 2, `汇总:生产 1 · 计划 2(实际 ${s.inProd}/${s.planned})`);

console.log('⑩ 防御性输入:orders/flow 缺省、count=0 不除零');
s = sim.snapshot(); // 全部缺省
ok(s.total === 0 && s.rows.length === 0, `orders 缺省 → 空看板`);
s = sim.snapshot({ orders: [mkOrder({ count: 0, done: 0, status: '计划' })], flow: null, now: 0 });
ok(Number.isFinite(s.rows[0].progress) && s.rows[0].progress === 0, `count=0 → 进度 0 不除零`);
ok(s.rows[0].stageText === '已完工', `count=0 视为空订单已完工(实际 "${s.rows[0].stageText}")`);
s = sim.snapshot({ orders: [mkOrder()] }); // flow/now 缺省 → now=0
ok(near(s.rows[0].remain, 320, 1e-6), `now 缺省 → 0(实际 ${s.rows[0].remain})`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
