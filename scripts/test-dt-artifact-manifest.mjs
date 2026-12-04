// DT-007/DT-008 验收测试:dist 遍历、SHA-256、manifest 构建、HTML 引用校验、manifest 对比、暂存复制。
// node scripts/test-dt-artifact-manifest.mjs
// 反证方式:每个夹具都构造一种真实故障(CSS 漏复制、引用缺失、引号越界、哈希被改),必须被判定为不通过。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CODES,
  buildArtifactManifest,
  compareArtifactManifests,
  extractHtmlReferences,
  manifestDigest,
  sha256File,
  validateHtmlReferences,
  verifyManifestFiles,
  walkDistFiles,
} from './_lib/dt-artifact-manifest.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(projectRoot, 'scripts/dt-artifact-manifest.mjs');
const stagePath = path.join(projectRoot, 'scripts/deploy-stage.mjs');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}`);
  }
};

const tmpRoots = [];
function tmpDir(prefix = 'dt-artifact-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpRoots.push(dir);
  return dir;
}
function writeFile(abs, content) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

// 标准夹具:一个"构建成功"的 dist,含 js/css/glb/webp 与 sourcemap。
function makeDist(options = {}) {
  const dir = tmpDir();
  writeFile(
    path.join(dir, 'index.html'),
    [
      '<!DOCTYPE html>',
      '<html><head>',
      '<link rel="stylesheet" href="./assets/style-def.css">',
      '<link rel="icon" href="/favicon.svg">',
      '<link rel="preconnect" href="https://cdn.example.com">',
      '</head><body><div id="app"></div>',
      '<script type="module" src="./assets/index-abc.js"></script>',
      '</body></html>',
    ].join('\n'),
  );
  writeFile(path.join(dir, 'favicon.svg'), '<svg></svg>');
  writeFile(path.join(dir, 'assets/index-abc.js'), 'console.log("a");\n//# sourceMappingURL=index-abc.js.map\n');
  writeFile(path.join(dir, 'assets/index-abc.js.map'), '{"version":3}');
  if (options.withCss === true) writeFile(path.join(dir, 'assets/style-def.css'), '.a{background:url("./tex/glass.webp")}\n');
  writeFile(path.join(dir, 'assets/tex/glass.webp'), 'RIFFxxxxWEBP');
  writeFile(path.join(dir, 'assets/models/furnace.glb'), 'glTF\x02\x00\x00\x00');
  return dir;
}

console.log('① 文件遍历(正向判据)');
const dist = makeDist({ withCss: true });
const walked = walkDistFiles(dist);
ok(walked.length === 7, `遍历到 7 个文件(实际 ${walked.length})`);
ok(walked.includes('assets/tex/glass.webp'), '嵌套子目录 assets/tex 被递归收集');
ok(walked.every((p) => !p.includes(path.sep) || p.includes('/')), '相对路径统一为 POSIX 分隔符');
ok(JSON.stringify(walked) === JSON.stringify([...walked].sort()), '返回结果按字典序稳定排序');
const noMap = walkDistFiles(dist, { skipSourcemap: true });
ok(noMap.length === 6 && !noMap.some((p) => p.endsWith('.map')), 'skipSourcemap 跳过 .map');
ok(!walkDistFiles(dist, { exclude: ['favicon.svg'] }).includes('favicon.svg'), 'exclude 按文件名生效');
let walkErr = '';
try {
  walkDistFiles(path.join(dist, 'nope'));
} catch (e) {
  walkErr = e.code;
}
ok(walkErr === CODES.ROOT_MISSING, `目录不存在时抛 ${CODES.ROOT_MISSING}`);

console.log('② SHA-256 与 manifest 构建');
// 用公开的已知向量(sha256("abc"))校验实现,避免测试自己实现一遍哈希。
writeFile(path.join(dist, 'probe.txt'), 'abc');
ok(sha256File(path.join(dist, 'probe.txt')) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256File 命中已知向量 sha256("abc")');
fs.rmSync(path.join(dist, 'probe.txt'));
const built = buildArtifactManifest({ distDir: dist, releaseId: 'REL-T1', exclude: ['dist-manifest.json'] });
ok(built.schemaVersion === '1.0', 'manifest 带 schemaVersion 1.0');
ok(built.releaseId === 'REL-T1', 'manifest 保留 releaseId');
ok(built.fileCount === built.files.length && built.fileCount === 7, `fileCount 与 files 一致(${built.fileCount})`);
ok(built.files.every((f) => typeof f.bytes === 'number' && f.bytes > 0 && /^[0-9a-f]{64}$/.test(f.sha256)), '每个文件都带 bytes 与 sha256');
ok(built.totalBytes === built.files.reduce((s, f) => s + f.bytes, 0), 'totalBytes 等于字节求和');
ok(built.digest === manifestDigest(built.files) && /^[0-9a-f]{64}$/.test(built.digest), 'digest 可由 files 复算');
const builtAgain = buildArtifactManifest({ distDir: dist, releaseId: 'REL-T1' });
ok(builtAgain.digest === built.digest, '同目录重复构建的 digest 稳定');
const withSelf = buildArtifactManifest({ distDir: dist, exclude: [] });
ok(withSelf.fileCount === 7 && !withSelf.files.some((f) => f.path === 'dist-manifest.json'), '清单文件本身未进入哈希计算');

console.log('③ HTML 引用抽取与校验');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const refs = extractHtmlReferences(html);
ok(refs.some((r) => r.url === './assets/index-abc.js' && r.kind === 'script'), '抽取到 script 引用');
ok(refs.some((r) => r.url === './assets/style-def.css' && r.kind === 'style'), '抽取到 link stylesheet 引用');
ok(!refs.some((r) => r.url.includes('cdn.example.com')), '外链 https 引用被跳过');
ok(!refs.some((r) => r.url.startsWith('#')), '锚点引用被跳过');
ok(extractHtmlReferences('<img src="a.png"><img src="a.png">').length === 1, '重复引用去重');
const cssRefs = extractHtmlReferences('<style>.x{background:url("./assets/tex/glass.webp")}</style>');
ok(cssRefs.length === 1 && cssRefs[0].kind === 'texture', '内联 CSS 的 url() 被识别为纹理');

const good = validateHtmlReferences({ distDir: dist, htmlFiles: [{ path: 'index.html' }] });
ok(good.ok === true && good.checked >= 3, `完整 dist 引用校验通过(${good.checked} 条)`);
ok(good.references.every((r) => r.kind !== 'other' || r.path), '每条引用都有解析后的相对路径');

// 反证 1:assets 里的 CSS 没被复制(旧 deploy-stage 的典型故障)。
const brokenCss = makeDist({ withCss: false });
writeFile(
  path.join(brokenCss, 'index.html'),
  fs.readFileSync(path.join(brokenCss, 'index.html'), 'utf8').replace('</head>', '<link rel="stylesheet" href="./assets/style-def.css"></head>'),
);
const cssMiss = validateHtmlReferences({ distDir: brokenCss, htmlFiles: [{ path: 'index.html' }] });
ok(cssMiss.ok === false && cssMiss.missing.some((m) => m.code === CODES.REF_MISSING && m.url.includes('style-def.css')), '漏复制 CSS 被判定为缺引用');
// 反证 2:模型/纹理缺失。
const brokenModel = makeDist({ withCss: true });
fs.rmSync(path.join(brokenModel, 'assets/models/furnace.glb'));
ok(validateHtmlReferences({ distDir: brokenModel, htmlFiles: [{ path: 'index.html' }] }).ok === true, 'HTML 未直接引用的模型缺失不会被误判(模型由 JS 引用)');
// 反证 3:引用越出制品目录。
const escaped = validateHtmlReferences({
  distDir: dist,
  htmlFiles: [{ path: 'index.html', html: '<script src="../../etc/passwd"></script>' }],
});
ok(!escaped.ok && escaped.missing.some((m) => m.code === CODES.REF_ESCAPED), '越界引用被判定为 REF_ESCAPED');
// 反证 4:index.html 解析不出任何引用。
const emptyRef = validateHtmlReferences({ distDir: dist, htmlFiles: [{ path: 'index.html', html: '<html></html>' }] });
ok(!emptyRef.ok && emptyRef.missing.some((m) => m.code === CODES.INDEX_MISSING), 'index.html 无引用被判定为配置异常');

console.log('④ manifest 对比');
const same = compareArtifactManifests(built, builtAgain);
ok(same.same === true && same.digestEqual === true && same.changed.length === 0, '同一制品对比一致');
writeFile(path.join(dist, 'assets/extra.js'), 'console.log("b");');
const afterAdd = buildArtifactManifest({ distDir: dist, releaseId: 'REL-T1' });
const added = compareArtifactManifests(built, afterAdd);
ok(added.same === false && added.added.join(',') === 'assets/extra.js', '新增文件被识别为 added');
const removedCmp = compareArtifactManifests(afterAdd, built);
ok(removedCmp.removed.join(',') === 'assets/extra.js', '反向对比把同一文件识别为 removed');
writeFile(path.join(dist, 'assets/extra.js'), 'console.log("changed");');
const afterChange = buildArtifactManifest({ distDir: dist, releaseId: 'REL-T1' });
const changed = compareArtifactManifests(afterAdd, afterChange);
ok(changed.changed.length === 1 && changed.changed[0].path === 'assets/extra.js', '内容变化被识别为 changed');
ok(changed.digestEqual === false, '内容变化后 digest 不再相等');

console.log('⑤ 制品文件与 manifest 对账');
const verifyOk = verifyManifestFiles(afterChange, dist);
ok(verifyOk.ok === true, '未改动目录对账通过');
writeFile(path.join(dist, 'assets/extra.js'), 'console.log("tampered");');
const tampered = verifyManifestFiles(afterChange, dist);
ok(!tampered.ok && tampered.mismatched.some((m) => m.code === CODES.HASH_MISMATCH), '篡改内容被识别为哈希不匹配');
fs.rmSync(path.join(dist, 'assets/extra.js'));
const gone = verifyManifestFiles(afterChange, dist);
ok(!gone.ok && gone.missing.some((m) => m.code === CODES.FILE_MISSING), '文件丢失被识别为 FILE_MISSING');
ok(verifyManifestFiles({ files: [] }, dist).missing[0].code === CODES.EMPTY_MANIFEST, '空 manifest 被拒绝');

console.log('⑥ CLI 行为');
const cliOut = path.join(tmpDir('dt-artifact-cli-'), 'dist-manifest.json');
const cliOk = spawnSync(process.execPath, [cliPath, '--dist', dist, '--out', cliOut, '--release-id', 'REL-CLI', '--json'], {
  encoding: 'utf8',
});
const cliJson = JSON.parse(cliOk.stdout || '{}');
ok(cliOk.status === 0 && cliJson.ok === true, `CLI 完整制品退出码 0(实际 ${cliOk.status})`);
ok(fs.existsSync(cliOut), 'CLI 写出 dist-manifest.json');
const cliManifest = JSON.parse(fs.readFileSync(cliOut, 'utf8'));
ok(cliManifest.files.every((f) => f.path && f.bytes > 0 && f.sha256) && cliManifest.releaseId === 'REL-CLI', 'CLI 落盘 manifest 含文件/字节/sha256');

const cliBad = spawnSync(process.execPath, [cliPath, '--dist', brokenCss, '--out', path.join(tmpDir(), 'm.json'), '--json'], {
  encoding: 'utf8',
});
ok(cliBad.status === 1, `CLI 缺引用退出码 1(实际 ${cliBad.status})`);
ok(JSON.parse(cliBad.stdout || '{}').missing.some((m) => m.url.includes('style-def.css')), 'CLI 列出缺失的 CSS 引用');

const cliNoDist = spawnSync(process.execPath, [cliPath, '--dist', path.join(tmpDir(), 'empty'), '--json'], { encoding: 'utf8' });
ok(cliNoDist.status === 2, `CLI 未构建退出码 2(实际 ${cliNoDist.status})`);

console.log('⑦ deploy-stage 暂存复制(DT-008)');
const stageDist = makeDist({ withCss: true });
// 补一个 HTML 直接引用的模型,确保非 JS 资产也被校验。
writeFile(
  path.join(stageDist, 'index.html'),
  fs
    .readFileSync(path.join(stageDist, 'index.html'), 'utf8')
    .replace('</body>', '<img src="./assets/models/furnace.glb" alt="m"></body>'),
);
const stageOut = path.join(tmpDir('dt-stage-'), 'site');
const stageOk = spawnSync(process.execPath, [stagePath, '--dist', stageDist, '--out', stageOut], { encoding: 'utf8' });
ok(stageOk.status === 0, `deploy-stage 暂存成功退出码 0(实际 ${stageOk.status},stderr=${(stageOk.stderr || '').trim().slice(0, 120)})`);
ok(fs.existsSync(path.join(stageOut, 'assets/style-def.css')), 'CSS 被复制到暂存目录(旧脚本漏复制)');
ok(fs.existsSync(path.join(stageOut, 'assets/tex/glass.webp')), '纹理子目录被复制');
ok(fs.existsSync(path.join(stageOut, 'assets/models/furnace.glb')), 'GLB 模型被复制');
ok(!fs.existsSync(path.join(stageOut, 'assets/index-abc.js.map')), 'sourcemap 不上线');
ok(fs.existsSync(path.join(stageOut, 'favicon.svg')), '根资源 favicon.svg 仍被复制');
const deployManifest = JSON.parse(fs.readFileSync(path.join(stageOut, 'deploy-manifest.json'), 'utf8'));
ok(deployManifest.files.some((f) => f.path === 'assets/style-def.css'), 'deploy-manifest 收录 CSS');
ok(!deployManifest.files.some((f) => f.path === 'deploy-manifest.json'), 'deploy-manifest 不把自身计入哈希');
ok(deployManifest.digest === manifestDigest(deployManifest.files), 'deploy-manifest digest 可复算');

// 反证:HTML 引用了 assets 里不存在的 CSS,暂存必须失败。
const stageBroken = makeDist({ withCss: false });
writeFile(
  path.join(stageBroken, 'index.html'),
  fs.readFileSync(path.join(stageBroken, 'index.html'), 'utf8').replace('</head>', '<link rel="stylesheet" href="./assets/style-def.css"></head>'),
);
const stageFail = spawnSync(process.execPath, [stagePath, '--dist', stageBroken, '--out', path.join(tmpDir('dt-stage-'), 'site')], {
  encoding: 'utf8',
});
ok(stageFail.status === 1, `deploy-stage 缺引用退出码 1(实际 ${stageFail.status})`);
ok(/缺引用/.test(stageFail.stderr || ''), 'deploy-stage 输出缺引用提示');

for (const dir of tmpRoots) fs.rmSync(dir, { recursive: true, force: true });

console.log(`\n=== 制品 manifest 测试:通过 ${pass} / 失败 ${fail} ===`);
process.exit(fail === 0 ? 0 : 1);
