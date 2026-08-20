// T-109 三级沉淀池 + 循环水泵房(Water Plant,P3-1 湿法水循环)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-water-plant.mjs(纯配置契约,无需构建/零 THREE)
import { WATERPLANT } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① WATERPLANT 配置契约(阵列/坐标/三级沉淀形态/回水参数齐备)');
ok(Array.isArray(WATERPLANT) && WATERPLANT.length >= 1, `WATERPLANT 为数组且 ≥1 座(实际 ${WATERPLANT ? WATERPLANT.length : '缺失'})`);
let idx = 0;
for (const w of WATERPLANT) {
  idx++;
  ok(w.id && w.name, `第 ${idx} 座水处理设施 id/name 齐备(${w.id})`);
  ok(w.pos && Number.isFinite(w.pos.x) && Number.isFinite(w.pos.z), `第 ${idx} 座落位 finite(x=${w.pos?.x},z=${w.pos?.z})`);
  ok(w.basinW > 0 && w.basinL > 0 && w.basinH > 0 && w.gap >= 0, `第 ${idx} 座水池形态 basinW=${w.basinW}/basinL=${w.basinL}/basinH=${w.basinH}/gap=${w.gap}`);
  ok(Array.isArray(w.waterColors) && w.waterColors.length >= 3, `第 ${idx} 座三级水体配色 waterColors(${w.waterColors ? w.waterColors.length : 0} 级,浊→清)`);
  ok(w.concreteColor && w.pumpColor && w.pipeColor, `第 ${idx} 座配色齐备(混凝土/泵房/管路)`);
  ok(typeof w.impellerSpin === 'number', `第 ${idx} 座泵叶轮转速 impellerSpin=${w.impellerSpin}`);
}

console.log('② 落位在厂房西北角湿法作业旁(北主干道 z=-25 南侧、西侧边缘,不侵入产线/AGV 通道)');
// 北主干道 z=-25;理片/产线核心区在 z>-12;水处理须在 z<-12 的北侧边缘,且 x 偏西(≤-40)
let planar = true;
for (const w of WATERPLANT) {
  if (!(w.pos.z < -12 && w.pos.x <= -40)) planar = false;
}
ok(planar, `所有水处理设施落位西北角(z<-12 且 x≤-40,不侵入产线/AGV 通道)`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
