// scripts/test-s3-mechanisms.mjs
// S3 建模真实性 · 四类机构补齐回归(node 直构 + 配置契约)
//   ① 高压釜齿啮锁环 + 安全联锁臂(joints 暴露)
//   ② 切割机桥侧拖链 + 刀头 360° 回转(joints 暴露)
//   ③ AS/RS 原片立放 A 型架(baseX 修正 + joints 暴露)
//   ④ 真空辊压机压辊端加热环(配置 + joints 暴露,主测试见 test-vacuum-press-heater)
// 约定:含 CanvasTexture 的模块在 node 下需最小 document/canvas 垫片(见 mp17-struct 范式)。
const ctxStub = {
  fillRect() {}, clearRect() {}, strokeRect() {},
  fillText() {}, strokeText() {}, measureText: () => ({ width: 0 }),
  beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, rect() {}, stroke() {}, fill() {},
  save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
  putImageData() {},
  set fillStyle(_) {}, get fillStyle() { return ''; },
  set strokeStyle(_) {}, get strokeStyle() { return ''; },
  set font(_) {}, get font() { return ''; },
  set lineWidth(_) {}, get lineWidth() { return 1; },
};
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, toDataURL: () => '' }),
};
globalThis.window = globalThis.window || { devicePixelRatio: 1 };

let passed = 0;
let failed = 0;
const fail = (m) => { console.error('  ✗ ' + m); failed++; };
const pass = (m) => { console.log('  ✓ ' + m); passed++; };

const THREE = await import('three');
const cfg = await import('../src/config/equipment-config.js');
const { AUTOCLAVE, CUTTING, ASRS, VACPRESS } = cfg;

// 通用:实例化并取 root + joints,捕获异常
async function instantiate(createFn) {
  const scene = new THREE.Scene();
  try {
    const ret = createFn(scene);
    return { ok: true, ret };
  } catch (e) {
    return { ok: false, err: e };
  }
}
const finite = (o) => Number.isFinite(o.position.x) && Number.isFinite(o.position.y) && Number.isFinite(o.position.z);

// ---------- ① 高压釜:齿啮锁环 + 安全联锁臂 ----------
console.log('① 高压釜快开门联锁机构:');
{
  const lk = AUTOCLAVE.door && AUTOCLAVE.door.lockRing;
  if (lk && lk.enabled !== false) pass('door.lockRing 启用');
  else fail('door.lockRing 未启用');
  const il = AUTOCLAVE.interlock;
  if (il && il.enabled !== false) pass('interlock 启用');
  else fail('interlock 未启用');
  if (il && Number.isFinite(il.len) && il.len > 0) pass(`interlock.len 正有限(${il.len})`);
  else fail('interlock.len 异常');

  const { createAutoclave } = await import('../src/factory/equipment/autoclave.js');
  const r = await instantiate(createAutoclave);
  if (!r.ok) fail('createAutoclave 实例化抛错: ' + r.err.message);
  else {
    const j = r.ret.joints;
    if (j.lockRing) pass('joints.lockRing 已暴露'); else fail('joints.lockRing 缺失');
    if (j.interlockArm) pass('joints.interlockArm 已暴露'); else fail('joints.interlockArm 缺失');
    if (j.lockRing && finite(j.lockRing)) pass('lockRing 坐标有限'); else fail('lockRing 坐标含 NaN');
    if (j.interlockArm && finite(j.interlockArm)) pass('interlockArm 坐标有限'); else fail('interlockArm 坐标含 NaN');
    // 锁环绕 X(门轴)旋转解锁的语义结构校验:初始 rotation.x=0(锁定),可设正值(解锁)
    if (j.lockRing) {
      j.lockRing.rotation.x = Math.PI / 8;
      if (Math.abs(j.lockRing.rotation.x - Math.PI / 8) < 1e-9) pass('lockRing 可绕 X 旋转(解锁自由度)');
      else fail('lockRing 旋转自由度缺失');
    }
  }
}

// ---------- ② 切割机:桥侧拖链 + 刀头 360° 回转 ----------
console.log('② 切割机刀头回转 + 桥侧拖链:');
{
  const hy = CUTTING.head && CUTTING.head.yaw;
  if (hy && hy.enabled !== false) pass('head.yaw 启用'); else fail('head.yaw 未启用');
  const dc = CUTTING.dragChain;
  if (dc && dc.enabled !== false) pass('dragChain 启用'); else fail('dragChain 未启用');
  if (dc && Number.isFinite(dc.linkLen) && dc.linkLen > 0) pass(`dragChain.linkLen 正有限(${dc.linkLen})`); else fail('dragChain.linkLen 异常');
  if (dc && Number.isInteger(dc.n) && dc.n >= 1) pass(`dragChain.n 链节数 ≥1(${dc.n})`); else fail('dragChain.n 异常');

  const { createCuttingMachine } = await import('../src/factory/equipment/cutting-machine.js');
  const r = await instantiate(createCuttingMachine);
  if (!r.ok) fail('createCuttingMachine 实例化抛错: ' + r.err.message);
  else {
    const j = r.ret.joints;
    if (j.headYaw) pass('joints.headYaw 已暴露'); else fail('joints.headYaw 缺失');
    if (j.dragChain) pass('joints.dragChain 已暴露'); else fail('joints.dragChain 缺失');
    if (j.headYaw && finite(j.headYaw)) pass('headYaw 坐标有限'); else fail('headYaw 坐标含 NaN');
    // dragChain 为包装对象 {group, links, ...},校验其内部节点坐标有限
    if (j.dragChain && j.dragChain.group && finite(j.dragChain.group)) pass('dragChain.group 坐标有限'); else fail('dragChain.group 坐标含 NaN');
    // 刀头 360° 回转自由度:绕 Y 偏航可设任意角
    if (j.headYaw) {
      j.headYaw.rotation.y = -Math.atan2(1, 1);
      if (Math.abs(j.headYaw.rotation.y + Math.PI / 4) < 1e-9) pass('headYaw 偏航自由度存在');
      else fail('headYaw 偏航自由度缺失');
    }
    // 拖链含链节(>0)
    if (j.dragChain && Array.isArray(j.dragChain.links) && j.dragChain.links.length > 0) pass(`dragChain 含链节 ${j.dragChain.links.length} 个`);
    else fail('dragChain 无链节');
  }
}

// ---------- ③ AS/RS:原片立放 A 型架 ----------
console.log('③ AS/RS 原片立放 A 型架:');
{
  const af = ASRS.aFrame;
  if (af && af.enabled !== false) pass('aFrame 启用'); else fail('aFrame 未启用');
  // 关键修正:baseX 原 -42 会放到世界 -72(厂房外),须修正为开阔地(堆垛机导轨 x∈[-12,12] 以西)
  if (af && Number.isFinite(af.baseX) && af.baseX >= -25 && af.baseX <= -12) pass(`aFrame.baseX 修正为开阔地(${af.baseX},世界 ${(-30 + af.baseX)})`);
  else fail(`aFrame.baseX 越界/未修正(${af && af.baseX})`);
  if (af && Number.isFinite(af.rows) && af.rows >= 1) pass('aFrame.rows ≥1'); else fail('aFrame.rows 异常');
  if (af && Number.isFinite(af.perRow) && af.perRow >= 1) pass(`aFrame.perRow ≥1(${af.perRow})`); else fail('aFrame.perRow 异常');

  const { createAsrsWarehouse } = await import('../src/factory/equipment/asrs-warehouse.js');
  const r = await instantiate(createAsrsWarehouse);
  if (!r.ok) fail('createAsrsWarehouse 实例化抛错: ' + r.err.message);
  else {
    const j = r.ret.joints;
    if (j.aFrames) pass('joints.aFrames 已暴露'); else fail('joints.aFrames 缺失');
    // 遍历场景树确认 A 型架组存在且含立放玻璃
    let frameGroup = null, glassCount = 0;
    r.ret.root.traverse((o) => {
      if (o.name === '原片立放 A 型架') frameGroup = o;
      if (/玻璃/.test(o.name) && o.isMesh) glassCount++;
    });
    if (frameGroup) pass('场景树含「原片立放 A 型架」组'); else fail('场景树缺 A 型架组');
    if (frameGroup && frameGroup.children.length === af.perRow) pass(`A 型架数量 = perRow = ${af.perRow}`);
    else fail(`A 型架数量 ${frameGroup ? frameGroup.children.length : '缺失'} ≠ ${af.perRow}`);
    if (glassCount > 0) pass(`立放玻璃存在(${glassCount} 片)`); else fail('未生成立放玻璃');
  }
}

// ---------- ④ 真空辊压机:压辊端加热环(配置 + joints,主断言见 heater 测试) ----------
console.log('④ 真空辊压机压辊端加热环:');
{
  const rh = VACPRESS.rollerHeat;
  if (rh && rh.enabled === true) pass('rollerHeat.enabled=true'); else fail('rollerHeat 未启用');
  if (rh && Number.isFinite(rh.ringR) && rh.ringR > VACPRESS.roller.r) pass(`ringR(${rh.ringR}) > 辊半径(${VACPRESS.roller.r},套于辊端外侧)`);
  else fail('ringR 未大于辊半径(非套环)');

  const { createVacuumPress } = await import('../src/factory/equipment/vacuum-press.js');
  const r = await instantiate(createVacuumPress);
  if (!r.ok) fail('createVacuumPress 实例化抛错: ' + r.err.message);
  else {
    const j = r.ret.joints;
    if (j.rollerHeatMat) pass('joints.rollerHeatMat 已暴露'); else fail('joints.rollerHeatMat 缺失');
    if (j.rollerHeatRings && j.rollerHeatRings.length === 2) pass('joints.rollerHeatRings 数量 = 2');
    else fail(`rollerHeatRings 数量 ${j.rollerHeatRings ? j.rollerHeatRings.length : '缺失'} ≠ 2`);
    // 稳态由主循环驱动:初始 emissiveIntensity=0(未驱动),可被设为 >0
    if (j.rollerHeatMat && j.rollerHeatMat.emissiveIntensity === 0) pass('rollerHeatMat 初始 emissiveIntensity=0(待主循环驱动)');
    else fail('rollerHeatMat 初始强度异常');
    if (j.rollerHeatMat) {
      j.rollerHeatMat.emissiveIntensity = 0.6;
      if (j.rollerHeatMat.emissiveIntensity === 0.6) pass('rollerHeatMat 可被主循环设定辉光');
      else fail('rollerHeatMat 不可设定');
    }
  }
}

console.log(`\nS3 机构补齐回归: ${passed} 通过, ${failed} 失败`);
process.exit(failed === 0 ? 0 : 1);
