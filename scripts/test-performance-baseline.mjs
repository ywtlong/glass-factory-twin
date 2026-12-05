// 守卫:性能预算基线(第 3 轮过渡期债务清理)
// ---------------------------------------------------------------------------
// 被守卫对象:
//   ① src/core/fps-stats.js      —— fps 统计核(均值/分位数/两路互校),纯函数零依赖
//   ② scripts/measure-fps-cdp.mjs —— CDP 直连 fps 探针(10s rAF 实测 + __PERF__ 静态基线)
//   ③ docs/performance-report.md   —— 测量口径订正留痕(旧脚本字段名/采样口径缺陷)
//   ④ PLAN.md §6.1                 —— 新增"性能预算"基线节(mesh 基线 + fps 目标 + 采集工具)
//
// 为什么必须有这个守卫(纪律 G「删掉它,还有断言红吗」):
//   性能轮的典型失败模式是"探针打印了数字,但那数字是自己编的":
//   旧 measure-fps.mjs 就读 `scene.instanced`(对)却读 `renderer.drawCalls` 从错误层级取,
//   打印 undefined 仍判"可读";measure() 首轮秒退,10 s 采样名不副实。
//   故本守卫不吃"跑了没报错",而是喂**假帧序列**验统计核、喂**源码切片**验探针真的在采样。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { avgFpsFromStamps, gapQuantile, meterConsistency } from '../src/core/fps-stats.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ` (${detail})` : ''}`); }
  else { fail += 1; console.log(`  ✗ ${name}${detail ? ` (${detail})` : ''}`); }
}

console.log('性能预算基线守卫(test-performance-baseline)\n');

// ---------- Ⅰ 统计核:喂假帧序列(可证伪) ----------
console.log('Ⅰ 统计核 fps-stats(假时间戳,非运行时读数)');
{
  // 精确 60fps:16.666…ms 一帧,100 帧
  const s60 = Array.from({ length: 101 }, (_, i) => i * (1000 / 60));
  const a60 = avgFpsFromStamps(s60);
  ok(Math.abs(a60 - 60) < 0.01, '16.67ms 等间隔 → 均值 = 60.00', a60.toFixed(3));

  // 精确 30fps
  const s30 = Array.from({ length: 51 }, (_, i) => i * (1000 / 30));
  ok(Math.abs(avgFpsFromStamps(s30) - 30) < 0.01, '33.33ms 等间隔 → 均值 = 30.00');

  // 首尾同一时刻(跨度 0)必须 NaN,不得返回 0 冒充"测到了很低"
  const flat = [5, 5, 5, 5];
  ok(Number.isNaN(avgFpsFromStamps(flat)), '跨度为 0 → NaN(不得默认 0 / 不得判通过)');

  // 空集合 / 单帧 → NaN(纪律 D:空集合不得默认通过)
  ok(Number.isNaN(avgFpsFromStamps([])), '空集合 → NaN');
  ok(Number.isNaN(avgFpsFromStamps([1])), '单帧 → NaN');
  ok(Number.isNaN(gapQuantile([], 0.95)), '空集合分位数 → NaN');

  // 分位数:10 帧里有 1 帧卡顿 200ms,其余 16ms → p50=16,p95 必须被卡顿拉高
  const jitter = [0];
  for (let i = 1; i <= 20; i += 1) jitter.push(jitter[i - 1] + 16);
  jitter.push(jitter[jitter.length - 1] + 200);
  ok(gapQuantile(jitter, 0.5) === 16, 'p50 取中位帧间隔 16ms', gapQuantile(jitter, 0.5));
  ok(gapQuantile(jitter, 0.95) === 200, 'p95 被单次 200ms 卡顿拉高(分位数不是均值,能分辨卡顿)', gapQuantile(jitter, 0.95));
  ok(avgFpsFromStamps(jitter) < 60, '含长卡顿的序列均值必须低于 60', avgFpsFromStamps(jitter).toFixed(2));

  // 两路互校:meter 增量 100 vs 采样 101 帧 → 一致;差 10 → 不一致
  ok(meterConsistency(100, 101) === true, '两路互校:增量 100 / 采样 101 帧 → 一致');
  ok(meterConsistency(90, 101) === false, '两路互校:增量 90 / 采样 101 帧 → 不一致(必须报红)');
  ok(meterConsistency(NaN, 101) === false, '两路互校:增量缺失 → 不一致(不得默认通过)');
}

// ---------- Ⅱ 探针脚本:源码级断言(真的在采样,不是打印常量) ----------
console.log('\nⅡ 探针脚本 measure-fps-cdp.mjs(源码级)');
const probeSrc = fs.existsSync(path.join(root, 'scripts/measure-fps-cdp.mjs')) ? read('scripts/measure-fps-cdp.mjs') : '';
ok(probeSrc.length > 0, '脚本存在');
ok(/requestAnimationFrame\(\s*loop\s*\)/.test(probeSrc), '使用 requestAnimationFrame 逐帧采样(PLAN 原始要求)');
ok(/'--headless=new'/.test(probeSrc) && /--remote-debugging-port=/.test(probeSrc), '自带 headless Chrome + CDP 端口(不依赖 agent-browser 守护)');
ok(/s\.renderer\.drawCalls/.test(probeSrc), 'drawCalls 取自 s.renderer(drawCalls 在 renderer 子对象,场景对象只有 drawCallEstimate)');
ok(/s\.scene\.instanced/.test(probeSrc), 'instanced 取自 s.scene(collectSceneStats 真实字段名)');
ok(!/s\.scene\.drawCalls/.test(probeSrc), '未误用 s.scene.drawCalls(该字段不存在,旧脚本在此恒 undefined)');
ok(/sample\.frames\s*>=\s*2/.test(probeSrc), '判据含"采样帧数 ≥2"(空集合不得通过)');
ok(/spanMs\s*>=\s*SECS\s*\*\s*1000\s*\*\s*0\.9/.test(probeSrc), '判据含"采样跨度 ≥ 90% 目标时长"(防秒退冒充 10s 采样)');
ok(/meterConsistency|meterDeltaFrames - \(sample\.frames - 1\)/.test(probeSrc), '含两路互校断言(累计帧增量 vs 采样帧数)');
ok(/avgFps: span > 0/.test(probeSrc), '页面内采样器自算均值(span>0 才计算,防除零)');

// ---------- Ⅲ 旧脚本缺陷留存证据(防止后人回退到有缺陷的工具) ----------
console.log('\nⅢ 旧探针缺陷留痕(防止回退)');
const oldSrc = fs.existsSync(path.join(root, 'scripts/measure-fps.mjs')) ? read('scripts/measure-fps.mjs') : '';
if (oldSrc) {
  // 旧脚本用的是局部变量 sc(= s.scene),不是 s.scene —— 这正是它"读对了层级但字段名靠猜"的痕迹
  ok(/sc\.instanced/.test(oldSrc), '旧脚本 sc.instanced 字段名正确(说明不是全错,只是层级/字段混用)');
  ok(/s\.renderer\.drawCalls/.test(oldSrc) === false, '旧脚本确实未从 renderer 取 drawCalls(与本轮报告记载的缺陷一致)');
} else {
  ok(false, '旧脚本 measure-fps.mjs 不应被删除(本轮只新增不删,留作对照)');
}

// ---------- Ⅳ 报告与 PLAN 留痕 ----------
console.log('\nⅣ 文档留痕');
const report = read('docs/performance-report.md');
ok(report.includes('CDP'), '性能报告含 CDP 直连实测小节');
ok(/requestAnimationFrame/.test(report), '性能报告写明采样方式 = rAF 逐帧');
const plan = read('PLAN.md');
ok(/## 6\.1 性能预算/.test(plan), 'PLAN §6.1 性能预算节存在');
ok(plan.includes('measure-fps-cdp.mjs'), 'PLAN 列明 CDP 探针为正式采集工具');

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
