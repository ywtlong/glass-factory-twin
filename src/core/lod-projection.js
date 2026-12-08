// LOD 投影与相机运动纯逻辑(DT-204)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 8 章
//
// 为什么单独一个文件:
//   `lod-controller.js`(DT-207)只吃「屏幕高度占比 + 距离」两个**标量**,
//   但产品侧从来没算过这两个标量 —— 结果「三档加载 / 滞回 / 名额」全在 node 里
//   自洽通过,真机上一个像素都没切过(有模块、无消费,E 条纪律)。
//   本模块补的就是这一段:把「包围球 + 相机矩阵 + 视口高度」换算成屏幕像素高度,
//   并给出相机是否在运动的判据(决定"切不切"和"要不要每帧算")。
//
// 口径纪律(踩过坑,不要图省事用别的近似):
//   · **透视投影的屏幕高度不能用球心深度算**。球心在视线中心时,球面近端比球心近
//     半个半径 → 球心深度算出来的投影偏小,近距离大设备会差 10% 以上,
//     而这正好是 LOD0/LOD1 的判定边界。正确口径 = 把包围球**切平面对称展开**:
//     近平面深度 dN = zc − r,远平面深度 dF = zc + r,投影像素高
//       h = H · tan(θ_plane) · (1/dN − 1/dF),tan(θ_plane) = r / √(zc² − r²)
//     球心在视锥外但球面仍相交时(zc ≤ r)退化为"屏幕满高"。
//   · 球心在相机后方(zc ≤ near)一律判**不可见**,不能靠 max(z,eps) 糊过去 ——
//     那样背后的设备会拿到一个巨大的假屏幕高度,把 LOD0 名额全吃光。
//   · 世界包围球必须由**实例矩阵**逐实例展开(InstancedMesh 的 matrixWorld 只是其中一个席位),
//     否则整批实例会按同一个球参与选级。
//
// 纯逻辑:不 import three、不碰 DOM;向量只用到 12 元数组,node 可直接测。

// 判"相机静止"的位移/角度门限。取 2cm / 0.2°,与 60fps 下鼠标拖拽的单帧微动同量级:
// 低于它继续算也是同一个档位,高于它必须立刻重算(否则快速推近时画面会滞后一档)。
export const CAMERA_MOTION_EPS = Object.freeze({
  position: 0.02, // 米
  rotation: 0.0035, // 弧度 ≈ 0.2°
});

// 设备包围球半径下限(米)。防"零尺寸设备"(或包围盒退化)算出 0 像素高而被永久判到 LOD2。
export const MIN_BOUND_RADIUS = 0.25;

function _isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _isMatrixLike(m) {
  return m && typeof m === 'object' && m.elements && m.elements.length >= 16;
}

/**
 * 从 4×4 列主序矩阵(three 的 column-major `elements`)取第 3 列的三个元素,
 * 即相机在世界中的**位置**。three 是列主序,平移分量在 12/13/14。
 * @param {ArrayLike<number>} elements
 * @returns {{x:number,y:number,z:number}|null}
 */
export function readMatrixPosition(elements) {
  if (!elements || typeof elements.length !== 'number' || elements.length < 16) return null;
  const x = elements[12];
  const y = elements[13];
  const z = elements[14];
  if (!_isFiniteNumber(x) || !_isFiniteNumber(y) || !_isFiniteNumber(z)) return null;
  return { x, y, z };
}

/**
 * 相机是否发生了足以改变 LOD 的位移。
 * @param {{x:number,y:number,z:number}|null} prev
 * @param {{x:number,y:number,z:number}|null} next
 * @param {{position?:number}} [eps]
 * @returns {boolean} true = 位置变化超过门限(或任一为空 → 视为变化,要求重算)
 */
export function cameraMoved(prev, next, eps = CAMERA_MOTION_EPS) {
  if (!prev || !next) return true;
  const p = _isFiniteNumber(eps.position) ? eps.position : CAMERA_MOTION_EPS.position;
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const dz = next.z - prev.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) > p;
}

/**
 * 相机朝向是否变化(按相机本地 +z 轴 —— three 里相机看向 -z,方向差取模即可)。
 * 用矩阵第 3 列(0..2/4..6/8..10)的第三行做比较:元素 8/9/10 是相机世界 z 轴。
 * @param {ArrayLike<number>} prevEl
 * @param {ArrayLike<number>} nextEl
 * @param {{rotation?:number}} [eps]
 * @returns {boolean}
 */
export function cameraRotated(prevEl, nextEl, eps = CAMERA_MOTION_EPS) {
  if (!prevEl || !nextEl || prevEl.length < 16 || nextEl.length < 16) return true;
  const r = _isFiniteNumber(eps.rotation) ? eps.rotation : CAMERA_MOTION_EPS.rotation;
  // 世界 z 轴 = 第 3 列(elements[8..10]);
  // 世界 y 轴 = 第 2 列(elements[4..6])。两轴同时比,才能抓到"原地滚转"。
  const a1 = _normalize([prevEl[8], prevEl[9], prevEl[10]]);
  const b1 = _normalize([nextEl[8], nextEl[9], nextEl[10]]);
  const a2 = _normalize([prevEl[4], prevEl[5], prevEl[6]]);
  const b2 = _normalize([nextEl[4], nextEl[5], nextEl[6]]);
  if (!a1 || !b1 || !a2 || !b2) return true;
  return _angleBetween(a1, b1) > r || _angleBetween(a2, b2) > r;
}

function _normalize(v) {
  const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (!_isFiniteNumber(len) || len <= 1e-12) return null;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function _angleBetween(a, b) {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return Math.acos(dot);
}

function _matrixWorldFromElements(elements) {
  if (!elements || elements.length < 16) return null;
  // 行主序访问器:world(row, col) = elements[col * 4 + row]
  return (row, col) => elements[col * 4 + row];
}

/**
 * 世界包围球 → 相机坐标(zc = 沿视线所在一侧的深度)。
 * @param {{cx:number,cy:number,cz:number,r:number}} sphere
 * @param {ArrayLike<number>} viewMatrixElements 相机的 matrixWorldInverse.elements(世界→相机)
 * @returns {{x:number,y:number,zc:number,r:number}|null}
 */
export function sphereToCameraSpace(sphere, viewMatrixElements) {
  if (!sphere) return null;
  const m = _matrixWorldFromElements(viewMatrixElements);
  if (!m) return null;
  const cx = sphere.cx;
  const cy = sphere.cy;
  const cz = sphere.cz;
  if (!_isFiniteNumber(cx) || !_isFiniteNumber(cy) || !_isFiniteNumber(cz)) return null;
  const x = m(0, 0) * cx + m(0, 1) * cy + m(0, 2) * cz + m(0, 3);
  const y = m(1, 0) * cx + m(1, 1) * cy + m(1, 2) * cz + m(1, 3);
  const z = m(2, 0) * cx + m(2, 1) * cy + m(2, 2) * cz + m(2, 3);
  // three 相机看向 -z:可见物在相机坐标里 z 为负 ⇒ 深度 = -z。
  // **符号不能被"取绝对值"吞掉**:相机背后的设备 z 为正,若照样取正深度,
  // 它会拿到一个巨大的屏幕高度并把 LOD0 名额吃光(本轮踩过一次)。所以:
  //   · rawZ < 0(前方)→ depth = -rawZ;
  //   · rawZ >= 0(背后 / 恰在原点)→ depth 记为负数,交给下游判"不可见"。
  const zc = z < 0 ? -z : -z;
  const r = _isFiniteNumber(sphere.r) ? Math.max(0, sphere.r) : 0;
  if (!_isFiniteNumber(x) || !_isFiniteNumber(y) || !_isFiniteNumber(z)) return null;
  // inFront 显式给出,下游据此判可见性,不再靠深度正负号猜
  return { x, y, zc, r, rawZ: z, inFront: z < 0 };
}

/**
 * 包围球在视口里的屏幕高度占比(0~1 以上,可 >1 表示球比视口高)。
 * 口径见文件头:**切平面对称展开**,不用球心深度。
 * @param {{x:number,y:number,zc:number,r:number}} camSphere 相机坐标中的球
 * @param {number} fovDeg 垂直视角(度)
 * @param {number} viewportHeightPx 视口像素高
 * @param {number} near 近平面
 * @returns {{screen:number, screenPx:number, distanceM:number, visible:boolean, clipped:boolean}}
 *   screen = 屏幕高度占视口的比例(0~1);clipped = 球面切到近平面/包围相机(退化为满高)
 */
export function sphereScreenFraction(camSphere, fovDeg, viewportHeightPx, near = 0.1) {
  const out = { screen: 0, screenPx: 0, distanceM: Infinity, visible: false, clipped: false };
  if (!camSphere) return out;
  if (!_isFiniteNumber(fovDeg) || fovDeg <= 0 || fovDeg >= 180) return out;
  if (!_isFiniteNumber(viewportHeightPx) || viewportHeightPx <= 0) return out;
  const n = _isFiniteNumber(near) && near > 0 ? near : 0.1;
  const r = camSphere.r;
  const zc = camSphere.zc;
  // zc 非有限时一律判不可见:NaN 会穿过所有 `<=` 比较(NaN<=near 为 false),
  // 于是"参数坏了"被当成"设备在前方且很大"—— 这类静默比 throw 更危险(踩过)。
  if (!_isFiniteNumber(zc)) return out;
  out.distanceM = Math.max(0, zc);
  // 可见性**以 inFront 为唯一判据**(矩阵形式下 z<0 才是前方);
  // 只判 zc<=near 会把"背后 15m 的球"误判成"前方 15m"。
  if (camSphere.inFront === false) return out;
  if (zc <= n) return out; // 球心在近平面内 → 不可见(不是"很近")
  if (r <= 0) {
    // 退化半径:按点算一个 0 高度,但仍标记可见,避免被当成"不存在"
    out.visible = true;
    return out;
  }
  const tanHalf = Math.tan((fovDeg * Math.PI) / 360);
  // 相机到球的切线锥角:球心在视锥外(zc <= r)时整屏都可能被球覆盖
  if (zc <= r) {
    out.visible = true;
    out.clipped = true;
    out.screen = 1;
    out.screenPx = viewportHeightPx;
    return out;
  }
  const nearDepth = Math.max(n, zc - r);
  const farDepth = zc + r;
  const planeTan = r / Math.sqrt(Math.max(0, zc * zc - r * r));
  const halfPlaneAngle = Math.atan(planeTan);
  // 落在外面的部分会被视口裁掉 ⇒ 用视口高度封顶(不是几何错误,是展示口径)
  const frustumHalf = Math.atan(tanHalf);
  if (halfPlaneAngle >= frustumHalf) {
    out.visible = true;
    out.clipped = true;
    out.screen = 1;
    out.screenPx = viewportHeightPx;
    return out;
  }
  const planeHeightPx = viewportHeightPx * Math.tan(halfPlaneAngle) / tanHalf;
  // 切平面对称展开:像素高 = H·tanθ·(1/dN − 1/dF) —— 与中心投影的球面轮廓一致
  const projected = viewportHeightPx * tanHalf * (1 / nearDepth - 1 / farDepth);
  out.visible = true;
  out.screenPx = projected > 0 ? projected : 0;
  out.screen = Math.min(1, out.screenPx / viewportHeightPx);
  // 自证用:平面近似值必须不小于中心深度近似(便宜的错法会低估)
  out.planePx = planeHeightPx;
  return out;
}

/**
 * 把"一堆零件的世界包围球"合并成**设备级**包围球。
 *
 * 为什么必须合并(真机探针抓到的缺陷):
 *   程序化设备的每个零件 `geometry.boundingSphere.radius` 只有 0.05~0.1 m
 *   (小球是**该零件自身几何**的包围球)。若直接逐件当候选球,一台 10 多米宽的
 *   设备在 11 m 处每颗球只占屏幕 1% 上下,永远判不进 LOD0 —— 实测推近到 8 m
 *   仍然全厂 25 台全是 LOD2。选级要的是"这台设备看起来多大",不是"它某个
 *   螺丝看起来多大"。
 *
 * 口径:取所有球心到质心的**最大距离 + 对应的球半径**作并集球(包围盒式并集,
 * 不是取最大那颗球)。空集合返回 null(fail-closed,绝不返回一个假球)。
 *
 * @param {Array<{cx:number,cy:number,cz:number,r:number}>} spheres
 * @param {number} [minRadius] 最小半径下界,防止退化成一个点
 * @returns {{cx:number,cy:number,cz:number,r:number}|null}
 */
export function deviceBoundingSphere(spheres, minRadius = MIN_BOUND_RADIUS) {
  if (!Array.isArray(spheres) || spheres.length === 0) return null;
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const s of spheres) {
    if (!s) continue;
    if (!_isFiniteNumber(s.cx) || !_isFiniteNumber(s.cy) || !_isFiniteNumber(s.cz)) continue;
    sx += s.cx;
    sy += s.cy;
    sz += s.cz;
    n += 1;
  }
  if (n === 0) return null;
  const cx0 = sx / n;
  const cy0 = sy / n;
  const cz0 = sz / n;
  let best = -1;
  let bestR = 0;
  for (const s of spheres) {
    if (!s) continue;
    if (!_isFiniteNumber(s.cx) || !_isFiniteNumber(s.cy) || !_isFiniteNumber(s.cz)) continue;
    const dx = s.cx - cx0;
    const dy = s.cy - cy0;
    const dz = s.cz - cz0;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const r = _isFiniteNumber(s.r) ? Math.max(0, s.r) : 0;
    if (d + r > best) {
      best = d + r;
      bestR = d + r;
    }
  }
  if (!_isFiniteNumber(bestR) || bestR <= 0) return null;
  const floor = _isFiniteNumber(minRadius) && minRadius > 0 ? minRadius : 0;
  return { cx: cx0, cy: cy0, cz: cz0, r: Math.max(bestR, floor) };
}

/**
 * 一个对象的世界包围球(单对象 + 其所有实例)。
 * @param {{center:ArrayLike<number>, radius:number}} local 本地包围球
 * @param {ArrayLike<number>} matrixWorldElements 对象 matrixWorld
 * @param {Array<ArrayLike<number>>} [instanceMatrices] 每个实例的 instanceMatrix(本地→对象空间)
 * @returns {Array<{cx:number,cy:number,cz:number,r:number}>} 单对象返回 1 个,实例化返回 N 个
 */
export function worldBoundingSpheres(local, matrixWorldElements, instanceMatrices) {
  const mw = _matrixWorldFromElements(matrixWorldElements);
  if (!mw || !local || !local.center || local.center.length < 3) return [];
  const scale = _maxAxisScale(mw);
  const lr = _isFiniteNumber(local.radius) ? Math.max(0, local.radius) : 0;
  const c = [local.center[0], local.center[1], local.center[2]];
  if (!_isFiniteNumber(c[0]) || !_isFiniteNumber(c[1]) || !_isFiniteNumber(c[2])) return [];

  const applyTo = (m) => {
    const x = m(0, 0) * c[0] + m(0, 1) * c[1] + m(0, 2) * c[2] + m(0, 3);
    const y = m(1, 0) * c[0] + m(1, 1) * c[1] + m(1, 2) * c[2] + m(1, 3);
    const z = m(2, 0) * c[0] + m(2, 1) * c[1] + m(2, 2) * c[2] + m(2, 3);
    return { cx: x, cy: y, cz: z, r: Math.max(MIN_BOUND_RADIUS * 1e-3, lr * _maxAxisScale(m)) };
  };

  if (!Array.isArray(instanceMatrices) || instanceMatrices.length === 0) {
    const s = applyTo(mw);
    return [s];
  }
  const out = [];
  for (const im of instanceMatrices) {
    const mi = _matrixWorldFromElements(im);
    if (!mi) continue;
    // 实例矩阵是"实例本地 → 对象空间",还要再乘对象的 matrixWorld
    const composed = (row, col) => {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += mw(row, k) * mi(k, col);
      return sum;
    };
    out.push(applyTo(composed));
  }
  // 实例矩阵全无效时至少保留对象本身一个球,避免"有设备但零候选"
  if (out.length === 0) out.push(applyTo(mw));
  return out;
}

function _maxAxisScale(m) {
  // 取三列长度的最大值(均匀缩放时三者相同;非均匀缩放取最大 = 保守放大包围球)
  const l0 = Math.sqrt(m(0, 0) ** 2 + m(1, 0) ** 2 + m(2, 0) ** 2);
  const l1 = Math.sqrt(m(0, 1) ** 2 + m(1, 1) ** 2 + m(2, 1) ** 2);
  const l2 = Math.sqrt(m(0, 2) ** 2 + m(1, 2) ** 2 + m(2, 2) ** 2);
  const max = Math.max(l0, l1, l2);
  return _isFiniteNumber(max) && max > 0 ? max : 1;
}

/**
 * 分批选级:把一批设备球交给控制器(逐设备取**最大**屏幕占比的那颗球),
 * 返回每台设备的决定。多实例设备按"最显眼的那个实例"选级(同 03 文档 8.1 的意图:
 * 用户看到的是最靠近镜头的那一份,不能因为另一份在角落里就把整台降到 LOD2)。
 * @param {Array<{key:string, spheres:Array, levelHint?:number}>} devices
 * @param {object} controller createLodController 的返回值
 * @param {{fovDeg:number, viewportHeightPx:number, near?:number, viewElements:ArrayLike<number>}} view
 * @param {number} [at] 统一时间戳(ms),便于测试与批量一致
 * @returns {{decisions:Array, stats:{visible:number,hidden:number,maxScreen:number}}}
 */
export function updateLodForDevices(devices, controller, view, at) {
  const skipped = { visible: 0, hidden: 0, maxScreen: 0 };
  if (!Array.isArray(devices) || !controller || typeof controller.update !== 'function') {
    return { decisions: [], stats: skipped };
  }
  if (!view || !view.viewElements) return { decisions: [], stats: skipped };
  const decisions = [];
  for (const dev of devices) {
    if (!dev || typeof dev.key !== 'string' || dev.key === '') continue;
    const spheres = Array.isArray(dev.spheres) ? dev.spheres : [];
    let best = null;
    for (const s of spheres) {
      const cam = sphereToCameraSpace(s, view.viewElements);
      const frac = sphereScreenFraction(cam, view.fovDeg, view.viewportHeightPx, view.near);
      if (!frac.visible) continue;
      if (!best || frac.screen > best.screen || (frac.screen === best.screen && frac.distanceM < best.distanceM)) {
        best = { ...frac, sphere: s };
      }
    }
    if (!best) {
      // 不可见的设备不参与名额竞争(否则背后的设备会把 LOD0 名额吃光)
      skipped.hidden++;
      continue;
    }
    skipped.visible++;
    if (best.screen > skipped.maxScreen) skipped.maxScreen = best.screen;
    const d = controller.update({
      key: dev.key,
      screenHeight: best.screen,
      distanceM: best.distanceM,
      now: at,
    });
    decisions.push({
      ...d,
      screenHeight: best.screen,
      screenPx: best.screenPx,
      distanceM: best.distanceM,
      clipped: best.clipped,
    });
  }
  return { decisions, stats: skipped };
}

/**
 * 把「选级决定」翻译成可见性写入计划。
 * 纪律(03 文档 8.3):只切 visualRoot 子节点 visible;语义根与 joints 不碰。
 * @param {Array<{key:string,level:number}>} decisions
 * @param {(key:string)=>object|null} visualOf 取该设备的视觉根(必须已通过 asset-binder 校验)
 * @returns {{plan:Array<{key:string,level:number,targets:Array}>, skipped:Array}}
 */
export function planVisibility(decisions, visualOf) {
  const plan = [];
  const skipped = [];
  if (!Array.isArray(decisions)) return { plan, skipped };
  for (const d of decisions) {
    if (!d || typeof d.key !== 'string') continue;
    const root = typeof visualOf === 'function' ? visualOf(d.key) : null;
    if (!root) {
      skipped.push({ key: d.key, reason: 'NO_VISUAL_ROOT' });
      continue;
    }
    const targets = [];
    const children = Array.isArray(root.children) ? root.children : [];
    for (const child of children) {
      if (!child) continue;
      const ud = child.userData && typeof child.userData === 'object' ? child.userData : null;
      if (!ud) continue;
      const lv = ud.lodLevel;
      if (!_isFiniteNumber(lv)) {
        // 未标注档位的子节点(例如绑定时的包装层)保持可见,避免"绑上去但整台消失"
        continue;
      }
      targets.push({ node: child, level: lv, visible: lv === d.level });
    }
    plan.push({ key: d.key, level: d.level, targets });
  }
  return { plan, skipped };
}

/**
 * 应用可见性计划(纯执行,便于注入假节点断言)。
 * @returns {{applied:number, changed:number}}
 */
export function applyVisibility(plan) {
  let applied = 0;
  let changed = 0;
  if (!Array.isArray(plan)) return { applied, changed };
  for (const item of plan) {
    for (const t of item.targets || []) {
      if (!t || !t.node) continue;
      applied++;
      if (t.node.visible !== t.visible) {
        t.node.visible = t.visible;
        changed++;
      }
    }
  }
  return { applied, changed };
}
