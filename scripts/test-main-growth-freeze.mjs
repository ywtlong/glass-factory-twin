// DT-005 main.js 增长冻结验收测试：真实源码对基线 + 扫描器误报防护。
// node scripts/test-main-growth-freeze.mjs
// 关键判据：在 main.js 里新增未登记函数必须阻塞；已登记（带 task + owner）才放行。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAIN_GROWTH_CODES,
  MAIN_GROWTH_POLICY_VERSION,
  classifyGrowth,
  createBaseline,
  diffMainFunctions,
  extractMainFunctions,
  maskSource,
  serializeBaseline,
  summarizeFunctions,
} from '../src/app/main-growth-policy.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainPath = path.join(projectRoot, 'src/main.js');
const baselinePath = path.join(projectRoot, 'docs/digital-twin-leapfrog/main-growth-baseline.json');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log('  ✓ ' + name);
  } else {
    fail += 1;
    console.log('  ✗ ' + name);
  }
};

const source = fs.readFileSync(mainPath, 'utf8');
const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
const currentFunctions = extractMainFunctions(source);
const hasBlocker = (verdict, code) => verdict.blockers.some((b) => b.code === code);

console.log('① 基线与真机一致（正向判据）');
ok(typeof source === 'string' && source.length > 100000, '读取真实 src/main.js（' + source.length + ' 字符）');
ok(baseline.schemaVersion === MAIN_GROWTH_POLICY_VERSION, '基线 schemaVersion 与策略版本一致：' + baseline.schemaVersion);
ok(baseline.source === 'src/main.js', '基线声明来源为 src/main.js');
ok(baseline.functionCount === Object.keys(baseline.functions).length, '基线 functionCount 与函数键数量一致（' + baseline.functionCount + '）');
ok(currentFunctions.length >= 40, '扫描到 main.js 函数 ' + currentFunctions.length + ' 个（≥40）');

const liveDiff = diffMainFunctions(currentFunctions, baseline);
ok(liveDiff.added.length === 0, '当前 main.js 相对基线无新增函数（added=' + liveDiff.added.length + '）');
ok(liveDiff.removed.length === 0, '当前 main.js 相对基线无删除函数（removed=' + liveDiff.removed.length + '）');
const liveVerdict = classifyGrowth(liveDiff, []);
ok(liveVerdict.ok === true && liveVerdict.status === 'frozen-ok', '无新增时增长裁定为 frozen-ok');

console.log('② 新增函数必须阻塞');
const grown = source + '\nfunction ghostFeaturePanel() {\n  return 1;\n}\n';
const grownDiff = diffMainFunctions(extractMainFunctions(grown), baseline);
ok(grownDiff.addedNames.includes('ghostFeaturePanel'), '新增 ghostFeaturePanel 被扫描出来');
const grownVerdict = classifyGrowth(grownDiff, []);
ok(grownVerdict.ok === false && grownVerdict.status === 'blocked', '未登记新增 → 裁定 blocked');
ok(hasBlocker(grownVerdict, MAIN_GROWTH_CODES.MAIN_GROWTH_UNREGISTERED), '阻塞项带 MAIN_GROWTH_UNREGISTERED 错误码');
ok(grownVerdict.unapproved.includes('ghostFeaturePanel'), '未登记清单包含 ghostFeaturePanel');

console.log('③ 已登记放行与登记项校验');
const approved = classifyGrowth(grownDiff, [{ name: 'ghostFeaturePanel', task: 'DT-005', owner: 'integration' }]);
ok(approved.ok === true && approved.status === 'approved-growth', '登记 task + owner 后放行（approved-growth）');
ok(approved.approvals.length === 1 && approved.approvals[0].task === 'DT-005', '放行结果回带登记的任务 ID');
const noOwner = classifyGrowth(grownDiff, [{ name: 'ghostFeaturePanel', task: 'DT-005' }]);
ok(noOwner.ok === false && hasBlocker(noOwner, MAIN_GROWTH_CODES.MAIN_GROWTH_APPROVAL_INVALID), '登记缺 owner → MAIN_GROWTH_APPROVAL_INVALID');
const badApproved = classifyGrowth(liveDiff, [{ task: 'DT-005' }]);
ok(badApproved.ok === false && hasBlocker(badApproved, MAIN_GROWTH_CODES.MAIN_GROWTH_APPROVAL_INVALID), '登记项缺 name → MAIN_GROWTH_APPROVAL_INVALID');

console.log('④ 删除与改名可区分');
const removedOne = source.replace(/function hidePickInfo\(\) \{/, 'function hidePickInfoRenamed() {');
const renamedDiff = diffMainFunctions(extractMainFunctions(removedOne), baseline);
ok(renamedDiff.removedNames.includes('hidePickInfo'), '改名后旧名进入 removed');
ok(renamedDiff.addedNames.includes('hidePickInfoRenamed'), '改名后新名进入 added');
ok(renamedDiff.renamed === true, 'removed 与 added 同时出现时标记 renamed');
const renamedVerdict = classifyGrowth(renamedDiff, [{ name: 'hidePickInfoRenamed', task: 'DT-005', owner: 'integration' }]);
ok(renamedVerdict.ok === true && renamedVerdict.notes.length > 0, '改名登记后放行，同时留下删除提示');
const pureDelete = source
  .split('\n')
  .filter((line) => !/^function hidePickInfo\(\) \{/.test(line))
  .join('\n');
const deleteDiff = diffMainFunctions(extractMainFunctions(pureDelete), baseline);
ok(deleteDiff.added.length === 0 && deleteDiff.removedNames.includes('hidePickInfo'), '纯删除不产生 added，只报 removed');

console.log('⑤ 扫描器不误报注释与字符串');
const noisy = [
  '// function commentGhost() { }',
  '/* function blockGhost() { } */',
  'function realOne() { }',
  "const a = 'function stringGhost() { }';",
  'const b = "function doubleGhost() { }";',
  'const c = `function templateGhost() { }`;',
  'const re = /function regexGhost\\(/g;',
  '/** jsdoc function jsdocGhost() {} */',
  'function realTwo() { }',
].join('\n');
const noisyNames = extractMainFunctions(noisy).map((f) => f.name);
ok(noisyNames.includes('realOne') && noisyNames.includes('realTwo'), '真实声明 realOne/realTwo 被识别');
ok(noisyNames.length === 2, '注释、字符串、模板、正则里的 function 全部不误报（识别到 ' + noisyNames.length + ' 个）');
ok(!/Ghost/.test(noisyNames.join(',')), '任何 *Ghost 名字都未进入清单');

console.log('⑥ 扫描器覆盖各类函数写法');
const forms = [
  'async function asyncDecl(x) { return x; }',
  'function* genDecl() { yield 1; }',
  'const arrowOne = (a, b) => a + b;',
  'const arrowTwo = (item) => ({ item });',
  'const arrowThree = (\n  a,\n  b,\n) => a * b;',
  'let fnExpr = function named() { return 1; };',
  'var noopHook = function () { return 2; };',
  'const chain = obj\n  .map((x) => x);',
].join('\n');
const formNames = extractMainFunctions(forms).map((f) => f.name);
for (const expected of ['asyncDecl', 'genDecl', 'arrowOne', 'arrowTwo', 'arrowThree', 'fnExpr', 'noopHook']) {
  ok(formNames.includes(expected), '识别函数写法：' + expected);
}
ok(!formNames.includes('chain'), '链式调用赋值不被误判为函数');

console.log('⑦ 计数与基线工具链');
const dupSource = 'function repeatFn() {}\nfunction repeatFn() {}\n';
const dupMap = summarizeFunctions(extractMainFunctions(dupSource));
ok(dupMap.repeatFn === 2, '同名函数出现两次时计数为 2');
const dupDiff = diffMainFunctions(extractMainFunctions(dupSource), { repeatFn: 1 });
ok(dupDiff.addedNames.includes('repeatFn'), '同名函数多出一份即视为新增（防止嵌套复制绕过冻结）');
const generated = createBaseline(dupSource, { source: 'src/main.js', task: 'DT-005' });
ok(generated.functionCount === 1 && generated.functions.repeatFn === 2, 'createBaseline 汇总同名函数计数');
const serialized = serializeBaseline(generated);
ok(serialized.endsWith('\n') && JSON.parse(serialized).schemaVersion === MAIN_GROWTH_POLICY_VERSION, '序列化基线可被 JSON.parse 且带版本号');
const roundTrip = diffMainFunctions(extractMainFunctions(dupSource), JSON.parse(serialized));
ok(roundTrip.added.length === 0, '序列化往返后无新增（基线格式稳定）');
ok(maskSource('/* function x() {} */\nfunction y() {}').indexOf('y') > 0, 'maskSource 保留代码、屏蔽注释');

console.log('⑧ 基线不可被偷偷洗白');
const whitewashed = { schemaVersion: baseline.schemaVersion, functions: { ...baseline.functions } };
delete whitewashed.functions.bootDone;
const washDiff = diffMainFunctions(currentFunctions, whitewashed);
ok(washDiff.addedNames.includes('bootDone'), '从基线删掉已有函数会被判为新增（基线单向收紧）');

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail === 0 ? 0 : 1);
