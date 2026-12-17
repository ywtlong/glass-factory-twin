// 旧沙箱域名清理守卫(2026-12-17 第 5 轮 · 脚本口径一致性)
//
// 背景:公开仓库后主预览地址改为 GitHub Pages(scripts/live-sharecode.mjs#LIVE_BASE)。
//   但 13 个审计/探针脚本仍把旧沙箱域名硬编码成 process.argv 的默认值
//   (https://glass-factory-twin-23864.app.workbuddy.host/),不带参数运行就打旧平台:
//   既证明不了公开页,又因裸域名 403 产生误导性失败。
//   本轮全部改为 import { LIVE_BASE } from './live-sharecode.mjs' 作默认值。
//
// M5 可证伪判据(先定后落地):
//   ① 全库字面量扫描:scripts/*.mjs 与 src/** 中,除 live-sharecode.mjs(定义 LEGACY_SHARE_BASE)
//      与 test-live-sharecode.mjs(独立字面量 oracle)外,不得出现带引号的旧域名 URL 字面量;
//   ② 13 个脚本逐一:必须 import { LIVE_BASE } from './live-sharecode.mjs'(恰 1 次)、
//      默认值行匹配 `const URL_ARG|url = process.argv[N] || LIVE_BASE;`(N: probe-ux-perf=3 其余=2)、
//      不得有其它 `process.argv[..] || 'http` 硬编码默认、node --check 语法通过;
//   ③ 内存变异体(不写盘)喂同一 checkScript 判据集:4 类变异各被抓且归因规则互异(4/4),
//      干净样本 0 违规(反向自证:判据不是恒红);
//   ④ 模块侧:resolveLiveUrl({}) === LIVE_BASE(Pages)、LEGACY_SHARE_BASE 仍保留(显式覆盖不丢)。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LIVE_BASE, LEGACY_SHARE_BASE, resolveLiveUrl } from './live-sharecode.mjs';

let pass = 0;
const failures = [];
function ok(tag, cond) {
  if (cond) pass += 1;
  else failures.push(tag);
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPTS_DIR = path.join(ROOT, 'scripts');
const LEGACY_HOST = 'glass-factory-twin-23864.app.workbuddy.host';
const LEGACY_URL = 'https://' + LEGACY_HOST + '/';
const PAGES_URL = 'https://ywtlong.github.io/glass-factory-twin/';

// 旧域名 URL 字面量(只认带引号的字符串;注释里的历史说明不算)
const LEGACY_LITERAL_RE = new RegExp(`['"\`]https?://${LEGACY_HOST.replace(/\./g, '\\.')}`);

// 期望被改造的 13 个脚本(argv 索引;probe-ux-perf 用法是 <tag> [url] ⇒ 3)
const TARGETS = [
  ['audit-context-release.mjs', 2],
  ['probe-a5-patrol.mjs', 2],
  ['probe-a5-personnel.mjs', 2],
  ['probe-a5-shift-keep.mjs', 2],
  ['probe-live-criteria.mjs', 2],
  ['probe-perf-diag.mjs', 2],
  ['probe-status-palette-live.mjs', 2],
  ['probe-ui-clickwalk.mjs', 2],
  ['probe-ui-inventory.mjs', 2],
  ['probe-ui-rail-device.mjs', 2],
  ['probe-ui-rail-visible.mjs', 2],
  ['probe-ux-perf.mjs', 3],
  ['ui-audit.mjs', 2],
];
const IMPORT_LINE = "import { LIVE_BASE } from './live-sharecode.mjs';";

// 同一判据集:真实脚本与内存变异体共用。返回第一条违规 id(空串 = 通过)。
//   R1 旧域名 URL 字面量 | R2 缺 LIVE_BASE 导入 | R3 默认值行不合规 | R4 其它硬编码 http 默认
function checkScript(name, src, argvIdx) {
  if (LEGACY_LITERAL_RE.test(src)) return 'R1';
  const importCount = src.split(IMPORT_LINE).length - 1;
  if (importCount !== 1) return 'R2';
  const defRe = new RegExp(`^const (?:URL_ARG|url) = process\\.argv\\[${argvIdx}\\] \\|\\| LIVE_BASE;$`, 'm');
  if (!defRe.test(src)) return 'R3';
  if (/process\.argv\[\d+\]\s*\|\|\s*['"`]https?:/.test(src)) return 'R4';
  return '';
}

// ── ① 全库字面量扫描 ──────────────────────────────────────────────────────
const allow = new Set(['live-sharecode.mjs', 'test-live-sharecode.mjs']);
const scriptFiles = readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith('.mjs'));
ok('scripts 顶层 .mjs 数量 ≥ 13', scriptFiles.length >= 13);
const offenders = [];
for (const f of scriptFiles) {
  if (allow.has(f)) continue;
  const src = readFileSync(path.join(SCRIPTS_DIR, f), 'utf8');
  if (LEGACY_LITERAL_RE.test(src)) offenders.push(f);
}
ok('除 live-sharecode/test-live-sharecode 外无脚本硬编码旧域名 URL 字面量', offenders.length === 0);
if (offenders.length) console.log('    违规文件: ' + offenders.join(', '));

const srcDir = path.join(ROOT, 'src');
let srcOffenders = 0;
if (existsSync(srcDir)) {
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.(js|mjs)$/.test(ent.name)) {
        if (LEGACY_LITERAL_RE.test(readFileSync(p, 'utf8'))) srcOffenders += 1;
      }
    }
  };
  walk(srcDir);
}
ok('src/ 无旧域名 URL 字面量', srcOffenders === 0);

// ── ② 13 个目标脚本逐一核对 ───────────────────────────────────────────────
for (const [name, idx] of TARGETS) {
  const p = path.join(SCRIPTS_DIR, name);
  const src = existsSync(p) ? readFileSync(p, 'utf8') : '';
  const v = checkScript(name, src, idx);
  ok(`目标脚本 ${name} 合规(${v === '' ? 'ok' : v})`, v === '');
  // 真实语法校验(node --check):import 语句写错/残留语法错都会被抓
  const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8' });
  ok(`目标脚本 ${name} 语法通过`, r.status === 0);
}

// ── ③ 内存变异体:同一 checkScript 判据集 ─────────────────────────────────
const SAMPLE_NAME = 'probe-a5-patrol.mjs';
const SAMPLE_IDX = 2;
const sample = readFileSync(path.join(SCRIPTS_DIR, SAMPLE_NAME), 'utf8');
ok('干净样本(真实源码) 0 违规', checkScript(SAMPLE_NAME, sample, SAMPLE_IDX) === '');

const MUTATIONS = [
  ['M1 追加旧域名字面量', 'R1',
    sample + "\nconst _bad = '" + LEGACY_URL + "';\n",
    'const _bad = '],
  ['M2 删除 LIVE_BASE 导入', 'R2',
    sample.replace(IMPORT_LINE + '\n', ''),
    'glass-factory-twin-23864'],
  ['M3 默认值不再是 LIVE_BASE', 'R3',
    sample.replace('process.argv[2] || LIVE_BASE;', 'process.argv[2] || undefined;'),
    '|| undefined;'],
  ['M4 另加硬编码 http 默认', 'R4',
    sample + "\nconst _alt = process.argv[9] || 'http://127.0.0.1:5291/';\n",
    'const _alt ='],
];
const gotIds = [];
for (const [label, want, mutant, marker] of MUTATIONS) {
  const injected = label.startsWith('M2') ? !mutant.includes(IMPORT_LINE) : mutant.includes(marker);
  ok(`变异体自证已注入(${label})`, mutant !== sample && injected);
  const v = checkScript(SAMPLE_NAME, mutant, SAMPLE_IDX);
  ok(`变异体被抓(${label}) 归因=${v}`, v === want);
  gotIds.push(v);
}
ok('4 个变异体归因互异(4 条规则各自独立生效)', new Set(gotIds).size === 4 && gotIds.every(Boolean));

// 反向自证:去掉全部检查的"恒空"判据会让坏实现放行(证伪判据不是恒真装饰)
const emptyVerdict = () => '';
ok('反向自证:恒空判据对 M1 放行(证明 R1 是真正的拦截者)', emptyVerdict(MUTATIONS[0][2]) === '' && gotIds[0] === 'R1');

// ── ④ 模块侧口径 ─────────────────────────────────────────────────────────
ok('resolveLiveUrl({}) 默认解析到 Pages', resolveLiveUrl({}) === PAGES_URL);
ok('LIVE_BASE === Pages 公开地址', LIVE_BASE === PAGES_URL);
ok('LEGACY_SHARE_BASE 仍保留(显式覆盖/回归对照不丢)', LEGACY_SHARE_BASE === LEGACY_URL);
ok('旧域名字面量不再出现在非白名单脚本(数量为 0)', offenders.length === 0);

// ── 汇总 ──────────────────────────────────────────────────────────────────
console.log('test-legacy-domain-cleanup · ' + pass + ' 通过 / ' + failures.length + ' 失败');
if (failures.length) {
  failures.forEach((f) => console.log('  ✗ ' + f));
  process.exit(1);
}
console.log('  目标脚本 ' + TARGETS.length + ' 个 · 变异体 ' + MUTATIONS.length + ' 类归因互异 · 语法校验 node --check');
process.exit(0);
