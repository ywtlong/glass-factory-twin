#!/usr/bin/env node
// DT-007 制品 manifest CLI：对 dist 全文件生成 SHA-256 清单，并校验 HTML 引用的 JS/CSS/模型/纹理全部存在。
// 用法：
//   node scripts/dt-artifact-manifest.mjs                        # 生成 dist-manifest.json
//   node scripts/dt-artifact-manifest.mjs --release-id REL-1     # 写入 releaseId
//   node scripts/dt-artifact-manifest.mjs --dist dist --out dist-manifest.json
//   node scripts/dt-artifact-manifest.mjs --compare old.json      # 与旧 manifest 对比
//   node scripts/dt-artifact-manifest.mjs --json                 # 结果以 JSON 输出到 stdout
// 退出码：0 通过；1 存在缺失引用或与旧包不一致；2 参数或 IO 错误（如未构建）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MANIFEST_FILE_NAME,
  buildArtifactManifest,
  compareArtifactManifests,
  validateHtmlReferences,
  walkDistFiles,
} from './_lib/dt-artifact-manifest.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const flags = { dist: path.join(projectRoot, 'dist'), out: '', releaseId: '', compare: '', json: false, skipSourcemap: false };
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === '--json') flags.json = true;
  else if (a === '--skip-sourcemap') flags.skipSourcemap = true;
  else if (a === '--dist') flags.dist = argv[++i] || flags.dist;
  else if (a.startsWith('--dist=')) flags.dist = a.slice('--dist='.length);
  else if (a === '--out') flags.out = argv[++i] || '';
  else if (a.startsWith('--out=')) flags.out = a.slice('--out='.length);
  else if (a === '--release-id') flags.releaseId = argv[++i] || '';
  else if (a.startsWith('--release-id=')) flags.releaseId = a.slice('--release-id='.length);
  else if (a === '--compare') flags.compare = argv[++i] || '';
  else if (a.startsWith('--compare=')) flags.compare = a.slice('--compare='.length);
  else {
    console.error(`错误：未知参数 ${a}`);
    process.exit(2);
  }
}

function done(payload, code) {
  if (flags.json) process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  else if (!payload.ok) {
    for (const m of payload.missing || []) console.error(`[artifact] ✗ ${m.from} → ${m.url || '(无引用)'}：${m.message}`);
  }
  process.exit(code);
}

const distDir = path.resolve(flags.dist);
const outFile = flags.out ? path.resolve(flags.out) : path.join(projectRoot, MANIFEST_FILE_NAME);

// 未构建直接报错，避免生成空清单假装通过。
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  const msg = `未找到 ${path.join(distDir, 'index.html')}，请先 npm run build`;
  if (flags.json) process.stdout.write(`${JSON.stringify({ ok: false, error: msg }, null, 2)}\n`);
  else console.error(`[artifact] ✗ ${msg}`);
  process.exit(2);
}

// 目录里可能有多个 html（如 404 页），逐个校验。
const htmlFiles = walkDistFiles(distDir, { exclude: [path.basename(outFile)] })
  .filter((rel) => rel.toLowerCase().endsWith('.html'))
  .map((rel) => ({ path: rel }));

const refCheck = validateHtmlReferences({ distDir, htmlFiles });

if (refCheck.missing.some((m) => m.code !== 'ARTIFACT_REF_MISSING' && m.code !== 'ARTIFACT_REF_ESCAPED')) {
  // 没有解析出任何引用属于配置异常，按 IO 错误处理。
  done({ ok: false, error: 'HTML 未解析出可用引用，检查构建产物结构', missing: refCheck.missing }, 2);
}

let manifest;
try {
  manifest = buildArtifactManifest({
    distDir,
    releaseId: flags.releaseId,
    skipSourcemap: flags.skipSourcemap,
    // 清单自身若落在 dist 内，不能把自己算进去，否则哈希自指。
    exclude: [path.basename(outFile), MANIFEST_FILE_NAME],
  });
} catch (e) {
  done({ ok: false, error: String(e.message || e) }, 2);
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

let comparison = null;
if (flags.compare) {
  const oldPath = path.resolve(flags.compare);
  if (!fs.existsSync(oldPath)) done({ ok: false, error: `对比基线不存在：${oldPath}` }, 2);
  comparison = compareArtifactManifests(JSON.parse(fs.readFileSync(oldPath, 'utf8')), manifest);
}

if (!refCheck.ok) {
  done(
    { ok: false, manifest, manifestPath: outFile, missing: refCheck.missing, references: refCheck.references, comparison },
    1,
  );
}
if (comparison && !comparison.same) {
  done({ ok: false, manifest, manifestPath: outFile, missing: [], references: refCheck.references, comparison }, 1);
}

const payload = {
  ok: true,
  manifest,
  manifestPath: outFile,
  missing: [],
  references: refCheck.references,
  comparison,
};
if (flags.json) {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
} else {
  console.log(`[artifact] ✓ 清单已生成 → ${outFile}`);
  console.log(`[artifact]   文件 ${manifest.fileCount} 个 / ${(manifest.totalBytes / 1048576).toFixed(2)} MB`);
  console.log(`[artifact]   digest ${manifest.digest}`);
  console.log(`[artifact]   HTML 引用 ${refCheck.checked} 条，全部存在`);
  if (comparison) console.log(`[artifact]   与基线一致：${comparison.same ? '是' : '否'}`);
}
process.exit(0);
