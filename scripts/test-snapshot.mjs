// T-084 版本快照与备份冒烟测试(node 纯逻辑层,零 THREE 零 DOM 零网络)
// 验证:① collectFiles 递归收集/排除
//      ② hashFile SHA-256 确定性(同文件同哈希、不同文件不同哈希)
//      ③ buildManifest 清单结构(条数/大小/哈希字段)
//      ④ snapshotId 时间戳格式
//      ⑤ createSnapshot 全链路:临时目录工程 → 快照副本 + manifest + latest + version.md
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  collectFiles, hashFile, buildManifest, snapshotId, createSnapshot, listSnapshots,
} from '../scripts/make-snapshot.mjs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① collectFiles:递归收集 / exclude 排除');
{
  const d = mkdtempSync(join(tmpdir(), 'snap-coll-'));
  mkdirSync(join(d, 'a', 'b'), { recursive: true });
  writeFileSync(join(d, 'a', 'f1.js'), 'x');
  writeFileSync(join(d, 'a', 'b', 'f2.mjs'), 'y');
  writeFileSync(join(d, 'a', 'skip.txt'), 'z');
  const all = collectFiles(d, '', []);
  ok(all.length === 3 && all.includes('a/f1.js') && all.includes('a/b/f2.mjs'), `收集 3 文件(实际 ${all.length})`);
  const ex = collectFiles(d, '', ['a/b']);
  ok(ex.length === 2 && !ex.includes('a/b/f2.mjs'), 'exclude 子目录生效');
  ok(collectFiles(join(d, 'none'), '', []) instanceof Array, '不存在目录 → 空数组');
  rmSync(d, { recursive: true, force: true });
}

console.log('② hashFile:SHA-256 确定性');
{
  const d = mkdtempSync(join(tmpdir(), 'snap-hash-'));
  const f1 = join(d, 'a.txt');
  const f2 = join(d, 'b.txt');
  writeFileSync(f1, '玻璃数字孪生');
  writeFileSync(f2, '玻璃数字孪生.');
  const h1 = hashFile(f1);
  ok(h1.length === 64 && /^[0-9a-f]{64}$/.test(h1), `哈希 64 位 hex(实际 ${h1.length})`);
  ok(hashFile(f1) === h1, '同文件两次哈希一致');
  ok(hashFile(f2) !== h1, '不同内容哈希不同');
  rmSync(d, { recursive: true, force: true });
}

console.log('③ buildManifest:清单结构');
{
  const d = mkdtempSync(join(tmpdir(), 'snap-man-'));
  writeFileSync(join(d, 'x.js'), 'hello');
  const m = buildManifest({ id: 'v1-20260806-000000', version: '1.0.0', time: '2026-08-06 22:00:00', files: ['x.js'], root: d });
  ok(m.id === 'v1-20260806-000000' && m.version === '1.0.0', 'id/version 透传');
  ok(m.fileCount === 1 && m.files[0].path === 'x.js' && m.files[0].size === 5, `文件条目 path/size(实际 ${m.fileCount})`);
  ok(m.files[0].sha256 === hashFile(join(d, 'x.js')), '条目哈希与实算一致');
  ok(m.totalSize === 5, `totalSize 汇总(实际 ${m.totalSize})`);
  rmSync(d, { recursive: true, force: true });
}

console.log('④ snapshotId:格式 v<版本>-YYYYMMDD-HHMMSS');
{
  const id = snapshotId('1.0.0', new Date(2026, 7, 6, 22, 5, 9));
  ok(id === 'v1.0.0-20260806-220509', `时间戳格式(实际 ${id})`);
  ok(snapshotId('0.1.0').startsWith('v0.1.0-'), '版本前缀');
}

console.log('⑤ createSnapshot 全链路:临时工程 → 快照副本 + manifest + latest + version.md');
{
  const d = mkdtempSync(join(tmpdir(), 'snap-proj-'));
  mkdirSync(join(d, 'src'), { recursive: true });
  mkdirSync(join(d, 'docs'), { recursive: true });
  mkdirSync(join(d, 'scripts'), { recursive: true });
  mkdirSync(join(d, 'dist'), { recursive: true });
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 't', version: '2.3.4' }));
  writeFileSync(join(d, 'src', 'main.js'), 'console.log(1)');
  writeFileSync(join(d, 'docs', 'readme.md'), '# r');
  writeFileSync(join(d, 'scripts', 'run.mjs'), 'export {}');
  writeFileSync(join(d, 'dist', 'index.html'), '<html></html>');
  const outBase = mkdtempSync(join(tmpdir(), 'snap-out-'));
  const r = createSnapshot({ projectRoot: d, outBase });
  ok(r.id.startsWith('v2.3.4-'), `快照 ID 带版本(实际 ${r.id})`);
  ok(existsSync(join(r.outDir, 'manifest.json')), 'manifest.json 写入');
  ok(existsSync(join(r.outDir, 'src', 'main.js')) && existsSync(join(r.outDir, 'dist', 'index.html')), 'src/dist 副本齐备');
  ok(existsSync(join(r.outDir, 'docs', 'readme.md')) && existsSync(join(r.outDir, 'scripts', 'run.mjs')), 'docs/scripts 副本齐备');
  const m = JSON.parse(readFileSync(join(r.outDir, 'manifest.json'), 'utf8'));
  ok(m.fileCount === 4, `清单 4 文件(src/docs/scripts/package,dist 属构建产物不入清单;实际 ${m.fileCount})`);
  ok(m.files.every((f) => f.sha256 === hashFile(join(d, f.path))), '清单哈希与源文件全一致');
  const latest = JSON.parse(readFileSync(join(outBase, 'latest.json'), 'utf8'));
  ok(latest.id === r.id && latest.version === '2.3.4', 'latest.json 指针正确');
  ok(existsSync(join(d, 'docs', 'version.md')), 'version.md 已重生成');
  const vdoc = readFileSync(join(r.outDir, 'docs', 'version.md'), 'utf8');
  ok(vdoc.indexOf(`**快照 ID**:${r.id}`) >= 0, '快照副本内 version.md 为本次快照(先重生成后复制,防一代滞后)');
  const snaps = listSnapshots(outBase);
  ok(snaps.length === 1 && snaps[0].id === `glass-factory-twin-${r.id}`, 'listSnapshots 读到 1 条(目录名含前缀)');
  rmSync(d, { recursive: true, force: true });
  rmSync(outBase, { recursive: true, force: true });
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
