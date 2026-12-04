// 原片取片车 MP-20 冒烟测试(U-13 溯源 §3.2#20,node 直构 + 运动学断言):
// node scripts/test-loadingcart-provenance.mjs
const ctxStub = {
  fillRect() {}, clearRect() {}, fillText() {}, measureText: () => ({ width: 0 }),
  beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {},
  save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
  putImageData() {},
};
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, toDataURL: () => '' }) };

const THREE = await import('three');
const { createLoadingCart } = await import('../src/factory/equipment/loading-cart.js');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const scene = new THREE.Scene();
const cart = createLoadingCart(scene, { id: 'CART-01', name: '原片取片车', pos: { x: 0, z: 0 }, travel: 3.2, speed: 0.35 });

console.log('① MP-20 穿梭取片机构构成');
let pickup = null;
scene.traverse((o) => { if (o.name === '穿梭取片机构' && !pickup) pickup = o; });
ok(!!pickup, '穿梭取片机构组存在');
if (pickup) {
  let plain = 0;
  const named = {};
  pickup.traverse((q) => {
    if (q.isMesh) plain += 1;
    if (q.name) named[q.name] = (named[q.name] || 0) + 1;
  });
  console.log('    构件总数 =', plain, '/ 命名组 =', Object.keys(named).join(', '));
  ok(named['取片滑座(沿 X 横移)'] === 1, '取片滑座(沿 X 横移)存在');
  ok(named['吸盘梁'] === 1, '吸盘梁存在');
  ok(named['伺服驱动罩'] === 1, '伺服驱动罩存在');
}

console.log('② 吸盘梁真空吸盘组');
// U-19-F(2026-11-30)换据不削弱:吸盘/唇口改 InstancedMesh(6 实例)+ 几何在创建期
//   rotateX(π/2) 把轴转到 Z,不再靠 mesh.rotation.x 表达朝向。旧断言查 `rotation.x`
//   在新实现下恒 0 ⇒ 会假红(且查不出"面朝哪一侧")。新判据直接量**几何朝向**:
//   ① 实例数 = 6(2 列 × 3 排);② 单只盘的几何包围盒沿 Z 厚度 0.06、X/Y ≥0.09
//   (盘面法向 = Z);③ 唇口面在吸盘座面之**前**(+Z 取片侧),而不是背面。
let beam = null;
scene.traverse((o) => { if (o.name === '吸盘梁' && !beam) beam = o; });
if (beam) {
  const cups = beam.getObjectByName('真空吸盘组');
  const lips = beam.getObjectByName('吸盘唇口组');
  ok(!!cups && cups.isInstancedMesh && cups.count === 6, `吸盘 2×3 = ${cups ? cups.count : 0} 只`);
  ok(!!lips && lips.isInstancedMesh && lips.count === 6, `吸盘唇口 = ${lips ? lips.count : 0} 只`);
  if (cups) {
    cups.geometry.computeBoundingBox();
    const bb = cups.geometry.boundingBox;
    const sz = { x: bb.max.x - bb.min.x, y: bb.max.y - bb.min.y, z: bb.max.z - bb.min.z };
    ok(Math.abs(sz.z - 0.06) < 1e-6 && sz.x >= 0.09 && sz.y >= 0.09,
      `单只吸盘盘面法向 = Z(厚 ${sz.z.toFixed(3)} / 直径 ${sz.x.toFixed(3)}×${sz.y.toFixed(3)})`);
  }
  if (cups && lips) {
    // 实例矩阵取世界/父组坐标下的 z:唇口面必须在吸盘面之前(朝 +Z 取片侧)
    const m = new THREE.Matrix4(); const v = new THREE.Vector3();
    let lipFront = -Infinity; let cupBack = Infinity;
    for (let i = 0; i < lips.count; i += 1) { lips.getMatrixAt(i, m); v.setFromMatrixPosition(m); lipFront = Math.max(lipFront, v.z); }
    for (let i = 0; i < cups.count; i += 1) { cups.getMatrixAt(i, m); v.setFromMatrixPosition(m); cupBack = Math.min(cupBack, v.z); }
    ok(lipFront > cupBack, `唇口在吸盘座面之前(朝 +Z 取片侧):唇口 z=${lipFront.toFixed(3)} > 座面 z=${cupBack.toFixed(3)}`);
  }
}

console.log('③ 齿轮齿条与横移导轨');
let pinion = null;
let railCount = 0;
pickup.traverse((q) => {
  if (q.isMesh && q.geometry.type === 'CylinderGeometry' && Math.abs((q.geometry.parameters.radiusTop || 0) - 0.022) < 1e-6) railCount += 1;
});
ok(railCount === 2, `横移导轨 ×2(实测 ${railCount})`);
let drive = null;
scene.traverse((o) => { if (o.name === '伺服驱动罩' && !drive) drive = o; });
if (drive) {
  drive.traverse((q) => {
    if (!q.isMesh) return;
    if (q.geometry.type === 'CylinderGeometry' && Math.abs((q.geometry.parameters.radiusTop || 0) - 0.045) < 1e-6) pinion = q;
  });
  ok(!!pinion, '小齿轮存在(节圆 φ90)');
  ok(pinion && Math.abs(pinion.rotation.x - Math.PI / 2) < 1e-6, '齿轮轴沿 Z(与齿条啮合)');
}

console.log('④ 运动学(确定性 + 无 NaN + 横移与齿轮联动)');
const st = [];
for (let i = 0; i < 600; i++) {
  cart.update(1 / 60);
  if (i % 100 === 0) st.push({ z: cart.root.children[0].position.z, x: null });
}
ok(st.every((s) => Number.isFinite(s.z)), '往返位置恒有限(无 NaN)');
let carriage = null;
scene.traverse((o) => { if (o.name === '取片滑座(沿 X 横移)' && !carriage) carriage = o; });
const xs = [];
const p0 = pinion ? pinion.rotation.y : 0;
for (let i = 0; i < 300; i++) { cart.update(1 / 60); xs.push(carriage.position.x); }
ok(xs.every((v) => Number.isFinite(v)), '吸盘梁横移位置恒有限');
ok(Math.max(...xs) - Math.min(...xs) > 0.05, `横移行程有效(${(Math.max(...xs) - Math.min(...xs)).toFixed(3)}m)`);
ok(Math.abs(pinion.rotation.y - p0) > 0.1, '小齿轮随横移转动(联动成立)');

console.log('⑤ 源码建模与溯源登记');
const fs = await import('node:fs');
const src = fs.readFileSync('src/factory/equipment/loading-cart.js', 'utf8');
ok(src.includes('addShuttlePickup'), 'loading-cart.js 含穿梭取片机构建模');
ok(src.includes('横移导轨') && src.includes('齿条'), '导轨 + 齿条建模');
ok(src.includes('吸盘梁'), '吸盘梁建模');
ok(src.includes('伺服驱动罩'), '伺服驱动罩建模');
ok(src.includes('SHL') && src.includes('rack and pinion'), '注释含 LiSEC 官网依据原文');
ok(src.includes('CN109894968A'), '注释含专利号依据');
ok(src.includes('docs/modeling-provenance.md'), '头注释含台账路径锚点');
ok(src.includes('shuttle.carriage.position.x'), 'update() 已驱动吸盘梁横移');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
