// 原片库存台账测试(U-06):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、进货/批次台账、取片消耗与不足防御、余料回库、利用率双口径
// (库存口径自洽 + 与排版计划 stats 对齐)、规格键归一。
import { createRawStock, normalizeRawStockOpts } from '../src/simulation/raw-stock.js';
import { buildCuttingPlan, DEFAULT_SHEET } from '../src/simulation/production-data.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

const SPEC = { x: 3.66, z: 2.44 }; // 2440×3660 主流大板
const AREA = 3.66 * 2.44; // 8.9304 ㎡

section('配置归一');
{
  const o0 = normalizeRawStockOpts({});
  assert(o0.enabled === true && o0.seed === 20260819, '默认配置');
  assert(o0.origins.length === 3 && o0.origins.includes('河北耀华'), '默认产地池');
  const o1 = normalizeRawStockOpts({ enabled: false, origins: ['A'] });
  assert(o1.enabled === false && o1.origins.join(',') === 'A', '覆盖生效');
}

section('进货与批次台账');
{
  const rs = createRawStock({});
  const r1 = rs.receive({ spec: SPEC, origin: '旗滨集团', qty: 10, at: 0 });
  assert(!!r1 && r1.id === 'R-001' && r1.spec === '3.66×2.44' && r1.qty === 10, '进货批次 R-001');
  assert(rs.inventoryOf(SPEC) === 10, '库存 10 片');
  rs.receive({ spec: SPEC, qty: 5, at: 60 });
  assert(rs.inventoryOf(SPEC) === 15, '二次进货累加 15 片');
  assert(rs.batchesOf(SPEC).length === 2, '批次台账 2 条');
  assert(rs.snapshot().receiptCount === 2, '进货事件 2 条');
  assert(rs.receive({ qty: 5 }) === null, '缺规格拒绝');
  assert(rs.receive({ spec: SPEC, qty: 0 }) === null, 'qty=0 拒绝');
}

section('取片消耗与不足防御');
{
  const rs = createRawStock({});
  rs.receive({ spec: SPEC, qty: 10, at: 0 });
  const c1 = rs.consume({ spec: SPEC, qty: 4, at: 10 });
  assert(!!c1 && c1.qty === 4 && c1.shortage === 0, '取 4 片成功');
  assert(rs.inventoryOf(SPEC) === 6, '库存剩 6 片');
  const c2 = rs.consume({ spec: SPEC, qty: 10, at: 20 });
  assert(c2.qty === 6 && c2.shortage === 4, '库存不足:扣到 0 + shortage 4');
  assert(rs.inventoryOf(SPEC) === 0, '库存清零');
  assert(rs.snapshot().shortage === 4, 'shortage 留痕 4');
}

section('余料回库与利用率(库存口径)');
{
  const rs = createRawStock({});
  rs.receive({ spec: SPEC, qty: 2, at: 0 }); // 进货 2 片 = 17.8608 ㎡
  rs.consume({ spec: SPEC, qty: 1, at: 5 }); // 取 1 片 = 8.9304 ㎡
  const u1 = rs.utilization();
  assert(Math.abs(u1 - 0.5) < 1e-4, `取 1/2 → 利用率 0.5,实际 ${u1}`);
  rs.returnRemnant({ spec: SPEC, area: 3.2, note: '排版余料', at: 8 }); // 余料回库 3.2 ㎡
  const u2 = rs.utilization();
  const expect = (8.9304 - 3.2) / 17.8608;
  assert(Math.abs(u2 - expect) < 1e-4, `余料回库后利用率 ${expect.toFixed(4)},实际 ${u2}`);
  assert(rs.snapshot().remnantCount === 1, '余料台账 1 条');
  assert(rs.returnRemnant({ spec: SPEC, area: 0 }) === null, 'area=0 拒绝');
}

section('与排版计划 stats 对齐(真实数据源)');
{
  // 用数据中枢的真实订单切割计划:sheetsUsed/remnant/utilization 作为台账消耗输入
  const order = {
    id: 'PO-101', customer: '华东幕墙工程', type: '中空',
    items: [{ w: 1.8, h: 2.4, count: 6, tint: '白玻' }],
  };
  const plan = buildCuttingPlan(order, DEFAULT_SHEET);
  assert(plan.stats.sheetsUsed >= 1, `计划需原片 ${plan.stats.sheetsUsed} 张`);
  assert(plan.stats.utilization > 0 && plan.stats.utilization <= 1, `排版利用率 ${plan.stats.utilization} 合法`);
  // 台账:进货足够 → 按计划取片 + 余料回库 → 利用率应接近计划排版率(库存口径)
  const rs = createRawStock({});
  rs.receive({ spec: plan.sheet, qty: plan.stats.sheetsUsed, at: 0 });
  rs.consume({ spec: plan.sheet, qty: plan.stats.sheetsUsed, at: 5 });
  if (plan.stats.remnant > 0) rs.returnRemnant({ spec: plan.sheet, area: plan.stats.remnant, note: '排版余料' });
  const inv = rs.utilization();
  assert(inv > 0 && inv <= 1, `库存口径利用率 ${inv} 合法(0~1)`);
  assert(inv >= plan.stats.utilization - 0.05, `库存口径利用率(${inv})应贴近排版率(${plan.stats.utilization})`);
}

section('规格键归一');
{
  const rs = createRawStock({});
  rs.receive({ spec: { x: 3.3, z: 2.14 }, qty: 5, at: 0 });
  assert(rs.inventoryOf({ x: 3.3, z: 2.14 }) === 5, '同规格互查一致');
  assert(rs.inventoryOf({ x: 3.66, z: 2.44 }) === 0, '不同规格不串');
  const snap = rs.snapshot();
  assert(snap.inventory['3.3×2.14'] === 5, 'snapshot 键为 "3.3×2.14"');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
