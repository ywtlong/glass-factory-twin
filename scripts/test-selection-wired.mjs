// U-20 链路末端贯通守卫（第 2 批）：selection.js / selection-panel.js 真的接进了产品。
//
// 为什么需要这个守卫（一句话）：这两个模块此前在产品侧**引用 0 次** —— 逻辑写完了、测试过了、
//   面板也写好了，但产品运行时一行都不走（`src/twin/envelope.js` 只被 `selection.js` 引用，
//   整个 subtree 是封闭孤岛）。这与上一轮 `tempo.js` 那条链是同一类缺陷。
//
// 守卫要抓的四类退化：
//   ① **写了但没加载**：index.html 里没有 sel-boot 的 module script；
//   ② **加载了但没用**：sel-boot 没 import 那两个模块，或 import 了却自己复制一份实现；
//   ③ **面板无出处**：渲染出来的表没有任何"厂商样本 / 非现场实测"披露，读表人默认当成实测；
//   ④ **数据编造**：面板上的机型不在 vendor-params.generated.js 里，或数字被写死。
//
// 判据设计：每条正向断言都配一个变异体（故意做坏的世界），证明断言不是恒真的。
//   变异体不落在取值域内就等于没测（本项目纪律，见 test-ig-lam-tempo.mjs）。
//
// 纯 node 直跑：`node scripts/test-selection-wired.mjs`，退出码即权威。
import { readFileSync } from 'node:fs';
import {
  compareEquipment,
  knownCategories,
} from '../src/twin/selection.js';
import {
  SOURCE_DISCLOSURE_FALLBACK,
  createSelectionPanel,
  panelHtml,
} from '../src/ui/selection-panel.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';
import {
  SEL_BAR_ID,
  buildSelectionModel,
  buildSourceDisclosure,
  datasetStats,
  launcherCss,
  selectionApi,
  selectionPanelApi,
} from '../src/sel-boot.js';

let ok = 0;
let fail = 0;
const log = [];
const section = (name) => log.push(`\n# ${name}`);
function assert(cond, msg) {
  if (cond) ok += 1;
  else {
    fail += 1;
    log.push(`  ✗ ${msg}`);
  }
}

const ROOT = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');
const readOrEmpty = (rel) => {
  try {
    return read(rel);
  } catch {
    return '';
  }
};

const indexHtml = readOrEmpty('index.html');
const bootSrc = readOrEmpty('src/sel-boot.js');

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// module script 判定：必须同时有 type="module" 与 src="<路径>"（缺 type 或 src 改名都不算）
const moduleScriptRe = (src) => new RegExp(`<script[^>]*type="module"[^>]*src="${esc(src)}"[^>]*>`);
const dropLineContaining = (text, needle) => text.split('\n').filter((line) => !line.includes(needle)).join('\n');

const REAL_IDS = new Set((VENDOR_PARAMS.equipment || []).map((e) => e.equipmentId));

// ---------------------------------------------------------------------------
section('⓪ 前置：node 无 DOM，sel-boot 顶层零 DOM 副作用（否则静态审计无从谈起）');
{
  assert(typeof globalThis.document === 'undefined', '测试环境确实没有 document');
  assert(typeof globalThis.window === 'undefined', '测试环境确实没有 window');
  assert(typeof buildSelectionModel === 'function', 'sel-boot 在 node 里可 import 且导出 buildSelectionModel');
  assert(typeof selectionApi.compareEquipment === 'function', 'sel-boot 导出 selectionApi（供身份断言）');
  assert(createSelectionPanel({}) === null, '无 DOM 时 createSelectionPanel 返回 null（不是抛错）');
}

// ---------------------------------------------------------------------------
section('① compareEquipment 对真实品类返回非空 ranked（锚的是数据集，不是自证）');
{
  const real = buildSelectionModel('钢化炉');
  // 判据：非空 + 每一个 equipmentId 都在真实数据集里（编造的机型一律抓）
  const guardRankedReal = (view) =>
    !!view
    && Array.isArray(view.ranked)
    && view.ranked.length > 0
    && view.ranked.every((e) => e && REAL_IDS.has(e.equipmentId));

  assert(guardRankedReal(real), `钢化炉 ranked 非空且全部命中真实机型（实际 ${real.ranked.length} 条）`);

  // 数量必须与数据集现算一致（不写死 39 / 41 这类数字）
  const expectedTotal = (VENDOR_PARAMS.equipment || []).filter((e) => e.category === '钢化炉').length;
  assert(expectedTotal > 0, `数据集里「钢化炉」确有记录（${expectedTotal} 条）—— 下面几条才有意义`);
  assert(real.summary.total === expectedTotal, `summary.total 与数据集现算一致（${real.summary.total} vs ${expectedTotal}）`);
  assert(
    real.ranked.length + real.excluded.length + real.unverified.length === real.summary.total,
    `ranked+excluded+unverified = total（${real.ranked.length}+${real.excluded.length}+${real.unverified.length} = ${real.summary.total}）`
  );

  // 分数不是常数（恒等分数说明打分没跑，或者被写死了）
  const scores = real.ranked.map((e) => e.score100).filter((s) => typeof s === 'number');
  assert(scores.length > 1 && new Set(scores).size > 1, `ranked 分数互异（${new Set(scores).size} 个不同值）`);

  // sel-boot 用的是真函数，不是自己复刻的一份
  const direct = compareEquipment({ category: '钢化炉' });
  assert(
    JSON.stringify(direct.ranked.map((e) => e.equipmentId)) === JSON.stringify(real.ranked.map((e) => e.equipmentId)),
    'sel-boot 的 model 与直接调用 compareEquipment 的排序逐项一致（同一次调用的真结果）'
  );

  // 已知品类集合从数据集派生（面板下拉框用它，不能手写清单）
  assert(knownCategories().includes('钢化炉'), 'knownCategories() 含「钢化炉」');
}

// ---------------------------------------------------------------------------
section('② index.html 真的加载了 sel-boot（防止"写了但没加载"）');
{
  assert(bootSrc.length > 500, `src/sel-boot.js 存在且非空（${bootSrc.length} 字节）`);
  assert(moduleScriptRe('/src/sel-boot.js').test(indexHtml), 'index.html 有 <script type="module" src="/src/sel-boot.js">');
  // 不破坏既有旁路入口与主入口
  assert(moduleScriptRe('/src/main.js').test(indexHtml), 'index.html 仍加载 /src/main.js（未动主入口）');
  assert(moduleScriptRe('/src/dt-boot.js').test(indexHtml), 'index.html 仍加载 /src/dt-boot.js（未动另一个旁路入口）');
  // 入口唯一性(2026-12-04):本 agent 曾自行加过一行 sel-boot,与 @SLOT 预置行重复,已删。
  //   重复引入虽被浏览器按 URL 去重,但"哪一行是生效入口"变得不可判定 —— 判在出现次数上。
  {
    const n = (indexHtml.match(/src="\/src\/sel-boot\.js"/g) || []).length;
    assert(n === 1, `sel-boot.js 在 index.html 中恰出现 1 次（实际 ${n} 次）`);
  }
}

// ---------------------------------------------------------------------------
section('③ sel-boot 真的 import 了 selection.js / selection-panel.js（防止"加载了但没用"）');
{
  const wiredToSelection = () => /from ['"]\.\/twin\/selection\.js['"]/.test(bootSrc);
  const wiredToPanel = () => /from ['"]\.\/ui\/selection-panel\.js['"]/.test(bootSrc);
  assert(wiredToSelection(), 'sel-boot 源码里 import 了 ./twin/selection.js');
  assert(wiredToPanel(), 'sel-boot 源码里 import 了 ./ui/selection-panel.js');

  // 身份断言：必须是同一个模块实例（自己复制一份实现会在这里露馅）
  assert(selectionApi.compareEquipment === compareEquipment, 'selectionApi.compareEquipment 就是 selection.js 的导出本体');
  assert(selectionApi.knownCategories === knownCategories, 'selectionApi.knownCategories 就是 selection.js 的导出本体');
  assert(selectionPanelApi.createSelectionPanel === createSelectionPanel, 'selectionPanelApi.createSelectionPanel 就是面板模块本体');
  assert(selectionPanelApi.panelHtml === panelHtml, 'selectionPanelApi.panelHtml 就是面板模块本体');

  // 行为断言：真数据走到了面板 HTML（不是只走到 model）
  const real = buildSelectionModel('钢化炉');
  const html = panelHtml(real);
  const rowCount = (html.match(/<tr class="sp-row" /g) || []).length;
  assert(rowCount === real.ranked.length, `面板渲染行数 = ranked 条数（${rowCount} vs ${real.ranked.length}）`);
  const htmlIds = Array.from(new Set(Array.from(html.matchAll(/data-equipment="([^"]+)"/g), (m) => m[1])));
  assert(
    htmlIds.length > 0 && htmlIds.every((id) => REAL_IDS.has(id)),
    `面板 HTML 里的机型 id 全部命中数据集（${htmlIds.length} 个唯一 id）`
  );
  assert(html.indexOf('undefined') < 0 && !/NaN/.test(html), '面板 HTML 不含 undefined / NaN');
}

// ---------------------------------------------------------------------------
section('④ 反向自证：把接线删掉的世界里，② / ③ 的判据必须变红（否则断言恒真）');
{
  // 世界 A：删掉 index.html 里那一行 script
  const noScript = dropLineContaining(indexHtml, '/src/sel-boot.js');
  assert(noScript !== indexHtml, '构造成功：确实从 index.html 删掉了一行（否则下面的反证无意义）');
  assert(!moduleScriptRe('/src/sel-boot.js').test(noScript), '删掉 script 行后 ② 的判据为 false（不是恒真）');
  // 世界 B：script 还在但指向别的文件（改名/改路径）。注意要全局替换：
  // 单次 replace 只会改到注释里的那一处，脚本标签还在 —— 那会让反证变成恒真。
  const renamed = indexHtml.replace(/\/src\/sel-boot\.js/g, '/src/sel-boot2.js');
  assert(renamed !== indexHtml, '构造成功：脚本路径确实被改名');
  assert(!moduleScriptRe('/src/sel-boot.js').test(renamed), '把脚本路径改名后 ② 的判据为 false');
  // 世界 C：完全无关的 html
  assert(!moduleScriptRe('/src/sel-boot.js').test('<html><body></body></html>'), '空 HTML 上 ② 的判据为 false');
  // 世界 D：src 里去掉 type="module"
  assert(
    !moduleScriptRe('/src/sel-boot.js').test('<script src="/src/sel-boot.js"></script>'),
    '去掉 type="module"（普通 script 会忽略 import 语法）后 ② 的判据为 false'
  );

  // 世界 E：把 sel-boot 里指向 selection.js 的 import 行删掉
  const noImport = dropLineContaining(bootSrc, "./twin/selection.js");
  assert(noImport !== bootSrc, '构造成功：确实删掉了 import 行');
  assert(!/from ['"]\.\/twin\/selection\.js['"]/.test(noImport), '删掉 import 行后 ③ 的文本判据为 false');
  const noPanelImport = dropLineContaining(bootSrc, "./ui/selection-panel.js");
  assert(!/from ['"]\.\/ui\/selection-panel\.js['"]/.test(noPanelImport), '删掉面板 import 行后 ③ 的面板判据为 false');
}

// ---------------------------------------------------------------------------
section('⑤ 面板必须披露来源口径（厂商样本 VENDOR ≠ 现场实测）');
{
  const real = buildSelectionModel('钢化炉');
  const html = panelHtml(real);
  const hasDisclosure = (text) =>
    typeof text === 'string' && text.includes('厂商样本（VENDOR 口径）') && text.includes('非现场实测');
  assert(hasDisclosure(html), '面板 HTML 出现「厂商样本（VENDOR 口径）」与「非现场实测」');
  assert(html.includes('sp-source'), '披露块有独立样式钩子（不是混在普通提示里）');

  const disclosure = buildSourceDisclosure();
  assert(disclosure.basis === 'VENDOR', `披露口径 = VENDOR（实际 ${disclosure.basis}）`);
  const stats = datasetStats();
  assert(
    disclosure.detail.includes(String(stats.records)),
    `披露里的机型条数 = 数据集现算（${stats.records} 条，不手写）`
  );
  assert(
    disclosure.detail.includes(String(stats.vendors)),
    `披露里的厂商数 = 数据集现算（${stats.vendors} 家）`
  );
  assert(stats.records === (VENDOR_PARAMS.equipment || []).length, `datasetStats.records 与数据集长度一致（${stats.records}）`);

  // fail-closed：不传披露也不能渲染出一张没出处的表
  assert(hasDisclosure(panelHtml({})), '空 model 也带披露（兜底 SOURCE_DISCLOSURE_FALLBACK 生效）');
  assert(
    SOURCE_DISCLOSURE_FALLBACK.label.includes('厂商样本') && SOURCE_DISCLOSURE_FALLBACK.label.includes('非现场实测'),
    '兜底文案本身也写明「厂商样本 / 非现场实测」'
  );

  // 变异体：把披露块从 HTML 里抠掉 → ⑤ 的判据必须红（证明 ⑤ 不是恒真）
  const stripDisclosure = (text) =>
    text.replace(/<div class="sp-source">.*?<\/div><div class="sp-source-detail">.*?<\/div>/, '');
  const stripped = stripDisclosure(html);
  assert(stripped !== html, '构造成功：确实从 HTML 里删掉了披露块');
  assert(!hasDisclosure(stripped), '变异体（删掉披露块）被 ⑤ 的判据抓出');
}

// ---------------------------------------------------------------------------
section('⑥ 变异体：把 compareEquipment 的返回改成空数组时，① 必须变红');
{
  const guardRankedReal = (view) =>
    !!view
    && Array.isArray(view.ranked)
    && view.ranked.length > 0
    && view.ranked.every((e) => e && REAL_IDS.has(e.equipmentId));

  const real = buildSelectionModel('钢化炉');
  assert(guardRankedReal(real), '真实现通过 ① 的判据');

  // 变异体 A：返回空数组（"面板照常渲染空表"这类退化）
  assert(!guardRankedReal({ ranked: [] }), '变异体 A（ranked 返回空数组）被抓');
  // 变异体 B：返回编造的机型
  assert(!guardRankedReal({ ranked: [{ equipmentId: 'FAKE-MODEL-001' }] }), '变异体 B（编造机型 id）被抓');
  // 变异体 C：真实空结果（用真实函数跑一个不存在的品类）—— 说明判据锚的是数据而非我的构造
  const bogus = compareEquipment({ category: '不存在的品类' });
  assert(bogus.ranked.length === 0 && bogus.categoryKnown === false, '前置：不存在的品类确实返回空 ranked 且 categoryKnown=false');
  assert(!guardRankedReal(bogus), '变异体 C（真实调用返回空数组）同样被抓 —— 判据不是恒真');
  // 变异体 D：ranked 字段整个缺失
  assert(!guardRankedReal({}), '变异体 D（缺 ranked 字段）被抓');

  // 变异体 E：分数被写成常数（打分没跑）
  const guardScoreDiverse = (view) => new Set((view.ranked || []).map((e) => e.score100)).size > 1;
  assert(guardScoreDiverse(real), '真实现分数互异');
  assert(
    !guardScoreDiverse({ ranked: real.ranked.map((e) => ({ score100: 50 })) }),
    '变异体 E（所有机型同分）被分数互异判据抓出'
  );
}

// ---------------------------------------------------------------------------
section('⑦ 入口与样式纪律（不抢既有 id / 不用 !important / 走 --scada-* / 有探针钩子）');
{
  const css = launcherCss();
  assert(css.indexOf('!important') < 0, '启动条 CSS 不含 !important');
  assert(/var\(--scada-/.test(css), '启动条 CSS 用 --scada-* 主题变量（跟主题走）');
  assert(!/#(bottomdock|contextbar|keyhintbar|keyhelp)\b/.test(css + bootSrc), '启动条与入口脚本不引用 #bottomdock / #contextbar / #keyhintbar / #keyhelp');
  assert(
    !['bottomdock', 'contextbar', 'keyhintbar', 'keyhelp', 'selectionpanel', 'dt-ops-panel'].includes(SEL_BAR_ID),
    `入口 id「${SEL_BAR_ID}」不与既有元素撞名`
  );
  assert(bootSrc.indexOf('window.__SELECTION__') >= 0, '入口脚本暴露 window.__SELECTION__ 探针钩子');
  assert(bootSrc.indexOf('__DT_OPS__') < 0, '与 dt-boot.js 的钩子不混用（两个旁路入口互不干扰）');
  assert(!/from ['"]\.\/main\.js['"]/.test(bootSrc), 'sel-boot 不 import main.js（硬约束：不许改 / 绕进主入口）');
  assert(/typeof document !== 'undefined'/.test(bootSrc), 'DOM 装配有 typeof document 守卫（node import 安全）');
  // 入口必须可开可关：三个动作都在钩子上
  assert(
    /openPanel/.test(bootSrc) && /closePanel/.test(bootSrc) && /toggle/.test(bootSrc),
    '钩子上有 openPanel / closePanel / toggle（面板能开能关）'
  );
  assert(/aria-expanded/.test(bootSrc), '入口按钮维护 aria-expanded（键盘/读屏可用）');
}

// ---------------------------------------------------------------------------
log.unshift('[test-selection-wired] U-20 链路末端贯通守卫（selection.js + selection-panel.js）');
console.log(log.join('\n'));
console.log(`\n通过 ${ok} · 失败 ${fail}`);
if (fail > 0) process.exitCode = 1;
