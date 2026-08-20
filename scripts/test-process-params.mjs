// 工艺参数驱动测试(U-05):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、钢化时长随厚度(5mm=85 向后兼容/4mm=76/6mm=94)、高压釜三段曲线
// 与阶段轮转、充氩浓度、厚度加权吸热、glass-sim 阶段时长注入(动态 vs 固定回退)、
// temp-curve ctx.temperLoad 优先。
import { createProcessParams, normalizeProcSettings } from '../src/simulation/process-params.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { TempSim } from '../src/data/temp-curve.js';
import { SIM } from '../src/config/simulation-config.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

const piece = (th) => ({ type: { thickness: th, name: '白玻' } });

section('配置归一');
{
  const o0 = normalizeProcSettings({});
  assert(o0.enabled === true && o0.temperBase === 20 && o0.argonBase === 90, '默认配置(temperBase 20 / argon 90)');
  assert(o0.temperLoadPerMm === 0.15, '默认厚度加权系数 0.15/mm');
  assert(o0.autoclave.stages.length === 3, '默认高压釜三段');
  const o1 = normalizeProcSettings({ temperBase: 'x', argonBase: 200, enabled: false });
  assert(o1.temperBase === 20 && o1.argonBase === 90 && o1.enabled === false, '非法值回退,enabled 生效');
}

section('钢化时长随厚度(向后兼容)');
{
  const pp = createProcessParams({});
  assert(pp.temperDurationOf(piece(5)) === 85, `5mm → 85s(与原固定值一致),实际 ${pp.temperDurationOf(piece(5))}`);
  assert(pp.temperDurationOf(piece(4)) === 76, '4mm → 76s');
  assert(pp.temperDurationOf(piece(6)) === 94, '6mm → 94s');
  assert(pp.temperDurationOf({ type: {} }) === 85, '缺厚度回退 5mm(85s)');
  assert(pp.forState('TEMPERING') === pp.temperDurationOf, 'TEMPERING → 时长函数');
  assert(pp.forState('EDGING') === null, '其他阶段 → null(回退固定时长)');
  const snap = pp.snapshot();
  assert(snap.temper.th5 === 85 && snap.temper.th4 === 76 && snap.temper.th6 === 94, 'snapshot 暴露三档');
}

section('高压釜三段曲线 + 阶段轮转');
{
  const pp = createProcessParams({});
  const curve = pp.autoclaveCurve; // 三段曲线(对象,含 stages)
  assert(curve.stages.length === 3, '三段');
  assert(curve.stages[0].name === '升压' && curve.stages[1].name === '保压保温' && curve.stages[2].name === '泄压', '阶段名正确');
  assert(pp.autoclaveDuration() === 67, `三段总耗时 67s,实际 ${pp.autoclaveDuration()}`);
  assert(pp.autoclaveStageAt(0) === '升压', 't=0 → 升压');
  assert(pp.autoclaveStageAt(15) === '保压保温', 't=15 → 保压保温');
  assert(pp.autoclaveStageAt(55) === '泄压', 't=55 → 泄压');
  assert(pp.autoclaveStageAt(67) === '升压', 't=67 → 循环回升压');
  assert(pp.autoclaveStageAt(82) === '保压保温', 't=82(15+67) → 循环至保压');
}

section('充氩浓度 + 厚度加权吸热');
{
  const pp = createProcessParams({});
  assert(pp.argonPct(null) === 90, '缺省 90%');
  assert(pp.argonPct(piece(5)) === 90, '白玻 90%');
  assert(pp.argonPct({ type: { name: '超白' } }) === 92, '超白 +2%');
  assert(pp.temperLoad(5) === 1, '5mm 系数 1.0');
  assert(pp.temperLoad(6) === 1.15, '6mm 系数 1.15');
  assert(pp.temperLoad(4) === 0.85, '4mm 系数 0.85');
}

section('glass-sim 阶段时长注入(动态 vs 固定回退)');
{
  const flow = new GlassFlow(SIM);
  const p5 = { ...piece(5), state: 'TEMPERING' };
  assert(flow.stageDurationOf(p5) === 85, '无注入回退固定 85s');
  flow.procParams = createProcessParams({});
  assert(flow.stageDurationOf({ ...piece(5), state: 'TEMPERING' }) === 85, '注入后 5mm 钢化 85s(一致)');
  assert(flow.stageDurationOf({ ...piece(4), state: 'TEMPERING' }) === 76, '注入后 4mm 钢化 76s');
  assert(flow.stageDurationOf({ ...piece(6), state: 'TEMPERING' }) === 94, '注入后 6mm 钢化 94s');
  assert(flow.stageDurationOf({ ...piece(5), state: 'EDGING' }) === 6, '非钢化阶段回退固定 6s');
  // 全链路:注入后 4mm 玻璃 TEMPERING 76s 迁移(非 85s);place 直接置态(跳过迁移链校验)
  const p4 = flow.createPiece({ width: 1.8, height: 2.4, type: { name: '白玻', thickness: 4, tint: 0x9fdcff }, orderType: '中空' });
  flow.place(p4.id, 'TEMPERING');
  p4.stateT = 0;
  flow.update(75);
  assert(p4.state === 'TEMPERING', '4mm 钢化 75s 未到 76s → 仍在钢化');
  flow.update(2);
  assert(p4.state === 'INSULATING', '4mm 钢化 77s → 已迁移(动态时长生效)');
}

section('temp-curve ctx.temperLoad 优先');
{
  const ts = new TempSim(SIM.tempCurve);
  ts.update(1, { temperingCount: 8, temperLoad: 8 }); // 与纯计数一致
  const baseLoad = ts.load;
  const ts2 = new TempSim(SIM.tempCurve);
  ts2.update(1, { temperingCount: 8, temperLoad: 16 }); // 厚度加权翻倍 → 负荷更高
  assert(ts2.load > baseLoad, 'temperLoad 更大 → 吸热负荷更高(温度曲线联动)');
  const ts3 = new TempSim(SIM.tempCurve);
  ts3.update(1, { temperingCount: 8 }); // 无 temperLoad → 回退计数
  assert(Math.abs(ts3.load - baseLoad) < 1e-9, '无 temperLoad 时与纯计数一致(向后兼容)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
