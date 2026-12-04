// T-113 原片取片车(Loading Cart,P2-2 原片架→上片台连接 / 闭环 P2-1 取片车)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-loading-cart.mjs(配置契约 + 派生落位约束,零 THREE)
import { LOADING_CARTS, RAWYARD, STOCKYARD } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① LOADING_CARTS 配置契约(阵列/坐标/往返参数/取片车+上料台配色齐备)');
ok(Array.isArray(LOADING_CARTS) && LOADING_CARTS.length >= 1, `LOADING_CARTS 为数组且 ≥1 座(实际 ${LOADING_CARTS ? LOADING_CARTS.length : '缺失'})`);
let idx = 0;
for (const c of LOADING_CARTS) {
  idx++;
  ok(c.id && c.name, `第 ${idx} 座取片车 id/name 齐备(${c.id})`);
  ok(c.pos && Number.isFinite(c.pos.x) && Number.isFinite(c.pos.z), `第 ${idx} 座落位 finite(x=${c.pos?.x},z=${c.pos?.z})`);
  ok(c.travel > 0 && typeof c.speed === 'number', `第 ${idx} 座往返 travel=${c.travel}/speed=${c.speed}`);
  ok(c.tableLen > 0 && c.tableWid > 0, `第 ${idx} 座上料台形态 tableLen=${c.tableLen}/tableWid=${c.tableWid}`);
  ok(c.chassisColor && c.wheelColor && c.mastColor && c.carrierColor && c.glassColor && c.tableColor && c.tableRoller, `第 ${idx} 座配色齐备(底盘/轮/立柱/载架/玻璃/台/台辊)`);
}

console.log('② 落位约束(由堆场区界与作业分区**派生**,不再写死 T-136 旧坐标)');
// U-19-D 阶段一补漏(2026-11-29):旧断言写死 `x∈[-50,-48] 且 z∈[-36,-34]`(T-136 时的
//  "首架 z=-35.5 南侧空地"),该依据在 U-19-A 把两架改为沿 X 背靠背(中心 z=-30)后已失效;
// 而阶段一把待检/破损区放进同一片空地时,仍以死坐标为准 ⇒ 上料台整块站进待检区 2.75㎡、
// 取片车穿破损区 2.87㎡(**判据锁的是旧事实,不是真实约束**)。
// 换据(不削弱):改为"不压分区、不出堆场界、仍在 2 号架跨度内"三条派生约束,
//   真机三维净距由 `scripts/test-cart-zone-clearance.mjs`(真实几何)负责。
const yardMinX = STOCKYARD.x - STOCKYARD.length / 2;
const yardMaxX = STOCKYARD.x + STOCKYARD.length / 2;
const yardMinZ = STOCKYARD.z - STOCKYARD.width / 2;
const zoneMaxX = Math.max(
  RAWYARD.pos.x + RAWYARD.zone.det.x + RAWYARD.zone.det.w / 2,
  RAWYARD.pos.x + RAWYARD.zone.dmg.x + RAWYARD.zone.dmg.w / 2,
);
const rack2 = { min: RAWYARD.pos.x + RAWYARD.rack.xPos[1] - RAWYARD.rack.len / 2, max: RAWYARD.pos.x + RAWYARD.rack.xPos[1] + RAWYARD.rack.len / 2 };
for (const c of LOADING_CARTS) {
  const halfW = c.tableLen / 2 + 0.06; // 上料台真实半宽比 tableLen/2 略大(辊道端头),留 60mm 余量
  ok(c.pos.x - halfW >= zoneMaxX + 0.10, `取片车/上料台西缘 ${(c.pos.x - halfW).toFixed(2)} ≥ 分区东界 ${zoneMaxX.toFixed(2)}+0.10(不压待检/破损区)`);
  ok(c.pos.x + halfW <= yardMaxX - 0.10, `取片车/上料台东缘 ${(c.pos.x + halfW).toFixed(2)} ≤ 堆场东界 ${yardMaxX.toFixed(2)}-0.10`);
  ok(c.pos.z - (c.travel / 2 + 0.85) >= yardMinZ + 0.10, `取片车最南 ${(c.pos.z - c.travel / 2 - 0.85).toFixed(2)} ≥ 堆场南界 ${yardMinZ.toFixed(2)}+0.10(车体半长 0.85)`);
  // M2 Q5（换据不得削弱）：原 T-136 断言是一个闭区间，含"Z 北界"；换成 4 条派生约束时
  //   漏掉了北侧 ⇒ pos.z=-24(压包垛) 在老断言下红、在新 4 条下全绿（靠新守卫兜住）。
  //   这里补回北界：取片车行程最北端必须留在架区中心线以南 ≥0.5m（推导自 RAWYARD.pos.z）。
  ok(c.pos.z + c.travel / 2 + 0.85 <= RAWYARD.pos.z - 0.50, `取片车最北 ${(c.pos.z + c.travel / 2 + 0.85).toFixed(2)} ≤ 架区中心 ${RAWYARD.pos.z.toFixed(2)}-0.50(不压包垛)`);
  ok(c.pos.x > rack2.min && c.pos.x < rack2.max, `取片车 x=${c.pos.x} 落在 2 号架跨度 [${rack2.min.toFixed(1)},${rack2.max.toFixed(1)}] 内(取片来源不变)`);
}

console.log('③ U-19-F 取片位贴面 / 上料台脱离行程(由 tableZ·cupReach 派生,不写死世界坐标)');
// 背景(2026-11-30):改前 `table.z = +travel/2` 与"装载位"是同一个 z ⇒ 车到北端时
//   车体与台体**重叠 1.65 m**;吸盘梁还挂在滑座后方、面朝 -Z(背对原片架)。两条都靠
//   "几何巧合"活着,配置层完全看不出来 ⇒ 这里补 4 条**配置口径**断言(真机三维由
//   `test-cart-zone-clearance.mjs` 负责,两处口径独立,不互相顶替)。
for (const c of LOADING_CARTS) {
  ok(Number.isFinite(c.tableZ) && Number.isFinite(c.cupReach) && Array.isArray(c.cupYs) && c.cupYs.length === 3,
    `第 ${idx} 座新增契约齐备(tableZ=${c.tableZ} cupReach=${c.cupReach} cupYs=${JSON.stringify(c.cupYs)})`);
  // 台体北缘必须在**装载位车体最南面之外**(留 0.05m):tableZ + tableWid/2 ≤ -(travel/2 + 0.85) - 0.05
  const tableNorthEdge = c.tableZ + c.tableWid / 2;
  const cartSouthAtLoad = -(c.travel / 2 + 0.85);
  ok(tableNorthEdge <= cartSouthAtLoad - 0.05,
    `上料台北缘 ${tableNorthEdge.toFixed(2)} ≤ 装载位车体最南 ${cartSouthAtLoad.toFixed(2)}-0.05(台体在行程之外)`);
  // 贴面口径:取片位车体前立面 = pos.z + travel/2 + 0.85;吸盘面再前伸 cupReach + 0.01(唇口)
  const cartFaceAtPick = c.pos.z + c.travel / 2 + 0.85;
  const cupFace = cartFaceAtPick + c.cupReach + 0.01;
  ok(cupFace > cartFaceAtPick + 0.30,
    `吸盘面前伸 ${(c.cupReach + 0.01).toFixed(2)}m > 0.30m(要越过垛底垫木 0.36m 深的包底托垫才够到玻璃面)`);
  ok(c.pos.z + c.travel / 2 + 0.85 <= RAWYARD.pos.z - 0.50, `贴面后车体前立面 ${(cartFaceAtPick).toFixed(3)} 仍不压包垛(架区中心 ${RAWYARD.pos.z}-0.50)`);
}

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
