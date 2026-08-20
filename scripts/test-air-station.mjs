// T-111 压缩空气站(Air Station,P3-2 公辅供气)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-air-station.mjs(纯配置契约,无需构建/零 THREE)
import { AIR_STATIONS } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① AIR_STATIONS 配置契约(阵列/坐标/机房+储气罐形态/供气参数齐备)');
ok(Array.isArray(AIR_STATIONS) && AIR_STATIONS.length >= 1, `AIR_STATIONS 为数组且 ≥1 座(实际 ${AIR_STATIONS ? AIR_STATIONS.length : '缺失'})`);
let idx = 0;
for (const a of AIR_STATIONS) {
  idx++;
  ok(a.id && a.name, `第 ${idx} 座空压站 id/name 齐备(${a.id})`);
  ok(a.pos && Number.isFinite(a.pos.x) && Number.isFinite(a.pos.z), `第 ${idx} 座落位 finite(x=${a.pos?.x},z=${a.pos?.z})`);
  ok(a.roomW > 0 && a.roomD > 0 && a.roomH > 0, `第 ${idx} 座机房形态 roomW=${a.roomW}/roomD=${a.roomD}/roomH=${a.roomH}`);
  ok(a.tankH > 0 && a.tankR > 0, `第 ${idx} 座储气罐形态 tankH=${a.tankH}/tankR=${a.tankR}`);
  ok(a.roomColor && a.tankColor && a.pipeColor, `第 ${idx} 座配色齐备(机房/储罐/管路)`);
  ok(typeof a.fanSpin === 'number', `第 ${idx} 座冷却风扇转速 fanSpin=${a.fanSpin}`);
}

console.log('② 落位在厂房西侧墙旁(原片堆场与产线缓冲带,x≤-40,不侵入产线/AGV 通道)');
let west = true;
for (const a of AIR_STATIONS) {
  if (!(a.pos.x <= -40)) west = false;
}
ok(west, `所有空压站落位西墙(x≤-40,不侵入产线/AGV 通道)`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
