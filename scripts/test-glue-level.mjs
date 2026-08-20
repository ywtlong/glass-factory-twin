// T-149 打胶机 A/B 桶液位状态机 - 纯函数冒烟测试(node 18+, 零依赖)
// 验证项:
//   ① 配置契约(capacityA/B/ratio/initial/initialB/consumePerSec 范围 + 防御回退)
//   ② 初始液位(levelA=levelB=1.0)
//   ③ 推进液位: A:B = 10:1 同步消耗
//   ④ 钳制到 [0, 1]
//   ⑤ 容量换算: volumeA = levelA * capacityA
//   ⑥ 工厂 createGlueLevelMonitor(step / refill / setPaused / reset)
//   ⑦ 防御: NaN t / 缺 cfg / 非法字段 → 不抛错
//   ⑧ 1000 步长跑无 NaN
//   ⑨ 配比严格性: A 桶满到空与 B 桶满到空同步(levelA/levelB 同时为 0)
import assert from 'node:assert/strict';
import { glueLevelState, createGlueLevelMonitor, normalizeGlueLevelCfg } from '../src/simulation/glue-level.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; }
  else { fail++; console.error('FAIL:', msg); }
}

console.log('=== T-149 打胶机 A/B 桶液位状态机冒烟测试 ===');

// ① 配置契约 / 防御回退
{
  const s0 = glueLevelState({}, 0, null);
  ok(s0.capacityA === 200 && s0.capacityB === 20, '①默认 capacityA=200 capacityB=20');
  ok(s0.ratio === 10, '①默认 ratio=10');
  ok(s0.levelA === 1.0 && s0.levelB === 1.0, '①默认初始液位 1.0/1.0');
  // 防御: 非法字段
  const s1 = glueLevelState({ capacityA: 'x', ratio: null }, 0, null);
  ok(s1.capacityA === 200 && s1.ratio === 10, '①非法字段回退默认');
  // 防御: NaN t
  const s2 = glueLevelState({}, NaN, null);
  ok(Number.isFinite(s2.levelA), '①NaN t 防御回退(levelA 有限)');
  // 防御: 缺 cfg
  const s3 = glueLevelState(null, 1, null);
  ok(s3.capacityA === 200, '①缺 cfg 回退默认');
  // 防御: 缺 prev
  const s4 = glueLevelState({}, 5, undefined);
  ok(Number.isFinite(s4.levelA) && Number.isFinite(s4.levelB), '①缺 prev 不抛错');
}

// ② 初始液位 = 1.0
{
  const s = glueLevelState({}, 0, null);
  ok(s.levelA === 1.0 && s.levelB === 1.0, '②初始液位 levelA=1 levelB=1');
  ok(s.volumeA === 200 && s.volumeB === 20, '②初始体积 200L/20L');
}

// ③ 推进液位: A:B = 10:1 同步消耗
{
  // 1 仿真秒后: A 桶消耗 0.05L / 200L = 0.00025 frac
  //            B 桶消耗 0.05L / 20L / 10 = 0.00025 frac
  //   A 与 B 同步消耗 0.00025 frac
  const s = glueLevelState({ capacityA: 200, capacityB: 20, ratio: 10, consumePerSec: 0.05 }, 1, null);
  ok(Math.abs(s.levelA - 0.99975) < 1e-6, `③1s 推进 levelA=${s.levelA}(期望 0.99975)`);
  ok(Math.abs(s.levelB - 0.99975) < 1e-6, `③1s 推进 levelB=${s.levelB}(期望 0.99975)`);
  ok(Math.abs(s.levelA - s.levelB) < 1e-9, '③A:B 严格同步(levelA===levelB)');
}

// ④ 钳制到 [0, 1]
{
  // 极大消耗: 直接钳 0
  const s = glueLevelState({ capacityA: 10, capacityB: 1, ratio: 10, consumePerSec: 1000 }, 1, null);
  ok(s.levelA >= 0 && s.levelA <= 1, '④液位钳制 [0,1]');
  ok(s.levelB >= 0 && s.levelB <= 1, '④液位钳制 [0,1]');
}

// ⑤ 容量换算
{
  const s = glueLevelState({}, 0, { levelA: 0.5, levelB: 0.5, tLast: 0, capacityA: 200, capacityB: 20 });
  ok(s.volumeA === 100 && s.volumeB === 10, '⑤volumeA=100 volumeB=10 (level 0.5 * capacity)');
}

// ⑥ 工厂: step / refill / setPaused / reset
{
  const m = createGlueLevelMonitor({ capacityA: 200, capacityB: 20, ratio: 10, consumePerSec: 0.5 });
  const s0 = m.snapshot();
  ok(s0.levelA === 1.0 && s0.levelB === 1.0, '⑥工厂初始 1.0/1.0');
  // 1s × 1x 倍速, 工厂 t=1 dt=1 mul=1 → tNow=2(从 0 起跳 2s) → A 消耗 0.5L/200L * 2s = 0.005 frac
  m.step(1, 1, 1);
  const s1 = m.snapshot();
  ok(Math.abs(s1.levelA - 0.995) < 1e-6, `⑥step(1,1,1) levelA=${s1.levelA}(期望 0.995)`);
  ok(s1.levelA === s1.levelB, '⑥step 后 A:B 同步');
  // 5x 倍速
  m.step(2, 1, 5);
  const s2 = m.snapshot();
  ok(s2.levelA < s1.levelA, '⑥5x 倍速消耗更快');
  // 手动 refill
  m.refill();
  const sR = m.snapshot();
  ok(sR.levelA === 1.0 && sR.levelB === 1.0, '⑥refill 回满');
  // 暂停
  m.setPaused(true);
  const sP = m.snapshot();
  const sP2 = m.step(10, 1, 1);
  ok(sP2.levelA === sP.levelA, '⑥setPaused(true) 冻结推进');
  m.setPaused(false);
  // reset
  m.reset();
  const sRst = m.snapshot();
  ok(sRst.levelA === 1.0 && sRst.levelB === 1.0, '⑥reset 回满');
}

// ⑦ 防御: 非法值/越界
{
  let safe = true;
  try {
    glueLevelState({ capacityA: -10, ratio: -1, consumePerSec: NaN }, -1, null);
    glueLevelState(null, -1e9, null);
    glueLevelState(undefined, undefined, undefined);
    glueLevelState({}, 0, { levelA: NaN, levelB: -1 }); // 缺 tLast/非法液位
  } catch (e) { safe = false; }
  ok(safe, '⑦极值/非法输入不抛错');
  // 非法液位回退默认
  const s = glueLevelState({}, 0, { levelA: NaN, levelB: -1, tLast: 0 });
  ok(s.levelA === 1.0, '⑦非法液位回退默认 1.0');
}

// ⑧ 1000 步长跑无 NaN
{
  const m = createGlueLevelMonitor({ consumePerSec: 0.5 });
  let anyNaN = false;
  for (let i = 0; i < 1000; i++) {
    const s = m.step(i, 0.1, 1);
    if (!Number.isFinite(s.levelA) || !Number.isFinite(s.levelB)) { anyNaN = true; break; }
  }
  ok(!anyNaN, '⑧1000 步长跑无 NaN');
  // 长期: 0.5 L/s × 100s = 50L / 200L = 0.25 frac 消耗
  const final = m.snapshot();
  ok(final.levelA >= 0 && final.levelA <= 1, '⑧长跑液位在 [0,1]');
}

// ⑨ 配比严格性: A 桶满到空与 B 桶满到空同步
{
  // 加速消耗, 让两桶都到达 0
  const m = createGlueLevelMonitor({ capacityA: 10, capacityB: 1, ratio: 10, consumePerSec: 5 });
  // 5 L/s × 2s = 10L, A 桶用完
  for (let i = 0; i < 20; i++) m.step(i, 0.1, 1);
  const s = m.snapshot();
  ok(s.levelA === 0 && s.levelB === 0, `⑨A:B 同步耗尽 levelA=${s.levelA} levelB=${s.levelB}`);
}

console.log(`\n=== T-149 测试结果: ${pass} passed, ${fail} failed ===`);
if (fail > 0) process.exit(1);
