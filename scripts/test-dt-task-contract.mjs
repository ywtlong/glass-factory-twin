// DT-004 任务契约验收测试：合法通过 + 每条判据都能抓出对应缺陷。
// node scripts/test-dt-task-contract.mjs
// 判据不是恒真的证明方式：对真实模板做单点变异，每个变异体都必须被拒绝。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CODES,
  CONTRACT_VERSION,
  KNOWN_FIELDS,
  OWNERS,
  PRIORITIES,
  REQUIRED_FIELDS,
  STATUSES,
  canonicalJson,
  checkFileBoundary,
  contractDigest,
  coversMainJs,
  findDependencyCycle,
  validateTaskContract,
  validateTaskSet,
} from './_lib/dt-task-contract.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = path.join(projectRoot, 'docs/digital-twin-leapfrog/tasks/DT-000-template.json');
const schemaPath = path.join(projectRoot, 'docs/digital-twin-leapfrog/tasks/schema.json');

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

const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

// 深拷贝，避免变异体互相污染。
const clone = (v) => JSON.parse(JSON.stringify(v));
const base = () => clone(template);
const codesOf = (r) => new Set(r.errors.map((e) => e.code));
const hasCode = (r, code) => codesOf(r).has(code);

console.log('① 模板与合法集合必须通过（正向判据）');
const tplResult = validateTaskContract(base());
ok(tplResult.ok === true, `DT-000-template.json 结构校验通过（${tplResult.errors.length} 条错误）`);
ok(tplResult.errors.length === 0, '模板无任何错误项');
ok(tplResult.taskId === 'DT-000', `模板 taskId 解析正确：${tplResult.taskId}`);

const tplSet = validateTaskSet([{ path: 'docs/digital-twin-leapfrog/tasks/DT-000-template.json', data: base() }]);
ok(tplSet.ok === true, '单条模板作为任务集合通过');
ok(typeof tplSet.digest === 'string' && tplSet.digest.startsWith('sha256:'), `集合摘要格式正确：${String(tplSet.digest).slice(0, 20)}…`);

// 一个自洽的两级依赖集合，用于证明合法集合与依赖检查不冲突。
const goodA = {
  ...base(),
  taskId: 'DT-004',
  title: '任务契约模板',
  owner: 'qa',
  dependencies: [],
};
const goodB = {
  ...base(),
  taskId: 'DT-006',
  title: 'gate runner v1',
  owner: 'qa',
  dependencies: ['DT-004'],
  files: ['scripts/gates/**', 'scripts/test-gate-*.mjs'],
};
const goodC = {
  ...base(),
  taskId: 'DT-010',
  title: '回退与 kill switch 演练',
  owner: 'integration',
  priority: 'P0',
  dependencies: ['DT-006'],
  files: ['scripts/dt-rollback.mjs', 'src/main.js'],
};
const goodSet = validateTaskSet([goodA, goodB, goodC]);
ok(goodSet.ok === true, `3 条合法契约（含 integration 改 main.js）集合通过，错误 ${goodSet.errors.length} 条`);
ok(goodSet.count === 3, '集合计数 3');
ok(goodSet.tasks.every((t) => t.ok), '集合内每条任务均通过');

console.log('② 缺字段与类型错误（含多字段同时缺失）');
const missTitle = base();
delete missTitle.title;
const r1 = validateTaskContract(missTitle);
ok(!r1.ok && hasCode(r1, CODES.FIELD_MISSING), '缺 title → TASK_FIELD_MISSING');
ok(r1.errors.some((e) => e.field === 'title'), '缺字段错误定位到 title');

const missMulti = base();
for (const f of ['acceptance', 'rollback', 'evidence', 'notes']) delete missMulti[f];
const r2 = validateTaskContract(missMulti);
const missFields = new Set(r2.errors.filter((e) => e.code === CODES.FIELD_MISSING).map((e) => e.field));
ok(missFields.size === 4, `同时缺 4 个字段全部报出（实际 ${missFields.size} 个）`);
ok(missFields.has('acceptance') && missFields.has('rollback') && missFields.has('evidence') && missFields.has('notes'), '缺字段集合命中 acceptance/rollback/evidence/notes');

const nullDeps = base();
nullDeps.dependencies = null;
const r3 = validateTaskContract(nullDeps);
ok(!r3.ok && hasCode(r3, CODES.FIELD_TYPE), 'dependencies 写 null → TASK_FIELD_TYPE（不允许用 null 代替空数组）');

const typo = base();
typo.accpetance = ['拼错的字段'];
const r4 = validateTaskContract(typo);
ok(!r4.ok && hasCode(r4, CODES.FIELD_UNKNOWN), '拼写错误字段 → TASK_FIELD_UNKNOWN（不静默忽略）');

console.log('③ 任务 ID 与集合唯一性');
const badId = base();
badId.taskId = 'DT-4';
const r5 = validateTaskContract(badId);
ok(!r5.ok && hasCode(r5, CODES.ID_FORMAT), 'taskId 写成 DT-4 → TASK_ID_FORMAT');

const dupSet = validateTaskSet([clone(goodA), clone(goodA), clone(goodB)]);
ok(dupSet.ok === false && dupSet.errors.some((e) => e.code === CODES.ID_DUPLICATE), '重复 taskId → TASK_ID_DUPLICATE');
ok(dupSet.errors.filter((e) => e.code === CODES.ID_DUPLICATE).length === 1, '重复 ID 只报一条（覆盖两条来源，不重复刷屏）');

console.log('④ 依赖存在性、自依赖与无环');
const selfDep = base();
selfDep.dependencies = ['DT-000'];
const r6 = validateTaskContract(selfDep);
ok(!r6.ok && hasCode(r6, CODES.DEP_SELF), '依赖自己 → TASK_DEP_SELF');

const missingDepSet = validateTaskSet([{ ...clone(goodB), dependencies: ['DT-999'] }]);
ok(missingDepSet.ok === false && missingDepSet.errors.some((e) => e.code === CODES.DEP_MISSING), '依赖集合外任务 → TASK_DEP_MISSING');

const cycA = { ...clone(goodA), taskId: 'DT-101', dependencies: ['DT-102'] };
const cycB = { ...clone(goodA), taskId: 'DT-102', dependencies: ['DT-103'] };
const cycC = { ...clone(goodA), taskId: 'DT-103', dependencies: ['DT-101'] };
const cycSet = validateTaskSet([cycA, cycB, cycC]);
ok(cycSet.ok === false, '三元依赖环集合被拒绝');
const cycleErr = cycSet.errors.find((e) => e.code === CODES.DEP_CYCLE);
ok(Boolean(cycleErr), '三元环 → TASK_DEP_CYCLE');
ok(cycleErr && /DT-101 -> DT-102 -> DT-103 -> DT-101/.test(cycleErr.message), `环路径可读：${cycleErr ? cycleErr.message : ''}`);

// 反向对照：DAG 必须返回空环，证明环检测不是恒真。
const dag = new Map([
  ['DT-004', ['DT-002']],
  ['DT-006', ['DT-004']],
  ['DT-002', []],
]);
ok(findDependencyCycle(dag).length === 0, '反向对照：无环 DAG 的环检测返回空（环判据非恒真）');
const cyclic = new Map([
  ['DT-101', ['DT-102']],
  ['DT-102', ['DT-101']],
]);
ok(findDependencyCycle(cyclic).length === 3, '二元环返回 3 个节点（A -> B -> A），环判据有判别力');

console.log('⑤ main.js 治理边界');
const mainJsWrong = base();
mainJsWrong.files = ['src/main.js'];
mainJsWrong.owner = 'qa';
const r7 = validateTaskContract(mainJsWrong);
ok(!r7.ok && hasCode(r7, CODES.MAINJS_OWNER), 'qa 改 src/main.js → TASK_MAINJS_OWNER');
ok(validateTaskContract(goodC).ok === true, 'integration 改 src/main.js 且其他字段合规 → 通过');

const mainJsWildcard = base();
mainJsWildcard.files = ['src/**'];
mainJsWildcard.owner = 'simulation';
const r8 = validateTaskContract(mainJsWildcard);
ok(!r8.ok && hasCode(r8, CODES.MAINJS_OWNER), 'src/** 目录树同样覆盖 main.js → TASK_MAINJS_OWNER');
ok(coversMainJs('src/main.js') && coversMainJs('src/**') && !coversMainJs('src/factory/**'), 'coversMainJs 只认真正覆盖 main.js 的边界（src/factory/** 不误判）');

console.log('⑥ 文件边界：绝对路径、.. 与空列表');
const absCase = base();
absCase.files = ['C:/repo/src/main.js'];
const r9 = validateTaskContract(absCase);
ok(!r9.ok && hasCode(r9, CODES.PATH_ABSOLUTE), 'Windows 盘符绝对路径 → TASK_PATH_ABSOLUTE');
ok(checkFileBoundary('/etc/passwd') === CODES.PATH_ABSOLUTE, 'POSIX 绝对路径同样被拒绝');
ok(checkFileBoundary('\\\\server\\share\\a.js') === CODES.PATH_ABSOLUTE, 'UNC 路径被拒绝');

const traversal = base();
traversal.files = ['src/../../secrets.json'];
const r10 = validateTaskContract(traversal);
ok(!r10.ok && hasCode(r10, CODES.PATH_TRAVERSAL), '含 .. 段 → TASK_PATH_TRAVERSAL');
ok(checkFileBoundary('..') === CODES.PATH_TRAVERSAL && checkFileBoundary('src/..') === CODES.PATH_TRAVERSAL, '退化路径 .. 与 src/.. 均被拒绝');
ok(checkFileBoundary('src\\\\main.js') === CODES.PATH_BACKSLASH, '反斜杠路径被拒绝（统一正斜杠）');

const emptyFiles = base();
emptyFiles.files = [];
const r11 = validateTaskContract(emptyFiles);
ok(!r11.ok && hasCode(r11, CODES.FILES_EMPTY), 'files 为空数组 → TASK_FILES_EMPTY');

console.log('⑦ 验收、回退与证据不得为空');
const emptyAcc = base();
emptyAcc.acceptance = [];
ok(hasCode(validateTaskContract(emptyAcc), CODES.ACCEPTANCE_EMPTY), 'acceptance 为空 → TASK_ACCEPTANCE_EMPTY');
const blankAcc = base();
blankAcc.acceptance = ['   '];
ok(hasCode(validateTaskContract(blankAcc), CODES.ITEM_EMPTY), 'acceptance 只有空白项 → TASK_ITEM_EMPTY');
const emptyRb = base();
emptyRb.rollback = [];
ok(hasCode(validateTaskContract(emptyRb), CODES.ROLLBACK_EMPTY), 'rollback 为空 → TASK_ROLLBACK_EMPTY');
const emptyEv = base();
emptyEv.evidence = [];
ok(hasCode(validateTaskContract(emptyEv), CODES.EVIDENCE_EMPTY), 'evidence 为空 → TASK_EVIDENCE_EMPTY');

console.log('⑧ 枚举：优先级、owner、status、flag');
const badPri = base();
badPri.priority = 'P3';
const r12 = validateTaskContract(badPri);
ok(!r12.ok && hasCode(r12, CODES.PRIORITY_INVALID), '未知 priority=P3 → TASK_PRIORITY_INVALID');
ok(PRIORITIES.every((p) => validateTaskContract({ ...base(), priority: p }).ok), 'USER/P0/P1/P2 四档均被接受');
const badOwner = base();
badOwner.owner = 'someone';
ok(hasCode(validateTaskContract(badOwner), CODES.OWNER_INVALID), '未知 owner → TASK_OWNER_INVALID');
const badStatus = base();
badStatus.status = 'doing';
ok(hasCode(validateTaskContract(badStatus), CODES.STATUS_INVALID), '未知 status=doing → TASK_STATUS_INVALID');
const badFlag = base();
badFlag.flags = ['Simulation DES'];
ok(hasCode(validateTaskContract(badFlag), CODES.FLAG_FORMAT), 'flag 命名不合规 → TASK_FLAG_FORMAT');

console.log('⑨ 变异体批量对照：每个单点缺陷都必须被拒绝（判据非恒真）');
const mutants = [
  ['删除 title', (c) => delete c.title],
  ['删除 owner', (c) => delete c.owner],
  ['删除 source', (c) => delete c.source],
  ['删除 priority', (c) => delete c.priority],
  ['删除 status', (c) => delete c.status],
  ['删除 files', (c) => delete c.files],
  ['删除 dependencies', (c) => delete c.dependencies],
  ['删除 flags', (c) => delete c.flags],
  ['删除 acceptance', (c) => delete c.acceptance],
  ['删除 rollback', (c) => delete c.rollback],
  ['删除 evidence', (c) => delete c.evidence],
  ['删除 notes', (c) => delete c.notes],
  ['files 置空', (c) => { c.files = []; }],
  ['acceptance 置空', (c) => { c.acceptance = []; }],
  ['rollback 置空', (c) => { c.rollback = []; }],
  ['evidence 置空', (c) => { c.evidence = []; }],
  ['priority 置 P9', (c) => { c.priority = 'P9'; }],
  ['owner 置 root', (c) => { c.owner = 'root'; }],
  ['taskId 置空串', (c) => { c.taskId = ''; }],
  ['files 置绝对路径', (c) => { c.files = ['D:/tmp/x.js']; }],
  ['files 置上跳路径', (c) => { c.files = ['../x.js']; }],
  ['files 同名 main.js 但非 integration', (c) => { c.files = ['src/main.js']; }],
  ['dependencies 置自依赖', (c) => { c.dependencies = [c.taskId]; }],
  ['notes 置 null', (c) => { c.notes = null; }],
];
let rejected = 0;
const survivors = [];
for (const [name, mutate] of mutants) {
  const c = base();
  mutate(c);
  if (!validateTaskContract(c).ok) rejected += 1;
  else survivors.push(name);
}
ok(survivors.length === 0, `全部 ${mutants.length} 个变异体被拒绝（存活：${survivors.join('、') || '无'}）`);
ok(rejected === mutants.length && mutants.length >= 20, `变异体拒绝数 ${rejected}/${mutants.length} ≥ 20`);

console.log('⑩ 摘要：稳定、与键序无关、集合敏感');
const d1 = contractDigest(base());
const d2 = contractDigest(base());
ok(d1 === d2, '同一契约两次摘要一致');
const reordered = {};
for (const k of Object.keys(template).reverse()) reordered[k] = template[k];
ok(contractDigest(reordered) === d1, '字段书写顺序不影响摘要');
const changed = base();
changed.title = '改过的标题';
ok(contractDigest(changed) !== d1, '内容变化后摘要变化（摘要不是常量）');
ok(/^sha256:[0-9a-f]{64}$/.test(d1), '摘要格式为 sha256:<64 hex>');
const setDigestA = validateTaskSet([clone(goodA), clone(goodB)]).digest;
const setDigestB = validateTaskSet([clone(goodB), clone(goodA)]).digest;
ok(setDigestA === setDigestB, '集合摘要与文件顺序无关');
ok(canonicalJson({ b: 1, a: 2 }) === '{"a":2,"b":1}', 'canonicalJson 按字段名排序');

console.log('⑪ schema.json 与纯逻辑常量必须一致（防两处漂移）');
ok(schema.version === CONTRACT_VERSION, `schema.version=${schema.version} 与 CONTRACT_VERSION=${CONTRACT_VERSION} 一致`);
const schemaProps = Object.keys(schema.properties || {});
ok(schemaProps.length === KNOWN_FIELDS.length && KNOWN_FIELDS.every((f) => schemaProps.includes(f)), `schema 属性与 KNOWN_FIELDS 完全一致（${schemaProps.length} 个字段）`);
const schemaRequired = [...(schema.required || [])].sort();
ok(schemaRequired.join(',') === [...REQUIRED_FIELDS].sort().join(','), 'schema.required 与 REQUIRED_FIELDS 一致');
ok(schema.properties.priority.enum.join(',') === PRIORITIES.join(','), 'schema priority 枚举与 PRIORITIES 一致');
ok(schema.properties.owner.enum.join(',') === OWNERS.join(','), 'schema owner 枚举与 OWNERS 一致');
ok(schema.properties.status.enum.join(',') === STATUSES.join(','), 'schema status 枚举与 STATUSES 一致');
ok(schema.additionalProperties === false, 'schema 禁止未知字段（与 FIELD_UNKNOWN 判据对齐）');
ok(String(schema.properties.taskId.pattern) === '^DT-\\d{3}$', 'schema taskId 正则与 ID_FORMAT 判据一致');
ok(Array.isArray(schema.allOf) && schema.allOf.length === 1, 'schema 含 main.js owner 约束分支');

console.log('⑫ 非法入参不得抛异常');
ok(validateTaskContract(null).ok === false, 'null 契约返回失败而不是抛异常');
ok(validateTaskContract([]).ok === false, '数组契约返回失败');
ok(validateTaskContract(undefined).ok === false, 'undefined 契约返回失败');
ok(validateTaskSet('nope').ok === false && validateTaskSet('nope').errors[0].code === CODES.SET_NOT_ARRAY, '非数组集合 → TASK_SET_NOT_ARRAY');
ok(validateTaskSet([]).ok === true && validateTaskSet([]).count === 0, '空集合视为通过（无契约即无违规）');

console.log('⑬ CLI 退出码：通过 0，失败非 0');
const cli = path.join(projectRoot, 'scripts/dt-task-contract.mjs');
const runCli = (args) => spawnSync(process.execPath, [cli, ...args], { cwd: projectRoot, encoding: 'utf8' });
const cliDefault = runCli([]);
ok(cliDefault.status === 0, `默认目录校验退出码 0（实际 ${cliDefault.status}）`);
ok(/结果：通过/.test(cliDefault.stdout || ''), 'CLI 文本输出含「结果：通过」');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-contract-'));
const badFile = path.join(tmpDir, 'DT-999-bad.json');
const badContract = base();
delete badContract.acceptance;
badContract.priority = 'URGENT';
fs.writeFileSync(badFile, JSON.stringify(badContract, null, 2), 'utf8');
const cliBad = runCli([badFile]);
ok(cliBad.status === 1, `缺陷契约退出码 1（实际 ${cliBad.status}）`);
ok(/TASK_FIELD_MISSING/.test(cliBad.stdout || '') && /TASK_PRIORITY_INVALID/.test(cliBad.stdout || ''), 'CLI 输出具体错误码');

const cliJson = runCli(['--json', badFile]);
ok(cliJson.status === 1, '--json 模式下失败仍返回 1');
let parsed = null;
try {
  parsed = JSON.parse(cliJson.stdout || '');
} catch {
  parsed = null;
}
ok(parsed && parsed.ok === false && Array.isArray(parsed.errors) && parsed.errors.length >= 2, '--json 输出可解析且带 errors 数组');

const brokenFile = path.join(tmpDir, 'DT-998-broken.json');
fs.writeFileSync(brokenFile, '{ this is not json', 'utf8');
const cliBroken = runCli([brokenFile]);
ok(cliBroken.status === 2, `JSON 解析失败退出码 2（实际 ${cliBroken.status}）`);

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(`\n结果：${pass} 通过，${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
