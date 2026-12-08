// DT-111 变异体集:对"中空/夹胶工艺分支"做反向自证。
// 纪律:每个变异体必须落在被测分支的取值域内;杀掉它的断言必须能指名缺陷。
// 输出:每个变异体 → 红了几条 + 归属,最后打印存活名单(存活 = 判据薄弱,要修判据不是改实现)。
//
// 用法:node scripts/_mutants-dt111.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SRC = `${ROOT}/src/factory-twin/des-runner.js`;
const BAK = `${ROOT}/.probe-tmp/_mut-dt111-des-runner.js`;

const MUTANTS = [
  {
    id: 'M1',
    name: '支线交接按"下一站"判定(回流缺陷本体)',
    file: 'des-runner.js',
    from: `        const finishedBranch = steelModel.branchAt(piece.opIndex - 1);`,
    to: `        const finishedBranch = steelModel.branchAt(piece.opIndex);`,
  },
  {
    id: 'M2',
    name: '支线末站不回合并段(停在别的支线起点)',
    file: 'des-runner.js',
    from: `            piece.opIndex = steelModel.mergeStartIndex;
            piece.branchKey = null;`,
    to: `            piece.branchKey = null;`,
  },
  {
    id: 'M3',
    name: '改判后不校验所在支线(错配片静默跑完原支线)',
    file: 'des-runner.js',
    // 打在**可达**路径上:改判后"当前机台与订单支线不符"的判定(端到端用例覆盖)
    from: `    if (currentBranch !== null && expected !== currentBranch) {`,
    to: `    if (false) {`,
  },
  {
    id: 'M4',
    name: '未声明分支的类型不落 BRANCH_SKIPPED(静默吞掉)',
    file: 'des-runner.js',
    from: `        logEvent('BRANCH_SKIPPED', {`,
    to: `        if (false) logEvent('BRANCH_SKIPPED', {`,
  },
  {
    id: 'M5',
    name: '管线不注册支线设备(资源缺失)',
    file: 'steel-line-model.js',
    from: `    ...branchEquipmentSpecs,`,
    to: `    // ...branchEquipmentSpecs, 变异体:故意漏注册`,
  },
  {
    id: 'M6',
    name: '支线缓冲出口不接合并段(自拼字符串)',
    file: 'steel-line-model.js',
    from: `  if (own + 1 < stations.length) return stations[own + 1].bufferId;`,
    to: `  if (own + 1 < stations.length) return \`\${station.bufferId.replace(/-IN$/, '')}-OUT\`;`,
  },
  {
    id: 'M7',
    name: 'kitLeadId 不进快照(齐套原因不可解释)',
    file: 'des-runner.js',
    from: `      kitLeadId: piece.kitLeadId,`,
    to: `      // kitLeadId 变异体:快照漏字段`,
  },
  {
    id: 'M8',
    name: 'branchOfOrderType 未知类型返回自身(fail-open)',
    file: 'steel-line-model.js',
    from: `    branchOfOrderType: (orderType) => (Object.prototype.hasOwnProperty.call(BRANCH_DEFINITIONS, orderType) ? orderType : null),`,
    to: `    branchOfOrderType: (orderType) => orderType,`,
  },
];

function sha(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function runTests() {
  try {
    const out = execFileSync('node', ['scripts/test-steel-line-des.mjs'], { cwd: ROOT, encoding: 'utf8' });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status === undefined ? 1 : err.status, out: String(err.stdout || '') + String(err.stderr || '') };
  }
}

const baseline = runTests();
const baselineNg = (baseline.out.match(/^\s+NG /gm) || []).length;
console.log(`基线:退出码 ${baseline.code},NG ${baselineNg} 条`);
if (baseline.code !== 0) {
  console.log('基线本身不绿,变异体实验无意义 —— 先修实现。');
  process.exit(1);
}

if (!existsSync(`${ROOT}/.probe-tmp`)) mkdirSync(`${ROOT}/.probe-tmp`, { recursive: true });
const files = { 'des-runner.js': SRC, 'steel-line-model.js': `${ROOT}/src/factory-twin/steel-line-model.js` };
const origSha = {};
const bakPaths = {};
for (const [name, path] of Object.entries(files)) {
  bakPaths[name] = `${BAK}.${name}`;
  copyFileSync(path, bakPaths[name]);
  origSha[name] = sha(path);
}

const results = [];
try {
  for (const m of MUTANTS) {
    const target = files[m.file];
    const original = readFileSync(target, 'utf8');
    if (original.indexOf(m.from) < 0) {
      results.push({ id: m.id, name: m.name, status: 'PATCH_MISS', ng: 0 });
      continue;
    }
    const mutated = original.replace(m.from, m.to);
    writeFileSync(target, mutated);
    const run = runTests();
    const ngLines = (run.out.match(/^\s+NG .*/gm) || []).map((s) => s.trim());
    results.push({
      id: m.id,
      name: m.name,
      status: run.code === 0 ? 'SURVIVED' : 'KILLED',
      ng: ngLines.length,
      detail: ngLines.slice(0, 3),
    });
    writeFileSync(target, original);
  }
} finally {
  // 逐字节还原并核对 sha(纪律:还原后必须核 sha,不靠"应该没改")
  for (const [name, path] of Object.entries(files)) {
    copyFileSync(bakPaths[name], path);
    const now = sha(path);
    if (now !== origSha[name]) {
      console.log(`还原失败:${name} sha ${now} != ${origSha[name]}`);
      process.exit(1);
    }
  }
}

console.log('\n=== DT-111 变异体结果 ===');
for (const r of results) {
  const mark = r.status === 'KILLED' ? '杀' : r.status === 'SURVIVED' ? '存活' : '补丁未命中';
  console.log(`  ${r.id} [${mark}] ${r.name}  NG=${r.ng}`);
  if (r.detail) for (const d of r.detail) console.log(`        ${d}`);
}
const killed = results.filter((r) => r.status === 'KILLED').length;
const survived = results.filter((r) => r.status !== 'KILLED').length;
console.log(`\n合计:${results.length} 个变异体,杀死 ${killed},存活/未命中 ${survived}`);
const final = runTests();
console.log(`还原后复跑:退出码 ${final.code},NG ${(final.out.match(/^\s+NG /gm) || []).length}`);
if (survived > 0) process.exit(1);
