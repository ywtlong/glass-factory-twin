// T-045 时钟系统冒烟测试:SimClock(1x/5x/30x 快进、暂停/播放、重置)
// 用法:node scripts/test-clock.mjs(纯逻辑,零 THREE,node 直接跑)
// 断言风格:与 test-glass-sim 等一致 —— 逐项跑断言,失败即抛错退出(exit 1)。
import { SimClock } from '../src/core/clock.js';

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
function approx(a, b, eps = 1e-9) {
  return Math.abs(a - b) <= eps;
}

console.log('T-045 SimClock 冒烟测试');

// ---------- ① 初始状态 ----------
{
  console.log('① 初始状态');
  const c = new SimClock();
  assert(c.speed === 1, '初始倍率 1x');
  assert(c.paused === false, '初始未暂停');
  assert(c.simTime === 0, '初始仿真时间 0');
  assert(Array.isArray(c._resets) && c._resets.length === 0, '初始无重置回调');
}

// ---------- ② tick 累积(1x) ----------
{
  console.log('② tick 累积(1x)');
  const c = new SimClock();
  let d = 0;
  d += c.tick(0.5);
  d += c.tick(0.25);
  d += c.tick(0.25);
  assert(approx(d, 1.0), '连续 tick 返回和 = 真实时长和(1x)', d);
  assert(approx(c.simTime, 1.0), 'simTime 累积 = 1.0', c.simTime);
  assert(approx(c.tick(0), 0), 'tick(0) 返回 0');
}

// ---------- ③ 倍率 ----------
{
  console.log('③ 倍率(1x/5x/30x)');
  const c = new SimClock();
  c.setSpeed(5);
  assert(c.speed === 5, 'setSpeed(5) 生效');
  assert(approx(c.tick(1), 5), '5x 时 tick(1) 返回 5');
  assert(approx(c.simTime, 5), '5x 时 simTime 累积 5', c.simTime);
  c.setSpeed(30);
  assert(approx(c.tick(0.5), 15), '30x 时 tick(0.5) 返回 15');
  assert(approx(c.simTime, 20), '30x 后 simTime = 20', c.simTime);
  // 30x 长跑:10 秒真实时间 → 300 秒仿真时间
  const c2 = new SimClock();
  c2.setSpeed(30);
  for (let i = 0; i < 100; i++) c2.tick(0.1); // 100 × 0.1s 真实 = 10s
  assert(approx(c2.simTime, 300, 1e-6), '30x 跑 10s 真实时间 → simTime=300', c2.simTime);
}

// ---------- ④ 非法输入防御 ----------
{
  console.log('④ 非法输入防御');
  const c = new SimClock();
  c.setSpeed(0);
  assert(c.speed === 1, 'setSpeed(0) 忽略(保持 1x)');
  c.setSpeed(-3);
  assert(c.speed === 1, 'setSpeed(-3) 忽略');
  c.setSpeed(Number.NaN);
  assert(c.speed === 1, 'setSpeed(NaN) 忽略');
  c.setSpeed(7.5); // 任意 >0 数值接受(演示档位之外也支持)
  assert(c.speed === 7.5, 'setSpeed(7.5) 接受(任意 >0 数值)');
  assert(approx(c.tick(-1), 0), 'tick(-1) 返回 0(负值钳 0)');
  assert(approx(c.tick(Number.NaN), 0), 'tick(NaN) 返回 0');
  assert(approx(c.simTime, 0), '非法 tick 不累积 simTime', c.simTime);
}

// ---------- ⑤ 暂停 / 播放 ----------
{
  console.log('⑤ 暂停 / 播放');
  const c = new SimClock();
  c.tick(2);
  c.togglePause();
  assert(c.paused === true, 'togglePause → 暂停');
  assert(approx(c.tick(1), 0), '暂停时 tick 返回 0');
  assert(approx(c.simTime, 2), '暂停时 simTime 不增', c.simTime);
  c.togglePause();
  assert(c.paused === false, 'togglePause → 播放');
  assert(approx(c.tick(1), 1), '恢复后 tick 正常');
  assert(approx(c.simTime, 3), '恢复后 simTime 继续累积', c.simTime);
  // setPaused 显式控制
  c.setPaused(true);
  assert(c.paused === true, 'setPaused(true) 暂停');
  c.setPaused(false);
  assert(c.paused === false, 'setPaused(false) 播放');
}

// ---------- ⑥ 重置 ----------
{
  console.log('⑥ 重置');
  const c = new SimClock();
  let calls = 0;
  let order = [];
  c.onReset(() => { calls += 1; order.push('a'); });
  c.onReset(() => { calls += 1; order.push('b'); });
  c.setSpeed(30);
  c.setPaused(true);
  c.tick(5); // 暂停中,不累积
  c.reset();
  assert(c.simTime === 0, 'reset 后 simTime=0');
  assert(c.speed === 1, 'reset 恢复 1x');
  assert(c.paused === false, 'reset 恢复播放');
  assert(calls === 2, 'reset 触发全部回调', calls);
  assert(order.join('') === 'ab', '回调按注册顺序执行', order.join(''));
  assert(approx(c.tick(1), 1), 'reset 后 tick 恢复 1x 语义');
  assert(approx(c.simTime, 1), 'reset 后 simTime 从 0 重新累积', c.simTime);
  // 回调内部可安全嵌套操作(如再次 reset?防死循环:回调中不再次 reset 即可,不测)
}

// ---------- ⑦ 链式调用 ----------
{
  console.log('⑦ 链式调用');
  const c = new SimClock();
  c.setSpeed(5).setPaused(true).togglePause();
  assert(c.speed === 5 && !c.paused, '链式 setSpeed→setPaused→togglePause 最终播放 5x');
  assert(c.onReset(() => {}) === c, 'onReset 返回 this');
  assert(c.reset() === c, 'reset 返回 this');
}

// ---------- 汇总 ----------
console.log(`\n结果:${passed} 通过,${failed} 失败`);
if (failed > 0) {
  console.error('存在失败用例,退出码 1');
  process.exit(1);
}
console.log('T-045 SimClock 冒烟测试全部通过 ✓');
