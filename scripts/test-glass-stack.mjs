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
ok(S.n >= 8, `每垛片数 n=${S.n}(≥8,层叠感)`);
ok(S.opacity > 0 && S.opacity < 1, `单片透明度 opacity=${S.opacity} ∈(0,1)`);
ok(S.padInset > 0 && S.padInset < 1, `垫纸内缩 padInset=${S.padInset} ∈(0,1)`);
ok(S.w > 0 && S.h > 0 && S.t > 0 && S.padT > 0, `玻璃/垫纸尺寸合法 (${S.w}×${S.h}×${S.t},垫纸 ${S.padT})`);
const J = S.jitter;
ok(J && Number.isInteger(J.seed), `jitter.seed=${J.seed}(确定性种子)`);
ok(J.posZ > 0 && J.posZ < S.t + S.padT, `jitter.posZ=${J.posZ} < 节距 ${S.t + S.padT}(不越层)`);
ok(J.posXY > 0 && J.rotY > 0 && J.size > 0 && J.tintVar > 0 && J.tintVar < 0.2, `jitter 其余参数合法 (posXY=${J.posXY}/rotY=${J.rotY}/size=${J.size}/tintVar=${J.tintVar})`);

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
