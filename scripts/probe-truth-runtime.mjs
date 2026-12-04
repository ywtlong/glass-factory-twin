// 真机运行时复核(2026-11-10)：两处真实性改动的浏览器端证据
//  ① 钢化链(axis z)上真实玻璃的 rotation.y 必须是 -π/2(长边沿 +Z 行进),
//     不能停在 0(旧行为:长边横架辊道);
//  ② 道路导向箭头:合并后每段道路 1 个箭头 mesh,且几何三角形数 > 0
//     (旧行为:17 个零面积几何,肉眼完全看不见)。
// 同时俯视南主干道截图,作为导向箭头「确实画出来了」的视觉仲裁。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const URL = process.argv[2] || 'http://127.0.0.1:5203/';
const DIR = path.join(process.cwd(), 'docs', 'screenshots');
mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--no-proxy-server', '--disable-gpu', '--use-gl=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
await page.goto(URL, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(12000);

const data = await page.evaluate(() => {
  const out = { chains: [], arrows: null, scene: null };
  const conv = window.__CONVEYOR__;
  if (conv && typeof conv.pieces === 'function') {
    const all = conv.pieces();
    // 按链轴分组,统计真实玻璃的朝向
    const byAxis = {};
    for (const p of all) {
      const k = `${p.axis}:${p.chain}`;
      byAxis[k] = byAxis[k] || { axis: p.axis, chain: p.chain, n: 0, rots: [] };
      byAxis[k].n += 1;
      byAxis[k].rots.push(p.rot);
    }
    out.chains = Object.values(byAxis);
    out.piecesTotal = all.length;
  }
  // 道路箭头:合并后应每段道路 1 个,且几何有三角形
  const arrows = [];
  const scene = window.__SCENE__;
  if (scene && scene.traverse) {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const sub = o.userData && o.userData.diagramSub;
      if (sub === '厂区主干道导向箭头') {
        const g = o.geometry;
        const tri = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
        arrows.push({ triangles: Math.round(tri), visible: o.visible !== false });
      }
    });
  }
  out.arrows = arrows;
  return out;
});

// 俯视南主干道(z=33):把相机拉到正上方,确认箭头形状确实可见
// 引导层是 #keyhelp 单一浮层(headless 下真实/合成 click 均不稳定) —— 仅为本
// 截图取证隐藏浮层本体,不改动任何 3D 内容;箭头在 WebGL 画布里,不受影响。
await page.evaluate(() => {
  const kh = document.getElementById('keyhelp');
  if (kh) kh.style.display = 'none';
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const cam = window.__CAMERA__;
  const ctl = window.__CONTROLS__;
  if (cam) {
    // 南主干道 z=33 正上方俯视;必须同步写 controls.target,否则 OrbitControls
    // 每帧按自身状态回写相机,外部设位会被覆盖
    cam.position.set(30, 11, 33);
    cam.up.set(0, 1, 0);
    if (ctl && ctl.target) ctl.target.set(30, 0, 33);
    cam.lookAt(30, 0, 33);
    cam.updateProjectionMatrix();
    if (ctl && typeof ctl.update === 'function') ctl.update();
  }
  const clock = window.__CLOCK__;
  if (clock && typeof clock.pause === 'function') clock.pause();
});
await page.waitForTimeout(2500);
const shot = path.join(DIR, 'truth-arrows-topdown.png');
await page.screenshot({ path: shot, timeout: 60000, animations: 'disabled', caret: 'hide' }).catch((e) => {
  console.log('截图失败(不阻断): ' + e.message);
});

writeFileSync(path.join(DIR, 'truth-runtime-check.json'), JSON.stringify({ at: new Date().toISOString(), url: URL, pageErrors, ...data }, null, 2));
await browser.close();

// ---------- 判定 ----------
let pass = 0; let fail = 0;
const ok = (c, m, x) => { if (c) { pass += 1; console.log('  ✓ ' + m); } else { fail += 1; console.log('  ✗ ' + m + (x ? ` [${x}]` : '')); } };
console.log('=== 真机运行时真实性复核 · ' + URL + ' ===');
console.log(`  链上玻璃 ${data.piecesTotal || 0} 片；道路箭头 mesh ${(data.arrows || []).length} 个`);

const zChains = (data.chains || []).filter((c) => c.axis === 'z');
const xChains = (data.chains || []).filter((c) => c.axis === 'x');
ok(zChains.length > 0 || xChains.length > 0, '采集到链上玻璃(样本非空)',
  `z 链 ${zChains.length} / x 链 ${xChains.length}`);
for (const c of zChains) {
  const bad = c.rots.filter((r) => Math.abs(r + Math.PI / 2) > 0.05);
  ok(bad.length === 0, `Z 轴链「${c.chain}」${c.n} 片朝向均为 -π/2`,
    bad.length ? `异常 ${bad.length} 片: ${bad.slice(0, 5).join(',')}` : '全部正确');
}
for (const c of xChains) {
  const bad = c.rots.filter((r) => Math.abs(r) > 0.05);
  ok(bad.length === 0, `X 轴链「${c.chain}」${c.n} 片朝向均为 0`,
    bad.length ? `异常 ${bad.length} 片: ${bad.slice(0, 5).join(',')}` : '全部正确');
}
const arrows = data.arrows || [];
ok(arrows.length > 0 && arrows.length <= 6, `箭头 mesh 已合并(≤6 个),实际 ${arrows.length}`);
ok(arrows.every((a) => a.triangles > 0), '所有箭头网格三角形数 > 0(无退化几何)',
  arrows.map((a) => a.triangles).join(','));
ok((data.pageErrors || []).length === 0, 'PAGEERROR = 0');
console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
