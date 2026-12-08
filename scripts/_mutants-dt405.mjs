// DT-405 变异体集：证明 test-dt405-source-label.mjs 的判据不是恒绿。
// 纪律 M：变异体必须落在被测分支的**取值域内**；不可达分支的变异体存活属于假存活，
// 应连同死代码一起删除，不得留死代码撑判据。
// 做法：把源码读进内存 → 逐条替换 → 写回 → 跑守卫 → 还原 → 核 sha。
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const bootPath = `${ROOT}src/dt-boot.js`;
const panelPath = `${ROOT}src/ui/dt-ops-panel.js`;
const labelPath = `${ROOT}src/twin/data-source-label.js`;
const guard = `${ROOT}scripts/test-dt405-source-label.mjs`;

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const original = { boot: sha(bootPath), panel: sha(panelPath), label: sha(labelPath) };

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const runGuard = () => {
  try {
    execFileSync(process.execPath, [guard], { stdio: 'pipe' });
    return { code: 0, out: '' };
  } catch (e) {
    return { code: e.status === undefined ? -1 : e.status, out: String(e.stdout || '') + String(e.stderr || '') };
  }
};

// 每条变异体：file / name / from / to / 期望被哪条断言抓住（仅在失败输出里做出现在场证明）
const MUTANTS = [
  {
    id: 'M1', file: bootPath,
    name: '等级被 toLowerCase 压档（改前缺陷复活）',
    from: 'level: label.level,',
    to: "level: String(label.level).toLowerCase(),",
  },
  {
    id: 'M2', file: bootPath,
    name: 'buildSourceLabel 不再透传 degradedKind',
    from: 'degradedKind: label.degradedKind || \'NONE\',',
    to: "degradedKind: 'NONE',",
  },
  {
    id: 'M3', file: bootPath,
    name: '面板 updateSourceLabel 调用被摘除（有模块无消费）',
    from: 'if (panel.updateSourceLabel) panel.updateSourceLabel(sourceLabel);',
    to: '',
  },
  {
    id: 'M4', file: bootPath,
    // ⚠️ 首版变异体写的是"多声明一个没人用的常量"，判据本来就管不到，属**假存活**。
    // 按纪律 M 改打真正的缺陷形态：来源模式退回内联字面量（改前 `sourceMode: 'DEMO'`），
    // 常量只剩声明没人用 —— 这正是"改一处漏两处"的原始病。
    //
    // 2026-12-08 收敛整理：靶点原为 `labelDataSource({ sourceMode: DATA_SOURCE_MODE })`，
    // 产品已重构为 `sourceLabelEvaluator(...)`（dt-boot.js:989），导致靶点未命中、
    // 变异体**静默失效却仍被计为通过**（脚本只统计杀死数）。按纪律 M 更新靶点而非删除
    // —— 要防的缺陷形态（单一事实源被内联字面量破坏）在当前代码里依然成立。
    name: '来源模式退回内联字面量（单一事实源被破坏）',
    from: 'const label = sourceLabelEvaluator({ sourceMode: DATA_SOURCE_MODE });',
    to: "const label = sourceLabelEvaluator({ sourceMode: 'DEMO' });",
  },
  {
    id: 'M5', file: labelPath,
    name: '回退与降级共用同一 kind（改前口径）',
    from: "degradedKind: degradation.some((item) => item.code === DEGRADATION_CODES.MODE_UNKNOWN)\n      ? 'FALLBACK'\n      : (effectiveId !== mode ? 'DEMOTE' : 'NONE'),",
    to: "degradedKind: effectiveId !== mode ? 'DEMOTE' : 'NONE',",
  },
  {
    id: 'M6', file: labelPath,
    name: '回退不再写"来源标识不可识别"披露',
    from: "discloseParts.push('（来源标识不可识别，已按演示数据回退）');",
    to: '',
  },
  {
    id: 'M7', file: panelPath,
    name: '徽章只按 measured/demo 二值上色（4 档不可辨认）',
    from: "src.dataset.level = known ? level : 'UNKNOWN';",
    to: "src.dataset.level = level === 'MEASURED' || level === 'LIVE' ? 'MEASURED' : 'DEMO';",
  },
  {
    id: 'M8', file: panelPath,
    name: '缺来源默认成演示（纪律 D 违反）',
    from: "      src.textContent = '来源待求值';\n      src.dataset.mode = 'unknown';",
    to: "      src.textContent = '演示观测';\n      src.dataset.mode = 'demo';",
  },
  {
    id: 'M9', file: panelPath,
    name: '来源行对外判定恒写"可展示"',
    from: "sourceDetail.textContent = `可信度:${conf} · 对外:${externalOk ? '可展示' : '不可展示'}`;",
    to: "sourceDetail.textContent = `可信度:${conf} · 对外:可展示`;",
  },
  {
    id: 'M10', file: panelPath,
    name: 'CSS 删掉回退态样式（认不出来源看起来也正常）',
    from: '#${PANEL_ID} .dtops-src[data-unknown="1"]{color:var(--scada-red,#e06a6a);border-color:currentColor}',
    to: '',
  },
];

console.log('[mutants-dt405] 基线');
const base = runGuard();
ok(base.code === 0, '基线守卫全绿（退出码 0）', `code=${base.code}`);

for (const m of MUTANTS) {
  const src = readFileSync(m.file, 'utf8');
  if (!src.includes(m.from)) {
    // 2026-12-08 收敛整理：靶点未命中 = 变异体根本没注入 = 判据**未被检验**，
    // 原先 `continue` 让它静默跳过、总数照旧，看起来像"通过"。
    // 靶点失效要么是产品重构了（该更新靶点），要么是变异体编错（该删），
    // 两种都必须让人看见，故计入失败。
    ok(false, `${m.id} ${m.name}`, '替换靶点未命中 —— 变异体未注入，判据未被检验（须更新靶点或删除该变异体）');
    continue;
  }
  writeFileSync(m.file, src.replace(m.from, m.to), 'utf8');
  const r = runGuard();
  writeFileSync(m.file, src, 'utf8');
  // 变异体必须让守卫判红；全绿 = 判据被绕过（存活）。
  ok(r.code !== 0, `${m.id} ${m.name}`, r.code === 0 ? '存活（判据未覆盖）' : `守卫判红 code=${r.code}`);
}

console.log('[mutants-dt405] 还原核对');
ok(sha(bootPath) === original.boot, 'dt-boot.js 还原后 sha 逐字节一致');
ok(sha(panelPath) === original.panel, 'dt-ops-panel.js 还原后 sha 逐字节一致');
ok(sha(labelPath) === original.label, 'data-source-label.js 还原后 sha 逐字节一致');
const again = runGuard();
ok(again.code === 0, '还原后守卫复跑复绿', `code=${again.code}`);

console.log('');
console.log(`[mutants-dt405] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) process.exit(1);
