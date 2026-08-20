// 生产异常引擎测试(U-03):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、确定性复现、4 类事件类型覆盖、estop 停机/自动复位状态机、
// 缺陷配额(崩边/返工 → rejects 真实来源)、minGap 防风暴、模板对齐、
// AlarmCenter.inject(真实事件注入/同源去重/缺字段拒绝)、KpiSim 缺陷配额优先。
import { createAnomalyEngine, normalizeAnomalyOpts, defaultSources, alignTemplates } from '../src/simulation/anomaly-engine.js';
import { AlarmCenter } from '../src/data/alarm.js';
import { KpiSim } from '../src/data/kpi.js';
import { SIM } from '../src/config/simulation-config.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// 快速推进到首事件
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

section('配置归一');
{
  const o0 = normalizeAnomalyOpts({});
  assert(o0.enabled === true && o0.seed === 20260819 && o0.pace === 1, '默认配置');
  assert(o0.sources.length === 4, `默认 4 类异常源,实际 ${o0.sources.length}`);
  const o1 = normalizeAnomalyOpts({ seed: 1, pace: 5, enabled: false, sources: [] });
  assert(o1.enabled === false && o1.pace === 5 && o1.sources.length === 4, 'enabled:false/pace 生效,空 sources 回退默认');
  const types = defaultSources().map((s) => s.type);
  assert(['edge_chipping', 'roller_jam', 'estop', 'rework'].every((t) => types.includes(t)), '4 类源类型齐全');
}

section('确定性复现(同种子同序列)');
{
  const run = (seed) => {
    const eng = createAnomalyEngine({ settings: { seed } });
    return runUntil(eng, 400).map((e) => `${e.type}@${e.at}`);
  };
  const a = run(20260819);
  const b = run(20260819);
  assert(JSON.stringify(a) === JSON.stringify(b), '同种子应产生相同事件序列');
  assert(a.length > 0, '400s 内应产生事件');
  const c = run(1);
  assert(JSON.stringify(a) !== JSON.stringify(c), '不同种子应产生不同序列');
}

section('4 类事件类型覆盖(快速节奏)');
{
  const eng = createAnomalyEngine({
    settings: { seed: 7, pace: 3, sources: defaultSources().map((s) => ({ ...s, firstAt: 5, every: 6, rate: 1 })) },
  });
  const evs = runUntil(eng, 60);
  const types = new Set(evs.map((e) => e.type));
  assert(types.has('edge_chipping'), '应产生磨边崩边');
  assert(types.has('roller_jam'), '应产生辊道堵片');
  assert(types.has('estop'), '应产生急停');
  assert(types.has('rework'), '应产生返工回流');
  const ev0 = evs[0];
  assert(ev0.id && ev0.device && ev0.level && ev0.text, '事件应含 id/device/level/text');
}

section('estop 停机状态机');
{
  const eng = createAnomalyEngine({
    settings: { seed: 3, pace: 2, sources: [defaultSources().find((s) => s.type === 'estop')].map((s) => ({ ...s, firstAt: 5, every: 10, rate: 1, holdDown: 8 })) },
  });
  const evs = runUntil(eng, 6);
  assert(evs.some((e) => e.type === 'estop'), '应触发急停');
  const st1 = eng.snapshot();
  assert(st1.estopDown === true, '急停后应停机');
  assert(st1.counts.estop === 1, '急停计数 1');
  // 停机期内其他源不触发(此处仅 estop 源,验证复位)
  const more = runUntil(eng, 14);
  const reset = more.find((e) => e.type === 'estop_reset');
  assert(!!reset, 'holdDown 后应自动复位(estop_reset 事件)');
  assert(eng.snapshot().estopDown === false, '复位后应恢复运行');
}

section('缺陷配额(良率真实来源)');
{
  const eng = createAnomalyEngine({
    settings: { seed: 11, pace: 2, sources: defaultSources().map((s) => ({ ...s, firstAt: 4, every: 5, rate: 1 })) },
  });
  runUntil(eng, 30);
  const s = eng.snapshot();
  // chipping + rework 为 defect 源 → 配额应 ≥ 二者次数之和,且 ≤ 事件数
  const defectTypes = ['edge_chipping', 'rework'];
  const defectCount = s.counts.edge_chipping + s.counts.rework;
  assert(s.defectQuota === defectCount, `缺陷配额应等于崩边+返工次数(${defectCount}),实际 ${s.defectQuota}`);
  const q1 = eng.takeDefectQuota();
  assert(q1 === defectCount, 'takeDefectQuota 应返回全部配额');
  assert(eng.snapshot().defectQuota === 0, '消费后配额清零');
  assert(eng.takeDefectQuota() === 0, '再取应为 0(幂等)');
}

section('minGap 防风暴');
{
  const eng = createAnomalyEngine({
    settings: { seed: 5, pace: 1, sources: [defaultSources().find((s) => s.type === 'rework')].map((s) => ({ ...s, firstAt: 10, every: 1, rate: 1, minGap: 30 })) },
  });
  const evs = runUntil(eng, 60);
  const reworks = evs.filter((e) => e.type === 'rework');
  assert(reworks.length >= 1, '应有返工事件');
  const ats = reworks.map((e) => e.at);
  for (let i = 1; i < ats.length; i++) {
    assert(ats[i] - ats[i - 1] >= 29, `同源间隔应 ≥ minGap(实际 ${(ats[i] - ats[i - 1]).toFixed(1)})`);
  }
}

section('模板对齐(production-data)');
{
  const aligned = alignTemplates();
  assert(aligned.length === 4, '应对齐 4 个模板');
  assert(aligned.every((a) => a.engineType === a.templateId), '每个模板都应找到对应引擎源');
}

section('AlarmCenter.inject(真实事件注入)');
{
  const ac = new AlarmCenter(SIM.alarm);
  const ev = ac.inject({ id: 'edge_chipping', device: 'edging', name: '磨边崩边', level: 'warn', text: '磨边崩边 · 剔次品入离线料箱' });
  assert(!!ev && ev.state === 'active' && ev.device === 'edging', 'inject 应产生 active 事件');
  const dup = ac.inject({ id: 'edge_chipping', device: 'edging', name: '磨边崩边', level: 'warn', text: 'x' });
  assert(dup === null, '同源未恢复事件应去重(返回 null)');
  assert(ac.inject({ id: 'x', device: '' }) === null, '缺 device 应拒绝');
  assert(ac.inject(null) === null, 'null 应拒绝');
  assert(ac.inject({ id: 'noDevice', name: 'n' }) === null, '缺 device 的完整校验');
  // ack 后同源可再注入
  ac.ack(ev.id);
  const ev2 = ac.inject({ id: 'edge_chipping', device: 'edging', name: '磨边崩边', level: 'alarm', text: '再次崩边' });
  assert(!!ev2 && ev2.level === 'alarm', 'ack 后同源应可再注入且 level 生效');
}

section('KpiSim 缺陷配额优先(良率真实来源)');
{
  const k = new KpiSim(SIM.kpi);
  // 无配额 → 随机判定(与旧行为一致)
  k.update(1, { finished: 1, perState: {} });
  assert(k.output === 1 && (k.good + k.rejects) === 1, '完工 1 片应计入产出');
  // 有配额 → 优先 rejects
  k.update(1, { finished: 3, perState: {}, defectQuota: 2 });
  assert(k.rejects >= 2, `2 个配额应至少 2 片 rejects,实际 ${k.rejects}`);
  assert(k.output === 3, '产出应随完工增长');
  // 配额耗尽后恢复随机
  const before = k.rejects;
  k.update(1, { finished: 4, perState: {}, defectQuota: 0 });
  assert(k.output === 4 && k.rejects === before, '无配额时应回退随机判定(不影响 rejects)');
  // 全缺陷场景:quality 应真实下降
  const k2 = new KpiSim(SIM.kpi);
  k2.update(1, { finished: 4, perState: {}, defectQuota: 4 });
  assert(k2.rejects === 4 && k2.good === 0 && k2.quality < 0.1, '4 片全缺陷 → 良率≈0');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
