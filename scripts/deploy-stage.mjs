// 发布暂存(2026-09-15 定型):把 dist 产物同步到独立静态目录,供 workbuddy_sites_deploy 发布。
//
// 为什么需要独立目录:直接发布项目目录会命中旧发布记录 → 工具报
//   「应用预留域名 <prefix>.app.workbuddy.host 未绑定到本次发布环境」而停止;
//   改为发布 **全新的独立静态目录**(language: static)即可成功绑定域名。
// 用法:node scripts/deploy-stage.mjs   (构建完成后执行)
//   → 输出到 <工作区根>/glass-twin-site/{index.html, assets/*.js}(不含 sourcemap)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectRoot, 'dist');
const outDir = path.resolve(projectRoot, '..', 'glass-twin-site');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[deploy-stage] ✗ 未找到 dist/index.html,请先 npm run build');
  process.exit(1);
}

// 清空重建(仅删暂存目录内的产物,安全)
fs.rmSync(path.join(outDir, 'assets'), { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });

fs.copyFileSync(path.join(distDir, 'index.html'), path.join(outDir, 'index.html'));
const copied = [];
for (const f of fs.readdirSync(path.join(distDir, 'assets'))) {
  if (!f.endsWith('.js')) continue; // 跳过 .map(sourcemap 不上线)
  fs.copyFileSync(path.join(distDir, 'assets', f), path.join(outDir, 'assets', f));
  copied.push(f);
}

// O-04:同步 dist 根目录下的其它静态资源(favicon.svg 等)。
//   此前脚本只复制 index.html + assets/*.js,导致新增的 favicon.svg 未上线,
//   浏览器仍会请求 /favicon.ico → 线上控制台 404 复现。
const rootAssets = [];
for (const ent of fs.readdirSync(distDir, { withFileTypes: true })) {
  if (!ent.isFile() || ent.name === 'index.html' || ent.name.endsWith('.map')) continue;
  fs.copyFileSync(path.join(distDir, ent.name), path.join(outDir, ent.name));
  rootAssets.push(ent.name);
}

const bytes = copied.reduce((s, f) => s + fs.statSync(path.join(outDir, 'assets', f)).size, 0);
console.log('[deploy-stage] ✓ 已暂存 →', outDir);
console.log('[deploy-stage]   资产:', copied.join(', '));
console.log('[deploy-stage]   根资源:', rootAssets.length ? rootAssets.join(', ') : '(无)');
console.log('[deploy-stage]   合计 %.2f MB', bytes / 1048576);
console.log('[deploy-stage] 发布参数:directory=%s / language=static / domainPrefix=glass-factory-twin', outDir);
