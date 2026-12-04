// S4 · L2 结构修正 ② 行车牛腿承轨 + 双梁 —— 几何冒烟测试(node 可跑,无需 WebGL)
// 校验:CRANE 配置(轨心内移 inset / 双梁 gap / 牛腿 corbel)就绪;createOverheadCrane
//   几何(双主梁×2、端梁×2、行走轮×4、承轨梁×2、钢轨×2、牛腿 corbel 对齐谷线钢柱
//   z=±20 且数量与柱列一致);坐标有限且不出界;craneCycle 纯函数仍可用。
import * as THREE from 'three';
import { createOverheadCrane, craneCycle } from '../src/factory/equipment/overhead-crane.js';
import { CRANE, BUILDING, SITE } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
const ok = (c, m) => {
  if (c) { pass++; console.log(`  ✓ ${m}`); }
  else { fail++; console.error(`  ✗ ${m}`); }
};

console.log('— S4 ② CRANE 配置契约 —');
ok(typeof CRANE.track.inset === 'number' && CRANE.track.inset > 0, `轨心内移 inset 配置存在 >0(实际 ${CRANE.track.inset})`);
ok(Math.abs(CRANE.track.z - (20 - CRANE.track.inset)) < 1e-6, `轨心 z=±(20-inset)=±${20 - CRANE.track.inset}(实际 ±${CRANE.track.z})`);
ok(typeof CRANE.girder.gap === 'number' && CRANE.girder.gap > 0, `双梁间距 gap 配置存在 >0(实际 ${CRANE.girder.gap})`);
const cb = CRANE.corbel || {};
ok(cb.proj > 0 && cb.w > 0 && cb.h > 0 && cb.webH > 0 && cb.webT > 0, `牛腿 corbel 配置齐全(proj=${cb.proj}/w=${cb.w}/h=${cb.h}/webH=${cb.webH}/webT=${cb.webT})`);
ok(CRANE.endbeam && typeof CRANE.endbeam.w === 'number' && typeof CRANE.endbeam.h === 'number', '端梁截面配置存在(沿 X 长度由双梁间距派生)');

console.log('— S4 ② 几何构建(谷线钢柱对齐)—');
// 谷线钢柱(z=±20)X 位置集合(与 building.js addColumns 同式)
const W = SITE.buildingWidth, bay = BUILDING.bay;
const colX = [];
for (let x = -W / 2 + bay; x <= W / 2 - bay + 1e-6; x += bay) colX.push(Math.round(x * 100) / 100);
const corbelExpect = colX.length * 2; // 每侧每柱一个牛腿(托板+腹板)
ok(colX.length > 0, `谷线钢柱 X 数量 = ${colX.length}(W=${W},bay=${bay})`);

const scene = new THREE.Scene();
let built = false, buildErr = null;
try { createOverheadCrane(scene); built = true; } catch (e) { buildErr = e; }
ok(built, `createOverheadCrane 构建无异常${buildErr ? ' -> ' + buildErr.message : ''}`);

let girders = 0, endbeams = 0, wheels = 0, beams = 0, rails = 0, corbels = 0, webs = 0;
let nan = 0, maxAbsZ = 0, maxY = 0;
const corbelXZ = [];
scene.traverse((o) => {
  if (o.name === '主梁') girders++;
  else if (o.name === '端梁') endbeams++;
  else if (o.name === '行走轮') wheels++;
  else if (o.name === '行车承轨梁') beams++;
  else if (o.name === '轨道钢轨') rails++;
  else if (o.name === '行车牛腿') corbels++;
  else if (o.name === '行车牛腿腹板') webs++;
  if (o.isMesh) {
    const p = o.position;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) nan++;
    maxAbsZ = Math.max(maxAbsZ, Math.abs(p.z));
    maxY = Math.max(maxY, p.y);
  }
});
ok(girders === 2, `主梁 = 2(双梁,实际 ${girders})`);
ok(endbeams === 2, `端梁 = 2(实际 ${endbeams})`);
ok(wheels === 4, `行走轮 = 4(四角骑双轨,实际 ${wheels})`);
ok(beams === 2, `承轨梁 = 2(两侧,实际 ${beams})`);
ok(rails === 2, `轨道钢轨 = 2(实际 ${rails})`);
ok(corbels === corbelExpect, `牛腿托板 = ${corbelExpect}(每谷线钢柱 1,实际 ${corbels})`);
ok(webs === corbelExpect, `牛腿腹板 = ${corbelExpect}(与托板同数,实际 ${webs})`);

// 牛腿位置对齐谷线钢柱:x ∈ 谷线钢柱集合、z ≈ ±20(柱线)、y ≈ 轨底(track.y - corbel.h/2)
scene.traverse((o) => {
  if (o.name === '行车牛腿') corbelXZ.push({ x: Math.round(o.position.x * 100) / 100, z: Math.round(o.position.z * 100) / 100 });
});
let corbelAligned = true, corbelEdgeOk = true;
const colFace = 20 - BUILDING.column.d / 2; // 谷线钢柱内面 z(±colFace)
for (const c of corbelXZ) {
  if (!colX.some((cx) => Math.abs(cx - c.x) < 1e-6)) corbelAligned = false;
  // 牛腿为挂柱内侧的 L 形托板,外缘(朝柱一侧)应接柱内面 ±colFace
  const sgn = c.z >= 0 ? 1 : -1;
  const outerEdge = c.z + sgn * (CRANE.corbel.proj / 2);
  if (Math.abs(Math.abs(outerEdge) - colFace) > 1e-6) corbelEdgeOk = false;
}
ok(corbelAligned, `全部牛腿 x 对齐谷线钢柱 X 集合(${[...new Set(corbelXZ.map(c=>c.x))].length} 个 X 位)`);
ok(corbelEdgeOk, `全部牛腿外缘接谷线钢柱内面 z=±${colFace.toFixed(2)}(牛腿挂柱内侧)`);

ok(nan === 0, `全部 mesh 坐标有限(无 NaN,实际 ${nan})`);
ok(maxAbsZ <= 20.5, `牛腿/轨道不出界(|z|≤20.5,实际 ${maxAbsZ.toFixed(2)})`);
ok(maxY > CRANE.track.y && maxY < CRANE.track.y + 3, `桥架标高合理(轨 y=${CRANE.track.y}, 顶 ${maxY.toFixed(2)})`);

// craneCycle 纯函数仍可用(节拍未因结构改动破坏)
const ph = craneCycle(0, CRANE);
ok(Number.isFinite(ph.x) && Number.isFinite(ph.ropeLen) && Number.isFinite(ph.trolleyZ), `craneCycle(0) 输出有限(x=${ph.x?.toFixed?.(2)},rope=${ph.ropeLen?.toFixed?.(3)})`);

console.log('---');
console.log(`test-s4-crane: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
