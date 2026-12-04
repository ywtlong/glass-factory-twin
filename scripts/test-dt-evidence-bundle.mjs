// DT-009 验收测试:证据字段装配、摘要稳定性、结果判定、清单校验、Markdown 渲染与 CLI 落盘。
// node scripts/test-dt-evidence-bundle.mjs
// 反证方式:逐个删除必填字段、篡改 result、伪造非 sha256 摘要,校验器必须拒绝;失败证据必须照样落盘。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  BLOCKING_STATUSES,
  CODES,
  REQUIRED_FIELDS,
  buildEvidenceManifest,
  deriveResult,
  digestJson,
  renderEvidenceSummary,
  stableStringify,
  validateEvidenceManifest,
} from './_lib/dt-evidence-bundle.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(projectRoot, 'scripts/dt-evidence-bundle.mjs');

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
function tmpDir(prefix = 'dt-evidence-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpRoots.push(dir);
  return dir;
}
function writeFile(abs, content) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

// 固定时钟,保证 generatedAt 可断言。
const fixedNow = () => '2026-12-04T10:00:00.000Z';

// 标准输入:一个已通过全部闸门的发布。
function baseInput(overrides = {}) {
  return {
    releaseId: 'REL-T1',
    source: { commit: '64184ec', branch: 'feat/dt-release', dirty: false },
    artifact: { path: 'dist-manifest.json', digest: 'a'.repeat(64), fileCount: 7, totalBytes: 2048 },
    flags: { 'des.enabled': true, 'assets.lod': 'LOD1' },
    params: { version: 'v3', digest: 'b'.repeat(64), files: [{ path: 'src/config/simulation-config.js', sha256: 'c'.repeat(64) }] },
    baselineDigest: 'd'.repeat(64),
    toolchain: { node: 'v22.0.0', platform: 'win32' },
    gates: [
      { id: 'G0-baseline', status: 'pass', required: true },
      { id: 'G2-static', status: 'pass', required: true },
      { id: 'G4-browser', status: 'skipped', required: false },
    ],
    exceptions: [],
    now: fixedNow,
    ...overrides,
  };
}

console.log('① 证据字段装配(正向判据)');
const built = buildEvidenceManifest(baseInput());
ok(built.ok === true && built.errors.length === 0, '完整输入不产生错误');
ok(REQUIRED_FIELDS.every((f) => f in built.manifest), `9.2 必填字段全部存在(${REQUIRED_FIELDS.join(',')})`);
ok(built.manifest.generatedAt === '2026-12-04T10:00:00.000Z', 'generatedAt 使用注入时钟');
ok(built.manifest.artifactDigest === 'a'.repeat(64), '制品 digest 来自 dist manifest');
ok(built.manifest.commit === '64184ec' && built.manifest.branch === 'feat/dt-release' && built.manifest.dirty === false, 'commit/分支/dirty 正确绑定');
ok(built.manifest.params.version === 'v3' && built.manifest.params.trees === undefined, '参数版本原样保留');
ok(built.manifest.params.files.length === 1 && built.manifest.paramsDigest === built.manifest.params.digest, '参数文件清单与摘要一致');
ok(built.manifest.gates.length === 3 && built.manifest.gates[0].id === 'G0-baseline', 'gate 汇总被规范成 {id,status,required,digest}');
ok(typeof built.manifest.flagsDigest === 'string' && /^[0-9a-f]{64}$/.test(built.manifest.flagsDigest), 'flag 摘要为 sha256');

console.log('② 摘要稳定性');
ok(digestJson({ a: 1, b: 2 }) === digestJson({ b: 2, a: 1 }), '键顺序不同但内容相同 → 摘要相同');
ok(digestJson({ a: 1 }) !== digestJson({ a: 2 }), '内容不同 → 摘要不同');
ok(stableStringify({ b: 1, a: [2, { d: 4, c: 3 }] }) === '{"a":[2,{"c":3,"d":4}],"b":1}', 'stableStringify 递归排序键');
const flagsA = buildEvidenceManifest(baseInput({ flags: { x: 1, y: 2 } }));
const flagsB = buildEvidenceManifest(baseInput({ flags: { y: 2, x: 1 } }));
ok(flagsA.manifest.flagsDigest === flagsB.manifest.flagsDigest, 'flag 键顺序不影响 flagsDigest');
const noFlags = buildEvidenceManifest(baseInput({ flags: {} }));
ok(noFlags.manifest.flagsDigest === digestJson({}), '无 flag 时仍记录空对象摘要(证明"未开 flag")');

console.log('③ 必填字段缺失与非法值(反证)');
const noId = buildEvidenceManifest(baseInput({ releaseId: '' }));
ok(noId.ok === false && noId.errors.some((e) => e.code === CODES.RELEASE_ID_MISSING), '缺 releaseId 被拒绝');
const noCommit = buildEvidenceManifest(baseInput({ source: { commit: '', branch: 'main', dirty: false } }));
ok(noCommit.ok === false && noCommit.errors.some((e) => e.code === CODES.COMMIT_MISSING), '缺 commit 被拒绝');
const noBranch = buildEvidenceManifest(baseInput({ source: { commit: '64184ec', branch: '', dirty: false } }));
ok(noBranch.ok === false && noBranch.errors.some((e) => e.code === CODES.BRANCH_MISSING), '缺 branch 被拒绝');
const badDirty = buildEvidenceManifest(baseInput({ source: { commit: '64184ec', branch: 'main', dirty: 'no' } }));
ok(badDirty.ok === false && badDirty.errors.some((e) => e.code === CODES.DIRTY_INVALID), 'dirty 非布尔被拒绝');

console.log('④ 结果判定');
ok(deriveResult([{ status: 'pass' }, { status: 'pass' }]) === 'pass', '全部 pass → pass');
ok(deriveResult([{ status: 'pass' }, { status: 'fail' }]) === 'fail', '含 fail → fail');
ok(deriveResult([{ status: 'pass' }, { status: 'timeout' }]) === 'fail', '含 timeout → fail');
ok(deriveResult([{ status: 'pass' }, { status: 'skipped' }]) === 'inconclusive', '含 skipped → inconclusive');
ok(deriveResult([]) === 'inconclusive', '无闸门 → inconclusive');
ok(BLOCKING_STATUSES.includes('error'), 'error 计入阻塞状态');
const failBuilt = buildEvidenceManifest(baseInput({ gates: [{ id: 'G6-performance', status: 'fail', required: true }] }));
ok(failBuilt.manifest.result === 'fail', '闸门失败时整体结果自动为 fail');
ok(buildEvidenceManifest(baseInput({ result: 'looks-good' })).manifest.result === 'inconclusive', '非法 result 被忽略并回落到推导值(含 skipped 闸门)');

console.log('⑤ 清单校验器');
ok(validateEvidenceManifest(built.manifest).ok === true, '自产清单通过校验');
const missingField = { ...built.manifest };
delete missingField.flagsDigest;
ok(validateEvidenceManifest(missingField).errors.some((e) => e.code === CODES.FIELD_MISSING), '缺字段被识别为 FIELD_MISSING');
ok(validateEvidenceManifest(null).ok === false, '非对象被拒绝');
ok(
  validateEvidenceManifest({ ...built.manifest, result: 'ok' }).errors.some((e) => e.code === CODES.RESULT_INVALID),
  'result 不在枚举内被拒绝',
);
ok(
  validateEvidenceManifest({ ...built.manifest, artifactDigest: 'not-a-hash' }).errors.some((e) => e.code === CODES.DIGEST_INVALID),
  '伪造的非 sha256 摘要被拒绝',
);
ok(
  validateEvidenceManifest({ ...built.manifest, gates: 'G0' }).errors.some((e) => e.code === CODES.GATES_INVALID),
  'gates 非数组被拒绝',
);

console.log('⑥ Markdown 摘要');
const md = renderEvidenceSummary(built.manifest);
ok(md.includes('# 发布证据 REL-T1'), '摘要标题含 releaseId');
ok(md.includes('64184ec') && md.includes('feat/dt-release'), '摘要含 commit 与分支');
ok(md.includes(built.manifest.artifactDigest), '摘要含制品 digest');
ok(md.includes('| G0-baseline | pass | 是 |'), '摘要含闸门表格行');
ok(md.includes('未通过或跳过：G4-browser=skipped'), '摘要列出跳过的闸门');
ok(renderEvidenceSummary(built.manifest).includes('(无)'), '无例外时显式写 (无)');
const withException = buildEvidenceManifest(
  baseInput({ exceptions: [{ reason: '无头环境', impact: 'G6 未测', compensation: '人工实测', expiresAt: '2026-12-10' }] }),
);
ok(renderEvidenceSummary(withException.manifest).includes('无头环境'), '例外写入摘要表格');

console.log('⑦ CLI 行为');
const cliRoot = tmpDir('dt-evidence-cli-');
// 夹具:dist manifest + flags + 参数文件 + gate 目录。
const distManifest = {
  digest: 'e'.repeat(64),
  fileCount: 5,
  totalBytes: 4096,
  files: [{ path: 'index.html', bytes: 10, sha256: 'f'.repeat(64) }],
};
writeFile(path.join(cliRoot, 'dist-manifest.json'), JSON.stringify(distManifest));
writeFile(path.join(cliRoot, 'flags.json'), JSON.stringify({ 'des.enabled': true }));
writeFile(path.join(cliRoot, 'sim.js'), 'export const a = 1;\n');
const gateDir = path.join(cliRoot, 'gates');
writeFile(path.join(gateDir, 'G0-baseline.json'), JSON.stringify({ gate: 'G0-baseline', status: 'pass', required: true }));
writeFile(path.join(gateDir, 'G3-unit.json'), JSON.stringify({ gate: 'G3-unit', status: 'pass', required: true }));
const outDir = path.join(cliRoot, 'evidence', 'REL-CLI');

const cli = spawnSync(
  process.execPath,
  [
    cliPath,
    '--release-id',
    'REL-CLI',
    '--out',
    outDir,
    '--dist-manifest',
    path.join(cliRoot, 'dist-manifest.json'),
    '--flags',
    path.join(cliRoot, 'flags.json'),
    '--params',
    path.join(cliRoot, 'sim.js'),
    '--params-version',
    'v9',
    '--gates',
    gateDir,
    '--json',
  ],
  { encoding: 'utf8' },
);
ok(cli.status === 0, `CLI 采集成功退出码 0(实际 ${cli.status},stderr=${(cli.stderr || '').trim().slice(0, 120)})`);
const cliManifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
ok(cliManifest.artifactDigest === 'e'.repeat(64), 'CLI 把制品 manifest digest 绑进证据');
ok(cliManifest.params.version === 'v9' && cliManifest.params.files.length === 1, 'CLI 记录参数版本与参数文件');
ok(cliManifest.flagsDigest === digestJson({ 'des.enabled': true }), 'CLI 的 flagsDigest 与内容一致');
ok(cliManifest.gates.map((g) => g.id).join(',') === 'G0-baseline,G3-unit', 'CLI 读入 gate 目录并按文件名排序');
ok(cliManifest.result === 'pass', 'CLI 推导结果为 pass');
ok(fs.existsSync(path.join(outDir, 'summary.md')), 'CLI 写出 summary.md');
ok(/^[0-9a-f]{7,40}$/.test(cliManifest.commit) && typeof cliManifest.dirty === 'boolean', 'CLI 从 git 采集 commit 与脏标记');

// 反证 1:没有制品清单时必须失败(不允许空绑定)。
const missingArtifact = spawnSync(
  process.execPath,
  [cliPath, '--release-id', 'REL-BAD', '--out', path.join(cliRoot, 'e2'), '--dist-manifest', path.join(cliRoot, 'none.json')],
  { encoding: 'utf8' },
);
ok(missingArtifact.status === 1, `缺制品清单退出码 1(实际 ${missingArtifact.status})`);
// 反证 2:gate 失败时仍写证据(失败证据与成功证据同等重要),退出码 0。
const failGateDir = path.join(cliRoot, 'gates-fail');
writeFile(path.join(failGateDir, 'G6-performance.json'), JSON.stringify({ gate: 'G6-performance', status: 'fail', required: true }));
const failOut = path.join(cliRoot, 'evidence', 'REL-FAIL');
const failCli = spawnSync(
  process.execPath,
  [cliPath, '--release-id', 'REL-FAIL', '--out', failOut, '--dist-manifest', path.join(cliRoot, 'dist-manifest.json'), '--gates', failGateDir],
  { encoding: 'utf8' },
);
ok(failCli.status === 0 && fs.existsSync(path.join(failOut, 'manifest.json')), '失败证据照样落盘(退出码 0)');
ok(JSON.parse(fs.readFileSync(path.join(failOut, 'manifest.json'), 'utf8')).result === 'fail', '失败证据的 result 记为 fail');
// 反证 3:缺 releaseId 属于用法错误。
const noIdCli = spawnSync(process.execPath, [cliPath, '--dist-manifest', path.join(cliRoot, 'dist-manifest.json')], { encoding: 'utf8' });
ok(noIdCli.status === 2, `缺 --release-id 退出码 2(实际 ${noIdCli.status})`);

for (const dir of tmpRoots) fs.rmSync(dir, { recursive: true, force: true });

console.log(`\n=== 证据包测试:通过 ${pass} / 失败 ${fail} ===`);
process.exit(fail === 0 ? 0 : 1);
