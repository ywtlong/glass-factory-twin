// 真机哨兵链接解析守卫(零 DOM / 零 THREE / 零网络 IO,可 node 直测)
//
// 背景(2026-11-12 M2 收口轮 · 对应红队 P2-8):平台发布链接启用 sharecode 校验后,
//   scripts/verify-live.mjs 原先硬编码裸域名作默认 URL,导致部署后强制闸门
//   `npm run test:live` 假失败(2/5、退出码 1),且 403 错误页上 `#boot` 不存在、
//   bootGone 恒为真 → 判据 ① 误导性通过。本守卫把链接解析锁成可复算判据。
//
// M5 可证伪判据(先定后落地):
//   ① 归一化/拼接/优先级/本地判定与**独立字面量**逐位相等(不 import 业务常量求期望);
//   ② 读取生产源码文本 → 内存构造变异字符串副本(不写盘、不篡改真源码)→
//      `data:` URL 动态加载 → 注入**同一可复用判据** `verdict(mod, rules)` 重跑:
//      正则放宽 / 归一化恒空 / 默认链接回退裸域名 / 分享码写错 四类变异各产 ≥N 违规;
//   ③ **反向自证锁**:恒空判据集与恒真判据集注入同一 `verdict` 必须对坏实现放行,
//      证明违规来自判据而非巧合;每个变异须自证替换确实发生,防采样器缺陷污染归因;
//   ④ 文档-接线防漂移:分享码文件可解析且不含硬编码期望值(允许换码);
//      verify-live.mjs 不得再出现裸域名默认值,且必须真实消费解析模块与错误页守卫。
//
// 纪律:期望值全部为独立字面量;断言失败打印标签并以退出码 1 结束。
import { readFileSync } from 'node:fs';
import {
  LIVE_BASE, LEGACY_SHARE_BASE, SHARECODE_REL, SHARECODE_RE,
  normalizeSharecode, liveUrlWithCode, resolveLiveUrl, isLocalUrl, baseNeedsSharecode,
} from './live-sharecode.mjs';

let pass = 0;
const failures = [];
function ok(tag, cond) {
  if (cond) pass += 1;
  else failures.push(tag);
}

// ── 独立字面量期望(不取自被测模块) ────────────────────────────────────────
// 2026-12-17 换据:主预览地址改 GitHub Pages(无分享码),旧沙箱域名降级为显式覆盖项。
const BASE = 'https://ywtlong.github.io/glass-factory-twin/';
const LEGACY = 'https://glass-factory-twin-23864.app.workbuddy.host/';
const FULL = 'https://glass-factory-twin-23864.app.workbuddy.host/?sharecode=FE36IIUCED';
const CODE = 'FE36IIUCED';
const LOCAL = 'http://127.0.0.1:8080/';

// 可复用判据集:同一函数供真实模块、内存变异模块、恒空/恒真判据注入共用。
// 每条规则的期望均为独立字面量;mod 为动态加载的模块对象,不闭包引用生产模块。
const RULES = [
  ['归一化-合法10位', (m) => m.normalizeSharecode(CODE) === CODE],
  ['归一化-小写转大写', (m) => m.normalizeSharecode('abc123') === 'ABC123'],
  ['归一化-注释空行CRLF', (m) => m.normalizeSharecode('# 说明\r\n\r\n  fe36iiuced  \r\nOTHER') === CODE],
  ['归一化-5位非法', (m) => m.normalizeSharecode('SHORT') === ''],
  ['归一化-33位非法', (m) => m.normalizeSharecode('A'.repeat(33)) === ''],
  ['归一化-符号非法', (m) => m.normalizeSharecode('bad-code!') === ''],
  ['归一化-null不抛错', (m) => m.normalizeSharecode(null) === ''],
  ['归一化-中文非法', (m) => m.normalizeSharecode('分享码') === ''],
  ['正则-合法码命中', (m) => m.SHARECODE_RE.test(CODE) === true],
  ['正则-5位不命中', (m) => m.SHARECODE_RE.test('SHORT') === false],
  ['拼接-legacy基址追加', (m) => m.liveUrlWithCode(LEGACY, CODE) === FULL],
  ['拼接-大小写归一', (m) => m.liveUrlWithCode(LEGACY, 'fe36iiuced') === FULL],
  ['拼接-已有query保留', (m) => m.liveUrlWithCode('https://x.test/?a=1', 'abc123') === 'https://x.test/?a=1&sharecode=ABC123'],
  ['拼接-已有sharecode覆盖', (m) => m.liveUrlWithCode('https://x.test/?sharecode=OLD', CODE) === 'https://x.test/?sharecode=FE36IIUCED'],
  ['拼接-非法码回退', (m) => m.liveUrlWithCode(LEGACY, 'SHORT') === LEGACY],
  ['拼接-坏基址不抛错', (m) => m.liveUrlWithCode('not a url', CODE) === 'not a url'],
  ['需码判定-旧沙箱真', (m) => m.baseNeedsSharecode(LEGACY) === true],
  ['需码判定-Pages假', (m) => m.baseNeedsSharecode(BASE) === false],
  ['需码判定-坏基址假', (m) => m.baseNeedsSharecode('not a url') === false],
  ['优先级-命令行最高且不追加码', (m) => m.resolveLiveUrl({ argvUrl: LOCAL, envUrl: 'https://e.test/', sharecode: CODE }) === LOCAL],
  ['优先级-LIVE_URL次高且不追加码', (m) => m.resolveLiveUrl({ envUrl: 'https://e.test/?x=1', sharecode: CODE }) === 'https://e.test/?x=1'],
  ['优先级-默认Pages不追加分享码', (m) => m.resolveLiveUrl({ sharecode: CODE }) === BASE],
  ['优先级-旧沙箱基址才携带分享码', (m) => m.resolveLiveUrl({ sharecode: CODE, base: LEGACY }) === FULL],
  ['优先级-其它自定义基址不追加码', (m) => m.resolveLiveUrl({ sharecode: CODE, base: 'https://custom.test/' }) === 'https://custom.test/'],
  ['优先级-全空回退Pages基址', (m) => m.resolveLiveUrl({}) === BASE],
  ['本地判定-127真', (m) => m.isLocalUrl(LOCAL) === true],
  ['本地判定-localhost真', (m) => m.isLocalUrl('http://localhost:5173/') === true],
  ['本地判定-线上假', (m) => m.isLocalUrl(BASE) === false],
  ['本地判定-带码线上仍假', (m) => m.isLocalUrl(FULL) === false],
];

/**
 * 同一判据主体:rules 可注入(恒空 / 恒真),mod 可注入(真实 / 变异模块)。
 * 返回违规标签数组 —— 空数组表示"该实现通过判据"。
 */
function verdict(mod, rules = RULES, alwaysPass = false) {
  const bad = [];
  for (const [tag, check] of rules) {
    let good;
    try {
      good = alwaysPass ? true : check(mod);
    } catch {
      good = false; // 变异模块抛错也算违规,不让守卫自身崩溃
    }
    if (!good) bad.push(tag);
  }
  return bad;
}

// ── ① 真实模块:判据须全绿 ────────────────────────────────────────────────
const real = { LIVE_BASE, LEGACY_SHARE_BASE, SHARECODE_RE, normalizeSharecode, liveUrlWithCode, resolveLiveUrl, isLocalUrl, baseNeedsSharecode };
const realBad = verdict(real);
ok('真实模块-判据零违规', realBad.length === 0);
if (realBad.length) failures.push('真实模块违规项: ' + realBad.join(' / '));
ok('判据集规模≥24', RULES.length >= 24);
ok('基址常量与独立字面量一致(默认=GitHub Pages)', LIVE_BASE === BASE);
ok('旧沙箱基址常量与独立字面量一致', LEGACY_SHARE_BASE === LEGACY);
ok('分享码相对路径指向 docs', SHARECODE_REL === '../docs/live-sharecode.txt');

// 逐条等价性:同一判据集逐规则跑,便于定位失败标签(不替代③的变异注入)
for (const [tag, check] of RULES) ok('逐条·' + tag, check(real) === true);

// ── ② 内存变异副本 → data: URL 动态加载 → 同一 verdict 重跑 ──────────────
const SOURCE = readFileSync(new URL('./live-sharecode.mjs', import.meta.url), 'utf8');
const MUTATIONS = [
  {
    name: '正则放宽(取消长度与字符约束)',
    from: '/^[A-Z0-9]{6,32}$/',
    to: '/^.*$/',
    marker: 'const SHARECODE_RE = /^.*$/',
    min: 4,
  },
  {
    name: '归一化恒空(模拟缺码回退)',
    from: 'return SHARECODE_RE.test(code) ? code : \'\';',
    to: 'return \'\';',
    marker: "  return '';",
    min: 6,
  },
  {
    name: '需码判定恒假(旧沙箱基址漏带分享码=平台假失败根因)',
    from: "return new URL(base).hostname.endsWith('.workbuddy.host');",
    to: 'return false;',
    marker: 'return false;',
    min: 2,
  },
  {
    name: '需码判定恒真(Pages 基址被脏加分享码)',
    from: "return new URL(base).hostname.endsWith('.workbuddy.host');",
    to: 'return true;',
    marker: 'return true;',
    min: 4,
  },
  {
    name: '分享码写错(拼接注入错误值)',
    from: "u.searchParams.set('sharecode', normalized);",
    to: "u.searchParams.set('sharecode', 'BADCODE');",
    marker: "'BADCODE'",
    min: 4,
  },
];

const mutants = [];
for (const mut of MUTATIONS) {
  ok('变异有效性·' + mut.name + '·原文含锚点', SOURCE.includes(mut.from));
  const text = SOURCE.replace(mut.from, mut.to);
  ok('变异有效性·' + mut.name + '·替换已发生', text !== SOURCE && text.includes(mut.marker));
  const url = 'data:text/javascript;base64,' + Buffer.from(text, 'utf8').toString('base64');
  // eslint-disable-next-line no-await-in-loop
  const mod = await import(url);
  const bad = verdict(mod);
  ok('变异被检出·' + mut.name + '·≥' + mut.min + '条', bad.length >= mut.min);
  ok('变异违规集合非空·' + mut.name, bad.length > 0);
  mutants.push({ name: mut.name, mod, bad });
}

// 归因排他:不同变异的违规标签集合不得完全相同(防"任何改动都触发同一条"式假守卫)
for (let i = 0; i < mutants.length; i += 1) {
  for (let j = i + 1; j < mutants.length; j += 1) {
    const a = mutants[i].bad.slice().sort().join('|');
    const b = mutants[j].bad.slice().sort().join('|');
    ok('归因排他·' + mutants[i].name + ' ≠ ' + mutants[j].name, a !== b);
  }
}

// ── ③ 反向自证锁:恒空 / 恒真判据注入同一 verdict 必须对坏实现放行 ────────
const rootMutant = mutants[2].mod; // 「需码判定恒假」(旧沙箱基址漏带分享码,平台假失败根因)
ok('反向自证·恒空判据放行坏实现', verdict(rootMutant, []).length === 0);
ok('反向自证·恒真判据放行坏实现', verdict(rootMutant, RULES, true).length === 0);
ok('反向自证·真实判据不放行坏实现', verdict(rootMutant).length >= 2);
ok('反向自证·恒空判据对真实模块亦放行', verdict(real, []).length === 0);
ok('反向自证·恒真判据对真实模块亦放行', verdict(real, RULES, true).length === 0);
ok('反向自证·真实判据对真实模块零违规', verdict(real).length === 0);

// ── ④ 文档-接线防漂移 ────────────────────────────────────────────────────
const SHARE_FILE = readFileSync(new URL('../docs/live-sharecode.txt', import.meta.url), 'utf8');
const parsed = normalizeSharecode(SHARE_FILE);
ok('分享码文件-解析结果非空', parsed.length > 0);
ok('分享码文件-形态合法', SHARECODE_RE.test(parsed));
ok('分享码文件-含维护注释', SHARE_FILE.includes('#'));
ok('分享码文件-首非注释行即分享码', SHARE_FILE.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'))[0].trim().toUpperCase() === parsed);
// 换码可证伪:按「首个非注释行」定位数据行再替换(不能用全文 replace —— 注释行里的
//   示例链接也含码,盲目替换会命中注释、造成探针采样器缺陷污染归因)。
const ALT = 'AB12CD34EF';
const lines = SHARE_FILE.split(/\r?\n/);
const dataIdx = lines.findIndex((l) => l.trim() && !l.trim().startsWith('#'));
ok('分享码文件-存在唯一数据行定位', dataIdx >= 0);
const altLines = lines.slice();
altLines[dataIdx] = ALT;
ok('分享码文件-换码后可解析(防硬编码期望)', normalizeSharecode(altLines.join('\n')) === ALT);
// 注释行里的示例码不参与解析:只改注释、数据行保持原码,结果须不变
const commentIdx = lines.findIndex((l) => l.trim().startsWith('#') && l.includes(parsed));
ok('分享码文件-注释行含示例码', commentIdx >= 0);
const commentLines = lines.slice();
commentLines[commentIdx] = commentLines[commentIdx].replace(parsed, ALT);
ok('分享码文件-注释不参与解析', normalizeSharecode(commentLines.join('\n')) === parsed);

const VERIFY = readFileSync(new URL('./verify-live.mjs', import.meta.url), 'utf8');
ok('接线-import 解析模块', VERIFY.includes("from './live-sharecode.mjs'"));
ok('接线-调用 resolveLiveUrl', /const URL_ARG = resolveLiveUrl\(/.test(VERIFY));
ok('接线-调用 isLocalUrl', /const isLocal = isLocalUrl\(/.test(VERIFY));
ok('接线-读取分享码文件', /sharecodeFromFile\(\)/.test(VERIFY) && /readFileSync\(new URL\(SHARECODE_REL/.test(VERIFY));
ok('接线-支持 LIVE_URL 覆盖', VERIFY.includes('process.env.LIVE_URL'));
ok('接线-支持 LIVE_SHARECODE 覆盖', VERIFY.includes('process.env.LIVE_SHARECODE'));
ok('接线-不再硬编码裸域名默认值', !/process\.argv\[2\]\s*\|\|\s*'https:\/\/glass-factory-twin/.test(VERIFY));
ok('接线-错误页守卫(防 bootGone 假通过)', VERIFY.includes('链接不完整') && VERIFY.includes('链接缺少必要信息'));
const checksBlock = VERIFY.match(/const checks = \[([\s\S]*?)\n\];/);
const checkLines = checksBlock ? checksBlock[1].split('\n').filter((l) => /^\s*\[/.test(l)) : [];
ok('接线-判据仍为 5 条(未放宽或漏项)', checkLines.length === 5);

// ── 汇总 ──────────────────────────────────────────────────────────────────
console.log('test-live-sharecode · ' + pass + ' 通过 / ' + failures.length + ' 失败');
if (failures.length) {
  failures.forEach((f) => console.log('  ✗ ' + f));
  process.exit(1);
}
console.log('  变异注入 ' + MUTATIONS.length + ' 类 · 反向自证 4 项 · 判据集 ' + RULES.length + ' 条');
process.exit(0);
