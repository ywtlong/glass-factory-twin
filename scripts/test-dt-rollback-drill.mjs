// DT-010 验收测试:回退演练的制品校验、切换模拟、回切、失败拒绝与参数防护。
// node scripts/test-dt-rollback-drill.mjs
// 反证方式:上一版缺文件、缺 manifest、内容被篡改三种故障必须让演练失败且不产生切换步骤。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildArtifactManifest } from './_lib/dt-artifact-manifest.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const drillPath = path.join(projectRoot, 'scripts/dt-rollback-drill.mjs');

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
function tmpDir(prefix = 'dt-rollback-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpRoots.push(dir);
  return dir;
}
function writeFile(abs, content) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

// 构造一个合法 release 目录:index.html + assets + manifest.json。
function makeRelease(root, id) {
  const dir = path.join(root, id);
  writeFile(path.join(dir, 'index.html'), `<!DOCTYPE html><script src="./assets/index-${id}.js"></script>`);
  writeFile(path.join(dir, `assets/index-${id}.js`), `console.log("${id}");`);
  writeFile(path.join(dir, 'assets/style.css'), `body{color:#${id.length}23}`);
  const manifest = buildArtifactManifest({ distDir: dir, releaseId: id, exclude: ['manifest.json'] });
  writeFile(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return { dir, manifest };
}
function run(args) {
  return spawnSync(process.execPath, [drillPath, ...args], { encoding: 'utf8' });
}

console.log('① 正常演练(正向判据)');
const root = tmpDir();
const rel1 = makeRelease(root, 'REL-1');
const rel2 = makeRelease(root, 'REL-2');
const workOk = path.join(tmpDir(), 'work');
const outOk = path.join(tmpDir(), 'drill-ok.json');
const good = run(['--releases', root, '--current', 'REL-2', '--previous', 'REL-1', '--work', workOk, '--out', outOk]);
ok(good.status === 0, `两个完整制品演练退出码 0(实际 ${good.status},stderr=${(good.stderr || '').trim().slice(0, 120)})`);
ok(fs.existsSync(outOk), '证据文件按 --out 落盘');
const ev = JSON.parse(fs.readFileSync(outOk, 'utf8'));
ok(ev.ok === true && ev.kind === 'rollback-drill', '证据标记 ok 与 kind');
ok(ev.switches.length === 3, `切换步骤 3 步(实际 ${ev.switches.length})`);
ok(ev.switches.every((s) => s.ok === true && s.targetIndexExists === true), '每一步切换后目标 index.html 均存在');
ok(ev.switches[1].releaseId === 'REL-1' && ev.switches[1].label === 'switch-to-previous', '第二步确实切到上一版');
ok(ev.switches[2].releaseId === 'REL-2', '第三步回切到当前版');
ok(ev.releases.previous.digest === rel1.manifest.digest && ev.releases.current.digest === rel2.manifest.digest, '证据绑定两版 manifest digest');
ok(ev.releases.previous.fileCount === 3 && ev.releases.current.fileCount === 3, '两版文件数都记录为 3');
ok(ev.verification.previousRecheckOk === true, '回切后重新校验上一版仍完整');
ok(
  JSON.parse(fs.readFileSync(path.join(workOk, 'active.json'), 'utf8')).releaseId === 'REL-2',
  '演练结束时 active.json 指向当前版(已回切)',
);
ok(Array.isArray(ev.notes) && ev.notes.some((n) => n.includes('未操作真实线上目录')), '证据声明未操作真实线上');
ok(ev.workDir === workOk, '工作目录使用 --work 指定目录');

console.log('② 上一版缺失(反证)');
const missRoot = tmpDir();
makeRelease(missRoot, 'REL-2');
const missDrill = run(['--releases', missRoot, '--current', 'REL-2', '--previous', 'REL-NONE', '--work', path.join(tmpDir(), 'w'), '--out', path.join(tmpDir(), 'o.json')]);
ok(missDrill.status === 1, `上一版目录不存在时退出码 1(实际 ${missDrill.status})`);
ok(/上一版制品不完整/.test(missDrill.stderr || ''), '失败原因指明上一版制品不完整');

console.log('③ 上一版缺 manifest / 缺文件 / 内容被改(反证)');
const noManifestRoot = tmpDir();
makeRelease(noManifestRoot, 'REL-2');
const brokenPrev = makeRelease(noManifestRoot, 'REL-1');
fs.rmSync(path.join(brokenPrev.dir, 'manifest.json'));
const noManifestOut = path.join(tmpDir(), 'o.json');
const noManifest = run([
  '--releases',
  noManifestRoot,
  '--current',
  'REL-2',
  '--previous',
  'REL-1',
  '--work',
  path.join(tmpDir(), 'w'),
  '--out',
  noManifestOut,
]);
ok(noManifest.status === 1, `上一版缺 manifest 退出码 1(实际 ${noManifest.status})`);
const noManifestEv = JSON.parse(fs.readFileSync(noManifestOut, 'utf8'));
ok(noManifestEv.verification.previousMissing.some((m) => m.path === 'manifest.json'), '证据记录缺 manifest.json');
ok(noManifestEv.switches.length === 0, '制品不完整时不执行任何切换(不产生假通过)');

const goneRoot = tmpDir();
makeRelease(goneRoot, 'REL-2');
const gonePrev = makeRelease(goneRoot, 'REL-1');
fs.rmSync(path.join(gonePrev.dir, 'assets/style.css'));
const goneOut = path.join(tmpDir(), 'o.json');
const gone = run(['--releases', goneRoot, '--current', 'REL-2', '--previous', 'REL-1', '--work', path.join(tmpDir(), 'w'), '--out', goneOut]);
ok(gone.status === 1, `上一版缺文件退出码 1(实际 ${gone.status})`);
ok(
  JSON.parse(fs.readFileSync(goneOut, 'utf8')).verification.previousMissing.some((m) => m.path === 'assets/style.css'),
  '证据记录缺失的 assets/style.css',
);

const tamperedRoot = tmpDir();
makeRelease(tamperedRoot, 'REL-2');
const tamperedPrev = makeRelease(tamperedRoot, 'REL-1');
// 同长度改写:只可能被 sha256 抓到,不会被字节数抓到。
const original = fs.readFileSync(path.join(tamperedPrev.dir, 'assets/index-REL-1.js'), 'utf8');
fs.writeFileSync(path.join(tamperedPrev.dir, 'assets/index-REL-1.js'), original.replace('REL-1', 'REL-9'));
const tamperedOut = path.join(tmpDir(), 'o.json');
const tampered = run([
  '--releases',
  tamperedRoot,
  '--current',
  'REL-2',
  '--previous',
  'REL-1',
  '--work',
  path.join(tmpDir(), 'w'),
  '--out',
  tamperedOut,
]);
ok(tampered.status === 1, `上一版内容被篡改退出码 1(实际 ${tampered.status})`);
ok(
  JSON.parse(fs.readFileSync(tamperedOut, 'utf8')).verification.previousMismatched.some((m) => m.path === 'assets/index-REL-1.js'),
  '证据记录哈希不匹配的脚本文件',
);
ok(/哈希不符/.test(tampered.stderr || ''), 'stderr 明确提示哈希不符');

console.log('④ 当前版缺失与参数防护(反证)');
const curRoot = tmpDir();
makeRelease(curRoot, 'REL-1');
const curPrev = path.join(curRoot, 'REL-2');
const curNoIndex = tmpDir();
makeRelease(curRoot, 'REL-3');
fs.rmSync(path.join(curRoot, 'REL-3', 'index.html'));
const curMissing = run([
  '--current-dir',
  path.join(curRoot, 'REL-3'),
  '--previous-dir',
  path.join(curRoot, 'REL-1'),
  '--work',
  path.join(tmpDir(), 'w'),
  '--out',
  path.join(tmpDir(), 'o.json'),
]);
ok(curMissing.status === 1, `当前版缺 index.html 退出码 1(实际 ${curMissing.status})`);
ok(/当前版制品不完整/.test(curMissing.stderr || ''), '失败原因指明当前版不完整');
ok(!fs.existsSync(curPrev), '未创建无关目录(夹具自检)');

const urlArg = run(['--current', 'https://example.com/rel', '--previous', 'REL-1']);
ok(urlArg.status === 2, `远端地址被拒绝退出码 2(实际 ${urlArg.status})`);
ok(/不能是远端地址/.test(urlArg.stderr || ''), 'stderr 提示不允许远端地址');

const noPrevArg = run(['--current', 'REL-2']);
ok(noPrevArg.status === 2, `缺 --previous 退出码 2(实际 ${noPrevArg.status})`);

console.log('⑤ --current-dir/--previous-dir 与 --json 输出');
const dirRoot = tmpDir();
const d1 = makeRelease(dirRoot, 'REL-1');
const d2 = makeRelease(dirRoot, 'REL-2');
const jsonRun = run(['--current-dir', d2.dir, '--previous-dir', d1.dir, '--work', path.join(tmpDir(), 'w'), '--json']);
ok(jsonRun.status === 0, `目录直传演练退出码 0(实际 ${jsonRun.status})`);
const jsonOut = JSON.parse(jsonRun.stdout || '{}');
ok(jsonOut.ok === true && jsonOut.evidence.releases.current.releaseId === 'REL-2', '--json 输出可解析且 releaseId 正确');
ok(jsonOut.evidence.releases.previous.releaseId === 'REL-1', '--json 里上一版 releaseId 正确');
ok(typeof jsonOut.out === 'string' && fs.existsSync(jsonOut.out), '--json 模式下证据文件同样落盘');

for (const dir of tmpRoots) fs.rmSync(dir, { recursive: true, force: true });

console.log(`\n=== 回退演练测试:通过 ${pass} / 失败 ${fail} ===`);
process.exit(fail === 0 ? 0 : 1);
