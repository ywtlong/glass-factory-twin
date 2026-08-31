// 性能预算基线 · 真实 fps 实测探针(第 3 轮过渡期债务清理新增正式工具)
// 用途:依据 PLAN.md §6.1「性能预算」—— 桌面 60fps / 笔记本 30fps 目标,B-102 演示档真实 fps 实测。
// 方法:浏览器内 requestAnimationFrame 采样 10s(排除首帧编译抖动),取 window.__FPS__.snapshot()
//       窗口 fps / 累计 avg / 极值;同时采集 __PERF__ 静态基线(mesh / instanced / instances / drawCalls)。
//
// 关键约束(来自 PLAN.md §6.1):
//   - 「本沙箱无头 fps 采样不可靠,须在真实浏览器(Chrome / Edge)实测」—— 本脚本为采集器/报告器,
//     须在真实浏览器访问 dev server(127.0.0.1:5199)或 dist 预览时运行,数值才有意义。
//   - 无头/软件渲染(SwiftShader)数值偏低属正常,仅供"渲染持续推进"证据,不作性能达标判据。
//
// 用法:
//   node scripts/measure-fps.mjs            # 高档采样 10s,输出 fps 基线 + perf 静态快照
//   node scripts/measure-fps.mjs --tiers    # 依次切 高/中/低 三档,各采样 10s 对比(相对关系)
//   node scripts/measure-fps.mjs --secs 5   # 自定义采样时长(默认 10s)
// 前置:dev server 已启动于 http://127.0.0.1:5199/(见 scripts/serve.mjs)。
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const AB = 'C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js';
const BASE = process.env.MEASURE_BASE || 'http://127.0.0.1:5199/';
const OUT = path.join(process.cwd(), 'docs', 'screenshots', 'FPS-真实性能基线.png');

// 解析命令行:--tiers / --secs <n>
const argv = process.argv.slice(2);
const DO_TIERS = argv.includes('--tiers');
let SECS = 10;
const si = argv.indexOf('--secs');
if (si >= 0 && argv[si + 1]) SECS = Math.max(3, parseInt(argv[si + 1], 10) || 10);

// agent-browser 封装(自带代理绕过环境)—— 从 probe-t077 沿用并经内存沉淀校验的稳定调用
function ab(args, timeout = 60000) {
  const r = spawnSync('node', [AB, ...args], {
    env: {
      ...process.env,
      AGENT_BROWSER_PROXY_BYPASS: 'localhost,127.0.0.1,::1',
      HTTP_PROXY: '',
      HTTPS_PROXY: '',
      NO_PROXY: '*',
    },
    encoding: 'utf8',
    timeout,
  });
  return { status: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim() };
}

const strip = (raw) => (raw || '').trim().replace(/^"|"$/g, '');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

// —— 采样:等待热身(warmSec)后读 __FPS__.snapshot()(窗口 fps 即真实帧率)—— 单行 eval 防换行静默失败
const PROBE_FPS = '(function(){var f=window.__FPS__;if(!f)return "noFPS";var s=f.snapshot();return [s.fps,s.totalFrames,s.avgFps,s.minFps,s.maxFps,s.spanMs,s.frames,s.windowSec].join("|");})()';
// —— perf 静态快照(mesh/instanced/instances/drawCalls/triangles)
const PROBE_PERF = '(function(){var p=window.__PERF__;if(!p)return "noPERF";var s=p();var sc=s.scene,r=s.renderer;return [sc.meshes,sc.instanced,sc.instances,sc.materialInstances,r.drawCalls,r.triangles,r.frame].join("|");})()';
// —— 当前档位(质量旋钮实时值)
const PROBE_QUAL = '(function(){var q=window.__QUALITY__;if(!q)return "noQ";return q.snapshot().current||"unknown";})()';
// —— 档位切换:点击质量栏对应按钮
const clickTier = (tier) => `(function(){var b=document.querySelector("#qualitybar button[data-q='${tier}']");if(!b)return "noBtn";b.click();return "ok";})()`;

function sampleFps() {
  const raw = strip(ab(['eval', PROBE_FPS]).stdout);
  if (raw === 'noFPS') return null;
  const p = raw.split('|').map(Number);
  return { fps: p[0], totalFrames: p[1], avgFps: p[2], minFps: p[3], maxFps: p[4], spanMs: p[5], frames: p[6], windowSec: p[7] };
}

function samplePerf() {
  const raw = strip(ab(['eval', PROBE_PERF]).stdout);
  if (raw === 'noPERF') return null;
  const p = raw.split('|').map(Number);
  return { meshes: p[0], instanced: p[1], instances: p[2], materialInstances: p[3], drawCalls: p[4], triangles: p[5], frame: p[6] };
}

function wait(ms) { ab(['wait', String(ms)]); }

console.log(`性能预算基线 · 无头软渲染 fps 采样(采样 ${SECS}s / 三档=${DO_TIERS ? '是' : '否'})`);
console.log(`目标 host:${BASE}\n`);

// ① 打开 + 就绪检查
console.log('① 打开页面 + 就绪检查');
let r = ab(['open', BASE]);
console.log('   open status:', r.status);
wait(2500);
const boot = ab(['eval', 'document.body.dataset.bootErr || "none"']);
ok(boot.stdout.includes('none'), `bootErr none(实际 ${boot.stdout.slice(0, 60)})`);
const fps0 = sampleFps();
ok(fps0 !== null, `__FPS__ 钩子就绪(可调用)`);
const hit = (fps0 && fps0.fps > 0);
ok(!!hit, `加载后窗口 fps > 0(${fps0 ? fps0.fps : 'N/A'},渲染持续推进)`);
ok(samplePerf() !== null, `__PERF__ 静态基线可读`);

// ② 热身:等待真正编译抖动平稳(软化启动),再正式采样
console.log(`② 热身 ${Math.min(2, SECS)}s 排除首帧编译抖动`);
wait(Math.min(2, SECS) * 1000);

// ③ 正式采样:靠 elapsedMs 累计判断是否覆盖约 SECS 秒(headless rAF 冻结时用 seq 兜底)
function measure(label) {
  const start = sampleFps();
  const t0 = start && start.totalFrames ? start.totalFrames : 0;
  const e0 = start && start.elapsedMs !== undefined ? start.elapsedMs : 0;
  const t1 = Date.now();
  // 非阻塞采样轮询,直到累计跨度达标
  let last = start;
  while (true) {
    last = sampleFps();
    const elapsed = last && last.totalFrames ? last.totalFrames - t0 : 0;
    const span = last && last.elapsedMs !== undefined ? last.elapsedMs - e0 : (Date.now() - t1);
    if (span >= SECS * 1000 || (span >= 3000 && Date.now() - t1 > SECS * 1000)) break;
    if (Date.now() - t1 > SECS * 1000 + 3000) break; // 兜底:超时即停
    wait(500);
  }
  const perf = samplePerf();
  return { label, fps: last ? last.fps : 0, avgFps: last ? last.avgFps : 0, minFps: last ? last.minFps : 0, maxFps: last ? last.maxFps : 0, perf };
}

const results = [];
console.log(`③ 采集基线(样本 ${SECS}s)`);
const base = measure('high');
console.log(`   [基线] 窗口fps=${base.fps} avg=${base.avgFps} min=${base.minFps} max=${base.maxFps}`);
results.push(base);

if (DO_TIERS) {
  for (const tier of ['medium', 'low']) {
    console.log(`   切 ${tier} ...`);
    ab(['eval', clickTier(tier)]);
    wait(800);
    const m = measure(tier);
    console.log(`   [${tier}] 窗口fps=${m.fps} avg=${m.avgFps} min=${m.minFps} max=${m.maxFps}`);
    results.push(m);
  }
  // 恢复高档 + 场景健康
  ab(['eval', clickTier('high')]);
  wait(500);
}

// ④ perf 静态基线
const perfBase = base.perf || samplePerf();
console.log(`\n④ __PERF__ 静态基线(基线档)`);
if (perfBase) {
  console.log(`   mesh=${perfBase.meshes} / IM=${perfBase.instanced} / instances=${perfBase.instances} / 材质=${perfBase.materialInstances} / drawCalls=${perfBase.drawCalls} / tri=${perfBase.triangles}`);
} else {
  ok(false, `__PERF__ 基线缺失`);
}

// ⑤ 报告摘要(供 PROGRESS 统计摘要 / docs/performance-report.md)
const baseFps = base.fps;
console.log(`\n══════════════════════════════════════════════`);
console.log(`报告(真实浏览器)采集结果`);
console.log(`  基线档窗口 fps = ${baseFps}(>0 渲染持续推进)`);
console.log(`  累计 avg = ${base.avgFps} / min = ${base.minFps} / max = ${base.maxFps}`);
console.log(`  静态基线 mesh = ${perfBase ? perfBase.meshes : 'N/A'} / IM = ${perfBase ? perfBase.instanced : 'N/A'} / instances = ${perfBase ? perfBase.instances : 'N/A'}`);
console.log(`  提示:headless/软件渲染数值偏低属正常,仅供持续推进证据;真实性能以 Chrome/Edge 实测为准。`);
console.log(`══════════════════════════════════════════════`);

// ⑥ 写入报告(追加到 docs/performance-report.md,按时间戳留档)
const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
const report = `\n## ${ts} · 无头软渲染 fps 采样(采样 ${SECS}s)\n` +
  `- 基线档窗口 fps=${baseFps} avg=${base.avgFps} min=${base.minFps} max=${base.maxFps}\n` +
  (perfBase ? `- 静态基线 mesh=${perfBase.meshes} / IM=${perfBase.instanced} / instances=${perfBase.instances} / drawCalls=${perfBase.drawCalls}\n` : '') +
  (DO_TIERS ? results.map((m) => `- ${m.label}: fps=${m.fps} avg=${m.avgFps}\n`).join('') : '') +
  `\n`;
try { fs.appendFileSync(path.join(process.cwd(), 'docs', 'performance-report.md'), report); } catch { /* 报告文件可缺失,非阻塞 */ }

// ⑦ 截图基线一并存
try {
  const s = ab(['screenshot', OUT]);
  if (s.status === 0 && fs.existsSync(OUT)) {
    const sz = fs.statSync(OUT).size;
    console.log(`   截图基线保存 ${Math.round(sz / 1024)}KB(${OUT})`);
  }
} catch { /* 截图可失败,非阻塞 */ }

ab(['close']);
console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
