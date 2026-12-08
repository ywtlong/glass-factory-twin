// 发布暂存(2026-09-15 定型,DT-008 修复):把 dist 产物同步到独立静态目录,供 workbuddy_sites_deploy 发布。
//
// 为什么需要独立目录:直接发布项目目录会命中旧发布记录 → 工具报
//   「应用预留域名 <prefix>.app.workbuddy.host 未绑定到本次发布环境」而停止;
//   改为发布 **全新的独立静态目录**(language: static)即可成功绑定域名。
// 用法:node scripts/deploy-stage.mjs   (构建完成后执行)
//   → 输出到 <工作区根>/glass-twin-site/{index.html, assets/**, deploy-manifest.json}
//   可用 --dist <dir> / --out <dir> 指向其它产物与暂存目录(测试与预发演练用)。
//
// DT-008 修复点:
//   1. 旧逻辑只复制 assets/*.js,导致 CSS/GLB/纹理全部漏上线(白屏但控制台无报错);
//      现在递归复制 assets 下全部文件(仅跳过 .map)。
//   2. 复制后按 HTML 引用逐条校验,缺引用退出码 1 —— 漏复制不再静默通过。
//   3. 写入 deploy-manifest.json(文件/字节/sha256/digest),供 G8/G9 绑定线上包哈希。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEPLOY_MANIFEST_FILE_NAME,
  buildArtifactManifest,
  validateHtmlReferences,
  walkDistFiles,
} from './_lib/dt-artifact-manifest.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// --dist/--out 仅用于测试与预发演练,默认行为与历史一致。
const cliArgs = process.argv.slice(2);
let distArg = '';
let outArg = '';
for (let i = 0; i < cliArgs.length; i += 1) {
  const a = cliArgs[i];
  if (a === '--dist') distArg = cliArgs[++i] || '';
  else if (a.startsWith('--dist=')) distArg = a.slice('--dist='.length);
  else if (a === '--out') outArg = cliArgs[++i] || '';
  else if (a.startsWith('--out=')) outArg = a.slice('--out='.length);
  else {
    console.error(`[deploy-stage] ✗ 未知参数 ${a}`);
    process.exit(2);
  }
}
const distDir = distArg ? path.resolve(distArg) : path.join(projectRoot, 'dist');
const outDir = outArg ? path.resolve(outArg) : path.resolve(projectRoot, '..', 'glass-twin-site');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[deploy-stage] ✗ 未找到 dist/index.html,请先 npm run build');
  process.exit(1);
}

// 清空重建(仅删暂存目录内的产物,安全)
fs.rmSync(path.join(outDir, 'assets'), { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });

fs.copyFileSync(path.join(distDir, 'index.html'), path.join(outDir, 'index.html'));

// 递归复制 assets(含子目录),只跳过 sourcemap。
const copied = [];
const copyTree = (relBase) => {
  const absDir = path.join(distDir, relBase);
  if (!fs.existsSync(absDir)) return;
  for (const ent of fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = `${relBase}/${ent.name}`;
    const abs = path.join(distDir, rel);
    if (ent.isDirectory()) {
      fs.mkdirSync(path.join(outDir, rel), { recursive: true });
      copyTree(rel);
      continue;
    }
    if (!ent.isFile() || ent.name.endsWith('.map')) continue; // sourcemap 不上线
    fs.copyFileSync(abs, path.join(outDir, rel));
    copied.push(rel);
  }
};
copyTree('assets');

// DT-206（2026-12-07）：把 `dist/__src/` 一并上线。
//   它不是产品运行依赖（index.html 不引用），而是**真机探针的数据源**：
//   probe-pick-latency 必须量到产品真实执行的那份 pick-bvh.js，线上取证时
//   也只有把这些源文件放上去，才能对**线上产物**做双口径对比（否则线上探针
//   直接判红 "Failed to fetch dynamically imported module"）。
//   体积约 30KB，不参与渲染、不影响首屏。
fs.rmSync(path.join(outDir, '__src'), { recursive: true, force: true });
copyTree('__src');

// O-04:同步 dist 根目录下的其它静态资源(favicon.svg 等)。
//   此前脚本只复制 index.html + assets/*.js,导致新增的 favicon.svg 未上线,
//   浏览器仍会请求 /favicon.ico → 线上控制台 404 复现。
const rootAssets = [];
for (const ent of fs.readdirSync(distDir, { withFileTypes: true })) {
  if (!ent.isFile() || ent.name === 'index.html' || ent.name.endsWith('.map')) continue;
  fs.copyFileSync(path.join(distDir, ent.name), path.join(outDir, ent.name));
  rootAssets.push(ent.name);
}

// 暂存清单:先算哈希再落盘,避免把自己的写入带进清单。
const manifest = buildArtifactManifest({
  distDir: outDir,
  exclude: [DEPLOY_MANIFEST_FILE_NAME],
});
fs.writeFileSync(path.join(outDir, DEPLOY_MANIFEST_FILE_NAME), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

// 引用校验:HTML 里点到的 JS/CSS/模型/纹理必须都在暂存目录里。
const htmlFiles = walkDistFiles(outDir, { exclude: [DEPLOY_MANIFEST_FILE_NAME] })
  .filter((rel) => rel.toLowerCase().endsWith('.html'))
  .map((rel) => ({ path: rel }));
const refCheck = validateHtmlReferences({ distDir: outDir, htmlFiles });

const bytes = manifest.totalBytes;
console.log('[deploy-stage] ✓ 已暂存 →', outDir);
console.log('[deploy-stage]   资产:', copied.length ? copied.join(', ') : '(无)');
console.log('[deploy-stage]   根资源:', rootAssets.length ? rootAssets.join(', ') : '(无)');
console.log('[deploy-stage]   合计 %.2f MB', bytes / 1048576);
console.log('[deploy-stage]   清单: %s(文件 %d / digest %s)', DEPLOY_MANIFEST_FILE_NAME, manifest.fileCount, manifest.digest);
console.log('[deploy-stage] 发布参数:directory=%s / language=static / domainPrefix=glass-factory-twin', outDir);

if (!refCheck.ok) {
  for (const m of refCheck.missing) {
    console.error('[deploy-stage] ✗ 缺引用 %s → %s:%s', m.from, m.url || '(无引用)', m.message);
  }
  console.error('[deploy-stage] ✗ 暂存目录不完整,拒绝进入发布流程');
  process.exit(1);
}
console.log('[deploy-stage]   HTML 引用 %d 条,全部存在', refCheck.checked);
