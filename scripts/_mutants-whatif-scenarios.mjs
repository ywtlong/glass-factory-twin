// DT-404 情景台账变异体：证明 test-what-if-scenarios.mjs 不是恒绿。
// 每个变异体把产品口径改坏一处 → 跑同一份守卫 → 必须**判红**且归因互异。
// 还原后逐字节核对 sha，再复跑复绿。
// 运行：node scripts/_mutants-whatif-scenarios.mjs
import { readFileSync, writeFileSync, copyFileSync, readdirSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

const SRC = resolve(root, 'src/twin/what-if-scenarios.js');
const BOOT = resolve(root, 'src/dt-boot.js');

// 变异体落在**被测分支的取值域内**：每一条都改产品代码里真实参与判定的那一行。
const MUTANTS = [
  {
    id: 'M1',
    name: 'classifyDelta 丢掉容差兜底（回到本轮真实缺陷）',
    file: SRC,
    // 首版变异体打在「签名默认值」上 ⇒ 存活，因为真正兜底的是体内的 eps 回落，
    // 签名默认值本身就是**不可达分支**（已删掉该默认值，只留体内一处）。
    // 变异体必须落在被测分支的取值域内，否则存活不代表判据强。
    from: "const eps = typeof tol === 'number' && Number.isFinite(tol) && tol >= 0 ? tol : THROUGHPUT_TOL;",
    to: "const eps = tol;",
    expect: '所有差量被判 flat',
  },
  {
    id: 'M2',
    name: '可分辨判定只看吞吐（忽略等待变化）',
    file: SRC,
    from: 'const distinguishable = thr.moved || wait.moved;',
    to: 'const distinguishable = thr.moved;',
    expect: '换型 -20%（只有等待动）被判同值',
  },
  {
    id: 'M3',
    name: '需求受限判据永远返回 false（根因探针失效）',
    file: SRC,
    // 2026-12-08 收敛整理：原靶点是旧实现的 utilization 三元式，产品已重构为
    // `throughput < line * (1 - eps)`（what-if-scenarios.js:129）⇒ 靶点未命中、
    // 变异体静默失效却仍计入总数。按纪律 M 更新到当前实现。
    from: 'const bound = throughput < line * (1 - eps);',
    to: 'const bound = false;',
    expect: '需求 20 基线不再被识别为需求受限',
  },
  {
    id: 'M4',
    name: '审计把不可区分的情景也当可区分（粉饰）',
    file: SRC,
    from: 'ok: res.ok,\n        distinguishable: res.distinguishable,',
    to: 'ok: res.ok,\n        distinguishable: true,',
    expect: '缓冲情景不再被标为同值',
  },
  {
    id: 'M5',
    name: '空情景集合默认通过（纪律 D 反例）',
    file: SRC,
    from: "return { ok: false, reason: 'NO_SCENARIOS', rows: [], indistinguishable: [] };",
    to: "return { ok: true, reason: 'NO_SCENARIOS', rows: [], indistinguishable: [] };",
    expect: '空集合不再判红',
  },
  {
    id: 'M6',
    name: '中文摘要隐藏同值情景（不点名）',
    file: SRC,
    // 2026-12-08 收敛整理：原变异体改的是**最后一个 return 分支**，但守卫第 218 行
    // 跑的是「缓冲类上游不堵」分支（DT-408 新增）⇒ 变异体没打到被测路径 = **假存活**。
    // 按纪律 M「变异体必须落在被测分支取值域内」，改打守卫实际走的那条分支。
    from: "    return `情景台账：${good}/${total} 可区分，${bad} 与基线同值（${diag.label || diag.stationId} 上游不堵，加缓冲不影响等待）`;",
    to: "    return `情景台账：${good}/${total} 可区分`;",
    expect: '摘要不再点名 buffer-plus',
  },
  {
    id: 'M7',
    name: '产品侧把面板台账调用删掉（有模块无消费）',
    file: BOOT,
    from: 'if (panel.updateScenarioAudit) panel.updateScenarioAudit(scenarioAudit);',
    to: '',
    expect: '接线断言判红',
  },
  {
    id: 'M8',
    name: '产品基线被改回需求受限的点（需求 20）',
    file: BOOT,
    from: '  orders: [{ orderId: \'DEMO\', quantity: 200 }],',
    to: '  orders: [{ orderId: \'DEMO\', quantity: 20 }],',
    expect: '产品基线回到需求受限 ⇒ 产能情景全部同值',
  },
  {
    id: 'M9',
    name: '面板按钮标签与情景目录分叉（两套定义）',
    file: resolve(root, 'src/ui/dt-ops-panel.js'),
    // 真实攻击面：面板的按钮列表是**另一份**字面量。把某个标签改掉，若守卫不比对
    // 按钮与目录，就会出现"按钮写着 A、台账写的是 B"，客户按 A 得到 B 的结论。
    from: "{ id: 'changeover-fast', label: '换型 -20%' },",
    to: "{ id: 'changeover-fast', label: '换型 -30%' },",
    expect: '面板按钮标签与 dt-boot 情景目录不一致',
  },
  {
    id: 'M10',
    name: '删掉分支原因码的中文标签（回到真机截图缺陷）',
    file: BOOT,
    from: "  BRANCH_UNKNOWN_TYPE: '订单类型未声明分支',\n",
    to: '',
    expect: '面板「等待原因」重新显示英文码 BRANCH_UNKNOWN_TYPE',
  },
];

function runGuard() {
  try {
    const out = execFileSync(process.execPath, [resolve(here, 'test-what-if-scenarios.mjs')], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status === undefined ? -1 : e.status, out: String(e.stdout || '') + String(e.stderr || '') };
  }
}

function failures(out) {
  return out.split('\n').filter((l) => l.includes('✗')).map((l) => l.trim());
}

const baseSha = { [SRC]: sha(SRC), [BOOT]: sha(BOOT) };
const files = [SRC, BOOT];
const bakDir = join(root, 'scripts/_attic/_mutants-tmp');
let pass = 0;
let fail = 0;

// 先取对照组：未变异必须 0 失败
const control = runGuard();
const controlFailed = failures(control.out);
if (control.code === 0 && controlFailed.length === 0) {
  pass += 1;
  console.log('✓ 对照组（未变异）0 失败');
} else {
  fail += 1;
  console.error(`✗ 对照组（未变异）就有 ${controlFailed.length} 条失败，后续变异体判红不可归因`);
}

for (const m of MUTANTS) {
  const target = m.file;
  const original = readFileSync(target, 'utf8');
  if (!original.includes(m.from)) {
    fail += 1;
    console.error(`✗ ${m.id} ${m.name} · 变异点未命中（from 字符串不存在），变异体无效`);
    continue;
  }
  const mutated = original.replace(m.from, m.to);
  if (mutated === original) {
    fail += 1;
    console.error(`✗ ${m.id} ${m.name} · 替换后无变化，变异体无效`);
    continue;
  }
  try {
    writeFileSync(target, mutated, 'utf8');
    const res = runGuard();
    const fs = failures(res.out);
    if (m.allowSurvive) {
      if (res.code === 0 && fs.length === 0) {
        pass += 1;
        console.log(`✓ ${m.id} ${m.name} · 如预期存活（守卫不靠无关字符判红）`);
      } else {
        fail += 1;
        console.error(`✗ ${m.id} ${m.name} · 预期存活却被判红 ${fs.length} 条：${fs[0] || ''}`);
      }
    } else if (res.code !== 0 && fs.length > 0) {
      pass += 1;
      console.log(`✓ ${m.id} ${m.name} · 被杀（${fs.length} 条红）→ ${m.expect}`);
      console.log(`    首条：${fs[0].slice(0, 120)}`);
    } else {
      fail += 1;
      console.error(`✗ ${m.id} ${m.name} · **存活**（期望：${m.expect}）`);
    }
  } finally {
    writeFileSync(target, original, 'utf8');
  }
}

// 还原核对：逐字节 sha 必须与改前一致
for (const p of files) {
  const now = sha(p);
  if (now === baseSha[p]) {
    pass += 1;
    console.log(`✓ 还原核对 ${p.replace(root + '\\', '')} sha 逐字节一致 (${now.slice(0, 12)}…)`);
  } else {
    fail += 1;
    console.error(`✗ 还原核对失败 ${p}：改前 ${baseSha[p].slice(0, 12)}… 现 ${now.slice(0, 12)}…`);
  }
}

// 还原后复跑复绿
const after = runGuard();
if (after.code === 0 && failures(after.out).length === 0) {
  pass += 1;
  console.log('✓ 还原后复跑复绿（0 失败）');
} else {
  fail += 1;
  console.error(`✗ 还原后复跑仍有 ${failures(after.out).length} 条失败`);
}

// 清理可能残留的临时目录（本脚本不创建，仅防御）
try {
  readdirSync(bakDir);
  unlinkSync(bakDir);
} catch { /* 不存在即无需处理 */ }

console.log(`\n[_mutants-whatif-scenarios] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
