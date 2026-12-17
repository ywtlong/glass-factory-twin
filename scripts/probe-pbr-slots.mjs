// PBR 材质槽产品侧消费探针（2026-12-17 第 7 轮 · 真机 A/B 取证，只读）
// ---------------------------------------------------------------------------
// 测什么:
//   ① 场景里 material.userData.pbrSlot 各槽的网格数（纪律 E：产品侧真的挂到网格上）;
//   ② 真机材质数值 === src/core/pbr-materials.js 描述符（单一事实源，全量材质不是抽样）;
//   ③ glass_coated 是 physical 槽：transmission 受画质档位玻璃折射开关约束 ——
//      关档(中/低)必须为 0（否则残留 1 个 transmissive 材质就会触发全场景透射通道），
//      开档(高)必须精确还原描述符设计值 0.62；探针现场拨一次开关双向验证并复原;
//   ④ 全程 0 个 PAGEERROR。
// 为什么: 只 grep 源码不够，真机必须真的挂到网格上且数值不是设备侧另写的第二份。
// 用法: node scripts/probe-pbr-slots.mjs [url]
//   改前构建基线（2026-12-17 5291 dist index-ljRhDd2j.js）：通过 2 / 失败 7
//   （glass_coated / aluminum 均 0 网格）；改后应全绿。
import { createRequire } from 'node:module';
import { createMaterialDescriptor } from '../src/core/pbr-materials.js';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5291/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);

let pass = 0;
const fails = [];
function ok(name, cond, detail = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fails.push(name); console.log(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
}

const hex = (n) => (typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : '-');
const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-6;

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String((e && e.message) || e)));
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__RENDERER__,
    null, { timeout: 180000 });
  await page.waitForTimeout(2500);

  const data = await page.evaluate(() => {
    const scene = window.__SCENE__;
    const r = window.__RENDERER__;
    const scan = () => {
      const slots = {};
      let meshTotal = 0, imTotal = 0, matTotal = 0;
      const seenMat = new Set();
      scene.traverse((o) => {
        if (!o.isMesh && !o.isInstancedMesh) return;
        if (o.isInstancedMesh) imTotal += 1; else meshTotal += 1;
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of mats) {
          if (!m) continue;
          if (!seenMat.has(m)) { seenMat.add(m); matTotal += 1; }
          const slot = m.userData && m.userData.pbrSlot;
          if (!slot) continue;
          const inst = o.isInstancedMesh ? (o.count || 0) : 1;
          const e = slots[slot] || (slots[slot] = {
            meshes: 0, instances: 0, mats: new Set(), samples: [],
            colors: new Set(), metals: new Set(), roughs: new Set(), trans: new Set(),
          });
          e.meshes += 1; e.instances += inst; e.mats.add(m);
          if (typeof m.color !== 'undefined' && m.color && typeof m.color.getHex === 'function') e.colors.add(m.color.getHex());
          if (typeof m.metalness === 'number') e.metals.add(m.metalness);
          if (typeof m.roughness === 'number') e.roughs.add(m.roughness);
          if (typeof m.transmission === 'number') e.trans.add(m.transmission);
          if (e.samples.length < 3) {
            e.samples.push({
              owner: (() => { let t = o; while (t.parent && t.parent !== scene) t = t.parent; return t.name || ''; })(),
              color: m.color ? m.color.getHex() : null,
              metalness: m.metalness ?? null,
              roughness: m.roughness ?? null,
              transmission: m.transmission ?? null,
              transparent: !!m.transparent,
              opacity: m.opacity ?? null,
              envMapIntensity: m.envMapIntensity ?? null,
              side: m.side ?? null,
            });
          }
        }
      });
      const out = {};
      for (const [k, v] of Object.entries(slots)) {
        out[k] = {
          meshes: v.meshes, instances: v.instances, uniqueMats: v.mats.size, samples: v.samples,
          colors: [...v.colors], metals: [...v.metals], roughs: [...v.roughs], trans: [...v.trans],
        };
      }
      return { slots: out, meshTotal, imTotal, matTotal };
    };

    const snapshot = window.__QUALITY__ && typeof window.__QUALITY__.snapshot === 'function'
      ? window.__QUALITY__.snapshot() : null;
    const gr = window.__GLASS_REFRACTION__ || null;
    const first = scan();
    const initialOn = gr && typeof gr.get === 'function' ? !!gr.get() : false;
    let toggledSlots = null, toggledOn = null;
    if (gr && typeof gr.set === 'function') {
      gr.set(!initialOn); // 档位开关双向拨一次：验证 transmission 归零/还原都成立
      toggledOn = !!gr.get();
      toggledSlots = scan().slots;
      gr.set(initialOn); // 复原
    }
    const restoredOn = gr && typeof gr.get === 'function' ? !!gr.get() : false;
    return {
      slots: first.slots,
      toggledSlots,
      meshTotal: first.meshTotal, imTotal: first.imTotal, matTotal: first.matTotal,
      calls: r.info && r.info.render ? r.info.render.calls : null,
      triangles: r.info && r.info.render ? r.info.render.triangles : null,
      tier: snapshot ? { current: snapshot.current, autoTier: snapshot.autoTier, glassRefraction: snapshot.knobs.glassRefraction } : null,
      hasGr: !!gr, grStats: gr && typeof gr.stats === 'function' ? gr.stats() : null,
      initialOn, toggledOn, restoredOn,
    };
  });

  console.log(`[probe-pbr-slots] ${URL_ARG}`);
  console.log(`  档位: current=${data.tier ? data.tier.current : '-'} autoTier=${data.tier ? data.tier.autoTier : '-'} glassRefraction=${data.tier ? data.tier.glassRefraction : '-'} · 折射开关 stats=${JSON.stringify(data.grStats)}`);
  console.log(`  基准: Mesh ${data.meshTotal} / IM ${data.imTotal} / 唯一材质 ${data.matTotal} / drawCalls ${data.calls} / tris ${data.triangles}`);
  const names = Object.keys(data.slots).sort();
  for (const k of names) {
    const s = data.slots[k];
    const o = s.samples[0] || {};
    console.log(`  slot ${k}: meshes=${s.meshes} instances=${s.instances} uniqueMats=${s.uniqueMats} 例[${o.owner}] color=${s.colors.map(hex).join(',')} metal=${s.metals.join(',')} rough=${s.roughs.join(',')} trans=${s.trans.length ? s.trans.join(',') : 'null'}`);
  }

  // ① 槽消费:纪律 E —— 三槽（oil_stain 已消费 + 本轮新增 glass_coated / aluminum）
  const gc = data.slots.glass_coated || { meshes: 0, instances: 0, samples: [], colors: [], metals: [], roughs: [], trans: [] };
  const al = data.slots.aluminum || { meshes: 0, instances: 0, samples: [], colors: [], metals: [], roughs: [], trans: [] };
  const oil = data.slots.oil_stain || { meshes: 0, instances: 0, samples: [], colors: [], metals: [], roughs: [], trans: [] };
  ok('glass_coated 槽有产品侧网格', gc.meshes >= 1, `meshes=${gc.meshes} instances=${gc.instances}`);
  ok('aluminum 槽有产品侧网格', al.meshes >= 1, `meshes=${al.meshes} instances=${al.instances}`);
  ok('oil_stain 槽仍在(无回归)', oil.meshes >= 1, `meshes=${oil.meshes} instances=${oil.instances}`);

  // ② 数值单一事实源:该槽全部真机材质字段 === pbr-materials 描述符（集合只有 1 个值且相等）
  const allEq = (arr, v) => arr.length === 1 && near(arr[0], v);
  const bothEq = (arr, v) => arr.length > 0 && arr.every((x) => near(x, v));
  for (const [slot, s] of [['glass_coated', gc], ['aluminum', al]]) {
    const d = createMaterialDescriptor(slot);
    ok(`${slot} 真机材质颜色全部 === 描述符`, s.colors.length === 1 && s.colors[0] === d.color,
      `期望 ${hex(d.color)} 实测 [${s.colors.map(hex).join(',') || '-'}]`);
    ok(`${slot} 真机材质 metalness 全部 === 描述符`, bothEq(s.metals, d.metalness),
      `期望 ${d.metalness} 实测 [${s.metals.join(',') || '-'}]`);
    ok(`${slot} 真机材质 roughness 全部 === 描述符`, bothEq(s.roughs, d.roughness),
      `期望 ${d.roughness} 实测 [${s.roughs.join(',') || '-'}]`);
  }

  // ③ 玻璃折射档位闸门:关档=0（不残留透射材质），开档=描述符设计值
  const gcD = createMaterialDescriptor('glass_coated');
  const tierOn = data.initialOn;
  const expectNow = tierOn ? gcD.transmission : 0;
  ok('glass_coated 当前档位下 transmission 全量 = 档位期望值',
    gc.trans.length > 0 && gc.trans.every((t) => near(t, expectNow)),
    `glassRefraction=${tierOn} 期望 ${expectNow} 实测 [${gc.trans.join(',') || '-'}]`);
  const toggledGc = (data.toggledSlots && data.toggledSlots.glass_coated) || null;
  const expectToggle = tierOn ? 0 : gcD.transmission;
  ok('拨到另一档后 glass_coated transmission 全量 = 反向期望值',
    !!toggledGc && toggledGc.trans.length > 0 && toggledGc.trans.every((t) => near(t, expectToggle)) && data.toggledOn === !tierOn,
    `拨到 ${!tierOn} 后 期望 ${expectToggle} 实测 [${toggledGc ? toggledGc.trans.join(',') : '-'}] get=${data.toggledOn}`);
  ok('探针复原档位后开关回读一致', data.restoredOn === tierOn, `restored=${data.restoredOn} initial=${tierOn}`);
  ok('折射开关确有收集到玻璃材质', !!data.grStats && data.grStats.materials > 0,
    data.grStats ? `materials=${data.grStats.materials} active=${data.grStats.active}` : '无 __GLASS_REFRACTION__');

  ok('全程 0 个 PAGEERROR', pageErrors.length === 0, `${pageErrors.length} 条`);

  console.log(`\n[probe-pbr-slots] 通过 ${pass} / 失败 ${fails.length}`);
  if (fails.length) { console.log('失败项: ' + fails.join(' / ')); process.exitCode = 1; }
} finally {
  await browser.close();
}
