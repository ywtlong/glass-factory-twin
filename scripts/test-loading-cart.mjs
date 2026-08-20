// T-113 原片取片车(Loading Cart,P2-2 原片架→上片台连接 / 闭环 P2-1 取片车)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-loading-cart.mjs(纯配置契约,无需构建/零 THREE)
import { LOADING_CARTS } from '../src/config/factory-layout.js';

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

console.log('② 落位在原片堆场(T-136 西迁后堆场中心 x=-49,z=-30,首架 z=-35.5)南侧空地');
let placed = true;
for (const c of LOADING_CARTS) {
  // T-136:取片车落在新址原片堆场首架(z=-35.5)南侧空地:x∈[-50,-48]、z∈[-36,-34]
  if (!(c.pos.x >= -50 && c.pos.x <= -48 && c.pos.z >= -36 && c.pos.z <= -34)) placed = false;
}
ok(placed, `所有取片车落在新址原片堆场取料区(x∈[-50,-48] 且 z∈[-36,-34],T-136 西迁)`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
