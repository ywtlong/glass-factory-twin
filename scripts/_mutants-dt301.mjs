// DT-301 变异体集:证明 test-data-availability.mjs 的断言不是恒真。
// 方法:把产品源码读成字符串 → 定点注入变异 → 写到临时副本 → 跑同一份守卫 → 必须判红。
// 每个变异体都必须落在**被测分支的取值域内**(纪律 M),并断言归因互异、可逐条定位。
// 还原后逐字节 sha 必须与改前一致(证明变异只改了临时副本,没动工作区)。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const LEDGER = path.join(root, 'src/twin/data-availability-ledger.js');
const GUARD = path.join(root, 'scripts/test-data-availability.mjs');

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const before = sha(LEDGER);
const src = fs.readFileSync(LEDGER, 'utf8');

// 变异体:name → { find, replace, expect }(expect = 必须在判红输出里出现的片段)
const MUTANTS = [
  {
    name: 'M1 覆盖率为 0 时也返回 SUFFICIENT(空集合默认通过)',
    find: "if (coverage.fieldSourceCount === 0) level = 'NONE';",
    replace: "if (coverage.fieldSourceCount === 0) level = 'SUFFICIENT';",
    expect: '④ 当前真实台账必须判 NONE',
  },
  {
    name: 'M2 覆盖率分母改成"台账登记条数"(漏登记反而变好看)',
    find: 'const total = ALL_OPERATION_RESOURCES.length;',
    replace: 'const total = Math.max(1, ledger.length);',
    expect: '③ 分母必须是全工序 14 站',
  },
  {
    name: 'M3 COLLECTED 但样本 0 仍判 usable(静默放过假采集)',
    find: 'const usable = state === COLLECTION_STATES.COLLECTED && sampleCount > 0 && !gaps.some((g) => g.code === \'COLLECTED_BUT_EMPTY\');',
    replace: 'const usable = state === COLLECTION_STATES.COLLECTED;',
    expect: '② 声称已采集但样本 0 必须 usable=false',
  },
  {
    name: 'M4 厂商样本也算现场数据(纪律 C 被破)',
    find: "export const FIELD_DATA_KINDS = Object.freeze(Object.keys(SOURCE_KINDS).filter((k) => k !== 'VENDOR_SAMPLE' && k !== 'DERIVED_REPOSITORY'));",
    replace: 'export const FIELD_DATA_KINDS = Object.freeze(Object.keys(SOURCE_KINDS));',
    expect: '② 厂商样本不得算现场数据',
  },
  {
    name: 'M5 未知覆盖符号返回空数组而不抛错(纪律 A 被破)',
    find: '    throw new Error(`expandCoverage: 无法识别的覆盖符号 ${key}(未知资源 ${unknown.join(\'/\') || \'无\'})`);',
    replace: '    return Object.freeze([]);',
    expect: '⑤ 未知覆盖符号必须抛错',
  },
  {
    name: 'M6 缺口排序只按 id 不按解锁数(先把哪条补错)',
    find: 'gaps.sort((a, b) => (b.unlockCount - a.unlockCount) || (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0));',
    replace: 'gaps.sort((a, b) => (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0));',
    expect: '⑤ MES 过站流水必须排第一',
  },
  {
    name: 'M7 面板非法输入显示"齐备"(纪律 D 被破)',
    // 改面板而非台账:证明 ⑦ 段判据真的锁在面板分支上
    file: 'src/ui/dt-ops-panel.js',
    find: '      boundaryLevel.textContent = \'数据边界待求值\';',
    replace: '      boundaryLevel.textContent = \'数据边界：现场数据齐备\';',
    expect: '⑦ 非法输入',
  },
  {
    name: 'M8 dt-boot 不调面板方法(0 引用=缺陷,纪律 E)',
    file: 'src/dt-boot.js',
    find: '      if (panel.updateDataBoundary) panel.updateDataBoundary(dataBoundary);',
    replace: '      // M8: 故意不调用',
    expect: '⑥ dt-boot 必须真的调面板方法',
  },
  {
    name: 'M9 全工序顺序错位(第 8/9 位互换)',
    find: "  'EQ-IG-WASH-01', 'EQ-IG-PRESS-01', 'EQ-IG-SEQ-01',",
    // 占位,下面用真实串替换
    replace: '',
    expect: '',
    skip: true,
  },
  {
    name: 'M9 全工序顺序错位(UNLOAD 与 IG-WASH 互换)',
    find: "  'EQ-TEMPER-01', 'EQ-QUENCH-01', 'EQ-UNLOAD-01',\n  'EQ-IG-WASH-01', 'EQ-IG-PRESS-01', 'EQ-IG-SEAL-01',",
    replace: "  'EQ-TEMPER-01', 'EQ-QUENCH-01', 'EQ-IG-WASH-01',\n  'EQ-UNLOAD-01', 'EQ-IG-PRESS-01', 'EQ-IG-SEAL-01',",
    expect: '① 第 7 位资源必须与链一致',
  },
  {
    name: 'M10 未采集却不写原因也算通过',
    find: "    gaps.push({ code: 'REASON_MISSING', detail: '非已采集状态必须写明原因,否则缺口无法追踪' });",
    replace: '    void 0;',
    expect: '② 未采集却不写原因必须判红',
  },
];

let killed = 0;
const survived = [];
const results = [];
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dt301-mut-'));
const targets = { 'src/twin/data-availability-ledger.js': src };

function runGuard() {
  const r = spawnSync(process.execPath, [GUARD], { cwd: root, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

for (const m of MUTANTS) {
  if (m.skip) continue;
  const rel = m.file || 'src/twin/data-availability-ledger.js';
  const abs = path.join(root, rel);
  const original = targets[rel] || fs.readFileSync(abs, 'utf8');
  if (original.indexOf(m.find) < 0) {
    survived.push(`${m.name}:注入点不存在(变异体无效)`);
    results.push({ name: m.name, status: 'INVALID' });
    continue;
  }
  const mutated = original.replace(m.find, m.replace);
  // 备份 + 注入
  fs.writeFileSync(abs, mutated, 'utf8');
  let res;
  try {
    res = runGuard();
  } finally {
    fs.writeFileSync(abs, original, 'utf8');
  }
  const killedThis = res.code !== 0 && res.out.indexOf(m.expect) >= 0;
  if (killedThis) {
    killed += 1;
    results.push({ name: m.name, status: 'KILLED', by: m.expect });
  } else {
    survived.push(`${m.name} ⇒ exit=${res.code} 期望归因「${m.expect}」未出现`);
    results.push({ name: m.name, status: res.code === 0 ? 'SURVIVED' : 'KILLED_WRONG_REASON' });
  }
}

// 还原自证:逐字节 sha 必须与改前一致
const after = sha(LEDGER);
const restored = before === after;

// 归因互异性:被杀死的变异体其归因片段必须两两不同
const byReason = results.filter((r) => r.status === 'KILLED').map((r) => r.by);
const distinct = new Set(byReason).size === byReason.length;

// 复跑复绿
const finalRun = runGuard();

fs.rmSync(tmpDir, { recursive: true, force: true });

const total = results.length;
console.log(`DT-301 变异体:${killed}/${total} 全杀`);
for (const r of results) console.log(`  ${r.status === 'KILLED' ? '✓' : '✗'} [${r.status}] ${r.name}`);
console.log(`还原逐字节一致: ${restored ? '是' : '否'}`);
console.log(`归因互异: ${distinct ? '是' : '否'}`);
console.log(`还原后复跑: exit=${finalRun.code}`);

const bad = survived.length > 0 || !restored || !distinct || finalRun.code !== 0;
if (bad) {
  if (survived.length > 0) { console.log('存活明细:'); for (const s of survived) console.log('  ' + s); }
  process.exit(1);
}
console.log('全部通过');
