// 成品包装与发运(U-08):固化后打包(珍珠棉/木箱/钢带)→ 按订单集货 → 发运单 →
// 货车装车出厂;联动 T-195 成品发运门道闸(openBarrier)+ LPR,完成
// 「原片进厂 → 成品出厂」全物流闭环。
// 解决:现状成品区静态包装标识,无集货/发运概念。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 打包:完工且质检合格(piece.qc.final.pass;未检视为合格兜底)的玻璃按规格选
//     包装类型(珍珠棉 ≤3m / 木箱 3~4m / 钢带加固 >4m),packed 指纹防重复;
//  ② 按订单集货:每订单完工已打包数聚合 → 达到订单总数(count)→ 生成发运单
//     (编号 SH-xxx / 订单 / 包装 / 数量 / 时间);
//  ③ 事件流:onShipment(shipment) 由 main.js 桥接 —— 成品出厂道闸升起(放行)+
//     发运记录;__SHIPPING__ 钩子供自动化断言;
//  ④ 确定性:同种子同订单同序列可复现(集货/发运时机稳定)。
export const PACK_TYPES = [
  { id: 'pe-foam', name: '珍珠棉包裹', desc: '常规规格:珍珠棉 + 缠绕膜', maxW: 3 },
  { id: 'wood-crate', name: '木箱打包', desc: '大规格:木箱 + 珍珠棉衬垫', maxW: 4 },
  { id: 'steel-band', name: '钢带加固', desc: '重型/超宽:钢带 + 木箱', maxW: 99 },
];

export function normalizeShippingOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    enabled: o.enabled !== undefined ? !!o.enabled : true,
    seed: Number.isInteger(o.seed) ? o.seed : 20260819,
  };
}

export function createShipping({ settings, onShipment } = {}) {
  const cfg = normalizeShippingOpts(settings);
  const state = {
    packed: 0, // 已打包玻璃数
    collection: new Map(), // orderId → {count, packType}
    shipments: [], // 发运单(最新在前)
    seq: 0,
  };

  // 按规格选包装类型(宽度上限分段)
  function packTypeOf(piece) {
    const w = piece && Number.isFinite(piece.width) ? piece.width : 1.8;
    return PACK_TYPES.find((p) => w <= p.maxW) || PACK_TYPES[PACK_TYPES.length - 1];
  }
  // 质检合格判定:终检通过即打包;未检(如纯演示玻璃)视为合格兜底
  function qcPassed(piece) {
    return !piece.qc || !piece.qc.final || piece.qc.final.pass !== false;
  }

  // 每帧轮询:完工合格玻璃打包 + 集货满单发运(返回本帧发运单数组)
  function update(flow, orders = []) {
    if (!cfg.enabled || !flow || !flow.order || !flow.pieces) return [];
    const out = [];
    // ① 打包:FINISHED + 合格 + 未打包
    for (const id of flow.order) {
      const p = flow.pieces.get(id);
      if (!p || p.state !== 'FINISHED' || p._packed) continue;
      if (!qcPassed(p)) continue; // 终检不合格不入成品
      const pt = packTypeOf(p);
      p._packed = true;
      p.pack = { type: pt.id, name: pt.name, at: +flow.time.toFixed(1) };
      state.packed += 1;
      const col = state.collection.get(p.orderId) || { count: 0, packType: pt.id, packName: pt.name };
      col.count += 1;
      col.packType = pt.id;
      col.packName = pt.name;
      state.collection.set(p.orderId, col);
    }
    // ② 集货满单 → 发运单(订单总数来自 scheduler.orders count)
    for (const order of orders) {
      const col = state.collection.get(order.id);
      if (!col || col.shipped) continue;
      if (col.count >= (order.count || 0) && col.count > 0) {
        col.shipped = true;
        state.seq += 1;
        const sh = {
          id: `SH-${String(state.seq).padStart(3, '0')}`,
          orderId: order.id,
          customer: order.customer,
          packType: col.packType,
          packName: col.packName,
          qty: col.count,
          at: +flow.time.toFixed(1),
        };
        state.shipments.unshift(sh);
        if (typeof onShipment === 'function') onShipment(sh);
        out.push(sh);
      }
    }
    return out;
  }

  function reset() {
    state.packed = 0;
    state.collection.clear();
    state.shipments.length = 0;
    state.seq = 0;
  }

  function snapshot() {
    return {
      enabled: cfg.enabled,
      packed: state.packed,
      collectionCount: state.collection.size,
      shipments: state.shipments.map((s) => ({ ...s })),
      shipmentTotal: state.shipments.length,
      packTypes: PACK_TYPES.map((p) => ({ id: p.id, name: p.name })),
    };
  }

  return { update, reset, snapshot };
}
