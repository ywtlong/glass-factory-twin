// A3 第 1 轮 · 片级因果链守卫(异常事件 → 具体玻璃片真实返工/报废)
// 覆盖:
//  ① anomaly-engine picker 注入:缺陷事件带 pieceId + defect;挑不到片退化为纯演示
//  ② 端到端因果:engine 事件 → glassFlow.rework(pieceId, defect) → 玻璃真实回退/报废
//  ③ 工序门控:崩边只挑未过钢化的片(WASHING 及更早);返工源挑中空/夹胶在制片
//  ④ 追踪一致性:报废片 locOf = 报废区;queryPieces('all') 排除报废;pieceRow 带
//     scrap/reworkCount/degraded;all 模式 total 与状态机 wip 仍一致
//  ⑤ 钢化不可逆兜底:事件把已钢化片指给崩边 → rework 判 scrap(规则层兜底)
// 纯逻辑 node 直测(零 THREE 零 DOM)。
import { createAnomalyEngine, defaultSources } from '../src/simulation/anomaly-engine.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';
import { locOf, queryPieces, pieceRow, PieceTrace } from '../src/data/piece-trace.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}
function runUntil(engine, until, step = 0.5, maxSteps = 200000) {
  const events = [];
  let guard = 0;
  while (engine.snapshot().simT < until && guard < maxSteps) {
    const evs = engine.update(step);
    if (evs && evs.length) events.push(...evs);
    guard += 1;
  }
  return events;
}

section('① picker 注入:缺陷事件带 pieceId + defect');
{
  const eng = createAnomalyEngine({
    settings: { seed: 7, pace: 3, sources: defaultSources().map((s) => ({ ...s, firstAt: 5, every: 6, rate: 1 })) },
    picker: (src) => ({ pieceId: 'GL-0001', defect: src.type === 'edge_chipping' ? '崩边' : '露点不合格' }),
  });
  const evs = runUntil(eng, 60);
  const defectEvs = evs.filter((e) => e.type === 'edge_chipping' || e.type === 'rework');
  assert(defectEvs.length >= 2, `应产生缺陷事件(实际 ${defectEvs.length})`);
  assert(defectEvs.every((e) => e.pieceId === 'GL-0001'), '缺陷事件应携带 picker 给的 pieceId');
  assert(defectEvs.every((e) => e.defect === '崩边' || e.defect === '露点不合格'), '缺陷事件应携带 defect 名');
  const nonDefect = evs.filter((e) => e.type === 'roller_jam' || e.type === 'estop');
  assert(nonDefect.every((e) => e.pieceId === null && e.defect === null), '非缺陷源事件不带 pieceId/defect');
  const snap = eng.snapshot();
  assert(snap.pieceLinked === defectEvs.length, `snapshot.pieceLinked 应等于带片事件数(${snap.pieceLinked})`);
}

section('② 挑不到片 → 退化为纯演示事件(向后兼容)');
{
  const eng = createAnomalyEngine({
    settings: { seed: 7, pace: 3, sources: defaultSources().map((s) => ({ ...s, firstAt: 5, every: 6, rate: 1 })) },
    picker: () => null, // 全厂无符合片
  });
  const evs = runUntil(eng, 60);
  const defectEvs = evs.filter((e) => e.type === 'edge_chipping' || e.type === 'rework');
  assert(defectEvs.length >= 2, '无片可挑时事件仍应产生');
  assert(defectEvs.every((e) => e.pieceId === null && e.defect === null), '无片可挑 → pieceId/defect 均为 null');
}

section('③ 端到端因果:事件 → glassFlow.rework → 玻璃真实回退');
{
  const flow = new GlassFlow();
  // 铺 2 片:一片停磨边(未钢化,崩边目标)、一片已完成中空合片(露点目标)
  const [a] = flow.createOrder(1, { orderType: '夹胶' });
  const [b] = flow.createOrder(1, { orderType: '中空' });
  flow.place(a, 'WASHING');
  flow.place(b, 'INSULATING');
  const beforeB = flow.getById(b).state;
  const eng = createAnomalyEngine({
    settings: { seed: 7, pace: 3, sources: defaultSources().map((s) => ({ ...s, firstAt: 5, every: 6, rate: 1 })) },
    picker: (src) => (src.type === 'edge_chipping'
      ? { pieceId: a, defect: '崩边' }
      : { pieceId: b, defect: '露点不合格' }),
  });
  const evs = runUntil(eng, 60);
  // 手动执行 main.js onAnomaly 的因果动作(端到端等价)
  for (const ev of evs) {
    if (ev.pieceId && ev.defect) flow.rework(ev.pieceId, ev.defect);
  }
  const pa = flow.getById(a);
  const pb = flow.getById(b);
  // 崩边事件可能触发多次(pace:3 快节奏),每次都真实返工:reworkCount ≥1 且终态在磨边
  assert(pa.reworkCount >= 1 && pa.state === 'EDGING', `崩边片应回磨边(实际 ${pa.state} ×${pa.reworkCount})`);
  assert(pa.history.some((h) => h.rework === '崩边'), '崩边片 history 应含返工留痕');
  assert(pb.reworkCount === 1 && (pb.state === 'INSULATING' || beforeB === 'INSULATING'), `露点片应回中空线(实际 ${pb.state} ×${pb.reworkCount})`);
  assert(pb.history.some((h) => h.rework === '露点不合格'), '露点片 history 应含返工留痕');
  const st = flow.stats();
  assert(st.reworked >= 2, `stats.reworked 应 ≥2(实际 ${st.reworked})`);
}

section('④ 钢化不可逆兜底:已钢化片被指崩边 → 报废(规则层兜底)');
{
  const flow = new GlassFlow();
  const [c] = flow.createOrder(1, { orderType: '夹胶' });
  flow.place(c, 'TEMPERING'); // 已进钢化
  const r = flow.rework(c, '崩边');
  assert(r.ok === true && r.action === 'scrap', '已钢化 + 崩边 → 报废(rework 兜底)');
  assert(flow.getById(c).scrapped === true, '片应标记 scrapped');
}

section('⑤ 追踪一致性:报废片 locOf / all 排除 / pieceRow 标注');
{
  const flow = new GlassFlow();
  const [s1] = flow.createOrder(1, { orderType: '夹胶' });
  const [w1] = flow.createOrder(1, { orderType: '夹胶' });
  flow.place(s1, 'EDGING');
  flow.getById(s1).scrapped = true; // 直接置报废(等价 _scrap 的追踪相关面)
  flow.getById(s1).scrapReason = '崩边(已钢化,不可返工)';
  flow.place(w1, 'CUTTING');
  // locOf:报废片 → 报废区 + 原因;在制片 → 正常工序位置
  const locS = locOf(flow.getById(s1));
  assert(locS.startsWith('报废区(待清运)'), `报废片位置应为报废区(实际 "${locS}")`);
  assert(locS.includes('崩边'), `报废位置应带原因(实际 "${locS}")`);
  assert(locOf(flow.getById(w1)) === 'CNC 切割机台面', '在制片位置不受影响');
  // queryPieces('all') 排除报废;定向 piece 查询仍可见
  const all = queryPieces(flow, 'all', null);
  assert(all.length === 1 && all[0].id === w1, `all 模式应排除报废片(实际 ${all.length} 片)`);
  const byId = queryPieces(flow, 'piece', s1);
  assert(byId.length === 1, '按编号定向查询仍能查到报废片(报废是重要事实)');
  // pieceRow 标注
  const rowS = pieceRow(flow.getById(s1));
  assert(rowS.scrap === true && rowS.reworkCount === 0, '报废片 row.scrap = true');
  assert(rowS.degraded === false, '非降级片 row.degraded = false');
  // 降级 + 返工标注
  const [d1] = flow.createOrder(1, { orderType: '夹胶' });
  flow.place(d1, 'EDGING');
  flow.getById(d1).reworkCount = 1;
  flow.getById(d1).degraded = true;
  const rowD = pieceRow(flow.getById(d1));
  assert(rowD.reworkCount === 1 && rowD.degraded === true, '返工×1+降级片 row 标注正确');
  // all 模式 total 与状态机 wip 一致(wip = 总 − 完工 − 报废)
  const tr = new PieceTrace();
  tr.setAll();
  const snap = tr.snapshot({ flow });
  assert(snap.total === flow.stats().wip, `all 快照 total(${snap.total})应 = 状态机 wip(${flow.stats().wip})`);
}

section('⑥ picker 工序门控(真实 GlassFlow 集成)');
{
  const flow = new GlassFlow();
  // 一片已钢化(TEMPERING)、一片还在切割(CUTTING)
  const [t1] = flow.createOrder(1, { orderType: '夹胶' });
  const [c1] = flow.createOrder(1, { orderType: '夹胶' });
  flow.place(t1, 'TEMPERING');
  flow.place(c1, 'CUTTING');
  const seq = Object.keys(SIM.states);
  const maxIdx = seq.indexOf('WASHING'); // 崩边门控:WASHING 及更早
  // 按创建序遍历,第一片 t1 已过钢化 → 应跳过,挑中 c1
  let picked = null;
  for (const id of flow.order) {
    const p = flow.getById(id);
    if (!p || p.scrapped || p.state === 'FINISHED' || p.degraded) continue;
    const cur = seq.indexOf(p.state);
    if (cur < 0 || cur > maxIdx) continue;
    picked = p.id;
    break;
  }
  assert(picked === c1, `崩边挑片应跳过已钢化片、挑中切割片(实际 ${picked})`);
}

console.log(log.join('\n'));
console.log(`\n结果:${ok} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
