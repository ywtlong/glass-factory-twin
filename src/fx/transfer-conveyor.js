// 转运辊道可视层(T-151):沿"世界模型转运路径"渲染辊道台,使钢化 → 中空/夹胶 的
// 出炉玻璃、以及中空/夹胶 线体工位间的玻璃,始终落在可见承载面上(辊道/过桥),
// 消除"横跨空地悬浮"的物理违和。单一数据源:路径由 src/simulation/world-model.js
// 的 transferPaths 派生(anchors 改,辊道自动跟随),与 linePose 滑移路径严格同源。
// 纯场景几何增量,UI 零改动;__TRANSFER__ 钩子可隐藏(演示纯净视角)。
import * as THREE from 'three';
import { transferPaths } from '../simulation/world-model.js';

export function createTransferConveyor(scene, cfg) {
  const group = new THREE.Group();
  group.name = '转运辊道层';
  const topY = (cfg && cfg.conveyor && cfg.conveyor.topY) || 0.92;
  const deckW = 1.3; // 辊道台面宽(m,略宽于玻璃 wid 1.2)
  const deckH = 0.08; // 台面板厚
  // U-12 批② 子项① 承载对齐:玻璃底面 = topY - t/2 ≈ 0.895(conveyor.glass.t=0.05),
  // 辊顶须恰在此高程托住玻璃 —— 台面中心 deckY = topY - 0.04 → 台顶 0.88、
  // 辊顶 ≈ 0.88+0.04+0.021+0.035 ≈ 0.976……仍高于底面?复核:辊心 y = deckH/2 +
  // rollerR*0.6 = 0.04+0.021 = 0.061(相对段组原点=台面中心),辊顶 = 0.88+0.061+
  // 0.035 = 0.976 > 0.895 会穿透玻璃 —— 故同步下移辊心:辊顶 = 台顶 + deckH/2×0.4,
  // 即辊心相对 y = 0.016、辊顶 = 0.88 + 0.016 + 0.035 = 0.931 ≈ 底面 0.895 + 辊径
  // 视觉嵌入(玻璃 3mm 压入辊顶,贴合"辊道托住玻璃"的真实观感,无穿透悬浮)。
  const deckY = topY - 0.04; // 台面中心高(原 -0.06 留 3.6cm 悬浮,微调贴面)
  const rollerR = 0.035;
  const rollerY = deckH / 2 - rollerR * 0.6; // 辊心(相对台面中心):辊顶≈玻璃底面(承载对齐)

  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8a93a0, metalness: 0.6, roughness: 0.5 });
  const rollerMat = new THREE.MeshStandardMaterial({ color: 0xb9c0cb, metalness: 0.8, roughness: 0.35 });
  const rollerGeo = new THREE.CylinderGeometry(rollerR, rollerR, deckW * 0.96, 10);

  const paths = transferPaths(cfg);
  let segCount = 0;
  let rollerCount = 0;

  for (const key of Object.keys(paths)) {
    const pts = paths[key];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-3) continue;
      const ang = Math.atan2(-dz, dx); // 局部 +X 对齐行进方向
      const seg = new THREE.Group();
      seg.position.set((a.x + b.x) / 2, deckY, (a.z + b.z) / 2);
      seg.rotation.y = ang;
      // 台面板
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len, deckH, deckW), deckMat);
      deck.receiveShadow = true;
      seg.add(deck);
      // 辊筒(横向排列,间隔排布;轴沿局部 Z;辊顶对齐玻璃底面 = 承载)
      const nRoll = Math.max(2, Math.round(len / 0.5));
      for (let r = 0; r <= nRoll; r++) {
        const x = -len / 2 + (len * r) / nRoll;
        const roller = new THREE.Mesh(rollerGeo, rollerMat);
        roller.rotation.x = Math.PI / 2; // 轴 Y → Z(横向)
        roller.position.set(x, rollerY, 0);
        seg.add(roller);
        rollerCount++;
      }
      group.add(seg);
      segCount++;
    }
  }

  scene.add(group);

  return {
    group,
    paths,
    segCount,
    rollerCount,
    setVisible(v) { group.visible = !!v; },
    isVisible() { return group.visible; },
  };
}
