// 阴影标志与桶语义探针(F-23,2026-12-17) —— 只测量、不改场景
// ---------------------------------------------------------------------------
// 测什么:
//   ① 阴影标志分布:普通 Mesh / InstancedMesh 各自 castShadow、receiveShadow 计数与实例数加权
//   ② 场景级实例化的桶元数据(__SCENEINST__ 统计 + IM 的 instancedCount/mergedCount)
//   ③ 整帧 drawCalls 归因:全量 / 关阴影(阴影 pass 不渲染 castShadow 对象)/ 关透射 / 两者都关
// 为什么:判「桶 key 是否该带阴影标志」不能靠猜 —— 需要知道桶内是否真的混合、混向哪边、
//   阴影 pass 实际承担多少对象。改前改后用同一探针同一 URL 对比(A/B)。
// 用法:node scripts/probe-shadow-buckets.mjs <url> [tag]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5291/';
const TAG = process.argv[3] || 'now';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__RENDERER__, null, { timeout: 120000 });
  await page.waitForTimeout(2000);

  const data = await page.evaluate(() => {
    const r = window.__RENDERER__;
    const scene = window.__SCENE__;
    const cam = window.__CAMERA__;

    const st = {
      mesh: 0, meshCast: 0, meshRecv: 0,
      im: 0, imCast: 0, imRecv: 0, imInstances: 0, imCastInstances: 0, imRecvInstances: 0,
      sceneIm: 0, sceneImCast: 0, sceneImInstances: 0, sceneImCastInstances: 0,
      mergedMesh: 0, mergedMeshCast: 0,
      ownerCounts: {}, // 顶层组 → { im, imCast, instances, instancesCast }
    };
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      if (o.isInstancedMesh) {
        st.im += 1;
        st.imInstances += o.count;
        if (o.castShadow) { st.imCast += 1; st.imCastInstances += o.count; }
        if (o.receiveShadow) { st.imRecv += 1; st.imRecvInstances += o.count; }
        const isScene = !!o.userData.sceneInstanced;
        if (isScene) {
          st.sceneIm += 1;
          st.sceneImInstances += o.userData.sceneInstanced;
          if (o.castShadow) { st.sceneImCast += 1; st.sceneImCastInstances += o.userData.sceneInstanced; }
        }
        let top = o;
        while (top.parent && top.parent !== scene) top = top.parent;
        const k = top.name || '(未命名)';
        const e = st.ownerCounts[k] || { im: 0, imCast: 0, instances: 0, instancesCast: 0 };
        e.im += 1; e.instances += o.count;
        if (o.castShadow) { e.imCast += 1; e.instancesCast += o.count; }
        st.ownerCounts[k] = e;
      } else {
        st.mesh += 1;
        if (o.castShadow) st.meshCast += 1;
        if (o.receiveShadow) st.meshRecv += 1;
        if (o.userData.mergedCount) { st.mergedMesh += 1; if (o.castShadow) st.mergedMeshCast += 1; }
      }
    });

    const measure = (mut) => {
      const undo = mut ? mut() : () => {};
      r.info.reset();
      r.render(scene, cam);
      const snap = { calls: r.info.render.calls, tris: r.info.render.triangles };
      undo();
      return snap;
    };
    // 头显/软渲染环境下自动降档可能把阴影关了(auto tier = low)⇒ 归因前先强制打开阴影,
    // 否则「关阴影」对照测得 Δ0 毫无意义(改前实测踩到)。
    const shadowWas = r.shadowMap.enabled;
    r.shadowMap.enabled = true;
    const full = measure();
    const noShadow = measure(() => {
      const old = r.shadowMap.enabled; r.shadowMap.enabled = false;
      return () => { r.shadowMap.enabled = old; };
    });
    const glassMats = [];
    scene.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m && m.transmission > 0) glassMats.push(m);
    });
    const uniqGlass = [...new Set(glassMats)];
    const noTrans = measure(() => {
      const old = uniqGlass.map((m) => m.transmission);
      for (const m of uniqGlass) { m.transmission = 0; m.needsUpdate = true; }
      return () => { uniqGlass.forEach((m, i) => { m.transmission = old[i]; m.needsUpdate = true; }); };
    });
    const none = measure(() => {
      const s0 = r.shadowMap.enabled;
      const old = uniqGlass.map((m) => m.transmission);
      r.shadowMap.enabled = false;
      for (const m of uniqGlass) { m.transmission = 0; m.needsUpdate = true; }
      return () => { r.shadowMap.enabled = s0; uniqGlass.forEach((m, i) => { m.transmission = old[i]; m.needsUpdate = true; }); };
    });
    r.shadowMap.enabled = shadowWas;
    const tier = (window.__QUALITY__ && (window.__QUALITY__.current || window.__QUALITY__.tier)) || null;

    return {
      st,
      tier,
      shadowWas,
      shadowPassCalls: full.calls - noShadow.calls,
      shadowPassTris: full.tris - noShadow.tris,
      render: { full, noShadow, noTrans, none },
      sceneInst: window.__SCENEINST__ || null,
      autoInst: window.__AUTOINST__ || null,
      autoInst2: window.__AUTOINST2__ || null,
      autoInst2eq: window.__AUTOINST2_EQ__ || null,
      mergeStatic: window.__MERGESTATIC__ || null,
      mergeEquip: window.__MERGEEQUIP__ ? { merged: window.__MERGEEQUIP__.merged, removed: window.__MERGEEQUIP__.removed, buckets: window.__MERGEEQUIP__.buckets, instanced: window.__MERGEEQUIP__.instanced, shadowSplitGroups: window.__MERGEEQUIP__.shadowSplitGroups, shadowSplitItems: window.__MERGEEQUIP__.shadowSplitItems } : null,
    };
  });

  const out = { tag: TAG, url: URL_ARG, at: new Date().toISOString(), ...data };
  writeFileSync(`tmp-shadow-buckets-${TAG}.json`, JSON.stringify(out, null, 1), 'utf8');
  const s = data.st;
  const rd = data.render;
  console.log(`=== 阴影桶探针 ${TAG} · ${URL_ARG} ===`);
  console.log(`Mesh ${s.mesh}(cast ${s.meshCast} / recv ${s.meshRecv}) · 合并件 mesh ${s.mergedMesh}(cast ${s.mergedMeshCast})`);
  console.log(`IM ${s.im}(cast ${s.imCast} / recv ${s.imRecv}) · 实例 ${s.imInstances}(cast 加权 ${s.imCastInstances} / recv 加权 ${s.imRecvInstances})`);
  console.log(`场景级 IM ${s.sceneIm}(cast ${s.sceneImCast}) · 实例 ${s.sceneImInstances}(cast 加权 ${s.sceneImCastInstances})`);
  console.log(`整帧 drawCalls ${rd.full.calls} / tris ${rd.full.tris} · 阴影 pass ${data.shadowPassCalls} calls / ${data.shadowPassTris} tris（开启前 shadowMap.enabled=${data.shadowWas}）`);
  console.log(`归因: 全量 ${rd.full.calls} → 关阴影 ${rd.noShadow.calls}(Δ${rd.full.calls - rd.noShadow.calls}) → 关透射 ${rd.noTrans.calls}(Δ${rd.full.calls - rd.noTrans.calls}) → 都关 ${rd.none.calls}`);
  console.log(`__SCENEINST__ = ${JSON.stringify(data.sceneInst)}`);
  console.log(`__AUTOINST__ = ${JSON.stringify(data.autoInst)} · __AUTOINST2__ = ${JSON.stringify(data.autoInst2)} · __AUTOINST2_EQ__ = ${JSON.stringify(data.autoInst2eq)}`);
  console.log(`__MERGESTATIC__ = ${JSON.stringify(data.mergeStatic)} · __MERGEQUIP__ = ${JSON.stringify(data.mergeEquip)}`);
  console.log(`输出: tmp-shadow-buckets-${TAG}.json`);
} finally {
  await browser.close();
}
