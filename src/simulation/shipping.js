// 成品包装与发运(U-08):固化后打包(珍珠棉/木箱/钢带)→ 按订单集货 → 发运单 →
// 货车装车出厂;联动 T-195 成品发运门道闸(openBarrier)+ LPR,完成
// 「原片进厂 → 成品出厂」全物流闭环。
// 解决:现状成品区静态包装标识,无集货/发运概念。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 打包:完工且质检合格(piece.qc.final.pass === true;**未检不放行**)的玻璃按规格选
//     包装类型(珍珠棉 ≤3m / 木箱 3~4m / 钢带加固 >4m),packed 指纹防重复;
//     (B-8 修复:旧口径"未检视为合格兜底"会让未过检玻璃发运,已改为默认未检不放行;
//      仅 requireInspection:false 显式演示妥协开关可回退)
//  ② 按订单集货:每订单完工已打包**件数**聚合 → 达到订单总数(count,**同为件口径**)
//     → 生成发运单(编号 SH-xxx / 订单 / 包装 / 数量 / 时间);
//     A2 第 3 轮:中空 1 件 = lead + mate 两片,若逐片计数则 6 件单打包 6 片即误判满单
//     提前发运(实际只装了 3 件),故集货只数 **lead 片**;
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
    // B-8 修复(2026-09-29,§2.6「仿真逻辑失真」):质检放行口径。
    //   原实现"未检(如纯演示玻璃)视为合格兜底"→ 没过质检的玻璃照样打包发运,不真实。
    //   默认改为 **未检不放行**(true)= 只有"已检且通过"才入成品;显式传
    //   requireInspection:false 才回退旧兜底口径(⚠️ 该口径失真,仅为"不经质检链的
    //   纯演示/旧回归"兜底,属演示妥协 —— 生产/演示默认不应开启)。
    requireInspection: o.requireInspection !== undefined ? !!o.requireInspection : true,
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
  // 质检合格判定(B-8):终检"已检且通过"才放行;未检不再兜底放行。
  //   旧实现 `!piece.qc || !piece.qc.final || pass !== false` 把未检片当成合格
  //   → 没过质检的玻璃照样打包发运(失真)。现口径:
  //     · 有终检记录 → 只有 pass === true 放行(pass === false / 缺字段均不放行);
  //     · 无终检记录(未检)→ 默认不放行;仅当 requireInspection:false(演示妥协
  //       开关)时才回退旧兜底放行。
  function qcPassed(piece) {
    const f = piece && piece.qc && piece.qc.final;
    if (f) return f.pass === true;
    return !cfg.requireInspection; // 未检:默认 false(不放行)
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
      state.packed += 1; // 片口径:实际打包的玻璃片数(含中空配片)
      const col = state.collection.get(p.orderId) || { count: 0, packType: pt.id, packName: pt.name };
      if (p.kitRole !== 'mate') col.count += 1; // 件口径:配片随主片成件,不单独计入集货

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
      requireInspection: cfg.requireInspection, // B-8:质检放行口径(当前是否要求"已检且通过")
      packed: state.packed,
      collectionCount: state.collection.size,
      shipments: state.shipments.map((s) => ({ ...s })),
      shipmentTotal: state.shipments.length,
      packTypes: PACK_TYPES.map((p) => ({ id: p.id, name: p.name })),
    };
  }

  return { update, reset, snapshot };
}
