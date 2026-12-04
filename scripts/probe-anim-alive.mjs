// 动画存活验证(2026-11-09 第二轮):证伪「合并静态几何后动画被静默破坏」
// 用法: node scripts/probe-anim-alive.mjs [url]
// 为什么需要它:按材质合并会把原 Mesh 从场景摘除,任何「对具体 mesh 写 transform」
//   的动画都会静默失效(画面不报错、回归全绿、只是不动了)。本探针用两次采样对比
//   判定「动的东西是否还在动」,而不是相信"没有报错"。
// 判据(任一不满足即失败,退出码 1):
//   ① 合并统计非零(证明本功能确实生效,不是空跑)
//   ② 发光材质 emissiveIntensity 在两次采样间发生变化(安灯/空调/照明等呼吸仍在)
//   ③ 场景内存在世界矩阵发生变化的 mesh(辊道/玻璃/云台等刚体运动仍在)
//   ④ 0 帧异常 / 0 PAGEERROR
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5203/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /127\.0\.0\.1|localhost/.test(URL_ARG);
const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
  ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(8000);

// 采样器:发光强度集合 + 变化中的 mesh 世界矩阵指纹
const sample = () => page.evaluate(() => {
  const S = window.__SCENE__;
  const emissive = [];
  const mats = new Set();
  let meshCount = 0;
  const fingerprints = [];
  S.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) meshCount++;
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of ms) {
      if (!m || mats.has(m)) continue;
      mats.add(m);
      if (m.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)) {
        emissive.push(+(m.emissiveIntensity ?? 0).toFixed(4));
      }
    }
    // 只对「会被动画驱动的候选」取样:辊子/玻璃/云台等(取位置与旋转)
    if (o.isMesh && o.parent && o.parent !== S) {
      const w = o.matrixWorld?.elements;
      if (w) fingerprints.push(`${o.id}:${w[12].toFixed(3)},${w[13].toFixed(3)},${w[14].toFixed(3)},${w[0].toFixed(3)}`);
    }
  });
  return {
    meshCount,
    emissiveCount: emissive.length,
    emissiveSum: +emissive.reduce((a, b) => a + b, 0).toFixed(4),
    emissiveHash: emissive.join(','),
    fp: fingerprints,
    frameErrors: window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1,
    mergeStat: window.__MERGESTATIC__ || null,
  };
});

const a = await sample();
await page.waitForTimeout(2500); // headless swiftshader 帧率极低,留足时间推进若干帧
const b = await sample();

// 世界矩阵变化统计
const bSet = new Set(b.fp);
const moved = a.fp.filter((x) => !bSet.has(x)).length;
const emissiveChanged = a.emissiveHash !== b.emissiveHash;

await browser.close();

const checks = [
  ['合并统计非零(功能确实生效)', !!(b.mergeStat && b.mergeStat.removed > 0),
    b.mergeStat ? `merged=${b.mergeStat.merged} removed=${b.mergeStat.removed} buckets=${b.mergeStat.buckets}` : 'null'],
  ['发光材质存在且强度在变化(安灯/照明呼吸仍在)', b.emissiveCount > 0 && emissiveChanged,
    `emissive=${b.emissiveCount} 变化=${emissiveChanged}`],
  ['存在世界矩阵变化的 mesh(辊道/玻璃/云台等仍在动)', moved > 0,
    `变化件数 ${moved} / 采样 ${a.fp.length}`],
  ['0 帧异常', b.frameErrors === 0, `frameErrors=${b.frameErrors}`],
  ['无未捕获 PAGEERROR', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | ')],
];

console.log('动画存活验证 · ' + URL_ARG);
console.log(`  场景 mesh: ${a.meshCount} → ${b.meshCount}(应相同)`);
console.log(`  发光材质: ${a.emissiveCount} 个 · 强度和 ${a.emissiveSum} → ${b.emissiveSum}`);
let fail = 0;
for (const [name, okk, detail] of checks) {
  console.log(`  ${okk ? '✓' : '✗'} ${name}${detail ? ' · ' + detail : ''}`);
  if (!okk) fail += 1;
}
console.log(`\n结果: ${checks.length - fail} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
