// DT-111 工艺分支真机探针:在**真实产品页面**里验证「中空/夹胶」两条支线确实可达、不串线、能合并回主线。
//
// 为什么必须有这一条(node 侧 151/0 全绿也不够):
//   `run-all-tests.sh` 里的 test-steel-line-des.mjs 是在 node 里 new 一个干净的
//   模型跑,而**产品侧真正的投料**只有 `orderType:'钢化'`(src/dt-boot.js 第 434 行)
//   —— 那是一条走主线的单,永远不进支线。若不单独驱动中空/夹胶单,
//   这两条支线在产品里就是「有模块、无消费」(纪律 E),单测全绿也无人察觉。
//
// 判据口径(纪律 G:换据不削弱;纪律 D:空集合不得默认通过):
//   ① 支线可达 —— 中空片必须真的落到 IG_WASH 之后的三个支线站,不许一进站就被抬到入库;
//   ② 不串线 —— 中空片的操作序列里不得出现夹胶三站,反之亦然;
//   ③ 合并回主线 —— 支线跑完 opIndex 必须回到 mergeStartIndex(入库),不许停在支线;
//   ④ 主线不受扰 —— 同时投的钢化片全程不得进入任何支线站(负向覆盖);
//   ⑤ 齐套不丢件 —— 1 件中空 = 2 片,完工件数按件算、配片不计件。
//
// 用法:node scripts/probe-branch-live.mjs [url]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const url = process.argv[2] || 'http://127.0.0.1:5231/';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'],
});

const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(url, { waitUntil: 'domcontentloaded' });
// 与 probe-des-live 同一套等待顺序:#boot 消失 + __GLASS_SIM__ + __DT_OPS__ 三件齐备,
// 再等旁路入口 ready。少等一步会拿到"钩子已建但 des 还没挂"的中间态。
await page.waitForFunction(
  () => !document.querySelector('#boot') && window.__GLASS_SIM__ && window.__DT_OPS__,
  null,
  { timeout: 180000 },
);
await page.waitForFunction(() => window.__DT_OPS__ && window.__DT_OPS__.ready === true, null, { timeout: 60000 });
// `des.instance` 由 sample() 在每次 tick 时写入,不是页面一就绪就有 ⇒ 必须等它出现。
// 注意:`advanceTo` 挂在 `__DT_OPS__` **顶层**,不在 `des` 下面 —— 判错层级会一直等不到。
let hasInstance = true;
try {
  await page.waitForFunction(
    () => {
      const ops = window.__DT_OPS__;
      return !!(ops && ops.des && ops.des.instance && typeof ops.advanceTo === 'function');
    },
    null,
    { timeout: 120000 },
  );
} catch {
  hasInstance = false;
}
ok(hasInstance, '页面就绪且 DES 实例可驱动');
if (!hasInstance) {
  await browser.close();
  console.error('\n[probe-branch-live] 无法拿到 DES 实例,后续判据全部无法成立');
  process.exit(1);
}

// 全流程都在页面主世界里跑,一次 evaluate 拿全样本,避免多次读取之间状态漂移。
const R = await page.evaluate(async () => {
  const ops = window.__DT_OPS__;
  const des = ops.des.instance;

  // 产品侧自己还在按自己的时钟投钢化单,这里只管推进仿真,不再额外投料。
  // 为了让支线真的被走到,必须显式投「中空」和「夹胶」单。
  des.startOrder('PO-PROBE-IG', 2, { thickness: 5, orderType: '中空', glassName: '白玻' });
  des.startOrder('PO-PROBE-LAM', 2, { thickness: 5, orderType: '夹胶', glassName: '白玻' });
  des.startOrder('PO-PROBE-TEM', 2, { thickness: 5, orderType: '钢化', glassName: '白玻' });

  // 采样口径改为「history 工位序列」而不是按秒抓快照。
  // 原因:`durationScale` 把节拍压到极快,中空片几十个仿真秒就跑完全链,
  // 按 1 s 采样的稀疏快照很可能一次都撞不上支线三站(实测 0/2 假红)。
  // history 是产品自己逐次 state 转移的留痕,天然完整,且是产品侧事实源。
  const seen = new Map(); // pieceId -> { orderType, stations:[], branches:Set }
  const startUs = des.nowUs();
  for (let i = 0; i < 240; i += 1) {
    des.advanceTo(startUs + (i + 1) * 1_000_000);
    const snap = des.snapshot();
    for (const p of snap.pieces || []) {
      if (!p.id || !/^PO-PROBE-/.test(String(p.orderId || ''))) continue;
      let rec = seen.get(p.id);
      if (!rec) {
        rec = { orderType: p.orderType, stations: [], opIndexes: [], branches: new Set(), maxOp: -1 };
        seen.set(p.id, rec);
      }
      for (const h of p.history || []) {
        if (h.station && !rec.stations.includes(h.station)) rec.stations.push(h.station);
      }
      if (typeof p.opIndex === 'number') {
        if (!rec.opIndexes.includes(p.opIndex)) rec.opIndexes.push(p.opIndex);
        if (p.opIndex > rec.maxOp) rec.maxOp = p.opIndex;
      }
      if (p.state === 'INSULATING') rec.branches.add('中空');
      if (p.state === 'LAMINATING') rec.branches.add('夹胶');
    }
  }
  // 事件字段名是 eventType(不是 type),写错会把整份事件流静默读成 undefined。
  const events = des.events().map((ev) => ({ type: ev.eventType, atUs: ev.atUs, pieceId: ev.pieceId || null }));

  const model = des.model;
  // 站 -> 支线映射取自模型 chain(唯一事实源),不在这里另写一份
  const stationBranch = new Map();
  for (let i = 0; i < model.chain.length; i += 1) {
    const b = model.branchAt(i);
    if (b) stationBranch.set(model.chain[i].stationId, b);
  }
  const inv = des.checkInvariants();
  return {
    chainLen: model.chain.length,
    mergeStartIndex: model.mergeStartIndex,
    mergeStationId: model.chain[model.mergeStartIndex] ? model.chain[model.mergeStartIndex].stationId : null,
    branchKeys: [...model.branchKeys],
    branchRanges: JSON.parse(JSON.stringify(model.branchRanges)),
    stationBranch: [...stationBranch.entries()],
    pieces: [...seen.entries()].map(([id, r]) => {
      // 支线归属按**实际走过的工位**判定,而不是按瞬时 state(完工后 state 已不是支线态)
      const byStation = new Set();
      for (const st of r.stations) {
        const b = stationBranch.get(st);
        if (b) byStation.add(b);
      }
      return {
        id, orderType: r.orderType, stations: r.stations, opIndexes: r.opIndexes,
        branches: [...byStation], maxOp: r.maxOp,
      };
    }),
    finished: des.stats().finished,
    total: des.stats().total,
    violations: Array.isArray(inv) ? inv.length : -1,
    eventTypes: [...new Set(events.map((e) => e.type))],
  };
});

// ---- ① 模型结构自证(先确认探针真的看到了 14 站链) ----
ok(R.chainLen === 14, '① 工序链为 14 站(主线7+中空3+夹胶3+合并1)', String(R.chainLen));
ok(Array.isArray(R.branchKeys) && R.branchKeys.includes('中空') && R.branchKeys.includes('夹胶'),
  '① 模型声明了中空与夹胶两条支线', JSON.stringify(R.branchKeys));
ok(R.mergeStartIndex > 0 && R.mergeStartIndex < R.chainLen, '① 合并段索引落在链内', String(R.mergeStartIndex));

const ig = R.pieces.filter((p) => p.orderType === '中空');
const lam = R.pieces.filter((p) => p.orderType === '夹胶');
const tem = R.pieces.filter((p) => p.orderType === '钢化');

// ---- ② 空集合不得默认通过 ----
ok(ig.length > 0, '② 中空单确有在制/已完工片被采样到', String(ig.length));
ok(lam.length > 0, '② 夹胶单确有在制/已完工片被采样到', String(lam.length));
ok(tem.length > 0, '② 主线钢化单确有片被采样到', String(tem.length));

// ---- ③ 支线可达:中空片必须真的进入过 IG 三站之一 ----
const igEntered = ig.filter((p) => p.branches.includes('中空'));
ok(igEntered.length === ig.length && ig.length > 0,
  '③ 每一片中空片都进过中空支线(不是一进站就被抬到入库)',
  `${igEntered.length}/${ig.length}`);

const lamEntered = lam.filter((p) => p.branches.includes('夹胶'));
ok(lamEntered.length === lam.length && lam.length > 0,
  '③ 每一片夹胶片都进过夹胶支线', `${lamEntered.length}/${lam.length}`);

// ---- ④ 不串线 ----
const igCross = ig.filter((p) => p.branches.includes('夹胶'));
ok(igCross.length === 0, '④ 中空片从未走夹胶站(无串线)', `串线 ${igCross.length} 片`);
const lamCross = lam.filter((p) => p.branches.includes('中空'));
ok(lamCross.length === 0, '④ 夹胶片从未走中空站(无串线)', `串线 ${lamCross.length} 片`);

// ---- ⑤ 主线不受扰:钢化片全程不得进支线 ----
const temInBranch = tem.filter((p) => p.branches.length > 0);
ok(temInBranch.length === 0, '⑤ 钢化片全程未进任何支线(主线负向覆盖)', `误入 ${temInBranch.length} 片`);

// ---- ⑥ 合并回主线 ----
// 判据不能只看「maxOp >= mergeStart」:支线被整段跳过时 opIndex 也能到 13(纪律 D 的陷阱)。
// 也不能看"工位序列里有没有入库站":片从支线末站合并后直接完工,ST-STORE 不进 history(实测)。
// 口径 = 对**每一个支线订单片**要求「走过自己的支线站」AND「opIndex 越过合并段起点」,
// 分母取该类型的全部片(而不是只取已进支线的片)—— 这样"整段跳过"会落成显式红,
// 而不是靠空集合 0/0 侥幸判红(那种红没有归因力)。
const mergedIg = ig.filter((p) => p.branches.includes('中空') && p.maxOp >= R.mergeStartIndex);
ok(ig.length > 0 && mergedIg.length === ig.length,
  '⑥ 每片中空片都走过支线且越过合并段起点(未停在支线里)',
  `${mergedIg.length}/${ig.length} · mergeStart=${R.mergeStartIndex}`);
const mergedLam = lam.filter((p) => p.branches.includes('夹胶') && p.maxOp >= R.mergeStartIndex);
ok(lam.length > 0 && mergedLam.length === lam.length,
  '⑥ 每片夹胶片都走过支线且越过合并段起点',
  `${mergedLam.length}/${lam.length}`);

// ---- ⑦ opIndex 单调不回流(纪律:无回流是分支路由最容易坏的地方) ----
const backflow = [...ig, ...lam].filter((p) => {
  const seq = p.opIndexes;
  for (let i = 1; i < seq.length; i += 1) if (seq[i] < seq[i - 1]) return true;
  return false;
});
ok(backflow.length === 0, '⑦ 支线片 opIndex 单调递增,无回流', `回流 ${backflow.length} 片`);

// ---- ⑧ 齐套不丢件:不变量零违反 + 件数守恒 ----
ok(R.violations === 0, '⑧ DES 不变量零违反', `violations=${R.violations}`);
ok(typeof R.total === 'number' && typeof R.finished === 'number' && R.finished <= R.total,
  '⑧ 完工件数不超过总件数(件数守恒)', `${R.finished}/${R.total}`);

// ---- ⑨ 事件留痕:分支关键事件必须真的出现在事件流里 ----
// 方向要分清:BRANCH_SKIPPED 落给"未声明支线的订单类型"(钢化),它是**正确**的留痕,
// 不是缺陷;支线订单若被跳过才是缺陷 —— 由 ③ 的工位序列判据抓,这里只判留痕存在性。
// BRANCH_REJECTED 表示错配拒机,正常同类型投料下不该出现。
const et = new Set(R.eventTypes);
ok(et.has('BRANCH_COMPLETED'), '⑨ 事件流含 BRANCH_COMPLETED(支线完成有留痕)');
ok(et.has('BRANCH_SKIPPED'), '⑨ 事件流含 BRANCH_SKIPPED(钢化单跳过支线的正确留痕)');
ok(!et.has('BRANCH_REJECTED'), '⑨ 正常投料下无 BRANCH_REJECTED(错配拒机未误触发)');

// ---- ⑩ 运行时无报错 ----
ok(errors.length === 0, '⑩ 无未捕获 PAGEERROR / console error', errors.slice(0, 3).join(' | '));

await browser.close();

console.log(`\n[probe-branch-live] ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
