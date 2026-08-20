// scripts/test-press-release.mjs
// T-145 合片压合机"泄压回弹"完整周期节拍测试(配置契约 + 节拍纯函数 + 防御)
import { IGPRESS } from '../src/config/equipment-config.js';
import { pressReleaseCycle, gaugeAngleForMPa } from '../src/simulation/press-release.js';

let pass = 0, fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}`); }
};

console.log('① 配置契约(IGPRESS.release 段):');
{
  const r = IGPRESS.release;
  ok(!!r, 'release 段存在');
  ok(Number.isFinite(r.gaugeBase), `gaugeBase 有限(${r.gaugeBase})`);
  ok(Number.isFinite(r.gaugeMax), `gaugeMax 有限(${r.gaugeMax})`);
  ok(r.gaugeMax > r.gaugeBase, `gaugeMax (${r.gaugeMax}) > gaugeBase (${r.gaugeBase}) — 0MPa→满量程 0→2.5MPa`);
  ok(r.gaugeMaxMPa === 2.5, `gaugeMaxMPa = 2.5(中空线标准 0~2.5MPa 压力表,实际 ${r.gaugeMaxMPa})`);
  ok(r.gaugeHold > 0 && r.gaugeHold < r.gaugeMaxMPa, `gaugeHold 保压峰值 ∈ (0, 2.5)MPa(实际 ${r.gaugeHold})`);
  ok(r.gaugeRelease >= 0 && r.gaugeRelease < r.gaugeHold, `gaugeRelease 泄压后 < gaugeHold(实际 ${r.gaugeRelease})`);
  ok(r.gaugeHoldJitter > 0 && r.gaugeHoldJitter < r.gaugeHold, `gaugeHoldJitter 微脉动 ∈ (0, hold)MPa(实际 ${r.gaugeHoldJitter})`);
  ok(r.gearArc > 0, `gearArc 正(实际 ${r.gearArc})`);
  ok(r.rackTravel > 0, `rackTravel 正(实际 ${r.rackTravel})`);
  ok(r.accBase > r.accHold, `accBase (${r.accBase}) > accHold (${r.accHold}) — 皮囊充气 > 压缩`);
  ok(r.accPre > r.accHold && r.accPre < r.accBase, `accPre ∈ (accHold, accBase)(实际 ${r.accPre})`);
  ok(r.accRelease > r.accHold && r.accRelease <= r.accBase, `accRelease ∈ (accHold, accBase](实际 ${r.accRelease})`);
  ok(r.padBase > r.padPress && r.padPress > 0.98, `padBase > padPress > 0.98(实际 ${r.padBase}/${r.padPress})`);
}

console.log('② 阶段判定:idle/down/hold/up');
{
  // idle: plateDown = 0
  const r1 = pressReleaseCycle(0, IGPRESS, 0, 0);
  ok(r1.phase === 'idle', `plateDown=0 → idle(实际 ${r1.phase})`);
  // down: plateDown rising (0 → 0.5)
  const r2 = pressReleaseCycle(0, IGPRESS, 0.5, 0);
  ok(r2.phase === 'down', `plateDown 0→0.5 rising → down(实际 ${r2.phase})`);
  // hold: plateDown ≈ 1, no change
  const r3 = pressReleaseCycle(0, IGPRESS, 1.0, 1.0);
  ok(r3.phase === 'hold', `plateDown=1, prev=1 → hold(实际 ${r3.phase})`);
  // up: plateDown falling (1 → 0.5)
  const r4 = pressReleaseCycle(0, IGPRESS, 0.5, 1.0);
  ok(r4.phase === 'up', `plateDown 1→0.5 falling → up(实际 ${r4.phase})`);
}

console.log('③ 数值范围 + 关键点');
{
  // idle: gauge = gaugeBase
  const r0 = pressReleaseCycle(0, IGPRESS, 0, 0);
  ok(Math.abs(r0.gauge - IGPRESS.release.gaugeBase) < 1e-6, `idle gauge = gaugeBase(${r0.gauge})`);
  ok(Math.abs(r0.gear) < 1e-6, `idle gear = 0(实际 ${r0.gear})`);
  ok(Math.abs(r0.rackOffset) < 1e-6, `idle rackOffset = 0(实际 ${r0.rackOffset})`);
  ok(Math.abs(r0.accScale - IGPRESS.release.accBase) < 1e-6, `idle accScale = accBase(${r0.accScale})`);
  ok(Math.abs(r0.padScale - IGPRESS.release.padBase) < 1e-6, `idle padScale = padBase(${r0.padScale})`);

  // hold: gauge ≈ gaugeHold ± jitter
  const r1 = pressReleaseCycle(0, IGPRESS, 1.0, 1.0);
  const gHold = gaugeAngleForMPa(IGPRESS.release.gaugeHold, IGPRESS);
  ok(Math.abs(r1.gauge - gHold) < 1e-6, `hold gauge = gaugeAngle(1.85MPa) ≈ ${gHold.toFixed(4)} (实际 ${r1.gauge.toFixed(4)})`);
  ok(r1.accScale >= IGPRESS.release.accHold - 0.01 && r1.accScale <= IGPRESS.release.accPre, `hold accScale ∈ [accHold, accPre](实际 ${r1.accScale})`);

  // mid-press: 0.5 rising
  const r2 = pressReleaseCycle(0, IGPRESS, 0.5, 0);
  const gMid = IGPRESS.release.gaugeBase + (gHold - IGPRESS.release.gaugeBase) * 0.5;
  ok(Math.abs(r2.gauge - gMid) < 0.01, `mid-press rising gauge ≈ ${gMid.toFixed(4)}(实际 ${r2.gauge.toFixed(4)})`);
  ok(Math.abs(r2.gear - IGPRESS.release.gearArc * 0) < 0.01, `mid-press gear=0(plateDown=0.5 时 (2p-1)=0,实际 ${r2.gear.toFixed(4)})`);
  ok(Math.abs(r2.rackOffset) < 0.01, `mid-press rackOffset=0(实际 ${r2.rackOffset.toFixed(4)})`);

  // full down: 1.0 rising
  const r3 = pressReleaseCycle(0, IGPRESS, 1.0, 0.5);
  ok(Math.abs(r3.gear - IGPRESS.release.gearArc) < 0.01, `full-down rising gear = +gearArc(实际 ${r3.gear.toFixed(4)})`);
  ok(Math.abs(r3.rackOffset + IGPRESS.release.rackTravel) < 0.01, `full-down rackOffset = -rackTravel(实际 ${r3.rackOffset.toFixed(4)})`);
  ok(Math.abs(r3.padScale - IGPRESS.release.padPress) < 0.01, `full-down padScale = padPress(实际 ${r3.padScale.toFixed(4)})`);

  // mid up: 0.5 falling
  const r4 = pressReleaseCycle(0, IGPRESS, 0.5, 1.0);
  const gUpMid = gaugeAngleForMPa(IGPRESS.release.gaugeRelease, IGPRESS) + (gHold - gaugeAngleForMPa(IGPRESS.release.gaugeRelease, IGPRESS)) * 0.5;
  ok(Math.abs(r4.gauge - gUpMid) < 0.01, `mid-up falling gauge ≈ ${gUpMid.toFixed(4)}(实际 ${r4.gauge.toFixed(4)})`);
}

console.log('④ 防御:NaN/undefined/越界');
{
  const r1 = pressReleaseCycle(0, IGPRESS, NaN, 0);
  ok(Number.isFinite(r1.gauge) && Number.isFinite(r1.gear) && Number.isFinite(r1.accScale), `NaN plateDown → 全部有限`);
  const r2 = pressReleaseCycle(0, IGPRESS, undefined, null);
  ok(Number.isFinite(r2.gauge) && Number.isFinite(r2.accScale) && r2.phase === 'idle', `undefined plateDown → idle + 有限`);
  const r3 = pressReleaseCycle(NaN, IGPRESS, 0.5, 0);
  ok(Number.isFinite(r3.gauge), `NaN t → gauge 有限`);
  const r4 = pressReleaseCycle(0, IGPRESS, 5, -1); // 越界
  ok(r4.phase === 'hold' || r4.phase === 'idle' || r4.phase === 'down' || r4.phase === 'up', `越界 plateDown(5/-1) → 钳制到合法 phase (实际 ${r4.phase})`);
  // 缺 release 段
  const r5 = pressReleaseCycle(0, {}, 0.5, 0);
  ok(r5.phase === 'idle' && r5.gauge === 0, `缺 release 段 → 默认 idle(实际 ${r5.phase})`);
}

console.log('⑤ 压力表映射线性(0MPa→gaugeBase, 1.85MPa→gaugeHold, 2.5MPa→gaugeMax)');
{
  const r = IGPRESS.release;
  const g0 = gaugeAngleForMPa(0, IGPRESS);
  const g1 = gaugeAngleForMPa(r.gaugeHold, IGPRESS);
  const g2 = gaugeAngleForMPa(r.gaugeMaxMPa, IGPRESS);
  ok(Math.abs(g0 - r.gaugeBase) < 1e-6, `gaugeAngleForMPa(0) = gaugeBase(${g0.toFixed(4)})`);
  ok(Math.abs(g2 - r.gaugeMax) < 1e-6, `gaugeAngleForMPa(2.5) = gaugeMax(${g2.toFixed(4)})`);
  ok(g1 > g0 && g1 < g2, `gaugeAngleForMPa(1.85) ∈ (g0, g2)(${g1.toFixed(4)})`);
}

console.log('⑥ 保压期 jitter:同 plateDown, t 不同 → gauge 不同(微脉动)');
{
  const r1 = pressReleaseCycle(0, IGPRESS, 1.0, 1.0);
  const r2 = pressReleaseCycle(Math.PI / 6.5 / 2, IGPRESS, 1.0, 1.0);
  ok(Math.abs(r1.gauge - r2.gauge) > 0.001, `t=0 vs t=π/13 抖动幅度 > 0.001 rad(差值 ${Math.abs(r1.gauge - r2.gauge).toFixed(4)})`);
  const jitterAmp = (IGPRESS.release.gaugeHoldJitter / IGPRESS.release.gaugeMaxMPa) * (IGPRESS.release.gaugeMax - IGPRESS.release.gaugeBase);
  const r3 = pressReleaseCycle(0, IGPRESS, 1.0, 1.0);
  const r4 = pressReleaseCycle(Math.PI / 2 / 6.5, IGPRESS, 1.0, 1.0); // sin = 1
  // 极差 = |sin(π/2) - sin(0)| * jitterAmp = 1 * jitterAmp = jitterAmp(单边)
  ok(Math.abs(Math.abs(r4.gauge - r3.gauge) - jitterAmp) < 0.01, `t=π/13 极差 ≈ jitterAmp (单边 sin 0→1,实际差 ${Math.abs(r4.gauge - r3.gauge).toFixed(4)} ≈ ${jitterAmp.toFixed(4)})`);
}

console.log('⑦ 完整循环:idle→down→hold→up→idle(连续推进 plateDown + 模拟 t)');
{
  let prev = 0;
  let history = [];
  // 模拟一段压合 + 保压 + 抬起,plateDown 0→1(0.5s 爬)→1(0.5s 保)→0(0.5s 抬)
  const phases = [
    { t: 0.0, pd: 0.0 },
    { t: 0.1, pd: 0.2 },
    { t: 0.2, pd: 0.4 },
    { t: 0.3, pd: 0.6 },
    { t: 0.4, pd: 0.8 },
    { t: 0.5, pd: 1.0 },
    { t: 0.6, pd: 1.0 }, // hold
    { t: 0.7, pd: 1.0 }, // hold
    { t: 0.8, pd: 0.8 }, // up
    { t: 0.9, pd: 0.6 },
    { t: 1.0, pd: 0.4 },
    { t: 1.1, pd: 0.2 },
    { t: 1.2, pd: 0.0 }, // idle again
  ];
  for (const s of phases) {
    const r = pressReleaseCycle(s.t, IGPRESS, s.pd, prev);
    history.push({ ...s, ...r });
    prev = s.pd;
  }
  // 验证:idle 终态(最后 1 行)→ gauge=gaugeBase
  const last = history[history.length - 1];
  ok(Math.abs(last.gauge - IGPRESS.release.gaugeBase) < 0.01, `循环结束 idle gauge = gaugeBase(实际 ${last.gauge.toFixed(4)})`);
  // 验证:保压期 hold 阶段出现 ≥1 次
  const holdCount = history.filter(h => h.phase === 'hold').length;
  ok(holdCount >= 2, `保压期 hold 出现 ≥2 次(实际 ${holdCount})`);
  // 验证:爬压 down 阶段出现 ≥3 次
  const downCount = history.filter(h => h.phase === 'down').length;
  ok(downCount >= 3, `爬压 down 出现 ≥3 次(实际 ${downCount})`);
  // 验证:抬起 up 阶段出现 ≥3 次
  const upCount = history.filter(h => h.phase === 'up').length;
  ok(upCount >= 3, `抬起 up 出现 ≥3 次(实际 ${upCount})`);
  // 验证:整个循环无 NaN
  const anyNaN = history.some(h => !Number.isFinite(h.gauge) || !Number.isFinite(h.gear) || !Number.isFinite(h.accScale));
  ok(!anyNaN, '整个循环无 NaN');
  // 验证:皮囊 accScale 在合理范围
  const accMin = Math.min(...history.map(h => h.accScale));
  const accMax = Math.max(...history.map(h => h.accScale));
  ok(accMin >= IGPRESS.release.accHold - 0.01 && accMax <= IGPRESS.release.accBase + 0.01, `accScale ∈ [accHold, accBase]([${accMin.toFixed(4)}, ${accMax.toFixed(4)}])`);
}

console.log(`\n共 ${pass + fail} 项:通过 ${pass} / 失败 ${fail}`);
process.exit(fail > 0 ? 1 : 0);
