// T-077 帧率实测冒烟测试(node 纯逻辑层,零 THREE 零 DOM)
// 验证:① normalizeFpsSettings 默认/部分覆盖/非法值防御
//      ② computeFps 纯函数:空/1 样本/同时间戳(0 跨度防除零)/60fps/30fps/窗口裁剪
//      ③ createFpsMeter 工厂:假时钟序列 → 窗口 fps 正确 + 累计统计(totalFrames/
//         elapsedMs/avgFps/min/max)+ 窗口滑出后 fps 反映新窗口
import { normalizeFpsSettings, computeFps, createFpsMeter } from '../src/core/fps-meter.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 0.6) => Math.abs(a - b) <= eps;

console.log('① normalizeFpsSettings:默认 / 部分覆盖 / 非法值防御');
{
  const d = normalizeFpsSettings();
  ok(d.windowSec === 1, '默认窗口 1s');
  ok(d.maxSamples === 240, '默认缓冲上限 240');
  const c = normalizeFpsSettings({ windowSec: 2, maxSamples: 500 });
  ok(c.windowSec === 2 && c.maxSamples === 500, '部分覆盖生效');
  const b = normalizeFpsSettings({ windowSec: 0, maxSamples: -1 });
  ok(b.windowSec === 1 && b.maxSamples === 240, '非法值(≤0)回退默认');
  const n = normalizeFpsSettings(null);
  ok(n.windowSec === 1, 'null 设置防御');
}

console.log('② computeFps 纯函数:边界 + 常规帧率');
{
  ok(computeFps([], 1000, 1) === 0, '空数组 → 0');
  ok(computeFps([500], 1000, 1) === 0, '单样本 → 0');
  ok(computeFps([100, 100], 1000, 1) === 0, '同时间戳(0 跨度)→ 0(防除零)');
  // 60fps 模拟:1 秒内 61 个样本(间隔 60 个)× 16.67ms
  const t60 = [];
  for (let i = 0; i <= 60; i += 1) t60.push(i * (1000 / 60));
  ok(near(computeFps(t60, 1000, 1), 60), `60 帧/秒窗口(实际 ${computeFps(t60, 1000, 1).toFixed(1)})`);
  // 30fps 模拟:1 秒内 31 个样本
  const t30 = [];
  for (let i = 0; i <= 30; i += 1) t30.push(i * (1000 / 30));
  ok(near(computeFps(t30, 1000, 1), 30), `30 帧/秒窗口(实际 ${computeFps(t30, 1000, 1).toFixed(1)})`);
  // 窗口裁剪:2 秒前旧样本不计数(now=2150,窗口 [1150,2150])
  const mixed = [1000, 2000, 2050, 2100, 2150]; // 1000 在窗口外
  ok(near(computeFps(mixed, 2150, 1), 20), `窗口裁剪:旧样本剔除,窗口内 4 样本/150ms → 20(实际 ${computeFps(mixed, 2150, 1).toFixed(1)})`);
}

console.log('③ createFpsMeter 工厂:假时钟 tick 序列 → 窗口/累计统计');
{
  // 60fps 持续 2 秒
  const m = createFpsMeter({ settings: { windowSec: 1 } });
  for (let i = 0; i < 121; i += 1) m.tick(i * (1000 / 60));
  let s = m.snapshot();
  ok(near(s.fps, 60), `窗口 fps ≈ 60(实际 ${s.fps})`);
  ok(s.totalFrames === 121, `累计帧数 121(实际 ${s.totalFrames})`);
  ok(near(s.elapsedMs, 2000, 20), `累计时长 ≈2000ms(实际 ${s.elapsedMs})`);
  ok(near(s.avgFps, 60, 2), `累计平均 fps ≈ 60(实际 ${s.avgFps})`);
  ok(s.minFps > 0 && s.maxFps >= s.minFps && s.maxFps <= 60.5, `极值合理(min ${s.minFps} / max ${s.maxFps})`);
  ok(s.frames >= 60 && s.frames <= 62, `窗口缓冲样本 ≈ 61(实际 ${s.frames})`);
  ok(s.spanMs >= 900 && s.spanMs <= 1100, `窗口跨度 ≈ 1s(实际 ${s.spanMs})`);

  // 窗口滑出:60fps 跑 1 秒后骤降 30fps 再跑 1 秒 → 窗口 fps 反映新速率
  const m2 = createFpsMeter({ settings: { windowSec: 1 } });
  for (let i = 0; i <= 60; i += 1) m2.tick(i * (1000 / 60)); // 0~1s @60
  for (let i = 1; i <= 30; i += 1) m2.tick(1000 + i * (1000 / 30)); // 1~2s @30
  s = m2.snapshot();
  ok(near(s.fps, 30), `窗口滑出:最近 1s @30fps(实际 ${s.fps})`);
  ok(s.totalFrames === 91, `累计帧数 91(实际 ${s.totalFrames})`);
  ok(near(s.avgFps, 45, 3), `累计平均介于两速率之间 ≈45(实际 ${s.avgFps})`);

  // 冷启动:仅 1 帧 → fps 0,不更新极值
  const m3 = createFpsMeter();
  m3.tick(100);
  s = m3.snapshot();
  ok(s.fps === 0 && s.minFps === 0, `冷启动 1 帧:fps=0 / minFps=0(不更新极值)`);

  // 浏览器兜底时钟:无 performance.now 时走 Date.now
  const bak = globalThis.performance;
  globalThis.performance = undefined;
  const m4 = createFpsMeter();
  const t0 = Date.now();
  m4.tick(t0);
  m4.tick(t0 + 16);
  s = m4.snapshot();
  ok(s.frames === 2, `无 performance 兜底 Date.now 仍可计数(${s.frames} 样本)`);
  globalThis.performance = bak;

  // maxSamples 上限防御:极端慢速缓冲不膨胀
  const m5 = createFpsMeter({ settings: { windowSec: 60, maxSamples: 10 } });
  for (let i = 0; i < 100; i += 1) m5.tick(i * 1000);
  ok(m5.snapshot().frames <= 11, `缓冲上限防御 ≤11(实际 ${m5.snapshot().frames})`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
