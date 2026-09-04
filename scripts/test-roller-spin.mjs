// 辊道自转正确性回归测试:node scripts/test-roller-spin.mjs
// 背景:辊道被合为单个 InstancedMesh 后,主循环若用 im.rotation.x = t * speed 驱动,
//       整排辊子会作为一个刚体绕原点翻转("一排辊子立起来"),而不是逐根自转。
// 本测试锁死三条不变式:
//   ① 辊心位置恒定 —— 自转角变化时,每个 instance 的平移列不得改变
//   ② 自身纵轴恒定 —— 圆柱局部 Y 轴在世界系的方向必须与 axis 平行(不能倒)
//   ③ 姿态确实在变 —— 不同自转角下旋转部分必须不同(否则等于没转)
//   ④ 刚体零旋转 —— InstancedMesh 自身 rotation 必须保持 identity
import * as THREE from 'three';
import { createRollerInstanced, spinRollers, rollerSpin } from '../src/factory/equipment/roller-helper.js';

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass += 1; console.log(`  ✓ ${msg}`); }
  else { fail += 1; console.error(`  ✗ ${msg}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const mat = new THREE.MeshStandardMaterial({ color: 0x9aa5ad });
const m4 = new THREE.Matrix4();

// 取 instance 矩阵的局部 Y 轴(圆柱纵轴)在世界系的方向
function localY(im, i) {
  im.getMatrixAt(i, m4);
  const e = m4.elements;
  return new THREE.Vector3(e[4], e[5], e[6]).normalize();
}
function translation(im, i) {
  im.getMatrixAt(i, m4);
  const e = m4.elements;
  return new THREE.Vector3(e[12], e[13], e[14]);
}
function rotPart(im, i) {
  im.getMatrixAt(i, m4);
  return m4.elements.slice(0, 11).join(',');
}

console.log('① 参数防御(非法入参返回 null,不抛异常)');
ok(createRollerInstanced({ r: 0, len: 1, count: 4, mat }) === null, 'r=0 → null');
ok(createRollerInstanced({ r: 0.05, len: 0, count: 4, mat }) === null, 'len=0 → null');
ok(createRollerInstanced({ r: 0.05, len: 1, count: 0, mat }) === null, 'count=0 → null');
ok(createRollerInstanced({ r: 0.05, len: 1, count: 4, mat: null }) === null, 'mat=null → null');
ok(createRollerInstanced({ r: 0.05, len: 1, count: 4, mat, start: undefined }) !== null, 'start 缺失不崩(回退 0)');

console.log('② 定向正确性(axis 决定纵轴,排布轴与之垂直)');
const ax = createRollerInstanced({ r: 0.05, len: 2, count: 4, gap: 0.5, start: -0.75, topY: 0.92, axis: 'x', mat });
ok(!!ax && ax.count === 4, 'axis=x 建出 4 个 instance');
ok(ax.userData.roller.axis === 'x', 'userData.roller.axis 记录为 x');
{
  const y0 = localY(ax, 0);
  ok(near(Math.abs(y0.x), 1, 1e-6), `axis=x:圆柱纵轴沿 ±X(实际 ${y0.toArray().map((v) => v.toFixed(3))})`);
  ok(near(y0.y, 0, 1e-6) && near(y0.z, 0, 1e-6), 'axis=x:纵轴无 Y/Z 分量');
  const t0 = translation(ax, 0);
  const t3 = translation(ax, 3);
  ok(near(t0.z, -0.75, 1e-6) && near(t3.z, 0.75, 1e-6), `沿 Z 排布 z=-0.75→0.75(实际 ${t0.z}→${t3.z})`);
  ok(near(t0.y, 0.92 - 0.05, 1e-6), `辊心 y = topY - r = ${(0.92 - 0.05).toFixed(3)}`);
}
const az = createRollerInstanced({ r: 0.05, len: 2, count: 4, gap: 0.5, start: -0.75, topY: 0.92, axis: 'z', mat });
{
  const y0 = localY(az, 0);
  ok(near(Math.abs(y0.z), 1, 1e-6), `axis=z:圆柱纵轴沿 ±Z(实际 ${y0.toArray().map((v) => v.toFixed(3))})`);
  const t0 = translation(az, 0);
  const t3 = translation(az, 3);
  ok(near(t0.x, -0.75, 1e-6) && near(t3.x, 0.75, 1e-6), `沿 X 排布 x=-0.75→0.75(实际 ${t0.x}→${t3.x})`);
}

console.log('③ 核心不变式:自转 = 逐根绕自身纵轴,辊心不动、纵轴不倒');
for (const [label, im, axisName] of [['axis=x', ax, 'x'], ['axis=z', az, 'z']]) {
  const before = [0, 1, 2, 3].map((i) => translation(im, i).clone());
  const yBefore = localY(im, 2).clone();
  const rot0 = rotPart(im, 2);
  ok(spinRollers(im, 0.7) === true, `${label}: spinRollers(0.7) 生效`);
  const after = [0, 1, 2, 3].map((i) => translation(im, i));
  let posOk = true;
  let axisOk = true;
  for (let i = 0; i < 4; i++) {
    if (before[i].distanceTo(after[i]) > 1e-6) posOk = false;
    const y = localY(im, i);
    const want = axisName === 'x' ? Math.abs(y.x) : Math.abs(y.z);
    if (!near(want, 1, 1e-6)) axisOk = false;
  }
  ok(posOk, `${label}:自转角 0.7 后 4 根辊心位置全部不变(不会整排立起来)`);
  ok(axisOk, `${label}:自转角 0.7 后 4 根纵轴仍平行于 ${axisName.toUpperCase()}(不倒)`);
  ok(rotPart(im, 2) !== rot0, `${label}:旋转部分确实变化(真的在转)`);
  ok(yBefore.distanceTo(localY(im, 2)) < 1e-6, `${label}:纵轴方向与自转前完全一致`);
}

console.log('④ 多角度稳定性(0 / π/2 / π / 3π/2 / 大角度)');
for (const im of [ax, az]) {
  const base = [0, 1, 2, 3].map((i) => translation(im, i).clone());
  let posStable = true;
  let axisStable = true;
  const rots = new Set();
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5, 12.34, -5.6, 1e4 + 0.3]) {
    spinRollers(im, a);
    rots.add(rotPart(im, 3));
    for (let i = 0; i < 4; i++) {
      if (base[i].distanceTo(translation(im, i)) > 1e-6) posStable = false;
      const y = localY(im, i);
      if (im === ax ? !near(Math.abs(y.x), 1, 1e-6) : !near(Math.abs(y.z), 1, 1e-6)) axisStable = false;
    }
  }
  ok(posStable, '7 个自转角下辊心位置始终不动');
  ok(axisStable, '7 个自转角下纵轴始终不倒');
  ok(rots.size >= 6, `不同角度产生不同姿态(去重 ${rots.size}/7)`);
}

console.log('⑤ 刚体零旋转 + 幂等 + 角度回读');
spinRollers(ax, 1.1);
ok(ax.rotation.x === 0 && ax.rotation.y === 0 && ax.rotation.z === 0, 'InstancedMesh 自身 rotation 保持 identity(无刚体翻转)');
ok(near(rollerSpin(ax), 1.1, 1e-6), `rollerSpin 回读 = ${rollerSpin(ax).toFixed(3)}`);
{
  const snap = rotPart(ax, 1);
  ok(spinRollers(ax, 1.1) === true, '同角重复调用返回 true(幂等短路)');
  ok(rotPart(ax, 1) === snap, '同角重复调用矩阵不变');
}
spinRollers(ax, 0.5);
const rHalf = rotPart(ax, 3);
spinRollers(ax, 0.5 + Math.PI * 2);
ok(rotPart(ax, 3) === rHalf, '角度 2π 周期等价(大时间不漂移)');

console.log('⑥ 非辊道对象安全降级(不抛异常)');
ok(spinRollers(null, 1) === false, 'null → false');
ok(spinRollers(new THREE.Mesh(), 1) === false, '普通 Mesh(无 roller 描述符)→ false');
ok(spinRollers(ax, NaN) === false, 'NaN 角度 → false');
ok(rollerSpin(null) === 0, 'rollerSpin(null) → 0');

console.log('⑦ 凸筋:使自转在渲染上可见(几何含额外三角面)');
{
  const plain = createRollerInstanced({ r: 0.05, len: 2, count: 2, mat, rib: false });
  const ribbed = createRollerInstanced({ r: 0.05, len: 2, count: 2, mat, rib: true });
  const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  ok(tri(ribbed.geometry) > tri(plain.geometry), `带筋 ${tri(ribbed.geometry)} 面 > 光辊 ${tri(plain.geometry)} 面`);
  ok(!Array.isArray(ribbed.material), '带筋辊仍是单材质(不增加 draw call)');
  ok(ribbed.count === 2 && plain.count === 2, '两者 instance 数一致');
  // 径向包络(圆柱局部轴为 Y,径向 = sqrt(x²+z²))不得超出辊面太多
  const maxRadial = (g) => {
    const p = g.attributes.position;
    let m = 0;
    for (let i = 0; i < p.count; i++) m = Math.max(m, Math.hypot(p.getX(i), p.getZ(i)));
    return m;
  };
  const rp = maxRadial(plain.geometry);
  const rr = maxRadial(ribbed.geometry);
  ok(near(rp, 0.05, 1e-5), `光辊径向包络 ${rp.toFixed(4)}m = r`);
  ok(rr > 0.05 && rr < 0.05 * 1.3, `带筋径向包络 ${rr.toFixed(4)}m 微凸于 r 但 < 1.3r(不外溢)`);
  // 轴向不得超出辊身长
  ribbed.geometry.computeBoundingBox();
  const bb = ribbed.geometry.boundingBox;
  ok(bb.max.y <= 2 && bb.min.y >= -2, `轴向包络 [${bb.min.y.toFixed(3)}, ${bb.max.y.toFixed(3)}] 不超出辊身 ±1`);
}

console.log(`\n辊道自转测试:${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
