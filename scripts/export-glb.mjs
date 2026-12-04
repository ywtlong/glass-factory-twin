// GLB 导出器(2026-10-09 固化):把运行时场景导出为 .glb 文件并落盘
//
// 为什么必须走浏览器:本项目纹理含 60 处运行时 CanvasTexture(标签牌/看板/数显屏),
// node 端无真实 canvas → 只能由真机浏览器导出后回传落盘。
//
// 用法:
//   node scripts/export-glb.mjs                          # 全场景 → exports/glass-factory-twin.glb
//   node scripts/export-glb.mjs --split                  # 分模块导出(每顶层组一个 .glb)
//   node scripts/export-glb.mjs --include "智能立体仓库(AS/RS)"   # 只导指定模块
//   node scripts/export-glb.mjs --url http://127.0.0.1:8080/       # 指定页面地址
//   node scripts/export-glb.mjs --out D:/some/where      # 指定输出目录
//   node scripts/export-glb.mjs --expand-instances        # 展开实例(最大兼容:去除 EXT_mesh_gpu_instancing,适配 UE5/旧导入器)
//
// 输出:exports/ 目录下 .glb 文件 + 控制台打印绝对路径与体量
import { createRequire } from 'node:module';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

// ---------- 参数解析 ----------
const argv = process.argv.slice(2);
const hasFlag = (f) => argv.includes(f);
const valOf = (f, d) => {
  const i = argv.indexOf(f);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const URL_ARG = valOf('--url', 'http://127.0.0.1:8080/');
const OUT_DIR = path.resolve(valOf('--out', 'exports'));
const SPLIT = hasFlag('--split');
const EXPAND = hasFlag('--expand-instances');
const INCLUDE = valOf('--include', null);
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';

mkdirSync(OUT_DIR, { recursive: true });
console.log('输出目录:', OUT_DIR);

// ---------- 启动浏览器 ----------
const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--disable-dev-shm-usage'],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(900000); // 全场景导出约 2.5 分钟,放宽超时
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));

// 下载处理器:浏览器触发 <a download> → 捕获并落盘
const saved = [];
page.on('download', async (dl) => {
  const suggested = dl.suggestedFilename() || `scene-${Date.now()}.glb`;
  const target = path.join(OUT_DIR, suggested);
  try {
    await dl.saveAs(target);
    const bytes = statSync(target).size;
    saved.push({ file: target, bytes, mb: +(bytes / 1048576).toFixed(2) });
    console.log(`  ✓ 已保存 ${path.basename(target)} · ${(bytes / 1048576).toFixed(2)} MB`);
  } catch (e) {
    console.log('  ✗ 下载保存失败:', String(e).slice(0, 160));
  }
});

console.log('\n打开页面:', URL_ARG);
await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
console.log('等待场景装配(约 16s)...');
await page.waitForTimeout(16000);

const ready = await page.evaluate(() => typeof window.__EXPORT_GLB__ === 'function');
if (!ready) {
  console.log('✗ 导出钩子未就绪(__EXPORT_GLB__ 不存在)—— 请确认页面为最新构建');
  await browser.close();
  process.exit(1);
}

// 场景体量(导出前预告)
const st = await page.evaluate(() => window.__EXPORT_STATS__());
console.log(`场景体量:mesh=${st.meshes} 三角形=${st.triangles} 材质=${st.materials} 纹理=${st.textures} IM=${st.instancedMeshes}(${st.instancedCount} 实例)`);

// ---------- 执行导出 ----------
if (SPLIT) {
  const groups = await page.evaluate(() => window.__EXPORT_GROUPS__().map((g) => ({
    name: g.name,
    meshes: g.stats.meshes,
  })));
  // 只导有实体 mesh 的组,按体量降序
  const list = groups.filter((g) => g.meshes >= 20).sort((a, b) => b.meshes - a.meshes).map((g) => g.name);
  console.log(`\n分模块导出:${list.length} 个模块(每模块 ≥20 mesh)`);
  const t0 = Date.now();
  for (let i = 0; i < list.length; i += 1) {
    const nm = list[i];
    console.log(`[${i + 1}/${list.length}] ${nm}`);
    // eslint-disable-next-line no-await-in-loop
    await page.evaluate((n) => window.__EXPORT_GLB__({ include: [n], download: true, instanced: true, maxTextureSize: 1024 }), nm);
    // eslint-disable-next-line no-await-in-loop
    await page.waitForTimeout(600); // 给下载事件留时间
  }
  console.log('分模块共耗时(含传输):', ((Date.now() - t0) / 1000).toFixed(1) + 's');
} else {
  const opts = {
    download: true,
    expandInstances: EXPAND,
    maxTextureSize: 1024,
    filename: INCLUDE ? `glass-factory-twin-${INCLUDE.replace(/[^\w\u4e00-\u9fa5-]/g, '_')}${EXPAND ? '-compat' : ''}.glb` : (EXPAND ? 'glass-factory-twin-compat.glb' : 'glass-factory-twin.glb'),
  };
  if (INCLUDE) opts.include = [INCLUDE];
  console.log(`\n导出中${INCLUDE ? `(模块:${INCLUDE})` : '(全场景)'} —— 全场景约需 2.5 分钟...`);
  const t0 = Date.now();
  const r = await page.evaluate((o) => window.__EXPORT_GLB__(o), opts);
  console.log(`导出完成:${r.mb} MB / 引擎内耗时 ${(r.ms / 1000).toFixed(1)}s / 实际等待 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  // 等下载落盘
  for (let i = 0; i < 60 && saved.length === 0; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await page.waitForTimeout(500);
  }
}

await page.waitForTimeout(2000);
if (pageErrors.length) {
  console.log('\n⚠ 页面异常:', pageErrors.slice(0, 3).join(' | '));
}
await browser.close();

// ---------- 结果汇总 ----------
console.log('\n=== 导出结果 ===');
if (!saved.length) {
  console.log('✗ 未捕获到任何下载文件');
  process.exit(1);
}
let total = 0;
for (const s of saved) {
  total += s.bytes;
  console.log(`${s.mb} MB  ${s.file}`);
}
console.log(`\n共 ${saved.length} 个文件 / 合计 ${(total / 1048576).toFixed(2)} MB`);
console.log('输出目录:', OUT_DIR);
