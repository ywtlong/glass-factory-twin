// 玻璃堆栈效果(T-062):原片堆场玻璃"层叠折射"升级
// 形态:把"每片一个 mesh"的旧堆垛(5 片 + 4 垫纸 = 9 draw call/垛)升级为
//      InstancedMesh 一体堆垛(12 片 + 11 垫纸 = 2 draw call/垛),层叠质感三件套:
//  ① 错层 jitter —— 每片位置/朝向/尺寸确定性微扰,边缘错落成"台阶线":
//     侧缘暴露的连续折射面 + 掠射角 Beer 衰减(边缘青绿,玻璃材质自带)放大,
//     层叠感立现;
//  ② 逐片色调微变 —— instanceColor 每片明暗 ±tintVar,肉眼可辨层数;
//  ③ 垫纸内缩 —— 纸片比玻璃略小(padInset),不遮玻璃侧边,台阶线干净。
// 透明语义(已核 r185 着色器):transmission=1 时 diffuseColor.a = opacity ×
//     transmissionAlpha(≈opacity),单片 alpha = opacity;12 片叠加 ≈ 整垛半透,
//     配合错层边缘即"层叠折射"演示效果。
// 效果层 src/fx/ 第四模块(材质→光照→后处理→粒子→热辐射→纹理之后);
// 参数集中 config/factory-layout.js RAWYARD.stack + stack.jitter 段;
// node 无 DOM 环境可测(glassMaterial 法线贴图工厂有 DOM 守卫,返回 null 不崩)。
import * as THREE from 'three';
import { glassMaterial, plasticMaterial } from '../factory/materials.js';

// 确定性伪随机(LCG,与数据层 mulberry32 同族目的):同 seed 同序列,错层可复现
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- 单垛玻璃堆(玻璃片 InstancedMesh + 垫纸 InstancedMesh) ----------
// opts: { n, w, h, t, opacity, tint, padT, padColor, padInset, jitter{seed,posZ,posXY,rotY,size,tintVar} }
// 返回 { group, sheets, pads }:sheets/pads 为 InstancedMesh(命名 + userData 标记,
// 便于探针按名查与场景普查);片可 castShadow、垫纸不投影(旧行为保持)。
export function createGlassStack(opts = {}) {
  const n = opts.n ?? 12;
  const w = opts.w ?? 2.4;
  const h = opts.h ?? 3.0;
  const t = opts.t ?? 0.008;
  const padT = opts.padT ?? 0.004;
  const J = opts.jitter ?? {};
  const stepZ = t + padT; // 单片节距(玻璃 + 垫纸)
  const halfN = (n - 1) / 2;
  const rng = lcg(J.seed ?? 20260805);

  // —— 玻璃片组:逐片错层/微转/尺寸差 + 色调微变 ——
  const sheets = new THREE.InstancedMesh(
    new THREE.BoxGeometry(w, h, t),
    glassMaterial({ color: opts.tint ?? 0xbfd8ea, opacity: opts.opacity ?? 0.45 }),
    n
  );
  sheets.name = '玻璃片组';
  sheets.userData.stackType = 'glass-stack';
  sheets.castShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const p = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const tint = new THREE.Color(opts.tint ?? 0xbfd8ea);
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const jz = (rng() * 2 - 1) * (J.posZ ?? 0.005); // 沿垛深错层(±5mm,节距 12mm 内不越层)
    const jx = (rng() * 2 - 1) * (J.posXY ?? 0.004);
    const jy = (rng() * 2 - 1) * (J.posXY ?? 0.004);
    p.set(jx, h / 2 + jy, (i - halfN) * stepZ + jz);
    eul.set(0, (rng() * 2 - 1) * (J.rotY ?? 0.012), 0); // 仅绕 Y 微转(面内朝向错落)
    q.setFromEuler(eul);
    const sv = 1 + (rng() * 2 - 1) * (J.size ?? 0.004);
    scl.set(sv, sv, 1);
    m4.compose(p, q, scl);
    sheets.setMatrixAt(i, m4);
    const v = 1 + (rng() * 2 - 1) * (J.tintVar ?? 0.05); // 逐片色调明暗 ±5%
    col.setRGB(tint.r * v, tint.g * v, tint.b * v);
    sheets.setColorAt(i, col);
  }
  sheets.instanceMatrix.needsUpdate = true;
  sheets.instanceColor.needsUpdate = true;
  sheets.computeBoundingSphere();

  // —— 垫纸组:纸比玻璃略小(内缩),不遮玻璃侧边,台阶线干净 ——
  const inset = opts.padInset ?? 0.92;
  const pads = new THREE.InstancedMesh(
    new THREE.BoxGeometry(w * inset, h * inset, padT),
    plasticMaterial({ color: opts.padColor ?? 0xcfd6dc, roughness: 0.7 }),
    Math.max(0, n - 1)
  );
  pads.name = '垫纸组';
  pads.userData.stackType = 'glass-stack';
  for (let i = 0; i < n - 1; i++) {
    // 第 i 张纸位于第 i 片与第 i+1 片正中(不随片错层,内缩后不露纸边)
    p.set(0, (h * inset) / 2, (i + 0.5 - halfN) * stepZ);
    q.identity();
    scl.set(1, 1, 1);
    m4.compose(p, q, scl);
    pads.setMatrixAt(i, m4);
  }
  pads.instanceMatrix.needsUpdate = true;
  pads.computeBoundingSphere();

  const group = new THREE.Group();
  group.name = '玻璃堆垛';
  group.add(sheets, pads);
  return { group, sheets, pads };
}

// ---------- 堆垛普查快照(探针/调试钩子共用) ----------
// 遍历 root 下所有 userData.stackType='glass-stack' 的 InstancedMesh:
//   stacks = 实例网格总数(片组 + 垫纸组)、sheets/pads = 实例数合计、
//   instanced = 带逐片着色(instanceColor)的片组数。
export function snapshotStacks(root) {
  let stacks = 0;
  let sheets = 0;
  let pads = 0;
  let instanced = 0;
  root.traverse((o) => {
    if (!o.isInstancedMesh || !o.userData || o.userData.stackType !== 'glass-stack') return;
    stacks += 1;
    if (o.name === '玻璃片组') {
      sheets += o.count;
      if (o.instanceColor) instanced += 1;
    } else if (o.name === '垫纸组') {
      pads += o.count;
    }
  });
  return { stacks, sheets, pads, instanced };
}
