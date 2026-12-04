// 原片库作业规则守卫(U-19-D 阶段一:先进先出 + 作业分区,2026-11-29)
// ---------------------------------------------------------------------------
// 被测对象:
//   ① `src/sim/raw-yard.js` —— 包级先进先出序号 `packFifoSequence()`、批次分配
//      `fifoAllocate()`、牌面文案 `fifoPlateText()`(零 THREE 零 DOM,node 直测);
//   ② `src/simulation/raw-stock.js` —— 取片消耗**按批次先进先出扣减**(改前只扣聚合库存,
//      批次余量永不减少 = 数据层无法表达 FIFO),批次余量与聚合库存守恒;
//   ③ `src/config/factory-layout.js` RAWYARD —— 待检区/破损区落位(不压架区、不进车道)、
//      安全色语义(黄=注意 / 红=危险,GB 2894-2025)、包级序号牌规格与入库时刻表。
//
// 判据纪律(本项目踩过的坑):
//   · 变异体必须喂**同一套断言**,并断言"合法基准 0 失败 + 每个变异体失败数 ≥3",
//     否则判据可能对变异不敏感(恒真);
//   · 序号不做"创建顺序 = FIFO 顺序"的巧合自证:入库时刻表刻意交错,
//     断言 FIFO 序号 ≠ 创建序号,能证伪"只按遍历顺序编号"的实现;
//   · 落位判据用**绝对界限**(通道 ≥1.0m、区域不越堆场边界),不用"与同源量比较"式恒真。
import { readFileSync } from 'node:fs';
import { packFifoSequence, fifoAllocate, fifoPlateText, compareFifo } from '../src/sim/raw-yard.js';
import { createRawStock } from '../src/simulation/raw-stock.js';
import { RAWYARD } from '../src/config/factory-layout.js';

let ok = 0; let fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) ok += 1; else { fail += 1; log.push(`  ✗ ${msg}`); }
}

const SPEC = { x: 3.66, z: 2.44 };

// =====================================================================
// §1 包级先进先出序号
// =====================================================================
section('§1 包级先进先出序号 packFifoSequence');
{
  const packs = [
    { id: 'P1', inboundAt: 0 }, { id: 'P2', inboundAt: 90 }, { id: 'P3', inboundAt: 30 },
    { id: 'P4', inboundAt: 120 }, { id: 'P5', inboundAt: 45 }, { id: 'P6', inboundAt: 135 },
    { id: 'P7', inboundAt: 60 }, { id: 'P8', inboundAt: 150 },
  ];
  const r = packFifoSequence(packs);
  assert(r.total === 8, `总数 8(实际 ${r.total})`);
  assert(r.order.join(',') === 'P1,P3,P5,P7,P2,P4,P6,P8', `先出顺序按入库时刻升序(实际 ${r.order.join(',')})`);
  assert(r.duplicateIds.length === 0, `无重复 id(实际 ${r.duplicateIds.join(',') || '无'})`);
  const seqs = Object.values(r.seqOf).sort((a, b) => a - b);
  assert(seqs.join(',') === '1,2,3,4,5,6,7,8', `序号为 1..8 的排列(实际 ${seqs.join(',')})`);
  // 序号 ≠ 创建顺序(P4 物理第 4 个,入库最晚第 6;P3 物理第 3 个,入库第 2)
  assert(r.seqOf.P4 !== 4 && r.seqOf.P3 !== 3, `序号不等于创建顺序(P3=${r.seqOf.P3} / P4=${r.seqOf.P4})`);
  // 输入顺序无关性:倒序输入结果必须一致(排序键完整,不依赖数组原序)
  const r2 = packFifoSequence(packs.slice().reverse());
  assert(JSON.stringify(r2.seqOf) === JSON.stringify(r.seqOf), '倒序输入 → 序号完全一致(顺序无关)');
  // 同刻入库:按 id 字典序稳定,不依赖输入顺序
  const tie = [{ id: 'B', inboundAt: 7 }, { id: 'A', inboundAt: 7 }, { id: 'C', inboundAt: 1 }];
  const rt = packFifoSequence(tie);
  assert(rt.order.join(',') === 'C,A,B' && rt.tieCount === 1, `同刻按 id 稳定排序(实际 ${rt.order.join(',')},同刻 ${rt.tieCount})`);
  const rt2 = packFifoSequence(tie.slice().reverse());
  assert(rt2.order.join(',') === 'C,A,B', '同刻排序对输入顺序不敏感');
  // 重复 id 如实回传(不静默去重)
  const dup = packFifoSequence([{ id: 'X', inboundAt: 0 }, { id: 'X', inboundAt: 5 }]);
  assert(dup.duplicateIds.length === 1 && dup.duplicateIds[0] === 'X', '重复 id 如实登记');
  // 脏数据:缺 id / 非有限时刻 不产生 NaN、不抛错
  const dirty = packFifoSequence([{ inboundAt: 'oops' }, null, { id: 'Z', inboundAt: 3 }]);
  assert(dirty.total === 3 && Number.isFinite(dirty.seqOf['#0']), '脏数据不产生 NaN(缺 id → #序号)');
}

// =====================================================================
// §2 批次先进先出分配 fifoAllocate(含同一断言集喂变异体)
// =====================================================================
// 判据集:给定批次与取片量,断言分配明细与余量。返回失败条数。
function fifoSuite(allocFn) {
  let bad = 0;
  const B = [
    { id: 'R-001', at: 0, qty: 5 },
    { id: 'R-002', at: 90, qty: 5 }, // 到货晚,但 id 在前 —— 证伪"按 id/数组序扣减"
    { id: 'R-003', at: 30, qty: 5 },
  ];
  const a = allocFn(B, 12);
  if (a.order.join(',') !== 'R-001,R-003,R-002') bad += 1; // 先入先出
  if (a.taken !== 12 || a.shortfall !== 0) bad += 1;
  const take = Object.fromEntries(a.alloc.map((x) => [x.id, x.take]));
  if (take['R-001'] !== 5 || take['R-003'] !== 5 || take['R-002'] !== 2) bad += 1;
  // 不足:只要 3 片 → 只动最早一批
  const b = allocFn(B, 3);
  if (b.order.join(',') !== 'R-001' || b.alloc[0].take !== 3) bad += 1;
  // 超量:要 20 片(库存 15)→ 全取 + shortfall 5
  const c = allocFn(B, 20);
  if (c.taken !== 15 || c.shortfall !== 5) bad += 1;
  // 已空批次跳过:left=0 的占位行不得再被分配
  const d = allocFn([{ id: 'R-9', at: 0, qty: 4, left: 0 }, { id: 'R-10', at: 1, qty: 4 }], 4);
  if (d.order.join(',') !== 'R-10' || d.taken !== 4) bad += 1;
  // 顺序无关性
  const e = allocFn(B.slice().reverse(), 12);
  if (e.order.join(',') !== 'R-001,R-003,R-002') bad += 1;
  // 空输入 / 零需求
  const f = allocFn([], 5);
  if (f.taken !== 0 || f.shortfall !== 5) bad += 1;
  // **同刻 tie-break**(2026-11-29 M2 P1):同 `at` 必须按 id 字典序,与 packFifoSequence 同向。
  // 改前本组用例 at 全不同 → tie 分支零覆盖,把比较器改成 id 降序仍 59/0 全绿。
  const g = allocFn([{ id: 'R-9', at: 30, qty: 5 }, { id: 'R-3', at: 30, qty: 5 }, { id: 'R-5', at: 30, qty: 5 }], 6);
  if (g.order.join(',') !== 'R-3,R-5') bad += 1; // 字典序 R-3 < R-5 < R-9
  const h = allocFn([{ id: 'B', at: 7, qty: 2 }, { id: 'A', at: 7, qty: 2 }], 1);
  if (h.order.join(',') !== 'A') bad += 1; // 同刻取 id 较小者
  // 与序号函数的 tie 方向必须一致(两套事实源不许分叉)
  const seq = packFifoSequence([{ id: 'R-9', inboundAt: 30 }, { id: 'R-3', inboundAt: 30 }, { id: 'R-5', inboundAt: 30 }]);
  if (seq.order.join(',') !== g.order.concat('R-9').join(',')) bad += 1;
  return bad;
}

section('§2 批次先进先出分配(合法基准 + 变异体反证)');
{
  const base = fifoSuite(fifoAllocate);
  assert(base === 0, `合法实现 0 失败(实际 ${base})`);

  // 变异体:后进先出(时间降序)
  const lifo = (batches, qty) => {
    const list = (Array.isArray(batches) ? batches : []).map((b, i) => ({
      id: b.id || `#${i}`, at: Number(b.inboundAt !== undefined ? b.inboundAt : b.at) || 0,
      left: Math.max(0, Math.floor(Number(b.left !== undefined ? b.left : b.qty) || 0)),
    }));
    list.sort((x, y) => (y.at - x.at) || (x.id < y.id ? -1 : 1));
    let remain = Math.max(0, Math.floor(qty || 0)); const alloc = [];
    for (const r of list) {
      if (remain <= 0) break;
      if (r.left <= 0) continue;
      const t = Math.min(r.left, remain); alloc.push({ id: r.id, at: r.at, take: t }); remain -= t;
    }
    return { alloc, taken: Math.max(0, Math.floor(qty || 0)) - remain, shortfall: remain, order: alloc.map((a) => a.id) };
  };
  const lifoBad = fifoSuite(lifo);
  assert(lifoBad >= 3, `变异体「后进先出」被同一断言集抓到(${lifoBad} 条失败 ≥3)`);

  // 变异体:按数组序扣减(不吃入库时刻)
  const arrOrder = (batches, qty) => {
    const list = (Array.isArray(batches) ? batches : []).map((b, i) => ({
      id: b.id || `#${i}`, at: Number(b.at) || 0,
      left: Math.max(0, Math.floor(Number(b.left !== undefined ? b.left : b.qty) || 0)),
    }));
    let remain = Math.max(0, Math.floor(qty || 0)); const alloc = [];
    for (const r of list) {
      if (remain <= 0) break;
      if (r.left <= 0) continue;
      const t = Math.min(r.left, remain); alloc.push({ id: r.id, at: r.at, take: t }); remain -= t;
    }
    return { alloc, taken: Math.max(0, Math.floor(qty || 0)) - remain, shortfall: remain, order: alloc.map((a) => a.id) };
  };
  const arrBad = fifoSuite(arrOrder);
  assert(arrBad >= 3, `变异体「按数组顺序扣减」被抓到(${arrBad} 条失败 ≥3)`);

  // 变异体:同刻 id **降序**(与序号函数相反)—— 必须被同一断言集抓到(红队 P1 的复现条件)
  const tieDesc = (batches, qty) => {
    const list = (Array.isArray(batches) ? batches : []).map((b, i) => {
      const lv = b && b.left !== undefined ? Number(b.left) : Number(b && b.qty);
      return {
        id: b && b.id ? b.id : `#${i}`,
        at: Number(b && (b.inboundAt !== undefined ? b.inboundAt : b.at)) || 0,
        left: Number.isFinite(lv) && lv > 0 ? Math.floor(lv) : 0,
      };
    });
    list.sort((a, b) => (a.at - b.at) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)); // 仅 tie 反向
    let remain = Math.max(0, Math.floor(Number(qty) || 0));
    const alloc = [];
    for (const r of list) {
      if (remain <= 0) break;
      if (r.left <= 0) continue;
      const t = Math.min(r.left, remain);
      alloc.push({ id: r.id, take: t });
      remain -= t;
    }
    return { alloc, taken: Math.max(0, Math.floor(Number(qty) || 0)) - remain, shortfall: remain, order: alloc.map((a) => a.id) };
  };
  const tieBad = fifoSuite(tieDesc);
  assert(tieBad >= 1, `变异体「同刻 id 降序」被抓到(${tieBad} 条失败 ≥1;改前该变异体 59/0 全绿)`);

  // 文案
  assert(fifoPlateText(3, 8) === '入库序号 3/8', `牌面文案 ${fifoPlateText(3, 8)}`);
  assert(fifoPlateText(0, 0) === '入库序号 1/1', '非法入参收敛到 1/1(不产生 NaN 文案)');
}

// =====================================================================
// §3 库存台账按批次扣减(产品侧真实消费点)
// =====================================================================
section('§3 库存台账 FIFO 扣减与守恒');
{
  const rs = createRawStock({});
  rs.receive({ spec: SPEC, origin: '河北耀华', qty: 5, at: 0 }); // R-001 最早
  rs.receive({ spec: SPEC, origin: '旗滨集团', qty: 5, at: 90 }); // R-002 最晚(但 id 在前)
  rs.receive({ spec: SPEC, origin: '山东金晶', qty: 5, at: 30 }); // R-003 居中
  const before = rs.batchesOf(SPEC).map((b) => b.left).join(',');
  assert(before === '5,5,5', `入库即整批余量(${before})`);

  const c1 = rs.consume({ spec: SPEC, qty: 12, at: 100 });
  assert(c1.allocOrder.join(',') === 'R-001,R-003,R-002', `扣减顺序 = 先入先出(${c1.allocOrder.join(',')})`);
  const leftMap = Object.fromEntries(rs.batchesOf(SPEC).map((b) => [b.id, b.left]));
  assert(leftMap['R-001'] === 0 && leftMap['R-003'] === 0 && leftMap['R-002'] === 3,
    `余量 R-001=0 / R-003=0 / R-002=3(实际 ${JSON.stringify(leftMap)})`);
  assert(rs.inventoryOf(SPEC) === 3, `聚合库存 3(实际 ${rs.inventoryOf(SPEC)})`);
  const s1 = rs.snapshot();
  assert(s1.batchTotal === 3 && s1.batchTotal === s1.inventory['3.66×2.44'], `批次余量合计 = 聚合库存(${s1.batchTotal})`);

  const c2 = rs.consume({ spec: SPEC, qty: 9, at: 200 });
  assert(c2.qty === 3 && c2.shortage === 6, `不足防御:只取到 3、shortage 6(实际 ${c2.qty}/${c2.shortage})`);
  assert(c2.allocOrder.join(',') === 'R-002', '不足时只动剩余批次');
  const s2 = rs.snapshot();
  assert(s2.batchTotal === 0 && s2.inventory['3.66×2.44'] === 0, '清零后批次余量与库存同为 0');
  assert(s2.batches['3.66×2.44'].every((b) => b.left === 0), '批次行保留(left=0,历史可追溯,不删行)');

  // batchesOf 返回副本:调用方改它不得污染台账
  const copy = rs.batchesOf(SPEC);
  copy[0].left = 999;
  assert(rs.snapshot().batches['3.66×2.44'][0].left === 0, 'batchesOf 返回副本(改动不污染台账)');

  // 相邻规格互不串扣
  const rs2 = createRawStock({});
  const S2 = { x: 3.3, z: 2.14 };
  rs2.receive({ spec: SPEC, qty: 4, at: 0 });
  rs2.receive({ spec: S2, qty: 4, at: 1 });
  const c3 = rs2.consume({ spec: S2, qty: 2, at: 5 });
  assert(c3.allocOrder.length === 1 && rs2.inventoryOf(SPEC) === 4 && rs2.inventoryOf(S2) === 2, '规格隔离:只扣同规格批次');
}

// =====================================================================
// §4 堆场作业分区与序号牌配置契约(绝对界限,非"与同源量比较")
// =====================================================================
section('§4 待检区 / 破损区落位与安全色');
{
  const Z = RAWYARD.zone;
  const S = RAWYARD.stack;
  assert(!!Z && !!Z.det && !!Z.dmg, '配置存在 zone.det / zone.dmg');
  // 架区 z 向占用(守卫独立复算:包厚 = (n-1)·(t+垫纸) + t;包组外缘 = zOff + 半厚 + 最大偏移)
  const pkgT = (S.n - 1) * (S.t + S.padT) + S.t;
  const offMax = ((S.packsPerSide - 1) / 2) * (pkgT + S.packGap) + pkgT / 2;
  const rackZmax = S.zOff + offMax + pkgT / 2; // 绝对界限:架区 |z| ≤ rackZmax
  // 北主干道:世界 z=-25,堆场中心 z=-30 → 局部中心线 z=+5;双向车道按最小净宽 6m 取 ±3m
  // (2026-11-29 M2 P2:改前只判 |z| 的近/远侧,把分区搬到车道侧(局部 z=+2.9)时 7 条断言全绿)
  const LANE_LO = 5 - 3;
  const LANE_HI = 5 + 3;
  for (const [key, zc] of [['det', Z.det], ['dmg', Z.dmg]]) {
    const z0 = zc.z - zc.d / 2;
    const z1 = zc.z + zc.d / 2;
    assert(z1 <= LANE_LO || z0 >= LANE_HI, `${key} 区 z [${z0.toFixed(2)}, ${z1.toFixed(2)}] 不压北主干道带 [${LANE_LO}, ${LANE_HI}]`);
    // 两区都在架区之外的同一侧(z 为负),判据用**绝对距离**:近架区一侧的 |z| 边
    // 必须比架区外缘再远 1.0m 以上;远侧不得越出堆场 z 边界(±7m)。
    const near = Math.abs(zc.z) - zc.d / 2;
    const far = Math.abs(zc.z) + zc.d / 2;
    assert(near > rackZmax + 1.0, `${key} 区近架侧 |z| ${near.toFixed(2)}m 距架区外缘 ${rackZmax.toFixed(2)}m ≥ 1.0m 通道`);
    assert(far < 6.9, `${key} 区远侧 |z| ${far.toFixed(2)}m 未越堆场边界(±7m)`);
    // 走廊在 x=-53(内侧面 -52.25 → 相对 -3.25),分区不得压到走廊下
    assert(zc.x - zc.w / 2 >= -3.2 && zc.x + zc.w / 2 < 3.95, `${key} 区 x ∈ [${(zc.x - zc.w / 2).toFixed(2)}, ${(zc.x + zc.w / 2).toFixed(2)}] 避西侧参观走廊(-3.25)与堆场东界(4.0)`);
    assert(Z.lineW >= 0.08 && Z.lineW <= 0.15, `${key} 区域线宽 ${Z.lineW}m ∈ [0.08,0.15](厂区通行区域线常用 100mm)`);
    assert(zc.wLine > 0, `${key} 线色已定义`);
  }
  // 两区不重叠(沿 z 前后排布,之间留人行通道 ≥0.8m)
  const gapZ = (Math.abs(Z.dmg.z) - Z.dmg.d / 2) - (Math.abs(Z.det.z) + Z.det.d / 2);
  assert(gapZ >= 0.8, `两区间通道 ${gapZ.toFixed(2)}m ≥ 0.8m`);
  // GB 2894-2025 语义:待检 = 黄(红绿分量低、红>蓝),破损 = 红(红显著高于绿/蓝)
  const ch = (v, s) => (v >> s) & 0xff;
  const det = Z.det.wLine, dmg = Z.dmg.wLine;
  assert(ch(det, 16) > 150 && ch(det, 8) > 120 && ch(det, 0) < 90, `待检区线色 #${det.toString(16)} 属黄(注意/警告)`);
  assert(ch(dmg, 16) > 150 && ch(dmg, 8) < 100 && ch(dmg, 0) < 100, `破损区线色 #${dmg.toString(16)} 属红(禁止/危险)`);
  assert(Z.det.plate === '待检区' && Z.dmg.plate === '破损区', '区名文案与审计 D2 用词一致(待检区/破损区)');
  // 待检板放得进区内:板宽 + 立柱余量 < 区内净宽,板高 < 立柱高
  assert(Z.det.packW + 0.2 < Z.det.w - 2 * Z.lineW, `待检板宽 ${Z.det.packW}m + 立柱余量 ≤ 区内净宽 ${(Z.det.w - 2 * Z.lineW).toFixed(2)}m`);
  assert(Z.det.packH <= Z.det.rackH, `待检板高 ${Z.det.packH}m ≤ 检验架立柱高 ${Z.det.rackH}m`);
  assert(Z.det.packN >= 1 && Z.det.packN <= 5, `待检包片数 ${Z.det.packN} ∈ [1,5](拆包抽检口径)`);
  assert(Z.dmg.binW < Z.dmg.w - Z.lineW * 2 && Z.dmg.binD < Z.dmg.d - Z.lineW * 2, '废料框完全落在破损区涂装内');
}

section('§5 包级序号牌规格与入库时刻表');
{
  const F = RAWYARD.fifo;
  const packCount = RAWYARD.rack.xPos.length * 2 * RAWYARD.stack.packsPerSide;
  assert(!!F, '配置存在 fifo 段');
  assert(Array.isArray(F.inbound) && F.inbound.length === packCount, `入库时刻表 ${F.inbound ? F.inbound.length : 0} 条 = 包数 ${packCount}`);
  assert(new Set(F.inbound).size === F.inbound.length, '入库时刻互不相同(不靠 id 兜底排序)');
  const seq = packFifoSequence(F.inbound.map((at, i) => ({ id: `p${i}`, inboundAt: at })));
  assert(seq.duplicateIds.length === 0 && seq.tieCount === 0, '序号表无重名/无同刻');
  const perm = Object.values(seq.seqOf).sort((a, b) => a - b).join(',');
  assert(perm === Array.from({ length: packCount }, (_, i) => i + 1).join(','), `序号为 1..${packCount} 的排列`);
  // 关键:序号必须 ≠ 物理创建顺序(否则"只按遍历顺序编号"也能过)
  const notSeqOrder = Object.entries(seq.seqOf).some(([id, n]) => Number(id.slice(1)) + 1 !== n);
  assert(notSeqOrder, 'FIFO 序号与物理顺序不同(证伪"按遍历顺序编号")');
  // 牌面尺寸:可读且不盖住整块板(0.2~0.6m 宽 / 0.1~0.3m 高);挂位改为**包顶面上方**
  assert(F.plateW >= 0.2 && F.plateW <= 0.6 && F.plateH >= 0.1 && F.plateH <= 0.3, `牌面 ${F.plateW}×${F.plateH}m 在可读区间`);
  assert(F.topLift > 0.01 && F.topLift < 0.15, `牌心高于板顶 ${F.topLift}m ∈ (0.01,0.15)(贴顶不悬空)`);
  // 相邻包顶牌不重叠:牌沿 Z 0.16,包间中心距 pkgT+packGap > 牌深 ⇒ 俯视互不遮挡
  const S5 = RAWYARD.stack;
  const pkgT5 = (S5.n - 1) * (S5.t + S5.padT) + S5.t; // 一包厚度(守卫独立复算)
  const gapZ2 = pkgT5 + S5.packGap;
  assert(gapZ2 > F.plateH + 0.02, `相邻包顶中心距 ${gapZ2.toFixed(3)}m > 牌深 ${F.plateH}+0.02 ⇒ 俯视互不遮挡`);
  // 源码级消费:两个 FIFO 消费者必须调用同一比较器(防再次各自持一份)
  const src = readFileSync(new URL('../src/sim/raw-yard.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const calls = (code.match(/sort\(compareFifo\)/g) || []).length;
  assert(calls === 2, `源码中 sort(compareFifo) 出现 ${calls} 次 = 2(两个消费者共用单一比较器)`);
  assert(compareFifo({ at: 5, id: 'B' }, { at: 5, id: 'A' }) > 0, '比较器同刻按 id 升序(A 在前)');
}

// =====================================================================
// §6 变异体:分区挪到架区必须被抓(同一落位判据集)
// =====================================================================
section('§6 分区落位变异体反证');
{
  const S = RAWYARD.stack;
  const pkgT = (S.n - 1) * (S.t + S.padT) + S.t;
  const offMax = ((S.packsPerSide - 1) / 2) * (pkgT + S.packGap) + pkgT / 2;
  const rackZmax = S.zOff + offMax + pkgT / 2;
  function placementFails(zone) {
    let bad = 0;
    const near = Math.abs(zone.det.z) - zone.det.d / 2;
    if (!(near > rackZmax + 1.0)) bad += 1;
    if (!(Math.abs(zone.det.z) + zone.det.d / 2 < 6.9)) bad += 1;
    if (!(zone.det.x - zone.det.w / 2 >= -3.2 && zone.det.x + zone.det.w / 2 < 3.95)) bad += 1;
    const gapZ = (Math.abs(zone.dmg.z) - zone.dmg.d / 2) - (Math.abs(zone.det.z) + zone.det.d / 2);
    if (!(gapZ >= 0.8)) bad += 1;
    const z0 = zone.det.z - zone.det.d / 2;
    const z1 = zone.det.z + zone.det.d / 2;
    if (!(z1 <= 2 || z0 >= 8)) bad += 1; // 北主干道带 [2,8]
    return bad;
  }
  const good = placementFails(RAWYARD.zone);
  assert(good === 0, `合法落位 0 失败(实际 ${good})`);
  const moved = { det: { ...RAWYARD.zone.det, z: -0.6 }, dmg: { ...RAWYARD.zone.dmg, z: -2.0 } };
  assert(placementFails(moved) >= 2, `变异体「待检区移到架区下」被抓到(${placementFails(moved)} 条失败)`);
  const squeezed = { det: { ...RAWYARD.zone.det, x: -1.8, w: 3.6 }, dmg: { ...RAWYARD.zone.dmg } };
  const squeezedBad = placementFails(squeezed) + (squeezed.det.x - squeezed.det.w / 2 >= -3.2 ? 0 : 1);
  assert(squeezedBad >= 1, `变异体「待检区西移压参观走廊」被抓到(${squeezedBad} 条失败)`);
  const outOfYard = { det: { ...RAWYARD.zone.det, z: -6.4 }, dmg: { ...RAWYARD.zone.dmg } };
  assert(placementFails(outOfYard) >= 1, `变异体「待检区外移到堆场边界外」被抓到(${placementFails(outOfYard)} 条失败)`);
  const tooNear = { det: { ...RAWYARD.zone.det, z: -2.6 }, dmg: { ...RAWYARD.zone.dmg } };
  assert(placementFails(tooNear) >= 1, `变异体「待检区贴到架区(通道不足 1m)」被抓到(${placementFails(tooNear)} 条失败)`);
  const intoLane = { det: { ...RAWYARD.zone.det, z: 2.9 }, dmg: { ...RAWYARD.zone.dmg } };
  assert(placementFails(intoLane) >= 1, `变异体「待检区搬进北主干道带」被抓到(${placementFails(intoLane)} 条失败)`);
}

// =====================================================================
console.log(`\n结果：${ok} 通过 / ${fail} 失败`);
if (fail) { console.log(log.join('\n')); process.exitCode = 1; }
