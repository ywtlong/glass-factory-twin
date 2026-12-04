// T-053 片级追踪高亮冒烟测试(node scripts/test-piece-trace.mjs)
// 覆盖:queryPieces 三模式(order 批次含成品 / piece 编号唯一 / all 仅在制)/
//      locOf 全状态位置文本 + 钢化链上细分(上片台/炉内/风栅/下片台)+ 中空/夹胶
//      工位细分(与 T-041 lineSlot 同源)/ pieceRow 进度派生 / PieceTrace 类
//      (setOrder/setPiece/setAll/clear/snapshot + 编号不存在防御)/
//      与真实 GlassFlow+Scheduler 联测(订单批次玻璃带 orderId 全查)。
import { PieceTrace, normalizePieceId, queryPieces, pieceRow, locOf, STATE_LOC, STATION_NAME } from '../src/data/piece-trace.js';
import { SIM } from '../src/config/simulation-config.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { Scheduler } from '../src/simulation/scheduler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

// 构造"假玻璃"(与 GlassPiece 同构:状态机查询所需字段)
function mkPiece(id, state, stateT = 0, orderId = undefined) {
  return {
    id, state, stateT, orderId,
    get stateName() { return SIM.states[this.state] || this.state; },
  };
}
// 构造假状态机(与 GlassFlow 同构:pieces Map / order 数组 / getById)
function fakeFlow(pieces) {
  const map = new Map(pieces.map((p) => [p.id, p]));
  return { pieces: map, order: pieces.map((p) => p.id), getById: (id) => map.get(id) || null };
}

console.log('① queryPieces · order 模式:按订单批次查(含已完工)');
{
  const flow = fakeFlow([
    mkPiece('GL-0001', 'TEMPERING', 30, 'PO-001'),
    mkPiece('GL-0002', 'FINISHED', 0, 'PO-001'),
    mkPiece('GL-0003', 'PENDING_CUT', 0, 'PO-002'),
    mkPiece('GL-0004', 'CUTTING', 2), // 无订单(随机补片)
  ]);
  const q = queryPieces(flow, 'order', 'PO-001');
  ok(q.length === 2, `PO-001 命中 2 片(实际 ${q.length})`);
  ok(q.every((p) => p.orderId === 'PO-001'), '命中片均属 PO-001(含成品 GL-0002)');
  ok(queryPieces(flow, 'order', 'PO-999').length === 0, `不存在的订单命中 0 片`);
}

console.log('② queryPieces · piece 模式:按编号查(命中唯一即止)');
{
  const flow = fakeFlow([mkPiece('GL-0001', 'CUTTING'), mkPiece('GL-0002', 'EDGING')]);
  const q = queryPieces(flow, 'piece', 'GL-0002');
  ok(q.length === 1 && q[0].id === 'GL-0002', `GL-0002 命中 1 片(实际 ${q.length})`);
  ok(queryPieces(flow, 'piece', 'GL-9999').length === 0, `不存在的编号命中 0 片`);
}

console.log('③ queryPieces · all 模式:全部在制(成品不追踪)');
{
  const flow = fakeFlow([
    mkPiece('GL-0001', 'TEMPERING'),
    mkPiece('GL-0002', 'FINISHED'),
    mkPiece('GL-0003', 'INSULATING'),
  ]);
  const q = queryPieces(flow, 'all', null);
  ok(q.length === 2, `在制 2 片(实际 ${q.length})`);
  ok(q.every((p) => p.state !== 'FINISHED'), '不含成品');
}

console.log('④ locOf · 基础状态 → 厂内位置文本(全状态覆盖)');
{
  const base = {
    PENDING_CUT: '原片上片台待切',
    CUTTING: 'CNC 切割机台面',
    EDGING: '四边磨边机',
    WASHING: '卧式清洗机',
    FINISHED: '成品区',
  };
  let allOk = true;
  for (const [st, txt] of Object.entries(base)) {
    const got = locOf(mkPiece('x', st, 0));
    if (got !== txt) { allOk = false; console.log(`    ✗ ${st}: 期望 "${txt}" 实际 "${got}"`); }
  }
  ok(allOk, `5 个基础状态位置文本全部正确`);
  ok(Object.keys(STATE_LOC).length === 8, `STATE_LOC 覆盖 8 个状态键(实际 ${Object.keys(STATE_LOC).length})`);
  ok(Object.keys(STATION_NAME).length === 10, `STATION_NAME 覆盖 10 个工位键(中空 8 + 夹胶 2,实际 ${Object.keys(STATION_NAME).length})`);
}

console.log('⑤ locOf · 钢化细分:按链上位移定位段(上片台/炉内/风栅/下片台)');
{
  const sp = SIM.conveyor.chains[1].segs[0].speed; // 链速 0.35
  const tf = SIM.temper;
  const d2t = (D) => D / sp; // 位移 → 阶段耗时
  const cases = [
    [0, '钢化线上片台'],
    [d2t(tf.furnace.start + 5), '钢化炉(加热段)'],
    [d2t(tf.furnace.end - 2), '钢化炉(加热段)'],
    [d2t((tf.furnace.end + tf.quench.start) / 2), '炉↔风栅接驳'],
    [d2t(tf.quench.start + 2), '风栅急冷段'],
    [d2t(tf.quench.end + 1), '钢化线下片台'],
  ];
  let allOk = true;
  for (const [t, txt] of cases) {
    const got = locOf(mkPiece('x', 'TEMPERING', t));
    if (got !== txt) { allOk = false; console.log(`    ✗ t=${t.toFixed(1)}: 期望 "${txt}" 实际 "${got}"`); }
  }
  ok(allOk, `钢化链上 6 个采样点段定位全部正确`);
}

console.log('⑥ locOf · 中空/夹胶工位细分(与 lineSlot 同源;A2 第 5 轮全线 8 站)');
{
  const ins = SIM.lines.insul.stations; // 8 站:defilm 1.2 → … → igpress 4.8 → igflip 1.0 → glue 7.2
  const acc = [];
  let t0 = 0;
  for (const st of ins) { acc.push([st.key, t0 + st.dur / 2]); t0 += st.dur; }
  // 全线 8 站逐一落位(西半段 6 站此前无时序,追踪无处落位 —— 本轮补齐)
  const names = Object.fromEntries(Object.entries(STATION_NAME));
  let westOK = true;
  for (const [key, t] of acc.slice(0, 6)) {
    const got = locOf(mkPiece('x', 'INSULATING', t));
    if (got !== `中空线 · ${names[key]}`) { westOK = false; console.log(`    ✗ ${key} t=${t}: "${got}"`); }
  }
  ok(westOK, '西半段 6 站(除膜/立洗/灯检/铝框装配/丁基胶/翻转)逐一落位正确');
  const gotIg = locOf(mkPiece('x', 'INSULATING', acc[5][1]));
  ok(gotIg === `中空线 · ${STATION_NAME.igpress}`, `合片压合段 → 合片压合机(实际 "${gotIg}")`);
  const gotGlue = locOf(mkPiece('x', 'INSULATING', t0 - 1));
  ok(gotGlue === `中空线 · ${STATION_NAME.glue}`, `线尾段 → 自动打胶机(实际 "${gotGlue}")`);
  const lam = SIM.lines.lamin.stations; // lamroom 5.6s → vacpress 8.4s
  const got3 = locOf(mkPiece('x', 'LAMINATING', lam[0].dur + 1)); // 辊压中
  ok(got3 === `夹胶线 · ${STATION_NAME.vacpress}`, `夹胶后半段 → 真空辊压机(实际 "${got3}")`);
  const got4 = locOf(mkPiece('x', 'LAMINATING', lam[0].dur / 2));
  ok(got4 === `夹胶线 · ${STATION_NAME.lamroom}`, `夹胶前半段 → 合片室(实际 "${got4}")`);
}

console.log('⑦ pieceRow:进度派生(阶段耗时 / 阶段时长)');
{
  const r = pieceRow(mkPiece('GL-0001', 'CUTTING', 3.5)); // CUTTING 7s
  ok(r.id === 'GL-0001' && r.stateName === '切割', '行字段:编号/状态名');
  ok(Math.abs(r.progress - 0.5) < 1e-9, `进度 3.5/7 = 0.5(实际 ${r.progress})`);
  ok(!r.finished, '在制 finished=false');
  const rf = pieceRow(mkPiece('GL-0002', 'FINISHED', 0));
  ok(rf.finished && rf.progress === 1, `成品 finished=true 且 progress=1(终态)`);
  ok(rf.loc === '成品区', `成品位置 = 成品区(实际 "${rf.loc}")`);
}

console.log('⑧ PieceTrace 类:三模式设置 / 清空 / 快照');
{
  const tr = new PieceTrace();
  ok(!tr.isActive(), '初始未追踪');
  const flow = fakeFlow([
    mkPiece('GL-0001', 'TEMPERING', 30, 'PO-001'),
    mkPiece('GL-0002', 'FINISHED', 0, 'PO-001'),
    mkPiece('GL-0003', 'PENDING_CUT', 0),
  ]);
  // order 模式
  tr.setOrder('PO-001');
  ok(tr.isActive() && tr.mode === 'order' && tr.key === 'PO-001', `setOrder → mode=order/key=PO-001`);
  ok(tr.label === '批次 PO-001', `标签 "批次 PO-001"(实际 "${tr.label}")`);
  let s = tr.snapshot({ flow });
  ok(s.total === 2 && s.wip === 1 && s.finished === 1, `快照 total 2 · 在制 1 · 完工 1(实际 ${s.total}/${s.wip}/${s.finished})`);
  ok(s.rows[0].loc.startsWith('钢化炉(加热段)') || s.rows[0].loc.startsWith('钢化线上片台'), `GL-0001 位置含钢化细分(实际 "${s.rows[0].loc}")`);
  ok(JSON.stringify(tr.targetIds(flow)) === JSON.stringify(['GL-0001', 'GL-0002']), `targetIds = 2 片(3D 标记用)`);
  // piece 模式
  tr.setPiece('GL-0003', flow);
  s = tr.snapshot({ flow });
  ok(s.total === 1 && s.rows[0].id === 'GL-0003', `setPiece GL-0003 → 命中 1 片`);
  ok(s.rows[0].loc === '原片上片台待切', `待切位置文本(实际 "${s.rows[0].loc}")`);
  // 编号不存在 → 防御
  const ret = tr.setPiece('GL-9999', flow);
  ok(ret.ok === false && ret.reason.includes('未找到'), `setPiece 不存在 → {ok:false}(实际 "${ret.reason}")`);
  // all 模式
  tr.setAll();
  s = tr.snapshot({ flow });
  ok(s.total === 2 && s.finished === 0, `all 模式:在制 2 片(实际 ${s.total},成品不计)`);
  // clear
  tr.clear();
  ok(!tr.isActive() && tr.label === '', `clear → 未追踪`);
  s = tr.snapshot({ flow });
  ok(!s.active && s.rows.length === 0, `清空后快照 inactive 空行`);
  ok(tr.targetIds(flow).length === 0, `清空后 targetIds 为空`);
}

console.log('⑧b T-089 编号输入归一化(normalizePieceId:大小写/分隔符/补零容错)');
{
  ok(normalizePieceId('GL-0001') === 'GL-0001', '规范形不变');
  ok(normalizePieceId('gl-1') === 'GL-0001', '小写 + 短编号 → GL-0001');
  ok(normalizePieceId('GL1') === 'GL-0001', '无分隔符 → GL-0001');
  ok(normalizePieceId('gl 0001') === 'GL-0001', '含空格 → GL-0001');
  ok(normalizePieceId('gl0007') === 'GL-0007', 'gl0007 → GL-0007');
  ok(normalizePieceId('42') === 'GL-0042', '纯数字快捷输入 → GL-0042');
  ok(normalizePieceId(' GL-0012 ') === 'GL-0012', '首尾空白裁剪');
  ok(normalizePieceId('PO-001') === null, '订单号 PO-001 → null(非玻璃编号)');
  ok(normalizePieceId('abc') === null, '乱码 → null');
  ok(normalizePieceId('') === null, '空串 → null');
  ok(normalizePieceId(null) === null, 'null → null');
  ok(normalizePieceId(undefined) === null, 'undefined → null');
  // setPiece 接入:容错输入命中真实编号 + 格式错误给出明确提示
  const flow = fakeFlow([mkPiece('GL-0001', 'CUTTING'), mkPiece('GL-0042', 'EDGING')]);
  const tr = new PieceTrace();
  const r1 = tr.setPiece('gl-1', flow);
  ok(r1.ok === true && tr.key === 'GL-0001' && tr.label === '玻璃 GL-0001', `setPiece('gl-1') → 归一化命中 GL-0001(实际 key=${tr.key})`);
  const r2 = tr.setPiece('42', flow);
  ok(r2.ok === true && tr.key === 'GL-0042', `setPiece('42') → 归一化命中 GL-0042`);
  const r3 = tr.setPiece('PO-001', flow);
  ok(r3.ok === false && r3.reason.includes('GL-XXXX'), `setPiece('PO-001') → 格式错误提示(实际 "${r3.reason}")`);
  const r4 = tr.setPiece('GL-9999', flow);
  ok(r4.ok === false && r4.reason.includes('未找到 GL-9999'), `归一化后未找到提示带规范编号(实际 "${r4.reason}")`);
}

console.log('⑨ 与真实 GlassFlow + Scheduler 联测:订单批次玻璃全生命周期可查');
{
  const flow = new GlassFlow();
  const sch = new Scheduler(SIM.schedule);
  sch.reset(flow); // 3 笔模板订单错峰(PO-001 t=0 / PO-002 t=60 / PO-003 t=120)
  // 推进 20s:PO-001 首片应已下发(8s 进厂间隔)
  for (let i = 0; i < 40; i++) {
    sch.drip(flow, flow.time);
    flow.update(0.5);
  }
  const po1 = queryPieces(flow, 'order', 'PO-001');
  ok(po1.length > 0, `PO-001 已下发 ${po1.length} 片(实际 ${po1.length})`);
  const p = po1[0];
  ok(p.orderId === 'PO-001', '订单片带 orderId 可被批次查询');
  const row = pieceRow(p);
  ok(row.loc.length > 0 && !row.loc.includes('undefined'), `位置文本非空无 undefined(实际 "${row.loc}")`);
  const tr = new PieceTrace();
  tr.setOrder('PO-001');
  const snap = tr.snapshot({ flow });
  ok(snap.total === po1.length, `真实流程快照 total 与查询一致(${snap.total})`);
  // 全部在制(演示全景):在制数 = wip
  tr.setAll();
  const allSnap = tr.snapshot({ flow });
  ok(allSnap.total === flow.stats().wip, `all 模式 total = 状态机 wip(${allSnap.total} vs ${flow.stats().wip})`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);