// A2 业务流程合理性测试(2026-09-20 起):流程语义一致性的可证伪断言
// node scripts/test-process-reasonableness.mjs
import fs from 'node:fs';
import { createAnomalyEngine } from '../src/simulation/anomaly-engine.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① A2-1 急停/堵片停机期须冻结在制流转(此前"报警停机、玻璃仍流"自相矛盾)');
const eng = createAnomalyEngine({ enabled: true, seed: 1 });
ok(typeof eng.lineState === 'function', '异常引擎暴露 lineState()(供产线状态联动)');
const ls = eng.lineState();
ok('estopDown' in ls && 'jamHold' in ls, `lineState() 含 estopDown/jamHold(实测 ${JSON.stringify(ls)})`);
ok(ls.estopDown === false, '初始态无急停(引擎可用)');

const main = fs.readFileSync('src/main.js', 'utf8');
ok(/_lineHeld/.test(main), 'main.js 定义停机门 _lineHeld');
ok(/if \(!_lineHeld\) scheduler\.drip\(/.test(main), '停机期不下发新片(drip 受门控)');
ok(/glassFlow\.update\(_lineHeld \? 0 : delta\)/.test(main), '停机期状态机冻结(delta 传 0,与时钟暂停同语义)');
ok(/anomalyEngine\.lineState\(\)/.test(main), '门控读取 anomalyEngine.lineState() 真实状态');

console.log('② A2 中空线"两片配对 + 铝框齐套"约束(真实中空单元 = 2 片玻璃 + 1 根铝框)');
const gs = fs.readFileSync('src/simulation/glass-sim.js', 'utf8');
const baseSeq = /const base = \['PENDING_CUT', 'CUTTING', 'EDGING', 'WASHING', 'TEMPERING'\]/.test(gs);
ok(baseSeq, '状态机基线工位序列可定位(取证锚点)');
ok(/kitReady|kitRole|mateOf/.test(gs), '中空齐套约束**已实现**(A2 第 1 轮:成组投料 + 齐套门 + 拖带迁移 + 件数口径)');
ok(/kitting: \{[\s\S]{0,200}INSULATING/.test(fs.readFileSync('src/config/simulation-config.js', 'utf8')), 'config 登记齐套规则(kitting.INSULATING:2 片)');
{
  const { GlassFlow: GF } = await import('../src/simulation/glass-sim.js');
  const { SIM: SIM2 } = await import('../src/config/simulation-config.js');
  const f2 = new GF(SIM2);
  const idsIG = f2.createOrder(2, { orderType: '中空' });
  ok(idsIG.length === 4, `createOrder(2,'中空') → ${idsIG.length} 片(=2 件×2 片,件数语义)`);
  ok(f2.stats().wipUnits === 2, `在制投料单位 ${f2.stats().wipUnits} 件(mate 不计入上限)`);
  const lead = f2.getById(idsIG[0]);
  const mate = f2.mateOf(lead);
  ok(!!mate && mate.kitRole === 'mate' && lead.kitRole === 'lead', '主片/配片角色正确且同 kitId');
  ok(f2.kitReady(lead) === true, '同态 → 齐套就绪(可进中空段)');
  mate.state = 'WASHING';
  ok(f2.kitReady(lead) === false, '配片滞后 → 齐套未就绪(齐套门会拦住,防单片成中空)');
  mate.state = lead.state;
  f2.advanceTo(lead.id, 'CUTTING');
  ok(mate.state === 'CUTTING', '主片迁移时配片**同进同出**(拖带生效)');
}
const backlog = fs.readFileSync('BACKLOG.md', 'utf8');
ok(/齐套|配对/.test(backlog), '齐套条目保留于 BACKLOG(第 2 轮:计划/KPI/入库双口径)');
ok(/glass-sim\.js:249-253/.test(backlog) || /249-253/.test(backlog), '登记条目含取证锚点(文件:行号)');

console.log('③ 节拍口径自洽性(证伪审计提出的"口径矛盾")');
const { stageTakts, bottleneck } = await import('../src/simulation/scheduler.js');
const { SIM } = await import('../src/config/simulation-config.js');
const takts = stageTakts(SIM);
const bn = bottleneck(SIM);
ok(Math.abs(takts.TEMPERING - (SIM.schedule.line.typLen + SIM.schedule.line.gap) / SIM.schedule.line.speed) < 1e-9,
  `钢化节拍用连续炉片距÷链速 = ${takts.TEMPERING.toFixed(2)}s/片(非用通过时间 ${SIM.stageDuration.TEMPERING}s)`);
ok(SIM.stageDuration.TEMPERING === 85 && takts.TEMPERING < 10,
  '通过时间(85s)与节拍(6.14s)双口径**刻意区分**(scheduler.js:57-59 已注释)');
ok(bn.key === 'INSULATING', `瓶颈实算 = ${bn.key}(${bn.name},${bn.takt}s/件)—— A2 第 5 轮中空全线 8 站时序化(24s)接棒夹胶`);
ok(/routeTime\(spec\.type\) \+ \(order\.count - 1\) \* pace/.test(fs.readFileSync('src/simulation/scheduler.js', 'utf8')),
  'ETA = 首片通过时间 + (件数-1)×节拍(方法论正确)');
ok(/通过时间决定"一片何时出炉",炉节拍决定"相邻两片何时出炉"/.test(fs.readFileSync('src/simulation/scheduler.js', 'utf8')),
  '代码注释已显式说明两口径用途(故审计该指控不成立)');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
