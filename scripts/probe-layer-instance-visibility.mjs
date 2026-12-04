// F-22 真机探针:场景级实例化是否破坏「顶层组显隐」语义
// ----------------------------------------------------------------------------
// 背景(2026-12-03 19:01 M2 报告 P1-01 成立):`instanceStaticScene()` 把件搬到 scene 根下的
//   InstancedMesh,而 28 个可切层用 `setEnabled(false)` 写的是**原顶层组** `visible` ⇒
//   关掉「消防系统层」后 126 件里约 100 件仍渲染(旧构建实测 drawCalls 只掉 15~26)。
//
// 判据设计要点(为什么不再用"根组可见件 = 0"):那条口径在旧构建里同样通过 ——
//   件已经被搬出根组,`traverseVisible(root)` 自然是 0。这正是缺陷长期假绿的原因。
//   本探针改用**归属标记 + 渲染期普查**两条与搬迁无关的口径:
//     A1 结构不变量:scene 直接子节点里不得有 InstancedMesh(实例必须挂在可显隐的顶层组下);
//     A2 归属完备:场景级实例化的 IM 必须带 `userData.instanceOwner`(旧构建根本不存在该标记 ⇒ 判红);
//     B1 关层后:该 owner 名下**仍可渲染**的 IM 数必须为 0(traverseVisible 是 three 渲染器
//        判定可见性的同一语义,不是我自造的近似);
//     B2 关层后 drawCalls 必须下降且不超过该层基线件数(上界,防"关层误伤全场景");
//     B3 恢复开启后回到基线 ±2(证明落差不是渲染抖动)。
// 反向自证:同一探针在**改前构建**上必须判红(A1 = 315 个 scene 直挂 IM / A2 场景级实例化 IM = 0),
//   证据见 docs/screenshots/layer-visibility-before-f22.json。
//
// 用法: node scripts/probe-layer-instance-visibility.mjs <url> [tag]
//   退出码即权威(0 = 全绿)。证据 JSON 落 docs/screenshots/layer-visibility-<tag>.json。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };

const URL_ARG = process.argv[2];
const TAG = process.argv[3] || 'now';
if (!URL_ARG) { console.log('用法: node scripts/probe-layer-instance-visibility.mjs <url> [tag]'); process.exit(1); }

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
mkdirSync('docs/screenshots', { recursive: true });

// 被测层与**改前基线件数**(独立取证源,不取运行期现值 —— 现值正是缺陷造成的缩水):
//   消防 126 件 = docs/screenshots/mesh-anatomy-base.json topList;空气 120 / 通风排烟 303 = P-26 剖析记录
const LAYERS = [
  { hook: '__FIREPIPE__', label: '消防系统层', baselinePieces: 126 },
  { hook: '__AIRPIPE__', label: '压缩空气管网层', baselinePieces: 120 },
  { hook: '__VENT__', label: '通风排烟系统层', baselinePieces: 303 },
];

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
const evidence = { url: URL_ARG, tag: TAG, at: new Date().toISOString(), layers: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__RENDERER__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  // 停掉镜头/剧本类系统(否则两次渲染之间相机在动,drawCalls 抖动无法归因)
  await page.evaluate(() => {
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
  });

  // A1 / A2:结构不变量 + 归属完备
  const struct = await page.evaluate(() => {
    const scene = window.__SCENE__;
    const direct = scene.children.filter((c) => c.isInstancedMesh);
    let imTotal = 0, imNoOwner = 0, sceneInstanceIM = 0;
    const ownerCount = new Map();
    scene.traverse((o) => {
      if (!o.isInstancedMesh) return;
      imTotal += 1;
      const own = o.userData && o.userData.instanceOwner;
      if (!own) imNoOwner += 1;
      else { sceneInstanceIM += 1; ownerCount.set(own, (ownerCount.get(own) || 0) + 1); }
    });
    return {
      sceneDirectIM: direct.length,
      sceneDirectNames: direct.slice(0, 6).map((c) => c.name || '(未命名)'),
      imTotal, imNoOwner, sceneInstanceIM,
      topOwners: [...ownerCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  });
  evidence.struct = struct;

  for (const L of LAYERS) {
    const info = await page.evaluate(({ hook }) => {
      const api = window[hook];
      if (!api || !api.root) return { ok: false, reason: `未找到 ${hook}` };
      const scene = window.__SCENE__;
      const r = window.__RENDERER__;
      const cam = window.__CAMERA__;
      const snap = () => {
        r.info.reset(); r.render(scene, cam);
        return { calls: r.info.render.calls, tris: r.info.render.triangles };
      };
      const rootName = api.root.name || '(未命名)';
      // 归属普查:按 instanceOwner 反查该层名下 IM;并统计其中**当前可渲染**的(three 同一语义)
      const ownIMs = [];
      scene.traverse((o) => {
        if (o.isInstancedMesh && o.userData && o.userData.instanceOwner === rootName) ownIMs.push(o);
      });
      const renderableOwnIMs = () => {
        let n = 0, inst = 0;
        const visibleNow = new Set();
        scene.traverseVisible((o) => visibleNow.add(o));
        for (const im of ownIMs) if (visibleNow.has(im)) { n += 1; inst += im.count; }
        return { n, inst };
      };
      let livePieces = 0;
      api.root.traverse((o) => { if (o.isMesh || o.isInstancedMesh) livePieces += 1; });
      const on1 = snap();
      const before = renderableOwnIMs();
      api.setEnabled(false);
      const off = snap();
      const after = renderableOwnIMs();
      let visibleUnderRoot = 0;
      api.root.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) visibleUnderRoot += 1; });
      api.setEnabled(true);
      const on2 = snap();
      const restored = renderableOwnIMs();
      return {
        ok: true, rootName, ownIMCount: ownIMs.length, ownInstances: ownIMs.reduce((s, o) => s + o.count, 0),
        livePieces, on1, off, on2,
        renderableOwnOn: before, renderableOwnOff: after, renderableOwnRestored: restored, visibleUnderRoot,
      };
    }, { hook: L.hook });
    evidence.layers.push({ ...L, ...info });
    if (!info.ok) { ok(false, `${L.label}:${info.reason}`); continue; }

    ok(info.livePieces > 0 || info.ownIMCount > 0, `${L.label}:该层确有构件(IM ${info.ownIMCount} / 件 ${info.livePieces})`);
    // 只有「有归属实例」的层才能证明实例随层隐藏;整层已被按材质合并的层(空气/通风)跳过该条
    if (info.ownIMCount > 0) {
      ok(info.renderableOwnOff.n === 0 && info.renderableOwnOff.inst === 0,
        `${L.label}:关层后该层名下仍可渲染的 IM = 0(实 IM ${info.renderableOwnOff.n} / 实例 ${info.renderableOwnOff.inst})`);
    } else {
      ok(info.livePieces > 0, `${L.label}:该层无场景级实例(整层已按材质合并),改判"层内确有构件"(${info.livePieces})`);
    }
    const drop = info.on1.calls - info.off.calls;
    ok(drop > 0 && drop <= L.baselinePieces + 5,
      `${L.label}:关层 drawCalls 落差 ${drop} ∈ (0, ${L.baselinePieces + 5}](上界防"关层误伤全场景")`);
    ok(Math.abs(info.on2.calls - info.on1.calls) <= 2,
      `${L.label}:恢复开启后回到基线(${info.on2.calls} vs ${info.on1.calls},±2)`);
    ok(info.renderableOwnRestored.n === info.ownIMCount,
      `${L.label}:恢复后该层 IM 全部回到可渲染(${info.renderableOwnRestored.n}/${info.ownIMCount})`);
  }
  ok(struct.sceneDirectIM === 0, `A1 scene 直挂 InstancedMesh = 0(实 ${struct.sceneDirectIM}:${struct.sceneDirectNames.join(' / ') || '—'})`);
  ok(struct.imTotal > 0, `A2 场景内确有 InstancedMesh(${struct.imTotal})`);
  // 场景级实例化的 IM 必须带归属标记;组内实例化(T-102 / 按材质合并)天然在组内,不要求标记
  ok(struct.sceneInstanceIM > 0,
    `A2 场景级实例化 IM(带 instanceOwner)${struct.sceneInstanceIM} 条 / 无标记 ${struct.imNoOwner}(旧构建必为 0 条)`);
  ok(pageErrors.length === 0, `无 PAGEERROR(${pageErrors.length})`);
  evidence.pageErrors = pageErrors;
} finally {
  await browser.close();
}
evidence.pass = pass;
evidence.fails = fails;
writeFileSync(`docs/screenshots/layer-visibility-${TAG}.json`, JSON.stringify(evidence, null, 2));
console.log(`\n=== 层显隐 / 实例化 真机探针(${TAG})===`);
for (const l of evidence.layers) {
  if (!l.ok) continue;
  console.log(`  · ${l.label}:归属 IM ${l.ownIMCount}(${l.ownInstances} 实例)/ 根内件 ${l.livePieces} / drawCalls ${l.on1.calls} → ${l.off.calls}(Δ ${l.on1.calls - l.off.calls})→ ${l.on2.calls}`);
  console.log(`    关层后仍可渲染的该层 IM:${l.renderableOwnOff.n}(实例 ${l.renderableOwnOff.inst});恢复后 ${l.renderableOwnRestored.n}/${l.ownIMCount}`);
}
console.log(`  · A1 scene 直挂 IM ${evidence.struct.sceneDirectIM} / IM 总数 ${evidence.struct.imTotal} / 场景级实例化 IM ${evidence.struct.sceneInstanceIM}(无归属标记 ${evidence.struct.imNoOwner})`);
if (fails.length) { console.error('失败项:'); for (const f of fails) console.error('  ✗ ' + f); }
console.log(`\n结果: ${pass} 通过 / ${fails.length} 失败`);
process.exit(fails.length ? 1 : 0);
