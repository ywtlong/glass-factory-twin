// T-108 立式理片笼(Harp Rack,P1-1)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-harp-rack.mjs(纯配置契约,无需构建/零 THREE)
import { HARP_RACKS } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① HARP_RACKS 配置契约(阵列/坐标/形态参数齐备)');
ok(Array.isArray(HARP_RACKS) && HARP_RACKS.length >= 1, `HARP_RACKS 为数组且 ≥1 座(实际 ${HARP_RACKS ? HARP_RACKS.length : '缺失'})`);
let idx = 0;
for (const h of HARP_RACKS) {
  idx++;
  ok(h.id && h.name, `第 ${idx} 座理片笼 id/name 齐备(${h.id})`);
  ok(h.pos && Number.isFinite(h.pos.x) && Number.isFinite(h.pos.z), `第 ${idx} 座落位 finite(x=${h.pos?.x},z=${h.pos?.z})`);
  ok(h.cols >= 2 && h.slotPitch > 0, `第 ${idx} 座槽位 cols=${h.cols}/slotPitch=${h.slotPitch}`);
  ok(h.slotH > 1 && h.slotD > 0 && h.tilt >= 0 && h.tilt <= 30, `第 ${idx} 座形态 slotH=${h.slotH}/slotD=${h.slotD}/tilt=${h.tilt}`);
  ok(h.frameColor && h.pvcColor && h.glassColor, `第 ${idx} 座配色齐备(钢架/PVC/玻璃)`);
  ok(typeof h.glassCount === 'number' && h.glassCount >= 0, `第 ${idx} 座占位玻璃数 glassCount=${h.glassCount}`);
}

console.log('② 切割理片笼不与过桥穿模(切笼 z<-12)、钢化/中空理片笼落位合理');
// 桥几何(bridge-cut-edge)z 范围 [-12, 4];切割理片笼须落 z<-12 不穿模
// 钢化/中空理片笼(非切笼)须为有限坐标且 z>-12(在厂房中南部,远离切割桥)
let cutOk = true, otherOk = true;
for (const h of HARP_RACKS) {
  if (h.id.indexOf('harp-cut') === 0) { if (!(h.pos.z < -12)) cutOk = false; }
  else { if (!(Number.isFinite(h.pos.x) && Number.isFinite(h.pos.z) && h.pos.z > -12)) otherOk = false; }
}
ok(cutOk, `切割理片笼全部落位 z<-12(避开桥几何 z≥-12)`);
ok(otherOk, `钢化/中空理片笼落位合理(有限坐标且 z>-12)`);

console.log('③ P1-3 / P1-4 新理片笼 id 齐备');
const ids = HARP_RACKS.map((h) => h.id);
ok(ids.includes('harp-temp-1') && ids.includes('harp-temp-2'), `P1-3 钢化后缓存理片笼(harp-temp-1/2)存在`);
ok(ids.includes('harp-ig-pair'), `P1-4 中空入口配对理片笼(harp-ig-pair)存在`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
