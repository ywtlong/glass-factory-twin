// T-112 钢化前汇流排片滚台(Merge Table,P1-2 卧式理片+汇流)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-merge-table.mjs(纯配置契约,无需构建/零 THREE)
import { MERGE_TABLES } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MERGE_TABLES 配置契约(阵列/坐标/多列滚筒形态/汇流参数齐备)');
ok(Array.isArray(MERGE_TABLES) && MERGE_TABLES.length >= 1, `MERGE_TABLES 为数组且 ≥1 座(实际 ${MERGE_TABLES ? MERGE_TABLES.length : '缺失'})`);
let idx = 0;
for (const m of MERGE_TABLES) {
  idx++;
  ok(m.id && m.name, `第 ${idx} 座汇流滚台 id/name 齐备(${m.id})`);
  ok(m.pos && Number.isFinite(m.pos.x) && Number.isFinite(m.pos.z), `第 ${idx} 座落位 finite(x=${m.pos?.x},z=${m.pos?.z})`);
  ok(m.width > 0 && m.depth > 0 && m.rows > 0, `第 ${idx} 座滚筒台形态 width=${m.width}/depth=${m.depth}/rows=${m.rows}`);
  ok(m.rollerR > 0 && typeof m.rollerSpin === 'number', `第 ${idx} 座辊筒 rollerR=${m.rollerR}/rollerSpin=${m.rollerSpin}`);
  ok(m.frameColor && m.rollerColor && m.guardColor && m.glassColor, `第 ${idx} 座配色齐备(钢架/辊筒/护栏/玻璃)`);
}

console.log('② 落位在钢化上片台正南、过桥末端前方(中央纵道北段,z∈[-13,-10] 且 x≈0,不穿模桥/上片台)');
let placed = true;
for (const m of MERGE_TABLES) {
  if (!(m.pos.z >= -13 && m.pos.z <= -10 && Math.abs(m.pos.x) <= 2)) placed = false;
}
ok(placed, `所有汇流滚台落在钢化前汇流区(z∈[-13,-10] 且 x≈0)`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
