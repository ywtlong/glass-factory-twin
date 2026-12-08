// DT-307 变异体集：证明 test-param-release 的判据真的有检出能力。
//
// 纪律要点（MEMORY 反复踩过）：
//   · 变异体必须落在**被测分支的取值域内**（不可达分支上的变异体是假存活）；
//   · 每个变异体都要挂到**该源码文件的全部相关守卫**上，只挂一个会漏报假存活；
//   · 还原只能从「改后存档」还原，绝不能从「改前备份」还原（否则会静默退回改前版本）；
//   · 进函数后第一件事就存当前版本，做完立刻按 sha 校验。
//
// 用法：node scripts/_mutants-dt307.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = {
  boot: join(ROOT, 'src/dt-boot.js'),
  panel: join(ROOT, 'src/ui/dt-ops-panel.js'),
};
const ARCHIVE = join(ROOT, '.mutant-archive-dt307');

// ① 先存「改后」版本（本轮改完的代码），后续一律从它还原。
rmSync(ARCHIVE, { recursive: true, force: true });
mkdirSync(ARCHIVE, { recursive: true });
for (const [k, p] of Object.entries(SRC)) cpSync(p, join(ARCHIVE, `${k}.js`));

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const origSha = Object.fromEntries(Object.entries(SRC).map(([k, p]) => [k, sha(readFileSync(p))]));

const GUARDS = [
  'scripts/test-param-release.mjs',
  'scripts/test-dt-ops-panel.mjs',
  'scripts/test-dt405-source-label.mjs',
];

function runGuards() {
  const red = [];
  for (const g of GUARDS) {
    try {
      execFileSync('node', [g], { cwd: ROOT, stdio: 'pipe' });
    } catch {
      red.push(g);
    }
  }
  return red;
}

const MUTANTS = [
  {
    id: 'M1',
    name: '把 DEMO 计数抹成 0（三档计数造假，最直白的一档冒充另一档）',
    file: SRC.boot,
    from: "  const demoCount = PARAM_BASIS_BREAKDOWN.find((b) => b.basis === BASIS_DEMO).count;",
    to: '  const demoCount = 0;',
  },
  {
    id: 'M2',
    name: 'externalSafe 硬写 true（含演示值仍宣称可对外 —— 铁律三被绕开）',
    file: SRC.boot,
    from: '    externalSafe: problems.length === 0 && demoCount === 0,',
    to: '    externalSafe: true,',
  },
  {
    id: 'M3',
    name: 'distinguished 硬写 true（分不分得清都报"分明"）',
    file: SRC.boot,
    from: '    distinguished: problems.length === 0 && knownCount === PARAM_MANIFEST.length && (fittedCount + measuredCount) > 0,',
    // 变异体必须落在取值域内：把"至少一档有依据"这一项去掉，保留**可达**的
    // "全部同一档也报分明"分支（这是真实缺陷形态，不是不可达的常量 true）。
    to: '    distinguished: problems.length === 0,',
  },
  {
    id: 'M4',
    name: '去掉"依据为空即不合格"分支（参数可不给依据就登记成功）',
    file: SRC.boot,
    from: "      else if (typeof p.evidence !== 'string' || p.evidence.trim() === '') problems.push(`${p.key} 缺少依据`);",
    to: '',
  },
  {
    id: 'M5',
    name: '去掉"清单为空即不合格"分支（空集合默认通过）',
    file: SRC.boot,
    from: "  if (!Array.isArray(PARAM_MANIFEST) || PARAM_MANIFEST.length === 0) {\n    problems.push('参数清单为空');\n  } else {",
    to: '  if (false) {\n  } else {',
  },
  {
    id: 'M6',
    name: '面板不接参数版本（updateParamRelease 变成空函数 —— 有模块无消费）',
    file: SRC.panel,
    from: "  function updateParamRelease(release) {\n    if (!release || typeof release !== 'object'",
    to: "  function updateParamRelease(release) {\n    if (true) return;\n    if (!release || typeof release !== 'object'",
  },
  {
    id: 'M7',
    name: '面板只渲染版本号、不渲染三档计数（把"分明"退化成一句话）',
    file: SRC.panel,
    from: '    paramDetail.textContent = `三档口径:演示 ${demo} · 拟合 ${fitted} · 实测 ${measured} / 共 ${total}`\n      + ` · 对外:${release.externalSafe === true ? \'可展示\' : \'不可展示\'}`;',
    to: '    paramDetail.textContent = `三档口径:已登记`;',
  },
  {
    id: 'M8',
    name: 'dt-boot 每轮不再把参数版本交给面板（只在 boot 算一次就能骗过肉眼）',
    file: SRC.boot,
    from: '      if (panel.updateParamRelease) panel.updateParamRelease(paramRelease);\n',
    to: '',
  },
  {
    id: 'M9',
    name: '三档常量改成字面量（绕开 SOURCE_MODE_IDS 单一事实源，索引漂移无人知）',
    file: SRC.boot,
    from: 'const BASIS_MEASURED = SOURCE_MODE_IDS[2];',
    to: "const BASIS_MEASURED = 'MEASURED';",
  },
  {
    id: 'M10',
    name: '登记不合格时仍写"登记不合格"以外的正常文案（失败不吭声）',
    file: SRC.panel,
    from: "    paramBox.dataset.state = ok ? (release.distinguished === true ? 'OK' : 'PARTIAL') : 'BROKEN';",
    to: "    paramBox.dataset.state = 'OK';",
  },
];

let killed = 0;
let survived = [];
try {
  for (const m of MUTANTS) {
    const src = readFileSync(m.file, 'utf8');
    if (!src.includes(m.from)) {
      console.error(`  ! ${m.id} 变异点未命中（分支可能已改动，变异体不可信）`);
      survived.push(`${m.id}(未命中)`);
      continue;
    }
    writeFileSync(m.file, src.replace(m.from, m.to));
    const red = runGuards();
    if (red.length > 0) {
      killed += 1;
      console.log(`  ✓ ${m.id} 杀到 · ${m.name} · 红: ${red.map((x) => x.split('/').pop()).join(',')}`);
    } else {
      survived.push(m.id);
      console.error(`  ✗ ${m.id} 存活 · ${m.name}`);
    }
    writeFileSync(m.file, src);
  }
} finally {
  // 还原只认「改后存档」，不认任何备份。
  for (const [k, p] of Object.entries(SRC)) cpSync(join(ARCHIVE, `${k}.js`), p);
}

// 还原后逐份核 sha，并复跑守卫确认回到全绿。
const restoreOk = Object.entries(SRC).every(([k, p]) => sha(readFileSync(p)) === origSha[k]);
const afterRed = runGuards();
console.log(`\n变异体：${killed}/${MUTANTS.length} 被杀`);
console.log(`还原逐字节一致：${restoreOk ? '是' : '否'}`);
console.log(`还原后守卫：${afterRed.length === 0 ? '全绿' : '仍红 ' + afterRed.join(',')}`);
if (survived.length > 0) console.log(`存活：${survived.join(', ')}`);
process.exit(killed === MUTANTS.length && restoreOk && afterRed.length === 0 ? 0 : 1);
