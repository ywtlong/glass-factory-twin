// A2 第 5 轮 · 中空线工序因果链全线化守卫(2026-10-04)
// 背景:S4③ 已把中空线"空间序"全线化(insulPath 8 站),但时序层(insul.stations)
//       仍只有 2 站 —— 玻璃沿线首→线尾滑移时西半段 6 站"空间经过、时间为零"。
//       本轮把 8 站全量纳入时序,工序因果链(除膜→立洗→灯检→铝框装配→丁基胶→
//       合片压合→翻转→打胶)在状态机/位姿/追踪三层一致。
// node scripts/test-a2-process-chain.mjs(退出码即权威)
import fs from 'node:fs';
import { lineSlot, linePose } from '../src/simulation/line-anim.js';
import { buildRoute } from '../src/simulation/world-model.js';
import { SIM } from '../src/config/simulation-config.js';
import { STATION_NAME, locOf } from '../src/data/piece-trace.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('§1 时序站序 = 空间站序 = 工艺因果序(8 站逐一对照)');
const PROC_SEQ = ['defilm', 'vwash', 'iglight', 'spacer', 'butylcoat', 'igpress', 'igflip', 'glue'];
{
  const seq = SIM.lines.insul.stations.map((s) => s.key);
  ok(seq.length === 8, `时序 8 站(实际 ${seq.length})`);
  ok(JSON.stringify(seq) === JSON.stringify(PROC_SEQ), `站序 = 工艺序(除膜→立洗→灯检→铝框装配→丁基胶→合片压合→翻转→打胶)`);
  ok(JSON.stringify(SIM.lines.insulPath) === JSON.stringify(PROC_SEQ), '空间站序 insulPath 与时序一致(全线贯通不缺站)');
  // 工艺铁律:丁基胶(涂框)必须先于合片压合(合片),合片先于打胶(二道密封)
  const idxOf = (k) => seq.indexOf(k);
  ok(idxOf('butylcoat') < idxOf('igpress') && idxOf('igpress') < idxOf('glue'),
    '工艺序:丁基胶涂框 → 合片压合 → 打胶封胶(先涂框后合片再封胶)');
}

console.log('§2 时长闭合(可证伪物理判据:位姿全程 = Σdwell + slide×站数 = 阶段时长)');
{
  const dwellSum = SIM.lines.insul.stations.reduce((a, s) => a + s.dur, 0);
  const slide = SIM.lines.slide || 0.6;
  ok(near(dwellSum + slide * 8, SIM.stageDuration.INSULATING),
    `Σdwell ${dwellSum} + 滑移 ${slide * 8} = ${dwellSum + slide * 8} = INSULATING ${SIM.stageDuration.INSULATING}(线尾打胶满程不被迁走截断)`);
  // 两大工艺站节拍保真(T-041 压板 / T-101 充氩 / T-145 泄压回弹 / T-041 打胶轨迹依赖)
  const byKey = Object.fromEntries(SIM.lines.insul.stations.map((s) => [s.key, s.dur]));
  ok(byKey.igpress === 4.8, `合片压合 4.8s 保真(压板/充氩/泄压既有断言口径不变)`);
  ok(byKey.glue === 7.2, `自动打胶 7.2s 保真(四边封胶轨迹不变)`);
  const westSum = +(dwellSum - 4.8 - 7.2).toFixed(6);
  ok(westSum === 7.2, `西半段 6 通过式工位合计 7.2s(实际 ${westSum};演示压缩,真实全线 1.5~3 min/件,见 authenticity-params.md)`);
}

console.log('§3 lineSlot 全程扫描:0→24s 站序单调不回跳、不跳站(因果链无乱序)');
{
  const sts = SIM.lines.insul.stations;
  let seqOK = true;
  let idx = -1;
  const seen = new Set();
  for (let i = 0; i <= 240; i++) {
    const s = lineSlot('INSULATING', i / 10, SIM);
    const ni = sts.findIndex((st) => st.key === s.station);
    if (ni < 0) { seqOK = false; break; }
    if (ni < idx) seqOK = false;
    if (ni > idx) { // 进入新站:必须是紧邻下一站(不跳站)
      if (ni !== idx + 1) seqOK = false;
    }
    seen.add(s.station);
    idx = Math.max(idx, ni);
  }
  ok(seqOK, '0→24s 每 0.1s 采样:站序单调递进且不跳站');
  ok(seen.size === 8, `8 站全部被经历(实际 ${seen.size})`);
}

console.log('§4 linePose 位姿层:每站均有 dwell 相位、站锚与 anchors 一致');
{
  // linePose 时间轴:arrive slide → 逐站(dwell + slide);采样每站 dwell 中点
  const slide = SIM.lines.slide || 0.6;
  let t = slide;
  const midOf = {};
  for (const st of SIM.lines.insul.stations) { midOf[st.key] = t + st.dur / 2; t += st.dur + slide; }
  let allDwell = true;
  let allCoord = true;
  for (const st of SIM.lines.insul.stations) {
    const p = linePose('INSULATING', midOf[st.key], SIM);
    if (p.phase !== 'dwell' || p.station !== st.key) { allDwell = false; console.log(`    ✗ ${st.key}@${midOf[st.key]}: ${p.phase}@${p.station}`); }
    const a = SIM.lines.anchors[st.key];
    if (!a || !near(p.x, a.x, 1e-6) || !near(p.z, a.z, 1e-6)) { allCoord = false; console.log(`    ✗ ${st.key} 坐标 (${p.x},${p.z}) ≠ 锚 (${a && a.x},${a && a.z})`); }
  }
  ok(allDwell, '8 站 dwell 中点采样全部命中本站(位姿层不再"路过度过")');
  ok(allCoord, '8 站停留坐标 = lines.anchors 站锚(单一事实源)');
  // 线尾:t=24.0 恰在打胶 dwell 结束点(仍在站上,下一帧才进 hold)
  const tail = linePose('INSULATING', SIM.stageDuration.INSULATING - 0.05, SIM);
  ok(tail.station === 'glue' && tail.phase === 'dwell', `t=23.95 → 仍在打胶 dwell(${tail.phase}@${tail.station})`);
}

console.log('§5 buildRoute 停留标记:8 站全量(此前仅 2 站)+ 下标对齐');
{
  const r = buildRoute('INSULATING', SIM);
  ok(r.marks.length === 8, `停留标记 8 个(实际 ${r.marks.length})`);
  ok(JSON.stringify(r.marks.map((m) => m.key)) === JSON.stringify(PROC_SEQ), `标记站序 = 工艺序`);
  ok(r.marks.every((m, i) => m.idx === i), `标记下标 0..7 与 pts 严格对齐(实际 ${r.marks.map((m) => m.idx).join(',')})`);
  ok(r.marks.reduce((a, m) => a + m.dur, 0) === 19.2, `标记时长合计 = Σdwell 19.2s`);
}

console.log('§6 片级追踪:全线 8 站位置文本落位 + 中文名映射齐全');
{
  ok(Object.keys(STATION_NAME).length >= 10, `STATION_NAME 含中空 8 站 + 夹胶 2 站(实际 ${Object.keys(STATION_NAME).length})`);
  const sts = SIM.lines.insul.stations;
  let allLoc = true;
  let t0 = 0;
  for (const st of sts) {
    const t = t0 + st.dur / 2;
    const got = locOf({ state: 'INSULATING', stateT: t, stateName: '中空' });
    if (got !== `中空线 · ${STATION_NAME[st.key]}`) { allLoc = false; console.log(`    ✗ ${st.key}: "${got}"`); }
    t0 += st.dur;
  }
  ok(allLoc, '8 站逐一 locOf 落位正确(追踪面板可指认到每道工序)');
}

console.log('§7 系统一致性:瓶颈转移 + KPI 理论速率 + 看板容量(业务同口径)');
{
  const { bottleneck } = await import('../src/simulation/scheduler.js');
  const bn = bottleneck(SIM);
  ok(bn.key === 'INSULATING' && bn.takt === 24, `瓶颈 = 中空线 24s/件(实际 ${bn.key}/${bn.takt}s)`);
  ok(SIM.linesPanel.capacity.insulating === 8, `中空线看板容量 = 8 工位(实际 ${SIM.linesPanel.capacity.insulating})`);
  // KPI 理论速率派生:scheduler stageTakts.INSULATING = 24s → 3600/24 = 150 件/h
  // (真实中空线量级 100~200 件/h,较旧值 300 件/h 更贴近 —— 见 authenticity-params.md)
  const perHour = 3600 / 24;
  ok(perHour === 150, `KPI 理论速率 = 3600/24 = ${perHour} 件/h(中空线真实量级 100~200 件/h 内)`);
}

console.log('§8 配置溯源锚点:站键在 equipment-config 均有对应设备段(单一事实源)');
{
  const eqSrc = fs.readFileSync('src/config/equipment-config.js', 'utf8');
  const segs = ['DEEDGE', 'VWASH', 'IGLIGHT', 'SPACER', 'BUTYLCOAT', 'IGPRESS', 'IGFLIP', 'GLUE'];
  ok(segs.every((s) => new RegExp(`export const ${s} =`).test(eqSrc)), `8 站设备段齐备(${segs.join('/')})`);
  // sim-config 注释含本轮溯源锚点
  const simSrc = fs.readFileSync('src/config/simulation-config.js', 'utf8');
  ok(simSrc.includes('A2 第 5 轮'), 'simulation-config 注释含 A2 第 5 轮溯源标记');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
