// 悬停拾取节流判定守卫（2026-12-03 轮）
// ---------------------------------------------------------------------------
// 为什么要有这个守卫：P-27 把悬停 raycast 改成 180ms 节流，但判定内联在渲染循环里，
//   M2 独立复核（12-03 13:44）判定「≤5.5 次/秒、拖动期 0」**不可证伪**（只有耗时、无时刻）。
// 本守卫的三层判据：
//   ① 语义：`hoverGate()` 与**改前内联条件**（参考实现）在一个覆盖边界的用例网格上逐例等价；
//   ② 参数对照：180ms / 150ms 两个门槛各自可移动即被抓（边界 179/180/181、149/150/151）；
//   ③ 接线：产品侧 `main.js` **确实消费**该纯函数（不是另写一套），且剥离后仍与 11-16 基线逐字节一致。
// 反向自证：把 4 个变异体喂**同一断言集**（runSuite），每个都必须被抓且首条失败归因互异。
// 用法：node scripts/test-hover-gate.mjs
import { readFileSync } from 'node:fs';
import { hoverGate, HOVER_GATE_SPEC } from '../src/sim/hover-gate.js';
import { stripUiBinding } from './_lib/mainjs-ui-binding.mjs';

let passed = 0;
let failed = 0;
function assert(cond, name, extra) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${extra !== undefined ? `  (got: ${JSON.stringify(extra)})` : ''}`);
  }
}

// 改前内联条件（参考实现 / oracle）：hoverDirty 恒为 true（本函数只判时间与拖动）
const legacy = (now, lastAt, dragging, dragEndAt, spec = HOVER_GATE_SPEC) => (
  !dragging && now - lastAt >= spec.minIntervalMs && now - dragEndAt >= spec.dragCooldownMs
);

// 用例网格：覆盖 180 / 150 两个门槛的前后各 1ms、拖动、冷却、非法输入
const CASES = [];
for (const last of [0, 1000, 9998.5, 10000]) {
  for (const dt of [0, 179, 179.9, 180, 180.1, 500]) CASES.push([10000 + dt, last, false, 0, `${dt}ms 后`]);
}
for (const dg of [0, 149, 149.9, 150, 150.1, 900]) CASES.push([10000, 0, false, 10000 - dg, `拖动结束 ${dg}ms`]);
for (const dg of [0, 150, 5000]) CASES.push([10000, 0, true, 10000 - dg, `拖动中（结束 ${dg}ms 前）`]);
CASES.push([NaN, 0, false, 0, 'now=NaN']);
CASES.push([10000, NaN, false, 0, 'lastAt=NaN']);
CASES.push([10000, 0, false, NaN, 'dragEndAt=NaN']);
CASES.push([10000, 0, false, 0, '常规']);

// 断言集：同一套代码喂「产品实现」与「变异体」，用于反向自证
function runSuite(gate, cases = CASES) {
  const fails = [];
  for (const [now, last, drag, end, label] of cases) {
    const got = gate(now, last, drag, end);
    const want = legacy(now, last, drag, end);
    if (got.run !== want) fails.push(`等价性 ${label}: got ${got.run} want ${want}`);
    // reason 归因（仅合法输入）
    if (Number.isFinite(now) && Number.isFinite(last) && Number.isFinite(end)) {
      const expectReason = drag ? 'dragging' : (now - last < 180 ? 'throttled' : (now - end < 150 ? 'cooldown' : 'ok'));
      if (got.reason !== expectReason) fails.push(`归因 ${label}: ${got.reason} ≠ ${expectReason}`);
    } else if (got.reason !== 'invalid') {
      fails.push(`归因 ${label}: 非法输入应报 invalid,实为 ${got.reason}`);
    }
  }
  return fails;
}

console.log('悬停拾取节流判定 · 守卫');

// ---------- ① 规格冻结 ----------
{
  console.log('① 规格');
  assert(HOVER_GATE_SPEC.minIntervalMs === 180, '节流下限 180ms（与 P-27 声称一致）', HOVER_GATE_SPEC.minIntervalMs);
  assert(HOVER_GATE_SPEC.dragCooldownMs === 150, '拖动冷却 150ms', HOVER_GATE_SPEC.dragCooldownMs);
  assert(Object.isFrozen(HOVER_GATE_SPEC), '规格冻结（防运行期被改写导致判据失效）');
}

// ---------- ② 与改前内联条件等价（逐例） ----------
{
  console.log('② 与改前内联条件逐例等价');
  const fails = runSuite(hoverGate);
  assert(fails.length === 0, `用例网格 ${CASES.length} 例全部等价`, fails.slice(0, 3));
}

// ---------- ③ 边界 / 参数对照 ----------
{
  console.log('③ 边界与参数对照');
  assert(hoverGate(10000, 9820, false, 0).run === true, '间隔恰 180ms → 放行');
  assert(hoverGate(10000, 9821, false, 0).run === false, '间隔 179ms → 拒绝');
  assert(hoverGate(10000, 9821, false, 0).reason === 'throttled', '179ms 归因为 throttled');
  assert(hoverGate(10000, 0, false, 9850).run === true, '拖动结束恰 150ms → 放行');
  assert(hoverGate(10000, 0, false, 9851).run === false, '拖动结束 149ms → 拒绝');
  assert(hoverGate(10000, 0, false, 9851).reason === 'cooldown', '149ms 归因为 cooldown');
  assert(hoverGate(10000, 0, true, 0).run === false, '拖动中 → 拒绝');
  assert(hoverGate(10000, 0, true, 0).reason === 'dragging', '拖动中归因为 dragging');
  // 参数对照：门槛被改动必须改变判定（证明断言真的在读规格，不是恒真）
  assert(hoverGate(10000, 9821, false, 0, { minIntervalMs: 179, dragCooldownMs: 150 }).run === true,
    'spec.minIntervalMs=179 → 179ms 用例翻转（参数敏感）');
  assert(hoverGate(10000, 0, false, 9851, { minIntervalMs: 180, dragCooldownMs: 149 }).run === true,
    'spec.dragCooldownMs=149 → 149ms 用例翻转（参数敏感）');
}

// ---------- ④ 反向自证：变异体喂同一断言集 ----------
{
  console.log('④ 反向自证（4 个变异体）');
  const mutants = {
    '无节流': (n, l, d, e) => hoverGate(n, -1e9, d, e),
    '无冷却': (n, l, d, e) => {
      const r = hoverGate(n, l, d, e);
      return r.reason === 'cooldown' ? { run: true, reason: 'ok' } : r;
    },
    '忽略拖动': (n, l, d, e) => hoverGate(n, l, false, e),
    '边界改成 >': (n, l, d, e) => hoverGate(n, l, d, e, { minIntervalMs: 181, dragCooldownMs: 151 }),
  };
  const firstFails = [];
  for (const [name, fn] of Object.entries(mutants)) {
    const f = runSuite(fn);
    assert(f.length > 0, `变异体「${name}」被同一断言集抓住（${f.length} 条失败）`, f.length);
    firstFails.push(f[0] || '');
  }
  assert(new Set(firstFails).size === firstFails.length, '4 个变异体首条失败归因互异（不是同一处触发）', firstFails);
  assert(runSuite(hoverGate).length === 0, '对照组（产品实现）在同一断言集上 0 失败');
}

// ---------- ⑤ 产品侧真实消费 + 剥离基线 ----------
{
  console.log('⑤ 产品侧接线与剥离基线');
  const main = readFileSync('src/main.js', 'utf8');
  const gateCalls = main.split('hoverGate(').length - 1;
  assert(gateCalls === 1, 'main.js 中 hoverGate( 恰出现 1 次（真实消费，不是摆设）', gateCalls);
  assert(main.includes("from './sim/hover-gate.js'"), 'main.js 从 src/sim/hover-gate.js 导入');
  assert(main.includes('HOVER_GATE_SPEC.minIntervalMs'), 'main.js 的 180ms 常量由规格派生（单一事实源）');
  assert(!/hoverDirty && !cameraDragging && _hoverNow - hoverRayAt/.test(main), '改前的内联条件已不存在（换据成功）');
  assert(main.includes('window.__HOVER_AT__'), '触发时刻取证钩子存在（仅耗时无法验证间隔）');
  assert(main.includes('window.__BOOTEND__'), '装配结束唯一锚点存在');

  // F-24（2026-12-17 第 3 轮）：真机探针的冷却窗参照钟必须是 controls 'end' 事件时刻。
  //   改前以 `await page.mouse.up()` 之后的 evaluate 读数为钟：软渲染一帧 ~1.1s 时 end→读数延迟 ~1.17s，
  //   会把合法的「end 后 1,174.7ms 触发」误算成「抬起后 3.7ms」（观察项的真因，见 BACKLOG F-24）。
  const probe = readFileSync('scripts/probe-hover-throttle.mjs', 'utf8');
  assert(probe.includes("addEventListener?.('end'") && probe.includes('__DRAG_END_AT__'),
    '探针以 controls end 事件时刻为冷却窗参照钟（__DRAG_END_AT__）');
  assert(!/afterUp\.length \? \+\(Math\.min\(\.\.\.afterUp\) - upAt\)/.test(probe),
    '改前以 upAt（mouse.up 之后的读数）为参照钟的算法已不存在（换据成功）');
  assert(probe.includes('firstGap >= 150 - 1'), '探针冷却窗判据是 150ms 硬阈值（不是改前的 ≥120 观察项）');

  const bak = readFileSync('scripts/_attic/_bak-pdca-20261116-0002/main.js', 'utf8');
  const stripped = stripUiBinding(main);
  assert(stripped === bak, `剥离本轮增量后与 11-16 基线逐字节一致（${Buffer.byteLength(stripped)} B）`,
    { stripped: Buffer.byteLength(stripped), bak: Buffer.byteLength(bak) });
  // 反向自证：跳过本轮剥离 ⇒ 必须不等于基线（证明第七批配对真的在起作用，不是「整文件忽略」）
  const skipped = stripUiBinding(main, { skip: 'hovergate' });
  assert(skipped !== bak, '跳过第七批剥离 ⇒ 与基线不等（配对未命中会被暴露）',
    { skipped: Buffer.byteLength(skipped) });
  assert(Buffer.byteLength(skipped) - Buffer.byteLength(bak) === 1979,
    '跳过后多出的字节 = 本轮增量 1,979 B（可对账）', Buffer.byteLength(skipped) - Buffer.byteLength(bak));

  // 第八批（U-20 工艺口径贯通，2026-12-04）反向自证：跳过 proctempo 剥离 ⇒ 多出 693 B。
  //   没有这条，`createProcessParams` 的 settings 接线即使被整段误删也不会有人发现
  //   （默认剥离路径照样全绿）—— 这正是"判据集漏一整个维度最隐蔽"。
  const skippedProc = stripUiBinding(main, { skip: 'proctempo' });
  assert(Buffer.byteLength(skippedProc) - Buffer.byteLength(bak) === 693,
    '跳过 proctempo 剥离 ⇒ 多出 693 B（第八批增量可对账）',
    Buffer.byteLength(skippedProc) - Buffer.byteLength(bak));
  assert(skippedProc !== stripped, '跳过 proctempo 与正常剥离结果必须不同（第八批真的在剥）');
  assert(main.includes('settings: { igVendorTempo: true, lamVendorTempo: true'),
    'main.js 真的开启了厂商口径节拍（不是只在纯逻辑里可实现）');
  assert(main.split('U20-PROCTEMPO').length - 1 === 2,
    'main.js 内 U20-PROCTEMPO 标记恰 2 处',
    main.split('U20-PROCTEMPO').length - 1);
}

console.log(`\n结果：${passed} 通过，${failed} 失败`);
if (failed > 0) {
  console.error('存在失败用例，退出码 1');
  process.exit(1);
}
console.log('悬停拾取节流判定守卫全部通过 ✓');
