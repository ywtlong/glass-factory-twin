// 智能立体仓库 MP-18 几何强校验(node 直构 + 三维 AABB 干涉检测)
// node scripts/test-asrs-geometry.mjs
//
// 与 test-asrs-provenance.mjs(纯逻辑)互补:本文件**真构场景**,直接对
//   InstancedMesh 逐个反解矩阵、算 AABB,验证:
//   ① 加强件实例数(横撑/斜撑/纵拉杆)与编号牌实例数;
//   ② 斜撑与立柱夹角由**实例矩阵反解**得出(而非复用配置公式,避免自证);
//   ③ **加强件/编号牌 与 货箱(托盘/玻璃/纸垫) 无三维干涉**(X/Y/Z 三轴都判);
//   ④ 加强件位于顶层货箱之上、牌面朝巷道。
// 注:asrs-warehouse.js 含 CanvasTexture,node 下需最小 document/canvas 垫片。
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
  set textAlign(_) {}, get textAlign() { return 'left'; },
  set textBaseline(_) {}, get textBaseline() { return 'top'; },
};
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, toDataURL: () => '' }),
};
globalThis.window = globalThis.window || { devicePixelRatio: 1 };

const THREE = await import('three');
const { createAsrsWarehouse } = await import('../src/factory/equipment/asrs-warehouse.js');
const { ASRS } = await import('../src/config/equipment-config.js');

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const scene = new THREE.Scene();
createAsrsWarehouse(scene);

// ---------- 工具:实例 AABB(局部空间;加强件与货箱同挂在 rack 组下,可同空间比较) ----------
const m4 = new THREE.Matrix4();
const tmp = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
tmp.matrixAutoUpdate = false;
function instAABB(im, i, out) {
  im.getMatrixAt(i, m4);
  tmp.geometry = im.geometry;
  tmp.matrix.copy(m4);
  tmp.matrixWorld.copy(m4); // 局部空间:不叠父变换(同父比较,父变换互相抵消)
  if (!im.geometry.boundingBox) im.geometry.computeBoundingBox();
  out.copy(im.geometry.boundingBox).applyMatrix4(m4);
  return out;
}
const tmpBox = new THREE.Box3();
const binBox = new THREE.Box3();
const overlaps = (a, b) => a.max.x > b.min.x && a.min.x < b.max.x
  && a.max.y > b.min.y && a.min.y < b.max.y
  && a.max.z > b.min.z && a.min.z < b.max.z;

const BRACE_NAMES = ['货架顶部横撑', '货架顶部斜撑', '货架顶部纵拉杆'];
const BIN_NAMES = ['货位木托盘(实例化)', '货位玻璃垛(实例化)', '货位纸垫(实例化)'];

for (const rowName of ['北排立体货架', '南排立体货架']) {
  let rack = null;
  scene.traverse((o) => { if (o.name === rowName && !rack) rack = o; });
  console.log(`\n【${rowName}】`);
  if (!rack) { ok(false, '货架组存在'); continue; }

  // 收集命名 IM
  const ims = {};
  rack.traverse((o) => { if (o.isInstancedMesh && o.name) ims[o.name] = o; });
  const r = ASRS.rack;

  // ① 实例数
  ok(ims['货架顶部横撑'] && ims['货架顶部横撑'].count === r.cols + 1, `顶部横撑 ${ims['货架顶部横撑'] && ims['货架顶部横撑'].count} = cols+1 (${r.cols + 1})`);
  ok(ims['货架顶部斜撑'] && ims['货架顶部斜撑'].count === r.cols + 1, `顶部斜撑 ${ims['货架顶部斜撑'] && ims['货架顶部斜撑'].count} = cols+1`);
  ok(ims['货架顶部纵拉杆'] && ims['货架顶部纵拉杆'].count === 2, '顶部纵拉杆 2 道');
  ok(ims['货位编号牌'] && ims['货位编号牌'].count === r.cols * r.levels, `编号牌 ${ims['货位编号牌'] && ims['货位编号牌'].count} = cols×levels (${r.cols * r.levels})`);

  // ② 斜撑夹角:由实例矩阵反解(不复用配置公式)
  const diag = ims['货架顶部斜撑'];
  if (diag) {
    const q = new THREE.Quaternion();
    const eul = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    let minA = 999;
    let maxA = -999;
    for (let i = 0; i < diag.count; i++) {
      diag.getMatrixAt(i, m4);
      m4.decompose(p, q, s);
      eul.setFromQuaternion(q, 'XYZ');
      const deg = Math.abs(eul.x) * 180 / Math.PI;
      minA = Math.min(minA, deg);
      maxA = Math.max(maxA, deg);
    }
    ok(minA >= 45 && maxA <= 60, `斜撑与立柱夹角(矩阵反解) ∈ [${minA.toFixed(2)}°, ${maxA.toFixed(2)}°] ⊂ 规范 45~60°`);
  }

  // ③ 三维干涉:加强件 × 货箱、编号牌 × 货箱
  let hitBrace = 0;
  let hitSign = 0;
  let worst = null;
  for (const bn of BRACE_NAMES.concat(['货位编号牌'])) {
    const im = ims[bn];
    if (!im) continue;
    for (let i = 0; i < im.count; i++) {
      instAABB(im, i, tmpBox);
      for (const binName of BIN_NAMES) {
        const bim = ims[binName];
        if (!bim) continue;
        for (let j = 0; j < bim.count; j++) {
          instAABB(bim, j, binBox);
          if (overlaps(tmpBox, binBox)) {
            if (bn === '货位编号牌') hitSign += 1; else hitBrace += 1;
            if (!worst) worst = { part: bn, i, bin: binName, j, z: +tmpBox.min.z.toFixed(3) };
          }
        }
      }
    }
  }
  ok(hitBrace === 0, `加强件 × 货箱 三维干涉数 = ${hitBrace}${worst && worst.part !== '货位编号牌' ? ' (例:' + JSON.stringify(worst) + ')' : ''}`);
  ok(hitSign === 0, `编号牌 × 货箱 三维干涉数 = ${hitSign}`);

  // ④ 加强件高于顶层货箱 + 牌面朝巷道
  const binTopY = 0.3 + (r.levels - 1) * r.levelH + ASRS.rack.bin.palletT + ASRS.rack.bin.glassN * ASRS.rack.bin.glassT;
  const tieIm = ims['货架顶部横撑'];
  if (tieIm) {
    instAABB(tieIm, 0, tmpBox);
    ok(tmpBox.min.y > binTopY, `横撑底面 ${tmpBox.min.y.toFixed(3)} > 顶层货箱顶 ${binTopY.toFixed(3)}(含货箱高)`);
  }
  const signIm = ims['货位编号牌'];
  if (signIm) {
    instAABB(signIm, 0, tmpBox);
    const zc = r.zNorth < 0 ? r.zNorth : r.zSouth;
    const rowZc = rowName.includes('北') ? -Math.abs(r.zNorth) : Math.abs(r.zNorth);
    // 牌面应在巷道侧(北排 z 大于 -depth/2,朝 +Z;南排相反)
    const towardAisle = rowName.includes('北') ? tmpBox.min.z > rowZc : tmpBox.max.z < rowZc;
    ok(towardAisle, `牌面朝巷道(牌 z=${tmpBox.min.z.toFixed(3)}..${tmpBox.max.z.toFixed(3)}, 排中心 z=${rowZc.toFixed(2)}, 巷心 z=0)`);
  }
}

// ============================================================
// ⑤ S3-③ 原片立放 A 型架:受力构件 vs 玻璃 **三维 AABB 零干涉**(2026-10-08 修复守卫)
//   背景:原实现为**单榀** ∧ 立柱且落在 Z = 0(玻璃宽度正中),而玻璃沿 Z 跨全宽
//   → 立柱与底连梁从**玻璃中部穿过**(用户截图实测暴露的"铁架插进玻璃里")。
//   修复:立柱改前后两榀(玻璃夹两榀之间)+ 顶纵连系梁 + 底部托梁。
//   本段 = 防回归守卫:任一受力构件与任一玻璃片三维 AABB 相交即失败。
//   ⚠️ 必须 updateWorldMatrix(true, false) 刷新**父链** —— 只调 updateMatrixWorld(true)
//   不更新祖先,会让 buildOne 内 f.position / ring.position 不生效、AABB 全塌到原点
//   → 制造**假干涉**(本轮踩过,红队自查抓出)。
// ============================================================
{
  console.log('\n【原片立放 A 型架 · 穿模守卫】');
  let frame = null;
  scene.traverse((o) => { if (o.name === '原片立放 A 型架' && !frame) frame = o; });
  ok(!!frame, 'A 型架组存在');

  if (frame) {
    const pick = (node, name) => {
      const out = [];
      node.traverse((o) => { if (o.name === name) out.push(o); });
      return out;
    };
    const legs = pick(frame, 'A架斜腿');
    const ties = pick(frame, 'A架底连梁');
    const tops = pick(frame, 'A架顶横梁');
    const braces = pick(frame, 'A架上横撑');
    const topTies = pick(frame, 'A架顶纵连梁');
    const beds = pick(frame, 'A架托梁');
    const glasses = pick(frame, 'A架立放玻璃');

    const a = ASRS.aFrame;
    ok(legs.length === a.perRow * 4, `斜腿 ${legs.length} 件(= ${a.perRow} 架 × 2 榀 × 2 腿)`);
    ok(ties.length === a.perRow * 2, `底连梁 ${ties.length} 件(= 架数 × 2 榀)`);
    ok(glasses.length === a.perRow * a.glassN, `立放玻璃 ${glasses.length} 片(= ${a.perRow} 架 × ${a.glassN} 片)`);

    const worldBox = (o) => {
      o.updateWorldMatrix(true, false); // 刷新父链(勿用 updateMatrixWorld(true))
      return new THREE.Box3().setFromObject(o);
    };
    const glassBoxes = glasses.map(worldBox);
    ok(glassBoxes.length > 0, '玻璃 AABB 已解算');

    // 结构判据(可证伪):两榀必须位于玻璃宽度之外
    const legZabs = legs.map((l) => {
      const b = worldBox(l);
      return Math.min(Math.abs(b.min.z - a.baseZ), Math.abs(b.max.z - a.baseZ));
    });
    const minLegZ = Math.min(...legZabs);
    ok(
      minLegZ >= a.glassW / 2 - 1e-6,
      `斜腿位于玻璃宽度之外(最小 |z-基准|=${minLegZ.toFixed(3)} ≥ 玻璃半宽 ${(a.glassW / 2).toFixed(2)})`
    );

    const SECTIONS = [
      ['斜腿', legs], ['底连梁', ties], ['顶横梁', tops],
      ['上横撑', braces], ['顶纵连梁', topTies], ['托梁', beds],
    ];
    for (const [label, arr] of SECTIONS) {
      const hits = arr.filter((s) => {
        const sb = worldBox(s);
        return glassBoxes.some((gb) => overlaps(sb, gb));
      }).length;
      ok(hits === 0, `${label} × 玻璃 三维零干涉(${arr.length} 件全查)`);
    }
  }
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
