// 变异体自证（纪律 G「删掉它，还有断言红吗」）：对 test-performance-baseline 施加
// 5 个变异体，逐一确认守卫判红，然后**逐字节还原**并复核 sha。
//
// 变异体必须落在被测分支的取值域内（纪律 M）：不是把文件写成空，而是注入
// "看起来合理、实际错"的实现，看断言能不能分辨。
//
// 用法：node scripts/_mutants-perf-baseline-1216.mjs
// 退出码 0 = 全部变异体均被判红且还原后复绿；1 = 有变异体"存活"（判据无分辨力）。
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const GUARD = 'scripts/test-performance-baseline.mjs';
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

function runGuard() {
  try {
    execFileSync(process.execPath, [GUARD], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out: '' };
  } catch (e) {
    return { code: e.status || 1, out: (e.stdout || '') + (e.stderr || '') };
  }
}

// 每个变异体：target 文件、替换规则（找得到才算有效）、预期被哪几条断言抓住
const MUTANTS = [
  {
    id: 'M1',
    name: '分位数取整退化成"永远取最小值"（p95 恒等于 p50 的假绿等价形态）',
    target: 'src/core/fps-stats.js',
    from: 'gaps.sort((a, b) => a - b);',
    to: 'gaps.sort((a, b) => a - b); return gaps[0]; // 变异体：直接返回最小值',
    expect: ['p95', 'p50'],
  },
  {
    id: 'M2',
    name: '均值 fps 在跨度为 0 时返回 0（冒充"测到了一个很低的帧率"）',
    target: 'src/core/fps-stats.js',
    from: 'if (!(span > 0)) return NaN;',
    to: 'if (!(span > 0)) return 0; // 变异体：静默降级为 0',
    expect: ['跨度为 0'],
  },
  {
    id: 'M3',
    name: '两路互校恒真（真实缺陷：meter 与采样永不一致也判通过）',
    target: 'src/core/fps-stats.js',
    from: 'return Math.abs(deltaFrames - (sampledFrames - 1)) <= 3;',
    to: 'return true; // 变异体：恒真',
    expect: ['两路互校'],
  },
  {
    id: 'M4',
    name: 'CDP 探针退回从错的层级取 drawCalls（旧缺陷复辟）',
    target: 'scripts/measure-fps-cdp.mjs',
    from: 'drawCalls: s.renderer.drawCalls,',
    to: 'drawCalls: s.scene.drawCalls, // 变异体：退回错误层级',
    expect: ['drawCalls'],
  },
  {
    id: 'M5',
    name: '去掉"采样跨度 ≥ 90% 目标时长"判据（秒退冒充 10s 采样）',
    target: 'scripts/measure-fps-cdp.mjs',
    from: 'ok(sample.spanMs >= SECS * 1000 * 0.9,',
    to: 'ok(true,',
    expect: ['采样跨度'],
  },
  {
    id: 'M6',
    name: '采样基准 t0 回退到"构造时取时钟"（本轮实测缺陷原形：10s 目标只采到 58%）',
    target: 'scripts/measure-fps-cdp.mjs',
    from: 'var t0 = null;',
    to: 'var t0 = performance.now(); // 变异体：构造时取基准',
    expect: ['t0'],
  },
  {
    id: 'M7',
    name: '去掉首帧赋值（t0 恒 null → 循环永不停止，采样不返回）',
    target: 'scripts/measure-fps-cdp.mjs',
    from: 'if (t0 === null) t0 = t;',
    to: 'if (false) t0 = t; // 变异体：永不赋基准',
    expect: ['t0'],
  },
];

const results = [];
const baseSha = {};

console.log('变异体自证 · test-performance-baseline\n');

// ⓪ 先确认基线绿（否则后面所有"判红"都没有意义）
const baseline = runGuard();
console.log(`⓪ 基线：退出码 ${baseline.code}${baseline.code === 0 ? '（绿）' : '（红 — 自证无意义，中止）'}`);
if (baseline.code !== 0) {
  console.log(baseline.out.split('\n').filter((l) => l.includes('✗')).join('\n'));
  process.exit(1);
}

for (const m of MUTANTS) {
  const p = m.target;
  baseSha[p] = baseSha[p] || sha(p);
  const before = fs.readFileSync(p, 'utf8');
  if (!before.includes(m.from)) {
    results.push({ ...m, status: 'INVALID', detail: '替换锚点不存在（变异体未生效，属自证自身缺陷）' });
    console.log(`\n${m.id} ${m.name}\n  ✗ 无效：锚点 \`${m.from.slice(0, 40)}\` 未命中`);
    continue;
  }
  fs.writeFileSync(p, before.replace(m.from, m.to), 'utf8');
  const r = runGuard();
  fs.writeFileSync(p, before, 'utf8'); // 立即逐字节还原
  const reds = r.out.split('\n').filter((l) => l.trim().startsWith('✗'));
  const killed = r.code !== 0;
  results.push({ ...m, status: killed ? 'KILLED' : 'SURVIVED', reds: reds.length, sample: reds.slice(0, 2) });
  console.log(`\n${m.id} ${m.name}`);
  console.log(`  退出码 ${r.code} → ${killed ? '判红 ✓（变异体被杀死）' : '仍绿 ✗（变异体存活，判据无分辨力）'}`);
  if (killed) console.log('  抓到的断言：' + reds.map((l) => l.replace(/^\s*✗\s*/, '')).slice(0, 3).join(' | '));
}

// ① 还原复核：逐字节 sha 必须与基线一致，且守卫复绿
console.log('\n① 还原复核');
let restoreOk = true;
for (const [p, s] of Object.entries(baseSha)) {
  const now = sha(p);
  const same = now === s;
  if (!same) restoreOk = false;
  console.log(`  ${same ? '✓' : '✗'} ${p}  ${now.slice(0, 12)}${same ? '' : ` ≠ 原 ${s.slice(0, 12)}`}`);
}
const after = runGuard();
const regreen = after.code === 0 && restoreOk;
console.log(`  ${regreen ? '✓' : '✗'} 还原后守卫复绿（退出码 ${after.code}）`);

const killed = results.filter((r) => r.status === 'KILLED').length;
const survived = results.filter((r) => r.status === 'SURVIVED').length;
const invalid = results.filter((r) => r.status === 'INVALID').length;
console.log(`\n结果：${killed}/${MUTANTS.length} 变异体被杀死，存活 ${survived}，无效 ${invalid}`);
console.log(`还原复核：${restoreOk ? '逐字节一致' : '不一致（严重）'}；守卫${regreen ? '复绿' : '未复绿'}`);
process.exit(killed === MUTANTS.length && regreen ? 0 : 1);
