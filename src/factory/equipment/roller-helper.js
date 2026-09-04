// 共享辊道 InstancedMesh helper(性能优化:同型 CylinderGeometry 共享几何/材质/矩阵)
// 物理/工程意义:玻璃深加工辊道所有"等距辊"都是同型 CylinderGeometry
//   (radiusTop=radiusBottom=rollerR, height=rollerLen),逐 mesh 旋转开销大,
//   合 1 InstancedMesh 后 1 次 draw call 替代 N 次。
//
// ⚠⚠ 关键语义(2026-08-31 全面整改,**勿退回旧写法**)
//   辊道 InstancedMesh **绝不可**用 `im.rotation.x = t * speed` / `im.rotation.y = ...` 驱动!
//   InstancedMesh 的 rotation 是"整个对象"的欧拉角,赋它 = N 个 instance 连同
//   各自的平移一起绕父级原点翻转 —— 视觉上就是"一整排辊子立起来转 360°"。
//   正确做法是**逐 instance 重写矩阵**,让每根辊绕**它自己的纵轴**自转:
//
//       M_i = T(辊心_i) * R(绕纵轴自转 θ) * R(纵轴定向)
//
//   其中 T 在最外层 → 自转发生在辊心处,辊心位置恒定不变,只有姿态在转。
//   本模块导出 spinRollers(im, θ) 完成这件事,主循环一律改调它。
//
//   另:纵轴定向后再转,转轴必须选"纵轴那根"——
//     axis='x'(圆柱轴沿 X)→ 自转必须绕 X;绕 Y/Z 都是翻跟头。
//     axis='z'(圆柱轴沿 Z)→ 自转必须绕 Z。
//   spinRollers 内部按 axis 自动选轴,调用方只需给角度。
//
// 用法:
//   const im = createRollerInstanced({
//     r: cfg.conveyor.rollerR, len: cfg.conveyor.rollerLen,
//     count: cfg.conveyor.rollerCount, gap: cfg.conveyor.rollerGap,
//     start: cfg.conveyor.rollerStart,  // 起始位置(沿排布轴)
//     topY: cfg.frame.topY,              // 辊顶面高度
//     axis: 'x',                          // 圆柱纵轴:'x'(横辊,玻璃沿 Z 走)/ 'z'(纵辊,玻璃沿 X 走)
//     along: 'z',                         // 排布轴,默认与 axis 垂直;仅特殊布局需显式给
//     mat: mats.roller, segments: 12,
//   });
//   group.add(im);
//   // 主循环:
//   spinRollers(im, t * speed);      // 绝对时间式(绝大多数)
//   // 或:
//   acc += delta * speed; spinRollers(im, acc);   // 增量累加式(如堆垛机)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 复用的临时对象(避免每帧为 N 个 instance 分配矩阵)
const _mSpin = new THREE.Matrix4();
const _mTmp = new THREE.Matrix4();

// ---------- 几何:辊身 + 纵向凸筋 ----------
// 物理/可读意义:理想光滑圆柱是旋转对称体,绕自身轴自转在渲染上**完全看不出来**,
//   等于"转了但没人看得见"。真实辊面存在焊缝、键槽、色标或陶瓷辊的螺旋槽,
//   这里用一道细长凸筋表达该特征 —— 既忠于实物,又让"逐根自转"在演示里可读。
//   凸筋与辊身合并为同一几何 → 仍然只有 1 个材质、1 次 draw call。
function buildRollerGeometry(r, len, segments, rib) {
  const body = new THREE.CylinderGeometry(r, r, len, segments);
  if (!rib) return body;
  // 尺寸按半径比例取,保证"够看得见但不像鳍片":
  //   外缘 ≈ 1.12r(外凸约 0.12r ≈ 半径的 1/8),切向宽 ≈ 0.26r(读作一道线)
  const radial = Math.max(r * 0.32, 0.0016); // 径向厚度(大半嵌入辊体)
  const widen = Math.max(r * 0.26, 0.0013); // 切向宽度(细长条)
  const ribGeom = new THREE.BoxGeometry(radial, len * 0.96, widen);
  ribGeom.translate(r * 0.96, 0, 0); // 贴到 +X 侧辊面
  const merged = mergeGeometries([body, ribGeom]);
  body.dispose();
  ribGeom.dispose();
  return merged;
}

// 纵轴定向矩阵:圆柱默认轴 Y → 目标轴
//   axis='x': Rz(+90°) 把 Y 轴转到 -X(轴向仍沿 X,正负对称无影响)
//   axis='z': Rx(+90°) 把 Y 轴转到 +Z
function makeOrient(axis) {
  return axis === 'z'
    ? new THREE.Matrix4().makeRotationX(Math.PI / 2)
    : new THREE.Matrix4().makeRotationZ(Math.PI / 2);
}

/**
 * 创建等距辊道 InstancedMesh(每根辊的初始矩阵 = T(辊心) * R(纵轴定向))。
 * 返回的 InstancedMesh 上挂 userData.roller 描述符,供 spinRollers 逐 instance 自转。
 * @param {object} o
 * @param {number} o.r          辊半径
 * @param {number} o.len        辊身长(沿纵轴 axis)
 * @param {number} o.count      辊数
 * @param {number} o.gap        辊间距(沿排布轴 along)
 * @param {number} o.start      首辊在排布轴上的坐标
 * @param {number} o.topY       辊顶面高度(辊心 y = topY - r)
 * @param {'x'|'z'} [o.axis]    圆柱纵轴方向,默认 'x'
 * @param {'x'|'z'} [o.along]   排布轴,默认取与 axis 垂直的那根(**必须垂直于 axis**)
 * @param {THREE.Material} o.mat
 * @param {number} [o.segments] 圆周分段
 * @param {number} [o.direction] 排布方向 ±1
 * @param {string} [o.name]     自定义 mesh 名
 * @param {boolean} [o.rib]     是否生成纵向凸筋(默认 true)
 * @returns {THREE.InstancedMesh|null}
 */
export function createRollerInstanced(o) {
  const {
    r, len, count, gap, start, topY,
    axis = 'x',
    along,
    mat,
    segments = 12,
    direction = 1,
    name,
    rib = true,
  } = o || {};
  const fin = (v) => Number.isFinite(v);
  if (!fin(r) || r <= 0 || !fin(len) || len <= 0) return null;
  if (!fin(count) || count <= 0 || !mat) return null;

  // 排布轴默认与纵轴垂直(辊子必须横在玻璃行进方向上)
  const spread = along === 'x' || along === 'z' ? along : (axis === 'x' ? 'z' : 'x');
  const step = fin(gap) ? gap : 0;
  const st = fin(start) ? start : 0;
  const y = (fin(topY) ? topY : r) - r;

  const geom = buildRollerGeometry(r, len, Math.max(3, Math.round(segments)), rib !== false);
  const im = new THREE.InstancedMesh(geom, mat, count);
  im.name = name || `辊道(InstancedMesh ×${count})`;
  im.castShadow = false; // 大量同型辊不投影(剖视面板不依赖,降低 shadow pass)
  im.receiveShadow = false;

  const orient = makeOrient(axis);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const offset = (st + i * step) * direction;
    if (spread === 'x') {
      pos[i * 3] = offset; pos[i * 3 + 1] = y; pos[i * 3 + 2] = 0;
    } else {
      pos[i * 3] = 0; pos[i * 3 + 1] = y; pos[i * 3 + 2] = offset;
    }
    // 初始姿态:M = T(辊心) * R(纵轴定向),自转角 θ = 0
    _mTmp.copy(orient);
    _mTmp.elements[12] = pos[i * 3];
    _mTmp.elements[13] = pos[i * 3 + 1];
    _mTmp.elements[14] = pos[i * 3 + 2];
    im.setMatrixAt(i, _mTmp);
  }
  im.instanceMatrix.needsUpdate = true;

  // 自转描述符(spinRollers 依赖;探针可查 axis/count/spin)
  im.userData.roller = {
    axis,
    // 自转轴 = 辊子自身纵轴(在父级坐标系下的方向)
    spinAxis: axis === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0),
    orient,
    pos,
    count,
    spin: 0,
  };
  return im;
}

/**
 * 让整排辊子**逐根绕各自纵轴自转**。
 * ⚠ 这是 `im.rotation.x = θ` 的唯一正确替代;不要再用 rotation 驱动辊道。
 * @param {THREE.InstancedMesh} im createRollerInstanced 的返回值
 * @param {number} angle 自转角(rad)
 * @returns {boolean} 是否成功(传入非辊道对象/非法角度时安全返回 false)
 */
export function spinRollers(im, angle) {
  const u = im && im.userData ? im.userData.roller : null;
  if (!u || !Number.isFinite(angle)) return false;
  if (u.spin === angle) return true; // 同角不重算(暂停/静止帧零开销)
  u.spin = angle;
  const R = _mSpin.makeRotationAxis(u.spinAxis, angle);
  for (let i = 0; i < u.count; i++) {
    // M = T(辊心) * R(自转) * R(定向)
    // T 是纯平移,与无平移的 (R*orient) 相乘后平移列不变 → 直接写 elements[12..14],
    // 省掉一次完整矩阵乘法
    _mTmp.multiplyMatrices(R, u.orient);
    _mTmp.elements[12] = u.pos[i * 3];
    _mTmp.elements[13] = u.pos[i * 3 + 1];
    _mTmp.elements[14] = u.pos[i * 3 + 2];
    im.setMatrixAt(i, _mTmp);
  }
  im.instanceMatrix.needsUpdate = true;
  return true;
}

/**
 * 读回当前自转角(rad),供调试钩子/巡检探针替代 `im.rotation.y`。
 * @param {THREE.InstancedMesh} im
 * @returns {number}
 */
export function rollerSpin(im) {
  const u = im && im.userData ? im.userData.roller : null;
  return u ? u.spin : 0;
}
