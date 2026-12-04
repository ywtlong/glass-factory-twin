// 原片库作业规则事实源(U-19-D 阶段一,2026-11-29)
// ---------------------------------------------------------------------------
// 用户 2026-11-27 08:09 点名「原材料仓库仍存在较大的与实际偏离」;审计 §4 的 D2 判定:
// **无行车吊包作业、无破损/待检区、无先进先出标识**。本模块只做**先进先出(FIFO)**这一条
// 的"规则层"——把"哪一包/哪一批先出库"变成可测的纯函数,建模侧(标签序号牌)与库存台账
// (`src/simulation/raw-stock.js`)都消费同一事实源,避免出现"牌子上写的顺序"与"实际扣减
// 的批次"两套口径(本项目已两度吃过两套事实源的亏,见 U-19-A 板规格)。
//
// 为什么原片库必须 FIFO(出处):
//  · 浮法原片在库内以「包」为单位堆存,包内片间垫纸、包为搬运/吊运单位;原片长时间存放
//    会受潮/发霉(白斑)、边部受蚀,玻璃深加工厂仓储管理通行做法是**按入库批次先后投料**
//    (先进先出),并把超期/受潮/崩边的包转入待检或破损区 —— 与审计 §4「作业 = 行车吊包 /
//    叉车连架转运;先进先出 + 破损区」同源。
//  · 本模块只表达"顺序",不表达时间策略(多久算超期)——演示口径不引入凭空阈值。
//
// 设计约束:
//  · **零 THREE / 零 DOM**(node 直测):只吃普通对象数组,不做任何渲染假设;
//  · **确定性**:同输入同输出;排序为「入库时刻升序 → id 字典序」两级稳定键,
//    杜绝"同刻入库"时依赖数组原顺序(那会让几何侧与台账侧静默分叉);
//  · 不改动任何既有语义:本模块是**新增事实源**,`raw-stock` 的对外 API 只增不改。

// 一包/一批的"入库时刻"缺省值:未给时刻视作最早(0),避免 NaN 把排序打乱
function atOf(rec) {
  const v = rec && Number(rec.inboundAt !== undefined ? rec.inboundAt : rec.at);
  return Number.isFinite(v) ? v : 0;
}
function idOf(rec, i) {
  const v = rec && rec.id;
  return typeof v === 'string' && v ? v : `#${i}`;
}

// ---------- ⓪ 统一排序键(两个消费者共用,杜绝 tie 时分叉) ----------
// 2026-11-29 M2 P1:改前 `packFifoSequence` 与 `fifoAllocate` 各自持有一份比较器字面量
// (`(a.at - b.at) || (a.id < b.id ? -1 : 1)`)。两份同值只是巧合 —— 已用变异体硬证:
// 把分配器改成同刻 id **降序**,守卫 59 条断言一字不改仍全绿(因为它当时没有同刻用例)。
// 现改为**单一比较器**,并让守卫断言"两个函数确实都调用它"(源码级消费断言)。
export function compareFifo(a, b) {
  const d = (a && a.at ? a.at : 0) - (b && b.at ? b.at : 0);
  if (d) return d;
  const ai = a && a.id ? String(a.id) : '';
  const bi = b && b.id ? String(b.id) : '';
  return ai < bi ? -1 : ai > bi ? 1 : 0;
}

// ---------- ① 包级先进先出序号(现场看板"入库序号 3/8"的数值来源) ----------
// 输入: [{ id, inboundAt }](包或批次;id 须全局唯一)
// 输出: { order: [id...](先出→后出), seqOf: { id → 1..N }, total, duplicateIds, tieCount }
//   · 序号从 1 开始连续,1 = 最先入库 = 最先出库;
//   · duplicateIds 非空表示调用方给了重名包 —— 建模侧命名必须全局唯一(探针会红),
//     这里如实回传而不静默去重(静默去重会让牌子号码错位)。
export function packFifoSequence(packs) {
  const list = Array.isArray(packs) ? packs : [];
  const rows = list.map((p, i) => ({ id: idOf(p, i), at: atOf(p) }));
  const seen = new Set();
  const duplicateIds = [];
  for (const r of rows) {
    if (seen.has(r.id)) duplicateIds.push(r.id);
    seen.add(r.id);
  }
  const sorted = rows.slice().sort(compareFifo); // 统一排序键(⓪)
  const seqOf = {};
  let tieCount = 0;
  sorted.forEach((r, i) => {
    seqOf[r.id] = i + 1;
    if (i > 0 && sorted[i - 1].at === r.at) tieCount += 1;
  });
  return { order: sorted.map((r) => r.id), seqOf, total: sorted.length, duplicateIds, tieCount };
}

// ---------- ② 批次先进先出分配(库存台账扣减的唯一算法) ----------
// 输入: batches [{ id, at, qty, left? }](left = 该批剩余片数;缺省视为 qty)
//       qty = 本次要取的片数
// 输出: {
//   alloc: [{ id, at, take }](按实际扣减顺序,只含 take > 0 的批次),
//   taken, shortfall, emptyBatches(本批扣完后剩余为 0 的 id 列表), order(同 alloc 的 id 序列)
// }
// 规则:
//   · 有效余量 left 缺省回退 qty,负数/非有限值按 0 处理(脏数据不放大库存);
//   · 先入库先扣:at 升序、同 at 按 id 字典序(与 packFifoSequence 同一比较器);
//   · 不足时只扣到总量,shortfall 回传缺口(不伪造库存);
//   · 已空的批次跳过,但**仍留在台账里**(历史批次要可追溯,不能删行)。
export function fifoAllocate(batches, qty) {
  const list = Array.isArray(batches) ? batches : [];
  const want = Math.max(0, Math.floor(Number(qty) || 0));
  const rows = list.map((b, i) => {
    const lv = b && b.left !== undefined ? Number(b.left) : Number(b && b.qty);
    return {
      id: idOf(b, i),
      at: atOf(b),
      left: Number.isFinite(lv) && lv > 0 ? Math.floor(lv) : 0,
    };
  });
  const sorted = rows.slice().sort(compareFifo); // 与 packFifoSequence 同一比较器
  const alloc = [];
  const emptyBatches = [];
  let remain = want;
  for (const r of sorted) {
    if (remain <= 0) break;
    if (r.left <= 0) continue;
    const take = Math.min(r.left, remain);
    alloc.push({ id: r.id, at: r.at, take });
    remain -= take;
    if (take === r.left) emptyBatches.push(r.id);
  }
  const taken = want - remain;
  return {
    alloc,
    taken,
    shortfall: remain,
    emptyBatches,
    order: alloc.map((a) => a.id),
  };
}

// ---------- ③ 序号牌文案("入库序号 N/总数",现场看板写法) ----------
// 单独成函数是为了让"牌面文案"只有一个定义点;守卫不调用它,而是按自己的字面量断言,
// 避免"判据与建模同源退化成代数恒等"(本项目 2026-11-28 F-10 教训)。
export function fifoPlateText(seq, total) {
  const n = Math.max(1, Math.floor(Number(seq) || 1));
  const t = Math.max(n, Math.floor(Number(total) || n));
  return `入库序号 ${n}/${t}`;
}
