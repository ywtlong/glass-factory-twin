// T-084 版本快照与备份(node 零依赖,仅 Node 原生模块)
// 职责:把"可交付版本"打成一个带完整性校验的快照 ——
//   ① 全量文件清单 + SHA-256 哈希(manifest.json,恢复时可逐文件校验);
//   ② 源码/文档/脚本 + 已构建 dist/ 的完整副本(目录带版本时间戳);
//   ③ 重生成 docs/version.md(当前版本信息 + 快照历史,交付物自述)。
// 快照目录:默认 <项目上级>/backups/glass-factory-twin-<id>/,
//   可用环境变量 SNAPSHOT_DIR 覆盖(放项目外防 vite 监听与误打包)。
// 用法:npm run snapshot(每次 build 通过、交付前执行一次);
//       node scripts/make-snapshot.mjs [--out <目录>]
// 纯函数供 scripts/test-snapshot.mjs 冒烟(零 THREE 零 DOM 零网络)。
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');

// ---------- 纯函数 ----------

// 收集目录下全部文件(相对路径,递归;exclude 匹配相对路径子串的跳过)
export function collectFiles(root, rel = '', exclude = []) {
  const out = [];
  const full = join(root, rel);
  if (!existsSync(full)) return out;
  for (const name of readdirSync(full)) {
    const subRel = rel ? `${rel}/${name}` : name;
    if (exclude.some((x) => subRel.startsWith(x))) continue;
    const p = join(full, name);
    if (statSync(p).isDirectory()) {
      out.push(...collectFiles(root, subRel, exclude));
    } else {
      out.push(subRel);
    }
  }
  return out.sort();
}

// 计算单个文件 SHA-256(hex)
export function hashFile(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

// 构建清单对象:{id, version, time, files:[{path,size,sha256}], fileCount, totalSize}
export function buildManifest({ id, version, time, files, root }) {
  const entries = files.map((rel) => {
    const p = join(root, rel);
    return { path: rel, size: statSync(p).size, sha256: hashFile(p) };
  });
  return {
    id,
    version,
    time,
    fileCount: entries.length,
    totalSize: entries.reduce((s, e) => s + e.size, 0),
    files: entries,
  };
}

// ---------- 快照写入 ----------

// 生成快照 ID:v<version>-YYYYMMDD-HHMMSS
export function snapshotId(version, d = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `v${version}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// 复制快照:src/docs/scripts + 根交付文件 + dist/(若存在)
export function copySnapshot({ projectRoot, outDir, exclude = [] }) {
  mkdirSync(outDir, { recursive: true });
  const roots = ['src', 'docs', 'scripts'];
  for (const r of roots) {
    if (existsSync(join(projectRoot, r))) cpSync(join(projectRoot, r), join(outDir, r), { recursive: true });
  }
  const rootFiles = [
    'package.json', 'package-lock.json', 'index.html', 'vite.config.js',
    'README.md', 'PLAN.md', 'PROGRESS.md', 'start-demo.bat', 'start-demo.sh',
  ];
  for (const f of rootFiles) {
    if (existsSync(join(projectRoot, f))) cpSync(join(projectRoot, f), join(outDir, f));
  }
  if (existsSync(join(projectRoot, 'dist'))) cpSync(join(projectRoot, 'dist'), join(outDir, 'dist'), { recursive: true });
  return outDir;
}

// 读取快照目录(版本/时间/文件数/大小),供 docs/version.md 历史表
export function listSnapshots(baseDir) {
  if (!existsSync(baseDir)) return [];
  const out = [];
  for (const name of readdirSync(baseDir).sort()) {
    const dir = join(baseDir, name);
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, 'manifest.json'))) continue;
    try {
      const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
      out.push({ id: name, version: m.version, time: m.time, fileCount: m.fileCount, totalSize: m.totalSize });
    } catch { /* 损坏清单跳过 */ }
  }
  return out;
}

// 重生成 docs/version.md(当前版本 + 快照历史)
export function writeVersionDoc({ projectRoot, baseDir, summary, files }) {
  const snaps = listSnapshots(baseDir);
  const rows = snaps
    .map((s) => `- ${s.id} | ${s.time} | ${s.fileCount} 文件 | ${(s.totalSize / 1024 / 1024).toFixed(1)} MB`)
    .join('\n');
  const doc = `# 版本信息与快照说明(T-084)

> 由 \`npm run snapshot\` 自动生成,交付前执行,勿手改。

## 当前版本

- **版本**:${summary.version}
- **快照 ID**:${summary.id}
- **生成时间**:${summary.time}
- **清单文件数**:${summary.fileCount}(${(summary.totalSize / 1024 / 1024).toFixed(1)} MB)
- **已构建产物**:dist/ 已随快照备份(${existsSync(join(projectRoot, 'dist')) ? '是' : '否'},先 \`npm run build\` 再打快照)

## 快照内容与恢复

- 快照目录:${baseDir}/glass-factory-twin-${summary.id}/
- 内容:manifest.json(全量 SHA-256 清单)+ src/ + docs/ + scripts/ + 根交付文件 + dist/(构建产物)
- **校验**:\`node -e "const{createHash}=require('crypto'),fs=require('fs');const m=JSON.parse(fs.readFileSync('manifest.json','utf8'));let bad=m.files.filter(f=>createHash('sha256').update(fs.readFileSync(f.path)).digest('hex')!==f.sha256);console.log(bad.length?'✗ 损坏 '+bad.length:'✓ 全量文件哈希一致')"\`(在快照目录内执行)
- **恢复**:将快照内 src/docs/scripts/dist 覆盖回项目,再 \`npm install && npm run build\` 即可还原该版本
- **历史快照清理**:仅保留最近 N 个目录即可(备份目录位于项目外,不影响 vite 监听)

## 快照历史

${rows || '(暂无,先执行 npm run snapshot)'}

---
*${files} 个源码/文档文件已纳入清单哈希。*
`;
  writeFileSync(join(projectRoot, 'docs', 'version.md'), doc, 'utf8');
}

// ---------- 入口 ----------
export function createSnapshot({ projectRoot = PROJECT_ROOT, outBase = process.env.SNAPSHOT_DIR } = {}) {
  const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'));
  const version = pkg.version || '0.0.0';
  const id = snapshotId(version);
  const now = new Date();
  const p2 = (n, w = 2) => String(n).padStart(w, '0');
  const time = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
  const baseDir = outBase || resolve(projectRoot, '..', 'backups');
  const outDir = join(baseDir, `glass-factory-twin-${id}`);

  // ① 收集源码/文档文件(排除 node_modules / dist(单独拷)/ .trash / backups)
  const roots = ['src', 'docs', 'scripts'];
  const rootFiles = [
    'package.json', 'package-lock.json', 'index.html', 'vite.config.js',
    'README.md', 'PLAN.md', 'PROGRESS.md', 'start-demo.bat', 'start-demo.sh',
  ];
  const files = [];
  for (const r of roots) {
    if (existsSync(join(projectRoot, r))) files.push(...collectFiles(projectRoot, r, []));
  }
  for (const f of rootFiles) {
    if (existsSync(join(projectRoot, f))) files.push(f);
  }
  const totalSize = files.reduce((s, f) => s + statSync(join(projectRoot, f)).size, 0);
  const summary = { id, version, time, fileCount: files.length, totalSize };

  // ② 先重生成项目 docs/version.md(含本次 id/时间,快照副本与清单哈希都取到新文件)
  writeVersionDoc({ projectRoot, baseDir, summary, files: files.length });

  // ③ 构建清单(此时 version.md 已是本次内容,哈希一致)
  const manifest = buildManifest({ id, version, time, files, root: projectRoot });

  // ④ 复制快照副本(含新鲜 docs/version.md)
  copySnapshot({ projectRoot, outDir });

  // ⑤ 写入 manifest.json + latest 指针
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  const latest = { id, time, version, fileCount: manifest.fileCount, totalSize: manifest.totalSize };
  writeFileSync(join(baseDir, 'latest.json'), JSON.stringify(latest, null, 2), 'utf8');

  return { id, outDir, manifest, latest };
}

// 直接运行:npm run snapshot
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const r = createSnapshot();
    console.log(`✓ 快照完成:${r.id}`);
    console.log(`  目录:${r.outDir}`);
    console.log(`  清单:${r.manifest.fileCount} 文件,${(r.manifest.totalSize / 1024 / 1024).toFixed(1)} MB`);
    console.log(`  版本:${r.manifest.version}(docs/version.md 已重生成)`);
  } catch (err) {
    console.error(`✗ 快照失败:${err.message}`);
    process.exit(1);
  }
}
