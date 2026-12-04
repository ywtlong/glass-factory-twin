// 厂房屋盖分跨剖面(沿进深 Z 方向)—— 全厂唯一事实源
// ---------------------------------------------------------------------------
// 设计依据:真实钢结构厂房多跨连续屋盖规律(沿进深分跨,每跨独立双坡,脊线平行
//   厂房长轴 X,跨间设内柱支承天沟/内天沟)。S4 · L2 结构修正(溯源
//   docs/authenticity-iteration-plan.md §S4 + U-14 迭代策略)将"80m 单跨屋架"改为
//   "2~4 跨 + 柱列落通道轴线 + 檩条"。为避免"单脊 z=0"假设拓扑漂移,本模块集中
//   描述屋盖几何,building.js / pv-system.js / vent-system.js 统一从此读取,改一处
//   全局一致。
// 约定:本模块零 THREE 依赖,可被 node 测试直接 import(无需 DOM/WebGL 垫片)。
import { SITE, BUILDING } from '../config/factory-layout.js';

// 由 SITE/BUILDING 构建屋盖剖面(纯函数,便于测试与复用)
export function buildRoofProfile(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const D = Number.isFinite(o.D) ? o.D : SITE.buildingDepth;            // 80 (Z 向总进深)
  const eaveY = Number.isFinite(o.eaveY) ? o.eaveY : BUILDING.eaveHeight; // 12
  const riseY = Number.isFinite(o.riseY) ? o.riseY : BUILDING.roofRise;   // 5
  const spans = Math.max(2, Math.min(4, Math.floor(o.spans != null ? o.spans : (BUILDING.spans || 4)))); // 2~4 跨
  const spanW = D / spans;
  const half = spanW / 2;
  const spanDefs = [];
  for (let i = 0; i < spans; i++) {
    const z0 = -D / 2 + i * spanW;
    const z1 = z0 + spanW;
    spanDefs.push({ index: i, z0, z1, ridgeZ: (z0 + z1) / 2, eaveY, riseY });
  }
  // 脊线 z(供通风器/采光带/检修走道落位)
  const ridgeZs = spanDefs.map((s) => s.ridgeZ);
  // 天沟/内柱(谷线)位置:首跨起点 + 每跨末端
  const valleyZs = [spanDefs[0].z0];
  for (const s of spanDefs) valleyZs.push(s.z1);
  const peakY = eaveY + riseY;                 // 17
  const slope = Math.atan2(riseY, half);       // 每跨屋面坡度(Half=10 → ~26.57°)
  return {
    D, eaveY, riseY, spans, spanW, half,
    spanDefs, ridgeZs, valleyZs, peakY, slope,
  };
}

// 全厂默认屋盖(由配置事实源派生)
export const ROOF = buildRoofProfile();

// 给定 z 落在哪一跨
export function spanAt(z) {
  for (const s of ROOF.spanDefs) {
    if (z >= s.z0 - 1e-9 && z <= s.z1 + 1e-9) return s;
  }
  // 越界外推(防御):取最近一端跨
  return z < ROOF.spanDefs[0].z0
    ? ROOF.spanDefs[0]
    : ROOF.spanDefs[ROOF.spanDefs.length - 1];
}

// 屋面表面高度(任意 z),多跨分段线性,谷线处 = eaveY、脊线处 = peakY
export function roofY(z) {
  const s = spanAt(z);
  return s.eaveY + s.riseY * (1 - Math.abs(z - s.ridgeZ) / ROOF.half);
}

// 屋面坡度(跨内恒定)
export function roofSlope() {
  return ROOF.slope;
}
