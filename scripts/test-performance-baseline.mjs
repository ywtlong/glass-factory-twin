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

// 去注释(只留代码行):源码级断言若直接对全文做包含判断,会被**自己的说明性注释**误伤 ——
// 本项目已踩过多次(记忆 §五「全局 includes 会误伤」)。凡"不得出现某写法"的断言一律走这里。
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')   // 块注释
    .replace(/^\s*\/\/.*$/gm, '')       // 整行 // 注释
    .replace(/([^:])\/\/[^\n]*$/gm, '$1'); // 行尾注释(避开 http:// 之类)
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

  // 分位数:20 个帧间隔 = 17 个 16ms + 3 个 200ms 长卡顿 → p50=16,p95 必须取到 200。
  // 2026-12-06 订正(夹具错,不是实现错):原夹具把卡顿放在 21 个间隔里只留 **1** 次,
  //   而 p95 秩 = ceil(0.95×21) = 20,取的是**倒数第 2 小** —— 单个离群点在 p95 上
  //   **数学上就取不到**(穷举 2~200 个间隔均如此)。断言因此恒等价于"p95=稳定帧间隔",
  //   把被测对象钉死成一个永远判红的假缺陷。真实卡顿是连续几帧,改喂 3 次 200ms:
  //   秩 ceil(0.95×20)=19 → 第 19 小 = 200,且 p50 仍是 16,**两条断言都具有分辨力**。
  const jitter = [0];
  for (let i = 1; i <= 17; i += 1) jitter.push(jitter[i - 1] + 16);
  for (let i = 0; i < 3; i += 1) jitter.push(jitter[jitter.length - 1] + 200);
  ok(gapQuantile(jitter, 0.5) === 16, 'p50 取中位帧间隔 16ms', gapQuantile(jitter, 0.5));
  ok(gapQuantile(jitter, 0.95) === 200, 'p95 被连续长卡顿拉高(分位数不是均值,能分辨卡顿)', gapQuantile(jitter, 0.95));
  ok(gapQuantile(jitter, 0.95) > gapQuantile(jitter, 0.5), 'p95 严格大于 p50(否则分位数退化成常数,判红)');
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
// 2026-12-06 换据(不削弱):原断言要求「页面内采样器自算均值」(`avgFps: span > 0`)。
// 实测该口径**已被更好的实现取代**:采样器只回传原始时间戳,均值/分位数统一由
// `src/core/fps-stats.js` 在 node 侧算 —— 与守卫 Ⅰ 用的是**同一份实现**,口径唯一;
// 若在页面内再算一遍,反而会出现"两套算法各算各的"(正是本守卫要防的病)。
// 故改判「均值由统计核算 + 跨度非正时不得返回 0 冒充」,并保留"页面内确实逐帧记时间戳"。
ok(/require\(|import \{ avgFpsFromStamps/.test(probeSrc) && /avgFpsFromStamps\(stamps\)/.test(probeSrc),
  '均值由统计核 fps-stats 计算(口径唯一,不在页面内另算一套)');
ok(/Number\.isNaN\(avgFpsFromStamps\(stamps\)\) \? 0 :/.test(probeSrc),
  '跨度非正(空/单帧)→ 显式降级并留有痕迹,不得直接当 0 fps 上报');
ok(/stamps\.push\(t\)/.test(probeSrc), '页面内逐帧记录 performance.now() 时间戳(原始数据,不预先聚合)');
// 2026-12-06 新增(本轮实测抓出的真缺陷,防回退):
// 采样基准 t0 若在 Promise 构造时取,则"等第一帧"的空窗被算进窗口 ——
// 软渲染 0.7fps 下一帧 1.4s,10s 目标只实采 5,778ms(58%),而帧数/均值全"看起来正常"。
// 判据:必须存在 `t0 = null` 初值 + `if (t0 === null) t0 = t` 首帧赋值;
// 且不得再出现构造时即赋值的 `var t0 = performance.now()`。
ok(/var t0 = null;/.test(probeSrc), '采样基准 t0 初始为 null(不在构造时取时钟)');
ok(/if \(t0 === null\) t0 = t;/.test(probeSrc), '采样基准 t0 取首帧时间戳(跨度不含等首帧的空窗)');
ok(!/var t0 = performance\.now\(\)/.test(stripComments(probeSrc)), '未回退到"构造时取基准"(该写法实测只采到目标的 58%)');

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
