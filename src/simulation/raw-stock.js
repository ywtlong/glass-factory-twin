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
    state.inventory[k] = inv;
    state.seq += 1;
    const ev = {
      id: `C-${String(state.seq).padStart(3, '0')}`,
      spec: k,
      qty: actual,
      shortage: q - actual,
      at: +at.toFixed(1),
    };
    state.consumptions.unshift(ev);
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
    return inv ? inv.batches.slice() : [];
  }

  // 库存口径原片利用率(0..1):净用面积 ÷ 进货总面积
  function utilization() {
    if (state.utilTotalIn <= 0) return 0;
    return +(state.utilUsedNet / state.utilTotalIn).toFixed(4);
  }

  function snapshot() {
    return {
      enabled: cfg.enabled,
      origins: cfg.origins.slice(),
      inventory: Object.fromEntries(Object.entries(state.inventory).map(([k, v]) => [k, v.qty])),
      receiptCount: state.receipts.length,
      consumeCount: state.consumptions.length,
      remnantCount: state.remnants.length,
      shortage: state.shortage,
      totalInM2: +state.utilTotalIn.toFixed(2),
      usedNetM2: +state.utilUsedNet.toFixed(2),
      utilization: utilization(),
    };
  }

  return { receive, consume, returnRemnant, inventoryOf, batchesOf, utilization, snapshot };
}
