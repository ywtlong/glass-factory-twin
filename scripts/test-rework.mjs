// P1-④ A3 返工与报废路径断言(node scripts/test-rework.mjs)
// 真实工艺依据:崩边在**未钢化**时可回磨边重磨;钢化不可逆(破坏压应力)→ 只能报废;
// 返工有成本,同类缺陷反复返工不合理 → 设次数上限,超出即报废。
// 覆盖:未钢化返工 / 次数上限 / 钢化不可逆 / stats 口径 / 中空配片拖带 / 报废后补投
//       / A3 第 2 轮:报废片追踪展示口径(状态名"已报废"/进度终态/报废区锚落位)
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';
import { createQcChain } from '../src/simulation/qc-chain.js';
import { pieceRow } from '../src/data/piece-trace.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 未钢化崩边 → 回磨边返工');
{
  const f = new GlassFlow(SIM);
  const p = f.createPiece({ orderType: '夹胶' });
  f.place(p.id, 'WASHING');
  ok(p.state === 'WASHING', '前置:玻璃在清洗(磨边之后、钢化之前)');
  const r = f.rework(p.id, '崩边');
  ok(r.ok && r.action === 'rework', `返工成功(action=${r.action})`);
  ok(p.state === 'EDGING', '回到磨边工序');
  ok(p.reworkCount === 1, `返工计数 = ${p.reworkCount}`);
  ok(p.history.some((h) => h.rework === '崩边'), 'history 留痕含返工记录');
}

console.log('② 返工次数上限 → 外观类缺陷**降级**(P1-④ 第 2 轮:崩边属外观类,可降为次品)');
{
  const f = new GlassFlow(SIM);
  const p = f.createPiece({ orderType: '夹胶' });
  const max = SIM.rework.maxCount;
  for (let i = 0; i < max; i++) {
    f.place(p.id, 'WASHING');
    f.rework(p.id, '崩边');
  }
  ok(p.reworkCount === max, `已达返工上限 ${max} 次`);
  f.place(p.id, 'WASHING');
  const r = f.rework(p.id, '崩边');
  // 崩边列在 SIM.rework.degradable(外观类可降为次品)→ 超限后**降级**而非报废
  ok(r.action === 'degrade', `超限 → 降级(action=${r.action})`);
  ok(p.degraded === true && /降级/.test(p.degradeReason), `降级原因写明(${p.degradeReason})`);
  ok(p.scrapped !== true, '降级品**不退出流转**(仍完工,只是不计入合格品)');
}

console.log('③ 工艺铁律:钢化不可逆 → 报废(不可回磨边)');
{
  const f = new GlassFlow(SIM);
  for (const st of ['TEMPERING', 'INSULATING', 'LAMINATING']) {
    const p = f.createPiece({ orderType: st === 'INSULATING' ? '中空' : '夹胶' });
    f.place(p.id, st);
    const r = f.rework(p.id, '崩边');
    ok(r.action === 'scrap', `${st} 之后返工 → 报废(action=${r.action})`);
    ok(/已钢化/.test(p.scrapReason), `原因指明"已钢化"(${p.scrapReason})`);
  }
}

console.log('④ stats 口径:报废品退出流转');
{
  const f = new GlassFlow(SIM);
  const a = f.createPiece({ orderType: '夹胶' });
  const b = f.createPiece({ orderType: '夹胶' });
  f.place(a.id, 'FINISHED');
  f.place(b.id, 'TEMPERING');
  f.rework(b.id, '崩边'); // 已钢化 → 报废
  const s = f.stats();
  ok(s.scrapped === 1, `scrapped = ${s.scrapped}`);
  ok(s.wip === s.total - s.finished - s.scrapped, `wip = total − finished − scrapped(${s.wip})`);
  const sum = Object.values(s.perState).reduce((x, y) => x + y, 0);
  ok(sum === s.total - s.scrapped, `perState 合计 = total − scrapped(${sum})`);
  ok(Number.isFinite(s.reworked), `reworked 字段存在(${s.reworked})`);
}

console.log('⑤ 中空成组:返工拖带配片(保持同态)');
{
  const f = new GlassFlow(SIM);
  const lead = f.createPiece({ orderType: '中空' });
  const mate = f.mateOf(lead);
  ok(!!mate, '中空成组投料:自动补建配片');
  for (const p of [lead, mate]) f.place(p.id, 'WASHING');
  f.rework(lead.id, '崩边');
  ok(lead.state === 'EDGING' && mate.state === 'EDGING', '主片返工时配片同步回磨边(同态)');
  ok(mate.history.some((h) => h.follow === true), '配片 history 标注 follow(跟随迁移)');
}

console.log('⑥ 报废后仍持续补投(在制不塌)');
{
  const f = new GlassFlow(SIM);
  const p = f.createPiece({ orderType: '夹胶' });
  f.place(p.id, 'TEMPERING');
  f.rework(p.id, '崩边'); // 报废
  const before = f.order.length;
  for (let i = 0; i < 240; i++) f.update(0.5); // 跑 120s 仿真
  ok(f.order.length > before, `报废后仍持续补片(${before} → ${f.order.length})`);
  ok(f.stats().scrapped >= 1, `报废数保持可统计(${f.stats().scrapped})`);
}

console.log('⑦ 三类缺陷的返工目标(按缺陷分流到不同工序)');
{
  const f = new GlassFlow(SIM);
  const cases = [
    ['崩边', 'EDGING', '夹胶'],
    ['露点不合格', 'INSULATING', '中空'],
    ['夹胶气泡', 'LAMINATING', '夹胶'],
  ];
  for (const [defect, target, ot] of cases) {
    const p = f.createPiece({ orderType: ot });
    f.place(p.id, target); // 先推进到目标工序附近
    const r = f.rework(p.id, defect);
    ok(r.ok && r.action === 'rework' && r.to === target, `${defect} → 回 ${target}(实际 ${r.to})`);
  }
}

console.log('⑧ 约束按缺陷区分:钢化不可逆**只**约束磨边/抛光类');
{
  const f = new GlassFlow(SIM);
  // 崩边(受约束):钢化后无法磨 → 报废
  const a = f.createPiece({ orderType: '夹胶' });
  f.place(a.id, 'TEMPERING');
  ok(f.rework(a.id, '崩边').action === 'scrap', '崩边(受钢化约束)→ 钢化后报废');
  // 露点(不受约束):属合片问题,钢化后仍可拆开重做
  const b = f.createPiece({ orderType: '中空' });
  f.place(b.id, 'INSULATING');
  ok(f.rework(b.id, '露点不合格').to === 'INSULATING', '露点(不受约束)→ 仍可回中空线重做');
  // 气泡(不受约束):返釜二次蒸压
  const c = f.createPiece({ orderType: '夹胶' });
  f.place(c.id, 'LAMINATING');
  ok(f.rework(c.id, '夹胶气泡').to === 'LAMINATING', '气泡(不受约束)→ 回夹胶线返釜');
}

console.log('⑨ 次数用尽:外观类**降级** / 功能性失效**报废**');
{
  const f = new GlassFlow(SIM);
  const max = SIM.rework.maxCount;
  const a = f.createPiece({ orderType: '夹胶' }); // 气泡 → 可降级
  let last = null;
  for (let i = 0; i < max + 1; i++) {
    f.place(a.id, 'LAMINATING');
    last = f.rework(a.id, '夹胶气泡');
  }
  ok(last.action === 'degrade' && a.degraded === true, `气泡超 ${max} 次 → 降级(${last.action})`);
  ok(/降级/.test(a.degradeReason), `降级原因写明(${a.degradeReason})`);
  const b = f.createPiece({ orderType: '中空' }); // 露点 → 不可降级
  let last2 = null;
  for (let i = 0; i < max + 1; i++) {
    f.place(b.id, 'INSULATING');
    last2 = f.rework(b.id, '露点不合格');
  }
  ok(last2.action === 'scrap' && b.scrapped === true, `露点超 ${max} 次 → 报废(${last2.action})`);
  const s = f.stats();
  ok(s.degraded === 1 && s.scrapped === 1, `stats 分流正确(degraded ${s.degraded} / scrapped ${s.scrapped})`);
}

console.log('⑩ 双指标:一次合格率 与 最终合格率');
{
  const qc = createQcChain({ settings: { seed: 7 } });
  const snap = qc.snapshot();
  ok('firstPass' in snap && 'firstPassRate' in snap, '一次合格率字段存在(首检全过)');
  ok('finalPass' in snap && 'finalPassRate' in snap, '最终合格率字段存在(含返工后复检通过)');
  ok(
    snap.firstPassRate >= 0 && snap.firstPassRate <= 1 && snap.finalPassRate >= 0 && snap.finalPassRate <= 1,
    `两个合格率均在 0..1(一次 ${snap.firstPassRate} / 最终 ${snap.finalPassRate})`
  );
}

console.log('⑪ A3 第 2 轮:报废片追踪展示口径(状态名/进度/位置/锚)');
{
  const f = new GlassFlow(SIM);
  const p = f.createPiece({ orderType: '夹胶' });
  f.place(p.id, 'TEMPERING');
  f.rework(p.id, '崩边'); // 钢化后崩边 → 报废
  ok(p.scrapped === true, '前置:片已报废');

  const row = pieceRow(p, SIM);
  ok(row.scrap === true, 'row.scrap = true');
  ok(row.stateName === '已报废', `报废片展示状态名 = 已报废(实际 ${row.stateName})`);
  ok(row.progress === 1, `报废片进度 = 1(终态,不显示中间进度;实际 ${row.progress})`);
  ok(row.state === 'TEMPERING', `state 键保持原工序键不篡改(实际 ${row.state})`);
  ok(row.loc.startsWith('报废区(待清运)'), `位置文本 = 报废区(实际 ${row.loc})`);

  // 定稿锚:报废区锚与磨边废料箱同族区域(西侧废料边),不落产线轴上
  const SR = SIM.lines.poseRegions.SCRAP;
  ok(Number.isFinite(SR.x) && Number.isFinite(SR.z) && Number.isFinite(SR.y), `poseRegions.SCRAP 坐标有限(${SR.x},${SR.z},${SR.y})`);
  ok(SR.x <= -38, `报废区落西侧废料边(x=${SR.x} ≤ -38,与废料箱同族)`);
  ok(Math.abs(SR.z - 26) > 1 && Math.abs(SR.z - 4) > 0.8 && Math.abs(SR.x - 0) > 10, `报废区避开中空线轴(z=26)/磨边链轴(z=4)/钢化线轴(x=0)`);

  // 在制片展示口径不受影响(回归锚)
  const q = f.createPiece({ orderType: '夹胶' });
  f.place(q.id, 'EDGING');
  const rowQ = pieceRow(q, SIM);
  ok(rowQ.stateName === '磨边' && rowQ.scrap === false && rowQ.progress < 1, '在制片行展示口径不变');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
