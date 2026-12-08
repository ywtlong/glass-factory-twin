// 性能预算基线 · 真实 fps 实测探针(CDP 直连版,零依赖)
// ---------------------------------------------------------------------------
// 为什么另起一个(而不是修 measure-fps.mjs):
//   measure-fps.mjs 走 agent-browser 守护进程,在部分环境里 Chrome 守护启动失败
//   (`Chrome exited early without writing DevToolsActivePort`),且其判据有两处口径缺陷
//   (见 PLAN.md §6.1「已知缺陷与订正」):
//     ① 读 `sc.instanced` / `r.drawCalls` —— collectSceneStats 的真实字段是
//        `instanced`(对)/`drawCallEstimate` 而非 `drawCalls`,渲染统计在 `renderer`
//        子对象下 ⇒ 旧脚本打印出 `undefined` 却仍算"可读";
//     ② `measure()` 里 `sampleFps()` 返回对象不含 `elapsedMs`,首轮秒退成"窗口 fps"快照
//        ⇒ 10 s 采样名不副实。
//   本脚本按 PLAN.md「requestAnimationFrame 采样 10s 取均值」的原始要求重写:
//   页面内注入采样器(每帧 rAF 记时间戳,按墙钟满 SECS 秒停止),取帧间隔均值/分位数,
//   并同时采集 __PERF__ 静态基线(mesh / IM / instances / drawCalls)。
//
// 用法:
//   node scripts/measure-fps-cdp.mjs                 # 采样 10s
//   node scripts/measure-fps-cdp.mjs --secs 6        # 自定义采样时长(≥3s)
//   MEASURE_BASE=http://127.0.0.1:5288/ node ...     # 指定 host(默认 5288 静态站)
//   node scripts/measure-fps-cdp.mjs --no-spawn      # 复用已在跑的 CDP 端口(CTRL_CDP 指定)
// 前置:dist 已构建;未给 --no-spawn 时脚本自行拉起 headless Chrome(端口 9333)。
//
// 输出:
//   - stdout 逐项报告  + 退出码(0 = 采样成功,1 = 采样失败/页面未就绪)
//   - docs/performance-cdp-<时间戳>.json(机器可读,供 PLAN/PROGRESS 引用)
//
// 口径声明(不要拿这些数字当"真机达标"):
//   headless + SwiftShader 软渲染的 fps 远低于真机 Chrome/Edge,本脚本产出的首要价值是
//   **同一环境下的版本间回归对比**(同机、同窗口、同场景),而非绝对 fps 达标判定。
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
// 统计核单一事实源:均值/分位数/两路互校与 test-performance-baseline 共用同一实现,
// 避免"探针一套算法、测试另一套"(那样守卫就只是验证了另一份代码)
import { avgFpsFromStamps, gapQuantile, meterConsistency } from '../src/core/fps-stats.js';

const argv = process.argv.slice(2);
const SECS = (() => {
  const i = argv.indexOf('--secs');
  const v = i >= 0 ? Number.parseInt(argv[i + 1], 10) : NaN;
  return Number.isFinite(v) && v >= 3 ? Math.min(v, 60) : 10;
})();
const NO_SPAWN = argv.includes('--no-spawn');
const BASE = process.env.MEASURE_BASE || 'http://127.0.0.1:5288/';
const CDP_PORT = Number.parseInt(process.env.CTRL_CDP || '9333', 10);
const CHROME = process.env.CHROME_BIN || 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const OUT_DIR = path.join(process.cwd(), 'docs');

const ts0 = new Date();
const stamp = `${ts0.getFullYear()}${String(ts0.getMonth() + 1).padStart(2, '0')}${String(ts0.getDate()).padStart(2, '0')}-${String(ts0.getHours()).padStart(2, '0')}${String(ts0.getMinutes()).padStart(2, '0')}${String(ts0.getSeconds()).padStart(2, '0')}`;

// ---------- 极简 CDP 客户端(仅 ws 部分,零依赖) ----------
// 用 node 内置 fetch 拿 /json/version 取 webSocketDebuggerUrl,再用 node:http upgrade 手搓 ws 帧。
// 为避免引入依赖,这里直接复用 globalThis.WebSocket(Node 22+ 内置)。
async function waitFor(fn, timeoutMs, stepMs = 250) {
  const t = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t > timeoutMs) return null;
    await new Promise((r) => setTimeout(r, stepMs));
  }
}

async function pageWsUrl() {
  const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, { method: 'GET' });
  const list = await r.json();
  const page = list.find((t) => t.type === 'page');
  return page ? page.webSocketDebuggerUrl : null;
}

function makeClient(ws) {
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); } catch { return; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
      else resolve(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    id += 1;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { send };
}

async function evalJs(client, expression, awaitPromise = false) {
  const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  if (r && r.exceptionDetails) throw new Error(r.exceptionDetails.text || '页面内脚本抛错');
  return r && r.result ? r.result.value : undefined;
}

// ---------- 页面内采样器 ----------
// 纯 rAF 计数:每帧 push performance.now();满 SECS 秒停止;把**原始时间戳**带回 node 侧,
// 均值/分位数一律由 fps-stats.js 计算(页面内不重复实现,防两套口径)。
//
// 2026-12-06 修真实缺陷(本轮实测抓出,判据"跨度 ≥ 90%"当场判红):
//   旧版 `var t0 = performance.now()` 在 **Promise 构造时**取基准,而第一帧要等下一次 rAF ——
//   软渲染 0.7 fps 下一帧就是 1.4 s,于是 t0 到首帧这 1.4 s 被算进窗口却没有任何样本;
//   循环又以 `t - t0 >= secs` 判停,结果**真实采样跨度 = 10 s − 首帧延迟**。
//   实测 10 s 目标只采到 5,778 ms(58%),而帧数、均值、分位数全都"看起来正常" ——
//   又是一次"数字对、口径错"。修法:t0 取**首帧时间戳**,让跨度从第一个样本算起。
function makeSampler(secs) {
  return `(function(){
  return new Promise(function(resolve){
    var m = window.__FPS__;
    var base = m ? m.snapshot() : null;
    var t0 = null;
    var stamps = [];
    function loop(){
      var t = performance.now();
      if (t0 === null) t0 = t;          // 基准 = 首帧时刻,不含"等第一帧"的空窗
      stamps.push(t);
      if (t - t0 < ${secs} * 1000) { requestAnimationFrame(loop); return; }
      var after = m ? m.snapshot() : null;
      resolve({
        stamps: stamps,
        meterDeltaFrames: (base && after) ? after.totalFrames - base.totalFrames : null,
        meterAfter: after
      });
    }
    requestAnimationFrame(loop);
  });
})()`;
}

// ---------- __PERF__ 静态基线(字段名按 perf-stats.js 的真实结构取) ----------
const PERF_EXPR = `(function(){
  if (typeof window.__PERF__ !== 'function') return { error: 'no __PERF__' };
  var s = window.__PERF__();
  return {
    mesh: s.scene.meshes,
    instanced: s.scene.instanced,
    instances: s.scene.instances,
    materialInstances: s.scene.materialInstances,
    drawCalls: s.renderer.drawCalls,
    triangles: s.renderer.triangles,
    frame: s.renderer.frame,
    topGroups: (s.topGroups || []).slice(0, 5).map(function(g){ return g.name + ':' + g.meshes; })
  };
})()`;

async function main() {
  let child = null;
  if (!NO_SPAWN) {
    const prof = path.join(process.env.TEMP || '/tmp', `gf-fps-${stamp}`);
    child = spawn(CHROME, [
      '--headless=new', '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--ignore-gpu-blocklist',
      `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${prof}`,
      '--no-proxy-server', '--hide-scrollbars', '--window-size=1440,810', 'about:blank',
    ], { stdio: 'ignore', detached: false });
    const up = await waitFor(async () => {
      try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`); return r.ok; } catch { return false; }
    }, 25000);
    if (!up) {
      console.error(`✗ Chrome CDP 未在 25s 内就绪(端口 ${CDP_PORT})`);
      try { child.kill(); } catch { /* ignore */ }
      process.exit(1);
    }
  }

  const wsUrl = await waitFor(pageWsUrl, 15000);
  if (!wsUrl) { console.error('✗ 未找到可用的 page target'); process.exit(1); }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', () => res());
    ws.addEventListener('error', (e) => rej(new Error('ws 连接失败')));
  });
  const client = makeClient(ws);
  await client.send('Runtime.enable');
  await client.send('Page.enable');

  console.log(`性能预算基线 · CDP 直连 fps 实测`);
  console.log(`  host = ${BASE}`);
  console.log(`  采样 = ${SECS}s(requestAnimationFrame 逐帧时间戳)`);
  console.log(`  口径 = headless + SwiftShader 软渲染,绝对值不可当真机达标;用途是同环境版本间回归对比\n`);

  // ① 导航 + 就绪
  await client.send('Page.navigate', { url: BASE });
  console.log('   导航完成,等待就绪…');
  const ready = await waitFor(async () => {
    try {
      const bootDone = await evalJs(client, `(() => { const b=document.body; if(!b) return 'nobody'; return (typeof window.__PERF__ === 'function' && !!document.querySelector('canvas')) ? 'ready' : (b.dataset.bootErr || 'booting'); })()`);
      return bootDone === 'ready' ? bootDone : null;
    } catch { /* 页面内脚本抛错则重试 */ return null; }
  }, 90000, 500);
  if (!ready) {
    const diag = await evalJs(client, `(() => ({ boot: document.body ? document.body.dataset.bootErr || '' : 'nobody', canvas: !!document.querySelector('canvas'), perf: typeof window.__PERF__ }))()`).catch(() => ({}));
    console.error(`✗ 页面 90s 内未就绪:${JSON.stringify(diag)}`);
    ws.close();
    process.exit(1);
  }
  console.log('① 页面就绪(__PERF__ 可调 + canvas 已挂)');

  // ② 热身:先让首帧编译/分帧加载走完(main.js 用 setTimeout(0) 分帧)
  await new Promise((r) => setTimeout(r, 4000));
  console.log('② 热身 4s(分帧加载 + 首帧编译抖动)');

  // ③ 正式采样(node 侧统一算统计核)
  const before = await evalJs(client, PERF_EXPR);
  const raw = await evalJs(client, makeSampler(SECS), true);
  const after = await evalJs(client, PERF_EXPR);
  const stamps = raw.stamps || [];
  const sample = {
    frames: stamps.length,
    spanMs: stamps.length >= 2 ? Math.round(stamps[stamps.length - 1] - stamps[0]) : 0,
    avgFps: Number.isNaN(avgFpsFromStamps(stamps)) ? 0 : Math.round(avgFpsFromStamps(stamps) * 10) / 10,
    gapP50: Math.round(gapQuantile(stamps, 0.5) * 100) / 100,
    gapP95: Math.round(gapQuantile(stamps, 0.95) * 100) / 100,
    gapMax: Math.round(gapQuantile(stamps, 1) * 100) / 100,
    meterDeltaFrames: raw.meterDeltaFrames,
  };
  console.log(`③ 采样 ${SECS}s:帧数 ${sample.frames} / 跨度 ${sample.spanMs}ms / 均值 fps ${sample.avgFps}`);
  console.log(`   帧间隔 p50=${sample.gapP50}ms p95=${sample.gapP95}ms max=${sample.gapMax}ms`);
  console.log(`   __FPS__ 累计帧增量 = ${sample.meterDeltaFrames}(与采样帧数一致性检查)`);

  // ④ 静态基线
  console.log(`\n④ __PERF__ 静态基线`);
  console.log(`   mesh=${after.mesh} / IM=${after.instanced} / instances=${after.instances} / 材质=${after.materialInstances} / drawCalls=${after.drawCalls} / tri=${after.triangles}`);
  console.log(`   大分组 Top5:${(after.topGroups || []).join(' , ')}`);

  // ⑤ 判据(可证伪)
  let pass = 0;
  let fail = 0;
  const ok = (cond, name, detail) => {
    if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ` (${detail})` : ''}`); }
    else { fail += 1; console.log(`  ✗ ${name}${detail ? ` (${detail})` : ''}`); }
  };
  console.log('\n⑤ 判据');
  ok(sample.frames >= 2, '采样帧数 ≥2(空集合不得默认通过)', `${sample.frames}`);
  ok(sample.spanMs >= SECS * 1000 * 0.9, `采样跨度 ≥ ${Math.round(SECS * 900)}ms(真按墙钟走满)`, `${sample.spanMs}ms`);
  ok(sample.avgFps > 0, '均值 fps > 0(渲染持续推进)', `${sample.avgFps}`);
  ok(Number.isFinite(after.mesh) && after.mesh > 0, 'mesh 数为有限正数', `${after.mesh}`);
  ok(Number.isFinite(after.instanced) && Number.isFinite(after.instances), 'IM/实例数字段可读(旧脚本此处恒 undefined)');
  ok(Number.isFinite(after.drawCalls) && after.drawCalls > 0, 'drawCalls 取自 renderer.info(非场景估算)', `${after.drawCalls}`);
  ok(Number.isFinite(sample.gapP95) && sample.gapP95 > 0, '帧间隔分位数可算(非空集合)');
  const meterOk = meterConsistency(sample.meterDeltaFrames, sample.frames);
  ok(meterOk, '__FPS__ 累计帧增量 ≈ 采样帧数−1(两条采样路径互校)', `${sample.meterDeltaFrames} vs ${sample.frames - 1}`);

  // ⑥ 落盘
  const out = {
    stamp,
    host: BASE,
    secs: SECS,
    renderer: 'headless + SwiftShader(软渲染)',
    fps: { avg: sample.avgFps, gapP50: sample.gapP50, gapP95: sample.gapP95, gapMax: sample.gapMax, frames: sample.frames, spanMs: sample.spanMs },
    perf: after,
    perfBefore: before,
    assertions: { pass, fail },
    caveat: 'headless 软渲染绝对值不代表真机达标,仅同环境回归对比用',
  };
  try {
    if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
    const f = path.join(OUT_DIR, `performance-cdp-${stamp}.json`);
    fs.writeFileSync(f, JSON.stringify(out, null, 2), 'utf8');
    console.log(`\n⑥ 已落盘:${f}`);
  } catch (e) {
    console.log(`\n⑥ 落盘失败(非阻塞):${e.message}`);
  }

  ws.close();
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  if (child) { try { child.kill(); } catch { /* ignore */ } }
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('✗ 探针异常:', e && e.message ? e.message : e);
  process.exit(1);
});
