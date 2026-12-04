// S4 · L2 结构修正 ① 厂房多跨化 —— 纯函数/几何冒烟测试(node 可跑,无需 WebGL)
// 校验:roof-profile 唯一事实源(4 跨/4 脊/谷含 0)、building 多跨几何(屋架/檩条/谷线内柱/
//   阶梯山墙/每跨天窗)、坐标有限且不出界;并冒烟 createPV/createVentSystem 与多跨屋盖一致。
import * as THREE from 'three';
import { ROOF, roofY, buildRoofProfile } from '../src/factory/roof-profile.js';
import { createBuilding } from '../src/factory/building.js';
import { createPV } from '../src/fx/pv-system.js';
import { createVentSystem } from '../src/fx/vent-system.js';
import { VENT, PV, BUILDING } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
const ok = (c, m) => {
  if (c) { pass++; console.log(`  ✓ ${m}`); }
  else { fail++; console.error(`  ✗ ${m}`); }
};

console.log('— S4 ① roof-profile 事实源 —');
ok(ROOF.spans === 4, `屋盖跨数 = 4(实际 ${ROOF.spans})`);
ok(ROOF.ridgeZs.length === 4, `屋脊线数 = 4(实际 ${ROOF.ridgeZs.length})`);
ok(ROOF.ridgeZs[0] === -30 && ROOF.ridgeZs[1] === -10 && ROOF.ridgeZs[2] === 10 && ROOF.ridgeZs[3] === 30,
  `脊线 z = [-30,-10,10,30](实际 [${ROOF.ridgeZs.join(',')}])`);
ok(ROOF.valleyZs.length === 5, `谷线数 = 5(实际 ${ROOF.valleyZs.length})`);
ok(ROOF.valleyZs.includes(0), '中央谷线 z=0 存在(柱列落通道轴线)');
ok(Math.abs(ROOF.peakY - 17) < 1e-6, `屋脊标高 = 17m(实际 ${ROOF.peakY})`);
ok(Math.abs(ROOF.eaveY - 12) < 1e-6, `檐口标高 = 12m(实际 ${ROOF.eaveY})`);
for (const rz of ROOF.ridgeZs) ok(Math.abs(roofY(rz) - 17) < 1e-6, `roofY(脊 ${rz}) = 17(实际 ${roofY(rz).toFixed(2)})`);
for (const vz of ROOF.valleyZs) ok(Math.abs(roofY(vz) - 12) < 1e-6, `roofY(谷 ${vz}) = 12(实际 ${roofY(vz).toFixed(2)})`);
// 跨数边界钳制
ok(buildRoofProfile({ spans: 1 }).spans === 2, 'spans 下限钳制到 2');
ok(buildRoofProfile({ spans: 9 }).spans === 4, 'spans 上限钳制到 4');

console.log('— S4 ① building 多跨几何 —');
const scene = new THREE.Scene();
let built = false, buildErr = null;
try { createBuilding(scene); built = true; } catch (e) { buildErr = e; }
ok(built, `createBuilding 构建无异常${buildErr ? ' -> ' + buildErr.message : ''}`);

let truss = 0, purlin = 0, columns = 0, gables = 0, skylights = 0;
const colZ = new Set();
let nanCount = 0, maxAbsZ = 0;
const meta = scene.children.find((c) => c.name === '钢结构厂房')?.userData?.buildingMeta;
scene.traverse((o) => {
  if (o.name === '屋架') truss++;
  else if (o.name === '檩条') purlin++;
  else if (o.name === '钢柱') { columns++; colZ.add(Math.round(o.position.z * 100) / 100); }
  else if (o.name === '山墙封板') gables++;
  else if (o.name === '天窗采光带') skylights++;
  if (o.isMesh) {
    const p = o.position;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) nanCount++;
    maxAbsZ = Math.max(maxAbsZ, Math.abs(p.z));
  }
});
ok(truss > 0, `屋架榀数 > 0(实际 ${truss})`);
ok(purlin >= ROOF.spans * 2 * BUILDING.purlin.perSlope, `檩条根数充足(实际 ${purlin},期望≥${ROOF.spans * 2 * BUILDING.purlin.perSlope})`);
ok(columns > 0, `钢柱根数 > 0(实际 ${columns})`);
ok(gables === 2, `山墙封板 2 块(实际 ${gables})`);
ok(skylights === 4, `天窗采光带 4 条(每跨 1,实际 ${skylights})`);
ok(nanCount === 0, `全部 mesh 坐标有限(无 NaN,实际 ${nanCount})`);
ok(maxAbsZ <= 40.5, `建筑不出界(|z|≤40.5,实际 ${maxAbsZ.toFixed(2)})`);
// 谷线内柱:z=-20/0/20 均应出现(中央 z=0 为通道轴线柱列)
ok(colZ.has(-20) && colZ.has(0) && colZ.has(20), `谷线内柱 z∈{-20,0,20} 齐全(实际 [${[...colZ].sort((a,b)=>a-b).join(',')}])`);
ok(meta && meta.spans === 4 && meta.nTruss === truss, 'buildingMeta 记录跨数/榀数与几何一致');

console.log('— S4 ① 依赖系统一致性冒烟 —');
let pvOk = true, pvErr = null;
try { const pv = createPV(scene, PV); pvOk = !!(pv && (pv.enabled === false || pv.stats)); } catch (e) { pvErr = e; }
ok(pvOk, `createPV 多跨屋顶无异常${pvErr ? ' -> ' + pvErr.message : ''}`);
let ventOk = true, ventErr = null, ventUnits = -1;
try { const v = createVentSystem(scene, VENT); ventUnits = v.stats.ridgeUnits; ventOk = ventUnits === 32; }
catch (e) { ventErr = e; }
ok(ventOk, `createVentSystem 多脊 32 台(4 脊×8,实际 ${ventUnits})${ventErr ? ' -> ' + ventErr.message : ''}`);

console.log('---');
console.log(`test-s4-building: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
