// 网格构成剖析:5,251 个非 IM 网格到底是谁(静态可并 / 关节动画 / 发光 / 透明 / 排除组)
// 用法:node scripts/probe-mesh-anatomy.mjs <url> [tag]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5231/';
const TAG = process.argv[3] || 'now';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
mkdirSync('docs/screenshots', { recursive: true });

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);

  const data = await page.evaluate(() => {
    const scene = window.__SCENE__;
    scene.updateMatrixWorld(true);
    const meshes = [];
    scene.traverse((o) => { if (o.isMesh || o.isInstancedMesh) meshes.push(o); });
    const topOf = (o) => { let t = o; while (t.parent && t.parent !== scene) t = t.parent; return t.name || '(未命名)'; };
    const hasNoMerge = (o) => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.noMerge) return true; return false; };
    const nonIm = meshes.filter((o) => !o.isInstancedMesh);
    const stat = { total: meshes.length, im: meshes.length - nonIm.length, nonIm: nonIm.length };
    // 分类
    const cat = { emissive: 0, transparent: 0, multiMat: 0, noMerge: 0, instancedEligible: 0, plain: 0 };
    const plain = [];
    const buckets = new Map(); // geo+mat
    for (const o of nonIm) {
      const m = o.material;
      const mats = Array.isArray(m) ? m : [m];
      if (mats.some((x) => x && x.emissive && x.emissive.getHex && x.emissive.getHex() !== 0 && x.emissiveIntensity > 0.05)) { cat.emissive += 1; continue; }
      if (mats.some((x) => x && x.transparent)) { cat.transparent += 1; continue; }
      if (Array.isArray(m)) { cat.multiMat += 1; continue; }
      if (hasNoMerge(o)) { cat.noMerge += 1; continue; }
      const k = `${o.geometry.uuid}|${m.uuid}`;
      const b = buckets.get(k) || { n: 0, tris: 0, top: topOf(o) };
      b.n += 1;
      b.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      buckets.set(k, b);
      plain.push(o);
    }
    // 按几何+材质桶分布(IM 候选)
    const dist = { '>=8': 0, '4-7': 0, '2-3': 0, '1': 0 };
    let imGain = 0;
    for (const b of buckets.values()) {
      if (b.n >= 8) { dist['>=8'] += b.n; imGain += 1; } else if (b.n >= 4) { dist['4-7'] += b.n; imGain += 1; } else if (b.n >= 2) { dist['2-3'] += b.n; imGain += 1; } else dist['1'] += b.n;
    }
    // 场景级材质桶(静态合并候选:同材质不同几何)
    const matBuckets = new Map();
    for (const o of plain) {
      const k = o.material.uuid;
      const b = matBuckets.get(k) || { n: 0, tris: 0, names: new Set() };
      b.n += 1;
      b.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      b.names.add(topOf(o));
      matBuckets.set(k, b);
    }
    let matStatic = 0; let matBig = 0;
    for (const b of matBuckets.values()) { matStatic += b.n; if (b.n >= 3) matBig += b.n; }
    // 顶层组分布(plain)
    const byTop = new Map();
    for (const o of plain) { const k = topOf(o); byTop.set(k, (byTop.get(k) || 0) + 1); }
    const topList = [...byTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    return { stat, cat, plain: plain.length, dist, imGain, matBuckets: matBuckets.size, matBig, topList, trisAll: plain.reduce((s, o) => s + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) };
  });

  writeFileSync(`docs/screenshots/mesh-anatomy-${TAG}.json`, JSON.stringify(data, null, 1), 'utf8');
  console.log(`全景: mesh ${data.stat.total} = IM ${data.stat.im} + 非IM ${data.stat.nonIm}`);
  console.log(`非IM 分类: 发光 ${data.cat.emissive} / 透明 ${data.cat.transparent} / 多材质 ${data.cat.multiMat} / noMerge ${data.cat.noMerge} / 其余静态 ${data.plain}`);
  console.log(`几何+材质桶(实例化候选): ≥8 ${data.dist['>=8']} · 4-7 ${data.dist['4-7']} · 2-3 ${data.dist['2-3']} · 单件 ${data.dist['1']} ⇒ 可省 draw ≈ ${data.plain - data.imGain}`);
  console.log(`材质桶(跨组静态合并候选): ${data.matBuckets.size} 个材质 / 其中 ≥3 件的材质覆盖 ${data.matBig} 个网格 ⇒ 理论上限 draw ≈ ${data.matBuckets.size}`);
  console.log(`静态件三角合计 ${Math.round(data.trisAll)}`);
  console.log('静态件最多的顶层组:');
  for (const [k, n] of data.topList) console.log(`  ${String(n).padStart(4)}  ${k}`);
  console.log(`输出 docs/screenshots/mesh-anatomy-${TAG}.json`);
} finally {
  await browser.close();
}
