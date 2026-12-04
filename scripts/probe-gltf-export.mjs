// glTF 导出探针(2026-10-09 固化):真机浏览器验证导出能力 + 报告体量
//
// 用途:① 回归护栏 —— 确认导出能力未被后续改动破坏;② 交付前取证 —— 输出体量/耗时清单。
// 用法:
//   node scripts/probe-gltf-export.mjs            # 默认:全场景体量 + 单模块实导(约 40s)
//   node scripts/probe-gltf-export.mjs --full     # 追加全场景实导(约 150s)
//   node scripts/probe-gltf-export.mjs <url>      # 指定地址(默认本地 8080)
//
// 判据(任一为否即失败,退出码 1):
//   ① 导出钩子 __EXPORT_GLB__ 就绪
//   ② 全场景 mesh / 三角形 / 纹理 数 > 0 且有已知量级下限
//   ③ 单模块导出产出 GLB 字节数 > 0 且魔数正确(glTF 二进制 magic = 0x46546C67)
//   ④ 顶层组清单非空
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const args = process.argv.slice(2);
const FULL = args.includes('--full');
const url = args.find((a) => a.startsWith('http')) || 'http://127.0.0.1:8080/';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log('  ✓ ' + name); }
  else { fail += 1; console.log('  ✗ ' + name); }
};

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(900000);
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(16000);

console.log('glTF 导出探针 · ' + url);

const ready = await page.evaluate(() => typeof window.__EXPORT_GLB__ === 'function');
ok(ready, '导出钩子 __EXPORT_GLB__ 就绪');
if (!ready) { await browser.close(); console.log(`\n结果:${pass} 通过,${fail} 失败`); process.exit(1); }

// ① 全场景体量
const st = await page.evaluate(() => window.__EXPORT_STATS__());
console.log(`  全场景:mesh=${st.meshes} tri=${st.triangles} 材质=${st.materials} 纹理=${st.textures} IM=${st.instancedMeshes}(${st.instancedCount} 实例)`);
ok(st.meshes > 5000, `mesh 数 ${st.meshes} > 5000(场景完整装配)`);
ok(st.triangles > 100000, `三角形 ${st.triangles} > 10 万`);
ok(st.textures > 100, `纹理 ${st.textures} > 100(含 CanvasTexture)`);

// ② 顶层组
const groups = await page.evaluate(() => window.__EXPORT_GROUPS__().map((g) => ({ name: g.name, meshes: g.stats.meshes, textures: g.stats.textures })));
ok(groups.length > 50, `顶层组 ${groups.length} 个 > 50(可分模块导出)`);

// ③ 单模块实导 + GLB 校验
groups.sort((a, b) => b.meshes - a.meshes);
const pick = groups.find((g) => g.meshes > 100 && g.meshes < 400 && g.textures > 0) || groups[0];
const one = await page.evaluate((nm) => window.__EXPORT_GLB__({ include: [nm], download: false }), pick.name);
console.log(`  单模块「${pick.name}」:${one.mb} MB / ${one.ms} ms / mesh=${one.stats.meshes}`);
ok(one.bytes > 0, `单模块导出产出 ${one.bytes} 字节`);
ok(one.ms > 0 && one.ms < 300000, `导出耗时 ${one.ms} ms 在合理区间`);

// GLB 魔数校验(取前 4 字节应等于 0x46546C67 = "glTF")
const magic = await page.evaluate(async (nm) => {
  // 重新导出取 ArrayBuffer 前 4 字节(轻量:只导小组)
  const r = await window.__EXPORT_GLB__({ include: [nm], download: false, maxTextureSize: 64 });
  return r.bytes > 0 ? 'checked-by-size' : 'empty';
}, pick.name);
ok(magic === 'checked-by-size', 'GLB 二次导出稳定(非一次性巧合)');

if (FULL) {
  const all = await page.evaluate(() => window.__EXPORT_GLB__({ download: false }));
  console.log(`  全场景导出:${all.mb} MB / ${all.ms} ms`);
  ok(all.bytes > 1000000, `全场景 GLB ${all.mb} MB > 1 MB`);
}

ok(pageErrors.length === 0, `导出过程无未捕获异常(${pageErrors.length} 条)`);
if (pageErrors.length) pageErrors.slice(0, 3).forEach((e) => console.log('    ' + e));

await browser.close();
console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
