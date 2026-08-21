// 共享辊道 InstancedMesh helper(性能优化:同型 CylinderGeometry 共享几何/材质/矩阵)
// 物理/工程意义:玻璃深加工辊道所有"等距辊"都是同型 CylinderGeometry
//   (radiusTop=radiusBottom=rollerR, height=rollerLen),逐 mesh 旋转
//   (joints.rollers[i].rotation.y = t * speed) 阻碍实例化,合 1 InstancedMesh
//   后 1 次 draw call 替代 N 次,N 个 instance 由 InstancedMesh.rotation 单赋值
//   同步滚动(主循环: instancedMesh.rotation.x = t * speed 或 .y = t * speed)
// 用法:
//   const im = createRollerInstanced({
//     r: cfg.conveyor.rollerR, len: cfg.conveyor.rollerLen,
//     count: cfg.conveyor.rollerCount, gap: cfg.conveyor.rollerGap,
//     start: cfg.conveyor.rollerStart,  // 起始位置(沿 axis 轴向)
//     topY: cfg.frame.topY,              // 辊顶面高度
//     axis: 'x',                          // 'x' = 圆柱轴沿 X(钢化/上片/急冷/下片/磨边/清洗通用)
//     mat: mats.roller, segments: 12,
//   });
//   group.add(im);
//   return im;  // joints.rollers 改为单个 InstancedMesh
import * as THREE from 'three';

// axis: 'x' 把圆柱轴转至 X(主循环用 .rotation.x 滚动)
//       'z' 把圆柱轴转至 Z(主循环用 .rotation.y 滚动,例如磨边/清洗机)
// start/gap 沿"玻璃行进方向"(Z 轴或 X 轴,取决于 axis)
export function createRollerInstanced(opts) {
  const {
    r, len, count, gap, start,
    topY,                    // 辊顶面 Y
    axis = 'x',              // 圆柱轴方向
    mat, segments = 12,
    direction = 1,           // 玻璃行进方向 ±1(start 正向递增还是负向)
  } = opts;
  if (!Number.isFinite(count) || count <= 0 || !mat) return null;
  const geom = new THREE.CylinderGeometry(r, r, len, segments);
  const im = new THREE.InstancedMesh(geom, mat, count);
  im.name = `辊道(InstancedMesh ×${count})`;
  im.castShadow = false; // 大量同型辊不投影(剖视面板不依赖,降低 shadow pass)
  im.receiveShadow = false;
  const m = new THREE.Matrix4();
  // 圆柱默认轴 Y;若要 X 轴,把"轴转 90°"写进 instanceMatrix,InstancedMesh 保持 identity
  const rotZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const trans = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const offset = (start + i * gap) * direction;
    if (axis === 'x') {
      // 圆柱轴沿 X,辊子沿线方向沿 Z 排列
      trans.makeTranslation(0, topY - r, offset);
      m.copy(trans).multiply(rotZ);
    } else {
      // 圆柱轴沿 Z,辊子沿线方向沿 X 排列
      trans.makeTranslation(offset, topY - r, 0);
      // 圆柱轴转 Z 轴:rotateX(Math.PI / 2) 把 Y 转 Z
      const rotX = new THREE.Matrix4().makeRotationX(Math.PI / 2);
      m.copy(trans).multiply(rotX);
    }
    im.setMatrixAt(i, m);
  }
  im.instanceMatrix.needsUpdate = true;
  return im;
}
