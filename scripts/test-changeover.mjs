// 换型换产测试(U-04):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、换型类型判定(4 类)、换型耗时、交期顺延(eta += dur)、
// 换型状态机(start→active→done)、graceOrders 豁免、事件流、scheduler.holdUntil 锁。
import {
  createChangeoverEngine, normalizeChangeoverOpts, changeoverTypeOf, changeoverDuration,
} from '../src/simulation/changeover-engine.js';
import { Scheduler } from '../src/simulation/scheduler.js';
import { SIM } from '../src/config/simulation-config.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// 订单构造辅助
const mkOrder = (over = {}) => ({
  id: over.id || 'PO-X',
  type: over.type || '中空',
  items: over.items || [{ w: 1.8, h: 2.4, count: 6, tint: '白玻' }],
  eta: over.eta !== undefined ? over.eta : 500,
  etaText: '8m20s',
});

section('配置归一');
{
  const o0 = normalizeChangeoverOpts({});
  assert(o0.enabled === true && o0.graceOrders === 3, '默认配置(enabled/grace 3)');
  assert(o0.param === 120 && o0.sheet === 240 && o0.material === 480, '默认三档耗时');
  const o1 = normalizeChangeoverOpts({ param: 'x', material: 0, graceOrders: 0 });
  assert(o1.param === 120 && o1.material === 0 && o1.graceOrders === 0, '非法 param 回退,合法 material=0/grace=0 生效');
}

section('换型类型判定');
{
  const base = mkOrder({ id: 'A', type: '中空', items: [{ w: 1.8, h: 2.4, count: 6, tint: '白玻' }] });
  assert(changeoverTypeOf(base, mkOrder({ type: '中空', items: [{ w: 1.8, h: 2.4, count: 6, tint: '白玻' }] })) === 'none', '完全相同 → none');
  assert(changeoverTypeOf(base, mkOrder({ type: '中空', items: [{ w: 1.9, h: 2.4, count: 6, tint: '白玻' }] })) === 'param', '同品种规格微差 → param');
  assert(changeoverTypeOf(base, mkOrder({ type: '中空', items: [{ w: 1.8, h: 2.4, count: 6, tint: '绿玻' }] })) === 'sheet', '品种切换 → sheet');
  assert(changeoverTypeOf(base, mkOrder({ type: '夹胶', items: [{ w: 1.8, h: 2.4, count: 6, tint: '白玻' }] })) === 'material', '中空↔夹胶 → material');
  assert(changeoverTypeOf(null, base) === 'none' && changeoverTypeOf(base, null) === 'none', '空订单 → none(防御)');
  assert(changeoverTypeOf(base, mkOrder({ type: '中空', items: [] })) === 'param', 'items 空 → param(防御)');
}

section('换型耗时');
{
  assert(changeoverDuration('none') === 0, 'none → 0s');
  assert(changeoverDuration('param') === 120 && changeoverDuration('sheet') === 240 && changeoverDuration('material') === 480, '默认三档');
  assert(changeoverDuration('material', { material: 300 }) === 300, '覆盖生效');
  assert(changeoverDuration('unknown') === 0, '未知类型 → 0s(防御)');
}

section('交期顺延 + 换型状态机');
{
  const events = [];
  const eng = createChangeoverEngine({
    settings: { enabled: true, graceOrders: 0 }, // 关闭豁免便于测试
    onEvent: (ev) => events.push(ev.kind),
  });
  // 首单无换型
  const o1 = mkOrder({ id: 'PO-001', eta: 500 });
  assert(eng.notifyOrderPlaced(o1, 0) === null, '首单无换型');
  assert(o1.eta === 500, '首单交期不变');
  // 第二单(规格不同)→ param 换型 120s
  const o2 = mkOrder({ id: 'PO-002', type: '中空', items: [{ w: 1.9, h: 2.4, count: 6, tint: '白玻' }], eta: 600 });
  const ev = eng.notifyOrderPlaced(o2, 100);
  assert(!!ev && ev.kind === 'changeover_start' && ev.type === 'param' && ev.dur === 120, '第二单触发 param 换型');
  assert(ev.fromId === 'PO-001' && ev.toId === 'PO-002', '事件含 from/to 订单');
  assert(o2.eta === 720, `换型损失计入交期(600+120),实际 ${o2.eta}`);
  assert(eng.isActive() === true && eng.remaining() === 120, '换型进行中 + 剩余 120s');
  // 推进倒计时
  eng.update(30);
  assert(eng.remaining() === 90, '推进 30s 后剩余 90s');
  eng.update(90);
  assert(eng.isActive() === false && eng.snapshot().completed === 1, '倒计时结束 → done + 解锁');
  assert(events.includes('changeover_done'), '应产生 done 事件');
}

section('graceOrders 豁免(初始订单序列)');
{
  const eng = createChangeoverEngine({ settings: { graceOrders: 3 } });
  const o1 = mkOrder({ id: 'PO-001', type: '中空', items: [{ w: 1.8, h: 2.4, tint: '白玻' }], eta: 300 });
  const o2 = mkOrder({ id: 'PO-002', type: '夹胶', items: [{ w: 2.0, h: 2.8, tint: '绿玻' }], eta: 360 });
  const o3 = mkOrder({ id: 'PO-003', type: '中空', items: [{ w: 1.5, h: 2.1, tint: '超白' }], eta: 420 });
  assert(eng.notifyOrderPlaced(o1, 0) === null, 'PO-001 无换型');
  assert(eng.notifyOrderPlaced(o2, 60) === null, 'PO-002 豁免(grace 内)');
  assert(eng.notifyOrderPlaced(o3, 120) === null, 'PO-003 豁免(grace 内)');
  assert(o2.eta === 360 && o3.eta === 420, '豁免订单交期不变');
  // 第 4 笔(演示剧本 PO-004,中空超白 → 中空白玻)→ 品种切换 sheet 换型生效
  const o4 = mkOrder({ id: 'PO-004', type: '中空', items: [{ w: 1.8, h: 2.4, tint: '白玻' }], eta: 480 });
  const ev = eng.notifyOrderPlaced(o4, 180);
  assert(!!ev && ev.type === 'sheet', `第 4 笔触发换型(PO-003 超白 → PO-004 白玻 = 品种切换 sheet),实际 ${ev && ev.type}`);
  assert(o4.eta === 480 + ev.dur, '第 4 笔交期顺延换型时长');
}

section('scheduler.holdUntil 换型锁');
{
  const sch = new Scheduler(SIM.schedule);
  const flow = { stats: () => ({ wip: 0 }), createPiece: () => ({ id: 'GL-TEST' }), order: [], pieces: new Map() };
  sch.reset(flow); // 填充订单片队列(PO-001 t=0 / PO-002 t=60 / PO-003 t=120,releaseAt 错峰)
  sch.holdUntil = 50; // 模拟引擎置锁
  assert(sch.drip(flow, 49).length === 0, '锁期内(now<holdUntil)不下发');
  assert(sch.drip(flow, 50).length > 0, '到点(now>=holdUntil)恢复下发');
  sch.holdUntil = 0;
  assert(sch.drip(flow, 200).length > 0, '无锁正常下发');
  sch.reset(flow);
  assert(sch.holdUntil === 0, 'reset 后锁清零');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
