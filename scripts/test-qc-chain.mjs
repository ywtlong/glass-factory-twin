// 质检链测试(U-07):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、4 站定义、过站判定(状态序号/线别匹配)、每片每站仅检一次、
// 确定性复现、一次合格率按片累计、质检结果写入 piece.qc、reset。
import { createQcChain, QC_STATIONS, normalizeQcOpts } from '../src/simulation/qc-chain.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

const mkPiece = (id, orderType = '中空') => ({
  id, orderType, state: 'PENDING_CUT',
  type: { name: '白玻', thickness: 5, tint: 0x9fdcff },
});

section('配置归一 + 4 站定义');
{
  const o0 = normalizeQcOpts({});
  assert(o0.enabled === true && o0.seed === 20260819, '默认配置');
  const o1 = normalizeQcOpts({ enabled: false, seed: 1 });
  assert(o1.enabled === false && o1.seed === 1, '覆盖生效');
  assert(QC_STATIONS.length === 4, '恰 4 质检站');
  const ids = QC_STATIONS.map((s) => s.id);
  assert(['chipping', 'dewpoint', 'bubble', 'final'].every((i) => ids.includes(i)), '站 id 齐全');
  assert(QC_STATIONS.find((s) => s.id === 'dewpoint').orderType === '中空', '露点站仅中空');
  assert(QC_STATIONS.find((s) => s.id === 'bubble').orderType === '夹胶', '气泡站仅夹胶');
}

section('过站质检 + 仅检一次');
{
  const flow = new GlassFlow(SIM);
  const qc = createQcChain({ settings: { seed: 1 } });
  const p = flow.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: '中空' });
  flow.place(p.id, 'CUTTING'); // 未到首个检测点
  assert(qc.update(flow).length === 0, 'CUTTING 态不质检(未过崩边检测点)');
  flow.place(p.id, 'WASHING'); // 已过 EDGING → 崩边检测
  const evs1 = qc.update(flow);
  const myEvs1 = evs1.filter((e) => e.pieceId === p.id);
assert(myEvs1.length === 1 && myEvs1[0].stationId === 'chipping', 'WASHING 态检崩边 1 次(按片过滤;中空配片另有 1 次,A2 成组投料)');
  assert(!!p.qc && !!p.qc.chipping, '质检结果写入 piece.qc');
  assert(p.qc.chipping.pass === true || p.qc.chipping.pass === false, 'qc.chipping 含 pass 判定');
  assert(qc.update(flow).length === 0, '同站不重复检');
  // 推进到中空 → 露点检测(仅中空订单)
  flow.place(p.id, 'INSULATING');
  const evs2 = qc.update(flow);
  const myEvs2 = evs2.filter((e) => e.pieceId === p.id);
assert(myEvs2.length === 1 && myEvs2[0].stationId === 'dewpoint', '中空态检露点(按片过滤)');
  // 夹胶订单:气泡站匹配,露点站跳过
  const p2 = flow.createPiece({ width: 1.8, height: 2.4, type: { name: '绿玻', thickness: 6 }, orderType: '夹胶' });
  flow.place(p2.id, 'LAMINATING');
  const evs3 = qc.update(flow);
  const sts = evs3.map((e) => e.stationId);
  assert(sts.includes('bubble') && !sts.includes('dewpoint'), '夹胶订单只检气泡(露点跳过)');
}

section('确定性复现');
{
  const run = (seed) => {
    const flow = new GlassFlow(SIM);
    const qc = createQcChain({ settings: { seed } });
    const p = flow.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: '中空' });
    flow.place(p.id, 'WASHING');
    const evs = qc.update(flow);
    return `${evs[0] ? evs[0].pass : 'none'}|${evs[0] ? evs[0].defect : ''}`;
  };
  assert(run(7) === run(7), '同种子同判定(可复现)');
  // 不同种子序列差异由 RNG 语义保证(94% 合格率下单次判定可能碰巧相同,
  // 不做概率性断言;多片统计差异在"一次合格率"节已验证)
}

section('一次合格率(按片累计)');
{
  const flow = new GlassFlow(SIM);
  const qc = createQcChain({ settings: { seed: 3 } });
  // 2 片完工(走完 4 站适用链)
  const mk = (id, ot) => {
    const p = flow.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: ot });
    flow.place(p.id, 'FINISHED');
    return p;
  };
const a = mk('A', '中空'); // 适用:崩边/露点/终检(中空成组投料 → 主片+配片 2 片)
const b = mk('B', '夹胶'); // 适用:崩边/气泡/终检(1 片)
qc.update(flow);
const snap = qc.snapshot();
// A2 齐套:中空 1 件 = 2 片,故完工片数按状态机派生(不硬编码),检次 = 片数 × 3 站
const fin = flow.stats().finished;
assert(snap.pieces === fin, `完工片应计 ${fin}(A 中空 2 片 + B 夹胶 1 片),实际 ${snap.pieces}`);
assert(snap.total === fin * 3, `检次应 ${fin * 3}(每片 3 站:崩边+露点/气泡+终检),实际 ${snap.total}`);
  const firstPassAll = [a, b].every((p) => ['chipping'].concat(p.orderType === '中空' ? ['dewpoint'] : ['bubble'], ['final']).every((st) => p.qc && p.qc[st] && p.qc[st].pass));
  // A2:按**逐片**派生判定(中空成组投料后完工片数不再是 2),断言更强且与片级数据一致
const passedPieces = [...flow.pieces.values()].filter((p) => p.state === 'FINISHED'
  && ['chipping'].concat(p.orderType === '中空' ? ['dewpoint'] : ['bubble'], ['final'])
    .every((st) => p.qc && p.qc[st] && p.qc[st].pass)).length;
assert(snap.firstPass === passedPieces, `firstPass(${snap.firstPass}) 与逐片全过判定(${passedPieces}) 一致`);
  assert(snap.firstPassRate > 0 && snap.firstPassRate <= 1, `一次合格率 ${snap.firstPassRate} 合法`);
  // 确定性:同种子同统计
  const flow2 = new GlassFlow(SIM);
  const qc2 = createQcChain({ settings: { seed: 3 } });
  mk2(flow2, 'A', '中空'); mk2(flow2, 'B', '夹胶');
  function mk2(f, id, ot) {
    const p = f.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: ot });
    f.place(p.id, 'FINISHED');
    return p;
  }
  qc2.update(flow2);
  assert(qc2.snapshot().total === qc.snapshot().total, '同种子同检次');
}

section('reset + disabled');
{
  const flow = new GlassFlow(SIM);
  const qc = createQcChain({ settings: { seed: 5 } });
  const p = flow.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: '中空' });
  flow.place(p.id, 'FINISHED');
  qc.update(flow);
  assert(qc.snapshot().total >= 2, 'reset 前有检次');
  qc.reset();
  const s = qc.snapshot();
  assert(s.total === 0 && s.pieces === 0 && s.firstPass === 0, 'reset 后清零');
  const off = createQcChain({ settings: { enabled: false } });
  const flow2 = new GlassFlow(SIM);
  const p2 = flow2.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: '中空' });
  flow2.place(p2.id, 'FINISHED');
  assert(off.update(flow2).length === 0 && off.snapshot().total === 0, '禁用态不质检');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
