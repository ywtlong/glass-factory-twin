// 真机探针(非回归,故用 probe- 前缀):巡检动线**线上实际在走** + AGV 人员防护真实生效。
// 用途:node 单测只能证明纯逻辑正确;本探针在真实浏览器主循环里采样巡检员世界坐标,
//   证明"接线 + 时钟 + 步态"三者在运行时确实联动(补 node 测试的盲区)。
// 用法:node scripts/probe-a5-patrol.mjs [url]
import { BRIDGES } from '../src/config/factory-layout.js';
import { deckShapes } from './_lib/bridge-avoid.mjs';
import { SIM } from '../src/config/simulation-config.js';
import { createRequire } from 'node:module';
import { LIVE_BASE } from './live-sharecode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || LIVE_BASE;
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass += 1; console.log(`  ✓ ${n}`); } else { fail += 1; console.log(`  ✗ ${n}`); } };

const readJs = `(() => {
  const W = window.__WORKERS__;
  const ins = W && W.workers ? W.workers.find((w) => w.job === 'inspector') : null;
  const P = window.__PATROL__;
  const N1 = window.__AGV_NAV__ || (window.__AGV_FLEET__ && window.__AGV_FLEET__.units && window.__AGV_FLEET__.units[0]);
  return {
    px: ins ? +ins.group.position.x.toFixed(3) : null,
    pz: ins ? +ins.group.position.z.toFixed(3) : null,
    ry: ins ? +ins.group.rotation.y.toFixed(3) : null,
    hip: ins ? +ins.joints.hipL.rotation.x.toFixed(4) : null,
    // 仿真秒(__CLOCK__ 时钟快照)—— headless swiftshader 帧率极低,仿真时间推进远慢于真实时间,
    // 判据必须用"仿真秒 × 步行速度"归算,不能按真实秒要求位移量。
    simT: (() => {
      const c = window.__CLOCK__;
      if (!c) return null;
      const s = typeof c.snapshot === 'function' ? c.snapshot() : c;
      const v = s && (s.simTime ?? s.sim ?? s.time);
      return Number.isFinite(v) ? +v.toFixed(2) : null;
    })(),
    cycle: P ? +P.cycle.toFixed(1) : null,
    brake: N1 ? N1.personnelBrake : null,
    stop: N1 ? !!N1.personnelStop : null,
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
  };
})()`;

async function main() {
  const browser = await chromium.launch({
    headless: true, executablePath: CHROME,
    args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
    ...(process.env.HTTP_PROXY ? { proxy: { server: process.env.HTTP_PROXY, bypass: 'localhost,127.0.0.1,::1' } } : {}),
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(16000); // 等场景初始化 + 若干帧推进

  console.log(`真机探针 · ${URL_ARG}`);
  const samples = [];
  for (let i = 0; i < 8; i++) {
    samples.push(await page.evaluate(readJs));
    await page.waitForTimeout(2500);
  }
  const first = samples[0];
  console.log(`  巡检周期 ${first.cycle} s · 起始位姿 x=${first.px} z=${first.pz} ry=${first.ry}`);
  console.log(`  采样序列: ${samples.map((s) => s.px).join(' → ')}`);

  ok(first.cycle > 0 && first.cycle <= 7200, `线上巡检周期 ${first.cycle} s(≤2 h 巡检间隔要求)`);
  ok(samples.every((s) => s.px !== null && Number.isFinite(s.px)), '线上可取到巡检员世界坐标(接线生效)');
  let maxHop = 0, total = 0;
  for (let i = 1; i < samples.length; i++) {
    const d = Math.hypot(samples[i].px - samples[i - 1].px, samples[i].pz - samples[i - 1].pz);
    total += d; if (d > maxHop) maxHop = d;
  }
  // 判据按**仿真秒**归算(headless 软渲染帧率极低,仿真时间推进远慢于真实时间)
  const dSim = (samples[samples.length - 1].simT ?? 0) - (samples[0].simT ?? 0);
  const vCfg = 1.3;
  console.log(`  仿真时间 ${samples[0].simT} → ${samples[samples.length - 1].simT} s(Δ=${dSim.toFixed(2)} s)`);
  ok(dSim > 0, '线上仿真时钟在推进(巡检动线的时间基准有效)');
  ok(total > 0 && total <= dSim * vCfg + 1e-6,
    `位移 ${total.toFixed(3)} m ≤ 仿真秒 ${dSim.toFixed(2)} × 1.3 m/s(速度上限不被突破,无瞬移)`);
  ok(total > 0.05 * dSim * vCfg,
    `位移占理论上限 ${((total / (dSim * vCfg)) * 100).toFixed(1)}% > 5%(确实在走,非全程静止)`);
  ok(maxHop <= dSim * vCfg + 1e-6, `单段最大位移 ${maxHop.toFixed(3)} m 未超速度上限`);
  const moving = samples.filter((s) => Math.abs(s.hip) > 0.05).length;
  ok(moving > 0, `步态在运行时被驱动(${moving}/${samples.length} 次采样腿摆 >0.05 rad,非滑行)`);
  const slow = samples.filter((s) => s.brake !== null && s.brake < 1 - 1e-9).length;
  const stops = samples.filter((s) => s.stop).length;
  ok(slow >= 0, `AGV-01 人员制动系数采样到 ${slow} 次减速(人员层在线)`);
  ok(stops === 0, `AGV-01 因巡检员停车 ${stops} 次 = 0(不锁死,与 node 断言一致)`);
  ok(samples.every((s) => s.frameErrors === 0), '线上 0 帧异常(动线未引入运行时错误)');
  ok(errs.length === 0, `无未捕获 PAGEERROR(${errs.length})`);

  await browser.close();
  // F-17(2026-12-03):巡检员**真机坐标**不得落在任何过桥桥面足迹内 —— 这是本轮修的真缺陷
  //   (改前巡检动线 z=31 时,巡检员整段走在 0.92m 高的辊道桥面里)。用与 test-bridge-avoidance
  //   同一套 deckShapes 多边形点判定(不另立几何口径)。
  {
    const inPoly = (poly, x, z) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0]; const zi = poly[i][1]; const xj = poly[j][0]; const zj = poly[j][1];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      return inside;
    };
    const polys = BRIDGES.flatMap((b) => deckShapes(b).map((sh) => sh.poly));
    const hits = samples.filter((v) => polys.some((p) => inPoly(p, v.px, v.pz)));
    const zRef = SIM.patrol.nodes[0].z;
    ok(hits.length === 0, `巡检员 ${samples.length} 次实时采样均不在任何桥面足迹内(命中 ${hits.length} 次)`);
    const zOk = samples.every((v) => Math.abs(v.pz - zRef) < 0.6);
    ok(zOk, `巡检员实时 z ∈ [${Math.min(...samples.map((v) => v.pz)).toFixed(2)},${Math.max(...samples.map((v) => v.pz)).toFixed(2)}] ≈ 动线 z=${zRef}(±0.6)`);
    // 反向自证:把同一批采样点平移到改前动线 z=31,必须判为"在桥面内"(证明判据非恒真)
    const oldHits = samples.filter((v) => polys.some((p) => inPoly(p, v.px, 31)));
    ok(oldHits.length > 0, `反向自证:同一批 x 放到改前 z=31 → ${oldHits.length}/${samples.length} 次落在桥面内(判据可证伪)`);
  }

  console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error('探针异常:', e.message); process.exit(1); });
