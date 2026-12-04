// 玻璃堆栈效果冒烟测试(T-062,node 直接跑):node scripts/test-glass-stack.mjs
// 断言:
//   ① RAWYARD.stack schema:层数 ≥8、透明度 ∈(0,1)、垫纸内缩 ∈(0,1)、jitter 参数合法;
//   ② createGlassStack 返回组:玻璃片 InstancedMesh(n)+ 垫纸 InstancedMesh(n-1),
//     命名/标记/投影语义正确(片 castShadow、垫纸不投影);
//   ③ 逐片实例矩阵:无 NaN、错层 z 不越界(±posZ)、平移 ±posXY、尺寸差 ±size、
//     朝向微转 ±rotY;同 seed 完全复现、异 seed 序列不同;
//   ④ 逐片 instanceColor:n 个、值域 [0,1]、相对基调色 ±tintVar;
//   ⑤ 材质:物理玻璃(transmission=1 / opacity=配置 / DoubleSide)、垫纸塑料(色/粗糙度),
//     垫纸几何内缩 inset(宽高 = 玻璃 × inset);
//   ⑥ snapshotStacks 普查:两垛 → stacks=4 / sheets=2n / pads=2(n-1) / instanced=2;
//   ⑦ node 无 DOM 安全(glassMaterial 法线贴图 DOM 守卫,全流程不崩)。
import { RAWYARD } from '../src/config/factory-layout.js';
import { SHEET_CATALOG } from '../src/simulation/production-data.js'; // U-19-A:原片规格唯一事实源
import { createGlassStack, snapshotStacks } from '../src/fx/glass-stack.js';
import * as THREE from 'three';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}
const isFin = (v) => Number.isFinite(v);

// —— ① RAWYARD.stack schema ——
const S = RAWYARD.stack;
const RACK = RAWYARD.rack;   // U-19-A:架体几何(架长/架高/架数)
const LABEL = RAWYARD.label; // U-19-A:规格牌(逐架配齐)
ok(S.n >= 8, `每垛片数 n=${S.n}(≥8,层叠感)`);
ok(S.opacity > 0 && S.opacity < 1, `单片透明度 opacity=${S.opacity} ∈(0,1)`);
ok(S.padInset > 0 && S.padInset < 1, `垫纸内缩 padInset=${S.padInset} ∈(0,1)`);
ok(S.w > 0 && S.h > 0 && S.t > 0 && S.padT > 0, `玻璃/垫纸尺寸合法 (${S.w}×${S.h}×${S.t},垫纸 ${S.padT})`);
const J = S.jitter;
ok(J && Number.isInteger(J.seed), `jitter.seed=${J.seed}(确定性种子)`);
ok(J.posZ > 0 && J.posZ < S.t + S.padT, `jitter.posZ=${J.posZ} < 节距 ${S.t + S.padT}(不越层)`);
ok(J.posXY > 0 && J.rotY > 0 && J.size > 0 && J.tintVar > 0 && J.tintVar < 0.2, `jitter 其余参数合法 (posXY=${J.posXY}/rotY=${J.rotY}/size=${J.size}/tintVar=${J.tintVar})`);

// —— ①-2 U-19-A(2026-11-27 用户点名「流转架/原片库偏离」):原片规格与「包」单位 ——
//   判据全部可证伪:规格两套事实源、架长装不下大板、包结构缺失,任一项漂移即失败。
console.log('\n§1b U-19-A 原片规格单源 + 「包」单位 + 架长/架数几何闭合');
{
  const S0 = SHEET_CATALOG[0];
  ok(S.w === S0.x && S.h === S0.z,
    `① 原片板规格 ${S.w}×${S.h} = SHEET_CATALOG[0] ${S0.x}×${S0.z}(禁止两套规格事实源)`);
  ok(S.w > S.h, '① 大板按 3660(长)×2440(高) 立放,架长方向为长边');
  ok(RACK.len >= S.w + 0.1,
    `① 架长 ${RACK.len}m ≥ 板长 ${S.w} + 0.10m 取放余量(单侧余量 ${((RACK.len - S.w) / 2 * 1000).toFixed(0)}mm)`);
  ok(RACK.h >= S.h + 0.1 && RACK.h <= S.h + 0.5,
    `① 架高 ${RACK.h}m = 板高 ${S.h} + 0.1~0.5m 装卸余量(不空一截、也不压顶)`);
  const legAng = Math.atan2(RACK.legSpread, RACK.h);
  ok(Math.abs(legAng - S.lean) < 0.02,
    `① 玻璃靠放角 ${(S.lean * 180 / Math.PI).toFixed(1)}° ≈ 斜腿倾角 ${(legAng * 180 / Math.PI).toFixed(1)}°(玻璃才能靠住腿面,差 <1.15°)`);
  ok(Math.abs(legAng * 180 / Math.PI - 12.5) < 1.0,
    `① 斜腿倾角 ${(legAng * 180 / Math.PI).toFixed(1)}° 落在真实 A 字架区间(≈12~13°,2000×1000×2000 型反算 14°)`);
  // 架数与空地:2 架 × 架长 + 1 个架间距 = 可用 8.0m
  ok(RACK.xPos.length === 2, `① 架数 = 2(架长 3.8 后 8m 空地放不下 3 座,实际 ${RACK.xPos.length})`);
  const span = RACK.xPos[RACK.xPos.length - 1] - RACK.xPos[0] + RACK.len;
  ok(span <= 8.0 + 1e-6, `① 架组总占宽 ${span.toFixed(2)}m ≤ 8.0m 空地(不越界)`);
  ok(RACK.xPos.every((x, i) => i === 0 || x - RACK.xPos[i - 1] >= RACK.len + 0.2),
    '① 相邻架间距 ≥ 0.2m(不并架、不穿插)');
  // 「包」单位:一包 n 片,每侧 packsPerSide 包,厚度与真实有效存放厚度同量级
  const pkgT = (S.n - 1) * (S.t + S.padT) + S.t;
  const sideT = S.packsPerSide * pkgT + (S.packsPerSide - 1) * S.packGap;
  ok(S.packsPerSide >= 2, `① 每侧包数 ${S.packsPerSide} ≥ 2(真实原片以包为单位存储吊运)`);
  ok(S.n >= 10 && S.n <= 40, `① 每包片数 ${S.n} ∈ [10,40](真实原片每包量级)`);
  ok(sideT >= 0.3 && sideT <= 0.9, `① 单侧总厚 ${sideT.toFixed(3)}m ∈ [0.3,0.9](对照 L 架有效存放厚 540/690/890mm)`);
  ok(S.band && Array.isArray(S.band.at) && S.band.at.length === 2,
    `① 每包打包带 ${S.band && S.band.at ? S.band.at.length : 0} 道(真实原片包纵向两道聚酯带)`);
  ok(S.tints.length === RACK.xPos.length && LABEL.specs.length === RACK.xPos.length,
    `①  tints / label.specs / label.sizes 三处逐架配齐(${S.tints.length}/${LABEL.specs.length}/${LABEL.sizes.length} = 架数 ${RACK.xPos.length})`);
  ok(LABEL.y > RACK.h && LABEL.y - RACK.h < 0.4,
    `① 规格牌挂高 ${LABEL.y}m 略高于架顶 ${RACK.h}m(真实挂板高于板顶)`);
}

// —— ② createGlassStack 返回组/实例网格 ——
const opts = { n: S.n, w: S.w, h: S.h, t: S.t, opacity: S.opacity, tint: S.tints[0], padT: S.padT, padColor: S.pad, padInset: S.padInset, jitter: J };
const pile = createGlassStack(opts);
ok(pile.group.name === '玻璃堆垛', `堆垛组命名「玻璃堆垛」`);
ok(pile.sheets.isInstancedMesh && pile.sheets.name === '玻璃片组', `玻璃片组 InstancedMesh 命名正确`);
ok(pile.sheets.count === S.n, `玻璃片组实例数 = ${S.n}`);
ok(pile.pads.isInstancedMesh && pile.pads.name === '垫纸组', `垫纸组 InstancedMesh 命名正确`);
ok(pile.pads.count === S.n - 1, `垫纸组实例数 = ${S.n - 1}(n-1 张纸)`);
ok(pile.sheets.castShadow === true && pile.pads.castShadow === false, `片 castShadow=true、垫纸不投影(旧行为保持)`);
ok(pile.group.children.length === 2 && pile.group.children[0] === pile.sheets && pile.group.children[1] === pile.pads, `组内两实例网格(片 + 纸)`);

// —— ③ 逐片实例矩阵:无 NaN / 错层不越界 / 同 seed 复现 ——
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eul = new THREE.Euler();
const p = new THREE.Vector3();
const scl = new THREE.Vector3();
const stepZ = S.t + S.padT;
const halfN = (S.n - 1) / 2;
let allFinite = true;
for (let i = 0; i < S.n; i++) {
  const a = pile.sheets.instanceMatrix.array;
  for (let k = 0; k < 16; k++) if (!isFin(a[i * 16 + k])) allFinite = false;
  pile.sheets.getMatrixAt(i, m4);
  m4.decompose(p, q, scl);
  const dz = Math.abs(p.z - (i - halfN) * stepZ);
  ok(dz <= J.posZ + 1e-9, `片[${i}] 错层 |Δz|=${dz.toFixed(5)} ≤ posZ=${J.posZ}`);
  ok(Math.abs(p.x) <= J.posXY + 1e-9 && Math.abs(p.y - S.h / 2) <= J.posXY + 1e-9, `片[${i}] 平移 ±posXY(x=${p.x.toFixed(4)})`);
  ok(Math.abs(scl.x - 1) <= J.size + 1e-9 && Math.abs(scl.y - 1) <= J.size + 1e-9, `片[${i}] 尺寸差 ±size(sx=${scl.x.toFixed(4)})`);
  eul.setFromQuaternion(q);
  ok(Math.abs(eul.y) <= J.rotY + 1e-9, `片[${i}] 朝向微转 ±rotY(ry=${eul.y.toFixed(4)})`);
}
ok(allFinite, '全部实例矩阵无 NaN');
const pile2 = createGlassStack(opts);
ok(pile2.sheets.instanceMatrix.array.join() === pile.sheets.instanceMatrix.array.join(), `同 seed 完全复现(错层矩阵逐位一致)`);
const pile3 = createGlassStack({ ...opts, jitter: { ...J, seed: J.seed + 1 } });
ok(pile3.sheets.instanceMatrix.array.join() !== pile.sheets.instanceMatrix.array.join(), `异 seed 序列不同(错层可辨)`);

// —— ④ 逐片 instanceColor ——
ok(pile.sheets.instanceColor !== null && pile.sheets.instanceColor.count === S.n, `instanceColor ${S.n} 个(逐片着色)`);
const tint = new THREE.Color(S.tints[0]);
const col = new THREE.Color();
let colorOk = true;
for (let i = 0; i < S.n; i++) {
  pile.sheets.getColorAt(i, col);
  for (const [ch, tv] of [['r', tint.r], ['g', tint.g], ['b', tint.b]]) {
    if (col[ch] < 0 || col[ch] > 1 || Math.abs(col[ch] - tv) > tv * J.tintVar + 1e-9) colorOk = false;
  }
}
ok(colorOk, `逐片色调在基调 ±tintVar 内且值域 [0,1]`);

// —— ⑤ 材质与垫纸几何 ——
const gMat = pile.sheets.material;
ok(gMat.isMeshPhysicalMaterial && gMat.transmission === 1, `片材质物理玻璃 transmission=1`);
ok(Math.abs(gMat.opacity - S.opacity) < 1e-9, `片透明度 = 配置 ${S.opacity}`);
ok(gMat.side === THREE.DoubleSide, `片双面渲染`);
const pdMat = pile.pads.material;
ok(pdMat.color.getHex() === S.pad, `垫纸色 = 配置 ${S.pad.toString(16)}`);
ok(pdMat.roughness === 0.7, `垫纸粗糙度 0.7(哑光纸)`);
const pg = pile.pads.geometry.parameters;
ok(Math.abs(pg.width - S.w * S.padInset) < 1e-6 && Math.abs(pg.height - S.h * S.padInset) < 1e-6, `垫纸几何内缩 ${S.padInset}(宽 ${pg.width.toFixed(3)} / 高 ${pg.height.toFixed(3)})`);
const sg = pile.sheets.geometry.parameters;
ok(Math.abs(sg.width - S.w) < 1e-6 && Math.abs(sg.height - S.h) < 1e-6 && Math.abs(sg.depth - S.t) < 1e-6, `片几何 = 配置 ${S.w}×${S.h}×${S.t}`);

// —— ⑥ snapshotStacks 普查 ——
const root = new THREE.Group();
root.add(pile.group, createGlassStack(opts).group);
const snap = snapshotStacks(root);
ok(snap.stacks === 4, `普查 stacks=${snap.stacks}(两垛 × 片/纸两组)`);
ok(snap.sheets === 2 * S.n && snap.pads === 2 * (S.n - 1), `普查 sheets=${snap.sheets}/${2 * S.n} pads=${snap.pads}/${2 * (S.n - 1)}`);
ok(snap.instanced === 2, `普查 instanced=${snap.instanced}(两片组均带 instanceColor)`);

// —— ⑦ 默认参数安全(最小 opts) ——
const def = createGlassStack({});
ok(def.sheets.count === 12 && def.pads.count === 11 && def.sheets.material.transmission === 1, `最小 opts 走默认(12 片 + 11 纸 + 物理玻璃)`);

console.log(`\n结果:${n} 项全部通过 ✓`);
