// 成品包装与发运测试(U-08):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:配置归一、包装类型分段(珍珠棉/木箱/钢带)、打包防重、终检不合格不打包、
// 按订单集货满单发运、发运单字段、reset/disabled。
import { createShipping, PACK_TYPES, normalizeShippingOpts } from '../src/simulation/shipping.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

const ORDER = { id: 'PO-001', customer: '华东幕墙工程', count: 3, type: '中空' };

function finishedFlow(flow, pieces) {
  for (const p of pieces) flow.place(p.id, 'FINISHED');
  return flow;
}
const mkPiece = (flow, ot = '中空', w = 1.8) => {
  const p = flow.createPiece({ width: w, height: 2.4, type: { name: '白玻', thickness: 5 }, orderType: ot, orderId: ORDER.id });
  // 真实性改进(2026-09-29,P0):qcPassed 已改为"**未检不放行**"(原"未检视为合格"是失真)。
  // 故测试片须显式标记「终检通过」才可打包;下方 bad 会覆盖为不合格。
  p.qc = { final: { pass: true } };
  return p;
};

section('配置归一 + 包装类型');
{
  const o0 = normalizeShippingOpts({});
  assert(o0.enabled === true && o0.seed === 20260819, '默认配置');
  const o1 = normalizeShippingOpts({ enabled: false });
  assert(o1.enabled === false, 'enabled 覆盖生效');
  assert(PACK_TYPES.length === 3, '3 种包装');
  assert(PACK_TYPES[0].id === 'pe-foam' && PACK_TYPES[2].id === 'steel-band', '包装 id 顺序');
  assert(PACK_TYPES[0].maxW === 3 && PACK_TYPES[1].maxW === 4, '宽度分段');
}

section('打包(规格分段 + 防重 + 终检不合格不打包)');
{
  const flow = new GlassFlow(SIM);
  const sp = createShipping({ settings: { seed: 1 } });
  const small = mkPiece(flow, '中空', 1.8); // ≤3m → 珍珠棉
  const big = mkPiece(flow, '夹胶', 3.5); // 3~4m → 木箱
  const huge = mkPiece(flow, '中空', 4.2); // >4m → 钢带加固
  const bad = mkPiece(flow, '中空', 1.5); // 终检不合格
  bad.qc = { final: { pass: false, defect: '终检不合格' } };
  finishedFlow(flow, [small, big, huge, bad]);
  sp.update(flow, [ORDER]);
  assert(small._packed === true && small.pack.type === 'pe-foam', '1.8m → 珍珠棉');
  assert(big._packed === true && big.pack.type === 'wood-crate', '3.5m → 木箱');
  assert(huge._packed === true && huge.pack.type === 'steel-band', '4.2m → 钢带加固');
  assert(bad._packed !== true, '终检不合格不打包');
// A2 齐套:3 件中空 = 6 片(成组投料);打包按**片**计,且**仅已检通过**的片可打包
// (真实性改进 2026-09-29:口径由"未检视为合格"改为"未检不放行",断言同步)
const packable = [...flow.pieces.values()].filter((p) => p.state === 'FINISHED'
  && p.qc && p.qc.final && p.qc.final.pass === true).length;
assert(sp.snapshot().packed === packable, `打包 ${sp.snapshot().packed} 片(= 可打包片数 ${packable};3 件中空成组投料)`);
sp.update(flow, [ORDER]);
assert(sp.snapshot().packed === packable, '重复 update 不重复打包(_packed 指纹)');
}

section('按订单集货满单发运');
{
  // 集货未满:2/3 片 → 不发运
  const flow1 = new GlassFlow(SIM);
  const sp1 = createShipping({ settings: { seed: 2 } });
  const p1 = mkPiece(flow1, '中空', 1.8);
  const p2 = mkPiece(flow1, '中空', 2.0);
  finishedFlow(flow1, [p1, p2]);
  sp1.update(flow1, [ORDER]);
  assert(sp1.update(flow1, [ORDER]).length === 0, '集货 2/3 未满不发运');
  // 集货满单:补足 3 片 → 发运(打包+集货+发运同帧判定)
  const flow = new GlassFlow(SIM);
  const shipments = [];
  const sp = createShipping({ settings: { seed: 2 }, onShipment: (s) => shipments.push(s) });
  const a = mkPiece(flow, '中空', 1.8);
  const b = mkPiece(flow, '中空', 2.0);
  const c = mkPiece(flow, '中空', 2.2);
  finishedFlow(flow, [a, b, c]); // 3 片 = 订单 count 3
  const out = sp.update(flow, [ORDER]);
  assert(out.length === 1, '集货满单应发运(首帧打包 3 片即满)');
  const sh = out[0];
  assert(!!sh && sh.id.startsWith('SH-') && sh.orderId === 'PO-001', '发运单含编号/订单');
  // A2 第 3 轮:发运单数量为**件**口径(集货只数 lead 片;3 件中空 = 6 片但只发 3 件)
assert(
  sh.qty === flow.stats().unitsFinished && sh.customer === '华东幕墙工程',
  `发运单数量 ${sh.qty} 件(= 完工件数;3 件中空 = 6 片)/客户`
);
  assert(shipments.length === 1, 'onShipment 回调触发');
  assert(sp.update(flow, [ORDER]).length === 0, '已发运订单不重复发运');
}

section('发运单快照 + reset + disabled');
{
  const flow = new GlassFlow(SIM);
  const sp = createShipping({ settings: { seed: 3 } });
  const a = mkPiece(flow, '中空', 1.8);
  const b = mkPiece(flow, '中空', 2.0);
  const c = mkPiece(flow, '中空', 2.2);
  finishedFlow(flow, [a, b, c]);
  sp.update(flow, [ORDER]);
  sp.update(flow, [ORDER]);
  const snap = sp.snapshot();
  assert(snap.shipmentTotal === 1 && snap.shipments[0].packName === '珍珠棉包裹', '快照含发运单与包装名');
  assert(snap.packTypes.length === 3, '快照含包装类型目录');
  sp.reset();
  const s2 = sp.snapshot();
  assert(s2.packed === 0 && s2.shipmentTotal === 0 && s2.collectionCount === 0, 'reset 清零');
  const off = createShipping({ settings: { enabled: false } });
  assert(off.update(flow, [ORDER]).length === 0, '禁用态不处理');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
