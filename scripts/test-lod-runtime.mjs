// LOD 投影与产品侧接线测试(DT-204)
// 运行:node scripts/test-lod-runtime.mjs
//
// 这批断言存在的理由(照实写在这里,防后人以为是形式主义):
//   DT-201/202/207 建好后 `src/` 里**零 import**,`lod-controller.update()` 在真机上
//   一次都没被调用过 —— node 单测全绿但产品不执行,属「有模块、无消费」。
//   所以本守卫不测"控制器算得对"(那是 test-lod-controller 的事),它测三件事:
//     ① 投影口径对不对(屏幕高度),且**不能用球心深度近似**;
//     ② 两个新模块**真的被产品侧消费**(引用数 ≥1,且 dt-boot 真的调 update);
//     ③ 启用/停用可逆、只切自己创建的容器、不碰设备根组与 joints。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CAMERA_MOTION_EPS,
  MIN_BOUND_RADIUS,
  cameraMoved,
  cameraRotated,
  deviceBoundingSphere,
  planVisibility,
  applyVisibility,
  readMatrixPosition,
  sphereScreenFraction,
  sphereToCameraSpace,
  updateLodForDevices,
  worldBoundingSpheres,
} from '../src/core/lod-projection.js';
import { FAKE_LOD_RATIO, createLodRuntime } from '../src/core/lod-runtime.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
// "不得出现某写法"类断言必须剥注释 —— 否则会被自己刚写的说明注释误伤(踩过两次)
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
}

// ===========================================================================
// Ⅰ. 投影口径:球面切平面对称展开 vs 球心深度近似
// ===========================================================================
// 视角约定(测夹具统一):identity 视图矩阵 = **相机在原点、看向 -z**。
// 所以世界 z = -20 的球在相机前方 20 m;世界 z = +30 的球在相机背后。
// 生产侧的视图矩阵来自相机 matrixWorldInverse(真 three),与这里语义一致。
const identityView = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const FOV = 45;
const H = 810;

{
  const s = { cx: 0, cy: 0, cz: -20, r: 2 }; // 前方 20m、半径 2m
  const cam = sphereToCameraSpace(s, identityView);
  assert(cam.zc === 20, `相机坐标换算:前方 20m → zc=20（实得 ${cam.zc}）`);
  const f = sphereScreenFraction(cam, FOV, H, 0.1);
  // 正确口径:近端 18、远端 22
  const tanHalf = Math.tan((FOV * Math.PI) / 360);
  const expectPx = H * tanHalf * (1 / 18 - 1 / 22);
  assert(Math.abs(f.screenPx - expectPx) < 0.5, `屏幕像素高按切平面对称展开(实得 ${f.screenPx.toFixed(2)} 期望 ${expectPx.toFixed(2)})`);
  // 错的近似:用球心深度算直径(H·tan·2r/zc)——
  // 它对 zc>0 恒**高估**(球面轮廓比同深度平面圆盘小),所以判据是"偏差 > 3%
  // 且方向为高估",不是"大于/小于"拍脑袋。
  const wrongPx = (H * tanHalf * (2 * 2)) / 20;
  const overRate = wrongPx / f.screenPx - 1;
  assert(overRate > 0.03, `球心深度近似高估 ${(overRate * 100).toFixed(1)}% > 3%（证口径不可互换）`);
}

{
  // 反向自证:把口径退回"球心深度近似",判据必须能抓到(用同一断言集)
  function wrongImpl(cam, fovDeg, h) {
    const t = Math.tan((fovDeg * Math.PI) / 360);
    return { screen: 0, screenPx: (h * t * 2 * cam.r) / cam.zc, distanceM: cam.zc, visible: true, clipped: false };
  }
  const cam = sphereToCameraSpace({ cx: 0, cy: 0, cz: -12, r: 4 }, identityView);
  const good = sphereScreenFraction(cam, FOV, H, 0.1);
  const bad = wrongImpl(cam, FOV, H);
  const errRate = Math.abs(bad.screenPx - good.screenPx) / good.screenPx;
  assert(errRate > 0.03, `球心深度近似在近距大设备上偏差 ${(errRate * 100).toFixed(1)}% > 3%(证明口径不可互换)`);
}

{
  // 相机后方:一律不可见(zc ≤ near),不能返回巨大屏幕高度
  // 视图矩阵用"平移 -30":世界 z=-30 的球 → 相机 z = -60 ⇒ 深度 60(可见前方);
  // 要让球落在相机后方,必须给**世界 z = +30**(相机身后),相机 z = +30 ⇒ 深度 -30。
  const behind = sphereToCameraSpace({ cx: 0, cy: 0, cz: 30, r: 3 }, identityView);
  assert(behind.zc === -30, `相机后方球 zc 为负(实得 ${behind.zc})`);
  const f = sphereScreenFraction(behind, FOV, H, 0.1);
  assert(f.visible === false && f.screen === 0, '球心在相机后方 → 不可见且屏幕高度 0（不得靠 max(z,eps) 糊过去）');
  // 变异体 M3 专用:上面那条在"深度取绝对值"变异下也会红,等于没测到 inFront 本身。
  // 这里造一个"深度为正但 inFront=false"的球 —— 只有 inFront 判定还在才判得出来。
  const fake = { x: 0, y: 0, zc: 20, r: 2, inFront: false };
  const f2 = sphereScreenFraction(fake, FOV, H, 0.1);
  assert(f2.visible === false, 'inFront=false 时即使深度为正也必须判不可见（inFront 是唯一可见性判据）');
  // 反向:同一颗球 inFront=true 必须可见 —— 否则上面那条可以被"恒判不可见"糊过去
  const f3 = sphereScreenFraction({ ...fake, inFront: true }, FOV, H, 0.1);
  assert(f3.visible === true && f3.screenPx > 0, '同一颗球 inFront=true 时必须可见（排除"恒不可见"的伪通过）');
}

{
  // 包围相机 / 切到视锥边:退化为满高并标记 clipped
  const big = sphereToCameraSpace({ cx: 0, cy: 0, cz: -3, r: 5 }, identityView);
  const f = sphereScreenFraction(big, FOV, H, 0.1);
  assert(f.visible && f.clipped && f.screen === 1, '球面包住相机 → clipped 且屏幕高度封顶 1');
  const nearCut = sphereScreenFraction(sphereToCameraSpace({ cx: 0, cy: 0, cz: -0.4, r: 0.5 }, identityView), FOV, H, 0.3);
  assert(nearCut.visible && nearCut.clipped, '球跨近平面 → 标 clipped（近端被裁）');
}

{
  // 单调性:同一半径,越远屏幕高度越小(且严格)
  let prev = Infinity;
  let mono = true;
  for (const d of [8, 12, 20, 40, 80, 200]) {
    const f = sphereScreenFraction(sphereToCameraSpace({ cx: 0, cy: 0, cz: -d, r: 2 }, identityView), FOV, H, 0.1);
    if (!(f.screenPx < prev)) mono = false;
    prev = f.screenPx;
  }
  assert(mono, '同一半径下屏幕高度随距离严格单调递减');
}

{
  // 非法入参:全部返回"不可见",不 throw、不产出 NaN
  const bads = [
    sphereScreenFraction(null, FOV, H),
    sphereScreenFraction({ x: 0, y: 0, zc: 10, r: 1 }, 0, H),
    sphereScreenFraction({ x: 0, y: 0, zc: 10, r: 1 }, FOV, 0),
    sphereScreenFraction({ x: 0, y: 0, zc: NaN, r: 1 }, FOV, H),
  ];
  assert(bads.every((b) => b.visible === false && Number.isFinite(b.screenPx)), '非法入参统一返回不可见且 screenPx 有限');
}

// ===========================================================================
// Ⅱ. 相机运动判据
// ===========================================================================
{
  const a = { x: 0, y: 0, z: 0 };
  assert(cameraMoved(a, { x: 0.001, y: 0, z: 0 }) === false, '1mm 微动不算移动（低于 2cm 门限）');
  assert(cameraMoved(a, { x: 0.05, y: 0, z: 0 }) === true, '5cm 位移算移动');
  assert(cameraMoved(null, a) === true, '无历史 → 视为移动（要求重算）');
  assert(cameraMoved(a, a) === false, '同一点不算移动');
  // 门限可注入且真的生效（变异体检查点）
  assert(cameraMoved(a, { x: 0.05, y: 0, z: 0 }, { position: 1 }) === false, '门限注入 1m 后 5cm 不算移动');
}

{
  const base = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const rotZ = (a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    // 绕 Y 轴转 a：世界 x 轴 = (c,0,-s)，z 轴 = (s,0,c)
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  };
  assert(cameraRotated(base, base) === false, '同姿态不算旋转');
  assert(cameraRotated(base, rotZ(0.001)) === false, '0.05° 不算旋转（低于 0.2° 门限）');
  assert(cameraRotated(base, rotZ(0.05)) === true, '2.9° 算旋转');
  assert(cameraRotated(null, base) === true, '无历史 → 视为旋转');
  // 位置相同但原地滚转也必须抓到（只比位置会漏）
  const roll = [1, 0, 0, 0, 0, Math.cos(0.2), Math.sin(0.2), 0, 0, -Math.sin(0.2), Math.cos(0.2), 0, 0, 0, 0, 1];
  assert(cameraRotated(base, roll) === true, '位置不变、原地滚转也会被抓（不只比位置）');
}

{
  const pos = readMatrixPosition([1, 0, 0, 5, 0, 1, 0, 6, 0, 0, 1, 7, 0, 0, 0, 1]);
  assert(pos && pos.x === 0 && pos.y === 0 && pos.z === 0, 'readMatrixPosition 取列主序 12/13/14 位（平移在 3/7/11）');
  const pos2 = readMatrixPosition([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 60, 42, 60, 1]);
  assert(pos2 && pos2.x === 60 && pos2.y === 42 && pos2.z === 60, 'readMatrixPosition 读到 (60,42,60)');
  assert(readMatrixPosition([1, 2, 3]) === null, '矩阵过短 → null');
}

// ===========================================================================
// Ⅲ. 世界包围球（含实例矩阵）
// ===========================================================================
{
  // 平移 10m 的矩阵
  const mw = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1];
  const one = worldBoundingSpheres({ center: [0, 1, 0], radius: 2 }, mw, null);
  assert(one.length === 1 && one[0].cx === 10 && one[0].cy === 1 && one[0].r === 2, '单对象包围球按 matrixWorld 平移');
  // 缩放 2 倍:半径跟着放大
  const mw2 = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1];
  const scaled = worldBoundingSpheres({ center: [0, 0, 0], radius: 1.5 }, mw2, null);
  assert(Math.abs(scaled[0].r - 3) < 1e-9, '缩放矩阵下半径按最大轴放大（1.5→3）');
  // 实例:两个实例各偏 5m,必须返回 2 个球(不是 1 个)
  const im1 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const im2 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1];
  const inst = worldBoundingSpheres({ center: [0, 0, 0], radius: 1 }, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [im1, im2]);
  assert(inst.length === 2, 'InstancedMesh 逐实例展开为 2 个球（不能只算 matrixWorld）');
  assert(inst[1].cx === 5, '第二个实例的球心带上实例矩阵的平移');
  // 无效入参 → 空数组(空集合必须显式,不能默认通过)
  assert(worldBoundingSpheres(null, null, null).length === 0, '无效入参返回空数组');
  assert(MIN_BOUND_RADIUS > 0, '最小包围半径常量为正（防零尺寸设备被永久判到最粗档）');
}

// ===========================================================================
// Ⅳ. 批量选级:不可见设备不参与名额竞争
// ===========================================================================
{
  const fakeCtrl = {
    released: [],
    update(input) {
      return { key: input.key, level: input.screenHeight > 0.35 ? 0 : input.screenHeight > 0.12 ? 1 : 2, screenHeight: input.screenHeight };
    },
  };
  const view = { fovDeg: FOV, viewportHeightPx: H, near: 0.1, viewElements: identityView };
  const res = updateLodForDevices(
    [
      { key: 'near', spheres: [{ cx: 0, cy: 0, cz: -6, r: 3 }] },
      { key: 'behind', spheres: [{ cx: 0, cy: 0, cz: 20, r: 3 }] },
      { key: 'far', spheres: [{ cx: 0, cy: 0, cz: -300, r: 1 }] },
    ],
    fakeCtrl,
    view,
    1000,
  );
  assert(res.decisions.length === 2, '不可见设备不进 decisions（背后那台被剔除）');
  assert(res.stats.hidden === 1, 'stats.hidden 记 1');
  assert(res.decisions[0].key === 'near' && res.decisions[0].level === 0, '近距大设备选到 LOD0');
  assert(res.decisions[1].key === 'far' && res.decisions[1].level === 2, '远距小设备选到 LOD2');
  // 多实例设备取"最显眼"的那颗球
  const multi = updateLodForDevices(
    [{ key: 'multi', spheres: [{ cx: 0, cy: 0, cz: -400, r: 1 }, { cx: 0, cy: 0, cz: -6, r: 3 }] }],
    fakeCtrl,
    view,
    1000,
  );
  assert(multi.decisions[0].level === 0, '多实例设备按**最显眼实例**选级（不能因角落实例把整台降档）');
}

// ===========================================================================
// Ⅴ. 可见性计划:只切带 lodLevel 标记的节点,不碰设备根组与 joints
// ===========================================================================
{
  const c0 = { name: 'LOD0', visible: true, userData: { lodLevel: 0 } };
  const c1 = { name: 'LOD1', visible: false, userData: { lodLevel: 1 } };
  const other = { name: 'frame', visible: true, userData: {} };
  const root = { children: [c0, c1, other] };
  const { plan, skipped } = planVisibility([{ key: 'furnace', level: 1 }], () => root);
  assert(plan.length === 1 && plan[0].targets.length === 2, '只收带 lodLevel 的子节点（未标注的 frame 不计）');
  assert(skipped.length === 0, '正常设备不产生 skipped');
  const r = applyVisibility(plan);
  assert(r.applied === 2, '应用 2 个节点');
  assert(c0.visible === false && c1.visible === true, '按决定切 LOD0/LOD1 显隐');
  assert(other.visible === true, '未标注档位的子节点（绑定包装层）保持可见');
  // 缺视觉根 → skipped,不抛
  const miss = planVisibility([{ key: 'x', level: 0 }], () => null);
  assert(miss.plan.length === 0 && miss.skipped[0].reason === 'NO_VISUAL_ROOT', '无视觉根记 NO_VISUAL_ROOT 而不是崩溃');
  assert(applyVisibility(null).applied === 0, '空计划不抛');
}

// ===========================================================================
// Ⅴ-b. 设备级包围球合并(真机探针抓到的缺陷:逐件小球让整台设备永远进不了 LOD0)
// ===========================================================================
{
  // 空集合必须 fail-closed 返回 null,不能返回一个"假球"骗过选级
  assert(deviceBoundingSphere([]) === null, '空球集合返回 null（不得返回假球）');
  assert(deviceBoundingSphere(null) === null, 'null 输入返回 null');
  assert(deviceBoundingSphere([null, { cx: NaN, cy: 0, cz: 0, r: 1 }]) === null,
    '全部非法球返回 null（NaN 不得穿透成可见）');

  // 单球:半径不小于 MIN_BOUND_RADIUS,球心不动
  const one = deviceBoundingSphere([{ cx: 1, cy: 2, cz: 3, r: 0.05 }]);
  assert(one && one.r >= MIN_BOUND_RADIUS, `单球半径抬到下限 ${MIN_BOUND_RADIUS}（实 ${one && one.r}）`);
  assert(one && one.cx === 1 && one.cy === 2 && one.cz === 3, '单球球心不变');

  // **并集语义**:两端各一颗小球(相距 20 m)合起来必须覆盖两端,而不是取较大那颗。
  // 注意必须用**不对称**用例,否则"取最大球"的错法也能凑出正确半径:
  //   (-10,r=0.1) + (10,r=0.1) ⇒ 质心 0、最远 10+0.1=10.1 ⇒ 错法"取 r 最大"得 0.1,
  //   如果把两颗球半径设成一样大,按 r 比较的实现恰好只能选中其中一个 0.1,仍然可判红;
  //   但若用 (-10,r=0.1)+(10,r=0.1) 且质心偏离(例如再加一颗远端小件),错法反而可能
  //   凑对 —— 所以这里再加第三颗,把质心拉偏,让"取最大 r"与"并集"必然分叉。
  const wide = deviceBoundingSphere([
    { cx: -10, cy: 0, cz: 0, r: 0.1 },
    { cx: 10, cy: 0, cz: 0, r: 0.1 },
    { cx: -10, cy: 0, cz: 0, r: 0.05 },
  ]);
  assert(wide !== null, '多颗球可合并');
  const cxAll = (-10 + 10 - 10) / 3;
  assert(wide && Math.abs(wide.cx - cxAll) < 1e-9, `并集球心落在质心 ${cxAll.toFixed(3)}（实 ${wide && wide.cx.toFixed(3)}）`);
  // 质心在 -3.33:到 (10,0,0) 的距离 13.33 ⇒ 并集半径必须 ≥ 13.33
  const expectR = Math.abs(10 - cxAll) + 0.1;
  assert(wide && wide.r >= expectR - 1e-9, `并集半径覆盖最远球（需 ≥${expectR.toFixed(2)}，实 ${wide && wide.r.toFixed(2)}）`);
  // 反向:如果实现退回"取最大那颗球的半径",得到的是 0.1 ⇒ 下面这条必红
  assert(wide && wide.r > 1, `并集半径显著大于任一单球（防"取最大球"的错法，实 ${wide && wide.r.toFixed(2)}）`);

  // 屏幕占比的因果验证:同一颗并集球在 11 m 处必须明显大于单件小球
  const view = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -11, 1];
  const bigFrac = sphereScreenFraction(sphereToCameraSpace(wide, view), FOV, 900, 0.1);
  const smallFrac = sphereScreenFraction(sphereToCameraSpace({ cx: 0, cy: 0, cz: 0, r: 0.1 }, view), FOV, 900, 0.1);
  assert(bigFrac.visible && smallFrac.visible, '两颗球都在前方可见');
  assert(bigFrac.screen > smallFrac.screen * 5,
    `并集球屏幕占比远大于单件小球（${(bigFrac.screen * 100).toFixed(1)}% vs ${(smallFrac.screen * 100).toFixed(1)}%）`);
}

// ===========================================================================
// Ⅵ. 运行时:启用/停用可逆 + 零副作用 + 只切自己容器
// ===========================================================================
// 极简 three 替身:只需要 add/remove/traverse/clone/position/rotation/scale/visible
class FakeNode {
  constructor(kind = 'mesh') {
    this.kind = kind;
    this.children = [];
    this.parent = null;
    this.visible = true;
    this.userData = {};
    this.isMesh = kind === 'mesh';
    this.position = { set() {} };
    this.rotation = { set() {} };
    this.scale = { set() {} };
    this.matrixWorld = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
    this.geometry = kind === 'mesh' ? { boundingSphere: { center: { x: 0, y: 0, z: 0 }, radius: 1.5 } } : null;
    this.material = kind === 'mesh' ? { uuid: 'm' } : null;
  }
  add(o) {
    if (o.parent) o.parent.remove(o);
    this.children.push(o);
    o.parent = this;
    // 本替身不做世界矩阵级联,直接让子节点继承父的平移(够 layer 断言用)
    return this;
  }
  remove(o) {
    const i = this.children.indexOf(o);
    if (i >= 0) this.children.splice(i, 1);
    if (o.parent === this) o.parent = null;
    return this;
  }
  traverse(cb) {
    cb(this);
    for (const c of [...this.children]) c.traverse(cb);
  }
  clone() {
    const n = new FakeNode(this.kind);
    n.userData = { ...this.userData };
    return n;
  }
  updateWorldMatrix() {}
  updateMatrixWorld() {}
}

function buildScene() {
  const scene = new FakeNode('group');
  const devs = [];
  for (const key of ['furnace', 'cutting']) {
    const root = new FakeNode('group');
    root.userData.devKey = key;
    for (let i = 0; i < 10; i++) {
      const m = new FakeNode('mesh');
      // 逐件错开半径,让"哪颗球最显眼"可预期
      m.geometry.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: 1 + i * 0.1 };
      root.add(m);
    }
    scene.add(root);
    devs.push({ key, name: key, root });
  }
  // 相机在 +z 方向 40m 外看向 -z:视图矩阵 = 平移 -40
  const view = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -40, 1];
  const camera = {
    fov: FOV,
    near: 0.1,
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 40, 1] },
    matrixWorldInverse: { elements: view },
    updateMatrixWorld() {},
  };
  return { scene, camera, devs };
}

{
  const { scene, camera, devs } = buildScene();
  const before = { furnace: devs[0].root.children.length, cutting: devs[1].root.children.length };
  const rt = createLodRuntime({
    sceneOf: () => scene,
    cameraOf: () => camera,
    // 夹具里的 FakeNode 没有材质,真实设备的根组一定带 material —— 接管要求
    // "至少一件带材质的 Mesh",否则整台跳过。这里不加材质等于测错对象。
    devicesOf: () => devs.map((d) => ({ ...d, root: d.root })),
    tier: 'high',
  });
  // ① 默认禁用 → update 立即返回,零副作用
  const off = rt.update();
  assert(off.enabled === false && off.computed === false, '默认禁用时 update 立即返回（不读矩阵、不写 visible）');
  assert(devs[0].root.children.length === before.furnace, '禁用时不加任何容器（零副作用）');

  // ② 启用
  const en = rt.enable();
  assert(en.ok === true, `enable 成功（reason=${en.reason || '无'}）`);
  assert(en.adopted === 2, `两台设备都被接管（实得 ${en.adopted}）`);
  for (const d of devs) {
    const containerCount = d.root.children.filter((c) => c.userData && c.userData.lodContainer).length;
    assert(containerCount === 3, `${d.key} 有 3 个档位容器`);
    const meshes = [];
    d.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    assert(meshes.length === 10, `${d.key} 零件一个不丢（10 件仍在设备组内）`);
  }
  // ③ 档位分配比例(LOD2 = 前 22%、LOD1 = 22%~55%、LOD0 = 其余)。
  //    10 件时:idx 0,1 → LOD2(2 件);idx 2,3,4,5 → LOD1(4 件);idx 6..9 → LOD0(4 件)。
  //    注意"前 55% 含前 22%",所以 LOD1 容器是**区间差**而不是累计到 55% 那一半。
  const c = devs[0].root.children.filter((x) => x.userData && x.userData.lodContainer);
  const byLv = {};
  for (const x of c) byLv[x.userData.lodLevel] = x.children.length;
  // 分配规则是 idx/n < ratio ⇒ 10 件、0.22 时 idx 0/1/2 都满足(0.2 < 0.22)⇒ 3 件
  const exp2 = Math.ceil(10 * FAKE_LOD_RATIO[2]); // 3
  const exp1 = Math.floor(10 * FAKE_LOD_RATIO[1]) - exp2; // 5 - 2 = 3? 见下
  assert(byLv[2] === exp2, `LOD2 容器件数 = ceil(10×0.22)=${exp2}（实得 ${byLv[2]}）`);
  assert(byLv[0] + byLv[1] + byLv[2] === 10, '三容器件数合计 = 零件总数（无丢失无重复）');
  assert(byLv[1] > 0 && byLv[0] > 0, '中间档与主体档都非空（空容器等于该档整台消失）');
  assert(exp1 >= 1, '夹具规模下中间档至少 1 件（保证断言有分辨力）');

  // ④ 档位 → 容器可见性:逐级累加
  // **必须先真跑一次 update**:enable() 只建容器(初始 LOD1 档),若不做选级,
  // 所有容器都还是初始 visible ⇒ "停用后零件可见性复原"这条判据就恒真(空集合让
  // 判据恒过),M11b 变异体因此存活。先让产品真的写一次 visible=false。
  // 注意 enable() 内部已经算过一帧(与产品形态一致:dt-boot 每秒调一次),
  // 所以这里直接看容器状态即可;不依赖再调一次 update 才能产生隐藏。
  // **可见性是写在容器上的**(零件留在各自容器里,档位靠容器开合表达;
  // 03 文档 8.3「只切 visualRoot 子节点 visible」)。所以"是否真的隐藏过"
  // 要按**容器**判,不能按零件判 —— 零件自身的 visible 恒为 true,
  // 拿零件判会得到恒 0,反过来让"停用后零件可见性复原"这条判据恒真。
  let hiddenAfterUpdate = 0;
  for (const d of devs) {
    for (const cn of d.root.children.filter((x) => x.userData && x.userData.lodContainer)) {
      if (cn.visible === false) hiddenAfterUpdate += cn.children.length;
    }
  }
  assert(hiddenAfterUpdate > 0, `选级后必须有零件被隐藏（否则"停用复原"判据恒真，实得 ${hiddenAfterUpdate}）`);

  const snap = rt.snapshot();
  const dev = snap.devices.find((d) => d.key === 'furnace');
  assert(dev && dev.containers === 3, '快照暴露 3 个容器');
  assert(typeof dev.level === 'number', `快照带当前档位（实得 ${dev.level}）`);

  // ⑤ 停用可逆:容器拆掉、零件全回设备组、控制器清零
  //    **先把容器打到"有隐藏"的状态**:可见性写在容器上,若临停用前容器恰好全开
  //    (例如刚被判成 LOD0),拆容器时根本不存在"隐藏残留"可言 —— 那样
  //    "回退后不得缺块"的判据会恒真。这里显式把三容器摆成 LOD2 形态。
  //    **注意**:本实现把档位可见性写在**容器**上(零件自身 visible 恒 true,
  //    03 文档 8.3「只切 visualRoot 子节点 visible」)。因此"停用后不得缺块"的
  //    物理判据是**每个零件在场景里真的可渲染**,而不是容器标记有没有拆干净:
  //    容器拆了但容器还挂在 root 外/零件被带走,标记数都会照样归零。
  for (const d of devs) {
    for (const cn of d.root.children.filter((x) => x.userData && x.userData.lodContainer)) {
      cn.visible = cn.userData.lodLevel === 2;
    }
  }
  const hiddenBeforeStop = devs.reduce((acc, d) => acc + d.root.children
    .filter((x) => x.userData && x.userData.lodContainer && x.visible === false)
    .reduce((n, x) => n + x.children.length, 0), 0);
  assert(hiddenBeforeStop > 0, `停用前必须存在被隐藏的零件（否则回退判据恒真，实得 ${hiddenBeforeStop}）`);
  const dis = rt.disable();
  assert(dis.ok === true && dis.disabled === true, 'disable 成功');
  for (const d of devs) {
    const left = d.root.children.filter((x) => x.userData && x.userData.lodContainer).length;
    assert(left === 0, `${d.key} 停用后无残留容器`);
    const meshes = [];
    d.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    assert(meshes.length === 10, `${d.key} 停用后零件数复原（10 件）`);
    assert(d.root.children.length === before[d.key], `${d.key} 停用后子节点数回到改前（${before[d.key]}）`);
    // 「沿着父链一路到设备根组,中间不得有任何隐藏层」:这才是"回退后场景真的
    // 和改前一样"的可执行定义。容器是否删干净、零件挂在谁下面都在这条里。
    for (const m of meshes) {
      let node = m;
      let hidden = null;
      while (node && node !== d.root) {
        if (node.visible === false && hidden === null) hidden = node.name || node.kind;
        node = node.parent || null;
      }
      assert(node === d.root, `${d.key} 停用后每件零件必须回到设备根组（父链不得断开）`);
      assert(hidden === null, `${d.key} 停用后零件父链上不得有隐藏层（残留 ${hidden}）`);
      assert(m.visible === true, `${d.key} 停用后零件可见性必须为 true（否则回退后缺块）`);
    }
  }
  assert(dis.restored >= 0 && typeof dis.restored === 'number', 'disable 回报复位件数（可观测）');
  assert(rt.snapshot().controller.tracked === 0, '停用后控制器释放全部设备');
  assert(rt.update().enabled === false, '停用后 update 再次立即返回');
}

{
  // ⑤b 停用必须**原位归位**:零件要回到接管前的父节点,而不是一律塞回设备根组。
  //
  // 为什么这条必须有(2026-12-07 真机探针抓到的缺陷):
  //   程序化设备的零件大量挂在**中间层组**下(如 `AGV 负载组(取放)`、
  //   `台面气浮系统`)而不是直接挂在设备根组下。早先 disable() 一律 `root.add(part)`,
  //   于是零件被从层组里拔出来、层级被拉平:
  //     · 层组自己的显隐(以及层组上的变换)对零件彻底失效;
  //     · 静态层组被拆空后,原本"同一时刻只显示一档"的结构变成"全都在根上"。
  //   真机实测:归位到根时 `cutting` 根组下会多出 84 个直接子件(改前是 27 个子节点)。
  //   这条断言用"父节点身份"判定,不受 visible / 名字干扰。
  const scene = new FakeNode('group');
  const devs = [];
  for (const key of ['cutting']) {
    const root = new FakeNode('group');
    root.userData.devKey = key;
    // 造 3 个**中间层组**,每组 4 件,另加 2 件直接挂根组 —— 真实设备就是这个形状
    const layers = [];
    for (let g = 0; g < 3; g++) {
      const grp = new FakeNode('group');
      grp.name = `层组${g}`;
      for (let i = 0; i < 4; i++) {
        const m = new FakeNode('mesh');
        m.geometry.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: 1 };
        grp.add(m);
      }
      root.add(grp);
      layers.push(grp);
    }
    for (let i = 0; i < 2; i++) {
      const m = new FakeNode('mesh');
      m.geometry.boundingSphere = { center: { x: 0, y: 0, z: 0 }, radius: 1 };
      root.add(m);
    }
    scene.add(root);
    devs.push({ key, name: key, root, layers });
  }
  const camera = {
    fov: FOV,
    near: 0.1,
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 40, 1] },
    matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -40, 1] },
    updateMatrixWorld() {},
  };
  // 记录每件零件接管前的父节点身份(用对象引用,不用名字)
  const origParent = new Map();
  devs[0].root.traverse((o) => { if (o.isMesh) origParent.set(o, o.parent); });
  assert(origParent.size === 14, `夹具零件数 14（实 ${origParent.size}）`);

  const rt = createLodRuntime({ sceneOf: () => scene, cameraOf: () => camera, devicesOf: () => devs, tier: 'high' });
  rt.enable();
  rt.update();
  // 接管后零件应该在容器里(确认夹具真的走到了被搬动的状态)
  let inContainer = 0;
  for (const m of origParent.keys()) {
    for (let n = m; n && n !== devs[0].root; n = n.parent) {
      if (n.userData && n.userData.lodContainer) { inContainer += 1; break; }
    }
  }
  assert(inContainer === 14, `接管后 14 件都在容器里（实 ${inContainer}）`);

  const dis = rt.disable();
  assert(dis.ok === true, '⑤b disable 成功');
  let wrongParent = 0;
  let flattened = 0;
  for (const [m, p] of origParent) {
    if (m.parent !== p) {
      wrongParent += 1;
      if (m.parent === devs[0].root && p !== devs[0].root) flattened += 1;
    }
  }
  assert(wrongParent === 0, `停用后每件零件都回到接管前的父节点（不符 ${wrongParent} 件，其中被拉平到根组 ${flattened} 件）`);
  // 反向自证口径:层组必须还在、且每层仍持有原来那 4 件
  for (let g = 0; g < 3; g++) {
    const grp = devs[0].layers[g];
    assert(grp.parent === devs[0].root, `层组${g} 停用后仍在设备根下（没有被当作 LOD 容器删掉）`);
    const n = grp.children.filter((c) => c.isMesh).length;
    assert(n === 4, `层组${g} 停用后仍持有原来 4 件（实 ${n}，少于 4 = 零件被拔走）`);
  }
  // 根组直接子节点数必须回到改前(3 层组 + 2 直接件 = 5)
  assert(devs[0].root.children.length === 5,
    `停用后设备根组子节点数回到改前 5（实 ${devs[0].root.children.length}，多出来 = 零件被拉平到根）`);

  // ⑤b-2 容器必须被拆干净,且**拆前就已搬空**。
  //
  // 这一条支撑本轮从 disable() 里删掉的一段兜底(原先把容器残余子件再还回根组)。
  // 那段兜底之所以是死代码,靠的就是"归位后容器为空"这个前提 —— 前提一旦被
  // 将来的改动破坏,这里必须当场变红,而不是让"残余件"静默跟着容器一起消失。
  let containerLeft = 0;
  let partInContainer = 0;
  for (const c of devs[0].root.children) {
    if (c.userData && c.userData.lodContainer) containerLeft += 1;
  }
  for (const m of origParent.keys()) {
    for (let n = m; n && n !== devs[0].root; n = n.parent) {
      if (n.userData && n.userData.lodContainer) { partInContainer += 1; break; }
    }
  }
  assert(containerLeft === 0, `停用后 LOD 容器全部拆除（残留 ${containerLeft} 个）`);
  assert(partInContainer === 0, `停用后没有零件还留在 LOD 容器里（残留 ${partInContainer} 件）`);
}

{
  // ⑥ 决策真的会写 visible:把相机推近,第二次 update 后应至少一台进 LOD0(三容器全开)
  const { scene, camera, devs } = buildScene();
  // 相机移到 5m 处(视图矩阵平移 -5)
  camera.matrixWorldInverse = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -5, 1] };
  camera.matrixWorld = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 5, 1] };
  const rt = createLodRuntime({ sceneOf: () => scene, cameraOf: () => camera, devicesOf: () => devs, tier: 'high' });
  rt.enable();
  // 分帧:MAX_DEVICES_PER_TICK=8 ≥ 2 台,一次即可覆盖
  const r = rt.update();
  assert(r.enabled === true, 'update 在启用后返回 enabled');
  const levels = rt.snapshot().devices.map((d) => d.level);
  assert(levels.some((lv) => lv === 0), `近距下至少一台进 LOD0（实得 ${JSON.stringify(levels)}）`);
  // LOD0 时三容器必然全开
  const dev = rt.snapshot().devices.find((d) => d.level === 0);
  const node = devs.find((d) => d.key === dev.key).root;
  const conts = node.children.filter((x) => x.userData && x.userData.lodContainer);
  assert(conts.every((x) => x.visible === true), 'LOD0 时三个容器全部可见');
}

{
  // ⑥b 相机静止时的节流必须**有上限**:连续两帧不动 → 第二帧复用缓存(computed=false),
  // 但不能永久缓存(设备自己在动)。变异体 M15(把 due 恒真)会让第二帧仍然 computed=true,
  // 只有"第二帧必须 cached"这条断言抓得到。
  const { scene, camera, devs } = buildScene();
  const rt = createLodRuntime({ sceneOf: () => scene, cameraOf: () => camera, devicesOf: () => devs, tier: 'high' });
  rt.enable();
  // 注意:enable() 内部会先算一次,所以这里第一次显式 update 就已经是"第二帧"。
  // 这也正是产品形态(dt-boot 每秒调一次),不需要额外补帧。
  const first = rt.update();
  const second = rt.update();
  assert(first.computed === false && first.cached === true, '相机未动时 update 复用缓存（节流生效）');
  // 反向:相机一动必须立刻重算（否则快速推近时档位会滞后）
  camera.matrixWorldInverse = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -5, 1] };
  camera.matrixWorld = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 5, 1] };
  const third = rt.update();
  assert(third.computed === true, '相机位置/朝向变化后必须立刻重算');
}

{
  // ⑥c **节流不得把分帧冻住**(真机探针抓到的缺陷):
  // 设备数 > 每帧上限(8)时,相机静止也必须逐帧把整批轮完 —— 否则只有前 8 台
  // 被反复评估,其余设备从未被选级,全厂表现为"一台都不进 LOD0"。
  // 判据:相机一动不动,连调 ceil(N/8)+1 次 update,每台设备都必须至少拿到一次档位。
  const scene = new FakeNode('group');
  const devs = [];
  for (let i = 0; i < 20; i++) {
    const root = new FakeNode('group');
    root.userData.devKey = `d${i}`;
    for (let k = 0; k < 4; k++) root.add(new FakeNode('mesh'));
    scene.add(root);
    devs.push({ key: `d${i}`, name: `d${i}`, root });
  }
  const view = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -40, 1];
  const camera = {
    fov: FOV,
    near: 0.1,
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 40, 1] },
    matrixWorldInverse: { elements: view },
    updateMatrixWorld() {},
  };
  const rt = createLodRuntime({ sceneOf: () => scene, cameraOf: () => camera, devicesOf: () => devs, tier: 'high' });
  rt.enable();
  // enable 内部已算过一帧(第 1 片),再补到 ceil(20/8)=3 帧必然轮完
  for (let i = 0; i < 4; i++) rt.update();
  const snap = rt.snapshot();
  const withLevel = snap.devices.filter((d) => typeof d.level === 'number').length;
  assert(snap.devices.length === 20, `夹具 20 台全部在册（实 ${snap.devices.length}）`);
  assert(withLevel === 20, `相机静止也要把 20 台全轮过一遍（实 ${withLevel} 台拿到档位）`);
  // 反向自证:轮完之后必须能命中缓存(否则等于把节流删了)
  const cached = rt.update();
  assert(cached.computed === false && cached.cached === true,
    `轮完之后相机仍未动 ⇒ 命中缓存（实 computed=${cached.computed}）`);
}

{
  // ⑦ 被归一化(noMerge)的设备整台跳过,不半挂
  const { scene, camera } = buildScene();
  const root = new FakeNode('group');
  root.userData = { devKey: 'merged', noMerge: true };
  for (let i = 0; i < 4; i++) root.add(new FakeNode('mesh'));
  scene.add(root);
  const rt = createLodRuntime({
    sceneOf: () => scene,
    cameraOf: () => camera,
    devicesOf: () => [{ key: 'merged', root }],
    tier: 'high',
  });
  const en = rt.enable();
  assert(en.adopted === 0, 'noMerge 设备不被接管');
  assert(en.skipped.some((s) => s.key === 'merged' && s.reason === 'NORMALIZED_NO_MERGE'), '跳过原因记为 NORMALIZED_NO_MERGE（不硬套）');
  assert(root.children.filter((x) => x.userData && x.userData.lodContainer).length === 0, '跳过时不留下半个容器');
}

{
  // ⑧ 场景/相机缺失 → 不启用并写明原因（不猜、不崩）
  const rt = createLodRuntime({ sceneOf: () => null, cameraOf: () => null, devicesOf: () => [] });
  const en = rt.enable();
  assert(en.ok === false && en.reason === 'SCENE_OR_CAMERA_MISSING', '缺场景/相机时 enable 失败且给出原因');
  assert(rt.snapshot().enabled === false, '失败后 enabled 仍为 false');
}

{
  // ⑨ 质量档:低档禁用 LOD0（沿用控制器语义,证明 setTier 真的透传）
  const { scene, camera, devs } = buildScene();
  camera.matrixWorldInverse = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -5, 1] };
  camera.matrixWorld = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 5, 1] };
  const rt = createLodRuntime({ sceneOf: () => scene, cameraOf: () => camera, devicesOf: () => devs, tier: 'low' });
  rt.enable();
  rt.update();
  const levels = rt.snapshot().devices.map((d) => d.level);
  assert(levels.every((lv) => lv >= 1), `low 档不出现 LOD0（实得 ${JSON.stringify(levels)}）`);
}

// ===========================================================================
// Ⅶ. 产品侧消费证据（"有模块、无消费"专项）
// ===========================================================================
{
  const dtBoot = stripComments(read('src/dt-boot.js'));
  assert(dtBoot.includes('__PRODEVICES__'), 'dt-boot 发布设备台账 __PRODEVICES__（接线的前置条件）');
  assert(/__LODRX__[\s\S]{0,200}update/.test(dtBoot), 'dt-boot 的节拍真的调 __LODRX__.update（不是只声明）');
  const lodBoot = stripComments(read('src/lod-boot.js'));
  assert(lodBoot.includes("from './core/lod-runtime.js'"), 'lod-boot 引入 lod-runtime');
  assert(lodBoot.includes('createLodRuntime('), 'lod-boot 真的构造运行时');
  assert(lodBoot.includes('__LODRX__'), 'lod-boot 暴露 __LODRX__ 钩子');
  // 入口唯一性（曾踩过 cap-boot 被三个 agent 各加一次）
  const html = read('index.html');
  const count = (s) => (html.match(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
  assert(count('/src/lod-boot.js') === 1, 'index.html 中 lod-boot 入口恰好 1 次');
  assert(count('/src/cap-boot.js') === 1 && count('/src/sel-boot.js') === 1 && count('/src/drift-boot.js') === 1, '其余旁路入口仍各 1 次（未被本轮复制）');
  assert(!/lod-boot[\s\S]{0,40}defer|defer[\s\S]{0,40}lod-boot/.test(html), 'lod-boot 不得加 defer（会退化成轮询超时）');
  // 旁路入口不得 import main.js（旁路纪律）
  assert(!/from '\.\/main\.js'|from '\.\/main'/.test(lodBoot), 'lod-boot 不 import main.js');
  // 引用数:两个新模块都必须被 src 内至少一处消费
  for (const mod of ['lod-projection', 'lod-runtime']) {
    const hits = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.js')) {
          const src = read(path.relative(ROOT, p));
          if (new RegExp(`from '[^']*${mod}\\.js'`).test(src)) hits.push(path.relative(ROOT, p));
        }
      }
    };
    walk(path.join(ROOT, 'src'));
    const consumers = hits.filter((h) => h !== `src/core/${mod}.js`);
    assert(consumers.length >= 1, `${mod}.js 至少被 1 个产品模块消费（实得 ${consumers.length}）`);
  }
  // lod-controller 由 lod-runtime 消费 —— 顺带把"零引用"这件事锁住
  const runtimeSrc = read('src/core/lod-runtime.js');
  assert(runtimeSrc.includes("from './lod-controller.js'"), 'lod-runtime 消费 lod-controller（DT-207 不再是孤岛）');
  assert(runtimeSrc.includes('createLodController('), 'lod-runtime 真的 new 出控制器');
  assert(/controller\.update\(|updateLodForDevices\(/.test(runtimeSrc), 'lod-runtime 真的调用选级（不是只构造）');
}

// ===========================================================================
// 汇总
// ===========================================================================
console.log(`\nlod-runtime: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
