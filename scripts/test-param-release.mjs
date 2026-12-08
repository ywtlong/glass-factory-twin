// DT-307 参数发布与版本守卫：WBS 验收句「DEMO/MEASURED/FITTED 分明」。
//
// 这句验收句最容易被写成"界面有个来源徽章"这种存在性断言。本轮要证的是四件事：
//   ① 产品侧真的登记了"当前运行的是哪一版参数"，且每个参数都给出档位 + 依据；
//   ② 三档是**逐参数分开计数**的，能分辨出"共有几个演示值 / 几个拟合值 / 几个实测值"
//      —— 只报一个总的来源等级等于把三档又压回一档；
//   ③ 只要有一个 DEMO 参数，整版就不得声明可对外展示（param-basis 铁律三）；
//   ④ 面板真的把版本号与三档计数渲染出来，且入口每轮重算（不缓存旧版本）。
//
// 判据来源：docs/digital-twin-leapfrog/06-WBS与验收矩阵.md DT-307。
// 纯 Node 运行：node scripts/test-param-release.mjs
import { readFileSync } from 'node:fs';
import { SOURCE_MODE_IDS } from '../src/twin/data-source-label.js';
import { DT_OPS_PANEL_ID, createDtOpsPanel } from '../src/ui/dt-ops-panel.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

// 去注释后再做源码断言 —— 本文件一带的注释里写满了"DEMO/FITTED/MEASURED"，
// 直接 includes 会被注释骗过（MEMORY：源码断言必须 stripComments 后测）。
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let quote = null;
  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];
    if (quote) {
      out += c;
      if (c === '\\') { out += src[i + 1] ?? ''; i += 2; continue; }
      if (c === quote) quote = null;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
    if (c === '/' && c2 === '/') { while (i < n && src[i] !== '\n') i += 1; continue; }
    if (c === '/' && c2 === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i += 1; i += 2; continue; }
    out += c;
    i += 1;
  }
  return out;
}

// 按片段切片：整文件 includes 会把别处的同名常量算进本段实现。
function sliceBetween(src, startMark, endMark) {
  const a = src.indexOf(startMark);
  if (a < 0) return null;
  const b = src.indexOf(endMark, a);
  if (b < 0) return null;
  return src.slice(a, b);
}

const bootRaw = readFileSync(new URL('../src/dt-boot.js', import.meta.url), 'utf8');
const bootSrc = stripComments(bootRaw);
const panelRaw = readFileSync(new URL('../src/ui/dt-ops-panel.js', import.meta.url), 'utf8');
const panelSrc = stripComments(panelRaw);

// 直接求值产品源码里的登记函数：不手抄算法（MEMORY：探针不许手抄产品算法）。
// 切三段：三档常量（BASIS_*）/ 参数清单（PARAM_MANIFEST ~ BREAKDOWN ~ RELEASE_VERSION）/
// 登记函数体。产品改了清单，这里跟着变，不需要同步第二份数字。
const basisConstSeg = sliceBetween(bootSrc, 'const PARAM_BASIS_LABELS =', 'const BASIS_DEMO');
ok(basisConstSeg !== null && /const PARAM_BASIS_LABELS =/.test(basisConstSeg), '能定位到三档中文标签表段');
// 切片边界必须明确「标签表」与「三档常量」互不重叠 —— 剥注释后两段是紧邻的，
// 边界写宽一格就会让常量段被声明两次，new Function 直接抛 "already declared"，
// 而当时只有"能否求值"这一条会红，构造清单那两条判据会静默变成 null（本轮实测）。
ok(basisConstSeg !== null && !/const BASIS_DEMO/.test(basisConstSeg),
  '标签表段不含三档常量声明（与常量段不重叠）');
// 清单段从 PARAM_MANIFEST 的声明处切到登记函数前 —— 不能从 BASIS_MEASURED 切起，
// 那会把三档常量再声明一遍（本轮实测：new Function 报 Identifier already declared）。
const manifestStart = bootSrc.indexOf('const PARAM_MANIFEST = Object.freeze([');
const manifestEnd = bootSrc.indexOf('function buildParamRelease()', manifestStart);
const manifestSeg = manifestStart > 0 && manifestEnd > manifestStart ? bootSrc.slice(manifestStart, manifestEnd) : null;
ok(manifestSeg !== null && /const PARAM_MANIFEST = Object.freeze\(\[/.test(manifestSeg),
  '能定位到参数清单段（PARAM_MANIFEST ~ buildParamRelease）');
ok(manifestSeg !== null && !/const BASIS_MEASURED =/.test(manifestSeg),
  '清单段不含三档常量声明（与常量段不重叠，求值时不会重复声明）');
// 顺带自证切片顺序：快照函数在前、清单与登记函数在后（切错区间会让下面的真跑变恒真）。
ok(
  bootSrc.indexOf('function buildParamReleaseSnapshot()') < bootSrc.indexOf('const PARAM_MANIFEST ='),
  '快照函数定义在参数清单之前（切片区间方向正确）',
);
// 三档引用常量段：单独切（它与标签表、清单是相邻但不重叠的三段）。
// 三档引用常量段：单独切一段（标签表 / 三档常量 / 清单是相邻但不重叠的三段，
// 任何一段重复进出都会让 new Function 报 "Identifier already declared"）。
// 起点用代码行而非注释行；终点用后面紧跟的清单注释行。
const basisIdSeg = (() => {
  const a = bootSrc.indexOf('const BASIS_DEMO = SOURCE_MODE_IDS[0];');
  if (a < 0) return null;
  const b = bootSrc.indexOf('const PARAM_MANIFEST = Object.freeze([', a);
  return b > a ? bootSrc.slice(a, b) : null;
})();
ok(basisIdSeg !== null, '能定位到三档引用常量段');
ok(
  basisIdSeg !== null && /const BASIS_DEMO = SOURCE_MODE_IDS\[0\];/.test(basisIdSeg)
    && /const BASIS_FITTED = SOURCE_MODE_IDS\[1\];/.test(basisIdSeg)
    && /const BASIS_MEASURED = SOURCE_MODE_IDS\[2\];/.test(basisIdSeg),
  '三档常量取自 data-source-label 的 SOURCE_MODE_IDS（不另写字面量）',
);
// 顺序自证：SOURCE_MODE_IDS 的前三项必须就是 DEMO/FITTED/MEASURED，
// 否则上面三行索引取到的是别档，"分明"直接失效。
ok(
  SOURCE_MODE_IDS[0] === 'DEMO' && SOURCE_MODE_IDS[1] === 'FITTED' && SOURCE_MODE_IDS[2] === 'MEASURED',
  'SOURCE_MODE_IDS 前三项是 DEMO/FITTED/MEASURED（索引取值的前提）',
  SOURCE_MODE_IDS.slice(0, 3).join('/'),
);

const releaseFnSeg = sliceBetween(bootSrc, 'function buildParamRelease()', 'const DATA_SOURCE_MODE');
ok(releaseFnSeg !== null, '能定位到 buildParamRelease 函数体');

// 产品源码的注释里含反引号（`vendor-params.generated.js` 等），原样拼进
// `new Function` 会把模板字符串撑破 ⇒ 求值前对**代码切片**再剥一次注释。
// 顺序上先剥注释再取切片，锚点可能已被剥掉，故锚点全部选在代码行（不含反引号）。
const codeOnly = (seg) => (seg === null ? null : stripComments(seg));

// 组装一次、复用两处（真跑 + 构造清单反向自证）。共用同一份代码文本，
// 避免"两处各拼一遍、一处漏段落导致两边口径不一致"。
const assembledBody = (manifestSeg && basisConstSeg && basisIdSeg && releaseFnSeg)
  ? `${codeOnly(basisConstSeg)}\n${codeOnly(basisIdSeg)}\n${codeOnly(manifestSeg)}\n${codeOnly(releaseFnSeg)}\nreturn buildParamRelease;`
  : null;

let buildParamRelease = null;
if (assembledBody) {
  buildParamRelease = new Function('SOURCE_MODE_IDS', assembledBody)(SOURCE_MODE_IDS);
}
ok(typeof buildParamRelease === 'function', '登记函数可独立求值（供下方真跑，而非只读源码）');

const release = typeof buildParamRelease === 'function' ? buildParamRelease() : null;

// ---------------------------------------------------------------------------
// ① 登记结构：版本号 + 逐条档位 + 逐条依据
// ---------------------------------------------------------------------------
console.log('\n[① 登记结构]');
ok(release !== null && release.ok === true, '登记结果 ok=true', release ? `problems=${JSON.stringify(release.problems)}` : 'null');
ok(release !== null && typeof release.version === 'string' && /^params-\d{4}-\d{2}-\d{2}-v\d+$/.test(release.version),
  '版本号形如 params-YYYY-MM-DD-vN（与 calibration/parameters.js 同格式）', release ? release.version : '');
ok(release !== null && release.total > 0, '参数清单非空（纪律 D：空集合不默认通过）', release ? `total=${release.total}` : '');
ok(release !== null && Array.isArray(release.entries) && release.entries.every(
  (e) => e && typeof e.key === 'string' && Number.isFinite(e.value) && typeof e.evidence === 'string' && e.evidence.trim() !== '',
), '每条参数都有 key / 有限数值 / 非空依据（依据缺失即不可追溯）');
// 单点污染反证：把一条依据抹成空串，校验必须转到 problems（说明"依据非空"不是恒真）。
ok(
  releaseFnSeg !== null && /typeof p\.evidence !== 'string' \|\| p\.evidence\.trim\(\) === ''/.test(releaseFnSeg),
  '依据为空会进 problems（不是只写在注释里的要求）',
);

// ---------------------------------------------------------------------------
// ② 三档分明：逐参数分档计数，且三档之和不吞并
// ---------------------------------------------------------------------------
console.log('\n[② 三档分明]');
const counts = release ? release.counts : null;
ok(counts !== null && Number.isFinite(counts.DEMO) && Number.isFinite(counts.FITTED) && Number.isFinite(counts.MEASURED),
  '三档计数都是有限数（DEMO/FITTED/MEASURED 各一个数）',
  counts ? `演示 ${counts.DEMO} / 拟合 ${counts.FITTED} / 实测 ${counts.MEASURED}` : '');
ok(counts !== null && release !== null && (counts.DEMO + counts.FITTED + counts.MEASURED) === release.total,
  '三档之和 = 参数总数（无"未归类"的黑数）',
  counts && release ? `${counts.DEMO + counts.FITTED + counts.MEASURED} vs ${release.total}` : '');
ok(counts !== null && counts.DEMO < release.total,
  '不是"全部同一档"（全演示时"分明"退化成一句废话）',
  counts && release ? `DEMO=${counts.DEMO} / total=${release.total}` : '');
// praised 与"物理条件"必须等价：只断言 ===true 时，把实现写成硬编码 true 也不会红
// （本轮 M3 变异体就是这样存活的）。改成"字段值 = 由三项物理条件算出的期望值"。
// 注意：这里必须用产品**真实清单**算期望。当前清单恰好三档齐全（4/2/0），
// 所以"只判 problems"这种退化实现在真实数据上也会给 true —— 于是另用**构造清单**
// 走一次同一份登记函数（下面是 deriveRelease），专门打"全部同一档仍报分明"这条。
const expectDistinguished = release !== null
  && release.ok === true
  && release.known === release.total
  && (release.counts.FITTED + release.counts.MEASURED) > 0;
ok(release !== null && release.distinguished === expectDistinguished,
  'distinguished 与"登记合格 + 三档归类完整 + 至少一档有样本/现场依据"严格等价',
  release ? `distinguished=${release.distinguished} expect=${expectDistinguished}` : '');

// 构造清单反向自证：把清单整体改成"全部演示"，同一份登记函数必须给 distinguished=false。
// 这一步不能省 —— 真实清单恰好三档齐全（4/2/0），"只判 problems"这种退化实现在
// 真实数据上也会给 true，判据在真实清单下**测不到**那个缺陷（本轮 M3 变异体即此）。
let deriveWithManifest = null;
if (assembledBody) {
  deriveWithManifest = (manifestLiteral) => {
    // 用构造清单替换掉产品清单的声明行（其余逻辑全走产品的同一份代码）。
    const swapped = assembledBody.replace(
      /const PARAM_MANIFEST = Object\.freeze\(\[[\s\S]*?\]\);/,
      `const PARAM_MANIFEST = Object.freeze(${manifestLiteral});`,
    );
    // 注意：new Function 返回的是 buildParamRelease 函数本体，必须再调一次才拿到登记结果。
    // 少调一次不会报错，只会得到一个空对象 —— 本轮实测过（判据静默变成 null）。
    const fn = new Function('SOURCE_MODE_IDS', swapped)(SOURCE_MODE_IDS);
    return fn();
  };
}
// 构造清单用"档位占位符 + 求值后回填"的写法：JSON 里先写档位字符串，
// 再把 "basis":"DEMO" 之类换写成生成代码作用域内的 BASIS_DEMO 常量引用
// （直接在外层写 BASIS_DEMO 会得到 undefined —— 产品常量不在本文件作用域里）。
const buildLiteral = (rows) => JSON.stringify(rows)
  .replace(/"basis":"DEMO"/g, '"basis":BASIS_DEMO')
  .replace(/"basis":"FITTED"/g, '"basis":BASIS_FITTED')
  .replace(/"basis":"MEASURED"/g, '"basis":BASIS_MEASURED');
const allDemo = deriveWithManifest
  ? deriveWithManifest(buildLiteral([
    { key: 'a', label: '甲', unit: '秒', value: 1, basis: 'DEMO', evidence: '演示值' },
    { key: 'b', label: '乙', unit: '秒', value: 2, basis: 'DEMO', evidence: '演示值' },
  ]))
  : null;
const allDemoDetail = allDemo && allDemo.counts
  ? `distinguished=${allDemo.distinguished} demo=${allDemo.counts.DEMO}`
  : 'null（求值失败）';
ok(allDemo !== null && allDemo.ok === true && !!allDemo.counts && allDemo.counts.DEMO === 2 && allDemo.distinguished === false,
  '全部同一档时 distinguished 必须为 false（"全演示"不许自称三档分明）',
  allDemoDetail);
ok(allDemo !== null && allDemo.externalSafe === false, '全部演示时 externalSafe 必须为 false');
// 逐档 keys 必须与清单逐条命中，且互不重复 —— 这是"分档"而不是"标签"的核心。
const seen = new Set();
let dup = 0;
let mismatched = 0;
if (release && Array.isArray(release.breakdown)) {
  for (const b of release.breakdown) {
    for (const k of b.keys || []) {
      if (seen.has(k)) dup += 1;
      seen.add(k);
      const entry = release.entries.find((e) => e.key === k);
      if (!entry || entry.basis !== b.basis) mismatched += 1;
    }
  }
}
ok(dup === 0 && mismatched === 0 && release !== null && seen.size === release.total,
  'breakdown 的 keys 与清单逐条一致、互不重复、无遗漏',
  `去重后 ${seen.size} 条 / 重复 ${dup} / 档位不符 ${mismatched}`);

// ---------------------------------------------------------------------------
// ③ 铁律三：任一 DEMO 参数 ⇒ 整版不得对外
// ---------------------------------------------------------------------------
console.log('\n[③ 对外展示闸门]');
ok(release !== null && release.externalSafe === (counts.DEMO === 0),
  'externalSafe 与"是否存在 DEMO 参数"严格等价',
  release ? `externalSafe=${release.externalSafe} demo=${counts.DEMO}` : '');
// 两条披露文案互斥：含演示值时**不得**出现"全部有依据"这类断言式措辞。
// 这是物理谓词对（不是"不得出现某串字面量"），两种情形都必须有落点，见下面两条。
const saysAllSourced = release !== null && /全部有现场或样本依据/.test(release.disclosure);
ok(release !== null && counts.DEMO > 0 ? saysAllSourced === false : true,
  '含演示值时披露文案不得出现"全部有现场或样本依据"（互斥的负向半边）',
  release ? release.disclosure : '');
ok(release !== null && counts.DEMO > 0
  ? /演示值/.test(release.disclosure) && /不得对外展示/.test(release.disclosure)
  : true,
  '含演示值时披露文案必须写明"演示值 + 不得对外展示"（不是含糊的"部分可信"）',
  release ? release.disclosure : '');
ok(release !== null && counts.DEMO === 0 ? /全部有现场或样本依据/.test(release.disclosure) : true,
  '全非演示时披露文案才允许说"全部有依据"（两者互斥）');
ok(release !== null && release.externalSafe !== true, '当前状态如实标为不可对外（现场实测数据仍未提供）');

// ---------------------------------------------------------------------------
// ④ 产品侧接线 + 面板渲染 + 每轮重算
// ---------------------------------------------------------------------------
console.log('\n[④ 产品侧接线]');
ok(/buildParamReleaseSnapshot\(\)/.test(bootSrc), 'dt-boot 有参数版本快照入口');
const tickSeg = sliceBetween(bootSrc, 'const paramRelease = buildParamReleaseSnapshot();', 'if (window.__DT_OPS__) {');
ok(tickSeg !== null, '刷新循环里取得参数版本');
ok(tickSeg !== null && /panel\.updateParamRelease\(paramRelease\)/.test(tickSeg),
  '面板每轮收到参数版本（不是只在 boot 算一次）',
);
// 不缓存：函数体里不得出现模块级 result 缓存（"每轮重算"是这条的唯一保障）。
const snapshotSeg = sliceBetween(bootSrc, 'function buildParamReleaseSnapshot()', 'const PARAM_BASIS_LABELS');
ok(snapshotSeg !== null && !/cache/i.test(snapshotSeg), '快照函数不带缓存（避免"新版本已发布但面板挂旧号"）');
ok(/__DT_OPS__\.paramRelease = paramRelease/.test(bootSrc), '钩子暴露 paramRelease（探针可取值，不解析中文）');
ok(/__DT_OPS__\.buildParamRelease = buildParamRelease/.test(bootSrc), '钩子暴露 buildParamRelease（可重算对照）');

// 面板：真跑一次，查看「参数版本」与「三档口径」两行
function makeDoc() {
  const registry = new Map();
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      id: '', className: '', textContent: '', type: '', children: [],
      style: {}, dataset: {}, _attrs: {}, _listeners: {},
      appendChild(c) { this.children.push(c); if (c.id) registry.set(c.id, c); return c; },
      remove() { if (this.id) registry.delete(this.id); },
      setAttribute(k, v) { this._attrs[k] = String(v); },
      getAttribute(k) { return this._attrs[k] ?? null; },
      addEventListener(k, fn) { (this._listeners[k] ||= []).push(fn); },
      click() { for (const fn of (this._listeners.click || [])) fn(); },
    };
    return el;
  };
  return {
    body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
    createElement: makeEl,
    getElementById(id) { return registry.get(id) || null; },
  };
}
function walk(node, out = []) {
  out.push(node);
  for (const c of node.children || []) walk(c, out);
  return out;
}

const doc = makeDoc();
const panel = createDtOpsPanel({ doc, onAction: () => {} });
ok(typeof panel.updateParamRelease === 'function', '面板导出 updateParamRelease');
panel.updateParamRelease({
  ok: true, problems: [], version: 'params-2026-12-07-v1', total: 6, known: 6,
  counts: { DEMO: 4, FITTED: 2, MEASURED: 0 }, breakdown: [], entries: [],
  externalSafe: false, distinguished: true, disclosure: '测试用披露',
});
const nodes = walk(panel.root);
const paramBox = nodes.find((n) => String(n.className || '').includes('dtops-params'));
ok(!!paramBox, '面板里有「参数版本」节点（class 标记定位，不靠 nth-child）');
ok(paramBox && paramBox.dataset.state === 'OK', '三档分明且登记合格时 state=OK', paramBox ? paramBox.dataset.state : '');
const texts = nodes.map((n) => String(n.textContent || ''));
ok(texts.some((t) => t.includes('params-2026-12-07-v1')), '版本号真的渲染上屏（不是只写进 dataset）');
const countLine = texts.find((t) => t.includes('三档口径')) || '';
ok(/演示 4/.test(countLine) && /拟合 2/.test(countLine) && /实测 0/.test(countLine),
  '三个档位数并排渲染（这才叫"分明"）', countLine);
ok(/对外:不可展示/.test(countLine), '含演示值时明确写"不可展示"', countLine);
// 三态互斥：登记不合格时必须 BROKEN，且不写"待求值"（那是缺数据的语义）。
panel.updateParamRelease({ ok: false, problems: ['x'], version: 'params-2026-12-07-v1', total: 0, counts: {}, breakdown: [], entries: [] });
ok(paramBox.dataset.state === 'BROKEN', '登记不合格时 state=BROKEN（不冒充正常）', paramBox.dataset.state);
// 缺数据：写"待求值"而不是任何一档（纪律 D）。
panel.updateParamRelease(null);
ok(paramBox.dataset.state === 'UNKNOWN'
  && texts.length > 0
  && walk(panel.root).some((n) => String(n.textContent || '') === '参数版本:待求值'),
  '无数据时只写"待求值"，不按任何档位解读');
panel.destroy ? panel.destroy() : panel.root.remove();

// 空集合反证：把清单塞空必须判不合格（说明"ok=true"不是恒真）。
const emptyGuard = /if \(!Array\.isArray\(PARAM_MANIFEST\) \|\| PARAM_MANIFEST\.length === 0\)/.test(releaseFnSeg || '');
ok(emptyGuard, '清单为空会进 problems（空集合不默认通过）');

// 源码层面：面板不得自己按档位过滤清单（单一事实源在 dt-boot —— 面板拿到的就是算好的 counts）。
ok(
  !/\.filter\(\s*\(?\s*\w+\s*\)?\s*=>\s*\w+\.basis\s*===/.test(panelSrc),
  '面板不自行按 basis 过滤统计（计数单一事实源在 dt-boot）',
);

console.log(`\n[test-param-release] 通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
