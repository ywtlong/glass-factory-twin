// S-06 磨边水雾粒子定向喷射 —— 锥形分布纯逻辑测试
// 验证 mistConeVelocity 的几何/物理性质 + mistStep 集成
import { mistConeVelocity, mistStep } from '../src/simulation/edge-anim.js';

let pass = 0, fail = 0;
function assert(cond, name, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name} ${extra}`); }
}

console.log('== S-06 mistConeVelocity 纯函数 ==');

const opts30 = { coneHalf: Math.PI / 6, speed: [0.35, 0.95], lift: 0.18 };
const N = 1000;

// 1. 主轴方向:z 分量符号 = dir
let dirMismatch = 0;
let vxRange = [Infinity, -Infinity], vyRange = [Infinity, -Infinity], vzRange = [Infinity, -Infinity];
let vxSpread = 0, vzForward = 0, vyPos = 0, vyNeg = 0;
for (let i = 0; i < N; i++) {
  const v = mistConeVelocity(1, opts30);
  if (v.vz < 0) dirMismatch++;
  if (v.vx < vxRange[0]) vxRange[0] = v.vx;
  if (v.vx > vxRange[1]) vxRange[1] = v.vx;
  if (v.vy < vyRange[0]) vyRange[0] = v.vy;
  if (v.vy > vyRange[1]) vyRange[1] = v.vy;
  if (v.vz < vzRange[0]) vzRange[0] = v.vz;
  if (v.vz > vzRange[1]) vzRange[1] = v.vz;
  vxSpread += Math.abs(v.vx);
  if (v.vz > 0) vzForward++;
  if (v.vy >= 0) vyPos++; else vyNeg++;
}
assert(dirMismatch === 0, `dir=+1 → vz 全为正(实测 ${dirMismatch}/${N})`);
assert(Math.abs(vyPos - vyNeg) < N * 0.1, `vy 对称(正 ${vyPos} / 负 ${vyNeg},差 < 10%)`);
assert(vzForward === N, `dir=+1 → vz 100% 正向(${vzForward}/${N})`);
console.log(`     范围 vx=[${vxRange[0].toFixed(3)}, ${vxRange[1].toFixed(3)}] vy=[${vyRange[0].toFixed(3)}, ${vyRange[1].toFixed(3)}] vz=[${vzRange[0].toFixed(3)}, ${vzRange[1].toFixed(3)}]`);
console.log(`     vx 平均绝对值: ${(vxSpread / N).toFixed(3)}(应接近 sin(30°)×avgSpeed/2 ≈ 0.16)`);

// 2. 主轴占比:cosθ 平均 ≥ cos(30°) = 0.866 → vz 应占 |v| 主要分量
let vAxisFrac = 0;
for (let i = 0; i < N; i++) {
  const v = mistConeVelocity(1, opts30);
  const mag = Math.hypot(v.vx, v.vy, v.vz);
  if (mag > 1e-9) vAxisFrac += v.vz / mag;
}
vAxisFrac /= N;
console.log(`     平均 cos(主轴角) = ${vAxisFrac.toFixed(3)}(应 ≥ 0.866)`);
assert(vAxisFrac >= Math.cos(Math.PI / 6) - 0.05, `主轴占比 ≥ 0.82(实测 ${vAxisFrac.toFixed(3)})`);

// 3. dir=-1 镜像
let vNeg = 0;
for (let i = 0; i < 500; i++) {
  const v = mistConeVelocity(-1, opts30);
  if (v.vz < 0) vNeg++;
}
assert(vNeg === 500, `dir=-1 → vz 全为负(实测 ${vNeg}/500)`);

// 4. 锥半角边界:30° 意味着 cosTheta ∈ [cos(30°), 1] = [0.866, 1.0]
//    即 vz 比例 = cosTheta / 1(主轴比例),vz 与全速度的夹角应 ≤ 30°
//    验证:对每个粒子求 angle = acos(vz / |v|),angle 应 ≤ coneHalf(允许极小浮点容差)
let maxAngle = 0;
for (let i = 0; i < 2000; i++) {
  const v = mistConeVelocity(1, opts30);
  const mag = Math.hypot(v.vx, v.vy, v.vz);
  if (mag < 1e-9) continue;
  const c = v.vz / mag;
  const ang = Math.acos(Math.min(1, Math.max(-1, c)));
  if (ang > maxAngle) maxAngle = ang;
}
console.log(`     最大主轴角: ${(maxAngle * 180 / Math.PI).toFixed(2)}° (应 ≤ 30°)`);
assert(maxAngle <= Math.PI / 6 + 1e-6, `所有粒子主轴角 ≤ 30°(实测 ${(maxAngle * 180 / Math.PI).toFixed(2)}°)`);

// 5. 防御:非法配置
const v1 = mistConeVelocity(1, null);
assert(Number.isFinite(v1.vx) && Number.isFinite(v1.vy) && Number.isFinite(v1.vz), 'null opts 用默认值');
const v2 = mistConeVelocity(1, { coneHalf: -1 }); // 负锥角 → 夹紧到 0
assert(Number.isFinite(v2.vz), '负 coneHalf 不崩溃(默认退化)');
const v3 = mistConeVelocity(0, opts30); // dir=0 → vz 必为 0
assert(v3.vz === 0, `dir=0 → vz=0(实测 ${v3.vz})`);

console.log('\n== S-06 mistStep 集成 ==');

// 6. 锥形接入 mistStep:重生后所有粒子的 vz/主轴角应符合锥分布
const state = {
  count: 100,
  positions: new Float32Array(100 * 3),
  velocities: new Float32Array(100 * 3),
  life: new Float32Array(100),
  origin: [0, 0, 0],
  dir: 1,
};
for (let i = 0; i < 100; i++) state.life[i] = 0; // 全部初始死亡,下次 update 必重生
const cfg = { life: [0.5, 1.0], g: 3.4, coneHalf: Math.PI / 6, speed: [0.35, 0.95], lift: 0.18 };
mistStep(state, 0.1, cfg, 1.0); // emit=1 全部重生
let maxAng = 0;
for (let i = 0; i < 100; i++) {
  const vx = state.velocities[i * 3], vy = state.velocities[i * 3 + 1], vz = state.velocities[i * 3 + 2];
  const mag = Math.hypot(vx, vy, vz);
  if (mag < 1e-9) continue;
  const c = vz / mag;
  const ang = Math.acos(Math.min(1, Math.max(-1, c)));
  if (ang > maxAng) maxAng = ang;
}
console.log(`     集成: 100 粒子最大主轴角 = ${(maxAng * 180 / Math.PI).toFixed(2)}°`);
assert(maxAng <= Math.PI / 6 + 1e-6, `mistStep 集成后主轴角 ≤ 30°`);

// 7. emit=0:全部粒子自然散去(归零)
const state2 = {
  count: 50, positions: new Float32Array(50 * 3), velocities: new Float32Array(50 * 3),
  life: new Float32Array(50), origin: [0, 0, 0], dir: 1,
};
for (let i = 0; i < 50; i++) state2.life[i] = 0;
mistStep(state2, 0.1, cfg, 0); // emit=0 不重生
let alive = 0;
for (let i = 0; i < 50; i++) if (state2.life[i] > 0) alive++;
assert(alive === 0, `emit=0 → 0 粒子存活(实测 ${alive})`);

// 8. emit=1:全部重生
const state3 = {
  count: 30, positions: new Float32Array(30 * 3), velocities: new Float32Array(30 * 3),
  life: new Float32Array(30), origin: [0, 0, 0], dir: 1,
};
for (let i = 0; i < 30; i++) state3.life[i] = 0;
const reborn = mistStep(state3, 0.1, cfg, 1.0);
assert(reborn === 30, `emit=1 → 30 粒子全部重生(实测 ${reborn})`);

// 9. 重力回落:经过多帧后 y 分量随时间下降
const state4 = {
  count: 10, positions: new Float32Array(10 * 3), velocities: new Float32Array(10 * 3),
  life: new Float32Array(10), origin: [0, 0, 0], dir: 1,
};
for (let i = 0; i < 10; i++) { state4.life[i] = 1; state4.velocities[i * 3 + 1] = 0.5; }
const yBefore = state4.velocities[1];
for (let f = 0; f < 10; f++) mistStep(state4, 0.05, cfg, 0);
const yAfter = state4.velocities[1];
assert(yAfter < yBefore, `重力回落生效(0.5 → ${yAfter.toFixed(3)})`);

// 10. dir=-1 集成:主轴反向后 vz 全为负
const state5 = {
  count: 80, positions: new Float32Array(80 * 3), velocities: new Float32Array(80 * 3),
  life: new Float32Array(80), origin: [0, 0, 0], dir: -1,
};
for (let i = 0; i < 80; i++) state5.life[i] = 0;
mistStep(state5, 0.1, cfg, 1.0);
let negVz = 0;
for (let i = 0; i < 80; i++) if (state5.velocities[i * 3 + 2] < 0) negVz++;
assert(negVz === 80, `dir=-1 集成 → 80 粒子全负 vz(实测 ${negVz})`);

// 11. 缺省 cfg.coneHalf 仍能用(默认 π/6)
const cfgNoCone = { life: [0.5, 1.0], g: 3.4, speed: [0.35, 0.95], lift: 0.18 };
const state6 = {
  count: 60, positions: new Float32Array(60 * 3), velocities: new Float32Array(60 * 3),
  life: new Float32Array(60), origin: [0, 0, 0], dir: 1,
};
for (let i = 0; i < 60; i++) state6.life[i] = 0;
let maxAng6 = 0;
mistStep(state6, 0.1, cfgNoCone, 1.0);
for (let i = 0; i < 60; i++) {
  const vx = state6.velocities[i * 3], vy = state6.velocities[i * 3 + 1], vz = state6.velocities[i * 3 + 2];
  const mag = Math.hypot(vx, vy, vz);
  if (mag < 1e-9) continue;
  const ang = Math.acos(Math.min(1, Math.max(-1, vz / mag)));
  if (ang > maxAng6) maxAng6 = ang;
}
assert(maxAng6 <= Math.PI / 6 + 1e-6, `缺省 coneHalf → 仍 ≤ 30°(实测 ${(maxAng6 * 180 / Math.PI).toFixed(2)}°)`);

console.log(`\nS-06 结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
