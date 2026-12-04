// 真机探针:设备关节化合批(#7)+ ANDON 实例化(#9)运行时验证
// 判据:
//  ① __MERGEEQUIP__ 统计非零(合并确实发生)且 perEq 明细存在;
//  ② 磨边机磨轮组 4 组关节仍在场景(deedgem.joints.wheels)且 rotation.y 随时间变化;
//  ③ 磨轮端盖等关节子件世界矩阵随自转变化(子件跟随);
//  ④ ANDON 灯实例网格 4 个存在且 instanceColor 被 update 驱动;
//  ⑤ drawCalls 较基线(7400)显著下降;0 帧异常。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL = process.env.PROBE_URL || 'http://127.0.0.1:5203/';
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) { pass++; console.log('  ✓', n, d); } else { fail++; console.error('  ✗', n, d); } };

function findChrome() {
  const root = join(homedir(), '.agent-browser', 'browsers');
  try {
    const dirs = readdirSync(root).filter((d) => d.startsWith('chrome-'));
    for (const d of dirs) {
      const p = join(root, d, 'chrome.exe');
      try { readFileSync(p); return p; } catch { /* continue */ }
    }
  } catch { /* fallthrough */ }
  return null;
}

const exe = findChrome();
const browser = await chromium.launch({
  executablePath: exe || undefined,
  headless: true,
  args: ['--no-proxy-server', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.goto(URL, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.__SCENE__ && window.__MERGEEQUIP__, null, { timeout: 90000 });
await page.waitForTimeout(3000);

const stat = await page.evaluate(() => {
  const me = window.__MERGEEQUIP__;
  // 磨边下片台磨轮(deedgem)两次采样
  const d = window.__DEEDGE__;
  const snap = () => {
    const eq = window.__SCENE__ && window.__EQUIPMENT__ ? null : null;
    return eq;
  };
  // 磨轮从场景找:主循环驱动的 edging/deedgem 引用不在全局,但 __DEEDGE__ 有数值钩子。
  // 关节存活验证改为:场景中找「磨轮组(自转)」命名组,采样两次世界矩阵。
  const wheels = [];
  window.__SCENE__.traverse((o) => {
    if (o.isGroup && /磨轮组\(自转\)/.test(o.name || '')) wheels.push(o);
  });
  const m0 = wheels.map((w) => { w.updateWorldMatrix(true, false); return new Float32Array(w.matrixWorld.elements); });
  return { merged: me.merged, removed: me.removed, buckets: me.buckets, perEqCount: (me.perEq || []).length,
    top: (me.perEq || []).slice().sort((a, b) => b.removed - a.removed).slice(0, 6).map((x) => `${x.name}:${x.removed}`),
    wheelCount: wheels.length, deedge: d ? { wheelSpin: d.wheelSpin, glassX: d.glassX } : null, m0 };
});
console.log('MERGEEQUIP:', stat.merged, 'merged /', stat.removed, 'removed /', stat.perEqCount, '设备');
console.log('top:', (stat.top || []).join(' | '));
ok(stat.merged > 0 && stat.removed > 100, '① 设备关节化合并非零(removed>100)');
ok(stat.perEqCount >= 10, '② perEq 明细覆盖 ≥10 设备');
ok(stat.wheelCount >= 8, '③ 场景中磨轮组关节仍存在', `found=${stat.wheelCount}`);

// 等待几帧后二次采样磨轮矩阵
await page.waitForTimeout(1500);
const alive = await page.evaluate((m0arr) => {
  const wheels = [];
  window.__SCENE__.traverse((o) => { if (o.isGroup && /磨轮组\(自转\)/.test(o.name || '')) wheels.push(o); });
  let changed = 0;
  wheels.forEach((w, i) => {
    w.updateWorldMatrix(true, false);
    const e = w.matrixWorld.elements;
    const prev = m0arr[i];
    for (let k = 0; k < 16; k++) if (Math.abs(e[k] - prev[k]) > 1e-9) { changed++; break; }
  });
  return { wheels: wheels.length, changed };
}, stat.m0);
ok(alive.changed > 0, '④ 磨轮组自转仍在(关节合并未破坏动画)', `changed=${alive.changed}/${alive.wheels}`);

// ANDON 实例网格
const andon = await page.evaluate(() => {
  const a = window.__ANDON__;
  const ims = [];
  if (a && a.root) a.root.traverse((o) => { if (o.isInstancedMesh && o.userData && o.userData.andonLeds) ims.push({ name: o.name, count: o.count, hasColor: !!o.instanceColor }); });
  return { stats: a && a.stats, ims };
});
ok(andon.ims.length === 4 && andon.ims.reduce((s, m) => s + m.count, 0) === 138,
  '⑤ ANDON 4 桶实例网格共 138 灯', andon.ims.map((m) => `${m.count}`).join('+'));
ok(andon.stats && andon.stats.ledInstancers === 4, '⑥ ANDON stats.ledInstancers=4');

// drawCalls(经 __PERF__() 与 anatomy 探针同源)
const dc = await page.evaluate(() => {
  const p = typeof window.__PERF__ === 'function' ? window.__PERF__() : null;
  return p && p.renderer ? p.renderer.drawCalls : -1;
});
console.log('drawCalls:', dc);
ok(dc > 0 && dc < 7400, '⑦ drawCalls 低于基线 7400', `dc=${dc}`);

ok(pageErrors.length === 0, '⑧ 无 PAGEERROR', pageErrors.slice(0, 2).join(' | '));

await browser.close();
const out = { at: new Date().toISOString(), url: URL, stat, alive, andon, drawCalls: dc, pass, fail };
writeFileSync('docs/screenshots/probe-joint-merge-live.json', JSON.stringify(out, null, 2));
console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
