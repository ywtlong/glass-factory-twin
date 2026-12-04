// 原片物流与利用率(U-06):原片库存台账(规格/产地/批次)、进货拆箱上架、
// 切割取片消耗、余料回库;原片利用率 KPI = 真实排版数据(切割计划 utilization)。
// 解决:现状原片架静态堆垛,无库存概念,利用率无真实来源。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 批次进货 receive({spec, origin, qty, at}):按规格聚合库存 + 批次台账 + 面积累计;
//  ② 取片消耗 consume({spec, qty, at}):扣库存(不足防御:扣到 0 并记 shortage 留痕);
//  ③ 余料回库 returnRemnant({spec, area, note, at}):余料台账 + 净用面积回退;
//  ④ 利用率双口径:
//     · 库存口径 utilization() = 净用面积(消耗 − 余料)/ 进货总面积;
//     · 排版口径:切割计划 buildCuttingPlan 的 utilization(单板排版率,数据中枢已算);
//  ⑤ 联动:main.js 初始进货 + 按当前切割作业(plan.sheetsUsed/remnant)预消耗,
//     呈现"原片进厂→取片→余料回库"真实物流形态;__RAWSTOCK__ 钩子供自动化断言;
//  ⑥ 确定性:mulberry32(种子)批次/规格分布可复现。
//  ⑦ U-19-D(2026-11-29):批次台账补「先进先出」语义 —— 改前 `consume` 只扣聚合库存
//     (`inv.qty`),**从不扣批次余量**,`batchesOf()` 返回的 qty 恒为入库量、永远不减少,
//     即"先入先出"在数据层根本无法表达(牌子写顺序也只是装饰)。现改为:每批带 `left`
//     余量,取片经 `fifoAllocate()`(src/sim/raw-yard.js)按入库时刻升序扣减,事件里留
//     `alloc` 明细;对外 API 只增不改(`inventoryOf` / `batchesOf` 旧字段语义不变)。

import { fifoAllocate } from '../sim/raw-yard.js';

export function normalizeRawStockOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    enabled: o.enabled !== undefined ? !!o.enabled : true,
    seed: Number.isInteger(o.seed) ? o.seed : 20260819,
    origins: Array.isArray(o.origins) && o.origins.length
      ? o.origins.map(String) : ['河北耀华', '山东金晶', '旗滨集团'], // 常见原片产地
  };
}

export function createRawStock({ settings } = {}) {
  const cfg = normalizeRawStockOpts(settings);
  const state = {
    inventory: {}, // specKey "3.66×2.44" → { qty, batches:[rec] }
    receipts: [], // 进货事件(最新在前)
    consumptions: [], // 取片事件
    remnants: [], // 余料回库事件
    utilTotalIn: 0, // 进货总面积(㎡)
    utilConsumed: 0, // 消耗原片总面积(㎡;A4 第 5 轮新增,消耗口径利用率分母)
    utilUsedNet: 0, // 净用面积(消耗 − 余料回库)
    shortage: 0, // 取片不足累计片数(防御留痕)
    seq: 0,
  };

  // 规格键:任意 {x,z} 顺序归一(x×z,数值保留 3 位)
  function keyOf(spec) {
    if (!spec) return '?';
    const x = Number.isFinite(spec.x) ? spec.x : (spec.w || 0);
    const z = Number.isFinite(spec.z) ? spec.z : (spec.h || 0);
    return `${+x.toFixed(3)}×${+z.toFixed(3)}`;
  }
  function areaOf(spec) {
    if (!spec) return 0;
    const x = Number.isFinite(spec.x) ? spec.x : (spec.w || 0);
    const z = Number.isFinite(spec.z) ? spec.z : (spec.h || 0);
    return x * z;
  }
  // 产地确定性挑选(种子化,批次进货分布可复现)
  let _r = 0;
  function pickOrigin() {
    // mulberry32 风格线性同余(轻量,node 可测;与 production-data 同族)
    _r = (_r * 1664525 + 1013904223) >>> 0;
    return cfg.origins[(_r >>> 8) % cfg.origins.length];
  }

  // 进货(拆箱上架):返回批次记录
  function receive({ spec, origin, qty, at = 0 }) {
    const q = Math.max(0, Math.floor(qty));
    if (!spec || q <= 0) return null;
    state.seq += 1;
    const rec = {
      id: `R-${String(state.seq).padStart(3, '0')}`,
      spec: keyOf(spec),
      origin: origin || pickOrigin(),
      qty: q,
      left: q, // 批次剩余片数(U-19-D:先进先出扣减的依据;入库时为整批)
      at: +at.toFixed(1),
    };
    state.receipts.unshift(rec);
    const inv = state.inventory[rec.spec] || { qty: 0, batches: [] };
    inv.qty += q;
    inv.batches.push(rec);
    state.inventory[rec.spec] = inv;
    state.utilTotalIn += areaOf(spec) * q;
    return rec;
  }

  // 取片消耗(切割取片):扣库存;不足防御(扣到 0 + shortage 留痕)
  // U-19-D:扣减按「批次先进先出」—— 先入库的批次先耗尽,`alloc` 留明细供核对;
  //   批次余量总和与聚合库存 `inv.qty` 恒等(守卫断言守恒,防两条口径漂移)。
  function consume({ spec, qty, at = 0 }) {
    const q = Math.max(0, Math.floor(qty));
    if (!spec || q <= 0) return null;
    const k = keyOf(spec);
    const inv = state.inventory[k] || { qty: 0, batches: [] };
    let actual = q;
    if (inv.qty < q) {
      state.shortage += q - inv.qty;
      actual = inv.qty;
      inv.qty = 0;
    } else {
      inv.qty -= q;
    }
    // 批次扣减:只按**实际取到的片数**分配(不足时不会把批次扣成负数)
    const alloc = fifoAllocate(inv.batches, actual);
    const byId = new Map(inv.batches.map((b) => [b.id, b]));
    for (const a of alloc.alloc) {
      const b = byId.get(a.id);
      if (b) b.left = Math.max(0, (b.left === undefined ? b.qty : b.left) - a.take);
    }
    state.inventory[k] = inv;
    state.seq += 1;
    const ev = {
      id: `C-${String(state.seq).padStart(3, '0')}`,
      spec: k,
      qty: actual,
      shortage: q - actual,
      at: +at.toFixed(1),
      alloc: alloc.alloc.map((a) => ({ batch: a.id, take: a.take })), // 先进先出扣减明细
      allocOrder: alloc.order.slice(),
    };
    state.consumptions.unshift(ev);
    state.utilConsumed += areaOf(spec) * actual; // 消耗口径分母(A4 第 5 轮)
    state.utilUsedNet += areaOf(spec) * actual;
    return ev;
  }

  // 余料回库:余料面积计入台账 + 净用面积回退(利用率真实口径)
  function returnRemnant({ spec, area, note = '', at = 0 }) {
    const a = Math.max(0, Number(area) || 0);
    if (!spec || a <= 0) return null;
    state.seq += 1;
    const ev = {
      id: `S-${String(state.seq).padStart(3, '0')}`,
      spec: keyOf(spec),
      area: +a.toFixed(4),
      note,
      at: +at.toFixed(1),
    };
    state.remnants.unshift(ev);
    state.utilUsedNet = Math.max(0, state.utilUsedNet - a);
    return ev;
  }

  function inventoryOf(spec) {
    const inv = state.inventory[keyOf(spec)];
    return inv ? inv.qty : 0;
  }
  function batchesOf(spec) {
    const inv = state.inventory[keyOf(spec)];
    // U-19-D:返回副本(含 left 余量),调用方改它不会污染台账
    return inv ? inv.batches.map((b) => ({ ...b })) : [];
  }

  // 库存口径原片利用率(0..1):净用面积 ÷ 进货总面积
  function utilization() {
    if (state.utilTotalIn <= 0) return 0;
    return +(state.utilUsedNet / state.utilTotalIn).toFixed(4);
  }

  // 消耗口径原片利用率(0..1):净用面积 ÷ **消耗**原片总面积(A4 第 5 轮,2026-10-04)
  //   行业「原片利用率」语义 = 本期投料原片中实际构成产品的比例(即排版套料率),
  //   分母是**消耗掉的原片**,不是**库存里的原片** —— 后者会被仓库囤货量稀释。
  //   消耗台账 state.utilConsumed 只在 consume 成功扣片时累计(与 net 使用的同一面积口径),
  //   由此口径自然与 buildCuttingPlan.stats.utilization 一致(同一次排版作业)。
  function consumptionUtilization() {
    if (state.utilConsumed <= 0) return 0;
    return +(state.utilUsedNet / state.utilConsumed).toFixed(4);
  }

  function snapshot() {
    // U-19-D:batches 台账(含 left / 入库时刻)+ batchTotal(批次余量合计)——
    //   与 inventory 的聚合数量互为校验(守卫断言 batchTotal === inventory,防两套口径)。
    const batches = {};
    let batchTotal = 0;
    for (const [k, v] of Object.entries(state.inventory)) {
      batches[k] = v.batches.map((b) => ({ id: b.id, at: b.at, qty: b.qty, left: b.left === undefined ? b.qty : b.left }));
      for (const b of batches[k]) batchTotal += b.left;
    }
    return {
      enabled: cfg.enabled,
      origins: cfg.origins.slice(),
      inventory: Object.fromEntries(Object.entries(state.inventory).map(([k, v]) => [k, v.qty])),
      batches,
      batchTotal,
      receiptCount: state.receipts.length,
      consumeCount: state.consumptions.length,
      remnantCount: state.remnants.length,
      shortage: state.shortage,
      totalInM2: +state.utilTotalIn.toFixed(2),
      consumedM2: +state.utilConsumed.toFixed(2),
      usedNetM2: +state.utilUsedNet.toFixed(2),
      utilization: utilization(),
      consumptionUtilization: consumptionUtilization(),
    };
  }

  return { receive, consume, returnRemnant, inventoryOf, batchesOf, utilization, consumptionUtilization, snapshot };
}
