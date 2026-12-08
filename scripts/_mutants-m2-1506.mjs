// M2 2026-12-07 轮的变异体集：把本轮 4 个修复逐个打回缺陷形态，
// 断言对应守卫**必红**，然后从"改后存档"还原（绝不从改前备份还原 —— 那会把工作区静默退回改前）。
//
// 用法：node scripts/_mutants-m2-1506.mjs
// 退出码：0 = 全部被杀（期望）；1 = 有存活变异体
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const ARCHIVE = `${ROOT}/.probe-tmp/m2-1506-archive`;
const require = createRequire(import.meta.url);

// 改后存档：进函数第一件事就是把"当前（已改好）"的版本存起来。
rmSync(ARCHIVE, { recursive: true, force: true });
mkdirSync(ARCHIVE, { recursive: true });

const TARGETS = [
  { file: 'src/twin/what-if-scenarios.js', guards: ['scripts/test-what-if-scenarios.mjs'] },
  { file: 'src/twin/data-source-label.js', guards: ['scripts/test-data-source-label.mjs', 'scripts/test-dt405-source-label.mjs'] },
  // 面板文件有两类变异体：台账文案（what-if 守卫）与来源文案（dt405 守卫）⇒ 两个都要挂。
  { file: 'src/ui/dt-ops-panel.js', guards: ['scripts/test-what-if-scenarios.mjs', 'scripts/test-dt405-source-label.mjs'] },
  { file: 'src/dt-boot.js', guards: ['scripts/test-what-if-scenarios.mjs', 'scripts/test-dt405-source-label.mjs', 'scripts/test-dt405-source-fallback.mjs'] },
];
for (const t of TARGETS) copyFileSync(`${ROOT}/${t.file}`, `${ARCHIVE}/${t.file.replace(/\//g, '__')}`);

function restore(file) {
  copyFileSync(`${ARCHIVE}/${file.replace(/\//g, '__')}`, `${ROOT}/${file}`);
}

function runGuard(g) {
  try {
    execFileSync(process.execPath, [g], { cwd: ROOT, stdio: 'pipe', timeout: 120000 });
    return { ok: true, out: '' };
  } catch (e) {
    const out = `${e.stdout || ''}${e.stderr || ''}`.toString();
    const red = out.split('\n').filter((l) => l.includes('✗')).slice(0, 2).join(' | ');
    return { ok: false, out: red || out.slice(0, 300) };
  }
}

const MUTANTS = [
  {
    id: 'M1',
    note: 'R1 打回旧口径：demandBound 用需求占产能比例判受限（漏 98%~100% 这一段）',
    file: 'src/twin/what-if-scenarios.js',
    from: 'const bound = throughput < line * (1 - eps);',
    to: 'const bound = demand <= line * (1 - 0.02);',
  },
  {
    id: 'M2',
    note: 'R1 打回"永远不判受限"（摘要彻底不说需求受限）',
    file: 'src/twin/what-if-scenarios.js',
    from: 'const bound = throughput < line * (1 - eps);',
    to: 'const bound = false;',
  },
  {
    id: 'M3',
    note: 'R1 摘要不点名根因：把「需求受限」段落退回旧文案',
    file: 'src/twin/what-if-scenarios.js',
    from: 'if (audit.bound && audit.bound.available && audit.bound.bound) {',
    to: 'if (false) {',
  },
  // M4 已删除（2026-12-07 自证结论）：原本要打「回退时也 push（由 X 降级）」，
  // 但 `mode === null` 时源码第 236 行就把 mode 就地改写成 'DEMO'，而回退后 effectiveId 也是 DEMO
  // ⇒ `effectiveId !== mode` 在回退路径上**恒为 false**，那句降级在任何输入下都不会与回退并排。
  // 依纪律「不可达分支连代码带变异体一起删，不留死代码撑判据」，M4 删除。
  // 真机实测到的「来源不可识别（由 DEMO 降级）」来自**面板层**（dt-ops-panel 的
  // `（由 ${declaredLabel || mode} 降级）`），不是 data-source-label 层 —— 那条判据见下 M11。
  {
    id: 'M11',
    note: 'R5 真实形态在面板层：回退态仍拼「（由 DEMO 降级）」（= 修复前的原始代码形态）',
    file: 'src/ui/dt-ops-panel.js',
    from: "    const isFallbackLevel = label.unknown === true || label.degradedKind === 'FALLBACK';\n    const demoteNote = !isFallbackLevel && label.degraded === true",
    to: "    const isFallbackLevel = false;\n    const demoteNote = !isFallbackLevel && label.degraded === true",
  },
  {
    id: 'M5',
    note: 'R3 台账过期检测失效：不比对指纹，永远返回旧台账',
    file: 'src/dt-boot.js',
    from: 'if (fingerprintOf(WHATIF_BASELINE) !== BASELINE_FINGERPRINT) {',
    to: 'if (false) {',
  },
  {
    id: 'M6',
    note: 'R3 指纹漏字段：不覆盖 quantity（最常见的改写点）',
    file: 'src/dt-boot.js',
    from: 'orders: orders.map((o) => [o && o.orderId, o && o.quantity]),',
    to: 'orders: orders.map((o) => [o && o.orderId]),',
  },
  {
    id: 'M7',
    note: 'R3 面板文案退回笼统「待求值」',
    file: 'src/ui/dt-ops-panel.js',
    from: "        ? '情景台账:基线已变更，旧台账作废'",
    to: "        ? '情景台账:待求值'",
  },
  {
    id: 'M8',
    note: 'R6 兜底 unknown 写成 false（运行期会把"求值失败"说成"演示数据可用"）',
    file: 'src/dt-boot.js',
    from: 'unknown: true,',
    to: 'unknown: false,',
  },
  {
    id: 'M9',
    note: 'R6 兜底 level 回落 DEMO（最危险的一种）',
    file: 'src/dt-boot.js',
    from: "      level: 'UNKNOWN',",
    to: "      level: 'DEMO',",
  },
  {
    id: 'M10',
    note: 'R6 兜底放行对外展示',
    file: 'src/dt-boot.js',
    from: "external: { allowed: false, reason: '来源标签求值失败，不得对外展示' },",
    to: "external: { allowed: true, reason: '来源标签求值失败，不得对外展示' },",
  },
];

let killed = 0;
const survivors = [];
for (const m of MUTANTS) {
  const path = `${ROOT}/${m.file}`;
  const orig = readFileSync(path, 'utf8');
  if (!orig.includes(m.from)) {
    console.log(`?? ${m.id} 变异体打不到（源码里找不到目标行）—— 记为"不可达"，需修变异体`);
    survivors.push(`${m.id}(打不到)`);
    continue;
  }
  writeFileSync(path, orig.replace(m.from, m.to));
  const guards = TARGETS.find((t) => t.file === m.file).guards;
  let red = null;
  for (const g of guards) {
    const r = runGuard(g);
    if (!r.ok) { red = { g, out: r.out }; break; }
  }
  restore(m.file);
  const after = readFileSync(path, 'utf8');
  if (after !== orig) { console.log(`!! ${m.id} 还原失败，中止`); process.exit(2); }
  if (red) {
    killed += 1;
    console.log(`✓ ${m.id} 被杀（${red.g}）  ${m.note}`);
    console.log(`    ${red.out.slice(0, 160)}`);
  } else {
    survivors.push(m.id);
    console.log(`✗ ${m.id} **存活**  ${m.note}`);
  }
}

// 收尾：逐文件核 sha 与存档一致（防止还原走样）
let shaOk = 0;
for (const t of TARGETS) {
  const a = readFileSync(`${ARCHIVE}/${t.file.replace(/\//g, '__')}`);
  const b = readFileSync(`${ROOT}/${t.file}`);
  if (a.equals(b)) shaOk += 1;
}
console.log(`\n=== 变异体：${killed}/${MUTANTS.length} 被杀 · 还原逐字节一致 ${shaOk}/${TARGETS.length} ===`);
if (survivors.length > 0) { console.log('存活:', survivors.join(', ')); process.exit(1); }
if (shaOk !== TARGETS.length) process.exit(3);
process.exit(0);
